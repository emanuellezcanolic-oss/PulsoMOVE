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
