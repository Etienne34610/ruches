// Écrans « Sélection de la saison » et « Comparer deux ruches / deux lignées ».
import * as db from './db.js';
import * as M from './model.js';
import * as R from './reines.js';
import * as T from './testage.js';
import * as L from './lignees.js';
import * as S from './selection.js';
import { camembert } from './graph.js';
import { preparerPlan } from './vues-plans.js';
import { h, lien, table, liste } from './ui.js';
import { aller } from './views.js';

const carte = (...c) => h('section', { class: 'carte' }, ...c);
const virg = x => x == null ? '—' : String(Math.round(x * 10) / 10).replace('.', ',');
const sel = { an: M.aujourdhui().slice(0, 4) };
const annees = () => h('div', { class: 'onglets' }, T.annees().map(a => h('button', { type: 'button', class: a === sel.an ? 'puce active' : 'puce', onclick: () => { sel.an = a; aller('#/selection'); } }, a)));

function selection() {
  const c = S.candidats(sel.an), meres = c.filter(x => x.mere), peres = c.filter(x => x.pere), top = S.meresTop(sel.an);
  const ligne = x => [x.rang, h('a', { href: '#/ruche/' + x.r.id }, 'Ruche ' + x.r.numero), x.q ? h('a', { href: '#/fiche-reine/' + x.q.id }, [R.libelle(x.q), x.q.lignee].filter(Boolean).join(' · ')) : '—', x.x.total,
    x.filles == null ? '—' : `${x.filles} (${x.s.evaluees})`, h('b', {}, x.indice), x.alertes.length ? h('small', { class: 'alerte' }, x.alertes.join(' · ')) : ''];
  const plan = x => h('button', { type: 'button', class: 'petit', onclick: () => { preparerPlan({ cle: 'elevage', rucheId: x.r.id }); aller('#/plan-nouveau'); } }, '🐣 Planifier un élevage');
  return [h('h1', {}, '🎯 Sélection de la saison'), annees(),
    h('p', { class: 'discret' }, 'Indice = moitié score de testage de la ruche, moitié score moyen de ses filles (quand au moins 2 filles sont évaluées). Retenues : meilleures ' + T.seuils().meres + ' % comme mères, meilleures ' + T.seuils().peres + ' % comme souches à mâles (réglable dans Testage).'),
    c.length ? [carte(h('h2', {}, `Mères à greffer (${meres.length})`), meres.length ? table(['#', 'Ruche', 'Reine', 'Score', 'Filles (éval.)', 'Indice', 'Remarques', ''], meres.map(x => [...ligne(x), plan(x)])) : h('p', {}, 'Aucune.')),
      carte(h('h2', {}, `Souches à mâles (${peres.length})`), h('p', { class: 'discret' }, 'Ruches à garder fortes avant la saison pour fournir les faux-bourdons.'), peres.length ? table(['#', 'Ruche', 'Reine', 'Score', 'Filles (éval.)', 'Indice', 'Remarques'], peres.map(ligne)) : h('p', {}, 'Aucune.')),
      carte(h('h2', {}, 'Meilleures mères par leurs filles'), top.length ? table(['Mère', 'Filles évaluées', 'Score moyen', 'Bonnes ou excellentes'], top.map(m => [h('a', { href: '#/lignees/' + m.q.id }, R.libelle(m.q)), m.s.evaluees, m.s.score, m.s.bonnes + ' %'])) : h('p', { class: 'discret' }, 'Pas encore de mère avec 2 filles évaluées.'), lien('🧬 Toutes les lignées', '#/lignees')),
      carte(h('h2', {}, 'Autres ruches'), h('p', { class: 'discret' }, `${c.length - meres.length} ruche(s) classée(s) non retenue(s) comme mères.`), lien('📊 Testage et classement', '#/testage'), lien('⚖️ Comparer deux ruches', '#/comparer'))]
      : carte(h('p', {}, 'Aucune ruche classée pour ' + sel.an + '. Il faut au moins 2 critères mesurés par ruche (douceur, varroa, hygiène, miel…).'), lien('🧪 Saisir des mesures', '#/testage', 'principal'))];
}

// ----- Comparer -----
const cmp = { mode: 'ruches', a: null, b: null };
export function preparerComparaison(mode, a) { cmp.mode = mode; cmp.a = a || null; cmp.b = null; }
const BIEN = { haut: 1, bas: -1 };
function profilRuche(id, an) {
  const r = db.lire(id); if (!r) return null;
  const q = M.reineDe(id), x = L.indexClassement(an).get(id), mere = q?.mereId && db.lire(q.mereId), moy = k => x?.v[k]?.moy ?? null;
  const rec = db.liste('recolte').filter(e => e.rucheId === id), kgAn = M.somme(rec.filter(e => e.date?.startsWith(an)), e => e.poids), p = M.peseesDe(id).at(-1);
  return { titre: 'Ruche ' + r.numero, lien: '#/ruche/' + id, l: [
    ['Rucher', M.rucher(r.rucherId)], ['Reine', q ? R.libelle(q) : '—'], ['Âge de la reine (ans)', q ? R.age(q) : null, BIEN.bas], ['Lignée', q?.lignee || '—'], ['Mère', mere ? R.libelle(mere) : '—'],
    ['Cadres d’abeilles', r.cadresAbeilles ?? null, BIEN.haut], ['Force', r.force || '—'], ['Réserves', r.reserves || '—'], ['Humeur', r.humeur || '—'], ['Sanitaire', r.sanitaire || '—'],
    ['Récolte ' + an + ' (kg)', kgAn, BIEN.haut], ['Dernier poids (kg)', p?.poids ?? null, BIEN.haut],
    ['Douceur (1–4)', moy('douceur'), BIEN.haut], ['Hygiénisme (%)', moy('hygiene'), BIEN.haut], ['Varroa', moy('varroa'), BIEN.bas], ['Épargne (1–5)', moy('epargne'), BIEN.haut], ['Essaimage (1–4)', moy('essaimage'), BIEN.haut],
    ['Score de testage', x?.total ?? null, BIEN.haut], ['Rang', x?.rang ?? null, BIEN.bas]] };
}
function profilLignee(id, an) {
  const m = db.lire(id); if (!m) return null; const d = L.descendance(id, L.indexClassement(an)), s = L.resume(d);
  return { titre: 'Lignée de ' + R.libelle(m), lien: '#/lignees/' + id, rep: L.repartition(d), l: [
    ['Lignée', m.lignee || '—'], ['Filles', s.filles, BIEN.haut], ['Filles évaluées', s.evaluees, BIEN.haut], ['Score moyen', s.score, BIEN.haut], ['Bonnes ou excellentes (%)', s.bonnes, BIEN.haut],
    ['Miel moyen (kg)', s.kg, BIEN.haut], ['Douceur', s.douceur, BIEN.haut], ['Hygiénisme (%)', s.hygiene, BIEN.haut], ['Varroa', s.varroa, BIEN.bas]] };
}
function comparer(param) {
  if (param) { const [m, ...i] = param.split('-'); preparerComparaison(m, i.join('-')); }
  const an = sel.an, ruches = cmp.mode === 'ruches', maj = () => aller('#/comparer');
  const opts = ruches ? M.ruches().filter(M.estActive).map(r => [r.id, 'Ruche ' + r.numero]) : [...new Set(R.toutes().map(q => q.mereId).filter(Boolean))].map(id => db.lire(id)).filter(Boolean).map(q => [q.id, 'Mère ' + R.libelle(q)]);
  const A = cmp.a && (ruches ? profilRuche(cmp.a, an) : profilLignee(cmp.a, an)), B = cmp.b && (ruches ? profilRuche(cmp.b, an) : profilLignee(cmp.b, an));
  const puce = (m, t) => h('button', { type: 'button', class: cmp.mode === m ? 'puce active' : 'puce', onclick: () => { cmp.mode = m; cmp.a = cmp.b = null; maj(); } }, t);
  const mieux = (va, vb, s) => { if (!s || va == null || vb == null || va === vb || typeof va !== 'number' || typeof vb !== 'number') return [0, 0]; const a = s > 0 ? va > vb : va < vb; return a ? [1, 0] : [0, 1]; };
  const cell = (v, bon) => h('td', { class: bon ? 'meilleur' : '' }, v == null ? '—' : typeof v === 'number' ? virg(v) : v);
  const tab = A && B ? h('div', { class: 'tableau' }, h('table', { class: 'compar' }, h('tr', {}, h('th', {}, ''), h('th', {}, h('a', { href: A.lien }, A.titre)), h('th', {}, h('a', { href: B.lien }, B.titre))),
    A.l.map(([lib, va, s], i) => { const vb = B.l[i][1], [ma, mb] = mieux(va, vb, s); return h('tr', {}, h('th', {}, lib), cell(va, ma), cell(vb, mb)); }))) : null;
  return [h('h1', {}, '⚖️ Comparer'), h('div', { class: 'onglets' }, puce('ruches', 'Deux ruches'), puce('lignees', 'Deux lignées')), h('div', { class: 'onglets' }, T.annees().map(a => h('button', { type: 'button', class: a === sel.an ? 'puce active' : 'puce', onclick: () => { sel.an = a; maj(); } }, a))),
    liste(cmp, 'a', 'A', opts, maj), liste(cmp, 'b', 'B', opts, maj),
    tab ? [carte(tab, h('p', { class: 'discret' }, 'La meilleure valeur de chaque ligne est surlignée (pour le varroa et l’âge de la reine, la plus basse).')),
      !ruches && carte(h('h2', {}, 'Qualité des filles'), h('div', { class: 'grille2' }, [A, B].map(p => h('div', {}, h('b', {}, p.titre), camembert(p.rep, { taille: 140 }))))),
      !ruches && carte(L.NIVEAUX && h('p', { class: 'discret' }, 'Excellente ≥ 75, bonne ≥ 50, moyenne ≥ 25, faible en dessous.'))]
      : carte(h('p', {}, 'Choisissez A et B pour les comparer côte à côte.'))];
}
export const routesSelection = { selection, comparer };
