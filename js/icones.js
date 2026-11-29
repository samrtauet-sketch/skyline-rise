// ============================================================
//  Petite Ville - icones dessinees au trait (24 x 24)
//  Le jeu n'affiche aucun emoji : chaque emoji present dans les textes est
//  remplace a la volee par l'icone correspondante (voir convertir()), et la
//  carte dessine les memes icones (PV.dessinerIcone).
// ============================================================
'use strict';
(function (PV) {

const I = {
  piece: '<circle cx="12" cy="12" r="8.2"/><path d="M14.6 9.3c-.4-.9-1.4-1.4-2.6-1.4-1.6 0-2.6.8-2.6 1.9 0 2.6 5.3 1.5 5.3 4.3 0 1.1-1.1 2-2.7 2-1.3 0-2.3-.5-2.7-1.4M12 6.4v1.5M12 16.6v1.4"/>',
  voilier: '<path d="M12 3v13M12 4.5l6.5 10H12M10.5 6.5 5.5 14.5h5"/><path d="M3.5 17.5h17l-2 3h-13z"/>',
  marteau: '<path d="M13.8 4.2 19.8 10.2 17.4 12.6 11.4 6.6z"/><path d="M12.6 7.8 4.6 15.8a1.7 1.7 0 0 0 2.4 2.4l8-8"/>',
  hache: '<path d="M5 20 15 7"/><path d="M13.2 4.2c2.8-.8 5.6.6 6.6 3.4-2.1-.2-3.8.4-5 1.9z"/>',
  eclair: '<path d="M13.2 2.8 6 13.4h5.4l-1 7.8 7.6-10.8h-5.6z"/>',
  buche: '<ellipse cx="7" cy="12" rx="3" ry="4.5"/><path d="M7 7.5h11c1.7 0 3 2 3 4.5s-1.3 4.5-3 4.5H7"/><path d="M7 10.8a1.2 1.2 0 1 1 0 2.4"/>',
  cible: '<circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1.2"/>',
  grue: '<path d="M6 21V5M3.5 21h7M6 5h13M6 5l4-2.5M15 5v4M13.5 9h3v2.5h-3z"/><path d="M6 9l4-4M6 13l4-4M6 17l4-4"/>',
  haut: '<path d="M12 19.5V5M6 11l6-6 6 6"/>',
  droite: '<path d="M4.5 12H19M13 6l6 6-6 6"/>',
  gauche: '<path d="M19.5 12H5M11 6l-6 6 6 6"/>',
  etoile: '<path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z"/>',
  diamant: '<path d="M6.5 4.5h11l3.5 5-9 10.5L3 9.5z"/><path d="M3 9.5h18M9.5 4.5 8 9.5l4 10.5 4-10.5-1.5-5"/>',
  croix: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  coche: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  pioche: '<path d="M12 9.5 4.8 19.5"/><path d="M4 8.2c4.6-4 11.4-4 16 0-4.3-1.6-11.7-1.6-16 0z"/>',
  gens: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19.5c.5-3.6 2.7-5.6 5.5-5.6s5 2 5.5 5.6"/><circle cx="17" cy="9" r="2.3"/><path d="M15.4 14c.5-.2 1-.3 1.6-.3 2.2 0 3.8 1.7 4.2 4.6"/>',
  terrain: '<path d="M3 18 9 9l4 5.5 2.5-3L21 18z"/><circle cx="16.5" cy="6.5" r="1.8"/><path d="M3 21h18"/>',
  carte: '<path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  ancre: '<circle cx="12" cy="5" r="1.8"/><path d="M12 6.8V20M8.5 10h7M4.5 13.5c0 3.8 3.4 6.5 7.5 6.5s7.5-2.7 7.5-6.5"/>',
  poisson: '<path d="M3.5 12c2.8-3.8 6-5.2 9.5-5.2 2.8 0 5 1.6 6.5 5.2-1.5 3.6-3.7 5.2-6.5 5.2-3.5 0-6.7-1.4-9.5-5.2z"/><path d="M19.5 12l2-3v6z"/><circle cx="8" cy="11" r=".8"/>',
  gomme: '<path d="M14.5 4.5 20 10 11 19H6.5L4 16.5z"/><path d="M9.5 9.5l5.5 5.5M11 19h9"/>',
  emploi: '<rect x="3.8" y="8" width="16.4" height="11.2" rx="1.6"/><path d="M9 8V6.2A1.2 1.2 0 0 1 10.2 5h3.6A1.2 1.2 0 0 1 15 6.2V8M3.8 13h16.4"/>',
  bus: '<rect x="4.5" y="3.5" width="15" height="14" rx="2.5"/><path d="M4.5 11h15M4.5 7h15"/><circle cx="8" cy="14.5" r=".9"/><circle cx="16" cy="14.5" r=".9"/><path d="M7 17.5v2.5M17 17.5v2.5"/>',
  metro: '<rect x="5.5" y="3" width="13" height="14" rx="3"/><path d="M5.5 10.5h13"/><circle cx="9" cy="14" r=".9"/><circle cx="15" cy="14" r=".9"/><path d="M8.5 17 6 21M15.5 17 18 21"/>',
  bureau: '<path d="M5 21V4.5h9V21M14 9h5v12M3.5 21h17"/><path d="M8 8h3M8 11.5h3M8 15h3M16.5 12.5h0M16.5 16h0"/>',
  coeur: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  citrouille: '<path d="M12 7.5c-4.5 0-8 2.6-8 6.2s3.5 6.3 8 6.3 8-2.7 8-6.3-3.5-6.2-8-6.2z"/><path d="M12 7.5c-2 1.5-2.5 10.5 0 12.5M12 7.5c2 1.5 2.5 10.5 0 12.5M12 7.5c0-2 .8-3.3 2.3-4"/>',
  artifice: '<path d="M12 12v9"/><path d="M12 3v3M12 12l-3-3M12 12l3-3M5.5 6.5l2 2M18.5 6.5l-2 2M4 12h3M17 12h3"/><circle cx="12" cy="12" r="1.3"/>',
  cadeau: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 9h18M12 9v11M12 9c-1-3.5-5-4.5-5.5-2.3S9.5 9 12 9zM12 9c1-3.5 5-4.5 5.5-2.3S14.5 9 12 9z"/>',
  maison: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5M10 20v-5.5h4V20"/>',
  usine: '<path d="M3 20V11l5 3V11l5 3V7h3v13zM16 9h3v11"/><path d="M3 20h18M7 17h2M11 17h2"/>',
  parasol: '<path d="M4 11c1-4 4.5-6.5 8-6.5s7 2.5 8 6.5z"/><path d="M12 11l-2.5 9.5M3 20.5h12"/>',
  goutte: '<path d="M12 3.5c3.2 4.2 5.8 7.2 5.8 10.3a5.8 5.8 0 0 1-11.6 0c0-3.1 2.6-6.1 5.8-10.3z"/>',
  canne: '<path d="M4 20 16 4M16 4c1.5 3 2.5 6 2.5 9.5"/><path d="M18.5 13.5v2.5a1.5 1.5 0 0 1-3 0"/>',
  poubelle: '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.2 7l1 13h9.6l1-13M10 10.5v6.5M14 10.5v6.5"/>',
  zone: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3.2 2.6"/>',
  clap: '<rect x="3" y="9.5" width="18" height="10.5" rx="1.5"/><path d="M3.2 9.5 4.6 4.6l15.6 0 .6 4.9M8.6 4.6 7 9.5M13.6 4.6 12 9.5M18.4 4.6 16.8 9.5"/>',
  ecran: '<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M8.5 20h7M12 16.5V20M10.5 8.2l3.8 2.3-3.8 2.3z"/>',
  pinceau: '<path d="M18.5 3.5 10 12M13.5 7l3.5 3.5"/><path d="M10 12c-2.5-.5-4.5 1-4.5 3.5 0 2-1 3-2.5 3.5 3 1.5 7.5.5 8.5-2.5.4-1.5 0-3.5-1.5-4.5z"/>',
  arbre: '<path d="M12 21v-6"/><path d="M12 3c-3.5 0-6 2.6-6 5.8 0 3.4 2.7 6.2 6 6.2s6-2.8 6-6.2C18 5.6 15.5 3 12 3z"/>',
  sapin: '<path d="M12 3 6 12h3.2L5.5 18h13L14.8 12H18z"/><path d="M12 18v3"/>',
  panier: '<path d="M3.5 5h2.8l2.2 10h9.5l2-7.5H7.2"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
  colonnes: '<path d="M3 9.5 12 4l9 5.5zM4.5 20h15M3.5 22h17M6.5 11v7M10 11v7M14 11v7M17.5 11v7"/>',
  cartes: '<rect x="4" y="5.5" width="10" height="14" rx="1.5" transform="rotate(-8 9 12.5)"/><rect x="10" y="4.5" width="10" height="14" rx="1.5"/>',
  ile: '<path d="M2.5 19c2.5-2.5 6.5-3.5 9.5-3.5s7 1 9.5 3.5"/><path d="M12 15.5c0-4.5 1-8 2.5-10.5"/><path d="M14.5 5c-2.5-1.5-5.5-1-7 1 2-.5 4.5 0 7-1zM14.5 5c2-1.8 5-1.8 6.8.2-2.2-.6-4.4-.3-6.8-.2z"/>',
  flamme: '<path d="M12 3c.5 3.5 5.5 5.5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.5 1.2-4 2.5-5 .3 2 1.3 3 2.5 3.2C11 9 11 6 12 3z"/>',
  route: '<path d="M8.5 3 5 21M15.5 3 19 21M12 4.5v3M12 10.5v3M12 16.5v3"/>',
  alerte: '<path d="M12 4 21.2 19.5H2.8z"/><path d="M12 10v4.2M12 17v.1"/>',
  medaille: '<circle cx="12" cy="15" r="5"/><path d="M8.8 11 6.5 3.5h4L12 7l1.5-3.5h4L15.2 11"/><path d="M12 12.8v4.4"/>',
  carteb: '<rect x="3" y="6" width="18" height="12.5" rx="1.8"/><path d="M3 10h18M6.5 15h4"/>',
  egout: '<rect x="4" y="4" width="16" height="16" rx="8"/><path d="M8 9h8M7 12h10M8 15h8"/>',
  chrono: '<circle cx="12" cy="13.5" r="7.2"/><path d="M12 13.5V9.5M10 3h4M12 3v3"/>',
  thermo: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v7.5"/>',
  flocon: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>',
  question: '<circle cx="12" cy="12" r="8.2"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.6v.6M12 16.8v.1"/>',
  graphe: '<path d="M4 20V4M4 20h16"/><path d="M7.5 17v-5M11.5 17V8.5M15.5 17v-6M19.5 17V6"/>',
  fusee: '<path d="M12 3c3 2.5 4.2 6 3.6 10L12 15.6 8.4 13C7.8 9 9 5.5 12 3z"/><circle cx="12" cy="9" r="1.6"/><path d="M8.6 12.5 6 15.6l2.8.4M15.4 12.5l2.6 3.1-2.8.4M11 18l1 3 1-3"/>',
  ville: '<path d="M3 20.5h18M4.5 20.5V11h5v9.5M9.5 20.5V5.5h6v15M15.5 20.5V9.5h4v11"/><path d="M11.5 8.5h2M11.5 11.5h2M11.5 14.5h2"/>',
  cadenas: '<rect x="5" y="10.5" width="14" height="10" rx="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2.5"/>',
  crayon: '<path d="M15.5 4.5 19.5 8.5 8.5 19.5H4.5V15.5z"/><path d="M13 7l4 4"/>',
  note: '<path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  sante: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M12 7.5v9M7.5 12h9"/>',
  roue: '<circle cx="12" cy="10" r="6.5"/><path d="M12 3.5v13M5.5 10h13M7.4 5.4l9.2 9.2M16.6 5.4l-9.2 9.2M8 21l4-4.5 4 4.5"/>',
  phare: '<path d="M9 21 10 8h4l1 13zM8 21h8M9.5 8 12 4.5 14.5 8M10.5 12.5h3M10 16.5h4"/><path d="M4 6.5l3.5 1M20 6.5l-3.5 1"/>',
  hotel: '<path d="M4 21V5.5h11V21M15 10h5v11M3 21h18"/><path d="M7 8.5h2M11 8.5h1M7 12h2M11 12h1M7 15.5h2M11 15.5h1M8.5 21v-3h3v3"/>',
  vent: '<path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7"/>',
  tortue: '<path d="M4.5 15c0-4 3.4-7 7.5-7s7.5 3 7.5 7z"/><path d="M19.5 13.5c1.5 0 2.5-1 2.5-2M6.5 15l-1 3M17.5 15l1 3M9 9.5 10.5 15M15 9.5 13.5 15M5 12.5h14"/>',
  brume: '<path d="M4 8.5h12M7 12.5h13M4 16.5h11"/>',
  sourire: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 14c.9 1.4 2.2 2.1 3.7 2.1s2.8-.7 3.7-2.1"/><path d="M9 9.5v.6M15 9.5v.6"/>',
  triste: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 16.2c.9-1.4 2.2-2.1 3.7-2.1s2.8.7 3.7 2.1"/><path d="M9 9.5v.6M15 9.5v.6"/>',
  voiture: '<path d="M4 15.5v-3l2-4.5h12l2 4.5v3z"/><path d="M4 12.5h16"/><circle cx="7.5" cy="16.5" r="1.6"/><circle cx="16.5" cy="16.5" r="1.6"/>',
  vague: '<path d="M2.5 9.5c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 3-1.5M2.5 15c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 3-1.5"/>',
  ble: '<path d="M12 21V6"/><path d="M12 8c-2.2 0-3.5-1.6-3.5-3.8 2.2 0 3.5 1.6 3.5 3.8zM12 8c2.2 0 3.5-1.6 3.5-3.8-2.2 0-3.5 1.6-3.5 3.8zM12 12.5c-2.2 0-3.5-1.6-3.5-3.8 2.2 0 3.5 1.6 3.5 3.8zM12 12.5c2.2 0 3.5-1.6 3.5-3.8-2.2 0-3.5 1.6-3.5 3.8zM12 17c-2.2 0-3.5-1.6-3.5-3.8 2.2 0 3.5 1.6 3.5 3.8zM12 17c2.2 0 3.5-1.6 3.5-3.8-2.2 0-3.5 1.6-3.5 3.8z"/>',
  mais: '<path d="M12 3.5c2.5 0 3.5 4 3.5 8.5S14 19 12 19s-3.5-2.5-3.5-7S9.5 3.5 12 3.5z"/><path d="M8.5 12c-2 1.5-3 4.5-2.5 8.5 2-1 4.5-1.5 6-1.5M15.5 12c2 1.5 3 4.5 2.5 8.5-2-1-4.5-1.5-6-1.5M10 8h4M9.5 11.5h5M10 15h4"/>',
  carotte: '<path d="M14.5 9.5 4.5 20c-.8-1.6 2.5-8.5 5.5-11.5 1.6-1.6 3.4-1.3 4.5 1z"/><path d="M14.5 9.5c1-2.5 3-4 5.5-3.5M14.5 9.5c2.5-1 4-3 3.5-5.5M14.5 9.5 17.5 4"/>',
  oeuf: '<path d="M12 3.5c3.5 0 6 5 6 9.5a6 6 0 0 1-12 0c0-4.5 2.5-9.5 6-9.5z"/>',
  pain: '<path d="M4.5 13c0-3.5 3.4-6 7.5-6s7.5 2.5 7.5 6v4.5h-15z"/><path d="M9 9.5l-1 2.5M12.5 9l-1 2.5M16 9.5l-1 2.5"/>',
  lait: '<path d="M9 3.5h6v2.5l2 3V20.5H7V9l2-3z"/><path d="M7 12h10"/>',
  cerveau: '<path d="M12 5.5c-1-2-4.5-2-5.5.5-2.5.2-3.5 3-2 5-1.5 2 0 5 2.5 5 .5 2.5 3.8 3.3 5 1.5M12 5.5c1-2 4.5-2 5.5.5 2.5.2 3.5 3 2 5 1.5 2 0 5-2.5 5-.5 2.5-3.8 3.3-5 1.5M12 5.5v12"/>',
  reglages: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/>',
  cle: '<circle cx="8" cy="8" r="4"/><path d="M11 11l9 9M16.5 16.5l2-2M14 14l2-2"/>',
  camion: '<path d="M2.5 6.5h11v10h-11zM13.5 10h4l3 3.5v3h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>',
  porte: '<path d="M6 21V3.5h12V21M3.5 21h17"/><circle cx="14.5" cy="12.5" r=".9"/>',
  recu: '<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 11.5h6M9 15h4"/>',
  prise: '<path d="M9 3v5M15 3v5M6.5 8h11v4a5.5 5.5 0 0 1-11 0zM12 17.5V21"/>',
  antenne: '<path d="M12 11v10M8.5 21h7"/><circle cx="12" cy="9" r="1.8"/><path d="M8.2 5.5a5.5 5.5 0 0 0 0 7M15.8 5.5a5.5 5.5 0 0 1 0 7M5.4 3a9.5 9.5 0 0 0 0 12M18.6 3a9.5 9.5 0 0 1 0 12"/>',
  sonoff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  son: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  sablier: '<path d="M6.5 3h11M6.5 21h11M7.5 3c0 5 9 6 9 9s-9 4-9 9M16.5 3c0 5-9 6-9 9s9 4 9 9"/>',
  rond: '<circle cx="12" cy="12" r="6" fill="currentColor"/>',
  deplacer: '<path d="M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  lune: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  avion: '<path d="M21 12.5 13.5 9V4a1.5 1.5 0 0 0-3 0v5L3 12.5V15l7.5-2.2V18l-2.5 1.8V21l4-1.2 4 1.2v-1.2L13.5 18v-5.2L21 15z"/>',
  diplome: '<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.2c1.5 1.4 3.5 2.1 5.5 2.1s4-.7 5.5-2.1v-4.2M21.5 9.5v5"/>',
  ticket: '<path d="M3.5 7.5h17v3a1.8 1.8 0 0 0 0 3.6v3h-17v-3a1.8 1.8 0 0 0 0-3.6z"/><path d="M14.5 7.5v10" stroke-dasharray="1.6 1.6"/>',
  photo: '<path d="M4 7.5h3.2L8.8 5h6.4l1.6 2.5H20v11H4z"/><circle cx="12" cy="13" r="3.4"/>',
  fleur: '<circle cx="12" cy="10" r="2.2"/><path d="M12 7.8c-1-3 2-3.8 2.2-1.2.4-2.6 3.6-1.4 2 1 2.6-.6 3 2.6.4 2.6 2.4 1 .4 3.6-1.6 2 .4 2.6-2.8 3-2.8.4-.4 2.6-3.6 1.6-2.2-.8-2.2 1.4-3.6-1.4-1.2-2.4-2.6-.4-1.6-3.4.8-2.6C8.2 5.6 11.2 5 12 7.8z"/><path d="M12 13.5V21M12 18c-1.5-1.8-3.5-2-5-1.5M12 17c1.4-1.4 3-1.6 4.5-1.2"/>',
  telecharger: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  envoyer: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
  tombe: '<path d="M7 20.5V10a5 5 0 0 1 10 0v10.5z"/><path d="M4 20.5h16M12 9.5v6M9.5 12h5"/>',
  ecrou: '<path d="M12 3 19.8 7.5v9L12 21l-7.8-4.5v-9z"/><circle cx="12" cy="12" r="3.2"/>'
};
// emoji -> icone (et couleur forcee pour les minerais)
const EMOJIS = {
  '💰': 'piece', '⛵': 'voilier', '🚤': 'voilier', '🔨': 'marteau', '🪓': 'hache', '⚡': 'eclair', '🪵': 'buche', '🎯': 'cible',
  '🏗': 'grue', '⬆': 'haut', '⭐': 'etoile', '🌟': 'etoile', '✨': 'etoile', '💎': 'diamant', '💠': 'diamant', '✕': 'croix', '✅': 'coche',
  '⛏': 'pioche', '👥': 'gens', '🏞': 'terrain', '🗺': 'carte', '⚓': 'ancre', '🐟': 'poisson', '🧽': 'gomme', '💼': 'emploi', '🎁': 'cadeau', '🚌': 'bus', '🚇': 'metro', '🚆': 'metro', '🏢': 'bureau',
  '🏠': 'maison', '🏡': 'maison', '🏭': 'usine', '🏖': 'parasol', '💧': 'goutte', '🎣': 'canne', '🪝': 'canne', '🗑': 'poubelle', '🔲': 'zone',
  '📺': 'clap', '🎬': 'clap', '🖥': 'ecran', '🎨': 'pinceau', '🌳': 'arbre', '🌲': 'sapin', '🛒': 'panier', '🏛': 'colonnes', '🏦': 'colonnes', '🃏': 'cartes',
  '🏝': 'ile', '🔥': 'flamme', '🛣': 'route', '⚠': 'alerte', '🏅': 'medaille', '💳': 'carteb', '🚽': 'egout', '⏱': 'chrono', '⏳': 'sablier',
  '🌡': 'thermo', '❄': 'flocon', '❓': 'question', '📊': 'graphe', '🚀': 'fusee', '🏙': 'ville', '🔒': 'cadenas', '✏': 'crayon', '🎵': 'note',
  '🏥': 'sante', '🎡': 'roue', '🗼': 'phare', '🏨': 'hotel', '🌬': 'vent', '💨': 'vent', '🐢': 'tortue', '→': 'droite', '←': 'gauche',
  '🌫': 'brume', '🙂': 'sourire', '🙁': 'triste', '🚗': 'voiture', '🚱': 'goutte', '🌊': 'vague', '🌾': 'ble', '🌽': 'mais', '🥕': 'carotte', '🥚': 'oeuf', '🍞': 'pain', '🥛': 'lait', '🧠': 'cerveau',
  '⚙': 'reglages', '🔧': 'cle', '🚚': 'camion', '🚪': 'porte', '🧾': 'recu', '🔌': 'prise', '📡': 'antenne', '🔇': 'sonoff', '🔊': 'son',
  '🔀': 'deplacer', '☀': 'soleil', '⛅': 'soleil', '🌙': 'lune', '✈': 'avion', '🎓': 'diplome', '🏫': 'diplome', '🚓': 'voiture', '🚕': 'voiture',
  '🚒': 'camion', '🚋': 'metro', '🚢': 'voilier', '🏟': 'roue', '🚰': 'goutte', '🎟': 'ticket', '📷': 'photo', '🌸': 'fleur', '📥': 'telecharger', '📤': 'envoyer', '⌛': 'sablier', '📜': 'recu', '🔓': 'cadenas', '🏆': 'medaille',
  '🥉': ['medaille', '#c07a40'], '🥈': ['medaille', '#b8c0c8'], '🥇': ['medaille', '#e3c46a'], '🪦': 'tombe', '⚰': 'tombe', '⚱': 'tombe', '🕯': 'tombe', '❤': 'coeur', '💝': 'coeur', '🎃': 'citrouille', '🎆': 'artifice', '🎉': 'artifice',
  '⚫': ['rond', '#3a3a40'], '🟤': ['rond', '#b06a40'], '🟡': ['rond', '#e8c040']
};
PV.ICONES = I;
// <svg> en ligne : suit la couleur et la taille du texte autour
PV.ico = function (nom, cls) {
  return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[nom] || I.question) + '</svg>';
};

// ---------------------------------------------------------------- conversion automatique
const cles = Object.keys(EMOJIS).sort((a, b) => b.length - a.length).map(e => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const RX = new RegExp('(' + cles.join('|') + ')\\uFE0F?', 'g');
// tout autre emoji (au cas ou) est simplement retire
const AUTRES = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]️?/gu;
function icone(e) {
  const v = EMOJIS[e.replace('️', '')];
  const nom = Array.isArray(v) ? v[0] : v;
  const span = document.createElement('span');
  span.className = 'ic-e';
  if (Array.isArray(v)) span.style.color = v[1];
  span.innerHTML = PV.ico(nom);
  return span;
}
function convertirTexte(n) {
  const t = n.nodeValue;
  RX.lastIndex = 0;
  if (!RX.test(t)) { if (AUTRES.test(t)) n.nodeValue = t.replace(AUTRES, ''); return; }
  const frag = document.createDocumentFragment();
  let dernier = 0;
  RX.lastIndex = 0;
  for (let m; (m = RX.exec(t));) {
    if (m.index > dernier) frag.appendChild(document.createTextNode(t.slice(dernier, m.index)));
    frag.appendChild(icone(m[1]));
    dernier = m.index + m[0].length;
  }
  if (dernier < t.length) frag.appendChild(document.createTextNode(t.slice(dernier).replace(AUTRES, '')));
  if (n.parentNode) n.parentNode.replaceChild(frag, n);
}
const IGNORE = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, svg: 1, CANVAS: 1 };
function convertir(el) {
  if (IGNORE[el.nodeName]) return;
  if (el.title) el.title = el.title.replace(RX, '').replace(AUTRES, '').trim();
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const liste = [];
  for (let n; (n = w.nextNode());) if (!IGNORE[n.parentNode.nodeName]) liste.push(n);
  liste.forEach(convertirTexte);
  if (el.querySelectorAll) el.querySelectorAll('[title]').forEach(x => { x.title = x.title.replace(RX, '').replace(AUTRES, '').trim(); });
}
PV.sansEmoji = s => String(s).replace(RX, '').replace(AUTRES, '').replace(/\s{2,}/g, ' ').trim();
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  const obs = new MutationObserver(muts => {
    for (const m of muts) {
      if (m.type === 'characterData') { if (m.target.parentNode && !IGNORE[m.target.parentNode.nodeName]) convertirTexte(m.target); continue; }
      if (m.type === 'attributes') { const v = m.target.getAttribute('title'); if (v && (RX.test(v) || AUTRES.test(v))) m.target.title = PV.sansEmoji(v); RX.lastIndex = 0; continue; }
      for (const n of m.addedNodes) {
        if (n.nodeType === 3) { if (n.parentNode && !IGNORE[n.parentNode.nodeName]) convertirTexte(n); }
        else if (n.nodeType === 1) convertir(n);
      }
    }
  });
  const lancer = () => { convertir(document.body); obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title'] }); };
  if (document.body) lancer(); else document.addEventListener('DOMContentLoaded', lancer);
}

// ---------------------------------------------------------------- icones sur la carte (canevas)
const images = new Map();
PV.imageIcone = function (nom, couleur, epaisseur) {
  const cle = nom + couleur + (epaisseur || 2);
  let im = images.get(cle);
  if (!im) {
    im = new Image();
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="' + couleur +
      '" stroke-width="' + (epaisseur || 2) + '" stroke-linecap="round" stroke-linejoin="round">' + (I[nom] || I.question).replace(/currentColor/g, couleur) + '</svg>');
    images.set(cle, im);
  }
  return im;
};
// dessine l'icone d'un emoji (ou d'un nom d'icone) centree en x, y
PV.dessinerIcone = function (g, quoi, x, y, taille, couleur) {
  const v = EMOJIS[String(quoi).replace('️', '')] || quoi;
  const nom = Array.isArray(v) ? v[0] : v;
  const col = couleur || (Array.isArray(v) ? v[1] : '#23282d');
  const im = PV.imageIcone(nom, col);
  if (!(im.complete && im.naturalWidth)) return;
  // une image SVG est redessinee (vectoriel) a chaque drawImage, des dizaines
  // de fois par image : on garde sa version en pixels, a la taille exacte ou
  // elle s'affiche a l'ecran (meme rendu, simple copie de pixels)
  const sc = g.getTransform ? Math.abs(g.getTransform().a) || 1 : 1, px = Math.round(taille * sc);
  if (px < 1 || px > 256) { g.drawImage(im, x - taille / 2, y - taille / 2, taille, taille); return; }
  const cle = nom + '|' + col + '|' + px;
  let r = rasters.get(cle);
  if (!r) {
    if (rasters.size > 800) rasters.clear();
    r = document.createElement('canvas'); r.width = r.height = px;
    r.getContext('2d').drawImage(im, 0, 0, px, px);
    rasters.set(cle, r);
  }
  g.drawImage(r, x - taille / 2, y - taille / 2, taille, taille);
};
const rasters = new Map();

})(window.PV = window.PV || {});
