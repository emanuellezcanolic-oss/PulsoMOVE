// Agenda de evaluaciones (Emanuel, 27/11/2026): cada profe marca sus horas para evaluar, recepción reserva solo en huecos libres.
// Turnos en punto (7, 8, 9…). Ingreso 2 puntos, reevaluación 1; tope 5 puntos por turno de 6 horas. El profe evalúa estando en sala.
// Empezó en Lago Puelo; desde el 02/12/2026 también Bariloche (Emanuel).

const AGENDA_SEDES = ['puelo', 'bariloche', 'bolson'];      // El Bolsón desde el 02/12/2026 (Emanuel)
const AGENDA_TIPOS = { ingreso: { nombre: 'Evaluación de ingreso', puntos: 2 }, reevaluacion: { nombre: 'Reevaluación', puntos: 1 },
  otro: { nombre: 'Otro turno', puntos: 0 } };      // otro: solo lo que viene importado del Google Calendar (readaptación, nutrición…); no se reserva desde la app
const AGENDA_ESTADOS = ['agendado', 'hecho', 'no_vino', 'cancelado'];
const AGENDA_PUNTOS_POR_6H = 5;
const AGENDA_DIAS_ADELANTE = 180;
const FRANJAS_PROFE = ['p1', 'p2', 'evitar'];    // primera opción, segunda, mejor no
const FRANJAS_COORD = ['no', 'evitar'];          // bloqueado, mejor no
// Quien evalúa sin tener usuario en la app (Emanuel, 08/12/2026): Santiago, martes y jueves en Bariloche, turnos «y media».
// El dni «1» es solo su identificador en la agenda. No tiene calendario de Google conectado ni tope de puntos.
// Juana (nutri, Bariloche, 09/12/2026): sin usuario en la app, pero con su calendario «Juana» en la cuenta de Bariloche (AgendaGoogle.js). Horas distintas por día (horasPorDia).
const AGENDA_EXTERNOS = [{ dni: '1', nombre: 'Santiago', sede: 'bariloche', dias: [1, 3], horas: ['08:30', '09:30', '10:30', '11:30'] },
  { dni: '2', nombre: 'Juana', sede: 'bariloche', dias: [0, 4], horasPorDia: { 0: ['08:30', '09:30'], 4: ['10:30', '11:30'] } }];      // dias: 0 = lunes
// Daniel no evalúa: solo hace reemplazos (Emanuel, 29/12/2026).
// Ajustes de horas por tipo de turno (Emanuel, 10/12/2026). Lago Puelo: Javi y Agustina evalúan (ingreso y reevaluación) en toda su jornada; Emanuel, reevaluaciones en su turno
// (lun, mié, vie 8 a 12) e ingresos de 7 a 8, de 12 a 13 o de 13 a 14. horas: solo esas; extra: además de las del turno; pref: la hora ideal (sale primera).
const AGENDA_VENTANAS = { puelo: {
  ingreso: [{ profe: 'Javier Larramendy', pref: ['12:00'] }, { profe: 'Agustina Ostarriecht', extra: ['13:00'] },
    { profe: 'Emanuel Lezcano', horas: ['07:00', '12:00', '13:00'], pref: ['12:00'] }] } };
// Hora libre (Emanuel, 16/12/2026): Santiago (kine) y la nutricionista de Bariloche (Juana/Juliana) se arreglan solos. Se les puede agendar CUALQUIER día y hora
// (también «y cuarto», fines de semana y feriados), ingreso o reevaluación, sin franjas ni horarios de la sede ni cupo ni «hora ocupada».
// Solo se respetan sus vacaciones/licencias cargadas en «Profe fuera». Para sumar a alguien: agregar su nombre (o un alias) acá y que figure en AGENDA_EXTERNOS.
const AGENDA_HORA_LIBRE = ['Santiago', 'Juana', 'Juliana'];
function horaLibre(x) { return AGENDA_HORA_LIBRE.some(n => mismoProfe(n, x.nombre)); }
const horaLibreValida = h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
const AGENDA_HORAS_SUGERIDAS = [].concat.apply([], [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map(n => [(n < 10 ? '0' : '') + n + ':00', (n < 10 ? '0' : '') + n + ':30']));      // lo que se muestra de entrada; se acepta cualquier otra
// ¿Vale esa hora para ese profe externo ese día? Hora libre: cualquier HH:MM; el resto, solo sus horas fijas.
const externoHoraOk = (x, fecha, hora) => (horaLibre(x) ? horaLibreValida(hora) : externoHoras(x, agendaDiaSemana(fecha)).indexOf(hora) >= 0);
const externoEnSede = (x, sede) => x.sede === sede || (x.sedes || []).indexOf(sede) >= 0;
const externoHoras = (x, dia) => x.horasPorDia ? (x.horasPorDia[dia] || []) : x.horas;

const horaEntera = h => /^([01]\d|2[0-3]):(00|30)$/.test(h);      // en punto o «y media» (Sol evalúa 07:30 y 12:30, 09/12/2026)
const hh = n => (n < 10 ? '0' : '') + n + ':00';

function agendaReserva(u) { return tieneRol(u, 'recepcion') || tieneRol(u, 'coordinador') || tieneRol(u, 'admin'); }
function agendaCoordina(u) { return tieneRol(u, 'coordinador') || tieneRol(u, 'admin'); }

function agendaDiaSemana(f) { return (new Date(f + 'T12:00:00Z').getUTCDay() + 6) % 7; }   // 0 = lunes

// Horas en punto que entran completas en una franja de trabajo: 09:00 a 13:00 → 09, 10, 11, 12
function horasDe(desde, hasta) {
  const m = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const out = [];
  for (let n = Math.ceil(m(desde) / 60); (n + 1) * 60 <= m(hasta); n++) out.push(hh(n));
  return out;
}

// Las horas de una cobertura cuentan desde que empieza, también «y media» (09:30 a 10:30 → 09:30)
function horasDeFranjaCubierta(desde, hasta) {
  const m = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const out = [];
  for (let t = Math.ceil(m(desde) / 30) * 30; t + 60 <= m(hasta); t += 60) out.push(hh(Math.floor(t / 60)).slice(0, 3) + (t % 60 ? '30' : '00'));
  return out;
}

function agendaTope(minutos) {
  return minutos ? Math.max(2, Math.floor(minutos / 60 * AGENDA_PUNTOS_POR_6H / 6)) : 2;
}

// La única regla de disponibilidad: la usan la pantalla de reserva y el guardado.
// Devuelve, por profe que está ese día en la sede, sus puntos y las horas en que se puede reservar `tipo`.
function agendaDisponibles(deps, usuarios, fecha, sede, tipo, ignorarId) {
  const dia = agendaDiaSemana(fecha);
  const bloqueos = deps.repo.leer('agenda_bloqueos');
  const turnos = deps.repo.leer('agenda').filter(t => t.fecha === fecha && t.estado !== 'cancelado' && t.id !== ignorarId);
  // hoy no se ofrecen las horas que ya pasaron (hora argentina)
  const yaPaso = fecha === deps.hoy() ? hh(new Date(deps.ahora() - 3 * 3600 * 1000).getUTCHours()) : '';
  // quienes no son del equipo con usuario (Santiago, Juana): los de hora libre van cualquier día; los demás, sus días y horas fijas
  const agregarExternos = (profes, soloLibres) => AGENDA_EXTERNOS.filter(x => externoEnSede(x, sede) && (soloLibres ? horaLibre(x) : (horaLibre(x) || x.dias.indexOf(dia) >= 0))).forEach(x => {
    if (bloqueos.some(b => b.profe_dni === x.dni && b.desde <= fecha && fecha <= b.hasta)) return;
    // lo importado de Google no trae dni: se reconoce por el nombre
    const propios = turnos.filter(t => t.profe_dni === x.dni || (!t.profe_dni && mismoProfe(t.profe, x.nombre)));
    const libre = horaLibre(x);
    const horas = libre ? AGENDA_HORAS_SUGERIDAS.map(h => ({ hora: h, pref: 'turno', evitar: false }))
      : externoHoras(x, dia).filter(h => h > yaPaso && !propios.some(t => t.hora === h)).map(h => ({ hora: h, pref: 'turno', evitar: false }));
    const usados = propios.reduce((a, t) => a + (AGENDA_TIPOS[t.tipo] || { puntos: 1 }).puntos, 0);
    profes.push({ dni: x.dni, nombre: x.nombre, tope: 0, usados: usados, lleno: false, libre: libre, turnos: agendaTurnosDe(propios, sede), horas: horas });
  });
  const cerrado = motivo => { const profes = []; agregarExternos(profes, true); return { motivo: profes.length ? '' : motivo, profes: profes }; };
  // El sábado evalúa solo quien tiene el turno de sábado en esa sede, de 9 a 13 (Emanuel, 30/12/2026). El domingo no se toman.
  const sabado = dia === 5;
  if (dia === 6) return cerrado('Los domingos no se toman evaluaciones.');
  const horarios = deps.repo.leer('profe_horarios').map(filaHorario);
  const cal = calendarioDias({
    mes: fecha.slice(0, 7), usuarios: usuarios, horarios: horarios, ausencias: deps.repo.leer('profe_ausencias'), coberturas: [], sabados: sabado ? deps.repo.leer('profe_sabados') : [],
    feriados: feriadosVista(deps, fecha, fecha),
  })[fecha];
  const abierto = cal.feriado && cal.feriado.se_trabaja === 'si';
  if ((cal.feriado && cal.feriado.se_trabaja === 'no') || (!abierto && FERIADOS_SEMANA.indexOf(fecha) >= 0)) return cerrado('Feriado: ese día no se trabaja.');
  const franjas = deps.repo.leer('agenda_franjas').filter(f => f.sede === sede && Number(f.dia) === dia);
  const equipo = profesDelEquipo(usuarios);
  const min = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const profes = equipo.map(p => {
    const suyo = n => mismoProfe(n, p.nombre);
    const trabaja = sabado ? cal.sabado.filter(t => t.sede === sede && !t.ausente && suyo(t.nombre)).map(() => SABADO_FRANJA)
      : cal.trabajan.filter(t => t.sede === sede && suyo(t.nombre) && !t.clase);
    // mientras da una clase guiada no evalúa, en ninguna sede (Emanuel, 29/12/2026)
    const clases = cal.trabajan.filter(t => t.clase && suyo(t.nombre));
    const enClase = h => clases.some(t => min(h) < min(t.hasta) && min(t.desde) < min(h) + 60);
    const ausente = cal.ausentes.some(a => suyo(a.nombre));
    if (bloqueos.some(b => b.profe_dni === p.dni && b.desde <= fecha && fecha <= b.hasta)) return null;      // vacaciones o licencia cargadas desde recepción
    const mias = franjas.filter(f => f.profe_dni === p.dni);
    const elegidas = mias.filter(f => f.origen === 'profe' && (f.tipo === 'p1' || f.tipo === 'p2'));
    if (!trabaja.length && (sabado || !elegidas.length || ausente)) return null;      // ese día no está en la sede
    const minutos = trabaja.reduce((a, t) => a + (Number(t.hasta.slice(0, 2)) * 60 + Number(t.hasta.slice(3, 5))) - (Number(t.desde.slice(0, 2)) * 60 + Number(t.desde.slice(3, 5))), 0);
    const tope = agendaTope(minutos);
    const propios = turnos.filter(t => t.profe_dni === p.dni);
    // los puntos son por sede (el tope sale de su horario en ESA sede); la hora ocupada vale en cualquier sede: no esta en dos lugares a la vez
    const usados = propios.filter(t => t.sede === sede).reduce((a, t) => a + (AGENDA_TIPOS[t.tipo] || { puntos: 1 }).puntos, 0);
    // si el profe marcó horas para ese día, solo esas; si no marcó nada, las de su turno
    const vent = sabado ? null : ((AGENDA_VENTANAS[sede] || {})[tipo] || []).filter(x => mismoProfe(x.profe, p.nombre))[0];
    // Mientras cubre a alguien (vacaciones o licencia) se le suman esas horas, aunque tenga horas marcadas; al terminar se van solas (Emanuel, 29/12/2026)
    const propio = trabaja.filter(t => !t.cubre);
    const cubriendo = [].concat.apply([], trabaja.filter(t => t.cubre).map(t => horasDeFranjaCubierta(t.desde, t.hasta)));
    const delTurno = elegidas.length && !sabado ? elegidas.map(f => f.hora) : [].concat.apply([], propio.map(t => horasDe(t.desde, t.hasta)));
    const base = (vent && vent.horas ? (propio.length ? vent.horas : []) : vent && vent.extra && propio.length ? delTurno.concat(vent.extra) : delTurno).concat(cubriendo);
    const bloqueada = h => mias.some(f => f.hora === h && f.tipo === 'no');
    // el cupo es una recomendación (Emanuel, 08/12/2026): se puede reservar igual y recepción ve el aviso
    const horas = base.filter((h, i) => base.indexOf(h) === i && h > yaPaso && !bloqueada(h) && !enClase(h) && !propios.some(t => t.hora === h))
      .sort().map(h => {
        const e = elegidas.find(f => f.hora === h);
        return { hora: h, pref: e ? e.tipo : (vent && (vent.pref || []).indexOf(h) >= 0 ? 'p1' : 'turno'), evitar: mias.some(f => f.hora === h && f.tipo === 'evitar') };
      });
    horas.sort((a, b) => (a.evitar - b.evitar) || (a.pref === 'p1' ? 0 : a.pref === 'p2' ? 1 : 2) - (b.pref === 'p1' ? 0 : b.pref === 'p2' ? 1 : 2) || a.hora.localeCompare(b.hora));
    return { dni: p.dni, nombre: p.nombre, tope: tope, usados: usados, lleno: usados + AGENDA_TIPOS[tipo].puntos > tope, turnos: agendaTurnosDe(propios, sede), horas: horas };
  }).filter(Boolean);
  agregarExternos(profes, false);
  profes.sort((a, b) => a.lleno - b.lleno);      // primero quienes todavía tienen cupo
  return { motivo: profes.length ? '' : sabado ? 'Ese sábado no hay nadie con turno de sábado en la sede (se carga en Gestión → Sábados y feriados).' : 'Ese día no hay ningún profe cargado en la sede.', profes: profes };
}

// Lo que ya tiene ese día, para avisarle a quien reserva
function agendaTurnosDe(propios, sede) {
  return propios.map(t => ({ hora: t.hora, sede: t.sede === sede ? '' : t.sede })).sort((a, b) => a.hora.localeCompare(b.hora));
}

function agendaFechaValida(deps, fecha) {
  const hoy = deps.hoy();
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= hoy && fecha <= sumarDiasProfe(hoy, AGENDA_DIAS_ADELANTE);
}

function agendaPedido(req, deps) {
  const fecha = texto(req.fecha), sede = texto(req.sede), tipo = texto(req.tipo);
  if (!agendaFechaValida(deps, fecha) || AGENDA_SEDES.indexOf(sede) < 0 || !AGENDA_TIPOS[tipo] || tipo === 'otro') falla('datos_invalidos');
  return { fecha: fecha, sede: sede, tipo: tipo };
}

function agendaDia(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const p = agendaPedido(req, deps);
  agendaExigirSede(usuario, p.sede, usuarios, deps);
  return agendaDisponibles(deps, usuarios, p.fecha, p.sede, p.tipo, texto(req.reprograma));      // al reprogramar, el turno que se mueve no ocupa su propia hora
}

function agendaSocios(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const vistos = {}, out = [];
  const sede = texto(req.sede);      // la de la reserva; sin sede, los de todas las que puede ver
  if (sede) agendaExigirSede(usuario, sede, usuarios, deps);
  const mias = AGENDA_SEDES.filter(s => sedeMia(usuario, s, usuarios, deps));
  // todos los socios de la sede (hoja socios_sede, de la API de MOVE); si todavía no se cargó, los de las planillas de los profes
  const todos = deps.repo.leer('socios_sede');
  const fuente = todos.length ? todos : deps.repo.leer('profe_planilla');
  fuente.forEach(f => {
    const id = texto(f.socio_id);
    if (!id || vistos[id] || !texto(f.nombre) || mias.indexOf(f.sede) < 0 || (sede && f.sede !== sede)) return;
    vistos[id] = true;
    out.push({ socio_id: id, nombre: texto(f.nombre) });
  });
  return { socios: out.sort((a, b) => a.nombre.localeCompare(b.nombre)) };
}

// Coordinar una evaluación se da por hecha cuando el turno está en la Agenda (Emanuel, 17/12/2026): no hace falta marcarla.
// Vale un turno no cancelado desde el día en que la tarea existe. Se busca por n.° de socio; los turnos sin número, por nombre y sede.
// Marca las tareas recibidas y deja la marca en el registro como AGENDADA (así la PC después coteja en MOVE que se haya cargado).
function agendaCierraCoordinar(deps, tareas, turnos) {
  const tipoDe = t => (String(t.tipo).indexOf('Coordinar reevaluación') === 0 ? 'reevaluacion' : String(t.tipo).indexOf('Coordinar evaluación inicial') === 0 ? 'ingreso' : '');
  const ts = new Date(deps.ahora()).toISOString();
  const cerradas = [];
  tareas.forEach(t => {
    const tipo = t.estado === 'pendiente' && tipoDe(t);
    if (!tipo) return;
    const socio = String(t.socio_id).split('-').pop();
    const turno = turnos.find(x => x.tipo === tipo && (x.estado === 'agendado' || x.estado === 'hecho') && String(x.fecha) >= String(t.pendiente_desde || t.fecha)
      && (x.socio_id ? String(x.socio_id) === socio : x.sede === t.sede && normNombre(x.socio_nombre) === normNombre(t.socio_nombre)));
    if (!turno) return;
    t.estado = 'hecha';
    t.hecha_en = ts;
    deps.repo.agregar('registro', { segundos: '', adelantada: '', id_marca: 'agenda-' + t.id, ts: ts, tarea_id: t.id, fecha_tarea: t.fecha, sede: t.sede,
      socio_id: t.socio_id, socio_nombre: t.socio_nombre, tipo: t.tipo, dni: t.asignado_dni, canal: 'SIN CONTACTO', resultado: 'AGENDADA',
      fecha_resultado: String(turno.fecha), detalle: 'Turno en la Agenda de PulsoMOVE' });
    cerradas.push(t);
  });
  return cerradas;
}

// Al reservar o mover un turno: solo se escribe la fila de la tarea que se cierra
function agendaCierraAlReservar(deps, turno) {
  const tareas = deps.repo.leer('tareas');
  agendaCierraCoordinar(deps, tareas, [turno]).forEach(t => deps.repo.actualizar('tareas', tareas.indexOf(t), t));
}

function agendaGuardar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const p = agendaPedido(req, deps);
  agendaExigirSede(usuario, p.sede, usuarios, deps);
  const hora = texto(req.hora), dni = normalizarDni(req.profe_dni);
  const socioId = texto(req.socio_id).slice(0, 20), nombre = texto(req.socio_nombre).slice(0, 80);
  const externo = AGENDA_EXTERNOS.find(x => x.dni === dni);
  if (!(externo ? externoHoraOk(externo, p.fecha, hora) : horaEntera(hora)) || !dni || nombre.length < 3) falla('datos_invalidos');
  // ingreso: el celular es obligatorio (todavía no es socio, es la única forma de avisarle). Reevaluación: se elige de los socios de la sede.
  let telefono = '';
  if (p.tipo === 'ingreso') { telefono = leCelularLibre(req.telefono); if (!telefono) falla('celular_invalido'); }
  else if (socioId && deps.repo.leer('socios_sede').some(s => s.sede === p.sede) && !deps.repo.leer('socios_sede').some(s => s.sede === p.sede && texto(s.socio_id) === socioId)) falla('datos_invalidos');      // uno de la lista tiene que ser de esta sede; si no figura (ej. dado de baja) se anota por nombre
  const profe = agendaDisponibles(deps, usuarios, p.fecha, p.sede, p.tipo).profes.find(x => x.dni === dni);
  if (!profe || !(profe.libre || profe.horas.some(h => h.hora === hora))) falla('sin_lugar');      // hora libre: vale cualquiera
  const filas = deps.repo.leer('agenda');
  const mismo = t => (socioId ? t.socio_id === socioId : !t.socio_id && normNombre(t.socio_nombre) === normNombre(nombre));
  // Se puede tener más de un turno a futuro (Emanuel, 17/12/2026): el mismo día no; otro día, con confirmación.
  const suyos = filas.filter(t => t.estado === 'agendado' && t.tipo === p.tipo && t.fecha >= deps.hoy() && mismo(t));
  if (suyos.some(t => t.fecha === p.fecha)) falla('turno_mismo_dia');
  if (suyos.length && req.otro_mas !== true) falla('turno_repetido');
  const ts = new Date(deps.ahora()).toISOString();
  const fila = { id: 'ag-' + deps.aleatorio(8), tipo: p.tipo, sede: p.sede, fecha: p.fecha, hora: hora, profe: profe.nombre, profe_dni: dni,
    socio_id: socioId, socio_nombre: nombre, estado: 'agendado', nota: texto(req.nota).slice(0, 200), creado_por: usuario.dni, creado: ts, actualizado: ts,
    google_estado: externo && !agendaCalendarioDe({ sede: p.sede, profe: externo.nombre }) ? '' : agendaGoogleMarca(p.sede), telefono: telefono };      // AgendaGoogle.js: la tarea programada lo escribe en el calendario del profe
  deps.repo.agregar('agenda', fila);      // solo la fila nueva: reescribir la hoja entera era lento
  agendaCierraAlReservar(deps, fila);
  return { id: fila.id };
}

// Reprogramar (Emanuel, 14/12/2026): otro día, hora o profesional sin volver a escribir los datos. En un solo guardado:
// el turno nuevo se crea y el viejo queda cancelado (si ya estaba como «no vino», queda así, para no perder que faltó).
function agendaReprogramar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const filas = deps.repo.leer('agenda');
  const viejo = filas.find(x => x.id === texto(req.id));
  if (!viejo) falla('no_encontrado');
  agendaExigirSede(usuario, viejo.sede, usuarios, deps);
  if (viejo.estado !== 'agendado' && viejo.estado !== 'no_vino') falla('datos_invalidos');
  const p = agendaPedido({ fecha: req.fecha, sede: viejo.sede, tipo: viejo.tipo }, deps);
  const hora = texto(req.hora), dni = normalizarDni(req.profe_dni);
  const externo = AGENDA_EXTERNOS.find(x => x.dni === dni);
  if (!(externo ? externoHoraOk(externo, p.fecha, hora) : horaEntera(hora)) || !dni) falla('datos_invalidos');
  if (p.fecha === viejo.fecha && hora === viejo.hora && dni === viejo.profe_dni) falla('datos_invalidos');      // no cambió nada
  const profe = agendaDisponibles(deps, usuarios, p.fecha, p.sede, p.tipo, viejo.id).profes.find(x => x.dni === dni);
  if (!profe || !(profe.libre || profe.horas.some(h => h.hora === hora))) falla('sin_lugar');
  const mismo = t => (viejo.socio_id ? t.socio_id === viejo.socio_id : !t.socio_id && normNombre(t.socio_nombre) === normNombre(viejo.socio_nombre));
  // mover un turno agendado no suma ninguno; desde un «no vino» sí se crea otro, así que ahí se controla que no tenga ya uno
  if (viejo.estado === 'no_vino' && filas.some(t => t.estado === 'agendado' && t.tipo === p.tipo && t.fecha === p.fecha && mismo(t))) falla('turno_mismo_dia');
  const ts = new Date(deps.ahora()).toISOString();
  const nuevo = { id: 'ag-' + deps.aleatorio(8), tipo: p.tipo, sede: p.sede, fecha: p.fecha, hora: hora, profe: profe.nombre, profe_dni: dni,
    socio_id: viejo.socio_id, socio_nombre: viejo.socio_nombre, estado: 'agendado', nota: viejo.nota, creado_por: usuario.dni, creado: ts, actualizado: ts,
    google_estado: externo && !agendaCalendarioDe({ sede: p.sede, profe: externo.nombre }) ? '' : agendaGoogleMarca(p.sede), telefono: viejo.telefono };
  if (viejo.estado === 'agendado') {
    viejo.estado = 'cancelado';
    viejo.actualizado = ts;
    if (viejo.google_evento) viejo.google_estado = 'pendiente';      // se borra del calendario de Google
  }
  if (viejo.estado === 'cancelado') deps.repo.actualizar('agenda', filas.indexOf(viejo), viejo);
  deps.repo.agregar('agenda', nuevo);
  agendaCierraAlReservar(deps, nuevo);
  if (typeof agendaAusenteResuelta === 'function') agendaAusenteResuelta(deps, viejo.id);
  if (typeof agendaAvisarAusentes === 'function') agendaAvisarAusentes(deps);
  return { id: nuevo.id, fecha: nuevo.fecha, hora: nuevo.hora, profe: nuevo.profe };
}

// Corregir nombre, celular o nota de un turno mal cargado (Emanuel, 17/12/2026). Día, hora y profe se cambian con «Reprogramar».
function agendaCorregir(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const filas = deps.repo.leer('agenda');
  const i = filas.findIndex(x => x.id === texto(req.id)), t = filas[i];
  if (!t || t.estado === 'cancelado') falla('no_existe');
  agendaExigirSede(usuario, t.sede, usuarios, deps);
  const nombre = texto(req.socio_nombre).replace(/\s+/g, ' ').trim().slice(0, 80);
  if (nombre.length < 3) falla('datos_invalidos');
  if (texto(req.telefono).trim()) {
    const cel = leCelularLibre(req.telefono);
    if (!cel) falla('celular_invalido');
    t.telefono = cel;
  }
  if (nombre !== t.socio_nombre) t.socio_id = texto(req.socio_id).slice(0, 20);      // el de la lista, o ninguno
  t.socio_nombre = nombre;
  t.nota = texto(req.nota).slice(0, 200);
  t.actualizado = new Date(deps.ahora()).toISOString();
  if (t.estado === 'agendado' && t.google_evento && t.creado_por !== 'importado') t.google_estado = 'pendiente';      // se corrige el evento de Google
  deps.repo.actualizar('agenda', i, t);
  return { id: t.id };
}

// Cancelar lo hace quien reserva; «hecho» y «no vino» también el profe del turno
function agendaEstado(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const estado = texto(req.estado);
  if (AGENDA_ESTADOS.indexOf(estado) < 0) falla('datos_invalidos');
  const filas = deps.repo.leer('agenda');
  const t = filas.find(x => x.id === texto(req.id));
  if (!t) falla('no_encontrado');
  if (!(t.profe_dni === usuario.dni && estado !== 'cancelado')) {      // el profe marca los suyos, sea la sede que sea
    if (!agendaReserva(usuario)) falla('prohibido');
    agendaExigirSede(usuario, t.sede, usuarios, deps);
  }
  const cerrado = t.estado === 'hecho' || t.estado === 'no_vino';
  if (estado === 'agendado' && !cerrado) falla('datos_invalidos');      // solo se deshace «hecho» o «no vino»
  if ((estado === 'hecho' || estado === 'no_vino') && t.fecha > deps.hoy()) falla('datos_invalidos');
  t.estado = estado;
  if (estado === 'cancelado' && t.google_evento) t.google_estado = 'pendiente';      // se borra del calendario del profe
  t.actualizado = new Date(deps.ahora()).toISOString();
  deps.repo.actualizar('agenda', filas.indexOf(t), t);
  if (estado === 'cancelado' && typeof agendaAusenteResuelta === 'function') agendaAusenteResuelta(deps, t.id);
  return { id: t.id, estado: estado };
}

// Las horas marcadas. El profe ve y edita las suyas; coordinación, las de cualquiera (y sus bloqueos van aparte).
function agendaFranjasVer(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const coord = agendaCoordina(usuario);
  if (!coord && !esProfe(usuario)) falla('prohibido');
  // la sede: la pedida; si no, la propia (si tiene agenda) o la primera
  const pedida = texto(req.sede);
  const sede = AGENDA_SEDES.indexOf(pedida) >= 0 ? pedida : (AGENDA_SEDES.indexOf(usuario.sede) >= 0 ? usuario.sede : AGENDA_SEDES[0]);
  if (coord) agendaExigirSede(usuario, sede, usuarios, deps);
  const sedes = coord ? AGENDA_SEDES.filter(s => sedeMia(usuario, s, usuarios, deps)) : AGENDA_SEDES;
  // los de la sede: por su horario cargado o por su usuario
  const horarios = deps.repo.leer('profe_horarios').map(filaHorario).filter(h => h.sede === sede);
  const deSede = p => p.sede === sede || horarios.some(h => mismoProfe(h.profe, p.nombre));
  const profes = profesDelEquipo(usuarios).filter(p => (coord ? deSede(p) : p.dni === usuario.dni));
  const propio = profes.some(p => p.dni === usuario.dni);
  const dni = normalizarDni(req.profe_dni) || (propio ? usuario.dni : (profes[0] || {}).dni);
  if (!profes.some(p => p.dni === dni)) falla('prohibido');
  return {
    coord: coord, profe_dni: dni, sede: sede, sedes: sedes, profes: profes.map(p => ({ dni: p.dni, nombre: p.nombre })),
    franjas: deps.repo.leer('agenda_franjas').filter(f => f.profe_dni === dni && f.sede === sede).map(f => ({ dia: Number(f.dia), hora: f.hora, tipo: f.tipo, origen: f.origen })),
  };
}

function agendaFranjasGuardar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const coord = agendaCoordina(usuario);
  const dni = normalizarDni(req.profe_dni), sede = texto(req.sede), origen = texto(req.origen);
  if (AGENDA_SEDES.indexOf(sede) < 0 || ['profe', 'coord'].indexOf(origen) < 0 || !Array.isArray(req.franjas) || req.franjas.length > 100) falla('datos_invalidos');
  if (!profesDelEquipo(usuarios).some(p => p.dni === dni)) falla('datos_invalidos');
  // cada capa la escribe su dueño: el profe sus preferencias, coordinación sus bloqueos (y puede ayudar a cargar las del profe)
  if (!coord && !(dni === usuario.dni && origen === 'profe')) falla('prohibido');
  if (dni !== usuario.dni) agendaExigirSede(usuario, sede, usuarios, deps);
  const validos = origen === 'coord' ? FRANJAS_COORD : FRANJAS_PROFE;
  const nuevas = req.franjas.map(x => ({ dia: Number(x && x.dia), hora: texto(x && x.hora), tipo: texto(x && x.tipo) }));
  if (!nuevas.every(x => x.dia >= 0 && x.dia <= 4 && horaEntera(x.hora) && validos.indexOf(x.tipo) >= 0)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  const quedan = deps.repo.leer('agenda_franjas').filter(f => !(f.profe_dni === dni && f.sede === sede && f.origen === origen));
  deps.repo.escribir('agenda_franjas', quedan.concat(nuevas.map(x => ({ profe_dni: dni, sede: sede, dia: String(x.dia), hora: x.hora, tipo: x.tipo, origen: origen, por_dni: usuario.dni, en: ts }))));
  return { guardadas: nuevas.length };
}

// Carga de preferencias desde la PC (con clave): cuando coordinación pasa los horarios de un profe, sin pasar por su sesión
function agendaFranjasCargar(req, deps) {
  exigirClave(req, deps);
  const dni = normalizarDni(req.profe_dni), sede = texto(req.sede);
  if (AGENDA_SEDES.indexOf(sede) < 0 || !Array.isArray(req.franjas) || req.franjas.length > 100) falla('datos_invalidos');
  const usuarios = deps.repo.leer('usuarios').filter(u => esVerdad(u.activo));
  if (!profesDelEquipo(usuarios).some(p => p.dni === dni)) falla('datos_invalidos');
  const nuevas = req.franjas.map(x => ({ dia: Number(x && x.dia), hora: texto(x && x.hora), tipo: texto(x && x.tipo) }));
  if (!nuevas.every(x => x.dia >= 0 && x.dia <= 4 && horaEntera(x.hora) && FRANJAS_PROFE.indexOf(x.tipo) >= 0)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  const quedan = deps.repo.leer('agenda_franjas').filter(f => !(f.profe_dni === dni && f.sede === sede && f.origen === 'profe'));
  deps.repo.escribir('agenda_franjas', quedan.concat(nuevas.map(x => ({ profe_dni: dni, sede: sede, dia: String(x.dia), hora: x.hora, tipo: x.tipo, origen: 'profe', por_dni: 'pc', en: ts }))));
  return { guardadas: nuevas.length };
}

// ---------- Profe fuera (Emanuel, 05/12/2026) ----------
// Recepción (y coordinación) marca los días en que un profe no recibe evaluaciones (vacaciones, licencia, viaje): ese profe deja de ofrecerse para agendar.
// Es solo de la agenda: no toca liquidación ni el reparto de tareas (eso sigue en las ausencias de coordinación).
const AGENDA_BLOQUEO_MAX_DIAS = 120;

function agendaBloqueoSede(usuario, sede, usuarios, deps) {
  if (AGENDA_SEDES.indexOf(sede) < 0) falla('datos_invalidos');
  agendaExigirSede(usuario, sede, usuarios, deps);
}

// Cada una reserva y toca la agenda de su sede (o la que está cubriendo); todas, administración (Emanuel, 30/12/2026)
function agendaExigirSede(usuario, sede, usuarios, deps) {
  if (!sedeMia(usuario, sede, usuarios, deps)) falla('prohibido');
}

function agendaProfesDeSede(deps, usuarios, sede) {
  const horarios = deps.repo.leer('profe_horarios').map(filaHorario).filter(h => h.sede === sede);
  return profesDelEquipo(usuarios).filter(p => p.sede === sede || horarios.some(h => mismoProfe(h.profe, p.nombre)))
    .concat(AGENDA_EXTERNOS.filter(x => externoEnSede(x, sede)));
}

function agendaBloqueosVer(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const pedida = texto(req.sede);
  const sede = AGENDA_SEDES.indexOf(pedida) >= 0 ? pedida : (AGENDA_SEDES.indexOf(usuario.sede) >= 0 ? usuario.sede : AGENDA_SEDES[0]);
  const profes = agendaProfesDeSede(deps, usuarios, sede);
  const dnis = profes.map(p => p.dni);
  const hoy = deps.hoy();
  return { sede: sede, profes: profes.map(p => ({ dni: p.dni, nombre: p.nombre })),
    bloqueos: deps.repo.leer('agenda_bloqueos').filter(b => b.hasta >= hoy && (b.sede === sede || dnis.indexOf(b.profe_dni) >= 0))
      .sort((a, b) => (a.desde < b.desde ? -1 : 1)).map(b => ({ id: b.id, profe_dni: b.profe_dni, profe: b.profe, desde: b.desde, hasta: b.hasta, nota: b.nota })) };
}

// Agregar (profe_dni, sede, desde, hasta, nota) o quitar (borrar: id). Avisa cuántos turnos agendados caen en esos días.
function agendaBloqueoGuardar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const filas = deps.repo.leer('agenda_bloqueos');
  if (req.borrar) {
    const b = filas.find(x => x.id === texto(req.borrar));
    if (!b) falla('no_encontrado');
    agendaBloqueoSede(usuario, b.sede, usuarios, deps);
    deps.repo.escribir('agenda_bloqueos', filas.filter(x => x !== b));
    if (typeof agendaAvisarAusentes === 'function') agendaAvisarAusentes(deps);
    return { borrado: b.id };
  }
  const sede = texto(req.sede), dni = normalizarDni(req.profe_dni), desde = texto(req.desde), hasta = texto(req.hasta);
  agendaBloqueoSede(usuario, sede, usuarios, deps);
  const profe = agendaProfesDeSede(deps, usuarios, sede).find(p => p.dni === dni);
  if (!profe) falla('datos_invalidos');
  if (!fechaIsoValida(desde) || !fechaIsoValida(hasta) || hasta < desde || hasta < deps.hoy() || sumarDiasProfe(desde, AGENDA_BLOQUEO_MAX_DIAS) < hasta) falla('datos_invalidos');
  if (filas.some(x => x.profe_dni === dni && x.sede === sede && x.desde <= hasta && desde <= x.hasta)) falla('ya_anotado');
  const b = { id: 'bl-' + deps.aleatorio(8), profe_dni: dni, profe: profe.nombre, sede: sede, desde: desde, hasta: hasta, nota: texto(req.nota).slice(0, 120),
    por_dni: usuario.dni, en: new Date(deps.ahora()).toISOString() };
  filas.push(b);
  deps.repo.escribir('agenda_bloqueos', filas);
  if (typeof agendaAvisarAusentes === 'function') agendaAvisarAusentes(deps);
  const afectados = deps.repo.leer('agenda').filter(t => t.estado === 'agendado' && t.profe_dni === dni && t.fecha >= desde && t.fecha <= hasta && t.fecha >= deps.hoy())
    .map(t => ({ id: t.id, fecha: t.fecha, hora: t.hora, socio: t.socio_nombre, tipo: t.tipo }));
  return { id: b.id, afectados: afectados };
}

// Los turnos del mes para el calendario: sin documentos
function agendaDelMes(deps, mes, usuario, usuarios) {      // celular y n.° de socio: solo a quien reserva (para «Editar»)
  const reserva = agendaReserva(usuario);      // `agendo`: quién lo cargó (Emanuel, 10/12/2026); lo importado de Google no tiene
  return deps.repo.leer('agenda').filter(t => t.estado !== 'cancelado' && String(t.fecha).slice(0, 7) === mes)
    .map(t => ({ id: t.id, fecha: t.fecha, hora: t.hora, sede: t.sede, tipo: t.tipo, profe: t.profe, socio: t.socio_nombre, estado: t.estado, nota: t.nota, mio: t.profe_dni === usuario.dni, telefono: reserva ? t.telefono : '', socio_id: reserva ? t.socio_id : '',
      agendo: ((usuarios || []).find(u => u.dni === t.creado_por) || {}).nombre || '' }))
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
}

// La PC (pulso_socios_sede.py) sube todos los socios de cada sede, de la API de MOVE. Reemplaza la hoja entera; sin DNI ni plata.
function cargarSociosSede(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const vistos = {};
  const filas = req.filas.map(x => ({ socio_id: texto(x && x.socio_id), sede: texto(x && x.sede), nombre: texto(x && x.nombre).replace(/\s+/g, ' ').slice(0, 80) }));
  if (!filas.every(f => f.socio_id && f.nombre && AGENDA_SEDES.indexOf(f.sede) >= 0 && !vistos[f.sede + '|' + f.socio_id] && (vistos[f.sede + '|' + f.socio_id] = true))) falla('datos_invalidos');
  deps.repo.escribir('socios_sede', filas);
  return { filas: filas.length };
}

// ---------- Recordatorio del turno (Emanuel, 03/12/2026) ----------
// Recepción le escribe por WhatsApp al socio 2 días antes (los fines de semana pasan al viernes) y marca si avisó o si no puede venir.
// El profe ve en la app las evaluaciones de hoy y de mañana; la app no manda nada sola ni notifica fuera de PulsoMOVE.
const AGENDA_AVISO_DIAS = 2;
const AGENDA_CAFE_RESPUESTAS = ['tomo', 'no_quiso', 'no_ofrecido'];      // se lo ofreció y lo tomó · se lo ofreció y no quiso · no se lo ofreció
const AGENDA_ANTES_INGRESO = 30;      // la tarjeta del ingreso aparece 30 minutos antes de la hora
const AGENDA_SEDES_CON_CAFE = ['bolson', 'bariloche'];      // Lago Puelo todavía no tiene café (Emanuel, 03/12/2026)
const AGENDA_DIAS_TXT = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

// Desde cuándo se avisa: 2 días antes; si ese día es sábado, domingo o feriado, el día hábil anterior
function agendaFechaAviso(fecha) {
  let f = sumarDiasProfe(fecha, -AGENDA_AVISO_DIAS);
  while (agendaDiaSemana(f) >= 5 || FERIADOS_SEMANA.indexOf(f) >= 0) f = sumarDiasProfe(f, -1);
  return f;
}

// Los turnos con kinesiología llevan otro texto, con la condición de las 24 horas para cancelar (Emanuel, 30/12/2026)
const AGENDA_KINES = ['Santiago', 'Sol'];
function agendaMensajeAviso(t) {
  const dd = t.fecha.slice(8, 10) + '/' + t.fecha.slice(5, 7);
  const nombre = texto(t.socio_nombre).split(/\s+/)[0] || '';
  const saludo = 'Hola' + (nombre ? ' ' + nombre : '') + ', ¿cómo estás? Te escribimos de MOVE. Recordá que tenés ';
  const cuando = ' el ' + AGENDA_DIAS_TXT[agendaDiaSemana(t.fecha)] + ' ' + dd + ' a las ' + t.hora;
  if (AGENDA_KINES.some(n => mismoProfe(n, t.profe))) {
    return saludo + 'una evaluación de kinesiología con Lic. ' + t.profe + ', profesional de MOVE,' + cuando +
      '. Para cancelar el turno tenés que avisar con 24 horas de anticipación; si no, la consulta se abona igual. ¿Nos confirmás tu asistencia? ¡Te esperamos!';
  }
  const que = t.tipo === 'ingreso' ? 'tu evaluación de ingreso' : 'tu reevaluación';
  return saludo + que + ' con ' + t.profe + ', profesional de MOVE,' + cuando + '. ¿Nos confirmás si vas a poder venir? Si no podés, avisanos y te damos otro horario. ¡Te esperamos!';
}

// Quién de recepción tiene el aviso o el ingreso de un turno: lo dice la puerta (Puerta.js), por la sede y la hora del turno.
// Solo quien no es de recepción (coordinación o admin sin puesto) ve todo; una coordinadora que también es recepcionista ve solo lo suyo.
function agendaLeToca(deps, usuarios, usuario, t, p) {
  if (agendaCoordina(usuario) && !tieneRol(usuario, 'recepcion')) return true;
  return (p || puerta(deps, usuarios)).esMia(usuario, { sede: t.sede, hora: t.hora, socio_id: t.socio_id });
}

const agendaHoraAhora = deps => new Date(deps.ahora() - 3 * 3600 * 1000).toISOString().slice(11, 16);

// Los turnos que hoy esta persona tiene para avisar (incluye los «no puede», que hay que reprogramar)
function agendaPorAvisar(deps, usuarios, usuario, turnos) {
  const hoy = deps.hoy();
  const propia = AGENDA_SEDES.indexOf(usuario.sede) >= 0 && !veTodasLasSedes(usuario, deps) ? usuario.sede : '';
  const p = puerta(deps, usuarios);      // una sola vez para todos los turnos
  const sedes = propia ? p.sedesDe(usuario) : null;
  return turnos.filter(t => t.fecha >= hoy && agendaFechaAviso(t.fecha) <= hoy && (!sedes || sedes.indexOf(t.sede) >= 0) && t.aviso !== 'avisado' && agendaLeToca(deps, usuarios, usuario, t, p))
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
}

// Sin estos avisos recepción no puede cerrar el día (Emanuel, 30/12/2026). Un turno de hoy cuya hora ya pasó no frena: no hay nada que recordar.
function agendaSinAvisar(deps, usuarios, usuario) {
  if (!tieneRol(usuario, 'recepcion')) return [];
  const hoy = deps.hoy(), ahora = agendaHoraAhora(deps);
  const turnos = deps.repo.leer('agenda').filter(t => t.estado === 'agendado' && (t.tipo === 'ingreso' || t.tipo === 'reevaluacion'));
  return agendaPorAvisar(deps, usuarios, usuario, turnos).filter(t => !t.aviso && !(t.fecha === hoy && t.hora <= ahora));
}

function agendaAvisos(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const hoy = deps.hoy(), mañana = sumarDiasProfe(hoy, 1);
  const turnos = deps.repo.leer('agenda').filter(t => t.estado === 'agendado' && (t.tipo === 'ingreso' || t.tipo === 'reevaluacion'));
  const out = {};
  if (agendaReserva(usuario)) {
    const propia = AGENDA_SEDES.indexOf(usuario.sede) >= 0 && !veTodasLasSedes(usuario, deps) ? usuario.sede : '';
    const lista = agendaPorAvisar(deps, usuarios, usuario, turnos)
      .map(t => {
        const celular = leCelularLibre(t.telefono);
        const mensaje = agendaMensajeAviso(t);
        return { id: t.id, tipo: t.tipo, sede: t.sede, fecha: t.fecha, hora: t.hora, profe: t.profe, socio: t.socio_nombre, celular: celular, mensaje: mensaje,
          wa: celular ? 'https://wa.me/' + celular + '?text=' + encodeURIComponent(mensaje) : '', no_puede: t.aviso === 'no_puede' };
      });
    const avisados = turnos.filter(t => t.aviso === 'avisado' && String(t.aviso_en).slice(0, 10) === hoy && (!propia || t.sede === propia)).length;
    // los ingresos de hoy: recibirlo, cargarlo en MOVE (cuenta como acción de recepción) y, si hay café, invitarle uno
    const ahoraAr = new Date(deps.ahora() - 3 * 3600 * 1000).toISOString().slice(11, 16);
    const minutos = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    const ingresosHoy = deps.repo.leer('agenda').filter(t => t.tipo === 'ingreso' && t.fecha === hoy && t.estado !== 'cancelado' && (!propia || t.sede === propia) && agendaLeToca(deps, usuarios, usuario, t))
      .sort((a, b) => a.hora.localeCompare(b.hora))
      .map(t => ({ id: t.id, sede: t.sede, hora: t.hora, socio: t.socio_nombre, profe: t.profe, cargado: t.ingreso === 'cargado', cafe: t.cafe || '', en_hora: minutos(ahoraAr) >= minutos(t.hora) - AGENDA_ANTES_INGRESO, hay_cafe: AGENDA_SEDES_CON_CAFE.indexOf(t.sede) >= 0, no_vino: t.estado === 'no_vino' }));
    out.recepcion = { avisos: lista, avisados_hoy: avisados, ingresos_hoy: ingresosHoy };
  }
  if (esProfe(usuario)) {
    const mios = turnos.filter(t => t.profe_dni === usuario.dni && (t.fecha === hoy || t.fecha === mañana)).sort((a, b) => a.hora.localeCompare(b.hora))
      .map(t => ({ id: t.id, tipo: t.tipo, sede: t.sede, fecha: t.fecha, hora: t.hora, socio: t.socio_nombre, no_puede: t.aviso === 'no_puede', avisado: t.aviso === 'avisado' }));
    out.profe = { hoy: mios.filter(t => t.fecha === hoy), manana: mios.filter(t => t.fecha === mañana) };
  }
  return out;
}

// Recepción anota qué pasó con el aviso. «celular» solo se pide cuando no está (reevaluaciones): queda guardado en el turno.
function agendaAviso(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const resultado = texto(req.resultado);
  if (['avisado', 'no_puede', ''].indexOf(resultado) < 0) falla('datos_invalidos');
  const filas = deps.repo.leer('agenda');
  const t = filas.find(x => x.id === texto(req.id));
  if (!t || t.estado !== 'agendado') falla('no_encontrado');
  if (AGENDA_SEDES.indexOf(usuario.sede) >= 0) agendaExigirSede(usuario, t.sede, usuarios, deps);
  if (req.celular) {
    const cel = leCelularLibre(req.celular);
    if (!cel) falla('celular_invalido');
    t.telefono = cel;
  }
  const ts = new Date(deps.ahora()).toISOString();
  t.aviso = resultado; t.aviso_en = resultado ? ts : ''; t.aviso_por = resultado ? usuario.dni : '';
  t.actualizado = ts;
  deps.repo.escribir('agenda', filas);
  if (resultado) agendaActividad(deps, usuario, 'aviso_turno', t);      // cuenta como mensaje enviado y suma puntos
  return { id: t.id, aviso: resultado };
}

// Lo que hace recepción con un turno cuenta en su rendimiento (una sola vez por turno): el aviso y la carga del ingreso en MOVE
function agendaActividad(deps, usuario, tipo, t) {
  const id = (tipo === 'aviso_turno' ? 'avt-' : 'igc-') + t.id;
  if (deps.repo.leer('actividad').some(a => a.id === id)) return;
  deps.repo.agregar('actividad', { id: id, ts: new Date(deps.ahora()).toISOString(), dni: usuario.dni, sede: t.sede, tipo: tipo, nombre: t.socio_nombre, categoria: '', canal: tipo === 'aviso_turno' ? 'WhatsApp' : '', origen: '', interes: '', detalle: t.tipo + ' ' + t.fecha + ' ' + t.hora });
}

// El día del ingreso: «cargado» = lo recibió y lo cargó en MOVE; «cafe» = si se lo ofreció y si lo tomó (tomo | no_quiso | no_ofrecido). Solo el día del turno.
function agendaIngreso(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!agendaReserva(usuario)) falla('prohibido');
  const paso = texto(req.paso);
  if (['cargado', 'cafe'].indexOf(paso) < 0) falla('datos_invalidos');
  const filas = deps.repo.leer('agenda');
  const t = filas.find(x => x.id === texto(req.id));
  if (!t || t.tipo !== 'ingreso' || t.estado === 'cancelado') falla('no_encontrado');
  if (t.fecha !== deps.hoy()) falla('datos_invalidos');
  if (AGENDA_SEDES.indexOf(usuario.sede) >= 0) agendaExigirSede(usuario, t.sede, usuarios, deps);
  const ts = new Date(deps.ahora()).toISOString();
  if (paso === 'cargado') { t.ingreso = 'cargado'; t.ingreso_en = ts; t.ingreso_por = usuario.dni; }
  else {
    if (AGENDA_SEDES_CON_CAFE.indexOf(t.sede) < 0 || AGENDA_CAFE_RESPUESTAS.indexOf(texto(req.respuesta)) < 0) falla('datos_invalidos');
    t.cafe = texto(req.respuesta);
  }
  t.actualizado = ts;
  deps.repo.escribir('agenda', filas);
  if (paso === 'cargado') agendaActividad(deps, usuario, 'ingreso_cargado', t);
  return { id: t.id, paso: paso };
}
