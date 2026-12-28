const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

const L = cargar();
const HOY = '2026-12-22';   // martes

function deps(tablas) {
  return { hoy: () => HOY, repo: { leer: n => (tablas[n] || []).map(x => Object.assign({}, x)), escribir: (n, f) => { tablas[n] = f; } } };
}

function calFalso() {
  const eventos = {};
  let n = 0;
  return {
    eventos: eventos,
    resolver: nombre => 'cal-' + nombre,
    buscar: () => '',
    crear: (calId, e) => { const id = 'ev' + (++n); eventos[id] = Object.assign({ calId: calId }, e); return id; },
    borrar: (calId, id) => { delete eventos[id]; },
  };
}

const cubre = (profe, dni, extra) => Object.assign({ profe: profe, profe_dni: dni, desde: '2026-12-23', hasta: '2026-12-25', hora_desde: '', hora_hasta: '', dias: [] }, extra || {});
function tablas(cubren) {
  return {
    profe_horarios: [{ profe: 'Javier Larramendy', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }],
    profe_feriados: [{ fecha: '2026-12-25', se_trabaja: 'no' }],
    profe_ausencias: [{ id: 'au-1', profe: 'Javier Larramendy', profe_dni: '1', desde: '2026-12-23', hasta: '2026-12-25', cubren: JSON.stringify(cubren) }],
  };
}

test('la cobertura va al calendario del que cubre; Daniel usa el suyo aunque cubra en otra sede; feriado cerrado no', () => {
  const t = tablas([cubre('Daniel El Khazen', '2'), cubre('Emanuel Lezcano', '3', { hora_desde: '07:00', hora_hasta: '13:00', hasta: '2026-12-23' })]);
  const d = deps(t), cal = calFalso();
  L.coberturaGoogleSincronizar(d, cal);
  const ev = Object.values(cal.eventos).filter(e => !e.diaCompleto).map(e => [e.calId, e.desde.slice(0, 16), e.hasta.slice(11, 16)]).sort();
  assert.deepEqual(ev, [['cal-Turnero Ema', '2026-12-23T07:00', '13:00'], ['cal-moveelbolson@gmail.com', '2026-12-23T08:00', '15:00'], ['cal-moveelbolson@gmail.com', '2026-12-24T08:00', '15:00']]);
  assert.match(Object.values(cal.eventos).find(e => !e.diaCompleto).titulo, /^Cobertura: .* cubre a Javier Larramendy \(Lago Puelo\)/);
  assert.equal(L.coberturaGoogleSincronizar(d, cal).filas, 0);          // no se repite
});

test('si se quita la cobertura, se borra del calendario', () => {
  const t = tablas([cubre('Daniel El Khazen', '2')]);
  const d = deps(t), cal = calFalso();
  L.coberturaGoogleSincronizar(d, cal);
  t.profe_ausencias = [];
  L.coberturaGoogleSincronizar(d, cal);
  assert.deepEqual(Object.keys(cal.eventos), []);
  assert.deepEqual(t.cobertura_google, []);
});

test('Daniel puede cubrir sin ser profe; recepción no', () => {
  const u = (nombre, roles) => ({ nombre: nombre, dni: nombre, sede: 'bolson', roles: roles, activo: 'true' });
  const lista = L.reemplazosPosibles([u('Daniel', 'admin'), u('Lucía', 'recepcion,coordinador,admin'), u('Javi', 'coordinador,profe')]).map(x => x.nombre);
  assert.deepEqual(Array.from(lista), ['Daniel', 'Javi']);
});

test('las vacaciones van al calendario del que no está, de día completo, y se borran si se quitan', () => {
  const t = tablas([]);
  t.profe_ausencias[0].tipo = 'vacaciones';
  t.agenda_bloqueos = [{ id: 'bl-1', profe: 'Javier Larramendy', desde: '2026-12-24', hasta: '2026-12-24' },
    { id: 'bl-2', profe: 'Daniel El Khazen', desde: '2026-12-28', hasta: '2026-12-29' }];
  const d = deps(t), cal = calFalso();
  L.coberturaGoogleSincronizar(d, cal);
  const ev = Object.values(cal.eventos).map(e => [e.calId, e.titulo, e.desde, e.hasta, e.diaCompleto]).sort();
  assert.deepEqual(ev, [['cal-Turnero Javi', 'Vacaciones: Javier Larramendy', '2026-12-23', '2026-12-25', true],
    ['cal-moveelbolson@gmail.com', 'No disponible: Daniel El Khazen', '2026-12-28', '2026-12-29', true]]);
  t.profe_ausencias = []; t.agenda_bloqueos = [];
  L.coberturaGoogleSincronizar(d, cal);
  assert.deepEqual(Object.keys(cal.eventos), []);
});

test('un calendario sin permiso se reintenta recién a la hora y no frena a los demás', () => {
  const t = tablas([cubre('Daniel El Khazen', '2')]);
  let ahora = 10000000;
  const d = Object.assign(deps(t), { ahora: () => ahora }), cal = calFalso();
  cal.resolver = nombre => { if (/moveelbolson/.test(nombre)) throw new Error('sin permiso'); return 'cal-' + nombre; };
  assert.equal(L.coberturaGoogleSincronizar(d, cal).errores, 2);
  assert.equal(Object.keys(cal.eventos).length, 1);          // las vacaciones de Javi salieron igual
  assert.equal(L.coberturaGoogleSincronizar(d, cal).errores, 0);
  ahora += 3600 * 1000;
  assert.equal(L.coberturaGoogleSincronizar(d, cal).errores, 2);
});

test('Daniel: se le cargan vacaciones y la app le avisa a quién cubre, cuándo y dónde', () => {
  const t = tablas([cubre('Daniel El Khazen', '2', { hora_desde: '08:00', hora_hasta: '09:00' })]);
  t.usuarios = [{ nombre: 'Daniel El Khazen', dni: '2', sede: 'bolson', roles: 'admin', activo: 'true' }, { nombre: 'Javier Larramendy', dni: '1', sede: 'puelo', roles: 'profe', activo: 'true' }];
  const d = deps(t);
  const avisos = L.avisosCubrirDe(t.usuarios[0], t.usuarios, d, HOY);
  assert.equal(avisos.length, 1);
  assert.deepEqual([avisos[0].profe, avisos[0].sede, avisos[0].hora_desde, avisos[0].hora_hasta], ['Javier Larramendy', 'puelo', '08:00', '09:00']);
  assert.deepEqual(Array.from(L.direccionDelEquipo(t.usuarios).map(x => x.nombre)), ['Daniel El Khazen']);
});

test('si el calendario de Bolsón no deja escribir, la cobertura de Emanuel va al de Lago Puelo, en su horario', () => {
  const t = tablas([cubre('Emanuel Lezcano', '3', { hora_desde: '16:00', hora_hasta: '22:00', hasta: '2026-12-23' })]);
  t.profe_horarios = [{ profe: 'Javier Larramendy', sede: 'bolson', dias: '0-4', desde: '13:30', hasta: '20:00' }];
  const d = deps(t), cal = calFalso(), crear = cal.crear;
  cal.resolver = (nombre, desc) => 'cal-' + nombre + desc;
  cal.crear = (calId, e) => { if (calId === 'cal-Turnero Ema-') throw new Error('sin permiso'); return crear(calId, e); };
  L.coberturaGoogleSincronizar(d, cal);
  const ev = Object.values(cal.eventos).filter(e => !e.diaCompleto);
  assert.deepEqual(ev.map(e => [e.calId, e.desde.slice(11, 16), e.hasta.slice(11, 16)]), [['cal-Turnero EmaLAGOPUELO', '16:00', '22:00']]);
});

test('los sábados de turno van al calendario de cada uno de 9 a 13; no de vacaciones ni con el gimnasio cerrado', () => {
  const t = tablas([]);
  t.profe_ausencias = [{ id: 'au-9', profe: 'Agustina Ostarriecht', profe_dni: '4', desde: '2027-01-09', hasta: '2027-01-09', cubren: '[]' }];
  t.profe_sabados = [{ fecha: '2026-12-26', sede: 'puelo', profe: 'Javier Larramendy', profe_dni: '1' },
    { fecha: '2027-01-09', sede: 'puelo', profe: 'Agustina Ostarriecht', profe_dni: '4' },
    { fecha: '2027-01-16', sede: 'puelo', profe: 'Javier Larramendy', profe_dni: '1' }];
  t.profe_feriados = [{ fecha: '2027-01-16', se_trabaja: 'no' }];
  const d = deps(t), cal = calFalso();
  L.coberturaGoogleSincronizar(d, cal);
  const ev = Object.values(cal.eventos).filter(e => !e.diaCompleto);
  assert.deepEqual(ev.map(e => [e.calId, e.desde.slice(0, 16), e.hasta.slice(11, 16)]), [['cal-Turnero Javi', '2026-12-26T09:00', '13:00']]);
  assert.match(ev[0].titulo, /^Sábado de turno: Javier/);
  assert.ok(L.CONTROL_NO_PACIENTE ? L.CONTROL_NO_PACIENTE.test(ev[0].titulo) : true);
});


test('regla 28/12: vacaciones y coberturas cargadas con meses de anticipación también van a Google', () => {
  const t = tablas([cubre('Daniel El Khazen', '2', { desde: '2027-02-15', hasta: '2027-02-16' })]);
  Object.assign(t.profe_ausencias[0], { tipo: 'vacaciones', desde: '2027-02-15', hasta: '2027-02-16' });
  const d = deps(t), cal = calFalso();
  L.coberturaGoogleSincronizar(d, cal);
  const titulos = Object.values(cal.eventos).map(e => e.titulo);
  assert.equal(titulos.filter(x => /^Vacaciones: /.test(x)).length, 1);
  assert.equal(titulos.filter(x => /^Cobertura: /.test(x)).length, 2);
});
