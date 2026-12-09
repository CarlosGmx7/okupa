// Pantalla #/ajustes: tema, foto de inicio, sonidos y vibración, y borrar datos. Todo es de este celular.
import { el } from './ui.js';
import { leerAjustes, cambiarAjuste } from './ajustes.js';
import { aplicarTema } from './tema.js';
import { enTemporada } from './navidad.js';
import { puedeVibrar as vibracionDisponible } from './sonidos.js';
import { PORTADA_ORIGINAL, fuentePortada, abrirEditorPortada } from './portada.js';
import { leerPreferencias } from './notificaciones.js';
import { descargarCopia, abrirHojaRecuperar, validadoresDe } from './respaldo.js';
import { VERSION, FECHA_VERSION } from './version.js';
import { grupoUbicacion } from './ajustes-ubicacion.js';
import { enlacePrepararEvento } from './evento.js';

// «Versión 28 · 1 de diciembre de 2026», al final de Ajustes.
export function textoVersion(version = VERSION, fecha = FECHA_VERSION) {
  const [a, m, d] = fecha.split('-').map(Number);
  const dia = new Date(a, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  return `Versión ${version} · ${dia}`;
}

export const MOTIVOS = {
  'sin-pareja': () => ['Enlaza tu pareja para recibir avisos', ' · ', el('a', { href: '#/pareja' }, 'Enlazar')],
  'sin-soporte': () => 'Este navegador no puede recibir notificaciones',
  denegado: () => 'Las notificaciones están bloqueadas. En Chrome: toca el candado junto a la dirección → Notificaciones → Permitir.',
  'sin-conexion': () => 'No se pudo activar. Revisa la conexión.',
  'sin-config': () => 'Notificaciones aún no configuradas.',
  'sin-permiso': () => 'No diste permiso para las notificaciones. Vuelve a intentarlo y toca Permitir.',
};
const TIPOS_AVISO = [
  ['diario', 'Tu pareja respondió el Diario'],
  ['trivia', 'Invitaciones a jugar'],
  ['mapa', 'Novedades del mapa'],
  ['fechas', 'Fechas especiales'],
  ['recordatorio', 'Recordatorio del Diario'],
];

// Fila con interruptor cuyo cambio puede tardar: `alCambiar(nuevo)` devuelve el valor final.
function filaInterruptor(clave, titulo, activo, alCambiar, nota = null) {
  const boton = el('button', {
    clase: 'interruptor', type: 'button', role: 'switch', 'data-ajuste': clave,
    'aria-checked': String(activo), 'aria-label': titulo,
  }, el('span', { clase: 'interruptor-perilla', 'aria-hidden': 'true' }));
  const fila = el('div', { clase: 'fila-ajuste' },
    el('span', { clase: 'fila-ajuste-cuerpo' },
      el('span', { clase: 'fila-ajuste-titulo' }, titulo),
      nota ? el('span', { clase: 'fila-ajuste-nota' }, nota) : null),
    boton);
  let ocupado = false;
  const cambiar = async () => {
    if (ocupado) return;
    ocupado = true;
    boton.disabled = true;
    const nuevo = boton.getAttribute('aria-checked') !== 'true';
    boton.setAttribute('aria-checked', String(nuevo));
    try { boton.setAttribute('aria-checked', String(await alCambiar(nuevo))); }
    finally { ocupado = false; boton.disabled = false; }
  };
  boton.addEventListener('click', (e) => { e.stopPropagation(); cambiar(); });
  fila.addEventListener('click', cambiar);
  return fila;
}

function grupoNotificaciones(almacen, notificaciones) {
  const caja = el('div', { clase: 'grupo-ajustes-caja' });
  const estado = el('p', { clase: 'ajustes-estado', role: 'status' });
  const pintar = () => {
    const prefs = leerPreferencias(almacen);
    const filas = [filaInterruptor('notificaciones', 'Notificaciones', prefs.activas, async (nuevo) => {
      estado.replaceChildren();
      if (!nuevo) { await notificaciones.desactivar(); pintar(); return false; }
      estado.textContent = 'Activando…';
      const r = await notificaciones.activar();
      estado.replaceChildren(...[].concat(r.ok ? [] : (MOTIVOS[r.motivo] || MOTIVOS['sin-conexion'])()));
      if (r.ok) pintar();
      return r.ok;
    })];
    if (prefs.activas) {
      for (const [tipo, titulo] of TIPOS_AVISO) {
        filas.push(filaInterruptor(`aviso-${tipo}`, titulo, prefs.avisos[tipo], async (nuevo) =>
          (await notificaciones.cambiar({ avisos: { [tipo]: nuevo } })).avisos[tipo]));
      }
      const hora = el('input', { type: 'time', step: '900', value: prefs.hora, clase: 'hora-ajuste', 'aria-label': 'Hora del recordatorio' });
      hora.addEventListener('change', () => { if (hora.value) notificaciones.cambiar({ hora: hora.value }); });
      filas.push(el('label', { clase: 'fila-ajuste' }, el('span', { clase: 'fila-ajuste-titulo fila-ajuste-cuerpo' }, 'Hora del recordatorio'), hora));
    }
    caja.replaceChildren(...filas);
  };
  pintar();
  return el('section', { clase: 'grupo-ajustes' },
    el('h2', { clase: 'grupo-ajustes-titulo' }, 'Notificaciones'), caja, estado);
}

const TEMAS_VISTA = [
  { id: 'vino', nombre: 'Vino y dorado', nota: 'Predeterminado', colores: ['#140a0e', '#2f1822', '#c9a45c'] },
  { id: 'grafito', nombre: 'Grafito y rosa', nota: 'Limpio y oscuro', colores: ['#0E0E11', '#232329', '#F472B6'] },
  { id: 'navidad', nombre: 'Navidad', nota: 'Con gatos, hasta el 6 de enero', colores: ['#140a0e', '#1f5539', '#c9a45c'] },
];
export const TEXTO_BORRAR = '¿Seguro? Se borrará todo lo guardado en este celular, incluidas sus preguntas propias.';

const grupo = (titulo, ...filas) => el('section', { clase: 'grupo-ajustes' },
  el('h2', { clase: 'grupo-ajustes-titulo' }, titulo),
  el('div', { clase: 'grupo-ajustes-caja' }, filas));

function selectorTema(almacen, ahora = Date.now) {
  // Navidad solo se ofrece en su temporada (o si ya está puesto).
  const visibles = TEMAS_VISTA.filter((t) => t.id !== 'navidad' || enTemporada(ahora()) || leerAjustes(almacen).tema === 'navidad');
  const opciones = visibles.map((t) => el('button', {
    clase: 'tema-opcion', type: 'button', role: 'radio', 'data-tema': t.id,
    onclick: () => {
      const a = cambiarAjuste(almacen, 'tema', t.id);
      aplicarTema(a.tema);
      marcar(a.tema);
    },
  },
  el('span', { clase: 'tema-muestra', 'aria-hidden': 'true' },
    t.colores.map((c) => el('span', { style: `background:${c}` }))),
  el('span', { clase: 'tema-nombre' }, t.nombre),
  el('span', { clase: 'tema-nota' }, t.nota)));
  const marcar = (actual) => opciones.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tema === actual)));
  marcar(leerAjustes(almacen).tema);
  return el('div', { clase: 'tema-opciones', role: 'radiogroup', 'aria-label': 'Tema' }, opciones);
}

const LETRAS_VISTA = [
  { id: 'normal', nombre: 'Normal' },
  { id: 'grande', nombre: 'Grande' },
  { id: 'muy-grande', nombre: 'Muy grande' },
];

function selectorLetra(almacen) {
  const opciones = LETRAS_VISTA.map((l) => el('button', {
    clase: 'letra-opcion', type: 'button', role: 'radio', 'data-letra': l.id,
    onclick: () => marcar(cambiarAjuste(almacen, 'letra', l.id).letra),
  },
  el('span', { clase: 'letra-muestra', 'aria-hidden': 'true' }, 'Aa'),
  el('span', { clase: 'letra-nombre' }, l.nombre)));
  const marcar = (actual) => opciones.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.letra === actual)));
  marcar(leerAjustes(almacen).letra);
  return el('div', { clase: 'letra-opciones', role: 'radiogroup', 'aria-label': 'Tamaño de letra' }, opciones);
}

const INTERFACES_VISTA = [
  { id: 'moderna', nombre: 'Moderna', nota: 'Tarjetas por sección' },
  { id: 'simple', nombre: 'Simple', nota: 'Lista por secciones' },
  { id: 'clasica', nombre: 'Clásica', nota: 'Pareja y píldoras' },
];

function selectorInterfaz(almacen) {
  const opciones = INTERFACES_VISTA.map((i) => el('button', {
    clase: 'tema-opcion inicio-opcion', type: 'button', role: 'radio', 'data-inicio': i.id,
    onclick: () => marcar(cambiarAjuste(almacen, 'inicio', i.id).inicio),
  },
  el('span', { clase: 'tema-nombre' }, i.nombre),
  el('span', { clase: 'tema-nota' }, i.nota)));
  const marcar = (actual) => opciones.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.inicio === actual)));
  marcar(leerAjustes(almacen).inicio);
  return el('div', { clase: 'tema-opciones', role: 'radiogroup', 'aria-label': 'Interfaz del inicio' }, opciones);
}

function interruptor(almacen, clave, titulo, nota = null) {
  const boton = el('button', {
    clase: 'interruptor', type: 'button', role: 'switch', 'data-ajuste': clave,
    'aria-checked': String(leerAjustes(almacen)[clave]), 'aria-label': titulo,
  }, el('span', { clase: 'interruptor-perilla', 'aria-hidden': 'true' }));
  const fila = el('div', { clase: 'fila-ajuste' },
    el('span', { clase: 'fila-ajuste-cuerpo' },
      el('span', { clase: 'fila-ajuste-titulo' }, titulo),
      nota ? el('span', { clase: 'fila-ajuste-nota' }, nota) : null),
    boton);
  const cambiar = () => {
    const a = cambiarAjuste(almacen, clave, !leerAjustes(almacen)[clave]);
    boton.setAttribute('aria-checked', String(a[clave]));
  };
  boton.addEventListener('click', (e) => { e.stopPropagation(); cambiar(); });
  // Toda la fila se puede tocar, no solo el interruptor.
  fila.addEventListener('click', cambiar);
  return fila;
}

export function pantallaAjustes(contenedor, _params, ctx) {
  const almacen = ctx.almacen;
  const confirmar = ctx.confirmar || ((t) => globalThis.confirm(t));
  const recargar = ctx.recargar || (() => { location.hash = '#/'; location.reload(); });
  const hayVibracion = ctx.puedeVibrar ?? vibracionDisponible();

  const foto = el('img', { clase: 'fila-ajuste-foto', src: fuentePortada(almacen), alt: '',
    onerror: (e) => { if (!e.target.src.endsWith(PORTADA_ORIGINAL)) e.target.src = PORTADA_ORIGINAL; } });

  contenedor.append(
    el('a', { clase: 'volver', href: '#/' }, '← Inicio'),
    el('h1', { clase: 'titulo-pantalla' }, 'Ajustes'),
    grupo('Tema', selectorTema(almacen, ctx.ahora)),
    grupo('Letra', selectorLetra(almacen)),
    grupo('Interfaz del inicio', selectorInterfaz(almacen)),
    grupo('Foto',
      el('button', { clase: 'fila-ajuste fila-ajuste-enlace', type: 'button',
        onclick: () => abrirEditorPortada(almacen, () => { foto.src = fuentePortada(almacen); ctx.refrescar?.(); }) },
      foto, el('span', { clase: 'fila-ajuste-titulo' }, 'Foto de inicio'), el('span', { clase: 'fila-ajuste-flecha', 'aria-hidden': 'true' }, '›'))),
    grupo('Sonidos y vibración',
      interruptor(almacen, 'sonidos', 'Sonidos', 'En un match, al acertar y al guardar'),
      interruptor(almacen, 'vibracion', 'Vibración al tocar', hayVibracion ? null : 'En iPhone no está disponible')),
    ctx.notificaciones ? grupoNotificaciones(almacen, ctx.notificaciones) : '',
    grupoUbicacion(ctx.ubicacion),
    grupo('Copia de seguridad',
      el('p', { clase: 'fila-ajuste-nota grupo-ajustes-nota' }, 'Guarda en un archivo tus preguntas, progreso, ajustes y foto, para no perderlos o pasarlos a otro celular. La pareja se vuelve a enlazar con el código.'),
      el('button', { clase: 'fila-ajuste fila-ajuste-enlace', type: 'button', onclick: () => descargarCopia(almacen) },
        el('span', { clase: 'fila-ajuste-titulo' }, 'Guardar copia'), el('span', { clase: 'fila-ajuste-flecha', 'aria-hidden': 'true' }, '↓')),
      el('button', { clase: 'fila-ajuste fila-ajuste-enlace', type: 'button',
        onclick: () => abrirHojaRecuperar(almacen, validadoresDe(ctx.modulos), recargar) },
      el('span', { clase: 'fila-ajuste-titulo' }, 'Recuperar copia'), el('span', { clase: 'fila-ajuste-flecha', 'aria-hidden': 'true' }, '›'))),
    grupo('Datos',
      el('a', { clase: 'fila-ajuste fila-ajuste-enlace', href: '#/pareja' },
        el('span', { clase: 'fila-ajuste-titulo' }, 'Datos de la pareja'), el('span', { clase: 'fila-ajuste-flecha', 'aria-hidden': 'true' }, '›')),
      el('button', { clase: 'fila-ajuste fila-ajuste-enlace fila-ajuste-peligro', type: 'button',
        onclick: () => {
          if (!confirmar(TEXTO_BORRAR)) return;
          for (const clave of almacen.claves('okupa:')) almacen.borrar(clave);
          recargar();
        } },
      el('span', { clase: 'fila-ajuste-titulo' }, 'Borrar datos de este celular'))),
    ctx.apk?.enApk ? el('p', { clase: 'ajustes-pie' }, `App instalada: versión ${ctx.apk.versionCode}`) : '', // append nativo: null se pintaría «null»
    el('p', { clase: 'ajustes-pie' },
      el('a', { href: '#/acerca' }, 'Acerca de Okupa ›'), ' · ',
      el('a', { href: '#/privacidad' }, 'Privacidad ›'),
      enlacePrepararEvento({ almacen, nube: ctx.nube })),
    el('p', { clase: 'ajustes-pie ajustes-version' }, textoVersion()),
  );
}
