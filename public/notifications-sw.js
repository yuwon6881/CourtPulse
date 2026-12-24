// Shows system notifications and opens the right session when one is tapped. Phones only allow
// notifications from a service worker. It has no fetch handler on purpose: it never serves or caches
// a page, so it cannot leave anyone on an old version of the app.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data || {};
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => w.focused) || windows.find((w) => w.visibilityState === 'visible') || windows[0];
      if (open) {
        await open.focus().catch(() => undefined);
        open.postMessage({ type: 'courtpulse-open-notification', target });
        return;
      }
      const link = new URL('/', self.location.origin);
      if (target.clubId && target.sessionId) {
        link.searchParams.set('c', target.clubId);
        link.searchParams.set('s', target.sessionId);
      }
      await self.clients.openWindow(link.href);
    })()
  );
});
