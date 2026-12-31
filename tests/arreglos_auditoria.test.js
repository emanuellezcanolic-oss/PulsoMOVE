// Los ocho arreglos de la auditoría (31/12/2026). Datos inventados.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');
const { crearCliente } = require('../web/api.js');

const HOY = '2026-11-16';                       // lunes
const RECE = usuario({ dni: '20999000', nombre: 'Rocío Prueba', roles: 'recepcion', sede: 'bolson' });
const OTRA = usuario({ dni: '20999001', nombre: 'Ana Prueba', roles: 'recepcion', sede: 'bolson' });
const ADMIN = usuario({ dni: '20777888', nombre: 'Admin', roles: 'admin,recepcion', sede: 'bolson' });
const KINE = usuario({ dni: '20333444', nombre: 'Kine Prueba', roles: 'profe', sede: 'bolson' });
const pedir = (d, req) => L.manejar(req, d);
const entrar = (d, u) => pedir(d, { accion: 'login', dni: u.dni, pin: '4831' }).data.token;
const entorno = hojas => depsFalsas({ repo: repoFalso(Object.assign({ usuarios: [RECE, OTRA, ADMIN, KINE] }, hojas)), hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
const tarea = o => Object.assign({ id: 't1', fecha: HOY, sede: 'bolson', socio_id: '7', socio_nombre: 'Socio Siete', tipo: 'Vence', asignado_dni: RECE.dni, estado: 'pendiente', pendiente_desde: HOY }, o || {});
const marcar = (d, extra) => pedir(d, Object.assign({ accion: 'marcar', token: entrar(d, RECE), id_marca: 'm1', tarea_id: 't1', canal: 'MP', resultado: 'RESERVA' }, extra || {}));

// ---------- 1. Kine ----------
test('una sesión no sale de un mes liquidado: ni cambiándole la fecha ni borrándola', () => {
  const d = entorno({
    liqpro: [{ mes: '2026-10', dni: '*', tipo: 'estado', id: '', datos: JSON.stringify({ liquidada: true }) },
      { mes: '2026-09', dni: KINE.dni, tipo: 'persona', id: '', datos: JSON.stringify({ tipo: 'kine' }) }],
    liqpro_sesiones: [{ id: 'S-1', mes: '2026-10', fecha: '2026-10-07', kine_dni: KINE.dni, paciente: 'Paciente Uno', tipo: 'X1', estado: 'confirmada' }],
  });
  const mover = u => pedir(d, { accion: 'liqpro_sesion_guardar', token: entrar(d, u), id: 'S-1', kine_dni: KINE.dni, fecha: '2026-11-07', paciente: 'Paciente Uno', tipo: 'X1' });
  assert.equal(mover(RECE).error, 'liquidada');
  assert.equal(mover(ADMIN).error, 'liquidada');
  assert.equal(pedir(d, { accion: 'liqpro_sesion_borrar', token: entrar(d, ADMIN), id: 'S-1' }).error, 'liquidada');
  assert.equal(d.repo.hojas.liqpro_sesiones[0].fecha, '2026-10-07');
});

// ---------- 2 y 3. Cola y guardado ----------
function almacen(lleno) {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { if (lleno && k === 'pulso_cola') throw new Error('lleno'); m[k] = String(v); }, removeItem: k => { delete m[k]; } };
}
const cliente = (servidor, lleno) => {
  const enviados = [];
  const c = crearCliente({ url: 'u', almacen: almacen(lleno), fetch: async (url, o) => { const x = JSON.parse(o.body); enviados.push(x.tarea_id); const r = servidor(x); if (r === 'RED') throw new TypeError('x'); return { json: async () => r }; } });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  return { c, enviados };
};

test('una marca que falla no traba a las siguientes, y sigue en la cola', async () => {
  const { c, enviados } = cliente(x => (x.tarea_id === 'A' ? { ok: false, error: 'interno' } : { ok: true, data: {} }));
  await c.marcar({ tarea_id: 'A' });
  const r = await c.marcar({ tarea_id: 'B' });
  assert.equal(r.enviada, true);
  assert.equal(c.pendientesDeEnvio(), 1);
  assert.ok(enviados.includes('B'));
});

test('sin conexión la cola se corta en la primera', async () => {
  const { c, enviados } = cliente(() => 'RED');
  await c.marcar({ tarea_id: 'A' });
  await c.marcar({ tarea_id: 'B' });
  assert.deepEqual(enviados, ['A', 'A']);
  assert.equal(c.pendientesDeEnvio(), 2);
});

test('con el equipo sin lugar, una marca no enviada no se da por guardada en el servidor', async () => {
  const { c } = cliente(() => 'RED', true);
  const r = await c.marcar({ tarea_id: 'A' });
  assert.equal(r.enviada, false);
  assert.equal(c.pendientesDeEnvio(), 1);
});

test('si el servidor anotó la marca pero no cerró la tarea, el reintento la cierra', () => {
  const d = entorno({ tareas: [tarea()], registro: [{ id_marca: 'm1', tarea_id: 't1', dni: RECE.dni, resultado: 'RESERVA' }] });
  assert.equal(marcar(d).ok, true);
  assert.equal(d.repo.leer('tareas')[0].estado, 'hecha');
  assert.equal(d.repo.leer('registro').length, 1);
});

// ---------- 4. Pedir más ----------
test('«pedir más» no se lleva una tarea que la compañera dejó esperando respuesta', () => {
  const d = entorno({
    tareas: [tarea({ id: 'A1', socio_id: 'antiguo-9', tipo: 'Socio antiguo: invitarlo a volver', asignado_dni: OTRA.dni, fecha: '2026-11-10' })],
    registro: [{ tarea_id: 'A1', resultado: 'ESPERANDO', fecha_resultado: '2026-11-20', ts: '2026-11-13T12:00:00.000Z', dni: OTRA.dni, socio_id: 'antiguo-9' }],
  });
  pedir(d, { accion: 'completar_dia', token: entrar(d, RECE), mas: true });
  assert.equal(d.repo.hojas.tareas[0].asignado_dni, OTRA.dni);
});

// ---------- 5. Celulares de otro país ----------
test('un celular de otro país no cuenta como dato que falta', () => {
  const p = celular => L.leFaltanDatos({ nombre: 'Persona Inventada', celular, franjas: 'manana' });
  assert.deepEqual(p('59899123456'), []);
  assert.deepEqual(p('34612345678'), []);
  assert.deepEqual(p('5492944123456'), []);
  assert.deepEqual(p(''), ['celular']);
  assert.deepEqual(p('2944123456'), ['celular']);       // argentino sin armar: hay que corregirlo
});

// ---------- 6. Respuestas de «reserve sus clases» ----------
test('«Pedirle que reserve sus clases» no ofrece Pagó ni Volvió', () => {
  const vals = L.resultadosDe('Pedirle que reserve sus clases').flatMap(g => g[1].map(o => o[0]));
  assert.ok(vals.includes('RESERVA') && vals.includes('NOTIFICADO'));
  assert.ok(!vals.includes('PAGÓ') && !vals.includes('VOLVIÓ'));
});

// ---------- 7. Baja con el plan todavía pago ----------
const planilla = [{ socio_id: '7', sede: 'bolson', nombre: 'Socio Siete', condicion_auto: 'ACTIVO', vence: '2026-11-30' }];
const condicion = (d, hoy) => {
  const e = (L.ultimasEdicionesPlanilla(d.repo.leer('profe_planilla_edit'))['7'] || {}).condicion;
  return L.condicionEfectiva(d.repo.leer('profe_planilla')[0], e, hoy).condicion;
};

test('«Se da de baja» antes de que venza queda anotada y vale desde el día siguiente al vencimiento', () => {
  const d = entorno({ tareas: [tarea()], profe_planilla: planilla.map(x => Object.assign({}, x)) });
  marcar(d, { resultado: 'BAJA', detalle: 'Se muda' });
  assert.equal(condicion(d, '2026-11-30'), 'ACTIVO');
  assert.equal(condicion(d, '2026-12-01'), 'BAJA');
  assert.match(d.repo.leer('registro')[0].detalle, /pasa a baja el 01\/12/);
});

test('si después de la baja anotada reserva, la baja se borra', () => {
  const d = entorno({ tareas: [tarea(), tarea({ id: 't2' })], profe_planilla: planilla.map(x => Object.assign({}, x)) });
  marcar(d, { resultado: 'BAJA', detalle: 'Se muda' });
  d.ahora = () => Date.parse(HOY + 'T16:00:00Z');
  marcar(d, { id_marca: 'm2', tarea_id: 't2' });
  assert.equal(condicion(d, '2026-12-01'), 'ACTIVO');
});

// ---------- 8. Segundo intento ----------
test('«espero respuesta» cuenta como hecha y vuelve una sola vez a los 3 días', () => {
  const d = entorno({ tareas: [tarea()] });
  marcar(d, { resultado: 'NOTIFICADO' });
  const [vieja, nueva] = d.repo.leer('tareas');
  assert.equal(vieja.estado, 'hecha');
  assert.equal(nueva.estado, 'pendiente');
  assert.equal(nueva.fecha, '2026-11-19');
  assert.match(nueva.intro, /16\/11/);
  assert.equal(pedir(d, { accion: 'mis_tareas', token: entrar(d, RECE), adelantar: true }).data.tareas.filter(t => t.id === nueva.id).length, 0);
  d.hoy = () => '2026-11-19';
  marcar(d, { id_marca: 'm2', tarea_id: nueva.id, resultado: 'NOTIFICADO' });
  assert.equal(d.repo.leer('tareas').length, 2);            // no hay tercer intento
});

test('el segundo intento se cierra solo si antes hay otra marca del socio', () => {
  const d = entorno({ tareas: [tarea(), tarea({ id: 't9', tipo: 'Faltó', fecha: '2026-11-17' })] });
  d.repo.hojas.tareas.pop();
  marcar(d, { resultado: 'NOTIFICADO' });
  d.repo.hojas.tareas.push(tarea({ id: 't9', tipo: 'Faltó' }));
  marcar(d, { id_marca: 'm2', tarea_id: 't9' });
  assert.equal(d.repo.leer('tareas')[1].estado, 'cerrada');
});
