self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let code = ''; try { code = e.data.json().code; } catch { /* boş bildirim */ }
  e.waitUntil(self.registration.showNotification('Kapalı Kart: oda açıldı', { body: 'Daha önce oynadığın biri seni bekliyor. Katılmak için dokun.', icon: '/vitray.png', tag: 'kapali-kart', data: code }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const code = e.notification.data;
  e.waitUntil(self.clients.openWindow(/^[A-Z]{5}$/.test(code) ? '/#' + code : '/'));
});
