const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const HOY = '2026-11-10';
const UNO = usuario({ dni: '20111222', nombre: 'Belu Prueba', roles: 'profe' });
const DOS = usuario({ dni: '20333444', nombre: 'Enzo Prueba', roles: 'profe', turno: 'tarde' });
const REC = usuario({ dni: '30111111', nombre: 'Rocío Prueba' });
const REC_OTRA = usuario({ dni: '30999999', nombre: 'De otra sede', sede: 'puelo' });

const tarea = (id, extra = {}) => Object.assign({ id: 'pp-' + id, fecha: HOY, sede: 'bolson', profe: 'Belu Prueba', profe_dni: '20111222', socio_id: String(id),
  socio_nombre: 'Socio ' + id, tipo: 'Plan vencido', accion: 'Renovarlo', vence: '2026-11-01' }, extra);
function entorno() {
  return depsFalsas({ repo: repoFalso({ usuarios: [UNO, DOS, REC, REC_OTRA], tareas: [] }), hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
}
const pedir = (d, req) => L.manejar(req, d);
const entrar = (d, dni) => pedir(d, { accion: 'login', dni, pin: '4831' }).data.token;
const cargar = (d, tareas) => pedir(d, { accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: d.dia, tareas });

test('las opciones: los otros profes y la recepción de mi sede', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  const op = pedir(d, { accion: 'profe_tareas', token: entrar(d, '20111222') }).data.mio.opciones;
  assert.deepEqual(op.profes, ['Enzo Prueba']);
  assert.deepEqual(op.recepcion.map(u => u.nombre), ['Rocío Prueba']);
});

test('no es mi entrenado: aviso importante a recepción y la renovación sale de mi lista', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  const tk = entrar(d, '20111222');
  assert.equal(pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-1', que: 'otro_profe', profe: 'Nadie', dni: '30111111' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-1', que: 'otro_profe', profe: 'Enzo Prueba', dni: '30999999' }).error, 'datos_invalidos');   // no es de mi sede
  const r = pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-1', que: 'otro_profe', profe: 'Enzo Prueba', dni: '30111111' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.recepcionista, 'Rocío Prueba');
  const t = d.repo.hojas.tareas[0];
  assert.deepEqual([t.tipo, t.socio_id, t.asignado_dni, L.nivelDeTarea(t)], ['Cambiar profesor · lo pide el profe', 'profe-1', '30111111', 1]);
  assert.match(t.situacion, /^Belu avisa que Socio 1 no es su entrenado: es de Enzo Prueba/);
  assert.equal(pedir(d, { accion: 'profe_tareas', token: tk }).data.mio.hoy.length, 0);
  // al día siguiente MOVE todavía no lo cambió: sigue fuera de mi lista
  d.dia = '2026-11-11';
  cargar(d, [tarea(1, { fecha: '2026-11-11' })]);
  assert.equal(d.repo.hojas.profe_tareas[0].estado, 'derivada');
  // MOVE ya muestra a Enzo: le aparece a Enzo, pendiente
  d.dia = '2026-11-12';
  cargar(d, [tarea(1, { fecha: '2026-11-12', profe: 'Enzo Prueba', profe_dni: '20333444' })]);
  assert.equal(d.repo.hojas.profe_tareas[0].estado, 'pendiente');
  assert.equal(pedir(d, { accion: 'profe_tareas', token: entrar(d, '20333444') }).data.mio.hoy.length, 1);
});

test('no se avisa dos veces por el mismo socio', () => {
  const d = entorno();
  cargar(d, [tarea(1), tarea(2, { socio_id: '1', id: 'pp-1b' })]);
  const tk = entrar(d, '20111222');
  pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-1', que: 'otro_profe', profe: 'Enzo Prueba', dni: '30111111' });
  assert.equal(pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-1b', que: 'otro_profe', profe: 'Enzo Prueba', dni: '30111111' }).error, 'ya_avisado');
});

test('tiene el plan en papel: sale de la lista y queda anotado', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  const tk = entrar(d, '20111222');
  assert.equal(pedir(d, { accion: 'profe_otra_situacion', token: entrar(d, '20333444'), id: 'pp-1', que: 'papel' }).error, 'no_existe');   // no es suya
  const r = pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-1', que: 'papel' });
  assert.equal(r.data.tarea.estado, 'papel');
  const mio = pedir(d, { accion: 'profe_tareas', token: tk }).data.mio;
  assert.equal(mio.hoy.length, 0);
  assert.equal(mio.resumen.en_papel, 1);
  cargar(d, [tarea(1)]);   // mismo vencimiento en MOVE: sigue anotado
  assert.equal(d.repo.hojas.profe_tareas[0].estado, 'papel');
});

test('me equivoqué: deshacer en papel, en otro profe (cancela el aviso) y en renovado', () => {
  const d = entorno();
  cargar(d, [tarea(1), tarea(2), tarea(3)]);
  const tk = entrar(d, '20111222');
  pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-1', que: 'papel' });
  pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-2', que: 'otro_profe', profe: 'Enzo Prueba', dni: '30111111' });
  pedir(d, { accion: 'profe_marcar', token: tk, id: 'pp-3' });
  const mio = pedir(d, { accion: 'profe_tareas', token: tk }).data.mio;
  assert.deepEqual(mio.hechas.map(t => t.estado).sort(), ['derivada', 'hecha', 'papel']);
  assert.equal(d.repo.hojas.profe_dias.length, 1);                                    // el día quedó completo
  assert.equal(pedir(d, { accion: 'profe_deshacer', token: entrar(d, '20333444'), id: 'pp-1' }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'profe_deshacer', token: tk, id: 'pp-1' }).data.tarea.estado, 'pendiente');
  assert.equal(d.repo.hojas.profe_dias.length, 0);                                    // ya no está completo
  const r = pedir(d, { accion: 'profe_deshacer', token: tk, id: 'pp-2' });
  assert.equal(r.data.aviso_recepcion, 'cancelado');
  assert.equal(d.repo.hojas.tareas[0].estado, 'cerrada');
  assert.equal(pedir(d, { accion: 'profe_deshacer', token: tk, id: 'pp-3' }).data.tarea.estado, 'pendiente');
  assert.equal(pedir(d, { accion: 'profe_tareas', token: tk }).data.mio.hoy.length, 3);
});

test('traer a hoy un socio de los próximos días', () => {
  const d = entorno();
  cargar(d, [tarea(1, { fecha: '2026-11-12' })]);
  const tk = entrar(d, '20111222');
  assert.equal(pedir(d, { accion: 'profe_adelantar', token: tk, id: 'pp-1' }).data.tarea.fecha, HOY);
  assert.equal(pedir(d, { accion: 'profe_adelantar', token: tk, id: 'pp-1' }).error, 'no_existe');   // ya es de hoy
});

test('mi mes: medallas y día completo', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  const tk = entrar(d, '20111222');
  const r = pedir(d, { accion: 'profe_marcar', token: tk, id: 'pp-1' });
  assert.equal(r.data.dia_completo.planes, '1');
  const mes = pedir(d, { accion: 'profe_tareas', token: tk }).data.mio.mes;
  assert.equal(mes.dias_completos, 1);
  assert.equal(mes.medallas.find(m => m.clave === 'dia').n, 1);
  assert.equal(mes.medallas.find(m => m.clave === 'hora').n, 1);
});

test('en la renovación también se puede decir que no sé de quién es', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  const r = pedir(d, { accion: 'profe_otra_situacion', token: entrar(d, '20111222'), id: 'pp-1', que: 'otro_profe', profe: '', dni: '30111111' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.match(d.repo.hojas.tareas[0].situacion, /no sabe de quién es/);
  assert.match(d.repo.hojas.profe_tareas[0].nota, /no sabe de quién es/);
});

test('recepción marca el cambio de profesor y le cuenta como tarea hecha', () => {
  const d = entorno();
  cargar(d, [tarea(1)]);
  pedir(d, { accion: 'profe_otra_situacion', token: entrar(d, '20111222'), id: 'pp-1', que: 'otro_profe', profe: '', dni: '30111111' });
  const tk = entrar(d, '30111111');
  const t = pedir(d, { accion: 'mis_tareas', token: tk }).data.tareas.find(x => x.socio_id === 'profe-1');
  assert.ok(t, 'le aparece en su lista del día');
  assert.equal(pedir(d, { accion: 'marcar', token: tk, tarea_id: t.id, id_marca: 'm1', canal: 'SIN CONTACTO', resultado: 'SIN CAMBIO' }).error, 'datos_invalidos');   // sin motivo, no
  assert.ok(pedir(d, { accion: 'marcar', token: tk, tarea_id: t.id, id_marca: 'm2', canal: 'SIN CONTACTO', resultado: 'CORREGIDO', detalle: 'Es de Enzo' }).ok);
  assert.equal(d.repo.hojas.tareas[0].estado, 'hecha');
  assert.equal(d.repo.hojas.registro[0].resultado, 'CORREGIDO');
});

test('plan extra: anoto un socio mío que no estaba en la lista de hoy', () => {
  const d = entorno();
  d.repo.hojas.profe_reeval = [{ id: 're-7', sede: 'bolson', profe: 'Belu Prueba', profe_dni: '20111222', socio_id: '7', socio_nombre: 'Socio 7', ultima_eval: '', dias: '', habitos: '' },
    { id: 're-8', sede: 'bolson', profe: 'Belu Prueba', profe_dni: '20111222', socio_id: '8', socio_nombre: 'Socio 8', ultima_eval: '', dias: '', habitos: '' },
    { id: 're-9', sede: 'bolson', profe: 'Enzo Prueba', profe_dni: '20333444', socio_id: '9', socio_nombre: 'Socio 9', ultima_eval: '', dias: '', habitos: '' },
    { id: 're-10', sede: 'puelo', profe: 'Javi Prueba', profe_dni: '20555666', socio_id: '10', socio_nombre: 'Socio 10', ultima_eval: '', dias: '', habitos: '' }];
  cargar(d, [tarea(8, { fecha: '2026-11-20' })]);
  const tk = entrar(d, '20111222');
  assert.equal(pedir(d, { accion: 'profe_plan_extra', token: tk, socio_id: '10' }).error, 'no_existe');    // de otra sede, no
  const lista = pedir(d, { accion: 'profe_tareas', token: tk }).data.mio.extra;
  assert.deepEqual(lista.map(x => [x.socio_id, x.profe]), [['7', ''], ['8', ''], ['9', 'Enzo Prueba']]);
  // el 9 es de Enzo en MOVE, pero lo renové yo: me cuenta a mí (23/11)
  const r9 = pedir(d, { accion: 'profe_plan_extra', token: tk, socio_id: '9' });
  assert.equal(r9.data.tarea.tipo, 'Plan extra');
  const t9 = d.repo.hojas.profe_tareas.find(t => t.id === 'px-9-' + HOY);
  assert.deepEqual([t9.profe, t9.profe_dni], ['Belu Prueba', '20111222']);
  assert.match(t9.nota, /socio de Enzo Prueba/);
  pedir(d, { accion: 'profe_deshacer', token: tk, id: 'px-9-' + HOY });
  const r = pedir(d, { accion: 'profe_plan_extra', token: tk, socio_id: '7' });
  assert.deepEqual([r.data.tarea.tipo, r.data.tarea.estado], ['Plan extra', 'hecha']);
  assert.equal(pedir(d, { accion: 'profe_plan_extra', token: tk, socio_id: '7' }).error, 'ya_anotado');
  // el 8 estaba agendado para otro día: se da por hecho ahí
  assert.equal(pedir(d, { accion: 'profe_plan_extra', token: tk, socio_id: '8' }).data.tarea.id, 'pp-8');
  const mio = pedir(d, { accion: 'profe_tareas', token: tk }).data.mio;
  assert.equal(mio.resumen.hechas_hoy, 2);
  assert.equal(mio.resumen.hechas_mes, 2);
  assert.equal(mio.proximas.length, 0);
  // si me equivoqué, deshacer el plan extra lo borra (no vuelve como pendiente)
  assert.equal(pedir(d, { accion: 'profe_deshacer', token: tk, id: 'px-7-' + HOY }).data.tarea.estado, 'borrada');
  assert.ok(!d.repo.hojas.profe_tareas.some(t => t.id === 'px-7-' + HOY));
  pedir(d, { accion: 'profe_plan_extra', token: tk, socio_id: '7' });
  // la carga del día siguiente no lo borra: queda en el historial
  d.dia = '2026-11-11';
  cargar(d, []);
  assert.ok(d.repo.hojas.profe_tareas.some(t => t.id === 'px-7-' + HOY));
});

test('plan extra: también se puede anotar cualquier socio de MOVE, de baja o de otra sede (15/12/2026)', () => {
  const d = entorno();
  d.repo.hojas.profe_reeval = [{ id: 're-7', sede: 'bolson', profe: 'Belu Prueba', profe_dni: '20111222', socio_id: '7', socio_nombre: 'Socio 7', ultima_eval: '', dias: '', habitos: '' }];
  d.repo.hojas.socios_move = [{ socio_id: '7', sede: 'bolson', nombre: 'Socio 7' }, { socio_id: '500', sede: 'puelo', nombre: 'Baja Lejana' }, { socio_id: '501', sede: 'sin_sede', nombre: 'Sin Sede' }];
  cargar(d, []);
  const tk = entrar(d, '20111222');
  const todos = pedir(d, { accion: 'profe_plan_extra_todos', token: tk });
  assert.ok(todos.ok, JSON.stringify(todos));
  assert.deepEqual(todos.data.socios.map(x => x.socio_id).sort(), ['500', '501'], 'no repite al que ya está en su lista');
  const r = pedir(d, { accion: 'profe_plan_extra', token: tk, socio_id: '500' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(d.repo.hojas.profe_tareas.find(t => t.id === 'px-500-' + HOY).socio_nombre, 'Baja Lejana');
  assert.equal(pedir(d, { accion: 'profe_plan_extra', token: tk, socio_id: '99999' }).error, 'no_existe');
});

test('si es de un profe de otra sede, se le avisa a la recepción de esa sede y la tarea queda allá (17/12/2026)', () => {
  const d = entorno();
  d.repo.hojas.usuarios.push(usuario({ dni: '20555666', nombre: 'Javi Prueba', roles: 'profe', sede: 'puelo' }),
    usuario({ dni: '30222222', nombre: 'Tarde Puelo', sede: 'puelo', turno: 'tarde' }));
  cargar(d, [tarea(1)]);
  const tk = entrar(d, '20111222');
  const op = pedir(d, { accion: 'profe_tareas', token: tk }).data.mio.opciones;
  assert.deepEqual(op.por_profe['Javi Prueba'].map(u => u.nombre), ['De otra sede', 'Tarde Puelo']);
  const req = { accion: 'profe_otra_situacion', token: tk, id: 'pp-1', que: 'otro_profe', profe: 'Javi Prueba' };
  assert.equal(pedir(d, Object.assign({ dni: '30111111' }, req)).error, 'datos_invalidos');
  assert.ok(pedir(d, Object.assign({ dni: '30999999' }, req)).ok);
  const t = d.repo.hojas.tareas[0];
  assert.deepEqual([t.sede, t.asignado_dni], ['puelo', '30999999']);
});

test('el aviso de cambio de profesor no vuelve a la sede vieja con la ficha de MOVE', () => {
  const t = { socio_id: 'profe-1', tipo: 'Cambiar profesor · lo pide el profe', sede: 'puelo', profe: 'Javi Prueba', estado: 'pendiente', asignado_dni: '30999999' };
  assert.equal(L.aplicarMove([t], { 1: { sede: 'bolson', profe: 'Belu Prueba' } }, [UNO, REC, REC_OTRA]), 0);
  assert.equal(t.sede, 'puelo');
});

test('el mes cuenta solo los planes hechos: lo que se cierra sin hacer no suma (Emanuel, 30/12/2026)', () => {
  const d = entorno();
  cargar(d, [tarea(1), tarea(2), tarea(3), tarea(4)]);
  const tk = entrar(d, '20111222');
  assert.ok(pedir(d, { accion: 'profe_marcar', token: tk, id: 'pp-1' }).ok);                       // hecho
  pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-2', que: 'papel' });
  pedir(d, { accion: 'profe_otra_situacion', token: tk, id: 'pp-3', que: 'vacaciones', hasta: '2026-11-11' });
  // al otro día MOVE ya no muestra ninguno: se cierran los cuatro (el 4 nunca se tocó)
  d.dia = '2026-11-12';
  cargar(d, []);
  assert.deepEqual(d.repo.hojas.profe_tareas.map(t => t.estado), ['cerrada', 'cerrada', 'cerrada', 'cerrada']);
  assert.equal(pedir(d, { accion: 'profe_tareas', token: entrar(d, '20111222') }).data.mio.resumen.hechas_mes, 1);
});
