const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

L.INICIO_REAL = '2000-01-01';
const MIN = 60 * 1000;

function entorno(usuarios = [usuario()]) {
  return depsFalsas({ repo: repoFalso({ usuarios }) });
}

// Entorno de Google de mentira, con el contador basado en un Map
function ambiente(d, conContador = true) {
  const mem = new Map(), notas = [], log = [];
  const am = {
    mem, notas, log, t: d.t,
    ahora: () => am.t,
    deps: () => d,
    tomarTurno: () => { log.push('toma'); return true; },
    soltarTurno: () => log.push('suelta'),
    guardar: () => log.push('guarda'),
    marcarDueno: a => log.push('dueno:' + a),
    dueno: () => '',
    anotar: n => notas.push(n),
  };
  if (conContador) {
    am.contador = {
      leer: k => mem.get(k) || 0,
      sumar: k => { const n = (mem.get(k) || 0) + 1; mem.set(k, n); return n; },
      borrar: k => { mem.delete(k); },
    };
  }
  return am;
}

const mal = (am, dni = '30123456', accion = 'login') => L.atenderPedido({ accion, dni, pin: '0907' }, am);
const bien = (am, dni = '30123456', accion = 'login') => L.atenderPedido({ accion, dni, pin: '4831' }, am);

test('una cuenta con 5 fallos se rechaza sin pedir turno ni escribir', () => {
  const d = entorno();
  const am = ambiente(d);
  am.mem.set('fallos:30123456', 5);
  assert.deepEqual(bien(am), { ok: false, error: 'bloqueado' });
  assert.deepEqual(am.log, []);
});

test('cada credencial mala suma un fallo y a los 5 queda bloqueada', () => {
  const d = entorno([usuario(), usuario({ dni: '30999999' })]);
  const am = ambiente(d);
  for (let i = 0; i < 5; i++) assert.equal(mal(am, '30999999').error, 'credenciales');
  assert.equal(am.mem.get('fallos:30999999'), 5);
  am.log.length = 0;
  assert.equal(mal(am, '30999999').error, 'bloqueado');
  assert.deepEqual(am.log, []);
});

test('un acierto borra los fallos', () => {
  const d = entorno();
  const am = ambiente(d);
  mal(am); mal(am);
  assert.equal(am.mem.get('fallos:30123456'), 2);
  assert.ok(bien(am).ok);
  assert.equal(am.mem.has('fallos:30123456'), false);
});

test('los fallos de un DNI no afectan a otro', () => {
  const d = entorno([usuario(), usuario({ dni: '30999999' })]);
  const am = ambiente(d);
  for (let i = 0; i < 5; i++) mal(am, '30999999');
  assert.equal(mal(am, '30999999').error, 'bloqueado');
  assert.ok(bien(am, '30123456').ok);
});

test('un DNI inventado también suma fallos, con el DNI recortado a 12 cifras', () => {
  const d = entorno();
  const am = ambiente(d);
  mal(am, '1234567890123456789');
  assert.equal(am.mem.get('fallos:123456789012'), 1);
});

test('el tope por minuto responde ocupado sin pedir turno (130 intentos → 10 ocupado)', () => {
  const d = entorno();
  const am = ambiente(d);
  const rs = [];
  for (let i = 0; i < 130; i++) rs.push(bien(am));
  assert.equal(rs.filter(r => r.error === 'ocupado').length, 10);
  assert.equal(rs.filter(r => r.ok).length, 120);
  assert.equal(am.log.filter(x => x === 'toma').length, 120);
  assert.equal(am.notas.length, 10);
  assert.equal(am.notas[0].dueno, 'tope de entradas por minuto');
});

test('al minuto siguiente el tope se reinicia', () => {
  const d = entorno();
  const am = ambiente(d);
  for (let i = 0; i < 125; i++) bien(am);
  assert.equal(bien(am).error, 'ocupado');
  am.t += MIN;
  assert.ok(bien(am).ok);
});

test('lectura_entrar también frena', () => {
  const d = entorno();
  const am = ambiente(d);
  am.mem.set('fallos:30123456', 5);
  assert.deepEqual(bien(am, '30123456', 'lectura_entrar'), { ok: false, error: 'bloqueado' });
  assert.deepEqual(am.log, []);
  mal(ambiente(d), '30123456', 'lectura_entrar');
  const am2 = ambiente(d);
  mal(am2, '30123456', 'lectura_entrar');
  assert.equal(am2.mem.get('fallos:30123456'), 1);
});

test('las demás acciones no tocan el contador', () => {
  const d = entorno();
  const am = ambiente(d);
  const token = L.manejar({ accion: 'login', dni: '30123456', pin: '4831' }, d).data.token;
  L.atenderPedido({ accion: 'fichajes_ver', token }, am);       // lectura
  L.atenderPedido({ accion: 'cambiar_pin', token, pin: '1', pin_nuevo: '2' }, am);   // escritura cualquiera
  assert.equal(am.mem.size, 0);
});

test('sin contador en el entorno todo sigue igual', () => {
  const d = entorno();
  const am = ambiente(d, false);
  assert.ok(bien(am).ok);
  assert.deepEqual(am.log, ['toma', 'dueno:login', 'guarda', 'suelta']);
  assert.equal(mal(am).error, 'credenciales');
});
