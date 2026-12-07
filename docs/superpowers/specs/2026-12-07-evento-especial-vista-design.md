# Evento especial: lo que ve la pareja (parte 2 de 2)

Fecha: 2026-12-07. Se abre el 2026-12-08 a las 6:00 p. m. de Colombia (23:00 UTC). Parte 1:
`2026-12-07-evento-especial-design.md` (cómo el autor carga los momentos).

## Para qué

El autor (Carlos) le muestra a su pareja, **estando juntos**, un recorrido por los meses de la relación que ella va
desbloqueando con toques. Al final aparece una carta suya con una invitación y ella responde. Debe sentirse inmersivo,
cálido y propio de ellos (gatos, cosas suyas), no un listado. Después queda guardado en «Cápsula» para volver a verlo.

## Metas

- Desde la apertura, la tarjeta «Evento especial» del inicio se puede tocar y lleva a `#/evento`.
- Portada: un gatito y «Toca para empezar». Al tocar empieza la canción de fondo (en bucle) y aparece el recorrido.
- Recorrido **sinuoso, no una columna rígida**: los momentos son tarjetas tipo foto instantánea (polaroid) que alternan
  izquierda/derecha con una leve inclinación, unidas por un camino de huellitas de gato; fondo con corazones y huellitas
  que flotan despacio. Cada momento muestra fecha y un rótulo de recuento («Mes 1», «Mes 2»… contados desde el primer
  momento).
- Desbloqueo **en orden**: solo el siguiente momento se puede tocar (con un brillo/latido); los demás tienen candado.
  Al tocar se abre una **escena a pantalla completa**: fotos y videos del día (se pasa deslizando o con flechas), título
  y nota. Al cerrarla, ese momento queda abierto (se ve su foto en la tarjeta) y se desbloquea el siguiente; la vista se
  desplaza suave hasta él.
- Tras el último momento aparece un sobre. Al tocarlo se abre la **carta** (texto escrito por el autor), y debajo
  «Sí» y «No».
  - «No»: muestra el texto del no que escribió el autor y el botón «No» se encoge y se mueve; «Sí» se agranda.
  - «Sí»: celebración (lluvia de corazones y huellitas, gatitos), se guarda la respuesta con la hora del servidor.
- Si ya hay respuesta guardada, al volver a entrar todo está desbloqueado y bajo la carta dice que dijo que sí y cuándo.
- **Cápsula**: desde la apertura, la lista de Cápsula tiene arriba una fila «Nuestro evento especial» que lleva a
  `#/evento`. Desde el 9 de diciembre esa es la forma de entrar (la tarjeta del inicio ya se quita, parte 1).
- Botón pequeño para silenciar/activar la música. Al reproducir un video del momento, la música se pausa y vuelve
  después.
- Pantalla «Evento ›» (parte 1) gana dos campos guardados en la nube: **Carta final** (texto, ≤ 3000) y **Si dice que
  no** (texto, ≤ 300), y **Canción de fondo** (un audio, ≤ 20 MB).
- El autor puede abrir `#/evento` antes de la hora para ensayar (las reglas ya le dejan leer); en ensayo **no** se
  guarda respuesta.

## No metas

- Avisar al autor de la respuesta por notificación (están juntos).
- Editar la respuesta o borrarla desde la app.
- Mapa, juegos u otros extras dentro del recorrido.

## Anti-metas

- Que la carta, la frase del no, la canción o cualquier contenido del evento queden en el repositorio (es público) o en
  los mensajes de los cambios. En el código solo hay textos neutros («Toca para empezar», «Sí», «No»…).
- Que ella pueda leer algo antes de la hora (las reglas lo impiden; la pantalla dice «Disponible desde las 6:00 p. m.»).
- Que el recorrido se quede congelado esperando un video grande: cada momento carga sus archivos al abrirse (con un
  indicador) y el siguiente se precarga por detrás.
- Que se vea mal en un celular pequeño o que haya desplazamiento horizontal.

## Enfoques considerados

1. **Recorrido por la página con tarjetas** (elegido, pedido «menos vertical y rígido, más inmersivo»): camino
   sinuoso de huellitas, polaroids inclinadas que alternan lados, fondo vivo y escenas a pantalla completa.
2. Historias a pantalla completa, un día a la vez: muy inmersivo, pero se pierde la sensación de línea de tiempo.
3. Gatito que camina por un mapa: lo más bonito pero lo más arriesgado de terminar antes de las 6 p. m.

## Datos

- Momentos: los de la parte 1 (`evento_momentos`, partes en `evento_partes`).
- `parejas/{c}/evento_final/final`: `{ carta, textoNo, cancion: { id, tipo, mime, partes } | null }`. Lo escribe solo el
  autor; se lee con la misma regla que los momentos (autor siempre, la pareja desde la apertura). Las partes de la
  canción van en `evento_partes`.
- `parejas/{c}/evento_respuesta/respuesta`: `{ si: true, de: 'a'|'b', en: <hora del servidor> }`. Lo crea un miembro que
  **no** es el autor, solo desde la apertura, una sola vez (sin update ni delete). Se lee por cualquier miembro.
- Avance del desbloqueo durante el recorrido: solo en memoria de la pantalla (lo recorren juntos de una sentada); con
  respuesta guardada, todo abierto.

## Decidido por Carlos

- Recorrido (enfoque 1), más inmersivo y menos rígido; ambiente de gatos y cosas suyas, no velas.
- Lo abre estando con él. Final: carta con su texto; botones Sí / No; al No, su frase.
- Canción de fondo: un mp3 que él sube.

## Queda al constructor

- Dibujos de gatos y huellitas: SVG propio en línea (nada con derechos de terceros), colores cálidos del tema.
- Animaciones con CSS; respetar «reducir movimiento» (sin flotantes ni lluvia, solo aparecer).
- Fecha larga en es-CO; «Mes N» = meses completos desde el primer momento + 1.
- Textos neutros de la interfaz.

## Precisiones (decididas al revisar el diseño)

- **Reglas nuevas en alcance** (hay que pegarlas en la consola al publicar): `evento_final/{id}` igual que
  `evento_momentos`; `evento_respuesta/{id}`: `get` para miembros, `create` solo si es miembro, **no** es el autor,
  ya pasó la apertura, `id == 'respuesta'`, campos exactos `si == true`, `de == miLugar`, `en == request.time`; sin
  update ni delete. Así el ensayo del autor no puede guardar respuesta ni por error.
- **Canción**: mismo troceo que los medios (`evento_partes`, escribe solo el autor). Se empieza a descargar al abrir
  la portada; si ella toca «Empezar» antes de que termine, suena en cuanto esté lista.
- **«Mes N»**: se cuenta desde la `fecha` más temprana (la lista ya viene ordenada por fecha y luego por orden).
- **Al entrar** se leen en paralelo momentos, `evento_final` y `evento_respuesta`. Si hay respuesta, todo abierto
  (también para el autor en ensayo).
- **Antes de la hora**: si quien entra no es el autor (según `evento/meta`) o la lectura es denegada, se muestra
  «Disponible el 8 de diciembre desde las 6:00 p. m.» sin errores técnicos.
- **Música**: solo empieza con el toque de la portada; se pausa mientras suena un video o un audio del momento y
  vuelve al terminar o al cerrar la escena.
