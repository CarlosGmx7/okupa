// Pasada completa contra el emulador de Firestore. Correr con `npm run test:pasada`.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

const PROYECTO = 'demo-okupa-pasada';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8085';

const { initializeApp, deleteApp } = await import('firebase-admin/app');
const { getFirestore, Timestamp } = await import('firebase-admin/firestore');
const { pasada } = await import('./pasada.mjs');

let app;
let db;
const avisosOn = { diario: true, trivia: true, mapa: true, recordatorio: true };
const AHORA = new Date('2026-11-14T01:05:00Z'); // 20:05 en Bogotá del 13; franja 01:00

function mandador({ fallar = {} } = {}) {
  const enviados = [];
  const mandar = async (mensajes) => mensajes.map((m) => {
    enviados.push(m);
    return fallar[m.token] ? { ok: false, codigo: fallar[m.token] } : { ok: true };
  });
  return { enviados, mandar };
}
const sembrar = (datos) => Promise.all(Object.entries(datos).map(([ruta, v]) => db.doc(ruta).set(v)));
const existe = async (ruta) => (await db.doc(ruta).get()).exists;
const pareja = { lugares: { a: 'u1', b: 'u2' }, nombres: { a: 'Carlos', b: 'Yuli' } };
const disp = (uid, lugar, extra = {}) => ({ uid, pareja: 'K7PQ2M', lugar, token: `t-${lugar}`, avisos: avisosOn, hora: '20:00', zona: 'America/Bogota', franja: '01:00', ...extra });
const nota = (tipo, de, minutosAtras = 1) => ({ tipo, de, creado: Timestamp.fromMillis(AHORA.getTime() - minutosAtras * 60e3) });

before(() => { app = initializeApp({ projectId: PROYECTO }, 'pruebas-pasada'); db = getFirestore(app); });
after(async () => { await deleteApp(app); });
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`, { method: 'DELETE' });
  // Sin recordatorios pendientes salvo que la prueba lo pida.
  await sembrar({ 'sistema/notificaciones': { ultimaFranja: '2026-11-14T01:00:00.000Z' } });
});

test('manda la nota de diario a b y la borra', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a'), 'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/avisos/diario_2026-11-13_a': nota('diario', 'a') });
  const m = mandador();
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.deepEqual(m.enviados, [{ token: 't-b', data: { titulo: 'Carlos respondió el Diario', texto: 'Entra a ver qué respondieron.', ruta: '#/diario', tipo: 'diario' } }]);
  assert.equal(r.enviados, 1);
  assert.equal(await existe('parejas/K7PQ2M/avisos/diario_2026-11-13_a'), false);
});

test('manda la invitación de probable solo a b y la borra', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a'), 'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/avisos/probable_q-abcd': nota('probable', 'a') });
  const m = mandador();
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.deepEqual(m.enviados, [{ token: 't-b', data: { titulo: 'Carlos te invita a jugar ¿Quién es más probable? 🤔', texto: 'Te está esperando para jugar.', ruta: '#/probable/unirme/q-abcd', tipo: 'probable' } }]);
  assert.equal(r.enviados, 1);
  assert.equal(await existe('parejas/K7PQ2M/avisos/probable_q-abcd'), false);
});

test('nota vencida o de pareja borrada se borra sin mandar', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/avisos/trivia_p-1': nota('trivia', 'a', 45),
    'parejas/ZZZZZZ/avisos/diario_2026-11-13_a': nota('diario', 'a') });
  const m = mandador();
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.deepEqual(m.enviados, []);
  assert.equal(r.descartados, 2);
  assert.equal(await existe('parejas/K7PQ2M/avisos/trivia_p-1'), false);
  assert.equal(await existe('parejas/ZZZZZZ/avisos/diario_2026-11-13_a'), false);
});

test('token inválido borra el dispositivo y sigue con los demás', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/db': disp('u2', 'b'), 'dispositivos/db2': disp('u2', 'b', { token: 't-b2' }),
    'parejas/K7PQ2M/avisos/mapa_l-1_a_nuevo': nota('mapa', 'a') });
  const m = mandador({ fallar: { 't-b': 'messaging/registration-token-not-registered' } });
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.equal(m.enviados.length, 2);
  assert.deepEqual([r.enviados, r.invalidos], [1, 1]);
  assert.equal(await existe('dispositivos/db'), false);
  assert.equal(await existe('dispositivos/db2'), true);
});

test('un error de formato (invalid-argument) no borra el registro', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/avisos/diario_2026-11-13_a': nota('diario', 'a') });
  const m = mandador({ fallar: { 't-b': 'messaging/invalid-argument' } });
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.equal(r.invalidos, 0);
  assert.equal(await existe('dispositivos/db'), true);
});

test('no manda a un registro cuyo uid ya no es el del lugar', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/viejo': disp('u9', 'b'),
    'parejas/K7PQ2M/avisos/diario_2026-11-13_a': nota('diario', 'a') });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.deepEqual(m.enviados, []);
  assert.equal(await existe('dispositivos/viejo'), false);
});

test('recordatorio: a la franja, solo si no respondió hoy, y no repite', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a'), 'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/dias/2026-11-13/respuestas/gustos_b': { items: [] },
    'sistema/notificaciones': { ultimaFranja: '2026-11-14T00:45:00.000Z' } });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.deepEqual(m.enviados, [{ token: 't-a', data: { titulo: '¿Ya respondiste el Diario?', texto: 'Te falta tu parte de hoy.', ruta: '#/diario', tipo: 'recordatorio' } }]);
  assert.equal((await db.doc('dispositivos/da').get()).data().ultimoRecordatorio, '2026-11-13');
  await sembrar({ 'sistema/notificaciones': { ultimaFranja: '2026-11-14T00:45:00.000Z' } });
  const m2 = mandador();
  await pasada({ db, mandar: m2.mandar, ahora: AHORA });
  assert.deepEqual(m2.enviados, []);
});

test('recordatorio de una franja saltada sale en la pasada siguiente', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a', { franja: '00:30' }),
    'sistema/notificaciones': { ultimaFranja: '2026-11-14T00:15:00.000Z' } });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.equal(m.enviados.length, 1);
  assert.equal((await db.doc('sistema/notificaciones').get()).data().ultimaFranja, '2026-11-14T01:00:00.000Z');
});

// --- Avisos de fechas ---
const AHORA_F = new Date('2026-03-10T13:05:00Z'); // 8:05 en Bogotá; franja 13:00
const dispF = (uid, lugar, extra = {}) => disp(uid, lugar, { franjaFechas: '13:00', franja: '09:00', ...extra });
const otra = { tipo: 'otra', fecha: '2020-03-10', nombre: 'Mudanza' };
const base = { 'sistema/notificaciones': { ultimaFranja: '2026-03-10T12:45:00.000Z' } };

test('fechas: manda las fechas del día a los dos y marca ultimoFechas', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/da': dispF('u1', 'a'), 'dispositivos/db': dispF('u2', 'b'),
    'parejas/K7PQ2M/fechas/otra_1': otra });
  const m = mandador();
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.equal(m.enviados.length, 2);
  for (const e of m.enviados) {
    assert.equal(e.data.tipo, 'fechas');
    assert.equal(e.data.ruta, '#/fechas');
    assert.equal(e.data.titulo, 'Hoy: Mudanza');
  }
  assert.equal(r.fechas, 2);
  for (const id of ['da', 'db']) assert.equal((await db.doc(`dispositivos/${id}`).get()).data().ultimoFechas, '2026-03-10');
});

test('fechas: no repite si ultimoFechas ya es hoy', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/da': dispF('u1', 'a', { ultimoFechas: '2026-03-10' }),
    'parejas/K7PQ2M/fechas/otra_1': otra });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.deepEqual(m.enviados, []);
});

test('fechas: respeta avisos.fechas false y registros sin franjaFechas', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja,
    'dispositivos/da': dispF('u1', 'a', { avisos: { ...avisosOn, fechas: false } }),
    'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/fechas/otra_1': otra });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.deepEqual(m.enviados, []);
});

test('fechas: sin nada que avisar no escribe ultimoFechas', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/da': dispF('u1', 'a') });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.deepEqual(m.enviados, []);
  assert.equal((await db.doc('dispositivos/da').get()).data().ultimoFechas, undefined);
});

test('fechas: semana antes del cumple solo al otro', async () => {
  await sembrar({ 'sistema/notificaciones': { ultimaFranja: '2026-03-03T12:45:00.000Z' }, 'parejas/K7PQ2M': pareja,
    'dispositivos/da': dispF('u1', 'a'), 'dispositivos/db': dispF('u2', 'b'),
    'parejas/K7PQ2M/fechas/cumple_a': { tipo: 'cumple', de: 'a', fecha: '1995-03-10' } });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: new Date('2026-03-03T13:05:00Z') });
  assert.equal(m.enviados.length, 1);
  assert.equal(m.enviados[0].token, 't-b');
  assert.equal(m.enviados[0].data.titulo, 'En una semana: cumpleaños de Carlos');
});

test('fechas: una zona inválida no detiene la pasada', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/da': dispF('u1', 'a', { zona: 'No/Existe' }), 'dispositivos/db': dispF('u2', 'b'),
    'parejas/K7PQ2M/fechas/otra_1': otra });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.equal(m.enviados.length, 2);
  assert.equal((await db.doc('sistema/notificaciones').get()).data().ultimaFranja, '2026-03-10T13:00:00.000Z');
});

test('fechas: un registro cuyo uid ya no es del lugar se borra y no recibe nada', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/viejo': dispF('u9', 'b'), 'dispositivos/da': dispF('u1', 'a'),
    'parejas/K7PQ2M/fechas/otra_1': otra });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.deepEqual(m.enviados.map((e) => e.token), ['t-a']);
  assert.equal(await existe('dispositivos/viejo'), false);
});

// --- Cápsula del tiempo: aviso el día de abrir la carta ---
const cartaDeA = { de: 'a', abreEl: '2026-03-10', abreMs: 0, creadaMs: 0 };

test('capsula: la carta de a abre hoy y solo el celular de b recibe el aviso', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/da': dispF('u1', 'a'), 'dispositivos/db': dispF('u2', 'b'),
    'parejas/K7PQ2M/capsulas/c-abcd1': cartaDeA });
  const m = mandador();
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.deepEqual(m.enviados, [{ token: 't-b', data: { titulo: 'Hoy puedes abrir la carta de Carlos 💌', texto: 'Entra a leerla.', ruta: '#/capsula', tipo: 'fechas' } }]);
  assert.equal(r.fechas, 1);
  assert.equal((await db.doc('dispositivos/db').get()).data().ultimoFechas, '2026-03-10');
  assert.equal((await db.doc('dispositivos/da').get()).data().ultimoFechas, undefined);
});

test('capsula: con una fecha el mismo día llega una sola notificación unida', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/db': dispF('u2', 'b'),
    'parejas/K7PQ2M/capsulas/c-abcd1': cartaDeA, 'parejas/K7PQ2M/fechas/otra_1': otra });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.deepEqual(m.enviados, [{ token: 't-b', data: { titulo: 'Hoy puedes abrir la carta de Carlos 💌', texto: 'Hoy: Mudanza', ruta: '#/capsula', tipo: 'fechas' } }]);
});

test('capsula: avisos.fechas false no recibe nada', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/db': dispF('u2', 'b', { avisos: { ...avisosOn, fechas: false } }),
    'parejas/K7PQ2M/capsulas/c-abcd1': cartaDeA });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.deepEqual(m.enviados, []);
});

test('capsula: sin cartas ni fechas no manda ni escribe ultimoFechas', async () => {
  await sembrar({ ...base, 'parejas/K7PQ2M': pareja, 'dispositivos/db': dispF('u2', 'b'),
    'parejas/K7PQ2M/capsulas/c-abcd2': { ...cartaDeA, abreEl: '2026-03-11' } });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA_F });
  assert.deepEqual(m.enviados, []);
  assert.equal((await db.doc('dispositivos/db').get()).data().ultimoFechas, undefined);
});

// --- Solicitudes de celular nuevo ---
const DIA = 24 * 3600e3;
const solicitud = (diasAtras, extra = {}) => ({ uid: 'u3', creada: Timestamp.fromMillis(AHORA.getTime() - diasAtras * DIA), ...extra });
const sinAvisos = { diario: false, trivia: false, mapa: false, recordatorio: false, fechas: false };
const RUTA_S = 'parejas/K7PQ2M/solicitudes/a';

test('solicitud: avisa a los dos celulares aunque tengan los avisos apagados y marca avisada', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a', { avisos: sinAvisos }), 'dispositivos/db': disp('u2', 'b', { avisos: sinAvisos }),
    [RUTA_S]: solicitud(0) });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.deepEqual(m.enviados.map((e) => e.token).sort(), ['t-a', 't-b']);
  const textoDe = (t) => m.enviados.find((e) => e.token === t).data;
  assert.deepEqual(textoDe('t-a'), { titulo: 'Okupa', texto: 'Alguien pide entrar como Carlos desde otro celular. Si no eres tú, recházalo.', ruta: '#/', tipo: 'solicitud' }, 'quien tiene ese lugar');
  assert.deepEqual(textoDe('t-b'), { titulo: 'Okupa', texto: 'Carlos pidió entrar desde otro celular. Si fue Carlos, apruébalo; si no, recházalo.', ruta: '#/', tipo: 'solicitud' }, 'la pareja');
  assert.equal((await db.doc(RUTA_S).get()).data().avisada, true);
  const m2 = mandador();
  await pasada({ db, mandar: m2.mandar, ahora: AHORA });
  assert.deepEqual(m2.enviados, []);
});

test('solicitud: al día 6 manda el recordatorio y marca recordada; no repite', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a', { avisos: sinAvisos }), 'dispositivos/db': disp('u2', 'b'),
    [RUTA_S]: solicitud(6, { avisada: true }) });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.equal(m.enviados.length, 2);
  assert.equal(m.enviados[0].data.texto, 'Mañana un celular nuevo entra como Carlos si nadie lo rechaza.');
  assert.equal(m.enviados[0].data.tipo, 'solicitud-recordatorio');
  assert.equal((await db.doc(RUTA_S).get()).data().recordada, true);
  const m2 = mandador();
  await pasada({ db, mandar: m2.mandar, ahora: AHORA });
  assert.deepEqual(m2.enviados, []);
});

test('solicitud: si no llegó a nadie no se marca avisada (se reintenta)', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, [RUTA_S]: solicitud(0) });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.equal((await db.doc(RUTA_S).get()).data().avisada, undefined);
});

test('solicitud: aprobada, rechazada hace más de 25 h o de pareja inexistente se borran sin mandar', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a'),
    [RUTA_S]: solicitud(1, { uid: 'u1' }),
    'parejas/K7PQ2M/solicitudes/b': solicitud(2, { rechazada: Timestamp.fromMillis(AHORA.getTime() - 26 * 3600e3) }),
    'parejas/ZZZZZZ/solicitudes/a': solicitud(0) });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.deepEqual(m.enviados, []);
  for (const r of [RUTA_S, 'parejas/K7PQ2M/solicitudes/b', 'parejas/ZZZZZZ/solicitudes/a']) assert.equal(await existe(r), false);
});

test('solicitud: una que falla no corta la pasada (la otra pareja se avisa y el resto sigue)', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a', { token: 't-malo', franja: '05:00' }), [RUTA_S]: solicitud(0),
    'parejas/K8AAAA': pareja, 'dispositivos/ea': disp('u1', 'a', { pareja: 'K8AAAA', token: 't-bueno', franja: '05:00' }), 'parejas/K8AAAA/solicitudes/a': solicitud(0),
    'sistema/notificaciones': { ultimaFranja: '2026-11-14T00:45:00.000Z' } });
  const enviados = [];
  const mandar = async (mensajes) => mensajes.map((m) => {
    if (m.token === 't-malo') throw new Error('falla de red');
    enviados.push(m.token);
    return { ok: true };
  });
  await pasada({ db, mandar, ahora: AHORA });
  assert.deepEqual(enviados.filter((t) => t === 't-bueno'), ['t-bueno']);
  assert.equal((await db.doc('parejas/K8AAAA/solicitudes/a').get()).data().avisada, true);
  assert.equal((await db.doc('sistema/notificaciones').get()).data().ultimaFranja, '2026-11-14T01:00:00.000Z');
});

test('solicitud: rechazada hace menos de 25 h se conserva sin avisar; token inválido y registro viejo se olvidan', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/db': disp('u2', 'b'), 'dispositivos/viejo': disp('u9', 'b'),
    [RUTA_S]: solicitud(3, { rechazada: Timestamp.fromMillis(AHORA.getTime() - 20 * 3600e3) }),
    'parejas/K7PQ2M/solicitudes/b': solicitud(0) });
  const m = mandador({ fallar: { 't-b': 'messaging/registration-token-not-registered' } });
  await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.equal(await existe(RUTA_S), true);
  assert.equal(m.enviados.length, 1);
  assert.equal(await existe('dispositivos/viejo'), false);
  assert.equal(await existe('dispositivos/db'), false);
});

// Salas en juego, sin latido reciente del anfitrión: el «aceptó» sí tiene sentido.
const SALAS_JUGANDO = {
  'parejas/K7PQ2M/probable/q-abcd': { estado: 'jugando', anfitrion: 'a' },
  'parejas/K7PQ2M/partidas/p-abc1': { estado: 'jugando', anfitrion: 'a' },
};

test('«aceptó»: llega solo al anfitrión (no a quien entró), con el nombre de quien entró, y se borra', async () => {
  await sembrar({ ...SALAS_JUGANDO, 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a'), 'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/avisos/acepto_q-abcd': nota('probable-acepto', 'b'),
    'parejas/K7PQ2M/avisos/acepto_p-abc1': nota('trivia-acepto', 'b') });
  const m = mandador();
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA });
  const datos = (ruta, tipo) => ({ token: 't-a', data: { titulo: 'Okupa', texto: 'Yuli aceptó tu juego. ¡Entra ya!', ruta, tipo } });
  assert.equal(m.enviados.length, 2);
  assert.deepEqual(m.enviados.find((e) => e.data.tipo === 'probable-acepto'), datos('#/probable/jugar/q-abcd', 'probable-acepto'));
  assert.deepEqual(m.enviados.find((e) => e.data.tipo === 'trivia-acepto'), datos('#/trivia/jugar/p-abc1', 'trivia-acepto'));
  assert.equal(r.enviados, 2);
  assert.equal(await existe('parejas/K7PQ2M/avisos/acepto_q-abcd'), false);
  assert.equal(await existe('parejas/K7PQ2M/avisos/acepto_p-abc1'), false);
});

test('«aceptó»: si el anfitrión ya está jugando (latido de hace menos de 60 s), la sala no existe o no está jugando, se descarta sin mandar', async () => {
  const latido = (seg) => ({ a: Timestamp.fromMillis(AHORA.getTime() - seg * 1000) });
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a'), 'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/probable/q-vivo': { estado: 'jugando', anfitrion: 'a', senal: latido(20) },
    'parejas/K7PQ2M/avisos/acepto_q-vivo': nota('probable-acepto', 'b'),
    'parejas/K7PQ2M/partidas/p-fin': { estado: 'terminada', anfitrion: 'a' },
    'parejas/K7PQ2M/avisos/acepto_p-fin': nota('trivia-acepto', 'b'),
    'parejas/K7PQ2M/avisos/acepto_p-nada': nota('trivia-acepto', 'b'),
    'parejas/K7PQ2M/partidas/p-viejo': { estado: 'jugando', anfitrion: 'a', senal: latido(120) },
    'parejas/K7PQ2M/avisos/acepto_p-viejo': nota('trivia-acepto', 'b') });
  const m = mandador();
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.equal(m.enviados.length, 1);
  assert.equal(m.enviados[0].data.tipo, 'trivia-acepto');
  assert.equal(r.descartados, 3);
  for (const id of ['q-vivo', 'p-fin', 'p-nada', 'p-viejo']) assert.equal(await existe(`parejas/K7PQ2M/avisos/acepto_${id}`), false, id);
});

test('un aviso cuya sala no se puede leer no corta la pasada: se queda para la próxima y lo demás sigue', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a'), 'dispositivos/db': disp('u2', 'b'),
    'sistema/notificaciones': { ultimaFranja: '2026-11-14T00:45:00.000Z' },
    'parejas/K7PQ2M/probable/q-malo': { estado: 'jugando', anfitrion: 'a' },
    'parejas/K7PQ2M/avisos/acepto_q-malo': nota('probable-acepto', 'b'),
    'parejas/K7PQ2M/avisos/diario_2026-11-13_a': nota('diario', 'a') });
  const dbRoto = new Proxy(db, { get: (o, k) => (k === 'doc'
    ? (ruta) => (ruta.endsWith('/probable/q-malo') ? { get: async () => { throw new Error('unavailable'); } } : o.doc(ruta))
    : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
  const m = mandador();
  await pasada({ db: dbRoto, mandar: m.mandar, ahora: AHORA });
  assert.equal(m.enviados.some((e) => e.data.tipo === 'diario'), true);
  assert.equal(await existe('parejas/K7PQ2M/avisos/acepto_q-malo'), true);
  assert.equal(await existe('parejas/K7PQ2M/avisos/diario_2026-11-13_a'), false);
  assert.equal((await db.doc('sistema/notificaciones').get()).data().ultimaFranja, '2026-11-14T01:00:00.000Z');
});

test('«aceptó»: con el interruptor de Trivia apagado no se manda; vencido a los 30 min se descarta', async () => {
  await sembrar({ ...SALAS_JUGANDO, 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a', { avisos: { ...avisosOn, trivia: false } }), 'dispositivos/db': disp('u2', 'b'),
    'parejas/K7PQ2M/avisos/acepto_q-abcd': nota('probable-acepto', 'b'),
    'parejas/K7PQ2M/avisos/acepto_p-abc1': nota('trivia-acepto', 'b', 45) });
  const m = mandador();
  const r = await pasada({ db, mandar: m.mandar, ahora: AHORA });
  assert.deepEqual(m.enviados, []);
  assert.equal(r.descartados, 1);
});

test('pasadas cada 5 min en la misma franja: el recordatorio del Diario sale una sola vez', async () => {
  await sembrar({ 'parejas/K7PQ2M': pareja, 'dispositivos/da': disp('u1', 'a'),
    'sistema/notificaciones': { ultimaFranja: '2026-11-14T00:45:00.000Z' } });
  const m = mandador();
  await pasada({ db, mandar: m.mandar, ahora: new Date('2026-11-14T01:01:00Z') });
  await pasada({ db, mandar: m.mandar, ahora: new Date('2026-11-14T01:06:00Z') });
  await pasada({ db, mandar: m.mandar, ahora: new Date('2026-11-14T01:11:00Z') });
  assert.equal(m.enviados.length, 1);
  assert.equal((await db.doc('sistema/notificaciones').get()).data().ultimaFranja, '2026-11-14T01:00:00.000Z');
});