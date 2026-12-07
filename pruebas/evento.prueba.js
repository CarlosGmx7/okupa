import { prueba, igual, verdadero } from './corredor.js';
import { estadoEvento, tarjetaEvento, eventoVencido, APERTURA_EVENTO_MS } from '../js/nucleo/evento.js';

const bogota = (texto) => Date.parse(`${texto}-05:00`);

prueba('evento: se abre el 8 de diciembre de 2026 a las 6:00 p. m. de Colombia', () => {
  igual(APERTURA_EVENTO_MS, bogota('2026-12-08T18:00:00'));
});

prueba('evento: antes del día dice la fecha; la víspera, «mañana»', () => {
  igual(estadoEvento(bogota('2026-12-05T10:00:00')), { abierto: false, detalle: 'Disponible el 8 de diciembre desde las 6:00\u00a0p.\u00a0m.' });
  igual(estadoEvento(bogota('2026-12-07T00:01:00')), { abierto: false, detalle: 'Disponible mañana desde las 6:00\u00a0p.\u00a0m.' });
  igual(estadoEvento(bogota('2026-12-07T23:59:00')), { abierto: false, detalle: 'Disponible mañana desde las 6:00\u00a0p.\u00a0m.' });
});

prueba('evento: el mismo día dice «hoy» con la cuenta regresiva', () => {
  igual(estadoEvento(bogota('2026-12-08T00:00:00')), { abierto: false, detalle: 'Hoy desde las 6:00\u00a0p.\u00a0m.', cuenta: 'faltan 18 h 0 min' });
  igual(estadoEvento(bogota('2026-12-08T17:15:30')), { abierto: false, detalle: 'Hoy desde las 6:00\u00a0p.\u00a0m.', cuenta: 'faltan 45 min' });
});

prueba('evento: a las 6:00 p. m. ya cuenta como abierto', () => {
  igual(estadoEvento(bogota('2026-12-08T18:00:00')).abierto, true);
});

prueba('evento: la tarjeta del inicio tiene el título grande y el detalle', () => {
  const t = tarjetaEvento({ ahora: () => bogota('2026-12-07T21:00:00') });
  igual(t.querySelector('.evento-titulo').textContent, 'Evento especial');
  igual(t.querySelector('.evento-detalle').textContent, 'Disponible mañana desde las 6:00\u00a0p.\u00a0m.');
  verdadero(t.querySelector('.evento-llama'), 'falta la velita');
});

prueba('evento: desde el 9 de diciembre (Colombia) ya no hay tarjeta en el inicio', () => {
  igual(eventoVencido(bogota('2026-12-08T23:59:00')), false);
  igual(eventoVencido(bogota('2026-12-09T00:00:00')), true);
  igual(tarjetaEvento({ ahora: () => bogota('2026-12-09T08:00:00') }), null);
});

prueba('evento: si la tarjeta sigue abierta a medianoche del 9, se quita sola', async () => {
  let ahora = bogota('2026-12-08T23:59:59');
  const t = tarjetaEvento({ ahora: () => ahora, cada: 10 });
  document.body.append(t);
  ahora = bogota('2026-12-09T00:00:01');
  await new Promise((r) => setTimeout(r, 60));
  igual(t.isConnected, false);
});
