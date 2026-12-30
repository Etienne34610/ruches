// Suivi des reines : fiche par reine, filiation (mère, filles), élevage en série, état, parcours.
import * as db from './db.js';
import * as M from './model.js';

export const ETATS = ['Cellule', 'Vierge', 'Pondeuse', 'En réserve', 'Vendue', 'Ratée'];
export const toutes = () => db.liste('reine');
export const etatDe = q => q.dateFin ? (q.etat === 'Ratée' ? 'Ratée' : q.motifFin === 'Vendue' ? 'Vendue' : 'Ancienne') : q.etat || 'Pondeuse';
export const enRuche = q => !!q.rucheId && !q.dateFin;
export const horsRuche = q => !q.rucheId && !q.dateFin;
export const libelle = q => q.numeroReine || `${q.annee || '?'}${q.couleur && q.couleur !== 'Non marquée' ? ' ' + q.couleur : ''}`;
export const age = (q, an = +M.aujourdhui().slice(0, 4)) => q.annee ? an - +q.annee : null;
export const filles = id => toutes().filter(q => q.mereId === id);
export const lotDe = planId => toutes().filter(q => q.lotId === planId);
export const parNumero = n => toutes().find(q => String(q.numeroReine).toLowerCase() === String(n).toLowerCase());

export async function creerReine(d) {
  if (!d.annee) throw new Error('Année de naissance obligatoire.');
  if (d.numeroReine && !M.numeroReineLibre(d.numeroReine)) throw new Error(`Le numéro ${d.numeroReine} existe déjà.`);
  return db.sauver({ ...d, type: 'reine', annee: +d.annee, etat: d.etat || 'En réserve', rucheId: null });
}
export async function modifierReine(id, champs) {
  const q = db.lire(id), n = { ...q, ...champs };
  if (champs.numeroReine && !M.numeroReineLibre(champs.numeroReine, id)) throw new Error(`Le numéro ${champs.numeroReine} existe déjà.`);
  if (champs.mereId === id) throw new Error('Une reine ne peut pas être sa propre mère.');
  await db.sauver(n);
}
// Série de reines d'un lot d'élevage : une ligne par cellule, avec la mère.
export async function creerSerie({ lotId = null, mereId = null, nb, annee, prefixe, date = M.aujourdhui(), etat = 'Cellule', race, generation, fecondation }) {
  const n = +nb;
  if (!(n >= 1 && n <= 200)) throw new Error('Entre 1 et 200 reines.');
  const mere = mereId && db.lire(mereId), an = +annee || +date.slice(0, 4), pref = (prefixe || `${an}`).trim();
  const deja = Math.max(0, ...toutes().filter(q => q.numeroReine?.startsWith(pref + '-')).map(q => parseInt(q.numeroReine.slice(pref.length + 1)) || 0));
  const l = Array.from({ length: n }, (_, i) => ({ type: 'reine', id: db.uid(), numeroReine: `${pref}-${deja + i + 1}`, annee: an, couleur: M.couleurAnnee(an), race: race || mere?.race || 'Inconnue',
    origine: 'Élevage interne', etat, mereId: mere?.id || null, lignee: mere?.lignee || null, lotId, fecondation: fecondation || null, generation: generation || null, dateNaissance: date, rucheId: null }));
  await db.sauver(...l);
  return l.length;
}
export async function changerEtat(ids, etat, date = M.aujourdhui()) {
  const l = ids.map(id => db.lire(id)).filter(Boolean).map(q => ({ ...q, etat, ...(etat === 'Vierge' ? { dateVierge: date } : etat === 'Pondeuse' ? { datePonte: date } : {}),
    ...(etat === 'Ratée' || etat === 'Vendue' ? { dateFin: date, motifFin: etat } : {}) }));
  if (!l.length) throw new Error('Aucune reine.');
  await db.sauver(...l);
}
export const installer = (reineId, rucheId, date = M.aujourdhui()) => M.remplacerReine(rucheId, { reineId }, 'Reine en réserve', date);
export async function retirer(id, motif, date = M.aujourdhui(), notes = null) {
  const q = db.lire(id); if (!q) throw new Error('Reine introuvable.');
  await db.sauver({ ...M.fermer(q, date, motif || 'Cause inconnue'), notesFin: notes || q.notesFin || null });
}
// Réussite des filles d'une reine : combien sont devenues pondeuses.
export function reussiteMere(id) {
  const f = filles(id), ok = f.filter(q => ['Pondeuse', 'En réserve', 'Vendue'].includes(q.etat)).length;
  return { n: f.length, pondeuses: ok, taux: f.length ? Math.round(100 * ok / f.length) : null };
}
// Ancêtres jusqu'à n générations (protection contre une boucle de saisie).
export function ancetres(q, n = 3) { const l = []; let c = q; for (let i = 0; i < n && c?.mereId; i++) { c = db.lire(c.mereId); if (!c || l.includes(c)) break; l.push(c); } return l; }
