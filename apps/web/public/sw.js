// The build writes FILES and VERSION above this line.
/* global FILES, VERSION */
const CACHE = `carrylet-${VERSION}`;
const SHARED = 'carrylet-shared';

addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

addEventListener('activate', (event) => {
  const old = (name) => name.startsWith('carrylet-') && name !== CACHE && name !== SHARED;
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter(old).map((name) => caches.delete(name))))
      .then(() => clients.claim()),
  );
});

addEventListener('message', (event) => {
  if (event.data === 'activate') skipWaiting();
});

// Shared text is kept here, on the device, and never sent anywhere.
async function share(request) {
  const form = await request.formData();
  const parts = [form.get('title'), form.get('text'), form.get('url')];
  const file = form.get('file');
  if (file && typeof file !== 'string') parts.push(await file.text());
  const cache = await caches.open(SHARED);
  await cache.put('/shared', new Response(parts.filter(Boolean).join('\n')));
  return Response.redirect('/app?shared', 303);
}

addEventListener('fetch', (event) => {
  const { request } = event;
  const address = new URL(request.url);
  if (address.origin !== location.origin) return;
  if (address.pathname === '/share-target' && request.method === 'POST') {
    event.respondWith(share(request));
    return;
  }
  if (request.method !== 'GET' || address.pathname.startsWith('/api/')) return;
  const page = request.mode === 'navigate';
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.match(page ? address.pathname : request, { ignoreVary: true }),
      )
      .then((found) => found ?? fetch(request)),
  );
});
