const CACHE_NAME = 'pm-cache-v18';
const OFFLINE_URL = '/offline.html';

const ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/about',
  '/faq',
  '/privacy',
  '/donate',
  '/password-security-guide',
  '/guides/',
  '/tools/passphrase-generator/',
  '/tools/passphrase-generator/eff_long_wordlist.txt',
  '/tools/recovery-kit/',
  '/style.css',
  '/sidebar.css',
  '/kilo-typography.css',
  '/script.js',
  '/js/pwa.js',
  '/webmcp-tools.js',
  '/manifest.json',
  '/fonts/MatrixtypeDisplay-9MyE5.ttf',
  '/images/nordvpn_logo.svg',
  '/images/nordpass_logo.png',
  '/images/google_logo.svg',
  '/images/pwa-install.png',
  '/images/pwa-install-sidebar.svg',
  '/favicon_io/favicon.ico',
  '/favicon_io/favicon.svg',
  '/favicon_io/favicon-96x96.png',
  '/favicon_io/apple-touch-icon.png',
  '/favicon_io/android-chrome-192x192.png',
  '/favicon_io/android-chrome-512x512.png',
  '/favicon_io/web-app-manifest-192x192.png',
  '/favicon_io/web-app-manifest-512x512.png',
  '/favicon_io/pwa-maskable-192x192.png',
  '/favicon_io/pwa-maskable-512x512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        ASSETS.map((assetUrl) =>
          cache.add(new Request(assetUrl, { cache: 'reload' })).catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Pages, everything under /news/, and the news manifest use network-first so updates
// land immediately when online, with clean-URL cache & offline.html fallbacks offline.
function mustServeFresh(request) {
  if (request.mode === 'navigate') return true;
  const url = new URL(request.url);
  if (url.pathname === '/news/news-manifest.json') return true;
  return url.pathname.startsWith('/news/');
}

function stash(event, response) {
  if (response && response.ok && response.type === 'basic') {
    const copy = response.clone();
    caches.open(CACHE_NAME).then((cache) => {
      cache.put(event.request, copy);
    });
  }
  return response;
}

async function matchNavigationFallback(request) {
  const exact = await caches.match(request, { ignoreSearch: true });
  if (exact) return exact;

  const url = new URL(request.url);
  const trimmed = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
  const candidates = [
    trimmed,
    trimmed + '/',
    trimmed + '.html',
    trimmed + '/index.html',
    OFFLINE_URL,
    '/'
  ];

  for (const candidate of candidates) {
    const match = await caches.match(candidate);
    if (match) return match;
  }

  return Response.error();
}

function networkFirst(event) {
  return fetch(event.request)
    .then((response) => {
      stash(event, response);
      return response;
    })
    .catch(() => {
      if (event.request.mode === 'navigate') {
        return matchNavigationFallback(event.request);
      }
      return caches
        .match(event.request, { ignoreSearch: true })
        .then((cached) => cached || Response.error());
    });
}

function cacheFirstWithUpdate(event) {
  return caches.match(event.request, { ignoreSearch: true }).then((cached) => {
    const fetchPromise = fetch(event.request)
      .then((response) => {
        stash(event, response);
        return response;
      })
      .catch(() => cached || Response.error());
    return cached || fetchPromise;
  });
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (mustServeFresh(event.request)) {
    event.respondWith(networkFirst(event));
  } else {
    event.respondWith(cacheFirstWithUpdate(event));
  }
});
