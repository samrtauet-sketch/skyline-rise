// ============================================================
//  Petite Ville - objectifs et recompense quotidienne
//  Les objectifs guident le joueur (tutoriel) puis se renouvellent
//  sans fin ; la recompense du jour donne une raison de revenir.
// ============================================================
'use strict';
(function (PV) {
const S = () => PV.etat();

// ---------------------------------------------------------------- mesures
// valeur actuelle pour chaque type d'objectif
const MESURES = {
  construire: o => PV.compter(o.id),
  pop: () => PV.stats().pop,
  revenu: () => Math.floor(PV.revenuReference() * 60),
  niveau: () => S().niveau,
  ameliorer: o => Math.max(0, ...S().bats.filter(b => !o.id || b.id === o.id).map(b => b.niv)),
  terrain: () => S().terrains.length - PV.TERRAINS_DEPART.length,
  port: () => PV.etapePort(),
  ile: () => PV.ILES.filter(i => PV.etatIle(i.id).decouverte).length,
  special: () => PV.ILES.filter(i => PV.etatIle(i.id).construit).length
};
// (dans une autre langue, le nom du batiment est traduit a part : la phrase
// assemblee ne figure pas telle quelle dans le dictionnaire)
const enFrancais = () => !PV.langue || PV.langue() === 'fr';
const nomBat = id => enFrancais() ? PV.DEF[id].nom.toLowerCase() : PV.t(PV.DEF[id].nom);
// pluriels irreguliers ; sinon on ajoute un s
const PLURIELS = { centre: 'centres commerciaux', foire: 'fêtes foraines', statue: 'grandes statues',
  panorama: 'tours panoramiques', tour: 'gratte-ciel', chateau: 'châteaux', hopital: 'hôpitaux' };
const pluriel = id => PLURIELS[id] || nomBat(id).replace(/([^sxz])$/, '$1s');
// texte et icone d'un objectif
function libelle(o) {
  switch (o.type) {
    case 'construire':
      if (!enFrancais()) return PV.t('Construire :') + ' ' + nomBat(o.id) + (o.cible > 1 ? ' × ' + o.cible : '');
      return o.cible > 1 ? 'Avoir ' + o.cible + ' ' + pluriel(o.id) : 'Construire : ' + nomBat(o.id);
    case 'pop': return 'Atteindre ' + PV.fmt(o.cible) + ' habitants';
    case 'revenu': return 'Gagner ' + PV.fmt(o.cible / 60 * PV.SEC_PAR_HEURE) + ' 💰 / h';
    case 'niveau': return 'Atteindre le niveau ' + o.cible;
    case 'ameliorer':
      if (!enFrancais() && o.id) return PV.t('Améliorer :') + ' ' + nomBat(o.id) + ' → ' + PV.t('niveau ' + o.cible);
      return 'Améliorer ' + (o.id ? '« ' + nomBat(o.id) + ' »' : 'un bâtiment') + ' au niveau ' + o.cible;
    case 'terrain': return o.cible > 1 ? 'Acheter ' + o.cible + ' terrains' : 'Acheter un terrain';
    case 'port': return PV.ETAPES_PORT[o.cible - 1].nom + ' (port)';
    case 'ile': return 'Explorer ' + PV.ILES[o.cible - 1].nom;
    case 'special': {
      const n = (PV.ILES[o.cible - 1].special || PV.ILES[0].special).nom;
      return enFrancais() ? 'Construire le ' + n.toLowerCase() : PV.t('Construire :') + ' ' + PV.t(n);
    }
  }
  return '?';
}
const ICONES = { construire: '🏗️', pop: '👥', revenu: '💰', niveau: '⭐', ameliorer: '⬆️', terrain: '🏞️', port: '⚓', ile: '🏝️', special: '🏛️' };

// ---------------------------------------------------------------- tutoriel
// les premiers objectifs apprennent le jeu pas a pas
const CHAINE = [
  { type: 'construire', id: 'maison', cible: 2 },
  { type: 'construire', id: 'boulangerie', cible: 1 },
  { type: 'pop', cible: 80 },
  { type: 'construire', id: 'parc', cible: 1 },
  { type: 'ameliorer', id: 'maison', cible: 2 },
  { type: 'niveau', cible: 4 },
  { type: 'construire', id: 'immeuble', cible: 1 },
  { type: 'revenu', cible: 300 },
  { type: 'terrain', cible: 1 },
  { type: 'pop', cible: 500 },
  { type: 'construire', id: 'ecole', cible: 1 },
  { type: 'construire', id: 'banque', cible: 1 },
  { type: 'port', cible: 1 },
  { type: 'niveau', cible: 8 },
  { type: 'port', cible: 3 },
  { type: 'ile', cible: 1 },
  { type: 'special', cible: 1 }
];

// ensuite, des objectifs generes a partir de la ville actuelle : toujours un cran au-dessus
function genere(n) {
  const types = ['pop', 'revenu', 'construire', 'ameliorer', 'niveau', 'terrain', 'ile'];
  for (let essai = 0; essai < 20; essai++) {
    const t = types[(n + essai) % types.length];
    if (t === 'pop') return { type: t, cible: arrondi(Math.max(200, MESURES.pop() * 1.5)) };
    if (t === 'revenu') return { type: t, cible: arrondi(Math.max(200, MESURES.revenu() * 1.6)) };
    if (t === 'niveau') return { type: t, cible: S().niveau + 2 };
    if (t === 'construire') {
      // (jamais un 2e batiment unique, ni ce qui exige un lieu precis : cote, plage,
      // gisement ; ni un batiment hors de prix par rapport a la recompense)
      const gain = Math.max(150, PV.revenuCadeau() * 60 * 2.5);
      const dispo = PV.DEFS.filter(d => PV.debloque(d.id) && !(d.unique && PV.compter(d.id) > 0) && !d.cote && !d.plage && !d.gisement && !d.exclusif && PV.prix(d.id) <= gain * 3 + 500);
      if (!dispo.length) continue;
      const d = dispo[(n * 7 + essai) % dispo.length];
      return { type: t, id: d.id, cible: PV.compter(d.id) + 1 + (d.size === 1 && d.cost < 2000 ? 1 : 0) };
    }
    if (t === 'ameliorer') {
      const bats = S().bats.filter(b => b.id !== 'mairie' && b.niv >= 1 && b.niv < PV.nivMax(b) && !(PV.evolueSeul && PV.evolueSeul(b.id)));
      if (!bats.length) continue;
      const b = bats[(n * 5 + essai) % bats.length];
      return { type: t, id: b.id, cible: b.niv + 1 };
    }
    if (t === 'terrain') {
      const ach = S().terrains.length - PV.TERRAINS_DEPART.length;
      if (ach >= 32) continue;
      return { type: t, cible: ach + 1 };
    }
    if (t === 'ile') {
      const dec = MESURES.ile();
      if (dec >= PV.ILES.length || !PV.portRenove()) continue;
      return { type: t, cible: dec + 1 };
    }
  }
  return { type: 'niveau', cible: S().niveau + 1 };
}
// chiffres ronds : 1 234 -> 1 300
function arrondi(v) {
  const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1));
  return Math.ceil(v / p) * p;
}

function etatObj() {
  const s = S();
  if (!s.obj) s.obj = { suivant: 0, actifs: [], faits: 0 };
  return s.obj;
}
function nouveau() {
  const o = etatObj();
  const src = o.suivant < CHAINE.length ? CHAINE[o.suivant] : genere(o.suivant);
  o.suivant++;
  // recompense : une bonne poignee de minutes de revenus, et de l'XP
  return Object.assign({}, src, {
    argent: Math.max(150 + o.suivant * 60, Math.round(PV.revenuCadeau() * 60 * 2.5)),
    // (apres le tutoriel, les objectifs sont la principale source de recompenses : un peu plus d'xp)
    xp: Math.round(PV.xpRequise() * (o.suivant > CHAINE.length ? 0.3 : 0.2))
  });
}
PV.objectifs = function () {
  const o = etatObj();
  // un objectif deja atteint au moment de sa creation serait sans interet : on en tire un autre
  while (o.actifs.length < 3) {
    let n = nouveau(), garde = 0;
    while (PV.progresObj(n) >= 1 && garde++ < 5 && o.suivant > CHAINE.length) n = nouveau();
    o.actifs.push(n);
  }
  // un objectif qui n'avance plus depuis 20 min de jeu (batiment pas encore
  // debloque, chose que le joueur ne veut pas faire) : on le remplace par un
  // autre, pour que le panneau ait toujours quelque chose d'atteignable
  const h = S().horloge || 0, BLOQUE = 20 * 60 * PV.MIN_PAR_SECONDE;
  for (let i = 0; i < o.actifs.length; i++) {
    const a = o.actifs[i], p = PV.progresObj(a);
    if (p >= 1) continue;
    if (a.h === undefined || a.h > h || p > (a.p || 0) + 0.001) { a.h = h; a.p = p; continue; }
    if (h - a.h > BLOQUE) {
      let n = nouveau(), garde = 0;
      while (PV.progresObj(n) >= 1 && garde++ < 5) n = nouveau();
      n.h = h; n.p = PV.progresObj(n);
      o.actifs[i] = n;
    }
  }
  return o.actifs;
};
PV.progresObj = o => Math.min(1, MESURES[o.type](o) / o.cible);
PV.valeurObj = o => Math.min(o.cible, MESURES[o.type](o));
PV.libelleObj = libelle;
PV.iconeObj = o => ICONES[o.type];
PV.nbObjFinis = () => PV.objectifs().filter(o => PV.progresObj(o) >= 1).length;
PV.recupererObj = function (i) {
  const o = etatObj(), obj = o.actifs[i];
  if (!obj || PV.progresObj(obj) < 1) return null;
  o.actifs.splice(i, 1);
  o.faits++;
  PV.gagner(obj.argent, true);
  PV.gagnerXp(obj.xp);
  PV.objectifs();
  return obj;
};

// ---------------------------------------------------------------- recompense du jour
// 7 jours de suite, de plus en plus genereux ; un jour manque et la serie repart a 1
const JOURS = [2, 3, 4, 6, 8, 10, 20];                  // minutes de revenus offertes
// (a midi, un jour plus tot ou plus tard : juste meme les jours de changement d'heure, de 23 h ou 25 h)
const autreJour = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); };
const jourDe = t => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
PV.JOURS_RECOMPENSE = JOURS.length;
// renvoie { jour (1-7), argent, xp } si une recompense attend, sinon null
PV.recompenseDuJour = function () {
  const s = S();
  const auj = jourDe(Date.now());
  if (!s.quotidien) s.quotidien = { date: '', serie: 0 };
  if (s.quotidien.date === auj || !PV.horlogeFiable()) return null;
  // il faut avoir joue au moins 3 minutes depuis la derniere (heure du PC avancee
  // a la main : on n'enchaine plus les recompenses de plusieurs jours)
  if (s.quotidien.horloge !== undefined && (s.horloge || 0) - s.quotidien.horloge < 8 * 60 * PV.MIN_PAR_SECONDE) return null;
  const hier = jourDe(autreJour(-1));
  const serie = s.quotidien.date === hier ? s.quotidien.serie + 1 : 1;
  const jour = ((serie - 1) % JOURS.length) + 1;
  return {
    serie, jour,
    argent: Math.max(300 * jour, Math.round(PV.revenuCadeau() * 60 * JOURS[jour - 1])),
    xp: Math.round(PV.xpRequise() * (jour === JOURS.length ? 1 : 0.15 * jour))
  };
};
PV.prendreRecompenseDuJour = function (mult) {
  const r = PV.recompenseDuJour();
  if (!r) return null;
  S().quotidien = { date: jourDe(Date.now()), serie: r.serie, horloge: S().horloge || 0 };
  PV.gagner(r.argent * (mult || 1), true);
  PV.gagnerXp(r.xp);
  return r;
};

})(window.PV = window.PV || {});
