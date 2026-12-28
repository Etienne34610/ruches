// QR codes des ruches : étiquettes à imprimer, ouverture directe d'une ruche, scanner intégré.
import * as db from './db.js';
import * as M from './model.js';
import qrcode from './qr.js';
import { h, toast, bouton, lien, saisie } from './ui.js';
import { aller } from './views.js';
import { aRuche } from './vues-rucher.js';

const base = () => location.origin + location.pathname;
export const adresse = numero => `${base()}#/qr/${encodeURIComponent(numero)}`;
export function svgQr(texte) {
  const q = qrcode(0, 'M'); q.addData(texte); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
const ruchersTries = () => db.liste('rucher').sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

const sel = { rucher: null, grandes: false };
function etiquettes(id) {
  const rucher = id || sel.rucher || ruchersTries()[0]?.id, l = M.ruches().filter(r => M.estActive(r) && (!rucher || r.rucherId === rucher));
  return [h('div', { class: 'sans-impression' }, h('h1', {}, 'Étiquettes QR'), h('p', { class: 'discret' }, 'Une étiquette par ruche : en la scannant avec l’appareil photo du téléphone, l’application ouvre cette ruche. Imprimez sur papier autocollant ou plastifiez.'),
      h('div', { class: 'puces' }, ruchersTries().map(r => h('button', { type: 'button', class: r.id === rucher ? 'puce active' : 'puce', onclick: () => { sel.rucher = r.id; aller('#/etiquettes/' + r.id); } }, r.nom))),
      h('p', { class: 'discret' }, `${l.length} étiquette(s). Les QR pointent vers ${base()} : si l’adresse de l’application change, il faudra les réimprimer.`),
      bouton('🖨️ Imprimer / enregistrer en PDF', () => window.print(), 'principal')),
    h('div', { class: 'etiquettes' }, l.map(r => { const e = h('div', { class: 'etiquette' }); e.innerHTML = svgQr(adresse(r.numero)); e.append(h('b', {}, 'Ruche ' + r.numero), h('small', {}, M.rucher(r.rucherId))); return e; }))];
}

// Adresse lue dans un QR code ou à l'appareil photo.
function qr(numero) {
  const n = decodeURIComponent(numero || ''), r = M.rucheParNumero(n);
  if (!r) return [h('h1', {}, 'Ruche introuvable'), h('p', {}, `Aucune ruche numéro ${n}.`), lien('Accueil', '#/')];
  location.replace(aRuche(r.id));
  return [h('p', {}, 'Ouverture de la ruche ' + n + '…')];
}

let flux = null;
const arreter = () => { flux?.getTracks().forEach(t => t.stop()); flux = null; };
addEventListener('hashchange', () => { if (!location.hash.startsWith('#/scanner')) arreter(); });
function scanner() {
  const saisieN = { n: '' }, video = h('video', { playsinline: true, muted: true, class: 'camera' }), msg = h('p', { class: 'discret' });
  const ouvrirNumero = n => { const r = M.rucheParNumero(String(n).trim()); if (!r) throw new Error(`Ruche ${n} introuvable.`); arreter(); location.hash = aRuche(r.id); };
  const demarrer = async () => {
    if (!('BarcodeDetector' in window)) { msg.textContent = 'Ce navigateur ne lit pas les QR dans l’application. Utilisez l’appareil photo du téléphone : il ouvrira directement la ruche. Ou tapez le numéro ci-dessous.'; return; }
    try {
      flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); video.srcObject = flux; await video.play();
      const det = new BarcodeDetector({ formats: ['qr_code'] }); msg.textContent = 'Visez le QR code de la ruche.';
      const boucle = async () => { if (!flux) return; try { const r = await det.detect(video); const t = r[0]?.rawValue || ''; const i = t.indexOf('#/qr/');
        if (i >= 0) { const num = decodeURIComponent(t.slice(i + 5)); arreter(); return ouvrirNumero(num); } } catch { /* image pas prête */ } setTimeout(boucle, 300); };
      boucle();
    } catch (e) { msg.textContent = 'Caméra indisponible : ' + e.message; }
  };
  setTimeout(demarrer, 0);
  return [h('h1', {}, 'Scanner une ruche'), video, msg, saisie(saisieN, 'n', 'Ou numéro de la ruche'), bouton('Ouvrir', () => ouvrirNumero(saisieN.n), 'principal'), lien('Imprimer les étiquettes QR', '#/etiquettes')];
}
export const routesQr = { etiquettes, qr, scanner };
