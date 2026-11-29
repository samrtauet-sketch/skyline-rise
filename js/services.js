// ============================================================
//  Petite Ville - services publics, population, taxes, minerais
//  - electricite, eau, egouts, dechets : les tuyaux et les cables passent
//    sous les rues, chaque batiment relie au reseau est desservi. Il suffit
//    de produire assez pour tout le monde.
//  - l'electricite qui manque peut s'importer, le surplus s'exporter.
//  - les habitants arrivent petit a petit (camions par le tunnel), selon
//    l'envie de venir : services, taxes, emplois, cadre de vie. Si la ville
//    ne plait pas, les logements restent vides, voire se vident.
//  - taxes reglables par type de batiment ; mines sur les gisements.
// ============================================================
'use strict';
(function (PV) {
const S = () => PV.etat(), EQ = PV.EQ, SV = () => EQ.services;

// ---------------------------------------------------------------- reglages
function reglages() {
  const s = S();
  if (!s.taxes) s.taxes = { habitat: EQ.taxeDefaut, commerce: EQ.taxeDefaut, industrie: EQ.taxeDefaut };
  if (!s.energie) s.energie = { importer: true, exporter: true };
  if (!s.minerais) s.minerais = { charbon: 0, fer: 0, or: 0 };
  return s;
}
// sous zero, la taxe devient une subvention : la ville paie au lieu d'encaisser
PV.TAXE_MIN = -10;
PV.taxe = cat => reglages().taxes[cat] ?? EQ.taxeDefaut;
PV.reglerTaxe = (cat, t) => {
  if (!PV.avantage('taxes')) return;               // reglage debloque au palier Village
  reglages().taxes[cat] = Math.max(PV.TAXE_MIN, Math.min(30, Math.round(t))); bilan = null;
};
// tarif de chaque facture (electricite, eau, egouts, dechets), en % du prix
// normal, de 0 a 200 (l'ancien tarif unique d'une sauvegarde vaut pour tous)
PV.FACTURES = [
  { id: 'elec', ico: '⚡', nom: 'Électricité', poids: 0.3 },
  { id: 'eau', ico: '💧', nom: 'Eau', poids: 0.3 },
  { id: 'egouts', ico: '🚽', nom: 'Eaux usées', poids: 0.2 },
  { id: 'dechets', ico: '🗑️', nom: 'Déchets', poids: 0.2 }
];
function tarifs() {
  const s = reglages();
  if (!s.tarifs) { const t = s.tarif ?? 100; s.tarifs = { elec: t, eau: t, egouts: t, dechets: t }; delete s.tarif; }
  return s.tarifs;
}
PV.tarif = k => tarifs()[k] ?? 100;
PV.reglerTarif = (k, t) => { tarifs()[k] = Math.max(0, Math.min(200, Math.round(t / 10) * 10)); bilan = null; };
PV.reglerEnergie = (cle, v) => { reglages().energie[cle] = !!v; bilan = null; };
// categorie fiscale d'un batiment. Seuls les batiments prives (logements,
// commerces, boutiques de plage, industrie) paient des taxes, ou touchent une
// subvention quand la taxe passe sous zero. Les batiments publics (services,
// reseaux, loisirs, merveilles...) sont a la charge de la mairie : ni taxes ni subventions.
const CAT_TAXE = { habitat: 'habitat', commerce: 'commerce', plage: 'commerce', industrie: 'industrie' };
PV.catTaxe = id => (PV.estPrive(PV.DEF[id]) && CAT_TAXE[PV.DEF[id].cat]) || null;
// effet des taxes sur ce que rapporte un batiment : le taux, fois l'activite
// (qui baisse quand la taxe monte). 1 au taux par defaut.
PV.multTaxe = function (id) {
  const c = PV.catTaxe(id);
  if (!c) return 1;
  const t = PV.taxe(c);
  // habitations : le revenu suit exactement le taux (24 % rapporte deux fois
  // 12 %) ; le prix a payer : les familles rallent et demenagent (bonheur.js).
  // Commerces et industrie : au-dessus de 12 %, l'activite ralentit (le mieux
  // vers 18 %, et 30 % rapporte moins que 12 %)
  if (c !== 'habitat' && t > EQ.taxeDefaut) return t / EQ.taxeDefaut * EQ.activite(t);
  return t / EQ.taxeDefaut;
};


// ---------------------------------------------------------------- bilan des services
// production et besoins de chaque service, recalcules quelques fois par seconde
let bilan = null, bilanT = 0;
const niveauMult = b => SV().multNiveau(Math.max(1, b.niv));
// cout de production d'un MW d'une centrale, par seconde : son entretien et
// son combustible (compte au prix d'achat, meme s'il vient des reserves).
// Soleil et vent : sur leur production moyenne de la plus mauvaise saison (la nuit
// et l'hiver, un panneau produit peu mais coute son entretien), pour qu'ils soient
// rentables chaque jour de l'annee, meme en plein hiver.
const PRODUCTION_MOYENNE = { solaire: 0.075, eolienne: 0.3 };
function coutParMW(b) {
  const d = PV.DEF[b.id], cap = d.service.elec * niveauMult(b) * (PRODUCTION_MOYENNE[b.id] || 1);
  if (!(cap > 0)) return 0;
  let c = PV.entretien(b);
  if (d.combustible) c += d.combustible.qte * niveauMult(b) * (d.combustible.res === 'bois' ? PV.prixBois() : PV.prixMinerai(d.combustible.res)) * SV().achatCombustible;
  return c / cap;
}
function calculer() {
  const s = reglages(), sv = SV(), st = PV.stats();
  const prod = { elec: 0, eau: 0, egouts: 0, dechets: 0 }, besoin = { elec: 0, eau: 0, egouts: 0, dechets: 0 };
  for (const k in prod) { prod[k] += sv.mairie[k]; besoin[k] += st.pop * sv.habitant[k] + st.jobsOccupes * sv.emploi[k]; }
  const combustible = { bois: 0, charbon: 0 }, producteurs = [], toits = [];
  let dechargePleine = 0, decharges = 0;
  for (const b of s.bats) {
    const d = PV.DEF[b.id];
    if (b.niv < 1) continue;
    const m = niveauMult(b);
    if (d.service) {
      // un producteur loin des routes doit etre relie par une ligne
      let ok = d.sansRoute && d.service.elec && !PV.raccordeElec(b) ? 0 : 1;
      if ((d.service.eau && !PV.raccorde(b, 'eau')) || (d.service.egouts && !PV.raccorde(b, 'egouts'))) ok = 0;
      if (d.cote && !PV.auBordEau(b)) ok = 0;            // loin de l'eau : rien a pomper
      if (d.cote && ok) ok *= PV.partageCote(b);        // voisines collees : elles se partagent l'eau
      if (PV.horsService && PV.horsService(b)) ok = 0;   // en feu, en panne ou inonde
      if (d.stockage) { decharges++; if ((b.rempli || 0) >= d.stockage * m) { ok = 0; dechargePleine++; } }
      // eoliennes et panneaux : la production suit le vent, le soleil et la saison
      const f = PV.facteurMeteo(b.id);
      for (const k in d.service) { const cap = d.service[k] * m * ok * (k === 'elec' ? f : 1); prod[k] += cap; producteurs.push({ b, k, cap }); }
    }
    if (d.conso) for (const k in d.conso) besoin[k] += d.conso[k] * m;
    // panneaux solaires sur le toit
    if (b.solaireToit && !(PV.horsService && PV.horsService(b))) {
      const cap = PV.puissanceToit(b) * PV.facteurSolaire();
      prod.elec += cap;
      if (cap > 0) toits.push({ b, cap });
    }
  }
  if (PV.etatIle && PV.etatIle('vents').construit) prod.elec += 600 * PV.facteurEolien();       // parc eolien en mer
  const r = {};
  for (const k in prod) r[k] = besoin[k] > 0 ? Math.min(1, prod[k] / besoin[k]) : 1;
  // electricite : on importe ce qui manque, on exporte le surplus (si choisi)
  const manque = Math.max(0, besoin.elec - prod.elec), surplus = Math.max(0, prod.elec - besoin.elec);
  const palier = EQ.multPalier(PV.palier());
  const region = PV.raccordeRegion();
  const importe = region && s.energie.importer ? manque : 0, exporte = region && s.energie.exporter ? surplus : 0;
  if (importe) r.elec = 1;
  // Utilisation de chaque producteur : on ne fait tourner que ce qu'il faut,
  // les plus propres d'abord (une centrale a charbon ne sert qu'en appoint).
  // Le courant exporte compte comme utilise. Un batiment a l'arret ne
  // pollue pas et ne brule pas de combustible (voir PV.utilisation).
  const usage = new Map(), sale = id => { const e = PV.emission(id) || {}; return (e.air || 0) + (e.eau || 0) + (e.bruit || 0) * 0.3; };
  const reste = {};
  for (const k in besoin) reste[k] = Math.max(0, besoin[k] - sv.mairie[k]) + (k === 'elec' ? exporte : 0);
  producteurs.sort((a, b) => sale(a.b.id) - sale(b.b.id));
  for (const p of producteurs) {
    const pris = Math.min(p.cap, reste[p.k]);
    reste[p.k] -= pris;
    usage.set(p.b, Math.max(usage.get(p.b) || 0, p.cap > 0 ? pris / p.cap : 0));
  }
  // Vente du courant : une centrale qui exporte est toujours rentable. Chacune
  // revend son courant au moins 1,5 fois ce qu'il lui coute a produire
  // (entretien + combustible), ou au prix du marche s'il est plus haut. Les MW
  // vendus sont d'abord ceux des centrales les mieux payees : ainsi une centrale
  // de plus rapporte toujours au moins 1,5 fois ce qu'elle coute.
  let gainExport = 0, vendu = 0;
  const prixBase = sv.prixExport * palier;
  if (exporte > 0) {
    const offres = producteurs.filter(p => p.k === 'elec' && p.cap > 0)
      .map(p => ({ cap: p.cap, prix: Math.max(prixBase, sv.margeExport * coutParMW(p.b)) }))
      // panneaux sur les toits : rentables eux aussi, meme en hiver
      .concat(toits.map(t => ({ cap: t.cap, prix: Math.max(prixBase, sv.margeExport * PV.entretienToit(t.b) / Math.max(1e-6, PV.puissanceToit(t.b) * PRODUCTION_MOYENNE.solaire)) })))
      .sort((a, b) => b.prix - a.prix);
    for (const o of offres) {
      const part = Math.min(o.cap, exporte - vendu);
      if (part <= 0) break;
      vendu += part; gainExport += part * o.prix;
    }
    gainExport += Math.max(0, exporte - vendu) * prixBase;     // parc eolien en mer (sans entretien)
  }
  for (const b of s.bats) {
    const d = PV.DEF[b.id];
    if (b.niv >= 1 && d.combustible) combustible[d.combustible.res] += d.combustible.qte * niveauMult(b) * (d.service ? usage.get(b) || 0 : 1);
  }
  // combustible : pris dans les stocks, sinon achete (un peu plus cher)
  const achat = {
    bois: combustible.bois > 0 && (s.bois ? s.bois.quantite : 0) < combustible.bois ? combustible.bois * PV.prixBois() * sv.achatCombustible : 0,
    charbon: combustible.charbon > 0 && s.minerais.charbon < combustible.charbon ? combustible.charbon * PV.prixMinerai('charbon') * sv.achatCombustible : 0
  };
  bilan = {
    prod, besoin, r, combustible, achat, usage, importe, exporte, dechargePleine, decharges, region, producteurs,
    nonRaccordes: s.bats.filter(b => b.niv >= 1 && PV.DEF[b.id].service && ((PV.DEF[b.id].sansRoute && PV.DEF[b.id].service.elec && !PV.raccordeElec(b)) ||
      (PV.DEF[b.id].service.eau && !PV.raccorde(b, 'eau')) || (PV.DEF[b.id].service.egouts && !PV.raccorde(b, 'egouts')))).length,
    coutImport: importe * sv.prixImport * palier,
    gainExport,
    // fonctionnement general : sans courant ou sans eau, tout tourne au ralenti
    // (petite ville protegee : pas de ralentissement)
    mult: 1 - PV.rigueur() * 0.6 * (1 - Math.min(r.elec, r.eau))
  };
  // factures : chaque habitant desservi paie ce qu'il consomme
  bilan.factures = {}; bilan.facturesTotal = 0;
  for (const k in sv.factures) { const v = st.pop * sv.factures[k] * Math.min(1, bilan.r[k]) * palier * PV.tarif(k) / 100; bilan.factures[k] = v; bilan.facturesTotal += v; }
  bilan.attrait = attrait(st);
  return bilan;
}
PV.bilanServices = () => {
  if (!bilan || performance.now() - bilanT > 500) { bilanT = performance.now(); calculer(); }
  return bilan;
};
PV.invaliderServices = () => { bilan = null; };

// ---------------------------------------------------------------- problemes de chaque batiment
// Comme dans Cities: Skylines, une icone au-dessus des batiments qui manquent
// de quelque chose. Les services sont comptes pour toute la ville : quand il
// en manque X %, ce sont les X % de batiments les plus loin d'un producteur
// qui en sont prives.
const MANQUES = [
  { k: 'elec', ico: '⚡', txt: 'Pas d\'électricité' },
  { k: 'eau', ico: '💧', txt: 'Pas d\'eau courante' },
  { k: 'egouts', ico: '🚽', txt: 'Les égouts débordent' },
  { k: 'dechets', ico: '🗑️', txt: 'Les poubelles ne sont pas ramassées' }
];
let manques = null, manquesDe = null;
function calculerManques(bl) {
  manques = new Map(); manquesDe = bl;
  const s = reglages(), clients = s.bats.filter(b => b.niv >= 1 && !b.chantier && PV.estPrive(PV.DEF[b.id]));
  const mairie = s.bats.find(b => b.id === 'mairie');
  for (const m of MANQUES) {
    const r = bl.r[m.k];
    if (!(r < 0.995) || !clients.length) continue;
    const sources = bl.producteurs.filter(p => p.k === m.k && p.cap > 0).map(p => p.b);
    if (mairie) sources.push(mairie);
    const dist = b => sources.reduce((d, p) => Math.min(d, Math.abs(p.x - b.x) + Math.abs(p.y - b.y)), 1e9);
    const tri = clients.map(b => [b, dist(b)]).sort((a, c) => c[1] - a[1] || c[0].x - a[0].x || c[0].y - a[0].y);
    const n = Math.ceil((1 - r) * tri.length);
    for (let i = 0; i < n; i++) { const l = manques.get(tri[i][0]) || []; l.push(m); manques.set(tri[i][0], l); }
  }
}
PV.manquesBat = function (b) {
  const bl = PV.bilanServices();
  if (manquesDe !== bl) calculerManques(bl);
  return manques.get(b) || [];
};
// le probleme le plus urgent d'un batiment (null si tout va bien)
PV.problemeBat = function (b) {
  if (PV.feuSur(b)) return { ico: '🔥', fond: '#c9503f', txt: 'En feu' };
  if (PV.panneSur(b)) return { ico: '🔧', fond: '#c9503f', txt: 'En panne' };
  if (PV.inonde(b)) return { ico: '🌊', fond: '#3a8ad0', txt: 'Inondé' };
  if (b.niv < 1 || b.chantier) return null;
  if (!PV.desservi(b)) return { ico: '🛣️', fond: '#c9503f', txt: 'Plus de route' };
  const mq = PV.manquesBat(b);
  if (mq.length) return { ico: mq[0].ico, fond: mq[0].k === 'eau' ? '#3a8ad0' : mq[0].k === 'elec' ? '#d09a20' : mq[0].k === 'egouts' ? '#7a5a3a' : '#5a7a3a', txt: mq[0].txt };
  if (PV.attenteDefunt(b) > PV.ATTENTE_DEFUNT) return { ico: '🪦', fond: '#55505e', txt: 'Un défunt attend le corbillard' };
  if (PV.DEF[b.id].cat === 'habitat') {
    const bo = PV.bonheur(b);
    if (bo.raisons.some(x => x.id === 'eau' && x.pts <= -10)) return { ico: '🚱', fond: '#3a8ad0', txt: 'Eau polluée' };
    if (PV.tropMalheureux(b)) return { ico: '🙁', fond: '#c9503f', txt: 'Habitants malheureux : ils veulent partir' };
  }
  return null;
};
// part de son activite qu'un batiment fait vraiment tourner (0 a 1) : ce qui
// pollue pollue d'autant (une centrale qui tourne a moitie fume a moitie)
PV.utilisation = function (b, st) {
  const d = PV.DEF[b.id];
  if (b.niv < 1 || b.chantier || (PV.horsService && PV.horsService(b))) return 0;
  if (d.service) return bilan ? bilan.usage.get(b) || 0 : 1;
  if (b.id === 'bucheron') return S().aCouper && S().aCouper.length ? 1 : 0;   // personne a couper : la cabane est calme
  if (!PV.desservi(b)) return 0;
  if (d.jobs) return Math.min(1, (st || PV.stats()).eff);   // sans ouvriers, les machines tournent moins
  return 1;
};
PV.multServices = () => (PV.bilanServices() ? bilan.mult : 1);
// ce que coutent (ou rapportent) les services a la seconde : import, combustible achete, export
PV.coutServices = () => { const b = PV.bilanServices(); return b.coutImport + b.achat.bois + b.achat.charbon; };
PV.gainServices = () => { const b = PV.bilanServices(); return b.gainExport + b.facturesTotal; };

// ---------------------------------------------------------------- envie de venir
// entre 0 (personne ne veut venir) et ~1,5 (tout le monde veut venir)
function attrait(st) {
  const b = bilan || {}, r = b.r || { elec: 1, eau: 1, egouts: 1, dechets: 1 };
  const services = Math.pow(r.elec * r.eau, 0.7) * Math.pow(r.egouts * r.dechets, 0.35);
  // emplois : des emplois libres attirent
  const libres = st.jobs - st.pop;
  let emplois = Math.max(0.7, Math.min(1.3, 0.95 + libres / (st.pop * 0.8 + 30 * PV.ECHELLE)));
  // commerces et industrie aides (taxes negatives) : des entreprises s'installent, l'emploi attire
  const aide = Math.max(0, -PV.taxe('commerce')) + Math.max(0, -PV.taxe('industrie'));
  emplois *= 1 + aide * 0.015;
  // le bouche-a-oreille : des habitants heureux donnent envie de venir
  // (taxes, bruit, pollution, trajets... sont dans leur humeur, voir bonheur.js)
  const humeur = PV.bonheurVille ? PV.bonheurVille() : 60;
  const reputation = Math.max(1 - 0.8 * PV.rigueur(), Math.min(1.4, humeur / 60));
  const reserve = PV.etatIle && PV.etatIle('tortues').construit ? 1.15 : 1;
  return { total: Math.sqrt(services) * emplois * reputation * reserve, services, emplois, reputation, humeur };
}

// ---------------------------------------------------------------- arrivees et departs
// Les nouveaux habitants arrivent en famille, par camion depuis le tunnel ;
// les logements se remplissent petit a petit. Quand la ville deplait, des
// habitants s'en vont (sans bruit) et les logements se vident.
let reserveArrivees = 0, delaiCamion = 0, horloge = 0;
PV.fluxHabitants = { arrivees: 0, departs: 0 };
function logementsLibres() {
  return S().bats.filter(b => PV.capacite(b) - (b.hab || 0) - (b.venant || 0) >= 1 && PV.desservi(b) && !(PV.tropMalheureux && PV.tropMalheureux(b)));
}
PV.majPopulation = function (dt) {
  const s = reglages(), st = PV.stats(), bl = PV.bilanServices(), a = bl.attrait.total;
  const libre = st.capacite - st.pop;
  // flux par seconde
  let arrivees = 0, departs = 0;
  if (libre > 0.5) arrivees = a * PV.ECHELLE * (0.45 + 0.035 * Math.sqrt(st.pop / PV.ECHELLE) + Math.min(libre / PV.ECHELLE, 400) * 0.004);
  // les departs se decident famille par famille, selon leur humeur (bonheur.js)
  departs = PV.departsParMin ? PV.departsParMin() / 60 : 0;
  PV.fluxHabitants.arrivees = PV.fluxHabitants.arrivees * 0.98 + arrivees * 0.02;
  PV.fluxHabitants.departs = PV.fluxHabitants.departs * 0.98 + departs * 0.02;
  reserveArrivees = Math.min(reserveArrivees + arrivees * dt, Math.max(4 * PV.ECHELLE, libre));
  delaiCamion -= dt;
  // une famille (2 a 6 personnes, plus grosse si beaucoup attendent) monte dans un camion
  while (reserveArrivees >= 2 && delaiCamion <= 0) {
    const liste = logementsLibres();
    if (!liste.length) { reserveArrivees = 0; break; }
    const b = PV.choisirLogement ? PV.choisirLogement(liste) : liste[(Math.random() * liste.length) | 0];
    const place = PV.capacite(b) - (b.hab || 0) - (b.venant || 0);
    const n = Math.max(1, Math.min(Math.floor(place), Math.floor(reserveArrivees), 2 + Math.floor(reserveArrivees / 8)));
    reserveArrivees -= n;
    b.venant = (b.venant || 0) + n;
    if (!(PV.emmenager && PV.emmenager(b, n))) PV.arriveeFamille(b, n);
    delaiCamion = PV.camionsEnRoute && PV.camionsEnRoute() > 5 ? 1.5 : 0.35;
  }
  // deces naturels : environ 2 habitants sur 10 000 par jour, moins avec un hopital
  const hopital = s.bats.some(b => b.id === 'hopital' && b.niv >= 1 && !(PV.horsService && PV.horsService(b)));
  reserveDeces += st.pop * PV.TAUX_DECES * (hopital ? 0.6 : 1) * dt * PV.MIN_PAR_SECONDE / 1440;
  while (reserveDeces >= 1) { reserveDeces--; PV.deces(1, false); }
  // logements detruits ou retrogrades : le surplus s'en va
  for (const b of s.bats) if ((b.hab || 0) > PV.capacite(b)) b.hab = PV.capacite(b);
  s.popMax = Math.max(s.popMax || 0, Math.round(PV.stats().pop));
};
// deces : un habitant de moins dans un logement au hasard (la place se libere
// pour de nouveaux arrivants) ; on compte les morts naturelles et celles de la route
PV.TAUX_DECES = 0.0002;
let reserveDeces = 0;
PV.deces = function (n, accident) {
  const s = reglages();
  if (!s.deces) s.deces = { naturels: 0, accidents: 0, morts: 0, jour: 0, auj: 0, hier: 0 };
  const d = s.deces, jour = Math.floor((s.horloge || 0) / 1440);
  if (d.jour !== jour) { d.hier = d.jour === jour - 1 ? d.auj : 0; d.auj = 0; d.jour = jour; }
  let morts = 0;
  for (let i = 0; i < n; i++) {
    const log = s.bats.filter(b => (b.hab || 0) >= 1 && b.id !== 'mairie');
    if (!log.length) break;
    const b = log[(Math.random() * log.length) | 0];
    b.hab -= 1; morts++;
    if (PV.nouveauDefunt) PV.nouveauDefunt(b);       // il attend le corbillard (funeraire.js)
  }
  if (accident) d.morts += morts; else d.naturels += morts;
  d.auj += morts;
  return morts;
};
PV.bilanDeces = () => reglages().deces || { naturels: 0, accidents: 0, morts: 0, auj: 0, hier: 0 };
// une famille arrive dans son logement (a l'arrivee du camion)
PV.arriveeFamille = function (b, n) {
  b.venant = Math.max(0, (b.venant || 0) - n);
  if (S().bats.indexOf(b) < 0) return;
  b.hab = Math.min(PV.capacite(b), (b.hab || 0) + n);
};

// ---------------------------------------------------------------- mines et minerais
PV.prixMinerai = id => Math.round(PV.MINERAIS.find(m => m.id === id).prix * EQ.multPalier(PV.palier()));
PV.stockMinerai = id => reglages().minerais[id] || 0;
PV.ajouterMinerai = (id, n) => { const m = reglages().minerais; m[id] = Math.max(0, (m[id] || 0) + n); };
PV.vendreMinerais = function (id) {
  const s = reglages();
  const n = Math.floor(s.minerais[id] || 0);
  if (n <= 0) return { ok: false, raison: 'Rien à vendre' };
  const gain = n * PV.prixMinerai(id);
  s.minerais[id] -= n;
  PV.gagner(gain);
  return { ok: true, n, gain };
};
// minerai sous une mine (le gisement le plus riche de son emprise)
PV.mineraiDe = b => PV.gisement(b.x, b.y);
PV.boisForet = b => EQ.foret * EQ.multNiveau(Math.max(1, b.niv));

// ---------------------------------------------------------------- meteo et energies renouvelables
// soleil : rien la nuit, le maximum a midi, bien plus en ete qu'en hiver
PV.facteurSolaire = function () {
  const h = PV.heureJeu(), jour = h < 6 || h > 20 ? 0 : Math.sin((h - 6) / 14 * Math.PI);
  const t = PV.anneeFrac();
  return jour * (0.6 + 0.4 * Math.cos((t - 0.47) * 2 * Math.PI));
};
// vent : suit la force du vent du moment ; un peu plus fort en hiver
PV.facteurEolien = function () {
  const v = PV.vent ? PV.vent().f : 0.55, t = PV.anneeFrac();
  return Math.min(1.3, Math.max(0.15, (v - 0.2) * 1.8)) * (1 + 0.2 * Math.cos(t * 2 * Math.PI));
};
PV.facteurMeteo = id => (id === 'eolienne' ? PV.facteurEolien() : id === 'solaire' ? PV.facteurSolaire() : 1);

// ---------------------------------------------------------------- une seconde de services
// combustible preleve, dechets stockes, minerais extraits, energie importee ou exportee
PV.majServices = function (dt) {
  const s = reglages(), bl = PV.bilanServices(), st = PV.stats();
  // combustible
  if (bl.combustible.bois > 0 && s.bois && s.bois.quantite >= bl.combustible.bois * dt) s.bois.quantite -= bl.combustible.bois * dt;
  if (bl.combustible.charbon > 0 && s.minerais.charbon >= bl.combustible.charbon * dt) s.minerais.charbon -= bl.combustible.charbon * dt;
  // les dechets se tassent et se decomposent : une decharge se vide lentement
  // (pleine, sans rien recevoir, elle est vide en une demi-heure de jeu). Sans
  // ca, elle restait pleine pour toujours et la ville croulait sous les ordures
  for (const b of s.bats) {
    const d = PV.DEF[b.id];
    if (b.niv >= 1 && d.stockage && b.rempli > 0) b.rempli = Math.max(0, b.rempli - d.stockage * niveauMult(b) * dt / 1800);
  }
  // les decharges se remplissent de ce qu'elles recoivent
  const aTraiter = bl.besoin.dechets;
  let incin = 0;
  for (const b of s.bats) if (b.niv >= 1 && b.id === 'incinerateur') incin += PV.DEF.incinerateur.service.dechets * niveauMult(b);
  let resteDechets = Math.max(0, aTraiter - SV().mairie.dechets - incin);
  for (const b of s.bats) {
    const d = PV.DEF[b.id];
    if (b.niv < 1 || !d.stockage || resteDechets <= 0) continue;
    const cap = d.service.dechets * niveauMult(b), max = d.stockage * niveauMult(b);
    if ((b.rempli || 0) >= max) continue;
    const pris = Math.min(cap, resteDechets);
    b.rempli = Math.min(max, (b.rempli || 0) + pris * dt);
    resteDechets -= pris;
  }
  // mines : une production par seconde selon le gisement et le niveau
  for (const b of s.bats) {
    if (b.id !== 'mine' || b.niv < 1) continue;
    const m = PV.mineraiDe(b);
    if (m) s.minerais[m] = (s.minerais[m] || 0) + EQ.mine * EQ.multNiveau(b.niv) * Math.min(1, st.eff + 0.2) * dt;
  }
  // forets exploitees : du bois en continu, sans abattre les arbres de la carte
  for (const b of s.bats) {
    if (b.id !== 'foret' || b.niv < 1 || (PV.horsService && PV.horsService(b)) || !PV.desservi(b)) continue;
    PV.stockBois();
    const n = PV.boisForet(b) * Math.min(1, st.eff + 0.2) * dt;
    s.bois.quantite += n; s.bois.total = (s.bois.total || 0) + n;
  }
  // argent : import, achats de combustible, export
  const net = PV.gainServices() - PV.coutServices();
  if (net > 0) PV.gagner(net * dt, true); else S().argent += net * dt;
  horloge += dt;
};
// ---------------------------------------------------------------- evolution automatique
// Qualite du quartier d'un batiment (0 a ~1,2) : services de la ville, bonus de
// quartier (parcs, ecoles, hopitaux... moins la pollution), acces a la route,
// et logements occupes ou postes pourvus.
PV.qualite = function (b) {
  const bl = PV.bilanServices(), r = bl.r, d = PV.DEF[b.id], st = PV.stats();
  const services = Math.min(r.elec, r.eau) * (0.6 + 0.4 * Math.min(r.egouts, r.dechets));
  const quartier = d.pop && PV.humeur && b.id !== 'mairie' ? Math.min(1.2, PV.humeur(b) / 100 * 1.25)
    : Math.max(0, Math.min(1.2, 0.55 + PV.aura(b) / 55));
  const rempli = d.pop ? Math.min(1, PV.occupation(b) / 0.9) : d.jobs ? Math.min(1, st.eff / 0.9) : 1;
  const acces = PV.desservi(b) ? 1 : 0;
  const taxes = 1;                       // les taxes ne jouent pas sur le quartier
  return { q: services * quartier * rempli * acces * taxes, services, quartier, rempli, acces, taxes };
};
// a chaque seconde : les batiments bien places progressent vers le niveau suivant
let horlogeEvo = 0;
PV.majEvolution = function (dt) {
  horlogeEvo += dt;
  if (horlogeEvo < 1) return;
  const pas = horlogeEvo; horlogeEvo = 0;
  const E = EQ.evolution, monte = [], baisse = [];
  for (const b of S().bats) {
    if (b.niv < 1 || b.chantier || !PV.evolueSeul(b.id)) continue;
    const q = PV.qualite(b).q;
    if (b.niv < PV.NIV_MAX && q >= E.seuil[b.niv]) { b.niv++; b.mal = 0; monte.push(b); continue; }
    // quartier tres degrade (taxes trop hautes, services coupes...) : au bout d'une minute il perd un niveau
    if (b.niv > 1 && q < E.seuil[b.niv - 1] * 0.7 && PV.rigueur() >= 1) { b.mal = (b.mal || 0) + pas; if (b.mal >= 60) { b.niv--; b.mal = 0; baisse.push(b); } }
    else b.mal = 0;
  }
  if (monte.length || baisse.length) { PV.invaliderAuras(); PV.invaliderServices(); }
  if (monte.length) PV.notifier('evolution', monte);
  if (baisse.length) PV.notifier('regression', baisse);
};
// Petite ville protegee : tant qu'elle a moins de PV.PROTECTION habitants,
// personne ne demenage, les quartiers ne regressent pas et un manque de
// services ne ralentit rien (le joueur apprend sans etre puni).
PV.PROTECTION = 2000;
PV.villeProtegee = () => PV.stats().pop < PV.PROTECTION;
// puis les difficultes arrivent peu a peu jusqu'a 3 200 habitants (0 = protegee, 1 = normale)
PV.rigueur = () => Math.max(0, Math.min(1, (PV.stats().pop - PV.PROTECTION) / (300 * PV.ECHELLE)));
// remise a zero (nouvelle partie)
PV.oublierServices = () => { bilan = null; reserveArrivees = 0; delaiCamion = 0; };

})(window.PV = window.PV || {});
