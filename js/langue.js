// ============================================================
//  Petite Ville - langues
//  Le jeu est ecrit en francais. Dans une autre langue, chaque texte affiche
//  (DOM, infobulles, textes dessines sur la carte) est traduit a la volee
//  grace au dictionnaire PV.TEXTES (js/textes.js, genere par
//  outils/assembler-traductions.py) : les nombres deviennent « # » pour la
//  recherche puis sont remis a leur place.
//  Langue choisie : reglage du joueur, sinon celle donnee par le site
//  (CrazyGames, ?lang= de Poki), sinon celle du navigateur, sinon anglais.
// ============================================================
'use strict';
(function (PV) {

PV.LANGUES = [['fr', 'Français'], ['en', 'English'], ['es', 'Español'], ['de', 'Deutsch'], ['pt', 'Português']];
const CODES = PV.LANGUES.map(l => l[0]);
const IDX = { en: 0, es: 1, de: 2, pt: 3 };
const valide = c => CODES.indexOf(c) >= 0;
const court = c => String(c || '').slice(0, 2).toLowerCase();

function detecter() {
  // 1. choix du joueur (Options)
  try { const l = localStorage.getItem('pv_langue'); if (valide(l)) return l; } catch (e) { }
  // 2. langue donnee par le site : parametre d'adresse, puis SDK CrazyGames
  try {
    const q = new URLSearchParams(location.search), l = court(q.get('lang') || q.get('langue'));
    if (valide(l)) return l;
  } catch (e) { }
  try {
    const info = window.CrazyGames && CrazyGames.SDK && CrazyGames.SDK.user && CrazyGames.SDK.user.systemInfo;
    if (info && valide(court(info.locale))) return court(info.locale);
  } catch (e) { }
  // 3. navigateur
  const liste = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]);
  for (const l of liste) if (valide(court(l))) return court(l);
  return 'en';
}
let langue = detecter();
PV.langue = () => langue;
// (le francais n'a besoin d'aucun dictionnaire ; sinon, seulement celui de la
// langue choisie : 4 fois plus leger que tout charger. Ecrit dans la page pour
// qu'il soit la avant les scripts suivants.)
if (langue !== 'fr' && !PV.TEXTES && document.currentScript && document.readyState === 'loading') {
  const v = (document.currentScript.src.split('?')[1] || '');
  document.write('<script src="js/textes-' + langue + '.js' + (v ? '?' + v : '') + '"><\/script>');
}
PV.choisirLangue = function (l) {
  if (!valide(l)) return;
  try { localStorage.setItem('pv_langue', l); } catch (e) { }
  if (PV.sauver) PV.sauver();
  location.reload();
};
// le SDK CrazyGames peut arriver apres nous : on suit sa langue si le joueur n'a rien choisi
PV.langueDuSite = function () {
  let choisie = null;
  try { choisie = localStorage.getItem('pv_langue'); } catch (e) { }
  if (valide(choisie)) return;
  const l = detecter();
  if (l !== langue) { langue = l; cache.clear(); motif = null; if (document.body) traduireNoeud(document.body); }
};

// ---------------------------------------------------------------- traduction d'un texte
// (un nombre garde son abreviation, dans toutes les langues : 1,5 k · 2 Md · 3 Mrd. · 4 bi · 5 MM...)
const NUM = /[−+\-]?\d+(?:[.,\u202f\u00a0 ]\d+)*(?:[\u202f\u00a0 ]?(?:Mrd\.|Mio\.|Bio\.|Brd\.|Tio\.|Trd\.|Qio\.|Qrd\.|quatri|quint|sext|Md|Bn|Bd|Tn|Td|Qn|Qd|Qa|Qi|Sx|Sp|Oc|MM|MB|MT|MC|tri|bi|mi|[kMGTPEB])(?![\p{L}\d]))?/gu;
const NUM_SRC = '[−+\\-]?\\d+(?:[.,\\u202f\\u00a0 ]\\d+)*(?:[\\u202f\\u00a0 ]?(?:Mrd\\.|Mio\\.|Bio\\.|Brd\\.|Tio\\.|Trd\\.|Qio\\.|Qrd\\.|quatri|quint|sext|Md|Bn|Bd|Tn|Td|Qn|Qd|Qa|Qi|Sx|Sp|Oc|MM|MB|MT|MC|tri|bi|mi|[kMGTPEB])(?![\\p{L}\\d]))?';
const cache = new Map(), produits = new Set();
let motif = null;
// texte entier connu (nombres remis a leur place), sinon null
function entier(c) {
  const nums = [];
  const net = c.replace(/\s+/g, ' ');
  let e = PV.TEXTES[net.replace(NUM, x => { nums.push(x); return '#'; })];
  if (!e) {
    // cles ecrites avec le signe a part (« · +# », « : −# ») : on laisse le signe dans le texte
    nums.length = 0;
    e = PV.TEXTES[net.replace(NUM, x => { const s = /^[−+\-]/.test(x) ? x[0] : ''; nums.push(x.slice(s.length)); return s + '#'; })];
  }
  if (!e) return null;
  let i = 0;
  const mil = { en: ',', de: '.', es: '.', pt: '.' }[langue];
  const n = x => (mil && /^[−+\-]?\d{1,3}(?:[   ]\d{3})+$/.test(x) ? x.replace(/[   ]/g, mil) : x);
  return (typeof e === 'string' ? e : e[IDX[langue]]).replace(/#/g, () => (i < nums.length ? n(nums[i++]) : ''));
}
// sinon : on traduit les morceaux connus a l'interieur (les plus longs d'abord)
// (les noms de batiments, meme courts comme « Ferme », se traduisent aussi dans une phrase)
const nomsBats = new Set(PV.DEFS ? PV.DEFS.map(d => d.nom) : []);
function remplacer(c) {
  if (!motif) {
    // (dans une phrase sans traduction complete, on ne remplace que des morceaux assez longs ou
    // avec un nombre : un mot court comme « bruit » ou « livre » ne se traduit que seul)
    const cles = Object.keys(PV.TEXTES).filter(k => k.replace(/#/g, '').trim().length >= 3 && (k.indexOf('#') >= 0 || k.length >= 8 || nomsBats.has(k))).sort((a, b) => b.length - a.length);
    const esc = k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/#/g, NUM_SRC);
    motif = new RegExp('(?<![\\p{L}\\d])(?:' + cles.map(esc).join('|') + ')(?![\\p{L}])', 'gu');
  }
  return c.replace(motif, m => { const t = entier(m); return t === null ? m : t; });
}
let motNom = null;
function traduireTexte(s) {
  if (langue === 'fr' || !PV.TEXTES || !s) return s;
  // le nom de la ville (choisi par le joueur) ne se traduit jamais : on traduit autour
  // (« Petite Ville », le nom par defaut, est aussi le nom du jeu : les phrases qui le contiennent ont leur traduction)
  const nom0 = PV.etat && PV.etat() && PV.etat().nom, nom = nom0 === 'Petite Ville' ? null : nom0;
  if (nom && s === nom) return s;
  if (nom && nom.length >= 2 && s.indexOf(nom) >= 0) {
    // (le nom comme mot entier seulement : « Ma » ne doit pas couper « Maison »)
    if (!motNom || motNom.nom !== nom) motNom = { nom, re: new RegExp('(?<![\\p{L}\\d])' + nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\d])', 'u') };
    if (motNom.re.test(s)) {
      const r = s.split(motNom.re).map(traduireTexte).join(nom);
      // (espagnol : le morceau apres le nom recoit son « ¡ » comme s'il commencait la phrase)
      return langue === 'es' ? r.split(nom + ' ¡').join(nom + ' ') : r;
    }
  }
  if (produits.has(s)) return s;
  let r = cache.get(s);
  if (r === undefined) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    const coeur = m[2];
    if (!/[A-Za-zÀ-ÿ]/.test(coeur)) r = s;
    else {
      let t = entier(coeur);
      // (« 📍 Trouver » : un pictogramme devant un mot connu)
      if (t === null) { const p = /^([^\p{L}\d«"]+)([\s\S]+)$/u.exec(coeur); if (p) { const t2 = entier(p[2]); if (t2 !== null) t = p[1] + t2; } }
      // textes sans traduction complete : notes pour les traducteurs (outils)
      if (t === null && PV.textesManquants.size < 3000) PV.textesManquants.add(coeur.replace(/\s+/g, ' ').replace(NUM, '#'));
      r = m[1] + (t !== null ? t : remplacer(coeur)) + m[3];
    }
    r = r.replace(/ ([:!?.])(?=\s|$)/g, '$1').replace(/« ?| ?»/g, '"');
    // (« <b>Nom</b> ! » : le morceau qui suit la balise commence par l'espace francaise)
    r = r.replace(/^\s+(?=[:!?.](\s|$))/, '');
    // (espagnol : « ¡ » devant chaque exclamation qui n'en a pas)
    if (langue === 'es' && r.indexOf('!') >= 0 && r.indexOf('¡') < 0)
      r = r.replace(/(^|[.:·!?]\s+|^(?:\p{Extended_Pictographic}|️|\s)+)([\p{L}\d][^.:·!?¡()]*?!)/gu, (m, a, b) => a + '¡' + b);
    if (cache.size > 5000) cache.clear();
    cache.set(s, r);
    produits.add(r);
  }
  return r;
}
PV.t = traduireTexte;
PV.textesManquants = new Set();

// ---------------------------------------------------------------- le DOM
const ATTRS = ['title', 'placeholder', 'aria-label'];
function traduireNoeud(n) {
  if (n.nodeType === 3) {
    const p = n.parentNode;
    if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE') return;
    const v = n.nodeValue, t = traduireTexte(v);
    if (t !== v) n.nodeValue = t;
  } else if (n.nodeType === 1) {
    if (n.nodeName === 'SCRIPT' || n.nodeName === 'STYLE' || n.nodeName === 'svg') return;
    for (const a of ATTRS) {
      const v = n.getAttribute(a);
      if (v) { const t = traduireTexte(v); if (t !== v) n.setAttribute(a, t); }
    }
    for (let c = n.firstChild; c; c = c.nextSibling) traduireNoeud(c);
  }
}
PV.traduireDOM = traduireNoeud;
function demarrer() {
  if (langue === 'fr') return;
  document.documentElement.lang = langue;
  traduireNoeud(document.body);
  new MutationObserver(recs => {
    if (langue === 'fr') return;
    for (const r of recs) {
      if (r.type === 'characterData' || r.type === 'attributes') traduireNoeud(r.target);
      else for (const n of r.addedNodes) traduireNoeud(n);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
if (document.body) demarrer(); else document.addEventListener('DOMContentLoaded', demarrer);

// ---------------------------------------------------------------- dates et nombres
PV.sepDecimal = () => (langue === 'en' ? '.' : ',');
PV.texteDate = function (cal) {
  let mois = PV.NOMS_MOIS[cal.mois];
  if (langue !== 'fr') {
    try { mois = new Date(2001, cal.mois, 1).toLocaleString(langue, { month: 'long' }); } catch (e) { }
  }
  if (langue === 'fr') return cal.jour + (cal.jour === 1 ? 'er' : '') + ' ' + mois + ' ' + cal.an;
  if (langue === 'en') return mois.charAt(0).toUpperCase() + mois.slice(1) + ' ' + cal.jour + ', ' + cal.an;
  if (langue === 'de') return cal.jour + '. ' + mois + ' ' + cal.an;
  return cal.jour + ' de ' + mois + ' de ' + cal.an;
};

})(window.PV = window.PV || {});
