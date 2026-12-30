// Lignées : comparaison des mères d'après la qualité de leurs filles, détail d'une mère avec camembert.
import * as db from './db.js';
import * as M from './model.js';
import * as R from './reines.js';
import * as T from './testage.js';
import * as L from './lignees.js';
import { camembert } from './graph.js';
import { h, bouton, lien, table } from './ui.js';
import { aller, filtre } from './views.js';

const carte = (...c) => h('section', { class: 'carte' }, ...c);
const virg = x => x == null ? '—' : String(x).replace('.', ',');
const lf = { an: M.aujourdhui().slice(0, 4) };
const pile = rep => { const t = rep.reduce((s, p) => s + p.n, 0); return h('div', { class: 'pile', role: 'img', 'aria-label': rep.map(p => `${p.lib} ${p.n}`).join(', ') },
  ...rep.filter(p => p.n).map(p => h('i', { style: `width:${100 * p.n / t}%;background:${p.couleur}`, title: `${p.lib} : ${p.n}` }))); };
const annees = () => h('div', { class: 'onglets' }, T.annees().map(a => h('button', { type: 'button', class: a === lf.an ? 'puce active' : 'puce', onclick: () => { lf.an = a; aller(location.hash); } }, a)));
const legendeNiveaux = () => h('p', { class: 'discret' }, 'Qualité d’une fille = score de testage de sa ruche : ', L.NIVEAUX.filter(n => n[1] != null).map(([l, m]) => `${l.toLowerCase()} ≥ ${m}`).join(', '), ' ; faible en dessous de 25.');

function lignees(id) {
  const idx = L.indexClassement(lf.an);
  if (id) {
    const mere = db.lire(id);
    if (!mere || mere.type !== 'reine') return [h('h1', {}, 'Mère introuvable'), lien('Retour', '#/lignees')];
    const d = L.descendance(id, idx).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)), s = L.resume(d), tuile = (v, l) => h('div', { class: 'tuile' }, h('b', {}, v ?? '—'), h('span', {}, l));
    return [h('h1', {}, 'Lignée de ' + R.libelle(mere)), annees(), h('p', { class: 'discret' }, [mere.lignee, mere.generation, mere.race].filter(Boolean).join(' · ')),
      h('div', { class: 'tuiles' }, tuile(s.filles, 'filles'), tuile(s.score, 'score moyen / 100'), tuile(s.bonnes == null ? null : s.bonnes + ' %', 'bonnes ou excellentes'), tuile(virg(s.kg), 'kg moyen'), tuile(virg(s.douceur), 'douceur moyenne'), tuile(virg(s.varroa), 'varroa moyen')),
      carte(h('h2', {}, 'Qualité des filles'), camembert(L.repartition(d), { taille: 170 }), legendeNiveaux()),
      carte(h('h2', {}, 'Les filles'), d.length ? table(['Fille', 'Ruche', 'Score', 'Qualité', 'Douceur', 'Varroa', 'Hyg. %', 'Miel kg'], d.map(f => [h('a', { href: '#/fiche-reine/' + f.q.id }, R.libelle(f.q)), f.r ? h('a', { href: '#/ruche/' + f.r.id }, f.r.numero) : R.etatDe(f.q),
        f.score ?? '—', f.niveau, ...['douceur', 'varroa', 'hygiene', 'miel'].map(k => f.x?.v[k] ? virg(Math.round(f.x.v[k].moy * 10) / 10) : '—')])) : h('p', {}, 'Aucune fille enregistrée.'),
        bouton('🐝 Voir les ruches filles dans la liste', () => { filtre.mere = id; filtre.tout = false; filtre.rucher = null; filtre.texte = ''; aller('#/ruches'); }, 'principal')),
      lien('Toutes les lignées', '#/lignees'), lien('⚖️ Comparer', '#/comparer/lignees-' + id), lien('Fiche de la mère', '#/fiche-reine/' + id)];
  }
  const l = L.meres(lf.an), toutes = l.flatMap(m => m.d);
  return [h('h1', {}, 'Lignées des mères'), annees(), l.length ? [carte(h('h2', {}, 'Qualité de toutes les filles'), camembert(L.repartition(toutes), { taille: 170 }), legendeNiveaux()),
      carte(lien('🎯 Sélection de la saison', '#/selection', 'principal')),
      carte(h('h2', {}, `Classement des mères (${l.length})`), h('p', { class: 'discret' }, 'Triées par score moyen de leurs filles. Touchez une mère pour son camembert et le détail.'),
        table(['Mère', 'Filles', 'Éval.', 'Score', 'Qualité des filles', 'Miel kg', 'Douceur', 'Varroa'], l.map(m => [h('a', { href: '#/lignees/' + m.q.id }, R.libelle(m.q)), m.s.filles, m.s.evaluees, m.s.score ?? '—', pile(L.repartition(m.d)), virg(m.s.kg), virg(m.s.douceur), virg(m.s.varroa)])))]
    : carte(h('p', {}, 'Aucune mère n’a encore de filles enregistrées. Choisissez la mère dans la fiche de chaque reine (Reines → fiche → Modifier), ou créez les reines d’un lot d’élevage : elles gardent leur mère.'), lien('Voir les reines', '#/reines', 'principal'))];
}
export const routesLignees = { lignees };
