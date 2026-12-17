const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const JAVI = usuario({ dni: '20111222', nombre: 'Javier Larramendy', roles: 'profe', sede: 'puelo' });
const AGUS = usuario({ dni: '20333444', nombre: 'Agustina Ostarriecht', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' });
const LUNES = '2026-11-30', MARTES = '2026-12-01';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [JAVI, AGUS, RECE] }), hoy: '2026-11-27', ahora: Date.parse('2026-11-27T15:00:00Z') });
  d.repo.hojas.profe_horarios = [
    { profe: 'Javier Larramendy', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' },
    { profe: 'Agustina Ostarriecht', sede: 'puelo', dias: '0-4', desde: '15:00', hasta: '22:00' },
  ];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const reservar = (d, extra) => pedir(d, RECE.dni, Object.assign({ accion: 'agenda_guardar', fecha: LUNES, sede: 'puelo', tipo: 'ingreso', hora: '09:00', profe_dni: JAVI.dni, socio_nombre: 'Eva Mar', telefono: '2944 123456', nota: 'viene de Hyrox' }, extra)).data.id;
const mover = (d, id, extra, dni) => pedir(d, dni || RECE.dni, Object.assign({ accion: 'agenda_reprogramar', id, fecha: MARTES, hora: '16:00', profe_dni: AGUS.dni }, extra));
const fila = (d, id) => d.repo.hojas.agenda.find(f => f.id === id);      // la fila misma, para poder cambiarla

test('reprogramar pasa los datos al turno nuevo y cancela el viejo', () => {
  const d = entorno(), id = reservar(d);
  const r = mover(d, id);
  assert.equal(r.ok, true);
  const n = fila(d, r.data.id);
  assert.deepEqual([n.fecha, n.hora, n.profe, n.socio_nombre, n.telefono, n.nota, n.tipo, n.estado, n.google_estado],
    [MARTES, '16:00', 'Agustina Ostarriecht', 'Eva Mar', fila(d, id).telefono, 'viene de Hyrox', 'ingreso', 'agendado', 'pendiente']);
  assert.equal(fila(d, id).estado, 'cancelado');
});

test('el turno viejo con evento de Google queda para borrarlo', () => {
  const d = entorno(), id = reservar(d);
  Object.assign(fila(d, id), { google_estado: 'ok', google_evento: 'ev1' });
  mover(d, id);
  assert.equal(fila(d, id).google_estado, 'pendiente');
});

test('si faltó, el viejo sigue como «no vino»', () => {
  const d = entorno(), id = reservar(d);
  fila(d, id).estado = 'no_vino';
  assert.equal(mover(d, id).ok, true);
  assert.equal(fila(d, id).estado, 'no_vino');
  assert.equal(mover(d, id, { hora: '17:00' }).error, 'turno_mismo_dia');      // no se duplica el mismo día
});

test('se puede mover solo de hora el mismo día, y no se puede sin cambiar nada', () => {
  const d = entorno(), id = reservar(d);
  assert.equal(mover(d, id, { fecha: LUNES, hora: '09:00', profe_dni: JAVI.dni }).error, 'datos_invalidos');
  assert.equal(mover(d, id, { fecha: LUNES, hora: '10:00', profe_dni: JAVI.dni }).ok, true);
});

test('hora ocupada, turno hecho o cancelado y profe no pueden', () => {
  const d = entorno(), id = reservar(d);
  reservar(d, { fecha: MARTES, hora: '16:00', profe_dni: AGUS.dni, socio_nombre: 'Otro Socio' });
  assert.equal(mover(d, id).error, 'sin_lugar');
  assert.equal(mover(d, id, { hora: '17:00' }, JAVI.dni).error, 'prohibido');
  assert.equal(fila(d, id).estado, 'agendado');      // si falla, no se toca nada
  fila(d, id).estado = 'hecho';
  assert.equal(mover(d, id, { hora: '17:00' }).error, 'datos_invalidos');
});

test('un socio que ya figura dos veces (traído de Google) igual se puede mover', () => {
  const d = entorno(), id = reservar(d);
  d.repo.hojas.agenda.push(Object.assign({}, fila(d, id), { id: 'ag-imp-x', fecha: MARTES, hora: '17:00' }));
  assert.equal(mover(d, id).ok, true);
});
