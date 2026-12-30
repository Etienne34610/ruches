import * as db from './db.js';
import * as S from './sync.js';
import * as V from './voice.js';
import { routes } from './views.js';
import { routesMiel } from './vues-miel.js';
import { routesFactures } from './vues-factures.js';
import { routesJournaux } from './vues-journaux.js';
import { routesCourbes } from './vues-courbes.js';
import { routesRucher } from './vues-rucher.js';
import { routesDocuments } from './vues-documents.js';
import { routesPlans } from './vues-plans.js';
import { routesTestage } from './vues-testage.js';
import { routesQr } from './vues-qr.js';
import { routesReines } from './vues-reines.js';
import { routesLignees } from './vues-lignees.js';
import { routesSelection } from './vues-selection.js';
import { routesHistorique } from './vues-historique.js';
import { executer } from './assistant.js';
import { h, toast } from './ui.js';

const ecran = document.getElementById('ecran');
// Barre de navigation : en bas sur téléphone, à gauche sur PC (les entrées « pc » n'y apparaissent que sur grand écran).
const NAV = [['#/', '🏠', 'Accueil', ['']], ['#/ruches', '🐝', 'Ruches', ['ruches', 'ruche', 'editer', 'tournee', 'deplacer']],
  ['#/journaux', '🗂️', 'Journaux', ['journaux', 'corriger', 'courbes', 'pesee']], ['#/miel', '🍯', 'Miel et ventes', ['miel', 'vente', 'pot', 'inventaire']], ['#/factures', '🧾', 'Factures et lots', ['factures', 'facture-nouvelle', 'facture', 'lots', 'lot', 'lot-nouveau', 'magasins', 'entreprise'], 1],
  ['#/stocks', '📦', 'Stocks et cire', ['stocks'], 1], ['#/documents', '📑', 'Documents officiels', ['documents', 'doc'], 1], ['#/plus', '⋯', 'Plus', ['plus', 'planifier', 'taches', 'plan', 'plan-nouveau', 'modeles', 'testage', 'mesure', 'etiquettes', 'scanner', 'reines', 'fiche-reine', 'reine-nouvelle', 'modifier-reine', 'lignees', 'selection', 'comparer', 'pertes']], ['#/reglages', '⚙️', 'Réglages', ['reglages', 'calendrier'], 1]];
const nav = document.getElementById('nav');
nav.append(...NAV.map(([href, ico, lib, , pc]) => h('a', { href, class: pc ? 'pc' : '' }, h('b', {}, ico), lib)));
function marquerNav(nom) {
  const mobile = NAV.findIndex(x => !x[4] && x[3].includes(nom)), pc = NAV.findIndex(x => x[3].includes(nom));
  const m = mobile >= 0 ? mobile : NAV.findIndex(x => x[0] === '#/plus');
  [...nav.children].forEach((a, i) => { a.classList.toggle('a', i === m); a.classList.toggle('apc', i === (pc >= 0 ? pc : m)); });
}
Object.assign(routes, routesMiel, routesFactures, routesJournaux, routesCourbes, routesRucher, routesDocuments, routesPlans, routesTestage, routesQr, routesReines, routesLignees, routesSelection, routesHistorique);
// Bouton Retour : revient à l'écran précédent de l'application, sinon à l'écran « parent » (liste des ruches depuis une fiche, etc.).
const pile = [], retour = document.getElementById('retour'); let enRetour = false;
const parent = h0 => { const [, nom = '', id] = h0.split('/'); return ({ ruche: '#/ruches', 'fiche-reine': '#/reines', lignees: '#/lignees', historique: '#/ruche/' + id, 'fin-colonie': '#/ruche/' + id, tournee: '#/ruchers' })[nom] || (nom === 'ruches' || nom === '' ? '#/' : '#/plus'); };
function suivrePile() {
  const hh = location.hash || '#/';
  if ((!enRetour || !pile.length) && pile.at(-1) !== hh) pile.push(hh); enRetour = false; if (pile.length > 40) pile.shift();
  retour.hidden = hh === '#/' || hh === '#';
}
retour.onclick = () => { const hh = location.hash || '#/'; pile.pop(); const cible = pile.length ? pile.at(-1) : parent(hh); enRetour = true; if (cible === location.hash) { enRetour = false; dispatchEvent(new Event('hashchange')); } else location.hash = cible; };
let tour = 0, dernier = '';
async function afficher() {
  const n = ++tour, [, nom = '', id] = location.hash.split('/');
  const y = location.hash === dernier ? scrollY : 0;
  try {
    const c = await (routes[nom] || routes[''])(id);
    if (n !== tour) return;
    ecran.replaceChildren(...[c].flat(9).filter(Boolean));
    dernier = location.hash; scrollTo(0, y); marquerNav(nom);
  } catch (e) { console.error(e); ecran.replaceChildren(h('p', { class: 'alerte' }, 'Erreur : ' + e.message)); }
}

const micro = document.getElementById('micro'), etat = document.getElementById('etat'), texte = document.getElementById('texte');
let file = Promise.resolve();
const traiter = p => file = file.then(() => executer(p));  // les phrases sont traitées dans l'ordre
micro.onclick = () => V.ecoute() ? V.arreter() : V.demarrer({
  phrase: p => { etat.textContent = '« ' + p.trim() + ' »'; traiter(p); },
  etat: (on, msg) => { micro.classList.toggle('actif', on); micro.setAttribute('aria-pressed', on); if (msg !== undefined || !on) etat.textContent = msg || ''; } });
document.getElementById('dictee').onsubmit = e => { e.preventDefault(); const p = texte.value; texte.value = ''; if (p.trim()) traiter(p); };

async function synchro() {
  try { const r = await S.synchroniser(); if (r?.recus && !/\/(visite|recolte|traitement|reine|essaim|editer|reglages|vente|pot|inventaire|comptes|lot|magasins|entreprise|facture-nouvelle|corriger|pesee|calendrier|plan|modeles|planifier|mesure|scanner|reine-nouvelle|modifier-reine|fin-colonie|comparer)/.test(location.hash)) afficher(); }
  catch (e) { console.warn(e); etat.textContent = 'Synchronisation en échec (voir Réglages)'; }
}
let attente;
addEventListener('donnees-modifiees', () => { clearTimeout(attente); attente = setTimeout(synchro, 4000); });
addEventListener('online', synchro);
addEventListener('visibilitychange', () => { if (!document.hidden) synchro(); });
setInterval(synchro, 5 * 60000);
const reseau = () => document.getElementById('reseau').textContent = navigator.onLine ? 'En ligne' : 'Hors ligne';
addEventListener('online', reseau); addEventListener('offline', reseau); reseau();

addEventListener('hashchange', () => { suivrePile(); afficher(); });
db.ouvrir().then(async () => { suivrePile(); await afficher(); synchro(); document.body.dataset.pret = '1'; })
  .catch(e => toast('Base locale inaccessible : ' + e.message, true));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(reg => addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); })).catch(console.warn);
