import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fechaBogota, franjaDe, franjasPendientes, textoDe, vencido, destinatarios, quiereRecordatorio, fechaEnZona, momentoDeFranja, accionSolicitud, miembrosDe, avisoAceptoSobra, rutaDe } from './logica.mjs';

test('rutaDe: la invitación lleva a unirse a esa sala y el «aceptó» a la partida', () => {
  assert.equal(rutaDe('trivia', 'trivia_p-abc1'), '#/trivia/unirme/p-abc1');
  assert.equal(rutaDe('probable', 'probable_q-abcd'), '#/probable/unirme/q-abcd');
  assert.equal(rutaDe('trivia-acepto', 'acepto_p-abc1'), '#/trivia/jugar/p-abc1');
  assert.equal(rutaDe('probable-acepto', 'acepto_q-abcd'), '#/probable/jugar/q-abcd');
  assert.equal(rutaDe('trivia', 'trivia_a b/c'), '#/trivia/unirme/a%20b%2Fc');
  assert.equal(rutaDe('diario', 'diario_2026-11-13_a'), null);
  assert.equal(rutaDe('trivia', 'raro'), null);
  assert.equal(rutaDe('trivia', 'trivia_'), null);
  assert.equal(rutaDe('trivia-acepto', 'trivia_p-1'), null);
});

test('franjaDe redondea hacia abajo a 15 min en UTC', () => {
  assert.equal(franjaDe(new Date('2026-11-13T01:07:00Z')), '01:00');
  assert.equal(franjaDe(new Date('2026-11-13T23:59:59Z')), '23:45');
  assert.equal(franjaDe(new Date('2026-11-13T00:15:00Z')), '00:15');
});

test('franjasPendientes: las saltadas desde la última, máximo 8', () => {
  const r = franjasPendientes('2026-11-13T00:30:00.000Z', new Date('2026-11-13T01:20:00Z'));
  assert.deepEqual(r.franjas, ['00:45', '01:00', '01:15']);
  assert.equal(r.nuevaUltima, '2026-11-13T01:15:00.000Z');
  assert.equal(franjasPendientes('2026-11-12T20:00:00.000Z', new Date('2026-11-13T01:20:00Z')).franjas.length, 8);
  assert.deepEqual(franjasPendientes(null, new Date('2026-11-13T01:20:00Z')).franjas, ['01:15']);
  assert.deepEqual(franjasPendientes('2026-11-13T01:15:00.000Z', new Date('2026-11-13T01:20:00Z')).franjas, []);
});

test('fechaBogota usa la fecha de Colombia', () => {
  assert.equal(fechaBogota(new Date('2026-11-14T03:00:00Z')), '2026-11-13');
  assert.equal(fechaBogota(new Date('2026-11-14T06:00:00Z')), '2026-11-14');
});

test('textoDe arma los textos sin detalles', () => {
  assert.deepEqual(textoDe('trivia', 'Yuli'), { titulo: 'Yuli te invitó a la Trivia', texto: 'Te está esperando para jugar.', ruta: '#/trivia' });
  assert.deepEqual(textoDe('diario', null), { titulo: 'Tu pareja respondió el Diario', texto: 'Entra a ver qué respondieron.', ruta: '#/diario' });
  assert.deepEqual(textoDe('mapa', 'Carlos'), { titulo: 'Carlos agregó algo al mapa', texto: 'Entra a verlo.', ruta: '#/mapa' });
  assert.deepEqual(textoDe('recordatorio'), { titulo: '¿Ya respondiste el Diario?', texto: 'Te falta tu parte de hoy.', ruta: '#/diario' });
  assert.deepEqual(textoDe('probable', 'Yuli'), { titulo: 'Yuli te invita a jugar ¿Quién es más probable? 🤔', texto: 'Te está esperando para jugar.', ruta: '#/probable' });
  assert.equal(textoDe('otro', 'X'), null);
});

test('vencido: 30 min el aviso de probable', () => {
  const t = Date.parse('2026-11-13T00:00:00Z');
  assert.equal(vencido('probable', t, t + 31 * 60e3), true);
  assert.equal(vencido('probable', t, t + 29 * 60e3), false);
});

test('destinatarios: probable usa el mismo interruptor que trivia', () => {
  const pareja = { lugares: { a: 'u1', b: 'u2' } };
  const con = (avisos) => [{ id: 'db', datos: { uid: 'u2', lugar: 'b', token: 'tb', avisos } }];
  assert.deepEqual(destinatarios(con({ trivia: false }), pareja, { tipo: 'probable', de: 'a' }).enviar, []);
  assert.deepEqual(destinatarios(con({ trivia: true }), pareja, { tipo: 'probable', de: 'a' }).enviar, [{ id: 'db', token: 'tb' }]);
  assert.deepEqual(destinatarios(con({ trivia: false, probable: true }), pareja, { tipo: 'probable', de: 'a' }).enviar, []);
});

test('vencido: 24 h en general, 30 min la trivia', () => {
  const t = Date.parse('2026-11-13T00:00:00Z');
  assert.equal(vencido('trivia', t, t + 31 * 60e3), true);
  assert.equal(vencido('trivia', t, t + 29 * 60e3), false);
  assert.equal(vencido('diario', t, t + 23 * 3600e3), false);
  assert.equal(vencido('mapa', t, t + 25 * 3600e3), true);
});

test('destinatarios: los demás del grupo con ese aviso encendido; registros viejos son inválidos', () => {
  const avisos = { diario: true, trivia: true, mapa: true, recordatorio: true };
  const dispositivos = [
    { id: 'da', datos: { uid: 'u1', lugar: 'a', token: 'ta', avisos } },
    { id: 'db', datos: { uid: 'u2', lugar: 'b', token: 'tb', avisos: { ...avisos, mapa: false } } },
    { id: 'viejo', datos: { uid: 'u9', lugar: 'b', token: 'tv', avisos } },
  ];
  const pareja = { lugares: { a: 'u1', b: 'u2' } };
  assert.deepEqual(destinatarios(dispositivos, pareja, { tipo: 'mapa', de: 'a' }), { enviar: [], invalidos: ['viejo'] });
  assert.deepEqual(destinatarios(dispositivos, pareja, { tipo: 'diario', de: 'a' }), { enviar: [{ id: 'db', token: 'tb' }], invalidos: ['viejo'] });
  assert.deepEqual(destinatarios(dispositivos, pareja, { tipo: 'diario', de: 'b' }).enviar, [{ id: 'da', token: 'ta' }]);
});

test('quiereRecordatorio: solo si está encendido, no se mandó hoy y no ha respondido', () => {
  const d = { avisos: { recordatorio: true }, ultimoRecordatorio: '2026-11-12' };
  assert.equal(quiereRecordatorio(d, '2026-11-13', false), true);
  assert.equal(quiereRecordatorio({ ...d, ultimoRecordatorio: '2026-11-13' }, '2026-11-13', false), false);
  assert.equal(quiereRecordatorio(d, '2026-11-13', true), false);
  assert.equal(quiereRecordatorio({ ...d, avisos: { recordatorio: false } }, '2026-11-13', false), false);
});

test('fechaEnZona da la fecha local de la zona', () => {
  assert.equal(fechaEnZona(new Date('2026-03-10T03:00:00Z'), 'America/Bogota'), '2026-03-09');
  assert.equal(fechaEnZona(new Date('2026-03-10T13:00:00Z'), 'America/Bogota'), '2026-03-10');
});

test('momentoDeFranja: la franja más reciente con esa hora UTC', () => {
  assert.equal(momentoDeFranja('13:00', new Date('2026-03-10T13:05:00Z')).toISOString(), '2026-03-10T13:00:00.000Z');
  assert.equal(momentoDeFranja('23:45', new Date('2026-03-11T00:10:00Z')).toISOString(), '2026-03-10T23:45:00.000Z');
});

test('fechaEnZona con zona inválida usa Bogotá y no lanza', () => {
  const t = new Date('2026-03-10T03:00:00Z');
  assert.equal(fechaEnZona(t, 'No/Existe'), '2026-03-09');
  assert.equal(fechaEnZona(t, undefined), '2026-03-09');
  assert.equal(fechaEnZona(t, ''), '2026-03-09');
});

// --- Solicitudes de celular nuevo ---
const DIA = 24 * 3600e3;
const HORA = 3600e3;
const AHORA_S = Date.parse('2026-11-20T12:00:00Z');
const parejaS = { lugares: { a: 'u1', b: 'u2' }, nombres: { a: 'Carlos', b: 'Yuli' } };
const sol = (extra = {}, diasAtras = 0) => ({ uid: 'u3', creada: AHORA_S - diasAtras * DIA, ...extra });

test('accionSolicitud: pendiente sin avisada se avisa', () => {
  assert.equal(accionSolicitud(sol(), parejaS, 'a', AHORA_S), 'avisar');
});
test('accionSolicitud: avisada hace 5 días no hace nada; hace 6 recuerda; ya recordada no', () => {
  assert.equal(accionSolicitud(sol({ avisada: true }, 5), parejaS, 'a', AHORA_S), null);
  assert.equal(accionSolicitud(sol({ avisada: true }, 6), parejaS, 'a', AHORA_S), 'recordar');
  assert.equal(accionSolicitud(sol({ avisada: true, recordada: true }, 6), parejaS, 'a', AHORA_S), null);
});
test('accionSolicitud: aprobada, rechazada vieja o pareja inexistente se borran', () => {
  assert.equal(accionSolicitud(sol({ uid: 'u1', avisada: true }), parejaS, 'a', AHORA_S), 'borrar');
  assert.equal(accionSolicitud(sol({ avisada: true, rechazada: AHORA_S - 9 * DIA }, 10), parejaS, 'a', AHORA_S), 'borrar');
  assert.equal(accionSolicitud(sol({ avisada: true, rechazada: AHORA_S - 2 * DIA }, 3), parejaS, 'a', AHORA_S), 'borrar');
  assert.equal(accionSolicitud(sol({ avisada: true, rechazada: AHORA_S - 26 * HORA }, 3), parejaS, 'a', AHORA_S), 'borrar');
  assert.equal(accionSolicitud(sol({ avisada: true, rechazada: AHORA_S - 20 * HORA }, 3), parejaS, 'a', AHORA_S), null);
  assert.equal(accionSolicitud(sol(), null, 'a', AHORA_S), 'borrar');
});
test('accionSolicitud: una rechazada nunca se avisa ni se recuerda; lee Timestamps', () => {
  assert.equal(accionSolicitud(sol({ rechazada: AHORA_S - DIA }, 6), parejaS, 'a', AHORA_S), null);
  const ts = (ms) => ({ toMillis: () => ms });
  assert.equal(accionSolicitud({ uid: 'u3', creada: ts(AHORA_S - 6 * DIA), avisada: true }, parejaS, 'a', AHORA_S), 'recordar');
});

test('textoDe solicitud y recordatorio', () => {
  assert.deepEqual(textoDe('solicitud', 'Carlos'), { titulo: 'Okupa', texto: 'Alguien pide entrar como Carlos desde otro celular. Si no eres tú, recházalo.', ruta: '#/' });
  assert.deepEqual(textoDe('solicitud-recordatorio', 'Carlos'), { titulo: 'Okupa', texto: 'Mañana un celular nuevo entra como Carlos si nadie lo rechaza.', ruta: '#/' });
});

test('textoDe solicitud-pareja: el texto para quien no tiene ese lugar', () => {
  assert.deepEqual(textoDe('solicitud-pareja', 'Carlos'), { titulo: 'Okupa', texto: 'Carlos pidió entrar desde otro celular. Si fue Carlos, apruébalo; si no, recházalo.', ruta: '#/' });
});

test('miembrosDe: todos los registros vigentes sin mirar interruptores; los viejos son inválidos', () => {
  const dispositivos = [
    { id: 'da', datos: { uid: 'u1', lugar: 'a', token: 'ta', avisos: { diario: false, trivia: false } } },
    { id: 'db', datos: { uid: 'u2', lugar: 'b', token: 'tb', avisos: {} } },
    { id: 'viejo', datos: { uid: 'u9', lugar: 'b', token: 'tv' } },
  ];
  assert.deepEqual(miembrosDe(dispositivos, parejaS), { enviar: [{ id: 'da', token: 'ta', lugar: 'a' }, { id: 'db', token: 'tb', lugar: 'b' }], invalidos: ['viejo'] });
});

test('textoDe: «aceptó tu juego» de Trivia y de Probable', () => {
  assert.deepEqual(textoDe('probable-acepto', 'Yuli'), { titulo: 'Okupa', texto: 'Yuli aceptó tu juego. ¡Entra ya!', ruta: '#/probable' });
  assert.deepEqual(textoDe('trivia-acepto', 'Yuli'), { titulo: 'Okupa', texto: 'Yuli aceptó tu juego. ¡Entra ya!', ruta: '#/trivia' });
  assert.equal(textoDe('trivia-acepto', null).texto, 'Tu pareja aceptó tu juego. ¡Entra ya!');
});

test('vencido: el aviso «aceptó» dura 30 min', () => {
  const t = Date.parse('2026-11-13T00:00:00Z');
  for (const tipo of ['trivia-acepto', 'probable-acepto']) {
    assert.equal(vencido(tipo, t, t + 31 * 60e3), true);
    assert.equal(vencido(tipo, t, t + 29 * 60e3), false);
  }
});

test('destinatarios: «aceptó» no llega a quien entró (de) y respeta el interruptor de Trivia', () => {
  const pareja = { lugares: { a: 'u1', b: 'u2' } };
  const dispositivos = (avisosA) => [
    { id: 'da', datos: { uid: 'u1', lugar: 'a', token: 'ta', avisos: avisosA } },
    { id: 'db', datos: { uid: 'u2', lugar: 'b', token: 'tb', avisos: { trivia: true } } },
  ];
  for (const tipo of ['trivia-acepto', 'probable-acepto']) {
    assert.deepEqual(destinatarios(dispositivos({ trivia: true }), pareja, { tipo, de: 'b' }).enviar, [{ id: 'da', token: 'ta' }]);
    assert.deepEqual(destinatarios(dispositivos({ trivia: false }), pareja, { tipo, de: 'b' }).enviar, []);
    assert.deepEqual(destinatarios(dispositivos({ trivia: true, probable: false }), pareja, { tipo, de: 'b' }).enviar, [{ id: 'da', token: 'ta' }]);
  }
});

test('avisoAceptoSobra: sala ausente, no jugando o con el anfitrión latiendo hace menos de 60 s', () => {
  const ahora = Date.parse('2026-11-14T01:05:00Z');
  const latido = (segAtras) => ({ toMillis: () => ahora - segAtras * 1000 });
  const sala = (extra = {}) => ({ estado: 'jugando', anfitrion: 'a', ...extra });
  assert.equal(avisoAceptoSobra(null, ahora), true);
  assert.equal(avisoAceptoSobra(undefined, ahora), true);
  for (const estado of ['esperando', 'terminada', 'cancelada']) assert.equal(avisoAceptoSobra(sala({ estado }), ahora), true, estado);
  assert.equal(avisoAceptoSobra(sala(), ahora), false);
  assert.equal(avisoAceptoSobra(sala({ senal: { a: latido(10) } }), ahora), true);
  assert.equal(avisoAceptoSobra(sala({ senal: { a: latido(59) } }), ahora), true);
  assert.equal(avisoAceptoSobra(sala({ senal: { a: latido(61) } }), ahora), false);
  assert.equal(avisoAceptoSobra(sala({ senal: { a: ahora - 5000 } }), ahora), true);
  // Solo cuenta el latido del anfitrión: el de quien entró no dice que el anfitrión esté dentro.
  assert.equal(avisoAceptoSobra(sala({ senal: { b: latido(5) } }), ahora), false);
});

test('franjasPendientes: pasadas cada 5 min dentro de la misma franja no repiten franja', () => {
  const primera = franjasPendientes('2026-11-14T00:45:00.000Z', new Date('2026-11-14T01:05:00Z'));
  assert.deepEqual(primera.franjas, ['01:00']);
  for (const minuto of ['01:10', '01:14', '01:00']) {
    assert.deepEqual(franjasPendientes(primera.nuevaUltima, new Date(`2026-11-14T${minuto}:00Z`)).franjas, []);
  }
  assert.deepEqual(franjasPendientes(primera.nuevaUltima, new Date('2026-11-14T01:15:00Z')).franjas, ['01:15']);
});