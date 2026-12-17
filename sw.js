// Orbit service worker: works offline after the first visit.
// App files: network first (new deploys show up at once), cache as fallback.
// CDN files (Three.js, fonts): cache first, they are versioned and never change.
importScripts('./reminder-core.js');

const VERSION = 'orbit-v4';
const APP_CACHE = `${VERSION}-app`;
const CDN_CACHE = `${VERSION}-cdn`;

const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './scene.js',
  './reminder-core.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
];

const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open(CDN_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(APP_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      }),
  );
});

// ---------- Reminders ----------
// The server only sends a wake-up; the text is written here from the tasks on this device.
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch { /* plain or empty payload */ }
    // Prefer the text written from this device's own tasks; the server's text is only a fallback.
    let tasks = null;
    try { tasks = await self.OrbitReminder.idbGet('pending'); } catch { /* no local data */ }
    const msg = Array.isArray(tasks) ? self.OrbitReminder.compose(tasks, new Date()) : { title: data.title || 'Orbit', body: data.body || 'Buka Orbit untuk melihat tugasmu.' };
    tasks = Array.isArray(tasks) ? tasks : [];
    await self.registration.showNotification(msg.title, {
      body: msg.body,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      tag: 'orbit-reminder',
      data: { url: './' },
    });
    try {
      if (tasks.length) await self.navigator.setAppBadge?.(tasks.length);
      else await self.navigator.clearAppBadge?.();
    } catch { /* badging unsupported */ }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((w) => w.url.startsWith(self.registration.scope));
    if (open) return open.focus();
    return self.clients.openWindow(url);
  })());
});
