// Reemplazo de recepción por días de la semana. Datos inventados.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { usuario } = require('./repo_falso');

const LU = usuario({ dni: '40000001', nombre: 'Lucía Prueba', roles: 'recepcion', sede: 'bolson' });
const TANI = usuario({ dni: '40000002', nombre: 'Estanislao Prueba', roles: 'recepcion', sede: 'bolson' });
const AZ = usuario({ dni: '40000003', nombre: 'Azul Prueba', roles: 'recepcion', sede: 'puelo' });
const U = [LU, TANI, AZ];
const t = (o) => Object.assign({ sede: 'bolson', estado: 'pendiente', asignado_dni: LU.dni, tipo: 'Le vence el plan esta semana', cubre: '' }, o);

test('martes y jueves a Azul; lunes, miércoles y viernes a Estanislao', () => {
  const filas = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'].map(fecha => t({ fecha }));
  const propia = t({ fecha: '2026-12-08', asignado_dni: TANI.dni });
  L.aplicarCoberturas(filas.concat(propia), U, '2026-12-08');
  assert.deepEqual(filas.map(x => x.asignado_dni), [AZ.dni, TANI.dni, AZ.dni, TANI.dni, TANI.dni]);
  assert.ok(filas.every(x => x.cubre === LU.dni));
  assert.equal(propia.cubre, '');
});

test('lo que no se hizo pasa a quien toca hoy; la apertura de ayer no; al terminar vuelve a la titular', () => {
  const vieja = t({ fecha: '2026-12-08' }), apertura = t({ fecha: '2026-12-08', tipo: 'Apertura del turno' });
  const filas = [vieja, apertura];
  L.aplicarCoberturas(filas, U, '2026-12-08');
  L.aplicarCoberturas(filas, U, '2026-12-09');
  assert.equal(vieja.asignado_dni, TANI.dni);
  assert.equal(apertura.asignado_dni, AZ.dni);
  L.aplicarCoberturas(filas, U, '2026-12-17');
  assert.equal(vieja.asignado_dni, LU.dni);
  assert.equal(vieja.cubre, '');
});

test('el cartel solo sale el día que le toca', () => {
  const filas = [t({ fecha: '2026-12-08' })];
  L.aplicarCoberturas(filas, U, '2026-12-08');
  const c = L.coberturaRecepcionDe(AZ, U, filas, '2026-12-08');
  assert.equal(c.titular, 'Lucía');
  assert.equal(c.dias, 'martes y jueves');
  assert.equal(c.tareas, 1);
  assert.equal(L.coberturaRecepcionDe(AZ, U, filas, '2026-12-09'), null);
});
