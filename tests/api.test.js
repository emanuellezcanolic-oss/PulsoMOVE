const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const MIN15 = 15 * 60 * 1000;
const INICIO_REAL_VERDADERO = L.INICIO_REAL;
L.INICIO_REAL = '2000-01-01';   // las pruebas viejas usan fechas de la semana de práctica
const conInicioReal = f => { L.INICIO_REAL = INICIO_REAL_VERDADERO; try { f(); } finally { L.INICIO_REAL = '2000-01-01'; } };

function entorno(usuarios = [usuario()], extra = {}) {
  return depsFalsas({ repo: repoFalso({ usuarios, ...extra }) });
}
const pedir = (d, req) => L.manejar(req, d);
const entrar = (d, dni = '30123456', pin = '4831') => pedir(d, { accion: 'login', dni, pin }).data.token;

// ---------- Task 3: login ----------

test('login correcto con DNI con puntos', () => {
  const d = entorno();
  const r = pedir(d, { accion: 'login', dni: '30.123.456', pin: '4831' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.nombre, 'Ana Prueba');
  assert.deepEqual(r.data.roles, ['recepcion']);
  assert.equal(r.data.debe_cambiar_pin, false);
  assert.equal(L.leerToken(r.data.token, d.t, 's', d.hmac), '30123456');
});

test('PIN mal suma intento', () => {
  const d = entorno();
  assert.deepEqual(pedir(d, { accion: 'login', dni: '30123456', pin: '0907' }), { ok: false, error: 'credenciales' });
  assert.equal(d.repo.hojas.usuarios[0].intentos, '1');
});

test('DNI inexistente → credenciales', () => {
  assert.equal(pedir(entorno(), { accion: 'login', dni: '1', pin: '4831' }).error, 'credenciales');
});

test('5 fallos bloquean 15 minutos', () => {
  const d = entorno();
  for (let i = 0; i < 5; i++) pedir(d, { accion: 'login', dni: '30123456', pin: '0907' });
  assert.equal(d.repo.hojas.usuarios[0].bloqueado_hasta, String(d.t + MIN15));
  assert.equal(pedir(d, { accion: 'login', dni: '30123456', pin: '4831' }).error, 'bloqueado');
  d.t += MIN15 + 1;
  assert.ok(pedir(d, { accion: 'login', dni: '30123456', pin: '4831' }).ok);
  assert.equal(d.repo.hojas.usuarios[0].intentos, '0');
});

test('usuario inactivo → credenciales', () => {
  const d = entorno([usuario({ activo: false })]);
  assert.equal(pedir(d, { accion: 'login', dni: '30123456', pin: '4831' }).error, 'credenciales');
});

test('debe cambiar PIN antes de usar la app', () => {
  const d = entorno([usuario({ debe_cambiar_pin: true })]);
  const r = pedir(d, { accion: 'login', dni: '30123456', pin: '4831' });
  assert.equal(r.data.debe_cambiar_pin, true);
  assert.equal(pedir(d, { accion: 'mis_tareas', token: r.data.token }).error, 'debe_cambiar_pin');
});

test('cambiar_pin', () => {
  const d = entorno([usuario({ debe_cambiar_pin: true })]);
  const token = entrar(d);
  assert.equal(pedir(d, { accion: 'cambiar_pin', token, pin_nuevo: '1111' }).error, 'pin_invalido');
  assert.equal(pedir(d, { accion: 'cambiar_pin', token, pin_nuevo: '4831' }).error, 'pin_invalido');
  assert.ok(pedir(d, { accion: 'cambiar_pin', token, pin_nuevo: '0907' }).ok);
  assert.equal(d.repo.hojas.usuarios[0].debe_cambiar_pin, 'false');
  assert.equal(pedir(d, { accion: 'login', dni: '30123456', pin: '4831' }).error, 'credenciales');
  assert.ok(pedir(d, { accion: 'login', dni: '30123456', pin: '0907' }).ok);
});

test('sin token o token vencido → sin_sesion', () => {
  const d = entorno();
  assert.equal(pedir(d, { accion: 'mis_tareas' }).error, 'sin_sesion');
  const token = entrar(d);
  d.t += 10 * 3600 * 1000 + 1;
  assert.equal(pedir(d, { accion: 'mis_tareas', token }).error, 'sin_sesion');
});

test('token de usuario desactivado → sin_sesion', () => {
  const d = entorno();
  const token = entrar(d);
  d.repo.hojas.usuarios[0].activo = 'false';
  assert.equal(pedir(d, { accion: 'mis_tareas', token }).error, 'sin_sesion');
});

test('acción desconocida o pedido raro → datos_invalidos', () => {
  const d = entorno();
  assert.equal(pedir(d, { accion: 'borrar_todo' }).error, 'datos_invalidos');
  assert.equal(pedir(d, null).error, 'datos_invalidos');
});

// ---------- Task 4: mis tareas y marcar ----------

function tarea(o) {
  return { id: 'T1', fecha: '2026-11-09', sede: 'bolson', socio_id: '501', socio_nombre: 'Socio Uno', profe: 'Profe A',
           tipo: 'Vence en 7 días', prioridad: '2', situacion: 'Vence el 12/11', accion: 'Llamar', ultima_anotacion: '',
           asignado_dni: '30123456', pendiente_desde: '2026-11-09', estado: 'pendiente', hecha_en: '', ...o };
}
const OTRA = usuario({ dni: '28999888', nombre: 'Beto Prueba', turno: 'tarde', pin: '0907' });

test('mis_tareas: propias pendientes y de hoy, ordenadas', () => {
  const d = entorno([usuario(), OTRA], { tareas: [
    tarea({ id: 'hoy-b', socio_nombre: 'Zoe', prioridad: '1' }),
    tarea({ id: 'hoy-a', socio_nombre: 'Ana', prioridad: '1' }),
    tarea({ id: 'vieja', fecha: '2026-11-05', pendiente_desde: '2026-11-05', prioridad: '3' }),
    tarea({ id: 'hecha-hoy', estado: 'hecha', prioridad: '4' }),
    tarea({ id: 'hecha-ayer', fecha: '2026-11-06', estado: 'hecha' }),
    tarea({ id: 'cerrada', estado: 'cerrada' }),
    tarea({ id: 'ajena', asignado_dni: '28999888' }),
  ] });
  const r = pedir(d, { accion: 'mis_tareas', token: entrar(d) });
  assert.equal(r.data.hoy, '2026-11-09');
  assert.deepEqual(r.data.tareas.map(t => t.id), ['hoy-a', 'hoy-b', 'vieja', 'hecha-hoy']);
  assert.equal(r.data.tareas[2].dias_pendiente, 2);
});

test('marcar: ajena, inexistente, válida', () => {
  const d = entorno([usuario(), OTRA], { tareas: [tarea({}), tarea({ id: 'T2', asignado_dni: '28999888' })], registro: [] });
  const token = entrar(d);
  const m = { accion: 'marcar', token, canal: 'LL', resultado: 'RESERVA', detalle: 'Jueves 18 h' };
  assert.equal(pedir(d, { ...m, tarea_id: 'T2', id_marca: 'a' }).error, 'prohibido');
  assert.equal(pedir(d, { ...m, tarea_id: 'NO', id_marca: 'b' }).error, 'no_existe');
  assert.equal(pedir(d, { ...m, tarea_id: 'T1', id_marca: 'c', resultado: 'VUELVE' }).error, 'datos_invalidos');
  assert.ok(pedir(d, { ...m, tarea_id: 'T1', id_marca: 'c' }).ok);
  const reg = d.repo.hojas.registro;
  assert.equal(reg.length, 1);
  assert.equal(reg[0].socio_id, '501');
  assert.equal(reg[0].tipo, 'Vence en 7 días');
  assert.equal(reg[0].dni, '30123456');
  assert.equal(reg[0].sede, 'bolson');
  assert.equal(reg[0].fecha_tarea, '2026-11-09');
  assert.equal(d.repo.hojas.tareas[0].estado, 'hecha');
  assert.ok(d.repo.hojas.tareas[0].hecha_en);
});

test('marcar: con dos filas del mismo id (datos viejos) cierra la pendiente, no la hecha', () => {
  const d = entorno([usuario()], { tareas: [tarea({ estado: 'hecha', hecha_en: '2026-11-24T15:00:00.000Z' }), tarea({})], registro: [] });
  const m = { accion: 'marcar', token: entrar(d), tarea_id: 'T1', canal: 'LL', resultado: 'RESERVA', id_marca: 'dup1' };
  assert.ok(pedir(d, m).ok);
  assert.deepEqual(d.repo.hojas.tareas.map(t => t.estado), ['hecha', 'hecha']);
  assert.notEqual(d.repo.hojas.tareas[1].hecha_en, '');
});

test('marcar: mismo id_marca dos veces → una fila; corrección agrega otra', () => {
  const d = entorno([usuario()], { tareas: [tarea({})], registro: [] });
  const m = { accion: 'marcar', token: entrar(d), tarea_id: 'T1', canal: 'LL', resultado: 'RESERVA' };
  assert.ok(pedir(d, { ...m, id_marca: 'x1' }).ok);
  assert.ok(pedir(d, { ...m, id_marca: 'x1' }).ok);
  assert.equal(d.repo.hojas.registro.length, 1);
  assert.ok(pedir(d, { ...m, id_marca: 'x2', resultado: 'NO CONTESTA' }).ok);
  assert.equal(d.repo.hojas.registro.length, 2);
  assert.equal(d.repo.hojas.tareas[0].estado, 'hecha');
});

test('marcar sin id_marca → datos_invalidos', () => {
  const d = entorno([usuario()], { tareas: [tarea({})], registro: [] });
  assert.equal(pedir(d, { accion: 'marcar', token: entrar(d), tarea_id: 'T1', canal: 'LL', resultado: 'RESERVA' }).error, 'datos_invalidos');
});

// ---------- Task 5: pipeline ----------

const lote = () => [
  { sede: 'bolson', socio_id: '501', socio_nombre: 'Socio Uno', profe: 'P', tipo: 'Riesgo alto', prioridad: '5',
    situacion: 's', accion: 'a', ultima_anotacion: '', asignado_dni: '30123456' },
  { sede: 'bolson', socio_id: '502', socio_nombre: 'Socio Dos', profe: 'P', tipo: 'Riesgo alto', prioridad: '5',
    situacion: 's', accion: 'a', ultima_anotacion: '', asignado_dni: '30123456' },
];

test('pipeline: clave mala → clave', () => {
  const d = entorno();
  for (const accion of ['cargar_tareas', 'bajar_registro', 'usuarios_resumen']) {
    assert.equal(pedir(d, { accion, clave: 'mala' }).error, 'clave', accion);
    assert.equal(pedir(d, { accion }).error, 'clave', accion);
  }
});

test('cargar_tareas dos veces el mismo día no duplica', () => {
  const d = entorno();
  const r1 = pedir(d, { accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '2026-11-09', tareas: lote(), cerrar: [] });
  assert.deepEqual(r1.data, { nuevas: 2, actualizadas: 0, cerradas: 0 });
  const r2 = pedir(d, { accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '2026-11-09', tareas: lote() });
  assert.deepEqual(r2.data, { nuevas: 0, actualizadas: 2, cerradas: 0 });
  assert.equal(d.repo.hojas.tareas.length, 2);
  const r3 = pedir(d, { accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '2026-11-09', tareas: [], cerrar: [{ sede: 'bolson', socio_id: '502' }] });
  assert.equal(r3.data.cerradas, 1);
});

test('cargar_tareas valida fecha y lista', () => {
  const d = entorno();
  assert.equal(pedir(d, { accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '09/11', tareas: [] }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '2026-11-09', tareas: 'x' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '2026-11-09', tareas: [{ sede: 'bolson' }] }).error, 'datos_invalidos');
});

test('bajar_registro filtra por ts', () => {
  const d = entorno([usuario()], { registro: [{ id_marca: 'a', ts: '2026-11-06T15:00:00.000Z' }, { id_marca: 'b', ts: '2026-11-09T12:00:00.000Z' }] });
  const r = pedir(d, { accion: 'bajar_registro', clave: 'clave-prueba', desde: '2026-11-07T00:00:00.000Z' });
  assert.deepEqual(r.data.filas.map(f => f.id_marca), ['b']);
});

test('usuarios_resumen sin hash ni sal y solo activos', () => {
  const d = entorno([usuario(), usuario({ dni: '27000111', activo: false })]);
  const r = pedir(d, { accion: 'usuarios_resumen', clave: 'clave-prueba' });
  assert.deepEqual(r.data.map(u => u.dni), ['30123456']);
  // Lleva el horario y lo que ya tiene cargado cada día: con eso el proceso de la PC reparte sin pasarse de la meta
  assert.deepEqual(Object.keys(r.data[0]).sort(), ['dni', 'hora_fin', 'hora_inicio', 'nombre', 'pendientes_por_fecha', 'roles', 'sede', 'turno']);
  assert.ok(!('pin_hash' in r.data[0]) && !('sal' in r.data[0]));
});

test('usuarios_resumen cuenta lo pendiente de cada día, no lo hecho ni lo de otra persona', () => {
  const t = (id, dni, fecha, estado) => ({ id, fecha, sede: 'bolson', socio_id: id, socio_nombre: 'S', tipo: 'Socio nuevo',
    asignado_dni: dni, pendiente_desde: fecha, estado, hecha_en: estado === 'hecha' ? fecha + 'T15:00:00.000Z' : '' });
  const d = entorno([usuario(), usuario({ dni: '28999888', nombre: 'Otra' })], { tareas: [
    t('a', '30123456', '2026-11-09', 'pendiente'),
    t('b', '30123456', '2026-11-09', 'pendiente'),
    t('c', '30123456', '2026-11-10', 'pendiente'),
    t('d', '30123456', '2026-11-09', 'hecha'),
    t('e', '28999888', '2026-11-09', 'pendiente'),
  ] });
  const r = pedir(d, { accion: 'usuarios_resumen', clave: 'clave-prueba' });
  const mia = r.data.find(u => u.dni === '30123456');
  assert.deepEqual(mia.pendientes_por_fecha, { '2026-11-09': 2, '2026-11-10': 1 });
  assert.deepEqual(r.data.find(u => u.dni === '28999888').pendientes_por_fecha, { '2026-11-09': 1 });
});

// ---------- Reservas de los próximos días ----------

const franja = (f, hora, nombres = '', sede = 'bolson') => ({ sede, tipo: 'franja', fecha: f, hora,
  clase: 'Entrenamiento Personalizado', profe: 'Belén', horario_id: `${f}-${hora}`, cupo: 15, reservas: nombres ? nombres.split(' | ').length : 0, nombres });

test('cargar_proximas pisa solo el tramo que trae y conserva el resto', () => {
  const d = entorno();
  pedir(d, { accion: 'cargar_proximas', clave: 'clave-prueba', desde: '2026-11-10', hasta: '2026-11-17',
    filas: [franja('2026-11-10', '08:00', 'Juan Paz'), franja('2026-11-16', '19:00', 'Rosa Medina'),
            { sede: 'bolson', tipo: 'sin_reserva', fecha: '', hora: '19:00', nombres: 'Ana Ruiz', reservas: 4, cupo: 0 }] });
  // una corrida corta de hoy y mañana no puede borrar la semana que viene ni la lista de quien no reservó
  const r = pedir(d, { accion: 'cargar_proximas', clave: 'clave-prueba', desde: '2026-11-10', hasta: '2026-11-11',
    filas: [franja('2026-11-10', '08:00', 'Juan Paz | Rosa Medina')] });
  assert.ok(r.ok, JSON.stringify(r));
  const h = d.repo.hojas.proximas;
  assert.deepEqual(h.filter(f => f.tipo === 'franja').map(f => [f.fecha, f.nombres]),
    [['2026-11-16', 'Rosa Medina'], ['2026-11-10', 'Juan Paz | Rosa Medina']]);
  assert.equal(h.filter(f => f.tipo === 'sin_reserva').length, 1);
});

test('cargar_proximas valida las fechas y la lista', () => {
  const d = entorno();
  assert.equal(pedir(d, { accion: 'cargar_proximas', clave: 'clave-prueba', desde: 'ayer', hasta: '2026-11-11', filas: [] }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'cargar_proximas', clave: 'clave-prueba', desde: '2026-11-10', hasta: '2026-11-11' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'cargar_proximas', clave: 'mala', desde: '2026-11-10', hasta: '2026-11-11', filas: [] }).error, 'clave');
});

test('ocupacion_ver da a recepción lo que viene en su sede, sin lo que ya pasó ni lo de otra sede', () => {
  const d = entorno([usuario()], { proximas: [
    franja('2026-11-08', '08:00', 'Ayer Pasado'),
    franja('2026-11-10', '19:00', 'Juan Paz | Rosa Medina'),
    franja('2026-11-12', '07:00'),
    franja('2026-11-11', '09:00', 'Otra Sede', 'puelo'),
  ] });
  const r = pedir(d, { accion: 'ocupacion_ver', token: entrar(d) });
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(r.data.proximas.map(f => [f.fecha, f.hora, f.nombres]),
    [['2026-11-10', '19:00', 'Juan Paz | Rosa Medina'], ['2026-11-12', '07:00', '']]);
  assert.equal(r.data.sede, 'bolson');
});

// ---------- Task 6: sede, alertas, reasignar, garantía ----------

const COORD = usuario({ dni: '25111222', nombre: 'Coord Bolson', pin: '0907', roles: 'recepcion,coordinador' });
const COORD_PUELO = usuario({ dni: '25333444', nombre: 'Coord Puelo', pin: '0907', sede: 'puelo', roles: 'coordinador' });
const ADMIN = usuario({ dni: '20000001', nombre: 'Admin', pin: '0907', sede: 'bolson', roles: 'admin' });
const TARDE = usuario({ dni: '28999888', nombre: 'Beto Prueba', pin: '0907', turno: 'tarde' });
const DE_PUELO = usuario({ dni: '26555666', nombre: 'Ceci Puelo', pin: '0907', sede: 'puelo' });

function equipo(extra = {}) {
  return entorno([usuario(), TARDE, COORD, COORD_PUELO, ADMIN, DE_PUELO], { registro: [], garantia: [], ...extra });
}

test('sede: alertas desde 2 días hábiles', () => {
  const d = equipo({ tareas: [
    tarea({ id: 'jue', fecha: '2026-11-05', pendiente_desde: '2026-11-05' }),
    tarea({ id: 'vie', fecha: '2026-11-06', pendiente_desde: '2026-11-06' }),
    tarea({ id: 'hecha', estado: 'hecha', hecha_en: '2026-11-09T13:00:00.000Z' }),
    tarea({ id: 'puelo', sede: 'puelo', asignado_dni: '26555666', pendiente_desde: '2026-11-02' }),
  ] });
  const r = pedir(d, { accion: 'sede', token: entrar(d, '25111222', '0907') });
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(r.data.alertas.map(t => t.id), ['jue']);
  assert.equal(r.data.alertas[0].dias_pendiente, 2);
  assert.equal(r.data.alertas[0].asignado_nombre, 'Ana Prueba');
  const ana = r.data.personas.find(p => p.dni === '30123456');
  assert.deepEqual([ana.hechas_hoy, ana.pendientes_hoy, ana.hechas_semana], [1, 2, 1]);
  assert.ok(!r.data.personas.some(p => p.sede === 'puelo' || p.dni === '26555666'));
});

test('reconocimientos: recepción registra con nombre y apellido, autoriza solo admin', () => {
  const d = equipo({ tareas: [] });
  const ana = entrar(d);
  assert.equal(pedir(d, { accion: 'beneficio_crear', token: ana, socio_nombre: 'Marta', nuevo_socio: 'Juan Paz' }).error, 'datos_invalidos');
  const r = pedir(d, { accion: 'beneficio_crear', token: ana, socio_nombre: 'Marta Quiroga', nuevo_socio: 'Juan Paz' });
  assert.equal(r.ok, true);
  const coord = entrar(d, '25111222', '0907'), adm = entrar(d, '20000001', '0907');
  assert.deepEqual(pedir(d, { accion: 'sede', token: coord }).data.beneficios, []);
  assert.equal(pedir(d, { accion: 'beneficio_decidir', token: coord, id: r.data.id, estado: 'aprobada' }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'beneficio_decidir', token: ana, id: r.data.id, estado: 'aprobada' }).error, 'prohibido');
  const vista = () => pedir(d, { accion: 'sede', token: adm, sede: 'bolson' }).data.beneficios;
  assert.equal(vista()[0].nuevo_socio, 'Juan Paz');
  assert.equal(pedir(d, { accion: 'beneficio_decidir', token: adm, id: r.data.id, estado: 'aprobada' }).ok, true);
  assert.equal(vista()[0].estado, 'aprobada');
  pedir(d, { accion: 'beneficio_decidir', token: adm, id: r.data.id, estado: 'aplicada' });
  assert.equal(vista().length, 0);
});

test('stock: recepción cuenta y coordinación ve el último conteo', () => {
  const t = tarea({ id: 's', sede: 'bolson', socio_id: 'stock-1', tipo: 'Controlar stock', asignado_dni: '30123456', fecha: '2026-11-09' });
  const d = equipo({ tareas: [t], stock: [{ ts: '2026-11-01T10:00:00.000Z', fecha: '2026-11-01', sede: 'bolson', dni: 'x', nombre: 'Otra', producto: 'Shaker ENA', cantidad: '9' }, { ts: '2026-11-01T10:00:00.000Z', fecha: '2026-11-01', sede: 'puelo', dni: 'x', nombre: 'Otra', producto: 'Café', cantidad: '4' }] });
  const ana = entrar(d);
  const base = { accion: 'marcar', token: ana, tarea_id: 's', canal: 'PR', resultado: 'HECHO' };
  assert.equal(pedir(d, { ...base, id_marca: 'a' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { ...base, id_marca: 'b', stock: [{ producto: 'Shaker ENA', cantidad: 'dos' }] }).error, 'datos_invalidos');
  assert.equal(pedir(d, { ...base, id_marca: 'c', stock: [{ producto: 'Shaker ENA', cantidad: 2 }] }).ok, true);
  const adm = pedir(d, { accion: 'sede', token: entrar(d, '20000001', '0907'), sede: 'bolson' }).data.stock;
  assert.deepEqual(adm.map(f => [f.sede, f.producto, f.cantidad]), [['bolson', 'Shaker ENA', '2'], ['puelo', 'Café', '4']]);
  assert.deepEqual(pedir(d, { accion: 'sede', token: entrar(d, '25111222', '0907') }).data.stock.map(f => f.sede), ['bolson']);
});

test('reconocimientos: lo que elige el socio llega a quien autoriza', () => {
  const t = tarea({ id: 'f', sede: 'bolson', socio_id: 'constancia-7', tipo: 'Felicitar por la constancia', asignado_dni: '30123456', fecha: '2026-11-09' });
  const d = equipo({ tareas: [t] });
  pedir(d, { accion: 'cargar_beneficios', clave: 'clave-prueba', filas: [{ id: 'constancia-7-2026-11-09', sede: 'bolson', socio_nombre: 'Ana Paz', detalle: '14 días con QR' }] });
  const r = pedir(d, { accion: 'marcar', token: entrar(d), id_marca: 'm', tarea_id: 'f', canal: 'PR', resultado: 'ELIGIÓ PRODUCTO', detalle: 'Proteína' });
  assert.equal(r.ok, true);
  assert.equal(d.repo.leer('beneficios')[0].detalle, '14 días con QR · Eligió producto: Proteína');
});

test('reconocimientos: la constancia que llega dos veces se guarda una', () => {
  const d = equipo({ tareas: [] });
  const carga = () => pedir(d, { accion: 'cargar_beneficios', clave: 'clave-prueba', filas: [{ id: 'constancia-7-2026-11-09', sede: 'bolson', socio_nombre: 'Ana Paz', detalle: '14 días' }] });
  assert.equal(carga().data.nuevos, 1);
  assert.equal(carga().data.nuevos, 0);
  assert.equal(d.repo.leer('beneficios')[0].tipo, 'constancia');
});

test('uso: registra por persona y solo lo ve quien coordina sin atender recepción', () => {
  const d = equipo({ tareas: [] });
  d.t = Date.parse('2026-11-09T14:00:00Z');
  const ana = entrar(d);
  assert.equal(pedir(d, { accion: 'uso', token: ana, fecha: '2026-11-09', activos: [660, 661], quieta: [662], otra: [] }).ok, true);
  assert.equal(pedir(d, { accion: 'uso', token: ana, fecha: 'x', activos: [1] }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'uso', fecha: '2026-11-09', activos: [1] }).ok, false);
  assert.equal(d.repo.leer('uso').length, 1);
  assert.equal(d.repo.leer('uso')[0].dni, '30123456');
  const adm = entrar(d, '20000001', '0907');
  const persona = r => r.data.personas.find(p => p.dni === '30123456');
  const rend = pedir(d, { accion: 'rendimiento', token: adm, sede: 'bolson' });
  assert.equal(persona(rend).uso[0].activo >= 0, true);
  assert.equal(persona(rend).uso[0].con_senal, true);
  assert.ok(persona(pedir(d, { accion: 'sede', token: adm, sede: 'bolson' })).en_vivo);
  const coordQueAtiende = entrar(d, '25111222', '0907');
  assert.equal(persona(pedir(d, { accion: 'rendimiento', token: coordQueAtiende })).uso, undefined);
  assert.equal(persona(pedir(d, { accion: 'rendimiento', token: coordQueAtiende })).tiempos, undefined);
  assert.equal(persona(pedir(d, { accion: 'sede', token: coordQueAtiende })).en_vivo, undefined);
  d.repo.hojas.usuarios.find(u => u.dni === '25111222').roles = 'recepcion,coordinador,admin';
  assert.ok(persona(pedir(d, { accion: 'rendimiento', token: coordQueAtiende })).uso, 'admin que atiende recepción, como Lucía');
  d.repo.hojas.usuarios.find(u => u.dni === '25111222').roles = 'recepcion,coordinador';
  const propia = pedir(d, { accion: 'rendimiento', token: ana }).data.personas[0];
  assert.equal(propia.uso, undefined);
  assert.equal(propia.tiempos, undefined);
});

test('uso: lo verificado por el proceso diario no cuenta como tiempo de la persona', () => {
  const d = equipo({ tareas: [] });
  d.t = Date.parse('2026-11-09T14:00:00Z');
  d.repo.agregar('registro', { dni: '30123456', ts: '2026-11-09T09:00:00.000Z', resultado: 'VERIFICADO EN MOVE', tipo: 'Entrena en otra sede', segundos: '' });
  const adm = entrar(d, '20000001', '0907');
  assert.equal(pedir(d, { accion: 'rendimiento', token: adm, sede: 'bolson' }).data.personas.find(p => p.dni === '30123456').tiempos.por_dia.length, 0);
});

test('otra sede: lo que marca recepción no cuenta hasta que MOVE muestra el cambio', () => {
  const t = tarea({ id: 'x', sede: 'bariloche', socio_id: 'sede-7', tipo: 'Entrena en otra sede', asignado_dni: '30123456', fecha: '2026-11-09' });
  const d = equipo({ tareas: [t] });
  d.t = Date.parse('2026-11-09T15:00:00Z');
  const token = entrar(d);
  assert.equal(pedir(d, { accion: 'marcar', token, id_marca: 'm1', tarea_id: 'x', canal: 'PR', resultado: 'CORREGIDO' }).ok, true);
  const brujula = () => pedir(d, { accion: 'mi_dia', token }).data.medallas.find(m => m.clave === 'brujula').actual;
  assert.equal(brujula(), 0);
  assert.equal(pedir(d, { accion: 'marcar', token, id_marca: 'm2', tarea_id: 'x', canal: 'PR', resultado: 'VERIFICADO EN MOVE' }).error, 'datos_invalidos');
  const avisar = () => pedir(d, { accion: 'cargar_tareas', clave: 'clave-prueba', fecha: '2026-11-09', tareas: [], cerrar: [{ sede: 'bariloche', socio_id: 'sede-7', verificada: true }] });
  avisar();
  avisar();
  assert.equal(d.repo.leer('registro').filter(r => r.resultado === 'VERIFICADO EN MOVE').length, 1);
  assert.equal(brujula(), 1);
});

test('sede: una tarea de otra sede se ve con quien la tiene', () => {
  const d = equipo({ tareas: [tarea({ id: 'online', sede: 'puelo', pendiente_desde: '2026-11-02' }), tarea({ id: 'suya', sede: 'bolson', asignado_dni: '26555666', pendiente_desde: '2026-11-02' })] });
  const r = pedir(d, { accion: 'sede', token: entrar(d, '25111222', '0907') });
  assert.deepEqual(r.data.alertas.map(t => t.id), ['online']);
  assert.equal(r.data.personas.find(p => p.dni === '30123456').pendientes_hoy, 1);
});

test('sede: permisos', () => {
  const d = equipo({ tareas: [] });
  assert.equal(pedir(d, { accion: 'sede', token: entrar(d) }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'sede', token: entrar(d, '25111222', '0907'), sede: 'puelo' }).error, 'prohibido');
  const adm = entrar(d, '20000001', '0907');
  assert.equal(pedir(d, { accion: 'sede', token: adm, sede: 'esquel' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'sede', token: adm }).data.sede, 'bolson');   // sin sede pedida: la suya
  assert.ok(pedir(d, { accion: 'sede', token: adm, sede: 'puelo' }).ok);
});

test('reasignar', () => {
  const d = equipo({ tareas: [tarea({ pendiente_desde: '2026-11-05' })] });
  const c = entrar(d, '25111222', '0907');
  assert.equal(pedir(d, { accion: 'reasignar', token: c, tarea_id: 'T1', dni: '00000000' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'reasignar', token: entrar(d, '25333444', '0907'), tarea_id: 'T1', dni: '28999888' }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'reasignar', token: entrar(d), tarea_id: 'T1', dni: '28999888' }).error, 'prohibido');
  assert.ok(pedir(d, { accion: 'reasignar', token: c, tarea_id: 'T1', dni: '28999888' }).ok);
  assert.equal(d.repo.hojas.tareas[0].asignado_dni, '28999888');
  assert.equal(d.repo.hojas.tareas[0].pendiente_desde, '2026-11-05');
  // también se puede pasar a alguien de otra sede
  assert.ok(pedir(d, { accion: 'reasignar', token: c, tarea_id: 'T1', dni: '26555666' }).ok);
  assert.equal(d.repo.hojas.tareas[0].asignado_dni, '26555666');
  assert.ok(pedir(d, { accion: 'sede', token: c }).data.destinos.some(x => x.dni === '26555666'));
});

test('garantía: crear y decidir', () => {
  const d = equipo({ tareas: [] });
  const rec = entrar(d);
  const g = { accion: 'garantia_crear', token: rec, socio_id: '501', socio_nombre: 'Socio Uno', profe: 'Profe A' };
  assert.equal(pedir(d, g).error, 'datos_invalidos');
  const r = pedir(d, { ...g, motivo: 'No le armaron la rutina' });
  assert.ok(r.ok);
  const fila = d.repo.hojas.garantia[0];
  assert.deepEqual([fila.sede, fila.estado, fila.registra_dni], ['bolson', 'pendiente', '30123456']);
  assert.equal(pedir(d, { accion: 'garantia_decidir', token: rec, id: r.data.id, estado: 'aprobada' }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'garantia_decidir', token: entrar(d, '25333444', '0907'), id: r.data.id, estado: 'aprobada' }).error, 'prohibido');
  const c = entrar(d, '25111222', '0907');
  assert.equal(pedir(d, { accion: 'garantia_decidir', token: c, id: r.data.id, estado: 'quizas' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'sede', token: c }).data.garantias.length, 1);
  assert.ok(pedir(d, { accion: 'garantia_decidir', token: c, id: r.data.id, estado: 'aprobada', comentario: 'Ok' }).ok);
  assert.deepEqual([d.repo.hojas.garantia[0].estado, d.repo.hojas.garantia[0].decide_dni], ['aprobada', '25111222']);
  assert.equal(pedir(d, { accion: 'sede', token: c }).data.garantias.length, 0);
});

// ---------- Task 7: administración ----------

const nuevos = () => [
  { dni: '31.000.001', nombre: 'Uno Prueba', sede: 'bariloche', turno: 'manana', roles: 'recepcion,coordinador' },
  { dni: '31000002', nombre: 'Dos Prueba', sede: 'bariloche', turno: 'tarde', roles: 'recepcion' },
];

test('usuarios_cargar crea con PIN y pide cambio; recargar no toca PIN', () => {
  const d = entorno([]);
  const r = pedir(d, { accion: 'usuarios_cargar', clave: 'clave-prueba', usuarios: nuevos() });
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(r.data.pines.map(p => p.dni), ['31000001', '31000002']);
  for (const p of r.data.pines) assert.ok(L.pinValido(p.pin));
  const pin1 = r.data.pines[0].pin;
  const login = pedir(d, { accion: 'login', dni: '31000001', pin: pin1 });
  assert.equal(login.data.debe_cambiar_pin, true);
  const cambio = [{ ...nuevos()[0], nombre: 'Uno Cambiado' }];
  const r2 = pedir(d, { accion: 'usuarios_cargar', clave: 'clave-prueba', usuarios: cambio });
  assert.deepEqual(r2.data.pines, []);
  assert.equal(d.repo.hojas.usuarios.length, 2);
  assert.equal(d.repo.hojas.usuarios[0].nombre, 'Uno Cambiado');
  assert.ok(pedir(d, { accion: 'login', dni: '31000001', pin: pin1 }).ok);
});

test('usuarios_cargar valida', () => {
  const d = entorno([]);
  const mal = u => assert.equal(pedir(d, { accion: 'usuarios_cargar', clave: 'clave-prueba', usuarios: [{ ...nuevos()[1], ...u }] }).error, 'datos_invalidos', JSON.stringify(u));
  mal({ sede: 'esquel' });
  mal({ turno: 'noche' });
  mal({ roles: 'jefe' });
  mal({ dni: '' });
  mal({ nombre: '' });
  assert.equal(pedir(d, { accion: 'usuarios_cargar', clave: 'mala', usuarios: nuevos() }).error, 'clave');
  assert.equal(d.repo.hojas.usuarios.length, 0);
});

test('pin_regenerar, usuarios_listar y usuario_activo solo admin', () => {
  const d = equipo({ tareas: [] });
  const rec = entrar(d);
  const adm = entrar(d, '20000001', '0907');
  for (const accion of ['pin_regenerar', 'usuarios_listar', 'usuario_activo'])
    assert.equal(pedir(d, { accion, token: rec, dni: '28999888', activo: false }).error, 'prohibido', accion);
  const lista = pedir(d, { accion: 'usuarios_listar', token: adm }).data;
  assert.equal(lista.length, 6);
  for (const u of lista) assert.ok(!('pin_hash' in u) && !('sal' in u));
  for (let i = 0; i < 5; i++) pedir(d, { accion: 'login', dni: '28999888', pin: '1357' });
  assert.equal(pedir(d, { accion: 'usuarios_listar', token: adm }).data.find(u => u.dni === '28999888').bloqueado, true);
  const r = pedir(d, { accion: 'pin_regenerar', token: adm, dni: '28999888' });
  assert.ok(L.pinValido(r.data.pin));
  const l = pedir(d, { accion: 'login', dni: '28999888', pin: r.data.pin });
  assert.ok(l.ok && l.data.debe_cambiar_pin);
  assert.equal(pedir(d, { accion: 'pin_regenerar', token: adm, dni: '1' }).error, 'no_existe');
  assert.ok(pedir(d, { accion: 'usuario_activo', token: adm, dni: '28999888', activo: false }).ok);
  assert.equal(pedir(d, { accion: 'login', dni: '28999888', pin: r.data.pin }).error, 'credenciales');
});

// ---------- Ver todo: lista de cada recepcionista ----------

test('tareas_de: admin ve cualquiera con su marca; coordinador solo su sede; recepción no', () => {
  const d = equipo({ tareas: [tarea({}), tarea({ id: 'T2', estado: 'hecha', hecha_en: '2026-11-09T13:00:00.000Z' }), tarea({ id: 'T3', estado: 'cerrada' })],
                     registro: [{ id_marca: 'a', ts: '1', tarea_id: 'T2', canal: 'LL', resultado: 'RESERVA', fecha_resultado: '', detalle: 'jueves' }] });
  const adm = entrar(d, '20000001', '0907');
  const r = pedir(d, { accion: 'tareas_de', token: adm, dni: '30.123.456' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.nombre, 'Ana Prueba');
  assert.deepEqual(r.data.tareas.map(t => t.id).sort(), ['T1', 'T2']);
  const t2 = r.data.tareas.find(t => t.id === 'T2');
  assert.equal(t2.marca.resultado, 'RESERVA');
  assert.equal(t2.marca.detalle, 'jueves');
  assert.equal(pedir(d, { accion: 'tareas_de', token: entrar(d), dni: '28999888' }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'tareas_de', token: entrar(d, '25333444', '0907'), dni: '30123456' }).error, 'prohibido');
  assert.ok(pedir(d, { accion: 'tareas_de', token: entrar(d, '25111222', '0907'), dni: '30123456' }).ok);
  assert.equal(pedir(d, { accion: 'tareas_de', token: adm, dni: '1' }).error, 'no_existe');
});

test('marcar rechaza tareas que se verifican en MOVE', () => {
  const d = entorno([usuario()], { tareas: [tarea({ tipo: 'Asignarle profesor' })], registro: [] });
  assert.equal(pedir(d, { accion: 'marcar', token: entrar(d), tarea_id: 'T1', id_marca: 'x', canal: 'PR', resultado: 'RESERVA' }).error, 'datos_invalidos');
  assert.equal(d.repo.hojas.tareas[0].estado, 'pendiente');
});

// ---------- Rendimiento y registro manual ----------

test('registrar: valida, no duplica y una consulta crea su seguimiento', () => {
  const d = equipo({ tareas: [], actividad: [] });
  const token = entrar(d);
  assert.equal(pedir(d, { accion: 'registrar', token, id: 'a', tipo: 'otra', nombre: 'X' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'registrar', token, id: 'a', tipo: 'mensaje' }).error, 'datos_invalidos');
  assert.ok(pedir(d, { accion: 'registrar', token, id: 'm1', tipo: 'mensaje', nombre: 'Socio', categoria: 'Deuda', canal: 'MP' }).ok);
  assert.ok(pedir(d, { accion: 'registrar', token, id: 'm1', tipo: 'mensaje', nombre: 'Socio', categoria: 'Deuda', canal: 'MP' }).ok);
  assert.equal(d.repo.hojas.actividad.length, 1);
  assert.equal(pedir(d, { accion: 'registrar', token, id: 'c0', tipo: 'consulta', nombre: 'Ana Pérez', telefono: '2944 123456' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'registrar', token, id: 'c0', tipo: 'consulta', nombre: 'Ana', telefono: '2944 123456', interes: 'medio' }).error, 'nombre_incompleto');
  assert.equal(pedir(d, { accion: 'registrar', token, id: 'c0', tipo: 'consulta', nombre: 'Ana Pérez', interes: 'medio' }).error, 'celular_invalido');
  assert.ok(pedir(d, { accion: 'registrar', token, id: 'c1', tipo: 'consulta', nombre: 'Ana Pérez', telefono: '2944 123456', interes: 'medio', origen: 'Instagram', detalle: 'Kine' }).ok);
  const t = d.repo.hojas.tareas[0];
  assert.equal(t.tipo, 'Seguimiento de consulta');
  assert.equal(t.fecha, '2026-11-11');          // medio: a las 48 horas
  assert.equal(t.asignado_dni, '30123456');
  assert.equal(t.socio_id, 'consulta-c1');
  assert.equal(pedir(d, { accion: 'mis_tareas', token }).data.tareas.length, 0);   // todavía no le toca
  d.dia = '2026-11-11';
  assert.equal(pedir(d, { accion: 'mis_tareas', token }).data.tareas.length, 1);
});

test('registrar una encuesta de bienvenida o de baja: valida cuál y si respondió, y no crea tareas', () => {
  const d = equipo({ tareas: [], actividad: [] });
  const token = entrar(d);
  const base = { accion: 'registrar', token, tipo: 'encuesta', nombre: 'Ana Pérez', canal: 'MP' };
  assert.equal(pedir(d, { ...base, id: 'e0', categoria: 'Bienvenida' }).error, 'datos_invalidos');                      // falta si respondió
  assert.equal(pedir(d, { ...base, id: 'e0', categoria: 'Otra', respondio: 'si' }).error, 'datos_invalidos');            // cuál no existe
  assert.equal(pedir(d, { ...base, id: 'e0', categoria: 'Baja', respondio: 'quizás' }).error, 'datos_invalidos');
  assert.ok(pedir(d, { ...base, id: 'e1', categoria: 'Baja', respondio: 'si', detalle: 'Se mudó' }).ok);
  assert.ok(pedir(d, { ...base, id: 'e1', categoria: 'Baja', respondio: 'si' }).ok);                                      // repetida: no duplica
  assert.ok(pedir(d, { ...base, id: 'e2', categoria: 'Bienvenida', respondio: 'no' }).ok);
  const a = d.repo.hojas.actividad;
  assert.equal(a.length, 2);
  assert.deepEqual(a.map(x => [x.tipo, x.categoria, x.interes, x.nombre]), [['encuesta', 'Baja', 'si', 'Ana Pérez'], ['encuesta', 'Bienvenida', 'no', 'Ana Pérez']]);
  assert.equal(d.repo.hojas.tareas.length, 0);
});

test('rendimiento: mezcla lo calculado con lo que pasa en la app', () => {
  const d = equipo({
    tareas: [
      tarea({ id: 'a', estado: 'hecha', pendiente_desde: '2026-11-09', hecha_en: '2026-11-09T15:00:00.000Z' }),
      tarea({ id: 'b', estado: 'hecha', pendiente_desde: '2026-11-05', fecha: '2026-11-05', hecha_en: '2026-11-09T15:00:00.000Z' }),
      tarea({ id: 'c' }), tarea({ id: 'd', estado: 'cerrada' }), tarea({ id: 'x', asignado_dni: '28999888' }),
    ],
    registro: [
      { ts: '2026-11-09T15:00:00.000Z', dni: '30123456', tipo: 'Riesgo alto', canal: 'LL', resultado: 'RESERVA' },
      { ts: '2026-11-09T15:00:00.000Z', dni: '30123456', tipo: 'Riesgo alto', canal: 'MP', resultado: 'NO CONTESTA' },
      { ts: '2026-11-09T15:00:00.000Z', dni: '30123456', tipo: 'Riesgo alto', canal: 'SIN CONTACTO', resultado: 'NO CONTESTA' },
      { ts: '2026-10-09T15:00:00.000Z', dni: '30123456', tipo: 'Riesgo alto', canal: 'LL', resultado: 'RESERVA' },
    ],
    actividad: [{ id: '1', ts: '2026-11-09T15:00:00.000Z', dni: '30123456', tipo: 'mensaje' }, { id: '2', ts: '2026-11-09T15:00:00.000Z', dni: '30123456', tipo: 'consulta' },
                { id: '3', ts: '2026-11-09T15:00:00.000Z', dni: '30123456', tipo: 'resena' }],
    rendimiento: [{ mes: '2026-11', dni: '30123456', datos: JSON.stringify({ nuevos: 2, mostrador_monto: 5000 }), actualizado: '2026-11-09' }],
    objetivos: [],
  });
  const r = pedir(d, { accion: 'rendimiento', token: entrar(d), mes: '2026-11' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.personas.length, 1);
  const v = r.data.personas[0].valores;
  assert.equal(v.tareas_pct, 2 / 3);
  assert.equal(v.a_tiempo_pct, 1 / 2);
  assert.equal(v.mensajes, 3);          // dos de tareas y uno suelto; SIN CONTACTO no cuenta
  assert.equal(v.contacto_pct, 1 / 3);
  assert.equal(v.consultas, 1);
  assert.equal(v.conversion, 1);
  assert.equal(v.resenas, 1);
  assert.equal(v.nuevos, 2);
  assert.ok(r.data.personas[0].puntaje.total > 0);
});

test('rendimiento: permisos y objetivos por persona', () => {
  const d = equipo({ tareas: [], actividad: [], rendimiento: [], objetivos: [] });
  const rec = entrar(d);
  assert.equal(pedir(d, { accion: 'rendimiento', token: rec, dni: '28999888' }).error, 'prohibido');
  const coord = pedir(d, { accion: 'rendimiento', token: entrar(d, '25111222', '0907') });
  assert.deepEqual(coord.data.personas.map(p => p.dni).sort(), ['25111222', '28999888', '30123456']);
  assert.equal(pedir(d, { accion: 'rendimiento', token: entrar(d, '25111222', '0907'), sede: 'puelo' }).error, 'prohibido');
  const adm = entrar(d, '20000001', '0907');
  assert.deepEqual(pedir(d, { accion: 'rendimiento', token: adm, sede: 'puelo' }).data.personas.map(p => p.dni), ['26555666']);
  assert.equal(pedir(d, { accion: 'objetivos_guardar', token: rec, dni: '30123456', valores: { nuevos: 5 } }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'objetivos_guardar', token: adm, dni: '30123456', valores: { inventado: 5 } }).error, 'datos_invalidos');
  assert.ok(pedir(d, { accion: 'objetivos_guardar', token: adm, dni: '30123456', valores: { nuevos: 5 } }).ok);
  assert.ok(pedir(d, { accion: 'objetivos_guardar', token: adm, dni: '30123456', valores: { nuevos: 7 } }).ok);
  assert.equal(d.repo.hojas.objetivos.length, 1);
  const f = pedir(d, { accion: 'rendimiento', token: rec }).data.personas[0].puntaje.filas.find(x => x.clave === 'nuevos');
  assert.equal(f.objetivo, 7);
});

test('cargar_rendimiento reemplaza el mes de esa persona', () => {
  const d = equipo({ rendimiento: [{ mes: '2026-11', dni: '1', datos: '{}', actualizado: 'x' }, { mes: '2026-10', dni: '1', datos: '{}', actualizado: 'x' }] });
  assert.equal(pedir(d, { accion: 'cargar_rendimiento', clave: 'mala', mes: '2026-11', filas: [] }).error, 'clave');
  assert.ok(pedir(d, { accion: 'cargar_rendimiento', clave: 'clave-prueba', mes: '2026-11', filas: [{ dni: '1', datos: { nuevos: 3 } }] }).ok);
  assert.equal(d.repo.hojas.rendimiento.length, 2);
  assert.equal(JSON.parse(d.repo.hojas.rendimiento.find(x => x.mes === '2026-11').datos).nuevos, 3);
});

// ---------- Plata, tiempos, adelantar, cierre, respaldo ----------

test('rendimiento: la plata solo la ve quien coordina', () => {
  const d = equipo({ tareas: [], actividad: [], objetivos: [], rendimiento: [{ mes: '2026-11', dni: '30123456', datos: JSON.stringify({ nuevos: 2, mostrador_monto: 5000, cobros_plan_monto: 9, cobros_plan: 3, mostrador: 1, bar: 1 }), actualizado: 'x' }] });
  const propia = pedir(d, { accion: 'rendimiento', token: entrar(d) }).data.personas[0].valores;
  for (const k of ['mostrador_monto', 'cobros_plan_monto', 'cobros_plan', 'mostrador', 'bar']) assert.ok(!(k in propia), k);
  assert.equal(propia.nuevos, 2);
  const coord = pedir(d, { accion: 'rendimiento', token: entrar(d, '25111222', '0907') }).data.personas.find(p => p.dni === '30123456').valores;
  assert.equal('mostrador_monto' in coord, false, 'responsable de sede: cantidades sin plata (30/12/2026)');
  assert.equal(coord.mostrador, 1);
});

test('marcar guarda cuánto tardó y si la adelantó', () => {
  const d = equipo({ tareas: [tarea({}), tarea({ id: 'T2', socio_id: '502', fecha: '2026-11-10', pendiente_desde: '2026-11-10' })] });
  const token = entrar(d);
  const m = { accion: 'marcar', token, canal: 'LL', resultado: 'RESERVA' };
  assert.ok(pedir(d, { ...m, tarea_id: 'T1', id_marca: 'a', abierta_en: new Date(d.t - 90000).toISOString() }).ok);
  assert.equal(d.repo.hojas.registro[0].segundos, '90');
  assert.equal(d.repo.hojas.registro[0].adelantada, '');
  assert.ok(pedir(d, { ...m, tarea_id: 'T2', id_marca: 'b', abierta_en: new Date(d.t - 99999000).toISOString() }).ok);
  assert.equal(d.repo.hojas.registro[1].segundos, '');       // más de 2 horas: se dejó abierta, no cuenta
  assert.equal(d.repo.hojas.registro[1].adelantada, '1');
});

test('mis_tareas: las de mañana se piden aparte', () => {
  const d = equipo({ tareas: [tarea({}), tarea({ id: 'T2', fecha: '2026-11-10', pendiente_desde: '2026-11-10' })] });
  const token = entrar(d);
  const r = pedir(d, { accion: 'mis_tareas', token }).data;
  assert.deepEqual(r.tareas.map(t => t.id), ['T1']);
  assert.equal(r.para_adelantar, 1);
  assert.deepEqual(pedir(d, { accion: 'mis_tareas', token, adelantar: true }).data.tareas.map(t => t.id).sort(), ['T1', 'T2']);
});

test('mi_dia: saludo, puntos, racha, coach y lo que hizo hoy', () => {
  const hoyHecha = '2026-11-09T15:00:00.000Z';
  const d = equipo({ tareas: [tarea({ estado: 'hecha', hecha_en: hoyHecha }), tarea({ id: 'T2', pendiente_desde: '2026-11-05', fecha: '2026-11-05' }), tarea({ id: 'V', estado: 'hecha', fecha: '2026-11-06', pendiente_desde: '2026-11-06', hecha_en: '2026-11-06T15:00:00.000Z' })],
    registro: [{ ts: hoyHecha, dni: '30123456', canal: 'LL', resultado: 'RESERVA', tipo: 'x' }], actividad: [], cierres: [], objetivos: [], rendimiento: [{ mes: '2026-11', dni: '30123456', datos: JSON.stringify({ dias_sin_plan_largo: 4, nuevos: 1 }), actualizado: 'x' }] });
  const r = pedir(d, { accion: 'mi_dia', token: entrar(d) });
  assert.ok(r.ok, JSON.stringify(r));
  assert.match(r.data.saludo, /Hola Ana/);
  assert.equal(r.data.hoy.hechas, 1);
  assert.equal(r.data.hoy.pendientes, 1);
  assert.equal(r.data.hoy.atrasadas, 1);
  assert.equal(r.data.hoy.mensajes, 1);
  assert.equal(r.data.hoy.consultas, 0);
  assert.equal(r.data.racha, 2);
  assert.ok(r.data.puntos >= 6);
  assert.ok(r.data.coach.some(m => m.clave === 'plan'));
  assert.equal(r.data.cierre_hecho, false);
});

test('cierre de turno: guarda, avisa y respeta permisos', () => {
  const d = equipo({ tareas: [], actividad: [], cierres: [], objetivos: [], rendimiento: [] });
  const token = entrar(d);
  assert.equal(pedir(d, { accion: 'cierre_guardar', token, animo: 9 }).error, 'datos_invalidos');
  assert.ok(pedir(d, { accion: 'cierre_guardar', token, animo: 4, respuestas: { consultas: 'No vino nadie' }, comentario: 'Bien' }).ok);
  assert.ok(pedir(d, { accion: 'cierre_guardar', token, animo: 5 }).ok);    // el segundo reemplaza al primero del día
  assert.equal(d.repo.hojas.cierres.length, 1);
  assert.equal(d.repo.hojas.cierres[0].animo, '5');
  assert.equal(pedir(d, { accion: 'mi_dia', token }).data.cierre_hecho, true);
  assert.equal(pedir(d, { accion: 'cierres_ver', token }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'cierres_ver', token: entrar(d, '25111222', '0907') }).data.cierres.length, 1);
  assert.equal(pedir(d, { accion: 'cierres_ver', token: entrar(d, '25333444', '0907') }).data.cierres.length, 0);
  assert.equal(pedir(d, { accion: 'cierres_ver', token: entrar(d, '20000001', '0907') }).data.cierres[0].nombre, 'Ana Prueba');
});

test('respaldo: exige clave y nunca incluye hash ni sal', () => {
  const d = equipo({ tareas: [tarea({})], actividad: [], cierres: [], objetivos: [], rendimiento: [] });
  assert.equal(pedir(d, { accion: 'respaldo' }).error, 'clave');
  const r = pedir(d, { accion: 'respaldo', clave: 'clave-prueba' }).data;
  assert.equal(r.tareas.length, 1);
  assert.ok(r.usuarios.length > 0);
  for (const u of r.usuarios) assert.ok(!('pin_hash' in u) && !('sal' in u));
});

test('tiempos en rendimiento para quien coordina', () => {
  const d = equipo({ tareas: [], actividad: [], objetivos: [], rendimiento: [], cierres: [],
    registro: [{ ts: '2026-11-09T12:00:00.000Z', dni: '30123456', canal: 'LL', resultado: 'RESERVA', tipo: 'x', segundos: '60' },
               { ts: '2026-11-09T14:30:00.000Z', dni: '30123456', canal: 'LL', resultado: 'RESERVA', tipo: 'x', segundos: '120' },
               { ts: '2026-11-06T12:00:00.000Z', dni: '30123456', canal: 'LL', resultado: 'RESERVA', tipo: 'x', segundos: '' }] });
  const v = pedir(d, { accion: 'rendimiento', token: entrar(d, '20000001', '0907') }).data.personas.find(p => p.dni === '30123456').tiempos;
  assert.equal(v.segundos_promedio, 90);
  assert.deepEqual(v.por_dia.map(x => [x.fecha, x.marcas]), [['2026-11-06', 1], ['2026-11-09', 2]]);
  const hoy = v.por_dia[1];
  assert.equal(hoy.primera, '09:00');
  assert.equal(hoy.ultima, '11:30');
  assert.equal(v.por_hora[9], 2);
  assert.equal(v.por_hora[11], 1);
});

// ---------- Profes: recordatorio sin marcar y llegada automática ----------

test('Profes de hoy no se marca ni cuenta como tarea', () => {
  const d = equipo({ tareas: [tarea({ id: 'P', tipo: 'Profes de hoy', socio_nombre: 'Profe Sol' }), tarea({})], actividad: [], cierres: [], objetivos: [], rendimiento: [] });
  const token = entrar(d);
  assert.equal(pedir(d, { accion: 'marcar', token, tarea_id: 'P', id_marca: 'x', canal: 'PR', resultado: 'HECHO' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'mi_dia', token }).data.hoy.pendientes, 1);
  assert.equal(pedir(d, { accion: 'rendimiento', token }).data.personas[0].valores.tareas_total, 1);
  assert.equal(pedir(d, { accion: 'sede', token: entrar(d, '25111222', '0907') }).data.personas.find(p => p.dni === '30123456').pendientes_hoy, 1);
  assert.equal(pedir(d, { accion: 'mis_tareas', token }).data.tareas.length, 2);   // la ve como recordatorio
});

test('llegada de profes: solo coordinación, por sede', () => {
  const fila = (sede, estado) => ({ fecha: '2026-11-03', sede, profe_id: '5', profe: 'Sol', clase: '08:00', qr: '07:40', estado });
  const d = equipo({ tareas: [], profes: [] });
  assert.equal(pedir(d, { accion: 'cargar_profes', clave: 'mala', filas: [] }).error, 'clave');
  assert.ok(pedir(d, { accion: 'cargar_profes', clave: 'clave-prueba', filas: [fila('bolson', 'a_tiempo'), fila('puelo', 'sin_qr')] }).ok);
  assert.equal(pedir(d, { accion: 'profes_ver', token: entrar(d) }).error, 'prohibido');
  assert.deepEqual(pedir(d, { accion: 'profes_ver', token: entrar(d, '25111222', '0907') }).data.filas.map(f => f.sede), ['bolson']);
  assert.deepEqual(pedir(d, { accion: 'profes_ver', token: entrar(d, '20000001', '0907'), sede: 'puelo' }).data.filas.map(f => f.estado), ['sin_qr']);
  assert.ok(pedir(d, { accion: 'cargar_profes', clave: 'clave-prueba', filas: [fila('bolson', 'tarde')] }).ok);
  assert.equal(d.repo.hojas.profes.length, 1);    // cada carga reemplaza la anterior
});

test('reasignar_tareas cambia de persona solo lo pendiente y conserva fechas', () => {
  const d = equipo({ tareas: [tarea({ pendiente_desde: '2026-11-05' }), tarea({ id: 'H', socio_id: '502', estado: 'hecha' }), tarea({ id: 'O', socio_id: '503' })] });
  assert.equal(pedir(d, { accion: 'reasignar_tareas', clave: 'mala', cambios: [] }).error, 'clave');
  const cambios = [{ sede: 'bolson', socio_id: '501', asignado_dni: '28999888' }, { sede: 'bolson', socio_id: '502', asignado_dni: '28999888' }];
  assert.equal(pedir(d, { accion: 'reasignar_tareas', clave: 'clave-prueba', cambios }).data.reasignadas, 1);
  const [a, h, o] = d.repo.hojas.tareas;
  assert.equal(a.asignado_dni, '28999888');
  assert.equal(a.pendiente_desde, '2026-11-05');
  assert.equal(h.asignado_dni, '30123456');
  assert.equal(o.asignado_dni, '30123456');
});

test('admin que además es recepcionista: ve todo y conserva su lista', () => {
  const lucia = usuario({ dni: '24000000', nombre: 'Luz Prueba', pin: '0907', roles: 'recepcion,coordinador,admin' });
  const d = entorno([lucia, usuario(), usuario({ dni: '26555666', nombre: 'Ceci Puelo', pin: '0907', sede: 'puelo' })], { tareas: [tarea({ asignado_dni: '24000000' })], registro: [], actividad: [], garantia: [], rendimiento: [], objetivos: [], cierres: [], profes: [] });
  const token = entrar(d, '24000000', '0907');
  assert.equal(pedir(d, { accion: 'mis_tareas', token }).data.tareas.length, 1);
  assert.ok(pedir(d, { accion: 'mi_dia', token }).ok);
  assert.deepEqual(pedir(d, { accion: 'rendimiento', token, sede: 'puelo' }).data.personas.map(p => p.dni), ['26555666']);
  assert.ok(pedir(d, { accion: 'rendimiento', token, sede: 'bolson' }).data.personas.some(p => p.dni === '24000000'));
  assert.ok(pedir(d, { accion: 'sede', token, sede: 'puelo' }).ok);
  assert.ok(pedir(d, { accion: 'tareas_de', token, dni: '26555666' }).ok);
  assert.ok(pedir(d, { accion: 'usuarios_listar', token }).ok);
  assert.ok(pedir(d, { accion: 'cierres_ver', token }).ok);
  assert.ok(pedir(d, { accion: 'profes_ver', token, sede: 'puelo' }).ok);
});

test('tiempos: tareas por hora y lo que le quedaba del turno', () => {
  const u = { ...usuario(), hora_fin: '14:00' };
  const d = entorno([u, usuario({ dni: '25111222', nombre: 'Coord', pin: '0907', roles: 'coordinador' })], { tareas: [], actividad: [], objetivos: [], rendimiento: [], cierres: [],
    registro: [{ ts: '2026-11-06T12:00:00.000Z', dni: '30123456', canal: 'LL', resultado: 'RESERVA', tipo: 'x', segundos: '120' },
               { ts: '2026-11-06T13:00:00.000Z', dni: '30123456', canal: 'LL', resultado: 'RESERVA', tipo: 'x', segundos: '60' },
               { ts: '2026-11-06T14:00:00.000Z', dni: '30123456', canal: 'LL', resultado: 'RESERVA', tipo: 'x', segundos: '' }] });
  const t = pedir(d, { accion: 'rendimiento', token: entrar(d, '25111222', '0907') }).data.personas.find(p => p.dni === '30123456').tiempos;
  const dia = t.por_dia[0];
  assert.equal(dia.por_hora, 1.5);        // 3 marcas en 2 horas
  assert.equal(dia.minutos_libres, 180);  // última 11:00, turno hasta las 14:00
  assert.equal(dia.minutos_en_tareas, 3);
});

test('mi_dia: datos para los avisos personalizados', () => {
  const d = equipo({ actividad: [], cierres: [], objetivos: [], rendimiento: [], tareas: [
    tarea({ id: 'A', socio_nombre: 'Primero', prioridad: '1', situacion: 'Hace 18 días' }), tarea({ id: 'B', socio_nombre: 'Segundo', prioridad: '5' }),
    tarea({ id: 'F', fecha: '2026-11-10', pendiente_desde: '2026-11-10' }),
    tarea({ id: 'Y', estado: 'hecha', fecha: '2026-11-06', pendiente_desde: '2026-11-06', hecha_en: '2026-11-06T15:00:00.000Z' })] });
  const r = pedir(d, { accion: 'mi_dia', token: entrar(d) }).data;
  assert.equal(r.siguiente.nombre, 'Primero');
  assert.equal(r.ayer, 1);
  assert.equal(r.para_adelantar, 1);
});

test('a quien le dieron más permisos con la sesión abierta no le falla nada', () => {
  const lucia = usuario({ dni: '24000000', nombre: 'Luz Prueba', pin: '0907', roles: 'recepcion,coordinador' });
  const d = entorno([lucia, usuario()], { tareas: [], registro: [], actividad: [], garantia: [], rendimiento: [], objetivos: [], cierres: [], profes: [] });
  const token = entrar(d, '24000000', '0907');
  d.repo.hojas.usuarios[0].roles = 'recepcion,coordinador,admin';
  assert.ok(pedir(d, { accion: 'sede', token }).ok);
  assert.ok(pedir(d, { accion: 'rendimiento', token }).ok);
  assert.ok(pedir(d, { accion: 'profes_ver', token }).ok);
  assert.deepEqual(pedir(d, { accion: 'mi_dia', token }).data.roles, ['recepcion', 'coordinador', 'admin']);
});

test('cierre con estrellas: guarda sala, profes y lo mejor, y coordinación ve el resumen', () => {
  const d = equipo({ tareas: [], actividad: [], cierres: [], objetivos: [], rendimiento: [] });
  const token = entrar(d);
  assert.equal(pedir(d, { accion: 'cierre_guardar', token, animo: 4, sala: 9 }).error, 'datos_invalidos');
  assert.ok(pedir(d, { accion: 'cierre_guardar', token, animo: 4, sala: 2, profes: 5, lo_mejor: 'Fui a la montaña' }).ok);
  const f = d.repo.leer('cierres')[0];
  assert.equal(f.sala, '2');
  assert.equal(f.profes, '5');
  assert.equal(f.lo_mejor, 'Fui a la montaña');
  const r = pedir(d, { accion: 'cierres_ver', token: entrar(d, '25111222', '0907') }).data;
  assert.equal(r.resumen.bajas, 1);
  assert.equal(r.resumen.total.sala, 2);
  assert.ok(pedir(d, { accion: 'cierre_guardar', token, animo: 5, equipo: 4, pregunta: '¿Qué te salió bien hoy?', lo_mejor: 'La caja' }).ok);
  const g = d.repo.leer('cierres')[0];
  assert.equal(g.equipo, '4');
  assert.equal(g.pregunta, '¿Qué te salió bien hoy?');
});

test('ventas: coordinación ve la plata de su sede y recepción solo lo que vendió', () => {
  const fila = { fecha: '2026-11-03', sede: 'bolson', dni: '30123456', nombre: 'Ana', planes: 2, planes_monto: 100, nuevos: 1, renovaciones: 1, largos: 0, mostrador: 1, mostrador_monto: 50, efectivo: 150, transferencia: 0, mercadopago: 0, otros_medios: 0, productos: '{"Agua":1}', sin_clasificar: 0 };
  const d = equipo({ ventas: [fila, { ...fila, sede: 'puelo', dni: 'x' }, { ...fila, fecha: '2020-01-01', dni: 'x' }] });
  const sede = pedir(d, { accion: 'sede', token: entrar(d, '25111222', '0907') }).data.ventas;
  assert.deepEqual(sede.map(f => f.sede), ['bolson']);
  assert.equal('planes_monto' in sede[0], false, 'la plata, solo administración (30/12/2026)');
  assert.equal(sede[0].planes, 2);
  const propia = pedir(d, { accion: 'rendimiento', token: entrar(d), mes: '2026-11' }).data.personas[0].ventas_dias;
  assert.equal(propia.length, 1);
  assert.equal(propia[0].productos, '{"Agua":1}');
  assert.equal(propia[0].renovaciones, 1);
  ['planes_monto', 'mostrador_monto', 'efectivo', 'transferencia', 'mercadopago', 'otros_medios'].forEach(k => assert.equal(k in propia[0], false));
  assert.equal(pedir(d, { accion: 'cargar_ventas', clave: 'mala', desde: '2026-11-01', filas: [] }).ok, false);
});

test('stock: cada sede cuenta lo que vende', () => {
  assert.equal(L.productosStockDe('puelo').includes('Café'), false);
  assert.equal(L.productosStockDe('bolson').includes('Café'), true);
  assert.equal(L.productosStockDe('bolson').includes('Pistola de masajes para vender'), false);
  assert.equal(L.productosStockDe('bariloche').includes('Pistola de masajes para vender'), true);
});

test('venta de 3 meses: queda para quien cobró, se puede dar o pedir, y suma a quien vendió', () => {
  const clave = 'clave-prueba';
  const fila = id => ({ id, fecha: '2026-11-08', sede: 'bolson', dni_cobro: TARDE.dni, nombre_cobro: TARDE.nombre, socio_id: '5', socio_nombre: 'Socia', plan: 'plan de 3 meses', tipo: 'nuevo', sugerido_dni: '30123456' });
  const d = equipo({ rendimiento: [{ mes: '2026-11', dni: TARDE.dni, datos: JSON.stringify({ planes_largos: 2, nuevos: 2 }), actualizado: '' }, { mes: '2026-11', dni: '30123456', datos: JSON.stringify({ planes_largos: 0, nuevos: 0 }), actualizado: '' }] });
  assert.equal(pedir(d, { accion: 'cargar_ventas_largas', clave, filas: [fila('1'), fila('2'), fila('3'), { ...fila('viejo'), fecha: '2026-10-01' }] }).data.nuevas, 4);
  assert.equal(pedir(d, { accion: 'cargar_ventas_largas', clave, filas: [fila('1')] }).data.nuevas, 0);
  // Lo que ya no es venta larga se saca, si nadie la tocó y entra en el período que se volvió a mirar
  pedir(d, { accion: 'cargar_ventas_largas', clave, filas: [fila('cuota2')] });
  pedir(d, { accion: 'cargar_ventas_largas', clave, desde: '2026-10-15', filas: [fila('1'), fila('2'), fila('3')] });
  assert.deepEqual(d.repo.leer('ventas_largas').map(v => v.id).sort(), ['1', '2', '3', 'viejo']);
  // Una carga vacía no borra nada: puede ser que MOVE no haya respondido
  pedir(d, { accion: 'cargar_ventas_largas', clave, desde: '2026-10-15', filas: [] });
  assert.equal(d.repo.leer('ventas_largas').length, 4);
  const ana = entrar(d), tarde = entrar(d, TARDE.dni, '0907'), admin = entrar(d, '20000001', '0907');
  const diaDe = t => pedir(d, { accion: 'mi_dia', token: t }).data.ventas_largas;
  // Si nadie dice nada, queda para quien cobró
  assert.deepEqual(diaDe(tarde).cobradas.map(v => v.id), ['1', '2', '3']);
  assert.deepEqual(diaDe(ana).de_la_sede.map(v => v.id), ['1', '2', '3']);
  // Vencido el plazo no se puede
  assert.equal(pedir(d, { accion: 'venta_larga_pedir', token: ana, id: 'viejo' }).error, 'datos_invalidos');
  // Quien cobró se la da; la otra persona acepta
  assert.equal(pedir(d, { accion: 'venta_larga_pedir', token: tarde, id: '1', dni: '30123456' }).ok, true);
  assert.deepEqual(diaDe(ana).pedidos.map(v => v.id), ['1']);
  assert.equal(pedir(d, { accion: 'venta_larga_responder', token: tarde, id: '1', acepta: true }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'venta_larga_responder', token: ana, id: '1', acepta: true }).ok, true);
  const r = pedir(d, { accion: 'rendimiento', token: admin, sede: 'bolson', mes: '2026-11' }).data.personas;
  assert.equal(r.find(p => p.dni === '30123456').valores.planes_largos, 1);
  // Se cuenta de las filas, no del cálculo del día: cobró 3, dio 1, le quedan 2
  assert.equal(r.find(p => p.dni === TARDE.dni).valores.planes_largos, 2);
  // La otra persona la pide; quien cobró la rechaza: deciden Lucía y Emanuel
  assert.equal(pedir(d, { accion: 'venta_larga_pedir', token: ana, id: '2' }).ok, true);
  assert.equal(pedir(d, { accion: 'venta_larga_responder', token: tarde, id: '2', acepta: false }).ok, true);
  assert.equal(pedir(d, { accion: 'venta_larga_decidir', token: entrar(d, '25111222', '0907'), id: '2', dni: '30123456' }).ok, false);
  assert.equal(pedir(d, { accion: 'venta_larga_decidir', token: admin, id: '2', dni: TARDE.dni }).ok, true);
  assert.equal(pedir(d, { accion: 'sede', token: admin, sede: 'bolson' }).data.ventas_largas.find(v => v.id === '2').estado, 'confirmada');
  // Se la da y la otra persona dice que no: sigue siendo de quien cobró
  pedir(d, { accion: 'venta_larga_pedir', token: tarde, id: '3', dni: '30123456' });
  pedir(d, { accion: 'venta_larga_responder', token: ana, id: '3', acepta: false });
  assert.deepEqual(diaDe(tarde).cobradas.map(v => v.id), ['3']);
});

test('planes de 3 meses: cuentan para quien cobró aunque el cálculo del día vaya atrasado en 0', () => {
  const fila = id => ({ id, fecha: '2026-11-08', sede: 'bolson', dni_cobro: TARDE.dni, nombre_cobro: TARDE.nombre, socio_id: '5', socio_nombre: 'Socia', plan: 'plan de 3 meses', tipo: 'renovacion', sugerido_dni: '' });
  const d = equipo({ rendimiento: [{ mes: '2026-11', dni: TARDE.dni, datos: JSON.stringify({ planes_largos: 0 }), actualizado: '' }] });
  pedir(d, { accion: 'cargar_ventas_largas', clave: 'clave-prueba', filas: [fila('a'), fila('b'), fila('c'), { ...fila('d'), plan: 'ingreso', largo: 'no' }] });
  const admin = entrar(d, '20000001', '0907');
  const r = pedir(d, { accion: 'rendimiento', token: admin, sede: 'bolson', mes: '2026-11' }).data.personas;
  assert.equal(r.find(p => p.dni === TARDE.dni).valores.planes_largos, 3);
});

test('ventas: los planes de 3 meses cuentan desde el 1/11 y el tipo se corrige si nadie tocó la venta', () => {
  const clave = 'clave-prueba';
  const fila = tipo => ({ id: 'a', fecha: '2026-11-02', sede: 'bolson', dni_cobro: TARDE.dni, nombre_cobro: TARDE.nombre, socio_id: '5', socio_nombre: 'Socia', plan: 'plan de 3 meses', tipo, sugerido_dni: '' });
  const d = equipo({ rendimiento: [{ mes: '2026-11', dni: TARDE.dni, datos: JSON.stringify({ planes_largos: 0 }), actualizado: '' }] });
  conInicioReal(() => {
    pedir(d, { accion: 'cargar_ventas_largas', clave, filas: [fila('renovacion')] });
    pedir(d, { accion: 'cargar_ventas_largas', clave, filas: [fila('nuevo')] });
    assert.equal(d.repo.leer('ventas_largas')[0].tipo, 'nuevo');
    const r = pedir(d, { accion: 'rendimiento', token: entrar(d, '20000001', '0907'), sede: 'bolson', mes: '2026-11' }).data.personas;
    assert.equal(r.find(p => p.dni === TARDE.dni).valores.planes_largos, 1);
  });
});

test('fichaje: recepción en turno ve el recordatorio, se cierra solo y se puede marcar', () => {
  const u = { ...usuario(), hora_inicio: '00:00', hora_fin: '23:59' };
  const d = entorno([u, TARDE, COORD, COORD_PUELO, ADMIN, DE_PUELO]);
  const fila = { id: 'f1', sede: 'bolson', persona_id: 'sol', persona: 'Sol', dni: '', momento: 'entrada', hora: '08:00' };
  const carga = filas => pedir(d, { accion: 'cargar_fichajes', clave: 'clave-prueba', fecha: d.dia, filas });
  assert.ok(carga([fila]).ok);
  const ver = (dni, pin) => pedir(d, { accion: 'fichajes_ver', token: entrar(d, dni, pin) }).data;
  assert.deepEqual(ver('30123456', '4831').filas.map(f => [f.persona, f.urgente, f.propia]), [['Sol', true, false]]);
  assert.equal(ver(DE_PUELO.dni, '0907').filas.length, 0);   // otra sede
  // Lo marca: con avisarle ya está hecho, no vuelve aunque siga sin fichar (Emanuel, 17/12/2026)
  const m = pedir(d, { accion: 'fichaje_marcar', token: entrar(d), id: 'f1', que: 'recordado' });
  assert.equal(m.data.filas.length, 0);
  d.t += 16 * 60000;
  carga([fila]);
  assert.equal(ver('30123456', '4831').filas.length, 0);
  carga([Object.assign({}, fila, { id: 'f2', momento: 'salida' })]);   // otro fichaje: se avisa de nuevo
  assert.equal(ver('30123456', '4831').filas.length, 1);
  // Sin carga reciente no se muestra: ya pudo haber fichado
  d.t += 21 * 60000;
  assert.equal(ver('30123456', '4831').filas.length, 0);
  // MOVE mostró el QR: se cierra solo
  carga([]);
  assert.equal(ver('30123456', '4831').filas.length, 0);
  assert.equal(d.repo.leer('fichajes')[0].estado, 'cerrada');
  // "Hoy no viene" apaga todo lo de esa persona ese día
  carga([fila]);
  pedir(d, { accion: 'fichaje_marcar', token: entrar(d), id: 'f1', que: 'no_viene' });
  assert.equal(ver('30123456', '4831').filas.length, 0);
});

test('fichaje: fuera de turno no se ve; quien debe fichar lo ve aunque no sea recepción', () => {
  const u = { ...usuario(), hora_inicio: '00:00', hora_fin: '00:00' };
  const d = entorno([u, ADMIN]);
  pedir(d, { accion: 'cargar_fichajes', clave: 'clave-prueba', fecha: d.dia, filas: [
    { id: 'a', sede: 'bolson', persona_id: 'x', persona: 'X', dni: '', momento: 'entrada', hora: '08:00' },
    { id: 'b', sede: 'puelo', persona_id: 'adm', persona: ADMIN.nombre, dni: ADMIN.dni, momento: 'entrada', hora: '08:00' },
  ] });
  assert.equal(pedir(d, { accion: 'fichajes_ver', token: entrar(d) }).data.filas.length, 0);
  assert.equal(pedir(d, { accion: 'fichaje_marcar', token: entrar(d), id: 'a', que: 'recordado' }).error, 'prohibido');
  const propia = pedir(d, { accion: 'fichajes_ver', token: entrar(d, ADMIN.dni, '0907') }).data.filas;
  assert.deepEqual(propia.map(f => [f.id, f.propia]), [['b', true]]);
});

test('reservas sin QR: fases, sede, turno, cierre solo y marcas', () => {
  const u = { ...usuario(), hora_inicio: '00:00', hora_fin: '23:59' };
  const d = entorno([u, DE_PUELO]);
  const m = L.minutoAhora(d);
  const hhmm = x => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
  const fila = (id, ini, fin) => ({ id, sede: 'bolson', socio_id: id, socio: 'Socio ' + id, clase: 'Libre', profe: 'Sol', hora: hhmm(ini), fin: hhmm(fin) });
  const carga = reservas => pedir(d, { accion: 'cargar_fichajes', clave: 'clave-prueba', fecha: d.dia, filas: [], reservas });
  const ver = (dni, pin) => pedir(d, { accion: 'fichajes_ver', token: entrar(d, dni, pin) }).data.reservas;
  const a = fila('a', m - 6, m + 54), b = fila('b', m - 20, m + 40), c = fila('c', m - 70, m - 10);
  assert.ok(carga([a, b, c]).ok);
  const r = ver('30123456', '4831');
  assert.deepEqual(r.map(x => [x.id, x.puede_escanear, x.termino]), [['c', false, true], ['b', false, false], ['a', true, false]]);
  assert.equal(ver(DE_PUELO.dni, '0907').length, 0);   // otra sede
  // Se lo recordó: sigue a la vista. Le avisó al profe o le escribió: se va.
  assert.ok(pedir(d, { accion: 'reserva_marcar', token: entrar(d), id: 'a', que: 'recordado' }).data.reservas.find(x => x.id === 'a').recordado);
  assert.deepEqual(pedir(d, { accion: 'reserva_marcar', token: entrar(d), id: 'b', que: 'profe' }).data.reservas.map(x => x.id), ['c', 'a']);
  assert.deepEqual(pedir(d, { accion: 'reserva_marcar', token: entrar(d), id: 'c', que: 'contacto', detalle: 'Está resfriado' }).data.reservas.map(x => x.id), ['a']);
  // Lo que contó queda guardado, y solo la PC con su clave lo baja
  assert.deepEqual(pedir(d, { accion: 'reservas_bajar', clave: 'clave-prueba' }).data.filas.map(x => [x.id, x.detalle]), [['c', 'Está resfriado']]);
  assert.ok(!pedir(d, { accion: 'reservas_bajar', clave: 'mala' }).ok);
  // MOVE mostró la asistencia: se cierra sola, sin marca de nadie
  carga([b, c]);
  assert.equal(ver('30123456', '4831').length, 0);
  assert.equal(d.repo.leer('reservas_qr').find(x => x.id === 'a').estado, 'cerrada');
  // La PC no pudo mirar: no se cierra nada de lo vigente
  carga([a, b, c]);
  pedir(d, { accion: 'cargar_fichajes', clave: 'clave-prueba', fecha: d.dia, filas: [] });
  assert.deepEqual(ver('30123456', '4831').map(x => x.id), ['a']);
  // Lo que MOVE no devuelve bien no entra, y otra sede no marca
  assert.equal(carga([{ id: 'x', sede: 'bolson' }]).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'reserva_marcar', token: entrar(d, DE_PUELO.dni, '0907'), id: 'a', que: 'contacto' }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'reserva_marcar', token: entrar(d), id: 'a', que: 'cualquiera' }).error, 'datos_invalidos');
});

test('cada tarea trae lo que el equipo ya anotó de ese socio', () => {
  const hist = L.historialDeSocios([
    { socio_id: 'eval-77', ts: '2026-11-02T10:00:00Z', tipo: 'Coordinar evaluación: x', resultado: 'AGENDADA', detalle: '' },
    { socio_id: '77', ts: '2026-11-05T10:00:00Z', tipo: 'Riesgo alto', resultado: 'SALUD', detalle: 'Resfrío' },
    { socio_id: 'apertura-30123456-2026-11-05', ts: '2026-11-05T10:00:00Z', tipo: 'Apertura', resultado: 'HECHO', detalle: '' },
    { socio_id: 'PRUEBA-1', ts: '2026-11-05T10:00:00Z', tipo: 'x', resultado: 'HECHO', detalle: 'no' },
  ], [{ socio_id: '77', resuelta_ts: '2026-11-06T10:00:00Z', resultado: 'contacto', detalle: 'Se olvidó' }]);
  assert.deepEqual(Object.keys(hist), ['77']);
  assert.deepEqual(hist['77'].map(h => h.detalle || h.resultado), ['Se olvidó', 'Resfrío', 'AGENDADA']);
  assert.equal(L.idDeSocio('salud-77-20261109'), '77');
  assert.equal(L.idDeSocio('consulta-abc'), '');
});

test('las estadísticas arrancan de cero el 09/11: la práctica no cuenta ni penaliza', () => conInicioReal(() => {
  const d = entorno([usuario(), ADMIN], { tareas: [
    { id: 'p1', fecha: '2026-11-05', sede: 'bolson', socio_id: '1', socio_nombre: 'A', tipo: 'Socio nuevo', asignado_dni: '30123456', pendiente_desde: '2026-11-05', estado: 'hecha', hecha_en: '2026-11-05T15:00:00.000Z' },
    { id: 'p2', fecha: '2026-11-06', sede: 'bolson', socio_id: '2', socio_nombre: 'B', tipo: 'Socio nuevo', asignado_dni: '30123456', pendiente_desde: '2026-11-06', estado: 'pendiente', hecha_en: '' },
    { id: 'n1', fecha: '2026-11-09', sede: 'bolson', socio_id: '3', socio_nombre: 'C', tipo: 'Socio nuevo', asignado_dni: '30123456', pendiente_desde: '2026-11-09', estado: 'hecha', hecha_en: '2026-11-09T15:00:00.000Z' },
  ] });
  const dia = pedir(d, { accion: 'mi_dia', token: entrar(d) }).data;
  assert.equal(dia.hoy.atrasadas, 0);          // lo pendiente de la práctica empieza a contar desde el lunes
  assert.equal(dia.hoy.pendientes, 1);
  const t = pedir(d, { accion: 'mis_tareas', token: entrar(d) }).data.tareas.find(x => x.id === 'p2');
  assert.equal(t.dias_pendiente, 0);
  assert.equal(dia.racha, 1);                  // el 05/11 no suma a la racha
  const r = pedir(d, { accion: 'rendimiento', token: entrar(d) }).data.personas[0].valores;
  assert.equal(r.tareas_hechas, 1);            // solo la del lunes
  assert.equal(r.tareas_total, 2);             // la hecha del lunes y la pendiente que ahora cuenta desde el lunes
}));

test('cartel de inicio: lo ve quien atiende recepción hasta marcarlo visto, y no lo ve quien administra', () => {
  const d = entorno([usuario(), ADMIN]);
  const cartel = tk => pedir(d, { accion: 'mi_dia', token: tk }).data.cartel;
  assert.deepEqual(cartel(entrar(d)), { clave: 'plan-3-meses-2026-12', visto: false });
  assert.equal(pedir(d, { accion: 'aviso_visto', token: entrar(d), clave: 'otra' }).error, 'datos_invalidos');
  assert.ok(pedir(d, { accion: 'aviso_visto', token: entrar(d), clave: 'plan-3-meses-2026-12' }).ok);
  pedir(d, { accion: 'aviso_visto', token: entrar(d), clave: 'plan-3-meses-2026-12' });   // repetirlo no duplica
  assert.equal(cartel(entrar(d)).visto, true);
  assert.equal(d.repo.leer('avisos').length, 1);
  assert.equal(cartel(entrar(d, ADMIN.dni, '0907')), null);
});

test('el ingreso de un socio nuevo se reclama igual, pero no cuenta como plan largo', () => {
  const venta = (id, extra) => ({ id, fecha: '2026-11-09', sede: 'bolson', dni_cobro: TARDE.dni, nombre_cobro: TARDE.nombre, socio_id: '9', socio_nombre: 'Carla',
    plan: 'ingreso', tipo: 'nuevo', largo: 'no', estado: 'asignada', dni_vendio: '30123456', ...extra });
  const valores = filas => {
    const d = entorno([usuario(), TARDE], { ventas_largas: filas });
    return pedir(d, { accion: 'rendimiento', token: entrar(d) }).data.personas[0].valores;
  };
  const ingreso = valores([venta('i1')]);
  assert.equal(ingreso.nuevos, 1);
  assert.equal(ingreso.planes_largos, undefined);
  // un plan de 3 meses sí mueve los dos, y las filas viejas no traen el campo
  const largo = valores([venta('l1', { plan: 'plan de 3 meses', largo: '1' })]);
  assert.equal(largo.planes_largos, 1);
  assert.equal(valores([venta('v1', { plan: 'plan de 3 meses', largo: undefined })]).planes_largos, 1);
  // quien solo cobró deja de tener ese ingreso
  const d = entorno([usuario(), TARDE], { ventas_largas: [venta('i2')] });
  assert.equal(pedir(d, { accion: 'rendimiento', token: entrar(d, TARDE.dni, '0907') }).data.personas[0].valores.nuevos, 0);
});

test('borrar reconocimientos: solo los pendientes y solo con la clave', () => {
  const b = (id, estado) => ({ id, ts: '2026-11-09T10:00:00.000Z', tipo: 'constancia', sede: 'bolson', socio_nombre: 'A', detalle: 'x', estado });
  const d = entorno([usuario()], { beneficios: [b('1', 'pendiente'), b('2', 'aprobada'), b('3', 'pendiente')] });
  assert.equal(pedir(d, { accion: 'beneficios_borrar', ids: ['1'] }).error, 'clave');
  assert.equal(pedir(d, { accion: 'beneficios_borrar', clave: 'clave-prueba' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'beneficios_borrar', clave: 'clave-prueba', ids: ['1', '2', 'noexiste'] }).data.borradas, 1);
  assert.deepEqual(d.repo.leer('beneficios').map(x => x.id), ['2', '3']);
});

test('sede: separa lo que le queda hoy de lo de los próximos días', () => {
  const t = (id, fecha, estado) => ({ id, fecha, sede: 'bolson', socio_id: id, socio_nombre: 'S', tipo: 'Socio nuevo', asignado_dni: '30123456',
    pendiente_desde: fecha, estado, hecha_en: estado === 'hecha' ? fecha + 'T15:00:00.000Z' : '' });
  const d = entorno([usuario(), COORD], { tareas: [
    t('a', '2026-11-09', 'pendiente'),   // de hoy
    t('b', '2026-11-06', 'pendiente'),   // atrasada
    t('c', '2026-11-11', 'pendiente'),   // de los próximos días
    t('e', '2026-11-12', 'pendiente'),
    t('f', '2026-11-09', 'hecha'),
  ] });
  const p = pedir(d, { accion: 'sede', token: entrar(d, COORD.dni, '0907') }).data.personas.find(x => x.dni === '30123456');
  assert.equal(p.hechas_hoy, 1);
  assert.equal(p.pendientes_hoy, 2);     // la de hoy y la atrasada
  assert.equal(p.atrasadas, 1);
  assert.equal(p.proximos_dias, 2);
  assert.equal(p.hechas_semana, 1);
});

test('la meta del día sale de las horas y se mueve como la de Garmin', () => {
  // 6 horas: base 36, piso 30, techo 70. Sube más rápido de lo que baja.
  assert.equal(L.metaDelDia(6, []), 36);
  assert.equal(L.metaDelDia(8, []), 48);
  assert.equal(L.metaDelDia(6, [40]), 37);          // se pasó por 4: sube 1
  assert.equal(L.metaDelDia(6, [60]), 39);          // se pasó mucho: sube el tope, 3
  assert.equal(L.metaDelDia(6, [36]), 37);          // justo en la meta: igual empuja 1
  assert.equal(L.metaDelDia(6, [30]), 35);          // no llegó una vez: baja 1
  assert.equal(L.metaDelDia(6, [30, 20]), 33);      // dos seguidas: baja más, pero poco (35 - 2)
  assert.equal(L.metaDelDia(6, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 30);   // nunca baja del piso
  assert.equal(L.metaDelDia(6, Array(20).fill(99)), 70);               // nunca pasa del techo
  assert.equal(L.metaDelDia(0, [10]), 0);           // sin horas cargadas, sin meta
});

test('cuenta como mensaje todo contacto con un socio, no solo algunos tipos', () => {
  const m = (tipo, canal) => ({ tipo: tipo, canal: canal });
  assert.ok(L.esContactoConSocio(m('Felicitar por la constancia', 'AU')));
  assert.ok(L.esContactoConSocio(m('Invitar a escanear el QR', 'MP')));
  assert.ok(L.esContactoConSocio(m('Entrena en otra sede', 'PR')));
  assert.ok(L.esContactoConSocio(m('Le vence el plan esta semana', 'MG')));
  assert.ok(!L.esContactoConSocio(m('Apertura del turno', 'PR')));
  assert.ok(!L.esContactoConSocio(m('Controlar stock', 'PR')));
  assert.ok(!L.esContactoConSocio(m('Socio antiguo', 'SIN CONTACTO')));
  assert.ok(!L.esContactoConSocio(m('Socio antiguo', '')));
});

test('reservas sin QR: fuera de turno no se ven', () => {
  const d = entorno([{ ...usuario(), hora_inicio: '00:00', hora_fin: '00:00' }]);
  pedir(d, { accion: 'cargar_fichajes', clave: 'clave-prueba', fecha: d.dia, filas: [], reservas: [{ id: 'a', sede: 'bolson', socio_id: '1', socio: 'S', clase: '', profe: '', hora: '00:00', fin: '23:59' }] });
  assert.equal(pedir(d, { accion: 'fichajes_ver', token: entrar(d) }).data.reservas.length, 0);
  assert.equal(pedir(d, { accion: 'reserva_marcar', token: entrar(d), id: 'a', que: 'contacto' }).error, 'prohibido');
});

test('la eficiencia solo la ve admin, y mi_dia trae ideas', () => {
  const d = equipo({ tareas: [], actividad: [], objetivos: [], rendimiento: [], cierres: [],
    registro: [{ ts: '2026-11-06T12:00:00.000Z', dni: '30123456', canal: 'LL', resultado: 'RESERVA', tipo: 'x', segundos: '60' }] });
  const usuarios = d.repo.leer('usuarios');
  usuarios.find(u => u.dni === '30123456').hora_inicio = '08:00';
  usuarios.find(u => u.dni === '30123456').hora_fin = '14:00';
  d.repo.escribir('usuarios', usuarios);
  const de = dni => pedir(d, { accion: 'rendimiento', token: entrar(d, dni, '0907'), sede: 'bolson' }).data.personas.find(p => p.dni === '30123456');
  const e = de('20000001').eficiencia;
  assert.equal(e.horas, 6);
  assert.equal(e.tareas_hora, 0.2);
  assert.ok(!('eficiencia' in de('25111222')));
  const ideas = pedir(d, { accion: 'mi_dia', token: entrar(d) }).data.ideas;
  assert.ok(ideas.length >= 3 && ideas[0].titulo);
});

// ---------- Turnos: quién espera y quién no ----------

function ambiente(d, turnoLibre = true) {
  const notas = [], log = [];
  return {
    notas, log,
    ahora: () => d.t,
    deps: () => d,
    tomarTurno: () => { log.push('toma'); return turnoLibre; },
    soltarTurno: () => log.push('suelta'),
    guardar: () => log.push('guarda'),
    marcarDueno: a => log.push('dueno:' + a),
    dueno: () => 'cargar_tareas desde 10:00',
    anotar: n => notas.push(n),
  };
}

test('las lecturas se atienden aunque otro pedido tenga el turno', () => {
  const d = entorno();
  const token = entrar(d);
  const am = ambiente(d, false);
  const r = L.atenderPedido({ accion: 'fichajes_ver', token }, am);
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(am.log, []);
});

test('lo que guarda datos espera turno, guarda y lo suelta', () => {
  const d = entorno();
  const am = ambiente(d);
  const r = L.atenderPedido({ accion: 'login', dni: '30123456', pin: '4831' }, am);
  assert.ok(r.ok);
  assert.deepEqual(am.log, ['toma', 'dueno:login', 'guarda', 'suelta']);
});

test('una acción desconocida también espera turno', () => {
  const d = entorno();
  const am = ambiente(d);
  assert.deepEqual(L.atenderPedido({ accion: 'nueva' }, am), { ok: false, error: 'datos_invalidos' });
  assert.equal(am.log[0], 'toma');
});

test('sin turno responde ocupado y anota quién lo tiene', () => {
  const d = entorno();
  const am = ambiente(d, false);
  assert.deepEqual(L.atenderPedido({ accion: 'login', dni: '1', pin: '2' }, am), { ok: false, error: 'ocupado' });
  assert.equal(am.notas.length, 1);
  assert.equal(am.notas[0].evento, 'ocupado');
  assert.equal(am.notas[0].accion, 'login');
  assert.equal(am.notas[0].dueno, 'cargar_tareas desde 10:00');
});

test('si algo falla igual suelta el turno', () => {
  const d = entorno();
  const am = ambiente(d);
  am.deps = () => { throw new Error('planilla caída'); };
  assert.deepEqual(L.atenderPedido({ accion: 'login' }, am), { ok: false, error: 'interno' });
  assert.equal(am.log[am.log.length - 1], 'suelta');
});

test('una falla en una lectura responde interno', () => {
  const d = entorno();
  const am = ambiente(d);
  am.deps = () => { throw new Error('planilla caída'); };
  assert.deepEqual(L.atenderPedido({ accion: 'fichajes_ver' }, am), { ok: false, error: 'interno' });
});

test('un pedido lento queda anotado, sin datos del pedido', () => {
  const d = entorno();
  const token = entrar(d);
  const am = ambiente(d);
  const real = am.deps;
  am.deps = () => { d.t += 20000; return real(); };
  L.atenderPedido({ accion: 'fichajes_ver', token }, am);
  assert.equal(am.notas[0].evento, 'lento');
  assert.equal(am.notas[0].accion, 'fichajes_ver');
  assert.equal(am.notas[0].ms, 20000);
  assert.ok(!JSON.stringify(am.notas).includes(token));
});

test('toda acción que no espera turno de verdad no escribe nada', () => {
  const d = entorno([usuario({ roles: 'admin,recepcion' })]);
  const token = entrar(d);
  let escrituras = 0;
  const { escribir, agregar } = d.repo;
  d.repo.escribir = (...a) => { escrituras++; return escribir(...a); };
  d.repo.agregar = (...a) => { escrituras++; return agregar(...a); };
  const lista = Array.from(L.accionesDeLectura());
  assert.ok(lista.length >= 9);
  for (const accion of lista) {
    for (const extra of [{}, { adelantar: true }, { dni: '30123456' }, { sede: 'bolson' }, { clave: 'clave-prueba' }]) L.manejar({ accion, token, ...extra }, d);
    assert.equal(escrituras, 0, accion + ' escribió');
  }
});

test('servidor_ver pide la clave y devuelve lo último', () => {
  const filas = Array.from({ length: 60 }, (_, i) => ({ ts: String(i), evento: 'lento', accion: 'x', dueno: '', ms: '1' }));
  const d = entorno([usuario()], { servidor: filas });
  assert.equal(L.manejar({ accion: 'servidor_ver', clave: 'mal' }, d).ok, false);
  const r = L.manejar({ accion: 'servidor_ver', clave: 'clave-prueba' }, d);
  assert.equal(r.data.filas.length, 50);
  assert.equal(r.data.filas[49].ts, '59');
});

test('permisos: las reservas de otra sede, solo con «todas las sedes»; responsable de sede y recepción, la suya', () => {
  const d = equipo({ proximas: [franja('2026-11-12', '07:00', '', 'puelo')] });
  assert.equal(pedir(d, { accion: 'ocupacion_ver', token: entrar(d, '25111222', '0907'), sede: 'puelo' }).data.sede, 'bolson');
  d.repo.hojas.lectura = [{ dni: COORD.dni, activa: 'true', todas: 'true' }];
  const coord = pedir(d, { accion: 'ocupacion_ver', token: entrar(d, '25111222', '0907'), sede: 'puelo' });
  assert.ok(coord.ok, JSON.stringify(coord));
  assert.equal(coord.data.sede, 'puelo');
  assert.equal(pedir(d, { accion: 'ocupacion_ver', token: entrar(d), sede: 'puelo' }).data.sede, 'bolson');
});

test('permisos: solo admin elige qué pestañas se ocultan, y llegan al entrar y en mi día', () => {
  const d = equipo({ tareas: [], permisos: [] });
  const rec = entrar(d), adm = entrar(d, '20000001', '0907');
  assert.equal(pedir(d, { accion: 'usuario_permisos', token: rec, dni: '30123456', ocultas: [] }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'usuario_permisos', token: adm, dni: '30123456', ocultas: ['inventada'] }).error, 'datos_invalidos');
  assert.ok(pedir(d, { accion: 'usuario_permisos', token: adm, dni: '30123456', ocultas: ['reservas', 'liq'] }).ok);
  assert.deepEqual(pedir(d, { accion: 'login', dni: '30123456', pin: '4831' }).data.ocultas, ['reservas', 'liq', 'infkine']);   // el informe kinésico, solo kinesiólogos
  assert.deepEqual(pedir(d, { accion: 'mi_dia', token: rec }).data.ocultas, ['reservas', 'liq', 'infkine']);
  assert.deepEqual(pedir(d, { accion: 'usuarios_listar', token: adm }).data.find(u => u.dni === '30123456').ocultas, ['reservas', 'liq']);
  // lo oculto tampoco se puede pedir por fuera de la pantalla
  assert.equal(pedir(d, { accion: 'ocupacion_ver', token: rec }).error, 'prohibido');
  pedir(d, { accion: 'usuario_permisos', token: adm, dni: '30123456', ocultas: [] });
  assert.ok(pedir(d, { accion: 'ocupacion_ver', token: rec }).ok);
  assert.equal(d.repo.leer('permisos').length, 1);
});

test('beneficio autorizado: recepción de la sede lo ve primero, avisa una vez y se cierra para todas (Emanuel, 01/12/2026)', () => {
  const d = equipo({ tareas: [] });
  const ana = entrar(d), adm = entrar(d, '20000001', '0907');
  const id = pedir(d, { accion: 'beneficio_crear', token: ana, socio_nombre: 'Marta Quiroga', nuevo_socio: 'Juan Paz' }).data.id;
  const ver = () => pedir(d, { accion: 'mi_dia', token: ana }).data.beneficios_avisar;
  assert.deepEqual(ver(), []);                                    // sin autorizar, nada
  assert.equal(pedir(d, { accion: 'beneficio_avisado', token: ana, id }).error, 'datos_invalidos');
  pedir(d, { accion: 'beneficio_decidir', token: adm, id, estado: 'aprobada' });
  assert.equal(ver()[0].socio_nombre, 'Marta Quiroga');
  assert.equal(pedir(d, { accion: 'beneficio_avisado', token: ana, id }).data.ya, false);
  assert.deepEqual(ver(), []);
  assert.equal(pedir(d, { accion: 'beneficio_avisado', token: ana, id }).data.ya, true);
  assert.equal(d.repo.hojas.actividad.filter(a => a.nombre === 'Marta Quiroga' && a.tipo === 'mensaje').length, 1);
});

test('tareas viejas: cierra las ya contactadas y pasa las atrasadas de a 5 a quien tiene menos (Emanuel, 01/12/2026)', () => {
  const u = (dni, extra) => Object.assign({ dni, sede: 'puelo', roles: 'recepcion', activo: 'true' }, extra);
  const tareas = [];
  for (let i = 1; i <= 20; i++) tareas.push({ id: 't' + i, sede: 'puelo', socio_id: 'antiguo-' + i, socio_nombre: 'Socio ' + i, tipo: 'Socio antiguo: invitarlo', asignado_dni: 'azul', pendiente_desde: '2026-11-10', fecha: '2026-11-10', estado: 'pendiente' });
  tareas.push({ id: 'ap', sede: 'puelo', socio_id: 'apertura', socio_nombre: 'Apertura', tipo: 'Apertura del turno', asignado_dni: 'azul', pendiente_desde: '2026-11-10', fecha: '2026-11-10', estado: 'pendiente' });
  const d = { tareas, fecha: '2026-12-01', usuarios: [u('azul'), u('ara'), u('otraSede', { sede: 'bolson' })], ausencias: [],
    registro: [{ sede: 'puelo', socio_id: '1', resultado: 'NOTIFICADO', ts: '2026-11-20T15:00:00.000Z' }],
    actividad: [{ sede: 'puelo', tipo: 'mensaje', nombre: 'socio 2', ts: '2026-11-20T15:00:00.000Z' }] };
  const r = L.ordenarViejas(d);
  assert.deepEqual([r.cerradas, r.pasadas], [2, 5]);
  assert.equal(tareas.filter(t => t.asignado_dni === 'ara').length, 5);
  assert.equal(tareas.find(t => t.id === 'ap').asignado_dni, 'azul');
  assert.equal(L.ordenarViejas(d).pasadas, 0);                 // otra carga el mismo día no supera el tope
  d.fecha = '2026-12-02';
  assert.equal(L.ordenarViejas(d).pasadas, 4);                 // al día siguiente siguen, hasta emparejar (18 → 9 y 9)
  assert.equal(L.ordenarViejas(d).pasadas, 0);                 // y no vuelven para atrás
  d.usuarios[1].activo = 'false';
  assert.equal(L.ordenarViejas(d).pasadas, 0);                 // sin compañera en la sede no se mueve nada
});

test('tareas viejas: no pasan a quien está en otro turno, salvo que esa persona esté ausente (Emanuel, 04/12/2026)', () => {
  const u = (dni, turno) => ({ dni, turno, sede: 'puelo', roles: 'recepcion', activo: 'true' });
  const t = n => ({ id: 't' + n, sede: 'puelo', socio_id: 'antiguo-' + n, socio_nombre: 'S ' + n, tipo: 'Socio antiguo: invitarlo', asignado_dni: 'azul', pendiente_desde: '2026-11-10', estado: 'pendiente' });
  const d = { tareas: [t(1), t(2), t(3), t(4)], fecha: '2026-12-01', usuarios: [u('azul', 'tarde'), u('ara', 'manana')], ausencias: [], actividad: [], registro: [] };
  assert.equal(L.ordenarViejas(d).pasadas, 0);                    // Ara es de la mañana: los socios del profe de la tarde no van a ella
  assert.ok(d.tareas.every(x => x.asignado_dni === 'azul'));
  d.ausencias = [{ profe_dni: 'azul', desde: '2026-12-01', hasta: '2026-12-01' }];
  assert.ok(L.ordenarViejas(d).pasadas > 0);                      // si Azul falta, las cubre Ara
});

test('tareas viejas: las que esperan confirmación no se mueven y un «no contesta» no las cierra', () => {
  const u = dni => ({ dni, sede: 'puelo', roles: 'recepcion', activo: 'true' });
  const t = (id, n) => ({ id, sede: 'puelo', socio_id: 'antiguo-' + n, socio_nombre: 'S ' + n, tipo: 'Socio antiguo: invitarlo', asignado_dni: 'azul', pendiente_desde: '2026-11-10', estado: 'pendiente' });
  const d = { tareas: [t('a', 1), t('b', 2), t('c', 3)], fecha: '2026-12-01', usuarios: [u('azul'), u('ara')], ausencias: [], actividad: [],
    registro: [{ tarea_id: 'a', sede: 'puelo', socio_id: 'antiguo-1', resultado: 'ESPERANDO', fecha_resultado: '2026-12-05', ts: '2026-11-20T15:00:00.000Z' },
      { sede: 'puelo', socio_id: '2', resultado: 'NO CONTESTA', ts: '2026-11-20T15:00:00.000Z' }] };
  assert.equal(L.ordenarViejas(d).cerradas, 0);
  assert.equal(d.tareas[0].asignado_dni, 'azul');
  assert.equal(d.tareas[1].estado, 'pendiente');
});

test('uso_compactar junta las filas viejas por persona y día sin perder minutos', () => {
  const d = equipo({ uso: [
    { ts: '2026-11-10T12:00:00Z', dni: 'a', fecha: '2026-11-10', activos: '1,2', quieta: '', otra: '' },
    { ts: '2026-11-10T13:00:00Z', dni: 'a', fecha: '2026-11-10', activos: '2,3', quieta: '9', otra: '' },
    { ts: '2026-11-10T13:00:00Z', dni: 'b', fecha: '2026-11-10', activos: '5', quieta: '', otra: '' },
  ] });
  const r = pedir(d, { accion: 'uso_compactar', clave: 'clave-prueba' });
  assert.deepEqual(r.data, { antes: 3, despues: 2 });
  const a = d.repo.hojas.uso.find(f => f.dni === 'a');
  assert.equal(a.activos, '1,2,3');
  assert.equal(a.quieta, '9');
  assert.equal(a.ts, '2026-11-10T13:00:00Z');
});

test('marcar y registrar uso cambian solo su fila (no reescriben la hoja entera)', () => {
  const d = equipo({ tareas: [], actividad: [], uso: [] });
  const token = entrar(d);
  let escrituras = 0;
  const escribir = d.repo.escribir;
  d.repo.escribir = (h, f) => { if (h === 'tareas' || h === 'uso') escrituras++; return escribir(h, f); };
  d.repo.hojas.tareas = [
    { id: 'T1', fecha: '2026-11-09', sede: 'bolson', socio_id: '1', socio_nombre: 'A B', profe: '', tipo: 'Le vence el plan', prioridad: '1', situacion: '', accion: '', ultima_anotacion: '', asignado_dni: '30123456', pendiente_desde: '2026-11-09', estado: 'pendiente', hecha_en: '', intro: '' },
    { id: 'T2', fecha: '2026-11-09', sede: 'bolson', socio_id: '2', socio_nombre: 'C D', profe: '', tipo: 'Le vence el plan', prioridad: '1', situacion: '', accion: '', ultima_anotacion: '', asignado_dni: '30123456', pendiente_desde: '2026-11-09', estado: 'pendiente', hecha_en: '', intro: '' },
  ];
  const r = pedir(d, { accion: 'marcar', token, id_marca: 'm1', tarea_id: 'T2', canal: 'LL', resultado: 'RESERVA', detalle: 'x' });
  assert.ok(r.ok, r.error);
  assert.equal(d.repo.hojas.tareas[1].estado, 'hecha');
  assert.equal(d.repo.hojas.tareas[0].estado, 'pendiente');
  assert.equal(escrituras, 0, 'marcar no debe reescribir toda la hoja de tareas');
  pedir(d, { accion: 'uso', token, fecha: '2026-11-09', activos: [1, 2] });
  pedir(d, { accion: 'uso', token, fecha: '2026-11-09', activos: [2, 3] });
  assert.equal(escrituras, 0);
  assert.equal(d.repo.hojas.uso.length, 1);
  assert.equal(d.repo.hojas.uso[0].activos, '1,2,3');
});

test('evaluaciones_cargadas cierra solo la «sin cargar» pendiente de esos socios', () => {
  const t = (id, socio, tipo) => ({ id, socio_id: socio, tipo, estado: 'pendiente', sede: 'puelo', fecha: '2026-11-05', asignado_dni: '30123456' });
  const d = entorno([usuario()], { tareas: [t('a', 'evalfalta-7', 'Evaluación sin cargar'), t('b', 'evalfalta-8', 'Evaluación sin cargar'), t('c', 'eval-7', 'Coordinar reevaluación')] });
  assert.equal(pedir(d, { accion: 'evaluaciones_cargadas', clave: 'mala', socios: ['7'] }).ok, false);
  assert.deepEqual(pedir(d, { accion: 'evaluaciones_cargadas', clave: 'clave-prueba', socios: ['7'] }).data, { cerradas: 1 });
  assert.deepEqual(d.repo.hojas.tareas.map(x => x.estado), ['hecha', 'pendiente', 'pendiente']);
});
