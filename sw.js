// Офлайн: сначала сеть (чтобы обновления приходили сразу), без сети — сохранённая копия.
// Большие файлы AR (vision/) сохраняются при первом включении камеры и дальше берутся из копии.
const C = 'verstak-1', V = 'verstak-vision-1';
const CORE = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'fonts/onest.css', 'js/main.js', 'js/parts.js', 'js/sim.js', 'js/sketch.js', 'js/examples.js', 'js/ar.js', 'vendor/three.module.js', 'vendor/controls/OrbitControls.js', 'vendor/environments/RoomEnvironment.js', 'vendor/geometries/RoundedBoxGeometry.js', 'fonts/onest-cyrillic-0.woff2', 'fonts/onest-latin-1.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('verstak-') && n !== C && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const big = u.pathname.includes('/vision/');
  e.respondWith((async () => {
    const c = await caches.open(big ? V : C);
    if (big) { const m = await c.match(e.request); if (m) return m; }
    try { const r = await fetch(e.request, big ? {} : { cache: 'no-cache' }); if (r.status === 200) { const k = r.clone(); e.waitUntil(c.put(e.request, k).catch(() => { })); } return r; }
    catch (x) { const m = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./')); if (m) return m; throw x; }
  })());
});
