// Que a recepción nunca le falten tareas (30/11/2026)
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const RECE = Object.assign(usuario({ dni: '20000001', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '10:00' });

test('completa hasta la meta con socios que se fueron, sin repetir ni molestar a contactados', () => {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [RECE] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  const fila = (id, condicion_auto, vence) => ({ socio_id: String(id), nombre: 'Socio ' + 'abcdefghijklmnopqrstuvwxyz'[id], sede: 'puelo', condicion_auto, vence });
  d.repo.hojas.profe_planilla = [fila(1, 'ACTIVO', '2026-12-20'), fila(2, 'BAJA', '2026-11-20'), fila(3, 'BAJA', '2026-09-01'), fila(4, 'BAJA', '2026-08-01')];
  d.repo.hojas.registro = [{ ts: '2026-11-20T15:00:00Z', socio_id: '4', dni: RECE.dni }];
  const token = L.manejar({ accion: 'login', dni: RECE.dni, pin: '4831' }, d).data.token;
  const completar = () => L.manejar({ accion: 'completar_dia', token }, d).data.nuevas;
  assert.equal(completar(), 1);                       // solo el 3: el 2 se fue hace poco y al 4 ya lo contactaron
  assert.equal(d.repo.hojas.tareas[0].socio_id, 'antiguo-3');
  assert.equal(completar(), 0);
});
