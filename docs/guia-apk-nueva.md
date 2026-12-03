# Cómo sacar una APK nueva de Okupa

La APK no se actualiza sola. Okupa avisa dentro de la app («Hay una versión nueva de la app») cuando `data/apk.json` trae un `versionCode` mayor que el de la APK instalada. Sigue los pasos en este orden.

**Antes de publicar nada:** si esta versión de la app trae reglas nuevas de Firestore (cambios en `firebase/firestore.rules`), pega primero las reglas en Firebase → Firestore Database → **Reglas** → **Publicar**, y solo después publica la app. Con la app nueva sobre reglas viejas, algunas funciones fallan.

1. En `okupa-apk/twa-manifest.json` sube `appVersionCode` (por ejemplo de 1 a 2) y `appVersionName` (por ejemplo de `1.0.0` a `1.0.1`). Sube también el campo antiguo `appVersion` al mismo valor que `appVersionName` (Bubblewrap todavía lo lee).
2. En el mismo archivo pon `startUrl` con el mismo número: `/okupa/?apk=<appVersionCode>` (por ejemplo `/okupa/?apk=2`). Así la app sabe qué versión es.
3. Abre PowerShell **normal** (no PowerShell ISE: ahí las preguntas de Bubblewrap se quedan colgadas) en la carpeta `okupa-apk` —en el Explorador, escribe `powershell` en la barra de dirección— y construye la APK con `.\construir.ps1`, usando la misma llave (`android.keystore`, alias `okupa`). Si cambias de llave, el celular no deja actualizar encima.
   Cuando termine, revisa que `okupa-apk/app/build.gradle` tenga el `versionCode` nuevo y el `launchUrl` con `?apk=<número>`. Si siguen con los valores viejos, Bubblewrap no regeneró el proyecto: corre `$env:JAVA_HOME = 'C:\bubblewrap\jdk'` y luego `& C:\bubblewrap\cli\node_modules\.bin\bubblewrap.cmd update --skipVersionUpgrade` en esa carpeta y vuelve a construir con `.\construir.ps1`.
4. Desde la 1.0.1 la APK se guarda en el repositorio, en `descargas/okupa-<version>.apk` (Claude no puede crear Releases desde su sesión; puede subirla si se la pasas). Si prefieres Releases: sube el `.apk` a GitHub Releases del repositorio `CarlosGmx7/okupa` y publica el release como el más reciente (la dirección `releases/latest` debe llevar a él).
5. Por último, en `data/apk.json` sube `versionCode` y `version` a los mismos valores del paso 1, pon en `url` la dirección de la descarga (`https://carlosgmx7.github.io/okupa/descargas/okupa-<version>.apk` o la de Releases) y publica la app. Hazlo al final: en cuanto este archivo se publica, los celulares con la APK vieja ven el aviso.

Los celulares que ya tienen la APK 1 no tienen `?apk` y se reconocen por venir de la app; no hay que tocarlos. Quien toca «Ahora no» no vuelve a ver el aviso de esa versión, pero sí el de una versión mayor.

## La ubicación dentro de la APK

La «delegación de ubicación» de Bubblewrap (`features.locationDelegation` en `twa-manifest.json`) tiene que estar **apagada**. Con ella prendida, el navegador le pide la ubicación a la APK en vez de leerla él mismo, y con Brave nunca llega: el mapa dice «El celular tardó demasiado… (código 3: Timeout expired)», aunque en Brave o Chrome normal sí funciona (comprobado el 2026-12-01). Apagada, la ubicación la da el navegador con el permiso del sitio, igual que en la web.

```json
"features": {
  "locationDelegation": { "enabled": false }
}
```

## Los avisos dejan de llegar a los 60 días

GitHub apaga solo los flujos programados (cron) de un repositorio sin actividad durante 60 días. Si las notificaciones dejan de llegar:

1. Entra al repositorio en GitHub y abre la pestaña **Actions**.
2. Elige el flujo **Notificaciones** en la lista de la izquierda.
3. Si aparece el aviso de que está desactivado, toca **Enable workflow**.

Cualquier publicación en el repositorio también reinicia esos 60 días.
