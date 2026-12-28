// Saisie des mesures de testage et classement des colonies.
import * as db from './db.js';
import * as M from './model.js';
import * as T from './testage.js';
import { h, toast, bouton, lien, choix, compteur, saisie, liste, table } from './ui.js';
import { aller, DOUCEURS } from './views.js';

const carte = (...c) => h('section', { class: 'carte' }, ...c);
const optRuches = () => M.ruches().map(r => [r.id, `Ruche ${r.numero} · ${M.rucher(r.rucherId)}`]);
const virg = x => x == null ? '—' : String(Math.round(x * 100) / 100).replace('.', ',');

const ms = { id: null, piques: 50, nettoyees: null, varroas: null, abeilles: null, douceur: null, epargne: null, essaimage: null, meteo: null };
function mesure(id) {
  if (ms.id !== id) Object.assign(ms, { id, piques: 50, nettoyees: null, varroas: null, abeilles: null, douceur: null, epargne: null, essaimage: null, meteo: null });
  const r = db.lire(id), maj = () => aller(location.hash), sel = { id };
  const taux = h('p', { class: 'grosnum' });
  const calc = () => { const p = M.num(ms.piques), n = M.num(ms.nettoyees); taux.textContent = p > 0 && n != null ? `Hygiénisme : ${Math.round(1000 * n / p) / 10} %` : ''; };
  const pin = carte(h('h2', {}, '🔬 Pin test'), h('p', { class: 'discret' }, 'Environ 50 cellules piquées (couvain à yeux colorés). Lire 4 h plus tard : nombre de cellules nettoyées ou désoperculées. Mettre le nombre d’aiguilles réellement plantées.'),
    compteur(ms, 'piques', 'Cellules piquées'), compteur(ms, 'nettoyees', 'Cellules nettoyées après 4 h'), taux,
    bouton('Enregistrer le pin test', async () => { if (!r) throw new Error('Choisissez une ruche.'); const p = M.num(ms.piques), n = M.num(ms.nettoyees);
      if (!(p > 0) || n == null || n > p) throw new Error('Cellules nettoyées : entre 0 et le nombre piqué.');
      await M.enregistrerMesure({ rucheId: id, critere: 'hygiene', valeur: Math.round(1000 * n / p) / 10, detail: { piques: p, nettoyees: n } }); toast('Pin test enregistré'); ms.nettoyees = null; maj(); }, 'principal'));
  pin.addEventListener('click', () => setTimeout(calc, 0)); pin.addEventListener('input', calc); calc();
  return [h('h1', {}, 'Mesures de testage'), liste(sel, 'id', 'Ruche', optRuches(), () => aller('#/mesure/' + sel.id)),
    carte(h('h2', {}, 'Notes rapides'), choix(ms, 'douceur', 'Douceur (1 à 4)', DOUCEURS), choix(ms, 'epargne', 'Sens de l’épargne (1 à 5)', [1, 2, 3, 4, 5]), choix(ms, 'essaimage', 'A essaimé', ['Oui', 'Non']),
      choix(ms, 'meteo', 'Conditions', M.METEOS),
      bouton('Enregistrer ces notes', async () => { if (!r) throw new Error('Choisissez une ruche.'); let k = 0;
        for (const [c, v] of [['douceur', ms.douceur], ['epargne', ms.epargne], ['essaimage', ms.essaimage === 'Oui' ? 1 : ms.essaimage === 'Non' ? 4 : null]])
          if (v != null) { await M.enregistrerMesure({ rucheId: id, critere: c, valeur: v, meteo: ms.meteo }); k++; }
        if (!k) throw new Error('Touchez au moins un choix.'); Object.assign(ms, { douceur: null, epargne: null, essaimage: null }); toast(`${k} mesure(s) enregistrée(s)`); maj(); }, 'principal')),
    pin,
    carte(h('h2', {}, '🧫 Varroa phorétique'), h('p', { class: 'discret' }, 'Échantillon d’environ 70 g d’abeilles de couvain ouvert (sans la reine), lavé à l’alcool. Juillet à septembre, avant le traitement.'),
      compteur(ms, 'varroas', 'Varroas comptés'), compteur(ms, 'abeilles', 'Nombre d’abeilles (facultatif)'),
      bouton('Enregistrer le comptage', async () => { if (!r) throw new Error('Choisissez une ruche.'); const n = M.num(ms.abeilles);
        await M.enregistrerMesure({ rucheId: id, critere: 'varroa', valeur: ms.varroas, detail: n ? { abeilles: n, taux: Math.round(1000 * M.num(ms.varroas) / n) / 10 } : null }); toast('Comptage enregistré'); ms.varroas = null; maj(); }, 'principal')),
    r && carte(h('h2', {}, `Dernières mesures de la ruche ${r.numero}`), (l => l.length ? l.map(x => { const [n, d] = [x.critere, x.valeur];
      return h('div', { class: 'tache' }, h('div', { class: 'tache-texte' }, h('strong', {}, `${M.dateFr(x.date)} · ${T.CRITERES[n]?.lib || n} : ${virg(d)}${n === 'hygiene' ? ' %' : ''}`), h('small', {}, [x.meteo, x.detail?.piques && `${x.detail.nettoyees}/${x.detail.piques}`, x.detail?.taux != null && `${x.detail.taux} %`].filter(Boolean).join(' · '))),
        bouton('🗑', async () => { if (confirm('Supprimer cette mesure ?')) { await db.supprimer(x.id); maj(); } }, 'petit')); }) : h('p', { class: 'discret' }, 'Aucune mesure.'))(db.liste('mesure').filter(x => x.rucheId === id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12)))];
}

const tf = { an: M.aujourdhui().slice(0, 4), reglage: false };
function testage() {
  const { classes, autres } = T.classement(tf.an), W = { ...T.poids() }, S = { ...T.seuils() };
  const cols = ['douceur', 'varroa', 'miel', 'hygiene', 'essaimage', 'epargne'];
  const cel = (x, k) => x.v[k] ? (k === 'essaimage' ? (x.v[k].moy <= 2.5 ? 'oui' : 'non') : virg(x.v[k].moy)) : '—';
  const prog = x => T.progression(x).filter(p => p.n < p.requis && p.k !== 'essaimage' && p.k !== 'epargne').map(p => `${T.CRITERES[p.k].lib.slice(0, 4)}. ${p.n}/${p.requis}`).join(' · ') || '✔';
  const lig = x => [x.rang ?? '', 'R' + x.r.numero, [x.q?.numeroReine, x.q?.lignee].filter(Boolean).join(' · ') || (x.q?.annee || ''), x.total ?? '—', x.role, ...cols.map(k => cel(x, k)), prog(x)];
  const csv = () => { const c = s => '"' + String(s ?? '').replace(/"/g, '""') + '"'; const l = [...classes, ...autres];
    h('a', { download: `testage-${tf.an}.csv`, href: URL.createObjectURL(new Blob(['\ufeff' + [['Rang', 'Ruche', 'Rucher', 'Reine', 'Lignée', 'Score', 'Rôle', ...cols.map(k => T.CRITERES[k].lib)].join(';'),
      ...l.map(x => [x.rang ?? '', x.r.numero, M.rucher(x.r.rucherId), x.q?.numeroReine, x.q?.lignee, x.total, x.role, ...cols.map(k => x.v[k] ? virg(x.v[k].moy) : '')].map(c).join(';'))].join('\r\n')], { type: 'text/csv' })) }).click(); };
  const nb = (o, k, lib) => { const i = h('input', { inputmode: 'numeric', 'aria-label': lib, value: o[k] ?? '', oninput: () => o[k] = +i.value || 0 }); return h('label', { class: 'nb' }, h('span', {}, lib), i); };
  return [h('h1', {}, 'Testage et sélection'), h('div', { class: 'onglets' }, T.annees().map(a => h('button', { type: 'button', class: a === tf.an ? 'puce active' : 'puce', onclick: () => { tf.an = a; aller('#/testage'); } }, a))),
    classes.length ? carte(h('h2', {}, `Classement ${tf.an} (${classes.length} colonies)`), h('p', { class: 'discret' }, `Score sur 100 : rang centile de chaque colonie parmi les colonies mesurées, pondéré par vos poids. « Père » : ${S.peres} % meilleures, « Mère » : ${S.meres} %. Mesures manquantes affichées à droite (douceur 5, hygiénisme 3, varroa 3).`),
      table(['#', 'Ruche', 'Reine', 'Score', 'Rôle', 'Douc.', 'Varroa', 'Miel kg', 'Hyg. %', 'Essaim.', 'Épargne', 'Manque'], classes.map(lig)), bouton('⬇️ Exporter en CSV (Excel)', csv))
      : carte(h('h2', {}, `Classement ${tf.an}`), h('p', {}, 'Il faut au moins deux critères mesurés sur une colonie pour la classer. Saisissez les mesures au rucher (🧪 Mesures) ou via la fiche d’une ruche.')),
    autres.length > 0 && carte(h('h2', {}, `Pas encore classées (${autres.length})`), table(['', 'Ruche', 'Reine', 'Score', '', 'Douc.', 'Varroa', 'Miel kg', 'Hyg. %', 'Essaim.', 'Épargne', 'Manque'], autres.slice(0, 40).map(lig))),
    carte(h('h2', {}, 'Réglages du classement'), h('p', { class: 'discret' }, 'Poids de chaque critère (0 = ignoré) et seuils de sélection.'),
      h('div', { class: 'deux' }, ...cols.map(k => nb(W, k, T.CRITERES[k].lib))), h('div', { class: 'deux' }, nb(S, 'peres', 'Pères : meilleurs … %'), nb(S, 'meres', 'Mères : meilleurs … %')),
      bouton('Enregistrer', async () => { await T.sauverReglage(W, S); toast('Réglages enregistrés'); aller('#/testage'); }, 'principal')),
    carte(h('h2', {}, 'Que mesurer ?'), ...cols.map(k => h('p', {}, h('b', {}, T.CRITERES[k].lib + ' : '), T.CRITERES[k].aide)), lien('📅 Planifier la saison de testage', '#/plan-nouveau', 'principal'))];
}
export const routesTestage = { mesure, testage };
