// Écrans lots, magasins et factures.
import * as db from './db.js';
import * as M from './model.js';
import * as P from './miel.js';
import * as F from './factures.js';
import { h, toast, bouton, lien, choix, compteur, saisie, liste, table } from './ui.js';
import { aller } from './views.js';

const titre = t => h('h1', {}, t);
const carte = (...c) => h('section', { class: 'carte' }, ...c);
const euros = n => (n || 0).toFixed(2).replace('.', ',') + ' €';
const optLots = () => P.lots().map(l => [l.id, `${l.numero} · ${l.miel}`]);

let nouveauLot = null;
function lots() {
  return [titre('Lots de miel'), lien('+ Nouveau lot', '#/lot-nouveau', 'principal'),
    P.lots().map(l => h('a', { class: 'ligne', href: '#/lot/' + l.id }, h('span', {}, h('strong', {}, `${l.numero} · ${l.miel}`),
      h('small', {}, `Extrait le ${M.dateFr(l.date)} · ${l.poids} kg · DDM ${M.dateFr(l.ddm)}`))))];
}
function lotNouveau() {
  const an = M.aujourdhui();
  nouveauLot ||= { date: an, ddm: (+an.slice(0, 4) + 2) + an.slice(4).replace('02-29', '02-28'), origine: 'France', ids: new Set() };
  const b = nouveauLot;
  const recoltes = P.recoltesSansLot().slice(0, 60).map(r => {
    const c = h('input', { type: 'checkbox', onchange: () => c.checked ? b.ids.add(r.id) : b.ids.delete(r.id) }); c.checked = b.ids.has(r.id);
    return h('label', { class: 'case' }, c, `${M.dateFr(r.date)} · ruche ${db.lire(r.rucheId)?.numero ?? '?'} · ${r.poids} kg ${r.miel || ''}`);
  });
  return [titre('Nouveau lot'), liste(b, 'miel', 'Type de miel', P.typesMiel().map(x => [x, x]), () => { b.numero = P.prochainLot(b.miel, b.date); aller('#/lot-nouveau'); }),
    saisie(b, 'numero', 'Numéro de lot'), saisie(b, 'date', 'Date d’extraction', 'date'), compteur(b, 'poids', 'Poids extrait (kg)'),
    saisie(b, 'ddm', 'DDM (à consommer de préférence avant)', 'date'), compteur(b, 'humidite', 'Humidité (%)'), saisie(b, 'origine', 'Pays de récolte'),
    h('h2', {}, 'Récoltes qui composent ce lot'), recoltes.length ? recoltes : h('p', {}, 'Aucune récolte disponible.'),
    bouton('✔ Créer le lot', async () => { const l = await P.creerLot({ ...b, recolteIds: [...b.ids] }); nouveauLot = null; toast('Lot créé'); aller('#/lot/' + l.id); }, 'principal')];
}
function lot(id) {
  const l = db.lire(id);
  if (!l) return [titre('Lot introuvable')];
  const t = P.tracabilite(id), a = { lotId: id, format: 0 };
  return [titre('Lot ' + l.numero), carte(h('p', {}, `Miel ${l.miel} · ${l.origine} · extrait le ${M.dateFr(l.date)} · ${l.poids} kg · DDM ${M.dateFr(l.ddm)}${l.humidite ? ' · ' + l.humidite + ' %' : ''}`),
      lien('🫙 Mettre en pot', '#/pot')),
    carte(h('h2', {}, 'Reste en stock'), t.stock.length ? table(['Format', 'Quantité'], t.stock.map(s => [P.libFormat(s.format), s.stock])) : h('p', {}, 'Plus de stock.')),
    carte(h('h2', {}, 'Où est parti ce lot'), t.ventes.length ? table(['Date', 'Client', 'Quantité', 'Facture'], t.ventes.map(v => [M.dateFr(v.date), v.client || '—',
      v.format ? `${v.nb} × ${v.format} g` : v.poids + ' kg', v.factureId ? h('a', { href: '#/facture/' + v.factureId }, db.lire(v.factureId)?.numero) : (v.statut === 'Réservée' ? 'réservé' : '—')])) : h('p', {}, 'Aucune vente.')),
    carte(h('h2', {}, 'Récoltes d’origine'), t.recoltes.length ? table(['Date', 'Ruche', 'Rucher', 'kg'], t.recoltes.map(r => [M.dateFr(r.date), db.lire(r.rucheId)?.numero ?? '?', M.rucher(r.rucherId), r.poids])) : h('p', {}, 'Aucune récolte rattachée.')),
    carte(h('h2', {}, 'Affecter un stock existant sans lot'), choix(a, 'format', 'Format', P.FORMATS), compteur(a, 'quantite', 'Quantité (kg ou pots)'),
      bouton('Affecter à ce lot', async () => { await P.affecter({ ...a, format: a.format || 0 }); toast('Stock affecté'); aller('#/lot/' + id); }, 'principal'))];
}

let fiche = null;
function magasins(id) {
  if (!fiche || fiche.cle !== id) fiche = { cle: id, c: id ? { ...db.lire(id) } : {} };
  const c = fiche.c;
  return [titre('Magasins et clients'), carte(h('h2', {}, id ? 'Modifier' : 'Nouveau'), saisie(c, 'nom', 'Nom / raison sociale'), saisie(c, 'adresse', 'Adresse de facturation', 'zone'),
      saisie(c, 'siren', 'SIREN (9 chiffres)'), saisie(c, 'tvaIntra', 'N° de TVA (facultatif)'), saisie(c, 'livraison', 'Adresse de livraison si différente', 'zone'), saisie(c, 'email', 'E-mail', 'email'),
      bouton('✔ Enregistrer', async () => { await F.enregistrerClient(c); fiche = null; toast('Client enregistré'); aller('#/magasins'); }, 'principal')),
    F.clients().map(x => h('a', { class: 'ligne', href: '#/magasins/' + x.id }, h('span', {}, h('strong', {}, x.nom), h('small', {}, x.siren ? 'SIREN ' + x.siren : 'SIREN manquant'))))];
}

let soc = null;
function entreprise() {
  soc ||= { ...F.societe() };
  const s = soc, ici = localStorage.getItem('facturation') === '1';
  return [titre('Mon entreprise'), saisie(s, 'nom', 'Nom et prénom ou raison sociale'), choix(s, 'ei', 'Entrepreneur individuel (mention « EI »)', [[true, 'Oui'], [false, 'Non']]),
    saisie(s, 'adresse', 'Adresse', 'zone'), saisie(s, 'siret', 'SIRET'), saisie(s, 'napi', 'Numéro d’apiculteur (NAPI)'), saisie(s, 'complement', 'Forme juridique, capital, RCS (si société)'), saisie(s, 'tel', 'Téléphone'), saisie(s, 'email', 'E-mail'),
    choix(s, 'regime', 'Régime de TVA (à confirmer avec votre comptable)', F.REGIMES, () => aller('#/entreprise')),
    s.regime === 'assujetti' ? [saisie(s, 'tvaIntra', 'Mon n° de TVA'), compteur(s, 'taux', 'Taux de TVA du miel (%)', { pas: 0.5 })] : saisie(s, 'mention', 'Mention TVA imprimée'),
    saisie(s, 'iban', 'IBAN'), compteur(s, 'delai', 'Délai de paiement (jours, 60 maximum)', { pas: 5 }), saisie(s, 'penalites', 'Pénalités de retard', 'zone'), saisie(s, 'escompte', 'Escompte'),
    compteur(s, 'depart', 'Prochain numéro si vous avez déjà facturé cette année', { min: 1 }),
    bouton('✔ Enregistrer', async () => { await db.sauver({ ...s, anneeDepart: s.depart ? M.aujourdhui().slice(0, 4) : null }); soc = null; toast('Enregistré'); aller('#/factures'); }, 'principal'),
    carte(h('p', {}, 'Un seul appareil doit émettre les factures, pour éviter deux numéros identiques.'),
      bouton(ici ? '✔ Cet appareil émet les factures' : 'Faire émettre les factures par cet appareil', () => { localStorage.setItem('facturation', ici ? '0' : '1'); aller('#/entreprise'); }))];
}

function factures() {
  const d = F.doublons();
  return [titre('Factures'), h('div', { class: 'grille' }, lien('+ Nouvelle facture', '#/facture-nouvelle', 'principal'), lien('🏪 Magasins', '#/magasins'), lien('🏷️ Lots', '#/lots'), lien('🏢 Mon entreprise', '#/entreprise')),
    d.length > 0 && h('p', { class: 'alerte' }, 'Numéros en double : ' + d.join(', ') + '. Annulez l’une des factures par un avoir.'),
    F.factures().map(f => h('a', { class: 'ligne', href: '#/facture/' + f.id }, h('span', {}, h('strong', {}, `${f.numero} · ${f.client.nom}`), h('small', {}, `${M.dateFr(f.date)} · ${euros(f.ttc)} · ${F.etat(f)}`))))];
}
let nf = null;
function factureNouvelle() {
  nf ||= { date: M.aujourdhui(), dateLivraison: M.aujourdhui(), lignes: [{ format: 500 }] };
  const s = F.societe(), total = h('p', { class: 'carte' });
  const calcul = () => { const t = F.totaux(nf.lignes, s); total.textContent = `Total HT ${euros(t.ht)} · TVA ${euros(t.tva)} · À payer ${euros(t.ttc)}`; };
  const redessiner = () => aller('#/facture-nouvelle');
  const lignes = nf.lignes.map((l, i) => { const lt = db.lire(l.lotId);
    return carte(h('h2', {}, `Ligne ${i + 1}`), liste(l, 'lotId', 'Lot', optLots(), redessiner), choix(l, 'format', 'Format', P.FORMATS, redessiner),
      lt && h('p', { class: 'discret' }, `En stock dans ce lot : ${P.enStock(lt.miel, l.format || 0, lt.id)}`),
      compteur(l, 'qte', l.format ? 'Nombre de pots' : 'Poids (kg)'), compteur(l, 'prix', s.regime === 'assujetti' ? 'Prix unitaire HT (€)' : 'Prix unitaire (€)', { pas: 0.1 }), compteur(l, 'remise', 'Remise (%)'),
      nf.lignes.length > 1 && bouton('Retirer la ligne', () => { nf.lignes.splice(i, 1); redessiner(); }, 'petit')); });
  const zone = h('div', { oninput: calcul, onclick: calcul }, liste(nf, 'clientId', 'Magasin', F.clients().map(c => [c.id, c.nom])), lien('+ Nouveau magasin', '#/magasins'),
    saisie(nf, 'date', 'Date de facture', 'date'), saisie(nf, 'dateLivraison', 'Date de livraison', 'date'), lignes, bouton('+ Ajouter une ligne', () => { nf.lignes.push({ format: 500 }); redessiner(); }), total);
  calcul();
  return [titre('Nouvelle facture'), zone, bouton('✔ Émettre la facture', async () => {
    if (!confirm('Émettre la facture ? Elle ne pourra plus être modifiée.')) return;
    const f = await F.emettre(nf); nf = null; toast('Facture ' + f.numero + ' émise'); aller('#/facture/' + f.id); }, 'principal')];
}
function facture(id) {
  const f = db.lire(id);
  if (!f) return [titre('Facture introuvable')];
  const v = f.vendeur, c = f.client, assujetti = v.regime === 'assujetti', etat = F.etat(f), p = { mode: 'Virement' };
  const bloc = (...l) => h('div', {}, l.filter(Boolean).map(x => h('div', {}, x)));
  const document_ = h('article', { class: 'facture' },
    h('div', { class: 'entete' }, bloc(h('b', {}, v.nom + (v.ei ? ' EI' : '')), v.adresse, 'SIRET ' + v.siret, v.complement, assujetti && 'TVA ' + v.tvaIntra, v.tel, v.email),
      bloc(h('b', {}, c.nom), c.adresse, 'SIREN ' + c.siren, c.tvaIntra && 'TVA ' + c.tvaIntra, c.livraison && 'Livraison : ' + c.livraison)),
    h('h2', {}, `${f.avoirDe ? 'AVOIR' : 'FACTURE'} n° ${f.numero}`),
    h('p', {}, `Date : ${M.dateFr(f.date)} · Livraison : ${M.dateFr(f.dateLivraison)} · Nature : livraison de biens`),
    f.avoirDe && h('p', {}, `Annule la facture ${f.avoirDe}. Motif : ${f.motif}`),
    table(['Désignation', 'Lot / DDM', 'Qté', assujetti ? 'P.U. HT' : 'P.U.', 'Remise', assujetti ? 'Total HT' : 'Total'],
      f.lignes.map(l => [l.designation, `${l.lot} · ${M.dateFr(l.ddm)}`, String(l.qte).replace('.', ','), euros(l.prix), l.remise ? l.remise + ' %' : '—', euros(l.ht)])),
    h('div', { class: 'totaux' }, assujetti ? [h('div', {}, 'Total HT : ' + euros(f.ht)), h('div', {}, `TVA ${String(f.taux).replace('.', ',')} % : ${euros(f.tva)}`), h('b', {}, 'Total TTC : ' + euros(f.ttc))]
      : [h('b', {}, 'Total à payer : ' + euros(f.ttc)), h('div', {}, v.mention)]),
    !f.avoirDe && bloc(`Échéance : ${M.dateFr(f.echeance)}`, v.iban && 'IBAN : ' + v.iban, v.escompte, v.penalites));
  return [h('p', { class: 'sans-impression' }, `État : ${etat}${f.annuleePar ? ' (avoir ' + f.annuleePar + ')' : ''}`), document_,
    h('div', { class: 'sans-impression' }, bouton('🖨️ Imprimer / enregistrer en PDF', () => { const t = document.title; document.title = `${f.numero} ${c.nom}`; print(); document.title = t; }, 'principal'),
      ['À payer', 'En retard'].includes(etat) && [choix(p, 'mode', 'Moyen de paiement', ['Virement', 'Chèque', 'Espèces', 'Carte']), bouton('💶 Marquer payée', async () => { await F.payer(id, p.mode); aller('#/facture/' + id); })],
      !f.avoirDe && !f.annuleePar && bouton('Annuler par un avoir', async () => { if (!confirm('Créer un avoir total ? La marchandise revient en stock.')) return; const a = await F.annuler(id); aller('#/facture/' + a.id); }),
      lien('Toutes les factures', '#/factures'))];
}
export const routesFactures = { lots, 'lot-nouveau': lotNouveau, lot, magasins, entreprise, factures, 'facture-nouvelle': factureNouvelle, facture };
