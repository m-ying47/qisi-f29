const CACHE = 'qisi-app-v7';
const SHELL = ['/app/', '/app/manifest.webmanifest', '/app/icons/icon-192.png',
               '/app/icons/icon-512.png', '/app/icons/icon-180.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('qisi-app-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate' && url.pathname.startsWith('/app/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res.ok) await cache.put('/app/', res.clone()).catch(() => {});
        return res;
      } catch {
        return (await cache.match('/app/')) || Response.error();
      }
    })());
  } else if (url.pathname.startsWith('/app/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && url.pathname.startsWith('/app/assets/')) {
        await cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    })());
  }
});
