// PulsoMOVE · Lista de precios para recepción (Emanuel, 05/12/2026).
// Reemplaza la planilla de Excel por una pestaña con buscador. La ven recepción y coordinación (solo lectura); la editan administración y
// coordinación (Emanuel y Lucía) y quien administración sume en el panel (hoja `precios_config`, clave 'editores', DNIs separados por coma).
// Cada sede tiene su propia lista; hoy solo está la de Bariloche.
// Un artículo = categoría + nombre + una o más variantes de precio ({n: etiqueta, v: monto}); por ejemplo «Efectivo» y «Tarjeta».
// Los precios de la planilla de Bariloche (diciembre 2026) quedan como carga inicial: el editor la pide con un botón si la sede no tiene nada.

const PRECIOS_MAX = 600;
const PRECIOS_MAX_VARIANTES = 4;

function preCsv(s) {
  return texto(s).split(',').map(x => x.trim()).filter(Boolean);
}

function preEditores(deps) {
  const f = deps.repo.leer('precios_config').find(x => x.clave === 'editores');
  return f ? preCsv(f.valor) : [];
}

function preExigirLector(req, deps) {
  const s = sesion(req, deps);
  if (!(tieneRol(s.usuario, 'recepcion') || tieneRol(s.usuario, 'coordinador') || tieneRol(s.usuario, 'admin') || tieneRol(s.usuario, 'supervision'))) falla('prohibido');
  return s;
}

// Editan administración y coordinación (Emanuel y Lucía, 05/12/2026); además, quien administración tilde en el panel
function preEdita(u, deps) {
  return tieneRol(u, 'admin') || tieneRol(u, 'coordinador') || preEditores(deps).indexOf(u.dni) >= 0;
}

function preExigirEditor(req, deps) {
  const s = preExigirLector(req, deps);
  if (!preEdita(s.usuario, deps)) falla('prohibido');
  return s;
}

function preVariantes(v) {
  const lista = Array.isArray(v) ? v : [];
  const out = [];
  lista.slice(0, PRECIOS_MAX_VARIANTES).forEach(x => {
    const n = texto(x && x.n).slice(0, 40);
    const valor = x && x.v != null && x.v !== '' ? Number(x.v) : null;
    if (valor == null) return;
    if (!isFinite(valor) || valor < 0 || valor > 100000000) falla('datos_invalidos');
    out.push({ n: n, v: Math.round(valor * 100) / 100 });
  });
  return out;
}

function preVista(f) {
  let variantes = [];
  try { variantes = JSON.parse(f.variantes || '[]'); } catch (e) { variantes = []; }
  return { id: f.id, sede: f.sede, categoria: f.categoria, nombre: f.nombre, detalle: f.detalle || '', variantes: variantes, nota: f.nota || '', actualizado: f.actualizado || '', por: f.por_nombre || '' };
}

function preSedeDe(req, usuario) {
  const s = texto(req.sede);
  if (s) { if (SEDES.indexOf(s) < 0) falla('datos_invalidos'); return s; }
  return SEDES.indexOf(usuario.sede) >= 0 ? usuario.sede : 'bariloche';
}

function preciosVer(req, deps) {
  const { usuario, usuarios } = preExigirLector(req, deps);
  const editores = preEditores(deps), edita = preEdita(usuario, deps);
  const todas = deps.repo.leer('precios');
  const conPrecios = SEDES.filter(s => todas.some(f => f.sede === s));
  let sede = preSedeDe(req, usuario);
  // quien solo lee ve las sedes que tienen lista; si la suya no tiene, se abre una que sí
  if (!edita && conPrecios.length && conPrecios.indexOf(sede) < 0) sede = conPrecios[0];
  const filas = todas.filter(f => f.sede === sede).map(preVista);
  const out = { sede: sede, sedes: edita ? SEDES : (conPrecios.length ? conPrecios : [sede]), items: filas, puede_editar: edita, hay_inicial: edita && sede === 'bariloche' && !filas.length };
  if (tieneRol(usuario, 'admin')) {
    out.editores = editores;
    out.personas = usuarios.filter(u => esVerdad(u.activo)).map(u => ({ dni: u.dni, nombre: u.nombre, sede: u.sede })).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }
  return out;
}

function preciosGuardar(req, deps) {
  const { usuario } = preExigirEditor(req, deps);
  const sede = preSedeDe(req, usuario);
  const categoria = texto(req.categoria).slice(0, 60), nombre = texto(req.nombre).slice(0, 100);
  const variantes = preVariantes(req.variantes);
  if (!categoria || !nombre || !variantes.length) falla('datos_invalidos');
  const todas = deps.repo.leer('precios');
  const id = texto(req.id);
  let f = id ? todas.find(x => x.id === id && x.sede === sede) : null;
  if (id && !f) falla('no_existe');
  if (!f) {
    if (todas.filter(x => x.sede === sede).length >= PRECIOS_MAX) falla('datos_invalidos');
    f = { id: 'pr-' + deps.aleatorio(5), sede: sede };
    todas.push(f);
  }
  Object.assign(f, { categoria: categoria, nombre: nombre, detalle: texto(req.detalle).slice(0, 200), variantes: JSON.stringify(variantes), nota: texto(req.nota).slice(0, 200),
    actualizado: new Date(deps.ahora()).toISOString(), por_nombre: usuario.nombre });
  deps.repo.escribir('precios', todas);
  return preciosVer({ sede: sede, token: req.token }, deps);
}

function preciosBorrar(req, deps) {
  const { usuario } = preExigirEditor(req, deps);
  const sede = preSedeDe(req, usuario);
  const todas = deps.repo.leer('precios');
  const sigue = todas.filter(x => !(x.id === texto(req.id) && x.sede === sede));
  if (sigue.length === todas.length) falla('no_existe');
  deps.repo.escribir('precios', sigue);
  return preciosVer({ sede: sede, token: req.token }, deps);
}

// Solo si la sede no tiene ningún precio cargado. Lago Puelo: su hoja de diciembre trae las mismas cifras que la de Bariloche (05/12/2026).
function preciosCargarLista(por, deps, sede) {
  const lista = { bariloche: PRECIOS_INICIAL_BARILOCHE, puelo: PRECIOS_INICIAL_BARILOCHE }[sede];
  if (!lista) falla('datos_invalidos');
  const todas = deps.repo.leer('precios');
  if (todas.some(x => x.sede === sede)) falla('datos_invalidos');
  const ahora = new Date(deps.ahora()).toISOString();
  lista.forEach((x, i) => todas.push({ id: 'pr-i' + sede.slice(0, 2) + String(i + 1).padStart(3, '0'), sede: sede, categoria: x[0], nombre: x[1], detalle: x[2] || '',
    variantes: JSON.stringify(x[3].map(y => ({ n: y[0], v: y[1] }))), nota: x[4] || '', actualizado: ahora, por_nombre: por }));
  deps.repo.escribir('precios', todas);
  return lista.length;
}

function preciosInicial(req, deps) {
  const { usuario } = preExigirEditor(req, deps);
  preciosCargarLista(usuario.nombre, deps, 'bariloche');
  return preciosVer({ sede: 'bariloche', token: req.token }, deps);
}

// Desde la PC con la clave de carga (la usa Claude para dejar la lista en producción sin pasar por una sesión)
function preciosCargarInicial(req, deps) {
  exigirClave(req, deps);
  return { cargados: preciosCargarLista('Carga inicial', deps, texto(req.sede) || 'bariloche') };
}

// Quién puede editar (solo administración)
function preciosEditoresGuardar(req, deps) {
  const { usuarios } = exigirAdmin(req, deps);
  const dnis = (Array.isArray(req.dnis) ? req.dnis : []).map(normalizarDni).filter(d => usuarios.some(u => u.dni === d && esVerdad(u.activo)));
  const filas = deps.repo.leer('precios_config').filter(x => x.clave !== 'editores');
  filas.push({ clave: 'editores', valor: dnis.join(',') });
  deps.repo.escribir('precios_config', filas);
  return preciosVer(req, deps);
}

// Planilla «Lista Precios. Bari 2026», hoja de diciembre. [categoría, artículo, detalle, [[variante, precio]], nota]
// Supuesto a confirmar con Emanuel: en gimnasio, kinesiología y readaptación, el primer precio es efectivo, el segundo tarjeta y el tercero el descuento.
const PRECIOS_INICIAL_BARILOCHE = [
  ['Gimnasio con plan', 'Plan', '', [['Efectivo', 13700], ['Tarjeta', 14400], ['Descuento 10%', 12900]]],
  ['Gimnasio con plan', 'Pase libre x 3 meses', '', [['Efectivo', 34200], ['Tarjeta', 36000], ['Descuento 10%', 32400]]],
  ['Gimnasio con plan', 'Pase libre x 6 meses', '', [['Efectivo', 59400], ['Tarjeta', 62500], ['Descuento 10%', 56250]]],
  ['Gimnasio libre', 'Libre', '', [['Efectivo', 11600], ['Tarjeta', 12300], ['Descuento 10%', 11000]]],
  ['Gimnasio libre', 'Pase libre x 3 meses', '', [['Efectivo', 29700], ['Tarjeta', 31250], ['Descuento 10%', 28125]]],
  ['Gimnasio libre', 'Pase libre x 6 meses', '', [['Efectivo', 51700], ['Tarjeta', 54375], ['Descuento 10%', 50000]]],
  ['Gimnasio por objetivo', 'Libre', '', [['Efectivo', 11600], ['Tarjeta', 12300], ['Descuento 10%', 11000]]],
  ['Gimnasio por objetivo', 'Pase libre x 3 meses', '', [['Efectivo', 29700], ['Tarjeta', 31250], ['Descuento 10%', 28125]]],
  ['Gimnasio por objetivo', 'Pase libre x 6 meses', '', [['Efectivo', 51700], ['Tarjeta', 54375], ['Descuento 10%', 50000]]],
  ['Cross Training', 'Libre', '', [['Efectivo', 13700], ['Tarjeta', 14400], ['Descuento 10%', 12900]]],
  ['Cross Training', 'Libre x 3 meses', '', [['Efectivo', 34200], ['Tarjeta', 36000], ['Descuento 10%', 32400]]],
  ['Cross Training', 'Libre x 6 meses', '', [['Efectivo', 59400], ['Tarjeta', 62500], ['Descuento 10%', 56200]]],
  ['Pack premium', 'Pack premium x 3 meses libre (cross y plan)', '', [['Efectivo', 37700], ['Tarjeta', 39700], ['Descuento 10%', 35700]]],
  ['Pack premium', 'Mes', '', [['Efectivo', 15000], ['Tarjeta', 15800], ['Descuento familia / Move', 14200]]],
  ['Online y día', 'Plan online', '', [['Precio', 10500]], 'El día de prueba es sin cargo'],
  ['Online y día', 'Día de gimnasio', '', [['Precio', 2500]]],
  ['Kinesiología', 'Evaluación', '', [['Efectivo', 4700], ['Tarjeta', 5000]]],
  ['Kinesiología', '1 sesión a la semana', '', [['Efectivo', 4000], ['Tarjeta', 4300], ['Descuento familia / Move', 3800]]],
  ['Kinesiología', '2 sesiones a la semana', '', [['Efectivo', 3500], ['Tarjeta', 3700], ['Descuento familia / Move', 3300]]],
  ['Kinesiología', '3 sesiones a la semana', '', [['Efectivo', 3200], ['Tarjeta', 3400], ['Descuento familia / Move', 3000]]],
  ['Kinesiología', 'Readaptación', '', [['Efectivo', 14800], ['Tarjeta', 15500], ['Descuento familia / Move', 14000]]],
  ['Kinesiología', 'Plantillas', '', [['Precio', 28000]], 'Entrega mínima $24.000'],
  ['Kinesiología', 'Plantillas kids (hasta 6 años inclusive)', '', [['Precio', 19000]], 'Entrega mínima $15.000'],
  ['Kinesiología', 'Botas de presoterapia', '', [['Precio', 2300], ['Socios', 1800]]],
  ['Alimentos', 'Avena', '', [['Precio', 600]]],
  ['Alimentos', 'Alfajor', '', [['Precio', 1300]]],
  ['Alimentos', 'Barras surtidas', '', [['Precio', 400]]],
  ['Alimentos', 'Copos', '', [['Precio', 600]]],
  ['Alimentos', 'Granola', '', [['Precio', 2300]]],
  ['Alimentos', 'Jarabe 200 ml', '', [['Precio', 1200]]],
  ['Alimentos', 'Jarabe 500 ml', '', [['Precio', 1700]]],
  ['Alimentos', 'Levadura en copos', '', [['Precio', 5300]]],
  ['Alimentos', 'Miel', '', [['Precio', 1500]]],
  ['Alimentos', 'Mix El Molino x 100 g', '', [['Precio', 1800]]],
  ['Alimentos', 'Mix El Molino x 300 g', '', [['Precio', 5500]]],
  ['Alimentos', 'Mix energético x 100 g', '', [['Precio', 1100]]],
  ['Alimentos', 'Mix energético x 300 g', '', [['Precio', 3300]]],
  ['Alimentos', 'Mix frutos secos x 100 g', '', [['Precio', 1600]]],
  ['Alimentos', 'Mix frutos secos x 300 g', '', [['Precio', 4800]]],
  ['Alimentos', 'Mix salado x 100 g', '', [['Precio', 1400]]],
  ['Alimentos', 'Pasta de maní (chocolate, natural, cookies, coco, vainilla)', '', [['Precio', 2600]]],
  ['Alimentos', 'Betalanina', '', [['Precio', 6000]]],
  ['Alimentos', 'BCAA 2000', '', [['Precio', 4500]]],
  ['Alimentos', 'BCAA Ultimate', '', [['Precio', 6500]]],
  ['Alimentos', 'Polvo de oro', '', [['Precio', 3600]]],
  ['Alimentos', 'Snack', '', [['Precio', 450]]],
  ['Bebidas', 'Gatorade 500 ml', '', [['Precio', 1000]]],
  ['Bebidas', 'Gatorade 750 ml', '', [['Precio', 1300]]],
  ['Bebidas', 'Agua 500 ml', '', [['Precio', 900]]],
  ['Bebidas', 'Agua 1000 ml', '', [['Precio', 1200]]],
  ['Ropa', 'Musculosa basic tank te', '', [['Precio', 19000]], '2 prendas o más: -10% c/u · Staff: -30% · Liquidación: 25% de descuento'],
  ['Ropa', 'Remera Aron Air', '', [['Precio', 20000]], '2 prendas o más: -10% c/u · Staff: -30%'],
  ['Ropa', 'Short Waione', '', [['Precio', 25000]], '2 prendas o más: -10% c/u · Staff: -30%'],
  ['Ropa', 'Gorras', '', [['Precio', 7000]]],
  ['Ropa', 'Toallas', '', [['Precio', 1000]]],
  ['Cintas', 'Cinta tape Spidertech', '', [['Precio', 13000]]],
];
