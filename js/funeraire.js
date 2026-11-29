// ============================================================
//  Petite Ville - services funeraires (facon Cities: Skylines)
//  On ne simule pas l'age des habitants (trop lourd pour un petit telephone) :
//  les deces restent tires au hasard (services.js). Ici, seulement la prise en
//  charge : chaque defunt attend dans son logement qu'un corbillard vienne le
//  chercher. Le corbillard part d'un cimetiere ou d'un crematorium, roule par
//  les routes, s'arrete devant la maison puis rentre. Le cimetiere se remplit
//  (on peut le vider vers un crematorium) ; le crematorium incinere peu a peu
//  ce qu'il recoit. Un defunt qui attend trop rend tout le logement malheureux.
// ============================================================
'use strict';
(function (PV) {

const S = () => PV.etat();
const mult = b => PV.EQ.services.multNiveau(Math.max(1, b.niv));
const jour = () => (S().horloge || 0) / 1440;                     // en jours de jeu
PV.CHARGE_CORBILLARD = 10;                                          // defunts par voyage
// pas de portee : un corbillard va partout, mais un long trajet prend du temps
// et coute du carburant (par case de route parcourue, aller et retour, x palier)
PV.CARBURANT_CASE = 1.5;
PV.coutTrajet = cases => Math.round(cases * 2 * PV.CARBURANT_CASE * PV.EQ.multPalier(PV.palier()));
PV.ATTENTE_DEFUNT = 0.5;                                            // jours avant que ca gene
PV.CONCESSION = 30;                                                 // jours : une tombe se libere en moyenne au bout de ce temps
PV.estFuneraire = b => !!PV.DEF[b.id].funeraire;
PV.corbillardsMax = b => (PV.DEF[b.id].funeraire.corbillards || 0) + 2 * (Math.max(1, b.niv) - 1) + (PV.renfortCorbillards() ? 3 : 0);
// renfort (pub) : 3 corbillards de plus par depot pendant 10 minutes
PV.renfortCorbillards = () => !!(S() && S().renfortCorbillards > Date.now());
PV.activerRenfort = () => { S().renfortCorbillards = Date.now() + 10 * 60e3; };
PV.placesCimetiere = b => Math.round((PV.DEF[b.id].funeraire.places || 0) * mult(b));
PV.salleCrematorium = b => Math.round((PV.DEF[b.id].funeraire.salle || 0) * mult(b));
PV.fourParJour = b => (PV.DEF[b.id].funeraire.four || 0) * mult(b);

// un deces : le defunt reste chez lui jusqu'au passage d'un corbillard
// (petite ville protegee : la region s'en occupe)
PV.nouveauDefunt = function (b) {
  if (!b || PV.villeProtegee()) return;
  if (!b.defunts) b.defuntDepuis = jour();
  b.defunts = (b.defunts || 0) + 1;
};
// depuis combien de jours le plus ancien defunt attend (0 si personne)
PV.attenteDefunt = b => (b.defunts > 0 ? Math.max(0, jour() - (b.defuntDepuis || jour())) : 0);
PV.defuntsEnAttente = () => S().bats.reduce((t, b) => t + (b.defunts || 0), 0);

// ---------------------------------------------------------------- missions
// (en memoire seulement : au rechargement, les corbillards repartent de zero)
let missions = [];
const enRoute = new Map();           // logement -> defunts deja promis a un corbillard
const arrivant = new Map();          // depot -> defunts en chemin vers lui
const dehors = new Map();            // depot -> corbillards sortis
const ajoute = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
PV.corbillardsDehors = b => dehors.get(b) || 0;
PV.oublierFuneraire = () => { missions = []; enRoute.clear(); arrivant.clear(); dehors.clear(); };

// un depot peut-il encore recevoir n defunts ?
function place(b) {
  if (b.id === 'crematorium') return PV.salleCrematorium(b) - (b.salle || 0) - (arrivant.get(b) || 0);
  if (b.vider) return 0;
  return PV.placesCimetiere(b) - (b.tombes || 0) - (arrivant.get(b) || 0);
}
const enService = b => b.niv >= 1 && !b.chantier && !(PV.horsService && PV.horsService(b)) && PV.desservi(b);
const centre = b => { const n = PV.taille(b); return [b.x + n / 2, b.y + n / 2]; };
const distance = (a, b) => { const [ax, ay] = centre(a), [bx, by] = centre(b); return Math.abs(ax - bx) + Math.abs(ay - by); };

function terminer(m) {
  missions.splice(missions.indexOf(m), 1);
  ajoute(dehors, m.depot, -1);
  if (m.attendu) ajoute(arrivant, m.vers || m.depot, -m.attendu);
  if (m.promis) ajoute(enRoute, m.cible, -m.promis);
}
// le corbillard a fini son trajet aller ou retour
function auBout(m) {
  const v = m.v;
  if (m.etape === 'aller') {
    const b = m.cible;
    if (m.type === 'collecte') {
      // on charge les defunts encore la (le logement a pu etre demoli)
      const pris = S().bats.indexOf(b) >= 0 ? Math.min(m.promis, b.defunts || 0) : 0;
      if (pris) { b.defunts -= pris; if (!b.defunts) delete b.defuntDepuis; }
      ajoute(enRoute, b, -m.promis); m.promis = 0;
      ajoute(arrivant, m.vers || m.depot, pris - m.attendu); m.attendu = pris; m.charge = pris;
      // cimetiere plein : on emmene directement au crematorium, puis on rentre
      if (m.vers && pris) {
        const ch = PV.trajetDepuis(v.k, m.vers);
        if (ch && PV.repartir(v, ch, 2.5)) { m.etape = 'livrer'; return; }
      }
    } else {
      // transfert d'un cimetiere qu'on vide : on depose au crematorium
      if (S().bats.indexOf(m.vers) >= 0) m.vers.salle = (m.vers.salle || 0) + m.charge;
      ajoute(arrivant, m.vers, -m.attendu); m.attendu = 0; m.charge = 0;
    }
    m.etape = 'retour';
    const ret = m.retour || (S().bats.indexOf(m.depot) >= 0 && PV.trajetDepuis(v.k, m.depot)) || v.chemin.slice().reverse();
    if (!PV.repartir(v, ret, 2.5)) { rentrer(m); terminer(m); }
    return;
  }
  if (m.etape === 'livrer') {
    // au crematorium : on depose, puis retour au cimetiere
    if (S().bats.indexOf(m.vers) >= 0) m.vers.salle = (m.vers.salle || 0) + m.charge;
    ajoute(arrivant, m.vers, -m.attendu); m.attendu = 0; m.charge = 0;
    m.etape = 'retour';
    const ch = PV.trajetDepuis(v.k, m.depot);
    if (!ch || !PV.repartir(v, ch, 2.5)) terminer(m);
    return;
  }
  rentrer(m);
  terminer(m);
}
// arrivee au depot (ou corbillard perdu en route) : on depose ce qu'on porte
function rentrer(m) {
  const dest = m.vers && m.type === 'collecte' ? m.vers : m.depot;
  if (!m.charge || S().bats.indexOf(dest) < 0) return;
  if (dest.id === 'crematorium') dest.salle = (dest.salle || 0) + m.charge;
  else dest.tombes = (dest.tombes || 0) + m.charge;
  ajoute(arrivant, dest, -m.attendu); m.attendu = 0; m.charge = 0;
}
function envoyer(depot, cible, opts) {
  const ch = PV.trajet && PV.trajet(depot, cible);
  if (!ch || ch.length < 2) return false;
  const m = Object.assign({ depot, cible, etape: 'aller', charge: 0, attendu: 0, promis: 0 }, opts);
  m.v = PV.lancerVehicule(ch, { modele: 'corbillard', col: 0x24262b, service: true, auBout: () => auBout(m) });
  // le carburant du voyage, paye au depart
  const cout = PV.coutTrajet(ch.length);
  S().argent -= cout;
  const f = S().fraisCorbillards || (S().fraisCorbillards = { voyages: 0, total: 0 });
  f.voyages++; f.total += cout;
  missions.push(m);
  ajoute(dehors, depot, 1);
  if (m.promis) ajoute(enRoute, cible, m.promis);
  if (m.attendu) ajoute(arrivant, m.vers || depot, m.attendu);
  return true;
}

// ---------------------------------------------------------------- chaque seconde
let horloge = 0, avertiT = 0;
PV.majFuneraire = function (dt) {
  const s = S();
  // corbillards disparus (route demolie sous leurs roues...) : on libere la place
  const roulent = new Set(PV.vehicules ? PV.vehicules() : []);
  for (const m of missions.slice()) if (!roulent.has(m.v)) { if (m.type === 'transfert' && m.etape === 'aller') m.depot.tombes = (m.depot.tombes || 0) + m.charge; else rentrer(m); terminer(m); }
  // le crematorium incinere petit a petit
  const jours = dt * PV.MIN_PAR_SECONDE / 1440;
  const depots = s.bats.filter(b => PV.DEF[b.id].funeraire);
  for (const b of depots) {
    if (b.id === 'cimetiere' && b.tombes > 0 && !b.vider) {
      b.liberees = (b.liberees || 0) + b.tombes * jours / PV.CONCESSION;
      const n = Math.min(b.tombes, Math.floor(b.liberees));
      if (n > 0) { b.tombes -= n; b.liberees -= n; }
    }
    if (b.id === 'crematorium' && b.salle > 0 && enService(b) && PV.utilisation(b) > 0) {
      b.fourEnCours = (b.fourEnCours || 0) + PV.fourParJour(b) * jours;
      const n = Math.min(b.salle, Math.floor(b.fourEnCours));
      if (n > 0) { b.salle -= n; b.fourEnCours -= n; s.incineres = (s.incineres || 0) + n; }
    }
  }
  horloge += dt;
  if (horloge < 1) return;
  horloge = 0;
  const actifs = depots.filter(b => enService(b) && PV.corbillardsDehors(b) < PV.corbillardsMax(b));
  // cimetieres qu'on vide : leurs corbillards emmenent les tombes au crematorium
  for (const c of actifs) {
    if (c.id !== 'cimetiere' || !c.vider) continue;
    const libres = actifs.filter(x => x.id === 'crematorium' && place(x) > 0);
    if (!(c.tombes > 0)) { c.vider = false; if (PV.notifier) PV.notifier('cimetiereVide', c); continue; }
    if (!libres.length) continue;
    const cr = libres.sort((a, b) => distance(c, a) - distance(c, b))[0];
    const n = Math.min(PV.CHARGE_CORBILLARD, c.tombes, place(cr));
    c.tombes -= n;
    if (!envoyer(c, cr, { type: 'transfert', vers: cr, charge: n, attendu: n })) c.tombes += n;
  }
  // logements ou attendent des defunts : le plus ancien d'abord, le depot le plus proche
  const attente = s.bats.filter(b => (b.defunts || 0) - (enRoute.get(b) || 0) > 0).sort((a, b) => (a.defuntDepuis || 0) - (b.defuntDepuis || 0));
  let envois = 0;
  for (const b of attente) {
    if (envois >= 4) break;                  // quelques departs par seconde, pas une vague
    // un corbillard libre, au plus pres ; si son cimetiere est plein, il emmene au crematorium
    const libres = actifs.filter(d => PV.corbillardsDehors(d) < PV.corbillardsMax(d));
    if (!libres.length) continue;
    libres.sort((x, y) => distance(x, b) - distance(y, b));
    let d = null, vers = null;
    for (const x of libres) {
      if (place(x) > 0) { d = x; break; }
      const cr = actifs.filter(c => c.id === 'crematorium' && place(c) > 0).sort((p, q) => distance(b, p) - distance(b, q))[0];
      if (cr) { d = x; vers = cr; break; }
    }
    if (!d) continue;
    const n = Math.min(PV.CHARGE_CORBILLARD, b.defunts - (enRoute.get(b) || 0), place(vers || d));
    if (envoyer(d, b, { type: 'collecte', promis: n, attendu: n, vers })) envois++;
  }
  // personne pour venir les chercher : on previent (de temps en temps)
  avertiT -= 1;
  if (avertiT <= 0 && s.bats.some(b => PV.attenteDefunt(b) > PV.ATTENTE_DEFUNT)) {
    avertiT = 240;
    const raison = !depots.length ? 'aucun' : depots.every(b => b.id === 'cimetiere' && (b.vider || place(b) <= 0)) ? 'plein' : 'occupes';
    if (PV.notifier) PV.notifier('defunts', raison);
  }
};

// vider un cimetiere (vers les crematoriums), ou arreter
PV.basculerVidage = function (b) {
  if (b.id !== 'cimetiere') return { ok: false };
  if (!b.vider && !S().bats.some(x => x.id === 'crematorium' && x.niv >= 1)) return { ok: false, raison: 'Il faut un crématorium pour vider le cimetière' };
  if (!b.vider && !(b.tombes > 0)) return { ok: false, raison: 'Le cimetière est déjà vide' };
  b.vider = !b.vider;
  return { ok: true, vider: b.vider };
};

// bilan pour le panneau Gestion
PV.bilanFuneraire = function () {
  const s = S(), r = { attente: 0, logements: 0, enRetard: 0, places: 0, tombes: 0, salle: 0, corbillards: 0, dehors: 0 };
  for (const b of s.bats) {
    if (b.defunts > 0) { r.attente += b.defunts; r.logements++; if (PV.attenteDefunt(b) > PV.ATTENTE_DEFUNT) r.enRetard++; }
    if (b.id === 'cimetiere' && b.niv >= 1) { r.places += PV.placesCimetiere(b); r.tombes += b.tombes || 0; }
    if (b.id === 'crematorium' && b.niv >= 1) r.salle += b.salle || 0;
    if (PV.DEF[b.id].funeraire && b.niv >= 1) { r.corbillards += PV.corbillardsMax(b); r.dehors += PV.corbillardsDehors(b); }
  }
  r.incineres = s.incineres || 0;
  return r;
};

})(window.PV = window.PV || {});
