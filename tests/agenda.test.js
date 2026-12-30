const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const PROFE = usuario({ dni: '20111222', nombre: 'Javier Luna', roles: 'profe', sede: 'puelo' });
const OTRO = usuario({ dni: '20333444', nombre: 'Agus Sol', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' });
const RECEB = usuario({ dni: '20555777', nombre: 'Bea Bari', roles: 'recepcion', sede: 'bariloche' });
const ADM = usuario({ dni: '20555888', nombre: 'Ada Admin', roles: 'recepcion,admin', sede: 'puelo' });
const COORD = usuario({ dni: '20777888', nombre: 'Coord Uno', roles: 'coordinador', sede: 'puelo' });
const LUNES = '2026-11-30';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [PROFE, OTRO, RECE, COORD, RECEB, ADM] }), hoy: '2026-11-27', ahora: Date.parse('2026-11-27T15:00:00Z') });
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
  assert.equal(reservar(d, { tipo: 'ingreso', hora: '10:00', telefono: '2944 123456' }).error, 'turno_mismo_dia');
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
  assert.equal(ver(d).profes.filter(p => p.nombre !== 'Daniel El Khazen').length, 0);
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_dia', fecha: '2026-11-28', sede: 'puelo', tipo: 'ingreso' }).data.profes.filter(p => p.nombre !== 'Daniel El Khazen').length, 0);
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

test('horas «y media» marcadas como preferencia se ofrecen y se reservan (Sol, 07:30 y 12:30)', () => {
  const d = entorno();
  const g = pedir(d, PROFE.dni, { accion: 'agenda_franjas_guardar', profe_dni: PROFE.dni, sede: 'puelo', origen: 'profe', franjas: [{ dia: 0, hora: '08:30', tipo: 'p1' }, { dia: 0, hora: '12:30', tipo: 'p1' }] });
  assert.equal(g.ok, true);
  assert.deepEqual(javier(d).horas.map(h => h.hora), ['08:30', '12:30']);
  assert.equal(reservar(d, { hora: '08:30' }).ok, true);
  assert.equal(pedir(d, PROFE.dni, { accion: 'agenda_franjas_guardar', profe_dni: PROFE.dni, sede: 'puelo', origen: 'profe', franjas: [{ dia: 0, hora: '08:15', tipo: 'p1' }] }).error, 'datos_invalidos');
});

// Hora libre (Emanuel, 16/12/2026): Santiago y la nutri de Bariloche (Juana/Juliana) se arreglan solos
const SABADO = '2026-12-05', MARTES = '2026-12-01';
const libre = (d, nombre, fecha, sede, tipo, quien) => ((pedir(d, quien || RECEB.dni, { accion: 'agenda_dia', fecha: fecha, sede: sede || 'bariloche', tipo: tipo || 'ingreso' }).data || {}).profes || []).find(p => p.nombre === nombre);
const bari = (d, extra) => pedir(d, RECEB.dni, Object.assign({ accion: 'agenda_guardar', fecha: MARTES, sede: 'bariloche', tipo: 'ingreso', hora: '09:30', profe_dni: '1', socio_nombre: 'Eva Mar', telefono: '2944 123456' }, extra));

test('Santiago y Juana se ofrecen en Bariloche cualquier día (también lunes y fin de semana) y solo en Bariloche', () => {
  const d = entorno();
  ['Santiago', 'Juana'].forEach(n => {
    [LUNES, MARTES, SABADO].forEach(f => {
      const p = libre(d, n, f, 'bariloche');
      assert.equal(p.libre, true);
      assert.equal(p.lleno, false);
      assert.ok(p.horas.length >= 20);
    });
    assert.equal(libre(d, n, LUNES, 'puelo'), undefined);
    assert.equal(libre(d, n, LUNES, 'bolson'), undefined);
  });
  assert.equal(libre(d, 'Santiago', '2026-11-28', 'bariloche', 'ingreso', ADM.dni).libre, true);
});

test('Santiago y Juana: cualquier hora (en punto, y media, y cuarto), ingreso y reevaluación, sin cupo ni hora ocupada', () => {
  const d = entorno();
  ['ingreso', 'reevaluacion'].forEach((tipo, i) => {
    assert.equal(bari(d, { tipo: tipo, hora: '07:00', socio_nombre: 'Ana Paz ' + 'xy'[i] }).ok, true);      // fuera de las horas que tenía antes
    assert.equal(bari(d, { tipo: tipo, hora: '20:15', profe_dni: '2', socio_nombre: 'Beto Gil ' + 'xy'[i] }).ok, true);
    assert.equal(bari(d, { tipo: tipo, fecha: SABADO, hora: '10:45', socio_nombre: 'Caro Luz ' + 'xy'[i] }).ok, true);
    assert.equal(bari(d, { tipo: tipo, fecha: LUNES, hora: '15:30', profe_dni: '2', socio_nombre: 'Dani Ruiz ' + 'xy'[i] }).ok, true);
  });
  // misma hora que otro turno suyo: se puede (ellos se arreglan), y no hay cupo que lo frene
  assert.equal(bari(d, { hora: '07:00', socio_nombre: 'Eli Sol' }).ok, true);
  ['Pepe Aa', 'Pepe Bb', 'Pepe Cc', 'Pepe Dd', 'Pepe Ee', 'Pepe Ff'].forEach(n => assert.equal(bari(d, { hora: '11:00', socio_nombre: n }).ok, true));
  assert.equal(libre(d, 'Santiago', MARTES, 'bariloche').lleno, false);
  assert.equal(bari(d, { hora: '25:00' }).error, 'datos_invalidos');
  assert.equal(bari(d, { hora: '9:30' }).error, 'datos_invalidos');
  assert.equal(bari(d, { hora: '09:75' }).error, 'datos_invalidos');
  // los dos van al calendario si hay uno conectado: Juana sí, Santiago todavía no (hasta que figure en AGENDA_CALENDARIOS)
  assert.equal(d.repo.hojas.agenda.find(t => t.profe_dni === '2').google_estado, 'pendiente');
});

test('Santiago y Juana: reprogramar a cualquier hora y día; ocupan su hora igual', () => {
  const d = entorno();
  const id = bari(d, { hora: '09:30' }).data.id;
  const r = pedir(d, RECEB.dni, { accion: 'agenda_reprogramar', id: id, fecha: SABADO, hora: '18:20', profe_dni: '1' });
  assert.equal(r.ok, true);
  assert.equal(d.repo.hojas.agenda.find(t => t.id === id).estado, 'cancelado');
  assert.equal(pedir(d, RECEB.dni, { accion: 'agenda_reprogramar', id: r.data.id, fecha: SABADO, hora: '18:20', profe_dni: '1' }).error, 'datos_invalidos');      // mismo día, hora y profe: no cambió nada
});

test('Santiago y Juana: lo único que los frena son sus vacaciones cargadas; feriado no', () => {
  const d = entorno();
  d.repo.hojas.profe_feriados = [{ fecha: MARTES, nombre: 'Feriado', se_trabaja: 'no', borrado: '' }];
  assert.equal(libre(d, 'Santiago', MARTES, 'bariloche').libre, true);      // feriado: el resto del equipo no, ellos sí
  assert.equal(libre(d, 'Santiago', MARTES, 'puelo'), undefined);
  d.repo.hojas.agenda_bloqueos = [{ id: 'b', profe_dni: '1', profe: 'Santiago', sede: 'bariloche', desde: MARTES, hasta: MARTES, nota: '' }];
  assert.equal(libre(d, 'Santiago', MARTES, 'bariloche'), undefined);
  assert.equal(bari(d, {}).error, 'sin_lugar');
  assert.equal(libre(d, 'Juana', MARTES, 'bariloche').libre, true);
});

test('el resto del equipo sigue con sus franjas, horarios y cupo (no tienen hora libre)', () => {
  const d = entorno();
  const p = javier(d);
  assert.equal(p.libre, undefined);
  assert.deepEqual(p.horas.map(h => h.hora), ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00']);
  assert.equal(reservar(d, { hora: '16:00' }).error, 'sin_lugar');      // fuera de su turno
  assert.equal(reservar(d, { hora: '09:15' }).error, 'datos_invalidos');      // ni «y cuarto»
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_dia', fecha: SABADO, sede: 'puelo', tipo: 'ingreso' }).data.profes.filter(p => p.nombre !== 'Daniel El Khazen').length, 0);      // sin fines de semana
  assert.equal(reservar(d, { fecha: SABADO }).error, 'sin_lugar');
  assert.equal(reservar(d, { hora: '08:00' }).ok, true);
  assert.equal(reservar(d, { hora: '08:00', socio_id: '2', socio_nombre: 'Beto Gil' }).error, 'sin_lugar');      // hora ocupada
});

test('Santiago y Juana: se atienden con la misma lógica por alias (Juliana) y el ID no se confunde con otros profes', () => {
  assert.equal(L.horaLibre({ nombre: 'Juliana' }), true);
  assert.equal(L.horaLibre({ nombre: 'Juana' }), true);
  assert.equal(L.horaLibre({ nombre: 'Santiago' }), true);
  assert.equal(L.horaLibre({ nombre: 'Javier Larramendy' }), false);
  assert.equal(L.horaLibre({ nombre: 'Sol Carballo' }), false);
});

test('segunda reserva a futuro: el mismo día no; otro día pide confirmación y entra (17/12/2026)', () => {
  const d = entorno();
  assert.equal(reservar(d).ok, true);
  assert.equal(reservar(d, { fecha: '2026-12-07' }).error, 'turno_repetido');
  assert.equal(reservar(d, { fecha: '2026-12-07', otro_mas: true }).ok, true);
  assert.equal(reservar(d, { hora: '11:00', otro_mas: true }).error, 'turno_mismo_dia');
});

test('editar: corrige nombre, celular y nota; marca el evento de Google; el profe no puede', () => {
  const d = entorno();
  const id = reservar(d, { tipo: 'ingreso', telefono: '2944 123456', socio_id: '', socio_nombre: 'Ana Pas' }).data.id;
  Object.assign(d.repo.hojas.agenda[0], { google_estado: 'ok', google_evento: 'ev1' });
  const corregir = (dni, extra) => pedir(d, dni, Object.assign({ accion: 'agenda_corregir', id: id, socio_nombre: 'Ana Paz', telefono: '2944 654321', nota: 'x' }, extra));
  assert.equal(corregir(PROFE.dni).error, 'prohibido');
  assert.equal(corregir(RECE.dni, { socio_nombre: 'A' }).error, 'datos_invalidos');
  assert.equal(corregir(RECE.dni).ok, true);
  const f = d.repo.hojas.agenda[0];
  assert.deepEqual([f.socio_nombre, f.nota, f.google_estado, /654321/.test(f.telefono)], ['Ana Paz', 'x', 'pendiente', true]);
  assert.equal(L.agendaGoogleTrabajos(d)[0].accion, 'actualizar');
});

test('coordinar una evaluación: con el turno en la Agenda la tarea queda hecha, al reservar o en la carga del día', () => {
  const d = entorno();
  const tarea = (id, socio, nombre, extra) => Object.assign({ id: id, fecha: '2026-11-27', sede: 'puelo', socio_id: 'eval-' + socio, socio_nombre: nombre,
    profe: 'Javier Luna', tipo: 'Coordinar reevaluación', asignado_dni: RECE.dni, pendiente_desde: '2026-11-25', estado: 'pendiente', hecha_en: '' }, extra);
  d.repo.hojas.tareas = [tarea('t1', '1', 'Ana Paz'), tarea('t2', '2', 'Beto Gil'), tarea('t3', '3', 'Caro Luz'),
    tarea('t4', '4', 'Dani Ruiz', { tipo: 'Coordinar evaluación inicial' })];
  d.repo.hojas.registro = [];
  // un turno de antes de que existiera la tarea y uno cancelado no la cierran
  d.repo.hojas.agenda = [{ id: 'viejo', tipo: 'reevaluacion', sede: 'puelo', fecha: '2026-10-08', socio_id: '3', socio_nombre: 'Caro Luz', estado: 'hecho' },
    { id: 'baja', tipo: 'reevaluacion', sede: 'puelo', fecha: LUNES, socio_id: '2', socio_nombre: 'Beto Gil', estado: 'cancelado' }];
  assert.equal(reservar(d, {}).ok, true);                        // Ana, socio 1
  const t = () => d.repo.leer('tareas').map(x => x.estado);
  assert.deepEqual(t(), ['hecha', 'pendiente', 'pendiente', 'pendiente']);
  const r = d.repo.leer('registro');
  assert.deepEqual([r.length, r[0].resultado, r[0].fecha_resultado, r[0].dni, r[0].canal], [1, 'AGENDADA', LUNES, RECE.dni, 'SIN CONTACTO']);
  // turnos que ya estaban (ej. traídos de Google, sin n.° de socio): se cierran en la carga del día, por nombre y sede
  d.repo.hojas.agenda.push({ id: 'g1', tipo: 'reevaluacion', sede: 'puelo', fecha: LUNES, socio_id: '', socio_nombre: 'beto gil', estado: 'agendado' },
    { id: 'g2', tipo: 'ingreso', sede: 'puelo', fecha: LUNES, socio_id: '4', socio_nombre: 'Dani Ruiz', estado: 'agendado' });
  assert.equal(L.manejar({ accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '2026-11-27', tareas: [] }, d).ok, true);
  assert.deepEqual(t(), ['hecha', 'hecha', 'pendiente', 'hecha']);
  assert.equal(d.repo.leer('registro').filter(x => x.resultado === 'AGENDADA').length, 3);
});

test('Daniel solo hace reemplazos: no se ofrece ni se le puede agendar una evaluación (29/12/2026)', () => {
  const d = entorno();
  ['puelo', 'bariloche', 'bolson'].forEach(sede => {
    const x = pedir(d, ADM.dni, { accion: 'agenda_dia', fecha: LUNES, sede: sede, tipo: 'ingreso' });
    assert.equal(x.data.profes.filter(p => p.nombre === 'Daniel El Khazen').length, 0, sede);
  });
  assert.equal(reservar(d, { profe_dni: '3' }).error, 'sin_lugar');
});

test('quien cubre suma las horas que cubre, aunque tenga horas marcadas; al terminar se van (29/12/2026)', () => {
  const d = entorno();      // Javier 08 a 15, Agus 15 a 22
  d.repo.hojas.agenda_franjas = [{ profe_dni: PROFE.dni, sede: 'puelo', dia: 0, hora: '12:00', tipo: 'p1', origen: 'profe' }];
  d.repo.hojas.profe_ausencias = [{ id: 'v', profe: 'Agus Sol', profe_dni: OTRO.dni, desde: LUNES, hasta: LUNES, tipo: 'vacaciones',
    cubren: JSON.stringify([{ profe: 'Javier Luna', profe_dni: PROFE.dni, desde: '2026-11-27', hasta: LUNES, hora_desde: '16:00', hora_hasta: '18:00' }, { profe: 'Javier Luna', profe_dni: PROFE.dni, desde: '2026-11-27', hasta: LUNES, hora_desde: '18:30', hora_hasta: '19:30' }]) }];
  assert.deepEqual(javier(d).horas.map(h => h.hora), ['12:00', '16:00', '17:00', '18:30']);      // la cobertura que empieza «y media» también
  assert.equal(reservar(d, { hora: '17:00' }).ok, true);
  d.repo.hojas.profe_ausencias[0].hasta = d.repo.hojas.profe_ausencias[0].desde = '2026-11-27';
  assert.deepEqual(javier(d).horas.map(h => h.hora), ['12:00']);
});

test('el sábado se ofrece solo quien tiene el turno de sábado en esa sede, de 9 a 13; domingo y feriado no', () => {
  const d = entorno();
  const SAB = '2026-11-28';
  d.repo.hojas.profe_sabados = [{ fecha: SAB, sede: 'puelo', profe: 'Javier Luna', profe_dni: PROFE.dni }];
  const dia = (fecha, sede) => pedir(d, ADM.dni, { accion: 'agenda_dia', fecha: fecha, sede: sede || 'puelo', tipo: 'reevaluacion' }).data.profes.filter(p => p.nombre !== 'Daniel El Khazen');
  assert.deepEqual(dia(SAB).map(p => p.nombre), ['Javier Luna']);
  assert.deepEqual(dia(SAB)[0].horas.map(h => h.hora), ['09:00', '10:00', '11:00', '12:00']);
  assert.equal(dia(SAB, 'bolson').some(p => p.dni === PROFE.dni), false);
  assert.equal(dia('2026-11-29').length, 0);      // domingo
  assert.equal(reservar(d, { fecha: SAB, hora: '10:00' }).ok, true);
  assert.equal(reservar(d, { fecha: SAB, hora: '14:00', socio_id: '2', socio_nombre: 'Beto Gil' }).error, 'sin_lugar');
  d.repo.hojas.profe_ausencias = [{ id: 'a', profe: 'Javier Luna', profe_dni: PROFE.dni, desde: SAB, hasta: SAB, tipo: 'vacaciones' }];
  assert.equal(dia(SAB).length, 0);
  d.repo.hojas.profe_ausencias = [];
  d.repo.hojas.profe_feriados = [{ fecha: SAB, nombre: 'Feriado', se_trabaja: 'no', borrado: '' }];
  assert.equal(dia(SAB).length, 0);
});
