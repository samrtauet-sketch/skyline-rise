// ============================================================
//  Petite Ville - publicites et portails (Poki, CrazyGames)
//  Le SDK du portail est charge par index.html (selon le site qui heberge le
//  jeu, ou ?portail=poki|crazygames pour essayer). Ici : son initialisation,
//  les signaux qu'il attend (chargement fini, debut/fin de partie, moments
//  forts), les pubs, et la mesure des etapes ou les joueurs decrochent.
//  Sans portail (en local) : pub simulee pour tester.
// ============================================================
'use strict';
(function (PV) {

const debutChargement = window.PV_T0 || performance.now();
// ---------------------------------------------------------------- portail
const poki = () => !!window.PokiSDK;
const crazy = () => !!(window.CrazyGames && CrazyGames.SDK);
// le portail est connu par l'adresse du site (meme si son SDK est bloque)
const PORTAIL = window.PV_PORTAIL || '';
// en local (fichier ou localhost) : pubs simulees pour tester ; ailleurs sans
// portail (autre site) : pas de pub du tout, les recompenses sont offertes
const LOCAL = location.protocol === 'file:' || /^(localhost|127\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|\[::1\])$/.test(location.hostname);
let pret = false;              // SDK initialise (avant : pas de pub)
let chargementFini = false;
let veutJouer = false;         // gameplayStart demande avant que le SDK soit pret
function quandPret() {
  pret = true;
  try { if (crazy()) CrazyGames.SDK.game.loadingStart(); } catch (e) { }
  if (chargementFini) signalerCharge();
  if (veutJouer) { veutJouer = false; jeuStart(); }
}
const sansPub = () => document.body && document.body.classList.add('pub-off');
(window.PV_SDK || Promise.resolve()).then(() => {
  if (PORTAIL && !poki() && !crazy()) sansPub();
  try { if (crazy() && CrazyGames.SDK.environment === 'disabled') sansPub(); } catch (e) { }
  try {
    if (poki()) PokiSDK.init().then(quandPret, quandPret);           // (bloqueur de pubs : le jeu tourne quand meme)
    else if (crazy()) Promise.resolve(CrazyGames.SDK.init ? CrazyGames.SDK.init() : 0).then(quandPret, quandPret);
  } catch (e) { }
});
function signalerCharge() {
  try {
    if (poki()) PokiSDK.gameLoadingFinished();
    else if (crazy()) CrazyGames.SDK.game.loadingStop();
  } catch (e) { }
}
PV.portail = () => PORTAIL || (LOCAL ? 'local' : 'web');

// ---------------------------------------------------------------- mesures
// Les etapes ou un joueur peut decrocher : la premiere fois que chacune est
// atteinte (temps depuis la toute premiere partie), plus un compteur. Gardees
// dans le navigateur (PV.mesures(), ou ?debug dans l'adresse pour les voir en
// console) et envoyees au portail quand il sait les recevoir.
const CLE_MESURES = 'pv_mesures';
let mesures = {};
try { mesures = JSON.parse(localStorage.getItem(CLE_MESURES)) || {}; } catch (e) { }
if (!mesures.installe) mesures.installe = Date.now();
const debug = /[?&]debug\b/.test(location.search);
PV.mesure = function (nom, valeur) {
  const m = mesures[nom] || (mesures[nom] = { premier: Date.now() - mesures.installe, n: 0 });
  m.n++;
  if (valeur !== undefined) m.v = valeur;
  try { localStorage.setItem(CLE_MESURES, JSON.stringify(mesures)); } catch (e) { }
  try { if (poki() && typeof PokiSDK.measure === 'function') PokiSDK.measure('petiteville', nom, String(valeur === undefined ? m.n : valeur)); } catch (e) { }
  if (debug) console.log('[mesure]', nom, valeur === undefined ? '' : valeur, '(fois : ' + m.n + ')');
};
PV.mesures = () => JSON.parse(JSON.stringify(mesures));
// retour d'un joueur : jour 1, 2, 7... apres sa premiere partie
(function () {
  const j = Math.floor((Date.now() - mesures.installe) / 864e5);
  if (j >= 1) PV.mesure('retour_j' + (j >= 30 ? '30+' : j >= 7 ? '7+' : j));
})();

// ---------------------------------------------------------------- pubs
function simulee(titre, duree, fini) {
  const fond = document.createElement('div');
  fond.className = 'pub-simulee';
  fond.innerHTML = '<div class="pub-boite"><div class="pub-etiquette">Publicité (simulation)</div>' +
    '<div class="pub-titre">' + titre + '</div><div class="pub-compte"></div></div>';
  document.body.appendChild(fond);
  const compte = fond.querySelector('.pub-compte');
  let reste = duree;
  compte.textContent = reste + ' s';
  const iv = setInterval(() => {
    reste--;
    compte.textContent = reste > 0 ? reste + ' s' : '';
    if (reste <= 0) { clearInterval(iv); fond.remove(); fini(true); }
  }, 1000);
}

// pendant une pub : bruitages et musique se taisent, puis reprennent
// et le jeu s'arrete (PV.enPub) : rien ne brule ni n'expire pendant la pub
let debutPub = 0;
const silence = () => { PV.enPub = true; debutPub = Date.now(); PV.son && PV.son.couper(true); PV.musique && PV.musique.arreter(); };
const reprise = () => {
  if (!PV.enPub) return;
  PV.enPub = false;
  // (meme onglet cache : la duree de la pub est decalee ici, le reste au retour)
  if (PV.decalerTemps) PV.decalerTemps(Date.now() - debutPub);
  PV.finPub = Date.now();
  PV.son && PV.son.couper(false);
  if (!document.hidden) PV.musique && PV.musique.demarrer();
};

let derniere = Date.now() - 120 * 1000;      // pas de pub dans la premiere minute
const debutSession = Date.now();
// aucune pub imposee pendant le tutoriel, puis 5 min pour un nouveau joueur,
// 3 min pour celui qui revient (il tient deja a sa ville)
const tropTot = () => (PV.tutoEnCours && PV.tutoEnCours()) || (!surPortail() && Date.now() - debutSession < (PV.nouveauJoueur ? 5 : 3) * 60e3);
// le joueur est en plein geste (doigt ou bouton appuye, trace en cours) : on
// ne coupe jamais une action par une pub
let appuye = false, derniereAction = 0, aJoue = false, attendGeste = false;
const premierGeste = () => { if (aJoue) return; aJoue = true; if (attendGeste) { attendGeste = false; jeuStart(); } };
document.addEventListener('keydown', premierGeste, true);
document.addEventListener('pointerdown', () => { appuye = true; derniereAction = Date.now(); premierGeste(); }, true);
document.addEventListener('pointerup', () => { appuye = false; derniereAction = Date.now(); }, true);
document.addEventListener('pointercancel', () => { appuye = false; }, true);
const occupe = () => appuye || Date.now() - derniereAction < 1200;
// partie en cours (signal demande par les portails)
let enJeu = false;
function jeuStop() {
  if (!enJeu) return;
  enJeu = false;
  try { if (crazy()) CrazyGames.SDK.game.gameplayStop(); else if (poki()) PokiSDK.gameplayStop(); } catch (e) { }
}
function jeuStart() {
  if (enJeu || document.hidden || PV.pause || PV.enPub) return;
  if (!aJoue) { attendGeste = true; return; }
  if (PORTAIL && !pret) { veutJouer = true; return; }
  enJeu = true;
  try { if (crazy()) CrazyGames.SDK.game.gameplayStart(); else if (poki()) PokiSDK.gameplayStart(); } catch (e) { }
}
document.addEventListener('visibilitychange', () => (document.hidden ? jeuStop() : jeuStart()));
// temps de jeu de la session : 5, 15, 30 et 60 minutes
let tempsJeu = 0;
const PALIERS_TEMPS = [5, 15, 30, 60];
setInterval(() => {
  if (!enJeu) return;
  tempsJeu += 15;
  for (const m of PALIERS_TEMPS) if (tempsJeu === m * 60) PV.mesure('session_' + m + 'min');
}, 15000);
// sur un portail, pas de SDK pret ou SDK bloque : pas de pub (et pas de
// recompense gratuite, ni de fausse pub)
const surPortail = () => !!PORTAIL || poki() || crazy();
const sdkOk = () => pret && (poki() || crazy());
let pubEnCours = false;

PV.Ads = {
  // pub recompensee : cb(true) seulement si la pub a ete vue jusqu'au bout
  recompense(cb) {
    if (pubEnCours) { cb(false); return; }
    pubEnCours = true;
    // SDK qui ne repond jamais : au bout de 2 min on rend la main (et le jeu repart)
    let fait = false;
    const secours = setTimeout(() => { if (!fait) { reprise(); if (!PV.pause) jeuStart(); cb(false); } }, 120e3);
    const cb0 = cb;
    // (un SDK peut repondre deux fois, fini puis erreur : la recompense n'est donnee qu'une fois)
    cb = ok => { if (fait) return; fait = true; clearTimeout(secours); pubEnCours = false; cb0(ok); };
    derniere = Date.now();
    PV.mesure('pub_recompense_demandee');
    const fin = ok => {
      reprise();
      if (ok) PV.mesure('pub_recompense_vue');
      else if (PORTAIL === 'crazygames' && PV.UI && PV.UI.toast) PV.UI.toast('Pas de publicité pour le moment, réessaie un peu plus tard', 'erreur');
      if (!PV.pause) jeuStart();
      cb(ok);
    };
    if (surPortail() && !sdkOk()) { cb(false); if (PORTAIL !== 'poki') PV.UI && PV.UI.toast && PV.UI.toast('Publicité indisponible pour le moment', 'erreur'); return; }
    if (!surPortail() && !LOCAL) { cb(true); return; }
    silence();
    jeuStop();
    try {
      if (crazy()) {
        CrazyGames.SDK.ad.requestAd('rewarded', {
          adFinished: () => fin(true), adError: () => fin(false)
        });
        return;
      }
      if (poki()) { PokiSDK.rewardedBreak().then(ok => fin(!!ok), () => fin(false)); return; }
    } catch (e) { fin(false); return; }
    simulee('Merci de soutenir Skyline Rise !', 3, fin);
  },
  // pub classique, placee seulement aux pauses naturelles (fin de niveau)
  pause(cb) {
    if (tropTot() || !sdkOk()) { cb && cb(); return; }
    let fait = false;
    const fin = () => { if (fait) return; fait = true; reprise(); jeuStart(); cb && cb(); };
    setTimeout(fin, 90e3);                         // (SDK muet : le jeu repart quand meme)
    silence();
    jeuStop();
    PV.mesure('pub_interstitielle');
    try {
      if (crazy()) {
        CrazyGames.SDK.ad.requestAd('midgame', { adFinished: fin, adError: fin });
        return;
      }
      if (poki()) { PokiSDK.commercialBreak().then(fin, fin); return; }
    } catch (e) { }
    fin();                                    // en local : pas de pub imposee
  },
  // pub de fin de niveau : au plus une toutes les 3 minutes (regle des portails,
  // et pour ne pas lasser), jamais juste apres une pub recompensee, jamais au
  // milieu d'un geste (on attend que le joueur lache la souris, 20 s au plus)
  finNiveau(cb, essai) {
    const now = Date.now();
    if (tropTot() || (!surPortail() && now - derniere < PV.Ads.ECART * 1000)) { cb && cb(false); return; }
    if (occupe() && (essai || 0) < 10) { setTimeout(() => PV.Ads.finNiveau(cb, (essai || 0) + 1), 2000); return; }
    if (occupe()) { cb && cb(false); return; }
    derniere = now;
    if (!surPortail()) {
      if (!LOCAL || PV.Ads.locale === false) { cb && cb(false); return; }
      silence();
      simulee('Fin du niveau', 3, () => { reprise(); cb && cb(true); });
      return;
    }
    PV.Ads.pause(() => cb && cb(true));
  },
  ECART: 180,
  // a appeler quand le joueur joue vraiment (pas sur l'ecran titre)
  jeuDemarre() { jeuStart(); },
  // le jeu est pret a jouer : le portail retire son ecran de chargement
  charge() {
    if (chargementFini) return;
    chargementFini = true;
    const ms = Math.round(performance.now() - debutChargement);
    PV.mesure('chargement', ms);
    const ec = document.getElementById('ecran-chargement');
    if (ec) { ec.classList.add('fini'); setTimeout(() => ec.remove(), 400); }
    if (pret) signalerCharge();
  },
  // un moment fort (nouveau palier, record...) : CrazyGames le demande
  momentFort() {
    try { if (crazy() && CrazyGames.SDK.game.happytime) CrazyGames.SDK.game.happytime(); } catch (e) { }
  }
};

})(window.PV = window.PV || {});
