// Service worker: deja la app utilizable sin conexión.
// Estrategia: red primero para la página (así llegan las versiones nuevas) y caché primero
// para el resto, que lleva huella en el nombre o cambia poco (datos del léxico).
const CACHE = 'crucigramix-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // El servicio de resueltos compartidos (deploy/nas/api) siempre a la red, sin caché.
  if (new URL(req.url).pathname.includes('/api/')) return;
  const guardar = (res) => {
    if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
    return res;
  };
  // Los índices de las colecciones cambian al añadir crucigramas o sumsudokus: red primero.
  const ruta = new URL(req.url).pathname;
  if (req.mode === 'navigate' || ruta.endsWith('/coleccion/indice.json') || ruta.endsWith('/sumas/indice.json')) {
    e.respondWith(fetch(req).then(guardar).catch(() => caches.match(req).then((r) => r ?? caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req).then((r) => r ?? fetch(req).then(guardar)));
});
