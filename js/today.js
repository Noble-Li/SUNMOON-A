/* Today rendering. Shared row helpers remain compatible with the archive. */
function announcementType(it) {
  // The current feed has no type field. Prefer explicit future metadata, then
  // classify only evidence present in the title or source URL.
  if (it.type || it.category) return it.type || it.category;
  var title = it.title || "", url = it.url || "";
  if (/更正|补正|延期/.test(title)) return "更正";
  if (/终止|废标|流标/.test(title)) return "终止";
  if (/候选/.test(title)) return "候选公示";
  if (/成交/.test(title)) return "成交";
  if (/中标/.test(title) || /\/zbgg\//.test(url)) return "中标";
  if (/意向/.test(title)) return "采购意向";
  if (/征求意见/.test(title)) return "征求意见";
  if (/合同/.test(title)) return "合同";
  if (/单一来源/.test(title)) return "单一来源";
  if (/比选/.test(title)) return "比选";
  if (/招标/.test(title) || /\/gkzb\//.test(url)) return "招标";
  if (/开标/.test(title)) return "开标";
  return "公告";
}

function sourceLink(url) {
  // Feed URLs open in a new tab. Reject executable and other non-web schemes.
  return /^https?:\/\//i.test(url || "") ? url : "";
}

function itemHtml(it, showDate, isNew) {
  var title = escapeHtml(it.title || "未命名公告");
  var url = sourceLink(it.url), date = escapeHtml(it.publish_date || "未注明");
  var p = ['<article class="lg-row"><div class="lg-main">'];
  p.push('<div class="lg-status"><span class="lg-type">' + escapeHtml(announcementType(it)) + '</span>');
  if (it.id) p.push('<span class="lg-id">' + escapeHtml(it.id) + '</span>');
  if (isNew) p.push('<span class="lg-new">本期新增</span>');
  p.push('</div><p class="lg-title" title="' + title + '">' + title + '</p>');
  p.push('<p class="lg-amount"><span>金额</span><b>' + escapeHtml(it.amount || "未公开") + '</b></p>');
  p.push('<div class="lg-meta"><span>采购人 <b>' + escapeHtml(it.buyer || "未公开") + '</b></span>');
  if (it.winner) p.push('<span>中标人 <b>' + escapeHtml(it.winner) + '</b></span>');
  p.push('</div><div class="lg-foot"><span>发布日期 <time' + (/^\d{4}-\d{2}-\d{2}$/.test(it.publish_date || "") ? ' datetime="' + date + '"' : '') + '>' + date + '</time></span>');
  if (url) {
    p.push('<a class="lg-source" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer" aria-label="查看原文，' + title + '，在新标签页打开">查看原文 ' + icon("link") + '</a>');
  } else {
    p.push('<span class="faint">暂无公开原文</span>');
  }
  p.push('</div>');
  // Retain detailed notes in archived issues. Today keeps the primary facts.
  if (it.note && !isNew) p.push('<p class="lg-note">' + escapeHtml(it.note) + '</p>');
  p.push('</div></article>');
  return p.join("");
}

function itemsHtml(items, showDate, isNew) {
  if (!Array.isArray(items) || !items.length) {
    return '<p class="lg-empty">本期暂无新增公告。<span class="lg-empty-detail">可查看下方关键日期，或前往历史归档。</span></p>';
  }
  return items.map(function (it) { return itemHtml(it, showDate, isNew); }).join("");
}

function upcomingHtml(u) {
  var match = /^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?$/.exec(u.date || "");
  var date = escapeHtml(match ? match[1] : u.date || "待定");
  var stamp = match ? '<time datetime="' + match[1] + (match[2] ? 'T' + match[2] + ':00+08:00' : '') + '">' + date + (match[2] ? '<span class="tl-clock">' + match[2] + '</span>' : '') + '</time>' : '<span>' + date + '</span>';
  return '<li><span class="tl-date">' + stamp + '</span><span class="tl-event">' + escapeHtml(u.event) + '</span>' +
    (u.detail ? '<span class="tl-detail">' + escapeHtml(u.detail) + '</span>' : '') + '</li>';
}

function renderToday(today, labels, behind) {
  var dateEl = document.getElementById("todayDateLong");
  dateEl.textContent = today.date + (today.weekday ? " · " + today.weekday : "");
  dateEl.setAttribute("datetime", today.date);
  document.getElementById("todayDate").setAttribute("datetime", today.date);
  document.getElementById("todayHeading").textContent = behind > 0 ? "最新一期" : "今日公告";
  document.getElementById("todayNewCount").textContent = (today.new_items || []).length;
  document.getElementById("todayNewHead").textContent = behind > 0 ? "本期新增" : "今日新增";
  var hero = document.getElementById("heroTodayBtn");
  if (hero && hero.firstChild) hero.firstChild.nodeValue = "查看今日公告";
  // core.js updates labels before this renderer. Keep its stale-data nav wording.
  var nav = document.getElementById("navToday");
  if (nav && behind <= 0) nav.textContent = "今日公告";
  var sumEl = document.getElementById("todaySummary");
  if (sumEl) sumEl.hidden = true;
  document.getElementById("todayNew").innerHTML = itemsHtml(today.new_items, true, true);
  var upcoming = (today.upcoming || []).slice().sort(function (a, b) {
    var ad = /^\d{4}-\d{2}-\d{2}/.test(a.date || ""), bd = /^\d{4}-\d{2}-\d{2}/.test(b.date || "");
    return ad && bd ? a.date.localeCompare(b.date) : Number(bd) - Number(ad);
  });
  document.getElementById("todayUpcomingCount").textContent = upcoming.length + " 项";
  document.getElementById("todayUpcoming").innerHTML = upcoming.map(upcomingHtml).join("") || '<li class="empty-line">近期暂无关键日期。</li>';
  // #limits is owned by the reference section, retaining its original API.
  var limitsEl = document.getElementById("limits"), consText = (today.constraints || "").trim();
  if (consText && consText !== "无") {
    document.getElementById("todayConstraints").textContent = consText;
    limitsEl.hidden = false;
  } else limitsEl.hidden = true;
  var stale = document.getElementById("staleNote");
  stale.hidden = behind < 1;
  stale.textContent = behind >= 1 ? "当前日期 " + cnToday() + "，最新一期截至 " + today.date + "。当日数据尚未更新。" : "";
  document.getElementById("today").setAttribute("aria-busy", "false");
}

function setupTodayNavigation() {
  var nav = document.querySelector(".nav-inner");
  if (!nav) return;
  function revealCurrent() {
    var current = nav.querySelector('[aria-current="true"]');
    if (!current) return;
    var box = current.getBoundingClientRect(), bounds = nav.getBoundingClientRect();
    if (box.left < bounds.left || box.right > bounds.right) {
      nav.scrollLeft += box.left - bounds.left - (bounds.width - box.width) / 2;
    }
  }
  // Keep the active link reachable when the mobile navigation overflows.
  new MutationObserver(revealCurrent).observe(nav, { attributes: true, subtree: true, attributeFilter: ["aria-current"] });
  window.addEventListener("resize", revealCurrent);
  revealCurrent();
}
window.addEventListener("DOMContentLoaded", setupTodayNavigation);
