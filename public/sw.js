// Wolke: App-Hülle zwischenspeichern, Daten nie.
const STAND = 'wolke-v2';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== STAND) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/^\/(dav|api|vorschau)\b/.test(u.pathname)) return;
  // Seite: erst Netz, sonst Zwischenspeicher (offline zeigt die Hülle)
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(STAND).then(x => x.put('/', c)); return r; }).catch(() => caches.match('/')));
    return;
  }
  // Versionierte Dateien und Bibliotheken: Zwischenspeicher zuerst
  if (u.search.includes('v=') || u.pathname.startsWith('/lib/') || u.pathname.startsWith('/icons/')) {
    e.respondWith(caches.open(STAND).then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  }
});
