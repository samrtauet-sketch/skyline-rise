// ============================================================
//  Petite Ville - musique d'ambiance generee (WebAudio, aucun fichier)
//  Nappes douces sur une grille d'accords calme, quelques notes de
//  piano pentatoniques par-dessus. Volume bas, jamais envahissant.
// ============================================================
'use strict';
(function (PV) {
let ctx = null, sortie = null, minuteur = null, prochain = 0, mesure = 0, active = false;
let voulue = true;
try { voulue = localStorage.getItem('pv_musique') !== '0'; } catch (e) { }

const TEMPO = 72;                                  // noires par minute
const TEMPS = 60 / TEMPO;
// Do - Sol - La mineur - Fa, puis une variante : une boucle apaisante
const GRILLE = [[48, 55, 60, 64], [43, 50, 59, 62], [45, 52, 57, 60], [41, 48, 57, 60],
  [48, 55, 60, 67], [45, 52, 60, 64], [41, 48, 55, 60], [43, 50, 55, 62]];
const PENTA = [60, 62, 64, 67, 69, 72, 74, 76];
const freq = n => 440 * Math.pow(2, (n - 69) / 12);

function nappe(note, t, duree) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), v = ctx.createGain(), f = ctx.createBiquadFilter();
  o.type = 'triangle'; o2.type = 'sine';
  o.frequency.value = freq(note); o2.frequency.value = freq(note) * 1.003;   // leger desaccord : son chaud
  f.type = 'lowpass'; f.frequency.value = 900;
  v.gain.setValueAtTime(0, t);
  v.gain.linearRampToValueAtTime(0.05, t + 1.2);
  v.gain.linearRampToValueAtTime(0.035, t + duree - 1);
  v.gain.linearRampToValueAtTime(0, t + duree + 0.8);
  o.connect(f); o2.connect(f); f.connect(v); v.connect(sortie);
  o.start(t); o2.start(t); o.stop(t + duree + 1); o2.stop(t + duree + 1);
}
function piano(note, t) {
  const o = ctx.createOscillator(), v = ctx.createGain();
  o.type = 'sine'; o.frequency.value = freq(note);
  v.gain.setValueAtTime(0, t);
  v.gain.linearRampToValueAtTime(0.045, t + 0.02);
  v.gain.exponentialRampToValueAtTime(0.0008, t + 2.2);
  o.connect(v); v.connect(sortie);
  o.start(t); o.stop(t + 2.3);
}
// on programme la musique un peu a l'avance, mesure par mesure
function programmer() {
  while (prochain < ctx.currentTime + 1.5) {
    const accord = GRILLE[mesure % GRILLE.length];
    const duree = TEMPS * 4;
    for (const n of accord) nappe(n, prochain, duree);
    for (let b = 0; b < 4; b++) {
      if (Math.random() < 0.45) piano(PENTA[Math.floor(Math.random() * PENTA.length)] + (Math.random() < 0.3 ? 12 : 0), prochain + b * TEMPS);
    }
    prochain += duree;
    mesure++;
  }
}
function demarrer() {
  if (active || !voulue) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (!sortie) { sortie = ctx.createGain(); sortie.gain.value = 0.9; sortie.connect(ctx.destination); }
    ctx.resume();
    prochain = ctx.currentTime + 0.2;
    minuteur = setInterval(programmer, 400);
    programmer();
    active = true;
  } catch (e) { }
}
function arreter() {
  if (!active) return;
  clearInterval(minuteur);
  active = false;
  try { ctx.suspend(); } catch (e) { }
}

PV.musique = {
  demarrer, arreter,
  basculer() {
    voulue = !voulue;
    try { localStorage.setItem('pv_musique', voulue ? '1' : '0'); } catch (e) { }
    if (voulue) demarrer(); else arreter();
    return voulue;
  },
  active: () => voulue
};
// onglet cache : la musique se tait, et reprend au retour
document.addEventListener('visibilitychange', () => { if (document.hidden) arreter(); else if (PV.pause === false && !PV.enPub) demarrer(); });

})(window.PV = window.PV || {});
