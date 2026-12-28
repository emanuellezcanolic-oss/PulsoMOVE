const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const JAVI = usuario({ dni: '20111222', nombre: 'Javier Larramendy', roles: 'profe', sede: 'puelo' });
const AGUS = usuario({ dni: '20333444', nombre: 'Agustina Ostarriecht', roles: 'profe', sede: 'puelo' });
const SIN = usuario({ dni: '20999000', nombre: 'Lucas Nuevo', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' });
const LUNES = '2026-11-30';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [JAVI, AGUS, SIN, RECE] }), hoy: '2026-11-27', ahora: Date.parse('2026-11-27T15:00:00Z') });
  d.repo.hojas.profe_horarios = [
    { profe: 'Javier Larramendy', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' },
    { profe: 'Agustina Ostarriecht', sede: 'puelo', dias: '0-4', desde: '15:00', hasta: '22:00' },
    { profe: 'Lucas Nuevo', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' },
  ];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const reservar = (d, extra) => pedir(d, RECE.dni, Object.assign({ accion: 'agenda_guardar', fecha: LUNES, sede: 'puelo', tipo: 'reevaluacion', hora: '09:00', profe_dni: JAVI.dni, socio_id: '1', socio_nombre: 'Ana Paz' }, extra));
const estado = (d, id, e) => pedir(d, RECE.dni, { accion: 'agenda_estado', id, estado: e });
const fila = (d, id) => d.repo.leer('agenda').find(f => f.id === id);

// Calendario de Google de mentira: calendarios con nombre, descripción y eventos
function calendario(opciones = {}) {
  const cals = opciones.cals || [{ id: 'cal-javi', nombre: 'Turnero Javi', desc: '' }, { id: 'cal-agus', nombre: 'Turnero Agus', desc: '' },
    { id: 'cal-ema', nombre: 'Turnero Ema', desc: 'LAGOPUELO' }, { id: 'cal-otro', nombre: 'Turnero Ema', desc: '' }];
  const eventos = [];
  const cal = {
    eventos, llamadas: [], falla: false,
    resolver: (nombre, desc) => {
      const hay = cals.filter(c => c.nombre === nombre && (!desc || c.desc === desc));
      if (hay.length !== 1) throw new Error('se encontraron ' + hay.length);
      return hay[0].id;
    },
    buscar: (calId, pulsoId) => { const e = eventos.find(x => x.calId === calId && x.pulsoId === pulsoId); return e ? e.id : ''; },
    crear: (calId, e) => {
      cal.llamadas.push('crear');
      if (cal.falla) throw new Error('Google no responde');
      const ev = Object.assign({ id: 'ev' + (eventos.length + 1), calId }, e);
      eventos.push(ev);
      return ev.id;
    },
    borrar: (calId, id) => {
      cal.llamadas.push('borrar');
      if (cal.falla) throw new Error('Google no responde');
      const i = eventos.findIndex(x => x.calId === calId && x.id === id);
      if (i >= 0) eventos.splice(i, 1);
    },
  };
  return cal;
}

test('al reservar solo queda pendiente (no se llama a Google); la vuelta lo escribe en el calendario del profe', () => {
  const d = entorno(), cal = calendario();
  const id = reservar(d, {}).data.id;
  assert.equal(fila(d, id).google_estado, 'pendiente');
  assert.deepEqual(cal.llamadas, []);
  assert.deepEqual(L.agendaGoogleSincronizar(d, cal), { filas: 1, errores: 0 });
  assert.equal(cal.eventos.length, 1);
  const e = cal.eventos[0];
  assert.equal(e.calId, 'cal-javi');
  assert.equal(e.titulo, 'Ana Paz - Reevaluación (Lago Puelo)');
  assert.equal(e.lugar, 'MOVE - Lago Puelo');
  assert.equal(e.desde, '2026-11-30T09:00:00-03:00');
  assert.equal(e.hasta, '2026-11-30T09:45:00-03:00');      // la reevaluación ocupa 45 minutos
  assert.equal(e.pulsoId, id);
  const f = fila(d, id);
  assert.deepEqual([f.google_estado, f.google_evento, f.google_calendario, f.google_error], ['ok', e.id, 'cal-javi', '']);
});

test('la evaluación de ingreso se llama «Evaluación inicial», con la nota y sin datos de más', () => {
  const d = entorno(), cal = calendario();
  reservar(d, { tipo: 'ingreso', hora: '12:00', telefono: '2944 123456', nota: 'Viene con dolor de rodilla' });
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(cal.eventos[0].titulo, 'Ana Paz - Evaluación inicial (Lago Puelo)');
  assert.equal(cal.eventos[0].hasta, '2026-11-30T13:00:00-03:00');      // la inicial, 1 hora
  assert.match(cal.eventos[0].descripcion, /dolor de rodilla/);
  assert.match(cal.eventos[0].descripcion, /Tel: 5492944123456/);
  assert.doesNotMatch(JSON.stringify(cal.eventos), /20111222|20555666|socio_id/);
});

test('cada profe va a su calendario, aunque el nombre del calendario se repita (Turnero Ema)', () => {
  const d = entorno(), cal = calendario();
  reservar(d, { hora: '16:00', profe_dni: AGUS.dni });
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(cal.eventos[0].calId, 'cal-agus');
  assert.equal(cal.resolver('Turnero Ema', 'LAGOPUELO'), 'cal-ema');
  assert.throws(() => cal.resolver('Turnero Ema', ''), /2/);
});

test('una segunda vuelta no duplica nada', () => {
  const d = entorno(), cal = calendario();
  reservar(d, {});
  L.agendaGoogleSincronizar(d, cal);
  assert.deepEqual(L.agendaGoogleSincronizar(d, cal), { filas: 0, errores: 0 });
  assert.equal(cal.eventos.length, 1);
});

test('si una vuelta creó el evento y no llegó a anotarlo, la siguiente lo reconoce y no lo duplica', () => {
  const d = entorno(), cal = calendario();
  const id = reservar(d, {}).data.id;
  cal.eventos.push({ id: 'ya-estaba', calId: 'cal-javi', pulsoId: id });      // se creó, pero la fila quedó pendiente
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(cal.eventos.length, 1);
  assert.equal(fila(d, id).google_evento, 'ya-estaba');
});

test('cancelar el turno borra el evento; cancelar antes de que se escriba no deja nada', () => {
  const d = entorno(), cal = calendario();
  const a = reservar(d, {}).data.id;
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(estado(d, a, 'cancelado').ok, true);
  assert.equal(fila(d, a).google_estado, 'pendiente');
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(cal.eventos.length, 0);
  assert.deepEqual([fila(d, a).google_estado, fila(d, a).google_evento], ['ok', '']);
  const b = reservar(d, { hora: '10:00', socio_id: '2', socio_nombre: 'Beto Gil' }).data.id;
  estado(d, b, 'cancelado');
  cal.llamadas.length = 0;
  L.agendaGoogleSincronizar(d, cal);
  assert.deepEqual(cal.llamadas, []);
  assert.equal(fila(d, b).google_estado, 'ok');
});

test('si cancelan mientras se está creando, el evento se borra en la vuelta siguiente', () => {
  const d = entorno(), cal = calendario();
  const id = reservar(d, {}).data.id;
  const trabajos = L.agendaGoogleTrabajos(d);
  const resultados = trabajos.map(t => L.agendaGoogleEjecutar(t, cal));      // llamadas a Google, fuera del turno
  estado(d, id, 'cancelado');                                                 // mientras tanto cancelan (aún sin evento anotado)
  L.agendaGoogleAplicar(d, resultados);
  assert.equal(fila(d, id).google_estado, 'pendiente');
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(cal.eventos.length, 0);
  assert.equal(fila(d, id).google_estado, 'ok');
});

test('si Google falla, se reintenta; a los 5 intentos queda en error y el resto sigue; después se puede arreglar', () => {
  const d = entorno(), cal = calendario();
  const a = reservar(d, {}).data.id;
  const b = reservar(d, { hora: '10:00', socio_id: '2', socio_nombre: 'Beto Gil' }).data.id;
  cal.falla = true;
  for (let i = 1; i <= 4; i++) {
    assert.deepEqual(L.agendaGoogleSincronizar(d, cal), { filas: 2, errores: 2 });
    assert.deepEqual([fila(d, a).google_estado, fila(d, a).google_intentos], ['pendiente', String(i)]);
  }
  L.agendaGoogleSincronizar(d, cal);
  assert.deepEqual([fila(d, a).google_estado, fila(d, a).google_error], ['error', 'Google no responde']);
  cal.llamadas.length = 0;
  assert.deepEqual(L.agendaGoogleSincronizar(d, cal), { filas: 0, errores: 0 });     // ya no insiste solo
  assert.deepEqual(cal.llamadas, []);
  cal.falla = false;
  fila(d, b);                                                                       // otro turno nuevo sí se escribe
  reservar(d, { hora: '11:00', socio_id: '3', socio_nombre: 'Caro Luz' });
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(cal.eventos.length, 1);
});

test('un profe sin calendario cargado queda marcado, sin reintentos', () => {
  const d = entorno(), cal = calendario();
  const id = reservar(d, { profe_dni: SIN.dni }).data.id;
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(fila(d, id).google_estado, 'sin_calendario');
  assert.match(fila(d, id).google_error, /Lucas Nuevo/);
  assert.equal(cal.eventos.length, 0);
  assert.deepEqual(L.agendaGoogleSincronizar(d, cal), { filas: 0, errores: 0 });
});

test('un calendario que no se encuentra (o hay dos) cuenta como falla, no como éxito', () => {
  const d = entorno(), cal = calendario({ cals: [{ id: 'x', nombre: 'Turnero Javi', desc: '' }, { id: 'y', nombre: 'Turnero Javi', desc: '' }] });
  const id = reservar(d, {}).data.id;
  L.agendaGoogleSincronizar(d, cal);
  assert.deepEqual([fila(d, id).google_estado, fila(d, id).google_intentos], ['pendiente', '1']);
  assert.equal(cal.eventos.length, 0);
});

test('las filas viejas (sin marca) y los turnos hecho / no vino no se tocan', () => {
  const d = entorno(), cal = calendario();
  d.repo.hojas.agenda = [{ id: 'ag-viejo', tipo: 'ingreso', sede: 'puelo', fecha: '2026-11-20', hora: '09:00', profe: 'Javier Larramendy', profe_dni: JAVI.dni, socio_nombre: 'Viejo Turno', estado: 'agendado' }];
  const id = reservar(d, {}).data.id;
  d.repo.hojas.agenda.find(f => f.id === id).estado = 'hecho';
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(cal.eventos.length, 0);
  assert.equal(d.repo.hojas.agenda.find(f => f.id === 'ag-viejo').google_estado, undefined);
  assert.equal(fila(d, id).google_estado, 'ok');
});

test('Santiago (Bariloche) tiene calendario; sus turnos agendados que nunca se enviaron salen en la próxima vuelta, los importados no', () => {
  const d = entorno();
  const cal = calendario({ cals: [{ id: 'cal-santi', nombre: 'Santiago', desc: 'Kinesiologo' }] });
  const base = { tipo: 'ingreso', sede: 'bariloche', fecha: '2026-12-17', hora: '09:30', profe: 'Santiago', socio_nombre: 'Ana Paz', estado: 'agendado' };
  d.repo.hojas.agenda = [
    Object.assign({ id: 'ag-s1', creado_por: RECE.dni, google_estado: '' }, base),
    Object.assign({ id: 'ag-s2', creado_por: 'importado', google_estado: '' }, base),
    Object.assign({ id: 'ag-s3', creado_por: RECE.dni, google_estado: '', estado: 'cancelado' }, base, { estado: 'cancelado' }),
  ];
  assert.deepEqual(L.agendaGoogleSincronizar(d, cal), { filas: 1, errores: 0 });
  assert.equal(cal.eventos.length, 1);
  assert.equal(cal.eventos[0].calId, 'cal-santi');
  assert.equal(fila(d, 'ag-s1').google_estado, 'ok');
  assert.ok(!fila(d, 'ag-s2').google_estado && !fila(d, 'ag-s3').google_estado);
});

test('la comprobación previa dice qué calendarios se encuentran y qué profes de la sede no tienen', () => {
  const d = entorno();
  const r = L.agendaGoogleProbar(d, calendario({ cals: [{ id: 'j', nombre: 'Turnero Javi', desc: '' }, { id: 'a', nombre: 'Turnero Agus', desc: '' }] }));
  const por = n => r.find(x => x.calendario === n);
  assert.equal(por('Turnero Javi').ok, true);
  assert.equal(por('Turnero Ema').ok, false);
  assert.match(r.find(x => x.profe === 'Lucas Nuevo').motivo, /sin calendario/);
  assert.equal(r.some(x => x.profe === 'Rita Sosa'), false);
});

test('las sedes con agenda se marcan para Google; las demás no', () => {
  assert.equal(L.agendaGoogleMarca('puelo'), 'pendiente');
  assert.equal(L.agendaGoogleMarca('bolson'), 'pendiente');
  assert.equal(L.agendaGoogleMarca('otra'), '');
});

test('la franja ocupada termina bien aunque pase de la hora y nunca pasa de medianoche', () => {
  assert.equal(L.agendaGoogleHasta('2026-12-04', '17:00', 45), '2026-12-04T17:45:00-03:00');
  assert.equal(L.agendaGoogleHasta('2026-12-04', '17:30', 45), '2026-12-04T18:15:00-03:00');
  assert.equal(L.agendaGoogleHasta('2026-12-04', '23:00', 60), '2026-12-04T23:59:00-03:00');
});

// Emanuel en El Bolsón (28/12/2026): «Turnero Ema» sin descripción es de solo lectura y sus evaluaciones no llegaban a Google
const EMA = usuario({ dni: '20777888', nombre: 'Emanuel Lezcano', roles: 'profe', sede: 'bolson' });
function emaBolson(extra) {
  const d = entorno();
  d.repo.hojas.agenda = [Object.assign({ id: 'ag-e1', tipo: 'ingreso', sede: 'bolson', fecha: LUNES, hora: '21:00', profe: EMA.nombre, profe_dni: EMA.dni,
    socio_nombre: 'Ana Paz', estado: 'agendado', creado_por: RECE.dni, creado: '2026-12-26', google_estado: 'pendiente' }, extra)];
  const cal = calendario(), crear = cal.crear;
  cal.crear = (calId, e) => { if (calId === 'cal-otro') throw new Error('Acción no permitida'); return crear(calId, e); };
  return { d, cal };
}

test('si el calendario de Bolsón no deja escribir, la evaluación va al de Lago Puelo', () => {
  const { d, cal } = emaBolson();
  assert.deepEqual(L.agendaGoogleSincronizar(d, cal), { filas: 1, errores: 0 });
  assert.equal(cal.eventos[0].calId, 'cal-ema');
  assert.equal(cal.eventos[0].titulo, 'Ana Paz - Evaluación inicial (El Bolsón)');
  assert.deepEqual([fila(d, 'ag-e1').google_estado, fila(d, 'ag-e1').google_calendario], ['ok', 'cal-ema']);
});

test('las que ya habían quedado en error se vuelven a probar solas; las pasadas y canceladas no', () => {
  const error = { google_estado: 'error', google_intentos: '5', google_error: 'Acción no permitida' };
  const { d, cal } = emaBolson(error);
  d.repo.hojas.agenda.push(Object.assign({}, d.repo.hojas.agenda[0], { id: 'ag-viejo', fecha: '2026-11-20' }),
    Object.assign({}, d.repo.hojas.agenda[0], { id: 'ag-cancel', estado: 'cancelado' }));
  assert.deepEqual(L.agendaGoogleSincronizar(d, cal), { filas: 1, errores: 0 });
  assert.deepEqual([cal.eventos.length, fila(d, 'ag-e1').google_estado, fila(d, 'ag-e1').google_error], [1, 'ok', '']);
});

test('lo que sigue en error espera una hora antes de reintentar', () => {
  const d = entorno(), cal = calendario();
  const id = reservar(d, {}).data.id;
  cal.falla = true;
  for (let i = 0; i < 5; i++) L.agendaGoogleSincronizar(d, cal);
  assert.equal(L.agendaGoogleTrabajos(d).length, 0);
  const antes = d.ahora();
  d.ahora = () => antes + 3600 * 1000;
  cal.falla = false;
  L.agendaGoogleSincronizar(d, cal);
  assert.equal(fila(d, id).google_estado, 'ok');
});

test('el control no pide mover la evaluación de Bolsón que PulsoMOVE puso en el calendario de Lago Puelo', () => {
  const { d, cal } = emaBolson();
  L.agendaGoogleSincronizar(d, cal);
  const e = cal.eventos[0];
  const leido = [{ sede: 'puelo', profe: EMA.nombre, calId: 'cal-ema', eventos: [{ id: e.id, titulo: e.titulo, fecha: LUNES, hora: '21:00', creado: '2026-12-26' }] }];
  assert.deepEqual(L.agendaControlHallazgos(d, leido).filter(h => h.clave.indexOf('otra_sede') === 0), []);
});
