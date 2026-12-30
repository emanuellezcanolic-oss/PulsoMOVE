// Un profe que está en dos sedes (Emanuel: Lago Puelo y El Bolsón): los puntos de una sede no le restan cupo en la otra.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const EMA = usuario({ dni: '30111222', nombre: 'Emanuel Lezcano', roles: 'admin,profe', sede: 'bolson' });
const RECE = usuario({ dni: '20555666', nombre: 'Lucía Coronado', roles: 'recepcion,admin', sede: 'bolson' });
const MIERCOLES = '2026-12-09';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [EMA, RECE] }), hoy: '2026-12-04', ahora: Date.parse('2026-12-04T13:00:00Z') });
  d.repo.hojas.profe_horarios = [
    { profe: 'Emanuel Lezcano', sede: 'puelo', dias: '0,2,4', desde: '08:00', hasta: '12:00' },      // tope 3
    { profe: 'Emanuel Lezcano', sede: 'bolson', dias: '0-4', desde: '20:00', hasta: '22:00' },      // tope 2
  ];
  // en Lago Puelo ya usó 3 puntos ese miércoles (un ingreso y una reevaluación)
  d.repo.hojas.agenda = [
    { id: 'a1', tipo: 'ingreso', sede: 'puelo', fecha: MIERCOLES, hora: '09:00', profe: 'Emanuel Lezcano', profe_dni: EMA.dni, socio_nombre: 'Uno Inventado', estado: 'agendado' },
    { id: 'a2', tipo: 'reevaluacion', sede: 'puelo', fecha: MIERCOLES, hora: '10:00', profe: 'Emanuel Lezcano', profe_dni: EMA.dni, socio_nombre: 'Dos Inventada', estado: 'agendado' },
  ];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const dia = (d, sede) => pedir(d, RECE.dni, { accion: 'agenda_dia', fecha: MIERCOLES, sede, tipo: 'ingreso' }).data.profes.find(p => p.dni === EMA.dni);

test('los puntos usados en Lago Puelo no le sacan cupo al profe en El Bolsón', () => {
  const d = entorno();
  const bolson = dia(d, 'bolson');
  assert.equal(bolson.usados, 0);
  assert.deepEqual(bolson.horas.map(h => h.hora), ['20:00', '21:00']);
  const puelo = dia(d, 'puelo');
  assert.equal(puelo.usados, 3);
  assert.equal(puelo.lleno, true);      // en Puelo sí llegó al tope (avisa, no bloquea)
  assert.equal(bolson.lleno, false);
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_guardar', fecha: MIERCOLES, sede: 'bolson', tipo: 'ingreso', hora: '20:00', profe_dni: EMA.dni, socio_nombre: 'Tres Inventado', telefono: '2944 123456' }).ok, true);
});

test('la hora ocupada en una sede sigue ocupada en la otra', () => {
  const d = entorno();
  d.repo.hojas.profe_horarios[1] = { profe: 'Emanuel Lezcano', sede: 'bolson', dias: '0-4', desde: '09:00', hasta: '11:00' };
  assert.deepEqual(dia(d, 'bolson').horas, []);      // 09 y 10 ya los tiene en Puelo
});
