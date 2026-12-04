// Stock de miel (vrac et pots) et ventes.
// Le stock est calculé : récoltes + mouvements − ventes livrées. L'historique repris de l'Excel
// (identifiants « xl- ») n'entre pas dans le calcul : on part d'un comptage réel.
import * as db from './db.js';
import { num, somme, aujourdhui, TYPES_MIEL } from './model.js';

export const FORMATS = [[0, 'Vrac (kg)'], [125, 'Pot 125 g'], [250, 'Pot 250 g'], [500, 'Pot 500 g'], [1000, 'Pot 1 kg']];
export const libFormat = f => FORMATS.find(x => x[0] === f)?.[1] || `Pot ${f} g`;
const arrondi = n => Math.round(n * 1000) / 1000;
const recent = x => !x.id.startsWith('xl-');
const nomMiel = m => (m || '').trim() || 'Non précisé';

export const typesMiel = () => [...new Set([...TYPES_MIEL,
  ...['recolte', 'miel', 'vente'].flatMap(db.liste).filter(recent).map(x => nomMiel(x.miel))])];

// Quantité d'une vente, dans l'unité du stock : kg pour le vrac, nombre pour les pots.
const quantiteVente = v => v.format ? num(v.nb) || 0 : num(v.poids) || 0;

export function stockMiel() {
  const s = new Map();
  const bouge = (miel, format, lotId, q, champ = 'stock') => {
    const k = [nomMiel(miel), format || 0, lotId || ''].join('|');
    if (!s.has(k)) s.set(k, { miel: nomMiel(miel), format: format || 0, lotId: lotId || '', stock: 0, reserve: 0 });
    s.get(k)[champ] = arrondi(s.get(k)[champ] + q);
  };
  // Une récolte rattachée à un lot est remplacée par le poids extrait de ce lot.
  db.liste('recolte').filter(r => recent(r) && !r.lotId).forEach(r => bouge(r.miel, 0, '', num(r.poids) || 0));
  db.liste('miel').forEach(m => bouge(m.miel, m.format, m.lotId, num(m.quantite) || 0));
  db.liste('vente').filter(recent).forEach(v => bouge(v.miel, v.format, v.lotId, v.statut === 'Réservée' ? quantiteVente(v) : -quantiteVente(v), v.statut === 'Réservée' ? 'reserve' : 'stock'));
  return [...s.values()].map(l => ({ ...l, disponible: arrondi(l.stock - l.reserve) }))
    .filter(l => l.stock || l.reserve).sort((a, b) => a.miel.localeCompare(b.miel) || a.format - b.format);
}
// lotId vide = stock sans lot.
export const enStock = (miel, format, lotId) => stockMiel().find(l => l.miel === nomMiel(miel) && l.format === (format || 0) && l.lotId === (lotId || ''))?.stock || 0;
export const totalKg = () => arrondi(stockMiel().reduce((t, l) => t + (l.format ? l.stock * l.format / 1000 : l.stock), 0));
export const numeroLot = id => db.lire(id)?.numero || '';

const mvt = (miel, format, quantite, motif, date, lotId) => ({ type: 'miel', miel: nomMiel(miel), format, quantite: arrondi(quantite), motif, date, lotId: lotId || '' });
// Quand un lot est choisi, le type de miel est celui du lot.
const avecLot = d => d.lotId ? { ...d, miel: db.lire(d.lotId).miel } : d;

// « J'ai réellement X » : crée l'écart entre le comptage et le stock calculé.
export async function compter(d) {
  const { miel, format = 0, quantite, date = aujourdhui(), lotId } = avecLot(d);
  const q = num(quantite);
  if (!miel) throw new Error('Choisissez le miel.');
  if (q == null || q < 0) throw new Error('Saisissez la quantité comptée.');
  const ecart = arrondi(q - enStock(miel, format, lotId));
  if (ecart) await db.sauver(mvt(miel, format, ecart, 'Inventaire', date, lotId));
}

export async function mettreEnPot(d) {
  const { miel, format, nb, date = aujourdhui(), lotId } = avecLot(d);
  const n = num(nb);
  if (!miel) throw new Error('Choisissez le miel.');
  if (!format) throw new Error('Choisissez la taille des pots.');
  if (!(n > 0 && Number.isInteger(n))) throw new Error('Saisissez le nombre de pots.');
  const kg = arrondi(n * format / 1000), dispo = enStock(miel, 0, lotId);
  if (kg > dispo) throw new Error(`Il faut ${kg} kg en vrac, il y en a ${dispo}. Faites d’abord un inventaire si besoin.`);
  await db.sauver(mvt(miel, 0, -kg, `Mise en ${n} pots de ${format} g`, date, lotId), mvt(miel, format, n, 'Mise en pot', date, lotId),
    { type: 'stock', article: 'Pots', quantite: -n, motif: `Mise en pot ${nomMiel(miel)}`, date });
}

export async function sortie(d) {
  const { miel, format = 0, quantite, motif, date = aujourdhui(), lotId } = avecLot(d);
  const q = num(quantite);
  if (!miel || !(q > 0)) throw new Error('Choisissez le miel et la quantité.');
  await db.sauver(mvt(miel, format, -q, motif || 'Perte ou consommation', date, lotId));
}

// Dernier prix pratiqué pour ce miel et ce format, sinon pour ce format.
export function dernierPrix(miel, format = 0) {
  const l = db.liste('vente').filter(v => (v.format || 0) === format && v.prix > 0).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (l.find(v => nomMiel(v.miel) === nomMiel(miel)) || l[0])?.prix ?? null;
}

export async function vendre(donnees) {
  const d = avecLot(donnees);
  const format = d.format || 0, q = num(format ? d.nb : d.poids);
  if (!d.miel) throw new Error('Choisissez le miel.');
  if (!(q > 0)) throw new Error(format ? 'Saisissez le nombre de pots.' : 'Saisissez le poids.');
  if (format && !Number.isInteger(q)) throw new Error('Le nombre de pots doit être entier.');
  const poids = format ? arrondi(q * format / 1000) : q;
  let montant = num(d.montant), prix = num(d.prix);
  if (d.paye === 'Don') { montant = 0; prix = null; }
  else if (montant == null) {
    if (prix == null) throw new Error('Saisissez le prix unitaire ou le montant.');
    montant = Math.round(prix * q * 100) / 100;
  }
  const paye = d.paye || 'Non';
  const montantPaye = paye === 'Oui' ? montant : paye === 'Partiel' ? num(d.montantPaye) || 0 : 0;
  if (montantPaye > montant) throw new Error('Le montant payé dépasse le total.');
  await db.sauver({ ...d, ajouts: undefined, type: 'vente', date: d.date || aujourdhui(), format, nb: format ? q : null, poids, prix, montant, montantPaye, paye, statut: d.statut || 'Livrée' });
}

// Reste à encaisser, y compris pour les ventes reprises de l'Excel (colonne « Payé » en texte).
export function resteDu(v) {
  if (v.statut === 'Réservée') return 0;
  const m = num(v.montant) || 0;
  if (v.montantPaye != null) return Math.max(0, m - v.montantPaye);
  const p = (v.paye || '').toLowerCase();
  if (p.startsWith('rendre') || p === 'oui') return 0;
  const partiel = p.match(/pour\s*(\d+(?:[.,]\d+)?)/);
  return Math.max(0, m - (partiel ? num(partiel[1]) : 0));
}
export const encaisser = id => { const v = db.lire(id); return db.sauver({ ...v, paye: 'Oui', montantPaye: num(v.montant) || 0 }); };
export const livrer = id => db.sauver({ ...db.lire(id), statut: 'Livrée', date: aujourdhui() });

// ---- Lots ----
export const lots = () => db.liste('lot').sort((a, b) => b.numero.localeCompare(a.numero));
export function prochainLot(miel, date = aujourdhui()) {
  const base = `L${date.slice(0, 4)}-${(miel || 'MIEL').normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase()}-`;
  let n = 1; while (db.liste('lot').some(l => l.numero === base + String(n).padStart(2, '0'))) n++;
  return base + String(n).padStart(2, '0');
}
export const recoltesSansLot = () => db.liste('recolte').filter(r => !r.lotId && num(r.poids) > 0).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
export async function creerLot({ numero, miel, date = aujourdhui(), poids, ddm, humidite, origine, recolteIds = [] }) {
  const n = (numero || '').trim(), kg = num(poids);
  if (!n) throw new Error('Numéro de lot obligatoire.');
  if (db.liste('lot').some(l => l.numero.toLowerCase() === n.toLowerCase())) throw new Error(`Le lot ${n} existe déjà.`);
  if (!miel) throw new Error('Choisissez le type de miel.');
  if (!(kg >= 0)) throw new Error('Saisissez le poids extrait (0 si vous affectez ensuite un stock existant).');
  if (!ddm) throw new Error('Saisissez la date de durabilité minimale (DDM).');
  const lot = { type: 'lot', id: db.uid(), numero: n, miel, date, poids: kg, ddm, humidite: num(humidite), origine: origine || 'France' };
  await db.sauver(lot, ...(kg ? [mvt(miel, 0, kg, `Extraction lot ${n}`, date, lot.id)] : []), ...recolteIds.map(id => ({ ...db.lire(id), lotId: lot.id })));
  return lot;
}
// Rattache à un lot un stock déjà saisi sans lot (vrac ou pots).
export async function affecter({ lotId, format = 0, quantite }) {
  const l = db.lire(lotId), q = num(quantite);
  if (!l || !(q > 0)) throw new Error('Saisissez la quantité.');
  const dispo = enStock(l.miel, format, '');
  if (q > dispo) throw new Error(`Seulement ${dispo} en stock sans lot pour ce miel et ce format.`);
  await db.sauver(mvt(l.miel, format, -q, `Affecté au lot ${l.numero}`, aujourdhui()), mvt(l.miel, format, q, 'Affectation au lot', aujourdhui(), lotId));
}
export const tracabilite = lotId => ({
  recoltes: db.liste('recolte').filter(r => r.lotId === lotId),
  stock: stockMiel().filter(l => l.lotId === lotId),
  ventes: db.liste('vente').filter(v => v.lotId === lotId).sort((a, b) => (b.date || '').localeCompare(a.date || '')),
});

export function bilanVentes(annee) {
  const l = db.liste('vente').filter(v => v.statut !== 'Réservée' && (!annee || v.date?.startsWith(annee) || !v.date));
  return { kg: somme(l, v => v.poids), montant: somme(l, v => v.montant), du: somme(db.liste('vente'), resteDu) };
}
