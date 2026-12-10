const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const PROFE = usuario({ dni: '20111222', nombre: 'Javier Luna', roles: 'profe', sede: 'puelo' });
const OTRO = usuario({ dni: '20333444', nombre: 'Agus Sol', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' });
const COORD = usuario({ dni: '20777888', nombre: 'Coord Uno', roles: 'coordinador', sede: 'puelo' });
const LUNES = '2026-11-30';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [PROFE, OTRO, RECE, COORD] }), hoy: '2026-11-27', ahora: Date.parse('2026-11-27T15:00:00Z') });
  d.repo.hojas.profe_horarios = [{ profe: 'Javier Luna', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' },
    { profe: 'Agus Sol', sede: 'puelo', dias: '0-4', desde: '15:00', hasta: '22:00' }];
  return d;
}
const entrar = (d, dni) => L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token;
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: entrar(d, dni) }, req), d);
const ver = (d, tipo) => pedir(d, RECE.dni, { accion: 'agenda_dia', fecha: LUNES, sede: 'puelo', tipo: tipo || 'reevaluacion' }).data;
const reservar = (d, extra) => pedir(d, RECE.dni, Object.assign({ accion: 'agenda_guardar', fecha: LUNES, sede: 'puelo', tipo: 'reevaluacion', hora: '09:00', profe_dni: PROFE.dni, socio_id: '1', socio_nombre: 'Ana Paz' }, extra));
const javier = (d, tipo) => ver(d, tipo).profes.find(p => p.dni === PROFE.dni);

test('sin horas marcadas se ofrecen las de su turno, en punto, con tope de 5 puntos', () => {
  const p = javier(entorno());
  assert.equal(p.tope, 5);
  assert.deepEqual(p.horas.map(h => h.hora), ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00']);
});

test('2 ingresos y 1 reevaluación llenan el cupo (avisa, no bloquea); no se pisa la hora ni se repite el socio', () => {
  const d = entorno();
  assert.equal(reservar(d, { tipo: 'ingreso', hora: '08:00', telefono: '2944 123456' }).ok, true);
  assert.equal(reservar(d, { hora: '08:00', socio_id: '2' }).error, 'sin_lugar');
  assert.equal(reservar(d, { tipo: 'ingreso', hora: '10:00', telefono: '2944 123456' }).error, 'turno_repetido');
  assert.equal(reservar(d, { tipo: 'ingreso', hora: '10:00', socio_id: '2', socio_nombre: 'Beto Gil', telefono: '2944 123456' }).ok, true);
  assert.equal(javier(d, 'ingreso').lleno, true);
  assert.equal(reservar(d, { hora: '12:00', socio_id: '3', socio_nombre: 'Caro Luz' }).ok, true);
  assert.equal(reservar(d, { hora: '13:00', socio_id: '4', socio_nombre: 'Dani Ruiz' }).ok, true);
  assert.deepEqual(javier(d).turnos.map(t => t.hora), ['08:00', '10:00', '12:00', '13:00']);
  assert.equal(reservar(d, { hora: '09:30' }).error, 'sin_lugar');      // «y media» es válida pero este profe no la ofrece
});

test('el profe marca sus horas (también fuera del turno) y coordinación bloquea', () => {
  const d = entorno();
  const g = (dni, extra) => pedir(d, dni, Object.assign({ accion: 'agenda_franjas_guardar', profe_dni: PROFE.dni, sede: 'puelo', origen: 'profe' }, extra));
  assert.equal(g(PROFE.dni, { franjas: [{ dia: 0, hora: '15:00', tipo: 'p2' }, { dia: 0, hora: '12:00', tipo: 'p1' }, { dia: 0, hora: '11:00', tipo: 'p1' }] }).ok, true);
  assert.deepEqual(javier(d).horas.map(h => h.hora + h.pref), ['11:00p1', '12:00p1', '15:00p2']);
  assert.equal(g(OTRO.dni, { franjas: [] }).error, 'prohibido');
  assert.equal(g(PROFE.dni, { origen: 'coord', franjas: [] }).error, 'prohibido');
  assert.equal(g(COORD.dni, { origen: 'coord', franjas: [{ dia: 0, hora: '12:00', tipo: 'no' }] }).ok, true);
  assert.deepEqual(javier(d).horas.map(h => h.hora), ['11:00', '15:00']);
});

test('de vacaciones o en feriado no se puede; el fin de semana tampoco', () => {
  const d = entorno();
  d.repo.hojas.profe_ausencias = [{ id: 'a', profe: 'Javier Luna', profe_dni: PROFE.dni, desde: LUNES, hasta: LUNES, tipo: 'vacaciones' }];
  assert.equal(javier(d), undefined);
  assert.equal(reservar(d, {}).error, 'sin_lugar');
  d.repo.hojas.profe_feriados = [{ fecha: LUNES, nombre: 'Feriado', se_trabaja: 'no', borrado: '' }];
  assert.equal(ver(d).profes.length, 0);
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_dia', fecha: '2026-11-28', sede: 'puelo', tipo: 'ingreso' }).data.profes.length, 0);
});

test('quién puede qué; cancelar libera la hora; el calendario muestra el turno sin documentos', () => {
  const d = entorno();
  const id = reservar(d, {}).data.id;
  assert.equal(pedir(d, PROFE.dni, { accion: 'agenda_guardar', fecha: LUNES, sede: 'puelo', tipo: 'ingreso', hora: '10:00', profe_dni: PROFE.dni, socio_nombre: 'Eva Mar' }).error, 'prohibido');
  assert.equal(pedir(d, OTRO.dni, { accion: 'agenda_estado', id, estado: 'hecho' }).error, 'prohibido');
  const cal = pedir(d, PROFE.dni, { accion: 'calendario_ver', mes: '2026-11' }).data;
  assert.equal(cal.turnos[0].socio, 'Ana Paz');
  assert.equal(cal.turnos[0].mio, true);
  assert.doesNotMatch(JSON.stringify(cal), /20111222|20555666/);
  assert.equal(pedir(d, PROFE.dni, { accion: 'agenda_estado', id, estado: 'cancelado' }).error, 'prohibido');
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_estado', id, estado: 'cancelado' }).ok, true);
  assert.equal(reservar(d, {}).ok, true);
});

test('Santiago (sin usuario) se ofrece en Bariloche martes y jueves, a las y media, y no va a Google', () => {
  const d = entorno();
  const MARTES = '2026-12-01';
  const dia = fecha => pedir(d, COORD.dni, { accion: 'agenda_dia', fecha, sede: 'bariloche', tipo: 'ingreso' }).data.profes.find(p => p.nombre === 'Santiago');
  assert.equal(dia(LUNES), undefined);
  d.repo.hojas.agenda = [{ id: 'imp', tipo: 'ingreso', sede: 'bariloche', fecha: MARTES, hora: '08:30', profe: 'Santiago', profe_dni: '', estado: 'agendado' }];
  assert.deepEqual(dia(MARTES).horas.map(h => h.hora), ['09:30', '10:30', '11:30']);
  const g = hora => pedir(d, COORD.dni, { accion: 'agenda_guardar', fecha: MARTES, sede: 'bariloche', tipo: 'ingreso', hora, profe_dni: '1', socio_nombre: 'Eva Mar', telefono: '2944 123456' });
  assert.equal(g('09:00').error, 'datos_invalidos');
  assert.equal(g('09:30').ok, true);
  assert.equal(d.repo.hojas.agenda.find(t => t.hora === '09:30').google_estado, '');
});

test('horas «y media» marcadas como preferencia se ofrecen y se reservan (Sol, 07:30 y 12:30)', () => {
  const d = entorno();
  const g = pedir(d, PROFE.dni, { accion: 'agenda_franjas_guardar', profe_dni: PROFE.dni, sede: 'puelo', origen: 'profe', franjas: [{ dia: 0, hora: '08:30', tipo: 'p1' }, { dia: 0, hora: '12:30', tipo: 'p1' }] });
  assert.equal(g.ok, true);
  assert.deepEqual(javier(d).horas.map(h => h.hora), ['08:30', '12:30']);
  assert.equal(reservar(d, { hora: '08:30' }).ok, true);
  assert.equal(pedir(d, PROFE.dni, { accion: 'agenda_franjas_guardar', profe_dni: PROFE.dni, sede: 'puelo', origen: 'profe', franjas: [{ dia: 0, hora: '08:15', tipo: 'p1' }] }).error, 'datos_invalidos');
});

test('Juana (nutri) solo en Bariloche, con horas distintas lunes y viernes', () => {
  const d = entorno();
  const juana = (fecha, sede) => ((pedir(d, RECE.dni, { accion: 'agenda_dia', fecha: fecha, sede: sede, tipo: 'reevaluacion' }).data || {}).profes || []).find(p => p.nombre === 'Juana');
  assert.deepEqual(juana(LUNES, 'bariloche').horas.map(h => h.hora), ['08:30', '09:30']);
  assert.equal(juana(LUNES, 'puelo'), undefined);
  assert.equal(juana(LUNES, 'bolson'), undefined);
  const r = reservar(d, { sede: 'bariloche', hora: '09:30', profe_dni: '2' });
  assert.equal(r.ok, true);
  assert.equal(d.repo.hojas.agenda.find(t => t.profe_dni === '2').google_estado, 'pendiente');      // se escribe en su calendario
  assert.equal(reservar(d, { sede: 'bariloche', hora: '10:30', profe_dni: '2', socio_id: '2', socio_nombre: 'Beto Gil' }).error, 'datos_invalidos');      // el lunes no tiene 10:30
});
