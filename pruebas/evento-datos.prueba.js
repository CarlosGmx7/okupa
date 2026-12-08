import { prueba, igual, verdadero } from './corredor.js';
import { crearMundoFalso } from './nube-falsa.js';
import { almacenEnMemoria } from './pareja.prueba.js';
import { crearPareja, unirse } from '../js/nucleo/pareja.js';
import {
  partirBase64, unirBase64, TOPE_ARCHIVO, tipoDe, asegurarAutor, subirMomento, listarMomentos, borrarMomento, leerMedio,
  guardarFinal, leerFinal, leerRespuesta, responderSi, mesDe, editarMomento,
} from '../js/modulos/evento/datos.js';

async function dosCelulares() {
  const mundo = crearMundoFalso();
  const { codigo } = await crearPareja(mundo.nube('u1'), almacenEnMemoria(), { nombre: 'Carlos' });
  await unirse(mundo.nube('u2'), almacenEnMemoria(), { codigo, nombre: 'Yuli' });
  return { mundo, codigo, a: mundo.nube('u1'), b: mundo.nube('u2'), parejaA: { codigo, lugar: 'a' }, parejaB: { codigo, lugar: 'b' } };
}
const archivo = (bytes, type, name) => Object.assign(new Blob([new Uint8Array(bytes)], { type }), { name });
const bytesDe = async (blob) => [...new Uint8Array(await blob.arrayBuffer())];

prueba('evento: partir y unir base64 da lo mismo', () => {
  const texto = 'A'.repeat(1500001);
  const partes = partirBase64(texto, 700000);
  igual(partes.length, 3);
  verdadero(partes.every((p) => p.length <= 700000));
  igual(unirBase64(partes), texto);
  igual(partirBase64(''), ['']);
});

prueba('evento: tipoDe reconoce foto, video y audio', () => {
  igual(tipoDe({ type: 'image/jpeg' }), 'foto');
  igual(tipoDe({ type: 'video/mp4' }), 'video');
  igual(tipoDe({ type: 'audio/mpeg' }), 'audio');
  igual(tipoDe({ type: 'application/pdf' }), null);
  igual(TOPE_ARCHIVO, 20 * 1024 * 1024);
});

prueba('evento: asegurarAutor crea meta una vez y respeta al primero', async () => {
  const { a, b, parejaA, parejaB, codigo } = await dosCelulares();
  igual(await asegurarAutor(a, parejaA), 'a');
  igual(await asegurarAutor(b, parejaB), 'a');
  igual(await a.leer(`parejas/${codigo}/evento/meta`), { autor: 'a' });
});

prueba('evento: subirMomento guarda partes y el momento; leerMedio devuelve los mismos bytes', async () => {
  const { a, parejaA } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  const video = archivo([1, 2, 3, 250], 'video/mp4', 'v.mp4');
  const audio = archivo([9, 8, 7], 'audio/mpeg', 'a.mp3');
  const progreso = [];
  const r = await subirMomento(a, parejaA, { fecha: '2025-07-20', titulo: 'Inicio', nota: 'Hola', archivos: [video, audio] },
    { orden: 0, alProgreso: (h, t) => progreso.push([h, t]) });
  igual(r.rechazados, []);
  igual(progreso.at(-1), [2, 2]);
  const lista = await listarMomentos(a, parejaA);
  igual(lista.length, 1);
  igual([lista[0].id, lista[0].fecha, lista[0].titulo, lista[0].nota, lista[0].orden], [r.id, '2025-07-20', 'Inicio', 'Hola', 0]);
  igual(lista[0].medios.map((m) => [m.tipo, m.mime, m.partes]), [['video', 'video/mp4', 1], ['audio', 'audio/mpeg', 1]]);
  const leido = await leerMedio(a, parejaA, lista[0].medios[0]);
  igual(leido.type, 'video/mp4');
  igual(await bytesDe(leido), [1, 2, 3, 250]);
});

prueba('evento: un archivo de más de 20 MB queda en rechazados y no se sube', async () => {
  const { a, parejaA } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  const grande = { size: TOPE_ARCHIVO + 1, type: 'video/mp4', name: 'grande.mp4' };
  const r = await subirMomento(a, parejaA, { fecha: '2025-08-09', titulo: '', nota: '', archivos: [grande, archivo([5], 'audio/ogg', 'b.ogg')] }, { orden: 1 });
  igual(r.rechazados, ['grande.mp4']);
  const [m] = await listarMomentos(a, parejaA);
  igual(m.medios.length, 1);
});

prueba('evento: listar ordena por fecha y luego por orden', async () => {
  const { a, parejaA } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  const uno = (fecha, orden, titulo) => subirMomento(a, parejaA, { fecha, titulo, nota: '', archivos: [archivo([1], 'audio/ogg', 'x.ogg')] }, { orden });
  await uno('2025-08-21', 2, 'c');
  await uno('2025-07-20', 5, 'a');
  await uno('2025-08-21', 1, 'b');
  igual((await listarMomentos(a, parejaA)).map((m) => m.titulo), ['a', 'b', 'c']);
});

prueba('evento: borrarMomento quita el momento y sus partes', async () => {
  const { a, parejaA, codigo } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  await subirMomento(a, parejaA, { fecha: '2025-09-14', titulo: 'gym', nota: '', archivos: [archivo([1, 2], 'video/mp4', 'g.mp4')] }, { orden: 0 });
  const [m] = await listarMomentos(a, parejaA);
  await borrarMomento(a, parejaA, m);
  igual(await listarMomentos(a, parejaA), []);
  igual(await a.listar(`parejas/${codigo}/evento_partes`), []);
});

prueba('evento: si la nube no responde, subirMomento falla a tiempo y dice qué archivo', async () => {
  const { a, parejaA } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  const colgada = new Proxy(a, { get: (t, k) => (k === 'escribir' ? () => new Promise(() => {}) : t[k]) });
  let error = null;
  try {
    await subirMomento(colgada, parejaA, { fecha: '2025-07-20', archivos: [archivo([1], 'video/mp4', 'v.mp4')] }, { limiteMs: 30 });
  } catch (e) { error = e; }
  verdadero(error, 'debía fallar');
  igual(error.archivo, 'v.mp4');
});

prueba('evento: al reintentar un momento no se vuelven a subir los archivos que ya estaban', async () => {
  const { a, parejaA } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  let escrituras = 0;
  let fallar = true;
  const conFalla = new Proxy(a, { get: (t, k) => (k === 'escribir' ? (ruta, ...r) => {
    if (fallar && ruta.includes('evento_partes') && escrituras >= 1) return Promise.reject(new Error('red'));
    escrituras += 1;
    return t.escribir(ruta, ...r);
  } : t[k]) });
  const hechos = [];
  const momento = { fecha: '2025-07-20', archivos: [archivo([1], 'video/mp4', 'uno.mp4'), archivo([2], 'video/mp4', 'dos.mp4')] };
  let error = null;
  try { await subirMomento(conFalla, parejaA, momento, { hechos }); } catch (e) { error = e; }
  igual(error?.archivo, 'dos.mp4');
  igual(hechos.filter(Boolean).length, 1);
  fallar = false;
  escrituras = 0;
  await subirMomento(conFalla, parejaA, momento, { hechos });
  igual(escrituras, 2); // solo la parte de «dos» y el momento
  const [m] = await listarMomentos(a, parejaA);
  igual(m.medios.length, 2);
  igual(await bytesDe(await leerMedio(a, parejaA, m.medios[0])), [1]);
});

prueba('evento: mesDe cuenta meses completos desde la primera fecha, empezando en 1', () => {
  igual(mesDe('2025-07-20', '2025-07-20'), 1);
  igual(mesDe('2025-08-19', '2025-07-20'), 1);
  igual(mesDe('2025-08-20', '2025-07-20'), 2);
  igual(mesDe('2025-12-08', '2025-07-20'), 5);
});

prueba('evento: guardarFinal guarda carta, frase y canción; sin canción nueva conserva la anterior', async () => {
  const { a, parejaA } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  await guardarFinal(a, parejaA, { carta: 'texto', textoNo: 'otra', cancion: archivo([9, 8, 7], 'audio/mpeg', 'c.mp3') });
  let f = await leerFinal(a, parejaA);
  igual([f.carta, f.textoNo, f.cancion.tipo], ['texto', 'otra', 'audio']);
  igual(await bytesDe(await leerMedio(a, parejaA, f.cancion)), [9, 8, 7]);
  await guardarFinal(a, parejaA, { carta: 'texto 2', textoNo: 'otra' });
  f = await leerFinal(a, parejaA);
  igual(f.carta, 'texto 2');
  igual(await bytesDe(await leerMedio(a, parejaA, f.cancion)), [9, 8, 7]);
  igual(await leerFinal(a, { codigo: 'ZZZZZZ', lugar: 'a' }), null);
});

prueba('evento: guardarFinal guarda el premio del rasca y gana; sin premio nuevo conserva el anterior', async () => {
  const { a, parejaA } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  await guardarFinal(a, parejaA, { carta: 'c', textoNo: 'n', premio: 'x'.repeat(400) });
  igual((await leerFinal(a, parejaA)).premio, 'x'.repeat(300));
  await guardarFinal(a, parejaA, { carta: 'c', textoNo: 'n', premio: 'Premio' });
  await guardarFinal(a, parejaA, { carta: 'c 2', textoNo: 'n' });
  igual((await leerFinal(a, parejaA)).premio, 'Premio');
  await guardarFinal(a, parejaA, { carta: 'c 2', textoNo: 'n', premio: '' });
  igual((await leerFinal(a, parejaA)).premio, '');
});

prueba('evento: responderSi guarda la respuesta de quien responde', async () => {
  const { b, parejaB } = await dosCelulares();
  igual(await leerRespuesta(b, parejaB), null);
  await responderSi(b, parejaB);
  const r = await leerRespuesta(b, parejaB);
  igual([r.si, r.de], [true, 'b']);
  verdadero(r.en);
});

prueba('evento: editarMomento cambia textos, agrega y quita archivos sin tocar el resto', async () => {
  const { a, parejaA, mundo } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  await subirMomento(a, parejaA, { fecha: '2025-07-20', titulo: 'viejo', nota: 'n', archivos: [archivo([1], 'video/mp4', 'uno.mp4'), archivo([2], 'video/mp4', 'dos.mp4')] }, { orden: 3 });
  const [m] = await listarMomentos(a, parejaA);
  const quitado = m.medios[0];
  const r = await editarMomento(a, parejaA, m, {
    fecha: '2025-07-21', titulo: 'nuevo', nota: 'otra', quitar: [quitado.id],
    agregar: [archivo([3], 'video/mp4', 'tres.mp4'), Object.assign(new Blob([new Uint8Array(TOPE_ARCHIVO + 1)], { type: 'video/mp4' }), { name: 'enorme.mp4' })],
  });
  igual(r.rechazados, ['enorme.mp4']);
  const [e] = await listarMomentos(a, parejaA);
  igual([e.id, e.orden, e.fecha, e.titulo, e.nota], [m.id, 3, '2025-07-21', 'nuevo', 'otra']);
  igual(e.medios.length, 2);
  igual(await bytesDe(await leerMedio(a, parejaA, e.medios[0])), [2]);
  igual(await bytesDe(await leerMedio(a, parejaA, e.medios[1])), [3]);
  igual(await a.leer(`parejas/${parejaA.codigo}/evento_partes/${quitado.id}_0`), null);
});

prueba('evento: un archivo de varias partes se lee con los mismos bytes', async () => {
  const { a, parejaA } = await dosCelulares();
  await asegurarAutor(a, parejaA);
  const bytes = new Uint8Array(1200000);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + 7) % 256;
  await subirMomento(a, parejaA, { fecha: '2025-09-12', archivos: [Object.assign(new Blob([bytes], { type: 'video/mp4' }), { name: 'v.mp4' })] }, { orden: 0 });
  const [m] = await listarMomentos(a, parejaA);
  verdadero(m.medios[0].partes >= 3, `partes: ${m.medios[0].partes}`);
  const leidos = new Uint8Array(await (await leerMedio(a, parejaA, m.medios[0])).arrayBuffer());
  igual(leidos.length, bytes.length);
  verdadero(leidos.every((b, i) => b === bytes[i]), 'bytes distintos');
});
