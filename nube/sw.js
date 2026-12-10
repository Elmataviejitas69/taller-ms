// Guarda la app en el teléfono para que abra sin internet (y sin la laptop encendida).
// Solo guarda los archivos de la app; los datos viven en IndexedDB y nunca pasan por aquí.
const CACHE = 'taller-nube-v11';
const ARCHIVOS = ['index.html', 'config.js', 'local.js', 'taller.js', 'ajustes.js', 'particulares.js', 'compras.js', 'excel.js', 'facturas-xml.js', 'nube.js', 'nube.css', 'manifest.webmanifest',
  '../estilos.css', '../icono.svg', '../formato/diagrama.png'];
const esDeLaApp = (url) => ARCHIVOS.some((a) => url.pathname.endsWith(a.replace('../', '/'))) || url.pathname.endsWith('/nube/');

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Abre al instante con la copia guardada y, por detrás, baja la versión nueva (se ve la próxima vez que se abra).
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !esDeLaApp(url)) return; // Supabase, Google y fotos: nunca se guardan aquí
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const guardada = await c.match(e.request, { ignoreSearch: true });
    const red = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (guardada) { e.waitUntil(red.catch(() => {})); return guardada; }
    return red.catch(async () => (await c.match('index.html')) || Response.error());
  }));
});
