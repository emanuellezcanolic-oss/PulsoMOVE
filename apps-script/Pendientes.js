// PulsoMOVE · Pendientes con socios (Emanuel, 25/11/2026).
// Un socio le pide algo al profe («cambiar la fecha de evaluación», «marcarle la planificación») y hoy se olvida.
// El profe (o recepción, para el profe del socio) lo anota y aparece todos los días en su lista hasta que lo marque «Hecho»
// o «No corresponde» (con motivo). Si pasan más de 3 días hábiles sin resolver, coordinación lo ve con un aviso amable.
// Si el socio es de otro profe, el pedido se le puede derivar al profe dueño (le llega a él) o hacerlo uno mismo.
// Cuenta como tarea hecha del profe cuando la resuelve, pero no baja nada mientras está pendiente: no entra en los planes del día
// (ni en el modo concentrado, ni en el día completo, ni en ningún porcentaje).

const PS_DIAS_AVISO = 3;            // días hábiles sin resolver → coordinación lo ve
const PS_QUE_MAX = 200;
const PS_MOTIVO_MAX = 200;
const PS_DIAS_GUARDAR = 120;        // lo resuelto se guarda 4 meses (para contar lo hecho del mes y ver el historial)
const PS_ESTADOS = ['pendiente', 'hecho', 'no_corresponde'];
// Si lo que se pidió es un plan, recordar que existe «Plan extra» (así le cuenta a quien lo hizo)
const PS_ES_PLAN = /\bplan(es|ificaci[oó]n)?\b|\brutina/i;

// Lo que un profe le pide a recepción (Emanuel, 14/12/2026). socio: 'si' (obligatorio) | 'no' | 'opcional'.
const PS_CATEGORIAS = {
  mensaje: { nombre: 'Mandarle un mensaje a un socio', socio: 'si' },
  turno: { nombre: 'Coordinar un turno o una evaluación', socio: 'si' },
  cobro: { nombre: 'Cobro o renovación', socio: 'si' },
  sede: { nombre: 'Materiales, limpieza o algo de la sede', socio: 'no' },
  otro: { nombre: 'Otra cosa', socio: 'opcional' },
  planilla: { nombre: 'Corregir la planilla', socio: 'opcional' },
};

// Lo que recepción resuelve cuenta como tarea hecha suya (Emanuel, 14/12/2026). Entra como «Contacto extra»: suma en las hechas
// (mi mes, puntos, racha, ranking) sin tocar el total ni el % de cumplimiento. «No se pudo» no suma; «Deshacer» la saca.
const PS_TIPO_HECHO = TIPO_CONTACTO_EXTRA + ' · Pedido de profe';

function psContarEnRecepcion(deps, usuario, p, hoy) {
  const id = 'pp-' + p.id;
  const tareas = deps.repo.leer('tareas');
  const resto = tareas.filter(t => t.id !== id);
  if (p.estado !== 'hecho' || !tieneRol(usuario, 'recepcion')) {
    if (resto.length < tareas.length) deps.repo.escribir('tareas', resto);
    return;
  }
  if (resto.length < tareas.length) return;
  const nombre = (PS_CATEGORIAS[p.categoria] || {}).nombre || '';
  deps.repo.agregar('tareas', {
    id: id, fecha: hoy, sede: p.sede, socio_id: 'extra-' + (p.socio_id || 'pedido'), socio_nombre: p.socio_nombre || nombre, profe: p.creado_nombre,
    tipo: PS_TIPO_HECHO, prioridad: '3', situacion: 'Pedido de ' + String(p.creado_nombre).split(' ')[0] + ': ' + p.que, accion: nombre,
    ultima_anotacion: '', asignado_dni: usuario.dni, pendiente_desde: hoy, estado: 'hecha', hecha_en: p.resuelto_ts, intro: '',
  });
}

const psHayRecepcion = (usuarios, sede, turno) => usuarios.some(u => esVerdad(u.activo) && tieneRol(u, 'recepcion') && u.sede === sede && (!turno || u.turno === turno));

// Lo pedido a recepción lo ve UNA sola (Puerta.js): donde el socio asiste casi siempre; si no, la del turno del profe que pide.
const psTarjeta = p => ({ sede: p.sede, socio_id: p.socio_id, turno: p.turno });
function psVeRecepcion(u, p, pu) {
  return p.para === 'recepcion' && tieneRol(u, 'recepcion') && pu.esMia(u, psTarjeta(p));
}

function psAnotarDudas(deps, usuarios, filas) {
  if (!filas.length) return;
  const pu = puerta(deps, usuarios), dudas = [];
  filas.forEach(f => {
    const d = pu.duenoDe(psTarjeta(f));
    if (d.duda && d.u) dudas.push({ id: f.id, clase: 'Pedido de un profe', sede: f.sede, socio_nombre: f.socio_nombre, dni: d.u.dni });
  });
  anotarDudas(deps, dudas);
}

// Lo de recepción: lo abierto y lo resuelto hoy. Solo lee.
function psDeRecepcion(usuario, usuarios, deps, hoy) {
  const pu = puerta(deps, usuarios);
  const mias = deps.repo.leer('socio_pendientes').filter(p => psVeRecepcion(usuario, p, pu));
  return {
    abiertos: mias.filter(p => p.estado === 'pendiente').sort(psOrden).map(p => psVista(p, hoy)),
    resueltos_hoy: mias.filter(p => p.resuelto_ts && fechaArgentina(p.resuelto_ts) === hoy).map(p => psVista(p, hoy)),
  };
}

function psCoordina(u) {
  return tieneRol(u, 'admin') || tieneRol(u, 'coordinador');
}

function psAcceso(u) {
  if (!esProfe(u) && !tieneRol(u, 'recepcion') && !psCoordina(u)) falla('prohibido');
}

function psProfeActivo(usuarios, dni) {
  return usuarios.find(u => u.dni === dni && esVerdad(u.activo) && esProfe(u)) || null;
}

// Socios que puede elegir quien anota. Profe: los mismos que Plan extra (los suyos y los de sus sedes). Recepción: los de la planilla de su sede.
function psSociosDe(usuario, deps, sinTodos) {
  const cierre = lista => (sinTodos ? lista : psConTodosLosSocios(lista, usuario, deps));
  if (esProfe(usuario)) {
    const reeval = deps.repo.leer('profe_reeval');
    const dniDe = {};
    reeval.forEach(c => { if (!dniDe[c.socio_id]) dniDe[c.socio_id] = c.profe_dni; });
    return cierre(sociosPlanExtra(usuario, deps).map(s => ({ socio_id: s.socio_id, nombre: s.socio_nombre, sede: s.sede, profe: s.profe, profe_dni: s.profe ? (dniDe[s.socio_id] || '') : usuario.dni })));
  }
  const vistos = {}, out = [];
  const sedeOk = s => tieneRol(usuario, 'admin') && !tieneRol(usuario, 'recepcion') ? true : s === usuario.sede;
  deps.repo.leer('profe_planilla').forEach(f => {
    const id = texto(f.socio_id);
    if (!id || vistos[id] || !texto(f.nombre) || !sedeOk(f.sede)) return;
    vistos[id] = true;
    out.push({ socio_id: id, nombre: texto(f.nombre), sede: f.sede, profe: texto(f.profe_nombre), profe_dni: texto(f.profe_dni) });
  });
  deps.repo.leer('profe_reeval').forEach(c => {
    const id = texto(c.socio_id);
    if (!id || vistos[id] || !sedeOk(c.sede)) return;
    vistos[id] = true;
    out.push({ socio_id: id, nombre: texto(c.socio_nombre), sede: c.sede, profe: texto(c.profe), profe_dni: texto(c.profe_dni) });
  });
  return cierre(out);
}

// Cualquier socio registrado en MOVE (alta, penalizado o de baja, de cualquier sede) se puede elegir: Emanuel, 15/12/2026.
// Los que no están en una planilla de profe no tienen profe: quien anota elige a quién se lo pide.
function psConTodosLosSocios(lista, usuario, deps) {
  const vistos = {};
  lista.forEach(s => { vistos[s.socio_id] = true; });
  deps.repo.leer('socios_move').forEach(f => {
    const id = texto(f.socio_id);
    if (!id || vistos[id] || !texto(f.nombre)) return;
    vistos[id] = true;
    lista.push({ socio_id: id, nombre: texto(f.nombre), sede: f.sede === 'sin_sede' ? (usuario.sede || '') : texto(f.sede), profe: '', profe_dni: '' });
  });
  return lista.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
}

function psVista(p, hoy) {
  const desde = fechaArgentina(p.creado_ts);
  const dias = p.estado === 'pendiente' ? diasHabiles(desde, hoy) : 0;
  return {
    id: p.id, sede: p.sede, socio_id: p.socio_id, socio_nombre: p.socio_nombre, profe_dni: p.profe_dni, profe_nombre: p.profe_nombre, que: p.que,
    limite: p.limite, vence_hoy: !!(p.limite && p.limite <= hoy && p.estado === 'pendiente'), estado: p.estado, motivo: p.motivo, desde: desde,
    dias_habiles: dias, atrasado: p.estado === 'pendiente' && dias > PS_DIAS_AVISO, creado_nombre: p.creado_nombre, creado_rol: p.creado_rol,
    derivado_de_nombre: p.derivado_de_nombre, resuelto: p.resuelto_ts ? fechaArgentina(p.resuelto_ts) : '', resuelto_nombre: p.resuelto_nombre,
    es_plan: PS_ES_PLAN.test(p.que), para: p.para || '', categoria: p.categoria || '', categoria_nombre: (PS_CATEGORIAS[p.categoria] || {}).nombre || '',
  };
}

function psOrden(a, b) {
  const la = a.limite || '9999-99-99', lb = b.limite || '9999-99-99';
  return (la < lb ? -1 : la > lb ? 1 : 0) || (String(a.creado_ts) < String(b.creado_ts) ? -1 : 1);
}

// Lo del profe: abiertos (todos los días hasta resolverlos) y lo resuelto hoy / en el mes. Solo lee.
function psDeProfe(usuario, deps, hoy) {
  const todas = deps.repo.leer('socio_pendientes');
  const filas = todas.filter(p => p.profe_dni === usuario.dni);
  // lo que esta persona le pidió a otro: lo abierto y lo resuelto en la última semana (30/11/2026)
  const semana = sumarDiasProfe(hoy, -7);
  const pedidos = todas.filter(p => p.creado_dni === usuario.dni && p.profe_dni !== usuario.dni && (p.estado === 'pendiente' || fechaArgentina(p.resuelto_ts) >= semana)).sort(psOrden);
  const mes = hoy.slice(0, 7);
  const resueltos = filas.filter(p => p.estado !== 'pendiente' && p.resuelto_ts);
  return {
    abiertos: filas.filter(p => p.estado === 'pendiente').sort(psOrden).map(p => psVista(p, hoy)),
    pedidos: pedidos.map(p => psVista(p, hoy)),
    resueltos_hoy: resueltos.filter(p => fechaArgentina(p.resuelto_ts) === hoy).map(p => psVista(p, hoy)),
    hechos_mes: resueltos.filter(p => p.estado === 'hecho' && fechaArgentina(p.resuelto_ts).slice(0, 7) === mes).length,
    dias_aviso: PS_DIAS_AVISO,
  };
}

// Lo que coordinación tiene que mirar: pendientes con más de 3 días hábiles. `sede` vacía = todas.
function psAtrasados(deps, hoy, sede) {
  return deps.repo.leer('socio_pendientes').filter(p => p.estado === 'pendiente' && (!sede || p.sede === sede)).map(p => psVista(p, hoy))
    .filter(v => v.atrasado).sort((a, b) => b.dias_habiles - a.dias_habiles);
}

function socioPendienteSocios(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  psAcceso(usuario);
  const hoy = deps.hoy();
  const desde = sumarDiasProfe(hoy, -14);
  const anotados = deps.repo.leer('socio_pendientes').filter(p => p.creado_dni === usuario.dni && fechaArgentina(p.creado_ts) >= desde)
    .sort((a, b) => (String(a.creado_ts) < String(b.creado_ts) ? 1 : -1)).slice(0, 15).map(p => psVista(p, hoy));
  const sedes = {};   // recepción elige entre los profes de sus sedes; un profe puede pedírselo a cualquiera
  psSociosDe(usuario, deps, true).forEach(s => { sedes[s.sede] = true; });   // las sedes salen de las planillas, no de todos los socios de MOVE
  if (usuario.sede) sedes[usuario.sede] = true;
  const profes = usuarios.filter(u => esVerdad(u.activo) && esProfe(u) && (esProfe(usuario) || sedes[u.sede] || veTodasLasSedes(usuario, deps))).map(u => ({ dni: u.dni, nombre: u.nombre, sede: u.sede }))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  return { socios: psSociosDe(usuario, deps), profes: profes, anotados: anotados, soy_profe: esProfe(usuario), yo: usuario.dni, dias_aviso: PS_DIAS_AVISO };
}

// Correcciones que carga la PC con la clave (cruce de las planillas de Excel con Pulso, Emanuel 27/12/2026): una por socio,
// para la recepción de la sede y el turno indicados. No duplica las que ya están cargadas (mismo id).
function cargarPendientesRecepcion(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas) || !req.filas.length) falla('datos_invalidos');
  const usuarios = deps.repo.leer('usuarios');
  const autor = usuarios.find(u => u.dni === normalizarDni(req.de_dni) && esVerdad(u.activo) && psCoordina(u));
  if (!autor) falla('datos_invalidos');
  const ya = {};
  const abiertos = {};
  deps.repo.leer('socio_pendientes').forEach(p => { ya[p.id] = true; if (p.estado === 'pendiente' && p.categoria === 'planilla' && p.socio_id) abiertos[p.socio_id] = true; });
  const ts = new Date(deps.ahora()).toISOString();
  const nuevas = [];
  req.filas.forEach(x => {
    const f = {
      id: texto(x && x.id), sede: texto(x && x.sede), socio_id: texto(x && x.socio_id), socio_nombre: texto(x && x.socio_nombre), profe_dni: '', profe_nombre: 'Recepción',
      que: texto(x && x.que), limite: texto(x && x.limite), estado: 'pendiente', motivo: '', creado_ts: ts, creado_dni: autor.dni, creado_nombre: autor.nombre,
      creado_rol: 'profe', derivado_de_dni: '', derivado_de_nombre: '', resuelto_ts: '', resuelto_dni: '', resuelto_nombre: '',
      categoria: 'planilla', para: 'recepcion', turno: texto(x && x.turno),
    };
    if (!/^ps-[0-9a-z]+$/.test(f.id) || SEDES.indexOf(f.sede) < 0 || !f.socio_nombre || f.que.length < 3 || f.que.length > PS_QUE_MAX ||
      (f.limite && !fechaIsoValida(f.limite)) || !psHayRecepcion(usuarios, f.sede, f.turno)) falla('datos_invalidos');
    // el cotejo semanal (sin_duplicar) no vuelve a preguntar por un socio que ya tiene una tarjeta de planilla abierta
    if (ya[f.id] || (req.sin_duplicar && abiertos[f.socio_id])) return;
    ya[f.id] = true;
    nuevas.push(f);
  });
  nuevas.forEach(f => deps.repo.agregar('socio_pendientes', f));
  psAnotarDudas(deps, usuarios, nuevas);
  return { cargadas: nuevas.length, repetidas: req.filas.length - nuevas.length };
}

// profe_dni: a quién se le pide (cualquier profesional activo). Sin eso, para: 'yo' (lo hago yo) | 'dueno' (al profe dueño del socio).
// Recepción: siempre al profe del socio (o al que elija).
function socioPendienteAnotar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  psAcceso(usuario);
  const hoy = deps.hoy();
  const que = texto(req.que).replace(/\s+/g, ' ');
  if (que.length < 3 || que.length > PS_QUE_MAX) falla('datos_invalidos');
  const limite = texto(req.limite);
  if (limite && (!fechaIsoValida(limite) || limite < hoy)) falla('datos_invalidos');
  // Pedido de un profe a recepción: con categoría, y el socio solo si corresponde
  const aRecepcion = texto(req.para) === 'recepcion';
  const categoria = aRecepcion ? texto(req.categoria) : '';
  const cat = PS_CATEGORIAS[categoria];
  if (aRecepcion && (!esProfe(usuario) || !cat)) falla('datos_invalidos');
  const sinSocio = aRecepcion && (cat.socio === 'no' || (cat.socio === 'opcional' && !texto(req.socio_id)));
  const s = sinSocio ? { socio_id: '', nombre: '', sede: usuario.sede } : psSociosDe(usuario, deps).find(x => x.socio_id === texto(req.socio_id));
  if (!s) falla('no_existe');
  if (aRecepcion) {
    const sede = psHayRecepcion(usuarios, s.sede) ? s.sede : usuario.sede;
    if (!psHayRecepcion(usuarios, sede)) falla('pendiente_sin_recepcion');
    const fila = {
      id: 'ps-' + deps.aleatorio(5), sede: sede, socio_id: s.socio_id, socio_nombre: s.nombre, profe_dni: '', profe_nombre: 'Recepción',
      que: que, limite: limite, estado: 'pendiente', motivo: '', creado_ts: new Date(deps.ahora()).toISOString(), creado_dni: usuario.dni, creado_nombre: usuario.nombre,
      creado_rol: 'profe', derivado_de_dni: '', derivado_de_nombre: '', resuelto_ts: '', resuelto_dni: '', resuelto_nombre: '',
      categoria: categoria, para: 'recepcion', turno: usuario.turno || '',
    };
    deps.repo.agregar('socio_pendientes', fila);
    psAnotarDudas(deps, usuarios, [fila]);
    return { pendiente: psVista(fila, hoy), para_nombre: 'recepción' };
  }
  const dueno = duenoActualDeSocio(deps, hoy, usuarios, { socio_id: s.socio_id, profe_dni: s.profe_dni, profe: s.profe });
  const duenoU = psProfeActivo(usuarios, dueno.dni);
  let para = null, derivadoDe = null;
  const pedidoA = texto(req.profe_dni) ? psProfeActivo(usuarios, texto(req.profe_dni)) : null;
  if (texto(req.profe_dni) && !pedidoA) falla('datos_invalidos');
  if (esProfe(usuario)) {
    if (pedidoA) { para = pedidoA; if (pedidoA.dni !== usuario.dni) derivadoDe = usuario; }
    else if (texto(req.para) === 'dueno' && duenoU && duenoU.dni !== usuario.dni) { para = duenoU; derivadoDe = usuario; }
    else para = usuario;
  } else {
    para = pedidoA || duenoU;
    if (!para) falla('pendiente_sin_profe');
  }
  const ts = new Date(deps.ahora()).toISOString();
  // limpieza: lo resuelto hace más de 4 meses se borra
  const limiteGuardar = sumarDiasProfe(hoy, -PS_DIAS_GUARDAR);
  const filas = deps.repo.leer('socio_pendientes');
  const quedan = filas.filter(p => p.estado === 'pendiente' || !p.resuelto_ts || fechaArgentina(p.resuelto_ts) >= limiteGuardar);
  if (quedan.length < filas.length) deps.repo.escribir('socio_pendientes', quedan);
  const fila = {
    id: 'ps-' + deps.aleatorio(5), sede: s.sede, socio_id: s.socio_id, socio_nombre: s.nombre, profe_dni: para.dni, profe_nombre: para.nombre,
    que: que, limite: limite, estado: 'pendiente', motivo: '', creado_ts: ts, creado_dni: usuario.dni, creado_nombre: usuario.nombre,
    creado_rol: esProfe(usuario) ? 'profe' : 'recepcion', derivado_de_dni: derivadoDe ? derivadoDe.dni : '', derivado_de_nombre: derivadoDe ? derivadoDe.nombre : '',
    resuelto_ts: '', resuelto_dni: '', resuelto_nombre: '', categoria: '', para: '', turno: '',
  };
  deps.repo.agregar('socio_pendientes', fila);
  const deOtro = !!(duenoU && duenoU.dni !== para.dni);
  return { pendiente: psVista(fila, hoy), para_nombre: para.nombre, dueno_nombre: dueno.nombre || '', de_otro_profe: deOtro,
    recordar_plan_extra: esProfe(usuario) && para.dni === usuario.dni && deOtro && PS_ES_PLAN.test(que) };
}

// Hecho / No corresponde (con motivo) / volver a pendiente (deshacer, el mismo día). Lo resuelve el profe que lo tiene, o admin.
function socioPendienteResolver(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const filas = deps.repo.leer('socio_pendientes');
  const p = filas.find(x => x.id === texto(req.id));
  if (!p) falla('no_existe');
  if (p.profe_dni !== usuario.dni && !tieneRol(usuario, 'admin') && !psVeRecepcion(usuario, p, puerta(deps, usuarios))) falla('prohibido');
  const resultado = texto(req.resultado);
  if (PS_ESTADOS.indexOf(resultado) < 0) falla('datos_invalidos');
  const hoy = deps.hoy();
  if (resultado === 'pendiente') {
    if (p.estado === 'pendiente' || fechaArgentina(p.resuelto_ts) !== hoy) falla('datos_invalidos');
    Object.assign(p, { estado: 'pendiente', motivo: '', resuelto_ts: '', resuelto_dni: '', resuelto_nombre: '' });
  } else {
    if (p.estado !== 'pendiente') falla('ya_anotado');
    const motivo = texto(req.motivo).slice(0, PS_MOTIVO_MAX);
    if (resultado === 'no_corresponde' && motivo.length < 3) falla('pendiente_sin_motivo');
    Object.assign(p, { estado: resultado, motivo: motivo, resuelto_ts: new Date(deps.ahora()).toISOString(), resuelto_dni: usuario.dni, resuelto_nombre: usuario.nombre });
  }
  deps.repo.escribir('socio_pendientes', filas);
  if (p.para === 'recepcion') psContarEnRecepcion(deps, usuario, p, hoy);
  return { pendiente: psVista(p, hoy), mios: esProfe(usuario) ? psDeProfe(usuario, deps, hoy) : null };
}

// Pasárselo al profe dueño del socio (si es otro). Le llega a él.
function socioPendienteDerivar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const filas = deps.repo.leer('socio_pendientes');
  const p = filas.find(x => x.id === texto(req.id));
  if (!p || p.estado !== 'pendiente') falla('no_existe');
  if (p.profe_dni !== usuario.dni) falla('prohibido');
  const hoy = deps.hoy();
  const r = deps.repo.leer('profe_reeval').find(x => x.socio_id === p.socio_id) || {};
  const dueno = duenoActualDeSocio(deps, hoy, usuarios, { socio_id: p.socio_id, profe_dni: texto(r.profe_dni), profe: texto(r.profe) });
  const duenoU = psProfeActivo(usuarios, dueno.dni);
  if (!duenoU || duenoU.dni === usuario.dni) falla('pendiente_sin_profe');
  Object.assign(p, { profe_dni: duenoU.dni, profe_nombre: duenoU.nombre, derivado_de_dni: usuario.dni, derivado_de_nombre: usuario.nombre });
  deps.repo.escribir('socio_pendientes', filas);
  return { pendiente: psVista(p, hoy), para_nombre: duenoU.nombre, mios: psDeProfe(usuario, deps, hoy) };
}
