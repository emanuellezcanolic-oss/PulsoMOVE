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

  const personas = usuarios.filter(u => esVerdad(u.activo) && (esProfe(u) || tieneRol(u, 'recepcion'))).map(u => {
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
      p.planes = { hechos: r.hechas_hoy, pendientes: r.pendientes_hoy, atrasados: r.atrasadas, mes: r.hechas_mes };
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
