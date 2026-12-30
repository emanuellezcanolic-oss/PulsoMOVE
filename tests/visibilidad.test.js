// Qué ve cada persona según rol y sede (Emanuel, 28/12/2026). Datos inventados.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const u = (dni, nombre, roles, sede) => usuario({ dni, nombre, roles, sede });
const ADMIN = u('50000001', 'Ada Admin', 'admin', 'bolson');
const REC = u('50000002', 'Rita Recep', 'recepcion', 'puelo');
const PROFE = u('50000003', 'Pablo Profe', 'profe', 'puelo');
const OTRO = u('50000004', 'Olga Profe', 'profe', 'bolson');
const KINE = u('50000005', 'Emanuel Lezcano', 'profe', 'bolson');   // atiende en Puelo aunque su usuario sea de Bolsón
const HOY = '2026-11-24';

function entorno() {
  return depsFalsas({ repo: repoFalso({
    usuarios: [ADMIN, REC, PROFE, OTRO, KINE],
    profe_horarios: [{ profe: 'Pablo Profe', sede: 'puelo', dias: '0-4', desde: '09:00', hasta: '13:00' }, { profe: 'Olga Profe', sede: 'bolson', dias: '0-4', desde: '09:00', hasta: '13:00' }],
    liqpro: [{ mes: '2026-09', dni: KINE.dni, tipo: 'persona', id: '', datos: JSON.stringify({ tipo: 'kine' }), actualizado: '' }],
  }), hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
}
const entrar = (d, quien) => L.manejar({ accion: 'login', dni: quien.dni, pin: '4831' }, d).data;
const pedir = (d, quien, req) => L.manejar({ ...req, token: entrar(d, quien).token }, d);
const quienes = r => [...new Set(Object.values(r.data.dias).flatMap(x => x.trabajan.map(t => t.nombre)))].sort();

test('calendario: recepción su sede, cada profe lo suyo, administración todo', () => {
  const d = entorno();
  const cal = q => pedir(d, q, { accion: 'calendario_ver', mes: '2026-11' });
  assert.deepEqual(quienes(cal(REC)), ['Pablo Profe']);
  assert.deepEqual([...cal(REC).data.agenda_sedes], ['puelo']);
  assert.deepEqual(quienes(cal(PROFE)), ['Pablo Profe']);
  assert.deepEqual(quienes(cal(OTRO)), ['Olga Profe']);
  assert.deepEqual(quienes(cal(ADMIN)), ['Olga Profe', 'Pablo Profe']);
});

test('informe kinésico y sesiones: solo kines (las sesiones, además, la recepción de su sede)', () => {
  const d = entorno();
  assert.equal(entrar(d, KINE).es_kine, true);
  assert.equal(entrar(d, KINE).ocultas.indexOf('infkine'), -1);
  assert.ok(entrar(d, PROFE).ocultas.indexOf('infkine') >= 0 && entrar(d, PROFE).ocultas.indexOf('kine') >= 0);
  assert.ok(entrar(d, REC).ocultas.indexOf('infkine') >= 0 && entrar(d, REC).ocultas.indexOf('kine') < 0);
  const kines = q => pedir(d, q, { accion: 'kine_ver', mes: '2026-11' });
  assert.deepEqual(kines(REC).data.personas.map(p => p.sede), ['puelo']);
  assert.deepEqual(kines(KINE).data.personas.map(p => p.propio), [true]);
  assert.equal(kines(PROFE).error, 'prohibido');
});

test('horarios y sábados: la coordinación de sede ve y edita solo la suya', () => {
  const d = entorno();
  d.repo.hojas.usuarios.push(u('50000006', 'Coco Coordina', 'coordinador', 'puelo'));
  const A = pedir(d, { dni: '50000006' }, { accion: 'profe_tareas' }).data.agenda;
  assert.deepEqual(A.horarios.map(h => h.sede), ['puelo']);
  assert.deepEqual(A.editables, ['puelo']);
  assert.ok(!A.profes.some(p => p.nombre === 'Olga Profe'));
});

// Responsables de sede (Emanuel, 30/12/2026): todo lo de su sede, nada de las otras, nada de plata
const RESP = u('50000007', 'Rosa Responsable', 'recepcion,coordinador', 'bariloche');
const JAVI = u('50000008', 'Juan Responsable', 'coordinador,profe', 'puelo');
const MIERCOLES = '2026-11-25';
function conResponsables(extra) {
  const d = entorno();
  d.repo.hojas.usuarios.push(RESP, JAVI);
  Object.assign(d.repo.hojas, extra || {});
  return d;
}

test('responsable de sede: entra marcada como tal y administración no', () => {
  const d = conResponsables();
  assert.equal(entrar(d, RESP).responsable, true);
  assert.equal(entrar(d, ADMIN).responsable, false);
  d.repo.hojas.lectura = [{ dni: JAVI.dni, activa: 'true', todas: 'true' }];
  assert.equal(entrar(d, JAVI).responsable, false, 'con «todas las sedes» no es de una sola');
});

test('responsable de sede: premio constancia, reservas, agenda y horarios solo de su sede', () => {
  const d = conResponsables({ profe_horarios: [] });
  assert.equal(pedir(d, RESP, { accion: 'beneficios_combos', sede: 'puelo' }).data.sede, 'bariloche');
  assert.deepEqual([...pedir(d, RESP, { accion: 'ocupacion_ver', sede: 'puelo' }).data.sedes], ['bariloche']);
  assert.equal(pedir(d, RESP, { accion: 'agenda_dia', fecha: MIERCOLES, sede: 'puelo', tipo: 'ingreso' }).error, 'prohibido');
  assert.equal(pedir(d, RESP, { accion: 'agenda_franjas_ver', sede: 'bolson' }).error, 'prohibido');
  assert.equal(pedir(d, JAVI, { accion: 'agenda_bloqueo_guardar', sede: 'bariloche', profe_dni: PROFE.dni, desde: MIERCOLES, hasta: MIERCOLES }).error, 'prohibido');
  assert.equal(pedir(d, JAVI, { accion: 'profe_horarios_guardar', profe: 'Olga Profe', sede: 'bolson', filas: [] }).error, 'prohibido');
  assert.equal(pedir(d, JAVI, { accion: 'profe_horarios_guardar', profe: 'Pablo Profe', sede: 'puelo', filas: [] }).ok, true);
  assert.equal(pedir(d, JAVI, { accion: 'agenda_dia', fecha: MIERCOLES, sede: 'puelo', tipo: 'ingreso' }).ok, true);
});

test('precios: los ve quien atiende recepción; coordinar sin recepción no alcanza', () => {
  const d = conResponsables();
  assert.equal(pedir(d, RESP, { accion: 'precios_ver' }).ok, true);
  assert.equal(pedir(d, JAVI, { accion: 'precios_ver' }).error, 'prohibido');
  assert.ok(entrar(d, JAVI).ocultas.indexOf('precios') >= 0);
  assert.equal(entrar(d, RESP).ocultas.indexOf('precios'), -1);
});

test('plata: la responsable ve cantidades de su equipo, sin montos ni cuánto cobra cada una', () => {
  const venta = { fecha: '2026-11-03', sede: 'puelo', dni: REC.dni, nombre: REC.nombre, planes: 2, planes_monto: 100, nuevos: 1, renovaciones: 1, largos: 0, mostrador: 1, mostrador_monto: 50, efectivo: 150, transferencia: 0, mercadopago: 0, otros_medios: 0, productos: '{}', sin_clasificar: 0 };
  const d = conResponsables({ ventas: [venta], rendimiento: [{ mes: '2026-11', dni: REC.dni, datos: JSON.stringify({ mostrador: 1, mostrador_monto: 50, cobros_plan: 2, cobros_plan_monto: 100 }), actualizado: 'x' }] });
  const sede = pedir(d, JAVI, { accion: 'sede' }).data;
  assert.equal(sede.ve_montos, false);
  assert.equal(sede.ventas[0].planes, 2);
  ['planes_monto', 'mostrador_monto', 'efectivo'].forEach(k => assert.equal(k in sede.ventas[0], false, k));
  const p = pedir(d, JAVI, { accion: 'rendimiento', mes: '2026-11' }).data.personas[0];
  assert.equal(p.valores.mostrador, 1);
  assert.equal('mostrador_monto' in p.valores || 'cobros_plan_monto' in p.valores, false);
  assert.equal(p.escalon, null);
  assert.equal('planes_monto' in p.ventas_dias[0], false);
  assert.equal(pedir(d, ADMIN, { accion: 'rendimiento', mes: '2026-11', sede: 'puelo' }).data.personas[0].valores.mostrador_monto, 50);
});

test('planilla: lo online de otras sedes llega marcado aparte, para no mezclarlo con la sede', () => {
  assert.ok(/aparte: !!\(comoEquipo && sede && f\.sede !== sede\)/.test(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'apps-script', 'Profes.js'), 'utf8')));
});
