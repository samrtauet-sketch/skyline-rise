// ============================================================
//  Petite Ville - logique : carte, routes automatiques, economie,
//  progression infinie, sauvegarde
// ============================================================
'use strict';
(function (PV) {
const M = PV.MAX, C = PV.C, EQ = PV.EQ;
const idx = (x, y) => y * M + x;

let S = null;                        // etat sauvegarde
let occ = new Int32Array(M * M);     // indice du batiment + 1
let route = new Uint8Array(M * M);
let reseauCache = null;
let auraCache = null;
PV.notifier = () => {};              // branche par l'interface

// ---------------------------------------------------------------- etat
function etatVide() {
  return {
    v: 1, m: M, argent: EQ.argentDepart, xp: 0, niveau: 1,
    bats: [], routes: [], boostFin: 0, coffre: Date.now() + 5 * 60e3,
    dernier: Date.now(), totalGagne: 0, gagneVille: 0,
    terrains: PV.TERRAINS_DEPART.slice(),
    prets: [],                         // prets en cours (banque)
    coupes: {}, aCouper: [],           // arbres coupes (case -> date) et arbres a couper
    bois: { quantite: 0, total: 0 },   // buches en reserve
    stylesRoute: {}, styleDefaut: 'goudron',  // style de chaque case de route (goudron si absent)
    taxes: { habitat: EQ.taxeDefaut, commerce: EQ.taxeDefaut, industrie: EQ.taxeDefaut },
    energie: { importer: true, exporter: true },
    minerais: { charbon: 0, fer: 0, or: 0 },
    popMax: 0, echelle: PV.ECHELLE,
    eau: {}, egout: {},                // canalisations d'eau et egouts poses
    lignes: {}                         // lignes electriques posees : case -> bt | ht | sout
  };
}
PV.etat = () => S;
const taille = b => b.taille || PV.DEF[b.id].size;
PV.taille = taille;
PV.palier = () => PV.palierDe(S.niveau);

// route nationale : du tunnel jusqu'a la route de la mairie. Elle existe des
// le depart, traverse les terrains pas encore achetes et ne se demolit pas.
const ROUTES_FIXES = new Set();
for (let y = PV.TUNNEL.y; y <= C + 1; y++) ROUTES_FIXES.add(idx(PV.TUNNEL.x, y));
for (let x = C - 3; x <= C + 2; x++) ROUTES_FIXES.add(idx(x, C + 1));
PV.routeFixe = (x, y) => ROUTES_FIXES.has(idx(x, y));
PV.TUNNEL_K = idx(PV.TUNNEL.x, PV.TUNNEL.y);

function reindexer() {
  comptes = null;
  occ.fill(0); route.fill(0);
  S.bats.forEach((b, i) => {
    const n = taille(b);
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) occ[idx(b.x + dx, b.y + dy)] = i + 1;
  });
  for (const k of S.routes) route[k] = 1;
  reseauCache = null; auraCache = null; elecCache = null; caches.eau = caches.egouts = null;
}

PV.nouvellePartie = function () {
  S = etatVide();
  S.debut = debutDuJour();                  // le calendrier part du jour de la fondation
  S.fleuve = 0; calculerFleuve();
  if (PV.oublierBucherons) PV.oublierBucherons();
  // la mairie au centre et un bout de route devant
  S.bats.push({ id: 'mairie', x: C - 1, y: C - 1, niv: 1, invest: 0, chantier: null, hab: 4 });
  if (PV.oublierServices) PV.oublierServices();
  for (const k of ROUTES_FIXES) S.routes.push(k);
  reindexer();
};

// ---------------------------------------------------------------- terrains
const P = PV.PARCELLE, Z = PV.ZONE;
const parcelleDe = (x, y) => [Math.floor(x / P), Math.floor(y / P)];
PV.parcelleDe = parcelleDe;
PV.enZone = (x, y) => x >= Z.min && x < Z.xmax && y >= Z.min && y < Z.max;
PV.terrainPossede = (px, py) => S.terrains.indexOf(px + ',' + py) >= 0;
PV.terrainAchetable = function (px, py) {
  const a = Z.min / P, b = Z.max / P - 1, bx = Z.xmax / P - 1;
  if (px < a || px > bx || py < a || py > b || PV.terrainPossede(px, py)) return false;
  // il faut toucher un terrain deja a soi
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => PV.terrainPossede(px + dx, py + dy));
};
PV.prixTerrain = () => EQ.prixTerrain(S.terrains.length - PV.TERRAINS_DEPART.length);
PV.acheterTerrain = function (px, py) {
  if (!PV.terrainAchetable(px, py)) return { ok: false, raison: 'Achète d\'abord un terrain voisin' };
  const prix = PV.prixTerrain();
  if (S.argent < prix) return { ok: false, raison: 'Pas assez d\'argent' };
  S.argent -= prix;
  S.terrains.push(px + ',' + py);
  gagnerXp(prix * EQ.xpDepense);
  return { ok: true, prix };
};

// ---------------------------------------------------------------- carte
PV.surPlage = (x, y) => y >= PV.PLAGE && y < PV.MER && x >= Z.min && x < Z.xmax &&
  !(x >= PV.PORT.x0 && x < PV.PORT.x1);
// case d'une ile a batir deja decouverte : la definition de l'ile, sinon null
PV.ileEn = function (x, y) {
  if (y < PV.MER || !PV.ILES) return null;
  for (const d of PV.ILES) {
    // la case entiere (ses 4 coins) doit etre sur le plateau d'herbe, pas au-dessus de l'eau
    const fx = Math.max(Math.abs(x - d.x), Math.abs(x + 1 - d.x)), fy = Math.max(Math.abs(y - d.y), Math.abs(y + 1 - d.y));
    if (!d.terrain || Math.hypot(fx, fy) > d.r - 0.4) continue;
    return PV.etatIle && PV.etatIle(d.id).decouverte ? d : null;
  }
  return null;
};
PV.dansCarte = function (x, y) {
  if (y >= PV.MER) return !!PV.ileEn(x, y);
  if (PV.surPlage(x, y)) { const [px, py] = parcelleDe(x, PV.PLAGE - 1); return PV.terrainPossede(px, py); }
  if (!PV.enZone(x, y)) return false;
  const [px, py] = parcelleDe(x, y);
  return PV.terrainPossede(px, py);
};
PV.batimentEn = (x, y) => (x < 0 || y < 0 || x >= M || y >= M) ? null : (S.bats[occ[idx(x, y)] - 1] || null);
PV.estRoute = (x, y) => x >= 0 && y >= 0 && x < M && y < M && route[idx(x, y)] === 1;
// grande ligne haute tension : traverse toute la carte ; ses pylones prennent une case
const LR = PV.LIGNE_REGIONALE;
PV.pylone = (x, y) => y === LR.y && (x % LR.pas + LR.pas) % LR.pas === LR.decale;
PV.sousLigneRegionale = (x, y) => y === LR.y;
// ---------------------------------------------------------------- fleuve
// Il descend des montagnes du nord jusqu'a la mer, a l'est de la ville de
// depart, en serpentant (pente douce : ses deux cases restent toujours
// jointives). On ne batit pas dessus ; les routes le franchissent par des ponts.
PV.lit = (y, dec) => 58 + dec + 3.5 * Math.sin(y * 0.12 + 0.8) + 1.2 * Math.sin(y * 0.3 + 2.1);
const masqueFleuve = new Uint8Array(M * M);
function calculerFleuve() {
  masqueFleuve.fill(0);
  if (S.fleuve === null || S.fleuve === undefined) return;
  for (let y = 0; y < PV.MER; y++) {
    const c = PV.lit(y + 0.5, S.fleuve), w = y >= PV.PLAGE ? 1.5 : 1;     // l'embouchure s'evase
    for (let x = 0; x < M; x++) if (Math.abs(x + 0.5 - c) < w) masqueFleuve[idx(x, y)] = 1;
  }
}
// ancienne partie : on cherche un lit qui ne passe sous aucun batiment (sinon pas de fleuve)
function choisirFleuve() {
  for (const d of [0, 5, -5, 10, -10, 15, 20, 25]) {
    S.fleuve = d; calculerFleuve();
    if (!S.bats.some(b => { const n = taille(b); for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (masqueFleuve[idx(b.x + dx, b.y + dy)]) return true; return false; })) return;
  }
  S.fleuve = null; calculerFleuve();
}
PV.fleuve = (x, y) => x >= 0 && y >= 0 && x < M && y < M && masqueFleuve[idx(x, y)] === 1;
// case de berge : pas du fleuve, mais l'eau dessinee (lit lisse) la mord en
// partie ; on n'y pose pas de batiment (il aurait les pieds dans l'eau)
PV.berge = function (x, y) {
  if (PV.fleuve(x, y) || PV.centreFleuve(0) === null || y >= PV.MER) return false;
  for (const yy of [y, y + 0.5, y + 1]) {
    const c = PV.centreFleuve(yy), w = yy < PV.PLAGE - 1 ? 1 : 1 + 0.5 * Math.min(1, (yy - PV.PLAGE + 1) / 1.5);
    if (x + 1 > c - w + 0.12 && x < c + w - 0.12) return true;
  }
  return false;
};
// centre du lit a la hauteur y (null : pas de fleuve dans cette partie)
PV.centreFleuve = y => (S && S.fleuve !== null && S.fleuve !== undefined ? PV.lit(y, S.fleuve) : null);
PV.PRIX_PONT = 5;                       // une case de pont coute 5 cases de route
const libre = (x, y) => PV.dansCarte(x, y) && !occ[idx(x, y)] && !route[idx(x, y)] && !PV.pylone(x, y) && !masqueFleuve[idx(x, y)];
// case du fleuve sans pont ni batiment (pour la pompe et l'epuration)
const libreEau = (x, y) => PV.dansCarte(x, y) && !occ[idx(x, y)] && !route[idx(x, y)] && !PV.pylone(x, y);
// une route ne passe pas non plus sur un arbre debout
const libreRoute = (x, y) => libre(x, y) && !PV.arbreEn(x, y);
PV.libre = libre;

// decor deterministe : arbres et rochers sur les cases vides.
// Les arbres forment des bois et des forets (densite donnee par un bruit
// doux), avec des prairies degagees entre eux, plutot qu'un saupoudrage.
function hachage(x, y, graine) {
  let h = (x * 374761393 + y * 668265263 + graine * 144269) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function bruitDoux(x, y, maille, graine) {
  const gx = x / maille, gy = y / maille, x0 = Math.floor(gx), y0 = Math.floor(gy);
  const tx = gx - x0, ty = gy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hachage(x0, y0, graine), b = hachage(x0 + 1, y0, graine), c = hachage(x0, y0 + 1, graine), d = hachage(x0 + 1, y0 + 1, graine);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
PV.densiteForet = (x, y) => bruitDoux(x, y, 7, 3) * 0.7 + bruitDoux(x, y, 3, 5) * 0.3;
PV.decor = function (x, y) {
  if (x >= 0 && y >= 0 && x < M && y < M && masqueFleuve[idx(x, y)]) return 0;
  const d0 = decorNaturel(x, y);
  // arbre coupe : une souche, jusqu'a ce qu'il repousse
  if ((d0 === 1 || d0 === 2) && S && S.coupes) {
    const t = S.coupes[idx(x, y)];
    if (t && Date.now() < t + EQ.bois.repousse * 1000) return 0;
  }
  return d0;
};
// arbre debout sur la case : 1 feuillu, 2 sapin, 0 sinon
// le decor tel que la nature l'a mis, arbres coupes compris (pour le rendu)
PV.decorNaturel = (x, y) => (x >= 0 && y >= 0 && x < M && y < M && masqueFleuve[idx(x, y)] ? 0 : decorNaturel(x, y));
PV.arbreEn = function (x, y) {
  const d = PV.decor(x, y);
  return d === 1 || d === 2 ? d : 0;
};
function decorNaturel(x, y) {
  if (Math.abs(x - C) < 3 && Math.abs(y - C) < 3) return 0;
  if (!PV.enZone(x, y)) return 0;  // la couronne est faite de montagnes
  const v = hachage(x, y, 0), d = PV.densiteForet(x, y);
  const resineux = bruitDoux(x, y, 9, 11) > 0.55;       // forets de sapins par endroits
  if (d > 0.62) return v < 0.78 ? (resineux ? 2 : 1) : v < 0.84 ? 5 : 0;   // foret
  if (d > 0.5) return v < 0.28 ? (resineux ? 2 : 1) : v < 0.36 ? 5 : 0;    // lisiere
  if (v < 0.025) return 1;         // arbre isole dans la prairie
  if (v < 0.045) return 5;         // buisson
  if (v < 0.055) return 3;         // rocher
  if (v < 0.1) return 4;           // fleurs
  return 0;
}

// gisements de minerais dans le sol : des poches de charbon, de fer et d'or
PV.gisement = function (x, y) {
  if (PV.fleuve(x, y)) return null;
  if (!PV.enZone(x, y) || (Math.abs(x - C) < 5 && Math.abs(y - C) < 5)) return null;
  if (bruitDoux(x, y, 4, 21) * 0.75 + bruitDoux(x, y, 2, 29) * 0.25 < 0.72) return null;
  const t = bruitDoux(x, y, 13, 33);
  return t < 0.5 ? 'charbon' : t < 0.82 ? 'fer' : 'or';
};

// routes reliees a la mairie (les autres sont des troncons orphelins)
function reseau() {
  if (reseauCache) return reseauCache;
  const vu = new Uint8Array(M * M), file = [];
  const m = S.bats[0];
  for (let y = m.y - 1; y <= m.y + 2; y++) for (let x = m.x - 1; x <= m.x + 2; x++) {
    if (PV.estRoute(x, y) && !vu[idx(x, y)]) { vu[idx(x, y)] = 1; file.push(idx(x, y)); }
  }
  while (file.length) {
    const k = file.pop(), x = k % M, y = (k / M) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (PV.estRoute(nx, ny) && !vu[idx(nx, ny)]) { vu[idx(nx, ny)] = 1; file.push(idx(nx, ny)); }
    }
  }
  return (reseauCache = vu);
}
PV.reseau = reseau;

// pompe, epuration : contre la plage, ou sur le fleuve / sa berge
function auBordEau(x, y, n) {
  return y + n - 1 >= PV.PLAGE - 1 || bordure(x, y, n).concat(emprise(x, y, n)).some(([bx, by]) => PV.fleuve(bx, by));
}
PV.auBordEau = b => auBordEau(b.x, b.y, taille(b));
function emprise(x, y, n) {
  const out = [];
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) out.push([x + dx, y + dy]);
  return out;
}
// cases qui bordent une emprise
function bordure(x, y, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push([x + i, y - 1], [x + i, y + n], [x - 1, y + i], [x + n, y + i]);
  }
  return out;
}

// ---------------------------------------------------------------- placement
// Verifie la place et trace la route la plus courte vers le reseau.
// Renvoie { ok, raison, route: [indices des nouvelles cases de route] }
// Le joueur construit ou il veut : sans route, loin de l'eau ou hors d'un
// gisement, le batiment se pose quand meme avec un avertissement (avert) et
// reste a l'arret. strict : on exige le bon endroit (aimant, remplissage de zone).
PV.planifier = function (id, x, y, strict) {
  const d = PV.DEF[id], n = d.size;
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
    if (!PV.dansCarte(x + dx, y + dy)) return { ok: false, raison: PV.enZone(x + dx, y + dy) ? 'Terrain pas encore acheté' : PV.surPlage(x + dx, y + dy) ? 'Achète d\'abord le terrain au bord de la plage' : y + dy >= PV.PLAGE ? 'Pas dans l\'eau ni sur le port' : 'Impossible dans les montagnes' };
    // les batiments de l'eau (pompe, epuration) peuvent se poser sur le fleuve
    const surEau = PV.fleuve(x + dx, y + dy);
    if (surEau && !d.cote) return { ok: false, raison: 'Pas sur le fleuve : seules les routes le traversent, par un pont' };
    if (!surEau && !d.cote && PV.berge(x + dx, y + dy)) return { ok: false, raison: 'Pas dans l\'eau : trop près du fleuve' };
    if (!(surEau ? libreEau(x + dx, y + dy) : libre(x + dx, y + dy))) return { ok: false, raison: 'Emplacement occupé' };
    if (strict && !d.cote && !!d.plage !== PV.surPlage(x + dx, y + dy)) return { ok: false, raison: d.plage ? 'Ce bâtiment se pose sur la plage' : 'Sur la plage : seulement des bâtiments de plage' };
  }
  const il = PV.ileEn(x, y);
  if (il) {
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (PV.ileEn(x + dx, y + dy) !== il) return { ok: false, raison: 'Le bâtiment dépasse de l\'île' };
    if (il.terrain === 'merveilles' && d.cat !== 'special') return { ok: false, raison: 'Sur l\'île des Merveilles : seulement des merveilles' };
    if (d.plage || d.cote || d.gisement) return { ok: false, raison: 'Pas sur une île' };
    // pas de route sur les iles : les navettes amenent tout le monde
    return { ok: true, route: [], avert: PV.navettes(il.id) ? '' : 'Achète une navette pour cette île (clique l\'île) : sinon personne n\'y vient' };
  }
  let avert = '';
  if (d.cote && !auBordEau(x, y, n)) {
    if (strict) return { ok: false, raison: 'Se pose au bord de la mer (contre la plage) ou sur le fleuve' };
    avert = 'Loin de l\'eau : elle ne fournira rien (pose-la au bord de la mer ou sur le fleuve)';
  }
  // une mine se pose sur un gisement
  if (d.gisement && !PV.gisement(x, y)) {
    if (strict) return { ok: false, raison: 'Une mine se pose sur un gisement de minerai' };
    avert = 'Pas de gisement ici : la mine n\'extraira rien';
  }
  // on ne construit pas sur des arbres debout : il faut d'abord les couper
  const arbres = [];
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (PV.arbreEn(x + dx, y + dy)) arbres.push(idx(x + dx, y + dy));
  if (arbres.length) return { ok: false, raison: 'Des arbres gênent : il faut d\'abord les couper', arbres };
  const res = reseau();
  const departs = bordure(x, y, n);
  const valider = chemin => (resteUneSortie(x, y, n, chemin, res)
    ? { ok: true, route: chemin, avert }
    : { ok: false, raison: 'La ville serait enfermée : laisse de la place aux routes', route: chemin });
  // personne n'y habite ni n'y travaille : pas besoin de route
  if (d.sansRoute) return { ok: true, route: [], avert };
  // au bord d'une route du reseau : bon
  for (const [bx, by] of departs) if (PV.estRoute(bx, by) && res[idx(bx, by)]) return PV.routesAuto ? valider([]) : { ok: true, route: [], avert };
  // c'est le joueur qui trace les routes (le trace automatique ne sert plus
  // qu'a la ville de demonstration et aux tests) : sans route, il se pose
  // quand meme, a l'arret jusqu'a ce qu'une route le rejoigne
  if (!PV.routesAuto) return strict
    ? { ok: false, raison: 'Il faut une route juste à côté : trace-la avec l\'outil Routes', besoinRoute: true }
    : { ok: true, route: [], avert: avert || 'Pas encore relié : trace une route jusqu\'ici pour qu\'il fonctionne' };
  const chemin = tracer(x, y, n, departs, res, libreRoute);
  if (chemin) return valider(chemin);
  // la route passerait si on coupait quelques arbres : on le dit
  const aTravers = tracer(x, y, n, departs, res, libre);
  if (aTravers) {
    const gene = aTravers.filter(k => PV.arbreEn(k % M, (k / M) | 0));
    if (gene.length) return { ok: false, raison: 'Des arbres bloquent la route : il faut d\'abord les couper', arbres: gene };
  }
  return { ok: false, raison: 'Pas de place pour la route' };
};
// Batiments du bord de mer (pompe, station d'epuration) : pres de la cote, ils
// s'aimantent contre la plage, a la premiere rangee qui convient la plus proche
// du curseur (on n'a pas a viser le coin exact de leur emprise).
PV.ancrer = function (id, x, y) {
  const d = PV.DEF[id];
  if (!d || !d.cote) return { x, y };
  const n = d.size, haut = PV.PLAGE - n, bas = PV.MER - n;
  const bon = (px, py) => PV.planifier(id, px, py, true).ok;
  if (bon(x, y)) return { x, y };
  // pres du fleuve : glisse de cote jusque sur l'eau ou contre la berge
  const cf = PV.centreFleuve(y + n / 2);
  if (cf !== null && y < haut && Math.abs(x + n / 2 - cf) < n + 4) {
    const ecarts = [];
    for (let dx = -n - 3; dx <= n + 3; dx++) for (let dy = -1; dy <= 1; dy++) ecarts.push([dx, dy]);
    const surEau = (px, py) => emprise(px, py, n).some(([a, b]) => PV.fleuve(a, b));
    ecarts.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
    for (const [dx, dy] of ecarts) if (surEau(x + dx, y + dy) && bon(x + dx, y + dy)) return { x: x + dx, y: y + dy };
    for (const [dx, dy] of ecarts) if (bon(x + dx, y + dy)) return { x: x + dx, y: y + dy };
  }
  if (y < haut - 3 || y > PV.MER) return { x, y };
  const rangs = [];
  for (let r = haut; r <= bas; r++) rangs.push(r);
  rangs.sort((a, b) => Math.abs(a - y) - Math.abs(b - y) || a - b);
  for (const r of rangs) if (bon(x, r)) return { x, y: r };
  return { x, y: Math.max(haut, Math.min(bas, y)) };
};
// parcours en largeur sur les cases praticables (hors emprise) jusqu'au reseau
function tracer(x, y, n, departs, res, praticable) {
  const dans = (px, py) => px >= x && px < x + n && py >= y && py < y + n;
  const prec = new Int32Array(M * M).fill(-2);
  const file = [];
  for (const [bx, by] of departs) {
    if (praticable(bx, by) && !dans(bx, by) && prec[idx(bx, by)] === -2) { prec[idx(bx, by)] = -1; file.push(idx(bx, by)); }
  }
  for (let t = 0; t < file.length; t++) {
    const k = file[t], cx = k % M, cy = (k / M) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (PV.estRoute(nx, ny) && res[idx(nx, ny)]) {
        const chemin = [];
        for (let c = k; c !== -1; c = prec[c]) chemin.push(c);
        return chemin;
      }
      if (!praticable(nx, ny) || dans(nx, ny)) continue;
      const nk = idx(nx, ny);
      if (prec[nk] !== -2) continue;
      prec[nk] = k; file.push(nk);
    }
  }
  return null;
}

// Apres la pose, les routes doivent encore pouvoir atteindre assez de terrain
// libre (y compris les zones que la carte debloquera plus tard) : sinon la
// ville s'enferme elle-meme et plus rien ne peut se construire.
const ESPACE_MIN = 12;
function resteUneSortie(x, y, n, chemin, res) {
  const pris = new Set(chemin);
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) pris.add(idx(x + dx, y + dy));
  // les terrains pas encore achetes comptent : on pourra y construire plus tard
  const ouvert = (px, py) => PV.enZone(px, py) &&
    !occ[idx(px, py)] && !route[idx(px, py)] && !pris.has(idx(px, py));
  const voisins = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const vu = new Set(), file = [];
  const routes = S.routes.filter(k => res[k]).concat(chemin);
  for (const k of routes) {
    const rx = k % M, ry = (k / M) | 0;
    for (const [dx, dy] of voisins) {
      const nx = rx + dx, ny = ry + dy, nk = idx(nx, ny);
      if (ouvert(nx, ny) && !vu.has(nk)) { vu.add(nk); file.push(nk); }
    }
    if (vu.size >= ESPACE_MIN) return true;
  }
  for (let t = 0; t < file.length && vu.size < ESPACE_MIN; t++) {
    const k = file[t], cx = k % M, cy = (k / M) | 0;
    for (const [dx, dy] of voisins) {
      const nx = cx + dx, ny = cy + dy, nk = idx(nx, ny);
      if (ouvert(nx, ny) && !vu.has(nk)) { vu.add(nk); file.push(nk); }
    }
  }
  return vu.size >= ESPACE_MIN;
}

PV.desservi = function (b) {
  const d = PV.DEF[b.id];
  const il = PV.ileEn(b.x, b.y);
  if (il) return PV.navettes(il.id) > 0;          // sur une ile : il faut une navette
  if (d.sansRoute) return true;
  const res = reseau();
  return bordure(b.x, b.y, taille(b)).some(([x, y]) => PV.estRoute(x, y) && res[idx(x, y)]);
};
PV.compter = id => S.bats.filter(b => b.id === id).length;
PV.prix = id => EQ.prixConstruction(PV.DEF[id], PV.compter(id));
PV.debloque = id => (PV.DEF[id].exclusif ? !!(S.exclusifs && S.exclusifs[id]) : PV.DEF[id].debloc <= S.niveau && (!PV.DEF[id].debPop || (S.popMax || 0) >= PV.DEF[id].debPop));

PV.construire = function (id, x, y, strict) {
  const d = PV.DEF[id];
  if (!PV.debloque(id)) return { ok: false, raison: 'Débloqué au niveau ' + d.debloc };
  if (d.unique && PV.compter(id) > 0) return { ok: false, raison: PV.langue && PV.langue() !== 'fr' ? PV.t(d.nom) + ': ' + PV.t('un seul par ville') : 'Une seule ' + d.nom.toLowerCase() + ' par ville' };
  const prix = PV.prix(id);
  if (S.argent < prix) return { ok: false, raison: 'Pas assez d\'argent' };
  const plan = PV.planifier(id, x, y, strict);
  if (!plan.ok) return plan;
  S.argent -= prix;
  for (const k of plan.route) { S.routes.push(k); if (S.styleDefaut !== 'goudron') S.stylesRoute[k] = S.styleDefaut; }
  const now = Date.now();
  const duree = EQ.tempsConstruction(d, 1, PV.palier()) * 1000;
  S.bats.push({ id, x, y, niv: 0, invest: prix, chantier: { debut: now, fin: now + duree, vers: 1 }, taille: d.size, xpDonne: prix * EQ.xpDepense + 4 });
  reindexer();
  // option du menu : les panneaux solaires sur le toit des la construction
  if (PV.mode && PV.mode.toit && PV.toitPossible(S.bats[S.bats.length - 1])) PV.poserToit(S.bats[S.bats.length - 1]);
  gagnerXp(prix * EQ.xpDepense + 4);
  return { ok: true, route: plan.route, avert: plan.avert };
};

PV.prixAmelioration = b => EQ.prixAmelioration(PV.DEF[b.id], b.niv);
PV.ameliorer = function (b, gratuit) {
  if (b.chantier) return { ok: false, raison: 'Déjà en travaux' };
  if (b.niv >= PV.nivMax(b)) return { ok: false, raison: 'Niveau maximum atteint' };
  if (PV.evolueSeul(b.id)) return { ok: false, raison: 'Il évolue tout seul quand son quartier est agréable' };
  const prix = gratuit ? 0 : PV.prixAmelioration(b);
  if (S.argent < prix) return { ok: false, raison: 'Pas assez d\'argent' };
  S.argent -= prix;
  b.invest += prix;
  const now = Date.now();
  const duree = EQ.tempsConstruction(PV.DEF[b.id], b.niv + 1, PV.palier()) * 1000;
  b.chantier = { debut: now, fin: now + duree, vers: b.niv + 1 };
  const xp = (gratuit ? PV.prixAmelioration(b) : prix) * EQ.xpDepense;
  b.xpDonne = (b.xpDonne || 0) + xp;
  gagnerXp(xp);
  return { ok: true };
};
// ---------------------------------------------------------------- ameliorations gratuites
// tickets 🎟️ (gagnes dans les coffres) : une amelioration offerte chacun
PV.tickets = () => S.tickets || 0;
PV.ameliorerAvecTicket = function (b) {
  if (!PV.tickets()) return { ok: false, raison: 'Pas de ticket d\'amélioration' };
  const r = PV.ameliorer(b, true);
  if (r.ok) S.tickets--;
  return r;
};
// pub : ce batiment et deux autres du meme type ameliores d'un coup, offerts
PV.PUB_AMEL = { n: 3, attente: 3 * 60e3 };
PV.pubAmelPrete = () => !(S.pubAmel > Date.now());
PV.lotPubAmelioration = function (b) {
  const lot = [];
  if (!b.chantier && b.niv >= 1 && b.niv < PV.nivMax(b) && !PV.evolueSeul(b.id)) lot.push(b);
  for (const x of PV.ameliorables(b.id)) if (lot.length < PV.PUB_AMEL.n && x !== b) lot.push(x);
  return lot;
};
PV.ameliorerParPub = function (b) {
  if (!PV.pubAmelPrete()) return { n: 0, valeur: 0 };
  const lot = PV.lotPubAmelioration(b);
  let valeur = 0;
  for (const x of lot) { const p = PV.prixAmelioration(x); if (PV.ameliorer(x, true).ok) valeur += p; }
  S.pubAmel = Date.now() + PV.PUB_AMEL.attente;
  return { n: lot.length, valeur };
};
// Tout ameliorer : tous les batiments d'un type, du plus bas niveau au plus
// haut, tant que l'argent suit. Renvoie le nombre d'ameliorations lancees.
PV.ameliorables = id => (PV.evolueSeul(id) ? [] : S.bats.filter(b => b.id === id && b.niv >= 1 && b.niv < PV.nivMax(b) && !b.chantier).sort((a, b) => a.niv - b.niv));
PV.ameliorerTous = function (id) {
  let n = 0;
  for (const b of PV.ameliorables(id)) if (S.argent >= PV.prixAmelioration(b) && PV.ameliorer(b).ok) n++;
  return n;
};
PV.finirChantier = function (b) {
  if (!b.chantier) return;
  const neuf = b.niv === 0;
  b.niv = b.chantier.vers;
  b.chantier = null;
  auraCache = null;
  comptes = null;
  PV.notifier('chantier', b);
  // nouveau palier de collection atteint ?
  if (neuf && PV.DEF[b.id].inc && PV.SEUILS_COLLECTION.indexOf(compteFinis(b.id)) >= 0) {
    PV.notifier('collection', { id: b.id, seuil: compteFinis(b.id), mult: PV.bonusCollection(b.id) });
  }
  // une habitation neuve est vide : les habitants arrivent petit a petit par le tunnel
  if (neuf && PV.DEF[b.id].pop) b.hab = b.hab || 0;
  if (PV.invaliderServices) PV.invaliderServices();
};

// Deplacer un batiment : memes regles que pour le poser (place libre, terrain a
// soi, acces a la route), sans compter sa propre place. Gratuit, sauf la route
// a tracer. Il garde son niveau, ses habitants et ce qu'on y a investi.
function sansLui(b, f) {
  const i = S.bats.indexOf(b);
  if (i < 0) return f();                      // (batiment disparu entre-temps : rien a retirer)
  S.bats.splice(i, 1); reindexer();
  try { return f(); } finally { S.bats.splice(i, 0, b); reindexer(); }
}
PV.planDeplacement = function (b, x, y) {
  if (!b || S.bats.indexOf(b) < 0) return { ok: false, raison: 'Ce bâtiment n\'existe plus' };
  if (b.id === 'mairie') return { ok: false, raison: 'La mairie reste à sa place' };
  if (b.x === x && b.y === y) return { ok: false, raison: 'Il est déjà là' };
  const p = sansLui(b, () => PV.planifier(b.id, x, y));
  if (p.ok && S.argent < p.route.length * EQ.prixRoute) return { ok: false, raison: 'Pas assez d\'argent pour la route', route: p.route };
  return p;
};
PV.deplacer = function (b, x, y) {
  const p = PV.planDeplacement(b, x, y);
  if (!p.ok) return p;
  const prix = p.route.length * EQ.prixRoute;
  S.argent -= prix;
  for (const k of p.route) { S.routes.push(k); if (S.styleDefaut !== 'goudron') S.stylesRoute[k] = S.styleDefaut; }
  b.x = x; b.y = y; b.taille = PV.DEF[b.id].size;
  reindexer();
  if (PV.invaliderServices) PV.invaliderServices();
  return { ok: true, prix, route: p.route };
};

// Deplacer tout un quartier (outil Selection) : les batiments entierement dans
// la zone, ses routes, lignes et tuyaux glissent ensemble de (dx, dy). Gratuit,
// comme pour un seul batiment. La mairie, la route nationale et ce qui est sur
// une ile restent a leur place ; un batiment a cheval sur le bord aussi.
function groupeQuartier(z) {
  const cases = PV.casesZone(z), dedans = new Set(cases);
  const bats = PV.batimentsZone(z).filter(b => {
    if (PV.ileEn(b.x, b.y)) return false;
    const n = taille(b);
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (!dedans.has(idx(b.x + dx, b.y + dy))) return false;
    return true;
  });
  const routes = PV.routesZone(z).filter(k => !PV.ileEn(k % M, (k / M) | 0));
  const reseaux = {};
  for (const t of ['lignes', 'eau', 'egout']) reseaux[t] = cases.filter(k => S[t] && S[t][k]);
  return { bats, routes, reseaux, restent: PV.batimentsZone(z).length - bats.length };
}
PV.planQuartier = function (z, dx, dy) {
  const gr = groupeQuartier(z);
  const r = { ok: false, bats: gr.bats.length, routes: gr.routes.length, restent: gr.restent, cases: [], mauvaises: [] };
  if (!gr.bats.length && !gr.routes.length) { r.raison = 'Rien à déplacer dans cette zone'; return r; }
  if (!dx && !dy) { r.raison = 'Il est déjà là'; return r; }
  // on verifie la nouvelle place sans le quartier lui-meme
  const bats0 = S.bats, routes0 = S.routes, partent = new Set(gr.bats), routesPartent = new Set(gr.routes);
  const lignesPartent = new Set(gr.reseaux.lignes);
  S.bats = bats0.filter(b => !partent.has(b)); S.routes = routes0.filter(k => !routesPartent.has(k)); reindexer();
  try {
    let raison = '';
    const refus = (k, txt) => { r.mauvaises.push(k); raison = raison || txt; };
    const hors = (x, y) => (PV.enZone(x, y) || PV.surPlage(x, y) ? 'Terrain pas encore acheté' : 'Hors de la ville (montagnes ou mer)');
    for (const b of gr.bats) {
      const d = PV.DEF[b.id], n = taille(b);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = b.x + i + dx, y = b.y + j + dy, k = idx(x, y);
        r.cases.push(k);
        if (x < 0 || y < 0 || x >= M || y >= M || !PV.dansCarte(x, y)) { refus(k, hors(x, y)); continue; }
        if (PV.ileEn(x, y)) { refus(k, 'Pas sur une île'); continue; }
        const eau = PV.fleuve(x, y);
        if ((eau && !d.cote) || (!eau && !d.cote && PV.berge(x, y))) { refus(k, 'Pas dans le fleuve'); continue; }
        if (occ[k] || route[k] || PV.pylone(x, y)) { refus(k, 'Emplacement occupé'); continue; }
        if (PV.arbreEn(x, y)) { refus(k, 'Des arbres gênent : il faut d\'abord les couper'); continue; }
      }
    }
    for (const k0 of gr.routes) {
      const x = k0 % M + dx, y = ((k0 / M) | 0) + dy, k = idx(x, y);
      r.cases.push(k);
      if (x < 0 || y < 0 || x >= M || y >= M || !PV.dansCarte(x, y)) { refus(k, hors(x, y)); continue; }
      if (PV.ileEn(x, y)) { refus(k, 'Pas sur une île'); continue; }
      if (occ[k] || PV.pylone(x, y)) { refus(k, 'Emplacement occupé'); continue; }
      if (!route[k] && PV.arbreEn(x, y)) refus(k, 'Des arbres gênent : il faut d\'abord les couper');
    }
    for (const t of ['lignes', 'eau', 'egout']) for (const k0 of gr.reseaux[t]) {
      const x = k0 % M + dx, y = ((k0 / M) | 0) + dy;
      if (x < 0 || y < 0 || x >= M || y >= M || !PV.enZone(x, y)) refus(idx(Math.max(0, Math.min(M - 1, x)), Math.max(0, Math.min(M - 1, y))), 'Hors de la ville (montagnes ou mer)');
    }
    r.ok = !r.mauvaises.length;
    if (!r.ok) r.raison = raison;
  } finally { S.bats = bats0; S.routes = routes0; reindexer(); }
  return r;
};
PV.deplacerQuartier = function (z, dx, dy) {
  const p = PV.planQuartier(z, dx, dy);
  if (!p.ok) return p;
  const gr = groupeQuartier(z), dec = k => idx(k % M + dx, ((k / M) | 0) + dy);
  for (const b of gr.bats) { b.x += dx; b.y += dy; }
  // routes : on enleve les anciennes cases puis on pose les nouvelles (style et rond-point suivent)
  const partent = new Set(gr.routes), styles = {}, ronds = {}, grands = {};
  for (const k of gr.routes) {
    if (S.stylesRoute[k]) { styles[dec(k)] = S.stylesRoute[k]; delete S.stylesRoute[k]; }
    if (S.rondsPoints && S.rondsPoints[k]) { ronds[dec(k)] = 1; delete S.rondsPoints[k]; }
    if (S.grandsRonds && S.grandsRonds[k]) { grands[dec(k)] = 1; delete S.grandsRonds[k]; }
  }
  if (Object.keys(grands).length) Object.assign(S.grandsRonds || (S.grandsRonds = {}), grands);
  S.routes = S.routes.filter(k => !partent.has(k));
  const deja = new Set(S.routes);
  for (const k of gr.routes) { const n = dec(k); if (!deja.has(n)) { S.routes.push(n); deja.add(n); } }
  Object.assign(S.stylesRoute, styles);
  if (Object.keys(ronds).length) Object.assign(S.rondsPoints || (S.rondsPoints = {}), ronds);
  // lignes et tuyaux
  for (const t of ['lignes', 'eau', 'egout']) {
    const v = {};
    for (const k of gr.reseaux[t]) { v[dec(k)] = S[t][k]; delete S[t][k]; }
    Object.assign(S[t], v);
  }
  reindexer();
  elecCache = null; caches.eau = caches.egouts = null;
  versionRoutes++; versionLignes++;
  if (PV.invaliderServices) PV.invaliderServices();
  if (PV.bouger) PV.bouger();
  return p;
};

PV.demolir = function (b) {
  if (b.id === 'mairie') return { ok: false, raison: 'La mairie ne se démolit pas' };
  const i = S.bats.indexOf(b);
  if (i < 0) return { ok: false, raison: 'Bâtiment introuvable' };
  const rendu = Math.round(b.invest * 0.5);
  S.argent += rendu;
  // (l'xp peut passer sous zero : il faudra la regagner pour le niveau suivant)
  if (b.xpDonne) S.xp -= b.xpDonne * (PV.multXp ? PV.multXp() : 1);
  S.bats.splice(i, 1);
  if (PV.oublierDegats) PV.oublierDegats(b);
  reindexer();
  return { ok: true, rendu };
};

// ---------------------------------------------------------------- cote : partage et fusion
// Pompes et stations au bord de l'eau : collees les unes aux autres, elles se
// partagent l'eau (15 % de moins par voisine, 45 % au plus). Deux petites
// voisines peuvent devenir une grande (fusion) : au total un peu plus cher que
// de construire la grande, mais la fusion seule coute moins qu'une grande de plus.
PV.voisinsCote = function (b) {
  const n = taille(b), vus = [];
  for (let y = b.y - 1; y <= b.y + n; y++) for (let x = b.x - 1; x <= b.x + n; x++) {
    if ((x >= b.x && x < b.x + n && y >= b.y && y < b.y + n) || x < 0 || y < 0 || x >= M || y >= M) continue;
    const i = occ[idx(x, y)], o = i && S.bats[i - 1];
    if (o && o !== b && PV.DEF[o.id].cote && vus.indexOf(o) < 0) vus.push(o);
  }
  return vus;
};
PV.PARTAGE_COTE = 0.15;
PV.partageCote = b => Math.max(0.55, 1 - PV.PARTAGE_COTE * PV.voisinsCote(b).length);
PV.FUSIONS = { pompe: 'station_pompage', epuration: 'traitement' };
const cleService = d => Object.keys(d.service)[0];
let fusionCache = null;
PV.fusion = function (b) {
  const cible = PV.FUSIONS[b.id];
  if (!cible || b.niv < 1 || b.chantier) return null;
  const sig = S.bats.length + '|' + S.routes.length + '|' + Math.floor(S.argent > 0 ? Math.log10(S.argent + 1) * 4 : 0) + '|' + b.niv;
  if (fusionCache && fusionCache.b === b && fusionCache.sig === sig && performance.now() - fusionCache.t < 3000) return fusionCache.r;
  let r = null;
  const autres = PV.voisinsCote(b).filter(o => o.id === b.id && o.niv >= 1 && !o.chantier);
  if (autres.length) {
    const D = PV.DEF[cible], k = cleService(D), d0 = PV.DEF[b.id];
    if (!PV.debloque(cible)) r = { ok: false, raison: '🔒 Fusion débloquée à ' + PV.fmt(D.debPop) + ' habitants', cible };
    for (const autre of r ? [] : autres) {
      const place = placeFusion(b, autre, cible);
      if (!place) continue;
      // niveau de la grande : au moins autant d'eau que les deux petites
      const avant = d0.service[k] * (EQ.services.multNiveau(b.niv) + EQ.services.multNiveau(autre.niv));
      let niv = 1;
      while (niv < PV.NIV_MAX_SERVICE && D.service[k] * EQ.services.multNiveau(niv) < avant) niv++;
      // valeur d'une grande neuve de ce niveau
      let valeur = PV.prix(cible);
      for (let n = 1; n < niv; n++) valeur += EQ.prixAmelioration(D, n);
      const deja = (b.invest || 0) + (autre.invest || 0);
      const prix = Math.round(Math.max(0.15 * valeur, Math.min(0.95 * valeur, 1.05 * valeur - deja)));
      r = { ok: true, autre, cible, x: place.x, y: place.y, route: place.route, niv, prix, valeur, avant, apres: D.service[k] * EQ.services.multNiveau(niv) };
      break;
    }
    if (!r) r = { ok: false, raison: 'Pas de fusion ici : il faut un carré libre de 2 × 2 au bord de l\'eau qui recouvre les deux (pas de route juste derrière)', cible };
  }
  fusionCache = { b, sig, r, t: performance.now() };
  return r;
};
// une place pour la grande qui recouvre les deux petites (on les enleve le temps de chercher)
function placeFusion(a, c, cible) {
  const n = PV.DEF[cible].size, ta = taille(a), tc = taille(c);
  const couvre = (sx, sy, o, t) => sx < o.x + t && sx + n > o.x && sy < o.y + t && sy + n > o.y;
  const garde = S.bats;
  S.bats = garde.filter(o => o !== a && o !== c); reindexer();
  let mieux = null;
  try {
    for (let sy = Math.min(a.y, c.y) - n + 1; sy <= Math.max(a.y + ta, c.y + tc) - 1; sy++)
      for (let sx = Math.min(a.x, c.x) - n + 1; sx <= Math.max(a.x + ta, c.x + tc) - 1; sx++) {
        if (!couvre(sx, sy, a, ta) || !couvre(sx, sy, c, tc)) continue;
        const p = PV.planifier(cible, sx, sy, true);
        if (p.ok && (!mieux || p.route.length < mieux.route.length)) mieux = { x: sx, y: sy, route: p.route };
      }
  } finally { S.bats = garde; reindexer(); }
  return mieux;
}
PV.fusionner = function (b) {
  const f = PV.fusion(b);
  fusionCache = null;
  if (!f) return { ok: false, raison: 'Pas de voisine du même type à fusionner' };
  if (!f.ok) return f;
  if (S.argent < f.prix) return { ok: false, raison: 'Pas assez d\'argent' };
  const D = PV.DEF[f.cible], now = Date.now(), a = b, c = f.autre;
  S.argent -= f.prix;
  S.bats = S.bats.filter(o => o !== a && o !== c);
  if (PV.oublierDegats) { PV.oublierDegats(a); PV.oublierDegats(c); }
  for (const k of f.route) { S.routes.push(k); if (S.styleDefaut !== 'goudron') S.stylesRoute[k] = S.styleDefaut; }
  const xp = f.prix * EQ.xpDepense;
  const duree = EQ.tempsConstruction(D, 1, PV.palier()) * 1000;
  const nb = { id: f.cible, x: f.x, y: f.y, niv: 0, invest: (a.invest || 0) + (c.invest || 0) + f.prix, taille: D.size,
    chantier: { debut: now, fin: now + duree, vers: f.niv }, xpDonne: (a.xpDonne || 0) + (c.xpDonne || 0) + xp };
  S.bats.push(nb);
  reindexer();
  gagnerXp(xp);
  depCache = null;
  if (PV.invaliderServices) PV.invaliderServices();
  if (PV.invaliderProductions) PV.invaliderProductions();
  return { ok: true, bat: nb, prix: f.prix, niv: f.niv };
};

// une route ne s'enleve que si tous les batiments restent desservis
PV.demolirRoute = function (x, y) {
  const k = idx(x, y);
  if (!route[k]) return { ok: false, raison: 'Pas de route ici' };
  if (ROUTES_FIXES.has(k)) return { ok: false, raison: 'La route nationale ne se démolit pas' };
  route[k] = 0; reseauCache = null; auraCache = null;
  S.routes.splice(S.routes.indexOf(k), 1);
  delete S.stylesRoute[k];
  elecCache = null;
  versionRoutes++;
  return { ok: true };
};

// ---------------------------------------------------------------- reseau electrique
// Toute route reliee a la mairie porte l'electricite. Les lignes prolongent ce
// reseau ; il est raccorde a la grande ligne si une ligne haute tension (aerienne
// ou enterree) la touche. Une ligne basse tension ne suffit pas.
let elecCache = null, versionLignes = 0;
PV.versionLignes = () => versionLignes;
PV.ligneEn = (x, y) => (x < 0 || y < 0 || x >= M || y >= M ? null : (S.lignes && S.lignes[idx(x, y)]) || null);
function reseauElec() {
  if (elecCache) return elecCache;
  const res = reseau(), grille = new Uint8Array(M * M), file = [];
  for (const k of S.routes) if (res[k]) { grille[k] = 1; file.push(k); }
  let region = false;
  for (let t = 0; t < file.length; t++) {
    const k = file[t], x = k % M, y = (k / M) | 0, l = S.lignes[k];
    // une ligne haute tension qui touche la grande ligne : raccordement
    if ((l === 'ht' || l === 'sout') && (PV.sousLigneRegionale(x, y) || PV.sousLigneRegionale(x, y - 1) || PV.sousLigneRegionale(x, y + 1))) region = true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= M || ny >= M) continue;
      const nk = idx(nx, ny);
      if (grille[nk]) continue;
      if (S.lignes[nk] || route[nk]) { grille[nk] = 1; file.push(nk); }
    }
  }
  return (elecCache = { grille, region });
}
PV.reseauElec = reseauElec;
PV.raccordeRegion = () => reseauElec().region;
// eau et egouts : toutes les routes reliees, prolongees par les tuyaux du bon type
const caches = { eau: null, egouts: null };
function reseauTuyaux(service) {
  if (caches[service]) return caches[service];
  const t = PV.TUYAUX.find(x => x.service === service), carte = S[t.id] || {};
  const res = reseau(), grille = new Uint8Array(M * M), file = [];
  for (const k of S.routes) if (res[k]) { grille[k] = 1; file.push(k); }
  for (let i = 0; i < file.length; i++) {
    const k = file[i], x = k % M, y = (k / M) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= M || ny >= M) continue;
      const nk = idx(nx, ny);
      if (!grille[nk] && (carte[nk] || route[nk])) { grille[nk] = 1; file.push(nk); }
    }
  }
  return (caches[service] = grille);
}
// un batiment est relie a un reseau (elec, eau, egouts) s'il le touche
PV.raccorde = function (b, service) {
  if (PV.ileEn(b.x, b.y)) return true;            // les iles ont leurs propres installations
  if (service === 'elec') return PV.raccordeElec(b);
  const g = reseauTuyaux(service), n = taille(b);
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (g[idx(b.x + dx, b.y + dy)]) return true;
  for (const [x, y] of bordure(b.x, b.y, n)) if (x >= 0 && y >= 0 && x < M && y < M && g[idx(x, y)]) return true;
  return false;
};
// canalisations et egouts : sous terre, on peut construire dessus ; les routes en portent deja
PV.planTuyau = function (liste, type) {
  const def = PV.TUYAUX.find(t => t.id === type);
  if (!def) return { ok: false, raison: 'Type inconnu' };
  const cases = [];
  for (const k of liste) {
    const x = k % M, y = (k / M) | 0;
    if (route[k] || (S[type] && S[type][k]) || cases.indexOf(k) >= 0) continue;
    // sous terre : on peut passer sous les terrains pas encore achetes
    if (!PV.enZone(x, y)) return { ok: false, raison: 'Impossible dans les montagnes' };
    cases.push(k);
  }
  if (!cases.length) return { ok: false, raison: 'Rien à poser ici' };
  return { ok: true, cases, prix: cases.length * def.prix };
};
PV.tracerTuyau = function (liste, type) {
  const p = PV.planTuyau(liste, type);
  if (!p.ok) return p;
  if (S.argent < p.prix) return { ok: false, raison: 'Pas assez d\'argent (' + PV.fmt(p.prix) + ' 💰)' };
  S.argent -= p.prix;
  if (!S[type]) S[type] = {};
  for (const k of p.cases) S[type][k] = 1;
  caches.eau = caches.egouts = null; versionLignes++;
  if (PV.invaliderServices) PV.invaliderServices();
  return { ok: true, n: p.cases.length, prix: p.prix };
};
PV.effacerTuyauxZone = function (z) {
  let n = 0;
  for (const k of PV.casesZone(z)) for (const t of ['eau', 'egout']) if (S[t] && S[t][k]) { delete S[t][k]; n++; }
  if (n) { caches.eau = caches.egouts = null; versionLignes++; if (PV.invaliderServices) PV.invaliderServices(); }
  return n;
};
// un batiment est raccorde s'il touche le reseau (route reliee ou ligne)
PV.raccordeElec = function (b) {
  if (PV.ileEn(b.x, b.y)) return true;
  const g = reseauElec().grille, n = taille(b);
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (g[idx(b.x + dx, b.y + dy)]) return true;
  for (const [x, y] of bordure(b.x, b.y, n)) if (x >= 0 && y >= 0 && x < M && y < M && g[idx(x, y)]) return true;
  return false;
};
// trace d'une ligne : terrains a soi, ni batiment ni pylone ; les routes portent deja le courant
PV.planLigne = function (liste, type) {
  const def = PV.LIGNES.find(l => l.id === type);
  if (!def) return { ok: false, raison: 'Type de ligne inconnu' };
  const cases = [];
  for (const k of liste) {
    const x = k % M, y = (k / M) | 0;
    if (route[k] || S.lignes[k] === type || cases.indexOf(k) >= 0) continue;
    // une ligne peut traverser les terrains pas encore achetes (pour rejoindre la grande ligne)
    if (!PV.enZone(x, y)) return { ok: false, raison: 'Impossible dans les montagnes' };
    // (sous un batiment, la ligne passe enterree : rien ne se voit, le courant passe)
    if (PV.pylone(x, y)) return { ok: false, raison: 'Un pylône de la grande ligne est là' };
    cases.push(k);
  }
  if (!cases.length) return { ok: false, raison: 'Rien à poser ici' };
  return { ok: true, cases, prix: cases.length * def.prix };
};
PV.tracerLigne = function (liste, type) {
  if (type === 'sout' && !PV.avantage('sout')) return { ok: false, raison: '🔒 Lignes enterrées débloquées au palier ' + PV.nomPalier(PV.palierAvantage('sout')) };
  const p = PV.planLigne(liste, type);
  if (!p.ok) return p;
  if (S.argent < p.prix) return { ok: false, raison: 'Pas assez d\'argent (' + PV.fmt(p.prix) + ' 💰)' };
  S.argent -= p.prix;
  for (const k of p.cases) S.lignes[k] = type;
  elecCache = null; versionLignes++;
  if (PV.invaliderServices) PV.invaliderServices();
  return { ok: true, n: p.cases.length, prix: p.prix };
};
// Raccordement automatique : une ligne (ou un tuyau) qui ne touche pas le
// reseau est prolonge par le plus court chemin (16 cases au plus)
// jusqu'a une route ou une ligne du meme reseau.
PV.completerReseau = function (liste, type) {
  if (!liste.length) return liste;
  const tuyau = type === 'eau' || type === 'egout';
  const dansReseau = k => route[k] === 1 || (tuyau ? !!(S[type] && S[type][k]) : !!S.lignes[k]);
  const voisins = k => { const x = k % M, y = (k / M) | 0, out = []; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < M && ny < M) out.push(idx(nx, ny)); } return out; };
  // toute la ligne touche deja le reseau quelque part : rien a ajouter
  if (liste.some(k => dansReseau(k) || voisins(k).some(dansReseau))) return liste;
  // recherche en largeur depuis toutes les cases de la ligne a la fois : le
  // raccord le plus court, d'ou qu'il parte
  const prec = new Map(), dist = new Map(), file = [];
  for (const k of liste) { prec.set(k, -1); dist.set(k, 0); file.push(k); }
  for (let i = 0; i < file.length; i++) {
    const k = file[i];
    if (dist.get(k) >= 16) continue;
    for (const n of voisins(k)) {
      if (prec.has(n)) continue;
      const x = n % M, y = (n / M) | 0;
      if (dansReseau(n)) { const ch = []; for (let c = k; prec.get(c) !== -1; c = prec.get(c)) ch.push(c); return liste.concat(ch.reverse()); }
      // (les tuyaux passent sous les batiments, pas les lignes aeriennes)
      if (!PV.enZone(x, y) || (!tuyau && (occ[n] || PV.pylone(x, y)))) continue;
      prec.set(n, k); dist.set(n, dist.get(k) + 1); file.push(n);
    }
  }
  return liste;
};
// points ou une ligne (ou un tuyau) se branche : sur le reseau (route, ligne du
// meme type) ou sur un batiment ; [x, y, x voisin, y voisin, 'reseau' | 'batiment']
PV.pointsRaccord = function (liste, type) {
  const tuyau = type === 'eau' || type === 'egout', pris = new Set(liste), out = [], vus = new Set();
  const dansReseau = k => route[k] === 1 || (tuyau ? !!(S[type] && S[type][k]) : !!S.lignes[k]);
  for (const k of liste) {
    const x = k % M, y = (k / M) | 0;
    // la ligne passe par une route : branchee la ou elle en sort
    if (route[k]) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = idx(x + dx, y + dy);
        if (pris.has(n) && !route[n] && !vus.has(n + ',' + k)) { vus.add(k + ',' + n); out.push([x, y, x + dx, y + dy, 'reseau']); }
      }
      continue;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= M || ny >= M) continue;
      const n = idx(nx, ny);
      if (pris.has(n) && !route[n]) continue;
      const quoi = dansReseau(n) ? 'reseau' : occ[n] ? 'batiment' : null;
      // un seul point par batiment
      const cle = quoi === 'batiment' ? 'b' + occ[n] : k + ',' + n;
      if (!quoi || vus.has(cle)) continue;
      vus.add(cle); out.push([x, y, nx, ny, quoi]);
    }
  }
  return out;
};
// grands ronds-points (2 x 2) : quatre cases de route en carre (croisement de
// rues doubles), un grand ilot au milieu, on tourne autour dans un seul sens.
// Cle : la case en haut a gauche du carre.
PV.PRIX_GRAND_ROND = PV.PRIX_ROND_POINT * 3;
const carreRoute = (x0, y0) => PV.estRoute(x0, y0) && PV.estRoute(x0 + 1, y0) && PV.estRoute(x0, y0 + 1) && PV.estRoute(x0 + 1, y0 + 1);
PV.grandRondEn = function (x, y) {
  const g = S.grandsRonds;
  if (!g) return null;
  for (let y0 = y - 1; y0 <= y; y0++) for (let x0 = x - 1; x0 <= x; x0++)
    if (x0 >= 0 && y0 >= 0 && g[idx(x0, y0)] && carreRoute(x0, y0)) return { x0, y0, k: idx(x0, y0) };
  return null;
};
// case suivante dans l'anneau (sens inverse des aiguilles d'une montre a l'ecran,
// comme les petits ronds-points) : bas-droite -> haut-droite -> haut-gauche -> bas-gauche
PV.anneauSuivant = function (k) {
  const x = k % M, y = (k / M) | 0, g = PV.grandRondEn(x, y);
  if (!g) return -1;
  const bx = x - g.x0, by = y - g.y0;
  const [nx, ny] = bx === 1 && by === 1 ? [1, 0] : bx === 1 ? [0, 0] : by === 0 ? [0, 1] : [1, 1];
  return idx(g.x0 + nx, g.y0 + ny);
};
PV.poserGrandRond = function (x, y, basculer) {
  if (!S.grandsRonds) S.grandsRonds = {};
  const deja = PV.grandRondEn(x, y);
  if (deja) {
    if (!basculer) return { ok: false, raison: 'Il y a déjà un grand rond-point ici' };
    delete S.grandsRonds[deja.k]; versionRoutes++;
    return { ok: true, retire: true };
  }
  let mieux = null, bras = -1;
  for (let y0 = y - 1; y0 <= y; y0++) for (let x0 = x - 1; x0 <= x; x0++) {
    if (x0 < 0 || y0 < 0 || x0 + 1 >= M || y0 + 1 >= M || !carreRoute(x0, y0)) continue;
    if ([[x0, y0], [x0 + 1, y0], [x0, y0 + 1], [x0 + 1, y0 + 1]].some(([cx, cy]) => PV.grandRondEn(cx, cy))) continue;
    let n = 0;
    for (const [cx, cy] of bordure(x0, y0, 2)) if (PV.estRoute(cx, cy)) n++;
    if (n > bras) { bras = n; mieux = { x0, y0 }; }
  }
  if (!mieux) return { ok: false, raison: 'Un grand rond-point se pose sur un carré de 2 × 2 cases de route (croisement de rues doubles)' };
  if (bras < 2) return { ok: false, raison: 'Il faut au moins 2 routes qui arrivent sur le carré' };
  if (S.argent < PV.PRIX_GRAND_ROND) return { ok: false, raison: 'Pas assez d\'argent (' + PV.fmt(PV.PRIX_GRAND_ROND) + ' 💰)' };
  S.argent -= PV.PRIX_GRAND_ROND;
  for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (S.rondsPoints) delete S.rondsPoints[idx(mieux.x0 + cx, mieux.y0 + cy)];
  S.grandsRonds[idx(mieux.x0, mieux.y0)] = 1; versionRoutes++;
  return { ok: true, prix: PV.PRIX_GRAND_ROND, x0: mieux.x0, y0: mieux.y0 };
};
// ronds-points : sur un carrefour (3 ou 4 branches)
PV.estRondPoint = function (x, y) {
  if (!S.rondsPoints || !S.rondsPoints[idx(x, y)] || !PV.estRoute(x, y)) return false;
  if (S.grandsRonds && PV.grandRondEn(x, y)) return false;
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (PV.estRoute(x + dx, y + dy)) n++;
  return n >= 3;
};
PV.poserRondPoint = function (x, y, basculer) {
  const k = idx(x, y);
  if (!S.rondsPoints) S.rondsPoints = {};
  if (S.rondsPoints[k] && PV.estRondPoint(x, y)) {
    if (!basculer) return { ok: false, raison: 'Il y a déjà un rond-point ici' };
    delete S.rondsPoints[k]; versionRoutes++;
    return { ok: true, retire: true };
  }
  if (!PV.estRoute(x, y)) return { ok: false, raison: 'Un rond-point se pose sur une route' };
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (PV.estRoute(x + dx, y + dy)) n++;
  if (n < 3) return { ok: false, raison: 'Un rond-point se pose sur un carrefour (3 ou 4 routes)' };
  if (S.argent < PV.PRIX_ROND_POINT) return { ok: false, raison: 'Pas assez d\'argent (' + PV.fmt(PV.PRIX_ROND_POINT) + ' 💰)' };
  S.argent -= PV.PRIX_ROND_POINT;
  S.rondsPoints[k] = 1; versionRoutes++;
  return { ok: true, prix: PV.PRIX_ROND_POINT };
};
PV.lignesZone = z => PV.casesZone(z).filter(k => S.lignes[k]);
PV.effacerLignesZone = function (z) {
  const l = PV.lignesZone(z);
  for (const k of l) delete S.lignes[k];
  if (l.length) { elecCache = null; versionLignes++; if (PV.invaliderServices) PV.invaliderServices(); }
  return l.length;
};
PV.entretienLignes = function () {
  let t = 0;
  for (const k in S.lignes) t += PV.LIGNES.find(l => l.id === S.lignes[k]).entretien;
  for (const tu of PV.TUYAUX) t += Object.keys(S[tu.id] || {}).length * tu.entretien;
  return t;
};

// ---------------------------------------------------------------- routes a la main
let versionRoutes = 0;                 // change a chaque retouche (pour redessiner le sol)
PV.versionRoutes = () => versionRoutes;
PV.styleRoute = (x, y) => (S.stylesRoute && S.stylesRoute[idx(x, y)]) || 'goudron';
// chemin en L d'une case a l'autre : d'abord le long de x, puis de y
PV.cheminRoute = function (x0, y0, x1, y1) {
  const out = [];
  const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
  for (let x = x0; ; x += sx) { out.push(idx(x, y0)); if (x === x1) break; }
  if (y1 !== y0) for (let y = y0 + sy; ; y += sy) { out.push(idx(x1, y)); if (y === y1) break; }
  return out;
};
// qualite des routes : en tracant par-dessus une route existante, la meilleure
// des deux reste (une moins bonne ne la degrade pas et n'empeche pas le trace)
PV.RANG_ROUTE = { terre: 0, paves: 1, goudron: 2, avenue: 3, double: 4 };
// verifie un trace : cases achetees, libres, sans arbre debout ; les routes
// existantes moins bonnes sont ameliorees (au prix d'une route neuve)
PV.planRoute = function (liste, style) {
  const nouvelles = [], arbres = [], ameliorees = [];
  const st = style || S.styleDefaut || 'goudron', rang = PV.RANG_ROUTE[st] || 0;
  for (const k of liste) {
    if (route[k]) {
      if (ameliorees.indexOf(k) < 0 && (PV.RANG_ROUTE[PV.styleRoute(k % M, (k / M) | 0)] || 0) < rang) ameliorees.push(k);
      continue;
    }
    if (nouvelles.indexOf(k) >= 0) continue;
    const x = k % M, y = (k / M) | 0;
    if (!PV.dansCarte(x, y)) return { ok: false, raison: PV.enZone(x, y) ? 'Le tracé passe sur un terrain pas encore acheté' : 'Impossible dans les montagnes' };
    if (occ[k]) return { ok: false, raison: 'Un bâtiment est sur le chemin' };
    if (PV.pylone(x, y)) return { ok: false, raison: 'Un pylône de la grande ligne est là' };
    if (PV.arbreEn(x, y)) arbres.push(k);
    nouvelles.push(k);
  }
  if (arbres.length) return { ok: false, raison: 'Des arbres gênent : il faut d\'abord les couper', arbres, nouvelles };
  if (!nouvelles.length && !ameliorees.length) return { ok: false, raison: 'La route existe déjà (aussi bonne ou meilleure)', nouvelles, ameliorees };
  const ponts = nouvelles.filter(k => masqueFleuve[k]).length;
  return { ok: true, nouvelles, ameliorees, ponts, prix: (nouvelles.length + ameliorees.length + ponts * (PV.PRIX_PONT - 1)) * PV.prixStyle(st) };
};
// quadrillage : le tour de la zone et une route toutes les PAS cases, en
// sautant ce qui est deja route ou batiment
PV.casesQuadrillage = function (z) {
  const [a, b, c, d] = bornes(z), pas = PV.PAS_QUADRILLAGE, out = [];
  for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) {
    if (x < 0 || y < 0 || x >= M || y >= M) continue;
    const bord = x === a || x === c || y === b || y === d;
    if (!bord && (x - a) % pas && (y - b) % pas) continue;
    const k = idx(x, y);
    if (!occ[k]) out.push(k);              // les routes deja la : ameliorees si besoin
  }
  return out;
};
PV.tracerRoute = function (liste, style) {
  style = PV.STYLES_ROUTE.some(s => s.id === style) ? style : (S.styleDefaut || 'goudron');
  if (!PV.styleDispo(style)) return { ok: false, raison: '🔒 Débloqué au palier ' + PV.nomPalier(PV.palierAvantage(style)) };
  const p = PV.planRoute(liste, style);
  if (!p.ok) return p;
  if (S.argent < p.prix) return { ok: false, raison: 'Pas assez d\'argent (' + PV.fmt(p.prix) + ' 💰)' };
  S.argent -= p.prix;
  for (const k of p.nouvelles) { S.routes.push(k); if (style !== 'goudron') S.stylesRoute[k] = style; }
  for (const k of p.ameliorees) { if (style === 'goudron') delete S.stylesRoute[k]; else S.stylesRoute[k] = style; }
  reindexer();
  versionRoutes++;
  return { ok: true, n: p.nouvelles.length, ameliorees: p.ameliorees.length, ponts: p.ponts, prix: p.prix };
};
// change le style des cases de route de la liste (toutes si liste absente)
PV.peindreRoutes = function (liste, style) {
  PV.peintureManque = false;
  if (!PV.STYLES_ROUTE.some(s => s.id === style) || !PV.styleDispo(style)) return 0;
  // (vers un style plus cher, on paie la difference par case : sinon poser de la
  // terre battue puis la repeindre en avenue revenait presque gratuit)
  let n = 0;
  for (const k of liste || S.routes) {
    const avant = PV.styleRoute(k % M, (k / M) | 0);
    if (!route[k] || avant === style) continue;
    const surcout = Math.max(0, PV.prixStyle(style) - PV.prixStyle(avant));
    if (S.argent < surcout) { PV.peintureManque = true; continue; }
    S.argent -= surcout;
    if (style === 'goudron') delete S.stylesRoute[k]; else S.stylesRoute[k] = style;
    n++;
  }
  if (!liste) S.styleDefaut = style;   // les prochaines routes auront ce style
  if (n) versionRoutes++;
  return n;
};

// ---------------------------------------------------------------- zones
// z = { x0, y0, x1, y1 } (cases incluses, coins dans n'importe quel ordre)
const bornes = z => [Math.min(z.x0, z.x1), Math.min(z.y0, z.y1), Math.max(z.x0, z.x1), Math.max(z.y0, z.y1)];
PV.casesZone = function (z) {
  const [a, b, c, d] = bornes(z), out = [];
  for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) if (x >= 0 && y >= 0 && x < M && y < M) out.push(idx(x, y));
  return out;
};
PV.batimentsZone = function (z) {
  const vus = new Set();
  for (const k of PV.casesZone(z)) { const b = S.bats[occ[k] - 1]; if (b && b.id !== 'mairie') vus.add(b); }
  return [...vus];
};
PV.routesZone = z => PV.casesZone(z).filter(k => route[k] && !ROUTES_FIXES.has(k));
// detruit tout ce qui est dans la zone : batiments, puis les routes qui ne
// desservent plus rien (plusieurs passes : l'ordre compte)
PV.demolirZone = function (z) {
  let rendu = 0, nb = 0, nr = 0;
  for (const b of PV.batimentsZone(z)) { const r = PV.demolir(b); if (r.ok) { rendu += r.rendu; nb++; } }
  for (let passe = 0; passe < 4; passe++) {
    let fait = 0;
    for (const k of PV.routesZone(z)) if (PV.demolirRoute(k % M, (k / M) | 0).ok) fait++;
    nr += fait;
    if (!fait) break;
  }
  return { bats: nb, routes: nr, rendu, restent: PV.routesZone(z).length };
};
PV.effacerRoutesZone = function (z) {
  let n = 0;
  for (let passe = 0; passe < 4; passe++) {
    let fait = 0;
    for (const k of PV.routesZone(z)) if (PV.demolirRoute(k % M, (k / M) | 0).ok) fait++;
    n += fait;
    if (!fait) break;
  }
  return { n, restent: PV.routesZone(z).length };
};
// remplit la zone avec le batiment choisi, tant que l'argent suit
PV.construireZone = function (id, z) {
  const [a, b, c, d] = bornes(z), n = PV.DEF[id].size, arbres = new Set();
  let poses = 0, raison = '';
  for (let y = b; y + n - 1 <= d; y++) for (let x = a; x + n - 1 <= c; x++) {
    const r = PV.construire(id, x, y, true);
    if (r.ok) { poses++; continue; }
    if (r.arbres) r.arbres.forEach(k => arbres.add(k));
    raison = r.raison;
    if (r.raison === 'Pas assez d\'argent' || (PV.DEF[id].unique && PV.compter(id))) return { poses, arbres: [...arbres], raison };
  }
  return { poses, arbres: [...arbres], raison };
};
// ameliore les batiments de la zone, les moins chers d'abord, tant que l'argent suit
PV.ameliorablesZone = z => PV.batimentsZone(z).filter(b => b.niv >= 1 && b.niv < PV.nivMax(b) && !b.chantier && !PV.evolueSeul(b.id)).sort((a, b) => PV.prixAmelioration(a) - PV.prixAmelioration(b));
PV.ameliorerZone = function (z) {
  let n = 0;
  for (const b of PV.ameliorablesZone(z)) { if (!PV.ameliorer(b).ok) break; n++; }
  return n;
};
// terrains touches par la zone, pas encore a soi
PV.terrainsZone = function (z) {
  const [a, b, c, d] = bornes(z), out = [];
  const [p0, q0] = parcelleDe(a, b), [p1, q1] = parcelleDe(c, d);
  for (let q = q0; q <= q1; q++) for (let p = p0; p <= p1; p++) {
    if (p * P < Z.min || q * P < Z.min || p * P >= Z.xmax || q * P >= Z.max) continue;
    if (!PV.terrainPossede(p, q)) out.push([p, q]);
  }
  return out;
};
// achete de proche en proche tous les terrains de la zone (tant que l'argent suit)
PV.acheterZone = function (z) {
  const liste = PV.terrainsZone(z);
  let n = 0, depense = 0, progres = true;
  while (progres) {
    progres = false;
    for (const [p, q] of liste) {
      if (PV.terrainPossede(p, q) || !PV.terrainAchetable(p, q)) continue;
      const r = PV.acheterTerrain(p, q);
      if (!r.ok) return { n, depense, raison: r.raison, restent: PV.terrainsZone(z).length };
      n++; depense += r.prix; progres = true;
    }
  }
  const restent = PV.terrainsZone(z).length;
  return { n, depense, restent, raison: restent ? 'Certains terrains ne touchent pas ta ville' : '' };
};

// ---------------------------------------------------------------- economie
function distanceEmprises(a, b) {
  const na = taille(a), nb = taille(b);
  const dx = Math.max(0, b.x - (a.x + na - 1), a.x - (b.x + nb - 1));
  const dy = Math.max(0, b.y - (a.y + na - 1), a.y - (b.y + nb - 1));
  return Math.max(dx, dy);
}
// bonus de zone de chaque batiment, en %
function auras() {
  if (auraCache) return auraCache;
  const out = new Map();
  for (const b of S.bats) out.set(b, 0);
  for (const src of S.bats) {
    const a = PV.DEF[src.id].aura;
    if (!a || src.niv < 1) continue;
    const pct = a.pct * EQ.multAura(src.niv);
    for (const b of S.bats) {
      if (b === src || a.cats.indexOf(PV.DEF[b.id].cat) < 0) continue;
      if (distanceEmprises(src, b) <= a.r) out.set(b, out.get(b) + pct);
    }
  }
  return (auraCache = out);
}
PV.aura = b => auras().get(b) || 0;
PV.invaliderAuras = () => { auraCache = null; };

const multPop = niv => Math.pow(1.8, niv - 1);
// capacite d'un logement, et habitants reellement installes (b.hab) : les
// logements se remplissent petit a petit (voir services.js), ou restent vides
PV.capacite = b => {
  const d = PV.DEF[b.id];
  return d.pop && b.niv >= 1 ? d.pop * multPop(b.niv) : 0;
};
PV.occupation = b => { const c = PV.capacite(b); return c ? Math.min(1, (b.hab || 0) / c) : 0; };
// (appele des centaines de fois par image dans une grande ville : le resultat
// est garde le temps d'une image de la boucle du jeu, PV.jetonImage ; hors de
// la boucle, tests compris, il est toujours recalcule)
let statsCache = null, statsJeton = -1, statsN = -1, statsBats = null;
PV.stats = function () {
  if (PV.jetonImage !== undefined && statsCache && statsJeton === PV.jetonImage && statsN === S.bats.length && statsBats === S.bats) return statsCache;
  statsCache = calculerStats(); statsJeton = PV.jetonImage; statsN = S.bats.length; statsBats = S.bats;
  return statsCache;
};
PV.invaliderStats = () => { statsCache = null; };
function calculerStats() {
  let pop = 0, jobs = 0, cap = 0;
  for (const b of S.bats) {
    if (b.niv < 1) continue;
    const d = PV.DEF[b.id];
    if (d.pop) { cap += PV.capacite(b); pop += Math.min(b.hab || 0, PV.capacite(b)); }
    if (d.jobs) jobs += d.jobs * multPop(b.niv);
  }
  pop = Math.round(pop);
  return { pop, capacite: Math.round(cap), jobs: Math.round(jobs), jobsOccupes: Math.min(pop, Math.round(jobs)), eff: jobs > 0 ? Math.min(1, pop / jobs) : 1 };
}
PV.boostActif = () => S.boostFin > Date.now();

// pieces / seconde d'un batiment (0 pendant la premiere construction)
PV.production = function (b, st, sansTaxe) {
  const d = PV.DEF[b.id];
  if (!d.inc || b.niv < 1) return 0;
  if (!PV.desservi(b)) return 0;                  // plus de route : personne ne vient
  if (PV.horsService && PV.horsService(b)) return 0;   // en feu, en panne ou inonde
  st = st || PV.stats();
  let v = d.inc * EQ.multNiveau(b.niv) * EQ.multPalier(PV.palier());
  v *= Math.max(0.2, 1 + PV.aura(b) / 100);
  if (d.jobs) v *= st.eff;
  if (d.pop && b.id !== 'mairie') v *= PV.occupation(b);   // un logement vide ne rapporte rien
  if (PV.multServices) v *= PV.multServices();     // sans courant ni eau, tout tourne au ralenti
  const mt = PV.multTaxe && !sansTaxe ? PV.multTaxe(b.id) : 1;   // taxes reglables (sauf pour la base des defis)
  // taxe negative : la ville verse une subvention. Les bonus du joueur (pub x2, fete, serie,
  // trophees, heritage, collection...) multiplient ses gains, jamais ce qu'il paie
  if (mt < 0) return v * mt;
  v *= mt;
  if (PV.boostActif()) v *= 2;
  if (PV.multFete) v *= PV.multFete();            // turbo des surprises de fete
  if (PV.multSerie) v *= PV.multSerie();          // serie de jours d'affilee (retention.js)
  if (PV.multSucces) v *= PV.multSucces();        // trophees : +1 % chacun (retention.js)
  const il = PV.ileEn(b.x, b.y);
  if (il) v *= Math.min(1, PV.navettes(il.id) / 2);
  if (PV.multIles) v *= PV.multIles();          // phare de l'ile aux Mouettes
  if (['commerce', 'loisirs', 'plage'].indexOf(d.cat) >= 0) v *= PV.tourisme();   // touristes des merveilles
  v *= PV.bonusCollection(b.id);                 // paliers de collection
  v *= PV.multHeritage();                        // etoiles d'heritage
  return v;
};

// ---------------------------------------------------------------- collection
// Posseder 5, 10, 25, 50 puis 100 batiments d'un meme type double a chaque
// fois leur production (facon AdVenture Capitalist) : de quoi toujours viser
// le prochain seuil.
PV.SEUILS_COLLECTION = [5, 10, 25, 50, 100];
let comptes = null;
function compteFinis(id) {
  if (!comptes) {
    comptes = {};
    for (const b of S.bats) if (b.niv >= 1) comptes[b.id] = (comptes[b.id] || 0) + 1;
  }
  return comptes[id] || 0;
}
PV.compteFinis = compteFinis;
PV.bonusCollection = function (id) {
  const n = compteFinis(id);
  let m = 1;
  for (const s of PV.SEUILS_COLLECTION) if (n >= s) m *= 2;
  return m;
};
PV.prochainSeuil = id => PV.SEUILS_COLLECTION.find(s => s > compteFinis(id)) || null;

// ---------------------------------------------------------------- heritage
// Fonder une nouvelle ville : on repart de zero, mais chaque etoile d'heritage
// gagnee donne +10 % de revenus pour toujours (le "prestige" des jeux idle).
function heritage() {
  if (!S.heritage) S.heritage = { etoiles: 0, villes: 1 };
  return S.heritage;
}
PV.heritage = heritage;
PV.multHeritage = () => 1 + 0.1 * heritage().etoiles;
PV.NIVEAU_HERITAGE = 20;
PV.etoilesAGagner = () => Math.floor(Math.sqrt((S.gagneVille || 0) / 2e6));
PV.heritageDispo = () => S.niveau >= PV.NIVEAU_HERITAGE && PV.etoilesAGagner() >= 1;
PV.fonderNouvelleVille = function () {
  if (!PV.heritageDispo()) return { ok: false, raison: 'Niveau ' + PV.NIVEAU_HERITAGE + ' et assez de richesse requis' };
  const gain = PV.etoilesAGagner();
  // ce qui survit a la nouvelle ville : heritage, serie quotidienne, nom, preferences, date
  const h = { etoiles: heritage().etoiles + gain, villes: heritage().villes + 1 };
  const garde = { quotidien: S.quotidien, nom: S.nom, obj: S.obj, debut: S.debut, horloge: S.horloge };
  const reste = {};
  for (const k of ['exclusifs', 'tickets', 'evt', 'defis', 'contrats', 'semaine', 'semaines', 'tempsMax', 'succes', 'compteurs', 'cartesNiveau', 'fete']) if (S[k] !== undefined) reste[k] = S[k];
  PV.nouvellePartie();
  Object.assign(S, reste);
  S.heritage = h;
  S.quotidien = garde.quotidien;
  S.nom = garde.nom;
  // le calendrier continue : la nouvelle ville est fondee le jour ou on quitte l'ancienne
  S.debut = garde.debut; S.horloge = garde.horloge;
  // pas de nouveau tutoriel : on reprend les objectifs generes
  S.obj = { suivant: Math.max(20, (garde.obj && garde.obj.suivant) || 20), actifs: [], faits: (garde.obj && garde.obj.faits) || 0 };
  return { ok: true, gain, total: h.etoiles };
};
// touristes attires par les merveilles : multiplicateur des depenses en ville
PV.tourisme = function () {
  let t = 1;
  for (const b of S.bats) { const d = PV.DEF[b.id]; if (d.tourisme && b.niv >= 1 && !b.chantier) t += d.tourisme / 100 * EQ.multAura(b.niv); }
  if (PV.tourismePaquebot) t += PV.tourismePaquebot();      // un paquebot en escale
  return t;
};
// dotation de l'Etat (versee a la mairie)
PV.dotation = () => EQ.dotation(PV.stats().pop, PV.palier());
// ce que rapporte chaque batiment, par seconde : calcule 4 fois par seconde au
// plus (c'est lourd dans une grande ville, et ca ne change pas d'une image a l'autre)
let prodCache = null, prodT = 0, prodBats = null;
PV.productions = function () {
  const now = performance.now();
  if (!prodCache || now - prodT > 250 || prodBats !== S.bats || prodCache.size !== S.bats.length) {
    const st = PV.stats();
    prodCache = new Map();
    for (const b of S.bats) prodCache.set(b, PV.production(b, st));
    prodT = now; prodBats = S.bats;
  }
  return prodCache;
};
PV.invaliderProductions = () => { prodCache = null; depCache = null; statsCache = null; };
// base des cadeaux (cartes, fetes, recompenses...) : suit les revenus, mais de
// moins en moins dans une ville tres riche (sinon un cadeau vaut des heures de jeu)
PV.revenuReference = function () {
  let t = (PV.revenuIles ? PV.revenuIles() : 0) + PV.dotation();
  for (const [b, p] of PV.productions()) { const m = PV.multTaxe ? PV.multTaxe(b.id) : 1; t += m > 1 ? p / m : p; }
  return t;
};
// meme chose aux taxes par defaut, quelles qu'elles soient (point de depart des defis :
// des taxes basses ou negatives juste avant ne doivent pas le faire baisser)
PV.revenuNeutre = function () {
  let t = (PV.revenuIles ? PV.revenuIles() : 0) + PV.dotation();
  const st = PV.stats();
  for (const b of S.bats) t += PV.production(b, st, true);
  return t;
};
PV.revenuCadeau = function () {
  const r = Math.max(0, PV.revenuReference());
  return r <= 200 ? r : 200 * Math.pow(r / 200, 0.6);
};
PV.revenuTotal = function () {
  let t = PV.revenuIles ? PV.revenuIles() : 0;  // hotel de l'ile aux Palmiers
  t += PV.dotation();
  for (const p of PV.productions().values()) t += p;
  return t;
};

// l'argent produit est encaisse automatiquement, en continu ;
// b.gain cumule ce que chaque batiment a rapporte (pour l'affichage "+X")
// ---------------------------------------------------------------- calendrier
// Le temps de la ville : 1 seconde de jeu = 10 minutes en ville (une journee
// dure 2 min 24 s). Il n'avance que quand on joue. Debut : le jour ou le
// joueur a fonde sa ville (vraie date), a 9 h.
PV.MIN_PAR_SECONDE = 10;
PV.SEC_PAR_HEURE = 60 / PV.MIN_PAR_SECONDE;     // une heure en ville = 6 secondes de jeu
PV.parHeure = v => v * PV.SEC_PAR_HEURE;         // debit par seconde -> par heure de la ville
PV.NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DEBUT_MIN = 9 * 60;
// aujourd'hui, 9 h (en temps universel : pas de changement d'heure en ville)
const debutDuJour = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0); };
PV.calendrier = function () {
  if (!S.debut) S.debut = debutDuJour();
  const d = new Date(S.debut + Math.floor(S.horloge || 0) * 60000);
  return { an: d.getUTCFullYear(), mois: d.getUTCMonth(), jour: d.getUTCDate(), heure: d.getUTCHours(), minute: d.getUTCMinutes(),
    jours: Math.floor((S.horloge || 0) / 1440) };
};
// moment de l'annee, de 0 (1er janvier) a 1 : les saisons changent en douceur
PV.anneeFrac = function () {
  if (PV.photo && PV.photo.saison !== undefined) return PV.photo.saison;     // mode photo
  // appele parfois avant le chargement de la partie (decor 3D) : date du jour
  if (S && !S.debut) S.debut = debutDuJour();
  const d = S ? new Date(S.debut + Math.floor(S.horloge || 0) * 60000) : new Date(), an = d.getUTCFullYear();
  const t0 = Date.UTC(an, 0, 1), t1 = Date.UTC(an + 1, 0, 1);
  return (d.getTime() - t0) / (t1 - t0);
};
// etape de la saison (96 par an, environ tous les 4 jours) : le decor 3D n'est
// recalcule qu'a chaque etape
PV.etapeSaison = () => Math.floor(PV.anneeFrac() * 96);
// neige au sol, de 0 a 1 : elle tient de mi-decembre a mi-fevrier, arrive
// fin novembre et fond debut mars
PV.neigeSol = function () {
  const t = PV.anneeFrac();
  if (t >= 0.96 || t <= 0.12) return 1;
  if (t > 0.9) return (t - 0.9) / 0.06;
  if (t < 0.18) return 1 - (t - 0.12) / 0.06;
  return 0;
};
// saison du calendrier : hiver (dec-fev), printemps, ete, automne (sept-nov)
PV.saison = function () {
  const m = PV.calendrier().mois;
  return m === 11 || m <= 1 ? 'hiver' : m <= 4 ? 'printemps' : m <= 7 ? 'ete' : 'automne';
};
// verglas (0 a 1) : la neige au sol, un peu plus traitre la nuit et au petit matin
PV.verglas = function () {
  const n = PV.neigeSol(); if (!n) return 0;
  const h = PV.heureJeu();
  // chaque depot de deneigement (en service) enleve 35 % du verglas, 85 % au plus
  const dep = S.bats.filter(b => b.id === 'deneigement' && b.niv >= 1).reduce((t, b) => t + 0.35 * (1 + 0.3 * (b.niv - 1)), 0);
  return Math.min(1, n * (h < 8 || h > 20 ? 1.2 : 0.8)) * (1 - Math.min(0.85, dep));
};
PV.heureJeu = () => { if (PV.photo && PV.photo.heure !== undefined) return PV.photo.heure; const m = (DEBUT_MIN + (S.horloge || 0)) % 1440; return m / 60; };
PV.horlogeFiable = () => !(S.tempsMax > Date.now() + 30 * 60e3);
PV.tick = function (dt) {
  const now = Date.now();
  if (!(S.tempsMax > now)) S.tempsMax = now;
  // (heure du PC qui etait fausse puis corrigee : recompenses bloquees 48 h au plus)
  else if (S.tempsMax > now + 48 * 3600e3) S.tempsMax = now + 48 * 3600e3;
  S.horloge = (S.horloge || 0) + dt * PV.MIN_PAR_SECONDE;
  let total = (PV.revenuIles ? PV.revenuIles() * dt : 0) + PV.dotation() * dt, aides = 0;
  const prod = PV.productions();
  for (const b of S.bats) {
    if (b.chantier && now >= b.chantier.fin) { PV.finirChantier(b); PV.invaliderProductions(); }
    const p = (prod.get(b) || 0) * dt;
    if (p > 0) { total += p; b.gain = (b.gain || 0) + p; }
    else if (p < 0) aides -= p;                  // taxe negative : la ville subventionne
  }
  if (total > 0) PV.gagner(total);
  S.argent -= aides;
  // depenses : entretien de la ville, puis remboursement des prets
  S.argent -= PV.depenses() * dt;
  for (const p of S.prets) {
    const part = Math.min(p.restant, p.du / p.duree * dt);
    p.restant -= part;
    S.argent -= part;
  }
  S.prets = S.prets.filter(p => p.restant > 0.01);
  if (!isFinite(S.argent)) S.argent = 0;          // (jamais de NaN dans la sauvegarde)
  S.dernier = now;
};

// ---------------------------------------------------------------- depenses
// entretien d'un batiment en service (pieces / seconde) ; la mairie est gratuite
PV.entretien = function (b) {
  if (b.id === 'mairie' || b.niv < 1) return 0;
  const d = PV.DEF[b.id];
  if (PV.estPrive(d)) return (b.solaireToit ? PV.entretienToit(b) : 0);
  return EQ.entretien(d, b.niv) * EQ.multEntretien(PV.palier()) + (b.solaireToit ? PV.entretienToit(b) : 0);
};
// batiment prive (logements, commerces, industrie, plage) : il ne coute rien a la ville
// (le poste de secours de la plage est un service public : il est a la charge de la mairie)
PV.estPrive = d => ['habitat', 'commerce', 'industrie', 'plage'].indexOf(d.cat) >= 0 && d.id !== 'secours';
// depenses par poste du budget (PV.BUDGET), en pieces / seconde
PV.depensesParPoste = function () {
  const r = {};
  for (const p of PV.BUDGET) r[p.id] = 0;
  const m = EQ.multEntretien(PV.palier());
  r.routes += PV.nbRoutesPayantes() * EQ.entretienRoute * m;
  const reseaux = PV.nbRoutesPayantes() * (EQ.services ? EQ.services.reseaux : 0) * m;
  r.elec += reseaux / 3; r.eau += reseaux / 3; r.egouts += reseaux / 3;
  for (const k in S.lignes) r.elec += PV.LIGNES.find(l => l.id === S.lignes[k]).entretien * m;
  for (const tu of PV.TUYAUX) r[tu.id === 'eau' ? 'eau' : 'egouts'] += Object.keys(S[tu.id] || {}).length * tu.entretien * m;
  for (const b of S.bats) {
    const e = PV.entretien(b);
    if (!e) continue;
    const poste = b.solaireToit && PV.estPrive(PV.DEF[b.id]) ? 'elec' : PV.posteBudget[b.id] || 'speciaux';
    r[poste] += e;
  }
  if (PV.entretienNavettes) r.maritime += PV.entretienNavettes();
  if (PV.bilanServices) { const bl = PV.bilanServices(); r.elec += bl.coutImport + bl.achat.bois + bl.achat.charbon; }
  return r;
};
PV.nbRoutesPayantes = () => S.routes.filter(k => !ROUTES_FIXES.has(k)).length;
// (gardees un quart de seconde : c'est lourd dans une grande ville et appele a
// chaque image ; refait tout de suite si un batiment ou une route apparait ou disparait)
let depCache = null;
PV.invaliderDepenses = () => { depCache = null; };
PV.depenses = function () {
  const now = performance.now(), sig = S.bats.length + '|' + S.routes.length + '|' + S.prets.length;
  if (depCache && now - depCache.t < 250 && depCache.sig === sig && depCache.bats === S.bats) return depCache.v;
  const v = calculerDepenses();
  depCache = { v, t: now, sig, bats: S.bats };
  return v;
};
function calculerDepenses() {
  const m = EQ.multEntretien(PV.palier());
  let t = (PV.nbRoutesPayantes() * (EQ.entretienRoute + (EQ.services ? EQ.services.reseaux : 0)) + PV.entretienLignes()) * m;
  for (const b of S.bats) t += PV.entretien(b);
  if (PV.entretienNavettes) t += PV.entretienNavettes();
  return t;
}
// ---------------------------------------------------------------- panneaux solaires sur les toits
// Sur un batiment (logement, commerce, bureau, industrie, service) de 1 ou 2
// cases : quelques MW quand le soleil brille, rien la nuit. Pose apres coup
// (fiche du batiment, zone) ou en option a la construction.
// Panneaux sur le toit : prix et production suivent le nombre de modules qui
// tiennent sur le toit (un grand toit plat en porte bien plus qu'un petit toit
// pointu). Ce nombre vient du dessin 3D ; sans 3D, une estimation.
PV.MW_MODULE = 0.5;                                // un module en plein soleil d'ete
PV.modulesToit = function (b) {
  if (b.solaireToit && b.toitModules !== undefined) return b.toitModules;
  if (PV.R3D && PV.R3D.actif && PV.R3D.actif()) return PV.R3D.modulesToit(b);
  return 8 * PV.taille(b) * PV.taille(b);
};
PV.toitPossible = b => { const d = PV.DEF[b.id]; return b.id !== 'mairie' && !d.sansRoute && !d.cote && !d.plage && PV.taille(b) <= 2 && !PV.ileEn(b.x, b.y) && ['energie', 'eau', 'special', 'loisirs'].indexOf(d.cat) < 0 && PV.modulesToit(b) > 0; };
PV.prixToit = b => Math.round(150 * Math.max(1, PV.modulesToit(b)) * EQ.multPalier(PV.palier()));
PV.puissanceToit = b => Math.round(PV.MW_MODULE * PV.modulesToit(b) * 10) / 10;   // MW en plein soleil d'ete
PV.entretienToit = b => PV.prixToit(b) * 0.00005;
PV.poserToit = function (b, gratuit) {
  if (!PV.toitPossible(b)) return { ok: false, raison: 'Pas de panneaux possibles sur ce bâtiment' };
  if (b.solaireToit) return { ok: false, raison: 'Il a déjà ses panneaux' };
  const prix = gratuit ? 0 : PV.prixToit(b);
  if (S.argent < prix) return { ok: false, raison: 'Pas assez d\'argent' };
  S.argent -= prix; b.invest = (b.invest || 0) + prix;
  b.toitModules = PV.modulesToit(b);
  b.solaireToit = true;
  depCache = null;
  if (PV.invaliderServices) PV.invaliderServices();
  return { ok: true, prix };
};
PV.enleverToit = function (b) { if (!b.solaireToit) return false; delete b.solaireToit; delete b.toitModules; depCache = null; if (PV.invaliderServices) PV.invaliderServices(); return true; };
PV.remboursements = () => S.prets.reduce((t, p) => t + p.du / p.duree, 0);
// solde net par seconde : ce qui rentre moins ce qui sort
PV.soldeNet = () => PV.revenuTotal() - PV.depenses() - PV.remboursements() +
  (PV.gainServices ? PV.gainServices() - PV.coutServices() : 0);

// ---------------------------------------------------------------- banque et prets
PV.banque = function () {
  const b = S.bats.find(x => x.id === 'banque' && x.niv >= 1);
  if (!b) return null;
  const c = EQ.banque(b.niv);
  if (PV.avantage('pret')) c.prets++;
  return Object.assign(c, {
    niv: b.niv,
    // plafond d'un pret : quelques minutes de revenus de la ville
    plafond: Math.max(2000 * b.niv, Math.round(PV.revenuTotal() * 60 * c.minutes))
  });
};
// sansInteret : pret a 0 % offert contre une pub (une fois toutes les 20 min)
PV.PAUSE_PRET0 = 20 * 60;
PV.pret0Dispo = () => Date.now() >= (S.pret0 || 0);
PV.emprunter = function (montant, sansInteret) {
  const bq = PV.banque();
  if (!bq) return { ok: false, raison: 'Construis d\'abord une banque' };
  if (!PV.avantage('prets')) return { ok: false, raison: '🔒 Prêts débloqués au palier ' + PV.nomPalier(PV.palierAvantage('prets')) };
  if (S.prets.length >= bq.prets) return { ok: false, raison: 'Trop de prêts en cours (' + bq.prets + ' max) : améliore la banque' };
  montant = Math.round(Math.min(montant, bq.plafond));
  if (!(montant > 0)) return { ok: false, raison: 'Montant invalide' };          // (NaN compris)
  const now = Date.now();
  if (sansInteret && !PV.pret0Dispo()) return { ok: false, raison: 'Prêt à 0 % de nouveau disponible dans ' + Math.ceil((S.pret0 - now) / 60000) + ' min' };
  const taux = sansInteret ? 0 : bq.taux;
  const du = Math.round(montant * (1 + taux));
  if (sansInteret) S.pret0 = now + PV.PAUSE_PRET0 * 1000;
  S.prets.push({ montant, du, restant: du, taux, duree: bq.duree, debut: now, fin: now + bq.duree * 1000 });
  S.argent += montant;
  return { ok: true, montant, du };
};
// rembourser tout de suite ce qui reste du
PV.rembourser = function (i) {
  const p = S.prets[i];
  if (!p) return { ok: false, raison: 'Prêt introuvable' };
  if (S.argent < p.restant) return { ok: false, raison: 'Pas assez d\'argent pour tout rembourser' };
  S.argent -= p.restant;
  S.prets.splice(i, 1);
  return { ok: true };
};
PV.gagner = function (g, sansXp) {
  S.argent += g;
  S.totalGagne += g;
  S.gagneVille = (S.gagneVille || 0) + g;          // richesse de cette ville (pour l'heritage)
  if (!sansXp) gagnerXp(g * EQ.xpRevenu);
};

// ---------------------------------------------------------------- progression
PV.xpRequise = () => EQ.xpNiveau(S.niveau);
// xp de tout un palier (ses 5 niveaux) et xp deja gagnee dans le palier en cours
PV.xpPalier = p => { let t = 0; for (let n = p * PV.NIVEAUX_PAR_PALIER + 1; n <= (p + 1) * PV.NIVEAUX_PAR_PALIER; n++) t += EQ.xpNiveau(n); return t; };
PV.xpDansPalier = () => { let t = Math.max(0, S.xp); for (let n = PV.palier() * PV.NIVEAUX_PAR_PALIER + 1; n < S.niveau; n++) t += EQ.xpNiveau(n); return t; };
PV.gagnerXp = x => gagnerXp(x);
function gagnerXp(x) {
  S.xp += x * (PV.multXp ? PV.multXp() : 1);    // temple de l'ile du Volcan
  while (S.xp >= PV.xpRequise()) {
    S.xp -= PV.xpRequise();
    const avant = PV.palier();
    S.niveau++;
    S.cartesNiveau = Math.min(10, (S.cartesNiveau || 0) + 1);      // chaque niveau : une carte a ouvrir
    PV.notifier('niveau', S.niveau);
    if (PV.palier() > avant) { auraCache = null; PV.gagner(PV.primePalier(PV.palier()), true); PV.notifier('palier', PV.palier()); }
  }
}

// ---------------------------------------------------------------- bonus
PV.activerBoost = min => { S.boostFin = Math.min(Date.now() + 60 * 60e3, Math.max(Date.now(), S.boostFin) + min * 60e3); };   // (1 h au plus)
PV.coffrePret = () => Date.now() >= S.coffre;
PV.cartesNiveau = () => Math.max(0, Math.min(10, Math.floor(+S.cartesNiveau || 0)));
// ouvre les cartes de niveau en attente (+ bonus d'une pub) : cartes tirees, a montrer
PV.prendreCartesNiveau = function (bonus) {
  const n = PV.cartesNiveau();
  if (!n) return [];
  S.cartesNiveau = 0;
  // (la derniere est au moins rare : un niveau, ca se fete ; encaissees tout de suite,
  // le coffre ne fait que les montrer : rien de perdu si la page se ferme avant)
  const cartes = PV.tirerCartes(n + (bonus || 0), 1);
  cartes.forEach(PV.encaisserCarte);
  cartes.dejaEncaissees = true;
  return cartes;
};
// pub « argent qui manque » : au plus une toutes les 3 minutes
PV.pubArgentDispo = () => Date.now() >= (S.pubArgent || 0);
PV.notePubArgent = () => { S.pubArgent = Date.now() + 3 * 60e3; };
PV.offrirArgent = n => { S.argent += n; };          // (cadeau : ni xp, ni richesse gagnee pour l'heritage ou les trophees)
// Pack de cartes : chaque carte a une rarete, puis une recompense de cette
// rarete. Le pack « pub » a plus de cartes et sa derniere est au moins epique.
// Une carte face cachee peut MONTER en rarete : a chaque toucher, elle a une
// chance de passer a la rarete au-dessus (commune > rare > epique > legendaire)
// avant de se retourner. Tout est tire d'avance (etapes) : fermer en cours de
// route ne fait rien perdre. Poids de depart et chances de montee choisis pour
// finir a peu pres a 49 % communes, 34 % rares, 14 % epiques, 3 % legendaires.
PV.RARETES = [
  { id: 'commune', nom: 'Commune', poids: 70, monte: 0.3 },
  { id: 'rare', nom: 'Rare', poids: 24, monte: 0.25 },
  { id: 'epique', nom: 'Épique', poids: 5.5, monte: 0.15 },
  { id: 'legendaire', nom: 'Légendaire', poids: 0.5, monte: 0 }
];
const CARTES = {
  commune: [{ type: 'argent', s: 20 }, { type: 'bois', n: 15 }, { type: 'xp', s: 25 }],
  rare: [{ type: 'argent', s: 60 }, { type: 'ticket', n: 1 }, { type: 'boost', min: 3 }],
  epique: [{ type: 'argent', s: 180 }, { type: 'ticket', n: 2 }, { type: 'boost', min: 10 }],
  legendaire: [{ type: 'argent', s: 600 }, { type: 'ticket', n: 5 }]
};
function tirerRarete(min) {
  const liste = PV.RARETES.slice(min || 0), tot = liste.reduce((t, r) => t + r.poids, 0);
  let v = Math.random() * tot;
  for (const r of liste) if ((v -= r.poids) < 0) return r.id;
  return liste[0].id;
}
PV.tirerPack = function (pub) {
  if (!PV.coffrePret()) return [];
  const cartes = PV.tirerCartes((pub ? 5 : 3) + (PV.avantage('carte') ? 1 : 0), pub ? 2 : 0);
  S.coffre = Date.now() + 7 * 60e3;           // un coffre toutes les 7 min : une petite surprise reguliere
  if (PV.compterDefi) PV.compterDefi('coffre');
  return cartes;
};
// n cartes ; la derniere est au moins de la rarete minDerniere (0 commune ... 3 legendaire)
PV.tirerCartes = function (n, minDerniere) {
  const cartes = [], rev = Math.max(2, PV.revenuCadeau());
  for (let i = 0; i < n; i++) {
    // rarete de depart, puis les montees eventuelles (une par toucher)
    const etapes = [tirerRarete(i === n - 1 ? minDerniere || 0 : 0)];
    for (let r = PV.RARETES.findIndex(x => x.id === etapes[0]); r < PV.RARETES.length - 1 && Math.random() < PV.RARETES[r].monte; r++) etapes.push(PV.RARETES[r + 1].id);
    const rarete = etapes[etapes.length - 1], choix = CARTES[rarete];
    const c = Object.assign({ rarete, etapes }, choix[Math.floor(Math.random() * choix.length)]);
    if (c.type === 'argent') c.n = Math.max(50, Math.round(rev * c.s));
    if (c.type === 'xp') c.n = Math.max(10, Math.round(PV.xpRequise() * c.s / 100));
    cartes.push(c);
  }
  // les plus rares (au depart) a la fin : le suspense monte
  const ordre = r => PV.RARETES.findIndex(x => x.id === r);
  cartes.sort((a, b) => ordre(a.etapes[0]) - ordre(b.etapes[0]));
  return cartes;
};
PV.encaisserCarte = function (c) {
  if (c.type === 'argent') PV.gagner(c.n, true);
  else if (c.type === 'ticket') S.tickets = PV.tickets() + c.n;
  else if (c.type === 'boost') PV.activerBoost(c.min);
  else if (c.type === 'xp') gagnerXp(c.n);
  else if (c.type === 'bois') { PV.stockBois(); S.bois.quantite += c.n; }
};

// ---------------------------------------------------------------- sauvegarde
const CLE = 'petiteville_v1';
// copie d'essai (index.html?bac=1) : on charge la vraie partie mais on n'ecrit
// jamais rien ; recharger la page remet la ville exactement comme avant
PV.BAC = /[?&]bac=1/.test(location.search);
PV.avantSauver = [];                  // fonctions appelees juste avant d'ecrire la sauvegarde
// la partie en texte (b.gain, stock et venant ne servent qu'a l'affichage : pas sauvegardes)
function texteSauvegarde() {
  for (const f of PV.avantSauver) try { f(S); } catch (e) { }
  S.dernier = Date.now();
  return JSON.stringify(S, (k, v) => (k === 'gain' || k === 'stock' || k === 'venant' ? undefined : v));
}
let sauverBloque = false;             // partie importee : rien ne doit l'ecraser avant le rechargement
// deux onglets ouverts : seul le dernier ouvert sauvegarde (l'ancien ecraserait les progres du nouveau).
// L'onglet depasse se fige derriere un ecran « Continuer ici » qui recharge la derniere sauvegarde.
const ONGLET = Math.random().toString(36).slice(2);
let ongletRemplace = false;
function proprietaire() {
  if (PV.BAC) return true;
  try { const v = localStorage.getItem('pv_onglet'); return !v || v === ONGLET; } catch (e) { return true; }
}
function verifierOnglet() {
  if (ongletRemplace || proprietaire()) return !ongletRemplace;
  ongletRemplace = true;
  if (!document.body) return false;
  const f = document.createElement('div');
  f.className = 'modal-fond'; f.id = 'autre-onglet'; f.style.zIndex = 1000; f.style.background = 'rgba(15, 18, 22, .94)';
  f.innerHTML = '<div class="modal" style="text-align:center"><h2>🗂️ ' + PV.t('Partie ouverte ailleurs') + '</h2><p>' +
    PV.t('Skyline Rise est ouvert dans un autre onglet. Pour ne rien perdre, un seul onglet joue à la fois.') +
    '</p><div class="actions"><button class="btn vert">▶ ' + PV.t('Continuer ici') + '</button></div></div>';
  f.querySelector('button').onclick = () => location.reload();
  document.body.appendChild(f);
  return false;
}
PV.verifierOnglet = verifierOnglet;
if (!PV.BAC) try {
  localStorage.setItem('pv_onglet', ONGLET);
  addEventListener('storage', e => { if (e.key === 'pv_onglet') verifierOnglet(); });
  addEventListener('pageshow', verifierOnglet);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verifierOnglet(); });
} catch (e) { }
PV.sauver = function () {
  if (PV.BAC || sauverBloque || !verifierOnglet()) return;
  try {
    localStorage.setItem(CLE, texteSauvegarde());
    return true;
  } catch (e) {
    if (!sauvegardeKo) { sauvegardeKo = true; setTimeout(() => PV.UI && PV.UI.toast && PV.UI.toast('⚠️ Ce navigateur ne permet pas de sauvegarder la partie', 'erreur'), 1500); }
    return false;
  }
};
let sauvegardeKo = false;
// Exporter / importer la partie (Options) : un fichier a garder, ou pour
// changer de navigateur ou d'appareil.
PV.exporterPartie = () => texteSauvegarde();
PV.importerPartie = function (texte) {
  let brut = null;
  try { brut = JSON.parse(texte); } catch (e) { }
  if (!brut || typeof brut !== 'object' || Array.isArray(brut) || brut.v !== 1 || !Array.isArray(brut.bats) ||
    !brut.bats.some(b => b && b.id === 'mairie')) return { ok: false, raison: 'Ce fichier n\'est pas une partie de Skyline Rise' };
  if (PV.BAC) return { ok: false, raison: 'Impossible dans la copie d\'essai' };
  assainir(brut, 0);
  if (brut.m && brut.m !== M && (!Array.isArray(brut.routes) || (brut.aCouper && !Array.isArray(brut.aCouper)))) return { ok: false, raison: 'Ce fichier n\'est pas une partie de Skyline Rise' };
  // pas de cadeau de retour : le temps reprend au moment de l'import
  brut.dernier = Date.now();
  try {
    const avant = localStorage.getItem(CLE);
    if (avant) localStorage.setItem(CLE + '_avant_import', avant);     // la ville remplacee reste de cote
    localStorage.setItem(CLE, JSON.stringify(brut));
  } catch (e) { return { ok: false, raison: 'Ce navigateur ne permet pas de sauvegarder la partie' }; }
  sauverBloque = true;
  return { ok: true };
};
// Le temps s'arrete quand le jeu n'est pas ouvert : on decale toutes les
// echeances (chantiers, recoltes, expeditions, bonus...) de la duree d'absence,
// pour qu'au retour tout reprenne exactement la ou on l'avait laisse.
PV.decalerTemps = function (ms) {
  if (!ms || !isFinite(ms)) return;              // (negatif : l'heure du PC a recule : les dates reculent d'autant, la duree restante ne change pas)
  const dec = (o, ...cles) => { if (o) for (const k of cles) if (o[k] > 1) o[k] += ms; };
  for (const b of S.bats) dec(b.chantier, 'debut', 'fin');
  for (const k in S.coupes || {}) S.coupes[k] += ms;           // les souches ne repoussent pas jeu ferme
  dec(S, 'boostFin', 'coffre', 'pret0', 'pubAmel', 'pubArgent', 'renfortPompiers', 'renfortCorbillards');
  if (S.catas) {
    for (const k in S.catas.foret || {}) if (S.catas.foret[k] > 1) S.catas.foret[k] += ms;   // arbres en feu (date d'allumage)
    dec(S.catas, 'prochaine', 'crue');
    dec(S.catas.tsunami, 'debut', 'fin');
    for (const p of S.catas.pannes || []) dec(p, 'debut', 'fin');
    for (const f of S.catas.feux || []) dec(f, 'debut');
  }
  if (S.commerce) {
    dec(S.commerce, 'prochaine');
    for (const o of S.commerce.offres || []) dec(o, 'fin');
    for (const g of S.commerce.cargos || []) dec(g, 'debut', 'fin');
  }
  for (const p of S.prets || []) dec(p, 'debut', 'fin');
  for (const id in S.iles || {}) dec(S.iles[id], 'exploDebut', 'exploFin', 'jeu');
  if (S.bateau) dec(S.bateau.trajet, 'debut', 'fin');
  if (S.port) dec(S.port.paquebot, 'prochain', 'arrivee');
  if (PV.decalerTempsRetention) PV.decalerTempsRetention(ms);
  S.dernier = Date.now();
};
// Sauvegarde abimee ou trafiquee : chaque valeur est remise dans ses bornes
// (sinon un niveau d'un milliard ou un batiment hors de la carte figent le jeu)
const nombre = (v, def, min, max) => { v = +v; return isFinite(v) ? Math.max(min, Math.min(max, v)) : def; };
const aLui = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// Une sauvegarde peut venir d'un fichier modifie a la main (import) : avant
// tout, chaque texte perd les caracteres qui pourraient fabriquer du HTML
// (< > " `), les cles dangereuses disparaissent, la profondeur et la taille
// des listes sont bornees. Aucun texte legitime de la partie n'en contient.
const CAR_HTML = /[<>\x22\x60]/g, CLES_INTERDITES = new Set(['__proto__', 'constructor', 'prototype']);
function assainir(v, prof) {
  if (typeof v === 'string') return (v.length > 300 ? v.slice(0, 300) : v).replace(CAR_HTML, '');
  if (!v || typeof v !== 'object') return typeof v === 'number' || typeof v === 'boolean' ? v : v === null ? null : undefined;
  if (prof > 12) return Array.isArray(v) ? [] : {};
  if (Array.isArray(v)) {
    if (v.length > 20000) v.length = 20000;
    for (let i = 0; i < v.length; i++) v[i] = assainir(v[i], prof + 1);
    return v;
  }
  for (const k of Object.keys(v)) {
    if (CLES_INTERDITES.has(k) || CAR_HTML.test(k) || k.length > 100) { delete v[k]; CAR_HTML.lastIndex = 0; continue; }
    CAR_HTML.lastIndex = 0;
    v[k] = assainir(v[k], prof + 1);
  }
  return v;
}
PV.assainirSauvegarde = brut => assainir(brut, 0);
function nettoyer() {
  S.argent = nombre(S.argent, 0, -1e15, 1e15);
  S.xp = nombre(S.xp, 0, -1e15, 1e15);
  S.niveau = Math.round(nombre(S.niveau, 1, 1, 1e4));
  S.totalGagne = nombre(S.totalGagne, 0, 0, 1e18); S.gagneVille = nombre(S.gagneVille, 0, 0, 1e18);
  S.popMax = nombre(S.popMax, 0, 0, 1e9); S.horloge = nombre(S.horloge, 0, 0, 1e12);
  S.tickets = Math.round(nombre(S.tickets, 0, 0, 1e4));
  if (S.cartesNiveau !== undefined) S.cartesNiveau = Math.round(nombre(S.cartesNiveau, 0, 0, 10));
  for (const k of ['boostFin', 'coffre', 'pret0', 'pubAmel', 'pubArgent', 'dernier', 'tempsMax', 'renfortPompiers', 'renfortCorbillards']) if (S[k] !== undefined) S[k] = nombre(S[k], 0, 0, 1e14);
  // (fichier importe ou abime : fete, turbo, iles, port et navettes gardent une forme jouable)
  const objet = v => v && typeof v === 'object' && !Array.isArray(v);
  if (S.fete !== undefined) {
    if (!objet(S.fete)) delete S.fete;
    else {
      S.fete.trouves = Math.round(nombre(S.fete.trouves, 0, 0, 1e4));
      S.fete.attente = nombre(S.fete.attente, 3, 0, 1e5);
      if (typeof S.fete.cle !== 'string') S.fete.cle = '';
      S.fete.objets = (Array.isArray(S.fete.objets) ? S.fete.objets : []).filter(o => objet(o) && isFinite(o.x) && isFinite(o.y) && isFinite(o.reste) && o.reste > 0 && o.reste < 1e5).slice(0, 8);
    }
  }
  if (S.turboFete !== undefined && !(objet(S.turboFete) && isFinite(S.turboFete.mult) && S.turboFete.mult >= 1 && S.turboFete.mult <= 10 && isFinite(S.turboFete.reste) && S.turboFete.reste >= 0 && S.turboFete.reste <= 1e5)) delete S.turboFete;
  for (const k of ['iles', 'port']) if (S[k] !== undefined && !objet(S[k])) delete S[k];
  if (S.navettes !== undefined) {
    if (!objet(S.navettes)) S.navettes = {};
    const max = (PV.NAVETTES && PV.NAVETTES.max) || 4;
    for (const k of Object.keys(S.navettes)) S.navettes[k] = Math.round(nombre(S.navettes[k], 0, 0, max));
  }
  if (!S.taxes || typeof S.taxes !== 'object') S.taxes = {};
  for (const t of ['habitat', 'commerce', 'industrie']) S.taxes[t] = Math.round(nombre(S.taxes[t], EQ.taxeDefaut, -10, 30));
  if (!Array.isArray(S.bats)) S.bats = [];
  S.bats = S.bats.filter(b => {
    if (!b || typeof b !== 'object' || !aLui(PV.DEF, b.id)) return false;
    const d = PV.DEF[b.id], n = d.modele || d.size || 1;
    b.x = Math.round(+b.x); b.y = Math.round(+b.y);
    if (!(b.x >= 0 && b.y >= 0 && b.x + n <= M && b.y + n <= M)) return false;
    if (b.taille !== undefined && b.taille !== d.size && b.taille !== d.modele) b.taille = n;
    // (des sauvegardes anciennes ont des niveaux au-dela du maximum actuel : on les garde)
    b.niv = Math.round(nombre(b.niv, 0, 0, 50));
    b.invest = nombre(b.invest, 0, 0, 1e15);
    if (b.hab !== undefined) b.hab = nombre(b.hab, 0, 0, 1e7);
    if (b.xpDonne !== undefined) b.xpDonne = nombre(b.xpDonne, 0, 0, 1e15);
    const c = b.chantier;
    if (c && !(isFinite(c.debut) && isFinite(c.fin) && c.vers >= 1 && c.vers <= 50 && Math.round(c.vers) === c.vers)) b.chantier = null;
    if (!b.chantier && b.niv < 1) b.niv = 1;
    return true;
  });
  const vues = new Set();
  S.routes = (Array.isArray(S.routes) ? S.routes : []).filter(k => Number.isInteger(k) && k >= 0 && k < M * M && !vues.has(k) && vues.add(k));
  S.terrains = (Array.isArray(S.terrains) ? S.terrains : []).filter(t => typeof t === 'string' && /^\d{1,3},\d{1,3}$/.test(t));
  if (S.heritage) { S.heritage.etoiles = Math.round(nombre(S.heritage.etoiles, 0, 0, 1e3)); S.heritage.villes = Math.round(nombre(S.heritage.villes, 1, 1, 1e4)); }
  if (S.quotidien) { S.quotidien.serie = Math.round(nombre(S.quotidien.serie, 0, 0, 1e5)); if (typeof S.quotidien.date !== 'string') S.quotidien.date = ''; if (S.quotidien.horloge !== undefined) S.quotidien.horloge = nombre(S.quotidien.horloge, 0, 0, S.horloge); }
  if (S.exclusifs) for (const k in S.exclusifs) if (!aLui(PV.DEF, k) || !PV.DEF[k].exclusif) delete S.exclusifs[k];
  if (!Array.isArray(S.prets)) S.prets = [];
  S.prets = S.prets.slice(0, 20).filter(p => p && typeof p === 'object' && p.du > 0 && p.du <= 1e13 && p.restant > 0 && p.restant <= p.du && p.duree >= 1 && p.duree <= 1e5);
  S.debut = nombre(S.debut, Date.now(), 0, 4e12);
  if (S.succes !== undefined && (!S.succes || typeof S.succes !== 'object' || Array.isArray(S.succes))) S.succes = {};
  if (S.compteurs !== undefined) { if (!S.compteurs || typeof S.compteurs !== 'object') S.compteurs = {}; for (const k in S.compteurs) S.compteurs[k] = nombre(S.compteurs[k], 0, 0, 1e9); }
  // catastrophes, commerce, lignes : une entree abimee figerait le jeu a chaque image
  const place = o => o && typeof o === 'object' && Number.isInteger(o.x) && Number.isInteger(o.y);
  if (S.catas && typeof S.catas === 'object') {
    S.catas.feux = Array.isArray(S.catas.feux) ? S.catas.feux.filter(place).slice(0, 8) : [];
    S.catas.pannes = Array.isArray(S.catas.pannes) ? S.catas.pannes.filter(place).slice(0, 400) : [];
  } else delete S.catas;
  if (S.commerce && typeof S.commerce === 'object') {
    const date = o => o && typeof o === 'object' && Object.keys(o).every(k => typeof o[k] !== 'number' || isFinite(o[k]));
    S.commerce.offres = Array.isArray(S.commerce.offres) ? S.commerce.offres.filter(o => date(o) && isFinite(o.fin)).slice(0, 6) : [];
    S.commerce.cargos = Array.isArray(S.commerce.cargos) ? S.commerce.cargos.filter(o => date(o) && isFinite(o.debut) && isFinite(o.fin)).slice(0, 6) : [];
  } else delete S.commerce;
  if (!S.lignes || typeof S.lignes !== 'object' || Array.isArray(S.lignes)) S.lignes = {};
  for (const k in S.lignes) if (!PV.LIGNES.some(l => l.id === S.lignes[k])) delete S.lignes[k];
  if (!S.bats.some(b => b.id === 'mairie')) throw new Error('mairie');
}
PV.charger = function () {
  sauverBloque = false;                 // (partie importee : maintenant chargee)
  let brut = null;
  try { brut = JSON.parse(localStorage.getItem(CLE)); } catch (e) { }
  if (!brut || typeof brut !== 'object' || brut.v !== 1 || !Array.isArray(brut.bats) || !brut.bats.length) { PV.nouvellePartie(); return 0; }
  // ancienne grille de 64 cases : les indices (y * 64 + x) passent a la nouvelle largeur
  if (!brut.m || brut.m !== M) {
    const m0 = brut.m || 64, conv = k => ((k / m0) | 0) * M + (k % m0);
    brut.routes = (Array.isArray(brut.routes) ? brut.routes : []).map(conv);
    const cles = o => { const r = {}; for (const k in o || {}) r[conv(+k)] = o[k]; return r; };
    brut.coupes = cles(brut.coupes);
    brut.stylesRoute = cles(brut.stylesRoute);
    brut.aCouper = (Array.isArray(brut.aCouper) ? brut.aCouper : []).map(conv);
    brut.lignes = cles(brut.lignes);
    brut.m = M;
  }
  if (Object.prototype.hasOwnProperty.call(brut, '__proto__')) delete brut['__proto__'];
  assainir(brut, 0);
  S = Object.assign(etatVide(), brut);
  try { nettoyer(); } catch (e) {
    try { localStorage.setItem(CLE + '_abimee', localStorage.getItem(CLE)); } catch (x) { }
    PV.nouvellePartie(); return 0;
  }
  if (!isFinite(S.argent)) S.argent = 0;
  if (!isFinite(S.xp)) S.xp = 0;
  if (S.nom !== undefined) S.nom = String(S.nom).replace(/[<>&\x22]/g, '').trim().slice(0, 24);
  for (const k in S.stylesRoute) if (!PV.STYLES_ROUTE.some(s => s.id === S.stylesRoute[k])) delete S.stylesRoute[k];
  if (!PV.STYLES_ROUTE.some(s => s.id === S.styleDefaut)) S.styleDefaut = 'goudron';
  // batiments qui n'existent plus (ancienne ferme) : retires et rembourses
  S.bats = S.bats.filter(b => {
    if (b && Object.prototype.hasOwnProperty.call(PV.DEF, b.id)) return true;
    S.argent += b.invest || 0;
    return false;
  });
  delete S.grange; delete S.commandes;
  // avant les chiffres realistes (PV.ECHELLE), tout etait 4 fois plus petit
  if (!brut.echelle) {
    S.popMax = (S.popMax || 0) * PV.ECHELLE;
    for (const b of S.bats) if (b.hab) b.hab *= PV.ECHELLE;
  }
  S.echelle = PV.ECHELLE;
  // anciennes sauvegardes : route nationale ajoutee la ou la place est libre,
  // et les habitants en route au moment de quitter sont arrives
  for (const k of ROUTES_FIXES) if (S.routes.indexOf(k) < 0) S.routes.push(k);
  // avant le remplissage progressif, les logements etaient pleins d'office
  for (const b of S.bats) {
    if (PV.DEF[b.id].pop && b.hab === undefined) b.hab = b.habite === false ? 0 : (b.niv >= 1 ? PV.DEF[b.id].pop * multPop(b.niv) : 0);
    delete b.habite; delete b.venant;
    if (!b.taille) b.taille = PV.DEF[b.id].modele || PV.DEF[b.id].size;
  }
  // avant les terrains, la carte grandissait toute seule : on offre les
  // parcelles ou se trouvent deja des batiments
  for (const b of S.bats) {
    const n = taille(b);
    for (const [x, y] of [[b.x, b.y], [b.x + n - 1, b.y + n - 1]]) {
      const [px, py] = parcelleDe(x, y), cle = px + ',' + py;
      if (PV.enZone(x, y) && S.terrains.indexOf(cle) < 0) S.terrains.push(cle);
    }
  }
  if (S.fleuve === undefined) choisirFleuve(); else calculerFleuve();
  reindexer();
  S.routes = S.routes.filter(k => !occ[k]);
  reindexer();
  // rien n'a avance pendant que le jeu etait ferme : pas de gains hors ligne
  // (mais un cadeau de retour, voir evenements.js)
  PV.absence = S.dernier ? Date.now() - S.dernier : 0;
  PV.decalerTemps(Date.now() - (S.dernier || Date.now()));
};
PV.effacer = function () {
  if (!verifierOnglet()) return;
  if (!PV.BAC) try { localStorage.removeItem(CLE); } catch (e) { }
  PV.nouvellePartie();
};

})(window.PV = window.PV || {});
