const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const ARA = usuario({ dni: '20555666', nombre: 'Ara Stettler', roles: 'recepcion', sede: 'puelo', turno: 'manana' });
const KEI = usuario({ dni: '20777888', nombre: 'Keila Lopez', roles: 'recepcion', sede: 'bariloche', turno: 'manana' });

function entorno(agenda, socios) {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ARA, KEI] }), hoy: '2026-12-04', ahora: Date.parse('2026-12-04T12:00:00Z') });
  d.repo.hojas.agenda = agenda || [];
  d.repo.hojas.socios_sede = socios || [{ socio_id: '2611', sede: 'puelo', nombre: 'Hugo Javier Cardenas' }];
  d.repo.hojas.tareas = [];
  return d;
}
const turno = extra => Object.assign({ id: 't1', tipo: 'reevaluacion', sede: 'puelo', fecha: '2026-12-05', hora: '09:00', profe: 'Emanuel Lezcano', profe_dni: '34485370', socio_id: '2611',
  socio_nombre: 'Hugo Javier Cardenas', estado: 'agendado', creado_por: '20555666', google_estado: 'ok', google_evento: 'ev1@google.com', google_calendario: 'cal-ema' }, extra);
const cal = (extra, eventos) => [{ sede: 'puelo', profe: 'Emanuel Lezcano', calId: 'cal-ema', eventos: eventos || [] }].map(c => Object.assign(c, extra));
const propio = () => ev({ id: 'ev1@google.com', titulo: 'Hugo Javier Cardenas refu', fecha: '2026-12-05', hora: '09:00' });
const ev = extra => Object.assign({ id: 'ev9', titulo: 'Rocio Zucarelli refu', fecha: '2026-12-08', hora: '11:00', diaCompleto: false, recurrente: false }, extra);

test('todo en orden: no avisa nada', () => {
  const d = entorno([turno()]);
  const r = L.agendaControlar(d, cal({}, [ev({ id: 'ev1@google.com', titulo: 'Hugo Javier Cardenas refu', fecha: '2026-12-05', hora: '09:00' })]));
  assert.deepEqual([r.hallazgos, r.nuevas], [0, 0]);
});

test('un turno cargado directo en Google y que no está en PulsoMOVE le llega a la recepcionista de la sede', () => {
  const d = entorno([turno()]);
  const r = L.agendaControlar(d, cal({}, [propio(), ev()]));
  assert.equal(r.nuevas, 1);
  const t = d.repo.leer('tareas')[0];
  assert.equal(t.asignado_dni, ARA.dni);
  assert.equal(t.sede, 'puelo');
  assert.equal(t.tipo, 'Revisar turno de la agenda');
  assert.match(t.situacion, /Rocio Zucarelli refu/);
  assert.match(t.accion, /Agenda de PulsoMOVE/);
});

test('no repite el aviso, ni siquiera si ya la marcaron como hecha', () => {
  const d = entorno([turno()]);
  L.agendaControlar(d, cal({}, [propio(), ev()]));
  d.repo.leer('tareas')[0].estado = 'hecha';
  assert.equal(L.agendaControlar(d, cal({}, [propio(), ev()])).nuevas, 0);
  assert.equal(d.repo.leer('tareas').length, 1);
});

test('eventos que no son turnos (cerrado, series, todo el día) no avisan', () => {
  const d = entorno([turno()]);
  const r = L.agendaControlar(d, cal({}, [propio(), ev({ titulo: 'CERRADO' }), ev({ id: 'x', recurrente: true }), ev({ id: 'y', diaCompleto: true }), ev({ id: 'z', titulo: 'No poner Refu Javi' })]));
  assert.equal(r.hallazgos, 0);
});

test('un turno de otra sede en este calendario va a la recepcionista de la sede del calendario', () => {
  const d = entorno([turno()]);
  L.agendaControlar(d, [{ sede: 'bariloche', profe: 'Sol Carballo', calId: 'cal-sol', eventos: [ev({ titulo: 'Cami Nutri Bolson - Cecilia Crespo' })] }]);
  const t = d.repo.leer('tareas')[0];
  assert.equal(t.asignado_dni, KEI.dni);
  assert.match(t.situacion, /otra sede/);
});

test('si Google lo movió de horario o lo borraron, avisa', () => {
  const d = entorno([turno()]);
  L.agendaControlar(d, cal({}, [ev({ id: 'ev1@google.com', titulo: 'Hugo Javier Cardenas refu', fecha: '2026-12-05', hora: '10:00' })]));
  assert.match(d.repo.leer('tareas')[0].situacion, /cambió de horario/);
  const d2 = entorno([turno()]);
  L.agendaControlar(d2, cal({}, []));
  assert.match(d2.repo.leer('tareas')[0].situacion, /ya no está en el calendario de Google/);
});

test('reevaluación con nombre que no coincide con un socio de la sede, e ingreso sin celular', () => {
  const d = entorno([turno({ id: 'a', socio_id: '', socio_nombre: 'Gustavo Fontosi' }), turno({ id: 'b', tipo: 'ingreso', hora: '10:00', telefono: '', google_evento: '', google_calendario: '' }),
    turno({ id: 'c', socio_id: '', socio_nombre: 'Cardenas Hugo Javier', hora: '11:00' })]);
  const r = L.agendaControlar(d, []);
  assert.equal(r.nuevas, 2);      // «Cardenas Hugo Javier» sí es un socio (el orden no importa)
  assert.deepEqual(d.repo.leer('tareas').map(t => t.situacion.slice(0, 17)).sort(), ['La evaluación de ', '«Gustavo Fontosi»']);
});

test('los turnos importados de Google no piden celular; y como mucho 15 avisos por vuelta, lo más cercano primero', () => {
  const muchos = [];
  for (let i = 0; i < 20; i++) muchos.push(turno({ id: 'm' + i, socio_id: '', socio_nombre: 'Nombre Raro' + i, fecha: '2026-12-' + String(5 + (i % 9)).padStart(2, '0') }));
  const d = entorno(muchos.concat([turno({ id: 'imp', tipo: 'ingreso', creado_por: 'importado', telefono: '' })]));
  const r = L.agendaControlar(d, []);
  assert.equal(r.nuevas, 15);
  assert.equal(d.repo.leer('tareas').some(t => /evaluación de ingreso/.test(t.situacion)), false);
});

test('traer de Google: carga lo que falta como turno importado, con el celular y el tipo, y le saca la tarea a recepción', () => {
  const d = entorno([turno()]);
  const eventos = cal({}, [propio(),
    ev({ id: 'a1@google.com', titulo: 'Nazarena Barria - Ev A 2944611578', fecha: '2026-12-15', hora: '10:45' }),
    ev({ id: 'a2@google.com', titulo: 'Braian Dillom - 1132936449 - Ev', fecha: '2026-12-15', hora: '12:00' }),
    ev({ id: 'a3@google.com', titulo: 'Hugo Javier Cardenas refu', fecha: '2026-12-16', hora: '09:00' }),
    ev({ id: 'a4@google.com', titulo: 'GUILLE', fecha: '2026-12-16', hora: '13:30' }),
    ev({ id: 'a5@google.com', titulo: 'CERRADO', fecha: '2026-12-16', hora: '14:00' })]);
  L.agendaControlar(d, eventos);                                    // el control deja sus tareas «falta»
  assert.equal(d.repo.hojas.tareas.length, 4);
  const armado = L.agendaTraerDeGoogleArmar(d, eventos);
  assert.deepEqual(armado.nuevos.map(f => [f.hora, f.tipo, f.socio_nombre, f.telefono]), [
    ['10:45', 'ingreso', 'Nazarena Barria', '5492944611578'],
    ['12:00', 'ingreso', 'Braian Dillom', '5491132936449'],        // área 11 de Buenos Aires
    ['09:00', 'reevaluacion', 'Hugo Javier Cardenas', ''],
    ['13:30', 'otro', 'GUILLE', '']]);
  assert.equal(armado.nuevos[0].creado_por, 'importado');
  assert.equal(armado.nuevos[0].google_evento, 'a1');
  const r = L.agendaTraerDeGoogleAplicar(d, armado);
  assert.deepEqual([r.importados, r.tareas_cerradas], [4, 4]);
  assert.equal(d.repo.hojas.tareas.length, 0);                       // recepción ya no tiene nada que hacer
  assert.equal(d.repo.hojas.agenda.length, 5);
  // y si se corre de nuevo no duplica nada, ni el control vuelve a avisar
  assert.equal(L.agendaTraerDeGoogleArmar(d, eventos).nuevos.length, 0);
  assert.equal(L.agendaControlar(d, eventos).hallazgos, 0);
});

test('lo cargado antes del cartel (11/12) no se pide: ni eventos viejos de Google ni turnos viejos o importados', () => {
  const d = entorno([turno({ id: 'viejo', creado: '2026-12-04T10:00:00Z', google_evento: 'borrado@google.com' }),
    turno({ id: 'imp', creado_por: 'importado', creado: '2026-12-11', hora: '10:00', google_evento: 'otro@google.com' })]);
  assert.equal(L.agendaControlar(d, cal({}, [ev({ creado: '2026-12-02' })])).hallazgos, 0);
  const r = L.agendaControlar(d, cal({}, [ev({ creado: '2026-12-11' })]));      // cargado en Google después del cartel: sí
  assert.equal(r.nuevas, 1);
});

test('la tarea que ya no tiene nada que corregir se cierra sola, sin contar como hecha', () => {
  const d = entorno([turno()]);
  L.agendaControlar(d, cal({}, [propio(), ev()]));
  assert.equal(L.agendaCerrarResueltas(d, cal({}, [propio()])), 1);
  assert.equal(d.repo.leer('tareas')[0].estado, 'cerrada');
});
