// Ubicaciones de la pareja: guardar la propia, leer las dos, y cálculos de distancia y tiempo.

const PASO_APROXIMADO = 0.005; // ≈ 550 m de latitud: muestra el barrio, no la casa
const FACTOR_MOTO = 0.85; // en ciudad la moto suele tardar un poco menos que el carro
const KMH_SIN_RUTA = 30; // velocidad promedio en ciudad cuando no hay ruta por las vías
const AVATARES = ['carlos', 'yuli'];

export const rutaUbicaciones = (codigo) => `parejas/${codigo}/ubicaciones`;

const redondear = (n, paso) => Math.round(Math.round(n / paso) * paso * 1e6) / 1e6;
export const redondearAproximada = ({ lat, lng }) => ({ lat: redondear(lat, PASO_APROXIMADO), lng: redondear(lng, PASO_APROXIMADO) });

// Distancia en línea recta (fórmula del haversine), en km.
export function distanciaKm(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const minutosMoto = (segundosCarro) => Math.max(1, Math.round((segundosCarro * FACTOR_MOTO) / 60));
export const minutosSinRuta = (km) => Math.max(1, Math.round((km / KMH_SIN_RUTA) * 60));

export function formatearDistancia(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toLocaleString('es-CO', { maximumFractionDigits: km < 100 ? 1 : 0 })} km`;
}

export function haceCuanto(ms, ahora = Date.now()) {
  const min = Math.floor((ahora - ms) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}

// El muñequito de cada uno según su nombre en la app (la primera palabra, sin tildes).
export function avatarDe(nombre) {
  const primera = (typeof nombre === 'string' ? nombre : '').trim().split(/\s+/)[0]
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return AVATARES.includes(primera) ? `iconos/mapa/${primera}.png` : null;
}

const PRECISION_VISIBLE_M = 100; // peor que esto se le cuenta a la pareja
// Primero la lectura de siempre: una sola, por redes (wifi y antenas), de hasta 1 min atrás y con 12 s de
// espera. En Android esa lectura sale de la «Precisión de la ubicación de Google»: si está apagada, falla
// siempre aunque haya permiso. Por eso, si falla (salvo por falta de permiso), se intenta una vez con GPS,
// aceptando una lectura de hasta 10 min atrás.
export const OPCIONES_UBICACION = { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 };
export const OPCIONES_GPS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 600000 };
const SIN_PERMISO = 1;

function leerUna(geo, opciones) {
  return new Promise((listo, fallo) => {
    geo.getCurrentPosition(
      (p) => {
        const punto = { lat: p.coords.latitude, lng: p.coords.longitude };
        if (Number.isFinite(p.coords.accuracy)) punto.precision = Math.round(p.coords.accuracy);
        listo(punto);
      },
      (e) => fallo(e),
      opciones,
    );
  });
}

export async function buscarUbicacion(geo = globalThis.navigator?.geolocation) {
  if (!geo) throw new Error('sin-geolocalizacion');
  try {
    return await leerUna(geo, OPCIONES_UBICACION);
  } catch (e) {
    if (e?.code === SIN_PERMISO) throw e;
    console.warn('Okupa: la lectura rápida de ubicación falló, se intenta con GPS', e?.code, e?.message);
    return leerUna(geo, OPCIONES_GPS);
  }
}

// Lo que se le cuenta a la pareja junto a la hora: solo si la ubicación es aproximada o salió imprecisa.
export function textoPrecision(ubicacion) {
  if (ubicacion?.aproximada) return ' · aprox.';
  const m = ubicacion?.precision;
  return typeof m === 'number' && m > PRECISION_VISIBLE_M ? ` · ±${formatearDistancia(m / 1000)}` : '';
}

export async function guardarUbicacion(nube, pareja, { lat, lng, precision }, { aproximada = false } = {}) {
  const punto = aproximada ? redondearAproximada({ lat, lng }) : { lat, lng };
  if (!aproximada && typeof precision === 'number') punto.precision = precision;
  await nube.escribir(`${rutaUbicaciones(pareja.codigo)}/${pareja.lugar}`, {
    ...punto, aproximada, horaMs: Date.now(), hora: nube.horaServidor(),
  });
}

export async function leerUbicaciones(nube, pareja) {
  const [a, b] = await Promise.all(['a', 'b'].map((l) => nube.leer(`${rutaUbicaciones(pareja.codigo)}/${l}`)));
  return { a, b };
}
