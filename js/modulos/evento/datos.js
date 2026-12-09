// Evento especial: guardar y leer los momentos en la nube de la pareja.
// Firestore admite documentos de hasta 1 MiB, así que cada archivo se guarda en base64 partido en trozos.
// Quién puede leer o escribir (y desde cuándo) lo deciden las reglas de Firestore.

export const TOPE_ARCHIVO = 20 * 1024 * 1024;
export const TAM_PARTE = 700000;
const LADO_FOTO = 1600;
const CALIDAD_FOTO = 0.82;

const base = (pareja) => `parejas/${pareja.codigo}`;
const rutaMeta = (pareja) => `${base(pareja)}/evento/meta`;
const rutaMomentos = (pareja) => `${base(pareja)}/evento_momentos`;
const rutaPartes = (pareja) => `${base(pareja)}/evento_partes`;
const rutaFinal = (pareja) => `${base(pareja)}/evento_final/final`;
const rutaRespuesta = (pareja) => `${base(pareja)}/evento_respuesta/respuesta`;
const nuevoId = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/[^a-z0-9]/gi, '');

export function partirBase64(texto, tam = TAM_PARTE) {
  const partes = [];
  for (let i = 0; i < texto.length; i += tam) partes.push(texto.slice(i, i + tam));
  return partes.length ? partes : [''];
}
export const unirBase64 = (partes) => partes.join('');

export async function aBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}
export function deBase64(texto, mime) {
  const binario = atob(texto);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function tipoDe(archivo) {
  const t = archivo?.type || '';
  if (t.startsWith('image/')) return 'foto';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('audio/')) return 'audio';
  return null;
}

// Achica la foto a 1600 px por el lado mayor, en JPEG. Si el navegador no la puede dibujar (p. ej. HEIC),
// devuelve el archivo tal cual.
export async function achicarFoto(archivo, { lado = LADO_FOTO, calidad = CALIDAD_FOTO } = {}) {
  try {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, lado / Math.max(imagen.width, imagen.height));
    const ancho = Math.round(imagen.width * escala);
    const alto = Math.round(imagen.height * escala);
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    lienzo.getContext('2d').drawImage(imagen, 0, 0, ancho, alto);
    imagen.close?.();
    const blob = await new Promise((listo) => lienzo.toBlob(listo, 'image/jpeg', calidad));
    return blob && blob.size < archivo.size ? blob : archivo;
  } catch {
    return archivo;
  }
}

// El autor es quien carga primero; después nadie lo cambia (las reglas no lo dejan).
export async function asegurarAutor(nube, pareja) {
  const meta = await nube.leer(rutaMeta(pareja));
  if (meta?.autor) return meta.autor;
  await nube.escribir(rutaMeta(pareja), { autor: pareja.lugar });
  return pareja.lugar;
}

const LIMITE_ESCRITURA_MS = 60000;

// Firestore no rechaza una escritura sin internet: la deja en cola. Aquí se corta a tiempo para poder avisar.
function aTiempo(promesa, ms) {
  let reloj;
  const corte = new Promise((_, rechazar) => { reloj = setTimeout(() => rechazar(new Error('sin respuesta de la nube')), ms); });
  return Promise.race([promesa, corte]).finally(() => clearTimeout(reloj));
}

// Sube un archivo en partes y devuelve su descripción ({ id, tipo, mime, partes }).
async function subirArchivo(escribir, pareja, blob, tipo, mimeOriginal) {
  const id = nuevoId();
  const partes = partirBase64(await aBase64(blob));
  for (let n = 0; n < partes.length; n++) await escribir(`${rutaPartes(pareja)}/${id}_${n}`, { datos: partes[n] });
  return { id, tipo, mime: blob.type || mimeOriginal, partes: partes.length };
}

// Sube una lista de archivos. `hechos` (un arreglo por lista) recuerda cuáles ya quedaron: al reintentar no se repiten.
// Si algo falla, el error lleva `archivo` con el nombre del que no se pudo subir.
async function subirArchivos(escribir, pareja, archivos, { hechos, alProgreso }) {
  const total = archivos.length;
  for (let i = 0; i < total; i++) {
    if (hechos[i]) { alProgreso(i + 1, total); continue; }
    const archivo = archivos[i];
    const nombre = archivo.name || 'archivo';
    const tipo = tipoDe(archivo);
    try {
      if (!tipo || archivo.size > TOPE_ARCHIVO) {
        hechos[i] = { rechazado: nombre };
      } else {
        const blob = tipo === 'foto' ? await achicarFoto(archivo) : archivo;
        hechos[i] = blob.size > TOPE_ARCHIVO
          ? { rechazado: nombre }
          : { medio: await subirArchivo(escribir, pareja, blob, tipo, archivo.type) };
      }
    } catch (e) {
      throw Object.assign(new Error(`No se pudo subir ${nombre}`), { causa: e, archivo: nombre });
    }
    alProgreso(i + 1, total);
  }
  return {
    medios: hechos.filter((h) => h?.medio).map((h) => h.medio),
    rechazados: hechos.filter((h) => h?.rechazado).map((h) => h.rechazado),
  };
}

// Sube los archivos de un momento (partes primero) y al final el momento. Los que pasan del tope no se suben.
export async function subirMomento(nube, pareja, { fecha, titulo = '', nota = '', archivos = [] },
  { orden = 0, alProgreso = () => {}, hechos = [], limiteMs = LIMITE_ESCRITURA_MS } = {}) {
  const escribir = (ruta, datos) => aTiempo(nube.escribir(ruta, datos), limiteMs);
  const { medios, rechazados } = await subirArchivos(escribir, pareja, archivos, { hechos, alProgreso });
  const id = nuevoId();
  try {
    await escribir(`${rutaMomentos(pareja)}/${id}`, { orden, fecha, titulo, nota, medios });
  } catch (e) {
    throw Object.assign(new Error('No se pudo guardar el momento'), { causa: e, archivo: titulo || fecha });
  }
  return { id, rechazados };
}

// Edita un momento guardado: textos, archivos nuevos y archivos a quitar. Conserva su id y su orden.
// Los archivos quitados se borran de la nube solo después de guardar el momento (si eso falla no se pierde nada).
export async function editarMomento(nube, pareja, momento, { fecha, titulo = '', nota = '', quitar = [], agregar = [] },
  { alProgreso = () => {}, hechos = [], limiteMs = LIMITE_ESCRITURA_MS } = {}) {
  const escribir = (ruta, datos) => aTiempo(nube.escribir(ruta, datos), limiteMs);
  const nuevos = await subirArchivos(escribir, pareja, agregar, { hechos, alProgreso });
  const quedan = (momento.medios || []).filter((x) => !quitar.includes(x.id));
  try {
    await escribir(`${rutaMomentos(pareja)}/${momento.id}`, {
      orden: momento.orden ?? 0, fecha: fecha || momento.fecha, titulo, nota, medios: [...quedan, ...nuevos.medios],
    });
  } catch (e) {
    throw Object.assign(new Error('No se pudo guardar el momento'), { causa: e, archivo: titulo || fecha });
  }
  for (const medio of (momento.medios || []).filter((x) => quitar.includes(x.id))) {
    try {
      for (let n = 0; n < medio.partes; n++) await nube.borrar(`${rutaPartes(pareja)}/${medio.id}_${n}`);
    } catch { /* quedan trozos sueltos sin uso: no afecta lo que se ve */ }
  }
  return { rechazados: nuevos.rechazados };
}

export async function listarMomentos(nube, pareja) {
  return (await nube.listar(rutaMomentos(pareja)))
    .map(({ id, datos }) => ({ ...datos, id }))
    .sort((x, y) => (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : (x.orden ?? 0) - (y.orden ?? 0)));
}

export async function borrarMomento(nube, pareja, momento) {
  for (const medio of momento.medios || []) {
    for (let n = 0; n < medio.partes; n++) await nube.borrar(`${rutaPartes(pareja)}/${medio.id}_${n}`);
  }
  await nube.borrar(`${rutaMomentos(pareja)}/${momento.id}`);
}

// Convierte un trozo de base64 en bytes con el propio navegador (mucho más liviano que hacerlo a mano en JS,
// así no se traba un video que esté sonando). Cada trozo es base64 válido por sí solo (700000 es múltiplo de 4).
async function trozoABlob(texto) {
  if (!texto) return new Blob([]);
  try {
    return await (await fetch(`data:application/octet-stream;base64,${texto}`)).blob();
  } catch {
    return deBase64(texto, 'application/octet-stream');
  }
}

export async function leerMedio(nube, pareja, medio) {
  const trozos = [];
  for (let n = 0; n < medio.partes; n++) {
    trozos.push(await trozoABlob((await nube.leer(`${rutaPartes(pareja)}/${medio.id}_${n}`))?.datos ?? ''));
  }
  return new Blob(trozos, { type: medio.mime });
}

// El final del evento: la carta, la frase si dice que no y la canción de fondo.
// Sin `cancion` (undefined) se conserva la que ya estaba; con null se quita.
export async function guardarFinal(nube, pareja, { carta = '', textoNo = '', cancion, premio } = {}, { limiteMs = LIMITE_ESCRITURA_MS } = {}) {
  const escribir = (ruta, datos) => aTiempo(nube.escribir(ruta, datos), limiteMs);
  // Lo que no viene (canción o premio) se conserva de lo ya guardado.
  const antes = cancion === undefined || premio === undefined ? await leerFinal(nube, pareja) : null;
  let medio = null;
  if (cancion === undefined) {
    medio = antes?.cancion ?? null;
  } else if (cancion) {
    if (tipoDe(cancion) !== 'audio' || cancion.size > TOPE_ARCHIVO) {
      throw Object.assign(new Error('Canción no admitida'), { archivo: cancion.name || 'canción' });
    }
    medio = await subirArchivo(escribir, pareja, cancion, 'audio', cancion.type);
  }
  const textoPremio = premio === undefined ? (antes?.premio ?? '') : String(premio).slice(0, 300);
  await escribir(rutaFinal(pareja), { carta: String(carta).slice(0, 3000), textoNo: String(textoNo).slice(0, 300), cancion: medio, premio: textoPremio });
}

export async function leerFinal(nube, pareja) {
  return (await nube.leer(rutaFinal(pareja))) ?? null;
}

export async function leerRespuesta(nube, pareja) {
  return (await nube.leer(rutaRespuesta(pareja))) ?? null;
}

export async function responderSi(nube, pareja) {
  await nube.escribir(rutaRespuesta(pareja), { si: true, de: pareja.lugar, en: nube.horaServidor() });
}

// Empezar juntos: cada celular marca su «listo» (con la hora del servidor) y escucha el del otro.
export const VENTANA_JUNTOS_MS = 90000;
const rutaInicio = (pareja, lugar) => `parejas/${pareja.codigo}/evento_inicio/${lugar}`;
const otroLugar = (lugar) => (lugar === 'a' ? 'b' : 'a');
const msDeHora = (en) => (typeof en?.toMillis === 'function' ? en.toMillis()
  : typeof en?.seconds === 'number' ? en.seconds * 1000 : typeof en === 'number' ? en : NaN);

export async function marcarListo(nube, pareja) {
  await nube.escribir(rutaInicio(pareja, pareja.lugar), { listo: true, en: nube.horaServidor() });
}
export async function leerMiListo(nube, pareja) {
  return (await nube.leer(rutaInicio(pareja, pareja.lugar))) ?? null;
}
export function escucharListoDelOtro(nube, pareja, fn) {
  return nube.escuchar(rutaInicio(pareja, otroLugar(pareja.lugar)), fn, { sondeoMs: 4000 });
}
// Los dos tocaron: los dos «listo» con horas del servidor a menos de 90 s (así no vale uno viejo).
export function estanJuntos(mio, otro) {
  const a = msDeHora(mio?.en);
  const b = msDeHora(otro?.en);
  return Boolean(mio?.listo && otro?.listo) && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= VENTANA_JUNTOS_MS;
}

// «Mes N» del recorrido: 1 + meses completos entre la primera fecha y esta ('AAAA-MM-DD').
export function mesDe(fecha, primera) {
  const [a1, m1, d1] = primera.split('-').map(Number);
  const [a2, m2, d2] = fecha.split('-').map(Number);
  let meses = (a2 - a1) * 12 + (m2 - m1);
  if (d2 < d1) meses -= 1;
  return Math.max(0, meses) + 1;
}
