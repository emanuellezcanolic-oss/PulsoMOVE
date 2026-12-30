// LA PUERTA: ¿de quién es esta tarjeta? (Emanuel, 30/12/2026: «generar algo que no permita o bloquee cualquier tarjeta o tarea que se
// asigne a un profesional al cual no corresponda»). Todo lo que a recepción le habla de un socio o de una persona decide acá, y solo acá.
// Orden:
//   1. Online: la encargada online.
//   2. Si pasó (o va a pasar) a una hora: la recepcionista de la sede que trabaja a esa hora (en un hueco, la que entra después).
//   3. Sin hora: donde el socio asiste casi siempre (solo con dato confiable); si no, la del turno de su profe; si no, el turno anotado.
//   4. Si nada de eso alcanza: El Bolsón Lucía, Lago Puelo Araceli, Bariloche Keila. Queda anotado y se le pregunta a Emanuel.
// En todos los casos, quien está ausente o tiene cobertura ese día la reemplaza quien la cubre.
// Una tarjeta nueva tiene que pasar por acá: tests/puerta.test.js falla si aparece una lista o un camino de asignación sin anotar.

const PUERTA_DEFECTO = { bolson: 'lucia', puelo: 'ara', bariloche: 'keila' };
const PUERTA_VISITAS_MIN = 4;          // con menos asistencias no hay dato confiable
const PUERTA_MAYORIA = 2 / 3;          // «asiste mayormente en el otro turno»
const PUERTA_HORAS_TURNO = { manana: [420, 840], tarde: [840, 1320] };   // solo para quien no tiene horario cargado
const PUERTA_DIAS_DUDA = 30;

const puertaMinuto = h => { const m = /^(\d{1,2}):(\d\d)/.exec(String(h || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

// datos: {hoy, coberturas(), ausencias(), horarios(), habitos(socio_id)}. Todo se pide recién cuando hace falta.
function puertaDe(usuarios, datos) {
  const memo = {};
  const una = (k, f) => (k in memo ? memo[k] : (memo[k] = f()));
  const hoy = datos.hoy;
  const dia = new Date(hoy + 'T12:00:00Z').getUTCDay();
  const recepcion = usuarios.filter(u => esVerdad(u.activo) && tieneRol(u, 'recepcion'));
  const cubiertas = () => una('cob', () => coberturasRecepcion(usuarios, datos.coberturas()).filter(c => hoy >= c.desde && hoy <= c.hasta && c.dias[dia]));
  const fuera = () => una('fuera', () => datos.ausencias().filter(a => a.desde <= hoy && hoy <= a.hasta).map(a => a.profe_dni));

  // Quién hace hoy lo de esta persona: quien la cubre; ella si está; nadie si falta y no hay reemplazo anotado
  const efectiva = u => {
    if (!u) return null;
    const c = cubiertas().find(x => x.titular.dni === u.dni);
    if (c) return c.dias[dia];
    return fuera().indexOf(u.dni) >= 0 ? null : u;
  };
  const titulares = sede => una('tit|' + sede, () => recepcion.filter(u => u.sede === sede).map(u => {
    const def = PUERTA_HORAS_TURNO[u.turno] || [0, 1440];
    const desde = puertaMinuto(u.hora_inicio), hasta = puertaMinuto(u.hora_fin);
    return { u: u, desde: desde == null || hasta == null ? def[0] : desde, hasta: desde == null || hasta == null ? def[1] : hasta };
  }).sort((a, b) => a.desde - b.desde));
  const puestos = sede => una('pue|' + sede, () => titulares(sede).map(s => ({ u: efectiva(s.u), titular: s.u, desde: s.desde, hasta: s.hasta })).filter(s => s.u));

  // El puesto de una hora: quien la tiene; en un hueco o antes de abrir, quien entra después; después del cierre, el último
  const enHora = (lista, h) => {
    const ya = lista.filter(s => s.desde <= h && h < s.hasta);
    if (ya.length) return ya[0];
    const despues = lista.filter(s => s.desde > h).sort((a, b) => a.desde - b.desde);
    return despues[0] || lista.slice().sort((a, b) => b.hasta - a.hasta)[0] || null;
  };

  const porAsistencia = (sede, socio) => {
    const id = idDeSocio(socio);
    const habitos = id ? leerHabitos(datos.habitos(id)) : {};
    const lista = puestos(sede), cuenta = {};
    let total = 0;
    Object.keys(habitos).forEach(d => Object.keys(habitos[d]).forEach(h => {
      const s = enHora(lista, puertaMinuto(h));
      if (!s) return;
      cuenta[s.u.dni] = (cuenta[s.u.dni] || 0) + habitos[d][h];
      total += habitos[d][h];
    }));
    if (total < PUERTA_VISITAS_MIN) return null;
    return lista.find(x => (cuenta[x.u.dni] || 0) >= total * PUERTA_MAYORIA) || null;
  };

  // La del turno del profe: la que más horas comparte con él; sin horarios cargados, la del turno de su usuario
  const porProfe = (sede, profe) => {
    const nombre = String(profe || '').split(' (')[0].trim();
    if (!nombre) return null;
    const suyos = una('hor|' + sede + '|' + nombre, () => datos.horarios().filter(h => h.sede === sede && mismoProfe(h.profe, nombre)));
    const comparte = s => suyos.reduce((t, h) => t + Math.max(0, Math.min(puertaMinuto(h.hasta), s.hasta) - Math.max(puertaMinuto(h.desde), s.desde)), 0);
    if (suyos.length) {
      const mejor = titulares(sede).slice().sort((a, b) => comparte(b) - comparte(a))[0];
      if (mejor && comparte(mejor)) return mejor.u;
    }
    const p = usuarios.find(u => tieneRol(u, 'profe') && sinAcentos(u.nombre) === sinAcentos(nombre));
    const s = p && titulares(sede).find(x => x.u.turno === p.turno);
    return s ? s.u : null;
  };

  const porNombre = (sede, comienzo) => titulares(sede).find(s => sinAcentos(s.u.nombre).indexOf(comienzo) === 0);
  // La titular por defecto de la sede (su nombre es el de PUERTA_DEFECTO)
  const porDefecto = sede => {
    const s = porNombre(sede, PUERTA_DEFECTO[sede] || PUERTA_DEFECTO.puelo);
    if (s && efectiva(s.u)) return { u: efectiva(s.u), titular: s.u };
    const otro = puestos(sede)[0] || titulares(sede)[0];
    return otro ? { u: otro.u, titular: otro.titular || otro.u } : { u: null, titular: null };
  };
  const online = () => {
    const u = recepcion.find(x => mismoProfe(x.nombre, ONLINE_RECEPCION));
    return u ? efectiva(u) : null;
  };

  // tarjeta: {sede, hora?, socio_id?, profe?, turno?, online?}. Devuelve {u: quien la ve hoy, titular: a nombre de quién se guarda, motivo, duda}
  function duenoDe(t) {
    const si = (u, titular, motivo) => ({ u: u, titular: titular, motivo: motivo, duda: false });
    const duda = () => Object.assign(porDefecto(SEDES.indexOf(t.sede) >= 0 ? t.sede : 'puelo'), { motivo: 'duda', duda: true });
    if (t.online) {
      const u = online();
      if (u) return si(u, recepcion.find(x => mismoProfe(x.nombre, ONLINE_RECEPCION)), 'online');
    }
    if (SEDES.indexOf(t.sede) < 0 && !titulares(t.sede).length) return duda();
    const h = puertaMinuto(t.hora);
    if (h != null) { const s = enHora(puestos(t.sede), h); return s ? si(s.u, s.titular, 'horario') : duda(); }
    const s = t.socio_id ? porAsistencia(t.sede, t.socio_id) : null;
    if (s) return si(s.u, s.titular, 'asistencia');
    const turno = t.turno && titulares(t.sede).find(x => x.u.turno === t.turno);
    const candidatas = [[porProfe(t.sede, t.profe), 'profe'], [turno && turno.u, 'turno'], [titulares(t.sede).length === 1 && titulares(t.sede)[0].u, 'unica']];
    for (let i = 0; i < candidatas.length; i++) {
      const tit = candidatas[i][0], u = tit && efectiva(tit);
      if (u) return si(u, tit, candidatas[i][1]);
    }
    return duda();
  }

  return {
    usuarios: usuarios,
    duenoDe: duenoDe,
    efectiva: efectiva,
    online: online,
    puestos: puestos,
    esMia: (usuario, t) => { const d = duenoDe(t); return !!d.u && d.u.dni === usuario.dni; },
    // Las sedes donde hoy puede tener algo: la suya y las de quien cubre
    sedesDe: usuario => [usuario.sede].concat(cubiertas().filter(c => c.dias[dia].dni === usuario.dni).map(c => c.sede)),
    // ¿Puede tener una tarea de esta sede? Recepción de la sede, quien hoy cubre a alguien de la sede, o la encargada online
    puedeTener: (u, sede) => !!u && esVerdad(u.activo) && tieneRol(u, 'recepcion')
      && (u.sede === sede || cubiertas().some(c => c.sede === sede && c.dias[dia].dni === u.dni) || (!!online() && online().dni === u.dni)),
  };
}

// Lectura perezosa de la planilla: en los pedidos frecuentes solo se lee lo que la tarjeta necesita
function puerta(deps, usuarios) {
  const memo = {};
  const una = (k, f) => () => (k in memo ? memo[k] : (memo[k] = f()));
  const habitos = una('hab', () => { const m = {}; deps.repo.leer('profe_reeval').forEach(c => { if (c.habitos) m[c.socio_id] = c.habitos; }); return m; });
  return puertaDe(usuarios, {
    hoy: deps.hoy(),
    coberturas: una('cob', () => recepcionCubierta(deps)),
    ausencias: una('aus', () => deps.repo.leer('profe_ausencias')),
    horarios: una('hor', () => deps.repo.leer('profe_horarios').map(filaHorario)),
    habitos: id => habitos()[id] || '',
  });
}

// ---------- Lo que no se pudo determinar ----------
// Cada camino que ESCRIBE una tarjeta anota acá la que mandó por defecto; la PC las lee (tarjetas_duda) y le pregunta a Emanuel.

function anotarDudas(deps, dudas) {
  if (!dudas.length) return 0;
  const guardadas = deps.repo.leer('tarjeta_duda');
  const ya = {};
  guardadas.forEach(f => { ya[f.id] = true; });
  const ts = new Date(deps.ahora()).toISOString();
  const nuevas = dudas.filter(d => !ya[d.id] && (ya[d.id] = true));
  if (!nuevas.length) return 0;
  const limite = sumarDias(deps.hoy(), -PUERTA_DIAS_DUDA);
  const vigentes = guardadas.filter(f => String(f.ts).slice(0, 10) >= limite);
  const filas = nuevas.map(d => ({ id: d.id, ts: ts, clase: d.clase, sede: d.sede, socio_nombre: d.socio_nombre || '', dni: d.dni || '' }));
  if (vigentes.length < guardadas.length) deps.repo.escribir('tarjeta_duda', vigentes.concat(filas));
  else filas.forEach(f => deps.repo.agregar('tarjeta_duda', f));
  return nuevas.length;
}

// Para la PC: las anotadas más las tarjetas que se arman en pantalla y hoy caen en la persona por defecto. Solo lee.
function tarjetasDuda(req, deps) {
  exigirClave(req, deps);
  const usuarios = deps.repo.leer('usuarios');
  const nombre = dni => (usuarios.find(u => u.dni === dni) || {}).nombre || '';
  const p = puerta(deps, usuarios);
  const vivas = [];
  const sumar = (id, clase, sede, socio, t) => {
    const d = p.duenoDe(t);
    if (d.duda) vivas.push({ id: id, clase: clase, sede: sede, socio_nombre: socio, dni: d.u ? d.u.dni : '' });
  };
  const beneficios = deps.repo.leer('beneficios').filter(b => beneficioPorAvisar(b, deps.ahora()));
  if (beneficios.length) {
    const tarjeta = tarjetasDeBeneficio(deps);
    beneficios.forEach(b => sumar('benef-' + b.id, 'Avisar beneficio autorizado', b.sede, b.socio_nombre, tarjeta(b)));
  }
  SEDES.forEach(sede => listarAvisosCondicion(filasParaAvisos({ sede: sede }, usuarios, deps, 'recepcion'), deps.hoy(), deps.avisoDesde || AVISO_CONDICION_DESDE, 'recepcion')
    .forEach(a => sumar('viene-' + a.socio_id + '-' + a.vence, '¿Cómo viene?', sede, a.nombre, { sede: sede, socio_id: a.socio_id, profe: a.profe })));
  const filas = deps.repo.leer('tarjeta_duda').concat(vivas);
  return { dudas: filas.map(f => ({ id: f.id, clase: f.clase, sede: f.sede, socio_nombre: f.socio_nombre, quien: nombre(f.dni) })) };
}

// El beneficio no trae número de socio: su profe sale de la planilla, por nombre
function tarjetasDeBeneficio(deps) {
  const m = {};
  deps.repo.leer('profe_planilla').forEach(f => { m[f.sede + '|' + sinAcentos(f.nombre)] = f; });
  return b => {
    const f = m[b.sede + '|' + sinAcentos(b.socio_nombre)];
    return { sede: b.sede, socio_id: f ? f.socio_id : '', profe: f ? f.profe_nombre : '' };
  };
}
