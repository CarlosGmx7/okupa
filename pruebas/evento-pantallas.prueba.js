import { prueba, igual, verdadero } from './corredor.js';
import { crearMundoFalso } from './nube-falsa.js';
import { almacenEnMemoria } from './pareja.prueba.js';
import { crearPareja, unirse } from '../js/nucleo/pareja.js';
import { crearPantallasEvento } from '../js/modulos/evento/pantallas.js';
import { listarMomentos, asegurarAutor, subirMomento, TOPE_ARCHIVO, leerFinal, guardarFinal } from '../js/modulos/evento/datos.js';
import evento from '../js/modulos/evento/modulo.js';
import { hasta, boton } from './diario-pantallas.prueba.js';

const textoDe = (div) => div.textContent.replace(/\s+/g, ' ');

async function dosCelulares({ confirmar = () => true } = {}) {
  const mundo = crearMundoFalso();
  const almA = almacenEnMemoria();
  const almB = almacenEnMemoria();
  const { codigo } = await crearPareja(mundo.nube('u1'), almA, { nombre: 'Carlos' });
  await unirse(mundo.nube('u2'), almB, { codigo, nombre: 'Yuli' });
  const ctxDe = (uid, almacen) => ({ almacen, nube: async () => mundo.nube(uid), ir() {}, refrescar() {} });
  return {
    pantallas: crearPantallasEvento({ confirmar }),
    a: { ctx: ctxDe('u1', almA), nube: mundo.nube('u1'), pareja: { codigo, lugar: 'a' } },
    b: { ctx: ctxDe('u2', almB), nube: mundo.nube('u2'), pareja: { codigo, lugar: 'b' } },
  };
}

function elegir(div, archivos) {
  const input = div.querySelector('input[type="file"]');
  const dt = new DataTransfer();
  archivos.forEach((f) => dt.items.add(f));
  input.files = dt.files;
  input.dispatchEvent(new Event('change'));
}
function llenar(div, { fecha, titulo = '', nota = '' }) {
  div.querySelector('input[type="date"]').value = fecha;
  div.querySelector('input.evento-preparar-titulo').value = titulo;
  div.querySelector('textarea').value = nota;
}
const video = (nombre = 'v.mp4', bytes = [1, 2, 3]) => new File([new Uint8Array(bytes)], nombre, { type: 'video/mp4' });

async function abrir(cel, pantallas) {
  const div = document.createElement('div');
  document.body.append(div);
  await pantallas.preparar(div, {}, cel.ctx);
  await hasta(() => div.querySelector('input[type="date"]') || textoDe(div).includes('no está disponible'));
  return div;
}

prueba('evento pantalla: Continuar agrega el momento a pendientes y limpia el formulario', async () => {
  const { a, pantallas } = await dosCelulares();
  const div = await abrir(a, pantallas);
  llenar(div, { fecha: '2025-07-20', titulo: 'Inicio' });
  elegir(div, [video()]);
  boton(div, 'Continuar').click();
  await hasta(() => div.querySelectorAll('.evento-preparar-pendiente').length === 1);
  verdadero(textoDe(div.querySelector('.evento-preparar-pendiente')).includes('Inicio'));
  igual(div.querySelector('input[type="date"]').value, '');
  igual(div.querySelector('input[type="file"]').files.length, 0);
  div.remove();
});

prueba('evento pantalla: sin fecha o sin archivos, Continuar avisa y no agrega', async () => {
  const { a, pantallas } = await dosCelulares();
  const div = await abrir(a, pantallas);
  elegir(div, [video()]);
  boton(div, 'Continuar').click();
  await hasta(() => textoDe(div).includes('Pon la fecha'));
  llenar(div, { fecha: '2025-07-20' });
  elegir(div, []);
  boton(div, 'Continuar').click();
  await hasta(() => textoDe(div).includes('Elige al menos un archivo'));
  igual(div.querySelectorAll('.evento-preparar-pendiente').length, 0);
  div.remove();
});

prueba('evento pantalla: Finalizar sube los pendientes en orden y los muestra como guardados', async () => {
  const { a, pantallas } = await dosCelulares();
  const div = await abrir(a, pantallas);
  for (const [fecha, titulo] of [['2025-07-20', 'uno'], ['2025-08-09', 'dos']]) {
    llenar(div, { fecha, titulo });
    elegir(div, [video()]);
    boton(div, 'Continuar').click();
  }
  await hasta(() => div.querySelectorAll('.evento-preparar-pendiente').length === 2);
  boton(div, 'Finalizar').click();
  await hasta(() => div.querySelectorAll('.evento-preparar-guardado').length === 2, 4000);
  igual(div.querySelectorAll('.evento-preparar-pendiente').length, 0);
  const lista = await listarMomentos(a.nube, a.pareja);
  igual(lista.map((m) => [m.titulo, m.orden]), [['uno', 0], ['dos', 1]]);
  div.remove();
});

prueba('evento pantalla: un archivo de más de 20 MB sale en el aviso y el resto se sube', async () => {
  const { a, pantallas } = await dosCelulares();
  const div = await abrir(a, pantallas);
  llenar(div, { fecha: '2025-09-12', titulo: 'video' });
  elegir(div, [new File([new Uint8Array(TOPE_ARCHIVO + 1)], 'enorme.mp4', { type: 'video/mp4' }), video('chico.mp4')]);
  boton(div, 'Continuar').click();
  boton(div, 'Finalizar').click();
  await hasta(() => textoDe(div).includes('enorme.mp4'), 4000);
  verdadero(textoDe(div).includes('más de 20 MB'), textoDe(div));
  const [m] = await listarMomentos(a.nube, a.pareja);
  igual(m.medios.length, 1);
  div.remove();
});

prueba('evento pantalla: si no eres el autor dice que no está disponible y no muestra el formulario', async () => {
  const { a, b, pantallas } = await dosCelulares();
  await asegurarAutor(a.nube, a.pareja);
  const div = await abrir(b, pantallas);
  verdadero(textoDe(div).includes('Esta sección no está disponible.'), textoDe(div));
  igual(div.querySelector('input[type="file"]'), null);
  div.remove();
});

prueba('evento pantalla: Borrar un guardado pide confirmar y lo quita', async () => {
  const preguntas = [];
  const { a, pantallas } = await dosCelulares({ confirmar: (t) => { preguntas.push(t); return true; } });
  await asegurarAutor(a.nube, a.pareja);
  await subirMomento(a.nube, a.pareja, { fecha: '2025-09-14', titulo: 'gym', nota: '', archivos: [video()] }, { orden: 0 });
  const div = await abrir(a, pantallas);
  await hasta(() => div.querySelectorAll('.evento-preparar-guardado').length === 1);
  boton(div, 'Borrar').click();
  await hasta(() => div.querySelectorAll('.evento-preparar-guardado').length === 0);
  igual(preguntas.length, 1);
  igual(await listarMomentos(a.nube, a.pareja), []);
  div.remove();
});

prueba('evento: modulos.json tiene evento y no tiene acceso en el inicio', async () => {
  const lista = await (await fetch('modulos.json')).json();
  verdadero(lista.includes('evento'));
  igual(evento.id, 'evento');
  igual(evento.accesoJuntos, undefined);
  igual(evento.tarjetasInicio, undefined);
  igual(typeof evento.rutas.preparar, 'function');
});

prueba('evento pantalla: con pendientes, «← Inicio» pregunta y si dices que no se queda', async () => {
  const preguntas = [];
  const { a, pantallas } = await dosCelulares({ confirmar: (t) => { preguntas.push(t); return false; } });
  const div = await abrir(a, pantallas);
  const volver = div.querySelector('a.volver');
  const ev1 = new MouseEvent('click', { cancelable: true, bubbles: true });
  volver.dispatchEvent(ev1);
  igual(ev1.defaultPrevented, false); // sin pendientes no pregunta
  llenar(div, { fecha: '2025-07-20' });
  elegir(div, [video()]);
  boton(div, 'Continuar').click();
  const ev2 = new MouseEvent('click', { cancelable: true, bubbles: true });
  volver.dispatchEvent(ev2);
  igual(ev2.defaultPrevented, true);
  igual(preguntas.length, 1);
  div.remove();
});

prueba('evento pantalla: el final (carta, frase del no y canción) se guarda y vuelve relleno', async () => {
  const { a, pantallas } = await dosCelulares();
  let div = await abrir(a, pantallas);
  await hasta(() => div.querySelector('.evento-preparar-carta'));
  igual(div.querySelector('.evento-preparar-carta').maxLength, 3000);
  igual(div.querySelector('.evento-preparar-no').maxLength, 300);
  div.querySelector('.evento-preparar-carta').value = 'hola carta';
  div.querySelector('.evento-preparar-no').value = 'frase';
  const input = div.querySelector('.evento-preparar-cancion');
  const dt = new DataTransfer();
  dt.items.add(new File([new Uint8Array([1, 2])], 'c.mp3', { type: 'audio/mpeg' }));
  input.files = dt.files;
  boton(div, 'Guardar final').click();
  await hasta(() => textoDe(div).includes('Final guardado.'));
  const f = await leerFinal(a.nube, a.pareja);
  igual([f.carta, f.textoNo, f.cancion?.tipo], ['hola carta', 'frase', 'audio']);
  div.remove();
  div = await abrir(a, pantallas);
  await hasta(() => div.querySelector('.evento-preparar-carta')?.value === 'hola carta');
  igual(div.querySelector('.evento-preparar-no').value, 'frase');
  verdadero(textoDe(div).includes('Canción guardada'));
  div.remove();
});

prueba('evento pantalla: el premio del rasca y gana se guarda con el final y vuelve a aparecer', async () => {
  const { a, pantallas } = await dosCelulares();
  await asegurarAutor(a.nube, a.pareja);
  let div = await abrir(a, pantallas);
  await hasta(() => div.querySelector('.evento-preparar-premio'));
  div.querySelector('.evento-preparar-premio').value = 'el premio';
  boton(div, 'Guardar final').click();
  await hasta(() => textoDe(div).includes('Final guardado.'));
  igual((await leerFinal(a.nube, a.pareja)).premio, 'el premio');
  div.remove();
  div = await abrir(a, pantallas);
  await hasta(() => div.querySelector('.evento-preparar-premio')?.value === 'el premio');
  div.remove();
});

prueba('evento pantalla: Editar un día guardado cambia el título, agrega y quita archivos sin borrarlo', async () => {
  const { a, pantallas } = await dosCelulares();
  await asegurarAutor(a.nube, a.pareja);
  await subirMomento(a.nube, a.pareja, { fecha: '2025-09-14', titulo: 'gym', nota: 'n', archivos: [video('a.mp4'), video('b.mp4')] }, { orden: 0 });
  const [antes] = await listarMomentos(a.nube, a.pareja);
  const div = await abrir(a, pantallas);
  await hasta(() => div.querySelectorAll('.evento-preparar-guardado').length === 1);
  boton(div, 'Editar').click();
  await hasta(() => div.querySelector('.evento-preparar-editor'));
  const ed = div.querySelector('.evento-preparar-editor');
  igual(ed.querySelector('input[type="date"]').value, '2025-09-14');
  igual(ed.querySelector('input.evento-preparar-titulo').value, 'gym');
  igual(ed.querySelectorAll('.evento-preparar-medio').length, 2);
  ed.querySelector('input.evento-preparar-titulo').value = 'en el gym';
  boton(ed.querySelector('.evento-preparar-medio'), 'Quitar').click();
  const input = ed.querySelector('input[type="file"]');
  const dt = new DataTransfer();
  dt.items.add(video('c.mp4'));
  dt.items.add(video('d.mp4'));
  input.files = dt.files;
  input.dispatchEvent(new Event('change'));
  boton(ed, 'Guardar cambios').click();
  await hasta(() => !div.querySelector('.evento-preparar-editor') && textoDe(div).includes('en el gym'), 4000);
  const [m] = await listarMomentos(a.nube, a.pareja);
  igual([m.id, m.titulo, m.medios.length], [antes.id, 'en el gym', 3]);
  verdadero(textoDe(div).includes('3 archivos'));
  div.remove();
});
