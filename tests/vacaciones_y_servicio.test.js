const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const HOY = '2026-11-10';
const UNO = usuario({ dni: '20111222', nombre: 'Belu Prueba', roles: 'profe' });
const REC = usuario({ dni: '30111111', nombre: 'Rocío Prueba' });
const tarea = (id, extra = {}) => Object.assign({ id: 'pp-' + id, fecha: HOY, sede: 'bolson', profe: 'Belu Prueba', profe_dni: '20111222', socio_id: String(id),
  socio_nombre: 'Socio ' + id, tipo: 'Plan vencido', accion: 'Renovarlo', vence: '2026-11-01' }, extra);
const entorno = (extra = {}) => depsFalsas({ repo: repoFalso(Object.assign({ usuarios: [UNO, REC], tareas: [] }, extra)), hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
const pedir = (d, req) => L.manejar(req, d);
const entrar = (d, dni) => pedir(d, { accion: 'login', dni, pin: '4831' }).data.token;
const cargar = (d, tareas) => pedir(d, { accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: d.dia, tareas });
const vac = (d, tk, hasta) => pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-1', que: 'vacaciones', hasta });

test('vacaciones: exige una fecha de vuelta válida', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  const tk = entrar(d, '20111222');
  assert.equal(vac(d, tk, '').error, 'vac_sin_vuelta');
  assert.equal(vac(d, tk, HOY).error, 'datos_invalidos');
  assert.equal(vac(d, tk, '2027-05-01').error, 'vac_larga');
});

test('vacaciones: sale de la lista, avisa a recepción y vuelve solo el día de la vuelta', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  const tk = entrar(d, '20111222');
  const r = vac(d, tk, '2026-11-20');
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.tarea.estado, 'vacaciones');
  assert.equal(r.data.tarea.nota, 'De vacaciones, vuelve el 20/11');
  assert.equal(pedir(d, { accion: 'profe_tareas', token: tk }).data.mio.hoy.length, 0);
  const a = d.repo.hojas.aviso_condicion[0];
  assert.deepEqual([a.respuesta, a.hasta, a.socio_id], ['vacaciones_pedida', '2026-11-20', '1']);
  d.dia = '2026-11-19';
  cargar(d, [tarea(1, { fecha: '2026-11-19' })]);
  assert.equal(d.repo.hojas.profe_tareas[0].estado, 'vacaciones');
  d.dia = '2026-11-20';
  cargar(d, [tarea(1, { fecha: '2026-11-20' })]);
  assert.equal(d.repo.hojas.profe_tareas[0].estado, 'pendiente');
});

test('vacaciones: se puede deshacer', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  const tk = entrar(d, '20111222');
  vac(d, tk, '2026-11-20');
  const r = pedir(d, { accion: 'profe_deshacer', token: tk, id: 'pp-1' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(d.repo.hojas.profe_tareas[0].estado, 'pendiente');
  assert.equal((d.repo.hojas.aviso_condicion || []).length, 0);
});

test('mis tareas dice si el socio es de clases o libre', () => {
  const t = (id, socio) => ({ id, fecha: HOY, sede: 'bolson', socio_id: socio, socio_nombre: 'Socio ' + id, tipo: 'Vence', prioridad: '1', asignado_dni: '30111111', pendiente_desde: HOY, estado: 'pendiente' });
  const d = entorno({ tareas: [t('a', '1'), t('b', 'plan-2'), t('c', '3')] });
  assert.equal(pedir(d, { accion: 'cargar_socio_servicio', clave: 'mal', filas: [] }).ok, false);
  const r = pedir(d, { accion: 'cargar_socio_servicio', clave: PROPS.CLAVE_CARGA, filas: [{ socio_id: '1', servicio: 'clases' }, { socio_id: '2', servicio: 'libre' }, { socio_id: '9', servicio: 'otra' }] });
  assert.equal(r.data.filas, 2);
  const lista = pedir(d, { accion: 'mis_tareas', token: entrar(d, '30111111') }).data.tareas;
  const por = {};
  lista.forEach(x => { por[x.id] = x.servicio || ''; });
  assert.deepEqual(por, { a: 'clases', b: 'libre', c: '' });
});

test('vacaciones: no tapa un plan que después se hizo de verdad', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  vac(d, entrar(d, '20111222'), '2026-11-13');
  const r = pedir(d, { accion: 'cargar_profe_planes_hechos', clave: PROPS.CLAVE_CARGA, hoy: '2026-11-14',
    filas: [{ socio_id: '1', socio_nombre: 'Socio 1', sede: 'bolson', profe: 'Belu Prueba', profe_dni: '20111222', fecha: '2026-11-14', ts: '2026-11-14T15:00:00Z' }] });
  assert.equal(r.data.anotados, 1, JSON.stringify(r));
});

test('reevaluación de quien está de vacaciones: no se saca, se proyecta a la vuelta', () => {
  const d = entorno();
  const fila = { id: 're-1', sede: 'bolson', profe: 'Belu Prueba', profe_dni: '20111222', socio_id: '1', socio_nombre: 'Socio 1', ultima_eval: '2026-08-01', dias: 101, habitos: '0-18:00:4' };
  assert.ok(pedir(d, { accion: 'cargar_profe_reeval', clave: PROPS.CLAVE_CARGA, hoy: HOY, filas: [fila] }).ok);
  const tk = entrar(d, '20111222');
  d.repo.hojas.aviso_condicion = [{ id: 'a', socio_id: '1', respuesta: 'vacaciones_pedida', hasta: '2026-11-20', ts: '2026-11-09T10:00:00Z' }];
  const R = pedir(d, { accion: 'profe_tareas', token: tk }).data.mio.reeval;
  assert.equal(R.recomendadas.length, 0);
  assert.equal(R.proyectadas.length, 1);
  const p = R.proyectadas[0].propuesta;
  assert.deepEqual([R.proyectadas[0].vacaciones, p.fecha, p.hora], ['2026-11-20', '2026-11-23', '18:00']);
  const r = pedir(d, { accion: 'profe_pedir_reeval', token: tk, socio_id: '1', fecha: p.fecha, hora: p.hora });
  assert.ok(r.ok, JSON.stringify(r));
  const t = d.repo.hojas.tareas[0];
  assert.deepEqual([t.fecha, t.pendiente_desde], ['2026-11-20', '2026-11-20']);
  assert.match(t.situacion, /volvía el 20\/11/);
});
