// Guardia del reparto de la agenda (Emanuel, 21/12/2026): cada turno (aviso e ingreso) lo ve UNA sola recepcionista, la de su sede
// que está trabajando a la hora del turno. Nunca dos, nunca ninguna, nunca la de otro turno ni la de otra sede.
// Los horarios son los reales (respaldo del 21/12): Puelo Ara 08-14 y Azul 15-21; Bolsón Lucía 08-15 y Giselle 15-21; Bariloche Keila 07-15 y Rubén 15-21.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const con = (u, extra) => Object.assign(usuario(u), extra);
const EQUIPO = [
  con({ dni: '30000001', nombre: 'Ara Stettler', sede: 'puelo', turno: 'manana' }, { hora_inicio: '08:00', hora_fin: '14:00' }),
  con({ dni: '30000002', nombre: 'Azul Villar', sede: 'puelo', turno: 'tarde' }, { hora_inicio: '15:00', hora_fin: '21:00' }),
  con({ dni: '30000003', nombre: 'Lucía Coronado', sede: 'bolson', turno: 'manana', roles: 'recepcion,coordinador,admin' }, { hora_inicio: '08:00', hora_fin: '15:00' }),
  con({ dni: '30000004', nombre: 'Giselle Gallardo', sede: 'bolson', turno: 'tarde' }, { hora_inicio: '15:00', hora_fin: '21:00' }),
  con({ dni: '30000005', nombre: 'Keila Almada', sede: 'bariloche', turno: 'manana', roles: 'recepcion,coordinador' }, { hora_inicio: '07:00', hora_fin: '15:00' }),
  con({ dni: '30000006', nombre: 'Rubén Ludueña', sede: 'bariloche', turno: 'tarde' }, { hora_inicio: '15:00', hora_fin: '21:00' }),
];
const EMANUEL = usuario({ dni: '30000009', nombre: 'Emanuel Lezcano', roles: 'profe,coordinador,admin', sede: 'puelo' });
const AGUS = usuario({ dni: '30000010', nombre: 'Agustina Ostarriecht', roles: 'profe', sede: 'puelo' });

const HOY = '2026-12-21', FECHA = '2026-12-23';     // miércoles: se avisa el lunes
const en = repo => depsFalsas({ repo, hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
const pedir = (d, u, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni: u.dni, pin: '4831' }, d).data.token }, req), d);

function turno(i, sede, hora, tipo = 'reevaluacion') {
  return { id: 't' + i, tipo, sede, fecha: FECHA, hora, profe: AGUS.nombre, profe_dni: AGUS.dni, socio_id: String(i), socio_nombre: 'Socio ' + i,
    estado: 'agendado', telefono: '2944123456', aviso: '', ingreso: '' };
}

function entorno(turnos) {
  const repo = repoFalso({ usuarios: [...EQUIPO, EMANUEL, AGUS] });
  // Agustina tiene una franja de 13 a 14 y otra de 17 a 22 (el caso real que se le colaba a Ara)
  repo.hojas.profe_horarios = [
    { profe: AGUS.nombre, sede: 'puelo', dias: '0,1,2,3,4', desde: '13:00', hasta: '14:00' },
    { profe: AGUS.nombre, sede: 'puelo', dias: '0,1,2,3,4', desde: '17:00', hasta: '22:00' },
  ];
  repo.hojas.agenda = turnos;
  return repo;
}

test('la reevaluación de las 21:00 con Agustina no le llega a Ara (de la mañana): es de Azul', () => {
  const repo = entorno([turno(1, 'puelo', '21:00'), turno(2, 'puelo', '09:00')]);
  const ve = u => pedir(en(repo), u, { accion: 'agenda_avisos' }).data.recepcion.avisos.map(a => a.hora);
  assert.deepEqual(ve(EQUIPO[0]), ['09:00']);       // Ara: solo la de la mañana
  assert.deepEqual(ve(EQUIPO[1]), ['21:00']);       // Azul: la de la noche
});

test('cada turno de cada sede y hora lo ve UNA sola recepcionista, la que trabaja a esa hora en esa sede', () => {
  const horas = [];
  for (let h = 7; h <= 21; h++) horas.push(String(h).padStart(2, '0') + ':00');
  const turnos = [];
  let n = 0;
  ['puelo', 'bolson', 'bariloche'].forEach(sede => horas.forEach(hora => turnos.push(turno(++n, sede, hora))));
  const repo = entorno(turnos);
  const d = en(repo);
  const vistos = {};
  EQUIPO.forEach(u => {
    const av = pedir(d, u, { accion: 'agenda_avisos' }).data.recepcion.avisos;
    av.forEach(a => { (vistos[a.id] = vistos[a.id] || []).push(u); assert.equal(u.sede, a.sede, `${u.nombre} ve un turno de otra sede (${a.sede} ${a.hora})`); });
  });
  turnos.forEach(t => {
    const quienes = vistos[t.id] || [];
    assert.equal(quienes.length, 1, `${t.sede} ${t.hora}: lo ve ${quienes.length} recepcionistas (${quienes.map(u => u.nombre).join(', ')})`);
    const u = quienes[0];
    const enTurno = u.hora_inicio <= t.hora && t.hora < u.hora_fin;
    const manana = t.hora < '14:00';
    assert.ok(enTurno || u.turno === (manana ? 'manana' : 'tarde'), `${t.sede} ${t.hora}: lo ve ${u.nombre}, que no está a esa hora`);
  });
});

test('una coordinadora que también es recepcionista ve solo lo de su puesto; Emanuel (sin puesto) ve todo', () => {
  const repo = entorno([turno(1, 'puelo', '21:00'), turno(2, 'bolson', '09:00'), turno(3, 'bolson', '18:00')]);
  const ve = u => pedir(en(repo), u, { accion: 'agenda_avisos' }).data.recepcion.avisos.map(a => a.id).sort();
  assert.deepEqual(ve(EQUIPO[2]), ['t2']);          // Lucía (Bolsón, mañana): solo el de las 9 de Bolsón
  assert.deepEqual(ve(EQUIPO[3]), ['t3']);          // Giselle: el de las 18
  assert.deepEqual(ve(EMANUEL), ['t1', 't2', 't3']);
});

// ---- Guardia de la carga de tareas (misma fecha): ninguna tarea pendiente queda con quien no corresponde ----
const tarea = (id, socio, sede, asignado, extra) => Object.assign({ id, socio_id: socio, sede, asignado_dni: asignado, estado: 'pendiente', tipo: 'Evaluación sin cargar', profe: '' }, extra);
const KEILA = EQUIPO[4], AZUL = EQUIPO[1], RUBEN = EQUIPO[5], LUCIA = EQUIPO[2], GISELLE = EQUIPO[3];
const ONLINE = { dni: KEILA.dni, ids: ['1986', '265'] };

test('guardia: una tarea de Bolsón en manos de Azul (Puelo) pasa a recepción de Bolsón', () => {
  const t = [tarea('a', 'evalfalta-683', 'bolson', AZUL.dni)];
  const c = L.guardiaResponsable(t, EQUIPO, ONLINE);
  assert.equal(c.length, 1);
  assert.equal(EQUIPO.find(u => u.dni === t[0].asignado_dni).sede, 'bolson');
});

test('guardia: lo de un socio online va a la encargada online, aunque la tuviera Rubén', () => {
  const t = [tarea('b', 'antiguo-1986', 'bolson', RUBEN.dni), tarea('c', '265', 'bolson', GISELLE.dni), tarea('d', 'evalfalta-1986', 'bolson', KEILA.dni)];
  L.guardiaResponsable(t, EQUIPO, ONLINE);
  assert.deepEqual(t.map(x => x.asignado_dni), [KEILA.dni, KEILA.dni, KEILA.dni]);
});

test('guardia: lo correcto no se toca (sede propia, online con la encargada, cubre, mas-, hechas) y sin encargada no hace nada', () => {
  const t = [tarea('e', '10', 'puelo', EQUIPO[0].dni), tarea('f', '1986', 'bolson', KEILA.dni), tarea('g', '11', 'bolson', AZUL.dni, { cubre: '1' }),
    tarea('mas-h', '12', 'bolson', AZUL.dni), tarea('i', '13', 'bolson', AZUL.dni, { estado: 'hecha' })];
  assert.equal(L.guardiaResponsable(t, EQUIPO, ONLINE).length, 0);
  const mal = [tarea('j', '14', 'bolson', AZUL.dni)];
  assert.equal(L.guardiaResponsable(mal, EQUIPO, { dni: '', ids: [] }).length, 0);
  assert.equal(mal[0].asignado_dni, AZUL.dni);
});

test('guardia: una tarea con una persona dada de baja pasa a recepción activa de la sede', () => {
  const baja = con({ dni: '30000099', nombre: 'Estanislao', sede: 'bolson', turno: 'tarde', activo: false });
  const t = [tarea('k', '15', 'bolson', baja.dni)];
  L.guardiaResponsable(t, [...EQUIPO, baja], ONLINE);
  assert.ok([LUCIA.dni, GISELLE.dni].includes(t[0].asignado_dni));
});
