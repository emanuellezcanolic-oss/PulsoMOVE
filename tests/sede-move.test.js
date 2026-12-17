const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const gente = [
  usuario({ dni: '20000001', nombre: 'Recep Bolson', roles: 'recepcion', sede: 'bolson', turno: 'tarde' }),
  usuario({ dni: '20000002', nombre: 'Recep Bari Manana', roles: 'recepcion', sede: 'bariloche', turno: 'manana' }),
  usuario({ dni: '20000003', nombre: 'Recep Bari Tarde', roles: 'recepcion', sede: 'bariloche', turno: 'tarde' }),
  usuario({ dni: '20000004', nombre: 'Profe Sol', roles: 'profe', sede: 'bariloche', turno: 'manana' }),
];
const tarea = (id, socio, tipo, extra) => Object.assign({ id: id, fecha: '2026-12-17', sede: 'bolson', socio_id: socio, socio_nombre: 'Socio', profe: 'Profe Sol', tipo: tipo, asignado_dni: '20000001', estado: 'pendiente', hecha_en: '', cubre: '' }, extra || {});
const nuevas = () => depsFalsas({ repo: repoFalso({ usuarios: gente.map(u => Object.assign({}, u)) }), hoy: '2026-12-17', ahora: Date.parse('2026-12-17T15:00:00Z') });
const subir = (d, filas) => L.manejar({ accion: 'cargar_socios_move', clave: 'clave-prueba', filas: filas }, d);
const socio = (id, sede, profe) => ({ socio_id: id, sede: sede, nombre: 'Socio ' + id, extra: profe ? { professorName: profe[0], professorLastName: profe[1] } : {} });

test('sede corregida en MOVE: la tarea pendiente pasa a la sede nueva y a la recepción del turno del profe', () => {
  const d = nuevas();
  d.repo.hojas.tareas = [tarea('a', 'eval-101', 'Coordinar evaluación inicial'), tarea('b', '101', 'Pagó y no viene: llamada', { profe: '' }),
    tarea('c', '101', 'Entrena en otra sede'), tarea('d', '102', 'Le vence el plan esta semana'), tarea('e', '101', 'Felicitar', { estado: 'hecha' }),
    tarea('f', 'profes-2026-12-17', 'Profes de hoy'), tarea('g', '103', 'Le vence el plan esta semana')];
  const r = subir(d, [socio('101', 'bariloche'), socio('102', 'bolson'), socio('103', 'online'), socio('17', 'puelo')]);
  assert.equal(r.ok, true);
  const t = id => { const x = d.repo.leer('tareas').find(f => f.id === id); return [x.sede, x.asignado_dni]; };
  assert.deepEqual(t('a'), ['bariloche', '20000002']);      // turno del profe
  assert.deepEqual(t('b'), ['bariloche', '20000003']);      // sin profe: el mismo turno que la tenía
  ['c', 'd', 'e', 'f', 'g'].forEach(id => assert.deepEqual(t(id), ['bolson', '20000001'], id));
});

test('sede corregida: una carga de la PC con la sede vieja no la devuelve ni la duplica', () => {
  const d = nuevas();
  subir(d, [socio('101', 'bariloche')]);
  const carga = { sede: 'bolson', socio_id: '101', socio_nombre: 'Socio', profe: 'Profe Sol', tipo: 'Pagó y no viene: llamada', asignado_dni: '20000001' };
  for (let i = 0; i < 2; i++) assert.equal(L.manejar({ accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '2026-12-17', tareas: [Object.assign({}, carga)] }, d).ok, true);
  const filas = d.repo.leer('tareas').filter(x => x.socio_id === '101');
  assert.deepEqual(filas.map(x => [x.sede, x.asignado_dni, x.estado]), [['bariloche', '20000002', 'pendiente']]);
});

test('cambio de profe en MOVE: cambian el nombre y el texto, y la recibe la recepción del turno del profe nuevo', () => {
  const d = nuevas();
  d.repo.hojas.usuarios.push(usuario({ dni: '20000005', nombre: 'Profe Estefanía', roles: 'profe', sede: 'bariloche', turno: 'tarde' }));
  const eval1 = extra => Object.assign({ sede: 'bariloche', asignado_dni: '20000002', accion: 'Hablar con Profe Sol para coordinarle una reevaluación' }, extra || {});
  d.repo.hojas.tareas = [tarea('a', 'eval-101', 'Coordinar reevaluación', eval1()),
    tarea('b', '101', 'Pagó y no viene: llamada', eval1({ accion: 'Llamarlo' })),
    tarea('c', '101', 'Revisar profesor', eval1()),
    tarea('d', '102', 'Coordinar reevaluación', eval1({ profe: 'Profe Estefanía (cubre a Profe Sol)' }))];
  subir(d, [socio('101', 'bariloche', ['Profe ', 'Estefania']), socio('102', 'bariloche', ['Profe', 'Sol'])]);
  const t = id => { const x = d.repo.leer('tareas').find(f => f.id === id); return [x.profe, x.asignado_dni]; };
  assert.deepEqual(t('a'), ['Profe Estefanía', '20000003']);
  assert.equal(d.repo.leer('tareas').find(f => f.id === 'a').accion, 'Hablar con Profe Estefanía para coordinarle una reevaluación');
  assert.deepEqual(t('b'), ['Profe Estefanía', '20000002']);      // no era de hablar con el profe: la sigue la misma persona
  assert.deepEqual(t('c'), ['Profe Sol', '20000002']);
  assert.deepEqual(t('d'), ['Profe Estefanía (cubre a Profe Sol)', '20000002']);
});

test('la sede la dice el profe aunque la ficha diga otra; no vale un profe admin ni un socio online', () => {
  const d = nuevas();
  d.repo.hojas.usuarios.push(usuario({ dni: '20000006', nombre: 'Profe Admin', roles: 'admin,profe', sede: 'bolson', turno: 'manana' }));
  d.repo.hojas.tareas = [tarea('a', '101', 'Felicitar'), tarea('b', '102', 'Felicitar', { sede: 'bariloche', asignado_dni: '20000002' }), tarea('c', '103', 'Felicitar')];
  subir(d, [socio('101', 'bolson', ['Profe', 'Sol']), socio('102', 'bariloche', ['Profe', 'Admin']), socio('103', 'online', ['Profe', 'Sol'])]);
  assert.deepEqual(['a', 'b', 'c'].map(id => d.repo.leer('tareas').find(f => f.id === id).sede), ['bariloche', 'bariloche', 'bolson']);
});
