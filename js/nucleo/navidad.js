// Tema «Navidad» con gatos: temporada (1 dic – 6 ene, hora de Colombia), cambio automático de tema,
// nieve de fondo y la decoración del inicio (luces, gorro en la foto y el árbol con el gato).
import { el, movimientoReducido } from './ui.js';
import { leerAjustes, cambiarAjuste } from './ajustes.js';

const CLAVE = 'okupa:navidad';
const NS = 'http://www.w3.org/2000/svg';

const fechaColombia = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(ms));

export function enTemporada(ms = Date.now()) {
  const [, mes, dia] = fechaColombia(ms).split('-').map(Number);
  return mes === 12 || (mes === 1 && dia <= 6);
}
// La temporada se nombra por el año de su diciembre (dic 2026 – ene 2027 → '2026').
const idTemporada = (ms) => {
  const [anio, mes] = fechaColombia(ms).split('-').map(Number);
  return String(mes === 12 ? anio : anio - 1);
};

// Al abrir la app: en temporada se pone Navidad una sola vez (recordando el tema anterior);
// si después eligen otro, se respeta. Pasada la temporada vuelve al tema de antes.
export function ajustarTemporada(almacen, ms = Date.now()) {
  if (!almacen) return;
  const tema = leerAjustes(almacen).tema;
  const estado = almacen.leer(CLAVE, null) || {};
  if (enTemporada(ms)) {
    const id = idTemporada(ms);
    if (estado.temporada === id) return;
    almacen.escribir(CLAVE, { temporada: id, previo: tema === 'navidad' ? 'vino' : tema });
    if (tema !== 'navidad') cambiarAjuste(almacen, 'tema', 'navidad');
  } else if (tema === 'navidad') {
    const previo = estado.previo && estado.previo !== 'navidad' ? estado.previo : 'vino';
    cambiarAjuste(almacen, 'tema', previo);
  }
}

// Nieve: una capa fija detrás de todo (no tapa ni recibe toques).
export function ponerNieve(si, doc = document) {
  const actual = doc.querySelector('.navidad-nieve');
  if (!si) { actual?.remove(); return; }
  if (actual) return;
  doc.body.append(el('div', { clase: 'navidad-nieve', 'aria-hidden': 'true' },
    el('div', { clase: 'navidad-nieve-capa navidad-nieve-lejos' }),
    el('div', { clase: 'navidad-nieve-capa navidad-nieve-cerca' })));
}

function svg(viewBox, clase, contenido) {
  const nodo = document.createElementNS(NS, 'svg');
  nodo.setAttribute('viewBox', viewBox);
  nodo.setAttribute('aria-hidden', 'true');
  nodo.setAttribute('class', clase);
  nodo.innerHTML = contenido;
  return nodo;
}

// Gorro de Papá Noel (para la foto del inicio).
const GORRO = `
  <path d="M8 44 C14 18 40 2 72 6 C64 12 60 22 60 40 Z" fill="#b3283a"/>
  <path d="M40 10 C50 6 62 5 72 6 C66 10 62 15 61 22" fill="#8f1d2c" opacity=".5"/>
  <rect x="2" y="38" width="64" height="14" rx="7" fill="#fdf8f0"/>
  <circle cx="74" cy="8" r="8" fill="#fdf8f0"/>`;

// Gatito sentado con gorro (para el árbol). Mismo dibujo del gato del evento.
const GATO_CON_GORRO = `
  <g class="navidad-cola"><path d="M95 100c10 0 18-8 18-20 0-6-3-10-7-10-3 0-4 2-3 5 2 6-1 13-8 14z" fill="#e6dccd"/></g>
  <path fill="#f3e9dc" d="M30 108c-6 0-9-5-7-11l7-28c-6-6-9-14-9-23 0-7 2-13 5-18l-2-20c0-3 3-5 5-3l15 12c5-2 10-3 16-3s11 1 16 3l15-12c2-2 5 0 5 3l-2 20c3 5 5 11 5 18 0 9-3 17-9 23l7 28c2 6-1 11-7 11z"/>
  <ellipse cx="47" cy="44" rx="4.5" ry="6" fill="#140a0e"/>
  <ellipse cx="73" cy="44" rx="4.5" ry="6" fill="#140a0e"/>
  <path d="M56 55l4 4 4-4z" fill="#a8344f"/>
  <path d="M60 59c-2 4-6 5-9 3M60 59c2 4 6 5 9 3" stroke="#140a0e" stroke-width="2" fill="none" stroke-linecap="round"/>
  <path d="M28 28 C34 4 64 -10 100 0 C92 6 88 14 88 26 Z" fill="#b3283a"/>
  <rect x="24" y="22" width="70" height="12" rx="6" fill="#fdf8f0"/>
  <circle cx="102" cy="2" r="7" fill="#fdf8f0"/>`;

const HUELLA = (x, y, s, color) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${color}">
  <ellipse cx="20" cy="27" rx="9" ry="7.5"/><ellipse cx="9" cy="16" rx="3.6" ry="4.6"/>
  <ellipse cx="16" cy="9.5" rx="3.6" ry="4.8"/><ellipse cx="24" cy="9.5" rx="3.6" ry="4.8"/>
  <ellipse cx="31" cy="16" rx="3.6" ry="4.6"/></g>`;

const BOLAS = [[98, 78, '#c43c4e'], [141, 72, '#d9b45f'], [84, 113, '#d9b45f'], [154, 112, '#c43c4e'], [120, 104, '#e8e0d0'], [104, 142, '#c43c4e'], [140, 145, '#d9b45f']];

const ARBOL = `
  <ellipse cx="120" cy="170" rx="98" ry="7" fill="rgba(0,0,0,.28)"/>
  <rect x="112" y="150" width="16" height="16" rx="2" fill="#6b4a2b"/>
  <path d="M120 92 L46 158 Q120 166 194 158 Z" fill="#1d5539"/>
  <path d="M120 60 L58 126 Q120 134 182 126 Z" fill="#236446"/>
  <path d="M120 30 L72 92 Q120 99 168 92 Z" fill="#2b7553"/>
  <path d="M84 84 Q120 100 158 84 M68 120 Q120 138 172 118 M56 152 Q120 166 186 150" stroke="#d9b45f" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".9"/>
  ${BOLAS.map(([x, y, c]) => `<g class="navidad-bola"><path d="M${x} ${y - 9} v4" stroke="#d9b45f" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="6" fill="${c}"/><circle cx="${x - 2}" cy="${y - 2}" r="1.8" fill="#fff" opacity=".55"/></g>`).join('')}
  <path class="navidad-estrella" d="M120 12 l4.2 8.6 9.4 1.4 -6.8 6.6 1.6 9.4 -8.4 -4.4 -8.4 4.4 1.6 -9.4 -6.8 -6.6 9.4 -1.4z" fill="#f1d27a"/>
  <g class="navidad-regalo"><rect x="24" y="138" width="38" height="28" rx="3" fill="#a8263a"/><rect x="40" y="138" width="6" height="28" fill="#d9b45f"/><rect x="24" y="148" width="38" height="5" fill="#d9b45f"/>
    <path d="M43 138 c-8 -10 -16 -4 -10 0 z M43 138 c8 -10 16 -4 10 0 z" fill="#d9b45f"/>${HUELLA(26, 153, 0.3, '#f3e9dc')}</g>
  <g class="navidad-regalo"><rect x="182" y="146" width="32" height="21" rx="3" fill="#1f6b48"/><rect x="195" y="146" width="6" height="21" fill="#c43c4e"/>
    <path d="M198 146 c-7 -8 -13 -3 -8 0 z M198 146 c7 -8 13 -3 8 0 z" fill="#c43c4e"/>${HUELLA(203, 152, 0.26, '#f3e9dc')}</g>
  <g class="navidad-regalo"><rect x="66" y="154" width="22" height="13" rx="2" fill="#d9b45f"/><rect x="75" y="154" width="4" height="13" fill="#a8263a"/></g>
  <g class="navidad-arbol-gato" transform="translate(146 52) scale(.36)">${GATO_CON_GORRO}</g>`;

const COLORES_LUZ = ['#ff5a6e', '#7ddc8f', '#f4cf6a', '#ff9ec4', '#8fc9ff'];

function luces() {
  const n = 11;
  const bombillos = Array.from({ length: n }, (_, i) => {
    const x = ((i + 0.5) / n) * 100;
    const y = 8 + Math.sin((i / (n - 1)) * Math.PI * 3) * 5 + 6;
    const b = el('span', { clase: 'navidad-bombillo' });
    b.style.setProperty('--x', `${x}%`);
    b.style.setProperty('--y', `${y}px`);
    b.style.setProperty('--c', COLORES_LUZ[i % COLORES_LUZ.length]);
    b.style.animationDelay = `${(i * 0.37) % 2.2}s`;
    return b;
  });
  return el('div', { clase: 'navidad-luces', 'aria-hidden': 'true' },
    svg('0 0 100 20', 'navidad-luces-cable', '<path d="M0 8 Q8.3 18 16.6 8 T33.3 8 T50 8 T66.6 8 T83.3 8 T100 8" fill="none" stroke="#3b2a20" stroke-width=".8" vector-effect="non-scaling-stroke"/>'),
    ...bombillos);
}

// Lo que el inicio agrega con el tema Navidad (o null con otro tema).
export function decoracionInicio(tema) {
  if (tema !== 'navidad') return null;
  const arbol = el('div', { clase: 'navidad-arbol', 'aria-hidden': 'true' },
    svg('0 -6 240 182', 'navidad-arbol-dibujo', ARBOL),
    el('p', { clase: 'navidad-arbol-texto' }, 'Feliz Navidad'));
  if (movimientoReducido()) arbol.classList.add('quieto');
  return {
    luces: luces(),
    gorro: el('span', { clase: 'navidad-gorro', 'aria-hidden': 'true' }, svg('0 0 84 54', 'navidad-gorro-dibujo', GORRO)),
    arbol,
  };
}
