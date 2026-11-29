// ============================================================
//  Petite Ville - coupe de bois
//  Les cabanes de bucherons envoient de petits bucherons : ils marchent
//  jusqu'a un arbre, le coupent (ce n'est pas instantane), puis rapportent
//  les buches a la cabane. Le bois se vend. Les souches repoussent.
//  On ne construit pas sur un arbre debout : il faut d'abord le couper.
// ============================================================
'use strict';
(function (PV) {
const S = () => PV.etat(), M = PV.MAX, EQ = PV.EQ;

// ---------------------------------------------------------------- etat
function bois() {
  const s = S();
  if (!s.bois) s.bois = { quantite: 0, total: 0 };
  if (!s.coupes) s.coupes = {};
  if (!s.aCouper) s.aCouper = [];
  return s.bois;
}
let version = 0;                       // change a chaque coupe/repousse (pour le rendu)
PV.versionBois = () => version;
// un arbre brule (feu de foret) : il ne reste qu'une souche, qui repoussera
PV.brulerArbre = function (k) {
  bois();
  S().coupes[k] = Date.now();
  const i = S().aCouper.indexOf(k);
  if (i >= 0) S().aCouper.splice(i, 1);
  version++;
};
PV.stockBois = () => bois().quantite;
// prix d'une buche : suit la ville, et chaque scierie le fait monter de 25 %
PV.prixBois = () => Math.round(EQ.bois.prix * EQ.multPalier(PV.palier()) * (1 + 0.25 * PV.compteFinis('scierie')));
PV.vendreBois = function () {
  const b = bois();
  if (b.quantite <= 0) return { ok: false, raison: 'Pas de bois à vendre' };
  const n = b.quantite, gain = n * PV.prixBois();
  b.quantite = 0;
  PV.gagner(gain);
  return { ok: true, n, gain };
};

// ---------------------------------------------------------------- arbres a couper
PV.estMarque = k => bois() && S().aCouper.indexOf(k) >= 0;
PV.marquerArbres = function (liste) {
  bois();
  let n = 0;
  for (const k of liste) {
    if (S().aCouper.indexOf(k) >= 0 || !PV.arbreEn(k % M, (k / M) | 0)) continue;
    S().aCouper.push(k); n++;
  }
  return n;
};
PV.demarquerArbre = k => { const i = S().aCouper.indexOf(k); if (i >= 0) S().aCouper.splice(i, 1); };
// une zone rectangulaire (cases incluses) : tous ses arbres, sur les terrains a soi
PV.marquerZone = function (x0, y0, x1, y1) {
  const liste = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    if (PV.dansCarte(x, y) && PV.arbreEn(x, y) && !PV.batimentEn(x, y)) liste.push(y * M + x);
  }
  return PV.marquerArbres(liste);
};
PV.demarquerTout = () => { bois(); const n = S().aCouper.length; S().aCouper.length = 0; return n; };
PV.arbresMarques = () => (bois(), S().aCouper.slice());

// ---------------------------------------------------------------- cabanes
// chaque niveau : un bucheron de plus (6 max), coupe plus rapide, et ils
// portent plus de buches avant de rentrer (ils enchainent les arbres proches)
PV.infoCabane = niv => ({
  bucherons: Math.min(6, niv + 1),
  rayon: 5 + niv,
  duree: EQ.bois.coupe / (1 + 0.35 * (niv - 1)),
  charge: Math.min(5, 2 + Math.floor(niv / 3))
});
const equipes = new Map();             // cabane -> bucherons (sauvegardes dans S.equipesBois)
const reserves = new Set();            // arbres deja vises par un bucheron

// les bucherons ne coupent que les arbres marques par le joueur (le plus
// proche d'abord) ; un arbre qu'on ne peut pas atteindre est mis de cote un moment
const injoignables = new Map();        // arbre -> date jusqu'a laquelle on l'oublie
function choisirArbre(cab, w) {
  const cx = cab.x + 0.5, cy = cab.y + 0.5, now = Date.now();
  const liste = [];
  for (const k of S().aCouper) {
    if (reserves.has(k) || injoignables.get(k) > now) continue;
    const x = k % M, y = (k / M) | 0;
    if (PV.arbreEn(x, y)) liste.push([Math.hypot(x + 0.5 - cx, y + 0.5 - cy), k]);
  }
  liste.sort((a, b) => a[0] - b[0]);
  for (const [, k] of liste.slice(0, 6)) {
    const ch = cheminA(w.x, w.y, k % M, (k / M) | 0, cab);
    if (ch) return { k, ch };
    injoignables.set(k, now + 30e3);
  }
  return null;
}
// ---------------------------------------------------------------- trajets
// Ils marchent comme de vraies personnes : pas a travers les batiments, ni
// dans le fleuve (ils passent par les ponts), ni dans les pylones.
function praticable(x, y, cab) {
  if (x < 0 || y < 0 || x >= M || y >= M) return false;
  if (y >= PV.PLAGE + 2 || !PV.enZone(x, y) && !PV.surPlage(x, y)) return false;
  if (PV.fleuve(x, y) && !PV.estRoute(x, y)) return false;
  if (PV.pylone(x, y)) return false;
  const b = PV.batimentEn(x, y);
  return !b || b === cab;
}
// plus court chemin sur la grille (8 directions, sans couper les coins),
// de la position (x0, y0) jusqu'a la case de l'arbre ; renvoie des points
function cheminA(x0, y0, tx, ty, cab) {
  const sx = Math.floor(x0), sy = Math.floor(y0), but = ty * M + tx;
  const prec = new Map([[sy * M + sx, -1]]), file = [sy * M + sx];
  let trouve = false;
  for (let t = 0; t < file.length && t < 6000; t++) {
    const k = file[t], x = k % M, y = (k / M) | 0;
    if (k === but) { trouve = true; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, ny = y + dy, nk = ny * M + nx;
      if (prec.has(nk)) continue;
      const fin = nk === but;
      if (!fin && !praticable(nx, ny, cab)) continue;
      if (dx && dy && (!praticable(x + dx, y, cab) || !praticable(x, y + dy, cab))) continue;
      prec.set(nk, k); file.push(nk);
    }
  }
  if (!trouve) return null;
  const pts = [];
  for (let k = prec.get(but); k !== -1 && k !== undefined; k = prec.get(k)) pts.push({ x: k % M + 0.5, y: ((k / M) | 0) + 0.5 });
  pts.reverse();
  pts.shift();                          // la case de depart : on y est deja
  // pres du tronc pour finir, sans entrer dedans
  pts.push({ x: tx + 0.5 - 0.3, y: ty + 0.5 + 0.25 });
  return pts;
}
// avance vers une cible a vitesse constante ; renvoie true a l'arrivee
function marcher(w, tx, ty, dt) {
  const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy), pas = EQ.bois.marche * dt;
  if (d <= pas) { w.x = tx; w.y = ty; return true; }
  w.x += dx / d * pas; w.y += dy / d * pas;
  w.dir = Math.atan2(dy, dx);
  return false;
}
// suit son chemin point par point ; renvoie true au bout
function suivre(w, dt) {
  while (w.ch && w.ch.length) {
    const p = w.ch[0];
    if (!marcher(w, p.x, p.y, dt)) return false;
    w.ch.shift();
    dt = 0;
  }
  return true;
}
let horlogeRepousse = 0;
PV.majBucherons = function (dt) {
  bois();
  const cabanes = S().bats.filter(b => b.id === 'bucheron' && b.niv >= 1);
  for (const c of equipes.keys()) if (cabanes.indexOf(c) < 0) { for (const w of equipes.get(c)) { reserves.delete(w.cible); if (w.porte > 0) { bois().quantite += w.porte; bois().total += w.porte; } } equipes.delete(c); }   // (cabane demolie : les buches portees ne sont pas perdues)
  for (const cab of cabanes) {
    const info = PV.infoCabane(cab.niv);
    const maison = { x: cab.x + 0.5, y: cab.y + 0.95 };
    let eq = equipes.get(cab);
    if (!eq) {
      // equipe sauvegardee : chacun reprend la ou il etait (le chemin est recalcule)
      const sv = (S().equipesBois || {})[cab.x + ',' + cab.y] || [];
      eq = sv.map(w => ({ x: w.x, y: w.y, etat: w.etat === 'coupe' || w.etat === 'va' || w.etat === 'retour' ? w.etat : 'attente', cible: w.cible, t: w.t || 0, porte: w.porte || 0, nb: w.nb || 0, dir: w.dir || 0, ch: null }));
      for (const w of eq) {
        if (w.cible === null || w.cible === undefined || !PV.arbreEn(w.cible % M, (w.cible / M) | 0)) { w.cible = null; if (w.etat === 'va' || w.etat === 'coupe') w.etat = w.porte ? 'retour' : 'attente'; }
        else reserves.add(w.cible);
      }
      equipes.set(cab, eq);
    }
    while (eq.length < info.bucherons) eq.push({ x: maison.x, y: maison.y, etat: 'attente', cible: null, t: 0, porte: 0, dir: 0, ch: null });
    for (const w of eq) {
      if (w.etat === 'attente') {
        w.reflexion = (w.reflexion || 0) - dt;
        if (w.reflexion > 0) continue;
        w.reflexion = 1;                       // on ne cherche pas a chaque image
        const c = (w.nb || 0) < info.charge ? choisirArbre(cab, w) : null;
        // (plus d'arbre : il rentre a la cabane, avec ou sans buches)
        if (!c) { if (w.porte || Math.hypot(w.x - maison.x, w.y - maison.y) > 0.6) { w.etat = 'retour'; w.ch = null; } continue; }
        w.cible = c.k; w.ch = c.ch; reserves.add(c.k); w.etat = 'va';
      }
      if (w.etat === 'va') {
        const x = w.cible % M, y = (w.cible / M) | 0;
        // (arbre disparu, ou garde par le joueur entre-temps : il en cherche un autre)
        if (!PV.arbreEn(x, y) || S().aCouper.indexOf(w.cible) < 0) { reserves.delete(w.cible); w.cible = null; w.etat = w.porte ? 'retour' : 'attente'; w.reflexion = 0; continue; }
        if (!w.ch) w.ch = cheminA(w.x, w.y, x, y, cab);
        if (!w.ch) { reserves.delete(w.cible); injoignables.set(w.cible, Date.now() + 30e3); w.cible = null; w.etat = 'retour'; continue; }
        // il se place a cote du tronc, pas dedans
        if (suivre(w, dt)) { w.ch = null; w.etat = 'coupe'; w.t = 0; w.dir = Math.atan2(-0.25, 0.3); }
      } else if (w.etat === 'coupe') {
        const x = w.cible % M, y = (w.cible / M) | 0;
        const type = PV.arbreEn(x, y);
        if (!type || S().aCouper.indexOf(w.cible) < 0) { reserves.delete(w.cible); w.cible = null; w.etat = w.porte ? 'retour' : 'attente'; w.reflexion = 0; continue; }
        w.t += dt;
        if (w.t >= info.duree) {
          // l'arbre tombe : une souche reste, les buches partent a la cabane
          S().coupes[w.cible] = Date.now();
          const i = S().aCouper.indexOf(w.cible);
          if (i >= 0) S().aCouper.splice(i, 1);
          w.porte = (w.porte || 0) + (type === 2 ? EQ.bois.sapin : EQ.bois.feuillu);
          w.nb = (w.nb || 0) + 1;
          reserves.delete(w.cible); w.cible = null;
          // encore de la place sur le dos : il enchaine sur l'arbre marque suivant
          w.etat = w.nb < info.charge ? 'attente' : 'retour'; w.reflexion = 0;
          version++;
          PV.notifier('arbreCoupe', { x, y });
          if (PV.compterDefi) PV.compterDefi('couper');
        }
      } else if (w.etat === 'retour') {
        // retour a la cabane par le meme genre de chemin (la porte : sa case)
        if (!w.ch) w.ch = cheminA(w.x, w.y, cab.x, cab.y, cab) || [];
        if (w.ch.length) w.ch[w.ch.length - 1] = { x: maison.x, y: maison.y };
        if (suivre(w, dt) && marcher(w, maison.x, maison.y, dt)) {
          w.ch = null;
          if (w.porte) { bois().quantite += w.porte; bois().total += w.porte; w.porte = 0; }
          w.nb = 0;
          w.etat = 'attente';
        }
      }
    }
  }
  // repousse : les souches trop vieilles redeviennent des arbres
  horlogeRepousse += dt;
  if (horlogeRepousse > 3) {
    horlogeRepousse = 0;
    const limite = Date.now() - EQ.bois.repousse * 1000;
    for (const k in S().coupes) if (S().coupes[k] < limite) { delete S().coupes[k]; version++; }
  }
};
// pour le rendu : position, etat et avancement de chaque bucheron
PV.bucherons = function () {
  const out = [];
  for (const [cab, eq] of equipes) {
    const info = PV.infoCabane(cab.niv);
    for (const w of eq) out.push({ x: w.x, y: w.y, etat: w.etat, porte: w.porte, dir: w.dir, cible: w.cible,
      avance: w.etat === 'coupe' ? Math.min(1, w.t / info.duree) : 0 });
  }
  return out;
};
// deplacer un bucheron (par le joueur) : il reprend sa tache depuis la
PV.deplacerBucheron = function (i, x, y) {
  let n = 0;
  for (const eq of equipes.values()) for (const w of eq) {
    if (n++ !== i) continue;
    w.x = x; w.y = y; w.ch = null;
    if (w.etat === 'coupe') w.etat = 'va';
    return true;
  }
  return false;
};
PV.oublierBucherons = () => { equipes.clear(); reserves.clear(); if (PV.etat()) delete PV.etat().equipesBois; };
// sauvegarde : position, tache, arbre vise et bois porte de chaque bucheron
PV.avantSauver.push(s => {
  const o = {};
  // (sauvegarde avant la premiere image apres le chargement : les equipes ne sont pas encore refaites, on garde celles du fichier)
  if (!equipes.size && S().bats.some(b => b.id === 'bucheron' && b.niv >= 1) && s.equipesBois && Object.keys(s.equipesBois).length) return;
  for (const [cab, eq] of equipes) o[cab.x + ',' + cab.y] = eq.map(w => ({ x: +w.x.toFixed(2), y: +w.y.toFixed(2), etat: w.etat, cible: w.cible, t: +(w.t || 0).toFixed(2), porte: w.porte || 0, nb: w.nb || 0, dir: +(w.dir || 0).toFixed(2) }));
  s.equipesBois = o;
});

})(window.PV = window.PV || {});
