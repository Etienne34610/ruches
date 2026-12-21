// Journaux (visites, nourrissements, traitements, opérations, récoltes), synthèse et correction des saisies.
import * as db from './db.js';
import * as M from './model.js';
import { h, toast, bouton, lien, choix, compteur, saisie, liste, table } from './ui.js';
import { aller, descriptif, brouillon, brouillons, validations, validerBtn } from './views.js';
import * as V from './voice.js';

const ONGLETS = [['synthese', 'Synthèse'], ['visites', 'Visites'], ['nourrissements', 'Nourrissements'], ['traitements', 'Traitements'], ['pesees', 'Pesées'], ['courbes', 'Courbes'], ['operations', 'Opérations'], ['recoltes', 'Récoltes']];
const PERIODES = ['7 jours', '30 jours', 'Cette année', 'Année passée', 'Tout'];
const f = { periode: '30 jours', rucher: null, texte: '', limite: 100 };
export const barreOnglets = actif => h('div', { class: 'onglets' }, ONGLETS.map(([k, l]) => lien(l, k === 'courbes' ? '#/courbes' : '#/journaux/' + k, k === actif ? 'puce active' : 'puce')));
const titre = t => h('h1', {}, t);
const carte = (...c) => h('section', { class: 'carte' }, ...c);
const optRuchers = () => db.liste('rucher').sort((a, b) => a.nom.localeCompare(b.nom)).map(r => [r.id, r.nom]);
const optRuches = () => M.ruches().map(r => [r.id, `Ruche ${r.numero} · ${M.rucher(r.rucherId)}`]);
const jourMoins = n => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

function bornes() {
  const an = +M.aujourdhui().slice(0, 4);
  return { '7 jours': [jourMoins(7), '9999'], '30 jours': [jourMoins(30), '9999'], 'Cette année': [`${an}-01-01`, '9999'], 'Année passée': [`${an - 1}-01-01`, `${an - 1}-12-31`] }[f.periode] || ['', '9999'];
}
const dansPeriode = e => { const [a, b] = bornes(); return !a || (!!e.date && e.date >= a && e.date <= b); };
const numRuche = e => String(db.lire(e.rucheId)?.numero ?? '');
const garde = e => dansPeriode(e) && (!f.rucher || e.rucherId === f.rucher) && (!f.texte || numRuche(e).startsWith(f.texte));
const parDate = (a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt.localeCompare(a.updatedAt);

const SOURCES = {
  visites: () => db.liste('visite'), pesees: () => db.liste('pesee'), operations: () => db.liste('operation'), recoltes: () => db.liste('recolte'),
  nourrissements: () => db.liste('traitement').filter(t => t.categorie === 'Nourrissement'),
  traitements: () => db.liste('traitement').filter(t => t.categorie !== 'Nourrissement'),
};
// Un soin donné à tout un rucher est affiché sur une seule ligne.
const cleGroupe = e => [e.date, e.categorie, e.produit, e.rucherId || '', e.quantite ?? '', e.unite || '', e.notes || ''].join('|');
function lignes(onglet) {
  const l = SOURCES[onglet]().filter(garde).sort(parDate);
  if (onglet === 'nourrissements' || onglet === 'traitements') {
    const m = new Map();
    l.forEach(e => { const k = cleGroupe(e); if (!m.has(k)) m.set(k, { e, ids: [], ruches: [] }); const g = m.get(k); g.ids.push(e.id); g.ruches.push(numRuche(e)); });
    return [...m.values()];
  }
  return l.map(e => ({ e, ids: [e.id], ruches: [numRuche(e)] }));
}
const resume = n => { const t = [...n].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })); return t.slice(0, 8).join(', ') + (t.length > 8 ? '…' : ''); };

function ligne(g) {
  const e = g.e, [nature, detail] = descriptif(e), nums = g.ruches.filter(Boolean);
  const qui = g.ids.length > 1 ? `${g.ids.length} ruches (${resume(nums)})` : nums.length ? 'Ruche ' + nums[0] : '';
  return h('div', { class: 'evt' }, h('strong', {}, `${M.dateFr(e.date)} · ${qui ? qui + ' · ' : ''}${nature}`), h('div', {}, detail), e.rucherId && h('small', { class: 'discret' }, M.rucher(e.rucherId)),
    h('div', {}, lien('✏️ Corriger', '#/corriger/' + g.ids.join(','), 'petit'),
      bouton('Supprimer', async () => {
        if (!confirm(g.ids.length > 1 ? `Supprimer ces ${g.ids.length} lignes ?` : M.messageSuppression(e))) return;
        for (const id of g.ids) await M.supprimerEvenement(db.lire(id));
        aller(location.hash);
      }, 'petit')));
}

function exporter(onglet) {
  const l = SOURCES[onglet]().filter(garde).sort(parDate);
  const c = x => '"' + String(x ?? '').replace(/"/g, '""').replace(/\s*\n\s*/g, ' ') + '"';
  const csv = ['Date;Rucher;Ruche;Nature;Détail', ...l.map(e => { const [n, d] = descriptif(e); return [M.dateFr(e.date), M.rucher(e.rucherId), numRuche(e), n, d].map(c).join(';'); })].join('\r\n');
  const a = h('a', { download: `journal-${onglet}-${M.aujourdhui()}.csv`, href: URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })) });
  a.click();
}

function filtres(redessiner, avecTexte) {
  return [h('div', { class: 'deux' }, liste(f, 'periode', 'Période', PERIODES.map(x => [x, x]), () => { f.periode ||= '30 jours'; f.limite = 100; redessiner(); }),
    liste(f, 'rucher', 'Rucher', optRuchers(), () => { f.limite = 100; redessiner(); }))];
}

function synthese() {
  const dans = e => dansPeriode(e) && (!f.rucher || e.rucherId === f.rucher);
  const vis = db.liste('visite').filter(dans), tr = db.liste('traitement').filter(dans), ops = db.liste('operation').filter(dans), rec = db.liste('recolte').filter(dans);
  const nour = tr.filter(t => t.categorie === 'Nourrissement'), soin = tr.filter(t => t.categorie !== 'Nourrissement');
  const compte = (l, cle) => { const m = new Map(); l.forEach(x => m.set(cle(x), (m.get(cle(x)) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]); };
  const tuile = (v, l) => h('div', { class: 'tuile' }, h('b', {}, v), h('span', {}, l));
  const parProduit = new Map();
  nour.forEach(t => { const k = `${t.produit || '?'}|${t.unite || ''}`; const o = parProduit.get(k) || { n: 0, q: 0 }; o.n++; o.q += M.num(t.quantite) || 0; parProduit.set(k, o); });
  const ruchers = [...new Set([...vis, ...tr, ...rec].map(e => e.rucherId))].filter(x => x !== undefined);
  const nonVisitees = M.ruches().filter(r => M.estActive(r) && (!f.rucher || r.rucherId === f.rucher) && (!r.derniereVisite || r.derniereVisite < jourMoins(30)))
    .sort((a, b) => (a.derniereVisite || '').localeCompare(b.derniereVisite || ''));
  const enCours = db.liste('traitement').filter(t => t.dateFin && t.dateFin >= M.aujourdhui() && (!f.rucher || t.rucherId === f.rucher));
  const pes = db.liste('pesee').filter(dans), parRuche = new Map();
  pes.forEach(p => { if (!parRuche.has(p.rucheId)) parRuche.set(p.rucheId, []); parRuche.get(p.rucheId).push(p); });
  const evol = [...parRuche].filter(([, l]) => l.length > 1).map(([id, l]) => { l.sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt.localeCompare(b.updatedAt));
    return [db.lire(id)?.numero ?? '?', l[0].poids, l.at(-1).poids, Math.round((l.at(-1).poids - l[0].poids) * 100) / 100, Math.round((Date.parse(l.at(-1).date) - Date.parse(l[0].date)) / 864e5)]; }).sort((a, b) => b[3] - a[3]);
  const recent = [...vis, ...tr, ...ops, ...rec, ...pes].sort(parDate).slice(0, 12);
  return [h('div', { class: 'tuiles' }, tuile(vis.length, 'visites'), tuile(new Set(vis.map(v => v.rucheId)).size, 'ruches visitées'), tuile(nour.length, 'nourrissements'), tuile(soin.length, 'traitements'),
      tuile(M.somme(rec, r => r.poids) + ' kg', 'récolté'), tuile(ops.length, 'opérations')),
    carte(h('h2', {}, 'Nourrissements'), parProduit.size ? table(['Produit', 'Ruches', 'Quantité'], [...parProduit].map(([k, o]) => { const [p, u] = k.split('|'); return [p, o.n, `${Math.round(o.q * 100) / 100} ${u}`]; })) : h('p', {}, 'Aucun.')),
    carte(h('h2', {}, 'Traitements'), soin.length ? table(['Produit', 'Ruches', 'Dernier'], compte(soin, t => t.produit || 'Non précisé').map(([p, n]) => [p, n, M.dateFr(soin.filter(t => (t.produit || 'Non précisé') === p).map(t => t.date).sort().pop())])) : h('p', {}, 'Aucun.'),
      enCours.length > 0 && h('p', { class: 'alerte' }, `En cours : ${enCours.length} traitement(s) avec fin prévue (jusqu’au ${M.dateFr(enCours.map(t => t.dateFin).sort().pop())}). Pas de récolte de miel sur ces ruches.`)),
    carte(h('h2', {}, 'Évolution du poids des ruches'), evol.length ? [table(['Ruche', 'Début', 'Fin', 'Variation'], evol.slice(0, 10).map(x => [x[0], x[1], x[2], `${x[3] > 0 ? '+' : ''}${x[3]} kg en ${x[4]} j`])),
      evol.length > 10 && h('p', { class: 'discret' }, `${evol.length} ruches pesées au moins deux fois ; les 10 plus fortes variations positives sont affichées. Détail dans l’onglet Pesées.`)]
      : h('p', {}, 'Il faut au moins deux pesées d’une même ruche sur la période.')),
    carte(h('h2', {}, 'Opérations'), ops.length ? table(['Nature', 'Nombre'], compte(ops, o => o.nature)) : h('p', {}, 'Aucune.')),
    carte(h('h2', {}, 'Par rucher'), ruchers.length ? table(['Rucher', 'Visites', 'Nourr.', 'Trait.', 'Récolte'], ruchers.map(id => [M.rucher(id), vis.filter(x => x.rucherId === id).length, nour.filter(x => x.rucherId === id).length,
      soin.filter(x => x.rucherId === id).length, M.somme(rec.filter(x => x.rucherId === id), x => x.poids) + ' kg'])) : h('p', {}, 'Aucune activité.')),
    carte(h('h2', {}, `Colonies sans visite depuis 30 jours (${nonVisitees.length})`), nonVisitees.slice(0, 15).map(r => h('a', { class: 'ligne', href: '#/ruche/' + r.id }, h('b', { class: 'numero' }, r.numero),
      h('span', {}, h('strong', {}, r.derniereVisite ? 'Dernière visite ' + M.dateFr(r.derniereVisite) : 'Jamais visitée'), h('small', {}, M.rucher(r.rucherId))))), nonVisitees.length > 15 && h('p', {}, '… et ' + (nonVisitees.length - 15) + ' autres.')),
    carte(h('h2', {}, 'Dernières actions'), recent.map(e => ligne({ e, ids: [e.id], ruches: [numRuche(e)] })))];
}

function journaux(onglet = 'synthese') {
  if (!SOURCES[onglet] && onglet !== 'synthese') onglet = 'synthese';
  const entete = [titre('Journaux'), barreOnglets(onglet)];
  const redessiner = () => aller(location.hash);
  if (onglet === 'synthese') return [...entete, ...filtres(redessiner), ...synthese()];
  const zone = h('div', {});
  const dessiner = () => {
    const l = lignes(onglet);
    zone.replaceChildren(h('p', { class: 'discret' }, `${l.length} ligne(s)`), ...l.slice(0, f.limite).map(ligne),
      l.length > f.limite ? bouton('Afficher la suite', () => { f.limite += 100; dessiner(); }) : '', l.length ? '' : h('p', {}, 'Rien sur cette période.'));
  };
  const i = h('input', { type: 'search', inputmode: 'numeric', placeholder: 'N° de ruche', 'aria-label': 'Numéro de ruche', value: f.texte, oninput: () => { f.texte = i.value.trim(); f.limite = 100; dessiner(); } });
  dessiner();
  return [...entete, ...filtres(redessiner), i, bouton('⬇️ Exporter en CSV (Excel)', () => exporter(onglet)), zone];
}

function corriger(idsTxt) {
  const ids = (idsTxt || '').split(','), e = db.lire(ids[0]);
  if (!e || !['visite', 'traitement', 'operation', 'recolte', 'pesee'].includes(e.type)) return [titre('Cette ligne ne se corrige pas ici')];
  const b = { ...e, ajouts: { ...(e.ajouts || {}) } };
  const retour = () => history.length > 1 ? history.back() : aller('#/journaux');
  const fin = (msg, action) => [bouton('✔ Enregistrer', async () => { await action(); toast(msg); retour(); }, 'principal'), bouton('Annuler', retour)];
  const ruche = e.rucheId && ids.length === 1 ? liste(b, 'rucheId', 'Ruche', optRuches()) : null;
  if (e.type === 'visite') {
    const cles = [...Object.entries(M.CADRES), ['hausses', 'Hausses'], ['partitions', 'Partitions']];
    return [titre('Corriger la visite'), h('p', { class: 'discret' }, `Ruche ${numRuche(e)}. Modifier les ajouts ou retraits corrige aussi la ruche et les stocks.`), saisie(b, 'date', 'Date', 'date'),
      choix(b, 'meteo', 'Météo', M.METEOS), compteur(b, 'temperature', 'Température °C', { min: -20 }), choix(b, 'oeufs', 'Ponte / œufs', ['Oui', 'Non']), choix(b, 'reineVue', 'Reine vue', ['Oui', 'Non']),
      choix(b, 'cellules', 'Cellules royales', ['Oui', 'Non']), choix(b, 'force', 'Force', M.FORCES), h('h2', {}, 'Cadres observés'), cles.map(([k, n]) => compteur(b, k, n)),
      h('h2', {}, 'Ajoutés (+) ou retirés (−)'), cles.map(([k, n]) => compteur(b.ajouts, k, '± ' + n, { min: -50 })), saisie(b, 'notes', 'Observations', 'zone'),
      ...fin('Visite corrigée', () => M.modifierVisite(e.id, b))];
  }
  if (e.type === 'traitement') {
    const nour = e.categorie === 'Nourrissement';
    return [titre(`Corriger ${nour ? 'le nourrissement' : 'le traitement'}`), ids.length > 1 && h('p', { class: 'alerte' }, `Cette correction s’applique aux ${ids.length} ruches de la ligne.`), ruche,
      saisie(b, 'date', 'Date', 'date'), choix(b, 'produit', 'Produit', nour ? M.NOURRITURES : M.PRODUITS_SANITAIRES), compteur(b, 'quantite', 'Quantité par ruche', { pas: nour ? 0.5 : 1 }),
      choix(b, 'unite', 'Unité', ['L', 'ml', 'kg', 'g', 'lanière']), ...(nour ? [] : [saisie(b, 'lot', 'N° de lot'), saisie(b, 'dateFin', 'Date de fin / retrait', 'date')]), saisie(b, 'notes', 'Remarque', 'zone'),
      ...fin('Corrigé', async () => {
        if (!b.date) throw new Error('La date est obligatoire.');
        const nouveau = ids.map(id => ({ ...db.lire(id), date: b.date, produit: b.produit, quantite: M.num(b.quantite), unite: b.unite, lot: b.lot, dateFin: b.dateFin, notes: b.notes,
          ...(ruche ? { rucheId: b.rucheId, rucherId: db.lire(b.rucheId)?.rucherId } : {}) }));
        await db.sauver(...nouveau);
      })];
  }
  if (e.type === 'pesee') {
    return [titre('Corriger la pesée'), ruche, saisie(b, 'date', 'Date', 'date'), compteur(b, 'poids', 'Poids de la ruche (kg)', { pas: 0.5 }), saisie(b, 'notes', 'Remarque'),
      ...fin('Pesée corrigée', () => M.enregistrerPesee({ ...e, ...b }))];
  }
  if (e.type === 'recolte') {
    return [titre('Corriger la récolte'), ruche, saisie(b, 'date', 'Date', 'date'), compteur(b, 'poids', 'Poids (kg)', { pas: 0.5 }), choix(b, 'miel', 'Type de miel', M.TYPES_MIEL),
      compteur(b, 'humidite', 'Humidité (%)'), saisie(b, 'notes', 'Remarque'), e.lotId && h('p', { class: 'discret' }, 'Cette récolte fait partie d’un lot : le poids du lot ne change pas.'),
      ...fin('Récolte corrigée', async () => {
        const poids = M.num(b.poids);
        if (!(poids > 0 && poids < 200)) throw new Error('Poids entre 0 et 200 kg.');
        const r = db.lire(b.rucheId);
        await db.sauver({ ...e, date: b.date, poids, miel: b.miel, humidite: M.num(b.humidite), notes: b.notes, rucheId: b.rucheId, rucherId: r?.rucherId ?? e.rucherId });
      })];
  }
  return [titre('Corriger l’opération'), h('p', {}, h('b', {}, e.nature)), h('p', { class: 'discret' }, 'Ceci corrige le texte du journal ; les cadres et stocks ne sont pas recalculés.'),
    saisie(b, 'date', 'Date', 'date'), saisie(b, 'detail', 'Détail', 'zone'), ...fin('Corrigé', () => db.sauver({ ...e, date: b.date, detail: b.detail }))];
}

validations.pesee = async () => {
  const b = brouillons.pesee, p = await M.enregistrerPesee(b), n = db.lire(b.rucheId).numero, v = M.texteVariation(M.variation(p));
  delete brouillons.pesee;
  const msg = `Ruche ${n} : ${p.poids} kilos${v ? ', ' + v : ''}`;
  toast(msg); V.dire(msg); aller('#/pesee');
};
function pesee(id) {
  const b = brouillon('pesee', id), r = db.lire(b.rucheId), l = r ? M.peseesDe(r.id).slice(-5).reverse() : [];
  return [titre('Pesée de ruche'), liste(b, 'rucheId', 'Ruche', optRuches(), () => aller('#/pesee/' + b.rucheId)),
    l.length > 0 && carte(h('b', {}, `Dernières pesées de la ruche ${r.numero}`), l.map(p => h('div', {}, `${M.dateFr(p.date)} : ${p.poids} kg ${M.texteVariation(M.variation(p)) ? '(' + M.texteVariation(M.variation(p)) + ')' : ''}`))),
    compteur(b, 'poids', 'Poids (kg)', { pas: 0.5 }), saisie(b, 'date', 'Date', 'date'), saisie(b, 'notes', 'Remarque'), validerBtn('pesee')];
}
export const routesJournaux = { journaux, corriger, pesee };
