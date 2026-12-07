// Se carga dentro del service worker: recibe avisos aunque la app esté cerrada.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* aviso sin datos */ }
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Con la app a la vista no hace falta avisar. iOS exige mostrar siempre la notificación.
    const apple = /iPhone|iPad|iPod/.test(self.navigator.userAgent);
    if (!apple && ventanas.some((v) => v.visibilityState === 'visible')) return;
    await self.registration.showNotification(d.titulo || 'Mesa de Servicio', {
      body: d.cuerpo || 'Tienes novedades en tu ticket.', icon: '/icono-192.png', badge: '/insignia.png',
      tag: d.ticketId || 'mesabot', renotify: true, vibrate: [120, 60, 120], data: { ticketId: d.ticketId }
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = e.notification.data?.ticketId;
  e.waitUntil((async () => {
    const [ventana] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!ventana) return self.clients.openWindow(id ? `/?ticket=${encodeURIComponent(id)}` : '/');
    await ventana.focus();
    ventana.postMessage({ ticketId: id });
  })());
});
