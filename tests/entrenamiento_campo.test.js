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

test('armar a mi manera: las formas, los tramos que se agregan y el plan salen dibujables y son solo correr', () => {
  const recs = K.FORMAS.map(([id]) => K.nuevoRec(id));
  K.sumarTramo(recs[1]);
  assert.equal(recs[1].tramos.length, 3);
  assert.equal(recs[1].tramos[1].giro, -90, 'un corte con un tramo más queda en zigzag');
  const out = K.armarPropio({ deporte: 'Rugby', dias: '2', semanas: '8', sube: 'si', sesiones: [{ recs, extra: 'intermitente', extraMin: '12' }, { recs: [], extra: 'trote', extraMin: '20' }] });
  const f = M.parsearFicha(out.txt);
  assert.equal(f.semanas.length, 8);
  assert.ok(out.txt.length < 45000);
  f.semanas.forEach(s => { assert.equal(s.dias.length, 2); s.dias.forEach(d => (d.rec || []).forEach(r => assert.equal(M.parsearTramos(r.tramos).length, r.tramos.split(';').length, r.tramos))); });
  assert.doesNotMatch(out.txt, /plancha|puente|\bsalto|sentadilla|isom|banda|\bcore\b|apto|médico|cardio|pecho|mareo/i);
});

test('armar a mi manera: la velocidad sube sola, no pasa de 95, y un día vacío avisa', () => {
  const rec = K.nuevoRec('corte');
  assert.match(K.dibujo(rec, 10).tramos, /acel 10 80 90/);
  rec.tramos[0].pct = '98';
  assert.match(K.dibujo(rec, 10).tramos, /acel 10 98 90/);
  rec.titulo = 'a|b;c'; rec.tramos[0].m = '';
  assert.match(K.dibujo(rec, 0).tramos, /^acel 10 /);
  assert.throws(() => K.armarPropio({ dias: 2, sesiones: [{ recs: [rec] }, { recs: [] }] }), /día B/);
});
