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
    n_planes: Number(f.n_planes) || 0, ultimo_plan: f.ultimo_plan || '',
  };
}

function entrPlanVista(f) {
  return { id: f.id, atleta_id: f.atleta_id, fecha: f.fecha, dep: f.dep, obj: f.obj, nivel: f.nivel, txt: f.txt, por: f.por_nombre, ts: f.ts };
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
    nivel: entrTxt(p.nivel, 20), txt: txt, por_dni: usuario.dni, por_nombre: usuario.nombre, ts: ahora, borrado: '' };
  deps.repo.agregar('entr_planes', fila);
  entrActualizarResumen(atletaId, deps);
  return { plan: entrPlanVista(fila) };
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
