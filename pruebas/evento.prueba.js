import { prueba, igual, verdadero } from './corredor.js';
import { estadoEvento, tarjetaEvento, eventoVencido, enlacePrepararEvento, APERTURA_EVENTO_MS } from '../js/nucleo/evento.js';

const bogota = (texto) => Date.parse(`${texto}-05:00`);

prueba('evento: se abre el 8 de diciembre de 2026 a las 6:00 p. m. de Colombia', () => {
  igual(APERTURA_EVENTO_MS, bogota('2026-12-08T18:00:00'));
});

prueba('evento: antes del día dice la fecha; la víspera, «mañana»', () => {
  igual(estadoEvento(bogota('2026-12-05T10:00:00')), { abierto: false, detalle: 'Disponible el 8 de diciembre desde las 6:00\u00a0p.\u00a0m.', cuenta: '3 d 08:00:00' });
  igual(estadoEvento(bogota('2026-12-07T00:01:00')), { abierto: false, detalle: 'Disponible mañana desde las 6:00\u00a0p.\u00a0m.', cuenta: '1 d 17:59:00' });
  igual(estadoEvento(bogota('2026-12-07T23:59:00')), { abierto: false, detalle: 'Disponible mañana desde las 6:00\u00a0p.\u00a0m.', cuenta: '18:01:00' });
});

prueba('evento: el mismo día dice «hoy» con la cuenta regresiva', () => {
  igual(estadoEvento(bogota('2026-12-08T00:00:00')), { abierto: false, detalle: 'Hoy desde las 6:00\u00a0p.\u00a0m.', cuenta: '18:00:00' });
  igual(estadoEvento(bogota('2026-12-08T17:15:30')), { abierto: false, detalle: 'Hoy desde las 6:00\u00a0p.\u00a0m.', cuenta: '00:44:30' });
  igual(estadoEvento(bogota('2026-12-08T17:59:59')).cuenta, '00:00:01');
});

prueba('evento: a las 6:00 p. m. ya cuenta como abierto', () => {
  igual(estadoEvento(bogota('2026-12-08T18:00:00')).abierto, true);
  igual(estadoEvento(bogota('2026-12-08T18:00:00')).cuenta, undefined);
});

prueba('evento: la cuenta regresiva va justo debajo del nombre y avanza cada segundo', async () => {
  let ahora = bogota('2026-12-07T21:41:30');
  const t = tarjetaEvento({ ahora: () => ahora });
  document.body.append(t);
  const cuenta = t.querySelector('.evento-titulo').nextElementSibling;
  verdadero(cuenta.classList.contains('evento-cuenta'), 'la cuenta no está debajo del nombre');
  igual(cuenta.textContent, '20:18:30');
  igual(cuenta.getAttribute('aria-hidden'), 'true'); // el lector de pantalla no la anuncia cada segundo
  ahora += 1000;
  await new Promise((r) => setTimeout(r, 1150));
  igual(cuenta.textContent, '20:18:29');
  t.remove();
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

const almacenCon = (pareja) => ({ leer: (k, d) => (k === 'okupa:pareja:actual' ? pareja : d), escribir() {}, borrar() {}, claves: () => [] });
const nubeCon = (meta) => ({ leer: async (ruta) => (ruta.endsWith('/evento/meta') ? meta : null) });

prueba('evento: el enlace discreto de Ajustes sale con pareja y antes del 9 de diciembre', async () => {
  const p = { codigo: 'ABCDEF', lugar: 'a' };
  const ahora = () => bogota('2026-12-07T20:00:00');
  const span = enlacePrepararEvento({ almacen: almacenCon(p), nube: async () => nubeCon(null), ahora });
  igual(span.querySelector('a').getAttribute('href'), '#/evento/preparar');
  igual(enlacePrepararEvento({ almacen: almacenCon(null), nube: async () => nubeCon(null), ahora }), '');
  igual(enlacePrepararEvento({ almacen: almacenCon(p), nube: async () => nubeCon(null), ahora: () => bogota('2026-12-09T08:00:00') }), '');
});

prueba('evento: si el autor es la otra persona, el enlace de Ajustes se quita', async () => {
  const span = enlacePrepararEvento({ almacen: almacenCon({ codigo: 'ABCDEF', lugar: 'b' }), nube: async () => nubeCon({ autor: 'a' }), ahora: () => bogota('2026-12-07T20:00:00') });
  document.body.append(span);
  await new Promise((r) => setTimeout(r, 20));
  igual(span.isConnected, false);
  const mio = enlacePrepararEvento({ almacen: almacenCon({ codigo: 'ABCDEF', lugar: 'a' }), nube: async () => nubeCon({ autor: 'a' }), ahora: () => bogota('2026-12-07T20:00:00') });
  document.body.append(mio);
  await new Promise((r) => setTimeout(r, 20));
  igual(mio.isConnected, true);
  mio.remove();
});

prueba('evento: desde la apertura la tarjeta lleva a #/evento y dice «Toca para abrir»; antes no lleva a ningún lado', async () => {
  const antes = tarjetaEvento({ ahora: () => bogota('2026-12-08T17:00:00') });
  igual(antes.getAttribute('href'), null);
  const despues = tarjetaEvento({ ahora: () => bogota('2026-12-08T18:05:00') });
  igual(despues.getAttribute('href'), '#/evento');
  igual(despues.querySelector('.evento-detalle').textContent, 'Toca para abrir');
  let ahora = bogota('2026-12-08T17:59:59');
  const viva = tarjetaEvento({ ahora: () => ahora, cada: 10 });
  document.body.append(viva);
  ahora = bogota('2026-12-08T18:00:01');
  await new Promise((r) => setTimeout(r, 60));
  igual(viva.getAttribute('href'), '#/evento');
  viva.remove();
});
