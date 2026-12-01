// Única puerta a internet de Okupa (Firebase). Lo demás de la app no depende de ella:
// el SDK se descarga solo cuando una sección en línea lo pide.
import { CONFIG_FIREBASE, EMULADORES, CLAVE_RECAPTCHA } from './nube-config.js';

export const VERSION_FIREBASE = '13.1.0';
const ESPERA_MAXIMA_MS = 10000;

// codigo: 'sin-config' | 'sin-conexion' | 'permiso' | 'desconocido'
export class ErrorNube extends Error {
  constructor(codigo, mensaje = codigo) {
    super(mensaje);
    this.name = 'ErrorNube';
    this.codigo = codigo;
  }
}

const SIN_CONEXION = ['unavailable', 'deadline-exceeded', 'auth/network-request-failed', 'auth/timeout'];

// Traduce errores de Firebase; los demás (p. ej. ErrorPareja lanzado en una transacción) pasan tal cual.
function traducir(e) {
  if (e instanceof ErrorNube || typeof e?.code !== 'string') return e;
  if (e.code === 'permission-denied') return new ErrorNube('permiso', e.message);
  if (SIN_CONEXION.includes(e.code)) return new ErrorNube('sin-conexion', e.message);
  return new ErrorNube('desconocido', e.message);
}

// `importar` se puede cambiar en las pruebas; firebase-app-check.js solo se descarga si se va a usar.
export async function cargarSdkDefecto({ conAppCheck = false, importar = (url) => import(url) } = {}) {
  const base = `https://www.gstatic.com/firebasejs/${VERSION_FIREBASE}`;
  try {
    const [app, auth, fs, appCheck] = await Promise.all([
      importar(`${base}/firebase-app.js`), importar(`${base}/firebase-auth.js`), importar(`${base}/firebase-firestore.js`),
      conAppCheck ? importar(`${base}/firebase-app-check.js`) : null,
    ]);
    return appCheck ? { app, auth, fs, appCheck } : { app, auth, fs };
  } catch (e) {
    throw new ErrorNube('sin-conexion', `No se pudo descargar Firebase: ${e.message}`);
  }
}

const REINTENTO_MIN_MS = 2000;
const REINTENTO_MAX_MS = 60000;

function conTiempoLimite(promesa) {
  let reloj;
  const limite = new Promise((_, rechazar) => {
    reloj = setTimeout(() => rechazar(new ErrorNube('sin-conexion', 'Firebase no respondió a tiempo')), ESPERA_MAXIMA_MS);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(reloj));
}

const ANFITRIONES_LOCALES = ['localhost', '127.0.0.1'];

// `anfitrion` y `global` se pueden inyectar en las pruebas.
export function crearNube({
  config, emuladores = null, nombreApp = '[DEFAULT]', cargarSdk = cargarSdkDefecto, claveRecaptcha = null,
  anfitrion = globalThis.location?.hostname, global = globalThis,
  reloj = { poner: (fn, ms) => setTimeout(fn, ms), quitar: (id) => clearTimeout(id) },
} = {}) {
  let preparado = null;
  let sdk = null;
  // App Check solo con clave y sin emuladores (los emuladores no lo verifican).
  const conAppCheck = Boolean(claveRecaptcha) && !emuladores;

  const preparar = () => (preparado ??= (async () => {
    if (!config) throw new ErrorNube('sin-config');
    sdk = await cargarSdk({ conAppCheck });
    const app = sdk.app.getApps().find((a) => a.name === nombreApp) || sdk.app.initializeApp(config, nombreApp);
    if (conAppCheck) {
      if (ANFITRIONES_LOCALES.includes(anfitrion)) global.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      sdk.appCheck.initializeAppCheck(app, {
        provider: new sdk.appCheck.ReCaptchaEnterpriseProvider(claveRecaptcha), isTokenAutoRefreshEnabled: true,
      });
    }
    const auth = sdk.auth.getAuth(app);
    const db = sdk.fs.getFirestore(app);
    if (emuladores) {
      sdk.auth.connectAuthEmulator(auth, emuladores.auth, { disableWarnings: true });
      sdk.fs.connectFirestoreEmulator(db, emuladores.firestore.host, emuladores.firestore.puerto);
    }
    return { auth, db, app };
  })().catch((e) => { preparado = null; throw e; }));

  async function iniciar() {
    try {
      const { auth } = await preparar();
      await conTiempoLimite(auth.authStateReady());
      if (!auth.currentUser) await conTiempoLimite(sdk.auth.signInAnonymously(auth));
      return { uid: auth.currentUser.uid };
    } catch (e) { throw traducir(e); }
  }

  // Asegura sesión y ejecuta `fn(db)` traduciendo los errores.
  async function conDb(fn) {
    await iniciar();
    const { db } = await preparar();
    try { return await fn(db, sdk.fs); } catch (e) { throw traducir(e); }
  }
  const datosDe = (foto) => (foto.exists() ? foto.data() : null);

  return {
    iniciar,
    leer: (ruta) => conDb(async (db, fs) => datosDe(await fs.getDoc(fs.doc(db, ruta)))),
    escribir: (ruta, datos, { combinar = false } = {}) => conDb((db, fs) => fs.setDoc(fs.doc(db, ruta), datos, { merge: combinar })),
    borrar: (ruta) => conDb((db, fs) => fs.deleteDoc(fs.doc(db, ruta))),
    listar: (coleccion) => conDb(async (db, fs) =>
      (await fs.getDocs(fs.collection(db, coleccion))).docs.map((d) => ({ id: d.id, datos: d.data() }))),
    transaccion: (fn) => conDb((db, fs) => fs.runTransaction(db, (t) => fn({
      leer: async (ruta) => datosDe(await t.get(fs.doc(db, ruta))),
      escribir: (ruta, datos, { combinar = false } = {}) => { t.set(fs.doc(db, ruta), datos, { merge: combinar }); },
    }))),
    // Escucha un documento. Si la escucha se corta, se vuelve a abrir sola (con espera creciente). Con
    // `sondeoMs`, además se lee el documento cada tanto: en el celular la escucha a veces se queda callada
    // sin dar error, y en un juego eso hacía creer que el otro se había ido. Una lectura solo se usa si
    // no llegó ninguna foto de la escucha mientras se leía (así nunca pisa algo más nuevo) y si cambió algo.
    escuchar(ruta, fn, { sondeoMs = 0 } = {}) {
      let cancelar = null;
      let activo = true;
      let espera = REINTENTO_MIN_MS;
      let reintento = null;
      let sondeo = null;
      let fotos = 0;
      let ultima;
      const entregar = (datos) => { ultima = JSON.stringify(datos); fn(datos); };
      const reabrir = () => {
        if (!activo) return;
        reintento = reloj.poner(abrir, espera);
        espera = Math.min(espera * 2, REINTENTO_MAX_MS);
      };
      function abrir() {
        reintento = null;
        conDb((db, fs) => {
          if (!activo) return;
          cancelar = fs.onSnapshot(fs.doc(db, ruta), (foto) => {
            // Sin red, un documento que no está en la caché llega como "no existe": no es cierto, se ignora.
            if (!activo || (foto.metadata.fromCache && !foto.exists())) return;
            espera = REINTENTO_MIN_MS;
            fotos += 1;
            entregar(datosDe(foto));
          }, (e) => {
            console.warn('Okupa: escucha cortada', traducir(e));
            cancelar = null;
            reabrir();
          });
        }).catch((e) => { console.warn('Okupa: no se pudo escuchar', e); reabrir(); });
      }
      async function leerDeNuevo() {
        const antes = fotos;
        try {
          const foto = await conDb((db, fs) => fs.getDoc(fs.doc(db, ruta)));
          if (!activo || fotos !== antes || (foto.metadata?.fromCache && !foto.exists())) return;
          const datos = datosDe(foto);
          if (JSON.stringify(datos) !== ultima) entregar(datos);
        } catch { /* sin red: la próxima vuelta lo intenta otra vez */ }
        if (activo) sondeo = reloj.poner(leerDeNuevo, sondeoMs);
      }
      abrir();
      if (sondeoMs > 0) sondeo = reloj.poner(leerDeNuevo, sondeoMs);
      return () => {
        activo = false;
        cancelar?.();
        if (reintento !== null) reloj.quitar(reintento);
        if (sondeo !== null) reloj.quitar(sondeo);
      };
    },
    horaServidor: () => (sdk ? sdk.fs.serverTimestamp() : Date.now()),
    // La app de Firebase, para servicios que no pasan por aquí (las notificaciones).
    async appFirebase() {
      await iniciar();
      return (await preparar()).app;
    },
  };
}

let unica = null;

// La nube de la app, con la configuración de nube-config.js. Rechaza con ErrorNube si no se puede.
export async function obtenerNube() {
  if (!CONFIG_FIREBASE) throw new ErrorNube('sin-config');
  unica ??= crearNube({ config: CONFIG_FIREBASE, emuladores: EMULADORES, claveRecaptcha: CLAVE_RECAPTCHA });
  await unica.iniciar();
  return unica;
}
