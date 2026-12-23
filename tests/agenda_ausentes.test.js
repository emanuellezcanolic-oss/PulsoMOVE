// Turno de evaluación en vacaciones de quien lo toma (Emanuel, 23/12/2026): recepción decide si se reprograma.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const ARA = usuario({ dni: '20555666', nombre: 'Ara Stettler', roles: 'recepcion', sede: 'puelo', turno: 'manana' });
const turno = extra => Object.assign({ id: 'ag-1', tipo: 'ingreso', sede: 'puelo', fecha: '2026-12-28', hora: '09:00', profe: 'Javier Larramendy', profe_dni: '30111222', socio_id: '',
  socio_nombre: 'Nora Ejemplo', estado: 'agendado', telefono: '5492944000000' }, extra);
const vac = extra => Object.assign({ id: 'au-1', profe: 'Javier Larramendy', profe_dni: '30111222', desde: '2026-12-28', hasta: '2027-01-03', tipo: 'vacaciones' }, extra);
function entorno(agenda, ausencias, bloqueos) {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ARA] }), hoy: '2026-12-23', ahora: Date.parse('2026-12-23T12:00:00Z') });
  Object.assign(d.repo.hojas, { agenda: agenda, profe_ausencias: ausencias || [], agenda_bloqueos: bloqueos || [], tareas: [] });
  return d;
}

test('un turno en las vacaciones del profe le deja una tarea a la recepcionista de la sede, una sola vez', () => {
  const d = entorno([turno(), turno({ id: 'ag-2', fecha: '2027-01-04' }), turno({ id: 'ag-3', estado: 'cancelado' }), turno({ id: 'ag-4', profe: 'Emanuel Lezcano', profe_dni: '1111' })], [vac()]);
  assert.equal(L.agendaAvisarAusentes(d).nuevas, 1);
  assert.equal(L.agendaAvisarAusentes(d).nuevas, 0);
  const t = d.repo.leer('tareas')[0];
  assert.equal(t.asignado_dni, ARA.dni);
  assert.equal(t.tipo, 'Revisar turno de la agenda');
  assert.equal(t.socio_id, 'agaus-ag-1_2026-12-28');
  assert.match(t.situacion, /Nora Ejemplo/);
  assert.match(t.situacion, /vacaciones/);
  assert.match(t.accion, /Reprogramar/);
});

test('también vale un bloqueo cargado desde recepción y el turno importado sin DNI', () => {
  const d = entorno([turno({ profe_dni: '' }), turno({ id: 'ag-9', profe: 'Santiago', profe_dni: '1', tipo: 'reevaluacion', hora: '10:00' })], [vac()],
    [{ id: 'bl-1', profe: 'Santiago', profe_dni: '1', sede: 'puelo', desde: '2026-12-28', hasta: '2026-12-28' }]);
  assert.equal(L.agendaAvisarAusentes(d).nuevas, 2);
});

test('dice quién cubre ese día', () => {
  const cubren = JSON.stringify([{ profe: 'Agustina Ostarriecht', profe_dni: '2', desde: '2026-12-28', hasta: '2026-12-31' }]);
  const d = entorno([turno()], [vac({ cubren })]);
  L.agendaAvisarAusentes(d);
  assert.match(d.repo.leer('tareas')[0].accion, /Agustina/);
});

test('si se borran las vacaciones la tarea se cierra sola, y si vuelven se abre de nuevo', () => {
  const d = entorno([turno()], [vac()]);
  L.agendaAvisarAusentes(d);
  d.repo.hojas.profe_ausencias = [];
  L.agendaAvisarAusentes(d);
  assert.equal(d.repo.leer('tareas')[0].estado, 'cerrada');
  d.repo.hojas.profe_ausencias = [vac()];
  L.agendaAvisarAusentes(d);
  assert.equal(d.repo.leer('tareas')[0].estado, 'pendiente');
});

test('el control de Google no cierra estas tareas, y reprogramar o cancelar las da por hechas', () => {
  const d = entorno([turno()], [vac()]);
  L.agendaAvisarAusentes(d);
  L.agendaCerrarResueltas(d, []);
  assert.equal(d.repo.leer('tareas')[0].estado, 'pendiente');
  L.agendaAusenteResuelta(d, 'ag-1');
  assert.equal(d.repo.leer('tareas')[0].estado, 'hecha');
});
