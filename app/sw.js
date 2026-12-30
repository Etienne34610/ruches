// Hors ligne : tous les fichiers de l'application sont gardés sur l'appareil.
// Après toute modification du code, augmenter le numéro de version.
const VERSION = 'rucher-v19';
const FICHIERS = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png',
  'app.js', 'db.js', 'model.js', 'parser.js', 'voice.js', 'sync.js', 'ui.js', 'views.js', 'assistant.js', 'miel.js', 'vues-miel.js', 'factures.js', 'vues-factures.js', 'vues-journaux.js', 'vues-courbes.js','vues-rucher.js','documents.js','vues-documents.js', 'pilotage.js', 'plans.js', 'kpi.js', 'testage.js', 'vues-testage.js', 'qr.js', 'reines.js', 'graph.js', 'lignees.js', 'vues-identite.js', 'vues-lignees.js', 'selection.js', 'vues-selection.js', 'vues-historique.js', 'vues-reines.js', 'vues-qr.js', 'vues-plans.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
