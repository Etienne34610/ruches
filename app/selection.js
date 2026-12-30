// Sélection de la saison : quelles mères greffer, quelles souches à mâles, d'après le testage et les filles déjà observées.
import * as db from './db.js';
import * as M from './model.js';
import * as R from './reines.js';
import * as T from './testage.js';
import * as L from './lignees.js';

const MIN_FILLES = 2;
// Indice combiné : moitié score propre de la ruche, moitié score moyen de ses filles (si au moins 2 sont évaluées).
export function candidats(an) {
  const idx = L.indexClassement(an), { classes } = T.classement(an), age = M.reglageColonie().ageReine;
  const lignes = classes.map(x => {
    const q = M.reineDe(x.r.id), d = q ? L.descendance(q.id, idx) : [], s = L.resume(d), filles = s.evaluees >= MIN_FILLES ? s.score : null;
    const indice = filles == null ? x.total : Math.round(0.5 * x.total + 0.5 * filles);
    const alertes = [];
    if (!q) alertes.push('Aucune reine enregistrée');
    if (q && R.age(q) != null && R.age(q) >= age) alertes.push(`Reine de ${R.age(q)} ans`);
    if (x.criteres < 4) alertes.push('Peu de mesures');
    return { r: x.r, q, x, s, filles, indice, alertes, role: '' };
  }).sort((a, b) => b.indice - a.indice);
  const S = T.seuils(), n = lignes.length, nm = Math.max(1, Math.ceil(n * S.meres / 100)), np = Math.max(1, Math.ceil(n * S.peres / 100));
  lignes.forEach((c, i) => { c.rang = i + 1; c.mere = c.rang <= nm; c.pere = c.rang <= np; c.role = c.mere ? 'Mère à greffer' : ''; });
  // Avertissement de consanguinité : même lignée parmi les retenues.
  const retenues = lignes.filter(c => c.mere);
  retenues.forEach(c => { const l = c.q?.lignee; if (l && retenues.filter(o => o.q?.lignee === l).length > 1) c.alertes.push(`Lignée « ${l} » en double`); });
  return lignes;
}
export const meresTop = (an, n = 5) => L.meres(an).filter(m => m.s.evaluees >= MIN_FILLES).slice(0, n);
