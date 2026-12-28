// Pilotage : calendrier des visites par mois (réglable), force par cadres, statut de chaque ruche (vert / orange / rouge).
import * as db from './db.js';
import * as M from './model.js';

export const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
export const QUALITES_REINE = ['Bonne', 'Moyenne', 'À remplacer'];
export const SANITAIRE = ['RAS', 'À surveiller', 'Problème'];

// vmin/vmax : jours entre deux visites intérieures ; emin/emax : jours entre deux contrôles extérieurs. Vide = pas de cadence ce mois-là.
const m = (vmin, vmax, emin, emax, objectif, consigne) => ({ vmin, vmax, emin, emax, objectif, consigne });
export const CALENDRIER_DEFAUT = [
  m(null, null, 15, 30, 'Surveiller réserves, poids, activité', 'Aucune visite intérieure, sauf urgence'),
  m(null, null, 15, 15, 'Vérifier réserves et reprise d’activité', 'Aucune à 1 visite selon la météo'),
  m(10, 15, 7, 7, 'Première visite de printemps, ponte, couvain, réserves', ''),
  m(7, 7, null, null, 'Prévention de l’essaimage, développement', 'Contrôle extérieur selon besoin'),
  m(7, 7, null, null, 'Surveillance essaimage, pose des hausses, production', 'Contrôle extérieur selon besoin'),
  m(7, 14, 7, 7, 'Miellées, suivi des hausses et des colonies', ''),
  m(10, 15, 7, 7, 'Récolte, réserves, état sanitaire et varroa', ''),
  m(15, 21, 7, 7, 'Suivi du traitement varroa, réserves, risque de pillage', ''),
  m(15, 21, 7, 15, 'Préparation de l’hivernage, réserves et population', ''),
  m(null, null, 15, 15, 'Derniers contrôles avant hivernage', '1 visite si nécessaire'),
  m(null, null, 15, 30, 'Surveillance extérieure et réserves', 'Aucune visite, sauf nécessité'),
  m(null, null, 15, 30, 'Contrôle des réserves, surveillance hivernale', 'Aucune visite, sauf nécessité'),
];
const reglage = () => db.lire('reglage-calendrier') || {};
export const calendrier = () => CALENDRIER_DEFAUT.map((d, i) => ({ ...d, ...(reglage().mois?.[i] || {}) }));
export const { reglageColonie, forceDepuisCadres, COLONIE_DEFAUT } = M;
export const sauverCalendrier = (mois, colonie) => db.sauver({ type: 'reglage', id: 'reglage-calendrier', mois, colonie });
export const moisDe = (date = M.aujourdhui()) => +date.slice(5, 7) - 1;

const jours = (auj, d) => d ? Math.floor((Date.parse(auj) - Date.parse(d)) / 864e5) : Infinity;
const plusRecent = (...l) => l.filter(Boolean).sort().pop() || null;
const garder = (mp, e, cle) => { const a = mp.get(e[cle]); if (e.date && (!a || e.date >= a.date)) mp.set(e[cle], e); };

// Dernières activités par ruche, calculées une seule fois par affichage.
export function index() {
  const controle = new Map(), soin = new Map(), nour = new Map();
  db.liste('controle').forEach(e => garder(controle, e, 'rucheId'));
  db.liste('traitement').forEach(e => garder(e.categorie === 'Nourrissement' ? nour : soin, e, 'rucheId'));
  return { pesees: M.groupePesees(), controle, soin, nour, alertes: new Set(M.alertesPoids().map(a => a.ruche.id)) };
}

// Couleur d'une ruche selon la cadence du mois : vert dans les délais, orange au-delà, rouge au-delà de 1,5 fois (réglable).
export function statut(r, idx, auj = M.aujourdhui()) {
  const mois = calendrier()[moisDe(auj)], rouge = reglageColonie().rouge;
  const p = idx.pesees.get(r.id)?.at(-1);
  const contact = plusRecent(r.derniereVisite, idx.controle.get(r.id)?.date, p?.date);
  const dInt = jours(auj, r.derniereVisite), dContact = jours(auj, contact);
  const ratios = [];
  if (mois.vmax) ratios.push(dInt / mois.vmax);
  if (mois.emax) ratios.push(dContact / mois.emax);
  if (!M.estActive(r)) return { couleur: 'g', dInt, dContact, ratio: 0, texte: 'inactive' };
  if (!ratios.length) return { couleur: 'g', dInt, dContact, ratio: 0, texte: 'pas de cadence ce mois' };
  const ratio = Math.min(...ratios);
  return { couleur: ratio <= 1 ? 'v' : ratio <= rouge ? 'o' : 'r', dInt, dContact, ratio, texte: '' };
}

// Une ligne par colonie : tout ce qu'il faut pour savoir où on en est.
export function situation(auj = M.aujourdhui()) {
  const idx = index(), c = reglageColonie(), an = +auj.slice(0, 4), reines = new Map();
  db.liste('reine').forEach(q => { if (!q.dateFin) reines.set(q.rucheId, q); });
  return M.ruches().filter(M.estActive).map(r => {
    const st = statut(r, idx, auj), q = reines.get(r.id), age = q?.annee ? an - +q.annee : null;
    const l = idx.pesees.get(r.id), p = l?.at(-1), e = l ? M.ecartDans(l, M.reglagePoids().jours) : null;
    const soin = idx.soin.get(r.id), nour = idx.nour.get(r.id);
    const force = r.cadresAbeilles != null ? forceDepuisCadres(r.cadresAbeilles) : r.force || null;
    const reineASuivre = age != null && age >= c.ageReine || r.qualiteReine === 'À remplacer' || ['Orpheline', 'Reine à changer'].includes(r.statut);
    return { r, st, q, age, p, e, soin, nour, force, reineASuivre,
      alertePoids: idx.alertes.has(r.id), soinEnCours: !!(soin?.dateFin && soin.dateFin >= auj),
      sanitaireAlerte: ['À surveiller', 'Problème'].includes(r.sanitaire), faible: force === 'Faible' };
  });
}
export const FILTRES = {
  tout: ['Colonies', () => true], avisiter: ['À visiter', x => x.st.couleur === 'o' || x.st.couleur === 'r'], poids: ['Alerte poids', x => x.alertePoids],
  soin: ['Soin en cours', x => x.soinEnCours], reines: ['Reines à suivre', x => x.reineASuivre], faibles: ['Colonies faibles', x => x.faible], sanitaire: ['Sanitaire', x => x.sanitaireAlerte],
};
