/* Service Worker for أذكار وسبحة المسلم (Azkar Al Muslim) */
const CACHE_NAME = 'azkar-muslim-v13';
const FONT_CACHE = 'azkar-fonts-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './js/praytimes.js',
  './js/db.js',
  './js/prayer.js',
  './js/progress.js',
  './js/share.js',
  './js/live.js',
  './js/feedback.js',
  './js/sounds.js',
  './js/push.js',
  './js/settings.js',
  './adhan/list.json'
];

// Install: Cache all core application assets immediately
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Use map with individual catches so one failed optional path doesn't break installation
      return Promise.all(
        CORE_ASSETS.map((url) =>
          cache.add(url).catch((err) => {
            console.warn(`[SW] Pre-caching skipped for ${url}:`, err);
          })
        )
      );
    })
  );
});

// Activate: Take control immediately and purge older caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME && key !== FONT_CACHE && !key.startsWith('azkar-adhan')) {
              console.log('[SW] Deleting old cache:', key);
              return caches.delete(key);
            }
          })
        );
      })
    ])
  );
});

// Fetch: Serve from cache offline, revalidate in background when online
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Only handle GET requests with http/https schemes
  if (req.method !== 'GET' || !req.url.startsWith('http')) {
    return;
  }

  // 1. Google Fonts stylesheets & woff2 font files
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then((cache) => {
        return cache.match(req).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          return fetch(req)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                cache.put(req, networkResponse.clone());
              }
              return networkResponse;
            })
            .catch(() => {
              // If completely offline and font isn't cached yet, fallback safely
              return cachedResponse || new Response('', { status: 408 });
            });
        });
      })
    );
    return;
  }

  // 1b. Adhan audio files: cache-first in their own cache (downloaded on demand)
  if (url.origin === self.location.origin && /\/adhan\/[^/]+\.(mp3|m4a|aac|ogg|wav)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open('azkar-adhan-v1').then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }))
      )
    );
    return;
  }

  // 2. Navigation requests (Opening the web app in browser)
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match(req).then((cached) => {
        // Fetch from network to keep cache updated in the background
        const networkFetch = fetch(req)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.ok) {
              caches.open(CACHE_NAME).then((cache) => cache.put(req, networkResponse.clone()));
            }
            return networkResponse;
          })
          .catch(() => {
            // Offline fallback to index.html or cached page
            return cached || caches.match('./index.html').then((r) => r || caches.match('./'));
          });

        // If we have a cached version, return it immediately for instant offline load!
        return cached || networkFetch;
      })
    );
    return;
  }

  // 3. Static local assets (icons, manifest, scripts)
  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      if (cachedResponse) {
        // Return cached asset and update in background if online
        fetch(req)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.ok) {
              caches.open(CACHE_NAME).then((cache) => cache.put(req, networkResponse));
            }
          })
          .catch(() => {});
        return cachedResponse;
      }

      // If not in cache, fetch from network and store
      return fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          // Fallback if offline
          return caches.match(req);
        });
    })
  );
});

// إشعارات مواقيت الصلاة وفضل الذكر القادمة من السيرفر (تصل والتطبيق مغلق)
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { title: 'أذكار وسبحة', body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'أذكار وسبحة', {
    body: d.body || '', icon: './icon-192.png', badge: './icon-192.png', tag: d.tag || 'azkar',
    lang: 'ar', dir: 'rtl', data: { url: d.url || './' }
  }));
});

// الضغط على الإشعار: يفتح التطبيق على الشاشة المناسبة (أذكار الصباح/المساء/بعد الصلاة/المواقيت)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || './index.html', self.registration.scope).href;
  const hash = new URL(url).hash;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) { if (hash) c.postMessage({ type: 'open', hash }); return c.focus(); }
      return self.clients.openWindow(url);
    })
  );
});
