const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

// Emanuel (29/12/2026): cubrir una clase guiada no es cubrir la sala: esa hora figura en la agenda pero no se puede evaluar.
const COORD = usuario({ dni: '31000001', nombre: 'Coordi Nadora', roles: 'coordinador', sede: 'bolson' });
const ENZO = usuario({ dni: '31000002', nombre: 'Enzo Legammari', roles: 'profe', sede: 'bolson' });
const EMA = usuario({ dni: '31000003', nombre: 'Emanuel Lezcano', roles: 'profe', sede: 'puelo' });
const LUNES = '2027-01-04';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [COORD, ENZO, EMA] }), hoy: '2026-12-29', ahora: Date.parse('2026-12-29T12:00:00Z') });
  d.repo.hojas.profe_horarios = [{ profe: ENZO.nombre, sede: 'bolson', dias: '0-4', desde: '13:30', hasta: '20:00' },
    { profe: EMA.nombre, sede: 'puelo', dias: '0,2,4', desde: '08:00', hasta: '12:00' }];
  return d;
}
const token = d => L.manejar({ accion: 'login', dni: COORD.dni, pin: '4831' }, d).data.token;
const guardar = (d, cubren) => L.manejar({ accion: 'profe_ausencia_guardar', token: token(d), profe_dni: ENZO.dni, desde: LUNES, hasta: LUNES, tipo: 'vacaciones', cubren }, d);
const horas = (d, sede, tipo) => {
  const p = L.agendaDisponibles(d, [COORD, ENZO, EMA], LUNES, sede, tipo || 'reevaluacion').profes.find(x => x.dni === EMA.dni);
  return p ? p.horas.map(h => h.hora).sort() : [];
};
const CLASE = { profe_dni: EMA.dni, hora_desde: '08:00', hora_hasta: '09:00', tipo: 'clase', clase: 'Adultos' };
const SALA = { profe_dni: EMA.dni, hora_desde: '16:00', hora_hasta: '18:00' };

test('la clase guiada no ofrece evaluación y la sala sí', () => {
  const d = entorno();
  assert.equal(guardar(d, [CLASE, SALA]).ok, true);
  assert.deepEqual(horas(d, 'bolson'), ['16:00', '17:00']);
});

test('a la hora de la clase tampoco puede evaluar en otra sede', () => {
  const d = entorno();
  assert.deepEqual(horas(d, 'puelo'), ['08:00', '09:00', '10:00', '11:00']);
  guardar(d, [CLASE]);
  assert.deepEqual(horas(d, 'puelo'), ['09:00', '10:00', '11:00']);
});

test('una clase «y media» bloquea las dos horas que toca', () => {
  const d = entorno();
  guardar(d, [Object.assign({}, CLASE, { hora_desde: '09:30', hora_hasta: '10:30' })]);
  assert.deepEqual(horas(d, 'puelo'), ['08:00', '11:00']);
});

test('la clase necesita horario y las horas se le pagan igual', () => {
  assert.equal(guardar(entorno(), [{ profe_dni: EMA.dni, tipo: 'clase' }]).ok, false);
  const r = guardar(entorno(), [CLASE]);
  assert.equal(r.data.ausencia.cubren[0].clase, 'Adultos');
  assert.equal(L.horasDeCobertura([], ENZO.nombre, r.data.ausencia.cubren[0]).horas, 1);
});

test('el calendario dice que es una clase', () => {
  const d = entorno();
  guardar(d, [CLASE]);
  const dia = L.calendarioDias({ mes: '2027-01', usuarios: [EMA, ENZO], horarios: d.repo.hojas.profe_horarios.map(L.filaHorario), ausencias: d.repo.hojas.profe_ausencias, coberturas: [], sabados: [], feriados: [] })[LUNES];
  assert.equal(dia.trabajan.find(t => t.cubre).clase, 'Adultos');
});

test('desde la PC se marca como clase una cobertura ya cargada, solo las filas pedidas', () => {
  const d = entorno();
  d.props.CLAVE_CARGA = 'x';
  const id = guardar(d, [{ profe_dni: EMA.dni, hora_desde: '08:00', hora_hasta: '09:00' }, SALA]).data.ausencia.id;
  L.cubreMarcarClasePc({ clave: 'x', id: id, profe: 'Emanuel Lezcano', horas: ['08:00'] }, d);
  assert.deepEqual(horas(d, 'bolson'), ['16:00', '17:00']);
});
