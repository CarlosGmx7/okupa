// Tarjeta «Evento especial» del inicio. Por ahora solo anuncia cuándo se abre, con cuenta regresiva.
// La hora es la de Colombia (UTC−5, sin horario de verano), aunque el reloj del celular esté en otra zona.
import { el } from './ui.js';
import { miPareja } from './pareja.js';

export const APERTURA_EVENTO_MS = Date.UTC(2026, 11, 8, 23, 0, 0); // 8 de diciembre de 2026, 6:00 p. m. en Colombia
const DIA_APERTURA = '2026-12-08';
const HORA = 'desde las 6:00\u00a0p.\u00a0m.'; // sin cortes: «p. m.» no se parte en dos líneas

const diaEnColombia = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(ms));
const diaAntes = (dia) => diaEnColombia(Date.parse(`${dia}T12:00:00-05:00`) - 86400000);

function faltan(ms) {
  const min = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `faltan ${h} h ${m} min` : `faltan ${m} min`;
}

// Lo que dice la tarjeta en el momento `ahoraMs`.
export function estadoEvento(ahoraMs, aperturaMs = APERTURA_EVENTO_MS, diaApertura = DIA_APERTURA) {
  if (ahoraMs >= aperturaMs) return { abierto: true, detalle: 'Toca para abrir' };
  const hoy = diaEnColombia(ahoraMs);
  if (hoy === diaApertura) return { abierto: false, detalle: `Hoy ${HORA}`, cuenta: faltan(aperturaMs - ahoraMs) };
  if (hoy === diaAntes(diaApertura)) return { abierto: false, detalle: `Disponible mañana ${HORA}` };
  return { abierto: false, detalle: `Disponible el 8 de diciembre ${HORA}` };
}

// Desde el día siguiente (en Colombia) el aviso ya no se muestra.
export const eventoVencido = (ahoraMs, diaApertura = DIA_APERTURA) => diaEnColombia(ahoraMs) > diaApertura;

// Devuelve null cuando el evento ya pasó.
export function tarjetaEvento({ ahora = Date.now, cada = 30000 } = {}) {
  if (eventoVencido(ahora())) return null;
  const detalle = el('span', { clase: 'evento-detalle' });
  const cuenta = el('span', { clase: 'evento-cuenta' });
  const tarjeta = el('a', { clase: 'evento-especial', role: 'status' },
    el('span', { clase: 'evento-vela', 'aria-hidden': 'true' }, el('span', { clase: 'evento-llama' })),
    el('span', { clase: 'evento-cuerpo' },
      el('span', { clase: 'evento-titulo' }, 'Evento especial'),
      detalle, cuenta));
  let visto = false;
  const pintar = () => {
    if (eventoVencido(ahora())) { tarjeta.remove(); return; }
    const e = estadoEvento(ahora());
    detalle.textContent = e.detalle;
    // Desde la apertura la tarjeta lleva al evento; antes no lleva a ningún lado.
    if (e.abierto) { tarjeta.setAttribute('href', '#/evento'); tarjeta.removeAttribute('role'); }
    cuenta.textContent = e.cuenta || '';
  };
  pintar();
  const reloj = setInterval(() => {
    // Al salir del inicio la tarjeta deja de estar en la página: se suelta el reloj.
    if (tarjeta.isConnected) { visto = true; pintar(); } else if (visto) clearInterval(reloj);
  }, cada);
  return tarjeta;
}

// Enlace discreto al pie de Ajustes para preparar el evento. Solo con pareja y hasta el día del evento;
// si en la nube ya hay autor y no es este celular, el enlace se quita.
export function enlacePrepararEvento({ almacen, nube, ahora = Date.now } = {}) {
  const pareja = almacen && miPareja(almacen);
  if (!pareja || !nube || eventoVencido(ahora())) return '';
  const span = el('span', { clase: 'ajustes-evento' }, ' · ', el('a', { href: '#/evento/preparar' }, 'Evento ›'));
  Promise.resolve().then(() => nube())
    .then((n) => n.leer(`parejas/${pareja.codigo}/evento/meta`))
    .then((meta) => { if (meta?.autor && meta.autor !== pareja.lugar) span.remove(); })
    .catch(() => {});
  return span;
}
