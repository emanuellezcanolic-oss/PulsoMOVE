// Planes modelo de cancha, fútbol y rugby (08/12/2026).
const test = require('node:test');
const assert = require('node:assert');
const K = require('../web/entrenamiento_campo.js');
const M = require('../web/entrenamiento_motor.js');

const todos = () => {
  const out = [];
  for (const dias of K.DIAS) for (const semanas of K.SEMANAS) K.listar({ dias, semanas }).forEach(x => out.push(K.armar(x.opciones)));
  return out;
};

test('cada modelo se lee como ficha, con sus semanas, sus días y todos los recorridos dibujables', () => {
  for (const out of todos()) {
    const f = M.parsearFicha(out.txt), op = out.opciones;
    assert.ok(f, out.titulo);
    assert.equal(f.semanas.length, op.semanas, out.titulo);
    assert.ok(out.txt.length < 45000, out.titulo + ' ' + out.txt.length);
    f.semanas.forEach(s => {
      assert.equal(s.dias.length, op.dias, out.titulo);
      s.dias.forEach(d => (d.rec || []).forEach(r => assert.equal(M.parsearTramos(r.tramos).length, r.tramos.split(';').length, out.titulo + ' ' + r.tramos)));
    });
  }
});

test('es solo correr: ni ejercicios ni nada médico o cardiovascular', () => {
  for (const out of todos()) assert.doesNotMatch(out.txt, /plancha|puente|\bsalto|sentadilla|isom|banda|\bcore\b|apto|médico|cardio|pecho|mareo/i, out.titulo);
});

test('hay modelos para los dos deportes, todos los niveles y el retorno, y fútbol y rugby no son iguales', () => {
  assert.equal(K.listar({}).length, 2 * (4 * 3 + 1));
  const a = { foco: 'mixto', nivel: 'Intermedio' };
  assert.notEqual(K.armar({ ...a, deporte: 'Fútbol' }).txt, K.armar({ ...a, deporte: 'Rugby' }).txt);
  assert.notEqual(K.armar({ ...a, nivel: 'Avanzado' }).txt, K.armar(a).txt);
});
