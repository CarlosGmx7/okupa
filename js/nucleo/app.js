// Arranque de Okupa: carga los módulos activos, arma las rutas y pinta cada pantalla.
import { almacen } from './almacen.js';
import { resolverRuta, cargarModulos } from './rutas.js';
import { el, transicion } from './ui.js';
import { pantallaInicio, pantallaAcerca } from './inicio.js';
import { obtenerNube } from './nube.js';
import { pantallaPareja } from './pantallas-pareja.js';
import { pantallaAjustes } from './pantalla-ajustes.js';
import { pantallaPrivacidad } from './privacidad.js';
import { pantallaBienvenida, desviarABienvenida } from './bienvenida.js';
import { precalentar } from './precalentar.js';
import { crearInstalacion } from './instalacion.js';
import { leerAjustes, alCambiarAjustes } from './ajustes.js';
import { aplicarTema, aplicarLetra } from './tema.js';
import { ajustarTemporada, ponerNieve } from './navidad.js';
import { sonidos } from './sonidos.js';
import { notificacionesDeLaApp, conectarConPareja, escucharRutasDelServiceWorker } from './notificaciones.js';

import { detectarApk } from './apk.js';
import { usarRelevo, relevoDesde } from './avisos.js';
import { RELEVO } from './nube-config.js';

// Dentro de la APK: se detecta ya, antes de cualquier cambio de ruta (el referrer solo existe en la primera carga).
const apk = (() => {
  try { return detectarApk({ referrer: document.referrer, url: location.href, sesion: globalThis.sessionStorage }); }
  catch { return { enApk: false, versionCode: null }; }
})();

const aplicarAjustes = (a) => { aplicarTema(a.tema); aplicarLetra(a.letra); ponerNieve(a.tema === 'navidad'); };
try { ajustarTemporada(almacen); } catch (e) { console.warn('Okupa: no se pudo ajustar el tema de temporada', e); }
aplicarAjustes(leerAjustes(almacen));
alCambiarAjustes(aplicarAjustes);
sonidos.instalarToque();
const notificaciones = notificacionesDeLaApp(almacen);
conectarConPareja(notificaciones);
usarRelevo(relevoDesde(RELEVO));
escucharRutasDelServiceWorker(navigator.serviceWorker, (ruta) => { location.hash = ruta; });

const vista = document.getElementById('vista');
const tabla = {};
const ctx = {
  almacen,
  apk,
  instalacion: crearInstalacion(),
  modulos: [],
  nube: obtenerNube,
  notificaciones,
  ir(ruta) { location.hash = `#/${ruta}`; },
  // Como ir, pero sin dejar la pantalla actual en el historial (atrás no vuelve a ella).
  reemplazar(ruta) {
    history.replaceState(null, '', `#/${ruta}`);
    pintar();
  },
  // Repinta la misma pantalla sin transición y sin perder dónde iba el scroll.
  refrescar() { pintar({ mismaPantalla: true }); },
};

let primeraVez = true;

async function pintar({ mismaPantalla = false } = {}) {
  const r = resolverRuta(location.hash, tabla) || { handler: pantallaInicio, params: {} };
  const cambiar = primeraVez || mismaPantalla ? (fn) => fn() : transicion;
  const scrollPrevio = mismaPantalla ? window.scrollY : 0;
  primeraVez = false;
  // La transición solo espera lo inmediato: si la pantalla trae datos de internet, se muestra ya
  // (con su "Conectando…") en vez de dejar congelada la anterior hasta que lleguen.
  let terminada;
  await cambiar(async () => {
    vista.replaceChildren();
    window.scrollTo(0, 0);
    terminada = Promise.resolve().then(() => r.handler(vista, r.params, ctx)).catch((e) => {
      console.error(e);
      vista.replaceChildren(
        el('p', { clase: 'aviso' }, 'Algo salió mal al abrir esta pantalla.'),
        el('a', { clase: 'boton', href: '#/' }, 'Volver al inicio'));
    });
    await Promise.race([terminada, new Promise((res) => setTimeout(res, 60))]);
  });
  await terminada;
  if (scrollPrevio) window.scrollTo(0, scrollPrevio);
}

async function arrancar() {
  let ids = [];
  try {
    ids = await (await fetch('modulos.json')).json();
  } catch (e) {
    console.warn('Okupa: no se pudo leer modulos.json', e);
  }
  ctx.modulos = await cargarModulos(ids);
  for (const m of ctx.modulos) {
    try { await m.iniciar?.(ctx); }
    catch (e) { console.warn(`Okupa: el módulo "${m.id}" no pudo iniciar`, e); }
    for (const [sub, handler] of Object.entries(m.rutas || {})) tabla[`${m.id}/${sub}`] = handler;
  }
  tabla[''] = pantallaInicio;
  tabla.acerca = pantallaAcerca;
  tabla.pareja = pantallaPareja;
  tabla.ajustes = pantallaAjustes;
  tabla.privacidad = pantallaPrivacidad;
  tabla.bienvenida = pantallaBienvenida;
  tabla['bienvenida/:paso'] = pantallaBienvenida;
  // Primera vez en el inicio: la bienvenida reemplaza la entrada (atrás no vuelve a un inicio vacío).
  if (desviarABienvenida(location.hash, almacen)) history.replaceState(null, '', '#/bienvenida');
  window.addEventListener('hashchange', pintar);
  // Si el navegador ofrece instalar (o ya se instaló), repinta el inicio para mostrar u ocultar el botón.
  ctx.instalacion.alCambiar(() => { if (!resolverRuta(location.hash, tabla) || location.hash.replace(/[#/]/g, '') === '') pintar(); });
  await pintar();
  // Con la app ya pintada, adelanta Firebase y las preguntas para que Trivia y Diario abran rápido.
  const luego = window.requestIdleCallback || ((fn) => setTimeout(fn, 400));
  luego(() => {
    precalentar(ctx);
    // Renueva el registro de notificaciones si cambió el token, la zona o la pareja.
    notificaciones.refrescar();
  });
}

arrancar();
