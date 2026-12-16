/* Weekly digest and month-grouped archive. Announcement titles are direct source links. */
var ARC_WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function reportWeekday(r) {
  if (r.weekday) return r.weekday;
  var d = new Date(r.date + "T00:00:00Z");
  return isNaN(d) ? "" : ARC_WEEKDAYS[d.getUTCDay()];
}

function reportCounts(r) {
  var nNew = Array.isArray(r.new_items) ? r.new_items.length : (r.new_items ? 1 : 0);
  var nUp = (r.upcoming || []).length;
  return { nNew: nNew, nUp: nUp };
}

function safeUrl(url) {
  if (typeof sourceLink === "function") return sourceLink(url);
  return /^https?:\/\//i.test(url || "") ? url : "";
}

function reportItems(r) {
  return Array.isArray(r.new_items) ? r.new_items : [];
}

/* === 最近 7 天：有新增的日子直接列出标题链接；零新增保持一行安静文字 === */
function weekItemHtml(it) {
  var meta = [];
  meta.push('<span>' + escapeHtml(announcementType(it)) + '</span>');
  if (it.buyer) meta.push('<span>采购人 <b>' + escapeHtml(it.buyer) + '</b></span>');
  if (it.amount) meta.push('<span>金额 <b>' + escapeHtml(it.amount) + '</b></span>');
  var url = safeUrl(it.url);
  var head = url
    ? '<p class="wk-item-title"><a class="title-link" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer" aria-label="查看原文：' + escapeHtml(it.title || "公告") + '（在新标签页打开）"><span class="title-text">' + escapeHtml(it.title || "未命名公告") + '</span>' + extIcon() + '</a></p>'
    : '<p class="wk-item-title is-plain"><span class="title-text">' + escapeHtml(it.title || "未命名公告") + '</span><span class="wk-item-nourl">暂无公开原文</span></p>';
  return '<li class="wk-item">' + head + '<p class="wk-item-meta">' + meta.join("") + '</p></li>';
}

function weekHtml(r, isLatest) {
  var c = reportCounts(r);
  var items = reportItems(r);
  var dateEl = '<span class="wk-date"><time datetime="' + escapeHtml(r.date) + '">' + escapeHtml(r.date) + '</time><span class="wk-day">' + escapeHtml(reportWeekday(r)) + '</span></span>';
  var target = isLatest ? '#today' : '#archive';
  var goLabel = isLatest ? '今日 →' : '归档 →';
  if (!c.nNew) {
    // Zero-new day: one quiet line pointing at its archive entry.
    var attrs = isLatest
      ? 'href="#today" aria-label="' + escapeHtml(r.date + " " + reportWeekday(r) + "，最新一期，无新增，查看今日公告") + '"'
      : 'href="#archive" data-arc-open="' + escapeHtml(r.date) + '" aria-label="' + escapeHtml(r.date + " " + reportWeekday(r) + "，无新增，在历史归档中定位当日记录") + '"';
    return '<a class="wk-row is-quiet" role="listitem" ' + attrs + '>' + dateEl +
      '<span class="wk-num">无新增</span>' +
      '<span class="wk-sub">' + (c.nUp ? c.nUp + ' 个节点' : '无节点') + '</span>' +
      '<span class="wk-go" aria-hidden="true">' + goLabel + '</span>' +
      '</a>';
  }
  var goAttrs = isLatest
    ? 'href="#today" aria-label="' + escapeHtml(r.date + "，最新一期，查看今日公告") + '"'
    : 'href="#archive" data-arc-open="' + escapeHtml(r.date) + '" aria-label="' + escapeHtml(r.date + "，在历史归档中定位当日全部记录") + '"';
  return '<div class="wk-row is-new" role="listitem">' +
    '<div class="wk-head">' + dateEl +
    '<span class="wk-num">新增 <b>' + c.nNew + '</b> 条</span>' +
    '<span class="wk-sub">' + (c.nUp ? c.nUp + ' 个节点' : '无节点') + '</span>' +
    '<a class="wk-go" ' + goAttrs + '>' + goLabel + '</a>' +
    '</div>' +
    '<ul class="wk-items" aria-label="' + escapeHtml(r.date + " 新增公告，点击标题直达原文") + '">' + items.map(weekItemHtml).join("") + '</ul>' +
    '</div>';
}

/* === 归档：有新增的日子平铺展开（标题即原文链接）；零新增日子收成一行 === */
function arcItemHtml(it) {
  var p = ['<div class="entry-item">'];
  var head = [];
  if (it.id) head.push('<span class="entry-item-id">' + escapeHtml(it.id) + '</span>');
  head.push('<span>' + escapeHtml(announcementType(it)) + '</span>');
  if (it.publish_date) head.push('<span>发布 ' + escapeHtml(it.publish_date) + '</span>');
  p.push('<p class="entry-item-head">' + head.join("") + '</p>');
  var url = safeUrl(it.url);
  if (url) {
    p.push('<p class="entry-item-title"><a class="title-link" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer" aria-label="查看原文：' + escapeHtml(it.title || "公告") + '（在新标签页打开）"><span class="title-text">' + escapeHtml(it.title || "未命名公告") + '</span>' + extIcon() + '</a></p>');
  } else {
    p.push('<p class="entry-item-title is-plain"><span class="title-text">' + escapeHtml(it.title || "未命名公告") + '</span></p>');
  }
  var meta = [];
  if (it.buyer) meta.push('<span>采购人 <b>' + escapeHtml(it.buyer) + '</b></span>');
  if (it.winner) meta.push('<span>中标人 <b>' + escapeHtml(it.winner) + '</b></span>');
  if (it.amount) meta.push('<span>金额 <b>' + escapeHtml(it.amount) + '</b></span>');
  if (!url) meta.push('<span class="entry-nourl">暂无公开原文</span>');
  p.push('<p class="entry-item-meta">' + meta.join("") + '</p>');
  if (it.note) p.push('<p class="entry-item-note">' + escapeHtml(it.note) + '</p>');
  p.push('</div>');
  return p.join("");
}

function arcUpcomingHtml(u) {
  var date = u.date || "待定";
  return '<div class="entry-up-row">' +
    '<span class="entry-up-date">' + escapeHtml(date) + '</span>' +
    '<span class="entry-up-event">' + escapeHtml(u.event || "") + '</span>' +
    (u.detail ? '<span class="entry-up-detail">' + escapeHtml(u.detail) + '</span>' : "") +
    '</div>';
}

function entryExtrasHtml(r) {
  var p = [];
  var ups = r.upcoming || [];
  if (ups.length) {
    p.push('<section class="entry-sec"><h4 class="entry-h">近期关键节点 · ' + ups.length + ' 项</h4><div class="entry-ups">' + ups.map(arcUpcomingHtml).join("") + '</div></section>');
  }
  var cons = (r.constraints || "").trim();
  if (cons && cons !== "无") {
    p.push('<p class="entry-limit">' + icon("alert") + '<span>' + escapeHtml(cons) + '</span></p>');
  }
  return p.join("");
}

/* Expanded day (has new_items): title links are visible without any click. */
function entryOpenHtml(r) {
  var c = reportCounts(r);
  var items = reportItems(r);
  var tags = "";
  if (r.backfill) tags += '<span class="entry-tag">回填</span>';
  if (r.auto_backfill) tags += '<span class="entry-tag">自动补登</span>';
  var p = ['<section class="entry is-open" id="arc-' + escapeHtml(r.date) + '" data-date="' + escapeHtml(r.date) + '">'];
  p.push('<div class="entry-head">' +
    '<time class="entry-date" datetime="' + escapeHtml(r.date) + '">' + escapeHtml(r.date) + '</time>' +
    '<span class="entry-wd">' + escapeHtml(reportWeekday(r)) + '</span>' +
    '<span class="entry-brief"><span class="entry-num is-new">新增 ' + c.nNew + ' 条</span>' +
    '<span class="entry-up' + (c.nUp ? '' : ' is-quiet') + '">' + (c.nUp ? c.nUp + ' 个节点' : '无节点') + '</span></span>' + tags +
    '</div>');
  p.push('<div class="entry-body"><div class="entry-body-inner">');
  p.push('<section class="entry-sec"><h4 class="entry-h">新增公告 · ' + items.length + ' 条 · 点击标题直达原文</h4><div class="entry-items">' + items.map(arcItemHtml).join("") + '</div></section>');
  p.push(entryExtrasHtml(r));
  p.push('</div></div></section>');
  return p.join("");
}

/* Quiet day (no new_items): one compact line, optional details stay collapsed. */
function entryQuietHtml(r) {
  var c = reportCounts(r);
  var tags = "";
  if (r.backfill) tags += '<span class="entry-tag">回填</span>';
  if (r.auto_backfill) tags += '<span class="entry-tag">自动补登</span>';
  var extras = entryExtrasHtml(r);
  var head = '<summary>' +
    '<time class="entry-date" datetime="' + escapeHtml(r.date) + '">' + escapeHtml(r.date) + '</time>' +
    '<span class="entry-wd">' + escapeHtml(reportWeekday(r)) + '</span>' +
    '<span class="entry-brief"><span class="entry-num is-quiet">无新增</span>' +
    '<span class="entry-up' + (c.nUp ? '' : ' is-quiet') + '">' + (c.nUp ? c.nUp + ' 个节点' : '无节点') + '</span></span>' + tags +
    '</summary>';
  var body = extras ? '<div class="entry-body"><div class="entry-body-inner">' + extras + '</div></div>' : '';
  return '<details class="entry is-quiet" id="arc-' + escapeHtml(r.date) + '" data-date="' + escapeHtml(r.date) + '">' + head + body + '</details>';
}

function entryHtml(r) {
  return reportItems(r).length ? entryOpenHtml(r) : entryQuietHtml(r);
}

function openArchiveDate(date) {
  var el = document.getElementById("arc-" + date);
  if (!el) return false;
  var group = el.closest(".month-group");
  if (group) group.open = true;
  if (el.tagName === "DETAILS") el.open = true;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var top = el.getBoundingClientRect().top + window.scrollY - 88;
  window.scrollTo({ top: Math.max(0, top), behavior: reduce ? "instant" : "smooth" });
  var focusEl = el.tagName === "DETAILS" ? el.querySelector("summary") : (el.querySelector(".title-link") || el.querySelector(".entry-head"));
  if (focusEl) focusEl.focus({ preventScroll: true });
  return true;
}

var ARC_DATA = null;

function renderHistory(reports) {
  reports = reports || [];
  ARC_DATA = reports;
  var weekGrid = document.getElementById("weekGrid");
  var last7 = reports.slice(0, 7);
  weekGrid.innerHTML = last7.length
    ? last7.map(function (r, i) { return weekHtml(r, i === 0); }).join("")
    : '<p class="wk-empty">近 7 天没有日报记录。</p>';

  var hist = document.getElementById("historyList");
  // The latest issue lives in #today; the archive holds every earlier day, plus it when it has items.
  var rest = reports.slice(1);
  var latest = reports[0];
  var archiveRows = reportItems(latest).length ? reports.slice() : rest;
  if (!rest.length && !archiveRows.length) {
    hist.innerHTML = '<p class="empty-line">暂无更多历史归档。</p>';
    return;
  }
  // Group by month. Every month body is built eagerly and opened by default, so all
  // source links are visible flat like the old page; the toolbar can collapse months.
  var groups = [];
  var byMonth = {};
  archiveRows.forEach(function (r) {
    var m = r.date.slice(0, 7);
    if (!byMonth[m]) { byMonth[m] = { month: m, rows: [] }; groups.push(byMonth[m]); }
    byMonth[m].rows.push(r);
  });
  var totalDays = archiveRows.length;
  var totalLinks = 0;
  archiveRows.forEach(function (r) { reportItems(r).forEach(function (it) { if (safeUrl(it.url)) totalLinks++; }); });
  var html = ['<div class="arc-tools">',
    '<span class="arc-count">共 ' + totalDays + ' 期 · ' + groups.length + ' 个月 · 原文链接 ' + totalLinks + ' 条</span>',
    '<button type="button" class="arc-tool-btn" data-arc-all="open">展开全部月份</button>',
    '<button type="button" class="arc-tool-btn" data-arc-all="close">收起全部月份</button>',
    '</div><div class="arc-months">'];
  groups.forEach(function (g) {
    var nNew = 0;
    g.rows.forEach(function (r) { nNew += reportCounts(r).nNew; });
    var label = g.month.replace("-", " 年 ") + " 月";
    html.push('<details class="month-group" data-month="' + escapeHtml(g.month) + '" open>');
    html.push('<summary class="month">' + escapeHtml(label) +
      '<span class="month-meta">' + g.rows.length + ' 期' + (nNew ? ' · 新增 <b>' + nNew + '</b> 条' : ' · 无新增') + '</span></summary>');
    html.push('<div class="month-body"><div class="month-list">' + g.rows.map(entryHtml).join("") + '</div></div>');
    html.push('</details>');
  });
  html.push('</div>');
  hist.innerHTML = html.join("");
}

function setupHistoryInteractions() {
  var weekGrid = document.getElementById("weekGrid");
  if (weekGrid) {
    weekGrid.addEventListener("click", function (ev) {
      var a = ev.target.closest ? ev.target.closest('[data-arc-open]') : null;
      if (!a) return;
      if (openArchiveDate(a.getAttribute("data-arc-open"))) {
        ev.preventDefault();
        ev.stopPropagation();
        try { history.replaceState(null, "", "#archive"); } catch (e) {}
      }
    });
  }
  var hist = document.getElementById("historyList");
  if (!hist) return;
  hist.addEventListener("click", function (ev) {
    // Archive title links are normal external links; only month buttons are handled here.
    if (ev.target.closest && ev.target.closest("a[target='_blank']")) return;
    var btn = ev.target.closest ? ev.target.closest("[data-arc-all]") : null;
    if (!btn) return;
    var open = btn.getAttribute("data-arc-all") === "open";
    Array.prototype.forEach.call(hist.querySelectorAll("details.month-group"), function (g) { g.open = open; });
  });
}

window.addEventListener("DOMContentLoaded", setupHistoryInteractions);
