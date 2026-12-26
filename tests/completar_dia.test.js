// Que a recepción nunca le falten tareas (30/11/2026)
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const RECE = Object.assign(usuario({ dni: '20000001', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '10:00' });

test('completa hasta la meta con socios que se fueron, sin repetir ni molestar a contactados', () => {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [RECE] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  const fila = (id, condicion_auto, vence) => ({ socio_id: String(id), nombre: 'Socio ' + 'abcdefghijklmnopqrstuvwxyz'[id], sede: 'puelo', condicion_auto, vence });
  d.repo.hojas.profe_planilla = [fila(1, 'ACTIVO', '2026-12-20'), fila(2, 'BAJA', '2026-11-20'), fila(3, 'BAJA', '2026-09-01'), fila(4, 'BAJA', '2026-08-01')];
  d.repo.hojas.registro = [{ ts: '2026-11-20T15:00:00Z', socio_id: '4', dni: RECE.dni }];
  const token = L.manejar({ accion: 'login', dni: RECE.dni, pin: '4831' }, d).data.token;
  const completar = () => L.manejar({ accion: 'completar_dia', token }, d).data.nuevas;
  assert.equal(completar(), 1);                       // solo el 3: el 2 se fue hace poco y al 4 ya lo contactaron
  assert.equal(d.repo.hojas.tareas[0].socio_id, 'antiguo-3');
  assert.equal(completar(), 0);
});

test('nunca completa con socios de un profe de otro turno, aunque no queden del suyo (Emanuel, 04/12/2026)', () => {
  const ARA = Object.assign(usuario({ dni: '20000002', nombre: 'Ara Mañana', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '15:00' });
  const AZUL = Object.assign(usuario({ dni: '20000003', nombre: 'Azul Tarde', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '15:00', hora_fin: '22:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ARA, AZUL] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  d.repo.hojas.profe_planilla = [{ socio_id: '7', nombre: 'Socio de la tarde', sede: 'puelo', condicion_auto: 'BAJA', vence: '2026-09-01', profe_nombre: 'Agustina Ostarriecht' }];
  d.repo.hojas.profe_horarios = [{ profe: 'Agustina Ostarriecht', sede: 'puelo', dias: '0-4', desde: '15:00', hasta: '22:00' }];
  const pedir = u => L.manejar({ accion: 'completar_dia', token: L.manejar({ accion: 'login', dni: u.dni, pin: '4831' }, d).data.token }, d).data.nuevas;
  assert.equal(pedir(ARA), 0);                                   // Ara (mañana) no recibe al socio de Agustina (tarde)
  assert.equal(pedir(AZUL), 1);                                  // Azul sí
  assert.equal(d.repo.hojas.tareas[0].asignado_dni, AZUL.dni);
});

test('«pedir más tareas» suma hasta 10 más con plazos cortos, y solo del turno propio (Emanuel, 04/12/2026)', () => {
  const ARA = Object.assign(usuario({ dni: '20000002', nombre: 'Ara Mañana', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '15:00' });
  const AZUL = Object.assign(usuario({ dni: '20000003', nombre: 'Azul Tarde', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '15:00', hora_fin: '22:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ARA, AZUL] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  d.repo.hojas.profe_planilla = [
    { socio_id: '1', nombre: 'Reciente de Javier', sede: 'puelo', condicion_auto: 'BAJA', vence: '2026-11-10', profe_nombre: 'Javier Larramendy' },
    { socio_id: '2', nombre: 'Reciente de Agustina', sede: 'puelo', condicion_auto: 'BAJA', vence: '2026-11-10', profe_nombre: 'Agustina Ostarriecht' }];
  d.repo.hojas.profe_horarios = [{ profe: 'Javier Larramendy', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }, { profe: 'Agustina Ostarriecht', sede: 'puelo', dias: '0-4', desde: '15:00', hasta: '22:00' }];
  const token = L.manejar({ accion: 'login', dni: ARA.dni, pin: '4831' }, d).data.token;
  // con los plazos normales (30 días) no hay nadie, pero la meta del día no se cumple: se acortan los plazos (15 días) y entra solo el de Javier
  assert.equal(L.manejar({ accion: 'completar_dia', token }, d).data.nuevas, 1);
  assert.equal(d.repo.hojas.tareas[0].socio_id, 'antiguo-1');
  assert.equal(L.manejar({ accion: 'completar_dia', token, mas: true }, d).data.nuevas, 0);     // el de Agustina nunca, aunque lo pida
});

test('la tarea pedida con «pedir más» es voluntaria: suma doble y no baja el cumplimiento (Emanuel, 04/12/2026)', () => {
  const ARA = Object.assign(usuario({ dni: '20000002', nombre: 'Ara Mañana', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '15:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ARA] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  d.repo.hojas.profe_planilla = [{ socio_id: '1', nombre: 'Reciente de Javier', sede: 'puelo', condicion_auto: 'BAJA', vence: '2026-11-10', profe_nombre: 'Javier Larramendy' }];
  d.repo.hojas.profe_horarios = [{ profe: 'Javier Larramendy', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }];
  const token = L.manejar({ accion: 'login', dni: ARA.dni, pin: '4831' }, d).data.token;
  assert.equal(L.manejar({ accion: 'completar_dia', token, mas: true }, d).data.nuevas, 1);
  const t = d.repo.hojas.tareas[0];
  assert.ok(t.id.startsWith('mas-'));
  L.manejar({ accion: 'marcar', token, tarea_id: t.id, canal: 'LL', resultado: 'RESERVA', id_marca: 'm1' }, d);
  const v = L.valoresEnApp(ARA.dni, '2026-12', d.repo.leer('tareas'), d.repo.leer('registro'), [], '2026-12-01');
  assert.equal(v.tareas_total, 0);          // no entra en el cumplimiento
  assert.equal(v.tareas_hechas, 1);         // pero cuenta como hecha
  assert.equal(v.adelantadas, 1);           // y suma el punto extra de adelantada
});

test('«pedir más» sin socios de su turno toma «Socio antiguo» pendientes de su compañera de otro turno (Emanuel, 04/12/2026)', () => {
  const ARA = Object.assign(usuario({ dni: '20000002', nombre: 'Ara Mañana', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '15:00' });
  const AZUL = Object.assign(usuario({ dni: '20000003', nombre: 'Azul Tarde', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '15:00', hora_fin: '22:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ARA, AZUL] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  d.repo.hojas.tareas = [
    { id: 'A1', fecha: '2026-11-25', sede: 'puelo', socio_id: 'antiguo-9', socio_nombre: 'Antiguo 9', tipo: 'Socio antiguo: invitarlo a volver', asignado_dni: AZUL.dni, estado: 'pendiente', pendiente_desde: '2026-11-25' },
    { id: 'C1', fecha: '2026-11-25', sede: 'puelo', socio_id: '5', socio_nombre: 'Otro', tipo: 'Coordinar evaluación', asignado_dni: AZUL.dni, estado: 'pendiente', pendiente_desde: '2026-11-25' }];
  const token = L.manejar({ accion: 'login', dni: ARA.dni, pin: '4831' }, d).data.token;
  assert.equal(L.manejar({ accion: 'completar_dia', token, mas: true }, d).data.nuevas, 1);
  const a1 = d.repo.hojas.tareas.find(t => t.socio_id === 'antiguo-9');
  assert.equal(a1.asignado_dni, ARA.dni);
  assert.ok(a1.id.startsWith('mas-'));
  assert.equal(d.repo.hojas.tareas.find(t => t.id === 'C1').asignado_dni, AZUL.dni);     // las de hablar con el profe nunca se pasan
});

test('«pedir más» funciona con hasta 3 pendientes, no con más (Emanuel, 24/12/2026)', () => {
  const ARA = Object.assign(usuario({ dni: '20000002', nombre: 'Ara Mañana', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '15:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ARA] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  d.repo.hojas.profe_planilla = [{ socio_id: '1', nombre: 'Reciente', sede: 'puelo', condicion_auto: 'BAJA', vence: '2026-11-10', profe_nombre: 'Javier Larramendy' }];
  d.repo.hojas.profe_horarios = [{ profe: 'Javier Larramendy', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }];
  d.repo.hojas.tareas = [{ id: 'P1', fecha: '2026-12-01', sede: 'puelo', socio_id: '5', socio_nombre: 'X', tipo: 'Coordinar evaluación', asignado_dni: ARA.dni, estado: 'pendiente', pendiente_desde: '2026-12-01' }];
  const token = L.manejar({ accion: 'login', dni: ARA.dni, pin: '4831' }, d).data.token;
  for (const n of [2, 3, 4]) d.repo.hojas.tareas.push(Object.assign({}, d.repo.hojas.tareas[0], { id: 'P' + n, socio_id: String(4 + n) }));
  assert.equal(L.manejar({ accion: 'completar_dia', token, mas: true }, d).data.nuevas, 0);     // con 4 pendientes, primero esas
  d.repo.hojas.tareas.pop();
  assert.equal(L.manejar({ accion: 'completar_dia', token, mas: true }, d).data.nuevas, 1);     // con 3, puede adelantar
});

test('la meta que se muestra nunca pide más tareas de las que hay (Emanuel, 24/12/2026)', () => {
  const ARA = Object.assign(usuario({ dni: '20000002', nombre: 'Ara Mañana', roles: 'recepcion', sede: 'puelo' }), { hora_inicio: '08:00', hora_fin: '14:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [ARA] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  d.repo.hojas.tareas = [{ id: 'P1', fecha: '2026-12-01', sede: 'puelo', socio_id: '5', socio_nombre: 'X', tipo: 'Coordinar evaluación', asignado_dni: ARA.dni, estado: 'pendiente', pendiente_desde: '2026-12-01' }];
  const token = L.manejar({ accion: 'login', dni: ARA.dni, pin: '4831' }, d).data.token;
  assert.equal(L.manejar({ accion: 'mi_dia', token }, d).data.hoy.meta, 1);
});

test('una coordinación con «todas las sedes» pide la vista de otra sede; sin eso, no (Emanuel, 04/12/2026)', () => {
  const BELEN = usuario({ dni: '20000009', nombre: 'Belén Coord', roles: 'coordinador,profe', sede: 'bolson' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [BELEN] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  const token = L.manejar({ accion: 'login', dni: BELEN.dni, pin: '4831' }, d).data.token;
  assert.equal(L.manejar({ accion: 'sede', token, sede: 'bariloche' }, d).ok, false);      // solo su sede
  d.repo.hojas.lectura = [{ dni: BELEN.dni, activa: 'true', version: '0', todas: 'true' }];
  assert.equal(L.manejar({ accion: 'sede', token, sede: 'bariloche' }, d).ok, true);
});

test('la PC puede abrirle todas las sedes a una coordinación, solo con la clave (Emanuel, 04/12/2026)', () => {
  const BELEN = usuario({ dni: '20000009', nombre: 'Belén Coord', roles: 'coordinador,profe', sede: 'bolson' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [BELEN] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  assert.equal(L.manejar({ accion: 'lectura_todas_pc', clave: 'mala', dni: BELEN.dni, todas: true }, d).ok, false);
  assert.equal(L.manejar({ accion: 'lectura_todas_pc', clave: 'clave-prueba', dni: BELEN.dni, todas: true }, d).ok, true);
  const token = L.manejar({ accion: 'login', dni: BELEN.dni, pin: '4831' }, d).data.token;
  assert.equal(L.manejar({ accion: 'sede', token, sede: 'bariloche' }, d).ok, true);
});

test('«Coordinar» marcada como agendada queda hecha y se coteja con la Agenda (Emanuel, 04/12/2026)', () => {
  const REC = Object.assign(usuario({ dni: '20000004', nombre: 'Keila Prueba', roles: 'recepcion', sede: 'bariloche' }), { hora_inicio: '07:00', hora_fin: '15:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [REC] }), hoy: '2026-12-01', ahora: Date.parse('2026-12-01T12:00:00Z') });
  const fila = (id, socio) => ({ id, fecha: '2026-12-01', sede: 'bariloche', socio_id: 'eval-' + socio, socio_nombre: 'S' + socio, tipo: 'Coordinar reevaluación', asignado_dni: REC.dni, estado: 'pendiente', pendiente_desde: '2026-12-01' });
  d.repo.hojas.tareas = [fila('T1', '11'), fila('T2', '22'), fila('T3', '33')];
  d.repo.hojas.agenda = [{ id: 'a1', tipo: 'reevaluacion', sede: 'bariloche', fecha: '2026-12-03', hora: '10:00', socio_id: '22', estado: 'agendado' }];
  const token = L.manejar({ accion: 'login', dni: REC.dni, pin: '4831' }, d).data.token;
  const marcar = (id, extra) => L.manejar(Object.assign({ accion: 'marcar', token, tarea_id: id, canal: 'SIN CONTACTO', id_marca: 'm' + id }, extra), d);
  assert.ok(marcar('T1', { resultado: 'AGENDADA', fecha: '2026-12-03' }).ok);       // no figura en la Agenda
  assert.ok(marcar('T2', { resultado: 'AGENDADA', fecha: '2026-12-03' }).ok);       // sí figura
  assert.ok(marcar('T3', { resultado: 'NO CONTESTA' }).ok);
  const reg = d.repo.leer('registro'), tar = d.repo.leer('tareas');
  assert.ok(reg.find(r => r.tarea_id === 'T1').detalle.includes('No figura en la Agenda'));
  assert.ok(!reg.find(r => r.tarea_id === 'T2').detalle.includes('No figura'));
  assert.ok(tar.every(t => t.estado === 'hecha'));                                  // las tres cuentan como hechas
});

test('quien cubre a otra persona ve el cartel de cobertura solo ese día (Emanuel, 04/12/2026)', () => {
  const KEILA = Object.assign(usuario({ dni: '20000005', nombre: 'Keila Almada', roles: 'recepcion', sede: 'bariloche' }), { hora_inicio: '07:00', hora_fin: '15:00' });
  const RUBEN = usuario({ dni: '20000006', nombre: 'Rubén Prueba', roles: 'recepcion', sede: 'bariloche' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [KEILA, RUBEN] }), hoy: '2026-12-05', ahora: Date.parse('2026-12-05T12:00:00Z') });
  const token = L.manejar({ accion: 'login', dni: KEILA.dni, pin: '4831' }, d).data.token;
  assert.equal(L.manejar({ accion: 'mi_dia', token }, d).data.cobertura.titular, 'Rubén');
  const d2 = depsFalsas({ repo: repoFalso({ usuarios: [KEILA, RUBEN] }), hoy: '2026-12-07', ahora: Date.parse('2026-12-07T12:00:00Z') });
  const t2 = L.manejar({ accion: 'login', dni: KEILA.dni, pin: '4831' }, d2).data.token;
  assert.equal(L.manejar({ accion: 'mi_dia', token: t2 }, d2).data.cobertura, null);
});

test('el sábado, quien trabaja ese día recibe apertura y cierre una sola vez (Emanuel, 26/12/2026)', () => {
  const RUBEN = usuario({ dni: '20000006', nombre: 'Rubén Prueba', roles: 'recepcion', sede: 'bariloche' });
  const KEILA = usuario({ dni: '20000005', nombre: 'Keila Almada', roles: 'recepcion', sede: 'bariloche' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [RUBEN, KEILA] }), hoy: '2026-12-26', ahora: Date.parse('2026-12-26T12:00:00Z') });
  d.repo.hojas.liquidacion = [{ dni: RUBEN.dni, mes: 'horas', datos: JSON.stringify({ dias: [6, 6, 6, 6, 6, 4, 0] }) }];
  const pedir = u => L.manejar({ accion: 'completar_dia', token: L.manejar({ accion: 'login', dni: u.dni, pin: '4831' }, d).data.token }, d).data;
  assert.equal(pedir(KEILA).nuevas, 0);
  assert.equal(d.repo.leer('tareas').length, 0);                              // no trabaja los sábados
  assert.deepEqual(Object.assign({}, pedir(RUBEN)), { nuevas: 0, movidas: 2 });
  pedir(RUBEN);
  assert.deepEqual(d.repo.leer('tareas').map(t => t.tipo).join(), 'Apertura del turno,Cierre del turno');
  assert.equal(d.repo.leer('tareas')[0].id, '2026-12-26-bariloche-apertura-20000006-2026-12-26');     // el mismo id que usa la PC
});

test('el sábado es un día más: suma socios hasta la meta de las horas del sábado (Emanuel, 26/12/2026)', () => {
  const RUBEN = Object.assign(usuario({ dni: '20000006', nombre: 'Rubén Prueba', roles: 'recepcion', sede: 'bariloche' }), { hora_inicio: '15:00', hora_fin: '21:00' });
  const d = depsFalsas({ repo: repoFalso({ usuarios: [RUBEN] }), hoy: '2026-12-26', ahora: Date.parse('2026-12-26T12:00:00Z') });
  d.repo.hojas.liquidacion = [{ dni: RUBEN.dni, mes: 'horas', datos: JSON.stringify({ dias: [6, 6, 6, 6, 6, 4, 0] }) }];
  d.repo.hojas.profe_planilla = Array.from({ length: 50 }, (x, i) => ({ socio_id: String(i + 1), nombre: 'Socio ' + i, sede: 'bariloche', condicion_auto: 'BAJA', vence: '2026-09-01' }));
  const token = L.manejar({ accion: 'login', dni: RUBEN.dni, pin: '4831' }, d).data.token;
  assert.equal(L.manejar({ accion: 'completar_dia', token }, d).data.nuevas, 18);        // meta de 4 h sin historial: 20, menos apertura y cierre
  assert.equal(d.repo.leer('tareas').length, 20);
  assert.equal(L.manejar({ accion: 'mi_dia', token }, d).data.hoy.meta, 20);
  assert.equal(L.manejar({ accion: 'completar_dia', token }, d).data.nuevas, 0);
});
