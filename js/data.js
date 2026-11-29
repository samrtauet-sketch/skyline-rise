// ============================================================
//  Petite Ville - donnees du jeu (batiments, paliers, equilibrage)
// ============================================================
'use strict';
(function (PV) {

// cat : categorie (onglet du menu)
// size : emprise en cases (1 ou 2)
// cost : prix de base ; inc : pieces / seconde au niveau 1
// pop : habitants loges ; jobs : emplois a pourvoir (chiffres realistes : voir PV.ECHELLE)
// time : secondes de construction au niveau 1
// debloc : niveau de ville qui debloque le batiment (voir DEBLOCAGE plus bas)
// aura : bonus de zone { r: rayon, pct: %, cats: categories touchees }
PV.CATS = [
  { id: 'habitat', nom: 'Habitations', icone: '🏠' },
  { id: 'commerce', nom: 'Commerces', icone: '🛒' },
  { id: 'industrie', nom: 'Industrie', icone: '🏭' },
  { id: 'services', nom: 'Services', icone: '🏥' },
  { id: 'transport', nom: 'Transports', icone: '🚌' },
  { id: 'loisirs', nom: 'Loisirs', icone: '🎡' },
  { id: 'plage', nom: 'Plage', icone: '🏖️' },
  { id: 'energie', nom: 'Énergie', icone: '⚡' },
  { id: 'eau', nom: 'Eau & déchets', icone: '💧' },
  { id: 'special', nom: 'Merveilles', icone: '⭐' }
];

// onglets du menu Construire : les categories qui vont ensemble
PV.ONGLETS = [
  { id: 'reseaux', nom: 'Routes & transports', icone: '🛣️', cats: ['transport'] },
  { id: 'ville', nom: 'Habitat & commerces', icone: '🏠', cats: ['habitat', 'commerce'] },
  { id: 'industrie', nom: 'Industrie', icone: '🏭', cats: ['industrie'] },
  { id: 'services', nom: 'Services publics', icone: '🏥', cats: ['services'] },
  { id: 'utilites', nom: 'Énergie & eau', icone: '⚡', cats: ['energie', 'eau'] },
  { id: 'loisirs', nom: 'Loisirs & merveilles', icone: '🎡', cats: ['loisirs', 'plage', 'special'] }
];
// dans chaque onglet, les cartes qui vont ensemble sont cote a cote, sous une
// petite etiquette (« r:outil » : une carte de reseau, route, ligne ou tuyau)
PV.GROUPES_CARTES = {
  reseaux: [
    { ico: '🛣️', nom: 'Routes', ids: ['r:quadrillage', 'r:rondpoint', 'r:grandrond', 'r:goudron', 'r:paves', 'r:terre', 'r:avenue', 'r:double'] },
    { ico: '🚌', nom: 'Bus', ids: ['arret_bus', 'depot_bus'] },
    { ico: '🚆', nom: 'Métro, tram et train', ids: ['tram', 'metro', 'gare'] },
    { ico: '🚕', nom: 'Taxis et avions', ids: ['depot_taxi', 'aeroport'] }
  ],
  ville: [
    { ico: '🏠', nom: 'Logements', ids: ['maison', 'immeuble', 'villa', 'tour'] },
    { ico: '🛒', nom: 'Commerces', ids: ['boulangerie', 'restaurant', 'supermarche', 'centre'] },
    { ico: '💼', nom: 'Bureaux', ids: ['bureaux', 'siege', 'affaires'] }
  ],
  industrie: [
    { ico: '🪵', nom: 'Bois', ids: ['bucheron', 'foret', 'scierie'] },
    { ico: '🌾', nom: 'Agriculture', ids: ['ferme', 'entrepot'] },
    { ico: '⛏️', nom: 'Mines et usines', ids: ['mine', 'usine'] }
  ],
  services: [
    { ico: '🎓', nom: 'Éducation', ids: ['ecole', 'lycee', 'universite'] },
    { ico: '🚨', nom: 'Sécurité et santé', ids: ['pompiers', 'police', 'clinique', 'hopital'] },
    { ico: '❄️', nom: 'Hiver', ids: ['deneigement'] },
    { ico: '🪦', nom: 'Services funéraires', ids: ['cimetiere', 'crematorium'] },
    { ico: '🏦', nom: 'Finances', ids: ['banque'] }
  ],
  utilites: [
    { ico: '⚡', nom: 'Électricité', ids: ['eolienne', 'solaire', 'centrale_bois', 'centrale_charbon', 'nucleaire', 'r:bt', 'r:ht', 'r:sout'] },
    { ico: '💧', nom: 'Eau potable', ids: ['pompe', 'station_pompage', 'r:eau'] },
    { ico: '🚽', nom: 'Égouts', ids: ['rejet', 'epuration', 'traitement', 'r:egout'] },
    { ico: '🗑️', nom: 'Déchets', ids: ['decharge', 'incinerateur'] }
  ],
  loisirs: [
    { ico: '🎡', nom: 'Loisirs', ids: ['parc', 'cinema', 'stade', 'foire'] },
    { ico: '🏖️', nom: 'Plage', ids: ['parasols', 'glacier', 'secours', 'paillote'] },
    { ico: '⭐', nom: 'Merveilles', ids: ['statue', 'panorama', 'observatoire', 'chateau'] },
    { ico: '✨', nom: 'Exclusifs des événements', ids: ['citrouille', 'sapin', 'arche_fleurs', 'chateau_sable'] }
  ]
};
PV.ongletDe = cat => (PV.ONGLETS.find(o => o.cats.indexOf(cat) >= 0) || PV.ONGLETS[1]).id;
// quadrillage : une route toutes les PAS_QUADRILLAGE cases (ilots de 4x4)
PV.PAS_QUADRILLAGE = 5;

const TOUT = ['habitat', 'commerce', 'industrie', 'services', 'loisirs', 'special'];

PV.DEFS = [
  // --- habitations
  { id: 'maison', nom: 'Maison', cat: 'habitat', size: 1, cost: 50, inc: 0.4, pop: 24, time: 4 },
  { id: 'immeuble', nom: 'Immeuble', cat: 'habitat', size: 1, cost: 450, inc: 1.8, pop: 112, time: 15 },
  { id: 'villa', nom: 'Villa', cat: 'habitat', size: 2, cost: 2600, inc: 9, pop: 180, time: 35 },
  { id: 'tour', nom: 'Gratte-ciel', cat: 'habitat', size: 2, cost: 26000, inc: 40, pop: 1920, time: 90 },

  // --- commerces
  { id: 'boulangerie', nom: 'Boulangerie', cat: 'commerce', size: 1, cost: 120, inc: 2.2, jobs: 16, time: 6 },
  { id: 'restaurant', nom: 'Restaurant', cat: 'commerce', size: 1, cost: 800, inc: 8, jobs: 40, time: 18 },
  { id: 'supermarche', nom: 'Supermarché', cat: 'commerce', size: 2, cost: 3500, inc: 28, jobs: 104, time: 40 },
  { id: 'centre', nom: 'Centre commercial', cat: 'commerce', size: 2, cost: 38000, inc: 170, jobs: 450, time: 120 },
  // bureaux : beaucoup d'emplois, peu de bruit ; debloques par la population
  { id: 'bureaux', nom: 'Bureaux', cat: 'commerce', size: 1, cost: 900, inc: 7, jobs: 150, time: 18, debPop: 600 },
  { id: 'siege', nom: 'Immeuble de bureaux', cat: 'commerce', size: 2, cost: 12000, inc: 75, jobs: 1000, time: 60, debPop: 4800 },
  { id: 'affaires', nom: 'Tour d\'affaires', cat: 'commerce', size: 2, cost: 70000, inc: 330, jobs: 4500, time: 150, debPop: 20000 },

  // --- industrie : rapporte gros mais gene les habitants voisins
  { id: 'ferme', nom: 'Ferme', cat: 'industrie', size: 2, cost: 300, inc: 4.5, jobs: 24, time: 10 },
  // cabane de bucheron : ses bucherons coupent les arbres marques par le joueur (voir bois.js)
  { id: 'bucheron', nom: 'Cabane de bûcheron', cat: 'industrie', size: 1, cost: 80, time: 5 },
  { id: 'scierie', nom: 'Scierie', cat: 'industrie', size: 1, cost: 1000, inc: 11, jobs: 48, time: 20,
    aura: { r: 2, pct: -10, cats: ['habitat'] } },
  { id: 'entrepot', nom: 'Entrepôt', cat: 'industrie', size: 2, cost: 6000, inc: 50, jobs: 120, time: 50,
    aura: { r: 2, pct: -10, cats: ['habitat'] } },
  { id: 'usine', nom: 'Usine', cat: 'industrie', size: 2, cost: 18000, inc: 130, jobs: 300, time: 80,
    aura: { r: 3, pct: -15, cats: ['habitat'] } },

  // --- services : ne rapportent rien directement, boostent le quartier
  { id: 'ecole', nom: 'École', cat: 'services', size: 1, cost: 1500, jobs: 32, time: 25,
    aura: { r: 5, pct: 15, cats: ['habitat'] } },                     // une ecole sert tout un quartier
  { id: 'pompiers', nom: 'Caserne', cat: 'services', size: 1, cost: 2800, jobs: 40, time: 30,
    aura: { r: 3, pct: 10, cats: TOUT } },
  { id: 'police', nom: 'Commissariat', cat: 'services', size: 1, cost: 4000, jobs: 40, time: 30,
    aura: { r: 3, pct: 12, cats: ['commerce'] } },
  { id: 'hopital', nom: 'Hôpital', cat: 'services', size: 2, cost: 14000, jobs: 240, time: 70,
    aura: { r: 3, pct: 20, cats: ['habitat'] } },
  // services funeraires (funeraire.js) : leurs corbillards vont chercher les
  // defunts chez eux. Cimetiere : des tombes qui se remplissent (on peut le
  // vider vers un crematorium). Crematorium : incinere chaque jour une partie
  // de ce qu'il recoit, plus de corbillards, mais il faut du courant.
  { id: 'cimetiere', nom: 'Cimetière', cat: 'services', size: 3, modele: 2, cost: 3000, jobs: 16, time: 25, debPop: 1200,
    funeraire: { corbillards: 3, places: 400 }, aura: { r: 2, pct: -5, cats: ['habitat'] } },
  { id: 'crematorium', nom: 'Crématorium', cat: 'services', size: 2, cost: 16000, jobs: 40, time: 50, debPop: 4000,
    funeraire: { corbillards: 5, salle: 60, four: 40 }, conso: { elec: 8 } },
  // completent les services facon Cities: Skylines
  { id: 'clinique', nom: 'Clinique', cat: 'services', size: 1, cost: 5000, jobs: 60, time: 30, debPop: 1500,
    aura: { r: 3, pct: 10, cats: ['habitat'] } },
  { id: 'lycee', nom: 'Lycée', cat: 'services', size: 2, cost: 12000, jobs: 90, time: 45, debPop: 2500,
    aura: { r: 6, pct: 15, cats: ['habitat'] } },
  { id: 'universite', nom: 'Université', cat: 'services', size: 3, modele: 2, cost: 90000, jobs: 320, time: 90, debPop: 10000,
    aura: { r: 8, pct: 18, cats: ['habitat', 'commerce'] } },
  // depot de deneigement : en hiver, ses chasse-neige limitent le verglas (moins d'accidents, on roule mieux)
  { id: 'deneigement', nom: 'Dépôt de déneigement', cat: 'services', size: 2, cost: 9000, jobs: 30, time: 30, debPop: 2000 },
  // banque : une seule par ville ; son niveau fixe les prets possibles (voir EQ.banque)
  { id: 'banque', nom: 'Banque', cat: 'services', size: 1, cost: 3000, jobs: 48, time: 30, unique: true },

  // --- transports en commun : les habitants proches vont au travail en bus,
  // en metro ou en train. transport : { r: rayon desservi, f: trajet multiplie par f }
  // Les bus ne passent que si la ville a un depot de bus.
  { id: 'arret_bus', nom: 'Arrêt de bus', cat: 'transport', size: 1, cost: 250, time: 5, debPop: 320, transport: { r: 4, f: 0.6, bus: true } },
  { id: 'depot_bus', nom: 'Dépôt de bus', cat: 'transport', size: 2, cost: 3500, jobs: 56, time: 30, debPop: 320 },
  { id: 'metro', nom: 'Station de métro', cat: 'transport', size: 1, cost: 22000, jobs: 48, time: 70, debPop: 6000, transport: { r: 6, f: 0.4 } },
  { id: 'tram', nom: 'Station de tramway', cat: 'transport', size: 1, cost: 7000, jobs: 20, time: 35, debPop: 3000, transport: { r: 5, f: 0.5 } },
  { id: 'depot_taxi', nom: 'Dépôt de taxis', cat: 'transport', size: 1, cost: 4000, jobs: 40, time: 25, debPop: 1500, transport: { r: 7, f: 0.75 } },
  { id: 'aeroport', nom: 'Aéroport', cat: 'transport', size: 4, modele: 2, cost: 1.5e6, jobs: 600, time: 240, debPop: 25000, tourisme: 25,
    aura: { r: 4, pct: -15, cats: ['habitat'] } },
  { id: 'gare', nom: 'Gare', cat: 'transport', size: 3, modele: 2, cost: 60000, jobs: 240, time: 120, debPop: 12000, tourisme: 8,
    transport: { r: 6, f: 0.5 } },

  // --- loisirs
  { id: 'parc', nom: 'Parc', cat: 'loisirs', size: 1, cost: 150, time: 3, sansRoute: true,
    aura: { r: 2, pct: 10, cats: ['habitat', 'commerce'] } },
  { id: 'cinema', nom: 'Cinéma', cat: 'loisirs', size: 1, cost: 7000, inc: 24, jobs: 48, time: 45,
    aura: { r: 2, pct: 10, cats: ['habitat'] } },
  { id: 'stade', nom: 'Stade', cat: 'loisirs', size: 3, modele: 2, cost: 50000, inc: 140, jobs: 300, time: 150,
    aura: { r: 4, pct: 15, cats: TOUT } },
  { id: 'foire', nom: 'Fête foraine', cat: 'loisirs', size: 3, modele: 2, cost: 95000, inc: 300, jobs: 300, time: 180,
    aura: { r: 3, pct: 20, cats: ['habitat', 'commerce'] } },

  // --- plage : uniquement sur le sable, une fois le terrain du bord de mer achete
  { id: 'parasols', nom: 'Parasols', cat: 'plage', size: 1, cost: 350, inc: 4, time: 6, plage: true, sansRoute: true },
  { id: 'glacier', nom: 'Glacier', cat: 'plage', size: 1, cost: 1200, inc: 11, jobs: 16, time: 15, plage: true },
  { id: 'secours', nom: 'Poste de secours', cat: 'plage', size: 1, cost: 2000, jobs: 16, time: 20, plage: true,
    aura: { r: 4, pct: 20, cats: ['plage'] } },
  { id: 'paillote', nom: 'Paillote', cat: 'plage', size: 1, cost: 5000, inc: 40, jobs: 32, time: 35, plage: true },

  // --- services publics : les tuyaux et les cables passent sous les rues.
  // service : ce que le batiment fournit (par seconde, au niveau 1) ; conso : ce qu'il consomme.
  // debPop : debloque quand la ville a deja compte autant d'habitants
  { id: 'eolienne', nom: 'Éolienne', cat: 'energie', size: 1, cost: 700, time: 10, debPop: 0, service: { elec: 30 }, sansRoute: true },
  { id: 'solaire', nom: 'Panneaux solaires', cat: 'energie', size: 2, cost: 1500, time: 15, debPop: 480, service: { elec: 130 }, sansRoute: true },
  { id: 'centrale_bois', nom: 'Centrale à bois', cat: 'energie', size: 3, modele: 2, cost: 15000, jobs: 40, time: 30, debPop: 800,
    service: { elec: 350 }, combustible: { res: 'bois', qte: 0.35 }, aura: { r: 3, pct: -10, cats: ['habitat'] } },
  { id: 'centrale_charbon', nom: 'Centrale à charbon', cat: 'energie', size: 3, modele: 2, cost: 90000, jobs: 120, time: 60, debPop: 3600,
    service: { elec: 1500 }, combustible: { res: 'charbon', qte: 0.8 }, aura: { r: 4, pct: -20, cats: ['habitat', 'commerce'] } },
  { id: 'nucleaire', nom: 'Centrale nucléaire', cat: 'energie', size: 4, modele: 2, cost: 900000, jobs: 480, time: 180, debPop: 12000,
    service: { elec: 7000 }, aura: { r: 3, pct: -10, cats: ['habitat'] } },
  { id: 'pompe', nom: 'Pompe à eau', cat: 'eau', size: 1, cost: 500, time: 8, debPop: 0, service: { eau: 110 }, conso: { elec: 5 }, cote: true },
  // station de pompage : beaucoup plus d'eau sur peu de place
  { id: 'station_pompage', nom: 'Station de pompage', cat: 'eau', size: 2, cost: 12000, jobs: 20, time: 25, debPop: 800, service: { eau: 1300 }, conso: { elec: 60 }, cote: true },
  { id: 'rejet', nom: 'Rejet d\'eaux usées', cat: 'eau', size: 1, cost: 400, time: 6, debPop: 0, plage: true, service: { egouts: 80 },
    aura: { r: 6, pct: -25, cats: ['habitat', 'plage'] } },
  { id: 'epuration', nom: 'Station d\'épuration', cat: 'eau', size: 3, modele: 2, cote: true, cost: 6000, jobs: 24, time: 25, debPop: 200,
    service: { egouts: 260 }, conso: { elec: 15 } },
  // grande usine de traitement des eaux : beaucoup plus d'eaux usees sur peu de
  // place (comme la station de pompage pour l'eau), mais gourmande en courant
  { id: 'traitement', nom: 'Usine de traitement des eaux', cat: 'eau', size: 2, cote: true, cost: 40000, jobs: 60, time: 45, debPop: 3000,
    service: { egouts: 1600 }, conso: { elec: 90 } },
  { id: 'decharge', nom: 'Décharge', cat: 'eau', size: 3, modele: 2, cost: 1000, jobs: 16, time: 10, debPop: 0, service: { dechets: 55 },
    stockage: 60000, aura: { r: 3, pct: -20, cats: ['habitat'] } },
  { id: 'incinerateur', nom: 'Incinérateur', cat: 'eau', size: 3, modele: 2, cost: 35000, jobs: 60, time: 50, debPop: 1600,
    service: { dechets: 320, elec: 60 }, aura: { r: 3, pct: -10, cats: ['habitat'] } },
  { id: 'mine', nom: 'Mine', cat: 'industrie', size: 1, cost: 1500, jobs: 40, time: 20, debPop: 1000, gisement: true },
  // foret exploitee : des rangees d'arbres plantes et coupes a tour de role.
  // Du bois sans fin, sans toucher aux forets sauvages (qui ne repoussent que lentement)
  { id: 'foret', nom: 'Forêt exploitée', cat: 'industrie', size: 3, cost: 4000, jobs: 24, time: 40, debPop: 300, foret: true,
    aura: { r: 2, pct: 6, cats: ['habitat'] } },

  // --- merveilles : elles ne rapportent rien elles-memes (ce sont des monuments
  // publics, qui coutent un peu d'entretien) mais attirent des touristes qui
  // depensent dans les commerces, loisirs et plages de toute la ville
  // (inc : la vente de billets aux visiteurs)
  { id: 'statue', nom: 'Grande statue', cat: 'special', size: 1, cost: 180000, time: 200, tourisme: 6, inc: 60, billets: true,
    aura: { r: 3, pct: 25, cats: TOUT } },
  { id: 'panorama', nom: 'Tour panoramique', cat: 'special', size: 1, cost: 450000, jobs: 160, time: 260, tourisme: 12, inc: 140, billets: true,
    aura: { r: 5, pct: 10, cats: TOUT } },
  { id: 'observatoire', nom: 'Observatoire', cat: 'special', size: 2, cost: 1.2e6, jobs: 240, time: 320, tourisme: 20, inc: 350, billets: true,
    aura: { r: 4, pct: 20, cats: TOUT } },
  { id: 'chateau', nom: 'Château', cat: 'special', size: 2, cost: 3.5e6, jobs: 320, time: 400, tourisme: 35, inc: 900, billets: true,
    aura: { r: 4, pct: 30, cats: TOUT } },

  // --- exclusifs des evenements de saison (retention.js) : debloques pour
  // toujours avec les jetons de l'evenement ; decor qui embellit le quartier
  { id: 'citrouille', nom: 'Citrouille géante', cat: 'loisirs', size: 1, cost: 6000, time: 10, exclusif: 'halloween', tourisme: 2, aura: { r: 3, pct: 12, cats: TOUT } },
  { id: 'sapin', nom: 'Grand sapin de Noël', cat: 'loisirs', size: 1, cost: 6000, time: 10, exclusif: 'noel', tourisme: 2, aura: { r: 3, pct: 12, cats: TOUT } },
  { id: 'arche_fleurs', nom: 'Arche fleurie', cat: 'loisirs', size: 1, cost: 6000, time: 10, exclusif: 'printemps', tourisme: 2, aura: { r: 3, pct: 12, cats: TOUT } },
  { id: 'chateau_sable', nom: 'Château de sable', cat: 'loisirs', size: 1, cost: 6000, time: 10, exclusif: 'ete', plage: true, tourisme: 2, aura: { r: 3, pct: 12, cats: TOUT } },

  // --- mairie : posee au depart, ne se construit pas
  // (la mairie ne « produit » pas d'argent : la ville recoit une dotation de l'Etat)
  { id: 'mairie', nom: 'Mairie', cat: 'services', size: 2, cost: 500, pop: 16, time: 20 }
];
// Les habitants et emplois ont ete multiplies par PV.ECHELLE (et un peu plus
// pour les tres gros batiments) pour des chiffres realistes : tout ce qui se
// compte par habitant (consommation, dotation, trafic, seuils) en tient compte.
PV.ECHELLE = 4;
PV.DEF = {};
for (const d of PV.DEFS) PV.DEF[d.id] = d;

// Un nouveau batiment a chaque niveau : l'ordre de cette liste est l'ordre
// de deblocage. Les deux premiers sont disponibles des le niveau 1.
PV.NIV_MAX = 3;                            // niveau maximum d'un batiment
// les installations (electricite, eau, egouts, dechets) montent jusqu'au niveau 6 :
// chaque niveau coute plus cher mais augmente davantage la capacite, et l'entretien
// grimpe moins vite. Mieux vaut en ameliorer quelques-unes que d'en poser partout.
PV.NIV_MAX_SERVICE = 6;
PV.nivMax = b => (PV.DEF[b.id] && PV.DEF[b.id].service ? PV.NIV_MAX_SERVICE : PV.NIV_MAX);
// Les batiments ou l'on habite et travaille evoluent tout seuls (comme dans
// Cities: Skylines) quand leur quartier est agreable ; les autres (services,
// centrales, merveilles...) s'ameliorent a la main.
PV.CATS_AUTO = ['habitat', 'commerce', 'industrie', 'plage'];
PV.evolueSeul = id => PV.CATS_AUTO.indexOf(PV.DEF[id].cat) >= 0;

PV.DEBLOCAGE = ['maison', 'boulangerie', 'parc', 'ferme', 'immeuble', 'restaurant', 'parasols', 'ecole', 'banque', 'scierie',
  'villa', 'supermarche', 'statue', 'glacier', 'pompiers', 'police', 'entrepot', 'hopital', 'panorama', 'secours', 'usine', 'cinema',
  'paillote', 'observatoire', 'tour', 'centre', 'stade', 'foire', 'chateau'];
PV.DEBLOCAGE.forEach((id, i) => { PV.DEF[id].debloc = Math.max(1, i); });
PV.DEF.mairie.debloc = Infinity;
PV.DEF.bucheron.debloc = 1;                // des le debut : il faut pouvoir degager les arbres
// services publics : debloques par la population (facon Cities: Skylines), pas par le niveau
for (const d of PV.DEFS) if (d.debPop !== undefined) d.debloc = 1;
for (const d of PV.DEFS) if (d.exclusif) d.debloc = 1;   // exclusifs : debloques par les jetons d'evenement
for (const d of PV.DEFS) {
  d.sansRoute = d.id !== 'mairie' && !d.pop && !d.jobs && !d.combustible && !d.gisement && !(d.service && d.service.dechets) && !d.transport;
}
PV.debloquesAuNiveau = n => PV.DEFS.filter(d => d.debloc === n);

// styles de route : le joueur les choisit pour toute la ville ou une partie
// matiere de la route, choisie au moment de la tracer (prix par case)
PV.STYLES_ROUTE = [
  { id: 'goudron', nom: 'Goudron', coul: '#56595e', prix: 12 },
  { id: 'paves', nom: 'Pavés', coul: '#8a8272', prix: 20 },
  { id: 'terre', nom: 'Terre battue', coul: '#9a7a52', prix: 6 },
  // avenue : absorbe deux fois plus de voitures (contre les embouteillages)
  { id: 'avenue', nom: 'Avenue', coul: '#45484d', prix: 45 },
  // rue double : deux voies dans chaque sens, separees par un terre-plein
  { id: 'double', nom: 'Rue double', coul: '#3a5a3a', prix: 70 }
];
PV.prixStyle = id => (PV.STYLES_ROUTE.find(s => s.id === id) || PV.STYLES_ROUTE[0]).prix;

// ---------------------------------------------------------------- paliers
const NOMS = ['Hameau', 'Village', 'Bourg', 'Ville', 'Grande ville', 'Cité', 'Métropole', 'Mégalopole'];
const ROMAINS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
PV.NIVEAUX_PAR_PALIER = 5;
PV.nomPalier = function (p) {
  if (p < NOMS.length) return NOMS[p];
  // au-dela : Megalopole II, III... sans fin
  const n = p - NOMS.length + 2;
  return NOMS[NOMS.length - 1] + ' ' + (ROMAINS[n] || n);
};
PV.palierDe = niveau => Math.floor((niveau - 1) / PV.NIVEAUX_PAR_PALIER);
// Chaque palier debloque quelque chose (facon Cities: Skylines) : une prime,
// des avantages ci-dessous, les batiments de ses niveaux, +12 % de revenus.
PV.AVANTAGES = [
  { id: 'taxes', palier: 1, ico: '💰', nom: 'Réglage des taxes' },
  { id: 'paves', palier: 1, ico: '🛣️', nom: 'Routes pavées' },
  { id: 'prets', palier: 2, ico: '🏦', nom: 'Prêts à la banque' },
  { id: 'sout', palier: 2, ico: '⚡', nom: 'Lignes électriques enterrées' },
  { id: 'avenue', palier: 3, ico: '🛣️', nom: 'Avenues et rues doubles (contre les embouteillages)' },
  { id: 'defi4', palier: 3, ico: '🎯', nom: 'Un 4e défi du jour' },
  { id: 'cargo4', palier: 4, ico: '🚢', nom: 'Une offre de cargo de plus au port' },
  { id: 'carte', palier: 5, ico: '🎁', nom: 'Une carte de plus dans chaque coffre' },
  { id: 'prudence', palier: 3, ico: '🚒', nom: 'Catastrophes deux fois moins fréquentes' },
  { id: 'pret', palier: 7, ico: '🏦', nom: 'Un prêt de plus à la banque' }
];
PV.palierAvantage = id => { if (id === 'double') id = 'avenue'; const a = PV.AVANTAGES.find(x => x.id === id); return a ? a.palier : 0; };
PV.avantage = id => PV.palier() >= PV.palierAvantage(id);
PV.primePalier = p => Math.round(1500 * Math.pow(4, p - 1));
// styles de route reserves a un palier
PV.styleDispo = id => (id === 'paves' || id === 'avenue' ? PV.avantage(id) : id === 'double' ? PV.avantage('avenue') : true);

// ---------------------------------------------------------------- formules
PV.EQ = {
  argentDepart: 1500,
  // rythme de progression (mesure avec outils/simulation.js)
  // xp pour passer n -> n+1 : vite au debut, puis la courbe s'adoucit apres le
  // niveau 12 (sinon, vers 20-35 min de jeu, plus rien ne tombait pendant 15 min)
  xpNiveau: n => Math.round(60 * Math.pow(1.55, Math.min(n, 12) - 1) * Math.pow(1.42, Math.max(0, n - 12))),
  xpRevenu: 0.02,                                              // xp par piece gagnee
  xpDepense: 0.3,                                              // xp par piece depensee a construire
  // un batiment de plus du meme type coute plus cher : pousse a varier
  prixConstruction: (d, deja) => Math.round(d.cost * Math.pow(1.08, deja)),
  prixAmelioration: (d, niv) => Math.round(d.service ? d.cost * [1.3, 2, 3.2, 5, 7.5][Math.min(4, niv - 1)] : d.cost * 1.6 * Math.pow(2.3, niv - 1)),
  // 3 niveaux seulement, mais chacun compte : x1, x2,5, x6 (les anciens batiments
  // montes plus haut gardent leur niveau)
  multNiveau: niv => (niv <= 3 ? [1, 2.5, 6][Math.max(0, niv - 1)] : 6 * Math.pow(2.05, niv - 3)),
  multAura: niv => 1 + 0.25 * (niv - 1),
  // chaque palier : +12 % de revenus et -10 % de temps de construction
  multPalier: p => Math.pow(1.12, p),
  tempsConstruction: (d, niv, p) => Math.max(1, d.time * Math.pow(1.55, niv - 1) * Math.pow(0.9, p)),
  prixTerrain: () => 10000,                                    // tous les terrains au meme prix
  // bois : un feuillu donne 2 buches, un sapin 3 ; la souche repousse en arbre apres 12 min
  bois: { feuillu: 2, sapin: 3, repousse: 12 * 60, prix: 12, marche: 1.5, coupe: 5 },
  // depenses de la ville, en pieces / seconde : entretien des batiments et des routes
  // (les monuments coutent moins a entretenir que leur prix ne le laisse penser)
  entretien: (d, niv) => d.cost * (d.cat === 'special' ? 0.0001 : 0.00045) * Math.pow(d.service ? 1.6 : 1.9, niv - 1),
  // dotation de l'Etat a la commune, par seconde : une part fixe et une part par habitant
  dotation: (pop, palier) => (1.5 + pop * 0.001) * Math.pow(1.12, palier),
  entretienRoute: 0.03,
  // les services coutent plus cher a faire tourner quand la ville grandit (palier)
  multEntretien: p => 1.6 * Math.pow(1.12, p),            // (meme rythme que les revenus : sinon deficits en fin de partie)
  prixRoute: 12,                                               // route tracee a la main, par case
  // banque : plus elle est amelioree, plus on peut emprunter (nombre, montant) et moins c'est cher
  banque: niv => ({
    prets: Math.min(5, niv),                                   // prets en cours en meme temps
    minutes: 8 + 6 * niv,                                      // plafond = minutes de revenus
    taux: Math.max(0.02, 0.16 - 0.03 * (niv - 1)),             // interets sur toute la duree
    duree: 10 * 60                                             // remboursement en 10 min de jeu
  }),
};
PV.MAX = 96;             // grille interne (carte agrandie vers l'est)
PV.C = 32;               // centre
// Terrains : la carte est decoupee en parcelles de 8x8. Montagnes au nord et a
// l'ouest, collines a l'est ; parcelles 1 a 10 en largeur, 1 a 6 en hauteur.
PV.PARCELLE = 8;
PV.ZONE = { min: 8, max: 56, xmax: 88 };   // cases constructibles un jour (max : en y, xmax : en x)
PV.TERRAINS_DEPART = ['3,3', '4,3', '3,4', '4,4'];
// route nationale : du tunnel (dans la montagne, en haut) jusqu'a la mairie
PV.TUNNEL = { x: 33, y: 7 };

// ---------------------------------------------------------------- littoral
// En bas a gauche, la couronne est remplacee par une plage puis l'ocean.
PV.PLAGE = 56;                          // premiere rangee de sable (y)
PV.MER = 58;                            // premiere rangee d'eau (y)
PV.PORT = { x0: 26, x1: 35, y0: 56, y1: 63 };
// renovation du port, etape par etape
PV.ETAPES_PORT = [
  { nom: 'Réparer le quai', ico: '🪵', argent: 8000, niveau: 5 },
  { nom: 'Remettre en état la grue et l\'entrepôt', ico: '🏗️', argent: 30000, niveau: 7 },
  { nom: 'Remettre le bateau à flot', ico: '⛵', argent: 80000, niveau: 9 }
];
// iles a explorer : position (en cases, au large), exploration, batiment special, petit jeu
PV.ILES = [
  { id: 'mouettes', nom: 'Île aux Mouettes', x: 17, y: 67, r: 2.3, explo: { argent: 3000, duree: 60 },
    special: { id: 'phare', nom: 'Phare', ico: '🗼', argent: 30000, effet: '+10 % sur tous les revenus' },
    jeu: { id: 'peche', nom: 'Pêche', ico: '🎣' } },
  { id: 'palmiers', nom: 'Île aux Palmiers', x: 35, y: 73, r: 2.8, explo: { argent: 25000, duree: 180 },
    special: { id: 'hotel', nom: 'Hôtel de plage', ico: '🏨', argent: 150000, effet: 'rapporte de l\'argent en continu' },
    jeu: { id: 'tresor', nom: 'Chasse au trésor', ico: '💎' } },
  { id: 'volcan', nom: 'Île du Volcan', x: 53, y: 66, r: 3, explo: { argent: 150000, duree: 360 },
    special: { id: 'temple', nom: 'Temple ancien', ico: '🏛️', argent: 800000, effet: '+25 % d\'expérience gagnée' },
    jeu: { id: 'memoire', nom: 'Mémoire', ico: '🃏' } },
  { id: 'vents', nom: 'Île aux Vents', x: 70, y: 70, r: 2.6, explo: { argent: 400000, duree: 420 },
    special: { id: 'eolien', nom: 'Parc éolien en mer', ico: '🌬️', argent: 1.5e6, effet: 'jusqu\'à +600 ⚡ d\'électricité gratuite (selon le vent)' },
    jeu: { id: 'peche', nom: 'Pêche', ico: '🎣' } },
  { id: 'cristal', nom: 'Île de Cristal', x: 86, y: 65, r: 2.4, explo: { argent: 1e6, duree: 480 },
    special: { id: 'grotte', nom: 'Mine de cristal', ico: '💠', argent: 4e6, effet: 'rapporte beaucoup en continu' },
    jeu: { id: 'tresor', nom: 'Chasse au trésor', ico: '💎' } },
  { id: 'tortues', nom: 'Île aux Tortues', x: 100, y: 74, r: 3.2, explo: { argent: 3e6, duree: 540 },
    special: { id: 'reserve', nom: 'Réserve naturelle', ico: '🐢', argent: 1e7, effet: '+15 % d\'habitants qui veulent venir' },
    jeu: { id: 'memoire', nom: 'Mémoire', ico: '🃏' } }
];
// iles a batir (sur la grille) : on y construit avec le menu Construire, les
// navettes y amenent habitants, employes et visiteurs. Explorables des que le
// port est renove, dans n'importe quel ordre.
PV.ILES.push(
  { id: 'merveilles', nom: 'Île des Merveilles', x: 48.5, y: 86.5, r: 4.6, terrain: 'merveilles', libreAcces: true,
    explo: { argent: 60000, duree: 200 }, jeu: { id: 'tresor', nom: 'Chasse au trésor', ico: '💎' } },
  { id: 'grande', nom: 'Grande Île', x: 21, y: 88, r: 5.6, terrain: 'tout', libreAcces: true,
    explo: { argent: 120000, duree: 260 }, jeu: { id: 'peche', nom: 'Pêche', ico: '🎣' } },
  { id: 'verte', nom: 'Île Verte', x: 77, y: 87, r: 5.2, terrain: 'tout', libreAcces: true,
    explo: { argent: 250000, duree: 320 }, jeu: { id: 'memoire', nom: 'Mémoire', ico: '🃏' } }
);
// navettes : une partie des billets et un ticket par passager ; elles coutent un entretien
PV.NAVETTES = { max: 4, prix: 15000, croissance: 2.5, entretien: 5, base: 2, parBatiment: 1.5 };
PV.ATTENTE_JEU = 5 * 60;                // secondes entre deux parties d'un meme petit jeu

// ---------------------------------------------------------------- services de la ville
// consommation par habitant et par emploi ; la mairie fournit un petit reseau
// de depart (assez pour un hameau). Les pages "Gestion" expliquent tout au joueur.
PV.SERVICES = [
  { id: 'elec', nom: 'Électricité', ico: '⚡', unite: 'MW' },
  { id: 'eau', nom: 'Eau', ico: '💧', unite: 'm³' },
  { id: 'egouts', nom: 'Égouts', ico: '🚽', unite: 'm³' },
  { id: 'dechets', nom: 'Déchets', ico: '🗑️', unite: 't' }
];
PV.EQ.services = {
  habitant: { elec: 0.05, eau: 0.0625, egouts: 0.0375, dechets: 0.0375 },
  emploi: { elec: 0.0875, eau: 0.0375, egouts: 0.02, dechets: 0.05 },
  mairie: { elec: 10, eau: 30, egouts: 30, dechets: 12 },
  // capacite d'une installation selon son niveau (1 a 6)
  multNiveau: niv => [1, 2.2, 4, 7, 12, 20][Math.max(0, Math.min(5, niv - 1))],
  // factures payees par chaque habitant desservi (par seconde, x palier, x tarif)
  factures: { elec: 0.015, eau: 0.012, egouts: 0.006, dechets: 0.007 },
  prixImport: 0.12,                 // par MW et par seconde (x palier)
  prixExport: 0.05,
  margeExport: 1.5,                 // une centrale qui exporte rapporte au moins 1,5 fois ce qu'elle coute
  achatCombustible: 1.3,            // combustible achete si pas de stock : prix de vente x 1,3
  reseaux: 0.01                     // entretien des tuyaux et cables, par case de route
};
// budget : les depenses de la ville par poste (facon Cities: Skylines). Les
// batiments prives (logements, commerces, industrie) ne coutent rien a la ville.
PV.BUDGET = [
  { id: 'elec', ico: '⚡', nom: 'Électricité', ids: ['eolienne', 'solaire', 'centrale_bois', 'centrale_charbon', 'nucleaire'] },
  { id: 'eau', ico: '💧', nom: 'Eau', ids: ['pompe', 'station_pompage'] },
  { id: 'egouts', ico: '🚽', nom: 'Traitement des eaux usées', ids: ['rejet', 'epuration', 'traitement'] },
  { id: 'dechets', ico: '🗑️', nom: 'Collecte et traitement des déchets', ids: ['decharge', 'incinerateur'] },
  { id: 'sante', ico: '🏥', nom: 'Santé (cliniques et hôpitaux)', ids: ['clinique', 'hopital'] },
  { id: 'funeraire', ico: '🪦', nom: 'Cimetières et crématoriums', ids: ['cimetiere', 'crematorium'] },
  { id: 'police', ico: '🚓', nom: 'Police', ids: ['police'] },
  { id: 'pompiers', ico: '🚒', nom: 'Pompiers et secours', ids: ['pompiers', 'secours'] },
  { id: 'ecoles', ico: '🎓', nom: 'Écoles primaires', ids: ['ecole'] },
  { id: 'lycees', ico: '🎓', nom: 'Lycées', ids: ['lycee'] },
  { id: 'universites', ico: '🎓', nom: 'Universités', ids: ['universite'] },
  { id: 'bus', ico: '🚌', nom: 'Bus', ids: ['arret_bus', 'depot_bus'] },
  { id: 'metro', ico: '🚇', nom: 'Métro', ids: ['metro'] },
  { id: 'tram', ico: '🚋', nom: 'Tramways', ids: ['tram'] },
  { id: 'trains', ico: '🚆', nom: 'Trains', ids: ['gare'] },
  { id: 'maritime', ico: '🚢', nom: 'Transports maritimes', ids: [] },
  { id: 'aerien', ico: '✈️', nom: 'Transports aériens', ids: ['aeroport'] },
  { id: 'routes', ico: '🛣️', nom: 'Entretien des routes', ids: [] },
  { id: 'neige', ico: '❄️', nom: 'Déneigement', ids: ['deneigement'] },
  { id: 'parcs', ico: '🌳', nom: 'Parcs et espaces de loisirs', ids: ['parc', 'arche_fleurs', 'citrouille', 'sapin', 'chateau_sable'] },
  { id: 'loisirs', ico: '🏟️', nom: 'Bâtiments de loisirs', ids: ['cinema', 'stade', 'foire'] },
  { id: 'taxis', ico: '🚕', nom: 'Taxis', ids: ['depot_taxi'] },
  { id: 'speciaux', ico: '🏛️', nom: 'Bâtiments spéciaux (merveilles, banque)', ids: ['statue', 'panorama', 'observatoire', 'chateau', 'banque'] }
];
PV.posteBudget = {};
for (const p of PV.BUDGET) for (const id of p.ids) PV.posteBudget[id] = p.id;

// lignes electriques : les routes portent deja l'electricite (et l'eau, les
// egouts) ; les lignes relient ce qui est loin des routes, et la haute
// tension raccorde la ville a la grande ligne qui traverse la carte au nord.
PV.LIGNES = [
  { id: 'bt', nom: 'Ligne basse tension', court: 'Basse tension', prix: 8, entretien: 0.01, aerienne: true },
  { id: 'ht', nom: 'Ligne haute tension', court: 'Haute tension', prix: 40, entretien: 0.04, aerienne: true, haute: true },
  { id: 'sout', nom: 'Ligne haute tension enterrée', court: 'Enterrée', prix: 150, entretien: 0.06, haute: true }
];
PV.TUYAUX = [
  { id: 'eau', nom: 'Canalisation d\'eau', court: 'Canalisation', prix: 10, entretien: 0.01, service: 'eau' },
  { id: 'egout', nom: 'Égout', court: 'Égout', prix: 14, entretien: 0.012, service: 'egouts' }
];
PV.PRIX_ROND_POINT = 200;                                 // rond-point pose sur un carrefour
PV.LIGNE_REGIONALE = { y: 13, pas: 4, decale: 2 };       // grande ligne : rangee y, un pylone toutes les 4 cases

// minerais : gisements dans le sol, extraits par les mines
PV.MINERAIS = [
  { id: 'charbon', nom: 'Charbon', ico: '⚫', prix: 6, couleur: '#2a2a2e' },
  { id: 'fer', nom: 'Fer', ico: '🟤', prix: 10, couleur: '#9a5a3a' },
  { id: 'or', nom: 'Or', ico: '🟡', prix: 45, couleur: '#e8c040' }
];
PV.EQ.mine = 0.35;                  // unites extraites par seconde au niveau 1
PV.EQ.foret = 0.6;                  // buches par seconde d'une foret exploitee au niveau 1
// taxes : de 0 a 30 %. Plus elles sont hautes, plus elles rapportent par
// batiment, mais moins les gens veulent venir et moins les commerces tournent.
PV.TAXES = [
  { id: 'habitat', nom: 'Habitations', ico: '🏠' },
  { id: 'commerce', nom: 'Commerces', ico: '🛒' },
  { id: 'industrie', nom: 'Industrie', ico: '🏭' }
];
PV.EQ.taxeDefaut = 12;
PV.EQ.activite = t => Math.max(0.1, Math.min(1.5, 1.5 - t / 24));   // 1 a 12 %


// evolution automatique (voir PV.CATS_AUTO)
PV.EQ.evolution = {
  seuil: [0, 0.65, 0.85]                   // qualite du quartier pour passer au niveau 2, puis 3 (immediat)
};
})(window.PV = window.PV || {});
