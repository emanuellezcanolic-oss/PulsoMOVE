const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

// Emanuel (22/12/2026): en una vacación, varios reemplazos, cada uno con sus días de la semana.
const COORD = usuario({ dni: '30000001', nombre: 'Coordi Nadora', roles: 'coordinador,profe', sede: 'bolson' });
const ENZO = usuario({ dni: '30000002', nombre: 'Enzo Legammari', roles: 'profe', sede: 'bolson' });
const DANI = usuario({ dni: '30000003', nombre: 'Daniel El Khazen', roles: 'profe', sede: 'bolson' });
const EMA = usuario({ dni: '30000004', nombre: 'Emanuel Lezcano', roles: 'profe', sede: 'bolson' });
const entorno = () => depsFalsas({ repo: repoFalso({ usuarios: [COORD, ENZO, DANI, EMA] }), hoy: '2026-12-22', ahora: Date.parse('2026-12-22T10:00:00Z') });
const token = d => L.manejar({ accion: 'login', dni: COORD.dni, pin: '4831' }, d).data.token;
const LUN = '2026-12-28', MAR = '2026-12-29', MIE = '2026-12-30';

test('cubreDia respeta los días de la semana; sin días cubre todos', () => {
  const c = { desde: '2026-12-28', hasta: '2027-01-01', dias: [0, 2, 4] };
  assert.equal(L.cubreDia(c, LUN), true);
  assert.equal(L.cubreDia(c, MAR), false);
  assert.equal(L.cubreDia(c, MIE), true);
  assert.equal(L.cubreDia({ desde: c.desde, hasta: c.hasta }, MAR), true);
  assert.equal(L.cubreDia({ desde: c.desde, hasta: c.hasta, dias: [] }, MAR), true);
});

test('se guardan dos reemplazos con días distintos y los días inválidos se rechazan', () => {
  const d = entorno(), t = token(d);
  const guardar = cubren => L.manejar({ accion: 'profe_ausencia_guardar', token: t, profe_dni: ENZO.dni, desde: '2026-12-28', hasta: '2027-01-01', tipo: 'vacaciones', cubren }, d);
  const ok = guardar([{ profe_dni: DANI.dni, dias: [0, 2, 4] }, { profe_dni: EMA.dni, dias: [1, 3] }]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data.ausencia.cubren.map(c => c.dias), [[0, 2, 4], [1, 3]]);
  assert.equal(ok.data.ausencia.reemplazo, 'Daniel El Khazen y Emanuel Lezcano');
  const d2 = entorno(), t2 = token(d2);
  const mal = L.manejar({ accion: 'profe_ausencia_guardar', token: t2, profe_dni: ENZO.dni, desde: '2026-12-28', hasta: '2027-01-01', tipo: 'vacaciones', cubren: [{ profe_dni: DANI.dni, dias: [6] }] }, d2);
  assert.equal(mal.ok, false);
});

test('las horas de cada reemplazo cuentan solo sus días, y el calendario los muestra cada día', () => {
  const horarios = [{ profe: 'Enzo Legammari', sede: 'bolson', dias: '0-4', desde: '14:00', hasta: '20:00' }];
  const dani = { desde: '2026-12-28', hasta: '2027-01-01', hora_desde: '', hora_hasta: '', dias: [0, 2, 4] };
  const ema = { desde: '2026-12-28', hasta: '2027-01-01', hora_desde: '', hora_hasta: '', dias: [1, 3] };
  assert.equal(L.horasDeCobertura(horarios, 'Enzo Legammari', dani).horas, 18);
  assert.equal(L.horasDeCobertura(horarios, 'Enzo Legammari', ema).horas, 12);
  const a = { profe: 'Enzo Legammari', profe_dni: ENZO.dni, desde: '2026-12-28', hasta: '2027-01-01', tipo: 'vacaciones', cubren: JSON.stringify([dani, Object.assign({}, ema)].map((c, i) => Object.assign({ profe: i ? 'Emanuel Lezcano' : 'Daniel El Khazen', profe_dni: i ? EMA.dni : DANI.dni }, c))) };
  const cal = L.calendarioDias({ mes: '2026-12', horarios: horarios.map(L.filaHorario), ausencias: [a], coberturas: [], sabados: [], feriados: [], usuarios: [ENZO, DANI, EMA] });
  assert.deepEqual(cal[LUN].ausentes[0].cubren.map(c => c.nombre), ['Daniel El Khazen']);
  assert.deepEqual(cal[MAR].ausentes[0].cubren.map(c => c.nombre), ['Emanuel Lezcano']);
  assert.deepEqual(cal[MIE].trabajan.filter(t => t.cubre).map(t => t.nombre), ['Daniel El Khazen']);
});
