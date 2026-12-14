const CACHE = 'metalino-shell-v1'
const PRECACHE = ['./', './index.html', './manifest.webmanifest']

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(PRECACHE.map(url => cache.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('metalino-') && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

function isPrivatePath(pathname) {
  return pathname.includes('/functions/') ||
    pathname.startsWith('/auth/') || pathname.startsWith('/rest/') ||
    pathname.startsWith('/storage/') || pathname.startsWith('/realtime/') ||
    pathname.startsWith('/ai/')
}

function isStaticAsset(url) {
  const p = url.pathname
  return p.includes('/assets/') || p.includes('/icons/') ||
    /\.(?:js|css|png|jpe?g|webp|svg|woff2?|webmanifest)$/i.test(p)
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (isPrivatePath(url.pathname)) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {})
          }
          return response
        })
        .catch(async () => (await caches.match(request)) || (await caches.match('./index.html')) || (await caches.match('./')) || Response.error())
    )
    return
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached
        return fetch(request).then(response => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {})
          }
          return response
        }).catch(() => cached || Response.error())
      })
    )
  }
})
