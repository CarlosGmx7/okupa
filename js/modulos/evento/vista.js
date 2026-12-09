// La vista del evento especial: portada, recorrido por los momentos, escena de cada día, carta y respuesta.
// Todo el contenido (fotos, textos, carta, canción) viene de la nube de la pareja; aquí solo hay textos neutros.
import { el, movimientoReducido } from '../../nucleo/ui.js';
import { exigirPareja } from '../../nucleo/pantallas-pareja.js';
import { APERTURA_EVENTO_MS } from '../../nucleo/evento.js';
import { listarMomentos, leerMedio, leerFinal, leerRespuesta, responderSi, mesDe, marcarListo, leerMiListo, escucharListoDelOtro, estanJuntos } from './datos.js';
import { crearRasca } from './rasca.js';
import { gato, huella, corazon } from './dibujos.js';

const DISPONIBLE = 'Disponible el 8 de diciembre desde las 6:00 p. m.';
const CARTA_NEUTRA = 'Tengo algo que preguntarte…';
const NO_NEUTRO = '¿Segura? Mira bien.';

function fechaLarga(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
const msDe = (en) => (typeof en?.toMillis === 'function' ? en.toMillis() : typeof en?.seconds === 'number' ? en.seconds * 1000 : Number(en));
const fechaDeMs = (ms) => new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });

// Fondo vivo: corazones y huellitas que suben despacio (sin animación si se pidió reducir movimiento).
function fondoFlotante() {
  const fondo = el('div', { clase: 'evento-vista-fondo', 'aria-hidden': 'true' });
  if (movimientoReducido()) return fondo;
  for (let i = 0; i < 14; i++) {
    const nodo = i % 3 === 0 ? huella('evento-vista-flota') : corazon('evento-vista-flota');
    nodo.style.left = `${(i * 37) % 100}%`;
    nodo.style.animationDelay = `${-(i * 1.7) % 18}s`;
    nodo.style.animationDuration = `${14 + (i % 5) * 2}s`;
    nodo.style.setProperty('--tam', `${14 + (i % 4) * 6}px`);
    fondo.append(nodo);
  }
  return fondo;
}

// Lluvia de corazones, huellitas y gatitos al decir que sí; si hay premio, se raspa ahí mismo.
function fiesta(alCerrar, premio = '') {
  const capa = el('div', { clase: 'evento-vista-fiesta', role: 'dialog', 'aria-label': 'Celebración' });
  if (!movimientoReducido()) {
    for (let i = 0; i < 36; i++) {
      const tipo = i % 6 === 0 ? gato('evento-vista-cae') : i % 2 ? corazon('evento-vista-cae') : huella('evento-vista-cae');
      tipo.style.left = `${(i * 29) % 100}%`;
      tipo.style.animationDelay = `${(i % 12) * 0.25}s`;
      tipo.style.setProperty('--tam', `${18 + (i % 5) * 8}px`);
      capa.append(tipo);
    }
  }
  capa.append(el('div', { clase: 'evento-vista-fiesta-centro' },
    gato('evento-gato evento-vista-fiesta-gato'),
    el('p', { clase: 'evento-vista-fiesta-texto' }, '¡Sí! ❤'),
    premio ? crearRasca(premio) : '',
    el('button', { clase: 'boton boton-principal', type: 'button', onclick: () => { capa.remove(); alCerrar(); } }, 'Seguir')));
  return capa;
}

export function crearVistaEvento({ ahora = Date.now, reproducir = (audio) => audio.play() } = {}) {
  return async function vista(contenedor, _params, ctx) {
    const zona = el('div');
    contenedor.append(el('a', { clase: 'volver', href: '#/' }, '← Inicio'), zona);
    const r = await exigirPareja(zona, ctx);
    if (!r) return;
    const { nube, pareja } = r;
    const disponible = () => zona.replaceChildren(el('div', { clase: 'evento-vista-espera' },
      gato('evento-gato evento-vista-espera-gato'), el('p', {}, DISPONIBLE)));

    let esAutor = false;
    try { esAutor = (await nube.leer(`parejas/${pareja.codigo}/evento/meta`))?.autor === pareja.lugar; } catch { /* sin meta */ }
    if (!esAutor && ahora() < APERTURA_EVENTO_MS) { disponible(); return; }

    zona.replaceChildren(el('p', { clase: 'vacio' }, 'Cargando…'));
    let momentos;
    let final;
    let respuesta;
    try {
      [momentos, final, respuesta] = await Promise.all([
        listarMomentos(nube, pareja), leerFinal(nube, pareja), leerRespuesta(nube, pareja).catch(() => null)]);
    } catch (e) {
      if ((e?.codigo ?? e?.code) === 'permiso' || /permission/i.test(e?.message || '')) disponible();
      else zona.replaceChildren(el('p', { clase: 'vacio' }, 'No se pudo abrir. Revisa la conexión y vuelve a intentar.'));
      return;
    }

    // Archivos: se bajan una vez y se guardan como URL locales mientras dure la pantalla.
    const urls = new Map();
    const blobUrl = (medio) => {
      if (!urls.has(medio.id)) urls.set(medio.id, leerMedio(nube, pareja, medio).then((b) => URL.createObjectURL(b)));
      return urls.get(medio.id);
    };
    const precargar = (m) => (m?.medios || []).forEach((x) => blobUrl(x).catch(() => urls.delete(x.id)));

    // Música de fondo.
    let audio = null;
    let salio = false;
    let musicaActiva = false;
    let pausadaPorEscena = false;
    const botonMusica = el('button', {
      clase: 'evento-vista-musica', type: 'button', 'aria-label': 'Silenciar música', hidden: true,
      onclick: () => {
        if (!audio) return;
        // Si el celular no dejó arrancar la música con la portada, este toque la arranca.
        if (audio.paused && !pausadaPorEscena) {
          audio.muted = false;
          botonMusica.textContent = '♪';
          Promise.resolve().then(() => reproducir(audio)).catch(() => {});
          return;
        }
        audio.muted = !audio.muted;
        botonMusica.textContent = audio.muted ? '♪̸' : '♪';
        botonMusica.setAttribute('aria-label', audio.muted ? 'Activar música' : 'Silenciar música');
      },
    }, '♪');
    const sonar = () => { if (audio && musicaActiva && !pausadaPorEscena && !salio) Promise.resolve().then(() => reproducir(audio)).catch(() => {}); };
    if (final?.cancion) {
      blobUrl(final.cancion).then((u) => {
        if (salio) return;
        audio = el('audio', { src: u, loop: true, preload: 'auto' });
        botonMusica.hidden = false;
        sonar();
      }).catch(() => {});
    }
    const pausarMusica = () => { pausadaPorEscena = true; audio?.pause(); };
    const seguirMusica = () => { pausadaPorEscena = false; sonar(); };

    const primera = momentos[0]?.fecha;
    // El avance se guarda en el celular: si se sale sin querer (botón atrás), al volver sigue donde iba.
    const CLAVE_AVANCE = `okupa:evento:abiertos:${pareja.codigo}`;
    const guardado = Number(ctx.almacen?.leer?.(CLAVE_AVANCE, 0)) || 0;
    let abiertos = respuesta ? momentos.length : Math.min(guardado, momentos.length);
    const recorrido = el('div', { clase: 'evento-vista-camino' });
    const final_ = el('div', { clase: 'evento-vista-final' });
    let cartaAbierta = !!respuesta;
    let repitiendo = false; // recorrer otra vez desde el inicio (también si ya dijo que sí)
    let recienAbierto = -1; // el momento que se acaba de cerrar (para animarlo)
    const lento = () => !movimientoReducido();
    // Sube o baja el volumen de la música poco a poco.
    function volumen(hasta, ms = 1200) {
      if (!audio) return;
      const desde = audio.volume;
      const t0 = performance.now();
      const paso = (t) => {
        const k = Math.min(1, (t - t0) / ms);
        try { audio.volume = desde + (hasta - desde) * k; } catch { /* algunos celulares no dejan */ }
        if (k < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    }

    function tarjeta(m, i) {
      const estado = i < abiertos ? 'abierto' : i === abiertos ? 'siguiente' : 'bloqueado';
      const foto = el('span', { clase: 'evento-vista-foto' });
      const primeraFoto = (m.medios || []).find((x) => x.tipo === 'foto');
      if (estado === 'abierto' && primeraFoto) {
        blobUrl(primeraFoto).then((u) => foto.replaceChildren(el('img', { src: u, alt: '' }))).catch(() => {});
      }
      foto.append(estado === 'abierto' ? huella('evento-huella evento-vista-foto-huella') : el('span', { clase: 'evento-vista-candado', 'aria-hidden': 'true' }, estado === 'siguiente' ? '✨' : '🔒'));
      const lado = i % 2 ? 'der' : 'izq';
      const nodo = el('button', {
        type: 'button', clase: `evento-vista-momento evento-vista-${lado}`,
        'aria-label': estado === 'bloqueado' ? 'Momento todavía cerrado' : `Abrir el momento del ${fechaLarga(m.fecha)}`,
        onclick: (e) => { if (estado !== 'bloqueado') abrirEscena(m, i, e.currentTarget); },
      },
      el('span', { clase: 'evento-vista-polaroid' }, foto,
        el('span', { clase: 'evento-vista-pie' },
          el('span', { clase: 'evento-vista-mes' }, `Mes ${primera ? mesDe(m.fecha, primera) : 1}`),
          el('span', { clase: 'evento-vista-fecha' }, fechaLarga(m.fecha)),
          estado === 'abierto' && m.titulo ? el('span', { clase: 'evento-vista-titulo' }, m.titulo) : '',
          estado === 'siguiente' ? el('span', { clase: 'evento-vista-toca' }, 'Toca aquí') : '')));
      nodo.dataset.estado = estado;
      if (i === recienAbierto) nodo.classList.add('revelando'); // la polaroid se revela como foto instantánea
      nodo.style.setProperty('--giro', `${[-4, 3, -2, 5, -3, 2][i % 6]}deg`);
      return nodo;
    }
    function tramo(i) {
      // Camino de huellitas que cruza de un lado al otro entre dos momentos.
      const tr = el('div', { clase: `evento-vista-tramo ${i % 2 ? 'hacia-izq' : 'hacia-der'}${i === recienAbierto ? ' caminando' : ''}`, 'aria-hidden': 'true' });
      for (let k = 0; k < 4; k++) tr.append(huella('evento-huella evento-vista-paso'));
      return tr;
    }
    function pintarRecorrido() {
      const hijos = [];
      momentos.forEach((m, i) => { if (i) hijos.push(tramo(i - 1)); hijos.push(tarjeta(m, i)); });
      recorrido.replaceChildren(...hijos);
      pintarFinal();
    }

    function pintarFinal() {
      if (abiertos < momentos.length) { final_.replaceChildren(); return; }
      if (!cartaAbierta) {
        // Llegada: se oscurece, los corazones se juntan, la música baja y un gatito trae el sobre.
        const raiz = final_.closest('.evento-vista');
        raiz?.classList.add('evento-vista-oscuro');
        volumen(0.45);
        // Botón fijo para volver al recorrido de los meses en cualquier momento de la carta.
        if (raiz && !raiz.querySelector('.evento-vista-regresar')) {
          const regresar = el('button', {
            clase: 'evento-vista-regresar', type: 'button',
            onclick: () => {
              raiz.classList.remove('evento-vista-oscuro');
              regresar.remove();
              volumen(1);
              window.scrollTo?.({ top: 0, behavior: lento() ? 'smooth' : 'auto' });
            },
          }, '← Volver a los momentos');
          raiz.append(regresar);
        }
        const corazones = el('div', { clase: 'evento-vista-junta', 'aria-hidden': 'true' });
        for (let k = 0; k < 10; k++) {
          const c = corazon('evento-vista-junta-corazon');
          const ang = (k / 10) * Math.PI * 2;
          c.style.setProperty('--dx', `${Math.round(Math.cos(ang) * 180)}px`);
          c.style.setProperty('--dy', `${Math.round(Math.sin(ang) * 220)}px`);
          c.style.animationDelay = `${(k % 5) * 0.12}s`;
          corazones.append(c);
        }
        const sobre = el('button', {
          type: 'button', clase: 'evento-vista-sobre',
          onclick: () => {
            if (sobre.classList.contains('abriendo')) return;
            const abrirCarta = () => { cartaAbierta = true; pintarFinal(); final_.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); };
            if (!lento()) { abrirCarta(); return; }
            sobre.classList.add('abriendo');
            setTimeout(abrirCarta, 750);
          },
        },
        el('span', { clase: 'evento-vista-sobre-cuerpo', 'aria-hidden': 'true' },
          el('span', { clase: 'evento-vista-sobre-solapa' }), el('span', { clase: 'evento-vista-sobre-papel' }), el('span', { clase: 'evento-vista-sobre-sello' }, '❤')),
        el('span', { clase: 'evento-vista-sobre-texto' }, 'Una última cosa…'));
        final_.replaceChildren(tramo(momentos.length), el('div', { clase: 'evento-vista-llegada' },
          corazones, el('span', { clase: 'evento-vista-gato-camina', 'aria-hidden': 'true' }, gato('evento-gato')), sobre));
        return;
      }
      // La carta se escribe palabra por palabra, despacio, para leerla juntos.
      const PAUSA = 0.14;
      let n = 0;
      const animar = !respuesta || repitiendo;
      const parrafos = (final?.carta || CARTA_NEUTRA).split(/\n+/).filter(Boolean).map((t) => el('p', {},
        ...t.split(/\s+/).filter(Boolean).flatMap((w) => {
          const span = el('span', { clase: animar ? 'evento-vista-palabra' : 'evento-vista-palabra fija' }, w);
          span.style.animationDelay = `${(n++) * PAUSA + 0.9}s`;
          return [span, ' '];
        })));
      const finEscritura = animar ? n * PAUSA + 1.2 : 0;
      const carta = el('div', { clase: 'evento-vista-carta' }, gato('evento-gato evento-vista-carta-gato'), ...parrafos);
      // Flechas en la esquina para saltar la escritura palabra por palabra y ver todo ya.
      let alTerminar = null;
      const saltar = animar ? el('button', {
        clase: 'evento-vista-saltar', type: 'button', 'aria-label': 'Saltar la animación',
        onclick: () => { carta.classList.add('saltada'); saltar.remove(); clearTimeout(alTerminar); volumen(1); },
      }, el('span', { 'aria-hidden': 'true' }, '»')) : null;
      if (saltar) carta.prepend(saltar);
      if (respuesta) {
        const ms = msDe(respuesta.en);
        const dijo = el('p', { clase: 'evento-vista-dijo' }, Number.isFinite(ms) ? `Dijo que sí el ${fechaDeMs(ms)} ❤` : 'Dijo que sí ❤');
        dijo.style.setProperty('--tras', `${finEscritura}s`); // aparece cuando termina de escribirse la carta
        carta.append(dijo);
        if (final?.premio) {
          const rasca = crearRasca(final.premio);
          rasca.classList.add('evento-vista-rasca-tras');
          rasca.style.setProperty('--tras', `${finEscritura}s`);
          carta.append(rasca);
        }
        final_.replaceChildren(carta);
        alTerminar = setTimeout(() => { saltar?.remove(); volumen(1); }, finEscritura * 1000);
        return;
      }
      const frase = el('p', { clase: 'evento-vista-frase-no', role: 'status', 'aria-live': 'polite' });
      let veces = 0;
      const si = el('button', { clase: 'boton boton-principal evento-vista-si', type: 'button', onclick: () => decirSi() }, 'Sí');
      const no = el('button', {
        clase: 'boton evento-vista-no', type: 'button',
        onclick: () => {
          veces += 1;
          frase.textContent = final?.textoNo || NO_NEUTRO;
          no.style.setProperty('--escala', String(Math.max(0.35, 1 - veces * 0.18)));
          no.style.setProperty('--mx', `${(veces % 2 ? 1 : -1) * Math.min(60, 18 * veces)}px`);
          si.style.setProperty('--escala', String(Math.min(1.6, 1 + veces * 0.15)));
        },
      }, 'No');
      const botones = el('div', { clase: 'evento-vista-botones' }, si, no);
      botones.style.setProperty('--tras', `${finEscritura}s`);
      carta.append(botones, frase);
      final_.replaceChildren(carta);
      // La música vuelve a su volumen cuando aparecen los botones.
      alTerminar = setTimeout(() => { saltar?.remove(); volumen(1); }, finEscritura * 1000);
    }

    async function decirSi() {
      const capa = fiesta(() => pintarFinal(), final?.premio || '');
      document.body.append(capa);
      if (esAutor) return; // ensayo: no se guarda
      try {
        await responderSi(nube, pareja);
        respuesta = { si: true, de: pareja.lugar, en: ahora() };
      } catch { /* si falla, la celebración sigue; al volver a entrar se puede responder otra vez */ }
    }

    function abrirEscena(m, i, origen = null) {
      if (document.querySelector('.evento-vista-escena')) return;
      const medios = m.medios || [];
      let actual = 0;
      const marco = el('div', { clase: 'evento-vista-marco' });
      const contador = el('span', { clase: 'evento-vista-contador' });
      const mostrar = async () => {
        contador.textContent = medios.length > 1 ? `${actual + 1} / ${medios.length}` : '';
        if (!medios.length) { marco.replaceChildren(huella('evento-huella evento-vista-marco-huella')); return; }
        const medio = medios[actual];
        const pedido = actual;
        marco.replaceChildren(el('p', { clase: 'vacio' }, 'Cargando…'));
        try {
          const u = await blobUrl(medio);
          if (pedido !== actual) return;
          let nodo;
          if (medio.tipo === 'foto') nodo = el('img', { src: u, alt: '' });
          else {
            nodo = el(medio.tipo === 'video' ? 'video' : 'audio', { src: u, controls: true, playsinline: true, preload: 'auto' });
          }
          if (direccion) nodo.classList.add(direccion > 0 ? 'entra-der' : 'entra-izq');
          marco.replaceChildren(nodo);
        } catch {
          urls.delete(medio.id);
          if (pedido === actual) marco.replaceChildren(el('p', { clase: 'vacio' }, 'No se pudo cargar. Toca otra vez la flecha.'));
        }
      };
      let direccion = 0;
      const mover = (paso) => {
        if (medios.length < 2) return;
        direccion = paso;
        actual = (actual + paso + medios.length) % medios.length;
        marco.querySelectorAll('video, audio').forEach((v) => v.pause());
        mostrar();
      };
      // Mientras suena un video o audio: la música se pausa y no se descarga nada más (para que no se trabe).
      let reproduciendo = false;
      let precargado = false;
      const intentarPrecarga = () => {
        if (precargado || reproduciendo) return;
        precargado = true;
        precargar(momentos[i + 1]);
      };
      marco.addEventListener('play', () => { reproduciendo = true; pausarMusica(); }, true);
      const alParar = () => { reproduciendo = false; seguirMusica(); intentarPrecarga(); };
      marco.addEventListener('pause', alParar, true);
      marco.addEventListener('ended', alParar, true);
      let x0 = null;
      marco.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
      marco.addEventListener('touchend', (e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0;
        x0 = null;
        if (Math.abs(dx) > 40) mover(dx < 0 ? 1 : -1);
      });
      // El botón atrás del celular cierra la escena en vez de salir del evento.
      const alAtras = () => cerrar(true);
      let cerrando = false;
      const cerrar = (desdeAtras = false) => {
        if (cerrando) return;
        cerrando = true;
        window.removeEventListener('popstate', alAtras);
        if (!desdeAtras && history.state?.eventoEscena) history.back();
        escena.querySelectorAll('video, audio').forEach((v) => v.pause());
        const vuelta = vuelo(true);
        if (vuelta) vuelta.finished.then(terminar, terminar);
        else terminar();
      };
      // La escena crece desde la polaroid tocada (y al cerrar vuelve a ella).
      function vuelo(alReves) {
        const pol = origen?.isConnected && origen.querySelector('.evento-vista-polaroid');
        if (!pol || !lento() || typeof escena.animate !== 'function') return null;
        const r = pol.getBoundingClientRect();
        const vw = window.innerWidth || 1;
        const vh = window.innerHeight || 1;
        const desde = {
          transform: `translate(${r.left + r.width / 2 - vw / 2}px, ${r.top + r.height / 2 - vh / 2}px) scale(${r.width / vw}, ${r.height / vh}) rotate(${getComputedStyle(origen).getPropertyValue('--giro') || '0deg'})`,
          opacity: 0.3, borderRadius: '24px',
        };
        const hasta = { transform: 'none', opacity: 1, borderRadius: '0px' };
        return escena.animate(alReves ? [hasta, desde] : [desde, hasta],
          { duration: alReves ? 380 : 560, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
      }
      const terminar = () => {
        if (!escena.isConnected) return;
        escena.remove();
        document.body.classList.remove('evento-escena-abierta');
        intentarPrecarga();
        seguirMusica();
        if (i === abiertos) {
          recienAbierto = i;
          abiertos += 1;
          try { ctx.almacen?.escribir?.(CLAVE_AVANCE, abiertos); } catch { /* sin almacenamiento: solo en memoria */ }
          pintarRecorrido();
          const siguiente = recorrido.querySelector('[data-estado="siguiente"]') || final_;
          siguiente.scrollIntoView?.({ behavior: movimientoReducido() ? 'auto' : 'smooth', block: 'center' });
        }
      };
      const escena = el('div', { clase: 'evento-vista-escena', role: 'dialog', 'aria-modal': 'true', 'aria-label': fechaLarga(m.fecha) },
        el('div', { clase: 'evento-vista-escena-cabeza' },
          el('span', { clase: 'evento-vista-mes' }, `Mes ${primera ? mesDe(m.fecha, primera) : 1}`),
          el('span', { clase: 'evento-vista-fecha' }, fechaLarga(m.fecha)),
          el('button', { clase: 'boton-texto evento-vista-cerrar', type: 'button', onclick: () => cerrar() }, 'Cerrar')),
        m.titulo ? el('h2', { clase: 'evento-vista-escena-titulo' }, m.titulo) : '',
        el('div', { clase: 'evento-vista-visor' },
          medios.length > 1 ? el('button', { clase: 'evento-vista-flecha', type: 'button', 'aria-label': 'Anterior', onclick: () => mover(-1) }, '‹') : '',
          marco,
          medios.length > 1 ? el('button', { clase: 'evento-vista-flecha', type: 'button', 'aria-label': 'Siguiente', onclick: () => mover(1) }, '›') : ''),
        contador,
        m.nota ? el('p', { clase: 'evento-vista-nota' }, m.nota) : '');
      document.body.append(escena);
      if (lento()) escena.classList.add('con-vuelo');
      // El fondo queda tapado: se pausa y retoma donde iba al cerrar.
      document.body.classList.add('evento-escena-abierta');
      // Al terminar de entrar se suelta la animación, para que el video no quede dentro de una capa animada.
      const entrada = vuelo(false);
      entrada?.finished.then(() => entrada.cancel(), () => {});
      try { history.pushState({ eventoEscena: true }, ''); } catch { /* sin historial */ }
      window.addEventListener('popstate', alAtras);
      mostrar();
      // El siguiente momento se descarga cuando ya terminó la entrada (y no mientras suena un video).
      setTimeout(intentarPrecarga, 1200);
    }

    // Portada.
    const empezar = ({ desdeInicio = false } = {}) => {
      if (desdeInicio) {
        repitiendo = true;
        abiertos = 0;
        cartaAbierta = false;
        try { ctx.almacen?.escribir?.(CLAVE_AVANCE, 0); } catch { /* solo en memoria */ }
      }
      musicaActiva = true;
      sonar();
      zona.replaceChildren(el('div', { clase: 'evento-vista' },
        fondoFlotante(),
        el('header', { clase: 'evento-vista-cabecera' },
          gato('evento-gato evento-vista-cabecera-gato'),
          el('h1', { clase: 'evento-vista-titulo-grande' }, 'Nuestra historia'),
          el('p', { clase: 'evento-vista-sub' }, momentos.length ? `Desde el ${fechaLarga(primera)}` : '')),
        recorrido, final_));
      zona.append(botonMusica);
      pintarRecorrido();
      precargar(momentos[abiertos]);
    };
    // Para empezar tocan los dos (cada uno en su celular): se marca «listo» y se espera el del otro.
    let espera = null;
    const pararEspera = () => {
      if (!espera) return;
      clearInterval(espera.latido);
      espera.dejar?.();
      espera.caja.remove();
      opcionesPortada.hidden = false;
      espera = null;
    };
    function juntos(opciones) {
      if (espera) return;
      // El toque desbloquea el audio, para que pueda sonar cuando el otro toque.
      if (audio) Promise.resolve().then(() => reproducir(audio)).then(() => { if (!musicaActiva) audio.pause(); }).catch(() => {});
      const estado = el('p', { clase: 'evento-vista-juntos-estado', role: 'status', 'aria-live': 'polite' }, 'Esperando a tu pareja…');
      const caja = el('div', { clase: 'evento-vista-juntos' },
        el('div', { clase: 'evento-vista-juntos-marcas' },
          el('span', { clase: 'evento-vista-juntos-marca lista' }, 'Tú ✓'),
          el('span', { clase: 'evento-vista-juntos-marca' }, 'Tu pareja …')),
        estado,
        el('p', { clase: 'evento-vista-juntos-ayuda' }, 'Los dos tienen que tocar el botón, cada uno en su celular.'),
        el('button', { clase: 'boton', type: 'button', onclick: pararEspera }, 'Cancelar'));
      opcionesPortada.hidden = true;
      portada.append(caja);
      let mio = null;
      let otro = null;
      const revisar = () => {
        if (espera?.caja === caja && estanJuntos(mio, otro)) { pararEspera(); empezar(opciones); }
      };
      const latir = () => marcarListo(nube, pareja)
        .then(() => leerMiListo(nube, pareja))
        .then((d) => { mio = d; estado.textContent = 'Esperando a tu pareja…'; revisar(); })
        .catch(() => { estado.textContent = 'No se pudo avisar. Revisa la conexión; se sigue intentando…'; });
      espera = { caja, latido: setInterval(latir, 30000), dejar: null };
      espera.dejar = escucharListoDelOtro(nube, pareja, (d) => { otro = d; revisar(); });
      latir();
    }

    const opcionesPortada = abiertos > 0
      ? el('div', { clase: 'evento-vista-portada-opciones' },
        el('button', { clase: 'boton boton-principal boton-grande', type: 'button', onclick: () => juntos({ desdeInicio: true }) }, 'Recorrer desde el inicio'),
        el('button', { clase: 'boton', type: 'button', onclick: () => juntos() }, 'Ver todo desbloqueado'))
      : el('button', { clase: 'boton boton-principal boton-grande', type: 'button', onclick: () => juntos() }, 'Toca para empezar');
    // Si ya se vio algo (en este celular) o ya respondió, se puede repetir desde el inicio o verlo todo abierto.
    const portada = el('div', { clase: 'evento-vista-portada' },
      fondoFlotante(),
      gato('evento-gato evento-vista-portada-gato'),
      el('p', { clase: 'evento-vista-portada-texto' }, 'Algo especial para ti'),
      opcionesPortada);
    zona.replaceChildren(portada);

    // Al salir: se apaga la música y se sueltan los archivos.
    window.addEventListener('hashchange', () => {
      salio = true;
      pararEspera();
      audio?.pause();
      document.body.classList.remove('evento-escena-abierta');
      document.querySelectorAll('.evento-vista-escena, .evento-vista-fiesta').forEach((n) => n.remove());
      for (const p of urls.values()) p.then((u) => URL.revokeObjectURL(u)).catch(() => {});
    }, { once: true });
  };
}
