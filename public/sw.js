self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', async () => {
  const registrations = await self.registration.unregister();
  const clients = await self.clients.matchAll();
  clients.forEach(client => client.navigate(client.url));
});
