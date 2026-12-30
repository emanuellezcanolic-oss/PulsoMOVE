// Fallas encontradas en la auditoría del 30/11/2026
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');
const { crearCliente } = require('../web/api.js');

const PROFE = usuario({ dni: '20111222', nombre: 'Javier Luna', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' });
const AFUERA = usuario({ dni: '20999000', nombre: 'Belen Rios', roles: 'coordinador,profe', sede: 'bolson' });

function entorno(hoy, hora) {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [PROFE, RECE, AFUERA] }), hoy: hoy, ahora: Date.parse(hoy + 'T' + (hora || '12:00') + ':00Z') });
  d.repo.hojas.lectura = [{ dni: AFUERA.dni, activa: 'true', todas: 'true' }];      // como Belén: todas las sedes
  d.repo.hojas.profe_horarios = [{ profe: 'Javier Luna', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const dia = (d, fecha) => pedir(d, RECE.dni, { accion: 'agenda_dia', fecha, sede: 'puelo', tipo: 'reevaluacion' }).data;

test('el 8 de diciembre no se agendan evaluaciones', () => {
  const d = entorno('2026-12-01');
  assert.equal(dia(d, '2026-12-08').profes.filter(p => p.nombre !== 'Daniel El Khazen').length, 0);
  assert.equal(dia(d, '2026-12-09').profes.filter(p => p.nombre !== 'Daniel El Khazen').length, 1);
});

test('hoy no se ofrecen las horas que ya pasaron', () => {
  const horas = dia(entorno('2026-12-01', '14:20'), '2026-12-01').profes[0].horas.map(h => h.hora);   // 11:20 en Argentina
  assert.deepEqual(horas, ['12:00', '13:00', '14:00']);
});

test('«hecho» no se marca antes de la fecha y se puede deshacer', () => {
  const d = entorno('2026-12-01');
  const id = pedir(d, RECE.dni, { accion: 'agenda_guardar', fecha: '2026-12-02', sede: 'puelo', tipo: 'ingreso', hora: '09:00', profe_dni: PROFE.dni, socio_id: '1', socio_nombre: 'Ana Paz', telefono: '2944 123456' }).data.id;
  const estado = e => pedir(d, RECE.dni, { accion: 'agenda_estado', id, estado: e });
  assert.equal(estado('hecho').error, 'datos_invalidos');
  assert.equal(estado('agendado').error, 'datos_invalidos');
  d.repo.hojas.agenda[0].fecha = '2026-12-01';
  assert.equal(estado('hecho').ok, true);
  assert.equal(estado('agendado').ok, true);
});

test('coordinador que es profe de otra sede abre las horas para evaluar', () => {
  // desde el 02/12 Bolsón también tiene agenda: sin pedir sede abre la suya, y pidiendo Puelo ve a su profe
  const r = pedir(entorno('2026-12-01'), AFUERA.dni, { accion: 'agenda_franjas_ver', sede: 'puelo' });
  assert.equal(r.ok, true);
  assert.equal(r.data.profe_dni, PROFE.dni);
});

test('lo que quedó sin enviar no sale con la sesión de otra persona', async () => {
  const m = {};
  const almacen = { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
  let conexion = false;
  const enviados = [];
  const fetch = async (u, o) => { if (!conexion) throw new TypeError('sin red'); enviados.push(JSON.parse(o.body)); return { json: async () => ({ ok: true, data: {} }) }; };
  const c = crearCliente({ url: 'u', fetch, almacen });
  c.guardarSesion({ token: 'a', nombre: 'Ana', roles: ['recepcion'] });
  await c.marcar({ tarea_id: '1' });
  c.guardarSesion({ token: 'b', nombre: 'Rita', roles: ['recepcion'] });
  conexion = true;
  assert.equal(c.pendientesDeEnvio(), 0);
  await c.enviarCola();
  assert.equal(enviados.length, 0);
  c.guardarSesion({ token: 'a', nombre: 'Ana', roles: ['recepcion'] });
  await c.enviarCola();
  assert.equal(enviados.length, 1);
});
