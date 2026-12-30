const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const CAMI = usuario({ dni: '30111222', nombre: 'Camila Paz', roles: 'profe', sede: 'bariloche' });
const SOL = usuario({ dni: '30333444', nombre: 'Sol Carballo', roles: 'profe', sede: 'bariloche' });
const JAVI = usuario({ dni: '20111222', nombre: 'Javier Luna', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'bariloche' });
const COORD = usuario({ dni: '20777888', nombre: 'Coord Uno', roles: 'coordinador', sede: 'puelo' });
const LUNES = '2026-11-30';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [CAMI, SOL, JAVI, RECE, COORD] }), hoy: '2026-11-27', ahora: Date.parse('2026-11-27T15:00:00Z') });
  d.repo.hojas.lectura = [{ dni: COORD.dni, activa: 'true', todas: 'true' }];      // coordina todas las sedes
  d.repo.hojas.profe_horarios = [
    { profe: 'Camila Paz', sede: 'bariloche', dias: '0-4', desde: '07:00', hasta: '12:00' },
    { profe: 'Sol Carballo', sede: 'bariloche', dias: '0-4', desde: '09:00', hasta: '13:00' },
    { profe: 'Javier Luna', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const ver = (d, sede) => pedir(d, COORD.dni, { accion: 'agenda_dia', fecha: LUNES, sede, tipo: 'reevaluacion' }).data;
const reservar = (d, extra) => pedir(d, RECE.dni, Object.assign({ accion: 'agenda_guardar', fecha: LUNES, sede: 'bariloche', tipo: 'reevaluacion', hora: '09:00', profe_dni: CAMI.dni, socio_id: '1', socio_nombre: 'Ana Paz' }, extra));

test('Bariloche ofrece solo sus profes, con las horas de su turno', () => {
  const d = entorno();
  const nombres = ver(d, 'bariloche').profes.map(p => p.nombre).filter(n => n !== 'Juana' && n !== 'Santiago' && n !== 'Daniel El Khazen').sort();
  assert.deepEqual(nombres, ['Camila Paz', 'Sol Carballo']);
  assert.deepEqual(ver(d, 'puelo').profes.map(p => p.nombre).filter(n => n !== 'Juana' && n !== 'Santiago' && n !== 'Daniel El Khazen'), ['Javier Luna']);
  const cami = ver(d, 'bariloche').profes.find(p => p.dni === CAMI.dni);
  assert.deepEqual(cami.horas.map(h => h.hora), ['07:00', '08:00', '09:00', '10:00', '11:00']);
});

test('reservar en Bariloche queda pendiente para Google; cada profe tiene su calendario (Camila, Hugo, Estefanía y Sol)', () => {
  const d = entorno();
  assert.equal(reservar(d, {}).ok, true);
  assert.equal(reservar(d, { profe_dni: SOL.dni, hora: '10:00', socio_id: '2', socio_nombre: 'Beto Gil' }).ok, true);
  const filas = d.repo.leer('agenda');
  assert.deepEqual(filas.map(f => f.sede + f.google_estado), ['barilochependiente', 'barilochependiente']);
  assert.equal(L.agendaCalendarioDe(filas[0]).calendario, 'Cami');
  assert.equal(L.agendaCalendarioDe({ sede: 'bariloche', profe: 'Hugo Bogado' }).calendario, 'Hugo');
  assert.equal(L.agendaCalendarioDe({ sede: 'bariloche', profe: 'Estefanía Eberstein' }).calendario, 'Estefi');
  assert.equal(L.agendaCalendarioDe(filas[1]).calendario, 'Sol');
});

test('un profe de Puelo no se reserva en Bariloche', () => {
  const d = entorno();
  assert.equal(reservar(d, { profe_dni: JAVI.dni }).error, 'sin_lugar');
});

test('las horas para evaluar se ven por sede, y coordinación elige cuál', () => {
  const d = entorno();
  const b = pedir(d, COORD.dni, { accion: 'agenda_franjas_ver', sede: 'bariloche' }).data;
  assert.equal(b.sede, 'bariloche');
  assert.deepEqual(b.sedes, ['puelo', 'bariloche', 'bolson']);
  assert.deepEqual(b.profes.map(p => p.nombre).sort(), ['Camila Paz', 'Sol Carballo']);
  assert.equal(pedir(d, COORD.dni, { accion: 'agenda_franjas_ver' }).data.sede, 'puelo');
});
