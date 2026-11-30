// Pedidos del 30/11/2026: «¿Cómo siguen?» según el turno, staff identificado y liberados por meses
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const MANANA = Object.assign(usuario({ dni: '20000001', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '14:00' });
const TARDE = Object.assign(usuario({ dni: '20000002', nombre: 'Azul Rios', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '15:00', hora_fin: '21:00' });
const PJ = usuario({ dni: '20000003', nombre: 'Javier Luna', roles: 'profe', sede: 'puelo' });
const PA = usuario({ dni: '20000004', nombre: 'Agus Sol', roles: 'profe', sede: 'puelo' });

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [MANANA, TARDE, PJ, PA] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T15:00:00Z') });
  d.repo.hojas.profe_horarios = [{ profe: 'Javier Luna', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' },
    { profe: 'Agus Sol', sede: 'puelo', dias: '0-4', desde: '15:00', hasta: '22:00' }];
  const fila = (id, nombre, p) => ({ socio_id: id, nombre, sede: 'puelo', profe_dni: p.dni, profe_nombre: p.nombre, condicion_auto: 'ACTIVO', vence: '2026-11-27' });
  d.repo.hojas.profe_planilla = [fila('1', 'Paz Ana', PJ), fila('2', 'Gil Beto', PA), fila('3', 'Rios Azul', PJ)];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const preguntas = (d, u) => L.avisosCondicionDe(u, [MANANA, TARDE, PJ, PA], d, 'recepcion').map(a => a.socio_id);

test('cada recepcionista ve los socios del profe de su turno, sin el staff', () => {
  const d = entorno();
  assert.deepEqual(preguntas(d, MANANA), ['1']);
  assert.deepEqual(preguntas(d, TARDE), ['2']);
});

test('la planilla marca al staff', () => {
  const filas = pedir(entorno(), MANANA.dni, { accion: 'profe_planilla' }).data.filas;
  assert.deepEqual(filas.filter(f => f.staff).map(f => f.socio_id), ['3']);
});

test('liberado hasta fin de mes: no se pregunta, se retira lo de pago y después vuelve solo', () => {
  const d = entorno();
  d.repo.hojas.tareas = [{ id: 't', socio_id: '1', tipo: 'Vencieron y no renovaron', estado: 'pendiente' }, { id: 'u', socio_id: '1', tipo: 'Completar ficha', estado: 'pendiente' }, { id: 'a', socio_id: 'antiguo-1', tipo: 'Socio antiguo: invitarlo a volver', estado: 'pendiente' }];
  const r = pedir(d, MANANA.dni, { accion: 'profe_planilla_editar', socio_id: '1', campo: 'condicion', valor: 'LIBERADO', hasta: '2026-12-31' });
  assert.equal(r.ok, true);
  assert.equal(r.data.fila.condicion, 'LIBERADO');
  assert.deepEqual(d.repo.hojas.tareas.map(t => t.estado), ['cerrada', 'pendiente', 'cerrada']);
  assert.deepEqual(preguntas(d, MANANA), []);
  assert.deepEqual(preguntas(Object.assign(d, { hoy: () => '2027-01-04' }), MANANA), ['1']);
});
