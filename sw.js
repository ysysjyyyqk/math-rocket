/* ==========================================================================
   sw.js — 算术小飞船 PWA 离线缓存 Service Worker
   策略：核心静态资源预缓存 + 联网优先更新（断网回退缓存），/api/* 走纯网络不缓存
   ========================================================================== */

const CACHE_NAME = 'math-rocket-static-v20261231c';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/styles.css?v=20261231c',
  '/math-engine.js?v=20261231c',
  '/treasure-vault.js?v=20261231c',
  '/star-map.js?v=20261231c',
  '/svg-helpers.js?v=20261231c',
  '/exam-svg.js?v=20261231c',
  '/exam-engine.js?v=20261231c',
  '/coach-stage.js?v=20261231c',
  '/comprehensive-hub.js?v=20261231c',
  '/reminder.js?v=20261231c',
  '/api-client.js?v=20261231c',
  '/learn-hub.js?v=20261231c',
  '/app.js?v=20261231c',
  '/assets/map/galaxy_map_portrait.webp',
  '/assets/map/chest_pink.webp',
  '/assets/map/chest_mint.webp',
  '/assets/map/chest_peach.webp',
  '/assets/map/chest_violet.webp',
  '/assets/map/chest_gold.webp',
  '/assets/map/rocket_3d.webp',
  '/manifest.json',
  '/icon.svg',
  '/icon-180.png',
  '/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Network-First：在线永远拿到最新版本，高铁/无网环境立即回退缓存
  event.respondWith(
    fetch(request)
      .then((resp) => {
        if (resp && resp.ok && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') return caches.match('/index.html');
          return caches.match(url.pathname);
        })
      )
  );
});
