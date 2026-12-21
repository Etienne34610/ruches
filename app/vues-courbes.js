// Courbes de poids des ruches, dessinées en SVG sans bibliothèque (fonctionne hors ligne).
import * as db from './db.js';
import * as M from './model.js';
import { h, toast, bouton, choix, compteur, liste, table } from './ui.js';
import { aller } from './views.js';
import { barreOnglets } from './vues-journaux.js';

const PERIODES = ['30 jours', '90 jours', 'Cette année', 'Année passée', 'Tout'];
const c = { periode: 'Cette année', rucher: null, rucheId: null, mode: 'kg', actif: null, limite: 40 };
const JOUR = 864e5, PALETTE = ['#b8730a', '#235c2c', '#2a5d9f', '#a8261b', '#6b3fa0', '#0f7c8a', '#c2185b', '#556b2f', '#7a4b2a', '#444444'];
const esc = s => String(s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
const r2 = n => Math.round(n * 100) / 100, r1 = n => Math.round(n * 10) / 10;
const fmt = n => String(r2(n)).replace('.', ',');
const signe = n => (n > 0 ? '+' : '') + fmt(n);
const iso = t => new Date(t).toISOString().slice(0, 10);
const nomRuche = id => 'Ruche ' + (db.lire(id)?.numero ?? '?');
const jourMoins = n => new Date(Date.now() - n * JOUR - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
function bornes() {
  const an = +M.aujourdhui().slice(0, 4);
  return { '30 jours': [jourMoins(30), '9999'], '90 jours': [jourMoins(90), '9999'], 'Cette année': [`${an}-01-01`, '9999'], 'Année passée': [`${an - 1}-01-01`, `${an - 1}-12-31`] }[c.periode] || ['', '9999'];
}
const dansPeriode = l => { const [a, b] = bornes(); return (l || []).filter(p => p.date && p.date >= a && p.date <= b); };

// Graduations « rondes » (1, 2, 5 × puissance de 10).
function echelle(min, max) {
  if (max - min < 1) { const m = (max + min) / 2; min = m - 0.5; max = m + 0.5; }
  const brut = (max - min) / 4, p = 10 ** Math.floor(Math.log10(brut)), pas = [1, 2, 5, 10].map(k => k * p).find(s => s >= brut);
  const t = []; for (let v = Math.floor(min / pas) * pas; v <= Math.ceil(max / pas) * pas + pas / 2; v += pas) t.push(Math.round(v * 1000) / 1000);
  return t;
}

function svgGraphe(series) {
  const W = 360, H = 250, L = 42, R = 12, T = 12, B = 30, pts = series.flatMap(s => s.pts);
  let t0 = Math.min(...pts.map(p => p.t)), t1 = Math.max(...pts.map(p => p.t));
  if (t0 === t1) { t0 -= JOUR; t1 += JOUR; }
  const vs = pts.flatMap(p => [p.v, p.min ?? p.v, p.max ?? p.v]); if (c.mode === 'var') vs.push(0);
  const ticks = echelle(Math.min(...vs), Math.max(...vs)), y0 = ticks[0], y1 = ticks.at(-1);
  const X = t => r1(L + (t - t0) / (t1 - t0) * (W - L - R)), Y = v => r1(T + (1 - (v - y0) / (y1 - y0)) * (H - T - B));
  let o = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Courbe de poids, détail dans le tableau en dessous" style="display:block">`;
  ticks.forEach(v => { const zero = c.mode === 'var' && v === 0;
    o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${zero ? '#6d6252' : '#e6dcc6'}" stroke-width="${zero ? 1.5 : 1}"/><text x="${L - 5}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="#6d6252">${fmt(v)}</text>`; });
  for (let i = 0; i <= 4; i++) { const t = t0 + (t1 - t0) * i / 4, d = iso(t), long = t1 - t0 > 400 * JOUR;
    o += `<text x="${X(t)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}" font-size="11" fill="#6d6252">${long ? d.slice(5, 7) + '/' + d.slice(2, 4) : d.slice(8) + '/' + d.slice(5, 7)}</text>`; }
  for (const s of series) {
    const pa = s.pts;
    if (s.bande && pa.length > 1) o += `<polygon points="${pa.map(p => `${X(p.t)},${Y(p.max)}`).join(' ')} ${[...pa].reverse().map(p => `${X(p.t)},${Y(p.min)}`).join(' ')}" fill="rgba(242,169,0,.25)"/>`;
    let d = '', g = '', prev = null;
    pa.forEach(p => { const x = X(p.t), y = Y(p.v);
      if (!prev) d += `M${x} ${y}`; else if (p.t - prev.t > 14 * JOUR) { g += `M${X(prev.t)} ${Y(prev.v)}L${x} ${y}`; d += `M${x} ${y}`; } else d += `L${x} ${y}`;
      prev = p; });
    o += `<path d="${d}" fill="none" stroke="${s.couleur}" stroke-width="${s.largeur}" opacity="${s.opacite ?? 1}" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (g) o += `<path d="${g}" fill="none" stroke="${s.couleur}" stroke-width="${s.largeur}" opacity="${(s.opacite ?? 1) * 0.6}" stroke-dasharray="4 4"/>`;
    if (s.cle) o += `<path d="${d}" fill="none" stroke="transparent" stroke-width="14" data-cle="${esc(s.cle)}"/>`;
    if (s.points) pa.forEach(p => { o += `<circle cx="${X(p.t)}" cy="${Y(p.v)}" r="3.5" fill="${s.couleur}" opacity="${s.opacite ?? 1}"/><circle cx="${X(p.t)}" cy="${Y(p.v)}" r="14" fill="transparent" data-t="${esc(p.tip)}"/>`; });
  }
  return o + '</svg>';
}

function seriesRuches(tous, ids) {
  return ids.map(id => {
    const l = dansPeriode(tous.get(id)); if (!l.length) return null;
    const base = l[0].poids;
    return { id, pts: l.map(p => ({ t: Date.parse(p.date), v: r2(c.mode === 'var' ? p.poids - base : p.poids),
      tip: `${nomRuche(id)} · ${M.dateFr(p.date)} : ${fmt(p.poids)} kg${c.mode === 'var' ? ' (' + signe(p.poids - base) + ' kg depuis le début)' : ''}` })) };
  }).filter(Boolean);
}
function moyenne(series, titre) {
  const m = new Map();
  series.forEach(s => s.pts.forEach(p => { if (!m.has(p.t)) m.set(p.t, []); m.get(p.t).push(p.v); }));
  return [...m].sort((a, b) => a[0] - b[0]).map(([t, v]) => { const mo = v.reduce((x, y) => x + y, 0) / v.length, mn = Math.min(...v), mx = Math.max(...v);
    return { t, v: r2(mo), min: mn, max: mx, tip: `${titre} · ${M.dateFr(iso(t))} : ${signe(mo).replace(/^\+/, c.mode === 'var' ? '+' : '')} kg${v.length > 1 ? ` (de ${fmt(mn)} à ${fmt(mx)}, ${v.length} ruches)` : ''}` }; });
}

export function courbes(id) {
  if (id && db.lire(id)) { c.rucheId = id; c.rucher = db.lire(id).rucherId || null; history.replaceState(null, '', '#/courbes'); }
  const tous = M.groupePesees();
  if (c.rucheId && !tous.has(c.rucheId)) c.rucheId = null;
  if (c.rucher && c.rucheId && db.lire(c.rucheId)?.rucherId !== c.rucher) c.rucheId = null;
  const avecPesees = [...tous.keys()].filter(i => db.lire(i) && !db.lire(i).deleted);
  const optRuchers = [...new Set(avecPesees.map(i => db.lire(i).rucherId).filter(Boolean))].map(r => [r, M.rucher(r)]).sort((a, b) => a[1].localeCompare(b[1]));
  const optRuches = avecPesees.filter(i => !c.rucher || db.lire(i).rucherId === c.rucher).map(i => db.lire(i))
    .sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'fr', { numeric: true })).map(r => [r.id, 'Ruche ' + r.numero]);
  const redessiner = () => aller('#/courbes');
  const info = h('p', { class: 'discret' }, 'Touchez un point pour lire sa valeur.'), graphe = h('div', { class: 'graphe' }), legende = h('div', {});

  const trace = () => {
    let series = [], leg = [];
    if (c.rucheId) series = seriesRuches(tous, [c.rucheId]).map(s => ({ ...s, couleur: '#b8730a', largeur: 2.5, points: true }));
    else if (c.rucher) {
      const ids = avecPesees.filter(i => db.lire(i).rucherId === c.rucher), par = seriesRuches(tous, ids);
      const fines = par.map(s => ({ ...s, couleur: c.actif === s.id ? '#a8261b' : '#8a7a5c', largeur: c.actif === s.id ? 2.5 : 1.2, opacite: c.actif === s.id ? 1 : 0.55, cle: s.id, points: c.actif === s.id }));
      series = [...fines.filter(s => s.id !== c.actif), ...fines.filter(s => s.id === c.actif), { id: 'moy', couleur: '#3b2a14', largeur: 3, bande: true, points: true, pts: moyenne(par, 'Moyenne') }].filter(s => s.pts.length);
      leg = [h('span', {}, '━ moyenne du rucher · zone claire : de la ruche la plus légère à la plus lourde · traits fins : une ruche chaque (touchez-en une pour la mettre en évidence)')];
    } else {
      const parRucher = new Map();
      avecPesees.forEach(i => { const k = db.lire(i).rucherId || 'sans'; if (!parRucher.has(k)) parRucher.set(k, []); parRucher.get(k).push(i); });
      [...parRucher].sort((a, b) => M.rucher(a[0]).localeCompare(M.rucher(b[0]))).forEach(([k, ids], n) => {
        const pts = moyenne(seriesRuches(tous, ids), 'Moyenne ' + (k === 'sans' ? 'sans rucher' : M.rucher(k))); if (!pts.length) return;
        const couleur = PALETTE[n % PALETTE.length], gris = c.actif && c.actif !== k;
        series.push({ id: k, cle: k, couleur, largeur: c.actif === k ? 3.5 : 2.2, opacite: gris ? 0.2 : 1, points: pts.length <= 40, pts });
        leg.push(h('button', { type: 'button', class: 'puce petit' + (c.actif === k ? ' active' : ''), style: `border-left:10px solid ${couleur}`, onclick: () => { c.actif = c.actif === k ? null : k; trace(); } }, k === 'sans' ? 'Sans rucher' : M.rucher(k)));
      });
    }
    if (!series.length) { graphe.replaceChildren(h('p', {}, 'Aucune pesée sur cette période. Saisissez-les avec « ⚖️ Pesée » ou à la voix : « pesée ruche 12 », « 42 kilos », « valider ».')); legende.replaceChildren(); return; }
    graphe.innerHTML = svgGraphe(series); legende.replaceChildren(...leg);
  };
  graphe.addEventListener('click', e => {
    const t = e.target.closest('[data-t]'), k = e.target.closest('[data-cle]');
    if (t) info.textContent = t.dataset.t;
    else if (k) { c.actif = c.actif === k.dataset.cle ? null : k.dataset.cle; info.textContent = c.actif && db.lire(c.actif) ? nomRuche(c.actif) + ' en évidence' : 'Touchez un point pour lire sa valeur.'; trace(); }
  });
  trace();

  // Tableau et alertes
  const reg = M.reglagePoids(), alertes = M.alertesPoids(c.rucher), enAlerte = new Set(alertes.map(a => a.ruche.id));
  const ids = c.rucheId ? [c.rucheId] : avecPesees.filter(i => !c.rucher || db.lire(i).rucherId === c.rucher);
  const lignes = ids.map(i => {
    const l = tous.get(i), last = l.at(-1), e7 = M.ecartDans(l, 7), e30 = M.ecartDans(l, 30), p = dansPeriode(l);
    const gj = p.length > 1 && p.at(-1).date > p[0].date ? (p.at(-1).poids - p[0].poids) / ((Date.parse(p.at(-1).date) - Date.parse(p[0].date)) / JOUR) : null;
    return { i, num: db.lire(i).numero, cells: [h('a', { href: '#/ruche/' + i }, (enAlerte.has(i) ? '⚠️ ' : '') + db.lire(i).numero), `${fmt(last.poids)} kg (${M.dateFr(last.date).slice(0, 5)})`, e7 ? signe(e7.kg) : '—', e30 ? signe(e30.kg) : '—', gj == null ? '—' : signe(gj)] };
  }).sort((a, b) => enAlerte.has(b.i) - enAlerte.has(a.i) || String(a.num).localeCompare(String(b.num), 'fr', { numeric: true }));
  const s = { seuil: reg.seuil, jours: reg.jours };
  return [h('h1', {}, 'Journaux'), barreOnglets('courbes'),
    h('div', { class: 'deux' }, liste(c, 'periode', 'Période', PERIODES.map(x => [x, x]), () => { c.periode ||= 'Cette année'; redessiner(); }),
      liste(c, 'rucher', 'Rucher', optRuchers, () => { c.actif = null; redessiner(); })),
    liste(c, 'rucheId', 'Ruche (facultatif)', optRuches, () => { c.actif = null; redessiner(); }),
    choix(c, 'mode', 'Affichage', [['kg', 'Poids (kg)'], ['var', 'Variation depuis le début']], () => { c.mode ||= 'kg'; redessiner(); }),
    alertes.length > 0 && h('p', { class: 'alerte' }, h('b', {}, '⚠️ Baisse de poids : '), alertes.map(a => `ruche ${a.ruche.numero} ${signe(a.e.kg)} kg en ${a.e.jours} j (${fmt(a.e.ref.poids)} → ${fmt(a.e.last.poids)})`).join(' · '),
      h('br'), 'À vérifier : essaimage, pillage, manque de réserves.'),
    h('section', { class: 'carte' }, graphe, info, legende),
    h('section', { class: 'carte' }, h('h2', {}, `Détail (${lignes.length} ruche${lignes.length > 1 ? 's' : ''})`),
      lignes.length ? [table(['Ruche', 'Dernier poids', '7 j', '30 j', 'kg/j'], lignes.slice(0, c.limite).map(l => l.cells)), lignes.length > c.limite && bouton('Afficher la suite', () => { c.limite += 40; redessiner(); })] : h('p', {}, 'Aucune pesée.'),
      h('p', { class: 'discret' }, 'Variations en kg entre la dernière pesée et une pesée vieille d’au moins 7 ou 30 jours. « kg/j » : sur la période choisie.')),
    h('section', { class: 'carte' }, h('h2', {}, 'Alerte de baisse de poids'), h('p', { class: 'discret' }, 'Une alerte apparaît ici et sur l’accueil quand une ruche perd au moins ce poids sur cette durée.'),
      compteur(s, 'seuil', 'Perte (kg)', { pas: 0.5 }), compteur(s, 'jours', 'Durée (jours)', { min: 1 }),
      bouton('✔ Enregistrer le seuil', async () => {
        const seuil = M.num(s.seuil), jours = M.num(s.jours);
        if (!(seuil > 0) || !(jours >= 1)) throw new Error('Indiquez une perte et une durée supérieures à 0.');
        await db.sauver({ type: 'reglage', id: 'reglage-poids', seuil, jours: Math.round(jours) }); toast('Seuil enregistré'); redessiner();
      }, 'principal'))];
}
export const routesCourbes = { courbes };
