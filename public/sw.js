// Only the app shell and its hashed bundles are public. Never cache API responses.
const base = self.registration.scope
const version = 'relai-shell-' + new URL(self.location.href).searchParams.get('v')
self.addEventListener('install', event => event.waitUntil((async () => {
 const cache = await caches.open(version)
 const page = await fetch(base, { cache: 'reload' })
 if (!page.ok) throw new Error('Shell unavailable')
 const html = await page.clone().text()
 const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map(match => new URL(match[1], base).href)
  .filter(url => url.startsWith(base + 'assets/'))
 if (!assets.some(url => url.endsWith('.js'))) throw new Error('Missing app bundle')
 await cache.addAll([...assets, base + 'manifest.webmanifest', base + 'icon.svg'])
 await cache.put(base, page)
})()))
self.addEventListener('activate', event => event.waitUntil((async () => {
 for (const key of await caches.keys()) {
  if (key.startsWith('relai-shell-') && key !== version) await caches.delete(key)
 }
 await self.clients.claim()
})()))
self.addEventListener('fetch', event => {
 const request = event.request
 if (request.method !== 'GET' || !request.url.startsWith(base) || request.url.startsWith(base + 'api')) return
 if (request.mode === 'navigate') {
  event.respondWith(fetch(request).catch(async () => (await caches.open(version)).match(base)))
 } else if (request.url.startsWith(base + 'assets/') || [base + 'manifest.webmanifest', base + 'icon.svg'].includes(request.url)) {
  event.respondWith(caches.open(version).then(async cache => (await cache.match(request)) || fetch(request)))
 }
})

