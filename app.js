import {sess, saveSess, setOnExpired, authCall, api, get, getAll, post, patch, runWorker} from "./api.js";
import {withRunningBalance} from "./ledger.js";

function signOut() {
  saveSess(null); if ($("dlg").open) $("dlg").close();
  Object.assign(store, {balances: [], ref: [], tx: [], xau: null, xauFailed: false, warn: null, err: null, admin: false, loading: false, meta: {}});
  Object.assign(state, {tab: 0, search: "", refSearch: "", sel: null, filter: "All", fab: false, from: "", to: ""});
  try { sessionStorage.clear(); } catch {}
  render();
}

"use strict";
/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const has = (s, q) => String(s).toLowerCase().includes(q.toLowerCase());
/* ---- display units: stored amounts are minor units (cent, fils, mg); show USD, AED, g ---- */
function buildMeta(rows) {
  const m = {};
  for (const r of rows || []) {
    const name = String(r.Currency ?? "").trim(); if (!name) continue;
    const g = name.match(/^MG(\d+K)$/i);
    const code = String(r.currencycode ?? "").trim().toUpperCase();
    m[name] = {scale: Number(r.scale) > 0 ? Number(r.scale) : 1,
               label: g ? "G" + g[1].toUpperCase() : /^[A-Z]{3}$/.test(code) ? code : name.replace(/_+$/, "")};
  }
  return m;
}
const meta = name => store.meta[name] || {scale: 1, label: name};
const unit = name => meta(name).label;
const decs = name => Math.max(0, Math.round(Math.log10(meta(name).scale)));
const fmtAmt = (raw, name) => (Number(raw) / meta(name).scale).toLocaleString("en-US", {minimumFractionDigits: decs(name), maximumFractionDigits: decs(name)});
const plainAmt = (raw, name) => (Number(raw) / meta(name).scale).toFixed(decs(name));
const num3 = n => Number(n).toLocaleString("en-US", {minimumFractionDigits: 3, maximumFractionDigits: 3});
function snack(msg) {
  const s = $("snack"); s.textContent = msg; s.hidden = false;
  clearTimeout(snack.t); snack.t = setTimeout(() => s.hidden = true, 4500);
}
const state = {tab: 0, search: "", refSearch: "", sel: null, filter: "All", fab: false, from: "", to: ""};
const store = {balances: [], ref: [], xau: null, xauFailed: false, tx: [], warn: null, err: null, loading: false, admin: false, cur: [], meta: {}};
try { Object.assign(state, JSON.parse(sessionStorage.getItem("st") || "{}")); } catch {}
const save = () => { try { sessionStorage.setItem("st", JSON.stringify(state)); } catch {} };

/* ---------- data loading ---------- */
async function loadBalances() {
  store.loading = true; store.err = null; render();
  try { store.balances = await get("quebalance?select=*"); }
  catch (e) { store.err = e.message; }
  store.loading = false; render();
}
async function loadRef(update) {
  store.loading = true; store.err = null; render();
  try {
    if (update) {
      try { await runWorker(); store.warn = null; }
      catch (e) { store.warn = "Update failed: " + e.message; }
    }
    try {
      store.cur = await get("tblCurrencies?select=currencycode,rate");
      const u = store.cur.find(c => c.currencycode === "USD");
      store.xau = u ? Number(u.rate) : null; store.xauFailed = store.xau == null;
    } catch { store.cur = []; store.xau = null; store.xauFailed = true; }
    store.ref = await get("querefbalance?select=*");
  } catch (e) { store.err = e.message; }
  store.loading = false; render();
}
async function loadTx() {
  const b = state.sel; if (!b) return;
  store.loading = true; store.err = null; render();
  try {
    const q = v => '"' + String(v).replace(/"/g, '\\"') + '"';
    const or = `(and(creditor.eq.${q(b.creditor)},debtor.eq.${q(b.debtor)}),and(creditor.eq.${q(b.debtor)},debtor.eq.${q(b.creditor)}))`;
    store.tx = withRunningBalance(await getAll("quetransactions?select=*&currency=eq." + encodeURIComponent(b.currency) + "&or=" + encodeURIComponent(or) + "&order=transid_pk"), b.creditor);
  } catch (e) { store.err = e.message; }
  store.loading = false; render();
}

/* ---------- views ---------- */
function errBlock(retry) {
  return `<p class="err">Error: ${esc(store.err)}</p><button data-act="${retry}">Retry</button>`;
}
function viewBalances() {
  if (store.loading && !store.balances.length) return `<p class="muted">Loading…</p>`;
  if (store.err) return errBlock("reloadBal");
  const l = store.balances.filter(b => has(b.creditor, state.search) || has(b.debtor, state.search));
  const q = state.search.trim().toLowerCase(), tot = {};
  for (const b of l) {
    let v = q ? (b.creditor.toLowerCase() === q ? b.balance : b.debtor.toLowerCase() === q ? -b.balance : 0) : b.balance;
    tot[b.currency] = (tot[b.currency] || 0) + v;
  }
  const totHtml = l.length ? `<div class="card"><div class="lbl">${q ? "Net for " + esc(state.search.trim()) : "Total outstanding"} (per currency)</div>
    <div class="row" style="margin-top:6px">${Object.entries(tot).map(([c, v]) =>
      `<span class="box" style="flex:none;color:${v < 0 ? "var(--err)" : "var(--ok)"}"><b>${esc(unit(c))}</b> ${fmtAmt(v, c)}</span>`).join("")}</div></div>` : "";
  return `<h1>Beneficiary Balances</h1>
  <div class="row"><input class="search" id="q" placeholder="Search person…" value="${esc(state.search)}" style="flex:1">
  <button data-act="reloadBal" title="Refresh">⟳</button></div>
  ${totHtml}
  <div class="list">${l.map(b => `<div class="card click" data-sel='${esc(JSON.stringify(b))}'>
    <b>Creditor: ${esc(b.creditor)}</b><div>Debtor: ${esc(b.debtor)}</div>
    <div>Currency: ${esc(unit(b.currency))}</div><div>Balance: ${esc(fmtAmt(b.balance, b.currency))}</div></div>`).join("") || `<p class="muted">No balances found.</p>`}</div>`;
}
function filteredTx() {
  const b = state.sel;
  return [...store.tx].reverse().filter(t => {
    const d = (t.trans_time || "").split("T")[0];
    if (state.from && (!d || d < state.from)) return false;
    if (state.to && (!d || d > state.to)) return false;
    return state.filter === "Credits" ? t.creditor === b.creditor : state.filter === "Debits" ? t.creditor === b.debtor : true;
  });
}
function exportCsv() {
  const b = state.sel, l = filteredTx();
  const cell = v => { let x = String(v ?? ""); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
  const rows = [["ID","Date","Creditor","Debtor","Currency","Amount","Description","Attachment","Cumulative balance (in favour of " + b.creditor + ")"]]
    .concat(l.map(t => [t.transid_pk, (t.trans_time || "").split("T")[0], t.creditor, t.debtor, unit(t.currency), plainAmt(t.trans_amount, t.currency), t.description, t.attachment, plainAmt(t.running, t.currency)]));
  const csv = "\ufeff" + rows.map(r => r.map((v, i) => i === 0 || ((i === 5 || i === 8) && r !== rows[0]) ? String(v ?? "") : cell(v)).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], {type: "text/csv;charset=utf-8"}));
  a.download = `transactions_${b.creditor}_${b.debtor}_${unit(b.currency)}.csv`.replace(/[^\w.-]+/g, "_");
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const owes = (v, b, cur) => v === 0 ? "Settled" :
  `${v > 0 ? b.debtor : b.creditor} owes ${v > 0 ? b.creditor : b.debtor} ${fmtAmt(Math.abs(v), cur)} ${unit(cur)}`;
function viewTx() {
  const b = state.sel;
  let html = `<button data-act="back">← Back</button>
  <h1 style="margin-top:12px">Transactions: ${esc(b.creditor)} &harr; ${esc(b.debtor)}</h1>
  <div class="row">${["All","Credits","Debits"].map(t => `<button class="chip ${state.filter===t?"on":""}" data-filter="${t}">${t}</button>`).join("")}
  <button data-act="reloadTx" title="Refresh">⟳</button><button data-act="csv">⬇ CSV</button></div>
  <div class="row" style="margin-top:8px"><label style="margin:0">From</label><input type="date" id="df" value="${esc(state.from)}" style="width:auto">
  <label style="margin:0">To</label><input type="date" id="dt" value="${esc(state.to)}" style="width:auto">
  ${state.from || state.to ? `<button data-act="clrDates">Clear</button>` : ""}</div>`;
  if (store.loading && !store.tx.length) return html + `<p class="muted">Loading…</p>`;
  if (store.err) return html + errBlock("reloadTx");
  const l = filteredTx();
  const last = store.tx[store.tx.length - 1];
  html += `<div class="card"><div class="lbl">Current cumulative balance (all transactions)</div><div class="total">${esc(owes(last ? last.running : 0, b, b.currency))}</div></div>`;
  const sum = l.reduce((a, t) => a + (t.creditor === b.creditor ? 1 : -1) * Number(t.trans_amount || 0), 0);
  return html + `<p class="muted">${l.length} transaction(s) · net ${esc(fmtAmt(sum, b.currency))} ${esc(unit(b.currency))} in favour of ${esc(b.creditor)}</p>` + (l.map(t => {
    const url = /^https?:\/\//i.test(t.attachment || "") ? t.attachment : null;
    return `<div class="card click ${t.creditor === b.creditor ? "credit" : "debit"}" data-edit="${esc(t.transid_pk)}">
      <b>Creditor: ${esc(t.creditor)}</b><div><b>Amount: ${esc(fmtAmt(t.trans_amount, t.currency))} ${esc(unit(t.currency))}</b></div>
      ${t.description ? `<div>Description: ${esc(t.description)}</div>` : ""}
      ${t.trans_time ? `<div>Date: ${esc(t.trans_time.split("T")[0])}</div>` : ""}
      <div class="run">Balance after: ${esc(owes(t.running, b, t.currency))}</div>
      ${url ? `<div><a href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-link>View Attachment</a></div>` : ""}
    </div>`;}).join("") || `<p class="muted">No transactions.</p>`);
}
function viewRef() {
  const last = store.ref.map(r => r.last_updated).filter(Boolean).sort().pop();
  const lastTxt = last ? (last.includes("T") ? last.replace("T", " ").split(".")[0] : last) : (store.loading ? "Loading…" : "Unknown");
  const xau = store.xau != null ? Number(store.xau).toFixed(2) : store.xauFailed ? "Unavailable" : "Loading…";
  const rate = c => { const r = store.cur.find(x => x.currencycode === c); const v = r ? Number(r.rate) : NaN; return Number.isFinite(v) && v > 0 ? v : null; };
  const g24 = rate("TRYO24K") ?? 31.1035, g21 = rate("TRYO21K") ?? 31.1035 * 24 / 21;
  const usd = rate("USD"), syp = rate("SYP");
  const fmt = (v, d) => v == null ? (store.xauFailed ? "Unavailable" : "Loading…")
    : Number(v).toLocaleString("en-US", {minimumFractionDigits: d, maximumFractionDigits: d});
  let html = `<div class="row"><div class="box"><div class="lbl">Rates update (GMT):</div>${esc(lastTxt)}</div>
    <div class="box" style="flex:2 1 260px"><div class="lbl">Gold prices</div>
      <div class="row between"><span>Troy oz 24K (USD)</span><b style="color:var(--pri)">${fmt(usd, 2)}</b></div>
      <div class="row between"><span>Gram 24K (USD)</span><b style="color:var(--pri)">${fmt(usd && usd / g24, 2)}</b></div>
      <div class="row between"><span>Gram 21K (SYP)</span><b style="color:var(--pri)">${fmt(syp && syp / g21, 0)}</b></div>
      <div class="row between"><span>1 USD = SYP</span><b style="color:var(--pri)">${fmt(usd && syp && syp / usd, 2)}</b></div></div></div>
    ${store.warn ? `<p class="err lbl" style="color:var(--err)">${esc(store.warn)}</p>` : ""}
    <div class="row" style="margin-top:12px"><input class="search" id="rq" placeholder="Search person…" value="${esc(state.refSearch)}" style="flex:1">
    <button data-act="reloadRef" title="Refresh">⟳</button></div>`;
  if (store.loading && !store.ref.length) return html + `<p class="muted">Loading…</p>`;
  if (store.err) return html + errBlock("reloadRef");
  const s = state.refSearch;
  const l = store.ref.filter(r => has(r.creditor, s) || has(r.debtor, s));
  const total = l.reduce((a, r) => a + Number(r.ref_blnc || 0), 0);
  html += `<div class="card row between"><b>Total outstanding${s ? " (filtered)" : ""}<br><span class="lbl">${l.length} pair(s)</span></b>
    <span class="total">${num3(total)} <small>G24K</small></span></div>`;
  const sl = s.trim().toLowerCase();
  if (sl && l.some(r => r.creditor.toLowerCase() === sl || r.debtor.toLowerCase() === sl)) {
    const net = l.reduce((a, r) => r.creditor.toLowerCase() === sl ? a + Number(r.ref_blnc)
                                  : r.debtor.toLowerCase() === sl ? a - Number(r.ref_blnc) : a, 0);
    const c = net >= 0 ? "var(--ok)" : "var(--err)";
    html += `<div class="card row between" style="color:${c}"><b>Net Total for:<br>${esc(s.trim())}</b><span class="total">${num3(net)}</span></div>`;
  }
  return html + (l.map(r => `<div class="card"><b>Creditor: ${esc(r.creditor)}</b><div>Debtor: ${esc(r.debtor)}</div>
    <div style="color:var(--pri);font-weight:700">Ref Balance: ${num3(r.ref_blnc)} G24K</div></div>`).join("")
    || `<p class="muted">${s ? "No results found." : "No reference balances found."}</p>`);
}
function viewLogin() {
  return `<h1>Sign in</h1><form id="lf" class="card">
    <label>Email</label><input id="le" type="email" autocomplete="username" required>
    <label>Password</label><input id="lp" type="password" autocomplete="current-password" required>
    <p class="err" id="lerr"></p><button class="primary" id="lb" style="width:100%">Sign in</button></form>
    <p class="muted">Accounts are created by the administrator.</p>`;
}
const userBar = () => `<div class="row between" style="margin-bottom:8px"><span class="lbl">${esc(sess?.email || "")}${store.admin ? " · admin" : ""}</span>
  <button data-act="logout">Sign out</button></div>`;
function renderFab() {
  const f = $("fab");
  if (!store.admin || state.tab !== 0) { f.innerHTML = ""; return; }
  if (state.sel) { f.innerHTML = `<button class="primary main" data-add="tx" title="Add transaction">+</button>`; return; }
  f.innerHTML = (state.fab ? `<button data-add="ben">👤 New Person</button><button data-add="cur">⚙ New Currency</button><button data-add="tx">🛒 New Transaction</button>` : "")
    + `<button class="primary main" data-fab>${state.fab ? "×" : "+"}</button>`;
}
function render() {
  document.querySelector("nav").hidden = !sess;
  if (!sess) { $("app").innerHTML = viewLogin(); $("fab").innerHTML = ""; return; }
  const a = document.activeElement, id = a && a.id, pos = a && a.selectionStart;
  $("app").innerHTML = userBar() + (state.tab === 1 ? viewRef() : state.sel ? viewTx() : viewBalances());
  $("tab0").className = state.tab === 0 ? "on" : ""; $("tab1").className = state.tab === 1 ? "on" : "";
  renderFab(); save();
  if (id && $(id)) { $(id).focus(); try { $(id).setSelectionRange(pos, pos); } catch {} }
}

/* ---------- dialogs ---------- */
const dlg = $("dlg");
function openDlg(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
function closeDlg() { dlg.close(); }
function formDlg(title, fields, onSave, saveText = "Save") {
  openDlg(`<form method="dialog" id="f"><h3 style="margin-top:0">${title}</h3><p class="err" id="fe"></p>${fields}
    <div class="row between" style="margin-top:16px"><button type="button" id="cx">Cancel</button><button class="primary" id="sv">${saveText}</button></div></form>`);
  $("cx").onclick = closeDlg;
  $("f").onsubmit = async e => {
    e.preventDefault(); const sv = $("sv"); sv.disabled = true; $("fe").textContent = "";
    try { await onSave(); closeDlg(); } catch (x) { $("fe").textContent = x.message; sv.disabled = false; }
  };
}
const today = () => new Date().toISOString().slice(0, 10);

function addSimple(title, label, table, col, after) {
  formDlg(title, `<label>${label}</label><input id="v" required autofocus>`, async () => {
    const v = $("v").value.trim(); if (!v) throw new Error("Required");
    await post(table, {[col]: v}); after();
  });
}
async function addTransaction() {
  const pair = state.sel;
  openDlg(`<p class="muted">Loading…</p>`);
  let bens, curs;
  try { [bens, curs] = await Promise.all([get("quebeneficiaries?select=*"), get("quecurrencies?select=*")]); }
  catch (e) { openDlg(`<p class="err">Load Error: ${esc(e.message)}</p><button id="cl">Close</button>`); $("cl").onclick = closeDlg; return; }
  const opts = (l, id, nm) => `<option value="">Select…</option>` + l.map(x => `<option value="${esc(x[id])}">${esc(x[nm])}</option>`).join("");
  formDlg("Add Transaction", `
    <label>Transaction Date</label><input type="date" id="d" value="${today()}" required>
    <label>Sender</label><select id="s" required>${opts(bens, "BeneficiaryID_PK", "BeneficiaryName")}</select>
    <label>Receiver</label><select id="r" required>${opts(bens, "BeneficiaryID_PK", "BeneficiaryName")}</select>
    <label>Paid By (optional)</label><select id="p">${opts(bens, "BeneficiaryID_PK", "BeneficiaryName").replace("Select…", "Nobody else")}</select>
    <label>Currency</label><select id="c" required><option value="">Select…</option>${curs.map(x => `<option value="${esc(x.CurrencyID_PK)}">${esc(unit(x.Currency))}</option>`).join("")}</select>
    <label id="ah">Amount</label><input id="a" type="number" step="any" inputmode="decimal" required>
    <label>Description</label><input id="ds"><label>Attachment (URL)</label><input id="at" type="url">`,
  async () => {
    const cur = curs.find(x => String(x.CurrencyID_PK) === $("c").value);
    const txt = $("a").value.trim();
    if (!$("s").value || !$("r").value || !cur || !/^-?\d+(\.\d+)?$/.test(txt)) throw new Error("Please fill all required fields correctly.");
    if ((txt.split(".")[1] || "").length > decs(cur.Currency)) throw new Error(`${unit(cur.Currency)} allows at most ${decs(cur.Currency)} decimal places.`);
    const amt = Math.round(Number(txt) * meta(cur.Currency).scale);
    const payer = $("p").value;
    if (payer && (payer === $("s").value || payer === $("r").value)) throw new Error("Paid By must be different from Sender and Receiver.");
    const entry = {
      senderid_fk: +$("s").value, reciverid_fk: +$("r").value, currencyid_fk: +$("c").value,
      trans_amount: amt, description: $("ds").value.trim() || null, attachment: $("at").value.trim() || null,
      trans_time: $("d").value + "T00:00:00Z"
    };
    const rows = [entry];
    if (payer) {
      const note = "Paid by " + $("p").selectedOptions[0].textContent;
      entry.description = entry.description ? `${entry.description} (${note})` : note;
      rows.push({...entry, senderid_fk: +payer, reciverid_fk: entry.senderid_fk});
    }
    await post("tblTransactions_00", rows); // one request: both rows are saved, or neither
    snack(payer ? "2 transactions have been added" : "Transaction has been successfully added"); loadBalances(); if (state.sel) loadTx();
  });
  if (pair) {
    const pick = (id, text) => { const o = [...$(id).options].find(o => o.textContent === text); if (o) $(id).value = o.value; };
    pick("s", pair.creditor); pick("r", pair.debtor);
    const c = curs.find(x => x.Currency === pair.currency); if (c) $("c").value = c.CurrencyID_PK;
    $("ah").textContent = c ? "Amount (in " + unit(c.Currency) + ")" : "Amount";
  }
  $("c").onchange = () => {
    const cur = curs.find(x => String(x.CurrencyID_PK) === $("c").value);
    $("ah").textContent = cur ? "Amount (in " + unit(cur.Currency) + ")" : "Amount";
  };
}
function editTransaction(t) {
  formDlg("Edit Transaction", `
    <label>Date</label><input type="date" id="d" value="${esc((t.trans_time || today()).split("T")[0])}" required>
    <label>Description</label><input id="ds" value="${esc(t.description || "")}">
    <label>Attachment URL</label><input id="at" value="${esc(t.attachment || "")}">`,
  async () => {
    await patch("tblTransactions_00", "transid_pk=eq." + encodeURIComponent(t.transid_pk), {
      description: $("ds").value.trim() || null, attachment: $("at").value.trim() || null,
      trans_time: $("d").value + "T00:00:00Z"
    });
    loadTx();
  }, "Update");
}

/* ---------- events ---------- */
document.addEventListener("click", e => {
  const t = e.target;
  if (t.closest("[data-link]")) return;
  const act = t.closest("[data-act]")?.dataset.act;
  if (act === "reloadBal") return loadBalances();
  if (act === "reloadTx") return loadTx();
  if (act === "logout") return signOut();
  if (act === "csv") return exportCsv();
  if (act === "clrDates") { state.from = state.to = ""; return render(); }
  if (act === "reloadRef") return loadRef(true);
  if (act === "back") { state.sel = null; store.tx = []; state.filter = "All"; state.from = state.to = ""; return render(); }
  const sel = t.closest("[data-sel]"); if (sel) { state.sel = JSON.parse(sel.dataset.sel); store.tx = []; state.fab = false; render(); return loadTx(); }
  const ed = t.closest("[data-edit]"); if (ed) { if (!store.admin) return; const tx = store.tx.find(x => String(x.transid_pk) === ed.dataset.edit); if (tx) editTransaction(tx); return; }
  const f = t.closest("[data-filter]"); if (f) { state.filter = f.dataset.filter; return render(); }
  if (t.closest("[data-fab]")) { state.fab = !state.fab; return renderFab(); }
  const add = t.closest("[data-add]")?.dataset.add;
  if (add) {
    state.fab = false; renderFab();
    if (add === "ben") addSimple("Add Beneficiary", "Name", "tblBeneficiaries", "BeneficiaryName", loadBalances);
    if (add === "cur") addSimple("Add Currency", "Currency code", "tblCurrencies", "Currency", loadBalances);
    if (add === "tx") addTransaction();
  }
});
document.addEventListener("submit", async e => {
  if (e.target.id !== "lf") return;
  e.preventDefault();
  const b = $("lb"), er = $("lerr"); b.disabled = true; er.textContent = "";
  try { await authCall("password", {email: $("le").value.trim(), password: $("lp").value}); boot(); }
  catch (x) { er.textContent = x.message; b.disabled = false; }
});
document.addEventListener("change", e => {
  if (e.target.id === "df") { state.from = e.target.value; render(); }
  if (e.target.id === "dt") { state.to = e.target.value; render(); }
});
document.addEventListener("input", e => {
  if (e.target.id === "q") { state.search = e.target.value; render(); }
  if (e.target.id === "rq") { state.refSearch = e.target.value; render(); }
});
$("tab0").onclick = () => { state.tab = 0; state.fab = false; render(); };
$("tab1").onclick = () => { state.tab = 1; state.fab = false; render(); if (!store.ref.length) loadRef(false); };

/* ---------- start ---------- */
async function boot() {
  render();
  if (!sess) return;
  try {
    store.admin = (await api("/rest/v1/rpc/is_admin", {method: "POST", headers: {"Content-Type": "application/json"}, body: "{}"})) === true;
  } catch (e) { if (sess) snack(e.message); }
  if (!sess) return;
  try { store.meta = buildMeta(await get("tblCurrencies?select=Currency,currencycode,scale")); } catch {}
  render();
  if (!sessionStorage.getItem("workerRan")) {
    sessionStorage.setItem("workerRan", "1");
    try { await runWorker(); } catch (e) { snack("Could not update data: " + e.message); }
  }
  loadBalances();
  if (state.sel) loadTx();
  if (state.tab === 1) loadRef(false);
}
setOnExpired(signOut);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
boot();
