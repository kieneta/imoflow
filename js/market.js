'use strict';
/* =====================================================================
   PIAȚA LIVE + EXPIRAREA ANUNȚURILOR
   Simulatorul generează evenimente reale pe magistrală: anunțuri noi,
   schimbări de preț, activitatea altor clienți, vânzări. Fiecare pas
   avansează ceasul simulat cu o oră.
   ===================================================================== */
const SPEEDS = { oprit: 0, lent: 12000, normal: 6000, rapid: 2500 };

const Market = (() => {
  let timer = null;
  const r = Math.random;
  const others = () => active().filter(l => !l.mine);

  function avgM2() {
    const a = active();
    return a.length ? Math.round(a.reduce((s, l) => s + l.pret / l.suprafata, 0) / a.length) : 0;
  }
  function record() {
    S.history.push({ t: now(), v: avgM2() });
    if (S.history.length > 60) S.history.shift();
  }

  /* ---------- Operații comune (folosite și de proprietar) ---------- */
  function addListing(data, mine) {
    const t = now();
    const l = { ...data, id: nextId(), mine, createdAt: t, updatedAt: t, status: 'activ', history: [{ t, pret: data.pret }] };
    S.listings.push(l);
    Pricing.train('anunț nou');
    log('Piață', `${mine ? 'Ai publicat' : 'Anunț nou'}: „${l.titlu}” · ${l.zona} · ${eur(l.pret)}`);
    bus.emit('listing:new', { listing: l });
    Pricing.inspect(l);
    return l;
  }
  function setPrice(l, nou) {
    const vechi = l.pret;
    if (!nou || nou === vechi) return;
    l.pret = nou;
    l.updatedAt = now();
    l.warned = false;
    l.history.push({ t: now(), pret: nou });
    Pricing.train('preț modificat');
    if (nou < vechi) {
      const drop = Math.round((1 - nou / vechi) * 100);
      log('Piață', `Preț redus cu ${drop}%: „${l.titlu}” ${eur(vechi)} → ${eur(nou)}`);
      if (S.favs.includes(l.id)) notify({ kind: 'price', title: `📉 Preț redus cu ${drop}% la un favorit`, text: `${l.titlu}: ${eur(vechi)} → ${eur(nou)}`, id: l.id });
      bus.emit('listing:price_drop', { listing: l, drop });
      Pricing.inspect(l);
    } else {
      log('Piață', `Preț majorat: „${l.titlu}” ${eur(vechi)} → ${eur(nou)}`);
    }
  }

  /* ---------- Evenimentele simulate ---------- */
  function newListing() { addListing(makeListing(r), false); }
  function priceChange() {
    const l = pick(r, others());
    if (!l) return;
    const f = r() < 0.8 ? 1 - (0.03 + r() * 0.12) : 1 + (0.02 + r() * 0.04);
    setPrice(l, round500(l.pret * f));
  }
  function sell() {
    const cand = others().filter(l => !S.favs.includes(l.id) && now() - l.createdAt > 2 * DAY);
    const l = pick(r, cand);
    if (!l) return newListing();
    l.status = 'vândut';
    l.soldAt = now();
    log('Piață', `Vândut: „${l.titlu}” (${l.zona}) cu ${eur(l.pret)}`);
    // păstrăm memoria mică
    const sold = S.listings.filter(x => x.status === 'vândut' && !S.favs.includes(x.id));
    if (sold.length > 40) S.listings = S.listings.filter(x => x !== sold[0]);
  }

  function tick() {
    advance(CFG.TICK_HOURS * HOUR);
    const x = r(), n = active().length;
    if (n > 50) sell();
    else if (x < 0.42) newListing();
    else if (x < 0.78) priceChange();
    else sell();
    record();
    changed();
  }
  function advance(ms, manual) {
    S.offset += ms;
    if (manual) log('Sistem', `Timpul simulat a avansat cu ${plural(Math.round(ms / DAY), 'zi', 'zile')}`);
    Expiry.check();
    Viewings.tick();
    if (manual) { record(); changed(); }
  }
  function start() {
    clearInterval(timer);
    const ms = SPEEDS[S.speed];
    if (ms) timer = setInterval(tick, ms);
  }
  function setSpeed(s) {
    S.speed = s;
    start();
    log('Sistem', s === 'oprit' ? 'Simularea pieței a fost oprită' : `Simularea pieței rulează: ${s}`);
    changed();
  }
  function seedHistory() {
    const v = avgM2();
    S.history = Array.from({ length: 24 }, (_, i) => ({ t: now() - (24 - i) * HOUR, v: Math.round(v * (0.985 + Math.sin(i / 3) * 0.006 + i * 0.0006)) }));
    record();
  }
  return { start, setSpeed, advance, addListing, setPrice, avgM2, seedHistory, tick };
})();

/* ---------- Expirarea automată a anunțurilor proprietarului ---------- */
const Expiry = (() => {
  const left = l => CFG.EXPIRE_DAYS - Math.floor((now() - l.updatedAt) / DAY);
  function check() {
    for (const l of S.listings) {
      if (!l.mine || l.status !== 'activ') continue;
      const d = left(l);
      if (d <= 0) {
        l.status = 'inactiv';
        log('Sistem', `Anunț expirat automat după ${CFG.EXPIRE_DAYS} de zile fără actualizare: „${l.titlu}”`);
        notify({ kind: 'owner', title: '⌛ Anunțul tău a expirat', text: `„${l.titlu}” nu mai apare în căutări. Îl poți reînnoi din panoul Proprietar.`, id: l.id });
      } else if (d <= CFG.WARN_DAYS && !l.warned) {
        l.warned = true;
        log('Sistem', `Avertisment de expirare trimis: „${l.titlu}” (${plural(d, 'zi', 'zile')} rămase)`);
        notify({ kind: 'owner', title: '⏳ Anunțul tău expiră curând', text: `„${l.titlu}” expiră în ${plural(d, 'zi', 'zile')}.`, id: l.id });
      }
    }
  }
  function renew(l) {
    Object.assign(l, { updatedAt: now(), status: 'activ', warned: false });
    log('Sistem', `Anunț reînnoit: „${l.titlu}” (încă ${CFG.EXPIRE_DAYS} de zile)`);
    changed();
  }
  return { check, renew, left };
})();
