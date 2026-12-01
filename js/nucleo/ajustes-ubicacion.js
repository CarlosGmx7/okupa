// Grupo «Ubicación» de Ajustes: dice si el navegador tiene permiso y deja probar la ubicación ahí mismo.
// Al tocar «Probar ubicación», el navegador hace su pregunta de permiso (y desde entonces la ubicación
// aparece en la configuración del sitio) y se muestra qué respondió el celular, con su código.
import { el } from './ui.js';
import { buscarUbicacion } from '../modulos/mapa/ubicacion.js';

const PERMISO = {
  granted: 'Permitida',
  denied: 'Bloqueada en el navegador',
  prompt: 'Todavía no se ha pedido',
};

export const RESPUESTA_UBICACION = {
  1: 'El navegador no tiene permiso. En el celular: Ajustes → Aplicaciones → el navegador con el que abre Okupa (Brave o Chrome) → Permisos → Ubicación → Permitir. Y en ese navegador: Configuración de sitios → Ubicación → que carlosgmx7.github.io no esté bloqueado.',
  2: 'El celular no da la ubicación. Revisa que la ubicación del teléfono esté encendida y la «Precisión de la ubicación de Google» activada.',
  3: 'El celular tardó demasiado. Prueba con la ubicación del teléfono encendida y cerca de una ventana.',
};

export function textoRespuesta(e) {
  const detalle = `(código ${e?.code ?? '?'}${e?.message ? `: ${e.message}` : ''})`;
  return `${RESPUESTA_UBICACION[e?.code] || 'No se pudo leer la ubicación.'} ${detalle}`;
}

export function grupoUbicacion({
  geo = globalThis.navigator?.geolocation,
  permisos = globalThis.navigator?.permissions,
  buscar = buscarUbicacion,
} = {}) {
  const permiso = el('span', { clase: 'fila-ajuste-nota' }, geo ? 'Revisando…' : 'Este navegador no da la ubicación');
  const resultado = el('p', { clase: 'ajustes-estado', role: 'status' });
  const leerPermiso = async () => {
    try {
      const p = await permisos.query({ name: 'geolocation' });
      permiso.textContent = PERMISO[p.state] || p.state;
      p.onchange = () => { permiso.textContent = PERMISO[p.state] || p.state; };
    } catch {
      permiso.textContent = 'El navegador no dice si hay permiso';
    }
  };
  if (geo) leerPermiso();
  const probar = el('button', { clase: 'fila-ajuste fila-ajuste-enlace', type: 'button', disabled: !geo,
    onclick: async () => {
      probar.disabled = true;
      resultado.textContent = 'Buscando tu ubicación… (puede tardar hasta 30 s)';
      try {
        const punto = await buscar(geo);
        resultado.textContent = typeof punto.precision === 'number'
          ? `Funciona: te ubicó con una precisión de ±${punto.precision} m.`
          : 'Funciona: te ubicó.';
      } catch (e) {
        resultado.textContent = textoRespuesta(e);
      } finally {
        probar.disabled = false;
        if (geo) leerPermiso();
      }
    } },
  el('span', { clase: 'fila-ajuste-titulo' }, 'Probar ubicación'), el('span', { clase: 'fila-ajuste-flecha', 'aria-hidden': 'true' }, '›'));
  return el('section', { clase: 'grupo-ajustes' },
    el('h2', { clase: 'grupo-ajustes-titulo' }, 'Ubicación'),
    el('div', { clase: 'grupo-ajustes-caja' },
      el('div', { clase: 'fila-ajuste' }, el('span', { clase: 'fila-ajuste-titulo' }, 'Permiso del navegador'), permiso),
      probar),
    resultado);
}
