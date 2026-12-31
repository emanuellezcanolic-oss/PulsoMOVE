// REGLA FIJA DE EMANUEL (30/12/2026). No cambiar ni borrar estas pruebas sin que él lo pida:
// cada profe es de su sede, y hacerle planes a un profe de otra sede no lo mueve.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const HUGO = usuario({ dni: '20111222', nombre: 'Hugo Barilo', sede: 'bariloche', roles: 'profe' });
const ENZO = usuario({ dni: '20333444', nombre: 'Enzo Bolsón', sede: 'bolson', roles: 'profe' });
const BELEN = usuario({ dni: '20777888', nombre: 'Belén Bolsón', sede: 'bolson', roles: 'coordinador,profe' });
const ADMIN = usuario({ dni: '20555666', nombre: 'Jefe', sede: 'bolson', roles: 'admin' });
const tarea = (id, sede, p, socio) => ({ id, fecha: '2026-12-30', sede, profe: p.nombre, profe_dni: p.dni, socio_id: id, socio_nombre: socio, tipo: 'Renovar plan', accion: 'Renovarlo', vence: '2026-12-31', alta: '' });

test('en una sede van solo los profes que trabajan ahí; los socios con profe de otra sede se listan aparte', () => {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [HUGO, ENZO, ADMIN] }), hoy: '2026-12-30', ahora: Date.parse('2026-12-30T15:00:00Z') });
  L.manejar({ accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: '2026-12-30', tareas: [
    tarea('pp-1', 'bolson', ENZO, 'Socia Uno'), tarea('pp-2', 'bolson', HUGO, 'Socio Mal Cargado'), tarea('pp-3', 'bariloche', HUGO, 'Socio Barilo')] }, d);
  const token = L.manejar({ accion: 'login', dni: ADMIN.dni, pin: '4831' }, d).data.token;
  const bolson = L.manejar({ accion: 'profe_tareas', token, sede: 'bolson' }, d).data;
  assert.deepEqual(bolson.equipo.map(p => p.profe), ['Enzo Bolsón']);
  assert.deepEqual(bolson.de_otra_sede, [{ profe: 'Hugo Barilo', socios: ['Socio Mal Cargado'] }]);
  const barilo = L.manejar({ accion: 'profe_tareas', token, sede: 'bariloche' }, d).data;
  assert.deepEqual(barilo.equipo.map(p => p.profe), ['Hugo Barilo']);
  assert.deepEqual(barilo.de_otra_sede, []);
});

test('hacerle un plan a un socio de un profe de otra sede no mueve a nadie de sede', () => {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [HUGO, BELEN, ADMIN] }), hoy: '2026-12-30', ahora: Date.parse('2026-12-30T15:00:00Z') });
  L.manejar({ accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: '2026-12-30', tareas: [
    tarea('pp-1', 'bariloche', HUGO, 'Socio Barilo'), tarea('pp-2', 'bolson', BELEN, 'Socia Bolsón')] }, d);
  const r = L.manejar({ accion: 'cargar_profe_planes_hechos', clave: PROPS.CLAVE_CARGA, hoy: '2026-12-30', filas: [
    { socio_id: 'pp-9', socio_nombre: 'Socio de Hugo', sede: 'bariloche', profe: BELEN.nombre, profe_dni: BELEN.dni, fecha: '2026-12-30', ts: '2026-12-30T14:00:00Z' }] }, d);
  assert.equal(r.data.anotados, 1);
  const token = L.manejar({ accion: 'login', dni: ADMIN.dni, pin: '4831' }, d).data.token;
  const ver = sede => L.manejar({ accion: 'profe_tareas', token, sede }, d).data.equipo.map(p => p.profe);
  assert.deepEqual(ver('bariloche'), ['Hugo Barilo']);
  assert.deepEqual(ver('bolson'), ['Belén Bolsón']);
});

test('solo Emanuel (admin y profe) trabaja en dos sedes: un horario cargado a otro profe en otra sede no lo suma ahí', () => {
  const JEFE = usuario({ dni: '20999000', nombre: 'Jefe Profe', sede: 'bolson', roles: 'admin,profe' });
  const horario = (p, sede) => ({ profe: p.nombre, sede, dias: '1-5', desde: '09:00', hasta: '13:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [HUGO, JEFE], profe_horarios: [horario(HUGO, 'bolson'), horario(JEFE, 'puelo')] }), hoy: '2026-12-30', ahora: Date.parse('2026-12-30T15:00:00Z') });
  L.manejar({ accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: '2026-12-30', tareas: [
    tarea('pp-1', 'bolson', HUGO, 'Socio Uno'), tarea('pp-2', 'bolson', JEFE, 'Socia Dos'), tarea('pp-3', 'puelo', JEFE, 'Socio Tres'), tarea('pp-4', 'bariloche', HUGO, 'Socio Barilo')] }, d);
  const token = L.manejar({ accion: 'login', dni: JEFE.dni, pin: '4831' }, d).data.token;
  const ver = sede => L.manejar({ accion: 'profe_tareas', token, sede }, d).data.equipo.map(p => p.profe);
  assert.deepEqual(ver('bolson'), ['Jefe Profe']);
  assert.deepEqual(ver('puelo'), ['Jefe Profe']);
  assert.deepEqual(ver('bariloche'), ['Hugo Barilo']);
});

test('una respuesta que llega tarde no pisa la sede que se está mirando', () => {
  const web = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'web', 'app.js'), 'utf8');
  assert.match(web, /if \(pedido !== grupo\(E\.vista\)\) return;\s+E\.planes = datos;/);
});
