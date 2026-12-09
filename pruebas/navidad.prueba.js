import { prueba, igual, verdadero } from './corredor.js';
import { almacenEnMemoria } from './pareja.prueba.js';
import { TEMAS, leerAjustes, cambiarAjuste } from '../js/nucleo/ajustes.js';
import { aplicarTema, COLOR_BARRA } from '../js/nucleo/tema.js';
import { enTemporada, ajustarTemporada, ponerNieve, decoracionInicio } from '../js/nucleo/navidad.js';
import { pantallaInicio } from '../js/nucleo/inicio.js';
import { pantallaAjustes } from '../js/nucleo/pantalla-ajustes.js';

const bogota = (texto) => Date.parse(`${texto}-05:00`);

prueba('navidad: es un tema más de Ajustes', () => {
  verdadero(TEMAS.includes('navidad'));
  const a = almacenEnMemoria();
  igual(cambiarAjuste(a, 'tema', 'navidad').tema, 'navidad');
  igual(leerAjustes(a).tema, 'navidad');
});

prueba('navidad: la temporada va del 1 de diciembre al 6 de enero (hora de Colombia)', () => {
  verdadero(enTemporada(bogota('2026-12-01T00:00:00')));
  verdadero(enTemporada(bogota('2026-12-24T20:00:00')));
  verdadero(enTemporada(bogota('2027-01-06T23:59:00')));
  verdadero(!enTemporada(bogota('2027-01-07T00:00:00')));
  verdadero(!enTemporada(bogota('2026-11-30T23:59:00')));
});

prueba('navidad: en temporada se pone sola una vez; si después eligen otro tema, se respeta', () => {
  const a = almacenEnMemoria();
  ajustarTemporada(a, bogota('2026-12-09T08:00:00'));
  igual(leerAjustes(a).tema, 'navidad');
  cambiarAjuste(a, 'tema', 'grafito');
  ajustarTemporada(a, bogota('2026-12-10T08:00:00'));
  igual(leerAjustes(a).tema, 'grafito');
});

prueba('navidad: después del 6 de enero vuelve al tema que tenía antes', () => {
  const a = almacenEnMemoria();
  cambiarAjuste(a, 'tema', 'grafito');
  ajustarTemporada(a, bogota('2026-12-09T08:00:00'));
  igual(leerAjustes(a).tema, 'navidad');
  ajustarTemporada(a, bogota('2027-01-07T08:00:00'));
  igual(leerAjustes(a).tema, 'grafito');
  ajustarTemporada(a, bogota('2027-01-08T08:00:00'));
  igual(leerAjustes(a).tema, 'grafito');
  // Fuera de temporada, alguien que lo tenía puesto sin el cambio automático vuelve a Vino.
  const b = almacenEnMemoria();
  cambiarAjuste(b, 'tema', 'navidad');
  ajustarTemporada(b, bogota('2027-02-01T08:00:00'));
  igual(leerAjustes(b).tema, 'vino');
});

prueba('navidad: aplicarTema pone data-tema y el color de la barra', () => {
  const doc = document.implementation.createHTMLDocument('x');
  const meta = doc.createElement('meta');
  meta.name = 'theme-color';
  doc.head.append(meta);
  aplicarTema('navidad', doc);
  igual(doc.documentElement.dataset.tema, 'navidad');
  igual(meta.content, COLOR_BARRA.navidad);
});

prueba('navidad: la nieve es una sola capa que se pone y se quita', () => {
  ponerNieve(true);
  ponerNieve(true);
  igual(document.querySelectorAll('.navidad-nieve').length, 1);
  igual(document.querySelector('.navidad-nieve').getAttribute('aria-hidden'), 'true');
  ponerNieve(false);
  igual(document.querySelectorAll('.navidad-nieve').length, 0);
});

prueba('navidad: el inicio lleva luces y el árbol con el gato solo con el tema Navidad', () => {
  const a = almacenEnMemoria();
  const pintar = () => { const div = document.createElement('div'); pantallaInicio(div, {}, { modulos: [], almacen: a, ir() {}, refrescar() {} }); return div; };
  let div = pintar();
  igual(div.querySelector('.navidad-luces'), null);
  igual(div.querySelector('.navidad-arbol'), null);
  cambiarAjuste(a, 'tema', 'navidad');
  div = pintar();
  verdadero(div.querySelector('.inicio-cabecera .navidad-luces'), 'faltan las luces arriba');
  verdadero(div.querySelector('.navidad-arbol .navidad-arbol-gato'), 'falta el gato en el árbol');
  verdadero(div.querySelectorAll('.navidad-luces .navidad-bombillo').length >= 8);
  verdadero(div.querySelector('.inicio-cabecera .navidad-gorro'), 'falta el gorro en la foto');
  verdadero(div.querySelectorAll('.navidad-regalo').length >= 2, 'faltan los regalos');
  verdadero([...div.querySelectorAll('.navidad-luces, .navidad-arbol')].every((n) => n.getAttribute('aria-hidden') === 'true'));
});

prueba('navidad: decoracionInicio sin tema Navidad no devuelve nada', () => {
  igual(decoracionInicio('vino'), null);
  verdadero(decoracionInicio('navidad'));
});

prueba('navidad: en Ajustes aparece «Navidad» como tema en temporada y se puede elegir', () => {
  const almacen = almacenEnMemoria();
  const div = document.createElement('div');
  pantallaAjustes(div, {}, { almacen, modulos: [], ir() {}, refrescar() {}, ahora: () => bogota('2026-12-09T08:00:00') });
  const op = div.querySelector('.tema-opcion[data-tema="navidad"]');
  verdadero(op, 'falta la opción');
  op.click();
  igual(leerAjustes(almacen).tema, 'navidad');
  const fuera = document.createElement('div');
  pantallaAjustes(fuera, {}, { almacen: almacenEnMemoria(), modulos: [], ir() {}, refrescar() {}, ahora: () => bogota('2027-03-01T08:00:00') });
  igual(fuera.querySelector('.tema-opcion[data-tema="navidad"]'), null);
  document.documentElement.dataset.tema = 'vino';
});

prueba('navidad: index.html aplica el tema Navidad antes de pintar', async () => {
  const html = await (await fetch('index.html')).text();
  verdadero(html.includes("a.tema === 'navidad'"), 'el script del arranque no conoce el tema');
});
