// Testage des colonies : moyennes par critère, classement pondéré, candidates mères et pères.
import * as db from './db.js';
import * as M from './model.js';

export const CRITERES = {
  douceur: { lib: 'Douceur', requis: 5, sens: 1, aide: '1 à 4, sans enfumoir ni gants, au moins 5 mesures dans des conditions variées' },
  varroa: { lib: 'Varroa phorétique', requis: 3, sens: -1, aide: 'varroas sur un échantillon d’environ 70 g d’abeilles, juillet à septembre, avant traitement' },
  miel: { lib: 'Miel', requis: 1, sens: 1, aide: 'kilos récoltés sur l’année' },
  hygiene: { lib: 'Hygiénisme', requis: 3, sens: 1, aide: 'pin test, % de cellules nettoyées après 4 h' },
  essaimage: { lib: 'Essaimage', requis: 1, sens: 1, aide: 'a essaimé ou non, relevé en fin de colza' },
  epargne: { lib: 'Sens de l’épargne', requis: 1, sens: 1, aide: '1 à 5, en inter-miellée' },
};
export const POIDS_DEFAUT = { douceur: 25, varroa: 25, miel: 20, hygiene: 15, essaimage: 10, epargne: 5 };
export const SEUILS_DEFAUT = { meres: 10, peres: 5 };
const reglage = () => db.lire('reglage-testage') || {};
export const poids = () => ({ ...POIDS_DEFAUT, ...(reglage().poids || {}) });
export const seuils = () => ({ ...SEUILS_DEFAUT, ...(reglage().seuils || {}) });
export const sauverReglage = (p, s) => db.sauver({ type: 'reglage', id: 'reglage-testage', poids: p, seuils: s });
export const annees = () => [...new Set([M.aujourdhui().slice(0, 4), ...db.liste('mesure').map(x => x.date?.slice(0, 4)), ...db.liste('recolte').map(x => x.date?.slice(0, 4))].filter(Boolean))].sort().reverse();

const moy = l => l.reduce((s, x) => s + x, 0) / l.length;
// Rang centile (0 à 100) d'une valeur parmi toutes ; plus grand = meilleur.
const centile = (v, tous) => tous.length < 2 ? 50 : 100 * (tous.filter(x => x < v).length + 0.5 * tous.filter(x => x === v).length) / tous.length;

export function classement(an) {
  const mesures = db.liste('mesure').filter(x => x.date?.startsWith(an)), recoltes = db.liste('recolte').filter(x => x.date?.startsWith(an) && x.rucheId);
  const par = new Map(), reines = new Map(db.liste('reine').filter(q => !q.dateFin).map(q => [q.rucheId, q]));
  const get = id => par.get(id) || par.set(id, {}).get(id);
  mesures.forEach(x => { const o = get(x.rucheId); (o[x.critere] ||= []).push(M.num(x.valeur)); });
  const miel = new Map(); recoltes.forEach(x => miel.set(x.rucheId, (miel.get(x.rucheId) || 0) + (M.num(x.poids) || 0)));
  miel.forEach((kg, id) => { get(id).miel = [kg]; });
  const valeurs = id => Object.fromEntries(Object.entries(par.get(id)).map(([k, l]) => [k, { moy: k === 'miel' ? l[0] : moy(l), n: l.length }]));
  const lignes = [...par.keys()].map(id => ({ r: db.lire(id), q: reines.get(id), v: valeurs(id) })).filter(x => x.r && M.estActive(x.r));
  const W = poids();
  Object.keys(CRITERES).forEach(c => { const tous = lignes.filter(x => x.v[c]).map(x => x.v[c].moy * CRITERES[c].sens); lignes.forEach(x => { if (x.v[c]) x.v[c].pct = centile(x.v[c].moy * CRITERES[c].sens, tous); }); });
  lignes.forEach(x => { const c = Object.keys(x.v).filter(k => W[k] > 0); x.criteres = c.length; x.total = c.length ? Math.round(c.reduce((s, k) => s + W[k] * x.v[k].pct, 0) / c.reduce((s, k) => s + W[k], 0)) : null; });
  const classes = lignes.filter(x => x.total != null && x.criteres >= 2).sort((a, b) => b.total - a.total);
  const S = seuils();
  classes.forEach((x, i) => { x.rang = i + 1; x.role = x.rang <= Math.max(1, Math.ceil(classes.length * S.peres / 100)) ? 'Père' : x.rang <= Math.max(1, Math.ceil(classes.length * S.meres / 100)) ? 'Mère' : ''; });
  const autres = lignes.filter(x => !classes.includes(x)).sort((a, b) => String(a.r.numero).localeCompare(String(b.r.numero), 'fr', { numeric: true }));
  return { classes, autres };
}
export const progression = x => Object.entries(CRITERES).filter(([k]) => k !== 'miel').map(([k, c]) => ({ k, n: x.v[k]?.n || 0, requis: c.requis }));
