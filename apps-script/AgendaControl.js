// Control de la Agenda (Emanuel, 04/12/2026). Revisa solo, tres veces por día, que la Agenda de PulsoMOVE y los calendarios de Google digan lo mismo
// y que cada turno tenga sus datos. Cuando encuentra algo NO le pregunta a Emanuel: le deja una tarea a la recepcionista de esa sede
// (la del turno de esa hora) con lo que hay que mirar y cómo corregirlo. Una tarea por hallazgo, sin repetir.
// Dos partes: agendaControlHallazgos (puro, se prueba) y agendaControlAplicar (escribe las tareas). Leer Google lo hace Hojas.js (controlAgenda).

const CONTROL_TIPO = 'Revisar turno de la agenda';
const CONTROL_MAX_POR_VUELTA = 15;       // la primera vez puede haber muchos: se van dando de a poco, lo más cercano primero
const CONTROL_DIAS_ADELANTE = 45;
// Desde que recepción tiene el cartel «agendá en PulsoMOVE, no en Google» (Emanuel, 16/12/2026). Lo cargado antes, en Google o importado, no se pide.
const CONTROL_DESDE = '2026-12-11';
const ctlViejo = creado => !!creado && String(creado).slice(0, 10) < CONTROL_DESDE;
const CONTROL_NO_PACIENTE = /cerrado|no agendar|no poner|no viene|cumple|hyrox|almuerzo|readaptaci|plantilla|reuni|feriado|libre|vacaciones|capacitaci|cobertura|s[aá]bado de turno/i;
const CONTROL_SEDES_TXT = { puelo: /puelo/i, bolson: /bols[oó]n/i, bariloche: /bariloche/i };

function ctlSinId(id) { return String(id || '').replace(/@google\.com$/, ''); }
function ctlFecha(f) { return f.slice(8, 10) + '/' + f.slice(5, 7); }
function ctlHash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// eventos: [{ sede, profe, calId, eventos: [{ id, titulo, fecha, hora, diaCompleto, recurrente }] }] (lo que se leyó de Google; puede venir vacío)
function agendaControlHallazgos(deps, eventos) {
  const hoy = deps.hoy();
  const turnos = deps.repo.leer('agenda').filter(t => AGENDA_SEDES.indexOf(t.sede) >= 0 && t.estado === 'agendado' && t.fecha >= hoy);
  const socios = deps.repo.leer('socios_sede');
  const porNombre = {};
  socios.forEach(s => { (porNombre[s.sede + '|' + normNombre(s.nombre)] = porNombre[s.sede + '|' + normNombre(s.nombre)] || []).push(s); });
  const out = [];
  const cuando = t => ctlFecha(t.fecha) + ' a las ' + t.hora;
  const agregar = (clave, sede, fecha, hora, profe, socio, situacion, accion) => out.push({ clave: clave, sede: sede, fecha: fecha, hora: hora, profe: profe, socio: socio, situacion: situacion, accion: accion });

  const nuevos = turnos.filter(t => t.creado_por !== 'importado' && !ctlViejo(t.creado));
  nuevos.forEach(t => {
    // 1. reevaluación que no coincide con ningún socio de la sede (puede estar mal escrito el nombre)
    const hayLista = socios.some(s => s.sede === t.sede);
    if (t.tipo === 'reevaluacion' && !texto(t.socio_id) && hayLista && !porNombre[t.sede + '|' + normNombre(t.socio_nombre)]) {
      agregar('sin_socio|' + t.id, t.sede, t.fecha, t.hora, t.profe, t.socio_nombre,
        '«' + t.socio_nombre + '» tiene una reevaluación el ' + cuando(t) + ' con ' + t.profe + ', pero el nombre no coincide con ningún socio de la sede.',
        'Fijate si el nombre está bien escrito. Si está mal: cancelá ese turno en la Agenda de PulsoMOVE y cargalo de nuevo con el nombre correcto (en Google se corrige solo). Si todavía no es socio y está bien así, marcá esta tarea como hecha.');
    }
    // 2. evaluación de ingreso sin celular
    if (t.tipo === 'ingreso' && !texto(t.telefono)) {
      agregar('sin_celular|' + t.id, t.sede, t.fecha, t.hora, t.profe, t.socio_nombre,
        'La evaluación de ingreso de «' + t.socio_nombre + '» (' + cuando(t) + ' con ' + t.profe + ') no tiene celular.',
        'Conseguí el celular de ' + t.socio_nombre + '. Después cancelá ese turno en la Agenda de PulsoMOVE y cargalo de nuevo con el celular.');
    }
  });

  // Lo que se leyó de Google
  const finRango = sumarDiasProfe(hoy, CONTROL_DIAS_ADELANTE);
  (eventos || []).forEach(c => {
    const delCal = (c.eventos || []).filter(e => e.fecha >= hoy && e.fecha <= finRango);
    const ids = {};
    delCal.forEach(e => { ids[ctlSinId(e.id)] = e; });
    // 3. turno de Google que no está en PulsoMOVE / 4. que está en otra sede / 5. que cambió de horario
    delCal.forEach(e => {
      if (e.diaCompleto || e.recurrente || CONTROL_NO_PACIENTE.test(e.titulo)) return;
      const fila = deps.repo.leer('agenda').find(t => ctlSinId(t.google_evento) === ctlSinId(e.id))
        || deps.repo.leer('agenda').find(t => t.sede === c.sede && t.fecha === e.fecha && t.hora === e.hora && t.estado !== 'cancelado' && mismoProfe(t.profe, c.profe));
      const otraSede = Object.keys(CONTROL_SEDES_TXT).find(s => s !== c.sede && CONTROL_SEDES_TXT[s].test(e.titulo));
      // un evento creado en Google antes del cartel no se pide (salvo que sea un turno de la app que cambió de horario)
      if (ctlViejo(e.creado) && (otraSede || !fila)) return;
      // lo escribió PulsoMOVE en el calendario de respaldo (Emanuel evalúa en El Bolsón y queda en el de Lago Puelo): está bien donde está
      const propio = !!fila && ctlSinId(fila.google_evento) === ctlSinId(e.id) && fila.sede === otraSede;
      if (otraSede && !propio) {
        agregar('otra_sede|' + ctlSinId(e.id) + '|' + e.fecha + e.hora, c.sede, e.fecha, e.hora, c.profe, e.titulo,
          'El turno «' + e.titulo + '» (' + ctlFecha(e.fecha) + ' a las ' + e.hora + ') está en el calendario de ' + c.profe + ' de ' + (GOOGLE_SEDES[c.sede] || c.sede) + ', pero el título nombra otra sede.',
          'Pasalo al calendario del profesional que corresponde de la otra sede (o avisale a quien lo cargó) y borralo de este calendario. Después marcá esta tarea como hecha.');
        return;
      }
      if (!fila) {
        agregar('falta|' + ctlSinId(e.id) + '|' + e.fecha + e.hora, c.sede, e.fecha, e.hora, c.profe, e.titulo,
          'En el calendario de Google de ' + c.profe + ' hay un turno («' + e.titulo + '», ' + ctlFecha(e.fecha) + ' a las ' + e.hora + ') que no está en la Agenda de PulsoMOVE.',
          'Cargalo desde la Agenda de PulsoMOVE y borrá el de Google (PulsoMOVE lo vuelve a crear solo). Si no es un turno de evaluación, marcá esta tarea como hecha.');
      } else if (nuevos.some(t => t.id === fila.id) && texto(fila.google_evento) && ctlSinId(fila.google_evento) === ctlSinId(e.id) && (fila.fecha !== e.fecha || fila.hora !== e.hora)) {
        agregar('cambio|' + fila.id + '|' + e.fecha + e.hora, fila.sede, e.fecha, e.hora, fila.profe, fila.socio_nombre,
          '«' + fila.socio_nombre + '» cambió de horario en Google: PulsoMOVE dice ' + cuando(fila) + ' y Google dice ' + ctlFecha(e.fecha) + ' a las ' + e.hora + '.',
          'Dejalo igual en los dos lados: confirmá con el socio cuál es el horario correcto, cancelá el turno en la Agenda de PulsoMOVE y cargalo de nuevo con el horario bueno.');
      }
    });
    // 6. turno de PulsoMOVE que ya no está en Google (lo borraron o lo movieron a otro día)
    nuevos.filter(t => t.google_calendario === c.calId && texto(t.google_evento) && t.google_estado === 'ok' && t.fecha <= finRango && !ids[ctlSinId(t.google_evento)]).forEach(t => {
      agregar('borrado|' + t.id, t.sede, t.fecha, t.hora, t.profe, t.socio_nombre,
        'El turno de «' + t.socio_nombre + '» (' + cuando(t) + ' con ' + t.profe + ') figura en PulsoMOVE pero ya no está en el calendario de Google.',
        'Fijate si el socio sigue viniendo. Si cambió de día u horario, cancelá este turno en la Agenda de PulsoMOVE y cargalo de nuevo. Si ya no viene, cancelalo y marcá esta tarea como hecha.');
    });
  });
  return out.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
}

// Deja una tarea por hallazgo a la recepcionista de la sede (la del turno de esa hora). Lo que ya se avisó (mismo id) no se repite, aunque ya esté hecho.
function agendaControlAplicar(deps, hallazgos) {
  const usuarios = deps.repo.leer('usuarios');
  const tareas = deps.repo.leer('tareas');
  const ya = {};
  tareas.forEach(t => { ya[t.id] = true; });
  const hoy = deps.hoy();
  let nuevas = 0, sinRecepcion = 0;
  const p = puerta(deps, usuarios);
  hallazgos.forEach(h => {
    const id = 'agctl-' + ctlHash(h.clave);
    if (ya[id] || nuevas >= CONTROL_MAX_POR_VUELTA) return;
    const r = p.duenoDe({ sede: h.sede, hora: h.hora }).titular;
    if (!r) { sinRecepcion++; return; }
    ya[id] = true;
    nuevas++;
    deps.repo.agregar('tareas', {
      id: id, fecha: hoy, sede: h.sede, socio_id: id, socio_nombre: h.socio, profe: h.profe, tipo: CONTROL_TIPO, prioridad: '1',
      situacion: h.situacion, accion: h.accion, ultima_anotacion: '', asignado_dni: r.dni, pendiente_desde: hoy, estado: 'pendiente', hecha_en: '',
      intro: 'Aviso automático del control de la Agenda. Cuando lo corrijas, marcala como hecha.', pasada: '', telefono: '',
    });
  });
  return { hallazgos: hallazgos.length, nuevas: nuevas, sin_recepcion: sinRecepcion };
}

// Todo junto, sin turno: lo usan las pruebas (en Google lo parte Hojas.js para que leer los calendarios no ocupe el turno)
function agendaControlar(deps, eventos) {
  return agendaControlAplicar(deps, agendaControlHallazgos(deps, eventos));
}

// ---------- Turnos de evaluación en vacaciones de quien los toma (Emanuel, 23/12/2026) ----------
// Regla: si el profe o kinesiólogo de una evaluación de ingreso o reevaluación está ausente ese día (vacaciones, licencia o bloqueo),
// la recepcionista de la sede (la del turno de esa hora) decide: reprogramar, pasársela a otro profesional o dejarla como está.
const AUSENTE_PREFIJO = 'agaus-';
const AUSENTE_QUE = { vacaciones: 'está de vacaciones' };

function agendaAusentesHallazgos(deps) {
  const hoy = deps.hoy();
  const ausencias = deps.repo.leer('profe_ausencias').filter(a => a.hasta >= hoy);
  const bloqueos = deps.repo.leer('agenda_bloqueos').filter(b => b.hasta >= hoy);
  if (!ausencias.length && !bloqueos.length) return [];
  const es = (x, t) => (x.profe_dni && t.profe_dni ? x.profe_dni === t.profe_dni : mismoProfe(x.profe, t.profe));
  return deps.repo.leer('agenda')
    .filter(t => t.estado === 'agendado' && t.fecha >= hoy && AGENDA_SEDES.indexOf(t.sede) >= 0 && (t.tipo === 'ingreso' || t.tipo === 'reevaluacion'))
    .map(t => {
      const a = ausencias.find(x => es(x, t) && x.desde <= t.fecha && t.fecha <= x.hasta);
      const b = !a && bloqueos.find(x => es(x, t) && x.sede === t.sede && x.desde <= t.fecha && t.fecha <= x.hasta);
      if (!a && !b) return null;
      const cubre = a ? cubrenDe(a).filter(c => cubreDia(c, t.fecha)).map(c => c.profe) : [];
      return { turno: t, id: AUSENTE_PREFIJO + ctlHash(t.id + '|' + t.fecha), que: a ? (AUSENTE_QUE[a.tipo] || 'está de licencia') : 'no está disponible', cubre: cubre };
    })
    .filter(Boolean)
    .sort((x, y) => (x.turno.fecha + x.turno.hora).localeCompare(y.turno.fecha + y.turno.hora));
}

// Crea las tareas que faltan, reabre las que vuelven a valer y cierra las que ya no (se borraron las vacaciones o se movió el turno).
function agendaAvisarAusentes(deps) {
  const hallazgos = agendaAusentesHallazgos(deps);
  const tareas = deps.repo.leer('tareas');
  const hoy = deps.hoy(), ts = new Date(deps.ahora()).toISOString();
  const vigentes = {};
  hallazgos.forEach(h => { vigentes[h.id] = true; });
  let nuevas = 0, cerradas = 0;
  tareas.forEach((t, i) => {
    if (String(t.id).indexOf(AUSENTE_PREFIJO) !== 0) return;
    if (t.estado === 'pendiente' && !vigentes[t.id]) { t.estado = 'cerrada'; t.hecha_en = ts; cerradas++; deps.repo.actualizar('tareas', i, t); }
    else if (t.estado === 'cerrada' && vigentes[t.id]) { t.estado = 'pendiente'; t.hecha_en = ''; t.fecha = hoy; t.pendiente_desde = hoy; nuevas++; deps.repo.actualizar('tareas', i, t); }
  });
  const ya = {};
  tareas.forEach(t => { ya[t.id] = true; });
  const faltan = hallazgos.filter(h => !ya[h.id]);
  if (!faltan.length) return { nuevas: nuevas, cerradas: cerradas };
  const usuarios = deps.repo.leer('usuarios');
  const p = puerta(deps, usuarios);
  faltan.forEach(h => {
    const t = h.turno, r = p.duenoDe({ sede: t.sede, hora: t.hora, socio_id: t.socio_id }).titular;
    if (!r) return;
    const dia = ctlFecha(t.fecha), quien = t.profe.split(' ')[0];
    const tipo = t.tipo === 'ingreso' ? 'una evaluación de ingreso' : 'una reevaluación';
    deps.repo.agregar('tareas', {
      id: h.id, fecha: hoy, sede: t.sede, socio_id: AUSENTE_PREFIJO + t.id + '_' + t.fecha, socio_nombre: t.socio_nombre, profe: t.profe, tipo: CONTROL_TIPO, prioridad: '1',
      situacion: t.socio_nombre + ' tiene ' + tipo + ' el ' + dia + ' a las ' + t.hora + ' con ' + t.profe + '. Ese día ' + quien + ' ' + h.que + '. ¿La reprogramás?',
      accion: (h.cubre.length ? 'Cubre ' + h.cubre.join(' y ') + '. ' : '') + 'Tocá «Reprogramar» para cambiar el día o pasársela a otro profesional, y avisale a la persona. Si se hace igual como está, marcá la tarea como hecha.',
      ultima_anotacion: '', asignado_dni: r.dni, pendiente_desde: hoy, estado: 'pendiente', hecha_en: '',
      intro: 'El gimnasio tiene que seguir funcionando igual: confirmá que alguien la tome.', pasada: '', telefono: t.telefono || '',
    });
    nuevas++;
  });
  return { nuevas: nuevas, cerradas: cerradas };
}

// El turno se reprogramó o se canceló: la tarea queda hecha.
function agendaAusenteResuelta(deps, turnoId) {
  const marca = AUSENTE_PREFIJO + turnoId + '_';
  deps.repo.leer('tareas').forEach((t, i) => {
    if (t.estado !== 'pendiente' || String(t.socio_id).indexOf(marca) !== 0) return;
    t.estado = 'hecha';
    t.fecha = deps.hoy();
    t.hecha_en = new Date(deps.ahora()).toISOString();
    deps.repo.actualizar('tareas', i, t);
  });
}

// ---------- Traer de Google lo que se cargó en Google (Emanuel, 11/12/2026: «solo por hoy, que lo haga el sistema y no recepción») ----------
// Es la misma mirada que el control (turno de Google que no está en la Agenda) pero, en vez de dejar una tarea, carga el turno en la Agenda
// como los importados del 02/12 (creado_por «importado»), con el id del evento de Google para que el control lo reconozca. No escribe nada en Google.
function agendaLeerTituloGoogle(titulo) {
  let t = texto(titulo);
  const m = t.match(/\+?\d[\d\s().-]{6,}\d/);
  const celular = m ? leNormalizarCelular(m[0]) : '';
  if (m) t = t.replace(m[0], ' ');
  const bajo = leSinTildes(t).toLowerCase();
  const tipo = /\brefu\b|\bre-?ev\b|reeval|\brev\b/.test(bajo) ? 'reevaluacion' : /\bev\b|\befu\b|evaluaci|\beval\b/.test(bajo) ? 'ingreso' : 'otro';
  const nombre = t.replace(/\b(refu|efu|reeval\w*|reevaluaci\w*|evaluaci\w*|eval|pagado|pago)\b/gi, ' ').replace(/\bev(?:\s+(?:a|t|ema))?\b/gi, ' ')
    .replace(/[-–:]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { tipo: tipo, nombre: nombre || texto(titulo), celular: celular };
}

// eventos: lo mismo que lee el control. Devuelve los turnos nuevos para la hoja `agenda` (sin escribirlos) y qué saltó.
function agendaTraerDeGoogleArmar(deps, eventos) {
  const hoy = deps.hoy(), finRango = sumarDiasProfe(hoy, CONTROL_DIAS_ADELANTE);
  const usuarios = deps.repo.leer('usuarios');
  const agenda = deps.repo.leer('agenda');
  const ts = new Date(deps.ahora()).toISOString();
  const ya = {};
  agenda.forEach(t => { ya[t.id] = true; });
  const nuevos = [], omitidos = [];
  (eventos || []).forEach(c => {
    (c.eventos || []).filter(e => e.fecha >= hoy && e.fecha <= finRango).forEach(e => {
      if (e.diaCompleto || e.recurrente || CONTROL_NO_PACIENTE.test(e.titulo)) return;
      if (Object.keys(CONTROL_SEDES_TXT).some(sd => sd !== c.sede && CONTROL_SEDES_TXT[sd].test(e.titulo))) { omitidos.push({ titulo: e.titulo, fecha: e.fecha, hora: e.hora, por: 'nombra otra sede' }); return; }
      const hay = agenda.concat(nuevos).find(t => ctlSinId(t.google_evento) === ctlSinId(e.id))
        || agenda.concat(nuevos).find(t => t.sede === c.sede && t.fecha === e.fecha && t.hora === e.hora && t.estado !== 'cancelado' && mismoProfe(t.profe, c.profe));
      if (hay) return;
      const l = agendaLeerTituloGoogle(e.titulo);
      const u = usuarios.find(x => mismoProfe(x.nombre, c.profe));
      const id = 'ag-imp-g' + ctlHash(ctlSinId(e.id) + e.fecha + e.hora);
      if (ya[id]) return;
      ya[id] = true;
      nuevos.push({ id: id, tipo: l.tipo, sede: c.sede, fecha: e.fecha, hora: e.hora, profe: c.profe, profe_dni: u ? u.dni : '', socio_id: '', socio_nombre: l.nombre,
        estado: 'agendado', nota: 'Google: ' + texto(e.titulo).slice(0, 150), creado_por: 'importado', creado: ts, actualizado: ts,
        google_estado: '', google_evento: ctlSinId(e.id), google_calendario: c.calId, google_intentos: '0', google_error: '', telefono: l.celular });
    });
  });
  return { nuevos: nuevos, omitidos: omitidos };
}

// Escribe los turnos y quita las tareas «Revisar turno de la agenda» que pedían justo esto (que recepción no tenga que hacerlo).
function agendaTraerDeGoogleAplicar(deps, armado) {
  armado.nuevos.forEach(f => deps.repo.agregar('agenda', f));
  const claves = {};
  armado.nuevos.forEach(f => { claves['agctl-' + ctlHash('falta|' + f.google_evento + '|' + f.fecha + f.hora)] = true; });
  const tareas = deps.repo.leer('tareas');
  const quedan = tareas.filter(t => !(t.tipo === CONTROL_TIPO && t.estado === 'pendiente' && claves[t.id]));
  if (quedan.length < tareas.length) deps.repo.escribir('tareas', quedan);
  return { importados: armado.nuevos.length, tareas_cerradas: tareas.length - quedan.length };
}

// Las tareas «Revisar turno de la agenda» que ya no tienen nada que corregir (porque recepción lo cargó o se importó) se cierran solas (no cuentan como hechas por nadie).
function agendaCerrarResueltas(deps, eventos) {
  const vigentes = {};
  agendaControlHallazgos(deps, eventos).forEach(h => { vigentes['agctl-' + ctlHash(h.clave)] = true; });
  const tareas = deps.repo.leer('tareas');
  const ts = new Date(deps.ahora()).toISOString();
  let n = 0;
  tareas.forEach(t => { if (t.tipo === CONTROL_TIPO && String(t.id).indexOf(AUSENTE_PREFIJO) !== 0 && t.estado === 'pendiente' && !vigentes[t.id]) { t.estado = 'cerrada'; t.hecha_en = ts; n++; } });
  if (n) deps.repo.escribir('tareas', tareas);
  return n;
}
