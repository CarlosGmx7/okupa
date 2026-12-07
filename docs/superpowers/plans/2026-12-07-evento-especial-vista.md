# Evento especial: vista de la pareja — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La pantalla `#/evento` donde la pareja recorre los momentos, lee la carta y responde, con entrada desde el inicio y Cápsula.

**Architecture:** Se amplía el módulo `js/modulos/evento/`: `datos.js` gana el documento final (carta, frase del no, canción) y la respuesta; `pantallas.js` gana campos en «preparar»; una vista nueva `vista.js` pinta portada, recorrido, escena, carta y celebración. Reglas nuevas en `firebase/firestore.rules`.

**Tech Stack:** JS de módulos sin compilación, Firestore vía `js/nucleo/nube.js`, CSS en `css/componentes.css`, pruebas en `pruebas.html` y reglas con el emulador.

**Spec:** `docs/superpowers/specs/2026-12-07-evento-especial-vista-design.md`

## Global Constraints

- Ningún contenido del evento (carta, frase del no, canción, fotos, títulos) en el repositorio ni en mensajes de commit.
- Apertura: `APERTURA_EVENTO_MS` de `js/nucleo/evento.js` (2026-12-08T23:00Z). Textos de interfaz neutros.
- Carta ≤ 3000 caracteres; frase del no ≤ 300; canción ≤ 20 MB (`TOPE_ARCHIVO`).
- Respetar `prefers-reduced-motion` (`movimientoReducido()` de `js/nucleo/ui.js`).
- Sin desplazamiento horizontal a 360 px. `append` nativo con `''` en lugar de `null`.
- Versión 33: `sw.js` CACHE `okupa-v33`, `js/nucleo/version.js` 33, archivos nuevos en PRECACHE y `pruebas/pwa.prueba.js`.

## Review Focus

1. Un momento sin archivos o con solo audio: la tarjeta y la escena no se rompen (portada genérica con huellita).
2. Medios que tardan en bajar: la escena muestra «Cargando…» y se puede cerrar; abrir la siguiente no se bloquea.
3. Sin carta guardada: tras el último momento la carta muestra un texto neutro y los botones igual funcionan.
4. La pareja entra antes de la hora (permiso denegado): ve «Disponible el 8 de diciembre desde las 6:00 p. m.», sin errores técnicos.
5. Ensayo del autor: tocar «Sí» celebra pero no escribe respuesta.

---

### Task 1: Datos del final y de la respuesta, y reglas

**Files:** Modify `js/modulos/evento/datos.js`, `firebase/firestore.rules`; Test `pruebas/evento-datos.prueba.js`, `firebase/pruebas/evento.test.js`

**Interfaces — Produces:**
- `guardarFinal(nube, pareja, { carta, textoNo, cancion: File|null|undefined }, { limiteMs }) → Promise<void>`: sube la canción (si viene) en partes y escribe `evento_final/final` `{carta, textoNo, cancion: medio|null}`; si `cancion` es `undefined` conserva la anterior.
- `leerFinal(nube, pareja) → Promise<{carta, textoNo, cancion}|null>`
- `leerRespuesta(nube, pareja) → Promise<{si, de, en}|null>`
- `responderSi(nube, pareja) → Promise<void>`: escribe `evento_respuesta/respuesta` `{si:true, de: pareja.lugar, en: nube.horaServidor()}`.
- `mesDe(fecha, primera) → number` (1 + meses completos entre `primera` y `fecha`, 'AAAA-MM-DD').

- [ ] Pruebas: `mesDe('2025-07-20','2025-07-20')===1`, `mesDe('2025-08-19','2025-07-20')===1`, `mesDe('2025-08-20','2025-07-20')===2`, `mesDe('2025-12-08','2025-07-20')===5`; guardarFinal+leerFinal con canción devuelve los mismos bytes vía `leerMedio`; guardarFinal sin `cancion` conserva la anterior; responderSi+leerRespuesta → `{si:true, de:'b'}`.
- [ ] Reglas `evento_final/{id}` como momentos; `evento_respuesta/{id}`: `get` miembro; `list` false; `create` miembro && !esAutorEvento() && eventoAbierto() && id=='respuesta' && keys hasOnly si,de,en && si==true && de==miLugar && en==request.time; sin update/delete. Tests emulador: autor escribe/lee final; pareja no lee final antes; autor no crea respuesta; pareja no crea respuesta antes de la apertura.
- [ ] Commit `feat(evento): carta final, cancion y respuesta en la nube`.

### Task 2: Campos del final en «preparar»

**Files:** Modify `js/modulos/evento/pantallas.js`; Test `pruebas/evento-pantallas.prueba.js`

- [ ] Prueba: grupo «Final» con textarea `.evento-preparar-carta` (maxlength 3000), input `.evento-preparar-no` (maxlength 300), input file `.evento-preparar-cancion` (`accept="audio/*"`), botón «Guardar final» → `leerFinal` devuelve lo escrito; al reabrir la pantalla los textos vienen rellenos y dice «Canción guardada» si hay.
- [ ] Implementar con `guardarFinal`; aviso «Final guardado.» o el error con el patrón de la parte 1.
- [ ] Commit `feat(evento): campos del final en preparar`.

### Task 3: Vista `#/evento`

**Files:** Create `js/modulos/evento/vista.js`, `js/modulos/evento/dibujos.js` (SVG de gato y huellita); Modify `js/modulos/evento/modulo.js` (ruta `''`), `css/componentes.css` (clases `evento-vista-*`); Test `pruebas/evento-vista.prueba.js`

**Interfaces — Produces:** `crearVistaEvento({ ahora = Date.now, reproducir }) → (contenedor, params, ctx) => Promise<void>`; `reproducir(audio)` inyectable (por defecto `audio.play()`), para pruebas.

Comportamiento (spec): portada «Toca para empezar» → recorrido de polaroids alternas (`.evento-vista-momento`, clase `bloqueado`/`siguiente`/`abierto`, rótulo `Mes N`), camino de huellitas, fondo flotante → escena `.evento-vista-escena` (carrusel con flechas y deslizar, título, nota, «Cerrar») → tras el último, sobre `.evento-vista-sobre` → carta `.evento-vista-carta` con Sí/No → No: frase y el «No» se encoge/mueve; Sí: celebración `.evento-vista-fiesta` y `responderSi` (solo si no es autor y no hay respuesta). Con respuesta: todo abierto y «Dijo que sí el <fecha larga>». Música: `<audio loop>` desde la canción, empieza en el toque de portada, botón silenciar, pausa con video/audio de la escena.

- [ ] Pruebas: antes de la hora y sin ser autor → texto de disponible; recorrido abre solo el siguiente; cerrar escena desbloquea el siguiente; tras el último aparece el sobre y la carta con el texto guardado y botones; «No» muestra la frase guardada; «Sí» de la pareja guarda respuesta; «Sí» del autor no guarda; con respuesta todos `abierto` y dice «Dijo que sí»; momento sin archivos no rompe; sin carta muestra texto neutro.
- [ ] Commit `feat(evento): la vista del recorrido, la carta y la respuesta`.

### Task 4: Entradas y versión

**Files:** Modify `js/nucleo/evento.js` (tarjeta abierta → `a` con `href="#/evento"` y detalle «Toca para abrir»), `js/modulos/capsula/pantallas.js` (fila «Nuestro evento especial» arriba desde la apertura), `sw.js`, `js/nucleo/version.js`, `pruebas/pwa.prueba.js`, `ESTADO.md`; Tests en `pruebas/evento.prueba.js`, `pruebas/capsula-pantallas.prueba.js`.

- [ ] Pruebas: tras la apertura la tarjeta es un enlace a `#/evento`; antes no; Cápsula muestra la fila con `href="#/evento"` solo desde la apertura (reloj inyectable `ahora` en `crearPantallasCapsula`).
- [ ] v33, PRECACHE, captura con Playwright de portada/recorrido/carta.
- [ ] Commit `feat(evento): entrada desde el inicio y Cápsula (v33)`.
