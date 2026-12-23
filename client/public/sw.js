// Shows the evening reminder. It keeps no pages or homework on the phone.
self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data.json(); } catch { /* show the plain title below */ }
  event.waitUntil(self.registration.showNotification(message.title || 'easyStudy', {
    body: message.body || '', icon: '/icon-192.png', tag: 'homework',
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window' });
    const page = open.find((c) => new URL(c.url).pathname === '/parent');
    return page ? page.focus() : self.clients.openWindow('/parent');
  })());
});
