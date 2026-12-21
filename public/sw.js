// NubeBoost: app instalable del panel. Solo abarca /admin; no toca la tienda.
const CACHE = 'nb-panel-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('nb-panel-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// Siempre primero la red (así el panel nunca queda viejo); la copia se usa solo sin conexión.
// Los datos (/admin/api) no pasan por acá.
async function netFirst(req, key) {
  try {
    const r = await fetch(req);
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {}); }
    return r;
  } catch (err) {
    const hit = await (await caches.open(CACHE)).match(key);
    if (hit) return hit;
    if (req.mode !== 'navigate') throw err;
    return new Response('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NubeBoost</title><body style="font-family:system-ui;background:#f4f3ef;color:#1c1b19;display:grid;place-items:center;min-height:90vh;text-align:center"><div><h1 style="font-size:20px">Sin conexión</h1><p>Conectate a internet para entrar al panel.</p><button onclick="location.reload()" style="padding:12px 20px;border:0;border-radius:10px;background:#1c1b19;color:#fff;font:inherit">Reintentar</button></div>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate' && (u.pathname === '/admin' || u.pathname === '/admin/login')) e.respondWith(netFirst(e.request, u.pathname));
  else if (u.pathname === '/static/widget.js' || u.pathname === '/static/manifest.webmanifest' || u.pathname.startsWith('/static/icons/')) e.respondWith(netFirst(e.request, u.pathname));
});

// La primera visita carga antes de que exista este archivo: el panel pide guardar la copia inicial
self.addEventListener('message', (e) => {
  if (!e.data || !e.data.warm) return;
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(['/admin', '/static/widget.js'].map(async (k) => {
    const r = await fetch(k, { credentials: 'same-origin' });
    if (r.ok && !r.redirected) await c.put(k, r);
  }))).catch(() => {}));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch (err) { /* aviso sin contenido */ }
  e.waitUntil(self.registration.showNotification(d.title || 'NubeBoost', {
    body: d.body || '', tag: d.tag, icon: '/static/icons/icon-192.png', badge: '/static/icons/badge-96.png', lang: 'es-AR', data: { url: d.url || '/admin' }
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, location.origin);
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window' });
    const c = list.find((x) => new URL(x.url).pathname === '/admin');
    if (c) { c.postMessage({ go: url.hash }); return c.focus(); }
    return self.clients.openWindow(url.href);
  })());
});
