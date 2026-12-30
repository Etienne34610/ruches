// Règles métier apicoles.
import * as db from './db.js';

export const TYPES_RUCHE = ['Ruche Dadant', 'Ruchette', 'Ruche RBC', 'Autre'];
export const STATUTS = ['Production', 'En ponte', 'Essaim', 'À surveiller', 'Orpheline', 'Reine à changer', 'Hivernage', 'Vide', 'Morte', 'Vendue'];
export const INACTIFS = ['Vide', 'Morte', 'Vendue'];
export const FORCES = ['Faible', 'Moyenne', 'Forte', 'Très forte'];
export const METEOS = ['Soleil', 'Nuageux', 'Pluie', 'Vent', 'Froid', 'Chaud'];
export const RACES = ['Inconnue', 'Buckfast', 'Noire', 'Carnica', 'Italienne', 'Caucasienne', 'Locale'];
export const COULEURS = ['Non marquée', 'Blanc', 'Jaune', 'Rouge', 'Vert', 'Bleu'];
export const ORIGINES_REINE = ['Élevage interne', 'Achat', 'Essaimage', 'Remérage naturel', 'Inconnue'];
export const CADRES = { couvain: 'Couvain', miel: 'Miel', pollen: 'Pollen', batis: 'Bâtis vides', gaufres: 'Gaufrés' };
export const PRODUITS_SANITAIRES = ['Apivar', 'VarroMed', 'Acide oxalique', 'Thymol', 'Comptage varroa', 'Autre'];
export const NOURRITURES = ['Sirop', 'Candi', 'Candi protéiné', 'Miel et eau', 'Autre'];
export const TYPES_MIEL = ['Printemps', 'Acacia', 'Tilleul', 'Châtaignier', 'Été', 'Lavande', 'Bruyère', 'Toutes fleurs'];
export const ARTICLES = [
  ['Corps de ruche', 'u'], ['Corps de ruchette', 'u'], ['Corps RBC', 'u'], ['Hausses', 'u'], ['Cadres bâtis', 'u'],
  ['Cadres gaufrés', 'u'], ['Cadres nus', 'u'], ['Partitions', 'u'], ['Nourrisseurs', 'u'], ['Reines en réserve', 'u'],
  ['Cire brute', 'kg'], ['Cire épurée', 'kg'], ['Feuilles gaufrées', 'u'], ['Pots', 'u'], ['Matériel divers', 'u']];

// Année apicole : la couleur de marquage suit le code international.
export const couleurAnnee = a => ['Bleu', 'Blanc', 'Jaune', 'Rouge', 'Vert'][a % 5];

export const aujourdhui = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const dateFr = d => d ? d.split('-').reverse().join('/') : '—';
export const num = v => v === '' || v == null || isNaN(+String(v).replace(',', '.')) ? null : +String(v).replace(',', '.');
export const somme = (l, f) => Math.round(l.reduce((s, x) => s + (num(f(x)) || 0), 0) * 100) / 100;
const plus = (a, b) => Math.max(0, (num(a) || 0) + b);

export const ruches = () => db.liste('ruche').sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'fr', { numeric: true }));
export const rucheParNumero = n => ruches().find(r => String(r.numero).toLowerCase() === String(n).toLowerCase());
export const rucher = id => db.lire(id)?.nom || 'Sans rucher';
export const estActive = r => !INACTIFS.includes(r.statut);
export const reineDe = id => db.liste('reine').find(q => q.rucheId === id && !q.dateFin);
export const prochainNumero = () => String(Math.max(0, ...db.liste('ruche').map(r => parseInt(r.numero) || 0)) + 1);

export function historique(rucheId) {
  const types = ['visite', 'operation', 'traitement', 'recolte', 'pesee', 'tache', 'controle', 'mesure'];
  return types.flatMap(db.liste).filter(e => e.rucheId === rucheId)
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt.localeCompare(a.updatedAt));
}
export const stock = article => somme(db.liste('stock').filter(s => s.article === article), s => s.quantite);
const mvt = (article, quantite, motif, date) => ({ type: 'stock', article, quantite, motif, date });
const op = (rucheId, nature, detail, date) => ({ type: 'operation', rucheId, rucherId: db.lire(rucheId)?.rucherId, nature, detail, date });

export async function creerRuche(d) {
  if (!d.numero) throw new Error('Numéro de ruche obligatoire.');
  if (rucheParNumero(d.numero)) throw new Error(`La ruche ${d.numero} existe déjà.`);
  const r = { ...d, type: 'ruche', id: db.uid(), numero: String(d.numero) };
  await db.sauver(r, op(r.id, 'Création', `${r.modele || ''} ${r.origine || ''}`.trim(), r.dateCreation || aujourdhui()));
  return r;
}

export const MOTIFS_DEPLACEMENT = ['Transhumance', 'Retour de transhumance', 'Hivernage', 'Stockage', 'Réorganisation'];
// Déplace plusieurs ruches vers un rucher ; une ligne d'historique datée par ruche.
export async function deplacer({ ruches, rucherId, date = aujourdhui(), motif }) {
  if (!ruches?.length) throw new Error('Choisissez au moins une ruche.');
  if (!db.lire(rucherId)) throw new Error('Choisissez le rucher d’arrivée.');
  const a = ruches.map(id => db.lire(id)).filter(r => r && r.rucherId !== rucherId);
  if (!a.length) throw new Error('Ces ruches sont déjà dans ce rucher.');
  await db.sauver(...a.flatMap(r => [{ ...r, rucherId }, { ...op(r.id, 'Déplacement', `${rucher(r.rucherId)} → ${rucher(rucherId)}`, date), rucherId, motif: motif || null }]));
  return a.length;
}

// Modification d'une ruche avec trace des déplacements, changements de contenant et de partitions.
export async function modifierRuche(id, champs, date = aujourdhui()) {
  const a = db.lire(id), n = { ...a, ...champs };
  const autre = db.liste('ruche').find(r => r.id !== id && String(r.numero) === String(n.numero));
  if (autre) throw new Error(`La ruche ${n.numero} existe déjà.`);
  const ops = [];
  if (n.rucherId !== a.rucherId) ops.push({ ...op(id, 'Déplacement', `${rucher(a.rucherId)} → ${rucher(n.rucherId)}`, date), rucherId: n.rucherId });
  if (n.modele !== a.modele) ops.push(op(id, 'Changement de contenant', `${a.modele || '—'} → ${n.modele}`, date));
  if (num(n.partitions) !== num(a.partitions)) ops.push(op(id, 'Partitions', `${a.partitions ?? '—'} → ${n.partitions}`, date));
  if (n.statut !== a.statut) ops.push(op(id, 'Statut', `${a.statut || '—'} → ${n.statut}`, date));
  await db.sauver(n, ...ops);
}

// Visite : les valeurs observées (set) ou ajoutées (delta) mettent à jour la ruche et les stocks.
export async function enregistrerVisite(v) {
  const r = db.lire(v.rucheId);
  if (!r) throw new Error('Choisissez une ruche.');
  const maj = { ...r }, stocks = [];
  for (const k of Object.keys(CADRES)) {
    if (num(v[k]) != null) maj[k] = num(v[k]);
    const d = num(v.ajouts?.[k]) || 0;
    if (d) {
      maj[k] = plus(maj[k], d);
      if (k === 'batis') stocks.push(mvt('Cadres bâtis', -d, `Ruche ${r.numero}`, v.date));
      if (k === 'gaufres') stocks.push(mvt('Cadres gaufrés', -d, `Ruche ${r.numero}`, v.date));
    }
  }
  for (const [k, article] of [['hausses', 'Hausses'], ['partitions', 'Partitions']]) {
    if (num(v[k]) != null) maj[k] = num(v[k]);
    const d = num(v.ajouts?.[k]) || 0;
    if (d) { maj[k] = plus(maj[k], d); stocks.push(mvt(article, -d, `Ruche ${r.numero}`, v.date)); }
  }
  if (v.force) maj.force = v.force;
  if (v.statut) maj.statut = v.statut;
  // Une visite antidatée ne doit pas écraser l'état actuel.
  const recente = !r.derniereVisite || v.date >= r.derniereVisite;
  const cadres = num(v.cadresAbeilles);
  if (recente) {
    if (cadres != null) { maj.cadresAbeilles = cadres; maj.force = forceDepuisCadres(cadres); v.force = maj.force; }
    for (const k of ['qualiteReine', 'sanitaire', 'reserves', 'humeur', 'couvain']) if (v[k]) maj[k] = v[k];
  } else if (cadres != null) v.force = forceDepuisCadres(cadres);
  if (recente) maj.derniereVisite = v.date;
  const visite = { ...v, type: 'visite', rucherId: r.rucherId };
  // Les notes de testage données pendant la visite deviennent des mesures (une ligne par critère).
  const mesures = [['douceur', num(v.douceur)], ['epargne', num(v.epargne)], ['essaimage', v.essaimage === 'Oui' ? 1 : v.essaimage === 'Non' ? 4 : null]]
    .filter(([, x]) => x != null).map(([critere, valeur]) => ({ type: 'mesure', rucheId: r.id, rucherId: r.rucherId, critere, valeur, date: v.date, meteo: v.meteo || null }));
  await db.sauver(visite, ...(recente ? [maj] : []), ...stocks, ...mesures);
}

// Réglages de colonie (modifiables dans Réglages → Calendrier des visites).
export const COLONIE_DEFAUT = { faible: 4, forte: 6, rouge: 1.5, ageReine: 3 };
export const reglageColonie = () => ({ ...COLONIE_DEFAUT, ...(db.lire('reglage-calendrier')?.colonie || {}) });
// Force d'une colonie d'après le nombre de cadres occupés par les abeilles : moins de 4 faible, 4 à 6 moyenne, plus de 6 forte.
export function forceDepuisCadres(n) {
  n = num(n);
  if (n == null) return null;
  const c = reglageColonie();
  return n < c.faible ? 'Faible' : n <= c.forte ? 'Moyenne' : 'Forte';
}
// Contrôle extérieur : un coup d'œil devant la ruche, sans l'ouvrir.
export async function enregistrerControle({ rucheIds, date = aujourdhui(), notes }) {
  const l = rucheIds.map(id => db.lire(id)).filter(Boolean);
  if (!l.length) throw new Error('Choisissez au moins une ruche.');
  await db.sauver(...l.map(r => ({ type: 'controle', rucheId: r.id, rucherId: r.rucherId, date, notes: notes || null })));
  return l.length;
}

// Mesure de testage : douceur (1 à 4), essaimage (1 = a essaimé, 4 = non), hygiénisme (% de cellules nettoyées), varroa (nombre sur l'échantillon), épargne (1 à 5).
export async function enregistrerMesure({ rucheId, critere, valeur, date = aujourdhui(), detail = null, meteo = null, notes = null }) {
  const r = db.lire(rucheId);
  if (!r) throw new Error('Choisissez une ruche.');
  const v = num(valeur);
  if (v == null || v < 0) throw new Error('Valeur à saisir.');
  return db.sauver({ type: 'mesure', rucheId, rucherId: r.rucherId, critere, valeur: v, date, detail, meteo, notes });
}

// Parcours d'une reine : liste des ruches où elle a vécu (les anciennes saisies n'ont qu'une ligne, déduite de la ruche et des dates).
export const parcoursDe = q => q.historique?.length ? q.historique : (q.rucheId || q.dateIntro) ? [{ rucheId: q.rucheId || null, du: q.dateIntro || null, au: q.dateFin || null, motif: q.motifFin || null }] : [];
// Fin de la vie d'une reine dans sa ruche actuelle (remérage, réunion, retrait).
export const fermer = (q, date, motif) => ({ ...q, rucheId: q.rucheId, dateFin: date, motifFin: motif || q.motifFin || null,
  historique: parcoursDe(q).map((p, i, l) => i === l.length - 1 && !p.au ? { ...p, au: date, motif: motif || null } : p) });

// Causes de fin d'une reine (mort ou retrait) et de mort d'une colonie.
export const MOTIFS_FIN_REINE = ['Cause inconnue', 'Maladie', 'Varroa', 'Frelon asiatique', 'Faim', 'Froid / humidité', 'Pillage', 'Prédateur (autre)', 'Écrasée / accident', 'Disparue (orpheline)', 'Essaimage', 'Remérage', 'Remplacement', 'Âge', 'Mauvaise ponte', 'Agressivité', 'Réunion', 'Vendue', 'Mort de la colonie'];
export const CAUSES_COLONIE = ['Cause inconnue', 'Famine', 'Varroa / virus', 'Maladie (loque, nosema…)', 'Frelon asiatique', 'Pillage', 'Orpheline / bourdonneuse', 'Froid / humidité', 'Essaimage / désertion', 'Pesticides', 'Vol / vandalisme'];
export const numeroReineLibre = (n, sauf) => !n || !db.liste('reine').some(x => x.id !== sauf && String(x.numeroReine || '').trim().toLowerCase() === String(n).trim().toLowerCase());
// Fin de colonie : statut Morte, date et cause, et fin de sa reine avec la même cause.
export async function finColonie(rucheId, { date = aujourdhui(), cause = 'Cause inconnue', notes = '' } = {}) {
  const r = db.lire(rucheId); if (!r) throw new Error('Ruche introuvable.'); const q = reineDe(rucheId), lot = [];
  lot.push({ ...r, statut: 'Morte', dateMort: date, causeMort: cause });
  lot.push({ ...op(rucheId, 'Statut', `${r.statut || '—'} → Morte`, date), cause, notes: notes || null });
  if (q) lot.push({ ...fermer(q, date, cause), notesFin: notes || null });
  await db.sauver(...lot);
}

export async function remplacerReine(rucheId, reine, motif, date = aujourdhui(), dateFinAncienne = null) {
  const r = db.lire(rucheId), ancienne = reineDe(rucheId), lot = [];
  if (!reine.reineId && reine.numeroReine && !numeroReineLibre(reine.numeroReine)) throw new Error(`Le numéro de reine ${reine.numeroReine} existe déjà.`);
  // Reine déjà connue (en élevage ou en réserve) : on la place, on ne crée pas de doublon.
  if (reine.reineId) { const base = db.lire(reine.reineId); if (!base) throw new Error('Reine introuvable.'); const { reineId, depuisStock, ...autres } = reine; reine = { ...base, ...(autres.mereId ? { mereId: autres.mereId } : {}) }; }
  if (ancienne && ancienne.id !== reine.id) lot.push(fermer(ancienne, dateFinAncienne || date, motif));
  const prec = parcoursDe(reine).map((p, i, l) => i === l.length - 1 && !p.au ? { ...p, au: date, motif: 'Déplacée' } : p);
  lot.push({ ...reine, type: 'reine', rucheId, dateIntro: date, dateFin: null, motifFin: null, etat: reine.etat === 'Vierge' ? 'Vierge' : 'Pondeuse', historique: [...prec, { rucheId, du: date, au: null, motif: null }] });
  lot.push(op(rucheId, ancienne ? 'Remérage' : 'Introduction de reine',
    `${reine.race || ''} ${reine.annee || ''} ${motif || ''}`.trim(), date));
  if (reine.depuisStock) lot.push(mvt('Reines en réserve', -1, `Ruche ${r.numero}`, date));
  if (['Orpheline', 'Reine à changer'].includes(r.statut)) lot.push({ ...r, statut: 'En ponte' });
  await db.sauver(...lot);
}

export async function creerEssaim({ sourceId, numero, rucherId, modele, preleve = {}, gaufres = 0, date = aujourdhui() }) {
  const s = db.lire(sourceId);
  if (!s) throw new Error('Choisissez la ruche source.');
  if (!numero) throw new Error('Numéro du nouvel essaim obligatoire.');
  if (rucheParNumero(numero)) throw new Error(`La ruche ${numero} existe déjà.`);
  const n = { type: 'ruche', id: db.uid(), numero: String(numero), rucherId, modele, statut: 'Essaim', origine: `Essaim de la ${s.numero}`,
    dateCreation: date, hausses: 0, partitions: 0 };
  const maj = { ...s }, pris = [];
  for (const k of Object.keys(CADRES)) {
    const q = num(preleve[k]) || 0;
    if (!q) continue;
    if (num(s[k]) != null && q > num(s[k])) throw new Error(`La ruche ${s.numero} n'a que ${s[k]} cadre(s) : ${CADRES[k]}.`);
    n[k] = q; pris.push(`${q} ${CADRES[k].toLowerCase()}`);
    if (num(s[k]) != null) maj[k] = num(s[k]) - q;
  }
  const g = num(gaufres) || 0;
  if (g) n.gaufres = (n.gaufres || 0) + g;
  const corps = modele === 'Ruchette' ? 'Corps de ruchette' : modele === 'Ruche RBC' ? 'Corps RBC' : 'Corps de ruche';
  const detail = pris.join(', ') || 'sans détail des cadres';
  await db.sauver(n, maj, op(s.id, 'Division', `Essaim ${numero} : ${detail}`, date),
    { ...op(null, 'Création d’essaim', `Depuis la ruche ${s.numero} : ${detail}`, date), rucheId: n.id, rucherId },
    mvt(corps, -1, `Essaim ${numero}`, date), ...(g ? [mvt('Cadres gaufrés', -g, `Essaim ${numero}`, date)] : []));
  return n;
}

export async function reunir(sourceId, cibleId, date = aujourdhui()) {
  if (sourceId === cibleId) throw new Error('Choisissez deux ruches différentes.');
  const s = db.lire(sourceId), c = db.lire(cibleId), maj = { ...c }, vide = { ...s, statut: 'Vide', hausses: 0 };
  for (const k of [...Object.keys(CADRES), 'hausses']) {
    if (num(s[k]) != null) maj[k] = plus(c[k], num(s[k]));
    if (k in CADRES) vide[k] = 0;
  }
  const q = reineDe(sourceId);
  await db.sauver(maj, vide, op(cibleId, 'Réunion', `A reçu la ruche ${s.numero}`, date),
    op(sourceId, 'Réunion', `Réunie à la ruche ${c.numero}`, date),
    ...(q ? [fermer(q, date, 'Réunion')] : []));
}

export async function renforcer(donneurId, receveurId, cadre, quantite, date = aujourdhui()) {
  const d = db.lire(donneurId), r = db.lire(receveurId), q = num(quantite);
  if (!d || !r || d.id === r.id) throw new Error('Choisissez deux ruches différentes.');
  if (!(q > 0)) throw new Error('Indiquez le nombre de cadres.');
  if (num(d[cadre]) != null && q > d[cadre]) throw new Error(`La ruche ${d.numero} n'a que ${d[cadre]} cadre(s).`);
  const txt = `${q} cadre(s) ${CADRES[cadre].toLowerCase()}`;
  await db.sauver({ ...r, [cadre]: plus(r[cadre], q) }, num(d[cadre]) != null ? { ...d, [cadre]: d[cadre] - q } : d,
    op(r.id, 'Renforcement', `Reçu ${txt} de la ${d.numero}`, date), op(d.id, 'Renforcement', `Donné ${txt} à la ${r.numero}`, date));
}

export async function enregistrerRecolte(d) {
  const r = db.lire(d.rucheId);
  if (!r) throw new Error('Choisissez une ruche.');
  // Pesée d'une hausse : poids brut moins la tare (par hausse).
  const poids = num(d.poids) ?? (num(d.brut) != null ? Math.round((num(d.brut) - (num(d.tare) || 0) * (num(d.nbHausses) || 1)) * 100) / 100 : null);
  if (!(poids > 0 && poids < 200)) throw new Error('Poids récolté à saisir (entre 0 et 200 kg).');
  await db.sauver({ ...d, type: 'recolte', poids, rucherId: r.rucherId });
}

export async function mouvementStock(article, quantite, motif, date = aujourdhui()) {
  if (!num(quantite)) throw new Error('Quantité à saisir.');
  await db.sauver(mvt(article, num(quantite), motif, date));
}
// Cire : brute → épurée → feuilles gaufrées, en un seul geste.
export async function transformerCire(de, quantiteDe, vers, quantiteVers, date = aujourdhui()) {
  const a = num(quantiteDe), b = num(quantiteVers);
  if (!(a > 0 && b > 0)) throw new Error('Indiquez les deux quantités.');
  if (a > stock(de)) throw new Error(`Stock insuffisant : ${stock(de)} en « ${de} ».`);
  await db.sauver(mvt(de, -a, `Transformation en ${vers}`, date), mvt(vers, b, `Issu de ${de}`, date));
}

export function statistiques() {
  const rs = ruches(), actives = rs.filter(estActive), rec = db.liste('recolte');
  const annees = [...new Set(rec.map(x => x.date?.slice(0, 4)).filter(Boolean))].sort().reverse();
  const grouper = (l, cle) => {
    const m = {};
    l.forEach(x => { const k = cle(x); m[k] = Math.round(((m[k] || 0) + (x.poids || 0)) * 100) / 100; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  };
  const cheptel = {};
  for (const r of db.liste('ruche')) {
    const a = r.dateCreation?.slice(0, 4);
    if (a) cheptel[a] = (cheptel[a] || 0) + 1;
  }
  return {
    colonies: actives.length, ruches: rs.length,
    reines: db.liste('reine').filter(q => !q.dateFin && actives.some(r => r.id === q.rucheId)).length,
    annees, cheptel: Object.entries(cheptel).sort(),
    parAnnee: annees.map(a => [a, somme(rec.filter(x => x.date?.startsWith(a)), x => x.poids)]),
    parRuche: a => grouper(rec.filter(x => x.date?.startsWith(a)), x => db.lire(x.rucheId)?.numero ?? '?'),
    parRucher: a => grouper(rec.filter(x => x.date?.startsWith(a)), x => rucher(x.rucherId)),
  };
}

// ---- Correction des saisies ----
export const VERSION_APP = '18 · 30/12/2026';
const ARTICLE_AJOUT = { batis: 'Cadres bâtis', gaufres: 'Cadres gaufrés', hausses: 'Hausses', partitions: 'Partitions' };
const CLES_COMPTEURS = [...Object.keys(CADRES), 'hausses', 'partitions'];
const derniereDate = (rucheId, sauf) => db.liste('visite').filter(v => v.rucheId === rucheId && v.id !== sauf).map(v => v.date).filter(Boolean).sort().pop() || null;

// Corrige une visite : la différence des ajouts / retraits est appliquée à la ruche et aux stocks.
export async function modifierVisite(id, n) {
  const a = db.lire(id), r = db.lire(a.rucheId);
  const v = { ...a, ...n, type: 'visite', id, ajouts: { ...(n.ajouts || {}) } };
  if (!v.date) throw new Error('La date est obligatoire.');
  const maj = r ? { ...r } : null, stocks = [], derniere = derniereDate(a.rucheId, id), laDerniere = !derniere || v.date >= derniere;
  if (maj) {
    for (const k of CLES_COMPTEURS) {
      const delta = (num(v.ajouts[k]) || 0) - (num(a.ajouts?.[k]) || 0);
      if (laDerniere && num(v[k]) != null) maj[k] = plus(v[k], num(v.ajouts[k]) || 0);
      else if (delta) maj[k] = plus(maj[k], delta);
      if (delta && ARTICLE_AJOUT[k]) stocks.push(mvt(ARTICLE_AJOUT[k], -delta, `Correction visite ruche ${r.numero}`, v.date));
    }
    if (laDerniere && v.force) maj.force = v.force;
    if (laDerniere && v.statut && v.statut !== a.statut) maj.statut = v.statut;
    maj.derniereVisite = [derniere, v.date].filter(Boolean).sort().pop();
  }
  await db.sauver(v, ...(maj ? [maj] : []), ...stocks);
}
// Suppression d'une visite : les cadres ajoutés ou retirés sont remis en l'état. Les comptages observés restent.
export async function supprimerVisite(id) {
  const a = db.lire(id), r = db.lire(a.rucheId), maj = r ? { ...r } : null, stocks = [];
  if (maj) {
    for (const k of CLES_COMPTEURS) {
      const d = num(a.ajouts?.[k]) || 0;
      if (!d) continue;
      maj[k] = plus(maj[k], -d);
      if (ARTICLE_AJOUT[k]) stocks.push(mvt(ARTICLE_AJOUT[k], d, `Annulation visite ruche ${r.numero}`, aujourdhui()));
    }
    maj.derniereVisite = derniereDate(a.rucheId, id);
  }
  await db.sauver({ ...a, deleted: 1 }, ...(maj ? [maj] : []), ...stocks);
}
export const messageSuppression = e => e.type === 'visite'
  ? 'Supprimer cette visite ? Les cadres ajoutés ou retirés seront remis en l’état sur la ruche et dans les stocks.'
  : 'Supprimer cette ligne ? Les compteurs de la ruche et les stocks ne sont pas recalculés.';
export const supprimerEvenement = e => e.type === 'visite' ? supprimerVisite(e.id) : db.supprimer(e.id);

// ---- Poids des ruches ----
export const peseesDe = id => db.liste('pesee').filter(p => p.rucheId === id).sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.updatedAt.localeCompare(b.updatedAt));
// Variation par rapport à la pesée précédente de la même ruche.
export function variation(p) {
  const l = peseesDe(p.rucheId), i = l.findIndex(x => x.id === p.id);
  if (i < 1) return null;
  const prev = l[i - 1];
  return { kg: Math.round((p.poids - prev.poids) * 100) / 100, jours: Math.round((Date.parse(p.date) - Date.parse(prev.date)) / 864e5), depuis: prev.date };
}
export const texteVariation = v => v ? `${v.kg > 0 ? '+' : ''}${String(v.kg).replace('.', ',')} kg en ${v.jours} j` : '';
export async function enregistrerPesee(d) {
  const r = db.lire(d.rucheId), poids = num(d.poids);
  if (!r) throw new Error('Choisissez une ruche.');
  if (!(poids > 0 && poids < 200)) throw new Error('Poids de la ruche entre 0 et 200 kg.');
  if (!d.date) throw new Error('La date est obligatoire.');
  return db.sauver({ ...d, ajouts: undefined, type: 'pesee', poids, rucherId: r.rucherId });
}

// ---- Courbes et alertes de poids ----
const triPesees = (a, b) => (a.date || '').localeCompare(b.date || '') || a.updatedAt.localeCompare(b.updatedAt);
export function groupePesees() {
  const m = new Map();
  db.liste('pesee').forEach(p => { if (!m.has(p.rucheId)) m.set(p.rucheId, []); m.get(p.rucheId).push(p); });
  m.forEach(l => l.sort(triPesees));
  return m;
}
export const reglagePoids = () => ({ seuil: 3, jours: 7, ...(db.lire('reglage-poids') || {}) });
// Écart entre la dernière pesée et la plus récente pesée vieille d'au moins « jours » jours.
export function ecartDans(l, jours) {
  if (!l || l.length < 2) return null;
  const last = l.at(-1), limite = new Date(Date.parse(last.date) - jours * 864e5).toISOString().slice(0, 10);
  const ref = [...l].reverse().find(p => p.date <= limite);
  if (!ref) return null;
  return { kg: Math.round((last.poids - ref.poids) * 100) / 100, jours: Math.round((Date.parse(last.date) - Date.parse(ref.date)) / 864e5), last, ref };
}
export const ecartPoids = (rucheId, jours) => ecartDans(peseesDe(rucheId), jours);
// Baisse au moins égale au seuil, sur une pesée récente (30 jours) et une fenêtre pas plus de deux fois trop longue.
export function alertesPoids(rucherId) {
  const r = reglagePoids(), m = groupePesees(), recent = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  return ruches().filter(x => estActive(x) && (!rucherId || x.rucherId === rucherId)).map(x => ({ ruche: x, e: ecartDans(m.get(x.id), r.jours) }))
    .filter(a => a.e && a.e.kg <= -r.seuil && a.e.jours <= r.jours * 2 && a.e.last.date >= recent);
}
