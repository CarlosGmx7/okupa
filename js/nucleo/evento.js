// Tarjeta «Evento especial» del inicio: anuncia cuándo se abre, con cuenta regresiva en vivo debajo del nombre.
// La hora es la de Colombia (UTC−5, sin horario de verano), aunque el reloj del celular esté en otra zona.
import { el } from './ui.js';
import { miPareja } from './pareja.js';

export const APERTURA_EVENTO_MS = Date.UTC(2026, 11, 8, 23, 0, 0); // 8 de diciembre de 2026, 6:00 p. m. en Colombia
const DIA_APERTURA = '2026-12-08';
const HORA = 'desde las 6:00\u00a0p.\u00a0m.'; // sin cortes: «p. m.» no se parte en dos líneas

const diaEnColombia = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(ms));
const diaAntes = (dia) => diaEnColombia(Date.parse(`${dia}T12:00:00-05:00`) - 86400000);

// Cuenta regresiva tipo reloj: «20:18:30», y con días si falta más de uno: «3 d 08:00:00».
function faltan(ms) {
  const s = Math.max(1, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400);
  const dos = (n) => String(n).padStart(2, '0');
  const reloj = `${dos(Math.floor((s % 86400) / 3600))}:${dos(Math.floor((s % 3600) / 60))}:${dos(s % 60)}`;
  return d ? `${d} d ${reloj}` : reloj;
}

// Lo que dice la tarjeta en el momento `ahoraMs`.
export function estadoEvento(ahoraMs, aperturaMs = APERTURA_EVENTO_MS, diaApertura = DIA_APERTURA) {
  if (ahoraMs >= aperturaMs) return { abierto: true, detalle: 'Toca para abrir' };
  const hoy = diaEnColombia(ahoraMs);
  const cuenta = faltan(aperturaMs - ahoraMs);
  if (hoy === diaApertura) return { abierto: false, detalle: `Hoy ${HORA}`, cuenta };
  if (hoy === diaAntes(diaApertura)) return { abierto: false, detalle: `Disponible mañana ${HORA}`, cuenta };
  return { abierto: false, detalle: `Disponible el 8 de diciembre ${HORA}`, cuenta };
}

// Desde el día siguiente (en Colombia) el aviso ya no se muestra.
export const eventoVencido = (ahoraMs, diaApertura = DIA_APERTURA) => diaEnColombia(ahoraMs) > diaApertura;

// Devuelve null cuando el evento ya pasó.
export function tarjetaEvento({ ahora = Date.now, cada = 1000 } = {}) {
  if (eventoVencido(ahora())) return null;
  const detalle = el('span', { clase: 'evento-detalle' });
  // Cambia cada segundo: el lector de pantalla no la anuncia (el detalle ya dice cuándo se abre).
  const cuenta = el('span', { clase: 'evento-cuenta', 'aria-hidden': 'true' });
  const tarjeta = el('a', { clase: 'evento-especial', role: 'status' },
    el('span', { clase: 'evento-vela', 'aria-hidden': 'true' }, el('span', { clase: 'evento-llama' })),
    el('span', { clase: 'evento-cuerpo' },
      el('span', { clase: 'evento-titulo' }, 'Evento especial'),
      cuenta, detalle));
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
