// Keep an offline copy of the portal shell and the last successfully read
// public data. No search terms, media, range responses or secrets are cached.
const PREFIX='signal-portal-';
// Bump the cache version on vendor changes. Data and portal modules still
// prefer a fresh network response on every visit.
const CACHE=PREFIX+'2026-12-12-v3';
const shell=[
  '/', '/signal.svg','/icon-192.png','/icon-512.png','/icon-maskable.png','/manifest.webmanifest',
  '/style.css','/ambient.css','/player.css','/studio.css','/feed.css','/markets.css',
  '/head.js','/boot.js','/player.js','/app.js','/ui.js','/ambient.js','/archive.js',
  '/tools.js','/feed.js','/markets.js','/studio.js','/globe.js','/land.js',
  '/vendor/markdown-it.min.js','/vendor/purify.min.js','/vendor/lightweight-charts.js',
  '/art/aurora-noel.jpg','/assets/img/aurora.webp','/assets/img/chars/seed-full.webp',
  '/assets/img/chars/deepseek-full.webp',
];
const libraries=['/vendor/three/three.module.min.js','/vendor/three/three.core.min.js'];

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(shell);
  // The globe has a fully interactive offline projection. No need to compete
  // with its first paint by prefetching a second copy of both Three.js modules.
  await Promise.allSettled(['/api/data','/api/archive'].map(path=>cache.add(path)));
  await self.skipWaiting();
})()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const old=(await caches.keys()).filter(k=>k.startsWith(PREFIX) && k!==CACHE);
  await Promise.all(old.map(k=>caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('fetch',event=>{
  const req=event.request, url=new URL(req.url);
  if (req.method!=='GET' || url.origin!==location.origin || req.headers.has('Range') || url.search) return;
  const path=url.pathname;
  const snapshot=path==='/api/data' || path==='/api/archive' ||
    /^\/api\/archive\/(news|repos|week|month)\/[\dW-]+$/.test(path);
  if (!snapshot && !shell.includes(path) && !libraries.includes(path)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if (path.startsWith('/vendor/')) {
      const library=await cache.match(path);
      if (library) return library;
    }
    try {
      const response=await fetch(req);
      if (response.ok) {
        const copy=response.clone();
        event.waitUntil((async()=>{
          await cache.put(path,copy);
          if (path.startsWith('/api/archive/')) {
            const archived=(await cache.keys()).filter(r=>new URL(r.url).pathname.startsWith('/api/archive/'));
            await Promise.all(archived.slice(0,-20).map(r=>cache.delete(r)));
          }
        })().catch(()=>{}));
      }
      if (response.status<500) return response;
    } catch { /* Network unavailable. */ }
    const saved=await cache.match(path);
    if (!saved) return new Response('离线时没有本页缓存。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    if (!snapshot) return saved;
    return new Response(saved.body,{headers:{'Content-Type':'application/json; charset=utf-8','X-Signal-Offline':'1'}});
  })());
});
