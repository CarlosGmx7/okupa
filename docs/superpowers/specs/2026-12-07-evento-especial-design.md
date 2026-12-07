# Evento especial: cargar los momentos (parte 1 de 2)

Fecha: 2026-12-07. Se abre para la pareja el 2026-12-08 a las 6:00 p. m. de Colombia.

## Para qué

Carlos prepara una sorpresa: una línea del tiempo de la relación que la otra persona va desbloqueando. Esta parte 1
es solo **cómo carga Carlos el contenido** (fechas, fotos, videos, audios) desde su celular, de forma privada. La
parte 2 (lo que ella ve) se diseña aparte, mañana.

## Metas

- Flujo que pidió Carlos: poner una fecha, subir la multimedia de ese día, «Continuar» al siguiente momento y al final
  «Finalizar», que sube todo con su fecha y en el orden en que lo cargó.
- Poder volver después a agregar más momentos (va a seguir agregando).
- Nada del contenido en el repositorio (es público) ni en los mensajes de los cambios.
- La otra persona no puede leer nada antes de la hora de apertura, ni trasteando: lo impiden las reglas de Firestore.

## No metas

- La pantalla que ve ella (parte 2).
- Editar en detalle un momento ya subido: se puede borrar y volver a cargar.

## Anti-metas

- Que ella vea la pantalla de carga o un aviso que delate la sorpresa.
- Que un video grande deje la carga a medias sin decir nada.

## Enfoques considerados

1. **Pantalla oculta dentro de Okupa (elegido por Carlos).** Se entra por un enlace (`#/evento/preparar`), no aparece
   en ningún menú. Guarda en la nube de la pareja (Firestore) con reglas que solo dejan leer al autor antes de la hora.
2. Mandar todo por el chat a Claude: descartado, terminaría en el repositorio público.
3. Álbum de Google Fotos o Drive enlazado: descartado, el contenido queda fuera de la app y se pierde el desbloqueo.

## Cómo se guarda

No hay Firebase Storage en uso; todo va en Firestore, que admite documentos de hasta 1 MiB.

- `parejas/{codigo}/evento/meta`: `{ autor: 'a'|'b' }`. Lo crea el primero que carga (Carlos); solo el autor escribe.
- `parejas/{codigo}/evento_momentos/{id}`: `{ orden, fecha: 'AAAA-MM-DD', titulo, nota, medios: [{ id, tipo:
  'foto'|'video'|'audio', mime, partes }] }`. `orden` sigue el orden de carga.
- `parejas/{codigo}/evento_partes/{medioId}_{n}`: `{ datos }`, un trozo en base64 de hasta ~700.000 caracteres (~0,5 MB).
  Una foto suele ser una sola parte; un video de 7 MB son unas 14.
- Fotos: la app las achica antes de subir (lado mayor 1600 px, JPEG ~0,82). Videos y audios van tal cual, con un tope
  de 20 MB por archivo; si uno pesa más, la app lo dice y no lo sube. Claude achica el video que Carlos ya pasó (43 s,
  33 MB) y se lo devuelve.

## Reglas (hay que pegarlas en la consola de Firebase)

- Escribir en `evento`, `evento_momentos` y `evento_partes`: solo el miembro que es `autor` (o el primero, al crear `meta`).
- Leer: el autor siempre; el otro miembro solo si `request.time` ≥ 2026-12-08 23:00 UTC (6:00 p. m. de Colombia).

## La pantalla de carga

1. Fecha (calendario), título corto opcional, nota opcional, «Elegir fotos, videos o audios» (varios a la vez) con
   miniaturas. «Continuar» guarda ese momento en la lista de pendientes y limpia el formulario.
2. La lista de pendientes se ve abajo, en orden, y se puede quitar uno.
3. «Finalizar» sube todo con una barra de progreso por archivo; si algo falla, dice cuál y deja reintentar sin repetir lo
   ya subido.
4. Arriba, lo que ya está en la nube (fecha, título, cuántos archivos), con «Borrar».
5. Lo pendiente sin subir no se guarda si se cierra la app (se avisa antes de salir).

## Decisiones de Claude (Carlos puede cambiarlas)

- Tope de 20 MB por video o audio y fotos a 1600 px.
- Título y nota opcionales en cada momento, para el «recuento de meses» y la música.
- La pantalla de carga solo funciona con la pareja enlazada; cualquiera de los dos podría abrirla con el enlace, pero solo
  quien carga primero queda como autor.
