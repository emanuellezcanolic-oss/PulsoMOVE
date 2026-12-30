const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const PROFE = usuario({ dni: '20111222', nombre: 'Javier Luna', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20555666', nombre: 'Rita Sosa', roles: 'recepcion', sede: 'puelo' });
const RECE_B = usuario({ dni: '20999000', nombre: 'Keila Paz', roles: 'recepcion', sede: 'bariloche' });
const LUNES = '2026-11-30', MIERCOLES = '2026-12-02', JUEVES = '2026-12-03';

function entorno() {
  const repo = repoFalso({ usuarios: [PROFE, RECE, RECE_B] });
  repo.hojas.profe_horarios = [{ profe: 'Javier Luna', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }];
  return repo;
}
const en = (repo, hoy) => depsFalsas({ repo, hoy, ahora: Date.parse(hoy + 'T15:00:00Z') });
const pedir = (d, dni, req) => L.manejar(Object.assign({ token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, req), d);
const reservar = (d, extra) => pedir(d, RECE.dni, Object.assign({ accion: 'agenda_guardar', fecha: LUNES, sede: 'puelo', tipo: 'reevaluacion', hora: '09:00', profe_dni: PROFE.dni, socio_id: '1', socio_nombre: 'Ana Paz' }, extra));

test('el aviso aparece 2 días antes; un turno de lunes se avisa el viernes', () => {
  const repo = entorno();
  assert.equal(reservar(en(repo, '2026-11-25')).ok, true);
  const av = hoy => pedir(en(repo, hoy), RECE.dni, { accion: 'agenda_avisos' }).data.recepcion.avisos;
  assert.equal(av('2026-11-26').length, 0);      // jueves: todavía no
  const v = av('2026-11-27');                    // viernes: le toca
  assert.equal(v.length, 1);
  assert.equal(v[0].socio, 'Ana Paz');
  assert.match(v[0].mensaje, /Hola Ana, ¿cómo estás\?.*reevaluación con Javier Luna, profesional de MOVE, el lunes 30\/11 a las 09:00/);
  assert.equal(v[0].wa, '');                     // reevaluación: todavía no hay celular
});

test('un turno de jueves se avisa el martes; el celular del ingreso arma el WhatsApp', () => {
  const repo = entorno();
  assert.equal(reservar(en(repo, '2026-11-25'), { fecha: JUEVES, tipo: 'ingreso', socio_id: '', socio_nombre: 'Eva Mar', telefono: '2944 123456' }).ok, true);
  const av = hoy => pedir(en(repo, hoy), RECE.dni, { accion: 'agenda_avisos' }).data.recepcion.avisos;
  assert.equal(av('2026-12-01').length, 1);
  assert.equal(av('2026-11-30').length, 0);
  assert.ok(av('2026-12-01')[0].wa.startsWith('https://wa.me/5492944123456?text='));
});

test('marcar avisado lo saca de la lista; «no puede» queda visible y el profe lo ve', () => {
  const repo = entorno();
  const id = reservar(en(repo, '2026-11-25')).data.id;
  const d = en(repo, '2026-11-27');
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_aviso', id, resultado: 'no_puede' }).ok, true);
  const r = pedir(d, RECE.dni, { accion: 'agenda_avisos' }).data.recepcion;
  assert.equal(r.avisos.length, 1);
  assert.equal(r.avisos[0].no_puede, true);
  const lunes = en(repo, LUNES);
  assert.equal(pedir(lunes, PROFE.dni, { accion: 'agenda_avisos' }).data.profe.hoy[0].no_puede, true);
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_aviso', id, resultado: 'avisado', celular: '2944 555123' }).ok, true);
  const r2 = pedir(d, RECE.dni, { accion: 'agenda_avisos' }).data.recepcion;
  assert.equal(r2.avisos.length, 0);
  assert.equal(r2.avisados_hoy, 1);
  assert.equal(repo.hojas.agenda[0].telefono, '5492944555123');
});

test('el profe ve lo de hoy y mañana sin celular; otra sede no ve el aviso; un número inválido se rechaza', () => {
  const repo = entorno();
  const id = reservar(en(repo, '2026-11-25'), { fecha: MIERCOLES }).data.id;
  const p = pedir(en(repo, '2026-12-01'), PROFE.dni, { accion: 'agenda_avisos' }).data;
  assert.equal(p.recepcion, undefined);
  assert.equal(p.profe.hoy.length, 0);
  assert.equal(p.profe.manana.length, 1);
  assert.equal(JSON.stringify(p).indexOf('telefono'), -1);
  assert.equal(pedir(en(repo, '2026-12-01'), RECE_B.dni, { accion: 'agenda_avisos' }).data.recepcion.avisos.length, 0);
  assert.equal(pedir(en(repo, '2026-12-01'), RECE_B.dni, { accion: 'agenda_aviso', id, resultado: 'avisado' }).error, 'prohibido');
  assert.equal(pedir(en(repo, '2026-12-01'), RECE.dni, { accion: 'agenda_aviso', id, resultado: 'avisado', celular: '12' }).error, 'celular_invalido');
  assert.equal(pedir(en(repo, '2026-12-01'), PROFE.dni, { accion: 'agenda_aviso', id, resultado: 'avisado' }).error, 'prohibido');
});

test('el día del ingreso: aparece la tarjeta, cargarlo en MOVE y el café suman a recepción una sola vez', () => {
  const repo = entorno();
  repo.hojas.profe_horarios.push({ profe: 'Belén Ruiz', sede: 'bolson', dias: '0-4', desde: '08:00', hasta: '15:00' });
  const id = reservar(en(repo, '2026-11-25'), { tipo: 'ingreso', socio_id: '', socio_nombre: 'Eva Mar', telefono: '2944 123456' }).data.id;
  const d = en(repo, LUNES);
  const ing = pedir(d, RECE.dni, { accion: 'agenda_avisos' }).data.recepcion.ingresos_hoy;
  assert.equal(ing.length, 1);
  assert.equal(ing[0].hay_cafe, false);                       // Lago Puelo todavía no tiene café
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_ingreso', id, paso: 'cafe' }).error, 'datos_invalidos');
  assert.equal(pedir(en(repo, '2026-11-27'), RECE.dni, { accion: 'agenda_ingreso', id, paso: 'cargado' }).error, 'datos_invalidos');   // solo el día del turno
  assert.equal(pedir(d, PROFE.dni, { accion: 'agenda_ingreso', id, paso: 'cargado' }).error, 'prohibido');
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_ingreso', id, paso: 'cargado' }).ok, true);
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_ingreso', id, paso: 'cargado' }).ok, true);      // repetirlo no suma dos veces
  assert.equal(repo.hojas.actividad.filter(a => a.tipo === 'ingreso_cargado').length, 1);
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_avisos' }).data.recepcion.ingresos_hoy[0].cargado, true);
  const dia = pedir(d, RECE.dni, { accion: 'mi_dia' }).data;
  assert.ok(dia.puntos >= 3);
});

test('avisar un turno cuenta como mensaje y suma un punto, una sola vez', () => {
  const repo = entorno();
  const id = reservar(en(repo, '2026-11-25')).data.id;
  const d = en(repo, '2026-11-27');
  pedir(d, RECE.dni, { accion: 'agenda_aviso', id, resultado: 'avisado' });
  pedir(d, RECE.dni, { accion: 'agenda_aviso', id, resultado: 'avisado' });
  assert.equal(repo.hojas.actividad.filter(a => a.tipo === 'aviso_turno').length, 1);
  const dia = pedir(d, RECE.dni, { accion: 'mi_dia' }).data;
  assert.equal(dia.hoy.mensajes, 1);
  assert.equal(dia.puntos, 1);
});

test('café del ingreso: se anota si se lo ofreció y si lo tomó; la tarjeta aparece 30 minutos antes de la hora', () => {
  const repo = repoFalso({ usuarios: [PROFE, RECE, usuario({ dni: '20444555', nombre: 'Belén Ruiz', roles: 'profe', sede: 'bolson' }), usuario({ dni: '20666777', nombre: 'Tani Cena', roles: 'recepcion', sede: 'bolson' })] });
  repo.hojas.profe_horarios = [{ profe: 'Belén Ruiz', sede: 'bolson', dias: '0-4', desde: '08:00', hasta: '15:00' }];
  const TANI = '20666777';
  const id = pedir(en(repo, '2026-11-25'), TANI, { accion: 'agenda_guardar', fecha: LUNES, sede: 'bolson', tipo: 'ingreso', hora: '10:00', profe_dni: '20444555', socio_nombre: 'Eva Mar', telefono: '2944 123456' }).data.id;
  const a = (hh, mm) => ({ repo, hoy: LUNES, ahora: Date.parse(LUNES + 'T' + hh + ':' + mm + ':00Z') });
  const dep = (hh, mm) => depsFalsas(a(hh, mm));      // 13:00Z = 10:00 en Argentina
  assert.equal(pedir(dep('12', '20'), TANI, { accion: 'agenda_avisos' }).data.recepcion.ingresos_hoy[0].en_hora, false);   // 09:20
  const d = dep('12', '40');                                                                                                // 09:40
  const x = pedir(d, TANI, { accion: 'agenda_avisos' }).data.recepcion.ingresos_hoy[0];
  assert.equal(x.en_hora, true);
  assert.equal(x.hay_cafe, true);
  assert.equal(pedir(d, TANI, { accion: 'agenda_ingreso', id, paso: 'cafe', respuesta: 'quizas' }).error, 'datos_invalidos');
  assert.equal(pedir(d, TANI, { accion: 'agenda_ingreso', id, paso: 'cafe', respuesta: 'no_quiso' }).ok, true);
  assert.equal(pedir(d, TANI, { accion: 'agenda_avisos' }).data.recepcion.ingresos_hoy[0].cafe, 'no_quiso');
  assert.equal(pedir(d, TANI, { accion: 'agenda_ingreso', id, paso: 'cafe', respuesta: 'tomo' }).ok, true);      // se puede corregir
  assert.equal(repo.hojas.agenda[0].cafe, 'tomo');
});

test('el aviso le toca a la recepción del mismo turno que el profe que evalúa; coordinación ve todo; sin nadie de ese turno, todos', () => {
  const AGUS = usuario({ dni: '20333444', nombre: 'Agus Sol', roles: 'profe', sede: 'puelo' });
  const MANANA = usuario({ dni: '20555666', nombre: 'Ara Stettler', roles: 'recepcion', sede: 'puelo', turno: 'manana' });
  const TARDE = usuario({ dni: '20888999', nombre: 'Lucía Paz', roles: 'recepcion', sede: 'puelo', turno: 'tarde' });
  const COORD = usuario({ dni: '20777888', nombre: 'Coord Uno', roles: 'coordinador', sede: 'puelo' });
  const repo = repoFalso({ usuarios: [PROFE, AGUS, MANANA, TARDE, COORD] });
  repo.hojas.profe_horarios = [{ profe: 'Javier Luna', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }, { profe: 'Agus Sol', sede: 'puelo', dias: '0-4', desde: '15:00', hasta: '22:00' }];
  const res = (dni, extra) => pedir(en(repo, '2026-11-25'), dni, Object.assign({ accion: 'agenda_guardar', fecha: LUNES, sede: 'puelo', tipo: 'reevaluacion', hora: '16:00', profe_dni: AGUS.dni, socio_id: '1', socio_nombre: 'Ana Paz' }, extra));
  assert.equal(res(MANANA.dni).ok, true);                                                          // con Agus (tarde)
  assert.equal(res(MANANA.dni, { hora: '09:00', profe_dni: PROFE.dni, socio_id: '2', socio_nombre: 'Beto Gil' }).ok, true);   // con Javier (mañana)
  const ve = dni => pedir(en(repo, '2026-11-27'), dni, { accion: 'agenda_avisos' }).data.recepcion.avisos.map(a => a.socio).sort();
  assert.deepEqual(ve(MANANA.dni), ['Beto Gil']);
  assert.deepEqual(ve(TARDE.dni), ['Ana Paz']);
  assert.deepEqual(ve(COORD.dni), ['Ana Paz', 'Beto Gil']);
  // si se va la recepción de la tarde, le toca a la de la mañana
  repo.hojas.usuarios.find(u => u.dni === TARDE.dni).activo = 'no';
  assert.deepEqual(ve(MANANA.dni), ['Ana Paz', 'Beto Gil']);
});

test('kinesiología: el mensaje avisa las 24 horas para cancelar; el del profe no', () => {
  const t = { socio_nombre: 'Ana Paz', tipo: 'ingreso', fecha: '2027-01-05', hora: '07:30' };
  const kine = L.agendaMensajeAviso(Object.assign({ profe: 'Santiago' }, t));
  assert.match(kine, /kinesiología con Lic\. Santiago, profesional de MOVE, el martes 05\/01 a las 07:30/);
  assert.match(kine, /24 horas.*se abona igual/);
  assert.ok(!L.agendaMensajeAviso(Object.assign({ profe: 'Javier Luna' }, t)).includes('24 horas'));
});

test('si el día del aviso es feriado o fin de semana, pasa al hábil anterior', () => {
  assert.equal(L.agendaFechaAviso('2026-12-28'), '2026-12-24');   // lunes después de Navidad: jueves
  assert.equal(L.agendaFechaAviso('2027-01-04'), '2026-12-31');
});

test('sin mandar el aviso recepción no cierra el día; avisando sí', () => {
  const repo = entorno();
  const id = reservar(en(repo, '2026-11-25')).data.id;
  const d = en(repo, '2026-11-27');
  const cerrar = () => pedir(d, RECE.dni, { accion: 'cierre_guardar', animo: 4 });
  assert.equal(cerrar().error, 'avisos_pendientes');
  assert.equal(pedir(d, RECE.dni, { accion: 'agenda_aviso', id, resultado: 'avisado', celular: '2944 555123' }).ok, true);
  assert.equal(cerrar().ok, true);
});

test('un turno de hoy que ya pasó no frena el cierre, y otra sede tampoco', () => {
  const repo = entorno();
  reservar(en(repo, '2026-11-25'));
  assert.equal(pedir(en(repo, LUNES), RECE.dni, { accion: 'cierre_guardar', animo: 4 }).ok, true);        // 12:00, el turno era a las 9
  assert.equal(pedir(en(repo, '2026-11-27'), RECE_B.dni, { accion: 'cierre_guardar', animo: 4 }).ok, true);
});
