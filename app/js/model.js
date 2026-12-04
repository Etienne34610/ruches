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
  const types = ['visite', 'operation', 'traitement', 'recolte', 'tache'];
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
  if (recente) maj.derniereVisite = v.date;
  const visite = { ...v, type: 'visite', rucherId: r.rucherId };
  await db.sauver(visite, ...(recente ? [maj] : []), ...stocks);
}

export async function remplacerReine(rucheId, reine, motif, date = aujourdhui()) {
  const r = db.lire(rucheId), ancienne = reineDe(rucheId), lot = [];
  if (ancienne) lot.push({ ...ancienne, dateFin: date, motifFin: motif });
  lot.push({ ...reine, type: 'reine', rucheId, dateIntro: date });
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
    ...(q ? [{ ...q, dateFin: date, motifFin: 'Réunion' }] : []));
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
  const poids = num(d.poids);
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
