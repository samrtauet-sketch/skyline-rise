// ============================================================
//  Petite Ville - rendu 3D (three.js / WebGL)
//  Meme vue que le rendu 2D : camera orthographique a l'angle exact de
//  la projection isometrique 2:1 (azimut 45 deg, elevation 30 deg). Les
//  coordonnees ecran restent donc identiques : clics, routes automatiques
//  et interface fonctionnent sans changement.
//  Monde : X = colonne de la carte, Z = ligne, Y = hauteur (1 unite = 1 case).
// ============================================================
'use strict';
(function (PV) {
if (!window.THREE) return;
const T = THREE;
T.ColorManagement.legacyMode = false;          // couleurs hexadecimales vues comme sRGB

const PX = 45.2548;                            // pixels ecran par unite (zoom 1)
const HZ = 39.1918;                            // pixels ecran par unite de hauteur
const h = px => px / HZ;                       // hauteur exprimee en "pixels 2D" -> unites
const M = PV.MAX;
// batiments plus humains : les trois a la fois par defaut (?humain=0 : rendu
// d'origine ; ?humain=1 ou ?humain=1,3 : seulement celles-la, pour comparer)
const HUMAIN_Q = new URLSearchParams(location.search).get('humain');
const HV = HUMAIN_Q === null ? [1, 2, 3] : HUMAIN_Q.split(',').map(Number).filter(Boolean);
const H1 = HV.indexOf(1) >= 0, H2 = HV.indexOf(2) >= 0, H3 = HV.indexOf(3) >= 0, HUMAIN = HV.length > 0;

let renderer, scene, camera, soleil;
// lueur des incendies : deux lumieres toujours presentes (eteintes sans feu). Ajouter ou retirer
// une lumiere ferait recompiler tous les materiaux : un a-coup a chaque feu sur un PC modeste.
let lueursFeu = [];
const groupes = {};
let fixeSale = true;                 // decor fixe a redessiner (voir « decor fixe en cache »)
let pret = false;

// ---------------------------------------------------------------- style
// Style « low-poly doux » (facon jeux casual) : lumiere chaude et douce, ombres
// floues, couleurs naturelles un peu pastel, matieres mates, bords lisses.
// Pas de retouche globale des couleurs : on regle la lumiere et les palettes.

// ---------------------------------------------------------------- materiaux
const cacheMat = new Map();
function mat(couleur, opts) {
  const cle = couleur + JSON.stringify(opts || {});
  let m = cacheMat.get(cle);
  if (!m) {
    m = new T.MeshStandardMaterial(Object.assign({ color: couleur, roughness: 0.85, metalness: 0 }, opts || {}));
    cacheMat.set(cle, m);
  }
  return m;
}
const VERRE = () => mat(0x3b4f5e, { roughness: 0.25, metalness: 0.35 });
function canvasTex(w, hgt, dessin, repeter) {
  const c = document.createElement('canvas');
  c.width = w; c.height = hgt;
  dessin(c.getContext('2d'), w, hgt);
  const t = new T.CanvasTexture(c);
  t.encoding = T.sRGBEncoding;
  t.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;
  if (repeter) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  return t;
}
const hex = n => '#' + n.toString(16).padStart(6, '0');

// Facades : une travee (une fenetre sur un etage) repetee cols x etages.
// 'res' : fenetres a appui dans un mur ; 'bureau' : mur-rideau vitre ; 'vitrine' : rez-de-chaussee commercial
const cacheFacade = new Map();
function facade(style, mur, cols, etages) {
  const cle = style + mur + '|' + cols + 'x' + etages;
  let m = cacheFacade.get(cle);
  if (m) return m;
  const base = cacheFacade.get('tex' + style + mur) || canvasTex(128, 128, (g, w, hh) => {
    // dessin doux : coins arrondis, vitres en degrade calme, peu de contraste
    // avec le mur (une grille de fenetres trop contrastee scintille et fait « pixel »)
    const bloc = (x, y, l, h, r, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + l, y, x + l, y + h, r); g.arcTo(x + l, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + l, y, r); g.fill(); };
    const vitre = (y0, y1, haut, bas) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, haut); gr.addColorStop(1, bas); return gr; };
    g.fillStyle = hex(mur); g.fillRect(0, 0, w, hh);
    // enduit : un voile clair en haut, plus sombre en bas de chaque etage
    const voile = g.createLinearGradient(0, 0, 0, hh);
    voile.addColorStop(0, 'rgba(255,255,255,.06)'); voile.addColorStop(1, 'rgba(0,0,0,.06)');
    g.fillStyle = voile; g.fillRect(0, 0, w, hh);
    if (style === 'bureau') {
      bloc(5, 9, w - 10, hh - 18, 4, vitre(9, hh - 9, '#9fcbe4', '#5f8fb2'));
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(w / 2 - 1.5, 9, 3, hh - 18);   // meneau
    } else if (style === 'vitrine') {
      bloc(8, 26, w - 16, hh - 26, 5, 'rgba(60,72,84,.85)');
      bloc(13, 34, w - 26, hh - 46, 4, vitre(34, hh - 12, '#ffe7b8', '#f2c27c'));
    } else {
      bloc(32, 24, 64, 78, 7, 'rgba(250,246,238,.92)');                 // encadrement
      bloc(39, 31, 50, 64, 5, vitre(31, 95, '#a8cfe2', '#7099b0'));
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(62.5, 31, 3, 64);
      bloc(28, 100, 72, 7, 3.5, 'rgba(240,234,224,.95)');               // appui
    }
  }, true);
  cacheFacade.set('tex' + style + mur, base);
  const t = base.clone();
  t.needsUpdate = true;
  t.repeat.set(cols, etages);
  m = new T.MeshStandardMaterial({ map: t, roughness: style === 'bureau' ? 0.35 : 0.85, metalness: style === 'bureau' ? 0.25 : 0 });
  cacheFacade.set(cle, m);
  return m;
}
let texTuiles = null;
function toitMat(couleur) {
  if (!texTuiles) texTuiles = canvasTex(64, 64, (g, w, hh) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, hh);
    g.fillStyle = 'rgba(0,0,0,.22)';
    for (let y = 0; y < hh; y += 8) g.fillRect(0, y, w, 2);
    for (let y = 0; y < hh; y += 8) for (let x = (y / 8) % 2 * 6; x < w; x += 12) g.fillRect(x, y, 1, 8);
  }, true);
  return mat(couleur, { map: texTuiles, side: T.DoubleSide });
}

// ---------------------------------------------------------------- primitives
function ombres(o) { o.castShadow = true; o.receiveShadow = true; return o; }
// ---------------------------------------------------------------- fusion
// Chaque objet est fait de dizaines de petites pieces (murs, toits, fenetres,
// roues...) : autant d'appels de dessin, ce qui ralentit beaucoup les
// telephones et petits PC. On fusionne les pieces fixes d'un groupe :
// - les pieces de couleur unie (sans texture) en un seul maillage, la couleur
//   de chaque piece passant dans ses sommets (un materiau par « finition » :
//   rugosite, metal, transparence, lueur...) ;
// - les pieces texturees (facades) en un maillage par materiau.
const fInv = new T.Matrix4(), fRel = new T.Matrix4(), fNor = new T.Matrix3(), fV = new T.Vector3(), fC = new T.Color();
const bouge = o => o.userData.rotor || o.userData.tourneY || o.userData.tourneZ || o.userData.monte || o.userData.garder ||
  o.userData.flamme !== undefined || o.userData.fumee !== undefined || o.userData.lueur;
const uni = m => m.isMeshStandardMaterial && !m.map && !m.alphaMap && !m.emissiveMap && !m.normalMap && !m.bumpMap;
const finition = m => ({ vertexColors: true, roughness: m.roughness, metalness: m.metalness, flatShading: m.flatShading, side: m.side,
  transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, emissive: m.emissive.getHex(), emissiveIntensity: m.emissiveIntensity });
function fusionner(groupe) {
  fixeSale = 'fusionner';
  groupe.updateMatrixWorld(true);
  fInv.copy(groupe.matrixWorld).invert();
  // les pieces : un maillage entier, ou une partie (groupe de faces) d'un maillage a plusieurs materiaux
  const lots = new Map(), sources = new Set();
  groupe.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || !o.geometry.attributes.position || !o.geometry.attributes.normal) return;
    for (let p = o; p && p !== groupe; p = p.parent) if (bouge(p)) return;
    const g = o.geometry, mats = [].concat(o.material);
    const parts = Array.isArray(o.material) ? g.groups.map(gr => ({ debut: gr.start, compte: gr.count, m: mats[gr.materialIndex] })).filter(p => p.m)
      : [{ debut: 0, compte: g.index ? g.index.count : g.attributes.position.count, m: o.material }];
    for (const p of parts) {
      const cle = (uni(p.m) ? 'uni' + JSON.stringify(finition(p.m)) : p.m.uuid + '|' + !!g.attributes.uv + !!g.attributes.color) + '|' + o.castShadow + o.receiveShadow + '|' + o.renderOrder;
      (lots.get(cle) || lots.set(cle, []).get(cle)).push(Object.assign(p, { o }));
    }
    sources.add(o);
  });
  // rien a gagner : chaque lot ne contient qu'un maillage entier deja seul
  if (sources.size < 2 && ![...sources].some(o => Array.isArray(o.material))) return groupe;
  const nonIndexe = new Map();
  const plat = o => { let g = nonIndexe.get(o); if (!g) { g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; nonIndexe.set(o, g); } return g; };
  for (const liste of lots.values()) {
    const m0 = liste[0].m, couleurs = uni(m0);
    const n = liste.reduce((s, p) => s + p.compte, 0);
    const g0 = plat(liste[0].o), avecUv = !couleurs && !!g0.attributes.uv, avecCoul = couleurs || !!g0.attributes.color;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = avecUv ? new Float32Array(n * 2) : null, coul = avecCoul ? new Float32Array(n * 3) : null;
    let k = 0;
    for (const p of liste) {
      const g = plat(p.o), P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, U = g.attributes.uv;
      fRel.multiplyMatrices(fInv, p.o.matrixWorld); fNor.getNormalMatrix(fRel);
      if (couleurs) fC.copy(p.m.color);
      for (let j = p.debut; j < p.debut + p.compte; j++, k++) {
        fV.fromBufferAttribute(P, j).applyMatrix4(fRel); pos[k * 3] = fV.x; pos[k * 3 + 1] = fV.y; pos[k * 3 + 2] = fV.z;
        fV.fromBufferAttribute(N, j).applyMatrix3(fNor).normalize(); nor[k * 3] = fV.x; nor[k * 3 + 1] = fV.y; nor[k * 3 + 2] = fV.z;
        if (uv) { uv[k * 2] = U.getX(j); uv[k * 2 + 1] = U.getY(j); }
        if (coul) {
          const avecC = C && (!couleurs || p.m.vertexColors);
          const r = avecC ? C.getX(j) : 1, v = avecC ? C.getY(j) : 1, b = avecC ? C.getZ(j) : 1;
          coul[k * 3] = couleurs ? fC.r * r : r; coul[k * 3 + 1] = couleurs ? fC.g * v : v; coul[k * 3 + 2] = couleurs ? fC.b * b : b;
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    if (uv) geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (coul) geo.setAttribute('color', new T.BufferAttribute(coul, 3));
    geo.computeBoundingSphere();
    const o0 = liste[0].o, m = new T.Mesh(geo, couleurs ? mat(0xffffff, finition(m0)) : m0);
    m.castShadow = o0.castShadow; m.receiveShadow = o0.receiveShadow; m.renderOrder = o0.renderOrder;
    groupe.add(m);
  }
  for (const o of sources) { o.parent.remove(o); const g = nonIndexe.get(o); if (g && g !== o.geometry) g.dispose(); if (!o.geometry.userData.partage) o.geometry.dispose(); }
  return groupe;
}
// vide un groupe en liberant la memoire de la carte graphique (les geometries ;
// les materiaux sont partages et gardes en cache)
// objet passager retire de la scene (crue, feu, cargo) : ses geometries propres sont rendues au GPU
function liberer(o) { o.traverse(x => { if (x.geometry && !x.geometry.userData.partage) x.geometry.dispose(); }); }
function vider(groupe) {
  fixeSale = 'vider';
  // (InstancedMesh : ses tampons d'instances ne sont liberes que par son propre dispose)
  groupe.traverse(o => { if (o.geometry && !o.geometry.userData.partage) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  groupe.clear();
}
// bloc parallelepipedique en coordonnees locales (x/z en cases, y en unites)
function bloc(g, x0, z0, x1, z1, y0, y1, m) {
  const geo = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  const o = ombres(new T.Mesh(geo, m));
  o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  g.add(o);
  return o;
}
// immeuble avec facades : faces +X et +Z (celles qu'on voit) portent les fenetres
function corps(g, x0, z0, x1, z1, y0, y1, mur, style, etages, toit) {
  const cx = Math.max(1, Math.round((z1 - z0) * 3.2)), cz = Math.max(1, Math.round((x1 - x0) * 3.2));
  if (notesCorps) { const e = notesEch; notesCorps.push({ x0: x0 * e, z0: z0 * e, x1: x1 * e, z1: z1 * e, y0: y0 * e, y1: y1 * e, mur, style, etages, cx, cz }); }
  const fX = facade(style, mur, cx, etages), fZ = facade(style, mur, cz, etages), plein = mat(mur);
  return bloc(g, x0, z0, x1, z1, y0, y1, [fX, plein, toit || mat(0x8a8a86), plein, fZ, plein]);
}
function cyl(g, x, z, r, y0, y1, m, seg) {
  const o = ombres(new T.Mesh(new T.CylinderGeometry(r, r, y1 - y0, seg || 16), m));
  o.position.set(x, (y0 + y1) / 2, z); g.add(o); return o;
}
function cone(g, x, z, r, y, hh, m, seg) {
  const o = ombres(new T.Mesh(new T.ConeGeometry(r, hh, seg || 16), m));
  o.position.set(x, y + hh / 2, z); g.add(o); return o;
}
function sphere(g, x, y, z, r, m, demi) {
  const o = ombres(new T.Mesh(new T.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, demi ? Math.PI / 2 : Math.PI), m));
  o.position.set(x, y, z); g.add(o); return o;
}
// toit a deux pans : faitage le long de x ('x') ou de z
function toit2(g, x0, z0, x1, z1, y, hh, m, axe) {
  const d = 0.05; x0 -= d; z0 -= d; x1 += d; z1 += d;
  const P = [];
  if (axe === 'x') {
    const zm = (z0 + z1) / 2;
    const A = [x0, y, z0], B = [x1, y, z0], C = [x1, y, z1], D = [x0, y, z1], E = [x0, y + hh, zm], F = [x1, y + hh, zm];
    P.push(A, B, F, A, F, E, D, E, F, D, F, C, A, E, D, B, C, F);
  } else {
    const xm = (x0 + x1) / 2;
    const A = [x0, y, z0], B = [x1, y, z0], C = [x1, y, z1], D = [x0, y, z1], E = [xm, y + hh, z0], F = [xm, y + hh, z1];
    P.push(A, E, F, A, F, D, B, C, F, B, F, E, A, B, E, D, F, C);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3));
  const uv = [];
  for (let i = 0; i < P.length; i++) uv.push(P[i][0] * 2 + P[i][2] * 2, P[i][1] * 4);
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const o = ombres(new T.Mesh(geo, m));
  g.add(o); return o;
}
// toit a quatre pans : pyramide ramenee au rectangle
function toit4(g, x0, z0, x1, z1, y, hh, m) {
  const d = 0.05; x0 -= d; z0 -= d; x1 += d; z1 += d;
  const geo = new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  geo.rotateY(Math.PI / 4);
  const o = ombres(new T.Mesh(geo, m));
  o.scale.set(x1 - x0, hh, z1 - z0);
  o.position.set((x0 + x1) / 2, y + hh / 2, (z0 + z1) / 2);
  g.add(o); return o;
}
function plan(g, x0, z0, x1, z1, y, m) {
  const o = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), m);
  o.rotation.x = -Math.PI / 2;
  o.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  o.receiveShadow = true;
  g.add(o); return o;
}
// climatiseurs et aeration sur les toits plats
function technique(g, x0, z0, x1, z1, y, graine) {
  const m = mat(0xa7aaad);
  for (let i = 0; i < 2 + graine % 2; i++) {
    const cx = x0 + (x1 - x0) * (0.25 + ((graine * 37 + i * 53) % 55) / 100), cz = z0 + (z1 - z0) * (0.25 + ((graine * 17 + i * 29) % 50) / 100);
    bloc(g, cx - 0.07, cz - 0.06, cx + 0.07, cz + 0.06, y, y + 0.12, m);
  }
  cyl(g, x0 + (x1 - x0) * 0.8, z0 + (z1 - z0) * 0.3, 0.04, y, y + 0.22, mat(0x8e9296), 8);
}
const vari = (b, n) => Math.abs((b.x * 7 + b.y * 13) % n);
const MURS = [0xe4dac6, 0xc9b596, 0xd6d2ca, 0xb87a58, 0xefeae0];
const TUILES = [0x4e535b, 0x8a4a36, 0x6b5446, 0x5a5f58, 0x9c5a40];
function arbreMini(g, x, z, s) {
  cyl(g, x, z, 0.03 * s, 0, 0.25 * s, mat(0x5a4030), 6);
  const c = ombres(new T.Mesh(new T.IcosahedronGeometry(0.2 * s, 1), mat(0x5f8f3e, { flatShading: true })));
  c.position.set(x, 0.38 * s, z); g.add(c);
}

// ================================================================ TEST « batiments plus humains »
// Trois essais, actives par l'adresse (le rendu normal ne change pas) :
//   ?humain=1  vie aux fenetres : jardinieres, balcons, linge, stores, rideaux,
//              fenetres allumees le soir, boites aux lettres, velos
//   ?humain=2  habitants dehors : gens sur les perrons, les balcons, les toits,
//              en terrasse de cafe, enfants qui jouent dans les jardins
//   ?humain=3  bati chaleureux : couleurs plus variees, volets, soubassement,
//              chaines d'angle, fleurs au pied des murs, verandas, cabanons,
//              clotures, toits irreguliers, lumiere plus chaude
// Tout est dessine en instances (une poignee d'appels de dessin pour toute la
// ville) a partir des facades notees pendant la construction des batiments.
let notesCorps = null, notesEch = 1, humainSale = false;
const humAlea = (...k) => { let x = 2166136261; for (const v of k) { x ^= Math.round(v * 100) + 0x9e3779b9; x = Math.imul(x, 16777619); x ^= x >>> 13; } return ((x >>> 0) % 100003) / 100003; };
const geoHum = { boite: new T.BoxGeometry(1, 1, 1), boule: new T.IcosahedronGeometry(1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 10), cone: new T.ConeGeometry(1, 1, 12) };
for (const k in geoHum) geoHum[k].userData.partage = true;
const geoBouleBas = new T.IcosahedronGeometry(1, 0);             // (fleurs plus simples hors qualite haute)
geoBouleBas.userData.partage = true;
const hum = { boite: [], boule: [], cyl: [], cone: [], lueur: [], gens: [] };
let humOX = 0, humOZ = 0;
const _hq = new T.Quaternion(), _he = new T.Euler(), _hp = new T.Vector3(), _hs = new T.Vector3();
let humDensite = 1;
function humPoser(liste, x, y, z, sx, sy, sz, c, rx, ry) {
  if (liste === hum.boule && humDensite < 1 && humAlea(humOX + x, y, humOZ + z, 99) > humDensite) return;
  _he.set(rx || 0, ry || 0, 0, 'YXZ');
  liste.push({ m: new T.Matrix4().compose(_hp.set(humOX + x, y, humOZ + z), _hq.setFromEuler(_he), _hs.set(sx, sy, sz)), c });
}
// une piece posee contre une facade : u le long du mur, v vers le haut, w vers l'exterieur
function fPos(F, u, w) { return F.face === 'z' ? [F.px + u, F.pz + w] : [F.px + w, F.pz - u]; }
const fRy = F => (F.face === 'z' ? 0 : Math.PI / 2);
function fBoite(F, u, v, w, su, sv, sw, c, rx) { const [x, z] = fPos(F, u, w); humPoser(hum.boite, x, F.y + v, z, su, sv, sw, c, rx, fRy(F)); }
function fBoule(F, u, v, w, r, c) { const [x, z] = fPos(F, u, w); humPoser(hum.boule, x, F.y + v, z, r, r, r, c); }
function fCyl(F, u, v, w, r, hh, c, rx) { const [x, z] = fPos(F, u, w); humPoser(hum.cyl, x, F.y + v, z, r, hh, r, c, rx, fRy(F)); }
function fLueur(F, u, v, w, su, sv, c) { const [x, z] = fPos(F, u, w); humPoser(hum.lueur, x, F.y + v, z, su, sv, 0.002, c, 0, fRy(F)); }
const pBoite = (x0, z0, x1, z1, y0, y1, c, ry) => humPoser(hum.boite, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, 0, ry || 0);
const pBoule = (x, y, z, r, c, ey) => humPoser(hum.boule, x, y, z, r, r * (ey || 1), r, c);
const pCyl = (x, z, r, y0, y1, c) => humPoser(hum.cyl, x, (y0 + y1) / 2, z, r, y1 - y0, r, c);
const pCone = (x, z, r, y0, y1, c) => humPoser(hum.cone, x, (y0 + y1) / 2, z, r, y1 - y0, r, c);
// chaque fenetre des facades visibles (+X et +Z) : style, etage, position
function lesFenetres(notes, fn) {
  for (const c of notes) {
    if (c.style !== 'res' && c.style !== 'vitrine') continue;
    const Hf = (c.y1 - c.y0) / c.etages;
    for (let j = 0; j < c.etages; j++) {
      for (let i = 0; i < c.cz; i++) { const lw = (c.x1 - c.x0) / c.cz; fn({ face: 'z', px: c.x0 + (i + 0.5) * lw, pz: c.z1, y: c.y0 + j * Hf, Hf, lw, i, j, c }); }
      for (let i = 0; i < c.cx; i++) { const lw = (c.z1 - c.z0) / c.cx; fn({ face: 'x', px: c.x1, pz: c.z0 + (i + 0.5) * lw, y: c.y0 + j * Hf, Hf, lw, i, j, c }); }
    }
  }
}
const FLEURS = [0xe8505a, 0xf28ab0, 0xf5c542, 0xf6f2ea, 0x9a6ad0, 0xff8a3a];
const VERTS = [0x4f8a3a, 0x5f9a44, 0x3f7a36];
const TISSUS = [0xd9534f, 0x3f7cc0, 0x4f9a5a, 0xe8a33a, 0xf0ece2, 0x8a5aa8];
const RIDEAUX = [0xf3e6c8, 0xf0d0d0, 0xd8e6f0, 0xe8e0a8, 0xfaf8f2];
const LINGE = [0xfaf8f2, 0x6ea0e0, 0xf28ab0, 0xf5c542, 0xe0505a, 0x7ac08a];
const LUEURS = [0xffd27a, 0xffb860, 0xfff0c0, 0xffc890, 0xffe0a0, 0xa8c8ff];
const VOLETS = [0x5f8a5a, 0x5a7fa8, 0x8a3a3a, 0x7c8fa0, 0xc89a3a, 0x9a8ab8, 0x4a6a5a];
const TENUES = [0x3a78c0, 0xc84a4a, 0x4f9a4a, 0x3a414c, 0xe0a030, 0xf2f0ea, 0x8a5aa8, 0xe07a9a, 0x5ab8c0];
const PEAUX = [0xf1c8a8, 0xd8a47e, 0xa8714a, 0x6e4a32, 0xf5d6bc];
const pick = (l, r) => l[Math.min(l.length - 1, Math.floor(r * l.length))];
const corpsPrincipal = notes => notes.find(c => c.style === 'res') || notes[0];

// ---- version 1 : vie aux fenetres
function vieFenetres(b, notes, n, L) {
  lesFenetres(notes, F => {
    const { lw, Hf, j } = F, k = [b.x, b.y, F.face === 'z' ? 1 : 2, F.i, j, F.c.y0];
    const r = humAlea(...k, 1), r2 = humAlea(...k, 2), r3 = humAlea(...k, 3);
    const vb = 0.258 * Hf, vt = 0.758 * Hf, vs = 0.2 * Hf, gw = 0.195 * lw;
    if (F.c.style === 'vitrine') {
      // store de toile au-dessus de la vitrine
      if (r < 0.55 && !(b.id === 'boulangerie' && F.face === 'z')) fBoite(F, 0, vt + 0.03 * Hf, 0.035, 0.8 * lw, 0.008, 0.07, pick(TISSUS, r2), 0.5);
      if (r3 < 0.5) fLueur(F, 0, (vb + vt) / 2, 0.002, 0.7 * lw, (vt - vb) * 0.8, 0xffd890);
      return;
    }
    if (b.id === 'immeuble' && F.face === 'z' && j % 2 === 1) { /* balcons d'origine */ }
    else if (r < 0.32) {
      // jardiniere fleurie sous la fenetre
      fBoite(F, 0, vs + 0.016, 0.024, 0.46 * lw, 0.028, 0.034, r2 < 0.5 ? 0xb0603a : 0x8a6440);
      for (let q = 0; q < 4; q++) fBoule(F, (q - 1.5) * 0.11 * lw, vs + 0.036, 0.026, 0.017, q % 2 ? pick(FLEURS, humAlea(...k, 10 + q)) : pick(VERTS, r3));
    } else if (r < 0.5 && F.c.etages >= 3 && j >= 1) {
      // petit balcon : dalle, garde-corps, une plante, parfois du linge
      // garde-corps a barreaux (une main courante, des barreaux fins : on voit au travers)
      const rail = r2 < 0.5 ? 0x4a5058 : 0xf0ede6;
      fBoite(F, 0, 0.006, 0.045, 0.86 * lw, 0.012, 0.09, 0xcfc8bc);
      fBoite(F, 0, 0.066, 0.088, 0.86 * lw, 0.006, 0.008, rail);
      for (let q = 0; q <= 6; q++) fBoite(F, (q / 6 - 0.5) * 0.84 * lw, 0.039, 0.088, 0.004, 0.054, 0.004, rail);
      for (const sg of [-1, 1]) { fBoite(F, sg * 0.43 * lw, 0.066, 0.045, 0.006, 0.006, 0.086, rail); fBoite(F, sg * 0.43 * lw, 0.039, 0.06, 0.004, 0.054, 0.004, rail); }
      fCyl(F, 0.3 * lw, 0.026, 0.03, 0.014, 0.028, 0xb0603a);
      fBoule(F, 0.3 * lw, 0.06, 0.03, 0.024, pick(VERTS, r3));
      if (r3 < 0.45) {
        fBoite(F, -0.05 * lw, 0.13, 0.07, 0.7 * lw, 0.003, 0.003, 0xe8e4dc);
        for (let q = 0; q < 3; q++) fBoite(F, (q - 1) * 0.2 * lw - 0.05 * lw, 0.105, 0.07, 0.055, 0.045, 0.004, pick(LINGE, humAlea(...k, 20 + q)));
      }
    } else if (r < 0.62) {
      // store banne au-dessus de la fenetre
      fBoite(F, 0, vt + 0.035, 0.035, 0.56 * lw, 0.008, 0.07, pick(TISSUS, r2), 0.55);
    }
    // rideaux de part et d'autre de la vitre
    if (r2 < 0.38) for (const sg of [-1, 1]) fBoite(F, sg * (gw - 0.045 * lw), (vb + vt) / 2, 0.003, 0.1 * lw, (vt - vb) * 0.9, 0.003, pick(RIDEAUX, r3));
    // fenetre allumee le soir (couleurs chaudes variees, parfois la lueur bleue d'un ecran)
    if (r3 < 0.5) fLueur(F, 0, (vb + vt) / 2, 0.0015, 2 * gw * 0.94, (vt - vb) * 0.94, pick(LUEURS, humAlea(...k, 30)));
  });
  const c = corpsPrincipal(notes);
  if (b.id === 'maison') {
    // boite aux lettres au bord de l'allee, un velo contre le mur
    const cb = pick([0xf2c230, 0xc8403a, 0x3a6ab0, 0x4f8a4a], humAlea(b.x, b.y, 40));
    pCyl(0.64, 0.94, 0.006, 0, 0.07, 0x5a5048);
    pBoite(0.62, 0.925, 0.66, 0.955, 0.07, 0.1, cb);
    if (humAlea(b.x, b.y, 41) < 0.6) {
      if (H3 && humAlea(b.x, b.y, 20) < 0.4) velo(0.24, 0.89, 0, pick(TISSUS, humAlea(b.x, b.y, 42)));
      else velo(0.86, 0.5, Math.PI / 2, pick(TISSUS, humAlea(b.x, b.y, 42)));
    }
  } else if (b.id === 'immeuble') {
    for (let q = 0; q < 3; q++) if (humAlea(b.x, b.y, 43 + q) < 0.7) velo(0.2 + q * 0.065, 0.92, 0, pick(TISSUS, humAlea(b.x, b.y, 50 + q)));
  } else if (b.id === 'villa') {
    pCyl(1.05, 1.96, 0.006, 0, 0.07, 0x5a5048); pBoite(1.03, 1.94, 1.07, 1.975, 0.07, 0.1, 0x3a6ab0);
    velo(1.88, 0.6, Math.PI / 2, 0xd9534f); velo(1.88, 0.68, Math.PI / 2, 0x3f7cc0);
  }
}
// un velo : deux roues, un cadre, une selle (ry : 0 = le long de x)
function velo(x, z, ry, c) {
  const ux = Math.cos(ry), uz = -Math.sin(ry);
  for (const s of [-1, 1]) humPoser(hum.cyl, x + s * 0.035 * ux, 0.032, z + s * 0.035 * uz, 0.03, 0.006, 0.03, 0x22262c, Math.PI / 2, ry);
  humPoser(hum.boite, x, 0.05, z, 0.07, 0.008, 0.006, c, 0, ry);
  humPoser(hum.boite, x - 0.012 * ux, 0.07, z - 0.012 * uz, 0.02, 0.006, 0.01, 0x2a2a2a, 0, ry);
}

// ---- version 2 : habitants dehors
// une personne : type debout, marche (aller-retour), enfant (court en rond), assis, nage
function gens(x, y, z, type, o) {
  const r = humAlea(humOX + x, humOZ + z, y, 60);
  hum.gens.push(Object.assign({ x: humOX + x, y, z: humOZ + z, type, ph: r * 6.28, s: type === 'enfant' ? 0.68 : 0.92 + r * 0.16,
    c: pick(TENUES, humAlea(humOX + x, humOZ + z, 61)), peau: pick(PEAUX, humAlea(humOX + x, humOZ + z, 62)), ry: r * 6.28, R: 0.06, A: 0.12, axe: 'x',
    ordre: humAlea(humOX + x, humOZ + z, y, 63) }, o || {}));
}
function table(x, z) {
  pCyl(x, z, 0.007, 0, 0.065, 0x4a4e54);
  pCyl(x, z, 0.04, 0.065, 0.073, 0xf2f0ea);
}
function habitants(b, notes, n, L) {
  const gens = () => {};          // (les gens sont maintenant des passants qui ont un but : main.js)
  const c = corpsPrincipal(notes), a = q => humAlea(b.x, b.y, q);
  const id = b.id, cat = PV.DEF[id].cat;
  if (id === 'maison') {
    if (a(1) < 0.7) gens(0.64, 0, 0.88, 'debout', { ry: -Math.PI / 2 });
    if (a(5) < 0.5) gens(0.5, 0, 0.95, 'marche', { A: 0.3 });
    if (a(2) < 0.6) gens(0.89, 0, 0.55, 'enfant', { R: 0.05 });
    if (a(3) < 0.35) gens(0.89, 0, 0.3, 'enfant', { R: 0.045 });
    if (a(4) < 0.3) gens(0.3, 0, 0.89, 'debout', { ry: 0.5 });
  } else if (id === 'immeuble') {
    const H = c ? c.y1 : 0.6;
    if (a(1) < 0.6) gens(0.47, 0, 0.94, 'debout');
    if (a(2) < 0.5) gens(0.24, 0, 0.94, 'marche', { A: 0.08 });
    const etages = c ? c.etages : 3;
    for (let e = 1; e < etages; e += 2) if (a(10 + e) < 0.6) gens(0.4 + 0.2 * (a(20 + e) < 0.5), h(e * 12) + 0.03, 0.91, 'debout', { ry: -Math.PI / 2 + (a(30 + e) - 0.5) });
    if (L >= 3) { if (a(5) < 0.7) gens(0.62, H + 0.075, 0.62, 'debout'); if (a(6) < 0.5) gens(0.7, H + 0.075, 0.42, 'assis'); }
  } else if (id === 'villa') {
    gens(1.6, 0, 1.25, 'enfant', { R: 0.1 });
    if (a(1) < 0.6) gens(1.75, 0, 1.15, 'enfant', { R: 0.07 });
    gens(1.3, 0, 1.6, 'debout', { ry: Math.PI });
    if (a(2) < 0.7) gens(0.7, 0.02, 1.57, 'nage', { A: 0.35 });
    if (a(3) < 0.5) gens(0.95, 0.02, 1.47, 'nage', { A: 0.18 });
  } else if (id === 'tour' || id === 'siege' || id === 'affaires' || id === 'centre') {
    for (let q = 0; q < 3; q++) gens(0.5 + q * 0.45, 0, n - 0.12, 'marche', { A: 0.2 });
    if (a(1) < 0.5) gens(n - 0.12, 0, 0.8, 'marche', { A: 0.2, axe: 'z' });
  } else if (id === 'boulangerie') {
    // terrasse de cafe sous le store
    for (const x of [0.3, 0.68]) { table(x, 0.93); gens(x - 0.055, 0.035, 0.93, 'assis', { ry: 0 }); if (a(x * 10) < 0.6) gens(x + 0.055, 0.035, 0.93, 'assis', { ry: Math.PI }); }
    if (a(1) < 0.6) gens(0.92, 0, 0.6, 'marche', { A: 0.15, axe: 'z' });
  } else if (id === 'restaurant') {
    const nb = Math.min(3, L);
    for (let i = 0; i < nb; i++) { const x = 0.28 + i * 0.25; table(x, 0.83); gens(x - 0.06, 0.035, 0.83, 'assis', { ry: 0 }); if (a(i + 1) < 0.7) gens(x + 0.06, 0.035, 0.83, 'assis', { ry: Math.PI }); }
    gens(0.92, 0, 0.45, 'debout', { ry: Math.PI / 2 });
  } else if (id === 'parc') {
    gens(0.5, 0.017, 0.2, 'marche', { A: 0.12, axe: 'z' });
    gens(0.15, 0.017, 0.5, 'marche', { A: 0.1 });
    gens(0.5, 0, 0.78, 'enfant', { R: 0.08 });
    if (L >= 2) { gens(0.5, 0, 0.5, 'enfant', { R: 0.24 }); gens(0.5, 0, 0.5, 'enfant', { R: 0.24, ph: 3 }); }
  } else if (id === 'ecole' || id === 'lycee') {
    for (let q = 0; q < 3; q++) gens(0.3 + q * 0.2, 0, 0.92, 'enfant', { R: 0.04 + q * 0.01 });
  } else if (cat === 'commerce' && c) {
    const z = Math.min(n - 0.07, c.z1 + 0.07);
    gens((c.x0 + c.x1) / 2, 0, z, 'marche', { A: Math.min(0.25, (c.x1 - c.x0) / 3) });
    if (a(1) < 0.6) gens(c.x0 + 0.1, 0, z, 'debout', { ry: -Math.PI / 2 });
  } else if (cat === 'plage') {
    gens(0.3, 0, 0.75, 'debout'); gens(0.7, 0, 0.6, 'enfant', { R: 0.08 });
  }
}

// ---- version 3 : bati chaleureux et irregulier
function chaleureux(b, notes, n, L) {
  const a = q => humAlea(b.x, b.y, q), volet = pick(VOLETS, a(1)), pierre = pick([0xd8ccb4, 0xe8e0cc, 0xbfae92], a(2));
  lesFenetres(notes, F => {
    const { lw, Hf, j } = F;
    if (F.c.style !== 'res') return;
    const k = [b.x, b.y, F.face === 'z' ? 1 : 2, F.i, j, F.c.y0];
    const vb = 0.258 * Hf, vt = 0.758 * Hf;
    // volets ouverts de chaque cote de la fenetre (meme couleur pour toute la maison)
    if (humAlea(...k, 1) < 0.8) for (const sg of [-1, 1]) fBoite(F, sg * 0.33 * lw, (vb + vt) / 2, 0.005, 0.15 * lw, (vt - vb) * 1.04, 0.008, volet);
    // une fenetre sur trois : un pot de geranium sur l'appui
    if (humAlea(...k, 2) < 0.3 && !(H1 && humAlea(...k, 1) < 0.62)) { fCyl(F, 0, 0.21 * Hf + 0.012, 0.02, 0.014, 0.022, 0xb0603a); fBoule(F, 0, 0.21 * Hf + 0.032, 0.02, 0.02, humAlea(...k, 4) < 0.3 ? pick(VERTS, 0.5) : pick(FLEURS, humAlea(...k, 3))); }
  });
  for (const c of notes) {
    if (c.y0 > 0.01 || (c.style !== 'res' && c.style !== 'vitrine')) continue;
    // soubassement de pierre sur les facades visibles
    pBoite(c.x0, c.z1, c.x1 + 0.008, c.z1 + 0.008, 0, 0.045, 0x8f8577);
    pBoite(c.x1, c.z0, c.x1 + 0.008, c.z1 + 0.008, 0, 0.045, 0x8f8577);
    // chaines d'angle : pierres alternees au coin visible
    if (c.style === 'res') for (let y = 0.05, q = 0; y < c.y1 - 0.04; y += 0.065, q++) {
      const l = q % 2 ? 0.07 : 0.045;
      pBoite(c.x1 - l, c.z1, c.x1 + 0.007, c.z1 + 0.007, y, y + 0.055, pierre);
      pBoite(c.x1, c.z1 - (q % 2 ? 0.045 : 0.07), c.x1 + 0.007, c.z1, y, y + 0.055, pierre);
    }
    // fleurs au pied des murs (pas devant la porte)
    if (PV.DEF[b.id].cat === 'habitat') {
      for (let x = c.x0 + 0.04; x < c.x1 - 0.02; x += 0.055) {
        if (b.id === 'maison' && x > 0.37 && x < 0.61) continue;
        if (b.id === 'immeuble' && x > 0.37 && x < 0.63) continue;
        if (humAlea(b.x, b.y, x, 5) < 0.75) pBoule(x, 0.025, c.z1 + 0.03, 0.024, humAlea(b.x, b.y, x, 6) < 0.45 ? pick(VERTS, humAlea(x, 7)) : pick(FLEURS, humAlea(b.x, b.y, x, 8)), 0.8);
      }
      for (let z = c.z0 + 0.04; z < c.z1 - 0.02; z += 0.055) if (humAlea(b.x, b.y, z, 9) < 0.75) pBoule(c.x1 + 0.03, 0.025, z, 0.024, humAlea(b.x, b.y, z, 10) < 0.45 ? pick(VERTS, humAlea(z, 11)) : pick(FLEURS, humAlea(b.x, b.y, z, 12)), 0.8);
    }
  }
  if (b.id === 'maison') {
    const r = a(20);
    if (r < 0.4) {
      // veranda vitree sur le cote
      pBoite(0.8, 0.36, 0.95, 0.72, 0, 0.02, 0xd8d0c4);
      pBoite(0.81, 0.37, 0.94, 0.71, 0.02, 0.2, 0xa8c8d4);
      for (const z of [0.37, 0.54, 0.71]) pBoite(0.935, z - 0.008, 0.95, z + 0.008, 0.02, 0.2, 0xf2f0ea);
      pBoite(0.795, 0.355, 0.955, 0.725, 0.2, 0.215, 0xf2f0ea);
    } else if (r < 0.75) {
      // cabanon de jardin en bois
      pBoite(0.83, 0.22, 0.96, 0.4, 0, 0.13, 0x9a6a44);
      humPoser(hum.boite, 0.895, 0.15, 0.31, 0.15, 0.025, 0.21, 0x6a4a34, 0, 0);
      pBoite(0.958, 0.27, 0.962, 0.34, 0, 0.1, 0x6a4a34);
    }
    // cloture de bois devant (sauf si une haie y est deja)
    if (L < 4) {
      const bois = pick([0xf2ede2, 0x9a6a44, 0x6a8a5a], a(21));
      for (const [x0, x1] of [[0.05, 0.4], [0.6, 0.95]]) {
        for (let x = x0; x <= x1 + 1e-6; x += 0.05) pBoite(x - 0.006, 0.955, x + 0.006, 0.967, 0, 0.07, bois);
        pBoite(x0, 0.957, x1, 0.965, 0.045, 0.055, bois);
      }
    }
  } else if (b.id === 'villa') {
    pBoite(1.35, 1.0, 1.36, 1.95, 0, 0.06, 0x9a6a44);
  }
}

function construireHumain() {
  humDensite = qualite === 'haute' ? 1 : qualite === 'moyenne' ? 0.55 : 0;
  vider(groupes.humain);
  for (const k in hum) hum[k] = [];
  humGens = null;
  for (const [b, s] of suivis) {
    if (!s.notes) continue;
    humOX = b.x; humOZ = b.y;
    const n = PV.taille(b), L = Math.max(1, Math.min(5, b.niv));
    // (en qualite basse : pas de petits objets, seulement les tables des terrasses)
    if (H1 && humDensite > 0) vieFenetres(b, s.notes, n, L);
    if (H2) habitants(b, s.notes, n, L);
    if (H3 && humDensite > 0) chaleureux(b, s.notes, n, L);
  }
  humOX = humOZ = 0;
  const faire = (liste, geo, materiau, ombre) => {
    if (!liste.length) return null;
    const im = new T.InstancedMesh(geo, materiau, liste.length), c = new T.Color();
    liste.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, c.setHex(p.c)); });
    im.castShadow = ombre; im.receiveShadow = true;
    im.frustumCulled = false;                      // (les instances sont partout dans la ville)
    groupes.humain.add(im);
    return im;
  };
  faire(hum.boite, geoHum.boite, mat(0xffffff), true);
  faire(hum.boule, humDensite < 1 ? geoBouleBas : geoHum.boule, mat(0xffffff, { flatShading: true }), qualite === 'haute');
  faire(hum.cyl, geoHum.cyl, mat(0xffffff), true);
  faire(hum.cone, geoHum.cone, mat(0xffffff), true);
  humLueurs = faire(hum.lueur, geoHum.boite, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), false);
  if (humLueurs) humLueurs.receiveShadow = false;
  if (hum.gens.length) {
    // les gens : les premiers de la liste (au hasard) restent dehors la nuit
    hum.gens.sort((p, q) => p.ordre - q.ordre);
    const N = hum.gens.length, c = new T.Color();
    const corpsG = new T.InstancedMesh(new T.CapsuleGeometry(0.026, 0.06, 2, 6), mat(0xffffff), N);
    const tetes = new T.InstancedMesh(geoHum.boule, mat(0xffffff), N);
    hum.gens.forEach((p, i) => { corpsG.setColorAt(i, c.setHex(p.c)); tetes.setColorAt(i, c.setHex(p.peau)); });
    for (const im of [corpsG, tetes]) { im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; groupes.humain.add(im); }
    humGens = { corps: corpsG, tetes, liste: hum.gens };
    animerHumain(0, true);
  }
}
let humLueurs = null, humGens = null, humT = 0;
const _hm = new T.Matrix4();
// fenetres allumees le soir ; les gens bougent un peu, rentrent la nuit
function animerHumain(dt, force) {
  const hr = PV.heureJeu ? PV.heureJeu() : 12;
  const jour = hr < 5 || hr > 21 ? 0 : hr < 8 ? (hr - 5) / 3 : hr > 18 ? 1 - (hr - 18) / 3 : 1;
  if (humLueurs) { const o = Math.min(0.95, (1 - jour) * 1.2); humLueurs.material.opacity = o; humLueurs.visible = o > 0.02; }
  if (!humGens) return;
  humT += dt;
  if (!force && humT < 1 / 30) return;
  const t = performance.now() / 1000, l = humGens.liste;
  humT = 0;
  const N = Math.round(l.length * (0.15 + 0.85 * jour));
  for (let i = 0; i < N; i++) {
    const p = l[i], s = p.s;
    let x = p.x, z = p.z, y = p.y, ry = p.ry, sy = 1;
    if (p.type === 'enfant') {
      const a = t * 1.6 + p.ph;
      x += p.R * Math.cos(a); z += p.R * Math.sin(a); ry = -a; y += 0.012 * Math.abs(Math.sin(t * 9 + p.ph));
    } else if (p.type === 'marche' || p.type === 'nage') {
      const a = t * (p.type === 'nage' ? 0.25 : 0.32) + p.ph, d = p.A * Math.sin(a);
      if (p.axe === 'z') { z += d; ry = Math.cos(a) > 0 ? -Math.PI / 2 : Math.PI / 2; } else { x += d; ry = Math.cos(a) > 0 ? 0 : Math.PI; }
      if (p.type === 'marche') y += 0.006 * Math.abs(Math.sin(t * 8 + p.ph));
    } else if (p.type === 'assis') sy = 0.55;
    else ry += 0.35 * Math.sin(t * 0.5 + p.ph);
    const haut = 0.112 * s * sy;
    if (p.type === 'nage') {
      _hm.compose(_hp.set(x, y + 0.01, z), _hq.identity(), _hs.set(0, 0, 0));
      humGens.corps.setMatrixAt(i, _hm);
    } else {
      _he.set(0, ry, 0);
      _hm.compose(_hp.set(x, y + haut / 2, z), _hq.setFromEuler(_he), _hs.set(s, s * sy, s));
      humGens.corps.setMatrixAt(i, _hm);
    }
    const rt = 0.024 * s;
    _hm.compose(_hp.set(x, y + (p.type === 'nage' ? 0.02 : haut + rt * 0.9), z), _hq.identity(), _hs.set(rt, rt, rt));
    humGens.tetes.setMatrixAt(i, _hm);
  }
  humGens.corps.count = humGens.tetes.count = N;
  humGens.corps.instanceMatrix.needsUpdate = humGens.tetes.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- batiments
const B = {};
// dessine le batiment ; un modele fait pour 2x2 est agrandi s'il occupe 3x3 ou 4x4
function modele(g, id, b, L, n) {
  const d = PV.DEF[id], m = d.modele || d.size;
  if (!n || n === m) { (B[id] || B.maison)(g, b, L); if (b && b.solaireToit) noterModules(b, toitSolaire(g, n || m)); return; }
  const inner = new T.Group();
  notesEch = n / m;
  (B[id] || B.maison)(inner, b, L);
  notesEch = 1;
  inner.scale.setScalar(n / m);
  g.add(inner);
  if (b && b.solaireToit) noterModules(b, toitSolaire(g, n));
}
// la production des panneaux suit le nombre de modules vraiment poses (la surface du toit)
function noterModules(b, nb) {
  if (b.toitModules === nb) return;
  b.toitModules = nb;
  if (PV.invaliderServices) PV.invaliderServices();
}
// combien de modules tiendraient sur ce toit (avant de les poser : pour le prix)
const cacheModules = new Map();
function modulesToit(b) {
  const L = Math.max(1, Math.min(5, b.niv || 1)), n = PV.taille(b), cle = b.id + '|' + L + '|' + n + '|' + b.x + ',' + b.y;
  let nb = cacheModules.get(cle);
  if (nb === undefined) {
    const g = new T.Group(), essai = Object.assign({}, b, { solaireToit: true });
    parcelle(g, b.id, n); modele(g, b.id, essai, L, n);
    nb = essai.toitModules || 0;
    vider(g);
    if (cacheModules.size > 400) cacheModules.clear();
    cacheModules.set(cle, nb);
  }
  return nb;
}
// panneaux solaires poses sur le toit : on cherche la surface du toit sous
// chaque module (rayon vers le bas) et on le couche dessus, pente comprise
const rayonToit = new T.Raycaster(), basToit = new T.Vector3(0, -1, 0), hautToit = new T.Vector3(0, 1, 0);
// Panneaux solaires sur le toit, poses comme de vrais panneaux : une grille de
// rayons sonde le toit, on garde le plus grand pan plat (pas les domes ni les
// toits arrondis, pas les cheminees ni les blocs techniques, avec une marge
// au bord), puis on y pose un champ de modules de taille reelle : a plat sur
// un toit en pente (le pan tourne vers le sud, face a la camera), inclines en rangees sur un
// toit-terrasse.
const SOLEIL_H = new T.Vector2(1, 1).normalize();         // le « sud » : le pan qu'on voit depuis la camera
const MOD_L = 0.1, MOD_W = 0.062, MOD_JEU = 0.008;         // un module : 1,7 m x 1 m
let matsModule = null;
const geoModule = new Map();
function materiauxModule() {
  if (matsModule) return matsModule;
  const tex = canvasTex(64, 104, (c, w, hh) => {
    c.fillStyle = '#c8ccd0'; c.fillRect(0, 0, w, hh);                 // cadre alu
    c.fillStyle = '#17263d'; c.fillRect(3, 3, w - 6, hh - 6);         // cellules
    c.strokeStyle = 'rgba(160,185,220,.32)'; c.lineWidth = 1;
    for (let i = 1; i < 6; i++) { const x = 3 + i * (w - 6) / 6; c.beginPath(); c.moveTo(x, 3); c.lineTo(x, hh - 3); c.stroke(); }
    for (let j = 1; j < 10; j++) { const y = 3 + j * (hh - 6) / 10; c.beginPath(); c.moveTo(3, y); c.lineTo(w - 3, y); c.stroke(); }
  });
  const dessus = new T.MeshStandardMaterial({ map: tex, roughness: 0.22, metalness: 0.45 });
  const cote = mat(0xb8bcc0, { metalness: 0.5, roughness: 0.4 });
  matsModule = [cote, cote, dessus, cote, cote, cote];
  return matsModule;
}
// un module : le grand cote suivant z (portrait) ou x (paysage)
function geoMod(paysage, k) {
  const cle = paysage + '|' + k;
  let ge = geoModule.get(cle);
  if (!ge) {
    ge = paysage ? new T.BoxGeometry(MOD_L * k, 0.01, MOD_W * k) : new T.BoxGeometry(MOD_W * k, 0.01, MOD_L * k);
    if (paysage) {                                    // la texture suit le module couche
      const uv = ge.attributes.uv;
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setXY(i, uv.getY(i), 1 - u); }
    }
    geoModule.set(cle, ge);
  }
  return ge;
}
// le plus grand rectangle de cases libres (histogrammes)
function grandRectangle(libre, G) {
  const hauteur = new Array(G).fill(0);
  let best = null, aire = 0;
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) hauteur[i] = libre[j * G + i] ? hauteur[i] + 1 : 0;
    const pile = [];
    for (let i = 0; i <= G; i++) {
      const hh = i < G ? hauteur[i] : 0;
      while (pile.length && hauteur[pile[pile.length - 1]] >= hh) {
        const top = pile.pop(), haut = hauteur[top], debut = pile.length ? pile[pile.length - 1] + 1 : 0, a = haut * (i - debut);
        if (a > aire) { aire = a; best = { i0: debut, i1: i - 1, j0: j - haut + 1, j1: j }; }
      }
      pile.push(i);
    }
  }
  return best;
}
function toitSolaire(g, n) {
  const p0 = g.position.clone(), r0 = g.rotation.clone();
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true);
  const cibles = g.children.slice(), G = 16 * n, pas = n / G;
  let nb = 0;
  // 1. sonder le toit
  const cases = new Array(G * G).fill(null), plans = new Map();
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    rayonToit.set(new T.Vector3((i + 0.5) * pas, 50, (j + 0.5) * pas), basToit);
    const hit = rayonToit.intersectObjects(cibles, true)[0];
    if (!hit || !hit.face || hit.point.y < 0.12) continue;
    const nrm = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (nrm.y < 0) nrm.negate();                     // face dessinee a l'envers
    if (nrm.y < 0.6) continue;                       // trop raide : un mur, un bord de dome
    const d = nrm.dot(hit.point);
    const cle = Math.round(nrm.x * 50) + ',' + Math.round(nrm.z * 50) + ',' + Math.round(d * 80);
    cases[j * G + i] = cle;
    const pl = plans.get(cle) || { n: 0, nrm, d };
    pl.n++; plans.set(cle, pl);
  }
  // 2. le pan a garder : le plus grand, a egalite celui tourne vers le soleil
  let choix = null, score = 0;
  for (const [cle, pl] of plans) {
    const hz = new T.Vector2(pl.nrm.x, pl.nrm.z), plat = pl.nrm.y > 0.97;
    const s = pl.n * (plat ? 1.05 : 1 + 0.35 * (hz.length() > 1e-3 ? hz.normalize().dot(SOLEIL_H) : 0));
    if (pl.n >= 6 && s > score) { score = s; choix = cle; }
  }
  if (choix) {
    const pl = plans.get(choix), nrm = pl.nrm, plat = nrm.y > 0.97;
    // 3. cases libres : sur ce pan, avec une case de marge (bords, cheminees, edicules)
    const libre = new Array(G * G).fill(false);
    for (let j = 1; j < G - 1; j++) for (let i = 1; i < G - 1; i++) {
      let ok = true;
      for (let dj = -1; dj <= 1 && ok; dj++) for (let di = -1; di <= 1 && ok; di++) if (cases[(j + dj) * G + i + di] !== choix) ok = false;
      libre[j * G + i] = ok;
    }
    const r = grandRectangle(libre, G);
    if (r) {
      const x0 = r.i0 * pas + pas * 0.5, x1 = (r.i1 + 1) * pas - pas * 0.5, z0 = r.j0 * pas + pas * 0.5, z1 = (r.j1 + 1) * pas - pas * 0.5;
      const yPlan = (x, z) => (pl.d - nrm.x * x - nrm.z * z) / nrm.y;
      const mats = materiauxModule(), champ = new T.Group();
      if (plat) poserRangees(champ, mats, x0, x1, z0, z1, yPlan);
      else poserAPlat(champ, mats, nrm, x0, x1, z0, z1, yPlan);
      g.add(champ);
      champ.traverse(o => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && Array.isArray(o.material)) nb++; });
    }
  }
  g.position.copy(p0); g.rotation.copy(r0); g.updateMatrixWorld(true);
  return nb;
}
// toit en pente : les modules colles au pan, le grand cote dans le sens de la pente
function poserAPlat(champ, mats, nrm, x0, x1, z0, z1, yPlan) {
  const pente = Math.abs(nrm.x) > Math.abs(nrm.z) ? 'x' : 'z';
  const etire = Math.sqrt(1 + ((pente === 'x' ? nrm.x : nrm.z) / nrm.y) ** 2);   // longueur sur le toit / longueur au sol
  const q = new T.Quaternion().setFromUnitVectors(hautToit, nrm);
  for (const k of [1, 0.75]) {
    const lx = (pente === 'x' ? MOD_L * k / etire : MOD_W * k), lz = (pente === 'z' ? MOD_L * k / etire : MOD_W * k);
    const jx = MOD_JEU * (pente === 'x' ? 1 / etire : 1), jz = MOD_JEU * (pente === 'z' ? 1 / etire : 1);
    const nx = Math.floor((x1 - x0 + jx) / (lx + jx)), nz = Math.floor((z1 - z0 + jz) / (lz + jz));
    if (nx < 1 || nz < 1 || nx * nz < 2) continue;
    const ox = (x0 + x1) / 2 - (nx * (lx + jx) - jx) / 2 + lx / 2, oz = (z0 + z1) / 2 - (nz * (lz + jz) - jz) / 2 + lz / 2;
    const ge = geoMod(pente === 'x', k);
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) {
      const x = ox + a * (lx + jx), z = oz + c * (lz + jz);
      const m = new T.Mesh(ge, mats);
      m.quaternion.copy(q);
      m.position.set(x, yPlan(x, z), z).addScaledVector(nrm, 0.014);
      m.castShadow = true;
      champ.add(m);
    }
    return;
  }
}
// toit-terrasse : des rangees de modules inclines vers le soleil, sur des supports,
// espacees pour ne pas se faire de l'ombre
function poserRangees(champ, mats, x0, x1, z0, z1, yPlan) {
  const incl = 0.45, support = mat(0x9a9ea4, { metalness: 0.4 });
  for (const k of [1, 0.75]) {
    const L = MOD_L * k, W = MOD_W * k, prof = W * Math.cos(incl), pasRang = prof + W * 0.7;
    const nx = Math.floor((x1 - x0 + MOD_JEU) / (L + MOD_JEU)), nz = Math.floor((z1 - z0 - prof) / pasRang) + 1;
    if (nx < 1 || nz < 1 || nx * nz < 2) continue;
    const larg = nx * (L + MOD_JEU) - MOD_JEU, ox = (x0 + x1) / 2 - larg / 2 + L / 2;
    const oz = (z0 + z1) / 2 - ((nz - 1) * pasRang + prof) / 2 + prof / 2, haut = W * Math.sin(incl);
    const ge = geoMod(true, k);
    for (let c = 0; c < nz; c++) {
      const z = oz + c * pasRang, y = yPlan((x0 + x1) / 2, z);
      for (let a = 0; a < nx; a++) {
        const m = new T.Mesh(ge, mats);
        m.rotation.x = incl;                         // la face regarde vers le soleil (+z)
        m.position.set(ox + a * (L + MOD_JEU), y + haut / 2 + 0.012, z);
        m.castShadow = true;
        champ.add(m);
      }
      // le support a l'arriere de la rangee
      const s = new T.Mesh(new T.BoxGeometry(larg, haut + 0.012, 0.008), support);
      s.position.set((x0 + x1) / 2, y + (haut + 0.012) / 2, z - prof / 2 + 0.004);
      champ.add(s);
    }
    return;
  }
}
const MURS3 = [0xf0dcb8, 0xe8c4a0, 0xf2e6d0, 0xd99a78, 0xe6d2a8, 0xc8b8a0, 0xf4ece0, 0xe2b48c];
const TUILES3 = [0x9c5a40, 0x8a4a36, 0xb06848, 0x6b5446, 0x7a4a3c, 0x5a5f58];
B.maison = (g, b, L) => {
  let mur = MURS[vari(b, 5)], tuile = TUILES[vari(b, 5)], axe = vari(b, 2) ? 'x' : 'z';
  if (H3) { mur = pick(MURS3, humAlea(b.x, b.y, 70)); tuile = pick(TUILES3, humAlea(b.x, b.y, 71)); }
  const pente = H3 ? 0.8 + 0.5 * humAlea(b.x, b.y, 72) : 1;
  if (L >= 4) { plan(g, 0.04, 0.04, 0.96, 0.96, 0.012, mat(0x7a9c52)); bloc(g, 0.04, 0.9, 0.96, 0.96, 0, 0.1, mat(0x4f7a3e)); }
  if (L >= 5) { bloc(g, 0.58, 0.12, 0.92, 0.5, 0, h(12), mat(0xd8d0c4)); }
  const H = h(L >= 3 ? 30 : 18);
  corps(g, 0.18, 0.2, 0.8, 0.82, 0, H, mur, 'res', L >= 3 ? 2 : 1);
  bloc(g, 0.42, 0.815, 0.56, 0.83, 0, h(11), mat(0x6a4a34));
  bloc(g, 0.38, 0.82, 0.6, 0.92, h(11.5), h(12.8), mat(0x8a8e94));
  if (H3) { const cx = 0.26 + 0.38 * humAlea(b.x, b.y, 73); bloc(g, cx, 0.3, cx + 0.09, 0.39, H, H + h(14) * pente + h(6), mat(0xa0624a)); bloc(g, cx - 0.01, 0.29, cx + 0.1, 0.4, H + h(14) * pente + h(6), H + h(14) * pente + h(7.5), mat(0x7a6a5a)); }
  else if (L >= 2) bloc(g, 0.28, 0.3, 0.38, 0.4, H, H + h(18), mat(0xa0624a));
  toit2(g, 0.18, 0.2, 0.8, 0.82, H, h(14) * pente, toitMat(tuile), axe);
};
B.immeuble = (g, b, L) => {
  const mur = H3 ? pick([0xe8cfa8, 0xc87a58, 0xf0e2c8, 0xd8a888, 0xb8a890, 0xe8d8b8], humAlea(b.x, b.y, 74)) : [0xcbb99a, 0xa65a40, 0xd4d0c8, 0x8e959c][vari(b, 4)];
  const etages = 2 + L, H = h(etages * 12);
  corps(g, 0.14, 0.14, 0.86, 0.86, 0, H, mur, 'res', etages);
  bloc(g, 0.12, 0.12, 0.88, 0.88, H, H + 0.07, mat(0x9a9690));
  for (let e = 1; e < etages; e += 2) {
    bloc(g, 0.3, 0.86, 0.7, 0.96, h(e * 12), h(e * 12) + 0.03, mat(0xc8c4bc));
    bloc(g, 0.3, 0.955, 0.7, 0.96, h(e * 12), h(e * 12 + 4), mat(0x44505a, { transparent: true, opacity: 0.55 }));
  }
  bloc(g, 0.4, 0.86, 0.6, 0.98, h(10.5), h(11.5), mat(0x8a8e94));
  if (L >= 3) { plan(g, 0.18, 0.18, 0.82, 0.82, H + 0.075, mat(0x7a9c52)); arbreMini(g, 0.32, 0.32, 0.7); }
  else technique(g, 0.18, 0.18, 0.82, 0.82, H + 0.07, b.x + b.y);
};
B.villa = (g, b, L) => {
  plan(g, 0.04, 0.04, 1.96, 1.96, 0.012, mat(0x7a9c52));
  bloc(g, 0.25, 1.3, 1.25, 1.85, 0, 0.03, mat(0xe8e2d4));
  plan(g, 0.32, 1.37, 1.18, 1.78, 0.035, mat(0x3f9fc9, { roughness: 0.1, metalness: 0.2 }));
  const H = h(L >= 4 ? 34 : 22), mur = [0xf3ede0, 0xeadcc8][vari(b, 2)];
  corps(g, 0.25, 0.2, 1.3, 1.15, 0, H, mur, 'res', L >= 4 ? 2 : 1);
  toit4(g, 0.25, 0.2, 1.3, 1.15, H, h(16), toitMat(0xa8553c));
  corps(g, 1.35, 0.3, 1.8, 0.95, 0, h(16), mur, 'res', 1);
  bloc(g, 1.33, 0.28, 1.82, 0.97, h(16), h(19), mat(0xb9aa98));
  if (L >= 3) { arbreMini(g, 1.55, 1.4, 0.9); arbreMini(g, 1.75, 1.75, 0.8); }
};
B.tour = (g, b, L) => {
  const H = h(70 + L * 22);
  plan(g, 0.1, 0.1, 1.9, 1.9, 0.012, mat(0xbfc3c8));
  bloc(g, 0.3, 0.3, 1.7, 1.7, 0, h(8), mat(0xd8dde4));
  corps(g, 0.35, 0.35, 1.65, 1.65, h(8), H, 0x8fb2c8, 'bureau', Math.round((70 + L * 22) / 9));
  bloc(g, 0.6, 0.6, 1.4, 1.4, H, H + h(10), mat(0xdfe6ee));
  technique(g, 0.62, 0.62, 1.38, 1.38, H + h(10), b.x);
  if (L >= 5) cyl(g, 1, 1, 0.025, H + h(10), H + h(45), mat(0xbfc6ce), 6);
};
B.boulangerie = (g, b, L) => {
  const store = [0xc0504a, 0x4a7ac0, 0x5a9a5a][vari(b, 3)];
  const H = h(L >= 3 ? 30 : 20);
  corps(g, 0.16, 0.16, 0.84, 0.84, 0, h(13), 0xf1e4d0, 'vitrine', 1);
  corps(g, 0.16, 0.16, 0.84, 0.84, h(13), H, 0xf1e4d0, 'res', L >= 3 ? 2 : 1);
  const auvent = bloc(g, 0.16, 0.84, 0.84, 1.0, h(13), h(14), mat(store));
  auvent.rotation.x = -0.35; auvent.position.y += 0.02;
  bloc(g, 0.14, 0.14, 0.86, 0.86, H, H + 0.07, mat(0xc9b59a));
  bloc(g, 0.25, 0.3, 0.37, 0.42, H, H + h(14), mat(0x9a8a80));
};
B.restaurant = (g, b, L) => {
  const H = h(22 + (L >= 4 ? 10 : 0));
  corps(g, 0.2, 0.14, 0.86, 0.66, 0, H, 0xb8684a, 'vitrine', L >= 4 ? 2 : 1);
  toit2(g, 0.2, 0.14, 0.86, 0.66, H, h(10), toitMat(0x4f7a5a), 'x');
  plan(g, 0.14, 0.7, 0.9, 0.96, 0.012, mat(0xd8cdb8));
  for (let i = 0; i < Math.min(3, L); i++) {
    const x = 0.28 + i * 0.25;
    cyl(g, x, 0.83, 0.01, 0, 0.3, mat(0x6a5040), 6);
    cone(g, x, 0.83, 0.15, 0.27, 0.08, mat(i % 2 ? 0xf0ede4 : 0xc8503e), 12);
  }
};
function voitureGarée(g, x, z, c) {
  bloc(g, x - 0.07, z - 0.13, x + 0.07, z + 0.13, 0.02, 0.1, mat(c));
  bloc(g, x - 0.06, z - 0.07, x + 0.06, z + 0.05, 0.1, 0.16, VERRE());
}
B.supermarche = (g, b, L) => {
  const coul = [0xc0453e, 0x3a78c0, 0x3f9658][vari(b, 3)];
  plan(g, 0.05, 1.2, 1.95, 1.95, 0.012, mat(0x6a6d72));
  for (let i = 0; i < 7; i++) plan(g, 0.25 + i * 0.25, 1.3, 0.27 + i * 0.25, 1.6, 0.014, mat(0xe8e8e2));
  for (let i = 0; i < Math.min(L + 1, 5); i++) voitureGarée(g, 0.38 + i * 0.25, 1.45, [0xb8bcc2, 0x2f4a78, 0xa8322a, 0xecebe6, 0x3a414c][i]);
  const H = h(26 + (L >= 4 ? 8 : 0));
  corps(g, 0.15, 0.15, 1.85, 1.1, 0, H, 0xeef1f4, 'vitrine', 1);
  bloc(g, 0.15, 1.1, 1.85, 1.12, H - h(8), H - h(2), mat(coul));
  bloc(g, 0.13, 0.13, 1.87, 1.12, H, H + 0.05, mat(0xc2c8ce));
  technique(g, 0.3, 0.25, 1.7, 1.0, H + 0.05, b.x + 3);
};
B.centre = (g, b, L) => {
  const H = h(34 + L * 7);
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xd8d2c4));
  corps(g, 0.15, 0.15, 1.85, 1.85, 0, H, 0xe6e0ea, 'bureau', 3 + L);
  bloc(g, 0.12, 0.12, 1.88, 1.88, H, H + 0.08, mat(0xc9c0d4));
  sphere(g, 1, H + 0.08, 1, 0.5, mat(0xa8d0e8, { roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.85 }), true);
};
// bureaux : rez-de-chaussee vitre, etages en mur-rideau, bandeaux clairs
B.bureaux = (g, b, L) => {
  const etages = 2 + L, H = h(12 + etages * 10), pierre = [0xd8d4cc, 0xc4b8a6, 0x9aa3ab][vari(b, 3)];
  plan(g, 0.06, 0.06, 0.94, 0.94, 0.012, mat(0xc9c6c0));
  corps(g, 0.16, 0.16, 0.84, 0.84, 0, h(12), 0xd8d4cc, 'vitrine', 1);
  corps(g, 0.16, 0.16, 0.84, 0.84, h(12), H, 0x8fb2c8, 'bureau', etages);
  for (let e = 0; e <= etages; e++) bloc(g, 0.155, 0.155, 0.845, 0.845, h(12 + e * 10) - 0.012, h(12 + e * 10) + 0.012, mat(pierre));
  for (const [x, z] of [[0.15, 0.15], [0.81, 0.15], [0.15, 0.81], [0.81, 0.81]]) bloc(g, x, z, x + 0.04, z + 0.04, 0, H, mat(pierre));
  bloc(g, 0.14, 0.14, 0.86, 0.86, H, H + 0.05, mat(0xb8bcc0));
  technique(g, 0.2, 0.2, 0.8, 0.8, H + 0.05, b.x + b.y);
  bloc(g, 0.38, 0.84, 0.62, 0.9, h(12), h(13), mat(0x4a5560));          // marquise de l'entree
};
B.siege = (g, b, L) => {
  const H = h(60 + L * 16), pierre = [0xdcd8d0, 0xb9aa98][vari(b, 2)];
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xd2cdc2));
  corps(g, 0.15, 0.15, 1.85, 1.3, 0, h(16), pierre, 'vitrine', 1);
  bloc(g, 0.13, 0.13, 1.87, 1.32, h(16), h(17.5), mat(0x9aa0a6));
  corps(g, 0.35, 0.3, 1.65, 1.15, h(17.5), H, 0x8fb2c8, 'bureau', Math.round((60 + L * 16) / 9));
  // lames verticales en pierre sur la facade
  for (let i = 0; i < 6; i++) { const x = 0.38 + i * 0.25; bloc(g, x, 1.15, x + 0.03, 1.19, h(17.5), H, mat(pierre)); }
  bloc(g, 0.33, 0.28, 1.67, 1.17, H, H + h(6), mat(pierre));
  technique(g, 0.5, 0.4, 1.5, 1.05, H + h(6), b.x);
  // parvis arbore
  arbreMini(g, 0.35, 1.65, 0.75); arbreMini(g, 1.65, 1.65, 0.75);
  bloc(g, 0.8, 1.55, 1.2, 1.75, 0, 0.04, mat(0xbfc3c8));
};
B.affaires = (g, b, L) => {
  const H1 = h(90 + L * 20), H2 = H1 + h(40 + L * 10);
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xc8ccd0));
  bloc(g, 0.2, 0.2, 1.8, 1.8, 0, h(10), mat(0x3f4a54));
  corps(g, 0.3, 0.3, 1.7, 1.7, h(10), H1, 0x6f8fa8, 'bureau', Math.round((90 + L * 20) / 9));
  bloc(g, 0.28, 0.28, 1.72, 1.72, H1, H1 + h(3), mat(0xd8dde2));
  corps(g, 0.5, 0.5, 1.5, 1.5, H1 + h(3), H2, 0x6f8fa8, 'bureau', Math.round((40 + L * 10) / 9));
  bloc(g, 0.48, 0.48, 1.52, 1.52, H2, H2 + h(4), mat(0xd8dde2));
  cone(g, 1, 1, 0.42, H2 + h(4), h(24), mat(0x9fb4c4, { roughness: 0.3, metalness: 0.4 }), 4);
  cyl(g, 1, 1, 0.02, H2 + h(26), H2 + h(55), mat(0xc8ced4), 6);
};
// transports en commun
B.arret_bus = (g, b, L) => {
  plan(g, 0.05, 0.05, 0.95, 0.95, 0.012, mat(0xb9b6ae));
  const poteau = mat(0x5a6470), vitre = mat(0xa6d8f0, { transparent: true, opacity: 0.45 });
  // abri : deux poteaux, un toit, une paroi vitree au fond et un banc
  for (const x of [0.2, 0.8]) cyl(g, x, 0.55, 0.02, 0, h(24), poteau, 6);
  bloc(g, 0.15, 0.4, 0.85, 0.72, h(24), h(25.5), mat(0x3a7ad0));
  bloc(g, 0.2, 0.42, 0.8, 0.44, h(3), h(23), vitre);
  bloc(g, 0.28, 0.48, 0.72, 0.58, h(5), h(6.5), mat(0x7a5a40));
  // panneau de l'arret
  cyl(g, 0.9, 0.85, 0.015, 0, h(30), poteau, 6);
  bloc(g, 0.86, 0.83, 0.94, 0.87, h(24), h(31), mat(0xf2c230));
  if (L >= 2) bloc(g, 0.35, 0.72, 0.65, 0.76, h(2), h(16), mat(0xe8e4dc));   // plan du reseau
};
B.depot_bus = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x5e6166));
  for (let i = 0; i < 5; i++) plan(g, 0.25 + i * 0.32, 1.25, 0.27 + i * 0.32, 1.9, 0.014, mat(0xe8e8e2));
  const H = h(26);
  corps(g, 0.15, 0.15, 1.85, 1.05, 0, H, 0xc9c4b8, 'res', 1);
  for (let i = 0; i < 3; i++) bloc(g, 0.3 + i * 0.5, 1.04, 0.7 + i * 0.5, 1.06, 0, h(20), mat(0x6a737c));
  toit2(g, 0.15, 0.15, 1.85, 1.05, H, h(9), toitMat(0x5a5f66), 'x');
  // bus gares devant le depot
  const cols = [0xe8a531, 0x3a7ad0, 0x3fa864];
  for (let i = 0; i < Math.min(1 + L, 4); i++) {
    const x = 0.42 + i * 0.32;
    bloc(g, x - 0.1, 1.3, x + 0.1, 1.85, 0.02, h(13), mat(cols[i % 3]));
    bloc(g, x - 0.102, 1.34, x + 0.102, 1.81, h(7), h(11), VERRE());
  }
};
B.metro = (g, b, L) => {
  plan(g, 0.05, 0.05, 0.95, 0.95, 0.012, mat(0xcfc9bd));
  // bouche de metro : tremie, rambardes, verriere
  bloc(g, 0.25, 0.3, 0.75, 0.8, 0.0, 0.016, mat(0x2a2e33));
  for (let i = 0; i < 5; i++) bloc(g, 0.27, 0.32 + i * 0.09, 0.73, 0.4 + i * 0.09, 0.016, 0.02 + (4 - i) * 0.008, mat(0x8a8e94));
  const fer = mat(0x2f6a4a);
  bloc(g, 0.23, 0.28, 0.25, 0.82, 0, h(8), fer); bloc(g, 0.75, 0.28, 0.77, 0.82, 0, h(8), fer); bloc(g, 0.23, 0.28, 0.77, 0.3, 0, h(8), fer);
  const verre = mat(0xa6d8f0, { transparent: true, opacity: 0.4, side: T.DoubleSide });
  const v = bloc(g, 0.22, 0.27, 0.78, 0.83, h(20), h(21), verre); v.rotation.x = 0.18;
  for (const [x, z] of [[0.24, 0.3], [0.76, 0.3], [0.24, 0.8], [0.76, 0.8]]) cyl(g, x, z, 0.012, 0, h(20), fer, 6);
  // le grand « M » sur son mat
  cyl(g, 0.88, 0.15, 0.015, 0, h(34), mat(0x5a6470), 6);
  bloc(g, 0.82, 0.13, 0.94, 0.17, h(28), h(36), mat(0xf2c230));
  bloc(g, 0.85, 0.125, 0.91, 0.175, h(30), h(34), mat(0x2f3540));
  if (L >= 3) { arbreMini(g, 0.12, 0.85, 0.6); arbreMini(g, 0.88, 0.85, 0.6); }
};
B.gare = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xcfc9bd));
  // quais et voies a l'arriere
  plan(g, 0.05, 0.05, 1.95, 0.55, 0.014, mat(0x6e675e));
  for (const z of [0.18, 0.42]) { plan(g, 0.05, z - 0.05, 1.95, z - 0.035, 0.018, mat(0x9aa0a6)); plan(g, 0.05, z + 0.035, 1.95, z + 0.05, 0.018, mat(0x9aa0a6)); }
  bloc(g, 0.05, 0.55, 1.95, 0.7, 0, 0.05, mat(0xbab4a8));
  // grande halle vitree en demi-cylindre
  const halle = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 1.7, 20, 1, true, 0, Math.PI), mat(0x9fc4d8, { transparent: true, opacity: 0.55, side: T.DoubleSide, roughness: 0.2 }));
  halle.rotation.z = Math.PI / 2; halle.rotation.y = Math.PI / 2; halle.rotation.x = 0;
  halle.position.set(1, 0.05, 0.36); halle.scale.set(1, 1, 1); g.add(halle);
  // batiment voyageurs en pierre, avec son horloge
  const H = h(30 + L * 4), pierre = 0xe2d6c0;
  corps(g, 0.2, 0.8, 1.8, 1.55, 0, H, pierre, 'res', 2);
  toit2(g, 0.2, 0.8, 1.8, 1.55, H, h(12), toitMat(0x4e535b), 'x');
  corps(g, 0.85, 0.75, 1.15, 1.6, 0, H + h(26), pierre, 'res', 3);
  toit4(g, 0.85, 0.75, 1.15, 1.6, H + h(26), h(12), toitMat(0x4e535b));
  const horloge = cyl(g, 1, 1.6, 0.09, H + h(14), H + h(14) + 0.01, mat(0xf4f0e6), 20);
  horloge.rotation.x = Math.PI / 2; horloge.position.set(1, H + h(16), 1.61);
  plan(g, 0.3, 1.6, 1.7, 1.92, 0.016, mat(0xbab4a8));
  arbreMini(g, 0.3, 1.78, 0.7); arbreMini(g, 1.7, 1.78, 0.7);
};
B.ferme = (g, b, L) => {
  const c1 = [0x9bb85a, 0xd8bc5a][vari(b, 2)];
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x7a5a3a));
  for (let i = 0; i < 9; i++) plan(g, 0.08, 0.9 + i * 0.11, 1.92, 0.97 + i * 0.11, 0.016, mat(i % 2 ? c1 : 0x7a8a40));
  corps(g, 0.15, 0.12, 1.0, 0.78, 0, h(22), 0xa84a3a, 'res', 1);
  toit2(g, 0.15, 0.12, 1.0, 0.78, h(22), h(14), toitMat(0x5a4a3a), 'z');
  cyl(g, 1.35, 0.4, 0.2, 0, h(30 + L * 4), mat(0xd8dde2), 20);
  sphere(g, 1.35, h(30 + L * 4), 0.4, 0.2, mat(0xb0b8c0), true);
  if (L >= 3) { cyl(g, 1.7, 0.4, 0.15, 0, h(24 + L * 3), mat(0xd8dde2), 20); sphere(g, 1.7, h(24 + L * 3), 0.4, 0.15, mat(0xb0b8c0), true); }
};
B.scierie = (g, b, L) => {
  plan(g, 0.05, 0.05, 0.95, 0.95, 0.012, mat(0xa8906a));
  corps(g, 0.14, 0.12, 0.7, 0.62, 0, h(18), 0x8a5e3e, 'res', 1);
  toit2(g, 0.14, 0.12, 0.7, 0.62, h(18), h(10), toitMat(0x5a6a70), 'x');
  const bois = mat(0xc8a070);
  for (let i = 0; i < Math.min(4, 1 + L); i++) for (let k = 0; k < 3; k++) {
    const o = cyl(g, 0.3 + (i % 2) * 0.35, 0.75 + (i >> 1) * 0.12 + k * 0.035, 0.03, 0, 0.3, bois, 8);
    o.rotation.z = Math.PI / 2; o.position.y = 0.035 + (k % 2) * 0.05;
  }
};
// cabane en rondins, billot et pile de buches (plus grosse avec le niveau)
B.bucheron = (g, b, L) => {
  plan(g, 0.05, 0.05, 0.95, 0.95, 0.012, mat(0x8a7a52));
  const rondin = mat(0x8a5a34), joint = mat(0x5a3a22);
  bloc(g, 0.16, 0.14, 0.66, 0.62, 0, h(20), rondin);
  for (let i = 1; i < 6; i++) {
    bloc(g, 0.155, 0.62, 0.665, 0.625, h(i * 3.4) - 0.006, h(i * 3.4) + 0.006, joint);
    bloc(g, 0.66, 0.135, 0.665, 0.625, h(i * 3.4) - 0.006, h(i * 3.4) + 0.006, joint);
  }
  for (const [x, z] of [[0.16, 0.62], [0.66, 0.62], [0.66, 0.14]]) cyl(g, x, z, 0.035, 0, h(21), mat(0x6e4628), 8);
  bloc(g, 0.36, 0.621, 0.46, 0.63, 0, h(12), mat(0x4a2e1a));
  bloc(g, 0.52, 0.621, 0.6, 0.63, h(8), h(14), VERRE());
  toit2(g, 0.1, 0.1, 0.72, 0.68, h(20), h(12), toitMat(0x4a5a3a), 'x');
  cyl(g, 0.25, 0.25, 0.04, h(26), h(36), mat(0x7a6a60), 8);
  // pile de buches le long du mur
  const bois = mat(0xb88a58), bout = mat(0xd8b070);
  const n = Math.min(4, 1 + L);
  for (let r = 0; r < n; r++) for (let k = 0; k < 4 - (r % 2); k++) {
    const o = cyl(g, 0.8, 0.2 + k * 0.1 + (r % 2) * 0.05, 0.045, 0, 0.26, bois, 8);
    o.rotation.z = Math.PI / 2; o.position.y = 0.045 + r * 0.08;
    const e = cyl(g, 0.931, 0.2 + k * 0.1 + (r % 2) * 0.05, 0.043, 0, 0.004, bout, 8);
    e.rotation.z = Math.PI / 2; e.position.y = 0.045 + r * 0.08;
  }
  // billot avec la hache plantee
  cyl(g, 0.3, 0.82, 0.07, 0, 0.1, mat(0x9a7048), 10);
  cyl(g, 0.3, 0.82, 0.068, 0.1, 0.104, bout, 10);
  const manche = cyl(g, 0.31, 0.82, 0.008, 0.1, 0.24, mat(0x6a4a2a), 5); manche.rotation.z = -0.4;
  bloc(g, 0.27, 0.81, 0.31, 0.83, 0.1, 0.14, mat(0x9aa0a8, { metalness: 0.6, roughness: 0.4 }));
};
// eolienne : mat conique, nacelle, trois pales figees (pas d'animation)
function eolienne(g, x, z, k) {
  const blanc = mat(0xf2f2ee);
  const mat_ = ombres(new T.Mesh(new T.CylinderGeometry(0.025 * k, 0.06 * k, 1.5 * k, 10), blanc));
  mat_.position.set(x, 0.75 * k, z); g.add(mat_);
  bloc(g, x - 0.05 * k, z - 0.04 * k, x + 0.1 * k, z + 0.04 * k, 1.47 * k, 1.55 * k, blanc);
  const moyeu = new T.Group(), rotor = new T.Group();
  moyeu.position.set(x + 0.11 * k, 1.51 * k, z);
  for (let i = 0; i < 3; i++) {
    const p = bloc(rotor, -0.01 * k, -0.03 * k, 0.01 * k, 0.03 * k, 0, 0.7 * k, blanc);
    p.castShadow = false;                                   // les pales tournent : pas d'ombre figee
    const piv = new T.Group(); piv.rotation.x = i * Math.PI * 2 / 3 + 0.4; piv.add(p); rotor.add(piv);
  }
  rotor.userData.rotor = 0.9 + ((x * 7 + z * 13) % 5) * 0.08;   // vitesse un peu differente pour chacune
  rotor.rotation.x = (x * 3 + z) % 6;
  moyeu.add(rotor);
  moyeu.rotation.y = -Math.PI / 4;
  g.add(moyeu);
}
// ---- services publics
// tour de refroidissement (profil hyperbolique tourne)
function refroidissement(g, x, z, r, hh, coul) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new T.Vector2(r * (0.62 + 0.38 * Math.pow(2 * t - 1, 2)) * (1 - 0.12 * t), t * hh)); }
  const o = ombres(new T.Mesh(new T.LatheGeometry(pts, 24), mat(coul || 0xd8d6d0, { side: T.DoubleSide })));
  o.position.set(x, 0, z); g.add(o);
  const bord = cyl(g, x, z, r * 0.9, hh - 0.02, hh, mat(0x9a9890), 24);
  return bord;
}
function cheminee(g, x, z, r, hh, rayee) {
  for (let i = 0; i < 6; i++) cyl(g, x, z, r * (1 - i * 0.03), hh * i / 6, hh * (i + 1) / 6, mat(rayee && i % 2 ? 0xc8443a : 0xc9c4ba), 12);
}
B.eolienne = (g, b, L) => {
  plan(g, 0.3, 0.3, 0.7, 0.7, 0.008, mat(0xa8a49a));
  eolienne(g, 0.5, 0.5, 0.9 + 0.12 * Math.min(4, L - 1));
};
B.solaire = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.01, mat(0x8a9a6a));
  const verre = mat(0x1e3050, { roughness: 0.18, metalness: 0.5 }), cadre = mat(0xb8bcc0, { metalness: 0.5 });
  const rangs = 3 + Math.min(2, L - 1);
  for (let r = 0; r < rangs; r++) for (let c = 0; c < 3; c++) {
    const x0 = 0.15 + c * 0.58, z0 = 0.15 + r * (1.7 / rangs);
    bloc(g, x0 + 0.2, z0 + 0.12, x0 + 0.26, z0 + 0.18, 0, 0.12, cadre);
    const p = bloc(g, x0, z0, x0 + 0.5, z0 + 0.26, 0.11, 0.13, verre);
    p.rotation.x = -0.45;
  }
};
B.centrale_bois = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x8a8478));
  corps(g, 0.15, 0.2, 1.2, 1.1, 0, h(30), 0x9a6a48, 'res', 2);
  toit2(g, 0.15, 0.2, 1.2, 1.1, h(30), h(12), toitMat(0x5a5a5a), 'x');
  cheminee(g, 1.45, 0.45, 0.1, h(70), false);
  // grosses piles de buches
  const bois = mat(0xb88a58);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6 - r; k++) {
    const o = cyl(g, 0.3 + k * 0.13 + r * 0.065, 1.55, 0.06, 0, 0.55, bois, 8);
    o.rotation.x = Math.PI / 2; o.position.y = 0.06 + r * 0.1;
  }
};
B.centrale_charbon = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x7a7670));
  corps(g, 0.1, 0.9, 1.15, 1.85, 0, h(40), 0x8a8e94, 'bureau', 3);
  bloc(g, 0.08, 0.88, 1.17, 1.87, h(40), h(42), mat(0x5a5e64));
  refroidissement(g, 0.55, 0.45, 0.38, 0.95);
  cheminee(g, 1.55, 1.4, 0.09, h(110), true);
  // tas de charbon
  const tas = cone(g, 1.5, 0.45, 0.32, 0, 0.22, mat(0x26262a, { flatShading: true }), 7);
  tas.scale.z = 0.8;
};
B.nucleaire = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x9aa0a2));
  refroidissement(g, 0.5, 0.5, 0.42, 1.25, 0xe4e2dc);
  refroidissement(g, 1.45, 0.5, 0.42, 1.25, 0xe4e2dc);
  // batiment reacteur : cylindre et dome
  cyl(g, 0.6, 1.45, 0.34, 0, 0.5, mat(0xd8d4cc), 24);
  sphere(g, 0.6, 0.5, 1.45, 0.34, mat(0xc8c4bc), true);
  corps(g, 1.1, 1.15, 1.85, 1.8, 0, h(30), 0xb8bcc0, 'bureau', 2);
  bloc(g, 1.08, 1.13, 1.87, 1.82, h(30), h(32), mat(0x2e7ab8));
};
B.pompe = (g, b, L) => {
  plan(g, 0.12, 0.12, 0.88, 0.88, 0.008, mat(0xa8b0b4));
  corps(g, 0.2, 0.45, 0.65, 0.85, 0, h(16), 0x5a8ab8, 'res', 1);
  toit2(g, 0.2, 0.45, 0.65, 0.85, h(16), h(8), toitMat(0x3a4a5a), 'x');
  // chateau d'eau
  for (const [x, z] of [[0.6, 0.15], [0.85, 0.15], [0.6, 0.38], [0.85, 0.38]]) cyl(g, x, z, 0.015, 0, 0.45, mat(0x8a9096), 5);
  cyl(g, 0.725, 0.265, 0.17, 0.45, 0.62 + 0.04 * Math.min(4, L), mat(0x4aa0e0), 16);
  cone(g, 0.725, 0.265, 0.18, 0.62 + 0.04 * Math.min(4, L), 0.08, mat(0x3a7ab0), 16);
};
B.station_pompage = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xa8b0b4));
  // salle des pompes et ses tuyaux bleus
  corps(g, 0.15, 0.95, 1.2, 1.85, 0, h(22), 0x6a9ac4, 'res', 1);
  toit2(g, 0.15, 0.95, 1.2, 1.85, h(22), h(10), toitMat(0x3a4a5a), 'x');
  const tuyau = mat(0x2e7ab8);
  for (const z of [0.35, 0.65]) { const t = cyl(g, 0.7, z, 0.06, 0, 1.1, tuyau, 10); t.rotation.z = Math.PI / 2; t.position.set(0.7, 0.12, z); }
  // deux reservoirs
  for (const [x, z] of [[1.55, 0.5], [1.55, 1.4]]) {
    cyl(g, x, z, 0.3, 0, 0.42 + 0.03 * Math.min(4, L), mat(0x4aa0e0), 20);
    cone(g, x, z, 0.31, 0.42 + 0.03 * Math.min(4, L), 0.08, mat(0x3a7ab0), 20);
  }
};
B.rejet = (g, b, L) => {
  // gros tuyau qui sort du sable vers la mer
  const t = cyl(g, 0.5, 0.6, 0.11, 0, 0.9, mat(0x7a7a72), 14);
  t.rotation.x = Math.PI / 2; t.position.set(0.5, 0.06, 0.6);
  bloc(g, 0.3, 0.05, 0.7, 0.3, 0, 0.22, mat(0x8a8a82));
  plan(g, 0.3, 0.9, 0.7, 1.15, 0.01, mat(0x6a5a3a, { transparent: true, opacity: 0.7 }));
};
B.epuration = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xa8a49a));
  const eau = mat(0x5a8a6a, { roughness: 0.2 }), beton = mat(0xc4c0b6);
  for (const [x, z] of [[0.5, 0.5], [1.4, 0.5], [0.5, 1.4]]) {
    cyl(g, x, z, 0.36, 0, 0.12, beton, 24);
    cyl(g, x, z, 0.32, 0.11, 0.125, eau, 24);
    bloc(g, x - 0.34, z - 0.02, x + 0.34, z + 0.02, 0.125, 0.15, mat(0x8a9096));
  }
  corps(g, 1.15, 1.15, 1.85, 1.75, 0, h(20), 0xd8d4cc, 'res', 1);
  bloc(g, 1.13, 1.13, 1.87, 1.77, h(20), h(22), mat(0x5a9a6a));
};
// usine de traitement des eaux : compacte, deux grands decanteurs ronds, un
// bassin d'aeration qui bouillonne et le batiment des pompes
B.traitement = (g, b, L) => {
  plan(g, 0.04, 0.04, 1.96, 1.96, 0.012, mat(0xb4b2aa));
  const beton = mat(0xcac6bc), eau = mat(0x4f8a9a, { roughness: 0.15, metalness: 0.1 }), clair = mat(0x7ab0b8, { roughness: 0.2 });
  // batiment des pompes et de commande, au fond
  corps(g, 0.1, 0.1, 0.9, 0.9, 0, h(26 + L * 3), 0xe2e0d8, 'res', 2);
  bloc(g, 0.08, 0.08, 0.92, 0.92, h(26 + L * 3), h(28 + L * 3), mat(0x3a8a8a));
  cyl(g, 0.3, 0.3, 0.1, h(28 + L * 3), h(28 + L * 3) + 0.18, mat(0x4aa0b0), 14);
  // deux grands decanteurs ronds
  for (const [x, z] of [[1.5, 0.5], [0.5, 1.5]]) {
    cyl(g, x, z, 0.4, 0, 0.16, beton, 28);
    cyl(g, x, z, 0.36, 0.15, 0.165, eau, 28);
    cyl(g, x, z, 0.06, 0.165, 0.22, mat(0x8a9096), 10);
    bloc(g, x - 0.38, z - 0.018, x + 0.38, z + 0.018, 0.2, 0.23, mat(0xe0a030));       // pont racleur
  }
  // bassin d'aeration qui bouillonne, devant
  bloc(g, 1.05, 1.05, 1.9, 1.9, 0, 0.14, beton);
  plan(g, 1.09, 1.09, 1.86, 1.86, 0.142, clair);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) sphere(g, 1.25 + i * 0.25, 0.15, 1.25 + j * 0.25, 0.045, mat(0xeef4f4), true);
};
B.decharge = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x8a7a5a));
  // grillage
  for (let i = 0; i <= 8; i++) for (const [x, z] of [[0.08 + i * 0.23, 0.08], [0.08 + i * 0.23, 1.92], [0.08, 0.08 + i * 0.23], [1.92, 0.08 + i * 0.23]]) cyl(g, x, z, 0.01, 0, 0.18, mat(0x777777), 4);
  // monticule qui grossit avec le remplissage
  const p = Math.min(1, (b.rempli || 0) / (PV.DEF.decharge.stockage * PV.EQ.services.multNiveau(Math.max(1, b.niv))));
  const tas = sphere(g, 1.0, 0, 1.0, 0.75, mat(0x7a6a50, { flatShading: true }), true);
  tas.scale.y = 0.15 + 0.55 * p;
  const couleurs = [0x3a6a9a, 0xb8443a, 0xe8c040, 0x4a8a4a, 0xd8d4cc];
  for (let i = 0; i < 10; i++) bloc(g, 0.5 + (i * 37 % 100) / 100, 0.5 + (i * 61 % 100) / 100, 0.58 + (i * 37 % 100) / 100, 0.56 + (i * 61 % 100) / 100, 0.02, 0.08 + 0.3 * p * ((i % 3) / 3), mat(couleurs[i % 5]));
  bloc(g, 1.5, 1.55, 1.85, 1.85, 0, h(12), mat(0xd8c060));
};
B.incinerateur = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x9a9890));
  corps(g, 0.15, 0.6, 1.45, 1.8, 0, h(36), 0x8a7a6a, 'res', 2);
  bloc(g, 0.13, 0.58, 1.47, 1.82, h(36), h(38), mat(0x5a5a5a));
  cheminee(g, 1.65, 0.4, 0.11, h(95), true);
  bloc(g, 0.3, 0.2, 0.9, 0.55, 0, h(12), mat(0x6a7a8a));
};
B.mine = (g, b, L) => {
  const m = PV.gisement(b.x, b.y) || 'charbon';
  plan(g, 0.06, 0.06, 0.94, 0.94, 0.012, mat(0x8a7a62));
  // chevalement en treillis
  const acier = mat(0x5a6470, { metalness: 0.4, roughness: 0.6 });
  for (const [x, z] of [[0.2, 0.2], [0.5, 0.2], [0.2, 0.5], [0.5, 0.5]]) { const c = cyl(g, x, z, 0.018, 0, 0.75, acier, 5); c.rotation.z = (x < 0.3 ? 0.08 : -0.08); }
  bloc(g, 0.16, 0.16, 0.54, 0.54, 0.72, 0.76, acier);
  const roue = cyl(g, 0.35, 0.35, 0.12, 0.76, 0.78, mat(0x8a3a2a), 16); roue.rotation.x = Math.PI / 2; roue.position.y = 0.86;
  corps(g, 0.58, 0.2, 0.9, 0.55, 0, h(14), 0x8a6a4a, 'res', 1);
  // tas de minerai
  const tas = cone(g, 0.62, 0.78, 0.22, 0, 0.18, mat({ charbon: 0x2a2a2e, fer: 0x9a5a3a, or: 0xe8c040 }[m], { flatShading: true, metalness: m === 'or' ? 0.6 : 0 }), 7);
  tas.scale.z = 0.8;
  // wagonnet
  bloc(g, 0.2, 0.75, 0.38, 0.88, 0.04, 0.12, mat(0x6a6a6a));
};
// ---- plage
function parasol(g, x, z, h, c1, c2) {
  cyl(g, x, z, 0.012, 0, h, mat(0xe8e4dc), 6);
  // toile a quartiers de deux couleurs
  for (let i = 0; i < 8; i++) {
    const o = ombres(new T.Mesh(new T.ConeGeometry(0.22, 0.09, 2, 1, true, i * Math.PI / 4, Math.PI / 4), mat(i % 2 ? c1 : c2, { side: T.DoubleSide })));
    o.position.set(x, h + 0.02, z); g.add(o);
  }
}
function transat(g, x, z, c) {
  bloc(g, x - 0.06, z - 0.12, x + 0.06, z + 0.06, 0.03, 0.045, mat(c));
  const dos = bloc(g, x - 0.06, z - 0.02, x + 0.06, z + 0.0, 0.03, 0.14, mat(c));
  dos.rotation.x = -0.6; dos.position.z = z - 0.14;
  bloc(g, x - 0.055, z - 0.12, x + 0.055, z + 0.06, 0, 0.03, mat(0xd8d2c4));
}
B.parasols = (g, b, L) => {
  const coul = [[0xd8403a, 0xf4f1ea], [0x2e78c8, 0xf4f1ea], [0xe8b020, 0xf4f1ea], [0x3aa06a, 0xf4f1ea]];
  const pos = [[0.3, 0.3], [0.72, 0.62], [0.3, 0.78]].slice(0, Math.min(3, 1 + L));
  pos.forEach(([x, z], i) => {
    parasol(g, x, z, 0.3, ...coul[(i + vari(b, 4)) % 4]);
    plan(g, x - 0.06, z + 0.02, x + 0.14, z + 0.2, 0.004, mat([0xf06a8a, 0x5ab8e8, 0xf0d060][i % 3]));
    if (L >= 2) transat(g, x + 0.2, z - 0.05, 0xf4f1ea);
  });
};
B.glacier = (g, b, L) => {
  plan(g, 0.12, 0.12, 0.88, 0.88, 0.008, mat(0xe8d4b0));
  corps(g, 0.26, 0.24, 0.74, 0.66, 0, h(16), 0xf6c8d4, 'vitrine', 1);
  // store raye au-dessus du comptoir
  for (let i = 0; i < 6; i++) bloc(g, 0.24 + i * 0.087, 0.66, 0.24 + (i + 1) * 0.087, 0.8, h(15), h(16.5), mat(i % 2 ? 0xf4f1ea : 0xe0507a));
  bloc(g, 0.3, 0.66, 0.7, 0.72, 0, h(7), mat(0xf4f1ea));
  bloc(g, 0.24, 0.22, 0.76, 0.68, h(16), h(17.5), mat(0xe0507a));
  // cornet geant sur le toit
  const c = cone(g, 0.5, 0.45, 0.09, h(17.5), 0.24, mat(0xd8a860, { flatShading: true }), 10);
  c.rotation.x = Math.PI; c.position.y = h(17.5) + 0.12;
  sphere(g, 0.5, h(17.5) + 0.27, 0.45, 0.1, mat(0xf8e0e8));
  if (L >= 2) sphere(g, 0.5, h(17.5) + 0.37, 0.45, 0.08, mat(0x8a5a3a));
  if (L >= 3) for (const x of [0.2, 0.8]) { cyl(g, x, 0.86, 0.06, 0.1, 0.11, mat(0xf4f1ea), 10); cyl(g, x, 0.86, 0.01, 0, 0.1, mat(0x999999), 5); }
};
B.secours = (g, b, L) => {
  const bois = mat(0xe8e4dc);
  for (const [x, z] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) cyl(g, x, z, 0.025, 0, 0.42, bois, 6);
  bloc(g, 0.24, 0.24, 0.76, 0.76, 0.42, 0.46, mat(0xd8d0c0));
  bloc(g, 0.3, 0.3, 0.7, 0.66, 0.46, 0.7, mat(0xd83a32));
  bloc(g, 0.3, 0.661, 0.7, 0.67, 0.56, 0.64, VERRE());
  bloc(g, 0.28, 0.28, 0.72, 0.68, 0.7, 0.74, mat(0xf4f1ea));
  // echelle et drapeau
  for (let i = 0; i < 5; i++) bloc(g, 0.44, 0.78 + i * 0.03, 0.56, 0.8 + i * 0.03, 0.06 + i * 0.08, 0.075 + i * 0.08, bois);
  cyl(g, 0.68, 0.32, 0.008, 0.74, 1.05, mat(0x888888), 5);
  bloc(g, 0.68, 0.315, 0.82, 0.325, 0.94, 1.03, mat(L >= 3 ? 0x3aa06a : 0xe8c020));
  bloc(g, 0.1, 0.1, 0.16, 0.16, 0, 0.28, mat(0xf06a2a));
};
B.paillote = (g, b, L) => {
  plan(g, 0.08, 0.08, 0.92, 0.92, 0.02, mat(0xa87a4a));
  bloc(g, 0.08, 0.08, 0.92, 0.92, 0, 0.03, mat(0x8a6038));
  for (const [x, z] of [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]]) cyl(g, x, z, 0.022, 0.03, 0.46, mat(0x7a5230), 6);
  // comptoir en L et tabourets
  bloc(g, 0.28, 0.3, 0.72, 0.4, 0.03, 0.2, mat(0x6a4428));
  bloc(g, 0.26, 0.28, 0.74, 0.42, 0.2, 0.22, mat(0xd8b070));
  for (let i = 0; i < 3; i++) { cyl(g, 0.34 + i * 0.16, 0.52, 0.035, 0.12, 0.14, mat(0xd83a32), 10); cyl(g, 0.34 + i * 0.16, 0.52, 0.008, 0.03, 0.12, mat(0x777777), 5); }
  // toit de paille
  const toit = cone(g, 0.5, 0.5, 0.62, 0.44, 0.3, mat(0xd8b868, { flatShading: true }), 4);
  toit.rotation.y = Math.PI / 4;
  cone(g, 0.5, 0.5, 0.64, 0.42, 0.04, mat(0xb89848, { flatShading: true }), 4).rotation.y = Math.PI / 4;
  if (L >= 2) for (let i = 0; i < 5; i++) sphere(g, 0.2 + i * 0.15, 0.43, 0.84, 0.025, mat([0xf05a5a, 0xf0d040, 0x5ab8e8][i % 3]));
  if (L >= 3) parasol(g, 0.9, 0.9, 0.28, 0x2e78c8, 0xf4f1ea);
};
B.entrepot = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x9ea2a6));
  const H = h(24 + L * 3);
  corps(g, 0.15, 0.2, 1.85, 1.3, 0, H, 0xc2a066, 'res', 1);
  // toit en voute : demi-cylindre couche le long de x, aplati en hauteur
  const voute = ombres(new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 1.74, 20, 1, false, 0, Math.PI), mat(0x8e9aa4, { side: T.DoubleSide })));
  voute.rotation.z = Math.PI / 2;
  voute.scale.set(0.4, 1, 1);
  voute.position.set(1, H, 0.75); g.add(voute);
  for (let i = 0; i < Math.min(5, L + 1); i++) bloc(g, 0.3 + i * 0.3, 1.5, 0.5 + i * 0.3, 1.7, 0, h(8 + (i % 2) * 5), mat(0xa87a4a));
};
B.usine = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x9ea2a6));
  const H = h(26 + L * 3);
  corps(g, 0.15, 0.5, 1.85, 1.8, 0, H, 0x8f9fae, 'res', 1);
  for (let i = 0; i < 4; i++) {
    const x0 = 0.15 + i * 0.425;
    toit2(g, x0, 0.5, x0 + 0.425, 1.8, H, h(10), mat(0x7f8a95, { side: T.DoubleSide }), 'z');
  }
  const n = L >= 3 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const cx = 0.45 + i * 0.5, top = h(60 + L * 6);
    cyl(g, cx, 0.3, 0.1, 0, top, mat(0xb8604a), 16);
    cyl(g, cx, 0.3, 0.102, top - h(12), top - h(6), mat(0xf2f2f0), 16);
  }
};
B.ecole = (g, b, L) => {
  plan(g, 0.05, 0.62, 0.95, 0.95, 0.012, mat(0xc98f58));
  const H = h(20 + (L >= 3 ? 10 : 0));
  corps(g, 0.12, 0.12, 0.88, 0.6, 0, H, 0xe8c870, 'res', L >= 3 ? 2 : 1);
  toit2(g, 0.12, 0.12, 0.88, 0.6, H, h(10), toitMat(0x3f5f9a), 'x');
  cyl(g, 0.8, 0.85, 0.01, 0, 0.8, mat(0x888888), 6);
  bloc(g, 0.81, 0.845, 0.95, 0.855, 0.62, 0.78, mat(0x3a6ad0));
};
B.pompiers = (g, b, L) => {
  const H = h(24 + (L >= 4 ? 8 : 0));
  corps(g, 0.12, 0.12, 0.72, 0.88, 0, H, 0xb8433a, 'res', L >= 4 ? 2 : 1);
  for (let i = 0; i < 2; i++) bloc(g, 0.17 + i * 0.28, 0.875, 0.4 + i * 0.28, 0.885, 0, h(15), mat(0xe8e8e2));
  bloc(g, 0.1, 0.1, 0.74, 0.9, H, H + 0.07, mat(0xe0d8d0));
  bloc(g, 0.74, 0.14, 0.9, 0.34, 0, H + h(16 + L * 2), mat(0xa03a32));
  toit4(g, 0.74, 0.14, 0.9, 0.34, H + h(16 + L * 2), h(6), mat(0x5a5a5a));
};
B.police = (g, b, L) => {
  const H = h(24 + (L >= 3 ? 10 : 0));
  corps(g, 0.14, 0.14, 0.86, 0.86, 0, H, 0x4a6aa8, 'res', L >= 3 ? 2 : 1);
  bloc(g, 0.14, 0.855, 0.86, 0.865, H - h(8), H - h(3), mat(0xf2f2f2));
  bloc(g, 0.12, 0.12, 0.88, 0.88, H, H + 0.07, mat(0xd8dde6));
  bloc(g, 0.44, 0.44, 0.56, 0.56, H + 0.07, H + 0.2, mat(0x4060ff, { emissive: 0x2030a0 }));
};
B.hopital = (g, b, L) => {
  const H = h(34 + L * 8);
  corps(g, 0.15, 0.2, 1.2, 1.8, 0, H, 0xf2f2f4, 'res', Math.max(2, Math.floor((34 + L * 8) / 12)));
  bloc(g, 0.13, 0.18, 1.22, 1.82, H, H + 0.07, mat(0xd8dde4));
  bloc(g, 0.6, 0.85, 0.76, 1.3, H + 0.07, H + 0.1, mat(0xd03a3a));
  bloc(g, 0.45, 1.0, 0.91, 1.15, H + 0.07, H + 0.1, mat(0xd03a3a));
  corps(g, 1.25, 0.2, 1.85, 1.1, 0, h(20), 0xe8eef2, 'res', 1);
  cyl(g, 1.55, 0.65, 0.26, h(20), h(20) + 0.02, mat(0x5a6068), 24);
};
// ---------------------------------------------------------------- foret exploitee
// rangees d'arbres de tailles differentes (on plante, ca pousse, on coupe),
// une parcelle fraichement coupee, une petite cabane et des grumes empilees
B.foret = (g, b, L) => {
  plan(g, 0.04, 0.04, 2.96, 2.96, 0.012, mat(0x5e7a3a));
  const tronc = mat(0x5a4030), aiguilles = [mat(0x2f5a34, { flatShading: true }), mat(0x3a6a3c, { flatShading: true }), mat(0x467a44, { flatShading: true })];
  for (let r = 0; r < 6; r++) {
    const age = (r + (b ? b.x + b.y : 0)) % 4;                        // chaque rangee a son age
    for (let i = 0; i < 6; i++) {
      const x = 0.32 + i * 0.44, z = 0.3 + r * 0.38;
      if (x > 2.0 && z > 1.95) continue;                             // coin de la cabane
      if (age === 0) { cyl(g, x, z, 0.035, 0, 0.04, mat(0x8a6a48), 6); continue; }   // souche : rangee coupee
      const s = 0.45 + age * 0.22;
      cyl(g, x, z, 0.025 * s + 0.01, 0, 0.18 * s, tronc, 5);
      cone(g, x, z, 0.16 * s, 0.12 * s, 0.5 * s, aiguilles[(i + r) % 3], 7);
    }
  }
  // cabane forestiere et grumes
  corps(g, 2.15, 2.15, 2.75, 2.65, 0, h(14), 0x8a6a48, 'res', 1);
  toit2(g, 2.12, 2.12, 2.78, 2.68, h(14), h(8), toitMat(0x4a3a2e), 'x');
  for (let k = 0; k < 3; k++) for (let j = 0; j < 3 - k; j++) {
    const o = cyl(g, 0, 0, 0.04, 0, 0.42, mat(0xa07a50), 8);
    o.rotation.z = Math.PI / 2; o.position.set(2.45, 0.045 + k * 0.075, 2.78 + 0 * j + (j - 1) * 0.085 + k * 0.04);
  }
};

// ---------------------------------------------------------------- services ajoutes
B.clinique = (g, b, L) => {
  plan(g, 0.06, 0.66, 0.94, 0.96, 0.012, mat(0xd8d2c4));
  const H = h(22 + L * 4);
  corps(g, 0.14, 0.14, 0.86, 0.66, 0, H, 0xf2f2f4, 'res', 2);
  bloc(g, 0.12, 0.12, 0.88, 0.68, H, H + 0.05, mat(0xd8dde4));
  bloc(g, 0.44, 0.66, 0.56, 0.7, H - h(12), H - h(4), mat(0xd03a3a));
  bloc(g, 0.4, 0.66, 0.6, 0.7, H - h(9.5), H - h(6.5), mat(0xd03a3a));
  bloc(g, 0.3, 0.66, 0.7, 0.8, h(10), h(12), mat(0xe8eef2));
};
B.lycee = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xd8ccb0));
  const H = h(26 + L * 3);
  corps(g, 0.15, 0.15, 1.85, 0.75, 0, H, 0xe8d8b8, 'res', 2);
  toit2(g, 0.12, 0.12, 1.88, 0.78, H, h(12), toitMat(0x9a4a3a), 'x');
  corps(g, 0.15, 0.75, 0.75, 1.5, 0, H, 0xe8d8b8, 'res', 2);
  bloc(g, 0.12, 0.75, 0.78, 1.53, H, H + 0.04, mat(0x7a6a5a));
  plan(g, 0.95, 1.0, 1.85, 1.85, 0.016, mat(0x5f9a4a));                 // terrain de sport
  for (const z of [1.05, 1.8]) bloc(g, 1.35, z - 0.01, 1.45, z + 0.01, 0, 0.12, mat(0xf2f2f2));
  cyl(g, 1.0, 0.15, 0.012, 0, 0.5, mat(0xd8dde4), 5);
  bloc(g, 1.0, 0.14, 1.12, 0.16, 0.38, 0.48, mat(0x3a6ad0));
};
B.universite = (g, b, L) => {
  plan(g, 0.04, 0.04, 1.96, 1.96, 0.012, mat(0x7fa65a));
  plan(g, 0.9, 0.04, 1.1, 1.96, 0.016, mat(0xd8ccb0));
  plan(g, 0.04, 0.9, 1.96, 1.1, 0.016, mat(0xd8ccb0));
  const pierre = 0xe2dccd, H = h(34 + L * 4);
  // grand amphitheatre a colonnes et coupole
  corps(g, 0.15, 0.15, 0.85, 0.85, 0, H, pierre, 'res', 2);
  bloc(g, 0.12, 0.12, 0.88, 0.88, H, H + 0.05, mat(0xb8a068));
  sphere(g, 0.5, H + 0.05, 0.5, 0.22, mat(0x5a8a9a, { metalness: 0.3, roughness: 0.4 }), true);
  for (let i = 0; i < 5; i++) cyl(g, 0.2 + i * 0.15, 0.9, 0.03, 0, H - 0.05, mat(0xf4efe4), 10);
  // bibliotheque et laboratoires
  corps(g, 1.15, 0.15, 1.85, 0.8, 0, h(28), 0xd8c8a8, 'res', 2);
  toit2(g, 1.12, 0.12, 1.88, 0.83, h(28), h(10), toitMat(0x6a4a3a), 'x');
  corps(g, 0.15, 1.2, 0.8, 1.85, 0, h(24), 0xe8e4dc, 'res', 2);
  bloc(g, 0.12, 1.17, 0.83, 1.88, h(24), h(26), mat(0x5a6a7a));
  for (const [x, z] of [[1.35, 1.35], [1.7, 1.45], [1.45, 1.75]]) arbreMini(g, x, z, 1.1);
};
B.deneigement = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xa8aaa6));
  corps(g, 0.15, 0.15, 1.3, 1.0, 0, h(22), 0xd8a030, 'res', 1);
  toit2(g, 0.12, 0.12, 1.33, 1.03, h(22), h(8), toitMat(0x5a5a5a), 'z');
  // tas de sel et chasse-neige oranges
  cone(g, 1.6, 0.5, 0.28, 0, 0.3, mat(0xeeeee8, { flatShading: true }), 9);
  for (const [x, z] of [[0.4, 1.45], [0.85, 1.45]]) {
    bloc(g, x - 0.14, z - 0.08, x + 0.14, z + 0.08, 0.03, 0.14, mat(0xe87a20));
    bloc(g, x + 0.14, z - 0.1, x + 0.18, z + 0.1, 0.02, 0.1, mat(0x8a8e94));
    bloc(g, x - 0.12, z - 0.07, x + 0.02, z + 0.07, 0.14, 0.22, mat(0xe87a20));
  }
};
B.tram = (g, b, L) => {
  plan(g, 0.04, 0.3, 0.96, 0.7, 0.014, mat(0xc4c0b6));
  for (const z of [0.42, 0.58]) bloc(g, 0.02, z - 0.008, 0.98, z + 0.008, 0.014, 0.024, mat(0x8a8e94));
  // quai et abri vitre
  bloc(g, 0.1, 0.72, 0.9, 0.86, 0, 0.05, mat(0xd8d2c4));
  for (const x of [0.18, 0.82]) cyl(g, x, 0.8, 0.012, 0.05, 0.3, mat(0x5a6068), 6);
  bloc(g, 0.14, 0.74, 0.86, 0.84, 0.3, 0.33, mat(0x3aa0d8));
  // une rame de tram
  bloc(g, 0.15, 0.36, 0.85, 0.64, 0.03, 0.22, mat(0xf2f2f0, { roughness: 0.4 }));
  bloc(g, 0.16, 0.355, 0.84, 0.645, 0.12, 0.19, VERRE());
  bloc(g, 0.15, 0.36, 0.85, 0.64, 0.03, 0.07, mat(0x3aa0d8));
};
B.depot_taxi = (g, b, L) => {
  plan(g, 0.05, 0.05, 0.95, 0.95, 0.012, mat(0x6e7378));
  corps(g, 0.1, 0.1, 0.5, 0.9, 0, h(16), 0xe8e4dc, 'res', 1);
  bloc(g, 0.08, 0.08, 0.52, 0.92, h(16), h(18), mat(0xf2c230));
  for (const z of [0.2, 0.5, 0.8]) {
    bloc(g, 0.62, z - 0.07, 0.9, z + 0.07, 0.02, 0.09, mat(0xf2c230));
    bloc(g, 0.68, z - 0.06, 0.82, z + 0.06, 0.09, 0.14, VERRE());
  }
};
B.aeroport = (g, b, L) => {
  plan(g, 0.03, 0.03, 1.97, 1.97, 0.012, mat(0x8aa66a));
  // piste et marquages
  plan(g, 0.1, 1.35, 1.9, 1.7, 0.016, mat(0x4a4e54));
  for (let i = 0; i < 8; i++) plan(g, 0.2 + i * 0.22, 1.51, 0.32 + i * 0.22, 1.54, 0.018, mat(0xf2f2f0));
  // aerogare vitree et tour de controle
  corps(g, 0.15, 0.15, 1.3, 0.75, 0, h(30), 0xd8dde4, 'bureau', 2);
  bloc(g, 0.12, 0.12, 1.33, 0.78, h(30), h(33), mat(0x8a9aa8));
  cyl(g, 1.6, 0.4, 0.07, 0, h(70), mat(0xe8e4dc), 12);
  cyl(g, 1.6, 0.4, 0.13, h(70), h(80), VERRE(), 12);
  cyl(g, 1.6, 0.4, 0.14, h(80), h(83), mat(0x5a6068), 12);
  plan(g, 0.2, 0.85, 1.3, 1.25, 0.016, mat(0x6a6e74));                  // tarmac
  // un avion au parking
  const av = new T.Group(), blanc = mat(0xf4f4f2);
  const fus = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.6, 10), blanc); fus.rotation.z = Math.PI / 2; fus.position.y = 0.1; av.add(fus);
  const aile = new T.Mesh(new T.BoxGeometry(0.16, 0.012, 0.62), blanc); aile.position.set(0.02, 0.09, 0); av.add(aile);
  const der = new T.Mesh(new T.BoxGeometry(0.1, 0.14, 0.012), mat(0x3a7ad0)); der.position.set(-0.27, 0.18, 0); av.add(der);
  av.position.set(0.75, 0, 1.05); g.add(av);
};

// ---------------------------------------------------------------- exclusifs des evenements
// citrouille geante d'Halloween : cotes orange, tige, visage qui luit
B.citrouille = (g, b, L) => {
  plan(g, 0.06, 0.06, 0.94, 0.94, 0.012, mat(0x6f8a48));
  const orange = mat(0xe07a22, { roughness: 0.55 }), lueur = mat(0xffc040, { emissive: 0xff9a20, emissiveIntensity: 0.9 });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, s = sphere(g, 0.5 + Math.cos(a) * 0.1, 0.27, 0.5 + Math.sin(a) * 0.1, 0.24, orange);
    s.scale.set(0.75, 1, 0.75);
  }
  sphere(g, 0.5, 0.27, 0.5, 0.27, orange).scale.set(1, 0.92, 1);
  cyl(g, 0.5, 0.5, 0.035, 0.5, 0.62, mat(0x5a7a2a), 6).rotation.z = 0.25;
  // visage, tourne vers la camera (coin +x +z)
  const visage = new T.Group();
  visage.position.set(0.5, 0.27, 0.5); visage.rotation.y = Math.PI / 4;
  const morceau = (x, y, w, hh) => { const m = new T.Mesh(new T.BoxGeometry(w, hh, 0.02), lueur); m.position.set(x, y, 0.27); visage.add(m); };
  morceau(-0.09, 0.07, 0.07, 0.06); morceau(0.09, 0.07, 0.07, 0.06); morceau(0, -0.07, 0.2, 0.05); morceau(0, 0.0, 0.04, 0.04);
  g.add(visage);
  for (const [x, z] of [[0.15, 0.82], [0.85, 0.2]]) sphere(g, x, 0.07, z, 0.08, orange);
};
// grand sapin de Noel : etages de cones, boules et etoile
B.sapin = (g, b, L) => {
  plan(g, 0.06, 0.06, 0.94, 0.94, 0.012, mat(0xeef2f4));
  cyl(g, 0.5, 0.5, 0.05, 0, 0.14, mat(0x6a4a30), 8);
  const vert = mat(0x2f6a3a, { flatShading: true });
  for (let i = 0; i < 4; i++) cone(g, 0.5, 0.5, 0.36 - i * 0.07, 0.12 + i * 0.2, 0.34, vert, 9);
  const couls = [0xd03a3a, 0xe3c46a, 0x3a7ad0, 0xe8ecef];
  for (let i = 0; i < 14; i++) {
    const t = i / 14, a = i * 2.4, r = 0.3 - t * 0.22, y = 0.22 + t * 0.72;
    sphere(g, 0.5 + Math.cos(a) * r, y, 0.5 + Math.sin(a) * r, 0.03, mat(couls[i % 4], { metalness: 0.4, roughness: 0.3, emissive: couls[i % 4], emissiveIntensity: 0.15 }));
  }
  const etoile = sphere(g, 0.5, 1.02, 0.5, 0.06, mat(0xffd84a, { emissive: 0xffb820, emissiveIntensity: 0.8 }));
  etoile.scale.set(1, 1.3, 0.4);
  for (const [x, z, c] of [[0.24, 0.72, 0xd03a3a], [0.74, 0.28, 0x3a7ad0], [0.7, 0.76, 0xe3c46a]]) { bloc(g, x - 0.06, z - 0.06, x + 0.06, z + 0.06, 0, 0.1, mat(c)); bloc(g, x - 0.065, z - 0.012, x + 0.065, z + 0.012, 0, 0.105, mat(0xf2f2f0)); }
};
// arche fleurie du printemps
B.arche_fleurs = (g, b, L) => {
  plan(g, 0.06, 0.06, 0.94, 0.94, 0.012, mat(0x7fa65a));
  plan(g, 0.42, 0.06, 0.58, 0.94, 0.016, mat(0xd8ccb0));
  const bois = mat(0xf2efe6);
  for (const x of [0.22, 0.78]) cyl(g, x, 0.5, 0.035, 0, 0.62, bois, 8);
  const arc = new T.Mesh(new T.TorusGeometry(0.28, 0.035, 8, 20, Math.PI), bois);
  arc.position.set(0.5, 0.62, 0.5); g.add(arc);
  const fleurs = [0xe86a9a, 0xf4f0e6, 0xf0c040, 0xb07ad8];
  for (let i = 0; i <= 16; i++) {
    const a = i / 16 * Math.PI;
    sphere(g, 0.5 + Math.cos(a) * 0.28, 0.62 + Math.sin(a) * 0.28, 0.5, 0.05, mat(fleurs[i % 4], { flatShading: true }));
  }
  for (let i = 0; i < 10; i++) sphere(g, 0.12 + (i % 5) * 0.06 + (i > 4 ? 0.6 : 0), 0.04, 0.2 + (i * 37 % 60) / 100, 0.045, mat(fleurs[i % 4], { flatShading: true }));
};
// chateau de sable de l'ete, sur la plage
B.chateau_sable = (g, b, L) => {
  const sable = mat(0xe2c890, { roughness: 0.9 }), fonce = mat(0xcfb27a, { roughness: 0.9 });
  bloc(g, 0.16, 0.16, 0.84, 0.84, 0, 0.12, fonce);
  bloc(g, 0.26, 0.26, 0.74, 0.74, 0.12, 0.3, sable);
  for (const [x, z] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) { cyl(g, x, z, 0.08, 0, 0.34, sable, 10); cone(g, x, z, 0.09, 0.34, 0.1, fonce, 10); }
  cyl(g, 0.5, 0.5, 0.11, 0.3, 0.52, sable, 12); cone(g, 0.5, 0.5, 0.12, 0.52, 0.14, fonce, 12);
  cyl(g, 0.5, 0.5, 0.008, 0.66, 0.82, mat(0x8a6a4a), 4);
  bloc(g, 0.505, 0.495, 0.6, 0.505, 0.75, 0.81, mat(0xd03a3a));
  bloc(g, 0.86, 0.06, 0.96, 0.16, 0, 0.12, mat(0x3a8ad0)); // seau
};
// cimetiere : pelouse ceinte d'un muret, allees, rangees de tombes (de plus en
// plus nombreuses a mesure qu'il se remplit), cypres et petite chapelle
B.cimetiere = (g, b, L) => {
  plan(g, 0.04, 0.04, 1.96, 1.96, 0.012, mat(0x7c9e5c));
  const muret = mat(0xcfc6b4);
  bloc(g, 0.04, 0.04, 1.96, 0.08, 0, 0.07, muret); bloc(g, 0.04, 1.92, 1.96, 1.96, 0, 0.07, muret);
  bloc(g, 0.04, 0.04, 0.08, 1.96, 0, 0.07, muret); bloc(g, 1.92, 0.04, 1.96, 0.85, 0, 0.07, muret); bloc(g, 1.92, 1.15, 1.96, 1.96, 0, 0.07, muret);
  plan(g, 0.95, 0.1, 1.05, 1.9, 0.016, mat(0xd8ccb0));          // allee centrale
  plan(g, 1.05, 0.95, 1.92, 1.05, 0.016, mat(0xd8ccb0));        // allee vers le portail
  const pleins = b.niv >= 1 ? Math.min(1, (b.tombes || 0) / Math.max(1, PV.placesCimetiere(b))) : 0;
  const n = 10 + Math.round(30 * pleins), pierre = mat(0x9a9890), clair = mat(0xbab6ae);
  let i = 0;
  for (const [x0, z0] of [[0.18, 0.2], [1.18, 0.2], [0.18, 1.18]]) for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
    if (i++ >= n) break;
    const x = x0 + c * 0.14, z = z0 + r * 0.17;
    bloc(g, x, z, x + 0.07, z + 0.025, 0, 0.09, (r + c) % 3 ? pierre : clair);
    plan(g, x - 0.005, z + 0.03, x + 0.075, z + 0.11, 0.018, mat(0x6a8a50));
  }
  // cypres
  const cypres = mat(0x2f5a34, { flatShading: true });
  for (const [x, z] of [[0.12, 0.12], [0.12, 1.88], [1.88, 1.88], [0.9, 0.15], [0.9, 1.85]]) {
    cyl(g, x, z, 0.015, 0, 0.06, mat(0x5a4030), 5);
    cone(g, x, z, 0.06, 0.05, 0.38, cypres, 7);
  }
  // chapelle
  corps(g, 1.3, 1.3, 1.8, 1.8, 0, h(18), 0xe6dfd0, 'res', 1);
  toit2(g, 1.28, 1.28, 1.82, 1.82, h(18), h(12), toitMat(0x6a5a52), 'x');
  bloc(g, 1.53, 1.53, 1.57, 1.57, h(30), h(40), mat(0xd8d0be));
  bloc(g, 1.49, 1.53, 1.61, 1.57, h(35), h(37), mat(0xd8d0be));
};
// crematorium : batiment sobre, cheminee fine, jardin du souvenir
B.crematorium = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x86a466));
  plan(g, 0.1, 1.3, 1.9, 1.9, 0.016, mat(0xd8d2c4));
  corps(g, 0.2, 0.25, 1.45, 1.2, 0, h(24 + L * 3), 0xd4cfc6, 'res', 1);
  bloc(g, 0.18, 0.23, 1.47, 1.22, h(24 + L * 3), h(26 + L * 3), mat(0x7a7570));
  bloc(g, 0.45, 1.2, 1.2, 1.4, 0, h(16), mat(0xbab4aa));                     // auvent d'entree
  cheminee(g, 1.65, 0.45, 0.07, h(70));
  for (const [x, z] of [[0.3, 1.6], [0.8, 1.75], [1.5, 1.6]]) arbreMini(g, x, z, 0.7);
  cyl(g, 1.1, 1.62, 0.12, 0.016, 0.03, mat(0x5a8ab0, { roughness: 0.2 }), 16);   // bassin
};
B.banque = (g, b, L) => {
  plan(g, 0.06, 0.78, 0.94, 0.96, 0.012, mat(0xd8d2c4));
  const H = h(24 + L * 4), pierre = 0xe2dccd;
  corps(g, 0.14, 0.14, 0.86, 0.72, 0, H, pierre, 'res', L >= 3 ? 2 : 1);
  bloc(g, 0.1, 0.72, 0.9, 0.84, 0, 0.06, mat(0xcfc8b8));
  for (let i = 0; i < 5; i++) cyl(g, 0.22 + i * 0.14, 0.78, 0.035, 0.06, H - 0.1, mat(0xf4efe4), 12);
  bloc(g, 0.1, 0.1, 0.9, 0.84, H - 0.1, H, mat(0xb8a068));
  toit2(g, 0.1, 0.1, 0.9, 0.84, H, h(9), mat(0xd8d0be, { side: T.DoubleSide }), 'x');
  cyl(g, 0.5, 0.86, 0.07, H - 0.25, H - 0.24, mat(0xd4a93a, { metalness: 0.6, roughness: 0.3 }), 20).rotation.x = Math.PI / 2;
};
B.parc = (g, b, L) => {
  plan(g, 0.02, 0.02, 0.98, 0.98, 0.012, mat(0x7fa65a));
  plan(g, 0.43, 0.02, 0.57, 0.98, 0.016, mat(0xd8c8a0));
  plan(g, 0.02, 0.43, 0.98, 0.57, 0.017, mat(0xd8c8a0));
  if (L >= 2) { cyl(g, 0.5, 0.5, 0.16, 0, 0.08, mat(0xd8d0c0), 24); cyl(g, 0.5, 0.5, 0.13, 0.08, 0.085, mat(0x4f9fc9, { roughness: 0.1 }), 24); }
  const pos = [[0.2, 0.2], [0.8, 0.22], [0.22, 0.8], [0.78, 0.8]];
  for (let i = 0; i < Math.min(4, 1 + L); i++) arbreMini(g, pos[i][0], pos[i][1], 1);
};
B.cinema = (g, b, L) => {
  const H = h(30 + L * 3);
  corps(g, 0.14, 0.14, 0.86, 0.86, 0, H, 0x5a3d6e, 'res', 1);
  bloc(g, 0.2, 0.855, 0.8, 0.9, h(14), h(24), mat(0xf6e6a0, { emissive: 0x6a5a20 }));
  bloc(g, 0.855, 0.3, 0.87, 0.7, h(6), H - h(6), mat(0xe05a7a));
  bloc(g, 0.12, 0.12, 0.88, 0.88, H, H + 0.07, mat(0x7a5a8e));
  technique(g, 0.15, 0.15, 0.85, 0.85, H + 0.07, 1);
};
B.stade = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xbfc3c8));
  const H = h(14 + L * 3);
  const anneau = ombres(new T.Mesh(new T.CylinderGeometry(0.88, 0.95, H, 40, 1, true), mat(0xa8aeb8, { side: T.DoubleSide })));
  anneau.position.set(1, H / 2, 1); anneau.scale.set(1, 1, 0.8); g.add(anneau);
  const gradins = ombres(new T.Mesh(new T.RingGeometry(0.62, 0.88, 40), mat(0xc0453e, { side: T.DoubleSide })));
  gradins.rotation.x = -Math.PI / 2; gradins.position.set(1, H - 0.02, 1); gradins.scale.set(1, 0.8, 1); g.add(gradins);
  const pelouse = new T.Mesh(new T.CircleGeometry(0.62, 40), mat(0x4f9a4a));
  pelouse.rotation.x = -Math.PI / 2; pelouse.position.set(1, 0.05, 1); pelouse.scale.set(1, 0.8, 1); pelouse.receiveShadow = true; g.add(pelouse);
};
B.foire = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xd8c8a0));
  const tentes = [[0.45, 1.5, 0xc84a4a], [1.5, 1.45, 0x3a78c0], [0.5, 0.5, 0xe0a030]];
  for (let i = 0; i < Math.min(3, L); i++) {
    const [x, z, c] = tentes[i];
    cyl(g, x, z, 0.25, 0, 0.22, mat(0xf6f0e6), 16); cone(g, x, z, 0.29, 0.22, 0.35, mat(c), 16);
  }
  const R = 0.55 + L * 0.05;
  // grande roue : la jante, les rayons et les nacelles tournent ensemble
  const axe = new T.Group();
  axe.position.set(1.35, R + 0.2, 0.7); axe.rotation.y = Math.PI / 4; g.add(axe);
  const tourne = new T.Group(); tourne.userData.tourneZ = 0.35; axe.add(tourne);
  tourne.add(new T.Mesh(new T.TorusGeometry(R, 0.025, 8, 40), mat(0xd0d4da, { metalness: 0.5, roughness: 0.4 })));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const rayon = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, R, 4), mat(0xb8bcc2));
    rayon.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0); rayon.rotation.z = a - Math.PI / 2; tourne.add(rayon);
    const nac = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1), mat([0xc84a4a, 0xe0a030, 0x3a78c0, 0x5a9a5a][i % 4]));
    nac.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); tourne.add(nac);
  }
  // manege : plateau, toit raye et chevaux sur leurs barres
  const manege = new T.Group(); manege.position.set(0.95, 0, 1.0); manege.userData.tourneY = 0.8; g.add(manege);
  cyl(manege, 0, 0, 0.26, 0, 0.05, mat(0xe8dcc0), 20);
  cyl(manege, 0, 0, 0.02, 0.05, 0.36, mat(0xd0b060), 6);
  for (let i = 0; i < 8; i++) {
    const c = new T.Mesh(new T.ConeGeometry(0.3, 0.14, 3, 1, false, i * Math.PI / 4, Math.PI / 4), mat(i % 2 ? 0xc84a4a : 0xf4f1ea));
    c.position.y = 0.43; manege.add(c);
  }
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, x = Math.cos(a) * 0.19, z = Math.sin(a) * 0.19;
    cyl(manege, x, z, 0.006, 0.05, 0.36, mat(0xd0b060), 4);
    bloc(manege, x - 0.04, z - 0.015, x + 0.04, z + 0.015, 0.12 + (i % 2) * 0.05, 0.17 + (i % 2) * 0.05, mat([0xf4f1ea, 0x8a5a3a, 0x3a3a3a][i % 3]));
  }
  const pied = mat(0x8a8f98);
  for (const d of [-0.25, 0.25]) { const p = cyl(g, 1.35 + d, 0.7 + d, 0.02, 0, R + 0.2, pied, 6); p.rotation.x = d > 0 ? -0.25 : 0.25; }
};
B.statue = (g, b, L) => {
  plan(g, 0.05, 0.05, 0.95, 0.95, 0.012, mat(0xd8d2c4));
  bloc(g, 0.28, 0.28, 0.72, 0.72, 0, h(16), mat(0xd8cdb6));
  bloc(g, 0.34, 0.34, 0.66, 0.66, h(16), h(24), mat(0xc9bda4));
  const vert = mat(0x6fa898, { roughness: 0.5, metalness: 0.3 });
  cyl(g, 0.5, 0.5, 0.1, h(24), h(52 + L * 3), vert, 12);
  sphere(g, 0.5, h(58 + L * 3), 0.5, 0.08, vert);
  const bras = cyl(g, 0.58, 0.5, 0.025, h(50), h(70), vert, 8); bras.rotation.z = -0.3;
  sphere(g, 0.62, h(74), 0.5, 0.04, mat(0xffd24a, { emissive: 0xa07010 }));
};
B.panorama = (g, b, L) => {
  const H = h(110 + L * 12);
  cyl(g, 0.5, 0.5, 0.2, 0, h(10), mat(0xd8dde4), 20);
  cyl(g, 0.5, 0.5, 0.07, h(10), H, mat(0xeef0f4), 16);
  sphere(g, 0.5, H - h(8), 0.5, 0.28, mat(0xd07088, { roughness: 0.3, metalness: 0.2 }));
  cyl(g, 0.5, 0.5, 0.015, H, H + h(26), mat(0x999999), 6);
};
B.observatoire = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xd8d2c4));
  const H = h(22 + L * 2);
  corps(g, 0.3, 0.3, 1.7, 1.7, 0, H, 0xe6e0d6, 'res', 1);
  cyl(g, 1, 1, 0.55, H, H + h(8), mat(0xd0cac0), 32);
  sphere(g, 1, H + h(8), 1, 0.52, mat(0xf2f4f8, { roughness: 0.3, metalness: 0.2 }), true);
  bloc(g, 0.96, 0.5, 1.04, 1.0, H + h(8), H + h(8) + 0.5, mat(0x3a4050));
};
B.chateau = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0x7fa65a));
  const pierre = mat(0xd8d0c0), H = h(26 + L * 3);
  bloc(g, 0.2, 1.72, 1.8, 1.8, 0, h(16), pierre); bloc(g, 1.72, 0.2, 1.8, 1.8, 0, h(16), pierre);
  bloc(g, 0.2, 0.2, 1.8, 0.28, 0, h(16), pierre); bloc(g, 0.2, 0.2, 0.28, 1.8, 0, h(16), pierre);
  for (let i = 0; i < 7; i++) {
    const u = 0.25 + i * 0.22;
    bloc(g, u, 1.72, u + 0.1, 1.8, h(16), h(21), pierre);
    bloc(g, 1.72, u, 1.8, u + 0.1, h(16), h(21), pierre);
  }
  corps(g, 0.6, 0.6, 1.4, 1.4, 0, H + h(14), 0xe6dfd2, 'res', 2);
  toit4(g, 0.6, 0.6, 1.4, 1.4, H + h(14), h(22), toitMat(0x3f5f9a));
  for (const [x, z] of [[0.25, 0.25], [1.75, 0.25], [0.25, 1.75], [1.75, 1.75]]) {
    cyl(g, x, z, 0.16, 0, H, pierre, 16);
    cone(g, x, z, 0.19, H, h(20), toitMat(0x3f5f9a), 16);
  }
};
B.mairie = (g, b, L) => {
  plan(g, 0.05, 0.05, 1.95, 1.95, 0.012, mat(0xd8cdb6));
  const H = h(30);
  corps(g, 0.25, 0.25, 1.75, 1.45, 0, H, 0xece2cc, 'res', 2);
  for (let i = 0; i < 6; i++) cyl(g, 0.38 + i * 0.25, 1.52, 0.04, 0, H - 0.05, mat(0xfbf6ec), 12);
  bloc(g, 0.2, 0.2, 1.8, 1.6, H, H + 0.1, mat(0xd8cdb6));
  toit2(g, 0.2, 1.05, 1.8, 1.6, H + 0.1, h(10), mat(0xd8cdb6, { side: T.DoubleSide }), 'x');
  corps(g, 0.75, 0.55, 1.25, 1.05, H + 0.1, H + h(16), 0xece2cc, 'res', 1);
  sphere(g, 1, H + h(16), 0.8, 0.28, mat(0x5a8ac0, { roughness: 0.4, metalness: 0.3 }), true);
  cyl(g, 1, 0.8, 0.012, H + h(16) + 0.28, H + h(16) + 0.7, mat(0x777777), 6);
  bloc(g, 1.01, 0.795, 1.21, 0.805, H + h(16) + 0.55, H + h(16) + 0.7, mat(0x3a6ad0));
};
// parcelle sous chaque batiment, comme dans C:S : pelouse pour l'habitat,
// dalle claire pour commerces et services, sol industriel pour l'industrie
function parcelle(g, id, n) {
  const cat = PV.DEF[id].cat;
  if (cat === 'loisirs' || cat === 'plage' || id === 'parc') return;
  const coul = cat === 'habitat' ? 0x648a42 : cat === 'industrie' ? 0x8e8b84 : 0xbab5aa;
  const p = plan(g, 0.03, 0.03, n - 0.03, n - 0.03, 0.007, mat(coul, { roughness: 1 }));
  p.renderOrder = -1;
  if (cat === 'habitat') {
    // petite allee jusqu'a la rue, cote visible
    plan(g, n / 2 - 0.06, n - 0.2, n / 2 + 0.06, n - 0.03, 0.009, mat(0xc8c0b0));
  }
}
// chantier : fondations, echafaudage, et le batiment qui monte avec l'avancement
function chantier(g, n) {
  plan(g, 0.05, 0.05, n - 0.05, n - 0.05, 0.012, mat(0xb8a88a));
  bloc(g, 0.12, 0.12, n - 0.12, n - 0.12, 0, 0.08, mat(0xa8a8a8));
  const corps = bloc(g, 0.2, 0.2, n - 0.2, n - 0.2, 0, 1, mat(0xd8c8a8));
  corps.userData.monte = true;
  const tube = mat(0xd08a30, { metalness: 0.4, roughness: 0.5 });
  for (const [x, z] of [[0.15, n - 0.15], [n - 0.15, n - 0.15], [n - 0.15, 0.15], [0.15, 0.15]]) cyl(g, x, z, 0.012, 0, n > 1 ? 1.3 : 0.8, tube, 6);
  if (n > 1) {
    cyl(g, 0.3, 0.3, 0.03, 0, 2.2, mat(0xf0b020), 8);
    bloc(g, -0.1, 0.27, 1.6, 0.33, 2.15, 2.22, mat(0xf0b020));
  }
}

// ---------------------------------------------------------------- vehicules
const hasardPilote = () => [0x3a78c0, 0xc84a4a, 0x4f9a4a, 0x3a414c, 0xe0a030][Math.floor(Math.random() * 5)];
const DIMS = { berline: [0.2, 0.082, 0.1, 0.16], citadine: [0.15, 0.078, 0.1, 0.17], taxi: [0.2, 0.082, 0.1, 0.16],
  camionnette: [0.21, 0.086, 0.1, 0.26], bus: [0.32, 0.095, 0.3, 0.3], suv: [0.21, 0.09, 0.13, 0.21],
  camion: [0.3, 0.1, 0.12, 0.34], scooter: [0.08, 0.025, 0.06, 0.16], corbillard: [0.23, 0.084, 0.1, 0.17],
  pompier: [0.27, 0.096, 0.12, 0.23] };
const modelesVehicule = new Map();
function vehicule(modele, couleur) {
  const cle = modele + '|' + couleur;
  let m = modelesVehicule.get(cle);
  if (!m) {
    const g = fabriquerVehicule(modele, couleur), caisse = g.userData.caisse;
    g.userData = {};                                 // (pas de reference d'objet : clone() copie userData en JSON)
    fusionner(caisse); caisse.userData.garder = true; fusionner(g); caisse.userData = {};
    g.traverse(o => { if (o.geometry) o.geometry.userData.partage = true; });
    m = { g, i: g.children.indexOf(caisse) };
    modelesVehicule.set(cle, m);
  }
  const o = m.g.clone();
  o.userData = { caisse: o.children[m.i] };
  return o;
}
function fabriquerVehicule(modele, couleur) {
  const g = new T.Group();
  const [L, W, hb, ht] = DIMS[modele] || DIMS.berline;
  const c = mat(couleur, { roughness: 0.35, metalness: 0.4 });
  if (modele === 'bus') {
    bloc(g, -L, -W, L, W, 0.04, ht + 0.04, c);
    bloc(g, -L + 0.02, -W - 0.002, L - 0.04, W + 0.002, 0.14, 0.26, VERRE());
  } else if (modele === 'camion') {
    // cabine a l'avant, grande caisse a l'arriere, chassis sombre
    bloc(g, -L, -W, L, W, 0.04, 0.08, mat(0x2a2d32));
    bloc(g, -L, -W, L * 0.42, W, 0.08, ht, mat(0xe8e6e0, { roughness: 0.6 }));
    bloc(g, L * 0.48, -W + 0.004, L, W - 0.004, 0.08, 0.22, c);
    bloc(g, L * 0.86, -W + 0.012, L + 0.002, W - 0.012, 0.13, 0.2, VERRE());
    bloc(g, -L * 0.98, -W - 0.003, L * 0.4, W + 0.003, ht - 0.07, ht - 0.03, c);
  } else if (modele === 'pompier') {
    // camion de pompiers : cabine a l'avant, caisse a coffres, bande blanche,
    // echelle sur le toit et gyrophare bleu
    bloc(g, -L, -W, L, W, 0.04, 0.07, mat(0x2a2d32));
    bloc(g, -L, -W, L * 0.45, W, 0.07, 0.205, c);
    bloc(g, L * 0.5, -W + 0.004, L, W - 0.004, 0.07, ht, c);
    bloc(g, L * 0.86, -W + 0.012, L + 0.002, W - 0.012, 0.14, ht - 0.025, VERRE());
    bloc(g, -L - 0.002, -W - 0.002, L * 0.45, W + 0.002, 0.105, 0.12, mat(0xf2f0e8, { roughness: 0.5 }));
    bloc(g, -L * 0.92, -W * 0.42, L * 0.6, W * 0.42, 0.205, 0.222, mat(0xc4c8cc, { roughness: 0.4, metalness: 0.6 }));
    bloc(g, L * 0.6, -W * 0.55, L * 0.8, W * 0.55, ht, ht + 0.026, mat(0x4a8cff, { emissive: 0x2a5cff, emissiveIntensity: 0.9 }));
  } else if (modele === 'scooter') {
    // deux roues, selle, tablier et un pilote casque
    bloc(g, -L, -W, L, W, 0.05, 0.09, c);
    bloc(g, L * 0.4, -W, L * 0.85, W, 0.05, 0.15, c);
    bloc(g, -L * 0.7, -W * 0.8, L * 0.1, W * 0.8, 0.09, 0.11, mat(0x1e2126));
    const pilote = mat(hasardPilote());
    bloc(g, -L * 0.45, -0.022, L * 0.15, 0.022, 0.11, 0.2, pilote);
    const casque = new T.Mesh(new T.SphereGeometry(0.024, 8, 6), mat(0x22262c));
    casque.position.set(-L * 0.1, 0.225, 0); g.add(casque);
  } else if (modele === 'camionnette') {
    bloc(g, -L, -W, L, W, 0.04, 0.12, c);
    bloc(g, -L, -W + 0.004, 0.06, W - 0.004, 0.12, ht, c);
    bloc(g, 0.06, -W + 0.01, 0.14, W - 0.01, 0.12, 0.22, VERRE());
  } else {
    bloc(g, -L, -W, L, W, 0.04, hb + 0.04, c);
    bloc(g, -L * 0.55, -W + 0.01, L * 0.3, W - 0.01, hb + 0.04, ht + 0.02, VERRE());
    if (modele === 'taxi') bloc(g, -0.05, -0.03, 0.0, 0.03, ht + 0.02, ht + 0.05, mat(0xfff2a0));
    // corbillard : long toit plat jusqu'a l'arriere, vitres teintees
    if (modele === 'corbillard') { bloc(g, -L, -W + 0.006, L * 0.3, W - 0.006, hb + 0.04, ht + 0.03, c); bloc(g, -L * 0.85, -W + 0.004, L * 0.2, W - 0.004, hb + 0.07, ht, mat(0x3a4048, { roughness: 0.2 })); }
  }
  const roue = mat(0x1e2126);
  if (modele === 'scooter') {
    for (const x of [-L * 0.8, L * 0.8]) {
      const r = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.018, 10), roue);
      r.rotation.x = Math.PI / 2; r.position.set(x, 0.03, 0); g.add(r);
    }
  } else for (const x of (modele === 'camion' || modele === 'pompier' ? [-L * 0.7, L * 0.15, L * 0.7] : [-L * 0.62, L * 0.62])) for (const z of [-W, W]) {
    const r = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.03, 10), roue);
    r.rotation.x = Math.PI / 2; r.position.set(x, 0.035, z); g.add(r);
  }
  // pas d'ombre pour les vehicules : ils bougent, et les ombres sont figees entre deux changements
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  // la caisse (tout sauf les roues) peut bouger sur sa suspension
  const caisse = new T.Group();
  for (const o of g.children.slice()) if (!(o.geometry && o.geometry.type === 'CylinderGeometry')) caisse.add(o);
  g.add(caisse);
  g.userData.caisse = caisse;
  return g;
}

// ---------------------------------------------------------------- terrain
function bruit2(x, z) {
  const f = (a, b) => { let n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
  const x0 = Math.floor(x), z0 = Math.floor(z), tx = x - x0, tz = z - z0;
  const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  const a = f(x0, z0), b = f(x0 + 1, z0), c = f(x0, z0 + 1), d = f(x0 + 1, z0 + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
const fbm = (x, z) => bruit2(x, z) * 0.55 + bruit2(x * 2.1, z * 2.1) * 0.3 + bruit2(x * 4.3, z * 4.3) * 0.15;
function hauteurSol(x, z) {
  const Z = PV.ZONE;
  // cote ocean : la plage puis le fond qui descend sous l'eau
  if (z > PV.PLAGE - 1) return z < PV.MER ? 0 : Math.max(-2.5, -(z - PV.MER) * 0.28 - 0.03);
  const dx = Math.max(Z.min - x, 0, x - Z.xmax), dz = Math.max(Z.min - z, 0);
  const d = Math.hypot(dx, dz);
  if (d <= 0) return 0;
  const hm = hauteurMontagne(x, z, d, Z);
  // le fleuve creuse sa vallee : fond qui remonte doucement vers le nord
  const cf = PV.centreFleuve(z);
  if (cf === null) return hm;
  const ecart = Math.abs(x - cf), fond = 0.04 + Math.max(0, Z.min - z) * 0.16;
  if (ecart > 5 || hm <= fond) return hm;
  const t = Math.min(1, Math.max(0, (ecart - 1.1) / 3.9)), s = t * t * (3 - 2 * t);
  return fond + (hm - fond) * s;
}
function hauteurMontagne(x, z, d, Z) {
  // saignee de la route nationale jusqu'au tunnel
  if (Math.abs(x - PV.TUNNEL.x - 0.5) < 1.2 && z > PV.TUNNEL.y - 0.2) return 0;
  // crêtes : bruit "en arete" (1 - |2n - 1|) qui dessine des lignes de sommets
  const arete = 1 - Math.abs(2 * fbm(x * 0.09, z * 0.09) - 1);
  let hh = Math.pow(d, 1.35) * 0.6 * (0.35 + 1.0 * arete) + fbm(x * 0.45, z * 0.45) * d * 0.18;
  if (x > Z.xmax && z > Z.min) hh *= 0.45;                       // collines plus basses a l'est
  // plafond doux : les coins lointains ne deviennent pas des murs de neige
  const plafond = x > Z.xmax && z > Z.min ? 3.5 : 11;
  hh = plafond * (1 - Math.exp(-hh / plafond));
  return hh * Math.min(1, Math.max(0, (PV.PLAGE - 1.5 - z) / 5));
}
// couleur selon l'altitude et la pente : prairie, foret sombre, roche sur les
// pentes raides, neige seulement sur les sommets et les replats d'altitude
// neige au sol (0 a 1) en un point : bruit continu, plaques d'abord puis tout
const couvertureNeige = (x, z, n) => n <= 0 ? 0 : Math.min(1, Math.max(0, (n * 1.5 - fbm(x * 0.33, z * 0.33)) * 3));
// saison courante pour le relief : neige, automne (0 a 1)
let saisonRelief = { neige: 0, automne: 0 };
function majSaisonRelief() {
  const t = PV.anneeFrac(), cloche = (c, l) => Math.max(0, 1 - Math.abs(t - c) / l);
  saisonRelief = { neige: PV.neigeSol(), automne: cloche(0.82, 0.1) };
}
function couleurSol(x, z, hh, pente) {
  const c = new T.Color();
  if (hh < -0.05) return c.set(0xb09a70).lerp(new T.Color(0x4f5f55), Math.min(1, -hh / 2));
  if (z > PV.PLAGE - 0.8) return c.set(0xd6c69c);
  const cf = PV.centreFleuve(z);
  if (cf !== null && z < PV.ZONE.min + 0.5 && Math.abs(x - cf) < 1.1) return c.set(pente > 0.55 ? 0x8cbcd0 : 0x4a8fae);
  const n = fbm(x * 0.7, z * 0.7);
  const herbe = new T.Color(0x5f8a3e).lerp(new T.Color(0x749a46), n * 0.6);
  const foret = new T.Color(0x3c5e30).lerp(new T.Color(0x4c6c40), n);
  const roche = new T.Color(0x5f5a50).lerp(new T.Color(0x7a746a), n);
  // automne : les forets des pentes roussissent, l'herbe jaunit un peu
  if (saisonRelief.automne) {
    foret.lerp(new T.Color(0x8a5a26), 0.45 * saisonRelief.automne * (0.6 + 0.4 * n));
    herbe.lerp(new T.Color(0x7a7a3a), 0.25 * saisonRelief.automne);
  }
  let res = hh < 0.8 ? herbe : hh < 4 ? herbe.lerp(foret, Math.min(1, (hh - 0.8) / 1.5)) : foret.lerp(roche, Math.min(1, (hh - 4) / 1.5));
  // pentes raides : roche a nu
  res = res.lerp(roche, Math.min(1, Math.max(0, (pente - 0.28) * 3)));
  // neige au-dessus de 8, qui ne tient pas sur les pentes trop raides
  // en hiver la limite des neiges descend jusqu'en bas, et la neige tient aussi en plaine
  const limite = 8 - saisonRelief.neige * 8;
  const neigeH = Math.max(Math.min(1, (hh - limite - n) / 0.8), couvertureNeige(x, z, saisonRelief.neige));
  if (neigeH > 0) res = res.lerp(new T.Color(0xeef2f5), neigeH * (1 - Math.min(1, Math.max(0, (pente - 0.5) * 2.5))));
  return res;
}
// Relief facette : chaque triangle a une couleur franche (celle de son centre,
// selon altitude et pente) et un eclairage plat. Rendu net, sans bavures.
// ---------------------------------------------------------------- lignes electriques
// pylone en treillis : quatre montants qui se rejoignent, deux traverses
function pyloneMesh(g, x, z, y0, hh, k) {
  const acier = mat(0x8a9096, { metalness: 0.5, roughness: 0.5 });
  const fut = ombres(new T.Mesh(new T.CylinderGeometry(0.05 * k, 0.24 * k, hh, 4, 1, true), mat(0x8a9096, { metalness: 0.5, roughness: 0.5, wireframe: true })));
  fut.position.set(x, y0 + hh / 2, z); fut.rotation.y = Math.PI / 4; g.add(fut);
  const plein = ombres(new T.Mesh(new T.CylinderGeometry(0.03 * k, 0.1 * k, hh, 4), acier));
  plein.position.set(x, y0 + hh / 2, z); plein.rotation.y = Math.PI / 4; g.add(plein);
  // traverses orientees le long de la ligne (axe x)
  bloc(g, x - 0.02 * k, z - 0.42 * k, x + 0.02 * k, z + 0.42 * k, y0 + hh * 0.78, y0 + hh * 0.78 + 0.03 * k, acier);
  bloc(g, x - 0.02 * k, z - 0.3 * k, x + 0.02 * k, z + 0.3 * k, y0 + hh * 0.95, y0 + hh * 0.95 + 0.03 * k, acier);
}
// cables entre deux points d'accroche, avec un peu de mou
function cable(pts, a, b, mou) {
  const n = 8;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const p = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - mou * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    pts.push(...p(t0), ...p(t1));
  }
}
function filaire(pts, couleur) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  return new T.LineSegments(geo, new T.LineBasicMaterial({ color: couleur || 0x2a2e33 }));
}
// la grande ligne haute tension qui traverse la carte (montagnes comprises)
function construireLigneRegionale() {
  const g = new T.Group(), L = PV.LIGNE_REGIONALE, pts = [], z = L.y + 0.5, hh = 1.7;
  let prec = null;
  for (let x = L.decale - 2 * L.pas; x < PV.MAX + 2 * L.pas; x += L.pas) {
    const y0 = Math.max(0, hauteurSol(x + 0.5, z));
    pyloneMesh(g, x + 0.5, z, y0, hh, 1);
    const acc = [[0.42, 0.78], [-0.42, 0.78], [0.3, 0.95], [-0.3, 0.95]].map(([dz, f]) => [x + 0.5, y0 + hh * f, z + dz]);
    if (prec) for (let i = 0; i < 4; i++) cable(pts, prec[i], acc[i], 0.25);
    prec = acc;
  }
  g.add(filaire(pts));
  return g;
}
// lignes posees par le joueur : poteaux en bois (basse tension), petits
// pylones (haute tension) ; les lignes enterrees ne se voient pas
let sigLignes = '';
function construireLignes() {
  const g = new T.Group(), S = PV.etat(), M = PV.MAX, pts = [];
  const bois = mat(0x6a4a2e);
  const hauteur = { bt: 0.62, ht: 1.05 };
  for (const k in S.lignes) {
    const t = S.lignes[k];
    if (t === 'sout') continue;
    const x = k % M, y = (k / M) | 0, cx = x + 0.5, cz = y + 0.5, hh = hauteur[t];
    if (PV.batimentEn(x, y)) continue;                   // (sous un batiment : enterree)
    const voisin = (dx, dy) => PV.ligneEn(x + dx, y + dy) === t && !PV.batimentEn(x + dx, y + dy);
    const deg = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => voisin(dx, dy)).length;
    const droit = deg === 2 && ((voisin(1, 0) && voisin(-1, 0)) || (voisin(0, 1) && voisin(0, -1)));
    // un support a chaque case pour la basse tension, aux angles et toutes les 3 cases pour la haute
    if (t === 'bt') {
      cyl(g, cx, cz, 0.022, 0, hh, bois, 6);
      bloc(g, cx - 0.12, cz - 0.015, cx + 0.12, cz + 0.015, hh - 0.06, hh - 0.03, bois);
    } else if (!droit || (x + y) % 3 === 0) pyloneMesh(g, cx, cz, 0, hh, 0.6);
    // cables vers les voisins de droite et du bas (chaque liaison une seule fois)
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (!voisin(dx, dy)) continue;
      for (const o of t === 'bt' ? [-0.09, 0.09] : [-0.24, 0.24]) {
        const ox = dy ? o : 0, oz = dx ? o : 0;
        cable(pts, [cx + ox, hh - 0.05, cz + oz], [cx + dx + ox, hh - 0.05, cz + dy + oz], t === 'bt' ? 0.04 : 0.08);
      }
    }
  }
  if (pts.length) g.add(filaire(pts));
  return g;
}
function construireTerrain() {
  const X0 = -30, X1 = PV.MAX + 30, N = Math.round((X1 - X0) * 1.5);
  let geo = new T.PlaneGeometry(X1 - X0, X1 - X0, N, N);
  geo.rotateX(-Math.PI / 2);
  const pos0 = geo.attributes.position;
  for (let i = 0; i < pos0.count; i++) {
    const x = pos0.getX(i) + (X0 + X1) / 2, z = pos0.getZ(i) + (X0 + X1) / 2;
    pos0.setXYZ(i, x, hauteurSol(x, z), z);
  }
  geo = geo.toNonIndexed();
  geo.computeVertexNormals();                     // non indexe : une normale par facette
  majSaisonRelief();
  colorierTerrain(geo);
  const o = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  o.receiveShadow = true; o.castShadow = true;
  terrainMesh = o; sigTerrain = PV.etapeSaison();
  return o;
}
let terrainMesh = null, sigTerrain = -1;
function colorierTerrain(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const c = couleurSol(x, z, y, 1 - nor.getY(i));
    for (let k = 0; k < 3; k++) { cols[(i + k) * 3] = c.r; cols[(i + k) * 3 + 1] = c.g; cols[(i + k) * 3 + 2] = c.b; }
  }
  geo.setAttribute('color', new T.BufferAttribute(cols, 3));
}

// ---------------------------------------------------------------- sol de la ville
// Texture vue du dessus pour la zone constructible et la plage : herbe selon
// l'etat du terrain, routes avec trottoirs, bordures, marquages et passages pietons.
const SOLX0 = PV.ZONE.min, SOLX1 = PV.ZONE.xmax, SOLZ0 = PV.ZONE.min, SOLZ1 = PV.MER;
const PT = 48;                                     // pixels de texture par case
let solCanvas, solTex, solSig = '';
const motifs = {};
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
function motif(g, nom) {
  if (motifs[nom]) return motifs[nom];
  if (nom === 'paves') return (motifs[nom] = g.createPattern(canvasPaves(128, 12.8), 'repeat'));
  const defs = {
    possede: ['#6a9a48', '#7aa852', '#5d8c40'], vente: ['#62904a', '#729e52', '#56843f'],
    loin: ['#5f8a3e', '#6e9846', '#537e36'], plage: ['#d6c69c', '#e6d8b0', '#c4b088'],
    fleuve: ['#3a7f9e', '#5aa0bc', '#2e6c8a'],
    asphalte: ['#696d74', '#71757b', '#63676e'], trottoir: ['#cfcabf', '#d8d3c8', '#c6c1b6'],
    terre: ['#8f7250', '#a3855e', '#7a5f40'], beton: ['#a9a8a2', '#b6b5ae', '#9b9a94']
  }[nom];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const t = c.getContext('2d');
  t.fillStyle = defs[0]; t.fillRect(0, 0, 128, 128);
  let s = nom.length * 977;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 22; i++) {
    const x = r() * 128, y = r() * 128, rad = 10 + r() * 24;
    for (const [ox, oy] of [[0, 0], [128, 0], [-128, 0], [0, 128], [0, -128]]) {
      const gr = t.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      gr.addColorStop(0, defs[1 + (i % 2)] + '55'); gr.addColorStop(1, defs[1 + (i % 2)] + '00');      // taches douces : un sol vivant mais calme
      t.fillStyle = gr; t.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  for (let i = 0; i < 1600; i++) { t.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.045)' : 'rgba(255,255,255,.04)'; t.fillRect(r() * 128 | 0, r() * 128 | 0, 1, 1); }
  return (motifs[nom] = g.createPattern(c, 'repeat'));
}
function etatSol(x, y) {
  if (y >= PV.PLAGE) return 'plage';
  const [px, py] = PV.parcelleDe(x, y);
  if (PV.terrainPossede(px, py)) return 'possede';
  return PV.terrainAchetable(px, py) ? 'vente' : 'loin';
}
// coins de chaussee arrondis la ou deux cotes sans route se rejoignent
// (ordre : haut-gauche, haut-droit, bas-droit, bas-gauche)
const coinsArrondis = (n, e, s, o, r) => [!n && !o ? r : 0, !n && !e ? r : 0, !s && !e ? r : 0, !s && !o ? r : 0];
// Bordures de trottoir travaillees : pierre claire qui suit les coins arrondis,
// ombre portee sur la chaussee, et limite nette entre trottoir et herbe.
function contour(g, ax0, ay0, ax1, ay1, n, e, s, o, r) {
  const [tl, tr, br, bl] = coinsArrondis(n, e, s, o, r);
  g.beginPath();
  if (!n) { g.moveTo(ax0 + tl, ay0); g.lineTo(ax1 - tr, ay0); }
  if (tr) { g.moveTo(ax1 - tr, ay0); g.arc(ax1 - tr, ay0 + tr, tr, -Math.PI / 2, 0); }
  if (!e) { g.moveTo(ax1, ay0 + tr); g.lineTo(ax1, ay1 - br); }
  if (br) { g.moveTo(ax1, ay1 - br); g.arc(ax1 - br, ay1 - br, br, 0, Math.PI / 2); }
  if (!s) { g.moveTo(ax1 - br, ay1); g.lineTo(ax0 + bl, ay1); }
  if (bl) { g.moveTo(ax0 + bl, ay1); g.arc(ax0 + bl, ay1 - bl, bl, Math.PI / 2, Math.PI); }
  if (!o) { g.moveTo(ax0, ay1 - bl); g.lineTo(ax0, ay0 + tl); }
  if (tl) { g.moveTo(ax0, ay0 + tl); g.arc(ax0 + tl, ay0 + tl, tl, Math.PI, Math.PI * 1.5); }
  g.stroke();
}
function bordures(g, X, Y, ax0, ay0, ax1, ay1, n, e, s, o, x, y) {
  const r = 0.17 * PT * 0.9;
  // ombre du trottoir sur la chaussee
  g.strokeStyle = 'rgba(20,20,24,.45)'; g.lineWidth = 3;
  contour(g, ax0 + 1.5, ay0 + 1.5, ax1 - 1.5, ay1 - 1.5, n, e, s, o, Math.max(0, r - 1.5));
  // pierre de bordure
  g.strokeStyle = '#e4e0d6'; g.lineWidth = 2.2;
  contour(g, ax0 - 0.6, ay0 - 0.6, ax1 + 0.6, ay1 + 0.6, n, e, s, o, r + 0.6);
  // limite trottoir / herbe : fine ligne sombre, et coins arrondis cote herbe
  const R = (dx, dy) => PV.estRoute(x + dx, y + dy);
  g.strokeStyle = 'rgba(55,70,40,.45)'; g.lineWidth = 1.6;
  g.beginPath();
  if (!n) { g.moveTo(X, Y + 0.8); g.lineTo(X + PT, Y + 0.8); }
  if (!s) { g.moveTo(X, Y + PT - 0.8); g.lineTo(X + PT, Y + PT - 0.8); }
  if (!o) { g.moveTo(X + 0.8, Y); g.lineTo(X + 0.8, Y + PT); }
  if (!e) { g.moveTo(X + PT - 0.8, Y); g.lineTo(X + PT - 0.8, Y + PT); }
  g.stroke();
  // coin exterieur du trottoir : un peu d'herbe arrondit l'angle
  const herbe = motif(g, etatSol(x, y)), c = 7;
  const coin = (cx, cy, sx, sy) => {
    g.fillStyle = herbe; g.beginPath();
    g.moveTo(cx, cy); g.lineTo(cx + sx * c, cy); g.quadraticCurveTo(cx, cy, cx, cy + sy * c); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(55,70,40,.45)'; g.beginPath(); g.moveTo(cx + sx * c, cy + sy * 0.8); g.quadraticCurveTo(cx + sx * 0.8, cy + sy * 0.8, cx + sx * 0.8, cy + sy * c); g.stroke();
  };
  if (!n && !o && !R(-1, -1)) coin(X, Y, 1, 1);
  if (!n && !e && !R(1, -1)) coin(X + PT, Y, -1, 1);
  if (!s && !e && !R(1, 1)) coin(X + PT, Y + PT, -1, -1);
  if (!s && !o && !R(-1, 1)) coin(X, Y + PT, 1, -1);
}
// grand rond-point (2 x 2) : chaque case peint son quart de l'anneau et de l'ilot
function peindreGrandRond(g, X, Y, x, y, gR, e, o, s, n) {
  const CX = X + (gR.x0 + 1 - x) * PT, CY = Y + (gR.y0 + 1 - y) * PT;
  g.save(); g.beginPath(); g.rect(X, Y, PT, PT); g.clip();
  g.strokeStyle = 'rgba(240,240,235,.75)'; g.lineWidth = 1.6; g.setLineDash([6, 6]);
  g.beginPath(); g.arc(CX, CY, PT * 0.66, 0, 7); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#d8d4cc'; g.beginPath(); g.arc(CX, CY, PT * 0.47, 0, 7); g.fill();
  g.fillStyle = '#5f9a48'; g.beginPath(); g.arc(CX, CY, PT * 0.43, 0, 7); g.fill();
  g.fillStyle = '#6fae55'; g.beginPath(); g.arc(CX, CY, PT * 0.2, 0, 7); g.fill();
  for (let i = 0; i < 16; i++) {
    const t = i * Math.PI / 8;
    g.fillStyle = i % 2 ? 'rgba(230,200,90,.9)' : 'rgba(220,110,120,.9)';
    g.beginPath(); g.arc(CX + Math.cos(t) * PT * 0.32, CY + Math.sin(t) * PT * 0.32, 2, 0, 7); g.fill();
  }
  g.restore();
  // passages pietons : seulement sur les rues qui arrivent dans le carre
  const dedans = (dx, dy) => x + dx >= gR.x0 && x + dx <= gR.x0 + 1 && y + dy >= gR.y0 && y + dy <= gR.y0 + 1;
  g.fillStyle = 'rgba(240,240,235,.85)';
  const bande = (horizontal, px0, py0) => {
    for (let i = -2; i <= 2; i++) {
      if (horizontal) g.fillRect(px0 - 5, py0 + i * 5.5 - 1.7, 10, 3.4);
      else g.fillRect(px0 + i * 5.5 - 1.7, py0 - 5, 3.4, 10);
    }
  };
  const cx = X + PT / 2, cy = Y + PT / 2;
  if (e && !dedans(1, 0)) bande(true, X + PT - 7, cy);
  if (o && !dedans(-1, 0)) bande(true, X + 7, cy);
  if (s && !dedans(0, 1)) bande(false, cx, Y + PT - 7);
  if (n && !dedans(0, -1)) bande(false, cx, Y + 7);
}
function peindreRoute(g, x, y) {
  const R = (dx, dy) => PV.estRoute(x + dx, y + dy);
  const e = R(1, 0), o = R(-1, 0), s = R(0, 1), n = R(0, -1);
  const st = PV.styleRoute(x, y), terre = st === 'terre';
  const X = (x - SOLX0) * PT, Y = (y - SOLZ0) * PT, m = (terre ? 0.12 : 0.17) * PT;
  // chemin de terre : pas de trottoir, l'herbe borde la piste
  g.fillStyle = motif(g, terre ? etatSol(x, y) : 'trottoir'); g.fillRect(X, Y, PT, PT);
  const ax0 = X + (o ? 0 : m), ax1 = X + PT - (e ? 0 : m), ay0 = Y + (n ? 0 : m), ay1 = Y + PT - (s ? 0 : m);
  g.fillStyle = motif(g, { goudron: 'asphalte', paves: 'paves', terre: 'terre', beton: 'beton' }[st] || 'asphalte');
  const ray = coinsArrondis(n, e, s, o, m * 0.9);
  g.beginPath();
  if (g.roundRect) g.roundRect(ax0, ay0, ax1 - ax0, ay1 - ay0, ray); else g.rect(ax0, ay0, ax1 - ax0, ay1 - ay0);
  g.fill();
  if (terre) {
    // ornieres claires au milieu de la piste
    g.fillStyle = 'rgba(70,50,30,.22)';
    if (e || o) { g.fillRect(o ? X : X + PT / 2, Y + PT * 0.36, (e && o) ? PT : PT / 2, 3); g.fillRect(o ? X : X + PT / 2, Y + PT * 0.62, (e && o) ? PT : PT / 2, 3); }
    if (n || s) { g.fillRect(X + PT * 0.36, n ? Y : Y + PT / 2, 3, (n && s) ? PT : PT / 2); g.fillRect(X + PT * 0.62, n ? Y : Y + PT / 2, 3, (n && s) ? PT : PT / 2); }
    return;
  }
  if (st === 'beton') {
    // joints de dalles
    g.strokeStyle = 'rgba(60,60,58,.35)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(X, Y + 0.5); g.lineTo(X + PT, Y + 0.5); g.moveTo(X + 0.5, Y); g.lineTo(X + 0.5, Y + PT); g.stroke();
  }
  const trait = (a, b, c, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  bordures(g, X, Y, ax0, ay0, ax1, ay1, n, e, s, o, x, y);
  if (st === 'paves') return;                      // rue pavee : pas de marquage
  const bras = [e, o, s, n].filter(Boolean).length;
  const cx = X + PT / 2, cy = Y + PT / 2;
  const gR = PV.grandRondEn(x, y);
  if (gR) { peindreGrandRond(g, X, Y, x, y, gR, e, o, s, n); return; }
  if (bras >= 3 && PV.estRondPoint(x, y)) {
    // rond-point : anneau marque en pointille, ilot d'herbe borde de pierre
    g.strokeStyle = 'rgba(240,240,235,.7)'; g.lineWidth = 1.4; g.setLineDash([5, 5]);
    g.beginPath(); g.arc(cx, cy, PT * 0.39, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#d8d4cc'; g.beginPath(); g.arc(cx, cy, PT * 0.2, 0, 7); g.fill();
    g.fillStyle = '#5f9a48'; g.beginPath(); g.arc(cx, cy, PT * 0.17, 0, 7); g.fill();
    g.fillStyle = 'rgba(230,200,90,.8)';
    for (let i = 0; i < 6; i++) { const t = i * 1.05; g.beginPath(); g.arc(cx + Math.cos(t) * PT * 0.1, cy + Math.sin(t) * PT * 0.1, 1.6, 0, 7); g.fill(); }
  }
  if (bras >= 3) {
    // passages pietons
    g.fillStyle = 'rgba(240,240,235,.85)';
    const bande = (horizontal, px0, py0) => {
      for (let i = -2; i <= 2; i++) {
        if (horizontal) g.fillRect(px0 - 5, py0 + i * 5.5 - 1.7, 10, 3.4);
        else g.fillRect(px0 + i * 5.5 - 1.7, py0 - 5, 3.4, 10);
      }
    };
    if (e) bande(true, X + PT - 7, cy);
    if (o) bande(true, X + 7, cy);
    if (s) bande(false, cx, Y + PT - 7);
    if (n) bande(false, cx, Y + 7);
  } else if (st === 'double') {
    // rue double : terre-plein d'herbe borde de pierre au milieu, une ligne
    // pointillee entre les deux voies de chaque sens
    const mi = PT * 0.05;
    const plein = (a, b, c, d) => { g.fillStyle = '#cfcac0'; g.fillRect(a - 1.5, b - 1.5, c - a + 3, d - b + 3); g.fillStyle = '#5f8f45'; g.fillRect(a, b, c - a, d - b); };
    if (e || o) plein(o ? X : cx - mi, cy - mi, e ? X + PT : cx + mi, cy + mi);
    if (n || s) plein(cx - mi, n ? Y : cy - mi, cx + mi, s ? Y + PT : cy + mi);
    g.strokeStyle = 'rgba(240,240,235,.75)'; g.lineWidth = 1.3; g.setLineDash([6, 6]);
    for (const k of [-1, 1]) {
      if (e || o) trait(o ? X : cx, cy + k * PT * 0.19, e ? X + PT : cx, cy + k * PT * 0.19);
      if (n || s) trait(cx + k * PT * 0.19, n ? Y : cy, cx + k * PT * 0.19, s ? Y + PT : cy);
    }
    g.setLineDash([]);
  } else {
    g.strokeStyle = 'rgba(240,240,235,.8)'; g.lineWidth = 1.6; g.setLineDash([7, 7]);
    if (e || o) trait(o ? X : cx, cy, e ? X + PT : cx, cy);
    if (n || s) trait(cx, n ? Y : cy, cx, s ? Y + PT : cy);
    g.setLineDash([]);
    g.strokeStyle = 'rgba(240,240,235,.55)'; g.lineWidth = 1.2;
    const r = 0.07 * PT;
    if (!n && (e || o)) trait(ax0, ay0 + r, ax1, ay0 + r);
    if (!s && (e || o)) trait(ax0, ay1 - r, ax1, ay1 - r);
    if (!o && (n || s)) trait(ax0 + r, ay0, ax0 + r, ay1);
    if (!e && (n || s)) trait(ax1 - r, ay0, ax1 - r, ay1);
  }
  if ((x * 31 + y * 17) % 7 === 0) { g.fillStyle = 'rgba(30,31,35,.6)'; g.beginPath(); g.arc(X + PT * 0.64, Y + PT * 0.36, 3.2, 0, 7); g.fill(); }
}
// grandes variations douces de l'herbe : plus sombre sous les bois, plus
// jaune dans les zones seches (une valeur par case, lissee a l'agrandissement)
let variations = null;
function peindreVariations(g) {
  if (!variations) {
    const nx = SOLX1 - SOLX0, nz = PV.PLAGE - SOLZ0;
    variations = document.createElement('canvas');
    variations.width = nx; variations.height = nz;
    const v = variations.getContext('2d');
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const d = PV.densiteForet(x + SOLX0, z + SOLZ0), sec = fbm((x + SOLX0) * 0.09, (z + SOLZ0) * 0.09);
      if (d > 0.5) v.fillStyle = 'rgba(20,45,15,' + Math.min(0.35, (d - 0.5) * 1.6) + ')';
      else if (sec > 0.6) v.fillStyle = 'rgba(190,180,95,' + Math.min(0.3, (sec - 0.6) * 1.3) + ')';
      else v.fillStyle = 'rgba(0,0,0,0)';
      v.fillRect(x, z, 1, 1);
    }
  }
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(variations, 0, 0, variations.width * PT, variations.height * PT);
  g.restore();
}
// fleuve : eau repeinte par-dessus les variations de l'herbe, berges de terre
// et de cailloux, reflets clairs dans le sens du courant
function peindreFleuve(g) {
  if (PV.centreFleuve(0) === null) return;
  // lit lisse qui suit la courbe du fleuve (les cases d'eau sont les memes)
  const large = y => (y < PV.PLAGE - 1 ? 1 : 1 + 0.5 * Math.min(1, (y - PV.PLAGE + 1) / 1.5));
  const gauche = [], droite = [];
  for (let y = SOLZ0 - 1; y <= SOLZ1 + 0.01; y += 0.25) {
    const c = PV.centreFleuve(y), w = large(y), Y = (y - SOLZ0) * PT;
    gauche.push([(c - w - SOLX0) * PT, Y]); droite.push([(c + w - SOLX0) * PT, Y]);
  }
  const bord = pts => { g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); };
  g.save();
  g.beginPath(); bord(gauche); for (let k = droite.length - 1; k >= 0; k--) g.lineTo(droite[k][0], droite[k][1]); g.closePath();
  g.fillStyle = motif(g, 'fleuve'); g.fill();
  g.clip();
  // reflets : petits traits allonges dans le sens du courant
  let s = 977;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = 'rgba(220,240,250,.3)';
  for (let y = SOLZ0; y < SOLZ1; y += 0.2) {
    const c = PV.centreFleuve(y);
    g.fillRect((c - 0.8 + r() * 1.6 - SOLX0) * PT, (y - SOLZ0) * PT, 1.5, 5 + r() * 9);
  }
  // l'eau plus sombre au milieu
  g.strokeStyle = 'rgba(20,60,85,.18)'; g.lineWidth = PT * 0.7;
  g.beginPath(); bord(gauche.map((p, k) => [(p[0] + droite[k][0]) / 2, p[1]])); g.stroke();
  g.restore();
  // berges : terre et cailloux, puis un filet d'ecume (pas sur la plage)
  const surTerre = pts => pts.filter(p => p[1] / PT + SOLZ0 < PV.PLAGE);
  for (const cote of [gauche, droite]) {
    const pts = surTerre(cote);
    g.strokeStyle = 'rgba(118,100,70,.95)'; g.lineWidth = 7; g.beginPath(); bord(pts); g.stroke();
    g.strokeStyle = 'rgba(160,145,115,.8)'; g.lineWidth = 2.5; g.beginPath(); bord(pts); g.stroke();
  }
  g.strokeStyle = 'rgba(235,245,250,.45)'; g.lineWidth = 1.2;
  for (const [cote, dx] of [[gauche, 4.5], [droite, -4.5]]) { g.beginPath(); bord(surTerre(cote).map(p => [p[0] + dx, p[1]])); g.stroke(); }
}
// gisements : terre a nu et cailloux de la couleur du minerai, reperables a l'oeil
const CAILLOUX = { charbon: ['#2a2a2e', '#45454a'], fer: ['#9a5a3a', '#b8754a'], or: ['#e8c040', '#c89a28'] };
function peindreGisements(g) {
  for (let y = SOLZ0; y < PV.ZONE.max; y++) for (let x = SOLX0; x < SOLX1; x++) {
    const m = PV.gisement(x, y);
    if (!m) continue;
    const X = (x - SOLX0) * PT, Y = (y - SOLZ0) * PT;
    g.fillStyle = 'rgba(120,100,70,.28)'; g.fillRect(X, Y, PT, PT);
    let s = x * 928371 + y * 1237;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = CAILLOUX[m][i % 2];
      g.beginPath(); g.ellipse(X + 4 + r() * (PT - 8), Y + 4 + r() * (PT - 8), 1.6 + r() * 2.4, 1.2 + r() * 1.6, r() * 3, 0, 7); g.fill();
    }
  }
}
function peindreSol() {
  const g = solCanvas.getContext('2d');
  for (let y = SOLZ0; y < SOLZ1; y++) for (let x = SOLX0; x < SOLX1; x++) {
    g.fillStyle = motif(g, etatSol(x, y));
    g.fillRect((x - SOLX0) * PT, (y - SOLZ0) * PT, PT, PT);
  }
  peindreVariations(g);
  // hiver : la neige recouvre l'herbe (pas l'eau, ni le sable mouille du bord de mer)
  // (progressivement : quelques plaques d'abord, puis tout le sol, puis ca fond)
  const neigeS = PV.neigeSol();
  if (neigeS > 0) {
    // masque de neige basse resolution (4 points par case) etire en douceur :
    // des plaques aux contours ronds qui grandissent puis se rejoignent
    const SUB = 4, w = (SOLX1 - SOLX0) * SUB, h = (SOLZ1 - SOLZ0) * SUB;
    const m = document.createElement('canvas'); m.width = w; m.height = h;
    const mg = m.getContext('2d'), img = mg.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = SOLX0 + (i + 0.5) / SUB, y = SOLZ0 + (j + 0.5) / SUB;
      if (y >= PV.PLAGE + 0.6) continue;           // (le fleuve est peint par-dessus)
      const couv = couvertureNeige(x, y, neigeS);
      if (couv <= 0) continue;
      const o = (j * w + i) * 4;
      img.data[o] = 242; img.data[o + 1] = 246; img.data[o + 2] = 250; img.data[o + 3] = Math.round(couv * 225);
    }
    mg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(m, 0, 0, (SOLX1 - SOLX0) * PT, (SOLZ1 - SOLZ0) * PT);
  }
  peindreFleuve(g);
  peindreGisements(g);
  for (let y = SOLZ0; y < SOLZ1; y++) for (let x = SOLX0; x < SOLX1; x++) {
    if (PV.estRoute(x, y)) peindreRoute(g, x, y);
  }
  // limite des terrains achetes : un liseré soigne. Cote exterieur une ombre
  // douce, cote ville une bande claire, et un trait pointille par-dessus.
  const bords = [];
  for (let y = SOLZ0; y < PV.MER; y++) for (let x = SOLX0; x < SOLX1; x++) {
    if (!PV.dansCarte(x, y)) continue;
    const X = (x - SOLX0) * PT, Y = (y - SOLZ0) * PT;
    // (pas de liseré face a la mer ni au port)
    const dehors = (dx, dy) => { const nx = x + dx, ny = y + dy; if (ny >= PV.MER || (ny >= PV.PLAGE && nx >= PV.PORT.x0 && nx < PV.PORT.x1)) return false; return !PV.dansCarte(nx, ny); };
    if (dehors(1, 0)) bords.push([X + PT, Y, X + PT, Y + PT, -1, 0]);
    if (dehors(-1, 0)) bords.push([X, Y, X, Y + PT, 1, 0]);
    if (dehors(0, 1)) bords.push([X, Y + PT, X + PT, Y + PT, 0, -1]);
    if (dehors(0, -1)) bords.push([X, Y, X + PT, Y, 0, 1]);
  }
  const tracer = (dec, style, larg, pointille) => {
    g.strokeStyle = style; g.lineWidth = larg; g.setLineDash(pointille || []);
    g.beginPath();
    for (const [a, b, c, d, nx, ny] of bords) { g.moveTo(a + nx * dec, b + ny * dec); g.lineTo(c + nx * dec, d + ny * dec); }
    g.stroke();
  };
  tracer(-4, 'rgba(15,30,10,.16)', 8);           // ombre dehors
  tracer(5, 'rgba(255,255,230,.10)', 10);         // bande claire dedans
  tracer(1, 'rgba(255,255,255,.35)', 1.2);        // filet continu
  tracer(0, 'rgba(255,255,255,.85)', 2.4, [16, 10]);
  g.setLineDash([]);
  solTex.needsUpdate = true;
}

// ---------------------------------------------------------------- decor instancie
function instances(geo, materiau, liste, couleurs) {
  const im = new T.InstancedMesh(geo, materiau, Math.max(1, liste.length));
  const m4 = new T.Matrix4();
  liste.forEach((p, i) => {
    m4.compose(new T.Vector3(p[0], p[1], p[2]), new T.Quaternion().setFromEuler(new T.Euler(0, p[4] || 0, 0)), new T.Vector3(p[3], p[5] || p[3], p[3]));
    im.setMatrixAt(i, m4);
    if (couleurs) im.setColorAt(i, new T.Color(couleurs[i]));
  });
  im.count = liste.length;
  im.castShadow = true; im.receiveShadow = true;
  return im;
}
function construirePonts() {
  const g = new T.Group(), pierre = mat(0xc9c2b4), dessous = mat(0x6e6a62);
  for (let y = SOLZ0; y < SOLZ1; y++) for (let x = SOLX0; x < SOLX1; x++) {
    if (!PV.fleuve(x, y) || !PV.estRoute(x, y)) continue;
    // tablier : une dalle un peu epaisse qui deborde au-dessus de l'eau
    bloc(g, x, y, x + 1, y + 1, -0.05, 0.003, dessous);
    // parapet sur chaque cote qui donne sur l'eau (pas sur la route qui continue)
    // parapet sur chaque cote ou la route ne continue pas
    const h0 = 0.004, h1 = 0.11, e = 0.06, R = (dx, dy) => PV.estRoute(x + dx, y + dy);
    if (!R(0, -1)) bloc(g, x, y, x + 1, y + e, h0, h1, pierre);
    if (!R(0, 1)) bloc(g, x, y + 1 - e, x + 1, y + 1, h0, h1, pierre);
    if (!R(-1, 0)) bloc(g, x, y, x + e, y + 1, h0, h1, pierre);
    if (!R(1, 0)) bloc(g, x + 1 - e, y, x + 1, y + 1, h0, h1, pierre);
  }
  return g;
}
// feuillage des arbres selon la saison
const FEUILLAGE = {
  printemps: [0x7fb04e, 0x8fc05a, 0xe6a8c4, 0x6da848],
  ete: [0x68983f, 0x78a648, 0x5a8a3c, 0x86a64c],
  automne: [0xd0892a, 0xc0582a, 0xe0b040, 0x9a6a2a],
  hiver: [0xd8e0e6, 0xb8a890, 0xe8eef2, 0x9a8a78]
};
// couleur d'un feuillu au moment t de l'annee (centres des saisons : mi-janvier,
// fin avril, mi-juillet, fin octobre) ; chaque arbre est un peu en avance ou en retard
const CLES_SAISON = [[0.04, 'hiver'], [0.3, 'printemps'], [0.54, 'ete'], [0.8, 'automne'], [1.04, 'hiver']];
const tmpA = new T.Color(), tmpB = new T.Color();
function couleurFeuillage(t, i, decal) {
  t = (t + decal + 1) % 1;
  if (t < 0.04) t += 1;
  let j = 0;
  while (j < CLES_SAISON.length - 2 && t > CLES_SAISON[j + 1][0]) j++;
  const [t0, s0] = CLES_SAISON[j], [t1, s1] = CLES_SAISON[j + 1];
  let u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  u = u * u * (3 - 2 * u);
  tmpA.set(FEUILLAGE[s0][i]); tmpB.set(FEUILLAGE[s1][i]);
  return tmpA.lerp(tmpB, u).getHex();
}
// arbres du decor : ou est chacun dans les maillages instancies
let arbresDecor = [];
const imDecor = {}, m4Zero = new T.Matrix4().makeScale(0, 0, 0), m4Arbre = new T.Matrix4();
// coupes et repousses : on cache ou remet seulement les arbres qui ont change
function appliquerCoupes() {
  let change = false;
  for (const a of arbresDecor) {
    const vis = PV.decor(a.x, a.y) === a.d;
    if (vis === a.visible) continue;
    a.visible = vis; change = true;
    const cime = a.d === 1 ? imDecor.feuillus : imDecor.sapins;
    if (!vis) {
      if (!a.mt) { a.mt = new T.Matrix4(); imDecor.troncs.getMatrixAt(a.t, a.mt); a.mc = new T.Matrix4(); cime.getMatrixAt(a.f, a.mc); }
      imDecor.troncs.setMatrixAt(a.t, m4Zero); cime.setMatrixAt(a.f, m4Zero);
    } else if (a.mt) { imDecor.troncs.setMatrixAt(a.t, a.mt); cime.setMatrixAt(a.f, a.mc); }
    imDecor.troncs.instanceMatrix.needsUpdate = true; cime.instanceMatrix.needsUpdate = true;
  }
  return change;
}
function construireDecor() {
  const g = new T.Group();
  const troncs = [], feuillus = [], coulF = [], sapins = [], buissons = [], rochers = [], palmiers = [], souches = [];
  const anFrac = PV.anneeFrac();
  const hash = (x, y) => { let n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); };
  // (tous les arbres naturels, meme coupes : une coupe ou une repousse ne fait
  // ensuite que cacher ou remettre cet arbre, sans tout reconstruire)
  arbresDecor = [];
  for (let y = PV.ZONE.min; y < PV.ZONE.max; y++) for (let x = PV.ZONE.min; x < PV.ZONE.xmax; x++) {
    const d = PV.decorNaturel(x, y);
    if (!d || d === 4 || PV.estRoute(x, y) || PV.batimentEn(x, y)) continue;
    const s = 0.8 + hash(x, y) * 0.5, px = x + 0.5 + (hash(y, x) - 0.5) * 0.3, pz = y + 0.55 + (hash(x + 3, y) - 0.5) * 0.3;
    if (d === 1) {
      arbresDecor.push({ x, y, d, t: troncs.length, f: feuillus.length, visible: true });
      troncs.push([px, 0.15 * s, pz, s]);
      feuillus.push([px, 0.42 * s, pz, s, hash(x, y) * 6, s * 0.9]);
      coulF.push(couleurFeuillage(anFrac, (x + y) % 4, (hash(x + 7, y + 3) - 0.5) * 0.05));
    } else if (d === 2) { arbresDecor.push({ x, y, d, t: troncs.length, f: sapins.length, visible: true }); troncs.push([px, 0.1 * s, pz, s * 0.8]); sapins.push([px, 0.45 * s, pz, s]); }
    else if (d === 5) buissons.push([px, 0.08, pz, s * 0.9, hash(x, y) * 6, s * 0.6]);
    else rochers.push([px, 0.05, pz, s, hash(x, y) * 6, s * 0.7]);
  }
  // forets clairsemees sur les pentes basses des montagnes
  for (let z = -10; z < PV.PLAGE - 2; z += 1.3) for (let x = -10; x < PV.MAX + 10; x += 1.3) {
    const jx = x + hash(x, z) * 0.9, jz = z + hash(z, x) * 0.9;
    if (jx > PV.ZONE.min - 0.5 && jx < PV.ZONE.xmax + 0.5 && jz > PV.ZONE.min - 0.5) continue;
    const hh = hauteurSol(jx, jz);
    if (hh < 0.15 || hh > 4.2 || hash(jx * 3, jz * 7) < 0.35) continue;
    if (Math.abs(jx - PV.TUNNEL.x - 0.5) < 1.6 && jz > PV.TUNNEL.y - 1) continue;
    const cf = PV.centreFleuve(jz);
    if (cf !== null && Math.abs(jx - cf) < 2.2) continue;
    const s = 0.8 + hash(jz, jx) * 0.5;
    troncs.push([jx, hh + 0.1 * s, jz, s * 0.8]); sapins.push([jx, hh + 0.45 * s, jz, s]);
  }
  // palmiers sur la plage
  for (let x = 0; x < M; x += 2.6) {
    if (x > PV.PORT.x0 - 1.5 && x < PV.PORT.x1) continue;
    const px = Math.floor(x + hash(x, 1) * 1.2), pz = Math.floor(PV.PLAGE + 0.5 + hash(1, x) * 0.9);
    if (PV.batimentEn(px, pz) || PV.estRoute(px, pz) || PV.batimentEn(px, pz - 1) || PV.estRoute(px, pz - 1)) continue;
    palmiers.push([x + hash(x, 1) * 1.2, 0, PV.PLAGE + 0.5 + hash(1, x) * 0.9, 1, hash(x, 5) * 6]);
  }
  imDecor.troncs = instances(new T.CylinderGeometry(0.03, 0.05, 0.3, 6), mat(0x5a4030), troncs);
  imDecor.feuillus = instances(new T.IcosahedronGeometry(0.27, 1), mat(0xffffff, { flatShading: true }), feuillus, coulF);
  imDecor.sapins = instances(new T.ConeGeometry(0.22, 0.75, 7), mat(new T.Color(0x3a5f38).lerp(new T.Color(0x8fa8a4), PV.neigeSol()).getHex(), { flatShading: true }), sapins);
  g.add(imDecor.troncs, imDecor.feuillus, imDecor.sapins);
  g.add(instances(new T.IcosahedronGeometry(0.16, 0), mat(0x5a8040, { flatShading: true }), buissons));
  g.add(instances(new T.DodecahedronGeometry(0.14, 0), mat(0x9a9a94, { flatShading: true }), rochers));
  g.add(palmeraie(palmiers));
  if (souches.length) {
    g.add(instances(new T.CylinderGeometry(0.06, 0.08, 0.1, 8), mat(0x6a4a30), souches));
    g.add(instances(new T.CylinderGeometry(0.058, 0.058, 0.012, 8), mat(0xd8b880), souches.map(p => [p[0], p[1] * 2 + 0.006, p[2], p[3]])));
  }
  return g;
}
// palmiers : tronc fin et sept palmes allongees qui retombent en eventail
const PALME = (() => {
  const geo = new T.BufferGeometry();
  // feuille en losange allonge, attachee a l'origine, qui s'etire vers +x
  const P = [0, 0, 0, 0.25, 0.02, -0.07, 0.55, -0.06, 0, 0, 0, 0, 0.55, -0.06, 0, 0.25, 0.02, 0.07];
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geo.computeVertexNormals();
  return geo;
})();
function palmeraie(liste) {
  const g = new T.Group();
  const troncs = [];
  const feuilles = new T.InstancedMesh(PALME, mat(0x4a8a3a, { side: T.DoubleSide, flatShading: true }), Math.max(1, liste.length * 7));
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), un = new T.Vector3(1, 1, 1);
  let k = 0;
  for (const p of liste) {
    const s = p[3] || 1;
    troncs.push([p[0], 0.36 * s, p[2], s, p[4]]);
    for (let i = 0; i < 7; i++) {
      e.set(0, p[4] + i * (Math.PI * 2 / 7), -0.35 - (i % 2) * 0.25, 'YXZ');
      q.setFromEuler(e);
      m4.compose(new T.Vector3(p[0], 0.72 * s, p[2]), q, un.clone().multiplyScalar(s));
      feuilles.setMatrixAt(k++, m4);
    }
  }
  feuilles.count = k;
  feuilles.castShadow = true;
  g.add(instances(new T.CylinderGeometry(0.025, 0.04, 0.72, 6), mat(0x8a6040), troncs), feuilles);
  return g;
}
// lampadaires le long des routes (meme regle que le rendu 2D)
function construireLampadaires() {
  const mats = [], tetes = [];
  for (const k of PV.etat().routes) {
    const x = k % M, y = (k / M) | 0;
    if (!PV.enZone(x, y) || (x * 7 + y * 13) % 3 !== 0) continue;
    let n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (PV.estRoute(x + dx, y + dy)) n++;
    if (n >= 3) continue;
    mats.push([x + 0.1, 0.33, y + 0.1, 1]);
    tetes.push([x + 0.1, 0.66, y + 0.1, 1]);
  }
  const g = new T.Group();
  g.add(instances(new T.CylinderGeometry(0.012, 0.016, 0.66, 6), mat(0x4a5058, { metalness: 0.5, roughness: 0.5 }), mats));
  g.add(instances(new T.SphereGeometry(0.04, 8, 6), mat(0xfff2c0, { emissive: 0x806a30 }), tetes));
  return g;
}

// ---------------------------------------------------------------- tunnel, port, iles
function construireTunnel() {
  const g = new T.Group(), x = PV.TUNNEL.x, y = PV.TUNNEL.y;
  const pierre = mat(0x9a948a);
  bloc(g, x - 1.6, y + 0.2, x + 2.6, y + 1, 0, h(34), pierre);
  // arche sombre sur la facade
  const forme = new T.Shape();
  forme.moveTo(-0.36, 0); forme.lineTo(-0.36, 0.3); forme.absarc(0, 0.3, 0.36, Math.PI, 0, true); forme.lineTo(0.36, 0); forme.lineTo(-0.36, 0);
  const arche = new T.Mesh(new T.ShapeGeometry(forme, 16), mat(0x14161a, { roughness: 1 }));
  arche.position.set(x + 0.5, 0.01, y + 1.005); g.add(arche);
  return g;
}
function construirePort() {
  const g = new T.Group();
  const e = PV.etapePort(), quaiOk = e >= 1, grueOk = e >= 2;
  const bois = mat(quaiOk ? 0xa87a48 : 0x7a6e60);
  for (let y = 57; y < 62.6; y += 0.9) for (const x of [28.15, 29.85]) cyl(g, x, y, 0.07, -1, 0.1, mat(quaiOk ? 0x5a3e24 : 0x4a4440), 8);
  for (let y = 56.4; y < 62.8; y += 0.28) {
    const n = Math.round(y * 7);
    if (!quaiOk && (n % 5 === 0 || n % 7 === 0)) continue;
    const p = bloc(g, 28, y, 30, y + 0.24, 0.05, 0.1, bois);
    if (!quaiOk && n % 3 === 0) p.rotation.z = 0.08;
  }
  corps(g, 31, 56.2, 34.4, 57.9, 0, h(22), grueOk ? 0x4a7ac0 : 0x8a8680, 'res', 1);
  toit2(g, 31, 56.2, 34.4, 57.9, h(22), h(10), toitMat(grueOk ? 0xb8443a : 0x5a4e46), 'x');
  const jaune = mat(grueOk ? 0xe0a820 : 0x8a5a30, { metalness: 0.4, roughness: 0.5 });
  bloc(g, 26.6, 57.2, 27.2, 57.8, 0, h(8), mat(0x7a7a7a));
  const mat_ = cyl(g, 26.9, 57.5, 0.05, h(8), h(62), jaune, 8);
  if (!grueOk) mat_.rotation.z = 0.12;
  const fleche = bloc(g, 26.9, 57.46, grueOk ? 29.4 : 28.4, 57.54, h(60), h(63), jaune);
  if (!grueOk) fleche.rotation.z = -0.35;
  return g;
}
// coque pointue a l'avant (+X), cabine a l'arriere : on voit ou il va
let formeCoque = null;
function coque(y0, y1, m, marge) {
  if (!formeCoque) {
    formeCoque = new T.Shape();
    formeCoque.moveTo(-0.46, -0.15); formeCoque.lineTo(0.2, -0.15);
    formeCoque.quadraticCurveTo(0.46, -0.12, 0.62, 0);
    formeCoque.quadraticCurveTo(0.46, 0.12, 0.2, 0.15);
    formeCoque.lineTo(-0.46, 0.15); formeCoque.lineTo(-0.46, -0.15);
  }
  const geo = new T.ExtrudeGeometry(formeCoque, { depth: y1 - y0, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const o = ombres(new T.Mesh(geo, m));
  o.position.y = y0;
  if (marge) o.scale.set(1.01, 1, 1.04);
  return o;
}
function bateau(x, z, angle) {
  const g = new T.Group();
  g.add(coque(-0.05, 0.12, mat(0xa83a2e)));
  g.add(coque(0.12, 0.16, mat(0xf2f0ea), true));
  bloc(g, -0.4, -0.1, -0.05, 0.1, 0.16, 0.36, mat(0xf2f2f0));
  bloc(g, -0.051, -0.08, -0.045, 0.08, 0.26, 0.32, VERRE());
  bloc(g, -0.39, -0.101, -0.06, 0.101, 0.26, 0.32, VERRE());
  bloc(g, -0.42, -0.12, -0.03, 0.12, 0.36, 0.39, mat(0x3a5a8a));
  cyl(g, 0.15, 0, 0.012, 0.16, 0.7, mat(0x555555), 6);
  g.position.set(x, 0, z);
  g.rotation.y = -(angle || 0);
  return g;
}
function construireIle(d) {
  const g = new T.Group(), e = PV.etatIle(d.id);
  const sable = ombres(new T.Mesh(new T.CylinderGeometry(d.r, d.r * 1.25, 0.5, 32), mat(0xd6c69c)));
  sable.position.set(d.x, -0.2, d.y); g.add(sable);
  if (d.terrain) {
    // ile a batir : un plateau d'herbe plat (les batiments se posent dessus),
    // entoure d'une vraie plage de sable qui descend doucement dans l'eau
    g.remove(sable);
    const plage = ombres(new T.Mesh(new T.CylinderGeometry(d.r + 0.95, d.r * 1.25 + 1.05, 0.5, 48), mat(0xe2d2a6)));
    plage.position.set(d.x, -0.27, d.y); plage.receiveShadow = true; g.add(plage);
    const mouille = new T.Mesh(new T.CylinderGeometry(d.r * 1.25 + 1.6, d.r * 1.25 + 1.7, 0.02, 48), mat(0x6fb8c0, { transparent: true, opacity: 0.45, roughness: 0.2 }));
    mouille.position.set(d.x, -0.065, d.y); g.add(mouille);
    for (let k = 0; k < 4; k++) {                             // quelques parasols sur la plage
      const a = d.x * 0.7 + k * 1.7, px = d.x + Math.cos(a) * (d.r + 0.45), pz = d.y + Math.sin(a) * (d.r + 0.45);
      cyl(g, px, pz, 0.012, -0.02, 0.22, mat(0xe8e4dc), 5);
      cone(g, px, pz, 0.16, 0.18, 0.08, mat([0xd9483b, 0x3a7ad0, 0xe8a531, 0x3fa864][k]), 8);
    }
    const plat = ombres(new T.Mesh(new T.CylinderGeometry(d.r - 0.35, d.r - 0.15, 0.06, 40), mat(e.decouverte ? 0x6a8c48 : 0x7a8a6a)));
    plat.position.set(d.x, -0.03, d.y); plat.receiveShadow = true; g.add(plat);
    if (!e.decouverte) {
      const nuage = mat(0xf2f5f8, { roughness: 1, transparent: true, opacity: 0.8 });
      for (let k = 0; k < 9; k++) {
        const a = k / 9 * Math.PI * 2 + d.x;
        const n = sphere(g, d.x + Math.cos(a) * d.r * 0.55, 0.35, d.y + Math.sin(a) * d.r * 0.55, 0.6 + (k % 3) * 0.15, nuage);
        n.scale.y = 0.5; n.castShadow = false;
      }
    } else {
      // ponton d'accostage des navettes, du cote du port
      const ux = 30.9 - d.x, uz = 60.6 - d.y, l = Math.hypot(ux, uz);
      const px = d.x + ux / l * (d.r - 0.1), pz = d.y + uz / l * (d.r - 0.1);
      bloc(g, px - 0.35, pz - 0.35, px + 0.35, pz + 0.35, -0.04, 0.02, mat(0x8a6a48));
    }
    g.add(palmeraie([[d.x - d.r * 0.85, 0, d.y + d.r * 0.3, 1.1, 1], [d.x + d.r * 0.8, 0, d.y - d.r * 0.4, 1.2, 2]]));
    return g;
  }
  const herbe = sphere(g, d.x, 0.04, d.y, d.r * 0.78, mat(e.decouverte ? 0x6f8f4f : 0x7a8a6a), true);
  herbe.scale.y = 0.25;
  if (d.id === 'volcan') {
    cone(g, d.x - 0.9, d.y - 1.1, 1.3, 0, 1.6, mat(0x6a5e56, { flatShading: true }), 9);
    cyl(g, d.x - 0.9, d.y - 1.1, 0.25, 1.5, 1.62, mat(0xd05a2a, { emissive: 0x802a10 }), 12);
  }
  const palm = d.id === 'palmiers' ? [[-1.4, 0.6], [1.5, -0.2], [0.9, 1.2], [-0.4, -1.4]] : [[-1.1, 0.8], [1.2, 0.4]];
  g.add(palmeraie(palm.map(([dx, dz], i) => [d.x + dx * d.r / 2.3, 0, d.y + dz * d.r / 2.8, 1.2, i * 1.3])));
  if (e.decouverte && e.construit) {
    const s = new T.Group();
    if (d.special.id === 'phare') {
      for (let i = 0; i < 6; i++) cyl(s, 0, 0, 0.26 - i * 0.02, i * 0.25, i * 0.25 + 0.25, mat(i % 2 ? 0xc8403a : 0xf4f1ea), 16);
      cyl(s, 0, 0, 0.18, 1.5, 1.72, mat(0xfff3b0, { emissive: 0xa08a30 }), 16);
      cone(s, 0, 0, 0.22, 1.72, 0.3, mat(0x3a3a44), 16);
    } else if (d.special.id === 'hotel') {
      corps(s, -0.9, -0.8, 0.9, 0.4, 0, 1, 0xf2e2c4, 'res', 4);
      toit4(s, -0.9, -0.8, 0.9, 0.4, 1, 0.25, toitMat(0x3f9890));
    } else if (d.special.id === 'eolien') {
      for (const [x, z] of [[-0.9, -0.5], [0.6, -0.9], [0.2, 0.8]]) eolienne(s, x, z, 1.1);
    } else if (d.special.id === 'grotte') {
      cone(s, 0, 0, 1.0, 0, 0.9, mat(0x7a746a, { flatShading: true }), 7);
      const cristal = mat(0x9ad8f0, { emissive: 0x2a6a8a, roughness: 0.2, metalness: 0.3, flatShading: true });
      for (const [x, z, hh, a] of [[0.7, 0.5, 0.7, 0.3], [0.9, 0.1, 0.5, -0.4], [0.5, 0.8, 0.45, 0.6], [-0.2, 0.9, 0.55, -0.2]]) {
        const c = cone(s, x, z, 0.12, 0, hh, cristal, 5); c.rotation.z = a * 0.5;
      }
      bloc(s, 0.1, 0.55, 0.45, 0.85, 0, 0.25, mat(0x5a4632));
    } else if (d.special.id === 'reserve') {
      corps(s, -0.4, -0.3, 0.3, 0.2, 0, 0.35, 0xb88a58, 'res', 1);
      toit2(s, -0.4, -0.3, 0.3, 0.2, 0.35, 0.22, toitMat(0x5a7a3a), 'x');
      for (const [x, z] of [[0.8, 0.6], [-0.7, 0.8], [0.3, 1.1]]) {
        const c = sphere(s, x, 0, z, 0.2, mat(0x5a7a3a, { flatShading: true }), true); c.scale.y = 0.55;
        sphere(s, x + 0.2, 0.05, z, 0.07, mat(0x8a9a5a));
      }
    } else {
      bloc(s, -1.1, -1.1, 1.1, 1.1, 0, 0.13, mat(0xc9bda4));
      bloc(s, -0.9, -0.9, 0.9, 0.9, 0.13, 0.23, mat(0xd8cdb6));
      for (let i = 0; i < 5; i++) cyl(s, -0.72 + i * 0.36, 0.75, 0.06, 0.23, 0.82, mat(0xefe6d2), 12);
      bloc(s, -0.95, -0.95, 0.95, 0.95, 0.82, 0.95, mat(0xd8cdb6));
      sphere(s, 0, 0.95, 0, 0.35, mat(0xd8a838, { metalness: 0.6, roughness: 0.3 }), true);
    }
    s.position.set(d.x, 0.05, d.y);
    g.add(s);
  } else if (!e.decouverte) {
    // brume legere et basse sur l'ile : on devine sa forme sans la voir
    const nuage = mat(0xf2f5f8, { roughness: 1, transparent: true, opacity: 0.8 });
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + d.x;
      const n = sphere(g, d.x + Math.cos(a) * d.r * 0.45, 0.35, d.y + Math.sin(a) * d.r * 0.45, 0.42 + (k % 3) * 0.1, nuage);
      n.scale.y = 0.5; n.castShadow = false;
    }
    const c = sphere(g, d.x, 0.45, d.y, 0.7, nuage);
    c.scale.y = 0.5; c.castShadow = false;
  }
  return g;
}

// ---------------------------------------------------------------- scene
function init(canvas) {
  try {
    // anticrenelage toujours actif : sans lui, les aretes des batiments et la
    // grille des fenetres crenelent et scintillent (effet « pixel »). Sur les
    // telephones et tablettes (puces a tuiles) le MSAA ne coute presque rien ;
    // la resolution, elle, est plafonnee selon la qualite (voir QUALITES).
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { return false; }
  renderer.outputEncoding = T.sRGBEncoding;
  // pas de verification des shaders a chaque compilation : elle bloque le
  // processeur (surtout au lancement) et ne sert qu'en developpement
  renderer.debug.checkShaderErrors = /debug/.test(location.search);
  // ACES adoucit les hautes lumieres (pas de blanc brule) ; expose un peu plus
  // fort pour garder une image claire et pastel
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;
  // le decor est fixe : les ombres ne sont recalculees que quand la ville change
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene = new T.Scene();
  lueursFeu = [0, 1].map(() => { const l = new T.PointLight(0xff7a20, 0, 3.5); scene.add(l); return l; });
  scene.background = new T.Color(0xa8d4ec);
  // legere brume de profondeur (la camera est a 500 unites de la ville) : le
  // haut de l'ecran, plus loin, se voile un peu de bleu ciel, comme en plein air
  scene.fog = new T.Fog(0xa8d4ec, 470, 1250);
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  // lumiere : ciel + soleil qui vient du haut a gauche de l'ecran
  // (le ciel eclaire fort et le sol renvoie une lumiere verte chaude : les faces
  // a l'ombre restent claires et colorees, rien ne tombe dans le noir)
  ciel = new T.HemisphereLight(0xe2eefa, 0x8a9468, 1.0);
  scene.add(ciel);
  soleil = new T.DirectionalLight(0xfff0d8, 1.7);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(4096, 4096);
  const sc = soleil.shadow.camera;
  sc.left = -66; sc.right = 66; sc.top = 66; sc.bottom = -66; sc.near = 1; sc.far = 300;
  // ombres floues (VSM) : bords doux, flou calcule seulement quand la ville change
  soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.02;
  soleil.shadow.radius = 5; soleil.shadow.blurSamples = 8;
  const cx = (PV.ZONE.min + PV.ZONE.xmax) / 2;
  soleil.position.set(cx - 60, 90, 32 + 45);
  soleil.target.position.set(cx, 0, 32);
  ciel.layers.enableAll(); soleil.layers.enableAll(); soleil.shadow.camera.layers.enableAll();
  scene.add(soleil, soleil.target);
  // eau
  const eau = new T.Mesh(new T.PlaneGeometry(600, 400), mat(0x2d6a86, { roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.88 }));
  eau.rotation.x = -Math.PI / 2; eau.position.set(32, -0.07, PV.MER + 200);
  scene.add(eau);
  const ecume = new T.Mesh(new T.PlaneGeometry(200, 0.18), mat(0xf4f6f8, { transparent: true, opacity: 0.7 }));
  ecume.rotation.x = -Math.PI / 2; ecume.position.set(32, -0.05, PV.MER + 0.05);
  scene.add(ecume);
  scene.add(construireTerrain());
  // sol texture de la ville
  solCanvas = document.createElement('canvas');
  solCanvas.width = (SOLX1 - SOLX0) * PT; solCanvas.height = (SOLZ1 - SOLZ0) * PT;
  solTex = new T.CanvasTexture(solCanvas);
  solTex.encoding = T.sRGBEncoding;
  solTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const sol = new T.Mesh(new T.PlaneGeometry(SOLX1 - SOLX0, SOLZ1 - SOLZ0), new T.MeshStandardMaterial({ map: solTex, roughness: 1 }));
  sol.rotation.x = -Math.PI / 2;
  sol.position.set((SOLX0 + SOLX1) / 2, 0.004, (SOLZ0 + SOLZ1) / 2);
  sol.receiveShadow = true;
  scene.add(sol);
  for (const nom of ['bats', 'lots', 'decor', 'lampes', 'littoral', 'vehicules', 'fantome', 'lignes', 'humain']) { groupes[nom] = new T.Group(); scene.add(groupes[nom]); }
  if (H3) { C_JOUR.soleil.set(0xffe2bc); C_JOUR.ciel.set(0xf0e6dc); renderer.toneMappingExposure = 1.05; }
  scene.add(fusionner(construireLigneRegionale()));
  groupes.decor.add(new T.Group());
  scene.add(construireTunnel());
  pret = true;
  return true;
}
// Qualite graphique : 'haute' (ombres floues fines, haute resolution), 'moyenne'
// (ombres floues plus grossieres), 'basse' (sans ombres). Jamais sous un pixel
// d'image par pixel CSS : une image agrandie par le navigateur fait « pixel ».
// (ombres VSM : une seule lecture de texture par pixel, moins que PCF)
const QUALITES = {
  haute: { ombres: T.VSMShadowMap, carte: 4096, flou: 5, echant: 8, ratio: 1.5, actives: true },
  moyenne: { ombres: T.VSMShadowMap, carte: 2048, flou: 3, echant: 6, ratio: 1, actives: true },
  basse: { ombres: T.VSMShadowMap, carte: 1024, flou: 2, echant: 4, ratio: 1, actives: false }
};
let qualite = 'haute', dim = [800, 600, 1];
function regler(nom) {
  if (!QUALITES[nom] || !pret) return;
  if (qualite !== nom) humainSale = true;
  qualite = nom;
  const q = QUALITES[nom];
  renderer.shadowMap.enabled = q.actives;
  renderer.shadowMap.type = q.ombres;
  soleil.shadow.radius = q.flou; soleil.shadow.blurSamples = q.echant;     // flou : rayon (texels), echantillons
  if (soleil.shadow.mapSize.x !== q.carte) {
    soleil.shadow.mapSize.set(q.carte, q.carte);
    if (soleil.shadow.map) { soleil.shadow.map.dispose(); soleil.shadow.map = null; }
    if (soleil.shadow.mapPass) { soleil.shadow.mapPass.dispose(); soleil.shadow.mapPass = null; }   // tampon du flou
  }
  // les materiaux doivent etre recompiles quand le type d'ombre change
  scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
  redim(...dim);
  ombresAJour();
}
// Resolution adaptative : sur une petite carte graphique, colorier tous les
// pixels de la scene coute le plus cher (une ville vide y tourne a 10 images/s,
// a 35 avec 4 fois moins de pixels). On calcule alors la 3D en plus petit
// (echelle < 1) et le navigateur l'agrandit a l'ecran ; menus et textes restent nets.
let echelleRendu = 1;
function echelle(v) {
  if (v === undefined) return echelleRendu;
  v = Math.max(0.5, Math.min(1, v));
  if (Math.abs(v - echelleRendu) < 0.01) return echelleRendu;
  echelleRendu = v;
  redim(...dim);
  return echelleRendu;
}
function redim(W, H, DPR) {
  dim = [W, H, DPR];
  if (!pret) return;
  renderer.setPixelRatio(Math.min(DPR, QUALITES[qualite].ratio) * echelleRendu);   // au-dela, gain invisible et cout eleve
  renderer.setSize(W, H, false);
}

// ombres : recalcul seulement quand la ville change (et un peu pendant les chantiers)
let chantiersEnCours = false, dernierRecalcul = 0;
const cible3 = { x: 32, z: 32 };
const ombresAJour = () => { fixeSale = 'ombres'; if (renderer) renderer.shadowMap.needsUpdate = true; };
// met a jour ce qui a change depuis la derniere image (batiments, routes, terrains...)
const suivis = new Map();                       // batiment -> { sig, groupe }
// ---------------------------------------------------------------- lots de batiments
// Chaque batiment est deja fusionne en quelques maillages, mais une grande
// ville en compte des centaines : autant d'appels de dessin, ce qui ralentit
// les petits appareils. On regroupe donc les pieces fixes et opaques des
// batiments par quartier de 8 x 8 cases, un maillage par materiau : la meme
// geometrie, les memes materiaux, la meme image.
// Le groupe de chaque batiment reste dans la scene, ses pieces fixes cachees :
// il sert au clic et au cadre de selection. Un batiment estompe, teinte ou en
// chantier sort de son lot (ses propres pieces reapparaissent).
let lotsActifs = true;                             // (diagnostic : comparer avec et sans)
const LOT = 16, lots = new Map();                  // cle de quartier -> { groupe, sale }
const lN = new T.Matrix3();
const cleLot = b => Math.floor(b.x / LOT) + ',' + Math.floor(b.y / LOT);
function lotSale(cle) {
  if (cle === undefined) return;
  let l = lots.get(cle);
  if (!l) { l = { groupe: new T.Group(), sale: true }; lots.set(cle, l); groupes.lots.add(l.groupe); }
  l.sale = true;
}
// pieces qui peuvent entrer dans un lot : fixes, opaques, un seul materiau
function piecesFixes(g) {
  const l = [];
  g.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.material.transparent) return;
    if (!o.geometry.attributes.position || !o.geometry.attributes.normal) return;
    for (let p = o; p && p !== g; p = p.parent) if (bouge(p) || p.userData.monte) return;
    l.push(o);
  });
  return l;
}
function construireLot(cle, l) {
  vider(l.groupe);
  l.sale = false;
  const paquets = new Map();
  for (const s of suivis.values()) {
    if (!s.inclus || s.lotCle !== cle) continue;
    s.plages = []; s.masque = false;
    s.groupe.updateMatrixWorld(true);
    for (const m of s.fixes) {
      const g = m.geometry, a = g.attributes;
      const k = m.material.uuid + '|' + m.castShadow + m.receiveShadow + '|' + m.renderOrder + '|' + !!a.uv + !!a.color;
      (paquets.get(k) || paquets.set(k, []).get(k)).push([m, s]);
    }
  }
  for (const liste of paquets.values()) {
    const m0 = liste[0][0], a0 = m0.geometry.attributes;
    const n = liste.reduce((t, [m]) => t + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count), 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = a0.uv ? new Float32Array(n * 2) : null, coul = a0.color ? new Float32Array(n * 3) : null;
    const attrPos = new T.BufferAttribute(pos, 3);
    let k = 0;
    for (const [m, s] of liste) {
      const g = m.geometry, idx = g.index, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv, C = g.attributes.color;
      const cpt = idx ? idx.count : g.attributes.position.count, e = m.matrixWorld.elements;
      lN.getNormalMatrix(m.matrixWorld);
      const q = lN.elements;
      s.plages.push({ attr: attrPos, debut: k, n: cpt, copie: null });
      for (let t = 0; t < cpt; t++, k++) {
        const j = idx ? idx.getX(t) : t, x = P[j * 3], y = P[j * 3 + 1], z = P[j * 3 + 2];
        pos[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const nx = N[j * 3], ny = N[j * 3 + 1], nz = N[j * 3 + 2];
        const ax = q[0] * nx + q[3] * ny + q[6] * nz, ay = q[1] * nx + q[4] * ny + q[7] * nz, az = q[2] * nx + q[5] * ny + q[8] * nz;
        const ln = Math.hypot(ax, ay, az) || 1;
        nor[k * 3] = ax / ln; nor[k * 3 + 1] = ay / ln; nor[k * 3 + 2] = az / ln;
        if (uv) { uv[k * 2] = U.getX(j); uv[k * 2 + 1] = U.getY(j); }
        if (coul) { coul[k * 3] = C.getX(j); coul[k * 3 + 1] = C.getY(j); coul[k * 3 + 2] = C.getZ(j); }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', attrPos);
    geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    if (uv) geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (coul) geo.setAttribute('color', new T.BufferAttribute(coul, 3));
    geo.computeBoundingSphere();
    const mesh = new T.Mesh(geo, m0.material);
    mesh.castShadow = m0.castShadow; mesh.receiveShadow = m0.receiveShadow; mesh.renderOrder = m0.renderOrder;
    mesh.matrixAutoUpdate = false;
    l.groupe.add(mesh);
  }
}
// sortir un batiment de son lot sans le refaire : ses sommets sont ramenes a un
// point (triangles vides) et remis ensuite tels quels
function masquer(s, oui) {
  fixeSale = 'masquer';
  s.masque = oui;
  for (const p of s.plages) {
    const arr = p.attr.array, a = p.debut * 3, b = (p.debut + p.n) * 3;
    if (oui) { p.copie = arr.slice(a, b); arr.fill(0, a, b); }
    else if (p.copie) { arr.set(p.copie, a); p.copie = null; }
    p.attr.needsUpdate = true;
  }
}
// Pieces qui tournent (ventilateurs des toits, pales...) des batiments d'un
// lot : une instance par piece, un appel de dessin par sorte de piece. Un
// batiment sorti de son lot (estompe, teinte) les montre lui-meme.
const tournants = new Map();                     // geometrie|materiau -> { im, cap, ombre, recoit, liste }
function dessinerTournants() {
  for (const t of tournants.values()) t.liste.length = 0;
  for (const s of suivis.values()) {
    if (!s.rotors || !s.rotors.length) continue;
    if (!s.tournants) { s.tournants = []; for (const r of s.rotors) r.traverse(m => { if (m.isMesh && !Array.isArray(m.material)) s.tournants.push(m); }); }
    const dansLot = !!s.inclus && !s.masque;
    if (dansLot) for (const r of s.rotors) r.updateMatrixWorld(true);
    for (const m of s.tournants) {
      m.visible = !dansLot;
      if (!dansLot) continue;
      let k = m.userData.cleT;
      if (!k) { const ge = m.geometry; k = m.userData.cleT = (ge.parameters ? ge.type + JSON.stringify(ge.parameters) : ge.uuid) + '|' + m.material.uuid + '|' + m.castShadow + m.receiveShadow; }
      let t = tournants.get(k);
      if (!t) { t = { geo: m.geometry, mat: m.material, ombre: m.castShadow, recoit: m.receiveShadow, im: null, cap: 0, liste: [] }; tournants.set(k, t); }
      t.liste.push(m);
    }
  }
  for (const [k, t] of tournants) {
    const n = t.liste.length;
    if (!n) { if (t.im) { groupes.lots.remove(t.im); t.im.dispose(); } tournants.delete(k); continue; }
    if (n > t.cap) {
      if (t.im) { groupes.lots.remove(t.im); t.im.dispose(); }
      t.cap = Math.max(8, 1 << Math.ceil(Math.log2(n)));
      t.im = new T.InstancedMesh(t.geo, t.mat, t.cap);
      t.im.castShadow = t.ombre; t.im.receiveShadow = t.recoit;
      t.im.frustumCulled = false;
      groupes.lots.add(t.im);
    }
    if (!t.im) continue;
    for (let i = 0; i < n; i++) t.im.setMatrixAt(i, t.liste[i].matrixWorld);
    t.im.count = n;
    t.im.instanceMatrix.needsUpdate = true;
  }
}
// a chaque image : les quartiers a refaire, puis qui est masque dans son lot
// (estompe devant la case visee, teinte par une vue, chantier hors lot)
function majLots() {
  for (const [b, s] of suivis) {
    if (s.fixes) continue;
    s.fixes = piecesFixes(s.groupe); s.lotCle = cleLot(b); s.inclus = !(b.niv < 1 && b.chantier);
    s.plages = []; s.masque = false; s.vis = undefined;
    if (s.inclus) lotSale(s.lotCle);
  }
  let refaits = 0;
  for (const [cle, l] of lots) if (l.sale) { construireLot(cle, l); refaits++; }
  if (refaits) ombresAJour();
  for (const s of suivis.values()) {
    const g = s.groupe;
    if (s.inclus) {
      const voulu = lotsActifs && !estompes.has(g) && (g.userData.teinte === undefined || g.userData.teinte === null);
      if (s.masque === voulu) masquer(s, !voulu);
    }
    const vis = !s.inclus || s.masque;
    if (s.vis !== vis) { s.vis = vis; for (const m of s.fixes) m.visible = vis; }
  }
}
let sigDecor = '', sigLittoral = '', sigCoupes = -1;
// empreinte des positions des batiments (sans fabriquer de longue chaine a chaque image)
function positionsBats(S) {
  let h = 0;
  for (const b of S.bats) h = (h * 31 + b.x * 97 + b.y * 89 + 7) | 0;
  return h;
}
function synchroniser() {
  const S = PV.etat();
  chantiersEnCours = false;
  // sol et lampadaires : quand routes ou terrains changent
  const sSol = S.routes.length + '|' + S.terrains.join(',') + '|' + PV.etat().routes.slice(-3).join(',') + '|' + PV.versionRoutes() + '|' + PV.etapeSaison();
  // relief (bords, montagnes) : couleurs de la saison
  if (terrainMesh && sigTerrain !== PV.etapeSaison()) { sigTerrain = PV.etapeSaison(); majSaisonRelief(); colorierTerrain(terrainMesh.geometry); }
  if (sSol !== solSig) {
    solSig = sSol;
    peindreSol();
    ombresAJour();
    vider(groupes.lampes);
    groupes.lampes.add(fusionner(construireLampadaires()));
    groupes.lampes.add(fusionner(construirePonts()));
  }
  // batiments
  const vus = new Set();
  for (const b of S.bats) {
    vus.add(b);
    const n = PV.taille(b);
    const sig = b.id + '|' + b.niv + '|' + (b.niv < 1 && b.chantier ? 'c' : '') + '|' + b.x + ',' + b.y
      + (b.id === 'decharge' ? '|' + Math.floor((b.rempli || 0) / (PV.DEF.decharge.stockage * PV.EQ.services.multNiveau(Math.max(1, b.niv))) * 8) : '')
      + (b.solaireToit ? '|toit' : '') + (b.id === 'cimetiere' && b.niv >= 1 ? '|' + Math.floor((b.tombes || 0) / Math.max(1, PV.placesCimetiere(b)) * 6) : '');
    let s = suivis.get(b);
    if (!s || s.sig !== sig) {
      if (s) { groupes.bats.remove(s.groupe); vider(s.groupe); lotSale(s.lotCle); }
      const g = new T.Group();
      if (b.niv < 1 && b.chantier) chantier(g, n);
      else { parcelle(g, b.id, n); notesCorps = HUMAIN ? [] : null; modele(g, b.id, b, Math.max(1, Math.min(5, b.niv)), n); fusionner(g); }
      const notes = notesCorps; notesCorps = null; humainSale = true;
      g.position.set(b.x, 0, b.y);
      g.userData.bat = b;
      groupes.bats.add(g);
      ombresAJour();
      estompes.delete(s && s.groupe);
      s = { sig, groupe: g, rotors: [], notes };
      g.traverse(o => { if (o.userData.rotor || o.userData.tourneY || o.userData.tourneZ) s.rotors.push(o); });
      suivis.set(b, s);
    }
    // chantier : le batiment monte avec l'avancement
    if (b.niv < 1 && b.chantier) {
      const p = Math.min(1, (Date.now() - b.chantier.debut) / (b.chantier.fin - b.chantier.debut));
      s.groupe.traverse(o => {
        if (o.userData.monte) { const hh = 0.1 + p * (n > 1 ? 1.1 : 0.7); o.scale.y = hh; o.position.y = 0.08 + hh / 2; }
      });
      chantiersEnCours = true;
    }
  }
  for (const [b, s] of suivis) if (!vus.has(b)) { groupes.bats.remove(s.groupe); vider(s.groupe); lotSale(s.lotCle); suivis.delete(b); ombresAJour(); humainSale = true; }
  if (HUMAIN && humainSale) { humainSale = false; construireHumain(); ombresAJour(); }
  // decor : quand l'occupation change
  // lignes electriques du joueur : quand elles changent
  const sLig = PV.versionLignes() + '|' + Object.keys(S.lignes || {}).length + '|' + S.bats.length + '|' + (Object.keys(S.lignes || {}).length ? S.bats.reduce((h, b) => (h * 31 + b.x * 97 + b.y) | 0, 7) : 0);   // (un batiment deplace sur ou hors d'une ligne)   // (un batiment pose sur une ligne la cache)
  if (sLig !== sigLignes) {
    sigLignes = sLig;
    vider(groupes.lignes);
    groupes.lignes.add(fusionner(construireLignes()));
    ombresAJour();
  }
  const sDec = S.bats.length + '|' + S.routes.length + '|' + PV.versionRoutes() + '|' + positionsBats(S) + '|' + PV.etapeSaison();
  if (sDec !== sigDecor) {
    sigDecor = sDec;
    vider(groupes.decor);
    groupes.decor.add(fusionner(construireDecor()));
    sigCoupes = -1;
    ombresAJour();
  }
  if (PV.versionBois() !== sigCoupes) {
    sigCoupes = PV.versionBois();
    if (appliquerCoupes()) ombresAJour();
  }
  // port et iles : quand leur etat change
  // (l'etat des iles sans les horaires : le decalage du temps ne reconstruit rien)
  const sLit = PV.etapePort() + '|' + PV.ILES.map(d => { const e = PV.etatIle(d.id); return [+!!e.decouverte, +!!e.construit, +!!e.exploFin].join(''); }).join(',');
  if (sLit !== sigLittoral) {
    sigLittoral = sLit;
    const bat = groupes.littoral.userData.bateau;
    if (bat && bat.parent) bat.parent.remove(bat);   // le bateau est garde
    vider(groupes.littoral);
    groupes.littoral.add(fusionner(construirePort()));
    for (const d of PV.ILES) groupes.littoral.add(fusionner(construireIle(d)));
    rotorsLittoral = [];
    groupes.littoral.traverse(o => { if (o.userData.rotor) rotorsLittoral.push(o); });
    ombresAJour();
  }
  // le bateau : un seul objet, deplace a chaque image (a quai, en expedition ou
  // envoye par le joueur). Il est remis dans la scene si le littoral a ete reconstruit.
  let o = groupes.littoral.userData.bateau;
  if (PV.portRenove()) {
    if (!o) o = groupes.littoral.userData.bateau = bateau(0, 0);
    if (o.parent !== groupes.littoral) groupes.littoral.add(o);
    const b = PV.positionBateau(), t = performance.now() / 1000;
    o.position.set(b.x, 0.012 * Math.sin(t * 1.6) - 0.006, b.z);
    o.rotation.x = 0.035 * Math.sin(t * 1.1);
    o.rotation.z = 0.025 * Math.sin(t * 1.3 + 1);
    o.rotation.y = -b.angle;
  } else if (o && o.parent) o.parent.remove(o);
}

// vehicules et pietons : positions calculees par main.js a chaque image
const flotte = new Map();                       // agent -> repere (position, caisse)
let pietonsIM = null, pietonsAffiches = [];
// Les vehicules sont dessines en instances : un maillage par piece de modele
// (caisse, vitres, roues...) pour toute la circulation, au lieu de 4 ou 5
// appels de dessin par voiture. La couleur de la carrosserie passe par la
// couleur d'instance (le modele est fabrique en blanc : meme rendu).
// Chaque vehicule garde un petit repere hors scene (position, caisse qui
// bouge sur sa suspension) qui sert au calcul et au clic.
const instVeh = new Map(), mI = new T.Matrix4(), mI2 = new T.Matrix4(), cI = new T.Color();
const cleInst = v => v.modele === 'scooter' ? 'scooter|' + v.col : v.modele;   // (le pilote du scooter garde sa tenue)
function modeleInstancie(v) {
  const cle = cleInst(v);
  let mo = instVeh.get(cle);
  if (mo) return mo;
  const tpl = vehicule(v.modele, v.modele === 'scooter' ? v.col : 0xffffff), caisse = tpl.userData.caisse;
  const peinture = mat(0xffffff, finition(mat(0xffffff, { roughness: 0.35, metalness: 0.4 })));
  tpl.updateMatrixWorld(true);
  const invC = new T.Matrix4().copy(caisse.matrixWorld).invert();
  mo = { parts: [], liste: [] };
  tpl.traverse(o => {
    if (!o.isMesh) return;
    let dansCaisse = false;
    for (let p = o.parent; p; p = p.parent) if (p === caisse) dansCaisse = true;
    const local = dansCaisse ? new T.Matrix4().multiplyMatrices(invC, o.matrixWorld) : o.matrixWorld.clone();
    mo.parts.push({ geo: o.geometry, mat: o.material, local, dansCaisse, teinte: v.modele !== 'scooter' && o.material === peinture, im: null, cap: 0 });
  });
  instVeh.set(cle, mo);
  return mo;
}
function dessinerVehicules() {
  for (const mo of instVeh.values()) {
    const n = mo.liste.length;
    for (const p of mo.parts) {
      if (n > p.cap) {
        if (p.im) { groupes.vehicules.remove(p.im); p.im.dispose(); }
        p.cap = Math.max(16, 1 << Math.ceil(Math.log2(n)));
        p.im = new T.InstancedMesh(p.geo, p.mat, p.cap);
        p.im.castShadow = p.im.receiveShadow = false;
        p.im.frustumCulled = false;                  // (les instances sont partout dans la ville)
        groupes.vehicules.add(p.im);
      }
      if (!p.im) continue;
      for (let i = 0; i < n; i++) {
        const o = mo.liste[i];
        mI.copy(o.matrix);
        if (p.dansCaisse) mI.multiply(o.userData.caisse.matrix);
        p.im.setMatrixAt(i, mI.multiply(p.local));
        if (p.teinte) p.im.setColorAt(i, cI.setHex(o.userData.col));
      }
      p.im.count = n;
      p.im.instanceMatrix.needsUpdate = true;
      if (p.im.instanceColor) p.im.instanceColor.needsUpdate = true;
    }
    mo.liste.length = 0;
  }
}
function majCirculation(voitures, pietons) {
  const vus = new Set();
  for (const { v, p } of voitures) {
    vus.add(v);
    let o = flotte.get(v);
    if (!o || o.userData.cle !== cleInst(v) || o.userData.col !== v.col) {
      o = new T.Group(); o.add(new T.Group());
      o.userData = { agent: v, cle: cleInst(v), col: v.col, caisse: o.children[0] };
      flotte.set(v, o);
    }
    o.visible = p.visible !== false;
    const tv = performance.now() / 1000;
    o.position.set(p.x, 0, p.y);
    if (o.userData.caisse) { o.userData.caisse.position.y = 0.004 * Math.sin(tv * 13 + (v.k || 0)); o.userData.caisse.rotation.x = 0.012 * Math.sin(tv * 7 + (v.k || 0)); }
    o.rotation.y = p.angle !== undefined ? -p.angle : p.axe === 'x' ? (p.sens > 0 ? 0 : Math.PI) : (p.sens > 0 ? -Math.PI / 2 : Math.PI / 2);
    if (v.accident > 0) o.rotation.y += 0.55 * (((v.id || 1) % 2) ? 1 : -1);   // accidentee : de travers
    if (!o.visible) continue;
    o.updateMatrix(); o.userData.caisse.updateMatrix();
    modeleInstancie(v).liste.push(o);
  }
  for (const v of flotte.keys()) if (!vus.has(v)) flotte.delete(v);
  dessinerVehicules();
  const MAXP = 160;
  if (!pietonsIM) {
    pietonsIM = new T.InstancedMesh(new T.CapsuleGeometry(0.03, 0.085, 3, 6), mat(0xffffff), MAXP);
    pietonsIM.castShadow = false; pietonsIM.frustumCulled = false;
    pietonsTetes = new T.InstancedMesh(new T.SphereGeometry(0.026, 8, 6), mat(0xffffff), MAXP);
    pietonsTetes.castShadow = false; pietonsTetes.frustumCulled = false;
    scene.add(pietonsIM, pietonsTetes);
  }
  const m4 = new T.Matrix4(), cP = new T.Color(), t = performance.now() / 1000;
  const tenues = [0xc84a4a, 0x3a78c0, 0xe0a030, 0x4f9a4a, 0x8a5ac0, 0xe8e8e2, 0xd88aa0, 0x3a414c];
  const peaux = [0xf2d0b0, 0xc8946a, 0x8a5a3a, 0xf0c8a0];
  pietonsAffiches = pietons.slice(0, MAXP);
  pietonsAffiches.forEach(({ q, p }, i) => {
    const s = q.enfant ? 0.68 : 1, assis = p.pose === 'assis', nage = p.pose === 'nage';
    const ph = t * 9 + q.id, sauts = p.marche !== false ? Math.abs(Math.sin(ph)) * 0.01 : 0;
    const hc = (0.145 * s) * (assis ? 0.62 : 1), y0 = (assis ? 0.035 : 0) + sauts;
    _he.set(0, -(p.angle || 0), p.marche !== false ? Math.sin(ph) * 0.1 : 0, 'YXZ');
    _hq.setFromEuler(_he);
    if (nage) m4.compose(_hp.set(p.x, -1, p.y), _hq, _hs.set(0, 0, 0));
    else m4.compose(_hp.set(p.x, y0 + hc / 2, p.y), _hq, _hs.set(s, s * (assis ? 0.62 : 1), s));
    pietonsIM.setMatrixAt(i, m4);
    pietonsIM.setColorAt(i, cP.setHex(tenues[q.id % tenues.length]));
    m4.compose(_hp.set(p.x, nage ? 0.035 : y0 + hc + 0.022 * s, p.y), _hq, _hs.set(s, s, s));
    pietonsTetes.setMatrixAt(i, m4);
    pietonsTetes.setColorAt(i, cP.setHex(peaux[q.id % 4]));
  });
  pietonsIM.count = pietonsTetes.count = pietonsAffiches.length;
  for (const im of [pietonsIM, pietonsTetes]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
}
let pietonsTetes = null;

// bucherons : petit bonhomme (chemise a carreaux rouge, bonnet), hache a
// l'epaule en marchant, qui frappe le tronc pendant la coupe, buches au retour
const equipe = [];
function bucheronMesh() {
  const g = new T.Group();
  const jambes = mat(0x3a4a6a), peau = mat(0xe8b890), chemise = mat(0xc03a2e), bonnet = mat(0x2e6a3a);
  bloc(g, -0.03, -0.035, 0.03, 0.035, 0, 0.1, jambes);
  bloc(g, -0.038, -0.045, 0.038, 0.045, 0.1, 0.2, chemise);
  sphere(g, 0, 0.235, 0, 0.034, peau);
  sphere(g, 0, 0.245, 0, 0.036, bonnet, true);
  const hache = new T.Group();
  bloc(hache, -0.006, -0.006, 0.006, 0.006, 0, 0.16, mat(0x7a5230));
  bloc(hache, -0.004, 0, 0.004, 0.045, 0.12, 0.165, mat(0xb8bec6, { metalness: 0.6, roughness: 0.35 }));
  hache.position.set(0.02, 0.17, 0.05);
  g.add(hache);
  const charge = new T.Group();
  for (let i = 0; i < 3; i++) { const o = cyl(charge, 0, (i - 1) * 0.03, 0.018, 0, 0.12, mat(0xb88a58), 6); o.rotation.z = Math.PI / 2; o.position.y = 0.205 + (i % 2) * 0.02; }
  g.add(charge);
  // pieces fusionnees ; la hache et les buches restent a part (elles bougent, apparaissent)
  fusionner(hache); fusionner(charge);
  hache.userData.garder = charge.userData.garder = true;
  fusionner(g);
  g.userData = { hache, charge };
  g.scale.setScalar(1.25);                     // un peu plus grand qu'un passant : on le repere
  return g;
}
// Une troupe d'objets identiques (bucherons...) dessinee en instances : chaque
// objet reste un groupe hors scene qu'on anime comme avant ; a chaque image, la
// position de chacune de ses pieces visibles part dans le maillage instancie de
// la piece. Un appel de dessin par piece pour toute la troupe.
function troupe(modele) {
  const pieces = [];
  modele.traverse(o => { if (o.isMesh) pieces.push({ geo: o.geometry, mat: o.material, ombre: o.castShadow, recoit: o.receiveShadow, im: null, cap: 0 }); });
  return { pieces, dessiner(objets) {
    const listes = objets.map(o => {
      if (!o.userData.pieces) { o.userData.pieces = []; o.traverse(m => { if (m.isMesh) o.userData.pieces.push(m); }); }
      if (o.visible) o.updateMatrixWorld(true);
      return o.userData.pieces;
    });
    const visible = (m, o) => { for (let p = m; p; p = p.parent) { if (!p.visible) return false; if (p === o) return true; } return true; };
    this.pieces.forEach((p, j) => {
      let n = 0;
      if (objets.length > p.cap) {
        if (p.im) { groupes.vehicules.remove(p.im); p.im.dispose(); }
        p.cap = Math.max(16, 1 << Math.ceil(Math.log2(objets.length)));
        p.im = new T.InstancedMesh(p.geo, p.mat, p.cap);
        p.im.castShadow = p.ombre; p.im.receiveShadow = p.recoit;
        p.im.frustumCulled = false;
        groupes.vehicules.add(p.im);
      }
      if (!p.im) return;
      objets.forEach((o, i) => { const m = listes[i][j]; if (m && o.visible && visible(m, o)) p.im.setMatrixAt(n++, m.matrixWorld); });
      p.im.count = n;
      p.im.instanceMatrix.needsUpdate = true;
    });
  } };
}
let troupeBucherons = null;
let horloge = 0;
function majBucherons(liste, t) {
  horloge = t;
  while (equipe.length < liste.length) { const o = bucheronMesh(); o.userData.bucheron = equipe.length; equipe.push(o); }
  equipe.forEach((o, i) => {
    const w = liste[i];
    o.visible = !!w;
    if (!w) return;
    o.position.set(w.x, w.etat === 'va' || w.etat === 'retour' ? Math.abs(Math.sin(t * 9 + i)) * 0.012 : 0, w.y);
    const u = o.userData;
    u.charge.visible = w.etat === 'retour' && w.porte > 0;
    if (w.etat === 'coupe') {
      // face au tronc, la hache frappe regulierement
      o.rotation.y = -w.dir;
      u.hache.visible = true;
      u.hache.rotation.set(0, 0, -1.9 + Math.abs(Math.sin(t * 5)) * 1.6);
      u.hache.position.set(0.03, 0.17, 0);
    } else {
      o.rotation.y = -w.dir;
      u.hache.visible = !u.charge.visible;
      u.hache.rotation.set(0.35, 0, -0.3);
      u.hache.position.set(0.0, 0.14, 0.05);
    }
  });
  if (!troupeBucherons && equipe.length) troupeBucherons = troupe(bucheronMesh());
  if (troupeBucherons) troupeBucherons.dessiner(equipe);
}

// batiment fantome pendant la pose
let fantomeId = null, fantomeOk = null;
function fantome(id, x, y, ok) {
  if (!id) { groupes.fantome.clear(); fantomeId = null; return; }
  if (id !== fantomeId || ok !== fantomeOk) {
    groupes.fantome.clear();
    const g = new T.Group();
    modele(g, id, { id, x: 3, y: 5, niv: 1 }, 1, PV.DEF[id].size);
    const verre = new T.MeshStandardMaterial({ color: ok ? 0x6fe08a : 0xe06a5a, transparent: true, opacity: 0.55, roughness: 0.6 });
    g.traverse(o => { if (o.isMesh) { o.material = verre; o.castShadow = false; } });
    groupes.fantome.add(g);
    fantomeId = id; fantomeOk = ok;
  }
  groupes.fantome.position.set(x, 0, y);
}

// ---------------------------------------------------------------- vignettes
// Photo d'un batiment seul (menu de construction, fiche, annonces) : meme
// angle et meme lumiere que la ville. Un petit moteur a part, images en cache.
let rendVignette = null, sceneVignette = null, camVignette = null;
const vignettes = new Map();
function apercu(id, niv, taille) {
  taille = taille || 96;
  const dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(taille * dpr);
  const cle = id + '|' + niv + '|' + px;
  if (vignettes.has(cle)) return vignettes.get(cle);
  if (!rendVignette) {
    rendVignette = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    rendVignette.debug.checkShaderErrors = false;
    rendVignette.outputEncoding = T.sRGBEncoding;
    // meme lumiere que la ville : douce et chaude
    rendVignette.toneMapping = T.ACESFilmicToneMapping;
    rendVignette.toneMappingExposure = 1.0;
    sceneVignette = new T.Scene();
    sceneVignette.add(new T.HemisphereLight(0xe2eefa, 0x8a9468, 1.05));
    const l = new T.DirectionalLight(0xfff0d8, 1.7);
    l.position.set(-6, 9, 4.5);
    sceneVignette.add(l);
    camVignette = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  }
  rendVignette.setSize(px, px, false);
  const g = new T.Group();
  const n = PV.DEF[id].size;
  parcelle(g, id, n);
  modele(g, id, { id, x: 3, y: 5, niv: niv || 1 }, Math.max(1, Math.min(5, niv || 1)), n);
  sceneVignette.add(g);
  // cadrage : on projette la boite englobante dans le repere de la camera
  const boite = new T.Box3().setFromObject(g), centre = boite.getCenter(new T.Vector3());
  camVignette.position.set(centre.x + 30 * 0.612372, centre.y + 30 * 0.5, centre.z + 30 * 0.612372);
  camVignette.lookAt(centre);
  camVignette.updateMatrixWorld();
  const inv = camVignette.matrixWorldInverse;
  let mx = 0, my = 0;
  for (const x of [boite.min.x, boite.max.x]) for (const y of [boite.min.y, boite.max.y]) for (const z of [boite.min.z, boite.max.z]) {
    const v = new T.Vector3(x, y, z).applyMatrix4(inv);
    mx = Math.max(mx, Math.abs(v.x)); my = Math.max(my, Math.abs(v.y));
  }
  const demi = Math.max(mx, my) * 1.08;
  camVignette.left = -demi; camVignette.right = demi; camVignette.top = demi; camVignette.bottom = -demi;
  camVignette.updateProjectionMatrix();
  rendVignette.render(sceneVignette, camVignette);
  sceneVignette.remove(g);
  const c = document.createElement('canvas');
  c.width = c.height = px;
  c.getContext('2d').drawImage(rendVignette.domElement, 0, 0);
  vignettes.set(cle, c);
  return c;
}

// une image : camera calee sur la vue 2D, puis rendu
let rotorsLittoral = [], dernierRendu = 0;
// jour et nuit : la lumiere suit l'heure du jeu (la nuit reste lisible)
let ciel = null, derniereLumiere = -1;
const C_JOUR = { soleil: new T.Color(0xfff0d8), ciel: new T.Color(0xe2eefa), fond: new T.Color(0xa8d4ec) };
const C_SOIR = { soleil: new T.Color(0xff9a5a), ciel: new T.Color(0xe0b8a0), fond: new T.Color(0xc89a86) };
const C_NUIT = { soleil: new T.Color(0xa4b0d8), ciel: new T.Color(0x8a98c4), fond: new T.Color(0x4e5c80) };
function lumiereDuJour() {
  if (!PV.heureJeu || !ciel) return;
  const h = PV.heureJeu();
  if (Math.abs(h - derniereLumiere) < 0.02) return;
  derniereLumiere = h;
  // 0 = nuit, 1 = plein jour ; aube 5h-8h, crepuscule 18h-21h
  const jour = h < 5 || h > 21 ? 0 : h < 8 ? (h - 5) / 3 : h > 18 ? 1 - (h - 18) / 3 : 1;
  const soir = h > 16 && h < 21 ? Math.sin((h - 16) / 5 * Math.PI) : h > 5 && h < 8.5 ? Math.sin((h - 5) / 3.5 * Math.PI) * 0.6 : 0;
  const mix = (a, b, c) => a.clone().lerp(b, 1 - jour).lerp(c, soir * 0.6);
  soleil.color.copy(mix(C_JOUR.soleil, C_NUIT.soleil, C_SOIR.soleil));
  ciel.color.copy(mix(C_JOUR.ciel, C_NUIT.ciel, C_SOIR.ciel));
  // (la nuit : clair de lune bleute plus faible, la ville reste lisible sans virer au vert vif)
  soleil.intensity = 0.65 + 1.3 * jour;
  ciel.intensity = 0.65 + 0.15 * jour;
  const fond = mix(C_JOUR.fond, C_NUIT.fond, C_SOIR.fond);
  scene.background.copy(fond); scene.fog.color.copy(fond);
}
// ---------------------------------------------------------------- decor fixe en cache
// Sur un petit appareil, redessiner toute la ville a chaque image coute cher,
// alors que presque tout est immobile. Le decor fixe (relief, sol, routes,
// batiments, arbres, mer...) est donc dessine une fois dans une image gardee
// en memoire (couleur + profondeur) ; a chaque image on recopie cette image,
// puis on ne dessine par-dessus que ce qui bouge (vehicules, passants,
// bateaux, rotors, flammes, evenements...), caches derriere les batiments
// grace a la profondeur. Le decor n'est redessine que quand la camera bouge,
// que la ville change, que la lumiere du jour change (au plus une fois par
// seconde) ou toutes les 3 s par securite. Meme image a l'ecran.
const COUCHE_MOBILE = 1;
let nbFixes = 0, raisonFixe = {}, fixe = null, cleFixe = '', fixeT = 0, lumiereT = 0, cleLumiere = '';
const tailleFixe = new T.Vector2();
const mobile = o => { if (o) o.traverse(c => { if (!c.isLight) c.layers.set(COUCHE_MOBILE); }); };
function racinesMobiles() {
  const l = [groupes.vehicules, groupes.humain, groupes.fantome, groupeEv, pietonsIM, pietonsTetes, neige, cadre, groupes.littoral && groupes.littoral.userData.bateau];
  for (const t of tournants.values()) if (t.im) l.push(t.im);
  for (const r of rotorsLittoral) l.push(r);
  return l;
}
// chacun dans sa couche : 0 = fixe (dans le cache), 1 = mobile (redessine a chaque image)
let mobilesInternes = [];                          // pieces qui bougent dans le decor fixe (rotors, flammes...)
function classerCouches() {
  scene.traverse(o => { if (!o.isLight) o.layers.set(0); });
  mobilesInternes = [];
  scene.traverse(o => { if (o.layers.mask === 1 && bouge(o)) { mobile(o); mobilesInternes.push(o); } });
  for (const s of suivis.values()) for (const r of s.rotors || []) { mobile(r); mobilesInternes.push(r); }
  for (const o of racinesMobiles()) mobile(o);
}
function cacheFixePossible() {
  return renderer.capabilities.isWebGL2 && qualite === 'basse' && !/[?&]cache=0/.test(location.search);
}
// tout ce que le decor en cache a cree : images, quad de recopie, materiaux
function libererFixe() {
  fixe.coul.dispose(); fixe.prof.dispose();
  const q = fixe.sceneQ.children[0];
  if (q) { q.geometry.dispose(); q.material.dispose(); }
  fixe.matProf.dispose();
}
function preparerFixe(w, h) {
  if (fixe && fixe.w === w && fixe.h === h) return fixe;
  if (fixe) libererFixe();
  const flottant = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const coul = new T.WebGLRenderTarget(w, h, { type: flottant ? T.HalfFloatType : T.UnsignedByteType, samples: 4, depthBuffer: true });
  const dt = new T.DepthTexture(w, h); dt.type = T.UnsignedIntType;
  const prof = new T.WebGLRenderTarget(w, h, { depthBuffer: true, depthTexture: dt });
  prof.texture.minFilter = prof.texture.magFilter = T.NearestFilter;
  const matQ = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms: { tCoul: { value: coul.texture }, tProf: { value: dt } },
    vertexShader: 'out vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // (dans l'image gardee, les couleurs ont deja leur tone mapping mais pas leur
    // encodage sRGB : on ne fait que l'encodage. Le fond de ciel est une couleur
    // d'effacement, deja telle qu'a l'ecran : on n'y touche pas, comme sans cache)
    fragmentShader: 'layout(location = 0) out highp vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\nin vec2 vUv;\nuniform sampler2D tCoul;\nuniform sampler2D tProf;\nvoid main() {\n  vec4 c = texture(tCoul, vUv);\n  float d = texture(tProf, vUv).r;\n  gl_FragDepth = d;\n  gl_FragColor = c;\n  if (d < 1.0) {\n#include <encodings_fragment>\n  }\n}',
    depthTest: true, depthWrite: true, depthFunc: T.AlwaysDepth, toneMapped: false
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), matQ);
  quad.frustumCulled = false;
  const sceneQ = new T.Scene(); sceneQ.add(quad);
  fixe = { w, h, coul, prof, sceneQ, camQ: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), matProf: new T.MeshBasicMaterial({ colorWrite: false }) };
  fixeSale = true;
  return fixe;
}
function dessinerAvecCache() {
  renderer.getDrawingBufferSize(tailleFixe);
  const f = preparerFixe(tailleFixe.x, tailleFixe.y), now = performance.now();
  // lumiere du jour : au plus une fois par seconde
  const cl = soleil.color.getHex() + '|' + soleil.intensity.toFixed(3) + '|' + ciel.color.getHex() + '|' + scene.background.getHex();
  if (cl !== cleLumiere && now - lumiereT > 1000) { cleLumiere = cl; lumiereT = now; fixeSale = true; }
  const cc = camera.left + ',' + camera.top + ',' + camera.position.x + ',' + camera.position.z + ',' + f.w + ',' + f.h;
  if (cc !== cleFixe || now - fixeT > 3000) fixeSale = true;
  if (fixeSale) {
    nbFixes++; const rz = cc !== cleFixe ? 'camera' : now - fixeT > 3000 ? 'delai' : typeof fixeSale === 'string' ? fixeSale : 'autre'; raisonFixe[rz] = (raisonFixe[rz] || 0) + 1;
    fixeSale = false; cleFixe = cc; fixeT = now;
    classerCouches();
    camera.layers.set(0);
    renderer.setRenderTarget(f.coul);
    renderer.render(scene, camera);
    // profondeur seule (pour cacher les vehicules derriere les batiments)
    const fond = scene.background;
    scene.background = null; scene.overrideMaterial = f.matProf;
    renderer.setRenderTarget(f.prof);
    renderer.render(scene, camera);
    scene.overrideMaterial = null; scene.background = fond;
    renderer.setRenderTarget(null);
  } else for (const o of racinesMobiles()) mobile(o);       // (nouveaux vehicules, flammes...)
  // l'image gardee, puis ce qui bouge par-dessus
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clear(true, true, true);
  renderer.render(f.sceneQ, f.camQ);
  const fond = scene.background;
  scene.background = null;
  camera.layers.set(COUCHE_MOBILE);
  // positions : seulement ce qui bouge (le decor fixe n'a pas change depuis
  // son dessin ; sinon three.js recalcule les milliers d'objets de la ville)
  scene.matrixWorldAutoUpdate = false;
  for (const o of racinesMobiles()) if (o) o.updateMatrixWorld();
  for (const o of mobilesInternes) if (o.parent) o.updateMatrixWorld();
  renderer.render(scene, camera);
  scene.matrixWorldAutoUpdate = true;
  camera.layers.set(0);
  scene.background = fond;
  renderer.autoClear = auto;
}
function rendre(cam, W, H) {
  if (!pret) return;
  synchroniser();
  majLots();
  lumiereDuJour();
  const now = performance.now(), dt = Math.min(0.1, (now - (dernierRendu || now)) / 1000);
  dernierRendu = now;
  const tourner = r => {
    if (r.userData.rotor) r.rotation.x += dt * r.userData.rotor * 2.2;
    if (r.userData.tourneY) r.rotation.y += dt * r.userData.tourneY;
    if (r.userData.tourneZ) r.rotation.z += dt * r.userData.tourneZ;
  };
  for (const s of suivis.values()) for (const r of s.rotors || []) tourner(r);
  for (const r of rotorsLittoral) tourner(r);
  dessinerTournants();
  if (HUMAIN) animerHumain(dt);
  const s = PX * cam.z;
  camera.left = -W / 2 / s; camera.right = W / 2 / s; camera.top = H / 2 / s; camera.bottom = -H / 2 / s;
  // point du sol au centre de l'ecran (inverse de la projection 2D)
  const a = cam.y / 16, bb = cam.x / 32;
  const tx = (a + bb) / 2, tz = (a - bb) / 2;
  cible3.x = tx; cible3.z = tz;
  const D = 500;
  camera.position.set(tx + D * 0.612372, D * 0.5, tz + D * 0.612372);
  camera.lookAt(tx, 0, tz);
  camera.updateProjectionMatrix();
  // un batiment qui monte : ses ombres suivent, deux fois par seconde
  if (chantiersEnCours && performance.now() - dernierRecalcul > 500) { dernierRecalcul = performance.now(); ombresAJour(); }
  if (cacheFixePossible()) { dessinerAvecCache(); return; }
  if (fixe) { libererFixe(); fixe = null; camera.layers.set(0); scene.traverse(o => { if (!o.isLight) o.layers.set(0); }); }
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- catastrophes, cargos, neige
let groupeEv = null, crueG = null, neige = null, vagueG = null;
const feuxG = new Map(), cargosG = new Map(), foretG = new Map();
// feu de foret : quelques flammes dans le feuillage d'un arbre (geometries partagees)
const geoFlammeForet = new T.ConeGeometry(0.12, 0.5, 6).translate(0, 0.25, 0);
const matsFlammeForet = [0xff4a12, 0xff8a1a, 0xffc040].map(c => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9 }));
function flammesArbre(x, y) {
  const g = new T.Group();
  for (let i = 0; i < 4; i++) {
    const m = new T.Mesh(geoFlammeForet, matsFlammeForet[i % 3]);
    m.position.set(0.25 + Math.random() * 0.5, 0.2 + Math.random() * 0.5, 0.25 + Math.random() * 0.5);
    m.userData.flamme = Math.random() * 6;
    g.add(m);
  }
  g.position.set(x, 0, y);
  return g;
}
// lances a incendie : de chaque camion gare, un jet d'eau en arc jusqu'au feu
// (quelques gouttes qui filent le long de l'arc : presque rien a dessiner)
const jets = [], geoGoutte = new T.SphereGeometry(0.042, 6, 4);
const matGoutte = new T.MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.8, depthWrite: false });
function majLances(t, S, feuxG) {
  let nj = 0;
  const brule = PV.casesForetEnFeu();
  for (const m of PV.missionsPompiers ? PV.missionsPompiers() : []) {
    if (m.etape !== 'arrose') continue;
    const o = flotte.get(m.v);
    if (!o) continue;
    let tx, ty, tz;
    if (m.foret) {
      let best = null, bd = 1e9;
      for (const k of brule) { const d = Math.hypot(k % M + 0.5 - o.position.x, ((k / M) | 0) + 0.5 - o.position.z); if (d < bd) { bd = d; best = k; } }
      if (best === null || bd > 4.5) continue;
      tx = best % M + 0.5; tz = ((best / M) | 0) + 0.5; ty = 0.35;
    } else {
      const n = PV.taille(m.cible), fg = feuxG.get(m.cible.x + ',' + m.cible.y);
      tx = m.cible.x + n / 2; tz = m.cible.y + n / 2; ty = fg ? fg.position.y + 0.1 : 0.5;
    }
    let j = jets[nj];
    if (!j) {
      j = new T.Group();
      for (let i = 0; i < 16; i++) j.add(new T.Mesh(geoGoutte, matGoutte));
      jets.push(j);
    }
    if (!j.parent) groupeEv.add(j);
    j.visible = true;
    nj++;
    const x0 = o.position.x, z0 = o.position.z, y0 = 0.25, haut = 0.35 + 0.1 * Math.hypot(tx - x0, tz - z0);
    j.children.forEach((g, i) => {
      const u = (i / 16 + t * 1.6 + m.v.id * 0.13) % 1;
      g.position.set(x0 + (tx - x0) * u, y0 + (ty - y0) * u + haut * 4 * u * (1 - u), z0 + (tz - z0) * u);
      g.scale.setScalar(0.6 + 1.1 * u);
    });
  }
  for (let i = nj; i < jets.length; i++) jets[i].visible = false;
}
function flammes(b) {
  // tout est pose a hauteur 0 : le groupe suit le toit a chaque image (le
  // batiment peut encore changer de forme)
  const g = new T.Group(), n = PV.taille(b), H = 0;
  const coul = [0xff4a12, 0xff8a1a, 0xffc040];
  for (let i = 0; i < 3 + n * 2; i++) {
    const hf = 0.4 + Math.random() * 0.3;
    const m = new T.Mesh(new T.ConeGeometry(0.13 + Math.random() * 0.08, hf, 7), new T.MeshBasicMaterial({ color: coul[i % 3], transparent: true, opacity: 0.9 }));
    // posees sur le toit, la pointe vers le ciel (la base bouge, pas le sommet)
    m.geometry.translate(0, hf / 2, 0);
    m.position.set(0.2 + Math.random() * (n - 0.4), H - 0.04, 0.2 + Math.random() * (n - 0.4));
    m.userData.flamme = Math.random() * 6;
    g.add(m);
  }
  for (let i = 0; i < 7; i++) {
    const m = new T.Mesh(new T.SphereGeometry(0.16 + Math.random() * 0.1, 8, 6), new T.MeshBasicMaterial({ color: 0x3a3836, transparent: true, opacity: 0.5, depthWrite: false }));
    m.userData.fumee = Math.random(); m.userData.y0 = 0.2; m.userData.x0 = n / 2 + (Math.random() - 0.5) * 0.4;
    g.add(m);
  }
  const l = new T.Object3D();             // (repere de la lueur : une des lumieres partagees vient s'y placer)
  l.position.set(n / 2, H + 0.3, n / 2); l.userData.lueur = true;
  g.add(l);
  g.position.set(b.x, 0, b.y);
  return g;
}
function cargo() {
  const g = new T.Group();
  bloc(g, -0.28, -0.95, 0.28, 0.95, -0.08, 0.16, mat(0x8a2a24));
  bloc(g, -0.27, -0.94, 0.27, 0.94, 0.16, 0.19, mat(0x4a4f56));
  const cols = [0x3a7ad0, 0xd9483b, 0xe8a531, 0x3fa864, 0xe8e4dc];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) bloc(g, -0.24 + j * 0.25, -0.75 + i * 0.22, -0.02 + j * 0.25, -0.55 + i * 0.22, 0.19, 0.19 + 0.1 * (1 + ((i + j) % 2)), mat(cols[(i * 2 + j) % 5]));
  bloc(g, -0.2, 0.62, 0.2, 0.88, 0.19, 0.48, mat(0xf0eee8));
  bloc(g, -0.21, 0.62, 0.21, 0.66, 0.36, 0.44, VERRE());
  cyl(g, 0, 0.8, 0.05, 0.48, 0.62, mat(0x2a2e33), 8);
  return g;
}
// paquebot : grande coque blanche a liseré bleu, ponts superposes a hublots,
// cheminee rouge ; la proue vers +X. Fusionne : quelques appels de dessin.
function paquebotMesh() {
  const g = new T.Group(), blanc = mat(0xf4f4f0), bleu = mat(0x1e4a8a), L = 2.2, W = 0.42;
  // coque a proue effilee (vue de dessus), extrudee vers le haut
  const forme = new T.Shape();
  forme.moveTo(-L, -W); forme.lineTo(L * 0.55, -W);
  forme.quadraticCurveTo(L * 0.95, -W * 0.85, L * 1.12, 0);
  forme.quadraticCurveTo(L * 0.95, W * 0.85, L * 0.55, W);
  forme.lineTo(-L, W); forme.lineTo(-L, -W);
  const tranche = (y0, y1, m, s) => {
    const ge = new T.ExtrudeGeometry(forme, { depth: y1 - y0, bevelEnabled: false });
    ge.rotateX(-Math.PI / 2);
    const o = ombres(new T.Mesh(ge, m));
    o.position.y = y0; if (s) o.scale.set(s, 1, s);
    g.add(o);
  };
  tranche(-0.15, 0.26, blanc);
  tranche(-0.15, 0.02, mat(0x8a2a24), 1.004);
  tranche(0.12, 0.16, bleu, 1.006);
  // ponts et hublots
  const hublots = mat(0x2a3a4a, { roughness: 0.3, metalness: 0.4 });
  for (let k = 0; k < 3; k++) {
    const x0 = -L * (0.92 - k * 0.12), x1 = L * (0.6 - k * 0.12), w = W * (0.92 - k * 0.12), y = 0.26 + k * 0.13;
    bloc(g, x0, -w, x1, w, y, y + 0.13, blanc);
    bloc(g, x0 + 0.02, -w - 0.003, x1 - 0.02, w + 0.003, y + 0.05, y + 0.09, hublots);
  }
  bloc(g, L * 0.1, -0.18, L * 0.38, 0.18, 0.65, 0.74, mat(0xe8e8e2));
  bloc(g, L * 0.36, -0.181, L * 0.38, 0.181, 0.67, 0.72, VERRE());
  cyl(g, -L * 0.35, 0, 0.13, 0.65, 0.98, mat(0xd03a2e), 12);
  cyl(g, -L * 0.35, 0, 0.135, 0.9, 0.98, mat(0x22262c), 12);
  // piscine sur le pont arriere
  plan(g, -L * 0.85, -0.16, -L * 0.6, 0.16, 0.27, mat(0x3fb0d8, { roughness: 0.1 }));
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return fusionner(g);
}
// passerelle du paquebot a quai (vers la plage)
function passerelleMesh() {
  const g = new T.Group();
  const p = bloc(g, -0.09, -1.0, 0.09, 1.0, -0.015, 0.015, mat(0x9a9ea4, { metalness: 0.4 }));
  p.rotation.x = 0.14;
  return g;
}
let paquebotO = null, passerelleO = null, filesIM = null;
// position du paquebot : il arrive de l'est, accoste ; au depart, des remorqueurs
// l'ecartent du quai, il pivote au large puis repart vers l'est
function positionPaquebot(q) {
  const P = PV.POSTE_PAQUEBOT, loin = PV.MAX + 30, large = P.z + 2.6;
  const lisse = u => u * u * (3 - 2 * u);
  if (q.phase === 'approche') return { x: P.x + (loin - P.x) * Math.pow(1 - q.p, 2), z: P.z, angle: Math.PI };
  if (q.phase === 'escale') return { x: P.x, z: P.z, angle: Math.PI };
  const p = q.p;
  if (p < 0.2) return { x: P.x, z: P.z + (large - P.z) * lisse(p / 0.2), angle: Math.PI };
  if (p < 0.4) return { x: P.x, z: large, angle: Math.PI * (1 - lisse((p - 0.2) / 0.2)) };
  return { x: P.x + (loin - P.x) * Math.pow((p - 0.4) / 0.6, 2), z: large, angle: 0 };
}
// les bateaux qui bougent s'ecartent les uns des autres (ceux a quai ne bougent pas)
function ecarter(liste) {
  for (let passe = 0; passe < 2; passe++) for (let i = 0; i < liste.length; i++) for (let j = i + 1; j < liste.length; j++) {
    const a = liste[i], b = liste[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.001, min = a.r + b.r;
    if (d >= min || (a.fixe && b.fixe)) continue;
    const pousse = min - d, wa = a.fixe ? 0 : b.fixe ? 1 : 0.5, wb = 1 - wa;
    a.x -= dx / d * pousse * wa; a.z -= dz / d * pousse * wa;
    b.x += dx / d * pousse * wb; b.z += dz / d * pousse * wb;
  }
}

// navettes vers les iles : petit ferry blanc a cabine bleue
let flotteNavettes = [];
function navetteMesh() {
  const g = new T.Group();
  bloc(g, -0.32, -0.13, 0.32, 0.13, -0.02, 0.1, mat(0xf2f2ee));
  bloc(g, -0.32, -0.135, 0.32, 0.135, 0.02, 0.04, mat(0x2e6ab0));
  bloc(g, -0.16, -0.09, 0.14, 0.09, 0.1, 0.22, mat(0xe8e8e2));
  bloc(g, -0.15, -0.095, 0.13, 0.095, 0.15, 0.2, VERRE());
  cyl(g, -0.12, 0, 0.03, 0.22, 0.32, mat(0xd9483b), 8);
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
}
function majNavettes(t, pos) {
  while (flotteNavettes.length < pos.length) { const o = navetteMesh(); groupeEv.add(o); flotteNavettes.push(o); }
  flotteNavettes.forEach((o, i) => {
    const p = pos[i];
    o.visible = !!p;
    if (!p) return;
    o.position.set(p.x, 0.02 * Math.sin(t * 2 + i), p.z);
    o.rotation.y = -p.angle;
  });
}
// le port : navettes, cargos, paquebot et bateau d'exploration chacun a son poste,
// qui s'ecartent les uns des autres en mer ; passagers en file sur le ponton
function majPort(t) {
  const bateaux = [];
  const nav = PV.positionsNavettes ? PV.positionsNavettes(t) : [];
  for (const p of nav) bateaux.push(Object.assign(p, { r: 0.42, fixe: !!p.aQuai }));
  const vusC = new Set();
  const cargos = PV.cargos().map((g, i) => {
    vusC.add(g);
    let o = cargosG.get(g);
    if (!o) { o = cargo(); groupeEv.add(o); cargosG.set(g, o); }
    const p = PV.positionCargo(g), k = i % PV.POSTES_CARGO.length;
    // 0-0.3 arrivee par la route des cargos, 0.3-0.75 a quai, 0.75-1 depart par le meme chemin
    const u = p < 0.3 ? Math.sin(p / 0.3 * Math.PI / 2) : p < 0.75 ? 1 : 1 - Math.pow((p - 0.75) / 0.25, 2);
    const r = PV.surRouteCargo(k, u), depart = p >= 0.75;
    const a = r.angle + (depart ? Math.PI : 0);
    const c = { o, x: r.x, z: r.z, r: 0.75, fixe: p >= 0.3 && p < 0.75, rot: p >= 0.3 && p < 0.75 ? 0 : -a - Math.PI / 2, i };
    bateaux.push(c);
    return c;
  });
  for (const [g, o] of cargosG) if (!vusC.has(g)) { groupeEv.remove(o); liberer(o); cargosG.delete(g); }
  // paquebot
  const q = PV.etatPaquebot ? PV.etatPaquebot() : null;
  let pq = null;
  if (q) {
    if (!paquebotO) { paquebotO = paquebotMesh(); passerelleO = passerelleMesh(); groupeEv.add(paquebotO, passerelleO); }
    pq = Object.assign(positionPaquebot(q), { r: 1.6, fixe: true });
    bateaux.push(pq);
  }
  if (paquebotO) { paquebotO.visible = !!q; passerelleO.visible = !!q && q.phase === 'escale'; }
  // le bateau d'exploration (a quai a l'est du ponton) compte aussi
  if (PV.positionBateau && PV.portRenove()) { const b = PV.positionBateau(); bateaux.push({ x: b.x, z: b.z, r: 0.45, fixe: true }); }
  ecarter(bateaux);
  majNavettes(t, nav);
  for (const c of cargos) { c.o.position.set(c.x, 0.02 * Math.sin(t * 1.4 + c.i), c.z); c.o.rotation.y = c.rot; }
  if (pq) {
    paquebotO.position.set(pq.x, 0.015 * Math.sin(t * 0.8), pq.z);
    paquebotO.rotation.y = -pq.angle;
    const P = PV.POSTE_PAQUEBOT;
    const lg = P.z - 0.45 - 57.7;                    // du flanc du navire a la plage
    passerelleO.position.set(P.x - 0.9, 0.13, (P.z - 0.45 + 57.7) / 2);
    passerelleO.scale.set(1, 1, lg / 2);
  }
  // passagers sur le ponton et touristes sur la passerelle
  const files = PV.filesPort ? PV.filesPort(t) : [];
  if (!filesIM) {
    filesIM = new T.InstancedMesh(new T.CapsuleGeometry(0.035, 0.12, 3, 6), mat(0xffffff), 80);
    filesIM.castShadow = false; filesIM.frustumCulled = false;
    groupeEv.add(filesIM);
  }
  const m4 = new T.Matrix4(), tenues = [0xc84a4a, 0x3a78c0, 0xe0a030, 0x4f9a4a, 0x8a5ac0, 0xe8e8e2, 0xd88aa0, 0x3a414c], c = new T.Color();
  const n = Math.min(80, files.length);
  for (let i = 0; i < n; i++) {
    const f = files[i];
    m4.makeTranslation(f.x, f.y + 0.1 + 0.006 * Math.sin(t * 3 + f.id), f.z);
    filesIM.setMatrixAt(i, m4);
    filesIM.setColorAt(i, c.setHex(tenues[f.id % tenues.length]));
  }
  filesIM.count = n;
  filesIM.instanceMatrix.needsUpdate = true;
  if (filesIM.instanceColor) filesIM.instanceColor.needsUpdate = true;
}
function majEvenements3D(t) {
  if (!pret) return;
  if (!groupeEv) { groupeEv = new T.Group(); scene.add(groupeEv); }
  majPort(t);
  const S = PV.etat(), c = PV.catastrophes(), vus = new Set();
  // incendies : flammes qui dansent, fumee qui monte
  for (const f of c.feux) {
    const b = S.bats.find(x => x.x === f.x && x.y === f.y);
    if (!b) continue;
    const k = f.x + ',' + f.y;
    vus.add(k);
    let o = feuxG.get(k);
    if (!o) { o = flammes(b); groupeEv.add(o); feuxG.set(k, o); }
    const sb = suivis.get(b);
    if (sb) { boiteE.setFromObject(sb.groupe); o.position.y = Math.max(0.15, boiteE.max.y); }
    o.scale.setScalar(0.45 + 0.85 * Math.max(0, Math.min(1, f.int === undefined ? 0.5 : f.int)));
    for (const m of o.children) {
      if (m.userData.flamme !== undefined) { const p = m.userData.flamme, s = 0.8 + 0.3 * Math.sin(t * 9 + p) + 0.12 * Math.sin(t * 23 + p * 2); m.scale.set(s, s * (1 + 0.35 * Math.sin(t * 13 + p)), s); }
      else if (m.userData.fumee !== undefined) { const a = (t * 0.35 + m.userData.fumee) % 1; m.position.set(m.userData.x0 + a * 0.6, m.userData.y0 + a * 1.4, m.userData.x0 - a * 0.3); m.scale.setScalar(0.6 + a * 1.6); m.material.opacity = 0.55 * (1 - a); }
    }
  }
  for (const [k, o] of feuxG) if (!vus.has(k)) { groupeEv.remove(o); liberer(o); feuxG.delete(k); }
  // les deux lumieres partagees eclairent les deux premiers feux
  let iL = 0;
  for (const o of feuxG.values()) {
    if (iL >= lueursFeu.length) break;
    const rep = o.children.find(m => m.userData.lueur);
    if (!rep) continue;
    rep.getWorldPosition(lueursFeu[iL].position);
    lueursFeu[iL].intensity = 1.3 + 0.5 * Math.sin(t * 17 + iL);
    iL++;
  }
  for (; iL < lueursFeu.length; iL++) lueursFeu[iL].intensity = 0;
  majLances(t, S, feuxG);
  // feu de foret
  const vusF = new Set();
  for (const k of PV.casesForetEnFeu()) {
    vusF.add(k);
    let o = foretG.get(k);
    if (!o) { o = flammesArbre(k % PV.MAX, (k / PV.MAX) | 0); groupeEv.add(o); foretG.set(k, o); }
    for (const m of o.children) { const p = m.userData.flamme, s = 0.8 + 0.35 * Math.sin(t * 9 + p); m.scale.set(s, s * (1 + 0.4 * Math.sin(t * 13 + p)), s); }
  }
  for (const [k, o] of foretG) if (!vusF.has(k)) { groupeEv.remove(o); foretG.delete(k); }
  // tsunami : l'eau monte depuis la mer sur la ville basse, puis se retire
  const nv = PV.niveauTsunami();
  if (nv > 0) {
    if (!vagueG) {
      // meme eau que la mer (couleur, reflets), avec une ligne d'ecume au front de la vague ;
      // sur toute la largeur : les cotes et les montagnes du bord sont noyees aussi
      vagueG = new T.Group();
      const nappe = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5),
        mat(0x2d6a86, { roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.88 }));
      const front = new T.Mesh(new T.PlaneGeometry(1, 0.35).rotateX(-Math.PI / 2).translate(0.5, 0.01, 0),
        mat(0xf4f6f8, { transparent: true, opacity: 0.75 }));
      vagueG.add(nappe, front);
      groupeEv.add(vagueG);
    }
    const ts = PV.tsunamiEnCours(), z0 = PV.PLAGE - ts.portee * nv, x0 = -60, x1 = PV.MAX + 60;
    const [nappe, front] = vagueG.children;
    vagueG.position.y = 0.12 + 0.35 * nv + 0.04 * Math.sin(t * 3);
    nappe.position.set(x0, 0, z0); nappe.scale.set(x1 - x0, 1, PV.MER + 6 - z0);
    front.position.set(x0, 0, z0 + 0.05 * Math.sin(t * 4)); front.scale.set(x1 - x0, 1, 1);
  } else if (vagueG) { groupeEv.remove(vagueG); vagueG.traverse(o => o.geometry && o.geometry.dispose()); vagueG = null; }
  // crue : une nappe d'eau sur les berges
  const crue = PV.crueEnCours();
  if (crue && !crueG) {
    crueG = new T.Group();
    const m = new T.MeshStandardMaterial({ color: 0x4f8fb0, transparent: true, opacity: 0.62, roughness: 0.15, metalness: 0.1 });
    for (let y = PV.ZONE.min; y < PV.PLAGE; y++) for (let x = PV.ZONE.min; x < PV.ZONE.xmax; x++) {
      if (PV.fleuve(x, y) || PV.estRoute(x, y)) continue;
      let pres = false;
      for (let dy = -1; dy <= 1 && !pres; dy++) for (let dx = -1; dx <= 1 && !pres; dx++) if (PV.fleuve(x + dx, y + dy)) pres = true;
      if (pres) plan(crueG, x - 0.02, y - 0.02, x + 1.02, y + 1.02, 0.06, m);
    }
    groupeEv.add(crueG);
  } else if (!crue && crueG) { groupeEv.remove(crueG); liberer(crueG); crueG = null; }
  if (crueG) crueG.position.y = 0.01 * Math.sin(t * 2);
  // neige qui tombe en hiver, autour du centre de l'ecran
  const tA = PV.anneeFrac(), hiver = PV.neigeSol() > 0.2 && (tA > 0.9 || tA < 0.1);
  if (hiver && !neige) {
    const N = 1600, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 40; pos[i * 3 + 1] = Math.random() * 8; pos[i * 3 + 2] = (Math.random() - 0.5) * 40; }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    neige = new T.Points(geo, new T.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false }));
    neige.frustumCulled = false;
    scene.add(neige);
  } else if (!hiver && neige) { scene.remove(neige); neige.geometry.dispose(); neige.material.dispose(); neige = null; }
  if (neige) {
    const a = neige.geometry.attributes.position, dt = Math.min(0.1, t - (neige.userData.t || t));
    neige.userData.t = t;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) - dt * 1.1;
      if (y < 0) y += 8;
      a.setY(i, y);
      a.setX(i, a.getX(i) + Math.sin(t + i) * dt * 0.15);
    }
    a.needsUpdate = true;
    neige.position.set(cible3.x, 0, cible3.z);
  }
}

// ---------------------------------------------------------------- voir derriere les grands batiments
// Pendant qu'on construit, les batiments qui cachent la case visee deviennent
// transparents : on voit ou l'on pose, meme derriere une tour.
const transparents = new Map();       // materiau -> sa copie transparente
const estomper = (o, oui) => o.traverse(m => {
  if (!m.isMesh) return;
  if (oui) {
    if (m.userData.matOrig) return;
    m.userData.matOrig = m.material;
    const liste = Array.isArray(m.material) ? m.material : [m.material];
    const copies = liste.map(x => {
      let c = transparents.get(x);
      if (!c) { c = x.clone(); c.transparent = true; c.opacity = Math.min(x.opacity, 0.22); c.depthWrite = false; transparents.set(x, c); }
      return c;
    });
    m.material = Array.isArray(m.material) ? copies : copies[0];
    m.castShadow = false;
  } else if (m.userData.matOrig) { m.material = m.userData.matOrig; delete m.userData.matOrig; m.castShadow = true; }
});
let estompes = new Set();
// carte de pollution : chaque batiment prend une couleur (f(b) -> 0xrrggbb, ou rien)
const teintes = new Map(), coulT = new T.Color();
function teinterGroupe(o, hex) {
  fixeSale = 'teinter';
  o.traverse(m => {
    if (!m.isMesh) return;
    if (m.userData.matBase === undefined) { if (hex === null) return; m.userData.matBase = m.userData.matOrig || m.material; }
    const base = m.userData.matBase;
    let mat = base;
    if (hex !== null) {
      const liste = Array.isArray(base) ? base : [base];
      const copies = liste.map(x => {
        const k = x.uuid + ':' + hex;
        let c = teintes.get(k);
        if (!c) {
          c = x.clone(); coulT.setHex(hex);
          if (c.color) c.color.lerp(coulT, 0.75);
          if (c.emissive) c.emissive.copy(coulT).multiplyScalar(0.3);
          teintes.set(k, c);
        }
        return c;
      });
      mat = Array.isArray(base) ? copies : copies[0];
    } else delete m.userData.matBase;
    if (m.userData.matOrig) m.userData.matOrig = mat; else m.material = mat;
  });
}
function teinter(f) {
  if (!pret) return;
  for (const s of suivis.values()) {
    const g = s.groupe, h = f ? f(g.userData.bat) : undefined, hex = h === undefined ? null : h;
    if (g.userData.teinte === hex) continue;
    g.userData.teinte = hex;
    teinterGroupe(g, hex);
  }
}
const boiteE = new T.Box3();
function degager(x, y) {
  const garder = new Set();
  if (x !== null && x !== undefined && pret) {
    const cx = x + 0.5, cy = y + 0.5;
    for (const s of suivis.values()) {
      const g = s.groupe, b = g.userData.bat, n = PV.taille(b);
      // devant la case (plus pres de la camera, qui regarde depuis +x +z)
      const bx = b.x + n / 2, by = b.y + n / 2, devant = (bx + by) - (cx + cy);
      if (devant <= n / 2) continue;
      // dans la meme colonne de l'ecran
      if (Math.abs((bx - by) - (cx - cy)) > n * 0.9 + 0.6) continue;
      // assez haut pour cacher la case
      if (s.haut === undefined) { boiteE.setFromObject(g); s.haut = boiteE.max.y; }
      if (s.haut * 2.2 + 0.3 < devant) continue;
      garder.add(g);
    }
  }
  // (le decor en cache n'est a redessiner que si un batiment change vraiment)
  for (const g of estompes) if (!garder.has(g)) { estomper(g, false); fixeSale = 'degager'; }
  for (const g of garder) if (!estompes.has(g)) { estomper(g, true); fixeSale = 'degager'; }
  estompes = garder;
}

// ---------------------------------------------------------------- choix a la souris
// On vise ce qu'on voit : un rayon part de l'ecran ; le haut d'un immeuble
// selectionne l'immeuble, meme s'il cache une autre case. Les vehicules et
// passants (petits) sont aussi pris un peu autour du clic.
const rayon = new T.Raycaster(), ndc = new T.Vector2(), proj = new T.Vector3();
rayon.layers.enableAll();
function remonter(o) {
  for (; o; o = o.parent) {
    if (o.userData.agent) return { agent: o.userData.agent };
    if (o.userData.bucheron !== undefined) return { bucheron: o.userData.bucheron };
    if (o.userData.bat) return { bat: o.userData.bat };
  }
  return null;
}
function choisir(sx, sy, W, H) {
  if (!pret) return null;
  ndc.set(sx / W * 2 - 1, -(sy / H) * 2 + 1);
  rayon.setFromCamera(ndc, camera);
  // d'abord ce qui bouge, avec une petite marge autour du clic (en pixels)
  let best = null, dBest = 16;
  const ecran = (x, y, z) => { proj.set(x, y, z).project(camera); return [(proj.x + 1) / 2 * W, (1 - proj.y) / 2 * H]; };
  for (const [v, o] of flotte) {
    if (!o.visible) continue;
    const [px, py] = ecran(o.position.x, 0.08, o.position.z), d = Math.hypot(px - sx, py - sy);
    if (d < dBest) { dBest = d; best = { agent: v }; }
  }
  pietonsAffiches.forEach(({ q, p }) => {
    const [px, py] = ecran(p.x, 0.1, p.y), d = Math.hypot(px - sx, py - sy);
    if (d < dBest * 0.8) { dBest = d / 0.8; best = { pieton: q }; }
  });
  equipe.forEach((o, i) => {
    if (!o.visible) return;
    const [px, py] = ecran(o.position.x, 0.12, o.position.z), d = Math.hypot(px - sx, py - sy);
    if (d < dBest * 0.8) { dBest = d / 0.8; best = { bucheron: i }; }
  });
  if (best) return best;
  // sinon le premier batiment touche par le rayon
  const touches = rayon.intersectObjects(groupes.bats.children, true);
  for (const t of touches) { const r = remonter(t.object); if (r) return r; }
  return null;
}
// (diagnostic) tout ce que touche le rayon, du plus proche au plus loin
function touchesRayon(sx, sy, W, H) {
  ndc.set(sx / W * 2 - 1, -(sy / H) * 2 + 1);
  rayon.setFromCamera(ndc, camera);
  return rayon.intersectObjects(groupes.bats.children, true).slice(0, 6).map(t => { const r = remonter(t.object); return { id: (r && r.bat ? r.bat.id : '?'), d: t.distance, e: versEcran(t.point.x, t.point.y, t.point.z, W, H), nom: t.object.geometry.type }; });
}
// cadre autour de tout le volume du batiment selectionne (pas seulement au sol)
let cadre = null, cadreSig = '';
const boite = new T.Box3();
function surligner(b) {
  // (le cadre est dessine avec ce qui bouge : rien a refaire dans le decor en cache)
  const s = b && suivis.get(b);
  const sig = s ? s.sig : '';
  if (sig === cadreSig) return;
  cadreSig = sig;
  if (cadre) { scene.remove(cadre); cadre.geometry.dispose(); cadre = null; }
  if (!s) return;
  boite.setFromObject(s.groupe);
  boite.min.y = Math.max(0, boite.min.y);
  boite.expandByScalar(0.03);
  const taille = new T.Vector3(), centre = new T.Vector3();
  boite.getSize(taille); boite.getCenter(centre);
  const geo = new T.EdgesGeometry(new T.BoxGeometry(taille.x, taille.y, taille.z));
  cadre = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }));
  cadre.position.copy(centre);
  cadre.renderOrder = 10;
  scene.add(cadre);
}
// position 3D -> ecran (pour suivre un vehicule ou dessiner un repere)
function versEcran(x, y, z, W, H) { proj.set(x, y, z).project(camera); return [(proj.x + 1) / 2 * W, (1 - proj.y) / 2 * H]; }

PV.R3D = { humainInfo: () => ({ densite: humDensite, qualite, gens: hum.gens.length, types: hum.gens.reduce((o, p) => (o[p.type] = (o[p.type] || 0) + 1, o), {}), boites: hum.boite.length, boules: hum.boule.length, cyl: hum.cyl.length, lueurs: hum.lueur.length, affiches: humGens && humGens.corps.count, ex: hum.gens.slice(0, 3) }), init, redim, rendre, majCirculation, majBucherons, majEvenements: majEvenements3D, fantome, degager, teinter, choisir, touchesRayon, surligner, versEcran, apercu, regler, qualite: () => qualite, echelle, cache: () => ({ actif: !!fixe, redessins: nbFixes, raisons: raisonFixe }), actif: () => pret, modulesToit, lots: v => { lotsActifs = v; }, info: () => renderer && renderer.info,
  // (diagnostic) maillages visibles par groupe
  diag2: () => { const r = {}; const add = k => r[k] = (r[k] || 0) + 1;
    groupes.vehicules.traverse(o => { if (o.isMesh && o.visible) add('veh:' + (o.isInstancedMesh ? 'inst' + (o.count ? '' : '0') : 'mesh')); });
    groupes.bats.traverse(o => { if (!o.isMesh || !o.visible) return; let raison = Array.isArray(o.material) ? 'multi' : o.material.transparent ? 'transp' : o.renderOrder ? 'ordre' : 'autre';
      for (let p = o; p && p !== groupes.bats; p = p.parent) { if (bouge(p)) raison = 'bouge:' + Object.keys(p.userData).filter(k => k !== 'bat' && k !== 'teinte').join('+'); if (p.userData.monte) raison = 'chantier'; }
      add('bat:' + raison); });
    return r; },
  diag: () => { const r = {}; scene.traverse(o => { if (!o.isMesh || !o.visible) return; let p = o; while (p.parent && p.parent !== scene) p = p.parent; const k = Object.keys(groupes).find(c => groupes[c] === p) || p.type + scene.children.indexOf(p); r[k] = (r[k] || 0) + 1; }); return r; } };

})(window.PV = window.PV || {});
