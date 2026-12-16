/* Shared data loading, escaping, icons, dates, and page render dispatcher. */
var siteData = null;
var cardLib = null;
var cardLog = null;

function loadJson(path, inlineId) {
  var inline = document.getElementById(inlineId);
  if (inline) return Promise.resolve(JSON.parse(inline.textContent));
  // no-cache 走条件请求：数据没变时服务端回 304，省掉整包重复下载；数据每天更新，仍能及时拿到新版
  return fetch(path, { cache: "no-cache" }).then(function (res) {
    if (!res.ok) throw new Error("加载失败：" + path);
    return res.json();
  });
}

function loadData() {
  loadJson("./data/reports.json", "offline-data").then(function (d) {
    siteData = d;
    render();
  }).catch(function (err) {
    var sumEl = document.getElementById("todaySummary");
    sumEl.hidden = false;
    sumEl.innerHTML =
      '<span class="error-inline">数据加载失败：' + escapeHtml(err.message) + '，请稍后刷新页面。</span>';
    document.getElementById("today").setAttribute("aria-busy", "false");
  });
  // 知识卡单独加载：它挂了不影响日报；两份 JSON 并发取，省掉一个串行往返
  Promise.all([
    loadJson("./data/knowledge_cards.json", "offline-cards"),
    loadJson("./data/daily_cards.json", "offline-cardlog").catch(function () { return null; })
  ]).then(function (res) {
    cardLib = res[0];
    cardLog = res[1];
    setupCardReview();
    renderDailyCard();
  }).catch(function () {
    document.getElementById("card").hidden = true;
  });
}

var ICON_PATHS = {
  link: '<path d="M8.5 11.5 11.5 8.5"/><path d="M9 6.5l1-1a3 3 0 0 1 4.2 4.2l-1 1"/><path d="M11 13.5l-1 1A3 3 0 0 1 5.8 10.3l1-1"/>',
  bulb: '<path d="M10 3.5a4 4 0 0 1 2.4 7.2c-.5.4-.7.9-.7 1.5v.3H8.3v-.3c0-.6-.2-1.1-.7-1.5A4 4 0 0 1 10 3.5Z"/><path d="M8.5 15h3"/>',
  cal: '<rect x="3.5" y="4.5" width="13" height="12" rx="2"/><path d="M3.5 8.5h13M7 3v3M13 3v3"/>',
  alert: '<path d="M10 3.5 2.8 16h14.4L10 3.5Z"/><path d="M10 8v3.5M10 13.7v.1"/>',
  pin: '<path d="M10 16s5-4.2 5-8a5 5 0 1 0-10 0c0 3.8 5 8 5 8Z"/><circle cx="10" cy="8" r="1.8"/>',
  check: '<circle cx="10" cy="10" r="7"/><path d="M6.8 10.2l2.2 2.2 4.2-4.6"/>'
};

function icon(name) {
  return '<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON_PATHS[name] || "") + '</svg>';
}

function escapeHtml(s) {
  if (s == null) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cnToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function daysBehind(dataDate) {
  var a = Date.parse(dataDate + "T00:00:00Z");
  var b = Date.parse(cnToday() + "T00:00:00Z");
  if (isNaN(a) || isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function labelsFor(dataDate) {
  var d = daysBehind(dataDate);
  if (d <= 0) return { tag: "今日详情", newHead: "今日新增", nav: "今日详情" };
  if (d === 1) return { tag: "昨日详情", newHead: "昨日新增", nav: "昨日详情" };
  return { tag: "最新一期", newHead: "本期新增", nav: "最新一期" };
}

function setupAnchorScroll() {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var id = a.getAttribute("href").slice(1);
    var target = id === "top" ? document.body : document.getElementById(id);
    if (!target) return;
    var top = id === "top" ? 0 : target.getBoundingClientRect().top + window.scrollY - 96;
    var far = Math.abs(top - window.scrollY) > window.innerHeight * 2.5;
    if (reduce || far) {
      ev.preventDefault();
      // 必须写 "instant"：behavior:"auto" 会读 CSS 的 scroll-behavior:smooth，
      // 结果又变回平滑滚动（这个坑踩过一次）
      window.scrollTo({ top: top, behavior: "instant" });
      history.replaceState(null, "", "#" + id);
    }
  });
}

function setupScrollSpy() {
  var links = Array.prototype.slice.call(document.querySelectorAll(".nav a"));
  var map = {};
  links.forEach(function (a) { map[a.getAttribute("href").slice(1)] = a; });
  var sections = links
    .map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); })
    .filter(Boolean);
  if (!sections.length) return;
  var pinned = null, scheduled = false;
  var nav = document.querySelector(".nav");
  function updateCurrent() {
    scheduled = false;
    var available = sections.filter(function (section) { return section.getClientRects().length; });
    if (!available.length) return;
    var readingLine = (nav ? nav.getBoundingClientRect().height : 0) + 24;
    var current = available[0];
    available.forEach(function (section) {
      if (section.getBoundingClientRect().top <= readingLine + 1) current = section;
    });
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      current = available[available.length - 1];
    }
    if (pinned && map[pinned]) current = document.getElementById(pinned);
    links.forEach(function (a) {
      if (a === map[current.id]) {
        if (a.getAttribute("aria-current") !== "true") a.setAttribute("aria-current", "true");
      } else a.removeAttribute("aria-current");
    });
  }
  function scheduleUpdate() {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(updateCurrent);
  }
  function releasePin() { pinned = null; scheduleUpdate(); }
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
    if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
    var id = a.getAttribute("href").slice(1);
    if (map[id]) { pinned = id; updateCurrent(); }
    else if (id === "top") releasePin();
  });
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  window.addEventListener("wheel", releasePin, { passive: true });
  window.addEventListener("touchmove", releasePin, { passive: true });
  window.addEventListener("keydown", function (ev) {
    if (ev.target.closest && ev.target.closest("input, textarea, select, [contenteditable]")) return;
    if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].indexOf(ev.key) >= 0) releasePin();
  });
  document.addEventListener("pointerdown", function (ev) {
    if (ev.clientX >= document.documentElement.clientWidth) releasePin();
  });
  window.addEventListener("hashchange", function () {
    pinned = map[window.location.hash.slice(1)] ? window.location.hash.slice(1) : null;
    scheduleUpdate();
  });
  // Rendering and card loading change section heights after DOMContentLoaded.
  if ("ResizeObserver" in window) {
    var resizeObserver = new ResizeObserver(scheduleUpdate);
    sections.forEach(function (section) { resizeObserver.observe(section); });
  }
  pinned = map[window.location.hash.slice(1)] ? window.location.hash.slice(1) : null;
  updateCurrent();
}

function render() {
  if (!siteData) return;
  var s = siteData.site;
  document.getElementById("siteTitle").textContent = s.title;
  document.getElementById("siteSubtitle").textContent = s.subtitle;
  var issuerEl = document.getElementById("siteIssuer");
  if (issuerEl && s.issuer) issuerEl.textContent = s.issuer;
  var verEl = document.getElementById("siteVer");
  if (verEl && s.version) verEl.textContent = s.version;
  var reports = (siteData.reports || []).slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
  if (!reports.length) return;
  var today = reports[0], lb = labelsFor(today.date), behind = daysBehind(today.date);
  document.getElementById("todayTagText").textContent = lb.tag;
  document.getElementById("todayNewHead").textContent = lb.newHead;
  var nav = document.getElementById("navToday"); if (nav) nav.textContent = lb.nav;
  var hero = document.getElementById("heroTodayBtn"); if (hero) hero.childNodes[0].nodeValue = "查看" + lb.newHead;
  document.getElementById("todayDate").textContent = today.date;
  document.getElementById("trackedCount").textContent = (s.tracked_projects || []).length;
  document.getElementById("reportCount").textContent = reports.length;
  renderToday(today, lb, behind); renderHistory(reports); renderTracked(s.tracked_projects || []);
}
window.addEventListener("DOMContentLoaded", function () { setupAnchorScroll(); setupScrollSpy(); loadData(); });
