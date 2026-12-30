const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const HUGO = usuario({ dni: '20111222', nombre: 'Hugo Barilo', sede: 'bariloche', roles: 'profe' });
const ENZO = usuario({ dni: '20333444', nombre: 'Enzo Bolsón', sede: 'bolson', roles: 'profe' });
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
