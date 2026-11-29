// ============================================================
//  Petite Ville - dessin isometrique des batiments (tout au code)
//  Coordonnees locales : (0,0) = coin haut de l'emprise, en cases ;
//  z en pixels. Lumiere venant du haut a gauche.
// ============================================================
'use strict';
(function (PV) {
const TW = 64, TH = 32;
PV.TW = TW; PV.TH = TH;

const iso = (x, y, z) => [(x - y) * TW / 2, (x + y) * TH / 2 - (z || 0)];
PV.iso = iso;

// Teinte facon Cities: Skylines : couleurs desaturees, legerement chaudes,
// comme sous une vraie lumiere de soleil (fini le pastel sature).
const SATURATION = 0.7;
function sh(hex, f) {
  let r = ((hex >> 16) & 255) * f, g = ((hex >> 8) & 255) * f, b = (hex & 255) * f;
  const l = r * 0.3 + g * 0.59 + b * 0.11;
  r = l + (r - l) * SATURATION; g = l + (g - l) * SATURATION; b = l + (b - l) * SATURATION;
  r = Math.min(255, Math.round(r * 1.02)); g = Math.min(255, Math.round(g)); b = Math.min(255, Math.round(b * 0.96));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
PV.sh = sh;
// contours tres discrets : la forme vient de la lumiere, pas d'un trait
const CONTOUR = 'rgba(20,22,28,.14)';

function poly(g, pts, fill, stroke) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke !== false) { g.strokeStyle = stroke || CONTOUR; g.lineWidth = 1; g.lineJoin = 'round'; g.stroke(); }
}
// parallelepipede : faces visibles seulement
function box(g, x0, y0, x1, y1, z0, z1, col, top) {
  poly(g, [iso(x1, y0, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x1, y0, z1)], sh(col, 0.72));
  poly(g, [iso(x0, y1, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x0, y1, z1)], sh(col, 0.9));
  poly(g, [iso(x0, y0, z1), iso(x1, y0, z1), iso(x1, y1, z1), iso(x0, y1, z1)], top === undefined ? sh(col, 1.06) : top);
  // occlusion ambiante : le pied des murs est plus sombre, le batiment se pose au sol
  if (z0 <= 0.5 && z1 - z0 > 6) {
    const h = Math.min(7, (z1 - z0) * 0.4);
    for (const [a, b] of [[[x1, y0], [x1, y1]], [[x0, y1], [x1, y1]]]) {
      const [ax, ay] = iso(a[0], a[1], z0), [bx, by] = iso(b[0], b[1], z0);
      const gr = g.createLinearGradient(0, Math.max(ay, by), 0, Math.max(ay, by) - h);
      gr.addColorStop(0, 'rgba(10,12,16,.32)'); gr.addColorStop(1, 'rgba(10,12,16,0)');
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(bx, by - h); g.lineTo(ax, ay - h); g.closePath();
      g.fillStyle = gr; g.fill();
    }
  }
}
// rectangle pose sur une face : axe 'y' = face y=c (gauche), 'x' = face x=c (droite)
function face(g, axe, c, u0, u1, z0, z1, fill, stroke) {
  const P = axe === 'y' ? (u, z) => iso(u, c, z) : (u, z) => iso(c, u, z);
  poly(g, [P(u0, z0), P(u1, z0), P(u1, z1), P(u0, z1)], fill, stroke === undefined ? false : stroke);
}
// Fenetres en verre : vitre sombre qui reflete le ciel en haut, appui clair.
// Une couleur chaude (vitrine, lumiere allumee) donne une vitre eclairee.
function estChaud(col) {
  if (typeof col !== 'string' || col[0] !== '#') return false;
  const n = parseInt(col.slice(1), 16);
  return ((n >> 16) & 255) > (n & 255) + 30;
}
function fenetres(g, axe, c, u0, u1, z0, z1, cols, rangs, col) {
  const du = (u1 - u0) / cols, dz = (z1 - z0) / rangs;
  const chaud = estChaud(col);
  const verre = chaud ? '#d9b46a' : axe === 'y' ? '#465c6c' : '#3a4d5b';
  const reflet = chaud ? 'rgba(255,240,200,.45)' : 'rgba(170,200,220,.42)';
  for (let j = 0; j < rangs; j++) for (let i = 0; i < cols; i++) {
    const a = u0 + du * (i + 0.2), b = u0 + du * (i + 0.8);
    const za = z0 + dz * (j + 0.22), zb = z0 + dz * (j + 0.84);
    face(g, axe, c, a, b, za, zb, verre);
    face(g, axe, c, a, b, za + (zb - za) * 0.62, zb, reflet);
    face(g, axe, c, a - 0.01, b + 0.01, za - 0.8, za, 'rgba(235,232,224,.75)');     // appui
  }
}
// toit terrasse technique : climatiseurs, gaine d'aeration (facon C:S)
function toitTechnique(g, x0, y0, x1, y1, z, graine) {
  const w = x1 - x0, h = y1 - y0;
  const n = 2 + (graine % 2);
  for (let i = 0; i < n; i++) {
    const cx = x0 + w * (0.22 + ((graine * 37 + i * 53) % 60) / 100), cy = y0 + h * (0.22 + ((graine * 17 + i * 29) % 55) / 100);
    const s = 0.07 + (i % 2) * 0.03;
    box(g, cx - s, cy - s, cx + s, cy + s * 0.8, z, z + 4 + (i % 2) * 2, 0xa7aaad);
    const [fx, fy] = iso(cx, cy - s * 0.1, z + 4 + (i % 2) * 2);
    g.fillStyle = 'rgba(40,44,50,.55)'; g.beginPath(); g.ellipse(fx, fy, 2.2, 1.1, 0, 0, 7); g.fill();
  }
  const vx = x0 + w * 0.78, vy = y0 + h * 0.3;
  box(g, vx - 0.04, vy - 0.04, vx + 0.04, vy + 0.04, z, z + 8, 0x8e9296);
}
// rangees de tuiles : traits paralleles a l'egout (a-b), jusqu'au faitage (d-c)
function tuiles(g, a, b, c, d) {
  g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 0.7;
  g.beginPath();
  for (let t = 0.2; t < 0.95; t += 0.2) {
    g.moveTo(a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t);
    g.lineTo(b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t);
  }
  g.stroke(); g.lineWidth = 1;
}
// toit a deux pans ; faitage le long de x (axe 'x') ou de y
function pignon(g, x0, y0, x1, y1, z, h, col, axe) {
  const d = 0.06;                             // debord
  x0 -= d; y0 -= d; x1 += d; y1 += d;
  if (axe === 'x') {
    const ym = (y0 + y1) / 2;
    const arr = [iso(x0, y0, z), iso(x1, y0, z), iso(x1, ym, z + h), iso(x0, ym, z + h)];
    poly(g, arr, sh(col, 1.1)); tuiles(g, ...arr);
    poly(g, [iso(x1, y0 + d, z), iso(x1, y1 - d, z), iso(x1, ym, z + h)], sh(0xe8dcc6, 0.8));
    const av = [iso(x0, y1, z), iso(x1, y1, z), iso(x1, ym, z + h), iso(x0, ym, z + h)];
    poly(g, av, sh(col, 0.88)); tuiles(g, ...av);
  } else {
    const xm = (x0 + x1) / 2;
    const arr = [iso(x0, y0, z), iso(x0, y1, z), iso(xm, y1, z + h), iso(xm, y0, z + h)];
    poly(g, arr, sh(col, 1.1)); tuiles(g, ...arr);
    poly(g, [iso(x0 + d, y1, z), iso(x1 - d, y1, z), iso(xm, y1, z + h)], sh(0xe8dcc6, 0.92));
    const av = [iso(x1, y0, z), iso(x1, y1, z), iso(xm, y1, z + h), iso(xm, y0, z + h)];
    poly(g, av, sh(col, 0.76)); tuiles(g, ...av);
  }
}
// toit en pavillon (4 pans)
function pavillon(g, x0, y0, x1, y1, z, h, col) {
  const d = 0.06;
  x0 -= d; y0 -= d; x1 += d; y1 += d;
  const a = iso((x0 + x1) / 2, (y0 + y1) / 2, z + h);
  const pan = (p, q, f) => { poly(g, [p, q, a], sh(col, f)); tuiles(g, p, q, a, a); };
  pan(iso(x0, y0, z), iso(x1, y0, z), 1.12);
  pan(iso(x0, y0, z), iso(x0, y1, z), 1.05);
  pan(iso(x1, y0, z), iso(x1, y1, z), 0.78);
  pan(iso(x0, y1, z), iso(x1, y1, z), 0.92);
}
// cylindre vertical, degrade pour l'arrondi
const KX = TW / 2 * Math.SQRT2, KY = TH / 2 * Math.SQRT2;
function cylindre(g, cx, cy, r, z0, z1, col) {
  const [bx, by] = iso(cx, cy, z0), [, ty] = iso(cx, cy, z1);
  const rx = r * KX, ry = r * KY;
  const gr = g.createLinearGradient(bx - rx, 0, bx + rx, 0);
  gr.addColorStop(0, sh(col, 0.95)); gr.addColorStop(0.35, sh(col, 1.08)); gr.addColorStop(1, sh(col, 0.65));
  g.beginPath();
  g.ellipse(bx, by, rx, ry, 0, 0, Math.PI);
  g.lineTo(bx - rx, ty);
  g.ellipse(bx, ty, rx, ry, 0, Math.PI, 0, true);
  g.closePath();
  g.fillStyle = gr; g.fill(); g.strokeStyle = CONTOUR; g.stroke();
  g.beginPath(); g.ellipse(bx, ty, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = sh(col, 1.12); g.fill(); g.stroke();
}
function dome(g, cx, cy, r, z, col) {
  const [bx, by] = iso(cx, cy, z);
  const rx = r * KX, ry = r * KY, h = rx * 0.85;
  const gr = g.createRadialGradient(bx - rx * 0.35, by - h * 0.6, 1, bx, by - h * 0.3, rx * 1.2);
  gr.addColorStop(0, sh(col, 1.25)); gr.addColorStop(1, sh(col, 0.7));
  g.beginPath();
  g.ellipse(bx, by, rx, ry, 0, 0, Math.PI);
  g.ellipse(bx, by, rx, h, 0, Math.PI, 0);
  g.closePath();
  g.fillStyle = gr; g.fill(); g.strokeStyle = CONTOUR; g.stroke();
}
function cone(g, cx, cy, r, z, h, col) {
  const [bx, by] = iso(cx, cy, z), rx = r * KX, ry = r * KY;
  const gr = g.createLinearGradient(bx - rx, 0, bx + rx, 0);
  gr.addColorStop(0, sh(col, 1.1)); gr.addColorStop(1, sh(col, 0.7));
  g.beginPath();
  g.ellipse(bx, by, rx, ry, 0, 0, Math.PI);
  g.lineTo(bx, by - h);
  g.closePath();
  g.fillStyle = gr; g.fill(); g.strokeStyle = CONTOUR; g.stroke();
}
function ombre(g, x0, y0, x1, y1) {
  const [cx, cy] = iso((x0 + x1) / 2 + 0.12, (y0 + y1) / 2 + 0.12, 0);
  g.beginPath();
  g.ellipse(cx, cy, (x1 - x0 + y1 - y0) / 2 * KX * 0.78, (x1 - x0 + y1 - y0) / 2 * KY * 0.78, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(30,50,20,.18)'; g.fill();
}
function sol(g, x0, y0, x1, y1, col) {
  poly(g, [iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1)], typeof col === 'number' ? sh(col, 1) : col, false);
}
// arbres ronds et sapins, partages avec le decor de la carte
// feuillu : houppier en plusieurs touffes, eclaire en haut a gauche, ombre portee
function arbre(g, cx, cy, s, col) {
  const [x, y] = iso(cx, cy, 0);
  const base = col || 0x5f8f3e;
  g.fillStyle = 'rgba(15,25,10,.28)';
  g.beginPath(); g.ellipse(x + 9 * s, y + 1, 14 * s, 5 * s, 0.15, 0, 7); g.fill();
  g.fillStyle = '#5a4030'; g.fillRect(x - 1.5 * s, y - 12 * s, 3 * s, 12 * s);
  const touffes = [[-6, -15, 7.5], [6, -16, 7.5], [0, -22, 8.5], [-3, -12, 6.5], [4, -11, 6]];
  for (const [dx, dy, r] of touffes) {
    const gx = x + dx * s, gy = y + dy * s;
    const gr = g.createRadialGradient(gx - r * s * 0.4, gy - r * s * 0.5, 0.5, gx, gy, r * s * 1.15);
    gr.addColorStop(0, sh(base, 1.3)); gr.addColorStop(0.6, sh(base, 0.95)); gr.addColorStop(1, sh(base, 0.6));
    g.fillStyle = gr; g.beginPath(); g.arc(gx, gy, r * s, 0, 7); g.fill();
  }
}
function sapin(g, cx, cy, s) {
  const [x, y] = iso(cx, cy, 0);
  g.fillStyle = 'rgba(15,25,10,.28)';
  g.beginPath(); g.ellipse(x + 10 * s, y + 1, 13 * s, 4 * s, 0.15, 0, 7); g.fill();
  g.fillStyle = '#4a3426'; g.fillRect(x - 1.5 * s, y - 7 * s, 3 * s, 7 * s);
  for (let i = 0; i < 4; i++) {
    const w = (10 - i * 2.2) * s, yb = y - 4 * s - i * 7 * s;
    g.beginPath(); g.moveTo(x - w, yb); g.lineTo(x + w * 0.9, yb + 1); g.lineTo(x, yb - 12 * s); g.closePath();
    const gr = g.createLinearGradient(x - w, 0, x + w, 0);
    gr.addColorStop(0, '#5a7f4a'); gr.addColorStop(0.5, '#3a5f38'); gr.addColorStop(1, '#233f27');
    g.fillStyle = gr; g.fill();
  }
}
PV.arbre = arbre; PV.sapin = sapin;

// variante stable par batiment (couleurs, orientation)
const vari = (b, n) => Math.abs((b.x * 7 + b.y * 13) % n);
// facades et toitures realistes : enduits, brique, bardage ; ardoise, tuile
const PASTELS = [0xe4dac6, 0xc9b596, 0xd6d2ca, 0xb87a58, 0xefeae0];
const TUILES = [0x4e535b, 0x8a4a36, 0x6b5446, 0x5a5f58, 0x9c5a40];

// ---------------------------------------------------------------- batiments
const D = {};

D.maison = (g, b, L) => {
  const mur = PASTELS[vari(b, 5)], toit = TUILES[vari(b, 5)];
  const axe = vari(b, 2) ? 'x' : 'y';
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  if (L >= 4) {                                 // jardin et haie
    sol(g, 0.05, 0.05, 0.95, 0.95, 0x8fd07a);
    box(g, 0.05, 0.9, 0.95, 0.97, 0, 4, 0x4f9a4a);
  }
  if (L >= 5) { box(g, 0.58, 0.12, 0.92, 0.5, 0, 12, 0xd8d0c4); }   // garage
  const h = L >= 3 ? 30 : 18;
  box(g, 0.18, 0.2, 0.8, 0.82, 0, h, mur);
  face(g, 'y', 0.82, 0.42, 0.56, 0, 11, '#6a4a34');                // porte
  box(g, 0.38, 0.82, 0.6, 0.92, 11.5, 12.8, 0x8a8e94);              // auvent
  fenetres(g, 'y', 0.82, 0.18, 0.8, 13, h - 2, 2, L >= 3 ? 2 : 1, '#7fb4dc');
  fenetres(g, 'x', 0.8, 0.2, 0.82, 4, h - 2, 2, L >= 3 ? 2 : 1, '#6d9fc6');
  if (L >= 2) box(g, 0.28, 0.3, 0.38, 0.4, h, h + 18, 0xb0715a);    // cheminee
  pignon(g, 0.18, 0.2, 0.8, 0.82, h, 14, toit, axe);
};

D.immeuble = (g, b, L) => {
  const col = [0xcbb99a, 0xa65a40, 0xd4d0c8, 0x8e959c][vari(b, 4)];
  const etages = 2 + L, H = etages * 12;
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  box(g, 0.14, 0.14, 0.86, 0.86, 0, H, col);
  face(g, 'y', 0.86, 0.4, 0.6, 0, 10, '#6a5a5a');
  fenetres(g, 'y', 0.86, 0.14, 0.86, 12, H - 2, 3, etages - 1, '#86b8dd');
  fenetres(g, 'x', 0.86, 0.14, 0.86, 2, H - 2, 3, etages, '#6f9fc4');
  // balcons en saillie un etage sur deux, avec garde-corps
  for (let e = 1; e < etages; e += 2) {
    const z = e * 12;
    box(g, 0.3, 0.86, 0.7, 0.96, z, z + 1.2, 0xc8c4bc);
    face(g, 'y', 0.96, 0.3, 0.7, z + 1.2, z + 5, 'rgba(60,70,80,.35)', 'rgba(230,230,225,.5)');
  }
  box(g, 0.4, 0.86, 0.6, 0.98, 10.5, 11.5, 0x8a8e94);               // auvent d'entree
  box(g, 0.12, 0.12, 0.88, 0.88, H, H + 3, 0x9a9690);            // acrotere
  if (L >= 3) {                                                    // toit vegetalise
    g.save(); g.translate(0, -H - 3);
    sol(g, 0.2, 0.2, 0.8, 0.8, 0x7fa65a);
    g.restore();
    arbre(g, 0.3, 0.3, 0.35, 0x5f8f3e);
  } else toitTechnique(g, 0.18, 0.18, 0.82, 0.82, H + 3, b.x + b.y);
  if (L >= 5) cylindre(g, 0.35, 0.35, 0.1, H + 3, H + 15, 0xa0a8b0);
};

D.villa = (g, b, L) => {
  const mur = [0xf6efe2, 0xf0e2cf][vari(b, 2)];
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  sol(g, 0.05, 0.05, 1.95, 1.95, 0x93d27e);
  // piscine
  sol(g, 0.25, 1.3, 1.25, 1.85, 0xe8e2d4);
  sol(g, 0.32, 1.37, 1.18, 1.78, 0x4fb8e0);
  const h = L >= 4 ? 34 : 22;
  box(g, 0.25, 0.2, 1.3, 1.15, 0, h, mur);
  fenetres(g, 'y', 1.15, 0.25, 1.3, 3, h - 2, 3, L >= 4 ? 2 : 1, '#7fb4dc');
  fenetres(g, 'x', 1.3, 0.2, 1.15, 3, h - 2, 2, L >= 4 ? 2 : 1, '#6d9fc6');
  pavillon(g, 0.25, 0.2, 1.3, 1.15, h, 16, 0xc8674a);
  box(g, 1.35, 0.3, 1.8, 0.95, 0, 16, mur);                         // aile
  fenetres(g, 'x', 1.8, 0.3, 0.95, 2, 14, 2, 1, '#6d9fc6');
  box(g, 1.33, 0.28, 1.82, 0.97, 16, 19, 0xb9aa98);
  if (L >= 3) { arbre(g, 1.55, 1.4, 0.8, 0x7fcf5a); arbre(g, 1.75, 1.75, 0.7, 0x6cbf5a); }
};

D.tour = (g, b, L) => {
  const H = 70 + L * 22;
  ombre(g, 0.2, 0.2, 1.8, 1.8);
  sol(g, 0.1, 0.1, 1.9, 1.9, '#c9ccd2');
  box(g, 0.35, 0.35, 1.65, 1.65, 0, H, 0x7fb2d9, sh(0x9cc6e6, 1));
  // bandeaux d'etages et reflets
  for (let z = 10; z < H; z += 9) {
    face(g, 'y', 1.65, 0.35, 1.65, z, z + 1.5, 'rgba(255,255,255,.35)');
    face(g, 'x', 1.65, 0.35, 1.65, z, z + 1.5, 'rgba(255,255,255,.22)');
  }
  face(g, 'y', 1.65, 0.45, 0.7, 4, H - 6, 'rgba(255,255,255,.18)');
  box(g, 0.3, 0.3, 1.7, 1.7, 0, 8, 0xd8dde4);
  box(g, 0.6, 0.6, 1.4, 1.4, H, H + 10, 0xdfe6ee);
  toitTechnique(g, 0.62, 0.62, 1.38, 1.38, H + 10, b.x);
  if (L >= 5) { box(g, 0.95, 0.95, 1.05, 1.05, H + 10, H + 40, 0xbfc6ce); }
};

D.boulangerie = (g, b, L) => {
  const store = [0xe0605a, 0x5a9ae0, 0x6ab86a][vari(b, 3)];
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  const h = L >= 3 ? 30 : 20;
  box(g, 0.16, 0.16, 0.84, 0.84, 0, h, 0xf1e4d0);
  face(g, 'y', 0.84, 0.22, 0.78, 2, 12, '#9fd0ee');
  face(g, 'y', 0.84, 0.44, 0.56, 0, 11, '#8a5a3a');
  if (L >= 3) fenetres(g, 'y', 0.84, 0.16, 0.84, 18, h - 2, 3, 1, '#7fb4dc');
  fenetres(g, 'x', 0.84, 0.16, 0.84, 4, h - 3, 2, L >= 3 ? 2 : 1, '#6d9fc6');
  // store raye qui deborde en pente
  for (let i = 0; i < 6; i++) {
    const u0 = 0.16 + i * 0.68 / 6, u1 = u0 + 0.68 / 6;
    poly(g, [iso(u0, 0.84, 15), iso(u1, 0.84, 15), iso(u1, 1.0, 10), iso(u0, 1.0, 10)], i % 2 ? '#ffffff' : sh(store, 1), false);
  }
  box(g, 0.14, 0.14, 0.86, 0.86, h, h + 3, 0xc9b59a);
  box(g, 0.25, 0.3, 0.37, 0.42, h + 3, h + 14, 0x9a8a80);
  if (L >= 2) face(g, 'x', 0.84, 0.3, 0.7, h - 8, h - 2, sh(store, 1));  // enseigne
};

D.restaurant = (g, b, L) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  const h = 22 + (L >= 4 ? 10 : 0);
  box(g, 0.2, 0.14, 0.86, 0.66, 0, h, 0xc9785a);
  fenetres(g, 'y', 0.66, 0.2, 0.86, 3, h - 2, 3, L >= 4 ? 2 : 1, '#ffe2a0');
  fenetres(g, 'x', 0.86, 0.14, 0.66, 3, h - 2, 2, L >= 4 ? 2 : 1, '#f5d58a');
  pignon(g, 0.2, 0.14, 0.86, 0.66, h, 10, 0x4f8a5a, 'x');
  // terrasse avec parasols
  sol(g, 0.14, 0.7, 0.9, 0.96, 0xe6dccb);
  const n = Math.min(3, L);
  for (let i = 0; i < n; i++) {
    const cx = 0.28 + i * 0.25;
    const [x, y] = iso(cx, 0.83, 0);
    g.fillStyle = '#6a5040'; g.fillRect(x - 0.5, y - 14, 1.5, 14);
    g.beginPath(); g.ellipse(x, y - 14, 8, 4, 0, 0, 7);
    g.fillStyle = i % 2 ? '#f3f0e6' : '#e36b5a'; g.fill(); g.strokeStyle = CONTOUR; g.stroke();
  }
};

D.supermarche = (g, b, L) => {
  const coul = [0xe0504a, 0x3a8ad0, 0x48a860][vari(b, 3)];
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  sol(g, 0.05, 1.2, 1.95, 1.95, '#9aa0a8');                        // parking
  for (let i = 0; i < 6; i++) {
    const u = 0.25 + i * 0.28;
    poly(g, [iso(u, 1.3), iso(u + 0.03, 1.3), iso(u + 0.03, 1.6), iso(u, 1.6)], '#eef0f2', false);
  }
  for (let i = 0; i < Math.min(L + 1, 5); i++) {
    voiture(g, 0.4 + i * 0.28, 1.45, 'y', [0xd9483b, 0x3f7fd0, 0xf2f2f0, 0x5aa85a, 0x3a414c][i], i % 2 ? -1 : 1, i % 3 ? 'citadine' : 'berline');
  }
  const h = 26 + (L >= 4 ? 8 : 0);
  box(g, 0.15, 0.15, 1.85, 1.1, 0, h, 0xeef1f4);
  face(g, 'y', 1.1, 0.15, 1.85, h - 7, h - 2, sh(coul, 1));
  face(g, 'y', 1.1, 0.35, 1.65, 2, 13, '#a9d6f0');
  face(g, 'y', 1.1, 0.85, 1.15, 0, 13, '#6a8aa0');
  face(g, 'x', 1.85, 0.15, 1.1, h - 7, h - 2, sh(coul, 0.85));
  box(g, 0.13, 0.13, 1.87, 1.12, h, h + 2, 0xc2c8ce);
  toitTechnique(g, 0.3, 0.25, 1.7, 1.0, h + 2, b.x + 3);
  if (L >= 3) for (let i = 0; i < 3; i++) box(g, 0.4 + i * 0.45, 0.4, 0.6 + i * 0.45, 0.6, h + 2, h + 8, 0xb0b8c0);
};

D.centre = (g, b, L) => {
  const H = 34 + L * 7;
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  sol(g, 0.05, 0.05, 1.95, 1.95, '#e2dccd');
  box(g, 0.15, 0.15, 1.85, 1.85, 0, H, 0xe9e2f0);
  for (let z = 6; z < H - 4; z += 12) {
    face(g, 'y', 1.85, 0.2, 1.8, z, z + 7, '#8ec4e8');
    face(g, 'x', 1.85, 0.2, 1.8, z, z + 7, '#76acd2');
  }
  face(g, 'y', 1.85, 0.8, 1.2, 0, 12, '#4a6a8a');
  const bannieres = [0xe0605a, 0xf0b040, 0x5aa0e0, 0x7ac070];
  for (let i = 0; i < 4; i++) face(g, 'x', 1.85, 0.3 + i * 0.4, 0.45 + i * 0.4, H - 22, H - 4, sh(bannieres[i], 1));
  box(g, 0.12, 0.12, 1.88, 1.88, H, H + 3, 0xc9c0d4);
  dome(g, 1, 1, 0.45, H + 3, 0xa8d8f0);
};

D.ferme = (g, b, L) => {
  // champs en sillons
  const c1 = [0x9bc95a, 0xe0c45a][vari(b, 2)], c2 = sh(c1, 0.82);
  sol(g, 0.05, 0.05, 1.95, 1.95, 0x8a6a45);
  for (let i = 0; i < 9; i++) {
    const y0 = 0.9 + i * 0.11;
    sol(g, 0.08, y0, 1.92, y0 + 0.07, i % 2 ? sh(c1, 1) : c2);
  }
  ombre(g, 0.15, 0.1, 1.05, 0.8);
  box(g, 0.15, 0.12, 1.0, 0.78, 0, 22, 0xb8453a);                  // grange
  face(g, 'y', 0.78, 0.4, 0.75, 0, 16, '#6a2a22');
  poly(g, [iso(0.4, 0.78, 0), iso(0.75, 0.78, 16)], null, 'rgba(255,255,255,.7)');
  poly(g, [iso(0.75, 0.78, 0), iso(0.4, 0.78, 16)], null, 'rgba(255,255,255,.7)');
  pignon(g, 0.15, 0.12, 1.0, 0.78, 22, 14, 0x6a4a3a, 'y');
  cylindre(g, 1.35, 0.4, 0.2, 0, 30 + L * 4, 0xd8dde2);
  dome(g, 1.35, 0.4, 0.2, 30 + L * 4, 0xb0b8c0);
  if (L >= 3) { cylindre(g, 1.7, 0.4, 0.15, 0, 24 + L * 3, 0xd8dde2); dome(g, 1.7, 0.4, 0.15, 24 + L * 3, 0xb0b8c0); }
  if (L >= 2) { box(g, 1.3, 1.1, 1.55, 1.3, 0, 8, 0x3f9a4a); cylindre(g, 1.36, 1.3, 0.06, 0, 6, 0x333333); }
};

D.scierie = (g, b, L) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  sol(g, 0.05, 0.05, 0.95, 0.95, '#b89a70');
  box(g, 0.14, 0.12, 0.7, 0.62, 0, 18, 0x9a6a45);
  face(g, 'y', 0.62, 0.25, 0.55, 0, 13, '#4a3020');
  pignon(g, 0.14, 0.12, 0.7, 0.62, 18, 10, 0x5a6a70, 'x');
  // piles de rondins
  const piles = Math.min(4, 1 + L);
  for (let i = 0; i < piles; i++) {
    const [x, y] = iso(0.3 + (i % 2) * 0.35, 0.8 + (i >> 1) * 0.1, 0);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3 - k; j++) {
      g.beginPath(); g.arc(x - 6 + j * 5 + k * 2.5, y - 3 - k * 4.5, 2.6, 0, 7);
      g.fillStyle = '#d8b07a'; g.fill(); g.strokeStyle = '#7a5030'; g.stroke();
    }
  }
  box(g, 0.74, 0.18, 0.9, 0.4, 0, 14, 0x8a8a8a);
};

// cabane en rondins et pile de buches (rendu 2D de secours)
D.bucheron = (g, b, L) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  sol(g, 0.05, 0.05, 0.95, 0.95, '#8a7a52');
  box(g, 0.16, 0.14, 0.66, 0.62, 0, 20, 0x8a5a34);
  face(g, 'y', 0.62, 0.36, 0.46, 0, 12, '#4a2e1a');
  pignon(g, 0.1, 0.1, 0.72, 0.68, 20, 12, 0x4a5a3a, 'x');
  const piles = Math.min(4, 1 + L);
  const [x, y] = iso(0.82, 0.55, 0);
  for (let k = 0; k < piles; k++) for (let j = 0; j < 4 - k; j++) {
    g.beginPath(); g.arc(x - 7 + j * 5 + k * 2.5, y - 3 - k * 4.5, 2.6, 0, 7);
    g.fillStyle = '#d8b07a'; g.fill(); g.strokeStyle = '#7a5030'; g.stroke();
  }
};

// plage (rendu 2D de secours) : formes simples
D.parasols = (g, b, L) => {
  for (const [x, y, c] of [[0.3, 0.3, '#d8403a'], [0.7, 0.6, '#2e78c8'], [0.3, 0.75, '#e8b020']].slice(0, 1 + Math.min(2, L))) {
    const [px, py] = iso(x, y, 0);
    g.strokeStyle = '#ddd'; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 12); g.stroke();
    g.fillStyle = c; g.beginPath(); g.ellipse(px, py - 12, 9, 4, 0, Math.PI, 0); g.fill();
  }
};
D.glacier = (g, b, L) => { ombre(g, 0.2, 0.2, 0.8, 0.8); box(g, 0.26, 0.24, 0.74, 0.66, 0, 16, 0xf6c8d4); box(g, 0.24, 0.22, 0.76, 0.68, 16, 18, 0xe0507a); };
D.secours = (g, b, L) => { ombre(g, 0.2, 0.2, 0.8, 0.8); box(g, 0.3, 0.3, 0.7, 0.66, 14, 24, 0xd83a32); box(g, 0.28, 0.28, 0.72, 0.68, 24, 25.5, 0xf4f1ea); };
D.paillote = (g, b, L) => { ombre(g, 0.1, 0.1, 0.9, 0.9); sol(g, 0.08, 0.08, 0.92, 0.92, '#a87a4a'); box(g, 0.28, 0.3, 0.72, 0.4, 0, 7, 0x6a4428); pignon(g, 0.1, 0.1, 0.9, 0.9, 14, 10, 0xd8b868, 'x'); };

// services publics (rendu 2D de secours) : volumes simples
for (const [id, coul, hh] of [['eolienne', 0xf2f2ee, 60], ['solaire', 0x1e3050, 4], ['centrale_bois', 0x9a6a48, 30], ['centrale_charbon', 0x8a8e94, 40],
  ['nucleaire', 0xd8d4cc, 50], ['pompe', 0x4aa0e0, 26], ['station_pompage', 0x4a90c8, 22], ['rejet', 0x7a7a72, 6], ['epuration', 0x5a8a6a, 8], ['traitement', 0x4f8a9a, 26], ['decharge', 0x7a6a50, 10],
  ['incinerateur', 0x8a7a6a, 36], ['mine', 0x5a6470, 30], ['cimetiere', 0x9a9890, 6], ['crematorium', 0xd4cfc6, 26], ['citrouille', 0xe07a22, 14], ['foret', 0x3a6a3c, 16], ['clinique', 0xf2f2f4, 22], ['lycee', 0xe8d8b8, 26], ['universite', 0xe2dccd, 34], ['deneigement', 0xd8a030, 22],
  ['tram', 0x3aa0d8, 10], ['depot_taxi', 0xf2c230, 16], ['aeroport', 0xd8dde4, 30], ['sapin', 0x2f6a3a, 40], ['arche_fleurs', 0xe86a9a, 20], ['chateau_sable', 0xe2c890, 16]]) {
  D[id] = (g, b) => {
    const n = PV.DEF[id].size, m = 0.15;
    ombre(g, m, m, n - m, n - m);
    if (id === 'eolienne') { box(g, 0.45, 0.45, 0.55, 0.55, 0, hh, coul); return; }
    box(g, m, m, n - m, n - m, 0, hh, coul);
  };
}

D.entrepot = (g, b, L) => {
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  sol(g, 0.05, 0.05, 1.95, 1.95, '#b8bcc0');
  const H = 24 + L * 3;
  box(g, 0.15, 0.2, 1.85, 1.3, 0, H, 0xc9a86a);
  for (let i = 0; i < 3; i++) face(g, 'y', 1.3, 0.3 + i * 0.52, 0.7 + i * 0.52, 0, 16, '#8a7050');
  // toit en voute : lamelles successives
  const N = 8;
  for (let i = N - 1; i >= 0; i--) {
    const a0 = Math.PI * i / N, a1 = Math.PI * (i + 1) / N;
    const ym = 0.75, R = 0.55;
    const y0 = ym - Math.cos(a0) * R, z0 = H + Math.sin(a0) * 16;
    const y1 = ym - Math.cos(a1) * R, z1 = H + Math.sin(a1) * 16;
    poly(g, [iso(0.13, y0, z0), iso(1.87, y0, z0), iso(1.87, y1, z1), iso(0.13, y1, z1)], sh(0x9aa6b0, 0.8 + 0.35 * Math.sin((a0 + a1) / 2 + 0.6)));
    poly(g, [iso(1.87, y0, H), iso(1.87, y0, z0), iso(1.87, y1, z1), iso(1.87, y1, H)], sh(0xc9a86a, 0.74), false);
  }
  for (let i = 0; i < Math.min(5, L + 1); i++) box(g, 0.3 + i * 0.3, 1.5, 0.5 + i * 0.3, 1.7, 0, 8 + (i % 2) * 5, 0xb08050);
};

D.usine = (g, b, L, t) => {
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  sol(g, 0.05, 0.05, 1.95, 1.95, '#a8acb0');
  const H = 26 + L * 3;
  box(g, 0.15, 0.5, 1.85, 1.8, 0, H, 0x8fa0b0);
  fenetres(g, 'y', 1.8, 0.15, 1.85, 4, H - 4, 5, 1, '#e8d890');
  fenetres(g, 'x', 1.85, 0.5, 1.8, 4, H - 4, 3, 1, '#d0c080');
  // toit en dents de scie
  for (let i = 0; i < 4; i++) {
    const x0 = 0.15 + i * 0.425, x1 = x0 + 0.425;
    poly(g, [iso(x0, 0.5, H), iso(x0, 1.8, H), iso(x1, 1.8, H + 10), iso(x1, 0.5, H + 10)], sh(0x7f8a95, 1.08));
    poly(g, [iso(x1, 0.5, H), iso(x1, 1.8, H), iso(x1, 1.8, H + 10), iso(x1, 0.5, H + 10)], '#a8d0ea');
  }
  const chem = L >= 3 ? 2 : 1;
  for (let i = 0; i < chem; i++) {
    const cx = 0.45 + i * 0.5, top = 60 + L * 6;
    cylindre(g, cx, 0.3, 0.1, 0, top, 0xd06a50);
    cylindre(g, cx, 0.3, 0.101, top - 12, top - 6, 0xf2f2f2);
    fumee(g, cx, 0.3, top, t + i * 1.3);
  }
};
function fumee(g, cx, cy, z, t) {
  const [x, y] = iso(cx, cy, z);
  for (let k = 0; k < 4; k++) {
    const p = ((t * 0.35 + k / 4) % 1);
    g.beginPath();
    g.arc(x + p * 16, y - p * 36, 4 + p * 9, 0, 7);
    g.fillStyle = 'rgba(235,235,240,' + (0.6 * (1 - p)) + ')';
    g.fill();
  }
}

D.ecole = (g, b, L) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  sol(g, 0.05, 0.62, 0.95, 0.95, '#e8a860');                        // cour
  const h = 20 + (L >= 3 ? 10 : 0);
  box(g, 0.12, 0.12, 0.88, 0.6, 0, h, 0xf0d27a);
  fenetres(g, 'y', 0.6, 0.12, 0.88, 3, h - 2, 4, L >= 3 ? 2 : 1, '#86b8dd');
  fenetres(g, 'x', 0.88, 0.12, 0.6, 3, h - 2, 2, L >= 3 ? 2 : 1, '#6f9fc4');
  pignon(g, 0.12, 0.12, 0.88, 0.6, h, 10, 0x4a6aa8, 'x');
  const [x, y] = iso(0.5, 0.6, h + 4);
  g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = CONTOUR; g.stroke();
  const [fx, fy] = iso(0.8, 0.85, 0);                                // drapeau
  g.fillStyle = '#777'; g.fillRect(fx, fy - 30, 1.5, 30);
  g.fillStyle = '#3a6ad0'; g.fillRect(fx + 1.5, fy - 30, 4, 7);
  g.fillStyle = '#fff'; g.fillRect(fx + 5.5, fy - 30, 4, 7);
  g.fillStyle = '#e04a4a'; g.fillRect(fx + 9.5, fy - 30, 4, 7);
};

D.pompiers = (g, b, L) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  const h = 24 + (L >= 4 ? 8 : 0);
  box(g, 0.12, 0.12, 0.72, 0.88, 0, h, 0xc9453b);
  for (let i = 0; i < 2; i++) {
    face(g, 'y', 0.88, 0.17 + i * 0.28, 0.4 + i * 0.28, 0, 15, '#e8e8e8');
    for (let k = 3; k < 15; k += 3) face(g, 'y', 0.88, 0.17 + i * 0.28, 0.4 + i * 0.28, k, k + 0.8, 'rgba(0,0,0,.18)');
  }
  box(g, 0.1, 0.1, 0.74, 0.9, h, h + 3, 0xe8e0d8);
  box(g, 0.74, 0.14, 0.9, 0.34, 0, h + 16 + L * 2, 0xb03a32);     // tour de sechage
  pavillon(g, 0.74, 0.14, 0.9, 0.34, h + 16 + L * 2, 6, 0x5a5a5a);
};

D.police = (g, b, L, t) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  const h = 24 + (L >= 3 ? 10 : 0);
  box(g, 0.14, 0.14, 0.86, 0.86, 0, h, 0x4a6fb5);
  face(g, 'y', 0.86, 0.14, 0.86, h - 8, h - 3, '#f2f2f2');
  face(g, 'y', 0.86, 0.42, 0.58, 0, 11, '#27406a');
  fenetres(g, 'x', 0.86, 0.14, 0.86, 3, h - 9, 3, L >= 3 ? 2 : 1, '#a9cff0');
  box(g, 0.12, 0.12, 0.88, 0.88, h, h + 3, 0xd8dde6);
  toitTechnique(g, 0.15, 0.15, 0.6, 0.85, h + 3, 2);
  const on = Math.floor(t * 3) % 2;
  box(g, 0.44, 0.44, 0.56, 0.56, h + 3, h + 8, on ? 0xff4040 : 0x4060ff);
};

D.hopital = (g, b, L) => {
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  const H = 34 + L * 8;
  box(g, 0.15, 0.2, 1.2, 1.8, 0, H, 0xf4f4f6);
  fenetres(g, 'y', 1.8, 0.15, 1.2, 4, H - 3, 3, Math.floor(H / 12), '#86b8dd');
  fenetres(g, 'x', 1.2, 0.2, 1.8, 4, H - 3, 4, Math.floor(H / 12), '#6f9fc4');
  box(g, 0.13, 0.18, 1.22, 1.82, H, H + 3, 0xd8dde4);
  toitTechnique(g, 0.2, 1.35, 1.1, 1.75, H + 3, 5);
  // croix rouge sur le toit
  g.save(); g.translate(0, -H - 3);
  sol(g, 0.6, 0.85, 0.76, 1.3, '#e04040'); sol(g, 0.45, 1.0, 0.91, 1.15, '#e04040');
  g.restore();
  box(g, 1.25, 0.2, 1.85, 1.1, 0, 20, 0xe8eef2);
  fenetres(g, 'x', 1.85, 0.2, 1.1, 3, 18, 2, 1, '#6f9fc4');
  // helipad
  g.save(); g.translate(0, -20);
  const [x, y] = iso(1.55, 0.65, 0);
  g.beginPath(); g.ellipse(x, y, 13, 6.5, 0, 0, 7); g.fillStyle = '#6a7078'; g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 8px sans-serif'; g.textAlign = 'center'; g.fillText('H', x, y + 3);
  g.restore();
};

D.mairie = (g, b, L) => {
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  sol(g, 0.05, 0.05, 1.95, 1.95, '#e6dcc6');
  const H = 30;
  box(g, 0.25, 0.25, 1.75, 1.45, 0, H, 0xf0e6d2);
  // colonnade sur la facade
  for (let i = 0; i < 6; i++) {
    const u = 0.35 + i * 0.26;
    face(g, 'y', 1.45, u, u + 0.08, 0, H - 4, '#fffaf0', CONTOUR);
  }
  face(g, 'y', 1.45, 0.85, 1.15, 0, 14, '#8a6a4a');
  fenetres(g, 'x', 1.75, 0.25, 1.45, 6, H - 4, 3, 2, '#86b8dd');
  box(g, 0.2, 0.2, 1.8, 1.5, H, H + 4, 0xd8cdb6);
  pignon(g, 0.2, 1.05, 1.8, 1.5, H + 4, 10, 0xd8cdb6, 'x');
  box(g, 0.75, 0.55, 1.25, 1.05, H + 4, H + 16, 0xf0e6d2);
  dome(g, 1, 0.8, 0.28, H + 16, 0x6a9ad0);
  const [x, y] = iso(1, 0.8, H + 16 + 27);
  g.fillStyle = '#666'; g.fillRect(x, y - 14, 1.5, 14);
  g.fillStyle = '#3a6ad0'; g.fillRect(x + 1.5, y - 14, 4, 7);
  g.fillStyle = '#fff'; g.fillRect(x + 5.5, y - 14, 4, 7);
  g.fillStyle = '#e04a4a'; g.fillRect(x + 9.5, y - 14, 4, 7);
};

D.parc = (g, b, L, t) => {
  sol(g, 0.02, 0.02, 0.98, 0.98, 0x8fd46e);
  poly(g, [iso(0.42, 0.02), iso(0.58, 0.02), iso(0.58, 0.98), iso(0.42, 0.98)], '#e8d8b0', false);
  poly(g, [iso(0.02, 0.42), iso(0.98, 0.42), iso(0.98, 0.58), iso(0.02, 0.58)], '#e8d8b0', false);
  if (L >= 2) {                                              // fontaine
    cylindre(g, 0.5, 0.5, 0.16, 0, 4, 0xd8d0c0);
    const [x, y] = iso(0.5, 0.5, 4);
    g.beginPath(); g.ellipse(x, y, 13, 6.5, 0, 0, 7); g.fillStyle = '#5ab8e8'; g.fill();
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.8 + k / 3) % 1;
      g.fillStyle = 'rgba(200,235,255,' + (1 - p) + ')';
      g.beginPath(); g.arc(x + (k - 1) * 4 * p, y - 12 * Math.sin(p * Math.PI), 1.6, 0, 7); g.fill();
    }
  }
  const pos = [[0.2, 0.2], [0.8, 0.22], [0.22, 0.8], [0.78, 0.8]];
  const nb = Math.min(4, 1 + L);
  for (let i = 0; i < nb; i++) {
    if (i === 1 && L >= 3) sapin(g, pos[i][0], pos[i][1], 0.7);
    else arbre(g, pos[i][0], pos[i][1], 0.75, [0x6cbf5a, 0x8acb4a, 0x5fae62, 0xe08aa0][i]);
  }
  if (L >= 4) box(g, 0.62, 0.62, 0.72, 0.68, 0, 3, 0x8a5a3a);   // banc
};

D.cinema = (g, b, L, t) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  const h = 30 + L * 3;
  box(g, 0.14, 0.14, 0.86, 0.86, 0, h, 0x5a3d6e);
  face(g, 'y', 0.86, 0.2, 0.8, 14, 24, '#f6e6a0');
  // ampoules du fronton qui clignotent
  for (let i = 0; i < 8; i++) {
    const [x, y] = iso(0.22 + i * 0.08, 0.86, 25.5);
    g.fillStyle = (i + Math.floor(t * 4)) % 2 ? '#ffe070' : '#a07830';
    g.fillRect(x - 1, y - 1, 2, 2);
  }
  face(g, 'y', 0.86, 0.4, 0.6, 0, 11, '#2a1a3a');
  face(g, 'x', 0.86, 0.3, 0.7, 6, h - 6, '#e05a7a');
  box(g, 0.12, 0.12, 0.88, 0.88, h, h + 3, 0x7a5a8e);
  toitTechnique(g, 0.15, 0.15, 0.85, 0.85, h + 3, 1);
};

D.stade = (g, b, L) => {
  sol(g, 0.05, 0.05, 1.95, 1.95, '#c9ccd2');
  const [cx, cy] = iso(1, 1, 0);
  const rx = 0.85 * KX, ry = 0.85 * KY, H = 14 + L * 3;
  // gradins : anneau en relief
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fillStyle = '#b9bec6'; g.fill();
  g.beginPath(); g.ellipse(cx, cy - H, rx, ry, 0, 0, 7); g.fillStyle = '#e8ebef'; g.fill(); g.strokeStyle = CONTOUR; g.stroke();
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI); g.lineTo(cx - rx, cy - H); g.ellipse(cx, cy - H, rx, ry, 0, Math.PI, 0, true); g.closePath();
  g.fillStyle = '#9aa2ae'; g.fill(); g.stroke();
  const rangs = ['#e05a5a', '#f2f2f2', '#4a7ad0'];
  for (let i = 0; i < 3; i++) {
    g.beginPath(); g.ellipse(cx, cy - H, rx * (0.92 - i * 0.07), ry * (0.92 - i * 0.07), 0, 0, 7);
    g.fillStyle = rangs[i]; g.fill();
  }
  g.beginPath(); g.ellipse(cx, cy - H + 3, rx * 0.68, ry * 0.68, 0, 0, 7); g.fillStyle = '#4fae4a'; g.fill();
  g.strokeStyle = 'rgba(255,255,255,.8)';
  g.beginPath(); g.ellipse(cx, cy - H + 3, rx * 0.2, ry * 0.2, 0, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(cx - rx * 0.34, cy - H + 3 - ry * 0.34); g.lineTo(cx + rx * 0.34, cy - H + 3 + ry * 0.34); g.stroke();
  if (L >= 3) for (const [px, py] of [[0.2, 0.2], [1.8, 1.8]]) {
    const [x, y] = iso(px, py, 0);
    g.fillStyle = '#777'; g.fillRect(x - 1, y - 50, 2, 50);
    g.fillStyle = '#fff6c0'; g.fillRect(x - 5, y - 54, 10, 5);
  }
};

D.foire = (g, b, L, t) => {
  sol(g, 0.05, 0.05, 1.95, 1.95, '#e8d8b0');
  // chapiteaux
  const tentes = [[0.45, 1.5, 0xe05a5a], [1.5, 1.45, 0x4a8ad0], [0.5, 0.5, 0xf0b040]];
  for (let i = 0; i < Math.min(3, L); i++) {
    const [x, y, c] = tentes[i];
    cylindre(g, x, y, 0.25, 0, 10, 0xf6f0e6);
    cone(g, x, y, 0.28, 10, 18, c);
  }
  // grande roue qui tourne
  const R = 26 + L * 3;
  const [x, y] = iso(1.35, 0.7, 0);
  const hy = y - R - 8;
  g.strokeStyle = '#8a8f98'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x - 12, y); g.lineTo(x, hy); g.lineTo(x + 12, y); g.stroke();
  g.strokeStyle = '#d0d4da'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(x, hy, R, 0, 7); g.stroke();
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = t * 0.4 + i * Math.PI * 2 / n;
    const ex = x + Math.cos(a) * R, ey = hy + Math.sin(a) * R;
    g.strokeStyle = 'rgba(200,205,212,.8)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, hy); g.lineTo(ex, ey); g.stroke();
    g.fillStyle = ['#e05a5a', '#f0b040', '#4a8ad0', '#7ac070'][i % 4];
    g.beginPath(); g.roundRect ? g.roundRect(ex - 3.5, ey, 7, 6, 2) : g.rect(ex - 3.5, ey, 7, 6); g.fill();
  }
  g.lineWidth = 1;
};

D.statue = (g, b, L) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  sol(g, 0.05, 0.05, 0.95, 0.95, '#d8d2c2');
  box(g, 0.28, 0.28, 0.72, 0.72, 0, 16, 0xd8cdb6);
  box(g, 0.34, 0.34, 0.66, 0.66, 16, 24, 0xc9bda4);
  const vert = 0x6fb8a0;
  cylindre(g, 0.5, 0.5, 0.1, 24, 52 + L * 3, vert);                // corps
  const [x, y] = iso(0.5, 0.5, 58 + L * 3);
  g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = sh(vert, 1.05); g.fill(); g.strokeStyle = CONTOUR; g.stroke();
  g.strokeStyle = sh(vert, 0.9); g.lineWidth = 3;
  g.beginPath(); g.moveTo(x + 4, y + 8); g.lineTo(x + 9, y - 10); g.stroke(); g.lineWidth = 1;
  g.beginPath(); g.arc(x + 9, y - 13, 3, 0, 7); g.fillStyle = '#ffd24a'; g.fill();
};

D.panorama = (g, b, L) => {
  ombre(g, 0.2, 0.2, 0.8, 0.8);
  const H = 110 + L * 12;
  cylindre(g, 0.5, 0.5, 0.2, 0, 10, 0xd8dde4);
  cylindre(g, 0.5, 0.5, 0.08, 10, H, 0xeef0f4);
  const [x, y] = iso(0.5, 0.5, H - 8);
  const gr = g.createRadialGradient(x - 4, y - 4, 1, x, y, 14);
  gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#e0708a');
  g.beginPath(); g.arc(x, y, 12, 0, 7); g.fillStyle = gr; g.fill(); g.strokeStyle = CONTOUR; g.stroke();
  g.fillStyle = '#999'; g.fillRect(x - 0.75, y - 38, 1.5, 26);
};

D.observatoire = (g, b, L) => {
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  sol(g, 0.05, 0.05, 1.95, 1.95, '#d8d2c2');
  box(g, 0.3, 0.3, 1.7, 1.7, 0, 22 + L * 2, 0xe6e0d6);
  fenetres(g, 'y', 1.7, 0.3, 1.7, 4, 18 + L * 2, 5, 1, '#86b8dd');
  fenetres(g, 'x', 1.7, 0.3, 1.7, 4, 18 + L * 2, 5, 1, '#6f9fc4');
  const z = 22 + L * 2;
  cylindre(g, 1, 1, 0.55, z, z + 8, 0xd0cac0);
  dome(g, 1, 1, 0.52, z + 8, 0xf2f4f8);
  const [x, y] = iso(1, 1, z + 8);
  g.fillStyle = '#3a4050';
  g.beginPath(); g.moveTo(x - 3, y - 2); g.lineTo(x + 3, y - 2); g.lineTo(x + 2, y - 36); g.lineTo(x - 2, y - 36); g.fill();
};

D.chateau = (g, b, L) => {
  ombre(g, 0.1, 0.1, 1.9, 1.9);
  sol(g, 0.05, 0.05, 1.95, 1.95, '#9ad07e');
  const pierre = 0xd8d0c0, H = 26 + L * 3;
  box(g, 0.2, 0.2, 1.8, 1.8, 0, 16, pierre);                       // remparts
  for (let i = 0; i < 7; i++) {
    const u = 0.25 + i * 0.22;
    box(g, u, 1.72, u + 0.1, 1.8, 16, 21, pierre);
    box(g, 1.72, u, 1.8, u + 0.1, 16, 21, pierre);
  }
  face(g, 'y', 1.8, 0.85, 1.15, 0, 12, '#6a4a30');
  box(g, 0.6, 0.6, 1.4, 1.4, 0, H + 14, 0xe6dfd2);                 // donjon
  fenetres(g, 'y', 1.4, 0.6, 1.4, 20, H + 10, 2, 1, '#4a5a7a');
  pavillon(g, 0.6, 0.6, 1.4, 1.4, H + 14, 22, 0x4a6ab0);
  for (const [cx, cy] of [[0.25, 0.25], [1.75, 0.25], [0.25, 1.75], [1.75, 1.75]]) {
    cylindre(g, cx, cy, 0.16, 0, H, pierre);
    cone(g, cx, cy, 0.19, H, 20, 0x4a6ab0);
  }
};

// ---------------------------------------------------------------- paysage
// montagne en facettes : base en losange, sommet decale, calotte de neige
function montagne(g, cx, cy, r, h, graine) {
  const j = (k) => ((Math.sin(graine * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  const sx = cx + (j(1) - 0.5) * r * 0.5, sy = cy + (j(2) - 0.5) * r * 0.5;
  const N = iso(cx - r, cy - r * (0.8 + j(3) * 0.4)), E = iso(cx + r * (0.8 + j(4) * 0.4), cy - r);
  const Sd = iso(cx + r, cy + r), W = iso(cx - r, cy + r * (0.8 + j(5) * 0.4));
  const top = iso(sx, sy, h);
  const roche = [0x8a9aa8, 0x7d8c7a, 0x9a948a][Math.floor(j(6) * 3)];
  // faces arriere puis avant
  poly(g, [N, E, top], sh(roche, 0.95), 'rgba(40,40,50,.18)');
  poly(g, [N, W, top], sh(roche, 1.08), 'rgba(40,40,50,.18)');
  poly(g, [W, Sd, top], sh(roche, 0.9), 'rgba(40,40,50,.18)');
  poly(g, [Sd, E, top], sh(roche, 0.7), 'rgba(40,40,50,.18)');
  // pied herbeux
  const k = 0.28, mix = (a, b) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  poly(g, [W, Sd, mix(Sd, top), mix(W, top)], 'rgba(110,160,90,.55)', false);
  poly(g, [Sd, E, mix(E, top), mix(Sd, top)], 'rgba(80,130,70,.55)', false);
  // neige au sommet des plus hautes
  if (h > 70) {
    const n = 0.3 + j(7) * 0.1, m2 = (a) => [top[0] + (a[0] - top[0]) * n, top[1] + (a[1] - top[1]) * n];
    poly(g, [m2(W), m2(Sd), top], '#f4f7fb', false);
    poly(g, [m2(Sd), m2(E), top], '#d8e2ec', false);
    poly(g, [m2(N), m2(W), top], '#ffffff', false);
  }
}
PV.montagne = montagne;

// entree du tunnel : facade de pierre dans la montagne, face a la ville
PV.tunnel = function (g, x, y) {
  const y1 = y + 1, z = 34;
  box(g, x - 1.6, y + 0.2, x + 2.6, y1, 0, z, 0x9a948a);
  // pierres de la facade
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
    const u = x - 1.6 + c * 0.7 + (r % 2) * 0.35;
    face(g, 'y', y1, u, Math.min(x + 2.6, u + 0.66), r * 8.5, r * 8.5 + 8, sh(0xa8a296, 0.9 + ((r * 7 + c * 3) % 5) * 0.04), 'rgba(60,55,50,.25)');
  }
  // arche sombre au-dessus de la route
  const [ax, ay] = iso(x + 0.5, y1, 0);
  const w = TW * 0.36, hh = 22;
  g.save();
  g.translate(ax, ay);
  g.transform(1, 0.5, 0, 1, 0, 0);                     // la face gauche descend vers la droite
  g.beginPath();
  g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -hh + w / 2);
  g.arc(0, -hh + w / 2, w / 2, Math.PI, 0);
  g.lineTo(w / 2, 0); g.closePath();
  const gr = g.createLinearGradient(0, -hh, 0, 0);
  gr.addColorStop(0, '#15161a'); gr.addColorStop(1, '#2e3036');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = '#d8d0c0'; g.lineWidth = 2.5; g.stroke(); g.lineWidth = 1;
  // petites lumieres dans le tunnel
  g.fillStyle = '#ffd97a';
  for (let i = 0; i < 3; i++) g.fillRect(-w / 2 + 3 + i * (w - 8) / 2, -hh + 4, 2, 1.5);
  g.restore();
  // panneau
  const [px, py] = iso(x + 1.9, y1 + 0.05, 0);
  g.fillStyle = '#6a6a6a'; g.fillRect(px, py - 20, 1.5, 20);
  g.fillStyle = '#2f7ad0'; g.fillRect(px - 10, py - 30, 22, 10);
  g.fillStyle = '#fff'; g.font = 'bold 6px system-ui'; g.textAlign = 'center'; g.fillText(PV.t('VILLE'), px + 1, py - 23);
};

PV.lampadaire = function (g, x, y) {
  const [bx, by] = iso(x, y, 0);
  g.fillStyle = 'rgba(30,40,30,.18)'; g.beginPath(); g.ellipse(bx + 2, by, 3, 1.3, 0, 0, 7); g.fill();
  g.fillStyle = '#4a5058'; g.fillRect(bx - 0.8, by - 26, 1.6, 26);
  g.fillRect(bx - 0.8, by - 26, 6, 1.4);
  g.fillStyle = '#fff2b0'; g.beginPath(); g.ellipse(bx + 5, by - 24.5, 2.4, 1.4, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(40,40,50,.4)'; g.stroke();
};

const TENUES = ['#e05a5a', '#4a8ad0', '#f0b040', '#5aa85a', '#9a6ac0', '#f2f2f2', '#e98ab0', '#3a414c'];
PV.pieton = function (g, x, y, t, k, marche) {
  const [bx, by] = iso(x, y, 0);
  const pas = marche ? Math.sin(t * 9 + k) : 0;
  g.fillStyle = 'rgba(30,40,30,.2)'; g.beginPath(); g.ellipse(bx, by, 2.4, 1, 0, 0, 7); g.fill();
  g.strokeStyle = '#3a3a44'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(bx - 0.6, by - 4); g.lineTo(bx - 0.6 + pas * 1.2, by);
  g.moveTo(bx + 0.6, by - 4); g.lineTo(bx + 0.6 - pas * 1.2, by); g.stroke(); g.lineWidth = 1;
  g.fillStyle = TENUES[k % TENUES.length];
  g.beginPath(); g.roundRect ? g.roundRect(bx - 1.8, by - 9.5, 3.6, 6, 1.4) : g.rect(bx - 1.8, by - 9.5, 3.6, 6); g.fill();
  g.fillStyle = ['#f2d0b0', '#c8946a', '#8a5a3a', '#f0c8a0'][k % 4];
  g.beginPath(); g.arc(bx, by - 11.5, 1.9, 0, 7); g.fill();
};

PV.buisson = function (g, x, y, s) {
  const [bx, by] = iso(x, y, 0);
  g.fillStyle = 'rgba(30,50,20,.2)'; g.beginPath(); g.ellipse(bx + 2, by, 9 * s, 3.5 * s, 0, 0, 7); g.fill();
  for (const [dx, dy, r] of [[-4, -3, 5], [4, -3, 5], [0, -6, 6]]) {
    const gr = g.createRadialGradient(bx + dx * s - 2, by + dy * s - 2, 1, bx + dx * s, by + dy * s, r * s);
    gr.addColorStop(0, '#7a9e56'); gr.addColorStop(1, '#3d6433');
    g.fillStyle = gr; g.beginPath(); g.arc(bx + dx * s, by + dy * s, r * s, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(235,225,200,.7)';
  g.fillRect(bx - 3 * s, by - 7 * s, 1.2, 1.2); g.fillRect(bx + 3 * s, by - 5 * s, 1.2, 1.2);
};

// Pancarte d'agence immobiliere sur un terrain achetable : deux poteaux, un
// bandeau rouge « A VENDRE », le prix en gros (vert si on peut l'acheter).
// Elle garde une taille lisible meme de loin, et se balance doucement
// quand le terrain est abordable, pour attirer l'oeil.
PV.panneauVente = function (g, x, y, prix, abordable) {
  const [bx, by] = iso(x, y, 0);
  const dpr = window.devicePixelRatio || 1, zoom = (g.getTransform ? Math.abs(g.getTransform().a) : dpr) / dpr;
  const k = Math.max(1, Math.min(1.9, 1 / Math.max(0.3, zoom)));          // (de loin, un peu plus grande)
  const t = performance.now() / 1000, bal = abordable ? Math.sin(t * 2.2 + x * 0.7 + y) * 0.05 : 0;
  g.save();
  g.translate(bx, by); g.scale(k, k);
  // ombre au sol
  g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(0, 1, 17, 5, 0, 0, 7); g.fill();
  // poteaux (cote eclaire, cote ombre)
  for (const px of [-13, 11]) { g.fillStyle = '#8a5a34'; g.fillRect(px, -26, 2.2, 27); g.fillStyle = '#5e3c22'; g.fillRect(px + 2.2, -26, 1.2, 27); }
  g.rotate(bal);
  // planche : epaisseur, fond creme, bandeau rouge
  const W = 46, H = 30, X = -W / 2, Y = -52;
  g.fillStyle = '#b9ab92'; g.beginPath(); g.roundRect ? g.roundRect(X + 1.5, Y + 2, W, H, 3) : g.rect(X + 1.5, Y + 2, W, H); g.fill();
  g.fillStyle = '#fbf6ea'; g.beginPath(); g.roundRect ? g.roundRect(X, Y, W, H, 3) : g.rect(X, Y, W, H); g.fill();
  g.fillStyle = abordable ? '#d23b2f' : '#8f8a82';
  g.beginPath(); g.roundRect ? g.roundRect(X, Y, W, 11, [3, 3, 0, 0]) : g.rect(X, Y, W, 11); g.fill();
  g.strokeStyle = 'rgba(60,40,20,.35)'; g.lineWidth = 0.8; g.beginPath(); g.roundRect ? g.roundRect(X, Y, W, H, 3) : g.rect(X, Y, W, H); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = '800 7px Barlow, system-ui'; g.fillText(PV.t('À VENDRE'), 0, Y + 5.8);
  g.fillStyle = abordable ? '#1f7a3a' : '#b4561e'; g.font = '800 11px Barlow, system-ui'; g.fillText(prix, -3, Y + 20.5);
  // piece de monnaie
  const cx = g.measureText(prix).width / 2 + 3;
  g.fillStyle = '#e8b830'; g.beginPath(); g.arc(cx, Y + 20.5, 3.4, 0, 7); g.fill();
  g.fillStyle = '#b8861a'; g.beginPath(); g.arc(cx, Y + 20.5, 1.6, 0, 7); g.fill();
  g.restore();
};

// ---------------------------------------------------------------- vehicules
// Repere du vehicule : u = longueur (avant en +u), v = largeur, z en pixels.
// Chaque piece est un solide convexe decrit par ses faces ; on ne dessine
// que les faces tournees vers la camera, eclairees selon leur orientation.
const ZT = 31;                                   // pixels de z par case
const VUE = [0.612, 0.612, 0.5];                 // direction de la camera
function repere(cx, cy, axe, sens) {
  return axe === 'x'
    ? (u, v, z) => [cx + u * sens, cy + v * sens, z]
    : (u, v, z) => [cx - v * sens, cy + u * sens, z];
}
function normale(p) {
  const a = p[0], b = p[1], c = p[2];
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = (b[2] - a[2]) / ZT;
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = (c[2] - a[2]) / ZT;
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}
// memes intensites que les batiments : droite 0.74, gauche 0.9, dessus 1.06
function lumiere(n) {
  const p = [Math.max(0, n[0]), Math.max(0, n[1]), Math.max(0, n[2])];
  const s = p[0] + p[1] + p[2];
  return s ? (0.74 * p[0] + 0.9 * p[1] + 1.06 * p[2]) / s : 0.6;
}
// solide : liste de faces [points (sens direct vu de l'exterieur), couleur]
function solide(g, P, faces) {
  for (const [pts, col, opts] of faces) {
    const w = pts.map(q => P(q[0], q[1], q[2]));
    const n = normale(w);
    if (n[0] * VUE[0] + n[1] * VUE[1] + n[2] * VUE[2] <= 0.02) continue;
    const f = typeof col === 'string' ? col : sh(col, lumiere(n) * ((opts && opts.k) || 1));
    poly(g, w.map(q => iso(q[0], q[1], q[2])), f, 'rgba(30,25,40,.22)');
  }
}
// prisme a bords chanfreines (carrosserie arrondie)
function caisse(u0, u1, w, z0, z1, zc, b, col) {
  const bas = [[u0, -w, z0], [u1, -w, z0], [u1, w, z0], [u0, w, z0]];
  const mil = [[u0, -w, zc], [u1, -w, zc], [u1, w, zc], [u0, w, zc]];
  const hau = [[u0 + b, -w + b * 0.6, z1], [u1 - b, -w + b * 0.6, z1], [u1 - b, w - b * 0.6, z1], [u0 + b, w - b * 0.6, z1]];
  const faces = [[[hau[0], hau[1], hau[2], hau[3]], col]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    faces.push([[bas[i], bas[j], mil[j], mil[i]], col]);
    faces.push([[mil[i], mil[j], hau[j], hau[i]], col]);
  }
  return faces;
}
// habitacle : trapeze (pare-brise et lunette inclines), vitres sur les cotes
function habitacle(ua, ub, fa, fb, w, wt, z0, z1, col, vitre) {
  const bas = [[ua, -w, z0], [ub, -w, z0], [ub, w, z0], [ua, w, z0]];
  const hau = [[fa, -wt, z1], [fb, -wt, z1], [fb, wt, z1], [fa, wt, z1]];
  return [
    [[hau[0], hau[1], hau[2], hau[3]], col, { k: 1.06 }],     // pavillon
    [[bas[0], bas[1], hau[1], hau[0]], vitre],               // cote -v
    [[bas[2], bas[3], hau[3], hau[2]], vitre],               // cote +v
    [[bas[1], bas[2], hau[2], hau[1]], vitre],               // pare-brise
    [[bas[3], bas[0], hau[0], hau[3]], vitre]                // lunette arriere
  ];
}
const MODELES = {
  berline: { L: 0.2, W: 0.082, z1: 6.5, cab: [-0.115, 0.06, -0.085, 0.02], zc: 10.5 },
  citadine: { L: 0.15, W: 0.078, z1: 6.5, cab: [-0.12, 0.05, -0.095, 0.0], zc: 11 },
  taxi: { L: 0.2, W: 0.082, z1: 6.5, cab: [-0.115, 0.06, -0.085, 0.02], zc: 10.5, signe: true },
  camionnette: { L: 0.21, W: 0.086, z1: 7, fourgon: true },
  bus: { L: 0.32, W: 0.095, bus: true },
  suv: { L: 0.21, W: 0.09, z1: 7.5, cab: [-0.12, 0.065, -0.09, 0.03], zc: 12 },
  camion: { L: 0.3, W: 0.1, z1: 7, fourgon: true },
  scooter: { L: 0.08, W: 0.03, z1: 5, cab: [-0.05, 0.02, -0.04, 0.01], zc: 9 }
};
PV.MODELES = Object.keys(MODELES);
MODELES.pompier = { L: 0.27, W: 0.096, z1: 7, fourgon: true };      // (pas tire au hasard pour les voitures)
function voiture(g, cx, cy, axe, col, sens, modele) {
  sens = sens || 1;
  const m = MODELES[modele] || MODELES.berline;
  const P = repere(cx, cy, axe, sens);
  const L = m.L, W = m.W;
  // ombre douce au sol
  const [ox, oy] = iso(cx + 0.03, cy + 0.03, 0);
  const pas = Math.hypot(TW / 2, TH / 2);                // longueur ecran d'une case
  g.save(); g.translate(ox, oy);
  g.rotate(axe === 'x' ? Math.atan2(TH / 2, TW / 2) : Math.atan2(TH / 2, -TW / 2));
  g.beginPath(); g.ellipse(0, 0, (L + 0.02) * pas, (W + 0.02) * pas * 0.55, 0, 0, 7);
  g.fillStyle = 'rgba(20,25,35,.28)'; g.fill(); g.restore();
  // roues : les quatre, celles de l'autre cote sont cachees par la caisse
  const ru = L * 0.64;
  for (const u of [-ru, ru]) for (const v of [-W, W]) {
    const [x, y] = iso(...P(u, v * 0.98, 2.3));
    g.beginPath(); g.ellipse(x, y, 2.4, 2.2, 0, 0, 7);
    g.fillStyle = '#23262d'; g.fill();
    g.beginPath(); g.ellipse(x, y, 0.9, 0.9, 0, 0, 7); g.fillStyle = '#a8aeb6'; g.fill();
  }
  const vitre = '#a6d8f0';
  if (m.bus) {
    solide(g, P, caisse(-L, L, W, 2, 18, 15.5, 0.02, col));
    // bandeau de vitres sur tout le cote, visible du bon cote seulement
    const ev = 0.001;
    solide(g, P, [
      [[[-L + 0.03, W + ev, 8.5], [L - 0.06, W + ev, 8.5], [L - 0.06, W + ev, 13.5], [-L + 0.03, W + ev, 13.5]].reverse(), vitre],
      [[[-L + 0.03, -W - ev, 8.5], [L - 0.06, -W - ev, 8.5], [L - 0.06, -W - ev, 13.5], [-L + 0.03, -W - ev, 13.5]], vitre],
      [[[L + ev, -W + 0.015, 7.5], [L + ev, W - 0.015, 7.5], [L + ev, W - 0.015, 14.5], [L + ev, -W + 0.015, 14.5]], vitre],
      [[[-L - ev, W - 0.015, 9], [-L - ev, -W + 0.015, 9], [-L - ev, -W + 0.015, 14], [-L - ev, W - 0.015, 14]], vitre]
    ]);
  } else if (m.fourgon) {
    solide(g, P, caisse(-L, L, W, 2, 7, 5.5, 0.015, col));
    solide(g, P, caisse(-L + 0.005, 0.08, W - 0.004, 6.5, 14.5, 13.2, 0.012, col));
    solide(g, P, habitacle(0.08, 0.15, 0.08, 0.105, W - 0.008, W - 0.02, 7, 13.2, col, vitre));
  } else {
    solide(g, P, caisse(-L, L, W, 2, m.z1, m.z1 - 1.5, 0.022, col));
    const [a, b, c, d] = m.cab;
    solide(g, P, habitacle(a, b, c, d, W - 0.01, W - 0.026, m.z1, m.zc, col, vitre));
    if (m.signe) solide(g, P, caisse(-0.055, -0.005, 0.038, m.zc, m.zc + 2.6, m.zc + 1.8, 0.006, 0xfff2a0));
  }
  // phares a l'avant, feux a l'arriere : sur la face tournee vers nous
  const zl = m.bus ? 4.5 : 4;
  const avant = normale([P(L, -1, 0), P(L, 1, 0), P(L, 1, 1)]);
  const [fu, fc] = (avant[0] * VUE[0] + avant[1] * VUE[1]) > 0 ? [L + 0.002, '#fff4c2'] : [-L - 0.002, '#e8403a'];
  for (const v of [-W * 0.62, W * 0.62]) {
    const [x, y] = iso(...P(fu, v, zl));
    g.fillStyle = fc; g.fillRect(x - 1.1, y - 0.8, 2.2, 1.6);
  }
}
PV.voiture = voiture;

// ---------------------------------------------------------------- chantier
function chantier(g, n, p, t) {
  sol(g, 0.05, 0.05, n - 0.05, n - 0.05, '#c8b89a');
  box(g, 0.12, 0.12, n - 0.12, n - 0.12, 0, 3, 0xa8a8a8);
  const H = 8 + p * (n > 1 ? 40 : 26);
  box(g, 0.2, 0.2, n - 0.2, n - 0.2, 3, H, 0xd8c8a8);
  // echafaudage
  g.strokeStyle = '#d08a30'; g.lineWidth = 1.2;
  const pts = [[0.15, n - 0.15], [n - 0.15, n - 0.15], [n - 0.15, 0.15]];
  for (const [px, py] of pts) {
    const a = iso(px, py, 0), b2 = iso(px, py, H + 6);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b2[0], b2[1]); g.stroke();
  }
  for (let z = 8; z < H + 6; z += 8) {
    const a = iso(0.15, n - 0.15, z), m = iso(n - 0.15, n - 0.15, z), c = iso(n - 0.15, 0.15, z);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(m[0], m[1]); g.lineTo(c[0], c[1]); g.stroke();
  }
  g.lineWidth = 1;
  if (n > 1) {                                            // grue
    const base = iso(0.3, 0.3, 0), haut = iso(0.3, 0.3, 90);
    g.strokeStyle = '#f0b020'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(base[0], base[1]); g.lineTo(haut[0], haut[1]); g.stroke();
    const a = Math.sin(t * 0.5) * 0.8;
    const bx = haut[0] + Math.cos(a) * 55, by = haut[1] + Math.sin(a) * 12;
    g.beginPath(); g.moveTo(haut[0] - Math.cos(a) * 15, haut[1] - Math.sin(a) * 3); g.lineTo(bx, by); g.stroke();
    g.lineWidth = 1; g.strokeStyle = '#555';
    g.beginPath(); g.moveTo(bx - 8, by); g.lineTo(bx - 8, by + 25); g.stroke();
  }
}

// banque : facade de pierre a colonnes, fronton, bandeau et medaillon dore
D.bureaux = (g, b, L) => D.immeuble(g, b, L);
D.siege = (g, b, L) => D.tour(g, b, L);
D.affaires = (g, b, L) => D.tour(g, b, L);
D.depot_bus = (g, b, L) => D.entrepot(g, b, L);
D.gare = (g, b, L) => D.mairie(g, b, L);
D.arret_bus = (g, b, L, t) => D.parc(g, b, L, t);
D.metro = (g, b, L, t) => D.parc(g, b, L, t);
D.banque = (g, b, L) => {
  ombre(g, 0.1, 0.1, 0.9, 0.9);
  sol(g, 0.06, 0.78, 0.94, 0.96, 0xd8d2c4);                         // parvis
  const h = 24 + L * 4;
  box(g, 0.14, 0.14, 0.86, 0.76, 0, h, 0xe2dccd);
  box(g, 0.1, 0.72, 0.9, 0.82, 0, 3, 0xcfc8b8);                     // marches
  for (let i = 0; i < 5; i++) {
    const u = 0.2 + i * 0.14;
    face(g, 'y', 0.76, u, u + 0.06, 3, h - 6, '#f4efe4', CONTOUR);
  }
  face(g, 'y', 0.76, 0.43, 0.57, 3, 13, '#5a4a3a');                 // porte
  fenetres(g, 'x', 0.86, 0.14, 0.76, 4, h - 6, 2, L >= 3 ? 2 : 1, '#86b8dd');
  face(g, 'y', 0.76, 0.16, 0.84, h - 6, h - 1, '#b8a068');           // bandeau
  box(g, 0.1, 0.1, 0.9, 0.8, h, h + 3, 0xcfc8b8);
  pignon(g, 0.1, 0.5, 0.9, 0.8, h + 3, 9, 0xd8d0be, 'x');
  const [mx, my] = iso(0.5, 0.8, h + 7);
  g.beginPath(); g.arc(mx, my, 3.2, 0, 7); g.fillStyle = '#d4a93a'; g.fill();
  g.fillStyle = '#6a4a10'; g.font = 'bold 5px system-ui'; g.textAlign = 'center'; g.fillText('$', mx, my + 1.8);
  if (L >= 4) toitTechnique(g, 0.2, 0.18, 0.8, 0.45, h + 3, 3);
};

// outils de dessin partages avec le littoral (iles.js)
PV.G = { poly, box, face, fenetres, pignon, pavillon, cylindre, dome, cone, ombre, sol, arbre, sapin, sh, fumee, KX, KY };

// ---------------------------------------------------------------- entree
// dessine un batiment dans le repere local courant
PV.dessinerBatiment = function (g, b) {
  const t = 0;                                  // batiments fixes : pas de petites animations
  const d = PV.DEF[b.id];
  if (b.niv < 1 && b.chantier) {
    const p = Math.min(1, (Date.now() - b.chantier.debut) / (b.chantier.fin - b.chantier.debut));
    chantier(g, d.size, p, t);
    return;
  }
  const L = Math.max(1, Math.min(5, b.niv));
  (D[b.id] || D.maison)(g, b, L, t);
};
// apercu pour le menu de construction
// dessin a l'echelle 1 sur un brouillon, puis recadrage sur ce qui est dessine
PV.apercu = function (id, niv, taille) {
  const S = taille || 96, dpr = Math.min(2, window.devicePixelRatio || 1);
  const n = PV.DEF[id].size;
  const tmp = document.createElement('canvas');
  tmp.width = 200; tmp.height = 300;
  const t = tmp.getContext('2d', { willReadFrequently: true });
  t.translate(100, 290 - TH * n);
  sol(t, 0, 0, n, n, 'rgba(120,190,100,.35)');
  PV.dessinerBatiment(t, { id, x: 3, y: 5, niv: niv || 1 });
  const px = t.getImageData(0, 0, 200, 300).data;
  let x0 = 200, y0 = 300, x1 = 0, y1 = 0;
  for (let y = 0; y < 300; y++) for (let x = 0; x < 200; x++) {
    if (px[(y * 200 + x) * 4 + 3] > 8) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const c = document.createElement('canvas');
  c.width = c.height = S * dpr;
  const g = c.getContext('2d');
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const k = Math.min(S * dpr * 0.92 / w, S * dpr * 0.92 / h, 1.6 * dpr);
  g.drawImage(tmp, x0, y0, w, h, (S * dpr - w * k) / 2, S * dpr - h * k - S * dpr * 0.04, w * k, h * k);
  return c;
};

})(window.PV = window.PV || {});
