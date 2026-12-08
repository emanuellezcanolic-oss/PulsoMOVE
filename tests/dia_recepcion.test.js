// «El día de cada una»: lo que recepción dejó registrado en un día. Datos inventados.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const ADMIN = usuario({ dni: '40000001', nombre: 'Admin Prueba', roles: 'admin', sede: 'bolson' });
const REC = usuario({ dni: '40000002', nombre: 'Rita Prueba', roles: 'recepcion', sede: 'puelo' });
const DIA = '2026-12-04';
const ts = h => DIA + 'T' + h + ':00.000Z';      // UTC: 13:00Z son las 10:00 en Argentina

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ADMIN, REC] }), hoy: '2026-12-08', ahora: Date.parse('2026-12-08T15:00:00Z') });
  Object.assign(d.repo.hojas, {
    tareas: [{ asignado_dni: REC.dni, tipo: 'Apertura del turno', fecha: DIA, estado: 'hecha', hecha_en: ts('11:10') }, { asignado_dni: REC.dni, tipo: 'Cierre del turno', fecha: DIA, estado: 'cerrada', hecha_en: '' }],
    registro: [{ ts: ts('13:00'), dni: REC.dni, tipo: 'Le vence el plan esta semana', canal: 'AU', resultado: 'RESERVA', socio_nombre: 'Ana Inventada', segundos: '90' },
      { ts: ts('13:05'), dni: REC.dni, tipo: 'Le vence el plan esta semana', canal: 'MP', resultado: 'VERIFICADO EN MOVE', socio_nombre: 'No cuenta' }],
    actividad: [{ ts: ts('14:00'), dni: REC.dni, tipo: 'consulta', nombre: 'Beto Inventado' }, { ts: ts('14:30'), dni: REC.dni, tipo: 'mensaje', nombre: '' }],
    agenda: [{ creado: ts('17:00'), creado_por: REC.dni, tipo: 'ingreso', fecha: '2026-12-10', hora: '09:00', profe: 'Profe', socio_nombre: 'Caro Inventada' }],
    ventas: [{ fecha: DIA, sede: 'puelo', dni: REC.dni, planes: '4', nuevos: '1', renovaciones: '3', mostrador: '2' }],
    liq_qr: [{ dni: REC.dni, fecha: DIA, entrada: '08:00', salida: '15:00' }],
  });
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);

test('junta tareas, mensajes, calendario, caja, apertura y huecos del día', () => {
  const r = pedir(entorno(), ADMIN.dni, { accion: 'dia_recepcion', fecha: DIA });
  assert.ok(r.ok, JSON.stringify(r));
  const p = r.data.personas[0];
  assert.deepEqual(p.apertura, { estado: 'hecha', hora: '08:10' });
  assert.equal(p.cierre.estado, 'falta');
  assert.equal(p.n.mensajes, 2);
  assert.equal(p.n.audios, 1);
  assert.equal(p.n.consultas, 1);
  assert.equal(p.n.reservaron, 1);
  assert.equal(p.n.agendados, 1);
  assert.deepEqual(p.caja, { planes: 4, nuevos: 1, renovaciones: 3, mostrador: 2 });
  assert.deepEqual(p.acciones.map(a => a.hora), ['10:00', '11:00', '11:30', '14:00']);
  assert.ok(p.huecos.some(h => h.desde === '08:00' && h.hasta === '10:00'));
  assert.equal(r.data.sedes[0].renovaciones, 3);
});

test('recepción no ve el panel del día', () => {
  assert.equal(pedir(entorno(), REC.dni, { accion: 'dia_recepcion', fecha: DIA }).error, 'prohibido');
});
