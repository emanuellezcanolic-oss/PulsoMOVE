// Cada pantalla pide solo su parte (Emanuel, 30/12/2026: «Mis planes» y «Planes y llegadas» tardaban porque se armaba todo).
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const JEFE = usuario({ dni: '20999000', nombre: 'Jefe Profe', sede: 'bolson', roles: 'admin,profe' });
const tarea = { id: 'pp-1', fecha: '2026-12-30', sede: 'bolson', profe: JEFE.nombre, profe_dni: JEFE.dni, socio_id: '1', socio_nombre: 'Socia Uno', tipo: 'Renovar plan', accion: 'Renovarlo', vence: '2026-12-31', alta: '' };

function pedir(extra) {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [JEFE] }), hoy: '2026-12-30', ahora: Date.parse('2026-12-30T15:00:00Z') });
  L.manejar({ accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: '2026-12-30', tareas: [tarea] }, d);
  const token = L.manejar({ accion: 'login', dni: JEFE.dni, pin: '4831' }, d).data.token;
  return L.manejar(Object.assign({ accion: 'profe_tareas', token }, extra), d).data;
}

test('sin parte viene todo, como antes', () => {
  const r = pedir({});
  assert.ok(r.mio && r.equipo && r.agenda);
});

test('«Mis planes» pide lo suyo: no se arma el equipo ni la agenda', () => {
  const r = pedir({ parte: 'mio' });
  assert.ok(r.mio);
  assert.equal(r.equipo, undefined);
  assert.equal(r.agenda, undefined);
});

test('«Planes y llegadas» pide el equipo: no se arma lo propio', () => {
  const r = pedir({ parte: 'equipo', sede: 'bolson' });
  assert.equal(r.mio, undefined);
  assert.deepEqual(r.equipo.map(p => p.profe), ['Jefe Profe']);
  assert.ok(r.agenda && r.tareas_mes);
});

test('Horarios, sábados y vacaciones piden solo la agenda', () => {
  const r = pedir({ parte: 'agenda', sede: 'bolson' });
  assert.equal(r.mio, undefined);
  assert.equal(r.equipo, undefined);
  assert.ok(r.agenda && r.agenda.horarios && r.agenda.profes);
});

test('quien no es coordinación ni profe sigue sin poder', () => {
  const RECE = usuario({ dni: '20111000', nombre: 'Rece', sede: 'bolson', roles: 'recepcion' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [RECE] }), hoy: '2026-12-30', ahora: Date.parse('2026-12-30T15:00:00Z') });
  const token = L.manejar({ accion: 'login', dni: RECE.dni, pin: '4831' }, d).data.token;
  for (const parte of ['', 'mio', 'equipo', 'agenda']) assert.equal(L.manejar({ accion: 'profe_tareas', token, parte }, d).error, 'prohibido');
});
