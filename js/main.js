// ============================================================
//  Petite Ville - boucle principale : rendu de la carte, camera,
//  voitures, bulles, apercu de pose, souris et tactile
// ============================================================
'use strict';
(function (PV) {
const TW = PV.TW, TH = PV.TH, M = PV.MAX, C = PV.C;
const iso = PV.iso;

const cv = document.getElementById('carte');
const g = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
const cam = { x: 0, y: TH * C, z: 1 };
PV.cam = cam;

// mode : null (selection), 'construire', 'demolir', 'couper', 'acheter', 'routes' (outil : tracer, effacer, peindre)
PV.mode = { type: null, id: null };
let survol = null;              // case sous le curseur {x, y}
let plan = null;                // resultat de PV.planifier pour l'apercu
let droit = null;                // clic droit en cours (glisser = zone)
let appuiLong = 0;               // minuterie de l'appui long (tactile)
let zoneSel = null;
let pointA = null;               // premier point d'une zone ou d'un trace (on clique le second)
const MODES_ZONE = ['couper', 'demolir', 'construire', 'acheter', 'routes', 'selection'];
PV.selection = null;
let voitures = [];

// rendu 3D (three.js) si possible ; ?rendu=2d pour forcer l'ancien rendu
let mode3d = false;
function redim() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  if (mode3d) PV.R3D.redim(W, H, DPR);
}
function activer3d() {
  if (!PV.R3D || /rendu=2d/.test(location.search)) return;
  const c3 = document.createElement('canvas');
  c3.id = 'scene3d';
  cv.parentNode.insertBefore(c3, cv);
  if (PV.R3D.init(c3)) {
    mode3d = true;
    PV.R3D.redim(W, H, DPR);
    PV.apercu = PV.R3D.apercu;              // vignettes des menus en 3D, comme la ville
    PV.appliquerQualite();
  }
  else c3.remove();
}
window.addEventListener('resize', redim);

// ---------------------------------------------------------------- reperes
const versEcran = (wx, wy) => [(wx - cam.x) * cam.z + W / 2, (wy - cam.y) * cam.z + H / 2];
function versCase(sx, sy) {
  const wx = (sx - W / 2) / cam.z + cam.x, wy = (sy - H / 2) / cam.z + cam.y;
  const a = wy / (TH / 2), b = wx / (TW / 2);
  return { x: Math.floor((a + b) / 2), y: Math.floor((a - b) / 2) };
}
// case de la carte -> point de l'ecran (la main du tutoriel)
PV.caseVersEcran = (x, y) => versEcran(...iso(x, y, 0));
// glisser la vue de quelques pixels d'ecran (la main du tutoriel ne doit pas viser sous le bandeau)
PV.glisserVue = function (dx, dy) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; };
PV.centrerSur = function (x, y) { const p = iso(x, y, 0); cam.x = p[0]; cam.y = p[1]; };

// ---------------------------------------------------------------- sol
function losange(x, y, fill) {
  const a = iso(x, y), b = iso(x + 1, y), c = iso(x + 1, y + 1), d = iso(x, y + 1);
  g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath();
  g.fillStyle = fill; g.fill();
}
// ---------------------------------------------------------------- textures du sol
// Petites images de bruit repetees : herbe, sable, roche, asphalte. Le sol n'a
// plus de quadrillage visible (on ne le montre qu'en mode construction).
function texture(base, taches, grain, graine) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const t = c.getContext('2d');
  t.fillStyle = base; t.fillRect(0, 0, 128, 128);
  let s = graine;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // taches douces (herbe plus seche / plus drue), repetees aux bords pour raccorder
  for (let i = 0; i < 26; i++) {
    const x = r() * 128, y = r() * 128, rad = 8 + r() * 22, col = taches[Math.floor(r() * taches.length)];
    for (const [ox, oy] of [[0, 0], [128, 0], [-128, 0], [0, 128], [0, -128]]) {
      const gr = t.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      t.fillStyle = gr; t.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  // grain fin
  for (let i = 0; i < 1400; i++) {
    t.fillStyle = grain[Math.floor(r() * grain.length)];
    t.fillRect(Math.floor(r() * 128), Math.floor(r() * 128), 1, 1);
  }
  return c;
}
const TEX = {};
// pavés : pierres arrondies en rangées décalées, joints sombres
function canvasPaves(taille, pierre) {
  const c = document.createElement('canvas');
  c.width = c.height = taille;
  const t = c.getContext('2d');
  t.fillStyle = '#5a554c'; t.fillRect(0, 0, taille, taille);
  let s = 4242;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const h = pierre * 0.75, cols = ['#8e8676', '#9a9282', '#847c6c', '#a39b8a', '#7c7466'];
  for (let j = 0; j * h < taille; j++) for (let i = -1; i * pierre < taille; i++) {
    const x = i * pierre + (j % 2) * pierre / 2 + 1, y = j * h + 1;
    t.fillStyle = cols[(r() * cols.length) | 0];
    t.beginPath();
    if (t.roundRect) t.roundRect(x, y, pierre - 2, h - 2, pierre * 0.2); else t.rect(x, y, pierre - 2, h - 2);
    t.fill();
    t.fillStyle = 'rgba(255,255,255,.12)'; t.fillRect(x + 2, y + 1, pierre - 6, 1.5);
  }
  return c;
}
function motif(nom) {
  if (nom === 'paves' && !TEX[nom]) TEX[nom] = g.createPattern(canvasPaves(64, 8), 'repeat');
  if (!TEX[nom]) {
    const def = {
      possede: ['#7c9e55', ['rgba(150,165,80,.35)', 'rgba(60,100,45,.35)'], ['rgba(40,70,30,.35)', 'rgba(170,190,110,.35)']],
      vente: ['#748f52', ['rgba(140,150,80,.3)', 'rgba(55,90,42,.35)'], ['rgba(40,60,30,.35)', 'rgba(160,175,105,.3)']],
      loin: ['#687f4d', ['rgba(120,130,75,.3)', 'rgba(50,75,40,.35)'], ['rgba(35,50,28,.35)', 'rgba(140,150,95,.3)']],
      montagne: ['#7a8263', ['rgba(130,125,105,.4)', 'rgba(80,100,60,.4)'], ['rgba(50,55,45,.35)', 'rgba(160,160,140,.3)']],
      fleuve: ['#3f86a6', ['rgba(120,190,215,.45)', 'rgba(40,100,130,.4)'], ['rgba(30,80,110,.35)', 'rgba(170,220,235,.35)']],
      plage: ['#d6c69c', ['rgba(230,215,175,.5)', 'rgba(195,175,130,.4)'], ['rgba(160,140,100,.35)', 'rgba(245,235,205,.4)']],
      asphalte: ['#56595e', ['rgba(80,82,86,.4)', 'rgba(70,72,76,.4)'], ['rgba(40,42,46,.4)', 'rgba(110,112,116,.35)']],
      trottoir: ['#b3aea4', ['rgba(190,185,175,.4)', 'rgba(160,155,145,.4)'], ['rgba(130,125,118,.35)', 'rgba(205,200,190,.35)']],
      terre: ['#937654', ['rgba(170,140,100,.4)', 'rgba(120,95,65,.4)'], ['rgba(90,70,45,.35)', 'rgba(190,165,125,.3)']],
      beton: ['#aaa9a3', ['rgba(190,190,185,.35)', 'rgba(150,150,145,.35)'], ['rgba(120,120,115,.3)', 'rgba(210,210,205,.3)']]
    }[nom];
    TEX[nom] = g.createPattern(texture(def[0], def[1], def[2], nom.length * 7919 + 11), 'repeat');
  }
  return TEX[nom];
}
function quad(pts, fill) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath(); g.fillStyle = fill; g.fill();
}

// Route facon C:S : l'asphalte se raccorde aux cases voisines, les trottoirs
// et bordures ne sont que sur les cotes sans route, lignes blanches continues.
function dessinerRoute(x, y) {
  const R = (dx, dy) => PV.estRoute(x + dx, y + dy);
  const e = R(1, 0), o = R(-1, 0), s = R(0, 1), n = R(0, -1);
  const st = PV.styleRoute(x, y), m = st === 'terre' ? 0.12 : 0.17;
  const ax0 = x + (o ? 0 : m), ax1 = x + 1 - (e ? 0 : m), ay0 = y + (n ? 0 : m), ay1 = y + 1 - (s ? 0 : m);
  // trottoir (toute la case), puis chaussee ; chemin de terre : bordé d'herbe
  const e0 = 0.03;
  const bord = [iso(x - e0, y - e0), iso(x + 1 + e0, y - e0), iso(x + 1 + e0, y + 1 + e0), iso(x - e0, y + 1 + e0)];
  quad(bord, motif(st === 'terre' ? etatSol(x, y) : 'trottoir'));
  // la chaussee deborde un peu vers les cases de route voisines (pas de jointure)
  const bx0 = o ? ax0 - e0 : ax0, bx1 = e ? ax1 + e0 : ax1, by0 = n ? ay0 - e0 : ay0, by1 = s ? ay1 + e0 : ay1;
  quad([iso(bx0, by0), iso(bx1, by0), iso(bx1, by1), iso(bx0, by1)], motif({ goudron: 'asphalte', paves: 'paves', terre: 'terre', beton: 'beton' }[st] || 'asphalte'));
  if (st === 'double' && [e, o, s, n].filter(Boolean).length <= 2) {
    g.strokeStyle = '#5f8f45'; g.lineWidth = 3;
    if (e || o) { const [p, q] = [iso(o ? x : x + 0.5, y + 0.5), iso(e ? x + 1 : x + 0.5, y + 0.5)]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    if (n || s) { const [p, q] = [iso(x + 0.5, n ? y : y + 0.5), iso(x + 0.5, s ? y + 1 : y + 0.5)]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    g.lineWidth = 1;
  }
  if (st === 'terre') return;
  // bordures de trottoir : un trait clair cote trottoir, sombre cote route
  g.lineWidth = 1.2;
  const trait = (p, q) => {
    g.strokeStyle = 'rgba(30,30,32,.45)'; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
  };
  if (!n) trait(iso(ax0, ay0), iso(ax1, ay0));
  if (!s) trait(iso(ax0, ay1), iso(ax1, ay1));
  if (!o) trait(iso(ax0, ay0), iso(ax0, ay1));
  if (!e) trait(iso(ax1, ay0), iso(ax1, ay1));
  g.lineWidth = 1;
  // plaque d'egout de temps en temps
  if ((x * 31 + y * 17) % 7 === 0) {
    const [px, py] = iso(x + 0.62, y + 0.38);
    g.fillStyle = 'rgba(35,36,40,.55)'; g.beginPath(); g.ellipse(px, py, 2.6, 1.3, 0, 0, 7); g.fill();
  }
  if (st === 'paves') return;
  const [cx, cy] = iso(x + 0.5, y + 0.5);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const bras = DIRS.filter(([dx, dy]) => PV.estRoute(x + dx, y + dy));
  // lignes de rive continues, le long des trottoirs
  if (bras.length <= 2) {
    g.strokeStyle = 'rgba(235,235,230,.55)'; g.lineWidth = 0.8;
    const r = 0.08;
    const ligne = (p, q) => { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); };
    if (!n && (e || o)) ligne(iso(ax0, ay0 + r), iso(ax1, ay0 + r));
    if (!s && (e || o)) ligne(iso(ax0, ay1 - r), iso(ax1, ay1 - r));
    if (!o && (n || s)) ligne(iso(ax0 + r, ay0), iso(ax0 + r, ay1));
    if (!e && (n || s)) ligne(iso(ax1 - r, ay0), iso(ax1 - r, ay1));
    g.lineWidth = 1;
  }
  const gR = PV.grandRondEn(x, y);
  if (gR && x === gR.x0 + 1 && y === gR.y0 + 1) {
    // grand rond-point : un grand ilot au milieu du carre (dessine avec sa derniere case)
    const [ix, iy] = iso(gR.x0 + 1, gR.y0 + 1);
    g.beginPath(); g.ellipse(ix, iy, TW * 0.32, TH * 0.32, 0, 0, 7);
    g.fillStyle = '#5f9a48'; g.fill(); g.strokeStyle = '#f0f0ea'; g.lineWidth = 2; g.stroke(); g.lineWidth = 1;
  }
  if (bras.length >= 3 && PV.estRondPoint(x, y)) {
    // rond-point : ilot d'herbe borde de blanc
    const [ix, iy] = iso(x + 0.5, y + 0.5);
    g.beginPath(); g.ellipse(ix, iy, TW * 0.15, TH * 0.15, 0, 0, 7);
    g.fillStyle = '#5f9a48'; g.fill(); g.strokeStyle = '#f0f0ea'; g.lineWidth = 1.5; g.stroke(); g.lineWidth = 1;
  }
  if (bras.length >= 3) {
    // carrefour : passages pietons sur chaque branche, pas de ligne au centre
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (const [dx, dy] of bras) {
      for (let i = -2; i <= 2; i++) {
        const t = i * 0.13;
        // bandes perpendiculaires au bord, juste avant la sortie
        const px = x + 0.5 + dx * 0.36 + (dy ? t : 0), py = y + 0.5 + dy * 0.36 + (dx ? t : 0);
        const l = 0.1, w = 0.04;
        const q = dx
          ? [iso(px - l, py - w), iso(px + l, py - w), iso(px + l, py + w), iso(px - l, py + w)]
          : [iso(px - w, py - l), iso(px + w, py - l), iso(px + w, py + l), iso(px - w, py + l)];
        g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 4; k++) g.lineTo(q[k][0], q[k][1]); g.closePath(); g.fill();
      }
    }
    return;
  }
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.2; g.setLineDash([3, 3]);
  for (const [dx, dy] of bras) {
    const [ex, ey] = iso(x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5);
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke();
  }
  g.setLineDash([]); g.lineWidth = 1;
}
// sol : terrain a soi, terrain a vendre, terrain lointain, montagne, plage
// (chaque etat a sa texture, voir motif()) ; case de sol legerement agrandie : les voisines se chevauchent, sinon le
// lissage laisse apparaitre un fin quadrillage entre elles
function herbe(x, y, etat) {
  const e = 0.03;
  quad([iso(x - e, y - e), iso(x + 1 + e, y - e), iso(x + 1 + e, y + 1 + e), iso(x - e, y + 1 + e)], motif(etat));
}
function etatSol(x, y) {
  if (y >= PV.MER) return 'mer';
  if (PV.fleuve(x, y)) return 'fleuve';
  if (y >= PV.PLAGE) return 'plage';
  if (!PV.enZone(x, y)) return 'montagne';
  const [px, py] = PV.parcelleDe(x, y);
  if (PV.terrainPossede(px, py)) return 'possede';
  return PV.terrainAchetable(px, py) ? 'vente' : 'loin';
}
function fleurs(x, y) {
  const [cx, cy] = iso(x + 0.5, y + 0.5);
  const cols = ['rgba(235,230,210,.75)', 'rgba(215,190,90,.75)', 'rgba(190,130,150,.7)', 'rgba(160,140,190,.7)'];
  for (let i = 0; i < 3; i++) {
    const h = (x * 31 + y * 17 + i * 13) % 97;
    g.fillStyle = cols[(h + i) % 4];
    g.fillRect(cx - 14 + (h % 28), cy - 6 + ((h * 7) % 12), 2, 2);
  }
}

// ---------------------------------------------------------------- voitures
// teintes de voitures courantes : gris, noir, blanc, bleu nuit, rouge
const COUL_VOIT = [0xb8bcc2, 0x2e3238, 0xecebe6, 0x2f4a78, 0xa8322a, 0x6f7479, 0x7a8a96, 0x3d5a3a, 0x8a6a4a];
const hasard = t => t[Math.floor(Math.random() * t.length)];
// Tous les vehicules roulent a la meme vitesse, sans a-coups : le reste de
// deplacement est reporte d'une case a l'autre au lieu d'etre perdu.
const VITESSE = 1.4, VITESSE_PIETON = 0.32;
const voisinsRoute = k => {
  const x = k % M, y = (k / M) | 0, out = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (PV.estRoute(x + dx, y + dy)) out.push((y + dy) * M + x + dx);
  return out;
};
const versVoisin = k => { const v = voisinsRoute(k); return v.length ? hasard(v) : k; };
// errance : jamais de demi-tour sauf cul-de-sac
function auHasard(a, eviter) {
  const v = voisinsVoiture(a.k), sans = v.filter(k => k !== a.prec);
  let choix = sans.length ? sans : v;
  if (eviter) { const ok = choix.filter(k => !eviter.has(k)); if (ok.length) choix = ok; }
  if (choix.length < 2) return choix.length ? choix[0] : null;
  // les rues ou passent beaucoup de trajets attirent plus de voitures
  const poids = choix.map(k => 0.35 + Math.min(3, PV.trafic(k % M, (k / M) | 0)));
  let r = Math.random() * poids.reduce((s, p) => s + p, 0);
  for (let i = 0; i < choix.length; i++) if ((r -= poids[i]) < 0) return choix[i];
  return choix[choix.length - 1];
}
// Bouchons mesures au ralentissement : sur chaque case de rue, la vitesse
// reelle des voitures qui y passent comparee a leur vitesse libre. Fluidite
// 100 % : tout le monde roule normalement ; 30 % : on avance au pas. Une rue
// ou passent beaucoup de voitures sans ralentir reste fluide ; une rue vide
// redevient fluide peu a peu.
let bouchons = new Float32Array(M * M);
PV.bouchon = (x, y) => (x < 0 || y < 0 || x >= M || y >= M ? 0 : bouchons[y * M + x]);     // ralentissement, 0 a 1
PV.fluidite = (x, y) => 1 - PV.bouchon(x, y);
function mesurerBouchons(dt, parCase) {
  const k0 = Math.min(1, dt / 12), vide = Math.min(1, dt / 40);
  // (sans tableau intermediaire : cette boucle passe sur toutes les rues a chaque image)
  for (const k of PV.etat().routes) {
    const l = parCase.get(k);
    let somme = 0, n = 0;
    if (l) for (const v of l) if (v.ralenti !== undefined) { somme += v.ralenti; n++; }
    if (!n) { if (bouchons[k]) bouchons[k] -= bouchons[k] * vide; continue; }
    bouchons[k] += (somme / n - bouchons[k]) * k0;
  }
}
// fluidite moyenne de la ville (rues ou passent des voitures), de 0 a 1
// (appelee pour chaque logement : gardee un quart de seconde)
let fluidite = { t: -1e9, v: 1 };
PV.fluiditeVille = function () {
  const now = performance.now();
  if (now - fluidite.t < 250) return fluidite.v;
  let s = 0, n = 0;
  for (const k of PV.etat().routes) { s += bouchons[k]; n++; }
  return (fluidite = { t: now, v: n ? 1 - s / n : 1 }).v;
};
// demi-tour d'un vehicule : un demi-cercle d'une voie a l'autre (longueur de l'arc,
// en cases), pris avant de repartir dans l'autre sens
const DEMI_TOUR = Math.PI * 0.17;
function avancer(a, dt, vitesse, suivant, vehicule) {
  a.p += dt * vitesse;
  while (a.p >= 1 && !a.fini) {
    a.p -= 1;
    // direction du troncon qu'on quitte : sert a arrondir le virage suivant
    const dx = a.n % M - a.k % M, dy = ((a.n / M) | 0) - ((a.k / M) | 0);
    if (dx || dy) a.dirPrec = { dx, dy };
    a.prec = a.k; a.k = a.n;
    const n = suivant(a);
    if (n === null) { a.fini = true; a.p = 0; } else a.n = n;
    // retour sur ses pas : vrai demi-tour (progression negative = l'arc)
    if (vehicule && n !== null && n === a.prec) { a.p -= DEMI_TOUR; a.demi = true; }
  }
}
// Code de la route. Chaque vehicule regarde celui qui le precede sur sa voie
// (meme troncon, ou la case suivante) et ne le traverse jamais. Aux carrefours,
// priorite a droite : on s'arrete a la ligne (p = 0.5) pour laisser passer
// celui qui arrive de droite, et on attend que le carrefour soit libre ; au
// rond-point, on cede a ceux qui tournent deja. Quelques conducteurs presses
// grillent la priorite (mais ne rentrent dans personne). Une epave d'accident
// ne bloque pas : on la contourne au pas, et ceux d'en face ralentissent pour
// regarder. Tables refaites a chaque image : cout proportionnel au nombre de
// vehicules, utilisable meme sur petite machine.
// demi-longueurs (en cases) : l'ecart d'arret depend des deux vehicules
const DEMI_LONG = { corbillard: 0.22, berline: 0.2, citadine: 0.15, taxi: 0.2, suv: 0.21, camionnette: 0.21, camion: 0.3, bus: 0.32, scooter: 0.08 };
const demiLong = v => DEMI_LONG[v.modele] || 0.2;
const MARGE = 0.07, FREINAGE = 0.4, PATIENCE = 2.5, BLOCAGE = 45;
let idVehicule = 0;
const presse = v => v.urgence || v.id % 11 === 0;   // ~1 conducteur sur 11 ne respecte pas la priorite (les pompiers non plus)
function freinage(liste, dt) {
  const voie = new Map(), sortie = new Map(), entree = new Map(), epaves = [];
  for (const v of liste) {
    if (!v.id) v.id = ++idVehicule;
    if (v.fini || v.stationne) continue;          // (un camion de pompiers gare sur le bas-cote ne gene pas)
    if (v.accident > 0) { epaves.push(v); continue; }
    const cle = (v.k * M * M + v.n) * 2 + (v.file || 0);
    (voie.get(cle) || voie.set(cle, []).get(cle)).push(v);
    // dans la case k en partance : bloque ceux qui arrivent sur k (sauf en face)
    (sortie.get(v.k) || sortie.set(v.k, []).get(v.k)).push(v);
    // ceux qui vont entrer dans la case n
    (entree.get(v.n) || entree.set(v.n, []).get(v.n)).push(v);
  }
  for (const v of liste) {
    v.frein = 1; v.contourne = false;
    if (v.accident > 0 || v.attente > 0 || v.fini || v.k === v.n) continue;
    // marge restante avant un vehicule (0 = pare-chocs contre pare-chocs + MARGE)
    let phys = Infinity, regle = Infinity, lent = 1;
    const lv = demiLong(v), gene = (o, ecart) => { phys = Math.min(phys, ecart - lv - demiLong(o) - MARGE); };
    // meme troncon, devant
    // (a egalite parfaite, par exemple deux sorties du tunnel en meme temps : le plus ancien passe devant)
    for (const o of voie.get((v.k * M * M + v.n) * 2 + (v.file || 0))) if (o !== v && (o.p > v.p || (o.p === v.p && o.id < v.id))) gene(o, o.p - v.p);
    // case suivante : un vehicule qui en repart (pas celui d'en face qui vient vers nous)
    for (const s of sortie.get(v.n) || []) if (s.n !== v.k) gene(s, 1 - v.p + Math.max(0, s.p));
    const xn = v.n % M, yn = (v.n / M) | 0;
    const gR = PV.etat().grandsRonds ? PV.grandRondEn(xn, yn) : null;
    if (gR) {
      if (v.p > 0.3 && !dansRond(v.k, gR))
        for (const o of entree.get(v.n)) if (o !== v && dansRond(o.k, gR) && o.p > 0.2) phys = Math.min(phys, 0.5 - v.p);
    } else if (v.p > 0.3 && PV.estRondPoint(xn, yn)) {
      // rond-point : on cede le passage a ceux qui y sont deja engages
      for (const o of entree.get(v.n)) if (o !== v && o.k !== v.k && o.p > 0.8 && o.p > v.p) phys = Math.min(phys, 0.78 - v.p);
    } else if (v.p > 0.3 && voisinsRoute(v.n).length >= 3) {
      const dx = xn - v.k % M, dy = yn - ((v.k / M) | 0), droite = v.n - dy + dx * M, face = v.n + dx + dy * M;
      for (const o of entree.get(v.n)) {
        if (o === v || o.k === v.k || o.k === face) continue;     // meme file, ou celui d'en face
        // deja engage dans le carrefour : on attend qu'il soit passe
        if (o.p > 0.55 && o.p > v.p) { phys = Math.min(phys, 0.5 - v.p); continue; }
        // priorite a droite (sauf les presses)
        if (o.p > 0.3 && o.k === droite && !presse(v)) regle = Math.min(regle, 0.5 - v.p);
      }
    }
    // une epave sur la route : on ralentit fort et on la contourne
    for (const a of epaves) {
      const memeSens = a.k === v.k && a.n === v.n, sensInverse = a.k === v.n && a.n === v.k;
      if (memeSens && a.p > v.p - 0.25 && a.p - v.p < 1.1) { lent = Math.min(lent, 0.22); v.contourne = a.p - v.p < 0.7; }
      else if ((a.k === v.n && a.n !== v.k && a.p < 0.5 && v.p > 0.4) || (memeSens && a.p > v.p - 0.6)) lent = Math.min(lent, 0.3);
      else if (sensInverse || a.k === v.k || a.n === v.n) lent = Math.min(lent, 0.5);      // on regarde en passant
    }
    // priorite a droite trop longue (les quatre cotes attendent) : le plus ancien passe
    v.attRegle = regle < FREINAGE * 0.15 ? (v.attRegle || 0) + dt : 0;
    if (v.attRegle > PATIENCE) {
      const enAttente = entree.get(v.n).filter(o => o.p > 0.3 && o.attRegle > PATIENCE);
      if (enAttente.every(o => o.id >= v.id)) regle = Infinity;
    }
    const marge = Math.min(phys, regle);
    if (marge < FREINAGE) v.frein = Math.max(0, Math.min(1, marge / FREINAGE));
    v.frein *= lent;
    // bloque tres longtemps par un vehicule (embouteillage en boucle) : il
    // renonce et quitte la ville plutot que de passer a travers
    v.bloque = phys < FREINAGE * 0.15 ? (v.bloque || 0) + dt : 0;
    if (v.bloque > BLOCAGE) v.fini = true;
  }
}
// Pietons : ils vont de coin de trottoir en coin de trottoir (4 coins par case
// de route, cx et cy valant -1 ou 1). Le long d'une rue ils restent sur leur
// trottoir ; ils ne traversent la chaussee qu'aux carrefours, sur les passages
// pietons (cases a 3 ou 4 branches).
const BORD = 0.41;
const coinPieton = (k, cx, cy) => ({ x: k % M + 0.5 + cx * BORD, y: ((k / M) | 0) + 0.5 + cy * BORD });
function mouvementsPieton(q) {
  const x = q.k % M, y = (q.k / M) | 0, bras = voisinsRoute(q.k).length, out = [];
  const route = (dx, dy) => PV.estRoute(x + dx, y + dy);
  // le long d'un cote de la case : trottoir, ou passage pieton s'il coupe une branche
  if (!route(0, q.cy) || bras >= 3) out.push({ n: q.k, cx: -q.cx, cy: q.cy, l: 2 * BORD, passage: route(0, q.cy) });
  if (!route(q.cx, 0) || bras >= 3) out.push({ n: q.k, cx: q.cx, cy: -q.cy, l: 2 * BORD, passage: route(q.cx, 0) });
  // vers la case voisine, toujours sur le meme trottoir
  if (route(q.cx, 0)) out.push({ n: q.k + q.cx, cx: -q.cx, cy: q.cy, l: 1 - 2 * BORD });
  if (route(0, q.cy)) out.push({ n: q.k + q.cy * M, cx: q.cx, cy: -q.cy, l: 1 - 2 * BORD });
  return out;
}
function choisirPas(q) {
  const tous = mouvementsPieton(q);
  // pas de retour en arriere (sauf impasse) ; on traverse moins souvent qu'on ne longe
  const avant = tous.filter(m => !(m.n === q.pk && m.cx === q.pcx && m.cy === q.pcy));
  const choix = avant.length ? avant : tous;
  let total = 0;
  for (const m of choix) total += m.passage ? 0.4 : 1;
  let r = Math.random() * total;
  for (const m of choix) { r -= m.passage ? 0.4 : 1; if (r <= 0) return m; }
  return choix[choix.length - 1];
}
function placerPieton(q, k) {
  q.k = k; q.cx = Math.random() < 0.5 ? -1 : 1; q.cy = Math.random() < 0.5 ? -1 : 1;
  q.pk = null; q.p = 0;
  const m = choisirPas(q);
  q.n = m.n; q.tcx = m.cx; q.tcy = m.cy; q.l = m.l;
  return q;
}
function marcher(q, dt) {
  q.p += dt * VITESSE_PIETON;
  while (q.p >= q.l) {
    q.p -= q.l;
    q.pk = q.k; q.pcx = q.cx; q.pcy = q.cy;
    q.k = q.n; q.cx = q.tcx; q.cy = q.tcy;
    const m = choisirPas(q);
    q.n = m.n; q.tcx = m.cx; q.tcy = m.cy; q.l = m.l;
  }
}
function positionPieton(q) {
  if (q.etape) return positionPietonBut(q);
  const a = coinPieton(q.k, q.cx, q.cy), b = coinPieton(q.n, q.tcx, q.tcy), t = q.l ? Math.min(1, q.p / q.l) : 0;
  const dx = b.x - a.x, dy = b.y - a.y;
  return { x: a.x + dx * t, y: a.y + dy * t, axe: Math.abs(dx) > Math.abs(dy) ? 'x' : 'y', sens: Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy) || 1 };
}
// Accidents de la route : plus il y a de voitures et de bouchons, plus c'est
// frequent ; le verglas multiplie le risque (jusqu'a x5), un commissariat le reduit.
// Les vehicules touches restent immobilises 25 s (les autres les contournent).
const DUREE_ACCIDENT = 25;
PV.avantSauver.push(s => {
  s.accidentsEnCours = voitures.filter(v => v.accident > 0).map(v => { const o = {}; for (const c in v) if (v[c] === null || typeof v[c] !== 'object') o[c] = v[c]; return o; });
});
function accidents(dt) {
  const S = PV.etat(), roulent = voitures.filter(v => !v.chemin && !v.ligne && !v.accident && !(v.attente > 0) && v.k !== v.n);
  if (roulent.length < 4) return;
  const police = S.bats.some(b => b.id === 'police' && b.niv >= 1), vg = PV.verglas();
  const risque = roulent.length * 0.00012 * (1 + 4 * vg) * (police ? 0.75 : 1);
  if (Math.random() >= risque * dt) return;
  // de preference la ou ca freine (une voiture colle a celle de devant)
  const serres = roulent.filter(v => v.frein < 0.6);
  const v = hasard(serres.length && Math.random() < 0.7 ? serres : roulent);
  v.accident = DUREE_ACCIDENT;
  const devant = roulent.find(o => o !== v && o.k === v.k && o.n === v.n && o.p > v.p && o.p - v.p < 0.7);
  if (devant) devant.accident = DUREE_ACCIDENT;
  const d = S.deces || (S.deces = { naturels: 0, accidents: 0, morts: 0, jour: 0, auj: 0, hier: 0 });
  d.accidents++;
  const morts = Math.random() < 0.2 * (1 + vg) ? PV.deces(1, true) : 0;
  PV.UI.toast('💥 Accident de la route' + (vg > 0.3 ? ' sur le verglas' : '') + (morts ? ' · 1 mort' : ' · des blessés') + (police ? '' : ' (un commissariat en éviterait)'), 'erreur');
}
let pietons = [], premier = true;
// ---------------------------------------------------------------- habitants a pied
// Comme les voitures, personne ne marche pour rien : chaque passant sort d'un
// batiment (sa porte), longe les trottoirs et traverse aux passages pietons
// jusqu'a sa destination, puis y entre ou y fait ce qu'il est venu faire :
// travailler ou aller en classe (jusqu'a la fin de la journee), faire ses
// courses, boire un cafe en terrasse, se promener au parc, attendre le bus (il
// monte quand le bus s'arrete), se baigner dans la piscine de la villa. Ensuite
// il rentre chez lui. On marche peu : pas plus de 9 cases.
// batiments plus humains : les trois a la fois par defaut (?humain=0 : rendu
// d'origine ; ?humain=1 ou ?humain=1,3 : seulement celles-la, pour comparer)
const HUMAIN_Q = new URLSearchParams(location.search).get('humain');
const HV = HUMAIN_Q === null ? [1, 2, 3] : HUMAIN_Q.split(',').map(Number).filter(Boolean);
const H1 = HV.indexOf(1) >= 0, H2 = HV.indexOf(2) >= 0, H3 = HV.indexOf(3) >= 0, HUMAIN = HV.length > 0;
const A_PIED = 9;
const BUTS_PIETON = {
  travail: 'Va au travail à pied', ecole: 'Va à l\'école', sortieEcole: 'Rentre de l\'école', retour: 'Rentre chez lui',
  courses: 'Va faire ses courses', cafe: 'Va prendre un café', parc: 'Va se promener au parc', bus: 'Va prendre le bus', piscine: 'Va se baigner'
};
const ACTIVITES = { dedans: '', terrasse: 'Prend un café en terrasse', balade: 'Se promène au parc', jeu: 'Joue au parc', arret: 'Attend le bus', nage: 'Se baigne dans la piscine' };
PV.motifPieton = q => (q.etape === 'activite' && ACTIVITES[q.act] ? ACTIVITES[q.act] : BUTS_PIETON[q.but] || 'Se promène') +
  (q.vers && q.etape !== 'activite' && q.but !== 'retour' && q.but !== 'sortieEcole' ? ' (' + PV.DEF[q.vers.id].nom.toLowerCase() + ')' : '');
let lieuxP = null, lieuxPT = 0;
function lieuxPietons() {
  if (lieuxP && performance.now() - lieuxPT < 2000) return lieuxP;
  lieuxPT = performance.now();
  const l = { logements: [], emplois: [], commerces: [], cafes: [], ecoles: [], parcs: [], arrets: [], villas: [] };
  for (const b of PV.etat().bats) {
    if (b.niv < 1 || b.chantier || PV.ileEn(b.x, b.y)) continue;
    const d = PV.DEF[b.id];
    if (d.cat === 'habitat' && (b.hab || 0) >= 1) { l.logements.push(b); if (b.id === 'villa') l.villas.push(b); }
    if (d.jobs && d.cat !== 'services') l.emplois.push(b);
    if (d.cat === 'commerce') { l.commerces.push(b); if (b.id === 'boulangerie' || b.id === 'restaurant') l.cafes.push(b); }
    if (b.id === 'ecole' || b.id === 'lycee') l.ecoles.push(b);
    if (b.id === 'parc' || d.cat === 'plage') l.parcs.push(b);
    if (b.id === 'arret_bus') l.arrets.push(b);
  }
  return (lieuxP = l);
}
const distB = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
// le plus proche a pied parmi quelques-uns tires au hasard (null si tout est trop loin)
function procheAPied(liste, de) {
  let best = null, dB = A_PIED + 0.5;
  for (let i = 0; i < Math.min(8, liste.length); i++) {
    const b = liste[Math.floor(Math.random() * liste.length)];
    if (b === de) continue;
    const d = distB(b, de);
    if (d < dB) { dB = d; best = b; }
  }
  return best;
}
// les cases de route par ou l'on entre dans un batiment (un parc, sans route,
// se rejoint depuis la rue la plus proche, a 2 cases au plus)
function entrees(b) {
  const l = bordsRoute(b);
  if (l.length) return l;
  const n = PV.taille(b), res = PV.reseau(), out = [];
  for (let y = b.y - 2; y < b.y + n + 2; y++) for (let x = b.x - 2; x < b.x + n + 2; x++)
    if (PV.estRoute(x, y) && res[y * M + x]) out.push(y * M + x);
  return out;
}
// la porte (ou le point d'entree) d'un batiment vue depuis la case de route k,
// et le coin de trottoir qui lui fait face
function porte(b, k) {
  const n = PV.taille(b), x = k % M, y = (k / M) | 0;
  const px = Math.max(b.x + 0.15, Math.min(b.x + n - 0.15, x + 0.5)), py = Math.max(b.y + 0.15, Math.min(b.y + n - 0.15, y + 0.5));
  const cx = px < x + 0.5 - 0.01 ? -1 : px > x + 0.5 + 0.01 ? 1 : (Math.random() < 0.5 ? -1 : 1);
  const cy = py < y + 0.5 - 0.01 ? -1 : py > y + 0.5 + 0.01 ? 1 : (Math.random() < 0.5 ? -1 : 1);
  return { x: px, y: py, cx, cy };
}
// un trajet a pied du batiment de vers le batiment vers (null si impossible)
function trajetAPied(de, vers) {
  const ed = entrees(de), ev = entrees(vers);
  if (!ed.length || !ev.length) return null;
  const arr = new Set(ev);
  // on sort par la rue la plus proche de la destination
  ed.sort((a, b) => Math.hypot(a % M - vers.x, ((a / M) | 0) - vers.y) - Math.hypot(b % M - vers.x, ((b / M) | 0) - vers.y));
  const k0 = ed[0];
  const ch = arr.has(k0) ? [k0] : cheminCases(k0, arr);
  if (!ch || ch.length > 2 * A_PIED) return null;
  return { ch, sortie: porte(de, k0), entree: porte(vers, ch[ch.length - 1]) };
}
// les mouvements d'un coin de trottoir, sans toucher au passant
const mouvementsDe = (k, cx, cy) => mouvementsPieton({ k, cx, cy });
// le prochain pas vers la case suivante du chemin (ou vers le coin d'arrivee) :
// on cherche, dans la case, le coin le plus proche d'ou l'on peut passer
function prochainPas(q) {
  const dernier = q.i >= q.chemin.length - 1, suiv = dernier ? -1 : q.chemin[q.i + 1];
  const bon = (cx, cy) => (dernier ? cx === q.fin.cx && cy === q.fin.cy : mouvementsDe(q.k, cx, cy).some(m => m.n === suiv));
  if (dernier && bon(q.cx, q.cy)) return null;                       // arrive au coin face a la porte
  if (!dernier) { const m = mouvementsDe(q.k, q.cx, q.cy).find(m => m.n === suiv); if (m) return m; }
  // parcours des coins de la case (au plus 4)
  const vus = new Set([q.cx + ',' + q.cy]), file = [{ cx: q.cx, cy: q.cy, premier: null }];
  for (let t = 0; t < file.length; t++) {
    const c = file[t];
    for (const m of mouvementsDe(q.k, c.cx, c.cy)) {
      if (m.n !== q.k || vus.has(m.cx + ',' + m.cy)) continue;
      vus.add(m.cx + ',' + m.cy);
      const pr = c.premier || m;
      if (bon(m.cx, m.cy)) return pr;
      file.push({ cx: m.cx, cy: m.cy, premier: pr });
    }
  }
  // (rien par les trottoirs : il traverse ici, vers le bon coin)
  if (dernier) return { n: q.k, cx: q.fin.cx, cy: q.fin.cy, l: 2 * BORD, passage: true };
  const dx = suiv % M - q.k % M, dy = ((suiv / M) | 0) - ((q.k / M) | 0);
  return { n: q.k, cx: dx || q.cx, cy: dy || q.cy, l: 2 * BORD, passage: true };
}
// un trajet en ligne droite (porte -> trottoir, allee du parc...)
function ligne(q, x0, y0, x1, y1, ensuite) {
  q.etape = 'ligne'; q.lx0 = x0; q.ly0 = y0; q.lx1 = x1; q.ly1 = y1; q.p = 0; q.l = Math.max(0.01, Math.hypot(x1 - x0, y1 - y0)); q.ensuite = ensuite;
}
// partir du batiment de vers le batiment vers
function partir(q, de, vers, but) {
  const t = trajetAPied(de, vers);
  if (!t) return false;
  q.de = de; q.vers = vers; q.but = but; q.chemin = t.ch; q.i = 0; q.fin = t.entree; q.entreeP = t.entree;
  q.k = t.ch[0]; q.cx = t.sortie.cx; q.cy = t.sortie.cy;
  const c = coinPieton(q.k, q.cx, q.cy);
  ligne(q, t.sortie.x, t.sortie.y, c.x, c.y, 'marche');
  return true;
}
function commencerMarche(q) {
  q.etape = 'marche'; q.p = 0;
  const m = prochainPas(q);
  if (!m) { arriveCoin(q); return; }
  q.n = m.n; q.tcx = m.cx; q.tcy = m.cy; q.l = m.l;
}
// arrive au coin face a la destination : il entre (ou va a sa place)
function arriveCoin(q) {
  const c = coinPieton(q.k, q.cx, q.cy), pl = place(q);
  ligne(q, c.x, c.y, pl.x, pl.y, 'arrive');
}
// ou il va dans le batiment : sa porte, ou la place de son activite
const SIEGES = { boulangerie: [[0.245, 0.93, 0], [0.355, 0.93, Math.PI], [0.625, 0.93, 0], [0.735, 0.93, Math.PI]],
  restaurant: [[0.22, 0.83, 0], [0.34, 0.83, Math.PI], [0.47, 0.83, 0], [0.59, 0.83, Math.PI], [0.72, 0.83, 0], [0.84, 0.83, Math.PI]] };
const siegesPris = new Map();
function place(q) {
  const b = q.vers, n = PV.taille(b);
  q.act = 'dedans';
  if (q.but === 'cafe' && H2 && SIEGES[b.id]) {
    const pris = siegesPris.get(b) || siegesPris.set(b, new Set()).get(b);
    const nb = b.id === 'restaurant' ? 2 * Math.min(3, Math.max(1, b.niv)) : 4;     // (autant de tables que le batiment en dessine)
    const libres = SIEGES[b.id].map((s, i) => i).filter(i => i < nb && !pris.has(i));
    if (libres.length) { const i = hasard(libres), s = SIEGES[b.id][i]; pris.add(i); q.siege = i; q.act = 'terrasse'; q.ry = s[2]; return { x: b.x + s[0], y: b.y + s[1] }; }
  }
  if (q.but === 'parc') { q.act = q.enfant ? 'jeu' : 'balade'; return pointDans(b); }
  if (q.but === 'bus') { q.act = 'arret'; return { x: (q.entreeP.x + coinPieton(q.k, q.cx, q.cy).x) / 2, y: (q.entreeP.y + coinPieton(q.k, q.cx, q.cy).y) / 2 }; }
  return q.entreeP;
}
const pointDans = b => { const n = PV.taille(b); return { x: b.x + 0.2 + Math.random() * (n - 0.4), y: b.y + 0.2 + Math.random() * (n - 0.4) }; };
// combien de temps il reste (en secondes de jeu reel), selon ce qu'il fait
function duree(q) {
  const h = PV.heureJeu();
  if (q.but === 'travail') return Math.max(15, Math.min(70, (17 - h) * 6));       // jusqu'a 17 h
  if (q.but === 'ecole') return Math.max(15, Math.min(60, (16.5 - h) * 6));       // jusqu'a 16 h 30
  if (q.but === 'courses') return 12 + Math.random() * 15;
  if (q.but === 'cafe') return 18 + Math.random() * 22;
  if (q.but === 'parc') return 25 + Math.random() * 25;
  if (q.but === 'bus') return 45;
  if (q.but === 'piscine') return 20 + Math.random() * 15;
  return 0;
}
// fin de l'activite : il rentre chez lui (ou c'est fini s'il est chez lui)
function rentrer(q) {
  if (q.siege !== undefined) { const p = siegesPris.get(q.vers); if (p) p.delete(q.siege); q.siege = undefined; }
  const chez = q.chez;
  if (!chez || chez === q.vers || PV.etat().bats.indexOf(chez) < 0) { q.fini = true; return; }
  const but = q.but === 'ecole' ? 'sortieEcole' : 'retour', depuis = q.vers;
  // sortir : de sa place a la porte, puis la rue
  if (!partir(q, depuis, chez, but)) { q.fini = true; return; }
  q.chez = chez;
  q.act = null;
}
function arrive(q) {
  if (q.but === 'retour' || q.but === 'sortieEcole') { q.fini = true; return; }
  q.etape = 'activite'; q.reste = duree(q); q.t = 0;
  if (q.act === 'dedans') q.cache = true;
}
// un nouveau passant, selon l'heure ; null si personne ne sort maintenant
function tirerButPieton() {
  const h = PV.heureJeu();
  const p = h >= 7 && h < 9 ? { ecole: 3, travail: 2.5, cafe: 1.2, bus: 2 }
    : h >= 9 && h < 12 ? { courses: 3, parc: 2, cafe: 1.5, bus: 1, piscine: 0.6 }
    : h >= 12 && h < 14 ? { cafe: 3, courses: 1.5, parc: 1.2, piscine: 0.8 }
    : h >= 14 && h < 16.5 ? { courses: 2.5, parc: 2.5, piscine: 1, bus: 1 }
    : h >= 16.5 && h < 18 ? { sortieEcole: 3, retour: 2.5, courses: 1.5, parc: 1.5 }
    : h >= 18 && h < 22 ? { retour: 2.5, cafe: 2.5, parc: 0.8, bus: 0.6 }
    : { retour: 1.5, cafe: 0.4 };
  let r = Math.random() * Object.values(p).reduce((a, b) => a + b, 0);
  for (const k in p) if ((r -= p[k]) < 0) return k;
  return 'courses';
}
const TENUES_N = 8;
function nouveauPieton() {
  const l = lieuxPietons(), but = tirerButPieton();
  if (!l.logements.length) return null;
  const q = { id: Math.floor(Math.random() * 1000), enfant: but === 'ecole' || but === 'sortieEcole' || (but === 'parc' && Math.random() < 0.4) || (but === 'piscine' && Math.random() < 0.5) };
  let de = null, vers = null;
  if (but === 'sortieEcole') { de = hasard(l.ecoles.length ? l.ecoles : [null]); vers = de && procheAPied(l.logements, de); }
  else if (but === 'retour') { const o = Math.random() < 0.6 ? l.emplois : l.commerces; de = o.length ? hasard(o) : null; vers = de && procheAPied(l.logements, de); }
  else if (but === 'piscine') {
    // de la villa a sa propre piscine : quelques pas dans le jardin
    if (!l.villas.length || !H2) return null;
    const v = hasard(l.villas), e = entrees(v);
    if (!e.length) return null;
    const pt = porte(v, e[0]);
    Object.assign(q, { but, de: v, vers: v, chez: v, act: 'nage', entreeP: pt });
    ligne(q, pt.x, pt.y, v.x + 0.85, v.y + 1.52, 'arrive');
    return q;
  } else {
    de = hasard(l.logements);
    const cible = { travail: l.emplois, ecole: l.ecoles, courses: l.commerces, cafe: l.cafes, parc: l.parcs, bus: l.arrets }[but];
    vers = cible && cible.length ? procheAPied(cible, de) : null;
  }
  if (!de || !vers || !partir(q, de, vers, but)) return null;
  q.chez = but === 'retour' || but === 'sortieEcole' ? vers : de;
  return q;
}
// un bus arrete a cet arret : ceux qui l'attendaient montent
function busA(arret) {
  for (const v of voitures) if (v.ligne && v.attente > 0 && Math.abs(v.k % M - arret.x) + Math.abs(((v.k / M) | 0) - arret.y) === 1) return true;
  return false;
}
function avancerPieton(q, dt) {
  const vit = VITESSE_PIETON * (q.enfant ? 1.15 : 1);
  if (q.etape === 'ligne') {
    q.p += dt * vit;
    if (q.ensuite === 'flane') q.reste -= dt;
    if (q.p < q.l) return;
    if (q.ensuite === 'marche') commencerMarche(q);
    else if (q.ensuite === 'arrive') arrive(q);
    else if (q.ensuite === 'flane') { q.etape = 'activite'; }
    else if (q.ensuite === 'sort') rentrer(q);
    return;
  }
  if (q.etape === 'marche') {
    q.p += dt * vit;
    while (q.p >= q.l && q.etape === 'marche') {
      q.p -= q.l;
      q.k = q.n; q.cx = q.tcx; q.cy = q.tcy;
      if (q.i < q.chemin.length - 1 && q.k === q.chemin[q.i + 1]) q.i++;
      const m = prochainPas(q);
      if (!m) { arriveCoin(q); return; }
      q.n = m.n; q.tcx = m.cx; q.tcy = m.cy; q.l = m.l;
    }
    return;
  }
  if (q.etape === 'activite') {
    q.reste -= dt; q.t += dt;
    // le batiment a disparu : il rentre
    if (PV.etat().bats.indexOf(q.vers) < 0) { q.cache = false; rentrer(q); return; }
    if (q.act === 'arret' && busA(q.vers)) { q.fini = true; return; }              // il monte dans le bus
    if ((q.act === 'balade' || q.act === 'jeu') && q.reste > 2) {
      // au parc : d'un point a un autre de l'allee
      const p = positionPieton(q), d = pointDans(q.vers);
      ligne(q, p.x, p.y, d.x, d.y, 'flane');
      if (q.act === 'jeu') q.l /= 1.6;
      return;
    }
    if (q.reste > 0) return;
    q.cache = false;
    if (q.but === 'bus') { rentrer(q); return; }
    // de sa place jusqu'a la porte, puis le trottoir
    const p = positionPieton(q);
    if (q.act === 'dedans') { rentrer(q); return; }
    ligne(q, p.x, p.y, q.entreeP ? q.entreeP.x : p.x, q.entreeP ? q.entreeP.y : p.y, 'sort');
    q.act = null;
  }
}
// position a l'ecran d'un passant (et sa pose : debout, assis, a la nage)
function positionPietonBut(q) {
  if (q.etape === 'ligne') {
    const t = Math.min(1, q.p / q.l), dx = q.lx1 - q.lx0, dy = q.ly1 - q.ly0;
    return { x: q.lx0 + dx * t, y: q.ly0 + dy * t, axe: Math.abs(dx) > Math.abs(dy) ? 'x' : 'y', sens: Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy) || 1, angle: Math.atan2(dy, dx), marche: true };
  }
  if (q.etape === 'activite') {
    const x = q.lx1, y = q.ly1;
    if (q.act === 'terrasse') return { x, y, axe: 'x', sens: 1, angle: q.ry === 0 ? 0 : Math.PI, pose: 'assis', marche: false };
    if (q.act === 'nage') { const a = q.t * 0.6; return { x: x + 0.07 * Math.sin(a), y: y + 0.03 * Math.cos(a), axe: 'x', sens: 1, angle: Math.cos(a) > 0 ? 0 : Math.PI, pose: 'nage', marche: false }; }
    return { x, y, axe: 'x', sens: 1, angle: (q.id % 4) * Math.PI / 2, marche: false };
  }
  const a = coinPieton(q.k, q.cx, q.cy), b = coinPieton(q.n, q.tcx, q.tcy), t = q.l ? Math.min(1, q.p / q.l) : 0;
  const dx = b.x - a.x, dy = b.y - a.y;
  return { x: a.x + dx * t, y: a.y + dy * t, axe: Math.abs(dx) > Math.abs(dy) ? 'x' : 'y', sens: Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy) || 1, angle: Math.atan2(dy, dx), marche: true };
}
// (un passant qu'on deplace a la main : il repart de la vers sa destination)
function replacerPieton(q, k) {
  if (!q.vers) return placerPieton(q, k);
  const ev = entrees(q.vers), ch = ev.indexOf(k) >= 0 ? [k] : cheminCases(k, new Set(ev));
  if (!ch) return q;
  q.chemin = ch; q.i = 0; q.k = k; q.cx = 1; q.cy = 1; q.fin = porte(q.vers, ch[ch.length - 1]); q.entreeP = q.fin; q.cache = false;
  if (q.etape === 'activite') q.etape = 'marche';
  commencerMarche(q);
  return q;
}

// la route nationale (du tunnel au premier carrefour) : les bus de la ville n'y vont pas
let nationale = null, nationaleV = '';
function routeNationale() {
  const sig = PV.etat().routes.length;
  if (nationale && sig === nationaleV) return nationale;
  nationaleV = sig; nationale = new Set();
  let k = PV.TUNNEL_K, prec = -1;
  while (k !== undefined && !nationale.has(k)) {
    const v = voisinsRoute(k).filter(x => x !== prec);
    if (v.length !== 1 && k !== PV.TUNNEL_K) break;      // premier carrefour : il reste a la ville
    nationale.add(k);
    if (v.length !== 1) break;
    prec = k; k = v[0];
  }
  return nationale;
}
PV.vehicules = () => voitures;

// ---------------------------------------------------------------- trajets
// Personne ne roule pour rien : chaque vehicule part d'un batiment (ou entre
// par le tunnel) pour aller quelque part, puis se gare et disparait. Le motif
// suit l'heure : on part travailler le matin, on rentre le soir, on fait ses
// courses dans la journee, on sort le soir ; les camionnettes livrent les
// commerces, les camions emportent ce que produit l'industrie ; des visiteurs
// viennent voir les loisirs et les merveilles.
const MOTIFS = {
  travail: 'Va au travail', retour: 'Rentre à la maison', courses: 'Va faire ses courses', sortie: 'Sort se détendre',
  livraison: 'Livre un commerce', export: 'Emporte la production hors de la ville', visite: 'Des visiteurs viennent voir la ville', depart: 'Des visiteurs repartent'
};
let lieux = null, lieuxT = 0;
function lesLieux() {
  if (lieux && performance.now() - lieuxT < 2000) return lieux;
  lieuxT = performance.now();
  const S = PV.etat(), l = { logements: [], emplois: [], commerces: [], loisirs: [], industries: [] };
  for (const b of S.bats) {
    if (b.niv < 1 || b.chantier || PV.ileEn(b.x, b.y) || !PV.desservi(b)) continue;
    const d = PV.DEF[b.id];
    if (d.cat === 'habitat' && (b.hab || 0) >= 1) l.logements.push(b);
    if (d.jobs) l.emplois.push(b);
    if (d.cat === 'commerce') l.commerces.push(b);
    if (d.cat === 'loisirs' || d.cat === 'plage' || d.cat === 'special') l.loisirs.push(b);
    if (d.cat === 'industrie' && d.jobs) l.industries.push(b);
  }
  return (lieux = l);
}
// le plus proche parmi quelques-uns tires au hasard (on ne traverse pas toute la ville pour une baguette)
function procheParmi(liste, de, n) {
  let best = null, dBest = Infinity;
  for (let i = 0; i < Math.min(n, liste.length); i++) {
    const b = liste[Math.floor(Math.random() * liste.length)];
    if (b === de) continue;
    const d = de ? Math.abs(b.x - de.x) + Math.abs(b.y - de.y) : 0;
    if (d < dBest) { dBest = d; best = b; }
  }
  return best;
}
// routes au bord d'un batiment
function bordsRoute(b) {
  const n = PV.taille(b), res = PV.reseau(), out = [];
  for (let i = 0; i < n; i++) for (const [x, y] of [[b.x + i, b.y - 1], [b.x + i, b.y + n], [b.x - 1, b.y + i], [b.x + n, b.y + i]])
    if (PV.estRoute(x, y) && res[y * M + x]) out.push(y * M + x);
  return out;
}
// Pour les vehicules : dans un grand rond-point on ne tourne que dans un sens
const dansRond = (n, g) => { const x = n % M, y = (n / M) | 0; return x >= g.x0 && x <= g.x0 + 1 && y >= g.y0 && y <= g.y0 + 1; };
function voisinsVoiture(k) {
  const v = voisinsRoute(k);
  if (!PV.etat().grandsRonds) return v;
  const a = PV.anneauSuivant(k);
  if (a < 0) return v;
  const g = PV.grandRondEn(k % M, (k / M) | 0);
  return v.filter(n => n === a || !dansRond(n, g));
}
// Conducteurs malins : le chemin le plus RAPIDE, pas le plus court. Chaque case
// coute le temps qu'on y met : plus elle bouchonne, plus elle coute ; un
// accident coute tres cher ; un carrefour a priorite fait perdre un peu de
// temps (moins avec un rond-point). Dijkstra sur les cases de route.
let epaves = new Set();
function coutCase(k) {
  let c = 1 / Math.max(0.25, 1 - bouchons[k]);
  if (epaves.has(k)) c += 25;
  if (voisinsRoute(k).length >= 3) {
    const x = k % M, y = (k / M) | 0;
    c += PV.etat().grandsRonds && PV.grandRondEn(x, y) ? 0.1 : PV.estRondPoint(x, y) ? 0.15 : 0.35;
  }
  return c;
}
const DIST = new Float64Array(M * M), MARQUE = new Int32Array(M * M), FERME = new Int32Array(M * M), PREC = new Int32Array(M * M);
let tourChemin = 0;
// departs : une ou plusieurs cases ; interdit : case ou on ne retourne pas au
// premier pas (pas de demi-tour) ; unPas : le depart ne compte pas comme arrivee
function cheminVoiture(departs, cibles, interdit, unPas) {
  const t = ++tourChemin, tasD = [], tasK = [];
  const pousser = (d, k) => {
    let i = tasD.length; tasD.push(d); tasK.push(k);
    while (i > 0) { const p = (i - 1) >> 1; if (tasD[p] <= d) break; tasD[i] = tasD[p]; tasK[i] = tasK[p]; i = p; }
    tasD[i] = d; tasK[i] = k;
  };
  const sortir = () => {
    const d = tasD[0], k = tasK[0], dl = tasD.pop(), kl = tasK.pop();
    if (tasD.length) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= tasD.length) break; if (c + 1 < tasD.length && tasD[c + 1] < tasD[c]) c++; if (tasD[c] >= dl) break; tasD[i] = tasD[c]; tasK[i] = tasK[c]; i = c; }
      tasD[i] = dl; tasK[i] = kl;
    }
    return [d, k];
  };
  for (const d of departs) { DIST[d] = 0; MARQUE[d] = t; PREC[d] = -1; pousser(0, d); }
  while (tasD.length) {
    const [d, k] = sortir();
    if (FERME[k] === t) continue;
    FERME[k] = t;
    if (cibles.has(k) && !(unPas && PREC[k] === -1)) {
      const ch = [];
      for (let c = k; c !== -1; c = PREC[c]) ch.push(c);
      return ch.reverse();
    }
    for (const n of voisinsVoiture(k)) {
      if (PREC[k] === -1 && n === interdit) continue;
      if (FERME[n] === t) continue;
      const nd = d + coutCase(n);
      if (MARQUE[n] !== t || nd < DIST[n]) { MARQUE[n] = t; DIST[n] = nd; PREC[n] = k; pousser(nd, n); }
    }
  }
  return null;
}
PV.fixerBouchon = (k, v) => { bouchons[k] = v; };          // (tests)
PV.circulerTest = (dt, n) => { for (let i = 0; i < n; i++) majCirculation(dt); };   // (tests : avance la circulation)
PV.cheminVoiture = (departs, cibles, interdit, unPas) => cheminVoiture(departs, cibles, interdit === undefined ? -1 : interdit, !!unPas);
// En route : si ca bouchonne devant (ou un accident), on cherche mieux depuis
// ici ; on change seulement si c'est nettement plus rapide (sans demi-tour)
let budgetDetours = 0;
function reorienter(a) {
  const ch0 = a.chemin, i0 = a.i;
  let gene = 0;
  for (let j = i0 + 1; j < Math.min(ch0.length, i0 + 9); j++) gene += bouchons[ch0[j]] + (epaves.has(ch0[j]) ? 3 : 0);
  if (gene < 0.6) return;
  budgetDetours--;
  const ch = cheminVoiture([a.k], new Set([ch0[ch0.length - 1]]), a.prec, true);
  if (!ch || ch.length < 2) return;
  let c0 = 0, c1 = 0;
  for (let j = i0 + 1; j < ch0.length; j++) c0 += coutCase(ch0[j]);
  for (let j = 1; j < ch.length; j++) c1 += coutCase(ch[j]);
  if (c1 < c0 * 0.85) { a.chemin = ch; a.i = 0; a.detours = (a.detours || 0) + 1; PV.detours = (PV.detours || 0) + 1; }
}
function suivreChemin(a) {
  if (budgetDetours > 0 && !a.stationne && a.chemin.length - a.i > 3 && (a.i & 1) === 0) reorienter(a);
  return ++a.i < a.chemin.length ? a.chemin[a.i] : null;
}
// plus court chemin par les routes, de la case k0 jusqu'a l'une des cases cibles
function cheminCases(k0, cibles) {
  const prec = new Map([[k0, -1]]), file = [k0];
  for (let t = 0; t < file.length; t++) {
    const k = file[t];
    if (cibles.has(k) && t > 0) { const ch = []; for (let c = k; c !== -1; c = prec.get(c)) ch.push(c); return ch.reverse(); }
    for (const v of voisinsRoute(k)) if (!prec.has(v)) { prec.set(v, k); file.push(v); }
  }
  return null;
}
// le motif d'un trajet selon l'heure de la ville
function tirerMotif() {
  const h = PV.heureJeu();
  const p = h >= 6 && h < 10 ? { travail: 5, courses: 1, livraison: 2.2, export: 0.6, visite: 1.2, retour: 0.4 }
    : h >= 10 && h < 16 ? { travail: 1, courses: 3.5, livraison: 2.4, export: 0.9, visite: 2, sortie: 1, retour: 1, depart: 0.8 }
    : h >= 16 && h < 20 ? { retour: 5, courses: 2, sortie: 1.6, livraison: 0.8, export: 0.4, depart: 1.2 }
    : { retour: 2, sortie: 2.2, livraison: 1, depart: 1, export: 0.5 };
  // plus la ville attire de touristes (merveilles, aeroport, gare), plus il vient de visiteurs
  const t = PV.tourisme();
  if (p.visite) p.visite *= t;
  if (p.depart) p.depart *= t;
  let r = Math.random() * Object.values(p).reduce((a, b) => a + b, 0);
  for (const k in p) if ((r -= p[k]) < 0) return k;
  return 'courses';
}
// vehicule du trajet : voiture des particuliers (ou taxi), camionnette, camion
function vehiculeMotif(motif, nbRoutes) {
  if (motif === 'livraison') return { modele: 'camionnette', col: hasard([0xf2f2f0, 0xf2f2f0, 0x3f7fd0, 0xd9483b]) };
  if (motif === 'export') return nbRoutes > 20 ? { modele: 'camion', col: hasard([0xd9483b, 0x3f7fd0, 0xf2f2f0, 0x3d8a4a, 0xe8a531]) } : { modele: 'camionnette', col: 0xf2f2f0 };
  const r = Math.random();
  if (r < 0.06 + Math.min(0.12, PV.compter('depot_taxi') * 0.04)) return { modele: 'taxi', col: 0xf2c230 };
  if (r < 0.2) return { modele: 'scooter', col: hasard([0xd9483b, 0xf2f2f0, 0x2e3238, 0x4ab0d0, 0xe8c040]) };
  if (r < 0.35) return { modele: 'suv', col: hasard(COUL_VOIT) };
  if (r < 0.65) return { modele: 'citadine', col: hasard(COUL_VOIT) };
  return { modele: 'berline', col: hasard(COUL_VOIT) };
}
// un nouveau trajet ; ou ! si rien de possible
function nouveauTrajet(nbRoutes, enCours) {
  const l = lesLieux(), motif = tirerMotif(), T = PV.TUNNEL_K;
  let de = null, vers = null, depart = null, arrivees = null;
  if (motif === 'travail') { de = procheParmi(l.logements, null, 1); vers = procheParmi(l.emplois, de, 4); }
  else if (motif === 'retour') { const o = Math.random() < 0.6 ? l.emplois : Math.random() < 0.5 ? l.commerces : l.loisirs; de = procheParmi(o, null, 1); vers = procheParmi(l.logements, de, 4); }
  else if (motif === 'courses') { de = procheParmi(l.logements, null, 1); vers = procheParmi(l.commerces, de, 4); }
  else if (motif === 'sortie') { de = procheParmi(l.logements, null, 1); vers = procheParmi(l.loisirs.length ? l.loisirs : l.commerces, de, 3); }
  else if (motif === 'livraison') { de = l.industries.length && Math.random() < 0.7 ? procheParmi(l.industries, null, 1) : null; vers = procheParmi(l.commerces, de, 3); if (!de) depart = T; }
  else if (motif === 'export') { de = procheParmi(l.industries, null, 1); arrivees = new Set([T]); }
  else if (motif === 'visite') { depart = T; vers = procheParmi(l.loisirs.length ? l.loisirs : l.commerces, null, 1); }
  else if (motif === 'depart') { de = procheParmi(l.loisirs.length ? l.loisirs : l.commerces, null, 1); arrivees = new Set([T]); }
  if (de) { const b = bordsRoute(de); if (!b.length) return null; depart = hasard(b); }
  if (vers) arrivees = new Set(bordsRoute(vers));
  if (depart === null || depart === undefined || !arrivees || !arrivees.size) return null;
  // pas deux vehicules qui sortent du meme endroit en meme temps
  if (enCours && voitures.some(o => o.k === depart && o.p < 0.5)) return null;
  const ch = cheminVoiture([depart], arrivees, -1, true);
  if (!ch || ch.length < 2) return null;
  return Object.assign({ k: ch[0], n: ch[1], i: 1, p: 0, chemin: ch, trajet: motif, de, but: vers, gare: !vers }, vehiculeMotif(motif, nbRoutes));   // (vers le tunnel : il file sans s'arreter)
}
// moins de monde la nuit, des pointes le matin et en fin d'journee
function activiteHeure() {
  const h = PV.heureJeu();
  return h < 5 ? 0.3 : h < 7 ? 0.55 : h < 9.5 ? 1 : h < 16 ? 0.8 : h < 19.5 ? 1 : h < 23 ? 0.6 : 0.4;
}
let horlogeTrajets = 0, horlogePietons = 0;
PV.motifVehicule = v => (v.trajet ? MOTIFS[v.trajet] : '');
PV.avancerCirculation = dt => majCirculation(dt);
PV.pietonsInfo = () => pietons.map(q => ({ q }));          // (tests)          // (tests : faire rouler la ville sans afficher)
// rues reliees et charge du trafic : elles changent lentement, revues 2 fois par seconde
let etatRues = null;
function lesRues() {
  const now = performance.now(), S = PV.etat();
  if (etatRues && now - etatRues.t < 500 && etatRues.routes0 === S.routes && etatRues.n === S.routes.length) return etatRues;
  const res = PV.reseau(), routes = S.routes.filter(k => res[k]);
  let charge = 0, surcharge = 0;
  for (const k of routes) { const t = PV.trafic(k % M, (k / M) | 0); charge += Math.min(2, t); surcharge += Math.max(0, Math.min(3, t) - 0.8); }
  return (etatRues = { t: now, routes0: S.routes, n: S.routes.length, routes, res, charge, surcharge });
}
function majCirculation(dt) {
  const { routes, res, charge, surcharge } = lesRues();
  const valide = a => PV.estRoute(a.k % M, (a.k / M) | 0) && PV.estRoute(a.n % M, (a.n / M) | 0);
  voitures = voitures.filter(v => !v.fini && valide(v));
  // (un passant qui sort d'un batiment ou y entre n'est pas sur la route : normal)
  pietons = pietons.filter(q => (q.etape && q.etape !== 'marche') || valide(q));
  // une ville ou les trajets depassent ce que les rues absorbent a plus de
  // voitures dehors : de vraies files se forment la ou c'est trop demande
  const q = mode3d ? PV.R3D.qualite() : 'moyenne', plafond = { haute: 70, moyenne: 55, basse: 35 }[q] || 55;
  const cible = Math.min(plafond + Math.min(plafond * 0.85, Math.floor(surcharge * 0.5)), Math.floor(routes.length / 3 + charge * 0.6));
  const errants = voitures.filter(v => v.trajet || (!v.chemin && !v.ligne)).length;
  const voulus = Math.round(cible * activiteHeure());
  if (premier) {
    // au lancement la ville est deja animee ; ensuite tout arrive par le tunnel
    premier = false;
    // accidents en cours lors de la sauvegarde : les voitures sont toujours la
    for (const a of PV.etat().accidentsEnCours || []) if (valide(a)) voitures.push(Object.assign({}, a));
    // des trajets deja en route, chacun a un endroit de son chemin
    let essais = 0;
    while (voitures.length < voulus && routes.length > 1 && essais++ < voulus * 4) {
      const v = nouveauTrajet(routes.length, false);
      if (!v) continue;
      v.i = 1 + Math.floor(Math.random() * (v.chemin.length - 1));
      v.k = v.chemin[v.i - 1]; v.n = v.chemin[v.i]; v.p = Math.random();
      if (voitures.some(o => o.k === v.k && o.n === v.n && Math.abs(o.p - v.p) < 0.5)) continue;
      voitures.push(v);
    }
  }
  // de nouveaux trajets, au rythme de la ville (quelques departs par seconde)
  horlogeTrajets += dt;
  for (let t = 0; t < 3 && errants + t < voulus && horlogeTrajets > 0.25; t++) {
    const v = nouveauTrajet(routes.length, true);
    if (v) { voitures.push(v); horlogeTrajets = 0; }
  }
  for (const v of voitures) {
    if (!v.id) v.id = ++idVehicule;
    const dbl = PV.styleRoute(v.k % M, (v.k / M) | 0) === 'double' && PV.styleRoute(v.n % M, (v.n / M) | 0) === 'double';
    v.file = dbl ? v.id % 2 : 0;
    // une epave devant : on se deporte vers le milieu de la route pour la contourner
    const cible = v.stationne ? 0.36 : v.contourne ? 0.02 : dbl ? (v.file ? 0.29 : 0.13) : 0.17;
    v.voie = v.voie === undefined ? cible : v.voie + (cible - v.voie) * Math.min(1, dt * 3);
  }
  accidents(dt);
  epaves = new Set();
  for (const v of voitures) if (v.accident > 0) epaves.add(v.k);
  budgetDetours = 4;                               // (quelques recalculs par image au plus)
  freinage(voitures, dt);
  const glisse = 1 - 0.25 * PV.verglas();       // sur le verglas, tout le monde roule moins vite
  // voitures par case : une voiture seule roule librement, meme sur une rue tres demandee
  const parCase = new Map();
  for (const v of voitures) if (!v.fini && !(v.accident > 0)) (parCase.get(v.k) || parCase.set(v.k, []).get(v.k)).push(v);
  // rue tres demandee : on y roule moins vite, sans jamais s'y figer (les files
  // d'attente, elles, se forment pour de vrai derriere les vehicules arretes)
  // (pas de ralentissement « calcule » : seules les vraies files derriere un vehicule arrete,
  // un accident ou un bus a son arret font baisser la fluidite)
  const ralenti = () => 1;
  for (const v of voitures) {
    // au pas ou a l'arret (pour la mesure des bouchons)
    // ralentissement de cette voiture par rapport a sa vitesse libre (un bus a
    // son arret ou la voiture accidentee elle-meme ne comptent pas)
    v.ralenti = v.accident > 0 || (v.attente > 0 && (v.ligne || v.service || v.trajet)) ? undefined : v.attente > 0 ? 1 : 1 - Math.min(1, v.frein * ralenti(v));
    // accidente : immobilise, puis la depanneuse l'emmene
    if (v.accident > 0) { v.accident -= dt; if (v.accident <= 0) v.fini = true; continue; }
    // un bus a l'arret : les passagers montent
    if (v.attente > 0) { v.attente -= dt; continue; }
    const dt0 = dt;
    dt *= v.frein * glisse * (v.urgence ? PV.VITESSE_URGENCE : 1);
    if (v.chemin) avancer(v, dt, VITESSE, suivreChemin, true);
    // les bus de la ville restent en ville ; une voiture qui rejoint le tunnel la quitte
    else if (v.ligne) avancer(v, dt * ralenti(v), VITESSE * 0.85, a => { const n = auHasard(a, routeNationale()); return n === PV.TUNNEL_K ? a.prec : n; }, true);
    else avancer(v, dt * ralenti(v), VITESSE, a => (a.k === PV.TUNNEL_K ? null : auHasard(a)), true);
    dt = dt0;
    if (v.fini && v.chemin && v.cible) arrivee(v.cible, v);
    // arrive : il se gare devant (un court arret), puis rentre au parking
    if (v.fini && v.trajet && !v.gare) { v.gare = true; v.fini = false; v.attente = 1.2; v.p = 0.35; }
    // vehicule de service (corbillard) arrive au bout de son trajet
    if (v.fini && v.auBout && v.chemin && v.i >= v.chemin.length) v.auBout(v);
  }
  mesurerBouchons(dt, parCase);
  // bus de la ville : seulement avec un depot ; ils s'arretent aux arrets
  const S = PV.etat(), arrets = S.bats.filter(b => b.id === 'arret_bus' && b.niv >= 1);
  const depot = PV.busEnService() && S.bats.find(b => b.id === 'depot_bus' && b.niv >= 1);
  const lesBus = voitures.filter(v => v.ligne);
  const cibleBus = depot ? Math.min(PV.flotteBus(), 1 + Math.ceil(arrets.length * 0.8), 20) : 0;
  if (lesBus.length < cibleBus && Math.random() < dt * 0.5) {
    const n = PV.taille(depot), sorties = [];
    for (let i = 0; i < n; i++) for (const [x, y] of [[depot.x + i, depot.y - 1], [depot.x + i, depot.y + n], [depot.x - 1, depot.y + i], [depot.x + n, depot.y + i]])
      if (PV.estRoute(x, y) && res[y * M + x]) sorties.push(y * M + x);
    if (sorties.length) {
      const k = hasard(sorties);
      voitures.push({ k, n: versVoisin(k), p: 0, modele: 'bus', col: hasard([0x3a7ad0, 0x3fa864, 0xe8a531]), ligne: true });
    }
  } else if (lesBus.length > cibleBus) { const v = lesBus[0]; v.fini = true; }
  const quais = new Set();
  for (const a of arrets) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (Math.abs(dx) + Math.abs(dy) === 1) quais.add((a.y + dy) * M + a.x + dx);
  for (const v of lesBus) {
    if (v.k !== v.dernier) { v.dernier = v.k; if (quais.has(v.k) && v.p < 0.6) v.attente = 2.2; }
  }
  // pietons sur les trottoirs, plus nombreux quand la ville grandit
  // (chacun a un but ; la nuit, presque personne dehors)
  const h = PV.heureJeu(), dehors = h < 6 || h >= 23 ? 0.12 : h < 7 ? 0.4 : h >= 21 ? 0.5 : 1;
  // (moins de monde sur un petit appareil : la qualite graphique donne le maximum)
  const qP = PV.R3D && PV.R3D.qualite ? PV.R3D.qualite() : 'haute', maxP = !H2 ? 45 : qP === 'haute' ? 110 : qP === 'moyenne' ? 70 : 40;
  const nbP = Math.round(Math.min(maxP, Math.floor(PV.stats().pop / ((H2 ? 10 : 20) * PV.ECHELLE))) * dehors);
  pietons = pietons.filter(q => !q.fini);
  const visibles = pietons.reduce((n, q) => n + (q.cache ? 0 : 1), 0);
  horlogePietons += dt;
  for (let t = 0; t < 3 && visibles + t < nbP && horlogePietons > 0.12 && pietons.length < nbP * 2.5 && routes.length > 1; t++) {
    const q = nouveauPieton();
    if (q) { pietons.push(q); horlogePietons = 0; }
  }
  for (const q of pietons) if (q.etape) avancerPieton(q, dt); else marcher(q, dt);
}

// rond-point : point d'entree (ou de sortie) sur l'anneau pour une direction donnee
const R_ANNEAU = 0.3;
const pointAnneau = (cx, cy, ux, uy, voie, signe) => {
  const r = Math.sqrt(R_ANNEAU * R_ANNEAU - voie * voie);
  return { x: cx + signe * ux * r - uy * voie, y: cy + signe * uy * r + ux * voie };
};
function rondPointVoie(a, x0, y0, x1, y1, d, voie) {
  // dans le rond-point (premiere moitie du troncon qui en sort)
  if (a.p < 0.5 && a.dirPrec && PV.estRondPoint(x0, y0)) {
    const cx = x0 + 0.5, cy = y0 + 0.5;
    const e = pointAnneau(cx, cy, a.dirPrec.dx, a.dirPrec.dy, voie, -1), s = pointAnneau(cx, cy, d.dx, d.dy, voie, 1);
    const t0 = Math.atan2(e.y - cy, e.x - cx), t1 = Math.atan2(s.y - cy, s.x - cx);
    let delta = ((t0 - t1) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    if (delta < 0.05) delta = 2 * Math.PI;
    const t = t0 - delta * (a.p / 0.5);
    return { x: cx + Math.cos(t) * R_ANNEAU, y: cy + Math.sin(t) * R_ANNEAU, axe: d.axe, sens: d.sens };
  }
  // sortie : de l'anneau jusqu'a la voie normale
  if (a.p >= 0.5 && a.dirPrec && PV.estRondPoint(x0, y0)) {
    const s = pointAnneau(x0 + 0.5, y0 + 0.5, d.dx, d.dy, voie, 1), u = (a.p - 0.5) / 0.5;
    const fx = x1 + 0.5 - d.dy * voie, fy = y1 + 0.5 + d.dx * voie;
    return { x: s.x + (fx - s.x) * u, y: s.y + (fy - s.y) * u, axe: d.axe, sens: d.sens };
  }
  // approche : du bord de la case jusqu'a l'entree sur l'anneau
  if (a.p > 0.5 && PV.estRondPoint(x1, y1)) {
    const e = pointAnneau(x1 + 0.5, y1 + 0.5, d.dx, d.dy, voie, -1), u = (a.p - 0.5) / 0.5;
    const bx = x0 + 0.5 + d.dx * 0.5 - d.dy * voie, by = y0 + 0.5 + d.dy * 0.5 + d.dx * voie;
    return { x: bx + (e.x - bx) * u, y: by + (e.y - by) * u, axe: d.axe, sens: d.sens };
  }
  return null;
}
function grandRondVoie(a, x0, y0, x1, y1, voie) {
  const g = PV.grandRondEn(x0, y0);
  if (!g) return null;
  const cx = g.x0 + 1, cy = g.y0 + 1, r = Math.SQRT1_2 + voie, lisse = s => s * s * (3 - 2 * s);
  const tk = Math.atan2(y0 + 0.5 - cy, x0 + 0.5 - cx);
  if (dansRond(y1 * M + x1, g)) {
    const tn = Math.atan2(y1 + 0.5 - cy, x1 + 0.5 - cx);
    let dl = tn - tk;
    while (dl > Math.PI) dl -= 2 * Math.PI;
    while (dl < -Math.PI) dl += 2 * Math.PI;
    const t = tk + dl * a.p;
    let x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r;
    // on arrive d'une rue : on rejoint l'anneau en douceur
    if (a.dirPrec && a.p < 0.35 && a.prec !== undefined && !dansRond(a.prec, g)) {
      const u = lisse(a.p / 0.35), ex = x0 + 0.5 - a.dirPrec.dy * voie, ey = y0 + 0.5 + a.dirPrec.dx * voie;
      x = ex + (x - ex) * u; y = ey + (y - ey) * u;
    }
    return { x, y, axe: x1 !== x0 ? 'x' : 'y', sens: (x1 - x0) || (y1 - y0) };
  }
  // sortie : de l'anneau vers la voie de la rue
  if (a.p >= 0.35) return null;
  const dx = x1 - x0, dy = y1 - y0, u = lisse(a.p / 0.35);
  const sx = cx + Math.cos(tk) * r, sy = cy + Math.sin(tk) * r;
  const px = x0 + 0.5 + dx * a.p - dy * voie, py = y0 + 0.5 + dy * a.p + dx * voie;
  return { x: sx + (px - sx) * u, y: sy + (py - sy) * u, axe: dx ? 'x' : 'y', sens: dx || dy };
}
// Position a l'ecran : on roule a droite. Le decalage de voie passe en douceur
// d'une direction a l'autre, ce qui arrondit les virages.
function position(a, voie) {
  const x0 = a.k % M, y0 = (a.k / M) | 0, x1 = a.n % M, y1 = (a.n / M) | 0;
  const dx = x1 - x0, dy = y1 - y0;
  if (dx || dy) a.dir = { axe: dx !== 0 ? 'x' : 'y', sens: dx || dy, dx, dy };
  const d = a.dir || { axe: 'x', sens: 1, dx: 1, dy: 0 };
  // demi-tour en cours : demi-cercle autour du centre de la case, de l'ancienne
  // voie vers la nouvelle, en avancant un peu vers le bout de la route
  if (a.demi && a.p < 0 && a.dirPrec) {
    const d0 = a.dirPrec, t = Math.PI * (1 + a.p / DEMI_TOUR);
    const o0x = -d0.dy * voie, o0y = d0.dx * voie;
    return { x: x0 + 0.5 + o0x * Math.cos(t) + d0.dx * voie * Math.sin(t), y: y0 + 0.5 + o0y * Math.cos(t) + d0.dy * voie * Math.sin(t),
      axe: d.axe, sens: d.sens, angle: Math.atan2(-o0y * Math.sin(t) + d0.dy * voie * Math.cos(t), -o0x * Math.sin(t) + d0.dx * voie * Math.cos(t)) };
  }
  // demi-tour fini : on est deja sur la bonne voie
  if (a.demi && a.p >= 0) { a.demi = false; a.dirPrec = { dx: d.dx, dy: d.dy }; }
  // rond-point : on tourne autour de l'ilot (sens inverse des aiguilles d'une montre)
  if (!a.demi && (dx || dy) && PV.etat().grandsRonds) {
    const gp = grandRondVoie(a, x0, y0, x1, y1, voie);
    if (gp) return gp;
  }
  if (voie < 0.3 && !a.demi && (dx || dy)) {
    const rp = rondPointVoie(a, x0, y0, x1, y1, d, voie);
    if (rp) return rp;
  }
  let ox = -d.dy * voie, oy = d.dx * voie;
  if (a.dirPrec && a.p < 0.4) {
    const s = a.p / 0.4, t = s * s * (3 - 2 * s);
    ox = -a.dirPrec.dy * voie * (1 - t) + ox * t;
    oy = a.dirPrec.dx * voie * (1 - t) + oy * t;
  }
  return { x: x0 + dx * a.p + 0.5 + ox, y: y0 + dy * a.p + 0.5 + oy, axe: d.axe, sens: d.sens };
}

// ---------------------------------------------------------------- emmenagement
// camion de demenagement : du tunnel jusqu'a la maison, par les routes
function cheminVers(b, depart) {
  const n = PV.taille(b), cibles = new Set();
  for (let i = 0; i < n; i++) {
    for (const [x, y] of [[b.x + i, b.y - 1], [b.x + i, b.y + n], [b.x - 1, b.y + i], [b.x + n, b.y + i]]) {
      if (PV.estRoute(x, y)) cibles.add(y * M + x);
    }
  }
  const d0 = depart === undefined ? PV.TUNNEL_K : depart;
  return cheminVoiture([d0], cibles, -1, false);
}
// une famille arrive par le tunnel en camion de demenagement
PV.emmenager = function (b, n) {
  const ch = cheminVers(b);
  if (!ch || ch.length < 2) return false;
  voitures.push({ k: ch[0], n: ch[1], i: 1, p: 0, chemin: ch, cible: b, famille: n || 1, modele: 'camionnette', col: [0xf08a3a, 0x3a8ae0, 0xe8e4dc, 0x5ab86a][voitures.length % 4] });
  return true;
};
PV.camionsEnRoute = () => voitures.filter(v => v.cible).length;
// une famille malheureuse s'en va : camion de la maison jusqu'au tunnel
PV.demenager = function (b, n) {
  const tb = PV.taille(b), bords = [];
  for (let i = 0; i < tb; i++) for (const [x, y] of [[b.x + i, b.y - 1], [b.x + i, b.y + tb], [b.x - 1, b.y + i], [b.x + tb, b.y + i]]) if (PV.estRoute(x, y)) bords.push(y * M + x);
  const ch = bords.length ? cheminVoiture(bords, new Set([PV.TUNNEL_K]), -1, false) : null;
  if (!ch || ch.length < 2) return false;
  voitures.push({ k: ch[0], n: ch[1], i: 1, p: 0, chemin: ch, part: true, famille: n || 1, modele: 'camionnette', col: 0x8a8f96 });
  return true;
};
// vehicules de service : trajet par les routes d'un batiment a un autre
PV.trajet = function (de, vers) {
  const n = PV.taille(de), res = PV.reseau();
  for (let i = 0; i < n; i++) for (const [x, y] of [[de.x + i, de.y + n], [de.x - 1, de.y + i], [de.x + i, de.y - 1], [de.x + n, de.y + i]]) {
    if (!PV.estRoute(x, y) || !res[y * M + x]) continue;
    const ch = cheminVers(vers, y * M + x);
    if (ch) return ch.length >= 2 ? ch : [ch[0], versVoisin(ch[0])];
  }
  return null;
};
// trajet depuis la case ou se trouve un vehicule jusqu'a un batiment
PV.trajetDepuis = function (k, vers) {
  const ch = cheminVers(vers, k);
  return ch ? (ch.length >= 2 ? ch : [ch[0], versVoisin(ch[0])]) : null;
};
PV.lancerVehicule = function (ch, opts) {
  const v = Object.assign({ k: ch[0], n: ch[1], i: 1, p: 0, chemin: ch }, opts);
  voitures.push(v);
  return v;
};
// repartir dans l'autre sens apres un arret (pause en secondes)
PV.repartir = function (v, ch, pause) {
  if (!ch || ch.length < 2 || ch[0] !== v.k) return false;
  v.chemin = ch; v.i = 1; v.n = ch[1]; v.fini = false;
  v.demi = ch[1] === v.prec; v.p = v.demi ? -DEMI_TOUR : 0;
  v.attente = pause || 0;
  return true;
};
function arrivee(b, v) {
  PV.arriveeFamille(b, (v && v.famille) || 1);
}

// ---------------------------------------------------------------- montagnes
// sommets precalcules sur la couronne ; bas et hautes a l'arriere, collines devant
const SOMMETS = [];
(function () {
  let s = 17;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0.6; y < M; y += 2.2) for (let x = 0.6; x < M; x += 2.2) {
    const cx = x + r() * 1.4, cy = y + r() * 1.4;
    if (PV.enZone(Math.floor(cx), Math.floor(cy))) continue;
    if (cy > PV.PLAGE - 1.8) continue;                       // cote ocean : plage, pas de montagne
    if (Math.abs(cx - (PV.TUNNEL.x + 0.5)) < 3 && cy > 1 && cy < PV.ZONE.min) continue;   // place du tunnel
    const devant = cx >= PV.ZONE.xmax || cy >= PV.ZONE.max;
    const dist = Math.max(PV.ZONE.min - cx, PV.ZONE.min - cy, cx - PV.ZONE.xmax, cy - PV.ZONE.max, 0);
    const h = devant ? 18 + dist * 4 + r() * 16 : 45 + dist * 13 + r() * 35;
    SOMMETS.push({ x: cx, y: cy, r: devant ? 1.3 + r() * 0.6 : 1.8 + r() * 0.9, h, s: Math.floor(r() * 1000) });
  }
  // la montagne du tunnel
  // (dessinee avant la facade du tunnel, qui s'y encastre)
  SOMMETS.push({ x: PV.TUNNEL.x + 0.5, y: PV.TUNNEL.y - 2.6, r: 3.2, h: 105, s: 7, k: PV.TUNNEL.x + PV.TUNNEL.y - 3 });
})();

// ---------------------------------------------------------------- sprites
// Le decor (arbres, buissons, rochers, palmiers) est dessine une fois dans une
// petite image, a la resolution du zoom courant, puis simplement recopie.
const SPRITES = new Map();
function sprite(cle, w, h, ax, ay, dessin) {
  const k = Math.min(6, Math.max(0.5, Math.round(DPR * cam.z * 4) / 4));
  const id = cle + '@' + k;
  let c = SPRITES.get(id);
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    const s = c.getContext('2d');
    s.scale(k, k); s.translate(ax, ay);
    dessin(s);
    if (SPRITES.size > 600) SPRITES.clear();
    SPRITES.set(id, c);
  }
  return c;
}
function decorSprite(x, y, d, s, col) {
  const cle = 'd' + d + '_' + s.toFixed(2) + '_' + (col || 0);
  const c = sprite(cle, 66, 64, 26, 54, t => {
    if (d === 1) PV.arbre(t, 0, 0, s, col);
    else if (d === 2) PV.sapin(t, 0, 0, s);
    else if (d === 5) PV.buisson(t, 0, 0, s);
    else if (d === 9) PV.palmier(t, 0, 0, s, 0);
    else rocher(t, 0, 0);
  });
  const [px, py] = iso(x, y);
  g.drawImage(c, px - 26, py - 54, 66, 64);
}
// rocher dessine autour de l'origine (pour le cache)
function rocher(t, cx, cy) {
  t.beginPath(); t.ellipse(cx + 2, cy + 2, 9, 4, 0, 0, 7); t.fillStyle = 'rgba(30,50,20,.18)'; t.fill();
  const gr = t.createRadialGradient(cx - 3, cy - 6, 1, cx, cy - 3, 10);
  gr.addColorStop(0, '#d6d8dc'); gr.addColorStop(1, '#8a8f98');
  t.beginPath(); t.ellipse(cx, cy - 3, 9, 6, 0, Math.PI, 0); t.lineTo(cx + 9, cy); t.ellipse(cx, cy, 9, 3, 0, 0, Math.PI); t.closePath();
  t.fillStyle = gr; t.fill(); t.strokeStyle = 'rgba(40,30,50,.28)'; t.stroke();
}

// ---------------------------------------------------------------- rendu
let temps = 0;
function hauteurBulle(b) {
  const d = PV.DEF[b.id];
  const L = Math.min(5, b.niv);
  const table = { tour: 100 + L * 22, panorama: 130, immeuble: 30 + L * 12, hopital: 60 + L * 8, centre: 60 + L * 7, usine: 70 + L * 6 };
  return (table[b.id] || (PV.taille(b) > 1 ? 60 : 45)) * PV.taille(b) / (d.modele || d.size) + 12;
}
PV.hauteurBulle = hauteurBulle;
// hauteur approximative d'un batiment pour son ombre portee
function hauteurOmbre(b) {
  if (b.niv < 1) return b.chantier ? 20 : 0;
  if (b.id === 'parc') return 0;
  const L = Math.min(5, b.niv);
  const t = { tour: 70 + L * 22, panorama: 110, immeuble: 24 + L * 12, hopital: 34 + L * 8, centre: 34 + L * 7,
    usine: 36, maison: L >= 3 ? 40 : 28, villa: 34, statue: 50, observatoire: 50, chateau: 50, stade: 18, foire: 30 };
  return t[b.id] || (PV.taille(b) > 1 ? 30 : 26);
}

function rendu() {
  if (mode3d) { rendu3d(); return; }
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const ciel = g.createLinearGradient(0, 0, 0, H);
  ciel.addColorStop(0, '#9fb8c4'); ciel.addColorStop(1, '#7f9aa6');       // brume d'horizon
  g.fillStyle = ciel; g.fillRect(0, 0, W, H);
  g.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (W / 2 - cam.x * cam.z), DPR * (H / 2 - cam.y * cam.z));
  PV.dessinerOcean(g, temps);

  // cases a parcourir : rectangle de l'ecran ramene en cases (avec de la marge
  // en bas pour les objets hauts dont le pied est sous l'ecran)
  const coins = [[-TW * 3, -TH * 4], [W + TW * 3, -TH * 4], [-TW * 3, H + 420 * cam.z], [W + TW * 3, H + 420 * cam.z]].map(([sx, sy]) => versCase(sx, sy));
  const tx0 = Math.max(0, Math.min(...coins.map(c => c.x))), tx1 = Math.min(M, Math.max(...coins.map(c => c.x)) + 1);
  const ty0 = Math.max(0, Math.min(...coins.map(c => c.y))), ty1 = Math.min(M, Math.max(...coins.map(c => c.y)) + 1);
  // cases visibles seulement
  const vis = (x, y, marge) => {
    const [sx, sy] = versEcran(...iso(x + 0.5, y + 0.5));
    const m = marge || 1;
    return sx > -TW * cam.z * 2 * m && sx < W + TW * cam.z * 2 * m && sy > -TH * cam.z * 4 && sy < H + TH * cam.z * 10 * m;
  };

  // 1. sol, routes, decor plat
  for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
    if (!vis(x, y)) continue;
    if (PV.estRoute(x, y)) { dessinerRoute(x, y); continue; }
    const et = etatSol(x, y);
    if (et === 'mer') continue;                              // l'ocean est deja dessine dessous
    herbe(x, y, et);
    if (!PV.batimentEn(x, y) && PV.decor(x, y) === 4) fleurs(x, y);
  }
  PV.dessinerEcume(g, temps);
  // limite de tes terrains : pointilles entre ce qui est a toi et le reste
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.setLineDash([6, 5]);
  g.beginPath();
  for (let y = PV.ZONE.min; y < PV.ZONE.max; y++) for (let x = PV.ZONE.min; x < PV.ZONE.xmax; x++) {
    if (!PV.dansCarte(x, y)) continue;
    if (!PV.dansCarte(x + 1, y)) { const [a1, b1] = [iso(x + 1, y), iso(x + 1, y + 1)]; g.moveTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); }
    if (!PV.dansCarte(x - 1, y)) { const [a1, b1] = [iso(x, y), iso(x, y + 1)]; g.moveTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); }
    if (!PV.dansCarte(x, y + 1)) { const [a1, b1] = [iso(x, y + 1), iso(x + 1, y + 1)]; g.moveTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); }
    if (!PV.dansCarte(x, y - 1)) { const [a1, b1] = [iso(x, y), iso(x + 1, y)]; g.moveTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); }
  }
  g.stroke();
  g.setLineDash([]); g.lineWidth = 1;

  // ombres portees : soleil en haut a gauche, les ombres filent vers la droite.
  // Un seul chemin pour toutes : les ombres qui se chevauchent ne s'additionnent pas.
  g.beginPath();
  for (const bt of PV.etat().bats) {
    const n = PV.taille(bt);
    const h = hauteurOmbre(bt);
    if (h <= 0) continue;
    const a = h / 31 * 0.62, b = h / 31 * 0.2;
    const x0 = bt.x + 0.15, y0 = bt.y + 0.15, x1 = bt.x + n - 0.15, y1 = bt.y + n - 0.15;
    const pts = [[x0, y0], [x1, y0], [x1 + a, y0 + b], [x1 + a, y1 + b], [x0 + a, y1 + b], [x0, y1]].map(([px, py]) => iso(px, py));
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
  }
  g.fillStyle = 'rgba(18,28,24,.26)'; g.fill('nonzero');
  indicationsSol(tx0, tx1, ty0, ty1);

  // 2. objets tries en profondeur
  const objets = [];
  for (const bt of PV.etat().bats) {
    const n = PV.taille(bt);
    objets.push({ k: bt.x + bt.y + 2 * n, t: 0, b: bt });
  }
  for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
    if (!vis(x, y)) continue;
    if (PV.estRoute(x, y)) {
      // lampadaire un bout de route sur trois, au coin du trottoir
      if (PV.enZone(x, y) && ((x * 7 + y * 13) % 3 === 0) && voisinsRoute(y * M + x).length < 3) {
        objets.push({ k: x + y + 0.3, t: 4, x: x + 0.1, y: y + 0.1 });
      }
      continue;
    }
    const dcr = PV.decor(x, y);
    if (dcr === 0 || dcr === 4 || PV.batimentEn(x, y)) continue;
    objets.push({ k: x + y + 2, t: 1, x, y, d: dcr });
  }
  for (const s of SOMMETS) {
    if (!vis(s.x, s.y, 3)) continue;
    objets.push({ k: s.k || s.x + s.y + s.r * 1.6, t: 5, s });
  }
  objets.push({ k: PV.TUNNEL.x + PV.TUNNEL.y + 1.5, t: 6 });
  // littoral : palmiers sur la plage, le port, les iles au large, le bateau
  for (let x = 0; x < M; x += 3) {
    if (x >= PV.PORT.x0 - 1 && x < PV.PORT.x1) continue;
    const px = x + ((x * 7) % 3) * 0.4 + 0.3, py = PV.PLAGE + 0.6 + ((x * 5) % 2) * 0.6;
    if (vis(px, py)) objets.push({ k: px + py + 1, t: 9, x: px, y: py });
  }
  objets.push({ k: 30 + 57.5, t: 10 });
  for (const d of PV.ILES) if (vis(d.x, d.y, 3)) objets.push({ k: d.x + d.y + d.r, t: 11, d });
  objets.push({ k: 999, t: 12 });
  // panneaux "a vendre" au centre des terrains achetables
  const P8 = PV.PARCELLE, prixT = PV.prixTerrain();
  // (a tous les zooms, et meme sans assez d'argent : le panneau est alors gris. Le joueur doit
  // toujours voir ou sa ville peut s'agrandir ; de loin, le panneau grossit pour rester lisible.
  // Pas sur les photos : une carte postale n'a pas de pancartes)
  if (!document.body.classList.contains('photo')) for (let py = PV.ZONE.min / P8; py < PV.ZONE.max / P8; py++) for (let px = PV.ZONE.min / P8; px < PV.ZONE.xmax / P8; px++) {
    if (!PV.terrainAchetable(px, py)) continue;
    const cx = px * P8 + P8 / 2, cy = py * P8 + P8 / 2;
    if (vis(cx, cy)) objets.push({ k: cx + cy + 0.5, t: 7, x: cx, y: cy, prix: PV.fmt(prixT), ok: PV.etat().argent >= prixT });
  }
  for (const v of voitures) {
    const p = position(v, v.voie || 0.17);
    // dans le tunnel, on ne voit plus la voiture
    if (p.y < PV.TUNNEL.y + 1.05 && Math.abs(p.x - PV.TUNNEL.x - 0.5) < 1) continue;
    objets.push({ k: p.x + p.y + 1, t: 2, p, v });
  }
  for (const q of pietons) {
    if (q.cache) continue;
    const p = positionPieton(q);
    objets.push({ k: p.x + p.y + 0.9, t: 8, p, q, marche: p.marche });
  }
  PV.bucherons().forEach((w, i) => objets.push({ k: w.x + w.y + 0.05, t: 8, p: { x: w.x, y: w.y }, q: { id: 3 }, marche: w.etat !== 'coupe' && w.etat !== 'attente' }));
  if (PV.mode.type === 'construire' && survol && PV.mode.id) {
    const n = PV.DEF[PV.mode.id].size;
    objets.push({ k: survol.x + survol.y + 2 * n + 0.01, t: 3 });
  }
  objets.sort((u, v) => u.k - v.k);
  for (const o of objets) {
    if (o.t === 0) {
      const p = iso(o.b.x, o.b.y);
      g.save(); g.translate(p[0], p[1]);
      PV.dessinerBatiment(g, o.b, temps);
      g.restore();
    } else if (o.t === 1) {
      const s = 0.75 + ((o.x * 13 + o.y * 7) % 5) * 0.08;
      if (o.d === 1) decorSprite(o.x + 0.5, o.y + 0.55, 1, s, [0x5f8f3e, 0x6d9a44, 0x4f7f3a][(o.x + o.y) % 3]);
      else if (o.d === 5) decorSprite(o.x + 0.5, o.y + 0.55, 5, s * 0.9);
      else if (o.d === 2) decorSprite(o.x + 0.5, o.y + 0.55, 2, s);
      else decorSprite(o.x + 0.5, o.y + 0.55, 3, 1);
    } else if (o.t === 2) {
      PV.voiture(g, o.p.x, o.p.y, o.p.axe, o.v.col, o.p.sens, o.v.modele);
    } else if (o.t === 4) {
      PV.lampadaire(g, o.x, o.y);
    } else if (o.t === 5) {
      PV.montagne(g, o.s.x, o.s.y, o.s.r, o.s.h, o.s.s);
    } else if (o.t === 6) {
      PV.tunnel(g, PV.TUNNEL.x, PV.TUNNEL.y);
    } else if (o.t === 7) {
      PV.panneauVente(g, o.x, o.y, o.prix, o.ok);
    } else if (o.t === 8) {
      PV.pieton(g, o.p.x, o.p.y, temps, o.q.id, o.marche !== false);
    } else if (o.t === 9) {
      decorSprite(o.x, o.y, 9, 0.8);
    } else if (o.t === 10) {
      PV.dessinerPort(g, temps);
    } else if (o.t === 11) {
      PV.dessinerIle(g, o.d, temps);
    } else if (o.t === 12) {
      PV.dessinerExpedition(g, temps);
    } else {
      const p = iso(survol.x, survol.y);
      g.save(); g.translate(p[0], p[1]); g.globalAlpha = plan && plan.ok ? 0.75 : 0.4;
      PV.dessinerBatiment(g, { id: PV.mode.id, x: survol.x, y: survol.y, niv: 1 }, temps);
      g.restore();
    }
  }

  repereBateau();
  dessinerCatastrophes2D();
  dessinerSurprises();
  indicationsHaut();
  etalonnage();
}

// ---------------------------------------------------------------- rendu 3D
// La scene est dessinee par three.js (rendu3d.js) ; le canevas 2D, transparent
// par-dessus, ne garde que les indications : apercu de pose, selection, barres
// de chantier, panneaux a vendre, bulles des iles.
// cap d'un vehicule : direction de son deplacement depuis l'image precedente,
// lissee (il tourne progressivement dans les virages et les demi-tours)
function cap(v, p) {
  if (v._px !== undefined) {
    const dx = p.x - v._px, dy = p.y - v._py;
    if (dx * dx + dy * dy > 1e-7) {
      const cible = p.angle !== undefined ? p.angle : Math.atan2(dy, dx);
      if (v._cap === undefined) v._cap = cible;
      let e = cible - v._cap;
      while (e > Math.PI) e -= 2 * Math.PI;
      while (e < -Math.PI) e += 2 * Math.PI;
      v._cap += e * 0.35;
    }
  }
  v._px = p.x; v._py = p.y;
  if (v._cap === undefined) v._cap = p.axe === 'x' ? (p.sens > 0 ? 0 : Math.PI) : (p.sens > 0 ? Math.PI / 2 : -Math.PI / 2);
  return v._cap;
}
function rendu3d() {
  const vs = voitures.map(v => {
    const p = position(v, v.voie || 0.17);
    p.angle = cap(v, p);
    p.visible = !(p.y < PV.TUNNEL.y + 1.05 && Math.abs(p.x - PV.TUNNEL.x - 0.5) < 1);
    return { v, p };
  });
  PV.R3D.majCirculation(vs, pietons.filter(q => !q.cache).map(q => ({ q, p: positionPieton(q) })));
  PV.R3D.majBucherons(PV.bucherons(), temps);
  PV.R3D.majEvenements(temps);
  const pose = survol && (PV.mode.type === 'construire' ? PV.mode.id : PV.mode.type === 'deplacer' && PV.mode.bat ? PV.mode.bat.id : null);
  PV.R3D.fantome(pose || null, survol && survol.x, survol && survol.y, !!(plan && plan.ok));
  // on voit a travers ce qui cache la case visee quand on construit ou trace
  const viser = survol && ['construire', 'deplacer', 'routes', 'demolir', 'couper'].indexOf(PV.mode.type) >= 0;
  PV.R3D.degager(viser ? survol.x : null, viser ? survol.y : null);
  PV.R3D.teinter(PV.vueA('air') ? PV.teintePollution : null);
  PV.R3D.rendre(cam, W, H);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.clearRect(0, 0, W, H);
  g.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (W / 2 - cam.x * cam.z), DPR * (H / 2 - cam.y * cam.z));
  const coins = [[0, 0], [W, 0], [0, H], [W, H]].map(([sx, sy]) => versCase(sx, sy));
  const tx0 = Math.max(0, Math.min(...coins.map(c => c.x))), tx1 = Math.min(M, Math.max(...coins.map(c => c.x)) + 1);
  const ty0 = Math.max(0, Math.min(...coins.map(c => c.y))), ty1 = Math.min(M, Math.max(...coins.map(c => c.y)) + 1);
  indicationsSol(tx0, tx1, ty0, ty1);
  // panneaux "a vendre" (memes regles que le rendu 2D)
  const P8 = PV.PARCELLE, prixT = PV.prixTerrain();
  if (!document.body.classList.contains('photo')) {
    for (let py = PV.ZONE.min / P8; py < PV.ZONE.max / P8; py++) for (let px = PV.ZONE.min / P8; px < PV.ZONE.xmax / P8; px++) {
      if (PV.terrainAchetable(px, py)) PV.panneauVente(g, px * P8 + P8 / 2, py * P8 + P8 / 2, PV.fmt(prixT), PV.etat().argent >= prixT);
    }
  }
  repereBateau();
  dessinerSurprises();
  repereSuivi();
  PV.R3D.surligner(PV.selection);
  // accidents : une bulle au-dessus des voitures accidentees
  for (const v of voitures) if (v.accident > 0) {
    const p = position(v, v.voie || 0.17), [x, y] = iso(p.x, p.y, 34);
    g.fillStyle = Math.floor(temps * 3) % 2 ? '#d83a2e' : '#f0a020'; roundRect(x - 12, y - 12, 24, 24, 4); g.fill();
    PV.dessinerIcone(g, '⚠', x, y, 16, '#ffffff');
  }
  // bulles des iles : mystere, expedition en cours, petit jeu disponible
  for (const d of PV.ILES) {
    const e = PV.etatIle(d.id);
    const ico = !e.decouverte ? (e.exploFin ? '⛵' : '❓') : PV.jeuDispo(d.id) ? d.jeu.ico : d.terrain ? (PV.navettes(d.id) ? '' : '⛴️') : !e.construit ? '🔨' : '';
    if (ico) bulleIle(iso(d.x, d.y, e.construit ? 110 : d.terrain ? 40 : 75), ico);
  }
  indicationsHaut();
  etalonnage();
}
function souche2d(x, y) {
  const [px, py] = iso(x, y);
  g.fillStyle = '#6a4a30'; g.fillRect(px - 3, py - 4, 6, 4);
  g.fillStyle = '#d8b880'; g.beginPath(); g.ellipse(px, py - 4, 3, 1.5, 0, 0, 7); g.fill();
}
// surprises de fete : une bulle coloree qui sautille, un halo qui palpite
function dessinerSurprises() {
  if (!PV.surprises().length) return;
  const f = PV.surpriseDecor();       // (hors fete : le cadeau de tous les jours)
  for (const o of PV.surprises()) {
    const saut = Math.abs(Math.sin(temps * 3 + o.id * 9)) * 8, [x, y] = iso(o.x + 0.5, o.y + 0.5, 22 + saut), [sx, sy] = iso(o.x + 0.5, o.y + 0.5);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(sx, sy, 9 - saut * 0.4, 4.5 - saut * 0.2, 0, 0, 7); g.fill();
    const halo = 17 + Math.sin(temps * 5 + o.id * 5) * 3;
    g.strokeStyle = 'rgba(255,230,120,' + (o.reste < 10 ? 0.4 : 0.85) + ')'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, halo, 0, 7); g.stroke(); g.lineWidth = 1;
    g.globalAlpha = o.reste < 10 ? 0.5 + 0.5 * Math.abs(Math.sin(temps * 6)) : 1;
    g.fillStyle = f.coul; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.stroke(); g.lineWidth = 1;
    PV.dessinerIcone(g, f.ico, x, y, 17, '#ffffff');
    g.globalAlpha = 1;
  }
}
// feu de foret (flammes sur les arbres) et tsunami (eau sur la ville basse), en 2D
function dessinerCatastrophes2D() {
  for (const k of PV.casesForetEnFeu()) {
    const x = k % M, y = (k / M) | 0;
    for (let i = 0; i < 3; i++) {
      const h = 14 + 6 * Math.sin(temps * 9 + k + i * 2), [fx, fy] = iso(x + 0.3 + i * 0.2, y + 0.5 - i * 0.1, 4);
      g.fillStyle = ['#ff4a12', '#ff8a1a', '#ffc040'][i];
      g.beginPath(); g.moveTo(fx - 5, fy); g.quadraticCurveTo(fx - 4, fy - h * 0.6, fx, fy - h); g.quadraticCurveTo(fx + 4, fy - h * 0.6, fx + 5, fy); g.fill();
    }
  }
  const nv = PV.niveauTsunami();
  if (nv > 0) {
    // la couleur de la mer, sur toute la largeur de la carte, avec l'ecume au front
    const t = PV.tsunamiEnCours(), y0 = PV.PLAGE - t.portee * nv;
    const a = iso(-40, y0), b = iso(M + 40, y0), c = iso(M + 40, PV.MER), d = iso(-40, PV.MER);
    g.fillStyle = 'rgba(47,115,144,0.9)';
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.lineWidth = 1;
  }
}
// la surprise sous le clic (coordonnees du monde a l'ecran)
function surpriseSous(wx, wy) {
  for (const o of PV.surprises()) {
    const [x, y] = iso(o.x + 0.5, o.y + 0.5, 26);
    if (Math.hypot(wx - x, wy - y) < 20) return o;
  }
  return null;
}
// destination choisie par le joueur : un anneau pose sur l'eau
function repereBateau() {
  if (!PV.portRenove()) return;
  const b = PV.positionBateau();
  if (!b.but) return;
  const [x, y] = iso(b.but.x, b.but.z);
  g.save(); g.translate(x, y); g.scale(1, 0.5);
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(0, 0, 11, 0, 7); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fill();
  g.restore();
}
function bulleIle([x, y], ico) {
  g.fillStyle = '#23282d'; roundRect(x - 12, y - 12, 24, 24, 4); g.fill();
  PV.dessinerIcone(g, ico, x, y, 16, '#e8ecef');
}
// indications au sol : quadrillage de pose, zone d'influence, route prevue
function indicationsSol(tx0, tx1, ty0, ty1) {
  if (PV.mode.type === 'construire') {
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1;
    g.beginPath();
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
      if (!PV.dansCarte(x, y) || PV.estRoute(x, y)) continue;
      const a1 = iso(x, y), b1 = iso(x + 1, y), d1 = iso(x, y + 1);
      g.moveTo(d1[0], d1[1]); g.lineTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]);
    }
    g.stroke();
  }
  const sel = PV.selection;
  // zone d'influence du batiment choisi : montree quelques secondes, puis le sol redevient normal
  const fa = fondu(PV.selectionDepuis);
  if (sel && PV.DEF[sel.id].aura && sel.niv >= 1 && fa > 0) {
    const au = PV.DEF[sel.id].aura, n = PV.taille(sel);
    g.globalAlpha = fa;
    for (let y = sel.y - au.r; y < sel.y + n + au.r; y++) for (let x = sel.x - au.r; x < sel.x + n + au.r; x++) {
      losange(x, y, au.pct > 0 ? 'rgba(80,200,255,.22)' : 'rgba(255,90,60,.22)');
    }
    g.globalAlpha = 1;
  }
  if ((PV.mode.type === 'construire' || (PV.mode.type === 'deplacer' && PV.mode.bat)) && survol && plan) {
    for (const k of plan.route || []) losange(k % M, (k / M) | 0, 'rgba(255,230,120,.6)');
    const n = PV.DEF[PV.mode.type === 'deplacer' ? PV.mode.bat.id : PV.mode.id].size;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      losange(survol.x + dx, survol.y + dy, plan.ok ? (plan.avert ? 'rgba(255,180,60,.4)' : 'rgba(90,220,120,.35)') : 'rgba(240,80,70,.4)');
    }
  }
  if (PV.mode.type === 'demolir' && survol) losange(survol.x, survol.y, 'rgba(240,80,70,.3)');
  if (PV.mode.type === 'deplacerQuartier' && PV.mode.zone) {
    for (const k of PV.casesZone(PV.mode.zone)) losange(k % M, (k / M) | 0, 'rgba(110,180,255,.16)');
    if (survol && plan && plan.cases) {
      const mal = new Set(plan.mauvaises);
      for (const k of plan.cases) losange(k % M, (k / M) | 0, mal.has(k) ? 'rgba(240,80,70,.45)' : 'rgba(90,220,120,.4)');
    }
  }
  marquesDemolition();
  vueReseau(tx0, tx1, ty0, ty1);
  if (PV.mode.type === 'couper') for (const k of PV.arbresMarques()) losange(k % M, (k / M) | 0, 'rgba(255,200,80,.35)');
  dessinerOndes();
  if (zoneSel) apercuZone(zoneSel);
  else if (pointA && pointA.cle === PV.mode.type + ':' + (PV.mode.outil || '')) apercuZone({ x0: pointA.x, y0: pointA.y, x1: (survol || pointA).x, y1: (survol || pointA).y });
  else if (PV.zoneActive && PV.mode.type === 'selection') zoneRetenue(PV.zoneActive);
  else if (survol && (PV.mode.type === 'couper' || PV.mode.type === 'routes')) losange(survol.x, survol.y, 'rgba(255,200,80,.3)');
}
// branchement d'une ligne : un anneau colore entre la case et ce qu'elle
// touche (reseau ou batiment), qui palpite ; apres la pose, une onde s'etend
const COUL_LIGNE = { bt: '255,210,60', ht: '255,170,40', sout: '255,190,60', eau: '80,170,255', egout: '190,140,90' };
let ondesRaccord = [];
function prise(r, type, t, age) {
  const [x, y, nx, ny, quoi] = r, c = COUL_LIGNE[type] || '255,255,255';
  const [px, py] = iso((x + nx) / 2 + 0.5, (y + ny) / 2 + 0.5);
  const pulse = age === undefined ? 0.5 + 0.5 * Math.sin(t * 6) : age;
  const rayon = age === undefined ? 7 + pulse * 3 : 6 + age * 26;
  const alpha = age === undefined ? 0.95 : 1 - age;
  g.lineWidth = 2.2;
  g.strokeStyle = 'rgba(' + c + ',' + alpha.toFixed(2) + ')';
  g.beginPath(); g.ellipse(px, py, rayon, rayon * 0.55, 0, 0, 7); g.stroke();
  if (age === undefined || age < 0.4) {
    g.fillStyle = quoi === 'reseau' ? 'rgba(70,200,110,' + alpha.toFixed(2) + ')' : 'rgba(' + c + ',' + alpha.toFixed(2) + ')';
    g.beginPath(); g.ellipse(px, py, 3.5, 2.2, 0, 0, 7); g.fill();
  }
  g.lineWidth = 1;
}
// (pour les captures de test : un trace en cours, depart et arrivee choisis)
PV.premierPointTrace = () => !!pointA;
PV.tracerEnCours = (x0, y0, x1, y1) => { pointA = { x: x0, y: y0, cle: PV.mode.type + ':' + (PV.mode.outil || '') }; survol = { x: x1, y: y1 }; };
PV.ondeRaccord = (liste, type) => {
  const t = performance.now();
  for (const r of PV.pointsRaccord(liste, type)) ondesRaccord.push({ r, type, t });
};
function dessinerOndes() {
  const t = performance.now();
  ondesRaccord = ondesRaccord.filter(o => t - o.t < 1600);
  for (const o of ondesRaccord) {
    const age = (t - o.t) / 1600;
    prise(o.r, o.type, 0, age);
    if (age < 0.6) prise(o.r, o.type, 0, Math.min(0.99, age + 0.25));
  }
}
// vues de la carte : reseaux sous les rues (electricite, eau, egouts) et
// gisements de minerais (aussi affiches quand on pose une mine)
const COUL_VUE = { elec: '255,210,60', eau: '80,170,255', egouts: '170,130,80' };
const COUL_MINERAI = { charbon: 'rgba(30,30,34,.6)', fer: 'rgba(170,90,50,.6)', or: 'rgba(240,200,60,.65)' };
// lignes electriques a plat sur la carte : enterrees en pointilles, grande ligne en orange
function lignesSurCarte(tx0, tx1, ty0, ty1, tout) {
  const S = PV.etat(), coul = { bt: '#ffd23c', ht: '#ffb020', sout: '#ffd23c' };
  g.lineWidth = 2.5; g.lineCap = 'round';
  for (const k in S.lignes) {
    const t = S.lignes[k];
    if (!tout && t !== 'sout') continue;
    const x = k % M, y = (k / M) | 0;
    if (x < tx0 - 1 || x > tx1 || y < ty0 - 1 || y > ty1) continue;
    g.strokeStyle = coul[t]; g.setLineDash(t === 'sout' || PV.batimentEn(x, y) ? [5, 4] : []);
    const [cx, cy] = iso(x + 0.5, y + 0.5);
    g.beginPath();
    for (const [dx, dy] of [[1, 0], [0, 1]]) if (S.lignes[(y + dy) * M + x + dx]) { const [ex, ey] = iso(x + dx + 0.5, y + dy + 0.5); g.moveTo(cx, cy); g.lineTo(ex, ey); }
    g.stroke();
  }
  g.setLineDash([]);
  if (tout) {
    const y = PV.LIGNE_REGIONALE.y, [a0, b0] = iso(0, y + 0.5), [a1, b1] = iso(PV.MAX, y + 0.5);
    g.strokeStyle = 'rgba(240,160,32,.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(a0, b0); g.lineTo(a1, b1); g.stroke();
    // producteurs loin des routes et relies a rien
    for (const b of S.bats) if (PV.DEF[b.id].sansRoute && PV.DEF[b.id].service && b.niv >= 1 && !PV.raccordeElec(b)) {
      const n = PV.taille(b);
      for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) losange(b.x + dx, b.y + dy, 'rgba(240,80,70,.55)');
    }
  }
  g.lineCap = 'butt'; g.lineWidth = 1;
}
function tuyauxSurCarte(type, coul) {
  const S = PV.etat(), carte = S[type] || {};
  g.strokeStyle = coul; g.lineWidth = 2.5; g.setLineDash([4, 4]); g.lineCap = 'round';
  g.beginPath();
  for (const k in carte) {
    const x = k % M, y = (k / M) | 0, [cx, cy] = iso(x + 0.5, y + 0.5);
    g.moveTo(cx - 0.01, cy); g.lineTo(cx + 0.01, cy);
    for (const [dx, dy] of [[1, 0], [0, 1]]) if (carte[(y + dy) * M + x + dx]) { const [ex, ey] = iso(x + dx + 0.5, y + dy + 0.5); g.moveTo(cx, cy); g.lineTo(ex, ey); }
  }
  g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; g.lineWidth = 1;
}
function vueReseau(tx0, tx1, ty0, ty1) {
  vueCarte(tx0, tx1, ty0, ty1);
  // fleches du vent : carte du vent, pollution de l'air, et pose d'un logement ou d'un pollueur
  const pose = PV.mode.type === 'construire' && PV.mode.id && PV.DEF[PV.mode.id];
  if (PV.vueA('vent') || PV.vueA('air') || (pose && (pose.pop || (PV.emission(pose.id) || {}).air))) flechesVent(tx0, tx1, ty0, ty1);
}
// fleches bleues au sol dans le sens du vent ; elles glissent doucement avec lui
function flechesVent(tx0, tx1, ty0, ty1) {
  const v = PV.vent(), wx = Math.cos(v.a), wy = Math.sin(v.a), P = 4;
  const dec = (performance.now() / 1000 * (0.3 + 0.9 * v.f)) % P, L = 0.9 + 0.9 * v.f;
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let gy = Math.floor(ty0 / P) * P - P; gy < ty1 + P; gy += P) for (let gx = Math.floor(tx0 / P) * P - P; gx < tx1 + P; gx += P) {
    const ph = (dec + (((gx + gy) / P) & 1 ? P / 2 : 0)) % P, a = Math.sin(Math.PI * ph / P);
    const cx = gx + 2 + wx * ph, cy = gy + 2 + wy * ph;
    const qx = cx - wx * L / 2, qy = cy - wy * L / 2, tx = cx + wx * L / 2, ty = cy + wy * L / 2;
    const p0 = iso(qx, qy), p1 = iso(tx, ty);
    const h1 = iso(tx - wx * 0.4 + wy * 0.28, ty - wy * 0.4 - wx * 0.28), h2 = iso(tx - wx * 0.4 - wy * 0.28, ty - wy * 0.4 + wx * 0.28);
    for (const [lw, coul] of [[5, 'rgba(10,40,90,' + (0.3 * a).toFixed(3) + ')'], [2.6, 'rgba(50,140,255,' + (0.9 * a).toFixed(3) + ')']]) {
      g.strokeStyle = coul; g.lineWidth = lw;
      g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]);
      g.moveTo(h1[0], h1[1]); g.lineTo(p1[0], p1[1]); g.lineTo(h2[0], h2[1]); g.stroke();
    }
  }
  g.lineCap = 'butt'; g.lineJoin = 'miter'; g.lineWidth = 1;
}
function vueCarte(tx0, tx1, ty0, ty1) {
  if (PV.mode.type === 'routes' || PV.vueA('eau')) tuyauxSurCarte('eau', '#4ab0ff');
  if (PV.mode.type === 'routes' || PV.vueA('egouts')) tuyauxSurCarte('egout', '#c09060');
  // outil routes : on voit les lignes enterrees et la grande ligne
  if (PV.mode.type === 'routes') lignesSurCarte(tx0, tx1, ty0, ty1, ['bt', 'ht', 'sout'].indexOf(PV.mode.outil) >= 0);
  else if (!mode3d) lignesSurCarte(tx0, tx1, ty0, ty1, true);
  const vues = PV.mode.type === 'construire' && PV.mode.id === 'mine' ? ['minerais'] : PV.vuesActives();
  // plusieurs cartes de couverture : leurs zones ensemble, logements selon ce qui les couvre
  const couv = vues.filter(v => COUVERTURES[v]);
  if (couv.length > 1) vueCouvertures(couv.map(v => COUVERTURES[v]));
  const reseaux = vues.filter(v => COUL_VUE[v]);
  for (const v of vues) if (!(couv.length > 1 && COUVERTURES[v])) calque(v, tx0, tx1, ty0, ty1, reseaux.length > 1 ? reseaux.indexOf(v) - (reseaux.length - 1) / 2 : null);
}
// Les cartes peuvent s'assembler : chacune est un calque dessine par-dessus la ville.
PV.VUES_ASSEMBLEES = {
  nuisances: ['air', 'vent', 'bruit', 'eaupol'],
  reseaux: ['elec', 'eau', 'egouts'],
  services: ['sante', 'education', 'securite', 'incendie'],
  deplacements: ['trafic', 'transport'],
  vie: ['bonheur', 'loisirs']
};
// cartes affichees (PV.vue : un id, une carte assemblee, ou plusieurs ids relies par +)
PV.vuesActives = function () {
  const out = [];
  if (PV.vue) for (const v of PV.vue.split('+')) for (const w of PV.VUES_ASSEMBLEES[v] || [v]) if (out.indexOf(w) < 0) out.push(w);
  return out;
};
PV.vueA = id => PV.vuesActives().indexOf(id) >= 0;
// un calque ; decalage : rang du reseau quand on en montre plusieurs (traits cote a cote)
function calque(vue, tx0, tx1, ty0, ty1, decalage) {
  if (vue === 'minerais') {
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) { const m = PV.gisement(x, y); if (m) losange(x, y, COUL_MINERAI[m]); }
    return;
  }
  if (vue === 'bonheur') { vueBonheur(); return; }
  if (vue === 'vent') return;                       // les fleches sont dessinees a part
  if (COUVERTURES[vue]) { vueCouverture(COUVERTURES[vue]); return; }
  if (vue === 'trafic') {
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
      if (!PV.estRoute(x, y)) continue;
      const f = PV.fluidite(x, y);
      losange(x, y, f < 0.5 ? 'rgba(230,60,50,.8)' : f < 0.8 ? 'rgba(240,170,40,.75)' : 'rgba(80,200,110,.6)');
      // rue tres demandee (beaucoup de trajets) mais encore fluide : un point orange
      if (f >= 0.8 && PV.trafic(x, y) > 1) { const [px, py] = iso(x + 0.5, y + 0.5); g.fillStyle = 'rgba(240,170,40,.9)'; g.beginPath(); g.ellipse(px, py, 3, 1.8, 0, 0, 7); g.fill(); }
    }
    return;
  }
  if (vue === 'air' || vue === 'bruit' || vue === 'eaupol') { vueNuisance(vue === 'eaupol' ? 'eau' : vue, tx0, tx1, ty0, ty1); return; }
  const c = COUL_VUE[vue];
  if (vue === 'elec') lignesSurCarte(tx0, tx1, ty0, ty1, true);
  // le reste de la ville en grise, pour faire ressortir le reseau (seul : sinon
  // on ne colore que les batiments de chaque reseau, pour qu'ils restent lisibles)
  const plusieurs = decalage !== null && decalage !== undefined, o = plusieurs ? decalage * 0.14 : 0;
  g.fillStyle = 'rgba(20,25,35,.25)';
  for (const b of PV.etat().bats) {
    const d = PV.DEF[b.id], n = PV.taille(b), actif = (d.service && d.service[vue]) || (d.conso && d.conso[vue]) || b.id === 'mairie';
    if (plusieurs && !(d.service && d.service[vue])) continue;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) losange(b.x + dx, b.y + dy, actif ? 'rgba(' + c + ',.55)' : 'rgba(' + c + ',.14)');
  }
  // tuyaux ou cables le long des rues
  g.strokeStyle = 'rgba(' + c + ',.95)'; g.lineWidth = 3.2; g.lineCap = 'round';
  g.beginPath();
  for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
    if (!PV.estRoute(x, y)) continue;
    const [cx, cy] = iso(x + 0.5 + o, y + 0.5 + o);
    for (const [dx, dy] of [[1, 0], [0, 1]]) if (PV.estRoute(x + dx, y + dy)) { const [ex, ey] = iso(x + dx + 0.5 + o, y + dy + 0.5 + o); g.moveTo(cx, cy); g.lineTo(ex, ey); }
  }
  g.stroke(); g.lineCap = 'butt'; g.lineWidth = 1;
}
// plusieurs couvertures (sante, ecoles, police...) : chaque zone dans sa couleur,
// et chaque logement vert s'il a tout, jaune s'il en a une partie, rouge sinon
function vueCouvertures(liste) {
  const S = PV.etat(), zones = liste.map(cv => {
    const z = new Uint8Array(M * M);
    for (const b of S.bats) {
      if (cv.ids.indexOf(b.id) < 0 || b.niv < 1 || (cv.actif && !cv.actif(b))) continue;
      const n = PV.taille(b), r = cv.r ? cv.r(b) : PV.DEF[b.id].aura.r;
      for (let y = b.y - r; y < b.y + n + r; y++) for (let x = b.x - r; x < b.x + n + r; x++) if (x >= 0 && y >= 0 && x < M && y < M) z[y * M + x] = 1;
    }
    return z;
  });
  liste.forEach((cv, i) => { for (let k = 0; k < M * M; k++) if (zones[i][k]) losange(k % M, (k / M) | 0, 'rgba(' + cv.rgb + ',.12)'); });
  for (const b of S.bats) {
    const d = PV.DEF[b.id], n = PV.taille(b), src = liste.find(cv => cv.ids.indexOf(b.id) >= 0);
    if (!src && !(d.pop && b.id !== 'mairie')) continue;
    const nb = zones.filter(z => z[b.y * M + b.x]).length;
    const c = src ? 'rgba(' + src.rgb + ',.85)' : nb === liste.length ? 'rgba(80,200,110,.6)' : nb ? 'rgba(240,190,60,.6)' : 'rgba(230,80,70,.55)';
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) losange(b.x + dx, b.y + dy, c);
  }
}
// cartes de couverture : la zone servie par chaque batiment (sante, ecoles,
// police, pompiers, transports), puis les logements servis ou non
const COUVERTURES = {
  transport: { rgb: '60,140,230', ids: ['arret_bus', 'metro', 'gare', 'tram', 'depot_taxi'], r: b => PV.DEF[b.id].transport.r + b.niv - 1, actif: b => !PV.DEF[b.id].transport.bus || PV.busEnService() },
  sante: { rgb: '230,70,80', ids: ['hopital', 'clinique'] },
  education: { rgb: '240,180,40', ids: ['ecole', 'lycee', 'universite'] },
  securite: { rgb: '70,110,220', ids: ['police'] },
  incendie: { rgb: '240,110,40', ids: ['pompiers'] },
  loisirs: { rgb: '80,190,90', ids: ['parc', 'cinema', 'stade', 'foire', 'statue', 'panorama', 'observatoire', 'chateau'] }
};
PV.COUVERTURES = COUVERTURES;
// Services (sante, ecoles, police, pompiers, loisirs) : pas de limite de cases,
// l'effet baisse avec la distance (couleur pleine tout pres, puis de plus en
// plus pale). Les transports, eux, gardent une vraie portee (l'arret a pied).
function vueCouverture(cv) {
  const S = PV.etat(), couvert = new Float32Array(M * M), limite = !!cv.r;
  for (const b of S.bats) {
    if (cv.ids.indexOf(b.id) < 0 || b.niv < 1 || (cv.actif && !cv.actif(b))) continue;
    const n = PV.taille(b), r = cv.r ? cv.r(b) : PV.DEF[b.id].aura.r, loin = limite ? r : r * 3;
    for (let y = b.y - loin; y < b.y + n + loin; y++) for (let x = b.x - loin; x < b.x + n + loin; x++) {
      if (x < 0 || y < 0 || x >= M || y >= M) continue;
      const d = Math.max(0, b.x - x, x - (b.x + n - 1), b.y - y, y - (b.y + n - 1));
      const f = d <= r ? 1 : limite ? 0 : 1 / (1 + 2 * Math.pow((d - r) / r, 2));
      if (f > couvert[y * M + x]) couvert[y * M + x] = f;
    }
  }
  for (let k = 0; k < M * M; k++) if (couvert[k] > 0.12) losange(k % M, (k / M) | 0, 'rgba(' + cv.rgb + ',' + (0.24 * couvert[k]).toFixed(3) + ')');
  for (const b of S.bats) {
    const d = PV.DEF[b.id], n = PV.taille(b), source = cv.ids.indexOf(b.id) >= 0;
    if (!source && !(d.pop && b.id !== 'mairie')) continue;
    const f = couvert[b.y * M + b.x];
    const c = source ? 'rgba(' + cv.rgb + ',.85)' : f >= 0.99 ? 'rgba(80,200,110,.6)' : f > 0.3 ? 'rgba(235,190,60,.6)' : 'rgba(230,80,70,.55)';
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) losange(b.x + dx, b.y + dy, c);
  }
}
// humeur de chaque logement : rouge (on part) -> jaune -> vert (on est bien)
function couleurHumeur(h, a) {
  const t = Math.max(0, Math.min(1, h / 100));
  const r = t < 0.5 ? 235 : Math.round(235 - (t - 0.5) * 2 * 160), v = t < 0.5 ? Math.round(70 + t * 2 * 140) : 210;
  return 'rgba(' + r + ',' + v + ',70,' + a + ')';
}
function vueBonheur() {
  for (const b of PV.etat().bats) {
    const n = PV.taille(b), d = PV.DEF[b.id];
    const c = d.pop && b.niv >= 1 && b.id !== 'mairie' ? couleurHumeur(PV.humeur(b), 0.65) : 'rgba(20,25,35,.3)';
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) losange(b.x + dx, b.y + dy, c);
  }
}
// pollution de l'air, bruit, eau : voile colore + pour l'air, des volutes
// emportees par le vent et des filets d'air qui montrent sa direction
const COUL_NUIS = { air: '60,52,48', bruit: '170,90,220', eau: '110,140,60' };
let particules = [], voluteT = 0, derniereVue = 0;
// air : jaune (un peu pollue) -> rouge (tres pollue), t de 0 a 1
const couleurAir = t => [Math.round(245 - 30 * t), Math.round(215 - 175 * t), Math.round(60 - 20 * t)];
// couleur de chaque batiment sur la carte de pollution : violet = pollueur,
// vert = air pur, puis jaune -> rouge selon l'air qu'on y respire
let teintesAir = null, teintesAirT = 0;
function teintesPollution() {
  const now = performance.now();
  if (teintesAir && now - teintesAirT < 1000) return teintesAir;
  const air = PV.champs().air, m = new Map();
  for (const b of PV.etat().bats) {
    if (b.niv < 1) continue;
    const e = PV.emission(b.id);
    if (e && e.air) { m.set(b, 0x9a40d0); continue; }
    // seuls les habitants souffrent de la fumee (comme dans Cities: Skylines)
    if (!PV.DEF[b.id].pop || b.id === 'mairie') { m.set(b, 0xc4c8cc); continue; }
    const n = PV.taille(b);
    let v = 0;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) v = Math.max(v, air[(b.y + dy) * M + b.x + dx] || 0);
    if (v < 0.15) { m.set(b, 0x50c86e); continue; }
    const [r, gg, bb] = couleurAir(Math.round(Math.min(1, v / 1.5) * 4) / 4);
    m.set(b, (r << 16) | (gg << 8) | bb);
  }
  teintesAirT = now;
  return (teintesAir = m);
}
PV.teintePollution = b => (PV.vueA('air') ? teintesPollution().get(b) : undefined);
function vueNuisance(type, tx0, tx1, ty0, ty1) {
  const c = PV.champs()[type], rgb = COUL_NUIS[type];
  if (type === 'air') {
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
      const v = c[y * M + x];
      if (v <= 0.06) continue;
      // un pollueur ne souffre pas de sa propre fumee (comme dans Cities: Skylines)
      const ici = PV.batimentEn(x, y);
      if (ici && ici.niv >= 1 && (PV.emission(ici.id) || {}).air) continue;
      const t = Math.min(1, v / 1.5), [r, gg, bb] = couleurAir(t);
      losange(x, y, 'rgba(' + r + ',' + gg + ',' + bb + ',' + (0.2 + 0.4 * t).toFixed(3) + ')');
    }
    // en 2D, les batiments sont colores au sol ; en 3D, ils sont teintes (rendu3d.js)
    if (!mode3d) for (const [b, h] of teintesPollution()) {
      const n = PV.taille(b), coul = 'rgba(' + (h >> 16) + ',' + ((h >> 8) & 255) + ',' + (h & 255) + ',.7)';
      for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) losange(b.x + dx, b.y + dy, coul);
    }
  } else
  for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
    const v = c[y * M + x];
    if (v > 0.06) losange(x, y, 'rgba(' + rgb + ',' + Math.min(type === 'air' ? 0.7 : 0.62, (type === 'air' ? 0.15 : 0.08) + v * 0.3).toFixed(3) + ')');
  }
  if (type !== 'air') return;
  const now = performance.now(), dt = Math.min(0.1, (now - (derniereVue || now)) / 1000);
  derniereVue = now;
  const vent = PV.vent(), wx = Math.cos(vent.a), wy = Math.sin(vent.a), vit = 0.6 + 3 * vent.f;
  // volutes de fumee qui sortent des cheminees
  voluteT -= dt;
  if (voluteT <= 0) {
    voluteT = 0.12;
    for (const b of PV.etat().bats) {
      const e = PV.emission(b.id);
      if (!e || !e.air || b.niv < 1 || Math.random() > e.air * 0.35) continue;
      const n = PV.taille(b);
      particules.push({ x: b.x + n / 2, y: b.y + n / 2, vie: 5 + vent.f * 6, age: 0, fumee: e.air, r: 0.3 * n });
    }
  }
  g.lineCap = 'round';
  for (const p of particules) {
    p.age += dt;
    const k = p.fumee ? 1 : 1.6;
    p.x += wx * vit * k * dt + (p.fumee ? (Math.random() - 0.5) * 0.4 * dt : 0);
    p.y += wy * vit * k * dt + (p.fumee ? (Math.random() - 0.5) * 0.4 * dt : 0);
    const vieT = p.age / p.vie, a = Math.sin(Math.PI * Math.min(1, vieT));
    if (p.fumee) {
      const [sx, sy] = iso(p.x, p.y, 12 + p.age * 4), r = (p.r + p.age * 0.35) * 14;
      g.fillStyle = 'rgba(85,75,68,' + (0.4 * a).toFixed(3) + ')';
      g.beginPath(); g.ellipse(sx, sy, r, r * 0.6, 0, 0, Math.PI * 2); g.fill();
    } else {
      const [ax, ay] = iso(p.x, p.y, 4), [bx, by] = iso(p.x - wx * 0.7, p.y - wy * 0.7, 4);
      g.strokeStyle = 'rgba(255,255,255,' + (0.45 * a).toFixed(3) + ')'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(ax, ay); g.stroke();
    }
  }
  g.lineCap = 'butt'; g.lineWidth = 1;
  particules = particules.filter(p => p.age < p.vie && p.x > tx0 - 4 && p.x < tx1 + 4 && p.y > ty0 - 4 && p.y < ty1 + 4);
}
// direction du vent a l'ecran (pour la fleche de la barre du haut)
PV.angleVentEcran = function () {
  const v = PV.vent(), a = iso(0, 0, 0), b = iso(Math.cos(v.a), Math.sin(v.a), 0);
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
};
// zone en cours : couleur selon l'outil ; pour un trace de route, le chemin en L
function apercuZone(z) {
  const type = z.raccourci ? 'selection' : PV.mode.type;
  if (type === 'routes' && ['bt', 'ht', 'sout', 'eau', 'egout'].indexOf(PV.mode.outil) >= 0) {
    const tuyau = PV.mode.outil === 'eau' || PV.mode.outil === 'egout';
    const chemin = PV.completerReseau(PV.cheminRoute(z.x0, z.y0, z.x1, z.y1), PV.mode.outil), p = tuyau ? PV.planTuyau(chemin, PV.mode.outil) : PV.planLigne(chemin, PV.mode.outil);
    const ok = p.ok && PV.etat().argent >= p.prix;
    for (const k of chemin) losange(k % M, (k / M) | 0, PV.estRoute(k % M, (k / M) | 0) ? 'rgba(255,255,255,.18)' : ok ? 'rgba(255,210,60,.5)' : 'rgba(240,80,70,.45)');
    // branchements : une prise qui palpite la ou la ligne se raccorde
    const rac = PV.pointsRaccord(chemin, PV.mode.outil);
    for (const r of rac) prise(r, PV.mode.outil, performance.now() / 1000);
    const relie = rac.some(r => r[4] === 'reseau');
    const [cx, cy] = iso(z.x1 + 0.5, z.y1 + 0.5, 30);
    if (p.cases) etiquette(cx, cy, PV.fmt(p.prix) + ' 💰' + (relie ? ' · 🔌 relié' : ' · ⚠️ pas relié au réseau'), ok);
    return;
  }
  if (type === 'routes' && (PV.mode.outil === 'tracer' || PV.mode.outil === 'quadrillage')) {
    const chemin = PV.mode.outil === 'quadrillage' ? PV.casesQuadrillage(z) : PV.cheminRoute(z.x0, z.y0, z.x1, z.y1), p = PV.planRoute(chemin, PV.mode.style);
    const ok = p.ok && PV.etat().argent >= p.prix;
    for (const k of chemin) {
      const x = k % M, y = (k / M) | 0;
      losange(x, y, PV.estRoute(x, y) ? (p.ameliorees && p.ameliorees.indexOf(k) >= 0 ? (ok ? 'rgba(90,200,255,.5)' : 'rgba(240,80,70,.45)') : 'rgba(255,255,255,.18)') : p.arbres && p.arbres.indexOf(k) >= 0 ? 'rgba(255,170,60,.6)' : ok ? 'rgba(90,220,120,.5)' : 'rgba(240,80,70,.45)');
    }
    const [cx, cy] = iso(z.x1 + 0.5, z.y1 + 0.5, 30);
    const nAm = (p.ameliorees || []).length;
    if ((p.nouvelles && p.nouvelles.length) || nAm) etiquette(cx, cy, (p.prix ? PV.fmt(p.prix) : PV.fmt(p.nouvelles.length * PV.EQ.prixRoute)) + ' 💰' + (nAm ? ' · ⬆️ ' + nAm + ' améliorée' + (nAm > 1 ? 's' : '') : ''), ok);
    return;
  }
  if (type === 'acheter') {
    // les parcelles entieres touchees par la zone
    for (const [px, py] of PV.terrainsZone(z)) for (let y = py * PV.PARCELLE; y < (py + 1) * PV.PARCELLE; y++) for (let x = px * PV.PARCELLE; x < (px + 1) * PV.PARCELLE; x++) losange(x, y, 'rgba(90,200,240,.3)');
  }
  const coul = { selection: 'rgba(110,180,255,.3)', couper: 'rgba(255,170,60,.45)', demolir: 'rgba(240,80,70,.4)', construire: 'rgba(90,220,120,.3)', acheter: 'rgba(90,200,240,.3)', routes: PV.mode.outil === 'effacer' ? 'rgba(240,80,70,.4)' : 'rgba(255,220,120,.4)' }[type];
  for (const k of PV.casesZone(z)) {
    const x = k % M, y = (k / M) | 0;
    let c = 'rgba(255,255,255,.1)';
    if (type === 'couper') c = PV.dansCarte(x, y) && PV.arbreEn(x, y) ? coul : c;
    else if (type === 'demolir') c = PV.batimentEn(x, y) && PV.batimentEn(x, y).id !== 'mairie' || (PV.estRoute(x, y) && !PV.routeFixe(x, y)) ? coul : c;
    else if (type === 'routes') c = PV.estRoute(x, y) ? coul : c;
    else c = coul;
    losange(x, y, c);
  }
}
// zone choisie avec l'outil de selection : voile bleu et contour
// marques au sol temporaires : pleines 3 s, puis elles s'effacent en 1 s
function fondu(depuis) {
  const t = (performance.now() - (depuis || 0)) / 1000;
  return t < 3 ? 1 : Math.max(0, 1 - (t - 3));
}
function zoneRetenue(z) {
  const fz = fondu(PV.zoneDepuis);
  if (fz <= 0) return;
  g.globalAlpha = fz;
  for (const k of PV.casesZone(z)) losange(k % M, (k / M) | 0, 'rgba(110,180,255,.22)');
  const x0 = Math.min(z.x0, z.x1), y0 = Math.min(z.y0, z.y1), x1 = Math.max(z.x0, z.x1) + 1, y1 = Math.max(z.y0, z.y1) + 1;
  const c = [iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1)];
  g.strokeStyle = 'rgba(150,205,255,.95)'; g.lineWidth = 2.5; g.setLineDash([8, 5]);
  g.beginPath(); g.moveTo(c[0][0], c[0][1]); for (const p of c.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); g.stroke();
  g.setLineDash([]); g.lineWidth = 1; g.globalAlpha = 1;
}
function etiquette(x, y, txt, ok) {
  g.font = '600 11.5px Barlow, system-ui'; g.textAlign = 'center';
  txt = PV.t(txt);
  const w = g.measureText(txt).width + 14;
  g.fillStyle = '#23282d'; roundRect(x - w / 2, y - 9, w, 18, 3); g.fill();
  g.fillStyle = ok ? '#3aa0d8' : '#f0a020'; g.fillRect(x - w / 2, y - 9, 3, 18);
  g.fillStyle = '#fff'; g.fillText(txt, x, y + 4);
}
// indications en hauteur : barres de chantier, contour de la selection
function indicationsHaut() {
  for (const bt of PV.etat().bats) {
    const n = PV.taille(bt);
    if (bt.chantier) {
      const [x, y] = iso(bt.x + n / 2, bt.y + n / 2, hauteurBulle(bt) - 6);
      const p = Math.min(1, (Date.now() - bt.chantier.debut) / (bt.chantier.fin - bt.chantier.debut));
      g.fillStyle = 'rgba(30,30,40,.6)'; roundRect(x - 22, y - 5, 44, 10, 5); g.fill();
      g.fillStyle = '#ffc940'; roundRect(x - 20, y - 3, 40 * p, 6, 3); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 9px system-ui'; g.textAlign = 'center';
      g.fillText(PV.duree((bt.chantier.fin - Date.now()) / 1000), x, y - 8);
    }
  }
  indicationsBois();
  for (const bt of PV.etat().bats) {
    // une icone au-dessus des batiments qui manquent de quelque chose (eau, courant, egouts, defunts...)
    const pb = problemeAffiche(bt);
    if (!pb || (mode3d && pb.ico === '🔥')) continue;
    const n = PV.taille(bt), [x, y] = iso(bt.x + n / 2, bt.y + n / 2, hauteurBulle(bt));
    pastille(x, y, pb.ico, pb.fond);
  }
  const sel = PV.selection;
  if (sel && !mode3d) {
    const n = PV.taille(sel);
    const a2 = iso(sel.x, sel.y), b2 = iso(sel.x + n, sel.y), c2 = iso(sel.x + n, sel.y + n), d2 = iso(sel.x, sel.y + n);
    g.strokeStyle = '#ffffff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); g.lineTo(c2[0], c2[1]); g.lineTo(d2[0], d2[1]); g.closePath(); g.stroke();
    g.lineWidth = 1;
  }
}
// le probleme de chaque batiment, revu 3 fois par seconde (pas a chaque image)
let problemes = new Map(), problemesT = 0;
function problemeAffiche(b) {
  const now = performance.now();
  if (now - problemesT > 330) { problemes = new Map(); problemesT = now; }
  if (!problemes.has(b)) problemes.set(b, PV.problemeBat(b));
  return problemes.get(b);
}
// arbres a couper (hache), coupe en cours (barre), arbres qui genent une pose (rouge)
function pastille(x, y, ico, fond) {
  g.fillStyle = fond; roundRect(x - 8, y - 8, 16, 16, 3); g.fill();
  PV.dessinerIcone(g, ico, x, y, 11, '#e8ecef');
}
function indicationsBois() {
  const enCoupe = new Map();
  for (const w of PV.bucherons()) if (w.etat === 'coupe' && w.cible !== null) enCoupe.set(w.cible, w.avance);
  for (const [k, a] of enCoupe) {
    const [x, y] = iso(k % M + 0.5, ((k / M) | 0) + 0.5, 42);
    g.fillStyle = 'rgba(30,30,40,.6)'; roundRect(x - 16, y - 4, 32, 8, 4); g.fill();
    g.fillStyle = '#8fd86a'; roundRect(x - 14, y - 2, 28 * a, 4, 2); g.fill();
  }
  for (const k of PV.arbresMarques()) {
    if (enCoupe.has(k)) continue;
    const [x, y] = iso(k % M + 0.5, ((k / M) | 0) + 0.5, 44);
    pastille(x, y, '🪓', '#23282d');
  }
  if (PV.mode.type === 'construire' && plan && plan.arbres) for (const k of plan.arbres) {
    if (PV.estMarque(k)) continue;
    const [x, y] = iso(k % M + 0.5, ((k / M) | 0) + 0.5, 44);
    pastille(x, y, '🌲', '#d0802a');
  }
}
// Etalonnage "cinema", en coordonnees d'ecran : lumiere chaude venant du haut
// a gauche, bords legerement assombris pour guider le regard vers le centre.
function etalonnage() {
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.55, W / 2, H / 2, Math.max(W, H) * 0.85);
  v.addColorStop(0, 'rgba(8,12,20,0)'); v.addColorStop(1, 'rgba(8,12,20,.14)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
}
function roundRect(x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, Math.max(0, w), h, r); else g.rect(x, y, Math.max(0, w), h);
}
// ---------------------------------------------------------------- entrees
const pointeurs = new Map();
let glisse = false, depart = null, pinch = null;
// (preference du systeme : moins d'animations, pas de secousse de l'ecran)
const mouvementReduit = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

function majSurvol(sx, sy) {
  survol = versCase(sx, sy);
  if (PV.mode.type === 'construire' && PV.mode.id) survol = PV.ancrer(PV.mode.id, survol.x, survol.y);
  if (PV.mode.type === 'deplacer' && PV.mode.bat) plan = PV.planDeplacement(PV.mode.bat, survol.x, survol.y);
  if (PV.mode.type === 'deplacerQuartier') plan = planQuartier();
  if (PV.mode.type === 'construire') {
    plan = PV.planifier(PV.mode.id, survol.x, survol.y);
    if (plan.ok && PV.etat().argent < PV.prix(PV.mode.id)) plan = { ok: false, raison: 'Pas assez d\'argent', route: plan.route };
  }
}
// ---------------------------------------------------------------- zoom
// Zoom continu, sans crans : la molette et le pave tactile changent le zoom
// proportionnellement a leur mouvement, et la camera rejoint la valeur visee
// en douceur, en gardant le point vise sous le curseur.
const ZOOM_MIN = 0.3, ZOOM_MAX = 2.8;
cam.cible = 1;
let ancre = null;
const borne = z => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
// position du zoom entre min et max (echelle logarithmique), pour la jauge
const fractionZoom = z => Math.log(z / ZOOM_MIN) / Math.log(ZOOM_MAX / ZOOM_MIN);
function viser(z, sx, sy) {
  cam.cible = borne(z);
  ancre = { sx: sx === undefined ? W / 2 : sx, sy: sy === undefined ? H / 2 : sy };
  PV.UI.majZoom(fractionZoom(cam.cible));
}
// boutons et clavier : un petit pas fluide (facteur 1,25 par appui)
PV.zoomer = (pas, sx, sy) => viser(cam.cible * Math.pow(1.25, pas), sx, sy);
function animerZoom(dt) {
  if (cam.z === cam.cible) return;
  const a = ancre || { sx: W / 2, sy: H / 2 };
  const wx = (a.sx - W / 2) / cam.z + cam.x, wy = (a.sy - H / 2) / cam.z + cam.y;
  // rapprochement exponentiel : doux, sans a-coup, quelle que soit la cadence
  cam.z += (cam.cible - cam.z) * (1 - Math.exp(-dt * 14));
  if (Math.abs(cam.z - cam.cible) < 0.0005) cam.z = cam.cible;
  cam.x = wx - (a.sx - W / 2) / cam.z;
  cam.y = wy - (a.sy - H / 2) / cam.z;
}

let fermeParAppui = false;          // (l'appui a deja ferme un menu : le clic ne fait rien d'autre)
function clic(sx, sy, tactile) {
  if (fermeParAppui) { fermeParAppui = false; return; }
  // un clic sur la carte a cote d'un menu ouvert le ferme (et ne fait rien d'autre)
  if (!PV.mode.type && (PV.UI.menuOuvert() || PV.UI.objectifsOuverts())) {
    if (PV.UI.menuOuvert()) PV.UI.ouvrirMenu(false);
    if (PV.UI.objectifsOuverts()) PV.UI.basculerObjectifs(false);
    return;
  }
  const cs = versCase(sx, sy);
  // outils a deux points (trace de route ou de ligne, zone de selection) :
  // un clic pose le depart, un second l'arrivee
  const cleOutil = PV.mode.type + ':' + (PV.mode.outil || '');
  if (pointA && pointA.cle !== cleOutil) pointA = null;
  if (PV.mode.type === 'selection' || PV.mode.type === 'couper' || (PV.mode.type === 'routes' && ['tracer', 'quadrillage', 'bt', 'ht', 'sout', 'eau', 'egout'].indexOf(PV.mode.outil) >= 0)) {
    const c = versCase(sx, sy);
    if (!pointA) { pointA = { x: c.x, y: c.y, cle: cleOutil }; PV.son.jouer('clic'); return; }
    const z = { x0: pointA.x, y0: pointA.y, x1: c.x, y1: c.y };
    pointA = null;
    appliquerZone(z);
    return;
  }
  // modes « deplacer » : un clic choisit la nouvelle place
  if (PV.mode.type === 'deplacer') { poserDeplacement(versCase(sx, sy)); return; }
  if (PV.mode.type === 'deplacerSuivi') { deplacerSuivi(versCase(sx, sy)); return; }
  if (PV.mode.type === 'deplacerQuartier') { poserQuartier(versCase(sx, sy)); return; }
  // bateau pris en main : le clic choisit sa destination (ou une ile a explorer)
  if (PV.mode.type === 'bateau') { piloter(sx, sy); return; }
  // surprise de fete sous le clic
  if (!PV.mode.type || PV.mode.type === 'selection') {
    const o = surpriseSous((sx - W / 2) / cam.z + cam.x, (sy - H / 2) / cam.z + cam.y);
    if (o) { PV.ouvrirSurprise(o); return; }
  }
  // port et iles : hors de la grille, on teste en coordonnees a virgule
  if (!PV.mode.type) {
    const wx = (sx - W / 2) / cam.z + cam.x, wy = (sy - H / 2) / cam.z + cam.y;
    const a = wy / (TH / 2), b = wx / (TW / 2);
    const vuIle = mode3d && PV.ileEn(cs.x, cs.y) ? PV.R3D.choisir(sx, sy, W, H) : null;
    const batIle = (vuIle && vuIle.bat) || (PV.ileEn(cs.x, cs.y) && PV.batimentEn(cs.x, cs.y));
    if (batIle) { arreterSuivi(); PV.UI.selectionner(batIle); return; }
    if (PV.clicLittoral((a + b) / 2, (a - b) / 2)) return;
  }
  if (PV.mode.type === 'selection') { if (PV.enZone(cs.x, cs.y)) { PV.UI.ouvrirZone({ x0: cs.x, y0: cs.y, x1: cs.x, y1: cs.y }); PV.son.jouer('clic'); } return; }
  // en 3D : on prend ce qu'on voit sous le curseur (vehicule, passant, batiment entier)
  if (!PV.mode.type && mode3d) {
    const vu = PV.R3D.choisir(sx, sy, W, H);
    if (vu && (vu.agent || vu.pieton || vu.bucheron !== undefined)) { suivre(vu); return; }
    if (vu && vu.bat) { arreterSuivi(); PV.UI.selectionner(vu.bat); return; }
  }
  arreterSuivi();
  // fiche d'un batiment ouverte et clic a cote, sans batiment : on la ferme d'abord
  // (sinon un clic hors de la ville ou sur un terrain a acheter la laissait ouverte)
  if (!PV.mode.type && PV.selection && !PV.batimentEn(cs.x, cs.y)) { PV.UI.selectionner(null); return; }
  // terrain pas encore a soi : on propose de l'acheter, quel que soit le mode
  if (PV.enZone(cs.x, cs.y) && !PV.dansCarte(cs.x, cs.y) && !PV.estRoute(cs.x, cs.y)) {
    PV.UI.proposerTerrain(...PV.parcelleDe(cs.x, cs.y));
    return;
  }
  if (!PV.enZone(cs.x, cs.y) && !PV.ileEn(cs.x, cs.y) && PV.mode.type !== 'construire') return;
  if (PV.mode.type === 'construire') {
    // au doigt : un premier appui montre l'apercu, un second confirme
    const ca = PV.ancrer(PV.mode.id, cs.x, cs.y);
    if (tactile && (!survol || survol.x !== ca.x || survol.y !== ca.y)) { majSurvol(sx, sy); return; }
    const r = PV.construire(PV.mode.id, ca.x, ca.y);
    if (!r.ok && r.arbres) {
      // des arbres genent : on les marque, les bucherons iront les couper
      signalerArbres(r.arbres);
      PV.son.jouer('clic');
      return;
    }
    if (!r.ok && /assez d'argent/.test(r.raison) && PV.UI.proposerArgent(PV.prix(PV.mode.id) + (r.route ? r.route.length * PV.EQ.prixRoute : 0) - PV.etat().argent)) return;
    if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    // pose quand meme, mais a l'arret : on dit pourquoi
    if (r.avert) PV.UI.toast('⚠️ ' + PV.t(r.avert), 'erreur');
    // un rejet d'eaux usees pollue l'eau pompee a moins de 9 cases : on previent
    {
      const ids = PV.mode.id === 'rejet' ? ['pompe', 'station_pompage'] : ['pompe', 'station_pompage'].indexOf(PV.mode.id) >= 0 ? ['rejet'] : [];
      if (ids.length && PV.etat().bats.some(o => ids.indexOf(o.id) >= 0 && Math.abs(o.x - ca.x) + Math.abs(o.y - ca.y) <= 9))
        PV.UI.toast('⚠️ ' + PV.t('Rejet d\'eaux usées près d\'une pompe : l\'eau du robinet sera polluée (éloigne-les ou construis une station d\'épuration)'), 'erreur');
    }
    // on reste en mode construction : clic droit (ou "Terminé") pour en sortir
    PV.son.jouer('pose');
    PV.UI.maj(true);
    majSurvol(sx, sy);
    return;
  }
  if (PV.mode.type === 'routes') { outilRoute({ x0: cs.x, y0: cs.y, x1: cs.x, y1: cs.y }); return; }
  if (PV.mode.type === 'bateau') { piloter(sx, sy); return; }
  if (PV.mode.type === 'acheter') { PV.UI.toast('Ce terrain est déjà à toi', 'erreur'); return; }
  if (PV.mode.type === 'demolir') {
    // seulement ce qui est au sol sous le curseur (pas le volume du batiment vu de biais)
    const b = PV.batimentEn(cs.x, cs.y), k = cs.y * M + cs.x, S = PV.etat();
    if (b && b.id === 'mairie') { PV.UI.toast('La mairie ne se démolit pas', 'erreur'); PV.son.jouer('non'); return; }
    // un clic : c'est demoli tout de suite (la zone, elle, se choisit puis se confirme)
    if (PV.estRoute(cs.x, cs.y) && !b) {
      if (PV.routeFixe(cs.x, cs.y)) { PV.UI.toast('La route nationale ne se démolit pas', 'erreur'); PV.son.jouer('non'); return; }
      const r = PV.demolirRoute(cs.x, cs.y);
      if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      aDemolir.routes.delete(k);
    } else if (!b && !(S.lignes[k] || (S.eau && S.eau[k]) || (S.egout && S.egout[k]))) return;
    else {
      const garde = { bats: [...aDemolir.bats], routes: [...aDemolir.routes], reseaux: [...aDemolir.reseaux] };
      PV.viderDemolition();
      if (b) aDemolir.bats.add(b); else aDemolir.reseaux.add(k);
      PV.UI.toast('🔨 ' + PV.demolirSelection());
      for (const x of garde.bats) if (x !== b && S.bats.indexOf(x) >= 0) aDemolir.bats.add(x);
      for (const x of garde.routes) aDemolir.routes.add(x);
      for (const x of garde.reseaux) if (x !== k) aDemolir.reseaux.add(x);
    }
    PV.son.jouer('pose');
    PV.UI.majBandeau();
    PV.UI.maj(true);
    return;
  }
  // clic sur un arbre : on le marque (ou le demarque) pour les bucherons
  if (!PV.batimentEn(cs.x, cs.y) && PV.arbreEn(cs.x, cs.y) && PV.dansCarte(cs.x, cs.y)) {
    const k = cs.y * M + cs.x;
    if (PV.estMarque(k)) { PV.demarquerArbre(k); PV.UI.toast('Arbre gardé'); }
    else {
      PV.marquerArbres([k]);
      PV.UI.toast(aucuneCabane() ? '🪓 Arbre marqué : il faut une cabane de bûcheron pour le couper' : '🪓 Arbre marqué : un bûcheron va le couper');
    }
    PV.son.jouer('clic');
    PV.UI.selectionner(null);
    return;
  }
  PV.UI.selectionner(PV.batimentEn(cs.x, cs.y));
}
function piloter(sx, sy) {
  const wx = (sx - W / 2) / cam.z + cam.x, wy = (sy - H / 2) / cam.z + cam.y;
  const a = wy / (TH / 2), b = wx / (TW / 2), fx = (a + b) / 2, fy = (a - b) / 2;
  for (const d of PV.ILES) if (Math.hypot(fx - d.x, fy - d.y) < d.r + 0.6) { PV.son.jouer('clic'); PV.ouvrirIle(d.id); return; }
  const r = PV.naviguerVers(fx, fy);
  if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
  PV.son.jouer('clic');
  PV.UI.toast(r.quai ? '⚓ Retour au port · ' + PV.duree(r.duree) : '⛵ En route · arrivée dans ' + PV.duree(r.duree));
}
// la sauvegarde ecrit d'un coup ~30 Ko : on la fait quand le navigateur a un
// moment libre, pour ne pas faire sauter une image (au plus tard 1 s apres)
let sauvegardePrevue = false;
function sauverAuCalme() {
  if (sauvegardePrevue) return;
  sauvegardePrevue = true;
  const go = () => { sauvegardePrevue = false; PV.sauver(); };
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1000 }); else setTimeout(go, 0);
}
// ---------------------------------------------------------------- suivre quelqu'un
// La camera suit un vehicule, un passant ou un bucheron tant qu'il existe.
let suivi = null;
const NOMS_VEHICULES = { corbillard: 'Corbillard', bus: 'Bus', taxi: 'Taxi', camionnette: 'Camionnette', citadine: 'Voiture', berline: 'Voiture', suv: 'Voiture', camion: 'Camion', scooter: 'Scooter' };
function decrireSuivi(s) {
  if (s.agent) {
    const v = s.agent;
    if (v.cible) return 'Camion de déménagement · une famille de ' + (v.famille || 1) + ' arrive en ville';
    if (v.part) return 'Camion de déménagement · une famille de ' + (v.famille || 1) + ' quitte la ville, malheureuse';
    const motif = PV.motifVehicule(v);
    return (NOMS_VEHICULES[v.modele] || 'Véhicule') + (motif ? ' · ' + motif + (v.but ? ' (' + PV.DEF[v.but.id].nom.toLowerCase() + ')' : '') : '');
  }
  if (s.pieton) return (s.pieton.enfant ? 'Un enfant' : 'Un habitant') + ' · ' + PV.motifPieton(s.pieton);
  return 'Un bûcheron au travail';
}
function positionSuivi(s) {
  if (s.agent) return voitures.indexOf(s.agent) >= 0 ? position(s.agent, s.agent.voie || 0.17) : null;
  if (s.pieton) return pietons.indexOf(s.pieton) >= 0 && !s.pieton.cache ? positionPieton(s.pieton) : null;
  const w = PV.bucherons()[s.bucheron];
  return w ? { x: w.x, y: w.y } : null;
}
function suivre(s) {
  suivi = s;
  PV.UI.selectionner(null);
  PV.UI.majSuivi(decrireSuivi(s));
  PV.son.jouer('clic');
}
function arreterSuivi(message) {
  if (!suivi) return;
  suivi = null;
  PV.UI.majSuivi(null);
  if (message) PV.UI.toast(message);
}
PV.arreterSuivi = () => arreterSuivi();
// pour les scenes de test : suivre le premier vehicule
PV.suivrePremier = () => { const v = voitures.find(x => !x.cible) || voitures[0]; if (v) suivre({ agent: v }); return !!v; };
function majSuivi(dt) {
  if (!suivi) return;
  const p = positionSuivi(suivi);
  if (!p) { arreterSuivi(suivi.agent && suivi.agent.cible ? 'La famille est arrivée chez elle' : suivi.agent && suivi.agent.trajet ? (suivi.agent.but ? 'Arrivé : le véhicule s\'est garé' : 'Le véhicule a quitté la ville') : suivi.agent ? 'Le véhicule a quitté la ville' : 'Plus personne à suivre'); return; }
  // la camera rejoint en douceur le point suivi
  const [tx, ty] = iso(p.x, p.y, 0), k = Math.min(1, dt * 5);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  if (suivi.agent && suivi.agent.cible) PV.UI.majSuivi(decrireSuivi(suivi));
}
// repere sous ce qu'on suit : un anneau au sol
function repereSuivi() {
  if (!suivi) return;
  const p = positionSuivi(suivi);
  if (!p) return;
  const [x, y] = iso(p.x, p.y, 0);
  g.save(); g.translate(x, y); g.scale(1, 0.5);
  g.strokeStyle = '#3aa0d8'; g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, 13, 0, 7); g.stroke();
  g.restore();
}
// deplacer ce qu'on suit : un vehicule ou un passant sur une route, un bucheron sur du terrain libre
function deplacerSuivi(cs) {
  const s = suivi;
  if (!s) return;
  const k = cs.y * M + cs.x;
  if (s.bucheron !== undefined) {
    if (!PV.dansCarte(cs.x, cs.y) || PV.batimentEn(cs.x, cs.y)) { PV.UI.toast('Un bûcheron marche sur ses terrains, hors des bâtiments', 'erreur'); PV.son.jouer('non'); return; }
    PV.deplacerBucheron(s.bucheron, cs.x + 0.5, cs.y + 0.5);
  } else {
    if (!PV.estRoute(cs.x, cs.y)) { PV.UI.toast(s.pieton ? 'Un passant reste sur les trottoirs' : 'Un véhicule ne va que sur les routes', 'erreur'); PV.son.jouer('non'); return; }
    if (s.pieton) { replacerPieton(s.pieton, k); PV.son.jouer('pose'); PV.UI.finMode(); return; }
    const a = s.agent, vois = voisinsRoute(k);
    a.k = k; a.p = 0; a.demi = false; a.dirPrec = null; a.prec = null; a._px = undefined; a._cap = undefined;
    a.n = vois.length ? hasard(vois) : k;
    // un camion de demenagement repart vers sa maison depuis la
    if (a.chemin && a.cible) {
      const ch = cheminVers(a.cible, k);
      if (ch && ch.length > 1) { a.chemin = ch; a.i = 1; a.n = ch[1]; } else { a.chemin = null; PV.arriveeFamille(a.cible, a.famille || 1); a.cible = null; }
    }
  }
  PV.son.jouer('pose');
  PV.UI.finMode();
}
// deplacer un batiment : apercu au survol, clic pour poser
function poserDeplacement(cs) {
  const b = PV.mode.bat;
  // (demoli ou detruit pendant qu'on le deplacait : on sort du mode)
  if (!b || PV.etat().bats.indexOf(b) < 0) { PV.UI.finMode(); return; }
  const r = PV.deplacer(b, cs.x, cs.y);
  if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
  PV.son.jouer('pose');
  PV.UI.toast((PV.langue() === 'fr' ? '🔀 Déplacement réussi : ' + PV.DEF[b.id].nom : PV.t(PV.DEF[b.id].nom) + ' · ' + PV.t('déplacé')) + (r.prix ? ' · route −' + PV.fmt(r.prix) + ' 💰' : ''));
  PV.UI.finMode();
  PV.UI.selectionner(b);
}
PV.deplacerSuiviDispo = () => !!suivi;
// deplacer un quartier : le centre de la zone suit le curseur
function decalageQuartier(cs) {
  const z = PV.mode.zone;
  return [cs.x - Math.round((z.x0 + z.x1) / 2), cs.y - Math.round((z.y0 + z.y1) / 2)];
}
function planQuartier() {
  if (!survol || !PV.mode.zone) return null;
  const [dx, dy] = decalageQuartier(survol), cle = dx + ',' + dy;
  if (PV.mode.cle !== cle || !PV.mode.plan) { PV.mode.cle = cle; PV.mode.plan = PV.planQuartier(PV.mode.zone, dx, dy); }
  return PV.mode.plan;
}
function poserQuartier(cs) {
  const [dx, dy] = decalageQuartier(cs);
  const r = PV.deplacerQuartier(PV.mode.zone, dx, dy);
  if (!r.ok) { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
  PV.son.jouer('pose');
  PV.UI.toast('🔀 Quartier déplacé : ' + [r.bats ? r.bats + ' bâtiment' + (r.bats > 1 ? 's' : '') : '', r.routes ? r.routes + ' case' + (r.routes > 1 ? 's' : '') + ' de route' : ''].filter(Boolean).join(', ') +
    (r.restent ? ' · ' + r.restent + ' à cheval sur le bord ' + (r.restent > 1 ? 'sont restés' : 'est resté') : ''));
  PV.UI.finMode();
}
// pour les tests : la mecanique de deplacement des vehicules
PV._circulation = { avancer, position };
// ---------------------------------------------------------------- demolition groupee
const aDemolir = { bats: new Set(), routes: new Set(), reseaux: new Set() };
function basculer(ens, x) { if (ens.has(x)) ens.delete(x); else ens.add(x); }
PV.viderDemolition = () => { aDemolir.bats.clear(); aDemolir.routes.clear(); aDemolir.reseaux.clear(); };
PV.selectionDemolition = () => {
  const S = PV.etat();
  for (const b of [...aDemolir.bats]) if (S.bats.indexOf(b) < 0) aDemolir.bats.delete(b);
  const rendu = [...aDemolir.bats].reduce((t, b) => t + Math.round(b.invest * 0.5), 0);
  return { bats: aDemolir.bats.size, routes: aDemolir.routes.size, reseaux: aDemolir.reseaux.size, total: aDemolir.bats.size + aDemolir.routes.size + aDemolir.reseaux.size, rendu };
};
function ajouterZoneDemolition(z) {
  const S = PV.etat();
  for (const b of PV.batimentsZone(z)) aDemolir.bats.add(b);
  for (const k of PV.routesZone(z)) aDemolir.routes.add(k);
  for (const k of PV.casesZone(z)) if (S.lignes[k] || (S.eau && S.eau[k]) || (S.egout && S.egout[k])) aDemolir.reseaux.add(k);
}
PV.ajouterZoneDemolition = ajouterZoneDemolition;
PV.demolirSelection = function () {
  const S = PV.etat();
  let nb = 0, nr = 0, nl = 0, rendu = 0;
  for (const b of aDemolir.bats) { const r = PV.demolir(b); if (r.ok) { nb++; rendu += r.rendu; } }
  for (const k of aDemolir.routes) if (PV.demolirRoute(k % M, (k / M) | 0).ok) nr++;
  for (const k of aDemolir.reseaux) { const z = { x0: k % M, y0: (k / M) | 0, x1: k % M, y1: (k / M) | 0 }; nl += (PV.effacerLignesZone(z) + PV.effacerTuyauxZone(z)) ? 1 : 0; }
  PV.viderDemolition();
  PV.UI.selectionner(null);
  return [nb ? nb + ' bâtiment' + (nb > 1 ? 's' : '') : '', nr ? nr + ' route' + (nr > 1 ? 's' : '') : '', nl ? nl + ' ligne/tuyau' : ''].filter(Boolean).join(', ') + ' démoli' + (nb + nr + nl > 1 ? 's' : '') + (rendu ? ' · +' + PV.fmt(rendu) + ' 💰' : '');
};
// ce qui est choisi pour la demolition : en rouge au sol
function marquesDemolition() {
  if (PV.mode.type !== 'demolir') return;
  for (const b of aDemolir.bats) { const n = PV.taille(b); for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) losange(b.x + dx, b.y + dy, 'rgba(230,70,55,.5)'); }
  for (const k of aDemolir.routes) losange(k % M, (k / M) | 0, 'rgba(230,70,55,.5)');
  for (const k of aDemolir.reseaux) losange(k % M, (k / M) | 0, 'rgba(230,70,55,.35)');
}
const aucuneCabane = () => !PV.etat().bats.some(b => b.id === 'bucheron');
function signalerArbres(arbres) {
  PV.marquerArbres(arbres);
  // (phrase entiere traduite d'un coup : les morceaux colles ne se traduisaient pas)
  PV.UI.toast('🪓 ' + PV.t(arbres.length + (arbres.length > 1 ? ' arbres marqués' : ' arbre marqué') +
    (aucuneCabane() ? ' : construis une cabane de bûcheron pour les couper' : ' : les bûcherons vont les couper')), 'erreur');
}
// une zone vient d'etre entouree : on applique l'outil du mode en cours
function appliquerZone(z) {
  const S = PV.etat(), type = PV.mode.type;
  // raccourci (clic droit + glisser, appui long) : outil de selection, ou qu'on soit
  if (z.raccourci) { if (type !== 'selection') PV.UI.entrerMode('selection'); PV.UI.ouvrirZone(z); PV.son.jouer('clic'); return; }
  if (type === 'selection') { PV.UI.ouvrirZone(z); PV.son.jouer('clic'); return; }
  if (type === 'couper') {
    const n = PV.marquerZone(z.x0, z.y0, z.x1, z.y1);
    PV.UI.toast(n ? '🪓 ' + n + ' arbre' + (n > 1 ? 's' : '') + ' de plus à couper · ' + PV.arbresMarques().length + ' au total' +
      (aucuneCabane() ? ' (il faut une cabane de bûcheron)' : '') : 'Aucun arbre dans cette zone');
    PV.son.jouer(n ? 'clic' : 'non');
  } else if (type === 'demolir') {
    ajouterZoneDemolition(z);
    PV.UI.majBandeau();
  } else if (type === 'acheter') {
    PV.UI.proposerZoneTerrains(z);
  } else if (type === 'construire') {
    const r = PV.construireZone(PV.mode.id, z), nom = PV.DEF[PV.mode.id].nom.toLowerCase();
    if (r.poses) { PV.UI.toast('🏗️ ' + r.poses + ' × ' + (PV.langue() === 'fr' ? nom : PV.t(PV.DEF[PV.mode.id].nom)) + ' ' + PV.t('en construction'), 'niveau'); PV.son.jouer('pose'); }
    if (r.arbres.length) signalerArbres(r.arbres);
    else if (!r.poses) { PV.UI.toast(r.raison || 'Pas de place dans cette zone', 'erreur'); PV.son.jouer('non'); }
    PV.UI.maj(true);
  } else if (type === 'routes') outilRoute(z);
  PV.rafraichirApercu();
}
// outils de route, sur une zone ou une seule case
function outilRoute(z) {
  const o = PV.mode.outil;
  if (o === 'tracer' || o === 'quadrillage') {
    const r = PV.tracerRoute(o === 'quadrillage' ? PV.casesQuadrillage(z) : PV.cheminRoute(z.x0, z.y0, z.x1, z.y1), PV.mode.style);
    if (r.ok) { PV.son.jouer('pose'); PV.UI.toast('🛣️ ' + (r.n ? PV.t(r.n + (r.n > 1 ? ' cases de route' : ' case de route')) + (r.ponts ? ' ' + PV.t('dont ' + r.ponts + ' de pont') + ' 🌉' : '') : '') + (r.ameliorees ? (r.n ? ' · ' : '') + '⬆️ ' + PV.t(r.ameliorees + (r.ameliorees > 1 ? ' améliorées' : ' améliorée')) : '') + ' · −' + PV.fmt(r.prix) + ' 💰'); }
    else if (r.arbres) signalerArbres(r.arbres);
    else { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); }
  } else if (o === 'eau' || o === 'egout') {
    const ch = PV.completerReseau(PV.cheminRoute(z.x0, z.y0, z.x1, z.y1), o), r = PV.tracerTuyau(ch, o);
    if (r.ok) PV.ondeRaccord(ch, o);
    if (r.ok) { PV.son.jouer('pose'); PV.UI.toast((o === 'eau' ? '💧 ' : '🚽 ') + r.n + ' case' + (r.n > 1 ? 's' : '') + ' · −' + PV.fmt(r.prix) + ' 💰'); }
    else { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); }
  } else if (o === 'bt' || o === 'ht' || o === 'sout') {
    const ch = PV.completerReseau(PV.cheminRoute(z.x0, z.y0, z.x1, z.y1), o), r = PV.tracerLigne(ch, o);
    if (r.ok) PV.ondeRaccord(ch, o);
    if (r.ok) { PV.son.jouer('pose'); PV.UI.toast('⚡ ' + PV.t(r.n + (r.n > 1 ? ' cases de ligne' : ' case de ligne')) + ' · −' + PV.fmt(r.prix) + ' 💰' + (PV.raccordeRegion() ? ' · ' + PV.t('ville raccordée à la grande ligne') : '')); }
    else { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); }
  } else if (o === 'grandrond') {
    const r = PV.poserGrandRond(z.x0, z.y0, true);
    if (r.ok && r.retire) PV.UI.toast('Grand rond-point retiré');
    else if (r.ok) { PV.son.jouer('pose'); PV.UI.toast('⭕ Grand rond-point posé · −' + PV.fmt(r.prix) + ' 💰'); }
    else { PV.UI.toast(r.raison, 'erreur'); PV.son.jouer('non'); }
  } else if (o === 'rondpoint') {
    // un clic : pose ou retire ; une zone : tous les carrefours dedans
    const seul = z.x0 === z.x1 && z.y0 === z.y1;
    let n = 0, prix = 0, raison = '';
    for (const k of PV.casesZone(z)) {
      const r = PV.poserRondPoint(k % M, (k / M) | 0, seul);
      if (r.ok && r.retire) { PV.UI.toast('Rond-point retiré'); n = -1; }
      else if (r.ok) { n++; prix += r.prix; } else raison = r.raison;
    }
    if (n > 0) { PV.son.jouer('pose'); PV.UI.toast('⭕ ' + (n > 1 ? n + ' ronds-points' : 'Rond-point posé') + ' · −' + PV.fmt(prix) + ' 💰'); }
    else if (n === 0) { PV.UI.toast(raison || 'Aucun carrefour ici', 'erreur'); PV.son.jouer('non'); }
  } else if (o === 'effacer') {
    const nl = PV.effacerLignesZone(z) + PV.effacerTuyauxZone(z);
    if (nl) PV.UI.toast('⚡ ' + nl + ' case' + (nl > 1 ? 's' : '') + ' de ligne effacée' + (nl > 1 ? 's' : ''));
    const r = PV.effacerRoutesZone(z);
    if (r.n) { PV.son.jouer('pose'); PV.UI.toast('🧽 ' + r.n + ' case' + (r.n > 1 ? 's' : '') + ' de route effacée' + (r.n > 1 ? 's' : '') + (r.restent ? ' · ' + r.restent + ' gardée(s) pour desservir des bâtiments' : '')); }
    else if (!nl) { PV.UI.toast(r.restent ? 'Ces routes desservent des bâtiments : elles restent' : 'Rien à effacer ici', 'erreur'); PV.son.jouer('non'); }
  } else {
    const n = PV.peindreRoutes(PV.casesZone(z), PV.mode.style);
    PV.son.jouer(n ? 'pose' : 'non');
    if (!n) PV.UI.toast(PV.peintureManque ? 'Pas assez d\'argent pour repeindre' : 'Pas de route à repeindre ici', 'erreur');
  }
  PV.UI.maj(true);
}

cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  // clic droit : un simple clic quitte le mode en cours ; clic droit + glisser
  // entoure une zone (raccourci de l'outil de selection, partout)
  if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;   // (bouton du milieu : rien)
  if (e.button === 2) {
    cv.setPointerCapture(e.pointerId);
    const c = versCase(e.clientX, e.clientY);
    // dans un outil de zone : la zone de l'outil ; ailleurs : l'outil de selection
    droit = { x: e.clientX, y: e.clientY, bouge: false, zone: { x0: c.x, y0: c.y, x1: c.x, y1: c.y, raccourci: MODES_ZONE.indexOf(PV.mode.type) < 0 } };
    return;
  }
  cv.setPointerCapture(e.pointerId);
  // premier doigt (ou souris) : d'eventuels doigts « fantomes » (relache perdue
  // par un geste du systeme) sont oublies, sinon tout passait pour un pincement
  if (e.isPrimary) { pointeurs.clear(); pinch = null; }
  pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // un menu ouvert se ferme des qu'on touche la carte, meme si l'on glisse
  // ensuite pour deplacer la vue (un doigt bouge toujours un peu)
  if (pointeurs.size === 1 && !PV.mode.type && (PV.UI.menuOuvert() || PV.UI.objectifsOuverts())) {
    if (PV.UI.menuOuvert()) PV.UI.ouvrirMenu(false);
    if (PV.UI.objectifsOuverts()) PV.UI.basculerObjectifs(false);
    fermeParAppui = true;
  }
  if (pointeurs.size === 1) {
    glisse = false; depart = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
    // glisser deplace toujours la carte ; au doigt, un appui long (doigt
    // immobile) commence une zone, comme le clic droit + glisser a la souris
    if (e.pointerType !== 'mouse') {
      clearTimeout(appuiLong);
      appuiLong = setTimeout(() => {          // (650 ms : un toucher hesitant n'ouvre pas la selection)
        if (glisse || pointeurs.size !== 1 || !depart) return;
        const c = versCase(depart.x, depart.y);
        zoneSel = { x0: c.x, y0: c.y, x1: c.x, y1: c.y, raccourci: MODES_ZONE.indexOf(PV.mode.type) < 0 };
        try { if (navigator.vibrate) navigator.vibrate(25); } catch (er) { }
        PV.son.jouer('clic');
      }, 650);
    }
  }
  if (pointeurs.size === 2) {
    zoneSel = null; clearTimeout(appuiLong);
    const [p, q] = [...pointeurs.values()];
    pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), z: cam.z };
    glisse = true;
  }
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') majSurvol(e.clientX, e.clientY);
  if (droit) {
    if (Math.hypot(e.clientX - droit.x, e.clientY - droit.y) > 6) { droit.bouge = true; zoneSel = droit.zone; }
    const c = versCase(e.clientX, e.clientY); droit.zone.x1 = c.x; droit.zone.y1 = c.y;
    return;
  }
  if (!pointeurs.has(e.pointerId)) return;
  pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointeurs.size === 2 && pinch) {
    const [p, q] = [...pointeurs.values()];
    cam.z = cam.cible = borne(pinch.z * Math.hypot(p.x - q.x, p.y - q.y) / pinch.d);
    PV.UI.majZoom(fractionZoom(cam.z));
    return;
  }
  if (depart && pointeurs.size === 1) {
    const dx = e.clientX - depart.x, dy = e.clientY - depart.y;
    if (Math.hypot(dx, dy) > 6) { glisse = true; if (!zoneSel) clearTimeout(appuiLong); }
    if (zoneSel) { const c = versCase(e.clientX, e.clientY); zoneSel.x1 = c.x; zoneSel.y1 = c.y; return; }
    if (glisse) { arreterSuivi(); cam.x = depart.cx - dx / cam.z; cam.y = depart.cy - dy / cam.z; }
  }
});
function relache(e) {
  clearTimeout(appuiLong);
  if (droit && e.button === 2 || droit && e.type === 'pointercancel') {
    const d = droit;
    droit = null; zoneSel = null;
    if (d.bouge && e.type === 'pointerup') appliquerZone(d.zone);
    else if (e.type === 'pointerup') {
      if (pointA) { pointA = null; PV.son.jouer('clic'); }                      // annule le premier point
      else if (PV.mode.type) { PV.UI.finMode(); PV.son.jouer('clic'); } else { PV.UI.selectionner(null); if (PV.UI.menuOuvert()) PV.UI.ouvrirMenu(false); }
    }
    return;
  }
  const etait = pointeurs.has(e.pointerId);
  pointeurs.delete(e.pointerId);
  if (pointeurs.size < 2 && pinch) {
    // fin du pincement : le doigt qui reste reprend le glissement d'ou il est (la carte ne saute pas)
    pinch = null;
    const p = pointeurs.values().next().value;
    if (p) { depart = { x: p.x, y: p.y, cx: cam.x, cy: cam.y }; glisse = true; }
  }
  if (zoneSel && etait && pointeurs.size === 0) {
    const z = zoneSel;
    zoneSel = null;
    if ((glisse || z.raccourci) && e.type === 'pointerup') { appliquerZone(z); depart = null; pointeurs.clear(); fermeParAppui = false; return; }
  }
  if (etait && pointeurs.size === 0 && !glisse && e.type === 'pointerup') clic(e.clientX, e.clientY, e.pointerType !== 'mouse');
  if (pointeurs.size === 0) { depart = null; fermeParAppui = false; }
}
cv.addEventListener('pointerup', relache);
cv.addEventListener('pointercancel', relache);
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') survol = null; });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  // zoom proportionnel au mouvement : une molette donne un pas moyen,
  // un pave tactile de tout petits pas, donc un zoom parfaitement progressif
  const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
  viser(cam.cible * Math.exp(-Math.max(-300, Math.min(300, d)) * 0.0022), e.clientX, e.clientY);
}, { passive: false });
window.addEventListener('blur', () => { pointeurs.clear(); pinch = null; depart = null; clearTimeout(appuiLong); });
window.addEventListener('keydown', e => {
  // Echap ferme ce qui est au premier plan : une fenetre (comme un clic a cote),
  // le point de depart d'un trace, l'outil en cours, puis menu, objectifs et fiche
  if (e.key === 'Escape') {
    const fonds = document.querySelectorAll('.modal-fond, #gestion-fond'), fond = fonds[fonds.length - 1];
    const pack = document.querySelector('.pack-fond');
    if (fond) fond.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    else if (pack) {
      // coffre de cartes : « Super ! » s'il est fini, retourner tout s'il distribue, sinon on le referme
      const b = pack.querySelector('#pk-fin') || pack.querySelector('#pk-tout');
      if (b) b.click(); else if (pack.querySelector('#pk-ouvrir')) pack.remove();
    }
    else if (document.body.classList.contains('photo') && PV.UI.modePhoto) PV.UI.modePhoto(false);
    else if (pointA) pointA = null;
    else if (PV.mode.type) { PV.UI.finMode(); arreterSuivi(); }
    else {
      arreterSuivi();
      if (PV.UI.menuOuvert()) PV.UI.ouvrirMenu(false);
      if (PV.UI.objectifsOuverts()) PV.UI.basculerObjectifs(false);
      if (PV.selection) PV.UI.selectionner(null);
    }
  }
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;      // (on ecrit : pas de raccourcis)
  if (e.key === '+' || e.key === '=') PV.zoomer(1);
  if (e.key === '-') PV.zoomer(-1);
  if (e.key === ' ' && !(e.target && /BUTTON/.test(e.target.tagName))) e.preventDefault();
  const pas = 60 / cam.z, dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], q: [-1, 0], d: [1, 0], z: [0, -1], s: [0, 1] }[e.key];
  if (dir && !e.ctrlKey && !e.metaKey && !e.altKey) { arreterSuivi(); cam.x += dir[0] * pas; cam.y += dir[1] * pas; e.preventDefault(); }
});
// mode photo : une image tout de suite (3D + indications), pour l'enregistrer
PV.rendreMaintenant = function () {
  rendu();
  const c3 = document.getElementById('scene3d'), out = document.createElement('canvas');
  out.width = cv.width; out.height = cv.height;
  const o = out.getContext('2d');
  if (c3 && mode3d) o.drawImage(c3, 0, 0, out.width, out.height);
  o.drawImage(cv, 0, 0);
  return out;
};
PV.rafraichirApercu = () => {
  plan = !survol ? null : PV.mode.type === 'construire' && PV.mode.id ? PV.planifier(PV.mode.id, survol.x, survol.y)
    : PV.mode.type === 'deplacer' && PV.mode.bat ? PV.planDeplacement(PV.mode.bat, survol.x, survol.y)
    : PV.mode.type === 'deplacerQuartier' ? (PV.mode.plan = null, planQuartier()) : null;
};

// ---------------------------------------------------------------- boucle
let avant = performance.now(), cumul = 0, sauvegarde = 0;
// Qualite automatique : si les images mettent trop de temps a venir (jeu
// saccade), on baisse d'un cran la qualite 3D, sans rien demander au joueur.
let cumulImages = 0, nbImages = 0, debutMesure = 0;
function surveillerFluidite(maintenant, ecart) {
  if (!mode3d || document.hidden || ecart > 500) return;      // onglet cache : mesure faussee
  let choix = 'auto';
  try { choix = localStorage.getItem('pv_qualite') || 'auto'; } catch (e) { }
  if (choix !== 'auto') return;
  if (!debutMesure) debutMesure = maintenant;
  cumulImages += ecart; nbImages++;
  if (maintenant - debutMesure < 4000) return;
  const moyenne = cumulImages / nbImages;
  cumulImages = 0; nbImages = 0; debutMesure = maintenant;
  const q = PV.R3D.qualite(), suivante = { haute: 'moyenne', moyenne: 'basse' }[q], meilleure = { basse: 'moyenne', moyenne: 'haute' }[q];
  const ech = PV.R3D.echelle ? PV.R3D.echelle() : 1;
  if (moyenne > 45 && suivante) {
    PV.R3D.regler(suivante);
    trop[q] = true; bonnes = 0;
    PV.UI.toast('🖥️ Qualité graphique réduite pour garder le jeu fluide');
  } else if (moyenne > 40 && !suivante && ech > 0.5 && PV.R3D.echelle) {
    // deja en qualite basse et toujours saccade (petite carte graphique) :
    // la 3D est calculee en plus petit, par crans (moins 15 % de cote a chaque fois)
    PV.R3D.echelle(ech - 0.15); bonnes = 0;
  } else if (moyenne < 22 && ech < 1 && PV.R3D.echelle) {
    // tres fluide pendant 30 s : on rend un peu de nettete
    if (++bonnes >= 8) { bonnes = 0; PV.R3D.echelle(ech + 0.15); }
  } else if (moyenne < 22 && meilleure && !trop[meilleure]) {
    // tres fluide pendant 30 s d'affilee : on remonte d'un cran
    if (++bonnes >= 8) { bonnes = 0; PV.R3D.regler(meilleure); }
  } else bonnes = 0;
}
const trop = {};        // niveaux qui ont saccade sur cet appareil (on n'y revient pas)
let bonnes = 0;
// qualite de depart en automatique, selon l'appareil (ensuite on ajuste en mesurant)
function qualiteDeDepart() {
  const coeurs = navigator.hardwareConcurrency || 4, memoire = navigator.deviceMemory || 4;
  const tactile = matchMedia && matchMedia('(pointer: coarse)').matches;
  if (coeurs <= 4 || memoire <= 2 || (tactile && Math.min(screen.width, screen.height) < 600)) return 'basse';
  if (tactile || coeurs <= 6 || memoire <= 4) return 'moyenne';
  return 'haute';
}
PV.appliquerQualite = function () {
  if (!mode3d) return;
  let choix = 'auto';
  try { choix = localStorage.getItem('pv_qualite') || 'auto'; } catch (e) { }
  PV.R3D.regler(choix === 'auto' ? qualiteDeDepart() : choix);
  if (choix !== 'auto' && PV.R3D.echelle) PV.R3D.echelle(1);      // (qualite choisie a la main : pleine resolution)
  debutMesure = 0; cumulImages = 0; nbImages = 0;
};
let erreurVue = false;
function signalerErreur(e) {
  if (erreurVue) return;
  erreurVue = true;
  try { PV.mesure('erreur', String(e && e.message || e).slice(0, 120)); } catch (x) { }
  try { console.error(e); } catch (x) { }
}
PV.signalerErreur = signalerErreur;
let jetonImage = 0;
function boucle(maintenant) {
  // (demandee d'abord : une erreur dans une image ne fige jamais le jeu)
  requestAnimationFrame(boucle);
  // (pendant une image, certains calculs lourds sont gardes : PV.jetonImage ; en dehors, jamais)
  PV.jetonImage = ++jetonImage;
  try { image(maintenant); } catch (e) { signalerErreur(e); avant = maintenant; }
  PV.jetonImage = undefined;
}
const SIMU = ['majIles', 'majBucherons', 'majFetes', 'majEvenements', 'majServices', 'majFuneraire', 'majPompiers', 'majRetention', 'majVent', 'majBonheur', 'majPopulation', 'majEvolution'];
let murAvant = 0, perfAvant = 0;
function image(maintenant) {
  // (l'heure du PC a saute en avant ou en arriere : rien ne doit finir d'un
  // coup, et aucun minuteur ne doit s'allonger)
  const mur = Date.now();
  if (murAvant) { const saut = (mur - murAvant) - (maintenant - perfAvant); if (saut > 5000 || saut < -5000) PV.decalerTemps(saut); }
  murAvant = mur; perfAvant = maintenant;
  surveillerFluidite(maintenant, maintenant - avant);
  const dt = Math.min(0.1, (maintenant - avant) / 1000);
  avant = maintenant;
  temps += dt;
  // sur l'ecran titre, la ville vit (circulation) mais le temps du jeu attend
  // (pendant une pub, tout s'arrete : rien ne brule ni n'expire)
  const tS = performance.now();
  if (!PV.pause && !PV.enPub) {
    PV.tick(dt);
    // chaque systeme a part : si l'un plante, les autres continuent
    for (const f of SIMU) try { PV[f](dt); } catch (e) { signalerErreur(e); }
  }
  animerZoom(dt);
  const tC = performance.now();
  if (!PV.enPub) try { majCirculation(dt); } catch (e) { signalerErreur(e); }
  // suivi des performances (moyennes glissantes, en ms par image)
  const tF = performance.now();
  PV.dureeSimu = (PV.dureeSimu || 0) * 0.9 + (tC - tS) * 0.1;
  PV.dureeCirculation = (PV.dureeCirculation || 0) * 0.9 + (tF - tC) * 0.1;
  majSuivi(dt);
  const t0 = performance.now();
  // tremblement de terre : la vue tremble
  const sec = PV.secousse && !mouvementReduit ? PV.secousse() : 0;
  if (sec) {
    const ox = Math.sin(temps * 47) * 7 * sec, oy = Math.cos(temps * 39) * 5 * sec;
    cam.x += ox; cam.y += oy; rendu(); cam.x -= ox; cam.y -= oy;
  } else rendu();
  PV.dureeRendu = (PV.dureeRendu || 0) * 0.9 + (performance.now() - t0) * 0.1;   // suivi des performances
  cumul += dt; sauvegarde += dt;
  if (cumul > 0.25) { cumul = 0; PV.UI.maj(); }
  if (sauvegarde > 30 || (PV.aSauver && sauvegarde > 0.3)) { sauvegarde = 0; PV.aSauver = false; sauverAuCalme(); }
}

// ---------------------------------------------------------------- demarrage
PV.demarrer = function () {
  redim();
  activer3d();
  PV.charger();
  PV.centrerSur(C, C);
  PV.UI.init();
  cam.z = cam.cible = W < 700 ? 0.75 : 1;
  const vue = PV.etat().vue;
  if (vue && isFinite(vue.x) && isFinite(vue.y) && vue.z > 0) { cam.x = vue.x; cam.y = vue.y; cam.z = cam.cible = borne(vue.z); }
  PV.avantSauver.push(s => { s.vue = { x: Math.round(cam.x), y: Math.round(cam.y), z: +cam.cible.toFixed(3) }; });
  PV.UI.majZoom(fractionZoom(cam.z));
  PV.Ads.charge();
  if (!PV.pause) PV.Ads.jeuDemarre();
  // onglet en arriere-plan = jeu en pause : au retour, les echeances sont
  // decalees de la duree de l'absence (rien n'a avance entre-temps)
  let cache = 0;
  document.addEventListener('visibilitychange', () => {
    // (pendant une pub, c'est la fin de la pub qui decale le temps)
    murAvant = 0;
    if (document.hidden) { PV.sauver(); cache = Date.now(); }
    else if (cache) {
      // pendant une pub, c'est la fin de la pub qui decale ; une pub finie onglet cache
      // a deja decale jusqu'a sa fin (PV.finPub) : on ne decale que le reste
      if (!PV.enPub) PV.decalerTemps(Date.now() - Math.max(cache, PV.finPub || 0));
      cache = 0; avant = performance.now();
    }
  });
  window.addEventListener('beforeunload', () => PV.sauver());
  window.addEventListener('pagehide', () => PV.sauver());
  // chaque action du joueur (clic, touche, molette relachee) : sauvegarde juste apres
  for (const t of ['pointerup', 'keyup', 'change']) document.addEventListener(t, () => { PV.aSauver = true; }, true);
  requestAnimationFrame(boucle);
};

})(window.PV = window.PV || {});
