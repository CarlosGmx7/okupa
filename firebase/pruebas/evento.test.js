// Reglas del evento especial: parejas/{c}/evento/meta, evento_momentos y evento_partes.
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';

const CODIGO = 'K7PQ2M';
const RUTA = `parejas/${CODIGO}`;
const REGLAS = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
let entorno;

const db = (uid) => entorno.authenticatedContext(uid).firestore();
const d = (uid, ruta) => doc(db(uid), `${RUTA}/${ruta}`);
async function sembrar(datos) {
  await entorno.withSecurityRulesDisabled(async (ctx) => {
    for (const [ruta, valor] of Object.entries(datos)) await setDoc(doc(ctx.firestore(), ruta), valor);
  });
}
const completa = { lugares: { a: 'u1', b: 'u2' }, nombres: { a: 'Carlos', b: 'Yuli' } };
const MOMENTO = 'evento_momentos/m1';
const PARTE = 'evento_partes/f1_0';
const momento = { orden: 0, fecha: '2025-07-20', titulo: 'x', nota: '', medios: [] };

before(async () => {
  entorno = await initializeTestEnvironment({
    projectId: 'demo-okupa-evento',
    firestore: { rules: REGLAS, host: '127.0.0.1', port: 8085 },
  });
});
after(async () => { await entorno.cleanup(); });
beforeEach(async () => {
  await entorno.clearFirestore();
  await sembrar({ [RUTA]: completa });
});

describe('evento: meta', () => {
  it('un miembro la crea con autor = su lugar; no con el del otro; nadie la cambia ni la borra', async () => {
    await assertFails(setDoc(d('u1', 'evento/meta'), { autor: 'b' }));
    await assertFails(setDoc(d('u9', 'evento/meta'), { autor: 'a' }));
    await assertFails(setDoc(d('u1', 'evento/otra'), { autor: 'a' }));
    await assertFails(setDoc(d('u1', 'evento/meta'), { autor: 'a', extra: 1 }));
    await assertSucceeds(setDoc(d('u1', 'evento/meta'), { autor: 'a' }));
    await assertSucceeds(getDoc(d('u2', 'evento/meta')));
    await assertFails(setDoc(d('u2', 'evento/meta'), { autor: 'b' }));
    await assertFails(setDoc(d('u1', 'evento/meta'), { autor: 'a' }));
    await assertFails(deleteDoc(d('u1', 'evento/meta')));
  });
});

describe('evento: momentos y partes antes de la apertura', () => {
  beforeEach(async () => { await sembrar({ [`${RUTA}/evento/meta`]: { autor: 'a' } }); });

  it('el autor escribe, lee, lista y borra', async () => {
    await assertSucceeds(setDoc(d('u1', MOMENTO), momento));
    await assertSucceeds(setDoc(d('u1', PARTE), { datos: 'QUJD' }));
    await assertSucceeds(getDoc(d('u1', MOMENTO)));
    await assertSucceeds(getDocs(collection(db('u1'), `${RUTA}/evento_momentos`)));
    await assertSucceeds(getDoc(d('u1', PARTE)));
    await assertSucceeds(deleteDoc(d('u1', PARTE)));
  });
  it('el otro miembro no lee, no lista ni escribe', async () => {
    await sembrar({ [`${RUTA}/${MOMENTO}`]: momento, [`${RUTA}/${PARTE}`]: { datos: 'QUJD' } });
    await assertFails(getDoc(d('u2', MOMENTO)));
    await assertFails(getDocs(collection(db('u2'), `${RUTA}/evento_momentos`)));
    await assertFails(getDoc(d('u2', PARTE)));
    await assertFails(setDoc(d('u2', 'evento_momentos/m2'), momento));
    await assertFails(setDoc(d('u2', 'evento_partes/f2_0'), { datos: 'QQ' }));
  });
  it('quien no es miembro nunca lee', async () => {
    await sembrar({ [`${RUTA}/${MOMENTO}`]: momento });
    await assertFails(getDoc(d('u9', MOMENTO)));
  });
  it('sin meta nadie escribe momentos', async () => {
    await entorno.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), `${RUTA}/evento/meta`)));
    await assertFails(setDoc(d('u1', MOMENTO), momento));
  });
});

describe('evento: hora de apertura', () => {
  it('es el 2026-12-08 a las 23:00 UTC (6:00 p. m. de Colombia)', () => {
    assert.equal(Date.UTC(2026, 11, 8, 23, 0, 0), 1796770800000);
    assert.ok(REGLAS.includes('timestamp.value(1796770800000)'), 'las reglas deben usar esa hora');
  });
});

describe('evento: final y respuesta', () => {
  it('el autor escribe y lee el final; la pareja no lo lee antes de la apertura', async () => {
    await sembrar({ [`${RUTA}/evento/meta`]: { autor: 'a' } });
    await assertSucceeds(setDoc(d('u1', 'evento_final/final'), { carta: 'x', textoNo: 'y', cancion: null }));
    await assertSucceeds(getDoc(d('u1', 'evento_final/final')));
    await assertFails(getDoc(d('u2', 'evento_final/final')));
    await assertFails(setDoc(d('u2', 'evento_final/final'), { carta: 'z' }));
  });
  it('el autor nunca crea la respuesta; la pareja no antes de la apertura; los miembros la pueden leer', async () => {
    await sembrar({ [`${RUTA}/evento/meta`]: { autor: 'a' } });
    const { serverTimestamp } = await import('firebase/firestore');
    await assertFails(setDoc(d('u1', 'evento_respuesta/respuesta'), { si: true, de: 'a', en: serverTimestamp() }));
    await assertFails(setDoc(d('u2', 'evento_respuesta/respuesta'), { si: true, de: 'b', en: serverTimestamp() }));
    await assertSucceeds(getDoc(d('u2', 'evento_respuesta/respuesta')));
    await assertFails(getDoc(d('u9', 'evento_respuesta/respuesta')));
  });
});

describe('evento: inicio juntos', () => {
  it('cada uno marca solo su propio «listo» con la hora del servidor; los dos se leen', async () => {
    const listo = () => ({ listo: true, en: serverTimestamp() });
    await assertSucceeds(setDoc(d('u1', 'evento_inicio/a'), listo()));
    await assertSucceeds(setDoc(d('u1', 'evento_inicio/a'), listo())); // el latido lo reescribe
    await assertSucceeds(setDoc(d('u2', 'evento_inicio/b'), listo()));
    await assertFails(setDoc(d('u1', 'evento_inicio/b'), listo()));
    await assertFails(setDoc(d('u9', 'evento_inicio/a'), listo()));
    await assertFails(setDoc(d('u1', 'evento_inicio/a'), { ...listo(), extra: 1 }));
    await assertFails(setDoc(d('u1', 'evento_inicio/a'), { listo: true, en: new Date() }));
    await assertSucceeds(getDoc(d('u2', 'evento_inicio/a')));
    await assertSucceeds(getDoc(d('u1', 'evento_inicio/b')));
    await assertFails(getDoc(d('u9', 'evento_inicio/a')));
    await assertFails(deleteDoc(d('u1', 'evento_inicio/a')));
  });
});
