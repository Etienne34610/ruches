// Mode rucher : on visite un rucher ruche par ruche, avec des choix rapides, et un mode lot pour agir sur plusieurs ruches.
import * as db from './db.js';
import * as M from './model.js';
import { h, toast, bouton, lien, compteur, saisie, choix } from './ui.js';
import { brouillon, brouillons, validations, aller, DOUCEURS } from './views.js';
import { QUALITES_REINE, SANITAIRE } from './pilotage.js';
import * as PL from './plans.js';
import { ligneTache } from './vues-plans.js';

const tour = { rucherId: null, passees: new Set(), force: null, nForce: 0, lot: false, liste: false, selection: new Set(), poids: {}, extra: new Set(), commun: {} };
const ruchersTries = () => db.liste('rucher').sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
const ruchesDe = id => M.ruches().filter(r => M.estActive(r) && r.rucherId === id);
const faitesAujourdhui = () => new Set(db.liste('visite').filter(v => v.date === M.aujourdhui()).map(v => v.rucheId));

// Les quatre choix rapides, branchés sur un objet (brouillon de visite, ou saisie commune du mode lot).
function choixRapides(o) {
  const reine = h('div', {}), redessiner = () => reine.replaceChildren(h('span', { class: 'titre' }, 'Reine'), h('div', { class: 'puces' },
    ...[['Vue', 'reineVue', 'Oui'], ['Non vue', 'reineVue', 'Non'], ['Œufs', 'oeufs', 'Oui']].map(([lib, cle, val]) =>
      h('button', { type: 'button', class: o[cle] === val ? 'puce active' : 'puce', 'aria-pressed': String(o[cle] === val),
        onclick: () => { o[cle] = o[cle] === val ? null : val; redessiner(); } }, lib))));
  redessiner();
  return h('div', { class: 'trois' }, h('div', { class: 'champ' }, reine), choix(o, 'couvain', 'Couvain', ['Faible', 'Normal', 'Fort']),
    choix(o, 'reserves', 'Réserves', ['Basses', 'Moyennes', 'Bonnes']), choix(o, 'humeur', 'Humeur', ['Calme', 'Nerveuse', 'Agressive']),
    choix(o, 'qualiteReine', 'Qualité de la reine', QUALITES_REINE), choix(o, 'sanitaire', 'État sanitaire', SANITAIRE), cadres(o));
}
// Cadres occupés par les abeilles : la force de la colonie s'en déduit (moins de 4 faible, 4 à 6 moyenne, plus de 6 forte).
function cadres(o) {
  const c = compteur(o, 'cadresAbeilles', 'Cadres d’abeilles'), et = h('small', { class: 'force-auto' });
  const maj = () => { const f = M.forceDepuisCadres(o.cadresAbeilles); et.textContent = f ? 'Force : ' + f : ''; };
  c.addEventListener('click', () => setTimeout(maj, 0)); c.addEventListener('input', maj); maj();
  return h('div', { class: 'champ-large' }, c, et);
}
const CHAMPS = ['reineVue', 'oeufs', 'couvain', 'reserves', 'humeur', 'qualiteReine', 'sanitaire', 'cadresAbeilles'];

function choisirRucher() {
  const faites = faitesAujourdhui();
  return [h('h1', {}, 'Quel rucher visiter ?'), ...ruchersTries().map(r => { const l = ruchesDe(r.id), n = l.filter(x => faites.has(x.id)).length;
      return l.length ? h('a', { class: 'ligne', href: '#/tournee/' + r.id }, h('b', { class: 'numero' }, l.length), h('span', {}, h('strong', {}, r.nom), h('small', {}, `${n} visitée(s) aujourd’hui`))) : null; }),
    h('p', { class: 'discret' }, 'Ruche par ruche : un geste ou une phrase par ruche, puis « Valider ».')];
}

const etiquette = (b, t) => { b.setAttribute('aria-label', t); b.title = t; return b; };
function enTete(id, ids, faites) {
  const n = ids.filter(r => faites.has(r.id)).length;
  return [h('div', { class: 'tete-tour' }, h('b', {}, M.rucher(id)), h('span', {}, `${n} / ${ids.length} visitées`),
      etiquette(bouton('☰', () => { tour.liste = !tour.liste; tour.lot = false; aller(location.hash); }, 'petit icone'), 'Liste des ruches'),
      etiquette(bouton(tour.lot ? '←' : '👥', () => { tour.lot = !tour.lot; tour.liste = false; aller(location.hash); }, 'petit icone'), tour.lot ? 'Ruche par ruche' : 'Mode lot')),
    h('div', { class: 'progres' }, h('i', { style: `width:${100 * n / Math.max(1, ids.length)}%` })),
    h('p', { class: 'discret aide-tour' }, tour.lot ? '← retour ruche par ruche' : tour.liste ? '' : '☰ liste des ruches · 👥 mode lot')];
}

function ecranListe(id, ids, faites) {
  return [...enTete(id, ids, faites), h('h2', {}, 'Choisir une ruche'), ...ids.map(r => h('button', { type: 'button', class: 'ligne bouton-ligne', onclick: () => {
    tour.force = r.id; tour.nForce = faites.size; tour.liste = false; aller(location.hash); } },
    h('b', { class: 'numero' }, r.numero), h('span', {}, h('strong', {}, faites.has(r.id) ? '✔ visitée aujourd’hui' : tour.passees.has(r.id) ? '⏭ passée' : '○ à visiter'), h('small', {}, r.statut || '')))),
    ids.length === 0 && h('p', {}, 'Aucune ruche active dans ce rucher.')];
}

function ecranLot(id, ids, faites) {
  const sel = tour.selection, n = ids.filter(r => sel.has(r.id)).length;
  const maj = () => aller(location.hash);
  return [...enTete(id, ids, faites), h('h2', {}, 'Mode lot'), h('p', { class: 'discret' }, 'Cochez les ruches concernées, puis choisissez l’action.'),
    h('div', { class: 'deux' }, bouton('Tout cocher', () => { ids.forEach(r => sel.add(r.id)); maj(); }, 'petit'), bouton('Tout décocher', () => { sel.clear(); maj(); }, 'petit')),
    bouton('Cocher les non visitées aujourd’hui', () => { sel.clear(); ids.filter(r => !faites.has(r.id)).forEach(r => sel.add(r.id)); maj(); }, 'petit'),
    ...ids.map(r => h('label', { class: 'case' }, h('input', { type: 'checkbox', checked: sel.has(r.id), 'aria-label': 'Ruche ' + r.numero, onchange: ev => { ev.target.checked ? sel.add(r.id) : sel.delete(r.id); maj(); } }),
      h('span', {}, `Ruche ${r.numero}`, h('small', { class: 'discret' }, ` · ${r.statut || ''}${faites.has(r.id) ? ' · ✔ visitée' : ''}`)))),
    h('section', { class: 'carte' }, h('h2', {}, `Pour les ${n} ruche(s) cochée(s)`),
      bouton('💊 Soin / nourrissement', () => { if (!n) throw new Error('Cochez au moins une ruche.'); delete brouillons.traitement;
        const b = brouillon('traitement', null, { categorie: 'Sanitaire' }); b.ruches = ids.filter(r => sel.has(r.id)).map(r => r.id); b.rucherId = id; aller('#/traitement'); }),
      bouton('👁 Contrôle extérieur des ruches cochées', async () => { if (!n) throw new Error('Cochez au moins une ruche.');
        const k = await M.enregistrerControle({ rucheIds: ids.filter(r => sel.has(r.id)).map(r => r.id) }); toast(`Contrôle extérieur : ${k} ruche(s)`); maj(); }),
      bouton('🚚 Déplacer les ruches cochées', () => { if (!n) throw new Error('Cochez au moins une ruche.'); dep.ruches = new Set(ids.filter(r => sel.has(r.id)).map(r => r.id)); dep.source = id; aller('#/deplacer'); }),
      h('h2', {}, 'Même constat pour toutes'), choixRapides(tour.commun),
      bouton(`✔ Enregistrer une visite pour ${n} ruche(s)`, async () => {
        if (!n) throw new Error('Cochez au moins une ruche.');
        if (!CHAMPS.some(k => tour.commun[k])) throw new Error('Touchez au moins un choix.');
        for (const r of ids.filter(r => sel.has(r.id))) await M.enregistrerVisite({ date: M.aujourdhui(), rucheId: r.id, ajouts: {}, ...Object.fromEntries(CHAMPS.filter(k => tour.commun[k]).map(k => [k, tour.commun[k]])) });
        tour.commun = {}; toast(`${n} visite(s) enregistrée(s)`); maj(); }, 'principal'))];
}

function ecranRuche(id, ids, faites, cur) {
  const b = brouillon('visite', cur.id), q = M.reineDe(cur.id), j = cur.derniereVisite ? Math.floor((Date.now() - Date.parse(cur.derniereVisite)) / 864e5) : null;
  const alerte = M.alertesPoids(id).find(a => a.ruche.id === cur.id);
  const idx = ids.findIndex(r => r.id === cur.id) + 1, ici = [...PL.tachesPourRuche(cur.id), ...PL.tachesPourRucher(id)];
  const extra = (cle, lib) => h('button', { type: 'button', class: tour.extra.has(cle) ? 'puce active' : 'puce', onclick: () => { tour.extra.has(cle) ? tour.extra.delete(cle) : tour.extra.add(cle); aller(location.hash); } }, lib);
  return [...enTete(id, ids, faites),
    h('div', { class: 'grosnum' }, h('span', {}, `Ruche ${cur.numero}`), alerte && h('em', {}, `⚠️ ${alerte.e.kg} kg`)),
    h('p', { class: 'discret' }, `${idx}ᵉ sur ${ids.length} · ${j == null ? 'jamais visitée' : j === 0 ? 'visitée aujourd’hui' : `dernière visite il y a ${j} j`}${q ? ` · reine ${q.annee || '?'} ${q.couleur || ''}` : ''}`),
    faites.has(cur.id) && h('p', { class: 'alerte' }, 'Déjà visitée aujourd’hui : valider ajoutera une nouvelle visite.'),
    ici.length > 0 && h('section', { class: 'carte carte-ici' }, h('b', {}, '✅ À faire ici'), ...ici.map(t => ligneTache(t, { compact: true }))),
    choixRapides(b),
    h('div', { class: 'puces' }, extra('poids', '⚖️ Poids'), extra('note', '📝 Note'), extra('hausses', '🧱 Hausses'), extra('mesures', '🧪 Mesures')),
    tour.extra.has('mesures') && h('section', { class: 'carte' }, choix(b, 'douceur', 'Douceur (1 à 4)', DOUCEURS), choix(b, 'epargne', 'Sens de l’épargne (1 à 5)', [1, 2, 3, 4, 5]), choix(b, 'essaimage', 'A essaimé', ['Oui', 'Non']), lien('🔬 Pin test, varroa →', '#/mesure/' + cur.id, 'petit')),
    tour.extra.has('poids') && compteur(tour.poids, cur.id, 'Poids de la ruche (kg)', { pas: 0.5 }),
    tour.extra.has('note') && saisie(b, 'notes', 'Observations (dictée possible)', 'zone'),
    tour.extra.has('hausses') && compteur(b.ajouts, 'hausses', 'Hausses ajoutées (+) ou retirées (−)', { min: -50 }),
    lien('Tous les détails de la visite →', '#/visite/' + cur.id, 'petit'),
    h('div', { class: 'barre-tour' }, bouton('👁 Extérieur', async () => { await M.enregistrerControle({ rucheIds: [cur.id] }); tour.passees.add(cur.id); delete brouillons.visite; tour.force = null; toast('Contrôle extérieur noté'); aller(location.hash); }),
      bouton('⏭ Passer', () => { tour.passees.add(cur.id); delete brouillons.visite; tour.force = null; aller(location.hash); }),
      bouton('✔ Valider → suivante', async () => {
        const vide = !CHAMPS.some(k => b[k]) && !b.douceur && !b.epargne && !b.essaimage && !b.notes && !M.num(tour.poids[cur.id]) && !M.num(b.ajouts?.hausses);
        if (vide) throw new Error('Rien de saisi : touchez un choix, ou « Passer ».');
        if (M.num(tour.poids[cur.id])) await M.enregistrerPesee({ rucheId: cur.id, poids: tour.poids[cur.id], date: b.date });
        delete tour.poids[cur.id]; tour.extra.delete('poids'); tour.extra.delete('mesures'); tour.force = null;
        await validations.visite(); }, 'principal'))];
}

let suite = null;
// Ouvre directement une ruche dans la tournée de son rucher (lecture d'un QR code).
export function aRuche(rucheId) {
  const r = db.lire(rucheId);
  if (!r || !M.estActive(r) || !r.rucherId) return '#/ruche/' + rucheId;
  suite = rucheId; tour.lot = false; tour.liste = false;
  return '#/tournee/' + r.rucherId;
}
function tournee(id) {
  if (!id) return choisirRucher();
  if (tour.rucherId !== id) Object.assign(tour, { rucherId: id, passees: new Set(), force: null, lot: false, liste: false, selection: new Set(ruchesDe(id).map(r => r.id)), poids: {}, extra: new Set(), commun: {} });
  const ids = ruchesDe(id), faites = faitesAujourdhui();
  if (suite) { tour.force = suite; tour.nForce = faites.size; tour.lot = false; tour.liste = false; suite = null; }
  if (tour.force && tour.nForce !== faites.size && faites.has(tour.force)) tour.force = null;
  if (tour.lot) return ecranLot(id, ids, faites);
  if (tour.liste) return ecranListe(id, ids, faites);
  const reste = ids.filter(r => !faites.has(r.id) && !tour.passees.has(r.id));
  const cur = (tour.force && ids.find(r => r.id === tour.force)) || reste[0];
  if (cur) return ecranRuche(id, ids, faites, cur);
  const passees = ids.filter(r => !faites.has(r.id));
  return [...enTete(id, ids, faites), h('section', { class: 'carte' }, h('h2', {}, '✔ Tour terminé'), h('p', {}, `${ids.length - passees.length} ruche(s) visitée(s) sur ${ids.length}.`),
    passees.length > 0 && bouton(`Reprendre les ${passees.length} ruche(s) passée(s)`, () => { tour.passees.clear(); aller(location.hash); }, 'principal'),
    lien('Autre rucher', '#/tournee'), lien('Accueil', '#/'))];
}

function plus() {
  const g = (i, t, href) => h('a', { class: 'bouton', href }, h('span', { class: 'ico' }, i), t);
  return [h('h1', {}, 'Plus'), h('div', { class: 'gros' }, g('🐝', 'Essaim', '#/essaim'), g('🔁', 'Opérations', '#/operations'), g('📦', 'Stocks et cire', '#/stocks'),
    g('🧾', 'Factures et lots', '#/factures'), g('📊', 'Bilan', '#/bilan'), g('🚚', 'Déplacer des ruches', '#/deplacer'), g('📍', 'Ruchers', '#/ruchers'), g('✅', 'À planifier', '#/planifier'), g('👑', 'Reines', '#/reines'), g('🧬', 'Lignées des mères', '#/lignees'), g('🎯', 'Sélection de la saison', '#/selection'), g('📜', 'Pertes et causes', '#/pertes'), g('⚖️', 'Comparer', '#/comparer'), g('🧪', 'Testage et sélection', '#/testage'), g('🏷️', 'Étiquettes QR', '#/etiquettes'), g('📷', 'Scanner une ruche', '#/scanner'), g('📓', 'Notes', '#/journal'), g('📑', 'Documents officiels', '#/documents'), g('⚙️', 'Réglages', '#/reglages'))];
}

// ---- Déplacer des ruches (transhumance, hivernage, stockage…) ----
const dep = { ruches: new Set(), source: null, dest: null, nouveau: {}, motif: null, date: null };
function deplacer(id) {
  if (id && db.lire(id)) { dep.ruches = new Set([id]); dep.source = db.lire(id).rucherId; }
  dep.date ||= M.aujourdhui();
  const maj = () => aller('#/deplacer'), lesRuchers = ruchersTries();
  const sources = M.ruches().filter(r => M.estActive(r) && (!dep.source || r.rucherId === dep.source));
  const n = dep.ruches.size, nom = dep.dest ? M.rucher(dep.dest) : dep.nouveau.nom?.trim();
  return [h('h1', {}, 'Déplacer des ruches'), h('p', { class: 'discret' }, 'Transhumance, hivernage, stockage : une ligne datée est ajoutée à l’historique de chaque ruche.'),
    h('section', { class: 'carte' }, h('h2', {}, '1. Quelles ruches ?'),
      choix(dep, 'source', 'Rucher de départ', lesRuchers.map(r => [r.id, r.nom]), maj),
      h('div', { class: 'deux' }, bouton('Tout cocher', () => { sources.forEach(r => dep.ruches.add(r.id)); maj(); }, 'petit'), bouton('Tout décocher', () => { dep.ruches.clear(); maj(); }, 'petit')),
      ...sources.slice(0, 200).map(r => h('label', { class: 'case' }, h('input', { type: 'checkbox', checked: dep.ruches.has(r.id), 'aria-label': 'Ruche ' + r.numero,
        onchange: ev => { ev.target.checked ? dep.ruches.add(r.id) : dep.ruches.delete(r.id); maj(); } }), h('span', {}, `Ruche ${r.numero}`, h('small', { class: 'discret' }, ` · ${M.rucher(r.rucherId)}`)))),
      n > 0 && h('p', { class: 'discret' }, `${n} ruche(s) choisie(s) : ${[...dep.ruches].map(i => db.lire(i)?.numero).join(', ')}`)),
    h('section', { class: 'carte' }, h('h2', {}, '2. Où ?'), choix(dep, 'dest', 'Rucher d’arrivée', lesRuchers.map(r => [r.id, r.nom + (r.stockage ? ' (stockage)' : '')]), maj),
      !dep.dest && h('details', {}, h('summary', {}, '+ Nouveau rucher'), saisie(dep.nouveau, 'nom', 'Nom du rucher'), saisie(dep.nouveau, 'commune', 'Commune'),
        choix(dep.nouveau, 'stockage', 'Rucher de stockage ?', [[true, 'Oui'], [false, 'Non']]))),
    h('section', { class: 'carte' }, h('h2', {}, '3. Pourquoi, quand ?'), choix(dep, 'motif', 'Motif', M.MOTIFS_DEPLACEMENT), saisie(dep, 'date', 'Date', 'date')),
    bouton(`✔ Déplacer ${n} ruche(s)${nom ? ' vers ' + nom : ''}`, async () => {
      let dest = dep.dest;
      if (!dest && dep.nouveau.nom?.trim()) { const r = { type: 'rucher', id: db.uid(), nom: dep.nouveau.nom.trim(), commune: dep.nouveau.commune || '', stockage: !!dep.nouveau.stockage }; await db.sauver(r); dest = r.id; }
      const k = await M.deplacer({ ruches: [...dep.ruches], rucherId: dest, date: dep.date, motif: dep.motif });
      toast(`${k} ruche(s) déplacée(s)`); Object.assign(dep, { ruches: new Set(), source: null, dest: null, nouveau: {}, motif: null, date: null }); aller('#/ruches'); }, 'principal')];
}
// Appelée par la voix : « déplace les ruches 5 et 6 vers Noyers ». On prépare l'écran, la validation reste un geste volontaire.
const sansAccent = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function preparerDeplacement(numeros, nomRucher) {
  const ruches = numeros.map(n => M.rucheParNumero(n) || (() => { throw new Error(`Ruche ${n} introuvable.`); })());
  const cible = ruchersTries().find(r => sansAccent(r.nom).includes(sansAccent(nomRucher)) || sansAccent(nomRucher).includes(sansAccent(r.nom)));
  if (!cible) throw new Error(`Rucher « ${nomRucher} » introuvable.`);
  Object.assign(dep, { ruches: new Set(ruches.map(r => r.id)), source: null, dest: cible.id, date: M.aujourdhui() });
  aller('#/deplacer');
  return `Déplacement vers ${cible.nom} : touchez « Déplacer » pour confirmer`;
}
export const routesRucher = { tournee, plus, deplacer };

// Pour la voix : « contrôle extérieur » passe à la ruche suivante du tour.
export const marquerPassee = rucheId => { tour.passees.add(rucheId); tour.force = null; };
