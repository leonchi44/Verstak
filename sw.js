// Офлайн: сначала сеть, без сети — сохранённая копия. Большие файлы распознавания рук качаются один раз.
const C = 'airloom-1', V = 'verstak-vision-1'; // те же файлы рук, что были у «Верстака»: заново не качаем
const CORE = ["./", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "fonts/onest-cyrillic-0.woff2", "fonts/onest-latin-1.woff2", "fonts/onest.css", "fonts/unbounded-latin.woff2", "js/audio.js", "js/decks.js", "js/eyes.js", "js/hands-worker.js", "js/hands.js", "js/instruments.js", "js/main.js", "js/track-worker.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => /^(verstak|airloom)-/.test(n) && n !== C && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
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
