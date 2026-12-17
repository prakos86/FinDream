const CACHE_NAME = 'findream-cache-v8';
const urlsToCache = [
  '/',
  '/index.html',
  '/manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(urlsToCache);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (!cacheWhitelist.includes(cacheName)) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Respuesta de último recurso cuando no hay red ni copia en caché: el que pidió el recurso (fetch) recibe un
// error HTTP normal y lo maneja, en vez de que el service worker falle con un TypeError.
function respuestaSinConexion() {
  return new Response(JSON.stringify({ error: 'sin-conexion' }), {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

self.addEventListener('fetch', event => {
  // Only intercept GET requests
  if (event.request.method !== 'GET') return;

  // --- NUEVO: no interceptar Firestore / APIs de Google ---
  // Deja pasar estas peticiones directo a la red (sin cache,
  // sin volver). Evita romper el canal Listen de Firestore.
  const url = event.request.url;
  if (
    url.includes('firestore.googleapis.com') ||
    url.includes('googleapis.com') ||
    url.includes('firebaseio.com') ||
    url.includes('google.com/log')
  ) {
    return; // el navegador maneja la peticion normalmente
  }
  // --- FIN NUEVO ---

  // Solo se intercepta lo del propio sitio. Las APIs de terceros (p. ej. mindicador.cl para la UF) van directo
  // a la red: nunca se cachean (la caché solo guarda respuestas 'basic'), y si fallan el error llega a la app,
  // que ya lo maneja, en vez de un TypeError del service worker.
  try {
    if (new URL(url).origin !== self.location.origin) return;
  } catch (e) { return; }

  // Archivos con hash en el nombre (/assets/...): caché primero. El nombre cambia con cada versión, así que una copia
  // guardada nunca queda vieja, y al abrir la app no hace falta esperar a la red (antes: network-first y max-age=0).
  let esAsset = false;
  try { esAsset = new URL(url).pathname.startsWith('/assets/'); } catch (e) { esAsset = false; }
  if (esAsset) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(response => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copia = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, copia));
          }
          return response;
        });
      }).catch(() => respuestaSinConexion())
    );
    return;
  }

  // Network-First with cache fallback strategy
  event.respondWith(
    fetch(event.request)
      .then(response => {
        // If response is valid, clone and cache it
        if (response && response.status === 200 && response.type === 'basic') {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, responseToCache);
          });
        }
        return response;
      })
      .catch(() => {
        // Fallback to cache if network is unavailable
        return caches.match(event.request).then(cachedResponse => {
          if (cachedResponse) {
            return cachedResponse;
          }
          // If the resource is not in cache, fallback to index.html for navigation
          if (event.request.mode === 'navigate') {
            return caches.match('/index.html').then(r => r || respuestaSinConexion());
          }
          // respondWith exige una Response: antes devolvía undefined y el navegador lanzaba
          // «Failed to convert value to 'Response'» (p. ej. cuando falla la API de la UF).
          return respuestaSinConexion();
        });
      })
      .catch(() => respuestaSinConexion())
  );
});

// --- Notificaciones de presupuesto ---
// Las notificaciones las muestra la app con registration.showNotification (ver src/notificacionesPresupuesto.ts).
// Al tocarlas se enfoca la app abierta (y se le pide ir a Balance) o se abre una ventana nueva en /?abrir=balance.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const data = event.notification.data || {};
  const destino = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/?abrir=balance';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientes => {
      const abierta = clientes.find(c => 'focus' in c);
      if (abierta) {
        return abierta.focus().then(c => {
          (c || abierta).postMessage({ type: 'findream:abrir-balance' });
        });
      }
      return self.clients.openWindow(destino);
    })
  );
});

// --- Push del servidor (cron diario, ver api/push/cron.ts) ---
// El servidor manda { titulo, cuerpo, tag, url, clave, lang }. Usa la misma etiqueta que la notificación
// local de la app, así si ambas llegaran el sistema muestra solo una.
self.addEventListener('push', event => {
  let datos = {};
  try { datos = event.data ? event.data.json() : {}; } catch (e) { datos = {}; }
  const titulo = typeof datos.titulo === 'string' && datos.titulo ? datos.titulo : 'FinDream';
  const url = typeof datos.url === 'string' && datos.url.startsWith('/') ? datos.url : '/?abrir=balance';
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: typeof datos.cuerpo === 'string' ? datos.cuerpo : 'Revisa tus presupuestos del mes.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      lang: datos.lang === 'en' ? 'en' : 'es',
      tag: typeof datos.tag === 'string' && datos.tag ? datos.tag : 'findream-presupuesto',
      data: { url, clave: typeof datos.clave === 'string' ? datos.clave : '' },
    })
  );
});
