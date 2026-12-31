// Panel de Dirección · «Estado del gym» (Emanuel, 31/12/2026). Lo ve una sola persona: la que está en la propiedad privada DIRECCION_DNI.
// Ser administrador no alcanza. El repositorio es público: acá no va el DNI de nadie.
// La PC sube hechos (venció, pagó, vacaciones), no resultados. El número y su lista salen de la misma cuenta, así no pueden discrepar.
//
// REGLA (Emanuel, 31/12/2026), solo para este panel; los puntos y las comisiones siguen con la de 7 días:
//   · 1 a 5 días sin pagar: gracia. Desde el día 6: debe. Pasados los 30: baja real, del mes en que vencía. Si avisó que no vuelve, baja en el momento.
//   · Vacaciones: por definir hasta la fecha de vuelta + 7 (sin fecha, 60 días + 7). Si no volvió, es baja del mes en que se fue.
//   · Derivar a otro profe no es una baja: `profe` es quien tenía al socio en ese vencimiento (lo resuelve la PC) y el derivado cuenta para quien lo recibió.
//   · Profes con profes y kinesiólogos con kinesiólogos: `tipo` 'k' es readaptación física (la atiende el kinesiólogo de la sede); vacío, gimnasio.
//   · El que ya no trabaja conserva sus bajas. `arrastre`: venció después de que se fue, pero el socio lo había pagado con él.
//   · En vivo se mira el mes móvil (del mismo día del mes anterior hasta hoy); el mes calendario queda para la estadística cerrada.
const DIR_GRACIA = 5, DIR_BAJA = 30, DIR_VAC_MAX = 60, DIR_VAC_GRACIA = 7;
const DIR_DIAS = 762, DIR_MESES = 25;   // dos años para atrás, día por día y con la lista de socios
const DIR_SEDES = ['bolson', 'puelo', 'bariloche', 'sin'];   // 'sin' = MOVE no dice de qué sede era: suma en el total

function veDireccion(u, deps) {
  const dni = normalizarDni(deps.props.DIRECCION_DNI);
  return !!dni && u.dni === dni;
}

function exigirDireccion(req, deps) {
  const usuario = sesion(req, deps).usuario;
  if (!veDireccion(usuario, deps)) falla('prohibido');
  return usuario;
}

// El mismo día del mes anterior (31/03 → 28/02)
function dirMesAtras(iso) {
  const a = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)), d = Number(iso.slice(8, 10));
  const ultimo = new Date(Date.UTC(a, m - 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 2, Math.min(d, ultimo), 12)).toISOString().slice(0, 10);
}

// Suma a un vencimiento lo que Pulso ya sabe: la fecha de vuelta de vacaciones y si avisó que no vuelve. `limite`: último día en que todavía no es baja.
function dirCompletar(v, ediciones, avisos) {
  const e = Object.assign({}, v, { aviso: '' });
  const cerca = f => !!f && Math.abs(diasEntre(f, e.vencio)) <= 3;   // MOVE a veces corre el vencimiento un par de días
  const ultimo = filas => filas.sort((a, b) => String(a.ts).localeCompare(String(b.ts))).pop();
  const ed = ultimo(ediciones.filter(x => x.socio_id === e.socio_id && x.campo === 'condicion' && cerca(x.vence_al_editar)));
  const vuelta = ed && String(ed.valor).toUpperCase() === 'VACACIONES' && fechaIsoValida(ed.hasta) ? ed.hasta : '';
  if (vuelta) e.pausa = '1';
  const av = ultimo(avisos.filter(x => x.socio_id === e.socio_id && cerca(x.vence)));
  if (av && av.respuesta === 'no_vuelve') e.aviso = fechaArgentina(av.ts);
  const comun = sumarDias(e.vencio, DIR_BAJA), tope = sumarDias(e.vencio, DIR_VAC_MAX);
  e.pausa = e.pausa ? sumarDias(vuelta && vuelta < tope ? vuelta : tope, DIR_VAC_GRACIA) : '';   // hasta qué día está de vacaciones
  e.limite = e.pausa > comun ? e.pausa : comun;
  return e;
}

// Cómo estaba ese vencimiento un día dado: pago | pausa | gracia | debe
function dirEstado(e, dia) {
  if (e.pago && e.pago <= dia) return 'pago';
  if (e.pausa && dia <= e.pausa) return 'pausa';
  return diasEntre(e.vencio, dia) <= DIR_GRACIA ? 'gracia' : 'debe';
}

// Cómo termina: sigue | baja | abierta (vacaciones por definir) | pendiente (todavía en plazo)
function dirFinal(e, hoy) {
  if (e.pago) return e.pago <= e.limite ? 'sigue' : 'baja';
  if (e.aviso || hoy > e.limite) return 'baja';
  return e.pausa && hoy <= e.pausa ? 'abierta' : 'pendiente';
}

// Los vencimientos entre dos días (sin el primero), uno por socio: el último. `filas` viene ordenado por vencimiento.
function dirEntre(filas, desde, hasta) {
  const ultimo = {};
  filas.forEach(e => { if (e.vencio > desde && e.vencio <= hasta) ultimo[e.socio_id] = e; });
  return Object.keys(ultimo).map(k => ultimo[k]);
}

const dirDelDia = (filas, dia) => dirEntre(filas, dirMesAtras(dia), dia);
const dirDelMes = (filas, mes) => dirEntre(filas, mes + '-00', mes + '-31');

function dirResumen(filas, hoy) {
  const dias = {};
  ['Todas'].concat(DIR_SEDES).forEach(s => { dias[s] = []; });
  const primero = filas.length ? filas[0].vencio : hoy;
  for (let i = DIR_DIAS - 1; i >= 0; i--) {
    const dia = sumarDias(hoy, -i);
    if (i && dirMesAtras(dia) < sumarDias(primero, -1)) continue;   // sin el mes entero atrás, el porcentaje mentiría
    const x = {};
    Object.keys(dias).forEach(s => { x[s] = [dia, 0, 0, 0, 0]; });
    dirDelDia(filas, dia).forEach(e => {
      const c = { gracia: 2, debe: 3, pausa: 4 }[dirEstado(e, dia)];
      [x.Todas, x[e.sede]].forEach(f => { f[1]++; if (c) f[c]++; });
    });
    Object.keys(dias).forEach(s => dias[s].push(x[s]));
  }
  const meses = [];
  filas.map(e => e.vencio.slice(0, 7)).filter((m, i, l) => l.indexOf(m) === i && m < hoy.slice(0, 7)).sort().slice(-DIR_MESES).forEach(mes => {
    const sedes = {};
    Object.keys(dias).forEach(s => { sedes[s] = { base: 0, baja: 0, abierta: 0, pendiente: 0 }; });
    dirDelMes(filas, mes).forEach(e => {
      const c = dirFinal(e, hoy);
      [sedes.Todas, sedes[e.sede]].forEach(f => { f.base++; if (c !== 'sigue') f[c]++; });
    });
    meses.push({ mes: mes, sedes: sedes });
  });
  return { dias: dias, meses: meses };
}

// Mes a mes por sede y profe: [mes, sede, profe, vencían, bajas, de vacaciones por definir, en plazo, fuente]. Fuente: 'm' MOVE con la regla de arriba,
// 'p' planillas viejas (bajas ÷ bajas + renovaciones). Miden distinto: la web compara cada año contra su propio promedio.
// Después: tipo ('k' readaptación), cuántos de esos eran arrastre y cuántas bajas de arrastre.
function dirHistorial(filas, hoy, meses, historia, guardado) {
  const m = {};
  meses.forEach(mes => dirDelMes(filas, mes).forEach(e => {
    const k = [mes, e.sede, e.profe, e.tipo].join('|'), f = m[k] = m[k] || [mes, e.sede, e.profe, 0, 0, 0, 0, 'm', e.tipo, 0, 0];
    f[3]++;
    const c = { baja: 4, abierta: 5, pendiente: 6 }[dirFinal(e, hoy)];
    if (c) f[c]++;
    if (e.arrastre) { f[9]++; if (c === 4) f[10]++; }
  }));
  const primero = meses[0] || '9999-99';
  // Lo que ya entró de las planillas viejas queda guardado acá: si se borran o un día no viajan, no se pierde (Emanuel, 31/12/2026)
  const clave = x => x[0] + '|' + x[1] + '|' + x[2], vino = {};
  historia.forEach(x => { vino[clave(x)] = 1; });
  const viejas = guardado.filter(x => x[7] === 'p' && !vino[clave(x)]);
  return viejas.concat(historia.map(x => [texto(x[0]), texto(x[1]), texto(x[2]), Number(x[3]), Number(x[4]), 0, 0, 'p']))
    .concat(guardado.filter(x => x[7] === 'm' && x[0] < primero))      // los meses que la PC ya no manda quedan como cerraron
    .concat(Object.keys(m).sort().map(k => m[k]));
}

const dirGuardado = filas => [].concat.apply([], filas.filter(f => f.clave.indexOf('anio:') === 0).map(f => leerJson(f.datos, [])));

// Sesiones de cada kinesiólogo por mes: [mes, nombre, sesión 0, x1, x2, x3]. Los meses que ya se cargan en Pulso salen de ahí (así están al día); los de antes, de sus planillas.
function dirSesiones(deps, historia, kines) {
  const m = {}, nombres = {};
  deps.repo.leer('usuarios').forEach(u => { nombres[normalizarDni(u.dni)] = u.nombre; });
  deps.repo.leer('liqpro_sesiones').filter(s => s.estado !== 'anulada').forEach(s => {
    const q = nombres[normalizarDni(s.kine_dni)], c = ['SESIÓN 0', 'X1', 'X2', 'X3'].indexOf(String(s.tipo).replace(' M', ''));
    if (c < 0 || kines.indexOf(q) < 0) return;
    const mes = String(s.fecha).slice(0, 7), k = mes + '|' + q, f = m[k] = m[k] || [mes, q, 0, 0, 0, 0];
    f[2 + c]++;
  });
  return historia.filter(x => !m[x[0] + '|' + x[1]]).concat(Object.keys(m).map(k => m[k])).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

function cargarDireccion(req, deps) {
  exigirClave(req, deps);
  if (!Array.isArray(req.filas) || !req.filas.length) falla('datos_invalidos');
  const hoy = texto(req.hoy) || deps.hoy();
  const crudas = req.filas.map(f => {
    const o = {};
    ['socio_id', 'nombre', 'sede', 'profe', 'vencio', 'pago', 'pausa', 'visita', 'tipo', 'arrastre'].forEach(c => { o[c] = texto(f && f[c]); });
    return o;
  });
  if (!fechaIsoValida(hoy) || !crudas.every(o => o.socio_id && DIR_SEDES.indexOf(o.sede) >= 0 && fechaIsoValida(o.vencio) && o.vencio <= hoy && fechaOVacia(o.pago) && fechaOVacia(o.visita))) falla('datos_invalidos');
  // Una bajada cortada de MOVE no puede reemplazar a una completa (así quedó octubre en 0 %)
  if (crudas.length < deps.repo.leer('direccion_venc').length * 0.8) falla('datos_incompletos');
  // La primera carga dice el nombre del dueño: el servidor busca solo su usuario (admin, activo y único) y lo deja fijo
  if (req.dueno && !deps.props.DIRECCION_DNI) {
    const el = deps.repo.leer('usuarios').filter(u => u.nombre === req.dueno && esVerdad(u.activo) && rolesDe(u).indexOf('admin') >= 0);
    if (el.length !== 1) falla('no_existe');
    deps.fijarDireccion(normalizarDni(el[0].dni));
  }
  const historia = Array.isArray(req.historia) ? req.historia : [], derivados = Array.isArray(req.derivados) ? req.derivados : [];
  const personas = Array.isArray(req.personas) ? req.personas : [], sesiones = Array.isArray(req.sesiones) ? req.sesiones : [];
  if (!sesiones.every(x => Array.isArray(x) && x.length === 6 && /^\d{4}-\d{2}$/.test(x[0]) && x.slice(2).every(n => n >= 0))) falla('datos_invalidos');
  if (!historia.every(x => Array.isArray(x) && /^\d{4}-\d{2}$/.test(x[0]) && DIR_SEDES.indexOf(x[1]) >= 0 && x[3] > 0 && x[4] >= 0 && x[4] <= x[3])) falla('datos_invalidos');
  const porSocio = (hoja, sirve) => {
    const m = {};
    deps.repo.leer(hoja).filter(sirve).forEach(x => { (m[x.socio_id] = m[x.socio_id] || []).push(x); });
    return m;
  };
  const eds = porSocio('profe_planilla_edit', x => x.campo === 'condicion'), avs = porSocio('aviso_condicion', () => true);
  const filas = crudas.map(o => dirCompletar(o, eds[o.socio_id] || [], avs[o.socio_id] || [])).sort((a, b) => (a.vencio < b.vencio ? -1 : a.vencio > b.vencio ? 1 : 0));
  const r = dirResumen(filas, hoy);
  const anterior = {};
  deps.repo.leer('direccion').forEach(f => { anterior[f.clave] = f.datos; });
  const guardadas = leerJson(anterior.sesiones, []).filter(x => !sesiones.some(y => y[0] === x[0] && y[1] === x[1]));   // igual con las sesiones de las planillas de kinesiología
  const historial = dirHistorial(filas, hoy, r.meses.map(m => m.mes), historia, dirGuardado(deps.repo.leer('direccion')));
  const anios = historial.map(x => x[0].slice(0, 4)).filter((a, i, l) => l.indexOf(a) === i);   // un renglón por año: una celda no aguanta más de 50.000 letras
  deps.repo.escribir('direccion_venc', filas);
  deps.repo.escribir('direccion', Object.keys(r.dias).map(s => ({ clave: 'dias:' + s, datos: JSON.stringify(r.dias[s]), hoy: hoy }))
    .concat([{ clave: 'meses', datos: JSON.stringify(r.meses), hoy: hoy }, { clave: 'derivados', datos: JSON.stringify(derivados), hoy: hoy },
      { clave: 'personas', datos: JSON.stringify(personas), hoy: hoy }, { clave: 'sesiones', datos: JSON.stringify(guardadas.concat(sesiones)), hoy: hoy }])
    .concat(anios.map(a => ({ clave: 'anio:' + a, datos: JSON.stringify(historial.filter(x => x[0].slice(0, 4) === a)), hoy: hoy }))));
  return { filas: filas.length, dias: r.dias.Todas.length, meses: r.meses.length };
}

function direccionVer(req, deps) {
  exigirDireccion(req, deps);
  const filas = deps.repo.leer('direccion');
  const r = { hoy: filas.length ? filas[0].hoy : '', dias: {}, meses: [], derivados: [], personas: [], sesiones: [], historial: dirGuardado(filas) };
  filas.forEach(f => {
    if (f.clave === 'meses') r.meses = leerJson(f.datos, []);
    else if (['derivados', 'personas', 'sesiones'].indexOf(f.clave) >= 0) r[f.clave] = leerJson(f.datos, []);
    else if (f.clave.indexOf('dias:') === 0) r.dias[f.clave.slice(5)] = leerJson(f.datos, []);
  });
  r.sesiones = dirSesiones(deps, r.sesiones, r.personas.filter(p => p.tipo === 'kine').map(p => p.nombre));
  return r;
}

// Los socios de un número: { dia, sede, cual: gracia|debe|pausa } o { mes, sede, cual: baja|abierta, profe y tipo (opcionales) }
function direccionLista(req, deps) {
  exigirDireccion(req, deps);
  const sede = texto(req.sede) || 'Todas', cual = texto(req.cual), dia = texto(req.dia), mes = texto(req.mes), profe = texto(req.profe), tipo = texto(req.tipo);
  if (sede !== 'Todas' && DIR_SEDES.indexOf(sede) < 0) falla('datos_invalidos');
  if (mes ? !/^\d{4}-\d{2}$/.test(mes) || ['baja', 'abierta'].indexOf(cual) < 0 : !fechaIsoValida(dia) || ['gracia', 'debe', 'pausa'].indexOf(cual) < 0) falla('datos_invalidos');
  const filas = deps.repo.leer('direccion_venc');
  const hoy = (deps.repo.leer('direccion')[0] || {}).hoy || deps.hoy();
  const hasta = mes ? hoy : dia;
  return {
    socios: (mes ? dirDelMes(filas, mes) : dirDelDia(filas, dia))
      .filter(e => (sede === 'Todas' || e.sede === sede) && (!profe || (e.profe === profe && e.tipo === tipo)) && (mes ? dirFinal(e, hoy) : dirEstado(e, dia)) === cual)
      .map(e => ({ socio_id: e.socio_id, nombre: e.nombre, sede: e.sede, profe: e.profe, vencio: e.vencio, dias: diasEntre(e.vencio, hasta), pago: e.pago && e.pago <= hasta ? e.pago : '', aviso: e.aviso && e.aviso <= hasta ? e.aviso : '', limite: e.pausa, arrastre: e.arrastre }))
      .sort((a, b) => b.dias - a.dias || a.nombre.localeCompare(b.nombre)),
  };
}

const DIR_PLANILLA = ['condicion_auto', 'vence', 'plan_tipo', 'plan_fecha', 'plan_proximo', 'plan_estado', 'ultima_eval', 'ultima_visita', 'contacto_fecha', 'contacto_quien', 'contacto_canal', 'contacto_resultado', 'contacto_nota', 'observaciones'];

function direccionSocio(req, deps) {
  exigirDireccion(req, deps);
  const id = texto(req.socio_id);
  const suyas = deps.repo.leer('direccion_venc').filter(e => e.socio_id === id);
  if (!suyas.length) falla('no_existe');
  const hoy = (deps.repo.leer('direccion')[0] || {}).hoy || deps.hoy();
  const u = suyas[suyas.length - 1];
  const p = deps.repo.leer('profe_planilla').find(x => x.socio_id === id);
  const planilla = p ? {} : null;
  if (p) DIR_PLANILLA.forEach(c => { planilla[c] = p[c] || ''; });
  return {
    socio_id: id, nombre: u.nombre, sede: u.sede, profe: u.profe, visita: u.visita, planilla: planilla,
    vencimientos: suyas.slice().reverse().map(e => {
      const f = dirFinal(e, hoy), dias = Math.max(0, diasEntre(e.vencio, e.pago || hoy));
      const estado = f === 'sigue' ? (dias <= DIR_GRACIA ? 'renovo' : e.pausa ? 'volvio' : 'corte') : f === 'pendiente' ? dirEstado(e, hoy) : f;
      return { vencio: e.vencio, pago: e.pago, dias: dias, estado: estado, limite: e.pausa, aviso: e.aviso };
    }),
  };
}
