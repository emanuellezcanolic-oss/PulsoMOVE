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
  const ev = Object.values(cal.eventos).map(e => [e.calId, e.desde.slice(0, 16), e.hasta.slice(11, 16)]).sort();
  assert.deepEqual(ev, [['cal-Pacientes Nutri', '2026-12-23T08:00', '15:00'], ['cal-Pacientes Nutri', '2026-12-24T08:00', '15:00'], ['cal-Turnero Ema', '2026-12-23T07:00', '13:00']]);
  assert.match(Object.values(cal.eventos)[0].titulo, /^Cobertura: .* cubre a Javier Larramendy \(Lago Puelo\)/);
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
