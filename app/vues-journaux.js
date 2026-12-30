// Journaux (visites, nourrissements, traitements, opérations, récoltes), synthèse et correction des saisies.
import * as db from './db.js';
import * as M from './model.js';
import { h, toast, bouton, lien, choix, compteur, saisie, liste, table } from './ui.js';
import { aller, descriptif, brouillon, brouillons, validations, validerBtn } from './views.js';
import * as V from './voice.js';
import * as P from './pilotage.js';
import * as K from './kpi.js';
import * as L from './lignees.js';
import * as R from './reines.js';

const ONGLETS = [['situation', 'Situation'], ['activite', 'Activité'], ['courbes', 'Courbes'], ['bilan', 'Bilan']];
const TYPES = [['tout', 'Tout'], ['visites', '📋 Visites'], ['controles', '👁 Contrôles'], ['mesures', '🧪 Mesures'], ['nourrissements', '🍬 Nourrissements'], ['traitements', '💊 Traitements'], ['pesees', '⚖️ Pesées'], ['operations', '🔧 Opérations'], ['recoltes', '🍯 Récoltes']];
const ICONES = { visite: '📋', controle: '👁', pesee: '⚖️', operation: '🔧', recolte: '🍯', tache: '✅' };
const PERIODES = ['7 jours', '30 jours', 'Cette année', 'Année passée', 'Tout'];
const f = { periode: '30 jours', rucher: null, texte: '', limite: 100, type: 'tout' };
const sit = { filtre: 'tout', rucher: null, texte: '', tri: 'urgence' };
export const barreOnglets = actif => h('div', { class: 'onglets' }, ONGLETS.map(([k, l]) => lien(l, k === 'courbes' ? '#/courbes' : k === 'situation' ? '#/journaux' : '#/journaux/' + k, k === actif ? 'puce active' : 'puce')));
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
  visites: () => db.liste('visite'), controles: () => db.liste('controle'), mesures: () => db.liste('mesure'), pesees: () => db.liste('pesee'), operations: () => db.liste('operation'), recoltes: () => db.liste('recolte'),
  nourrissements: () => db.liste('traitement').filter(t => t.categorie === 'Nourrissement'),
  traitements: () => db.liste('traitement').filter(t => t.categorie !== 'Nourrissement'),
};
// Un soin donné à tout un rucher est affiché sur une seule ligne.
const cleGroupe = e => [e.date, e.categorie, e.produit, e.rucherId || '', e.quantite ?? '', e.unite || '', e.notes || ''].join('|');
function lignes(onglet) {
  if (onglet === 'tout') return Object.keys(SOURCES).flatMap(lignes).sort((a, b) => parDate(a.e, b.e));
  const l = SOURCES[onglet]().filter(garde).sort(parDate);
  if (onglet === 'nourrissements' || onglet === 'traitements') {
    const m = new Map();
    l.forEach(e => { const k = cleGroupe(e); if (!m.has(k)) m.set(k, { e, ids: [], ruches: [] }); const g = m.get(k); g.ids.push(e.id); g.ruches.push(numRuche(e)); });
    return [...m.values()];
  }
  return l.map(e => ({ e, ids: [e.id], ruches: [numRuche(e)] }));
}
const resume = n => { const t = [...n].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })); return t.slice(0, 8).join(', ') + (t.length > 8 ? '…' : ''); };

const icone = e => e.type === 'traitement' ? (e.categorie === 'Nourrissement' ? '🍬' : '💊') : ICONES[e.type] || '•';
function ligne(g, sansDate) {
  const e = g.e, [nature, detail] = descriptif(e), nums = g.ruches.filter(Boolean);
  const qui = g.ids.length > 1 ? `${g.ids.length} ruches (${resume(nums)})` : nums.length ? 'Ruche ' + nums[0] : '';
  return h('div', { class: 'evt' }, h('strong', {}, `${icone(e)} ${sansDate ? '' : M.dateFr(e.date) + ' · '}${qui ? qui + ' · ' : ''}${nature}`), h('div', {}, detail), e.rucherId && h('small', { class: 'discret' }, M.rucher(e.rucherId)),
    h('div', {}, lien('✏️ Corriger', '#/corriger/' + g.ids.join(','), 'petit'),
      bouton('Supprimer', async () => {
        if (!confirm(g.ids.length > 1 ? `Supprimer ces ${g.ids.length} lignes ?` : M.messageSuppression(e))) return;
        for (const id of g.ids) await M.supprimerEvenement(db.lire(id));
        aller(location.hash);
      }, 'petit')));
}

function exporter(onglet) {
  const l = (onglet === 'tout' ? Object.values(SOURCES).flatMap(g => g()) : SOURCES[onglet]()).filter(garde).sort(parDate);
  const c = x => '"' + String(x ?? '').replace(/"/g, '""').replace(/\s*\n\s*/g, ' ') + '"';
  const csv = ['Date;Rucher;Ruche;Nature;Détail', ...l.map(e => { const [n, d] = descriptif(e); return [M.dateFr(e.date), M.rucher(e.rucherId), numRuche(e), n, d].map(c).join(';'); })].join('\r\n');
  const a = h('a', { download: `journal-${onglet}-${M.aujourdhui()}.csv`, href: URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })) });
  a.click();
}

function filtres(redessiner, avecTexte) {
  return [h('div', { class: 'deux' }, liste(f, 'periode', 'Période', PERIODES.map(x => [x, x]), () => { f.periode ||= '30 jours'; f.limite = 100; redessiner(); }),
    liste(f, 'rucher', 'Rucher', optRuchers(), () => { f.limite = 100; redessiner(); }))];
}

function bilan() {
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
  return [...pilotage(dans), h('h2', {}, 'Activité sur la période'), h('div', { class: 'tuiles' }, tuile(vis.length, 'visites'), tuile(new Set(vis.map(v => v.rucheId)).size, 'ruches visitées'), tuile(nour.length, 'nourrissements'), tuile(soin.length, 'traitements'),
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

// Indicateurs de pilotage : cadence, tâches, production, pertes, varroa, élevage.
function pilotage(dans) {
  const c = K.cadence(), t = K.taches(), pr = K.production(dans), pe = K.pertes(dans), va = K.varroa(dans), el = K.elevage(dans);
  const tuile = (v, l) => h('div', { class: 'tuile' }, h('b', {}, v), h('span', {}, l));
  return [h('h2', {}, 'Pilotage'), h('div', { class: 'tuiles' }, tuile(c.taux == null ? '—' : c.taux + ' %', 'cadence tenue'), tuile(t.retard, 'tâches en retard'), tuile(pr.kgParRuche == null ? '—' : String(pr.kgParRuche).replace('.', ',') + ' kg', 'récolté par ruche'),
      tuile(pe.n, 'pertes (colonies mortes)'), tuile(el.reussite == null ? '—' : el.reussite + ' %', 'réussite élevage')),
    carte(h('h2', {}, 'Cadence par rucher (maintenant)'), c.parRucher.length ? table(['Rucher', 'Colonies', 'À jour', 'À visiter', 'En retard', 'Cadence tenue'], c.parRucher.map(o => [M.rucher(o.id), o.total, o.v, o.o, o.r, o.taux == null ? '—' : o.taux + ' %'])) : h('p', {}, 'Aucune colonie.'),
      h('p', { class: 'discret' }, `Tâches : ${t.retard} en retard, ${t.semaine} cette semaine, ${t.faitesCeMois} faites ce mois-ci.`)),
    carte(h('h2', {}, 'État des colonies par rucher'), criteresParRucher()),
    carte(h('h2', {}, 'Production'), pr.parRucher.length ? [table(['Rucher', 'Kilos', 'Colonies actives', 'Kilos par colonie'], pr.parRucher.map(l => [l[0], l[1], l[2], l[3] ?? '—'])),
      pr.meilleures.length > 0 && h('p', {}, h('b', {}, 'Meilleures ruches : '), pr.meilleures.map(x => `${x[0]} (${String(x[2]).replace('.', ',')} kg)`).join(', ')),
      pr.moinsBonnes.length > 0 && h('p', {}, h('b', {}, 'Moins productives : '), pr.moinsBonnes.map(x => `${x[0]} (${String(x[2]).replace('.', ',')} kg)`).join(', '))] : h('p', {}, 'Aucune récolte sur la période.')),
    carte(h('h2', {}, 'Pertes'), pe.n ? [h('p', {}, `${pe.n} colonie(s) morte(s) sur la période (${pe.taux} %)${pe.ruches.length ? ' : ruches ' + pe.ruches.join(', ') : ''}. Causes : ${pe.causes.map(c => c[0] + ' (' + c[1] + ')').join(', ')}.`), lien('📜 Détail des pertes et causes', '#/pertes', 'petit')] : h('p', {}, 'Aucune colonie passée au statut « Morte » sur la période.')),
    carte(h('h2', {}, 'Efficacité des traitements varroa'), va.length ? [table(['Produit', 'Ruches', 'Comptage avant', 'Comptage après', 'Baisse'], va.map(x => [x.produit, x.n, x.avant, x.apres, x.baisse + ' %'])),
      h('p', { class: 'discret' }, 'Dernier comptage avant le traitement, premier comptage après sa fin (90 jours maximum).')] : h('p', { class: 'discret' }, 'Il faut, sur une même ruche, un comptage avant et un comptage après le traitement (produit « Comptage varroa », quantité = nombre de varroas).')),
    carte(h('h2', {}, 'Lignées : performance des filles'), (m => m.length ? [table(['Mère', 'Filles', 'Score moyen', 'Bonnes ou excellentes'], m.slice(0, 5).map(x => [h('a', { href: '#/lignees/' + x.q.id }, R.libelle(x.q)), x.s.filles, x.s.score ?? '—', x.s.bonnes == null ? '—' : x.s.bonnes + ' %'])), lien('🧬 Camemberts et détail par mère', '#/lignees', 'petit')] : h('p', { class: 'discret' }, 'Dès que des reines ont une mère enregistrée, les performances de leurs filles apparaissent ici.'))(L.meres(M.aujourdhui().slice(0, 4)))),
    carte(h('h2', {}, 'Élevage de reines'), el.lignes.length ? table(['Lot', 'Cupules', 'Acceptées', 'Ruchettes', 'Pondeuses', 'Acceptation', 'Réussite'], el.lignes.map(x => [x.nom + ' · ' + M.dateFr(x.date), x.cupules ?? '—', x.acceptees ?? '—', x.ruchettes ?? '—', x.pondeuses ?? '—', x.acceptation == null ? '—' : x.acceptation + ' %', x.reussite == null ? '—' : x.reussite + ' %']))
      : h('p', { class: 'discret' }, 'Aucun lot sur la période. Les résultats se saisissent dans la fiche de chaque plan d’élevage.'))];
}

// Tableau des critères (force, reine, réserves, sanitaire) et de la cadence, par rucher.
function criteresParRucher() {
  const l = P.situation(), m = new Map();
  l.forEach(x => { const k = x.r.rucherId || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
  const n = (g, fn) => g.filter(fn).length;
  const lignes = [...m].sort((a, b) => M.rucher(a[0]).localeCompare(M.rucher(b[0]), 'fr')).map(([k, g]) => [M.rucher(k), g.length,
    `${n(g, x => x.force === 'Faible')} / ${n(g, x => x.force === 'Moyenne')} / ${n(g, x => x.force === 'Forte' || x.force === 'Très forte')}`,
    n(g, x => x.reineASuivre), n(g, x => x.r.reserves === 'Basses'), n(g, x => x.sanitaireAlerte),
    g.some(x => x.st.couleur !== 'g') ? Math.round(100 * n(g, x => x.st.couleur === 'v') / n(g, x => x.st.couleur !== 'g')) + ' %' : '—']);
  return lignes.length ? table(['Rucher', 'Colonies', 'Faibles / moy. / fortes', 'Reines à suivre', 'Réserves basses', 'Sanitaire', 'Cadence tenue'], lignes) : h('p', {}, 'Aucune colonie.');
}

// ---- Onglet Situation : toutes les colonies, groupées par rucher, avec leur couleur ----
const jFr = j => j === Infinity ? 'jamais visitée' : j === 0 ? 'visitée aujourd’hui' : `visitée il y a ${j} j`;
const kg = x => String(x).replace('.', ',') + ' kg';
function ligneSituation(x) {
  const { r, st, q, age, p, e, soin, nour } = x;
  const reine = q ? `🐝 ${q.annee || '?'} ${q.couleur && q.couleur !== 'Non marquée' ? q.couleur : ''}${age >= P.reglageColonie().ageReine ? ' ⚠️' : ''}` : '🐝 reine non renseignée';
  const etat = [x.force && `${x.force}${r.cadresAbeilles != null ? ` (${r.cadresAbeilles} cadres)` : ''}`, r.reserves && `réserves ${r.reserves.toLowerCase()}`, r.qualiteReine && `reine ${r.qualiteReine.toLowerCase()}`, r.sanitaire && r.sanitaire !== 'RAS' && `sanitaire : ${r.sanitaire.toLowerCase()}`].filter(Boolean);
  const suivi = [p && `⚖️ ${kg(p.poids)}${e ? ` (${e.kg > 0 ? '+' : '−'}${kg(Math.abs(e.kg))})` : ''}`,
    soin && `💊 ${soin.produit || 'soin'} ${M.dateFr(soin.date)}${x.soinEnCours ? ` (jusqu’au ${M.dateFr(soin.dateFin)})` : ''}`, nour && `🍬 ${nour.produit || ''} ${M.dateFr(nour.date)}`].filter(Boolean);
  const alertes = [x.alertePoids && '⚠️ poids', x.reineASuivre && '👑 reine', x.sanitaireAlerte && '🩺'].filter(Boolean);
  return h('a', { class: 'sit', href: '#/ruche/' + r.id }, h('i', { class: 'pt ' + st.couleur }), h('b', { class: 'numero' }, r.numero),
    h('span', { class: 'sit-corps' }, h('strong', {}, jFr(st.dInt), st.dContact < st.dInt ? ` · contrôle il y a ${st.dContact} j` : ''), h('small', {}, [reine, ...etat].join(' · ')), suivi.length > 0 && h('small', {}, suivi.join(' · '))),
    alertes.length > 0 && h('em', { class: 'badges' }, alertes.join(' ')));
}
function situationCsv(l) {
  const c = x => '"' + String(x ?? '').replace(/"/g, '""') + '"';
  const csv = ['Rucher;Ruche;Statut;Jours depuis visite;Reine;Force;Cadres;Réserves;Qualité reine;Sanitaire;Dernier poids;Dernier soin', ...l.map(x => [M.rucher(x.r.rucherId), x.r.numero, { v: 'à jour', o: 'à visiter', r: 'en retard', g: '—' }[x.st.couleur],
    x.st.dInt === Infinity ? '' : x.st.dInt, x.q ? `${x.q.annee || ''} ${x.q.couleur || ''}` : '', x.force, x.r.cadresAbeilles, x.r.reserves, x.r.qualiteReine, x.r.sanitaire, x.p?.poids, x.soin ? `${x.soin.produit} ${x.soin.date}` : ''].map(c).join(';'))].join('\r\n');
  h('a', { download: `situation-${M.aujourdhui()}.csv`, href: URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })) }).click();
}
function situation() {
  const tous = P.situation(), mois = P.calendrier()[P.moisDe()], zone = h('div', {}), tuiles = h('div', { class: 'tuiles' });
  const cad = (a, b, mn, mx) => mx ? (mn && mn !== mx ? `tous les ${mn} à ${mx} jours` : `tous les ${mx} jours`) : 'aucune';
  const dessiner = () => {
    tuiles.replaceChildren(...Object.entries(P.FILTRES).map(([k, [lib, fn]]) => h('button', { type: 'button', class: 'tuile' + (sit.filtre === k ? ' sel' : ''), 'aria-pressed': String(sit.filtre === k),
      onclick: () => { sit.filtre = sit.filtre === k ? 'tout' : k; dessiner(); } }, h('b', {}, tous.filter(fn).length), h('span', {}, lib))));
    const fn = P.FILTRES[sit.filtre][1];
    const l = tous.filter(x => fn(x) && (!sit.rucher || x.r.rucherId === sit.rucher) && (!sit.texte || String(x.r.numero).startsWith(sit.texte)));
    const ordre = (a, b) => sit.tri === 'numero' ? String(a.r.numero).localeCompare(String(b.r.numero), 'fr', { numeric: true }) : (b.st.ratio - a.st.ratio) || String(a.r.numero).localeCompare(String(b.r.numero), 'fr', { numeric: true });
    const m = new Map();
    l.forEach(x => { const k = x.r.rucherId || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
    const ouvert = l.length <= 60 || sit.filtre !== 'tout' || !!sit.rucher || !!sit.texte;
    zone.replaceChildren(h('p', { class: 'discret' }, `${l.length} colonie(s) · `, h('i', { class: 'pt v' }), ' dans les délais ', h('i', { class: 'pt o' }), ' à visiter ', h('i', { class: 'pt r' }), ' en retard ', h('i', { class: 'pt g' }), ' pas de cadence ce mois'),
      ...[...m].sort((a, b) => M.rucher(a[0]).localeCompare(M.rucher(b[0]), 'fr')).map(([k, g]) => {
        const na = g.filter(x => x.st.couleur === 'o' || x.st.couleur === 'r').length;
        return h('details', { class: 'groupe-sit', open: ouvert }, h('summary', {}, h('b', {}, M.rucher(k)), h('span', {}, `${g.length} colonie(s)${na ? ` · ${na} à visiter` : ''}`)), ...g.sort(ordre).map(ligneSituation));
      }), l.length ? '' : h('p', {}, 'Aucune colonie dans cette sélection.'));
    zone.dataset.n = l.length; zone._liste = l;
  };
  const i = h('input', { type: 'search', inputmode: 'numeric', placeholder: 'N° de ruche', 'aria-label': 'Numéro de ruche', value: sit.texte, oninput: () => { sit.texte = i.value.trim(); dessiner(); } });
  dessiner();
  return [h('p', { class: 'mois' }, h('b', {}, `${P.MOIS[P.moisDe()]} : `), `visite : ${cad(0, 0, mois.vmin, mois.vmax)} · contrôle extérieur : ${cad(0, 0, mois.emin, mois.emax)}`, mois.objectif && h('small', {}, 'Objectif : ' + mois.objectif),
      mois.consigne && h('small', {}, mois.consigne), lien('⚙️ Régler le calendrier', '#/calendrier', 'petit')),
    tuiles, h('div', { class: 'deux' }, liste(sit, 'rucher', 'Rucher', optRuchers(), dessiner), liste(sit, 'tri', 'Tri', [['urgence', 'Les plus en retard d’abord'], ['numero', 'Par numéro']], dessiner)),
    i, bouton('⬇️ Exporter en CSV (Excel)', () => situationCsv(zone._liste)), zone];
}

// ---- Onglet Activité : tout ce qui a été fait, jour par jour ----
function activite() {
  const zone = h('div', {}), puces = h('div', { class: 'onglets' });
  const dessiner = () => {
    const l = lignes(f.type);
    puces.replaceChildren(...TYPES.map(([k, lib]) => h('button', { type: 'button', class: k === f.type ? 'puce active' : 'puce', onclick: () => { f.type = k; f.limite = 100; dessiner(); } }, lib + (k === f.type ? ` (${l.length})` : ''))));
    let jour = null;
    zone.replaceChildren(h('p', { class: 'discret' }, `${l.length} ligne(s)`), ...l.slice(0, f.limite).flatMap(g => {
      const t = g.e.date !== jour ? [h('h3', { class: 'jour' }, new Date(g.e.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))] : [];
      jour = g.e.date; return [...t, ligne(g, true)];
    }), l.length > f.limite ? bouton('Afficher la suite', () => { f.limite += 100; dessiner(); }) : '', l.length ? '' : h('p', {}, 'Rien sur cette période.'));
  };
  const i = h('input', { type: 'search', inputmode: 'numeric', placeholder: 'N° de ruche', 'aria-label': 'Numéro de ruche', value: f.texte, oninput: () => { f.texte = i.value.trim(); f.limite = 100; dessiner(); } });
  dessiner();
  return [...filtres(() => aller(location.hash)), puces, i, bouton('⬇️ Exporter en CSV (Excel)', () => exporter(f.type)), zone];
}

function journaux(onglet = '') {
  let actif = 'situation';
  if (onglet === 'bilan' || onglet === 'synthese') actif = 'bilan';
  else if (onglet === 'activite' || SOURCES[onglet]) { actif = 'activite'; if (SOURCES[onglet]) f.type = onglet; }
  const entete = [titre('Journaux'), barreOnglets(actif)];
  if (actif === 'bilan') return [...entete, ...filtres(() => aller(location.hash)), ...bilan()];
  if (actif === 'activite') return [...entete, ...activite()];
  return [...entete, ...situation()];
}

// ---- Réglages : calendrier des visites ----
function calendrier() {
  const mois = P.calendrier().map(x => ({ ...x })), col = P.reglageColonie(), c = { ...col };
  const nb = (o, cle, lib) => { const i = h('input', { inputmode: 'numeric', 'aria-label': lib, placeholder: '—', value: o[cle] ?? '', oninput: () => o[cle] = i.value === '' ? null : +i.value.replace(',', '.') });
    return h('label', { class: 'nb' }, h('span', {}, lib), i); };
  return [titre('Calendrier des visites'), h('p', { class: 'discret' }, 'Nombre de jours entre deux visites, mois par mois. Laissez vide : pas de cadence ce mois-là, donc pas d’alerte.'),
    ...mois.map((x, i) => h('section', { class: 'carte' }, h('h2', {}, P.MOIS[i]),
      h('div', { class: 'deux' }, h('div', {}, h('b', {}, 'Visite intérieure'), h('div', { class: 'deux' }, nb(x, 'vmin', 'de'), nb(x, 'vmax', 'à (jours)'))),
        h('div', {}, h('b', {}, 'Contrôle extérieur'), h('div', { class: 'deux' }, nb(x, 'emin', 'de'), nb(x, 'emax', 'à (jours)')))),
      saisie(x, 'objectif', 'Objectif du mois'), saisie(x, 'consigne', 'Consigne'))),
    h('section', { class: 'carte' }, h('h2', {}, 'Seuils'),
      h('div', { class: 'deux' }, nb(c, 'faible', 'Colonie faible : moins de … cadres'), nb(c, 'forte', 'Colonie forte : plus de … cadres')),
      h('div', { class: 'deux' }, nb(c, 'rouge', 'Rouge au-delà de … × le délai'), nb(c, 'ageReine', 'Reine à suivre dès … ans')),
      h('p', { class: 'discret' }, 'Vert : dans le délai. Orange : au-delà. Rouge : au-delà du délai multiplié par le coefficient.')),
    bouton('✔ Enregistrer', async () => {
      for (const k of ['faible', 'forte', 'rouge', 'ageReine']) if (!(c[k] > 0)) throw new Error('Les seuils doivent être positifs.');
      if (c.faible > c.forte) throw new Error('« Faible » doit être inférieur ou égal à « forte ».');
      for (const x of mois) { if (x.vmin && x.vmax && x.vmin > x.vmax || x.emin && x.emax && x.emin > x.emax) throw new Error('Dans « de … à … », le premier nombre doit être le plus petit.'); }
      await P.sauverCalendrier(mois, c); toast('Calendrier enregistré'); aller('#/journaux'); }, 'principal'),
    bouton('Remettre les valeurs d’origine', async () => { if (!confirm('Remettre le calendrier d’origine ?')) return; await P.sauverCalendrier(P.CALENDRIER_DEFAUT.map(x => ({ ...x })), { ...P.COLONIE_DEFAUT }); aller('#/calendrier'); })];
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
export const routesJournaux = { journaux, corriger, pesee, calendrier };
