/*
 * WorkIn by Sen Logics · service worker
 * Permite abrir la app sin wifi. Los datos de la planilla NO pasan por aquí:
 * las llamadas a Apps Script (POST) van siempre directo a la red.
 *
 * Al publicar una versión nueva de la app, cambie VERSION para renovar la copia guardada.
 */
const VERSION = 'sen-logics-v4';
const ARCHIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-64.png',
  './vendor/zxing.min.js',         // lector de códigos con la cámara (respaldo), disponible sin wifi
  './vendor/jspdf.umd.min.js',     // PDF de la orden de retiro, disponible sin wifi
  './vendor/jspdf.plugin.autotable.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/** Red con tiempo límite: si el wifi está lento o caído, usa la copia guardada. */
function redConLimite(req, ms) {
  return new Promise((ok, mal) => {
    const t = setTimeout(() => mal(new Error('lento')), ms);
    fetch(req).then(r => { clearTimeout(t); ok(r); }, err => { clearTimeout(t); mal(err); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // la planilla (POST) siempre por red
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;        // otros sitios: sin intervenir

  // La app (index.html): primero la red para tener siempre la última versión; si no hay, la copia guardada
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
    e.respondWith(
      redConLimite(req, 4000)
        .then(r => {
          if (r && r.ok) { const copia = r.clone(); caches.open(VERSION).then(c => c.put('./index.html', copia)); }
          return r;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  // Íconos, manifiesto y lector de la cámara: copia guardada primero
  e.respondWith(
    caches.match(req).then(r => r || fetch(req).then(resp => {
      if (resp && resp.ok) { const copia = resp.clone(); caches.open(VERSION).then(c => c.put(req, copia)); }
      return resp;
    }))
  );
});
