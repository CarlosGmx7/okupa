import { prueba, igual, verdadero } from './corredor.js';
import { crearMundoFalso } from './nube-falsa.js';
import { almacenEnMemoria } from './pareja.prueba.js';
import { crearPareja, unirse } from '../js/nucleo/pareja.js';
import {
  redondearAproximada, distanciaKm, minutosMoto, minutosSinRuta, formatearDistancia, haceCuanto, avatarDe,
  guardarUbicacion, leerUbicaciones, buscarUbicacion, textoPrecision, OPCIONES_UBICACION, OPCIONES_GPS,
} from '../js/modulos/mapa/ubicacion.js';
import { calcularRuta } from '../js/modulos/mapa/ruta.js';

const BOGOTA = { lat: 4.711, lng: -74.0721 };
const MEDELLIN = { lat: 6.2442, lng: -75.5812 };

prueba('mapa: la ubicación aproximada se redondea a unos 500 m', () => {
  const r = redondearAproximada({ lat: 4.71234, lng: -74.07287 });
  igual(r, { lat: 4.71, lng: -74.075 });
  verdadero(distanciaKm(r, { lat: 4.71234, lng: -74.07287 }) < 0.6);
});

prueba('mapa: distancia en línea recta entre Bogotá y Medellín ≈ 240 km', () => {
  const km = distanciaKm(BOGOTA, MEDELLIN);
  verdadero(km > 230 && km < 250, String(km));
  igual(distanciaKm(BOGOTA, BOGOTA), 0);
});

prueba('mapa: minutos en moto a partir del carro y sin ruta', () => {
  igual(minutosMoto(1200), 17); // 20 min en carro → ≈ 17 en moto
  igual(minutosMoto(10), 1, 'nunca menos de 1 minuto');
  igual(minutosSinRuta(15), 30); // a 30 km/h promedio en ciudad
});

prueba('mapa: formatos de distancia y de hace cuánto', () => {
  igual(formatearDistancia(12.43), '12,4 km');
  igual(formatearDistancia(0.85), '850 m');
  igual(formatearDistancia(240.4), '240 km');
  const ahora = Date.UTC(2026, 10, 8, 12);
  igual(haceCuanto(ahora - 20 * 1000, ahora), 'hace un momento');
  igual(haceCuanto(ahora - 5 * 60000, ahora), 'hace 5 min');
  igual(haceCuanto(ahora - 3 * 3600000, ahora), 'hace 3 h');
  igual(haceCuanto(ahora - 2 * 86400000, ahora), 'hace 2 días');
});

prueba('mapa: cada nombre tiene su muñequito y los demás uno genérico', () => {
  igual(avatarDe('Carlos'), 'iconos/mapa/carlos.png');
  igual(avatarDe('  yuli '), 'iconos/mapa/yuli.png');
  igual(avatarDe('Yuli Andrea'), 'iconos/mapa/yuli.png');
  igual(avatarDe('Sofi'), null);
  igual(avatarDe(null), null);
});

prueba('mapa: la ruta por las vías usa OSRM y da km y minutos', async () => {
  const pedidos = [];
  const fetchFn = async (url) => { pedidos.push(url); return { ok: true, json: async () => ({ routes: [{ distance: 12430, duration: 1200, geometry: { coordinates: [[-74.07, 4.71], [-74.06, 4.72], [-74.05, 4.73]] } }] }) }; };
  const r = await calcularRuta(BOGOTA, { lat: 4.73, lng: -74.05 }, { fetchFn });
  igual([r.porVias, r.km, r.minutos, r.linea.length], [true, 12.43, 17, 3]);
  igual(r.linea[0], [4.71, -74.07], 'Leaflet usa [lat, lng]');
  verdadero(pedidos[0].includes('/route/v1/driving/-74.0721,4.711;-74.05,4.73'), pedidos[0]);
});

prueba('mapa: si la ruta falla, línea recta con distancia directa', async () => {
  const r = await calcularRuta(BOGOTA, MEDELLIN, { fetchFn: async () => { throw new Error('sin red'); } });
  igual(r.porVias, false);
  igual(r.linea, [[BOGOTA.lat, BOGOTA.lng], [MEDELLIN.lat, MEDELLIN.lng]]);
  igual(r.minutos, minutosSinRuta(r.km));
});

prueba('mapa: cada uno guarda su ubicación y ve la del otro; aproximada se redondea', async () => {
  const mundo = crearMundoFalso();
  const { codigo } = await crearPareja(mundo.nube('u1'), almacenEnMemoria(), { nombre: 'Carlos' });
  await unirse(mundo.nube('u2'), almacenEnMemoria(), { codigo, nombre: 'Yuli' });
  await guardarUbicacion(mundo.nube('u1'), { codigo, lugar: 'a' }, { lat: 4.71234, lng: -74.07287 }, { aproximada: true });
  await guardarUbicacion(mundo.nube('u2'), { codigo, lugar: 'b' }, MEDELLIN);
  const u = await leerUbicaciones(mundo.nube('u2'), { codigo, lugar: 'b' });
  igual([u.a.lat, u.a.lng, u.a.aproximada], [4.71, -74.075, true]);
  igual([u.b.lat, u.b.lng, u.b.aproximada], [MEDELLIN.lat, MEDELLIN.lng, false]);
  verdadero(typeof u.a.horaMs === 'number');
});

// ---- Buscar la ubicación: la lectura rápida y, si falla, una con GPS ----

function geoFalsa() {
  const g = {
    pedidas: [],
    getCurrentPosition(ok, error, opciones) { g.pedidas.push({ ok, error, opciones }); },
    get ultima() { return g.pedidas.at(-1); },
  };
  return g;
}
const posicion = (lat, lng, accuracy) => ({ coords: { latitude: lat, longitude: lng, accuracy } });
async function codigoDeError(promesa) {
  try { await promesa; return 'no falló'; } catch (e) { return e.code; }
}
const tic = () => new Promise((r) => setTimeout(r, 0));

prueba('mapa: primero la lectura rápida de siempre; si sirve, no prende el GPS', async () => {
  const geo = geoFalsa();
  const promesa = buscarUbicacion(geo);
  igual(geo.ultima.opciones, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  igual(OPCIONES_UBICACION, geo.ultima.opciones);
  geo.ultima.ok(posicion(4.7112, -74.0722, 800.4));
  igual(await promesa, { lat: 4.7112, lng: -74.0722, precision: 800 });
  igual(geo.pedidas.length, 1);
});

prueba('mapa: si la lectura rápida falla (sin redes o tarda), intenta una vez con GPS', async () => {
  for (const codigo of [2, 3]) {
    const geo = geoFalsa();
    const promesa = buscarUbicacion(geo);
    geo.ultima.error({ code: codigo });
    await tic();
    igual(geo.pedidas.length, 2);
    igual(geo.ultima.opciones, { enableHighAccuracy: true, timeout: 20000, maximumAge: 600000 });
    igual(OPCIONES_GPS, geo.ultima.opciones);
    geo.ultima.ok(posicion(4.7, -74.0, 12));
    igual(await promesa, { lat: 4.7, lng: -74.0, precision: 12 });
  }
});

prueba('mapa: sin permiso no insiste; si el GPS también falla, da su error', async () => {
  const sinPermiso = geoFalsa();
  const p1 = buscarUbicacion(sinPermiso);
  sinPermiso.ultima.error({ code: 1 });
  igual(await codigoDeError(p1), 1);
  igual(sinPermiso.pedidas.length, 1);
  const nada = geoFalsa();
  const p2 = buscarUbicacion(nada);
  nada.ultima.error({ code: 2 });
  await tic();
  nada.ultima.error({ code: 3 });
  igual(await codigoDeError(p2), 3);
});

prueba('mapa: si el celular no da la precisión, igual sirve la ubicación', async () => {
  const geo = geoFalsa();
  const promesa = buscarUbicacion(geo);
  geo.ultima.ok(posicion(4.7112, -74.0722, null));
  igual(await promesa, { lat: 4.7112, lng: -74.0722 });
});

prueba('mapa: sin geolocalización en el navegador, falla', async () => {
  let mensaje = null;
  try { await buscarUbicacion(null); } catch (e) { mensaje = e.message; }
  igual(mensaje, 'sin-geolocalizacion');
});

prueba('mapa: la precisión se guarda con la ubicación exacta y no con la aproximada', async () => {
  const mundo = crearMundoFalso();
  const { codigo } = await crearPareja(mundo.nube('u1'), almacenEnMemoria(), { nombre: 'Carlos' });
  await unirse(mundo.nube('u2'), almacenEnMemoria(), { codigo, nombre: 'Yuli' });
  await guardarUbicacion(mundo.nube('u1'), { codigo, lugar: 'a' }, { lat: 4.71234, lng: -74.07287, precision: 18 });
  await guardarUbicacion(mundo.nube('u2'), { codigo, lugar: 'b' }, { ...MEDELLIN, precision: 18 }, { aproximada: true });
  const u = await leerUbicaciones(mundo.nube('u2'), { codigo, lugar: 'b' });
  igual(u.a.precision, 18);
  igual('precision' in u.b, false);
});

prueba('mapa: la precisión solo se menciona cuando es mala', () => {
  igual(textoPrecision({ precision: 18 }), '');
  igual(textoPrecision({ precision: 240 }), ' · ±240 m');
  igual(textoPrecision({ precision: 2600 }), ' · ±2,6 km');
  igual(textoPrecision({ aproximada: true, precision: 900 }), ' · aprox.');
  igual(textoPrecision({}), '');
});
prueba('mapa: el aviso dice qué respondió el celular al pedir la ubicación', async () => {
  const { MOTIVO_UBICACION } = await import('../js/modulos/mapa/pantallas.js');
  verdadero(MOTIVO_UBICACION[1].includes('permiso'), MOTIVO_UBICACION[1]);
  verdadero(MOTIVO_UBICACION[2].includes('apagada'), MOTIVO_UBICACION[2]);
  verdadero(MOTIVO_UBICACION[3].includes('tardó'), MOTIVO_UBICACION[3]);
});
