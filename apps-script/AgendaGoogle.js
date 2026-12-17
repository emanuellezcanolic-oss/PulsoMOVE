// Agenda → Google Calendar (Emanuel, 02/12/2026). Una sola vía: lo que recepción reserva en PulsoMOVE se escribe en el calendario
// de Google del profe (hoy solo Lago Puelo). Los profes lo miran desde su celular; nadie reserva en Google.
// Importante: nada de esto llama a Google dentro de un pedido de la app. agendaGuardar y agendaEstado solo dejan la fila como «pendiente»;
// una tarea programada (Hojas.js: sincronizarAgendaGoogle, cada 5 minutos) hace las llamadas fuera del turno global y después anota el resultado.
// El Calendario se maneja con un adaptador (deps.calendario en pruebas; calendarioGoogle() en Hojas.js):
//   resolver(nombre, descripcion) → id del calendario (falla si no hay uno solo) · buscar(calId, pulsoId, fecha) → id del evento o ''
//   crear(calId, {pulsoId, titulo, descripcion, desde, hasta}) → id del evento · borrar(calId, eventoId)

// Calendario de cada profe. Se busca por nombre (y descripción si el nombre se repite): los ID no viajan en el repositorio.
const AGENDA_CALENDARIOS = {
  puelo: [
    { profe: ['Javier Larramendy', 'Javi'], calendario: 'Turnero Javi' },
    { profe: ['Agustina Ostarriecht', 'Agus'], calendario: 'Turnero Agus' },
    { profe: ['Emanuel Lezcano', 'Emanuel'], calendario: 'Turnero Ema', descripcion: 'LAGOPUELO' },
  ],
  // Bariloche (02/12/2026): Sol (kinesiología). Desde el 05/12 también Camila, Hugo y Estefanía; todos editables para esta cuenta.
  bariloche: [
    { profe: ['Sol Carballo', 'Sol'], calendario: 'Sol', descripcion: 'Kinesiologia' },
    // 05/12/2026: los otros tres ya compartieron su calendario con esta cuenta («Cami» es el calendario principal de movebariloche@gmail.com)
    { profe: ['Camila Romeo', 'Cami', 'Camila'], calendario: 'Cami' },
    { profe: ['Hugo Bogado', 'Hugo'], calendario: 'Hugo' },
    { profe: ['Estefanía Eberstein', 'Estefi', 'Estefania'], calendario: 'Estefi' },
    { profe: ['Juana'], calendario: 'Juana', descripcion: 'Nutricionista' },      // 09/12/2026: nutri, sin usuario en la app
    // 16/12/2026: Santiago (kinesiólogo, sin usuario en la app). Calendario «Santiago» (descripción «Kinesiologo»), propiedad de Move Bariloche.
    { profe: ['Santiago'], calendario: 'Santiago' },
  ],
  // El Bolsón (02/12/2026). «Turnero Ema» existe dos veces (la de Puelo lleva LAGOPUELO): la de Bolsón es la que no tiene descripción ('-').
  // Daniel El Khazen: su calendario sería «Pacientes Nutri»; todavía no recibe turnos porque no tiene horario en la sede (ver docs).
  bolson: [
    { profe: ['Belén Juárez', 'Belén', 'Belu'], calendario: 'Evaluaciones Belen' },
    { profe: ['Enzo Legammari', 'Enzo'], calendario: 'Evaluaciones Enzo' },
    { profe: ['Sofía Bertinotti', 'Sofi', 'Sofía'], calendario: 'Sofi Bertinotti Evaluaciones' },
    { profe: ['Emanuel Lezcano', 'Emanuel'], calendario: 'Turnero Ema', descripcion: '-' },
    { profe: ['Daniel El Khazen', 'Daniel'], calendario: 'Pacientes Nutri' },
  ],
};
const GOOGLE_TIPOS = { ingreso: 'Evaluación inicial', reevaluacion: 'Reevaluación' };
// Lo que dura cada una en el calendario (la reevaluación lleva entre 30 y 45 minutos: se reserva el máximo, Emanuel 02/12/2026)
const GOOGLE_MINUTOS = { ingreso: 60, reevaluacion: 45 };
const GOOGLE_SEDES = { puelo: 'Lago Puelo', bolson: 'El Bolsón', bariloche: 'Bariloche' };
const GOOGLE_MAX_POR_VUELTA = 20;
const GOOGLE_MAX_INTENTOS = 5;

function agendaGoogleMarca(sede) { return AGENDA_CALENDARIOS[sede] ? 'pendiente' : ''; }

function agendaCalendarioDe(fila) {
  return (AGENDA_CALENDARIOS[fila.sede] || []).find(c => c.profe.some(n => mismoProfe(n, fila.profe))) || null;
}

function agendaGoogleHasta(fecha, hora, minutos) {
  const m = Math.min(Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5)) + minutos, 23 * 60 + 59);
  return fecha + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00-03:00';
}

// Qué hay que hacer con cada fila pendiente: crear (agendado y sin evento), borrar (cancelado con evento) o nada
function agendaGoogleTrabajos(deps) {
  // También las agendadas en la app que nunca se enviaron (estado vacío) porque su profe todavía no tenía calendario (Santiago, 16/12/2026).
  // Las importadas desde Google (creado_por «importado») ya están en el calendario: esas no se tocan.
  const sinEnviar = f => !f.google_estado && f.estado === 'agendado' && !f.google_evento && !!f.creado_por && f.creado_por !== 'importado' && !!agendaCalendarioDe(f);
  return deps.repo.leer('agenda').filter(f => (f.google_estado === 'pendiente' || sinEnviar(f)) && AGENDA_CALENDARIOS[f.sede]).slice(0, GOOGLE_MAX_POR_VUELTA).map(f => ({
    id: f.id, fila: f, def: agendaCalendarioDe(f),
    accion: f.estado === 'cancelado' ? (f.google_evento ? 'borrar' : 'nada') : (f.estado === 'agendado' ? (!f.google_evento ? 'crear' : f.creado_por !== 'importado' ? 'actualizar' : 'nada') : 'nada'),
  }));
}

// Las llamadas a Google. Nunca lanza: el resultado dice qué pasó, así una fila rota no frena a las otras.
function agendaGoogleEjecutar(t, cal) {
  const f = t.fila;
  try {
    if (t.accion === 'nada') return { id: t.id, accion: t.accion, ok: true };
    if (t.accion === 'borrar') {
      cal.borrar(f.google_calendario, f.google_evento);
      return { id: t.id, accion: t.accion, ok: true };
    }
    const titulo = f.socio_nombre + ' - ' + (GOOGLE_TIPOS[f.tipo] || 'Evaluación') + ' (' + (GOOGLE_SEDES[f.sede] || f.sede) + ')';
    const descripcion = 'Agendado desde PulsoMOVE. Sede: ' + (GOOGLE_SEDES[f.sede] || f.sede) + '.' + (f.telefono ? '\nTel: ' + f.telefono : '') + (f.nota ? '\n' + f.nota : '');
    if (t.accion === 'actualizar') {      // corrigieron el nombre, el celular o la nota
      cal.actualizar(f.google_calendario, f.google_evento, { titulo: titulo, descripcion: descripcion });
      return { id: t.id, accion: t.accion, ok: true, visto: f.actualizado };
    }
    if (!t.def) return { id: t.id, accion: t.accion, ok: false, sin_calendario: true, error: 'No hay calendario cargado para ' + f.profe };
    const calId = cal.resolver(t.def.calendario, t.def.descripcion || '');
    // si una vuelta anterior creó el evento y no llegó a anotarlo, se reconoce por su marca y no se duplica
    const evento = cal.buscar(calId, f.id, f.fecha) || cal.crear(calId, {
      pulsoId: f.id,
      titulo: titulo,
      descripcion: descripcion,
      lugar: 'MOVE - ' + (GOOGLE_SEDES[f.sede] || f.sede),
      desde: f.fecha + 'T' + f.hora + ':00-03:00',
      hasta: agendaGoogleHasta(f.fecha, f.hora, GOOGLE_MINUTOS[f.tipo] || 60),
    });
    return { id: t.id, accion: t.accion, ok: true, evento: evento, calendario: calId, visto: f.actualizado };
  } catch (e) {
    return { id: t.id, accion: t.accion, ok: false, error: String((e && e.message) || e).slice(0, 150) };
  }
}

// Anota lo que pasó, releyendo la hoja (puede haber cambiado mientras se llamaba a Google). Se llama con el turno tomado.
function agendaGoogleAplicar(deps, resultados) {
  const filas = deps.repo.leer('agenda');
  let cambios = 0;
  resultados.forEach(r => {
    const f = filas.find(x => x.id === r.id);
    if (!f) return;
    cambios++;
    if (r.ok) {
      if (r.evento) { f.google_evento = r.evento; f.google_calendario = r.calendario; }
      if (r.accion === 'borrar') { f.google_evento = ''; f.google_calendario = ''; }
      // si la cancelaron mientras se creaba, queda para borrarlo en la próxima vuelta
      const cambio = r.visto !== undefined && f.actualizado !== r.visto && f.estado === 'agendado' && f.google_evento;      // lo corrigieron mientras se escribía
      f.google_estado = (f.estado === 'cancelado' && f.google_evento) || cambio ? 'pendiente' : 'ok';
      f.google_intentos = '0';
      f.google_error = '';
    } else if (r.sin_calendario) {
      f.google_estado = 'sin_calendario';
      f.google_error = r.error;
    } else {
      const n = (Number(f.google_intentos) || 0) + 1;
      f.google_intentos = String(n);
      f.google_estado = n >= GOOGLE_MAX_INTENTOS ? 'error' : 'pendiente';
      f.google_error = r.error;
    }
  });
  if (cambios) deps.repo.escribir('agenda', filas);
  return { filas: cambios, errores: resultados.filter(r => !r.ok).length };
}

// Todo junto, sin turno: lo usan las pruebas. En Google lo parte Hojas.js (sincronizarAgendaGoogle) para que las llamadas no ocupen el turno.
function agendaGoogleSincronizar(deps, cal) {
  const trabajos = agendaGoogleTrabajos(deps);
  if (!trabajos.length) return { filas: 0, errores: 0 };
  return agendaGoogleAplicar(deps, trabajos.map(t => agendaGoogleEjecutar(t, cal)));
}

// Comprobación previa (no crea nada): ¿se encuentra el calendario de cada profe? ¿hay profes de la sede sin calendario?
function agendaGoogleProbar(deps, cal) {
  const out = [];
  Object.keys(AGENDA_CALENDARIOS).forEach(sede => {
    AGENDA_CALENDARIOS[sede].forEach(c => {
      try { cal.resolver(c.calendario, c.descripcion || ''); out.push({ sede: sede, profe: c.profe[0], calendario: c.calendario, ok: true }); }
      catch (e) { out.push({ sede: sede, profe: c.profe[0], calendario: c.calendario, ok: false, motivo: String((e && e.message) || e) }); }
    });
    deps.repo.leer('usuarios').filter(u => u.sede === sede && /profe/.test(u.roles) && String(u.activo) !== 'false')
      .filter(u => !AGENDA_CALENDARIOS[sede].some(c => c.profe.some(n => mismoProfe(n, u.nombre))))
      .forEach(u => out.push({ sede: sede, profe: u.nombre, calendario: '', ok: false, motivo: 'profe de la sede sin calendario asignado' }));
  });
  return out;
}
