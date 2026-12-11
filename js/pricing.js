'use strict';
/* =====================================================================
   MOTOR AI DE PREȚ
   Regresie liniară multiplă (ridge) pe log(preț), antrenată în browser
   pe toate anunțurile. Se reantrenează automat la fiecare anunț nou
   sau schimbare de preț.
     log(preț) = b0 + b1·log(m²) + b2·camere + Σ zonă + Σ tip
   ===================================================================== */
const Pricing = (() => {
  const ZK = ZONE_LIST;                    // prima zonă (Centru) = referință
  const TK = ['Garsonieră', 'Casă'];       // Apartament = referință
  let beta = null, r2 = 0, n = 0, lastLog = 0;

  const feat = l => [1, Math.log(l.suprafata), l.camere,
    ...ZK.slice(1).map(z => (l.zona === z ? 1 : 0)),
    ...TK.map(t => (l.tip === t ? 1 : 0))];

  // Eliminare Gauss cu pivotare parțială: rezolvă A·x = b
  function solve(A, b) {
    const m = b.length, M = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < m; c++) {
      let p = c;
      for (let r = c + 1; r < m; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      const piv = M[c][c] || 1e-12;
      for (let r = 0; r < m; r++) {
        if (r === c) continue;
        const f = M[r][c] / piv;
        for (let k = c; k <= m; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((row, i) => row[m] / (row[i] || 1e-12));
  }

  const predict = l => Math.exp(feat(l).reduce((s, v, i) => s + v * beta[i], 0));

  function train(reason) {
    const data = S.listings.filter(l => l.status !== 'inactiv');
    const X = data.map(feat), y = data.map(l => Math.log(l.pret)), p = X[0].length;
    const A = Array.from({ length: p }, () => Array(p).fill(0)), b = Array(p).fill(0);
    X.forEach((x, i) => {
      for (let a = 0; a < p; a++) {
        b[a] += x[a] * y[i];
        for (let c = 0; c < p; c++) A[a][c] += x[a] * x[c];
      }
    });
    for (let a = 1; a < p; a++) A[a][a] += 0.05; // regularizare ridge
    beta = solve(A, b);
    n = data.length;
    const mean = data.reduce((s, l) => s + l.pret, 0) / n;
    const ssr = data.reduce((s, l) => s + (l.pret - predict(l)) ** 2, 0);
    const sst = data.reduce((s, l) => s + (l.pret - mean) ** 2, 0);
    r2 = 1 - ssr / sst;
    if (reason && Date.now() - lastLog > 30000) {
      lastLog = Date.now();
      log('AI', `Model de preț reantrenat automat pe ${n} anunțuri (${reason}) · precizie R² = ${r2.toFixed(2)}`);
    }
  }

  const estimate = l => (beta ? predict(l) : l.pret);
  const deal = l => { const e = estimate(l); return (e - l.pret) / e; }; // pozitiv = sub estimare
  function label(l) {
    const d = deal(l);
    if (d >= CFG.DEAL) return { cls: 'deal', text: `Ofertă avantajoasă −${Math.round(d * 100)}%` };
    if (d <= -CFG.OVER) return { cls: 'over', text: `Supraevaluat +${Math.round(-d * 100)}%` };
    return { cls: 'fair', text: 'Preț corect' };
  }
  // Ce a „învățat” modelul, în cuvinte
  function factors() {
    if (!beta) return null;
    const pct = x => Math.round((Math.exp(x) - 1) * 100);
    return {
      size: Math.round((Math.pow(1.1, beta[1]) - 1) * 100),
      room: pct(beta[2]),
      zones: ZK.map((z, i) => ({ z, pct: i === 0 ? 0 : pct(beta[2 + i]) })),
      tips: [{ t: 'Apartament', pct: 0 }, ...TK.map((t, i) => ({ t, pct: pct(beta[2 + ZK.length + i]) }))],
    };
  }
  // Verifică un anunț nou/modificat și anunță ofertele avantajoase pe magistrală
  function inspect(l) {
    if (l.status !== 'activ' || l.dealNotified || deal(l) < CFG.DEAL) return;
    l.dealNotified = true;
    log('AI', `Ofertă avantajoasă detectată: „${l.titlu}” (${l.zona}) e cu ${Math.round(deal(l) * 100)}% sub estimarea de ${eur(round500(estimate(l)))}`);
    bus.emit('listing:deal', { listing: l });
  }
  return { train, estimate, deal, label, factors, inspect, get r2() { return r2; }, get n() { return n; } };
})();
