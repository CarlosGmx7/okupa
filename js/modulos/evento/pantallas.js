// Pantalla oculta para preparar el evento especial: se carga cada día con sus archivos y al final se sube todo.
import { el } from '../../nucleo/ui.js';
import { exigirPareja } from '../../nucleo/pantallas-pareja.js';
import { asegurarAutor, subirMomento, listarMomentos, borrarMomento, leerFinal, guardarFinal, editarMomento, leerMedio } from './datos.js';

const MAX_TITULO = 80;
const MAX_NOTA = 2000;

function fechaLarga(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
const cuantos = (n) => (n === 1 ? '1 archivo' : `${n} archivos`);
// Con título, el detalle repite la fecha; sin título la fecha ya es el título.
const detalle = (m, n) => (m.titulo ? `${fechaLarga(m.fecha)} · ${cuantos(n)}` : cuantos(n));

export function crearPantallasEvento({ confirmar = (t) => window.confirm(t) } = {}) {
  async function preparar(contenedor, _params, ctx) {
    const zona = el('div');
    let pendientesAlSalir = () => 0;
    const volver = el('a', {
      clase: 'volver', href: '#/',
      onclick: (e) => {
        if (pendientesAlSalir() && !confirmar('Hay días sin subir. ¿Salir de todas formas? Se perderán.')) e.preventDefault();
      },
    }, '← Inicio');
    contenedor.append(volver, zona);
    const r = await exigirPareja(zona, ctx);
    if (!r) return;
    const { nube, pareja } = r;
    let autor;
    try {
      autor = await asegurarAutor(nube, pareja);
    } catch {
      zona.replaceChildren(el('p', { clase: 'vacio' }, 'No se pudo abrir. Revisa la conexión.'));
      return;
    }
    if (autor !== pareja.lugar) {
      zona.replaceChildren(el('p', { clase: 'vacio' }, 'Esta sección no está disponible.'));
      return;
    }

    let guardados = [];
    const pendientes = [];
    pendientesAlSalir = () => pendientes.length;
    let subiendo = false;

    const listaGuardados = el('ul', { clase: 'lista evento-preparar-guardados' });
    const listaPendientes = el('ul', { clase: 'lista evento-preparar-pendientes' });
    const aviso = el('p', { clase: 'evento-preparar-aviso', role: 'status', 'aria-live': 'polite' });
    const entradaFecha = el('input', { type: 'date' });
    const entradaTitulo = el('input', { type: 'text', clase: 'evento-preparar-titulo', maxlength: MAX_TITULO, placeholder: 'Título (opcional)' });
    const entradaNota = el('textarea', { maxlength: MAX_NOTA, rows: 3, placeholder: 'Nota (opcional)' });
    const miniaturas = el('div', { clase: 'evento-preparar-miniaturas' });
    let urls = [];
    const limpiarMiniaturas = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; miniaturas.replaceChildren(); };
    const entradaArchivos = el('input', {
      type: 'file', multiple: true, accept: 'image/*,video/*,audio/*', 
      onchange: () => {
        limpiarMiniaturas();
        for (const f of entradaArchivos.files) {
          if (f.type.startsWith('image/')) {
            const u = URL.createObjectURL(f);
            urls.push(u);
            miniaturas.append(el('img', { src: u, alt: f.name }));
          } else {
            miniaturas.append(el('span', { clase: 'evento-preparar-archivo' }, f.name));
          }
        }
      },
    });
    const guardando = el('h2', { clase: 'titulo-parte' }, 'Ya guardado');
    const porSubir = el('h2', { clase: 'titulo-parte' }, 'Por subir');
    const botonFinalizar = el('button', { clase: 'boton boton-principal', type: 'button', onclick: () => finalizar() }, 'Finalizar');

    let editando = null; // id del día guardado que se está editando
    function pintarGuardados() {
      guardando.hidden = !guardados.length;
      listaGuardados.replaceChildren(...guardados.map((m) => (m.id === editando ? editor(m) : el('li', { clase: 'fila evento-preparar-guardado' },
        el('span', { clase: 'fila-cuerpo' },
          el('span', { clase: 'fila-titulo' }, m.titulo || fechaLarga(m.fecha)),
          el('span', { clase: 'fila-detalle' }, detalle(m, m.medios?.length || 0))),
        el('button', { clase: 'boton-texto', type: 'button', onclick: () => { if (!subiendo) { editando = m.id; pintarGuardados(); } } }, 'Editar'),
        el('button', { clase: 'boton-texto boton-peligro', type: 'button', onclick: () => borrar(m) }, 'Borrar')))));
    }

    // Editor de un día ya guardado: textos, quitar archivos sueltos y agregar nuevos.
    function editor(m) {
      const quitar = new Set();
      const hechos = [];
      const fecha = el('input', { type: 'date', value: m.fecha });
      const titulo = el('input', { type: 'text', clase: 'evento-preparar-titulo', maxlength: MAX_TITULO, value: m.titulo || '' });
      const nota = el('textarea', { maxlength: MAX_NOTA, rows: 3 });
      nota.value = m.nota || '';
      const etiqueta = { foto: 'Foto', video: 'Video', audio: 'Audio' };
      const medios = (m.medios || []).map((medio, i) => {
        const miniatura = el('span', { clase: 'evento-preparar-mini' });
        if (medio.tipo === 'foto') {
          leerMedio(nube, pareja, medio).then((b) => {
            const u = URL.createObjectURL(b);
            miniatura.replaceChildren(el('img', { src: u, alt: '' }));
          }).catch(() => {});
        }
        const fila = el('li', { clase: 'evento-preparar-medio' }, miniatura,
          el('span', { clase: 'fila-cuerpo' }, `${etiqueta[medio.tipo] || 'Archivo'} ${i + 1}`));
        const boton = el('button', {
          clase: 'boton-texto', type: 'button',
          onclick: () => {
            if (quitar.has(medio.id)) { quitar.delete(medio.id); boton.textContent = 'Quitar'; fila.classList.remove('quitado'); }
            else { quitar.add(medio.id); boton.textContent = 'Devolver'; fila.classList.add('quitado'); }
          },
        }, 'Quitar');
        fila.append(boton);
        return fila;
      });
      const agregar = el('input', { type: 'file', multiple: true, accept: 'image/*,video/*,audio/*', onchange: () => { hechos.length = 0; } });
      const avisoEd = el('p', { clase: 'evento-preparar-aviso', role: 'status', 'aria-live': 'polite' });
      const guardar = el('button', {
        clase: 'boton boton-principal', type: 'button',
        onclick: async () => {
          if (!fecha.value) { avisoEd.textContent = 'Pon la fecha de ese día.'; return; }
          if (subiendo) return;
          subiendo = true;
          guardar.disabled = true;
          const nuevos = [...agregar.files];
          avisoEd.textContent = nuevos.length ? `Subiendo 0 de ${nuevos.length} archivos…` : 'Guardando…';
          try {
            const r = await editarMomento(nube, pareja, m, {
              fecha: fecha.value, titulo: titulo.value.trim().slice(0, MAX_TITULO), nota: nota.value.trim().slice(0, MAX_NOTA),
              quitar: [...quitar], agregar: nuevos,
            }, { hechos, alProgreso: (h, t) => { avisoEd.textContent = `Subiendo ${h} de ${t} archivos…`; } });
            editando = null;
            await recargar();
            aviso.textContent = r.rechazados.length
              ? `Cambios guardados menos: ${r.rechazados.join(', ')} (más de 20 MB o tipo no admitido).`
              : 'Cambios guardados.';
          } catch (e) {
            const cual = e?.archivo ? ` «${e.archivo}»` : '';
            avisoEd.textContent = `No se pudo guardar${cual}. Revisa la conexión y toca Guardar cambios otra vez.`;
          } finally {
            subiendo = false;
            guardar.disabled = false;
          }
        },
      }, 'Guardar cambios');
      return el('li', { clase: 'evento-preparar-editor' },
        el('div', { clase: 'evento-preparar-form' },
          el('label', { clase: 'campo' }, 'Fecha', fecha),
          el('label', { clase: 'campo' }, 'Título', titulo),
          el('label', { clase: 'campo' }, 'Nota', nota),
          medios.length ? el('ul', { clase: 'evento-preparar-medios' }, medios) : '',
          el('label', { clase: 'campo' }, 'Agregar fotos, videos o audios', agregar),
          avisoEd,
          el('div', { clase: 'evento-preparar-acciones' }, guardar,
            el('button', { clase: 'boton', type: 'button', onclick: () => { if (!subiendo) { editando = null; pintarGuardados(); } } }, 'Cancelar'))));
    }
    function pintarPendientes() {
      porSubir.hidden = !pendientes.length;
      botonFinalizar.hidden = !pendientes.length;
      listaPendientes.replaceChildren(...pendientes.map((p) => el('li', { clase: 'fila evento-preparar-pendiente' },
        el('span', { clase: 'fila-cuerpo' },
          el('span', { clase: 'fila-titulo' }, p.titulo || fechaLarga(p.fecha)),
          el('span', { clase: 'fila-detalle' }, detalle(p, p.archivos.length))),
        el('button', {
          clase: 'boton-texto', type: 'button', disabled: subiendo,
          onclick: () => { pendientes.splice(pendientes.indexOf(p), 1); pintarPendientes(); },
        }, 'Quitar'))));
    }
    async function recargar() {
      guardados = await listarMomentos(nube, pareja);
      pintarGuardados();
    }
    async function borrar(m) {
      if (subiendo || !confirmar('¿Borrar este momento y sus archivos?')) return;
      try {
        await borrarMomento(nube, pareja, m);
        await recargar();
      } catch {
        aviso.textContent = 'No se pudo borrar. Revisa la conexión.';
      }
    }
    function continuar() {
      if (!entradaFecha.value) { aviso.textContent = 'Pon la fecha de ese día.'; return; }
      if (!entradaArchivos.files.length) { aviso.textContent = 'Elige al menos un archivo.'; return; }
      pendientes.push({
        fecha: entradaFecha.value,
        titulo: entradaTitulo.value.trim().slice(0, MAX_TITULO),
        nota: entradaNota.value.trim().slice(0, MAX_NOTA),
        archivos: [...entradaArchivos.files],
      });
      entradaFecha.value = '';
      entradaTitulo.value = '';
      entradaNota.value = '';
      entradaArchivos.value = '';
      limpiarMiniaturas();
      aviso.textContent = 'Listo. Agrega otro día o toca Finalizar.';
      pintarPendientes();
    }
    async function finalizar() {
      if (subiendo || !pendientes.length) return;
      subiendo = true;
      botonFinalizar.disabled = true;
      pintarPendientes();
      const total = pendientes.reduce((s, p) => s + p.archivos.length, 0);
      let antes = 0;
      const rechazados = [];
      let orden = guardados.reduce((mx, m) => Math.max(mx, m.orden ?? -1), -1) + 1;
      aviso.textContent = `Subiendo 0 de ${total} archivos…`;
      try {
        while (pendientes.length) {
          const p = pendientes[0];
          p.hechos ??= [];
          const res = await subirMomento(nube, pareja, p, {
            orden,
            hechos: p.hechos,
            alProgreso: (h) => { aviso.textContent = `Subiendo ${antes + h} de ${total} archivos…`; },
          });
          rechazados.push(...res.rechazados);
          antes += p.archivos.length;
          orden += 1;
          pendientes.shift();
          pintarPendientes();
        }
        await recargar();
        aviso.textContent = rechazados.length
          ? `Se subió todo menos: ${rechazados.join(', ')} (más de 20 MB o tipo no admitido).`
          : 'Todo quedó guardado.';
      } catch (e) {
        const cual = e?.archivo ? ` «${e.archivo}»` : '';
        aviso.textContent = `No se pudo subir${cual}. Revisa la conexión y toca Finalizar otra vez.`;
      } finally {
        subiendo = false;
        botonFinalizar.disabled = false;
        pintarPendientes();
      }
    }

    // El final: la carta, la frase si dice que no, el premio del rasca y gana y la canción de fondo (todo queda en la nube, no en el código).
    const entradaCarta = el('textarea', { clase: 'evento-preparar-carta', maxlength: 3000, rows: 8 });
    const entradaNo = el('input', { type: 'text', clase: 'evento-preparar-no', maxlength: 300 });
    const entradaPremio = el('textarea', { clase: 'evento-preparar-premio', maxlength: 300, rows: 2 });
    const entradaCancion = el('input', { type: 'file', clase: 'evento-preparar-cancion', accept: 'audio/*' });
    const estadoCancion = el('span', { clase: 'campo-ayuda' }, 'Sin canción todavía');
    const avisoFinal = el('p', { clase: 'evento-preparar-aviso', role: 'status', 'aria-live': 'polite' });
    const botonFinal = el('button', { clase: 'boton', type: 'button', onclick: () => guardarElFinal() }, 'Guardar final');
    async function guardarElFinal() {
      botonFinal.disabled = true;
      avisoFinal.textContent = 'Guardando…';
      try {
        const cancion = entradaCancion.files[0];
        await guardarFinal(nube, pareja, { carta: entradaCarta.value, textoNo: entradaNo.value, premio: entradaPremio.value, ...(cancion ? { cancion } : {}) });
        if (cancion) { estadoCancion.textContent = 'Canción guardada'; entradaCancion.value = ''; }
        avisoFinal.textContent = 'Final guardado.';
      } catch (e) {
        avisoFinal.textContent = e?.archivo
          ? `No se pudo guardar «${e.archivo}» (debe ser audio de hasta 20 MB o hubo un problema de conexión).`
          : 'No se pudo guardar. Revisa la conexión e intenta otra vez.';
      } finally {
        botonFinal.disabled = false;
      }
    }

    const alSalir = (e) => { if (pendientes.length) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', alSalir);
    window.addEventListener('hashchange', () => window.removeEventListener('beforeunload', alSalir), { once: true });

    zona.replaceChildren(el('div', { clase: 'evento-preparar' },
      el('h1', { clase: 'titulo-pantalla' }, 'Preparar evento'),
      guardando, listaGuardados,
      el('h2', { clase: 'titulo-parte' }, 'Agregar un día'),
      el('div', { clase: 'evento-preparar-form' },
        el('label', { clase: 'campo' }, 'Fecha', entradaFecha),
        el('label', { clase: 'campo' }, 'Título', entradaTitulo),
        el('label', { clase: 'campo' }, 'Nota', entradaNota),
        el('label', { clase: 'campo' }, 'Fotos, videos o audios', entradaArchivos),
        miniaturas,
        el('button', { clase: 'boton', type: 'button', onclick: continuar }, 'Continuar')),
      aviso,
      porSubir, listaPendientes, botonFinalizar,
      el('h2', { clase: 'titulo-parte' }, 'Final'),
      el('div', { clase: 'evento-preparar-form' },
        el('label', { clase: 'campo' }, 'Carta final', entradaCarta),
        el('label', { clase: 'campo' }, 'Si dice que no', entradaNo),
        el('label', { clase: 'campo' }, 'Premio del rasca y gana (sale después del Sí)', entradaPremio),
        el('label', { clase: 'campo' }, 'Canción de fondo', entradaCancion, estadoCancion),
        botonFinal),
      avisoFinal));
    pintarPendientes();
    try { await recargar(); } catch { aviso.textContent = 'No se pudo leer lo guardado. Revisa la conexión.'; }
    try {
      const f = await leerFinal(nube, pareja);
      if (f) {
        entradaCarta.value = f.carta || '';
        entradaNo.value = f.textoNo || '';
        entradaPremio.value = f.premio || '';
        if (f.cancion) estadoCancion.textContent = 'Canción guardada';
      }
    } catch { /* sin conexión: los campos quedan vacíos */ }
  }

  return { preparar };
}
