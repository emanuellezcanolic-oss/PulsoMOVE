const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const PROFE = usuario({ dni: '20111222', nombre: 'Profe Uno', roles: 'profe' });

function entorno(dia = '2026-12-01') {
  return depsFalsas({ repo: repoFalso({ usuarios: [PROFE] }), hoy: dia, ahora: Date.parse(dia + 'T15:00:00Z') });
}
const pedir = (d, req) => L.manejar(req, d);
const tarea = (socio, extra = {}) => Object.assign({ id: 'pp-' + socio, fecha: '2026-12-28', sede: 'bolson', profe: 'Profe Uno', profe_dni: '20111222', socio_id: String(socio),
  socio_nombre: 'Socio ' + socio, tipo: 'Renovar plan', accion: 'x', vence: '2026-12-30', alta: '' }, extra);
const plan = (socio, extra = {}) => Object.assign({ socio_id: String(socio), socio_nombre: 'Socio ' + socio, sede: 'bolson', profe: 'Profe Uno', profe_dni: '20111222',
  fecha: '2026-11-30', ts: '2026-11-30T15:00:00.000Z' }, extra);
const subirTareas = (d, tareas) => pedir(d, { accion: 'cargar_profe_tareas', clave: PROPS.CLAVE_CARGA, hoy: d.dia, tareas });
const subir = (d, filas) => pedir(d, { accion: 'cargar_profe_planes_hechos', clave: PROPS.CLAVE_CARGA, hoy: d.dia, filas });
const mio = d => pedir(d, { accion: 'profe_tareas', token: pedir(d, { accion: 'login', dni: '20111222', pin: '4831' }).data.token }).data.mio;

test('el plan detectado en MOVE queda como tarea hecha el día del cambio, sin contar como actividad en la app', () => {
  const d = entorno();
  subirTareas(d, [tarea(1)]);
  assert.deepEqual(subir(d, [plan(1)]).data, { anotados: 1, ya_estaban: 0 });
  const filas = d.repo.leer('profe_tareas');
  const t = filas.find(x => x.id === 'md-1-2026-11-30');
  assert.deepEqual([t.estado, t.fecha, t.hecha_en, t.hecha_dni, t.tipo], ['hecha', '2026-11-30', '2026-11-30T15:00:00.000Z', '', 'Renovar plan']);
  assert.match(t.nota, /Comprobado en MOVE/);
  assert.equal(filas.find(x => x.id === 'pp-1').estado, 'pendiente');          // la próxima renovación sigue ahí
  const m = mio(d);
  assert.ok(m.hechas.some(x => x.id === 'md-1-2026-11-30'));
});

test('no se anota dos veces ni cuando el profe ya lo había marcado', () => {
  const d = entorno();
  subirTareas(d, [tarea(1), tarea(2)]);
  const filas = d.repo.leer('profe_tareas');
  Object.assign(filas.find(x => x.id === 'pp-2'), { estado: 'hecha', hecha_en: '2026-11-28T14:00:00.000Z', hecha_dni: '20111222' });
  d.repo.escribir('profe_tareas', filas);
  assert.deepEqual(subir(d, [plan(1), plan(2)]).data, { anotados: 1, ya_estaban: 1 });
  subirTareas(d, [tarea(1), tarea(2)]);                                        // la carga siguiente cierra la anotada, no la borra
  assert.deepEqual(subir(d, [plan(1)]).data, { anotados: 0, ya_estaban: 1 });
  assert.equal(d.repo.leer('profe_tareas').filter(x => x.id === 'md-1-2026-11-30').length, 1);
});

test('cargar_profe_planes_hechos pide la clave y valida las filas', () => {
  const d = entorno();
  assert.equal(pedir(d, { accion: 'cargar_profe_planes_hechos', clave: 'mal', filas: [] }).error, 'clave');
  assert.equal(subir(d, [plan(1, { sede: 'x' })]).error, 'datos_invalidos');
  assert.equal(subir(d, [plan(1, { ts: 'ayer' })]).error, 'datos_invalidos');
});

test('un plan anotado con el día equivocado (madrugada) se corrige al día anterior, sin duplicar', () => {
  const d = entorno();
  subirTareas(d, [tarea(1)]);
  subir(d, [plan(1, { fecha: '2026-12-01', ts: '2026-12-01T04:08:00.000Z' })]);
  assert.deepEqual(subir(d, [plan(1, { fecha: '2026-11-30', ts: '2026-12-01T04:08:00.000Z' })]).data, { anotados: 0, ya_estaban: 0, corregidos: 1 });
  const md = d.repo.leer('profe_tareas').filter(x => x.id.indexOf('md-1-') === 0);
  assert.deepEqual(md.map(x => [x.id, x.fecha]), [['md-1-2026-11-30', '2026-11-30']]);
});
