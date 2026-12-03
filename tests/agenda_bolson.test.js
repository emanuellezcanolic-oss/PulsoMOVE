const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const BELEN = usuario({ dni: '30111222', nombre: 'Belén Juárez', roles: 'profe', sede: 'bolson' });
const RECE = usuario({ dni: '20555666', nombre: 'Lucía Coronado', roles: 'recepcion', sede: 'bolson' });
const LUNES = '2026-12-07';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [BELEN, RECE] }), hoy: '2026-12-02', ahora: Date.parse('2026-12-02T15:00:00Z') });
  d.repo.hojas.profe_horarios = [{ profe: 'Belén Juárez', sede: 'bolson', dias: '0-4', desde: '07:00', hasta: '13:30' }];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const reservar = (d, extra) => pedir(d, RECE.dni, Object.assign({ accion: 'agenda_guardar', fecha: LUNES, sede: 'bolson', tipo: 'ingreso', hora: '09:00', profe_dni: BELEN.dni, socio_id: '1', socio_nombre: 'Juan Testeo' }, extra));

test('El Bolsón tiene agenda: se reserva y queda marcado para Google', () => {
  const d = entorno();
  const r = reservar(d);
  assert.equal(r.ok, true);
  const fila = d.repo.leer('agenda').find(f => f.id === r.data.id);
  assert.equal(fila.sede, 'bolson');
  assert.equal(fila.google_estado, 'pendiente');
});

test('cada profe de Bolsón tiene su calendario de Google', () => {
  ['Belén Juárez', 'Enzo Legammari', 'Sofía Bertinotti', 'Emanuel Lezcano', 'Daniel El Khazen'].forEach(n => {
    assert.ok(L.agendaCalendarioDe({ sede: 'bolson', profe: n }), n);
  });
  assert.equal(L.agendaCalendarioDe({ sede: 'bolson', profe: 'Emanuel Lezcano' }).descripcion, '-');
});

test('«otro turno» solo viene importado: no se puede reservar desde la app', () => {
  const d = entorno();
  assert.equal(reservar(d, { tipo: 'otro' }).error, 'datos_invalidos');
});

test('el calendario oculta a los profesionales destildados', () => {
  require('../web/calendario.js');
  const C = {
    hoy: '2026-12-02', mes: '2026-12', puede_reservar: true, agenda_sedes: ['bolson'],
    dias: { '2026-12-03': { feriado: null, trabajan: [{ nombre: 'Belén Juárez', sede: 'bolson', desde: '07:00', hasta: '13:00' }, { nombre: 'Enzo Legammari', sede: 'bolson', desde: '13:00', hasta: '20:00' }], ausentes: [], sabado: [], coberturas: [] } },
    turnos: [
      { id: 'a', fecha: '2026-12-03', hora: '09:00', sede: 'bolson', profe: 'Belén Juárez', socio: 'Ana Uno', tipo: 'ingreso', estado: 'agendado' },
      { id: 'b', fecha: '2026-12-03', hora: '15:00', sede: 'bolson', profe: 'Enzo Legammari', socio: 'Beto Dos', tipo: 'otro', estado: 'agendado' }],
  };
  const esc = s => String(s);
  const todos = globalThis.PulsoCalendario.vista(C, 'bolson', '2026-12-03', esc, 'semana', []);
  assert.ok(todos.includes('Ana Uno') && todos.includes('Beto Dos'));
  assert.ok(todos.includes('data-accion="cal-prof"'));
  const sinEnzo = globalThis.PulsoCalendario.vista(C, 'bolson', '2026-12-03', esc, 'semana', ['Enzo Legammari']);
  assert.ok(sinEnzo.includes('Ana Uno') && !sinEnzo.includes('Beto Dos'));
  const dia = globalThis.PulsoCalendario.vista(C, 'bolson', '2026-12-03', esc, 'dia', ['Belén Juárez']);
  assert.ok(!dia.includes('Ana Uno') && dia.includes('Beto Dos'));
});
