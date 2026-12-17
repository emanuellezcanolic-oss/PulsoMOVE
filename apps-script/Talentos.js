// PulsoMOVE · Talentos: candidatos para trabajar en MOVE (Emanuel, 15/12/2026).
// Es la app de reclutamiento traída adentro de PulsoMOVE, como se hizo con EntrenadorMOVE en Entrenamiento.js.
// Recepción solo CARGA candidatos: el CV, el video y los datos de contacto. No ve la lista de nadie más ni los puntajes.
// Coordinación, supervisión y administración ven todo: la lista, la lectura del CV, las entrevistas y las etapas.
// El CV y el video se suben a Cloudinary (una planilla no guarda archivos) y acá queda la dirección. El texto del CV sí
// queda en la planilla, porque de ahí sale la lectura. Son datos personales de gente que no trabaja en MOVE: viven en la
// planilla privada y nada de esto se sube al repositorio.

const TAL_ROLES_VER = ['coordinador', 'admin', 'supervision'];
// En estas tres listas el primer valor es el que queda cuando no eligieron ninguno
const TAL_ETAPAS = ['nuevo', 'leido', 'entrevista', 'prueba', 'contratado', 'descartado'];
const TAL_ESPECIALIDADES = ['Otro', 'Kinesiólogo', 'Entrenador', 'Nutricionista', 'Recepcionista'];
const TAL_DISPONIBLE = ['', 'inmediata', '15 dias', '30 dias'];
const TAL_SEDES = ['cualquiera', 'bariloche', 'bolson', 'puelo'];
const TAL_MAX_TEXTO = 45000;          // una celda de la planilla aguanta 50.000 letras
const TAL_MAX_JSON = 40000;
const TAL_MAX = 3000;                 // candidatos guardados
const TAL_MIOS = 30;                  // lo último que subió una recepcionista, para que vea que llegó
const TAL_POR_DIA = 40;               // por persona: un botón trabado no llena la planilla
const TAL_IA_RUTAS = {
  chat: { metodo: 'post', url: 'https://api.groq.com/openai/v1/chat/completions' },
  models: { metodo: 'get', url: 'https://api.groq.com/openai/v1/models' },
};
const TAL_IA_MAX_TOKENS = 3000;
const TAL_IA_MAX_LETRAS = 30000;
const TAL_IA_MAX_MENSAJES = 6;
const TAL_PAGINAS_MAX = 12;               // páginas del CV escaneado que se guardan por candidato
// Documentos guardados en Drive: en la hoja queda 'drive:<id del archivo>'. Ese id NUNCA sale hacia la pantalla ni entra desde ella:
// la pantalla pide «la página N de este candidato» y el servidor busca el archivo por su cuenta.
const TAL_DRIVE = /^drive:([A-Za-z0-9_-]{10,100})$/;
const TAL_DOC_FORMATO = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/]+={0,2})$/;
const TAL_DOC_MAX = 1500000;              // letras de base64 por página (≈ 1,1 MB de imagen)
const TAL_DOC_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const TAL_URL_OK = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]{1,40}\//;   // solo la cuenta de Cloudinary, y nada de javascript:

// Quién ve todo: coordinación, supervisión y administración. Recepción sola, no.
function talEsCoord(u) {
  return TAL_ROLES_VER.some(r => tieneRol(u, r));
}

function talSesionVer(req, deps) {
  const s = sesion(req, deps);
  if (!talEsCoord(s.usuario)) falla('prohibido');
  exigirVisible(s.usuario, 'tal', deps);
  return s;
}

// Quién puede cargar: recepción (es lo único que hace) y quien ve todo
function talSesionCargar(req, deps) {
  const s = sesion(req, deps);
  if (!talEsCoord(s.usuario) && !tieneRol(s.usuario, 'recepcion')) falla('prohibido');
  exigirVisible(s.usuario, 'tal', deps);
  return s;
}

function talTxt(v, max) {
  return texto(v).slice(0, max);
}

function talJson(txt, porDefecto) {
  try {
    const v = JSON.parse(txt);
    return v && typeof v === 'object' ? v : porDefecto;
  } catch (e) {
    return porDefecto;
  }
}

// Una dirección de archivo solo se guarda si es de la cuenta de Cloudinary del club: así nadie mete un enlace a otra cosa
function talUrl(v) {
  const u = texto(v);
  return u && TAL_URL_OK.test(u) ? u.slice(0, 500) : '';
}

// Lo que la pantalla ve de las páginas: los links de Cloudinary tal cual y los archivos de Drive como la marca 'drive'.
function talPaginasVista(v) {
  const lista = talJson(v, []);
  return Array.isArray(lista) ? lista.map(e => (TAL_DRIVE.test(e) ? 'drive' : e)) : [];
}

// Las páginas del CV escaneado: una lista de links de Cloudinary. Lo que no sea de la cuenta del club se descarta,
// y se corta en TAL_PAGINAS_MAX para que la celda no crezca sin límite. Devuelve el texto listo para guardar.
function talPaginas(v) {
  let lista = v;
  if (typeof lista === 'string') lista = talJson(lista, []);
  if (!Array.isArray(lista)) return '';
  const limpias = lista.map(talUrl).filter(Boolean).slice(0, TAL_PAGINAS_MAX);
  return limpias.length ? JSON.stringify(limpias) : '';
}

function talDeLista(v, lista) {
  const x = texto(v);
  return lista.indexOf(x) >= 0 ? x : lista[0];
}

// Lo que ve recepción de lo que ella misma subió: que llegó, y nada más. Sin puntajes, sin lectura, sin etapa.
function talVistaCarga(f) {
  return { id: f.id, fecha: f.fecha, nombre: f.nombre, sede: f.sede, especialidad: f.especialidad,
    con_cv: !!(f.cv_url || f.cv_texto || f.cv_paginas), con_video: !!f.video_url };
}

function talVista(f) {
  return {
    id: f.id, ts: f.ts, fecha: f.fecha, nombre: f.nombre, sede: f.sede, localidad: f.localidad,
    especialidad: f.especialidad, titulo: f.titulo, email: f.email, telefono: f.telefono,
    matricula: f.matricula, matricula_prov: f.matricula_prov, matricula_vence: f.matricula_vence,
    disponible: f.disponible, pretension: f.pretension, origen: f.origen,
    etapa: f.etapa || 'nuevo', etapa_ts: f.etapa_ts, descarte: f.descarte,
    cv_url: f.cv_url, video_url: f.video_url, cv_texto: f.cv_texto, cv_paginas: talPaginasVista(f.cv_paginas),
    analisis: talJson(f.analisis, null), entrevista: talJson(f.entrevista, null),
    puntaje: f.puntaje === '' || f.puntaje == null ? null : Number(f.puntaje),
    notas: f.notas, referencias: f.referencias,
    alta: f.alta_nombre, actualizado: f.actualizado, actualizado_por: f.act_nombre,
  };
}

function talVigentes(deps) {
  return deps.repo.leer('talentos').filter(f => f.borrado !== '1');
}

function talBuscar(deps, id) {
  const todas = deps.repo.leer('talentos');
  const f = todas.find(x => x.id === texto(id) && x.borrado !== '1');
  if (!f) falla('no_existe');
  return { todas, f };
}

// ---------- Cargar un candidato (lo que hace recepción) ----------

function talCargar(req, deps) {
  const { usuario } = talSesionCargar(req, deps);
  const nombre = talTxt(req.nombre, 120).replace(/\s+/g, ' ').trim();
  if (nombre.split(' ').filter(Boolean).length < 2) falla('nombre_incompleto');
  const hoy = deps.hoy();
  const guardadas = deps.repo.leer('talentos');
  const mias = guardadas.filter(f => f.alta_dni === usuario.dni);
  // un doble toque en "Guardar" no lo duplica
  const repetido = mias.find(f => f.nombre === nombre && Date.parse(f.ts) > deps.ahora() - 5 * 60000);
  if (repetido) return Object.assign(talMios(req, deps), { guardado: true, id: repetido.id });
  if (mias.filter(f => f.fecha === hoy).length >= TAL_POR_DIA) falla('tal_tope');
  if (guardadas.filter(f => f.borrado !== '1').length >= TAL_MAX) falla('tal_lleno');
  const texto_ = talTxt(req.cv_texto, TAL_MAX_TEXTO);
  const id = 'tal-' + deps.aleatorio(6);
  deps.repo.agregar('talentos', {
    id: id, ts: new Date(deps.ahora()).toISOString(), fecha: hoy, nombre: nombre,
    sede: talDeLista(req.sede, TAL_SEDES), localidad: talTxt(req.localidad, 80),
    especialidad: talDeLista(req.especialidad, TAL_ESPECIALIDADES),
    titulo: talTxt(req.titulo, 120), email: talTxt(req.email, 120), telefono: talTxt(req.telefono, 40),
    matricula: talTxt(req.matricula, 40), matricula_prov: talTxt(req.matricula_prov, 40), matricula_vence: talTxt(req.matricula_vence, 10),
    disponible: talDeLista(req.disponible, TAL_DISPONIBLE),
    pretension: talTxt(req.pretension, 60), origen: talTxt(req.origen, 80),
    etapa: 'nuevo', etapa_ts: new Date(deps.ahora()).toISOString(), descarte: '',
    cv_url: talUrl(req.cv_url), video_url: talUrl(req.video_url), cv_texto: texto_,
    analisis: '', entrevista: '', puntaje: '', notas: '', referencias: '',
    alta_dni: usuario.dni, alta_nombre: usuario.nombre,
    actualizado: new Date(deps.ahora()).toISOString(), act_dni: usuario.dni, act_nombre: usuario.nombre, borrado: '',
  });
  return Object.assign(talMios(req, deps), { guardado: true, id: id });
}

// Lo último que subió esta persona. Recepción ve solo esto.
function talMios(req, deps) {
  const { usuario } = talSesionCargar(req, deps);
  const mios = talVigentes(deps).filter(f => f.alta_dni === usuario.dni)
    .sort((a, b) => (String(a.ts) < String(b.ts) ? 1 : -1)).slice(0, TAL_MIOS).map(talVistaCarga);
  return { mios: mios, solo_carga: !talEsCoord(usuario) };
}

// ---------- Ver y trabajar los candidatos (coordinación) ----------

function talVer(req, deps) {
  talSesionVer(req, deps);
  const orden = { nuevo: 0, leido: 1, entrevista: 2, prueba: 3, contratado: 4, descartado: 5 };
  const todos = talVigentes(deps).map(talVista);
  todos.sort((a, b) => (orden[a.etapa] - orden[b.etapa]) || (String(a.ts) < String(b.ts) ? 1 : -1));
  const cuenta = e => todos.filter(c => c.etapa === e).length;
  return { candidatos: todos, nuevos: cuenta('nuevo'), entrevista: cuenta('entrevista'), total: todos.length };
}

// Solo cambia lo que llega: una pantalla vieja no pisa lo que cargó otra
function talGuardar(req, deps) {
  const { usuario } = talSesionVer(req, deps);
  const { todas, f } = talBuscar(deps, req.id);
  const c = req.candidato;
  if (!c || typeof c !== 'object') falla('datos_invalidos');
  const tiene = k => Object.prototype.hasOwnProperty.call(c, k);
  if (tiene('nombre')) {
    const n = talTxt(c.nombre, 120).replace(/\s+/g, ' ').trim();
    if (n.split(' ').filter(Boolean).length < 2) falla('nombre_incompleto');
    f.nombre = n;
  }
  [['localidad', 80], ['titulo', 120], ['email', 120], ['telefono', 40], ['matricula', 40], ['matricula_prov', 40],
   ['matricula_vence', 10], ['pretension', 60], ['origen', 80], ['notas', 1500], ['referencias', 800]]
    .forEach(([k, max]) => { if (tiene(k)) f[k] = talTxt(c[k], max); });
  if (tiene('sede')) f.sede = talDeLista(c.sede, TAL_SEDES);
  if (tiene('especialidad')) f.especialidad = talDeLista(c.especialidad, TAL_ESPECIALIDADES);
  if (tiene('disponible')) f.disponible = talDeLista(c.disponible, TAL_DISPONIBLE);
  if (tiene('cv_url')) f.cv_url = talUrl(c.cv_url);
  if (tiene('video_url')) f.video_url = talUrl(c.video_url);
  if (tiene('cv_texto')) f.cv_texto = talTxt(c.cv_texto, TAL_MAX_TEXTO);
  if (tiene('analisis')) {
    const a = c.analisis == null ? '' : JSON.stringify(c.analisis);
    if (a.length > TAL_MAX_JSON) falla('datos_invalidos');
    f.analisis = a;
  }
  f.actualizado = new Date(deps.ahora()).toISOString();
  f.act_dni = usuario.dni;
  f.act_nombre = usuario.nombre;
  deps.repo.escribir('talentos', todas);
  return talVer(req, deps);
}

// Al descartar se pide el motivo: sin eso no se aprende nada de la búsqueda (RRHH, 03/12/2026)
function talEtapa(req, deps) {
  const { usuario } = talSesionVer(req, deps);
  const etapa = texto(req.etapa);
  if (TAL_ETAPAS.indexOf(etapa) < 0) falla('datos_invalidos');
  const motivo = talTxt(req.descarte, 300);
  if (etapa === 'descartado' && motivo.length < 5) falla('tal_sin_motivo');
  const { todas, f } = talBuscar(deps, req.id);
  f.etapa = etapa;
  f.etapa_ts = new Date(deps.ahora()).toISOString();
  if (etapa === 'descartado') f.descarte = motivo;
  else if (req.descarte !== undefined) f.descarte = motivo;
  f.actualizado = f.etapa_ts;
  f.act_dni = usuario.dni;
  f.act_nombre = usuario.nombre;
  deps.repo.escribir('talentos', todas);
  return talVer(req, deps);
}

function talEntrevista(req, deps) {
  const { usuario } = talSesionVer(req, deps);
  const e = req.entrevista;
  if (!e || typeof e !== 'object') falla('datos_invalidos');
  const guardar = JSON.stringify(e);
  if (guardar.length > TAL_MAX_JSON) falla('datos_invalidos');
  const { todas, f } = talBuscar(deps, req.id);
  f.entrevista = guardar;
  const p = Number(req.puntaje);
  if (req.puntaje != null && isFinite(p)) f.puntaje = String(Math.max(0, Math.min(100, Math.round(p))));
  if (f.etapa === 'nuevo' || f.etapa === 'leido') { f.etapa = 'entrevista'; f.etapa_ts = new Date(deps.ahora()).toISOString(); }
  f.actualizado = new Date(deps.ahora()).toISOString();
  f.act_dni = usuario.dni;
  f.act_nombre = usuario.nombre;
  deps.repo.escribir('talentos', todas);
  return talVer(req, deps);
}

// No se borra la fila: se oculta. Así no se pierde el historial de una búsqueda.
function talBorrar(req, deps) {
  const { usuario } = talSesionVer(req, deps);
  const { todas, f } = talBuscar(deps, req.id);
  f.borrado = '1';
  f.actualizado = new Date(deps.ahora()).toISOString();
  f.act_dni = usuario.dni;
  f.act_nombre = usuario.nombre;
  deps.repo.escribir('talentos', todas);
  return talVer(req, deps);
}

// ---------- Traer los candidatos de la app vieja (una sola vez) ----------
// La app de reclutamiento guardaba los candidatos en Firebase. Se bajan desde ahí a un archivo y se suben acá.
// Solo administración, porque trae etapas y puntajes ya puestos, y no se repite a nadie que ya esté cargado.

const TAL_IMPORTA_MAX = 300;                 // por tanda: más que eso no entra en un pedido de Apps Script
const TAL_ETAPA_VIEJA = { pendiente: 'nuevo', entrevistado: 'entrevista', contratado: 'contratado', descartado: 'descartado' };
const TAL_SEDE_VIEJA = { 'El Bolsón': 'bolson', 'Lago Puelo': 'puelo', 'Bariloche': 'bariloche', 'Cualquier sede': 'cualquiera' };

// Dos veces el mismo nombre es la misma persona: así una importación repetida no duplica a nadie
function talClaveNombre(n) {
  return texto(n).toLowerCase().replace(/\s+/g, ' ').trim();
}

// Copia en «base» solo lo que no tiene. Entra en los objetos de adentro (puntajes, observaciones, seguimiento).
function talCompletar(base, nuevo) {
  const r = Object.assign({}, base);
  Object.keys(nuevo).forEach(k => {
    const a = r[k], b = nuevo[k];
    if (b && typeof b === 'object' && !Array.isArray(b)) r[k] = talCompletar(a && typeof a === 'object' ? a : {}, b);
    else if ((a === undefined || a === null || a === '') && b !== undefined && b !== null && b !== '') r[k] = b;
  });
  return r;
}

function talImportar(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin')) falla('prohibido');
  const lista = req.candidatos;
  if (!Array.isArray(lista) || !lista.length || lista.length > TAL_IMPORTA_MAX) falla('datos_invalidos');
  const todas = deps.repo.leer('talentos');
  const yaEstan = {};
  todas.forEach(f => { if (f.borrado !== '1') yaEstan[talClaveNombre(f.nombre)] = f; });
  const ahora = new Date(deps.ahora()).toISOString();
  const hoy = deps.hoy();
  let importados = 0, salteados = 0, sinNombre = 0, completados = 0;
  const nuevos = [];   // se guardan todos juntos al final: así no se pisan con la reescritura de los que se completaron
  lista.forEach(c => {
    if (!c || typeof c !== 'object') { salteados++; return; }
    const nombre = talTxt(c.nombre, 120).replace(/\s+/g, ' ').trim();
    if (nombre.split(' ').filter(Boolean).length < 2) { sinNombre++; return; }
    const clave = talClaveNombre(nombre);
    if (yaEstan[clave]) {
      // Ya estaba cargado: no se repite, pero si venía sin las páginas del documento y ahora llegan, se le completan.
      // Sirve para el que se trajo antes de que existiera el documento: se vuelve a traer el archivo y queda completo.
      const previo = yaEstan[clave];
      const paginas = talPaginas(c.cv_paginas);
      let cambio = false;
      if (paginas && previo !== true && !previo.cv_paginas) { previo.cv_paginas = paginas; cambio = true; }
      // Lo mismo con la entrevista: se agrega lo que falta, y lo que ya se escribió en PulsoMOVE manda
      if (previo !== true && c.entrevista && typeof c.entrevista === 'object') {
        const junta = JSON.stringify(talCompletar(talJson(previo.entrevista, {}), c.entrevista));
        if (junta !== JSON.stringify(talJson(previo.entrevista, {})) && junta.length <= TAL_MAX_JSON) { previo.entrevista = junta; cambio = true; }
      }
      if (cambio) completados++;
      else salteados++;
      return;
    }
    yaEstan[clave] = true;
    const etapa = TAL_ETAPAS.indexOf(texto(c.etapa)) >= 0 ? texto(c.etapa) : (TAL_ETAPA_VIEJA[texto(c.etapa)] || 'nuevo');
    const sede = TAL_SEDES.indexOf(texto(c.sede)) >= 0 ? texto(c.sede) : (TAL_SEDE_VIEJA[texto(c.sede)] || 'cualquiera');
    const puntaje = Number(c.puntaje);
    const guardarJson = (v, max) => {
      if (v == null) return '';
      const t = JSON.stringify(v);
      return t.length > max ? '' : t;   // lo que no entra en una celda se deja afuera en vez de romper la importación
    };
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(texto(c.fecha)) ? texto(c.fecha) : hoy;
    nuevos.push({
      id: 'tal-' + deps.aleatorio(6), ts: ahora, fecha: fecha, nombre: nombre, sede: sede,
      localidad: talTxt(c.localidad, 80), especialidad: talDeLista(c.especialidad, TAL_ESPECIALIDADES),
      titulo: talTxt(c.titulo, 120), email: talTxt(c.email, 120), telefono: talTxt(c.telefono, 40),
      matricula: talTxt(c.matricula, 40), matricula_prov: '', matricula_vence: '',
      disponible: talDeLista(c.disponible, TAL_DISPONIBLE), pretension: '', origen: talTxt(c.origen, 80),
      etapa: etapa, etapa_ts: ahora, descarte: talTxt(c.descarte, 300),
      cv_url: talUrl(c.cv_url), video_url: talUrl(c.video_url), cv_texto: talTxt(c.cv_texto, TAL_MAX_TEXTO),
      analisis: guardarJson(c.analisis, TAL_MAX_JSON), entrevista: guardarJson(c.entrevista, TAL_MAX_JSON),
      puntaje: isFinite(puntaje) && puntaje > 0 ? String(Math.max(0, Math.min(100, Math.round(puntaje)))) : '',
      notas: talTxt(c.notas, 1500), referencias: '', cv_paginas: talPaginas(c.cv_paginas),
      alta_dni: usuario.dni, alta_nombre: usuario.nombre + ' (traído de la app vieja)',
      actualizado: ahora, act_dni: usuario.dni, act_nombre: usuario.nombre, borrado: '',
    });
    importados++;
  });
  // Si se completó a alguien, se reescribe la hoja entera (lo que además deja al día los encabezados de la columna nueva)
  if (completados) deps.repo.escribir('talentos', todas.concat(nuevos));
  else nuevos.forEach(f => deps.repo.agregar('talentos', f));
  return Object.assign(talVer(req, deps), { importados: importados, salteados: salteados, sin_nombre: sinNombre, completados: completados });
}

// ---------- Documentos del CV (guardados en Drive) ----------

// Sube UNA página del documento de un candidato. Las páginas se suben en orden (no quedan huecos) y subir una que ya
// existe la reemplaza. Pueden subirla quien ve todo y la recepcionista que cargó a ese candidato, nadie más.
function talDocSubir(req, deps) {
  const { usuario } = talSesionCargar(req, deps);
  if (!deps.archivos || typeof deps.archivos.guardar !== 'function') falla('interno');
  // Solo un número entero de verdad: Number(null) y Number('') dan 0 y colarían un pedido sin página como «la primera»
  const n = req.n;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n >= TAL_PAGINAS_MAX) falla('datos_invalidos');
  const datos = typeof req.datos === 'string' ? req.datos : '';
  if (datos.length > TAL_DOC_MAX + 64) falla('datos_invalidos');
  const m = TAL_DOC_FORMATO.exec(datos);
  if (!m || m[2].length > TAL_DOC_MAX) falla('datos_invalidos');
  const todas = deps.repo.leer('talentos');
  const indice = todas.findIndex(x => x.id === texto(req.id) && x.borrado !== '1');
  if (indice < 0) falla('no_existe');
  const f = todas[indice];
  if (!talEsCoord(usuario) && f.alta_dni !== usuario.dni) falla('prohibido');
  const lista = talJson(f.cv_paginas, []);
  const paginas = Array.isArray(lista) ? lista : [];
  if (n > paginas.length) falla('datos_invalidos');
  const anterior = paginas[n];
  const archivo = deps.archivos.guardar('talento-' + f.id + '-pagina-' + (n + 1) + '.' + TAL_DOC_EXT[m[1]], m[1], m[2]);
  paginas[n] = 'drive:' + archivo;
  f.cv_paginas = JSON.stringify(paginas);
  f.actualizado = new Date(deps.ahora()).toISOString();
  f.act_dni = usuario.dni;
  f.act_nombre = usuario.nombre;
  deps.repo.actualizar('talentos', indice, f);
  // la página reemplazada ya no hace falta; si no se puede borrar no pasa nada, la hoja ya apunta a la nueva
  if (typeof anterior === 'string' && TAL_DRIVE.test(anterior)) {
    try { deps.archivos.borrar(anterior.slice(6)); } catch (e) { /* ya no estaba */ }
  }
  return { id: f.id, paginas: paginas.length };
}

// Devuelve UNA página como imagen lista para mostrar. Solo quien ve todo. El archivo sale de lo que la hoja tiene
// guardado para ese candidato, no de nada que mande la pantalla: no hay forma de pedir un archivo ajeno.
function talDocVer(req, deps) {
  talSesionVer(req, deps);
  if (!deps.archivos || typeof deps.archivos.leer !== 'function') falla('interno');
  const { f } = talBuscar(deps, req.id);
  const n = req.n;
  const lista = talJson(f.cv_paginas, []);
  const entrada = Array.isArray(lista) && typeof n === 'number' && Number.isInteger(n) && n >= 0 ? lista[n] : null;
  const marca = typeof entrada === 'string' ? TAL_DRIVE.exec(entrada) : null;
  if (!marca) falla('no_existe');
  let a;
  try {
    a = deps.archivos.leer(marca[1]);
  } catch (e) {
    falla('no_existe');   // el archivo ya no está en la carpeta (lo borraron a mano): la pantalla lo muestra como faltante
  }
  if (!a || !TAL_DOC_EXT[a.mime] || typeof a.base64 !== 'string') falla('interno');
  return { datos: 'data:' + a.mime + ';base64,' + a.base64, n: n };
}

// Revisa si los documentos están listos para andar y, si no, qué falta. Solo administración. Hace una prueba de verdad con
// Drive (guarda una imagen de 1 píxel, la lee y la borra) y devuelve el mensaje real de Google si falla: quien está
// instalando no puede mirar los registros del servidor, y «algo falló» no le dice qué tocar.
const TAL_PIXEL_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function talDocEstado(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin')) falla('prohibido');
  const vigentes = talVigentes(deps);
  const resultado = {
    candidatos: vigentes.length,
    con_documento: vigentes.filter(f => talPaginasVista(f.cv_paginas).length > 0).length,
    drive: { ok: false, detalle: '' },
  };
  if (!deps.archivos || typeof deps.archivos.guardar !== 'function') {
    resultado.drive.detalle = 'Este servidor no tiene el almacenamiento de documentos.';
    return resultado;
  }
  let id = null;
  try {
    id = deps.archivos.guardar('prueba-pulsomove.png', 'image/png', TAL_PIXEL_PNG);
    const a = deps.archivos.leer(id);
    if (!a || !a.base64) throw new Error('Se guardó la imagen de prueba pero no se pudo volver a leer.');
    resultado.drive.ok = true;
  } catch (e) {
    resultado.drive.detalle = String((e && e.message) || e).slice(0, 300);
  } finally {
    if (id) { try { deps.archivos.borrar(id); } catch (e) { /* la prueba no tiene que dejar rastros, pero si no se puede borrar no importa */ } }
  }
  return resultado;
}

// ---------- La IA ----------
// El navegador manda el texto del CV y este servidor llama a Groq con la clave del club (la misma de Entrenamiento).
// Solo pasan las dos rutas y los campos que usa la pantalla, con tope de tamaño: la clave no sale de acá ni se gasta de un golpe.
function talIa(req, deps) {
  talSesionVer(req, deps);
  const clave = deps.props.GROQ_KEY;
  if (!clave) falla('ia_sin_clave');
  if (typeof deps.http !== 'function') falla('interno');
  const ruta = Object.prototype.hasOwnProperty.call(TAL_IA_RUTAS, req.ruta) ? TAL_IA_RUTAS[req.ruta] : null;
  if (!ruta) falla('datos_invalidos');
  const pedido = { method: ruta.metodo, headers: { Authorization: 'Bearer ' + clave } };
  if (ruta.metodo === 'post') {
    const c = req.cuerpo;
    if (!c || typeof c !== 'object' || typeof c.model !== 'string' || c.model.length > 80 || !Array.isArray(c.messages) || !c.messages.length || c.messages.length > TAL_IA_MAX_MENSAJES) falla('datos_invalidos');
    let letras = 0;
    const mensajes = c.messages.map(m => {
      if (!m || ['system', 'user', 'assistant'].indexOf(m.role) < 0 || typeof m.content !== 'string') falla('datos_invalidos');
      letras += m.content.length;
      return { role: m.role, content: m.content };
    });
    if (letras > TAL_IA_MAX_LETRAS) falla('datos_invalidos');
    const cuerpo = { model: c.model, messages: mensajes };
    const tope = Number(c.max_tokens);
    cuerpo.max_tokens = tope > 0 ? Math.min(Math.floor(tope), TAL_IA_MAX_TOKENS) : 1500;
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
