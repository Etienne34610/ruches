// Historique d'une ruche (reines, soins, visites…), fin de colonie avec cause, pertes et causes.
import * as db from './db.js';
import * as M from './model.js';
import * as R from './reines.js';
import { h, lien, bouton, liste, saisie, table, toast } from './ui.js';
import { aller, descriptif } from './views.js';

const carte = (...c) => h('section', { class: 'carte' }, ...c);
const hf = { cat: 'tout' };
const CATS = [['tout', 'Tout'], ['reines', '👑 Reines'], ['sante', '💊 Soins'], ['visites', '🔍 Visites'], ['autres', 'Autres']];
const catDe = e => e.cat || (e.type === 'visite' || e.type === 'controle' ? 'visites' : e.type === 'traitement' ? 'sante' : 'autres');

// Événements de reine d'une ruche : arrivée et fin (avec cause) de chaque reine qui y a vécu.
export function evenementsReines(rucheId) {
  const l = [];
  db.liste('reine').forEach(q => M.parcoursDe(q).filter(p => p.rucheId === rucheId).forEach(p => {
    if (p.du) l.push({ date: p.du, cat: 'reines', nom: '👑 Reine introduite', texte: `${R.libelle(q)}${q.race ? ' · ' + q.race : ''}${q.annee ? ' · née en ' + q.annee : ''}`, q });
    if (p.au) l.push({ date: p.au, cat: 'reines', nom: p.motif && /Déplacée/.test(p.motif) ? '👑 Reine déplacée' : '☠️ Fin de reine', texte: `${R.libelle(q)}${p.motif ? ' · cause : ' + p.motif : ''}${q.notesFin && q.dateFin === p.au ? ' · ' + q.notesFin : ''}`, q });
  }));
  return l;
}
export function chronologie(rucheId) {
  const r = db.lire(rucheId), base = M.historique(rucheId).filter(e => !(e.type === 'operation' && e.nature === 'Remérage')).map(e => { const [nom, texte] = descriptif(e); return { date: e.date, cat: catDe(e), nom, texte, e }; });
  const evts = [...base, ...evenementsReines(rucheId)];
  if (r?.dateMort) evts.push({ date: r.dateMort, cat: 'autres', nom: '☠️ Colonie morte', texte: r.causeMort || 'cause inconnue' });
  return evts.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function historique(id) {
  const r = db.lire(id); if (!r) return [h('h1', {}, 'Ruche introuvable'), lien('Retour', '#/ruches')];
  const tous = chronologie(id), l = tous.filter(x => hf.cat === 'tout' || x.cat === hf.cat), reines = db.liste('reine').filter(q => M.parcoursDe(q).some(p => p.rucheId === id)).sort((a, b) => String(M.parcoursDe(a)[0]?.du || '').localeCompare(M.parcoursDe(b)[0]?.du || ''));
  return [h('h1', {}, `📜 Historique · ruche ${r.numero}`), h('p', { class: 'discret' }, `${r.statut || ''}${r.dateMort ? ` · morte le ${M.dateFr(r.dateMort)} (${r.causeMort || 'cause inconnue'})` : ''}`),
    carte(h('h2', {}, `Reines qui ont vécu ici (${reines.length})`), reines.length ? table(['Reine', 'Arrivée', 'Fin', 'Cause'], reines.map(q => { const p = M.parcoursDe(q).filter(x => x.rucheId === id).at(-1);
      return [h('a', { href: '#/fiche-reine/' + q.id }, R.libelle(q)), M.dateFr(p.du), p.au ? M.dateFr(p.au) : 'en cours', p.motif || '']; })) : h('p', { class: 'discret' }, 'Aucune reine enregistrée.')),
    h('div', { class: 'onglets' }, CATS.map(([k, t]) => h('button', { type: 'button', class: k === hf.cat ? 'puce active' : 'puce', onclick: () => { hf.cat = k; aller(location.hash); } }, t))),
    carte(h('h2', {}, `Chronologie (${l.length})`), l.length ? l.map(x => h('div', { class: 'evt' }, h('strong', {}, `${M.dateFr(x.date)} · ${x.nom}`), h('div', {}, x.texte))) : h('p', { class: 'discret' }, 'Rien à afficher.')),
    lien('Retour à la ruche', '#/ruche/' + id)];
}

const fc = { date: M.aujourdhui(), cause: null, notes: '' };
function finColonie(id) {
  const r = db.lire(id); if (!r) return [h('h1', {}, 'Ruche introuvable')];
  return [h('h1', {}, `☠️ Colonie morte · ruche ${r.numero}`), h('p', { class: 'discret' }, 'La ruche passe au statut « Morte » ; sa reine actuelle prend la même date de fin et la même cause.'),
    liste(fc, 'cause', 'Cause de la mort', M.CAUSES_COLONIE.map(x => [x, x])), saisie(fc, 'date', 'Date de la mort', 'date'), saisie(fc, 'notes', 'Remarque'),
    bouton('✔ Enregistrer', async () => { if (!fc.cause) throw new Error('Choisissez la cause (ou « Cause inconnue »).'); await M.finColonie(id, fc); Object.assign(fc, { cause: null, notes: '', date: M.aujourdhui() }); toast('Colonie enregistrée comme morte'); aller('#/historique/' + id); }, 'principal'),
    lien('Annuler', '#/ruche/' + id)];
}

// Pertes et causes : colonies mortes et fins de reines, avec le décompte par cause.
export function pertesEtCauses() {
  const col = db.liste('ruche').filter(r => r.dateMort || r.statut === 'Morte').map(r => ({ r, date: r.dateMort || null, cause: r.causeMort || 'Non précisée' }));
  const fins = db.liste('reine').filter(q => q.dateFin).map(q => ({ q, date: q.dateFin, cause: q.motifFin || 'Non précisée' }));
  const compte = l => Object.entries(l.reduce((o, x) => (o[x.cause] = (o[x.cause] || 0) + 1, o), {})).sort((a, b) => b[1] - a[1]);
  return { col, fins, causesCol: compte(col), causesReines: compte(fins) };
}
const pertesAn = { an: 'tout' };
function pertes() {
  const P = pertesEtCauses(), ans = ['tout', ...new Set([...P.col.map(x => x.date), ...P.fins.map(x => x.date)].filter(Boolean).map(d => d.slice(0, 4)))].sort().reverse();
  const dans = d => pertesAn.an === 'tout' || (d || '').startsWith(pertesAn.an), col = P.col.filter(x => dans(x.date)), fins = P.fins.filter(x => dans(x.date)).sort((a, b) => b.date.localeCompare(a.date));
  const compte = l => Object.entries(l.reduce((o, x) => (o[x.cause] = (o[x.cause] || 0) + 1, o), {})).sort((a, b) => b[1] - a[1]);
  return [h('h1', {}, '📜 Pertes et causes'), h('div', { class: 'onglets' }, ans.map(a => h('button', { type: 'button', class: a === pertesAn.an ? 'puce active' : 'puce', onclick: () => { pertesAn.an = a; aller(location.hash); } }, a === 'tout' ? 'Toutes' : a))),
    carte(h('h2', {}, `Colonies mortes (${col.length})`), col.length ? [table(['Cause', 'Nombre'], compte(col)), table(['Date', 'Ruche', 'Cause'], col.sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(x => [M.dateFr(x.date), h('a', { href: '#/historique/' + x.r.id }, 'Ruche ' + x.r.numero), x.cause]))] : h('p', { class: 'discret' }, 'Aucune.')),
    carte(h('h2', {}, `Fins de reines (${fins.length})`), fins.length ? [table(['Cause', 'Nombre'], compte(fins)), table(['Date', 'Reine', 'Ruche', 'Cause'], fins.map(x => [M.dateFr(x.date), h('a', { href: '#/fiche-reine/' + x.q.id }, R.libelle(x.q)), x.q.rucheId ? 'Ruche ' + (db.lire(x.q.rucheId)?.numero ?? '?') : '—', x.cause]))] : h('p', { class: 'discret' }, 'Aucune.')),
    h('p', { class: 'discret' }, 'Pour déclarer une mort : fiche de la ruche → « Colonie morte », ou fiche de la reine → « Mort ou retrait de la reine ».')];
}
export const routesHistorique = { historique, 'fin-colonie': finColonie, pertes };
