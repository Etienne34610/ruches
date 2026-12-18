// Clients, factures et avoirs. Une facture émise n'est jamais modifiée : on l'annule par un avoir.
import * as db from './db.js';
import { num, aujourdhui } from './model.js';
import { enStock, libFormat, numeroLot } from './miel.js';

export const MENTION_FRANCHISE = 'TVA non applicable, art. 293 B du CGI';
export const REGIMES = [['franchise', 'Franchise de TVA'], ['assujetti', 'Assujetti à la TVA'], ['autre', 'Autre (mention libre)']];
export const societe = () => db.lire('societe') || { type: 'societe', id: 'societe', ei: true, taux: 5.5, delai: 30, mention: MENTION_FRANCHISE,
  penalites: 'Pénalités de retard : 3 fois le taux d’intérêt légal. Indemnité forfaitaire pour frais de recouvrement : 40 €.', escompte: 'Escompte pour paiement anticipé : néant.' };
export const clients = () => db.liste('client').sort((a, b) => a.nom.localeCompare(b.nom));
export const factures = () => db.liste('facture').sort((a, b) => b.numero.localeCompare(a.numero));
const chiffres = s => String(s || '').replace(/\s/g, '');
const r2 = n => Math.round((n + Math.sign(n) * 1e-9) * 100) / 100;

export async function enregistrerClient(c) {
  if (!c.nom?.trim()) throw new Error('Nom du magasin obligatoire.');
  const siren = chiffres(c.siren);
  if (siren && !/^\d{9}$/.test(siren)) throw new Error('Le SIREN comporte 9 chiffres.');
  return db.sauver({ ...c, type: 'client', nom: c.nom.trim(), siren });
}
export function verifierSociete(s) {
  const manque = [!s.nom && 'nom', !s.adresse && 'adresse', !/^\d{14}$/.test(chiffres(s.siret)) && 'SIRET (14 chiffres)', !s.regime && 'régime de TVA',
    s.regime === 'assujetti' && !s.tvaIntra && 'numéro de TVA', s.regime === 'assujetti' && !(num(s.taux) > 0) && 'taux de TVA', s.regime !== 'assujetti' && !s.mention && 'mention TVA'].filter(Boolean);
  if (manque.length) throw new Error('Complétez « Mon entreprise » : ' + manque.join(', ') + '.');
}
export function totaux(lignes, s) {
  const ht = r2(lignes.reduce((t, l) => t + r2((num(l.qte) || 0) * (num(l.prix) || 0) * (1 - (num(l.remise) || 0) / 100)), 0));
  const taux = s.regime === 'assujetti' ? num(s.taux) : 0, tva = r2(ht * taux / 100);
  return { ht, taux, tva, ttc: r2(ht + tva) };
}
export function prochainNumero(date, s = societe()) {
  const prefixe = `F${date.slice(0, 4)}-`;
  const max = Math.max(0, ...db.liste('facture').filter(f => f.numero.startsWith(prefixe)).map(f => +f.numero.slice(prefixe.length)),
    s.anneeDepart === date.slice(0, 4) ? (num(s.depart) || 1) - 1 : 0);
  return prefixe + String(max + 1).padStart(4, '0');
}
export const doublons = () => { const n = db.liste('facture').map(f => f.numero); return [...new Set(n.filter((x, i) => n.indexOf(x) !== i))]; };

function verifierEmission(date) {
  if (localStorage.getItem('facturation') !== '1') throw new Error('Activez « Cet appareil émet les factures » dans Mon entreprise (un seul appareil).');
  const derniere = db.liste('facture').map(f => f.date).sort().pop();
  if (derniere && date < derniere) throw new Error(`La date ne peut pas précéder la dernière facture (${derniere.split('-').reverse().join('/')}).`);
}

export async function emettre({ clientId, lignes, date = aujourdhui(), dateLivraison }) {
  const s = societe(), c = db.lire(clientId);
  verifierSociete(s); verifierEmission(date);
  if (!c) throw new Error('Choisissez le magasin.');
  if (!c.adresse || !c.siren) throw new Error('La fiche du magasin doit contenir son adresse et son SIREN.');
  const utiles = (lignes || []).filter(l => l.lotId || l.qte);
  if (!utiles.length) throw new Error('Ajoutez au moins une ligne.');
  const demande = {};
  const detail = utiles.map((l, i) => {
    const lot = db.lire(l.lotId), format = l.format || 0, qte = num(l.qte), prix = num(l.prix), remise = num(l.remise) || 0;
    if (!lot) throw new Error(`Ligne ${i + 1} : choisissez le lot.`);
    if (!(qte > 0) || (format && !Number.isInteger(qte))) throw new Error(`Ligne ${i + 1} : quantité invalide.`);
    if (!(prix > 0)) throw new Error(`Ligne ${i + 1} : prix unitaire manquant.`);
    if (remise < 0 || remise >= 100) throw new Error(`Ligne ${i + 1} : remise invalide.`);
    const k = l.lotId + '|' + format; demande[k] = (demande[k] || 0) + qte;
    const dispo = enStock(lot.miel, format, lot.id);
    if (demande[k] > dispo + 1e-9) throw new Error(`Lot ${lot.numero}, ${libFormat(format)} : ${dispo} en stock seulement.`);
    return { lotId: lot.id, lot: numeroLot(lot.id), ddm: lot.ddm, miel: lot.miel, format, qte, prix, remise,
      designation: `Miel ${lot.miel} - ${format ? 'pot ' + format + ' g' : 'en vrac (kg)'}`, ht: r2(qte * prix * (1 - remise / 100)) };
  });
  const t = totaux(detail, s), numero = prochainNumero(date, s), id = db.uid();
  const echeance = new Date(Date.parse(date) + Math.min(60, num(s.delai) ?? 30) * 864e5).toISOString().slice(0, 10);
  const facture = { type: 'facture', id, numero, date, dateLivraison: dateLivraison || date, echeance, clientId, client: { ...c }, vendeur: { ...s }, lignes: detail, ...t };
  let reste = t.ttc;
  const ventes = detail.map((l, i) => {
    const montant = i === detail.length - 1 ? r2(reste) : r2(l.ht * (1 + t.taux / 100)); reste -= montant;
    return { type: 'vente', factureId: id, client: c.nom, miel: l.miel, lotId: l.lotId, format: l.format, nb: l.format ? l.qte : null,
      poids: l.format ? l.qte * l.format / 1000 : l.qte, prix: l.prix, montant, montantPaye: 0, paye: 'Non', statut: 'Livrée', date: facture.dateLivraison };
  });
  await db.sauver(facture, ...ventes);
  return facture;
}
const ventesDe = id => db.liste('vente').filter(v => v.factureId === id);
export function etat(f) {
  if (f.avoirDe) return 'Avoir';
  if (f.annuleePar) return 'Annulée';
  if (ventesDe(f.id).every(v => v.montantPaye >= v.montant)) return 'Payée';
  return f.echeance < aujourdhui() ? 'En retard' : 'À payer';
}
export const payer = (id, mode) => db.sauver(...ventesDe(id).map(v => ({ ...v, paye: 'Oui', montantPaye: v.montant, mode })));
// Avoir total : annule la facture et remet la marchandise dans son lot.
export async function annuler(id, motif) {
  const f = db.lire(id), date = aujourdhui();
  if (f.annuleePar || f.avoirDe) throw new Error('Ce document ne peut pas être annulé.');
  verifierEmission(date);
  const avoir = { ...f, id: db.uid(), numero: prochainNumero(date), date, dateLivraison: date, echeance: date, avoirDe: f.numero, motif: motif || 'Annulation',
    lignes: f.lignes.map(l => ({ ...l, qte: -l.qte, ht: -l.ht })), ht: -f.ht, tva: -f.tva, ttc: -f.ttc };
  await db.sauver(avoir, { ...f, annuleePar: avoir.numero }, ...ventesDe(id).map(v => ({ ...v, deleted: 1 })));
  return avoir;
}
