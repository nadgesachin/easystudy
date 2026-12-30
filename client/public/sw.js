// Shows the messages of the portal, and keeps the app itself (page, code, letters) on the phone, so it opens at once
// even while the free server is still waking up. Homework, names and everything else under /api is never kept.
const APP = 'app-v1';

const isPage = (text) => text.includes('id="root"');
const isOwnFile = (res) => res.ok && !(res.headers.get('content-type') ?? '').includes('text/html');

const pageOf = (url) => new URL(url).pathname.split('/')[1];

/**
 * Gets the newest version. It replaces the kept one only when its files are here too: the common ones, and those of
 * every page this phone uses. `opening` is the address being opened now.
 */
async function refresh(opening) {
  const res = await fetch('/', { cache: 'no-cache' });
  const html = await res.text();
  // A host that is waking up may answer with a waiting page of its own.
  if (!res.ok || !isPage(html)) return;
  const cache = await caches.open(APP);
  const old = await (await cache.match('/'))?.text();
  const before = await (await cache.match('/files.json'))?.json();
  const kept = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  const isKept = (page) => before?.pages[page]?.every((file) => kept.has(file));
  const page = opening && pageOf(opening);
  if (old === html && before && (!before.pages[page] || isKept(page))) return;
  const list = await fetch('/files.json', { cache: 'no-cache' });
  if (!isOwnFile(list)) return;
  const { all, pages } = await list.json();
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const open = new Set([page, ...windows.map((w) => pageOf(w.url))]);
  const used = Object.keys(pages).filter((p) => open.has(p) || isKept(p));
  const common = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  for (const file of new Set([...common, ...used.flatMap((p) => pages[p])])) {
    if (kept.has(file)) continue;
    const answer = await fetch(file);
    if (!isOwnFile(answer)) return;
    await cache.put(file, answer);
  }
  await cache.put('/files.json', new Response(JSON.stringify({ all, pages }), { headers: { 'Content-Type': 'application/json' } }));
  await cache.put('/', new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', ...headersOf(res) } }));
  // The page that is open now may still be of the version before, so that one stays until the next change.
  if (old === html) return;
  const keep = new Set([...all, ...(before?.all ?? [])]);
  for (const file of kept) if (file.startsWith('/assets/') && !keep.has(file)) await cache.delete(file);
}
/** The kept page keeps the protection the server gave it. */
const headersOf = (res) => Object.fromEntries(['content-security-policy', 'referrer-policy', 'x-content-type-options', 'x-frame-options', 'permissions-policy'].filter((h) => res.headers.has(h)).map((h) => [h, res.headers.get(h)]));

self.addEventListener('install', (event) => { self.skipWaiting(); event.waitUntil(refresh().catch(() => {})); });
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api')) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const kept = await (await caches.open(APP)).match('/');
      const newest = refresh(request.url).catch(() => {});
      if (!kept) return fetch(request);
      event.waitUntil(newest);
      return kept;
    })());
  } else if (url.pathname.startsWith('/assets/')) {
    // Their names change with their content, so a kept one is never out of date.
    event.respondWith((async () => {
      const cache = await caches.open(APP);
      const kept = await cache.match(request);
      if (kept) return kept;
      const res = await fetch(request);
      if (isOwnFile(res)) event.waitUntil(cache.put(request, res.clone()));
      return res;
    })());
  }
});

const PAGE = { notice: '/parent?tab=messages', weekly: '/parent?tab=progress' };

self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data.json(); } catch { /* show the plain title below */ }
  event.waitUntil(self.registration.showNotification(message.title || 'easyStudy', {
    // One of each kind at a time, so the evening reminder never hides a message from the teacher.
    body: message.body || '', icon: '/icon-192.png', tag: message.kind || 'homework', data: { page: PAGE[message.kind] || '/parent' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.page || '/parent';
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window' });
    const page = open.find((c) => new URL(c.url).pathname === '/parent');
    if (!page) return self.clients.openWindow(target);
    await page.focus();
    return target === '/parent' ? undefined : page.navigate(target);
  })());
});
