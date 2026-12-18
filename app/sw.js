// Hors ligne : tous les fichiers de l'application sont gardés sur l'appareil.
// Après toute modification du code, augmenter le numéro de version.
const VERSION = 'rucher-v5';
const FICHIERS = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icone-192.png', 'icons/icone-512.png',
  'js/app.js', 'js/db.js', 'js/model.js', 'js/parser.js', 'js/voice.js', 'js/sync.js', 'js/ui.js', 'js/views.js', 'js/assistant.js', 'js/miel.js', 'js/vues-miel.js', 'js/factures.js', 'js/vues-factures.js', 'js/vues-journaux.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
