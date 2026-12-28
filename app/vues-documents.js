// Écrans « Documents officiels » : cahier de miellerie et registre d'élevage, prêts à imprimer ou à enregistrer en PDF.
import { dateFr } from './model.js';
import { h, bouton, lien } from './ui.js';
import { aller } from './views.js';
import * as D from './documents.js';

let annee = new Date().getFullYear();
// Tableau imprimable ; `lignes` vide => message, `blanc` => lignes vides à remplir au stylo.
function tab(entetes, lignes, { message = 'Aucune ligne cette année', blanc = 0 } = {}) {
  const l = lignes.length ? lignes : blanc ? [] : [[h('i', {}, message), ...Array(entetes.length - 1).fill('')]];
  for (let i = 0; i < blanc; i++) l.push(entetes.map(() => '\u00a0'));
  return h('div', { class: 'defile' }, h('table', { class: 'doc-table' }, h('thead', {}, h('tr', {}, entetes.map(e => h('th', {}, e)))), h('tbody', {}, l.map(r => h('tr', {}, r.map(c => h('td', {}, c ?? '')))))));
}
const idCarte = (soc, napi = true) => h('table', { class: 'doc-table identite' }, h('tbody', {},
  [['Exploitation', soc.nom], ['Adresse', soc.adresse], napi && ['Numéro d’apiculteur (NAPI)', soc.napi], ['Numéro SIRET', soc.siret], ['Date de génération', dateFr(new Date().toISOString().slice(0, 10))]].filter(Boolean)
    .map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v || h('i', {}, 'à compléter'))))));
const entete = (t, s) => [h('h1', {}, t), s && h('p', { class: 'discret' }, s)];

function hub() {
  const sauve = () => { try { localStorage.setItem('anneeDocs', annee); } catch { /* sans importance */ } };
  const a = h('select', { 'aria-label': 'Année', onchange: () => { annee = +a.value; sauve(); aller(location.hash); } }, D.anneesDisponibles().map(x => h('option', { value: x, selected: x === annee }, x)));
  const c = D.cahier(annee), m = c.manques, r = D.registre(annee);
  const alertes = [!m.nom && 'Nom de l’exploitation manquant', !m.napi && 'Numéro d’apiculteur (NAPI) manquant', !m.siret && 'SIRET manquant'].filter(Boolean);
  return [h('h1', {}, 'Documents officiels'), h('p', { class: 'discret' }, 'Construits à partir de vos saisies. Ouvrez, vérifiez, puis imprimez ou enregistrez en PDF.'),
    h('label', { class: 'champ' }, h('span', { class: 'titre' }, 'Année'), a),
    alertes.length > 0 && h('div', { class: 'alerte' }, h('b', {}, 'À compléter dans « Mon entreprise » : '), alertes.join(' · '), ' ', lien('Ouvrir', '#/entreprise', 'petit')),
    h('section', { class: 'carte' }, h('h2', {}, '📒 Cahier de miellerie'), h('p', {}, `${c.recoltes.length} récolte(s) · ${c.conditionnement.length} mise(s) en pot · ${c.vrac.length + c.pros.length} livraison(s)`),
      m.recoltesSansLot + m.ventesSansLot > 0 && h('p', { class: 'alerte' }, `${m.recoltesSansLot} récolte(s) et ${m.ventesSansLot} vente(s) sans numéro de lot : la traçabilité sera incomplète. `, lien('Lots', '#/lots', 'petit')),
      lien('Ouvrir le cahier de miellerie', `#/doc/cahier-${annee}`, 'principal')),
    h('section', { class: 'carte' }, h('h2', {}, '📕 Registre d’élevage'), h('p', {}, `${r.nbInterventions} intervention(s) sanitaires et nourrissements · ${r.deplacements.length} déplacement(s)`),
      lien('Ouvrir le registre d’élevage', `#/doc/registre-${annee}`, 'principal')),
    h('p', { class: 'discret' }, 'Le cahier de miellerie se conserve 5 ans, le registre d’élevage 5 ans après la dernière inscription, les factures 10 ans (durées indicatives).')];
}

const barre = () => h('div', { class: 'sans-impression barre-doc' }, bouton('🖨️ Imprimer / enregistrer en PDF', () => window.print(), 'principal'), lien('← Documents', '#/documents'));
const css = h('style', {}, '@media print{@page{size:A4 landscape;margin:10mm}}');

function pageCahier(a) {
  const c = D.cahier(a), s = c.soc;
  return h('div', { class: 'doc' }, css, barre(),
    h('section', { class: 'doc-page' }, h('h1', {}, `Cahier de miellerie – année ${a}`), h('h2', {}, 'Registre de traçabilité du miel'), idCarte(s), h('p', { class: 'discret' }, 'Le cahier de miellerie doit être conservé 5 ans.')),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Récolte du miel'), h('p', { class: 'discret' }, 'Poids en kg. La tare (poids à vide des hausses) n’est pas suivie dans l’application : à reporter à la main si besoin.'),
      tab(['Date de récolte', 'Origine(s)', 'Type de miel', 'Poids total net après extraction', 'Tare', 'Numéros de lots de référence', 'Analyses', 'Autres utilisations que la vente'],
        c.recoltes.map(r => [dateFr(r.date), r.origines, r.miel, `${r.kg} kg`, '', r.lots, r.analyses, '']), { message: 'Aucune récolte enregistrée cette année' })),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Ventes en vrac, fûts'), h('p', { class: 'discret' }, 'Un même lot peut sortir en plusieurs livraisons. Quantités en kg.'),
      tab(['Date de livraison ou de facturation', 'Client', 'Numéros de lots livrés', 'Quantité vendue', 'N° de document commercial'], c.vrac.map(v => [dateFr(v.date), v.client, v.lot, `${v.kg} kg`, v.doc]), { message: 'Aucune vente en vrac enregistrée cette année' })),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Conditionnement pour la vente en demi-gros, pots et seaux'),
      tab(['Numéro(s) de lot(s) de référence', 'Période de mise en pots', 'Quantité mise en pots (kg)', 'Pots 1 kg', '500 g', '250 g', 'Autres', 'DDM', 'N° de lot final'],
        c.conditionnement.map(x => [x.lots, dateFr(x.date), x.kg, x.n1000, x.n500, x.n250, x.autres, dateFr(x.ddm), x.final]), { message: 'Aucune mise en pot enregistrée cette année', blanc: 3 }),
      h('p', { class: 'discret' }, 'La DDM sous la forme jj/mm/aa peut servir de numéro de lot final ; sinon un numéro de lot distinct est porté sur le pot.')),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Livraisons aux professionnels (pots)'), h('p', { class: 'discret' }, 'Pour retrouver les clients à alerter en cas de retrait d’un lot.'),
      tab(['Date', 'Client', 'Produit', 'Numéro de lot', 'DDM', 'Quantité (pots)', 'N° de facture'], c.pros.map(v => [dateFr(v.date), v.client, v.article, v.lot, dateFr(v.ddm), v.nb, v.doc]), { message: 'Aucune livraison de pots cette année' })),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Registre des clients professionnels'), h('p', { class: 'discret' }, 'Clients à alerter en cas de retrait d’un lot.'),
      tab(['Nom', 'Coordonnées', `Lots reçus en ${a}`], c.clients.map(x => [x.nom, x.coord, x.lots]), { message: 'Aucun client enregistré', blanc: c.clients.length ? 0 : 8 })),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Gestion des réclamations des consommateurs'), h('p', { class: 'discret' }, 'Non suivi dans l’application : à compléter à la main.'),
      tab(['Date de la réclamation', 'Nature et numéro de lot concerné', 'Suite donnée (recherche de la cause, action corrective)'], [], { blanc: 8 })),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Documents à conserver sur l’exploitation'),
      h('div', { class: 'defile' }, h('table', { class: 'doc-table' }, h('thead', {}, h('tr', {}, ['Document', 'Conservation', 'Présent', 'Manquant', 'Sans objet'].map(x => h('th', {}, x)))),
        h('tbody', {}, D.DOCUMENTS_A_CONSERVER.flatMap(([cat, l]) => [h('tr', { class: 'cat' }, h('th', { colspan: 5 }, cat)), ...l.map(([d, dur]) => h('tr', {}, h('td', {}, d), h('td', {}, dur), h('td', {}, ''), h('td', {}, ''), h('td', {}, '')))])))),
      h('p', { class: 'discret' }, 'Sources : guide des bonnes pratiques apicoles (ITSAP, chapitre D) et cahier de miellerie ITSAP 2016. Durées indicatives.')));
}

function pageRegistre(a) {
  const r = D.registre(a), s = r.soc, soc = s, tabSoins = (l, entete, ligne) => tab(entete, l.map(ligne), { message: 'Aucune intervention' });
  return h('div', { class: 'doc' }, css, barre(),
    h('section', { class: 'doc-page' }, h('h1', {}, 'Registre d’élevage'), h('h2', {}, `Saison du 1 janv. ${a} au 31 déc. ${a}`), idCarte(s), h('p', { class: 'discret' }, 'Le registre d’élevage doit être conservé 5 ans à partir de la date d’inscription de la dernière information.')),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Adresses utiles'), h('p', { class: 'discret' }, 'Vétérinaire sanitaire, GDS / GDSA, DDPP, organisme de développement… à compléter à la main.'), tab(['Organisme', 'Nom', 'Coordonnées'], [], { blanc: 8 })),
    ...r.ruchers.map(x => h('section', { class: 'doc-page' }, h('h2', {}, 'Fiche sanitaire et soins par rucher'), h('p', {}, 'Rucher : ', h('b', {}, x.nom), x.commune ? ` · Commune : ${x.commune}` : ''),
      h('h3', {}, 'Comptage varroa'), tabSoins(x.soins.filter(s => s.genre === 'comptage'), ['Date', 'Type d’intervention', 'Nb ruches', 'Moyenne du comptage', 'Référence des ruches', 'Commentaires'], s => [dateFr(s.date), s.produit, s.nb, s.moyenne, s.refs, s.commentaires]),
      h('h3', {}, 'Traitement médicamenteux'), tabSoins(x.soins.filter(s => s.genre === 'soin'), ['Date', 'Type d’intervention', 'N° de lot', 'Nb ruches', 'Référence des ruches', 'Commentaires'], s => [dateFr(s.date), s.produit, s.lot, s.nb, s.refs, s.commentaires]),
      h('h3', {}, 'Nourrissement du rucher'), tabSoins(x.soins.filter(s => s.genre === 'nourrissement'), ['Date', 'Nourrissement', 'N° de lot', 'Nb ruches', 'Référence des ruches', 'Commentaires'], s => [dateFr(s.date), s.produit, s.lot, s.nb, s.refs, s.commentaires]))),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Comptage varroa (chronologique)'), tabSoins(r.comptages, ['Date', 'Rucher', 'Type d’intervention', 'Moyenne du comptage', 'Nombre de ruches', 'Référence des ruches', 'Réalisé par'], s => [dateFr(s.date), s.rucher, s.produit, s.moyenne, s.nb, s.refs, soc.nom || ''])),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Fiche sanitaire et soins (chronologique)'), tabSoins(r.medic, ['Date', 'Rucher', 'Type d’intervention', 'N° de lot', 'Nombre de ruches', 'Référence des ruches', 'Commentaires', 'Réalisé par'], s => [dateFr(s.date), s.rucher, s.produit, s.lot, s.nb, s.refs, s.commentaires, soc.nom || ''])),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Fiche nourrissement des colonies (chronologique)'), tabSoins(r.nourrissements, ['Date', 'Rucher', 'Nourrissement', 'N° de lot', 'Nombre de ruches', 'Référence des ruches', 'Commentaires', 'Réalisé par'], s => [dateFr(s.date), s.rucher, s.produit, s.lot, s.nb, s.refs, s.commentaires, soc.nom || ''])),
    h('section', { class: 'doc-page' }, h('h2', {}, 'Déplacement des ruches (chronologique)'), tab(['Date', 'Rucher départ', 'Rucher d’arrivée', 'Motif', 'Nombre de ruches', 'Référence des ruches', 'Réalisé par'], r.deplacements.map(d => [dateFr(d.date), d.depart, d.arrivee, d.motif, d.nb, d.refs, s.nom || '']), { message: 'Aucun déplacement' })));
}

function doc(cle) {
  const [type, a] = (cle || '').split('-');
  return type === 'cahier' ? pageCahier(+a) : type === 'registre' ? pageRegistre(+a) : h('p', {}, 'Document inconnu.');
}
export const routesDocuments = { documents: hub, doc };
