// Écrans « Miel et ventes ».
import * as db from './db.js';
import * as M from './model.js';
import * as P from './miel.js';
import { h, toast, bouton, lien, choix, compteur, saisie, liste, table } from './ui.js';
import { brouillons, brouillon, aller, validations, validerBtn } from './views.js';
import * as V from './voice.js';

const titre = t => h('h1', {}, t);
const carte = (...c) => h('section', { class: 'carte' }, ...c);
const fin = (nom, message) => { delete brouillons[nom]; toast(message); V.dire(message); aller('#/miel'); };
const optMiel = () => P.typesMiel().map(x => [x, x]);
const quantite = l => l.format ? `${l.stock} pot(s)` : `${l.stock} kg`;
const optLot = () => P.lots().map(l => [l.id, `${l.numero} · ${l.miel}`]);
const libVente = v => v.format ? `${v.nb} × ${v.format} g` : `${v.poids ?? '?'} kg`;

validations.vente = async () => { const res = brouillons.vente.statut === 'Réservée'; await P.vendre(brouillons.vente); fin('vente', res ? 'Réservation enregistrée' : 'Vente enregistrée'); };
validations.pot = async () => { await P.mettreEnPot(brouillons.pot); fin('pot', 'Mise en pot enregistrée'); };

const filtre = { vue: 'Récentes' };
function miel() {
  const stock = P.stockMiel(), an = M.aujourdhui().slice(0, 4), b = P.bilanVentes(an);
  const ventes = db.liste('vente').sort((a, c) => (c.date || '').localeCompare(a.date || '') || c.updatedAt.localeCompare(a.updatedAt));
  const tuile = (v, l) => h('div', { class: 'tuile' }, h('b', {}, v), h('span', {}, l));
  const zone = h('div', {});
  const ligne = v => { const du = P.resteDu(v), res = v.statut === 'Réservée';
    return h('div', { class: 'evt' }, h('strong', {}, `${M.dateFr(v.date)} · ${v.client || 'Client non précisé'}`),
      h('div', {}, `${libVente(v)} ${v.miel || ''} · ${v.montant ?? '?'} €${v.paye === 'Don' ? ' · don' : ''}${res ? ' · RÉSERVÉ' : du ? ` · reste dû ${du} €` : ''}`),
      v.lotId && h('small', { class: 'discret' }, ' Lot ' + P.numeroLot(v.lotId)), v.factureId && h('a', { href: '#/facture/' + v.factureId }, ' Facture ' + db.lire(v.factureId)?.numero), !v.id.startsWith('xl-') ? '' : h('small', { class: 'discret' }, `Reprise Excel${v.paye ? ' · payé : ' + v.paye : ''}`), h('div', {},
      res && bouton('📦 Livrer', async () => { await P.livrer(v.id); aller('#/miel'); }, 'petit'),
      du > 0 && !v.factureId && bouton('💶 Payé', async () => { await P.encaisser(v.id); aller('#/miel'); }, 'petit'),
      !v.factureId && bouton('Supprimer', async () => { if (confirm('Supprimer cette vente ? Le stock sera recalculé.')) { await db.supprimer(v.id); aller('#/miel'); } }, 'petit'))); };
  const dessiner = () => {
    const l = ventes.filter(v => filtre.vue === 'Impayées' ? P.resteDu(v) > 0 : filtre.vue === 'Réservations' ? v.statut === 'Réservée' : true);
    zone.replaceChildren(...(l.length ? l.slice(0, 100).map(ligne) : [h('p', {}, 'Aucune vente ici.')]));
  };
  dessiner();
  return [titre('Miel et ventes'),
    h('div', { class: 'tuiles' }, tuile(P.totalKg() + ' kg', 'miel en stock'), tuile(b.montant + ' €', 'ventes ' + an), tuile(b.kg + ' kg', 'sortis en ' + an), tuile(b.du + ' €', 'à encaisser')),
    h('div', { class: 'grille' }, lien('💶 Vendre / réserver', '#/vente', 'principal'), lien('🫙 Mettre en pot', '#/pot'), lien('⚖️ Inventaire / perte', '#/inventaire'), lien('🧾 Factures magasins', '#/factures'), lien('🏷️ Lots', '#/lots'), lien('Dépenses', '#/comptes')),
    carte(h('h2', {}, 'Stock de miel'), stock.length ? table(['Miel', 'En stock', 'Dispo.'], stock.map(l => [`${l.miel} · ${P.libFormat(l.format)}${l.lotId ? ' · ' + P.numeroLot(l.lotId) : ''}`, quantite(l) + (l.reserve ? ` (dont ${l.reserve} réservé)` : ''), l.disponible]))
      : h('p', {}, 'Stock vide. Commencez par « Inventaire » pour saisir ce que vous avez réellement.'),
      stock.some(l => l.disponible < 0) && h('p', { class: 'alerte' }, 'Un disponible négatif signale un inventaire à faire ou trop de réservations.')),
    carte(h('h2', {}, 'Ventes'), choix(filtre, 'vue', 'Afficher', ['Récentes', 'Impayées', 'Réservations'], () => { filtre.vue ||= 'Récentes'; dessiner(); }), zone)];
}

function vente() {
  const b = brouillon('vente', null, { format: 500, nb: 1, paye: 'Oui', statut: 'Livrée' });
  if (b.prix == null && b.miel) b.prix = P.dernierPrix(b.miel, b.format || 0);
  const redessiner = () => { b.prix = null; b.montant = null; aller(location.hash); };
  const total = h('p', { class: 'carte' });
  const calcul = () => { const q = M.num(b.format ? b.nb : b.poids) || 0, p = M.num(b.prix);
    total.textContent = b.paye === 'Don' ? 'Don : 0 €' : M.num(b.montant) != null ? `Total : ${b.montant} €` : p != null ? `Total : ${Math.round(p * q * 100) / 100} €` : 'Total : saisissez un prix'; };
  const clients = [...new Set(db.liste('vente').map(v => v.client).filter(Boolean))].sort();
  const client = saisie(b, 'client', 'Client');
  client.querySelector('input').setAttribute('list', 'clients');
  const form = h('div', { oninput: calcul, onclick: calcul },
    liste(b, 'miel', 'Miel', optMiel(), () => { b.lotId = null; redessiner(); }), liste(b, 'lotId', 'Lot (obligatoire pour la traçabilité magasin)', optLot(), () => { if (b.lotId) b.miel = db.lire(b.lotId).miel; redessiner(); }), choix(b, 'format', 'Format', P.FORMATS, redessiner),
    b.miel && h('p', { class: 'discret' }, `En stock : ${P.enStock(b.miel, b.format || 0, b.lotId)} ${b.format ? 'pot(s)' : 'kg'}`),
    b.format ? compteur(b, 'nb', 'Nombre de pots') : compteur(b, 'poids', 'Poids (kg)', { pas: 0.5 }),
    compteur(b, 'prix', b.format ? 'Prix par pot (€)' : 'Prix au kg (€)', { pas: 0.5 }), compteur(b, 'montant', 'Total différent (remise), sinon vide'), total,
    client, h('datalist', { id: 'clients' }, clients.map(c => h('option', { value: c }))),
    choix(b, 'statut', 'Livraison', [['Livrée', 'Livré'], ['Réservée', 'Réservation']]),
    choix(b, 'paye', 'Paiement', ['Oui', 'Non', 'Partiel', 'Don'], () => aller(location.hash)),
    b.paye === 'Partiel' && compteur(b, 'montantPaye', 'Déjà payé (€)'),
    choix(b, 'mode', 'Moyen', ['Espèces', 'Carte', 'Virement', 'Chèque']), saisie(b, 'date', 'Date', 'date'));
  calcul();
  return [titre('Vente de miel'), form, validerBtn('vente')];
}
function pot() {
  const b = brouillon('pot', null, { format: 500 });
  return [titre('Mise en pot'), liste(b, 'lotId', 'Lot', optLot(), () => { if (b.lotId) b.miel = db.lire(b.lotId).miel; aller(location.hash); }), liste(b, 'miel', 'Miel (sans lot)', optMiel(), () => { b.lotId = null; aller(location.hash); }),
    b.miel && h('p', { class: 'discret' }, `En vrac : ${P.enStock(b.miel, 0, b.lotId)} kg`),
    choix(b, 'format', 'Taille', P.FORMATS.slice(1)), compteur(b, 'nb', 'Nombre de pots', { pas: 10 }), saisie(b, 'date', 'Date', 'date'), validerBtn('pot')];
}
function inventaire() {
  const a = { format: 0 }, s = { format: 0 };
  return [titre('Inventaire et pertes'),
    carte(h('h2', {}, 'Ce que j’ai réellement'), h('p', { class: 'discret' }, 'La quantité saisie remplace le stock calculé.'),
      liste(a, 'miel', 'Miel', optMiel()), liste(a, 'lotId', 'Lot (facultatif)', optLot()), choix(a, 'format', 'Format', P.FORMATS), compteur(a, 'quantite', 'Quantité (kg ou nombre de pots)'),
      bouton('Valider le comptage', async () => { await P.compter({ ...a, format: a.format || 0 }); toast('Stock mis à jour'); aller('#/miel'); }, 'principal')),
    carte(h('h2', {}, 'Perte, consommation, cadeau'), liste(s, 'miel', 'Miel', optMiel()), liste(s, 'lotId', 'Lot (facultatif)', optLot()), choix(s, 'format', 'Format', P.FORMATS), compteur(s, 'quantite', 'Quantité'), saisie(s, 'motif', 'Motif'),
      bouton('Sortir du stock', async () => { await P.sortie({ ...s, format: s.format || 0 }); toast('Sortie enregistrée'); aller('#/miel'); }, 'principal'))];
}
export const routesMiel = { miel, vente, pot, inventaire };
