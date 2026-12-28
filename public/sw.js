// Keeps the app itself on the device so it opens quickly on slow networks, and offline.
// Purchases are never stored here: requests to /api always go to the network.
const CACHE = 'bill-share-app'
const WAIT = 1000

/** Saves a page only together with the code it needs, then drops code from older versions. */
async function savePage(response) {
  const cache = await caches.open(CACHE)
  const code = (await response.clone().text()).match(/\/assets\/[^"')\s]+\.js/g) ?? []
  for (const url of new Set(code)) if (!(await cache.match(url))) await cache.add(url)
  await cache.put('/', response)
  for (const request of await cache.keys()) {
    const { pathname } = new URL(request.url)
    if (pathname.endsWith('.js') && !code.includes(pathname)) await cache.delete(request)
  }
}

async function openPage(event) {
  const fresh = fetch(event.request).then((response) => {
    if (response.ok && !response.redirected) event.waitUntil(savePage(response.clone()).catch(() => {}))
    return response
  })
  const saved = await caches.match('/')
  if (!saved) return fresh
  // Prefer the newest version, but don't keep anyone waiting for it.
  const late = new Promise((resolve) => setTimeout(resolve, WAIT, saved))
  event.waitUntil(fresh.catch(() => {}))
  return Promise.race([fresh.then((r) => (r.ok ? r : saved), () => saved), late])
}

async function openFile(request) {
  const saved = await caches.match(request)
  if (saved) return saved
  const response = await fetch(request)
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone())
  return response
}

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(fetch('/').then((r) => (r.ok ? savePage(r) : undefined)).catch(() => {}))
})
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate' && url.pathname === '/') event.respondWith(openPage(event))
  else if (url.pathname.startsWith('/assets/')) event.respondWith(openFile(request))
})
