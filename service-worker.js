/* ============================================================
   Service worker: офлайн-работа PWA.
   Стратегия: cache-first с обновлением в фоне (stale-while-revalidate)
   для своих файлов; навигационные запросы — из кэша с фолбэком.
   При изменении файлов приложения меняйте CACHE_VERSION.
   ============================================================ */

const CACHE_VERSION = 'brain_trainer_v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

/* Установка: складываем оболочку в кэш */
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache => {
      // addAll падает целиком при одной ошибке — кэшируем по одному
      return Promise.all(CORE_ASSETS.map(url =>
        cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
      ));
    })
  );
});

/* Активация: удаляем прежние версии кэша */
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.map(k => (k !== CACHE_VERSION ? caches.delete(k) : null))))
      .then(() => self.clients.claim())
  );
});

/* Переключение на новую версию по команде из интерфейса */
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/* Запросы: cache-first + фоновое обновление */
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Кэшируем только свой источник (GitHub Pages, localhost и т.п.)
  if (url.origin !== self.location.origin) return;

  // Навигация: сначала кэш index.html, потом сеть, потом кэш
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then(cached => {
        const network = fetch(req).then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then(c => c.put('./index.html', copy));
          }
          return res;
        }).catch(() => cached || caches.match('./'));
        return cached || network;
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req).then(res => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      // отдаём кэш сразу, обновление идёт в фоне
      return cached || network;
    })
  );
});
