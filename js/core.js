'use strict';
/* =====================================================================
   NUCLEU: constante, stare, persistență, ceas simulat, magistrala de
   evenimente, jurnal și notificări. Toate modulele comunică prin `bus`.
   ===================================================================== */

const DAY = 864e5, HOUR = 36e5;
const CFG = {
  VIEW_SECONDS: 8,   // secunde pe un anunț până se înregistrează interesul
  EXPIRE_DAYS: 60,   // anunțurile neactualizate expiră
  WARN_DAYS: 5,      // avertisment înainte de expirare
  REC_COUNT: 6,      // câte recomandări
  NEW_DAYS: 2,       // eticheta „Nou”
  TICK_HOURS: 1,     // cât timp simulat trece la fiecare eveniment de piață
  DEAL: 0.10,        // ≥10% sub estimarea AI = ofertă avantajoasă
  OVER: 0.12,        // ≥12% peste estimare = supraevaluat
};
const ICON = { Apartament: '🏢', Garsonieră: '🛋️', Casă: '🏡' };

/* ---------- Persistență (localStorage) ---------- */
const PREFIX = 'imoflow4.';
const store = {
  get(k, d) { try { const v = localStorage.getItem(PREFIX + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch { /* stocare plină sau blocată */ } },
  clear() { try { Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k)); } catch { /* stocare indisponibilă */ } },
};
const DEFAULTS = () => ({
  listings: null, rules: null,
  favs: [], seen: [], prefs: { zona: {}, tip: {}, camere: {}, pret: {} },
  notifs: [], log: [], viewings: [], history: [],
  offset: 0, speed: 'normal', nextId: 1000,
});
const S = {};
let resetting = false;
function loadState() {
  const d = DEFAULTS();
  for (const k in d) S[k] = store.get(k, d[k]);
  return !S.listings; // true = prima pornire
}
function saveNow() { if (!resetting) for (const k in DEFAULTS()) store.set(k, S[k]); }
let saveTimer;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 200); }
window.addEventListener('beforeunload', saveNow);
function resetAll() { resetting = true; store.clear(); location.reload(); }
const nextId = () => S.nextId++;

/* ---------- Ceas simulat ---------- */
const now = () => Date.now() + S.offset;

/* ---------- Magistrala de evenimente ---------- */
const bus = {
  h: {},
  on(e, f) { (this.h[e] ||= []).push(f); },
  emit(e, p) { (this.h[e] || []).forEach(f => f(p)); },
};
let onChange = () => {};
function changed() { save(); onChange(); }

/* ---------- Jurnal și notificări ---------- */
function log(src, text) {
  S.log.unshift({ t: now(), src, text });
  if (S.log.length > 250) S.log.length = 250;
}
function notify(n) {
  S.notifs.unshift({ ...n, t: now(), read: false });
  if (S.notifs.length > 120) S.notifs.length = 120;
  toast(n);
}
function toast(n) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast k-' + (n.kind || 'info');
  el.innerHTML = `<b>${esc(n.title)}</b><span>${esc(n.text || '')}</span>`;
  if (n.id) { el.dataset.action = 'open'; el.dataset.id = n.id; }
  box.append(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.classList.add('out'), 5200);
  setTimeout(() => el.remove(), 5800);
}

/* ---------- Utilitare ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => Math.round(n).toLocaleString('ro-RO') + ' €';
const round500 = n => Math.round(n / 500) * 500;
const byId = id => S.listings.find(l => l.id === +id);
const active = () => S.listings.filter(l => l.status === 'activ');
const fmtDate = t => new Date(t).toLocaleString('ro-RO', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtShort = t => new Date(t).toLocaleString('ro-RO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
