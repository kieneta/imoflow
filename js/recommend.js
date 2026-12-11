'use strict';
/* =====================================================================
   RECOMANDĂRI: profil de preferințe învățat din comportament.
   ♥ = +3 · vizionare programată = +5 · 8 s pe un anunț = +1
   ===================================================================== */
const Recs = (() => {
  const bucket = p => (p < 40000 ? 'sub 40k' : p < 70000 ? '40–70k' : p < 110000 ? '70–110k' : 'peste 110k');
  const attrs = l => ({ zona: l.zona, tip: l.tip, camere: String(l.camere), pret: bucket(l.pret) });
  const label = (k, v) => (k === 'camere' ? v + ' cam.' : k === 'pret' ? v + ' €' : v);

  function learn(l, w, motiv) {
    const a = attrs(l);
    for (const k in a) S.prefs[k][a[k]] = (S.prefs[k][a[k]] || 0) + w;
    log('Recomandări', `Profil actualizat (+${w}, ${motiv}): ${l.zona}, ${l.tip}, ${l.camere} cam., ${a.pret} € → recomandări recalculate`);
  }
  const hasPrefs = () => Object.values(S.prefs).some(o => Object.keys(o).length);
  const score = l => { const a = attrs(l); return Object.keys(a).reduce((s, k) => s + (S.prefs[k][a[k]] || 0), 0); };
  function reason(l) {
    const a = attrs(l);
    return Object.keys(a).filter(k => S.prefs[k][a[k]])
      .sort((x, y) => S.prefs[y][a[y]] - S.prefs[x][a[x]])
      .slice(0, 3).map(k => label(k, a[k])).join(' · ');
  }
  function recommend() {
    const pool = active().filter(l => !l.mine);
    if (!hasPrefs()) return { mode: 'initial', items: [...pool].sort((a, b) => b.createdAt - a.createdAt).slice(0, CFG.REC_COUNT) };
    const items = pool.filter(l => !S.favs.includes(l.id) && !S.seen.includes(l.id))
      .map(l => ({ l, s: score(l) + Math.max(0, Pricing.deal(l)) * 4 })) // ofertele avantajoase urcă puțin în listă
      .filter(x => x.s >= 1)
      .sort((a, b) => b.s - a.s || b.l.createdAt - a.l.createdAt)
      .slice(0, CFG.REC_COUNT).map(x => x.l);
    return { mode: 'personal', items };
  }
  function topPrefs() {
    return Object.keys(S.prefs).map(k => {
      const best = Object.entries(S.prefs[k]).sort((a, b) => b[1] - a[1])[0];
      return best && label(k, best[0]);
    }).filter(Boolean);
  }
  function toggleFav(id, src = 'apreciere') {
    const l = byId(id), i = S.favs.indexOf(l.id);
    if (i >= 0) { S.favs.splice(i, 1); log('Recomandări', `„${l.titlu}” scos de la Favorite`); }
    else {
      S.favs.push(l.id);
      learn(l, 3, src);
    }
    changed();
    return i < 0;
  }
  function markSeen(l) {
    if (S.seen.includes(l.id)) return;
    S.seen.push(l.id);
    learn(l, 1, 'vizualizare');
    changed();
  }
  return { learn, recommend, reason, topPrefs, hasPrefs, toggleFav, markSeen };
})();
