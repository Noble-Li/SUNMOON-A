/* Weekly digest and month-grouped, collapsible archive. */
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

/* === 最近 7 天：每期一行，日期在前，新增条数是唯一强调指标 === */
function weekHtml(r, isLatest) {
  var c = reportCounts(r);
  var cls = "wk-row" + (c.nNew ? " is-new" : " is-quiet");
  // The newest issue is shown in #today; the archive holds past days, so that row points back up.
  var attrs = isLatest
    ? 'href="#today" aria-label="' + escapeHtml(r.date + " " + reportWeekday(r) + "，最新一期，" + (c.nNew ? "新增 " + c.nNew + " 条" : "无新增") + "，查看今日公告") + '"'
    : 'href="#archive" data-arc-open="' + escapeHtml(r.date) + '" aria-label="' + escapeHtml(r.date + " " + reportWeekday(r) + "，" + (c.nNew ? "新增 " + c.nNew + " 条" : "无新增") + "，在历史归档中展开当日记录") + '"';
  return '<a class="' + cls + '" role="listitem" ' + attrs + '>' +
    '<span class="wk-date">' + escapeHtml(r.date) + '<span class="wk-day">' + escapeHtml(reportWeekday(r)) + '</span></span>' +
    '<span class="wk-num">' + (c.nNew ? '新增 <b>' + c.nNew + '</b> 条' : '无新增') + '</span>' +
    '<span class="wk-sub">' + (c.nUp ? c.nUp + ' 个节点' : '无节点') + '</span>' +
    '<span class="wk-go" aria-hidden="true">' + (isLatest ? '今日 →' : '归档 →') + '</span>' +
    '</a>';
}

/* === 归档条目：折叠行只放事实，正文首次展开时再生成（适配数百天） === */
function entrySummaryHtml(r) {
  var c = reportCounts(r);
  var cls = "entry" + (!c.nNew ? " is-quiet" : "");
  var brief = [];
  brief.push('<span class="entry-num ' + (c.nNew ? 'is-new' : 'is-quiet') + '">' + (c.nNew ? '新增 ' + c.nNew + ' 条' : '无新增') + '</span>');
  brief.push('<span class="entry-up ' + (c.nUp ? '' : 'is-quiet') + '">' + (c.nUp ? c.nUp + ' 个节点' : '无节点') + '</span>');
  var tags = "";
  if (r.backfill) tags += '<span class="entry-tag">回填</span>';
  if (r.auto_backfill) tags += '<span class="entry-tag">自动补登</span>';
  return '<details class="' + cls + '" id="arc-' + escapeHtml(r.date) + '" data-date="' + escapeHtml(r.date) + '">' +
    '<summary>' +
    '<time class="entry-date" datetime="' + escapeHtml(r.date) + '">' + escapeHtml(r.date) + '</time>' +
    '<span class="entry-wd">' + escapeHtml(reportWeekday(r)) + '</span>' +
    '<span class="entry-brief">' + brief.join("") + '</span>' + tags +
    '</summary>' +
    '<div class="entry-body"></div>' +
    '</details>';
}

function arcItemHtml(it) {
  var p = ['<div class="entry-item">'];
  var head = [];
  if (it.id) head.push('<span class="entry-item-id">' + escapeHtml(it.id) + '</span>');
  if (it.publish_date) head.push('<span>发布 ' + escapeHtml(it.publish_date) + '</span>');
  if (it.type) head.push('<span>' + escapeHtml(it.type) + '</span>');
  if (head.length) p.push('<p class="entry-item-head">' + head.join("") + '</p>');
  p.push('<p class="entry-item-title">' + escapeHtml(it.title || "未命名公告") + '</p>');
  var meta = [];
  if (it.buyer) meta.push('<span>采购人 <b>' + escapeHtml(it.buyer) + '</b></span>');
  if (it.winner) meta.push('<span>中标人 <b>' + escapeHtml(it.winner) + '</b></span>');
  if (it.amount) meta.push('<span>金额 <b>' + escapeHtml(it.amount) + '</b></span>');
  var url = safeUrl(it.url);
  if (url) meta.push('<a class="entry-item-link" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer" aria-label="查看原文：' + escapeHtml(it.title || "公告") + '，在新标签页打开">原文 ' + icon("link") + '</a>');
  else meta.push('<span>暂无公开原文</span>');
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

function entryBodyHtml(r) {
  var p = ['<div class="entry-body-inner">'];
  var items = Array.isArray(r.new_items) ? r.new_items : [];
  p.push('<section><h4 class="entry-h">新增公告 · ' + items.length + ' 条</h4>');
  if (items.length) p.push('<div class="entry-items">' + items.map(arcItemHtml).join("") + '</div>');
  else p.push('<p class="entry-empty">当日无新增公告。</p>');
  p.push('</section>');
  var ups = r.upcoming || [];
  if (ups.length) {
    p.push('<section><h4 class="entry-h">近期关键节点 · ' + ups.length + ' 项</h4><div class="entry-ups">' + ups.map(arcUpcomingHtml).join("") + '</div></section>');
  }
  var cons = (r.constraints || "").trim();
  if (cons && cons !== "无") {
    p.push('<p class="entry-limit">' + icon("alert") + '<span>' + escapeHtml(cons) + '</span></p>');
  }
  p.push('</div>');
  return p.join("");
}

function ensureEntryBody(details) {
  var body = details.querySelector(":scope > .entry-body");
  if (!body || body.getAttribute("data-built") === "true") return;
  var reports = ARC_DATA || (siteData && siteData.reports) || [];
  var date = details.getAttribute("data-date");
  var r = null;
  for (var i = 0; i < reports.length; i++) if (reports[i].date === date) { r = reports[i]; break; }
  body.innerHTML = r ? entryBodyHtml(r) : '<p class="entry-empty">未找到当日记录。</p>';
  body.setAttribute("data-built", "true");
}

function openArchiveDate(date) {
  var details = document.getElementById("arc-" + date);
  if (!details) return false;
  var group = details.closest(".month-group");
  if (group) group.open = true;
  details.open = true;
  ensureEntryBody(details);
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var top = details.getBoundingClientRect().top + window.scrollY - 88;
  window.scrollTo({ top: Math.max(0, top), behavior: reduce ? "instant" : "smooth" });
  var sum = details.querySelector("summary");
  if (sum) sum.focus({ preventScroll: true });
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
  var rest = reports.slice(1);
  if (!rest.length) {
    hist.innerHTML = '<p class="empty-line">暂无更多历史归档。</p>';
    return;
  }
  // Group by month; the month of the latest issue is the current month and opens by default.
  var groups = [];
  var byMonth = {};
  rest.forEach(function (r) {
    var m = r.date.slice(0, 7);
    if (!byMonth[m]) { byMonth[m] = { month: m, rows: [] }; groups.push(byMonth[m]); }
    byMonth[m].rows.push(r);
  });
  var currentMonth = reports[0].date.slice(0, 7);
  var totalDays = rest.length;
  var html = ['<div class="arc-tools">',
    '<span class="arc-count">共 ' + totalDays + ' 期 · ' + groups.length + ' 个月</span>',
    '<button type="button" class="arc-tool-btn" data-arc-all="open">展开全部</button>',
    '<button type="button" class="arc-tool-btn" data-arc-all="close">收起全部</button>',
    '</div><div class="arc-months">'];
  groups.forEach(function (g) {
    var nNew = 0, openMonth = g.month === currentMonth;
    g.rows.forEach(function (r) { nNew += reportCounts(r).nNew; });
    var label = g.month.replace("-", " 年 ") + " 月";
    html.push('<details class="month-group" data-month="' + escapeHtml(g.month) + '"' + (openMonth ? ' open' : '') + '>');
    html.push('<summary class="month">' + escapeHtml(label) +
      '<span class="month-meta">' + g.rows.length + ' 期' + (nNew ? ' · 新增 <b>' + nNew + '</b> 条' : ' · 无新增') + '</span></summary>');
    html.push('<div class="month-body"><div class="month-list">' + g.rows.map(entrySummaryHtml).join("") + '</div></div>');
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
  hist.addEventListener("toggle", function (ev) {
    var t = ev.target;
    if (t && t.classList && t.classList.contains("entry") && t.open) ensureEntryBody(t);
  }, true);
  // Build the body as soon as the summary is activated, so the first open does not wait for the toggle event.
  hist.addEventListener("click", function (ev) {
    var sum = ev.target.closest ? ev.target.closest("details.entry > summary") : null;
    if (sum) {
      var d = sum.parentElement;
      if (!d.open) ensureEntryBody(d);
      return;
    }
    var btn = ev.target.closest ? ev.target.closest("[data-arc-all]") : null;
    if (!btn) return;
    var open = btn.getAttribute("data-arc-all") === "open";
    Array.prototype.forEach.call(hist.querySelectorAll("details.month-group"), function (g) { g.open = open; });
  });
}

window.addEventListener("DOMContentLoaded", setupHistoryInteractions);
