// ============================================================
//  Petite Ville - bonheur des habitants, nuisances et vent
//  Chaque logement a son humeur (0 a 100), faite de raisons concretes :
//  taxes, trajet jusqu'au travail, bruit, air, eau, services, emplois,
//  cadre de vie. Comme de vraies familles :
//  - l'humeur suit ces raisons avec retard (on ne demenage pas au premier ennui) ;
//  - chaque famille a sa propre patience face aux taxes ;
//  - les nouveaux venus choisissent les logements ou l'on vit bien, et
//    evitent ceux ou l'on vit mal ;
//  - une famille malheureuse finit par partir, en camion, par le tunnel.
//  Le vent tourne doucement et pousse la pollution de l'air.
// ============================================================
'use strict';
(function (PV) {
const S = () => PV.etat(), M = PV.MAX;

// ---------------------------------------------------------------- vent
// a : direction vers laquelle il souffle (radians, sur la grille), f : force 0..1
// dom : vent dominant ; le vent ne s'en ecarte que de peu, pour qu'on puisse
// placer les usines sous le vent des habitations
PV.vent = function () {
  const s = S();
  if (!s.vent) s.vent = { a: 0.7, f: 0.5, ca: 0.7, cf: 0.5, t: 30 };
  if (s.vent.dom === undefined) s.vent.dom = s.vent.a;
  return s.vent;
};
PV.nomVent = f => (f < 0.3 ? 'faible' : f < 0.65 ? 'modéré' : 'fort');
PV.majVent = function (dt) {
  const v = PV.vent();
  v.t -= dt;
  // de temps en temps le vent varie un peu autour du vent dominant, sans a-coup
  if (v.t <= 0) { v.ca = v.dom + (Math.random() - 0.5) * 0.5; v.cf = 0.35 + Math.random() * 0.45; v.t = 120 + Math.random() * 180; }
  const e = Math.atan2(Math.sin(v.ca - v.a), Math.cos(v.ca - v.a));
  v.a += e * Math.min(1, dt / 25);
  v.f += (v.cf - v.f) * Math.min(1, dt / 20);
  champsT -= dt;                                   // la pollution suit le vent
};

// ---------------------------------------------------------------- nuisances
// ce que rejette chaque batiment : air (fumees, odeurs), bruit, eau
const EMET = {
  centrale_charbon: { air: 3, bruit: 1.4 }, centrale_bois: { air: 1.6, bruit: 0.8 }, incinerateur: { air: 1.8, bruit: 0.8 },
  decharge: { air: 0.9, eau: 1.4, bruit: 0.4 }, mine: { air: 0.6, bruit: 1.2 }, nucleaire: { bruit: 0.7 },
  usine: { air: 1.5, bruit: 1.2 }, entrepot: { air: 0.3, bruit: 1 }, scierie: { air: 0.4, bruit: 1 }, ferme: { air: 0.2, bruit: 0.3 },
  epuration: { air: 0.4 }, eolienne: { bruit: 0.5 }, stade: { bruit: 1.3 }, foire: { bruit: 1.1 }, rejet: { eau: 3 }, bucheron: { bruit: 0.3 }
};
PV.emission = function (id) {
  const d = PV.DEF[id];
  return EMET[id] || (d.cat === 'industrie' ? { air: 0.6, bruit: 0.8 } : d.cat === 'commerce' ? { bruit: 0.2 } : null);
};
PV.RAYON_EPURATION = 10;
PV.rayonEpuration = b => (b.id === 'traitement' ? 14 : PV.RAYON_EPURATION) + 2 * (Math.max(1, b.niv) - 1);
const BRUIT_ROUTE = { goudron: 0.15, paves: 0.1, terre: 0.06 };

// Cartes des nuisances, recalculees au plus une fois par seconde (ou quand la
// ville change). Le panache de fumee s'etire sous le vent : loin et etroit
// quand le vent est fort, rond et pres de la source quand il est faible.
let champs = null, champsT = 0, boise = null, boiseAge = 0;
const NOYAU_RUE = Array.from({ length: 25 }, (_, i) => Math.max(0, 1 - Math.hypot((i % 5) - 2, ((i / 5) | 0) - 2) / 2.5));
function calculer() {
  const s = S(), N = M * M;
  const air = new Float32Array(N), bruit = new Float32Array(N), eau = new Float32Array(N);
  const v = PV.vent(), wx = Math.cos(v.a), wy = Math.sin(v.a), f = v.f;
  const Ld = 2 + 8 * f, Lu = Math.max(0.5, 2.2 - 1.8 * f);
  // (les eaux usees non traitees : l'utilisation de chaque rejet, voir PV.utilisation)
  PV.bilanServices();
  const st = PV.stats();                          // une fois pour toute la ville
  const ajoute = (champ, x, y, val) => { if (x >= 0 && y >= 0 && x < M && y < M && val > 0.004) champ[y * M + x] += val; };
  for (const b of s.bats) {
    if (b.niv < 1 || b.chantier) continue;
    const e = PV.emission(b.id);
    if (!e) continue;
    const u = PV.utilisation(b, st);                  // a l'arret : rien ; a moitie : moitie moins
    if (u <= 0) continue;
    const n = PV.taille(b), cx = b.x + n / 2, cy = b.y + n / 2, k = (1 + 0.3 * (b.niv - 1)) * u;
    if (e.air) {
      const E = e.air * k, R = Math.ceil(4 + 11 * f + n);
      const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(M - 1, cy + R), x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(M - 1, cx + R);
      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5 - cy;
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5 - cx, le = px * wx + py * wy, tr = px * wy - py * wx;
          const sig = 0.6 + n * 0.35 + (le > 0 ? 0.22 * le : 0), s2 = sig * sig;
          if (tr * tr > 12 * s2 || le < -4 * Lu) continue;      // hors du panache : negligeable
          const val = E * Math.exp(-tr * tr / (2 * s2) + (le >= 0 ? -le / Ld : le / Lu));
          if (val > 0.004) air[y * M + x] += val;
        }
      }
    }
    if (e.bruit) {
      const E = e.bruit * k, R = 4 + n * 0.5;
      for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(M - 1, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(M - 1, cx + R); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d < R) bruit[y * M + x] += E * (1 - d / R);
      }
    }
    if (e.eau) {
      const E = e.eau * k, R = b.id === 'rejet' ? 8 : 4;
      for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
        ajoute(eau, x, y, E * Math.max(0, 1 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / R));
      }
    }
  }
  // station d'epuration : elle traite les eaux usees au lieu de les rejeter
  // telles quelles, et assainit aussi l'eau autour d'elle (mer, fleuve), meme
  // celle salie par un rejet ou une decharge voisine
  for (const b of s.bats) {
    if ((b.id !== 'epuration' && b.id !== 'traitement') || b.niv < 1 || b.chantier || (PV.horsService && PV.horsService(b))) continue;
    const n = PV.taille(b), cx = b.x + n / 2, cy = b.y + n / 2, R = PV.rayonEpuration(b), f = (b.id === 'traitement' ? 0.75 : 0.55) + 0.1 * (b.niv - 1);
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(M - 1, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(M - 1, cx + R); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d < R) eau[y * M + x] *= 1 - f * (1 - d / R);
    }
  }
  // la circulation fait du bruit le long des rues (la nationale un peu plus)
  for (const k of s.routes) {
    const rx = k % M, ry = (k / M) | 0;
    const E = PV.routeFixe(rx, ry) ? 0.3 : BRUIT_ROUTE[PV.styleRoute(rx, ry)] || 0.15;
    for (let i = 0; i < 25; i++) ajoute(bruit, rx + (i % 5) - 2, ry + ((i / 5) | 0) - 2, E * NOYAU_RUE[i]);
  }
  // les arbres filtrent l'air et etouffent le bruit (carte des arbres refaite
  // de temps en temps seulement : ils poussent et tombent lentement)
  if (!boise || ++boiseAge > 15) {
    boise = new Uint8Array(N); boiseAge = 0;
    for (let k = 0; k < N; k++) { const x = k % M, y = (k / M) | 0; if (PV.dansCarte(x, y) && !PV.batimentEn(x, y) && PV.arbreEn(x, y)) boise[k] = 1; }
  }
  for (let k = 0; k < N; k++) if (boise[k] && (air[k] || bruit[k])) { air[k] *= 0.75; bruit[k] *= 0.65; }
  // eau du robinet : les pompes puisent dans une mer plus ou moins sale
  let pr = 0, pc = 0;
  for (const b of s.bats) if ((b.id === 'pompe' || b.id === 'station_pompage') && b.niv >= 1) { pr += eau[b.y * M + b.x]; pc++; }
  champs = { air, bruit, eau, robinet: pc ? Math.min(1, pr / pc) : 0 };
  champsT = 4;                                     // recalcul toutes les 4 s de jeu (le vent tourne lentement)
  // les logements se remettent a jour peu a peu (sur 2 s), pas tous dans la meme image
  versionChamps++; debutVersion = performance.now(); statsCycle = null;
}
function lesChamps() {
  if (!champs || champsT <= 0) calculer();
  return champs;
}
PV.champs = lesChamps;
PV.ventTourne = () => { champsT = 0; };          // (tests : comme toutes les 4 s, le vent a tourne)
// valeur d'une nuisance sur une case (0 = rien, 1 = genant, 2+ = insupportable)
PV.nuisance = (type, x, y) => (x < 0 || y < 0 || x >= M || y >= M ? 0 : lesChamps()[type][y * M + x]);
// moyenne d'une nuisance sur l'emprise d'un batiment
function surBatiment(type, b) {
  const n = PV.taille(b), c = lesChamps()[type];
  let t = 0;
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) t += c[(b.y + dy) * M + b.x + dx];
  return t / (n * n);
}
PV.invaliderBonheur = () => { champs = null; cache.clear(); stable.clear(); affectation = null; statsCycle = null; };
const invS = PV.invaliderServices;
PV.invaliderServices = () => { invS(); PV.invaliderBonheur(); };
const regT = PV.reglerTaxe;
PV.reglerTaxe = (c, t) => { regT(c, t); cache.clear(); };
const regTarif = PV.reglerTarif;
PV.reglerTarif = (k, t) => { regTarif(k, t); cache.clear(); };

// ---------------------------------------------------------------- trajets
// distance moyenne jusqu'aux emplois les plus proches (en cases)
function trajet(b) {
  const lieux = [];
  for (const t of S().bats) {
    const d = PV.DEF[t.id];
    if (!d.jobs || t.niv < 1 || t.chantier || t.id === 'mairie') continue;
    const n = PV.taille(t), nb = PV.taille(b);
    lieux.push({ d: Math.abs(t.x + n / 2 - b.x - nb / 2) + Math.abs(t.y + n / 2 - b.y - nb / 2), j: d.jobs * Math.pow(1.8, t.niv - 1) });
  }
  if (!lieux.length) return null;
  lieux.sort((p, q) => p.d - q.d);
  // on cherche du travail pour tout le monde, d'abord pres de chez soi
  const besoin = Math.max(4, PV.capacite(b));
  let pris = 0, somme = 0;
  for (const l of lieux) { const j = Math.min(l.j, besoin - pris); somme += l.d * j; pris += j; if (pris >= besoin) break; }
  return somme / pris;
}

// ---------------------------------------------------------------- transports en commun
// Un logement pres d'un arret de bus (si la ville a un depot), d'une station de
// metro ou d'une gare : on y va en transports, le trajet compte moins.
PV.busEnService = () => S().bats.some(t => t.id === 'depot_bus' && t.niv >= 1 && PV.desservi(t));
// Les transports ont leurs limites : un arret (a pied, dans sa portee) et une
// capacite (habitants transportes, qui grandit avec le niveau). Les logements
// les plus proches d'un arret passent d'abord ; un arret plein n'en prend plus.
// Les bus dependent aussi de la flotte des depots : trop peu de bus, ils
// passent moins souvent (le trajet est plus long).
PV.CAPACITE_TRANSPORT = { arret_bus: 400, tram: 1200, metro: 3000, gare: 4000, depot_taxi: 300 };
let affectation = null;
PV.invaliderTransports = () => { affectation = null; };
PV.busParDepot = 6;
PV.flotteBus = () => S().bats.filter(t => t.id === 'depot_bus' && t.niv >= 1 && PV.desservi(t)).reduce((n, t) => n + PV.busParDepot * t.niv, 0);
function affecter() {
  const bus = PV.busEnService(), arrets = [], logements = S().bats.filter(b => PV.DEF[b.id].pop && b.niv >= 1 && b.id !== 'mairie');
  for (const t of S().bats) {
    const tr = PV.DEF[t.id].transport;
    if (!tr || t.niv < 1 || (tr.bus && !bus) || !PV.desservi(t)) continue;
    arrets.push({ t, tr, r: tr.r + (t.niv - 1), reste: (PV.CAPACITE_TRANSPORT[t.id] || 500) * t.niv });
  }
  // les bus : assez de vehicules pour tous les arrets ?
  const nbArrets = arrets.filter(a => a.tr.bus).length, flotte = PV.flotteBus();
  const frequence = nbArrets ? Math.min(1, flotte / Math.max(1, nbArrets * 0.8)) : 1;
  // chaque logement : les arrets a portee, du meilleur (le plus rapide) au moins bon
  const demandes = [];
  for (const b of logements) {
    const nb = PV.taille(b);
    for (const a of arrets) {
      const na = PV.taille(a.t);
      const dx = Math.max(0, b.x - (a.t.x + na - 1), a.t.x - (b.x + nb - 1)), dy = Math.max(0, b.y - (a.t.y + na - 1), a.t.y - (b.y + nb - 1));
      const d = Math.max(dx, dy);
      if (d <= a.r) demandes.push({ b, a, d });
    }
  }
  demandes.sort((p, q) => p.a.tr.f - q.a.tr.f || p.d - q.d);
  const out = new Map();
  for (const { b, a } of demandes) {
    if (out.has(b)) continue;
    const besoin = Math.max(4, PV.capacite(b));
    if (a.reste < besoin * 0.5) continue;                 // arret plein
    a.reste -= besoin;
    const f = a.tr.bus ? a.tr.f + (1 - frequence) * 0.35 : a.tr.f;
    out.set(b, { f, id: a.t.id, frequence: a.tr.bus ? frequence : 1 });
  }
  affectation = { out, at: performance.now() };
  return affectation;
}
PV.transportPour = function (b) {
  if (!affectation || performance.now() - affectation.at > 3000) affecter();
  return affectation.out.get(b) || null;
};
// charge de chaque arret (pour la fiche) : habitants transportes / capacite
PV.chargeTransport = function (t) {
  if (!affectation || performance.now() - affectation.at > 3000) affecter();
  let n = 0;
  for (const [b, v] of affectation.out) if (v.id === t.id) {
    const nb = PV.taille(b), na = PV.taille(t);
    const d = Math.max(Math.max(0, b.x - (t.x + na - 1), t.x - (b.x + nb - 1)), Math.max(0, b.y - (t.y + na - 1), t.y - (b.y + nb - 1)));
    if (d <= PV.DEF[t.id].transport.r + t.niv - 1) n += Math.max(4, PV.capacite(b));
  }
  return { n, cap: (PV.CAPACITE_TRANSPORT[t.id] || 500) * t.niv };
};

// ---------------------------------------------------------------- humeur
// chaque famille a sa limite pour les taxes (entre 13 et 22 %), fixe pour un logement
const patience = b => 13 + (((b.x * 73856093) ^ (b.y * 19349663)) >>> 0) % 1000 / 1000 * 9;
PV.patienceTaxes = patience;
PV.BONHEUR = { base: 62, depart: 30, refus: 20 };
const cache = new Map();
let versionChamps = 0, debutVersion = 0, statsCycle = null;
// ce qui ne depend pas du vent (trajet, services a proximite) : garde tant que la
// ville ne change pas, sinon tout etait recalcule toutes les 4 s (a-coup)
const stable = new Map();
function partStable(b) {
  let p = stable.get(b);
  if (!p) { p = { cadre: cadreDeVie(b), tr: trajet(b) }; stable.set(b, p); }
  return p;
}
// Parcs, ecoles, sante... : pas de limite de cases. On va au plus proche de
// chaque sorte ; tout pres, c'est tout l'effet, puis il baisse avec le trajet
// (au double de sa distance « de quartier », il en reste un tiers).
function cadreDeVie(b) {
  const meilleur = new Map();
  for (const src of S().bats) {
    const a = PV.DEF[src.id].aura;
    if (!a || a.pct <= 0 || src.niv < 1 || src === b || a.cats.indexOf(PV.DEF[b.id].cat) < 0) continue;
    const na = PV.taille(src), nb = PV.taille(b);
    const dx = Math.max(0, b.x - (src.x + na - 1), src.x - (b.x + nb - 1)), dy = Math.max(0, b.y - (src.y + na - 1), src.y - (b.y + nb - 1));
    const d = Math.max(dx, dy), f = d <= a.r ? 1 : 1 / (1 + 2 * Math.pow((d - a.r) / a.r, 2));
    const v = a.pct * PV.EQ.multAura(src.niv) * f;
    if (v > (meilleur.get(src.id) || 0)) meilleur.set(src.id, v);
  }
  let p = 0;
  for (const v of meilleur.values()) p += v;
  return p;
}
// les raisons d'etre heureux ou non, en points (base 55, total entre 0 et 100)
PV.bonheur = function (b) {
  lesChamps();
  const e = cache.get(b);
  if (e && (e.v === versionChamps || performance.now() - debutVersion < ((b.x * 7 + b.y * 13) % 20) * 100)) return e.res;
  const bl = PV.bilanServices(), r = bl.r, st = statsCycle || (statsCycle = PV.stats()), raisons = [];
  const ajouter = (id, ico, nom, pts) => { pts = Math.round(pts); if (pts) raisons.push({ id, ico, nom, pts }); };
  // services de la ville
  ajouter('services', '⚡', 'Électricité, eau, égouts, déchets', -22 * (1 - Math.min(r.elec, r.eau)) - 8 * (1 - Math.min(r.egouts, r.dechets)));
  // travail
  if (st.pop > 0) {
    // (les tout premiers habitants patientent : la ville demarre)
    const chomage = Math.max(0, st.pop - st.jobs - 15 * PV.ECHELLE) / st.pop;
    if (chomage > 0) ajouter('emplois', '💼', 'Pas assez de travail en ville', -18 * chomage);
    else if (st.jobs >= st.pop) ajouter('emplois', '💼', 'Du travail pour tous', 3);
  }
  // cadre de vie : parcs, ecoles, sante...
  ajouter('cadre', '🌳', 'Parcs, écoles, santé à côté', Math.min(25, partStable(b).cadre * 0.5));
  // taxes : un peu d'agacement pour tout le monde au-dessus de 12 %, et bien
  // plus quand on depasse sa propre limite
  const t = PV.taxe('habitat'), lim = patience(b);
  ajouter('taxes', '🏠', t < 0 ? 'Aides au logement (' + t + ' %)' : t < 12 ? 'Taxes basses' : 'Taxes d\'habitation (' + t + ' %, sa limite : ' + Math.round(lim) + ' %)',
    t < 12 ? (12 - t) * 0.6 + Math.max(0, -t) * 0.9 : -(t - 12) * 0.8 - Math.max(0, t - lim) * 2.5);
  // factures d'eau et d'electricite : cheres, ca agace ; gratuites, ca fait plaisir
  // (chaque facture compte selon son poids : l'eau et le courant plus que les poubelles)
  let ptsF = 0;
  const cheres = [];
  for (const f of PV.FACTURES) {
    const tf = PV.tarif(f.id);
    ptsF += f.poids * (tf > 100 ? -(tf - 100) * 0.15 : (100 - tf) * 0.05);
    if (tf > 100) cheres.push(f.ico + ' ' + tf + ' %');
  }
  if (Math.round(ptsF)) ajouter('factures', '🧾', ptsF < 0 ? 'Factures chères (' + cheres.join(', ') + ')' : 'Factures bon marché', ptsF);
  // trajet jusqu'au travail
  let tr = partStable(b).tr;
  const tc = tr !== null && PV.transportPour(b);
  // Le trajet compte en minutes : 2 min par case en voiture, bien plus dans
  // les bouchons ; le metro, le tram et le train y echappent, le bus un peu.
  // Jusqu'a 20 min, on est content ; au-dela de 30 min, ca pese.
  const bouche = PV.fluiditeVille ? Math.max(0, Math.min(1, (0.8 - PV.fluiditeVille()) / 0.4)) : 0;
  if (tr !== null) {
    const enBus = tc && (tc.id === 'arret_bus' || tc.id === 'depot_taxi');
    const min = tc ? 4 + tr * 2 * tc.f * (enBus ? 1 + bouche : 1) : tr * 2 * (1 + 1.5 * bouche);
    const nom = tc ? { arret_bus: 'en bus', metro: 'en métro', tram: 'en tram', gare: 'en train', depot_taxi: 'en taxi' }[tc.id] || 'en transports' : bouche > 0.2 ? 'en voiture, dans les bouchons' : 'en voiture';
    ajouter('trajet', tc ? (enBus ? '🚌' : '🚇') : '🚗', 'Trajet ' + nom + ' : ' + Math.round(min) + ' min', min <= 20 ? (tc ? 4 : 2) : min <= 30 ? 0 : -Math.min(22, (min - 30) * 0.6));
  }
  // embouteillages devant chez soi
  if (PV.bouchonPres) { const bo = PV.bouchonPres(b); if (bo > 0.5) ajouter('trafic', '🚗', 'Embouteillages dans la rue (fluidité ' + Math.round((1 - bo) * 100) + ' %)', -Math.min(12, (bo - 0.5) * 30)); }
  // nuisances
  const br = surBatiment('bruit', b), ai = surBatiment('air', b), ea = surBatiment('eau', b), ro = lesChamps().robinet;
  ajouter('bruit', '🔊', 'Bruit (rues, usines, stade...)', -Math.min(18, Math.max(0, br - 0.6) * 8));
  ajouter('air', '🌫️', 'Air pollué (fumées poussées par le vent)', -Math.min(25, ai * 10));
  ajouter('eau', '🚱', ro > 0.05 ? 'Eau du robinet polluée' : 'Eau polluée à côté', -Math.min(30, ea * 10 + ro * 25));
  // un defunt attend le corbillard depuis trop longtemps (funeraire.js)
  const att = PV.attenteDefunt ? PV.attenteDefunt(b) : 0;
  if (att > PV.ATTENTE_DEFUNT) ajouter('defunts', '🪦', 'Un défunt attend le corbillard', -Math.min(35, 12 + (att - PV.ATTENTE_DEFUNT) * 12));
  raisons.sort((p, q) => p.pts - q.pts);
  const total = Math.max(0, Math.min(100, PV.BONHEUR.base + raisons.reduce((a, x) => a + x.pts, 0)));
  const res = { total, raisons, bruit: br, air: ai, eau: ea, trajet: tr };
  cache.set(b, { res, v: versionChamps });
  return res;
};
// humeur actuelle (elle suit le bonheur avec retard)
PV.humeur = b => (b.humeur !== undefined ? b.humeur : PV.bonheur(b).total);
// moyenne de la ville, ponderee par les habitants (60 si personne)
PV.bonheurVille = function () {
  let t = 0, n = 0;
  for (const b of S().bats) {
    if (!PV.DEF[b.id].pop || b.niv < 1 || b.id === 'mairie') continue;
    const w = (b.hab || 0) + 0.5;
    t += PV.humeur(b) * w; n += w;
  }
  return n ? t / n : 60;
};
// moyenne de chaque raison, ponderee par les habitants
PV.raisonsVille = function () {
  const somme = new Map();
  let n = 0;
  for (const b of S().bats) {
    if (!PV.DEF[b.id].pop || b.niv < 1 || b.id === 'mairie' || !(b.hab >= 1)) continue;
    n += b.hab;
    for (const r of PV.bonheur(b).raisons) {
      const e = somme.get(r.id) || { id: r.id, ico: r.ico, nom: r.nom.replace(/ \(.*\)$/, ''), pts: 0 };
      e.pts += r.pts * b.hab; somme.set(r.id, e);
    }
  }
  return [...somme.values()].map(e => Object.assign(e, { pts: Math.round(e.pts / n) })).filter(e => e.pts).sort((p, q) => p.pts - q.pts);
};
// les nouveaux venus ne s'installent pas la ou l'on vit mal
PV.tropMalheureux = b => !PV.villeProtegee() && PV.humeur(b) < PV.BONHEUR.refus;
// et preferent les logements ou l'on vit bien
PV.choisirLogement = function (liste) {
  let tot = 0;
  const poids = liste.map(b => { const h = Math.max(1, PV.humeur(b)); tot += h * h; return h * h; });
  let r = Math.random() * tot;
  for (let i = 0; i < liste.length; i++) { r -= poids[i]; if (r <= 0) return liste[i]; }
  return liste[liste.length - 1];
};

// ---------------------------------------------------------------- une seconde de vie
let horloge = 0, partis = [];
PV.departsParMin = () => partis.reduce((a, p) => a + p.n, 0);
PV.majBonheur = function (dt) {
  horloge += dt;
  partis = partis.filter(p => horloge - p.t < 60);
  const rigueur = PV.rigueur();
  for (const b of S().bats) {
    if (!PV.DEF[b.id].pop || b.niv < 1 || b.chantier || b.id === 'mairie') continue;
    const cible = PV.bonheur(b).total;
    if (b.humeur === undefined) b.humeur = cible;
    b.humeur += (cible - b.humeur) * Math.min(1, dt / 30);    // on s'agace (ou se calme) en une demi-minute environ
    // trop malheureux : une famille fait ses cartons de temps en temps
    const seuil = PV.BONHEUR.depart;
    if (rigueur > 0 && b.humeur < seuil && (b.hab || 0) >= 1 && Math.random() < rigueur * (seuil - b.humeur) / seuil * 0.06 * dt) {
      const n = Math.min(Math.floor(b.hab), (2 + Math.floor(Math.random() * 3)) * PV.ECHELLE);
      b.hab -= n;
      partis.push({ t: horloge, n });
      if (PV.demenager) PV.demenager(b, n);
    }
  }
};
})(window.PV = window.PV || {});
