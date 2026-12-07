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

// Sube los archivos de un momento (partes primero) y al final el momento. Los que pasan del tope no se suben.
export async function subirMomento(nube, pareja, { fecha, titulo = '', nota = '', archivos = [] }, { orden = 0, alProgreso = () => {} } = {}) {
  const rechazados = [];
  const medios = [];
  const total = archivos.length;
  let hechos = 0;
  for (const archivo of archivos) {
    const tipo = tipoDe(archivo);
    if (!tipo || archivo.size > TOPE_ARCHIVO) {
      rechazados.push(archivo.name || 'archivo');
    } else {
      const blob = tipo === 'foto' ? await achicarFoto(archivo) : archivo;
      if (blob.size > TOPE_ARCHIVO) {
        rechazados.push(archivo.name || 'archivo');
      } else {
        const id = nuevoId();
        const partes = partirBase64(await aBase64(blob));
        for (let n = 0; n < partes.length; n++) await nube.escribir(`${rutaPartes(pareja)}/${id}_${n}`, { datos: partes[n] });
        medios.push({ id, tipo, mime: blob.type || archivo.type, partes: partes.length });
      }
    }
    hechos += 1;
    alProgreso(hechos, total);
  }
  const id = nuevoId();
  await nube.escribir(`${rutaMomentos(pareja)}/${id}`, { orden, fecha, titulo, nota, medios });
  return { id, rechazados };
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

export async function leerMedio(nube, pareja, medio) {
  const partes = [];
  for (let n = 0; n < medio.partes; n++) partes.push((await nube.leer(`${rutaPartes(pareja)}/${medio.id}_${n}`))?.datos ?? '');
  return deBase64(unirBase64(partes), medio.mime);
}
