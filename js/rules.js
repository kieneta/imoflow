'use strict';
/* =====================================================================
   MOTOR DE REGULI „DACĂ → ATUNCI”
   Fiecare regulă ascultă un eveniment de pe magistrală, verifică
   condițiile și execută acțiunile, fără intervenția utilizatorului.
   ===================================================================== */
const TRIGGERS = {
  'listing:new': { icon: '🏠', label: 'Apare un anunț nou', listing: true },
  'listing:price_drop': { icon: '📉', label: 'Scade prețul unui anunț', listing: true },
  'listing:deal': { icon: '🤖', label: 'AI-ul detectează o ofertă avantajoasă', listing: true },
  'viewing:done': { icon: '📅', label: 'Are loc o vizionare', listing: true },
};
const FIELDS = {
  zona: { label: 'Zona', type: 'zone' },
  tip: { label: 'Tipul', type: 'tip' },
  camere: { label: 'Camere', type: 'num' },
  pret: { label: 'Prețul (€)', type: 'num' },
  pretM2: { label: 'Preț/m² (€)', type: 'num' },
  discount: { label: 'Sub estimarea AI (%)', type: 'num' },
  scadere: { label: 'Reducerea de preț (%)', type: 'num', only: 'listing:price_drop' },
};
const OPS = { '=': 'este', '!=': 'nu este', '>=': '≥', '<=': '≤', '>': '>', '<': '<' };
const ACTIONS = {
  notify: { icon: '🔔', label: 'Trimite-mi o alertă' },
  favorite: { icon: '♥', label: 'Adaugă la Favorite', listing: true },
  viewing: { icon: '📅', label: 'Programează automat o vizionare', listing: true },
  email: { icon: '✉️', label: 'Trimite un e-mail proprietarului (simulat)', listing: true },
};
const RULE_TEMPLATES = [
  { name: 'Orice casă nouă sub 120.000 €', trigger: 'listing:new', conds: [{ field: 'tip', op: '=', value: 'Casă' }, { field: 'pret', op: '<=', value: 120000 }], actions: ['notify'] },
  { name: 'Ofertă foarte avantajoasă → Favorite', trigger: 'listing:deal', conds: [{ field: 'discount', op: '>=', value: 15 }], actions: ['notify', 'favorite'] },
  { name: 'Garsonieră de investiție → e-mail proprietarului', trigger: 'listing:new', conds: [{ field: 'tip', op: '=', value: 'Garsonieră' }, { field: 'pret', op: '<=', value: 35000 }], actions: ['notify', 'email'] },
];
function defaultRules() {
  return [
    { id: 1, name: 'Botanica sub 60.000 €', enabled: true, trigger: 'listing:new', conds: [{ field: 'zona', op: '=', value: 'Botanica' }, { field: 'pret', op: '<=', value: 60000 }], actions: ['notify'], runs: 0 },
    { id: 2, name: 'Ofertă avantajoasă în Centru → Favorite + vizionare', enabled: false, trigger: 'listing:deal', conds: [{ field: 'zona', op: '=', value: 'Centru' }], actions: ['notify', 'favorite', 'viewing'], runs: 0 },
    { id: 3, name: 'Reducere mare de preț', enabled: true, trigger: 'listing:price_drop', conds: [{ field: 'scadere', op: '>=', value: 10 }], actions: ['notify'], runs: 0 },
    { id: 4, name: 'După vizionare → e-mail proprietarului', enabled: true, trigger: 'viewing:done', conds: [], actions: ['notify', 'email'], runs: 0 },
  ];
}

const Rules = (() => {
  function value(field, l, p) {
    switch (field) {
      case 'pretM2': return Math.round(l.pret / l.suprafata);
      case 'discount': return Math.round(Pricing.deal(l) * 100);
      case 'scadere': return p.drop || 0;
      default: return l[field];
    }
  }
  function check(c, l, p) {
    const v = value(c.field, l, p);
    const w = FIELDS[c.field].type === 'num' ? +c.value : c.value;
    switch (c.op) {
      case '=': return v == w;
      case '!=': return v != w;
      case '>=': return v >= w;
      case '<=': return v <= w;
      case '>': return v > w;
      case '<': return v < w;
    }
    return false;
  }
  const condText = c => `${FIELDS[c.field].label} ${OPS[c.op]} ${FIELDS[c.field].type === 'num' && c.field === 'pret' ? eur(c.value) : c.value}`;
  function subject(p) {
    if (p.listing) return `${p.listing.titlu} · ${p.listing.zona} · ${eur(p.listing.pret)}${p.drop ? ` (−${p.drop}%)` : ''}`;
    return '';
  }
  function execute(r, p) {
    r.runs = (r.runs || 0) + 1;
    r.last = now();
    r.firedAt = Date.now();
    const done = [];
    for (const a of r.actions) {
      if (a === 'notify') { notify({ kind: 'rule', title: `⚡ ${r.name}`, text: subject(p), id: p.listing?.id }); done.push('alertă'); }
      if (a === 'favorite' && p.listing && !S.favs.includes(p.listing.id)) { Recs.toggleFav(p.listing.id, 'regulă automată'); done.push('adăugat la Favorite'); }
      if (a === 'viewing' && p.listing) { const v = Viewings.book(p.listing.id, 'regulă automată'); if (v) done.push('vizionare ' + fmtDate(v.t)); }
      if (a === 'email') done.push('e-mail trimis proprietarului');
    }
    log('Regulă', `⚡ „${r.name}” s-a declanșat (${subject(p)}) → ${done.join(', ') || 'nimic de făcut'}`);
  }
  function run(trigger, p) {
    for (const r of S.rules) {
      if (!r.enabled || r.trigger !== trigger) continue;
      if (p.listing && TRIGGERS[trigger].listing && !r.conds.every(c => check(c, p.listing, p))) continue;
      execute(r, p);
    }
  }
  Object.keys(TRIGGERS).forEach(t => bus.on(t, p => run(t, p)));

  function add(rule, how = 'creată') {
    const r = { ...rule, id: nextId(), enabled: true, runs: 0, conds: rule.conds.map(c => ({ ...c })), actions: [...rule.actions] };
    S.rules.unshift(r);
    log('Regulă', `Regulă ${how}: „${r.name}”`);
    changed();
    return r;
  }
  // „Salvează căutarea” = o regulă cu declanșator „anunț nou”
  function fromFilters(f, describe) {
    const conds = [];
    if (f.zona) conds.push({ field: 'zona', op: '=', value: f.zona });
    if (f.tip) conds.push({ field: 'tip', op: '=', value: f.tip });
    if (f.camere) conds.push(f.camere === '4+' ? { field: 'camere', op: '>=', value: 4 } : { field: 'camere', op: '=', value: +f.camere });
    if (f.pretMax) conds.push({ field: 'pret', op: '<=', value: +f.pretMax });
    return add({ name: 'Căutare: ' + describe, trigger: 'listing:new', conds, actions: ['notify'] }, 'creată din căutare');
  }
  return { add, fromFilters, condText, check };
})();
