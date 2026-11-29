// ============================================================
//  Petite Ville - interface : barre du haut, menu de construction,
//  fiche du batiment, fenetres, notifications, sons
// ============================================================
'use strict';
(function (PV) {
const $ = s => document.querySelector(s);
// n'ecrit dans la page que ce qui change : chaque ecriture relance la mise en
// page, la conversion des icones et la traduction (l'interface se met a jour
// 4 fois par seconde)
const ecrire = (e, v) => { if (e && e.__ecrit !== v) { e.__ecrit = v; e.textContent = v; } };
const titre = (e, v) => { if (e && e.__titre !== v) { e.__titre = v; e.title = v; } };
const classe = (e, c, oui) => { if (e && e.classList.contains(c) !== !!oui) e.classList.toggle(c, !!oui); };

// ---------------------------------------------------------------- structure
// Interface epuree : une barre d'infos en haut, une barre d'outils en bas.
// Construite ici pour que index.html et test.html partagent le meme HTML.
document.body.insertAdjacentHTML('beforeend', `
<div id="haut"><div class="hud">
  <div class="hud-item argent"><span class="ico">💰</span><div><b id="argent">0</b><small id="revenu"></small></div></div>
  <i class="sep"></i>
  <div class="hud-item" id="pop-bloc"><span class="ico">👥</span><div><b id="pop">0</b><small>💼 <span id="emplois">0</span> · <span id="croissance">+0 / h</span></small></div></div>
  <div class="hud-item" id="horloge-bloc" title="Date et heure en ville (le temps n'avance que quand tu joues)"><div><b id="heure">8:00</b><small id="date"></small></div></div>
  <div class="hud-item" id="bonheur-bloc" title="Bonheur des habitants : clique pour voir pourquoi"><span class="ico" id="bonheur-ico">🙂</span><div><b id="bonheur">60</b><div class="jauge-b"><i id="bonheur-j"></i></div></div></div>
  <div class="hud-item" id="vent-bloc" title="Vent : il pousse la fumée des usines et des centrales (clique pour la voir)"><span class="fleche-vent" id="vent-fleche">→</span><div><b>Vent</b><small id="vent-txt">modéré</small></div></div>
  <div class="hud-item" id="services-bloc" title="Services de la ville : clique pour la gestion"><div class="services-ico" id="services-ico"></div></div>
  <div class="hud-item" id="bois-bloc" title="Bois en réserve : clique pour le vendre" style="display:none;cursor:pointer"><span class="ico">🪵</span><div><b id="bois">0</b><small>bûches</small></div></div>
  <i class="sep"></i>
  <div class="hud-item niveau" id="niveau-bloc" title="Paliers : clique pour voir ce qu\'ils débloquent"><div class="rond" id="niveau">1</div>
    <div class="niv-txt"><b id="palier"></b><div class="barre"><div id="xp"></div></div><small id="prochain"></small></div></div>
</div></div>
<div id="actions">
  <button class="act principal" id="btn-construire" title="Construire">🏗️<span>Construire</span></button>
  <button class="act" id="btn-demolir" title="Démolir">🔨<span>Démolir</span></button>
  <button class="act" id="btn-gestion" title="Budget, taxes, services, ressources, population">📊<span>Gestion</span></button>
  <i class="sep"></i>
  <button class="act" id="btn-objectifs" title="Objectifs">🎯<span>Objectifs</span><small></small><i class="pastille"></i></button>
  <i class="sep"></i>
  <button class="act" id="btn-boost" title="Revenus ×2 pendant 5 min (pub)">🚀<span>×2 📺</span><small>5 min</small></button>
  <button class="act" id="btn-coffre" title="Coffre bonus">🎁<span>Coffre</span><small></small></button>
  <button class="act" id="btn-photo" title="Mode photo : une carte postale de ta ville">📷<span>Photo</span></button>
  <i class="sep"></i>
  <button class="act" id="btn-options" title="Options">⚙️<span>Options</span></button>
</div>
<div id="zoom"><button id="zoom-plus" title="Zoomer (+)">＋</button><div id="zoom-niv"></div><button id="zoom-moins" title="Dézoomer (−)">－</button></div>
<div id="objectifs"></div>
<div id="zone-actions"></div>
<div id="suivi"><span class="ic-suivi"></span><span id="suivi-texte"></span><button class="btn mini" id="suivi-deplacer">🔀 Déplacer</button><button class="btn mini" id="suivi-stop">Arrêter</button></div>
<div id="annonces"></div>
<div id="fete"><span id="fete-texte"></span><button class="btn mini" id="fete-voir">📍 Trouver</button></div>
<div id="titre">
  <div class="titre-boite">
    <div class="titre-logo">🏙️</div>
    <h1>Skyline Rise</h1>
    <p>Bâtis ta ville, du hameau à la mégalopole.</p>
    <button class="btn vert grand" id="btn-jouer">▶ Jouer</button>
  </div>
</div>
<div id="bandeau"><span></span><div id="bandeau-outils"></div><button class="btn" id="bandeau-annuler">Tout annuler</button><button class="btn" id="bandeau-fini">Terminé</button></div>
<div id="menu"><div class="menu-tete"><div id="onglets"></div><button class="fermer" id="menu-fermer">✕</button></div><div id="cartes"></div></div>
<div id="info"></div>
<div id="toasts"></div>`);

// ---------------------------------------------------------------- formats
const SUFFIXES = ['', 'k', 'M', 'Md', 'Bn', 'Bd', 'Tn', 'Td', 'Qn', 'Qd'];
// abreviations de chaque langue (milliard, billion... ne s'abregent pas pareil)
const SUFFIXES_LANGUE = {
  en: ['', 'k', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'],
  es: ['', 'k', 'M', 'MM', 'B', 'MB', 'T', 'MT', 'C', 'MC'],
  de: ['', 'k', 'Mio.', 'Mrd.', 'Bio.', 'Brd.', 'Tio.', 'Trd.', 'Qio.', 'Qrd.'],
  pt: ['', 'k', 'mi', 'bi', 'tri', 'quatri', 'quint', 'sext', 'sept', 'oct']
};
PV.fmt = function (n) {
  if (n < 0) return '−' + PV.fmt(-n);
  if (n < 10 && n % 1 >= 0.05) return n.toFixed(1).replace('.', PV.sepDecimal());
  n = Math.floor(n);
  if (n < 1000) return String(n);
  let i = 0, v = n;
  while (v >= 1000 && i < SUFFIXES.length - 1) { v /= 1000; i++; }
  if (v >= 1000) return n.toExponential(2).replace('+', '');
  const suf = (PV.langue && SUFFIXES_LANGUE[PV.langue()]) || SUFFIXES;
  return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)).toString().replace('.', PV.sepDecimal()) + ' ' + suf[i];
};
// temps d'attente : en vraies minutes et secondes (les chantiers, le coffre, les pubs...)
PV.duree = PV.dureeReelle = function (s) {
  s = Math.max(0, Math.ceil(s));
  if (s < 60) return s + ' s';
  if (s < 3600) return Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + (s % 60) + ' s' : '');
  return Math.floor(s / 3600) + ' h ' + Math.floor((s % 3600) / 60) + ' min';
};
const pct = v => (v > 0 ? '+' : '') + Math.round(v) + ' %';

// ---------------------------------------------------------------- sons
PV.son = (function () {
  let ctx = null, coupe = false;
  let muet = false;
  try { muet = localStorage.getItem('pv_muet') === '1'; } catch (e) { }
  const notes = {
    piece: [[880, 0.05], [1320, 0.08]], pose: [[220, 0.06], [330, 0.06]],
    non: [[180, 0.12]], niveau: [[523, 0.1], [659, 0.1], [784, 0.16]],
    palier: [[523, 0.12], [659, 0.12], [784, 0.12], [1046, 0.3]], clic: [[600, 0.03]],
    tambour: [[110, 0.05], [130, 0.05], [110, 0.05], [130, 0.05], [110, 0.05], [130, 0.05], [165, 0.08]],
    carte: [[740, 0.04]], rare: [[660, 0.06], [990, 0.12]], epique: [[523, 0.07], [784, 0.07], [1046, 0.18]],
    legendaire: [[523, 0.08], [659, 0.08], [784, 0.08], [1046, 0.08], [1318, 0.35]]
  };
  return {
    jouer(nom) {
      if (muet || coupe) return;
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        let t = ctx.currentTime;
        for (const [f, d] of notes[nom] || []) {
          const o = ctx.createOscillator(), v = ctx.createGain();
          o.type = 'triangle'; o.frequency.value = f;
          v.gain.setValueAtTime(0.12, t); v.gain.exponentialRampToValueAtTime(0.001, t + d + 0.08);
          o.connect(v); v.connect(ctx.destination);
          o.start(t); o.stop(t + d + 0.1);
          t += d;
        }
      } catch (e) { }
    },
    couper(v) { coupe = v; },
    basculer() { muet = !muet; try { localStorage.setItem('pv_muet', muet ? '1' : '0'); } catch (e) { } return muet; },
    estMuet: () => muet
  };
})();

// ---------------------------------------------------------------- coffre : pack de cartes
// Le coffre tremble, s'ouvre dans un eclair, puis les cartes arrivent face
// cachee ; on les retourne une a une (les plus rares a la fin). Tout est
// encaisse des le tirage : fermer en cours de route ne fait rien perdre.
const TEXTE_CARTE = {
  argent: c => ['💰', '+' + PV.fmt(c.n), 'pièces'],
  ticket: c => ['🎟️', '×' + c.n, c.n > 1 ? 'améliorations gratuites' : 'amélioration gratuite'],
  boost: c => ['🚀', '×2', 'revenus pendant ' + PV.duree(c.min * 60)],
  xp: c => ['⭐', '+' + PV.fmt(c.n), 'expérience'],
  bois: c => ['🪵', '+' + c.n, 'bûches']
};
function ouvrirPack(dejaTirees, titre) {
  if (document.querySelector('.pack-fond')) return;                 // (deja ouvert)
  const fond = document.createElement('div');
  fond.className = 'pack-fond';
  fond.innerHTML = '<div class="pack-scene"><div class="pack-rayons"></div><div class="pack-coffre">🎁</div></div>' +
    '<h2 class="pack-titre">' + (titre || 'Coffre bonus') + '</h2><div class="pack-cartes"></div>' +
    '<div class="pack-boutons"><button class="btn grand" id="pk-ouvrir">Ouvrir<small>3 cartes</small></button>' +
    '<button class="btn grand pub" id="pk-pub">📺 Pack géant<small>5 cartes · 1 épique garantie</small></button></div>';
  document.body.appendChild(fond);
  const q = s => fond.querySelector(s);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  let lance = false;
  const lancer = pub => {
    if (lance) return;
    lance = true;
    q('.pack-boutons').innerHTML = '';
    q('.pack-boutons').style.pointerEvents = '';      // (bloque pendant la pub du pack geant : les nouveaux boutons doivent marcher)
    let cartes = dejaTirees || PV.tirerPack(pub);
    if (!cartes.length && pub) cartes = PV.tirerCartes(5, 2);      // (pub regardee : jamais pour rien, meme si le coffre a ete pris entre-temps)
    if (!cartes.length) { fond.remove(); return; }
    if (!cartes.dejaEncaissees) cartes.forEach(PV.encaisserCarte);
    maj(true);
    q('.pack-coffre').classList.add('secoue');
    PV.son.jouer('tambour');
    setTimeout(() => {
      fond.classList.add('ouvert');
      q('.pack-coffre').textContent = '✨';
      q('.pack-titre').textContent = PV.t('Touche les cartes : elles peuvent monter en rareté avant de se retourner !');
      PV.son.jouer('palier');
      distribuer(cartes);
    }, 1000);
  };
  const distribuer = cartes => {
    const zone = q('.pack-cartes');
    let restent = cartes.length;
    cartes.forEach((c, i) => {
      const [ico, val, txt] = TEXTE_CARTE[c.type](c), rar = PV.RARETES.find(r => r.id === c.rarete);
      const etapes = c.etapes || [c.rarete];
      let etape = 0;
      const e = document.createElement('div');
      e.__etapes = etapes.length;
      e.className = 'pk-carte ' + etapes[0];
      e.style.animationDelay = (i * 0.12) + 's';
      e.innerHTML = '<div class="pk-dos"><span>🎁</span><i class="pk-niv">' + PV.t(PV.RARETES.find(r => r.id === etapes[0]).nom) + '</i></div><div class="pk-face"><span class="pk-rar">' + PV.t(rar.nom) + '</span>' +
        '<span class="pk-ico">' + ico + '</span><b>' + val + '</b><small>' + PV.t(txt) + '</small></div>';
      e.onclick = () => {
        if (e.classList.contains('vue')) return;
        if (e.classList.contains('monte')) { e.__attente = true; return; }      // (toucher trop rapide : rejoue apres l'animation)
        // encore une montee ? la carte grimpe d'un cran au lieu de se retourner
        if (etape < etapes.length - 1) {
          e.classList.remove(etapes[etape]); etape++;
          const nv = PV.RARETES.find(r => r.id === etapes[etape]);
          e.classList.add(etapes[etape], 'monte');
          e.querySelector('.pk-niv').textContent = PV.t(nv.nom);
          const bulle = document.createElement('em'); bulle.className = 'pk-up'; bulle.textContent = '▲ ' + PV.t(nv.nom) + ' !';
          e.appendChild(bulle);
          PV.son.jouer(etapes[etape] === 'rare' ? 'carte' : etapes[etape]);
          if (etapes[etape] !== 'rare') fond.classList.add('flash-' + etapes[etape]);
          setTimeout(() => { e.classList.remove('monte'); bulle.remove(); fond.classList.remove('flash-epique', 'flash-legendaire'); if (e.__attente) { e.__attente = false; e.click(); } }, 650);
          return;
        }
        e.classList.add('vue'); restent--;
        PV.son.jouer(c.rarete === 'commune' ? 'carte' : c.rarete);
        if (c.rarete === 'legendaire' || c.rarete === 'epique') fond.classList.add('flash-' + c.rarete);
        setTimeout(() => fond.classList.remove('flash-epique', 'flash-legendaire'), 700);
        if (!restent) fin();
      };
      zone.appendChild(e);
    });
    q('.pack-boutons').innerHTML = '<button class="btn" id="pk-tout">Tout retourner</button>';
    try { q('.pack-boutons').scrollIntoView({ block: 'nearest' }); } catch (e) { }      // (beaucoup de cartes : le bouton reste en vue)
    q('#pk-tout').onclick = () => {
      // chaque carte : ses montees, puis elle se retourne
      let t = 0;
      for (const e of [...zone.children].filter(x => !x.classList.contains('vue'))) {
        const n = e.__etapes || 1;
        for (let k = 0; k < n; k++) setTimeout(() => e.click(), t + k * 700);
        t += (n - 1) * 700 + 260;
      }
    };
  };
  const fin = () => {
    q('.pack-boutons').innerHTML = '<button class="btn grand vert" id="pk-fin">Super !</button>';
    try { q('.pack-boutons').scrollIntoView({ block: 'nearest' }); } catch (e) { }
    q('#pk-fin').onclick = () => { fond.remove(); maj(true); };
  };
  q('#pk-ouvrir').onclick = () => lancer(false);
  q('#pk-pub').onclick = () => { q('.pack-boutons').style.pointerEvents = 'none'; q('#pk-pub').disabled = q('#pk-ouvrir').disabled = true; PV.Ads.recompense(ok => lancer(ok)); };
  if (dejaTirees) { q('#pk-pub').remove(); q('#pk-ouvrir').innerHTML = PV.t('Ouvrir') + '<small>' + dejaTirees.length + ' cartes</small>'; }
  if (dejaTirees && dejaTirees.dejaEncaissees) lancer(false);       // (deja choisi d'ouvrir : pas un second bouton)
}

// ---------------------------------------------------------------- notifications
function toast(msg, type) {
  const zone = $('#toasts');
  for (const x of zone.children) if (x.__msg === msg) return;          // deja affichee
  while (zone.children.length >= 3) zone.firstElementChild.remove();      // pas une pile qui cache la carte
  const t = document.createElement('div');
  t.__msg = msg;
  t.className = 'toast ' + (type || '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('part'), 2200);
  setTimeout(() => t.remove(), 2700);
}

// Toute fenetre qui vient de s'ouvrir ignore les appuis pendant 0,4 s : le second appui
// d'un double appui (ou un doigt encore pose) ne la ferme pas et n'y choisit rien.
// (la gestion refaite a l'identique quand on change d'onglet n'est pas « nouvelle » : on y
// passe vite d'un onglet a l'autre. Les fenetres ou l'on depense — banque, navettes... —
// restent protegees : un double appui n'y prend pas deux prets)
let fermee = { cle: '', t: 0 }, derniereOuverture = 0, dernierAppui = 0;
// (heures des evenements eux-memes : juste meme si une image a pris du retard)
document.addEventListener('pointerdown', e => { if (e.isTrusted) dernierAppui = e.timeStamp; }, true);
const cleFenetre = n => n.id === 'gestion-fond' ? n.id : '';
new MutationObserver(ms => {
  for (const m of ms) {
    for (const n of m.removedNodes) if (n.classList && n.classList.contains('modal-fond')) fermee = { cle: cleFenetre(n), t: Date.now() };
    for (const n of m.addedNodes) if (n.classList && (n.classList.contains('modal-fond') || n.classList.contains('pack-fond'))
      && !(Date.now() - fermee.t < 300 && fermee.cle && cleFenetre(n) === fermee.cle)) { const t = performance.now(); n.__ne = t; derniereOuverture = t - dernierAppui < 400 ? t : 0; }     // (dehors : seulement si c'est le joueur qui vient de l'ouvrir)
  }
}).observe(document.body, { childList: true });
document.addEventListener('click', e => {
  if (!e.isTrusted || !(e.detail > 0)) return;      // (Entree ou Espace au clavier passent, detail = 0)
  const f = e.target && e.target.closest && e.target.closest('.modal-fond, .pack-fond');
  // dans la fenetre neuve, ou ailleurs (le bouton qui l'a ouverte, s'il reste au-dessus du fond sombre)
  const ne = f ? f.__ne : derniereOuverture;
  if (ne && e.timeStamp - ne < 400) { e.stopPropagation(); e.preventDefault(); }
}, true);
function modal(html, boutons) {
  const fond = document.createElement('div');
  fond.className = 'modal-fond';
  const boite = document.createElement('div');
  boite.className = 'modal';
  boite.setAttribute('role', 'dialog'); boite.setAttribute('aria-modal', 'true');
  boite.innerHTML = html;
  const bar = document.createElement('div');
  bar.className = 'modal-boutons';
  for (const b of boutons) {
    const e = document.createElement('button');
    e.className = 'btn ' + (b.cls || '');
    e.innerHTML = b.txt;
    e.onclick = () => { fond.remove(); b.action && b.action(); };
    bar.appendChild(e);
  }
  boite.appendChild(bar);
  fond.appendChild(boite);
  // clic a cote de la fenetre : on la ferme (comme « Annuler » / « Fermer »),
  // ou on prend la recompense de base ; jamais un choix qui engage
  const sortie = boutons.find(b => /^(Annuler|Fermer|Plus tard)/.test(b.txt)) || boutons.find(b => /^(Merci|Super|Récupérer|Prendre|Compris|OK|Ouvrir$)/.test(b.txt));
  const ouverte = Date.now();          // (un second appui rapide, sur le bouton qui l'a ouverte, ne la ferme pas aussitot)
  if (sortie) fond.onclick = e => { if (e.target === fond && Date.now() - ouverte > 400) { fond.remove(); sortie.action && sortie.action(); } };
  document.body.appendChild(fond);
  // clavier : le bouton principal recoit le focus (Entree le valide, Tab reste dans la fenetre)
  const btns = bar.querySelectorAll('button'), principal = bar.querySelector('.vert') || btns[btns.length - 1];
  try { const champ = boite.querySelector('input[type=text], input:not([type])'); if (!champ && principal) principal.focus({ preventScroll: true }); } catch (e) { }
  // (ecoute sur le document : marche aussi quand le focus est reste sur la page derriere)
  const clavier = e => {
    if (!fond.isConnected) { document.removeEventListener('keydown', clavier, true); return; }
    const fonds = document.querySelectorAll('.modal-fond');
    if (fonds[fonds.length - 1] !== fond) return;                       // (seule la fenetre du dessus)
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return; }     // (touche gardee enfoncee : pas de validation sans lire)
    if (e.key !== 'Tab') return;
    const liste = [...boite.querySelectorAll('button:not(:disabled), input:not(:disabled), select, textarea, a[href]')];
    if (!liste.length) return;
    const premier = liste[0], dernier = liste[liste.length - 1], ici = document.activeElement;
    if (!boite.contains(ici)) { e.preventDefault(); (e.shiftKey ? dernier : premier).focus(); }
    else if (e.shiftKey && ici === premier) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && ici === dernier) { e.preventDefault(); premier.focus(); }
  };
  document.addEventListener('keydown', clavier, true);
}

// Une fenetre refaite juste apres avoir ete fermee (meme titre, meme onglet :
// apres un achat, un reglage, un « + »...) reste la ou on etait descendu.
const defil = { cle: '', haut: 0, ferme: 0 };
const cleModal = m => { const h = m.querySelector('h2'), o = m.querySelector('.onglets-g .actif'); return (h ? h.textContent : '') + '|' + (o ? o.textContent : ''); };
document.addEventListener('scroll', e => {
  const m = e.target;
  if (m && m.classList && m.classList.contains('modal')) { defil.cle = cleModal(m); defil.haut = m.scrollTop; }
}, true);
new MutationObserver(muts => {
  for (const mu of muts) {
    for (const n of mu.removedNodes) if (n.classList && n.classList.contains('modal-fond')) defil.ferme = Date.now();
    for (const n of mu.addedNodes) {
      if (!n.classList || !n.classList.contains('modal-fond') || Date.now() - defil.ferme > 1500 || !defil.haut) continue;
      const m = n.querySelector('.modal');
      if (!m) continue;
      // (l'observateur passe apres le code qui a rempli la fenetre : elle est complete)
      if (cleModal(m) === defil.cle) m.scrollTop = defil.haut;
    }
  }
}).observe(document.body, { childList: true });

// ---------------------------------------------------------------- menu construction
let ongletActif = 'ville';
const apercus = {};
function construireMenu() {
  const tabs = $('#onglets');
  tabs.innerHTML = '';
  for (const c of PV.ONGLETS) {
    const b = document.createElement('button');
    b.className = 'onglet' + (c.id === ongletActif ? ' actif' : '');
    b.dataset.onglet = c.id;
    b.innerHTML = '<span>' + c.icone + '</span><small>' + c.nom + '</small>';
    b.onclick = () => { ongletActif = c.id; PV.son.jouer('clic'); construireMenu(); };
    tabs.appendChild(b);
  }
  const grille = $('#cartes');
  // meme onglet redessine : on garde la position dans la rangee de cartes
  const garder = grille.dataset.onglet === ongletActif ? grille.scrollLeft : 0;
  grille.dataset.onglet = ongletActif;
  grille.innerHTML = '';
  const onglet = PV.ONGLETS.find(o => o.id === ongletActif) || PV.ONGLETS[1];
  // toutes les cartes de l'onglet, puis rangees par groupes (ce qui va ensemble)
  const cartes = new Map();
  // routes dans « Routes & transports », lignes et canalisations dans « Energie & eau »
  if (onglet.id === 'reseaux' || onglet.id === 'utilites') cartesReseaux(cartes, onglet.id === 'utilites');
  for (const d of PV.DEFS) {
    if (onglet.cats.indexOf(d.cat) < 0 || d.id === 'mairie') continue;
    const carte = document.createElement('button');
    carte.className = 'carte-bat';
    carte.dataset.id = d.id;
    if (!apercus[d.id]) apercus[d.id] = PV.apercu(d.id, 1, 88);
    const img = document.createElement('img');
    img.src = apercus[d.id].toDataURL();
    carte.appendChild(img);
    const effets = [];
    if (d.inc) effets.push('💰 ' + PV.fmt(d.inc * PV.EQ.multPalier(PV.palier())) + '/s');
    if (d.tourisme) effets.push('🗼 touristes : commerces +' + d.tourisme + ' %');
    if (d.pop) effets.push('👥 ' + d.pop);
    if (d.jobs) effets.push('💼 ' + d.jobs);
    if (d.aura) effets.push((d.aura.pct > 0 ? '✨ ' : '⚠️ ') + pct(d.aura.pct));
    if (d.transport) effets.push('🚌 trajets −' + Math.round((1 - d.transport.f) * 100) + ' % · ' + d.transport.r + ' cases');
    if (d.id === 'depot_bus') effets.push('🚌 fait rouler les bus');
    if (d.id === 'bucheron') effets.push('🪓 coupe les arbres · 🪵 bois à vendre');
    if (d.plage) effets.push('🏖️ sur le sable');
    if (d.service) for (const k in d.service) { const sv = PV.SERVICES.find(x => x.id === k); effets.push(sv.ico + ' +' + d.service[k]); }
    if (d.gisement) effets.push('⛏️ sur un gisement');
    if (d.sansRoute) effets.push('sans route');
    if (d.cote) effets.push('🌊 au bord de la mer');
    carte.insertAdjacentHTML('beforeend',
      '<div class="nom">' + d.nom + (d.size > 1 ? ' <span class="taille">' + d.size + '×' + d.size + '</span>' : '') + '</div>' +
      '<div class="effets">' + effets.join(' · ') + '</div>' +
      '<div class="prix"></div><div class="collection"></div><div class="verrou"></div>');
    carte.onclick = () => {
      if (!PV.debloque(d.id)) { toast(d.exclusif ? (PV.langue() === 'fr' ? 'Exclusif de l\'événement ' + PV.EVENEMENTS.find(e => e.id === d.exclusif).nom + ' : débloque-le avec ses jetons (🎯)'
        : PV.t(PV.EVENEMENTS.find(e => e.id === d.exclusif).nom) + ': ' + PV.t('débloque-le avec ses jetons (🎯)')) : 'Débloqué au niveau ' + d.debloc, 'erreur'); return; }
      if (d.unique && PV.compter(d.id) > 0) { toast(PV.langue() === 'fr' ? 'Une seule ' + d.nom.toLowerCase() + ' par ville : améliore-la plutôt' : PV.t(d.nom) + ': ' + PV.t('un seul par ville, améliore-le plutôt'), 'erreur'); return; }
      if (PV.etat().argent < PV.prix(d.id)) { toast('Pas assez d\'argent', 'erreur'); PV.son.jouer('non'); return; }
      entrerMode('construire', d.id);
    };
    cartes.set(d.id, carte);
  }
  const groupes = (PV.GROUPES_CARTES[onglet.id] || []).concat([{ ids: [...cartes.keys()] }]);
  for (const gr of groupes) {
    const ids = gr.ids.filter(id => cartes.has(id));
    if (!ids.length) continue;
    if (gr.nom) grille.insertAdjacentHTML('beforeend', '<div class="sep-cat"><span>' + gr.ico + '</span><small>' + gr.nom + '</small></div>');
    for (const id of ids) { grille.appendChild(cartes.get(id)); cartes.delete(id); }
  }
  grille.scrollLeft = garder;
  majMenu();
}
// cartes des reseaux : on choisit quoi tracer, puis on trace en deux clics
const RESEAUX = () => [].concat(
  [{ outil: 'quadrillage', nom: 'Quadrillage', ico: '▦', coul: '#6a6e74', prix: PV.prixStyle(PV.etat().styleDefaut || 'goudron'),
    info: 'entoure une zone : routes tout autour et un îlot de 4×4 toutes les 5 cases' },
   { outil: 'rondpoint', nom: 'Rond-point', ico: '⭕', coul: '#5f9a48', prix: PV.PRIX_ROND_POINT, unite: 'le carrefour',
    info: 'sur un carrefour : on cède le passage à ceux qui tournent, ça bouchonne moins' },
   { outil: 'grandrond', nom: 'Grand rond-point (2 × 2)', ico: '⭕', coul: '#4f8a3c', prix: PV.PRIX_GRAND_ROND, unite: 'le carrefour',
    info: 'sur un croisement de rues doubles (carré de 2 × 2 cases) : on tourne autour d\'un grand îlot fleuri' }],
  PV.STYLES_ROUTE.map(st => ({ outil: 'tracer', style: st.id, nom: st.id === 'terre' ? 'Chemin de terre' : st.id === 'double' ? 'Rue double (2 × 2 voies)' : 'Route en ' + st.nom.toLowerCase(), ico: '🛣️', coul: st.coul, prix: st.prix,
    info: 'électricité, eau et égouts passent dessous' })),
  PV.LIGNES.map(l => ({ outil: l.id, nom: l.nom, ligne: true, ico: '⚡', coul: l.id === 'bt' ? '#c8a050' : l.id === 'ht' ? '#8a9096' : '#5a6068', prix: l.prix,
    info: { bt: 'relie éoliennes et panneaux', ht: 'raccorde la ville à la grande ligne', sout: 'invisible, on construit dessus' }[l.id] })),
  PV.TUYAUX.map(t => ({ outil: t.id, nom: t.nom, ligne: true, ico: t.id === 'eau' ? '💧' : '🚽', coul: t.id === 'eau' ? '#3a8ad0' : '#8a6a4a', prix: t.prix,
    info: t.id === 'eau' ? 'amène l\'eau des pompes du bord de mer' : 'emmène les eaux usées vers la mer' }))
);
function cartesReseaux(cartes, lignes) {
  for (const r of RESEAUX().filter(x => !!x.ligne === !!lignes)) {
    const c = document.createElement('button');
    c.className = 'carte-bat carte-reseau';
    c.dataset.id = 'r:' + (r.style || r.outil);
    c.innerHTML = '<div class="vignette-reseau" style="--c:' + r.coul + '">' + r.ico + '</div><div class="nom">' + r.nom + '</div>' +
      '<div class="effets">' + r.info + '</div><div class="prix">' + r.prix + ' 💰 <small>' + (r.unite || 'la case') + '</small></div>';
    c.onclick = () => {
      PV.son.jouer('clic');
      entrerMode('routes');
      PV.mode.outil = r.outil;
      if (r.style) { PV.mode.style = r.style; PV.etat().styleDefaut = r.style; }
      majBandeau();
    };
    cartes.set('r:' + (r.style || r.outil), c);
  }
}
function majMenu() {
  for (const carte of document.querySelectorAll('.carte-bat:not(.carte-reseau)')) {
    const id = carte.dataset.id, d = PV.DEF[id];
    const dejaLa = d.unique && PV.compter(id) > 0;
    const ok = PV.debloque(id) && !dejaLa;
    carte.classList.toggle('verrouille', !ok);
    carte.classList.toggle('cher', ok && PV.etat().argent < PV.prix(id));
    carte.querySelector('.prix').textContent = ok ? PV.fmt(PV.prix(id)) + ' 💰' : '';
    carte.querySelector('.verrou').textContent = ok ? '' : dejaLa ? '✅ Déjà construite' : d.exclusif ? '🔒 ' + PV.EVENEMENTS.find(e => e.id === d.exclusif).nom :
      d.debPop && d.debloc <= PV.etat().niveau ? '🔒 ' + PV.fmt(d.debPop) + ' habitants' : '🔒 Niveau ' + d.debloc;
    const mult = d.inc ? PV.bonusCollection(id) : 1, seuil = PV.prochainSeuil(id);
    carte.querySelector('.collection').textContent = d.inc && ok ? '🏅 ' + PV.compteFinis(id) + (seuil ? '/' + seuil : '') + (mult > 1 ? ' · ×' + mult : '') : '';
  }
}
// menu Construire ouvert sur un onglet (depuis la fenetre d'une ile)
function ouvrirConstruire(onglet) {
  if (onglet) ongletActif = onglet;
  finMode(); ouvrirMenu(true);
}
document.addEventListener('pointerdown', e => {
  if (!$('#menu') || !$('#menu').classList.contains('ouvert') || PV.mode.type) return;
  if (e.target.closest && e.target.closest('#menu, #btn-construire, .modal-fond, #tuto, #carte, .pack-fond')) return;   // (la carte gere elle-meme)
  ouvrirMenu(false);
}, true);
function ouvrirMenu(v) {
  if (v && listeOuverte) basculerObjectifs(false);
  $('#menu').classList.toggle('ouvert', v);
  $('#btn-construire').classList.toggle('actif', v);
  if (v) { PV.UI.selectionner(null); construireMenu(); }
}

// ---------------------------------------------------------------- modes
function entrerMode(type, id) {
  PV.mode.type = type; PV.mode.id = id || null;
  ouvrirMenu(false);
  PV.UI.selectionner(null);
  const bandeau = $('#bandeau');
  bandeau.classList.add('visible');
  if (type === 'demolir' && PV.viderDemolition) PV.viderDemolition();
  if (type === 'routes') {
    PV.mode.outil = PV.mode.outil || 'tracer';
    PV.mode.style = PV.STYLES_ROUTE.some(x => x.id === PV.mode.style) ? PV.mode.style : (PV.etat().styleDefaut || 'goudron');
    if (!PV.styleDispo(PV.mode.style)) PV.mode.style = 'goudron';
  }
  majBandeau();
  $('#bandeau-annuler').style.display = type === 'couper' ? '' : 'none';
  $('#btn-demolir').classList.toggle('actif', type === 'demolir');
  $('#btn-construire').classList.toggle('actif', type === 'construire');
  fermerZone();
  PV.rafraichirApercu();
}
// texte et petits outils du bandeau selon le mode (glisser = une zone)
const nomStyle = () => { const st = PV.STYLES_ROUTE.find(x => x.id === PV.mode.style) || PV.STYLES_ROUTE[0]; return (PV.langue() === 'fr' ? 'Route en ' + st.nom.toLowerCase() : PV.t('Route en ' + st.nom.toLowerCase())) + ' (' + st.prix + ' 💰 ' + PV.t('la case') + ')'; };
// au doigt (pas de clic droit ni de molette) : des consignes courtes
PV.tactile = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
const TEXTES_TACTILES = {
  construire: id => '🏗️ <b>' + PV.DEF[id].nom + '</b> · touche une case pour voir, touche-la encore pour poser',
  demolir: () => '🔨 Démolition · touche ce qu\'il faut démolir · appui long + glisser : une zone',
  couper: () => '🪓 Coupe · touche deux coins d\'une zone · touche un arbre : le garder',
  acheter: () => '🗺️ Terrains · touche une parcelle pour l\'acheter · appui long + glisser : toute une zone',
  selection: () => PV.zoneActive ? '🔲 Choisis quoi faire dans la zone · touche deux autres coins pour en prendre une autre'
    : '🔲 Sélection · touche un coin puis l\'autre (ou appui long + glisser), puis choisis quoi y faire',
  deplacer: () => '🔀 Déplacer <b>' + (PV.mode.bat ? PV.DEF[PV.mode.bat.id].nom : '') + '</b> · ' + PV.t('touche : le poser ici (vert = possible) · Terminé : annuler'),
  deplacerQuartier: () => '🔀 Déplacer le quartier · touche : le poser ici (vert = possible, rouge = gêné) · Terminé : annuler',
  deplacerSuivi: () => '🔀 Touche là où le poser ' + (PV.mode.quoi || '') + ' · Terminé : annuler',
  bateau: () => PV.bateauEnMer() ? '⛵ Le bateau est en expédition vers <b>' + PV.bateauEnMer().nom + '</b>'
    : '⛵ Touche la <b>mer</b> pour y envoyer le bateau · une île pour l\'explorer · Terminé : quitter',
  routes: () => ({
    tracer: '✏️ <b>' + nomStyle() + '</b> : touche le départ puis l\'arrivée · électricité, eau et égouts passent dessous',
    quadrillage: '▦ <b>Quadrillage</b> : touche un coin puis le coin opposé · routes tout autour et toutes les 5 cases · <b>' + nomStyle() + '</b>',
    rondpoint: '⭕ <b>Rond-point</b> (' + PV.PRIX_ROND_POINT + ' 💰) : touche un carrefour · touche-le encore pour le retirer',
    grandrond: '⭕ <b>Grand rond-point</b> (' + PV.PRIX_GRAND_ROND + ' 💰) : touche un carré de 2 × 2 cases de route · touche-le encore pour le retirer',
    bt: '⚡ Ligne <b>basse tension</b> (' + PV.LIGNES[0].prix + ' 💰 la case) : touche le départ puis l\'arrivée',
    ht: '⚡ Ligne <b>haute tension</b> (' + PV.LIGNES[1].prix + ' 💰 la case) : raccorde la ville à la grande ligne au nord · touche le départ puis l\'arrivée',
    sout: '⚡ Ligne <b>enterrée</b> (' + PV.LIGNES[2].prix + ' 💰 la case) : invisible, on construit dessus · touche le départ puis l\'arrivée',
    eau: '💧 <b>Canalisation d\'eau</b> (' + PV.TUYAUX[0].prix + ' 💰 la case) : relie les pompes du bord de mer aux routes · touche le départ puis l\'arrivée · sous terre',
    egout: '🚽 <b>Égout</b> (' + PV.TUYAUX[1].prix + ' 💰 la case) : relie la ville aux stations au bord de la mer · touche le départ puis l\'arrivée · sous terre',
    effacer: '🧽 Touche : effacer une case de route, ligne ou tuyau · appui long + glisser : toute une zone',
    peindre: '🎨 Repeindre en <b>' + nomStyle().split(' (')[0] + '</b> (vers plus cher : la différence par case) : touche une route · appui long + glisser : une zone'
  })[PV.mode.outil]
};
const TEXTES_MODE = {
  construire: id => '🏗️ <b>' + PV.DEF[id].nom + '</b> · clic : poser' + (PV.DEF[id].sansRoute ? ' (pas besoin de route)' : ' au bord d\'une route') + ' · clic droit + glisser : remplir une zone · re-clic sur Construire pour quitter',
  demolir: () => {
    const d = PV.selectionDemolition();
    return '🔨 Démolition · clic : démolir tout de suite (bâtiment, route, ligne) · clic droit + glisser : choisir une zone · re-clic sur Démolir pour quitter' +
      (d.total ? ' · <b>' + [d.bats ? d.bats + ' bâtiment' + (d.bats > 1 ? 's' : '') : '', d.routes ? d.routes + ' route' + (d.routes > 1 ? 's' : '') : '', d.reseaux ? d.reseaux + ' ligne' + (d.reseaux > 1 ? 's/tuyaux' : '/tuyau') : ''].filter(Boolean).join(', ') + '</b> choisis' : '');
  },
  couper: () => '🪓 Coupe · clique deux coins d\'une zone · clic sur un arbre : le garder',
  acheter: () => '🗺️ Terrains · clic : acheter une parcelle · clic droit + glisser : toute une zone',
  selection: () => PV.zoneActive ? '🔲 Choisis quoi faire dans la zone · clique deux autres coins pour en prendre une autre'
    : '🔲 Sélection · clique un coin puis l\'autre (ou clic droit + glisser, appui long sur téléphone), puis choisis quoi y faire',
  deplacer: () => '🔀 Déplacer <b>' + (PV.mode.bat ? PV.DEF[PV.mode.bat.id].nom : '') + '</b> · ' + PV.t(PV.tactile() ? 'touche : le poser ici (vert = possible) · Terminé : annuler' : 'clic : le poser ici (vert = possible) · clic droit : annuler'),
  deplacerQuartier: () => '🔀 Déplacer le quartier · clic : le poser ici (vert = possible, rouge = gêné) · clic droit : annuler',
  deplacerSuivi: () => '🔀 Clique là où le poser ' + (PV.mode.quoi || '') + ' · clic droit : annuler',
  bateau: () => PV.bateauEnMer() ? '⛵ Le bateau est en expédition vers <b>' + PV.bateauEnMer().nom + '</b>'
    : '⛵ Clique sur la <b>mer</b> pour y envoyer le bateau · sur une île pour l\'explorer · clic droit : quitter',
  routes: () => ({
    tracer: '✏️ <b>' + nomStyle() + '</b> : clique le départ puis l\'arrivée · électricité, eau et égouts passent dessous',
    quadrillage: '▦ <b>Quadrillage</b> : clique un coin puis le coin opposé · routes tout autour et toutes les 5 cases · <b>' + nomStyle() + '</b>',
    rondpoint: '⭕ <b>Rond-point</b> (' + PV.PRIX_ROND_POINT + ' 💰) : clique un carrefour · re-clic pour le retirer',
    grandrond: '⭕ <b>Grand rond-point</b> (' + PV.PRIX_GRAND_ROND + ' 💰) : clique un carré de 2 × 2 cases de route · re-clic pour le retirer',
    bt: '⚡ Ligne <b>basse tension</b> (' + PV.LIGNES[0].prix + ' 💰 la case) : clique le départ puis l\'arrivée',
    ht: '⚡ Ligne <b>haute tension</b> (' + PV.LIGNES[1].prix + ' 💰 la case) : raccorde la ville à la grande ligne au nord · deux clics',
    sout: '⚡ Ligne <b>enterrée</b> (' + PV.LIGNES[2].prix + ' 💰 la case) : invisible, on construit dessus · deux clics',
    eau: '💧 <b>Canalisation d\'eau</b> (' + PV.TUYAUX[0].prix + ' 💰 la case) : relie les pompes du bord de mer aux routes · deux clics · sous terre',
    egout: '🚽 <b>Égout</b> (' + PV.TUYAUX[1].prix + ' 💰 la case) : relie la ville aux stations au bord de la mer · deux clics · sous terre',
    effacer: '🧽 Clic : effacer une case de route, ligne ou tuyau · clic droit + glisser : toute une zone',
    peindre: '🎨 Repeindre en <b>' + nomStyle().split(' (')[0] + '</b> (vers plus cher : la différence par case) : clic sur une route · clic droit + glisser : une zone'
  })[PV.mode.outil]
};
function majBandeau() {
  const type = PV.mode.type;
  if (!type) return;
  $('#bandeau span').innerHTML = (PV.tactile() && TEXTES_TACTILES[type] ? TEXTES_TACTILES[type] : TEXTES_MODE[type])(PV.mode.id);
  const outils = $('#bandeau-outils');
  if (type === 'bateau') {
    outils.innerHTML = '<button class="btn mini" id="bat-quai">⚓ Rentrer au port</button><button class="btn mini" id="bat-port">🚤 Améliorer</button>';
    $('#bat-quai').onclick = () => {
      const r = PV.rentrerAuPort();
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      toast('⚓ Retour au port'); PV.son.jouer('clic');
    };
    $('#bat-port').onclick = () => { finMode(); PV.ouvrirPort(); };
    return;
  }
  if (type === 'demolir') {
    const d = PV.selectionDemolition();
    outils.innerHTML = d.total ? '<button class="btn mini rouge" id="dem-go">🔨 Démolir la sélection' + (d.rendu ? ' <small>+' + PV.fmt(d.rendu) + '</small>' : '') + '</button><button class="btn mini" id="dem-vider">Tout désélectionner</button>' : '';
    const go = document.getElementById('dem-go');
    if (go) go.onclick = () => { const r = PV.demolirSelection(); toast('🔨 ' + r, 'niveau'); PV.son.jouer('pose'); majBandeau(); maj(true); };
    const vi = document.getElementById('dem-vider');
    if (vi) vi.onclick = () => { PV.viderDemolition(); PV.son.jouer('clic'); majBandeau(); };
    return;
  }
  if (type === 'construire' && PV.mode.id && PV.toitPossible({ id: PV.mode.id, x: 0, y: 0, taille: PV.DEF[PV.mode.id].size })) {
    const p = PV.prixToit({ id: PV.mode.id, x: 0, y: 0, taille: PV.DEF[PV.mode.id].size });
    outils.innerHTML = '<button class="btn mini' + (PV.mode.toit ? ' vert' : '') + '" id="opt-toit">☀️ ' + PV.t(PV.mode.toit ? 'Panneaux sur le toit : oui' : 'Panneaux sur le toit : non') + ' <small>+' + PV.fmt(p) + '</small></button>';
    $('#opt-toit').onclick = () => { PV.mode.toit = !PV.mode.toit; PV.son.jouer('clic'); majBandeau(); };
    return;
  }
  if (type !== 'routes') { outils.innerHTML = ''; return; }
  const o = PV.mode.outil;
  outils.innerHTML =
    '<button class="btn mini' + (o === 'tracer' ? ' choisi' : '') + '" data-outil="tracer">✏️ Route</button>' +
    '<button class="btn mini' + (o === 'quadrillage' ? ' choisi' : '') + '" data-outil="quadrillage">▦ Quadrillage</button>' +
    '<button class="btn mini' + (o === 'rondpoint' ? ' choisi' : '') + '" data-outil="rondpoint">⭕ Rond-point</button>' +
    '<button class="btn mini' + (o === 'grandrond' ? ' choisi' : '') + '" data-outil="grandrond">⭕ Rond-point 2 × 2</button>' +
    '<button class="btn mini' + (o === 'bt' ? ' choisi' : '') + '" data-outil="bt">⚡ Basse tension</button>' +
    '<button class="btn mini' + (o === 'ht' ? ' choisi' : '') + '" data-outil="ht">⚡ Haute tension</button>' +
    '<button class="btn mini' + (o === 'sout' ? ' choisi' : '') + '" data-outil="sout"' + verrou('sout') + '>⚡ Enterrée</button>' +
    '<button class="btn mini' + (o === 'eau' ? ' choisi' : '') + '" data-outil="eau">💧 Canalisation</button>' +
    '<button class="btn mini' + (o === 'egout' ? ' choisi' : '') + '" data-outil="egout">🚽 Égout</button>' +
    '<button class="btn mini' + (o === 'effacer' ? ' choisi' : '') + '" data-outil="effacer">🧽 Effacer</button>' +
    '<button class="btn mini' + (o === 'peindre' ? ' choisi' : '') + '" data-outil="peindre">🎨 Repeindre</button>' +
    // matiere : choisie avant de tracer (ou pour repeindre)
    (o === 'tracer' || o === 'quadrillage' || o === 'peindre' ? '<i class="sep-b"></i>' +
      PV.STYLES_ROUTE.map(st => '<button class="btn mini style-route' + (PV.mode.style === st.id ? ' choisi' : '') +
        '" data-style="' + st.id + '"' + verrou(st.id) + '><i style="background:' + st.coul + '"></i>' + st.nom + (o === 'tracer' ? ' <small>' + st.prix + '</small>' : '') + '</button>').join('') : '') +
    (o === 'peindre' ? '<button class="btn mini bleu" id="style-partout" title="Toutes les routes de la ville">Toute la ville</button>' : '');
  outils.querySelectorAll('[data-outil]').forEach(b => { b.onclick = () => { PV.mode.outil = b.dataset.outil; PV.son.jouer('clic'); majBandeau(); }; });
  outils.querySelectorAll('[data-style]').forEach(b => { b.onclick = () => { PV.mode.style = b.dataset.style; PV.etat().styleDefaut = b.dataset.style; PV.son.jouer('clic'); majBandeau(); }; });
  const tout = document.getElementById('style-partout');
  if (tout) tout.onclick = () => {
    const n = PV.peindreRoutes(null, PV.mode.style);
    const st = PV.STYLES_ROUTE.find(x => x.id === PV.mode.style);
    if (n) toast('🎨 ' + n + ' ' + PV.t(n > 1 ? 'cases repeintes en' : 'case repeinte en') + ' ' + (PV.langue() === 'de' ? PV.t(st.nom) : PV.t(st.nom).toLowerCase()), 'niveau');
    if (PV.peintureManque) toast(n ? 'Pas assez d\'argent pour tout repeindre' : 'Pas assez d\'argent pour repeindre', 'erreur');
    else if (!n) toast('Toutes les routes sont déjà dans ce style');
    PV.son.jouer(n ? 'pose' : 'non');
  };
}
// ---------------------------------------------------------------- actions sur une zone
function confirmerZoneDemolition(z) {
  const bats = PV.batimentsZone(z), routes = PV.routesZone(z);
  if (!bats.length && !routes.length) { toast('Rien à démolir dans cette zone', 'erreur'); PV.son.jouer('non'); return; }
  const rendu = bats.reduce((t, b) => t + Math.round(b.invest * 0.5), 0);
  modal('<h2>Démolir la zone ?</h2><p>' + (bats.length ? '<b>' + bats.length + '</b> bâtiment' + (bats.length > 1 ? 's' : '') : '') +
    (bats.length && routes.length ? ' et ' : '') + (routes.length ? '<b>' + routes.length + '</b> case' + (routes.length > 1 ? 's' : '') + ' de route' : '') +
    '.</p>' + (bats.length ? '<p>Tu récupères <b>' + PV.fmt(rendu) + ' 💰</b> (la moitié de ce que tu as investi).</p>' : '') +
    '<p class="doux">Les routes qui desservent encore un bâtiment hors de la zone restent en place.</p>', [
    { txt: 'Annuler' },
    { txt: '🔨 Démolir', cls: 'rouge', action: () => {
      const r = PV.demolirZone(z);
      toast('🔨 ' + PV.t([r.bats ? r.bats + ' bâtiment' + (r.bats > 1 ? 's' : '') : '', r.routes ? r.routes + ' route' + (r.routes > 1 ? 's' : '') : ''].filter(Boolean).join(', ') + ' démoli' + (r.bats + r.routes > 1 ? 's' : '')) +
        (r.rendu ? ' · +' + PV.fmt(r.rendu) + ' 💰' : ''));
      PV.son.jouer('pose'); selectionner(null); maj(true);
    } }
  ]);
}
function proposerZoneTerrains(z) {
  const liste = PV.terrainsZone(z);
  if (!liste.length) { toast('Tous ces terrains sont déjà à toi', 'erreur'); PV.son.jouer('non'); return; }
  const prix = PV.prixTerrain() * liste.length, S = PV.etat();
  modal('<div class="grand-emoji">🗺️</div><h2>' + liste.length + ' terrain' + (liste.length > 1 ? 's' : '') + ' dans la zone</h2>' +
    '<p>Parcelles de 8 × 8 cases, toutes au même prix. Elles sont achetées de proche en proche à partir de ta ville.</p>' +
    '<p class="prix-terrain">' + PV.fmt(prix) + ' 💰</p>' +
    (S.argent >= prix ? '' : '<p class="doux">Avec ton argent : ' + Math.floor(S.argent / PV.prixTerrain()) + ' terrain(s) maximum</p>'), [
    { txt: 'Annuler' },
    { txt: '🗺️ Acheter', cls: 'vert', action: () => {
      const r = PV.acheterZone(z);
      if (!r.n) { toast(r.raison || 'Aucun terrain acheté', 'erreur'); PV.son.jouer('non'); return; }
      toast('🏞️ ' + r.n + ' terrain' + (r.n > 1 ? 's' : '') + ' acheté' + (r.n > 1 ? 's' : '') + (r.restent ? ' · ' + r.restent + ' restant(s) : ' + (PV.langue() === 'fr' ? r.raison.toLowerCase() : PV.t(r.raison)) : ''), 'niveau');
      PV.son.jouer('palier'); maj(true);
    } }
  ]);
}
// ---------------------------------------------------------------- services et gestion
// Barre du haut : une pastille par service, rouge s'il manque.
function majHudServices() {
  const bl = PV.bilanServices();
  const html = PV.SERVICES.map(sv => {
    const r = bl.r[sv.id], manque = r < 0.999;
    return '<span class="' + (manque ? 'manque' : '') + '" title="' + sv.nom + ' : ' + Math.round(r * 100) + ' %">' + sv.ico + '</span>';
  }).join('');
  // (comparer au HTML ecrit, pas a innerHTML : les emojis y sont deja devenus des icones)
  const e = $('#services-ico');
  if (e.__html !== html) { e.__html = html; e.innerHTML = html; }
}
// fin de la protection des petites villes : on previent a 400 habitants, puis a 500
function avertirProtection(st) {
  const S = PV.etat();
  if (PV.pause !== false) return;
  // ville deja grande (ancienne partie) : rien a annoncer
  if (!S.avertiProtection && st.pop >= PV.PROTECTION + 300 * PV.ECHELLE) { S.avertiProtection = 2; return; }
  if (!S.avertiProtection && st.pop >= PV.PROTECTION) S.avertiProtection = 1;
  if (st.pop >= PV.PROTECTION * 0.8 && !S.avertiProtection) {
    S.avertiProtection = 1;
    toast('🛡️ Bientôt ' + PV.PROTECTION.toLocaleString('fr-FR') + ' habitants : ta ville ne sera plus protégée. Vérifie l\'électricité, l\'eau et le bonheur (🙂) avant !', 'erreur');
  } else if (st.pop >= PV.PROTECTION && S.avertiProtection === 1) {
    S.avertiProtection = 2;
    toast('🛡️ ' + PV.PROTECTION.toLocaleString('fr-FR') + ' habitants : les vrais problèmes arrivent peu à peu (jusqu\'à 3 200). Les familles malheureuses peuvent partir.', 'erreur');
  }
}
// Jauge du bonheur (moyenne des habitants) et fleche du vent
let humeurIco = '';
function majHudBonheur() {
  const h = Math.round(PV.bonheurVille()), ico = h >= 40 ? '🙂' : '🙁';
  ecrire($('#bonheur'), String(h));
  const j = $('#bonheur-j'), cj = h >= 60 ? 'ok' : h >= 40 ? 'moyen' : 'mal';
  if (j.style.width !== h + '%') j.style.width = h + '%';
  if (j.className !== cj) j.className = cj;
  if (ico !== humeurIco) { humeurIco = ico; $('#bonheur-ico').textContent = ico; }
  classe($('#bonheur-bloc'), 'alerte', h < PV.BONHEUR.depart + 5);
  const v = PV.vent(), rot = 'rotate(' + (PV.angleVentEcran ? PV.angleVentEcran() : v.a).toFixed(2) + 'rad)';
  if ($('#vent-fleche').style.transform !== rot) $('#vent-fleche').style.transform = rot;
  ecrire($('#vent-txt'), PV.nomVent(v.f));
}
// Fenetre de gestion : budget et taxes, services, ressources, population.
let ongletGestion = 'budget';
function ouvrirGestion(onglet) {
  if (onglet) ongletGestion = onglet;
  fermerGestion();
  const fond = document.createElement('div');
  fond.className = 'modal-fond'; fond.id = 'gestion-fond';
  fond.innerHTML = '<div class="modal large gestion"><button class="fermer coin">✕</button><h2>📊 Gestion de la ville</h2>' +
    '<div class="onglets-g">' + [['budget', '💰 Budget'], ['services', '⚡ Services'], ['ressources', '⛏️ Ressources'], ['population', '👥 Population'], ['cartes', '🗺️ Cartes']]
      .map(([id, t]) => '<button data-g="' + id + '"' + (id === ongletGestion ? ' class="actif"' : '') + '>' + t + '</button>').join('') + '</div>' +
    '<div id="gestion-corps"></div></div>';
  document.body.appendChild(fond);
  fond.querySelector('.coin').onclick = fermerGestion;
  fond.onclick = e => { if (e.target === fond) fermerGestion(); };
  // clavier : comme les autres fenetres, le focus y entre et Tab y reste
  try { if (!fond.contains(document.activeElement)) (fond.querySelector('[data-g].actif') || fond.querySelector('.coin')).focus({ preventScroll: true }); } catch (e) { }
  const clavierG = e => {
    if (!fond.isConnected) { document.removeEventListener('keydown', clavierG, true); return; }
    const fonds = document.querySelectorAll('.modal-fond');
    if (e.key !== 'Tab' || fonds[fonds.length - 1] !== fond) return;
    const liste = [...fond.querySelectorAll('button:not(:disabled), input:not(:disabled), select, textarea, a[href]')];
    if (!liste.length) return;
    const premier = liste[0], dernier = liste[liste.length - 1], ici = document.activeElement;
    if (!fond.contains(ici)) { e.preventDefault(); (e.shiftKey ? dernier : premier).focus(); }
    else if (e.shiftKey && ici === premier) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && ici === dernier) { e.preventDefault(); premier.focus(); }
  };
  document.addEventListener('keydown', clavierG, true);
  fond.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { ongletGestion = b.dataset.g; PV.son.jouer('clic'); ouvrirGestion(); });
  construireGestion();
  majGestion();
}
function fermerGestion() { const f = $('#gestion-fond'); if (f) f.remove(); }
// toutes les cartes de la ville, et ce que montrent leurs couleurs
const CARTES_VUE = [
  { id: 'bonheur', ico: '🙂', nom: 'Bonheur', txt: 'Chaque logement : vert heureux, rouge prêt à partir' },
  { id: 'air', ico: '🌫️', nom: 'Pollution de l\'air', txt: 'Fumées des usines et centrales, emportées par le vent' },
  { id: 'vent', ico: '🌬️', nom: 'Vent', txt: 'Flèches bleues : d\'où vient le vent et où il pousse les fumées' },
  { id: 'bruit', ico: '🔊', nom: 'Bruit', txt: 'Rues passantes, usines, stade : violet = bruyant' },
  { id: 'eaupol', ico: '🚱', nom: 'Pollution de l\'eau', txt: 'Décharges et rejets d\'eaux usées' },
  { id: 'elec', ico: '⚡', nom: 'Électricité', txt: 'Centrales, lignes et bâtiments raccordés' },
  { id: 'eau', ico: '💧', nom: 'Eau potable', txt: 'Pompes et canalisations' },
  { id: 'egouts', ico: '🚽', nom: 'Égouts', txt: 'Stations d\'épuration et égouts' },
  { id: 'trafic', ico: '🚗', nom: 'Trafic', txt: 'Rues fluides, chargées ou embouteillées' },
  { id: 'transport', ico: '🚌', nom: 'Transports en commun', txt: 'Zones desservies par bus, métro et gare' },
  { id: 'sante', ico: '🏥', nom: 'Santé', txt: 'Zones couvertes par un hôpital' },
  { id: 'education', ico: '🧠', nom: 'Éducation', txt: 'Zones couvertes par une école' },
  { id: 'securite', ico: '🔒', nom: 'Sécurité', txt: 'Zones couvertes par un commissariat' },
  { id: 'incendie', ico: '🔥', nom: 'Incendie', txt: 'Zones couvertes par une caserne' },
  { id: 'loisirs', ico: '🎡', nom: 'Loisirs', txt: 'Parcs, cinémas, stades et merveilles' },
  { id: 'minerais', ico: '⛏️', nom: 'Minerais', txt: 'Gisements de charbon, de fer et d\'or' }
];
// les cartes par theme ; la premiere de chaque theme les assemble toutes
const GROUPES_VUE = [
  { id: 'nuisances', ico: '🌫️', nom: 'Nuisances', txt: 'Air, vent, bruit et eau polluée ensemble', ids: ['air', 'vent', 'bruit', 'eaupol'] },
  { id: 'reseaux', ico: '⚡', nom: 'Réseaux', txt: 'Électricité, eau et égouts ensemble', ids: ['elec', 'eau', 'egouts'] },
  { id: 'services', ico: '🏥', nom: 'Services publics', txt: 'Santé, écoles, police et pompiers ensemble : vert = tout, jaune = une partie', ids: ['sante', 'education', 'securite', 'incendie'] },
  { id: 'deplacements', ico: '🚗', nom: 'Déplacements', txt: 'Trafic et transports en commun ensemble', ids: ['trafic', 'transport'] },
  { id: 'vie', ico: '🙂', nom: 'Vie des habitants', txt: 'Bonheur et loisirs ensemble', ids: ['bonheur', 'loisirs'] },
  { id: '', ico: '⛏️', nom: 'Sous-sol', ids: ['minerais'] }
];
const LEGENDES = {
  air: 'jaune = un peu pollué · rouge = très pollué · logements : vert = air pur, rouge = air pollué · violet = pollueur · gris = pas gêné · flèches bleues = vent',
  vent: 'le vent souffle surtout dans une direction : mets les usines sous le vent des habitations',
  trafic: 'fluidité mesurée sur les vraies voitures (leur vitesse réelle / libre) : vert = plus de 80 % · orange = 50 à 80 % · rouge = moins de 50 % · point orange = rue très demandée (transports et avenues soulagent)',
  transport: 'bleu clair = desservi · vert = logement desservi · rouge = pas desservi',
  sante: 'pas de limite : plus c\'est loin, moins ça compte · vert = tout près · jaune = un peu loin · rouge = trop loin',
  education: 'pas de limite : plus c\'est loin, moins ça compte · vert = tout près · jaune = un peu loin · rouge = trop loin',
  securite: 'pas de limite : plus c\'est loin, moins ça compte · vert = tout près · jaune = un peu loin · rouge = trop loin',
  incendie: 'pas de limite : les camions vont partout, mais plus c\'est loin (ou bouché) plus le feu grandit avant leur arrivée · vert = tout près · jaune = un peu loin · rouge = loin',
  loisirs: 'pas de limite : plus c\'est loin, moins ça compte · vert = tout près · jaune = un peu loin · rouge = trop loin'
};
// etiquette de la carte affichee, avec une croix pour revenir a la vue normale
function majLegende() {
  let e = $('#legende-vue');
  // une carte, une carte assemblee, ou plusieurs ajoutees avec « + »
  const parts = (PV.vue || '').split('+').map(id => CARTES_VUE.find(x => x.id === id) || GROUPES_VUE.find(x => x.id && x.id === id)).filter(Boolean);
  const v = parts.length === 1 ? parts[0] : parts.length ? { id: PV.vue, ico: parts.map(p => p.ico).join(' '), nom: parts.map(p => p.nom).join(' + '), txt: 'cartes assemblées : chaque calque garde ses couleurs' } : null;
  if (!v) { if (e) e.remove(); return; }
  if (!e) { e = document.createElement('div'); e.id = 'legende-vue'; document.body.appendChild(e); }
  const sig = v.id;
  if (e.dataset.sig === sig) return;
  e.dataset.sig = sig;
  e.innerHTML = '<span class="cg-ico">' + v.ico + '</span><b>' + v.nom + '</b><small>' + (LEGENDES[v.id] || v.txt) + '</small><button class="fermer">✕</button>';
  e.querySelector('.fermer').onclick = () => { PV.vue = null; PV.son.jouer('clic'); majLegende(); };
}
const ligneG = (lib, val, cls) => '<div class="ligne-g' + (cls ? ' ' + cls : '') + '"><span>' + lib + '</span><b>' + val + '</b></div>';
const parMin = v => (v >= 0 ? '+' : '−') + PV.fmt(Math.abs(PV.parHeure(v))) + ' / h';
// partie fixe (curseurs, boutons) : construite une fois ; les chiffres suivent dans majGestion
function construireGestion() {
  const c = $('#gestion-corps'), S = PV.etat();
  if (ongletGestion === 'budget') {
    c.innerHTML = '<div id="g-budget"></div><h3 id="g-titre-taxes">Taxes</h3><p class="doux">Le revenu suit le taux, tout de suite : 24 % rapporte deux fois 12 %. Mais au-dessus de 12 %, les familles râlent ; chacune a sa propre limite (entre 13 et 22 %), et les plus agacées finissent par déménager. Sous 0 %, la taxe devient une <b>subvention</b> : la ville paie, les habitants sont ravis et les entreprises s’installent.</p>' +
      '<p class="doux">🛒 🏭 Commerces et industrie : au-dessus de 12 %, l\'activité ralentit. Le meilleur rendement est vers 18 % ; à 30 %, ils rapportent moins qu\'à 12 %.</p>' +
      PV.TAXES.map(t => '<div class="taxe"><span>' + t.ico + ' ' + t.nom + '</span><input type="range" min="' + PV.TAXE_MIN + '" max="30" step="1" value="' + PV.taxe(t.id) + '" data-taxe="' + t.id + '"><b id="taxe-' + t.id + '">' + PV.taxe(t.id) + ' %</b></div>').join('') +
      '<h3>Factures</h3><p class="doux">Chaque habitant desservi paie son électricité, son eau, ses égouts et ses poubelles. Plus cher que 100 %, les familles râlent (surtout pour l\'eau et le courant) ; moins cher, elles sont contentes.</p>' +
      PV.FACTURES.map(f => '<div class="taxe"><span>' + f.ico + ' ' + f.nom + '</span><input type="range" min="0" max="200" step="10" value="' + PV.tarif(f.id) + '" data-tarif="' + f.id + '"><b id="tarif-' + f.id + '">' + PV.tarif(f.id) + ' %</b></div>').join('');
    if (!PV.avantage('taxes')) {
      // (le message juste sous le titre : un curseur qui ne bouge pas, sans explication, a l'air casse)
      c.querySelectorAll('[data-taxe]').forEach(i => { i.disabled = true; });
      const h = c.querySelector('#g-titre-taxes');
      if (h) h.insertAdjacentHTML('afterend', '<p class="alerte">🔒 Les taxes restent à 12 % pour le moment : leur réglage se débloque au palier ' + PV.nomPalier(PV.palierAvantage('taxes')) + '.</p>');
    }
    c.querySelectorAll('[data-tarif]').forEach(i => i.oninput = () => { PV.reglerTarif(i.dataset.tarif, +i.value); document.getElementById('tarif-' + i.dataset.tarif).textContent = PV.tarif(i.dataset.tarif) + ' %'; majGestion(); });
    c.querySelectorAll('[data-taxe]').forEach(i => i.oninput = () => { PV.reglerTaxe(i.dataset.taxe, +i.value); document.getElementById('taxe-' + i.dataset.taxe).textContent = i.value + ' %'; majGestion(); });
  } else if (ongletGestion === 'services') {
    c.innerHTML = '<div id="g-services"></div><h3>Électricité</h3><p id="g-region"></p>' +
      '<label class="choix"><input type="checkbox" id="g-import"' + (S.energie.importer ? ' checked' : '') + '> Importer l\'électricité qui manque <span class="doux">(payant)</span></label>' +
      '<label class="choix"><input type="checkbox" id="g-export"' + (S.energie.exporter ? ' checked' : '') + '> Exporter le surplus <span class="doux">(rapporte)</span></label>' +
      '<p class="doux">Les tuyaux d\'eau, les égouts et les câbles électriques passent sous les rues : tout bâtiment relié aux routes est desservi. Il suffit de produire assez pour toute la ville.</p>' +
      '<div class="vues">Voir sur la carte : ' + [['', 'Rien'], ['elec', '⚡'], ['eau', '💧'], ['egouts', '🚽'], ['minerais', '⛏️ Minerais']]
        .map(([v, t]) => '<button class="btn mini' + ((PV.vue || '') === v ? ' choisi' : '') + '" data-vue="' + v + '">' + t + '</button>').join('') + '</div>';
    $('#g-import').onchange = e => { PV.reglerEnergie('importer', e.target.checked); majGestion(); };
    $('#g-export').onchange = e => { PV.reglerEnergie('exporter', e.target.checked); majGestion(); };
    c.querySelectorAll('[data-vue]').forEach(b => b.onclick = () => { PV.vue = b.dataset.vue || null; fermerGestion(); toast(PV.vue ? (PV.langue() !== 'fr' ? '👁️ ' + b.textContent.trim() + ' · ' + PV.t('rouvre la gestion pour la changer') : 'Vue « ' + b.textContent + ' » : rouvre la gestion pour la changer') : 'Vue normale'); });
  } else if (ongletGestion === 'ressources') {
    c.innerHTML = '<div id="g-ressources"></div>' + (PV.commerceOuvert() ? '<button class="btn bleu" id="g-commerce">🚢 Commerce au port<small>vendre plus cher aux cargos</small></button>' : '<p class="doux">🚢 Rénove la grue et l\'entrepôt du port pour vendre aux cargos.</p>');
    const gc = $('#g-commerce');
    if (gc) gc.onclick = () => { fermerGestion(); PV.ouvrirPort(); };
  } else if (ongletGestion === 'cartes') {
    // une carte pour chaque chose : on la choisit, la ville s'affiche avec
    const actives = (PV.vue || '').split('+');
    const carte = (v, ass) => '<button class="carte-g' + (ass ? ' assemblee' : '') + (actives.indexOf(v.id) >= 0 ? ' choisie' : '') + '" data-vue="' + v.id + '"><span class="cg-ico">' + v.ico + '</span><b>' + v.nom + '</b><small>' + v.txt + '</small>' +
      (ass ? '' : '<span class="cg-plus" data-plus="' + v.id + '" title="Ajouter à la carte affichée">' + (actives.indexOf(v.id) >= 0 ? '−' : '＋') + '</span>') + '</button>';
    c.innerHTML = '<p class="doux">Choisis une carte : elle s\'affiche sur la ville. Les cartes d\'un même thème s\'assemblent (la première de chaque ligne les montre toutes), et le <b>＋</b> ajoute n\'importe quelle carte à celle affichée.</p>' +
      GROUPES_VUE.map(gr => '<div class="sep-cat"><span>' + gr.ico + '</span><small>' + gr.nom + '</small></div><div class="cartes-g">' +
        (gr.id ? carte(gr, true) : '') + gr.ids.map(id => carte(CARTES_VUE.find(x => x.id === id))).join('') + '</div>').join('');
    c.querySelectorAll('[data-vue]').forEach(b => b.onclick = () => { PV.vue = b.dataset.vue || null; PV.son.jouer('clic'); fermerGestion(); majLegende(); });
    // ＋ : ajoute (ou retire) cette carte a celles deja affichees, sans fermer
    c.querySelectorAll('[data-plus]').forEach(b => b.onclick = ev => {
      ev.stopPropagation();
      const l = PV.vue ? PV.vue.split('+') : [], i = l.indexOf(b.dataset.plus);
      if (i >= 0) l.splice(i, 1); else l.push(b.dataset.plus);
      PV.vue = l.join('+') || null; PV.son.jouer('clic'); majLegende(); ouvrirGestion();
    });
  } else {
    c.innerHTML = '<div id="g-population"></div>' +
      '<div class="vues">Voir sur la carte : ' + [['', 'Rien'], ['bonheur', '🙂 Bonheur'], ['air', '🌫️ Air'], ['bruit', '🔊 Bruit'], ['eaupol', '🚱 Eau']]
        .map(([v, t]) => '<button class="btn mini' + ((PV.vue || '') === v ? ' choisi' : '') + '" data-vue="' + v + '">' + t + '</button>').join('') + '</div>';
    c.querySelectorAll('[data-vue]').forEach(b => b.onclick = () => { PV.vue = b.dataset.vue || null; fermerGestion(); toast(PV.vue ? (PV.langue() !== 'fr' ? '👁️ ' + b.textContent.trim() + ' · ' + PV.t('rouvre la gestion pour la changer') : 'Vue « ' + b.textContent.trim() + ' » : rouvre la gestion pour la changer') : 'Vue normale'); });
  }
}
function majGestion() {
  const S = PV.etat(), bl = PV.bilanServices(), st = PV.stats();
  const e = id => document.getElementById(id);
  if (e('g-budget')) {
    // revenus par categorie fiscale
    const rev = { habitat: 0, commerce: 0, industrie: 0, autres: 0 }, stats = PV.stats();
    for (const b of S.bats) rev[PV.catTaxe(b.id) || 'autres'] += PV.production(b, stats);
    const iles = PV.revenuIles ? PV.revenuIles() : 0, tour = PV.tourisme();
    const postes = PV.depensesParPoste(), absents = PV.BUDGET.filter(p => !(postes[p.id] > 0.0005));
    e('g-budget').innerHTML = '<div class="colonnes"><div><h3>Rentrées</h3>' +
      ligneG('🏠 Taxes des habitations', parMin(rev.habitat)) + ligneG('🛒 Taxes des commerces', parMin(rev.commerce)) +
      ligneG('🏭 Taxes de l\'industrie', parMin(rev.industrie)) + ligneG('🏛️ Dotation de l\'État', parMin(PV.dotation())) +
      (rev.autres > 0.001 ? ligneG('🎡 Autres', parMin(rev.autres)) : '') + (iles ? ligneG('🏝️ Îles', parMin(iles)) : '') +
      (tour > 1.001 ? '<p class="doux">🗼 Touristes des merveilles : commerces, loisirs et plages +' + Math.round((tour - 1) * 100) + ' %</p>' : '') +
      (bl.facturesTotal > 0.001 ? ligneG('🧾 Factures des habitants', parMin(bl.facturesTotal)) : '') +
      (bl.gainExport ? ligneG('⚡ Électricité exportée', parMin(bl.gainExport)) : '') +
      '</div><div><h3>Dépenses</h3>' +
      PV.BUDGET.filter(p => postes[p.id] > 0.0005).sort((a, b) => postes[b.id] - postes[a.id]).map(p => ligneG(p.ico + ' ' + p.nom, parMin(-postes[p.id]))).join('') +
      (bl.coutImport ? '<p class="doux">⚡ dont électricité importée : ' + parMin(-bl.coutImport) + '</p>' : '') +
      (bl.achat.bois + bl.achat.charbon ? '<p class="doux">⚡ dont combustible acheté : ' + parMin(-(bl.achat.bois + bl.achat.charbon)) + '</p>' : '') +
      (absents.length ? '<p class="doux">Pas encore : ' + absents.map(p => PV.langue() === 'fr' ? p.nom.toLowerCase() : PV.t(p.nom)).join(', ') + '</p>' : '') +
      (S.prets.length ? ligneG('💳 Prêts', parMin(-PV.remboursements())) : '') +
      '</div></div>' + ligneG('Solde', parMin(PV.soldeNet()), PV.soldeNet() < 0 ? 'total negatif' : 'total') +
      // beaucoup de courant en trop qui ne part pas a l'export : des centrales payees pour rien
      // (pas en debut de partie : le petit courant de la mairie n'est pas une centrale payee pour rien)
      (bl.prod.elec - PV.EQ.services.mairie.elec > bl.besoin.elec * 0.5 && bl.prod.elec > bl.besoin.elec * 1.5 && !bl.exporte && bl.besoin.elec > 0
        ? '<p class="alerte">⚡ La ville produit ' + PV.fmt(bl.prod.elec / bl.besoin.elec) + ' fois l\'électricité dont elle a besoin, et le surplus est perdu : ' +
          (bl.region ? 'coche « Exporter le surplus » dans l\'onglet Services' : 'relie la ville à la grande ligne haute tension') + ' pour le vendre.</p>' : '');
  }
  if (e('g-services')) {
    e('g-services').innerHTML = PV.SERVICES.map(sv => {
      const p = bl.prod[sv.id], n = bl.besoin[sv.id], r = bl.r[sv.id];
      return '<div class="service"><span class="nom">' + sv.ico + ' ' + sv.nom + '</span>' +
        '<div class="jauge"><i style="width:' + Math.min(100, n ? p / n * 100 : 100) + '%" class="' + (p >= n ? 'ok' : 'non') + '"></i></div>' +
        '<span class="val">' + PV.fmt(p) + ' / ' + PV.fmt(n) + ' ' + sv.unite + '</span></div>' +
        (sv.id === 'elec' && bl.importe ? '<p class="doux">⚡ ' + PV.fmt(bl.importe) + ' MW importés (' + parMin(-bl.coutImport) + ')</p>' : '') +
        (sv.id === 'elec' && bl.exporte ? '<p class="doux">⚡ ' + PV.fmt(bl.exporte) + ' MW exportés (' + parMin(bl.gainExport) + ')</p>' : '') +
        (r < 1 ? '<p class="alerte">Il manque ' + PV.fmt(n - p) + ' ' + sv.unite + ' : ' + { elec: 'construis des éoliennes, des panneaux ou une centrale', eau: 'construis des pompes ou une station de pompage au bord de la mer, reliées par des canalisations', egouts: 'construis un rejet, une station d\'épuration ou une usine de traitement au bord de la mer, reliés par des égouts', dechets: 'construis une décharge ou un incinérateur' }[sv.id] + '</p>' : '');
    }).join('') + (bl.dechargePleine ? '<p class="alerte">🗑️ ' + bl.dechargePleine + ' décharge(s) pleine(s)</p>' : '') +
      (bl.mult < 0.999 ? '<p class="alerte">Sans assez d\'électricité et d\'eau, la ville tourne à ' + Math.round(bl.mult * 100) + ' %</p>' : '');
  }
  if (e('g-region')) e('g-region').innerHTML = bl.region
    ? '⚡ Ville <b>raccordée</b> à la grande ligne haute tension : tu peux importer et exporter.'
    : '<span class="alerte">⚡ Ville non raccordée à la grande ligne haute tension (au nord, rangée ' + PV.LIGNE_REGIONALE.y + ') : trace une ligne haute tension ou enterrée jusqu\'à elle pour importer ou exporter.</span>';
  if (e('g-services') && bl.nonRaccordes) e('g-services').insertAdjacentHTML('beforeend', '<p class="alerte">⚡ ' + bl.nonRaccordes + ' producteur(s) loin des routes ne sont reliés à rien : trace une ligne électrique.</p>');
  if (e('g-ressources')) {
    const lignes = ['<div class="ress"><span>🪵 Bois</span><b>' + Math.floor(PV.stockBois()) + '</b><small>' + PV.fmt(PV.prixBois()) + ' 💰 l\'unité</small><button class="btn mini vert" data-vendre="bois"' + (PV.stockBois() >= 1 ? '' : ' disabled') + '>Vendre</button></div>']
      .concat(PV.MINERAIS.map(m => '<div class="ress"><span>' + m.ico + ' ' + m.nom + '</span><b>' + Math.floor(PV.stockMinerai(m.id)) + '</b><small>' + PV.fmt(PV.prixMinerai(m.id)) + ' 💰 l\'unité</small><button class="btn mini vert" data-vendre="' + m.id + '"' + (PV.stockMinerai(m.id) >= 1 ? '' : ' disabled') + '>Vendre</button></div>'));
    const html = lignes.join('') + '<p class="doux">Le bois vient des cabanes de bûcherons, les minerais des mines posées sur un gisement (vue « Minerais » dans l\'onglet Services). Les centrales à bois et à charbon se servent d\'abord dans ces réserves.</p>';
    const div = e('g-ressources');
    if (div.dataset.sig !== html) {
      div.dataset.sig = html; div.innerHTML = html;
      div.querySelectorAll('[data-vendre]').forEach(b => b.onclick = () => {
        const r = b.dataset.vendre === 'bois' ? PV.vendreBois() : PV.vendreMinerais(b.dataset.vendre);
        if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
        toast('💰 ' + r.n + ' vendu' + (r.n > 1 ? 's' : '') + ' : +' + PV.fmt(r.gain), 'niveau'); PV.son.jouer('piece'); majGestion();
      });
    }
  }
  if (e('g-population')) {
    const a = bl.attrait, pct = v => Math.round(v * 100) + ' %';
    const f = PV.fluxHabitants, h = Math.round(PV.bonheurVille()), dep = PV.departsParMin();
    const raisons = PV.raisonsVille(), pts = p => (p > 0 ? '+' : '−') + Math.abs(p);
    e('g-population').innerHTML = ligneG('👥 Habitants', PV.fmt(st.pop) + ' / ' + PV.fmt(st.capacite) + ' places') +
      ligneG('💼 Emplois', PV.fmt(st.jobs) + (st.jobs < st.pop ? ' (chômage)' : '')) +
      ligneG('📈 Croissance', signe(PV.croissance()) + ' habitants / h', PV.croissance() < 0 ? 'negatif' : '') +
      ligneG('🚚 Arrivées', '≈ ' + taux(PV.parHeure(f.arrivees)) + ' / h') + (dep > 0 ? ligneG('🚪 Départs', '≈ ' + taux(dep / 10) + ' / h', 'negatif') : '') +
      ligneG('🕯️ Décès hier', PV.fmt(PV.bilanDeces().hier) + (S.bats.some(b => b.id === 'hopital' && b.niv >= 1) ? '' : ' (un hôpital en éviterait)'), PV.bilanDeces().hier ? 'negatif' : '') +
      (function () {
        const f = PV.bilanFuneraire();
        return ligneG('🪦 Défunts en attente', PV.fmt(f.attente) + (f.enRetard ? ' · ' + PV.t(f.enRetard + (f.enRetard > 1 ? ' logements depuis trop longtemps' : ' logement depuis trop longtemps')) : ''), f.enRetard ? 'negatif' : '') +
          (f.places || f.corbillards ? ligneG('⚰️ Cimetières', PV.fmt(f.tombes) + ' / ' + PV.fmt(f.places) + ' tombes · ' + f.dehors + ' / ' + f.corbillards + ' corbillards en route', f.places && f.tombes >= f.places ? 'negatif' : '') : '');
      })() +
      ligneG('🚗 Fluidité du trafic', Math.round(PV.fluiditeVille() * 100) + ' %', PV.fluiditeVille() < 0.7 ? 'negatif' : '') +
      ligneG('💥 Accidents de la route', PV.fmt(PV.bilanDeces().accidents) + ' · ' + PV.fmt(PV.bilanDeces().morts) + ' mort' + (PV.bilanDeces().morts > 1 ? 's' : '') + (PV.verglas() > 0.3 ? ' · ❄️ verglas : prudence' : '')) +
      '<h3>🙂 Bonheur : ' + h + ' / 100</h3>' +
      '<div class="jauge-bonheur"><i class="' + (h >= 60 ? 'ok' : h >= 40 ? 'moyen' : 'mal') + '" style="width:' + h + '%"></i><b style="left:' + PV.BONHEUR.depart + '%"></b></div>' +
      (PV.villeProtegee() ? '<p class="info-protection">🛡️ Petite ville protégée jusqu\'à ' + PV.PROTECTION.toLocaleString('fr-FR') + ' habitants : personne ne déménage et rien ne ralentit. Profite-en pour apprendre !</p>' : '') +
      '<p class="doux">Moyenne des habitants. Sous ' + PV.BONHEUR.depart + ', des familles déménagent ; sous ' + PV.BONHEUR.refus + ', personne ne veut plus emménager dans le logement.</p>' +
      (raisons.length ? raisons.map(r => ligneG(r.ico + ' ' + r.nom, pts(r.pts), r.pts < 0 ? 'negatif' : '')).join('') : '<p class="doux">Pas encore d\'habitants.</p>') +
      '<h3>Envie de venir : ' + pct(a.total) + '</h3>' +
      '<p class="doux">Les nouveaux habitants arrivent par le tunnel, en camion, quand il reste de la place. Le bouche-à-oreille compte : des habitants heureux en attirent d\'autres, et chacun choisit plutôt un logement où l\'on vit bien. ' + (PV.tactile() ? 'Touche une maison pour voir ce qui la gêne.' : 'Clique sur une maison pour voir ce qui la gêne.') + '</p>';
  }
}

// ---------------------------------------------------------------- outil de selection
// Une zone entouree, puis un panneau avec tout ce qu'on peut y faire :
// acheter les terrains, faire couper les arbres, remplir de batiments,
// ameliorer, demolir, effacer ou repeindre les routes.
let sigZone = '', sousMenu = null;
const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');
function ouvrirZone(z) {
  PV.zoneActive = z;
  PV.zoneDepuis = performance.now();
  sousMenu = null; sigZone = '';
  majBandeau();
  majZone();
}
function fermerZone() {
  PV.zoneActive = null; sousMenu = null; sigZone = '';
  const e = $('#zone-actions');
  if (e) { e.classList.remove('visible'); e.innerHTML = ''; }
}
function bilanZone(z) {
  const S = PV.etat(), M = PV.MAX, cases = PV.casesZone(z);
  const b = { cases: cases.length, terrains: PV.terrainsZone(z).length, arbres: 0, marques: 0, libres: 0, routes: 0 };
  for (const k of cases) {
    const x = k % M, y = (k / M) | 0;
    if (PV.estMarque(k)) b.marques++;
    else if (PV.dansCarte(x, y) && PV.arbreEn(x, y) && !PV.batimentEn(x, y)) b.arbres++;
    if (PV.estRoute(x, y)) b.routes++;
    if (PV.libre(x, y)) b.libres++;
  }
  b.bats = PV.batimentsZone(z);
  b.effacables = PV.routesZone(z).length;
  b.lignes = PV.lignesZone(z).length;
  b.amel = PV.ameliorablesZone(z);
  b.prixAmel = b.amel.reduce((t, x) => t + PV.prixAmelioration(x), 0);
  b.prixTerrains = b.terrains * PV.prixTerrain();
  b.argent = S.argent;
  return b;
}
function majZone() {
  const e = $('#zone-actions'), z = PV.zoneActive;
  if (!e) return;
  if (!z || PV.mode.type !== 'selection') { if (e.classList.contains('visible')) fermerZone(); return; }
  const b = bilanZone(z), riche = x => b.argent >= x, chantiers = b.bats.filter(x => x.chantier);
  const sig = [sousMenu, chantiers.length, b.terrains, b.arbres, b.marques, b.libres, b.routes, b.bats.length, b.amel.length, b.effacables, b.lignes,
    riche(b.prixAmel), riche(b.prixTerrains), riche(PV.prixTerrain()), PV.etat().niveau].join('|');
  if (sig === sigZone) return;
  sigZone = sig;
  const w = Math.abs(z.x1 - z.x0) + 1, h = Math.abs(z.y1 - z.y0) + 1;
  let html = '<div class="za-tete"><b>🔲 Zone ' + w + ' × ' + h + '</b><button class="fermer" id="za-fermer">✕</button></div>';
  if (sousMenu === 'remplir') {
    // choix du batiment pour remplir la zone
    const liste = PV.DEFS.filter(d => d.id !== 'mairie' && PV.debloque(d.id) && !(d.unique && PV.compter(d.id)));
    html += '<div class="za-grille">' + liste.map(d => '<button class="za-bat' + (riche(PV.prix(d.id)) ? '' : ' cher') + '" data-bat="' + d.id + '" title="' + d.nom + '">' +
      '<img src="' + PV.apercu(d.id, 1, 44).toDataURL() + '"><span>' + d.nom + '</span><small>' + PV.fmt(PV.prix(d.id)) + ' 💰</small></button>').join('') + '</div>' +
      '<button class="btn mini" id="za-retour">← Retour</button>';
  } else {
    const a = [];
    const bouton = (id, txt, sous, cls, off) => a.push('<button class="btn za ' + (cls || '') + '" id="' + id + '"' + (off ? ' disabled' : '') + '>' + txt + (sous ? '<small>' + sous + '</small>' : '') + '</button>');
    if (b.terrains) bouton('za-acheter', '🏞️ Acheter ' + pluriel(b.terrains, 'terrain'), PV.fmt(b.prixTerrains) + ' 💰', 'vert', !riche(PV.prixTerrain()));
    if (b.arbres) bouton('za-couper', '🪓 Faire couper ' + pluriel(b.arbres, 'arbre'), PV.etat().bats.some(x => x.id === 'bucheron') ? 'par les bûcherons' : 'il faut une cabane de bûcheron');
    if (b.marques) bouton('za-garder', '🌳 Garder ' + pluriel(b.marques, 'arbre'), 'annule la coupe');
    if (b.libres) bouton('za-remplir', '🏗️ Construire…', 'remplir la zone');
    if (chantiers.length) bouton('za-finir', '📺 Finir ' + pluriel(chantiers.length, 'chantier') + ' tout de suite', 'avec une pub', 'pub');
    if (b.amel.length) bouton('za-ameliorer', '⬆️ Améliorer ' + pluriel(b.amel.length, 'bâtiment'), PV.fmt(b.prixAmel) + ' 💰', 'vert', !riche(PV.prixAmelioration(b.amel[0])));
    const toits = b.bats.filter(x => x.niv >= 1 && !x.solaireToit && PV.toitPossible(x));
    if (toits.length) bouton('za-toits', '☀️ Panneaux sur ' + pluriel(toits.length, 'toit'), PV.fmt(toits.reduce((t, x) => t + PV.prixToit(x), 0)) + ' 💰', 'vert');
    if (b.bats.length || b.effacables) bouton('za-deplacer', '🔀 Déplacer le quartier', 'bâtiments, routes et réseaux ensemble');
    if (b.effacables) bouton('za-effacer', '🧽 Effacer les routes', 'garde les accès utiles');
    if (b.lignes) bouton('za-lignes', '⚡ Effacer les lignes', pluriel(b.lignes, 'case'));
    if (!a.length && !b.routes) a.push('<p class="doux">Rien à faire ici pour l\'instant.</p>');
    html += '<div class="za-actions">' + a.join('') + '</div>';
    if (b.routes) html += '<div class="za-styles"><span>🎨 Routes :</span>' + PV.STYLES_ROUTE.map(st =>
      '<button class="btn mini style-route" data-style="' + st.id + '"' + verrou(st.id) + '><i style="background:' + st.coul + '"></i>' + st.nom + '</button>').join('') + '</div>';
  }
  e.innerHTML = html;
  e.classList.add('visible');
  const on = (id, f) => { const x = document.getElementById(id); if (x) x.onclick = f; };
  const fait = (msg, son) => { if (msg) toast(msg, 'niveau'); PV.son.jouer(son || 'pose'); sigZone = ''; maj(true); };
  on('za-fermer', () => { fermerZone(); majBandeau(); });
  on('za-retour', () => { sousMenu = null; sigZone = ''; majZone(); });
  on('za-remplir', () => { sousMenu = 'remplir'; sigZone = ''; majZone(); });
  on('za-acheter', () => proposerZoneTerrains(z));
  on('za-couper', () => {
    const n = PV.marquerZone(z.x0, z.y0, z.x1, z.y1);
    fait('🪓 ' + pluriel(n, 'arbre') + ' à couper' + (PV.etat().bats.some(x => x.id === 'bucheron') ? '' : ' : construis une cabane de bûcheron'), 'clic');
  });
  on('za-garder', () => {
    for (const k of PV.casesZone(z)) if (PV.estMarque(k)) PV.demarquerArbre(k);
    fait('🌳 Arbres gardés', 'clic');
  });
  on('za-ameliorer', () => {
    const n = PV.ameliorerZone(z);
    if (!n) { toast('Pas assez d\'argent pour améliorer', 'erreur'); PV.son.jouer('non'); return; }
    fait('⬆️ ' + pluriel(n, 'amélioration') + ' lancée' + (n > 1 ? 's' : ''));
  });
  on('za-demolir', () => confirmerZoneDemolition(z));
  on('za-finir', () => PV.Ads.recompense(ok => {
    if (!ok) return;
    let n = 0;
    for (const x of PV.batimentsZone(z)) if (x.chantier) { PV.finirChantier(x); n++; }
    PV.invaliderProductions();
    fait('🏗️ ' + pluriel(n, 'chantier') + ' terminé' + (n > 1 ? 's' : '') + ' !', 'palier');
  }));
  on('za-toits', () => {
    let n = 0;
    for (const x of PV.batimentsZone(z)) if (x.niv >= 1 && !x.solaireToit && PV.toitPossible(x) && PV.poserToit(x).ok) n++;
    if (!n) { toast('Pas assez d\'argent', 'erreur'); PV.son.jouer('non'); return; }
    fait('☀️ Panneaux solaires sur ' + pluriel(n, 'toit'));
  });
  on('za-deplacer', () => {
    const zone = { x0: Math.min(z.x0, z.x1), y0: Math.min(z.y0, z.y1), x1: Math.max(z.x0, z.x1), y1: Math.max(z.y0, z.y1) };
    fermerZone(); entrerMode('deplacerQuartier'); PV.mode.zone = zone; PV.mode.plan = null; majBandeau(); PV.rafraichirApercu();
  });
  on('za-lignes', () => { const n = PV.effacerLignesZone(z); fait('⚡ ' + pluriel(n, 'case') + ' de ligne effacée' + (n > 1 ? 's' : '')); });
  on('za-effacer', () => {
    const r = PV.effacerRoutesZone(z);
    if (!r.n) { toast('Ces routes desservent des bâtiments : elles restent', 'erreur'); PV.son.jouer('non'); return; }
    fait('🧽 ' + pluriel(r.n, 'case') + ' de route effacée' + (r.n > 1 ? 's' : ''));
  });
  e.querySelectorAll('[data-style]').forEach(x => {
    x.onclick = () => {
      const n = PV.peindreRoutes(PV.casesZone(z), x.dataset.style);
      fait(n ? '🎨 ' + pluriel(n, 'case') + ' en ' + PV.STYLES_ROUTE.find(s => s.id === x.dataset.style).nom.toLowerCase() : '', n ? 'pose' : 'non');
      if (PV.peintureManque) toast(n ? 'Pas assez d\'argent pour tout repeindre' : 'Pas assez d\'argent pour repeindre', 'erreur');
      else if (!n) toast(PV.casesZone(z).some(k => PV.estRoute(k % PV.MAX, (k / PV.MAX) | 0)) ? 'Toutes les routes sont déjà dans ce style' : 'Pas de route à repeindre ici', 'erreur');
    };
  });
  e.querySelectorAll('[data-bat]').forEach(x => {
    x.onclick = () => {
      const r = PV.construireZone(x.dataset.bat, z), nom = PV.DEF[x.dataset.bat].nom.toLowerCase();
      if (r.arbres.length) { PV.marquerArbres(r.arbres); toast('🪓 ' + PV.t(r.arbres.length + (r.arbres.length > 1 ? ' arbres gênaient : marqués pour les bûcherons' : ' arbre gênait : marqué pour les bûcherons')), 'erreur'); }
      if (r.poses) { sousMenu = null; fait('🏗️ ' + r.poses + ' × ' + (PV.langue() === 'fr' ? nom : PV.t(PV.DEF[x.dataset.bat].nom)) + ' ' + PV.t('en construction')); }
      else if (!r.arbres.length) { toast(r.raison || 'Pas de place dans cette zone', 'erreur'); PV.son.jouer('non'); }
    };
  });
}
// bandeau « tu suis » (vehicule, passant, bucheron)
function majSuivi(texte) {
  const e = $('#suivi');
  if (!texte) { e.classList.remove('visible'); return; }
  $('#suivi-texte').innerHTML = 'Tu suis : <b>' + texte + '</b>';
  e.classList.add('visible');
}
function finMode() {
  PV.mode.type = null; PV.mode.id = null; PV.mode.bat = null;
  $('#bandeau').classList.remove('visible');
  $('#btn-demolir').classList.remove('actif');
  $('#btn-construire').classList.remove('actif');
  PV.viderDemolition && PV.viderDemolition();
  fermerZone();
  $('#bandeau-outils').innerHTML = '';
}

// ---------------------------------------------------------------- fiche batiment
let signature = '';
PV.selectionner = b => selectionner(b);          // (tests)
function selectionner(b) {
  if (b !== PV.selection) PV.selectionDepuis = performance.now();
  PV.selection = b || null;
  signature = '';
  $('#info').classList.toggle('visible', !!b);
  if (b) PV.son.jouer('clic');
  majInfo();
}
function majInfo() {
  const b = PV.selection;
  if (!b) return;
  if (PV.etat().bats.indexOf(b) < 0) { selectionner(null); return; }
  const d = PV.DEF[b.id];
  const prixAm = PV.prixAmelioration(b);
  const peut = PV.etat().argent >= prixAm;
  const nbAm = PV.ameliorables(b.id).length;
  const lot = PV.lotPubAmelioration(b), pubPrete = PV.pubAmelPrete();
  const attentePub = pubPrete ? 0 : Math.ceil((PV.etat().pubAmel - Date.now()) / 1000);
  const urgence = PV.feuSur(b) ? 'feu' : PV.panneSur(b) ? 'panne' : PV.inonde(b) ? 'crue' : '';
  const sig = [b.id, b.niv, !!b.chantier, peut, nbAm > 1, PV.tickets(), lot.length, attentePub, urgence, !!b.vider, PV.renfortCorbillards(), PV.renfortPompiers(), !!b.solaireToit].join('|');
  if (sig !== signature) {
    signature = sig;
    const lignes = [];
    lignes.push('<div class="info-tete"><img src="' + PV.apercu(b.id, Math.max(1, b.niv), 64).toDataURL() + '">' +
      '<div><b>' + d.nom + '</b><br><span class="niv">' + (b.niv ? 'Niveau ' + b.niv + ' / ' + PV.nivMax(b) + (b.niv >= PV.nivMax(b) ? ' · maximum' : '') : 'En construction') + '</span></div>' +
      '<button class="fermer" id="info-fermer">✕</button></div>');
    lignes.push('<div class="info-stats" id="info-stats"></div>');
    const btns = [];
    if (urgence === 'feu' || urgence === 'panne') {
      const f = urgence === 'feu';
      lignes.push('<div class="urgence">' + (f ? '🔥 <b>En feu !</b> Le feu grandit tant que les pompiers ne l\'ont pas éteint ; s\'il va au bout, le bâtiment perd un niveau.' : (PV.panneSur(b).cause === 'seisme' ? '🌋 <b>Endommagé par le séisme</b> : il ne fonctionne plus.' : PV.panneSur(b).cause === 'tsunami' ? '🌊 <b>Dévasté par le tsunami</b> : il ne fonctionne plus.' : '🔧 <b>En panne</b> : elle ne produit plus rien.')) + '</div>');
      {
        btns.push('<button class="btn rouge" id="b-secours">' + (f ? '🚒 Éteindre' : '🔧 Réparer') + '<small>' + PV.fmt(PV.prixSecours()) + ' 💰</small></button>');
        btns.push('<button class="btn pub" id="b-secours-pub">📺 ' + (f ? 'Éteindre' : 'Réparer') + '<small>gratuit</small></button>');
        if (f && !PV.renfortPompiers() && PV.etat().bats.some(x => x.id === 'pompiers' && x.niv >= 1)) btns.push('<button class="btn pub" id="b-renfort-pomp">📺 Renfort<small>+2 camions par caserne 10 min</small></button>');
      }
    } else if (urgence === 'crue') lignes.push('<div class="urgence">🌊 <b>Inondé</b> : il reprend quand l\'eau se retire.</div>');
    if (b.chantier) {
      btns.push('<button class="btn pub" id="b-finir">📺 Terminer maintenant</button>');
    } else {
      if (b.niv < PV.nivMax(b) && !PV.evolueSeul(b.id)) {
        const dureeAm = PV.EQ.tempsConstruction(d, b.niv + 1, PV.palier());
        btns.push('<button class="btn vert" id="b-ameliorer"' + (peut || (PV.pubArgentDispo() && prixAm - PV.etat().argent <= Math.max(500, PV.revenuCadeau() * 300)) ? '' : ' disabled') + '>⬆️ Niveau ' + (b.niv + 1) +
          '<small>' + PV.fmt(prixAm) + ' 💰 · ' + PV.duree(dureeAm) + '</small></button>');
        if (PV.tickets() && b.niv >= 1) btns.push('<button class="btn or" id="b-ticket">🎟️ Gratuit<small>' + PV.tickets() + ' ticket' + (PV.tickets() > 1 ? 's' : '') + '</small></button>');
      }
      // une pub : ce batiment et d'autres du meme type ameliores d'un coup, offerts
      if (lot.length) {
        const valeur = lot.reduce((t, x) => t + PV.prixAmelioration(x), 0);
        btns.push('<button class="btn pub offre" id="b-pub-amel"' + (pubPrete ? '' : ' disabled') + '>📺 ' + lot.length + ' amélioration' + (lot.length > 1 ? 's' : '') + ' offerte' + (lot.length > 1 ? 's' : '') +
          '<small>' + (pubPrete ? PV.t('valeur') + ' <s>' + PV.fmt(valeur) + ' 💰</s> → 0 💰' : 'encore ' + PV.dureeReelle(attentePub)) + '</small></button>');
      }
    }
    if (b.id === 'banque' && b.niv >= 1) btns.unshift('<button class="btn bleu" id="b-prets">💳 Prêts</button>');
    if (b.niv >= 1 && PV.toitPossible(b)) btns.push(b.solaireToit ? '<button class="btn" id="b-toit-off" title="Enlever les panneaux solaires du toit">☀️ Panneaux<small>enlever</small></button>'
      : '<button class="btn" id="b-toit" title="Poser des panneaux solaires sur le toit : ' + PV.modulesToit(b) + ' modules, ' + PV.fmt(PV.puissanceToit(b)) + ' MW en plein soleil">☀️ Panneaux<small>' + PV.fmt(PV.prixToit(b)) + ' 💰 · −' + PV.fmt(PV.parHeure(PV.entretienToit(b))) + ' / h</small></button>');
    if (b.id === 'pompiers' && b.niv >= 1 && !PV.renfortPompiers() && !btns.some(x => x.indexOf('b-renfort-pomp') >= 0)) btns.unshift('<button class="btn pub" id="b-renfort-pomp">📺 Renfort<small>+2 camions 10 min</small></button>');
    if (d.funeraire && b.niv >= 1 && !PV.renfortCorbillards()) btns.unshift('<button class="btn pub" id="b-renfort">📺 Renfort<small>+3 corbillards 10 min</small></button>');
    if (b.id === 'cimetiere' && b.niv >= 1) btns.unshift('<button class="btn bleu" id="b-vider">' + (b.vider ? '✕ Arrêter de vider' : '🪦 Vider<small>vers un crématorium</small>') + '</button>');
    if (b.id === 'bucheron' && b.niv >= 1) btns.unshift('<button class="btn bleu" id="b-bois">🪵 Vendre le bois<small id="b-bois-prix"></small></button>');
    // tout ameliorer : tous les batiments de ce type d'un coup
    if (nbAm > 1) btns.push('<button class="btn" id="b-tous" title="Améliorer tous les bâtiments de ce type">⬆️ Tous<small>' + nbAm + ' bâtiments</small></button>');
    { const fu = PV.fusion(b);
      if (fu && fu.ok) btns.unshift('<button class="btn bleu" id="b-fusion"' + (PV.etat().argent >= fu.prix ? '' : ' disabled') + '>🔗 Fusionner<small>' + PV.fmt(fu.prix) + ' 💰</small></button>'); }
    if (b.id !== 'mairie') btns.push('<button class="btn" id="b-deplacer" title="Déplacer ce bâtiment">🔀</button>');
    if (b.id !== 'mairie') btns.push('<button class="btn rouge" id="b-supprimer" title="Supprimer ce bâtiment">🗑️</button>');
    lignes.push('<div class="info-boutons">' + btns.join('') + '</div>');
    $('#info').innerHTML = lignes.join('');
    $('#info-fermer').onclick = () => selectionner(null);
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
    on('b-finir', () => PV.Ads.recompense(ok => { if (ok) { PV.finirChantier(b); toast(PV.langue() !== 'fr' ? '✅ ' + PV.t(d.nom) + ' · ' + PV.t('terminé') : '✅ Chantier terminé : ' + d.nom); signature = ''; } }));
    on('b-fusion', () => {
      const r = PV.fusionner(b);
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      PV.son.jouer('pose'); toast('🔗 ' + PV.t('Fusion lancée') + ' : ' + PV.t(PV.DEF[r.bat.id].nom), 'niveau');
      signature = ''; selectionner(r.bat); maj(true);
    });
    on('b-ameliorer', () => {
      const r = PV.ameliorer(b);
      if (!r.ok && /assez d'argent/.test(r.raison) && proposerArgent(PV.prixAmelioration(b) - PV.etat().argent, () => { const r2 = PV.ameliorer(b); if (r2.ok) { PV.son.jouer('pose'); signature = ''; maj(true); } })) return;
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      PV.son.jouer('pose'); signature = ''; maj(true);
    });
    const secourir = gratuit => {
      const r = PV.secourir(b, gratuit);
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      toast(r.feu ? '🚒 Feu éteint !' : '🔧 Réparée !', 'niveau'); PV.son.jouer('pose'); signature = ''; maj(true);
    };
    on('b-secours', () => secourir(false));
    on('b-secours-pub', () => PV.Ads.recompense(ok => { if (ok) secourir(true); }));
    on('b-renfort-pomp', () => PV.Ads.recompense(ok => {
      if (!ok) return;
      PV.activerRenfortPompiers(); toast('🚒 Renfort : 2 camions de plus dans chaque caserne pendant 10 min', 'niveau');
      signature = ''; maj(true);
    }));
    on('b-ticket', () => {
      const r = PV.ameliorerAvecTicket(b);
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      toast('🎟️ Amélioration offerte !', 'niveau'); PV.son.jouer('rare'); signature = ''; maj(true);
    });
    on('b-pub-amel', () => PV.Ads.recompense(ok => {
      if (!ok) return;
      const r = PV.ameliorerParPub(b);
      toast('📺 ' + r.n + ' amélioration' + (r.n > 1 ? 's' : '') + ' offerte' + (r.n > 1 ? 's' : '') + ' : ' + PV.fmt(r.valeur) + ' 💰 économisés !', 'niveau');
      PV.son.jouer('epique'); signature = ''; maj(true);
    }));
    on('b-supprimer', () => confirmerDemolition(b));
    on('b-deplacer', () => { entrerMode('deplacer'); PV.mode.bat = b; majBandeau(); PV.rafraichirApercu(); });
    on('b-prets', () => ouvrirBanque());
    on('b-toit', () => {
      const r = PV.poserToit(b);
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      toast('☀️ Panneaux posés : jusqu\'à ' + PV.fmt(PV.puissanceToit(b)) + ' MW en plein soleil', 'niveau'); PV.son.jouer('pose'); signature = ''; maj(true);
    });
    on('b-toit-off', () => { PV.enleverToit(b); PV.son.jouer('clic'); signature = ''; maj(true); });
    on('b-renfort', () => PV.Ads.recompense(ok => {
      if (!ok) return;
      PV.activerRenfort(); toast('🚚 Renfort : 3 corbillards de plus par cimetière et crématorium pendant 10 min', 'niveau');
      signature = ''; maj(true);
    }));
    on('b-vider', () => {
      const r = PV.basculerVidage(b);
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      toast(r.vider ? '🪦 Les corbillards emmènent les défunts au crématorium : le cimetière n\'en accepte plus pendant ce temps' : '🪦 Le cimetière accueille de nouveau les défunts');
      PV.son.jouer('clic'); signature = ''; maj(true);
    });
    on('b-bois', () => {
      const r = PV.vendreBois();
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      toast('🪵 ' + r.n + ' bûche' + (r.n > 1 ? 's' : '') + ' vendue' + (r.n > 1 ? 's' : '') + ' : +' + PV.fmt(r.gain) + ' 💰', 'niveau');
      PV.son.jouer('piece'); maj(true);
    });
    on('b-tous', () => {
      const n = PV.ameliorerTous(b.id);
      if (!n) { toast('Pas assez d\'argent pour améliorer', 'erreur'); PV.son.jouer('non'); return; }
      toast('⬆️ ' + n + ' amélioration' + (n > 1 ? 's' : '') + ' lancée' + (n > 1 ? 's' : ''), 'niveau');
      PV.son.jouer('pose'); signature = ''; maj(true);
    });
  }
  // valeurs qui bougent en continu
  const st = PV.stats();
  const s = [];
  if (b.chantier) s.push('⏳ Fin dans <b>' + PV.duree((b.chantier.fin - Date.now()) / 1000) + '</b>' +
    (b.niv ? ' (vers niveau ' + b.chantier.vers + ')' : ''));
  if (d.inc && b.niv) {
    s.push('💰 Rapporte : <b>' + PV.fmt(PV.production(b, st) * PV.SEC_PAR_HEURE) + ' / h</b> <span class="doux">(encaissé tout seul)</span>');
  }
  if (PV.entretien(b) > 0) s.push('🧾 Entretien : <b>−' + PV.fmt(PV.entretien(b) * PV.SEC_PAR_HEURE) + ' / h</b>');
  if (b.id === 'mairie') s.push('🏛️ Dotation de l\'État : <b>+' + PV.fmt(PV.dotation() * PV.SEC_PAR_HEURE) + ' / h</b> <span class="doux">(grandit avec la population)</span>');
  if (d.tourisme && b.niv >= 1) s.push('🗼 Attire des touristes : commerces, loisirs et plages <b>+' + Math.round(d.tourisme * PV.EQ.multAura(b.niv)) + ' %</b> dans toute la ville');
  if (!d.inc && !d.pop && !d.tourisme && b.id !== 'mairie' && b.niv >= 1 && PV.entretien(b) > 0) s.push('<span class="doux">Bâtiment public : il ne rapporte rien, il rend service</span>');
  if (d.inc && b.id !== 'mairie') {
    const seuil = PV.prochainSeuil(b.id), mult = PV.bonusCollection(b.id);
    s.push('🏅 Collection : <b>' + PV.compteFinis(b.id) + '</b>' + (mult > 1 ? ' · production <b>×' + mult + '</b>' : '') +
      (seuil ? ' · à ' + seuil + ' : <b>×' + mult * 2 + '</b>' : ' · <b>maximum</b>'));
  }
  if (b.id === 'banque' && b.niv >= 1) {
    const bq = PV.banque();
    s.push('💳 Prêts : <b>' + PV.etat().prets.length + ' / ' + bq.prets + '</b> · taux <b>' + Math.round(bq.taux * 100) + ' %</b> · jusqu\'à <b>' + PV.fmt(bq.plafond) + ' 💰</b>');
  }
  // ce qui pollue : son activite reelle, la pollution suit
  if (b.niv >= 1 && !b.chantier && PV.emission(b.id)) {
    const u = Math.round(PV.utilisation(b) * 100);
    s.push('🏭 Activité : <b>' + u + ' %</b> · ' + (u >= 100 ? 'pollue à plein' : u <= 0 ? 'à l\'arrêt : ne pollue pas' : 'pollue à ' + u + ' %'));
  }
  if (b.id === 'bucheron' && b.niv >= 1) {
    const c = PV.infoCabane(b.niv), n = PV.stockBois(), marques = PV.arbresMarques().length;
    s.push('🪵 Bois en réserve : <b>' + n + '</b> · <b>' + PV.fmt(PV.prixBois()) + ' 💰</b> la bûche' +
      (PV.compteFinis('scierie') ? ' <span class="doux">(scieries : +' + 25 * PV.compteFinis('scierie') + ' %)</span>' : ''));
    s.push('🪓 Bûcherons : <b>' + c.bucherons + '</b> · <b>' + PV.duree(c.duree) + '</b> par arbre · <b>' + c.charge + '</b> arbres par tournée');
    s.push(marques ? '🎯 Arbres marqués à couper : <b>' + marques + '</b>' : '<span class="alerte">' + (PV.tactile() ? 'Ils ne coupent que les arbres que tu marques : touche un arbre (ou appui long + glisser) pour le faire couper' : 'Ils ne coupent que les arbres que tu marques : clique sur un arbre (ou clic droit + glisser) pour le faire couper') + '</span>');
    const e = document.getElementById('b-bois-prix');
    if (e) e.textContent = n ? '+' + PV.fmt(n * PV.prixBois()) + ' 💰' : 'rien à vendre';
    const bb = document.getElementById('b-bois');
    if (bb) bb.disabled = !n;
  }
  const mp = Math.pow(1.8, Math.max(1, b.niv) - 1);
  if (PV.evolueSeul(b.id) && b.niv >= 1 && !b.chantier) {
    if (b.niv >= PV.nivMax(b)) s.push('⭐ <b>Niveau maximum</b> : son quartier est au top');
    else {
      const ql = PV.qualite(b), seuil = PV.EQ.evolution.seuil[b.niv], ok = ql.q >= seuil, pc = x => Math.round(x * 100) + ' %';
      const larg = x => Math.round(Math.min(1, x) * 100) + '%';
      const manque = [];
      if (ql.acces < 1) manque.push('une route');
      if (ql.services < 0.95) manque.push('électricité, eau, égouts, déchets');
      if (ql.quartier < 0.98) manque.push('un quartier plus agréable (parcs, écoles, santé, moins de pollution)');
      if (ql.rempli < 0.98) manque.push(d.pop ? 'plus d\'habitants' : 'plus d\'employés');
      s.push('<div class="evo"><span>⬆️ Qualité du quartier : <b>' + pc(ql.q) + '</b> · niveau ' + (b.niv + 1) + ' à ' + pc(seuil) + '</span>' +
        '<div class="jauge"><i style="width:' + larg(ql.q) + '"></i><b style="left:' + larg(seuil) + '"></b></div>' +
        (manque.length ? '<span class="doux">Il manque : ' + manque.map(PV.t).join(', ') + '</span>' : '') + '</div>');
    }
  }
  if (d.pop && b.niv >= 1 && b.id !== 'mairie' && !b.chantier) {
    const bh = PV.bonheur(b), h = Math.round(PV.humeur(b)), pts = p => (p > 0 ? '+' : '−') + Math.abs(p);
    const tend = bh.total > h + 2 ? ' <span class="doux">(remonte)</span>' : bh.total < h - 2 ? ' <span class="doux">(se dégrade)</span>' : '';
    s.push('<div class="evo"><span>' + (h >= 40 ? '🙂' : '🙁') + ' Bonheur : <b>' + h + ' / 100</b>' + tend + '</span>' +
      '<div class="jauge-bonheur"><i class="' + (h >= 60 ? 'ok' : h >= 40 ? 'moyen' : 'mal') + '" style="width:' + h + '%"></i><b style="left:' + PV.BONHEUR.depart + '%"></b></div>' +
      '<span class="raisons">' + bh.raisons.map(r => '<span class="' + (r.pts < 0 ? 'neg' : 'pos') + '">' + r.ico + ' ' + r.nom + ' ' + pts(r.pts) + '</span>').join('') + '</span>' +
      (h < PV.BONHEUR.depart ? (PV.villeProtegee() ? '<span class="doux">🛡️ Ils restent : ta ville est protégée jusqu\'à ' + PV.PROTECTION.toLocaleString('fr-FR') + ' habitants</span>' : '<span class="alerte">🚪 Des familles déménagent</span>') : '') + '</div>');
  }
  if (b.niv >= 1 && PV.emission(b.id)) {
    const e = PV.emission(b.id), q = [];
    if (e.air) q.push('🌫️ fumée' + (e.air >= 1.5 ? ' (beaucoup)' : '') + ', poussée par le vent');
    if (e.bruit >= 0.4) q.push('🔊 bruit');
    if (e.eau) q.push('🚱 eau sale' + (b.id === 'rejet' ? ' si les eaux ne sont pas épurées' : ''));
    if (q.length) s.push('<span class="doux">Nuisances : ' + q.join(' · ') + '</span>');
  }
  // incendie en cours : ou en est le feu, ou sont les camions
  const ef = PV.etatFeu && PV.etatFeu(b);
  if (ef) s.push('<span class="alerte">🔥 Feu : <b>' + Math.round(ef.int * 100) + ' %</b></span> · ' +
    (ef.surPlace ? '🚒 <b>' + ef.surPlace + '</b> camion' + (ef.surPlace > 1 ? 's' : '') + ' sur place' + (ef.enRoute ? ' · ' : '') : '') +
    (ef.enRoute ? '🚨 ' + ef.enRoute + ' en route (arrivée dans ≈ ' + PV.duree(ef.eta) + ')' : '') +
    (!ef.surPlace && !ef.enRoute ? (!ef.casernes ? 'aucune caserne en ville' : ef.sansPompiers ? 'les casernes n\'ont pas de pompiers (il leur faut des employés)' :
      ef.occupes ? 'tous les camions sont déjà sur d\'autres feux' : 'aucune route jusqu\'ici') + ' : il aura brûlé dans ≈ ' + PV.duree(ef.reste) : ''));
  if (d.funeraire && b.niv >= 1) {
    const f = d.funeraire;
    if (b.id === 'cimetiere') s.push('🪦 Tombes : <b>' + PV.fmt(b.tombes || 0) + ' / ' + PV.fmt(PV.placesCimetiere(b)) + '</b>' +
      (b.vider ? ' <span class="doux">(en cours de vidage vers le crématorium)</span>' : (b.tombes || 0) >= PV.placesCimetiere(b) ? ' <span class="alerte">plein : vide-le ou construis-en un autre</span>' : ''));
    else s.push('🔥 Salle : <b>' + PV.fmt(b.salle || 0) + ' / ' + PV.fmt(PV.salleCrematorium(b)) + '</b> · incinère ' + PV.fmt(PV.fourParJour(b)) + ' défunts par jour');
    s.push('🚚 Corbillards : <b>' + PV.corbillardsDehors(b) + ' / ' + PV.corbillardsMax(b) + '</b> en route · toute la ville, plus c\'est loin plus c\'est long et cher' + (PV.etat().fraisCorbillards && PV.etat().fraisCorbillards.voyages ? ' (≈ ' + PV.fmt(PV.etat().fraisCorbillards.total / PV.etat().fraisCorbillards.voyages) + ' 💰 le voyage)' : ''));
  }
  if (b.defunts > 0) s.push('<span class="' + (PV.attenteDefunt(b) > PV.ATTENTE_DEFUNT ? 'alerte' : 'doux') + '">🪦 ' + b.defunts + ' défunt' + (b.defunts > 1 ? 's' : '') + ' attend' + (b.defunts > 1 ? 'ent' : '') + ' un corbillard</span>');
  if ((b.id === 'epuration' || b.id === 'traitement') && b.niv >= 1) s.push('<span class="doux">💧 Traite les eaux usées et assainit l\'eau sur ' + PV.rayonEpuration(b) + ' cases autour (un rejet direct, lui, la pollue)</span>');
  if (d.pop && b.niv >= 1) s.push('👥 Habitants : <b>' + Math.floor(b.hab || 0) + ' / ' + Math.round(PV.capacite(b)) + '</b>' +
    ((b.hab || 0) < PV.capacite(b) - 0.5 ? ' <span class="doux">(' + (PV.tropMalheureux(b) ? 'personne ne veut habiter ici' : PV.bilanServices().attrait.total < 0.5 ? 'peu de gens veulent venir' : 'ils arrivent petit à petit') + ')</span>' : ''));
  if (b.solaireToit && b.niv >= 1) s.push('☀️ ' + PV.modulesToit(b) + ' panneaux sur le toit : <b>' + PV.fmt(PV.puissanceToit(b) * PV.facteurSolaire()) + ' / ' + PV.fmt(PV.puissanceToit(b)) + ' MW</b> en ce moment' + (PV.facteurSolaire() < 0.01 ? ' <span class="doux">(nuit)</span>' : ''));
  if ((b.id === 'eolienne' || b.id === 'solaire') && b.niv >= 1) {
    const f = PV.facteurMeteo(b.id);
    s.push('<span class="doux">' + (b.id === 'eolienne' ? '🌬️ Suit le vent (plus fort en hiver) : ' : (f < 0.01 ? '🌙 La nuit : rien · ' : '☀️ Suit le soleil (bien plus en été) : ') ) + Math.round(f * 100) + ' % de sa puissance en ce moment</span>');
  }
  if (d.transport && b.niv >= 1 && PV.CAPACITE_TRANSPORT[b.id]) {
    const c = PV.chargeTransport(b);
    s.push((c.n >= c.cap * 0.95 ? '<span class="alerte">' : '') + '🧍 Voyageurs : <b>' + PV.fmt(c.n) + ' / ' + PV.fmt(c.cap) + '</b> habitants (portée ' + (d.transport.r + b.niv - 1) + ' cases à pied)' + (c.n >= c.cap * 0.95 ? ' : plein, ajoute un arrêt ou monte son niveau</span>' : ''));
    if (d.transport.bus) { const fl = PV.flotteBus(), arr = PV.etat().bats.filter(t => t.id === 'arret_bus' && t.niv >= 1).length; s.push('🚌 Bus de la ville : ' + fl + ' pour ' + arr + ' arrêts' + (fl < arr * 0.8 ? ' <span class="alerte">(pas assez : ils passent moins souvent, un dépôt de plus)</span>' : '')); }
  }
  if (b.id === 'foret' && b.niv >= 1) s.push('🪵 Produit <b>' + PV.fmt(PV.parHeure(PV.boisForet(b))) + ' bûches / h</b>, sans fin : on replante ce qu\'on coupe');
  if (d.service && b.niv >= 1) {
    const m = PV.EQ.services.multNiveau(b.niv);
    s.push('🏭 Fournit : ' + Object.keys(d.service).map(k => { const sv = PV.SERVICES.find(x => x.id === k); return '<b>' + sv.ico + ' ' + PV.fmt(d.service[k] * m) + ' ' + sv.unite + '</b>'; }).join(' · '));
  }
  if (b.niv >= 1) for (const m of PV.manquesBat(b)) s.push('<span class="alerte">' + m.ico + ' ' + m.txt + ' : la ville n\'en produit pas assez</span>');
  if (PV.DEF[b.id].cat === 'habitat' && b.niv >= 1 && PV.tropMalheureux(b)) s.push('<span class="alerte">🙁 Habitants malheureux : ils veulent partir</span>');
  if (!d.sansRoute && b.niv >= 1 && !PV.desservi(b)) s.push('<span class="alerte">⚠️ Plus de route : personne ne peut y venir, il est à l\'arrêt</span>');
  if (d.service && b.niv >= 1 && d.service.eau && !PV.raccorde(b, 'eau')) s.push('<span class="alerte">💧 Pas reliée : pose une canalisation d\'eau jusqu\'à une route</span>');
  if (d.service && b.niv >= 1 && d.service.egouts && !PV.raccorde(b, 'egouts')) s.push('<span class="alerte">🚽 Pas reliée : pose un égout jusqu\'à une route</span>');
  if (d.cote) s.push(PV.auBordEau(b) ? '<span class="doux">Au bord de l\'eau</span>' : '<span class="alerte">🌊 Loin de l\'eau : elle ne fournit rien. Déplace-la au bord de la mer ou sur le fleuve</span>');
  if (d.cote && b.niv >= 1) {
    const nv = PV.voisinsCote(b).length;
    const pc = Math.round((1 - PV.partageCote(b)) * 100);
    if (nv === 1) s.push('<span class="alerte">🌊 Une voisine collée au bord de l\'eau : −' + pc + ' % (elles se partagent l\'eau)</span>');
    else if (nv) s.push('<span class="alerte">🌊 ' + nv + ' voisines collées au bord de l\'eau : −' + pc + ' % (elles se partagent l\'eau)</span>');
    const fu = PV.fusion(b);
    if (fu && fu.ok) s.push('<span class="doux">🔗 Fusion possible avec sa voisine : <b>' + PV.DEF[fu.cible].nom + '</b> <span>niveau ' + fu.niv + ' · ' + PV.fmt(fu.avant) + ' → ' + PV.fmt(fu.apres) + '</span></span>');
    else if (fu) s.push('<span class="doux">🔗 ' + fu.raison + '</span>');
  }
  if (d.sansRoute) s.push(d.service && d.service.elec && b.niv >= 1 && !PV.raccordeElec(b)
    ? '<span class="alerte">⚡ Non raccordée : relie-la à une route ou à une ligne électrique (outil Routes)</span>'
    : '<span class="doux">Pas besoin de route</span>');
  if (d.conso && b.niv >= 1) s.push('🔌 Consomme : ' + Object.keys(d.conso).map(k => PV.SERVICES.find(x => x.id === k).ico + ' ' + PV.fmt(d.conso[k] * PV.EQ.services.multNiveau(b.niv))).join(' · '));
  if (d.combustible && b.niv >= 1) {
    const stock = d.combustible.res === 'bois' ? PV.stockBois() : PV.stockMinerai('charbon');
    s.push('🔥 Combustible : ' + (d.combustible.res === 'bois' ? '🪵 bois' : '⚫ charbon') + ' · ' + (stock > 1 ? 'pris dans ta réserve (' + Math.floor(stock) + ')' : '<span class="alerte">acheté (réserve vide)</span>'));
  }
  if (d.stockage && b.niv >= 1) {
    const max = d.stockage * PV.EQ.services.multNiveau(b.niv), p = Math.min(1, (b.rempli || 0) / max);
    s.push('🗑️ Remplie à <b>' + Math.round(p * 100) + ' %</b>' + (p >= 1 ? ' <span class="alerte">pleine : construis un incinérateur ou une autre décharge</span>' : ''));
  }
  if (d.gisement && b.niv >= 1) {
    const m = PV.mineraiDe(b), mi = PV.MINERAIS.find(x => x.id === m);
    s.push(mi ? '⛏️ Extrait : <b>' + mi.ico + ' ' + mi.nom + '</b> · ' + PV.fmt(PV.EQ.mine * PV.EQ.multNiveau(b.niv) * PV.SEC_PAR_HEURE) + ' / h · réserve ' + Math.floor(PV.stockMinerai(m)) : '⛏️ Pas de gisement ici');
  }
  if (d.jobs) s.push('💼 Emplois : <b>' + Math.round(d.jobs * mp) + '</b>' + (st.eff < 1 ? ' <span class="alerte">(manque d\'habitants : ' + Math.round(st.eff * 100) + ' %)</span>' : ''));
  const recu = PV.aura(b);
  if (recu) s.push((recu > 0 ? '✨' : '⚠️') + ' Bonus du quartier : <b>' + pct(recu) + '</b>');
  if (d.transport && b.niv >= 1) {
    if (d.transport.bus && !PV.busEnService()) s.push('<span class="alerte">🚌 Aucun bus ne passe : construis un dépôt de bus</span>');
    else s.push('🚌 Les habitations à <b>' + (d.transport.r + b.niv - 1) + '</b> ' + PV.t(d.transport.bus ? 'cases vont au travail en bus' : b.id === 'metro' ? 'cases vont au travail en métro' : 'cases vont au travail en train') +
      ' : trajet <b>−' + Math.round((1 - d.transport.f) * 100) + ' %</b>');
  }
  if (b.id === 'pompiers' && b.niv >= 1) s.push('🚒 Camions : <b>' + PV.camionsDehors(b) + ' / ' + PV.camionsCaserne(b) + '</b> en intervention' +
    (PV.camionsCaserne(b) < PV.camionsMax(b) ? ' <span class="doux">(' + PV.camionsMax(b) + ' avec assez de pompiers)</span>' : '') +
    ' · ils vont partout : un trajet long, un bouchon ou un accident les retarde, et le feu grandit pendant ce temps');
  if (b.id === 'depot_bus' && b.niv >= 1) s.push('🚌 Bus en ligne : <b>' + Math.min(14, 1 + Math.ceil(PV.compteFinis('arret_bus') * 0.8)) + '</b> · ils s\'arrêtent à chaque arrêt de bus');
  if (d.aura) {
    const cats = d.aura.cats.length > 4 ? 'tous les bâtiments' : d.aura.cats.map(c => { const n = PV.CATS.find(x => x.id === c).nom; return PV.langue() === 'fr' ? n.toLowerCase() : PV.t(n); }).join(', ');
    s.push('📡 Zone : <b>' + pct(d.aura.pct * PV.EQ.multAura(Math.max(1, b.niv))) + '</b> ' + PV.t('aux') + ' ' + cats + ' ' + PV.t('(rayon ' + d.aura.r + ')'));
  }
  const e = $('#info-stats');
  if (e) e.innerHTML = s.join('<br>');
}

function confirmerDemolition(b) {
  const d = PV.DEF[b.id];
  if (b.id === 'mairie') { toast('La mairie ne se démolit pas', 'erreur'); return; }
  modal('<h2>' + (PV.langue() === 'fr' ? 'Supprimer « ' + d.nom + ' » ?' : PV.t('Supprimer') + ' ' + PV.t(d.nom) + ' ?') + '</h2><p>Tu récupères <b>' + PV.fmt(b.invest * 0.5) + ' 💰</b> (la moitié de ce que tu as investi). La route reste en place.</p>', [
    { txt: 'Annuler' },
    { txt: '🗑️ Supprimer', cls: 'rouge', action: () => {
      const r = PV.demolir(b);
      if (r.ok) { toast('+' + PV.fmt(r.rendu) + ' 💰 récupérés'); PV.son.jouer('pose'); selectionner(null); maj(true); }
    } }
  ]);
}

// ---------------------------------------------------------------- croissance
// habitants gagnes (ou perdus) par heure en ville, mesures sur les 6 dernieres heures
const signe = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + taux(Math.abs(v));
const taux = v => v >= 10 ? PV.fmt(v) : (Math.round(v * 10) / 10).toString().replace('.', PV.sepDecimal());
let releves = [];
function noterCroissance(pop) {
  const h = (PV.etat().horloge || 0) / 60, der = releves[releves.length - 1];
  if (der && h < der.h) releves = [];                        // nouvelle partie
  if (!der || h - der.h >= 0.25) releves.push({ h, pop });
  while (releves.length > 2 && h - releves[1].h >= 6) releves.shift();
  releves.dernier = { h, pop };
}
PV.croissance = function () {
  const a = releves[0], b = releves.dernier;
  if (!a || !b || b.h - a.h < 0.5) return 0;
  return (b.pop - a.pop) / (b.h - a.h);
};
// ---------------------------------------------------------------- barre du haut
let alerteDeficit = false, heritageAnnonce = false;
function maj(force) {
  const S = PV.etat(), st = PV.stats();
  ecrire($('#argent'), PV.fmt(S.argent));
  // solde net : revenus moins entretien et remboursements
  const net = PV.parHeure(PV.soldeNet()), revenus = PV.revenuTotal(), depenses = PV.depenses();
  const rev = $('#revenu');
  ecrire(rev, (net >= 0 ? '+' : '−') + PV.fmt(Math.abs(net)) + ' / h');
  classe(rev, 'negatif', net < 0);
  titre(rev.parentNode.parentNode, 'Revenus : +' + PV.fmt(PV.parHeure(revenus)) + ' / h\nEntretien : −' +
    PV.fmt(PV.parHeure(depenses)) + ' / h' + (S.prets.length ? '\nPrêts : −' + PV.fmt(PV.parHeure(PV.remboursements())) + ' / h' : '') + '\n(par heure en ville)');
  noterCroissance(st.pop);
  const cr = PV.croissance();
  ecrire($('#croissance'), signe(cr) + ' / h');
  { const c = cr < 0 ? 'negatif' : cr > 0 ? 'positif' : '', e = $('#croissance'); if (e.className !== c) e.className = c; }
  classe($('#argent'), 'negatif', S.argent < 0);
  if (S.argent < 0 && !alerteDeficit) { alerteDeficit = true; toast('⚠️ Caisse dans le rouge : réduis les dépenses ou emprunte à la banque', 'erreur'); }
  if (S.argent >= 0) alerteDeficit = false;
  ecrire($('#pop'), PV.fmt(st.pop) + (st.capacite > st.pop ? ' / ' + PV.fmt(st.capacite) : ''));
  majHudServices();
  majHudBonheur();
  avertirProtection(st);
  const cal = PV.calendrier();
  ecrire($('#heure'), cal.heure + ':' + String(cal.minute).padStart(2, '0'));
  ecrire($('#date'), PV.texteDate(cal));
  if ($('#gestion-fond')) majGestion();
  ecrire($('#emplois'), PV.fmt(st.jobs));
  classe($('#pop-bloc'), 'alerte', st.eff < 1);
  titre($('#pop-bloc'), st.eff < 1 ? 'Pas assez d\'habitants : les commerces et l\'industrie tournent à ' + Math.round(st.eff * 100) + ' %' : 'Habitants / emplois');
  const nb = PV.stockBois(), cabane = S.bats.find(b => b.id === 'bucheron' && b.niv >= 1);
  { const v = nb > 0 || cabane ? '' : 'none'; if ($('#bois-bloc').style.display !== v) $('#bois-bloc').style.display = v; }
  ecrire($('#bois'), PV.fmt(nb));
  $('#bois-bloc').onclick = () => { if (cabane) selectionner(cabane); };
  ecrire($('#niveau'), S.niveau);
  const etoiles = PV.heritage().etoiles;
  // (nom du palier traduit a part : « Mégalopole II » -> « Megalopolis II »)
  const np = PV.nomPalier(PV.palier()), mp = np.match(/^(.*?)( [IVXLCDM]+)?$/), npT = PV.langue() === 'fr' ? np : PV.t(mp[1]) + (mp[2] || '');
  const nomComplet = (S.nom ? S.nom + ' · ' : '') + npT + (etoiles ? ' · ⭐' + etoiles : '');
  ecrire($('#palier'), innerWidth < 1200 ? npT + (etoiles ? ' · ⭐' + etoiles : '') : nomComplet);
  titre($('#palier'), nomComplet);
  if (PV.heritageDispo() && !heritageAnnonce && PV.pause === false) { heritageAnnonce = true; toast('🌟 Héritage disponible : fonde une nouvelle ville plus riche (Options)', 'niveau'); }
  const xpP = PV.xpDansPalier(), xpT = PV.xpPalier(PV.palier());
  { const w = Math.min(100, xpP / xpT * 100).toFixed(1) + '%'; if ($('#xp').style.width !== w) $('#xp').style.width = w; }
  ecrire($('#prochain'), PV.fmt(xpP) + ' / ' + PV.fmt(xpT) + ' XP → ' + PV.nomPalier(PV.palier() + 1));
  // bonus
  const boost = $('#btn-boost');
  classe(boost, 'actif', PV.boostActif());
  ecrire(boost.querySelector('small'), PV.boostActif() ? PV.duree((S.boostFin - Date.now()) / 1000) : PV.duree(300));
  // fete en cours : combien de surprises a trouver, turbo restant
  const fe = PV.feteEnCours(), tu = PV.turboFete(), n = PV.surprises().length;
  classe($('#fete'), 'visible', !!(fe || tu || n));
  if (fe || tu || n) {
    $('#fete-texte').textContent = (fe ? (PV.langue() === 'fr' ? fe.ico + ' ' + fe.nom + ' : ' + (n ? n + ' ' + (n > 1 ? fe.objets : fe.objet) + ' à trouver' : 'la prochaine surprise arrive…')
      : fe.ico + ' ' + PV.t(fe.nom) + ': ' + (n ? n + ' ' + PV.t(n > 1 ? fe.objets : fe.objet) + ' · ' + PV.t('à trouver') : PV.t('la prochaine surprise arrive…'))) : n ? '🎁 Un cadeau à attraper' : '') +
      (tu ? (fe || n ? ' · ' : '') + '🚀 revenus ×' + tu.mult + ' ' + PV.duree(tu.reste) : '');
    $('#fete-voir').style.display = n ? '' : 'none';
  }
  const coffre = $('#btn-coffre');
  const pret = PV.coffrePret();
  const cn = PV.cartesNiveau();
  classe(coffre, 'pret', pret || cn > 0);
  ecrire(coffre.querySelector('small'), cn ? '🎁 ×' + cn : pret ? 'Prêt !' : PV.dureeReelle((S.coffre - Date.now()) / 1000));
  if ($('#menu').classList.contains('ouvert')) majMenu();
  majInfo();
  majZone();
  majObjectifs();
  majLegende();
}

// ---------------------------------------------------------------- objectifs
// Suivi toujours visible en haut a gauche : il y a toujours une prochaine
// chose a faire, et une recompense a aller chercher.
// Discret par defaut : une seule ligne avec l'objectif le plus utile (une
// recompense a prendre d'abord, sinon le plus avance). La liste complete ne
// s'ouvre qu'a la demande (clic sur la ligne ou sur le bouton 🎯).
let sigObj = '', listeOuverte = false;
function ligneObj(o, i, complet) {
  const p = PV.progresObj(o), fini = p >= 1;
  const droite = fini
    ? '<button class="btn vert obj-prendre" data-i="' + i + '">🎁 ' + PV.fmt(o.argent) + '</button>'
    : '<span class="obj-compte">' + PV.fmt(PV.valeurObj(o)) + '/' + PV.fmt(o.cible) + '</span>';
  return '<div class="obj' + (fini ? ' fini' : '') + '"><span class="ico">' + PV.iconeObj(o) + '</span>' +
    '<div class="obj-corps"><div class="obj-texte">' + PV.libelleObj(o) + '</div>' +
    (fini ? '' : '<div class="obj-barre"><div style="width:' + Math.round(p * 100) + '%"></div></div>') +
    (complet && !fini ? '<div class="obj-gain">Récompense : ' + PV.fmt(o.argent) + ' 💰</div>' : '') +
    '</div>' + droite + '</div>';
}
// Rien d'affiche en permanence sur la carte : les objectifs vivent dans le
// bouton 🎯 (pastille + petit message quand l'un d'eux est atteint).
let dejaAnnonces = new Set();
function majObjectifs() {
  const liste = PV.objectifs();
  const finis = PV.nbObjFinis() + (PV.coffreDefisDispo() ? 1 : 0);
  const pastille = $('#btn-objectifs .pastille');
  pastille.textContent = finis;
  pastille.style.display = finis ? '' : 'none';
  $('#btn-objectifs').classList.toggle('actif', listeOuverte);
  $('#btn-objectifs small').textContent = finis ? 'à récupérer' : PV.fmt(PV.valeurObj(liste[0])) + '/' + PV.fmt(liste[0].cible);
  // un objectif vient d'etre atteint : on le signale une seule fois
  for (const o of liste) {
    const cle = o.type + o.cible + (o.id || '');
    if (PV.progresObj(o) >= 1 && !dejaAnnonces.has(cle)) {
      dejaAnnonces.add(cle);
      if (PV.pause === false) toast('🎯 Objectif atteint : ' + PV.libelleObj(o) + ' — récompense dans 🎯', 'niveau');
    }
  }
  const zone = $('#objectifs');
  zone.style.display = listeOuverte ? '' : 'none';
  document.body.classList.toggle('obj-ouverts', listeOuverte);
  if (!listeOuverte) { sigObj = ''; return; }
  const defis = PV.defis();
  PV.verifierSucces();
  const sig = liste.map(o => o.type + o.cible + (o.id || '') + ':' + PV.valeurObj(o)).join('|') + '#' + defis.map(d => d.n).join(',') + PV.coffreDefisDispo() + PV.sigPanneauRetention() + '#' + PV.nbSucces();
  if (sig === sigObj) return;
  sigObj = sig;
  zone.innerHTML = '<div class="obj-titre">🎯 Objectifs<button class="fermer" id="obj-fermer">✕</button></div>' +
    liste.map((o, i) => ligneObj(o, i, true)).join('') +
    '<div class="obj-titre defis-titre">📅 Défis du jour' + (PV.serieDefis() ? '<small>🔥 série : ' + PV.serieDefis() + ' j</small>' : '') + '</div>' +
    defis.map(d => {
      const p = Math.min(1, d.n / d.cible), fini = p >= 1;
      return '<div class="obj' + (fini ? ' fini' : '') + '"><span class="ico">' + PV.iconeDefi(d) + '</span><div class="obj-corps"><div class="obj-texte">' + PV.texteDefi(d) + '</div>' +
        (fini ? '' : '<div class="obj-barre"><div style="width:' + Math.round(p * 100) + '%"></div></div>') + '</div>' +
        (fini ? '<span class="obj-compte">✅</span>' : '<span class="obj-compte">' + PV.fmt(Math.floor(d.n)) + '/' + PV.fmt(d.cible) + '</span>') + '</div>';
    }).join('') +
    (PV.coffreDefisDispo() ? '<button class="btn vert obj-coffre" id="obj-coffre">🎁 Coffre du jour<small>' + PV.cartesCoffreDefis() + ' cartes</small></button>'
      : PV.defisFinis() ? '<div class="obj-gain">Coffre du jour ouvert · reviens demain pour la suite de ta série</div>'
      : '<div class="obj-gain">Les trois défis réussis ouvrent le coffre du jour (' + PV.cartesCoffreDefis() + ' cartes)</div>') +
    '<button class="btn obj-trophees" id="obj-trophees">🏆 Trophées ' + PV.nbSucces() + ' / ' + PV.SUCCES.length + '<small>+' + PV.nbSucces() + ' % de revenus</small></button>' +
    PV.htmlPanneauRetention();
  PV.brancherPanneauRetention(zone, () => { sigObj = ''; maj(true); });
  const tr = $('#obj-trophees');
  if (tr) tr.onclick = e => { e.stopPropagation(); PV.son.jouer('clic'); ouvrirTrophees(); };
  const cd = $('#obj-coffre');
  if (cd) cd.onclick = e => { e.stopPropagation(); const c = PV.prendreCoffreDefis(); if (c) { ouvrirPack(c, PV.t('Coffre du jour')); sigObj = ''; } };
  for (const b of zone.querySelectorAll('.obj-prendre')) b.onclick = e => {
    e.stopPropagation();
    const o = PV.recupererObj(+b.dataset.i);
    if (!o) return;
    toast('🎯 ' + PV.t('Objectif réussi !') + ' +' + PV.fmt(o.argent) + ' 💰 · +' + PV.fmt(o.xp) + ' XP', 'niveau');
    PV.son.jouer('palier');
    sigObj = ''; maj(true);
  };
  const f = $('#obj-fermer');
  if (f) f.onclick = e => { e.stopPropagation(); basculerObjectifs(false); };
}
// la vitrine des trophees : obtenus en couleur, les autres avec leur progression
function ouvrirTrophees() {
  PV.verifierSucces();
  modal('<h2>🏆 Trophées</h2><p class="doux">Chaque trophée donne <b>+1 % de revenus</b> pour toujours, même après un héritage.</p><div class="trophees">' +
    PV.SUCCES.map(t => {
      const ok = PV.succesObtenu(t.id), p = PV.progresSucces(t);
      return '<div class="trophee' + (ok ? ' obtenu' : '') + '"><span class="ico">' + (ok ? t.ico : '🔒') + '</span><div><b>' + t.nom + '</b><small>' + (typeof t.txt === 'function' ? t.txt() : t.txt) + '</small>' +
        (ok ? '' : '<div class="obj-barre"><div style="width:' + Math.round(p * 100) + '%"></div></div>') + '</div></div>';
    }).join('') + '</div>', [{ txt: 'Fermer' }]);
}
function basculerObjectifs(v) {
  listeOuverte = v === undefined ? !listeOuverte : v;
  if (listeOuverte && $('#menu').classList.contains('ouvert')) ouvrirMenu(false);
  // (les objectifs passent devant : la fiche et le panneau de zone se ferment, ils restaient dessous)
  if (listeOuverte) { if (PV.selection) selectionner(null); if (PV.zoneActive) fermerZone(); if (PV.mode && PV.mode.type) finMode(); }   // (et l'outil en cours : son bandeau serait cache)
  sigObj = '';
  PV.son.jouer('clic');
  majObjectifs();
}

// ---------------------------------------------------------------- recompense du jour
function recompenseDuJour(suite) {
  const r = PV.recompenseDuJour();
  if (!r) { if (suite) suite(); return; }
  const cases = Array.from({ length: PV.JOURS_RECOMPENSE }, (_, k) => {
    const j = k + 1;
    return '<div class="jour' + (j < r.jour ? ' pris' : j === r.jour ? ' aujourdhui' : '') + '"><small>Jour ' + j + '</small>' +
      '<span>' + (j < r.jour ? '✅' : j === PV.JOURS_RECOMPENSE ? '💎' : '🎁') + '</span></div>';
  }).join('');
  modal('<h2>🎁 Récompense du jour</h2><p>Reviens chaque jour : la récompense grossit jusqu\'au <b>jour ' + PV.JOURS_RECOMPENSE + '</b>. Si tu manques un jour, la série repart à zéro.</p>' +
    '<div class="jours">' + cases + '</div>' +
    '<p class="prix-terrain">+' + PV.fmt(r.argent) + ' 💰</p><p class="doux">🔥 Série : ' + r.serie + ' jour' + (r.serie > 1 ? 's' : '') + ' d\'affilée · revenus +' + Math.min(PV.SERIE_MAX, r.serie) + ' %' +
    (r.serie < PV.SERIE_MAX ? ' (demain : +' + (r.serie + 1) + ' %)' : ' (maximum)') + '</p>', [
    { txt: 'Récupérer', cls: 'vert', action: () => { PV.prendreRecompenseDuJour(1); PV.son.jouer('palier'); maj(true); if (suite) suite(); } },
    { txt: '📺 Récupérer ×2', cls: 'pub', action: () => PV.Ads.recompense(ok => {
      PV.prendreRecompenseDuJour(ok ? 2 : 1); PV.son.jouer('palier'); maj(true); if (suite) suite();
    }) }
  ]);
}

// ---------------------------------------------------------------- ecran titre
// Le jeu attend sur l'ecran titre (la ville vit derriere, mais le temps du jeu
// est en pause) ; "Jouer" lance la partie, puis l'accueil et le cadeau du jour.
let debutTitre = 0;
function passerTitre() {
  $('#titre').style.display = 'none';
  document.body.classList.remove('sur-titre');
  PV.pause = false;
  PV.decalerTemps(Date.now() - debutTitre);
}
// (auto : lance tout seul au chargement, sans ecran titre. Les navigateurs ne laissent
// demarrer la musique qu'apres un geste du joueur : elle attend le premier appui)
function jouer(auto) {
  passerTitre();
  PV.Ads.jeuDemarre();
  PV.mesure('jouer');
  if (auto === true) document.addEventListener('pointerdown', () => PV.musique.demarrer(), { once: true });
  else { PV.son.jouer('clic'); PV.musique.demarrer(); }
  // (une ville sans nom : elle s'appelle Skyline Rise, on la renomme dans les Options)
  if (!PV.etat().nom) { PV.etat().nom = 'Skyline Rise'; PV.sauver(); maj(true); }
  PV.absence = 0; recompenseDuJour();
}
// renommer sa ville (Options) : un nom choisi quand on en a envie, jamais impose au debut
function renommerVille() {
  let nomSaisi = PV.etat().nom || '';
  modal('<h2>✏️ Nom de ta ville</h2><input id="nom-ville" class="champ-texte" maxlength="24" placeholder="Skyline Rise" autocomplete="off">', [
    { txt: 'Annuler' },
    { txt: 'Valider', cls: 'vert', action: () => { PV.etat().nom = nommer(nomSaisi); PV.sauver(); maj(true); toast('✏️ ' + PV.etat().nom); } }
  ]);
  const cs = document.querySelectorAll('#nom-ville'), c = cs[cs.length - 1];
  if (!c) return;
  c.value = nomSaisi;
  c.oninput = () => { nomSaisi = c.value; };
  c.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); nomSaisi = c.value; c.closest('.modal').querySelector('.btn.vert').click(); } };
  setTimeout(() => { if (c.isConnected) { c.focus(); c.select(); } }, 50);
}
function qualiteChoisie() {
  try { return localStorage.getItem('pv_qualite') || 'auto'; } catch (e) { return 'auto'; }
}
// qualite graphique (rendu 3D) : un curseur basse -> haute (souris ou fleches),
// et a cote un bouton Auto qui s'adapte tout seul a la puissance de la machine
const NIVEAUX_GRAPHISMES = ['basse', 'moyenne', 'haute'];
const NOMS_GRAPHISMES = { basse: 'Basse', moyenne: 'Moyenne', haute: 'Haute' };
function reglageGraphismes() {
  const q = qualiteChoisie(), i = Math.max(0, NIVEAUX_GRAPHISMES.indexOf(q === 'auto' ? 'haute' : q));
  return '<div class="reglage-graph"><span>🖥️ Graphismes</span>' +
    '<input type="range" id="graph-curseur" min="0" max="2" step="1" value="' + i + '">' +
    '<b id="graph-nom">' + NOMS_GRAPHISMES[NIVEAUX_GRAPHISMES[i]] + '</b>' +
    '<button class="btn mini' + (q === 'auto' ? ' vert' : '') + '" id="graph-auto">Auto</button></div>';
}
function brancherGraphismes() {
  const cur = $('#graph-curseur'), auto = $('#graph-auto'), nom = $('#graph-nom');
  const choisir = v => {
    try { localStorage.setItem('pv_qualite', v); } catch (e) { }
    PV.appliquerQualite();
    auto.classList.toggle('vert', v === 'auto');
    cur.classList.toggle('en-auto', v === 'auto');
  };
  cur.classList.toggle('en-auto', qualiteChoisie() === 'auto');
  cur.oninput = () => { nom.textContent = NOMS_GRAPHISMES[NIVEAUX_GRAPHISMES[+cur.value]]; choisir(NIVEAUX_GRAPHISMES[+cur.value]); };
  auto.onclick = () => {
    if (qualiteChoisie() === 'auto') { choisir(NIVEAUX_GRAPHISMES[+cur.value]); return; }
    cur.value = 2; nom.textContent = NOMS_GRAPHISMES.haute; choisir('auto');
    toast('🖥️ Graphismes : automatique');
  };
}
const nommer = v => (v || '').replace(/[<>&\x22]/g, '').trim().slice(0, 24) || 'Skyline Rise';

// langue : la page se recharge dans la nouvelle langue (la ville est sauvegardee)
function choisirLangue() {
  modal('<h2>🌐 Langue</h2>', PV.LANGUES.map(([c, nom]) => ({ txt: nom + (c === PV.langue() ? ' ✓' : ''), cls: c === PV.langue() ? 'vert' : '', action: () => { if (c !== PV.langue()) PV.choisirLangue(c); } }))
    .concat([{ txt: 'Fermer' }]));
}
// ---------------------------------------------------------------- evenements du jeu
PV.notifier = function (type, v) {
  if (type === 'niveau') {
    PV.son.jouer('niveau');
    annonceNiveau(v);
    // la pub de fin de niveau, une fois la fete passee
    setTimeout(() => { if (!PV.pause) PV.Ads.finNiveau(); }, 1500);
  } else if (type === 'palier') {
    PV.son.jouer('palier');
    for (const k in apercus) delete apercus[k];
    const terrain = PV.prixTerrain();
    PV.gagner(terrain, true);
    confettis();
    PV.Ads.momentFort();
    PV.mesure('palier_' + v);
    // (nom du palier traduit a part : « Mégalopole II » -> « Megalopolis II »)
    const npv = PV.nomPalier(v), rom = (npv.match(/ [IVXLCDM]+$/) || [''])[0];
    modal('<div class="grand-emoji">🏙️</div><h2>' + (PV.langue() === 'fr' ? 'Ta ville devient : ' + npv + ' !' : PV.t('Ta ville devient :') + ' ' + PV.t(npv.slice(0, npv.length - rom.length)) + rom + '!') + '</h2>' +
      '<ul class="gains">' + gainsPalier(v).map(t => '<li>' + t + '</li>').join('') +
      '<li>🏞️ La région t\'offre de quoi acheter un terrain : <b>+' + PV.fmt(terrain) + ' 💰</b></li></ul>' +
      '<p class="doux">Prochain jalon : <b>' + PV.nomPalier(v + 1) + '</b> au niveau ' + ((v + 1) * PV.NIVEAUX_PAR_PALIER + 1) + '</p>',
      [{ txt: '📺 Cadeau ×3', cls: 'pub', action: () => PV.Ads.recompense(ok => {
        if (ok) { PV.gagner(terrain * 2, true); toast('🏞️ Cadeau de la région triplé : +' + PV.fmt(terrain * 2) + ' 💰', 'niveau'); PV.son.jouer('piece'); maj(true); }
      }) },
      { txt: 'Super !', cls: 'vert', action: () => PV.Ads.finNiveau() }]);
    PV.invaliderAuras();
  } else if (type === 'collection') {
    PV.son.jouer('palier');
    toast('🏅 ' + v.seuil + ' × ' + (PV.langue() === 'fr' ? PV.DEF[v.id].nom + ' : production ×' : PV.t(PV.DEF[v.id].nom) + ': ' + PV.t('production') + ' ×') + String(v.mult).replace('.', PV.sepDecimal()) + (PV.langue() === 'fr' ? ' !' : '!'), 'niveau');
  } else if (type === 'chantier') {
    if (PV.selection === v) signature = '';
  } else if (type === 'regression') {
    if (v.indexOf(PV.selection) >= 0) signature = '';
    if (PV.langue() !== 'fr') toast('⬇️ ' + (v.length > 1 ? PV.t(v.length + ' bâtiments ont perdu un niveau') : PV.t(PV.DEF[v[0].id].nom) + ' → ' + PV.t('niveau ' + v[0].niv)) + ': ' + PV.t('quartier trop dégradé (taxes, services…)'), 'erreur');
    else toast('⬇️ ' + (v.length > 1 ? v.length + ' bâtiments ont perdu un niveau' : PV.DEF[v[0].id].nom + ' redescend au niveau ' + v[0].niv) + ' : quartier trop dégradé (taxes, services…)', 'erreur');
  } else if (type === 'catastrophe') {
    PV.son.jouer('non');
    if (v.type === 'feu') toast((v.propage ? '🔥 Le feu se propage : ' : '🔥 Incendie : ') + PV.DEF[v.b.id].nom + (v.pompiers ? ' — les pompiers partent de la caserne !' : ' — aucun pompier disponible : clique dessus pour l\'éteindre'), 'erreur');
    else if (v.type === 'panne') toast('🔧 ' + PV.t('Panne :') + ' ' + PV.t(PV.DEF[v.b.id].nom) + ' ' + PV.t('ne produit plus — clique dessus pour la réparer'), 'erreur');   // (nom traduit a part)
    else if (v.type === 'foret') toast('🔥 Feu de forêt !' + (v.pompiers ? ' Les pompiers arrivent.' : ' Aucune caserne en ville : il va se propager…'), 'erreur');
    else if (v.type === 'seisme') toast('🌋 ' + PV.t('Tremblement de terre !') + ' ' + PV.t(v.n ? v.n + (v.n > 1 ? ' bâtiments endommagés — clique dessus pour réparer' : ' bâtiment endommagé — clique dessus pour réparer') : 'Pas de dégâts, ouf !'), 'erreur');
    else if (v.type === 'tsunami') toast('🌊 Tsunami ! ' + PV.t(v.n ? v.n + (v.n > 1 ? ' bâtiments du bord de mer endommagés' : ' bâtiment du bord de mer endommagé') : 'La vague n’a touché aucun bâtiment'), 'erreur');
    else toast('🌊 Crue du fleuve : les bâtiments des berges sont inondés pendant ' + PV.dureeReelle(120), 'erreur');
    if (v.b && PV.selection === v.b) signature = '';
    else if (v.n) signature = '';
  } else if (type === 'catastropheFin') {
    if (v.type === 'foret') { toast('🌲 ' + PV.t(v.n ? 'Le feu de forêt est éteint : ' + v.n + (v.n > 1 ? ' arbres brûlés (ils repousseront)' : ' arbre brûlé (il repoussera)') : 'Le feu de forêt est éteint'), 'niveau'); return; }
    if (PV.selection === v.b) signature = '';
    if (v.type === 'feu') toast(PV.langue() !== 'fr' ? (v.ok ? '🚒 ' + PV.t('Les pompiers ont éteint le feu :') + ' ' + PV.t(PV.DEF[v.b.id].nom) : '🔥 ' + PV.t(PV.DEF[v.b.id].nom) + ': ' + PV.t('a brûlé et redescend d\'un niveau')) : v.ok ? '🚒 Les pompiers ont éteint le feu : ' + PV.DEF[v.b.id].nom : '🔥 ' + PV.DEF[v.b.id].nom + ' a brûlé et redescend d\'un niveau', v.ok ? 'niveau' : 'erreur');
    else toast('🔧 ' + PV.t(v.cause ? 'Remis en état' : 'Réparé') + ' : ' + PV.t(PV.DEF[v.b.id].nom), 'niveau');
  } else if (type === 'defunts') {
    toast(v === 'aucun' ? '🪦 Des défunts attendent chez eux : construis un cimetière (menu Services)'
      : v === 'plein' ? '🪦 Les cimetières sont pleins : construis-en un autre, ou un crématorium pour les vider'
      : '🪦 Des défunts attendent : tous les corbillards sont pris (un autre cimetière, ou un niveau de plus pour en avoir davantage)', 'erreur');
  } else if (type === 'cimetiereVide') {
    toast('🪦 Cimetière vidé : il accueille de nouveau les défunts', 'niveau');
  } else if (type === 'degats') {
    // la facture des degats ; dans le rouge : on propose d'emprunter
    const S = PV.etat(), rouge = S.argent < 0, nom = { seisme: 'du séisme', tsunami: 'du tsunami', foret: 'du feu de forêt' }[v.cause];
    modal('<div class="grand-emoji">🧾</div><h2>Facture des dégâts</h2><p>Remise en état après les dégâts ' + nom + ' : <b>' + PV.fmt(v.du) + ' 💰</b>.</p>' +
      (rouge ? '<p class="urgence">La caisse est dans le rouge : emprunte à la banque pour tenir le coup.</p>' : ''),
      [{ txt: rouge && PV.banque() ? '🏦 Emprunter' : 'Compris', cls: rouge ? 'rouge' : 'vert', action: () => { if (rouge && PV.banque()) setTimeout(ouvrirBanque, 50); } },
       { txt: '📺 La région paie la moitié', cls: 'pub', action: () => PV.Ads.recompense(ok => {
         if (!ok) return;
         PV.gagner(Math.round(v.du / 2), true); PV.son.jouer('piece');
         toast('🏛️ La région rembourse +' + PV.fmt(Math.round(v.du / 2)) + ' 💰', 'niveau'); maj(true);
       }) }].concat(PV.catastrophes().pannes.some(p => p.cause === v.cause) ? [{ txt: '📺 Tout réparer maintenant', cls: 'pub', action: () => PV.Ads.recompense(ok => {
         if (!ok) return;
         const c = PV.catastrophes(), n = c.pannes.filter(p => p.cause === v.cause).length;
         c.pannes = c.pannes.filter(p => p.cause !== v.cause);
         PV.son.jouer('pose'); toast('🔧 ' + n + ' bâtiment' + (n > 1 ? 's' : '') + ' remis en état', 'niveau'); signature = ''; maj(true);
       }) }] : []));
    maj(true);
  } else if (type === 'paquebot') {
    if (v.arrive) toast('🛳️ Un paquebot arrive au port : ses touristes vont visiter la ville', 'niveau');
    else { PV.son.jouer('piece'); toast('🛳️ Le paquebot repart : +' + PV.fmt(v.touristes) + ' 💰 dépensés par les touristes' + (v.ventes ? ', +' + PV.fmt(v.ventes) + ' 💰 de marchandises pour l\'étranger' : ''), 'niveau'); }
  } else if (type === 'cargo') {
    PV.son.jouer('piece');
    const r = PV.RESSOURCES_COMMERCE[v.res];
    toast('🚢 ' + (/^Le /.test(v.ville) && PV.langue() === 'fr' ? 'Cargo du ' + v.ville.slice(3) : 'Cargo de ' + PV.t(v.ville)) + (v.sens === 'export' ? ' : ' + v.qte + ' ' + PV.t(r.nom) + ' → +' + PV.fmt(v.prix) + ' 💰' : ' : +' + v.qte + ' ' + PV.t(r.nom)), 'niveau');
  } else if (type === 'evolution') {
    // des batiments ont evolue tout seuls : un message discret
    if (v.indexOf(PV.selection) >= 0) signature = '';
    toast('⬆️ ' + (v.length > 1 ? v.length + ' bâtiments ont évolué' : PV.DEF[v[0].id].nom + ' passe au niveau ' + v[0].niv) + (v.length > 1 ? ' : leur quartier est agréable' : ' : son quartier est agréable'), 'niveau');
  }
};

// annonce du niveau : carte non bloquante avec le batiment debloque
// ce que donne un palier : prime, avantages, batiments de ses niveaux, bonus
function gainsPalier(p) {
  const N = PV.NIVEAUX_PAR_PALIER, bats = PV.DEFS.filter(d => d.debloc >= p * N + 1 && d.debloc <= p * N + N);
  const l = ['💰 Prime : <b>+' + PV.fmt(PV.primePalier(p)) + ' 💰</b>'];
  for (const a of PV.AVANTAGES) if (a.palier === p) l.push(a.ico + ' <b>' + a.nom + '</b>');
  if (bats.length) l.push('🏗️ ' + bats.map(d => PV.t(d.nom)).join(', '));
  l.push('📈 +12 % sur tous les revenus');
  l.push('⏱️ Constructions 10 % plus rapides');
  return l;
}
// attribut « disabled » et bulle pour un avantage pas encore debloque
function verrou(id) {
  const p = PV.palierAvantage(id);
  return p && PV.palier() < p ? ' disabled title="🔒 Palier ' + PV.nomPalier(p) + '"' : '';
}
// tous les paliers : xp a gagner et ce que chacun debloque (facon Cities: Skylines)
function ouvrirPaliers() {
  const P = PV.palier(), fin = Math.max(8, P + 3);
  let html = '<h2>🏙️ Paliers de la ville</h2><p class="doux">Chaque palier demande de l\'expérience (XP) : on en gagne en construisant et en encaissant de l\'argent.</p><div class="paliers">';
  for (let p = 1; p <= fin; p++) {
    const etat = p <= P ? 'fait' : p === P + 1 ? 'encours' : 'futur';
    const xp = PV.xpPalier(p - 1);
    const suivi = etat === 'fait' ? '✅' : etat === 'encours' ? PV.fmt(PV.xpDansPalier()) + ' / ' + PV.fmt(xp) + ' XP' : PV.fmt(xp) + ' XP';
    html += '<div class="palier-l ' + etat + '"><div class="palier-t"><b>' + (etat === 'futur' ? '🔒 ' : '') + PV.nomPalier(p) + '</b><span>' + suivi + '</span></div>' +
      (etat === 'encours' ? '<div class="barre"><div style="width:' + Math.min(100, PV.xpDansPalier() / xp * 100) + '%"></div></div>' : '') +
      '<ul>' + gainsPalier(p).slice(0, -2).map(t => '<li>' + t + '</li>').join('') + '</ul></div>';
  }
  html += '</div><p class="doux">Chaque palier donne aussi +12 % sur tous les revenus et des constructions 10 % plus rapides.</p>';
  modal(html, [{ txt: 'Fermer', cls: 'vert' }]);
  const m = document.querySelector('.modal-fond:last-of-type .modal');
  if (m) m.classList.add('large');
}
// les cartes gagnees en montant de niveau : une pub en ajoute 2
function montrerCartesNiveau(bonus) {
  const c = PV.prendreCartesNiveau(bonus);
  if (c.length) ouvrirPack(c, PV.t('Récompense de niveau'));
}
function ouvrirCartesNiveau() {
  const n = PV.cartesNiveau();
  if (!n || document.querySelector('.modal-fond, .pack-fond')) return;      // (pas deux fois)
  PV.son.jouer('clic');
  modal('<div class="grand-emoji">🎁</div><h2>' + PV.t('Récompense de niveau') + '</h2><p>' + n + ' ' + PV.t(n > 1 ? 'cartes à ouvrir' : 'carte à ouvrir') +
    ' · ' + PV.t(n > 1 ? 'elles peuvent monter en rareté !' : 'elle peut monter en rareté !') + '</p>', [
    { txt: 'Ouvrir', cls: 'vert', action: () => montrerCartesNiveau(0) },
    { txt: '📺 +2 ' + PV.t('cartes'), cls: 'pub', action: () => PV.Ads.recompense(ok => montrerCartesNiveau(ok ? 2 : 0)) }
  ]);
}
// il manque un peu d'argent pour une action : une pub peut l'offrir
// (seulement si le manque est raisonnable, et au plus une fois toutes les 3 min)
function proposerArgent(manque, suite) {
  if (!(manque > 0) || !PV.pubArgentDispo() || manque > Math.max(500, PV.revenuCadeau() * 300)) return false;
  modal('<div class="grand-emoji">💰</div><h2>' + PV.t('Il te manque') + ' ' + PV.fmt(manque) + ' 💰</h2><p>' + PV.t('Regarde une courte pub pour les recevoir tout de suite.') + '</p>', [
    { txt: 'Plus tard' },
    { txt: '📺 +' + PV.fmt(manque) + ' 💰', cls: 'pub', action: () => PV.Ads.recompense(ok => {
      if (!ok) return;
      PV.notePubArgent();
      PV.offrirArgent(Math.ceil(manque));
      PV.son.jouer('piece'); maj(true);
      if (suite) suite();
    }) }
  ]);
  return true;
}
function annonceNiveau(n) {
  const nouveaux = PV.debloquesAuNiveau(n);
  const carte = document.createElement('div');
  carte.className = 'annonce';
  let html = '<div class="annonce-titre">⭐ Niveau ' + n + ' !</div>';
  if (nouveaux.length) {
    html += '<div class="annonce-bats">' + nouveaux.map(d =>
      '<div><img src="' + PV.apercu(d.id, 1, 64).toDataURL() + '"><span>Nouveau : <b>' + d.nom + '</b></span></div>').join('') + '</div>';
    html += '<button class="btn vert">🏗️ Construire</button>';
  }
  // chaque niveau donne une carte (elle attend dans le coffre si on ne l'ouvre pas)
  html += '<button class="btn or" data-cartes>🎁 ' + PV.t('Carte de niveau') + (PV.cartesNiveau() > 1 ? ' ×' + PV.cartesNiveau() : '') + '</button>';
  carte.innerHTML = html;
  carte.querySelector('[data-cartes]').onclick = () => { carte.remove(); ouvrirCartesNiveau(); };
  const b = carte.querySelector('button.vert');
  if (b) b.onclick = () => {
    ongletActif = PV.ongletDe(nouveaux[0].cat);
    carte.remove();
    finMode(); ouvrirMenu(true);
  };
  const zone = $('#annonces');
  zone.appendChild(carte);
  while (zone.children.length > 1) zone.firstChild.remove();       // une seule annonce a la fois
  setTimeout(() => carte.classList.add('part'), 9000);
  setTimeout(() => carte.remove(), 9500);
}

// ---------------------------------------------------------------- banque
// Fenetre des prets : trois montants au choix, les prets en cours et ce
// qu'apporterait le niveau suivant (pour donner envie d'ameliorer la banque).
function ouvrirBanque() {
  const bq = PV.banque();
  if (!bq) { toast('Construis d\'abord une banque', 'erreur'); return; }
  document.querySelectorAll('.modal-fond.banque').forEach(e => e.remove());
  const S = PV.etat();
  const suiv = PV.EQ.banque(bq.niv + 1);
  const plein = S.prets.length >= bq.prets;
  const choix = [0.25, 0.5, 1].map(f => {
    const m = Math.round(bq.plafond * f), du = Math.round(m * (1 + bq.taux));
    return '<button class="btn vert" data-m="' + m + '"' + (plein ? ' disabled' : '') + '><span>Emprunter ' + PV.fmt(m) + ' 💰</span>' +
      '<small>à rembourser : ' + PV.fmt(du) + '</small></button>';
  }).join('');
  const prets = S.prets.map((p, i) => {
    const reste = p.restant / (p.du / p.duree);
    return '<div class="pret"><div><b>' + PV.fmt(p.montant) + ' 💰</b> empruntés à ' + Math.round(p.taux * 100) + ' %<br>' +
      '<small>reste ' + PV.fmt(p.restant) + ' · fini dans ' + PV.duree(reste) + '</small></div>' +
      '<button class="btn" data-r="' + i + '"' + (S.argent >= p.restant ? '' : ' disabled') + '>' + PV.t('Rembourser') + '</button></div>';
  }).join('');
  const fond = document.createElement('div');
  fond.className = 'modal-fond banque';
  fond.innerHTML = '<div class="modal"><button class="fermer coin">✕</button>' +
    '<div class="grand-emoji">🏦</div><h2>Banque — niveau ' + bq.niv + '</h2>' +
    '<div class="banque-stats"><div><b>' + Math.round(bq.taux * 100) + ' %</b><small>taux</small></div>' +
    '<div><b>' + S.prets.length + ' / ' + bq.prets + '</b><small>prêts</small></div>' +
    '<div><b>' + PV.fmt(bq.plafond) + '</b><small>par prêt</small></div></div>' +
    '<p class="doux">Remboursement automatique sur ' + PV.duree(bq.duree) + ' de jeu.</p>' +
    (prets ? '<div class="prets">' + prets + '</div>' : '') +
    '<div class="banque-choix">' + choix +
      // pret a taux zero contre une pub
      '<button class="btn pub" id="pret0"' + (plein || !PV.pret0Dispo() ? ' disabled' : '') + '><span>📺 Prêt à 0 % : ' + PV.fmt(bq.plafond) + ' 💰</span>' +
      '<small>' + (PV.pret0Dispo() ? 'regarde une pub · tu rembourses juste ' + PV.fmt(bq.plafond) : 'de nouveau dans ' + PV.dureeReelle((PV.etat().pret0 - Date.now()) / 1000)) + '</small></button>' +
    '</div>' +
    (plein ? '<p class="doux">Nombre maximum de prêts atteint : améliore la banque.</p>' : '') +
    (bq.niv >= PV.NIV_MAX ? '<p class="banque-suivant">Banque au niveau maximum</p></div>' : '') +
    (bq.niv >= PV.NIV_MAX ? '' : '<p class="banque-suivant">⬆️ Niveau ' + (bq.niv + 1) + ' : taux ' + Math.round(suiv.taux * 100) + ' %, ' + suiv.prets +
    ' prêt' + (suiv.prets > 1 ? 's' : '') + ', jusqu\'à ' + PV.duree(suiv.minutes * 60) + ' de revenus</p></div>');
  const fermer = () => fond.remove();
  fond.onclick = e => { if (e.target === fond) fermer(); };
  fond.querySelector('.coin').onclick = fermer;
  for (const b of fond.querySelectorAll('[data-m]')) b.onclick = () => {
    const r = PV.emprunter(+b.dataset.m);
    if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    toast('🏦 +' + PV.fmt(r.montant) + ' 💰 empruntés', 'niveau');
    PV.son.jouer('piece'); maj(true); ouvrirBanque();
  };
  const p0 = fond.querySelector('#pret0');
  if (p0) p0.onclick = () => PV.Ads.recompense(ok => {
    if (!ok) return;
    const r = PV.emprunter(bq.plafond, true);
    if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    toast('🏦 +' + PV.fmt(r.montant) + ' 💰 empruntés à 0 %', 'niveau');
    PV.son.jouer('piece'); maj(true); ouvrirBanque();
  });
  const affiches = S.prets.slice();          // (un pret peut finir pendant que la fenetre est ouverte : on retrouve le bon)
  for (const b of fond.querySelectorAll('[data-r]')) b.onclick = () => {
    const i = S.prets.indexOf(affiches[+b.dataset.r]);
    if (i < 0) { fond.remove(); ouvrirBanque(); return; }
    const r = PV.rembourser(i);
    if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
    toast('✅ Prêt remboursé'); PV.son.jouer('pose'); maj(true); ouvrirBanque();
  };
  document.body.appendChild(fond);
}

// ---------------------------------------------------------------- heritage
// Nouvelle ville contre des etoiles permanentes (+10 % de revenus chacune).
function ouvrirHeritage() {
  const h = PV.heritage(), gain = PV.etoilesAGagner(), dispo = PV.heritageDispo();
  modal('<div class="grand-emoji">🌟</div><h2>Héritage</h2>' +
    '<p>Fonde une <b>nouvelle ville</b> : tu repars de zéro, mais chaque <b>étoile d\'héritage</b> donne <b>+10 % de revenus pour toujours</b>. Ta prochaine ville grandira bien plus vite.</p>' +
    '<div class="banque-stats"><div><b>⭐ ' + h.etoiles + '</b><small>étoiles</small></div><div><b>+' + h.etoiles * 10 + ' %</b><small>revenus</small></div><div><b>+' + gain + '</b><small>à gagner</small></div></div>' +
    (dispo ? '<p class="doux">Tu gardes : tes étoiles, ta série de récompenses et le nom de ta ville.</p>'
      : '<p class="doux">Disponible au niveau ' + PV.NIVEAU_HERITAGE + ', quand ta ville aura assez prospéré pour valoir au moins une étoile.</p>'), [
    { txt: 'Plus tard' },
    ...(dispo ? [{ txt: '<span>' + PV.t('Fonder une nouvelle ville') + ' (+' + gain + ' ⭐)</span>', cls: 'vert', action: () => modal('<h2>Vraiment tout recommencer ?</h2><p>Ta ville actuelle sera remplacée. Tu gagnes <b>' + gain + (PV.langue() === 'fr' ? ' étoile' + (gain > 1 ? 's' : '') : ' ⭐') + '</b>.</p>', [
      { txt: 'Annuler' },
      { txt: 'Fonder', cls: 'vert', action: () => {
        const lit = PV.etat().fleuve;
        const r = PV.fonderNouvelleVille();
        if (!r.ok) { toast(r.raison, 'erreur'); return; }
        heritageAnnonce = false;
        selectionner(null); finMode(); PV.centrerSur(PV.C, PV.C); PV.sauver(); maj(true);
        if (PV.etat().fleuve !== lit) location.reload();      // le fleuve change de lit : relief a refaire
        PV.son.jouer('palier');
        toast('🌟 Nouvelle ville ! ⭐ ' + r.total + ' : revenus +' + r.total * 10 + ' %', 'niveau');
      } }]) }] : [])
  ]);
}

// ---------------------------------------------------------------- terrains
function proposerTerrain(px, py) {
  if (!PV.terrainAchetable(px, py)) {
    toast('Achète d\'abord un terrain voisin de ta ville', 'erreur');
    PV.son.jouer('non');
    return;
  }
  const prix = PV.prixTerrain(), assez = PV.etat().argent >= prix;
  modal('<div class="grand-emoji">🏞️</div><h2>Terrain à vendre</h2>' +
    '<p>Une parcelle de <b>8 × 8 cases</b> pour agrandir ta ville. Tous les terrains ont le même prix.</p>' +
    '<p class="prix-terrain">' + PV.fmt(prix) + ' 💰</p>' +
    (assez ? '' : '<p class="doux">Il te manque ' + PV.fmt(prix - PV.etat().argent) + ' 💰</p>'), [
    { txt: 'Annuler' },
    { txt: '🏞️ Acheter', cls: 'vert', action: () => {
      const r = PV.acheterTerrain(px, py);
      if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
      toast('🏞️ Nouveau terrain acheté !', 'niveau');
      PV.son.jouer('palier');
      maj(true);
    } }
  ]);
}

// Exporter la partie : un fichier .json telecharge (a garder, ou a importer
// sur un autre navigateur ou appareil)
function exporterPartie() {
  try {
    const d = new Date(), nom = String(PV.etat().nom || 'Skyline Rise').replace(/[^\wÀ-ſ-]+/g, '-').replace(/^-+|-+$/g, '') || 'skyline-rise';
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(new Blob([PV.exporterPartie()], { type: 'application/json' }));
    lien.download = nom + '-niveau-' + PV.etat().niveau + '-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.json';
    document.body.appendChild(lien); lien.click(); lien.remove();
    setTimeout(() => URL.revokeObjectURL(lien.href), 10000);
    toast('📤 Partie exportée : garde bien le fichier', 'niveau'); PV.son.jouer('clic');
  } catch (e) { toast('Ce navigateur ne permet pas d\'exporter la partie', 'erreur'); PV.son.jouer('non'); }
}
// Importer une partie : on choisit le fichier, on confirme, et le jeu redemarre avec
function importerPartie() {
  const choix = document.createElement('input');
  choix.type = 'file'; choix.accept = '.json,application/json,text/plain';
  choix.onchange = () => {
    const f = choix.files && choix.files[0];
    if (!f) return;
    if (f.size > 20e6) { toast('Ce fichier n\'est pas une partie de Skyline Rise', 'erreur'); PV.son.jouer('non'); return; }
    const lecteur = new FileReader();
    lecteur.onerror = () => { toast('Fichier illisible', 'erreur'); PV.son.jouer('non'); };
    lecteur.onload = () => {
      const texte = String(lecteur.result || '');
      let apercu = null;
      try { apercu = JSON.parse(texte); } catch (e) { }
      if (!apercu || apercu.v !== 1 || !Array.isArray(apercu.bats)) { toast('Ce fichier n\'est pas une partie de Skyline Rise', 'erreur'); PV.son.jouer('non'); return; }
      const nom = String(apercu.nom || 'Skyline Rise').replace(/[<>&\x22]/g, '').slice(0, 24);
      modal('<h2>Importer cette partie ?</h2><p><b>' + nom + '</b> · niveau ' + Math.round(+apercu.niveau || 1) + ' · ' + apercu.bats.length + ' bâtiments</p>' +
        '<p class="doux">Elle remplace ta ville actuelle. Pense à exporter ta ville d\'abord si tu veux la garder.</p>', [
        { txt: 'Annuler' },
        { txt: 'Importer', cls: 'vert', action: () => {
          const r = PV.importerPartie(texte);
          if (!r.ok) { toast(r.raison, 'erreur'); PV.son.jouer('non'); return; }
          location.reload();
        } }
      ]);
    };
    lecteur.readAsText(f);
  };
  choix.click();
}

// jauge continue : f = position du zoom entre le minimum (0) et le maximum (1)
function majZoom(f) {
  $('#zoom-plus').disabled = f >= 0.999;
  $('#zoom-moins').disabled = f <= 0.001;
  $('#zoom-niv').innerHTML = '<i style="height:' + Math.round(Math.max(0, Math.min(1, f)) * 100) + '%"></i>';
}


// ---------------------------------------------------------------- initialisation
function init() {
  setTimeout(panneauBac, 0);
  // en train de construire : un clic sur le bouton quitte le mode
  $('#btn-construire').onclick = () => {
    if (PV.mode.type === 'construire') { finMode(); PV.son.jouer('clic'); return; }
    finMode(); ouvrirMenu(!$('#menu').classList.contains('ouvert')); PV.son.jouer('clic');
  };
  $('#menu-fermer').onclick = () => ouvrirMenu(false);
  $('#bandeau-fini').onclick = finMode;
  $('#bandeau-annuler').onclick = () => {
    const n = PV.demarquerTout();
    toast(n ? '🌳 ' + n + ' arbre' + (n > 1 ? 's' : '') + ' gardé' + (n > 1 ? 's' : '') : 'Aucun arbre marqué');
    PV.son.jouer('clic');
  };
  $('#btn-demolir').onclick = () => (PV.mode.type === 'demolir' ? finMode() : entrerMode('demolir'));
  $('#suivi-stop').onclick = () => { PV.arreterSuivi(); PV.son.jouer('clic'); };
  $('#suivi-deplacer').onclick = () => {
    if (!PV.deplacerSuiviDispo()) return;
    entrerMode('deplacerSuivi'); PV.mode.quoi = '(sur une route pour un véhicule ou un passant, sur un terrain libre pour un bûcheron)'; majBandeau(); PV.son.jouer('clic');
  };
  $('#btn-gestion').onclick = () => { PV.son.jouer('clic'); ouvrirGestion(); };
  $('#services-bloc').onclick = () => { PV.son.jouer('clic'); ouvrirGestion('services'); };
  $('#bonheur-bloc').onclick = () => { PV.son.jouer('clic'); ouvrirGestion('population'); };
  $('#vent-bloc').onclick = () => { PV.son.jouer('clic'); PV.vue = PV.vueA('vent') ? null : 'vent'; majLegende(); };
  $('#niveau-bloc').onclick = () => { PV.son.jouer('clic'); ouvrirPaliers(); };

  $('#zoom-plus').onclick = () => PV.zoomer(1);
  $('#zoom-moins').onclick = () => PV.zoomer(-1);
  $('#btn-boost').onclick = () => {
    PV.Ads.recompense(ok => {
      if (!ok) return;
      PV.activerBoost(5);
      toast('🚀 Revenus ×2 pendant ' + PV.duree(300) + ' !', 'niveau');
      maj(true);
    });
  };
  $('#btn-coffre').onclick = () => {
    if (PV.cartesNiveau()) { ouvrirCartesNiveau(); return; }
    if (!PV.coffrePret()) { toast('Le coffre sera prêt dans ' + PV.dureeReelle((PV.etat().coffre - Date.now()) / 1000)); return; }
    ouvrirPack();
  };
  $('#btn-options').onclick = () => {
    const r3d = PV.R3D && PV.R3D.actif();
    modal('<h2>Options</h2>' + (r3d ? reglageGraphismes() : ''), [
      { txt: PV.musique.active() ? '🎵 Musique : oui' : '🎵 Musique : non', action: () => { toast(PV.musique.basculer() ? 'Musique activée' : 'Musique coupée'); $('#btn-options').click(); } },
      { txt: PV.son.estMuet() ? '🔇 Bruitages : non' : '🔊 Bruitages : oui', action: () => { PV.son.basculer(); toast(PV.son.estMuet() ? 'Bruitages coupés' : 'Bruitages activés'); $('#btn-options').click(); } },
      { txt: '🌐 ' + PV.t('Langue :') + ' ' + PV.LANGUES.find(l => l[0] === PV.langue())[1], action: choisirLangue },
      { txt: '✏️ Renommer la ville', action: renommerVille },
      { txt: '🌟 Héritage', action: ouvrirHeritage },
      { txt: '📤 Exporter la partie', action: exporterPartie },
      { txt: '📥 Importer une partie', action: importerPartie },
      { txt: '🗑️ Recommencer', cls: 'rouge', action: () => modal('<h2>Tout recommencer ?</h2><p>Ta ville sera effacée définitivement.</p>', [
        { txt: 'Annuler' },
        { txt: 'Effacer', cls: 'rouge', action: () => { const lit = PV.etat().fleuve; PV.effacer(); selectionner(null); finMode(); PV.centrerSur(PV.C, PV.C); maj(true); if (PV.etat().fleuve !== lit) location.reload(); } }
      ]) },
      { txt: 'Fermer' }
    ]);
    if (r3d) brancherGraphismes();
  };
  $('#btn-objectifs').onclick = () => basculerObjectifs();
  $('#btn-photo').onclick = () => { PV.son.jouer('clic'); modePhoto(true); };
  // les surprises de fete, l'une apres l'autre
  let feteVue = 0;
  $('#fete-voir').onclick = () => {
    const l = PV.surprises(), o = l[feteVue++ % Math.max(1, l.length)];
    if (o) { PV.centrerSur(o.x, o.y); PV.son.jouer('clic'); }
  };
  // objectifs deja atteints au chargement : pas besoin de les re-annoncer
  for (const o of PV.objectifs()) if (PV.progresObj(o) >= 1) dejaAnnonces.add(o.type + o.cible + (o.id || ''));
  $('#btn-jouer').onclick = jouer;
  // ecran titre au lancement : le temps du jeu attend le joueur
  PV.pause = true;
  debutTitre = Date.now();
  document.body.classList.add('sur-titre');
  const nom = PV.etat().nom;
  $('#btn-jouer').textContent = nom ? '▶ Continuer' : '▶ Jouer';
  if (nom) $('#titre p').textContent = PV.t('Ta ville t\'attend :') + ' « ' + nom + ' »';
  maj(true);
  PV.initRetention();
}

// ---------------------------------------------------------------- fete d'un palier
function confettis() {
  const d = document.createElement('div');
  d.className = 'confettis';
  const coul = ['#3aa0d8', '#f0a020', '#4f9e62', '#e3c46a', '#c9503f', '#e8ecef'];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement('i');
    c.style.left = Math.random() * 100 + '%';
    c.style.background = coul[i % coul.length];
    c.style.animationDelay = (Math.random() * 0.8) + 's';
    c.style.animationDuration = (2.2 + Math.random() * 1.6) + 's';
    c.style.setProperty('--d', (Math.random() * 160 - 80) + 'px');
    d.appendChild(c);
  }
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 4800);
}

// ---------------------------------------------------------------- mode photo
// L'interface disparait ; on choisit l'heure et la saison, puis on enregistre
// une carte postale de sa ville (a partager).
const SAISONS_PHOTO = [['Actuelle'], ['Printemps', 0.36], ['Été', 0.55], ['Automne', 0.8], ['Hiver', 0.03]];
function modePhoto(v) {
  let p = $('#photo');
  if (!v) {
    document.body.classList.remove('photo');
    PV.photo = null;
    if (p) p.remove();
    return;
  }
  PV.UI.selectionner(null); finMode(); ouvrirMenu(false);
  if (listeOuverte) basculerObjectifs(false);
  document.body.classList.add('photo');
  PV.photo = {};
  p = document.createElement('div');
  p.id = 'photo';
  p.innerHTML = '<label>🕒 Heure <input type="range" id="photo-heure" min="0" max="24" step="0.25" value="' + PV.heureJeu().toFixed(2) + '"><b id="photo-h"></b></label>' +
    '<div class="photo-saisons">' + SAISONS_PHOTO.map((s, i) => '<button class="btn mini' + (i ? '' : ' vert') + '" data-s="' + i + '">' + s[0] + '</button>').join('') + '</div>' +
    '<button class="btn vert" id="photo-ok">📥 Enregistrer la carte postale</button><button class="btn" id="photo-fin">✕</button>';
  document.body.appendChild(p);
  const h = $('#photo-heure'), hb = $('#photo-h');
  const montrer = () => { const x = +h.value; hb.textContent = Math.floor(x) % 24 + ' h ' + String(Math.round((x % 1) * 60)).padStart(2, '0'); };
  h.oninput = () => { PV.photo.heure = +h.value % 24; montrer(); };
  montrer();
  p.querySelectorAll('[data-s]').forEach(b => {
    b.onclick = () => {
      p.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('vert', x === b));
      const s = SAISONS_PHOTO[+b.dataset.s];
      if (s[1] === undefined) delete PV.photo.saison; else PV.photo.saison = s[1];
    };
  });
  $('#photo-fin').onclick = () => modePhoto(false);
  $('#photo-ok').onclick = () => {
    const c = PV.rendreMaintenant(), g = c.getContext('2d'), k = c.width / window.innerWidth;
    // le bandeau de la carte postale
    const nom = PV.etat().nom || 'Skyline Rise', st = PV.stats();
    g.fillStyle = 'rgba(35,40,45,.82)'; g.fillRect(0, c.height - 64 * k, c.width, 64 * k);
    g.fillStyle = '#e8ecef'; g.font = '600 ' + Math.round(26 * k) + 'px Barlow, system-ui, sans-serif'; g.textBaseline = 'middle';
    g.fillText(nom, 20 * k, c.height - 40 * k);
    g.fillStyle = '#9aa4ad'; g.font = Math.round(15 * k) + 'px Barlow, system-ui, sans-serif';
    g.fillText(PV.nomPalier(PV.palier()) + ' · ' + PV.fmt(st.pop) + ' habitants · Skyline Rise', 20 * k, c.height - 16 * k);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = nom.replace(/[^\w\- ]+/g, '').trim().replace(/ +/g, '-').toLowerCase() + '-skyline-rise.png';
    document.body.appendChild(a); a.click(); a.remove();
    PV.son.jouer('piece');
    toast('📷 Carte postale enregistrée !', 'niveau');
  };
}

// ---------------------------------------------------------------- copie d'essai
// un panneau pour declencher chaque grande catastrophe sur une copie de la ville
function panneauBac() {
  if (!PV.BAC || $('#bac')) return;
  const d = document.createElement('div');
  d.id = 'bac';
  d.innerHTML = '<b>🧪 Copie de ta ville</b><span>rien n\'est sauvegardé</span>' +
    '<button data-c="foret">🔥 Feu de forêt</button><button data-c="tsunami">🌊 Tsunami</button><button data-c="seisme">🌋 Séisme</button>' +
    '<button data-c="retour" class="retour">↺ Revenir comme avant</button>';
  document.body.appendChild(d);
  d.addEventListener('click', e => {
    const c = e.target.closest('button') && e.target.closest('button').dataset.c;
    if (!c) return;
    if (c === 'retour') { location.reload(); return; }
    if (!PV.declencherGrande(c)) { toast(c === 'foret' ? 'Un feu de forêt brûle déjà (ou pas d\'arbre près de la ville)' : 'Impossible ici', 'erreur'); return; }
    const k = c === 'foret' ? PV.casesForetEnFeu()[0] : null, s = PV.catastrophes().seisme;
    if (c === 'foret') PV.centrerSur(k % PV.MAX + 0.5, ((k / PV.MAX) | 0) + 0.5);
    else if (c === 'seisme') PV.centrerSur(s.x, s.y);
    else PV.centrerSur(PV.C, PV.PLAGE - 6);
    maj(true);
  });
}

PV.UI = { init, maj, toast, modal, proposerArgent, recompenseDuJour, modePhoto, ouvrirMenu, menuOuvert: () => $('#menu').classList.contains('ouvert'), objectifsOuverts: () => listeOuverte, basculerObjectifs, selectionner, finMode, entrerMode, majBandeau, ouvrirConstruire, majSuivi, ouvrirGestion, fermerGestion, ouvrirZone, fermerZone, confirmerDemolition, confirmerZoneDemolition, proposerZoneTerrains, majZoom, proposerTerrain, passerTitre, jouer };

})(window.PV = window.PV || {});
