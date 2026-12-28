// PulsoMOVE · Propuestas de mejora (Emanuel, 03/12/2026).
// Todo el equipo (profes y recepción) tiene un botón flotante para contar algo que no funciona o una idea. Emanuel pide cosas concretas
// (a quién, en qué pantalla, qué pasó), así que el formulario lo guía y no deja mandar una frase suelta. Llegan a una bandeja que ven
// admin y coordinación, que las marcan (vista / resuelta / no se hace) y pueden contestar; cada persona ve lo suyo con la respuesta.

const MEJORA_TIPOS = ['falla', 'idea'];
const MEJORA_ESTADOS = ['nueva', 'vista', 'resuelta', 'no_se_hace'];
const MEJORA_MIN = 25;              // letras mínimas del relato: una frase suelta ("no anda") no alcanza para ayudar
const MEJORA_MAX = 1500;
const MEJORA_POR_DIA = 8;           // por persona, para que un botón trabado no llene la bandeja
const MEJORA_DIAS_GUARDAR = 400;
const MEJORA_MIAS = 20;

function mejoraEsCoord(u) {
  return tieneRol(u, 'admin') || tieneRol(u, 'coordinador');
}

function mejoraVista(m) {
  return { id: m.id, ts: m.ts, fecha: m.fecha, dni: m.dni, nombre: m.nombre, sede: m.sede, roles: String(m.roles || '').split(',').filter(Boolean), tipo: m.tipo,
    donde: m.donde, quien: m.quien, texto: m.texto, esperaba: m.esperaba, equipo: m.equipo, estado: m.estado || 'nueva', respuesta: m.respuesta,
    resp_nombre: m.resp_nombre, resp_ts: m.resp_ts };
}

// Lo que mandó esta persona, lo más nuevo primero, con lo que se le contestó
function mejorasMias(req, deps) {
  const { usuario } = sesion(req, deps);
  const mias = deps.repo.leer('mejoras').filter(m => m.dni === usuario.dni).sort((a, b) => (String(a.ts) < String(b.ts) ? 1 : -1)).slice(0, MEJORA_MIAS).map(mejoraVista);
  return { mejoras: mias };
}

function mejoraEnviar(req, deps) {
  const { usuario } = sesion(req, deps);
  const tipo = texto(req.tipo);
  if (MEJORA_TIPOS.indexOf(tipo) < 0) falla('datos_invalidos');
  const que = texto(req.texto).slice(0, MEJORA_MAX);
  if (que.length < MEJORA_MIN) falla('mejora_corta');
  const hoy = deps.hoy();
  const guardadas = deps.repo.leer('mejoras');
  const mias = guardadas.filter(m => m.dni === usuario.dni);
  // un doble toque en "Enviar" no la duplica
  if (mias.some(m => m.texto === que && Date.parse(m.ts) > deps.ahora() - 5 * 60000)) return Object.assign(mejorasMias(req, deps), { enviada: true });
  if (mias.filter(m => m.fecha === hoy).length >= MEJORA_POR_DIA) falla('mejora_tope');
  const limite = sumarDiasProfe(hoy, -MEJORA_DIAS_GUARDAR);
  const vigentes = guardadas.filter(m => String(m.fecha) >= limite);
  if (vigentes.length < guardadas.length) deps.repo.escribir('mejoras', vigentes);
  deps.repo.agregar('mejoras', { id: 'mj-' + deps.aleatorio(5), ts: new Date(deps.ahora()).toISOString(), fecha: hoy, dni: usuario.dni, nombre: usuario.nombre, sede: usuario.sede || '',
    roles: rolesDe(usuario).join(','), tipo: tipo, donde: texto(req.donde).slice(0, 60), quien: texto(req.quien).slice(0, 120), texto: que, esperaba: texto(req.esperaba).slice(0, 600),
    equipo: ['celular', 'compu'].indexOf(texto(req.equipo)) >= 0 ? texto(req.equipo) : '', version: texto(req.version).slice(0, 20), estado: 'nueva', respuesta: '', resp_dni: '', resp_nombre: '', resp_ts: '' });
  return Object.assign(mejorasMias(req, deps), { enviada: true });
}

function mejorasVer(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!mejoraEsCoord(usuario)) falla('prohibido');
  const orden = { nueva: 0, vista: 1, resuelta: 2, no_se_hace: 2 };
  const todas = deps.repo.leer('mejoras').map(mejoraVista).filter(m => veTodasLasSedes(usuario, deps) || m.sede === usuario.sede);
  todas.sort((a, b) => (orden[a.estado] - orden[b.estado]) || (String(a.ts) < String(b.ts) ? 1 : -1));
  const cuenta = e => todas.filter(m => m.estado === e).length;
  return { mejoras: todas.slice(0, 300), nuevas: cuenta('nueva'), vistas: cuenta('vista'), total: todas.length };
}

function mejoraResolver(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!mejoraEsCoord(usuario)) falla('prohibido');
  const estado = texto(req.estado);
  if (MEJORA_ESTADOS.indexOf(estado) < 0) falla('datos_invalidos');
  const todas = deps.repo.leer('mejoras');
  const m = todas.find(x => x.id === texto(req.id));
  if (!m) falla('no_existe');
  m.estado = estado;
  if (req.respuesta !== undefined) m.respuesta = texto(req.respuesta).slice(0, 600);
  m.resp_dni = usuario.dni;
  m.resp_nombre = usuario.nombre;
  m.resp_ts = new Date(deps.ahora()).toISOString();
  deps.repo.escribir('mejoras', todas);
  return mejorasVer(req, deps);
}
