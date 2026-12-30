const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const AGUS = usuario({ dni: '20111222', nombre: 'Agustina Prueba', roles: 'profe', sede: 'puelo' });
const COORD = usuario({ dni: '20555666', nombre: 'Coordinación', roles: 'coordinador', sede: 'puelo' });
const HOY = '2026-12-23';
const fila = (id, fecha) => ({ id: 'pp-' + id, fecha, sede: 'puelo', profe: 'Agustina Prueba', profe_dni: '20111222', socio_id: id, socio_nombre: 'Socio ' + id, tipo: 'Plan vencido', accion: 'x', vence: '2026-12-01', alta: '' });
const FILAS = [fila('1', HOY), fila('2', HOY), fila('3', HOY), fila('4', HOY), fila('5', '2026-12-24'), fila('6', '2026-12-24')];

function entorno(filas = FILAS, cupo = 4) {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [AGUS, COORD] }), hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
  L.manejar({ accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: HOY, tareas: filas }, d);
  d.repo.escribir('profe_coord', [{ fecha: HOY, profe: 'Agustina Prueba', profe_dni: '20111222', sede: 'puelo', datos: JSON.stringify({ cupo }) }]);
  d.token = L.manejar({ accion: 'login', dni: '20111222', pin: '4831' }, d).data.token;
  d.pedir = req => L.manejar(Object.assign({ token: d.token }, req), d);
  d.mio = () => d.pedir({ accion: 'profe_tareas' }).data.mio;
  d.ids = e => d.mio().hoy.filter(t => !e || t.estado === e).map(t => t.id).sort();
  return d;
}
const vacaciones = (d, id) => d.pedir({ accion: 'profe_otra_situacion', id, que: 'vacaciones', hasta: '2027-01-11' });

test('si uno del día se va de vacaciones, otro socio ocupa su lugar', () => {
  const d = entorno();
  assert.equal(vacaciones(d, 'pp-1').ok, true);
  assert.deepEqual(d.ids(), ['pp-2', 'pp-3', 'pp-4', 'pp-5']);
  assert.equal(d.mio().resumen.pendientes_hoy, 4);
});

test('el que entró de reemplazo cuenta al marcarlo y no trae otro más', () => {
  const d = entorno();
  vacaciones(d, 'pp-1');
  ['pp-2', 'pp-3', 'pp-4'].forEach(id => d.pedir({ accion: 'profe_marcar', id, hecha: true }));
  assert.equal(d.repo.leer('profe_dias').length, 0, 'falta el reemplazo: el día no está completo');
  d.pedir({ accion: 'profe_marcar', id: 'pp-5', hecha: true });
  assert.deepEqual(d.ids('hecha'), ['pp-2', 'pp-3', 'pp-4', 'pp-5']);
  assert.equal(d.mio().resumen.pendientes_hoy, 0);
  assert.equal(d.repo.leer('profe_dias').length, 1);
});

test('sin cupo cargado o un día sin planes no se trae nada', () => {
  assert.equal(entorno(FILAS, 0).ids().length, 4);
  assert.deepEqual(entorno([fila('5', '2026-12-24')]).ids(), []);
});

test('la PC recibe las vacaciones marcadas y la marca se conserva aunque no lo vuelva a mandar', () => {
  const d = entorno();
  vacaciones(d, 'pp-1');
  const pc = L.manejar({ accion: 'profe_planilla_ediciones', clave: PROPS.CLAVE_CARGA }, d).data;
  assert.deepEqual(pc.vacaciones_profe, [{ socio_id: '1', vuelve: '2027-01-11' }]);
  L.manejar({ accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: HOY, tareas: FILAS.slice(1) }, d);
  assert.equal(d.repo.leer('profe_tareas').find(x => x.id === 'pp-1').estado, 'vacaciones');
});

const sube = (d, hoy, filas, extra = {}) => L.manejar(Object.assign({ accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy, tareas: filas }, extra), d);
const una = (d, id) => d.repo.leer('profe_tareas').find(x => x.id === id);
const marcadoAyer = () => {
  const d = entorno();
  d.pedir({ accion: 'profe_marcar', id: 'pp-1', hecha: true });
  d.repo.escribir('profe_tareas', d.repo.leer('profe_tareas').map(t => (t.id === 'pp-1' ? Object.assign({}, t, { hecha_en: '2026-12-28T15:00:00.000Z' }) : t)));
  return d;
};
const despues = FILAS.map(t => Object.assign({}, t, { fecha: '2027-01-05' }));

test('un «Listo» que MOVE no muestra vuelve al día siguiente y sigue hasta que se haga', () => {
  const d = marcadoAyer();
  sube(d, '2026-12-29', despues);
  assert.equal(una(d, 'pp-1').estado, 'pendiente');
  assert.equal(una(d, 'pp-1').fecha, '2026-12-29');
  assert.match(una(d, 'pp-1').accion, /MOVE sigue sin el plan nuevo/);
  sube(d, '2026-12-30', despues);
  assert.equal(una(d, 'pp-1').fecha, '2026-12-29');
});

test('no vuelve el mismo día, ni si MOVE lo comprobó, ni si se vio el cambio, ni si es en papel', () => {
  let d = marcadoAyer();
  sube(d, '2026-12-28', despues);
  assert.equal(una(d, 'pp-1').estado, 'hecha');
  d = marcadoAyer();
  L.manejar({ accion: 'verificar_profe', clave: PROPS.CLAVE_CARGA, auditados: [], abiertos: [], planes_ok: ['pp-1'] }, d);
  sube(d, '2026-12-29', despues);
  assert.equal(una(d, 'pp-1').estado, 'hecha');
  d = marcadoAyer();
  sube(d, '2026-12-29', despues, { renovados: [{ socio_id: '1', fecha: '2026-12-28' }] });
  assert.equal(una(d, 'pp-1').estado, 'hecha');
  d = entorno();
  d.pedir({ accion: 'profe_otra_situacion', id: 'pp-2', que: 'papel' });
  sube(d, '2026-12-29', despues);
  assert.equal(una(d, 'pp-2').estado, 'papel');
});

test('se muestran 10 por día como mucho y se avisa cuántos quedan', () => {
  const muchas = Array.from({ length: 36 }, (_, i) => fila(String(i + 10), HOY));
  const d = entorno(muchas, 36);
  assert.equal(d.mio().hoy.length, 10);
  assert.equal(d.mio().resumen.en_cola, 26);
  d.pedir({ accion: 'profe_marcar', id: d.mio().hoy[0].id, hecha: true });
  assert.equal(d.mio().resumen.pendientes_hoy, 9);
  assert.equal(d.mio().resumen.en_cola, 26);
});

test('quien pidió el cambio va primero aunque sea socio online', () => {
  const filas = [fila('1', HOY), Object.assign(fila('2', HOY), { accion: '🌐 Socio online · 🙋 Pidió cambio de plan · x', tipo: 'Renovar plan' })];
  assert.equal(entorno(filas, 2).mio().hoy[0].id, 'pp-2');
});

const conPlanilla = (d, visita) => d.repo.escribir('profe_planilla', [{ socio_id: '1', sede: 'puelo', profe_dni: '20111222', vence: '2026-12-31', ultima_visita: visita }]);
const pcEdiciones = d => L.manejar({ accion: 'profe_planilla_ediciones', clave: PROPS.CLAVE_CARGA }, d).data;

test('si volvió antes (escaneó el QR) se le vuelve a agendar el plan', () => {
  const d = entorno();
  vacaciones(d, 'pp-1');
  conPlanilla(d, '2026-12-28');
  d.hoy = () => '2026-12-29';
  const pc = pcEdiciones(d);
  assert.deepEqual(pc.volvieron, ['1']);
  assert.deepEqual(pc.vacaciones_profe, []);
  sube(d, '2026-12-29', despues);
  assert.equal(una(d, 'pp-1').estado, 'pendiente');
});

test('volvió: también cuando las vacaciones las cargó recepción en la planilla', () => {
  const d = entorno();
  conPlanilla(d, '2026-12-28');
  d.repo.escribir('profe_planilla_edit', [{ socio_id: '1', campo: 'condicion', valor: 'VACACIONES', hasta: '2027-01-11', desde: '2026-12-20', ts: '2026-12-20T15:00:00.000Z', dni: '1', vence_al_editar: '' }]);
  d.hoy = () => '2026-12-29';
  assert.deepEqual(pcEdiciones(d).volvieron, ['1']);
});

test('sin escaneo posterior sigue de vacaciones', () => {
  const d = entorno();
  vacaciones(d, 'pp-1');
  conPlanilla(d, HOY);
  d.hoy = () => '2026-12-29';
  assert.deepEqual(pcEdiciones(d).volvieron, []);
  assert.equal(pcEdiciones(d).vacaciones_profe.length, 1);
});

test('quien dijo a recepción que no renueva le llega a la PC; si después dijo que sí, no (30/12)', () => {
  const marca = (socio_id, resultado, tipo, ts) => ({ socio_id, resultado, tipo, ts });
  const d = entorno();
  d.repo.escribir('registro', [
    marca('1', 'PRECIO', 'Vence el plan', '2026-12-20T13:00:00Z'),
    marca('2', 'BAJA', 'Faltó', '2026-12-21T13:00:00Z'),
    marca('3', 'SALUD', 'Preguntar cómo sigue', '2026-12-21T13:00:00Z'),       // sigue con el problema: no es una baja
    marca('4', 'BAJA', 'Le vence el plan', '2026-12-10T13:00:00Z'),
    marca('4', 'PAGÓ', 'Vencieron', '2026-12-15T13:00:00Z'),
    marca('vence-5', 'HORARIOS', 'Le vence el plan', '2026-12-22T13:00:00Z'),
    marca('6', 'NO CONTESTA', 'Vence el plan', '2026-12-22T13:00:00Z'),
  ]);
  const r = L.manejar({ accion: 'profe_planilla_ediciones', clave: PROPS.CLAVE_CARGA }, d).data;
  assert.deepEqual(r.no_renueva.map(x => x.socio_id).sort(), ['1', '2', '5']);
});

test('a quien ya no se le pide el plan, su tarea se cierra sin contar como hecha (30/12)', () => {
  const d = entorno();
  L.manejar({ accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: HOY, tareas: FILAS.slice(1), no_se_piden: ['1'] }, d);
  const t = d.repo.leer('profe_tareas').find(x => x.id === 'pp-1');
  assert.equal(t.estado, 'cerrada');
  assert.match(t.nota, /No se le pide/);
  assert.equal(d.mio().resumen.hechas_mes, 0);
});

test('con atrasados, avisa cuántos son, desde cuándo queda al día y cuántos serán después (30/12)', () => {
  const d = entorno([fila('1', HOY), fila('2', HOY), fila('3', '2026-12-28'),
    Object.assign(fila('4', '2027-01-04'), { tipo: 'Renovar plan', vence: '2027-01-10' })], 2);
  assert.deepEqual(d.mio().resumen.al_dia, { atrasados: 3, mas: [{ n: 4, fecha: HOY }], por_dia: 2, fecha: '2026-12-28', despues: 1 });
});
