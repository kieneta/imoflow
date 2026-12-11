'use strict';
/* =====================================================================
   VIZIONĂRI AUTOMATE
   - se programează singure în primul interval liber (luni–vineri, 10–18);
   - memento cu 24 h înainte;
   - marcare automată „efectuată” după oră și evenimentul viewing:done.
   ===================================================================== */
const SLOT_HOURS = [10, 11, 12, 14, 15, 16, 17];

const Viewings = (() => {
  const upcoming = () => S.viewings.filter(v => v.status === 'programată').sort((a, b) => a.t - b.t);
  const forListing = id => S.viewings.find(v => v.listingId === id && v.status === 'programată');

  function slotFree(t) { return !S.viewings.some(v => v.t === t && v.status !== 'anulată'); }
  function findSlot() {
    const d = new Date(now() + 2 * HOUR);
    d.setMinutes(0, 0, 0);
    for (let i = 0; i < 24 * 21; i++, d.setHours(d.getHours() + 1)) {
      const wd = d.getDay();
      if (wd === 0 || wd === 6 || !SLOT_HOURS.includes(d.getHours())) continue;
      if (slotFree(d.getTime())) return d.getTime();
    }
    return null;
  }
  function book(listingId, src = 'la cerere') {
    const l = byId(listingId);
    if (!l || l.status !== 'activ') return null;
    const existing = forListing(l.id);
    if (existing) return existing;
    const t = findSlot();
    if (!t) return null;
    const v = { id: nextId(), listingId: l.id, t, status: 'programată', reminded: false };
    S.viewings.push(v);
    log('Vizionări', `Vizionare programată automat (${src}): „${l.titlu}”, ${fmtDate(t)} (primul interval liber)`);
    Recs.learn(l, 5, 'vizionare programată');
    notify({ kind: 'viewing', title: '📅 Vizionare programată automat', text: `${l.titlu} · ${fmtDate(t)}`, id: l.id });
    changed();
    return v;
  }
  function cancel(id) {
    const v = S.viewings.find(x => x.id === id);
    if (!v) return;
    v.status = 'anulată';
    log('Vizionări', `Vizionare anulată: „${byId(v.listingId).titlu}”`);
    changed();
  }

  /* ---------- Rulează la fiecare pas de timp ---------- */
  function tick() {
    const t = now();
    for (const v of S.viewings) {
      if (v.status !== 'programată') continue;
      const l = byId(v.listingId);
      if (!l || l.status === 'vândut') {
        v.status = 'anulată';
        log('Vizionări', `Vizionare anulată automat: anunțul „${l ? l.titlu : ''}” a fost vândut`);
        if (l) notify({ kind: 'viewing', title: '❌ Vizionare anulată automat', text: `„${l.titlu}” a fost vândut între timp.`, id: l.id });
        continue;
      }
      if (!v.reminded && v.t - t <= DAY && v.t > t) {
        v.reminded = true;
        log('Vizionări', `Memento trimis automat: vizionare ${fmtDate(v.t)}, „${l.titlu}”`);
        notify({ kind: 'viewing', title: '⏰ Memento: vizionare mâine', text: `${l.titlu} · ${fmtDate(v.t)}`, id: l.id });
      }
      if (t >= v.t + HOUR) {
        v.status = 'efectuată';
        log('Vizionări', `Vizionare marcată automat ca efectuată: „${l.titlu}”`);
        bus.emit('viewing:done', { listing: l, viewing: v });
      }
    }
  }
  return { book, cancel, tick, upcoming, forListing, findSlot };
})();
