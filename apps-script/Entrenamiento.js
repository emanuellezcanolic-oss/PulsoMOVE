// PulsoMOVE · Entrenamiento: atletas, planes de entrenamiento y la IA del generador (Emanuel, 07/12/2026).
// Es la app EntrenadorMOVE traída adentro de PulsoMOVE. La ven los profes y kinesiólogos, coordinación y administración (todo menos
// recepción), y todos ven a todos los atletas. Los datos viven en la planilla privada: las fichas incluyen lesiones y cirugías, que son
// datos de salud, así que nada de esto se sube al repositorio.
// La IA (Groq) se llama desde acá y no desde el navegador: la clave es una sola, vive en las Propiedades del script (GROQ_KEY) y nunca
// llega a ninguna pantalla.

const ENTR_ROLES = ['profe', 'coordinador', 'admin', 'supervision'];
const ENTR_MAX_JSON = 40000;           // una celda de la planilla aguanta 50.000 letras
const ENTR_MAX_PLAN = 45000;
const ENTR_MAX_TESTS = 300;
const ENTR_MAX_METRICAS = 520;         // diez años de semanas
const ENTR_MAX_ATLETAS = 2000;
const ENTR_NIVELES = ['Principiante', 'Intermedio', 'Avanzado', 'Competitivo', 'Élite'];
const ENTR_IA_RUTAS = {
  chat: { metodo: 'post', url: 'https://api.groq.com/openai/v1/chat/completions' },
  models: { metodo: 'get', url: 'https://api.groq.com/openai/v1/models' },
};
const ENTR_IA_MAX_TOKENS = 6000;
const ENTR_IA_MAX_LETRAS = 60000;
// La continuación automática de un plan largo suma 2 mensajes por vuelta (hasta 8 vueltas): 2 + 16 = 18
const ENTR_IA_MAX_MENSAJES = 20;

function entrEsCoord(u) {
  return tieneRol(u, 'admin') || tieneRol(u, 'coordinador');
}

// Quién entra: profes y kinesiólogos (rol profe), coordinación, supervisión y administración. Recepción sola, no.
function entrSesion(req, deps) {
  const s = sesion(req, deps);
  if (!ENTR_ROLES.some(r => tieneRol(s.usuario, r))) falla('prohibido');
  exigirVisible(s.usuario, 'entre', deps);
  return s;
}

function entrTxt(v, max) {
  return texto(v).slice(0, max);
}

function entrJson(texto_, porDefecto) {
  try {
    const v = JSON.parse(texto_);
    return Array.isArray(v) ? v : porDefecto;
  } catch (e) {
    return porDefecto;
  }
}

function entrAtletaVista(f) {
  return {
    id: f.id, nombre: f.nombre, fnac: f.fnac, sexo: f.sexo, peso: f.peso, altura: f.altura, dep: f.dep, nivel: f.nivel, email: f.email,
    lesiones: f.lesiones, vamT: f.vam_t, vamK: f.vam_k, ftp: f.ftp, obj: f.obj, notas: f.notas,
    tests: entrJson(f.tests, []), metricas: entrJson(f.metricas, []),
    creado: f.creado, creado_por: f.creado_nombre, actualizado: f.actualizado, actualizado_por: f.actualizado_nombre,
    n_planes: Number(f.n_planes) || 0, ultimo_plan: f.ultimo_plan || '', move_id: f.move_id || '',
  };
}

function entrPlanVista(f) {
  return { id: f.id, atleta_id: f.atleta_id, fecha: f.fecha, dep: f.dep, obj: f.obj, nivel: f.nivel, txt: f.txt, por: f.por_nombre, ts: f.ts, plantilla: f.plantilla || '', plantilla_por: f.plantilla_por || '',
    // si el plan salió de la biblioteca: con qué variables se armó (el algoritmo es siempre el mismo, así se recalcula el original para saber cuánto se editó)
    bib: /^bib:\{/.test(f.origen || '') ? f.origen.slice(4) : '',
    enviado: f.enviado_ts || '', enviado_por: f.enviado_nombre || '' };
}

// Los tests son {type, result, date, notes}. Se limpia lo que no corresponde y se acota el tamaño.
function entrLimpiarTests(v) {
  if (!Array.isArray(v) || v.length > ENTR_MAX_TESTS) falla('datos_invalidos');
  const r = v.map(t => ({ type: entrTxt(t && t.type, 60), result: entrTxt(t && t.result, 120), date: entrTxt(t && t.date, 10), notes: entrTxt(t && t.notes, 400) }));
  if (JSON.stringify(r).length > ENTR_MAX_JSON) falla('datos_invalidos');
  return JSON.stringify(r);
}

// Las métricas son una fila por semana con los km de cada día y la frecuencia cardíaca en reposo
function entrLimpiarMetricas(v) {
  if (!Array.isArray(v) || v.length > ENTR_MAX_METRICAS) falla('datos_invalidos');
  const dias = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
  const r = v.map(m => {
    const o = { semana: entrTxt(m && m.semana, 20) };
    dias.forEach(d => { o[d] = entrTxt(m && m[d], 8); });
    o.fc = entrTxt(m && m.fc, 6);
    return o;
  });
  if (JSON.stringify(r).length > ENTR_MAX_JSON) falla('datos_invalidos');
  return JSON.stringify(r);
}

// ---------- Atletas ----------

function entrAtletas(req, deps) {
  entrSesion(req, deps);
  const filas = deps.repo.leer('entr_atletas').filter(f => f.borrado !== '1');
  filas.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
  return { atletas: filas.map(entrAtletaVista) };
}

// Guarda un atleta nuevo (sin id) o cambia uno existente. Solo cambia los campos que llegan: una pantalla vieja no pisa lo que otra
// persona cargó en otra parte de la ficha. `base` es el «actualizado» que esa pantalla tenía: si ya cambió, avisa en vez de pisar.
function entrAtletaGuardar(req, deps) {
  const { usuario } = entrSesion(req, deps);
  const a = req.atleta;
  if (!a || typeof a !== 'object') falla('datos_invalidos');
  const todas = deps.repo.leer('entr_atletas');
  const id = texto(a.id);
  const indice = id ? todas.findIndex(f => f.id === id && f.borrado !== '1') : -1;
  if (id && indice < 0) falla('no_existe');
  const tiene = k => Object.prototype.hasOwnProperty.call(a, k);
  // Un atleta nuevo necesita nombre; uno existente puede no mandarlo, pero si lo manda no puede quedar vacío
  if ((indice < 0 || tiene('nombre')) && entrTxt(a.nombre, 120).length < 2) falla('datos_invalidos');
  const fila = indice >= 0 ? todas[indice] : null;
  if (fila && texto(req.base) && texto(req.base) !== fila.actualizado) falla('entr_conflicto');
  if (!fila && todas.length >= ENTR_MAX_ATLETAS) falla('datos_invalidos');
  const ahora = new Date(deps.ahora()).toISOString();
  const nuevo = fila ? Object.assign({}, fila) : {
    id: 'at-' + deps.aleatorio(5), creado: ahora, creado_dni: usuario.dni, creado_nombre: usuario.nombre, n_planes: '0', ultimo_plan: '', borrado: '', tests: '[]', metricas: '[]', notas: '',
  };
  const texto_ = [['nombre', 'nombre', 120], ['fnac', 'fnac', 10], ['sexo', 'sexo', 20], ['peso', 'peso', 8], ['altura', 'altura', 8], ['dep', 'dep', 60], ['email', 'email', 120],
    ['lesiones', 'lesiones', 2000], ['vamT', 'vam_t', 12], ['vamK', 'vam_k', 8], ['ftp', 'ftp', 8], ['obj', 'obj', 600], ['notas', 'notas', 4000]];
  texto_.forEach(([desde, hacia, max]) => { if (tiene(desde)) nuevo[hacia] = entrTxt(a[desde], max); });
  if (tiene('nivel')) {
    const n = entrTxt(a.nivel, 20);
    if (n && ENTR_NIVELES.indexOf(n) < 0) falla('datos_invalidos');
    nuevo.nivel = n;
  }
  if (tiene('tests')) nuevo.tests = entrLimpiarTests(a.tests);
  if (tiene('metricas')) nuevo.metricas = entrLimpiarMetricas(a.metricas);
  nuevo.actualizado = ahora;
  nuevo.actualizado_dni = usuario.dni;
  nuevo.actualizado_nombre = usuario.nombre;
  if (fila) deps.repo.actualizar('entr_atletas', indice, nuevo);
  else deps.repo.agregar('entr_atletas', nuevo);
  return { atleta: entrAtletaVista(nuevo) };
}

// Se marca como borrado y no se pierde: en una ficha puede haber años de trabajo. Borra quien la creó o coordinación.
function entrAtletaBorrar(req, deps) {
  const { usuario } = entrSesion(req, deps);
  const todas = deps.repo.leer('entr_atletas');
  const indice = todas.findIndex(f => f.id === texto(req.id) && f.borrado !== '1');
  if (indice < 0) falla('no_existe');
  if (!entrEsCoord(usuario) && todas[indice].creado_dni !== usuario.dni) falla('prohibido');
  const fila = Object.assign({}, todas[indice], { borrado: '1', actualizado: new Date(deps.ahora()).toISOString(), actualizado_dni: usuario.dni, actualizado_nombre: usuario.nombre });
  deps.repo.actualizar('entr_atletas', indice, fila);
  return {};
}

// ---------- Planes ----------

function entrPlanes(req, deps) {
  entrSesion(req, deps);
  const id = texto(req.atleta_id);
  if (!id) falla('datos_invalidos');
  const planes = deps.repo.leer('entr_planes').filter(p => p.atleta_id === id && p.borrado !== '1');
  planes.sort((a, b) => (String(a.ts) < String(b.ts) ? 1 : -1));
  return { planes: planes.map(entrPlanVista) };
}

// Cuenta y fecha del último plan, para mostrarlos en la lista sin leer todos los textos
function entrActualizarResumen(atletaId, deps) {
  const atletas = deps.repo.leer('entr_atletas');
  const i = atletas.findIndex(f => f.id === atletaId);
  if (i < 0) return;
  const vivos = deps.repo.leer('entr_planes').filter(p => p.atleta_id === atletaId && p.borrado !== '1');
  const ultimo = vivos.map(p => String(p.fecha)).sort().pop() || '';
  deps.repo.actualizar('entr_atletas', i, Object.assign({}, atletas[i], { n_planes: String(vivos.length), ultimo_plan: ultimo }));
}

// Guarda un plan nuevo o corrige el texto de uno existente. Solo se guarda el texto: se dibuja siempre desde cero y escapado, así lo que
// escribe una persona nunca se ejecuta en la pantalla de otra.
// Las variables con las que se armó un plan de la biblioteca: solo un objeto JSON chico con las llaves conocidas
function entrOrigenBib(v) {
  let o;
  try { o = typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return ''; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return '';
  const limpio = {};
  ['deporte', 'nivel', 'fase', 'objetivo', 'intensidad', 'desnivel', 'condicion'].forEach(k => { if (o[k] != null) limpio[k] = entrTxt(o[k], 40); });
  ['dias', 'semanas', 'etapa', 'seed'].forEach(k => { if (o[k] != null && isFinite(Number(o[k]))) limpio[k] = Math.max(0, Math.min(999, Math.round(Number(o[k])))); });
  if (o.pasos != null && isFinite(Number(o.pasos)) && Number(o.pasos) >= 2000 && Number(o.pasos) <= 30000) limpio.pasos = Math.round(Number(o.pasos));
  if (o.pasosCam === true) limpio.pasosCam = true;
  if (['rpe', 'fc'].indexOf(o.medida) >= 0) limpio.medida = o.medida;   // 'habla' es lo de siempre y no hace falta guardarlo
  if (o.fcMax != null && isFinite(Number(o.fcMax)) && Number(o.fcMax) >= 100 && Number(o.fcMax) <= 230) limpio.fcMax = Math.round(Number(o.fcMax));
  // lo que se hace cada día: solo los deportes conocidos ('' = lo decide el algoritmo)
  if (Array.isArray(o.agenda) && o.agenda.length <= 7) {
    const ok = ['', 'Running', 'Trail Running', 'Ciclismo de Ruta', 'Ciclismo MTB', 'Natación', 'Caminata / Trekking', 'Día de pasos'];
    const ag = o.agenda.map(x => (ok.indexOf(x) >= 0 ? x : ''));
    if (ag.some(Boolean)) limpio.agenda = ag;
  }
  return Object.keys(limpio).length ? 'bib:' + JSON.stringify(limpio) : '';
}

function entrPlanGuardar(req, deps) {
  const { usuario } = entrSesion(req, deps);
  const p = req.plan;
  if (!p || typeof p !== 'object') falla('datos_invalidos');
  const atletaId = texto(req.atleta_id);
  const atleta = deps.repo.leer('entr_atletas').find(f => f.id === atletaId && f.borrado !== '1');
  if (!atleta) falla('no_existe');
  const txt = String(p.txt == null ? '' : p.txt).trim();
  if (txt.length < 20) falla('datos_invalidos');
  if (txt.length > ENTR_MAX_PLAN) falla('entr_plan_largo');
  const ahora = new Date(deps.ahora()).toISOString();
  const todos = deps.repo.leer('entr_planes');
  const id = texto(p.id);
  if (id) {
    const i = todos.findIndex(x => x.id === id && x.atleta_id === atletaId && x.borrado !== '1');
    if (i < 0) falla('no_existe');
    const fila = Object.assign({}, todos[i], { txt: txt, ts: ahora, por_dni: usuario.dni, por_nombre: usuario.nombre });
    deps.repo.actualizar('entr_planes', i, fila);
    return { plan: entrPlanVista(fila) };
  }
  // un doble toque en «Guardar» no lo duplica
  const repetido = todos.find(x => x.atleta_id === atletaId && x.borrado !== '1' && x.txt === txt && Date.parse(x.ts) > deps.ahora() - 5 * 60000);
  if (repetido) return { plan: entrPlanVista(repetido) };
  const fila = { id: 'pl-' + deps.aleatorio(5), atleta_id: atletaId, fecha: entrTxt(p.fecha, 10) || deps.hoy(), dep: entrTxt(p.dep, 120), obj: entrTxt(p.obj, 300),
    nivel: entrTxt(p.nivel, 20), txt: txt, por_dni: usuario.dni, por_nombre: usuario.nombre, ts: ahora, borrado: '', origen: entrOrigenBib(p.bib) };
  deps.repo.agregar('entr_planes', fila);
  entrActualizarResumen(atletaId, deps);
  return { plan: entrPlanVista(fila) };
}

// «Ya se lo mandé por WhatsApp» (Emanuel, 22/12/2026): en MOVE no se puede cargar el PDF, así que el plan sale por WhatsApp y queda marcado quién se lo mandó.
// quitar: desmarca. Hasta que se marca, la auditoría le pide al profe que lo mande.
function entrPlanEnviado(req, deps) {
  const { usuario } = entrSesion(req, deps);
  const todos = deps.repo.leer('entr_planes');
  const i = todos.findIndex(x => x.id === texto(req.id) && x.borrado !== '1');
  if (i < 0) falla('no_existe');
  const fila = Object.assign({}, todos[i], req.quitar ? { enviado_ts: '', enviado_dni: '', enviado_nombre: '' }
    : { enviado_ts: new Date(deps.ahora()).toISOString(), enviado_dni: usuario.dni, enviado_nombre: usuario.nombre });
  deps.repo.actualizar('entr_planes', i, fila);
  return { plan: entrPlanVista(fila) };
}

// Para la PC (auditoría): los planes hechos en Entrenamiento de socios de MOVE, sin el texto. Cuentan como un día extra del socio.
const ENTR_PC_DIAS = 120;
function entrPlanesPc(req, deps) {
  exigirClave(req, deps);
  const desde = new Date(deps.ahora() - ENTR_PC_DIAS * 86400000).toISOString().slice(0, 10);
  const moves = {};
  deps.repo.leer('entr_atletas').forEach(a => { if (a.borrado !== '1' && a.move_id) moves[a.id] = a.move_id; });
  const planes = deps.repo.leer('entr_planes').filter(p => p.borrado !== '1' && moves[p.atleta_id] && String(p.fecha) >= desde)
    .map(p => ({ socio_id: String(moves[p.atleta_id]), plan_id: p.id, fecha: p.fecha, dep: p.dep, enviado: p.enviado_ts || '' }));
  return { planes: planes };
}

function entrPlanBorrar(req, deps) {
  const { usuario } = entrSesion(req, deps);
  const todos = deps.repo.leer('entr_planes');
  const i = todos.findIndex(x => x.id === texto(req.id) && x.borrado !== '1');
  if (i < 0) falla('no_existe');
  if (!entrEsCoord(usuario) && todos[i].por_dni !== usuario.dni) falla('prohibido');
  const atletaId = todos[i].atleta_id;
  deps.repo.actualizar('entr_planes', i, Object.assign({}, todos[i], { borrado: '1' }));
  entrActualizarResumen(atletaId, deps);
  return {};
}

// ---------- La IA ----------

// El navegador pide y este servidor llama a Groq con la clave del club. Solo pasan las dos rutas que usa la app y los campos que
// usa la app, con tope de tamaño: aunque alguien manipule el pedido, no puede usar la clave para otra cosa ni gastarla de un golpe.
function entrIa(req, deps) {
  entrSesion(req, deps);
  const clave = deps.props.GROQ_KEY;
  if (!clave) falla('ia_sin_clave');
  if (typeof deps.http !== 'function') falla('interno');
  const ruta = Object.prototype.hasOwnProperty.call(ENTR_IA_RUTAS, req.ruta) ? ENTR_IA_RUTAS[req.ruta] : null;
  if (!ruta) falla('datos_invalidos');
  const pedido = { method: ruta.metodo, headers: { Authorization: 'Bearer ' + clave } };
  if (ruta.metodo === 'post') {
    const c = req.cuerpo;
    if (!c || typeof c !== 'object' || typeof c.model !== 'string' || c.model.length > 80 || !Array.isArray(c.messages) || !c.messages.length || c.messages.length > ENTR_IA_MAX_MENSAJES) falla('datos_invalidos');
    let letras = 0;
    const mensajes = c.messages.map(m => {
      if (!m || ['system', 'user', 'assistant'].indexOf(m.role) < 0 || typeof m.content !== 'string') falla('datos_invalidos');
      letras += m.content.length;
      return { role: m.role, content: m.content };
    });
    if (letras > ENTR_IA_MAX_LETRAS) falla('datos_invalidos');
    const cuerpo = { model: c.model, messages: mensajes };
    const tope = Number(c.max_tokens);
    cuerpo.max_tokens = tope > 0 ? Math.min(Math.floor(tope), ENTR_IA_MAX_TOKENS) : 1500;
    const temp = Number(c.temperature);
    if (c.temperature != null && temp >= 0 && temp <= 2) cuerpo.temperature = temp;
    pedido.body = JSON.stringify(cuerpo);
  }
  let r;
  try {
    r = deps.http(ruta.url, pedido);
  } catch (e) {
    falla('ia_sin_conexion');
  }
  // El estado y el cuerpo vuelven tal cual: el navegador lee de ahí los límites de Groq (por ejemplo cuánto esperar ante un 429).
  return { estado: Number(r && r.status) || 0, cuerpo: String((r && r.cuerpo) || '').slice(0, 200000) };
}

// ---------- La clave de la IA (solo administración) ----------
// Se carga desde la pantalla y queda en las Propiedades del script. Entra una vez y NUNCA vuelve a salir: el panel solo ve si hay una,
// cómo termina, quién la cargó y cuándo. Así no pasa por ningún navegador de profe ni queda en el repositorio.

const ENTR_CLAVE_FORMA = /^gsk_[A-Za-z0-9]{20,120}$/;

function entrSoloAdmin(req, deps) {
  const s = sesion(req, deps);
  if (!tieneRol(s.usuario, 'admin')) falla('prohibido');
  return s;
}

function entrClaveVista(deps) {
  const k = String(deps.props.GROQ_KEY || '');
  return { puesta: !!k, termina_en: k ? k.slice(-4) : '', por: deps.props.GROQ_KEY_POR || '', ts: deps.props.GROQ_KEY_TS || '' };
}

function entrClaveEstado(req, deps) {
  entrSoloAdmin(req, deps);
  return entrClaveVista(deps);
}

function entrClaveGuardar(req, deps) {
  const { usuario } = entrSoloAdmin(req, deps);
  const k = texto(req.clave);
  if (!ENTR_CLAVE_FORMA.test(k)) falla('ia_clave_invalida');
  if (typeof deps.guardarPropiedad !== 'function') falla('interno');
  const ts = new Date(deps.ahora()).toISOString();
  deps.guardarPropiedad('GROQ_KEY', k);
  deps.guardarPropiedad('GROQ_KEY_POR', usuario.nombre);
  deps.guardarPropiedad('GROQ_KEY_TS', ts);
  deps.props.GROQ_KEY = k;
  deps.props.GROQ_KEY_POR = usuario.nombre;
  deps.props.GROQ_KEY_TS = ts;
  return entrClaveVista(deps);
}

function entrClaveBorrar(req, deps) {
  entrSoloAdmin(req, deps);
  if (typeof deps.guardarPropiedad !== 'function') falla('interno');
  ['GROQ_KEY', 'GROQ_KEY_POR', 'GROQ_KEY_TS'].forEach(k => { deps.guardarPropiedad(k, ''); delete deps.props[k]; });
  return entrClaveVista(deps);
}

// Pregunta a Groq por la lista de modelos con la clave cargada. Devuelve solo el estado y cuántos modelos hay, nunca el cuerpo.
function entrClaveProbar(req, deps) {
  entrSoloAdmin(req, deps);
  const clave = deps.props.GROQ_KEY;
  if (!clave) falla('ia_sin_clave');
  if (typeof deps.http !== 'function') falla('interno');
  let r;
  try {
    r = deps.http(ENTR_IA_RUTAS.models.url, { method: 'get', headers: { Authorization: 'Bearer ' + clave } });
  } catch (e) {
    falla('ia_sin_conexion');
  }
  let modelos = 0;
  if (r && Number(r.status) === 200) {
    try { modelos = ((JSON.parse(r.cuerpo).data) || []).length; } catch (e) { modelos = 0; }
  }
  return { estado: Number(r && r.status) || 0, modelos: modelos };
}

// ---------- Socios de MOVE: traer la ficha ya armada ----------
// La PC sube a `socios_move` lo que MOVE sabe de cada socio (cargar_socios_move). Desde Entrenamiento se busca al socio y se crea su ficha con esos
// datos. Lo que MOVE no trae o no se entiende queda vacío y se avisa: sobre todo el nivel, que maneja todo el plan y no se adivina.

const ENTR_MOVE_MAX = 5000;
const ENTR_MOVE_RESULTADOS = 30;

const entrSinTildes = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// La PC sube todos los socios de MOVE. Una fila mal armada se descarta y se cuenta, no frena a las demás: los datos de MOVE vienen a medias.
function cargarSociosMove(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas) || req.filas.length > ENTR_MOVE_MAX) falla('datos_invalidos');
  const ahora = new Date(deps.ahora()).toISOString();
  // Acá entra cualquier socio registrado en MOVE, también los de MOVE Online (Emanuel, 13/12/2026)
  const sedes = AGENDA_SEDES.concat(['online', 'sin_sede']);
  const vistos = {};
  const filas = [];
  let descartadas = 0;
  req.filas.forEach(x => {
    const id = texto(x && x.socio_id), nombre = texto(x && x.nombre).replace(/\s+/g, ' ').slice(0, 120), sede = texto(x && x.sede);
    if (!id || nombre.length < 2 || sedes.indexOf(sede) < 0 || vistos[id]) { descartadas++; return; }
    vistos[id] = true;
    const extra = x.extra && typeof x.extra === 'object' && !Array.isArray(x.extra) ? JSON.stringify(x.extra) : '';
    filas.push({ socio_id: id, sede: sede, nombre: nombre, fnac: texto(x.fnac).slice(0, 20), sexo: texto(x.sexo).slice(0, 20), peso: texto(x.peso).slice(0, 10), altura: texto(x.altura).slice(0, 10),
      objetivo: texto(x.objetivo).slice(0, 600), nivel: texto(x.nivel).slice(0, 40), lesiones: texto(x.lesiones).slice(0, 2000), email: texto(x.email).slice(0, 120),
      datos: extra.length <= 3000 ? extra : '', actualizado: ahora });
  });
  deps.repo.escribir('socios_move', filas);
  // las tareas pendientes siguen la sede y el profe que MOVE muestra hoy
  const tareas = deps.repo.leer('tareas'), usuarios = deps.repo.leer('usuarios');
  if (aplicarMove(tareas, fichasDeMove(filas, usuarios), usuarios)) {
    aplicarCoberturas(tareas, usuarios, deps.hoy(), deps.repo.leer('coberturas'));
    deps.repo.escribir('tareas', tareas);
  }
  return { filas: filas.length, descartadas: descartadas };
}

// Las fechas de MOVE vienen como 1985-03-14 o 14/03/1985
function entrFechaMove(v) {
  const t = texto(v);
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (!m) { const d = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(t); if (d) m = [0, d[3], ('0' + d[2]).slice(-2), ('0' + d[1]).slice(-2)]; }
  if (!m) return '';
  const iso = m[1] + '-' + m[2] + '-' + m[3];
  const f = new Date(iso + 'T12:00:00Z');
  return isNaN(f) || f.toISOString().slice(0, 10) !== iso || m[1] < 1900 ? '' : iso;
}

function entrSexoMove(v) {
  const t = entrSinTildes(v).trim();
  if (/^(m|masc|masculino|hombre|varon|male)$/.test(t)) return 'Masculino';
  if (/^(f|fem|femenino|mujer|female)$/.test(t)) return 'Femenino';
  if (/^(x|nb|no binario|no binarie)$/.test(t)) return 'No binario';
  return '';
}

function entrNumeroMove(v, min, max) {
  const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return n >= min && n <= max ? String(Math.round(n * 100) / 100) : '';   // dos decimales: 1,65 m no puede quedar en 1,7
}

// MOVE califica a los socios con 1, 2 y 3. La equivalencia la definió Emanuel (08/12/2026) y el profe siempre puede cambiarla en la ficha.
// Competitivo y Élite no tienen número en MOVE: los pone el profe a mano.
const ENTR_NIVEL_MOVE_NUMERO = { 1: 'Principiante', 2: 'Intermedio', 3: 'Avanzado' };

// El nivel de MOVE se acepta si es uno de los cinco de la app o uno de los números 1, 2 y 3. Cualquier otro valor (A, B, C, 4...) no se traduce solo.
function entrNivelMove(v) {
  const t = entrSinTildes(v).trim();
  const hallado = ENTR_NIVELES.find(n => entrSinTildes(n) === t);
  if (hallado) return { nivel: hallado, traducido: false };
  const num = /^(nivel\s*)?([123])$/.exec(t);
  return num ? { nivel: ENTR_NIVEL_MOVE_NUMERO[num[2]], traducido: true } : { nivel: '', traducido: false };
}

function entrDesdeMove(m) {
  const avisos = [];
  const { nivel, traducido } = entrNivelMove(m.nivel);
  if (traducido) avisos.push('El nivel viene de MOVE como «' + texto(m.nivel) + '» y se tradujo a ' + nivel + '. Si no coincide (por ejemplo si es competitivo o de élite), cambialo en «Editar ficha».');
  if (texto(m.nivel) && !nivel) avisos.push('En MOVE el nivel figura como «' + texto(m.nivel) + '»: no es uno de los cinco de la app. Elegí el nivel de la ficha antes de generar un plan.');
  if (!texto(m.nivel)) avisos.push('MOVE no tiene el nivel de este socio. Elegilo en la ficha antes de generar un plan.');
  const fnac = entrFechaMove(m.fnac);
  if (texto(m.fnac) && !fnac) avisos.push('No se pudo leer la fecha de nacimiento de MOVE («' + texto(m.fnac) + '»).');
  if (!texto(m.objetivo)) avisos.push('MOVE no tiene el objetivo de este socio.');
  const peso = entrNumeroMove(m.peso, 20, 300);
  let altura = entrNumeroMove(m.altura, 1, 230);
  if (altura && Number(altura) < 3) altura = String(Math.round(Number(altura) * 100));   // 1,76 m → 176 cm
  if (altura && (Number(altura) < 100 || Number(altura) > 230)) altura = '';
  return {
    campos: { nombre: texto(m.nombre).slice(0, 120), fnac: fnac, sexo: entrSexoMove(m.sexo), peso: peso, altura: altura, dep: '', nivel: nivel, email: texto(m.email).slice(0, 120),
      lesiones: texto(m.lesiones).slice(0, 2000), obj: texto(m.objetivo).slice(0, 600) },
    avisos: avisos,
  };
}

// Busca socios de MOVE por nombre (sin importar tildes ni mayúsculas). Dice cuáles ya tienen ficha, para no armarla dos veces.
function entrSociosMove(req, deps) {
  entrSesion(req, deps);
  const filas = deps.repo.leer('socios_move');
  const q = entrSinTildes(req.q).trim();
  const importados = {};
  deps.repo.leer('entr_atletas').forEach(a => { if (a.move_id && a.borrado !== '1') importados[a.move_id] = a.id; });
  const encontrados = q.length < 2 ? [] : filas.filter(f => q.split(/\s+/).every(p => entrSinTildes(f.nombre).indexOf(p) >= 0))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')).slice(0, ENTR_MOVE_RESULTADOS);
  return {
    socios: encontrados.map(f => ({ socio_id: f.socio_id, sede: f.sede, nombre: f.nombre, objetivo: f.objetivo, nivel: f.nivel, atleta_id: importados[f.socio_id] || '' })),
    total: filas.length, actualizado: filas.length ? filas[0].actualizado : '',
  };
}

// Un plan armado en la PC (con recorridos dibujados) entra directo a la ficha del socio. Usa la clave de carga, como las demás subidas de la PC.
// Si el socio no tenía ficha se crea con lo que trae MOVE; si ese mismo texto ya estaba cargado no se repite.
function cargarPlanEntrenamiento(req, deps) {
  exigirClave(req, deps);
  const socio = texto(req.socio_id), p = req.plan || {};
  const txt = String(p.txt == null ? '' : p.txt).trim(), por = entrTxt(req.por_nombre, 80);
  if (!socio || !por || txt.length < 20) falla('datos_invalidos');
  if (txt.length > ENTR_MAX_PLAN) falla('entr_plan_largo');
  const ahora = new Date(deps.ahora()).toISOString();
  const atletas = deps.repo.leer('entr_atletas');
  let atleta = atletas.find(f => f.move_id === socio && f.borrado !== '1');
  if (!atleta) {
    const m = deps.repo.leer('socios_move').find(x => x.socio_id === socio);
    if (!m) falla('no_existe');
    if (atletas.length >= ENTR_MAX_ATLETAS) falla('datos_invalidos');
    atleta = entrAtletaNuevo(socio, entrDesdeMove(m).campos, { dni: '', nombre: por }, ahora, deps);
    deps.repo.agregar('entr_atletas', atleta);
  }
  // `reemplaza`: saca la versión anterior que subió la PC. Si alguien del equipo la corrigió en la app (ya tiene su DNI), no se toca.
  const planes = deps.repo.leer('entr_planes');
  const viejo = planes.findIndex(x => x.id === texto(req.reemplaza) && x.atleta_id === atleta.id && x.borrado !== '1');
  if (viejo >= 0 && planes[viejo].por_dni) falla('prohibido');
  const ya = planes.find(x => x.atleta_id === atleta.id && x.borrado !== '1' && x.txt === txt);
  const sacarViejo = id => {
    if (viejo < 0 || planes[viejo].id === id) return false;
    deps.repo.actualizar('entr_planes', viejo, Object.assign({}, planes[viejo], { borrado: '1' }));
    entrActualizarResumen(atleta.id, deps);
    return true;
  };
  if (ya) return { atleta_id: atleta.id, plan_id: ya.id, ya_estaba: true, reemplazado: sacarViejo(ya.id) };
  const fila = { id: 'pl-' + deps.aleatorio(5), atleta_id: atleta.id, fecha: entrTxt(p.fecha, 10) || deps.hoy(), dep: entrTxt(p.dep, 120), obj: entrTxt(p.obj, 300),
    nivel: entrTxt(p.nivel, 20), txt: txt, por_dni: '', por_nombre: por, ts: ahora, borrado: '', origen: '' };
  deps.repo.agregar('entr_planes', fila);
  entrActualizarResumen(atleta.id, deps);
  return { atleta_id: atleta.id, plan_id: fila.id, ya_estaba: false, reemplazado: sacarViejo(fila.id) };
}

function entrAtletaNuevo(moveId, campos, usuario, ahora, deps) {
  return Object.assign({ id: 'at-' + deps.aleatorio(5), vam_t: '', vam_k: '', ftp: '', notas: '', tests: '[]', metricas: '[]', creado: ahora, creado_dni: usuario.dni, creado_nombre: usuario.nombre,
    actualizado: ahora, actualizado_dni: usuario.dni, actualizado_nombre: usuario.nombre, n_planes: '0', ultimo_plan: '', borrado: '', move_id: moveId }, campos);
}

// Crea la ficha del socio con lo que trae MOVE. Si ya tenía ficha, devuelve esa: nunca se duplica ni se pisa lo que cargó el equipo.
function entrAtletaImportar(req, deps) {
  const { usuario } = entrSesion(req, deps);
  const id = texto(req.socio_id);
  const m = id ? deps.repo.leer('socios_move').find(x => x.socio_id === id) : null;
  if (!m) falla('no_existe');
  const todas = deps.repo.leer('entr_atletas');
  const ya = todas.find(f => f.move_id === id && f.borrado !== '1');
  if (ya) return { atleta: entrAtletaVista(ya), ya_existia: true, avisos: [] };
  if (todas.length >= ENTR_MAX_ATLETAS) falla('datos_invalidos');
  const { campos, avisos } = entrDesdeMove(m);
  const ahora = new Date(deps.ahora()).toISOString();
  const fila = entrAtletaNuevo(id, campos, usuario, ahora, deps);
  deps.repo.agregar('entr_atletas', fila);
  return { atleta: entrAtletaVista(fila), ya_existia: false, avisos: avisos };
}

// ---------- Plantillas: planes que el equipo guarda para reutilizar ----------
// Un plan hecho (con IA o armado a mano) se puede marcar como plantilla. Los demás profes lo usan con otro socio y se copia a su ficha sin pasar por la IA:
// no gasta el cupo de Groq, que alcanza para un plan por minuto entre todo el equipo.

const ENTR_MAX_PLANTILLAS = 300;

function entrContarSemanas(txt) {
  return (String(txt || '').match(/^\s*#{0,3}\s*SEMANA\s+\d+/gim) || []).length;
}

function entrPlantillaVista(f) {
  return { id: f.id, nombre: f.plantilla, dep: f.dep, obj: f.obj, nivel: f.nivel, semanas: entrContarSemanas(f.txt), por: f.plantilla_por || f.por_nombre, fecha: f.fecha };
}

// Sin el texto: la lista es liviana. El texto se copia en el servidor al usar la plantilla.
function entrPlantillas(req, deps) {
  entrSesion(req, deps);
  const lista = deps.repo.leer('entr_planes').filter(p => p.plantilla && p.borrado !== '1').map(entrPlantillaVista);
  lista.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
  return { plantillas: lista };
}

// Marca un plan como plantilla (con nombre) o lo saca. Cualquiera del equipo marca; saca quien lo hizo, quien lo marcó o coordinación.
function entrPlanPlantilla(req, deps) {
  const { usuario } = entrSesion(req, deps);
  const todos = deps.repo.leer('entr_planes');
  const i = todos.findIndex(x => x.id === texto(req.id) && x.borrado !== '1');
  if (i < 0) falla('no_existe');
  const fila = Object.assign({}, todos[i]);
  if (req.quitar) {
    if (!fila.plantilla) return { plan: entrPlanVista(fila) };
    if (!entrEsCoord(usuario) && fila.por_dni !== usuario.dni && fila.plantilla_por !== usuario.nombre) falla('prohibido');
    fila.plantilla = '';
    fila.plantilla_por = '';
  } else {
    const nombre = entrTxt(req.nombre, 80);
    if (nombre.length < 3) falla('datos_invalidos');
    if (!fila.plantilla && todos.filter(p => p.plantilla && p.borrado !== '1').length >= ENTR_MAX_PLANTILLAS) falla('datos_invalidos');
    fila.plantilla = nombre;
    fila.plantilla_por = usuario.nombre;
  }
  deps.repo.actualizar('entr_planes', i, fila);
  return { plan: entrPlanVista(fila) };
}

// Copia la plantilla a la ficha de un atleta, como un plan nuevo suyo. Un doble toque no lo duplica.
function entrPlantillaUsar(req, deps) {
  const { usuario } = entrSesion(req, deps);
  const todos = deps.repo.leer('entr_planes');
  const t = todos.find(x => x.id === texto(req.plantilla_id) && x.plantilla && x.borrado !== '1');
  if (!t) falla('no_existe');
  const atletaId = texto(req.atleta_id);
  if (!deps.repo.leer('entr_atletas').some(f => f.id === atletaId && f.borrado !== '1')) falla('no_existe');
  const repetido = todos.find(x => x.atleta_id === atletaId && x.borrado !== '1' && x.origen === t.id && Date.parse(x.ts) > deps.ahora() - 5 * 60000);
  if (repetido) return { plan: entrPlanVista(repetido), plantilla: t.plantilla };
  const fila = { id: 'pl-' + deps.aleatorio(5), atleta_id: atletaId, fecha: deps.hoy(), dep: t.dep, obj: t.obj, nivel: t.nivel, txt: t.txt, por_dni: usuario.dni, por_nombre: usuario.nombre,
    ts: new Date(deps.ahora()).toISOString(), borrado: '', plantilla: '', plantilla_por: '', origen: t.id };
  deps.repo.agregar('entr_planes', fila);
  entrActualizarResumen(atletaId, deps);
  return { plan: entrPlanVista(fila), plantilla: t.plantilla };
}
