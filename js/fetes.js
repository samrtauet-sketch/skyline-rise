// ============================================================
//  Petite Ville - fetes
//  Au calendrier de la ville (Nouvel An, Saint-Valentin, 1er avril, Paques,
//  14 juillet, Halloween, Noel), des surprises apparaissent un peu partout
//  sur la carte : oeufs, cadeaux, citrouilles... Un clic dessus donne un gros
//  bonus (argent, turbo des revenus, xp, bois, chantiers finis), que l'on
//  peut tripler en regardant une pub. Tout est sauvegarde.
// ============================================================
'use strict';
(function (PV) {
const S = () => PV.etat(), M = PV.MAX;

// dimanche de Paques (algorithme de Meeus) : [mois 0-11, jour]
function paques(an) {
  const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return [mois - 1, jour];
}
// chaque fete : son jour, combien de jours avant et apres, l'objet a trouver
PV.FETES = [
  { id: 'nouvelan', c: 'le Nouvel An', de: 'du Nouvel An', nom: 'Nouvel An', ico: '🎆', objet: 'feu d\'artifice', objets: 'feux d\'artifice', date: () => [0, 1], avant: 1, apres: 1, coul: '#7a4ad0' },
  { id: 'valentin', c: 'la Saint-Valentin', de: 'de la Saint-Valentin', nom: 'Saint-Valentin', ico: '❤', objet: 'cœur', objets: 'cœurs', date: () => [1, 14], avant: 1, apres: 1, coul: '#e0446a' },
  { id: 'avril', c: 'le 1er avril', de: 'du 1er avril', nom: '1er avril', ico: '🐟', objet: 'poisson d\'avril', objets: 'poissons d\'avril', date: () => [3, 1], avant: 1, apres: 1, coul: '#2f9ad0' },
  { id: 'paques', de: 'de Pâques', nom: 'Pâques', ico: '🥚', objet: 'œuf', objets: 'œufs', date: paques, avant: 1, apres: 1, coul: '#e8a020' },
  { id: 'juillet', c: 'la Fête nationale', de: 'de la Fête nationale', nom: 'Fête nationale', ico: '🎆', objet: 'feu d\'artifice', objets: 'feux d\'artifice', date: () => [6, 14], avant: 1, apres: 1, coul: '#2a5ad0' },
  { id: 'halloween', de: 'd\'Halloween', nom: 'Halloween', ico: '🎃', objet: 'citrouille', fem: true, objets: 'citrouilles', date: () => [9, 31], avant: 1, apres: 1, coul: '#e07020' },
  { id: 'noel', de: 'de Noël', nom: 'Noël', ico: '🎁', objet: 'cadeau', objets: 'cadeaux', date: () => [11, 25], avant: 2, apres: 1, coul: '#c8302a' }
];
const SURPRISES_MAX = 4;               // sur la carte en meme temps
const VIE = 90;                        // secondes avant qu'une surprise disparaisse
const INTERVALLE = 18;                 // une nouvelle toutes les 18 s environ
const GROS_LOT = 6;                    // la 6e trouvee de la fete : le gros lot
// Hors des fetes : de temps en temps, un cadeau flotte au-dessus de la ville.
// Un clic : une petite recompense tout de suite (parfois le gros lot). Une
// surprise reguliere, comme les bonus a attraper des jeux idle.
const CADEAU = { id: 'cadeau', nom: 'la ville', ico: '🎁', objet: 'cadeau', objets: 'cadeaux', coul: '#2f9a5a' };
const CADEAU_VIE = 60, CADEAU_ATTENTE = [70, 140];    // secondes : visible 1 min, un toutes les 1 min 10 a 2 min 20
PV.surpriseDecor = () => PV.feteEnCours() || CADEAU;

// fete en cours (selon la date de la ville) ou null
PV.feteEnCours = function () {
  const c = PV.calendrier(), auj = Date.UTC(c.an, c.mois, c.jour), JOUR = 864e5;
  for (const f of PV.FETES) for (const an of [c.an - 1, c.an, c.an + 1]) {
    const [m, j] = f.date(an), t = Date.UTC(an, m, j);
    if (auj >= t - f.avant * JOUR && auj <= t + f.apres * JOUR) return Object.assign({ cle: f.id + an }, f);
  }
  return null;
};
function etat() {
  const s = S();
  if (!s.fete) s.fete = { cle: '', trouves: 0, objets: [], attente: 3 };
  return s.fete;
}
PV.surprises = () => (S() ? etat().objets : []);
PV.turboFete = () => { const t = S() && S().turboFete; return t && t.reste > 0 ? t : null; };
PV.multFete = () => { const t = PV.turboFete(); return t ? t.mult : 1; };

// une case libre au hasard sur les terrains de la ville
// (visible : de preference une case a l'ecran, loin des bords et des barres)
function aLEcran(x, y) {
  if (!PV.caseVersEcran) return true;
  const [sx, sy] = PV.caseVersEcran(x + 0.5, y + 0.5);
  return sx > 70 && sx < innerWidth - 70 && sy > 130 && sy < innerHeight - 140;
}
function caseLibre(visible) {
  if (visible) for (let k = 0; k < 3; k++) { const c = caseLibre(false, true); if (c) return c; }
  const T = S().terrains || [], P = PV.PARCELLE, ecran = arguments[1];
  for (let i = 0; i < 80 && T.length; i++) {
    const [px, py] = T[Math.floor(Math.random() * T.length)].split(',').map(Number);
    const x = px * P + Math.floor(Math.random() * P), y = py * P + Math.floor(Math.random() * P);
    if (!PV.dansCarte(x, y) || PV.batimentEn(x, y) || PV.fleuve(x, y) || y >= PV.PLAGE) continue;
    if (etat().objets.some(o => Math.abs(o.x - x) + Math.abs(o.y - y) < 4)) continue;
    if (ecran && !aLEcran(x, y)) continue;
    return [x, y];
  }
  return null;
}
PV.majFetes = function (dt) {
  const e = etat(), f = PV.feteEnCours();
  // le turbo s'use meme apres la fete
  if (S().turboFete && S().turboFete.reste > 0) {
    S().turboFete.reste -= dt;
    if (S().turboFete.reste <= 0) { delete S().turboFete; PV.UI.toast('🚀 Fin du turbo de fête'); }
  }
  if (!f) { cadeauxQuotidiens(e, dt); return; }
  if (e.cle !== f.cle) {
    // nouvelle fete : on remet le compteur a zero et on l'annonce
    e.cle = f.cle; e.trouves = 0; e.objets.length = 0; e.attente = 2;
    PV.UI.toast(PV.langue() === 'fr' ? f.ico + ' C\'est ' + (f.c || f.nom) + ' ! Des ' + f.objets + ' surprise sont caché' + (f.fem ? 'e' : '') + 's dans la ville : ' + (PV.tactile() ? 'touche-les' : 'clique dessus')
      : f.ico + ' ' + PV.t(f.nom) + '! ' + PV.t(f.objets) + ' · ' + PV.t(PV.tactile() ? 'des surprises sont cachées dans la ville : touche-les' : 'des surprises sont cachées dans la ville : clique dessus'), 'niveau');
    PV.son.jouer('palier');
  }
  for (const o of e.objets) o.reste -= dt;
  e.objets = e.objets.filter(o => o.reste > 0);
  e.attente -= dt;
  if (e.attente <= 0 && e.objets.length < SURPRISES_MAX) {
    e.attente = INTERVALLE * (0.6 + Math.random() * 0.8);
    const c = caseLibre();
    if (c) e.objets.push({ x: c[0], y: c[1], reste: VIE, id: Math.random() });
  }
};

function cadeauxQuotidiens(e, dt) {
  e.objets = e.objets.filter(o => o.q && (o.reste -= dt) > 0);
  // (pas pendant le tutoriel, ni dans un hameau de quelques maisons)
  if ((PV.tutoEnCours && PV.tutoEnCours()) || S().bats.length < 6) return;
  // premiere fete de la ville, environ 5 minutes apres le debut : 3 cadeaux d'un coup,
  // une seule fois (une surprise au moment ou un nouveau joueur pourrait decrocher)
  if (!S().premiereFete && S().niveau <= 15) {
    e.debutFete = (e.debutFete || 0) + dt;
    if (e.debutFete >= 240) {
      S().premiereFete = true;
      let n = 0;
      for (let k = 0; k < 3; k++) { const c = caseLibre(true); if (c) { e.objets.push({ x: c[0], y: c[1], reste: CADEAU_VIE * 1.5, id: Math.random(), q: 1 }); n++; } }
      if (n) {
        PV.UI.toast('🎉 Première fête de ta ville : des cadeaux sont apparus, attrape-les !', 'niveau');
        PV.son.jouer('palier');
        e.attenteQ = CADEAU_ATTENTE[1];
        return;
      }
    }
  }
  if (e.attenteQ === undefined) e.attenteQ = 25;
  e.attenteQ -= dt;
  if (e.attenteQ > 0 || e.objets.length) return;
  e.attenteQ = CADEAU_ATTENTE[0] + Math.random() * (CADEAU_ATTENTE[1] - CADEAU_ATTENTE[0]);
  const c = caseLibre(true);
  if (!c) return;
  e.objets.push({ x: c[0], y: c[1], reste: CADEAU_VIE, id: Math.random(), q: 1 });
  PV.UI.toast('🎁 Un cadeau flotte au-dessus de la ville : attrape-le !');
  PV.son.jouer('clic');
}
// cadeau quotidien attrape : tout de suite, sans fenetre (le gros lot, lui, se fete)
function ouvrirCadeau(o) {
  const e = etat(), rev = Math.max(5, PV.revenuCadeau()), r = Math.random();
  e.objets = e.objets.filter(x => x !== o);
  e.cadeaux = (e.cadeaux || 0) + 1;
  if (PV.compterSucces) PV.compterSucces('cadeaux', 1);
  if (r < 0.08) {
    const c = { type: 'gros', argent: Math.round(rev * 420), mult: 2, duree: 90 };
    PV.son.jouer('palier');
    PV.UI.modal('<div class="grand-emoji">🎁</div><h2>Gros lot !</h2><p>Ce cadeau cachait le gros lot.</p>' +
      '<p class="prix-terrain">' + texteCadeau(c, 1) + '</p><p class="doux">Avec une pub : ' + texteCadeau(c, 3) + '</p>', [
      { txt: 'Prendre', cls: 'vert', action: () => { encaisser(c, 1); PV.son.jouer('piece'); PV.UI.maj(true); } },
      { txt: '📺 ×3', cls: 'pub', action: () => PV.Ads.recompense(ok => { encaisser(c, ok ? 3 : 1); PV.son.jouer('palier'); PV.UI.maj(true); }) }
    ]);
    return;
  }
  const c = r < 0.6 ? { type: 'argent', n: Math.round(rev * 90) } : r < 0.8 ? { type: 'turbo', mult: 2, duree: 45 } : { type: 'xp', n: Math.round(PV.xpRequise() * 0.08) };
  encaisser(c, 1);
  PV.son.jouer('piece');
  PV.UI.toast('🎁 ' + texteCadeau(c, 1), 'niveau');
  PV.UI.maj(true);
}
// recompenses : de gros boosts, triplables avec une pub
function tirerCadeau(gros) {
  const rev = Math.max(5, PV.revenuCadeau());
  if (gros) return { type: 'gros', argent: Math.round(rev * 900), mult: 2, duree: 180 };
  const r = Math.random();
  if (r < 0.35) return { type: 'argent', n: Math.round(rev * 300) };
  if (r < 0.6) return { type: 'turbo', mult: 2, duree: 120 };
  if (r < 0.75) return { type: 'xp', n: Math.round(PV.xpRequise() * 0.25) };
  if (r < 0.87) return { type: 'bois', n: 40 + Math.floor(Math.random() * 40) };
  if (S().bats.some(b => b.chantier)) return { type: 'chantiers' };
  return { type: 'argent', n: Math.round(rev * 300) };
}
function texteCadeau(c, k) {
  switch (c.type) {
    case 'argent': return '+' + PV.fmt(c.n * k) + ' 💰';
    case 'turbo': return '🚀 Revenus ×' + c.mult + ' pendant ' + PV.duree(c.duree * k);
    case 'xp': return '+' + PV.fmt(c.n * k) + ' ⭐ XP';
    case 'bois': return '+' + PV.fmt(c.n * k) + ' 🪵 bûches';
    case 'chantiers': return '🏗️ Tous les chantiers finis' + (k > 1 ? ' + ' + PV.fmt(Math.round(Math.max(5, PV.revenuCadeau()) * 150 * (k - 1))) + ' 💰' : '');
    case 'gros': return '+' + PV.fmt(c.argent * k) + ' 💰 et 🚀 revenus ×' + c.mult + ' pendant ' + PV.duree(c.duree * k);
  }
  return '';
}
function turbo(mult, duree) {
  const t = S().turboFete;
  if (t && t.reste > 0) { t.mult = Math.max(t.mult, mult); t.reste += duree; }
  else S().turboFete = { mult, reste: duree };
}
function encaisser(c, k) {
  if (c.type === 'argent') PV.gagner(c.n * k, true);
  else if (c.type === 'turbo') turbo(c.mult, c.duree * k);
  else if (c.type === 'xp') PV.gagnerXp(c.n * k);
  else if (c.type === 'bois') { PV.stockBois(); S().bois.quantite += c.n * k; S().bois.total += c.n * k; }
  else if (c.type === 'chantiers') {
    for (const b of S().bats.filter(x => x.chantier)) PV.finirChantier(b);
    if (k > 1) PV.gagner(Math.round(Math.max(5, PV.revenuCadeau()) * 150 * (k - 1)), true);
  } else if (c.type === 'gros') { PV.gagner(c.argent * k, true); turbo(c.mult, c.duree * k); }
}
// clic sur une surprise
PV.ouvrirSurprise = function (o) {
  const e = etat(), f = PV.feteEnCours();
  if (o && o.q) { ouvrirCadeau(o); return; }
  if (!f) return;
  e.objets = e.objets.filter(x => x !== o);
  e.trouves++;
  const gros = e.trouves === GROS_LOT;
  // le 1er avril, une fois sur quatre c'est une blague (avec quand meme un petit quelque chose)
  if (f.id === 'avril' && !gros && Math.random() < 0.25) {
    const n = Math.round(Math.max(5, PV.revenuTotal()) * 60);
    PV.gagner(n, true); PV.son.jouer('piece');
    PV.UI.toast('🐟 Poisson d\'avril ! C\'était une blague… +' + PV.fmt(n) + ' 💰 quand même');
    PV.UI.maj(true);
    return;
  }
  const c = tirerCadeau(gros);
  PV.son.jouer('palier');
  const fr = PV.langue() === 'fr';
  PV.UI.modal('<div class="grand-emoji">' + f.ico + '</div><h2>' + (fr ? (gros ? 'Gros lot ' + (f.de || 'de ' + f.nom) + ' !' : 'Surprise ' + (f.de || 'de ' + f.nom) + ' !') : (f.id === 'cadeau' ? '' : PV.t(f.nom) + ' · ') + PV.t(gros ? 'Gros lot !' : 'Surprise !')) + '</h2>' +
    '<p>' + (fr ? 'Tu as trouvé ' + (gros ? (f.fem ? 'la ' : 'le ') + GROS_LOT + 'e ' + f.objet + ' : le gros lot !' : (f.fem ? 'une ' : 'un ') + f.objet + ' (' + e.trouves + ' trouvé' + (f.fem ? 'e' : '') + (e.trouves > 1 ? 's' : '') + ')')
      : f.ico + ' ' + PV.t(f.objet) + ' · ' + e.trouves + ' / ' + GROS_LOT) + '</p>' +
    '<p class="prix-terrain">' + texteCadeau(c, 1) + '</p><p class="doux">Avec une pub : ' + texteCadeau(c, 3) + '</p>', [
    { txt: 'Prendre', cls: 'vert', action: () => { encaisser(c, 1); PV.son.jouer('piece'); PV.UI.maj(true); } },
    { txt: '📺 ×3', cls: 'pub', action: () => PV.Ads.recompense(ok => { encaisser(c, ok ? 3 : 1); PV.son.jouer('palier'); PV.UI.maj(true); }) }
  ]);
};

})(window.PV = window.PV || {});
