// Rasca y gana: una tarjeta dorada que se raspa con el dedo para descubrir el premio (texto guardado en la nube).
import { el } from '../../nucleo/ui.js';

const GROSOR = 44; // ancho del «dedo» en píxeles de pantalla
const BASTA = 0.6; // con más de la mitad raspada se descubre todo

// Fracción de píxeles transparentes (alfa 0) en los datos RGBA de la capa.
export function partePelada(datos) {
  let total = 0;
  let pelados = 0;
  for (let i = 3; i < datos.length; i += 4) { total += 1; if (datos[i] === 0) pelados += 1; }
  return total ? pelados / total : 0;
}

function pintarCapa(ctx, ancho, alto) {
  const g = ctx.createLinearGradient(0, 0, ancho, alto);
  g.addColorStop(0, '#b8893a');
  g.addColorStop(0.45, '#f1d58a');
  g.addColorStop(0.55, '#e6c06a');
  g.addColorStop(1, '#9c7130');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = 'rgba(90, 50, 20, .35)';
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 18; y < alto; y += 34) for (let x = (y / 34) % 2 ? 24 : 6; x < ancho; x += 40) ctx.fillText('❤', x, y);
  ctx.fillStyle = '#4a2a12';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('Raspa aquí', ancho / 2, alto / 2);
}

export function crearRasca(texto) {
  const premio = el('p', { clase: 'evento-rasca-premio', 'aria-hidden': 'true' }, texto);
  const capa = el('canvas', { clase: 'evento-rasca-capa', 'aria-hidden': 'true', width: 0, height: 0 }); // se mide al entrar en pantalla
  const tarjeta = el('div', { clase: 'evento-rasca-tarjeta' }, premio, capa);
  const descubrir = el('button', { clase: 'evento-rasca-descubrir', type: 'button', onclick: () => revelar() }, 'Descubrir');
  const caja = el('div', { clase: 'evento-rasca' }, el('p', { clase: 'evento-rasca-titulo' }, 'Raspa tu premio'), tarjeta, descubrir);

  let ctx = null;
  let escala = 1;
  let ultimo = null;
  let movidas = 0;

  function revelar() {
    if (caja.classList.contains('revelada')) return;
    caja.classList.add('revelada');
    premio.removeAttribute('aria-hidden');
    premio.setAttribute('role', 'status');
    descubrir.hidden = true;
    setTimeout(() => capa.remove(), 700); // da tiempo a que la capa se desvanezca
  }

  // La capa se pinta cuando la tarjeta ya está en pantalla y tiene tamaño.
  function preparar() {
    if (!caja.isConnected) { requestAnimationFrame(preparar); return; }
    const ancho = Math.round(tarjeta.clientWidth) || 280;
    const alto = Math.round(tarjeta.clientHeight) || 140;
    escala = Math.min(2, globalThis.devicePixelRatio || 1);
    capa.width = Math.round(ancho * escala);
    capa.height = Math.round(alto * escala);
    ctx = capa.getContext('2d');
    ctx.scale(escala, escala);
    pintarCapa(ctx, ancho, alto);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = GROSOR;
  }
  requestAnimationFrame(preparar);

  const punto = (e) => {
    const r = capa.getBoundingClientRect();
    const fx = r.width ? capa.width / escala / r.width : 1;
    const fy = r.height ? capa.height / escala / r.height : 1;
    return { x: (e.clientX - r.left) * fx, y: (e.clientY - r.top) * fy };
  };
  const revisar = () => {
    if (ctx && partePelada(ctx.getImageData(0, 0, capa.width, capa.height).data) >= BASTA) revelar();
  };
  const raspar = (p) => {
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo((ultimo || p).x, (ultimo || p).y);
    ctx.lineTo(p.x + 0.01, p.y);
    ctx.stroke();
    ultimo = p;
    if (++movidas % 15 === 0) revisar();
  };
  capa.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { capa.setPointerCapture(e.pointerId); } catch { /* el puntero ya se soltó */ }
    ultimo = null;
    raspar(punto(e));
  });
  capa.addEventListener('pointermove', (e) => { if (ultimo) raspar(punto(e)); });
  const soltar = () => { if (ultimo) { ultimo = null; revisar(); } };
  capa.addEventListener('pointerup', soltar);
  capa.addEventListener('pointercancel', soltar);

  return caja;
}
