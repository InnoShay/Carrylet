// The build writes FILES, LATER and VERSION above this line.
/* global FILES, LATER, VERSION */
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
  if (event.data === 'offline') {
    const answer = (done) => event.ports[0]?.postMessage(done);
    event.waitUntil(
      caches
        .open(CACHE)
        .then((cache) => cache.addAll(LATER))
        .then(
          () => answer(true),
          () => answer(false),
        ),
    );
  }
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

// What was not stored at the start is stored the first time it is used.
async function fetchAndKeep(request, path) {
  const answer = await fetch(request);
  if (answer.ok && LATER.includes(path)) {
    const copy = answer.clone();
    // A full store must not stop the tool from working.
    caches
      .open(CACHE)
      .then((cache) => cache.put(request, copy))
      .catch(() => {});
  }
  return answer;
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
      .then((found) => found ?? fetchAndKeep(request, address.pathname)),
  );
});
