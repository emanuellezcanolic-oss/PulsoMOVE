const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const SALE = usuario({ dni: '20111222', nombre: 'Estanislao Prueba', roles: 'recepcion', sede: 'bolson', turno: 'tarde' });
const ENTRA = Object.assign(usuario({ dni: '20333444', nombre: 'Giselle Prueba', roles: 'recepcion', sede: 'bolson', turno: 'tarde' }), { activo: 'false' });
const ADMIN = usuario({ dni: '20555666', nombre: 'Admin Uno', roles: 'admin', sede: 'bolson' });

test('relevo de recepción: desde la fecha entra la nueva, sale quien se va, sus pendientes pasan y su liquidación del mes no se pierde', () => {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [SALE, ENTRA, ADMIN].map(u => Object.assign({}, u)) }), hoy: '2026-12-18', ahora: Date.parse('2026-12-18T15:00:00Z') });
  const tarea = (id, estado) => ({ id: id, fecha: '2026-12-18', sede: 'bolson', socio_id: id, socio_nombre: 'Socio ' + id, tipo: 'Felicitar por la constancia', asignado_dni: SALE.dni, estado: estado, hecha_en: '' });
  d.repo.hojas.tareas = [tarea('a', 'pendiente'), tarea('b', 'hecha')];
  const cargar = fecha => L.manejar({ accion: 'cargar_tareas', clave: 'clave-prueba', fecha: fecha, tareas: [] }, d);
  const activos = () => d.repo.leer('usuarios').map(u => String(u.activo));

  assert.equal(cargar('2026-12-18').ok, true);                     // viernes: todavía trabaja
  assert.deepEqual(activos(), ['true', 'false', 'true']);
  assert.equal(d.repo.leer('tareas').find(t => t.id === 'a').asignado_dni, SALE.dni);

  assert.equal(cargar('2026-12-19').ok, true);
  assert.deepEqual(activos(), ['false', 'true', 'true']);
  const t = id => d.repo.leer('tareas').find(x => x.id === id).asignado_dni;
  assert.deepEqual([t('a'), t('b')], [ENTRA.dni, SALE.dni]);       // lo hecho queda a su nombre

  const nombres = mes => L.manejar({ accion: 'liquidacion_ver', mes: mes, token: L.manejar({ accion: 'login', dni: ADMIN.dni, pin: '4831' }, d).data.token }, d).data.personas.map(p => p.nombre);
  assert.ok(nombres('2026-12').includes('Estanislao Prueba'));
  assert.ok(!nombres('2027-01').includes('Estanislao Prueba'));
});
