#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 index.html + css/ + js/ + data/*.json 生成「离线单文件版」。

为什么需要它：离线单文件版（样式、脚本、三个 JSON 全部内联、双击可用）必须和
当日页面同步，否则转发出去的那份是旧的。本机原先由 deploy_report.py 生成，
但那个脚本在工作区上层、不在仓库里，云端 Actions 拿不到，所以这里放一份仓库内
的实现，让 08:00 的自动更新跑完就能顺手重建离线版。

页面拆分成 index.html + css/*.css + js/*.js 之后，离线版需要：
  1. 把每个 <link rel="stylesheet" href="./css/*.css"> 内联为 <style> 块；
  2. 把每个 <script defer src="./js/*.js"></script> 内联为 <script> 块（顺序不变）；
  3. 把三个 JSON 以 <script id="offline-..." type="application/json"> 注入到
     第一个代码脚本之前（内联脚本不再 defer，JSON 必须先于脚本出现在 DOM 里，
     这样 core.js 的 loadJson 才能读到内联数据而不是去 fetch）。
  4. 把 index.html 里引用的 ./assets/* 图片（刊头标志、favicon）内联为 data URI，
     双击打开（file://）时标志也能显示，转发单文件时不丢图。

用法：python scripts/build_offline.py [--check]
  --check  只比较是否需要重建，不写文件（退出码 0=最新，1=已过期，2=出错）
"""
import argparse
import base64
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
INDEX = os.path.join(ROOT, "index.html")
OFFLINE = os.path.join(ROOT, "霍尔电推进日报_离线单文件版.html")

# 顺序即内联顺序，与页面里的读取顺序一致
INLINE_TARGETS = (
    ("offline-data", os.path.join(ROOT, "data", "reports.json")),
    ("offline-cards", os.path.join(ROOT, "data", "knowledge_cards.json")),
    ("offline-cardlog", os.path.join(ROOT, "data", "daily_cards.json")),
)

# 只接受仓库内单层的 css/xxx.css、js/xxx.js，拒绝路径穿越与远程 URL
LOCAL_CSS_RE = re.compile(r"^\./css/([A-Za-z0-9._-]+\.css)$")
LOCAL_JS_RE = re.compile(r"^\./js/([A-Za-z0-9._-]+\.js)$")
LINK_TAG_RE = re.compile(r"<link\b[^>]*>", re.I)
SCRIPT_PAIR_RE = re.compile(r"<script\b([^>]*)>\s*</script>", re.I)
ATTR_SRC_RE = re.compile(r"""\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))""", re.I)
ATTR_REL_RE = re.compile(r"""\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))""", re.I)
ATTR_HREF_RE = re.compile(r"""\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))""", re.I)
# 模板里 src/href 指向仓库内单层 ./assets/ 图片的引用（标志、favicon）
ASSET_REF_RE = re.compile(
    r"""\b(src|href)(\s*=\s*)(["'])\./assets/([A-Za-z0-9._-]+\.(png|jpe?g|gif|svg|webp))\3""", re.I)
IMAGE_MIME = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
              "gif": "image/gif", "svg": "image/svg+xml", "webp": "image/webp"}


class BuildError(Exception):
    """模板/资源不合格，拒绝生成离线版。"""


def _attr(m):
    return next((g for g in m.groups() if g is not None), "")


def _read_text(path, what, missing_ok=False):
    if not os.path.isfile(path):
        if missing_ok:
            return None
        raise BuildError("缺少文件：%s（%s）" % (os.path.relpath(path, ROOT), what))
    text = re.sub(r"\A﻿", "", open(path, "rb").read().decode("utf-8"))
    return text.replace("\r\n", "\n").replace("\r", "\n")


def _css_block(name):
    css = _read_text(os.path.join(ROOT, "css", name), "样式表 css/%s" % name)
    if re.search(r"</style", css, re.I):
        raise BuildError("css/%s 里出现 </style，无法安全内联" % name)
    return '<style data-inline="css/%s">\n%s\n</style>' % (name, css)


def _js_block(name):
    js = _read_text(os.path.join(ROOT, "js", name), "脚本 js/%s" % name)
    if re.search(r"</script", js, re.I) or "<!--" in js:
        raise BuildError("js/%s 里出现 </script 或 <!--，无法安全内联" % name)
    return '<script data-inline="js/%s">\n%s\n</script>' % (name, js)


def _inline_links(html):
    """把本地样式表 <link> 替换为内联 <style>；其它样式表引用一律报错。"""
    count = 0

    def repl(m):
        nonlocal count
        tag = m.group(0)
        rel_m = ATTR_REL_RE.search(tag)
        rel = _attr(rel_m).lower().split() if rel_m else []
        if "stylesheet" not in rel:
            return tag
        href_m = ATTR_HREF_RE.search(tag)
        href = _attr(href_m) if href_m else ""
        name_m = LOCAL_CSS_RE.match(href)
        if not name_m:
            raise BuildError("无法内联的样式表引用：%s（只支持 ./css/*.css）" % tag)
        count += 1
        return _css_block(name_m.group(1))

    out = LINK_TAG_RE.sub(repl, html)
    return out, count


def _inline_scripts(html):
    """把带 src 的本地脚本替换为内联 <script>（保持原顺序）；其它脚本引用报错。"""
    count = 0

    def repl(m):
        nonlocal count
        attrs = m.group(1)
        src_m = ATTR_SRC_RE.search(attrs)
        if not src_m:
            return m.group(0)
        src = _attr(src_m)
        name_m = LOCAL_JS_RE.match(src)
        if not name_m:
            raise BuildError("无法内联的脚本引用：<script%s>" % attrs)
        count += 1
        return _js_block(name_m.group(1))

    out = SCRIPT_PAIR_RE.sub(repl, html)
    return out, count


def _inline_assets(html):
    """把 ./assets/ 图片引用替换为 data URI（同一文件只读一次）。"""
    cache = {}
    count = 0

    def repl(m):
        nonlocal count
        attr, eq, quote, name, ext = m.groups()
        if name not in cache:
            path = os.path.join(ROOT, "assets", name)
            if not os.path.isfile(path):
                raise BuildError("缺少图片：assets/%s" % name)
            data = base64.b64encode(open(path, "rb").read()).decode("ascii")
            cache[name] = "data:%s;base64,%s" % (IMAGE_MIME[ext.lower()], data)
        count += 1
        return "%s%s%s%s%s" % (attr, eq, quote, cache[name], quote)

    return ASSET_REF_RE.sub(repl, html), count


def _json_blocks():
    blocks = []
    for dom_id, path in INLINE_TARGETS:
        raw = _read_text(path, "数据文件 data/%s" % os.path.basename(path))
        try:
            json.loads(raw)  # 必须是合法 JSON，否则页面白屏
        except ValueError as exc:
            raise BuildError("data/%s 不是合法 JSON：%s" % (os.path.basename(path), exc))
        if re.search(r"</script", raw, re.I) or "<!--" in raw:
            raise BuildError("data/%s 里出现 </script 或 <!--，无法安全内联" % os.path.basename(path))
        blocks.append('<script id="%s" type="application/json">%s</script>' % (dom_id, raw))
    return blocks


def build():
    """返回 (html, 内联块数)；无法生成时抛出 BuildError。"""
    html = _read_text(INDEX, "模板 index.html")
    if 'id="offline-data"' in html:
        raise BuildError("index.html 里已含内联数据（这是离线版本身，不是模板）")

    # 先内联模板里的图片（只作用于 index.html 本身，不触碰随后内联的 CSS/JS 文本）
    html, _img_count = _inline_assets(html)
    if re.search(r"""\b(?:src|href)\s*=\s*["']?\./assets/""", html, re.I):
        raise BuildError("内联后仍残留 ./assets/ 引用（只支持 png/jpg/gif/svg/webp）")
    html, css_count = _inline_links(html)
    html, js_count = _inline_scripts(html)
    if js_count == 0:
        raise BuildError("index.html 里找不到可内联的 ./js/*.js 脚本")

    # 兜底：内联后不应残留任何外链样式表、外链脚本或裸 <script>
    leftover = re.search(r"""<link\b[^>]*\brel\s*=\s*["']?stylesheet\b""", html, re.I)
    if leftover:
        raise BuildError("内联后仍残留样式表引用：%s" % leftover.group(0))
    leftover = re.search(r"<script\b[^>]*\bsrc\s*=", html, re.I)
    if leftover:
        raise BuildError("内联后仍残留脚本引用：%s" % leftover.group(0))

    blocks = _json_blocks()
    # JSON 必须排在第一个代码脚本之前：内联脚本按顺序立即执行，loadJson 直接读 DOM
    marker = '<script data-inline="js/'
    pos = html.find(marker)
    if pos < 0:
        raise BuildError("找不到内联后的首个代码脚本，无法注入数据块")
    html = html[:pos] + "\n".join(blocks) + "\n" + html[pos:]
    return html, len(blocks) + css_count + js_count, js_count


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="只检查是否需要重建")
    args = ap.parse_args()

    try:
        html, extra, js_count = build()
    except BuildError as exc:
        sys.stderr.write("离线版构建失败：%s\n" % exc)
        return 2

    old = ""
    if os.path.exists(OFFLINE):
        old = open(OFFLINE, "rb").read().decode("utf-8").replace("\r\n", "\n").replace("\r", "\n")
    changed = old != html

    if args.check:
        print("离线版%s（内联 %d 个块：%d 个脚本 + 样式 + 3 个数据块）"
              % ("已过期，需要重建" if changed else "是最新的", extra, js_count))
        return 1 if changed else 0

    if not changed:
        print("离线单文件版无变化（内联 %d 个块）" % extra)
        return 0

    with open(OFFLINE, "wb") as f:
        f.write(html.encode("utf-8"))
    print("离线单文件版已更新：%.1f KB（内联 %d 个块：%d 个脚本 + 样式 + 3 个数据块）"
          % (len(html.encode("utf-8")) / 1024.0, extra, js_count))
    return 0


if __name__ == "__main__":
    sys.exit(main())
