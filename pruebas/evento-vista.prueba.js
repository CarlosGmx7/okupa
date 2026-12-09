import { prueba, igual, verdadero } from './corredor.js';
import { crearMundoFalso } from './nube-falsa.js';
import { almacenEnMemoria } from './pareja.prueba.js';
import { crearPareja, unirse } from '../js/nucleo/pareja.js';
import { APERTURA_EVENTO_MS } from '../js/nucleo/evento.js';
import { crearVistaEvento } from '../js/modulos/evento/vista.js';
import { asegurarAutor, subirMomento, guardarFinal, leerRespuesta, responderSi, marcarListo, estanJuntos } from '../js/modulos/evento/datos.js';
import { hasta, boton } from './diario-pantallas.prueba.js';
import { crearRasca, partePelada } from '../js/modulos/evento/rasca.js';

const textoDe = (div) => div.textContent.replace(/\s+/g, ' ');
const DESPUES = APERTURA_EVENTO_MS + 60000;
const ANTES = APERTURA_EVENTO_MS - 3600000;
const png = () => new File([new Uint8Array([1, 2, 3])], 'f.png', { type: 'image/png' });

async function escenario({ final = { carta: 'Texto de la carta', textoNo: 'Frase del no' }, momentos = 3, sinArchivos = false } = {}) {
  const mundo = crearMundoFalso();
  const almA = almacenEnMemoria();
  const almB = almacenEnMemoria();
  const { codigo } = await crearPareja(mundo.nube('u1'), almA, { nombre: 'Carlos' });
  await unirse(mundo.nube('u2'), almB, { codigo, nombre: 'Yuli' });
  const a = { nube: mundo.nube('u1'), pareja: { codigo, lugar: 'a' }, almacen: almA };
  const b = { nube: mundo.nube('u2'), pareja: { codigo, lugar: 'b' }, almacen: almB };
  await asegurarAutor(a.nube, a.pareja);
  const fechas = ['2025-07-20', '2025-08-09', '2025-08-21'];
  for (let i = 0; i < momentos; i++) {
    const archivos = sinArchivos && i === 1 ? [] : [png()];
    await subirMomento(a.nube, a.pareja, { fecha: fechas[i], titulo: `t${i}`, nota: `n${i}`, archivos }, { orden: i });
  }
  if (final) await guardarFinal(a.nube, a.pareja, final);
  a.otro = b;
  b.otro = a;
  return { a, b };
}

// Por defecto la otra persona ya tocó «empezar» (para empezar hacen falta los dos).
async function abrir(cel, { ahora = DESPUES, reproducir = () => Promise.resolve(), otroListo = true } = {}) {
  if (otroListo && cel.otro) await marcarListo(cel.otro.nube, cel.otro.pareja);
  const div = document.createElement('div');
  document.body.append(div);
  const vista = crearVistaEvento({ ahora: () => ahora, reproducir });
  await vista(div, {}, { almacen: cel.almacen, nube: async () => cel.nube, ir() {}, refrescar() {} });
  return div;
}
const momentos = (div) => [...div.querySelectorAll('.evento-vista-momento')];
async function empezar(div, texto = 'Toca para empezar') {
  await hasta(() => boton(div, texto));
  boton(div, texto).click();
  await hasta(() => momentos(div).length > 0);
}
async function recorrer(div) {
  for (let i = 0; i < momentos(div).length; i++) {
    momentos(div)[i].click();
    await hasta(() => document.querySelector('.evento-vista-escena'));
    boton(document.querySelector('.evento-vista-escena'), 'Cerrar').click();
    await hasta(() => !document.querySelector('.evento-vista-escena'));
  }
}
const limpiar = (div) => { div.remove(); document.querySelectorAll('.evento-vista-escena, .evento-vista-fiesta').forEach((n) => n.remove()); };

prueba('evento vista: antes de la hora, la pareja ve cuándo se abre y nada más', async () => {
  const { b } = await escenario();
  const div = await abrir(b, { ahora: ANTES });
  await hasta(() => textoDe(div).includes('Disponible el 8 de diciembre'));
  igual(momentos(div).length, 0);
  limpiar(div);
});

prueba('evento vista: solo el siguiente momento se puede abrir; al cerrar su escena se desbloquea el otro', async () => {
  const { b } = await escenario();
  const div = await abrir(b);
  await empezar(div);
  igual(momentos(div).map((m) => m.dataset.estado), ['siguiente', 'bloqueado', 'bloqueado']);
  verdadero(textoDe(div).includes('Mes 1'));
  momentos(div)[1].click();
  igual(document.querySelector('.evento-vista-escena'), null);
  momentos(div)[0].click();
  await hasta(() => document.querySelector('.evento-vista-escena'));
  const escena = document.querySelector('.evento-vista-escena');
  await hasta(() => escena.querySelector('img'));
  verdadero(textoDe(escena).includes('t0') && textoDe(escena).includes('n0'));
  boton(escena, 'Cerrar').click();
  await hasta(() => momentos(div)[1].dataset.estado === 'siguiente');
  igual(momentos(div)[0].dataset.estado, 'abierto');
  limpiar(div);
});

prueba('evento vista: la música empieza con el toque de la portada', async () => {
  const { b } = await escenario({ final: { carta: 'c', textoNo: 'n', cancion: new File([new Uint8Array([7])], 'c.mp3', { type: 'audio/mpeg' }) } });
  const sonadas = [];
  const div = await abrir(b, { reproducir: (audio) => { sonadas.push(audio); return Promise.resolve(); } });
  await hasta(() => boton(div, 'Toca para empezar'));
  igual(sonadas.length, 0);
  await empezar(div);
  await hasta(() => sonadas.length === 1);
  verdadero(sonadas[0].loop);
  limpiar(div);
});

prueba('evento vista: tras el último momento, el sobre abre la carta; «No» dice la frase y «Sí» guarda la respuesta', async () => {
  const { b } = await escenario();
  const div = await abrir(b);
  await empezar(div);
  igual(div.querySelector('.evento-vista-sobre'), null);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => div.querySelector('.evento-vista-carta'));
  verdadero(textoDe(div).includes('Texto de la carta'));
  boton(div, 'No').click();
  await hasta(() => textoDe(div).includes('Frase del no'));
  boton(div, 'Sí').click();
  await hasta(() => document.querySelector('.evento-vista-fiesta'));
  let r = null;
  for (let t = 0; t < 2000 && !r; t += 20) { r = await leerRespuesta(b.nube, b.pareja); if (!r) await new Promise((res) => setTimeout(res, 20)); }
  igual([r.si, r.de], [true, 'b']);
  limpiar(div);
});

prueba('evento vista: en el ensayo del autor, «Sí» celebra pero no guarda respuesta', async () => {
  const { a } = await escenario({ momentos: 1 });
  const div = await abrir(a, { ahora: ANTES });
  await empezar(div);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => boton(div, 'Sí'));
  boton(div, 'Sí').click();
  await hasta(() => document.querySelector('.evento-vista-fiesta'));
  await new Promise((res) => setTimeout(res, 50));
  igual(await leerRespuesta(a.nube, a.pareja), null);
  limpiar(div);
});

prueba('evento vista: con respuesta guardada todo está abierto y dice que dijo que sí', async () => {
  const { b } = await escenario();
  await responderSi(b.nube, b.pareja);
  const div = await abrir(b);
  await empezar(div, 'Ver todo desbloqueado');
  igual(momentos(div).map((m) => m.dataset.estado), ['abierto', 'abierto', 'abierto']);
  await hasta(() => textoDe(div).includes('Dijo que sí el'));
  igual(boton(div, 'No'), undefined);
  limpiar(div);
});

prueba('evento vista: un momento sin archivos y un final sin carta no rompen el recorrido', async () => {
  const { b } = await escenario({ final: null, sinArchivos: true });
  const div = await abrir(b);
  await empezar(div);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => div.querySelector('.evento-vista-carta'));
  verdadero(boton(div, 'Sí') && boton(div, 'No'));
  limpiar(div);
});

prueba('evento vista: el botón atrás cierra la escena (sin salir) y el avance se guarda al volver a entrar', async () => {
  const { b } = await escenario();
  let div = await abrir(b);
  await empezar(div);
  momentos(div)[0].click();
  await hasta(() => document.querySelector('.evento-vista-escena'));
  window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  await hasta(() => !document.querySelector('.evento-vista-escena'));
  await hasta(() => momentos(div)[1]?.dataset.estado === 'siguiente');
  limpiar(div);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  div = await abrir(b);
  await empezar(div, 'Ver todo desbloqueado');
  igual(momentos(div).map((m) => m.dataset.estado), ['abierto', 'siguiente', 'bloqueado']);
  limpiar(div);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});

prueba('evento vista: si sale antes de que baje la canción, la canción no suena después', async () => {
  const { b } = await escenario({ final: { carta: 'c', textoNo: 'n', cancion: new File([new Uint8Array([7])], 'c.mp3', { type: 'audio/mpeg' }) } });
  const sonadas = [];
  const lenta = new Proxy(b.nube, { get: (t, k) => (k === 'leer' ? async (ruta, ...r) => {
    if (ruta.includes('evento_partes')) await new Promise((res) => setTimeout(res, 150));
    return t.leer(ruta, ...r);
  } : t[k]) });
  const div = await abrir({ ...b, nube: lenta }, { reproducir: (audio) => { sonadas.push(audio); return Promise.resolve(); } });
  await empezar(div);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await new Promise((res) => setTimeout(res, 400));
  igual(sonadas.length, 0);
  limpiar(div);
});

prueba('evento vista: si el celular no dejó sonar la música, el botón ♪ la arranca', async () => {
  const { b } = await escenario({ final: { carta: 'c', textoNo: 'n', cancion: new File([new Uint8Array([7])], 'c.mp3', { type: 'audio/mpeg' }) } });
  const sonadas = [];
  const div = await abrir(b, { reproducir: (audio) => { sonadas.push(audio); return Promise.reject(new Error('bloqueado')); } });
  await empezar(div);
  await hasta(() => sonadas.length === 1);
  const musica = div.querySelector('.evento-vista-musica');
  await hasta(() => !musica.hidden);
  musica.click();
  await hasta(() => sonadas.length === 2);
  limpiar(div);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});

prueba('evento vista: la carta se escribe palabra por palabra y el sobre lo trae un gatito', async () => {
  const { b } = await escenario({ final: { carta: 'Uno dos tres\ncuatro cinco', textoNo: 'x' }, momentos: 1 });
  const div = await abrir(b);
  await empezar(div);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  verdadero(div.querySelector('.evento-vista-llegada .evento-gato'), 'falta el gatito que trae el sobre');
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => div.querySelector('.evento-vista-carta'));
  const palabras = [...div.querySelectorAll('.evento-vista-palabra')];
  igual(palabras.map((p) => p.textContent.trim()), ['Uno', 'dos', 'tres', 'cuatro', 'cinco']);
  verdadero(parseFloat(palabras[4].style.animationDelay) > parseFloat(palabras[0].style.animationDelay));
  limpiar(div);
});

prueba('evento vista: al cerrar la escena, la polaroid se revela', async () => {
  const { b } = await escenario();
  const div = await abrir(b);
  await empezar(div);
  momentos(div)[0].click();
  await hasta(() => document.querySelector('.evento-vista-escena'));
  boton(document.querySelector('.evento-vista-escena'), 'Cerrar').click();
  await hasta(() => momentos(div)[0].dataset.estado === 'abierto');
  verdadero(momentos(div)[0].classList.contains('revelando'));
  igual(momentos(div)[1].classList.contains('revelando'), false);
  limpiar(div);
});

prueba('evento vista: con avance guardado se puede recorrer desde el inicio otra vez', async () => {
  const { b } = await escenario();
  b.almacen.escribir(`okupa:evento:abiertos:${b.pareja.codigo}`, 2);
  const div = await abrir(b);
  await hasta(() => boton(div, 'Ver todo desbloqueado'));
  igual(boton(div, 'Toca para empezar'), undefined);
  await empezar(div, 'Recorrer desde el inicio');
  igual(momentos(div).map((m) => m.dataset.estado), ['siguiente', 'bloqueado', 'bloqueado']);
  limpiar(div);
});

prueba('evento vista: si ya dijo que sí, repetir recorre todo y la carta termina con «Dijo que sí» sin preguntar', async () => {
  const { b } = await escenario({ momentos: 2 });
  await responderSi(b.nube, b.pareja);
  const div = await abrir(b);
  await empezar(div, 'Recorrer desde el inicio');
  igual(momentos(div).map((m) => m.dataset.estado), ['siguiente', 'bloqueado']);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => textoDe(div).includes('Dijo que sí el'));
  verdadero(div.querySelector('.evento-vista-palabra:not(.fija)'), 'la carta se vuelve a escribir');
  igual(boton(div, 'No'), undefined);
  limpiar(div);
});

prueba('evento vista: la carta escribe una palabra cada 0,14 s', async () => {
  const { b } = await escenario({ final: { carta: 'a b c', textoNo: 'x' }, momentos: 1 });
  const div = await abrir(b);
  await empezar(div);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => div.querySelectorAll('.evento-vista-palabra').length === 3);
  const d = [...div.querySelectorAll('.evento-vista-palabra')].map((p) => parseFloat(p.style.animationDelay));
  igual(Math.round((d[1] - d[0]) * 100), 14);
  limpiar(div);
});

prueba('evento vista: mientras suena un video no se descarga el siguiente momento; al pausarlo sí', async () => {
  const { b } = await escenario({ momentos: 2 });
  const { listarMomentos: listar } = await import('../js/modulos/evento/datos.js');
  const siguiente = (await listar(b.nube, b.pareja))[1].medios[0].id;
  const lecturas = [];
  const espia = new Proxy(b.nube, { get: (t, k) => (k === 'leer' ? (ruta, ...r) => { lecturas.push(ruta); return t.leer(ruta, ...r); } : t[k]) });
  const div = await abrir({ ...b, nube: espia });
  await empezar(div);
  momentos(div)[0].click();
  await hasta(() => document.querySelector('.evento-vista-escena img'));
  const escena = document.querySelector('.evento-vista-escena');
  verdadero(document.body.classList.contains('evento-escena-abierta'), 'el fondo debía pausarse');
  // Los eventos de reproducción no burbujean: la escena los escucha en captura.
  escena.querySelector('.evento-vista-marco img').dispatchEvent(new Event('play'));
  await new Promise((r) => setTimeout(r, 1600));
  igual(lecturas.filter((r) => r.includes(siguiente)).length, 0);
  escena.querySelector('.evento-vista-marco img').dispatchEvent(new Event('pause'));
  await hasta(() => lecturas.some((r) => r.includes(siguiente)));
  boton(escena, 'Cerrar').click();
  await hasta(() => !document.querySelector('.evento-vista-escena'));
  igual(document.body.classList.contains('evento-escena-abierta'), false);
  limpiar(div);
});

prueba('evento vista: en la carta hay un botón para volver a los momentos', async () => {
  const { b } = await escenario({ momentos: 1 });
  const div = await abrir(b);
  await empezar(div);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => div.querySelector('.evento-vista-carta'));
  const volver = boton(div, 'Volver a los momentos');
  verdadero(volver, 'falta el botón');
  verdadero(div.querySelector('.evento-vista').classList.contains('evento-vista-oscuro'));
  volver.click();
  await hasta(() => !div.querySelector('.evento-vista').classList.contains('evento-vista-oscuro'));
  igual(boton(div, 'Volver a los momentos'), undefined);
  verdadero(div.querySelector('.evento-vista-carta'), 'la carta sigue ahí abajo');
  igual(momentos(div).length, 1);
  limpiar(div);
});

prueba('evento rasca: partePelada cuenta qué parte de la capa ya es transparente', () => {
  const datos = new Uint8ClampedArray(4 * 4); // 4 píxeles RGBA
  datos[3] = 255; datos[7] = 255; // 2 opacos, 2 transparentes
  igual(partePelada(datos), 0.5);
});

prueba('evento rasca: al raspar con el dedo se descubre el premio', async () => {
  const r = crearRasca('Premio secreto');
  document.body.append(r);
  const capa = r.querySelector('canvas');
  await hasta(() => capa.width > 0);
  verdadero(!r.classList.contains('revelada'));
  const caja = capa.getBoundingClientRect();
  const ev = (tipo, x, y) => capa.dispatchEvent(new PointerEvent(tipo, { clientX: caja.left + x, clientY: caja.top + y, bubbles: true, pointerId: 1 }));
  ev('pointerdown', 2, 2);
  for (let y = 4; y < caja.height; y += 14) for (let x = 0; x <= caja.width; x += 10) ev('pointermove', x, y);
  ev('pointerup', caja.width - 2, caja.height - 2);
  await hasta(() => r.classList.contains('revelada'));
  verdadero(r.textContent.includes('Premio secreto'));
  r.remove();
});

prueba('evento rasca: el botón «Descubrir» lo revela sin raspar', async () => {
  const r = crearRasca('Otro premio');
  document.body.append(r);
  boton(r, 'Descubrir').click();
  verdadero(r.classList.contains('revelada'));
  r.remove();
});

prueba('evento vista: con premio, tras el «Sí» aparece el rasca y gana; sin premio, no', async () => {
  const { b } = await escenario({ final: { carta: 'c', textoNo: 'n', premio: 'Un premio' }, momentos: 1 });
  const div = await abrir(b);
  await empezar(div);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => boton(div, 'Sí'));
  boton(div, 'Sí').click();
  await hasta(() => document.querySelector('.evento-vista-fiesta .evento-rasca'));
  verdadero(document.querySelector('.evento-vista-fiesta').textContent.includes('Un premio'));
  limpiar(div);
  const otro = await escenario({ momentos: 1 });
  const div2 = await abrir(otro.b);
  await empezar(div2);
  await recorrer(div2);
  await hasta(() => div2.querySelector('.evento-vista-sobre'));
  div2.querySelector('.evento-vista-sobre').click();
  await hasta(() => boton(div2, 'Sí'));
  boton(div2, 'Sí').click();
  await hasta(() => document.querySelector('.evento-vista-fiesta'));
  igual(document.querySelector('.evento-vista-fiesta .evento-rasca'), null);
  limpiar(div2);
});

prueba('evento vista: si ya dijo que sí, el rasca y gana queda debajo de «Dijo que sí» para verlo otra vez', async () => {
  const { b } = await escenario({ final: { carta: 'c', textoNo: 'n', premio: 'Un premio' }, momentos: 1 });
  await responderSi(b.nube, b.pareja);
  const div = await abrir(b);
  await empezar(div, 'Ver todo desbloqueado');
  await hasta(() => div.querySelector('.evento-vista-carta .evento-rasca'));
  limpiar(div);
});

prueba('evento vista: las flechas de la esquina saltan la escritura de la carta y muestran todo ya', async () => {
  const { b } = await escenario({ final: { carta: 'una carta con varias palabras para escribir', textoNo: 'x' }, momentos: 1 });
  const div = await abrir(b);
  await empezar(div);
  await recorrer(div);
  await hasta(() => div.querySelector('.evento-vista-sobre'));
  div.querySelector('.evento-vista-sobre').click();
  await hasta(() => div.querySelector('.evento-vista-carta'));
  const saltar = div.querySelector('.evento-vista-carta .evento-vista-saltar');
  verdadero(saltar, 'faltan las flechas');
  igual(saltar.getAttribute('aria-label'), 'Saltar la animación');
  saltar.click();
  const carta = div.querySelector('.evento-vista-carta');
  verdadero(carta.classList.contains('saltada'));
  // Con «saltada», el CSS quita la animación (y su retraso) a palabras, botones, «Dijo que sí» y rasca.
  const css = (await (await fetch('css/componentes.css')).text()).replace(/\s+/g, ' ');
  for (const parte of ['palabra', 'botones', 'dijo', 'rasca-tras']) {
    verdadero(css.includes(`.evento-vista-carta.saltada .evento-vista-${parte}`), `falta quitar la animación de ${parte}`);
  }
  verdadero(/\.evento-vista-carta\.saltada \.evento-vista-rasca-tras \{ animation: none !important; \}/.test(css));
  igual(div.querySelector('.evento-vista-saltar'), null);
  verdadero(boton(div, 'Sí'), 'el Sí queda a la mano');
  limpiar(div);
});

prueba('evento vista: con la carta ya escrita (sin animación) no salen las flechas', async () => {
  const { b } = await escenario({ momentos: 1 });
  await responderSi(b.nube, b.pareja);
  const div = await abrir(b);
  await empezar(div, 'Ver todo desbloqueado');
  await hasta(() => div.querySelector('.evento-vista-carta'));
  igual(div.querySelector('.evento-vista-saltar'), null);
  limpiar(div);
});

prueba('evento: estanJuntos pide los dos «listo» con horas a menos de 90 s', () => {
  const t = 1_000_000;
  verdadero(estanJuntos({ listo: true, en: t }, { listo: true, en: t + 89_000 }));
  verdadero(!estanJuntos({ listo: true, en: t }, { listo: true, en: t + 91_000 }));
  verdadero(!estanJuntos({ listo: true, en: t }, null));
  verdadero(!estanJuntos(null, { listo: true, en: t }));
  verdadero(!estanJuntos({ listo: true, en: null }, { listo: true, en: t }));
  verdadero(estanJuntos({ listo: true, en: { toMillis: () => t } }, { listo: true, en: { seconds: t / 1000 } }));
});

prueba('evento vista: para empezar tocan los dos; con uno solo espera, y empieza en los dos celulares', async () => {
  const { a, b } = await escenario();
  const divA = await abrir(a, { otroListo: false });
  await hasta(() => boton(divA, 'Toca para empezar'));
  boton(divA, 'Toca para empezar').click();
  await hasta(() => textoDe(divA).includes('Esperando a tu pareja'));
  await new Promise((r) => setTimeout(r, 80));
  igual(momentos(divA).length, 0);
  const divB = await abrir(b, { otroListo: false });
  await hasta(() => boton(divB, 'Toca para empezar'));
  boton(divB, 'Toca para empezar').click();
  await hasta(() => momentos(divB).length === 3);
  await hasta(() => momentos(divA).length === 3);
  limpiar(divA);
  limpiar(divB);
});

prueba('evento vista: mientras espera, «Cancelar» vuelve a la portada', async () => {
  const { a } = await escenario({ momentos: 1 });
  const div = await abrir(a, { otroListo: false });
  await hasta(() => boton(div, 'Toca para empezar'));
  boton(div, 'Toca para empezar').click();
  await hasta(() => boton(div, 'Cancelar'));
  boton(div, 'Cancelar').click();
  await hasta(() => boton(div, 'Toca para empezar') && !textoDe(div).includes('Esperando a tu pareja'));
  limpiar(div);
});
