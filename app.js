"use strict";
/* Flat Ledger. Talks directly to Supabase Auth and REST. All access rules are enforced by the database. */
const CFG = window.LEDGER_CONFIG || {};
const BASE = String(CFG.url || "").replace(/\/+$/, "");
const STORE = "flat-ledger-session";
const $app = document.getElementById("app");
const $sheet = document.getElementById("sheet");
let session = null, data = null, isOwner = false, refreshing = null;
const ui = { tab: "balances", flat: null, q: "", type: "", account: "", limit: 50, voided: false, range: 0, picking: false, hideTotals: false };
const picked = new Set();                          // ids of transactions ticked for a total

/* ---------- Language: English (default) or Arabic with right-to-left layout ---------- */
const LANG_KEY = "flat-ledger-lang";
let lang = "en";
try { lang = localStorage.getItem(LANG_KEY) === "ar" ? "ar" : "en"; } catch (e) { /* storage blocked */ }
const AR = {
  "Flat Ledger": "دفتر الشقق", "View only": "عرض فقط", "Refresh": "تحديث", "Menu": "القائمة", "Sections": "الأقسام",
  "Balances": "الأرصدة", "Statement": "كشف الحساب", "Costs": "التكاليف", "Rates": "الأسعار", "Charts": "الرسوم",
  "+ Rate": "سعر جديد", "+ Transaction": "حركة جديدة", "Updated": "تم التحديث",
  "There are no flats yet. Run the data import, or add a flat.": "لا توجد شقق بعد. شغّل استيراد البيانات أو أضف شقة.",
  "Add a flat": "إضافة شقة",
  "No flats have been shared with you yet. Ask the owner for access.": "لم تتم مشاركة أي شقة معك بعد. اطلب من المالك منحك الوصول.",
  "Gold repaid in advance": "ذهب مُسدَّد مقدماً", "Gold owed": "ذهب مستحق",
  "gold repaid in advance": "ذهب مُسدَّد مقدماً", "gold owed": "ذهب مستحق",
  "About ": "حوالي ", " at the {0} gold price": " بسعر الذهب بتاريخ {0}",
  "All flats shown here: {0}": "كل الشقق المعروضة هنا: {0}",
  "Unused funding (stays with its own flat)": "التمويل غير المستخدم (يبقى مع شقته)",
  "Unused funding": "التمويل غير المستخدم", "Funding received": "التمويل المستلم", "Costs after refunds": "التكاليف بعد المستردات",
  "Gold sold": "الذهب المباع", "Gold repaid": "الذهب المُسدَّد", "Open statement": "فتح كشف الحساب",
  "Cost": "تكلفة", "Funding": "تمويل", "Refund": "استرداد", "Gold repayment": "تسديد ذهب",
  "Gold sold ": "ذهب مباع ", "Owed after ": "المستحق بعد ",
  "Costs minus refunds": "التكاليف ناقص المستردات", "{0} without a rate, not included": "{0} بدون سعر، غير محسوبة",
  "SYP (old)": "ليرة سورية (قديمة)", "21k gold": "ذهب عيار 21",
  "Totals of selected transactions": "مجاميع الحركات المحددة", "{0} selected": "{0} محددة",
  "Show totals": "إظهار المجاميع", "Hide totals": "إخفاء المجاميع",
  "{0} hidden by search or filters, still counted": "{0} مخفية بسبب البحث أو الفلاتر، لكنها محسوبة",
  "Tap transactions to add them up.": "المس الحركات لجمعها.",
  "Gold actually sold by these entries: ": "الذهب المباع فعلياً بهذه الحركات: ",
  "Each entry uses the rates of its own date. The 21k gold total is the value of the amounts, not the gold you owe.": "كل حركة تُحسب بأسعار تاريخها. مجموع ذهب عيار 21 هو قيمة المبالغ، وليس الذهب المستحق عليك.",
  "Select all {0} shown": "تحديد كل الـ {0} المعروضة", "Clear": "مسح", "Done": "تم", "Select to add up": "تحديد للجمع", "Download CSV": "تنزيل CSV",
  "{0} transactions, newest first": "{0} حركة، الأحدث أولاً", "Show more": "عرض المزيد", "No transactions match.": "لا توجد حركات مطابقة.", "Cancelled": "ملغاة",
  "Search note, date or amount": "ابحث في الوصف أو التاريخ أو المبلغ", "Search": "بحث", "Type": "النوع", "All types": "كل الأنواع",
  "Account": "الحساب", "All accounts": "كل الحسابات", "Show cancelled": "إظهار الملغاة", "Close": "إغلاق",
  "{0}: enter a number above zero. Use a point for decimals.": "{0}: أدخل رقماً أكبر من صفر. استخدم النقطة للكسور العشرية.",
  "{0}: use up to {1} decimal places.": "{0}: استخدم حتى {1} منازل عشرية.",
  "SYP per USD is {0}. This ledger uses OLD Syrian pounds (usually thousands per USD). Save this value anyway?": "سعر الليرة مقابل الدولار هو {0}. هذا الدفتر يستخدم الليرة السورية القديمة (عادة آلاف الليرات لكل دولار). هل تريد حفظ هذه القيمة؟",
  "SYP per gram is {0}. This ledger uses OLD Syrian pounds (usually over a million per gram). Save this value anyway?": "سعر الغرام بالليرة هو {0}. هذا الدفتر يستخدم الليرة السورية القديمة (عادة أكثر من مليون لكل غرام). هل تريد حفظ هذه القيمة؟",
  "Flat": "الشقة", "Date": "التاريخ", "Amount": "المبلغ", "In USD": "بالدولار", "In SYP (old)": "بالليرة (قديمة)", "In 21k gold": "بذهب عيار 21",
  "Unused funding after": "التمويل غير المستخدم بعد", "Gold sold by this entry": "الذهب المباع بهذه الحركة", "Gold owed after": "الذهب المستحق بعد",
  "Original note": "الملاحظة الأصلية", "Old sheet row": "رقم السطر في الجدول القديم", "To check": "للتدقيق", "Edit": "تعديل",
  "Cancel this transaction? It will no longer count in balances. You can restore it later.": "إلغاء هذه الحركة؟ لن تُحسب في الأرصدة. يمكنك استعادتها لاحقاً.",
  "Transaction cancelled": "تم إلغاء الحركة", "Cancel transaction": "إلغاء الحركة", "Cancelled transaction": "حركة ملغاة",
  "Restore": "استعادة", "Transaction restored": "تمت استعادة الحركة",
  "SYP per 1 USD (old pounds)": "ليرة سورية مقابل 1 دولار (قديمة)", "USD per gram, 21k gold": "دولار لكل غرام، ذهب عيار 21",
  "SYP per gram, 21k gold (old pounds)": "ليرة لكل غرام، ذهب عيار 21 (قديمة)", "Choose an account": "اختر حساباً",
  "21k gold (grams)": "ذهب عيار 21 (غرام)", "SYP (old pounds)": "ليرة سورية (قديمة)",
  "Rate needed for {0}": "السعر مطلوب بتاريخ {0}",
  "Enter the actual rate for this date. The transaction cannot be saved without it.": "أدخل السعر الفعلي لهذا التاريخ. لا يمكن حفظ الحركة بدونه.",
  "Edit transaction": "تعديل الحركة", "New transaction": "حركة جديدة", "Currency": "العملة", "Description": "الوصف", "Save transaction": "حفظ الحركة",
  "Choose a date.": "اختر تاريخاً.", "Choose an account.": "اختر حساباً.", "Enter the missing rate for {0}.": "أدخل السعر الناقص بتاريخ {0}.",
  "SYP per USD": "ليرة لكل دولار", "Gold price": "سعر الذهب", "SYP per gram": "ليرة لكل غرام", "USD per gram": "دولار لكل غرام", "Transaction saved": "تم حفظ الحركة",
  "Manage accounts": "إدارة الحسابات",
  "Each group includes the accounts under it. Do not add different levels together. Refunds are shown as minus.": "كل مجموعة تشمل الحسابات التي تحتها. لا تجمع مستويات مختلفة معاً. المستردات تظهر بالسالب.",
  "Paid: ": "المدفوع: ", " · {0} rows miss a rate, so a total may be incomplete": " · {0} حركة بدون سعر، لذلك قد يكون المجموع ناقصاً", "No costs yet.": "لا توجد تكاليف بعد.",
  "Accounts": "الحسابات",
  "You can have as many levels as you need. A group holds other accounts, and transactions go only to accounts that are not groups. Tap a line to rename it or to add an account under it.": "يمكنك إنشاء أي عدد من المستويات. المجموعة تحوي حسابات أخرى، والحركات تُسجَّل فقط في الحسابات التي ليست مجموعات. المس سطراً لتغيير اسمه أو لإضافة حساب تحته.",
  "+ New account": "حساب جديد", "Off": "متوقف", "Group": "مجموعة", "Name": "الاسم", "Arabic name (optional)": "الاسم بالعربية (اختياري)",
  "Available for new transactions": "متاح للحركات الجديدة", "Code {0} · Type: {1}": "الرمز {0} · النوع: {1}",
  "+ Add account under this one": "إضافة حساب تحت هذا الحساب", "No parent (new main account)": "بدون أصل (حساب رئيسي جديد)",
  "Choose a type": "اختر نوعاً", "Type (decides how amounts are counted)": "النوع (يحدد طريقة احتساب المبالغ)",
  "Type: {0}, the same as the account above.": "النوع: {0}، مثل الحساب الأعلى.",
  "Sub-account for the existing transactions": "حساب فرعي للحركات الموجودة", "Its Arabic name (optional)": "اسمه بالعربية (اختياري)",
  "New code: ": "الرمز الجديد: ",
  "{0} will become a group. Its {1} transaction(s), including any cancelled ones, will move to a first sub-account ({2}.1). Balances stay the same.": "سيصبح {0} مجموعة. سيتم نقل حركاته ({1}) بما فيها الملغاة إلى أول حساب فرعي ({2}.1). تبقى الأرصدة كما هي.",
  "({0} will become a group)": "(سيصبح {0} مجموعة)", "Place under": "ضعه تحت", "This is a group (it will hold other accounts)": "هذه مجموعة (ستحوي حسابات أخرى)",
  "Edit account": "تعديل الحساب", "New account": "حساب جديد", "Save changes": "حفظ التغييرات", "Add account": "إضافة حساب", "Account saved": "تم حفظ الحساب",
  "Enter a name.": "أدخل اسماً.", "That account no longer exists. Close this form and tap Refresh.": "هذا الحساب لم يعد موجوداً. أغلق النموذج واضغط تحديث.",
  "Choose a type.": "اختر نوعاً.", "Name the sub-account for the existing transactions.": "اكتب اسماً للحساب الفرعي الذي ستنتقل إليه الحركات الموجودة.",
  "Turn \"{0}\" into a group?": "تحويل \"{0}\" إلى مجموعة؟", "Its {0} transaction(s) will move under it.": "سيتم نقل {0} حركة تحته.",
  "The app cannot undo this.": "لا يمكن التراجع عن هذا من التطبيق.",
  "The database needs one update first: run ledger_update_v5_2.sql in Supabase SQL Editor, then try again.": "تحتاج قاعدة البيانات إلى تحديث أولاً: شغّل ledger_update_v5_2.sql في Supabase SQL Editor ثم حاول مجدداً.",
  "That code was just used. Please try again.": "هذا الرمز استُخدم للتو. حاول مجدداً.", "Account {0} added": "تمت إضافة الحساب {0}",
  "SYP is in old Syrian pounds. Gold is sold at the SYP gold price for SYP costs and the USD gold price for USD costs.": "الليرة السورية هي القديمة. يُباع الذهب بسعر الذهب بالليرة للتكاليف بالليرة، وبسعر الذهب بالدولار للتكاليف بالدولار.",
  "Tap a date to edit it. Changing a rate recalculates balances.": "المس تاريخاً لتعديله. تغيير السعر يعيد حساب الأرصدة.",
  "USD per gram 21k": "دولار لكل غرام عيار 21", "SYP per gram 21k": "ليرة لكل غرام عيار 21", "Edit rate": "تعديل السعر", "New rate": "سعر جديد",
  "USD per gram, 21k": "دولار لكل غرام، عيار 21", "SYP per gram, 21k (needed for SYP costs)": "ليرة لكل غرام، عيار 21 (مطلوب للتكاليف بالليرة)",
  "Note": "ملاحظة", "Save rate": "حفظ السعر",
  "This date already has a rate. Close this form and tap that date to edit it.": "لهذا التاريخ سعر محفوظ. أغلق النموذج والمس التاريخ لتعديله.",
  "Enter SYP per USD or the USD gold price.": "أدخل سعر الليرة مقابل الدولار أو سعر الذهب بالدولار.", "Rate saved": "تم حفظ السعر",
  "21k gold price": "سعر ذهب عيار 21", "US dollar rate": "سعر الدولار", "SYP (old) per 1 USD": "ليرة (قديمة) لكل 1 دولار",
  "21k gold price in pounds": "سعر ذهب عيار 21 بالليرة", "SYP (old) per gram": "ليرة (قديمة) لكل غرام",
  "All": "الكل", "12 months": "12 شهراً", "6 months": "6 أشهر", "3 months": "3 أشهر", "Period": "الفترة",
  "No rates in this period.": "لا توجد أسعار في هذه الفترة.", "Change in this period: ": "التغير في هذه الفترة: ",
  "Low ": "الأدنى ", " · High ": " · الأعلى ", " · {0} dates": " · {0} تاريخ",
  "{0}, {1}, {2} to {3}. Latest {4}. Use left and right arrow keys to read each date.": "{0}، {1}، من {2} إلى {3}. الأحدث {4}. استخدم مفتاحي السهم لقراءة كل تاريخ.",
  "{0} to {1}. Tap or drag on a chart to read a date. A dashed line means no saved rate for more than 30 days. Lines between dates are not recorded rates. Periods count back from the latest saved rate. The Rates tab lists every value.": "من {0} إلى {1}. المس الرسم أو اسحب عليه لقراءة تاريخ. الخط المتقطع يعني عدم وجود سعر محفوظ لأكثر من 30 يوماً. الخطوط بين التواريخ ليست أسعاراً مسجلة. تُحسب الفترات رجوعاً من آخر سعر محفوظ. تبويب الأسعار يعرض كل القيم.",
  "There are no rates yet. Add them in the Rates tab.": "لا توجد أسعار بعد. أضفها من تبويب الأسعار.", "There are no rates to show yet.": "لا توجد أسعار لعرضها بعد.",
  "Signed in as {0}": "مسجّل الدخول: {0}", "Owner: you can add and change data.": "المالك: يمكنك إضافة البيانات وتعديلها.",
  "View only: you can see the flats shared with you.": "عرض فقط: يمكنك رؤية الشقق المشاركة معك.",
  "Change password": "تغيير كلمة المرور", "Sign out": "تسجيل الخروج", "Language": "اللغة",
  "Flat name": "اسم الشقة", "Add flat": "إضافة", "Flat added": "تمت إضافة الشقة", "New password": "كلمة المرور الجديدة", "Repeat new password": "أعد كتابة كلمة المرور الجديدة",
  "Use at least 8 characters.": "استخدم 8 أحرف على الأقل.", "The two passwords are different.": "كلمتا المرور مختلفتان.", "Password changed": "تم تغيير كلمة المرور",
  "Sign in": "تسجيل الدخول", "Sign in with the account created for you.": "سجّل الدخول بالحساب الذي أُنشئ لك.", "Email": "البريد الإلكتروني", "Password": "كلمة المرور",
  "Loading…": "جارٍ التحميل…", "Try again": "حاول مجدداً", "Your session ended. Please sign in again.": "انتهت الجلسة. سجّل الدخول مجدداً.",
  "Please sign in again.": "سجّل الدخول مجدداً.", "Cannot reach the server. Check your internet connection and config.js.": "تعذر الوصول إلى الخادم. تحقق من اتصال الإنترنت ومن ملف config.js.",
  "Nothing was changed. You may not have permission.": "لم يتغير شيء. ربما ليست لديك الصلاحية.", "Request failed ({0})": "فشل الطلب ({0})",
  "Flat Ledger setup": "إعداد دفتر الشقق",
  "Open config.js and enter your Supabase project URL and publishable key.": "افتح ملف config.js وأدخل رابط مشروع Supabase والمفتاح العام (publishable key).",
  "STOP: config.js contains a SECRET key. Remove it, revoke or replace that key in Supabase, and use the publishable key. A secret key bypasses all access rules.": "توقف: ملف config.js يحتوي مفتاحاً سرياً. احذفه، وألغِ هذا المفتاح أو استبدله في Supabase، واستخدم المفتاح العام. المفتاح السري يتجاوز كل قواعد الوصول."
};
const t = s => lang === "ar" && typeof s === "string" && Object.prototype.hasOwnProperty.call(AR, s) ? AR[s] : s;
const tf = (s, ...a) => t(s).replace(/\{(\d+)\}/g, (m, i) => a[i] === undefined ? m : a[i]);
const fail = (s, ...a) => new Error(tf(s, ...a));
const TR_ATTRS = new Set(["placeholder", "aria-label", "title"]);
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = t("Flat Ledger");
}
function setLang(next) {
  lang = next;
  try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* storage blocked */ }
  applyLang();
  if ($sheet.open) $sheet.close();
  if (data) render(); else if (session) start(); else showLogin();
}
const langButton = () => h("button", { type: "button", class: "slim", lang: lang === "ar" ? "en" : "ar", onclick: () => setLang(lang === "ar" ? "en" : "ar") },
  lang === "ar" ? "English" : "العربية");


/* ---------- DOM helper: text is always inserted as text, never as HTML ---------- */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "value" || k === "checked") el[k] = v;
    else el.setAttribute(k, v === true ? "" : TR_ATTRS.has(k) && typeof v === "string" ? t(v) : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(t(String(kid))));
  }
  return el;
}
const fmt = (n, d = 2) => n === null || n === undefined ? "—" :
  Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (text, cls) => h("span", { class: "num " + (cls || "") }, text);
const unit = c => c === "XAU21" ? "g" : c;
const money = (n, c) => num(fmt(n, c === "XAU21" ? 3 : c === "SYP" ? 0 + (Number(n) % 1 ? 2 : 0) : 2) + " " + unit(c));
const KINDS = { cost: "Cost", funding: "Funding", refund: "Refund", gold: "Gold repayment" };
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
function toast(msg) {
  const box = document.getElementById("toast"); box.textContent = t(msg); box.className = "show";
  clearTimeout(toast.t); toast.t = setTimeout(() => box.className = "", 3500);
}

/* ---------- Session and API ---------- */
function saveSession(s) {
  session = s;
  try { s ? localStorage.setItem(STORE, JSON.stringify(s)) : localStorage.removeItem(STORE); } catch (e) { /* storage blocked */ }
}
function loadSession() { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } }
async function call(path, { method = "GET", body, token, headers = {} } = {}) {
  const hd = { apikey: CFG.key, ...headers };
  if (token) hd.Authorization = "Bearer " + token;
  if (body !== undefined) hd["Content-Type"] = "application/json";
  let res;
  try { res = await fetch(BASE + path, { method, headers: hd, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch (e) { throw Object.assign(fail("Cannot reach the server. Check your internet connection and config.js."), { status: 0 }); }
  const text = await res.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }
  if (!res.ok) {
    const msg = json && (json.message || json.msg || json.error_description || json.error) || tf("Request failed ({0})", res.status);
    throw Object.assign(fail(msg), { status: res.status });
  }
  return json;
}
function toSession(r) {
  return { access_token: r.access_token, refresh_token: r.refresh_token, email: r.user && r.user.email,
           expires_at: Date.now() + (r.expires_in || 3600) * 1000 };
}
async function refresh() {
  if (!refreshing) refreshing = (async () => {
    // another open tab may already have renewed the session
    const other = loadSession();
    if (other && other.access_token !== session.access_token && other.expires_at > Date.now() + 60000) { session = other; return; }
    try {
      saveSession(toSession(await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: session.refresh_token } })));
    } catch (e) {
      if (e.status >= 400 && e.status < 500) { signOut(false); throw fail("Your session ended. Please sign in again."); }
      throw e;
    }
  })().finally(() => refreshing = null);
  return refreshing;
}
async function api(path, opts = {}) {
  if (!session) throw fail("Please sign in again.");
  if (session.expires_at < Date.now() + 60000) await refresh();
  try { return await call(path, { ...opts, token: session.access_token }); }
  catch (e) {
    if (e.status !== 401) throw e;
    await refresh();
    return call(path, { ...opts, token: session.access_token });
  }
}
async function all(table, query) {          // reads every row, 1000 at a time
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await api(`/rest/v1/${table}?${query}&limit=1000&offset=${offset}`);
    out.push(...page);
    if (page.length < 1000) return out;
  }
}
const write = (table, method, body, filter) =>
  api(`/rest/v1/${table}${filter ? "?" + filter : ""}`, { method, body, headers: { Prefer: "return=representation" } })
    .then(rows => {
      if (!rows || !rows.length) throw fail("Nothing was changed. You may not have permission.");
      return rows;
    });

async function loadData() {
  const [owner, ledgers, balances, statement, summary, accounts, rates, extra] = await Promise.all([
    api("/rest/v1/rpc/is_owner", { method: "POST", body: {} }),
    all("ledgers", "select=*&order=created_at.asc,name.asc"),
    all("v_balances", "select=*&order=ledger.asc"),
    all("v_statement", "select=*&order=txn_date.desc,day_order.desc,id.desc"),
    all("v_cost_summary", "select=*&order=ledger_id.asc,code.asc"),
    all("cost_accounts", "select=*&order=code.asc"),
    all("exchange_rates", "select=*&order=rate_date.desc"),
    all("transactions", "select=id,txn_date,ledger_id,cost_account_id,direction,currency_code,amount,description,original_note,old_row_no,review_flag,voided_at&order=txn_date.desc,day_order.desc,id.desc")
  ]);
  isOwner = owner === true;
  data = { ledgers, balances, statement, summary, accounts, rates,
           extra: new Map(extra.map(x => [x.id, x])), voided: extra.filter(x => x.voided_at) };
  if (!ledgers.some(l => l.id === ui.flat)) ui.flat = ledgers.length ? ledgers[0].id : null;
}
async function reload(message) {
  try { await loadData(); render(); if (message) toast(message); }
  catch (e) { if (session) toast(e.message); }
}

/* ---------- Sign in / out ---------- */
function showLogin(msg) {
  if ($sheet.open) $sheet.close();
  const email = h("input", { type: "email", id: "email", autocomplete: "username", required: true });
  const pass = h("input", { type: "password", id: "password", autocomplete: "current-password", required: true });
  const err = h("p", { class: "error", role: "alert" }, msg || "");
  const btn = h("button", { class: "primary", type: "submit" }, "Sign in");
  $app.replaceChildren(h("form", { class: "login", onsubmit: async e => {
    e.preventDefault(); err.textContent = ""; btn.disabled = true;
    try {
      saveSession(toSession(await call("/auth/v1/token?grant_type=password", { method: "POST", body: { email: email.value.trim(), password: pass.value } })));
      await start();
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  } }, h("h1", {}, "Flat Ledger"), h("p", { class: "muted" }, "Sign in with the account created for you."),
    h("label", { for: "email" }, "Email"), email, h("label", { for: "password" }, "Password"), pass, btn, err, h("div", { class: "actions" }, langButton())));
}
function signOut(tellServer = true) {
  if (tellServer && session) call("/auth/v1/logout?scope=local", { method: "POST", token: session.access_token }).catch(() => {});
  saveSession(null); data = null; isOwner = false;
  Object.assign(ui, { tab: "balances", flat: null, q: "", type: "", account: "", limit: 50, voided: false, range: 0, picking: false });
  picked.clear();
  showLogin();
}
async function start() {
  $app.replaceChildren(h("p", { class: "center muted" }, "Loading…"));
  try { await loadData(); render(); }
  catch (e) {
    if (!session) return showLogin(e.message);
    $app.replaceChildren(h("div", { class: "login" }, h("p", { class: "error" }, e.message),
      h("button", { class: "primary", onclick: start }, "Try again"), h("button", { onclick: () => signOut() }, "Sign out")));
  }
}

/* ---------- Layout ---------- */
const TABS = [["balances", "Balances"], ["statement", "Statement"], ["costs", "Costs"], ["rates", "Rates"], ["charts", "Charts"]];
function render() {
  if (!data) return;
  const views = { balances: viewBalances, statement: viewStatement, costs: viewCosts, rates: viewRates, charts: viewCharts };
  chartDraws = [];
  $app.replaceChildren(
    h("header", {}, h("div", {}, h("h1", {}, "Flat Ledger", !isOwner && h("span", { class: "badge" }, "View only"))),
      h("div", {}, h("button", { onclick: () => reload("Updated") }, "Refresh"), " ", h("button", { onclick: menu }, "Menu"))),
    h("nav", { "aria-label": "Sections" }, TABS.map(([id, label]) => h("button", {
      "aria-current": ui.tab === id ? "page" : null,
      onclick: () => { ui.tab = id; render(); scrollTo(0, 0); } }, label))),
    h("main", {}, views[ui.tab]()));
  chartDraws.forEach(draw => draw());            // charts need their real width, so draw once on screen
  if (isOwner && ui.tab === "rates") $app.append(h("button", { class: "primary fab", onclick: () => rateForm() }, "+ Rate"));
  else if (isOwner && ui.tab !== "charts" && !(ui.tab === "statement" && ui.picking) && data.ledgers.length) $app.append(h("button", { class: "primary fab", onclick: () => txnForm() }, "+ Transaction"));
}
const noFlats = () => h("div", { class: "card" }, isOwner ?
  [h("p", {}, "There are no flats yet. Run the data import, or add a flat."), h("button", { class: "primary", onclick: flatForm }, "Add a flat")] :
  h("p", {}, "No flats have been shared with you yet. Ask the owner for access."));
const flatChips = () => h("div", { class: "chips" }, data.ledgers.map(l => h("button", {
  "aria-pressed": String(ui.flat === l.id), dir: "auto",
  onclick: () => { if (ui.flat !== l.id) picked.clear(); ui.flat = l.id; ui.limit = 50; render(); } }, l.name)));
const pairs = list => h("dl", {}, list.filter(Boolean).map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));

/* ---------- Balances ---------- */
function goldWords(g, lower) { const w = g < -0.00005 ? "Gold repaid in advance" : "Gold owed"; return t(lower ? w.toLowerCase() : w); }
function viewBalances() {
  if (!data.ledgers.length) return noFlats();
  const price = data.rates.find(r => r.usd_per_gram_21k && r.rate_date <= today());
  const worth = g => price && g > 0 ? h("div", { class: "small muted" }, "About ", num(fmt(g * price.usd_per_gram_21k) + " USD"), tf(" at the {0} gold price", price.rate_date)) : null;
  let total = 0, fund = 0;
  const cards = data.ledgers.map(l => {
    const b = data.balances.find(x => x.ledger_id === l.id) || { gold_owed_g: 0, unused_funding_usd: 0 };
    const rows = data.statement.filter(r => r.ledger_id === l.id);
    const sum = (f, v) => rows.filter(f).reduce((s, r) => s + Number(v(r) || 0), 0);
    const g = Number(b.gold_owed_g); total += g; fund += Number(b.unused_funding_usd);
    return h("section", { class: "card" }, h("h2", { dir: "auto" }, l.name),
      h("div", { class: "goldbox" }, h("div", { class: "small" }, goldWords(g)), h("div", { class: "big goldtext" }, num(fmt(Math.abs(g)) + " g")), worth(g)),
      pairs([
        ["Unused funding", money(b.unused_funding_usd, "USD")],
        ["Funding received", money(sum(r => r.kind === "funding", r => r.eq_usd), "USD")],
        ["Costs after refunds", money(sum(r => r.kind === "cost", r => r.eq_usd) - sum(r => r.kind === "refund", r => r.eq_usd), "USD")],
        ["Gold sold", num(fmt(sum(() => true, r => r.gold_sold_g)) + " g")],
        ["Gold repaid", num(fmt(sum(() => true, r => r.gold_repaid_g)) + " g")]]),
      h("div", { class: "actions" }, h("button", { onclick: () => { if (ui.flat !== l.id) picked.clear(); ui.flat = l.id; ui.tab = "statement"; render(); scrollTo(0, 0); } }, "Open statement")));
  });
  return [data.ledgers.length > 1 && h("section", { class: "card" }, h("div", { class: "small muted" }, tf("All flats shown here: {0}", goldWords(total, true))),
    h("div", { class: "big goldtext" }, num(fmt(Math.abs(total)) + " g")), worth(total),
    pairs([["Unused funding (stays with its own flat)", money(fund, "USD")]])), h("div", { class: "cards" }, cards)];
}

/* ---------- Statement ---------- */
function filteredRows() {
  const q = ui.q.trim().toLowerCase();
  return data.statement.filter(r => r.ledger_id === ui.flat && (!ui.type || r.kind === ui.type) &&
    (!ui.account || r.cost_account_id === ui.account) &&
    (!q || [r.description, r.account, r.account_code, r.txn_date, String(r.amount), accName(r.cost_account_id)].join(" ").toLowerCase().includes(q)));
}
const accById = id => data.accounts.find(a => a.id === id) || {};
const accName = id => accById(id).name_ar || accById(id).name || "";
// the name shown first follows the language; the other one is shown small beside it
const pair = (en, ar) => lang === "ar" ? [ar || en || "", ar ? en : ""] : [en || "", ar || ""];
const signClass = kind => kind === "cost" ? "bad" : "good";
function itemFor(r, onToggle) {
  const box = ui.picking && h("span", { class: "tick", "aria-hidden": "true" });
  const el = h("button", { class: "item", onclick: () => {
      if (!ui.picking) return detail(r);
      picked.has(r.id) ? picked.delete(r.id) : picked.add(r.id);
      mark(); onToggle();
    } },
    h("div", { class: "row" }, box,
      h("div", {}, h("div", { class: "small muted" }, num(r.txn_date), " · ", lang === "ar" ? accName(r.cost_account_id) : r.account),
        h("div", { dir: "auto" }, r.description || accName(r.cost_account_id))),
      h("div", { class: "end" }, h("strong", { class: signClass(r.kind) }, money(r.amount, r.currency_code)),
        h("div", { class: "small muted" }, KINDS[r.kind]))),
    h("div", { class: "row small" },
      h("div", { class: "goldtext" }, Number(r.gold_sold_g) > 0 ? ["Gold sold ", num(fmt(r.gold_sold_g, 3) + " g")] : ""),
      h("div", { class: "end muted" }, "Owed after ", num(fmt(r.gold_owed_g) + " g"))));
  function mark() {
    if (!ui.picking) return;
    const on = picked.has(r.id);
    el.setAttribute("aria-pressed", String(on));
    el.classList.toggle("picked", on);
    box.textContent = on ? "✓" : "";
  }
  mark();
  return el;
}
/* ---------- Totals of ticked transactions. Each one is converted at its own date's rate. ---------- */
function totalsOf(rows) {
  const add = (list, key) => {
    const known = list.filter(r => r[key] !== null && r[key] !== undefined);
    return { sum: known.reduce((s, r) => s + Number(r[key]), 0), missing: list.length - known.length };
  };
  const group = list => ({ count: list.length, usd: add(list, "eq_usd"), syp: add(list, "eq_syp"), gold: add(list, "eq_gold_g") });
  const out = Object.keys(KINDS).map(k => ({ key: k, label: KINDS[k], ...group(rows.filter(r => r.kind === k)) })).filter(g => g.count);
  const cost = out.find(g => g.key === "cost"), refund = out.find(g => g.key === "refund");
  if (cost && refund) {                            // different types are never simply added together
    const minus = k => ({ sum: cost[k].sum - refund[k].sum, missing: cost[k].missing + refund[k].missing });
    out.push({ key: "net", label: "Costs minus refunds", count: cost.count + refund.count, usd: minus("usd"), syp: minus("syp"), gold: minus("gold") });
  }
  return out;
}
function totalsBlock(g) {
  const value = (v, d, u) => [num(fmt(v.sum, d) + " " + u), v.missing ? h("div", { class: "small bad" }, tf("{0} without a rate, not included", v.missing)) : null];
  return h("div", { class: "total", "data-total": g.key }, h("strong", {}, `${t(g.label)} (${g.count})`),
    pairs([["USD", value(g.usd, 2, "USD")], ["SYP (old)", value(g.syp, 0, "SYP")], ["21k gold", value(g.gold, 3, "g")]]));
}
function viewStatement() {
  if (!data.ledgers.length) return noFlats();
  const list = h("div"), tools = h("div"), panel = h("section", { class: "totals", "aria-label": "Totals of selected transactions" });
  const mine = () => data.statement.filter(r => r.ledger_id === ui.flat && picked.has(r.id));
  const drawTotals = () => {
    if (!ui.picking) return;
    const chosen = mine(), shown = new Set(filteredRows().map(r => r.id));
    const hidden = chosen.filter(r => !shown.has(r.id)).length;
    const sold = chosen.reduce((s, r) => s + Number(r.gold_sold_g || 0), 0);
    panel.replaceChildren(...[
      h("div", { class: "row", "aria-live": "polite" }, h("strong", {}, tf("{0} selected", chosen.length)),
        h("button", { class: "slim", "aria-expanded": String(!ui.hideTotals), onclick: () => { ui.hideTotals = !ui.hideTotals; drawTotals(); } }, ui.hideTotals ? "Show totals" : "Hide totals")),
      hidden > 0 && h("div", { class: "small muted" }, tf("{0} hidden by search or filters, still counted", hidden)),
      !chosen.length && h("p", { class: "small muted" }, "Tap transactions to add them up."),
      ...totalsOf(chosen).map(totalsBlock),
      sold > 0 && h("div", { class: "small goldtext" }, "Gold actually sold by these entries: ", num(fmt(sold, 3) + " g")),
      chosen.length && h("p", { class: "small muted" }, "Each entry uses the rates of its own date. The 21k gold total is the value of the amounts, not the gold you owe.")
    ].filter(Boolean).slice(0, ui.hideTotals ? (hidden > 0 ? 2 : 1) : undefined));
  };
  const drawTools = () => {
    const button = (label, action, off) => h("button", { onclick: action, disabled: off }, label);
    tools.replaceChildren(h("div", { class: "actions" }, ...(ui.picking ? [
      button(tf("Select all {0} shown", filteredRows().length), () => { filteredRows().forEach(r => picked.add(r.id)); draw(); }, !filteredRows().length),
      button("Clear", () => { picked.clear(); draw(); }),
      button("Done", () => { ui.picking = false; picked.clear(); render(); })
    ] : [
      button("Select to add up", () => { ui.picking = true; render(); }),
      button("Download CSV", exportCsv)
    ])));
  };
  const draw = () => {
    const rows = filteredRows();
    const voided = isOwner && ui.voided && !ui.picking ? data.voided.filter(v => v.ledger_id === ui.flat) : [];
    list.replaceChildren(...[
      h("p", { class: "small muted" }, tf("{0} transactions, newest first", rows.length)),
      ...rows.slice(0, ui.limit).map(r => itemFor(r, drawTotals)),
      rows.length > ui.limit && h("button", { onclick: () => { ui.limit += 100; draw(); } }, "Show more"),
      !rows.length && h("p", { class: "center muted" }, "No transactions match."),
      voided.length && h("h3", {}, "Cancelled"),
      ...voided.map(v => h("button", { class: "item void", onclick: () => voidedDetail(v) },
        h("div", { class: "row" }, h("div", { dir: "auto" }, v.txn_date + " · " + (v.description || accName(v.cost_account_id))), h("div", { class: "end" }, money(v.amount, v.currency_code)))))
    ].filter(Boolean));
    drawTools(); drawTotals();
  };
  const reset = (k, v) => { ui[k] = v; ui.limit = 50; draw(); };
  const used = new Set(data.statement.filter(r => r.ledger_id === ui.flat).map(r => r.cost_account_id));
  if (ui.account && !used.has(ui.account)) ui.account = "";
  const opt = (v, label, cur) => h("option", { value: v, selected: v === cur }, label);
  const filters = h("div", { class: "filters" },
    h("input", { type: "search", placeholder: "Search note, date or amount", "aria-label": "Search", value: ui.q, oninput: e => reset("q", e.target.value) }),
    h("select", { "aria-label": "Type", onchange: e => reset("type", e.target.value) }, opt("", "All types", ui.type), Object.entries(KINDS).map(([k, v]) => opt(k, v, ui.type))),
    h("select", { "aria-label": "Account", onchange: e => reset("account", e.target.value) }, opt("", "All accounts", ui.account),
      data.accounts.filter(a => used.has(a.id)).map(a => opt(a.id, a.code + " " + pair(a.name, a.name_ar)[0], ui.account))));
  draw();
  return [flatChips(), filters, tools,
    isOwner && !ui.picking && h("label", { class: "check" }, h("input", { type: "checkbox", checked: ui.voided, onchange: e => { ui.voided = e.target.checked; draw(); } }), "Show cancelled"),
    list, ui.picking && panel];
}
function exportCsv() {
  const cols = ["txn_date", "ledger", "account_code", "account", "kind", "description", "currency_code", "amount", "eq_usd", "eq_syp", "eq_gold_g", "fund_after_usd", "gold_sold_g", "gold_repaid_g", "gold_owed_g"];
  const cell = v => {
    let s = v === null || v === undefined ? "" : String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;      // stop spreadsheet formulas
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const rows = filteredRows().slice().reverse();
  const csv = "﻿" + [cols.join(","), ...rows.map(r => cols.map(c => cell(r[c])).join(","))].join("\r\n");
  const a = h("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: `statement-${today()}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- Dialog helpers ---------- */
function openSheet(title, ...content) {
  $sheet.replaceChildren(h("div", { class: "row" }, h("h2", { dir: "auto" }, title), h("button", { type: "button", onclick: () => $sheet.close() }, "Close")), ...content.flat().filter(Boolean));
  if (!$sheet.open) $sheet.showModal();
  $sheet.scrollTop = 0;
}
function formSheet(title, fields, saveLabel, onSave) {
  const err = h("p", { class: "error", role: "alert" });
  const btn = h("button", { class: "primary", type: "submit" }, saveLabel);
  openSheet(title, h("form", { novalidate: true, onsubmit: async e => {
    e.preventDefault(); if (btn.disabled) return;
    err.textContent = ""; btn.disabled = true;
    try {
      const message = await onSave();
      if (message !== false) { $sheet.close(); await reload(message); }
    } catch (ex) { err.textContent = ex.message; }
    btn.disabled = false;
  } }, fields, err, h("div", { class: "actions" }, btn)));
}
function field(label, control) {
  const id = "f" + (field.n = (field.n || 0) + 1);
  control.id = id;
  return h("div", {}, h("label", { for: id }, label), control);
}
function parseAmount(text, decimals, name) {
  let s = String(text).trim().replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0).replace(/٫/g, ".").replace(/٬/g, ",");
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s) || !(Number(s) > 0)) throw fail(tf("{0}: enter a number above zero. Use a point for decimals.", t(name)));
  if ((s.split(".")[1] || "").length > decimals) throw fail(tf("{0}: use up to {1} decimal places.", t(name), decimals));
  return Number(s);
}
const numInput = v => h("input", { type: "text", inputmode: "decimal", autocomplete: "off", dir: "ltr", value: v === null || v === undefined ? "" : String(v) });
const checkOldPounds = v => v >= 1000 || confirm(tf("SYP per USD is {0}. This ledger uses OLD Syrian pounds (usually thousands per USD). Save this value anyway?", v));

const checkOldGoldPounds = v => v >= 100000 || confirm(tf("SYP per gram is {0}. This ledger uses OLD Syrian pounds (usually over a million per gram). Save this value anyway?", v));

/* ---------- Transaction detail and form ---------- */
function detail(r) {
  const x = data.extra.get(r.id) || {};
  const ledger = data.ledgers.find(l => l.id === r.ledger_id) || {};
  openSheet(KINDS[r.kind],
    h("p", { dir: "auto" }, r.description || ""),
    pairs([["Flat", h("span", { dir: "auto" }, ledger.name)], ["Date", num(r.txn_date)], ["Account", `${r.account_code} ${lang === "ar" ? accName(r.cost_account_id) : r.account}`],
      ["Amount", money(r.amount, r.currency_code)], ["In USD", money(r.eq_usd, "USD")], ["In SYP (old)", money(r.eq_syp, "SYP")],
      ["In 21k gold", num(fmt(r.eq_gold_g, 3) + " g")], ["Unused funding after", money(r.fund_after_usd, "USD")],
      ["Gold sold by this entry", num(fmt(r.gold_sold_g, 3) + " g")], ["Gold owed after", num(fmt(r.gold_owed_g, 3) + " g")],
      x.original_note && ["Original note", h("span", { dir: "auto" }, x.original_note)],
      x.old_row_no && ["Old sheet row", num(String(x.old_row_no))],
      x.review_flag && ["To check", h("span", { dir: "auto" }, x.review_flag)]]),
    isOwner && h("div", { class: "actions" },
      h("button", { class: "primary", onclick: () => txnForm(x) }, "Edit"),
      h("button", { class: "danger", onclick: async () => {
        if (!confirm(t("Cancel this transaction? It will no longer count in balances. You can restore it later."))) return;
        try { await write("transactions", "PATCH", { voided_at: new Date().toISOString() }, "id=eq." + r.id); $sheet.close(); await reload("Transaction cancelled"); }
        catch (e) { toast(e.message); }
      } }, "Cancel transaction")));
}
function voidedDetail(v) {
  const err = h("p", { class: "error", role: "alert" });
  openSheet("Cancelled transaction", h("p", { dir: "auto" }, v.description || ""),
    pairs([["Date", num(v.txn_date)], ["Account", accById(v.cost_account_id).name], ["Amount", money(v.amount, v.currency_code)]]), err,
    h("div", { class: "actions" }, h("button", { class: "primary", onclick: async () => {
      try { await write("transactions", "PATCH", { voided_at: null }, "id=eq." + v.id); $sheet.close(); await reload("Transaction restored"); }
      catch (e) { err.textContent = e.message; }
    } }, "Restore")));
}
function txnForm(old) {
  const oldKind = old ? accById(old.cost_account_id).kind : "cost";
  const option = (v, label, sel) => h("option", { value: v, selected: sel }, label);
  const flat = h("select", {}, data.ledgers.map(l => option(l.id, l.name, l.id === (old ? old.ledger_id : ui.flat))));
  const date = h("input", { type: "date", value: old ? old.txn_date : today(), required: true });
  const kind = h("select", {}, Object.entries(KINDS).map(([k, v]) => option(k, v, k === oldKind)));
  const account = h("select", {});
  const currency = h("select", {});
  const amount = numInput(old ? old.amount : "");
  const note = h("textarea", { rows: 2, dir: "auto", value: old ? old.description || "" : "" });
  const rateBox = h("div");
  const rSyp = numInput(""), rGold = numInput(""), rSypGold = numInput("");
  const rSypWrap = field("SYP per 1 USD (old pounds)", rSyp), rGoldWrap = field("USD per gram, 21k gold", rGold);
  const rSypGoldWrap = field("SYP per gram, 21k gold (old pounds)", rSypGold);

  const fillAccounts = keep => {
    const list = data.accounts.filter(a => a.kind === kind.value && a.is_postable && (a.is_active || (old && a.id === old.cost_account_id)));
    account.replaceChildren(...(list.length > 1 ? [option("", "Choose an account", !keep)] : []),
      ...list.map(a => option(a.id, `${a.code} ${pair(a.name, a.name_ar).filter(Boolean).join(" — ")}`, a.id === keep)));
    const codes = kind.value === "gold" ? ["XAU21"] : ["USD", "SYP"];
    const was = currency.value || (old && old.currency_code);
    currency.replaceChildren(...codes.map(c => option(c, c === "XAU21" ? "21k gold (grams)" : c === "SYP" ? "SYP (old pounds)" : "USD", c === was)));
  };
  const missing = rates => {
    const r = rates.find(x => x.rate_date === date.value) || null;
    return { row: r, syp: currency.value === "SYP" && !(r && r.syp_per_usd), // gold is sold at the price in the payment's own currency
      gold: kind.value === "cost" && currency.value === "USD" && !(r && r.usd_per_gram_21k),
      sypGold: kind.value === "cost" && currency.value === "SYP" && !(r && r.syp_per_gram_21k) };
  };
  const showRates = () => {
    const m = date.value ? missing(data.rates) : { syp: false, gold: false, sypGold: false };
    rateBox.replaceChildren(...(m.syp || m.gold || m.sypGold ? [h("div", { class: "notice" },
      h("strong", {}, tf("Rate needed for {0}", date.value)), h("div", { class: "small" }, "Enter the actual rate for this date. The transaction cannot be saved without it."),
      m.syp ? rSypWrap : "", m.gold ? rGoldWrap : "", m.sypGold ? rSypGoldWrap : "")] : []));
  };
  kind.addEventListener("change", () => { fillAccounts(); showRates(); });
  currency.addEventListener("change", showRates);
  date.addEventListener("change", () => { rSyp.value = ""; rGold.value = ""; rSypGold.value = ""; showRates(); });
  fillAccounts(old && old.cost_account_id); showRates();

  formSheet(old ? "Edit transaction" : "New transaction",
    [field("Flat", flat), field("Date", date), field("Type", kind), field("Account", account), field("Currency", currency), field("Amount", amount), field("Description", note), rateBox],
    "Save transaction", async () => {
      if (!date.value) throw fail("Choose a date.");
      if (!account.value) throw fail("Choose an account.");
      const value = parseAmount(amount.value, currency.value === "XAU21" ? 6 : 2, "Amount");
      data.rates = await all("exchange_rates", "select=*&order=rate_date.desc");   // newest, in case it changed
      const m = missing(data.rates);
      if (m.syp || m.gold || m.sypGold) {
        if ((m.syp && !rSyp.value.trim()) || (m.gold && !rGold.value.trim()) || (m.sypGold && !rSypGold.value.trim())) { showRates(); throw fail(tf("Enter the missing rate for {0}.", date.value)); }
        const add = {};                         // only fills blanks; never replaces a saved rate
        if (m.syp) { add.syp_per_usd = parseAmount(rSyp.value, 4, "SYP per USD"); if (!checkOldPounds(add.syp_per_usd)) return false; }
        if (m.gold) add.usd_per_gram_21k = parseAmount(rGold.value, 4, "Gold price");
        if (m.sypGold) { add.syp_per_gram_21k = parseAmount(rSypGold.value, 2, "SYP per gram"); if (!checkOldGoldPounds(add.syp_per_gram_21k)) return false; }
        if (m.row) await write("exchange_rates", "PATCH", add, "rate_date=eq." + date.value);
        else await write("exchange_rates", "POST", { rate_date: date.value, ...add });
        data.rates = await all("exchange_rates", "select=*&order=rate_date.desc");
        showRates();
      }
      const body = { txn_date: date.value, ledger_id: flat.value, cost_account_id: account.value,
        direction: kind.value === "cost" ? "withdrawal" : "deposit", currency_code: currency.value, amount: value, description: note.value.trim() || null };
      if (old) await write("transactions", "PATCH", body, "id=eq." + old.id);
      else await write("transactions", "POST", body);
      ui.flat = flat.value;
      return "Transaction saved";
    });
}

/* ---------- Costs ---------- */
function viewCosts() {
  if (!data.ledgers.length) return noFlats();
  const rows = data.summary.filter(r => r.ledger_id === ui.flat)
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  return [flatChips(), isOwner && h("div", { class: "actions" }, h("button", { onclick: accountsSheet }, "Manage accounts")),
    h("p", { class: "small muted" }, "Each group includes the accounts under it. Do not add different levels together. Refunds are shown as minus."),
    h("div", { class: "card" }, rows.length ? rows.map(r => h("div", { class: "tree d" + depthClass(r.code) },
      h("div", { class: "row" }, h("div", {}, h("div", {}, h("span", { class: "muted small" }, r.code + " "), pair(r.name, accById(r.account_id).name_ar)[0]), h("div", { class: "small muted", dir: "auto" }, pair(r.name, accById(r.account_id).name_ar)[1])),
        h("div", { class: "end" }, h("strong", {}, money(r.total_eq_usd, "USD")), h("div", { class: "small goldtext" }, num(fmt(r.total_eq_gold_g) + " g")))),
      h("div", { class: "small muted" }, "Paid: ", money(r.net_usd, "USD"), " + ", money(r.net_syp, "SYP"),
        r.rows_missing_a_rate > 0 ? tf(" · {0} rows miss a rate, so a total may be incomplete", r.rows_missing_a_rate) : ""))) : h("p", { class: "muted" }, "No costs yet."))];
}

/* ---------- Accounts (owner only; the database enforces the tree rules) ---------- */
const depthClass = code => Math.min(code.split(".").length - 1, 6);
const byCode = (a, b) => a.code.localeCompare(b.code, undefined, { numeric: true });
const activeAccounts = () => data.accounts.filter(a => a.is_active).sort(byCode);
// The type decides how amounts are counted. A sub-account keeps its parent's type (a refund may sit under costs).
const kindsUnder = p => !p ? Object.keys(KINDS) : p.kind === "cost" ? ["cost", "refund"] : [p.kind];
// the entry form needs at least one usable account of each type
const canTurnOff = a => a.is_postable && (!a.is_active || data.accounts.some(x => x.id !== a.id && x.kind === a.kind && x.is_postable && x.is_active));
const usedCount = id => Array.from(data.extra.values()).filter(t => t.cost_account_id === id).length;   // cancelled ones too
function nextCode(parent) {                     // no parent = a new main account
  const prefix = parent ? parent.code + "." : "";
  const used = data.accounts.filter(a => a.code.startsWith(prefix))
    .map(a => a.code.slice(prefix.length)).filter(rest => /^\d+$/.test(rest)).map(Number);
  return prefix + (Math.max(0, ...used) + 1);
}
function accountsSheet() {
  openSheet("Accounts",
    h("p", { class: "small muted" }, "You can have as many levels as you need. A group holds other accounts, and transactions go only to accounts that are not groups. Tap a line to rename it or to add an account under it."),
    h("div", { class: "actions" }, h("button", { class: "primary", onclick: () => accountForm() }, "+ New account")),
    h("div", {}, data.accounts.slice().sort(byCode).map(a => h("button", { class: "item d" + depthClass(a.code), onclick: () => accountForm(a) },
      h("div", { class: "row" }, h("div", {}, h("div", {}, h("span", { class: "muted small" }, a.code + " "), pair(a.name, a.name_ar)[0]), pair(a.name, a.name_ar)[1] && h("div", { class: "small muted", dir: "auto" }, pair(a.name, a.name_ar)[1])),
        h("div", { class: "end small muted" }, h("div", {}, KINDS[a.kind]), !a.is_active ? "Off" : !a.is_postable ? "Group" : ""))))));
}
async function refreshAccounts() { data.accounts = await all("cost_accounts", "select=*&order=code.asc"); }
function accountForm(old, under) {
  const name = h("input", { type: "text", maxlength: 100, dir: "auto", value: old ? old.name : "" });
  const nameAr = h("input", { type: "text", maxlength: 100, dir: "auto", value: old ? old.name_ar || "" : "" });
  const fields = [field("Name", name), field("Arabic name (optional)", nameAr)];
  let parent, isGroup, active, firstName, firstAr, type;
  if (old) {
    if (canTurnOff(old)) {
      active = h("input", { type: "checkbox", checked: old.is_active });
      fields.push(h("label", { class: "check" }, active, "Available for new transactions"));
    }
    fields.unshift(h("p", { class: "muted" }, tf("Code {0} · Type: {1}", old.code, t(KINDS[old.kind]))));
    if (old.is_active)
      fields.push(h("div", { class: "actions" }, h("button", { type: "button", onclick: () => accountForm(null, old.id) }, "+ Add account under this one")));
  } else {
    const parents = activeAccounts();
    parent = h("select", {}, h("option", { value: "" }, "No parent (new main account)"),
      parents.map(p => h("option", { value: p.id, selected: p.id === under },
        "\u00a0\u00a0".repeat(p.code.split(".").length - 1) + `${p.code} ${pair(p.name, p.name_ar)[0]}`)));
    type = h("select", {});
    const typeBox = field("Type (decides how amounts are counted)", type);
    const typeNote = h("p", { class: "small muted" });
    const fillTypes = () => {
      const p = parents.find(x => x.id === parent.value);
      const options = kindsUnder(p), keep = p ? p.kind : (options.includes(type.value) ? type.value : "");
      type.replaceChildren(...(p ? [] : [h("option", { value: "" }, "Choose a type")]),
        ...options.map(k => h("option", { value: k, selected: k === keep }, KINDS[k])));
      typeBox.hidden = options.length === 1;
      typeNote.textContent = options.length === 1 ? tf("Type: {0}, the same as the account above.", t(KINDS[options[0]])) : "";
    };
    isGroup = h("input", { type: "checkbox" });
    const preview = h("p", { class: "small muted" });
    const note = h("p", {});
    firstName = h("input", { type: "text", maxlength: 100, dir: "auto" });
    firstAr = h("input", { type: "text", maxlength: 100, dir: "auto" });
    const firstBox = h("div", { class: "notice" }, note, field("Sub-account for the existing transactions", firstName), field("Its Arabic name (optional)", firstAr));
    const show = () => {
      const p = parents.find(x => x.id === parent.value);
      if (!p) { firstBox.hidden = true; preview.textContent = t("New code: ") + nextCode(null); return; }
      const count = p.is_postable ? usedCount(p.id) : 0;
      firstBox.hidden = !count;
      if (count) {
        note.textContent = tf("{0} will become a group. Its {1} transaction(s), including any cancelled ones, will move to a first sub-account ({2}.1). Balances stay the same.", p.name, count, p.code);
        firstName.value = `${p.name} - general`.slice(0, 100);
        firstAr.value = p.name_ar ? `${p.name_ar} - عام`.slice(0, 100) : "";
      }
      preview.textContent = t("New code: ") + (count ? p.code + ".2" : nextCode(p)) + (p.is_postable && !count ? " " + tf("({0} will become a group)", p.name) : "");
    };
    parent.addEventListener("change", () => { fillTypes(); show(); }); fillTypes(); show();
    fields.unshift(field("Place under", parent), preview, typeBox, typeNote);
    fields.push(h("label", { class: "check" }, isGroup, "This is a group (it will hold other accounts)"), firstBox);
  }
  formSheet(old ? "Edit account" : "New account", fields, old ? "Save changes" : "Add account", async () => {
    const body = { name: name.value.trim(), name_ar: nameAr.value.trim() || null };
    if (!body.name && body.name_ar) body.name = body.name_ar;
    if (!body.name) throw fail("Enter a name.");
    if (old) {
      if (active) body.is_active = active.checked;
      await write("cost_accounts", "PATCH", body, "id=eq." + old.id);
      return "Account saved";
    }
    await refreshAccounts();                    // so the new code is based on the latest list
    const above = parent.value ? data.accounts.find(a => a.id === parent.value) : null;
    if (parent.value && !above) throw fail("That account no longer exists. Close this form and tap Refresh.");
    const kind = type.value;
    if (!kind) throw fail("Choose a type.");
    let code;
    if (above && above.is_postable) {
      // a normal account becomes a group: the database does all the steps together
      const count = usedCount(above.id);
      if (count && !firstName.value.trim() && !firstAr.value.trim()) throw fail("Name the sub-account for the existing transactions.");
      if (!confirm(tf("Turn \"{0}\" into a group?", above.name) + (count ? " " + tf("Its {0} transaction(s) will move under it.", count) : "") + " " + t("The app cannot undo this."))) return false;
      try {
        code = await api("/rest/v1/rpc/add_sub_account", { method: "POST", body: {
          p_parent: above.id, p_name: body.name, p_name_ar: body.name_ar, p_is_group: isGroup.checked,
          p_first_name: firstName.value.trim() || firstAr.value.trim() || null, p_first_name_ar: firstAr.value.trim() || null, p_kind: kind } });
      } catch (e) {
        if (e.status === 404 || /could not find the function/i.test(e.message))
          throw fail("The database needs one update first: run ledger_update_v5_2.sql in Supabase SQL Editor, then try again.");
        throw e;
      }
      ui.account = "";
    } else {
      code = nextCode(above);
      try {
        await write("cost_accounts", "POST", { ...body, code, kind, parent_id: above ? above.id : null, is_postable: !isGroup.checked });
      } catch (e) {
        if (/duplicate key/i.test(e.message)) throw fail("That code was just used. Please try again.");
        throw e;
      }
    }
    return tf("Account {0} added", code);
  });
}

/* ---------- Rates ---------- */
function viewRates() {
  return [h("p", { class: "small muted" }, t("SYP is in old Syrian pounds. Gold is sold at the SYP gold price for SYP costs and the USD gold price for USD costs.") + (isOwner ? " " + t("Tap a date to edit it. Changing a rate recalculates balances.") : "")),
    data.rates.map(r => h(isOwner ? "button" : "div", { class: "item", onclick: isOwner ? () => rateForm(r) : null },
      h("strong", {}, num(r.rate_date)),
      pairs([["SYP per USD", num(fmt(r.syp_per_usd))], ["USD per gram 21k", num(fmt(r.usd_per_gram_21k))], ["SYP per gram 21k", num(fmt(r.syp_per_gram_21k, 0))]]),
      r.notes && h("div", { class: "small muted", dir: "auto" }, r.notes)))];
}
function rateForm(old) {
  const date = h("input", { type: "date", value: old ? old.rate_date : today(), disabled: !!old });
  const syp = numInput(old && old.syp_per_usd), gold = numInput(old && old.usd_per_gram_21k), sg = numInput(old && old.syp_per_gram_21k);
  const note = h("textarea", { rows: 2, dir: "auto", value: old ? old.notes || "" : "" });
  formSheet(old ? "Edit rate" : "New rate",
    [field("Date", date), field("SYP per 1 USD (old pounds)", syp), field("USD per gram, 21k", gold), field("SYP per gram, 21k (needed for SYP costs)", sg), field("Note", note)],
    "Save rate", async () => {
      const opt = (el, d, name) => el.value.trim() ? parseAmount(el.value, d, name) : null;
      const body = { syp_per_usd: opt(syp, 4, "SYP per USD"), usd_per_gram_21k: opt(gold, 4, "USD per gram"), syp_per_gram_21k: opt(sg, 2, "SYP per gram"), notes: note.value.trim() || null };
      if (!date.value) throw fail("Choose a date.");
      if (!body.syp_per_usd && !body.usd_per_gram_21k) throw fail("Enter SYP per USD or the USD gold price.");
      if (body.syp_per_usd && !checkOldPounds(body.syp_per_usd)) return false;
      if (body.syp_per_gram_21k && !checkOldGoldPounds(body.syp_per_gram_21k)) return false;
      if (old) await write("exchange_rates", "PATCH", body, "rate_date=eq." + old.rate_date);
      else {
        if (data.rates.some(r => r.rate_date === date.value)) throw fail("This date already has a rate. Close this form and tap that date to edit it.");
        await write("exchange_rates", "POST", { rate_date: date.value, ...body });
      }
      return "Rate saved";
    });
}

/* ---------- Charts: one chart per rate, because their scales differ ---------- */
let chartDraws = [];
const SERIES = [
  { key: "usd_per_gram_21k", title: "21k gold price", unit: "USD per gram", digits: 2 },
  { key: "syp_per_usd", title: "US dollar rate", unit: "SYP (old) per 1 USD", digits: 0 },
  { key: "syp_per_gram_21k", title: "21k gold price in pounds", unit: "SYP (old) per gram", digits: 0 }
];
const RANGES = [[0, "All"], [12, "12 months"], [6, "6 months"], [3, "3 months"]];
const DAY = 86400000, GAP_DAYS = 30;
const toTime = d => Date.parse(d + "T00:00:00Z");
const isoDay = t => new Date(t).toISOString().slice(0, 10);
const shortNum = v => Math.abs(v) >= 1e6 ? +(v / 1e6).toFixed(2) + "M" : Math.abs(v) >= 1e4 ? +(v / 1e3).toFixed(1) + "k" : String(+v.toFixed(2));
function svg(tag, attrs, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
}
function niceTicks(lo, hi, count) {
  if (lo === hi) { const pad = Math.abs(lo) * 0.05 || 1; lo -= pad; hi += pad; }
  const raw = (hi - lo) / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = [];
  for (let v = Math.floor(lo / step) * step; v < Math.ceil(hi / step) * step + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
function monthTicks(t0, t1, max) {
  const start = new Date(t0), months = [];
  for (let m = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)); +m <= t1; m.setUTCMonth(m.getUTCMonth() + 1)) months.push(+m);
  const every = Math.max(1, Math.ceil(months.length / max));
  return months.filter((_, i) => i % every === 0);
}
const monthName = t => new Date(t).toLocaleDateString(lang === "ar" ? "ar-u-nu-latn" : "en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
function windowStart(months, last) {
  if (!months) return -Infinity;
  const d = new Date(last), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return +d;
}
function chartCard(spec, points, t0, t1) {
  const card = h("section", { class: "card chart", "data-series": spec.key }, h("h2", {}, spec.title), h("div", { class: "small muted" }, spec.unit));
  if (!points.length) { card.append(h("p", { class: "muted" }, "No rates in this period.")); return card; }
  const first = points[0], last = points[points.length - 1], values = points.map(p => p.v);
  const change = (last.v / first.v - 1) * 100;
  const readDate = h("span", { class: "muted" }), readValue = h("strong", { class: "readvalue" });
  const holder = h("div", { class: "plot" });
  card.append(h("div", { class: "readout", "aria-live": "polite" }, readValue, " ", readDate), holder,
    h("div", { class: "small muted" }, points.length > 1 ? ["Change in this period: ", num((change >= 0 ? "+" : "") + fmt(change, 1) + "%"), " · "] : "",
      "Low ", num(fmt(Math.min(...values), spec.digits)), " · High ", num(fmt(Math.max(...values), spec.digits)), tf(" · {0} dates", points.length)));
  const show = p => { readValue.replaceChildren(num(fmt(p.v, spec.digits))); readDate.replaceChildren(num(p.d)); };
  show(last);
  chartDraws.push(() => {
    const W = Math.max(240, Math.floor(holder.clientWidth)), H = W > 560 ? 260 : 200;
    const L = 46, R = 8, T = 8, B = 24;
    const ticks = niceTicks(Math.min(...values), Math.max(...values), 4), y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const span = Math.max(t1 - t0, DAY);
    const x = t => t1 === t0 ? L + (W - L - R) / 2 : L + (t - t0) / span * (W - L - R);
    const y = v => T + (y1 - v) / (y1 - y0) * (H - T - B);
    const root = svg("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, tabindex: 0, role: "img",
      "aria-label": tf("{0}, {1}, {2} to {3}. Latest {4}. Use left and right arrow keys to read each date.", t(spec.title), t(spec.unit), first.d, last.d, fmt(last.v, spec.digits)) });
    ticks.forEach(v => root.append(svg("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }),
      svg("text", { class: "axis", x: L - 6, y: y(v) + 4, "text-anchor": "end" }, shortNum(v))));
    let marks = monthTicks(t0, t1, Math.max(2, Math.floor((W - L - R) / 70)));
    if (!marks.length) marks = [t0];
    marks.forEach(t => {
      const px = x(t), anchor = px < L + 20 ? "start" : px > W - R - 20 ? "end" : "middle";
      root.append(svg("text", { class: "axis", x: px, y: H - 6, "text-anchor": anchor }, monthName(t)));
    });
    // a long gap is drawn dashed, so it does not look like recorded history
    const at_ = p => `${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`;
    const longGap = i => i > 0 && i < points.length && points[i].t - points[i - 1].t > GAP_DAYS * DAY;
    root.append(svg("path", { class: "line gap", d: points.map((p, i) => longGap(i) ? `M${at_(points[i - 1])}L${at_(p)}` : "").join("") }),
      svg("path", { class: "line", d: points.map((p, i) => `${i && !longGap(i) ? "L" : "M"}${at_(p)}`).join("") }));
    points.forEach((p, i) => {
      if (points.length < 25 || longGap(i) || longGap(i + 1)) root.append(svg("circle", { class: "dot", cx: x(p.t), cy: y(p.v), r: 4 }));
    });
    const cross = svg("line", { class: "cross", y1: T, y2: H - B }), marker = svg("circle", { class: "dot marker", r: 5 });
    root.append(cross, marker);
    let at = points.length - 1;
    const pick = i => {
      at = Math.max(0, Math.min(points.length - 1, i));
      const p = points[at];
      cross.setAttribute("x1", x(p.t)); cross.setAttribute("x2", x(p.t));
      marker.setAttribute("cx", x(p.t)); marker.setAttribute("cy", y(p.v));
      show(p);
    };
    const nearest = e => {
      const px = e.clientX - root.getBoundingClientRect().left;
      let best = 0;
      points.forEach((p, i) => { if (Math.abs(x(p.t) - px) < Math.abs(x(points[best].t) - px)) best = i; });
      pick(best);
    };
    root.addEventListener("pointerdown", nearest);
    root.addEventListener("pointermove", nearest);
    root.addEventListener("keydown", e => {
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -points.length, End: points.length }[e.key];
      if (step) { e.preventDefault(); pick(at + step); }
    });
    holder.replaceChildren(root);
    pick(at);
  });
  return card;
}
function viewCharts() {
  const rows = data.rates.slice().reverse();                      // oldest first
  if (!rows.length) return h("div", { class: "card" }, h("p", {}, isOwner ? "There are no rates yet. Add them in the Rates tab." : "There are no rates to show yet."));
  const t1 = toTime(rows[rows.length - 1].rate_date);
  const from = windowStart(ui.range, t1);
  const inRange = rows.filter(r => toTime(r.rate_date) >= from);
  const t0 = toTime(inRange[0].rate_date);                        // all three charts share this time scale
  return [h("div", { class: "chips", role: "group", "aria-label": "Period" }, RANGES.map(([m, label]) => h("button", {
      "aria-pressed": String(ui.range === m), onclick: () => { ui.range = m; render(); } }, label))),
    h("p", { class: "small muted" }, tf("{0} to {1}. Tap or drag on a chart to read a date. A dashed line means no saved rate for more than 30 days. Lines between dates are not recorded rates. Periods count back from the latest saved rate. The Rates tab lists every value.", isoDay(t0), isoDay(t1))),
    SERIES.map(s => chartCard(s, inRange.filter(r => r[s.key] !== null && r[s.key] !== undefined)
      .map(r => ({ d: r.rate_date, t: toTime(r.rate_date), v: Number(r[s.key]) })), t0, t1))];
}
let resizeTimer, lastWidth = innerWidth;
addEventListener("resize", () => {                                 // redraw when the phone is turned
  if (innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (data && ui.tab === "charts") chartDraws.forEach(draw => draw()); }, 150);
});

/* ---------- Menu ---------- */
function menu() {
  openSheet("Menu", h("p", { class: "muted" }, tf("Signed in as {0}", session.email || "")),
    h("p", { class: "small muted" }, isOwner ? "Owner: you can add and change data." : "View only: you can see the flats shared with you."),
    h("div", { class: "actions" }, langButton(), isOwner && h("button", { onclick: flatForm }, "Add a flat"),
      isOwner && h("button", { onclick: accountsSheet }, "Accounts"),
      h("button", { onclick: passwordForm }, "Change password"),
      h("button", { class: "danger", onclick: () => { $sheet.close(); signOut(); } }, "Sign out")));
}
function flatForm() {
  const name = h("input", { type: "text", dir: "auto", maxlength: 100 });
  formSheet("Add a flat", [field("Flat name", name)], "Add flat", async () => {
    if (!name.value.trim()) throw fail("Enter a name.");
    const [row] = await write("ledgers", "POST", { name: name.value.trim() });
    ui.flat = row.id;
    return "Flat added";
  });
}
function passwordForm() {
  const a = h("input", { type: "password", autocomplete: "new-password" }), b = h("input", { type: "password", autocomplete: "new-password" });
  formSheet("Change password", [field("New password", a), field("Repeat new password", b)], "Change password", async () => {
    if (a.value.length < 8) throw fail("Use at least 8 characters.");
    if (a.value !== b.value) throw fail("The two passwords are different.");
    await api("/auth/v1/user", { method: "PUT", body: { password: a.value } });
    return "Password changed";
  });
}

/* ---------- Start ---------- */
function keyProblem() {
  const key = String(CFG.key || "");
  if (!BASE || /YOUR-/.test(BASE + key) || !key) return "Open config.js and enter your Supabase project URL and publishable key.";
  let role = "";
  try { role = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch (e) { /* new-style key */ }
  if (key.startsWith("sb_secret_") || role === "service_role")
    return "STOP: config.js contains a SECRET key. Remove it, revoke or replace that key in Supabase, and use the publishable key. A secret key bypasses all access rules.";
  return "";
}
applyLang();
if (keyProblem()) $app.replaceChildren(h("div", { class: "login" }, h("h1", {}, "Flat Ledger setup"), h("p", { class: "notice" }, keyProblem())));
else { session = loadSession(); session ? start() : showLogin(); }
