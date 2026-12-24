const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const HUGO = usuario({ dni: '30111222', nombre: 'Hugo Bogado', roles: 'profe', sede: 'bariloche' });
const CAMI = usuario({ dni: '30333444', nombre: 'Camila Romeo', roles: 'profe', sede: 'bariloche' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'bariloche' });
const OTRA = usuario({ dni: '20999000', nombre: 'Olga Paz', roles: 'recepcion', sede: 'puelo' });
const PROFE_SOLO = usuario({ dni: '20123123', nombre: 'Pablo Luna', roles: 'profe', sede: 'puelo' });
const LUNES = '2026-12-14';

function entorno() {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [HUGO, CAMI, RECE, OTRA, PROFE_SOLO] }), hoy: '2026-12-05', ahora: Date.parse('2026-12-05T15:00:00Z') });
  d.repo.hojas.profe_horarios = [
    { profe: 'Hugo Bogado', sede: 'bariloche', dias: '0-4', desde: '12:00', hasta: '17:00' },
    { profe: 'Camila Romeo', sede: 'bariloche', dias: '0-4', desde: '07:00', hasta: '12:00' }];
  return d;
}
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const profes = (d, fecha) => pedir(d, RECE.dni, { accion: 'agenda_dia', fecha, sede: 'bariloche', tipo: 'reevaluacion' }).data.profes.filter(p => p.nombre !== 'Daniel El Khazen').map(p => p.nombre).filter(n => n !== 'Juana' && n !== 'Santiago').sort();
const bloquear = (d, extra, dni) => pedir(d, dni || RECE.dni, Object.assign({ accion: 'agenda_bloqueo_guardar', sede: 'bariloche', profe_dni: HUGO.dni, desde: '2026-12-14', hasta: '2026-12-18' }, extra));

test('recepción carga vacaciones y ese profe deja de ofrecerse solo esos días', () => {
  const d = entorno();
  assert.deepEqual(profes(d, LUNES), ['Camila Romeo', 'Hugo Bogado']);
  assert.equal(bloquear(d, {}).ok, true);
  assert.deepEqual(profes(d, LUNES), ['Camila Romeo']);
  assert.deepEqual(profes(d, '2026-12-18'), ['Camila Romeo']);
  assert.deepEqual(profes(d, '2026-12-21'), ['Camila Romeo', 'Hugo Bogado']);
  const r = pedir(d, RECE.dni, { accion: 'agenda_guardar', fecha: LUNES, sede: 'bariloche', tipo: 'reevaluacion', hora: '13:00', profe_dni: HUGO.dni, socio_id: '1', socio_nombre: 'Ana Paz' });
  assert.equal(r.error, 'sin_lugar');
});

test('quitar las vacaciones lo vuelve a ofrecer; avisa los turnos ya agendados', () => {
  const d = entorno();
  d.repo.hojas.agenda = [{ id: 'ag-1', tipo: 'reevaluacion', sede: 'bariloche', fecha: '2026-12-15', hora: '13:00', profe: 'Hugo Bogado', profe_dni: HUGO.dni, socio_nombre: 'Ana Paz', estado: 'agendado' }];
  const r = bloquear(d, {});
  assert.equal(r.data.afectados.length, 1);
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_bloqueos_ver', sede: 'bariloche' }).data.bloqueos.length, 1);
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_bloqueo_guardar', borrar: r.data.id }).ok, true);
  assert.deepEqual(profes(d, LUNES), ['Camila Romeo', 'Hugo Bogado']);
});

test('reglas: solo su sede, fechas válidas, sin pisarse y un profe no lo carga', () => {
  const d = entorno();
  assert.equal(bloquear(d, {}, OTRA.dni).error, 'prohibido');
  assert.equal(bloquear(d, {}, PROFE_SOLO.dni).error, 'prohibido');
  assert.equal(bloquear(d, { desde: '2026-12-18', hasta: '2026-12-14' }).error, 'datos_invalidos');
  assert.equal(bloquear(d, { profe_dni: PROFE_SOLO.dni }).error, 'datos_invalidos');
  assert.equal(bloquear(d, {}).ok, true);
  assert.equal(bloquear(d, { desde: '2026-12-16', hasta: '2026-12-20' }).error, 'ya_anotado');
});
