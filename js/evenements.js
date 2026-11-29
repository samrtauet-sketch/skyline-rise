// ============================================================
//  Petite Ville - la vie de la ville au jour le jour :
//  defis quotidiens, catastrophes, embouteillages, commerce au port,
//  cadeau de retour
// ============================================================
'use strict';
(function (PV) {
const S = () => PV.etat(), M = PV.MAX;
// (a midi, un jour plus tot ou plus tard : juste meme les jours de changement d'heure, de 23 h ou 25 h)
const autreJour = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); };
const jourDe = t => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const rnd = n => Math.floor(Math.random() * n);
const arrondi = v => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1)); return Math.ceil(v / p) * p; };

// ================================================================ defis quotidiens
// Trois defis par jour ; les trois reussis ouvrent le coffre du jour. Les jours
// reussis d'affilee forment une serie : le coffre grossit avec elle.
const DEFIS = [
  { type: 'construire', ico: '🏗️', txt: n => 'Construire ' + n + ' bâtiments', cible: () => 3 + rnd(3) },
  { type: 'ameliorer', ico: '⬆️', txt: n => 'Lancer ' + n + ' améliorations', cible: () => 2 + rnd(2),
    si: () => S().bats.some(b => b.niv >= 1 && b.niv < PV.nivMax(b) && !PV.evolueSeul(b.id) && b.id !== 'mairie') },
  { type: 'gagner', ico: '💰', txt: n => 'Gagner ' + PV.fmt(n) + ' 💰', cible: () => arrondi(Math.max(500, PV.revenuReference() * 60 * 15)) },
  { type: 'couper', ico: '🪓', txt: n => 'Faire couper ' + n + ' arbres', cible: () => 3 + rnd(4), si: () => PV.compteFinis('bucheron') > 0 },
  { type: 'commerce', ico: '🚢', txt: n => 'Conclure ' + n + ' échanges au port', cible: () => 1 + rnd(2), si: () => PV.commerceOuvert() },
  { type: 'coffre', ico: '🎁', txt: () => 'Ouvrir le coffre bonus', cible: () => 1 },
  { type: 'routes', ico: '🛣️', txt: n => 'Tracer ' + n + ' cases de route', cible: () => 8 + rnd(10) }
];
function etatDefis() {
  const s = S(), auj = jourDe(Date.now());
  if (!s.defis || (s.defis.date !== auj && PV.horlogeFiable())) {
    const ancien = s.defis || {};
    const dispo = DEFIS.filter(d => !d.si || d.si()), liste = [];
    while (liste.length < (PV.avantage('defi4') ? 4 : 3) && dispo.length) {
      const d = dispo.splice(rnd(dispo.length), 1)[0];
      liste.push({ type: d.type, cible: d.cible(), n: 0 });
    }
    s.defis = { date: auj, liste, pris: false, serie: ancien.serie || 0, reussi: ancien.reussi || '' };
  }
  return s.defis;
}
PV.defis = () => etatDefis().liste;
PV.texteDefi = d => DEFIS.find(x => x.type === d.type).txt(d.cible);
PV.iconeDefi = d => DEFIS.find(x => x.type === d.type).ico;
PV.compterDefi = function (type, q) {
  if (!S()) return;
  for (const d of etatDefis().liste) if (d.type === type && d.n < d.cible) d.n = Math.min(d.cible, d.n + (q || 1));
};
PV.defisFinis = () => etatDefis().liste.every(d => d.n >= d.cible);
PV.coffreDefisDispo = () => PV.defisFinis() && !etatDefis().pris;
// serie : jours de suite ou les trois defis ont ete reussis
PV.serieDefis = function () {
  const e = etatDefis();
  return e.reussi === jourDe(autreJour(-1)) || e.reussi === e.date ? e.serie : 0;
};
PV.cartesCoffreDefis = () => 4 + Math.min(3, Math.floor((PV.serieDefis() + 1) / 3));
PV.prendreCoffreDefis = function () {
  const e = etatDefis();
  if (!PV.coffreDefisDispo()) return null;
  e.serie = PV.serieDefis() + 1;
  e.reussi = e.date;
  e.pris = true;
  // (encaissees tout de suite : fermer le coffre ou la page avant « Ouvrir » ne fait rien perdre)
  const cartes = PV.tirerCartes(4 + Math.min(3, Math.floor(e.serie / 3)), 1);
  cartes.forEach(PV.encaisserCarte);
  cartes.dejaEncaissees = true;
  return cartes;
};
// les compteurs : on se branche sur les actions du joueur
const brancher = (nom, apres) => {
  const f = PV[nom];
  PV[nom] = function () { const r = f.apply(this, arguments); apres(r, arguments); return r; };
};
brancher('construire', r => { if (r && r.ok) PV.compterDefi('construire'); });
brancher('ameliorer', r => { if (r && r.ok) PV.compterDefi('ameliorer'); });
brancher('tracerRoute', r => { if (r && r.ok) PV.compterDefi('routes', r.n || 1); });
brancher('gagner', (r, a) => { if (a[0] > 0) PV.compterDefi('gagner', a[0]); });

// ================================================================ catastrophes
// Une fois la ville sortie de sa protection : de temps en temps un incendie,
// une panne de centrale ou une crue du fleuve. Les camions des casernes viennent
// eteindre les feux ; on peut aussi payer (ou regarder une pub) pour les arreter.
function catas() {
  const s = S();
  if (!s.catas) s.catas = { prochaine: Date.now() + 8 * 60e3, feux: [], pannes: [], crue: 0 };
  if (!s.catas.foret) s.catas.foret = {};          // feu de foret : case -> debut
  return s.catas;
}
const batEn = (x, y) => S().bats.find(b => b.x === x && b.y === y);
PV.oublierDegats = function (b) {
  const p = S().catas && S().catas.pannes;
  if (p) for (let i = p.length - 1; i >= 0; i--) if (p[i].x === b.x && p[i].y === b.y) p.splice(i, 1);
};
// (index par case, refait quand les listes changent ou au plus tard toutes les 0,1 s :
// apres un seisme, des dizaines de pannes, et ces deux fonctions sont tres appelees)
let idxCatas = null;
function indexCatas() {
  const c = catas(), now = performance.now();
  if (idxCatas && idxCatas.feux === c.feux && idxCatas.pannes === c.pannes && idxCatas.nf === c.feux.length && idxCatas.np === c.pannes.length && idxCatas.f0 === c.feux[c.feux.length - 1] && idxCatas.p0 === c.pannes[c.pannes.length - 1] && now - idxCatas.t < 100) return idxCatas;
  const f = new Map(), p = new Map();
  for (const x of c.feux) if (!f.has(x.x * 4096 + x.y)) f.set(x.x * 4096 + x.y, x);
  for (const x of c.pannes) if (!p.has(x.x * 4096 + x.y)) p.set(x.x * 4096 + x.y, x);
  return (idxCatas = { f, p, feux: c.feux, pannes: c.pannes, nf: c.feux.length, np: c.pannes.length, f0: c.feux[c.feux.length - 1], p0: c.pannes[c.pannes.length - 1], t: now });
}
PV.feuSur = b => { const c = catas(); return c.feux.length ? indexCatas().f.get(b.x * 4096 + b.y) || null : null; };
PV.panneSur = b => { const c = catas(); return c.pannes.length ? indexCatas().p.get(b.x * 4096 + b.y) || null : null; };
PV.crueEnCours = () => catas().crue > Date.now();
// au bord du fleuve : une case de l'emprise touche l'eau (a une case pres)
PV.inondable = function (b) {
  if (PV.centreFleuve(0) === null) return false;
  const n = PV.taille(b);
  for (let y = b.y - 1; y <= b.y + n; y++) for (let x = b.x - 1; x <= b.x + n; x++) if (PV.fleuve(x, y) && !PV.estRoute(x, y)) return true;
  return false;
};
PV.inonde = b => PV.crueEnCours() && !PV.DEF[b.id].cote && PV.inondable(b);
// un batiment touche par une catastrophe ne fonctionne plus
PV.horsService = b => !!(PV.feuSur(b) || PV.panneSur(b) || PV.inonde(b));
// Pas de portee : la caserne la plus proche intervient partout, mais plus elle
// est loin, plus le camion met de temps (et plus le feu dure). Renvoie la duree
// du feu en secondes, ou 0 sans caserne (le feu dure alors 90 s et abime le batiment).
PV.couvertPompiers = function (b) {
  const n = PV.taille(b);
  let best = Infinity;
  for (const t of S().bats) {
    if (t.id !== 'pompiers' || t.niv < 1) continue;
    const dx = Math.max(0, b.x - t.x, t.x - (b.x + n - 1)), dy = Math.max(0, b.y - t.y, t.y - (b.y + n - 1));
    best = Math.min(best, (dx + dy) / (1 + 0.25 * (t.niv - 1)));      // une grande caserne a des camions plus rapides
  }
  return best === Infinity ? 0 : Math.round(Math.min(80, 14 + best * 1.6));
};
// ================================================================ pompiers
// Un incendie grandit (de 0 a 1 : a 1, le batiment a brule et perd un niveau).
// Les casernes envoient de vrais camions par les routes : un bouchon ou un
// accident sur le trajet les retarde, et pendant ce temps le feu grandit.
// Sur place, chaque camion l'eteint petit a petit : plus il y en a, plus ca va
// vite. Une caserne a autant de camions que son niveau (+1), mais il faut des
// pompiers (ses employes) pour les conduire. Un camion pris ailleurs n'est pas
// disponible : avec une seule caserne, deux feux en meme temps, c'est long.
PV.CROISSANCE_FEU = 1 / 55;          // par seconde : ~50 s pour bruler sans secours
PV.LANCE_CAMION = 0.05;              // extinction par camion sur place et par seconde (niveau 1)
PV.VITESSE_URGENCE = 1.35;           // sirene : ils roulent plus vite (mais restent coinces dans un bouchon)
const croissanceFeu = b => PV.CROISSANCE_FEU / (1 + 0.25 * (PV.taille(b) - 1));
PV.camionsMax = b => (b.id === 'pompiers' && b.niv >= 1 && !b.chantier ? 1 + Math.max(1, b.niv) : 0);
// camions qu'on peut faire rouler : il faut des pompiers (employes) pour les conduire
PV.camionsCaserne = function (b) {
  if (!PV.camionsMax(b) || PV.horsService(b) || !PV.desservi(b)) return 0;
  const u = PV.utilisation(b), r = PV.renfortPompiers() ? 2 : 0;       // (le renfort vient avec ses equipes)
  return (u <= 0 ? 0 : Math.max(1, Math.round(PV.camionsMax(b) * Math.min(1, u)))) + r;
};
// renfort (pub) : 2 camions de plus par caserne pendant 10 minutes
PV.renfortPompiers = () => !!(S() && S().renfortPompiers > Date.now());
PV.activerRenfortPompiers = () => { S().renfortPompiers = Date.now() + 10 * 60e3; };
let missionsP = [];
const sortis = new Map();            // caserne -> camions dehors
PV.camionsDehors = b => sortis.get(b) || 0;
PV.missionsPompiers = () => missionsP;
PV.oublierPompiers = () => { missionsP = []; sortis.clear(); };
const lesCasernes = () => S().bats.filter(b => b.id === 'pompiers' && b.niv >= 1);
PV.casernesDispo = () => lesCasernes().some(c => PV.camionsCaserne(c) > 0);
const centreB = b => { const n = PV.taille(b); return [b.x + n / 2, b.y + n / 2]; };
// temps de trajet estime (en secondes) : chaque case compte selon sa fluidite
// (bouchons, accidents)
function dureeTrajet(ch, depuis) {
  let t = 0;
  for (let i = depuis || 0; i < ch.length; i++) {
    const k = ch[i];
    t += 1 / (1.4 * PV.VITESSE_URGENCE * Math.max(0.2, PV.fluidite ? PV.fluidite(k % M, (k / M) | 0) : 1));
  }
  return t;
}
// la caserne qui arrivera le plus vite (parmi les 3 plus proches qui ont un camion libre)
function choisirCaserne(cible) {
  const [cx, cy] = centreB(cible);
  const libres = lesCasernes().filter(c => PV.camionsDehors(c) < PV.camionsCaserne(c));
  const d = c => { const [x, y] = centreB(c); return Math.abs(x - cx) + Math.abs(y - cy); };
  libres.sort((a, b) => d(a) - d(b));
  let best = null;
  for (const c of libres.slice(0, 3)) {
    const ch = PV.trajet && PV.trajet(c, cible);
    if (!ch || ch.length < 2) continue;
    const t = dureeTrajet(ch);
    if (!best || t < best.t) best = { c, ch, t };
  }
  return best;
}
function lancerCamion(choix, opts) {
  const m = Object.assign({ caserne: choix.c, etape: 'aller', depart: Date.now(), eta: choix.t }, opts);
  m.v = PV.lancerVehicule(choix.ch, { modele: 'pompier', col: 0xd42a20, service: true, urgence: true, auBout: () => auBoutCamion(m) });
  missionsP.push(m);
  sortis.set(choix.c, PV.camionsDehors(choix.c) + 1);
}
function finMission(m) {
  const i = missionsP.indexOf(m);
  if (i < 0) return;
  missionsP.splice(i, 1);
  sortis.set(m.caserne, Math.max(0, PV.camionsDehors(m.caserne) - 1));
}
// le camion rentre a sa caserne
function rentrerCamion(m) {
  const v = m.v;
  v.stationne = false; v.attente = 0;
  m.etape = 'retour';
  const ch = S().bats.indexOf(m.caserne) >= 0 && PV.trajetDepuis ? PV.trajetDepuis(v.k, m.caserne) : null;
  if (!ch || !PV.repartir(v, ch, 0.5)) { v.fini = true; finMission(m); }
}
const pres = (k, x, y, r) => Math.hypot(k % M + 0.5 - x, ((k / M) | 0) + 0.5 - y) <= r;
const foretAutour = k => Object.keys(catas().foret).some(c => pres(+c, (k % M) + 0.5, ((k / M) | 0) + 0.5, 4));
function auBoutCamion(m) {
  const v = m.v;
  if (m.etape === 'retour') { finMission(m); return; }
  // arrive : s'il y a encore le feu, il se gare et arrose
  if (m.foret ? foretAutour(v.k) : catas().feux.indexOf(m.feu) >= 0) {
    m.etape = 'arrose'; m.arrive = Date.now();
    v.fini = false; v.stationne = true; v.attente = 1e9;
    return;
  }
  rentrerCamion(m);
}
// un camion gare arrose les arbres en feu a moins de 3,5 cases
function foretArrosee(x, y) {
  for (const m of missionsP) if (m.foret && m.etape === 'arrose' && pres(m.v.k, x + 0.5, y + 0.5, 3.5)) return true;
  return false;
}
function finFeu(f, b, eteint) {
  const c = catas(), i = c.feux.indexOf(f);
  if (i >= 0) c.feux.splice(i, 1);
  for (const m of missionsP.slice()) if (m.feu === f && m.etape === 'arrose') rentrerCamion(m);
  if (!b) return;
  if (eteint) PV.notifier('catastropheFin', { type: 'feu', b, ok: true });
  else {
    if (b.niv > 1) b.niv--;
    PV.notifier('catastropheFin', { type: 'feu', b, ok: false });
  }
}
// un feu bien installe peut gagner les batiments qui le touchent
function propager(b, dt) {
  const c = catas();
  if (c.feux.length >= 8) return;
  const n = PV.taille(b);
  for (const o of S().bats) {
    if (o === b || o.niv < 1 || o.chantier || o.id === 'mairie' || PV.DEF[o.id].sansRoute) continue;
    const m = PV.taille(o);
    if (o.x > b.x + n || o.x + m < b.x || o.y > b.y + n || o.y + m < b.y) continue;
    if (Math.random() > 0.012 * dt || PV.feuSur(o)) continue;
    c.feux.push({ x: o.x, y: o.y, debut: Date.now(), int: 0.05 });
    PV.notifier('catastrophe', { type: 'feu', b: o, pompiers: PV.casernesDispo(), propage: true });
  }
}
// la route (reliee) la plus proche d'une des cases en feu, a 4 cases au plus
function routePres(cases) {
  const res = PV.reseau ? PV.reseau() : null;
  let best = null, bd = 4.01;
  for (const r of S().routes) {
    if (res && !res[r]) continue;
    const rx = r % M, ry = (r / M) | 0;
    for (const k of cases) {
      const d = Math.hypot(rx - k % M, ry - ((k / M) | 0));
      if (d < bd) { bd = d; best = r; }
    }
  }
  return best;
}
let horlogePompiers = 0;
PV.majPompiers = function (dt) {
  const c = catas();
  // camions disparus (route demolie sous leurs roues...) : la place se libere
  if (missionsP.length) {
    const roulent = new Set(PV.vehicules ? PV.vehicules() : []);
    for (const m of missionsP.slice()) if (!roulent.has(m.v)) finMission(m);
    // feu eteint autrement (le joueur a paye) : ceux qui arrosaient rentrent
    for (const m of missionsP.slice()) if (m.etape === 'arrose' && !m.foret && c.feux.indexOf(m.feu) < 0) rentrerCamion(m);
  }
  // chaque feu grandit ; les camions sur place l'eteignent
  for (const f of c.feux.slice()) {
    const b = batEn(f.x, f.y);
    if (!b) { finFeu(f, null); continue; }
    if (!(f.int >= 0)) f.int = 0.1;
    let lance = 0;
    for (const m of missionsP) if (m.feu === f && m.etape === 'arrose') lance += PV.LANCE_CAMION * (1 + 0.25 * (Math.max(1, m.caserne.niv) - 1));
    f.int += (croissanceFeu(b) - lance) * dt;
    if (f.int <= 0) finFeu(f, b, true);
    else if (f.int >= 1) finFeu(f, b, false);
    else if (f.int > 0.6) propager(b, dt);
  }
  horlogePompiers += dt;
  if (horlogePompiers < 0.5) return;
  horlogePompiers = 0;
  // des camions pour chaque feu : les plus avances d'abord, plus de camions s'il est gros
  for (const f of c.feux.slice().sort((a, b) => (b.int || 0) - (a.int || 0))) {
    const b = batEn(f.x, f.y);
    if (!b) continue;
    const voulus = Math.min(4, 1 + (f.int > 0.35) + (f.int > 0.65) + (PV.taille(b) > 1));
    let n = 0;
    for (const m of missionsP) if (m.feu === f && m.etape !== 'retour') n++;
    for (; n < voulus; n++) { const ch = choisirCaserne(b); if (!ch) break; lancerCamion(ch, { feu: f, cible: b }); }
  }
  // feu de foret : les camions vont a la route la plus proche des arbres en feu
  const cases = Object.keys(c.foret).map(Number);
  for (const m of missionsP.slice()) if (m.foret && m.etape === 'arrose' && !foretAutour(m.v.k)) rentrerCamion(m);
  if (!cases.length) return;
  const voulus = Math.min(5, Math.ceil(cases.length / 5));
  let n = 0;
  for (const m of missionsP) if (m.foret && m.etape !== 'retour') n++;
  for (let essai = 0; n < voulus && essai < 2; essai++) {
    const libres = cases.filter(k => !foretArrosee(k % M, (k / M) | 0) &&
      !missionsP.some(m => m.foret && m.etape === 'aller' && pres(m.vers, k % M + 0.5, ((k / M) | 0) + 0.5, 3.5)));
    if (!libres.length) break;
    const r = routePres(libres);
    if (r === null) break;
    const cible = { x: r % M, y: (r / M) | 0, taille: 1 }, ch = choisirCaserne(cible);
    if (!ch) break;
    lancerCamion(ch, { foret: true, cible, vers: r });
    n++;
  }
};
// ou en est un incendie (pour la fiche du batiment)
PV.etatFeu = function (b) {
  const f = PV.feuSur(b);
  if (!f) return null;
  let surPlace = 0, enRoute = 0, eta = Infinity;
  for (const m of missionsP) {
    if (m.feu !== f) continue;
    if (m.etape === 'arrose') surPlace++;
    else if (m.etape === 'aller') { enRoute++; eta = Math.min(eta, dureeTrajet(m.v.chemin || [], m.v.i || 0)); }
  }
  const casernes = lesCasernes();
  return { int: Math.max(0, Math.min(1, f.int || 0)), surPlace, enRoute, eta: enRoute ? eta : 0,
    reste: (1 - (f.int || 0)) / croissanceFeu(b), casernes: casernes.length,
    sansPompiers: casernes.length > 0 && !casernes.some(c => PV.camionsCaserne(c) > 0),
    occupes: casernes.some(c => PV.camionsCaserne(c) > 0) && !casernes.some(c => PV.camionsDehors(c) < PV.camionsCaserne(c)) };
};
PV.prixSecours = () => Math.max(200, Math.round(PV.revenuTotal() * 120));
// ---------------------------------------------------------------- grandes catastrophes
// Comme dans Cities: Skylines (Natural Disasters) : feu de foret, tsunami et
// tremblement de terre, tres rares. Les batiments touches sont endommages (ils
// ne produisent plus jusqu'a reparation) et les plus exposes perdent un niveau.
const DUREE_DEGATS = 240e3;
// facture des degats : la remise en etat coute une part de ce que vaut chaque
// batiment touche (plus s'il perd un niveau). Cher, mais pas de quoi ruiner la
// ville : au plus 4 min de revenus, et jamais plus que la moitie de la caisse
// au-dela d'une minute de revenus (une petite ville sans argent n'est pas ruinee).
let facture = 0;
const valeurBat = b => Math.max(PV.DEF[b.id].cost || 0, b.invest || 0);
function payerDegats(cause) {
  if (!(facture > 0)) return 0;
  const s = S(), plafond = Math.min(Math.max(0, s.argent) * 0.5, Math.max(0, PV.revenuTotal()) * 180) + Math.max(0, PV.revenuTotal()) * 60;   // (4 min de revenus au plus)
  const du = Math.round(Math.min(facture, Math.max(Math.min(1000, Math.max(0, s.argent)), plafond)));
  facture = 0;
  s.argent -= du;
  PV.notifier('degats', { cause, du });
  return du;
}
function endommager(b, cause, perte) {
  const c = catas(), now = Date.now();
  // une part de sa valeur, plus quelques dizaines de secondes de revenus de la ville
  facture += valeurBat(b) * (perte && b.niv > 1 ? 0.35 : 0.15) + Math.max(0, PV.revenuTotal()) * 60 * (perte && b.niv > 1 ? 0.6 : 0.4);
  if (perte && b.niv > 1) b.niv--;
  const p = PV.panneSur(b);
  if (p) { p.fin = Math.max(p.fin, now + DUREE_DEGATS); p.cause = p.cause || cause; }
  else c.pannes.push({ x: b.x, y: b.y, debut: now, fin: now + DUREE_DEGATS, cause });
}
// distance (en cases) d'un point a l'emprise d'un batiment
const distBat = (b, x, y) => { const n = PV.taille(b); return Math.hypot(Math.max(0, b.x - x, x - (b.x + n)), Math.max(0, b.y - y, y - (b.y + n))); };
// la secousse en cours (0 a 1) : l'ecran tremble
PV.secousse = function () {
  const s = catas().seisme;
  if (!s) return 0;
  const a = (Date.now() - s.debut) / 1000;
  return a < 0 || a > 9 ? 0 : Math.min(1, a * 2) * (1 - a / 9);
};
PV.seismeEnCours = () => PV.secousse() > 0 ? catas().seisme : null;
// le tsunami : la vague monte depuis la mer, puis l'eau se retire
PV.tsunamiEnCours = function () {
  const t = catas().tsunami;
  return t && Date.now() < t.fin ? t : null;
};
PV.niveauTsunami = function () {
  const t = PV.tsunamiEnCours();
  if (!t) return 0;
  const a = (Date.now() - t.debut) / (t.fin - t.debut);
  return a < 0.1 ? a / 0.1 : 1 - (a - 0.1) / 0.9;
};
PV.casesForetEnFeu = () => Object.keys(catas().foret).map(Number);
PV.foretEnFeu = (x, y) => catas().foret[y * M + x] !== undefined;
function declencherGrande(type) {
  const c = catas(), now = Date.now(), bats = S().bats.filter(b => b.niv >= 1 && !b.chantier);
  if (type === 'foret') {
    // un arbre pres de la ville prend feu
    if (!bats.length || Object.keys(c.foret).length) return false;
    for (let i = 0; i < 400; i++) {
      const b = bats[rnd(bats.length)], x = b.x + rnd(25) - 12, y = b.y + rnd(25) - 12;
      if (x < 0 || y < 0 || x >= M || y >= M || !PV.arbreEn(x, y) || PV.densiteForet(x, y) < 0.5) continue;
      c.foret[y * M + x] = now;
      c.foretBrule = 0;
      PV.notifier('catastrophe', { type, x, y, pompiers: PV.casernesDispo() });
      return true;
    }
    return false;
  }
  if (type === 'seisme') {
    if (!bats.length) return false;
    const e = bats[rnd(bats.length)], x = e.x + rnd(9) - 4, y = e.y + rnd(9) - 4, R = 12;
    c.seisme = { x, y, debut: now };
    let n = 0;
    for (const b of bats) {
      const d = distBat(b, x, y);
      if (d > R || Math.random() > 0.75 * (1 - d / R)) continue;
      endommager(b, 'seisme', d < R * 0.35 && Math.random() < 0.6);
      n++;
    }
    PV.notifier('catastrophe', { type, x, y, n });
    if (n) facture += Math.max(0, PV.revenuTotal()) * 120;     // secours, deblaiement
    payerDegats('seisme');
    return true;
  }
  if (type === 'tsunami') {
    // la vague vient du large et monte sur la ville basse
    const portee = 9 + rnd(5), haut = PV.PLAGE - portee;
    c.tsunami = { debut: now, fin: now + 150e3, portee };
    let n = 0;
    for (const b of bats) {
      const bas = b.y + PV.taille(b) - 1;
      if (bas < haut) continue;
      endommager(b, 'tsunami', bas >= PV.PLAGE - 4 && Math.random() < 0.7);
      n++;
    }
    PV.notifier('catastrophe', { type, n });
    if (n) facture += Math.max(0, PV.revenuTotal()) * 120;
    payerDegats('tsunami');
    return true;
  }
  return false;
}
// le feu de foret avance d'arbre en arbre ; les casernes a portee le freinent et l'eteignent
let horlogeForet = 0;
function majForet(dt) {
  const c = catas(), f = c.foret, cases = Object.keys(f);
  if (!cases.length) return;
  horlogeForet += dt;
  if (horlogeForet < 1.5) return;
  horlogeForet = 0;
  const now = Date.now(), nouveaux = [];
  for (const kk of cases) {
    const k = +kk, x = k % M, y = (k / M) | 0, pomp = foretArrosee(x, y), age = (now - f[kk]) / 1000;
    // propagation aux arbres voisins (le vent la pousse un peu)
    if ((c.foretBrule || 0) < 220 && cases.length + nouveaux.length < 90) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nx = x + dx, ny = y + dy, nk = ny * M + nx;
        if (nx < 0 || ny < 0 || nx >= M || ny >= M || f[nk] !== undefined || nouveaux.indexOf(nk) >= 0 || !PV.arbreEn(nx, ny)) continue;
        if (Math.random() < (pomp ? 0.03 : 0.16) * (dx && dy ? 0.6 : 1)) nouveaux.push(nk);
      }
      // une maison au bord de la foret prend feu
      for (const b of S().bats) {
        if (b.niv < 1 || b.chantier || PV.feuSur(b) || distBat(b, x + 0.5, y + 0.5) > 0.9 || Math.random() > 0.05) continue;
        facture += valeurBat(b) * 0.1;
        c.feux.push({ x: b.x, y: b.y, debut: now, int: 0.15 });
        PV.notifier('catastrophe', { type: 'feu', b, pompiers: PV.casernesDispo() });
      }
    }
    // l'arbre finit de bruler (plus vite si les pompiers arrosent)
    if (age > (pomp ? 6 : 12)) { delete f[kk]; PV.brulerArbre(k); c.foretBrule = (c.foretBrule || 0) + 1; }
  }
  for (const k of nouveaux) f[k] = now;
  if (!Object.keys(f).length) {
    PV.notifier('catastropheFin', { type: 'foret', n: c.foretBrule || 0 });
    // lutte contre le feu et terrains a nettoyer : selon la surface brulee
    facture += (c.foretBrule || 0) * Math.max(200, PV.revenuTotal() * 6);
    payerDegats('foret');
  }
}
PV.declencherGrande = declencherGrande;          // (tests)
PV.majForet = majForet;

function declencher(type) {
  if (type === 'foret' || type === 'seisme' || type === 'tsunami') return declencherGrande(type);
  const c = catas(), now = Date.now(), bats = S().bats.filter(b => b.niv >= 1 && !b.chantier && b.id !== 'mairie');
  if (type === 'feu') {
    const cand = bats.filter(b => !PV.DEF[b.id].sansRoute && !PV.feuSur(b));
    if (!cand.length) return false;
    const b = cand[rnd(cand.length)];
    c.feux.push({ x: b.x, y: b.y, debut: now, int: 0.1 });
    PV.notifier('catastrophe', { type, b, pompiers: PV.casernesDispo() });
    return true;
  }
  if (type === 'panne') {
    const cand = bats.filter(b => PV.DEF[b.id].service && PV.DEF[b.id].service.elec && !PV.panneSur(b));
    if (!cand.length) return false;
    const b = cand[rnd(cand.length)];
    c.pannes.push({ x: b.x, y: b.y, debut: now, fin: now + 180e3 });
    PV.notifier('catastrophe', { type, b });
    return true;
  }
  if (type === 'crue') {
    if (!bats.some(b => PV.inondable(b) && !PV.DEF[b.id].cote)) return false;
    c.crue = now + 120e3;
    PV.notifier('catastrophe', { type });
    return true;
  }
  return false;
}
PV.declencherCatastrophe = declencher;          // (tests)
PV.majCatastrophes = function () {
  const c = catas(), now = Date.now();
  // (les incendies grandissent et s'eteignent dans majPompiers)
  for (const p of c.pannes.slice()) if (now >= p.fin) { c.pannes.splice(c.pannes.indexOf(p), 1); const b = batEn(p.x, p.y); if (b) PV.notifier('catastropheFin', { type: 'panne', b, ok: true, cause: p.cause }); }
  if (c.seisme && now - c.seisme.debut > 10e3) delete c.seisme;
  if (c.tsunami && now >= c.tsunami.fin) delete c.tsunami;
  // la prochaine : seulement quand la ville n'est plus protegee
  if (PV.stats().pop < PV.PROTECTION) { c.prochaine = Math.max(c.prochaine, now + 5 * 60e3); return; }
  if (now < c.prochaine) return;
  c.prochaine = now + (6 + Math.random() * 8) * 60e3 * (PV.avantage('prudence') ? 2 : 1);
  // tres rarement, une grande catastrophe (environ 3 % des tirages chacune :
  // une fois toutes les 5 a 6 heures de jeu) ; le feu de foret est plus courant
  const r = Math.random();
  if (r < 0.03 && declencher('seisme')) return;
  if (r >= 0.03 && r < 0.06 && declencher('tsunami')) return;
  const types = ['feu', 'feu', 'panne', 'crue', 'foret'];
  for (let i = 0; i < 5; i++) if (declencher(types.splice(rnd(types.length), 1)[0])) break;
};
// le joueur intervient : en payant, ou en regardant une pub
PV.secourir = function (b, gratuit) {
  const c = catas(), f = PV.feuSur(b), p = PV.panneSur(b);
  if (!f && !p) return { ok: false, raison: 'Rien à réparer ici' };
  const prix = gratuit ? 0 : PV.prixSecours();
  if (S().argent < prix) return { ok: false, raison: 'Pas assez d\'argent' };
  S().argent -= prix;
  if (f) c.feux.splice(c.feux.indexOf(f), 1);
  if (p) c.pannes.splice(c.pannes.indexOf(p), 1);
  return { ok: true, feu: !!f };
};
PV.catastrophes = () => catas();

// ================================================================ trafic
// Comme dans Cities: Skylines : chaque actif part de chez lui en voiture vers
// les emplois libres les plus proches, par le plus court chemin sur les rues.
// Chaque case compte les voitures qui y passent vraiment ; une rue n'est
// bouchee que si elle en recoit plus qu'elle n'en absorbe. Les transports en
// commun retirent des voitures, une avenue en absorbe plus de deux fois plus.
const CAPACITE = { goudron: 1, paves: 0.8, terre: 0.6, avenue: 2.2, double: 3.2 };
PV.VOITURES_PAR_CASE = 400;            // voitures (aller) qu'une rue en goudron absorbe
const A_PIED = 3;                       // travail a 3 cases de rue ou moins : on y va a pied
let trafic = null, traficT = 0;
// cases de rue qui touchent un batiment (ses entrees)
function entrees(b) {
  const n = PV.taille(b), l = [];
  for (let i = 0; i < n; i++) for (const [x, y] of [[b.x + i, b.y - 1], [b.x + i, b.y + n], [b.x - 1, b.y + i], [b.x + n, b.y + i]]) {
    if (PV.estRoute(x, y)) l.push(y * M + x);
  }
  return l;
}
PV.carteTrafic = function () {
  if (trafic && Date.now() - traficT < 3000) return trafic;
  const s = S(), N = M * M, flux = new Float32Array(N);
  // lieux de travail : postes libres, rattaches a leurs entrees
  const postes = [], parCase = new Map();
  for (const b of s.bats) {
    const d = PV.DEF[b.id];
    if (!d.jobs || b.niv < 1 || b.chantier || b.id === 'mairie') continue;
    const e = entrees(b);
    if (!e.length) continue;
    const j = { libres: d.jobs * Math.pow(1.8, b.niv - 1) };
    postes.push(j);
    for (const k of e) { if (!parCase.has(k)) parCase.set(k, []); parCase.get(k).push(j); }
  }
  const pere = new Int32Array(N), vu = new Int32Array(N), file = new Int32Array(N), dist = new Int32Array(N);
  let tour = 0;
  for (const b of s.bats) {
    const d = PV.DEF[b.id];
    if (!d.pop || b.niv < 1 || b.chantier || b.id === 'mairie') continue;
    // la moitie des habitants travaille ; avec un bus ou un metro, beaucoup laissent la voiture
    let reste = (b.hab || 0) * 0.5 * (PV.transportPour && PV.transportPour(b) ? 0.45 : 1);
    if (reste < 1) continue;
    const dep = entrees(b);
    if (!dep.length) continue;
    tour++;
    let t = 0, q = 0;
    for (const k of dep) if (vu[k] !== tour) { vu[k] = tour; pere[k] = -1; dist[k] = 0; file[q++] = k; }
    // parcours en largeur : les emplois les plus proches d'abord
    while (t < q && reste > 0.5) {
      const k = file[t++], l = parCase.get(k);
      if (l) for (const j of l) {
        const pris = Math.min(reste, j.libres);
        if (pris <= 0) continue;
        j.libres -= pris; reste -= pris;
        if (dist[k] > A_PIED) for (let c = k; c >= 0; c = pere[c]) flux[c] += pris;     // tout le chemin jusqu'a la maison
      }
      const x = k % M, y = (k / M) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const nk = ny * M + nx;
        if (nx < 0 || ny < 0 || nx >= M || ny >= M || vu[nk] === tour || !PV.estRoute(nx, ny)) continue;
        vu[nk] = tour; pere[nk] = k; dist[nk] = dist[k] + 1; file[q++] = nk;
      }
    }
  }
  const c = new Float32Array(N);
  for (let k = 0; k < N; k++) if (flux[k]) c[k] = flux[k] / PV.VOITURES_PAR_CASE / (CAPACITE[PV.styleRoute(k % M, (k / M) | 0)] || 1);
  traficT = Date.now();
  return (trafic = c);
};
PV.invaliderTrafic = () => { trafic = null; };
PV.trafic = (x, y) => (x < 0 || y < 0 || x >= M || y >= M ? 0 : PV.carteTrafic()[y * M + x]);
// vitesse des voitures sur une case : normale jusqu'a 80 % de charge, puis ca ralentit
PV.vitesseTrafic = (x, y) => 1 / (1 + Math.max(0, PV.trafic(x, y) - 0.8) * 1.6);
// pire bouchon (mesure : voitures vraiment arretees) le long d'un batiment, de 0 a 1
PV.bouchonPres = function (b) {
  const n = PV.taille(b);
  let m = 0;
  if (PV.bouchon) for (let y = b.y - 1; y <= b.y + n; y++) for (let x = b.x - 1; x <= b.x + n; x++) m = Math.max(m, PV.bouchon(x, y));
  return m;
};

// ================================================================ commerce au port
// Une fois la grue et l'entrepot du port remis en etat, des cargos viennent
// acheter le bois et les minerais (plus cher qu'en ville) ou en livrer.
const VILLES = ['Rotterdam', 'Marseille', 'Lisbonne', 'Gênes', 'Anvers', 'Le Havre', 'Barcelone', 'Hambourg', 'Naples', 'Bordeaux'];
const RES = {
  bois: { ico: '🪵', nom: 'bûches', qte: [20, 70], prix: () => PV.prixBois(), stock: () => PV.stockBois(), ajouter: n => { PV.stockBois(); S().bois.quantite += n; } },
  charbon: { ico: '⚫', nom: 'charbon', qte: [30, 140], prix: () => PV.prixMinerai('charbon'), stock: () => PV.stockMinerai('charbon'), ajouter: n => PV.ajouterMinerai('charbon', n) },
  fer: { ico: '🟤', nom: 'fer', qte: [20, 90], prix: () => PV.prixMinerai('fer'), stock: () => PV.stockMinerai('fer'), ajouter: n => PV.ajouterMinerai('fer', n) },
  or: { ico: '🟡', nom: 'or', qte: [5, 30], prix: () => PV.prixMinerai('or'), stock: () => PV.stockMinerai('or'), ajouter: n => PV.ajouterMinerai('or', n) }
};
PV.RESSOURCES_COMMERCE = RES;
PV.commerceOuvert = () => PV.etapePort() >= 2;
const DUREE_CARGO = 50e3;
function commerce() {
  const s = S();
  if (!s.commerce) s.commerce = { offres: [], cargos: [], prochaine: 0, faits: 0 };
  return s.commerce;
}
function nouvelleOffre() {
  const ids = Object.keys(RES), res = ids[rnd(ids.length)], r = RES[res];
  const sens = res !== 'or' && Math.random() < 0.3 ? 'import' : 'export';
  const q = Math.round((r.qte[0] + Math.random() * (r.qte[1] - r.qte[0])) * (1 + 0.15 * (PV.palier() - 1)));
  const mult = sens === 'export' ? 1.4 + Math.random() * 0.9 : 2.35 + Math.random() * 0.25;
  return { id: Date.now() + '-' + rnd(1e6), sens, res, qte: q, prix: Math.max(10, Math.round(q * r.prix() * mult)), mult,
    ville: VILLES[rnd(VILLES.length)], fin: Date.now() + (6 + rnd(6)) * 60e3 };
}
PV.offresCommerce = function () {
  const c = commerce(), now = Date.now();
  c.offres = c.offres.filter(o => o.fin > now);
  if (c.offres.length < (PV.avantage('cargo4') ? 4 : 3) && now >= c.prochaine) { c.offres.push(nouvelleOffre()); c.prochaine = c.offres.length < 2 ? 0 : now + 90e3; }
  return c.offres;
};
PV.cargos = () => commerce().cargos;
PV.accepterOffre = function (id) {
  if (!PV.commerceOuvert()) return { ok: false, raison: 'Remets d\'abord en état la grue et l\'entrepôt du port' };
  const c = commerce(), o = c.offres.find(x => x.id === id);
  if (!o) return { ok: false, raison: 'Cette offre n\'est plus valable' };
  if (c.cargos.length >= 3) return { ok: false, raison: 'Le port est plein : attends qu\'un cargo reparte' };
  const r = RES[o.res];
  if (o.sens === 'export' && r.stock() < o.qte) return { ok: false, raison: (PV.langue && PV.langue() !== 'fr' ? PV.t('Pas assez :') + ' ' + PV.t(r.nom) : 'Pas assez ' + (/^[aeiouyéèêh]/i.test(r.nom) ? 'd' + String.fromCharCode(39) : 'de ') + r.nom) + ' (' + Math.floor(r.stock()) + ' / ' + o.qte + ')' };
  if (o.sens === 'import' && S().argent < o.prix) return { ok: false, raison: 'Pas assez d\'argent' };
  if (o.sens === 'export') r.ajouter(-o.qte); else S().argent -= o.prix;
  c.offres.splice(c.offres.indexOf(o), 1);
  c.cargos.push({ offre: o, debut: Date.now(), fin: Date.now() + DUREE_CARGO });
  c.prochaine = Date.now() + 60e3;
  return { ok: true, offre: o };
};
PV.majCommerce = function () {
  const c = commerce(), now = Date.now();
  for (const g of c.cargos.slice()) {
    if (now < g.fin) continue;
    c.cargos.splice(c.cargos.indexOf(g), 1);
    const o = g.offre;
    if (o.sens === 'export') PV.gagner(o.prix, false); else RES[o.res].ajouter(o.qte);
    c.faits++;
    PV.compterDefi('commerce');
    PV.notifier('cargo', o);
  }
};
// Vente automatique (reglage du port, active par defaut) : le port accepte
// tout seul les offres d'achat des cargos quand le stock suffit, en gardant
// une reserve pour les centrales (10 minutes de combustible).
PV.venteAuto = () => commerce().auto !== false;
PV.basculerVenteAuto = () => { commerce().auto = !PV.venteAuto(); return PV.venteAuto(); };
PV.reserveCommerce = res => {
  if (res !== 'bois' && res !== 'charbon') return 0;
  const bl = PV.bilanServices ? PV.bilanServices() : null;
  return bl ? Math.ceil((bl.combustible[res] || 0) * 600) : 0;
};
let autoT = 0;
function venteAuto() {
  if (!PV.commerceOuvert() || !PV.venteAuto() || Date.now() < autoT) return;
  autoT = Date.now() + 5000;
  const c = commerce();
  for (const o of c.offres.slice()) {
    if (o.sens !== 'export' || c.cargos.length >= 3) continue;
    if (RES[o.res].stock() - PV.reserveCommerce(o.res) < o.qte) continue;
    if (PV.accepterOffre(o.id).ok) { c.autoVentes = (c.autoVentes || 0) + 1; c.prochaine = Math.min(c.prochaine, Date.now() + 20e3); }
  }
}
// avancement d'un cargo : il arrive du large (0 -> 0.35), decharge, puis repart
PV.positionCargo = function (g) {
  const t = Math.min(1, (Date.now() - g.debut) / (g.fin - g.debut));
  return t;
};

// ================================================================ cadeau de retour
// Le temps s'arrete jeu ferme ; au retour (apres un quart d'heure ou plus),
// les habitants offrent un cadeau, triple avec une pub.

// ================================================================ boucle
PV.majEvenements = function (dt) {
  PV.majCatastrophes();
  majForet(dt);
  PV.majCommerce();
  PV.offresCommerce();
  venteAuto();
};

})(window.PV = window.PV || {});
