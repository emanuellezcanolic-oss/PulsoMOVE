// Qué ve cada persona según su rol y su sede (Emanuel, 28/12/2026): cada sede ve lo de su sede.
// Todo lo ve administración (Lucía, Emanuel y Daniel). Se mantiene la excepción que admin puede abrirle a una coordinación («todas las sedes»).

const ONLINE_RECEPCION = 'Keila Almada';

function veTodasLasSedes(usuario, deps) {
  return tieneRol(usuario, 'admin') || (tieneRol(usuario, 'coordinador') && lectTodas(usuario, deps));
}

// «Responsable de sede» (Emanuel, 30/12/2026): coordina y ve todo lo de SU sede, nada de las otras y nada de dinero.
function esResponsableDeSede(u, deps) {
  return tieneRol(u, 'coordinador') && !veTodasLasSedes(u, deps);
}

// Las sedes que puede ver o tocar: todas (administración o «todas las sedes»), la suya y las que hoy está cubriendo.
function sedeMia(usuario, sede, usuarios, deps) {
  if (veTodasLasSedes(usuario, deps) || sede === usuario.sede) return true;
  return coberturasRecepcion(usuarios, recepcionCubierta(deps)).some(c => c.titular.sede === sede && c.desde <= deps.hoy() && deps.hoy() <= c.hasta
    && Object.keys(c.dias).some(d => c.dias[d].dni === usuario.dni));
}

// La lista de precios: quien atiende recepción, administración y quien administración designe para editarla.
function vePrecios(u, deps) {
  return tieneRol(u, 'recepcion') || tieneRol(u, 'admin') || tieneRol(u, 'supervision') || preEditores(deps).indexOf(u.dni) >= 0;
}

// La sede donde atiende cada kinesiólogo cuando no es la de su usuario (quien además es profe en otra sede).
const KINE_SEDE = { 'Emanuel Lezcano': 'puelo' };

function sedeDeKine(u) {
  const nombre = Object.keys(KINE_SEDE).find(n => mismoProfe(n, u.nombre));
  return nombre ? KINE_SEDE[nombre] : u.sede;
}

function esKineHoy(u, deps) {
  return esProfe(u) && lpPersonaDelMes(lpFilas(deps), u.dni, String(deps.hoy()).slice(0, 7)).tipo === 'kine';
}

// Las pestañas que no ve: las que le ocultó administración y, si no es kinesiólogo, el informe kinésico (y las sesiones de kine si tampoco es recepción).
function ocultasSesion(u, deps) {
  const ocultas = ocultasDe(u, deps).slice();
  if (!vePrecios(u, deps) && ocultas.indexOf('precios') < 0) ocultas.push('precios');
  if (esKineHoy(u, deps)) return ocultas;
  if (ocultas.indexOf('infkine') < 0) ocultas.push('infkine');
  if (!tieneRol(u, 'recepcion') && !tieneRol(u, 'admin') && ocultas.indexOf('kine') < 0) ocultas.push('kine');
  return ocultas;
}

// Las sesiones de un kinesiólogo: él, la recepción de la sede donde atiende y administración.
function veKine(usuario, kine) {
  return tieneRol(usuario, 'admin') || usuario.dni === kine.dni || (tieneRol(usuario, 'recepcion') && usuario.sede === sedeDeKine(kine));
}

// Calendario: recepción y coordinación, todos los profesionales de su sede; cada profesional, solo lo suyo. Los feriados los ven todos.
function calendarioSegunQuien(cal, usuario, deps) {
  if (veTodasLasSedes(usuario, deps)) return cal;
  const porSede = tieneRol(usuario, 'recepcion') || tieneRol(usuario, 'coordinador');
  const sede = usuario.sede;
  const soy = nombre => !!nombre && mismoProfe(nombre, usuario.nombre);
  const cubro = {};      // los turnos de quien estoy cubriendo ese día también son míos
  Object.keys(cal.dias).forEach(f => cal.dias[f].trabajan.forEach(x => { if (soy(x.nombre) && x.cubre) (cubro[f] = cubro[f] || []).push(x.cubre); }));
  const dias = {};
  Object.keys(cal.dias).forEach(f => {
    const d = cal.dias[f];
    dias[f] = {
      feriado: d.feriado,
      trabajan: d.trabajan.filter(x => soy(x.nombre) || (porSede ? x.sede === sede : soy(x.cubre))),
      ausentes: d.ausentes.filter(a => soy(a.nombre) || a.cubren.some(c => soy(c.nombre)) || (porSede && a.sedes.indexOf(sede) >= 0)),
      sabado: d.sabado.filter(s => soy(s.nombre) || (porSede && s.sede === sede)),
      coberturas: d.coberturas.filter(c => soy(c.cubre) || soy(c.titular) || (porSede && c.sede === sede)),
    };
  });
  const turnos = cal.turnos.filter(t => t.mio || soy(t.profe) || (porSede ? t.sede === sede : (cubro[t.fecha] || []).some(n => mismoProfe(n, t.profe))));
  return Object.assign({}, cal, { dias: dias, turnos: turnos, solo: porSede ? 'sede' : 'propio',
    agenda_sedes: porSede ? cal.agenda_sedes.filter(s => s === sede) : cal.agenda_sedes });
}

// Horarios, sábados y vacaciones para una coordinación de sede: solo su gente y sus turnos. Quiénes pueden cubrir se sigue viendo entero.
function recortarAgendaASede(agenda, sede, deps, hoy) {
  const aca = p => p.sede === sede || agenda.horarios.some(h => h.sede === sede && mismoProfe(h.profe, p.nombre));
  agenda.profes = agenda.profes.filter(aca);
  agenda.recepcion = agenda.recepcion.filter(p => p.sede === sede);
  const gente = agenda.profes.concat(agenda.recepcion);
  const es = (dni, nombre) => gente.some(p => (dni && p.dni === dni) || mismoProfe(p.nombre, nombre || ''));
  agenda.ausencias = agenda.ausencias.filter(a => es(a.profe_dni, a.profe) || (a.cubren || []).some(c => es(c.dni || c.profe_dni, c.nombre || c.profe)));
  agenda.vacaciones = tablaVacaciones(deps.repo.leer('profe_ausencias'), gente, hoy);
  agenda.horarios = agenda.horarios.filter(h => h.sede === sede);
  agenda.sabados = agenda.sabados.filter(s => s.sede === sede);
  agenda.editables = agenda.editables.filter(s => s === sede);
}
