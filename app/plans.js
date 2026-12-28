// Préparer le travail : tâches datées, modèles de plan (élevage de reines, reine introduite) et suggestions à confirmer.
import * as db from './db.js';
import * as M from './model.js';
import * as P from './pilotage.js';

export const ajouterJours = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export const ecartJours = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

// Étapes : j = nombre de jours avant (négatif) ou après (positif) le jour de référence.
export const MODELES_DEFAUT = {
  elevage: { nom: 'Élevage de reines', ref: 'J0 : encagement de la reine dans le Cupularve', etapes: [
    { j: -28, texte: 'Mettre un cadre à mâles dans les colonies souches (délai à ajuster)' },
    { j: -5, texte: 'Installer le Cupularve dans la colonie sélectionnée pour qu’elle le nettoie' },
    { j: 0, texte: 'Encager la reine dans le Cupularve (ponte synchronisée)' },
    { j: 1, texte: 'Contrôler la ponte ; libérer la reine dès que la ponte est suffisante' },
    { j: 3, texte: 'Éclosion : préparer la colonie éleveuse (starter)' },
    { j: 4, texte: 'Transférer les cupules (larves de moins de 24 h) sur le cadre d’élevage et le placer dans le starter' },
    { j: 5, texte: 'Contrôle d’acceptation : cellules acceptées, gelée royale ; passage en finisseur éventuel' },
    { j: 9, texte: 'Cellules royales operculées : ne pas manipuler, éviter chocs et refroidissements' },
    { j: 13, texte: 'Préparer les ruchettes de fécondation (jeunes abeilles, nourriture, absence de reine)' },
    { j: 14, texte: 'Introduire une cellule royale mûre par ruchette' },
    { j: 16, texte: 'Naissance théorique des reines vierges : ne pas déranger' },
    { j: 28, texte: 'Contrôle de ponte : première recherche d’œufs frais' },
    { j: 31, texte: 'Confirmer la régularité de la ponte et la présence de jeunes larves' },
    { j: 37, texte: 'Sans ponte : chercher un problème de fécondation ou de reine' }] },
  testage: { nom: 'Testage de la saison', ref: '1er mars (début de saison) ; à appliquer à un rucher', etapes: [
    { j: 35, texte: 'Douceur 1/5 : noter la douceur à l’ouverture, sans enfumoir ni gants, avec la météo' },
    { j: 62, texte: 'Essaimage : en fin de colza, la reine est-elle là ? Noter « a essaimé » oui ou non' },
    { j: 65, texte: 'Douceur 2/5 (conditions différentes de la 1re)' },
    { j: 75, texte: 'Pin test 1/3 : 50 cellules piquées, lecture à 4 h' },
    { j: 95, texte: 'Douceur 3/5' },
    { j: 105, texte: 'Pin test 2/3' },
    { j: 125, texte: 'Douceur 4/5' },
    { j: 135, texte: 'Varroa phorétique 1/3 (≈ 70 g d’abeilles, lavage alcool) · pin test 3/3 · sens de l’épargne en inter-miellée' },
    { j: 155, texte: 'Douceur 5/5' },
    { j: 165, texte: 'Varroa phorétique 2/3' },
    { j: 190, texte: 'Varroa phorétique 3/3, avant le traitement' },
    { j: 196, texte: 'Traitement varroa (mi-septembre) puis consulter le classement dans Testage et sélection' }] },
  reine: { nom: 'Reine introduite (essaim ou remérage)', ref: 'Jour de l’introduction de la reine', etapes: [
    { j: 15, texte: 'Visite de contrôle : reprise de la ponte ?' }] },
};
const cles = () => Object.keys(MODELES_DEFAUT);
export function modele(cle) {
  const d = MODELES_DEFAUT[cle], perso = db.lire('modele-plan-' + cle);
  return { cle, nom: d.nom, ref: d.ref, etapes: (perso?.etapes?.length ? perso.etapes : d.etapes).map(e => ({ ...e })).sort((a, b) => a.j - b.j) };
}
export const modeles = () => cles().map(modele);
export const sauverModele = (cle, etapes) => db.sauver({ type: 'reglage', id: 'modele-plan-' + cle, etapes: etapes.filter(e => e.texte && Number.isFinite(+e.j)).map(e => ({ j: +e.j, texte: e.texte })) });
export const reinitialiserModele = cle => db.sauver({ type: 'reglage', id: 'modele-plan-' + cle, etapes: [] });

// Crée un ou plusieurs plans (une série de lots) et leurs tâches, en une seule écriture.
export async function creerPlans({ cle, dateRef, nb = 1, intervalle = 15, rucheId = null, rucherId = null }) {
  if (!dateRef) throw new Error('Choisissez la date de référence.');
  const m = modele(cle), lots = [];
  if (nb < 1 || nb > 12) throw new Error('Entre 1 et 12 lots.');
  const rid = rucherId || db.lire(rucheId)?.rucherId || null;
  for (let i = 0; i < nb; i++) {
    const ref = ajouterJours(dateRef, i * intervalle), plan = { type: 'plan', id: db.uid(), modele: cle, nom: nb > 1 ? `${m.nom} · lot ${i + 1}` : m.nom, dateRef: ref, rucheId, rucherId: rid, lot: i + 1 };
    lots.push(plan, ...m.etapes.map((e, k) => ({ type: 'tache', id: db.uid(), planId: plan.id, etape: k, texte: (nb > 1 ? `Lot ${i + 1} · ` : '') + e.texte, date: ajouterJours(ref, e.j), rucheId, rucherId: rid, fait: false })));
  }
  await db.sauver(...lots);
  return lots.filter(x => x.type === 'plan');
}
export const plans = () => db.liste('plan').sort((a, b) => a.dateRef.localeCompare(b.dateRef));
export const tachesDuPlan = id => db.liste('tache').filter(t => t.planId === id).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
export async function supprimerPlan(id) {
  await db.sauver({ ...db.lire(id), deleted: 1 }, ...tachesDuPlan(id).filter(t => !t.fait).map(t => ({ ...t, deleted: 1 })));
}
export const resultatsLot = (plan, r) => db.sauver({ ...plan, resultats: { ...r } });

export const ouvertes = () => db.liste('tache').filter(t => !t.fait);
export function parEcheance(auj = M.aujourdhui()) {
  const l = ouvertes().sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')), semaine = ajouterJours(auj, 7);
  return { retard: l.filter(t => t.date && t.date < auj), semaine: l.filter(t => t.date && t.date >= auj && t.date <= semaine), tard: l.filter(t => t.date && t.date > semaine), sans: l.filter(t => !t.date) };
}
// Tâches à montrer au rucher pour une ruche : en retard, ou dues d'ici 7 jours, ou sans date.
export const tachesPourRuche = (rucheId, auj = M.aujourdhui()) => ouvertes().filter(t => t.rucheId === rucheId && (!t.date || t.date <= ajouterJours(auj, 7))).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
export const tachesPourRucher = (rucherId, auj = M.aujourdhui()) => ouvertes().filter(t => t.rucherId === rucherId && !t.rucheId && (!t.date || t.date <= ajouterJours(auj, 7)));
export const creerTache = ({ texte, date = null, rucheId = null, rucherId = null, cle = null }) => {
  if (!texte?.trim()) throw new Error('Décrivez la tâche.');
  return db.sauver({ type: 'tache', texte: texte.trim(), date, rucheId, rucherId: rucherId || db.lire(rucheId)?.rucherId || null, cle, fait: false });
};

// Suggestions : jamais appliquées seules, l'apiculteur confirme (« Créer la tâche ») ou ignore.
export function suggestions(auj = M.aujourdhui()) {
  const l = [], mois = P.moisDe(auj) + 1, deja = new Set(db.liste('tache').filter(t => t.cle && (!t.fait || t.date >= ajouterJours(auj, -30))).map(t => t.cle));
  const ignorees = new Set(db.liste('ignoree').map(x => x.cle));
  const ajouter = (cle, texte, detail, x = {}) => { if (!deja.has(cle) && !ignorees.has(cle)) l.push({ cle, texte, detail, ...x }); };
  for (const x of P.situation(auj)) {
    const r = x.r, n = r.numero;
    if (mois >= 4 && mois <= 7 && (x.force === 'Forte') && r.reserves === 'Bonnes' && !(M.num(r.hausses) > 0))
      ajouter(`hausse-${r.id}-${auj.slice(0, 7)}`, 'Mettre une hausse', `Ruche ${n} : colonie forte, réserves bonnes, aucune hausse.`, { rucheId: r.id, date: ajouterJours(auj, 7) });
    if (r.qualiteReine === 'À remplacer') ajouter(`reine-${r.id}`, 'Remplacer la reine', `Ruche ${n} : qualité de la reine notée « à remplacer ».`, { rucheId: r.id, date: ajouterJours(auj, 15) });
    if (r.sanitaire === 'Problème') ajouter(`sanitaire-${r.id}-${auj.slice(0, 7)}`, 'Contrôler l’état sanitaire', `Ruche ${n} : problème sanitaire noté.`, { rucheId: r.id, date: ajouterJours(auj, 3) });
    if (x.alertePoids) ajouter(`poids-${r.id}-${auj.slice(0, 7)}`, 'Vérifier les réserves (baisse de poids)', `Ruche ${n} : ${x.e.kg} kg en ${x.e.jours} jours.`, { rucheId: r.id, date: ajouterJours(auj, 2) });
    if (x.soin?.dateFin && x.soin.dateFin <= ajouterJours(auj, 7)) ajouter(`retrait-${x.soin.id}-${r.id}`, `Retirer ${x.soin.produit || 'le traitement'}`, `Ruche ${n} : fin prévue le ${M.dateFr(x.soin.dateFin)}.`, { rucheId: r.id, date: x.soin.dateFin });
  }
  const suivies = new Set(db.liste('plan').filter(p => p.modele === 'reine').map(p => p.rucheId));
  db.liste('reine').filter(q => q.dateIntro && q.dateIntro >= ajouterJours(auj, -20) && !suivies.has(q.rucheId)).forEach(q =>
    ajouter(`plan-reine-${q.id}`, 'Planifier le contrôle de ponte à 15 jours', `Ruche ${db.lire(q.rucheId)?.numero ?? '?'} : reine introduite le ${M.dateFr(q.dateIntro)}.`, { rucheId: q.rucheId, plan: { cle: 'reine', dateRef: q.dateIntro } }));
  return l.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
}
export async function accepter(s) {
  if (s.plan) { await creerPlans({ ...s.plan, rucheId: s.rucheId }); return; }
  await creerTache({ texte: s.texte, date: s.date, rucheId: s.rucheId, cle: s.cle });
}
export const ignorer = s => db.sauver({ type: 'ignoree', cle: s.cle });
