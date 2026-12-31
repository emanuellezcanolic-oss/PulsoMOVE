// PulsoMOVE Profes: los planes que tiene que renovar cada profe (y cada kinesiólogo), día por día.
// El reparto lo calcula la PC (pulso_profes.py) con los datos de MOVE y lo sube con cargar_profe_tareas.
// Acá solo se guarda, se muestra y se marca. No toca nada de recepción (Emanuel, 10/11/2026).

const TIPOS_PROFE = ['Plan nuevo', 'Plan vencido', 'Sin plan', 'Plan sin vencimiento', 'Renovar plan'];
const DIAS_GUARDAR_PROFE = 60;      // las cerradas se guardan dos meses, para ver cuántas hizo cada uno
const DIAS_SEMANA_PROFE = 7;        // "próximos a renovar": lo que viene en la semana

function esProfe(u) {
  return tieneRol(u, 'profe');
}

function sumarDiasProfe(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// La carga del día reemplaza la agenda: lo que ya no viene es porque MOVE muestra el plan renovado (o el socio se fue).
// Lo marcado por el profe se respeta mientras sea el mismo vencimiento; si cambió el vencimiento, es un ciclo nuevo.
// Un «Listo» que al día siguiente MOVE sigue sin mostrar vuelve a la lista; «en papel» no (Emanuel, 26/12/2026)
const REABRIR_DESDE = '2026-12-26';   // lo marcado antes de que existiera la regla no se toca
const NOTA_REABIERTO = '⚠️ Lo marcaste listo, pero MOVE sigue sin el plan nuevo';
const NOTA_NO_SE_PIDE = 'No se le pide el plan: baja, no renueva o venció la membresía';   // se cierra sin contar como hecha (30/12/2026)
const TOPE_DIA_PROFE = 10;            // máximo de planes que se muestran por día; el resto queda en cola

function fusionarProfeTareas(viejas, nuevas, hoy, ts, opciones) {
  const op = opciones || {};
  const renovados = op.renovados || [];
  const porId = {};
  viejas.forEach(v => { porId[v.id] = v; });
  const vistas = {};
  const filas = [];
  let nuevasN = 0, cerradasN = 0;
  nuevas.forEach(n => {
    const v = porId[n.id];
    vistas[n.id] = true;
    const cambioDeProfe = v && v.estado === 'derivada' && v.profe !== n.profe;
    const mismoCiclo = v && v.estado !== 'cerrada' && !cambioDeProfe && String(v.vence || '') === String(n.vence || '');
    if (!mismoCiclo) nuevasN++;
    // de vacaciones: sigue fuera de la lista hasta el día de la vuelta
    const antes = (op.volvieron || []).indexOf(String(n.socio_id)) >= 0;   // escaneó el QR antes de la fecha anotada
    const volvio = mismoCiclo && v.estado === 'vacaciones' && (antes || String(v.vuelve || '') <= hoy);
    const conserva = mismoCiclo && !volvio;
    const marcada = conserva && v.estado === 'hecha' && v.hecha_dni ? fechaArgentina(v.hecha_en) : '';
    const sinCargar = !!marcada && marcada < hoy && marcada >= REABRIR_DESDE && String(v.nota).indexOf(NOTA_COMPROBADO) < 0
      && !renovados.some(x => String(x.socio_id) === String(n.socio_id) && String(x.fecha) >= sumarDiasProfe(marcada, -DIAS_MISMO_PLAN));
    const yaReabierta = conserva && v.estado === 'pendiente' && String(v.nota).indexOf(NOTA_REABIERTO) === 0;
    const desdeCuando = sinCargar ? (op.dia || hoy) : yaReabierta ? v.fecha : n.fecha;
    filas.push({
      id: n.id, fecha: desdeCuando < n.fecha ? desdeCuando : n.fecha, sede: n.sede, profe: n.profe, profe_dni: n.profe_dni, socio_id: n.socio_id, socio_nombre: n.socio_nombre,
      tipo: n.tipo, accion: sinCargar || yaReabierta ? n.accion + ' · ' + NOTA_REABIERTO : n.accion, vence: n.vence, alta: n.alta, vino_vencido: n.vino_vencido, vino_plan: n.vino_plan, creado: n.creado,
      estado: sinCargar ? 'pendiente' : conserva ? v.estado : 'pendiente', hecha_en: conserva && !sinCargar ? v.hecha_en : '', hecha_dni: conserva && !sinCargar ? v.hecha_dni : '',
      nota: sinCargar ? NOTA_REABIERTO : conserva ? v.nota : '', cargada: mismoCiclo && v.cargada ? v.cargada : hoy, cerrada_en: '', vuelve: conserva ? v.vuelve || '' : '',
    });
  });
  const desde = sumarDiasProfe(hoy, -DIAS_GUARDAR_PROFE);
  viejas.forEach(v => {
    if (vistas[v.id]) return;
    if (v.estado === 'cerrada') {
      if (String(v.cerrada_en).slice(0, 10) >= desde) filas.push(v);
      return;
    }
    // de vacaciones: la PC ya no lo agenda (no ocupa lugar en el cupo), pero la marca queda hasta la vuelta para poder deshacerla
    if (v.estado === 'vacaciones' && String(v.vuelve || '') > hoy && (op.volvieron || []).indexOf(String(v.socio_id)) < 0) { filas.push(v); return; }
    cerradasN++;
    const noSePide = v.estado !== 'hecha' && (op.noSePiden || []).indexOf(String(v.socio_id)) >= 0;
    filas.push(Object.assign({}, v, { estado: 'cerrada', cerrada_en: ts, nota: v.estado === 'hecha' ? v.nota : noSePide ? NOTA_NO_SE_PIDE : (v.nota || 'Se cerró sola: MOVE ya no lo muestra pendiente') }));
  });
  return { filas: filas, nuevas: nuevasN, cerradas: cerradasN };
}

function cargarProfeTareas(req, deps) {
  exigirClave(req, deps);
  const hoy = texto(req.hoy) || deps.hoy();
  if (!fechaIsoValida(hoy) || !Array.isArray(req.tareas)) falla('datos_invalidos');
  const lista = req.tareas.map(t => ({
    id: texto(t && t.id), fecha: texto(t && t.fecha), sede: texto(t && t.sede), profe: texto(t && t.profe), profe_dni: normalizarDni(t && t.profe_dni),
    socio_id: texto(t && t.socio_id), socio_nombre: texto(t && t.socio_nombre), tipo: texto(t && t.tipo), accion: texto(t && t.accion),
    vence: texto(t && t.vence), alta: texto(t && t.alta),
    vino_vencido: numeroProfe(t && t.vino_vencido), vino_plan: numeroProfe(t && t.vino_plan), creado: texto(t && t.creado),
  }));
  const valida = t => t.id && fechaIsoValida(t.fecha) && SEDES.indexOf(t.sede) >= 0 && t.profe && t.socio_id && TIPOS_PROFE.indexOf(t.tipo) >= 0;
  if (!lista.every(valida)) falla('datos_invalidos');
  const viejas = deps.repo.leer('profe_tareas');
  const r = fusionarProfeTareas(viejas, lista, hoy, new Date(deps.ahora()).toISOString(),
    { volvieron: volvieronDeVacaciones(deps, viejas, hoy), renovados: Array.isArray(req.renovados) ? req.renovados : [], noSePiden: Array.isArray(req.no_se_piden) ? req.no_se_piden.map(String) : [], dia: fechaIsoValida(texto(req.dia)) ? texto(req.dia) : '' });
  deps.repo.escribir('profe_tareas', r.filas);
  return { nuevas: r.nuevas, cerradas: r.cerradas, total: lista.length };
}

// Planes que la PC detectó renovados en MOVE (también editando las rutinas que ya existían; Emanuel, 01/12/2026). Quedan como
// tarea hecha el día del cambio aunque nadie haya tocado «Listo». hecha_dni va vacío: no es una marca hecha en la app.
const DIAS_MISMO_PLAN = 7;
const DIAS_ANOTAR_TARDE = 14;   // hasta cuándo un «hice el plan de otro profe» se toma como ese mismo plan (la PC reenvía 14 días)

function cargarProfePlanesHechos(req, deps) {
  exigirClave(req, deps);
  const hoy = texto(req.hoy) || deps.hoy();
  if (!fechaIsoValida(hoy) || !Array.isArray(req.filas)) falla('datos_invalidos');
  const lista = req.filas.map(x => ({
    socio_id: texto(x && x.socio_id), socio_nombre: texto(x && x.socio_nombre), sede: texto(x && x.sede), profe: texto(x && x.profe),
    profe_dni: normalizarDni(x && x.profe_dni), fecha: texto(x && x.fecha), ts: texto(x && x.ts),
  }));
  if (!lista.every(x => x.socio_id && x.profe && x.profe_dni && SEDES.indexOf(x.sede) >= 0 && fechaIsoValida(x.fecha) && !isNaN(Date.parse(x.ts)))) falla('datos_invalidos');
  const filas = deps.repo.leer('profe_tareas');
  let anotados = 0, estaban = 0, corregidos = 0;
  lista.forEach(x => {
    const id = 'md-' + x.socio_id + '-' + x.fecha;
    // lo anotado solo con otro día (Emanuel 04/12: lo editado de madrugada cuenta para el día anterior): se corrige el día
    const mal = filas.find(t => t.socio_id === x.socio_id && t.hecha_en === x.ts && String(t.id).indexOf('md-') === 0 && t.id !== id);
    if (mal) { mal.id = id; mal.fecha = x.fecha; corregidos++; return; }
    const desde = sumarDiasProfe(x.fecha, -DIAS_MISMO_PLAN), hasta = sumarDiasProfe(x.fecha, DIAS_MISMO_PLAN);
    const tarde = sumarDiasProfe(x.fecha, DIAS_ANOTAR_TARDE);
    const ya = filas.some(t => t.id === id || (t.socio_id === x.socio_id && t.hecha_en && t.estado !== 'vacaciones' && fechaArgentina(t.hecha_en) >= desde
      && fechaArgentina(t.hecha_en) <= (t.tipo === 'Plan extra' ? tarde : hasta)));
    if (ya) { estaban++; return; }
    filas.push({ id: id, fecha: x.fecha, sede: x.sede, profe: x.profe, profe_dni: x.profe_dni, socio_id: x.socio_id, socio_nombre: x.socio_nombre,
      tipo: 'Renovar plan', accion: 'Plan renovado en MOVE', vence: '', alta: '', estado: 'hecha', hecha_en: x.ts, hecha_dni: '',
      nota: NOTA_COMPROBADO + ' · se anotó solo', cargada: hoy, cerrada_en: '' });
    anotados++;
  });
  if (anotados || corregidos) deps.repo.escribir('profe_tareas', filas);
  return corregidos ? { anotados: anotados, ya_estaban: estaban, corregidos: corregidos } : { anotados: anotados, ya_estaban: estaban };
}

// Hizo el plan: está hecha, o se cerró teniendo la marca de hecha. «En papel», «de vacaciones» y «no es mi entrenado» tienen fecha de marca pero no son un plan hecho.
function hizoElPlan(t) {
  if (!t.hecha_en) return false;
  return t.estado === 'hecha' || (t.estado === 'cerrada' && !/^(Tiene el plan en papel|De vacaciones|No es su)/.test(String(t.nota)));
}

function vistaTareaProfe(t, hoy) {
  const dias = t.fecha < hoy ? Math.round((Date.parse(hoy) - Date.parse(t.fecha)) / 86400000) : 0;
  return {
    id: t.id, fecha: t.fecha, sede: t.sede, profe: t.profe, socio_id: t.socio_id, socio_nombre: t.socio_nombre, tipo: t.tipo, accion: t.accion,
    vence: t.vence, alta: t.alta, estado: t.estado, hecha_en: t.hecha_en, nota: t.nota, atraso: dias,
    vino_vencido: numeroProfe(t.vino_vencido), vino_plan: numeroProfe(t.vino_plan), creado: t.creado || '',
  };
}

const ORDEN_TIPO_PROFE = { 'Plan nuevo': 0, 'Plan vencido': 1, 'Sin plan': 2, 'Plan sin vencimiento': 3, 'Renovar plan': 4, 'Plan extra': 5 };

// Veces que vino el socio (la PC las cuenta con las asistencias de MOVE); vacío = no se sabe
function numeroProfe(v) {
  const n = Number(v);
  return v === '' || v == null || isNaN(n) ? '' : String(Math.max(0, Math.round(n)));
}

// Orden para cambiar planes (Emanuel, 23/12/2026): 1º quien pidió el cambio · 2º el socio nuevo · 3º vencidos o sin plan, primero
//   el que más veces vino desde que venció y después el vencido hace más tiempo · 4º por vencer, el más próximo
function ordenProfe(a, b) {
  const primero = t => (String(t.accion || '').indexOf('🙋') >= 0 ? 0 : t.tipo === 'Plan nuevo' ? 1 : 2);
  const alDia = t => (ORDEN_TIPO_PROFE[t.tipo] >= ORDEN_TIPO_PROFE['Renovar plan'] ? 1 : 0);
  const usos = t => Number(t.vino_vencido) || 0;
  const vence = t => String(t.vence || '9999-12-31');
  return (primero(a) - primero(b)) || (alDia(a) - alDia(b)) || (usos(b) - usos(a)) || (vence(a) < vence(b) ? -1 : vence(a) > vence(b) ? 1 : 0)
    || (ORDEN_TIPO_PROFE[a.tipo] - ORDEN_TIPO_PROFE[b.tipo]) || (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
}

// Ponerse al día (Emanuel, 30/12/2026): cuántos atrasados quedan, qué día están repartidos los últimos y el ritmo normal de después
const TIPOS_ATRASADOS = ['Plan vencido', 'Sin plan', 'Plan sin vencimiento'];
function ponerseAlDia(abiertas, hoy, cupo) {
  const pendientes = abiertas.filter(t => t.estado === 'pendiente');
  const atrasados = pendientes.filter(t => TIPOS_ATRASADOS.indexOf(t.tipo) >= 0);
  if (!atrasados.length || !cupo) return null;
  const fechas = atrasados.map(t => t.fecha > hoy ? t.fecha : hoy).sort();
  // Recomendación (Emanuel, 30/12/2026): con 2 o 3 planes más por día, qué día termina con los atrasados
  const diaDe = t => (t.fecha > hoy ? t.fecha : hoy);
  const dias = pendientes.map(diaDe).filter((d, i, l) => l.indexOf(d) === i).sort();
  const porDia = Math.min(cupo, TOPE_DIA_PROFE), mas = [];
  let antes = fechas[fechas.length - 1];
  [2, 3].forEach(extra => {
    const fin = dias.filter((d, i) => fechas.filter(f => f <= d).length + extra * (i + 1) >= atrasados.length)[0];
    if (fin && fin < antes) { mas.push({ n: porDia + extra, fecha: fin }); antes = fin; }
  });
  return { atrasados: atrasados.length, mas: mas, por_dia: porDia, fecha: fechas[fechas.length - 1], despues: Math.max(1, Math.ceil((pendientes.length - atrasados.length) / 21)) };
}

// Lo de un profe: hoy (lo del día y lo atrasado), los próximos días y cuánto lleva hecho.
function agendaDeProfe(filas, hoy, cupo) {
  const hasta = sumarDiasProfe(hoy, DIAS_SEMANA_PROFE);
  const abiertas = filas.filter(t => t.estado !== 'cerrada');
  let hoyLista = abiertas.filter(t => (t.estado === 'pendiente' && t.fecha <= hoy) || (t.estado === 'hecha' && (String(t.hecha_en).slice(0, 10) === hoy || fechaArgentina(t.hecha_en) === hoy))).sort(ordenProfe);
  // El día pide siempre su cupo: si un lugar quedó libre (vacaciones, no es su socio, papel, ya hecho) entra otro socio (Emanuel, 23/12/2026).
  // Solo en días en que la PC le puso planes: así no aparece nada en fines de semana, feriados ni ausencias.
  const trae = filas.some(t => t.fecha === hoy) ? Math.max(0, Math.min(Number(cupo) || 0, TOPE_DIA_PROFE) - hoyLista.filter(t => !(t.estado === 'hecha' && (t.tipo === 'Plan extra' || String(t.id).indexOf('md-') === 0))).length) : 0;
  const reemplazos = abiertas.filter(t => t.fecha > hoy && t.estado === 'pendiente')
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : ordenProfe(a, b))).slice(0, trae);
  reemplazos.forEach(t => hoyLista.push(t));
  hoyLista.sort(ordenProfe);
  // tope por día: lo que no entra queda en cola y se avisa cuántos son (Emanuel, 26/12/2026)
  const cuentan = hoyLista.filter(t => t.estado === 'hecha' && t.tipo !== 'Plan extra' && String(t.id).indexOf('md-') !== 0).length;
  const porHacer = hoyLista.filter(t => t.estado === 'pendiente');
  const enCola = porHacer.slice(Math.max(0, TOPE_DIA_PROFE - cuentan));
  hoyLista = hoyLista.filter(t => enCola.indexOf(t) < 0);
  const proximas = abiertas.filter(t => t.fecha > hoy && t.fecha <= hasta && t.estado === 'pendiente' && reemplazos.indexOf(t) < 0).sort(ordenProfe);
  const mes = hoy.slice(0, 7);
  // el mes cuenta solo los planes hechos: cerrarse sola no suma (Emanuel, 30/12/2026)
  const delMes = filas.filter(t => hizoElPlan(t) && fechaArgentina(t.hecha_en).slice(0, 7) === mes);
  return {
    hoy: hoyLista.map(t => vistaTareaProfe(t, hoy)),
    proximas: proximas.map(t => vistaTareaProfe(t, hoy)),
    resumen: {
      pendientes_hoy: hoyLista.filter(t => t.estado === 'pendiente').length,
      hechas_hoy: hoyLista.filter(t => t.estado === 'hecha').length,
      // hechos hoy que nadie asignó (Plan extra o plan detectado en MOVE sin tarea): suman al trabajo pero no al «de N» del panel (Emanuel, 09/12/2026)
      extras_hoy: hoyLista.filter(t => t.estado === 'hecha' && (t.tipo === 'Plan extra' || String(t.id).indexOf('md-') === 0)).length,
      atrasadas: hoyLista.filter(t => t.estado === 'pendiente' && t.fecha < hoy).length,
      nuevos: hoyLista.filter(t => t.estado === 'pendiente' && t.tipo === 'Plan nuevo').length,
      proximas: proximas.length,
      en_cola: enCola.length,
      al_dia: ponerseAlDia(abiertas, hoy, Number(cupo) || 0),
      en_agenda: abiertas.filter(t => t.estado === 'pendiente').length,
      hechas_mes: delMes.length,
      en_papel: filas.filter(t => t.estado === 'papel').length,
      derivadas: filas.filter(t => t.estado === 'derivada').length,
    },
  };
}

// profe → lo suyo. coordinador → los profes de su sede. admin → la sede que pida (o todas).
// Cuántos planes por día le tocan: lo calcula la PC cada mañana (tablero de coordinación)
function cupoDeProfe(deps, filas) {
  const nombre = (filas[0] || {}).profe;
  const c = nombre ? coordinacionPorProfe(deps, '')[nombre] : null;
  return c ? Number(c.cupo) || 0 : 0;
}

function profeTareas(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const hoy = deps.hoy();
  const filas = deps.repo.leer('profe_tareas');
  const coordina = tieneRol(usuario, 'admin') || tieneRol(usuario, 'coordinador');
  const out = { hoy: hoy };
  // Cada pantalla pide solo su parte (30/12/2026): 'mio' = Mis planes y Mi mes; 'equipo' = Planes y llegadas y Tareas del mes;
  // 'agenda' = Horarios, sábados y vacaciones. Sin parte viene todo (versiones anteriores de la web).
  const parte = texto(req.parte);
  if (esProfe(usuario) && parte !== 'equipo' && parte !== 'agenda') {
    const mias = filas.filter(t => t.profe_dni === usuario.dni);
    out.mio = agendaDeProfe(mias, hoy, cupoDeProfe(deps, mias));
    out.mio.reeval = reevalDeProfe(usuario, deps, hoy, usuarios);
    out.mio.sin_objetivo = sociosSinObjetivo(usuario, deps);
    out.mio.extra = sociosPlanExtra(usuario, deps);
    const segAvisos = avisosYSeguimientoProfe(usuario, usuarios, deps);
    out.mio.avisos_condicion = segAvisos.avisos;
    out.mio.seguimiento_socios = segAvisos.seguimiento;
    out.mio.avisos_dueno = avisosDuenoDe(usuario, deps, usuarios);
    out.mio.revisiones = revisionesDeProfe(usuario, deps, hoy);
    out.mio.opciones = opcionesDeProfe(usuario, usuarios);
    out.mio.mes = mesDeProfe(usuario, deps, hoy);
    out.mio.hechas = hechasDeProfe(filas, usuario.dni, hoy);
    out.mio.meses_anteriores = mesesAnterioresDeProfe(usuario, deps, filas, hoy);
    const pronto = sumarDiasProfe(hoy, DIAS_AL_RENOVAR);
    const renueva = {};
    filas.forEach(t => { if (t.profe_dni === usuario.dni && t.estado === 'pendiente' && t.fecha <= pronto) renueva[t.socio_id] = true; });
    out.mio.auditoria = auditoriaDeProfe(usuario.dni, deps, hoy, { planesHoy: out.mio.resumen.pendientes_hoy + out.mio.resumen.hechas_hoy, renueva: renueva });
    out.mio.sabados = sabadosDeProfe(usuario, deps, hoy);
    out.mio.tareas_mes = tareasMesDeDni(deps, usuario.dni, mesDe(hoy), hoy);
    out.mio.membresias = membresiasDeProfe(deps, usuario);
    const aus = ausenciasActivas(deps, hoy);
    const mia = aus.find(a => a.profe_dni === usuario.dni && a.desde <= sumarDiasProfe(hoy, a.tipo === 'vacaciones' ? 30 : 14));   // las vacaciones se avisan con el mismo horizonte con que la PC adelanta los planes
    out.mio.ausencia = mia ? vistaAusencia(mia) : null;
    out.mio.avisos_cubrir = avisosCubrirDe(usuario, usuarios, deps, hoy);
    out.mio.vacaciones = vacacionesDe(deps.repo.leer('profe_ausencias'), usuario.dni, hoy);
    out.mio.mediciones = medicionesDeProfe(deps, usuario, hoy, out.mio.tareas_mes);
    // Pendientes con socios (Pendientes.js): aparte de los planes, así no bajan nada mientras están pendientes
    out.mio.pendientes_socio = psDeProfe(usuario, deps, hoy);
    out.mio.resumen.pedidos_socio_hechos_mes = out.mio.pendientes_socio.hechos_mes;
  }
  if (coordina && parte === 'mio' && out.mio) out.ve_todas = !tieneRol(usuario, 'admin') && lectTodas(usuario, deps);
  else if (coordina) {
    const veTodas = !tieneRol(usuario, 'admin') && lectTodas(usuario, deps);   // coordinación con «todas las sedes» (ej. Belén) elige sede; admin ve todas si no pide una
    const sede = tieneRol(usuario, 'admin') ? texto(req.sede) : (veTodas ? (texto(req.sede) || usuario.sede) : usuario.sede);
    if (sede && SEDES.indexOf(sede) < 0) falla('datos_invalidos');
    out.ve_todas = veTodas;
    const deSede = filas.filter(t => !sede || t.sede === sede);
    const nombres = [];
    deSede.forEach(t => { if (nombres.indexOf(t.profe) < 0) nombres.push(t.profe); });
    out.sede = sede || '';
    const armarEquipo = parte !== 'agenda';
    const rev = armarEquipo ? revisionesPorProfe(deps, hoy, sede) : {};
    const coord = armarEquipo ? coordinacionPorProfe(deps, sede) : {};
    // REGLA FIJA (Emanuel, 30/12/2026): cada profe es de su sede. Hacerle planes a un profe de otra sede (Belén o Enzo a Hugo, a pedido)
    // no lo mueve de sede. No cambiar sin que Emanuel lo pida; la cuida tests/tablero_sede.test.js.
    // El único que trabaja en dos sedes es Emanuel (el admin): Bolsón y Lago Puelo. Sale en las dos con los números de ambas.
    const coordTodas = sede && armarEquipo ? coordinacionPorProfe(deps, '') : coord;
    out.agenda = agendaEquipo(usuario, usuarios, deps, hoy);
    out.agenda.ausencias = ausenciasActivas(deps, desdeLista(hoy)).map(vistaAusencia);
    out.agenda.recepcion = recepcionDelEquipo(usuarios);
    out.agenda.reemplazos = reemplazosPosibles(usuarios);
    out.agenda.direccion = direccionDelEquipo(usuarios);
    out.agenda.vacaciones = tablaVacaciones(deps.repo.leer('profe_ausencias'), out.agenda.profes.concat(out.agenda.recepcion, out.agenda.direccion), hoy);
    const deRecepcion = recepcionCubierta(deps);
    out.agenda.ausencias.forEach(a => a.cubren.forEach(c => {
      c.horas = out.agenda.recepcion.some(x => x.dni === a.profe_dni)
        ? liqRedondeo(deRecepcion.filter(f => f.titular_dni === a.profe_dni && f.cubre_dni === c.profe_dni && f.fecha >= c.desde && f.fecha <= c.hasta).reduce((t, f) => t + (Number(f.horas) || 0), 0), 2)
        : horasDeCobertura(out.agenda.horarios, a.profe, c).horas;
    }));
    if (!armarEquipo) {
      out.ve_liq = tieneRol(usuario, 'admin');
      if (!veTodasLasSedes(usuario, deps)) recortarAgendaASede(out.agenda, usuario.sede, deps, hoy);
      return out;
    }
    const diasMes = deps.repo.leer('profe_dias').filter(d => String(d.fecha).slice(0, 7) === hoy.slice(0, 7));
    const cubrio = cubiertosPorDni(filas, mesDe(hoy));
    const ausHoy = deps.repo.leer('profe_ausencias');
    const tmHoy = tareasDelMes(deps, mesDe(hoy));
    const mesQueViene = mesDe(sumarDiasProfe(mesDe(hoy) + '-01', 32));
    out.tareas_mes = { mes: mesDe(hoy), lista: tmHoy.lista, origen: tmHoy.origen, siguiente: Object.assign({ mes: mesQueViene }, tareasDelMes(deps, mesQueViene)) };
    out.ve_liq = tieneRol(usuario, 'admin');
    out.pendientes_socio_atrasados = psAtrasados(deps, hoy, sede);
    // el horario que se muestra es el de la app (lo edita coordinación), no el que calculó la PC a la mañana
    const horarioDe = n => out.agenda.horarios.filter(x => mismoProfe(x.profe, n));
    // Cada profe va en la sede de su usuario; solo al admin le cuentan además sus horarios. Los socios con profe de otra sede van aparte.
    const trabajaEn = n => {
      if (!sede) return true;
      const suyos = usuarios.filter(u => esProfe(u) && mismoProfe(u.nombre, n));
      const porHorario = !suyos.length || suyos.some(u => tieneRol(u, 'admin'));   // sin usuario, lo único que se sabe es el horario
      const sedesDe = suyos.map(u => u.sede).concat(porHorario ? horarioDe(n).map(h => h.sede) : []);
      return !sedesDe.length || sedesDe.indexOf(sede) >= 0;   // de quien no se sabe nada, se muestra
    };
    out.de_otra_sede = nombres.filter(n => !trabajaEn(n)).sort().map(n => {
      const socios = {};
      deSede.forEach(t => { if (t.profe === n && t.estado === 'pendiente') socios[t.socio_id] = t.socio_nombre; });
      return { profe: n, socios: Object.keys(socios).map(k => socios[k]).sort() };
    }).filter(x => x.socios.length);
    out.equipo = nombres.filter(trabajaEn).sort().map(n => {
      const suyas = deSede.filter(t => t.profe === n);
      const a = agendaDeProfe(suyas, hoy, cupoDeProfe(deps, suyas));
      const dni = (deSede.find(t => t.profe === n && t.profe_dni) || {}).profe_dni;
      const dias = diasMes.filter(d => d.dni === dni);
      const aud = dni ? auditoriaDeProfe(dni, deps, hoy) : null;
      const h = horarioDe(n);
      const base = coord[n] || (coordTodas[n] ? Object.assign({}, coordTodas[n], { de_otra_sede: true }) : null);
      const co = base ? Object.assign({}, base, h.length ? { horas_semana: horasSemanaDe(h), horario: textoHorario(h) } : {}) : null;
      return { profe: n, con_usuario: !!dni, resumen: a.resumen, hoy: a.hoy, revisiones: rev[n] || null, coord: co,
        cubrio_mes: dni ? cubrio[dni] || 0 : 0, ausente: dni ? (x => (x ? vistaAusencia(x) : null))(ausenteEl(ausHoy, dni, hoy)) : null,
        tareas_mes: dni ? (x => ({ hechas: x.hechas, total: x.total, pct: x.pct, puntos: x.puntos, lista: x.lista }))(tareasMesDeDni(deps, dni, mesDe(hoy), hoy)) : null,
        liq: tieneRol(usuario, 'admin') ? liqDeProfe(deps, n, dni) : null,
        auditoria: aud ? { puntaje: aud.puntaje, nivel: aud.nivel, cambio_semana: aud.cambio_semana, secciones: aud.secciones, cuantos: aud.cuantos, repetido: aud.repetido, pendientes: aud.pendientes.slice(0, 40), dejadas: aud.dejadas.slice(0, 40) } : null,
        dias: { completos: dias.length, en_una_hora: dias.filter(d => Number(d.minutos) <= META_HORA_MIN).length } };
    });
  }
  if (!out.mio && !out.equipo) falla('prohibido');
  if (out.agenda && !veTodasLasSedes(usuario, deps)) recortarAgendaASede(out.agenda, usuario.sede, deps, hoy);
  return out;
}

// El profe marca que renovó el plan. También puede desmarcarlo. A la mañana siguiente la PC mira MOVE y la cierra.
function profeMarcar(req, deps) {
  const { usuario } = sesion(req, deps);
  const filas = deps.repo.leer('profe_tareas');
  const t = filas.find(x => x.id === texto(req.id) && x.estado !== 'cerrada');
  if (!t) falla('no_existe');
  if (!puedeMarcarProfe(usuario, t)) falla('prohibido');
  if (req.hecha === false) {
    t.estado = 'pendiente'; t.hecha_en = ''; t.hecha_dni = '';
  } else {
    t.estado = 'hecha'; t.hecha_en = new Date(deps.ahora()).toISOString(); t.hecha_dni = usuario.dni;
  }
  t.nota = texto(req.nota).slice(0, 300);
  deps.repo.escribir('profe_tareas', filas);
  return { tarea: vistaTareaProfe(t, deps.hoy()), dia_completo: req.hecha === false ? null : anotarDiaCompleto(usuario, filas, deps) };
}

// ---------- Reevaluaciones recomendadas (Emanuel, 10/11/2026) ----------
// Es solo una recomendación: una por día hábil, del socio con la evaluación más vieja al más reciente, en un horario
// en que el socio ya suele venir, con menos gente y con su profe. El profe se la pide a recepción con un botón.

const DIAS_REEVAL = 56;              // meta institucional: reevaluar a los 56 días
const RECOMENDADAS_SEMANA = 4;       // una por día, en los próximos 4 días hábiles
const DIAS_PROPUESTA = 5;            // para un socio elegido a mano: el mejor horario de los próximos 5 días hábiles
const MIRAR_PRIMEROS = 10;           // para encontrarle día a la recomendación se mira entre los 10 más atrasados
const TIPO_PEDIDO_REEVAL = 'Coordinar reevaluación · lo pide el profe';   // empieza como la de siempre: la PC la sigue igual
const NOMBRES_DIA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

function normNombre(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
}

// 0 = lunes, como el mapa de calor
function diaSemanaIso(iso) {
  return (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7;
}

function habilesDespues(hoy, n) {
  const out = [];
  let d = hoy;
  while (out.length < n) {
    d = sumarDiasProfe(d, 1);
    if (diaSemanaIso(d) < 5) out.push(d);
  }
  return out;
}

// '1-14:00:5|3-18:00:2' → { '1': { '14:00': 5 }, '3': { '18:00': 2 } }
function leerHabitos(s) {
  const out = {};
  String(s || '').split('|').filter(Boolean).forEach(p => {
    const m = /^(\d)-(\d\d:\d\d):(\d+)$/.exec(p);
    if (m) (out[m[1]] = out[m[1]] || {})[m[2]] = Number(m[3]);
  });
  return out;
}

// { hora: { cupo, reservas, profes: [nombres normalizados] } } de un día, con las reservas de los próximos días
function franjasDelDia(proximas, sede, fecha) {
  const out = {};
  proximas.forEach(f => {
    if (f.tipo !== 'franja' || f.sede !== sede || f.fecha !== fecha) return;
    const h = out[f.hora] = out[f.hora] || { cupo: 0, reservas: 0, profes: [] };
    h.cupo += Number(f.cupo) || 0;
    h.reservas += Number(f.reservas) || 0;
    if (f.profe) h.profes.push(normNombre(f.profe));
  });
  return out;
}

function libreDe(franja, patron, sede, dia, hora) {
  if (franja.cupo > 0) return Math.max(0, 1 - franja.reservas / franja.cupo);
  const p = patron.find(x => x.sede === sede && x.tipo === 'patron' && String(x.clave) === String(dia) && x.hora === hora);
  return p && p.ocupacion !== '' && p.ocupacion != null ? Math.max(0, 1 - Number(p.ocupacion)) : 0.5;
}

// Propuesta para un socio un día dado. estricta: solo en una hora en que el socio suele venir.
function propuestaDia(c, fecha, ctx, estricta) {
  const dia = diaSemanaIso(fecha);
  const clave = c.sede + '|' + fecha;
  ctx.memo = ctx.memo || {};
  const franjas = ctx.memo[clave] = ctx.memo[clave] || franjasDelDia(ctx.proximas, c.sede, fecha);
  const profe = normNombre(c.profe);
  // si conocemos el horario del profe, manda el horario; si no, el profe que figura en la clase de MOVE
  const suyo = (ctx.horarios || []).filter(x => normNombre(x.profe) === profe);
  const conProfe = Object.keys(franjas).filter(h => (suyo.length ? enHorario(suyo, c.sede, dia, h) : franjas[h].profes.indexOf(profe) >= 0));
  if (!conProfe.length) return null;
  const hab = leerHabitos(c.habitos)[String(dia)] || {};
  const suyas = conProfe.filter(h => hab[h]);
  const opciones = suyas.length ? suyas : (estricta ? [] : conProfe);
  if (!opciones.length) return null;
  const puntaje = h => libreDe(franjas[h], ctx.patron, c.sede, dia, h) + (hab[h] || 0) / 100;
  const hora = opciones.sort((a, b) => puntaje(b) - puntaje(a) || (a < b ? -1 : 1))[0];
  const f = franjas[hora];
  const ocupacion = f.cupo > 0 ? `${f.reservas} de ${f.cupo} lugares reservados` : 'suele haber poca gente';
  const motivo = suyas.length
    ? `Suele venir los ${NOMBRES_DIA[dia]} a las ${hora} · ese día hay ${ocupacion} · está ${c.profe}`
    : `No tenemos un horario fijo suyo ese día · a las ${hora} hay ${ocupacion} y está ${c.profe}`;
  return { fecha: fecha, hora: hora, motivo: motivo, suya: !!suyas.length };
}

function mejorPropuesta(c, dias, ctx) {
  for (const d of dias) { const p = propuestaDia(c, d, ctx, true); if (p) return p; }
  for (const d of dias) { const p = propuestaDia(c, d, ctx, false); if (p) return p; }
  return null;
}

function avisadoNoEsMio(tareas, c) {
  return tareas.some(t => t.estado === 'pendiente' && t.socio_id === 'profe-' + c.socio_id);
}

function reevalYaPedida(tareas, c) {
  return tareas.some(t => t.sede === c.sede && t.estado === 'pendiente' && (t.socio_id === 'eval-' + c.socio_id || t.socio_id === 'reeval-' + c.socio_id));
}

function vistaReeval(c, p, pedida, usuarios, pospuesta, hoy) {
  const r = p && usuarios ? puertaDe(usuarios, PUERTA_SIN_DATOS).duenoDe({ sede: c.sede, hora: p.hora }).titular : null;
  const vista = { motivo: pospuesta ? pospuesta.motivo : '', hasta: pospuesta ? pospuesta.hasta : '' };
  const vigente = !!pospuesta && String(pospuesta.hasta) > hoy;
  return {
    socio_id: c.socio_id, socio_nombre: c.socio_nombre, sede: c.sede, ultima_eval: c.ultima_eval, dias: c.dias === '' ? null : Number(c.dias),
    pedida: pedida, propuesta: p, sugerida_dni: r ? r.dni : '',
    pospuesta: vigente ? vista : null, estuvo_pospuesta: pospuesta && !vigente ? vista : null,
  };
}

// Posponer una reevaluación (Emanuel, 02/12/2026): hubo un impasse, una lesión, vacaciones... El socio no se recomienda hasta esa
// fecha; ese día vuelve y se ve por qué se había pospuesto. El profe puede volver a mostrarlo antes.
const MOTIVOS_POSPONER = ['Hubo un impasse', 'Lesión o salud', 'Vacaciones o viaje', 'No está en condiciones', 'Otro'];
const MAX_DIAS_POSPONER = 180;

function profePosponerReeval(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const hoy = deps.hoy();
  const c = deps.repo.leer('profe_reeval').find(x => x.profe_dni === usuario.dni && x.socio_id === texto(req.socio_id));
  if (!c) falla('no_existe');
  const motivo = texto(req.motivo), hasta = texto(req.fecha), nota = texto(req.nota).slice(0, 200);
  if (MOTIVOS_POSPONER.indexOf(motivo) < 0 || !fechaIsoValida(hasta) || hasta <= hoy || hasta > sumarDiasProfe(hoy, MAX_DIAS_POSPONER)) falla('datos_invalidos');
  if (motivo === 'Otro' && !nota) falla('datos_invalidos');
  const filas = deps.repo.leer('reeval_pospuestas').filter(x => !(x.profe_dni === usuario.dni && x.socio_id === c.socio_id));
  filas.push({ id: hoy + '-' + c.sede + '-' + c.socio_id, sede: c.sede, socio_id: c.socio_id, socio_nombre: c.socio_nombre, profe_dni: usuario.dni, profe: c.profe,
    motivo: motivo, hasta: hasta, creada: new Date(deps.ahora()).toISOString(), nota: nota });
  deps.repo.escribir('reeval_pospuestas', filas);
  return { socio_id: c.socio_id, motivo: motivo, hasta: hasta };
}

// Volver a mostrarlo antes de la fecha
function profeReevalQuitar(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const todas = deps.repo.leer('reeval_pospuestas');
  const filas = todas.filter(x => !(x.profe_dni === usuario.dni && x.socio_id === texto(req.socio_id)));
  if (filas.length === todas.length) falla('no_existe');
  deps.repo.escribir('reeval_pospuestas', filas);
  return {};
}

// "Ya la reevalué" (Emanuel, 21/12/2026): el profe dice que ya la hizo y en qué fecha. Se coteja con la última evaluación que MOVE
// muestra (la PC la actualiza cada día): si está cerca de esa fecha (hasta 4 días de diferencia: a veces se carga unos días después),
// es verdad y el socio sale de las recomendaciones. Si todavía no aparece se espera esos días; pasados, vuelve a mostrarse avisando
// que no se encontró la evaluación.
const TOLERANCIA_EVAL_DIAS = 4;
const MAX_DIAS_ATRAS_REEVAL = 60;

function diasEntre(a, b) {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
}

// 'confirmada' (MOVE la muestra), 'esperando' (todavía dentro de los días de margen) o 'no_aparece'
function estadoYaReevaluada(h, c, hoy) {
  if (c.ultima_eval && diasEntre(h.fecha, String(c.ultima_eval).slice(0, 10)) >= -TOLERANCIA_EVAL_DIAS) return 'confirmada';
  return hoy <= sumarDiasProfe(h.fecha, TOLERANCIA_EVAL_DIAS) ? 'esperando' : 'no_aparece';
}

function profeYaReevaluada(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const hoy = deps.hoy();
  const c = deps.repo.leer('profe_reeval').find(x => x.profe_dni === usuario.dni && x.socio_id === texto(req.socio_id));
  if (!c) falla('no_existe');
  const fecha = texto(req.fecha);
  if (!fechaIsoValida(fecha) || fecha > hoy || fecha < sumarDiasProfe(hoy, -MAX_DIAS_ATRAS_REEVAL)) falla('datos_invalidos');
  const filas = deps.repo.leer('reeval_hechas').filter(x => !(x.profe_dni === usuario.dni && x.socio_id === c.socio_id));
  const h = { id: hoy + '-' + c.sede + '-' + c.socio_id, sede: c.sede, socio_id: c.socio_id, socio_nombre: c.socio_nombre, profe_dni: usuario.dni, profe: c.profe,
    fecha: fecha, creada: new Date(deps.ahora()).toISOString() };
  filas.push(h);
  deps.repo.escribir('reeval_hechas', filas);
  return { socio_id: c.socio_id, fecha: fecha, estado: estadoYaReevaluada(h, c, hoy) };
}

// Quién está de vacaciones y cuándo vuelve: lo último que cargó una persona, en la planilla o en el aviso del profe.
// Lo que el sistema copió de la planilla vieja (dni 'planilla') no cuenta.
function vacacionesDeSocios(deps, hoy) {
  const ult = {};
  const anotar = (id, ts, hasta) => { if (!ult[id] || String(ts) >= ult[id].ts) ult[id] = { ts: String(ts), hasta: String(hasta || '').slice(0, 10) }; };
  deps.repo.leer('profe_planilla_edit').forEach(e => { if (e.campo === 'condicion' && e.dni !== 'planilla') anotar(e.socio_id, e.ts, e.valor === 'VACACIONES' ? e.hasta : ''); });
  deps.repo.leer('aviso_condicion').forEach(a => anotar(a.socio_id, a.ts, /^vacaciones/.test(a.respuesta) ? a.hasta : ''));
  const out = {};
  Object.keys(ult).forEach(id => { if (ult[id].hasta > hoy) out[id] = ult[id].hasta; });
  return out;
}

// La reevaluación de quien está de vacaciones se proyecta a la vuelta (Emanuel, 14/12/2026): con las reservas si ya están, si no con
// sus hábitos, y si no se sabe la hora queda solo el día.
function proyeccionVuelta(c, vuelve, ctx) {
  const dias = habilesDespues(sumarDiasProfe(vuelve, -1), DIAS_PROPUESTA);
  const conReservas = mejorPropuesta(c, dias, ctx);
  if (conReservas) return conReservas;
  const habitos = leerHabitos(c.habitos);
  for (const d of dias) {
    const suyas = habitos[String(diaSemanaIso(d))];
    if (!suyas) continue;
    const hora = Object.keys(suyas).sort((a, b) => suyas[b] - suyas[a] || (a < b ? -1 : 1))[0];
    return { fecha: d, hora: hora, motivo: `Suele venir los ${NOMBRES_DIA[diaSemanaIso(d)]} a las ${hora}`, suya: true };
  }
  return { fecha: dias[0], hora: '', motivo: 'El horario se coordina cuando vuelva', suya: false };
}

function reevalDeProfe(usuario, deps, hoy, usuarios) {
  const filas = deps.repo.leer('profe_reeval').filter(c => c.profe_dni === usuario.dni);
  if (!filas.length) return null;
  const tareas = deps.repo.leer('tareas');
  const ctx = { proximas: deps.repo.leer('proximas'), patron: deps.repo.leer('ocupacion'), horarios: deps.repo.leer('profe_horarios') };
  const pedida = c => reevalYaPedida(tareas, c);
  const noEsMio = c => avisadoNoEsMio(tareas, c);
  const pospuestas = deps.repo.leer('reeval_pospuestas').filter(x => x.profe_dni === usuario.dni);
  const pospuesta = c => pospuestas.find(x => x.socio_id === c.socio_id && x.sede === c.sede) || null;
  const vacaciones = vacacionesDeSocios(deps, hoy);
  // "Ya la reevalué": confirmada o esperando que MOVE la muestre, sale de las recomendaciones; si no apareció, vuelve avisando
  const hechas = deps.repo.leer('reeval_hechas').filter(x => x.profe_dni === usuario.dni);
  const yaHecha = c => {
    const h = hechas.find(x => x.socio_id === c.socio_id && x.sede === c.sede);
    return h ? { fecha: h.fecha, estado: estadoYaReevaluada(h, c, hoy) } : null;
  };
  const resuelta = c => { const y = yaHecha(c); return !!y && y.estado !== 'no_aparece'; };
  const dormida = c => { const p = pospuesta(c); return !!vacaciones[c.socio_id] || (!!p && String(p.hasta) > hoy) || resuelta(c); };
  const vistaVuelta = c => Object.assign(vistaReeval(c, pedida(c) ? null : proyeccionVuelta(c, vacaciones[c.socio_id], ctx), pedida(c), usuarios, null, hoy), { vacaciones: vacaciones[c.socio_id], ya_hecha: yaHecha(c) });
  // las que van a tocar para cuando vuelvan
  const diasAlVolver = c => Number(c.dias) + Math.round((Date.parse(vacaciones[c.socio_id]) - Date.parse(hoy)) / 86400000);
  const proyectadas = filas.filter(c => vacaciones[c.socio_id] && c.dias !== '' && diasAlVolver(c) >= DIAS_REEVAL && !noEsMio(c))
    .sort((a, b) => (vacaciones[a.socio_id] < vacaciones[b.socio_id] ? -1 : 1)).map(vistaVuelta);
  const atrasados = filas.filter(c => c.dias !== '' && Number(c.dias) >= DIAS_REEVAL && !pedida(c) && !noEsMio(c) && !dormida(c));
  const usados = {};
  const recomendadas = [];
  const semana = habilesDespues(hoy, RECOMENDADAS_SEMANA);
  semana.forEach((d, n) => {
    const libres = atrasados.filter(c => !usados[c.socio_id]);
    const despues = semana.slice(n + 1);
    // al que ya viene otro día de la semana se lo guarda para ese día, en su horario
    const tieneOtroDia = c => despues.some(x => propuestaDia(c, x, ctx, true));
    let elegido = null, p = null;
    for (const c of libres.slice(0, MIRAR_PRIMEROS)) { p = propuestaDia(c, d, ctx, true); if (p) { elegido = c; break; } }
    if (!elegido) for (const c of libres) { if (tieneOtroDia(c)) continue; p = propuestaDia(c, d, ctx, false); if (p) { elegido = c; break; } }
    if (!elegido) for (const c of libres) { p = propuestaDia(c, d, ctx, false); if (p) { elegido = c; break; } }
    if (!elegido) return;
    usados[elegido.socio_id] = true;
    recomendadas.push(Object.assign(vistaReeval(elegido, p, false, usuarios, pospuesta(elegido), hoy), { ya_hecha: yaHecha(elegido) }));
  });
  const dias = habilesDespues(hoy, DIAS_PROPUESTA);
  // a quién de recepción se le puede pedir, por sede (Emanuel cubre socios de dos sedes)
  const recepcion = {};
  filas.forEach(c => { if (!recepcion[c.sede]) recepcion[c.sede] = usuarios.filter(u => u.sede === c.sede && esVerdad(u.activo) && tieneRol(u, 'recepcion')).map(u => ({ dni: u.dni, nombre: u.nombre, turno: u.turno })); });
  return {
    meta_dias: DIAS_REEVAL,
    recomendadas: recomendadas,
    proyectadas: proyectadas,
    socios: filas.filter(c => !noEsMio(c)).map(c => vacaciones[c.socio_id] ? vistaVuelta(c) : Object.assign(vistaReeval(c, pedida(c) || dormida(c) ? null : mejorPropuesta(c, dias, ctx), pedida(c), usuarios, pospuesta(c), hoy), { ya_hecha: yaHecha(c) })),
    recepcion: recepcion,
  };
}

// Socios del profe que no tienen objetivo en MOVE (Emanuel, 03/12/2026): preguntarlo y cargarlo es del profe, no de recepción.
// La lista la arma la PC cada día; el socio sale solo cuando MOVE ya muestra su objetivo.
function sociosSinObjetivo(usuario, deps) {
  return deps.repo.leer('profe_reeval')
    .filter(c => c.profe_dni === usuario.dni && esVerdad(c.sin_objetivo))
    .map(c => ({ socio_id: c.socio_id, socio_nombre: c.socio_nombre, sede: c.sede }))
    .sort((a, b) => a.socio_nombre.localeCompare(b.socio_nombre));
}

function cargarProfeReeval(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const filas = req.filas.map(x => ({
    id: texto(x && x.id), sede: texto(x && x.sede), profe: texto(x && x.profe), profe_dni: normalizarDni(x && x.profe_dni),
    socio_id: texto(x && x.socio_id), socio_nombre: texto(x && x.socio_nombre), ultima_eval: texto(x && x.ultima_eval),
    dias: texto(x && x.dias), habitos: texto(x && x.habitos), cargada: texto(req.hoy) || deps.hoy(),
    sin_objetivo: x && x.sin_objetivo ? 'true' : 'false',   // el socio no tiene objetivo cargado en MOVE: lo pregunta y lo carga su profe
  }));
  if (!filas.every(x => x.id && SEDES.indexOf(x.sede) >= 0 && x.profe && x.socio_id)) falla('datos_invalidos');
  deps.repo.escribir('profe_reeval', filas);
  return { filas: filas.length };
}

// El profe le pide a recepción que coordine la reevaluación. Va como "Coordinar reevaluación": recepción la marca
// AGENDADA con la fecha y, si después MOVE no la muestra cargada, le vuelve sola (control_evaluaciones en la PC).
function profePedirReeval(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const hoy = deps.hoy();
  const c = deps.repo.leer('profe_reeval').find(x => x.profe_dni === usuario.dni && x.socio_id === texto(req.socio_id));
  if (!c) falla('no_existe');
  let fecha = texto(req.fecha);
  const hora = texto(req.hora);
  // de vacaciones: el pedido le aparece a recepción el día de la vuelta, y puede ir sin hora
  const vuelve = vacacionesDeSocios(deps, hoy)[c.socio_id] || '';
  if (!fechaIsoValida(fecha) || fecha < hoy || !(/^\d\d:\d\d$/.test(hora) || (vuelve && !hora))) falla('datos_invalidos');
  const desde_dia = vuelve ? habilesDespues(sumarDiasProfe(vuelve, -1), 1)[0] : hoy;
  if (fecha < desde_dia) fecha = desde_dia;
  const tareas = deps.repo.leer('tareas');
  if (reevalYaPedida(tareas, c)) falla('ya_pedida');
  // el profe elige a quién pedírsela; si no elige, quien está en la sede a esa hora
  const elegida = normalizarDni(req.dni);
  const r = elegida ? usuarios.find(u => u.dni === elegida && u.sede === c.sede && esVerdad(u.activo) && tieneRol(u, 'recepcion')) : puerta(deps, usuarios).duenoDe({ sede: c.sede, hora: hora, socio_id: c.socio_id, profe: c.profe }).titular;
  if (elegida && !r) falla('datos_invalidos');
  if (!r) falla('sin_recepcion');
  const quien = String(usuario.nombre || c.profe).split(' ')[0];
  const dia = NOMBRES_DIA[diaSemanaIso(fecha)];
  const desde = c.ultima_eval ? `última evaluación el ${c.ultima_eval.slice(8, 10)}/${c.ultima_eval.slice(5, 7)} (hace ${c.dias} días)` : 'no tiene evaluación cargada';
  const fila = {
    id: hoy + '-' + c.sede + '-reeval-' + c.socio_id, fecha: desde_dia, sede: c.sede, socio_id: 'reeval-' + c.socio_id, socio_nombre: c.socio_nombre,
    profe: c.profe, tipo: TIPO_PEDIDO_REEVAL, prioridad: '1',
    situacion: `${quien} te pidió que coordines una reevaluación con ${c.socio_nombre} · ${desde}${vuelve ? ` · estaba de vacaciones, volvía el ${ddmmAviso(vuelve)}` : ''}`,
    accion: `Mandale un mensaje a ${c.socio_nombre} para coordinarla: proponerle el ${dia} ${fecha.slice(8, 10)}/${fecha.slice(5, 7)} ${hora ? `a las ${hora} ` : ''}con ${c.profe}. Si no puede, buscar otro horario con ${c.profe}`,
    ultima_anotacion: '', asignado_dni: r.dni, pendiente_desde: desde_dia, estado: 'pendiente', hecha_en: '',
    intro: 'Marcala recién cuando quede agendada, con la fecha. Después de esa fecha miramos en MOVE que se haya cargado.',
  };
  deps.repo.agregar('tareas', fila);
  if (!elegida && puerta(deps, usuarios).duenoDe({ sede: c.sede, hora: hora, socio_id: c.socio_id, profe: c.profe }).duda) {
    anotarDudas(deps, [{ id: fila.id, clase: TIPO_PEDIDO_REEVAL, sede: c.sede, socio_nombre: c.socio_nombre, dni: r.dni }]);
  }
  return { recepcionista: r.nombre, fecha: fecha, hora: hora, desde: desde_dia };
}

// ---------- Revisión del plan renovado (Emanuel, 10/11/2026) ----------
// La PC compara el plan nuevo con el anterior del mismo socio (pulso_planes_revision.py). Es una recomendación:
// nunca bloquea ni vuelve a asignar la tarea. Si hubo saltos de escalón, se le pregunta al profe si son correctos.

const DIAS_REVISION_PROFE = 14;      // lo que ve el profe: sus planes de las últimas dos semanas
const DIAS_REVISION_EQUIPO = 30;     // lo que resume coordinación
const RESPUESTAS_REVISION = ['correcta', 'corregir', 'visto'];   // visto: los que no tienen saltos (16/11/2026)

function leerJson(s, siNo) {
  try { return JSON.parse(s); } catch (e) { return siNo; }
}

function vistaRevision(r) {
  return {
    id: r.id, fecha: r.fecha, socio_id: r.socio_id, socio_nombre: r.socio_nombre, pct: Number(r.pct) || 0, banda: r.banda,
    saltos: leerJson(r.saltos, []), rpe: leerJson(r.rpe, []), respuesta: r.respuesta, nota: r.nota,
    minutos: r.minutos === '' || r.minutos == null ? null : Number(r.minutos), dias_plan: Number(r.dias_plan) || null,
  };
}

function mediana(xs) {
  if (!xs.length) return null;
  const o = xs.slice().sort((a, b) => a - b);
  return o.length % 2 ? o[(o.length - 1) / 2] : Math.round((o[o.length / 2 - 1] + o[o.length / 2]) / 2);
}

function resumenRevisiones(filas) {
  const con = filas.filter(r => leerJson(r.saltos, []).length);
  return {
    revisados: filas.length,
    en_rango: filas.filter(r => r.banda === 'bien').length,
    casi_todo: filas.filter(r => r.banda === 'casi_todo').length,
    poco: filas.filter(r => r.banda === 'poco' || r.banda === 'sin_modificar').length,
    con_saltos: con.length,
    saltos_sin_responder: con.filter(r => !r.respuesta).length,
    corregir: filas.filter(r => r.respuesta === 'corregir').length,
    minutos_mediana: mediana(filas.map(r => Number(r.minutos)).filter(m => m > 0)),
  };
}

function cargarProfeRevision(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const previas = {};
  deps.repo.leer('profe_revision').forEach(r => { previas[r.id] = r; });
  const filas = req.filas.map(x => {
    const v = previas[texto(x && x.id)] || {};
    return {
      id: texto(x && x.id), fecha: texto(x && x.fecha), sede: texto(x && x.sede), profe: texto(x && x.profe), profe_dni: normalizarDni(x && x.profe_dni),
      socio_id: texto(x && x.socio_id), socio_nombre: texto(x && x.socio_nombre), pct: texto(x && x.pct), banda: texto(x && x.banda),
      saltos: texto(x && x.saltos) || '[]', rpe: texto(x && x.rpe) || '[]', minutos: texto(x && x.minutos), dias_plan: texto(x && x.dias_plan),
      respuesta: v.respuesta || '', respondida_en: v.respondida_en || '', nota: v.nota || '',   // lo que contestó el profe no se pisa
    };
  });
  if (!filas.every(x => x.id && fechaIsoValida(x.fecha) && x.socio_id && x.profe)) falla('datos_invalidos');
  deps.repo.escribir('profe_revision', filas);
  return { filas: filas.length };
}

function revisionesDeProfe(usuario, deps, hoy) {
  const desde = sumarDiasProfe(hoy, -DIAS_REVISION_PROFE);
  const filas = deps.repo.leer('profe_revision').filter(r => r.profe_dni === usuario.dni && r.fecha >= desde)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
  return { lista: filas.map(vistaRevision), resumen: resumenRevisiones(filas) };
}

function revisionesPorProfe(deps, hoy, sede) {
  const desde = sumarDiasProfe(hoy, -DIAS_REVISION_EQUIPO);
  const por = {};
  deps.repo.leer('profe_revision').filter(r => r.fecha >= desde && (!sede || r.sede === sede)).forEach(r => { (por[r.profe] = por[r.profe] || []).push(r); });
  const out = {};
  Object.keys(por).forEach(p => { out[p] = { resumen: resumenRevisiones(por[p]), lista: por[p].sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).slice(0, 20).map(vistaRevision) }; });
  return out;
}

// ¿Te parece que esa progresión es correcta para su nivel? El profe contesta; coordinación lo ve.
function profeResponderRevision(req, deps) {
  const { usuario } = sesion(req, deps);
  const filas = deps.repo.leer('profe_revision');
  const r = filas.find(x => x.id === texto(req.id));
  if (!r) falla('no_existe');
  if (!(esProfe(usuario) && r.profe_dni === usuario.dni)) falla('prohibido');
  if (RESPUESTAS_REVISION.indexOf(texto(req.respuesta)) < 0) falla('datos_invalidos');
  r.respuesta = texto(req.respuesta);
  r.respondida_en = new Date(deps.ahora()).toISOString();
  r.nota = texto(req.nota).slice(0, 300);
  deps.repo.escribir('profe_revision', filas);
  return { revision: vistaRevision(r) };
}

// ---------- Otra situación: no es mi entrenado / tiene el plan en papel (Emanuel, 10/11/2026) ----------
// "No es mi entrenado, es de X": el profe elige a quién de recepción de su sede avisarle, y a esa persona le llega
// "Cambiar profesor · lo pide el profe" en el nivel 1. Cuando MOVE muestra el profe nuevo, la renovación pasa sola
// a la lista de ese profe (fusionarProfeTareas). "Tiene el plan en papel": sale de la lista y queda anotado.

const TIPO_CAMBIAR_PROFE = 'Cambiar profesor · lo pide el profe';

// El aviso va a la recepción de la sede del profe que corresponde, primero la de su turno (Emanuel, 17/12/2026).
// Sin profe elegido, o si es admin (atiende en todas las sedes), la de mi sede.
function recepcionDelProfe(usuario, usuarios, nombre) {
  const p = nombre && usuarios.find(u => esVerdad(u.activo) && esProfe(u) && u.nombre === nombre);
  const suya = p && !tieneRol(p, 'admin');
  const sede = suya ? p.sede : usuario.sede;
  const turno = suya ? p.turno : usuario.turno;
  return usuarios.filter(u => u.sede === sede && esVerdad(u.activo) && tieneRol(u, 'recepcion'))
    .sort((a, b) => (b.turno === turno ? 1 : 0) - (a.turno === turno ? 1 : 0))
    .map(u => ({ dni: u.dni, nombre: u.nombre, sede: sede }));
}

function opcionesDeProfe(usuario, usuarios) {
  const profes = usuarios.filter(u => esVerdad(u.activo) && esProfe(u) && u.dni !== usuario.dni).map(u => u.nombre).sort();
  const porProfe = {};
  profes.forEach(n => { porProfe[n] = recepcionDelProfe(usuario, usuarios, n); });
  return { profes: profes, recepcion: recepcionDelProfe(usuario, usuarios, ''), por_profe: porProfe };
}

function profeOtraSituacion(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const filas = deps.repo.leer('profe_tareas');
  const t = filas.find(x => x.id === texto(req.id) && x.estado === 'pendiente' && x.profe_dni === usuario.dni);
  if (!t) falla('no_existe');
  const ts = new Date(deps.ahora()).toISOString();
  const hoy = deps.hoy();
  const que = texto(req.que);
  if (que === 'papel') {
    Object.assign(t, { estado: 'papel', hecha_en: ts, hecha_dni: usuario.dni, nota: 'Tiene el plan en papel' });
    deps.repo.escribir('profe_tareas', filas);
    return { tarea: vistaTareaProfe(t, hoy), dia_completo: anotarDiaCompleto(usuario, filas, deps) };
  }
  if (que === 'vacaciones') {
    const vuelve = texto(req.hasta);
    if (!fechaIsoValida(vuelve)) falla('vac_sin_vuelta');
    if (vuelve <= hoy) falla('datos_invalidos');
    if (vuelve > sumarDiasProfe(hoy, DIAS_VACACIONES_MAX)) falla('vac_larga');
    Object.assign(t, { estado: 'vacaciones', vuelve: vuelve, hecha_en: ts, hecha_dni: usuario.dni, nota: 'De vacaciones, vuelve el ' + ddmmAviso(vuelve) });
    deps.repo.actualizar('profe_tareas', filas.indexOf(t), t);   // una sola fila: no reescribir la hoja
    // le queda a recepción para confirmarlo, como en «¿Cómo viene?»: el profe no carga las vacaciones en la planilla
    const fila = deps.repo.leer('profe_planilla').find(x => x.socio_id === t.socio_id);
    deps.repo.agregar('aviso_condicion', { id: 'ac-' + t.socio_id + '-' + ts, socio_id: t.socio_id, sede: t.sede, profe_dni: usuario.dni,
      vence: (fila && fila.vence) || t.vence || '', respuesta: 'vacaciones_pedida', hasta: vuelve, nota: '', dni: usuario.dni, nombre: usuario.nombre, ts: ts, kine: '' });
    return { tarea: vistaTareaProfe(t, hoy), dia_completo: anotarDiaCompleto(usuario, filas, deps) };
  }
  if (que !== 'otro_profe') falla('datos_invalidos');
  const r = avisarCambioDeProfe(usuario, usuarios, deps, t, texto(req.profe), req.dni);
  Object.assign(t, { estado: 'derivada', hecha_en: ts, hecha_dni: usuario.dni, nota: `No es su entrenado: ${r.nuevo ? 'es de ' + r.nuevo : 'no sabe de quién es'} (avisado a ${r.nombre})` });
  deps.repo.escribir('profe_tareas', filas);
  return { tarea: vistaTareaProfe(t, hoy), recepcionista: r.nombre, dia_completo: anotarDiaCompleto(usuario, filas, deps) };
}

// "No es mi entrenado": nuevo vacío = no sabe de quién es; recepción se fija con quién entrena. Devuelve {nombre, nuevo}.
function avisarCambioDeProfe(usuario, usuarios, deps, socio, nuevo, dniRecepcion) {
  const op = opcionesDeProfe(usuario, usuarios);
  if (nuevo && op.profes.indexOf(nuevo) < 0) falla('datos_invalidos');
  const r = recepcionDelProfe(usuario, usuarios, nuevo).find(u => u.dni === normalizarDni(dniRecepcion));
  if (!r) falla('datos_invalidos');
  const tareas = deps.repo.leer('tareas');
  if (tareas.some(x => x.socio_id === 'profe-' + socio.socio_id && x.estado === 'pendiente')) falla('ya_avisado');
  const hoy = deps.hoy();
  const quien = String(usuario.nombre).split(' ')[0];
  deps.repo.agregar('tareas', {
    id: hoy + '-' + r.sede + '-profe-' + socio.socio_id, fecha: hoy, sede: r.sede, socio_id: 'profe-' + socio.socio_id, socio_nombre: socio.socio_nombre,
    profe: nuevo, tipo: TIPO_CAMBIAR_PROFE, prioridad: '1',
    situacion: nuevo ? `${quien} avisa que ${socio.socio_nombre} no es su entrenado: es de ${nuevo}` : `${quien} avisa que ${socio.socio_nombre} no es su entrenado y no sabe de quién es`,
    accion: nuevo ? `Cambiarle el profesor en MOVE a ${nuevo}. Cuando MOVE lo muestre, la renovación del plan le pasa sola a ${nuevo}`
      : 'Fijate en qué horario viene y qué profe está a esa hora (o preguntale al socio) y cambiale el profesor en MOVE',
    ultima_anotacion: '', asignado_dni: r.dni, pendiente_desde: hoy, estado: 'pendiente', hecha_en: '', intro: '',
  });
  return { nombre: r.nombre, nuevo: nuevo };
}

// Desde las reevaluaciones (o cualquier socio de mi lista): no es mi entrenado. Si tenía una renovación mía pendiente, sale de mi lista.
function profeNoEsMio(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const c = deps.repo.leer('profe_reeval').find(x => x.profe_dni === usuario.dni && x.socio_id === texto(req.socio_id));
  if (!c) falla('no_existe');
  const nuevo = texto(req.profe);
  const r = avisarCambioDeProfe(usuario, usuarios, deps, c, nuevo, req.dni);
  const filas = deps.repo.leer('profe_tareas');
  const t = filas.find(x => x.profe_dni === usuario.dni && x.socio_id === c.socio_id && x.estado === 'pendiente');
  if (t) {
    Object.assign(t, { estado: 'derivada', hecha_en: new Date(deps.ahora()).toISOString(), hecha_dni: usuario.dni, nota: `No es su entrenado: ${nuevo ? 'es de ' + nuevo : 'no sabe de quién es'} (avisado a ${r.nombre})` });
    deps.repo.escribir('profe_tareas', filas);
  }
  return { recepcionista: r.nombre, socio_id: c.socio_id };
}

// ---------- Mi mes del profe: días completos, medallas y traer un socio a hoy (Emanuel, 10/11/2026) ----------
// Cuando el profe termina lo del día se anota en profe_dias (con cuánto tardó desde la primera marca): de ahí salen los
// papelitos, la medalla "en una hora" y lo que ve coordinación. Nada de ranking entre compañeros.

const META_HORA_MIN = 60;   // la idea: que en una hora terminen los planes del día

function marcasDelDia(filas, dni, hoy) {
  return filas.filter(t => t.profe_dni === dni && t.hecha_dni === dni && t.hecha_en && fechaArgentina(t.hecha_en) === hoy);
}

// Se llama después de cada marca: si no queda nada pendiente para hoy, el día queda completo (una sola vez)
function anotarDiaCompleto(usuario, filas, deps) {
  const hoy = deps.hoy();
  const mias = filas.filter(t => t.profe_dni === usuario.dni);
  const pendientes = agendaDeProfe(mias, hoy, cupoDeProfe(deps, mias)).hoy.filter(t => t.estado === 'pendiente');
  const marcas = marcasDelDia(filas, usuario.dni, hoy);
  if (pendientes.length || !marcas.length) return null;
  const dias = deps.repo.leer('profe_dias');
  if (dias.some(d => d.dni === usuario.dni && d.fecha === hoy)) return null;
  const primera = marcas.map(t => t.hecha_en).sort()[0];
  const ahora = new Date(deps.ahora()).toISOString();
  const fila = { dni: usuario.dni, fecha: hoy, primera_ts: primera, completado_ts: ahora, planes: String(marcas.length),
    minutos: String(Math.max(0, Math.round((Date.parse(ahora) - Date.parse(primera)) / 60000))) };
  deps.repo.agregar('profe_dias', fila);
  return fila;
}

function medallasDeProfe(usuario, deps, hoy, revis) {
  const mes = hoy.slice(0, 7);
  const dias = deps.repo.leer('profe_dias').filter(d => d.dni === usuario.dni && String(d.fecha).slice(0, 7) === mes);
  const rev = deps.repo.leer('profe_revision').filter(r => r.profe_dni === usuario.dni && String(r.fecha).slice(0, 7) === mes);
  const nombreProfe = (deps.repo.leer('profe_tareas').find(t => t.profe_dni === usuario.dni) || {}).profe || usuario.nombre;
  const pedidas = deps.repo.leer('tareas').filter(t => t.tipo === TIPO_PEDIDO_REEVAL && t.profe === nombreProfe && String(t.fecha).slice(0, 7) === mes).length;
  const m = (clave, emoji, nombre, para, n, meta) => ({ clave, emoji, nombre, para, n: n, meta: meta, ganada: n >= meta });
  return [
    m('dia', '✅', 'Día completo', 'Terminar todos los planes del día', dias.length, 10),
    m('hora', '⏱️', 'En una hora', `Terminar los planes del día en menos de ${META_HORA_MIN} minutos desde el primero`, dias.filter(d => Number(d.minutos) <= META_HORA_MIN).length, 5),
    m('escalon', '🪜', 'De a un escalón', 'Planes renovados sin saltear escalones', rev.filter(r => leerJson(r.saltos, []).length === 0).length, 5),
    m('justo', '🎯', 'Customización justa', 'Planes renovados cambiando entre el 30 y el 80%', rev.filter(r => r.banda === 'bien').length, 5),
    m('reeval', '🩺', 'Reevaluador', 'Reevaluaciones pedidas a recepción', pedidas, 4),
  ];
}

function mesDeProfe(usuario, deps, hoy) {
  const desde = sumarDiasProfe(hoy, -DIAS_REVISION_EQUIPO);
  const rev = deps.repo.leer('profe_revision').filter(r => r.profe_dni === usuario.dni && r.fecha >= desde);
  const dias = deps.repo.leer('profe_dias').filter(d => d.dni === usuario.dni && String(d.fecha).slice(0, 7) === hoy.slice(0, 7));
  const hoyFila = dias.find(d => d.fecha === hoy) || null;
  return {
    revisiones: resumenRevisiones(rev), medallas: medallasDeProfe(usuario, deps, hoy),
    dias_completos: dias.length, en_una_hora: dias.filter(d => Number(d.minutos) <= META_HORA_MIN).length,
    hoy_completo: hoyFila, meta_minutos: META_HORA_MIN,
    primera_marca_hoy: (marcasDelDia(deps.repo.leer('profe_tareas'), usuario.dni, hoy).map(t => t.hecha_en).sort()[0]) || '',
  };
}

// Meses anteriores del profe (Emanuel, 05/12/2026: «historial mes por mes»): los 3 últimos meses cerrados, para elegirlos en «Mi mes»
function mesesAnterioresDeProfe(usuario, deps, filas, hoy) {
  const dias = deps.repo.leer('profe_dias').filter(d => d.dni === usuario.dni);
  const out = [];
  let m = mesDe(hoy);
  for (let i = 0; i < 3; i++) {
    m = mesDe(sumarDiasProfe(m + '-01', -1));
    const delMes = dias.filter(d => String(d.fecha).slice(0, 7) === m);
    const hechas = filas.filter(t => t.profe_dni === usuario.dni && ESTADOS_RESUELTOS.indexOf(t.estado) >= 0 && String(t.hecha_en || '').slice(0, 7) === m);
    out.push({ mes: m, dias_completos: delMes.length, en_una_hora: delMes.filter(d => Number(d.minutos) <= META_HORA_MIN).length,
      planes_hechos: hechas.filter(t => t.estado === 'hecha').length, en_papel: hechas.filter(t => t.estado === 'papel').length, derivados: hechas.filter(t => t.estado === 'derivada').length });
  }
  return out;
}

// Traer a hoy un socio de los próximos días: por ejemplo, cuando uno de hoy era de otro profe
function profeAdelantar(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const hoy = deps.hoy();
  const filas = deps.repo.leer('profe_tareas');
  const t = filas.find(x => x.id === texto(req.id) && x.profe_dni === usuario.dni && x.estado === 'pendiente' && x.fecha > hoy);
  if (!t) falla('no_existe');
  t.fecha = hoy;
  deps.repo.escribir('profe_tareas', filas);
  return { tarea: vistaTareaProfe(t, hoy) };
}

// ---------- Lo que ya hice, y deshacer si me equivoqué (Emanuel, 10/11/2026) ----------
const DIAS_HECHAS_PROFE = 14;
const ESTADOS_RESUELTOS = ['hecha', 'papel', 'derivada', 'vacaciones'];

function hechasDeProfe(filas, dni, hoy) {
  const desde = sumarDiasProfe(hoy, -DIAS_HECHAS_PROFE);
  return filas.filter(t => t.profe_dni === dni && ESTADOS_RESUELTOS.indexOf(t.estado) >= 0 && t.hecha_en && fechaArgentina(t.hecha_en) >= desde)
    .sort((a, b) => (a.hecha_en < b.hecha_en ? 1 : -1)).slice(0, 60).map(t => vistaTareaProfe(t, hoy));
}

// Vuelve a pendiente. Si era "no es mi entrenado", también se cancela el aviso a recepción si todavía no lo hizo.
function profeDeshacer(req, deps) {
  const { usuario } = sesion(req, deps);
  const filas = deps.repo.leer('profe_tareas');
  const t = filas.find(x => x.id === texto(req.id) && ESTADOS_RESUELTOS.indexOf(x.estado) >= 0);
  if (!t) falla('no_existe');
  if (!(esProfe(usuario) && t.profe_dni === usuario.dni) && !tieneRol(usuario, 'admin')) falla('prohibido');
  const hoy = deps.hoy();
  let aviso = '';
  if (t.estado === 'derivada') {
    const tareas = deps.repo.leer('tareas');
    const r = tareas.find(x => x.socio_id === 'profe-' + t.socio_id && x.estado === 'pendiente');
    if (r) {
      r.estado = 'cerrada';
      r.ultima_anotacion = 'Cancelado: el profe se había equivocado';
      deps.repo.escribir('tareas', tareas);
      aviso = 'cancelado';
    } else {
      aviso = 'ya_hecho';    // recepción ya lo había hecho: si cambió el profe en MOVE, hay que pedir que lo vuelva a cambiar
    }
  }
  if (t.tipo === 'Plan extra') {
    deps.repo.escribir('profe_tareas', filas.filter(x => x !== t));   // lo había agregado a mano: se borra
    return { tarea: Object.assign(vistaTareaProfe(t, hoy), { estado: 'borrada' }), aviso_recepcion: '' };
  }
  if (t.estado === 'vacaciones') {
    const avisos = deps.repo.leer('aviso_condicion');
    const quedan = avisos.filter(a => !(a.socio_id === t.socio_id && a.respuesta === 'vacaciones_pedida' && a.ts === t.hecha_en));
    if (quedan.length !== avisos.length) deps.repo.escribir('aviso_condicion', quedan);
  }
  Object.assign(t, { estado: 'pendiente', hecha_en: '', hecha_dni: '', nota: '', vuelve: '' });
  deps.repo.escribir('profe_tareas', filas);
  // el día deja de estar completo si quedó algo pendiente para hoy
  if (t.fecha <= hoy) {
    const dias = deps.repo.leer('profe_dias');
    const quedan = dias.filter(d => !(d.dni === t.profe_dni && d.fecha === hoy));
    if (quedan.length !== dias.length) deps.repo.escribir('profe_dias', quedan);
  }
  return { tarea: vistaTareaProfe(t, hoy), aviso_recepcion: aviso };
}

// ---------- Plan extra: renové el plan de un socio que no estaba en mi lista de hoy (Emanuel, 11/11/2026) ----------
// Si estaba agendado para otro día, se da por hecho ahí; si no, queda anotado como "Plan extra". Cuenta como renovado.
// Desde el 23/11 (Emanuel): se puede anotar cualquier socio activo de las sedes del profe, aunque en MOVE sea de otro profe.
// La renovación cuenta para el profe que la hizo.
function sedesDeProfe(usuario, reeval) {
  const sedes = {};
  reeval.forEach(c => { if (c.profe_dni === usuario.dni) sedes[c.sede] = true; });
  if (usuario.sede && SEDES.indexOf(usuario.sede) >= 0) sedes[usuario.sede] = true;
  return sedes;
}

function sociosPlanExtra(usuario, deps) {
  const reeval = deps.repo.leer('profe_reeval');
  const sedes = sedesDeProfe(usuario, reeval);
  const vistos = {}, out = [];
  reeval.filter(c => c.profe_dni === usuario.dni).concat(reeval.filter(c => c.profe_dni !== usuario.dni && sedes[c.sede])).forEach(c => {
    if (vistos[c.socio_id]) return;
    vistos[c.socio_id] = true;
    out.push({ socio_id: c.socio_id, socio_nombre: c.socio_nombre, sede: c.sede, profe: c.profe_dni === usuario.dni ? '' : c.profe });
  });
  return out;
}

// Todos los socios de MOVE que no están en la lista de «Plan extra» del profe, para elegirlos al escribir (se pide recién al tocar el campo: son muchos)
function profePlanExtraTodos(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const ya = {};
  sociosPlanExtra(usuario, deps).forEach(s => { ya[s.socio_id] = true; });
  return { socios: deps.repo.leer('socios_move').filter(m => m.socio_id && texto(m.nombre) && !ya[m.socio_id])
    .map(m => ({ socio_id: texto(m.socio_id), socio_nombre: texto(m.nombre), sede: m.sede === 'sin_sede' ? '' : texto(m.sede) }))
    .sort((a, b) => String(a.socio_nombre).localeCompare(String(b.socio_nombre))) };
}

function profePlanExtra(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const reeval = deps.repo.leer('profe_reeval');
  const id = texto(req.socio_id);
  const sedes = sedesDeProfe(usuario, reeval);
  const mia = reeval.find(x => x.profe_dni === usuario.dni && x.socio_id === id);
  // Cualquier socio registrado en MOVE (baja, penalizado, otra sede, online) también se puede anotar (Emanuel, 15/12/2026)
  const deMove = () => { const m = deps.repo.leer('socios_move').find(x => x.socio_id === id); return m ? { socio_id: id, socio_nombre: m.nombre, sede: m.sede === 'sin_sede' ? (usuario.sede || '') : m.sede, profe: '', profe_dni: '' } : null; };
  const c = mia || reeval.find(x => x.socio_id === id && sedes[x.sede]) || deMove();
  if (!c) falla('no_existe');
  const nombreProfe = mia ? mia.profe : ((reeval.find(x => x.profe_dni === usuario.dni) || {}).profe || usuario.nombre);
  const hoy = deps.hoy();
  const ts = new Date(deps.ahora()).toISOString();
  let filas = deps.repo.leer('profe_tareas');
  if (filas.some(t => t.socio_id === c.socio_id && t.profe_dni === usuario.dni && t.estado === 'hecha' && fechaArgentina(t.hecha_en) === hoy)) falla('ya_anotado');
  // Si la PC ya lo había detectado en MOVE (se lo anota al profe del socio), pasa a quien lo hizo: se cuenta una sola vez (01/12/2026)
  const detectado = t => String(t.id).indexOf('md-') === 0 && t.socio_id === c.socio_id && t.hecha_en && fechaArgentina(t.hecha_en) >= sumarDiasProfe(hoy, -DIAS_ANOTAR_TARDE);
  if (filas.some(t => detectado(t) && t.profe_dni === usuario.dni)) falla('ya_anotado');
  filas = filas.filter(t => !detectado(t));
  let t = filas.find(x => x.socio_id === c.socio_id && x.profe_dni === usuario.dni && x.estado === 'pendiente');
  let aviso = null;
  if (t) {
    Object.assign(t, { fecha: t.fecha > hoy ? hoy : t.fecha, estado: 'hecha', hecha_en: ts, hecha_dni: usuario.dni, nota: 'Plan extra: lo renovó antes de que le tocara' });
  } else {
    // El plan lo cuenta quien lo hizo (Emanuel, 24/11/2026). Si el dueño actual del socio es otro profe, se le pregunta si es su socio.
    const dueno = duenoActualDeSocio(deps, hoy, usuarios, c);
    const deOtro = !!dueno.dni && dueno.dni !== usuario.dni;
    const base = 'px-' + c.socio_id + '-' + hoy;
    t = { id: filas.some(x => x.id === base) ? base + '-' + deps.aleatorio(4) : base, fecha: hoy, sede: c.sede, profe: nombreProfe, profe_dni: usuario.dni, socio_id: c.socio_id, socio_nombre: c.socio_nombre,
      tipo: 'Plan extra', accion: 'Renovó el plan sin que estuviera en la lista', vence: '', alta: '', estado: 'hecha', hecha_en: ts, hecha_dni: usuario.dni,
      nota: NOTA_PLAN_EXTRA + (deOtro ? ' · figura como socio de ' + dueno.nombre : ''), cargada: hoy, cerrada_en: '' };
    filas.push(t);
    if (deOtro) aviso = crearAvisoDueno(deps, usuarios, usuario, t, dueno, ts);
  }
  deps.repo.escribir('profe_tareas', filas);
  return { tarea: vistaTareaProfe(t, hoy), aviso_dueno: aviso ? aviso.dueno_nombre : '' };
}

// ---------- Auditoría automática de planes (F2.18, Emanuel 11/11/2026) ----------
// La PC audita todas las noches (pulso_auditoria.py) y sube los hallazgos y el puntaje de cada profe.
// Cada hallazgo es una tarea: se cierra sola cuando la auditoría siguiente ya no lo encuentra (corregido, verificado).
// Si el profe dice "lo corregí" y al otro día sigue, queda como "dijo que corrigió y no lo hizo". Si vuelve, "reapareció".

const SECCIONES_AUDITORIA = ['gestion', 'diagnostico', 'metodologia', 'custom', 'rpe', 'general'];
const NOMBRE_SECCION_AUDITORIA = { gestion: 'Gestión y vigencia', diagnostico: 'Diagnóstico y evolución', metodologia: 'Rigor metodológico',
  custom: 'Customización', rpe: 'RPE según el objetivo', general: 'Generales' };
const DIAS_GUARDAR_AUDITORIA = 30;
// Meta del día (Emanuel, 11/11/2026): el profe tiene una hora por día, en casa, para los planes y estas tareas.
// Primero van los planes del día; con lo que queda de la hora, unas pocas correcciones de la auditoría.
const MIN_HORA_PROFE = 60;
const MIN_POR_PLAN = 12;           // lo que tarda en promedio un plan (mediana real del equipo: 11 a 19 min)
const MIN_POR_CORRECCION = 5;
const META_AUDITORIA_MAX = 4;
const DIAS_AL_RENOVAR = 7;         // lo de un socio que renueva en una semana se corrige con el plan nuevo
const MOTIVO_MAX = 300;
const DIAS_GUARDAR_PUNTAJES = 120;

function fusionarAuditoria(viejas, nuevas, auditados, hoy, ts) {
  const porId = {};
  viejas.forEach(v => { porId[v.id] = v; });
  const vistas = {};
  const filas = [];
  let nuevasN = 0, corregidas = 0, noCorregidas = 0;
  nuevas.forEach(n => {
    const v = porId[n.id];
    vistas[n.id] = true;
    let estado = 'pendiente', reaparecio = '';
    if (v && v.estado !== 'corregido' && v.estado !== 'cerrada') {
      estado = v.estado;
      if (v.estado === 'marcada' && fechaArgentina(v.marcada_en) < hoy) { estado = 'no_corregido'; noCorregidas++; }
    } else {
      nuevasN++;
      if (v) reaparecio = '1';
    }
    filas.push({
      id: n.id, fecha: v && estado !== 'pendiente' ? v.fecha : (v && !reaparecio ? v.fecha : hoy), ultima: hoy, sede: n.sede, profe: n.profe, profe_dni: n.profe_dni,
      socio_id: n.socio_id, socio_nombre: n.socio_nombre, seccion: n.seccion, gravedad: n.gravedad, texto: n.texto, cuantos: n.cuantos,
      estado: estado, marcada_en: estado === 'pendiente' ? '' : (v && v.marcada_en) || '', corregido_en: '', reaparecio: reaparecio || (v && v.reaparecio) || '',
      motivo: estado === 'dejada' ? (v && v.motivo) || '' : '', pospuesta: estado === 'pendiente' && v && !reaparecio ? v.pospuesta || '' : '',
    });
  });
  const desde = sumarDiasProfe(hoy, -DIAS_GUARDAR_AUDITORIA);
  viejas.forEach(v => {
    if (vistas[v.id]) return;
    if (v.estado === 'corregido' || v.estado === 'cerrada') {
      if (String(v.corregido_en).slice(0, 10) >= desde) filas.push(v);
      return;
    }
    const verificado = auditados[v.socio_id];
    if (verificado) corregidas++;
    filas.push(Object.assign({}, v, { estado: verificado ? 'corregido' : 'cerrada', corregido_en: ts }));
  });
  return { filas: filas, nuevas: nuevasN, corregidas: corregidas, no_corregidas: noCorregidas };
}

function cargarProfeAuditoria(req, deps) {
  exigirClave(req, deps);
  const hoy = texto(req.hoy) || deps.hoy();
  if (!fechaIsoValida(hoy) || !Array.isArray(req.hallazgos) || !Array.isArray(req.puntajes) || !Array.isArray(req.auditados)) falla('datos_invalidos');
  const lista = req.hallazgos.map(x => ({
    id: texto(x && x.id), sede: texto(x && x.sede), profe: texto(x && x.profe), profe_dni: normalizarDni(x && x.profe_dni), socio_id: texto(x && x.socio_id),
    socio_nombre: texto(x && x.socio_nombre), seccion: texto(x && x.seccion), gravedad: texto(x && x.gravedad) === 'r' ? 'r' : 'a',
    texto: texto(x && x.texto).slice(0, 1500), cuantos: texto(x && x.cuantos),
  }));
  if (!lista.every(x => x.id && x.socio_id && x.profe && SECCIONES_AUDITORIA.indexOf(x.seccion) >= 0)) falla('datos_invalidos');
  const auditados = {};
  req.auditados.forEach(i => { auditados[texto(i)] = true; });
  const r = fusionarAuditoria(deps.repo.leer('profe_auditoria'), lista, auditados, hoy, new Date(deps.ahora()).toISOString());
  deps.repo.escribir('profe_auditoria', r.filas);
  // el puntaje del día de cada profe: se guarda la historia para ver la evolución
  const desde = sumarDiasProfe(hoy, -DIAS_GUARDAR_PUNTAJES);
  const puntajes = deps.repo.leer('profe_puntajes').filter(p => p.fecha >= desde && p.fecha !== hoy);
  req.puntajes.forEach(p => puntajes.push({
    fecha: hoy, profe: texto(p.profe), profe_dni: normalizarDni(p.profe_dni), socios: texto(p.socios), puntaje: texto(p.puntaje),
    gestion: texto(p.gestion), diagnostico: texto(p.diagnostico), metodologia: texto(p.metodologia), custom: texto(p.custom), rpe: texto(p.rpe),
  }));
  deps.repo.escribir('profe_puntajes', puntajes);
  return { nuevas: r.nuevas, corregidas: r.corregidas, no_corregidas: r.no_corregidas, abiertas: lista.length };
}

function nivelAuditoria(p) {
  const n = Number(p);
  return n >= 80 ? 'optimo' : n >= 60 ? 'mejorar' : 'critico';
}

function vistaHallazgo(h, alRenovar) {
  return { id: h.id, socio_id: h.socio_id, socio_nombre: h.socio_nombre, seccion: h.seccion, gravedad: h.gravedad, detalle: String(h.texto).split(' | '),
    estado: h.estado, desde: h.fecha, reaparecio: h.reaparecio === '1', motivo: h.motivo || '', pospuesta: h.pospuesta || '', al_renovar: !!alRenovar };
}

// Orden para corregir: lo que dijo que corrigió y sigue igual, lo grave, lo más viejo
function ordenHallazgo(a, b) {
  const k = h => [h.estado === 'no_corregido' ? 0 : 1, h.gravedad === 'r' ? 0 : 1, String(h.fecha), String(h.id)];
  const x = k(a), y = k(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

// Cuántas correcciones entran hoy en la hora, después de los planes del día
function metaAuditoria(planesHoy) {
  const minPlanes = planesHoy * MIN_POR_PLAN;
  const quedan = Math.max(0, MIN_HORA_PROFE - minPlanes);
  return { meta: Math.max(1, Math.min(META_AUDITORIA_MAX, Math.floor(quedan / MIN_POR_CORRECCION))), min_planes: minPlanes, min_quedan: quedan };
}

// Lo más repetido: el comienzo de cada hallazgo, sin fechas ni nombres de ejercicio
function loQueMasSeRepite(filas, n) {
  const c = {};
  filas.forEach(h => String(h.texto).split(' | ').forEach(t => {
    const k = t.replace(/^D[ií]a [A-Z0-9]+[^:]*: /, '').split(/[:(]/)[0].replace(/\d+/g, '').trim();
    if (k) c[k] = (c[k] || 0) + 1;
  }));
  return Object.keys(c).map(k => ({ que: k, veces: c[k] })).sort((a, b) => b.veces - a.veces).slice(0, n || 6);
}

function auditoriaDeProfe(dni, deps, hoy, agenda) {
  const abiertas = deps.repo.leer('profe_auditoria').filter(h => h.profe_dni === dni);
  const pts = deps.repo.leer('profe_puntajes').filter(p => p.profe_dni === dni).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  if (!abiertas.length && !pts.length) return null;
  const ult = pts[pts.length - 1] || null;
  const hace7 = pts.filter(p => p.fecha <= sumarDiasProfe(hoy, -7)).pop() || null;
  const pend = abiertas.filter(h => h.estado === 'pendiente' || h.estado === 'no_corregido' || h.estado === 'marcada');
  const semana = sumarDiasProfe(hoy, -7);
  const renueva = (agenda && agenda.renueva) || {};
  const hechoHoy = h => (h.estado === 'marcada' || h.estado === 'dejada') && fechaArgentina(h.marcada_en) === hoy;
  const libres = pend.filter(h => h.estado !== 'marcada' && !(h.pospuesta && h.pospuesta > hoy) && !renueva[h.socio_id]).sort(ordenHallazgo);
  const m = metaAuditoria(agenda ? agenda.planesHoy : 0);
  const hechasHoy = abiertas.filter(hechoHoy);
  const dia = agenda ? Object.assign(m, {
    hechas: hechasHoy.length, planes_hoy: agenda.planesHoy,
    lista: hechasHoy.map(h => vistaHallazgo(h)).concat(libres.slice(0, Math.max(0, m.meta - hechasHoy.length)).map(h => vistaHallazgo(h))),
    al_renovar: pend.filter(h => renueva[h.socio_id]).length, pospuestas: pend.filter(h => h.pospuesta && h.pospuesta > hoy).length,
  }) : null;
  const dejadas = abiertas.filter(h => h.estado === 'dejada');
  return {
    dia: dia,
    dejadas: dejadas.sort((a, b) => (String(a.marcada_en) < String(b.marcada_en) ? 1 : -1)).slice(0, 60).map(h => vistaHallazgo(h)),
    puntaje: ult ? Number(ult.puntaje) : null, nivel: ult ? nivelAuditoria(ult.puntaje) : '', fecha: ult ? ult.fecha : '',
    cambio_semana: ult && hace7 ? Number(ult.puntaje) - Number(hace7.puntaje) : null,
    secciones: ult ? ['gestion', 'diagnostico', 'metodologia', 'custom', 'rpe'].map(s => ({ seccion: s, nombre: NOMBRE_SECCION_AUDITORIA[s], puntaje: Number(ult[s]) })) : [],
    historia: pts.slice(-8).map(p => ({ fecha: p.fecha, puntaje: Number(p.puntaje) })),
    pendientes: pend.sort((a, b) => (a.gravedad === b.gravedad ? String(a.socio_nombre).localeCompare(String(b.socio_nombre)) : a.gravedad === 'r' ? -1 : 1)).slice(0, 150).map(h => vistaHallazgo(h, renueva[h.socio_id])),
    cuantos: { pendientes: pend.length, no_corregidos: pend.filter(h => h.estado === 'no_corregido').length, dejadas: dejadas.length,
      corregidos_semana: abiertas.filter(h => h.estado === 'corregido' && String(h.corregido_en).slice(0, 10) >= semana).length },
    repetido: loQueMasSeRepite(pend, 5),
  };
}

// "Lo corregí": a la mañana siguiente la PC lo mira en MOVE. hecha: false lo desmarca.
function profeAuditoriaMarcar(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const filas = deps.repo.leer('profe_auditoria');
  const h = filas.find(x => x.id === texto(req.id) && x.profe_dni === usuario.dni && x.estado !== 'corregido' && x.estado !== 'cerrada');
  if (!h) falla('no_existe');
  // que: 'corregi' (o hecha: true), 'deshacer' (o hecha: false), 'dejar' (prefiero dejarlo así, con motivo), 'otro_dia'
  const que = texto(req.que) || (req.hecha === false ? 'deshacer' : 'corregi');
  const ts = new Date(deps.ahora()).toISOString();
  if (que === 'deshacer') { h.estado = 'pendiente'; h.marcada_en = ''; h.motivo = ''; h.pospuesta = ''; }
  else if (que === 'corregi') { h.estado = 'marcada'; h.marcada_en = ts; h.motivo = ''; h.pospuesta = ''; }
  else if (que === 'dejar') {
    const motivo = texto(req.motivo).slice(0, MOTIVO_MAX);
    if (!motivo) falla('datos_invalidos');
    h.estado = 'dejada'; h.marcada_en = ts; h.motivo = motivo; h.pospuesta = '';
  } else if (que === 'otro_dia') { h.estado = h.estado === 'no_corregido' ? 'no_corregido' : 'pendiente'; h.pospuesta = habilesDespues(deps.hoy(), 1)[0]; }
  else falla('datos_invalidos');
  deps.repo.escribir('profe_auditoria', filas);
  return { hallazgo: vistaHallazgo(h) };
}

// Para la PC: los socios con algo marcado como corregido (o que «sigue igual»), así se los vuelve a mirar en MOVE a la mañana
function profeAuditoriaMarcadas(req, deps) {
  exigirClave(req, deps);
  const ids = {};
  const dejadas = [];
  deps.repo.leer('profe_auditoria').forEach(h => { if (h.estado === 'marcada' || h.estado === 'no_corregido') ids[h.socio_id] = true; if (h.estado === 'dejada') dejadas.push(h.id); });
  // dejadas: lo que el profe prefirió dejar así; la PC no se lo cuenta en el puntaje
  return { socios: Object.keys(ids), dejadas: dejadas };
}

// ---------- Verificación rápida de lo marcado (Emanuel, 26/11/2026) ----------
// Cuando el profe marca «Lo corregí» o «Listo, lo renové», la PC mira solo a esos socios en MOVE (cada 30 minutos) y,
// si el cambio está, lo da por hecho sin esperar a la mañana siguiente. Si todavía no está, no se acusa a nadie:
// queda como estaba y lo vuelve a mirar la auditoría de la mañana.
const NOTA_COMPROBADO = '✅ Comprobado en MOVE';

function profePorVerificar(req, deps) {
  exigirClave(req, deps);
  const desde = sumarDiasProfe(deps.hoy(), -1);
  return {
    auditoria: deps.repo.leer('profe_auditoria').filter(h => h.estado === 'marcada' || h.estado === 'no_corregido').filter(h => String(h.marcada_en).slice(0, 10) >= desde)
      .map(h => ({ id: h.id, socio_id: h.socio_id })),
    planes: deps.repo.leer('profe_tareas').filter(t => t.estado === 'hecha' && String(t.hecha_en).slice(0, 10) >= desde && String(t.nota).indexOf(NOTA_COMPROBADO) < 0)
      .map(t => ({ id: t.id, socio_id: t.socio_id, marcada: fechaArgentina(t.hecha_en) })),
  };
}

function verificarProfe(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.auditados) || !Array.isArray(req.abiertos) || !Array.isArray(req.planes_ok)) falla('datos_invalidos');
  const auditados = {}, abiertos = {}, planes = {};
  req.auditados.forEach(i => { auditados[texto(i)] = true; });
  req.abiertos.forEach(i => { abiertos[texto(i)] = true; });
  req.planes_ok.forEach(i => { planes[texto(i)] = true; });
  const ts = new Date(deps.ahora()).toISOString();
  let corregidas = 0, comprobados = 0;
  const aud = deps.repo.leer('profe_auditoria');
  aud.forEach(h => {
    if ((h.estado !== 'marcada' && h.estado !== 'no_corregido') || !auditados[h.socio_id] || abiertos[h.id]) return;
    h.estado = 'corregido';
    h.corregido_en = ts;
    corregidas++;
  });
  if (corregidas) deps.repo.escribir('profe_auditoria', aud);
  const tareas = deps.repo.leer('profe_tareas');
  tareas.forEach(t => {
    if (!planes[t.id] || t.estado !== 'hecha' || String(t.nota).indexOf(NOTA_COMPROBADO) >= 0) return;
    t.nota = t.nota ? t.nota + ' · ' + NOTA_COMPROBADO : NOTA_COMPROBADO;
    comprobados++;
  });
  if (comprobados) deps.repo.escribir('profe_tareas', tareas);
  return { corregidas: corregidas, comprobados: comprobados };
}

// ---------- Tablero de coordinación (Emanuel, 11/11/2026) ----------
// La PC sube, por profe, los planes vencidos con cuántas veces vino el socio desde que se le venció, cuántos planes
// renovó en 30 días, cómo los customizó (criterio 30-80%) y cuánto tiempo pasa armándolos. Se guarda solo la última.
function cargarProfeCoordinacion(req, deps) {
  exigirClave(req, deps);
  const hoy = texto(req.hoy) || deps.hoy();
  if (!fechaIsoValida(hoy) || !Array.isArray(req.filas)) falla('datos_invalidos');
  const filas = req.filas.map(x => ({ fecha: hoy, profe: texto(x && x.profe), profe_dni: normalizarDni(x && x.profe_dni), sede: texto(x && x.sede),
    datos: typeof (x && x.datos) === 'string' ? x.datos : JSON.stringify((x && x.datos) || {}) }));
  if (!filas.every(x => x.profe && SEDES.indexOf(x.sede) >= 0 && x.datos.length < 48000 && leerJson(x.datos, null))) falla('datos_invalidos');
  deps.repo.escribir('profe_coord', filas);
  return { filas: filas.length };
}

function coordinacionPorProfe(deps, sede) {
  const out = {};
  deps.repo.leer('profe_coord').filter(r => !sede || r.sede === sede).forEach(r => { out[r.profe] = Object.assign({ fecha: String(r.fecha).slice(0, 10) }, leerJson(r.datos, {})); });
  return out;
}

// ---------- Horarios de los profes (Emanuel y Lucía, 11/11/2026) ----------
function diasDeHorario(s) {
  const t = String(s || '').trim();
  const m = t.match(/^(\d)\s*-\s*(\d)$/);
  if (m) { const out = []; for (let i = Number(m[1]); i <= Number(m[2]); i++) out.push(i); return out; }
  return t.split(',').map(x => x.trim()).filter(x => /^\d$/.test(x)).map(Number);
}

function enHorario(filas, sede, dia, hora) {
  return filas.some(x => x.sede === sede && diasDeHorario(x.dias).indexOf(dia) >= 0 && String(x.desde) <= hora && hora < String(x.hasta));
}

const esHora = h => /^\d\d:\d\d$/.test(h) && Number(h.slice(0, 2)) < 24 && Number(h.slice(3)) < 60;
function filaHorario(x) {
  return { profe: texto(x && x.profe).slice(0, 80), sede: texto(x && x.sede), dias: texto(x && x.dias), desde: texto(x && x.desde), hasta: texto(x && x.hasta) };
}
const horarioValido = x => x.profe && SEDES.indexOf(x.sede) >= 0 && diasDeHorario(x.dias).length && esHora(x.desde) && esHora(x.hasta) && x.desde < x.hasta;

// La PC los subió la primera vez (lo que pasó Lucía). Desde que coordinación los edita en la app (11/11/2026),
// la app manda: la PC solo los carga si la hoja está vacía, salvo que pida forzar.
function cargarProfeHorarios(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const filas = req.filas.map(filaHorario);
  if (!filas.every(horarioValido)) falla('datos_invalidos');
  if (!req.forzar && deps.repo.leer('profe_horarios').length) return { filas: 0, ya_cargados: true };
  deps.repo.escribir('profe_horarios', filas);
  return { filas: filas.length };
}

// ---------- Panel de horarios y sábados para coordinación (Emanuel, 11/11/2026) ----------
// Los sábados se turnan: en cada sede le toca a uno por semana (antes estaba en la pestaña "sabados y feriados" de cada planilla).
// Coordinación carga quién va cada sábado y los horarios de la semana; al profe le aparece un aviso grande la semana que le toca.
const SABADOS_ADELANTE = 120;       // lo que se muestra y se puede cargar hacia adelante
const SABADOS_ATRAS = 35;
const DIAS_AVISO_SABADO = 6;        // desde el lunes de esa semana

function esSabado(f) { return fechaIsoValida(f) && new Date(f + 'T12:00:00Z').getUTCDay() === 6; }

function mismoProfe(a, b) {
  const x = normNombre(a).split(' '), y = normNombre(b).split(' ');
  if (!x[0] || !y[0]) return false;
  // iguales, o todas las palabras del nombre más corto están en el otro ("Emanuel" y "Emanuel Lezcano")
  const [c, l] = x.length <= y.length ? [x, y] : [y, x];
  return c.every(t => l.indexOf(t) >= 0);
}

// Quién puede editar horarios, sábados y vacaciones: coordinación y admin, en todas las sedes (Emanuel, 26/11/2026)
function sedeEditable(usuario, sede, deps) {
  if (SEDES.indexOf(sede) < 0) falla('datos_invalidos');
  // una responsable de sede edita solo la suya (Emanuel, 30/12/2026; reemplaza lo del 26/11)
  if (tieneRol(usuario, 'admin') || (tieneRol(usuario, 'coordinador') && (sede === usuario.sede || veTodasLasSedes(usuario, deps)))) return;
  falla('prohibido');
}

function profesDelEquipo(usuarios) {
  return usuarios.filter(u => esVerdad(u.activo) && esProfe(u)).map(u => ({ nombre: u.nombre, dni: u.dni, sede: u.sede }))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
}

// Dirección sin tareas de profe ni de recepción (Daniel): puede cubrir a un profe (22/12/2026) y tener sus vacaciones (26/12/2026).
// No los vuelve profes: no se les reparten planes ni sábados.
function direccionDelEquipo(usuarios) {
  return usuarios.filter(u => esVerdad(u.activo) && tieneRol(u, 'admin') && !esProfe(u) && !tieneRol(u, 'recepcion'))
    .map(u => ({ nombre: u.nombre, dni: u.dni, sede: u.sede }));
}

function reemplazosPosibles(usuarios) {
  return profesDelEquipo(usuarios).concat(direccionDelEquipo(usuarios)).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
}

// Lo que le toca a la dirección que cubre: la app se lo avisa en la pantalla que sea (Emanuel, 26/12/2026)
function misCoberturas(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const hoy = deps.hoy();
  const mia = ausenciasActivas(deps, hoy).find(a => a.profe_dni === usuario.dni && a.desde <= sumarDiasProfe(hoy, 30));
  return { hoy: hoy, avisos_cubrir: avisosCubrirDe(usuario, usuarios, deps, hoy), ausencia: mia ? { desde: mia.desde, hasta: mia.hasta, tipo: mia.tipo } : null };
}

function horasSemanaDe(filas) {
  const min = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return Math.round(filas.reduce((s, x) => s + diasDeHorario(x.dias).length * (min(x.hasta) - min(x.desde)), 0) / 6) / 10;
}
const NOMBRE_DIA_CORTO = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const NOMBRE_SEDE_PROFE = { bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };
function textoHorario(filas) {
  return filas.map(x => {
    const d = diasDeHorario(x.dias);
    const seguidos = d.length > 2 && d.every((v, i) => !i || v === d[i - 1] + 1);
    return `${NOMBRE_SEDE_PROFE[x.sede] || x.sede}: ${seguidos ? NOMBRE_DIA_CORTO[d[0]] + ' a ' + NOMBRE_DIA_CORTO[d[d.length - 1]] : d.map(i => NOMBRE_DIA_CORTO[i]).join(', ')} ${x.desde} a ${x.hasta}`;
  }).join(' · ');
}

function sabadosVista(filas, desde, hasta, sede) {
  return filas.filter(s => s.fecha >= desde && s.fecha <= hasta && (!sede || s.sede === sede))
    .map(s => ({ fecha: s.fecha, sede: s.sede, profe: s.profe, profe_dni: s.profe_dni, nota: s.nota }))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : String(a.sede).localeCompare(String(b.sede))));
}

// Para coordinación: horarios, sábados y la lista de profes con usuario
function agendaEquipo(usuario, usuarios, deps, hoy) {
  const editables = veTodasLasSedes(usuario, deps) ? SEDES.slice() : tieneRol(usuario, 'coordinador') ? SEDES.filter(s => s === usuario.sede) : [];
  return {
    horarios: deps.repo.leer('profe_horarios').map(filaHorario),
    sabados: sabadosVista(deps.repo.leer('profe_sabados'), sumarDiasProfe(hoy, -SABADOS_ATRAS), sumarDiasProfe(hoy, SABADOS_ADELANTE), ''),
    profes: profesDelEquipo(usuarios), editables: editables, sede: '',
    feriados: feriadosVista(deps, sumarDiasProfe(hoy, -SABADOS_ATRAS), sumarDiasProfe(hoy, SABADOS_ADELANTE)),
    rotaciones: SEDES.reduce((o, k) => { o[k] = rotacionActual(deps, k); return o; }, {}),
    rotacion_elegida: SEDES.reduce((o, k) => { o[k] = !!rotacionElegida(deps, k); return o; }, {}),
    por_mes: sabadosPorMes(deps.repo.leer('profe_sabados')),
    pregunta_feriado: feriadosVista(deps, hoy, sumarDiasProfe(hoy, DIAS_PREGUNTA_FERIADO)).filter(f => !f.se_trabaja),
  };
}

// Para el profe: el sábado de esta semana si le toca, y sus próximos sábados
function sabadosDeProfe(usuario, deps, hoy) {
  const mios = sabadosVista(deps.repo.leer('profe_sabados'), hoy, sumarDiasProfe(hoy, SABADOS_ADELANTE), '')
    .filter(s => (s.profe_dni && s.profe_dni === usuario.dni) || (!s.profe_dni && mismoProfe(s.profe, usuario.nombre)));
  const esta = mios.find(s => s.fecha <= sumarDiasProfe(hoy, DIAS_AVISO_SABADO)) || null;
  const mes = hoy.slice(0, 7);
  const delMes = deps.repo.leer('profe_sabados').filter(s => String(s.fecha).slice(0, 7) === mes && s.profe &&
    ((s.profe_dni && s.profe_dni === usuario.dni) || (!s.profe_dni && mismoProfe(s.profe, usuario.nombre)))).length;
  return { esta_semana: esta, proximos: mios.slice(0, 6), en_el_mes: delMes };
}

// Guarda los horarios de un profe (reemplaza los suyos en esa sede)
function profeHorariosGuardar(req, deps) {
  const { usuario } = sesion(req, deps);
  const profe = texto(req.profe).slice(0, 80), sede = texto(req.sede);
  if (!profe) falla('datos_invalidos');
  sedeEditable(usuario, sede, deps);
  if (!Array.isArray(req.filas) || req.filas.length > 14) falla('datos_invalidos');
  const nuevas = req.filas.map(x => filaHorario(Object.assign({}, x, { profe: profe, sede: sede })));
  if (!nuevas.every(horarioValido)) falla('datos_invalidos');
  const quedan = deps.repo.leer('profe_horarios').map(filaHorario).filter(x => !(mismoProfe(x.profe, profe) && x.sede === sede));
  deps.repo.escribir('profe_horarios', quedan.concat(nuevas));
  const suyos = quedan.concat(nuevas).filter(x => mismoProfe(x.profe, profe));
  return { profe: profe, filas: nuevas.length, horas_semana: horasSemanaDe(suyos), horario: textoHorario(suyos) };
}

// Guarda uno o varios sábados: [{fecha, sede, profe, profe_dni, nota}] (profe vacío lo borra)
function profeSabadosGuardar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!Array.isArray(req.sabados) || !req.sabados.length || req.sabados.length > 60) falla('datos_invalidos');
  const hoy = deps.hoy();
  const profes = profesDelEquipo(usuarios);
  const lista = req.sabados.map(x => {
    const s = { fecha: texto(x && x.fecha), sede: texto(x && x.sede), profe: texto(x && x.profe).slice(0, 80), profe_dni: normalizarDni(x && x.profe_dni), nota: texto(x && x.nota).slice(0, 200) };
    if (!esSabado(s.fecha) || s.fecha < sumarDiasProfe(hoy, -SABADOS_ATRAS) || s.fecha > sumarDiasProfe(hoy, 400)) falla('datos_invalidos');
    sedeEditable(usuario, s.sede, deps);
    const u = s.profe_dni ? profes.find(p => p.dni === s.profe_dni) : profes.find(p => s.profe && mismoProfe(p.nombre, s.profe));
    if (u) { s.profe = s.profe || u.nombre; s.profe_dni = u.dni; }
    return s;
  });
  const ts = new Date(deps.ahora()).toISOString();
  const clave = s => s.fecha + '|' + s.sede;
  const nuevas = {};
  lista.forEach(s => { nuevas[clave(s)] = s; });
  const filas = deps.repo.leer('profe_sabados').filter(s => !nuevas[clave(s)] && s.fecha >= sumarDiasProfe(hoy, -400));
  lista.forEach(s => { if (s.profe || s.nota) filas.push(Object.assign(s, { por_dni: usuario.dni, en: ts })); });
  deps.repo.escribir('profe_sabados', filas);
  return { guardados: lista.length };
}

// ---------- Rotación automática de los sábados y feriados (Emanuel, 11/11/2026) ----------
// En cada sede rotan los profes de turno (mañana, tarde, noche; en Puelo son dos): los que están en la sede de lunes a viernes.
// Cada sábado vacío se le asigna a quien hace más tiempo que no va (a igual, por turno). Si el sábado es feriado,
// coordinación contesta si se trabaja; si no, queda cerrado y se puede reordenar: cada uno pasa al sábado siguiente.
const FERIADOS_SABADO = [   // nacionales que caen sábado; coordinación puede sumar los locales desde el panel
  { fecha: '2026-06-20', nombre: 'Paso a la Inmortalidad del Gral. Manuel Belgrano' },
  { fecha: '2027-05-01', nombre: 'Día del Trabajador' },
  { fecha: '2027-11-20', nombre: 'Día de la Soberanía Nacional (puede trasladarse)' },
  { fecha: '2027-12-25', nombre: 'Navidad' },
];
const DIAS_PREGUNTA_FERIADO = 45;   // desde cuándo se le pregunta a coordinación

// Quiénes trabajan los sábados: los que coordinación tildó en el panel; si nunca tildó, los que están en la sede de lunes a viernes.
// Siempre en orden de turno (mañana, tarde, noche) según el horario.
function rotacionDeSede(horarios, sede, elegidos) {
  if (elegidos) {
    const inicio = n => horarios.filter(h => h.sede === sede && mismoProfe(h.profe, n)).map(h => h.desde).sort()[0] || '99:99';
    return elegidos.slice().sort((a, b) => (inicio(a) < inicio(b) ? -1 : inicio(a) > inicio(b) ? 1 : elegidos.indexOf(a) - elegidos.indexOf(b)));
  }
  const porProfe = {};
  horarios.filter(h => h.sede === sede).forEach(h => {
    const k = normNombre(h.profe);
    const p = porProfe[k] = porProfe[k] || { profe: h.profe, dias: {}, desde: h.desde };
    diasDeHorario(h.dias).forEach(d => { p.dias[d] = true; });
    if (h.desde < p.desde) p.desde = h.desde;
  });
  return Object.keys(porProfe).map(k => porProfe[k]).filter(p => [0, 1, 2, 3, 4].every(d => p.dias[d]))
    .sort((a, b) => (a.desde < b.desde ? -1 : 1)).map(p => p.profe);
}

function rotacionElegida(deps, sede) {
  const f = deps.repo.leer('profe_rotacion').find(r => r.sede === sede);
  return f ? String(f.profes || '').split('|').map(x => x.trim()).filter(Boolean) : null;
}
function rotacionActual(deps, sede) {
  return rotacionDeSede(deps.repo.leer('profe_horarios').map(filaHorario), sede, rotacionElegida(deps, sede));
}

// Coordinación tilda quiénes trabajan los sábados en su sede
function profeRotacionGuardar(req, deps) {
  const { usuario } = sesion(req, deps);
  const sede = texto(req.sede);
  sedeEditable(usuario, sede, deps);
  if (!Array.isArray(req.profes) || req.profes.length > 12) falla('datos_invalidos');
  const profes = [];
  req.profes.map(x => texto(x).slice(0, 80)).filter(Boolean).forEach(n => { if (!profes.some(p => mismoProfe(p, n))) profes.push(n); });
  const filas = deps.repo.leer('profe_rotacion').filter(r => r.sede !== sede);
  filas.push({ sede, profes: profes.join('|'), por_dni: usuario.dni, en: new Date(deps.ahora()).toISOString() });
  deps.repo.escribir('profe_rotacion', filas);
  // lo que armó la rotación desde la semana que viene se vuelve a armar con los nuevos (lo cargado a mano no se toca)
  const hoy = deps.hoy();
  const desde = sumarDiasProfe(hoy, 7);
  const sab = deps.repo.leer('profe_sabados');
  const quedan = sab.filter(x => !(x.sede === sede && x.fecha >= desde && x.por_dni === 'rotacion'));
  if (quedan.length !== sab.length) deps.repo.escribir('profe_sabados', quedan);
  const r = profeSabadosGenerar({ token: req.token, sede: sede }, deps);
  return { sede, rotacion: rotacionActual(deps, sede), rearmados: r.nuevos[sede] || 0 };
}

function feriadosVista(deps, desde, hasta) {
  const cargados = deps.repo.leer('profe_feriados');
  const out = {};
  FERIADOS_SABADO.forEach(f => { out[f.fecha] = { fecha: f.fecha, nombre: f.nombre, se_trabaja: '' }; });
  cargados.forEach(f => { if (f.borrado === '1') delete out[f.fecha]; else out[f.fecha] = { fecha: f.fecha, nombre: f.nombre || (out[f.fecha] || {}).nombre || 'Feriado', se_trabaja: f.se_trabaja || '' }; });
  return Object.keys(out).filter(f => f >= desde && f <= hasta).sort().map(f => out[f]);
}

// Completa los sábados vacíos de la sede hasta "hasta" (no toca lo que ya está cargado)
function generarSabados(filas, rot, feriados, sede, hoy, hasta, ausente) {
  if (rot.length < 2) return [];
  const cerrado = {};
  feriados.forEach(f => { if (f.se_trabaja === 'no') cerrado[f.fecha] = true; });
  const deSede = filas.filter(s => s.sede === sede);
  const ultimo = {};
  rot.forEach(p => { ultimo[p] = ''; });
  deSede.filter(s => s.profe).forEach(s => rot.forEach(p => { if (mismoProfe(p, s.profe) && s.fecha > ultimo[p]) ultimo[p] = s.fecha; }));
  const ocupado = {};
  deSede.forEach(s => { ocupado[s.fecha] = true; });
  const nuevas = [];
  let f = sumarDiasProfe(hoy, (6 - new Date(hoy + 'T12:00:00Z').getUTCDay() + 7) % 7);
  for (; f <= hasta; f = sumarDiasProfe(f, 7)) {
    if (ocupado[f] || cerrado[f]) continue;
    // quien hace más que no va; a igual, el orden de turno. Lo cargado más adelante también cuenta.
    const p = rot.filter(x => !(ausente && ausente(x, f))).sort((a, b) => (ultimo[a] < ultimo[b] ? -1 : ultimo[a] > ultimo[b] ? 1 : rot.indexOf(a) - rot.indexOf(b)))[0];
    if (!p) continue;   // todos de vacaciones: queda para coordinación
    if (ultimo[p] > f) continue;   // ya tiene uno más adelante: dejamos el hueco para que lo vea coordinación
    nuevas.push({ fecha: f, sede: sede, profe: p, profe_dni: '', nota: '', por_dni: 'rotacion', en: '' });
    ultimo[p] = f;
  }
  return nuevas;
}

// La PC lo llama todos los días (con la clave) y coordinación desde el panel: deja cargados los próximos 4 meses
function profeSabadosGenerar(req, deps) {
  let usuario = null, usuarios = deps.repo.leer('usuarios');
  if (req.clave) exigirClave(req, deps); else ({ usuario, usuarios } = sesion(req, deps));
  const hoy = deps.hoy();
  const sedes = texto(req.sede) ? [texto(req.sede)] : usuario ? SEDES.filter(s => veTodasLasSedes(usuario, deps) || !tieneRol(usuario, 'coordinador') || s === usuario.sede) : SEDES.slice();
  sedes.forEach(s => { if (usuario) sedeEditable(usuario, s, deps); else if (SEDES.indexOf(s) < 0) falla('datos_invalidos'); });
  const hasta = sumarDiasProfe(hoy, SABADOS_ADELANTE);
  const feriados = feriadosVista(deps, hoy, hasta);
  const filas = deps.repo.leer('profe_sabados');
  const profes = profesDelEquipo(usuarios);
  const out = {};
  let todas = [];
  sedes.forEach(s => {
    const aus = deps.repo.leer('profe_ausencias');
    const ausente = (nombre, fecha) => { const u = profes.find(x => mismoProfe(x.nombre, nombre)); return !!(u && ausenteEl(aus, u.dni, fecha)); };
    const n = generarSabados(filas, rotacionActual(deps, s), feriados, s, hoy, hasta, ausente);
    n.forEach(x => { const u = profes.find(p => mismoProfe(p.nombre, x.profe)); if (u) x.profe_dni = u.dni; });
    out[s] = n.length;
    todas = todas.concat(n);
  });
  if (todas.length) deps.repo.escribir('profe_sabados', filas.concat(todas));
  return { nuevos: out };
}

// Coordinación: marcar un sábado como feriado, contestar si se trabaja y (si no) reordenar
function profeFeriado(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin') && !tieneRol(usuario, 'coordinador')) falla('prohibido');
  const fecha = texto(req.fecha);
  if (!esSabado(fecha)) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  const lista = deps.repo.leer('profe_feriados').filter(f => f.fecha !== fecha);
  const previo = feriadosVista(deps, fecha, fecha)[0] || null;
  if (req.borrar) {
    lista.push({ fecha, nombre: '', se_trabaja: '', borrado: '1', por_dni: usuario.dni, en: ts });
    deps.repo.escribir('profe_feriados', lista);
    return { fecha, borrado: true };
  }
  const se = texto(req.se_trabaja);
  if (['si', 'no', ''].indexOf(se) < 0) falla('datos_invalidos');
  const nombre = texto(req.nombre).slice(0, 120) || (previo && previo.nombre) || 'Feriado';
  lista.push({ fecha, nombre, se_trabaja: se, borrado: '', por_dni: usuario.dni, en: ts });
  deps.repo.escribir('profe_feriados', lista);
  let movidos = 0;
  if (se === 'no') {
    const hoy = deps.hoy();
    const sedes = SEDES.slice();
    let filas = deps.repo.leer('profe_sabados');
    sedes.forEach(sede => {
      const futuros = filas.filter(s => s.sede === sede && s.fecha >= fecha && s.fecha >= hoy).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
      const delDia = futuros.find(s => s.fecha === fecha);
      if (!delDia) return;
      if (req.reordenar && delDia.profe) {
        // cada uno pasa al sábado siguiente: el del feriado va el que viene, y así (el último queda para la rotación)
        const sigue = futuros.filter(s => s.fecha > fecha);
        let lleva = { profe: delDia.profe, profe_dni: delDia.profe_dni };
        sigue.forEach(s => { const t = { profe: s.profe, profe_dni: s.profe_dni }; Object.assign(s, lleva, { por_dni: usuario.dni, en: ts }); lleva = t; movidos++; });
      }
      Object.assign(delDia, { profe: '', profe_dni: '', nota: 'Feriado: no se trabaja', por_dni: usuario.dni, en: ts });
    });
    deps.repo.escribir('profe_sabados', filas);
  }
  return { fecha, se_trabaja: se, movidos };
}

// Cuántos sábados va cada uno por mes (para las horas; lo cerrado por feriado no cuenta)
function sabadosPorMes(filas) {
  const out = {};
  filas.filter(s => s.profe).forEach(s => {
    const k = s.profe_dni || normNombre(s.profe);
    const o = out[k] = out[k] || { profe: s.profe, profe_dni: s.profe_dni, meses: {} };
    const m = String(s.fecha).slice(0, 7);
    o.meses[m] = (o.meses[m] || 0) + 1;
  });
  return Object.keys(out).map(k => out[k]);
}

// Primera carga desde las planillas (PC). No pisa lo que coordinación ya cargó en la app.
function cargarProfeSabados(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.sabados)) falla('datos_invalidos');
  const lista = req.sabados.map(x => ({ fecha: texto(x && x.fecha), sede: texto(x && x.sede), profe: texto(x && x.profe).slice(0, 80), profe_dni: normalizarDni(x && x.profe_dni), nota: texto(x && x.nota).slice(0, 200), por_dni: 'planilla', en: '' }));
  if (!lista.every(s => esSabado(s.fecha) && SEDES.indexOf(s.sede) >= 0 && (s.profe || s.nota))) falla('datos_invalidos');
  const filas = deps.repo.leer('profe_sabados');
  const hay = {};
  filas.forEach(s => { hay[s.fecha + '|' + s.sede] = true; });
  const nuevas = lista.filter(s => !hay[s.fecha + '|' + s.sede]);
  deps.repo.escribir('profe_sabados', filas.concat(nuevas));
  return { nuevos: nuevas.length, ya_estaban: lista.length - nuevas.length };
}

// ---------- Tareas del mes y comisión por renovaciones (Emanuel, 13/11/2026) ----------
// Antes estaban en las pestañas "Tareas Mensuales" y "Objetivos" de cada planilla. Coordinación arma las tareas del mes;
// cada profe marca las suyas (es decisión del profe si la hizo) con una nota, por ejemplo los nombres de los socios.
// La comisión la calcula la PC con las suscripciones de MOVE: solo cuentan los socios que renuevan la membresía.
// Este repositorio no trae cifras: los valores salen de las planillas y viven en la planilla privada.
const TAREAS_MES_MAX = 12;
const TAREAS_MES_BASE = [   // las de octubre de 2026 en las planillas, para arrancar
  { texto: 'Coordinar una reunión con Emanuel', pide_nota: 'Fecha de la reunión' },
  { texto: 'Agregar un objetivo concreto y medible en la app a 10 socios', pide_nota: 'Nombres de los socios' },
  { texto: 'Tener alguna evaluación cargada en la app de 10 socios', pide_nota: 'Nombres de los socios' },
  { texto: 'Agendar como mínimo 10 evaluaciones con socios a futuro', pide_nota: 'Nombres de los socios' },
  { texto: 'Que 10 socios como mínimo tengan rutinas fuera del gimnasio cargadas', pide_nota: 'Nombres de los socios' },
];
// Objetivo "Tarea mensual" de la planilla: % de tareas hechas → puntos
const TAREAS_MES_TRAMOS = [[1, 20], [0.8, 15], [0.6, 10], [0, 0]];

function mesDe(fecha) { return String(fecha).slice(0, 7); }

// Las tareas de un mes: las que cargó coordinación; si ese mes todavía no tiene, las del último mes con tareas (o las de base)
function tareasDelMes(deps, mes) {
  const todas = deps.repo.leer('profe_tmes');
  let lista = todas.filter(t => t.mes === mes);
  let origen = 'cargadas';
  if (!lista.length) {
    const previos = todas.map(t => t.mes).filter(m => m < mes).sort();
    const ult = previos[previos.length - 1];
    lista = ult ? todas.filter(t => t.mes === ult).map(t => Object.assign({}, t, { mes: mes }))
      : TAREAS_MES_BASE.map((t, i) => ({ mes: mes, id: 'base-' + (i + 1), texto: t.texto, pide_nota: t.pide_nota, orden: String(i + 1) }));
    origen = ult ? 'copiadas' : 'base';
  }
  return { origen: origen, lista: lista.sort((a, b) => Number(a.orden) - Number(b.orden)).map(t => ({ id: t.id, texto: t.texto, pide_nota: t.pide_nota || '' })) };
}

function puntosTareasMes(pct) {
  for (let i = 0; i < TAREAS_MES_TRAMOS.length; i++) if (pct >= TAREAS_MES_TRAMOS[i][0]) return TAREAS_MES_TRAMOS[i][1];
  return 0;
}

function diasDelMesProfe(mes) {
  return new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
}

// Un consejo según el día del mes: la idea es hacerlas al principio y no el último día
function consejoTareasMes(hechas, total, dia, diasMes) {
  const faltan = total - hechas;
  if (!total) return '';
  if (!faltan) return '🎉 Completaste las tareas del mes. ¡Bien ahí!';
  const quedan = diasMes - dia;
  const txtFaltan = faltan === 1 ? 'falta 1 tarea' : 'faltan ' + faltan + ' tareas';
  if (dia <= 10) return hechas ? `Vas ${hechas} de ${total}: seguí ahora que es principio de mes y el resto del mes te queda libre para tus planes.`
    : 'Aprovechá los primeros días del mes: si las hacés ahora, el resto del mes te queda libre para tus planes.';
  if (dia <= 20) return `Ya van ${dia} días del mes y te ${txtFaltan}. Elegí una y hacela esta semana.`;
  if (!quedan) return `Hoy es el último día del mes y te ${txtFaltan}.`;
  return `Quedan ${quedan} ${quedan === 1 ? 'día' : 'días'} para cerrar el mes y te ${txtFaltan}. Que no te agarre el último día.`;
}

function tareasMesDeDni(deps, dni, mes, hoy) {
  const T = tareasDelMes(deps, mes);
  const marcas = deps.repo.leer('profe_tmes_hechas').filter(h => h.mes === mes && h.dni === dni);
  const lista = T.lista.map(t => {
    const m = marcas.find(h => h.tarea_id === t.id);
    return Object.assign({}, t, { hecha: !!(m && m.hecha === '1'), nota: (m && m.nota) || '', en: (m && m.en) || '' });
  });
  const hechas = lista.filter(t => t.hecha).length;
  const pct = lista.length ? hechas / lista.length : 0;
  const dia = mes === mesDe(hoy) ? Number(hoy.slice(8, 10)) : diasDelMesProfe(mes);
  return { mes: mes, lista: lista, hechas: hechas, total: lista.length, pct: Math.round(pct * 100), puntos: puntosTareasMes(pct),
    consejo: consejoTareasMes(hechas, lista.length, dia, diasDelMesProfe(mes)), dia: dia, dias_mes: diasDelMesProfe(mes) };
}

// El profe marca (o desmarca) una tarea del mes, con una nota. Solo el mes en curso (y el anterior hasta el día 5).
function profeTareaMesMarcar(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!esProfe(usuario)) falla('prohibido');
  const hoy = deps.hoy();
  const mes = texto(req.mes) || mesDe(hoy);
  const anterior = mesDe(sumarDiasProfe(mesDe(hoy) + '-01', -1));
  if (mes !== mesDe(hoy) && !(mes === anterior && Number(hoy.slice(8, 10)) <= 5)) falla('datos_invalidos');
  const tarea = tareasDelMes(deps, mes).lista.find(t => t.id === texto(req.tarea_id));
  if (!tarea) falla('no_existe');
  const filas = deps.repo.leer('profe_tmes_hechas').filter(h => !(h.mes === mes && h.dni === usuario.dni && h.tarea_id === tarea.id));
  const hecha = req.hecha !== false;
  filas.push({ mes: mes, tarea_id: tarea.id, dni: usuario.dni, hecha: hecha ? '1' : '', nota: texto(req.nota).slice(0, 600), en: new Date(deps.ahora()).toISOString() });
  deps.repo.escribir('profe_tmes_hechas', filas);
  return tareasMesDeDni(deps, usuario.dni, mes, hoy);
}

// Coordinación carga las tareas de un mes (para todos los profes)
function profeTareasMesGuardar(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin') && !tieneRol(usuario, 'coordinador')) falla('prohibido');
  const mes = texto(req.mes);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || mes < mesDe(deps.hoy())) falla('datos_invalidos');
  if (!Array.isArray(req.tareas) || !req.tareas.length || req.tareas.length > TAREAS_MES_MAX) falla('datos_invalidos');
  const ts = new Date(deps.ahora()).toISOString();
  const usadas = {};
  const nuevas = req.tareas.map((t, i) => {
    let id = texto(t && t.id);
    if (!id || usadas[id] || id.indexOf('base-') === 0) id = 'tm-' + mes + '-' + (i + 1) + '-' + String(deps.ahora()).slice(-5);
    usadas[id] = true;
    const x = { mes: mes, id: id, texto: texto(t && t.texto).slice(0, 300), pide_nota: texto(t && t.pide_nota).slice(0, 80), orden: String(i + 1), por_dni: usuario.dni, en: ts };
    if (!x.texto) falla('datos_invalidos');
    return x;
  });
  // si había tareas "base" ya marcadas este mes, las marcas pasan a la tarea nueva en la misma posición
  const base = tareasDelMes(deps, mes);
  if (base.origen !== 'cargadas') {
    const hechas = deps.repo.leer('profe_tmes_hechas');
    let cambio = false;
    hechas.forEach(h => {
      const i = base.lista.findIndex(t => t.id === h.tarea_id);
      if (h.mes === mes && i >= 0 && nuevas[i] && nuevas[i].texto === base.lista[i].texto) { h.tarea_id = nuevas[i].id; cambio = true; }
    });
    if (cambio) deps.repo.escribir('profe_tmes_hechas', hechas);
  }
  deps.repo.escribir('profe_tmes', deps.repo.leer('profe_tmes').filter(t => t.mes !== mes).concat(nuevas));
  return { mes: mes, tareas: nuevas.length };
}

// ---------- Comisión por renovaciones (la sube la PC: pulso_profes_liq.py) ----------
function cargarProfeLiq(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const filas = req.filas.map(x => ({ mes: texto(x && x.mes), profe: texto(x && x.profe), profe_dni: normalizarDni(x && x.profe_dni), sede: texto(x && x.sede),
    datos: typeof (x && x.datos) === 'string' ? x.datos : JSON.stringify((x && x.datos) || {}), cargada: deps.hoy() }));
  if (!filas.every(x => /^\d{4}-\d{2}$/.test(x.mes) && x.profe && x.datos.length < 20000 && leerJson(x.datos, null))) falla('datos_invalidos');
  const meses = {};
  filas.forEach(x => { meses[x.mes] = true; });
  // reemplaza los meses que vienen; los otros quedan como estaban (historia)
  deps.repo.escribir('profe_liq', deps.repo.leer('profe_liq').filter(x => !meses[x.mes]).concat(filas));
  return { filas: filas.length, meses: Object.keys(meses).sort(), preguntas_recepcion: crearPreguntasViene(filas, deps) };
}

function liqDeProfe(deps, profe, dni) {
  const filas = deps.repo.leer('profe_liq').filter(x => (dni && x.profe_dni === dni) || (!x.profe_dni && mismoProfe(x.profe, profe))).sort((a, b) => (a.mes < b.mes ? 1 : -1));
  const resp = respuestasViene(deps);
  return filas.slice(0, 3).map(x => Object.assign({ mes: x.mes, cargada: x.cargada }, liqConRespuestas(leerJson(x.datos, {}), x.mes, resp)));
}

// ---------- ¿Está viniendo? Recepción confirma a los socios que pagaron y no figuran como que vinieron (Emanuel, 13/11/2026) ----------
// La comisión del profe solo se liquida si el socio vino ese mes. Si pagó y MOVE no registra ninguna asistencia (ni QR ni
// lista de la clase), se le pregunta a recepción de su sede. "Sí, viene": le pide que escanee el QR y ese mes se liquida.
// "No viene": le manda un mensaje y ese mes no se liquida.
const TIPO_CONFIRMAR_VIENE = 'Confirmar si viene · comisión del profe';
const VIENE_POR_DIA_SEDE = 6;       // para no tapar a recepción: de a pocos por día
const DIA_PREGUNTA_MES_EN_CURSO = 20;

function idViene(socio, mes) { return 'viene-' + socio + '-' + mes; }

// Los meses que se preguntan: el anterior (ya cerrado) y el actual desde el día 20
function mesesAPreguntar(hoy) {
  const out = [mesDe(sumarDiasProfe(mesDe(hoy) + '-01', -1))];
  if (Number(hoy.slice(8, 10)) >= DIA_PREGUNTA_MES_EN_CURSO) out.push(mesDe(hoy));
  return out;
}

function crearPreguntasViene(filasLiq, deps) {
  const hoy = deps.hoy();
  const meses = mesesAPreguntar(hoy);
  const tareas = deps.repo.leer('tareas');
  const ya = {};
  tareas.forEach(t => { ya[t.socio_id] = true; });
  const usuarios = deps.repo.leer('usuarios'), p = puerta(deps, usuarios), dudas = [];
  const habiles = habilesDespues(sumarDiasProfe(hoy, -1), 30);
  const porDia = {};
  let nuevas = 0;
  filasLiq.filter(f => meses.indexOf(f.mes) >= 0).forEach(f => {
    const d = leerJson(f.datos, {});
    (d.sin_venir_lista || []).forEach(s => {
      const sid = idViene(s.socio_id, f.mes);
      if (ya[sid] || SEDES.indexOf(s.sede) < 0) return;
      // la del turno donde viene o la de su profe (Puerta.js): ya no se reparte por turnos alternados
      const d = p.duenoDe({ sede: s.sede, socio_id: s.socio_id, profe: f.profe });
      const quien = d.titular;
      if (!quien) return;
      // de a pocos por día y por sede
      let i = 0;
      while ((porDia[s.sede + habiles[i]] || 0) >= VIENE_POR_DIA_SEDE && i < habiles.length - 1) i++;
      const fecha = habiles[i];
      porDia[s.sede + fecha] = (porDia[s.sede + fecha] || 0) + 1;
      if (d.duda) dudas.push({ id: fecha + '-' + s.sede + '-' + sid, clase: TIPO_CONFIRMAR_VIENE, sede: s.sede, socio_nombre: s.nombre, dni: quien.dni });
      const nombreMes = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][Number(f.mes.slice(5, 7)) - 1];
      const profe = String(f.profe).split(' ')[0];
      deps.repo.agregar('tareas', {
        id: fecha + '-' + s.sede + '-' + sid, fecha: fecha, sede: s.sede, socio_id: sid, socio_nombre: s.nombre, profe: f.profe,
        tipo: TIPO_CONFIRMAR_VIENE, prioridad: '2',
        situacion: `${s.nombre} pagó ${nombreMes}, pero en MOVE no figura ninguna asistencia ese mes (ni QR ni lista de la clase). Te preguntamos porque, si no vino, a ${profe} no se le liquida la comisión de ese socio`,
        accion: '¿Está viniendo? Si viene, pedile que escanee el QR cada vez que entra. Si no viene, mandale un mensaje para saber cómo está',
        ultima_anotacion: '', asignado_dni: quien.dni, pendiente_desde: fecha, estado: 'pendiente', hecha_en: '', intro: '',
      });
      ya[sid] = true;
      nuevas++;
    });
  });
  anotarDudas(deps, dudas);
  return nuevas;
}

// Lo que contestó recepción, por socio y mes: 'VIENE' | 'NO VIENE' | '' (todavía no contestó) | null (no se preguntó)
function respuestasViene(deps) {
  const tareas = {};
  deps.repo.leer('tareas').forEach(t => { if (t.tipo === TIPO_CONFIRMAR_VIENE) tareas[t.id] = t; });
  const resp = {};
  Object.keys(tareas).forEach(id => { resp[tareas[id].socio_id] = ''; });
  deps.repo.leer('registro').forEach(r => { if (tareas[r.tarea_id]) resp[tareas[r.tarea_id].socio_id] = r.resultado === 'VIENE' ? 'VIENE' : 'NO VIENE'; });
  return resp;
}

// La comisión con lo que confirmó recepción: los que "sí vienen" se liquidan
function liqConRespuestas(d, mes, resp) {
  const lista = (d.sin_venir_lista || []).map(s => {
    const r = resp[idViene(s.socio_id, mes)];
    return Object.assign({}, s, { respuesta: r == null ? 'sin_preguntar' : r === '' ? 'preguntado' : r === 'VIENE' ? 'viene' : 'no_viene' });
  });
  const confirmados = lista.filter(s => s.respuesta === 'viene').length;
  const base = d.socios_comision != null ? d.socios_comision : (d.renovaciones || 0) + (d.liberados || 0);
  const out = Object.assign({}, d, { sin_venir_lista: lista, confirmados: confirmados, socios_liquidados: base + confirmados });
  if (!confirmados || !d.metas || !d.valores) return out;
  // los confirmados también cuentan como activos del mes: el nivel puede subir
  const activos = (d.activos_mes || 0) + confirmados;
  const nivel = activos < d.metas[1] ? 0 : activos < d.metas[2] ? 1 : activos < d.metas[3] ? 2 : 3;
  return Object.assign(out, { activos_mes: activos, nivel: nivel, nivel_txt: ['No alcanzado', 'Objetivo 1', 'Objetivo 2', 'Máximo'][nivel], valor_socio: d.valores[nivel],
    comision: Math.round(d.valores[nivel] * (base + confirmados)), faltan_siguiente: nivel < 3 ? d.metas[nivel + 1] - activos : 0 });
}

// El profe ve quiénes de sus socios renovaron la membresía (sin plata): así lo coteja con su planilla (Emanuel, 13/11/2026)
function membresiasDeProfe(deps, usuario) {
  const resp = respuestasViene(deps);
  return deps.repo.leer('profe_liq').filter(x => (x.profe_dni && x.profe_dni === usuario.dni) || (!x.profe_dni && mismoProfe(x.profe, usuario.nombre)))
    .sort((a, b) => (a.mes < b.mes ? 1 : -1)).slice(0, 2).map(x => {
      const d = liqConRespuestas(leerJson(x.datos, {}), x.mes, resp);
      return { mes: x.mes, parcial: !!d.parcial, datos_hasta: d.datos_hasta || '', renovaciones: d.renovaciones || 0, liberados: d.liberados || 0, nuevos: d.nuevos || 0,
        sin_venir: d.sin_venir || 0, confirmados: d.confirmados || 0, renov_lista: d.renov_lista || [],
        sin_venir_lista: (d.sin_venir_lista || []).map(s => ({ nombre: s.nombre, respuesta: s.respuesta })) };
    });
}

// ---------- Vacaciones y reemplazos de los profes (Emanuel, 13/11/2026) ----------
// Coordinación carga quién se va y quién lo cubre (uno o varios, cada uno con sus fechas, sus días de la semana y su franja
// horaria; Emanuel, 26/11 y 22/12/2026). El reemplazo cubre las clases y el horario; los planes y tareas
// del ausente no le llegan ni los puede marcar (23/12/2026). Con o sin reemplazo, la PC adelanta los planes antes de irse y le reparte lo que queda a la vuelta. La comisión por renovaciones
// se le sigue liquidando al profe aunque esté de vacaciones: son sus socios. Los sábados no se le asignan esos días.
const TIPOS_AUSENCIA = ['vacaciones', 'licencia', 'otro'];
const DIAS_AUSENCIA_ATRAS = 31;
const DIAS_AVISO_CUBRIR = 5;         // al que cubre le aparece el aviso desde 5 días antes
const MAX_CUBREN = 20;
// Licencia u otra ausencia: si se paga (opcional). '' = sin definir; vacaciones = paga y a cuenta de sus vacaciones
const PAGOS_AUSENCIA = ['', 'vacaciones', 'paga', 'no_paga'];

// Quiénes cubren una ausencia: [{profe, profe_dni, desde, hasta, hora_desde, hora_hasta, dias}]. Lo cargado antes tenía uno solo.
function cubrenDe(a) {
  const lista = leerJson(a.cubren, null);
  if (Array.isArray(lista)) return lista;
  return a.reemplazo_dni ? [{ profe: a.reemplazo, profe_dni: a.reemplazo_dni, desde: a.desde, hasta: a.hasta, hora_desde: '', hora_hasta: '' }] : [];
}

// Cada reemplazo puede tener sus días de la semana (Emanuel, 22/12/2026): dias = [0..4], lunes = 0. Vacío o sin cargar = todos los días hábiles del rango.
const diaSemanaDe = f => (new Date(f + 'T12:00:00Z').getUTCDay() + 6) % 7;
function cubreDia(c, f) { return c.desde <= f && f <= c.hasta && (!Array.isArray(c.dias) || !c.dias.length || c.dias.indexOf(diaSemanaDe(f)) >= 0); }
const cubreEl = (c, dni, fecha) => c.profe_dni === dni && cubreDia(c, fecha);
const franjaDe = c => (c.hora_desde ? c.hora_desde + ' a ' + c.hora_hasta : '');

// Horas que se le pagan a quien cubre (Emanuel, 26/11/2026): día por día, de lunes a viernes, la franja cargada o, si no se
// cargó, el horario que tiene ese día la persona reemplazada. Los sábados no entran acá: se pagan por la rotación de sábados.
function horasDeCobertura(horarios, ausente, c, desde, hasta) {
  const minutos = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const suyos = horarios.filter(h => mismoProfe(h.profe, ausente));
  const out = { horas: 0, dias: [] };
  const fin = hasta && hasta < c.hasta ? hasta : c.hasta;
  for (let f = desde && desde > c.desde ? desde : c.desde; f <= fin; f = sumarDiasProfe(f, 1)) {
    const dia = (new Date(f + 'T12:00:00Z').getUTCDay() + 6) % 7;      // 0 = lunes
    if (dia > 4) continue;
    if (Array.isArray(c.dias) && c.dias.length && c.dias.indexOf(dia) < 0) continue;      // ese día no lo cubre esta persona
    const delDia = suyos.filter(h => diasDeHorario(h.dias).indexOf(dia) >= 0);
    if (suyos.length && !delDia.length) continue;                      // ese día no trabaja
    const m = c.hora_desde ? minutos(c.hora_hasta) - minutos(c.hora_desde) : delDia.reduce((s, h) => s + minutos(h.hasta) - minutos(h.desde), 0);
    if (m > 0) { out.horas += m / 60; out.dias.push(f); }
  }
  out.horas = Math.round(out.horas * 100) / 100;
  return out;
}

// Lo que esta persona reemplazó en el mes y ya pasó, junto por persona reemplazada
function reemplazosDe(deps, dni, mes) {
  const horarios = deps.repo.leer('profe_horarios').map(filaHorario);
  const hoy = deps.hoy();
  const fin = hoy < mes + '-31' ? hoy : mes + '-31';
  const por = {};
  deps.repo.leer('profe_ausencias').forEach(a => {
    cubrenDe(a).filter(c => c.profe_dni === dni).forEach(c => {
      const r = horasDeCobertura(horarios, a.profe, c, mes + '-01', fin);
      if (!r.dias.length) return;
      const x = por[a.profe_dni] = por[a.profe_dni] || { profe: a.profe, horas: 0, dias: [] };
      x.horas = Math.round((x.horas + r.horas) * 100) / 100;
      r.dias.forEach(f => { if (x.dias.indexOf(f) < 0) x.dias.push(f); });
    });
  });
  return Object.keys(por).sort().map(k => Object.assign(por[k], { dias: por[k].dias.sort() }));
}

const cuentaVacaciones = a => a.tipo === 'vacaciones' || a.pago === 'vacaciones';

// Días de una persona en el año calendario (Emanuel, 26/11/2026: lo que no se usa se pierde al pasar a enero).
// Hábiles = lunes a viernes; corridos = todos. "tomados" = hasta hoy; "por venir" = cargados para más adelante.
function vacacionesDe(ausencias, dni, hoy) {
  const anio = hoy.slice(0, 4);
  const dias = { vac: {}, paga: {}, no_paga: {}, sin: {} };
  ausencias.filter(a => a.profe_dni === dni).forEach(a => {
    const clase = cuentaVacaciones(a) ? 'vac' : a.pago === 'paga' ? 'paga' : a.pago === 'no_paga' ? 'no_paga' : 'sin';
    const fin = a.hasta < anio + '-12-31' ? a.hasta : anio + '-12-31';
    for (let f = a.desde > anio + '-01-01' ? a.desde : anio + '-01-01'; f <= fin; f = sumarDiasProfe(f, 1)) dias[clase][f] = true;
  });
  const habiles = o => Object.keys(o).filter(f => (new Date(f + 'T12:00:00Z').getUTCDay() + 6) % 7 < 5);
  const vac = habiles(dias.vac);
  return { anio, habiles: vac.length, corridos: Object.keys(dias.vac).length, habiles_tomados: vac.filter(f => f <= hoy).length,
    habiles_por_venir: vac.filter(f => f > hoy).length, otras_pagas: habiles(dias.paga).length, sin_goce: habiles(dias.no_paga).length, sin_definir: habiles(dias.sin).length };
}

// Lo no retribuido de un profe en el mes y ya pasado, en horas de su horario
function sinGoceDeProfe(deps, dni, mes) {
  const horarios = deps.repo.leer('profe_horarios').map(filaHorario);
  const hoy = deps.hoy();
  const fin = hoy < mes + '-31' ? hoy : mes + '-31';
  const dias = {};
  let horas = 0;
  deps.repo.leer('profe_ausencias').filter(a => a.profe_dni === dni && a.pago === 'no_paga' && a.tipo !== 'vacaciones').forEach(a => {
    const r = horasDeCobertura(horarios, a.profe, { desde: a.desde, hasta: a.hasta, hora_desde: '' }, mes + '-01', fin);
    horas += r.horas;
    r.dias.forEach(f => { dias[f] = true; });
  });
  return { horas: Math.round(horas * 100) / 100, dias: Object.keys(dias).sort() };
}

// Para coordinación: cuántos días lleva cada persona este año
function tablaVacaciones(ausencias, personas, hoy) {
  return personas.map(u => Object.assign({ nombre: u.nombre, dni: u.dni, sede: u.sede }, vacacionesDe(ausencias, u.dni, hoy)))
    .filter(x => x.corridos || x.otras_pagas || x.sin_goce || x.sin_definir)
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
}

// Recepcionistas que no son profes: se les anotan vacaciones y licencias, y quién las cubre
function recepcionDelEquipo(usuarios) {
  return usuarios.filter(u => esVerdad(u.activo) && tieneRol(u, 'recepcion') && !esProfe(u)).map(u => ({ nombre: u.nombre, dni: u.dni, sede: u.sede }))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
}

// A un profe lo cubren profes o dirección; a una recepcionista, otra recepcionista (Emanuel, 28/12/2026)
function quienesCubren(usuarios, ausenteDni) {
  if (profesDelEquipo(usuarios).some(x => x.dni === ausenteDni)) return reemplazosPosibles(usuarios);
  return recepcionDelEquipo(usuarios).some(x => x.dni === ausenteDni) ? recepcionDelEquipo(usuarios).concat(direccionDelEquipo(usuarios)) : [];
}

function validarCubren(lista, profes, a) {
  if (!Array.isArray(lista) || lista.length > MAX_CUBREN) falla('datos_invalidos');
  return lista.map(x => {
    const p = profes.find(y => y.dni === normalizarDni(x && x.profe_dni));
    const desde = texto(x && x.desde) || a.desde, hasta = texto(x && x.hasta) || a.hasta;
    const hd = texto(x && x.hora_desde), hh = texto(x && x.hora_hasta);
    if (!p || p.dni === a.profe_dni || !fechaIsoValida(desde) || !fechaIsoValida(hasta) || desde < a.desde || hasta > a.hasta || hasta < desde) falla('datos_invalidos');
    if ((hd || hh) && !(esHora(hd) && esHora(hh) && hd < hh)) falla('datos_invalidos');
    const crudos = Array.isArray(x && x.dias) ? x.dias.map(Number) : [];
    if (crudos.some(n => !(n >= 0 && n <= 4 && Math.floor(n) === n))) falla('datos_invalidos');
    const dias = crudos.filter((n, i) => crudos.indexOf(n) === i).sort();
    // Clase guiada (Emanuel, 29/12/2026): no es cubrir la sala, así que a esa hora no se puede evaluar. Necesita el horario.
    const tipo = texto(x && x.tipo);
    if (['', 'clase'].indexOf(tipo) < 0 || (tipo === 'clase' && !hd)) falla('datos_invalidos');
    const fila = { profe: p.nombre, profe_dni: p.dni, desde, hasta, hora_desde: hd, hora_hasta: hh, dias: dias.length === 5 ? [] : dias };
    return tipo ? Object.assign(fila, { tipo: tipo, clase: texto(x.clase).slice(0, 40) }) : fila;
  }).sort((x, y) => (x.desde + x.hora_desde < y.desde + y.hora_desde ? -1 : 1));
}

// reemplazo / reemplazo_dni quedan como resumen: los nombres sin repetir y el primero
function ponerCubren(a, cubren) {
  const nombres = [];
  cubren.forEach(c => { if (nombres.indexOf(c.profe) < 0) nombres.push(c.profe); });
  a.cubren = JSON.stringify(cubren);
  a.reemplazo = nombres.length > 1 ? nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1] : nombres[0] || '';
  a.reemplazo_dni = cubren.length ? cubren[0].profe_dni : '';
}

// Lo que a este profe le toca cubrir: en curso o que empieza en los próximos 5 días
function avisosCubrirDe(usuario, usuarios, deps, hoy) {
  const out = [];
  const pronto = sumarDiasProfe(hoy, DIAS_AVISO_CUBRIR);
  ausenciasActivas(deps, hoy).forEach(a => {
    const sede = (usuarios.find(u => u.dni === a.profe_dni) || {}).sede || '';
    cubrenDe(a).filter(c => c.profe_dni === usuario.dni && c.hasta >= hoy && c.desde <= pronto)
      .forEach(c => out.push(Object.assign({ profe: a.profe, sede, desde: c.desde, hasta: c.hasta, hora_desde: c.hora_desde, hora_hasta: c.hora_hasta, dias: c.dias || [] },
        c.tipo === 'clase' ? { tipo: c.tipo, clase: c.clase } : {})));
  });
  return out.sort((x, y) => (x.desde < y.desde ? -1 : 1));
}

// Lo que se lista y se puede cargar hacia atrás: el año en curso (o el último mes, si recién arranca el año)
function desdeLista(hoy) {
  const mes = sumarDiasProfe(hoy, -DIAS_AUSENCIA_ATRAS), anio = hoy.slice(0, 4) + '-01-01';
  return mes < anio ? mes : anio;
}

function ausenciasActivas(deps, desde) {
  return deps.repo.leer('profe_ausencias').filter(a => a.hasta >= desde).sort((a, b) => (a.desde < b.desde ? -1 : 1));
}

function ausenteEl(ausencias, dni, fecha) {
  return ausencias.find(a => a.profe_dni === dni && a.desde <= fecha && fecha <= a.hasta) || null;
}

function vistaAusencia(a) {
  return { id: a.id, profe: a.profe, profe_dni: a.profe_dni, desde: a.desde, hasta: a.hasta, tipo: a.tipo, reemplazo: a.reemplazo, reemplazo_dni: a.reemplazo_dni, cubren: cubrenDe(a), pago: a.pago || '', nota: a.nota };
}

// Desde la PC (29/12/2026): marcar como clase guiada filas ya cargadas, por quién cubre y a qué hora empieza.
function cubreMarcarClasePc(req, deps) {
  exigirClave(req, deps);
  const filas = deps.repo.leer('profe_ausencias'), a = filas.find(x => x.id === texto(req.id));
  if (!a || !Array.isArray(req.horas)) falla('no_existe');
  const cubren = cubrenDe(a), marcadas = cubren.filter(c => mismoProfe(c.profe, texto(req.profe)) && req.horas.indexOf(c.hora_desde) >= 0);
  marcadas.forEach(c => Object.assign(c, { tipo: 'clase', clase: texto(req.clase).slice(0, 40) }));
  if (marcadas.length) { ponerCubren(a, cubren); deps.repo.escribir('profe_ausencias', filas); }
  return { marcadas: marcadas.length };
}

// Coordinación: agregar una ausencia, cambiar quiénes la cubren (id + cubren) o si se paga (id + pago), o borrarla (borrar: id)
function profeAusenciaGuardar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin') && !tieneRol(usuario, 'coordinador')) falla('prohibido');
  const filas = deps.repo.leer('profe_ausencias');
  const profes = profesDelEquipo(usuarios);
  const todos = profes.concat(recepcionDelEquipo(usuarios), direccionDelEquipo(usuarios));
  if (req.pago != null && PAGOS_AUSENCIA.indexOf(texto(req.pago)) < 0) falla('datos_invalidos');
  if (req.borrar) {
    const a = filas.find(x => x.id === texto(req.borrar));
    if (!a) falla('no_existe');
    const p = todos.find(x => x.dni === a.profe_dni);
    if (p) sedeEditable(usuario, p.sede, deps);
    deps.repo.escribir('profe_ausencias', filas.filter(x => x !== a));
    moverTareasCubiertas(usuarios, deps);
    if (typeof agendaAvisarAusentes === 'function') agendaAvisarAusentes(deps);
    return { borrada: a.id };
  }
  if (req.id) {
    const a = filas.find(x => x.id === texto(req.id));
    if (!a) falla('no_existe');
    const p = todos.find(x => x.dni === a.profe_dni);
    if (p) sedeEditable(usuario, p.sede, deps);
    if (req.cubren != null) ponerCubren(a, validarCubren(req.cubren, quienesCubren(usuarios, a.profe_dni), a));
    if (req.pago != null) a.pago = a.tipo === 'vacaciones' ? '' : texto(req.pago);
    Object.assign(a, { por_dni: usuario.dni, en: new Date(deps.ahora()).toISOString() });
    deps.repo.escribir('profe_ausencias', filas);
    moverTareasCubiertas(usuarios, deps);
    if (typeof agendaAvisarAusentes === 'function') agendaAvisarAusentes(deps);
    return { ausencia: vistaAusencia(a) };
  }
  const p = todos.find(x => x.dni === normalizarDni(req.profe_dni));
  if (!p) falla('datos_invalidos');
  sedeEditable(usuario, p.sede, deps);
  const desde = texto(req.desde), hasta = texto(req.hasta);
  const tipo = TIPOS_AUSENCIA.indexOf(texto(req.tipo)) >= 0 ? texto(req.tipo) : 'vacaciones';
  if (!fechaIsoValida(desde) || !fechaIsoValida(hasta) || hasta < desde || hasta < desdeLista(deps.hoy()) || sumarDiasProfe(desde, 120) < hasta) falla('datos_invalidos');
  const pedidos = req.cubren != null ? req.cubren : (texto(req.reemplazo_dni) ? [{ profe_dni: req.reemplazo_dni }] : []);
  const cubren = validarCubren(pedidos, quienesCubren(usuarios, p.dni), { profe_dni: p.dni, desde, hasta });
  if (filas.some(x => x.profe_dni === p.dni && x.desde <= hasta && desde <= x.hasta)) falla('ya_anotado');
  const a = { id: 'au-' + p.dni + '-' + desde, profe: p.nombre, profe_dni: p.dni, desde, hasta, tipo, pago: tipo === 'vacaciones' ? '' : texto(req.pago),
    nota: texto(req.nota).slice(0, 200), por_dni: usuario.dni, en: new Date(deps.ahora()).toISOString() };
  ponerCubren(a, cubren);
  filas.push(a);
  deps.repo.escribir('profe_ausencias', filas);
  moverTareasCubiertas(usuarios, deps);
  if (typeof agendaAvisarAusentes === 'function') agendaAvisarAusentes(deps);
  return { ausencia: vistaAusencia(a) };
}

// Para la PC: las ausencias que vienen (para no agendarle nada sin reemplazo y descontar las horas pagas)
function profeAusencias(req, deps) {
  exigirClave(req, deps);
  return { ausencias: ausenciasActivas(deps, sumarDiasProfe(deps.hoy(), -DIAS_AUSENCIA_ATRAS)).map(vistaAusencia) };
}

// Puede marcar la tarea: es suya o es admin. Los planes y tareas de un profe o kine los hace solo él, aunque esté ausente:
// el reemplazo cubre clases y horario (Emanuel, 23/12/2026). En recepción sí se hacen las tareas del otro.
function puedeMarcarProfe(usuario, t) {
  return (esProfe(usuario) && t.profe_dni === usuario.dni) || tieneRol(usuario, 'admin');
}

// Cuántos planes hizo cada uno cubriendo a otro en el mes: para liquidarle ese trabajo al reemplazo
function cubiertosPorDni(filas, mes) {
  const out = {};
  filas.forEach(t => {
    if ((t.estado === 'hecha' || t.estado === 'cerrada') && t.hecha_dni && t.hecha_dni !== t.profe_dni && fechaArgentina(t.hecha_en).slice(0, 7) === mes) {
      out[t.hecha_dni] = (out[t.hecha_dni] || 0) + 1;
    }
  });
  return out;
}

// ---------- Estado del Gym con las Analíticas de MOVE (Emanuel, 13/11/2026) ----------
// La PC (pulso_estado.py) baja de MOVE las analíticas por cierre mensual desde 2025, por sede y por profe, y las sube acá.
// Solo coordinación las ve: es el resumen de lo que está pasando (activos, altas, deserción, estacionalidad).
function cargarProfeEstado(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const filas = req.filas.map(x => ({ clave: texto(x && x.clave), tipo: texto(x && x.tipo), nombre: texto(x && x.nombre), sede: texto(x && x.sede),
    datos: typeof (x && x.datos) === 'string' ? x.datos : JSON.stringify((x && x.datos) || {}), cargada: deps.hoy() }));
  if (!filas.every(x => x.clave && ['sede', 'profe', 'kine'].indexOf(x.tipo) >= 0 && SEDES.indexOf(x.sede) >= 0 && x.datos.length < 45000 && leerJson(x.datos, null))) falla('datos_invalidos');
  deps.repo.escribir('profe_estado', filas);
  return { filas: filas.length };
}

function profeEstado(req, deps) {
  const { usuario } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin') && !tieneRol(usuario, 'coordinador')) falla('prohibido');
  const ver = tieneRol(usuario, 'admin') ? SEDES : [usuario.sede];
  return { hoy: deps.hoy(), filas: deps.repo.leer('profe_estado').filter(x => ver.indexOf(x.sede) >= 0)
    .map(x => ({ clave: x.clave, tipo: x.tipo, nombre: x.nombre, sede: x.sede, cargada: x.cargada, datos: leerJson(x.datos, {}) })) };
}

// ---------- Mis mediciones: cómo viene cada profe contra los objetivos de su planilla (Emanuel, 13/11/2026) ----------
// Lo mismo que la pestaña "Objetivos" (activos, deserción, tarea mensual, reevaluación y perfil del socio, con sus puntos
// y el mensaje según el total), con los datos de MOVE. Sin plata: eso lo ve coordinación.
// Deserción (Emanuel, 24/11/2026): una sola tabla para "Cómo venís" y el ranking, sobre el promedio de los últimos 3 meses
// cerrados (suma de bajas ÷ suma de vencimientos), con al menos 60 vencimientos en esos 3 meses.
const OBJ_DESERCION = [[14, 30], [18, 20], [22, 10]];          // hasta X% de deserción → puntos; más, 5
const OBJ_DESERCION_MAS = 5;
const DESERCION_MESES = 3, DESERCION_MIN_VENCIAN = 60;
const OBJ_DESERCION_TXT = 'Hasta 14%: 30 · hasta 18%: 20 · hasta 22%: 10 · más de 22%: 5';
const OBJ_REEVAL_PCT = 30, OBJ_REEVAL_POR_SOCIO = 1.5;
const OBJ_PERFIL_PCT = 30, OBJ_PERFIL_PTS = 20;
const OBJ_ACTIVOS_PTS = [0, 20, 30, 40];                         // no alcanzado, objetivo 1, objetivo 2, máximo
const MENSAJES_PUNTAJE = [[150, '🎉 ¡Felicitaciones! Seguro estás entre los primeros 🚀'], [120, '🔥 ¡Gran trabajo! Estás muy cerca 💪'],
  [100, '💪 Dale, continúa así, podés estar entre los primeros!'], [0, '🌟 ¡Seguí dando lo mejor! Cada punto cuenta para crecer 💙']];

function puntosDesercion(d) {
  if (d == null) return null;
  for (let i = 0; i < OBJ_DESERCION.length; i++) if (d <= OBJ_DESERCION[i][0]) return OBJ_DESERCION[i][1];
  return OBJ_DESERCION_MAS;
}

function mesAnteriorProfe(mes) {
  const a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7));
  return m === 1 ? (a - 1) + '-12' : a + '-' + String(m - 1).padStart(2, '0');
}

// Deserción de los últimos 3 meses cerrados (los 3 anteriores al mes en curso): suma de bajas ÷ suma de vencimientos, con la
// deserción neta que arma la PC (datos[mes].real: bajas que no volvieron y socios a los que les vencía; cada mes queda fijo el
// último día del mes siguiente). Sin 60 vencimientos en esos meses no hay puntos: {desercion: null, motivo}.
function desercion3Meses(datos, mes) {
  const meses = [];
  let m = mes;
  for (let i = 0; i < DESERCION_MESES; i++) { m = mesAnteriorProfe(m); meses.unshift(m); }
  let bajas = 0, vencian = 0;
  const con = [];
  meses.forEach(k => {
    const r = ((datos || {})[k] || {}).real;
    if (!r || r.vencian == null) return;
    bajas += Number(r.bajas) || 0;
    vencian += Number(r.vencian) || 0;
    con.push(k);
  });
  const out = { meses: meses, con_datos: con, bajas: bajas, vencian: vencian, desercion: null, motivo: '' };
  if (vencian < DESERCION_MIN_VENCIAN) {
    out.motivo = 'Sin puntos de deserción: entre ' + mesCortoProfe(meses[0]) + ' y ' + mesCortoProfe(meses[meses.length - 1]) + ' te vencieron ' + vencian +
      ' socios y hacen falta al menos ' + DESERCION_MIN_VENCIAN + ' para que el promedio no dependa del azar.';
    return out;
  }
  out.desercion = Math.round(bajas / vencian * 1000) / 10;
  return out;
}

function mesCortoProfe(mes) {
  return ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(String(mes).slice(5, 7)) - 1] || mes;
}

function puntajeObjetivos(m) {
  const pts = {
    activos: m.nivel != null ? OBJ_ACTIVOS_PTS[m.nivel] : null,
    // los puntos van con el promedio de 3 meses cerrados (desercion_3m); el mes suelto (desercion) solo se muestra
    desercion: puntosDesercion(m.desercion_3m !== undefined ? m.desercion_3m : m.desercion),
    tareas: m.tareas_pct != null ? puntosTareasMes(m.tareas_pct / 100) : null,
    reeval: m.reeval_pct == null ? null : m.reeval_pct >= OBJ_REEVAL_PCT ? Math.round(OBJ_REEVAL_POR_SOCIO * (m.reeval_n || 0) * 10) / 10 : 0,
    perfil: m.perfil_pct == null ? null : m.perfil_pct > OBJ_PERFIL_PCT ? OBJ_PERFIL_PTS : 0,
  };
  const total = Math.round(Object.keys(pts).reduce((a, k) => a + (pts[k] || 0), 0) * 10) / 10;
  return { puntos: pts, total: total, mensaje: MENSAJES_PUNTAJE.find(x => total >= x[0])[1] };
}

function medicionesDeProfe(deps, usuario, hoy, tareasMes) {
  const fila = deps.repo.leer('profe_estado').find(x => x.tipo !== 'sede' && mismoProfe(x.nombre, usuario.nombre));
  const liq = deps.repo.leer('profe_liq').filter(x => (x.profe_dni && x.profe_dni === usuario.dni) || (!x.profe_dni && mismoProfe(x.profe, usuario.nombre)))
    .sort((a, b) => (a.mes < b.mes ? 1 : -1));
  if (!fila && !liq.length) return null;
  const datos = fila ? leerJson(fila.datos, {}) : {};
  const mes = mesDe(hoy);
  const d = datos[mes] || {};
  const l = liq.find(x => x.mes === mes);
  const ld = l ? liqConRespuestas(leerJson(l.datos, {}), mes, respuestasViene(deps)) : {};
  const m = {
    mes: mes, desercion: d.desercion != null ? d.desercion : null, activos: d.activos != null ? d.activos : null,
    activos_mes: ld.activos_mes != null ? ld.activos_mes : null, metas: ld.metas || null, nivel: ld.nivel != null ? ld.nivel : null, nivel_txt: ld.nivel_txt || '',
    faltan_siguiente: ld.faltan_siguiente || 0, reeval_pct: d.reeval != null ? d.reeval : null,
    reeval_n: d.reeval != null && d.activos ? Math.round(d.reeval * d.activos / 100) : null, perfil_pct: d.perfil != null ? d.perfil : null,
    objetivo_pct: d.objetivo != null ? d.objetivo : null, tareas_pct: tareasMes ? tareasMes.pct : null,
  };
  const d3 = desercion3Meses(datos, mes);
  m.desercion_3m = d3.desercion;
  m.desercion_3m_info = { meses: d3.meses, bajas: d3.bajas, vencian: d3.vencian, motivo: d3.motivo, tramos: OBJ_DESERCION_TXT };
  // la evolución de la deserción (los últimos 8 meses con datos)
  const serie = Object.keys(datos).sort().filter(k => datos[k].desercion != null && datos[k].activos >= 5).slice(-8).map(k => ({ mes: k, v: datos[k].desercion }));
  return Object.assign(m, puntajeObjetivos(m), { serie: serie, datos_hasta: fila ? fila.cargada : '' });
}

// ---------- Ranking de profes (Emanuel, 16/11/2026) ----------
// Un puntaje sobre 100 que pesa sobre todo la deserción y los planes al día (que no se venzan, customizados).
// Se les muestra cuánto vale cada cosa, para que sepan dónde sumar. Sin plata. Lo ven los profes, coordinación y administración.
const RANK_PROFE_ACTIVOS = [0, 4, 7, 10];                                  // objetivo de activos: no alcanzado, 1, 2, máximo
const RANK_PROFE_REGLAS = [
  { clave: 'desercion', emoji: '🛡️', nombre: 'Deserción baja', max: 30, como: 'Promedio de los últimos 3 meses cerrados (con al menos 60 vencimientos). ' + OBJ_DESERCION_TXT },
  { clave: 'al_dia', emoji: '📅', nombre: 'Planes al día', max: 30, como: 'El % de tus socios con el plan vigente, sin vencer: 100% vale 30' },
  { clave: 'custom', emoji: '🎨', nombre: 'Planes customizados', max: 15, como: 'De los planes que renovaste en los últimos 30 días, el % que cambiaste entre 30 y 80%: 100% vale 15' },
  { clave: 'tareas', emoji: '📋', nombre: 'Tareas del mes', max: 15, como: 'El % de las tareas del mes que marcaste hechas: 100% vale 15' },
  { clave: 'activos', emoji: '👥', nombre: 'Socios activos', max: 10, como: 'Objetivo 1: 4 · objetivo 2: 7 · máximo: 10' },
];

// La misma tabla que "Cómo venís" (Emanuel, 24/11/2026: una sola tabla de puntos)
function puntosRankDesercion(d) {
  return puntosDesercion(d);
}

function rankingProfes(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!esProfe(usuario) && !tieneRol(usuario, 'coordinador') && !tieneRol(usuario, 'admin')) falla('prohibido');
  const hoy = deps.hoy(), mes = mesDe(hoy);
  const estado = deps.repo.leer('profe_estado').filter(x => x.tipo !== 'sede');
  const coord = coordinacionPorProfe(deps, '');
  const desde = sumarDiasProfe(hoy, -DIAS_REVISION_EQUIPO);
  const revis = deps.repo.leer('profe_revision').filter(r => r.fecha >= desde);
  const liq = deps.repo.leer('profe_liq').filter(x => x.mes === mes);
  const nombresTareas = deps.repo.leer('profe_tareas');
  const resp = respuestasViene(deps);
  const uno = n => Math.round(n * 10) / 10;
  const personas = usuarios.filter(u => esProfe(u) && String(u.activo) !== 'false').map(u => {
    // el nombre con el que figura en el reparto (puede diferir del de la cuenta)
    const enReparto = (nombresTareas.find(t => t.profe_dni === u.dni) || {}).profe || '';
    const fila = estado.find(x => mismoProfe(x.nombre, u.nombre) || (enReparto && mismoProfe(x.nombre, enReparto)));
    const datosProfe = fila ? leerJson(fila.datos, {}) : {};
    const d3 = fila ? desercion3Meses(datosProfe, mes) : null;
    const co = coord[enReparto] || Object.keys(coord).filter(k => mismoProfe(k, u.nombre)).map(k => coord[k])[0] || null;
    const rv = resumenRevisiones(revis.filter(r => r.profe_dni === u.dni));
    const tm = tareasMesDeDni(deps, u.dni, mes, hoy);
    const l = liq.find(x => (x.profe_dni && x.profe_dni === u.dni) || (!x.profe_dni && mismoProfe(x.profe, u.nombre)));
    const ld = l ? liqConRespuestas(leerJson(l.datos, {}), mes, resp) : {};
    const items = {
      desercion: !d3 || (d3.desercion == null && !d3.vencian) ? null
        : d3.desercion == null ? { pts: 0, valor: 'sin puntos', extra: d3.vencian + ' vencimientos en 3 meses (mínimo ' + DESERCION_MIN_VENCIAN + ')', sin_dato: true, motivo: d3.motivo }
        : { pts: puntosRankDesercion(d3.desercion), valor: String(uno(d3.desercion)).replace('.', ',') + '%',
          extra: 'promedio ' + mesCortoProfe(d3.meses[0]) + '–' + mesCortoProfe(d3.meses[d3.meses.length - 1]) + ' · ' + d3.bajas + ' de ' + d3.vencian },
      al_dia: co && co.al_dia_pct != null ? { pts: uno(30 * Number(co.al_dia_pct) / 100), valor: co.al_dia_pct + '%', extra: (co.vencidos || 0) + ' vencidos' } : null,
      custom: rv.revisados ? { pts: uno(15 * rv.en_rango / rv.revisados), valor: Math.round(100 * rv.en_rango / rv.revisados) + '%', extra: rv.en_rango + ' de ' + rv.revisados } : null,
      tareas: tm.total ? { pts: uno(15 * tm.pct / 100), valor: tm.pct + '%', extra: tm.hechas + ' de ' + tm.total } : null,
      activos: ld.nivel != null ? { pts: RANK_PROFE_ACTIVOS[Number(ld.nivel)] || 0, valor: ld.activos_mes != null ? String(ld.activos_mes) : '', extra: ld.nivel_txt || '' } : null,
    };
    const con = Object.keys(items).filter(k => items[k]);
    if (!con.length) return null;
    const total = uno(con.reduce((a, k) => a + items[k].pts, 0));
    // dónde puede sumar más: lo que más le falta para el máximo
    const falta = RANK_PROFE_REGLAS.filter(r => !(items[r.clave] && items[r.clave].sin_dato)).map(r => ({ clave: r.clave, nombre: r.nombre, faltan: uno(r.max - (items[r.clave] ? items[r.clave].pts : 0)) }))
      .sort((a, b) => b.faltan - a.faltan)[0];
    return { dni: u.dni, nombre: u.nombre, sede: u.sede, total: total, items: items, donde_sumar: falta && falta.faltan > 0 ? falta : null };
  }).filter(Boolean).sort((a, b) => b.total - a.total || String(a.nombre).localeCompare(String(b.nombre)));
  personas.forEach((p, i) => { p.puesto = i + 1; });
  return { mes: mes, hoy: hoy, mi_dni: usuario.dni, reglas: RANK_PROFE_REGLAS, personas: personas,
    promedio: personas.length ? uno(personas.reduce((a, p) => a + p.total, 0) / personas.length) : null };
}

// ---------- Planilla de socios del profe (reemplaza la pestaña "Planilla 2026", Emanuel 16/11/2026) ----------
// La PC arma una fila por socio cada mañana (profe_planilla, se reemplaza entera). Lo que se cambia desde la app va a
// profe_planilla_edit, que la PC lee y nunca pisa. Sin plata: ni precios ni comisiones.
const CONDICIONES_PLANILLA = ['ACTIVO', 'BAJA', 'DERIVADO', 'VACACIONES', 'LIBERADO', 'ONLINE'];
const CAMPOS_PLANILLA = ['condicion', 'observaciones', 'profe_dni'];
const MOV_MES_PLANILLA = ['renovo', 'por_vencer', 'no_renovo', 'nuevo', 'baja', '—', ''];
const CUPO_SEDE_PLANILLA = { bolson: 110, puelo: 125, bariloche: 100 };
const OBS_PLANILLA_MAX = 300;
// Vacaciones (Emanuel, 24/11/2026): para que no cuenten como baja, las carga recepción (o coordinación / admin) hasta 7 días
// corridos después del vencimiento (la ventana de baja), con fecha de vuelta y de 60 días como máximo desde el vencimiento. Si el socio no renueva a la fecha de
// vuelta + 7 días, la PC lo cuenta como baja del mes en que se fue (pulso_planilla.py).
const DIAS_VACACIONES_MAX = 60;
const DIAS_BAJA_PLANILLA = 7;          // vencido hace más de 7 días sin renovar → BAJA (la PC); también el plazo para cargar vacaciones

// '' si se pueden cargar las vacaciones; si no, el código de error con el motivo (la pantalla lo muestra)
function motivoVacacionesInvalidas(usuario, fila, hasta, hoy) {
  if (!(tieneRol(usuario, 'recepcion') || tieneRol(usuario, 'coordinador') || tieneRol(usuario, 'admin'))) return 'vac_solo_recepcion';
  if (!fechaIsoValida(hasta)) return 'vac_sin_vuelta';
  if (hasta < hoy) return 'datos_invalidos';
  // cambiar la fecha de vuelta de unas vacaciones que ya se habían cargado a tiempo (por recepción) sigue valiendo
  const previa = fila.condicion_manual;
  if (!fechaIsoValida(fila.vence)) return 'vac_vencida';
  const plazo = sumarDiasProfe(fila.vence, DIAS_BAJA_PLANILLA);
  const yaCargada = previa && previa.valor === 'VACACIONES' && previa.quien !== 'planilla vieja' && fechaLocalDe(previa.ts) <= plazo;
  if (hoy > plazo && !yaCargada) return 'vac_vencida';
  if (hasta > sumarDiasProfe(fila.vence, DIAS_VACACIONES_MAX)) return 'vac_larga';
  return '';
}
const CONTACTOS_FICHA = 5;
const COLS_PLANILLA_PC = ['socio_id', 'sede', 'profe_dni', 'profe_nombre', 'nombre', 'condicion_auto', 'vence', 'plan_meses', 'plan_tipo',
  'plan_fecha', 'plan_proximo', 'plan_rutinas', 'plan_pct', 'plan_estado', 'ultima_eval', 'perfil', 'ultima_visita',
  'contacto_fecha', 'contacto_quien', 'contacto_canal', 'contacto_resultado', 'contacto_nota', 'contactos_n',
  'meses', 'mov_mes', 'observaciones', 'profe_move', 'origen', 'nombre_planilla'];   // nombre_planilla: solo si difiere del de MOVE

function fechaOVacia(s) { return s === '' || fechaIsoValida(s); }

function cargarProfePlanilla(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas)) falla('datos_invalidos');
  const cargada = texto(req.hoy) || deps.hoy();
  const filas = req.filas.map(x => {
    const o = {};
    COLS_PLANILLA_PC.forEach(c => { o[c] = texto(x && x[c]); });
    o.profe_dni = normalizarDni(x && x.profe_dni);
    o.condicion_auto = o.condicion_auto.toUpperCase();
    const m = x && x.meses;
    o.meses = m && typeof m === 'object' ? JSON.stringify(m) : (o.meses || '{}');
    o.observaciones = o.observaciones.slice(0, OBS_PLANILLA_MAX);
    o.cargada = cargada;
    return o;
  });
  const vistos = {};
  const ok = filas.every(x => {
    if (!x.socio_id || vistos[x.socio_id] || SEDES.indexOf(x.sede) < 0 || CONDICIONES_PLANILLA.indexOf(x.condicion_auto) < 0) return false;
    vistos[x.socio_id] = true;
    const m = leerJson(x.meses, null);
    return m && typeof m === 'object' && !Array.isArray(m) && x.meses.length < 2000 && MOV_MES_PLANILLA.indexOf(x.mov_mes) >= 0 &&
      ['vence', 'plan_fecha', 'plan_proximo', 'ultima_eval', 'ultima_visita', 'contacto_fecha'].every(c => fechaOVacia(x[c]));
  });
  if (!ok) falla('datos_invalidos');
  deps.repo.escribir('profe_planilla', filas);
  // Primera carga: las condiciones VACACIONES y DERIVADO de la planilla vieja entran como edición inicial, una sola vez por socio
  let iniciales = 0;
  if (Array.isArray(req.ediciones) && req.ediciones.length) {
    const edits = deps.repo.leer('profe_planilla_edit');
    const yaTiene = {};
    edits.forEach(e => { yaTiene[e.socio_id + '|' + e.campo] = true; });
    const ts = new Date(deps.ahora()).toISOString();
    req.ediciones.forEach(x => {
      const e = { socio_id: texto(x && x.socio_id), campo: texto(x && x.campo) || 'condicion', valor: texto(x && x.valor),
        hasta: texto(x && x.hasta), vence_al_editar: texto(x && x.vence_al_editar), ts: texto(x && x.ts) || ts, dni: 'planilla' };
      if (!vistos[e.socio_id] || yaTiene[e.socio_id + '|' + e.campo]) return;
      if (e.campo === 'condicion' && CONDICIONES_PLANILLA.indexOf(e.valor) < 0) return;
      if (e.campo === 'observaciones') e.valor = e.valor.slice(0, OBS_PLANILLA_MAX);
      else if (e.campo !== 'condicion') return;
      if (!fechaOVacia(e.hasta) || !fechaOVacia(e.vence_al_editar)) return;
      yaTiene[e.socio_id + '|' + e.campo] = true;
      edits.push(e);
      iniciales++;
    });
    if (iniciales) deps.repo.escribir('profe_planilla_edit', edits);
  }
  const vueltas = registrarVueltasVacaciones(filas, deps, texto(req.hoy) || deps.hoy());
  return { filas: filas.length, ediciones_iniciales: iniciales, vueltas_vacaciones: vueltas };
}

// Socios que volvieron antes de la fecha anotada (escanearon el QR estando de vacaciones): hay que volver a agendarles el plan.
// Vale para las vacaciones cargadas en la planilla y para las que marcó el profe.
function volvieronDeVacaciones(deps, tareas, hoy) {
  const eds = ultimasEdicionesPlanilla(deps.repo.leer('profe_planilla_edit'));
  const marcadas = {};
  tareas.forEach(t => { if (t.estado === 'vacaciones' && t.hecha_en) marcadas[t.socio_id] = fechaArgentina(t.hecha_en); });
  return deps.repo.leer('profe_planilla').filter(f => {
    const visita = String(f.ultima_visita || '');
    return (marcadas[f.socio_id] && visita > marcadas[f.socio_id] && visita <= hoy) || !!volvioDeVacaciones(f, eds[f.socio_id] && eds[f.socio_id].condicion, hoy);
  }).map(f => String(f.socio_id));
}

function profePlanillaEdiciones(req, deps) {
  exigirClave(req, deps);
  const hoy = deps.hoy();
  // socios que un profe marcó «de vacaciones» y todavía no volvieron: la PC no les reserva lugar en el cupo del día
  const tareas = deps.repo.leer('profe_tareas');
  const volvieron = volvieronDeVacaciones(deps, tareas, hoy);
  const vac = tareas.filter(t => t.estado === 'vacaciones' && String(t.vuelve || '') > hoy && volvieron.indexOf(String(t.socio_id)) < 0)
    .map(t => ({ socio_id: t.socio_id, vuelve: t.vuelve }));
  // «lo cambia el profe», anotado por recepción en el último mes: la PC lo pone primero
  const desde = sumarDiasProfe(hoy, -30);
  const cambios = deps.repo.leer('registro').filter(r => r.resultado === 'LO CAMBIA EL PROFE' && fechaArgentina(r.ts) >= desde)
    .map(r => ({ socio_id: r.socio_id, ts: r.ts }));
  return Object.assign({ filas: deps.repo.leer('profe_planilla_edit'), vacaciones_profe: vac, volvieron: volvieron, cambios_pedidos: cambios, no_renueva: noRenuevan(deps.repo.leer('registro'), hoy) }, planExtraParaPc(deps, hoy));
}

// Quién le dijo a recepción que no renueva o que se da de baja (Emanuel, 30/12/2026): la PC no le pide el plan.
// Manda lo último que dijo: si después pagó, reservó o dijo que renueva, vuelve a ser un socio normal.
// «Baja» vale en cualquier tarea; precio, horarios, salud o pausa, solo cuando la pregunta era por la renovación.
const SIGUE_EN_EL_CLUB = ['PAGÓ', 'PAGA', 'RESERVA', 'VOLVIÓ', 'VUELVE', 'VACACIONES'];
const TAREA_DE_RENOVAR = /^(Le vence el plan|Vence|Vencieron)/;
function noRenuevan(registro, hoy) {
  const desde = sumarDiasProfe(hoy, -90);
  const ultima = {};
  registro.filter(r => fechaArgentina(r.ts) >= desde).forEach(r => {
    const id = idDeSocio(r.socio_id);
    const no = r.resultado === 'BAJA' || (['PRECIO', 'HORARIOS', 'SALUD', 'PAUSA'].indexOf(r.resultado) >= 0 && TAREA_DE_RENOVAR.test(String(r.tipo)));
    if (!id || (!no && SIGUE_EN_EL_CLUB.indexOf(r.resultado) < 0)) return;
    if (!ultima[id] || String(r.ts) >= String(ultima[id].ts)) ultima[id] = { socio_id: id, ts: r.ts, no: no };
  });
  return Object.keys(ultima).filter(id => ultima[id].no).map(id => ({ socio_id: id, ts: ultima[id].ts }));
}

// La última edición de cada campo, por socio (la hoja se lee en orden de llegada; a igual orden manda el ts más nuevo)
function ultimasEdicionesPlanilla(edits) {
  const out = {};
  edits.forEach(e => {
    const k = e.socio_id;
    const o = out[k] = out[k] || {};
    if (!o[e.campo] || String(e.ts) >= String(o[e.campo].ts)) o[e.campo] = e;
  });
  return out;
}

// Volvió de vacaciones (Emanuel, 22/12/2026): si estaba de vacaciones y escaneó el QR después de empezarlas, pasa a ACTIVO solo.
// Las vacaciones empiezan el día 'desde' que cargó recepción (si no, el día en que se cargaron).
function inicioVacaciones(edicion) {
  const carga = fechaLocalDe(edicion.ts);
  return fechaIsoValida(edicion.desde) ? edicion.desde : carga;
}

function volvioDeVacaciones(fila, edicion, hoy) {
  if (!edicion || edicion.valor !== 'VACACIONES') return '';
  const visita = String(fila.ultima_visita || ''), desde = inicioVacaciones(edicion);
  return fechaIsoValida(visita) && desde && visita > desde && visita <= hoy ? visita : '';
}

// Lo que recepción marca en una tarjeta pasa solo a la condición de la planilla (Emanuel, 29/12/2026), para no cargarlo dos veces.
// «Vacaciones» (con las mismas reglas que en la planilla) · «Baja», solo si el plan ya venció · «Volvió», saca las vacaciones o la baja puestas a mano.
// Devuelve el aviso para dejar en la nota cuando no se pudo pasar; '' si no hay nada que decir.
const MOTIVO_NO_PASO = { vac_vencida: 'venció hace más de 7 días', vac_larga: 'son más de 60 días desde el vencimiento', datos_invalidos: 'la fecha de vuelta no sirve' };
function planillaDesdeTarjeta(deps, usuario, socio, marca) {
  const res = marca.resultado;
  if (!socio || (res !== 'BAJA' && SIGUE_EN_EL_CLUB.indexOf(res) < 0)) return '';
  const fila = (deps.repo.buscar('profe_planilla', 'socio_id', socio)[0] || {}).fila;
  if (!fila) return '';
  const edicion = (ultimasEdicionesPlanilla(deps.repo.buscar('profe_planilla_edit', 'socio_id', socio).map(x => x.fila))[socio] || {}).condicion;
  const hoy = deps.hoy();
  const actual = condicionEfectiva(fila, edicion, hoy).condicion;
  const bajaAnotada = !!edicion && edicion.valor === 'BAJA' && fechaIsoValida(edicion.desde) && edicion.desde > hoy;
  const poner = (valor, hasta, desde) => deps.repo.agregar('profe_planilla_edit', { socio_id: socio, campo: 'condicion', valor: valor, hasta: hasta || '',
    vence_al_editar: fila.vence || '', ts: new Date(deps.ahora()).toISOString(), dni: usuario.dni, desde: desde || '' });
  if (res === 'VACACIONES') {
    const previa = edicion && { valor: edicion.valor, ts: edicion.ts, quien: edicion.dni === 'planilla' ? 'planilla vieja' : '' };
    const motivo = motivoVacacionesInvalidas(usuario, Object.assign({}, fila, { condicion_manual: previa }), marca.fecha, hoy);
    if (motivo) return '⚠ No pasó a la planilla: ' + (MOTIVO_NO_PASO[motivo] || motivo);
    poner('VACACIONES', marca.fecha, actual === 'VACACIONES' && edicion && fechaIsoValida(edicion.desde) ? edicion.desde : hoy);
  } else if (res === 'BAJA') {
    if (actual === 'BAJA' || actual === 'LIBERADO') return '';
    if (!fechaIsoValida(fila.vence)) return '⚠ No pasó a la planilla: no figura cuándo vence';
    if (fila.vence < hoy) { poner('BAJA'); return ''; }
    // todavía tiene plan pago: queda anotada y la planilla la muestra cuando venza, salvo que renueve (31/12/2026)
    const desde = sumarDiasProfe(fila.vence, 1);
    poner('BAJA', '', desde);
    return 'En la planilla pasa a baja el ' + desde.slice(8, 10) + '/' + desde.slice(5, 7) + ', cuando venza';
  } else if (res === 'VOLVIÓ' ? edicion && edicion.dni !== 'planilla' && (edicion.valor === 'VACACIONES' || edicion.valor === 'BAJA') : bajaAnotada) {
    poner('');      // vuelve a la condición automática
  }
  return '';
}

// Por única vez, desde la PC (Emanuel, 29/12/2026): las vacaciones marcadas en tarjetas antes de que pasaran solas. Solo las que siguen vigentes:
// la última marca del socio es «Vacaciones», vuelve después de hoy, no escaneó el QR desde entonces y nadie cambió la condición después.
// Sin «aplicar» solo dice cuáles son.
function planillaVacacionesDeTarjetas(req, deps) {
  exigirClave(req, deps);
  const hoy = deps.hoy();
  const ultima = {};
  deps.repo.leer('registro').forEach(r => {
    const socio = idDeSocio(r.socio_id);
    if (!socio || ['VACACIONES', 'VOLVIÓ', 'RESERVA'].indexOf(r.resultado) < 0) return;
    if (!ultima[socio] || String(r.ts) >= String(ultima[socio].ts)) ultima[socio] = r;
  });
  const filas = {};
  deps.repo.leer('profe_planilla').forEach(f => { filas[f.socio_id] = f; });
  const eds = ultimasEdicionesPlanilla(deps.repo.leer('profe_planilla_edit'));
  const socios = [];
  Object.keys(ultima).forEach(socio => {
    const r = ultima[socio], fila = filas[socio], e = eds[socio] && eds[socio].condicion;
    const vuelve = texto(r.fecha_resultado), marcado = fechaLocalDe(r.ts);
    if (r.resultado !== 'VACACIONES' || !fila || !fechaIsoValida(vuelve) || vuelve <= hoy || String(fila.ultima_visita || '') > marcado) return;
    if (e && e.dni !== 'planilla' && String(e.ts) >= String(r.ts)) return;
    if (condicionEfectiva(fila, e, hoy).condicion === 'VACACIONES') return;
    // las reglas se miran como el día en que se marcó
    if (motivoVacacionesInvalidas({ roles: 'recepcion' }, fila, vuelve, marcado)) return;
    socios.push(socio);
    if (req.aplicar === true) deps.repo.agregar('profe_planilla_edit', { socio_id: socio, campo: 'condicion', valor: 'VACACIONES', hasta: vuelve,
      vence_al_editar: fila.vence || '', ts: new Date(deps.ahora()).toISOString(), dni: r.dni, desde: marcado });
  });
  return { socios: socios.sort() };
}

// Regla de la condición (la misma en el servidor y en la pantalla): manda la edición mientras siga vigente.
// Con 'hasta', hasta ese día inclusive; sin 'hasta', mientras MOVE no cambie el vencimiento que había al editarla.
// Unas vacaciones cargadas para más adelante ('desde' futuro) todavía no mandan.
function condicionEfectiva(fila, edicion, hoy) {
  if (edicion && edicion.valor) {
    const vigente = edicion.hasta ? hoy <= edicion.hasta : String(edicion.vence_al_editar || '') === String(fila.vence || '');
    const empezo = !((edicion.valor === 'VACACIONES' || edicion.valor === 'BAJA') && fechaIsoValida(edicion.desde) && edicion.desde > hoy);
    if (vigente && empezo) {
      const volvio = volvioDeVacaciones(fila, edicion, hoy);
      if (volvio) return { condicion: 'ACTIVO', manual: false, volvio: volvio };
      return { condicion: edicion.valor, manual: true };
    }
  }
  return { condicion: fila.condicion_auto, manual: false };
}

// Días de vacaciones libres (Emanuel, 22/12/2026, para siempre): 15 con plan de 1 o 2 meses (por año calendario) y 15 con el
// pack de 3 meses (dentro de esos 3 meses: del inicio del pack a su vencimiento).
const VAC_DIAS_ANIO = 15;
function cupoVacaciones(planMeses) {
  const m = parseInt(planMeses, 10);
  if (!(m >= 1)) return null;
  return VAC_DIAS_ANIO;
}

const diasVac = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
function restarMeses(iso, m) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCMonth(d.getUTCMonth() - m);
  return d.toISOString().slice(0, 10);
}

// Los viajes de vacaciones del socio y cuántos días usó. Cada tramo corrido de ediciones VACACIONES es un solo viaje: va de 'desde' a la vuelta
// (la fecha cargada, que es estimada, o antes si escaneó el QR). Las vacaciones de la planilla vieja no tienen fecha real y no se cuentan.
// Plan de 3 meses o más: se cuentan los días que caen dentro del pack vigente. Plan de 1 o 2 meses: los del año.
function resumenVacaciones(fila, ediciones, vueltas, hoy) {
  const anio = hoy.slice(0, 4);
  const edits = (ediciones || []).filter(e => e.campo === 'condicion').sort((a, b) => (String(a.ts) < String(b.ts) ? -1 : 1));
  const tramos = [];
  let abierto = null;
  edits.forEach(e => {
    if (e.valor === 'VACACIONES' && e.dni !== 'planilla' && fechaIsoValida(e.hasta)) {
      if (abierto) { abierto.hasta = e.hasta; if (fechaIsoValida(e.desde)) abierto.desde = e.desde; }
      else { abierto = { desde: inicioVacaciones(e), hasta: e.hasta, ts: e.ts }; tramos.push(abierto); }
    } else if (abierto) { abierto.corte = fechaLocalDe(e.ts); abierto = null; }
  });
  const meses = parseInt(fila.plan_meses, 10);
  const pack = meses >= 3 && fechaIsoValida(fila.vence);
  const ventana = pack ? { desde: restarMeses(fila.vence, meses), hasta: fila.vence, pack: true } : { desde: anio + '-01-01', hasta: anio + '-12-31', pack: false };
  let usados = 0;
  const lista = tramos.map(t => {
    const vuelta = (vueltas || []).filter(x => String(x.ts) >= String(t.ts) && fechaIsoValida(x.hasta) && x.hasta > t.desde).map(x => x.hasta).sort()[0] || '';
    const fin = [t.hasta, t.corte, vuelta].filter(Boolean).sort()[0];
    const contado = hoy < fin ? hoy : fin;                       // en curso: hasta hoy
    const dias = Math.max(0, diasVac(t.desde, contado));
    const dentro = Math.max(0, diasVac(t.desde > ventana.desde ? t.desde : ventana.desde, contado < ventana.hasta ? contado : ventana.hasta));
    usados += dentro;
    const estado = t.desde > hoy ? 'proxima' : hoy < fin ? 'en_curso' : 'termino';
    return { desde: t.desde, hasta: t.hasta, vuelta: vuelta && vuelta <= t.hasta ? vuelta : '', dias: dias, estado: estado };
  });
  const cupo = cupoVacaciones(fila.plan_meses);
  return { anio: anio, ventana: ventana, usados: usados, cupo: cupo, quedan: cupo == null ? null : Math.max(0, cupo - usados), excedido: cupo != null && usados > cupo,
    tramos: lista.slice(-6).reverse() };
}

// La PC sube la planilla cada mañana: a quien estaba de vacaciones y ya escaneó el QR se le deja anotado el día de la vuelta
function registrarVueltasVacaciones(filas, deps, hoy) {
  const eds = ultimasEdicionesPlanilla(deps.repo.leer('profe_planilla_edit'));
  const avisos = deps.repo.leer('aviso_condicion');
  const ts = new Date(deps.ahora()).toISOString();
  let n = 0;
  filas.forEach(f => {
    const e = eds[f.socio_id] && eds[f.socio_id].condicion;
    const volvio = volvioDeVacaciones(f, e, hoy);
    if (!volvio) return;
    if (avisos.some(a => a.socio_id === f.socio_id && a.respuesta === 'volvio_vacaciones' && String(a.ts) >= String(e.ts))) return;
    deps.repo.agregar('aviso_condicion', { id: 'ac-vuelta-' + f.socio_id + '-' + ts, socio_id: f.socio_id, sede: f.sede, profe_dni: f.profe_dni, vence: '',
      respuesta: 'volvio_vacaciones', hasta: volvio, nota: 'Escaneó el QR', dni: '', nombre: 'Pulso (QR)', ts: ts, kine: '' });
    n++;
  });
  return n;
}

function fechaLocalDe(ts) {
  const t = Date.parse(ts);
  return isNaN(t) ? '' : new Date(t - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function vistaFilaPlanilla(f, ed, hoy, nombres, contactos) {
  const e = ed || {};
  const cond = condicionEfectiva(f, e.condicion, hoy);
  const v = {};
  COLS_PLANILLA_PC.forEach(c => { v[c] = f[c] == null ? '' : String(f[c]); });
  v.cargada = f.cargada || '';
  v.meses = leerJson(f.meses, {}) || {};
  v.condicion = cond.condicion;
  v.volvio_vac = cond.volvio || '';
  v.condicion_manual = cond.manual ? { valor: e.condicion.valor, hasta: e.condicion.hasta || '', desde: e.condicion.desde || '', ts: e.condicion.ts,
    quien: e.condicion.dni === 'planilla' ? 'planilla vieja' : (nombres[e.condicion.dni] || e.condicion.dni) } : null;
  if (e.observaciones) { v.observaciones = e.observaciones.valor; v.obs_editada = { ts: e.observaciones.ts, quien: nombres[e.observaciones.dni] || e.observaciones.dni }; }
  if (e.profe_dni && e.profe_dni.valor) { v.profe_dni = e.profe_dni.valor; v.profe_nombre = nombres[e.profe_dni.valor] || v.profe_nombre;
    if (v.profe_move && mismoProfe(v.profe_move, v.profe_nombre)) v.profe_move = '';   // ya coincide con MOVE
  }
  v.contactos = contactos || [];
  // lo de hoy de recepción todavía no lo tiene la PC: el último contacto se completa en vivo
  const ult = v.contactos[0];
  if (ult && ult.fecha > (v.contacto_fecha || '')) {
    v.contacto_fecha = ult.fecha; v.contacto_quien = ult.quien; v.contacto_canal = ult.canal; v.contacto_resultado = ult.resultado; v.contacto_nota = ult.nota;
  }
  return v;
}

function puedeEditarPlanilla(u, fila, campo) {
  if (tieneRol(u, 'admin')) return true;
  if (tieneRol(u, 'coordinador') && u.sede === fila.sede) return true;
  if (campo === 'profe_dni') return false;
  if (tieneRol(u, 'recepcion') && u.sede === fila.sede) return true;
  return esProfe(u) && fila.profe_dni === u.dni;
}

// Es del equipo quien en la planilla figura con el nombre y apellido de un usuario activo de la app, en cualquier orden.
function detectorStaff(usuarios) {
  const palabras = n => normNombre(n).split(' ').filter(Boolean);
  const equipo = usuarios.filter(u => esVerdad(u.activo)).map(u => palabras(u.nombre)).filter(p => p.length >= 2);
  return nombre => { const s = palabras(nombre); return equipo.some(p => p.every(x => s.indexOf(x) >= 0)); };
}

// Las filas con la condición ya resuelta (y el dueño, si coordinación lo cambió)
function filasPlanilla(deps, hoy, usuarios, socios) {
  const nombres = {};
  usuarios.forEach(u => { nombres[u.dni] = u.nombre; });
  const todasEdits = deps.repo.leer('profe_planilla_edit');
  const eds = ultimasEdicionesPlanilla(todasEdits);
  const editsDe = {};
  todasEdits.forEach(e => { (editsDe[e.socio_id] = editsDe[e.socio_id] || []).push(e); });
  const filas = deps.repo.leer('profe_planilla').filter(f => !socios || socios[f.socio_id]);
  const ids = {};
  filas.forEach(f => { ids[f.socio_id] = []; });
  // lo que se respondió en el aviso "¿Cómo viene?" (Avisos.js), para la ficha y para saber si el aviso sigue
  const avisos = {};
  deps.repo.leer('aviso_condicion').forEach(a => { if (ids[a.socio_id]) (avisos[a.socio_id] = avisos[a.socio_id] || []).push(a); });
  deps.repo.leer('registro').forEach(r => {
    if (ids[r.socio_id]) ids[r.socio_id].push({ fecha: fechaLocalDe(r.ts), ts: r.ts, quien: nombres[r.dni] || '', canal: r.canal, resultado: r.resultado, nota: texto(r.detalle).slice(0, 200), tipo: r.tipo });
  });
  const extras = planExtraPorSocio(deps, ids, nombres);
  const esStaff = detectorStaff(usuarios);
  return filas.map(f => {
    const c = ids[f.socio_id].sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, CONTACTOS_FICHA).map(x => ({ fecha: x.fecha, quien: x.quien, canal: x.canal, resultado: x.resultado, nota: x.nota, tipo: x.tipo }));
    const v = vistaFilaPlanilla(f, eds[f.socio_id], hoy, nombres, c);
    v.aviso_hist = historialAviso(avisos[f.socio_id], nombres).slice(0, AVISO_HISTORIAL_FICHA);
    v.plan_extra_hist = (extras[f.socio_id] || []).slice(0, 5);
    v.vacaciones = resumenVacaciones(f, editsDe[f.socio_id], (avisos[f.socio_id] || []).filter(a => a.respuesta === 'volvio_vacaciones'), hoy);
    v.staff = esStaff(v.nombre);
    v.plan_hecho_por = planHechoPor(extras[f.socio_id], v.profe_dni, hoy);
    return v;
  });
}

// profe → sus socios. recepción → su sede; coordinador y admin → la sede que pidan o todas (coordinador desde el 04/12)
// (antes: coordinador y recepción → su sede todos los profes y kinesiólogos, Emanuel 17/11). Se puede pedir un profe.
function profePlanilla(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const hoy = deps.hoy();
  const coordina = tieneRol(usuario, 'admin') || tieneRol(usuario, 'coordinador') || (tieneRol(usuario, 'recepcion') && !!usuario.sede);
  if (!coordina && !esProfe(usuario)) falla('prohibido');
  const comoEquipo = coordina && !req.mio;
  let sede = '';
  if (comoEquipo) {
    sede = veTodasLasSedes(usuario, deps) ? texto(req.sede) : usuario.sede;   // cada sede ve lo suyo (Emanuel 28/12)
    if (sede && SEDES.indexOf(sede) < 0) falla('datos_invalidos');
  }
  const profeDni = comoEquipo ? normalizarDni(req.profe_dni) : usuario.dni;
  const todas = filasPlanilla(deps, hoy, usuarios);
  const atiendeOnline = mismoProfe(usuario.nombre, ONLINE_RECEPCION) || coberturasRecepcion(usuarios, recepcionCubierta(deps))
    .some(c => mismoProfe(c.titular.nombre, ONLINE_RECEPCION) && c.desde <= deps.hoy() && deps.hoy() <= c.hasta && Object.keys(c.dias).some(d => c.dias[d].dni === usuario.dni));
  const online = f => atiendeOnline && f.condicion === 'ONLINE';      // lo online de todas las sedes lo atiende una sola persona
  const deSede = comoEquipo ? todas.filter(f => !sede || f.sede === sede || online(f)) : todas;
  const filas = deSede.filter(f => !profeDni || f.profe_dni === profeDni)
    .map(f => Object.assign(f, { editable: puedeEditarPlanilla(usuario, f, 'condicion'), puede_profe: puedeEditarPlanilla(usuario, f, 'profe_dni'),
      aparte: !!(comoEquipo && sede && f.sede !== sede) }));      // lo online de otras sedes va en su propio bloque «MOVE Online» (30/12/2026)
  // los profes que aparecen (para el selector de coordinación)
  const profes = {};
  if (comoEquipo) deSede.forEach(f => { const k = f.profe_dni || ''; (profes[k] = profes[k] || { dni: k, nombre: f.profe_nombre || 'Sin profe', sede: f.sede, socios: 0 }).socios++; });
  const equipo = comoEquipo ? profesDelEquipo(usuarios).filter(p => !sede || p.sede === sede) : [];
  const cupoDe = s => CUPO_SEDE_PLANILLA[s] || null;
  return { hoy: hoy, ve_todas: veTodasLasSedes(usuario, deps), modo: comoEquipo ? 'equipo' : 'mio', sede: sede, profe_dni: profeDni,
    avisos: (lista => (comoEquipo && tieneRol(usuario, 'recepcion') ? avisosDeMiTurno(lista, usuario, usuarios, deps) : lista))(
      listarAvisosCondicion(filas, hoy, deps.avisoDesde || AVISO_CONDICION_DESDE, comoEquipo ? 'recepcion' : 'profe')),
    cupo: comoEquipo ? (sede ? cupoDe(sede) : null) : cupoDe(usuario.sede), cupos: CUPO_SEDE_PLANILLA,
    profes: Object.keys(profes).map(k => profes[k]).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre))),
    equipo: equipo, cargada: (deps.repo.leer('profe_planilla')[0] || {}).cargada || '', filas: filas };
}

const TAREAS_DE_PAGO = /^(Le vence|Se le venc|Venci|Pagó y no|Encuesta de baja|Socio antiguo)/;

function profePlanillaEditar(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  const hoy = deps.hoy();
  const socio = texto(req.socio_id), campo = texto(req.campo);
  let valor = texto(req.valor);
  const hasta = texto(req.hasta);
  let desde = '';
  if (!socio || CAMPOS_PLANILLA.indexOf(campo) < 0) falla('datos_invalidos');
  const fila = filasPlanilla(deps, hoy, usuarios, { [socio]: true })[0];
  if (!fila) falla('no_existe');
  if (!puedeEditarPlanilla(usuario, fila, campo)) falla('prohibido');
  if (campo === 'condicion') {
    valor = valor.toUpperCase();
    // vacío: vuelve a la condición automática
    if (valor && CONDICIONES_PLANILLA.indexOf(valor) < 0) falla('datos_invalidos');
    if (valor === 'VACACIONES') {
      const motivo = motivoVacacionesInvalidas(usuario, fila, hasta, hoy);
      if (motivo) falla(motivo);
      // desde cuándo (hasta es estimado: si escanea el QR antes, la vuelta es ese día)
      desde = texto(req.desde) || hoy;
      if (!fechaIsoValida(desde) || desde > hasta || desde < sumarDiasProfe(hoy, -30)) falla('datos_invalidos');
    } else if (valor === 'LIBERADO') {
      if (hasta && (!fechaIsoValida(hasta) || hasta < hoy || hasta > sumarDiasProfe(hoy, 800))) falla('datos_invalidos');
    } else if (hasta) falla('datos_invalidos');
  } else if (campo === 'observaciones') {
    if (valor.length > OBS_PLANILLA_MAX || hasta) falla('datos_invalidos');
  } else {
    valor = normalizarDni(valor);
    const p = usuarios.find(u => u.dni === valor && esVerdad(u.activo) && esProfe(u));
    if (!p || hasta) falla('datos_invalidos');
    if (!tieneRol(usuario, 'admin') && p.sede !== usuario.sede) falla('prohibido');
  }
  deps.repo.agregar('profe_planilla_edit', { socio_id: socio, campo: campo, valor: valor, hasta: campo === 'condicion' ? hasta : '',
    vence_al_editar: fila.vence || '', ts: new Date(deps.ahora()).toISOString(), dni: usuario.dni, desde: desde });
  // a un liberado no se le pide que pague ni que renueve: lo pendiente de eso se retira
  if (campo === 'condicion' && valor === 'LIBERADO') {
    const tareas = deps.repo.leer('tareas');
    let cambio = false;
    tareas.forEach(t => { if (String(t.socio_id).replace(/^(antiguo|baja)-/, '') === socio && t.estado === 'pendiente' && TAREAS_DE_PAGO.test(t.tipo)) { t.estado = 'cerrada'; cambio = true; } });
    if (cambio) deps.repo.escribir('tareas', tareas);
  }
  const nueva = filasPlanilla(deps, hoy, usuarios, { [socio]: true })[0];
  return { fila: Object.assign(nueva, { editable: puedeEditarPlanilla(usuario, nueva, 'condicion'), puede_profe: puedeEditarPlanilla(usuario, nueva, 'profe_dni') }) };
}
