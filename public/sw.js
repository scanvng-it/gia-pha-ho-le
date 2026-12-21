const CACHE_NAME = 'gia-pha-mau-v2';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Cache-first riêng cho ảnh trong bucket gia-pha-media.
  // URL ký có hạn 6 giờ; bản sao trên thiết bị chỉ giữ tối đa 4 giờ.
  // Không áp dụng cho API, dữ liệu đề xuất, nhật ký, Auth hay Realtime.
  const isSignedMediaImage =
    (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.in')) &&
    url.pathname.includes('/storage/v1/object/sign/gia-pha-media/');
  if (isSignedMediaImage) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const cachedAt = cached ? Number(cached.headers.get('x-gia-pha-cached-at') || 0) : 0;
      const fresh = Boolean(cached && cachedAt && Date.now() - cachedAt < 4 * 60 * 60 * 1000);
      if (fresh) return cached;
      if (cached) await cache.delete(request);
      try {
        const response = await fetch(request);
        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.startsWith('image/')) {
          const headers = new Headers(response.headers);
          headers.set('x-gia-pha-cached-at', String(Date.now()));
          const cacheable = new Response(await response.clone().blob(), {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
          await cache.put(request, cacheable);
        }
        return response;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  // Bypass mọi Supabase endpoint còn lại: API, Auth, Realtime, Storage không phải ảnh.
  if (url.hostname.includes('supabase')) return;

  // Network-first for HTML navigation, stale-while-revalidate for static assets
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetched = fetch(request)
          .then((res) => {
            caches.open(CACHE_NAME).then((cache) => cache.put(request, res.clone()));
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
    return;
  }

  return;
});
