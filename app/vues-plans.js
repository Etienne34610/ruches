// Écrans « À planifier », plans (élevage, reine introduite) et modèles modifiables.
import * as db from './db.js';
import * as M from './model.js';
import * as PL from './plans.js';
import { h, toast, bouton, lien, choix, compteur, saisie, liste } from './ui.js';
import * as R from './reines.js';
import { aller } from './views.js';

const carte = (...c) => h('section', { class: 'carte' }, ...c);
const optRuches = () => M.ruches().map(r => [r.id, `Ruche ${r.numero} · ${M.rucher(r.rucherId)}`]);
const optRuchers = () => db.liste('rucher').sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(r => [r.id, r.nom]);
const quand = (d, auj = M.aujourdhui()) => { if (!d) return 'sans date'; const n = PL.ecartJours(d, auj); return n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : n < 0 ? `en retard de ${-n} j` : `dans ${n} j (${M.dateFr(d)})`; };
const ou = t => t.rucheId ? `Ruche ${db.lire(t.rucheId)?.numero ?? '?'}` : t.rucherId ? M.rucher(t.rucherId) : '';

export function ligneTache(t, { compact = false } = {}) {
  const retard = t.date && t.date < M.aujourdhui(), plan = t.planId && db.lire(t.planId);
  const maj = () => aller(location.hash);
  return h('div', { class: 'tache' + (retard ? ' retard' : '') }, h('div', { class: 'tache-texte' }, h('strong', {}, t.texte), h('small', {}, [ou(t), quand(t.date), plan && plan.nom].filter(Boolean).join(' · '))),
    h('div', { class: 'tache-actions' }, bouton('✔ Fait', async () => { await db.sauver({ ...t, fait: true, dateFait: M.aujourdhui() }); maj(); }, 'petit principal'),
      !compact && bouton('+7 j', async () => { await db.sauver({ ...t, date: PL.ajouterJours(t.date && t.date > M.aujourdhui() ? t.date : M.aujourdhui(), 7) }); maj(); }, 'petit'),
      !compact && bouton('🗑', async () => { if (confirm('Supprimer cette tâche ?')) { await db.supprimer(t.id); maj(); } }, 'petit')));
}

function planifier() {
  const n = { date: null }, e = PL.parEcheance(), sug = PL.suggestions(), pl = PL.plans();
  const champDate = saisie(n, 'date', 'Échéance', 'date'), champ = () => champDate.querySelector('input');
  const raccourci = (lib, j) => bouton(lib, () => { n.date = PL.ajouterJours(M.aujourdhui(), j); champ().value = n.date; }, 'petit');
  const section = (titre, l, classe = '') => l.length ? carte(h('h2', { class: classe }, `${titre} (${l.length})`), l.map(t => ligneTache(t))) : null;
  return [h('h1', {}, 'À planifier'),
    sug.length > 0 && carte(h('h2', {}, `💡 Suggestions (${sug.length})`), h('p', { class: 'discret' }, 'À confirmer : rien n’est créé sans votre accord.'),
      sug.slice(0, 8).map(s => h('div', { class: 'tache' }, h('div', { class: 'tache-texte' }, h('strong', {}, s.texte), h('small', {}, s.detail)),
        h('div', { class: 'tache-actions' }, bouton(s.plan ? 'Créer le plan' : 'Créer la tâche', async () => { await PL.accepter(s); toast('Ajouté'); aller('#/planifier'); }, 'petit principal'),
          bouton('Ignorer', async () => { await PL.ignorer(s); aller('#/planifier'); }, 'petit')))), sug.length > 8 && h('p', { class: 'discret' }, `… et ${sug.length - 8} autres.`)),
    section('En retard', e.retard, 'rouge'), section('Cette semaine', e.semaine), section('Plus tard', e.tard), section('Sans date', e.sans),
    !(e.retard.length + e.semaine.length + e.tard.length + e.sans.length) && carte(h('p', {}, '✔ Rien à planifier pour l’instant.')),
    carte(h('h2', {}, 'Nouvelle tâche'), h('p', { class: 'discret' }, 'Ou dites : « à prévoir : mettre une hausse ruche 12 dans 7 jours ».'), saisie(n, 'texte', 'À faire (dictée possible)'),
      liste(n, 'rucheId', 'Ruche (facultatif)', optRuches()), liste(n, 'rucherId', 'Ou rucher (facultatif)', optRuchers()), champDate, h('div', { class: 'puces' }, raccourci('Demain', 1), raccourci('+7 j', 7), raccourci('+15 j', 15)),
      bouton('Ajouter', async () => { await PL.creerTache(n); toast('Tâche ajoutée'); aller('#/planifier'); }, 'principal')),
    carte(h('h2', {}, 'Plans'), pl.length ? pl.map(p => { const t = PL.tachesDuPlan(p.id), f = t.filter(x => x.fait).length;
      return h('a', { class: 'ligne', href: '#/plan/' + p.id }, h('b', { class: 'numero' }, `${f}/${t.length}`), h('span', {}, h('strong', {}, p.nom), h('small', {}, `J0 le ${M.dateFr(p.dateRef)}${p.rucheId ? ' · ruche ' + db.lire(p.rucheId)?.numero : ''}`))); })
      : h('p', { class: 'discret' }, 'Aucun plan en cours.'), lien('➕ Nouveau plan (élevage de reines, reine introduite)', '#/plan-nouveau', 'principal'), lien('✏️ Modèles de plan', '#/modeles'))];
}

const np = { cle: 'elevage', dateRef: M.aujourdhui(), nb: 1, intervalle: 15, rucheId: null, rucherId: null };
export function preparerPlan({ cle = 'elevage', rucheId = null } = {}) { np.cle = cle; np.rucheId = rucheId; }
function planNouveau() {
  if (!np.cle) np.cle = 'elevage';
  const m = PL.modele(np.cle), maj = () => aller('#/plan-nouveau');
  const dates = Array.from({ length: Math.min(12, Math.max(1, +np.nb || 1)) }, (_, i) => PL.ajouterJours(np.dateRef, i * (+np.intervalle || 15)));
  const cle = m.etapes.find(e => /introduire une cellule|contrôle de ponte|contrôle/i.test(e.texte)) || m.etapes.at(-1);
  return [h('h1', {}, 'Nouveau plan'), choix(np, 'cle', 'Modèle', PL.modeles().map(x => [x.cle, x.nom]), maj),
    carte(h('b', {}, 'Référence : '), m.ref, h('p', { class: 'discret' }, `${m.etapes.length} étape(s), de J${m.etapes[0].j > 0 ? '+' : ''}${m.etapes[0].j} à J${m.etapes.at(-1).j > 0 ? '+' : ''}${m.etapes.at(-1).j}. Modifiable dans « Modèles de plan ».`)),
    saisie(np, 'dateRef', np.cle === 'elevage' ? 'Date de J0 (encagement) du premier lot' : np.cle === 'testage' ? 'Date de départ (1er mars)' : 'Date d’introduction de la reine', 'date'),
    ...(np.cle === 'elevage' ? [compteur(np, 'nb', 'Nombre de lots'), compteur(np, 'intervalle', 'Jours entre deux lots', { pas: 1 })] : []),
    np.cle !== 'testage' && liste(np, 'rucheId', np.cle === 'reine' ? 'Ruche' : 'Ruche éleveuse / souche (facultatif)', optRuches()),
    np.cle !== 'reine' && liste(np, 'rucherId', np.cle === 'testage' ? 'Rucher à tester' : 'Rucher (facultatif)', optRuchers()),
    np.cle === 'elevage' && carte(h('h2', {}, 'Calendrier des lots'), dates.map((d, i) => h('div', {}, `Lot ${i + 1} : J0 le ${M.dateFr(d)} · cellules en ruchettes (J+14) le ${M.dateFr(PL.ajouterJours(d, 14))} · contrôle de ponte (J+28) le ${M.dateFr(PL.ajouterJours(d, 28))}`)),
      h('p', { class: 'discret' }, 'Dernier J0 : ' + M.dateFr(dates.at(-1)))),
    bouton('✔ Créer le plan et ses tâches', async () => {
      if (np.cle === 'reine' && !np.rucheId) throw new Error('Choisissez la ruche.');
      if (np.cle === 'testage' && !np.rucherId) throw new Error('Choisissez le rucher à tester.');
      const r = await PL.creerPlans({ cle: np.cle, dateRef: np.dateRef, nb: np.cle === 'elevage' ? +np.nb || 1 : 1, intervalle: +np.intervalle || 15, rucheId: np.cle === 'testage' ? null : np.rucheId, rucherId: np.cle === 'reine' ? null : np.rucherId });
      toast(`${r.length} plan(s) créé(s)`); aller(r.length === 1 ? '#/plan/' + r[0].id : '#/planifier'); }, 'principal')];
}

function plan(id) {
  const p = db.lire(id);
  if (!p || p.deleted) return [h('h1', {}, 'Plan introuvable'), lien('Retour', '#/planifier')];
  const t = PL.tachesDuPlan(id), res = { ...(p.resultats || {}) };
  return [h('h1', {}, p.nom), h('p', { class: 'discret' }, `Référence le ${M.dateFr(p.dateRef)}${p.rucheId ? ' · ruche ' + db.lire(p.rucheId)?.numero : ''}${p.rucherId ? ' · ' + M.rucher(p.rucherId) : ''}`),
    carte(...t.map(x => h('label', { class: 'case' }, h('input', { type: 'checkbox', checked: !!x.fait, 'aria-label': x.texte, onchange: async ev => { await db.sauver({ ...x, fait: ev.target.checked, dateFait: ev.target.checked ? M.aujourdhui() : null }); aller(location.hash); } }),
      h('span', {}, h('strong', {}, M.dateFr(x.date)), ' · ', x.texte)))),
    p.modele === 'elevage' && carte(h('h2', {}, 'Résultats du lot'), h('p', { class: 'discret' }, 'Pour mesurer le taux de réussite.'),
      compteur(res, 'cupules', 'Cupules transférées'), compteur(res, 'acceptees', 'Cellules acceptées'), compteur(res, 'ruchettes', 'Ruchettes garnies'), compteur(res, 'pondeuses', 'Reines pondeuses'),
      bouton('Enregistrer les résultats', async () => { await PL.resultatsLot(p, res); toast('Résultats enregistrés'); }, 'principal')),
    p.modele === 'elevage' && reinesDuLot(p, res),
    bouton('Supprimer le plan', async () => { if (!confirm('Supprimer ce plan et ses tâches non faites ?')) return; await PL.supprimerPlan(id); aller('#/planifier'); }), lien('Retour', '#/planifier')];
}

const cr = {};
// Reines produites par un lot : création en série, puis suivi cellule → vierge → pondeuse.
function reinesDuLot(p, res) {
  const lot = R.lotDe(p.id), maj = () => aller(location.hash), opt = R.toutes().map(q => [q.id, `${R.libelle(q)} · ${q.annee || '?'}`]);
  if (!lot.length) {
    if (cr.plan !== p.id) Object.assign(cr, { plan: p.id, mereId: (p.rucheId && M.reineDe(p.rucheId)?.id) || null, nb: M.num(res.acceptees) || M.num(res.cupules) || 10, prefixe: `${p.dateRef.slice(0, 4)}-L${p.lot || 1}` });
    return carte(h('h2', {}, 'Reines du lot'), h('p', { class: 'discret' }, 'Créez une ligne par cellule royale : chaque reine aura sa fiche, sa mère et son état.'),
      liste(cr, 'mereId', 'Reine mère (souche)', opt), compteur(cr, 'nb', 'Nombre de reines'), saisie(cr, 'prefixe', 'Préfixe des numéros'),
      bouton('Créer les reines du lot', async () => { const n = await R.creerSerie({ lotId: p.id, mereId: cr.mereId, nb: cr.nb, prefixe: cr.prefixe, annee: p.dateRef.slice(0, 4), date: p.dateRef }); toast(`${n} reine(s) créée(s)`); maj(); }, 'principal'));
  }
  const n = e => lot.filter(q => R.etatDe(q) === e).length, vivantes = lot.filter(q => !q.dateFin).map(q => q.id);
  return carte(h('h2', {}, `Reines du lot (${lot.length})`), h('p', {}, ['Cellule', 'Vierge', 'Pondeuse', 'En réserve', 'Ratée', 'Vendue'].filter(e => n(e)).map(e => `${n(e)} ${e.toLowerCase()}`).join(' · ')),
    h('div', { class: 'deux' }, bouton('Toutes → vierges', async () => { await R.changerEtat(lot.filter(q => q.etat === 'Cellule').map(q => q.id), 'Vierge'); maj(); }, 'petit'),
      bouton('Toutes → pondeuses', async () => { await R.changerEtat(lot.filter(q => !q.dateFin && q.etat !== 'Pondeuse').map(q => q.id), 'Pondeuse'); maj(); }, 'petit')),
    lot.map(q => h('div', { class: 'tache' }, h('div', { class: 'tache-texte' }, h('a', { href: '#/fiche-reine/' + q.id }, h('strong', {}, R.libelle(q))), h('small', {}, R.etatDe(q) + (q.rucheId ? ' · ruche ' + db.lire(q.rucheId)?.numero : ''))),
      !q.dateFin && bouton('✗ ratée', async () => { await R.changerEtat([q.id], 'Ratée'); maj(); }, 'petit'))), vivantes.length === 0 && h('p', { class: 'discret' }, 'Plus aucune reine vivante dans ce lot.'));
}

const ed = { cle: null, etapes: [] };
function modeles(cle) {
  if (!cle) return [h('h1', {}, 'Modèles de plan'), ...PL.modeles().map(m => carte(h('h2', {}, m.nom), h('p', { class: 'discret' }, `${m.etapes.length} étapes · ${m.ref}`), lien('Modifier', '#/modeles/' + m.cle, 'principal'))), lien('Retour', '#/planifier')];
  if (ed.cle !== cle) { ed.cle = cle; ed.etapes = PL.modele(cle).etapes; }
  return [h('h1', {}, PL.modele(cle).nom), h('p', { class: 'discret' }, 'Jours avant (−) ou après (+) la référence : ' + PL.modele(cle).ref + '. Les plans déjà créés ne changent pas.'),
    ...ed.etapes.map((e, i) => carte(h('div', { class: 'deux' }, compteur(e, 'j', 'Jour (J)', { min: -365 }), bouton('🗑 Retirer', () => { ed.etapes.splice(i, 1); aller(location.hash); }, 'petit')), saisie(e, 'texte', 'Action', 'zone'))),
    bouton('➕ Ajouter une étape', () => { ed.etapes.push({ j: 0, texte: '' }); aller(location.hash); }),
    bouton('✔ Enregistrer', async () => { await PL.sauverModele(cle, ed.etapes); ed.cle = null; toast('Modèle enregistré'); aller('#/modeles'); }, 'principal'),
    bouton('Remettre le modèle d’origine', async () => { if (!confirm('Revenir au modèle d’origine ?')) return; await PL.reinitialiserModele(cle); ed.cle = null; aller('#/modeles'); }), lien('Retour', '#/modeles')];
}
export const routesPlans = { planifier, taches: planifier, 'plan-nouveau': planNouveau, plan, modeles };
