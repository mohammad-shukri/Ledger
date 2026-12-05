import {URL_, KEY} from "./config.js";
let onExpired = () => {};
export const setOnExpired = f => { onExpired = f; };
export let sess = null;
try { sess = JSON.parse(localStorage.getItem("sess") || "null"); } catch {}
export const saveSess = s => { sess = s; try { s ? localStorage.setItem("sess", JSON.stringify(s)) : localStorage.removeItem("sess"); } catch {} };
const hdr = () => ({apikey: KEY, Authorization: "Bearer " + (sess?.access_token || KEY)});
export async function authCall(grant, body) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=${grant}`, {method: "POST",
    headers: {apikey: KEY, "Content-Type": "application/json"}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || "Sign-in failed (" + r.status + ")");
  saveSess({access_token: j.access_token, refresh_token: j.refresh_token,
            email: j.user?.email || sess?.email, exp: Date.now() + (j.expires_in || 3600) * 1000});
}
async function ensureFresh() {
  if (sess && sess.exp - Date.now() < 60000) {
    try { await authCall("refresh_token", {refresh_token: sess.refresh_token}); }
    catch { onExpired(); throw new Error("Session expired. Please sign in again."); }
  }
}
/* ---------- API ---------- */
export async function api(path, opts = {}) {
  await ensureFresh();
  const r = await fetch(URL_ + path, {...opts, headers: {...hdr(), ...(opts.headers || {})}});
  if (r.status === 401 && sess) { onExpired(); throw new Error("Session expired. Please sign in again."); }
  if (!r.ok) {
    let m = r.status + " " + r.statusText;
    try { const j = await r.json(); m = j.message || j.error || m; } catch {}
    throw new Error(m);
  }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
export const get = p => api("/rest/v1/" + p);
export const post = (t, body) => api("/rest/v1/" + t, {method: "POST", body: JSON.stringify(body),
  headers: {"Content-Type": "application/json", Prefer: "return=minimal"}});
export const patch = (t, q, body) => api("/rest/v1/" + t + "?" + q, {method: "PATCH", body: JSON.stringify(body),
  headers: {"Content-Type": "application/json", Prefer: "return=minimal"}});
export const runWorker = () => api("/functions/v1/clever-worker", {method: "POST"});

/* The server caps rows per request, so read every page: a running balance needs the full history. */
export async function getAll(path) {
  const all = [];
  for (;;) {
    const page = await get(`${path}&limit=1000&offset=${all.length}`);
    if (!page.length) return all;
    all.push(...page);
  }
}
