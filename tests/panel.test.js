// Panel de control (30/11/2026)
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const ADMIN = usuario({ dni: '20000001', nombre: 'Ada Admin', roles: 'admin' });
const PROFE = usuario({ dni: '20111222', nombre: 'Javier Luna', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' });
const HOY = '2026-12-02';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ADMIN, PROFE, RECE] }), hoy: HOY, ahora: Date.parse(HOY + 'T18:00:00Z') });
  const plan = (id, sede, estado, hecha_en) => ({ id, fecha: HOY, sede, profe: 'Javier Luna', profe_dni: PROFE.dni, socio_id: id, socio_nombre: 'Socio ' + id, tipo: 'Renovar plan', accion: '', vence: '', alta: '', estado, hecha_en, hecha_dni: hecha_en ? PROFE.dni : '', nota: '', cargada: HOY, cerrada_en: '' });
  d.repo.hojas.profe_tareas = [plan('1', 'puelo', 'hecha', HOY + 'T13:00:00.000Z'), plan('2', 'bariloche', 'pendiente', ''), plan('3', 'puelo', 'pendiente', '')];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const panel = d => pedir(d, ADMIN.dni, { accion: 'panel_control' }).data;
const de = (r, dni) => r.personas.find(p => p.dni === dni);

test('el panel muestra a todos, con los planes de todas las sedes', () => {
  const r = panel(entorno());
  assert.deepEqual(r.personas.map(p => p.rol), ['profe', 'recepcion']);
  const j = de(r, PROFE.dni);
  assert.deepEqual([j.planes.hechos, j.planes.pendientes, j.estado], [1, 2, 'algunos']);
  assert.equal(j.dias.length, 7);
  assert.equal(j.dias[6].planes, 1);
  assert.equal(de(r, RECE.dni).estado, 'nada');
});

test('el «de N» del panel cuenta solo lo asignado: lo hecho por cuenta propia va aparte como extra', () => {
  const d = entorno();
  const base = d.repo.hojas.profe_tareas[0];
  d.repo.hojas.profe_tareas.push(Object.assign({}, base, { id: 'md-9-' + HOY, socio_id: '9', tipo: 'Renovar plan', nota: 'se anotó solo' }));
  d.repo.hojas.profe_tareas.push(Object.assign({}, base, { id: 'x7', socio_id: '7', tipo: 'Plan extra' }));
  const j = de(panel(d), PROFE.dni);
  assert.deepEqual([j.planes.hechos, j.planes.pendientes, j.planes.extras], [1, 2, 2]);   // 1 de 3 asignados, +2 extras
});

test('solo lo ve quien puede ver la actividad', () => {
  assert.equal(pedir(entorno(), PROFE.dni, { accion: 'panel_control' }).error, 'prohibido');
  assert.equal(pedir(entorno(), RECE.dni, { accion: 'panel_registro', dni: PROFE.dni, registra: true }).error, 'prohibido');
});

test('se registran las horas de todos y el admin puede apagarlo por persona', () => {
  const d = entorno();
  const manda = (activos, quieta) => pedir(d, PROFE.dni, { accion: 'uso', fecha: HOY, activos, quieta: quieta || [], otra: [] }).data;
  assert.equal(de(panel(d), PROFE.dni).mes_app.dias, 0);
  assert.equal(de(panel(d), PROFE.dni).dias[6].entro, null);       // sin señal no se inventa un horario
  assert.equal(manda([600, 601], [602]).registra, true);
  manda([601, 700]);
  assert.equal(d.repo.hojas.uso.length, 1);                        // se juntan en una fila por día
  assert.equal(d.repo.hojas.uso[0].activos, '600,601,700');
  const p = de(panel(d), PROFE.dni);
  assert.equal(p.dias[6].entro, 600);
  assert.equal(p.dias[6].sin_tocar, 1);
  assert.equal(p.mes_app.dias, 1);
  pedir(d, ADMIN.dni, { accion: 'panel_registro', dni: PROFE.dni, registra: false });
  assert.equal(manda([800]).registra, false);
  assert.equal(d.repo.hojas.uso[0].activos, '600,601,700');
});

test('recepción se sigue registrando como antes', () => {
  assert.equal(pedir(entorno(), RECE.dni, { accion: 'uso', fecha: HOY, activos: [600], quieta: [], otra: [] }).data.registra, true);
});
