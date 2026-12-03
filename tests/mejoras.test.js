// Propuestas de mejora (03/12/2026): el equipo cuenta algo concreto y coordinación lo ve y contesta.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const EMA = usuario({ dni: '20777888', nombre: 'Emanuel', roles: 'admin', sede: 'bolson' });
const LUCIA = usuario({ dni: '20555666', nombre: 'Lucía', roles: 'coordinador', sede: 'bolson' });
const ANA = usuario({ dni: '30111111', nombre: 'Ana', roles: 'recepcion', sede: 'bolson' });
const BELEN = usuario({ dni: '20111222', nombre: 'Belén', roles: 'profe', sede: 'bolson' });

function entorno(hoy = '2026-12-03') {
  return depsFalsas({ repo: repoFalso({ usuarios: [EMA, LUCIA, ANA, BELEN] }), hoy, ahora: Date.parse(hoy + 'T15:00:00Z') });
}
const pedir = (d, dni, req) => L.manejar({ ...req, token: L.manejar({ accion: 'login', dni: dni, pin: '4831' }, d).data.token }, d);
const falla = { accion: 'mejora_enviar', tipo: 'falla', donde: 'Mis planes', quien: 'Javier Alvarez', texto: 'No me aparece Javier Alvarez en Mis planes desde el lunes, y María Pérez me aparece 2 veces.', esperaba: 'Que salga una sola vez', equipo: 'celular', version: '20261203b' };

test('profes y recepción mandan una propuesta y la ven con su estado', () => {
  const d = entorno();
  const r = pedir(d, BELEN.dni, falla);
  assert.equal(r.ok, true);
  assert.equal(r.data.enviada, true);
  assert.equal(r.data.mejoras.length, 1);
  assert.equal(r.data.mejoras[0].estado, 'nueva');
  assert.equal(r.data.mejoras[0].nombre, 'Belén');
  const fila = d.repo.hojas.mejoras[0];
  assert.equal(fila.sede, 'bolson');
  assert.equal(fila.roles, 'profe');
  assert.equal(fila.quien, 'Javier Alvarez');
  assert.equal(pedir(d, ANA.dni, { ...falla, tipo: 'idea' }).ok, true);
  assert.equal(pedir(d, ANA.dni, { accion: 'mejoras_mias' }).data.mejoras.length, 1);   // cada una ve solo lo suyo
});

test('una frase suelta no alcanza: hay que contar algo concreto', () => {
  const d = entorno();
  assert.equal(pedir(d, BELEN.dni, { ...falla, texto: 'no anda' }).error, 'mejora_corta');
  assert.equal(pedir(d, BELEN.dni, { ...falla, tipo: 'queja' }).error, 'datos_invalidos');
  assert.equal(d.repo.hojas.mejoras, undefined);
  assert.equal(L.manejar({ ...falla, token: 'x' }, d).error, 'sin_sesion');
});

test('doble toque no duplica y hay tope por día', () => {
  const d = entorno();
  pedir(d, BELEN.dni, falla);
  pedir(d, BELEN.dni, falla);
  assert.equal(d.repo.hojas.mejoras.length, 1);
  for (let i = 1; i < 8; i++) assert.equal(pedir(d, BELEN.dni, { ...falla, texto: falla.texto + ' ' + i }).ok, true);
  assert.equal(pedir(d, BELEN.dni, { ...falla, texto: falla.texto + ' otra más' }).error, 'mejora_tope');
});

test('solo admin y coordinación ven la bandeja y contestan', () => {
  const d = entorno();
  pedir(d, BELEN.dni, falla);
  pedir(d, ANA.dni, { ...falla, tipo: 'idea', texto: 'Que la planilla se pueda filtrar por vencimiento de esta semana, así llamo primero a esos socios.' });
  assert.equal(pedir(d, BELEN.dni, { accion: 'mejoras_ver' }).error, 'prohibido');
  assert.equal(pedir(d, ANA.dni, { accion: 'mejora_resolver', id: 'x', estado: 'vista' }).error, 'prohibido');
  const v = pedir(d, LUCIA.dni, { accion: 'mejoras_ver' });
  assert.equal(v.data.nuevas, 2);
  const id = v.data.mejoras.find(m => m.nombre === 'Belén').id;
  const r = pedir(d, EMA.dni, { accion: 'mejora_resolver', id: id, estado: 'resuelta', respuesta: 'Arreglado: era la sede en MOVE.' });
  assert.equal(r.data.nuevas, 1);
  assert.equal(r.data.mejoras[r.data.mejoras.length - 1].estado, 'resuelta');   // lo resuelto queda al final
  const mia = pedir(d, BELEN.dni, { accion: 'mejoras_mias' }).data.mejoras[0];
  assert.equal(mia.estado, 'resuelta');
  assert.equal(mia.respuesta, 'Arreglado: era la sede en MOVE.');
  assert.equal(mia.resp_nombre, 'Emanuel');
  assert.equal(pedir(d, EMA.dni, { accion: 'mejora_resolver', id: id, estado: 'quizas' }).error, 'datos_invalidos');
  assert.equal(pedir(d, EMA.dni, { accion: 'mejora_resolver', id: 'no-existe', estado: 'vista' }).error, 'no_existe');
});

test('lo muy viejo se borra solo', () => {
  const d = entorno();
  d.repo.hojas.mejoras = [{ id: 'mj-viejo', ts: '2025-01-01T10:00:00.000Z', fecha: '2025-01-01', dni: ANA.dni, nombre: 'Ana', texto: 'vieja', estado: 'nueva' }];
  pedir(d, BELEN.dni, falla);
  assert.equal(d.repo.hojas.mejoras.some(m => m.id === 'mj-viejo'), false);
  assert.equal(d.repo.hojas.mejoras.length, 1);
});
