// Indicateurs de pilotage : cadence, tâches, production, pertes, efficacité des traitements varroa, réussite de l'élevage.
import * as db from './db.js';
import * as M from './model.js';
import * as P from './pilotage.js';
import * as PL from './plans.js';
import * as R from './reines.js';

const arrondi = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const moy = l => l.length ? l.reduce((s, x) => s + x, 0) / l.length : null;

export function cadence() {
  const m = new Map();
  P.situation().forEach(x => { const k = x.r.rucherId || ''; const o = m.get(k) || { id: k, total: 0, v: 0, o: 0, r: 0, g: 0 }; o.total++; o[x.st.couleur]++; m.set(k, o); });
  const l = [...m.values()].map(o => ({ ...o, taux: o.total - o.g > 0 ? Math.round(100 * o.v / (o.total - o.g)) : null })).sort((a, b) => M.rucher(a.id).localeCompare(M.rucher(b.id), 'fr'));
  const suivies = l.reduce((s, o) => s + o.total - o.g, 0), vertes = l.reduce((s, o) => s + o.v, 0);
  return { parRucher: l, taux: suivies ? Math.round(100 * vertes / suivies) : null };
}
export function taches(auj = M.aujourdhui()) {
  const e = PL.parEcheance(auj), mois = auj.slice(0, 7), faites = db.liste('tache').filter(t => t.fait && (t.dateFait || '').startsWith(mois)).length;
  return { retard: e.retard.length, semaine: e.semaine.length, faitesCeMois: faites };
}
// Production : kilos récoltés, par rucher et par ruche, sur la période choisie (dans = filtre de date).
export function production(dans) {
  const rec = db.liste('recolte').filter(dans), actives = M.ruches().filter(M.estActive), parRuche = new Map(), parRucher = new Map();
  rec.forEach(r => { const kg = M.num(r.poids) || 0; if (r.rucheId) parRuche.set(r.rucheId, (parRuche.get(r.rucheId) || 0) + kg); parRucher.set(r.rucherId || '', (parRucher.get(r.rucherId || '') || 0) + kg); });
  const total = M.somme(rec, r => r.poids);
  const rangs = [...parRuche].map(([id, kg]) => [db.lire(id)?.numero ?? '?', M.rucher(db.lire(id)?.rucherId), arrondi(kg)]).sort((a, b) => b[2] - a[2]);
  const lignes = [...parRucher].map(([id, kg]) => { const n = actives.filter(r => (r.rucherId || '') === id).length; return [M.rucher(id), arrondi(kg), n, n ? arrondi(kg / n) : null]; }).sort((a, b) => b[1] - a[1]);
  return { total, parRucher: lignes, kgParRuche: actives.length ? arrondi(total / actives.length) : null, meilleures: rangs.slice(0, 5), moinsBonnes: rangs.length > 10 ? rangs.slice(-5).reverse() : [] };
}
// Pertes : passages au statut « Morte » sur la période, rapportés aux colonies actives.
export function pertes(dans) {
  const l = db.liste('operation').filter(o => o.nature === 'Statut' && /→ Morte$/.test(o.detail || '') && dans(o));
  const actives = M.ruches().filter(M.estActive).length;
  return { n: l.length, taux: actives + l.length ? arrondi(100 * l.length / (actives + l.length)) : null, ruches: l.map(o => db.lire(o.rucheId)?.numero).filter(Boolean),
    causes: Object.entries(l.reduce((c, o) => { const k = o.cause || 'Non précisée'; c[k] = (c[k] || 0) + 1; return c; }, {})).sort((a, b) => b[1] - a[1]) };
}
// Efficacité d'un traitement : dernier comptage avant le début, premier comptage après la fin (dans les 90 jours).
export function varroa(dans) {
  const tous = db.liste('traitement').filter(t => t.categorie !== 'Nourrissement'), comptages = tous.filter(t => t.produit === 'Comptage varroa' && M.num(t.quantite) != null);
  const par = new Map();
  tous.filter(t => t.produit !== 'Comptage varroa' && dans(t)).forEach(t => {
    const mine = comptages.filter(c => c.rucheId === t.rucheId);
    const avant = mine.filter(c => c.date <= t.date).sort((a, b) => b.date.localeCompare(a.date))[0];
    const fin = t.dateFin || PL.ajouterJours(t.date, 42);
    const apres = mine.filter(c => c.date >= fin && c.date <= PL.ajouterJours(fin, 90)).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!avant || !apres) return;
    const a = M.num(avant.quantite), b = M.num(apres.quantite);
    if (a > 0) { const o = par.get(t.produit) || { n: 0, avant: [], apres: [], baisse: [] }; o.n++; o.avant.push(a); o.apres.push(b); o.baisse.push(100 * (a - b) / a); par.set(t.produit, o); }
  });
  return [...par].map(([produit, o]) => ({ produit, n: o.n, avant: arrondi(moy(o.avant)), apres: arrondi(moy(o.apres)), baisse: Math.round(moy(o.baisse)) }));
}
export function elevage(dans) {
  const lots = db.liste('plan').filter(p => p.modele === 'elevage' && dans({ date: p.dateRef, rucherId: p.rucherId })).sort((a, b) => a.dateRef.localeCompare(b.dateRef));
  const lignes = lots.map(p => { const r = p.resultats || {}, q = R.lotDe(p.id), c = M.num(r.cupules) ?? (q.length || null), a = M.num(r.acceptees), pd = q.length ? q.filter(x => ['Pondeuse', 'En réserve', 'Vendue'].includes(x.etat)).length : M.num(r.pondeuses);
    return { nom: p.nom, date: p.dateRef, cupules: c, acceptees: a, ruchettes: M.num(r.ruchettes), pondeuses: pd, acceptation: c > 0 && a != null ? Math.round(100 * a / c) : null, reussite: c > 0 && pd != null ? Math.round(100 * pd / c) : null }; });
  const S = k => lignes.reduce((s, x) => s + (x[k] || 0), 0), c = S('cupules');
  return { lignes, cupules: c, pondeuses: S('pondeuses'), reussite: c > 0 && lignes.some(x => x.pondeuses != null) ? Math.round(100 * S('pondeuses') / c) : null };
}
