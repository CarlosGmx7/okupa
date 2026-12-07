// Dibujos propios del evento (SVG en línea): un gatito sentado y una huellita. Toman el color del texto.
const NS = 'http://www.w3.org/2000/svg';

function svg(viewBox, clase, contenido) {
  const nodo = document.createElementNS(NS, 'svg');
  nodo.setAttribute('viewBox', viewBox);
  nodo.setAttribute('aria-hidden', 'true');
  nodo.setAttribute('class', clase);
  nodo.innerHTML = contenido;
  return nodo;
}

export const gato = (clase = 'evento-gato') => svg('0 0 120 120', clase, `
  <path fill="currentColor" d="M30 108c-6 0-9-5-7-11l7-28c-6-6-9-14-9-23 0-7 2-13 5-18l-2-20c0-3 3-5 5-3l15 12c5-2 10-3 16-3s11 1 16 3l15-12c2-2 5 0 5 3l-2 20c3 5 5 11 5 18 0 9-3 17-9 23l7 28c2 6-1 11-7 11z"/>
  <path fill="currentColor" d="M95 100c10 0 18-8 18-20 0-6-3-10-7-10-3 0-4 2-3 5 2 6-1 13-8 14z" opacity=".85"/>
  <ellipse cx="47" cy="44" rx="4.5" ry="6" fill="var(--fondo, #140a0e)"/>
  <ellipse cx="73" cy="44" rx="4.5" ry="6" fill="var(--fondo, #140a0e)"/>
  <path d="M56 55l4 4 4-4z" fill="var(--vino-claro, #a8344f)"/>
  <path d="M60 59c-2 4-6 5-9 3M60 59c2 4 6 5 9 3" stroke="var(--fondo, #140a0e)" stroke-width="2" fill="none" stroke-linecap="round"/>`);

export const huella = (clase = 'evento-huella') => svg('0 0 40 40', clase, `
  <ellipse cx="20" cy="27" rx="9" ry="7.5" fill="currentColor"/>
  <ellipse cx="9" cy="16" rx="3.6" ry="4.6" fill="currentColor"/>
  <ellipse cx="16" cy="9.5" rx="3.6" ry="4.8" fill="currentColor"/>
  <ellipse cx="24" cy="9.5" rx="3.6" ry="4.8" fill="currentColor"/>
  <ellipse cx="31" cy="16" rx="3.6" ry="4.6" fill="currentColor"/>`);

export const corazon = (clase = 'evento-corazon') => svg('0 0 40 36', clase, `
  <path fill="currentColor" d="M20 35S2 23.5 2 11.5C2 5.5 6.5 1 12 1c3.5 0 6.4 1.8 8 4.6C21.6 2.8 24.5 1 28 1c5.5 0 10 4.5 10 10.5C38 23.5 20 35 20 35z"/>`);
