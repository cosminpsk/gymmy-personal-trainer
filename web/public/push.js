// Pulled into the service worker (vite.config.ts): shows the reminder the Pi
// sends and opens Gymmy when it's tapped.
self.addEventListener('push', (e) => {
  let n = {}
  try {
    n = e.data.json()
  } catch {
    /* an empty push still shows something */
  }
  e.waitUntil(
    self.registration.showNotification(n.title || 'Gymmy', {
      body: n.body || 'Time to train.',
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      tag: 'reminder',
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => (open.length ? open[0].focus() : self.clients.openWindow('/'))),
  )
})
