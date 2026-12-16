// Offline support for the arcade.
// Strategy: network first (so a new deploy shows up on the next load), falling back to the
// cached copy when offline or when the network takes longer than 4 s. Every successful
// response refreshes the cache, so the offline copy is never older than the last online visit.
const CACHE = 'arcade-v1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'icons/apple-touch-180.png', 'icons/favicon-32.png',
  'games/artillery.html', 'games/chain-reaction.html', 'games/deckbuilder.html',
  'games/gravity-well.html', 'games/hex-defense.html', 'games/lantern.html',
  'games/merchants-ledger.html', 'games/sand.html', 'games/word-ladder.html'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(req).then(res => {
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    });
    net.catch(() => {}); // avoid an unhandled rejection when the cache answers first
    const timeout = new Promise(r => setTimeout(r, 4000));
    try {
      const res = await Promise.race([net, timeout]);
      if (res) return res;
    } catch (err) { /* offline: fall through to the cache */ }
    const hit = await cache.match(req, { ignoreSearch: true }) ||
      (req.mode === 'navigate' ? await cache.match('index.html') : null);
    if (hit) return hit;
    return net; // nothing cached: wait for the network after all (or fail as the browser would)
  })());
});
