// Guarda Okupa en el dispositivo para que funcione sin internet.
// Al cambiar cualquier archivo, sube la versión (okupa-v15 → okupa-v16) para que los celulares la actualicen.
const CACHE = 'okupa-v42';

const PRECACHE = [
  "./",
  "index.html",
  "modulos.json",
  "manifest.webmanifest",
  "css/base.css",
  "css/componentes.css",
  "js/nucleo/app.js",
  "js/nucleo/almacen.js",
  "js/nucleo/rutas.js",
  "js/nucleo/ui.js",
  "js/nucleo/inicio.js",
  "js/nucleo/instalacion.js",
  "js/nucleo/nube.js",
  "js/nucleo/nube-config.js",
  "js/nucleo/pareja.js",
  "js/nucleo/esperando.js",
  "js/nucleo/entrar-sala.js",
  "js/nucleo/pantallas-pareja.js",
  "js/nucleo/solicitudes-ui.js",
  "js/nucleo/precalentar.js",
  "js/nucleo/apk.js",
  "js/compartido/ingles.js",
  "js/modulos/mapa/modulo.js",
  "js/modulos/mapa/pantallas.js",
  "js/modulos/mapa/ubicacion.js",
  "js/modulos/mapa/ruta.js",
  "js/modulos/mapa/motor.js",
  "js/modulos/mapa/lugares.js",
  "js/modulos/mapa/lugares-ui.js",
  "js/nucleo/portada.js",
  "js/nucleo/ajustes.js",
  "js/nucleo/tema.js",
  "js/nucleo/iconos.js",
  "js/nucleo/sonidos.js",
  "js/nucleo/pantalla-ajustes.js",
  "js/nucleo/version.js",
  "js/nucleo/ajustes-ubicacion.js",
  "js/nucleo/evento.js",
  "js/nucleo/navidad.js",
  "js/nucleo/avisos.js",
  "js/nucleo/notificaciones.js",
  "js/nucleo/respaldo.js",
  "js/nucleo/privacidad.js",
  "js/nucleo/bienvenida.js",
  "privacidad.html",
  "js/modulos/match/modulo.js",
  "js/modulos/match/logica.js",
  "js/modulos/match/pantallas.js",
  "data/match/tarjetas.json",
  "js/modulos/fechas/modulo.js",
  "js/modulos/fechas/pantallas.js",
  "js/modulos/fechas/calendario.js",
  "js/modulos/fechas/datos.js",
  "js/modulos/capsula/logica.js",
  "js/modulos/capsula/datos.js",
  "js/modulos/capsula/modulo.js",
  "js/modulos/capsula/pantallas.js",
  "js/modulos/evento/datos.js",
  "js/modulos/evento/modulo.js",
  "js/modulos/evento/pantallas.js",
  "js/modulos/evento/vista.js",
  "js/modulos/evento/dibujos.js",
  "js/modulos/evento/rasca.js",
  "js/modulos/diario/archivo.js",
  "iconos/mapa/carlos.png",
  "iconos/mapa/yuli.png",
  "js/modulos/trivia/modulo.js",
  "js/modulos/trivia/pantallas.js",
  "js/modulos/trivia/banco.js",
  "js/modulos/trivia/matematicas.js",
  "js/modulos/trivia/partida.js",
  "js/modulos/trivia/sala.js",
  "data/trivia/temas.json",
  "data/trivia/arte.json",
  "data/trivia/historia.json",
  "data/trivia/ciencia.json",
  "data/trivia/deportes.json",
  "data/trivia/canserbero.json",
  "data/trivia/lana.json",
  "data/ingles/vocabulario.json",
  "js/modulos/diario/modulo.js",
  "js/modulos/diario/pantallas.js",
  "js/modulos/diario/contenido.js",
  "js/modulos/diario/perfil.js",
  "js/modulos/diario/seleccion.js",
  "js/modulos/diario/dia.js",
  "js/modulos/diario/revelar.js",
  "js/modulos/diario/aprender.js",
  "js/modulos/trivia/conoces.js",
  "js/modulos/probable/modulo.js",
  "js/modulos/probable/pantallas.js",
  "js/modulos/probable/logica.js",
  "js/modulos/probable/sala.js",
  "js/modulos/probable/guardadas.js",
  "data/probable/frases.json",
  "js/modulos/ruleta/logica.js",
  "js/modulos/ruleta/pantallas.js",
  "js/modulos/ruleta/modulo.js",
  "data/ruleta/planes.json",
  "data/diario/temas.json",
  "data/diario/rasgos.json",
  "data/diario/preguntas.json",
  "data/diario/perfil-inicial.json",
  "js/modulos/preguntas/modulo.js",
  "js/modulos/preguntas/datos.js",
  "js/modulos/preguntas/progreso.js",
  "js/modulos/preguntas/propio.js",
  "js/modulos/preguntas/pantallas.js",
  "js/modulos/preguntas/editor.js",
  "data/preguntas/categorias.json",
  "data/preguntas/fuentes.json",
  "data/preguntas/preguntas.json",
  "data/preguntas/sesiones.json",
  "fuentes-tipograficas/fraunces.woff2",
  "fuentes-tipograficas/fraunces-italica.woff2",
  "fuentes-tipograficas/inter.woff2",
  "iconos/icono-192.png",
  "iconos/icono-512.png",
  "iconos/icono-maskable-512.png",
  "iconos/apple-touch-180.png",
  "iconos/favicon-48.png",
  "iconos/portada-circular.png"
];

// En el computador de desarrollo se pide primero a la red para ver siempre lo último.
const DESARROLLO = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', (e) => {
  // cache: 'reload' evita guardar copias viejas que tenga la caché HTTP (GitHub Pages cachea 10 min).
  const pedidos = PRECACHE.map((url) => new Request(url, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(pedidos)).then(() => self.skipWaiting()));
});

// Otras apps del mismo dominio (p. ej. Reverso en usuario.github.io) comparten las cachés:
// solo se borran las versiones viejas de Okupa.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves
      .filter((k) => k.startsWith('okupa-') && k !== CACHE && k !== CACHE_LIBRERIAS)
      .map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function desdeCache(req) {
  const guardada = await caches.match(req, { ignoreSearch: true, cacheName: CACHE });
  if (guardada) return guardada;
  if (req.mode === 'navigate') {
    const inicio = await caches.match('index.html', { cacheName: CACHE });
    if (inicio) return inicio;
  }
  return null;
}

// Librerías externas con la versión en la dirección (Firebase, MapLibre): nunca cambian, así que se
// guardan la primera vez y después salen del celular, sin esperar la red.
const CACHE_LIBRERIAS = 'okupa-libs';
const LIBRERIAS = [/^https:\/\/www\.gstatic\.com\/firebasejs\/\d+\.\d+\.\d+\//, /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/maplibre-gl\/\d+\.\d+\.\d+\//];

async function libreria(req) {
  const guardada = await caches.match(req, { cacheName: CACHE_LIBRERIAS });
  if (guardada) return guardada;
  const respuesta = await fetch(req);
  if (respuesta.ok) {
    const copia = respuesta.clone();
    caches.open(CACHE_LIBRERIAS).then((c) => c.put(req, copia)).catch(() => {});
  }
  return respuesta;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (LIBRERIAS.some((r) => r.test(req.url))) { e.respondWith(libreria(req)); return; }
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // El aviso de APK nueva: siempre de la red, nunca de la caché. Sin internet el pedido falla (la app lo calla).
  if (url.pathname.endsWith('/data/apk.json')) { e.respondWith(fetch(req, { cache: 'no-store' })); return; }
  if (DESARROLLO) {
    e.respondWith(fetch(req).catch(async () => (await desdeCache(req)) || Response.error()));
    return;
  }
  e.respondWith(desdeCache(req).then((r) => r || fetch(req)));
});

// ---------- Notificaciones (FCM manda solo datos; aquí se decide cómo mostrarlas) ----------
// Copia idéntica de datosDeNotificacion en js/nucleo/notificaciones.js (el service worker no importa módulos).
function datosDeNotificacion(payload) {
  const d = payload?.data;
  if (!d || typeof d.titulo !== 'string' || !d.titulo) return null;
  const ruta = typeof d.ruta === 'string' && d.ruta.startsWith('#/') ? d.ruta : '#/';
  return {
    titulo: d.titulo,
    opciones: { body: String(d.texto || ''), tag: String(d.tipo || 'okupa'), icon: 'iconos/icono-192.png', badge: 'iconos/favicon-48.png', data: { ruta } },
  };
}

// Copia idéntica de notificacionDePush: siempre se muestra algo (Chrome castiga los push silenciosos).
function notificacionDePush(payload) {
  return datosDeNotificacion(payload) || {
    titulo: 'Okupa',
    opciones: { body: 'Tienes novedades en Okupa.', tag: 'okupa', icon: 'iconos/icono-192.png', badge: 'iconos/favicon-48.png', data: { ruta: '#/' } },
  };
}

self.addEventListener('push', (e) => {
  let payload = null;
  try { payload = e.data?.json(); } catch { /* push sin JSON */ }
  const n = notificacionDePush(payload);
  e.waitUntil(self.registration.showNotification(n.titulo, n.opciones));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const ruta = e.notification.data?.ruta || '#/';
  const destino = new URL(`./${ruta}`, self.registration.scope).href;
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const abierta = ventanas.find((v) => v.url.startsWith(self.registration.scope));
    if (abierta) {
      // navigate() solo sirve con ventanas que este service worker controla; si no, se le pide a la app.
      await abierta.navigate(destino).catch(() => abierta.postMessage({ okupaRuta: ruta }));
      return abierta.focus();
    }
    return self.clients.openWindow(destino);
  })());
});
