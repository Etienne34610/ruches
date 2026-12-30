// Écrans « Reines » : liste, fiche (filiation, parcours, testage), création et modification.
import * as db from './db.js';
import * as M from './model.js';
import * as R from './reines.js';
import * as T from './testage.js';
import { h, toast, bouton, lien, choix, compteur, saisie, liste } from './ui.js';
import * as L from './lignees.js';
import { camembert } from './graph.js';
import { aller } from './views.js';

const carte = (...c) => h('section', { class: 'carte' }, ...c);
const optRuches = () => M.ruches().map(r => [r.id, `Ruche ${r.numero} · ${M.rucher(r.rucherId)}`]);
const optReines = (sauf) => R.toutes().filter(q => q.id !== sauf).sort((a, b) => R.libelle(a).localeCompare(R.libelle(b), 'fr', { numeric: true })).map(q => [q.id, `${R.libelle(q)} · ${q.annee || '?'}`]);
const nomRuche = id => id ? `Ruche ${db.lire(id)?.numero ?? '?'}` : '—';
const lienReine = q => h('a', { href: '#/fiche-reine/' + q.id }, R.libelle(q));

const rf = { vue: 'ruche', texte: '' };
function reines() {
  const zone = h('div', {}), VUES = [['ruche', 'En ruche'], ['hors', 'En élevage / réserve'], ['anciennes', 'Anciennes'], ['toutes', 'Toutes']];
  const filtre = q => ({ ruche: R.enRuche, hors: R.horsRuche, anciennes: x => !!x.dateFin, toutes: () => true })[rf.vue](q);
  const dessiner = () => {
    const t = rf.texte.toLowerCase(), l = R.toutes().filter(filtre).filter(q => !t || [q.numeroReine, q.lignee, q.lignePere, q.annee, q.couleur, nomRuche(q.rucheId)].join(' ').toLowerCase().includes(t))
      .sort((a, b) => (b.annee || 0) - (a.annee || 0) || R.libelle(a).localeCompare(R.libelle(b), 'fr', { numeric: true }));
    zone.replaceChildren(h('p', { class: 'discret' }, `${l.length} reine(s)`), ...l.slice(0, 150).map(q => { const mere = q.mereId && db.lire(q.mereId);
      return h('a', { class: 'ligne', href: '#/fiche-reine/' + q.id }, h('b', { class: 'numero' }, q.annee ? String(q.annee).slice(2) : '?'),
        h('span', {}, h('strong', {}, R.libelle(q), ' · ', R.etatDe(q)), h('small', {}, [q.rucheId ? nomRuche(q.rucheId) : 'hors ruche', q.race, mere && 'mère ' + R.libelle(mere), q.generation].filter(Boolean).join(' · ')))); }),
      l.length > 150 ? h('p', { class: 'discret' }, 'Affinez la recherche pour voir la suite.') : '', l.length ? '' : h('p', {}, 'Aucune reine dans cette sélection.'));
  };
  const i = h('input', { type: 'search', placeholder: 'N°, lignée, année, ruche…', 'aria-label': 'Recherche', value: rf.texte, oninput: () => { rf.texte = i.value.trim(); dessiner(); } });
  const puces = h('div', { class: 'onglets' }), p = () => puces.replaceChildren(...VUES.map(([k, l]) => h('button', { type: 'button', class: k === rf.vue ? 'puce active' : 'puce', onclick: () => { rf.vue = k; p(); dessiner(); } }, l)));
  p(); dessiner();
  return [h('h1', {}, 'Reines'), puces, i, zone, lien('➕ Nouvelle reine (achetée, en réserve, vierge)', '#/reine-nouvelle', 'principal'), lien('👑 Changer la reine d’une ruche (remérage)', '#/reine')];
}

function ficheReine(id) {
  const q = db.lire(id);
  if (!q || q.deleted || q.type !== 'reine') return [h('h1', {}, 'Reine introuvable'), lien('Retour', '#/reines')];
  const mere = q.mereId && db.lire(q.mereId), f = R.filles(id), st = R.reussiteMere(id), maj = () => aller(location.hash), parcours = M.parcoursDe(q), e = { etat: q.etat || 'Pondeuse' };
  const an = M.aujourdhui().slice(0, 4), rang = q.rucheId ? T.classement(an).classes.find(x => x.r.id === q.rucheId) : null;
  const sel = { ruche: null, motif: null, date: M.aujourdhui(), notes: '' };
  const infos = [['Année', q.annee], ['Marquage', q.couleur], ['Race', q.race], ['Origine', q.origine], ['Fécondation', q.fecondation], ['Statut', q.generation], ['Lignée maternelle', q.lignee], ['Lignée paternelle', q.lignePere]].filter(x => x[1]);
  return [h('h1', {}, '👑 ' + R.libelle(q)), h('p', { class: 'discret' }, `${R.etatDe(q)}${R.age(q) != null ? ' · ' + R.age(q) + ' an(s)' : ''}${q.rucheId ? ' · ' + nomRuche(q.rucheId) : ''}`),
    carte(h('div', { class: 'infos' }, infos.map(([l, v]) => h('div', {}, h('small', {}, l), h('b', {}, String(v))))), lien('✏️ Modifier', '#/modifier-reine/' + id, 'petit'), q.rucheId && lien('Voir la ruche', '#/ruche/' + q.rucheId, 'petit')),
    carte(h('h2', {}, 'État'), !q.dateFin ? [choix(e, 'etat', 'État de la reine', R.ETATS.filter(x => x !== 'Vendue' && x !== 'Ratée'), () => e.etat ? R.changerEtat([id], e.etat).then(maj) : maj()),
      h('div', { class: 'deux' }, bouton('Marquer ratée', async () => { if (confirm('Marquer cette reine comme ratée ?')) { await R.changerEtat([id], 'Ratée'); maj(); } }, 'petit'),
        bouton('Marquer vendue', async () => { await R.changerEtat([id], 'Vendue'); maj(); }, 'petit'))] : h('p', {}, `☠️ Fin le ${M.dateFr(q.dateFin)}${q.motifFin ? ' · cause : ' + q.motifFin : ''}${q.notesFin ? ' · ' + q.notesFin : ''}.`)),
    !q.dateFin && carte(h('h2', {}, q.rucheId ? 'Changer de ruche ou retirer' : 'Placer dans une ruche'), liste(sel, 'ruche', 'Ruche d’arrivée', optRuches()),
      bouton('Installer dans cette ruche', async () => { if (!sel.ruche) throw new Error('Choisissez la ruche.'); await R.installer(id, sel.ruche); toast('Reine installée'); maj(); }, 'principal'),
      ),
    !q.dateFin && carte(h('h2', {}, 'Mort ou retrait de la reine'), liste(sel, 'motif', 'Cause', M.MOTIFS_FIN_REINE.map(x => [x, x])), saisie(sel, 'date', 'Date de mort / retrait', 'date'), saisie(sel, 'notes', 'Remarque'),
      bouton('Enregistrer la fin de la reine', async () => { if (!sel.motif) throw new Error('Choisissez la cause.'); await R.retirer(id, sel.motif, sel.date, sel.notes); maj(); })),
    carte(h('h2', {}, 'Filiation'), h('p', {}, h('b', {}, 'Mère : '), mere ? lienReine(mere) : (q.lignee || '—')), R.ancetres(q).length > 1 && h('p', { class: 'discret' }, 'Ascendance : ' + R.ancetres(q).map(R.libelle).join(' ← ')),
      h('p', {}, h('b', {}, `Filles (${f.length}) : `), f.length ? f.slice(0, 30).map((x, i) => [i ? ', ' : '', lienReine(x)]) : '—'),
      st.n > 0 && h('p', {}, `${st.pondeuses} fille(s) sur ${st.n} devenue(s) pondeuse(s), soit ${st.taux} %.`),
      f.length > 0 && [h('b', {}, 'Qualité des filles ' + an), camembert(L.repartition(L.descendance(id, L.indexClassement(an))), { taille: 140 }), lien('📊 Performances de la descendance', '#/lignees/' + id, 'petit')]),
    carte(h('h2', {}, 'Parcours'), q.dateNaissance && h('div', {}, '🐣 Née le ' + M.dateFr(q.dateNaissance)), parcours.length ? parcours.map(p => h('div', {}, `${nomRuche(p.rucheId)} · du ${M.dateFr(p.du)}${p.au ? ' au ' + M.dateFr(p.au) : ' (en cours)'}${p.motif ? ' · ' + p.motif : ''}`)) : h('p', { class: 'discret' }, 'Pas encore placée dans une ruche.'), q.dateFin && h('div', {}, `☠️ Fin le ${M.dateFr(q.dateFin)} · ${q.motifFin || 'cause non précisée'}`)),
    rang && carte(h('h2', {}, 'Testage ' + an), h('p', {}, `Rang ${rang.rang} sur le classement, score ${rang.total} / 100${rang.role ? ' · ' + rang.role : ''}.`), lien('Voir le classement', '#/testage', 'petit'))];
}

const champs = b => [saisie(b, 'numeroReine', 'N° de la reine (dossard)'), choix(b, 'annee', 'Année de naissance', [0, 1, 2, 3].map(k => +M.aujourdhui().slice(0, 4) - k)), choix(b, 'couleur', 'Marquage', M.COULEURS), choix(b, 'race', 'Race', M.RACES),
  choix(b, 'origine', 'Origine', M.ORIGINES_REINE), liste(b, 'mereId', 'Mère (une reine déjà enregistrée)', optReines(b.id)), saisie(b, 'lignee', 'Lignée maternelle'), saisie(b, 'lignePere', 'Lignée paternelle'),
  choix(b, 'fecondation', 'Fécondation', ['Insémination', 'Station dirigée', 'Libre']), choix(b, 'generation', 'Statut', ['F0 potentielle', 'F0 testée', 'F1', 'Autre']), saisie(b, 'notes', 'Remarque')];
const nv = { annee: +M.aujourdhui().slice(0, 4), couleur: M.couleurAnnee(+M.aujourdhui().slice(0, 4)), etat: 'En réserve', race: 'Inconnue' };
function reineNouvelle() {
  return [h('h1', {}, 'Nouvelle reine'), h('p', { class: 'discret' }, 'Reine achetée, en réserve ou vierge, pas encore dans une ruche.'), choix(nv, 'etat', 'État', ['Cellule', 'Vierge', 'En réserve']), ...champs(nv),
    bouton('✔ Enregistrer', async () => { const q = await R.creerReine(nv); Object.assign(nv, { numeroReine: null, mereId: null, lignee: null, lignePere: null, notes: null }); toast('Reine enregistrée'); aller('#/fiche-reine/' + q.id); }, 'principal'), lien('Annuler', '#/reines')];
}
let ed = null;
function modifierReine(id) {
  if (!ed || ed.id !== id) ed = { ...db.lire(id) };
  return [h('h1', {}, 'Modifier la reine'), ...champs(ed), ...(ed.dateFin ? [h('h2', {}, 'Fin de la reine'), saisie(ed, 'dateFin', 'Date de mort / retrait', 'date'), liste(ed, 'motifFin', 'Cause', M.MOTIFS_FIN_REINE.map(x => [x, x])), saisie(ed, 'notesFin', 'Remarque')] : []), bouton('✔ Enregistrer', async () => { const { id: _i, type, updatedAt, dirty, deleted, ...c } = ed; await R.modifierReine(id, { ...c, annee: +c.annee || null }); ed = null; toast('Reine modifiée'); aller('#/fiche-reine/' + id); }, 'principal'),
    lien('Annuler', '#/fiche-reine/' + id)];
}
export const routesReines = { reines, 'fiche-reine': ficheReine, 'reine-nouvelle': reineNouvelle, 'modifier-reine': modifierReine };
