'use strict';
/* =====================================================================
   INTERFAȚĂ: pagini, componente, grafice și evenimente.
   Fiecare pagină = un „shell” (desenat o dată) + „regiuni” care se
   redesenează live la fiecare eveniment, fără să atingă formularele.
   ===================================================================== */
const UI = (() => {
  let current = 'acasa';
  let filters = { zona: '', tip: '', camere: '', pretMax: '', sort: 'noi' };
  let journalFilter = 'Toate';
  let draft = newDraft();
  let viewTimer = null;

  /* ---------- Componente ---------- */
  const img = (id, w = 900) => `<img loading="lazy" src="${IMG(id, w)}" alt="">`;
  const tag = (cls, text) => `<span class="tag ${cls}">${text}</span>`;
  const options = (list, sel, empty) => (empty !== undefined ? `<option value="">${empty}</option>` : '') +
    list.map(v => `<option ${String(v) === String(sel) ? 'selected' : ''}>${v}</option>`).join('');
  const dropPct = l => (l.pret < l.history[0].pret ? Math.round((1 - l.pret / l.history[0].pret) * 100) : 0);

  function card(l, why) {
    const fav = S.favs.includes(l.id), lab = Pricing.label(l), drop = dropPct(l);
    const isNew = now() - l.createdAt < CFG.NEW_DAYS * DAY;
    return `<article class="card" tabindex="0" data-action="open" data-id="${l.id}">
      <div class="ph" data-icon="${ICON[l.tip]}">${img(l.photos[0], 700)}
        <div class="tags">${isNew ? tag('new', 'Nou') : ''}${lab.cls !== 'fair' ? tag(lab.cls, lab.text) : ''}${drop ? tag('drop', '↓ ' + drop + '%') : ''}${l.status === 'vândut' ? tag('sold', 'Vândut') : ''}</div>
        <button class="heart ${fav ? 'on' : ''}" data-action="fav" data-id="${l.id}" aria-label="Favorite">${fav ? '♥' : '♡'}</button>
        <div class="ph-price">${drop ? `<s>${eur(l.history[0].pret)}</s>` : ''}${eur(l.pret)}</div>
      </div>
      <div class="cbody">
        <h3>${esc(l.titlu)}</h3>
        <p class="meta">${l.zona} · ${l.camere} cam. · ${l.suprafata} m² · ${Math.round(l.pret / l.suprafata)} €/m²</p>
        ${why ? `<p class="why">✦ ${esc(why)}</p>` : ''}
      </div></article>`;
  }
  const grid = (list, empty, why) => (list.length
    ? `<div class="grid">${list.map(l => card(l, why && why(l))).join('')}</div>`
    : `<p class="empty">${empty}</p>`);

  const SRC_CLS = { 'Piață': 'blue', AI: 'violet', 'Regulă': 'gold', 'Vizionări': 'green', 'Recomandări': 'cyan', Sistem: 'grey' };
  const logItem = e => `<li><span class="src ${SRC_CLS[e.src] || 'grey'}">${e.src}</span><span class="txt">${esc(e.text)}</span><time>${fmtShort(e.t)}</time></li>`;

  function lineChart(pts, { w = 720, h = 200, unit = '€/m²', empty = 'Se colectează date…' } = {}) {
    if (pts.length < 2) return `<p class="muted small">${empty}</p>`;
    const vs = pts.map(p => p.v), min = Math.min(...vs), max = Math.max(...vs), span = max - min || 1;
    const X = i => 6 + i * (w - 12) / (pts.length - 1), Y = v => h - 18 - (v - min) / span * (h - 36);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
    const last = pts[pts.length - 1];
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Grafic">
      <defs><linearGradient id="gold-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b46a" stop-opacity=".32"/><stop offset="1" stop-color="#d9b46a" stop-opacity="0"/></linearGradient></defs>
      <line x1="0" x2="${w}" y1="${Y(max)}" y2="${Y(max)}" class="gridline"/><line x1="0" x2="${w}" y1="${Y(min)}" y2="${Y(min)}" class="gridline"/>
      <path d="${d}L${X(pts.length - 1)},${h}L${X(0)},${h}Z" fill="url(#gold-fade)"/>
      <path d="${d}" fill="none" stroke="#d9b46a" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="${X(pts.length - 1)}" cy="${Y(last.v)}" r="4.5" fill="#d9b46a"/>
      <text x="${w - 6}" y="${Y(max) - 5}" text-anchor="end">${Math.round(max).toLocaleString('ro-RO')} ${unit}</text>
      <text x="${w - 6}" y="${Y(min) + 13}" text-anchor="end">${Math.round(min).toLocaleString('ro-RO')} ${unit}</text></svg>`;
  }

  /* ---------- Pagini ---------- */
  const VIEWS = {
    acasa: {
      shell: () => `
        <section class="hero" style="--hero:url('${new URL(IMG(HERO_PHOTO, 2000), document.baseURI).href}')">
          <div class="wrap hero-in">
            <p class="eyebrow">Platformă imobiliară automatizată</p>
            <h1>Casa potrivită<br><em>te găsește singură.</em></h1>
            <p class="sub">ImoFlow urmărește piața non-stop, estimează prețul corect cu un model AI și îți execută regulile. Tu doar alegi.</p>
            <form class="qsearch" id="qsearch">
              <label><span>Zona</span><select name="zona">${options(ZONE_LIST, filters.zona, 'Toate zonele')}</select></label>
              <label><span>Tip</span><select name="tip">${options(TIPURI, filters.tip, 'Orice tip')}</select></label>
              <label><span>Buget maxim</span><input name="pretMax" type="number" step="5000" min="0" placeholder="ex. 80000" value="${esc(filters.pretMax)}"></label>
              <button class="btn gold">Caută</button>
            </form>
            <div data-region="stats" class="hero-stats"></div>
          </div>
        </section>
        <section class="wrap sec"><div class="sec-h"><div><p class="eyebrow">Învățat din ce faci</p><h2>Recomandate pentru tine</h2></div></div><div data-region="recs"></div></section>
        <section class="wrap sec"><div class="sec-h"><div><p class="eyebrow">Modelul AI de preț</p><h2>Oferte avantajoase detectate automat</h2></div><button class="link" data-action="see-deals">Vezi toate →</button></div><div data-region="deals"></div></section>
        <section class="wrap sec"><div class="sec-h"><div><p class="eyebrow"><span class="dot"></span> În timp real</p><h2>Acum pe piață</h2></div><a class="link" href="#piata">Piața live →</a></div><div data-region="ticker"></div></section>`,
      regions: {
        stats: () => {
          const deals = active().filter(l => Pricing.deal(l) >= CFG.DEAL).length;
          const up = S.viewings.filter(v => v.status === 'programată').length;
          return [[active().length, 'anunțuri active'], [deals, 'oferte avantajoase găsite de AI'], [S.rules.filter(r => r.enabled).length, 'reguli automate active'], [up, 'vizionări programate']]
            .map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('');
        },
        recs: () => {
          const r = Recs.recommend();
          const head = r.mode === 'initial'
            ? `<p class="lead">Încă nu te cunoaștem, așa că îți arătăm cele mai noi anunțuri. Apasă ♥ sau deschide un anunț și platforma învață singură ce îți place.</p>`
            : `<div class="chips"><span class="muted small">Profilul tău:</span>${Recs.topPrefs().map(t => `<span class="chip">${esc(t)}</span>`).join('')}<button class="link small" data-action="reset-prefs">Resetează</button></div>`;
          return head + grid(r.items, 'Ai văzut toate anunțurile potrivite. Pe măsură ce apar anunțuri noi, lista se completează singură.', r.mode === 'personal' && Recs.reason);
        },
        deals: () => grid(active().filter(l => Pricing.deal(l) >= CFG.DEAL).sort((a, b) => Pricing.deal(b) - Pricing.deal(a)).slice(0, 4), 'Momentan nicio ofertă avantajoasă. AI-ul verifică fiecare anunț nou.'),
        ticker: () => `<ul class="feed">${S.log.filter(e => e.src !== 'Recomandări').slice(0, 6).map(logItem).join('')}</ul>`,
      },
    },

    explorare: {
      shell: () => `<section class="wrap sec">
        <div class="sec-h"><div><p class="eyebrow">Catalog</p><h1>Explorează</h1></div></div>
        <div class="filters panel">
          <label><span>Zona</span><select data-filter="zona">${options(ZONE_LIST, filters.zona, 'Toate')}</select></label>
          <label><span>Tip</span><select data-filter="tip">${options(TIPURI, filters.tip, 'Toate')}</select></label>
          <label><span>Camere</span><select data-filter="camere">${options(['1', '2', '3', '4+'], filters.camere, 'Oricâte')}</select></label>
          <label><span>Preț maxim (€)</span><input type="number" min="0" step="5000" data-filter="pretMax" value="${esc(filters.pretMax)}" placeholder="ex. 70000"></label>
          <label><span>Sortare</span><select data-filter="sort">${[['noi', 'Cele mai noi'], ['deal', 'Cele mai avantajoase oferte'], ['asc', 'Preț crescător'], ['desc', 'Preț descrescător']].map(([v, t]) => `<option value="${v}" ${filters.sort === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <button class="btn gold" data-action="alert-filters">🔔 Creează alertă automată</button>
        </div>
        <div data-region="results"></div></section>`,
      regions: {
        results: () => {
          const f = filters;
          const list = active().filter(l => (!f.zona || l.zona === f.zona) && (!f.tip || l.tip === f.tip)
            && (!f.camere || (f.camere === '4+' ? l.camere >= 4 : l.camere === +f.camere)) && (!f.pretMax || l.pret <= +f.pretMax));
          const sorter = { noi: (a, b) => b.createdAt - a.createdAt, deal: (a, b) => Pricing.deal(b) - Pricing.deal(a), asc: (a, b) => a.pret - b.pret, desc: (a, b) => b.pret - a.pret }[f.sort];
          return `<p class="muted small count-line">${plural(list.length, 'anunț găsit', 'anunțuri găsite')} · ${esc(describe(f))} · lista se actualizează live</p>` +
            grid(list.sort(sorter), 'Niciun anunț acum. Creează o alertă și te anunțăm automat când apare.');
        },
      },
    },

    piata: {
      shell: () => `<section class="wrap sec">
        <div class="sec-h"><div><p class="eyebrow"><span class="dot"></span> Simulare în timp real</p><h1>Piața live</h1></div>
          <div class="seg" data-region="speed"></div></div>
        <div class="kpis" data-region="kpi"></div>
        <div class="cols-2">
          <div class="panel"><h3>Preț mediu pe m²</h3><div data-region="chart"></div></div>
          <div class="panel"><h3>Zone</h3><div data-region="zones"></div></div>
        </div>
        <div class="cols-2">
          <div class="panel ai-panel"><h3><span class="pill violet">AI</span> Ce a învățat modelul de preț</h3><div data-region="model"></div></div>
          <div class="panel"><h3>Fluxul pieței</h3><div data-region="feed"></div></div>
        </div></section>`,
      regions: {
        speed: () => Object.keys(SPEEDS).map(s => `<button class="${S.speed === s ? 'on' : ''}" data-action="speed" data-v="${s}">${{ oprit: '❚❚ Oprit', lent: 'Lent', normal: 'Normal', rapid: 'Rapid ⏩' }[s]}</button>`).join(''),
        kpi: () => {
          const h = S.history, cur = Market.avgM2(), prev = h.length > 12 ? h[h.length - 13].v : h[0]?.v || cur;
          const delta = prev ? ((cur - prev) / prev * 100) : 0;
          const day = S.log.filter(e => e.src === 'Piață' && now() - e.t < DAY).length;
          const fired = S.rules.reduce((s, r) => s + (r.runs || 0), 0);
          return [
            ['Anunțuri active', active().length, `${S.listings.filter(l => l.status === 'vândut').length} vândute recent`],
            ['Preț mediu', `${cur.toLocaleString('ro-RO')} €/m²`, `<span class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)}%</span> în ultimele 12 h`],
            ['Evenimente (24 h)', day, 'anunțuri, prețuri, vânzări'],
            ['Reguli declanșate', fired, 'acțiuni executate automat'],
          ].map(([t, v, s]) => `<div class="kpi"><span>${t}</span><b>${v}</b><small>${s}</small></div>`).join('');
        },
        chart: () => lineChart(S.history),
        zones: () => {
          const rows = ZONE_LIST.map(z => {
            const a = active().filter(l => l.zona === z);
            return { z, n: a.length, v: a.length ? Math.round(a.reduce((s, l) => s + l.pret / l.suprafata, 0) / a.length) : 0 };
          });
          const max = Math.max(...rows.map(r => r.v)) || 1;
          return `<ul class="bars">${rows.sort((a, b) => b.v - a.v).map(r => `<li><span>${r.z}</span><div class="bar"><i style="width:${r.v / max * 100}%"></i></div><b>${r.v.toLocaleString('ro-RO')} €/m²</b><small>${r.n}</small></li>`).join('')}</ul>`;
        },
        model: () => {
          const f = Pricing.factors();
          if (!f) return '';
          const sign = x => (x > 0 ? '+' : '') + x + '%';
          return `<div class="model-top"><div><b>${Pricing.n}</b><span>anunțuri de antrenare</span></div><div><b>${Pricing.r2.toFixed(2)}</b><span>precizie (R²)</span></div><div><b>auto</b><span>reantrenare la fiecare schimbare</span></div></div>
            <ul class="facts-list">
              <li>Suprafață cu 10% mai mare <b>${sign(f.size)}</b> la preț</li>
              <li>O cameră în plus (aceeași suprafață) <b>${sign(f.room)}</b></li>
              ${f.tips.slice(1).map(t => `<li>${t.t} față de apartament <b>${sign(t.pct)}</b></li>`).join('')}
            </ul>
            <p class="muted small">Efectul zonei față de Centru:</p>
            <ul class="bars mini">${f.zones.slice(1).sort((a, b) => b.pct - a.pct).map(z => `<li><span>${z.z}</span><div class="bar neg"><i style="width:${Math.min(100, Math.abs(z.pct) * 2)}%"></i></div><b>${sign(z.pct)}</b></li>`).join('')}</ul>`;
        },
        feed: () => `<ul class="feed tall">${S.log.filter(e => ['Piață', 'AI', 'Regulă'].includes(e.src)).slice(0, 14).map(logItem).join('')}</ul>`,
      },
    },

    automatizari: {
      shell: () => `<section class="wrap sec">
        <div class="sec-h"><div><p class="eyebrow">Motorul de reguli</p><h1>Automatizări</h1>
          <p class="lead">Fiecare regulă ascultă evenimentele platformei și acționează singură: DACĂ se întâmplă ceva ȘI condițiile sunt îndeplinite, ATUNCI execută acțiunile.</p></div></div>
        <div class="cols-rules">
          <div data-region="rules"></div>
          <aside class="panel builder"><h3>Regulă nouă</h3><div id="builder">${builderHTML()}</div>
            <h4>Sau pornește de la un șablon</h4>
            <div class="tpls">${RULE_TEMPLATES.map((t, i) => `<button class="tpl" data-action="tpl" data-i="${i}">${TRIGGERS[t.trigger].icon} ${esc(t.name)}</button>`).join('')}</div>
          </aside>
        </div>
        <div class="panel"><div class="sec-h tight"><h3>Jurnalul sistemului</h3><div class="seg small" data-region="jf"></div></div><div data-region="journal"></div></div>
      </section>`,
      regions: {
        rules: () => S.rules.length ? S.rules.map(r => {
          const t = TRIGGERS[r.trigger];
          const fired = Date.now() - (r.firedAt || 0) < 5000;
          return `<article class="rule ${r.enabled ? '' : 'off'} ${fired ? 'fired' : ''}">
            <div class="rule-h"><h3>${esc(r.name)}</h3>
              <label class="switch"><input type="checkbox" data-action="rule-toggle" data-id="${r.id}" ${r.enabled ? 'checked' : ''}><i></i></label></div>
            <div class="flow">
              <span class="k">DACĂ</span><span class="chip t">${t.icon} ${t.label}</span>
              ${r.conds.length ? `<span class="k">ȘI</span>${r.conds.map(c => `<span class="chip">${esc(Rules.condText(c))}</span>`).join('')}` : ''}
              <span class="k">ATUNCI</span>${r.actions.map(a => `<span class="chip a">${ACTIONS[a].icon} ${ACTIONS[a].label}</span>`).join('')}
            </div>
            <div class="rule-f"><span>⚡ ${plural(r.runs || 0, 'rulare', 'rulări')}${r.last ? ` · ultima ${fmtShort(r.last)}` : ''}</span><button class="link small" data-action="rule-del" data-id="${r.id}">Șterge</button></div>
          </article>`;
        }).join('') : '<p class="empty">Nicio regulă. Creează una în dreapta.</p>',
        jf: () => ['Toate', ...Object.keys(SRC_CLS)].map(s => `<button class="${journalFilter === s ? 'on' : ''}" data-action="jf" data-v="${s}">${s}</button>`).join(''),
        journal: () => `<ul class="feed tall">${S.log.filter(e => journalFilter === 'Toate' || e.src === journalFilter).slice(0, 40).map(logItem).join('') || '<li class="muted">Nimic încă.</li>'}</ul>`,
      },
    },

    proprietar: {
      shell: () => `<section class="wrap sec">
        <div class="sec-h"><div><p class="eyebrow">Pentru proprietari</p><h1>Panoul proprietarului</h1></div>
          <div class="seg"><button data-action="advance" data-v="1">⏩ +1 zi</button><button data-action="advance" data-v="10">⏩ +10 zile</button></div></div>
        <div class="cols-2 wide-left">
          <form id="publish" class="panel">
            <h3>Publică un anunț</h3>
            <div class="form-grid">
              <label><span>Tip</span><select name="tip">${options(TIPURI, 'Apartament')}</select></label>
              <label><span>Zona</span><select name="zona">${options(ZONE_LIST, 'Botanica')}</select></label>
              <label><span>Camere</span><input name="camere" type="number" min="1" max="10" value="2" required></label>
              <label><span>Suprafață (m²)</span><input name="suprafata" type="number" min="10" max="1000" value="58" required></label>
              <label><span>Etaj</span><input name="etaj" type="number" min="0" max="40" value="4"></label>
              <label><span>Preț (€)</span><input name="pret" type="number" min="1000" step="500" value="52000" required></label>
              <label class="wide"><span>Titlu</span><input name="titlu" maxlength="70" placeholder="Lasă gol sau apasă „Generează automat”"></label>
              <label class="wide"><span>Descriere</span><textarea name="descriere" rows="2" maxlength="300"></textarea></label>
            </div>
            <div id="est" class="ai-box"></div>
            <div class="row"><button type="button" class="btn ghost" data-action="gen">✨ Generează automat titlul și descrierea</button><button class="btn gold">Publică anunțul</button></div>
          </form>
          <div class="panel"><h3>Ce se întâmplă automat la publicare</h3>
            <ol class="steps">
              <li><b>AI-ul estimează prețul</b> și te avertizează dacă e peste piață.</li>
              <li><b>Modelul se reantrenează</b> cu anunțul tău.</li>
              <li><b>Regulile cumpărătorilor</b> sunt verificate și se trimit alerte.</li>
              <li><b>Ofertele avantajoase</b> sunt semnalate pe pagina principală.</li>
              <li>După <b>${CFG.EXPIRE_DAYS} de zile</b> fără actualizare anunțul expiră; primești avertisment cu ${CFG.WARN_DAYS} zile înainte.</li>
            </ol></div>
        </div>
        <div class="panel"><h3>Anunțurile mele</h3><div data-region="mine"></div></div></section>`,
      regions: {
        mine: () => {
          const rows = S.listings.filter(l => l.mine).sort((a, b) => b.createdAt - a.createdAt).map(l => {
            const left = Expiry.left(l), lab = Pricing.label(l);
            const st = l.status === 'inactiv' ? tag('over', 'Expirat') : l.status === 'vândut' ? tag('sold', 'Vândut')
              : left <= CFG.WARN_DAYS ? tag('drop', `Expiră în ${plural(left, 'zi', 'zile')}`) : tag('ok', `Activ · ${left} zile`);
            return `<tr><td><div class="mini-l"><div class="ph sm" data-icon="${ICON[l.tip]}">${img(l.photos[0], 200)}</div><div><b>${esc(l.titlu)}</b><span class="muted small">${l.zona} · ${l.camere} cam. · ${l.suprafata} m²</span></div></div></td>
              <td><div class="row tight"><input type="number" step="500" min="1000" value="${l.pret}" id="p-${l.id}" aria-label="Preț"><button class="btn sm" data-action="price" data-id="${l.id}">Salvează</button></div></td>
              <td>${tag(lab.cls, lab.text)}<div class="muted small">AI: ${eur(round500(Pricing.estimate(l)))}</div></td>
              <td>${st}</td><td><button class="btn sm ghost" data-action="renew" data-id="${l.id}">Reînnoiește</button></td></tr>`;
          }).join('');
          return `<div class="table-wrap"><table class="tbl"><thead><tr><th>Anunț</th><th>Preț</th><th>Evaluare AI</th><th>Stare</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
        },
      },
      after: updateEstimate,
    },

    favorite: {
      shell: () => `<section class="wrap sec"><div class="sec-h"><div><p class="eyebrow">Salvate</p><h1>Favorite și vizionări</h1>
        <p class="lead">Dacă prețul unui anunț de aici scade, primești automat o alertă.</p></div></div><div data-region="favs"></div>
        <div class="cols-2 wide-left">
          <div class="panel"><h3>Calendarul vizionărilor</h3><p class="muted small">Vizionările se programează singure în primul interval liber (luni–vineri, 10–18), primești memento cu o zi înainte și se marchează singure ca efectuate.</p><div data-region="calendar"></div></div>
          <div class="panel"><h3>Vizionări următoare</h3><div data-region="upcoming"></div></div>
        </div></section>`,
      regions: {
        favs: () => grid(S.favs.map(byId).filter(Boolean), 'Nu ai anunțuri salvate. Apasă ♥ pe un anunț.'),
        calendar: () => {
          const days = [], d = new Date(now());
          d.setHours(0, 0, 0, 0);
          while (days.length < 5) { if (d.getDay() % 6 !== 0) days.push(new Date(d)); d.setDate(d.getDate() + 1); }
          const head = days.map(x => `<th>${x.toLocaleDateString('ro-RO', { weekday: 'short', day: 'numeric' })}</th>`).join('');
          const rows = SLOT_HOURS.map(h => `<tr><td class="hr">${h}:00</td>${days.map(x => {
            const t = new Date(x).setHours(h, 0, 0, 0);
            const v = S.viewings.find(y => y.t === t && y.status !== 'anulată');
            if (v) { const l = byId(v.listingId); return `<td><button class="slot busy me ${v.status === 'efectuată' ? 'done' : ''}" data-action="open" data-id="${v.listingId}" title="${esc(l ? l.titlu : '')}">${l ? l.zona : ''}</button></td>`; }
            return `<td><span class="slot ${t < now() ? 'past' : ''}"></span></td>`;
          }).join('')}</tr>`).join('');
          return `<div class="table-wrap"><table class="cal"><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
        },
        upcoming: () => {
          const list = Viewings.upcoming();
          return list.length ? `<ul class="vlist">${list.map(v => {
            const l = byId(v.listingId);
            return `<li><div><b>${fmtDate(v.t)}</b><span><a href="#" data-action="open" data-id="${l.id}">${esc(l.titlu)}</a> · ${l.zona}</span>${v.reminded ? '<small class="green-t">✓ memento trimis</small>' : ''}</div><button class="btn sm ghost" data-action="cancel-v" data-id="${v.id}">Anulează</button></li>`;
          }).join('')}</ul>` : '<p class="muted small">Nicio vizionare programată. Deschide un anunț și apasă „Programează vizionare automat”.</p>';
        },
      },
    },
  };

  function describe(f) {
    const p = [];
    if (f.zona) p.push(f.zona);
    if (f.tip) p.push(f.tip);
    if (f.camere) p.push(f.camere + ' cam.');
    if (f.pretMax) p.push('max. ' + eur(+f.pretMax));
    return p.join(', ') || 'toate anunțurile';
  }

  /* ---------- Constructorul de reguli ---------- */
  function newDraft() { return { name: '', trigger: 'listing:new', conds: [{ field: 'zona', op: '=', value: 'Centru' }], actions: ['notify'] }; }
  function condHTML(c, i) {
    const f = FIELDS[c.field];
    const fields = Object.entries(FIELDS).filter(([, v]) => !v.only || v.only === draft.trigger);
    const ops = f.type === 'num' ? ['>=', '<=', '>', '<', '='] : ['=', '!='];
    const val = f.type === 'zone' ? `<select data-b="value" data-i="${i}">${options(ZONE_LIST, c.value)}</select>`
      : f.type === 'tip' ? `<select data-b="value" data-i="${i}">${options(TIPURI, c.value)}</select>`
      : `<input type="number" data-b="value" data-i="${i}" value="${esc(c.value)}">`;
    return `<div class="cond"><select data-b="field" data-i="${i}">${fields.map(([k, v]) => `<option value="${k}" ${k === c.field ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      <select data-b="op" data-i="${i}">${ops.map(o => `<option value="${o}" ${o === c.op ? 'selected' : ''}>${OPS[o]}</option>`).join('')}</select>${val}
      <button type="button" class="x" data-action="b-del" data-i="${i}" aria-label="Șterge condiția">×</button></div>`;
  }
  function builderHTML() {
    const t = TRIGGERS[draft.trigger];
    return `<label><span>Numele regulii</span><input data-b="name" value="${esc(draft.name)}" placeholder="ex. Ofertă avantajoasă în Centru"></label>
      <div class="step"><span class="k">DACĂ</span><select data-b="trigger">${Object.entries(TRIGGERS).map(([k, v]) => `<option value="${k}" ${k === draft.trigger ? 'selected' : ''}>${v.icon} ${v.label}</option>`).join('')}</select></div>
      ${t.listing ? `<div class="step"><span class="k">ȘI</span><div class="conds">${draft.conds.map(condHTML).join('')}<button type="button" class="btn ghost sm" data-action="b-add">+ condiție</button></div></div>` : ''}
      <div class="step"><span class="k">ATUNCI</span><div class="acts">${Object.entries(ACTIONS).filter(([, a]) => t.listing || !a.listing).map(([k, a]) => `<label class="check"><input type="checkbox" data-b="act" value="${k}" ${draft.actions.includes(k) ? 'checked' : ''}><span>${a.icon} ${a.label}</span></label>`).join('')}</div></div>
      <button type="button" class="btn gold block" data-action="b-save">⚡ Activează regula</button>`;
  }
  const redrawBuilder = () => { const b = $('#builder'); if (b) b.innerHTML = builderHTML(); };
  function onBuilder(el) {
    const k = el.dataset.b, i = +el.dataset.i;
    if (k === 'name') { draft.name = el.value; return; }
    if (k === 'trigger') {
      draft.trigger = el.value;
      draft.conds = draft.conds.filter(c => !FIELDS[c.field].only || FIELDS[c.field].only === draft.trigger);
      if (!TRIGGERS[draft.trigger].listing) draft.actions = draft.actions.filter(a => !ACTIONS[a].listing);
    }
    if (k === 'field') {
      const type = FIELDS[el.value].type;
      draft.conds[i] = { field: el.value, op: type === 'num' ? '>=' : '=', value: type === 'zone' ? ZONE_LIST[0] : type === 'tip' ? TIPURI[0] : 0 };
    }
    if (k === 'op') draft.conds[i].op = el.value;
    if (k === 'value') { draft.conds[i].value = el.value; return; }
    if (k === 'act') { draft.actions = el.checked ? [...draft.actions, el.value] : draft.actions.filter(a => a !== el.value); return; }
    redrawBuilder();
  }
  function saveDraft() {
    if (!draft.actions.length) return toast({ kind: 'info', title: 'Alege cel puțin o acțiune' });
    const t = TRIGGERS[draft.trigger];
    const name = draft.name.trim() || `${t.label}${draft.conds.length && t.listing ? ': ' + draft.conds.map(Rules.condText).join(', ') : ''}`;
    Rules.add({ ...draft, name, conds: t.listing ? draft.conds : [] });
    toast({ kind: 'rule', title: '⚡ Regula este activă', text: name });
    draft = newDraft();
    render();
  }

  /* ---------- Formularul proprietarului ---------- */
  function formListing() {
    const f = $('#publish');
    if (!f) return null;
    const d = Object.fromEntries(new FormData(f));
    return { ...d, camere: +d.camere || 1, suprafata: +d.suprafata || 10, pret: +d.pret || 0, etaj: +d.etaj || 0 };
  }
  function updateEstimate() {
    const d = formListing(), box = $('#est');
    if (!d || !box) return;
    const est = round500(Pricing.estimate(d)), diff = d.pret ? (d.pret - est) / est : 0;
    const cls = diff > CFG.OVER ? 'over' : diff < -CFG.DEAL ? 'deal' : 'fair';
    const msg = cls === 'over' ? 'Prețul tău e peste piață; anunțul va primi mai puțin interes.'
      : cls === 'deal' ? 'Prețul tău e sub piață; anunțul va fi semnalat ca ofertă avantajoasă.' : 'Prețul tău e în linie cu piața.';
    box.innerHTML = `<div class="ai-h"><span class="pill violet">AI</span> Preț recomandat: <b>${eur(est)}</b> <span class="muted small">(interval ${eur(round500(est * 0.93))} – ${eur(round500(est * 1.07))})</span></div>
      <p class="small">${d.pret ? `${tag(cls, (diff > 0 ? '+' : '') + Math.round(diff * 100) + '% față de estimare')} ${msg}` : ''}</p>`;
  }
  function generateText() {
    const d = formListing(), f = $('#publish'), r = rng(Date.now() % 100000);
    f.titlu.value = makeTitle(r, d.tip, d.camere);
    f.descriere.value = makeDescription(r, d.tip, d.zona, d.etaj || 1);
    log('AI', `Titlu și descriere generate automat pentru anunțul din ${d.zona}`);
  }
  function publish() {
    const d = formListing(), r = Math.random;
    const est = Pricing.estimate(d);
    const l = Market.addListing({
      tip: d.tip, zona: d.zona, camere: d.camere, suprafata: d.suprafata, pret: round500(d.pret), etaj: d.tip === 'Casă' ? null : d.etaj,
      titlu: d.titlu.trim() || makeTitle(r, d.tip, d.camere), descriere: d.descriere.trim() || makeDescription(r, d.tip, d.zona, d.etaj || 1),
      photos: makePhotos(r, d.tip),
    }, true);
    if (d.pret > est * (1 + CFG.OVER)) log('AI', `Avertisment: „${l.titlu}” e cu ${Math.round((d.pret / est - 1) * 100)}% peste estimare`);
    toast({ kind: 'owner', title: '✅ Anunț publicat', text: `${l.titlu} · ${eur(l.pret)}`, id: l.id });
    $('#publish').reset();
    changed();
    render();
  }

  /* ---------- Fereastra de detalii ---------- */
  function actionsHTML(l) {
    const fav = S.favs.includes(l.id);
    const v = Viewings.forListing(l.id);
    return `<button class="btn ${fav ? 'gold' : 'ghost'}" data-action="fav" data-id="${l.id}">${fav ? '♥ Salvat la Favorite' : '♡ Salvează la Favorite'}</button>
      ${v ? `<span class="booked">📅 Vizionare: <b>${fmtDate(v.t)}</b></span><button class="btn ghost sm" data-action="cancel-v" data-id="${v.id}">Anulează</button>`
        : l.status === 'activ' ? `<button class="btn" data-action="book" data-id="${l.id}">📅 Programează vizionare automat</button>` : ''}`;
  }
  function openDetail(id) {
    const l = byId(id);
    if (!l) return;
    closeDetail();
    const est = Pricing.estimate(l), lab = Pricing.label(l), seen = S.seen.includes(l.id);
    const pos = Math.max(2, Math.min(98, 50 + (l.pret / est - 1) / 0.3 * 50));
    $('#modal-body').innerHTML = `
      <div class="m-gal"><div class="ph big" data-icon="${ICON[l.tip]}" id="m-main">${img(l.photos[0], 1400)}</div>
        <div class="m-thumbs">${l.photos.map(p => `<button class="ph" data-icon="${ICON[l.tip]}" data-action="gal" data-p="${p}">${img(p, 300)}</button>`).join('')}</div></div>
      <div class="m-body">
        <div class="m-head"><div><p class="eyebrow">${l.tip} · ${l.zona}${l.status !== 'activ' ? ` · ${l.status === 'vândut' ? 'vândut' : 'expirat'}` : ''}</p><h2>${esc(l.titlu)}</h2></div>
          <div class="m-price">${eur(l.pret)}<small>${Math.round(l.pret / l.suprafata)} €/m²</small></div></div>
        <div class="facts"><div><b>${l.camere}</b><span>camere</span></div><div><b>${l.suprafata} m²</b><span>suprafață</span></div><div><b>${l.etaj ?? '—'}</b><span>etaj</span></div><div><b>${fmtShort(l.createdAt).split(',')[0]}</b><span>publicat</span></div></div>
        <p>${esc(l.descriere)}</p>
        <div class="ai-box"><div class="ai-h"><span class="pill violet">AI</span> Estimare automată: <b>${eur(round500(est))}</b> ${tag(lab.cls, lab.text)}</div>
          <div class="gauge"><i style="left:${pos}%"></i></div><div class="gauge-l"><span>−30%</span><span>estimare</span><span>+30%</span></div>
          <p class="muted small">Model de regresie antrenat automat pe ${Pricing.n} anunțuri · R² ${Pricing.r2.toFixed(2)}</p></div>
        <h4>Istoricul prețului</h4>${lineChart(l.history.map(h => ({ v: h.pret })), { w: 560, h: 120, unit: '€', empty: 'Prețul nu s-a schimbat de la publicare.' })}
        <div class="m-actions" id="m-actions" data-id="${l.id}">${actionsHTML(l)}</div>
        <div class="progress"><div class="bar"><i id="vbar" style="width:${seen ? 100 : 0}%"></i></div>
          <span id="vtext" class="muted small">${seen ? '✓ Interesul pentru acest anunț e deja înregistrat.' : `Învăț ce îți place… 0/${CFG.VIEW_SECONDS} s`}</span></div>
      </div>`;
    $('#modal').hidden = false;
    document.body.classList.add('locked');
    if (seen || l.status !== 'activ') return;
    let s = 0;
    viewTimer = setInterval(() => {
      s++;
      $('#vbar').style.width = (s / CFG.VIEW_SECONDS * 100) + '%';
      $('#vtext').textContent = `Învăț ce îți place… ${s}/${CFG.VIEW_SECONDS} s`;
      if (s >= CFG.VIEW_SECONDS) {
        clearInterval(viewTimer);
        viewTimer = null;
        Recs.markSeen(l);
        $('#vtext').textContent = '✓ Interes înregistrat: profilul și recomandările s-au actualizat.';
      }
    }, 1000);
  }
  function closeDetail() {
    if (viewTimer) { clearInterval(viewTimer); viewTimer = null; }
    $('#modal').hidden = true;
    document.body.classList.remove('locked');
  }
  const refreshModalActions = () => { const m = $('#m-actions'); if (m && !$('#modal').hidden) m.innerHTML = actionsHTML(byId(m.dataset.id)); };

  /* ---------- Antet și sertarul de alerte ---------- */
  function header() {
    const unread = S.notifs.filter(n => !n.read).length;
    $('#badge').textContent = unread;
    $('#badge').hidden = !unread;
    $('#fav-count').textContent = S.favs.length || '';
    $('#clock').textContent = fmtDate(now());
    $('#live').classList.toggle('paused', S.speed === 'oprit');
    $('#live-label').textContent = S.speed === 'oprit' ? 'PAUZĂ' : 'LIVE';
    $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === current));
    if (!$('#drawer').hidden) drawerBody();
  }
  function drawerBody() {
    $('#drawer-list').innerHTML = S.notifs.length ? S.notifs.map(n => `<li class="k-${n.kind} ${n.read ? '' : 'unread'}" ${n.id ? `data-action="open" data-id="${n.id}"` : ''}>
      <b>${esc(n.title)}</b><span>${esc(n.text || '')}</span><time>${fmtShort(n.t)}</time></li>`).join('') : '<li class="muted">Nicio alertă încă.</li>';
  }
  function toggleDrawer(open = $('#drawer').hidden) {
    $('#drawer').hidden = !open;
    if (open) { drawerBody(); S.notifs.forEach(n => { n.read = true; }); save(); setTimeout(header, 50); }
  }

  /* ---------- Desenare ---------- */
  function fill(force) {
    const v = VIEWS[current], focus = document.activeElement;
    $$('[data-region]').forEach(el => {
      if (!force && focus && focus !== document.body && el.contains(focus)) return; // nu întrerupem ce scrie utilizatorul
      el.innerHTML = v.regions[el.dataset.region]();
    });
  }
  function render() {
    current = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'acasa';
    $('#view').innerHTML = VIEWS[current].shell();
    fill(true);
    VIEWS[current].after?.();
    header();
  }
  let queued = false;
  function refresh() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fill(false); header(); refreshModalActions(); });
  }

  /* ---------- Evenimente ---------- */
  function onClick(e) {
    if (e.target.id === 'modal') return closeDetail();
    const el = e.target.closest('[data-action]');
    if (!el) {
      if (!$('#drawer').hidden && !e.target.closest('#drawer')) toggleDrawer(false);
      return;
    }
    const id = el.dataset.id;
    switch (el.dataset.action) {
      case 'open': e.preventDefault(); toggleDrawer(false); return openDetail(id);
      case 'fav': Recs.toggleFav(id); return refreshModalActions();
      case 'book': { const v = Viewings.book(id); if (!v) toast({ kind: 'info', title: 'Niciun interval liber în următoarele 3 săptămâni' }); return refreshModalActions(); }
      case 'cancel-v': Viewings.cancel(+id); return refreshModalActions();
      case 'gal': { const m = $('#m-main img'); if (m) m.src = IMG(el.dataset.p, 1400); return; }
      case 'close-modal': return closeDetail();
      case 'drawer': return toggleDrawer();
      case 'clear-notifs': S.notifs = []; changed(); return drawerBody();
      case 'live': return Market.setSpeed(S.speed === 'oprit' ? 'normal' : 'oprit');
      case 'speed': return Market.setSpeed(el.dataset.v);
      case 'advance': return Market.advance(+el.dataset.v * DAY, true);
      case 'reset-prefs':
        S.prefs = { zona: {}, tip: {}, camere: {}, pret: {} }; S.seen = [];
        log('Recomandări', 'Profilul de preferințe a fost resetat');
        return changed();
      case 'see-deals': filters = { zona: '', tip: '', camere: '', pretMax: '', sort: 'deal' }; location.hash = '#explorare'; return;
      case 'alert-filters': {
        const r = Rules.fromFilters(filters, describe(filters));
        return toast({ kind: 'rule', title: '🔔 Alertă automată creată', text: `${r.name}. O găsești în Automatizări.` });
      }
      case 'rule-toggle': {
        const r = S.rules.find(x => x.id === +id);
        r.enabled = el.checked;
        log('Regulă', `Regula „${r.name}” a fost ${r.enabled ? 'activată' : 'dezactivată'}`);
        return changed();
      }
      case 'rule-del': S.rules = S.rules.filter(r => r.id !== +id); return changed();
      case 'tpl': Rules.add(RULE_TEMPLATES[+el.dataset.i], 'adăugată din șablon'); return;
      case 'jf': journalFilter = el.dataset.v; return fill(true);
      case 'b-add': draft.conds.push({ field: 'pret', op: '<=', value: 80000 }); return redrawBuilder();
      case 'b-del': draft.conds.splice(+el.dataset.i, 1); return redrawBuilder();
      case 'b-save': return saveDraft();
      case 'price': return Market.setPrice(byId(id), round500(+$('#p-' + id).value)), changed();
      case 'renew': return Expiry.renew(byId(id));
      case 'gen': generateText(); return changed();
      case 'reset-demo':
        if (el.dataset.armed) return resetAll();
        el.dataset.armed = '1'; el.textContent = 'Sigur? Apasă din nou pentru a șterge tot';
        setTimeout(() => { delete el.dataset.armed; el.textContent = 'Resetează demonstrația'; }, 4000);
        return;
    }
  }
  function init() {
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeDetail(); toggleDrawer(false); }
      if (e.key === 'Enter' && e.target.classList?.contains('card')) openDetail(e.target.dataset.id);
    });
    document.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.filter) { filters[t.dataset.filter] = t.value; return fill(true); }
      if (t.dataset.b) onBuilder(t);
    });
    document.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.filter === 'pretMax') { filters.pretMax = t.value; const r = $('[data-region="results"]'); if (r) r.innerHTML = VIEWS.explorare.regions.results(); }
      if (t.dataset.b === 'name' || (t.dataset.b === 'value' && t.tagName === 'INPUT')) onBuilder(t);
      if (t.closest('#publish')) updateEstimate();
    });
    document.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.id === 'publish') publish();
      if (e.target.id === 'qsearch') {
        const d = Object.fromEntries(new FormData(e.target));
        filters = { ...filters, ...d, camere: '', sort: 'noi' };
        location.hash = '#explorare';
      }
    });
    document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.classList.add('broken'); }, true);
    window.addEventListener('hashchange', () => { closeDetail(); render(); window.scrollTo({ top: 0, behavior: 'instant' }); });
    onChange = refresh;
    render();
  }
  return { init, render };
})();

/* ===================== Pornire ===================== */
(function boot() {
  const first = loadState();
  if (first) {
    S.listings = seedListings();
    S.rules = defaultRules();
  }
  Pricing.train();
  if (first) {
    Market.seedHistory();
    active().forEach(l => { if (Pricing.deal(l) >= CFG.DEAL) l.dealNotified = true; });
    log('Sistem', `Platforma a pornit: ${S.listings.length} anunțuri, ${S.rules.length} reguli de automatizare`);
  }
  UI.init();
  Expiry.check();
  Viewings.tick();
  changed();
  Market.start();
})();
