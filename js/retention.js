// ============================================================
//  Petite Ville - faire revenir les joueurs (et les garder)
//  - demarrage direct et tutoriel guide en 5 etapes (une main montre quoi faire)
//  - premier « wow » : la premiere maison se construit en 3 s, une famille arrive
//  - le prochain deblocage, toujours visible en haut
//  - crises a regler en temps limite
//  - contrats de la region (3 par jour, renouveles a minuit)
//  - evenements saisonniers (vraie date) : jetons et batiments exclusifs
//  - defi de la semaine, avec le classement de tes meilleures semaines
//  - serie de jours : un petit bonus de revenus qui grandit
// ============================================================
'use strict';
(function (PV) {
const S = () => PV.etat();
const $ = s => document.querySelector(s);
const rnd = n => Math.floor(Math.random() * n);
// (a midi, un jour plus tot ou plus tard : juste meme les jours de changement d'heure, de 23 h ou 25 h)
const autreJour = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); };
const jourDe = t => {
  // (appele plusieurs fois par seconde : on garde le dernier resultat pour la minute)
  const m = Math.floor(t / 60000);
  if (jourDe.c && jourDe.c[m]) return jourDe.c[m];
  const d = new Date(t), v = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  if (!jourDe.c || Object.keys(jourDe.c).length > 8) jourDe.c = {};
  jourDe.c[m] = v;
  return v;
};
const arrondi = v => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1)); return Math.ceil(v / p) * p; };
const toast = (t, c) => PV.UI && PV.UI.toast(t, c);
const son = n => PV.son && PV.son.jouer(n);

// ================================================================ serie de jours
// la serie de la recompense du jour : +1 % de revenus par jour d'affilee (10 % max)
PV.serieJours = function () {
  const q = S() && S().quotidien;
  if (!q || !q.date) return 0;
  return q.date === jourDe(Date.now()) || q.date === jourDe(autreJour(-1)) ? q.serie : 0;
};
PV.SERIE_MAX = 10;
PV.multSerie = () => 1 + Math.min(PV.SERIE_MAX, PV.serieJours()) / 100;

// ================================================================ jetons d'evenement
// Evenements de saison, a la vraie date. Pendant l'evenement, on gagne des
// jetons (defis, contrats, crises, recompense du jour, un par 10 min de jeu) ;
// 15 jetons debloquent pour toujours le batiment exclusif de l'evenement.
PV.EVENEMENTS = [
  { id: 'halloween', nom: 'Halloween', ico: '🎃', jetons: 'citrouilles', debut: [9, 15], fin: [10, 5], bat: 'citrouille' },
  { id: 'noel', nom: 'Noël', ico: '🎁', jetons: 'cadeaux', debut: [11, 1], fin: [0, 7], bat: 'sapin' },
  { id: 'printemps', nom: 'Printemps en fleurs', ico: '🌸', jetons: 'fleurs', debut: [3, 1], fin: [4, 15], bat: 'arche_fleurs' },
  { id: 'ete', nom: 'Fête de l\'été', ico: '🏖️', jetons: 'coquillages', debut: [6, 1], fin: [7, 31], bat: 'chateau_sable' }
];
PV.PRIX_EXCLUSIF = 15;
PV.evenementEnCours = function (t) {
  const d = new Date(t || Date.now()), v = d.getMonth() * 100 + d.getDate();
  for (const e of PV.EVENEMENTS) {
    const a = e.debut[0] * 100 + e.debut[1], b = e.fin[0] * 100 + e.fin[1];
    if (a <= b ? v >= a && v <= b : v >= a || v <= b) return e;
  }
  return null;
};
function etatEvt() {
  const s = S(), e = PV.evenementEnCours();
  if (!s.evt) s.evt = { id: '', an: 0, jetons: 0, jeu: 0 };
  if (e) {
    // un nouvel evenement (ou le meme l'annee suivante) : les jetons repartent de zero
    const an = new Date().getFullYear() - (e.debut[0] > new Date().getMonth() ? 1 : 0);
    if (s.evt.id !== e.id || s.evt.an !== an) { s.evt = { id: e.id, an, jetons: 0, jeu: 0 }; }
  }
  return s.evt;
}
PV.jetons = () => (PV.evenementEnCours() ? etatEvt().jetons : 0);
PV.gagnerJetons = function (n, pourquoi) {
  const e = PV.evenementEnCours();
  if (!e || !S()) return 0;
  etatEvt().jetons += n;
  if (pourquoi) toast(e.ico + ' +' + n + ' ' + PV.t(e.jetons) + ' (' + PV.t(pourquoi) + ')', 'niveau');
  return n;
};
PV.exclusifPossede = id => !!(S() && S().exclusifs && S().exclusifs[id]);
PV.debloquerExclusif = function () {
  const e = PV.evenementEnCours();
  if (!e) return { ok: false, raison: 'Aucun événement en cours' };
  if (PV.exclusifPossede(e.bat)) return { ok: false, raison: 'Déjà débloqué' };
  if (etatEvt().jetons < PV.PRIX_EXCLUSIF) return { ok: false, raison: PV.langue && PV.langue() !== 'fr' ? PV.t(PV.PRIX_EXCLUSIF - etatEvt().jetons > 1 ? 'Il manque :' : 'Il en manque un :') + ' ' + (PV.PRIX_EXCLUSIF - etatEvt().jetons) + ' ' + PV.t(e.jetons) : 'Il manque ' + (PV.PRIX_EXCLUSIF - etatEvt().jetons) + ' ' + e.jetons };
  etatEvt().jetons -= PV.PRIX_EXCLUSIF;
  (S().exclusifs || (S().exclusifs = {}))[e.bat] = true;
  return { ok: true, id: e.bat };
};

// ================================================================ prochain deblocage
// la chose la plus proche a debloquer : un batiment (habitants ou niveau) ou le palier suivant
PV.prochainDeblocage = function () {
  const s = S(), st = PV.stats(), pop = st.pop, liste = [];
  for (const d of PV.DEFS) {
    if (d.exclusif || d.id === 'mairie' || PV.debloque(d.id)) continue;
    if (d.debPop && (s.popMax || 0) < d.debPop && d.debloc <= s.niveau)
      liste.push({ p: Math.min(0.999, pop / d.debPop), txt: 'Encore ' + PV.fmt(Math.max(1, d.debPop - pop)) + ' habitants', nom: d.nom });
    else if (d.debloc === s.niveau + 1)
      liste.push({ p: Math.min(0.999, Math.max(0, s.xp) / PV.xpRequise()), txt: 'Niveau ' + (s.niveau + 1), nom: d.nom });
  }
  const N = PV.NIVEAUX_PAR_PALIER, finPalier = (PV.palier() + 1) * N + 1;
  if (s.niveau + 1 === finPalier) liste.push({ p: Math.min(0.999, Math.max(0, s.xp) / PV.xpRequise()), txt: 'Niveau ' + finPalier, nom: PV.nomPalier(PV.palier() + 1) });
  liste.sort((a, b) => b.p - a.p);
  return liste[0] || null;
};

// ================================================================ crises
// De temps en temps (ville non protegee), un probleme a regler en 6 minutes.
// Reussi : une belle recompense. Rate : rien de grave, juste la recompense perdue.
const DUREE_CRISE = 6 * 60e3;
const CRISES = [
  { id: 'egouts', ico: '🚽', titre: 'Les égouts saturent', k: 'egouts' },
  { id: 'elec', ico: '⚡', titre: 'Pic de consommation électrique', k: 'elec' },
  { id: 'eau', ico: '💧', titre: 'Sécheresse : l\'eau manque', k: 'eau' },
  { id: 'dechets', ico: '🗑️', titre: 'Les poubelles débordent', k: 'dechets' },
  { id: 'trafic', ico: '🚗', titre: 'Embouteillage géant' },
  { id: 'bonheur', ico: '🙁', titre: 'Les habitants grognent' }
];
function mesureCrise(c) {
  if (c.type === 'trafic') return Math.round(PV.fluiditeVille() * 100);
  if (c.type === 'bonheur') return Math.round(PV.bonheurVille());
  const d = CRISES.find(x => x.id === c.type);
  return d ? Math.round(PV.bilanServices().prod[d.k]) : 0;
}
PV.texteCrise = function (c) {
  const def = CRISES.find(x => x.id === c.type) || { k: null }, sv = def.k && PV.SERVICES.find(x => x.id === def.k);
  if (!def.k && c.type !== 'trafic' && c.type !== 'bonheur') return '';
  if (c.type === 'trafic') return 'Fais remonter la fluidité du trafic à ' + c.cible + ' %';
  if (c.type === 'bonheur') return 'Fais monter le bonheur à ' + c.cible + ' / 100';
  return 'Produis ' + PV.fmt(c.cible) + ' ' + sv.unite + ' ' + { egouts: 'd\'égouts traités', elec: 'd\'électricité', eau: 'd\'eau', dechets: 'de déchets traités' }[def.k];
};
PV.crise = () => (S() && S().crise) || null;
function lancerCrise() {
  const s = S(), bl = PV.bilanServices(), possibles = [];
  for (const def of CRISES) {
    if (def.k) {
      const p = bl.prod[def.k], b = bl.besoin[def.k];
      if (b < 50) continue;
      possibles.push({ type: def.id, cible: arrondi(Math.max(p, b) * 1.12 + 20) });
    } else if (def.id === 'trafic') {
      const f = Math.round(PV.fluiditeVille() * 100);
      if (f < 88) possibles.push({ type: 'trafic', cible: Math.min(95, f + 8) });
    } else {
      const h = Math.round(PV.bonheurVille());
      if (h < 85) possibles.push({ type: 'bonheur', cible: Math.min(90, h + 5) });
    }
  }
  if (!possibles.length) return;
  const c = possibles[rnd(possibles.length)];
  c.fin = Date.now() + DUREE_CRISE;
  c.depart = mesureCrise(c);
  c.argent = Math.round(Math.max(500, PV.revenuCadeau() * 60 * 8));
  c.xp = Math.round(PV.xpRequise() * 0.3);
  s.crise = c;
  const def = CRISES.find(x => x.id === c.type);
  son('non');
  toast(def.ico + ' ' + PV.t('Crise :') + ' ' + (PV.langue && PV.langue() === 'es' ? '¡' : '') + PV.t(def.titre) + ' ! ' + PV.texteCrise(c) + ' en ' + PV.dureeReelle(DUREE_CRISE / 1000), 'erreur');
}
function majCrise() {
  const s = S();
  if (!s.criseProchaine) s.criseProchaine = Date.now() + (10 + rnd(8)) * 60e3;
  const c = s.crise;
  if (!c) {
    if (Date.now() > s.criseProchaine && !PV.villeProtegee() && !(PV.tutoEnCours && PV.tutoEnCours())) {
      s.criseProchaine = Date.now() + (14 + rnd(10)) * 60e3;
      lancerCrise();
    }
    return;
  }
  c.valeur = mesureCrise(c);
  if (c.valeur >= c.cible) {
    delete s.crise;
    PV.gagner(c.argent, true); PV.gagnerXp(c.xp);
    son('palier');
    toast('✅ Crise réglée ! +' + PV.fmt(c.argent) + ' 💰 · +' + PV.fmt(c.xp) + ' XP', 'niveau');
    PV.gagnerJetons(4, 'crise réglée');
  } else if (Date.now() > c.fin) {
    delete s.crise;
    toast('⌛ Crise non réglée à temps : la récompense est perdue (rien de cassé)', 'erreur');
  }
}
// pub : 3 minutes de plus (une fois par crise)
PV.prolongerCrise = function () {
  const c = PV.crise();
  if (!c || c.prolongee) return false;
  c.fin += 3 * 60e3; c.prolongee = true;
  return true;
};

// ================================================================ contrats de la region
// Trois demandes par jour, renouvelees a minuit : livrer du bois ou des
// minerais, exporter de l'electricite, accueillir des habitants...
// Payees bien plus que le marche, avec un ticket d'amelioration.
function typesContrats() {
  const s = S(), t = [];
  if (PV.compteFinis('bucheron') > 0) t.push('bois');
  for (const m of PV.MINERAIS) if (s.bats.some(b => b.id === 'mine' && b.niv >= 1 && PV.gisement(b.x, b.y) === m.id) || PV.stockMinerai(m.id) > 0) t.push(m.id);
  if (PV.raccordeRegion()) t.push('export');
  t.push('pop', 'bonheur', 'revenu');
  return t;
}
function nouveauContrat(type) {
  const s = S(), st = PV.stats();
  const c = { type, fait: false, n: 0 };
  if (type === 'bois') { c.cible = arrondi(Math.max(40, Math.min(2000, PV.stockBois() * 0.6 + 60))); c.valeur = c.cible * PV.prixBois() * 2.5; }
  else if (type === 'export') { c.cible = 10 * 60; c.valeur = Math.max(400, PV.revenuCadeau() * 60 * 6); }
  else if (type === 'pop') { c.depart = Math.floor(st.pop); c.cible = arrondi(Math.max(40, st.pop * 0.04)); c.valeur = Math.max(400, PV.revenuCadeau() * 60 * 6); }
  else if (type === 'revenu') { c.cible = arrondi(Math.max(5, PV.revenuReference() * 1.06) * PV.SEC_PAR_HEURE); c.valeur = Math.max(400, PV.revenuCadeau() * 60 * 6); }
  else if (type === 'bonheur') { c.cible = Math.min(80, Math.round(PV.bonheurVille()) + 3); c.duree = 5 * 60; c.valeur = Math.max(400, PV.revenuCadeau() * 60 * 6); }
  else { c.cible = arrondi(Math.max(20, Math.min(3000, PV.stockMinerai(type) * 0.6 + 30))); c.valeur = c.cible * PV.prixMinerai(type) * 2.5; }
  c.valeur = Math.round(Math.max(300, c.valeur));
  return c;
}
function etatContrats() {
  const s = S(), auj = jourDe(Date.now());
  if (!s.contrats || (s.contrats.date !== auj && PV.horlogeFiable())) {
    const types = typesContrats(), liste = [];
    while (liste.length < 3 && types.length) liste.push(nouveauContrat(types.splice(rnd(types.length), 1)[0]));
    s.contrats = { date: auj, liste };
  }
  return s.contrats;
}
PV.contrats = () => etatContrats().liste;
const NOMS_RES = { bois: ['🪵', 'bûches'], charbon: ['⚫', 'charbon'], fer: ['🟤', 'fer'], or: ['🟡', 'or'] };
PV.texteContrat = function (c) {
  if (c.type === 'export') return 'Exporter de l\'électricité vers la région pendant ' + PV.dureeReelle(c.cible);
  if (c.type === 'pop') return 'Accueillir ' + PV.fmt(c.cible) + ' nouveaux habitants';
  if (c.type === 'revenu') return 'Atteindre ' + PV.fmt(c.cible) + ' 💰 / h de revenus';
  if (c.type === 'bonheur') return 'Garder le bonheur à ' + c.cible + ' pendant ' + PV.dureeReelle(c.duree);
  const r = NOMS_RES[c.type];
  return 'Livrer ' + PV.fmt(c.cible) + ' ' + r[0] + ' ' + r[1];
};
PV.iconeContrat = c => ({ export: '⚡', pop: '👥', bonheur: '🙂', revenu: '💰' }[c.type] || NOMS_RES[c.type][0]);
// progression 0 a 1
PV.progresContrat = function (c) {
  if (c.fait) return 1;
  if (c.type === 'export') return Math.min(1, c.n / c.cible);
  if (c.type === 'pop') return Math.min(1, Math.max(0, PV.stats().pop - c.depart) / c.cible);
  if (c.type === 'bonheur') return Math.min(1, c.n / c.duree);
  if (c.type === 'revenu') return Math.min(1, PV.revenuReference() * PV.SEC_PAR_HEURE / c.cible);
  const stock = c.type === 'bois' ? PV.stockBois() : PV.stockMinerai(c.type);
  return Math.min(1, stock / c.cible);
};
PV.remplirContrat = function (i) {
  const c = etatContrats().liste[i];
  if (!c || c.fait) return { ok: false };
  if (PV.progresContrat(c) < 1) return { ok: false, raison: 'Pas encore' };
  if (c.type === 'bois') S().bois.quantite -= c.cible;
  else if (NOMS_RES[c.type]) PV.ajouterMinerai(c.type, -c.cible);
  c.fait = true;
  PV.gagner(c.valeur, true);
  S().tickets = PV.tickets() + 1;
  PV.gagnerXp(Math.round(PV.xpRequise() * 0.15));
  PV.gagnerJetons(3, 'contrat');
  return { ok: true, valeur: c.valeur };
};
function majContrats(dt) {
  for (const c of etatContrats().liste) {
    if (c.fait) continue;
    if (c.type === 'export') { if (PV.bilanServices().exporte > 0) c.n += dt; }
    else if (c.type === 'bonheur') c.n = PV.bonheurVille() >= c.cible ? c.n + dt : 0;
  }
}

// ================================================================ defi de la semaine
// Le meme pour tous les joueurs la meme semaine (il depend de la date) ; on
// le mesure sur sa propre ville, a partir du lundi. Trois medailles a prendre,
// et le classement de ses meilleures semaines.
const SEMAINES = [
  { id: 'croissance', ico: '👥', nom: 'Grande croissance', txt: 'Gagne le plus d\'habitants possible cette semaine', paliers: [0.05, 0.12, 0.25] },
  { id: 'vert', ico: '🌳', nom: 'Ville verte', txt: 'Gagne des habitants sans aucune centrale à charbon en ville', paliers: [0.04, 0.1, 0.2] },
  { id: 'revenus', ico: '💰', nom: 'Boom économique', txt: 'Fais grimper tes revenus par heure', paliers: [0.05, 0.12, 0.25] },
  { id: 'bonheur', ico: '🙂', nom: 'Ville heureuse', txt: 'Fais monter le bonheur moyen de la ville', paliers: [3, 6, 10] }
];
const MEDAILLES = PV.langue && PV.langue() !== 'fr' ? ['🥉 ' + PV.t('Bronze'), '🥈 ' + PV.t('Argent (médaille)'), '🥇 ' + PV.t('Or')] : ['🥉 Bronze', '🥈 Argent', '🥇 Or'];
function cleSemaine(t) {
  const d = new Date(t || Date.now()); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));            // lundi
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}
function etatSemaine() {
  const s = S(), cle = cleSemaine();
  if (!s.semaine || (s.semaine.cle !== cle && PV.horlogeFiable())) {
    if (s.semaine && s.semaine.meilleur > 0) {
      (s.semaines || (s.semaines = [])).push({ cle: s.semaine.cle, type: s.semaine.type, score: s.semaine.meilleur, medailles: s.semaine.pris.length });
      s.semaines.sort((a, b) => b.medailles - a.medailles || b.score - a.score);
      s.semaines.length = Math.min(s.semaines.length, 10);
    }
    const pc = cle.split('-').map(Number), n = Math.floor(new Date(pc[0], pc[1] - 1, pc[2] || 1).getTime() / (7 * 864e5));
    const type = SEMAINES[((n % SEMAINES.length) + SEMAINES.length) % SEMAINES.length].id;
    s.semaine = { cle, type, depart: departSemaine(type), meilleur: 0, pris: [] };
  }
  return s.semaine;
}
function departSemaine(type) {
  if (type === 'revenus') return Math.max(1, PV.revenuNeutre ? PV.revenuNeutre() : PV.revenuReference());
  // (bonheur : au moins 40, qu'une taxe a 30 % juste avant ne fasse pas un point de depart au plancher)
  if (type === 'bonheur') return Math.max(40, Math.round(PV.bonheurVille()));
  return Math.max(50, Math.floor(PV.stats().pop));
}
// score : en % gagnes depuis lundi (en points pour le bonheur)
PV.scoreSemaine = function () {
  const w = etatSemaine();
  if (w.type === 'vert' && S().bats.some(b => b.id === 'centrale_charbon')) return 0;
  if (w.type === 'revenus') return Math.max(0, PV.revenuReference() / w.depart - 1);
  if (w.type === 'bonheur') return Math.max(0, Math.round(PV.bonheurVille()) - w.depart);
  return Math.max(0, PV.stats().pop / w.depart - 1);
};
PV.semaine = () => { const w = etatSemaine(); return Object.assign({ def: SEMAINES.find(x => x.id === w.type) }, w); };
PV.texteScoreSemaine = (type, v) => (type === 'bonheur' ? '+' + Math.round(v) + ' pts' : '+' + Math.round(v * 100) + ' %');
PV.prendreMedaille = function (i) {
  const w = etatSemaine(), def = SEMAINES.find(x => x.id === w.type);
  if (w.pris.indexOf(i) >= 0 || PV.scoreSemaine() < def.paliers[i]) return null;
  w.pris.push(i);
  const argent = Math.round(Math.max(1000, PV.revenuCadeau() * 60 * [10, 20, 40][i]));
  PV.gagner(argent, true);
  PV.gagnerXp(Math.round(PV.xpRequise() * [0.2, 0.35, 0.6][i]));
  if (i === 2) S().tickets = PV.tickets() + 2;
  PV.gagnerJetons(2 + i * 2, 'défi de la semaine');
  return { argent, medaille: MEDAILLES[i], tickets: i === 2 ? 2 : 0 };
};
PV.MEDAILLES = MEDAILLES;
PV.meilleuresSemaines = () => (S().semaines || []).slice(0, 5);
function majSemaine() {
  const w = etatSemaine(), v = PV.scoreSemaine();
  if (v > w.meilleur) w.meilleur = v;
}

// ================================================================ tutoriel guide
// Pour une nouvelle ville : pas d'ecran titre, la camera sur la mairie, et une
// main qui montre ou cliquer, en 5 etapes. La premiere maison se construit en
// 3 secondes et une famille arrive tout de suite (le premier « wow »).
const ETAPES = [
  { id: 'maison', txt: 'Pose ta première maison', onglet: 'ville', bat: 'maison', fini: () => PV.compter('maison') >= 1 },
  { id: 'route', txt: 'Trace une route : choisis « Route en goudron », puis clique deux points sur la carte', txtTactile: 'Trace une route : choisis « Route en goudron », puis touche deux points sur la carte', onglet: 'reseaux', bat: 'r:goudron',
    fini: () => S().routes.length > (S().tutoRoutes || 0) },
  { id: 'commerce', txt: 'Ouvre une boulangerie au bord d\'une route', onglet: 'ville', bat: 'boulangerie', fini: () => PV.compter('boulangerie') >= 1 },
  { id: 'elec', txt: 'Ajoute une éolienne pour l\'électricité', onglet: 'utilites', bat: 'eolienne', fini: () => PV.compter('eolienne') >= 1 },
  { id: 'maire', txt: 'Tu es maire !', fini: () => false }
];
PV.tutoEnCours = () => { const s = S(); return !!s && typeof s.tuto === 'number' && s.tuto < ETAPES.length; };
let main = null, bulle = null, finMaire = false;
function demarrerTuto() {
  const s = S();
  if (s.tuto === undefined) s.tuto = !s.nom && s.bats.length <= 1 ? 0 : 'fini';
  if (!PV.tutoEnCours()) return false;
  // pas d'ecran titre : on joue tout de suite, la camera sur la mairie
  PV.UI.passerTitre();
  PV.centrerSur(PV.C, PV.C + 1);
  if (PV.cam) PV.cam.cible = Math.max(PV.cam.cible, 1.25);
  s.tutoRoutes = s.tutoRoutes || s.routes.length;
  main = document.createElement('div'); main.id = 'tuto-main'; main.innerHTML = '<span><svg viewBox="0 0 24 24" width="40" height="40"><path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v1.5m0-.5a1.5 1.5 0 0 1 3 0V16c0 3-2.5 5.5-5.5 5.5h-2c-2 0-3.3-.8-4.5-2.3L4.3 15.5a1.6 1.6 0 0 1 2.4-2.1L9 15.5z" fill="#fff" stroke="#23282d" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg></span>';
  bulle = document.createElement('div'); bulle.id = 'tuto';
  // (construite une fois : le texte change, le bouton reste le meme)
  bulle.innerHTML = '<small id="tuto-etape"></small><b id="tuto-txt"></b><button class="btn mini" id="tuto-passer">Passer le tutoriel ⏭</button>';
  bulle.querySelector('#tuto-passer').onclick = passerTuto;
  document.body.appendChild(main); document.body.appendChild(bulle);
  // la musique demarre au premier geste du joueur (regle des navigateurs)
  document.addEventListener('pointerdown', () => PV.musique && PV.musique.demarrer(), { once: true });
  majTuto();
  return true;
}
function cible(e) {
  // l'element a montrer, selon l'endroit ou en est le joueur
  if (!e.bat) return null;
  const menuOuvert = PV.UI.menuOuvert();
  const mode = PV.mode.type;
  if (mode === 'construire' && PV.mode.id === e.bat) return { carte: caseConseillee(e.bat) };
  if (mode === 'routes' && e.id === 'route') {
    const c = caseConseillee('route');
    return { carte: c && PV.premierPointTrace && PV.premierPointTrace() && c.fin ? c.fin : c };
  }
  if (!menuOuvert) return { el: $('#btn-construire') };
  const tab = document.querySelector('.onglet[data-onglet="' + e.onglet + '"]');
  if (tab && !tab.classList.contains('actif')) return { el: tab };
  return { el: document.querySelector('[data-id="' + e.bat + '"]') };
}
// une bonne case pour poser le batiment, pres de la mairie
let conseil = null, conseilCle = '', vueGlissee = '';
function caseConseillee(id) {
  const cle = id + S().bats.length + ':' + S().routes.length;
  if (cle === conseilCle) return conseil;
  conseilCle = cle; conseil = null;
  const C = PV.C;
  for (let r = 1; r < 12 && !conseil; r++) for (let dy = -r; dy <= r && !conseil; dy++) for (let dx = -r; dx <= r && !conseil; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = C + dx, y = C + dy;
    if (id === 'route') {
      if (!PV.estRoute(x, y)) continue;
      for (const [ex, ey] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        let ok = true;
        for (let k = 1; k <= 3 && ok; k++) { const cx = x + ex * k, cy = y + ey * k; ok = PV.dansCarte(cx, cy) && PV.libre(cx, cy) && !PV.arbreEn(cx, cy) && !PV.estRoute(cx, cy); }
        if (ok) { conseil = { x: x + ex, y: y + ey, fin: { x: x + ex * 3, y: y + ey * 3 } }; break; }
      }
    }
    else if (PV.planifier(id, x, y, !PV.DEF[id].sansRoute).ok) conseil = { x, y };
  }
  return conseil;
}
function majTuto() {
  if (!main) return;
  const s = S();
  if (!PV.tutoEnCours()) { main.remove(); bulle.remove(); main = bulle = null; return; }
  let e = ETAPES[s.tuto];
  if (e.id === 'elec' && !s.tutoAide && PV.etat().argent < PV.prix('eolienne')) {
    s.tutoAide = true;
    const n = Math.ceil(PV.prix('eolienne') - PV.etat().argent + 50);
    PV.offrirArgent ? PV.offrirArgent(n) : (PV.etat().argent += n);
    toast('🎁 ' + PV.t('La région t\'aide pour ta première éolienne :') + ' +' + PV.fmt(n) + ' 💰', 'niveau');
  }
  while (e.fini()) { s.tuto++; son('palier'); PV.mesure('tuto_' + s.tuto + '_' + ETAPES[s.tuto - 1].id); if (s.tuto === 1) s.tutoRoutes = s.routes.length; e = ETAPES[s.tuto]; }
  const et = 'Étape ' + (s.tuto + 1) + ' / ' + ETAPES.length;
  if (bulle.__et !== et) { bulle.__et = et; bulle.querySelector('#tuto-etape').textContent = et; bulle.querySelector('#tuto-txt').textContent = PV.tactile() && e.txtTactile ? e.txtTactile : e.txt; }
  bulle.querySelector('#tuto-passer').style.display = e.id === 'maire' ? 'none' : '';
  if (e.id === 'maire') { main.style.display = 'none'; if (!finMaire) { finMaire = true; feliciterMaire(); } return; }
  const c = cible(e);
  let x = null, y = null;
  if (c && c.el) {
    let r = c.el.getBoundingClientRect();
    // hors de l'ecran (liste de cartes ou d'onglets qui defile) : on l'amene en vue
    if (r.width && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)) {
      try { c.el.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { }
      r = c.el.getBoundingClientRect();
    }
    if (r.width) { x = Math.max(20, Math.min(innerWidth - 20, r.left + r.width / 2)); y = Math.max(20, Math.min(innerHeight - 20, r.top + r.height / 2)); }
  }
  else if (c && c.carte && PV.caseVersEcran) {
    [x, y] = PV.caseVersEcran(c.carte.x + 0.5, c.carte.y + 0.5);
    // case cachee par le bandeau d'aide (telephone a l'horizontale) : on fait glisser la carte, une fois par case
    const bd = $('#bandeau'), rb = bd && bd.classList.contains('visible') ? bd.getBoundingClientRect() : null, cleV = c.carte.x + ',' + c.carte.y;
    if (rb && rb.height && x > rb.left - 30 && x < rb.right + 30 && y > rb.top - 30 && y < rb.bottom + 30 && vueGlissee !== cleV && PV.glisserVue) {
      vueGlissee = cleV;
      PV.glisserVue(0, rb.bottom + 50 - y);
      [x, y] = PV.caseVersEcran(c.carte.x + 0.5, c.carte.y + 0.5);
    }
  }
  if (x === null) { main.style.display = 'none'; return; }
  main.style.display = '';
  main.style.left = x + 'px'; main.style.top = y + 'px';
  // (la main ne doit jamais pointer sur la bulle : la bulle change alors de cote)
  bulle.classList.toggle('cote', x < innerWidth / 2);         // (en largeur : la bulle passe du cote oppose a la main)
}
// Passer le tutoriel (joueur qui connait deja les city builders) : il garde
// la meme prime de fondation, et les objectifs prennent le relais
function passerTuto() {
  son('clic');
  PV.UI.modal('<h2>Passer le tutoriel ?</h2><p>Tu pourras toujours suivre les <b>🎯 objectifs</b> : ils te guident et rapportent de l\'argent.</p>', [
    { txt: 'Annuler' },
    { txt: 'Passer', cls: 'vert', action: () => {
      const s = S();
      if (!PV.tutoEnCours() || finMaire || ETAPES[s.tuto].id === 'maire') return;      // (deja felicite : la prime est donnee la-bas)
      s.tuto = ETAPES.length; finMaire = true;
      if (!s.nom) s.nom = 'Skyline Rise';
      PV.mesure('tuto_passe');
      PV.gagner(2000, true);
      toast('🎉 ' + (PV.langue() === 'es' ? '¡' + s.nom + ' ' + PV.t('est fondée ! +2 000').replace('¡', '') : s.nom + ' ' + PV.t('est fondée ! +2 000')) + ' 💰', 'niveau');
      PV.sauver(); PV.UI.maj(true);
      majTuto();
      // (la recompense du jour est peut-etre deja ouverte depuis l'accueil : pas deux fois)
      if (PV.UI.recompenseDuJour && !document.querySelector('.modal-fond')) PV.UI.recompenseDuJour();
    } }
  ]);
}
// derniere etape : on nomme sa ville, une prime, puis la recompense du jour
PV.feliciterMaire = () => feliciterMaire();
function feliciterMaire() {
  son('palier');
  // (deja nommee a l'accueil : on garde son nom, on ne le redemande pas)
  const nommee = !!(S().nom && String(S().nom).trim());
  let nomSaisi = '';                 // (la fenetre est retiree avant l'action : on garde le nom tape au fil de la frappe)
  PV.UI.modal('<div class="grand-emoji">🏡</div><h2>Bravo, tu es maire !</h2>' +
    (nommee ? '<p>Maison, route, commerce, électricité : ta ville tourne !</p>'
      : '<p>Maison, route, commerce, électricité : ta ville tourne. Comment s\'appelle-t-elle ?</p>' +
        '<input id="nom-ville" class="champ-texte" maxlength="24" placeholder="Skyline Rise" autocomplete="off">') +
    '<p>Les <b>🎯 objectifs</b> te guident ensuite et rapportent de l\'argent.</p>',
    [{ txt: nommee ? 'Super !' : 'Fonder ma ville', cls: 'vert', action: () => {
      const s = S();
      if (!nommee) s.nom = (nomSaisi || '').replace(/[<>&\x22]/g, '').trim().slice(0, 24) || 'Skyline Rise';
      s.tuto = ETAPES.length;
      PV.mesure('tuto_fini');
      PV.gagner(2000, true);
      toast('🎉 ' + (PV.langue() === 'es' ? '¡' + s.nom + ' ' + PV.t('est fondée ! +2 000').replace('¡', '') : s.nom + ' ' + PV.t('est fondée ! +2 000')) + ' 💰', 'niveau');      // (le nom n'est pas dans le dictionnaire)
      PV.sauver(); PV.UI.maj(true);
      if (PV.UI.recompenseDuJour) PV.UI.recompenseDuJour();
    } }]);
  const cs = document.querySelectorAll('#nom-ville'), c = cs[cs.length - 1];     // (le champ de cette fenetre-ci)
  if (c) {
    c.oninput = () => { nomSaisi = c.value; };
    c.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); nomSaisi = c.value; c.closest('.modal').querySelector('.btn.vert').click(); } };
    setTimeout(() => { if (c.isConnected) c.focus(); }, 50);
  }
}
// premier « wow » : la premiere maison du tutoriel sort de terre en 3 s,
// une famille arrive aussitot et paie son premier loyer
let premiereMaison = null;
PV.apresConstruction = function (id) {
  if (!PV.tutoEnCours() || S().tuto !== 0 || id !== 'maison') return;
  const b = S().bats[S().bats.length - 1];
  if (b && b.chantier) { b.chantier.fin = b.chantier.debut + 3000; premiereMaison = b; }
};
function majPremiereMaison() {
  const b = premiereMaison;
  if (!b || b.chantier) return;
  premiereMaison = null;
  b.venant = (b.venant || 0) + 2;
  if (!(PV.emmenager && PV.emmenager(b, 2))) PV.arriveeFamille(b, 2);
  PV.gagner(250, true);
  son('piece');
  toast('🏠 Ta première maison est prête : une famille emménage ! Premier loyer : +250 💰', 'niveau');
}

// ================================================================ trophees
// Des succes a collectionner (comme les badges des jeux en ligne) : chacun
// donne +1 % de revenus pour toujours. Ils survivent a l'heritage.
const ileFaite = () => PV.ILES ? PV.ILES.filter(i => PV.etatIle(i.id).decouverte).length : 0;
const nbBats = () => S().bats.filter(b => b.niv >= 1).length;
const compteur = k => (S().compteurs && +S().compteurs[k]) || 0;
const SUCCES = [
  { id: 'pop100', ico: '👥', nom: 'Premier quartier', txt: '100 habitants', v: () => S().popMax || 0, c: 100 },
  { id: 'pop1k', ico: '👥', nom: 'Petite ville', txt: '1 000 habitants', v: () => S().popMax || 0, c: 1000 },
  { id: 'pop10k', ico: '👥', nom: 'Grande ville', txt: '10 000 habitants', v: () => S().popMax || 0, c: 10000 },
  { id: 'pop100k', ico: '👥', nom: 'Métropole', txt: '100 000 habitants', v: () => S().popMax || 0, c: 100000 },
  { id: 'niv10', ico: '⭐', nom: 'Maire confirmé', txt: 'Niveau 10', v: () => S().niveau, c: 10 },
  { id: 'niv20', ico: '⭐', nom: 'Maire expert', txt: 'Niveau 20', v: () => S().niveau, c: 20 },
  { id: 'niv30', ico: '⭐', nom: 'Maire légendaire', txt: 'Niveau 30', v: () => S().niveau, c: 30 },
  { id: 'bat25', ico: '🏗️', nom: 'Bâtisseur', txt: '25 bâtiments', v: nbBats, c: 25 },
  { id: 'bat100', ico: '🏗️', nom: 'Architecte', txt: '100 bâtiments', v: nbBats, c: 100 },
  { id: 'bat250', ico: '🏗️', nom: 'Urbaniste', txt: '250 bâtiments', v: nbBats, c: 250 },
  { id: 'obj25', ico: '🎯', nom: 'Appliqué', txt: '25 objectifs réussis', v: () => (S().obj && S().obj.faits) || 0, c: 25 },
  { id: 'obj100', ico: '🎯', nom: 'Infatigable', txt: '100 objectifs réussis', v: () => (S().obj && S().obj.faits) || 0, c: 100 },
  { id: 'cad10', ico: '🎁', nom: 'Chasseur de cadeaux', txt: '10 cadeaux attrapés', v: () => compteur('cadeaux'), c: 10 },
  { id: 'cad50', ico: '🎁', nom: 'Père Noël', txt: '50 cadeaux attrapés', v: () => compteur('cadeaux'), c: 50 },
  { id: 'serie7', ico: '🔥', nom: 'Fidèle', txt: '7 jours de suite', v: () => PV.serieJours(), c: 7 },
  { id: 'heureux', ico: '🙂', nom: 'Ville heureuse', txt: 'Bonheur 80 avec 1 000 habitants', v: () => (PV.stats().pop >= 1000 ? PV.bonheurVille() : 0), c: 80 },
  { id: 'port', ico: '⚓', nom: 'Capitaine', txt: 'Port rénové', v: () => (PV.portRenove && PV.portRenove() ? 1 : 0), c: 1 },
  { id: 'ile1', ico: '🏝️', nom: 'Explorateur', txt: 'Une île découverte', v: ileFaite, c: 1 },
  { id: 'iles', ico: '🏝️', nom: 'Navigateur', txt: 'Toutes les îles découvertes', v: ileFaite, c: () => (PV.ILES ? PV.ILES.length : 99) },
  { id: 'merveille', ico: '🏛️', nom: 'Bâtisseur de merveilles', txt: 'Une merveille', v: () => (S().bats.some(b => b.niv >= 1 && PV.DEF[b.id].billets) ? 1 : 0), c: 1 },
  { id: 'million', ico: '💰', nom: 'Millionnaire', txt: () => PV.fmt(1e6) + ' gagné en tout', v: () => S().totalGagne || 0, c: 1e6 },
  { id: 'milliard', ico: '💰', nom: 'Milliardaire', txt: () => PV.fmt(1e9) + ' gagné en tout', /* (« 1 Md », « 1 B », « 1 Mrd. »... selon la langue) */ v: () => S().totalGagne || 0, c: 1e9 },
  { id: 'heritage', ico: '🌟', nom: 'Dynastie', txt: 'Fonder une 2e ville (héritage)', v: () => (S().heritage && S().heritage.villes) || 1, c: 2 }
];
PV.SUCCES = SUCCES;
const cibleSucces = t => (typeof t.c === 'function' ? t.c() : t.c);
function succesFaits() { const s = S(); if (!s.succes || typeof s.succes !== 'object' || Array.isArray(s.succes)) s.succes = {}; return s.succes; }
PV.succesObtenu = id => !!succesFaits()[id];
PV.nbSucces = () => SUCCES.filter(t => succesFaits()[t.id]).length;
PV.multSucces = () => (S() ? 1 + PV.nbSucces() / 100 : 1);
PV.progresSucces = t => { try { return Math.min(1, (+t.v() || 0) / cibleSucces(t)); } catch (e) { return 0; } };
PV.compterSucces = function (k, n) {
  const s = S();
  if (!s.compteurs || typeof s.compteurs !== 'object') s.compteurs = {};
  s.compteurs[k] = (+s.compteurs[k] || 0) + n;
};
PV.verifierSucces = () => verifierSucces();
function verifierSucces() {
  const faits = succesFaits(), nouveaux = [];
  for (const t of SUCCES) if (!faits[t.id] && PV.progresSucces(t) >= 1) { faits[t.id] = Date.now(); nouveaux.push(t); }
  if (!nouveaux.length) return;
  if (PV.invaliderProductions) PV.invaliderProductions();
  son('palier');
  // (une ville deja avancee en debloque plusieurs d'un coup : un seul message)
  // (le nom est traduit a part : la phrase assemblee n'est pas dans le dictionnaire)
  if (nouveaux.length === 1) toast('🏆 ' + PV.t('Trophée :') + ' ' + PV.t(nouveaux[0].nom) + ' ! ' + PV.t('Revenus +1 % pour toujours'), 'niveau');
  else toast('🏆 ' + nouveaux.length + ' trophées débloqués ! Revenus +' + nouveaux.length + ' % pour toujours', 'niveau');
  for (const t of nouveaux) if (PV.mesure) PV.mesure('trophee_' + t.id);
}

// ================================================================ boucle
let accu = 0;
PV.majRetention = function (dt) {
  if (!S()) return;
  majPremiereMaison();
  accu += dt;
  majContrats(dt);
  if (!PV.pause) majRdv(dt);
  const e = etatEvt();
  if (PV.evenementEnCours()) { e.jeu += dt; if (e.jeu >= 600) { e.jeu -= 600; PV.gagnerJetons(1, '10 min de jeu'); } }
  if (accu < 1) return;
  accu = 0;
  verifierSucces();
  majCrise();
  majSemaine();
};
PV.decalerTempsRetention = function (ms) {
  const c = S() && S().crise;
  if (c) c.fin += ms;
  if (S() && S().criseProchaine) S().criseProchaine += ms;
};

// ================================================================ rendez-vous
// Ce qui attend le joueur aujourd'hui (ecran titre) et demain (fin de session,
// panneau 🎯) : il sait ce qu'il raterait en ne revenant pas.
PV.aujourdhui = function () {
  const l = [], r = PV.recompenseDuJour();
  if (r) l.push({ ico: r.jour === PV.JOURS_RECOMPENSE ? '💎' : '🎁', txt: 'Coffre du jour ' + r.jour + ' / ' + PV.JOURS_RECOMPENSE });
  if (PV.contrats().some(c => !c.fait)) l.push({ ico: '📜', txt: PV.contrats().filter(c => !c.fait).length + ' contrats de la région' });
  const w = PV.semaine();
  if (w.pris.length < w.def.paliers.length) l.push({ ico: '🏆', txt: 'Défi de la semaine : ' + w.def.nom });
  const e = PV.evenementEnCours();
  if (e && !PV.exclusifPossede(e.bat)) l.push({ ico: e.ico, txt: e.nom + ' : ' + PV.jetons() + ' / ' + PV.PRIX_EXCLUSIF + ' ' + e.jetons });
  return l;
};
PV.demain = function () {
  const l = [], q = S().quotidien, serie = PV.serieJours();
  const j = q && q.date === jourDe(Date.now()) ? (q.serie % PV.JOURS_RECOMPENSE) + 1 : 1;
  l.push({ ico: j === PV.JOURS_RECOMPENSE ? '💎' : '🎁', txt: 'Coffre du jour ' + j + (j === PV.JOURS_RECOMPENSE ? ' : le gros coffre !' : ' / ' + PV.JOURS_RECOMPENSE) });
  if (serie) l.push({ ico: '🔥', txt: serie < PV.SERIE_MAX ? 'Série de ' + (serie + 1) + ' jours : revenus +' + (serie + 1) + ' %' : 'Garde ta série : revenus +' + PV.SERIE_MAX + ' %' });
  l.push({ ico: '📜', txt: '3 nouveaux contrats de la région' });
  const d = new Date(autreJour(1));
  if (d.getDay() === 1) l.push({ ico: '🏆', txt: 'Un nouveau défi de la semaine' });
  const e = PV.evenementEnCours(), e2 = PV.evenementEnCours(d.getTime());
  if (e2 && e2 !== e) l.push({ ico: e2.ico, txt: 'Début de l\'événement ' + e2.nom });
  else if (e && !e2) l.push({ ico: e.ico, txt: 'Dernier jour passé : l\'événement ' + e.nom + ' est fini' });
  return l;
};
const listeRdv = l => l.map(x => '<li><span>' + x.ico + '</span>' + x.txt + '</li>').join('');
// ecran titre d'une ville deja commencee : ce qui l'attend aujourd'hui
function rdvTitre() {
  const p = $('#titre p');
  if (!p || !S().nom || $('#titre-rdv')) return;
  const l = PV.aujourdhui();
  if (l.length) p.insertAdjacentHTML('afterend', '<ul id="titre-rdv" class="rdv">' + listeRdv(l) + '</ul>');
}
// fin de session : apres 15 min de jeu (une fois par jour), une carte « À demain »
// discrete ; elle revient si le joueur quitte l'onglet puis revient
let jeuSession = 0, rdvMontre = false;
function majRdv(dt) {
  jeuSession += dt;
  if (rdvMontre || jeuSession < 900 || PV.tutoEnCours() || PV.crise() || PV.recompenseDuJour()) return;
  if (S().rdvVu === jourDe(Date.now())) { rdvMontre = true; return; }
  rdvMontre = true; S().rdvVu = jourDe(Date.now());
  montrerRdv();
}
function montrerRdv() {
  let c = $('#rdv');
  if (!c) { document.body.insertAdjacentHTML('beforeend', '<div id="rdv"></div>'); c = $('#rdv'); }
  c.innerHTML = '<button class="fermer" title="Fermer">✕</button><b>📅 Demain, ta ville t\'attend</b><ul class="rdv">' + listeRdv(PV.demain()) + '</ul>';
  c.classList.add('visible');
  c.querySelector('.fermer').onclick = () => c.classList.remove('visible');
  clearTimeout(montrerRdv.t);
  montrerRdv.t = setTimeout(() => c.classList.remove('visible'), 20000);
}
PV.montrerRdv = montrerRdv;

// ================================================================ affichage
// la ligne « prochain deblocage » et la serie, dans la barre du haut ; la crise
// en cours dans une carte ; contrats, evenement et semaine dans le panneau 🎯
function initAffichage() {
  const niv = $('#niveau-bloc');
  if (niv && !$('#serie-bloc')) niv.insertAdjacentHTML('beforebegin', '<div class="hud-item" id="serie-bloc" title="Série de jours d\'affilée : +1 % de revenus par jour (10 % max)">' +
    '<span class="ico">🔥</span><div><b id="serie">0</b><small id="serie-txt">jours</small></div></div><i class="sep"></i>');
  document.body.insertAdjacentHTML('beforeend', '<div id="a-venir"></div><div id="crise"></div>');
  setInterval(() => { majTuto(); majAffichage(); }, 200);
}
let sigCrise = '';
function majAffichage() {
  if (!S()) return;
  const sur = document.body.classList.contains('sur-titre') || document.body.classList.contains('photo');
  const serie = PV.serieJours(), sb = $('#serie-bloc');
  if (sb && sb.__serie !== serie) { sb.__serie = serie; sb.style.display = serie ? '' : 'none'; $('#serie').textContent = serie; $('#serie-txt').textContent = serie > 1 ? 'jours' : 'jour'; if (sb.nextElementSibling) sb.nextElementSibling.style.display = serie ? '' : 'none'; }
  // prochain deblocage
  const av = $('#a-venir'), p = !sur && !PV.tutoEnCours() && PV.prochainDeblocage();
  if (av) {
    if (!p) { if (av.style.display !== 'none') av.style.display = 'none'; }
    else {
      if (av.style.display) av.style.display = '';
      const html = '<span>🔓 ' + p.txt + ' → <b>' + p.nom + '</b></span><i><i style="width:' + Math.round(p.p * 100) + '%"></i></i>';
      if (av.__html !== html) { av.__html = html; av.innerHTML = html; }   // (pas innerHTML : les emojis y sont devenus des icones)
    }
  }
  // crise
  const cz = $('#crise'), c = PV.crise();
  if (!cz) return;
  if (!c || sur) { cz.classList.remove('visible'); sigCrise = ''; return; }
  const def = CRISES.find(x => x.id === c.type), reste = Math.max(0, (c.fin - Date.now()) / 1000);
  if (!def) { S().crise = null; return; }
  const p0 = c.depart, v = c.valeur === undefined ? p0 : c.valeur, pr = Math.max(0, Math.min(1, (v - p0) / Math.max(1, c.cible - p0)));
  const sig = c.type + c.cible + '|' + Math.ceil(reste) + '|' + v + '|' + !!c.prolongee;
  if (sig === sigCrise) return;
  sigCrise = sig;
  cz.innerHTML = '<b>' + def.ico + ' ' + def.titre + '</b><span>' + PV.texteCrise(c) + '</span>' +
    '<div class="crise-barre"><i style="width:' + Math.round(pr * 100) + '%"></i></div>' +
    '<small>' + PV.fmt(v) + ' / ' + PV.fmt(c.cible) + ' · ⏱️ ' + PV.dureeReelle(reste) + ' · ' + PV.t('récompense') + ' ' + PV.fmt(c.argent) + ' 💰</small>' +
    (c.prolongee ? '' : '<button class="btn mini pub" id="crise-pub">📺 +3 min</button>');
  cz.classList.add('visible');
  const b = $('#crise-pub');
  if (b) b.onclick = () => PV.Ads.recompense(ok => { if (ok && PV.prolongerCrise()) { toast('⏱️ 3 minutes de plus pour régler la crise', 'niveau'); sigCrise = ''; } });
}
// sections ajoutees au panneau des objectifs
PV.sigPanneauRetention = function () {
  const w = PV.semaine();
  return PV.contrats().map(c => c.fait + ':' + Math.round(PV.progresContrat(c) * 50)).join(',') + '|' + PV.jetons() + '|' + Math.round(PV.scoreSemaine() * 100) + w.pris.join('') + '|' + PV.serieJours();
};
PV.htmlPanneauRetention = function () {
  let h = '';
  const evt = PV.evenementEnCours();
  if (evt) {
    const possede = PV.exclusifPossede(evt.bat), j = PV.jetons();
    h += '<div class="obj-titre defis-titre">' + evt.ico + ' ' + evt.nom + '<small>' + j + ' ' + evt.jetons + '</small></div>' +
      '<div class="obj"><span class="ico">' + evt.ico + '</span><div class="obj-corps"><div class="obj-texte">' +
      (possede ? '« ' + PV.DEF[evt.bat].nom + ' » débloqué : il est dans le menu Loisirs' : 'Exclusif : « ' + PV.DEF[evt.bat].nom + ' » contre ' + PV.PRIX_EXCLUSIF + ' ' + evt.jetons) + '</div>' +
      (possede ? '' : '<div class="obj-barre"><div style="width:' + Math.min(100, Math.round(j / PV.PRIX_EXCLUSIF * 100)) + '%"></div></div><div class="doux">Gagne-les avec les défis, contrats, crises, la récompense du jour et en jouant</div>') + '</div>' +
      (possede ? '<span class="obj-compte">✅</span>' : j >= PV.PRIX_EXCLUSIF ? '<button class="btn vert mini" id="evt-debloquer">Débloquer</button>' : '<span class="obj-compte">' + j + '/' + PV.PRIX_EXCLUSIF + '</span>') + '</div>';
  }
  h += '<div class="obj-titre defis-titre">📜 Contrats de la région<small>renouvelés à minuit</small></div>' +
    PV.contrats().map((c, i) => {
      const p = PV.progresContrat(c);
      return '<div class="obj' + (c.fait ? ' fini' : '') + '"><span class="ico">' + PV.iconeContrat(c) + '</span><div class="obj-corps"><div class="obj-texte">' + PV.texteContrat(c) + '</div>' +
        (c.fait ? '' : '<div class="obj-barre"><div style="width:' + Math.round(p * 100) + '%"></div></div><div class="doux">+' + PV.fmt(c.valeur) + ' 💰 · 🎟️ 1 ticket</div>') + '</div>' +
        (c.fait ? '<span class="obj-compte">✅</span>' : p >= 1 ? '<button class="btn vert mini contrat-ok" data-i="' + i + '">' + (NOMS_RES[c.type] ? 'Livrer' : 'Valider') + '</button>' : '<span class="obj-compte">' + Math.floor(p * 100) + ' %</span>') + '</div>';
    }).join('');
  const w = PV.semaine(), sc = PV.scoreSemaine();
  h += '<div class="obj-titre defis-titre">🏆 Défi de la semaine : ' + w.def.nom + '<small>' + PV.texteScoreSemaine(w.type, sc) + '</small></div>' +
    '<div class="doux semaine-txt">' + w.def.ico + ' ' + w.def.txt + (w.type === 'vert' && sc === 0 && S().bats.some(b => b.id === 'centrale_charbon') ? ' <b class="alerte">(une centrale à charbon est là : score à 0)</b>' : '') + '</div>' +
    '<div class="medailles">' + w.def.paliers.map((pl, i) => {
      const pris = w.pris.indexOf(i) >= 0, ok = sc >= pl;
      return '<button class="btn mini medaille' + (pris ? ' prise' : ok ? ' vert' : '') + '" data-m="' + i + '"' + (pris || !ok ? ' disabled' : '') + '>' + MEDAILLES[i] + '<small>' + PV.texteScoreSemaine(w.type, pl) + '</small></button>';
    }).join('') + '</div>';
  const best = PV.meilleuresSemaines();
  if (best.length) h += '<div class="doux semaine-txt">Tes meilleures semaines : ' + best.map((b, i) => (i + 1) + '. ' + (SEMAINES.find(x => x.id === b.type) || SEMAINES[0]).ico + ' ' + PV.texteScoreSemaine(b.type, b.score) + ' ' + '🏅'.repeat(b.medailles)).join(' · ') + '</div>';
  h += '<div class="obj-titre defis-titre">📅 Demain<small>reviens pour ne rien rater</small></div><ul class="rdv doux">' + listeRdv(PV.demain()) + '</ul>';
  return h;
};
PV.brancherPanneauRetention = function (zone, refaire) {
  for (const b of zone.querySelectorAll('.contrat-ok')) b.onclick = e => {
    e.stopPropagation();
    const r = PV.remplirContrat(+b.dataset.i);
    if (r.ok) { son('palier'); toast('📜 Contrat rempli : +' + PV.fmt(r.valeur) + ' 💰 · 🎟️ +1', 'niveau'); }
    refaire();
  };
  for (const b of zone.querySelectorAll('[data-m]')) b.onclick = e => {
    e.stopPropagation();
    const r = PV.prendreMedaille(+b.dataset.m);
    if (r) { son('epique'); toast(r.medaille + ' de la semaine : +' + PV.fmt(r.argent) + ' 💰' + (r.tickets ? ' et 🎟️ ' + r.tickets + ' tickets' : ''), 'niveau'); }
    refaire();
  };
  const ev = zone.querySelector('#evt-debloquer');
  if (ev) ev.onclick = e => {
    e.stopPropagation();
    const r = PV.debloquerExclusif();
    if (!r.ok) { toast(r.raison, 'erreur'); return; }
    son('epique');
    toast(PV.langue() !== 'fr' ? '✨ ' + PV.t(PV.DEF[r.id].nom) + ': ' + PV.t('à toi pour toujours, menu Construire › Loisirs') : '✨ « ' + PV.DEF[r.id].nom + ' » est à toi pour toujours : menu Construire › Loisirs', 'niveau');
    refaire();
  };
};

// on se branche sur les recompenses existantes pour donner des jetons d'evenement
const brancher = (nom, apres) => {
  const f = PV[nom];
  if (!f) return;
  PV[nom] = function () { const r = f.apply(this, arguments); apres(r, arguments); return r; };
};
brancher('prendreCoffreDefis', r => { if (r) PV.gagnerJetons(4, 'défis du jour'); });
brancher('prendreRecompenseDuJour', r => { if (r) PV.gagnerJetons(3, 'récompense du jour'); });
brancher('ouvrirSurprise', () => PV.gagnerJetons(1));
brancher('construire', (r, a) => { if (r && r.ok) PV.apresConstruction(a[0]); });

PV.initRetention = function () {
  initAffichage();
  const tuto = demarrerTuto();
  PV.nouveauJoueur = !!tuto;
  if (!tuto) rdvTitre();
  // un evenement de saison en cours : on l'annonce une fois par jour
  const e = PV.evenementEnCours(), s = S();
  if (e && s.evtAnnonce !== jourDe(Date.now()) && !tuto) {
    s.evtAnnonce = jourDe(Date.now());
    setTimeout(() => toast(PV.langue() === 'fr' ? e.ico + ' Événement ' + e.nom + ' ! Gagne des ' + e.jetons + ' pour débloquer « ' + PV.DEF[e.bat].nom + ' » (voir 🎯)'
      : e.ico + ' ' + PV.t(e.nom) + '! ' + PV.t('Gagne des jetons pour débloquer :') + ' ' + PV.t(PV.DEF[e.bat].nom) + ' (🎯 ' + PV.t(e.jetons) + ')', 'niveau'), 4000);
  }
  return tuto;
};

})(window.PV = window.PV || {});
