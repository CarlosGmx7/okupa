# Evento especial: cargar los momentos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una pantalla oculta `#/evento/preparar` donde el autor carga momentos (fecha, título, nota, fotos/videos/audios) y los sube a Firestore en trozos, legibles por la pareja solo desde la hora de apertura.

**Architecture:** Módulo nuevo `js/modulos/evento/` (datos + pantalla, sin acceso en el inicio). Los archivos se guardan en base64 partido en documentos de `evento_partes`; los momentos en `evento_momentos`; el autor en `evento/meta`. Las reglas de Firestore dan lectura al otro miembro solo desde 2026-12-08 23:00 UTC.

**Tech Stack:** JS de navegador sin compilar (módulos ES), Firestore vía `js/nucleo/nube.js`, pruebas en `pruebas.html` (corredor propio) y reglas con el emulador (`firebase/pruebas/*.test.js`, `node --test`).

**Spec:** `docs/superpowers/specs/2026-12-07-evento-especial-design.md`

## Global Constraints

- Nada del contenido del evento va al repositorio ni a mensajes de commit; los textos de código y commits son neutros («evento especial», «momentos»).
- Apertura: `2026-12-08T23:00:00Z` (6:00 p. m. de Colombia).
- Trozo de base64: como máximo `700000` caracteres por documento de `evento_partes`.
- Fotos: lado mayor `1600` px, JPEG calidad `0.82`. Videos y audios: tope `20 * 1024 * 1024` bytes por archivo, sin achicar.
- Rutas en Firestore: `parejas/{codigo}/evento/meta`, `parejas/{codigo}/evento_momentos/{id}`, `parejas/{codigo}/evento_partes/{medioId}_{n}`.
- Cada cambio: subir `CACHE` de `sw.js` y `VERSION`/`FECHA_VERSION` de `js/nucleo/version.js` (v32), archivos nuevos en `PRECACHE` y en `pruebas/pwa.prueba.js`, pruebas nuevas en `pruebas.html`.
- Letras en rem; `append` nativo con `null` pinta «null» (usar `el()` o `''`).

## Review Focus

1. Un video de más de 20 MB: se rechaza con mensaje claro y el resto del momento sí se sube.
2. Falla de red a mitad de «Finalizar»: lo ya subido no se repite al reintentar (los momentos se marcan subidos uno por uno).
3. Fotos HEIC o que el navegador no puede dibujar: no rompen la carga; se suben tal cual si pesan ≤ 20 MB, si no se rechazan.
4. Cerrar o salir de la pantalla con pendientes sin subir: se pregunta antes (`beforeunload` y al tocar «Volver»).
5. La otra persona abre `#/evento/preparar`: no ve contenido (las reglas lo niegan) y no puede escribir; la pantalla dice que no está disponible.

---

### Task 1: Datos del evento

**Files:**
- Create: `js/modulos/evento/datos.js`
- Test: `pruebas/evento-datos.prueba.js` (y agregarla a `pruebas.html`)

**Interfaces:**
- Produces:
  - `partirBase64(texto: string, tam = 700000) -> string[]`, `unirBase64(partes: string[]) -> string`
  - `aBase64(blob: Blob) -> Promise<string>` (sin el prefijo `data:`), `deBase64(texto, mime) -> Blob`
  - `achicarFoto(archivo: File, { lado = 1600, calidad = 0.82 }) -> Promise<Blob>`; si no se puede dibujar, devuelve el mismo archivo.
  - `TOPE_ARCHIVO = 20 * 1024 * 1024`, `tipoDe(archivo) -> 'foto'|'video'|'audio'|null`
  - `asegurarAutor(nube, pareja) -> Promise<'a'|'b'>` (crea `evento/meta` `{ autor: pareja.lugar }` si no existe; devuelve el autor)
  - `subirMomento(nube, pareja, { fecha, titulo, nota, archivos: File[] }, { orden, alProgreso(hechos, total) }) -> Promise<{ id, rechazados: string[] }>`: para cada archivo (foto achicada), escribe sus partes y al final el documento del momento con `medios: [{ id, tipo, mime, partes }]`; un archivo > tope va a `rechazados` (por nombre) y no se sube.
  - `listarMomentos(nube, pareja) -> Promise<Array<{ id, orden, fecha, titulo, nota, medios }>>` ordenados por `fecha` y luego `orden`.
  - `borrarMomento(nube, pareja, momento) -> Promise<void>` (borra sus partes y el documento).
  - `leerMedio(nube, pareja, medio) -> Promise<Blob>` (para la parte 2).

- [ ] **Step 1: Write the failing tests** — `evento: partir y unir base64 da lo mismo` (texto de 1.500.001 caracteres con `tam` 700000 → 3 partes, unir === original); `evento: subirMomento guarda partes y el momento, en orden` (nube falsa, dos archivos pequeños `Blob` de video/audio; luego `listarMomentos` devuelve el momento con 2 medios y `leerMedio` devuelve los mismos bytes); `evento: un archivo de más de 20 MB queda en rechazados y no se sube` (objeto con `size: TOPE_ARCHIVO + 1`, `type: 'video/mp4'`, `name: 'grande.mp4'`); `evento: listar ordena por fecha y luego por orden`; `evento: borrarMomento quita el momento y sus partes`; `evento: asegurarAutor crea meta una vez y respeta al primero`.
- [ ] **Step 2: Run** `pruebas.html` → las nuevas fallan (módulo inexistente).
- [ ] **Step 3: Implement** `js/modulos/evento/datos.js` con las firmas de arriba. `achicarFoto` usa `createImageBitmap` + `OffscreenCanvas`/`canvas.toBlob('image/jpeg', calidad)` y cae al archivo original si falla. Ids con `crypto.randomUUID()` sin guiones. Partes como `{ datos }` en `evento_partes/{medioId}_{n}`.
- [ ] **Step 4: Run** `pruebas.html` → 0 fallaron.
- [ ] **Step 5: Commit** `feat(evento): datos para guardar los momentos en trozos`.

### Task 2: Reglas de Firestore

**Files:**
- Modify: `firebase/firestore.rules` (dentro de `match /parejas/{codigo}`)
- Test: `firebase/pruebas/evento.test.js`

**Interfaces:**
- Consumes: las rutas de la Task 1.
- Produces: `function esAutorEvento(codigo)` = existe `evento/meta` y `meta.autor == miLugar(codigo)`; `function eventoAbierto()` = `request.time >= timestamp.value(1796770800000)`.

- [ ] **Step 1: Write the failing tests** — `meta: un miembro la crea con autor = su lugar; no con el lugar del otro; nadie la cambia después`; `momentos y partes: el autor lee y escribe antes de la apertura`; `el otro miembro no lee ni escribe antes de la apertura` (emulador sin hora futura: usar la hora real, que es anterior); `quien no es miembro nunca lee`. Para «después de la apertura» basta probar la función con una constante: dejar la fecha en una función `aperturaEvento()` y verificar con una prueba de texto que el archivo contiene `timestamp.value(1796770800000)`.
- [ ] **Step 2: Run** `cd firebase && node emuladores.mjs exec "node --test pruebas/evento.test.js"` → fallan.
- [ ] **Step 3: Implement** las reglas: `match /evento/{doc}` (solo `meta`): `allow get: if esMiembro(codigo)`; `allow create: if esMiembro(codigo) && doc == 'meta' && request.resource.data.keys().hasOnly(['autor']) && request.resource.data.autor == miLugar(codigo)`; `allow update, delete: if false`. `match /evento_momentos/{id}` y `match /evento_partes/{id}`: `allow read: if esMiembro(codigo) && (esAutorEvento(codigo) || eventoAbierto())`; `allow write: if esMiembro(codigo) && esAutorEvento(codigo)`.
- [ ] **Step 4: Run** la prueba y toda la suite de reglas → 0 fallos nuevos.
- [ ] **Step 5: Commit** `feat(evento): reglas, solo el autor antes de la apertura`.

### Task 3: Pantalla «Preparar evento»

**Files:**
- Create: `js/modulos/evento/modulo.js`, `js/modulos/evento/pantallas.js`
- Modify: `modulos.json` (agregar `"evento"`), `sw.js` (`PRECACHE` + `CACHE` `okupa-v32`), `js/nucleo/version.js` (32, `2026-12-07`), `pruebas/pwa.prueba.js`, `css/componentes.css`, `pruebas.html`
- Test: `pruebas/evento-pantallas.prueba.js`

**Interfaces:**
- Consumes: Task 1 (`asegurarAutor`, `subirMomento`, `listarMomentos`, `borrarMomento`, `tipoDe`, `TOPE_ARCHIVO`).
- Produces: módulo `{ id: 'evento', nombre: 'Evento', rutas: { preparar: pantallas.preparar } }` sin `accesoJuntos` ni tarjetas; `crearPantallasEvento({ confirmar = globalThis.confirm })` devuelve `{ preparar(contenedor, params, ctx) }`.

- [ ] **Step 1: Write the failing tests** (con nube falsa y pareja enlazada) — `evento pantalla: Continuar agrega el momento a pendientes y limpia el formulario` (fecha `2025-07-20`, título, un archivo falso); `evento pantalla: sin fecha o sin archivos, Continuar avisa y no agrega`; `evento pantalla: Finalizar sube los pendientes en orden y los muestra arriba como guardados`; `evento pantalla: un archivo de más de 20 MB sale en el aviso y el resto se sube`; `evento pantalla: si no eres el autor dice que no está disponible y no muestra el formulario`; `evento pantalla: Borrar un guardado pide confirmar y lo quita`; `evento: modulos.json tiene evento y no tiene acceso en el inicio`.
- [ ] **Step 2: Run** `pruebas.html` → fallan.
- [ ] **Step 3: Implement** la pantalla: `exigirPareja`; `asegurarAutor` (si el autor no es este lugar → texto «Esta sección no está disponible.»); lista «Ya guardado» (fecha larga es-CO, título, «N archivos», botón Borrar); formulario (input `date`, título ≤ 80, nota ≤ 2000, input `file` `multiple` `accept="image/*,video/*,audio/*"` con miniaturas `URL.createObjectURL`); «Continuar»; lista «Por subir» con «Quitar»; «Finalizar» con progreso `Subiendo X de Y archivos…`, que sube momento por momento (orden = posición global creciente: `max(orden guardado) + 1…`) y quita de pendientes cada uno al terminar; aviso de rechazados por nombre; error de red → «No se pudo subir. Revisa la conexión y toca Finalizar otra vez.»; `beforeunload` con pendientes. Estilos con clases `evento-preparar-*`.
- [ ] **Step 4: Run** `pruebas.html` → 0 fallaron; captura con Playwright en 390×844 para ver la pantalla.
- [ ] **Step 5: Commit** `feat(evento): pantalla para preparar los momentos` y actualizar `ESTADO.md` (neutro).

### Task 4: Entrega a Carlos (sin código)

- [ ] Achicar el video del 12 de septiembre con ffmpeg (720 px de ancho, H.264 CRF ~28, AAC 96k) a ≤ 15 MB en el scratchpad y enviarlo con `SendUserFile`; nunca al repo.
- [ ] Publicar en `main` cuando Carlos lo pida; pasarle el enlace `https://carlosgmx7.github.io/okupa/#/evento/preparar` y las reglas para pegar.
