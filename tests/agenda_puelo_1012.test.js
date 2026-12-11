const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

// Lago Puelo desde el 10/12/2026 (Emanuel): abre 7 a 14 y 17 a 22. Reevaluaciones en las horas de Emanuel (lun, mié, vie 8 a 12);
// ingresos de 7 a 8, 12 a 13 (la ideal) o 13 a 14.
const JAVI = usuario({ dni: '39868905', nombre: 'Javier Larramendy', roles: 'coordinador,profe', sede: 'puelo' });
const AGUS = usuario({ dni: '42294564', nombre: 'Agustina Ostarriecht', roles: 'profe', sede: 'puelo' });
const EMA = usuario({ dni: '34485370', nombre: 'Emanuel Lezcano', roles: 'admin,profe', sede: 'bolson' });
const ARA = usuario({ dni: '35596961', nombre: 'Ara Stettler', roles: 'recepcion', sede: 'puelo' });
const LUNES = '2026-12-14', MARTES = '2026-12-15';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [JAVI, AGUS, EMA, ARA] }), hoy: '2026-12-10', ahora: Date.parse('2026-12-10T15:00:00Z') });
  d.repo.hojas.profe_horarios = [
    { profe: 'Javier Larramendy', sede: 'puelo', dias: '0-4', desde: '07:00', hasta: '13:00' },
    { profe: 'Agustina Ostarriecht', sede: 'puelo', dias: '0-4', desde: '14:00', hasta: '22:00' },
    { profe: 'Emanuel Lezcano', sede: 'puelo', dias: '0,2,4', desde: '08:00', hasta: '12:00' },
    { profe: 'Emanuel Lezcano', sede: 'bolson', dias: '0-4', desde: '20:00', hasta: '22:00' }];
  return d;
}
const ver = (d, fecha, tipo) => L.manejar({ accion: 'agenda_dia', token: L.manejar({ accion: 'login', dni: ARA.dni, pin: '4831' }, d).data.token, fecha, sede: 'puelo', tipo }, d).data;
const resumen = p => p.map(x => x.nombre.split(' ')[0] + ':' + x.horas.map(h => h.hora).join(',')).join(' | ');

const de = (d, fecha, tipo, n) => ((ver(d, fecha, tipo).profes.find(p => p.nombre.startsWith(n)) || { horas: [] }).horas).map(h => h.hora).join(',');

test('Javi y Agustina evalúan ingreso y reevaluación en toda su jornada; Emanuel reevalúa lun/mié/vie de 8 a 12', () => {
  const d = entorno();
  for (const tipo of ['reevaluacion', 'ingreso']) {
    assert.match(de(d, LUNES, tipo, 'Javier'), /^(12:00,)?07:00,08:00,09:00,10:00,11:00(,12:00)?$/);
    assert.match(de(d, MARTES, tipo, 'Agustina'), /14:00,15:00,16:00,17:00,18:00,19:00,20:00,21:00/);
  }
  assert.equal(de(d, LUNES, 'reevaluacion', 'Emanuel'), '08:00,09:00,10:00,11:00');
  assert.equal(de(d, MARTES, 'reevaluacion', 'Emanuel'), '');
});

test('ingreso: la de 12 sale primera para Javi; Agustina suma la de 13; Emanuel solo 7, 12 y 13 (lun, mié, vie)', () => {
  const d = entorno();
  assert.equal(ver(d, LUNES, 'ingreso').profes.find(p => p.nombre.startsWith('Javier')).horas[0].hora, '12:00');
  assert.match(de(d, LUNES, 'ingreso', 'Agustina'), /^13:00,14:00/);
  assert.equal(de(d, LUNES, 'ingreso', 'Emanuel'), '12:00,07:00,13:00');
  assert.equal(de(d, MARTES, 'ingreso', 'Emanuel'), '');
});
