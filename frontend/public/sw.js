const CACHE_VERSION = 'beechef-shell-dev'
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const response = await fetch(new Request(url, { cache: 'reload' }))
          if (response.ok && response.type === 'basic') {
            await cache.put(url, response)
          }
        }),
      )
    }),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('beechef-shell-') && key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok && response.type === 'basic') {
            const cache = await caches.open(CACHE_VERSION)
            await cache.put('/index.html', response.clone())
          }
          return response
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION)
          return (
            (await cache.match('/index.html', { ignoreVary: true })) ||
            (await cache.match('/', { ignoreVary: true })) ||
            Response.error()
          )
        }),
    )
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION)
      const cached =
        (await cache.match(request, { ignoreVary: true })) ||
        (await cache.match(url.pathname, { ignoreVary: true }))
      if (cached) return cached

      try {
        const response = await fetch(request)
        if (response.ok && response.type === 'basic') {
          await cache.put(url.pathname, response.clone())
        }
        return response
      } catch {
        return Response.error()
      }
    })(),
  )
})
