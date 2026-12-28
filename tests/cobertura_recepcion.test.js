// Reemplazo de recepción por días de la semana. Datos inventados.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { usuario } = require('./repo_falso');

const LU = usuario({ dni: '40000001', nombre: 'Lucía Prueba', roles: 'recepcion', sede: 'bolson' });
const TANI = usuario({ dni: '40000002', nombre: 'Estanislao Prueba', roles: 'recepcion', sede: 'bolson' });
const AZ = usuario({ dni: '40000003', nombre: 'Azul Prueba', roles: 'recepcion', sede: 'puelo' });
const U = [LU, TANI, AZ];
const t = (o) => Object.assign({ sede: 'bolson', estado: 'pendiente', asignado_dni: LU.dni, tipo: 'Le vence el plan esta semana', cubre: '' }, o);

test('martes y jueves a Azul; lunes, miércoles y viernes a Estanislao', () => {
  const filas = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'].map(fecha => t({ fecha }));
  const propia = t({ fecha: '2026-12-08', asignado_dni: TANI.dni });
  L.aplicarCoberturas(filas.concat(propia), U, '2026-12-08');
  assert.deepEqual(filas.map(x => x.asignado_dni), [AZ.dni, TANI.dni, AZ.dni, TANI.dni, TANI.dni]);
  assert.ok(filas.every(x => x.cubre === LU.dni));
  assert.equal(propia.cubre, '');
});

test('lo que no se hizo pasa a quien toca hoy; la apertura de ayer no; al terminar vuelve a la titular', () => {
  const vieja = t({ fecha: '2026-12-08' }), apertura = t({ fecha: '2026-12-08', tipo: 'Apertura del turno' });
  const filas = [vieja, apertura];
  L.aplicarCoberturas(filas, U, '2026-12-08');
  L.aplicarCoberturas(filas, U, '2026-12-09');
  assert.equal(vieja.asignado_dni, TANI.dni);
  assert.equal(apertura.asignado_dni, AZ.dni);
  L.aplicarCoberturas(filas, U, '2026-12-17');
  assert.equal(vieja.asignado_dni, LU.dni);
  assert.equal(vieja.cubre, '');
});

test('el cartel solo sale el día que le toca', () => {
  const filas = [t({ fecha: '2026-12-08' })];
  L.aplicarCoberturas(filas, U, '2026-12-08');
  const c = L.coberturaRecepcionDe(AZ, U, filas, '2026-12-08');
  assert.equal(c.titular, 'Lucía');
  assert.equal(c.dias, 'martes y jueves');
  assert.equal(c.tareas, 1);
  assert.equal(L.coberturaRecepcionDe(AZ, U, filas, '2026-12-09'), null);
});

// Regla de Emanuel (28/12/2026): las tareas de una recepcionista las hace quien la cubre, según lo anotado en «Coberturas y cambios de turno»
const KE = usuario({ dni: '40000004', nombre: 'Keila Prueba', roles: 'recepcion', sede: 'bariloche' });
const RU = usuario({ dni: '40000005', nombre: 'Rubén Prueba', roles: 'recepcion', sede: 'bariloche' });
const fila = fecha => ({ id: 'C-' + fecha, fecha, titular_dni: KE.dni, cubre_dni: RU.dni, horas: '7' });
const deKe = o => t(Object.assign({ sede: 'bariloche', asignado_dni: KE.dni, fecha: '2026-12-28' }, o));

test('regla 28/12: lo anotado en Coberturas mueve las tareas a quien cubre, de cualquier sede, y después vuelven', () => {
  const filas = ['2026-12-31', '2027-01-04'].map(fila).concat(fila('2026-12-28'));
  const propia = deKe({}), online = deKe({ sede: 'bolson' }), deRuben = deKe({ asignado_dni: RU.dni });
  const tareas = [propia, online, deRuben], U2 = [KE, RU];
  assert.equal(L.aplicarCoberturas(tareas, U2, '2026-12-28', filas), 2);
  assert.deepEqual(tareas.map(x => x.asignado_dni), [RU.dni, RU.dni, RU.dni]);
  assert.equal(online.cubre, KE.dni);
  assert.equal(deRuben.cubre, '');
  assert.equal(L.aplicarCoberturas(tareas, U2, '2026-12-28', filas), 0);
  L.aplicarCoberturas(tareas, U2, '2027-01-02', filas);                 // sábado en el medio: quedan con quien cubre
  assert.equal(propia.asignado_dni, RU.dni);
  L.aplicarCoberturas(tareas, U2, '2027-01-05', filas);                 // volvió
  assert.equal(propia.asignado_dni, KE.dni);
  assert.equal(propia.cubre, '');
  assert.equal(deRuben.asignado_dni, RU.dni);
});

test('regla 28/12: si se borra la cobertura, las tareas vuelven a la titular', () => {
  const tarea = deKe({}), U2 = [KE, RU];
  L.aplicarCoberturas([tarea], U2, '2026-12-28', [fila('2026-12-28')]);
  L.aplicarCoberturas([tarea], U2, '2026-12-28', []);
  assert.equal(tarea.asignado_dni, KE.dni);
});

test('regla 28/12: el cartel junta los días seguidos anotados', () => {
  const U2 = [KE, RU], tarea = deKe({}), filas = ['2026-12-28', '2026-12-29', '2026-12-31', '2027-01-04'].map(fila);
  L.aplicarCoberturas([tarea], U2, '2026-12-28', filas);
  const c = L.coberturaRecepcionDe(RU, U2, [tarea], '2026-12-28', filas);
  assert.equal(c.titular, 'Keila');
  assert.equal(c.hasta, '2027-01-04');
  assert.equal(c.tareas, 1);
});

// Emanuel, 28/12/2026: Lucía no podía poner a Rubén cubriendo a Keila en «Vacaciones y reemplazos»
const { repoFalso, depsFalsas } = require('./repo_falso');
const conVacaciones = () => {
  const COORD = usuario({ dni: '40000006', nombre: 'Coordina Prueba', roles: 'recepcion,coordinador,admin', sede: 'bolson' });
  const repo = repoFalso({ usuarios: [KE, RU, COORD], tareas: [deKe({})] });
  return { repo, deps: depsFalsas({ repo, hoy: '2026-12-28' }), COORD };
};

test('regla 28/12: a una recepcionista se le carga quién la cubre en Vacaciones; de ahí salen las tareas, las horas y el cartel', () => {
  const { repo, deps, COORD } = conVacaciones();
  L.sesion = () => ({ usuario: COORD, usuarios: repo.leer('usuarios') });
  const r = L.profeAusenciaGuardar({ profe_dni: KE.dni, desde: '2026-12-28', hasta: '2027-01-03', tipo: 'vacaciones', cubren: [{ profe_dni: RU.dni }] }, deps);
  assert.equal(r.ausencia.reemplazo, 'Rubén Prueba');
  assert.equal(repo.leer('tareas')[0].asignado_dni, RU.dni);      // en el momento
  const filas = L.recepcionCubierta(deps);
  assert.deepEqual(filas.map(f => f.fecha), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
  assert.equal(filas[0].horas, '6');
  assert.equal(filas[4].horas, '0');                              // feriado: no suma horas, las tareas igual las tiene Rubén
  assert.ok(filas.every(f => f.titular_dni === KE.dni && f.cubre_dni === RU.dni && f.descuenta === 'false'));
  assert.equal(L.liqCoberturasDe(filas, RU.dni, '2026-12').ajuste, 24);
  L.profeAusenciaGuardar({ borrar: r.ausencia.id }, deps);
  assert.equal(repo.leer('tareas')[0].asignado_dni, KE.dni);
  assert.equal(L.recepcionCubierta(deps).length, 0);
});

test('regla 28/12: la franja cargada manda en las horas y lo anotado a mano ese día no se repite', () => {
  const { repo, deps } = conVacaciones();
  repo.escribir('profe_ausencias', [{ id: 'a', profe: KE.nombre, profe_dni: KE.dni, desde: '2026-12-28', hasta: '2026-12-29', tipo: 'vacaciones', cubren: JSON.stringify([{ profe: RU.nombre, profe_dni: RU.dni, desde: '2026-12-28', hasta: '2026-12-29', hora_desde: '08:00', hora_hasta: '11:30' }]) }]);
  repo.escribir('coberturas', [fila('2026-12-29')]);
  assert.deepEqual(L.recepcionCubierta(deps).map(f => f.fecha + ' ' + f.horas), ['2026-12-29 7', '2026-12-28 3.5']);
});
