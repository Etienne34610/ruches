// Lignées : performance des filles de chaque mère, qualité des filles (excellente à faible).
import * as db from './db.js';
import * as M from './model.js';
import * as R from './reines.js';
import * as T from './testage.js';

export const NIVEAUX = [['Excellente', 75, '#1b7f4b'], ['Bonne', 50, '#8db83a'], ['Moyenne', 25, '#f0b429'], ['Faible', 0, '#d1495b'], ['Non évaluée', null, '#b8b0a0']];
export const niveau = s => s == null ? 'Non évaluée' : NIVEAUX.find(([, min]) => min != null && s >= min)[0];
const moy = l => l.length ? Math.round(100 * l.reduce((s, x) => s + x, 0) / l.length) / 100 : null;

export const indexClassement = an => { const c = T.classement(an); return new Map([...c.classes, ...c.autres].map(x => [x.r.id, x])); };
// Les filles d'une mère, avec la ruche où elles vivent et ses résultats de testage.
export function descendance(mereId, idx) {
  return R.filles(mereId).map(q => { const enRuche = R.enRuche(q), x = enRuche ? idx.get(q.rucheId) : null, score = x?.total ?? null;
    return { q, r: enRuche ? db.lire(q.rucheId) : null, x, score, niveau: niveau(score) }; });
}
export const repartition = d => NIVEAUX.map(([lib, , couleur]) => ({ lib, couleur, n: d.filter(f => f.niveau === lib).length }));
export function resume(d) {
  const v = k => moy(d.filter(f => f.x?.v[k]).map(f => f.x.v[k].moy)), sc = d.filter(f => f.score != null).map(f => f.score);
  return { filles: d.length, enRuche: d.filter(f => f.r).length, evaluees: sc.length, score: sc.length ? Math.round(moy(sc)) : null, kg: v('miel'), douceur: v('douceur'), varroa: v('varroa'), hygiene: v('hygiene'),
    bonnes: sc.length ? Math.round(100 * d.filter(f => ['Excellente', 'Bonne'].includes(f.niveau)).length / sc.length) : null };
}
// Toutes les mères ayant au moins une fille, classées par score moyen de leurs filles.
export function meres(an) {
  const idx = indexClassement(an), ids = new Set(R.toutes().map(q => q.mereId).filter(Boolean));
  return [...ids].map(id => db.lire(id)).filter(Boolean).map(q => { const d = descendance(q.id, idx); return { q, d, s: resume(d) }; })
    .sort((a, b) => (b.s.score ?? -1) - (a.s.score ?? -1) || b.s.filles - a.s.filles);
}
