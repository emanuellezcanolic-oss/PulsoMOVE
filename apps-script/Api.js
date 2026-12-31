// PulsoMOVE · ruteo de pedidos. manejar(req, deps) es lo único que llama doPost (Hojas.js).
// deps = {repo, ahora, hoy, sha256, hmac, aleatorio, props:{CLAVE_CARGA, SECRETO_TOKEN, PIMIENTA}}

const MAX_INTENTOS = 5;
const MAX_SEGUNDOS_TAREA = 2 * 3600;   // más que esto es una tarea que quedó abierta en pantalla
// Lo que un recepcionista no ve de su propio tablero: lo relacionado con plata y caja (Emanuel, 04/11/2026)
const SOLO_COORDINACION = ['cobros_plan', 'cobros_plan_monto', 'mostrador', 'mostrador_monto', 'bar', 'recovery', 'otros', 'cajas', 'indumentaria', 'suplementos', 'renovaciones'];
const BLOQUEO_MS = 15 * 60 * 1000;

function ErrorApi(codigo) {
  this.codigo = codigo;
}

function falla(codigo) {
  throw new ErrorApi(codigo);
}

function esVerdad(v) {
  return String(v).toLowerCase() === 'true';
}

function rolesDe(u) {
  return String(u.roles || '').split(',').map(r => r.trim()).filter(Boolean);
}

function tieneRol(u, rol) {
  return rolesDe(u).indexOf(rol) >= 0;
}

function texto(v) {
  return v == null ? '' : String(v).trim();
}

// ---------- Sesión ----------

// Devuelve {usuario, usuarios} o lanza ErrorApi. usuarios es la hoja completa, por si la acción la reescribe.
function sesion(req, deps, opciones) {
  const dni = leerToken(req.token, deps.ahora(), deps.props.SECRETO_TOKEN, deps.hmac);
  if (!dni) falla('sin_sesion');
  const usuarios = deps.repo.leer('usuarios');
  const usuario = usuarios.find(u => u.dni === dni && esVerdad(u.activo));
  if (!usuario) falla('sin_sesion');
  if (esVerdad(usuario.debe_cambiar_pin) && !(opciones && opciones.permitirCambioPin)) falla('debe_cambiar_pin');
  return { usuario, usuarios };
}

function exigirClave(req, deps) {
  const clave = deps.props.CLAVE_CARGA;
  if (!clave || typeof req.clave !== 'string' || !igualSeguro(req.clave, clave)) falla('clave');
}

// ---------- Acciones ----------

// ---------- Qué ve cada persona (Emanuel, 26/11/2026) ----------
// Por defecto cada una ve lo que le da su rol; acá se guarda solo lo que se le ocultó. A un admin no se le oculta nada.
const PESTANAS_OCULTABLES = ['control', 'planes', 'pmes', 'ppl', 'mes', 'sede', 'rend', 'consultas', 'pase', 'espera', 'reservas', 'liq', 'liqpro', 'kine', 'pres', 'profes', 'phor', 'pliq', 'ped', 'chat', 'cal', 'entre', 'tal', 'infkine'];

function ocultasDe(u, deps) {
  if (tieneRol(u, 'admin')) return [];
  const f = deps.repo.leer('permisos').find(p => p.dni === u.dni);
  return f && f.ocultas ? String(f.ocultas).split(',') : [];
}

function exigirVisible(u, pestana, deps) {
  if (ocultasDe(u, deps).indexOf(pestana) >= 0) falla('prohibido');
}

function usuarioPermisos(req, deps) {
  const { usuario, usuarios } = exigirAdmin(req, deps);
  const u = usuarios.find(v => v.dni === normalizarDni(req.dni));
  if (!u) falla('no_existe');
  if (!Array.isArray(req.ocultas) || req.ocultas.some(k => PESTANAS_OCULTABLES.indexOf(k) < 0)) falla('datos_invalidos');
  const filas = deps.repo.leer('permisos').filter(p => p.dni !== u.dni);
  filas.push({ dni: u.dni, ocultas: req.ocultas.join(','), actualizado: new Date(deps.ahora()).toISOString(), por_dni: usuario.dni });
  deps.repo.escribir('permisos', filas);
  return {};
}

function login(req, deps) {
  const dni = normalizarDni(req.dni);
  const usuarios = deps.repo.leer('usuarios');
  const u = usuarios.find(x => x.dni === dni && esVerdad(x.activo));
  if (!u || !dni) falla('credenciales');
  const ahora = deps.ahora();
  if (Number(u.bloqueado_hasta) > ahora) falla('bloqueado');
  if (hashPin(texto(req.pin), u.sal, deps.props.PIMIENTA, deps.sha256) !== u.pin_hash) {
    const intentos = Number(u.intentos || 0) + 1;
    u.intentos = String(intentos >= MAX_INTENTOS ? 0 : intentos);
    if (intentos >= MAX_INTENTOS) u.bloqueado_hasta = String(ahora + BLOQUEO_MS);
    deps.repo.escribir('usuarios', usuarios);
    falla('credenciales');
  }
  u.intentos = '0';
  u.bloqueado_hasta = '';
  deps.repo.escribir('usuarios', usuarios);
  return Object.assign({
    token: crearToken(dni, ahora, deps.props.SECRETO_TOKEN, deps.hmac),
    nombre: u.nombre, sede: u.sede, turno: u.turno, roles: rolesDe(u),
    debe_cambiar_pin: esVerdad(u.debe_cambiar_pin), ocultas: ocultasSesion(u, deps), es_kine: esKineHoy(u, deps), responsable: esResponsableDeSede(u, deps),
  }, veDireccion(u, deps) ? { direccion: true } : {});
}

function cambiarPin(req, deps) {
  const { usuario, usuarios } = sesion(req, deps, { permitirCambioPin: true });
  const nuevo = texto(req.pin_nuevo);
  if (!pinValido(nuevo)) falla('pin_invalido');
  if (hashPin(nuevo, usuario.sal, deps.props.PIMIENTA, deps.sha256) === usuario.pin_hash) falla('pin_invalido');
  usuario.sal = deps.aleatorio(16);
  usuario.pin_hash = hashPin(nuevo, usuario.sal, deps.props.PIMIENTA, deps.sha256);
  usuario.debe_cambiar_pin = 'false';
  deps.repo.escribir('usuarios', usuarios);
  return {};
}

function ordenTareas(a, b) {
  return (nivelDeTarea(a) - nivelDeTarea(b)) || (Number(a.prioridad) - Number(b.prioridad)) || String(a.socio_nombre).localeCompare(String(b.socio_nombre));
}

function conDias(t, hoy) {
  const c = Object.assign({}, t);
  c.dias_pendiente = t.estado === 'pendiente' ? diasHabiles(pendienteDesde(t), hoy) : 0;
  return c;
}

// La PC sube quiénes tienen solo clases o entrenamiento libre (reemplaza la hoja entera)
function cargarSocioServicio(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const filas = req.filas.map(f => ({ socio_id: texto(f && f.socio_id), servicio: texto(f && f.servicio) }))
    .filter(f => f.socio_id && (f.servicio === 'clases' || f.servicio === 'libre'));
  deps.repo.escribir('socio_servicio', filas);
  return { filas: filas.length };
}

function misTareas(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const esStaff = detectorStaff(usuarios);
  const hoy = deps.hoy();
  const todas = deps.repo.leer('tareas');
  const futuras = t => t.asignado_dni === usuario.dni && t.estado === 'pendiente' && String(t.fecha) > hoy && !esSeguimiento(t);   // el segundo intento no se adelanta
  const esperas = esperasActivas(deps.repo.leer('registro'), hoy);
  const tareas = todas
    .filter(t => t.asignado_dni === usuario.dni && ((req.adelantar && futuras(t)) || (String(t.fecha) <= hoy && (t.estado === 'pendiente' || fechaArgentina(t.hecha_en) === hoy || t.fecha === hoy))))
    .filter(t => t.estado !== 'cerrada')
    .sort(ordenTareas)
    .map(t => conDias(t, hoy))
    .map(t => (esStaff(t.socio_nombre) ? Object.assign(t, { staff: true }) : t))
    .map(t => (enEspera(t, esperas) ? Object.assign(t, { en_espera: { hasta: esperas[t.id].hasta, detalle: esperas[t.id].detalle } }) : t));
  const historial = historialDeSocios(deps.repo.leer('registro'), deps.repo.leer('reservas_qr'));
  // quién no usa el servicio del profe: para saberlo al escribirle
  const servicio = {};
  deps.repo.leer('socio_servicio').forEach(f => { servicio[f.socio_id] = f.servicio; });
  tareas.forEach(t => {
    const id = idDeSocio(t.socio_id);
    t.historial = historial[id] || [];
    const suyo = servicio[id || t.socio_id];
    if (suyo) t.servicio = suyo;
  });
  return { hoy: hoy, tareas: tareas, para_adelantar: todas.filter(futuras).length };
}

function marcar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const idMarca = texto(req.id_marca);
  const marca = { canal: texto(req.canal), resultado: texto(req.resultado), fecha: texto(req.fecha), detalle: texto(req.detalle) };
  if (!idMarca || validarMarca(marca)) falla('datos_invalidos');
  let filas = deps.repo.buscar('tareas', 'id', texto(req.tarea_id));
  if (!filas.length) filas = deps.repo.leer('tareas').map((f, i) => ({ indice: i, fila: f })).filter(x => x.fila.id === texto(req.tarea_id));      // por si la búsqueda no la ve
  // Si hay filas viejas con el mismo id, se marca la pendiente: la que ve la persona (02/12/2026)
  const hallada = filas.find(x => x.fila.estado === 'pendiente') || filas[0];
  if (!hallada) falla('no_existe');
  const t = hallada.fila;
  if (t.asignado_dni !== usuario.dni) falla('prohibido');
  if (esRecordatorio(t.tipo) || (seVerificaEnMove(t.tipo) && (marca.resultado !== 'CORREGIDO' || marca.canal !== 'SIN CONTACTO'))) falla('datos_invalidos');
  const esperando = marca.resultado === 'ESPERANDO';
  if (esperando && String(marca.fecha) <= deps.hoy()) falla('datos_invalidos');   // tiene que volver a mostrarse otro día
  if (!esperando && String(t.tipo).indexOf('Controlar stock') === 0 && !stockValido(req.stock)) falla('datos_invalidos');
  if (deps.repo.buscar('registro', 'id_marca', idMarca).length) {
    // Se anotó la marca pero la tarea quedó abierta (el servidor falló a mitad): el reintento la termina en vez de dar todo por hecho (31/12/2026)
    if (!esperando && t.estado === 'pendiente') cerrarMarcada(deps, hallada, marca, req.stock, usuario, new Date(deps.ahora()).toISOString());
    return {};
  }
  if (String(t.tipo).indexOf('Cierre del turno') === 0 && !esperando && agendaSinAvisar(deps, usuarios, usuario).length) falla('avisos_pendientes');
  // Coordinar con fecha (Emanuel, 04/12/2026): se confía en la recepcionista y la tarea queda hecha, pero se coteja con la Agenda;
  // si ese día no figura el turno del socio, queda anotado para coordinación.
  if (marca.resultado === 'AGENDADA' && String(t.tipo).indexOf('Coordinar') === 0 && fechaIsoValida(marca.fecha)) {
    const socioN = String(t.socio_id).split('-').pop();
    const enAgenda = deps.repo.leer('agenda').some(x => x.sede === t.sede && String(x.fecha) === marca.fecha && String(x.socio_id) === socioN && x.estado !== 'cancelado');
    if (!enAgenda) marca.detalle = (marca.detalle ? marca.detalle + ' · ' : '') + '⚠ No figura en la Agenda ese día';
  }
  const aviso = planillaDesdeTarjeta(deps, usuario, idDeSocio(t.socio_id), marca);
  if (aviso) marca.detalle = (marca.detalle ? marca.detalle + ' · ' : '') + aviso;
  const ts = new Date(deps.ahora()).toISOString();
  const abierta = Date.parse(texto(req.abierta_en));
  const segundos = isNaN(abierta) ? null : Math.round((deps.ahora() - abierta) / 1000);
  deps.repo.agregar('registro', {
    segundos: segundos != null && segundos >= 0 && segundos <= MAX_SEGUNDOS_TAREA ? String(segundos) : '',
    adelantada: String(t.fecha) > deps.hoy() || esTareaMas(t) ? '1' : '',
    id_marca: idMarca, ts: ts, tarea_id: t.id, fecha_tarea: t.fecha, sede: t.sede, socio_id: t.socio_id,
    socio_nombre: t.socio_nombre, tipo: t.tipo, dni: usuario.dni, canal: marca.canal, resultado: marca.resultado,
    fecha_resultado: marca.fecha, detalle: marca.detalle,
  });
  cerrarSeguimientos(deps, t);
  if (esperando) return {};      // sigue pendiente: solo se anotó de quién espera la respuesta
  cerrarMarcada(deps, hallada, marca, req.stock, usuario, ts);
  return {};
}

function cerrarMarcada(deps, hallada, marca, stock, usuario, ts) {
  const t = hallada.fila;
  t.estado = 'hecha';
  t.hecha_en = ts;
  deps.repo.actualizar('tareas', hallada.indice, t);   // solo esa fila: antes se reescribían las ~5000 tareas en cada marca
  anotarEleccion(t, marca, deps);
  guardarStock(t, stock, usuario, ts, deps);
  if (marca.resultado === 'NOTIFICADO') crearSeguimiento(deps, t);
}

// «Le escribí: espero respuesta» (31/12/2026): la tarjeta cuenta como hecha y a los DIAS_SEGUNDO_INTENTO días vuelve una vez para
// insistir. Si antes hay otra marca del socio, o viene, se cierra sola.
const DIAS_SEGUNDO_INTENTO = 3;

function crearSeguimiento(deps, t) {
  if (esSeguimiento(t) || !pideSegundoIntento(t.tipo)) return;
  const suyas = deps.repo.buscar('tareas', 'socio_id', t.socio_id).map(x => x.fila);    // solo las del socio: la hoja tiene miles
  if (suyas.some(x => x.sede === t.sede && x.estado === 'pendiente')) return;
  const hoy = deps.hoy();
  let fecha = sumarDias(hoy, DIAS_SEGUNDO_INTENTO);
  while ([0, 6].indexOf(new Date(fecha + 'T12:00:00Z').getUTCDay()) >= 0 || FERIADOS_SEMANA.indexOf(fecha) >= 0) fecha = sumarDias(fecha, 1);
  const id = (esTareaMas(t) ? PREFIJO_TAREA_MAS : '') + PREFIJO_SEGUIMIENTO + t.id;
  if (suyas.some(x => x.id === id)) return;
  deps.repo.agregar('tareas', Object.assign({}, t, {
    id: id, fecha: fecha, pendiente_desde: fecha, estado: 'pendiente', hecha_en: '',
    intro: 'Le escribiste el ' + hoy.slice(8, 10) + '/' + hoy.slice(5, 7) + ' y no respondió: probá una vez más.',
  }));
}

// En la carga del día: el segundo intento sobra si el socio ya vino o renovó
function cerrarSeguimientosResueltos(deps, tareas) {
  const abiertos = tareas.filter(t => t.estado === 'pendiente' && esSeguimiento(t));
  if (!abiertos.length) return;
  const registro = deps.repo.leer('registro');
  const planilla = {};
  deps.repo.leer('profe_planilla').forEach(f => { planilla[f.socio_id] = f; });
  abiertos.forEach(t => {
    const origen = String(t.id).replace(/^(mas-)?seg-/, '');
    const marca = registro.filter(r => r.tarea_id === origen).pop();
    if (!marca) return;
    const socio = idDeSocio(t.socio_id);
    // ya hubo otra marca del socio después de escribirle (desde otra tarea o un contacto extra)
    if (registro.some(r => r.tarea_id !== origen && idDeSocio(r.socio_id) === socio && String(r.ts) > String(marca.ts))) { t.estado = 'cerrada'; return; }
    const fila = planilla[socio];
    if (!fila) return;
    const vino = String(fila.ultima_visita || '') > fechaArgentina(marca.ts);
    const renovo = TAREA_DE_RENOVAR.test(String(t.tipo)) && String(fila.vence || '') > sumarDias(deps.hoy(), 15);
    if (vino || renovo) t.estado = 'cerrada';
  });
}

function cerrarSeguimientos(deps, t) {
  const socio = idDeSocio(t.socio_id);
  if (!socio) return;
  deps.repo.buscar('tareas', 'socio_id', t.socio_id).forEach(x => {
    if (x.fila.id !== t.id && x.fila.sede === t.sede && x.fila.estado === 'pendiente' && esSeguimiento(x.fila)) {
      x.fila.estado = 'cerrada';
      deps.repo.actualizar('tareas', x.indice, x.fila);
    }
  });
}

// ---------- Contacto extra (Emanuel, 24/11/2026) ----------
// Recepción le escribe o llama a un socio que no estaba en su lista del día: queda como marca hecha "Contacto extra", suma en
// "Mensajes enviados" y en las tareas hechas, y no toca el denominador del cumplimiento (es extra: suma, pero no resta si no se hace).
// Si el socio ya tenía una tarea pendiente para hoy, se cierra esa en lugar de duplicar (como Plan extra de los profes).
const CANALES_EXTRA = ['AU', 'MP', 'LL', 'PR'];

function esDeRecepcionConSede(u) {
  return tieneRol(u, 'recepcion');
}

// Los socios que se pueden elegir: los de la planilla de la sede (más los de sus tareas, por si falta alguno). Solo nombre e id.
function contactoExtraSocios(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esDeRecepcionConSede(usuario)) falla('prohibido');
  const vistos = {}, out = [];
  const sumar = (id, nombre, sede) => {
    id = String(id);
    if (!id || vistos[id] || !nombre) return;
    vistos[id] = true;
    out.push({ socio_id: id, nombre: nombre, sede: sede || '' });
  };
  deps.repo.leer('profe_planilla').filter(f => !usuario.sede || f.sede === usuario.sede).forEach(f => sumar(f.socio_id, f.nombre, f.sede));
  deps.repo.leer('tareas').filter(t => t.asignado_dni === usuario.dni && /^\d+$/.test(t.socio_id)).forEach(t => sumar(t.socio_id, t.socio_nombre, t.sede));
  out.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  return { socios: out };
}

function contactoExtra(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esDeRecepcionConSede(usuario)) falla('prohibido');
  const idMarca = texto(req.id_marca);
  const marca = { canal: texto(req.canal), resultado: texto(req.resultado), fecha: texto(req.fecha), detalle: texto(req.detalle) };
  if (!idMarca || CANALES_EXTRA.indexOf(marca.canal) < 0 || marca.resultado === 'ESPERANDO' || validarMarca(marca)) falla('datos_invalidos');
  const socio = texto(req.socio_id);
  if (deps.repo.leer('registro').some(r => r.id_marca === idMarca)) return {};
  const hoy = deps.hoy();
  const tareas = deps.repo.leer('tareas');
  // ¿ya estaba en mi lista de hoy? entonces se cierra esa tarea (la marca de siempre)
  const pendiente = tareas.filter(t => t.asignado_dni === usuario.dni && t.estado === 'pendiente' && String(t.fecha) <= hoy && idDeSocio(t.socio_id) === socio
    && !esRecordatorio(t.tipo) && !seVerificaEnMove(t.tipo) && !esContactoExtra(t)).sort(ordenTareas)[0];
  if (pendiente) {
    marcar(Object.assign({}, req, { tarea_id: pendiente.id }), deps);
    return { cerro: pendiente.tipo, socio_nombre: pendiente.socio_nombre };
  }
  const planilla = deps.repo.leer('profe_planilla').find(f => f.socio_id === socio && (!usuario.sede || f.sede === usuario.sede));
  const suya = tareas.find(t => t.asignado_dni === usuario.dni && idDeSocio(t.socio_id) === socio);
  const origen = planilla || suya;
  if (!origen) falla('no_existe');
  const nombre = planilla ? planilla.nombre : suya.socio_nombre;
  const sede = planilla ? planilla.sede : suya.sede;
  const aviso = planillaDesdeTarjeta(deps, usuario, socio, marca);
  if (aviso) marca.detalle = (marca.detalle ? marca.detalle + ' · ' : '') + aviso;
  const ts = new Date(deps.ahora()).toISOString();
  const id = 'ce-' + idMarca;
  deps.repo.agregar('tareas', {
    id: id, fecha: hoy, sede: sede, socio_id: 'extra-' + socio, socio_nombre: nombre, profe: planilla ? planilla.profe_nombre : (suya.profe || ''),
    tipo: TIPO_CONTACTO_EXTRA, prioridad: '3', situacion: 'Contacto que hiciste por tu cuenta · ' + marca.resultado + (marca.fecha ? ' ' + marca.fecha.slice(8, 10) + '/' + marca.fecha.slice(5, 7) : ''),
    accion: 'Contacto extra ' + (marca.canal === 'LL' ? 'por llamada' : marca.canal === 'PR' ? 'en persona' : marca.canal === 'AU' ? 'con un audio' : 'por mensaje') + (marca.detalle ? ': ' + marca.detalle : ''),
    ultima_anotacion: '', asignado_dni: usuario.dni, pendiente_desde: hoy, estado: 'hecha', hecha_en: ts, intro: '',
  });
  deps.repo.agregar('registro', {
    segundos: '', adelantada: '', id_marca: idMarca, ts: ts, tarea_id: id, fecha_tarea: hoy, sede: sede, socio_id: socio,
    socio_nombre: nombre, tipo: TIPO_CONTACTO_EXTRA, dni: usuario.dni, canal: marca.canal, resultado: marca.resultado,
    fecha_resultado: marca.fecha, detalle: marca.detalle,
  });
  return { extra: true, socio_nombre: nombre };
}

// ---------- Coordinación ----------

const DIAS_ALERTA = 2;

// Sede que puede ver el usuario: la suya si coordina, la pedida si es admin.
// Una coordinación con «todas las sedes» (Emanuel, 04/12/2026: Belén tiene que ver los socios de todas las sedes en PulsoMOVE) ve y pide cualquier sede.
function sedePermitida(usuario, pedida, deps) {
  if (deps && !tieneRol(usuario, 'admin') && tieneRol(usuario, 'coordinador') && lectTodas(usuario, deps)) {
    const sede = pedida || usuario.sede;
    if (SEDES.indexOf(sede) < 0) falla('datos_invalidos');
    return sede;
  }
  if (tieneRol(usuario, 'admin')) {
    const sede = pedida || usuario.sede;   // sin sede pedida, la suya
    if (SEDES.indexOf(sede) < 0) falla('datos_invalidos');
    return sede;
  }
  if (!tieneRol(usuario, 'coordinador')) falla('prohibido');
  if (pedida && pedida !== usuario.sede) falla('prohibido');
  return usuario.sede;
}

function vistaSede(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const sede = sedePermitida(usuario, texto(req.sede), deps);
  const hoy = deps.hoy();
  const lunes = lunesDe(hoy);
  const equipo = usuarios.filter(u => u.sede === sede && esVerdad(u.activo) && tieneRol(u, 'recepcion'));
  // Lo online lo atiende una persona de otra sede: se ve con quien lo tiene, no en la sede del socio
  const deOtraSede = dni => usuarios.some(u => u.dni === dni && u.sede !== sede);
  const todasLasTareas = deps.repo.leer('tareas').filter(t => !esRecordatorio(t.tipo)
    && (equipo.some(u => u.dni === t.asignado_dni) || (t.sede === sede && !deOtraSede(t.asignado_dni))));
  // Lo que espera a MOVE se cuenta aparte: la persona no puede cerrarlo, así que no suma a sus pendientes ni a las alertas
  const esperas = esperasActivas(deps.repo.leer('registro'), hoy);
  const tareas = todasLasTareas.filter(t => !esperaAMove(t) && !enEspera(t, esperas));
  const nombre = dni => (usuarios.find(u => u.dni === dni) || {}).nombre || '';
  const ve = veUso(usuario);
  const filasUso = ve ? deps.repo.leer('uso').filter(f => f.fecha === hoy) : [];
  const registro = ve ? deps.repo.leer('registro') : [];
  const diaSemana = new Date(hoy + 'T12:00:00Z').getUTCDay();
  // Quién hace hoy el turno de quién (Emanuel, 28/12/2026): quien cubre toma también el horario de la otra persona
  const cubiertasHoy = coberturasRecepcion(usuarios, recepcionCubierta(deps)).filter(c => hoy >= c.desde && hoy <= c.hasta && c.dias[diaSemana]);
  const pila = u => String(u.nombre).split(' ')[0];
  const personas = equipo.map(u => {
    const suyas = tareas.filter(t => t.asignado_dni === u.dni);
    const ausente = cubiertasHoy.find(c => c.titular.dni === u.dni);
    const cubre = cubiertasHoy.filter(c => c.dias[diaSemana].dni === u.dni).map(c => c.titular);
    const hechas = suyas.filter(t => t.estado === 'hecha').map(t => fechaArgentina(t.hecha_en));
    const turnos = [u].concat(cubre);
    const minutos = (campo, elegir) => { const m = turnos.map(x => aMinutoDelDia(x[campo])).filter(x => x != null); return m.length ? elegir(...m) : null; };
    const inicio = minutos('hora_inicio', Math.min), fin = minutos('hora_fin', Math.max);
    const enVivo = !ve ? {} : (() => {
      const ahora = minutoAhora(deps);
      const uso = usoDelDia(filasUso.filter(f => f.dni === u.dni), marcasDeTrabajo(registro, u.dni).filter(r => fechaArgentina(r.ts) === hoy), inicio, fin, ahora);
      const pendientes = suyas.filter(t => t.estado === 'pendiente' && String(t.fecha) <= hoy).length;
      const estado = ausente ? { color: 'gris', texto: 'No está: hoy la cubre ' + pila(ausente.dias[diaSemana]) }
        : estadoEnVivo({ uso: uso, inicio: inicio, fin: fin, ahora: ahora, pendientes: pendientes, habil: diaSemana >= 1 && diaSemana <= 5 });
      return { en_vivo: estado, uso_hoy: uso };
    })();
    return {
      ...enVivo,
      cubre_a: cubre.map(pila),
      dni: u.dni, nombre: u.nombre, sede: u.sede, turno: u.turno,
      hechas_hoy: hechas.filter(f => f === hoy).length,
      meta: ausente ? 0 : metaDe(u, tareas, hoy),
      // "Pendientes" contaba también lo de los próximos días y daba más de 200: ahora va separado (Emanuel, 09/11/2026)
      pendientes_hoy: suyas.filter(t => t.estado === 'pendiente' && String(t.fecha) <= hoy).length,
      atrasadas: suyas.filter(t => t.estado === 'pendiente' && String(t.fecha) < hoy).length,
      proximos_dias: suyas.filter(t => t.estado === 'pendiente' && String(t.fecha) > hoy).length,
      hechas_semana: hechas.filter(f => f >= lunes && f <= hoy).length,
      esperan_move: todasLasTareas.filter(t => t.asignado_dni === u.dni && esperaAMove(t)).length,
      en_espera: todasLasTareas.filter(t => t.asignado_dni === u.dni && enEspera(t, esperas)).length,
    };
  });
  const alertas = tareas.filter(t => t.estado === 'pendiente')
    .map(t => Object.assign(conDias(t, hoy), { asignado_nombre: nombre(t.asignado_dni) }))
    .filter(t => t.dias_pendiente >= DIAS_ALERTA)
    .sort((a, b) => b.dias_pendiente - a.dias_pendiente || ordenTareas(a, b));
  const garantias = deps.repo.leer('garantia').filter(g => g.sede === sede && g.estado === 'pendiente');
  const hoyVentas = deps.repo.leer('ventas_largas').filter(v => v.sede === sede && v.estado === 'pedida');
  const pedidosSinResponder = Object.keys(hoyVentas.reduce((o, v) => { o[v.responde_dni] = 1; return o; }, {})).map(dni => Object.assign({ nombre: nombre(dni) }, resumenVentasPendientes(hoyVentas.filter(v => v.responde_dni === dni), hoy)))
    .sort((a, b) => b.dias - a.dias);
  // A quién se le puede pasar una tarea: todo el equipo activo, primero la gente de la sede
  const destinos = usuarios.filter(u => esVerdad(u.activo) && (tieneRol(u, 'recepcion') || tieneRol(u, 'coordinador') || tieneRol(u, 'admin')))
    .map(u => ({ dni: u.dni, nombre: u.nombre, sede: u.sede }))
    .sort((a, b) => (a.sede === sede ? 0 : 1) - (b.sede === sede ? 0 : 1) || String(a.sede).localeCompare(String(b.sede)) || String(a.nombre).localeCompare(String(b.nombre)));
  return { hoy: hoy, sede: sede, personas: personas, destinos: destinos, pedidos_sin_responder: pedidosSinResponder, alertas: alertas, garantias: garantias, beneficios: beneficiosParaAutorizar(usuario, deps), stock: ultimoStock(usuario, sede, deps), ventas: ventasDeSede(usuario, sede, deps), ve_montos: tieneRol(usuario, 'admin'), ventas_largas: ventasLargasDeSede(usuario, usuarios, sede, deps) };
}

// Lista de una persona tal como la ve ella, con lo que marcó en cada tarea. Admin: cualquiera; coordinador: su sede.
function tareasDe(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin') && !tieneRol(usuario, 'coordinador')) falla('prohibido');
  const u = usuarios.find(x => x.dni === normalizarDni(req.dni));
  if (!u) falla('no_existe');
  if (!tieneRol(usuario, 'admin')) sedePermitida(usuario, u.sede, deps);
  const hoy = deps.hoy();
  const marcas = {};
  deps.repo.leer('registro').forEach(r => { marcas[r.tarea_id] = { canal: r.canal, resultado: r.resultado, fecha: r.fecha_resultado, detalle: r.detalle, ts: r.ts, segundos: r.segundos, adelantada: r.adelantada }; });
  const tareas = deps.repo.leer('tareas')
    .filter(t => t.asignado_dni === u.dni && (t.estado === 'pendiente' || (t.estado === 'hecha' && fechaArgentina(t.hecha_en) === hoy)))
    .sort(ordenTareas)
    .map(t => Object.assign(conDias(t, hoy), marcas[t.id] ? { marca: marcas[t.id] } : {}));
  return { hoy: hoy, nombre: u.nombre, turno: u.turno, sede: u.sede, tareas: tareas };
}

function reasignar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const tareas = deps.repo.leer('tareas');
  const t = tareas.find(x => x.id === texto(req.tarea_id));
  if (!t) falla('no_existe');
  sedePermitida(usuario, t.sede, deps);
  const destino = usuarios.find(u => u.dni === normalizarDni(req.dni));
  // Se puede pasar a cualquier persona del equipo, de la sede que sea (Emanuel, 19/11/2026)
  if (!destino || !esVerdad(destino.activo) || !(tieneRol(destino, 'recepcion') || tieneRol(destino, 'coordinador') || tieneRol(destino, 'admin'))) falla('datos_invalidos');
  t.asignado_dni = destino.dni;
  t.pasada = deps.hoy();      // pasada a mano: la regla automática ya no la mueve
  deps.repo.escribir('tareas', tareas);
  return {};
}

function garantiaCrear(req, deps) {
  const { usuario } = sesion(req, deps);
  const motivo = texto(req.motivo);
  if (!motivo || !texto(req.socio_nombre)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  const id = 'G-' + deps.aleatorio(6);
  deps.repo.agregar('garantia', {
    id: id, ts: ts, sede: usuario.sede, socio_id: texto(req.socio_id), socio_nombre: texto(req.socio_nombre),
    profe: texto(req.profe), motivo: motivo, registra_dni: usuario.dni, estado: 'pendiente',
    decide_dni: '', comentario: '', decidido_en: '',
  });
  return { id: id };
}

function garantiaDecidir(req, deps) {
  const { usuario } = sesion(req, deps);
  const estado = texto(req.estado);
  const garantias = deps.repo.leer('garantia');
  const g = garantias.find(x => x.id === texto(req.id));
  if (!g) falla('no_existe');
  sedePermitida(usuario, g.sede, deps);
  if (estado !== 'aprobada' && estado !== 'rechazada') falla('datos_invalidos');
  g.estado = estado;
  g.decide_dni = usuario.dni;
  g.comentario = texto(req.comentario);
  g.decidido_en = new Date(deps.ahora()).toISOString();
  deps.repo.escribir('garantia', garantias);
  return {};
}

function stockValido(lista) {
  return Array.isArray(lista) && lista.length > 0 && lista.every(x => x && texto(x.producto) && /^\d{1,5}$/.test(String(x.cantidad)));
}

function guardarStock(t, lista, usuario, ts, deps) {
  if (String(t.tipo).indexOf('Controlar stock') !== 0) return;
  lista.forEach(x => deps.repo.agregar('stock', { ts: ts, fecha: fechaArgentina(ts), sede: t.sede, dni: usuario.dni, nombre: usuario.nombre, producto: texto(x.producto), cantidad: String(x.cantidad) }));
}

// ---------- Ventas: salen de las cajas de MOVE, una fila por día, sede y persona que abrió la caja ----------

const CAMPOS_PLATA_RENDIMIENTO = ['cobros_plan_monto', 'mostrador_monto'];
const CAMPOS_PLATA_VENTAS = ['planes_monto', 'mostrador_monto', 'efectivo', 'transferencia', 'mercadopago', 'otros_medios'];
const DIAS_VENTAS_SEDE = 70;

function cargarVentas(req, deps) {
  exigirClave(req, deps);
  const desde = texto(req.desde);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !Array.isArray(req.filas) || req.filas.some(f => !f || String(f.fecha) < desde)) falla('datos_invalidos');
  const quedan = deps.repo.leer('ventas').filter(f => String(f.fecha) < desde);
  deps.repo.escribir('ventas', quedan.concat(req.filas));
  return { filas: req.filas.length };
}

function ventasDeSede(usuario, sede, deps) {
  if (!tieneRol(usuario, 'admin') && !tieneRol(usuario, 'coordinador')) return [];
  const desde = sumarDias(deps.hoy(), -DIAS_VENTAS_SEDE);
  const filas = deps.repo.leer('ventas').filter(f => f.sede === sede && String(f.fecha) >= desde);
  // La plata, solo administración; una responsable de sede ve cantidades (Emanuel, 30/12/2026)
  return tieneRol(usuario, 'admin') ? filas : filas.map(sinPlata);
}

function sinPlata(f) {
  const o = Object.assign({}, f);
  CAMPOS_PLATA_VENTAS.forEach(k => { delete o[k]; });
  return o;
}

// Cada recepcionista ve lo que vendió, sin plata: la plata queda para coordinación (Emanuel, 04 y 05/11/2026)
function ventasDePersona(dni, mes, coordina, filas) {
  return filas.filter(f => f.dni === dni && String(f.fecha).indexOf(mes) === 0 && String(f.fecha) >= INICIO_VENTAS).map(f => {
    const o = Object.assign({}, f);
    if (!coordina) CAMPOS_PLATA_VENTAS.forEach(k => { delete o[k]; });
    return o;
  });
}

// ---------- Planes de 3 meses o más: la venta es de quien vendió, aunque otro haya cobrado (Emanuel, 05/11/2026) ----------
// Si nadie dice nada, queda para quien cobró. Quien cobró se la da a otro, o el otro la pide; el otro lado acepta o rechaza.
// Si quien cobró rechaza un pedido, deciden Lucía y Emanuel. Cambia a quién se le cuenta la venta, nunca la caja.

const DIAS_PARA_REASIGNAR = 7;

// Desde cuándo se puede reclamar una venta: los últimos 7 días, pero nunca antes del arranque de cero,
// porque una venta anterior no cuenta en las estadísticas de nadie (Emanuel, 09/11/2026).
function desdeReasignar(deps) {
  const d = sumarDias(deps.hoy(), -DIAS_PARA_REASIGNAR);
  return d > INICIO_REAL ? d : INICIO_REAL;
}

function cargarVentasLargas(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas) || req.filas.some(f => !f || !texto(f.id) || !/^\d{4}-\d{2}-\d{2}$/.test(texto(f.fecha)))) falla('datos_invalidos');
  const vienen = {};
  req.filas.forEach(f => { vienen[texto(f.id)] = true; });
  // Lo que ya no es una venta larga (por ejemplo, una cuota 2) se saca si nadie tocó todavía esa venta
  const desde = texto(req.desde);
  const filas = deps.repo.leer('ventas_largas').filter(f => !desde || !req.filas.length || f.estado !== 'cobro' || f.fecha < desde || vienen[f.id]);
  const ya = {};
  filas.forEach(f => { ya[f.id] = f; });
  let nuevas = 0;
  req.filas.forEach(f => {
    const v = ya[texto(f.id)];
    if (v) {
      if (!v.sugerido_dni) v.sugerido_dni = texto(f.sugerido_dni);
      if (v.estado === 'cobro' && texto(f.tipo)) v.tipo = texto(f.tipo);   // si cambia la regla de "nuevo", se corrige lo que nadie tocó
      return;
    }
    nuevas++;
    filas.push({ id: texto(f.id), fecha: texto(f.fecha), sede: texto(f.sede), dni_cobro: texto(f.dni_cobro), nombre_cobro: texto(f.nombre_cobro), socio_id: texto(f.socio_id), socio_nombre: texto(f.socio_nombre), largo: texto(f.largo), plan: texto(f.plan), tipo: texto(f.tipo), sugerido_dni: texto(f.sugerido_dni), estado: 'cobro', pide_dni: '', responde_dni: '', hacia_dni: '', dni_vendio: '', ts_pedido: '', ts_decidido: '', decide_dni: '' });
  });
  deps.repo.escribir('ventas_largas', filas);
  return { nuevas: nuevas };
}

function ventaLargaBuscar(filas, id) {
  const v = filas.find(f => f.id === texto(id));
  if (!v) falla('no_existe');
  return v;
}

// Quien cobró se la da a otra persona de la sede, o alguien de la sede la pide
function ventaLargaPedir(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!tieneRol(usuario, 'recepcion')) falla('prohibido');
  const filas = deps.repo.leer('ventas_largas');
  const v = ventaLargaBuscar(filas, req.id);
  if (v.estado !== 'cobro' || v.sede !== usuario.sede || String(v.fecha) < desdeReasignar(deps)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  if (usuario.dni === v.dni_cobro) {
    const otro = usuarios.find(u => u.dni === normalizarDni(req.dni) && esVerdad(u.activo) && tieneRol(u, 'recepcion') && u.sede === v.sede && u.dni !== usuario.dni);
    if (!otro) falla('datos_invalidos');
    Object.assign(v, { estado: 'pedida', pide_dni: usuario.dni, responde_dni: otro.dni, hacia_dni: otro.dni, ts_pedido: ts });
  } else {
    // Si cobró alguien que no usa la app, no hay a quién preguntarle: deciden Lucía y Emanuel
    Object.assign(v, { estado: v.dni_cobro ? 'pedida' : 'disputa', pide_dni: usuario.dni, responde_dni: v.dni_cobro, hacia_dni: usuario.dni, ts_pedido: ts });
  }
  deps.repo.escribir('ventas_largas', filas);
  return {};
}

// Quien cobró dice que la venta fue suya: queda confirmada y deja de aparecer para todas (Emanuel, 16/11/2026)
function ventaLargaConfirmar(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!tieneRol(usuario, 'recepcion')) falla('prohibido');
  const filas = deps.repo.leer('ventas_largas');
  const v = ventaLargaBuscar(filas, req.id);
  if (v.estado !== 'cobro' || v.dni_cobro !== usuario.dni || v.sede !== usuario.sede) falla('datos_invalidos');
  Object.assign(v, { estado: 'confirmada', dni_vendio: usuario.dni, ts_decidido: new Date(deps.ahora()).toISOString(), decide_dni: usuario.dni });
  deps.repo.escribir('ventas_largas', filas);
  return {};
}

function ventaLargaResponder(req, deps) {
  const { usuario } = sesion(req, deps);
  const filas = deps.repo.leer('ventas_largas');
  const v = ventaLargaBuscar(filas, req.id);
  if (v.estado !== 'pedida' || v.responde_dni !== usuario.dni) falla('prohibido');
  const ts = new Date(deps.ahora()).toISOString();
  if (req.acepta === true) Object.assign(v, { estado: 'asignada', dni_vendio: v.hacia_dni, ts_decidido: ts, decide_dni: usuario.dni });
  else if (v.pide_dni === v.dni_cobro) Object.assign(v, { estado: 'cobro', pide_dni: '', responde_dni: '', hacia_dni: '', ts_pedido: '' });
  else Object.assign(v, { estado: 'disputa', ts_decidido: '' });
  deps.repo.escribir('ventas_largas', filas);
  return {};
}

function ventaLargaDecidir(req, deps) {
  const { usuario } = exigirAdmin(req, deps);
  const filas = deps.repo.leer('ventas_largas');
  const v = ventaLargaBuscar(filas, req.id);
  const dni = normalizarDni(req.dni);
  if (v.estado !== 'disputa' || (dni !== v.hacia_dni && dni !== v.dni_cobro)) falla('datos_invalidos');
  Object.assign(v, { estado: dni === v.dni_cobro ? 'confirmada' : 'asignada', dni_vendio: dni, ts_decidido: new Date(deps.ahora()).toISOString(), decide_dni: usuario.dni });
  deps.repo.escribir('ventas_largas', filas);
  return {};
}

// La venta suma a quien vendió y se le saca a quien solo cobró
// Los planes de 3 meses se cuentan de las propias filas de ventas_largas (no del cálculo del día, que puede ir atrasado):
// cada plan es de quien cobró, salvo que otra persona lo haya reclamado y se le haya asignado (Emanuel, 18/11/2026).
function largosDeFilas(dni, mes, filas) {
  const delMes = filas.filter(v => String(v.fecha).indexOf(mes) === 0 && String(v.fecha) >= INICIO_VENTAS && v.largo !== 'no');
  if (!delMes.length) return null;
  return delMes.filter(v => (v.estado === 'asignada' ? v.dni_vendio : v.dni_cobro) === dni).length;
}

function ajustarVentasLargas(valores, dni, mes, filas) {
  const propios = largosDeFilas(dni, mes, filas);
  filas.filter(v => v.estado === 'asignada' && v.dni_vendio !== v.dni_cobro && String(v.fecha).indexOf(mes) === 0 && String(v.fecha) >= INICIO_VENTAS).forEach(v => {
    const signo = dni === v.dni_vendio ? 1 : dni === v.dni_cobro ? -1 : 0;
    if (!signo) return;
    const clave = v.tipo === 'nuevo' ? 'nuevos' : 'renovaciones';
    // 'no' es el ingreso de un socio nuevo con un plan corto: mueve los nuevos, no los planes largos.
    // Las filas de antes del 09/11/2026 no tienen el campo y son todas de 3 meses o más.
    if (v.largo !== 'no') valores.planes_largos = Math.max(0, (Number(valores.planes_largos) || 0) + signo);
    valores[clave] = Math.max(0, (Number(valores[clave]) || 0) + signo);
  });
  if (propios !== null) valores.planes_largos = propios;
  return valores;
}

// Resumen de ventas que esperan una confirmación: cuántas son, de qué tipo, desde cuándo y hace cuántos días.
// Es lo que explica por qué "todavía no se actualizaron mis ventas": se suman cuando quien debe responder las confirma (Rubén, 14/11/2026).
function resumenVentasPendientes(filas, hoy) {
  if (!filas.length) return null;
  const dia = v => String(v.ts_pedido || v.fecha).slice(0, 10);
  const desde = filas.map(dia).sort()[0];
  return {
    total: filas.length,
    nuevos: filas.filter(v => v.tipo === 'nuevo').length,
    largos: filas.filter(v => v.largo !== 'no').length,
    desde: desde,
    dias: Math.max(0, Math.round((Date.parse(hoy + 'T12:00:00Z') - Date.parse(desde + 'T12:00:00Z')) / 86400000)),
  };
}

function ventasLargasDe(usuario, usuarios, deps) {
  if (!tieneRol(usuario, 'recepcion')) return null;
  const hoy = deps.hoy(), desde = desdeReasignar(deps);
  const nombre = dni => (usuarios.find(u => u.dni === dni) || {}).nombre || '';
  const ver = v => ({ id: v.id, estado: v.estado, fecha: v.fecha, socio_nombre: v.socio_nombre, plan: v.plan, nombre_cobro: v.nombre_cobro, sugerido_dni: v.sugerido_dni === usuario.dni ? '' : v.sugerido_dni, sugerido: v.sugerido_dni === usuario.dni ? '' : nombre(v.sugerido_dni), pide: nombre(v.pide_dni), cobro_pide: v.pide_dni === v.dni_cobro, responde: nombre(v.responde_dni), te_sugiere: v.sugerido_dni === usuario.dni });
  const filas = deps.repo.leer('ventas_largas').filter(v => v.sede === usuario.sede);
  const abierta = v => v.estado === 'cobro' && String(v.fecha) >= desde;
  const paraMi = filas.filter(v => v.estado === 'pedida' && v.responde_dni === usuario.dni);
  const esperaMia = filas.filter(v => (v.estado === 'pedida' || v.estado === 'disputa') && v.pide_dni === usuario.dni);
  const quienes = esperaMia.map(v => (v.estado === 'pedida' ? nombre(v.responde_dni) : 'Lucía y Emanuel')).filter((x, i, a) => x && a.indexOf(x) === i);
  return {
    resumen_pedidos: resumenVentasPendientes(paraMi, hoy),
    resumen_espera: esperaMia.length ? Object.assign(resumenVentasPendientes(esperaMia, hoy), { de_quienes: quienes }) : null,
    pedidos: filas.filter(v => v.estado === 'pedida' && v.responde_dni === usuario.dni).map(ver),
    espera: filas.filter(v => (v.estado === 'pedida' || v.estado === 'disputa') && v.pide_dni === usuario.dni).map(ver),
    cobradas: filas.filter(v => abierta(v) && v.dni_cobro === usuario.dni).map(ver),
    de_la_sede: filas.filter(v => abierta(v) && v.dni_cobro !== usuario.dni).map(ver),
    companeros: usuarios.filter(u => u.sede === usuario.sede && u.dni !== usuario.dni && esVerdad(u.activo) && tieneRol(u, 'recepcion')).map(u => ({ dni: u.dni, nombre: u.nombre })),
  };
}

// Lo que se le acreditó a cada recepcionista en el mes, con nombre y apellido del socio y en qué está (Emanuel, 10/12/2026):
// socios nuevos y planes de 3 meses o más. Sale de las mismas filas que suman a «Mi mes»; lo que espera confirmación se marca aparte.
function ventasAcreditadasDe(dni, mes, filas, usuarios) {
  const nombre = d => (usuarios.find(u => u.dni === d) || {}).nombre || '';
  const out = { nuevos: [], largos: [] };
  filas.filter(v => String(v.fecha).indexOf(mes) === 0 && String(v.fecha) >= INICIO_VENTAS).forEach(v => {
    const dueno = v.estado === 'asignada' ? v.dni_vendio : v.dni_cobro;
    let e = null;
    if (dueno === dni) {
      if (v.estado === 'pedida') e = { cuenta: true, espera: true, texto: 'esperando confirmación · la pidió ' + (nombre(v.pide_dni) || 'otra persona') };
      else if (v.estado === 'disputa') e = { cuenta: true, espera: true, texto: 'en disputa · decide coordinación' };
      else e = { cuenta: true, espera: false, texto: 'acreditada' };
    } else if ((v.estado === 'pedida' || v.estado === 'disputa') && v.pide_dni === dni) {
      e = { cuenta: false, espera: true, texto: v.estado === 'pedida' ? 'esperando confirmación de ' + (nombre(v.responde_dni) || 'quien cobró') : 'esperando confirmación · decide coordinación' };
    } else if (v.estado === 'asignada' && v.dni_cobro === dni) {
      e = { cuenta: false, espera: false, texto: 'se acreditó a ' + (nombre(v.dni_vendio) || 'otra persona') };
    }
    if (!e) return;
    const fila = { fecha: v.fecha, socio: v.socio_nombre, plan: v.plan, cuenta: e.cuenta, espera: e.espera, estado: e.texto };
    if (v.tipo === 'nuevo') out.nuevos.push(fila);
    if (v.largo !== 'no') out.largos.push(fila);
  });
  const orden = (a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(a.socio).localeCompare(String(b.socio));
  out.nuevos.sort(orden); out.largos.sort(orden);
  return out;
}

function ventasLargasDeSede(usuario, usuarios, sede, deps) {
  if (!tieneRol(usuario, 'admin') && !tieneRol(usuario, 'coordinador')) return [];
  const nombre = dni => (usuarios.find(u => u.dni === dni) || {}).nombre || '';
  const desde = sumarDias(deps.hoy(), -DIAS_VENTAS_SEDE);
  return deps.repo.leer('ventas_largas').filter(v => v.sede === sede && String(v.fecha) >= desde && v.estado !== 'cobro').map(v => Object.assign({}, v, { nombre_vendio: nombre(v.dni_vendio), nombre_hacia: nombre(v.hacia_dni), nombre_responde: nombre(v.responde_dni) }));
}

// El último conteo de cada producto en cada sede
function ultimoStock(usuario, sede, deps) {
  const ve = tieneRol(usuario, 'admin') ? () => true : (tieneRol(usuario, 'coordinador') ? f => f.sede === sede : () => false);
  const ultimo = {};
  deps.repo.leer('stock').filter(ve).forEach(f => { const k = f.sede + '|' + f.producto; if (!ultimo[k] || String(f.ts) >= String(ultimo[k].ts)) ultimo[k] = f; });
  return Object.keys(ultimo).sort().map(k => ultimo[k]);
}

// Lo que eligió el socio le llega a quien autoriza, junto con el reconocimiento
function anotarEleccion(t, marca, deps) {
  if (String(t.tipo).indexOf('Felicitar') !== 0 || marca.resultado.indexOf('ELIGIÓ') !== 0) return;
  const filas = deps.repo.leer('beneficios');
  const b = filas.filter(x => x.tipo === 'constancia' && String(x.id).indexOf(t.socio_id + '-') === 0 && (x.estado === 'pendiente' || x.estado === 'aprobada')).pop();
  if (!b) return;
  b.detalle = texto(b.detalle) + ' · ' + (marca.resultado === 'ELIGIÓ RECOVERY' ? 'Eligió pack recovery' : 'Eligió producto') + (marca.detalle ? ': ' + marca.detalle : '');
  deps.repo.escribir('beneficios', filas);
}

// ---------- Reconocimientos a socios: los registra recepción, los autorizan Lucía y Emanuel ----------

const ESTADOS_BENEFICIO = ['aprobada', 'rechazada', 'aplicada'];
const DIAS_VER_BENEFICIOS = 60;

// Nombre y apellido: sin eso no se puede encontrar a la persona para el cupón
function nombreCompleto(s) {
  return texto(s).split(/\s+/).filter(Boolean).length >= 2;
}

function beneficioCrear(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!nombreCompleto(req.socio_nombre) || !nombreCompleto(req.nuevo_socio) || texto(req.socio_nombre).toLowerCase() === texto(req.nuevo_socio).toLowerCase()) falla('datos_invalidos');
  const id = 'B-' + deps.aleatorio(6);
  deps.repo.agregar('beneficios', {
    id: id, ts: new Date(deps.ahora()).toISOString(), tipo: 'referido', sede: usuario.sede, socio_nombre: texto(req.socio_nombre), nuevo_socio: texto(req.nuevo_socio),
    detalle: texto(req.detalle), registra_dni: usuario.dni, estado: 'pendiente', decide_dni: '', comentario: '', decidido_en: '',
  });
  return { id: id };
}

function beneficioDecidir(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin')) falla('prohibido');
  const estado = texto(req.estado);
  if (ESTADOS_BENEFICIO.indexOf(estado) < 0) falla('datos_invalidos');
  const filas = deps.repo.leer('beneficios');
  const b = filas.find(x => x.id === texto(req.id));
  if (!b) falla('no_existe');
  b.estado = estado;
  b.decide_dni = usuario.dni;
  b.comentario = texto(req.comentario);
  b.decidido_en = new Date(deps.ahora()).toISOString();
  deps.repo.escribir('beneficios', filas);
  return {};
}

function cargarBeneficios(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const ya = {};
  deps.repo.leer('beneficios').forEach(b => { ya[b.id] = true; });
  let n = 0;
  req.filas.forEach(f => {
    if (!texto(f.id) || ya[f.id]) return;
    ya[f.id] = true;
    n++;
    deps.repo.agregar('beneficios', {
      id: texto(f.id), ts: new Date(deps.ahora()).toISOString(), tipo: 'constancia', sede: texto(f.sede), socio_nombre: texto(f.socio_nombre), nuevo_socio: '',
      detalle: texto(f.detalle), registra_dni: '', estado: 'pendiente', decide_dni: '', comentario: '', decidido_en: '',
    });
  });
  return { nuevos: n };
}

// Autorización en tanda cuando la ordena quien autoriza y la ejecuta la PC (Emanuel, 08/12/2026). Solo lo que sigue pendiente.
function beneficiosAutorizar(req, deps) {
  exigirClave(req, deps);
  const ids = Array.isArray(req.ids) ? req.ids.map(texto).filter(Boolean) : [];
  const admin = deps.repo.leer('usuarios').find(u => u.dni === normalizarDni(req.por_dni) && esVerdad(u.activo) && tieneRol(u, 'admin'));
  if (!ids.length || !admin) falla('datos_invalidos');
  const filas = deps.repo.leer('beneficios');
  const ts = new Date(deps.ahora()).toISOString();
  let n = 0;
  filas.forEach(b => {
    if (ids.indexOf(b.id) < 0 || b.estado !== 'pendiente') return;
    b.estado = 'aprobada';
    b.decide_dni = admin.dni;
    b.decidido_en = ts;
    b.comentario = texto(req.comentario);
    n++;
  });
  if (n) deps.repo.escribir('beneficios', filas);
  return { autorizadas: n };
}

// Saca reconocimientos que quedaron sin efecto, por ejemplo los de antes de que arrancara la promo (Emanuel, 09/11/2026).
// Solo los que nadie decidió: uno ya autorizado o rechazado no se toca.
function beneficiosBorrar(req, deps) {
  exigirClave(req, deps);
  const ids = Array.isArray(req.ids) ? req.ids.map(texto).filter(Boolean) : [];
  if (!ids.length) falla('datos_invalidos');
  const filas = deps.repo.leer('beneficios');
  const quedan = filas.filter(b => !(ids.indexOf(b.id) >= 0 && b.estado === 'pendiente'));
  if (quedan.length !== filas.length) deps.repo.escribir('beneficios', quedan);
  return { borradas: filas.length - quedan.length };
}

// Una vez autorizado, hay que avisarle al socio que lo trajo (Emanuel, 01/12/2026). Le aparece primero a toda la recepción
// de la sede y se cierra para todas cuando una avisa, así el socio no recibe el mensaje dos veces.
const DIAS_AVISAR_BENEFICIO = 45;

function beneficioPorAvisar(b, ahora) {
  return (b.tipo === 'referido' || b.tipo === 'constancia') && (b.estado === 'aprobada' || b.estado === 'aplicada') && !b.avisado_en
    && String(b.decidido_en) >= new Date(ahora - DIAS_AVISAR_BENEFICIO * 86400000).toISOString();
}

function beneficiosParaAvisar(usuario, usuarios, deps) {
  if (!tieneRol(usuario, 'recepcion')) return [];
  const pendientes = deps.repo.leer('beneficios').filter(b => beneficioPorAvisar(b, deps.ahora()));
  if (!pendientes.length) return [];
  const p = puerta(deps, usuarios), tarjeta = tarjetasDeBeneficio(deps);
  return pendientes.filter(b => p.esMia(usuario, tarjeta(b)))
    .sort((x, y) => String(x.decidido_en).localeCompare(String(y.decidido_en)))
    .map(b => ({ id: b.id, socio_nombre: b.socio_nombre, nuevo_socio: b.nuevo_socio, sede: b.sede, tipo: b.tipo, autorizado: fechaArgentina(b.decidido_en) }));
}

function beneficioAvisado(req, deps) {
  const { usuario } = sesion(req, deps);
  const filas = deps.repo.leer('beneficios');
  const b = filas.find(x => x.id === texto(req.id));
  if (!b) falla('no_existe');
  if (!tieneRol(usuario, 'admin') && !(tieneRol(usuario, 'recepcion') && b.sede === usuario.sede)) falla('prohibido');
  if (b.avisado_en) return { ya: true };
  if ((b.tipo !== 'referido' && b.tipo !== 'constancia') || (b.estado !== 'aprobada' && b.estado !== 'aplicada')) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  b.avisado_dni = usuario.dni;
  b.avisado_en = ts;
  deps.repo.escribir('beneficios', filas);
  // cuenta como mensaje enviado de quien avisó
  deps.repo.agregar('actividad', { id: 'AC-' + deps.aleatorio(8), ts: ts, dni: usuario.dni, sede: usuario.sede, tipo: 'mensaje', nombre: b.socio_nombre,
    categoria: 'Información general', canal: 'MP', origen: '', interes: '', detalle: b.tipo === 'constancia' ? 'Aviso del premio a la constancia' : 'Aviso del beneficio por traer a ' + b.nuevo_socio });
  return { ya: false };
}

// ---------- Premio a la constancia: qué combo eligió cada socio y qué consumió (Emanuel, 09/12/2026) ----------
// Lo ven y lo anotan recepción de la sede y coordinación. El combo se elige una vez; después se tilda cada cosa que el socio retiró.
const COMBOS_CONSTANCIA = {
  relax: { nombre: 'RELAX', texto: 'Café + botas de presoterapia', precio: 'Gratis', items: ['cafe', 'botas'] },
  power: { nombre: 'POWER', texto: 'Bebida + alfajor o bombones', precio: '$7.600', items: ['bebida', 'alfajor', 'bombones'] },
  energy: { nombre: 'ENERGY', texto: 'Bebida + 1 barrita', precio: '$5.500', items: ['bebida', 'barrita'] },
};
const ITEMS_CONSTANCIA = { cafe: 'Café', botas: 'Botas de presoterapia', bebida: 'Bebida', alfajor: 'Alfajor', bombones: 'Bombones', barrita: 'Barrita', suplemento: 'Suplemento (15% off)' };

function consumoDe(b) {
  try { const x = JSON.parse(b.consumo || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; }
}

function exigirRecepcionDeLaSede(usuario, b, deps) {
  if (!(veTodasLasSedes(usuario, deps) || ((tieneRol(usuario, 'recepcion') || tieneRol(usuario, 'coordinador')) && b.sede === usuario.sede))) falla('prohibido');
}

function beneficiosCombosVer(req, deps) {
  const { usuario } = sesion(req, deps);
  const ve = veTodasLasSedes(usuario, deps);
  if (!ve && !tieneRol(usuario, 'recepcion') && !tieneRol(usuario, 'coordinador')) falla('prohibido');
  const sedes = ve ? SEDES : [usuario.sede];
  const sede = ve && SEDES.indexOf(texto(req.sede)) >= 0 ? texto(req.sede) : (SEDES.indexOf(usuario.sede) >= 0 ? usuario.sede : SEDES[0]);
  const items = deps.repo.leer('beneficios').filter(b => b.tipo === 'constancia' && b.sede === sede && (b.estado === 'aprobada' || b.estado === 'aplicada'))
    .map(b => ({ id: b.id, socio_nombre: b.socio_nombre, detalle: b.detalle, autorizado: fechaArgentina(b.decidido_en), avisado: !!b.avisado_en, combo: b.combo || '', consumo: consumoDe(b) }))
    .sort((x, y) => String(x.socio_nombre).localeCompare(String(y.socio_nombre)));
  return { sede: sede, sedes: sedes, items: items, combos: COMBOS_CONSTANCIA, cosas: ITEMS_CONSTANCIA };
}

function beneficioBuscarConstancia(req, deps) {
  const { usuario } = sesion(req, deps);
  const filas = deps.repo.leer('beneficios');
  const i = filas.findIndex(x => x.id === texto(req.id));
  if (i < 0) falla('no_existe');
  const b = filas[i];
  if (b.tipo !== 'constancia' || (b.estado !== 'aprobada' && b.estado !== 'aplicada')) falla('datos_invalidos');
  exigirRecepcionDeLaSede(usuario, b, deps);
  return { usuario: usuario, filas: filas, i: i, b: b };
}

function beneficioCombo(req, deps) {
  const { usuario, i, b } = beneficioBuscarConstancia(req, deps);
  const combo = texto(req.combo);
  if (combo && !COMBOS_CONSTANCIA[combo]) falla('datos_invalidos');
  if (combo !== (b.combo || '') && consumoDe(b).some(c => c.item !== 'suplemento')) falla('datos_invalidos');   // con algo ya retirado no se cambia de combo
  b.combo = combo;
  deps.repo.actualizar('beneficios', i, b);
  return beneficiosCombosVer({ token: req.token, sede: b.sede }, deps);
}

// hecho=true anota que lo retiró (quién y cuándo); hecho=false lo quita por si se tildó de más
function beneficioConsumo(req, deps) {
  const { usuario, i, b } = beneficioBuscarConstancia(req, deps);
  const item = texto(req.item);
  const combo = COMBOS_CONSTANCIA[b.combo];
  if (!ITEMS_CONSTANCIA[item] || !(item === 'suplemento' || (combo && combo.items.indexOf(item) >= 0))) falla('datos_invalidos');
  const sin = consumoDe(b).filter(c => c.item !== item);
  const hecho = esVerdad(req.hecho);
  if (hecho) {
    // alfajor y bombones son «uno u otro»
    if (item === 'alfajor' && sin.some(c => c.item === 'bombones')) falla('datos_invalidos');
    if (item === 'bombones' && sin.some(c => c.item === 'alfajor')) falla('datos_invalidos');
    sin.push({ item: item, ts: new Date(deps.ahora()).toISOString(), dni: usuario.dni, nombre: usuario.nombre });
  }
  b.consumo = JSON.stringify(sin);
  deps.repo.actualizar('beneficios', i, b);
  return beneficiosCombosVer({ token: req.token, sede: b.sede }, deps);
}

function beneficiosParaAutorizar(usuario, deps) {
  if (!tieneRol(usuario, 'admin')) return [];
  const desde = new Date(deps.ahora() - DIAS_VER_BENEFICIOS * 86400000).toISOString();
  return deps.repo.leer('beneficios').filter(b => b.estado === 'pendiente' || b.estado === 'aprobada' || String(b.ts) >= desde).filter(b => b.estado === 'pendiente' || b.estado === 'aprobada');
}

// ---------- Pipeline (con clave) ----------

const SEDES = ['bariloche', 'bolson', 'puelo'];
const TURNOS = ['manana', 'tarde'];

// La tarea sigue al socio (Emanuel, 17/12/2026): se corregía la sede o se cambiaba de profe en MOVE (p. ej. pasa a readaptación) y la
// tarea seguía como el día que se creó. Manda la ficha de MOVE (hoja `socios_move`, la sube la PC cada día). La sede la dice el profe:
// los socios nuevos quedan con la sucursal mal en la ficha. No cuenta un profe admin (atiende de todas) ni quien es online.
// «Entrena en otra sede» vive a propósito en la sede donde viene; «Revisar/Asignarle profesor» hablan justamente del profe.
const sinAcentos = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
function fichasDeMove(filas, usuarios) {
  const m = {}, sedeDelProfe = {};
  usuarios.filter(u => esVerdad(u.activo) && tieneRol(u, 'profe') && !tieneRol(u, 'admin')).forEach(u => { sedeDelProfe[sinAcentos(u.nombre)] = u.sede; });
  filas.forEach(f => {
    let extra = {};
    try { extra = JSON.parse(f.datos || '{}'); } catch (e) {}
    const profe = ((extra.professorName || '') + ' ' + (extra.professorLastName || '')).trim();
    m[String(f.socio_id)] = { sede: SEDES.indexOf(f.sede) >= 0 ? sedeDelProfe[sinAcentos(profe)] || f.sede : '', profe: profe };
  });
  return m;
}
function fichaDe(t, fichas) {
  const m = String(t.socio_id).match(/^(?:[a-z]+-)?(\d+)$/);
  // «Cambiar profesor» avisa que MOVE tiene mal al profe: si siguiera a la ficha volvería a la sede y al profe viejos
  return (m && !/^(Entrena en otra sede|Cambiar profesor)/.test(String(t.tipo)) && fichas[m[1]]) || null;
}
function sedeSegunMove(t, fichas) {
  const f = fichaDe(t, fichas);
  return f && f.sede && f.sede !== t.sede ? f.sede : '';
}
// A nombre de quién se guarda una tarea (Puerta.js): la titular; las coberturas las mueve aplicarCoberturas, con su marca para volver.
const PUERTA_SIN_DATOS = { hoy: '2000-01-01', coberturas: () => [], ausencias: () => [], horarios: () => [], habitos: () => '' };
function recepcionPara(t, sede, usuarios, p) {
  const antes = usuarios.find(u => u.dni === t.asignado_dni);
  return (p || puertaDe(usuarios, PUERTA_SIN_DATOS)).duenoDe({ sede: sede, socio_id: t.socio_id, profe: t.profe, turno: (antes || {}).turno }).titular;
}
// Cambia profe y texto si MOVE muestra otro profe del equipo. Devuelve si la tarea era de hablar con el anterior.
function cambiarProfe(t, f, usuarios) {
  if (/^(Revisar profesor|Asignarle profesor)/.test(String(t.tipo))) return null;
  const u = f.profe && usuarios.find(x => esVerdad(x.activo) && tieneRol(x, 'profe') && sinAcentos(x.nombre) === sinAcentos(f.profe));
  const antes = String(t.profe || '').split(' (')[0].trim();
  // «Fulano (cubre a Mengano)»: si MOVE sigue diciendo Mengano, el reemplazo vale
  if (!u || sinAcentos(antes) === sinAcentos(u.nombre) || sinAcentos(t.profe).indexOf('(cubre a ' + sinAcentos(u.nombre)) >= 0) return null;
  const hablaba = !!antes && String(t.accion || '').indexOf(antes) >= 0;
  if (antes) ['accion', 'situacion', 'intro'].forEach(k => { if (t[k]) t[k] = String(t[k]).split(String(t.profe)).join(u.nombre).split(antes).join(u.nombre); });
  t.profe = u.nombre;
  return { hablaba: hablaba };
}
// Cambia las filas; devuelve cuántas tocó. Sin recepcionista activa en la sede nueva, la sede queda donde está.
function aplicarMove(tareas, fichas, usuarios, p) {
  let n = 0;
  tareas.forEach(t => {
    if (t.estado && t.estado !== 'pendiente') return;
    const f = fichaDe(t, fichas);
    if (!f) return;
    const profe = cambiarProfe(t, f, usuarios);
    const sede = sedeSegunMove(t, fichas);
    const quien = sede || (profe && profe.hablaba) ? recepcionPara(t, sede || t.sede, usuarios, p) : null;
    if (sede && quien) t.sede = sede;
    if (quien && quien.dni !== t.asignado_dni) { t.asignado_dni = quien.dni; t.cubre = ''; }
    if (profe || (sede && quien)) n++;
  });
  return n;
}

// GUARDIA DEL REPARTO (Emanuel, 21 y 30/12/2026: «no le aparezcan más tareas a recepcionistas que no corresponden»).
// Última puerta de toda tarea que sube la PC, sea cual sea el script que la creó. Una tarea pendiente solo puede tener a (1) la encargada
// online, si el socio es online; (2) una recepcionista ACTIVA de la sede. Con la puerta (Puerta.js) además: (3) las de hablar con el profe,
// la del turno de ese profe, salvo que el socio asista casi siempre en el otro; (4) las que la PC no supo a quién dar (`sin_dato`), a quien
// diga la puerta o a la de por defecto, y queda anotado para preguntarle a Emanuel.
// Respeta lo que se hizo a propósito: «cubre» (reemplazo por días), «mas-» (pedida de más) y «pasada» (movida a mano) en los puntos 3 y 4.
const PREFIJOS_ONLINE = ['eval', 'evalfalta', 'antiguo', 'baja', 'cumple'];
const TIPOS_DEL_PROFE = ['Coordinar', 'Revisar plan con el profe', 'Revisar profesor', 'Confirmar profesor', 'Confirmar si viene', 'Socio antiguo'];
function guardiaResponsable(tareas, usuarios, online, p, sinDato, dudas) {
  const ids = {};
  ((online && online.ids) || []).forEach(i => { ids[String(i)] = true; });
  const encargada = online && online.dni ? usuarios.find(u => u.dni === String(online.dni) && esVerdad(u.activo) && tieneRol(u, 'recepcion')) : null;
  const corregidas = [];
  if (!encargada) return corregidas;      // sin saber quién atiende lo online no se toca nada: lo online vive con alguien de otra sede
  tareas.forEach(t => {
    if (t.estado && t.estado !== 'pendiente') return;
    if (t.cubre || String(t.id || '').indexOf('mas-') === 0) return;
    const partes = String(t.socio_id).split('-');
    const esOnline = partes.length <= 2 && ids[partes[partes.length - 1]] && (partes.length === 1 || PREFIJOS_ONLINE.indexOf(partes[0]) >= 0 || partes[0] === partes[1]);
    const actual = usuarios.find(u => u.dni === t.asignado_dni);
    const valido = !!actual && esVerdad(actual.activo) && tieneRol(actual, 'recepcion')
      && (esOnline ? actual.dni === encargada.dni : (actual.sede === t.sede || (actual.dni === encargada.dni && ids[partes[partes.length - 1]])));
    let nuevo = null;
    if (esOnline) nuevo = valido ? null : encargada;
    else {
      const flojo = !!sinDato && sinDato[t.sede + '|' + t.socio_id] && !t.pasada;
      const delProfe = !!p && !!t.profe && !t.pasada && TIPOS_DEL_PROFE.some(x => String(t.tipo).indexOf(x) === 0);
      if (valido && !flojo && !delProfe) return;
      if (p) {
        const d = p.duenoDe({ sede: t.sede, socio_id: t.socio_id, profe: t.profe });
        // con un responsable válido y sin un dato que diga otra cosa, no se toca
        if (valido && !flojo && d.motivo !== 'profe' && d.motivo !== 'asistencia') return;
        if (valido && !flojo && d.u && d.u.dni === actual.dni) return;      // la está cubriendo
        nuevo = d.titular;
        if (d.duda && dudas && nuevo) dudas.push({ id: t.id, clase: t.tipo, sede: t.sede, socio_nombre: t.socio_nombre, dni: nuevo.dni });
      } else if (!valido) nuevo = recepcionPara(t, t.sede, usuarios);
    }
    if (!nuevo || nuevo.dni === t.asignado_dni) return;
    corregidas.push({ id: t.id, tipo: t.tipo, sede: t.sede, antes: t.asignado_dni, despues: nuevo.dni });
    t.asignado_dni = nuevo.dni;
  });
  return corregidas;
}

function cargarTareas(req, deps) {
  exigirClave(req, deps);
  const fecha = texto(req.fecha);
  const nuevas = req.tareas;
  const cerrar = req.cerrar || [];
  if (!fechaIsoValida(fecha) || !Array.isArray(nuevas) || !Array.isArray(cerrar)) falla('datos_invalidos');
  const completa = t => t && SEDES.indexOf(t.sede) >= 0 && texto(t.socio_id) && texto(t.asignado_dni);
  if (!nuevas.every(completa) || !cerrar.every(c => c && SEDES.indexOf(c.sede) >= 0 && texto(c.socio_id))) falla('datos_invalidos');
  const usuarios = deps.repo.leer('usuarios');
  // antes de unir: lo que la PC manda con la sede vieja tiene que caer sobre la misma tarea, no crear otra
  const fichas = fichasDeMove(deps.repo.leer('socios_move'), usuarios), guardadas = deps.repo.leer('tareas');
  const p = puerta(deps, usuarios);
  aplicarMove(guardadas, fichas, usuarios, p);
  aplicarMove(nuevas, fichas, usuarios, p);
  cerrar.forEach(c => { c.sede = sedeSegunMove(c, fichas) || c.sede; });
  const r = fusionarCargaDetalle(guardadas, nuevas, cerrar, fecha, promesasVigentes(deps.repo.leer('registro')));
  if (aplicarRelevos(usuarios, r.filas, fecha).usuarios) deps.repo.escribir('usuarios', usuarios);
  const coberturas = recepcionCubierta(deps);
  aplicarCoberturas(r.filas, usuarios, fecha, coberturas);
  // lo que la PC asignó sin ningún dato (ni reserva ni profe): no se adivina, lo decide la puerta
  const sinDato = {}, dudas = [];
  nuevas.forEach(t => { if (t.sin_dato) sinDato[t.sede + '|' + t.socio_id] = true; });
  const guardia = guardiaResponsable(r.filas, usuarios, { dni: texto(req.encargada_online), ids: Array.isArray(req.online_ids) ? req.online_ids : [] }, p, sinDato, dudas);
  aplicarCoberturas(r.filas, usuarios, fecha, coberturas);      // la guardia online no puede devolverle tareas a quien está cubierta
  const cubiertos = coberturasRecepcion(usuarios, coberturas).map(c => ({ profe_dni: c.titular.dni, desde: c.desde, hasta: c.hasta }));
  cerrarSeguimientosResueltos(deps, r.filas);
  const viejas = ordenarViejas({ tareas: r.filas, registro: deps.repo.leer('registro'), actividad: deps.repo.leer('actividad'), usuarios: usuarios,
    ausencias: deps.repo.leer('profe_ausencias').concat(cubiertos), fecha: fecha });
  agendaCierraCoordinar(deps, r.filas, deps.repo.leer('agenda'));      // lo que ya tiene turno no vuelve a pedirse
  deps.repo.escribir('tareas', r.filas);
  registrarVerificadas(r.filas, cerrar, deps);
  const usoGuardado = deps.repo.leer('uso');
  const usoVigente = usoGuardado.filter(f => String(f.fecha) >= sumarDias(fecha, -DIAS_GUARDAR_USO));
  if (usoVigente.length < usoGuardado.length) deps.repo.escribir('uso', usoVigente);
  const out = { nuevas: r.nuevas, actualizadas: r.actualizadas, cerradas: r.cerradas };
  if (r.esperando) out.esperando_fecha = r.esperando;
  if (viejas.cerradas || viejas.pasadas) Object.assign(out, { ya_contactadas: viejas.cerradas, pasadas: viejas.pasadas });
  const anotadas = anotarDudas(deps, dudas);
  if (anotadas) out.dudas = anotadas;
  if (guardia.length) out.guardia_reasignadas = guardia.length;      // tareas que venían con quien no correspondía y se pasaron a quien sí
  return out;
}

// La sede corregida recién cuenta cuando MOVE la muestra (Emanuel, 04/11/2026). Lo anota el proceso diario, nunca la persona.
function registrarVerificadas(tareas, cerrar, deps) {
  const verificadas = cerrar.filter(c => c.verificada);
  if (!verificadas.length) return;
  const ya = {};
  deps.repo.leer('registro').forEach(r => { ya[r.id_marca] = true; });
  const ts = new Date(deps.ahora()).toISOString();
  verificadas.forEach(c => {
    const t = tareas.filter(x => x.sede === c.sede && x.socio_id === String(c.socio_id) && String(x.tipo).indexOf('Entrena en otra sede') === 0).pop();
    if (!t || ya['verificada-' + t.id]) return;
    ya['verificada-' + t.id] = true;
    deps.repo.agregar('registro', {
      segundos: '', adelantada: '', id_marca: 'verificada-' + t.id, ts: ts, tarea_id: t.id, fecha_tarea: t.fecha, sede: t.sede, socio_id: t.socio_id,
      socio_nombre: t.socio_nombre, tipo: t.tipo, dni: t.asignado_dni, canal: 'SIN CONTACTO', resultado: 'VERIFICADO EN MOVE', fecha_resultado: '', detalle: '',
    });
  });
}

// La PC mira cada hora las «Evaluación sin cargar»: la que MOVE ya muestra se da por hecha sin esperar a las 6:00 (Emanuel, 22/12/2026).
function evaluacionesCargadas(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.socios)) falla('datos_invalidos');
  const ids = {};
  req.socios.forEach(i => { ids['evalfalta-' + texto(i)] = true; });
  const ts = new Date(deps.ahora()).toISOString();
  let n = 0;
  deps.repo.leer('tareas').forEach((t, i) => {
    if (t.estado !== 'pendiente' || !ids[t.socio_id] || String(t.tipo).indexOf('Evaluación sin cargar') !== 0) return;
    t.estado = 'hecha';
    t.fecha = deps.hoy();
    t.hecha_en = ts;
    deps.repo.actualizar('tareas', i, t);
    n++;
  });
  return { cerradas: n };
}

// Corrige a quién le toca una tarea pendiente. No cambia fechas: no le suma atraso a nadie.
function reasignarTareas(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.cambios)) falla('datos_invalidos');
  const tareas = deps.repo.leer('tareas'), usuarios = deps.repo.leer('usuarios');
  const p = puerta(deps, usuarios);
  let n = 0, bloqueadas = 0;
  req.cambios.forEach(c => {
    const destino = usuarios.find(u => u.dni === String(c.asignado_dni));
    tareas.filter(t => (c.tarea_id ? t.id === String(c.tarea_id) : t.sede === c.sede && t.socio_id === String(c.socio_id)) && t.estado === 'pendiente' && (c.forzar || !t.pasada)).forEach(t => {   // forzar: corrección ordenada por Emanuel, pisa también lo pasado a mano
      // ni con forzar se le pone a alguien que no puede tenerla (otra sede, de baja, sin recepción)
      if (!p.puedeTener(destino, t.sede)) { bloqueadas++; return; }
      t.asignado_dni = String(c.asignado_dni);
      t.cubre = '';
      n++;
    });
  });
  const cubiertas = aplicarCoberturas(tareas, usuarios, deps.hoy(), recepcionCubierta(deps));
  deps.repo.escribir('tareas', tareas);
  return Object.assign({ reasignadas: n }, cubiertas ? { cubiertas: cubiertas } : {}, bloqueadas ? { bloqueadas: bloqueadas } : {});
}

function bajarRegistro(req, deps) {
  exigirClave(req, deps);
  const desde = texto(req.desde);
  return { filas: deps.repo.leer('registro').filter(r => String(r.ts) >= desde) };
}

function usuariosResumen(req, deps) {
  exigirClave(req, deps);
  // El horario y lo que ya tiene cargado cada día: con eso el proceso de la PC reparte las tareas nuevas
  // hasta la meta de cada persona y ningún día le queda con 113 (Emanuel, 09/11/2026).
  const carga = {};
  deps.repo.leer('tareas').forEach(t => {
    if (t.estado !== 'pendiente') return;
    const k = t.asignado_dni + '|' + String(t.fecha).slice(0, 10);
    carga[k] = (carga[k] || 0) + 1;
  });
  return deps.repo.leer('usuarios').filter(u => esVerdad(u.activo))
    .map(u => ({
      dni: u.dni, nombre: u.nombre, sede: u.sede, turno: u.turno, roles: u.roles,
      hora_inicio: u.hora_inicio || '', hora_fin: u.hora_fin || '',
      pendientes_por_fecha: Object.keys(carga).filter(k => k.indexOf(u.dni + '|') === 0)
        .reduce((o, k) => { o[k.split('|')[1]] = carga[k]; return o; }, {}),
    }));
}

// ---------- Registro manual: lo que MOVE no ve ----------

const TIPOS_ACTIVIDAD = ['mensaje', 'consulta', 'prueba', 'resena', 'referido', 'encuesta'];
// Encuesta de bienvenida o de baja mandada como tarea extra (Emanuel, 10/11/2026). Va en la categoría; si el socio había
// respondido el mensaje de antes se guarda en `interes` ('si' o 'no'), para no agregar una columna a la hoja.
const CATEGORIAS_ENCUESTA = ['Bienvenida', 'Baja'];
const DIAS_SEGUIMIENTO = { alto: 0, medio: 2, exploratorio: 7 };   // MAN-REC-02: alto en el momento, medio a las 48 horas, exploratorio a la semana

function registrar(req, deps) {
  const { usuario } = sesion(req, deps);
  const id = texto(req.id), tipo = texto(req.tipo), nombre = texto(req.nombre), interes = texto(req.interes);
  if (!id || TIPOS_ACTIVIDAD.indexOf(tipo) < 0 || !nombre) falla('datos_invalidos');
  if (tipo === 'consulta' && !Object.prototype.hasOwnProperty.call(DIAS_SEGUIMIENTO, interes)) falla('datos_invalidos');
  const respondio = texto(req.respondio);
  if (tipo === 'encuesta' && (CATEGORIAS_ENCUESTA.indexOf(texto(req.categoria)) < 0 || ['si', 'no'].indexOf(respondio) < 0)) falla('datos_invalidos');
  // Consulta de alguien que todavía no es socio (Emanuel, 03/12/2026): nombre y apellido, y el celular para escribirle por WhatsApp con un clic
  let telefono = '';
  if (tipo === 'consulta') {
    if (nombre.split(/\s+/).length < 2) falla('nombre_incompleto');
    telefono = leCelularLibre(req.telefono);
    if (!telefono) falla('celular_invalido');
  }
  if (deps.repo.leer('actividad').some(a => a.id === id)) return {};
  const hoy = deps.hoy();
  deps.repo.agregar('actividad', {
    id: id, ts: new Date(deps.ahora()).toISOString(), dni: usuario.dni, sede: usuario.sede, tipo: tipo, nombre: nombre,
    categoria: texto(req.categoria), canal: texto(req.canal), origen: texto(req.origen), interes: tipo === 'encuesta' ? respondio : interes, detalle: texto(req.detalle), telefono: telefono,
  });
  if (tipo === 'consulta') {
    const fecha = sumarDias(hoy, DIAS_SEGUIMIENTO[interes]);
    deps.repo.agregar('tareas', {
      id: 'consulta-' + id, fecha: fecha, sede: usuario.sede, socio_id: 'consulta-' + id, socio_nombre: nombre, profe: '', tipo: 'Seguimiento de consulta',
      prioridad: '2', situacion: 'Consultó' + (texto(req.detalle) ? ': ' + texto(req.detalle) : '') + ' · interés ' + interes, accion: 'Hacer el seguimiento y proponerle la visita',
      ultima_anotacion: '', asignado_dni: usuario.dni, pendiente_desde: fecha, estado: 'pendiente', hecha_en: '', intro: '', telefono: telefono,
    });
  }
  return {};
}

// El celular de una consulta se agrega o se corrige desde la tarea de seguimiento (consultas viejas, o número mal escrito).
// Queda en la tarea y en la consulta, para que los próximos seguimientos ya lo traigan.
function tareaTelefono(req, deps) {
  const { usuario } = sesion(req, deps);
  const celular = leCelularLibre(req.telefono);
  if (!celular) falla('celular_invalido');
  const tareas = deps.repo.leer('tareas');
  const t = tareas.find(x => x.id === texto(req.id));
  if (!t || String(t.tipo).indexOf('Seguimiento de consulta') !== 0) falla('no_existe');
  if (t.asignado_dni !== usuario.dni) sedePermitida(usuario, t.sede, deps);
  const consulta = String(t.socio_id).indexOf('consulta-') === 0 ? String(t.socio_id).slice(9) : '';
  tareas.forEach(x => { if (x.socio_id === t.socio_id && x.estado === 'pendiente') x.telefono = celular; });
  deps.repo.escribir('tareas', tareas);
  if (consulta) {
    const actividad = deps.repo.leer('actividad');
    const a = actividad.find(x => x.id === consulta);
    if (a) { a.telefono = celular; deps.repo.escribir('actividad', actividad); }
  }
  return { telefono: celular };
}

// ---------- Rendimiento ----------

function delMes(iso, mes) {
  const f = fechaArgentina(iso);
  return f.indexOf(mes) === 0 && f >= INICIO_REAL;
}

// Lo que se mide en la app, en vivo. Lo que viene de MOVE (cajas, renovaciones) lo carga el pipeline cada mañana.
function valoresEnApp(dni, mes, tareas, registro, actividad, hoy) {
  const esperas = esperasActivas(registro.filter(r => r.dni === dni), hoy);
  const suyas = tareas.filter(t => t.asignado_dni === dni && t.estado !== 'cerrada' && !esRecordatorio(t.tipo) && !esContactoExtra(t) && !esTareaMas(t) && !esperaAMove(t) && !enEspera(t, esperas) && pendienteDesde(t).indexOf(mes) === 0 && (t.estado === 'hecha' ? fechaArgentina(t.hecha_en) >= INICIO_REAL : String(t.fecha) <= hoy));
  const hechas = suyas.filter(t => t.estado === 'hecha');
  // Contacto extra (24/11/2026): suma en las hechas, pero no está en el total ni en el % de cumplimiento
  const extras = tareas.filter(t => t.asignado_dni === dni && t.estado === 'hecha' && (esContactoExtra(t) || esTareaMas(t)) && delMes(t.hecha_en, mes));
  const aTiempo = hechas.filter(t => diasHabiles(pendienteDesde(t), fechaArgentina(t.hecha_en)) === 0);
  const marcas = registro.filter(r => r.dni === dni && delMes(r.ts, mes) && r.resultado !== 'ESPERANDO');
  const contactos = marcas.filter(esContactoConSocio);
  const CON_FECHA = ['RESERVA', 'VUELVE', 'PAGA', 'PAGÓ', 'VOLVIÓ', 'VACACIONES'];
  const reten = marcas.filter(r => !/^(Controlar stock|Encargo|Contacto extra|Felicitar|Invitar a escanear|Cumpleaños|Encuesta de baja|Asignarle profesor|Completar ficha|Corregir calendario|Revisar profesor|Seguimiento de consulta|Profes de hoy|Apertura|Cierre|Socio antiguo|Coordinar|Cambiar profesor|Confirmar si viene|Evaluación sin cargar|Entrena en otra sede|Revisar plan)/.test(r.tipo));
  const act = actividad.filter(a => a.dni === dni && delMes(a.ts, mes));
  const cuenta = t => act.filter(a => a.tipo === t).length;
  const encuestas = suyas.filter(t => String(t.tipo).indexOf('Encuesta de baja') === 0);
  const v = {
    mensajes: contactos.length + cuenta('mensaje') + cuenta('encuesta') + cuenta('aviso_turno'), consultas: cuenta('consulta'),
    dias_prueba: cuenta('prueba'), resenas: cuenta('resena'), referidos: cuenta('referido'),
    avisos_turno: cuenta('aviso_turno'), ingresos: cuenta('ingreso_cargado'),      // turnos de evaluación (03/12/2026)
    tareas_total: suyas.length, tareas_hechas: hechas.length + extras.length, tareas_extra: extras.length, pedidos_profes: extras.filter(t => String(t.tipo).indexOf('Pedido de profe') >= 0).length, adelantadas: marcas.filter(r => r.adelantada === '1').length,
    audios: marcas.filter(r => r.canal === 'AU').length,
  };
  if (suyas.length) v.tareas_pct = hechas.length / suyas.length;
  if (hechas.length) v.a_tiempo_pct = aTiempo.length / hechas.length;
  if (reten.length) v.contacto_pct = reten.filter(r => CON_FECHA.indexOf(r.resultado) >= 0).length / reten.length;
  if (encuestas.length) v.encuestas_pct = encuestas.filter(t => t.estado === 'hecha').length / encuestas.length;
  if (!cuenta('resena')) delete v.resenas;
  if (!cuenta('referido')) delete v.referidos;
  return v;
}

// Hechas por día, para el gráfico
function serieTareas(dni, mes, tareas) {
  const dias = {};
  tareas.filter(t => t.asignado_dni === dni && t.estado === 'hecha' && delMes(t.hecha_en, mes)).forEach(t => {
    const f = fechaArgentina(t.hecha_en);
    dias[f] = (dias[f] || 0) + 1;
  });
  return Object.keys(dias).sort().map(f => ({ fecha: f, hechas: dias[f] }));
}

// Las horas de actividad las ven los admin (Emanuel y Lucía) y quien coordina sin atender recepción (Emanuel, 04/11/2026).
function veUso(usuario) {
  return tieneRol(usuario, 'admin') || (tieneRol(usuario, 'coordinador') && !tieneRol(usuario, 'recepcion'));
}

const DIAS_GUARDAR_USO = 40;

function registrarUso(req, deps) {
  const { usuario } = sesion(req, deps);
  const fecha = texto(req.fecha);
  if (!fechaIsoValida(fecha)) falla('datos_invalidos');
  // a quien no se le registran horas no se le guarda nada (la app igual pregunta para saber si avisarle)
  if (!registraHoras(usuario, deps)) return { registra: false };
  const lista = x => (Array.isArray(x) ? x : String(x || '').split(',')).filter(m => m !== '').map(Number).filter(m => m >= 0 && m < 1440);
  const nuevos = { activos: lista(req.activos), quieta: lista(req.quieta), otra: lista(req.otra) };
  if (!(nuevos.activos.length || nuevos.quieta.length || nuevos.otra.length)) return { registra: true };
  // una sola fila por persona y día: con todo el equipo registrando, una fila cada 5 minutos haría enorme la hoja
  const filas = deps.repo.leer('uso');
  const suyas = filas.filter(f => f.dni === usuario.dni && f.fecha === fecha);
  const fila = { ts: new Date(deps.ahora()).toISOString(), dni: usuario.dni, fecha: fecha };
  Object.keys(nuevos).forEach(k => {
    const todos = suyas.reduce((l, f) => l.concat(lista(f[k])), []).concat(nuevos[k]);
    fila[k] = todos.filter((m, n) => todos.indexOf(m) === n).sort((a, b) => a - b).join(',');
  });
  if (suyas.length === 1) deps.repo.actualizar('uso', filas.indexOf(suyas[0]), fila);        // lo normal: una fila por persona y día, se cambia solo esa
  else if (!suyas.length) deps.repo.agregar('uso', fila);
  else deps.repo.escribir('uso', filas.filter(f => suyas.every(x => !(x.dni === f.dni && x.fecha === f.fecha))).concat([fila]));   // filas repetidas de antes: se juntan
  return { registra: true };
}

// Mantenimiento, una sola vez: juntar en una fila por persona y día las filas viejas de `uso` (de cuando se guardaba una cada 5 minutos).
// Los minutos son exactamente los mismos; solo baja la cantidad de filas, y con eso lo que lee y reescribe cada registro de uso.
function usoCompactar(req, deps) {
  exigirClave(req, deps);
  const filas = deps.repo.leer('uso');
  const lista = x => String(x || '').split(',').filter(m => m !== '').map(Number);
  const por = {}, orden = [];
  filas.forEach(f => {
    const k = f.dni + '|' + f.fecha;
    if (!por[k]) { por[k] = { ts: f.ts, dni: f.dni, fecha: f.fecha, activos: [], quieta: [], otra: [] }; orden.push(k); }
    const g = por[k];
    if (String(f.ts) > String(g.ts)) g.ts = f.ts;
    ['activos', 'quieta', 'otra'].forEach(c => { g[c] = g[c].concat(lista(f[c])); });
  });
  const nuevas = orden.map(k => {
    const g = por[k];
    ['activos', 'quieta', 'otra'].forEach(c => { g[c] = g[c].filter((m, n) => g[c].indexOf(m) === n).sort((a, b) => a - b).join(','); });
    return g;
  });
  if (nuevas.length < filas.length) deps.repo.escribir('uso', nuevas);
  return { antes: filas.length, despues: nuevas.length };
}

function marcasDeTrabajo(registro, dni) {
  return registro.filter(r => r.dni === dni && r.resultado !== 'VERIFICADO EN MOVE');
}

function minutoAhora(deps) {
  return minutoDeTs(new Date(deps.ahora()).toISOString());
}

function usoDelMes(u, mes, filasUso, registro, deps) {
  const hoy = deps.hoy();
  const suyas = marcasDeTrabajo(registro, u.dni).filter(r => delMes(r.ts, mes));
  const usos = filasUso.filter(f => f.dni === u.dni && String(f.fecha).indexOf(mes) === 0);
  const dias = {};
  suyas.forEach(r => { dias[fechaArgentina(r.ts)] = true; });
  usos.forEach(f => { dias[f.fecha] = true; });
  const inicio = aMinutoDelDia(u.hora_inicio), fin = aMinutoDelDia(u.hora_fin);
  return Object.keys(dias).sort().map(f => Object.assign({ fecha: f }, usoDelDia(usos.filter(x => x.fecha === f), suyas.filter(r => fechaArgentina(r.ts) === f), inicio, fin, f === hoy ? minutoAhora(deps) : null)));
}

// Cuándo trabajó las tareas: horas de cada día, tareas por hora del día y tiempo promedio con la tarea abierta
function tiemposDe(dni, mes, registro, horaFin) {
  const marcas = marcasDeTrabajo(registro, dni).filter(r => delMes(r.ts, mes));
  const horaDe = ts => new Date(Date.parse(ts) - 3 * 3600 * 1000).toISOString().slice(11, 16);
  const dias = {};
  const porHora = {};
  marcas.forEach(r => {
    const f = fechaArgentina(r.ts), h = horaDe(r.ts);
    const d = dias[f] = dias[f] || { fecha: f, marcas: 0, primera: h, ultima: h, segundos: 0 };
    d.marcas++;
    d.segundos += Number(r.segundos) || 0;
    if (h < d.primera) d.primera = h;
    if (h > d.ultima) d.ultima = h;
    const hh = Number(h.slice(0, 2));
    porHora[hh] = (porHora[hh] || 0) + 1;
  });
  const conTiempo = marcas.map(r => Number(r.segundos)).filter(s => !isNaN(s) && s > 0);
  return {
    por_dia: Object.keys(dias).sort().map(f => {
      const d = dias[f];
      const min = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
      const trabajado = min(d.ultima) - min(d.primera);
      return Object.assign({}, d, {
        por_hora: trabajado >= 15 ? Math.round(d.marcas / (trabajado / 60) * 10) / 10 : null,
        minutos_en_tareas: Math.round(d.segundos / 60),
        minutos_libres: horaFin ? Math.max(0, min(horaFin) - min(d.ultima)) : null,
      });
    }), por_hora: porHora,
    segundos_promedio: conTiempo.length ? Math.round(conTiempo.reduce((a, b) => a + b, 0) / conTiempo.length) : null,
  };
}

// ---------- Mi día: lo que motiva ----------

// Cuántas hizo en cada uno de los últimos días hábiles, del más viejo al más nuevo
function hechasPorDia(dni, tareas, hoy, dias) {
  const cuenta = {};
  tareas.filter(t => t.asignado_dni === dni && t.estado === 'hecha' && fechaArgentina(t.hecha_en) >= INICIO_REAL)
    .forEach(t => { const f = fechaArgentina(t.hecha_en); cuenta[f] = (cuenta[f] || 0) + 1; });
  const out = [];
  let d = hoy;
  for (let i = 0; i < 40 && out.length < dias; i++) {
    d = sumarDias(d, -1);
    if (d < INICIO_REAL) break;
    const dia = new Date(d + 'T12:00:00Z').getUTCDay();
    if (dia === 0 || dia === 6) continue;
    out.unshift(cuenta[d] || 0);
  }
  return out;
}

function metaDe(usuario, tareas, hoy) {
  return metaDelDia(horasDeTurno(usuario), hechasPorDia(usuario.dni, tareas, hoy, 10));
}

function rachaDe(dni, tareas, hoy) {
  const dias = {};
  tareas.filter(t => t.asignado_dni === dni && t.estado === 'hecha' && fechaArgentina(t.hecha_en) >= INICIO_REAL).forEach(t => { dias[fechaArgentina(t.hecha_en)] = true; });
  let n = 0;
  let d = hoy;
  if (dias[d]) n++;
  for (let i = 0; i < 40; i++) {
    d = sumarDias(d, -1);
    const dia = new Date(d + 'T12:00:00Z').getUTCDay();
    if (dia === 0 || dia === 6) continue;
    if (!dias[d]) break;
    n++;
  }
  return n;
}

// ---------- Que nunca falten tareas (Emanuel, 30/11/2026) ----------
// Si recepción tiene menos tareas que su meta del día, se completa con socios de la Planilla que se fueron hace un mes o más y a quienes
// no se contactó hace poco. Primero los de los profes de su turno. Vale aunque la carga de la PC no haya corrido.
// Coberturas de recepción por días de la semana (Emanuel, 04 y 08/12/2026): las tareas del titular pasan a quien cubre ese día
// (0 domingo … 6 sábado). Lo que no se hizo pasa al día siguiente a quien le toque, y al terminar vuelve al titular.
// La tarea queda marcada con `cubre` (dni del titular). Nombres: se comparan por el comienzo, sin acentos.
const COBERTURAS_RECEPCION = [
  { titular: 'ruben', sede: 'bariloche', desde: '2026-12-05', hasta: '2026-12-05', dias: { 6: 'keila' } },
  // Rubén de vacaciones del 02 al 11/12: todo para Keila (el 12 vuelve)
  { titular: 'ruben', sede: 'bariloche', desde: '2026-12-09', hasta: '2026-12-11', dias: { 1: 'keila', 2: 'keila', 3: 'keila', 4: 'keila', 5: 'keila' } },
  // Lucía de vacaciones: martes y jueves Azul; lunes, miércoles y viernes Estanislao
  { titular: 'lucia', sede: 'bolson', desde: '2026-12-08', hasta: '2026-12-16', dias: { 1: 'estanislao', 2: 'azul', 3: 'estanislao', 4: 'azul', 5: 'estanislao' } },
];
const NO_ARRASTRAN_COBERTURA = /^(Apertura|Cierre|Profes de hoy)/;      // la de un día que ya pasó queda como está

function coberturasRecepcion(usuarios, cargadas) {
  const limpio = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const recepcion = usuarios.filter(u => esVerdad(u.activo) && tieneRol(u, 'recepcion'));
  return COBERTURAS_RECEPCION.map(c => {
    const titular = recepcion.find(u => u.sede === c.sede && limpio(u.nombre).indexOf(c.titular) === 0);
    const dias = {};
    Object.keys(c.dias).forEach(d => { const q = recepcion.find(u => limpio(u.nombre).indexOf(c.dias[d]) === 0); if (q) dias[d] = q; });
    return titular ? { titular: titular, sede: c.sede, desde: c.desde, hasta: c.hasta, dias: dias } : null;
  }).filter(Boolean).concat(coberturasAnotadas(usuarios, cargadas));
}

// Regla de Emanuel (28/12/2026): las tareas de una recepcionista las hace quien la cubre. Sale de lo anotado en
// «Coberturas y cambios de turno» (hoja coberturas), un día por fila; si ese día hay dos, va la de más horas.
function coberturasAnotadas(usuarios, cargadas) {
  const recepcion = dni => usuarios.find(u => u.dni === dni && esVerdad(u.activo) && tieneRol(u, 'recepcion'));
  const dia = {};
  (cargadas || []).forEach(f => {
    const fecha = String(f.fecha).slice(0, 10), titular = recepcion(f.titular_dni), quien = recepcion(f.cubre_dni), horas = Number(f.horas) || 0;
    if (!titular || !quien || titular === quien) return;
    const clave = titular.dni + '|' + fecha;
    if (!dia[clave] || horas > dia[clave].horas) dia[clave] = { titular: titular, quien: quien, fecha: fecha, horas: horas };
  });
  return Object.keys(dia).map(k => {
    const x = dia[k], dias = {};
    dias[new Date(x.fecha + 'T12:00:00Z').getUTCDay()] = x.quien;
    return { titular: x.titular, sede: x.titular.sede, desde: x.fecha, hasta: x.fecha, dias: dias };
  });
}

// Relevos de recepción (Emanuel, 17/12/2026): desde esa fecha entra la persona nueva (ya cargada, inactiva), la que se va queda
// inactiva y sus pendientes pasan a quien entra. Lo que ya hizo sigue a su nombre. Nombres: se comparan por el comienzo, sin acentos.
const RELEVOS_RECEPCION = [
  // Estanislao trabaja hasta el viernes 18/12; desde el lunes 21 su puesto es de Giselle
  { sale: 'estanislao', entra: 'giselle', sede: 'bolson', desde: '2026-12-19' },
];
const empiezaCon = (u, nombre) => String(u.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().indexOf(nombre) === 0;

// Cambia `usuarios` y `tareas`; dice qué cambió (quien llama guarda). Corre muchas veces: el cambio de personas se hace una sola.
function aplicarRelevos(usuarios, tareas, hoy) {
  const out = { usuarios: false, tareas: 0 };
  RELEVOS_RECEPCION.filter(r => hoy >= r.desde).forEach(r => {
    const buscar = n => usuarios.find(u => u.sede === r.sede && tieneRol(u, 'recepcion') && empiezaCon(u, n));
    const sale = buscar(r.sale), entra = buscar(r.entra);
    if (!sale || !entra) return;
    if (!esVerdad(entra.activo)) { entra.activo = 'true'; sale.activo = 'false'; out.usuarios = true; }
    if (esVerdad(sale.activo)) return;
    tareas.forEach(t => { if (t.estado === 'pendiente' && t.asignado_dni === sale.dni) { t.asignado_dni = entra.dni; out.tareas++; } });
  });
  return out;
}

// Cambia las filas de `tareas`; devuelve cuántas movió (quien llama decide si guarda)
function aplicarCoberturas(tareas, usuarios, hoy, cargadas) {
  const antes = tareas.map(t => t.asignado_dni + '|' + String(t.cubre || ''));
  const fijas = coberturasRecepcion(usuarios);
  fijas.forEach(c => {
    const reemplazos = Object.keys(c.dias).map(d => c.dias[d].dni);
    tareas.forEach(t => {
      if (t.estado !== 'pendiente' || t.sede !== c.sede) return;
      // una tarea marcada es de quien dice la marca, aunque la tenga puesta otro titular de la lista
      const esDelTitular = t.cubre ? t.cubre === c.titular.dni && (t.asignado_dni === c.titular.dni || reemplazos.indexOf(t.asignado_dni) >= 0) : t.asignado_dni === c.titular.dni;
      if (!esDelTitular) return;
      const fecha = String(t.fecha).slice(0, 10);
      if (fecha < hoy && NO_ARRASTRAN_COBERTURA.test(String(t.tipo))) return;
      const dia = fecha > hoy ? fecha : hoy;
      const quien = dia >= c.desde && dia <= c.hasta ? c.dias[new Date(dia + 'T12:00:00Z').getUTCDay()] : null;
      if (!quien && dia <= c.hasta && dia >= c.desde) return;      // sábado o domingo en el medio: queda donde está
      const destino = quien ? quien.dni : c.titular.dni, marca = quien ? c.titular.dni : '';
      if (t.asignado_dni === destino && String(t.cubre || '') === marca) return;
      t.asignado_dni = destino;
      t.cubre = marca;
    });
  });
  if (cargadas) aplicarAnotadas(tareas, usuarios, hoy, cargadas, fijas);
  return tareas.filter((t, i) => t.asignado_dni + '|' + String(t.cubre || '') !== antes[i]).length;
}

// Las anotadas valen en cualquier sede (lo online de Keila incluido). El fin de semana en el medio de una ausencia la tarea
// queda con quien cubre; sin más días anotados (o si se borró la cobertura) vuelve a la titular.
function aplicarAnotadas(tareas, usuarios, hoy, cargadas, fijas) {
  const quienEl = {};
  coberturasAnotadas(usuarios, cargadas).forEach(c => { (quienEl[c.titular.dni] = quienEl[c.titular.dni] || {})[c.desde] = c.dias[Object.keys(c.dias)[0]]; });
  tareas.forEach(t => {
    if (t.estado !== 'pendiente') return;
    const titular = String(t.cubre || '') || t.asignado_dni;
    const porFija = !!t.cubre && fijas.some(c => c.titular.dni === t.cubre && Object.keys(c.dias).some(d => c.dias[d].dni === t.asignado_dni));
    const suyas = quienEl[titular];
    if (!suyas && (!t.cubre || porFija)) return;
    const fecha = String(t.fecha).slice(0, 10);
    if (fecha < hoy && NO_ARRASTRAN_COBERTURA.test(String(t.tipo))) return;
    const dia = fecha > hoy ? fecha : hoy;
    const quien = suyas && suyas[dia];
    if (quien) { t.asignado_dni = quien.dni; t.cubre = titular; return; }
    if (!t.cubre || porFija) return;
    const finde = [0, 6].indexOf(new Date(dia + 'T12:00:00Z').getUTCDay()) >= 0;
    if (finde && suyas && Object.keys(suyas).some(f => f > dia && f <= sumarDias(dia, 4))) return;
    t.asignado_dni = titular;
    t.cubre = '';
  });
}

// El cartel de quien cubre: hoy le toca, o le quedan tareas de esa persona
function coberturaRecepcionDe(usuario, usuarios, tareas, hoy, cargadas) {
  const dia = new Date(hoy + 'T12:00:00Z').getUTCDay();
  const c = coberturasRecepcion(usuarios, cargadas).find(x => hoy >= x.desde && hoy <= x.hasta && x.dias[dia] && x.dias[dia].dni === usuario.dni);
  if (!c) return null;
  // lo anotado va un día por fila: se juntan los días seguidos (con un fin de semana en el medio) que le tocan con esa persona
  const tramo = [c];
  coberturasRecepcion(usuarios, cargadas).filter(x => x.titular.dni === c.titular.dni && x.desde > c.hasta && Object.keys(x.dias).some(d => x.dias[d].dni === usuario.dni))
    .sort((a, b) => a.desde.localeCompare(b.desde)).forEach(x => { if (x.desde <= sumarDias(tramo[tramo.length - 1].hasta, 4)) tramo.push(x); });
  const juntos = {};
  tramo.forEach(x => Object.assign(juntos, x.dias));
  const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const mios = Object.keys(juntos).filter(d => juntos[d].dni === usuario.dni).map(d => NOMBRES[d]);
  return {
    titular: c.titular.nombre.split(' ')[0], sede: c.sede, hasta: tramo[tramo.length - 1].hasta, hoy: hoy,
    dias: mios.length > 1 ? mios.slice(0, -1).join(', ') + ' y ' + mios[mios.length - 1] : mios[0],
    tareas: tareas.filter(t => t.asignado_dni === usuario.dni && t.cubre === c.titular.dni && t.estado === 'pendiente' && String(t.fecha) <= hoy).length,
  };
}

const COMPLETAR_DIAS_SIN_VENIR = 30;
const COMPLETAR_SIN_CONTACTO_DIAS = 60;
const MAS_TAREAS = 10;
const MAS_CON_PENDIENTES = 3;      // con hasta estas pendientes puede pedir más: una que espera al profe no la puede frenar (Emanuel, 24/12/2026)

// El sábado es un día más para quien lo trabaja (Emanuel, 26/12/2026): la carga de la PC no arma ese día, así que acá recibe su apertura,
// su cierre y socios hasta su meta, calculada con las horas del sábado. Trabaja quien tiene horas de sábado en Liquidación, o quien cubre.
const HORAS_SABADO_SI_CUBRE = 4;

function horasDeSabado(usuario, usuarios, tareas, hoy, deps) {
  if (new Date(hoy + 'T12:00:00Z').getUTCDay() !== 6 || FERIADOS_SEMANA.indexOf(hoy) >= 0) return 0;
  const cargadas = recepcionCubierta(deps);
  if (coberturasRecepcion(usuarios, cargadas).some(c => c.titular.dni === usuario.dni && hoy >= c.desde && hoy <= c.hasta)) return 0;
  return liqDiasDe(deps.repo.leer('liquidacion'), usuario.dni)[5] || (coberturaRecepcionDe(usuario, usuarios, tareas, hoy, cargadas) ? HORAS_SABADO_SI_CUBRE : 0);
}

function metaDeHoy(usuario, tareas, hoy, horasSabado) {
  const meta = metaDe(usuario, tareas, hoy), turno = horasDeTurno(usuario);
  return horasSabado && turno ? Math.round(meta * horasSabado / turno) : meta;
}

function checklistDeSabado(usuario, tareas, hoy, deps) {
  const faltan = [
    ['apertura', 'Apertura de mi turno', 'Apertura del turno', '-1', 'Contar la caja y registrar · Revisar el inbox y las novedades · Recepción y baños en orden', 'Hacerlo al llegar'],
    ['cierre', 'Cierre de mi turno', 'Cierre del turno', '95', 'Cerrar la caja · Baños y bolsas · Recepción ordenada · Dejar el posnet y los celulares enchufados: quedan todo el fin de semana sin usarse · Dejar las novedades en el inbox', 'Hacerlo antes de irte'],
  ].filter(c => !tareas.some(t => t.asignado_dni === usuario.dni && t.tipo === c[2] && String(t.fecha).slice(0, 10) === hoy));
  faltan.forEach(c => {
    const socio = c[0] + '-' + usuario.dni + '-' + hoy;
    deps.repo.agregar('tareas', {
      id: hoy + '-' + usuario.sede + '-' + socio, fecha: hoy, sede: usuario.sede, socio_id: socio, socio_nombre: c[1], profe: '', tipo: c[2], prioridad: c[3],
      situacion: c[4], accion: c[5], ultima_anotacion: '', asignado_dni: usuario.dni, pendiente_desde: hoy, estado: 'pendiente', hecha_en: '', intro: '',
    });
  });
  return faltan.length;
}

function completarDia(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const hoy = deps.hoy(), dia = new Date(hoy + 'T12:00:00Z').getUTCDay();
  if (!tieneRol(usuario, 'recepcion') || !usuario.sede) return { nuevas: 0 };
  const tareas = deps.repo.leer('tareas');
  const cargadas = recepcionCubierta(deps);
  const movidas = aplicarCoberturas(tareas, usuarios, hoy, cargadas);
  if (movidas) deps.repo.escribir('tareas', tareas);
  const cubierto = coberturasRecepcion(usuarios, cargadas).some(c => c.titular.dni === usuario.dni && hoy >= c.desde && hoy <= c.hasta);      // de vacaciones: no sumarle nada
  const sabado = dia === 6 ? horasDeSabado(usuario, usuarios, tareas, hoy, deps) : 0;
  const lista = sabado ? checklistDeSabado(usuario, tareas, hoy, deps) : 0;
  // lo que cambió sin sumar socios va como «movidas»: la web recarga sin hablar de socios sumados
  const sinNuevos = () => (movidas + lista ? { nuevas: 0, movidas: movidas + lista } : { nuevas: 0 });
  if (cubierto || dia === 0 || (dia === 6 && !sabado) || FERIADOS_SEMANA.indexOf(hoy) >= 0) return sinNuevos();
  const registro = deps.repo.leer('registro');
  const cuenta = tareas.filter(t => t.asignado_dni === usuario.dni && t.estado !== 'cerrada' && !esRecordatorio(t.tipo) && !seVerificaEnMove(t.tipo)
    && ((t.estado === 'pendiente' && String(t.fecha) <= hoy) || (t.estado === 'hecha' && fechaArgentina(t.hecha_en) === hoy))).length;
  // «Pedir más tareas» (Emanuel, 04/12/2026): quien se quedó sin tareas y quiere seguir las pide: hasta MAS_TAREAS más, con plazos más cortos. Siempre del turno de su profe.
  const mas = req.mas === true;
  const esperas = mas ? esperasActivas(registro, hoy) : null;
  if (mas && tareas.filter(t => t.asignado_dni === usuario.dni && t.estado === 'pendiente' && String(t.fecha) <= hoy && !esRecordatorio(t.tipo) && !seVerificaEnMove(t.tipo) && !enEspera(t, esperas)).length > MAS_CON_PENDIENTES) return { nuevas: 0 };
  const falta = mas ? MAS_TAREAS : metaDeHoy(usuario, tareas, hoy, sabado) - cuenta - lista;
  if (falta <= 0) return sinNuevos();
  const limpio = id => String(id).replace(/^(antiguo|baja)-/, '');
  const filas = filasPlanilla(deps, hoy, usuarios);
  const aviso = deps.repo.leer('aviso_condicion');
  // Candidatos con plazos (días sin venir, días sin contacto). Emanuel, 04/12/2026: nunca socios de un profe de otro turno
  // (a Ara, de la mañana, le llegaban los de Agustina, de la tarde); y si con los plazos normales no alcanza para la meta del día,
  // se acortan: con una meta de 46 y pocos candidatos nunca podía cumplirla.
  const candidatosCon = (diasSinVenir, diasSinContacto) => {
    const fuera = {};
    tareas.forEach(t => { if (t.estado === 'pendiente' || String(t.tipo).indexOf('Socio antiguo') === 0) fuera[limpio(t.socio_id)] = true; });
    const desdeContacto = sumarDias(hoy, -diasSinContacto);
    registro.forEach(r => { if (fechaArgentina(r.ts) >= desdeContacto) fuera[limpio(r.socio_id)] = true; });
    aviso.forEach(a => { if (a.respuesta === 'no_vuelve') fuera[a.socio_id] = true; });
    const limite = sumarDias(hoy, -diasSinVenir);
    return avisosDeMiTurno(filas
      .filter(f => f.sede === usuario.sede && f.condicion === 'BAJA' && !f.staff && !fuera[f.socio_id] && fechaIsoValida(f.vence) && f.vence <= limite)
      .sort((a, b) => String(b.vence).localeCompare(String(a.vence)))
      .map(f => ({ socio_id: f.socio_id, nombre: f.nombre, profe: f.profe_nombre || '', vence: f.vence })), usuario, usuarios, deps);
  };
  let elegidos = mas ? candidatosCon(15, 30).slice(0, falta) : candidatosCon(COMPLETAR_DIAS_SIN_VENIR, COMPLETAR_SIN_CONTACTO_DIAS).slice(0, falta);
  if (!mas && elegidos.length < falta) {
    const ya = {};
    elegidos.forEach(c => { ya[c.socio_id] = true; });
    elegidos = elegidos.concat(candidatosCon(15, 30).filter(c => !ya[c.socio_id]).slice(0, falta - elegidos.length));
  }
  // Si pide más y ya no quedan socios de su turno, toma «Socio antiguo» pendientes de su compañera de otro turno de la misma sede (Emanuel, 04/12/2026):
  // es un audio que se puede mandar a cualquier hora y es voluntario. Pasan a ser suyas (id «mas-»); el controlador de reparto no las devuelve.
  let tomadas = 0;
  if (mas && elegidos.length < falta) {
    const otras = usuarios.filter(u => u.dni !== usuario.dni && u.sede === usuario.sede && esVerdad(u.activo) && tieneRol(u, 'recepcion')).map(u => u.dni);
    tareas.filter(t => otras.indexOf(t.asignado_dni) >= 0 && t.estado === 'pendiente' && String(t.tipo).indexOf('Socio antiguo') === 0 && !esTareaMas(t) && !enEspera(t, esperas))
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
      .slice(0, falta - elegidos.length)
      .forEach(t => { t.id = PREFIJO_TAREA_MAS + t.id; t.asignado_dni = usuario.dni; t.fecha = hoy; deps.repo.actualizar('tareas', tareas.indexOf(t), t); tomadas++; });
  }
  elegidos.forEach(c => deps.repo.agregar('tareas', {
    id: (mas ? PREFIJO_TAREA_MAS : 'ant-') + c.socio_id + '-' + hoy, fecha: hoy, sede: usuario.sede, socio_id: 'antiguo-' + c.socio_id, socio_nombre: c.nombre, profe: c.profe,
    tipo: 'Socio antiguo: invitarlo a volver', prioridad: '95', situacion: 'Su plan venció el ' + c.vence.slice(8, 10) + '/' + c.vence.slice(5, 7) + '/' + c.vence.slice(0, 4) + ' y no volvió.',
    accion: 'Mandale un audio corto: preguntale cómo anda, sin reproches ni cuotas, y ofrecele un turno.', ultima_anotacion: '', asignado_dni: usuario.dni,
    pendiente_desde: hoy, estado: 'pendiente', hecha_en: '', intro: '',
  }));
  return elegidos.length + tomadas ? { nuevas: elegidos.length + tomadas } : sinNuevos();
}

function miDia(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const hoy = deps.hoy(), mes = hoy.slice(0, 7);
  const tareas = deps.repo.leer('tareas'), registro = deps.repo.leer('registro'), actividad = deps.repo.leer('actividad');
  const fila = deps.repo.leer('rendimiento').find(r => r.mes === mes && r.dni === usuario.dni);
  const valores = ajustarVentasLargas(Object.assign({}, fila ? JSON.parse(fila.datos) : {}, valoresEnApp(usuario.dni, mes, tareas, registro, actividad, hoy)), usuario.dni, mes, deps.repo.leer('ventas_largas'));
  const propios = {};
  deps.repo.leer('objetivos').filter(o => o.dni === usuario.dni).forEach(o => { propios[o.clave] = Number(o.valor); });
  const suyas = tareas.filter(t => t.asignado_dni === usuario.dni && t.estado !== 'cerrada');
  const esperas = esperasActivas(registro, hoy);
  const pendientes = suyas.filter(t => t.estado === 'pendiente' && String(t.fecha) <= hoy && !seVerificaEnMove(t.tipo) && !esRecordatorio(t.tipo) && !enEspera(t, esperas)).map(t => conDias(t, hoy));
  const atrasadas = pendientes.filter(t => diasHabiles(pendienteDesde(t), hoy) >= 1).length;
  const deHoy = valoresEnAppDia(usuario.dni, hoy, tareas, registro, actividad);
  const racha = rachaDe(usuario.dni, tareas, hoy);
  const hora = Number(new Date(deps.ahora() - 3 * 3600 * 1000).toISOString().slice(11, 13));
  const ordenadas = pendientes.slice().sort(ordenTareas);
  const pedidosProfes = tieneRol(usuario, 'recepcion') ? psDeRecepcion(usuario, usuarios, deps, hoy) : null;
  const anterior = (() => {
    for (let i = 1, d = hoy; i < 8; i++) {
      d = sumarDias(d, -1);
      const n = suyas.filter(t => t.estado === 'hecha' && fechaArgentina(t.hecha_en) === d).length;
      if (n) return n;
    }
    return 0;
  })();
  const delMesReg = registro.filter(r => r.dni === usuario.dni && String(fechaArgentina(r.ts)).indexOf(mes) === 0);
  const delMesCierres = deps.repo.leer('cierres').filter(c => c.dni === usuario.dni && String(c.fecha).indexOf(mes) === 0);
  const medallas = medallasDelMes({
    tareas: valores.tareas_hechas, racha: racha, adelantadas: valores.adelantadas, volvieron: valores.reenganches,
    puente: delMesReg.filter(r => r.resultado !== 'VERIFICADO EN MOVE' && /^(Coordinar|Evaluación sin cargar|Revisar plan|Entrena en otra sede|Revisar profesor)/.test(r.tipo)).length,
    corregidos: delMesReg.filter(r => r.resultado === 'VERIFICADO EN MOVE').length,
    encuestas: delMesCierres.length, redondos: delMesCierres.filter(c => Number(c.pendientes) === 0).length,
  });
  const deMiSede = tareas.filter(t => t.sede === usuario.sede && !esRecordatorio(t.tipo) && !seVerificaEnMove(t.tipo) && t.estado !== 'cerrada');
  return {
    pedidos_profes: pedidosProfes,
    medallas: medallas, volvieron: Number(valores.reenganches) || 0, prioritarias: pendientes.filter(t => nivelDeTarea(t) === 1).length,
    equipo: { hechas: deMiSede.filter(t => t.estado === 'hecha' && fechaArgentina(t.hecha_en) === hoy).length, faltan: deMiSede.filter(t => t.estado === 'pendiente' && String(t.fecha) <= hoy).length },
    roles: rolesDe(usuario), responsable: esResponsableDeSede(usuario, deps), ocultas: ocultasSesion(usuario, deps),
    cobertura: coberturaRecepcionDe(usuario, usuarios, tareas, hoy, recepcionCubierta(deps)), siguiente: ordenadas[0] ? { nombre: ordenadas[0].socio_nombre, situacion: ordenadas[0].situacion } : null, ayer: anterior,
    para_adelantar: suyas.filter(t => t.estado === 'pendiente' && String(t.fecha) > hoy).length, hora_inicio: usuario.hora_inicio || '',
    dias_sin_plan: Number(valores.dias_sin_plan_largo) || 0,
    cartel: cartelDe(usuario, deps), saludo: saludo(usuario.nombre, hora), puntos: calcularPuntos(valores), racha: racha,
    hoy: { hechas: deHoy.hechas, pendientes: pendientes.length, atrasadas: atrasadas, mensajes: deHoy.mensajes, consultas: deHoy.consultas, meta: Math.min(metaDeHoy(usuario, tareas, hoy, horasDeSabado(usuario, usuarios, tareas, hoy, deps)), deHoy.hechas + pendientes.length) },      // no pedir más de lo que hay para hacer
    coach: mensajesCoach(valores, propios, { hoy: hoy, atrasadas: atrasadas, racha: racha }),
    ideas: ideasParaSumar({ valores: valores, objetivos: propios, fecha: hoy, hechoHoy: actividad.filter(a => a.dni === usuario.dni && fechaArgentina(a.ts) === hoy).reduce((o, a) => { o[a.tipo] = (o[a.tipo] || 0) + 1; return o; }, {}) }),
    avisos_condicion: tieneRol(usuario, 'recepcion') && usuario.sede ? avisosCondicionDe(usuario, usuarios, deps, 'recepcion') : [],
    beneficios_avisar: beneficiosParaAvisar(usuario, usuarios, deps),
    ventas_largas: ventasLargasDe(usuario, usuarios, deps), hora_fin: usuario.hora_fin || '', cierre_hecho: deps.repo.leer('cierres').some(c => c.dni === usuario.dni && c.fecha === hoy),
  };
}

// El cartel de que desde el lunes se mide: lo ve cada recepcionista hasta que lo marca como visto (no lo ven quienes administran).
function cartelDe(usuario, deps) {
  if (!tieneRol(usuario, 'recepcion') || tieneRol(usuario, 'admin') || deps.hoy() > CARTEL_HASTA) return null;
  return { clave: CARTEL_INICIO, visto: deps.repo.leer('avisos').some(a => a.dni === usuario.dni && a.clave === CARTEL_INICIO) };
}

function avisoVisto(req, deps) {
  const { usuario } = sesion(req, deps);
  if (texto(req.clave) !== CARTEL_INICIO) falla('datos_invalidos');
  if (!deps.repo.leer('avisos').some(a => a.dni === usuario.dni && a.clave === CARTEL_INICIO)) {
    deps.repo.agregar('avisos', { dni: usuario.dni, clave: CARTEL_INICIO, ts: new Date(deps.ahora()).toISOString(), nombre: usuario.nombre });
  }
  return {};
}

function valoresEnAppDia(dni, hoy, tareas, registro, actividad) {
  const esHoy = ts => fechaArgentina(ts) === hoy;
  return {
    hechas: tareas.filter(t => t.asignado_dni === dni && t.estado === 'hecha' && esHoy(t.hecha_en)).length,
    mensajes: registro.filter(r => r.dni === dni && esHoy(r.ts) && esContactoConSocio(r)).length
      + actividad.filter(a => a.dni === dni && (a.tipo === 'mensaje' || a.tipo === 'aviso_turno') && esHoy(a.ts)).length,
    consultas: actividad.filter(a => a.dni === dni && a.tipo === 'consulta' && esHoy(a.ts)).length,
  };
}

// ---------- Cierre de turno ----------

function cierreGuardar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const animo = Number(req.animo);
  if (!(animo >= 1 && animo <= 5)) falla('datos_invalidos');
  if (agendaSinAvisar(deps, usuarios, usuario).length) falla('avisos_pendientes');
  const nota = v => {
    if (v == null || v === '') return '';
    const n = Number(v);
    if (!(n >= 1 && n <= 5)) falla('datos_invalidos');
    return String(n);
  };
  const sala = nota(req.sala), profes = nota(req.profes), equipo = nota(req.equipo), socios = nota(req.socios);
  const hoy = deps.hoy();
  const tareas = deps.repo.leer('tareas');
  const d = valoresEnAppDia(usuario.dni, hoy, tareas, deps.repo.leer('registro'), deps.repo.leer('actividad'));
  const esperasCierre = esperasActivas(deps.repo.leer('registro'), hoy);
  const pendientes = tareas.filter(t => t.asignado_dni === usuario.dni && t.estado === 'pendiente' && String(t.fecha) <= hoy && !seVerificaEnMove(t.tipo) && !esRecordatorio(t.tipo) && !enEspera(t, esperasCierre)).length;
  const filas = deps.repo.leer('cierres').filter(c => !(c.dni === usuario.dni && c.fecha === hoy));
  filas.push({
    fecha: hoy, ts: new Date(deps.ahora()).toISOString(), dni: usuario.dni, nombre: usuario.nombre, sede: usuario.sede, animo: String(animo),
    respuestas: JSON.stringify(req.respuestas || {}), comentario: texto(req.comentario), hechas: String(d.hechas), pendientes: String(pendientes),
    mensajes: String(d.mensajes), consultas: String(d.consultas), sala: sala, profes: profes, equipo: equipo, socios: socios, lo_mejor: texto(req.lo_mejor).slice(0, 300), pregunta: texto(req.pregunta).slice(0, 120),
  });
  deps.repo.escribir('cierres', filas);
  return {};
}

// Admin y supervisión ven todas las sedes; cada responsable, la suya.
function cierresVer(req, deps) {
  const { usuario } = sesion(req, deps);
  const todas = tieneRol(usuario, 'admin') || tieneRol(usuario, 'supervision');
  if (!todas && !tieneRol(usuario, 'coordinador')) falla('prohibido');
  const desde = sumarDias(deps.hoy(), -14);
  const cierres = deps.repo.leer('cierres').filter(c => c.fecha >= desde && (todas || c.sede === usuario.sede))
    .map(c => Object.assign({}, c, { respuestas: JSON.parse(c.respuestas || '{}') }))
    .sort((a, b) => (b.fecha + b.ts).localeCompare(a.fecha + a.ts));
  return { cierres: cierres, resumen: resumenCierres(cierres) };
}

// Llegada de los profes, medida con su QR. La carga el pipeline cada mañana.
function cargarProfes(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  deps.repo.escribir('profes', req.filas);
  return { filas: req.filas.length };
}

function cargarFichajes(req, deps) {
  exigirClave(req, deps);
  const fecha = texto(req.fecha);
  const buena = f => f && SEDES.indexOf(f.sede) >= 0 && texto(f.id) && texto(f.persona_id) && texto(f.persona) && ['entrada', 'salida'].indexOf(f.momento) >= 0;
  if (!fechaIsoValida(fecha) || !Array.isArray(req.filas) || !req.filas.every(buena)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  const r = fusionarFichajes(deps.repo.leer('fichajes'), req.filas, fecha, ts);
  if (r.cambio) deps.repo.escribir('fichajes', r.filas);
  deps.repo.escribir('fichajes_control', [{ ts: ts }]);
  // Sin el campo reservas no se toca nada: la PC no pudo mirarlas y lo vigente sigue vigente
  if (req.reservas !== undefined) {
    const buenaReserva = f => f && SEDES.indexOf(f.sede) >= 0 && texto(f.id) && texto(f.socio_id) && texto(f.socio) && aMinutoDelDia(f.hora) != null;
    if (!Array.isArray(req.reservas) || !req.reservas.every(buenaReserva)) falla('datos_invalidos');
    const rr = fusionarReservas(deps.repo.leer('reservas_qr'), req.reservas, fecha, ts);
    if (rr.cambio) deps.repo.escribir('reservas_qr', rr.filas);
  }
  return { faltan: req.filas.length };
}

// Las bandas de fichajes y reservas sin QR: cada aviso lo ve quien dice la puerta (Puerta.js), la que trabaja a esa hora.
function contextoFichaje(usuario, deps, usuarios) {
  const inicio = aMinutoDelDia(usuario.hora_inicio), fin = aMinutoDelDia(usuario.hora_fin), m = minutoAhora(deps);
  const recepcion = tieneRol(usuario, 'recepcion');
  const p = puerta(deps, usuarios);
  // en turno: el propio, o el de quien está cubriendo
  const enTurno = (inicio != null && fin != null && m >= inicio && m < fin)
    || (recepcion && p.sedesDe(usuario).some(sede => p.puestos(sede).some(s => s.u.dni === usuario.dni && s.desde <= m && m < s.hasta)));
  return { dni: usuario.dni, recepcion: recepcion, sede: usuario.sede, enTurno: enTurno, hoy: deps.hoy(), ahora: deps.ahora(),
    esMia: f => p.esMia(usuario, { sede: f.sede, hora: f.hora, socio_id: f.socio_id, profe: f.profe }) };
}

function fichajesVer(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const control = deps.repo.leer('fichajes_control')[0];
  const vigente = control && deps.ahora() - Date.parse(control.ts) <= FICHAJES_VIGENCIA_MIN * 60000;
  const m = minutoAhora(deps);
  return {
    filas: vigente ? fichajesVisibles(deps.repo.leer('fichajes'), contextoFichaje(usuario, deps, usuarios)) : [],
    reservas: vigente ? reservasVisibles(deps.repo.leer('reservas_qr'), contextoFichaje(usuario, deps, usuarios), m) : [],
    detenido: control && !vigente && tieneRol(usuario, 'admin') && m >= 390 && m <= 1320 ? control.ts : '',
  };
}

function fichajeMarcar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const que = texto(req.que);
  if (['recordado', 'no_viene'].indexOf(que) < 0) falla('datos_invalidos');
  const filas = deps.repo.leer('fichajes');
  const f = filas.find(x => x.id === texto(req.id));
  if (!f) falla('no_existe');
  const c = contextoFichaje(usuario, deps, usuarios);
  if (!c.recepcion || !c.enTurno || (f.sede !== c.sede && !c.esMia(f)) || f.dni === c.dni) falla('prohibido');
  const ts = new Date(deps.ahora()).toISOString();
  f[que + '_ts'] = ts;
  f[que + '_dni'] = usuario.dni;
  deps.repo.escribir('fichajes', filas);
  return { filas: fichajesVisibles(filas, c) };
}

// recordado: le recordó que escanee, sigue a la vista por si no lo hace. profe y contacto: ya está resuelta.
function reservaMarcar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const que = texto(req.que);
  if (['recordado', 'profe', 'contacto'].indexOf(que) < 0) falla('datos_invalidos');
  const filas = deps.repo.leer('reservas_qr');
  const f = filas.find(x => x.id === texto(req.id));
  if (!f) falla('no_existe');
  const c = contextoFichaje(usuario, deps, usuarios);
  if (!c.recepcion || !c.enTurno || (f.sede !== c.sede && !c.esMia(f))) falla('prohibido');
  const ts = new Date(deps.ahora()).toISOString();
  if (que === 'recordado') { f.recordado_ts = ts; f.recordado_dni = usuario.dni; }
  else { f.resuelta_ts = ts; f.resuelta_dni = usuario.dni; f.resultado = que; f.detalle = texto(req.detalle).slice(0, 300); }
  deps.repo.escribir('reservas_qr', filas);
  return { reservas: reservasVisibles(filas, c, minutoAhora(deps)) };
}

// Lo que contestaron los socios: la PC lo usa para volver a preguntar a la semana cuando hay un tema de salud
function reservasBajar(req, deps) {
  exigirClave(req, deps);
  return { filas: deps.repo.leer('reservas_qr').filter(f => f.resultado === 'contacto' && f.detalle) };
}

function profesVer(req, deps) {
  const { usuario } = sesion(req, deps);
  const sede = sedePermitida(usuario, texto(req.sede), deps);
  return { filas: deps.repo.leer('profes').filter(f => f.sede === sede) };
}

function respaldo(req, deps) {
  exigirClave(req, deps);
  const usuarios = deps.repo.leer('usuarios').map(u => { const c = Object.assign({}, u); delete c.pin_hash; delete c.sal; return c; });
  const out = { usuarios: usuarios };
  ['tareas', 'registro', 'garantia', 'actividad', 'rendimiento', 'objetivos', 'cierres', 'profes', 'fichajes', 'reservas_qr', 'avisos', 'uso', 'agenda', 'agenda_franjas', 'agenda_bloqueos', 'profe_horarios', 'beneficios', 'stock', 'ventas', 'ventas_largas', 'ocupacion', 'proximas', 'liquidacion', 'liq_qr', 'coberturas', 'consulta_estado', 'pases', 'aviso_condicion', 'aviso_dueno', 'liqpro', 'liqpro_mov', 'liqpro_sesiones', 'permisos', 'lectura', 'uso_config', 'mejoras'].forEach(h => { out[h] = deps.repo.leer(h); });
  return out;
}

// Horas: cada día con actividad o caja, por las horas de su turno. No hay fichaje: si un día trabajó distinto, el número no lo sabe.
function eficienciaDelMes(u, mes, valores, uso, registro, filasVentas, deps) {
  const inicio = aMinutoDelDia(u.hora_inicio), fin = aMinutoDelDia(u.hora_fin);
  if (inicio == null || fin == null || fin <= inicio) return null;
  const hoy = deps.hoy();
  const app = {}, caja = {};
  uso.forEach(d => { app[d.fecha] = true; });
  filasVentas.forEach(f => { if (f.dni === u.dni && String(f.fecha).indexOf(mes) === 0) caja[f.fecha] = true; });
  const delDia = f => (f === hoy ? Math.max(0, Math.min(fin, minutoAhora(deps)) - inicio) : fin - inicio);
  const horasDe = dias => Object.keys(dias).reduce((a, f) => a + delDia(f), 0) / 60;
  const conSenal = uso.filter(d => d.con_senal);
  return eficienciaDe({
    horas: horasDe(Object.assign({}, app, caja)), horasApp: horasDe(app), horasCaja: horasDe(caja),
    tareas: marcasDeTrabajo(registro, u.dni).filter(r => delMes(r.ts, mes)).length,
    puntosVenta: calcularPuntos(Object.assign({}, valores, { tareas_hechas: 0, adelantadas: 0 })),
    minutosActivos: conSenal.reduce((a, d) => a + d.activo, 0),
    minutosConSenal: conSenal.reduce((a, d) => a + delDia(d.fecha), 0),
  });
}

function vistaRendimiento(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const mes = /^\d{4}-\d{2}$/.test(texto(req.mes)) ? texto(req.mes) : deps.hoy().slice(0, 7);
  let equipo;
  const coordina = tieneRol(usuario, 'admin') || tieneRol(usuario, 'coordinador');
  if (coordina) {
    if (texto(req.dni)) falla('prohibido');
    const sede = sedePermitida(usuario, texto(req.sede), deps);
    equipo = usuarios.filter(u => u.sede === sede && esVerdad(u.activo) && tieneRol(u, 'recepcion'));
  } else {
    if (texto(req.dni) && normalizarDni(req.dni) !== usuario.dni) falla('prohibido');
    equipo = [usuario];
  }
  const tareas = deps.repo.leer('tareas'), registro = deps.repo.leer('registro'), actividad = deps.repo.leer('actividad');
  const filasUso = veUso(usuario) ? deps.repo.leer('uso') : [];
  const calculado = deps.repo.leer('rendimiento').filter(r => r.mes === mes);
  const objetivos = deps.repo.leer('objetivos');
  const filasVentas = deps.repo.leer('ventas');
  const filasLargas = deps.repo.leer('ventas_largas');
  const filasLiq = deps.repo.leer('liquidacion');
  let actualizado = '';
  const personas = equipo.map(u => {
    const fila = calculado.find(r => r.dni === u.dni);
    if (fila && fila.actualizado > actualizado) actualizado = fila.actualizado;
    const valores = Object.assign({}, fila ? JSON.parse(fila.datos) : {}, valoresEnApp(u.dni, mes, tareas, registro, actividad, deps.hoy()));
    ajustarVentasLargas(valores, u.dni, mes, filasLargas);
    if (valores.consultas && valores.nuevos != null) valores.conversion = Math.min(1, valores.nuevos / valores.consultas);   // hay nuevos que no pasaron por una consulta registrada
    const propios = {};
    objetivos.filter(o => o.dni === u.dni).forEach(o => { propios[o.clave] = Number(o.valor); });
    const puntaje = puntuar(valores, propios);
    const puntos = calcularPuntos(valores);
    if (!coordina) SOLO_COORDINACION.forEach(k => { delete valores[k]; });
    const admin = tieneRol(usuario, 'admin');
    if (!admin) CAMPOS_PLATA_RENDIMIENTO.forEach(k => { delete valores[k]; });
    const out = { dni: u.dni, nombre: u.nombre, turno: u.turno, sede: u.sede, valores: valores, puntaje: puntaje, puntos: puntos, serie: serieTareas(u.dni, mes, tareas), ventas_acreditadas: tieneRol(u, 'recepcion') ? ventasAcreditadasDe(u.dni, mes, filasLargas, usuarios) : null, ventas_dias: ventasDePersona(u.dni, mes, admin, filasVentas), nuevos_meses: liqNuevosPorMes(u.dni, filasLiq, filasVentas, deps.hoy().slice(0, 7)), escalon: liqEscalon(u, mes, deps.hoy(), filasLiq, liqNuevosDeCajas(filasVentas, u.dni, mes) != null ? liqNuevosDeCajas(filasVentas, u.dni, mes) : (valores.nuevos == null ? null : Number(valores.nuevos))) };
    if (!admin && u.dni !== usuario.dni) out.escalon = null;      // el escalón dice cuánto cobra: cada uno el suyo
    if (veUso(usuario)) {
      out.tiempos = tiemposDe(u.dni, mes, registro, u.hora_fin);
      out.uso = usoDelMes(u, mes, filasUso, registro, deps);
    }
    if (tieneRol(usuario, 'admin')) out.eficiencia = eficienciaDelMes(u, mes, valores, out.uso, registro, filasVentas, deps);
    return out;
  }).sort((a, b) => (b.puntaje.total == null ? -1 : b.puntaje.total) - (a.puntaje.total == null ? -1 : a.puntaje.total));
  return { mes: mes, hoy: deps.hoy(), actualizado: actualizado, personas: personas, metricas: METRICAS };
}

function objetivosGuardar(req, deps) {
  const { usuarios } = exigirAdmin(req, deps);
  const dni = normalizarDni(req.dni);
  const valores = req.valores;
  if (!usuarios.some(u => u.dni === dni) || !valores || typeof valores !== 'object') falla('datos_invalidos');
  const claves = Object.keys(valores);
  if (!claves.length || !claves.every(k => METRICAS.some(m => m.clave === k) && Number(valores[k]) >= 0)) falla('datos_invalidos');
  const filas = deps.repo.leer('objetivos').filter(o => !(o.dni === dni && claves.indexOf(o.clave) >= 0));
  claves.forEach(k => filas.push({ dni: dni, clave: k, valor: String(Number(valores[k])) }));
  deps.repo.escribir('objetivos', filas);
  return {};
}

// ---------- Mapa de calor de reservas ----------

function cargarOcupacion(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  deps.repo.escribir('ocupacion', req.filas.map(f => ({
    sede: texto(f.sede), tipo: texto(f.tipo), clave: texto(f.clave), dia: texto(f.dia), hora: texto(f.hora),
    dias: String(f.dias || 0), clases: String(f.clases || 0), cupo: String(f.cupo || 0), reservas: String(f.reservas || 0),
    asistieron: String(f.asistieron || 0), ausentes: String(f.ausentes || 0),
    ocupacion: f.ocupacion == null ? '' : String(f.ocupacion), sin_cupo: String(f.sin_cupo || 0), actualizado: ts,
  })));
  return { filas: req.filas.length };
}

// Franjas con más lugar de ese día: lo que recepción contesta cuando preguntan a qué hora hay menos gente.
// Una franja medida un solo día no se recomienda, y tiene que quedar al menos un lugar libre (Emanuel, 09/11/2026).
const MIN_DIAS_OCUPACION = 2;
function recomendarFranjas(filas, dia, cuantas) {
  return filas
    .filter(f => f.tipo === 'patron' && String(f.clave) === String(dia) && Number(f.cupo) > 0 && f.ocupacion !== ''
      && Number(f.dias) >= MIN_DIAS_OCUPACION && Number(f.cupo) - Number(f.reservas) >= 1)
    .sort((a, b) => (Number(a.ocupacion) - Number(b.ocupacion)) || String(a.hora).localeCompare(String(b.hora)))
    .slice(0, cuantas || 3);
}

function cargarProximas(req, deps) {
  exigirClave(req, deps);
  const desde = texto(req.desde), hasta = texto(req.hasta);
  if (!Array.isArray(req.filas) || !/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  // Se reemplaza solo el tramo que trae el proceso: así una corrida corta (hoy y mañana) no borra la semana.
  // Y la lista de quienes no reservaron solo se pisa en las sedes que vinieron en este envío.
  const sedesSin = req.filas.filter(f => texto(f.tipo) === 'sin_reserva').map(f => texto(f.sede));
  const quedan = deps.repo.leer('proximas').filter(f => {
    if (f.tipo === 'sin_reserva') return sedesSin.indexOf(texto(f.sede)) < 0;
    return !(texto(f.fecha) >= desde && texto(f.fecha) <= hasta);
  });
  req.filas.forEach(f => quedan.push({
    sede: texto(f.sede), tipo: texto(f.tipo), fecha: texto(f.fecha), hora: texto(f.hora),
    clase: texto(f.clase), profe: texto(f.profe), horario_id: texto(f.horario_id),
    cupo: String(f.cupo || 0), reservas: String(f.reservas || 0), nombres: texto(f.nombres), actualizado: ts,
  }));
  deps.repo.escribir('proximas', quedan);
  return { filas: req.filas.length };
}

function ocupacionVer(req, deps) {
  const { usuario } = sesion(req, deps);
  exigirVisible(usuario, 'reservas', deps);
  // Cada sede ve lo suyo; elegir entre sedes, solo administración o quien tiene «todas las sedes» (Emanuel, 30/12/2026)
  const coordina = veTodasLasSedes(usuario, deps);
  const sede = coordina && texto(req.sede) ? texto(req.sede) : usuario.sede;
  if (SEDES.indexOf(sede) < 0) falla('datos_invalidos');
  const todas = deps.repo.leer('ocupacion');
  const filas = todas.filter(f => f.sede === sede);
  const hoy = deps.hoy();
  const dia = (new Date(hoy + 'T12:00:00Z').getUTCDay() + 6) % 7;   // 0 = lunes, como en el proceso de la PC
  // Lo que viene: de hoy para adelante, con los nombres de quienes reservaron cada clase (Emanuel, 10/11/2026).
  const prox = deps.repo.leer('proximas').filter(f => f.sede === sede);
  const franjas = prox.filter(f => f.tipo === 'franja' && texto(f.fecha) >= hoy)
    .sort((a, b) => String(a.fecha + a.hora + a.clase).localeCompare(String(b.fecha + b.hora + b.clase)));
  return {
    sede: sede, hoy: hoy, dia: dia,
    actualizado: filas.length ? filas[0].actualizado : '',
    patron: filas.filter(f => f.tipo === 'patron'),
    meses: filas.filter(f => f.tipo === 'mes'),
    recomendadas: recomendarFranjas(filas, dia, 3),
    proximas: franjas,
    sin_reserva: prox.filter(f => f.tipo === 'sin_reserva'),
    proximas_actualizado: prox.length ? prox[0].actualizado : '',
    sedes: coordina ? SEDES : [sede],
  };
}

function cargarRendimiento(req, deps) {
  exigirClave(req, deps);
  const mes = texto(req.mes);
  if (!/^\d{4}-\d{2}$/.test(mes) || !Array.isArray(req.filas)) falla('datos_invalidos');
  const dnis = req.filas.map(f => texto(f && f.dni));
  if (dnis.some(d => !d)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  const filas = deps.repo.leer('rendimiento').filter(r => !(r.mes === mes && dnis.indexOf(r.dni) >= 0));
  req.filas.forEach(f => filas.push({ mes: mes, dni: texto(f.dni), datos: JSON.stringify(f.datos || {}), actualizado: ts }));
  deps.repo.escribir('rendimiento', filas);
  return { filas: req.filas.length };
}

// ---------- Administración ----------

const ROLES = ['recepcion', 'coordinador', 'admin', 'supervision', 'profe'];   // profe: también los kinesiólogos (Profes.js)

function exigirAdmin(req, deps) {
  const s = sesion(req, deps);
  if (!tieneRol(s.usuario, 'admin')) falla('prohibido');
  return s;
}

function nuevoPin(u, deps) {
  const pin = generarPin(deps.aleatorio);
  u.sal = deps.aleatorio(16);
  u.pin_hash = hashPin(pin, u.sal, deps.props.PIMIENTA, deps.sha256);
  u.debe_cambiar_pin = 'true';
  u.intentos = '0';
  u.bloqueado_hasta = '';
  return pin;
}

function usuariosCargar(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.usuarios)) falla('datos_invalidos');
  const lista = req.usuarios.map(x => ({
    dni: normalizarDni(x && x.dni), nombre: texto(x && x.nombre), sede: texto(x && x.sede),
    turno: texto(x && x.turno), roles: rolesDe({ roles: x && x.roles }), hora_inicio: texto(x && x.hora_inicio), hora_fin: texto(x && x.hora_fin),
  }));
  const valido = x => x.dni && x.nombre && SEDES.indexOf(x.sede) >= 0 && TURNOS.indexOf(x.turno) >= 0 &&
    x.roles.length && x.roles.every(r => ROLES.indexOf(r) >= 0);
  if (!lista.every(valido)) falla('datos_invalidos');
  const usuarios = deps.repo.leer('usuarios');
  const pines = [];
  for (const x of lista) {
    let u = usuarios.find(v => v.dni === x.dni);
    if (!u) {
      u = { dni: x.dni, activo: 'true' };
      usuarios.push(u);
      pines.push({ dni: x.dni, pin: nuevoPin(u, deps) });
    }
    u.nombre = x.nombre;
    u.sede = x.sede;
    u.turno = x.turno;
    u.roles = x.roles.join(',');
    if (x.hora_inicio) u.hora_inicio = x.hora_inicio;
    if (x.hora_fin) u.hora_fin = x.hora_fin;
  }
  deps.repo.escribir('usuarios', usuarios);
  return { pines: pines };
}

function pinRegenerar(req, deps) {
  const { usuarios } = exigirAdmin(req, deps);
  const u = usuarios.find(v => v.dni === normalizarDni(req.dni));
  if (!u) falla('no_existe');
  const pin = nuevoPin(u, deps);
  deps.repo.escribir('usuarios', usuarios);
  return { pin: pin };
}

function usuariosListar(req, deps) {
  const { usuarios } = exigirAdmin(req, deps);
  const ahora = deps.ahora();
  return usuarios.map(u => ({
    dni: u.dni, nombre: u.nombre, sede: u.sede, turno: u.turno, roles: rolesDe(u),
    activo: esVerdad(u.activo), bloqueado: Number(u.bloqueado_hasta) > ahora, ocultas: ocultasDe(u, deps), lectura: lectPuede(u, deps), lectura_todas: lectTodas(u, deps),
  }));
}

function usuarioActivo(req, deps) {
  const { usuarios } = exigirAdmin(req, deps);
  const u = usuarios.find(v => v.dni === normalizarDni(req.dni));
  if (!u) falla('no_existe');
  u.activo = String(req.activo === true || esVerdad(req.activo));
  deps.repo.escribir('usuarios', usuarios);
  return {};
}

const ACCIONES = {
  login: login,
  cambiar_pin: cambiarPin,
  mis_tareas: misTareas,
  completar_dia: completarDia,
  marcar: marcar,
  contacto_extra: contactoExtra,
  aviso_condicion_responder: (r, d) => avisoCondicionResponder(r, d),
  // Propuestas de mejora (Mejoras.js)
  mejora_enviar: (r, d) => mejoraEnviar(r, d),
  mejoras_mias: (r, d) => mejorasMias(r, d),
  mejoras_ver: (r, d) => mejorasVer(r, d),
  mejora_resolver: (r, d) => mejoraResolver(r, d),
  // Talentos (Talentos.js, 15/12/2026): recepción solo carga; coordinación, supervisión y administración ven todo
  tal_cargar: (r, d) => talCargar(r, d),
  tal_mios: (r, d) => talMios(r, d),
  tal_ver: (r, d) => talVer(r, d),
  tal_guardar: (r, d) => talGuardar(r, d),
  tal_etapa: (r, d) => talEtapa(r, d),
  tal_entrevista: (r, d) => talEntrevista(r, d),
  tal_borrar: (r, d) => talBorrar(r, d),
  tal_ia: (r, d) => talIa(r, d),
  tal_importar: (r, d) => talImportar(r, d),
  tal_doc_subir: (r, d) => talDocSubir(r, d),
  tal_doc_ver: (r, d) => talDocVer(r, d),
  tal_doc_estado: (r, d) => talDocEstado(r, d),
  aviso_dueno_responder: (r, d) => avisoDuenoResponder(r, d),
  contacto_extra_socios: contactoExtraSocios,
  cargar_tareas: cargarTareas,
  reasignar_tareas: reasignarTareas,
  tarjetas_duda: (r, d) => tarjetasDuda(r, d),
  beneficios_autorizar: (r, d) => beneficiosAutorizar(r, d),
  cargar_coberturas: (r, d) => cargarCoberturas(r, d),
  cubre_marcar_clase: (r, d) => cubreMarcarClasePc(r, d),
  bajar_registro: bajarRegistro,
  usuarios_resumen: usuariosResumen,
  sede: vistaSede,
  reasignar: reasignar,
  tareas_de: tareasDe,
  registrar: registrar,
  mi_dia: miDia,
  cierre_guardar: cierreGuardar,
  cierres_ver: cierresVer,
  respaldo: respaldo,
  cargar_profes: cargarProfes,
  profes_ver: profesVer,
  cargar_fichajes: cargarFichajes,
  fichajes_ver: fichajesVer,
  fichaje_marcar: fichajeMarcar,
  reserva_marcar: reservaMarcar,
  aviso_visto: avisoVisto,
  reservas_bajar: reservasBajar,
  servidor_ver: servidorVer,
  rendimiento: vistaRendimiento,
  objetivos_guardar: objetivosGuardar,
  cargar_rendimiento: cargarRendimiento,
  cargar_ocupacion: cargarOcupacion,
  cargar_proximas: cargarProximas,
  ocupacion_ver: ocupacionVer,
  garantia_crear: garantiaCrear,
  garantia_decidir: garantiaDecidir,
  usuarios_cargar: usuariosCargar,
  pin_regenerar: pinRegenerar,
  usuarios_listar: usuariosListar,
  usuario_activo: usuarioActivo,
  usuario_permisos: usuarioPermisos,
  // Solo lectura para coordinación (Lectura.js)
  usuario_lectura: (r, d) => usuarioLectura(r, d),
  lectura_entrar: (r, d) => lecturaEntrar(r, d),
  lectura_todas_pc: (r, d) => lecturaTodasPC(r, d),
  lectura: (r, d) => lecturaVer(r, d),
  uso: registrarUso,
  beneficio_crear: beneficioCrear,
  beneficio_decidir: beneficioDecidir,
  beneficio_avisado: beneficioAvisado,
  beneficios_borrar: beneficiosBorrar,
  beneficios_combos: beneficiosCombosVer,
  beneficio_combo: beneficioCombo,
  beneficio_consumo: beneficioConsumo,
  cargar_beneficios: cargarBeneficios,
  cargar_ventas: cargarVentas,
  cargar_ventas_largas: cargarVentasLargas,
  venta_larga_pedir: ventaLargaPedir,
  venta_larga_confirmar: ventaLargaConfirmar,
  venta_larga_responder: ventaLargaResponder,
  venta_larga_decidir: ventaLargaDecidir,
  // PulsoMOVE Profes (Profes.js). Se llaman al momento del pedido: así no importa en qué orden carga Apps Script los archivos
  cargar_profe_tareas: (r, d) => cargarProfeTareas(r, d),
  cargar_profe_planes_hechos: (r, d) => cargarProfePlanesHechos(r, d),
  profe_tareas: (r, d) => profeTareas(r, d),
  panel_control: (r, d) => panelControl(r, d),
  dia_recepcion: (r, d) => diaDeRecepcion(r, d),
  panel_registro: (r, d) => panelRegistro(r, d),
  profe_marcar: (r, d) => profeMarcar(r, d),
  cargar_profe_reeval: (r, d) => cargarProfeReeval(r, d),
  profe_pedir_reeval: (r, d) => profePedirReeval(r, d),
  profe_posponer_reeval: (r, d) => profePosponerReeval(r, d),
  profe_ya_reevaluada: (r, d) => profeYaReevaluada(r, d),
  profe_reeval_quitar: (r, d) => profeReevalQuitar(r, d),
  cargar_profe_revision: (r, d) => cargarProfeRevision(r, d),
  profe_responder_revision: (r, d) => profeResponderRevision(r, d),
  profe_otra_situacion: (r, d) => profeOtraSituacion(r, d),
  profe_adelantar: (r, d) => profeAdelantar(r, d),
  profe_deshacer: (r, d) => profeDeshacer(r, d),
  profe_no_es_mio: (r, d) => profeNoEsMio(r, d),
  profe_plan_extra: (r, d) => profePlanExtra(r, d),
  profe_plan_extra_todos: (r, d) => profePlanExtraTodos(r, d),
  cargar_profe_auditoria: (r, d) => cargarProfeAuditoria(r, d),
  profe_auditoria_marcar: (r, d) => profeAuditoriaMarcar(r, d),
  profe_auditoria_marcadas: (r, d) => profeAuditoriaMarcadas(r, d),
  profe_por_verificar: (r, d) => profePorVerificar(r, d),
  verificar_profe: (r, d) => verificarProfe(r, d),
  evaluaciones_cargadas: (r, d) => evaluacionesCargadas(r, d),
  cargar_profe_coordinacion: (r, d) => cargarProfeCoordinacion(r, d),
  cargar_profe_horarios: (r, d) => cargarProfeHorarios(r, d),
  cargar_profe_sabados: (r, d) => cargarProfeSabados(r, d),
  profe_horarios_guardar: (r, d) => profeHorariosGuardar(r, d),
  profe_sabados_guardar: (r, d) => profeSabadosGuardar(r, d),
  profe_sabados_generar: (r, d) => profeSabadosGenerar(r, d),
  profe_feriado: (r, d) => profeFeriado(r, d),
  profe_rotacion_guardar: (r, d) => profeRotacionGuardar(r, d),
  profe_tarea_mes_marcar: (r, d) => profeTareaMesMarcar(r, d),
  profe_tareas_mes_guardar: (r, d) => profeTareasMesGuardar(r, d),
  cargar_profe_liq: (r, d) => cargarProfeLiq(r, d),
  profe_ausencia_guardar: (r, d) => profeAusenciaGuardar(r, d),
  profe_ausencias: (r, d) => profeAusencias(r, d),
  cargar_profe_estado: (r, d) => cargarProfeEstado(r, d),
  profe_estado: (r, d) => profeEstado(r, d),
  cargar_profe_planilla: (r, d) => cargarProfePlanilla(r, d),
  // Panel de Dirección (Direccion.js): solo para quien está en DIRECCION_DNI
  cargar_direccion: (r, d) => cargarDireccion(r, d),
  direccion_ver: (r, d) => direccionVer(r, d),
  direccion_lista: (r, d) => direccionLista(r, d),
  direccion_socio: (r, d) => direccionSocio(r, d),
  profe_planilla_ediciones: (r, d) => profePlanillaEdiciones(r, d),
  planilla_vacaciones_tarjetas: (r, d) => planillaVacacionesDeTarjetas(r, d),
  profe_planilla: (r, d) => profePlanilla(r, d),
  profe_planilla_editar: (r, d) => profePlanillaEditar(r, d),
  // Liquidación de recepción (Liquidacion.js)
  liquidacion_ver: (r, d) => liquidacionVer(r, d),
  coberturas_ver: (r, d) => coberturasVer(r, d),
  ranking_ver: (r, d) => rankVer(r, d),
  ranking_profes: (r, d) => rankingProfes(r, d),
  consultas_ver: (r, d) => consultasVer(r, d),
  consulta_actualizar: (r, d) => consultaActualizar(r, d),
  tarea_telefono: (r, d) => tareaTelefono(r, d),
  uso_compactar: (r, d) => usoCompactar(r, d),
  pase_ver: (r, d) => paseVer(r, d),
  pase_guardar: (r, d) => paseGuardar(r, d),
  pase_leido: (r, d) => paseLeido(r, d),
  resumen_semanal: (r, d) => resumenSemanal(r, d),
  cobertura_guardar: (r, d) => coberturaGuardar(r, d),
  cobertura_borrar: (r, d) => coberturaBorrar(r, d),
  liquidacion_guardar: (r, d) => liquidacionGuardar(r, d),
  liquidacion_config_guardar: (r, d) => liquidacionConfigGuardar(r, d),
  liquidacion_horas_guardar: (r, d) => liquidacionHorasGuardar(r, d),
  cargar_liquidacion: (r, d) => cargarLiquidacion(r, d),
  liquidacion_auditar: (r, d) => liquidacionAuditar(r, d),
  cargar_liq_qr: (r, d) => cargarLiqQr(r, d),
  // Chat del equipo (Chat.js)
  chat_personas: (r, d) => chatPersonas(r, d),
  chat_listar: (r, d) => chatListar(r, d),
  chat_novedad: (r, d) => chatNovedad(r, d),
  chat_ver: (r, d) => chatVer(r, d),
  chat_leido: (r, d) => chatLeido(r, d),
  chat_imagen: (r, d) => chatImagen(r, d),
  chat_enviar: (r, d) => chatEnviar(r, d),
  chat_agregar: (r, d) => chatAgregar(r, d),
  // Lista de espera (ListaEspera.js)
  espera_ver: (r, d) => esperaVer(r, d),
  espera_hoy: (r, d) => esperaHoy(r, d),
  espera_mensaje: (r, d) => esperaMensaje(r, d),
  espera_historial: (r, d) => esperaHistorial(r, d),
  espera_alta: (r, d) => esperaAlta(r, d),
  espera_actualizar: (r, d) => esperaActualizar(r, d),
  espera_pase: (r, d) => esperaPase(r, d),
  espera_resultado: (r, d) => esperaResultado(r, d),
  espera_candidatos: (r, d) => esperaCandidatos(r, d),
  espera_ofrecer: (r, d) => esperaOfrecer(r, d),
  espera_oferta_resolver: (r, d) => esperaOfertaResolver(r, d),
  espera_beneficio: (r, d) => esperaBeneficio(r, d),
  espera_beneficios_de: (r, d) => esperaBeneficiosDe(r, d),
  espera_metricas: (r, d) => esperaMetricas(r, d),
  espera_config_guardar: (r, d) => esperaConfigGuardar(r, d),
  cargar_espera: (r, d) => cargarEspera(r, d),
  cargar_espera_evidencia: (r, d) => cargarEsperaEvidencia(r, d),
  // Pedidos de coordinación (Pedidos.js)
  pedidos_mios: (r, d) => pedidosMios(r, d),
  pedidos_ver: (r, d) => pedidosVer(r, d),
  // Lista de precios de recepción (Precios.js)
  precios_ver: (r, d) => preciosVer(r, d),
  precios_guardar: (r, d) => preciosGuardar(r, d),
  precios_borrar: (r, d) => preciosBorrar(r, d),
  precios_inicial: (r, d) => preciosInicial(r, d),
  precios_cargar_inicial: (r, d) => preciosCargarInicial(r, d),
  precios_editores_guardar: (r, d) => preciosEditoresGuardar(r, d),
  calendario_ver: (r, d) => calendarioVer(r, d),
  mis_coberturas: (r, d) => misCoberturas(r, d),
  agenda_dia: (r, d) => agendaDia(r, d),
  agenda_socios: (r, d) => agendaSocios(r, d),
  cargar_socios_sede: (r, d) => cargarSociosSede(r, d),
  agenda_guardar: (r, d) => agendaGuardar(r, d),
  agenda_corregir: (r, d) => agendaCorregir(r, d),
  agenda_estado: (r, d) => agendaEstado(r, d),
  agenda_reprogramar: (r, d) => agendaReprogramar(r, d),
  agenda_avisos: (r, d) => agendaAvisos(r, d),
  agenda_aviso: (r, d) => agendaAviso(r, d),
  agenda_ingreso: (r, d) => agendaIngreso(r, d),
  agenda_bloqueos_ver: (r, d) => agendaBloqueosVer(r, d),
  agenda_bloqueo_guardar: (r, d) => agendaBloqueoGuardar(r, d),
  agenda_franjas_ver: (r, d) => agendaFranjasVer(r, d),
  agenda_franjas_guardar: (r, d) => agendaFranjasGuardar(r, d),
  agenda_franjas_cargar: (r, d) => agendaFranjasCargar(r, d),
  pedido_guardar: (r, d) => pedidoGuardar(r, d),
  pedido_borrar: (r, d) => pedidoBorrar(r, d),
  pedido_hecho: (r, d) => pedidoHecho(r, d),
  pedido_item_agregar: (r, d) => pedidoItemAgregar(r, d),
  pedido_item_quitar: (r, d) => pedidoItemQuitar(r, d),
  // Liquidación de profes y kinesiología (LiqProfes.js)
  liqpro_ver: (r, d) => liqproVer(r, d),
  kine_ver: (r, d) => kineSesionesVer(r, d),
  liqpro_config_guardar: (r, d) => liqproConfigGuardar(r, d),
  liqpro_persona_guardar: (r, d) => liqproPersonaGuardar(r, d),
  liqpro_liquidar: (r, d) => liqproLiquidar(r, d),
  liqpro_entreno: (r, d) => liqproEntreno(r, d),
  liqpro_reclamo: (r, d) => liqproReclamo(r, d),
  liqpro_reclamo_resolver: (r, d) => liqproReclamoResolver(r, d),
  liqpro_sesion_guardar: (r, d) => liqproSesionGuardar(r, d),
  liqpro_sesion_borrar: (r, d) => liqproSesionBorrar(r, d),
  liqpro_sesiones_confirmar: (r, d) => liqproSesionesConfirmar(r, d),
  cargar_liqpro_mov: (r, d) => cargarLiqproMov(r, d),
  cargar_liqpro_config: (r, d) => cargarLiqproConfig(r, d),
  cargar_liqpro_sesiones: (r, d) => cargarLiqproSesiones(r, d),
  // Pendientes con socios (Pendientes.js)
  socio_pendiente_socios: (r, d) => socioPendienteSocios(r, d),
  socio_pendiente_anotar: (r, d) => socioPendienteAnotar(r, d),
  cargar_pendientes_recepcion: (r, d) => cargarPendientesRecepcion(r, d),
  socio_pendiente_resolver: (r, d) => socioPendienteResolver(r, d),
  socio_pendiente_derivar: (r, d) => socioPendienteDerivar(r, d),
  // Entrenamiento: atletas, planes y la IA (Entrenamiento.js)
  entr_atletas: (r, d) => entrAtletas(r, d),
  entr_atleta_guardar: (r, d) => entrAtletaGuardar(r, d),
  entr_atleta_borrar: (r, d) => entrAtletaBorrar(r, d),
  entr_planes: (r, d) => entrPlanes(r, d),
  entr_plan_guardar: (r, d) => entrPlanGuardar(r, d),
  entr_plan_borrar: (r, d) => entrPlanBorrar(r, d),
  entr_plan_enviado: (r, d) => entrPlanEnviado(r, d),
  entr_planes_pc: (r, d) => entrPlanesPc(r, d),
  entr_ia: (r, d) => entrIa(r, d),
  cargar_socios_move: (r, d) => cargarSociosMove(r, d),
  cargar_socio_servicio: (r, d) => cargarSocioServicio(r, d),
  cargar_plan_entrenamiento: (r, d) => cargarPlanEntrenamiento(r, d),
  entr_socios_move: (r, d) => entrSociosMove(r, d),
  entr_atleta_importar: (r, d) => entrAtletaImportar(r, d),
  entr_plantillas: (r, d) => entrPlantillas(r, d),
  entr_plan_plantilla: (r, d) => entrPlanPlantilla(r, d),
  entr_plantilla_usar: (r, d) => entrPlantillaUsar(r, d),
  entr_clave_estado: (r, d) => entrClaveEstado(r, d),
  entr_clave_guardar: (r, d) => entrClaveGuardar(r, d),
  entr_clave_borrar: (r, d) => entrClaveBorrar(r, d),
  entr_clave_probar: (r, d) => entrClaveProbar(r, d),
};

// Las pantallas que solo miran no esperan turno: un pedido trabado no las frena. Lista cerrada: lo que no esté acá espera.
// Respaldo, bajadas y lo que usan los procesos de la PC siguen con turno porque necesitan los datos completos y sin cambios a mitad.
const SOLO_LECTURA = ['panel_control', 'dia_recepcion', 'mis_tareas', 'mi_dia', 'contacto_extra_socios', 'sede', 'tareas_de', 'rendimiento', 'cierres_ver', 'profes_ver', 'fichajes_ver', 'usuarios_listar', 'servidor_ver', 'ocupacion_ver', 'profe_tareas', 'profe_estado', 'profe_planilla', 'profe_plan_extra_todos', 'liquidacion_ver', 'liqpro_ver', 'kine_ver', 'coberturas_ver', 'ranking_ver', 'ranking_profes', 'resumen_semanal', 'consultas_ver', 'pase_ver', 'chat_personas', 'chat_listar', 'chat_ver', 'chat_imagen', 'chat_novedad', 'pedidos_mios', 'pedidos_ver', 'precios_ver', 'mejoras_mias', 'mejoras_ver', 'espera_ver', 'espera_mensaje', 'espera_historial', 'espera_candidatos', 'espera_beneficios_de', 'espera_metricas', 'socio_pendiente_socios', 'lectura', 'calendario_ver', 'mis_coberturas', 'agenda_dia', 'agenda_socios', 'agenda_franjas_ver', 'agenda_avisos', 'entr_atletas', 'entr_planes', 'entr_ia', 'entr_clave_estado', 'entr_clave_probar', 'entr_socios_move', 'entr_plantillas', 'direccion_ver', 'direccion_lista', 'direccion_socio'];   // agenda_avisos solo lee (la web la pide en cada carga de Hoy): no tiene que hacer cola
const ESPERA_TURNO_MS = 20000;
// Freno a los intentos de entrar: no pueden dejar a todas las sedes esperando turno
const ACCIONES_ENTRADA = ['login', 'lectura_entrar'];
const MAX_ENTRADAS_MINUTO = 120;
const FALLOS_TTL_SEG = 15 * 60;
const PEDIDO_LENTO_MS = 15000;
// Hojas de cada pantalla pesada: se traen juntas, en un solo viaje (Hojas.js, precargar). Si falta alguna, se lee sola igual.
const HOJAS_AGENDA = ['usuarios', 'profe_tareas', 'profe_horarios', 'profe_sabados', 'profe_feriados', 'profe_rotacion', 'profe_ausencias', 'coberturas'];
const PRECARGA = {
  'profe_tareas:agenda': HOJAS_AGENDA,
  'profe_tareas:equipo': HOJAS_AGENDA.concat(['profe_revision', 'profe_coord', 'profe_dias', 'profe_tmes', 'profe_tmes_hechas', 'socio_pendientes', 'profe_auditoria', 'profe_puntajes', 'profe_liq', 'tareas', 'registro']),
  'profe_tareas:mio': ['usuarios', 'profe_tareas', 'profe_coord', 'profe_reeval', 'reeval_pospuestas', 'profe_planilla', 'aviso_dueno', 'profe_revision', 'profe_dias', 'tareas', 'profe_auditoria', 'profe_puntajes', 'profe_sabados', 'profe_tmes', 'profe_tmes_hechas', 'registro', 'profe_liq', 'profe_ausencias', 'profe_estado', 'socio_pendientes', 'profe_horarios', 'proximas', 'ocupacion'],
  panel_control: ['usuarios', 'profe_tareas', 'profe_auditoria', 'tareas', 'registro', 'uso', 'liqpro', 'profe_ausencias', 'socio_pendientes', 'profe_coord', 'uso_config', 'profe_tmes', 'profe_tmes_hechas'],
  sede: ['usuarios', 'tareas', 'registro', 'uso', 'coberturas', 'profe_ausencias', 'garantia', 'ventas_largas', 'beneficios', 'stock', 'ventas'],
  calendario_ver: ['usuarios', 'agenda', 'profe_horarios', 'profe_ausencias', 'coberturas', 'profe_sabados', 'profe_feriados'],
};

function accionesDeLectura() {
  return SOLO_LECTURA;
}

// Atiende un pedido. `am` trae lo que depende de Google, para poder probarlo sin Google.
function atenderPedido(req, am) {
  const accion = req && typeof req.accion === 'string' ? req.accion.slice(0, 40) : '';
  const inicio = am.ahora();
  const anotarSiTardo = () => {
    const ms = am.ahora() - inicio;
    if (ms >= PEDIDO_LENTO_MS) am.anotar({ evento: 'lento', accion: accion, dueno: '', ms: ms });
  };
  // Preguntar si se registran horas (sin minutos que guardar) no escribe nada: no hace fila
  const sinMinutos = () => ['activos', 'quieta', 'otra'].every(k => !req[k] || !req[k].length);
  if (SOLO_LECTURA.indexOf(accion) >= 0 || (accion === 'uso' && sinMinutos())) {
    try {
      const deps = am.deps();
      const hojas = PRECARGA[accion === 'profe_tareas' && req.parte ? accion + ':' + req.parte : accion];
      if (hojas && deps.repo.precargar) deps.repo.precargar(hojas);
      return manejar(req, deps);
    } catch (e) {
      return { ok: false, error: 'interno' };
    } finally {
      anotarSiTardo();
    }
  }
  // Traer a la Agenda lo que se cargó en los calendarios de Google: lee Google fuera del turno y después toma el suyo (Hojas.js)
  if (accion === 'agenda_traer_google' && am.tomarTurno && typeof agendaTraerDeGoogle === 'function') {
    try { exigirClave(req, am.deps()); } catch (e) { return { ok: false, error: 'prohibido' }; }
    try { return agendaTraerDeGoogle(req, am); } catch (e) { return { ok: false, error: 'interno', detalle: String((e && e.message) || e).slice(0, 200) }; }
  }
  // Entradas: se frenan antes de pedir turno (sin contador en el entorno no se aplica nada)
  const frenar = !!am.contador && ACCIONES_ENTRADA.indexOf(accion) >= 0;
  const dniEntrada = frenar ? normalizarDni(req.dni).slice(0, 12) : '';
  if (frenar) {
    if (dniEntrada && am.contador.leer('fallos:' + dniEntrada) >= MAX_INTENTOS) return { ok: false, error: 'bloqueado' };
    if (am.contador.sumar('entradas:' + Math.floor(inicio / 60000), 120) > MAX_ENTRADAS_MINUTO) {
      am.anotar({ evento: 'ocupado', accion: accion, dueno: 'tope de entradas por minuto', ms: am.ahora() - inicio });
      return { ok: false, error: 'ocupado' };
    }
  }
  if (!am.tomarTurno()) {
    am.anotar({ evento: 'ocupado', accion: accion, dueno: am.dueno(), ms: am.ahora() - inicio });
    return { ok: false, error: 'ocupado' };
  }
  try {
    am.marcarDueno(accion);
    const r = manejar(req, am.deps());
    am.guardar();
    if (frenar && dniEntrada) {
      if (r.ok) am.contador.borrar('fallos:' + dniEntrada);
      else if (r.error === 'credenciales') am.contador.sumar('fallos:' + dniEntrada, FALLOS_TTL_SEG);
    }
    return r;
  } catch (e) {
    return { ok: false, error: 'interno' };
  } finally {
    am.soltarTurno();
    anotarSiTardo();
  }
}

// Lo que el servidor anotó sobre demoras: quién tenía el turno cuando otro no pudo entrar.
function servidorVer(req, deps) {
  exigirClave(req, deps);
  return { filas: deps.repo.leer('servidor').slice(-50) };
}

function manejar(req, deps) {
  try {
    if (!req || typeof req !== 'object' || !Object.prototype.hasOwnProperty.call(ACCIONES, req.accion)) falla('datos_invalidos');
    return { ok: true, data: ACCIONES[req.accion](req, deps) };
  } catch (e) {
    if (e instanceof ErrorApi) return { ok: false, error: e.codigo };
    const r = { ok: false, error: 'interno' };
    // Solo la computadora que carga (la que tiene la clave de carga) recibe el detalle, para poder diagnosticar
    try {
      if (req && typeof req.clave === 'string' && deps.props && deps.props.CLAVE_CARGA && igualSeguro(req.clave, deps.props.CLAVE_CARGA)) {
        r.detalle = String((e && e.message) || e).slice(0, 300);
      }
    } catch (x) { /* nada */ }
    return r;
  }
}
