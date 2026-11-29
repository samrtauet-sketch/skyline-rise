// ============================================================
//  Petite Ville - le littoral : ocean, port abandonne a renover,
//  iles a explorer avec un batiment special et un petit jeu chacune
// ============================================================
'use strict';
(function (PV) {
const S = () => PV.etat();
const $ = s => document.querySelector(s);

// ---------------------------------------------------------------- etat
function port() {
  const s = S();
  if (!s.port) s.port = { etape: 0 };
  return s.port;
}
function ile(id) {
  const s = S();
  if (!s.iles) s.iles = {};
  if (!s.iles[id]) s.iles[id] = { decouverte: false, exploFin: 0, construit: false, jeu: 0 };
  return s.iles[id];
}
PV.etapePort = () => port().etape;
PV.portRenove = () => port().etape >= PV.ETAPES_PORT.length;
PV.etatIle = ile;
PV.ileDef = id => PV.ILES.find(i => i.id === id);

// ---------------------------------------------------------------- effets des batiments speciaux
PV.multIles = () => (ile('mouettes').construit ? 1.1 : 1);
// hotel de l'ile aux Palmiers, mine de cristal : de l'argent en continu
PV.revenuIles = () => ((ile('palmiers').construit ? 90 : 0) + (ile('cristal').construit ? 700 : 0)) * PV.EQ.multPalier(PV.palier()) * PV.multHeritage() +
  PV.recettesNavettes();

// ---------------------------------------------------------------- navettes
// bateaux entre le port et les iles a batir : ils rapportent un ticket par
// passager (plus il y a de batiments sur l'ile, plus il y a de monde) et coutent
// un entretien. Une ile sans navette ne fonctionne pas.
function navettes() { const s = S(); if (!s.navettes) s.navettes = {}; return s.navettes; }
PV.navettes = id => navettes()[id] || 0;
PV.prixNavette = id => Math.round(PV.NAVETTES.prix * Math.pow(PV.NAVETTES.croissance, PV.navettes(id)));
const batimentsIle = id => S().bats.filter(b => b.niv >= 1 && PV.ileEn(b.x, b.y) && PV.ileEn(b.x, b.y).id === id);
PV.batimentsIle = batimentsIle;
PV.recetteNavettesIle = id => {
  const n = PV.navettes(id);
  return n ? n * (PV.NAVETTES.base + PV.NAVETTES.parBatiment * Math.min(12, batimentsIle(id).length)) * PV.EQ.multPalier(PV.palier()) : 0;
};
PV.recettesNavettes = () => PV.ILES.reduce((t, d) => t + (d.terrain ? PV.recetteNavettesIle(d.id) : 0), 0);
PV.entretienNavettes = () => PV.ILES.reduce((t, d) => t + PV.navettes(d.id), 0) * PV.NAVETTES.entretien * PV.EQ.multPalier(PV.palier());
PV.acheterNavette = function (id) {
  const d = PV.ileDef(id);
  if (!d || !d.terrain || !ile(id).decouverte) return { ok: false, raison: 'Découvre d\'abord l\'île' };
  if (PV.navettes(id) >= PV.NAVETTES.max) return { ok: false, raison: 'Déjà ' + PV.NAVETTES.max + ' navettes pour cette île' };
  const prix = PV.prixNavette(id);
  if (S().argent < prix) return { ok: false, raison: 'Pas assez d\'argent' };
  S().argent -= prix;
  navettes()[id] = PV.navettes(id) + 1;
  return { ok: true, prix };
};
PV.vendreNavette = function (id) {
  if (!PV.navettes(id)) return { ok: false, raison: 'Pas de navette' };
  navettes()[id]--;
  const rendu = Math.round(PV.prixNavette(id) * 0.4);
  S().argent += rendu;
  return { ok: true, rendu };
};
// positions des navettes en mer : aller-retour port <-> ile, avec escale
// Le port est organise : chaque bateau a son poste. Les navettes accostent a
// l'ouest du ponton (un poste par ile, les passagers font la queue sur le
// ponton), le bateau d'exploration a l'est, puis les cargos, puis le paquebot.
const ILES_NAVETTE = PV.ILES.filter(d => d.terrain);
PV.POSTES_NAVETTE = ILES_NAVETTE.map((d, i) => ({ x: 27.05, z: 59.2 + i * 1.15 }));
PV.POSTES_CARGO = [{ x: 32.5, z: 61.4 }, { x: 33.55, z: 61.4 }, { x: 34.6, z: 61.4 }];
PV.POSTE_PAQUEBOT = { x: 38.2, z: 60.4 };
// route des cargos : du large jusqu'a leur poste, en contournant les iles
const LARGE_CARGO = { x: 41, z: 93.5 }, routesCargo = {};
PV.surRouteCargo = function (k, u) {
  const poste = PV.POSTES_CARGO[k];
  const ch = routesCargo[k] || (routesCargo[k] = (chercher(LARGE_CARGO, { x: poste.x, z: poste.z + 2.2 }) || [LARGE_CARGO, { x: poste.x, z: poste.z + 2.2 }]).concat([poste]));
  return surChemin(ch, u);
};
const routesNavette = {};
function routeNavette(d, i) {
  return routesNavette[d.id] || (routesNavette[d.id] = chercher(PV.POSTES_NAVETTE[i], accostage(d)) || [PV.POSTES_NAVETTE[i], accostage(d)]);
}
// cycle d'une navette (0 a 1) : 0-0.42 aller, 0.42-0.5 escale, 0.5-0.92 retour, 0.92-1 a quai
const DUREE_NAVETTE = d => 22 + Math.hypot(d.x - QUAI.x, d.y - QUAI.z) * 0.7;
const cycleNavette = (d, i, n, t) => ((t / DUREE_NAVETTE(d) + i / n + d.x * 0.013) % 1 + 1) % 1;
PV.positionsNavettes = function (t) {
  const out = [];
  ILES_NAVETTE.forEach((d, k) => {
    const n = PV.navettes(d.id);
    if (!n) return;
    const ch = routeNavette(d, k);
    for (let i = 0; i < n; i++) {
      const c = cycleNavette(d, i, n, t);
      let p, sens = 1;
      if (c < 0.42) p = c / 0.42; else if (c < 0.5) p = 1; else if (c < 0.92) { p = 1 - (c - 0.5) / 0.42; sens = -1; } else { p = 0; sens = -1; }
      p = p * p * (3 - 2 * p);
      const r = surChemin(ch, p);
      // en mer, on tient sa droite : les navettes se croisent sans se toucher ; a quai, pile au poste
      const cote = 0.32 * Math.min(1, p * 6, (1 - p) * 6), a = r.angle + (sens < 0 ? Math.PI : 0);
      out.push({ x: r.x - Math.sin(r.angle) * cote * sens, z: r.z + Math.cos(r.angle) * cote * sens, angle: c >= 0.92 || p === 0 ? Math.PI / 2 : a, ile: d.id, aQuai: p === 0 });
    }
  });
  return out;
};
// passagers qui attendent leur navette sur le ponton : la file grossit pendant
// que la navette revient, puis tout le monde monte a bord
PV.filesPort = function (t) {
  const out = [];
  ILES_NAVETTE.forEach((d, k) => {
    const n = PV.navettes(d.id);
    if (!n) return;
    let f = 0.15;
    for (let i = 0; i < n; i++) {
      const c = cycleNavette(d, i, n, t);
      if (c >= 0.5 && c < 0.92) f = Math.max(f, 0.15 + (c - 0.5) / 0.42 * 0.85);
      else if (c >= 0.92) f = Math.max(f, 1 - (c - 0.92) / 0.08);
    }
    const nb = Math.round(f * 7), pt = PV.POSTES_NAVETTE[k];
    for (let j = 0; j < nb; j++) out.push({ x: 28.22 + (j % 2) * 0.1, y: 0.1, z: pt.z - 0.38 + j * 0.12, id: k * 10 + j });
  });
  // touristes du paquebot : ils descendent par la passerelle puis remontent
  const q = PV.etatPaquebot();
  if (q && q.phase === 'escale') {
    const P = PV.POSTE_PAQUEBOT, desc = q.p < 0.45, mont = q.p > 0.62;
    if (desc || mont) for (let j = 0; j < 9; j++) {
      const u = ((t * 0.35 + j / 9) % 1), v = desc ? u : 1 - u;     // 0 = a bord, 1 = sur la plage
      out.push({ x: P.x - 0.9 + (j % 3) * 0.06 - 0.06, y: 0.26 * (1 - v), z: P.z - 0.45 - v * (P.z - 0.45 - 57.7), id: 90 + j });
    }
  }
  return out;
};
PV.multXp = () => (ile('volcan').construit ? 1.25 : 1);

// ---------------------------------------------------------------- paquebots
// Une fois le port renove, un paquebot fait escale de temps en temps : ses
// touristes debarquent (plus de touristes en ville pendant l'escale, et ils
// depensent), et il emporte des marchandises vers l'etranger, au prix fort.
PV.PAQUEBOT = { approche: 45, escale: 110, depart: 50, attente: [360, 600], tourisme: 0.35 };
function paquebot() { const p = port(); if (!p.paquebot) p.paquebot = { prochain: Date.now() + 90e3, arrivee: 0 }; return p.paquebot; }
PV.etatPaquebot = function () {
  if (!S() || !PV.portRenove()) return null;
  const q = paquebot(), P = PV.PAQUEBOT;
  if (!q.arrivee) return null;
  const t = (Date.now() - q.arrivee) / 1000;
  if (t < P.approche) return { phase: 'approche', p: t / P.approche };
  if (t < P.approche + P.escale) return { phase: 'escale', p: (t - P.approche) / P.escale };
  if (t < P.approche + P.escale + P.depart) return { phase: 'depart', p: (t - P.approche - P.escale) / P.depart };
  return null;
};
PV.tourismePaquebot = () => { const q = PV.etatPaquebot(); return q && q.phase === 'escale' ? PV.PAQUEBOT.tourisme : 0; };
PV.prochainPaquebot = () => (PV.portRenove() && !paquebot().arrivee ? Math.max(0, (paquebot().prochain - Date.now()) / 1000) : 0);
function majPaquebot() {
  if (!PV.portRenove()) return;
  const q = paquebot(), now = Date.now(), P = PV.PAQUEBOT;
  if (!q.arrivee) {
    if (now >= q.prochain) { q.arrivee = now; q.paye = false; PV.notifier('paquebot', { arrive: true }); }
    return;
  }
  const t = (now - q.arrivee) / 1000;
  // fin de l'escale : ce qu'ont depense les touristes, et les marchandises emportees
  if (!q.paye && t >= P.approche + P.escale) {
    q.paye = true;
    const touristes = Math.round(PV.revenuCadeau() * 60 * 3 * PV.tourisme());
    let ventes = 0;
    if (PV.venteAuto && PV.venteAuto()) for (const id of ['bois', 'charbon', 'fer', 'or']) {
      const r = PV.RESSOURCES_COMMERCE[id], n = Math.floor(Math.max(0, r.stock() - PV.reserveCommerce(id)) * 0.3);
      if (n < 1) continue;
      r.ajouter(-n); ventes += Math.round(n * r.prix() * 1.8);
    }
    PV.gagner(touristes + ventes, false);
    PV.notifier('paquebot', { touristes, ventes });
  }
  if (t >= P.approche + P.escale + P.depart) { q.arrivee = 0; q.prochain = now + (P.attente[0] + Math.random() * (P.attente[1] - P.attente[0])) * 1000; }
}

// ---------------------------------------------------------------- port
PV.renoverPort = function () {
  const e = PV.ETAPES_PORT[port().etape];
  if (!e) return { ok: false, raison: 'Le port est déjà rénové' };
  if (S().niveau < e.niveau) return { ok: false, raison: 'Niveau ' + e.niveau + ' requis' };
  if (S().argent < e.argent) return { ok: false, raison: 'Pas assez d\'argent' };
  S().argent -= e.argent;
  port().etape++;
  PV.gagnerXp(PV.xpRequise() * 0.3);
  return { ok: true, etape: e };
};

// ---------------------------------------------------------------- exploration
// on explore dans l'ordre, une ile a la fois, une fois le bateau a flot
PV.ileExplorable = function (id) {
  const i = PV.ILES.findIndex(x => x.id === id);
  if (!PV.portRenove() || ile(id).decouverte || ile(id).exploFin) return false;
  if (PV.ILES.some(x => ile(x.id).exploFin && !ile(x.id).decouverte)) return false;   // bateau deja parti
  return i === 0 || PV.ILES[i].libreAcces || ile(PV.ILES[i - 1].id).decouverte;
};
// ---------------------------------------------------------------- bateau
// Niveaux du bateau : chaque niveau raccourcit les traversees de 28 %.
// On peut l'ameliorer meme en mer : la traversee en cours accelere aussitot.
const BATEAU_MAX = 6;
function bateau() {
  const s = S();
  if (!s.bateau) s.bateau = { niv: 1 };
  return s.bateau;
}
PV.nivBateau = () => bateau().niv;
PV.BATEAU_MAX = BATEAU_MAX;
PV.vitesseBateau = niv => 1 / Math.pow(0.72, (niv || bateau().niv) - 1);     // x1, x1,39, x1,93...
PV.prixBateau = () => Math.round(6000 * Math.pow(3.2, bateau().niv - 1));
PV.ameliorerBateau = function () {
  const b = bateau();
  if (b.niv >= BATEAU_MAX) return { ok: false, raison: 'Le bateau est au niveau maximum' };
  if (!PV.portRenove()) return { ok: false, raison: 'Rénove d\'abord le port' };
  const prix = PV.prixBateau();
  if (S().argent < prix) return { ok: false, raison: 'Pas assez d\'argent' };
  S().argent -= prix;
  const ancien = PV.vitesseBateau();
  b.niv++;
  // traversee en cours : on garde l'avancement, le reste va plus vite
  const d = PV.bateauEnMer();
  if (d) {
    const e = ile(d.id), now = Date.now();
    const p = Math.min(1, (now - e.exploDebut) / (e.exploFin - e.exploDebut));
    const total = (e.exploFin - e.exploDebut) * ancien / PV.vitesseBateau();
    e.exploDebut = now - p * total;
    e.exploFin = e.exploDebut + total;
  } else if (b.trajet) {
    const t = b.trajet, now = Date.now();
    const p = Math.min(1, (now - t.debut) / (t.fin - t.debut));
    const total = (t.fin - t.debut) * ancien / PV.vitesseBateau();
    t.debut = now - p * total;
    t.fin = t.debut + total;
  }
  PV.gagnerXp(PV.xpRequise() * 0.1);
  return { ok: true, niv: b.niv };
};

// ---------------------------------------------------------------- navigation
// Le bateau suit un vrai itineraire sur l'eau : il contourne le ponton, la
// cote et les iles (recherche A* sur une grille, puis lissage en lignes droites).
const QUAI = { x: 30.9, z: 60.6 };
const PAS = 0.5, NX0 = -14, NX1 = PV.MAX + 14, NZ0 = PV.MER, NZ1 = 94;
function navigable(x, z) {
  if (z < PV.MER + 0.6 || x < NX0 || x > NX1 || z > NZ1) return false;
  if (x > 27.4 && x < 30.6 && z < 63.4) return false;                 // ponton
  for (const d of PV.ILES) if (Math.hypot(x - d.x, z - d.y) < d.r * 1.25 + 0.45) return false;
  return true;
}
function ligneLibre(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
  for (let i = 1; i < n; i++) if (!navigable(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
  return true;
}
// point d'accostage : au bord de l'ile, du cote du port
function accostage(d) {
  const dx = QUAI.x - d.x, dz = QUAI.z - d.y, l = Math.hypot(dx, dz);
  const r = d.r * 1.25 + 0.7;
  for (let a = 0; a < Math.PI; a += 0.15) for (const s of [1, -1]) {
    const ang = Math.atan2(dz, dx) + a * s;
    const p = { x: d.x + Math.cos(ang) * r, z: d.y + Math.sin(ang) * r };
    if (navigable(p.x, p.z)) return p;
  }
  return { x: d.x + dx / l * r, z: d.y + dz / l * r };
}
// Recherche A* sur une grille de l'eau (tas binaire), puis lissage : on ne
// garde que les virages necessaires. null si l'arrivee est inaccessible.
const W = Math.round((NX1 - NX0) / PAS), H = Math.round((NZ1 - NZ0) / PAS);
function chercher(depart, fin) {
  const cle = (i, j) => j * W + i;
  const versCase = p => [Math.max(0, Math.min(W - 1, Math.round((p.x - NX0) / PAS))), Math.max(0, Math.min(H - 1, Math.round((p.z - NZ0) / PAS)))];
  const versPoint = (i, j) => ({ x: NX0 + i * PAS, z: NZ0 + j * PAS });
  if (ligneLibre(depart, fin)) return [depart, fin];
  const dep = versCase(depart), arr = versCase(fin), cArr = cle(arr[0], arr[1]);
  const g = new Float32Array(W * H).fill(Infinity), prec = new Int32Array(W * H).fill(-1), ferme = new Uint8Array(W * H);
  const tas = [];
  const pousser = (f, c) => {
    tas.push([f, c]);
    for (let i = tas.length - 1; i > 0;) { const p = (i - 1) >> 1; if (tas[p][0] <= tas[i][0]) break; [tas[p], tas[i]] = [tas[i], tas[p]]; i = p; }
  };
  const tirer = () => {
    const haut = tas[0], der = tas.pop();
    if (tas.length) {
      tas[0] = der;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < tas.length && tas[l][0] < tas[m][0]) m = l;
        if (r < tas.length && tas[r][0] < tas[m][0]) m = r;
        if (m === i) break;
        [tas[m], tas[i]] = [tas[i], tas[m]]; i = m;
      }
    }
    return haut;
  };
  g[cle(dep[0], dep[1])] = 0;
  pousser(0, cle(dep[0], dep[1]));
  const h = (i, j) => Math.hypot(i - arr[0], j - arr[1]);
  while (tas.length) {
    const c = tirer()[1];
    if (ferme[c]) continue;
    ferme[c] = 1;
    if (c === cArr) break;
    const i = c % W, j = (c / W) | 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nc = cle(ni, nj), pt = versPoint(ni, nj);
      if (nc !== cArr && !navigable(pt.x, pt.z)) continue;
      const cout = g[c] + Math.hypot(di, dj);
      if (cout < g[nc]) { g[nc] = cout; prec[nc] = c; pousser(cout + h(ni, nj), nc); }
    }
  }
  if (g[cArr] === Infinity) return null;
  const brut = [];
  for (let c = cArr; c !== -1; c = prec[c]) brut.push(versPoint(c % W, (c / W) | 0));
  brut.reverse();
  brut[0] = depart; brut[brut.length - 1] = fin;
  if (brut.length < 2) return [depart, fin];
  const lisse = [brut[0]];
  let k = 0;
  while (k < brut.length - 1) {
    let j = brut.length - 1;
    while (j > k + 1 && !ligneLibre(brut[k], brut[j])) j--;
    lisse.push(brut[j]);
    k = j;
  }
  return lisse;
}
// itineraire d'une expedition : depuis la ou etait le bateau au depart
const itineraires = {};
function itineraire(d) {
  const e = ile(d.id), dep = e.depart || QUAI;
  const k = d.id + '|' + dep.x.toFixed(2) + ',' + dep.z.toFixed(2);
  return itineraires[k] || (itineraires[k] = chercher(dep, accostage(d)) || [dep, accostage(d)]);
}
PV.itineraire = itineraire;
// position du bateau : a quai, ou le long de son itineraire selon l'avancement.
// Il regarde toujours vers ou il va, et tourne progressivement a l'approche
// d'un virage (contournement d'un obstacle) au lieu de pivoter d'un coup.
const VIRAGE = 0.8;                        // distance sur laquelle il tourne
const cap = (a, b) => Math.atan2(b.z - a.z, b.x - a.x);
function melange(a1, a2, t) {
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a1 + d * t;
}
const longueur = ch => { let t = 0; for (let i = 1; i < ch.length; i++) t += Math.hypot(ch[i].x - ch[i - 1].x, ch[i].z - ch[i - 1].z); return t; };
// point du chemin a la fraction p (0 = depart, 1 = arrivee), avec le cap
function surChemin(chemin, p) {
  let reste = p * longueur(chemin);
  for (let i = 1; i < chemin.length; i++) {
    const a = chemin[i - 1], b = chemin[i], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (reste <= l || i === chemin.length - 1) {
      const t = l ? Math.min(1, reste / l) : 1, fait = t * l, r = Math.min(VIRAGE, l / 2);
      let angle = cap(a, b);
      // fin du segment : commence a tourner vers le suivant
      if (i < chemin.length - 1 && l - fait < r) angle = melange(angle, cap(b, chemin[i + 1]), 0.5 * (1 - (l - fait) / r));
      // debut du segment : finit le virage commence avant
      else if (i > 1 && fait < r) angle = melange(angle, cap(chemin[i - 2], a), 0.5 * (1 - fait / r));
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, angle };
    }
    reste -= l;
  }
  return { x: chemin[0].x, z: chemin[0].z, angle: 0 };
}
const fraction = (debut, fin) => Math.min(1, Math.max(0, (Date.now() - debut) / Math.max(1, fin - debut)));
const aQuai = p => Math.hypot(p.x - QUAI.x, p.z - QUAI.z) < 0.3;
PV.positionBateau = function () {
  const d = PV.bateauEnMer();
  if (d) {
    const e = ile(d.id);
    return Object.assign(surChemin(itineraire(d), fraction(e.exploDebut, e.exploFin)), { enMer: true, expedition: true });
  }
  const b = bateau();
  if (b.trajet) {
    const r = surChemin(b.trajet.chemin, fraction(b.trajet.debut, b.trajet.fin));
    return Object.assign(r, { enMer: true, navigue: true, but: b.trajet.chemin[b.trajet.chemin.length - 1] });
  }
  if (b.pos && !aQuai(b.pos)) return { x: b.pos.x, z: b.pos.z, angle: b.angle || 0, enMer: true };
  // a quai, la proue tournee vers le large (vers sa premiere destination)
  const c = chercher(QUAI, accostage(PV.ILES.find(x => !ile(x.id).decouverte) || PV.ILES[0])) || [QUAI, { x: QUAI.x - 1, z: QUAI.z + 1 }];
  return { x: QUAI.x, z: QUAI.z, angle: cap(c[0], c[1]), enMer: false };
};
PV.bateauAQuai = () => !PV.positionBateau().enMer;

// ---------------------------------------------------------------- pilotage
// Le joueur envoie le bateau ou il veut sur la mer : il y va en contournant
// les obstacles, a une vitesse qui suit le niveau du bateau.
const VITESSE_LIBRE = 1.4;                 // cases par seconde au niveau 1
PV.naviguerVers = function (x, z) {
  if (!PV.portRenove()) return { ok: false, raison: 'Rénove d\'abord le port' };
  if (PV.bateauEnMer()) return { ok: false, raison: 'Le bateau est en expédition' };
  let but = { x, z };
  // pres du port : il rentre a quai
  const P = PV.PORT;
  if (Math.hypot(x - QUAI.x, z - QUAI.z) < 1.6 || (x >= P.x0 && x < P.x1 && z >= P.y0 && z < P.y1)) but = { x: QUAI.x, z: QUAI.z };
  else if (!navigable(x, z)) return { ok: false, raison: 'Le bateau ne va que sur la mer' };
  const ici = PV.positionBateau();
  if (Math.hypot(but.x - ici.x, but.z - ici.z) < 0.2) return { ok: false, raison: 'Le bateau y est déjà' };
  const chemin = chercher({ x: ici.x, z: ici.z }, but);
  if (!chemin) return { ok: false, raison: 'Le bateau ne peut pas aller là' };
  const now = Date.now(), duree = longueur(chemin) / (VITESSE_LIBRE * PV.vitesseBateau()) * 1000;
  bateau().trajet = { chemin, debut: now, fin: now + duree };
  return { ok: true, duree: duree / 1000, quai: but.x === QUAI.x && but.z === QUAI.z };
};
PV.rentrerAuPort = () => PV.naviguerVers(QUAI.x, QUAI.z);
// fin d'un trajet libre : le bateau reste la ou il est arrive
function majTrajet() {
  const b = bateau();
  if (b.trajet && Date.now() >= b.trajet.fin) {
    const ch = b.trajet.chemin, fin = ch[ch.length - 1];
    b.pos = { x: fin.x, z: fin.z };
    b.angle = cap(ch[ch.length - 2], fin);
    b.trajet = null;
  }
}

PV.explorer = function (id) {
  const d = PV.ileDef(id);
  if (!PV.ileExplorable(id)) return { ok: false, raison: PV.portRenove() ? 'Explore d\'abord l\'île précédente' : 'Rénove d\'abord le port' };
  if (S().argent < d.explo.argent) return { ok: false, raison: 'Pas assez d\'argent' };
  S().argent -= d.explo.argent;
  const ici = PV.positionBateau();
  bateau().trajet = null;
  ile(id).depart = { x: ici.x, z: ici.z };
  ile(id).exploDebut = Date.now();
  ile(id).exploFin = Date.now() + d.explo.duree / PV.vitesseBateau() * 1000;
  return { ok: true };
};
PV.bateauEnMer = () => PV.ILES.find(x => ile(x.id).exploFin && !ile(x.id).decouverte) || null;
// appele a chaque image : termine les explorations arrivees au bout
PV.majIles = function () {
  majTrajet();
  majPaquebot();
  for (const d of PV.ILES) {
    const e = ile(d.id);
    if (e.exploFin && !e.decouverte && Date.now() >= e.exploFin) {
      const ch = itineraire(d), fin = ch[ch.length - 1];
      bateau().pos = { x: fin.x, z: fin.z };
      bateau().angle = cap(ch[ch.length - 2], fin);
      e.decouverte = true;
      PV.gagnerXp(PV.xpRequise() * 0.4);
      PV.UI.toast('🏝️ ' + (PV.langue() !== 'fr' ? PV.t(d.nom) + ' · ' + PV.t('découverte') : d.nom + ' découverte !'), 'niveau');
      PV.son.jouer('palier');
    }
  }
};
PV.construireSpecial = function (id) {
  const d = PV.ileDef(id), e = ile(id);
  if (!e.decouverte || e.construit) return { ok: false, raison: 'Impossible' };
  if (S().argent < d.special.argent) return { ok: false, raison: 'Pas assez d\'argent' };
  S().argent -= d.special.argent;
  e.construit = true;
  PV.invaliderAuras();
  PV.gagnerXp(PV.xpRequise() * 0.5);
  return { ok: true };
};
PV.jeuDispo = id => ile(id).decouverte && Date.now() >= ile(id).jeu;
// recompense de base d'un petit jeu : environ 45 s de revenus de la ville
PV.baseRecompense = () => Math.max(300, Math.round(PV.revenuCadeau() * 45));

// ---------------------------------------------------------------- fenetres
function fenetre(html, large) {
  const fond = document.createElement('div');
  fond.className = 'modal-fond';
  fond.innerHTML = '<div class="modal ' + (large ? 'large' : '') + '"><button class="fermer coin">✕</button><div class="contenu">' + html + '</div></div>';
  const fermer = () => { fond.remove(); if (fond.onferme) fond.onferme(); };
  fond.querySelector('.coin').onclick = fermer;
  fond.onclick = e => { if (e.target === fond) fermer(); };
  document.body.appendChild(fond);
  fond.fermer = fermer;
  return fond;
}
const besoin = argent => '<span class="cout ' + (S().argent >= argent ? 'ok' : 'non') + '">' + PV.fmt(argent) + ' 💰</span>';

PV.ouvrirPort = function () {
  const et = port().etape;
  const lignes = PV.ETAPES_PORT.map((e, i) => {
    const fait = i < et, courant = i === et;
    return '<div class="etape ' + (fait ? 'faite' : courant ? 'courante' : '') + '"><span class="ico">' + (fait ? '✅' : e.ico) + '</span>' +
      '<div><b>' + e.nom + '</b><br>' + (fait ? '<small>Terminé</small>' : besoin(e.argent) +
      (S().niveau < e.niveau ? ' <small class="non">· niveau ' + e.niveau + '</small>' : '')) + '</div>' +
      (courant ? '<button class="btn vert" id="p-renover">🔨 Rénover</button>' : '') + '</div>';
  }).join('');
  const fin = PV.portRenove() ? sectionBateau()
    : '<p class="doux">Une fois rénové, le port te donne un bateau pour explorer les îles au large.</p>';
  const f = fenetre('<div class="grand-emoji">⚓</div><h2>' + (PV.portRenove() ? 'Le port' : 'Le vieux port abandonné') + '</h2>' +
    (PV.portRenove() ? '' : '<div class="etapes">' + lignes + '</div>') + sectionCommerce() + fin, true);
  brancherCommerce(f);
  const b = f.querySelector('#p-renover');
  if (b) b.onclick = () => {
    const r = PV.renoverPort();
    if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    PV.son.jouer('palier');
    PV.UI.toast(r.etape.ico + ' ' + r.etape.nom + ' : c\'est fait !', 'niveau');
    f.remove(); PV.UI.maj(true); PV.ouvrirPort();
  };
  brancherBateau(f, () => { f.remove(); PV.ouvrirPort(); });
};
// commerce maritime : offres des cargos, et ceux qui sont deja en route
function sectionCommerce() {
  if (!PV.commerceOuvert()) return '<p class="doux">🚢 Une fois la grue et l\'entrepôt remis en état, des cargos viendront acheter ton bois et tes minerais (plus cher qu\'en ville) ou t\'en livrer.</p>';
  const RES = PV.RESSOURCES_COMMERCE;
  const offres = PV.offresCommerce().map(o => {
    const r = RES[o.res], exp = o.sens === 'export', manque = exp && r.stock() < o.qte;
    return '<div class="offre-c"><span class="ico">' + r.ico + '</span><div><b>' + o.ville + '</b> ' + (exp ? 'achète' : 'livre') + ' <b>' + o.qte + ' ' + r.nom + '</b><br>' +
      (exp ? '<span class="plus">+' + PV.fmt(o.prix) + ' 💰</span> <small>(' + Math.round(o.mult * 100) + ' % du prix en ville · stock ' + Math.floor(r.stock()) + ')</small>'
        : '<span>' + PV.fmt(o.prix) + ' 💰</span> <small>(pour tes centrales et tes ventes)</small>') +
      '<br><small>⏳ ' + PV.dureeReelle((o.fin - Date.now()) / 1000) + '</small></div>' +
      '<button class="btn ' + (exp ? 'vert' : 'bleu') + '" data-offre="' + o.id + '"' + (manque ? ' disabled' : '') + '>' + (exp ? '📦 Vendre' : '🛒 Acheter') + '</button></div>';
  }).join('') || '<p class="doux">Aucun cargo pour l\'instant : de nouvelles offres arrivent toutes les minutes.</p>';
  const cargos = PV.cargos().map(g => '<div class="offre-c"><span class="ico">🚢</span><div>' + (/^Le /.test(g.offre.ville) && PV.langue() === 'fr' ? 'Cargo du <b>' + g.offre.ville.slice(3) : 'Cargo de <b>' + PV.t(g.offre.ville)) + '</b> : ' +
    (g.offre.sens === 'export' ? 'chargement de ' : 'livraison de ') + g.offre.qte + ' ' + RES[g.offre.res].nom + '<br><small>⏳ ' + PV.dureeReelle((g.fin - Date.now()) / 1000) + '</small></div></div>').join('');
  const auto = '<label class="choix"><input type="checkbox" id="vente-auto"' + (PV.venteAuto() ? ' checked' : '') + '> 🤖 Vente automatique <span class="doux">(le port vend dès qu\'un cargo achète et que le stock suffit ; il garde 10 minutes de combustible pour les centrales)</span></label>';
  return '<div class="commerce"><h3>🚢 Commerce maritime</h3>' + auto + offres + (cargos ? '<h3>En route</h3>' + cargos : '') + '</div>';
}
function brancherCommerce(f) {
  const va = f.querySelector('#vente-auto');
  if (va) va.onchange = () => { PV.basculerVenteAuto(); PV.son.jouer('clic'); PV.UI.toast(PV.venteAuto() ? '🤖 Le port vend tout seul' : 'Vente automatique arrêtée'); };
  f.querySelectorAll('[data-offre]').forEach(b => b.onclick = () => {
    const r = PV.accepterOffre(b.dataset.offre);
    if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    PV.son.jouer('pose');
    PV.UI.toast('🚢 ' + PV.t('Marché conclu avec') + ' ' + PV.t(r.offre.ville) + ' : ' + PV.t('le cargo arrive'), 'niveau');
    f.remove(); PV.UI.maj(true); PV.ouvrirPort();
  });
}
// bateau : niveau, vitesse, traversee en cours et amelioration (possible en mer)
function sectionBateau() {
  const niv = PV.nivBateau(), max = niv >= BATEAU_MAX, d = PV.bateauEnMer();
  const enMer = d ? '<p>⛵ En route vers <b>' + d.nom + '</b> : arrivée dans <b>' +
    PV.duree((ile(d.id).exploFin - Date.now()) / 1000) + '</b></p>' : (PV.bateauAQuai() ? '<p>⛵ Le bateau est à quai.' : '<p>⛵ Le bateau est en mer.') + ' Touche-le puis la mer pour l\'envoyer où tu veux, ou une <b>île dans le brouillard</b> pour l\'explorer.</p>';
  return enMer + '<div class="etape courante"><span class="ico">🚤</span><div><b>Bateau — niveau ' + niv + '</b><br><small>Vitesse ×' +
    PV.vitesseBateau().toFixed(2).replace('.', PV.sepDecimal()) + (max ? ' (maximum)' : ' → ×' + PV.vitesseBateau(niv + 1).toFixed(2).replace('.', PV.sepDecimal()) + ' · ' + besoin(PV.prixBateau())) +
    '</small></div>' + (max ? '<span class="ok">✅</span>' : '<button class="btn vert" id="b-bateau">⬆️ Améliorer</button>') + '</div>' +
    (d ? '<p class="doux">Améliorer maintenant accélère aussi la traversée en cours.</p>' : '');
}
function brancherBateau(f, rouvrir) {
  const b = f.querySelector('#b-bateau');
  if (b) b.onclick = () => {
    const r = PV.ameliorerBateau();
    if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    PV.son.jouer('palier');
    PV.UI.toast('🚤 Bateau niveau ' + r.niv + ' : plus rapide !', 'niveau');
    PV.UI.maj(true); rouvrir();
  };
}

PV.ouvrirIle = function (id) {
  const d = PV.ileDef(id), e = ile(id);
  let html;
  if (!e.decouverte) {
    const enMer = e.exploFin && !e.decouverte;
    html = '<div class="grand-emoji">🌫️</div><h2>Île mystérieuse</h2>' +
      (enMer ? sectionBateau()
        : '<p>Personne n\'y est allé depuis longtemps. Qu\'est-ce qui s\'y cache ?</p>' +
          '<p>Expédition : ' + besoin(d.explo.argent) + ' · ⏱️ ' + PV.duree(d.explo.duree / PV.vitesseBateau()) + '</p>' +
          (PV.ileExplorable(id) ? '<button class="btn vert grand" id="i-explorer">⛵ Explorer</button>'
            : '<p class="doux">' + (!PV.portRenove() ? 'Rénove d\'abord le vieux port.' : PV.bateauEnMer() ? 'Le bateau est déjà en mer.' : 'Explore d\'abord l\'île précédente.') + '</p>'));
  } else if (d.terrain) {
    const dispo = PV.jeuDispo(id), n = PV.navettes(id), nb = batimentsIle(id).length;
    html = '<div class="grand-emoji">🏝️</div><h2>' + d.nom + '</h2>' +
      '<p>' + (d.terrain === 'merveilles' ? 'Construis-y des merveilles : leurs billets se vendent aux visiteurs amenés par les navettes.'
        : 'Construis-y <b>ce que tu veux</b> avec le menu Construire, directement sur l\'île. Pas besoin de routes ni de réseaux.') + '</p>' +
      '<div class="etape courante"><span class="ico">⛴️</span><div><b>Navettes : ' + n + ' / ' + PV.NAVETTES.max + '</b><br><small>' +
      (n ? '+' + PV.fmt(PV.parHeure(PV.recetteNavettesIle(id))) + ' 💰/h de tickets · entretien −' + PV.fmt(PV.parHeure(n * PV.NAVETTES.entretien * PV.EQ.multPalier(PV.palier()))) + ' 💰/h'
        : 'Sans navette, personne ne vient sur l\'île') + ' · ' + nb + ' bâtiment' + (nb > 1 ? 's' : '') +
      (n < 2 ? '<br>2 navettes pour faire tourner l\'île à plein' : '') + '</small></div>' +
      (n < PV.NAVETTES.max ? '<button class="btn vert" id="i-navette">+ Navette<small>' + PV.fmt(PV.prixNavette(id)) + ' 💰</small></button>' : '') +
      (n ? '<button class="btn" id="i-vendre" title="Vendre une navette">−</button>' : '') + '</div>' +
      '<div class="etape courante"><span class="ico">' + d.jeu.ico + '</span><div><b>' + d.jeu.nom + '</b><br><small>' +
      (dispo ? 'Gagne jusqu\'à ' + PV.fmt(PV.baseRecompense() * 2) + ' 💰' : 'Rejouable dans ' + PV.dureeReelle((e.jeu - Date.now()) / 1000)) + '</small></div>' +
      '<button class="btn pub-jeu" id="i-jouer"' + (dispo ? '' : ' disabled') + '>▶ Jouer</button></div>' +
      '<button class="btn bleu grand" id="i-batir">🏗️ Construire sur l\'île</button>';
  } else {
    const dispo = PV.jeuDispo(id);
    html = '<div class="grand-emoji">🏝️</div><h2>' + d.nom + '</h2>' +
      '<div class="etape ' + (e.construit ? 'faite' : 'courante') + '"><span class="ico">' + d.special.ico + '</span><div><b>' + d.special.nom + '</b><br><small>' +
      d.special.effet + '</small>' + (e.construit ? '' : '<br>' + besoin(d.special.argent)) + '</div>' +
      (e.construit ? '<span class="ok">✅</span>' : '<button class="btn vert" id="i-construire">🔨 Construire</button>') + '</div>' +
      '<div class="etape courante"><span class="ico">' + d.jeu.ico + '</span><div><b>' + d.jeu.nom + '</b><br><small>' +
      (dispo ? 'Gagne jusqu\'à ' + PV.fmt(PV.baseRecompense() * 2) + ' 💰' : 'Rejouable dans ' + PV.dureeReelle((e.jeu - Date.now()) / 1000)) + '</small></div>' +
      '<button class="btn pub-jeu" id="i-jouer"' + (dispo ? '' : ' disabled') + '>▶ Jouer</button></div>';
  }
  const f = fenetre(html);
  const on = (sel, fn) => { const b = f.querySelector(sel); if (b) b.onclick = fn; };
  on('#i-explorer', () => {
    const r = PV.explorer(id);
    if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    PV.son.jouer('pose'); PV.UI.toast('⛵ Le bateau part explorer !');
    f.remove(); PV.UI.maj(true);
  });
  on('#i-construire', () => {
    const r = PV.construireSpecial(id);
    if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    PV.son.jouer('palier'); PV.UI.toast(d.special.ico + ' ' + (PV.langue() !== 'fr' ? PV.t(d.special.nom) + ' · ' + PV.t('construit') : 'Construction terminée : ' + d.special.nom), 'niveau');
    f.remove(); PV.UI.maj(true); PV.ouvrirIle(id);
  });
  // (l'attente commence des qu'on joue : quitter une partie mal partie ne permet pas de la refaire)
  on('#i-jouer', () => { f.remove(); ile(id).jeu = Date.now() + PV.ATTENTE_JEU * 1000; PV.sauver(); JEUX[d.jeu.id](id); });
  on('#i-navette', () => {
    const r = PV.acheterNavette(id);
    if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    PV.son.jouer('pose'); PV.UI.toast('⛴️ Nouvelle navette pour ' + d.nom, 'niveau');
    f.remove(); PV.UI.maj(true); PV.ouvrirIle(id);
  });
  on('#i-vendre', () => {
    const r = PV.vendreNavette(id);
    if (r.ok) { PV.UI.toast('⛴️ Navette vendue · +' + PV.fmt(r.rendu) + ' 💰'); f.remove(); PV.UI.maj(true); PV.ouvrirIle(id); }
  });
  on('#i-batir', () => { f.remove(); PV.centrerSur(d.x, d.y); PV.UI.ouvrirConstruire(d.terrain === 'merveilles' ? 'loisirs' : null); });
  brancherBateau(f, () => { f.remove(); PV.ouvrirIle(id); });
};

// fin de partie commune : recompense et attente avant de rejouer
function finJeu(id, gain, titre, texte) {
  ile(id).jeu = Date.now() + PV.ATTENTE_JEU * 1000;
  gain = Math.round(gain);
  PV.gagner(gain, true);
  PV.gagnerXp(PV.xpRequise() * 0.08);
  PV.son.jouer(gain > PV.baseRecompense() ? 'palier' : 'piece');
  PV.UI.maj(true);
  fenetre('<div class="grand-emoji">' + titre + '</div><p>' + texte + '</p><p class="prix-terrain">+' + PV.fmt(gain) + ' 💰</p>');
}

// ---------------------------------------------------------------- petits jeux
const JEUX = {};

// Peche : ferrer quand le curseur passe dans la zone verte, 3 lancers
JEUX.peche = function (id) {
  const f = fenetre('<h2>🎣 Pêche</h2><p class="doux">' + (PV.tactile() ? 'Touche <b>Ferrer</b> quand le curseur est dans la zone verte.' : 'Clique sur <b>Ferrer</b> (ou Espace) quand le curseur est dans la zone verte.') + '</p>' +
    '<div class="peche-poissons"></div><div class="peche-barre"><div class="peche-zone"></div><div class="peche-curseur"></div></div>' +
    '<button class="btn vert grand" id="j-ferrer">🎣 Ferrer !</button>');
  const zone = f.querySelector('.peche-zone'), cur = f.querySelector('.peche-curseur'), pois = f.querySelector('.peche-poissons');
  let lancer = 0, prises = 0, pos = 0, sens = 1, vitesse = 0.55, z0 = 0, zl = 0, fini = false, raf = 0, avant = performance.now();
  const nouvelleZone = () => {
    zl = 0.22 - lancer * 0.04; z0 = 0.1 + Math.random() * (0.8 - zl);
    zone.style.left = (z0 * 100) + '%'; zone.style.width = (zl * 100) + '%';
  };
  // poissons pris, lancers rates, puis lancers restants
  const afficher = () => { pois.textContent = '🐟'.repeat(prises) + '💨'.repeat(lancer - prises) + '🪝'.repeat(3 - lancer); };
  nouvelleZone(); afficher();
  const anim = t => {
    const dt = Math.min(0.05, (t - avant) / 1000); avant = t;
    pos += sens * vitesse * dt;
    if (pos > 1) { pos = 1; sens = -1; } if (pos < 0) { pos = 0; sens = 1; }
    cur.style.left = (pos * 100) + '%';
    if (!fini) raf = requestAnimationFrame(anim);
  };
  raf = requestAnimationFrame(anim);
  const ferrer = () => {
    if (fini) return;
    const ok = pos >= z0 && pos <= z0 + zl;
    if (ok) { prises++; PV.son.jouer('piece'); } else PV.son.jouer('non');
    lancer++; vitesse += 0.25;
    afficher();
    if (lancer >= 3) {
      fini = true; cancelAnimationFrame(raf); f.remove();
      document.removeEventListener('keydown', clavier);
      finJeu(id, PV.baseRecompense() * (0.3 + prises * 0.55), prises === 3 ? '🐟🐟🐟' : prises ? '🐟' : '🌊',
        prises === 3 ? 'Pêche miraculeuse !' : prises ? prises + ' poisson' + (prises > 1 ? 's' : '') + ' vendu' + (prises > 1 ? 's' : '') + ' au marché.' : 'Aucune prise… le vieux pêcheur te donne quand même un pourboire.');
    } else nouvelleZone();
  };
  const clavier = e => { if (e.code === 'Space') { e.preventDefault(); ferrer(); } };
  document.addEventListener('keydown', clavier);
  f.querySelector('#j-ferrer').onclick = ferrer;
  f.onferme = () => { fini = true; cancelAnimationFrame(raf); document.removeEventListener('keydown', clavier); };
};

// Chasse au tresor : 6 coups de pelle dans une grille 5x5, avec indices chaud / froid
JEUX.tresor = function (id) {
  const N = 5, cible = Math.floor(Math.random() * N * N);
  let reste = 6, fini = false;
  const f = fenetre('<h2>💎 Chasse au trésor</h2><p class="doux">' + PV.t('Creuse pour trouver le coffre. Les indices t\'aident :') + ' 🔥 ' + PV.t('tout près') + ' · 🌡️ ' + PV.t('proche') + ' · ❄️ ' + PV.t('loin') + '</p>' +
    '<p class="tresor-reste"></p><div class="tresor-grille">' +
    Array.from({ length: N * N }, (_, i) => '<button class="case-sable" data-i="' + i + '">🏖️</button>').join('') + '</div>');
  const resteEl = f.querySelector('.tresor-reste');
  const maj = () => { resteEl.textContent = '⛏️ Coups de pelle : ' + reste; };
  maj();
  for (const c of f.querySelectorAll('.case-sable')) c.onclick = () => {
    if (fini || c.disabled) return;
    const i = +c.dataset.i;
    c.disabled = true; reste--;
    if (i === cible) {
      c.textContent = '💎'; c.classList.add('trouve'); fini = true;
      PV.son.jouer('palier');
      setTimeout(() => { f.remove(); finJeu(id, PV.baseRecompense() * (1.6 + reste * 0.2), '💎', (reste ? 'Trésor trouvé avec ' + reste + ' coup' + (reste > 1 ? 's' : '') + ' de pelle d\'avance !' : 'Trésor trouvé au dernier coup de pelle !')); }, 700);
      return;
    }
    const d = Math.abs(i % N - cible % N) + Math.abs(Math.floor(i / N) - Math.floor(cible / N));
    c.textContent = d <= 1 ? '🔥' : d <= 2 ? '🌡️' : '❄️';
    c.classList.add(d <= 1 ? 'chaud' : d <= 2 ? 'tiede' : 'froid');
    PV.son.jouer('clic');
    maj();
    if (reste <= 0) {
      fini = true;
      f.querySelector('[data-i="' + cible + '"]').textContent = '💎';
      setTimeout(() => { f.remove(); finJeu(id, PV.baseRecompense() * 0.25, '🏖️', 'Le trésor était tout près… tu trouves quand même quelques pièces dans le sable.'); }, 900);
    }
  };
  f.onferme = () => { fini = true; };
};

// Memoire : retrouver les 6 paires de produits de la ferme
JEUX.memoire = function (id) {
  const icos = ['🌾', '🌽', '🥕', '🥚', '🍞', '🥛'];
  const cartes = icos.concat(icos).sort(() => Math.random() - 0.5);
  let ouvertes = [], trouvees = 0, coups = 0, bloque = false;
  const f = fenetre('<h2>🃏 Mémoire</h2><p class="doux">Retrouve les 6 paires en un minimum de coups.</p><p class="memoire-coups">' + PV.t('Coups joués : 0') + '</p>' +
    '<div class="memoire-grille">' + cartes.map((c, i) => '<button class="carte-mem" data-i="' + i + '"><span>' + c + '</span></button>').join('') + '</div>');
  const coupsEl = f.querySelector('.memoire-coups');
  for (const b of f.querySelectorAll('.carte-mem')) b.onclick = () => {
    if (bloque || b.classList.contains('vue')) return;
    b.classList.add('vue'); ouvertes.push(b);
    PV.son.jouer('clic');
    if (ouvertes.length < 2) return;
    coups++; coupsEl.textContent = PV.t('Coups joués : ' + coups);
    const [a, c] = ouvertes;
    if (cartes[a.dataset.i] === cartes[c.dataset.i]) {
      a.classList.add('paire'); c.classList.add('paire'); ouvertes = []; trouvees++;
      PV.son.jouer('piece');
      if (trouvees === icos.length) setTimeout(() => {
        f.remove();
        finJeu(id, PV.baseRecompense() * Math.max(0.5, 2.2 - (coups - 6) * 0.12), '🧠', 'Toutes les paires en ' + coups + ' coups !');
      }, 600);
    } else {
      bloque = true;
      setTimeout(() => { a.classList.remove('vue'); c.classList.remove('vue'); ouvertes = []; bloque = false; }, 800);
    }
  };
};

// ---------------------------------------------------------------- clics sur le littoral
// renvoie true si le clic (en cases, a virgule) concernait le port ou une ile
PV.clicLittoral = function (fx, fy) {
  // le bateau d'abord (a quai ou en mer) : ouvre le port pour l'ameliorer
  if (PV.portRenove()) {
    const b = PV.positionBateau();
    if (Math.hypot(fx - b.x, fy - b.z) < 0.9) { PV.son.jouer('clic'); PV.UI.entrerMode('bateau'); return true; }
  }
  for (const d of PV.ILES) {
    if (Math.hypot(fx - d.x, fy - d.y) < d.r + 0.6) { PV.son.jouer('clic'); PV.ouvrirIle(d.id); return true; }
  }
  const P = PV.PORT;
  if (fx >= P.x0 && fx < P.x1 && fy >= P.y0 && fy < P.y1) { PV.son.jouer('clic'); PV.ouvrirPort(); return true; }
  return false;
};

// ---------------------------------------------------------------- dessin
const G = () => PV.G;
const iso = (x, y, z) => PV.iso(x, y, z);

// ocean : un grand plan d'eau sous tout le reste, avec des vagues
PV.dessinerOcean = function (g) {
  const t = 0;                                  // decor fixe : pas de petites animations
  const pts = [[-40, PV.MER - 0.3], [110, PV.MER - 0.3], [110, 140], [-40, 140]].map(([x, y]) => iso(x, y, 0));
  const gr = g.createLinearGradient(0, pts[0][1] - 200, 0, pts[2][1]);
  gr.addColorStop(0, '#4f93a6'); gr.addColorStop(0.35, '#2f7390'); gr.addColorStop(1, '#1f506c');
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
  g.fillStyle = gr; g.fill();
  // vaguelettes qui scintillent
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.4;
  for (let i = 0; i < 90; i++) {
    const x = ((i * 37.3) % 110) - 25, y = PV.MER + 1 + ((i * 13.7) % 30);
    const a = 0.5 + 0.5 * Math.sin(t * 1.3 + i);
    if (a < 0.35) continue;
    const [sx, sy] = iso(x + Math.sin(t * 0.4 + i) * 0.3, y, 0);
    g.globalAlpha = a * 0.8;
    g.beginPath(); g.arc(sx, sy, 5, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
  }
  g.globalAlpha = 1; g.lineWidth = 1;
};
// ecume le long de la plage
PV.dessinerEcume = function (g) {
  const t = 0;
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.5;
  g.beginPath();
  for (let x = -10; x <= 74; x += 0.25) {
    const [sx, sy] = iso(x, PV.MER + 0.05 + Math.sin(x * 1.7 + t * 1.5) * 0.08, 0);
    x === -10 ? g.moveTo(sx, sy) : g.lineTo(sx, sy);
  }
  g.stroke(); g.lineWidth = 1;
};

function palmier(g, x, y, s, t) {
  const [bx, by] = iso(x, y, 0);
  g.fillStyle = 'rgba(30,50,20,.18)'; g.beginPath(); g.ellipse(bx + 4, by, 9 * s, 3.5 * s, 0, 0, 7); g.fill();
  g.strokeStyle = '#9a6a3a'; g.lineWidth = 3 * s;
  const tx = bx + 6 * s, ty = by - 28 * s;
  g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + 1, by - 16 * s, tx, ty); g.stroke();
  g.lineWidth = 1;
  const vent = Math.sin(t * 1.5 + x) * 0.08;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + vent;
    g.fillStyle = i % 2 ? '#4fae4a' : '#3f9a3e';
    g.beginPath(); g.moveTo(tx, ty);
    g.quadraticCurveTo(tx + Math.cos(a) * 12 * s, ty - 6 * s + Math.sin(a) * 4 * s, tx + Math.cos(a) * 18 * s, ty + 4 * s + Math.sin(a) * 6 * s);
    g.quadraticCurveTo(tx + Math.cos(a) * 9 * s, ty + Math.sin(a) * 3 * s, tx, ty);
    g.fill();
  }
  g.fillStyle = '#7a4a2a'; g.beginPath(); g.arc(tx - 1, ty + 2, 1.8 * s, 0, 7); g.fill();
}
PV.palmier = palmier;

// le port : quai, entrepot, grue et bateau, abimes tant qu'ils ne sont pas renoves
PV.dessinerPort = function (g) {
  const t = 0;
  const { poly, box, face, pignon, cylindre, sh } = G();
  const e = PV.etapePort();
  const quaiOk = e >= 1, grueOk = e >= 2;
  const bois = quaiOk ? 0xb8864e : 0x8a7a68;
  // pilotis puis planches du ponton, qui avance dans l'eau
  for (let y = 57; y < 62.6; y += 0.9) for (const x of [28.15, 29.85]) cylindre(g, x, y, 0.07, -4, 3, quaiOk ? 0x6a4a2a : 0x5a5048);
  for (let y = 56.4; y < 62.8; y += 0.28) {
    const n = Math.round(y * 7);
    if (!quaiOk && (n % 5 === 0 || n % 7 === 0)) continue;           // planches manquantes
    const tilt = !quaiOk && n % 3 === 0 ? 1.5 : 0;
    box(g, 28, y, 30, y + 0.24, 2, 3 + tilt, sh ? bois + (n % 3) * 0x040302 : bois);
  }
  // entrepot
  box(g, 31, 56.2, 34.4, 57.9, 0, 22, grueOk ? 0x5a8ad0 : 0x8a8680);
  for (let i = 0; i < 3; i++) {
    const u = 31.3 + i * 1.05;
    face(g, 'y', 57.9, u, u + 0.7, 2, 15, grueOk ? '#f2f2f0' : '#6a6058');
    if (!grueOk) {                                                    // planches clouees en croix
      poly(g, [iso(u, 57.91, 2), iso(u + 0.7, 57.91, 15)], null, 'rgba(160,120,70,.95)');
      poly(g, [iso(u + 0.7, 57.91, 2), iso(u, 57.91, 15)], null, 'rgba(160,120,70,.95)');
    }
  }
  pignon(g, 31, 56.2, 34.4, 57.9, 22, 10, grueOk ? 0xd9544a : 0x6a5a50, 'x');
  if (!grueOk) {                                                      // trou dans le toit
    const [hx, hy] = iso(33, 56.9, 28);
    g.fillStyle = '#2a2420'; g.beginPath(); g.ellipse(hx, hy, 7, 3, 0.4, 0, 7); g.fill();
  } else {
    const [sx, sy] = iso(32.7, 57.95, 18);
    g.fillStyle = '#fff'; g.font = 'bold 8px system-ui'; g.textAlign = 'center'; g.fillText('PORT', sx, sy);
  }
  // grue
  const jaune = grueOk ? 0xf0b020 : 0x9a6a3a;
  box(g, 26.6, 57.2, 27.2, 57.8, 0, 8, 0x7a7a7a);
  const pied = iso(26.9, 57.5, 8), sommet = iso(26.9, 57.5, 62);
  g.strokeStyle = PV.sh(jaune, 1); g.lineWidth = 3;
  g.beginPath(); g.moveTo(pied[0], pied[1]); g.lineTo(sommet[0] + (grueOk ? 0 : 6), sommet[1]); g.stroke();
  const bras = grueOk ? iso(29.2, 60.2, 60) : iso(28.4, 59.4, 42);           // bras casse, pendant
  g.beginPath(); g.moveTo(sommet[0] + (grueOk ? 0 : 6), sommet[1]); g.lineTo(bras[0], bras[1]); g.stroke();
  g.lineWidth = 1; g.strokeStyle = '#444';
  g.beginPath(); g.moveTo(bras[0], bras[1]); g.lineTo(bras[0], bras[1] + (grueOk ? 30 + Math.sin(t) * 3 : 18)); g.stroke();
  if (grueOk) box(g, 29.05, 60.05, 29.35, 60.35, 26 - Math.sin(t) * 3, 32 - Math.sin(t) * 3, 0xd9544a);
  // bateau a quai quand il n'est pas en mer

  // bouee et pancarte d'aide tant que le port n'est pas fini
  if (!PV.portRenove()) {
    const [px, py] = iso(34.2, 58.4, 0);
    g.fillStyle = '#7a5030'; g.fillRect(px - 1, py - 16, 2, 16);
    g.fillStyle = '#fff6d8'; g.strokeStyle = '#8a6040';
    g.beginPath(); g.roundRect ? g.roundRect(px - 18, py - 30, 36, 15, 3) : g.rect(px - 18, py - 30, 36, 15); g.fill(); g.stroke();
    g.fillStyle = '#8a4020'; g.font = 'bold 7px system-ui'; g.textAlign = 'center'; g.fillText(PV.t('À RÉNOVER'), px, py - 20);
  }
};

PV.dessinerBateau = function (g, x, y, t, sens) {
  const [bx, by0] = iso(x, y, 0);
  const by = by0 + Math.sin(t * 2) * 1.5;
  g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(bx, by + 2, 22, 6, 0, 0, 7); g.fill();
  g.save(); g.translate(bx, by); g.scale(sens || 1, 1);
  g.fillStyle = '#c0392b';
  g.beginPath(); g.moveTo(-20, -6); g.lineTo(20, -6); g.lineTo(14, 3); g.lineTo(-16, 3); g.closePath(); g.fill();
  g.fillStyle = '#f6f3ee'; g.fillRect(-20, -9, 40, 3.5);
  g.fillStyle = '#f2f2f0'; g.fillRect(-10, -20, 16, 11);
  g.fillStyle = '#9fd3ee'; for (let i = 0; i < 3; i++) g.fillRect(-8 + i * 5, -17, 3, 4);
  g.fillStyle = '#2f5aa0'; g.fillRect(-7, -24, 10, 4);
  g.fillStyle = '#555'; g.fillRect(8, -34, 1.5, 25);
  g.fillStyle = '#e8403a'; g.beginPath(); g.moveTo(9.5, -34); g.lineTo(17, -31); g.lineTo(9.5, -28); g.fill();
  g.restore();
};

function dessinerSpecial(g, d, t) {
  const { box, face, cylindre, cone, dome, pavillon, fenetres } = G();
  const x = d.x, y = d.y;
  if (d.special.id === 'phare') {
    for (let i = 0; i < 6; i++) cylindre(g, x, y, 0.28 - i * 0.02, i * 10, i * 10 + 10, i % 2 ? 0xd9443a : 0xf6f3ee);
    cylindre(g, x, y, 0.2, 60, 68, 0xfff3b0);
    cone(g, x, y, 0.24, 68, 12, 0x3a3a44);
  } else if (d.special.id === 'hotel') {
    box(g, x - 0.9, y - 0.8, x + 0.9, y + 0.4, 0, 38, 0xf6e6c8);
    fenetres(g, 'y', y + 0.4, x - 0.9, x + 0.9, 4, 36, 5, 4, '#7fc4e8');
    fenetres(g, 'x', x + 0.9, y - 0.8, y + 0.4, 4, 36, 3, 4, '#6fb0d4');
    pavillon(g, x - 0.9, y - 0.8, x + 0.9, y + 0.4, 38, 10, 0x3fa8a0);
    for (let i = 0; i < 3; i++) {
      const [px, py] = iso(x - 0.8 + i * 0.7, y + 1.1, 0);
      g.fillStyle = '#6a5040'; g.fillRect(px - 0.5, py - 12, 1.5, 12);
      g.beginPath(); g.ellipse(px, py - 12, 8, 3.5, 0, 0, 7); g.fillStyle = ['#e86a5a', '#f2c230', '#5aa0e0'][i]; g.fill();
    }
  } else {
    // temple : degres de pierre, colonnes et toit plat
    box(g, x - 1.1, y - 1.1, x + 1.1, y + 1.1, 0, 5, 0xc9bda4);
    box(g, x - 0.9, y - 0.9, x + 0.9, y + 0.9, 5, 9, 0xd8cdb6);
    for (let i = 0; i < 5; i++) face(g, 'y', y + 0.7, x - 0.8 + i * 0.38, x - 0.66 + i * 0.38, 9, 32, '#efe6d2', 'rgba(40,30,20,.25)');
    box(g, x - 0.8, y - 0.8, x + 0.7, y + 0.55, 9, 30, 0xb8ad96);
    box(g, x - 0.95, y - 0.95, x + 0.95, y + 0.95, 32, 37, 0xd8cdb6);
    dome(g, x, y, 0.35, 37, 0xe0b040);
  }
}

// iles : dans le brouillard tant qu'on ne les a pas explorees
PV.dessinerIle = function (g, d) {
  const t = 0;
  const e = PV.etatIle(d.id);
  const [cx, cy] = iso(d.x, d.y, 0);
  const rx = d.r * G().KX, ry = d.r * G().KY;
  // haut-fond, plage, herbe
  g.fillStyle = 'rgba(90,165,175,.5)'; g.beginPath(); g.ellipse(cx, cy + 2, rx * 1.35, ry * 1.35, 0, 0, 7); g.fill();
  g.fillStyle = '#d6c69c'; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill();
  g.fillStyle = '#bfae84'; g.beginPath(); g.ellipse(cx, cy + 2, rx, ry, 0, 0, Math.PI); g.fill();
  g.fillStyle = e.decouverte ? '#7c9e55' : '#8a9a78';
  g.beginPath(); g.ellipse(cx, cy - 2, rx * 0.72, ry * 0.7, 0, 0, 7); g.fill();
  if (d.id === 'volcan') {
    // le volcan fume au fond de l'ile
    const [vx, vy] = iso(d.x - 0.9, d.y - 1.2, 0);
    g.fillStyle = '#7a6a60'; g.beginPath(); g.moveTo(vx - 32, vy); g.lineTo(vx - 8, vy - 46); g.lineTo(vx + 8, vy - 46); g.lineTo(vx + 32, vy); g.fill();
    g.fillStyle = '#e0602a'; g.fillRect(vx - 8, vy - 47, 16, 3);
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.25 + k / 3) % 1;
      g.fillStyle = 'rgba(120,120,125,' + (0.5 * (1 - p)) + ')';
      g.beginPath(); g.arc(vx + p * 14, vy - 50 - p * 40, 6 + p * 12, 0, 7); g.fill();
    }
  }
  const palmiers = d.id === 'palmiers' ? [[-1.4, 0.6], [1.5, -0.2], [0.9, 1.2], [-0.4, -1.4]] : [[-1.1, 0.8], [1.2, 0.4]];
  for (const [dx, dy] of palmiers) palmier(g, d.x + dx * d.r / 2.3, d.y + dy * d.r / 2.8, 0.8, t);
  if (e.decouverte && e.construit) dessinerSpecial(g, d, t);
  else if (e.decouverte) {
    // emplacement du futur batiment
    const [px, py] = iso(d.x, d.y, 0);
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.setLineDash([4, 3]);
    g.beginPath(); g.ellipse(px, py, 22, 11, 0, 0, 7); g.stroke(); g.setLineDash([]);
  }
  // bulles : jeu disponible / batiment a construire
  if (e.decouverte) {
    const ico = PV.jeuDispo(d.id) ? d.jeu.ico : !e.construit ? '🔨' : '';
    if (ico) bulle(g, cx, cy - (e.construit ? 95 : 40) + Math.sin(t * 3) * 2, ico);
  } else {
    // brouillard : nuages qui derivent lentement
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + t * 0.05;
      const nx = cx + Math.cos(a) * rx * 0.7, ny = cy - 14 + Math.sin(a) * ry * 0.8;
      g.fillStyle = 'rgba(248,250,252,.9)'; g.beginPath(); g.arc(nx, ny, 18 + (k % 3) * 5, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(248,250,252,.95)'; g.beginPath(); g.arc(cx, cy - 22, 26, 0, 7); g.fill();
    const enMer = e.exploFin && !e.decouverte;
    bulle(g, cx, cy - 30, enMer ? '⛵' : '❓');
  }
};
function bulle(g, x, y, ico) {
  g.fillStyle = '#23282d';
  g.beginPath(); if (g.roundRect) g.roundRect(x - 12, y - 12, 24, 24, 4); else g.rect(x - 12, y - 12, 24, 24); g.fill();
  PV.dessinerIcone(g, ico, x, y, 16, '#e8ecef');
}

// bateau en mer pendant une exploration : du port vers l'ile
PV.dessinerExpedition = function (g) {
  const t = 0;
  if (!PV.portRenove()) return;
  const b = PV.positionBateau();
  PV.dessinerBateau(g, b.x, b.z, t, Math.cos(b.angle) - Math.sin(b.angle) < 0 ? -1 : 1);
};

})(window.PV = window.PV || {});
