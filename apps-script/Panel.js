// PulsoMOVE · Panel de control (Emanuel, 30/11/2026): de un vistazo, quién hizo los planes, las correcciones y las tareas,
// y a qué hora abrió la app y cuánto la usó. Cada persona va entera, tenga socios en la sede que tenga.
// Lo ve quien ya puede ver la actividad (veUso): admin, y coordinación que no atiende recepción.

const DIAS_PANEL = 7;

// Se registran las horas de todo el equipo: se paga una hora para trabajar en la app y hay que saber si entraron. El contador
// advirtió el riesgo con quienes facturan; Emanuel decidió registrar igual (30/11/2026). El admin puede apagarlo por persona.
function registraHoras(usuario, deps) {
  const f = deps.repo.leer('uso_config').find(x => x.dni === usuario.dni);
  return f ? esVerdad(f.registra) : esProfe(usuario) || tieneRol(usuario, 'recepcion');
}

function panelRegistro(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!tieneRol(usuario, 'admin')) falla('prohibido');
  const quien = usuarios.find(u => u.dni === normalizarDni(req.dni));
  if (!quien) falla('no_existe');
  const filas = deps.repo.leer('uso_config').filter(x => x.dni !== quien.dni);
  filas.push({ dni: quien.dni, registra: req.registra ? 'true' : 'false', en: new Date(deps.ahora()).toISOString(), por_dni: usuario.dni });
  deps.repo.escribir('uso_config', filas);
  return { dni: quien.dni, registra: !!req.registra };
}

function esKine(dni, liqpro) {
  return liqpro.some(r => r.dni === dni && r.tipo === 'persona' && leerJson(r.datos, {}).tipo === 'kine');
}

// Quién hizo qué hoy: 'todo', 'algunos', 'ninguno' o 'nada' (no tenía nada para hoy)
function estadoDelDia(hechas, pendientes) {
  if (!pendientes) return hechas ? 'todo' : 'nada';
  return hechas ? 'algunos' : 'ninguno';
}

function panelControl(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!veUso(usuario)) falla('prohibido');
  const hoy = deps.hoy();
  const dias = [];
  for (let i = DIAS_PANEL - 1; i >= 0; i--) dias.push(sumarDiasProfe(hoy, -i));
  const leer = h => deps.repo.leer(h);
  const planes = leer('profe_tareas'), auditoria = leer('profe_auditoria'), tareas = leer('tareas'), registro = leer('registro');
  const uso = leer('uso'), liqpro = leer('liqpro'), ausencias = leer('profe_ausencias'), pendientes = leer('socio_pendientes');
  const coord = coordinacionPorProfe(deps, '');
  const dia = ts => (ts ? fechaArgentina(ts) : '');

  const personas = usuarios.filter(u => esVerdad(u.activo) && (esProfe(u) || tieneRol(u, 'recepcion')) && (veTodasLasSedes(usuario, deps) || u.sede === usuario.sede)).map(u => {
    const p = {
      dni: u.dni, nombre: u.nombre, sede: u.sede, turno: u.turno,
      rol: esProfe(u) ? (esKine(u.dni, liqpro) ? 'kine' : 'profe') : 'recepcion',
      registra: registraHoras(u, deps), planes: null, move: null, correcciones: null, tareas_mes: null, pedidos_socios: null, recepcion: null,
    };
    const aus = ausenteEl(ausencias, u.dni, hoy);
    p.ausente = aus ? { tipo: aus.tipo, hasta: aus.hasta } : null;
    const marcasPlanes = planes.filter(t => t.profe_dni === u.dni && t.hecha_dni === u.dni && t.hecha_en);
    const marcasAud = auditoria.filter(h => h.profe_dni === u.dni && h.marcada_en);
    const suyas = tareas.filter(t => t.asignado_dni === u.dni);
    if (esProfe(u)) {
      const propias = planes.filter(t => t.profe_dni === u.dni);
      const r = agendaDeProfe(propias, hoy).resumen;
      // «X de N» cuenta solo lo asignado: lo que el profe hizo por su cuenta va aparte como extra
      p.planes = { hechos: r.hechas_hoy - r.extras_hoy, pendientes: r.pendientes_hoy, extras: r.extras_hoy, atrasados: r.atrasadas, mes: r.hechas_mes };
      const nombre = (propias[0] || {}).profe || u.nombre;
      const co = coord[nombre] || Object.keys(coord).filter(k => mismoProfe(k, u.nombre)).map(k => coord[k])[0] || null;
      if (co) {
        const porDia = co.por_dia || {};
        p.move = { al: co.fecha, ultimo: porDia[co.fecha] || 0, semana: dias.reduce((n, d) => n + (porDia[d] || 0), 0), por_dia: dias.map(d => porDia[d] || 0) };
      }
      const aud = auditoria.filter(h => h.profe_dni === u.dni);
      p.correcciones = {
        hoy: marcasAud.filter(h => dia(h.marcada_en) === hoy).length,
        semana: marcasAud.filter(h => dia(h.marcada_en) >= dias[0]).length,
        abiertas: aud.filter(h => h.estado === 'pendiente' || h.estado === 'no_corregido').length,
      };
      const tm = tareasMesDeDni(deps, u.dni, mesDe(hoy), hoy);
      p.tareas_mes = { hechas: tm.hechas, total: tm.total };
      p.pedidos_socios = pendientes.filter(x => x.profe_dni === u.dni && x.estado === 'pendiente').length;
    }
    if (tieneRol(u, 'recepcion')) {
      p.recepcion = {
        hechas: suyas.filter(t => t.estado === 'hecha' && dia(t.hecha_en) === hoy).length,
        pendientes: suyas.filter(t => t.estado === 'pendiente' && String(t.fecha) <= hoy).length,
      };
    }
    const principal = p.planes || p.recepcion;
    p.estado = p.ausente ? 'ausente' : estadoDelDia(principal.hechos != null ? principal.hechos : principal.hechas, principal.pendientes);

    const marcas = marcasDeTrabajo(registro, u.dni).concat(marcasPlanes.map(t => ({ ts: t.hecha_en })));
    const filasUso = uso.filter(f => f.dni === u.dni);
    // el mes: cuántos días entró y cuánto usó la app (lo guardado alcanza a 40 días)
    const delMes = filasUso.filter(f => String(f.fecha).indexOf(mesDe(hoy)) === 0);
    const fechas = delMes.map(f => f.fecha).filter((f, n, l) => l.indexOf(f) === n);
    const tiempos = fechas.map(d => usoDelDia(delMes.filter(f => f.fecha === d), marcas.filter(m => dia(m.ts) === d), null, null, null));
    p.mes_app = {
      dias: fechas.length,
      usando: tiempos.reduce((n, t) => n + t.activo, 0),
      sin_tocar: tiempos.reduce((n, t) => n + t.quieta + t.otra, 0),
    };
    p.dias = dias.map(d => {
      const t = usoDelDia(filasUso.filter(f => f.fecha === d), marcas.filter(m => dia(m.ts) === d), null, null, null);
      return {
        fecha: d,
        planes: marcasPlanes.filter(x => dia(x.hecha_en) === d).length,
        correcciones: marcasAud.filter(x => dia(x.marcada_en) === d).length,
        tareas: suyas.filter(x => x.estado === 'hecha' && dia(x.hecha_en) === d).length,
        // sin señal de la app no se inventa un horario: queda en blanco
        entro: t.con_senal ? t.primera : null, ultima: t.con_senal ? t.ultima : null,
        usando: t.con_senal ? t.activo : null, sin_tocar: t.con_senal ? t.quieta + t.otra : null,
      };
    });
    return p;
  });
  const orden = { profe: 0, kine: 1, recepcion: 2 };
  personas.sort((a, b) => orden[a.rol] - orden[b.rol] || String(a.nombre).localeCompare(String(b.nombre)));
  return { hoy: hoy, personas: personas, puede_activar: tieneRol(usuario, 'admin') };
}

// ---------- El día de cada una (Emanuel, 08/12/2026) ----------
// Todo lo que recepción dejó registrado en un día, para cotejar con lo que cuenta y ver en qué se le va el tiempo y cómo ayudar.
// Solo lectura. Lo ve quien ya puede ver la actividad (veUso). Cuenta lo que pasa por la app y por la caja de MOVE: lo que se hace
// atendiendo el mostrador o en WhatsApp sin anotarlo no figura.
const HUECO_DIA_MIN = 60;

function diaHora(ts) { return new Date(Date.parse(ts) - 3 * 3600 * 1000).toISOString().slice(11, 16); }

const DIA_ACTIVIDAD = {
  mensaje: 'Mensaje enviado', aviso_turno: 'Aviso de turno', consulta: 'Consulta anotada', prueba: 'Día de prueba', resena: 'Reseña pedida',
  referido: 'Referido', ingreso_cargado: 'Ingreso de evaluación cargado', encuesta: 'Encuesta enviada',
};

function diaDeRecepcion(req, deps) {
  const { usuario, usuarios } = sesion(req, deps);
  if (!veUso(usuario)) falla('prohibido');
  const hoy = deps.hoy();
  const fecha = fechaIsoValida(texto(req.fecha)) && texto(req.fecha) <= hoy ? texto(req.fecha) : hoy;
  const sede = tieneRol(usuario, 'admin') ? texto(req.sede) : usuario.sede;      // admin sin sede: todas
  const leer = h => deps.repo.leer(h);
  const delDia = ts => !!ts && fechaArgentina(ts) === fecha;
  const tareas = leer('tareas'), registro = leer('registro').filter(r => delDia(r.ts)), actividad = leer('actividad').filter(a => delDia(a.ts));
  const agenda = leer('agenda').filter(t => delDia(t.creado)), ventas = leer('ventas').filter(v => String(v.fecha) === fecha);
  const qr = leer('liq_qr').filter(q => String(q.fecha) === fecha), uso = leer('uso').filter(f => String(f.fecha) === fecha);
  const cierres = leer('cierres').filter(c => String(c.fecha) === fecha);
  const equipo = usuarios.filter(u => esVerdad(u.activo) && tieneRol(u, 'recepcion') && (!sede || u.sede === sede));

  const personas = equipo.map(u => {
    const marcas = marcasDeTrabajo(registro, u.dni), suya = actividad.filter(a => a.dni === u.dni);
    const hechas = tareas.filter(t => t.asignado_dni === u.dni && t.estado === 'hecha' && delDia(t.hecha_en));
    const reservas = agenda.filter(t => t.creado_por === u.dni);
    const contactos = marcas.filter(r => r.resultado !== 'ESPERANDO' && esContactoConSocio(r));
    const canal = c => contactos.filter(r => r.canal === c).length;
    const cuenta = t => suya.filter(a => a.tipo === t).length;

    // todo lo que hizo, en orden
    const acciones = marcas.map(r => ({ ts: r.ts, que: r.tipo, como: r.canal || '', resultado: r.resultado || '', socio: r.socio_nombre || '', detalle: r.detalle || '' }))
      .concat(suya.map(a => ({ ts: a.ts, que: DIA_ACTIVIDAD[a.tipo] || a.tipo, como: '', resultado: a.categoria || '', socio: a.nombre || '', detalle: a.detalle || '' })))
      .concat(reservas.map(t => ({ ts: t.creado, que: 'Agendó en el calendario: ' + ((AGENDA_TIPOS[t.tipo] || {}).nombre || t.tipo), como: '', resultado: String(t.fecha).slice(8, 10) + '/' + String(t.fecha).slice(5, 7) + ' ' + t.hora + ' · ' + t.profe, socio: t.socio_nombre || '', detalle: '' })))
      .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0)).map(a => Object.assign({ hora: diaHora(a.ts) }, a));
    acciones.forEach(a => { delete a.ts; });
    const horas = {};
    acciones.forEach(a => { const h = Number(a.hora.slice(0, 2)); horas[h] = (horas[h] || 0) + 1; });

    // en qué se le fue: por tipo de tarea, con el tiempo que tuvo la tarjeta abierta
    const tipos = {};
    marcas.forEach(r => {
      const t = tipos[r.tipo] = tipos[r.tipo] || { tipo: r.tipo, n: 0, segundos: 0 };
      t.n++;
      t.segundos += Number(r.segundos) || 0;
    });

    const fichada = qr.find(q => q.dni === u.dni) || {};
    // ratos de una hora o más sin nada anotado, dentro de su turno (solo si fichó la entrada)
    const min = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    const huecos = [];
    if (fichada.entrada) {
      const fin = fichada.salida || (acciones.length ? acciones[acciones.length - 1].hora : '');
      const puntos = [fichada.entrada].concat(acciones.map(a => a.hora).filter(h => h > fichada.entrada && (!fin || h < fin)), fin ? [fin] : []);
      for (let i = 1; i < puntos.length; i++) if (min(puntos[i]) - min(puntos[i - 1]) >= HUECO_DIA_MIN) huecos.push({ desde: puntos[i - 1], hasta: puntos[i] });
    }

    // apertura y cierre del turno: una tarea cada uno
    const turno = tipo => {
      const propias = tareas.filter(t => t.asignado_dni === u.dni && t.tipo === tipo);
      const hecha = propias.find(t => t.estado === 'hecha' && delDia(t.hecha_en));
      if (hecha) return { estado: 'hecha', hora: diaHora(hecha.hecha_en) };
      return { estado: propias.some(t => String(t.fecha) === fecha) ? 'falta' : 'sin', hora: '' };
    };

    const caja = ventas.filter(v => v.dni === u.dni);
    const suma = k => caja.reduce((n, v) => n + (Number(v[k]) || 0), 0);
    const conSenal = uso.filter(f => f.dni === u.dni);
    const c = cierres.filter(x => x.dni === u.dni).pop();
    return {
      dni: u.dni, nombre: u.nombre, sede: u.sede, turno: u.turno,
      entrada: fichada.entrada || '', salida: fichada.salida || '',
      usando: conSenal.length ? usoDelDia(conSenal, marcas, null, null, null).activo : null,
      apertura: turno('Apertura del turno'), cierre: turno('Cierre del turno'),
      n: {
        tareas: hechas.length,
        pendientes: fecha === hoy ? tareas.filter(t => t.asignado_dni === u.dni && t.estado === 'pendiente' && String(t.fecha) <= hoy).length : null,
        mensajes: contactos.filter(r => r.canal !== 'LL' && r.canal !== 'PR').length + cuenta('mensaje') + cuenta('encuesta') + cuenta('aviso_turno'),
        audios: canal('AU'), llamadas: canal('LL'), en_persona: canal('PR'),
        reservaron: marcas.filter(r => ['RESERVA', 'VUELVE', 'VOLVIÓ', 'PAGA', 'PAGÓ'].indexOf(r.resultado) >= 0).length,
        consultas: cuenta('consulta'), pruebas: cuenta('prueba'), resenas: cuenta('resena'), referidos: cuenta('referido'),
        agendados: reservas.length, agendados_ingreso: reservas.filter(t => t.tipo === 'ingreso').length,
        avisos_turno: cuenta('aviso_turno'), ingresos_cargados: cuenta('ingreso_cargado'),
        acciones: acciones.length,
      },
      caja: caja.length ? { planes: suma('planes'), nuevos: suma('nuevos'), renovaciones: suma('renovaciones'), mostrador: suma('mostrador') } : null,
      tipos: Object.keys(tipos).map(k => tipos[k]).sort((a, b) => b.n - a.n),
      horas: horas, huecos: huecos, acciones: acciones,
      dijo: c ? { animo: c.animo, comentario: c.comentario || '', lo_mejor: c.lo_mejor || '', respuestas: leerJson(c.respuestas, {}) } : null,
    };
  }).sort((a, b) => String(a.sede).localeCompare(String(b.sede)) || String(a.turno).localeCompare(String(b.turno)) || String(a.nombre).localeCompare(String(b.nombre)));

  // lo que entró en cada sede ese día, cobrado por cualquiera
  const sedes = {};
  ventas.filter(v => !sede || v.sede === sede).forEach(v => {
    const s = sedes[v.sede] = sedes[v.sede] || { sede: v.sede, nuevos: 0, renovaciones: 0, planes: 0, mostrador: 0 };
    ['nuevos', 'renovaciones', 'planes', 'mostrador'].forEach(k => { s[k] += Number(v[k]) || 0; });
  });
  return { fecha: fecha, hoy: hoy, personas: personas, sedes: Object.keys(sedes).sort().map(k => sedes[k]) };
}
