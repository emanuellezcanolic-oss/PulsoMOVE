// La entrevista de Talentos, copiada de la app de reclutamiento (17/12/2026).
const test = require('node:test');
const assert = require('node:assert');
require('../web/entrevista.js');
const E = globalThis.PulsoEntrevista;

const cuantas = perfil => E.bloques(perfil).map(b => b.preguntas.length);

test('entrevista: cada perfil tiene sus preguntas técnicas, igual que la app vieja', () => {
  assert.deepEqual(cuantas('Kinesiólogo'), [6, 5, 7]);
  assert.deepEqual(cuantas('Entrenador'), [6, 5, 7]);
  assert.deepEqual(cuantas('Nutricionista'), [6, 3, 7]);
  assert.deepEqual(cuantas('Recepcionista'), [6, 2, 7]);
  assert.deepEqual(cuantas('Otro'), [6, 2, 7]);
});

test('entrevista: puntaje ponderado sobre todas las preguntas y veredicto', () => {
  assert.equal(E.puntaje('Kinesiólogo', {}), null);
  const todas = {};
  E.bloques('Kinesiólogo').forEach((b, i) => b.preguntas.forEach((q, j) => { todas['b' + i + 'q' + j] = 5; }));
  assert.equal(E.puntaje('Kinesiólogo', todas), 100);
  assert.equal(E.faltan('Kinesiólogo', todas), 0);
  assert.equal(E.faltan('Kinesiólogo', { b0q0: 5 }), 17);
  assert.equal(E.veredicto(70).texto, '✅ CONTRATAR');
  assert.equal(E.veredicto(45).texto, '⚠️ OBSERVAR');
  assert.equal(E.veredicto(44).texto, '❌ DESCARTAR');
});

test('entrevista: lo importado y lo cargado con el formato anterior no se pierde', () => {
  // importado de la app vieja: la devolución de la IA venía en «nota»
  const importada = E.normalizar({ respuestas: { b0q0: 4 }, nota: 'Veredicto: contratar' });
  assert.equal(importada.ia, 'Veredicto: contratar');
  assert.equal(importada.notas, '');
  // cargado en PulsoMOVE con los cinco puntajes anteriores: la nota era una nota
  const anterior = E.normalizar({ respuestas: { tecnica: 4 }, nota: 'Buena charla' });
  assert.equal(anterior.notas, 'Buena charla');
  assert.equal(anterior.ia, '');
  assert.deepEqual(anterior.respuestas, { tecnica: 4 });
  assert.deepEqual(E.normalizar(null).seguimiento, {});
});

test('entrevista: el pedido a la IA lleva preguntas, puntajes y observaciones', () => {
  const t = E.pedidoIA({ nombre: 'Ana Gómez', especialidad: 'Kinesiólogo' }, { respuestas: { b0q0: 3 }, obs: { b0q0: 'muy ordenada' } });
  assert.match(t, /Ana Gómez/);
  assert.match(t, /Puntaje: 3 \| Obs: muy ordenada/);
  assert.match(t, /VEREDICTO FINAL/);
});
