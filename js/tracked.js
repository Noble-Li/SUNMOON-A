/* Tracked-project ledger: live filter, column sort, and row rendering. */
var trackedState = { rows: [], query: "", col: "id", dir: "asc", wired: false };

/* 只有「进行中 / 刚有更新」的状态用强调色；已结束、已中标等一律中性。 */
function trackedIsActiveStatus(status) {
  var s = String(status || "").trim();
  if (!s || s.indexOf("已结束") !== -1) return false;
  if (s === "候选人公示" || s === "新") return true;
  return s.indexOf("招标中") !== -1 || s.indexOf("比选中") !== -1 || s.indexOf("公告更新") !== -1 || s.indexOf("新增") !== -1 || s.indexOf("新") === 0;
}

function trackedNorm(s) {
  s = s == null ? "" : String(s);
  if (s.normalize) s = s.normalize("NFKC");
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

/* 金额排序取数值（单位：万元）。没有「万/元」数字的（未公示、未公开、空）视为缺失，永远排最后。 */
function trackedAmountValue(a) {
  if (a == null) return null;
  var s = String(a).replace(/[,，\s]/g, "");
  if (!/[万元]/.test(s)) return null;
  var m = s.match(/\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

function trackedSortValue(p, col) {
  if (col === "id") {
    var m = String(p.id || "").match(/(\d+)/);
    return m ? parseInt(m[1], 10) : null;
  }
  if (col === "amount") return trackedAmountValue(p.amount);
  if (col === "status") return String(p.status || "").trim() || null;
  var v = p[col];
  v = v == null ? "" : String(v).trim();
  return v || null;
}

function trackedCompare(a, b, col, dir) {
  var av = trackedSortValue(a.p, col), bv = trackedSortValue(b.p, col);
  var am = av === null, bm = bv === null;
  if (am || bm) {
    if (am && bm) return a.i - b.i;
    return am ? 1 : -1;
  }
  var d;
  if (typeof av === "number" && typeof bv === "number") d = av - bv;
  else d = String(av).localeCompare(String(bv), "zh-Hans-CN");
  if (d === 0) return a.i - b.i;
  return dir === "desc" ? -d : d;
}

function trackedHaystack(p) {
  return trackedNorm([p.id, p.name, p.buyer, p.amount, p.status, p.next_milestone, p.winner, p.note].join(" "));
}

function trackedCell(v) {
  var s = v == null ? "" : String(v).trim();
  return s ? escapeHtml(s) : '<span class="tr-dash">—</span>';
}

function trackedRowHtml(r) {
  var p = r.p;
  var status = p.status == null ? "" : String(p.status).trim();
  var statusCls = status ? "tr-status" + (trackedIsActiveStatus(status) ? " is-active" : "") : "tr-status tr-dash";
  return "<tr>" +
    '<td class="tracked-id">' + trackedCell(p.id) + "</td>" +
    '<td class="tr-name">' + trackedCell(p.name) + "</td>" +
    '<td class="tr-buyer">' + trackedCell(p.buyer) + "</td>" +
    '<td class="tr-amount">' + trackedCell(p.amount) + "</td>" +
    '<td class="' + statusCls + '">' + trackedCell(status) + "</td>" +
    '<td class="tr-next">' + trackedCell(p.next_milestone) + "</td>" +
    "</tr>";
}

function trackedEmptyHtml(q, total) {
  if (!total) return '<tr class="tr-empty"><td colspan="6">暂无跟踪项目。</td></tr>';
  var shown = q.length > 24 ? q.slice(0, 24) + "…" : q;
  return '<tr class="tr-empty"><td colspan="6">没有匹配「' + escapeHtml(shown) + "」的项目。可清空筛选，查看全部 " + total + " 个项目。</td></tr>";
}

function trackedRender() {
  var tbody = document.querySelector("#trackedTable tbody");
  if (!tbody) return;
  var thead = document.querySelector("#trackedTable thead");
  var input = document.getElementById("trackedFilter");
  var clearBtn = document.getElementById("trackedFilterClear");
  var countEl = document.getElementById("trackedResultCount");
  var total = trackedState.rows.length;
  var qRaw = trackedState.query.trim();
  var q = trackedNorm(qRaw);
  var list = trackedState.rows.filter(function (r) { return !q || r.h.indexOf(q) !== -1; });
  list.sort(function (a, b) { return trackedCompare(a, b, trackedState.col, trackedState.dir); });

  tbody.innerHTML = list.length ? list.map(trackedRowHtml).join("") : trackedEmptyHtml(qRaw, total);

  if (countEl) {
    if (!total) countEl.textContent = "共 0 个项目";
    else if (q) countEl.textContent = "显示 " + list.length + " / " + total + " 个项目";
    else countEl.textContent = "共 " + total + " 个项目";
    countEl.classList.toggle("is-filtered", !!q);
  }
  if (clearBtn) clearBtn.hidden = !(input && input.value);
  if (thead) {
    Array.prototype.forEach.call(thead.querySelectorAll("th[data-col]"), function (th) {
      var active = th.getAttribute("data-col") === trackedState.col;
      th.setAttribute("aria-sort", active ? (trackedState.dir === "asc" ? "ascending" : "descending") : "none");
    });
  }
}

function trackedClearFilter() {
  var input = document.getElementById("trackedFilter");
  if (input) input.value = "";
  trackedState.query = "";
  trackedRender();
}

function trackedWire() {
  if (trackedState.wired) return;
  var thead = document.querySelector("#trackedTable thead");
  var input = document.getElementById("trackedFilter");
  var clearBtn = document.getElementById("trackedFilterClear");
  if (!thead || !input) return;
  trackedState.wired = true;
  thead.addEventListener("click", function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest("button[data-sort]") : null;
    if (!btn) return;
    var col = btn.getAttribute("data-sort");
    if (col === trackedState.col) trackedState.dir = trackedState.dir === "asc" ? "desc" : "asc";
    else { trackedState.col = col; trackedState.dir = "asc"; }
    trackedRender();
  });
  input.addEventListener("input", function () {
    trackedState.query = input.value;
    trackedRender();
  });
  input.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && input.value) { ev.preventDefault(); trackedClearFilter(); }
  });
  if (clearBtn) clearBtn.addEventListener("click", function () {
    trackedClearFilter();
    input.focus();
  });
}

function renderTracked(tracked) {
  tracked = Array.isArray(tracked) ? tracked : [];
  var tbody = document.querySelector("#trackedTable tbody");
  if (!tbody) return;
  trackedState.rows = tracked.map(function (p, i) {
    p = p || {};
    return { p: p, i: i, h: trackedHaystack(p) };
  });
  if (tracked.length) {
    var tRange = "P01 到 P" + String(tracked.length).padStart(2, "0");
    var tTitle = document.getElementById("trackedTitle");
    var tCap = document.getElementById("trackedCaption");
    if (tTitle) tTitle.textContent = tRange + " 完整状态";
    if (tCap) tCap.textContent = tRange + " 跟踪项目表：编号、项目名称、采购人、金额、状态、下一关键节点";
  }
  trackedWire();
  trackedRender();
  var sec = document.getElementById("tracked");
  if (sec) sec.setAttribute("aria-busy", "false");
}
