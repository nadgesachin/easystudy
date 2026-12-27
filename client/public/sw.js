// Shows the messages of the portal. It keeps no pages or homework on the phone.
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
