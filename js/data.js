'use strict';
/* =====================================================================
   DATE: zone, fotografii, generatorul de anunțuri (folosit și de
   simulatorul de piață) și datele demo inițiale.
   ===================================================================== */

// Preț de bază €/m² pe zone (folosit doar la generarea datelor; AI-ul îl învață singur)
const ZONES = { Centru: 1350, Buiucani: 1120, Telecentru: 1060, Botanica: 990, Râșcani: 960, Ciocana: 860 };
const ZONE_LIST = Object.keys(ZONES);
const TIPURI = ['Apartament', 'Garsonieră', 'Casă'];
const TIP_F = { Apartament: 1, Garsonieră: 1.1, Casă: 0.8 };

const PHOTOS = {
  house: ['1600596542815-ffad4c1539a9', '1600585154340-be6161a56a0c', '1512917774080-9991f1c4c750', '1564013799919-ab600027ffc6',
    '1568605114967-8130f3a36994', '1570129477492-45c003edd2be', '1580587771525-78b9dba3b914', '1613490493576-7fde63acd811',
    '1494526585095-c41746248156', '1576941089067-2de3c901e126', '1598228723793-52759bba239c', '1600566753190-17f0baa2a6c3',
    '1600047509807-ba8f99d2cdde', '1583608205776-bfd35f0d9f83', '1572120360610-d971b9d7767c', '1605276374104-dee2a0ed3cd6'],
  building: ['1545324418-cc1a3fa10c00', '1574362848149-11496d93a7c7', '1515263487990-61b07816b324', '1460317442991-0ec209397118'],
  interior: ['1502672260266-1c1ef2d93688', '1522708323590-d24dbb6b0267', '1493809842364-78817add7ffb', '1484154218962-a197022b5858',
    '1560448204-e02f11c3d0e2', '1560185007-cde436f6a4d0', '1505691938895-1758d7feb511', '1554995207-c18c203602cb',
    '1586023492125-27b2c045efd7', '1600607687939-ce8a6c25118c', '1600210492486-724fe5c67fb0', '1567767292278-a4f21aa2d36e',
    '1600573472550-8090b5e0745e'],
};
const HERO_PHOTO = '1568605114967-8130f3a36994';
// Pozele (Unsplash) sunt incluse local în img/, ca site-ul să meargă și fără acces la alte domenii
const IMG = (id, w = 900) => `img/${id}${w >= 1800 ? "-xl" : ""}.jpg`;

/* ---------- Generator pseudo-aleator determinist ---------- */
function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
const shuffle = (r, a) => a.map(v => [r(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);

const T_AP = ['Apartament luminos', 'Apartament renovat', 'Apartament în bloc nou', 'Apartament cu vedere panoramică',
  'Apartament în complex rezidențial', 'Apartament cu terasă', 'Apartament mobilat complet', 'Apartament în bloc de cărămidă'];
const T_GA = ['Garsonieră modernă', 'Garsonieră pentru investiție', 'Garsonieră renovată', 'Studio compact și luminos', 'Garsonieră lângă universitate'];
const T_CA = ['Casă cu grădină', 'Vilă modernă', 'Casă pe două niveluri', 'Casă nouă lângă parc', 'Casă cu piscină', 'Casă cu teren generos', 'Casă în stil scandinav'];
const FEATS = ['reparație euro', 'încălzire autonomă', 'parcare subterană', 'balcon închis', 'mobilat și utilat', 'lângă parc',
  'aproape de școală și grădiniță', 'termopane noi', 'lift nou', 'vedere spre oraș', 'tavane înalte', 'acces rapid la transport public', 'zonă liniștită'];
const FEATS_CASA = ['curte amenajată', 'garaj', 'teren de 6 ari', 'terasă acoperită', 'încălzire prin pardoseală', 'livadă', 'gard nou', 'zonă liniștită'];

function makeTitle(r, tip, camere) {
  if (tip === 'Garsonieră') return pick(r, T_GA);
  if (tip === 'Casă') return `${pick(r, T_CA)}, ${camere} camere`;
  return `${pick(r, T_AP)}, ${camere === 1 ? 'o cameră' : camere + ' camere'}`;
}
function makeDescription(r, tip, zona, etaj) {
  const f = shuffle(r, tip === 'Casă' ? FEATS_CASA : FEATS).slice(0, 3);
  const loc = tip === 'Casă' ? `Situată în ${zona}` : `Situat în ${zona}, la etajul ${etaj}`;
  return `${loc}. ${f[0][0].toUpperCase() + f[0].slice(1)}, ${f[1]} și ${f[2]}.`;
}
function makePhotos(r, tip) {
  const inside = shuffle(r, PHOTOS.interior);
  if (tip === 'Casă') return [pick(r, PHOTOS.house), inside[0], inside[1]];
  if (tip === 'Garsonieră') return inside.slice(0, 3);
  return [inside[0], pick(r, PHOTOS.building), inside[1]];
}
function makeListing(r, o = {}) {
  const tip = o.tip || (r() < 0.55 ? 'Apartament' : r() < 0.5 ? 'Garsonieră' : 'Casă');
  const zona = o.zona || pick(r, ZONE_LIST);
  let camere, suprafata;
  if (tip === 'Garsonieră') { camere = 1; suprafata = 22 + Math.round(r() * 14); }
  else if (tip === 'Casă') { camere = 3 + Math.floor(r() * 4); suprafata = 90 + camere * 18 + Math.round(r() * 40); }
  else { camere = 1 + Math.floor(r() * 4); suprafata = 28 + camere * 17 + Math.round(r() * 12); }
  const etaj = tip === 'Casă' ? null : 1 + Math.floor(r() * 12);
  const pret = round500(suprafata * ZONES[zona] * TIP_F[tip] * (0.84 + r() * 0.32));
  return { tip, zona, camere, suprafata, etaj, pret, titlu: makeTitle(r, tip, camere), descriere: makeDescription(r, tip, zona, etaj), photos: makePhotos(r, tip) };
}

/* ---------- Date demo ---------- */
function seedListings() {
  const r = rng(2026), t = Date.now();
  return Array.from({ length: 30 }, (_, i) => {
    // Primele 5 anunțuri sunt ale „proprietarului”; unul e aproape de expirare, altul a expirat deja.
    const age = i === 2 ? 57 : i === 4 ? 66 : r() * 40;
    const created = t - age * DAY;
    const l = makeListing(r);
    return { ...l, id: i + 1, mine: i < 5, createdAt: created, updatedAt: created, status: 'activ', history: [{ t: created, pret: l.pret }] };
  });
}
