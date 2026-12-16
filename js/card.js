/* Daily knowledge-card rotation and date navigation. */
var kcSelected = "";
var kcExpanded = false;
var CARD_EPOCH_FALLBACK = "2026-10-26";

var CARD_WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
var KC_HISTORY_DAYS = 30;
var KC_VISIBLE = 6;

function shanghaiToday() {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date());
  } catch (e) {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  }
}

function dayDiff(from, to) {
  var a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  var b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

function weekdayOf(dateStr) {
  var d = new Date(Date.UTC(+dateStr.slice(0, 4), +dateStr.slice(5, 7) - 1, +dateStr.slice(8, 10)));
  return CARD_WEEKDAYS[d.getUTCDay()];
}

function buildCardOrder(lib) {
  var groups = new Map();
  (lib.cards || []).forEach(function (c) {
    var k = c.category || "其他";
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(c);
  });
  var keys = (lib.categories || []).filter(function (k) { return groups.has(k); });
  groups.forEach(function (_, k) { if (keys.indexOf(k) < 0) keys.push(k); });
  var order = [];
  var depth = 0;
  for (;;) {
    var added = false;
    keys.forEach(function (k) {
      var g = groups.get(k);
      if (depth < g.length) { order.push(g[depth]); added = true; }
    });
    if (!added) break;
    depth += 1;
  }
  return order;
}

function cardForDate(lib, dateStr) {
  var order = buildCardOrder(lib);
  if (!order.length) return null;
  var epoch = (lib.rotation && lib.rotation.epoch) || CARD_EPOCH_FALLBACK;
  var days = dayDiff(epoch, dateStr);
  var n = order.length;
  var idx = ((days % n) + n) % n;
  return { card: order[idx], issue: days + 1, total: n };
}

function kcEpoch() {
  return (cardLib && cardLib.rotation && cardLib.rotation.epoch) || CARD_EPOCH_FALLBACK;
}

function shiftDate(dateStr, delta) {
  var t = Date.UTC(+dateStr.slice(0, 4), +dateStr.slice(5, 7) - 1, +dateStr.slice(8, 10));
  var d = new Date(t + delta * 86400000);
  return d.getUTCFullYear() + "-" +
    String(d.getUTCMonth() + 1).padStart(2, "0") + "-" +
    String(d.getUTCDate()).padStart(2, "0");
}

/* Bounds of the rotation: the card library epoch is the earliest day, today (Asia/Shanghai) the latest. */
function kcBounds() {
  var today = shanghaiToday();
  var epoch = kcEpoch();
  return { today: today, epoch: dayDiff(epoch, today) < 0 ? today : epoch };
}

/* Segmented control: disabled at both bounds, arrow-key roving inside the group. */
function updateCardControls(want, today, epoch) {
  var prev = document.getElementById("kcPrev");
  var next = document.getElementById("kcNext");
  var todayBtn = document.getElementById("kcToday");
  var input = document.getElementById("kcDate");
  if (!prev || !next || !todayBtn) return;
  var atStart = dayDiff(epoch, want) <= 0;
  var atEnd = dayDiff(want, today) <= 0;
  var active = document.activeElement;
  prev.disabled = atStart;
  next.disabled = atEnd;
  todayBtn.disabled = atEnd;
  if (atStart) prev.removeAttribute("aria-label");
  else prev.setAttribute("aria-label", "前一天，" + shiftDate(want, -1));
  if (atEnd) next.removeAttribute("aria-label");
  else next.setAttribute("aria-label", "后一天，" + shiftDate(want, 1));
  todayBtn.setAttribute("aria-label", atEnd ? "回到今天，当前已是今天" : "回到今天，" + today);
  if (input) {
    input.min = epoch;
    input.max = today;
    input.value = want;
  }
  // A control that just became disabled drops focus to <body>; hand it to the next enabled segment.
  if (active && active.classList && active.classList.contains("kc-nav-btn") && active.disabled) {
    var target = (!prev.disabled && prev) || (!next.disabled && next) || null;
    if (target) target.focus();
  }
}

function renderDailyCard(dateStr) {
  if (!cardLib || !(cardLib.cards || []).length) return;
  var today = shanghaiToday();
  var epoch = kcEpoch();
  var want = dateStr || kcSelected || today;
  // Something before the card library epoch cannot be computed; the future is not issued yet.
  if (dayDiff(epoch, want) < 0) want = epoch;
  if (dayDiff(want, today) < 0) want = today;
  var changed = want !== kcSelected;
  kcSelected = want;

  var hit = cardForDate(cardLib, want);
  if (!hit) return;
  var c = hit.card;
  var isToday = want === today;

  document.getElementById("cardDateLong").textContent = want + " " + weekdayOf(want) +
    (isToday ? "" : "（往期）");
  var issueEl = document.getElementById("cardIssue");
  if (issueEl) issueEl.textContent = "第 " + hit.issue + " 期";
  document.getElementById("kcCat").textContent = c.category || "—";
  document.getElementById("kcNo").textContent =
    "第 " + hit.issue + " 期 · 词库 " + hit.total + " 张 · " + c.id;
  var cnEl = document.getElementById("kcTitleCn") || document.getElementById("kcTitle");
  cnEl.textContent = c.title || "";
  var enEl = document.getElementById("kcEn");
  enEl.textContent = c.en || "";
  enEl.hidden = !c.en;
  document.getElementById("kcOneLiner").textContent = c.one_liner || "";
  document.getElementById("kcDetail").textContent = c.detail || "";
  document.getElementById("kcWatch").innerHTML =
    '<p class="kc-note-title">' + icon("pin") + '对采购与投标的意义</p>' +
    '<p class="kc-note-text">' + escapeHtml(c.watch || "") + '</p>';

  updateCardControls(want, today, epoch);
  renderKcHistory(today, want);

  // Bottom status: state plainly whether the cloud log ran; the page itself does not depend on it.
  var days = (cardLog && cardLog.days) || [];
  var latest = days[0];
  var cloudNote;
  if (latest && latest.date === today) {
    cloudNote = "云端已更新（" + (cardLog.updated || today) + "，连续 " + (cardLog.streak || 1) + " 天）";
  } else if (latest) {
    cloudNote = "云端最近一次记录 " + latest.date;
  } else {
    cloudNote = "云端尚未记录";
  }
  document.getElementById("kcFoot").textContent =
    (isToday ? "今天这张" : "往期卡片") + "由页面按日期推算，不依赖云端 · " + cloudNote +
    " · " + hit.total + " 天一轮回 · " + (cardLib.note || "");

  var live = document.getElementById("kcLive");
  if (live && changed) {
    live.textContent = "已切换到 " + want + " " + weekdayOf(want) + " 的知识卡：" + (c.title || "");
  }
  document.getElementById("card").hidden = false;
}

function kcRowHtml(d, today, want, recorded) {
  var h = cardForDate(cardLib, d);
  if (!h) return "";
  var on = d === want;
  var notable = d === today || !!recorded[d];
  return '<li' + (on ? ' class="is-on"' : '') + '>' +
    '<button type="button" data-kc-date="' + escapeHtml(d) + '"' + (on ? ' aria-current="date"' : '') + '>' +
    '<span class="kc-hd">' + escapeHtml(d) + '<span class="kc-hw">' + weekdayOf(d) + '</span></span>' +
    '<span class="kc-hcat">' + escapeHtml(h.card.category || "—") + '</span>' +
    '<span class="kc-ht"><span class="kc-hid">' + escapeHtml(h.card.id) + '</span> ' + escapeHtml(h.card.title) + '</span>' +
    (d === today ? '<span class="kc-hnow">今天</span>' :
      recorded[d] ? '<span class="kc-hnow">云端已记录</span>' : "") +
    '</button></li>';
}

function renderKcHistory(today, want) {
  var recorded = {};
  ((cardLog && cardLog.days) || []).forEach(function (d) {
    if (d && d.date) recorded[d.date] = d.card_id;
  });
  var rows = [];
  for (var i = 0; i < KC_HISTORY_DAYS; i++) {
    var d = shiftDate(today, -i);
    if (dayDiff(kcEpoch(), d) < 0) break;
    var html = kcRowHtml(d, today, want, recorded);
    if (html) rows.push(html);
  }
  var box = document.getElementById("kcHist");
  var more = document.getElementById("kcMore");
  var head = rows.slice(0, KC_VISIBLE);
  var rest = rows.slice(KC_VISIBLE);
  // Re-rendering on date change would remount the "rest" region and kill any running height transition,
  // so it is only rebuilt when its markup actually differs.
  var restHtml = rest.length
    ? '<li class="kc-rest"><div class="kc-rest-clip"><ol class="kc-sub">' + rest.join("") + '</ol></div></li>'
    : "";
  if (box.getAttribute("data-rest") !== restHtml) {
    box.innerHTML = head.join("") + restHtml;
    box.setAttribute("data-rest", restHtml);
  } else {
    Array.prototype.forEach.call(box.querySelectorAll(":scope > li:not(.kc-rest)"), function (li, i) {
      li.className = head[i] && head[i].indexOf('class="is-on"') >= 0 ? "is-on" : "";
      var btn = li.querySelector("button");
      if (li.className === "is-on") btn.setAttribute("aria-current", "date"); else btn.removeAttribute("aria-current");
    });
  }
  var collapsed = !!rest.length && !kcExpanded;
  var sub = box.querySelector(".kc-sub");
  // Unlock layout synchronously so expanding measures 0fr → 1fr in the same frame as the class change.
  if (sub) sub.inert = collapsed;
  box.classList.toggle("is-collapsed", collapsed);
  if (more) {
    more.hidden = !rest.length;
    more.setAttribute("aria-expanded", kcExpanded ? "true" : "false");
    more.textContent = rest.length ? (kcExpanded ? "收起" : "展开全部 " + rows.length + " 天") : "展开全部";
    more.onclick = function () {
      kcExpanded = !kcExpanded;
      renderKcHistory(today, want);
    };
  }
  Array.prototype.forEach.call(box.querySelectorAll("button[data-kc-date]"), function (b) {
    b.addEventListener("click", function () {
      var target = b.getAttribute("data-kc-date");
      renderDailyCard(target);
      var title = document.getElementById("kcTitle");
      if (title) {
        title.setAttribute("tabindex", "-1");
        title.focus({ preventScroll: true });
      }
      var sec = document.getElementById("card");
      var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      var top = sec.getBoundingClientRect().top;
      if (top < 72 || top > window.innerHeight * 0.5) {
        window.scrollTo({ top: Math.max(0, sec.getBoundingClientRect().top + window.scrollY - 72), behavior: reduce ? "instant" : "smooth" });
      }
    });
  });
  // Drop inert rows from tab order if a previously focused row was collapsed away.
  if (collapsed && document.activeElement && box.contains(document.activeElement) && sub && sub.contains(document.activeElement)) {
    if (more) more.focus();
  }
}

function setupCardReview() {
  var input = document.getElementById("kcDate");
  var nav = document.getElementById("kcNav");
  var prev = document.getElementById("kcPrev");
  var next = document.getElementById("kcNext");
  var todayBtn = document.getElementById("kcToday");
  if (!input || !nav || !prev || !next || !todayBtn) return;

  input.addEventListener("change", function () {
    if (input.value) renderDailyCard(input.value);
  });
  prev.addEventListener("click", function () {
    renderDailyCard(shiftDate(kcSelected || shanghaiToday(), -1));
  });
  next.addEventListener("click", function () {
    renderDailyCard(shiftDate(kcSelected || shanghaiToday(), 1));
  });
  todayBtn.addEventListener("click", function () {
    renderDailyCard(shanghaiToday());
  });

  // Keyboard: Left/Right/Home/End move between enabled segments; Enter/Space activate natively.
  nav.addEventListener("keydown", function (ev) {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (keys.indexOf(ev.key) < 0) return;
    var btns = Array.prototype.slice.call(nav.querySelectorAll(".kc-nav-btn:not(:disabled)"));
    if (!btns.length) return;
    ev.preventDefault();
    var i = btns.indexOf(document.activeElement);
    var target;
    if (ev.key === "Home") target = btns[0];
    else if (ev.key === "End") target = btns[btns.length - 1];
    else if (ev.key === "ArrowLeft") target = btns[(i - 1 + btns.length) % btns.length];
    else target = btns[(i + 1) % btns.length];
    if (target) target.focus();
  });
}
