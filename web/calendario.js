// Pantalla Calendario: el mes entero y, al tocar un día, quién está en cada sede, quién falta y quién lo cubre.
(function (raiz) {
  const SEDES = { bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };
  const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  const diaSemana = f => (new Date(f + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const nombreMes = m => MESES[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4);
  const otroMes = (m, n) => { const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  const deSede = (sede, x) => !sede || x === sede;

  const TIPOS = { ingreso: 'Ingreso', reevaluacion: 'Reevaluación', otro: 'Turno' };
  const ESTADOS = { agendado: '', hecho: '✅ hecho', no_vino: '🚫 no vino' };
  // Profesionales que se ven (Emanuel, 02/12/2026): los tildados en la barra de arriba; el resto no aparece en ninguna vista
let OCULTOS = [];
const oculto = nombre => OCULTOS.some(o => { const x = String(o).toLowerCase(), y = String(nombre || '').toLowerCase(); return x === y; });
const turnosDe = (C, sede, f) => (C.turnos || []).filter(t => t.fecha === f && deSede(sede, t.sede) && !oculto(t.profe));

  // Se puede mover: quien reserva, un turno de ingreso o reevaluación que todavía no se hizo (o al que no vino)
  const puedeMover = (C, t) => C.puede_reservar && (t.estado === 'agendado' || t.estado === 'no_vino') && t.tipo !== 'otro' && (C.agenda_sedes || []).indexOf(t.sede) >= 0;
  const botonMover = (C, t, esc) => puedeMover(C, t) ? `<button class="boton claro cal-mini" data-accion="cal-reprogramar" data-id="${esc(t.id)}">Reprogramar</button>` : '';

  const botonEditar = (C, t, esc) => C.puede_reservar && t.tipo !== 'otro' ? `<button class="boton claro cal-mini" data-accion="cal-editar" data-id="${esc(t.id)}">✏️ Editar</button>` : '';

  function bloqueTurnos(C, sede, f, esc) {
    const lista = turnosDe(C, sede, f);
    const habil = diaSemana(f) <= 4;
    const enAgenda = !sede || (C.agenda_sedes || []).indexOf(sede) >= 0;
    const reservar = C.puede_reservar && habil && enAgenda && f >= C.hoy;
    if (!lista.length && !reservar) return '';
    const boton = (t, e, txt) => `<button class="boton claro cal-mini" data-accion="cal-estado" data-id="${esc(t.id)}" data-e="${e}" data-socio="${esc(t.socio)}">${txt}</button>`;
    const filas = lista.map(t => `<li class="cal-turno"><span><b>${esc(t.hora)}</b> ${esc(t.socio)} · ${TIPOS[t.tipo] || esc(t.tipo)} · ${esc(t.profe)}${t.nota ? ' · ' + esc(t.nota) : ''}${t.agendo ? ' · agendó ' + esc(t.agendo.split(' ')[0]) : ''} ${ESTADOS[t.estado] || ''}</span>${
      t.guardando ? ' <em>⏳ guardando…</em>' : !(C.puede_reservar || t.mio) ? '' : t.estado === 'agendado'
        ? `<span class="cal-acciones">${f <= C.hoy ? boton(t, 'hecho', 'Hecho') + boton(t, 'no_vino', 'No vino') : ''}${botonEditar(C, t, esc)}${botonMover(C, t, esc)}${C.puede_reservar ? boton(t, 'cancelado', 'Cancelar') : ''}</span>`
        : `<span class="cal-acciones">${botonEditar(C, t, esc)}${botonMover(C, t, esc)}${boton(t, 'agendado', 'Deshacer')}</span>`}</li>`).join('');
    return `<h3>Evaluaciones</h3>${filas ? `<ul class="cal-turnos">${filas}</ul>` : '<p class="aclara">Todavía no hay evaluaciones este día.</p>'}${
      reservar ? `<button class="boton verde" data-accion="cal-reservar" data-f="${f}" data-s="${esc(sede || '')}" data-ss="${esc((C.agenda_sedes || []).join(','))}">➕ Reservar evaluación</button> <span class="aclara">En ${(C.agenda_sedes || []).map(s => SEDES[s] || s).join(' y ')}.</span> <button class="boton claro" data-accion="cal-profe-fuera" data-f="${f}" data-s="${esc(sede || '')}" data-ss="${esc((C.agenda_sedes || []).join(','))}">🌴 Profe de vacaciones</button>` : ''}`;
  }

  function delDia(d, sede) {
    return {
      feriado: d.feriado,
      trabajan: d.trabajan.filter(t => deSede(sede, t.sede)),
      ausentes: d.ausentes.filter(a => !sede || a.sedes.indexOf(sede) >= 0),
      sabado: d.sabado.filter(s => deSede(sede, s.sede)),
      coberturas: d.coberturas.filter(c => deSede(sede, c.sede)),
    };
  }

  function grilla(C, sede, elegido, esc) {
    const fechas = Object.keys(C.dias).sort();
    const huecos = Array(diaSemana(fechas[0])).fill('<div class="cal-hueco"></div>').join('');
    const celdas = fechas.map(f => {
      const d = delDia(C.dias[f], sede);
      const marcas = [
        d.feriado ? '<span class="cal-feriado">🎌 feriado</span>' : '',
        ...d.ausentes.map(a => `<span class="cal-falta">${a.tipo === 'vacaciones' ? '🏖' : '📄'} ${esc(a.nombre.split(' ')[0])}</span>`),
        ...d.sabado.map(s => `<span class="cal-sab${s.ausente ? ' cal-falta' : ''}">${esc(s.nombre.split(' ')[0])}</span>`),
        d.coberturas.length ? `<span class="cal-cob">🔁 ${d.coberturas.length}</span>` : '',
        turnosDe(C, sede, f).length ? `<span class="cal-eval">📋 ${turnosDe(C, sede, f).length}</span>` : '',
      ].join('');
      const clase = [f === C.hoy ? 'hoy' : '', diaSemana(f) > 4 ? 'finde' : ''].join(' ').trim();
      return `<button class="cal-dia ${clase}" data-accion="cal-dia" data-f="${f}" aria-pressed="${f === elegido}" aria-label="${Number(f.slice(8))} de ${nombreMes(C.mes)}"><b>${Number(f.slice(8))}</b>${marcas}</button>`;
    }).join('');
    return `<div class="cal-grilla">${DIAS.map(n => `<div class="cal-cabeza">${n}</div>`).join('')}${huecos}${celdas}</div>`;
  }

  const franja = x => (x.desde ? `${x.desde} a ${x.hasta}` : '');

  function detalle(C, sede, f, esc) {
    const d = delDia(C.dias[f], sede);
    const finde = diaSemana(f) > 4;
    const bloques = [];
    if (d.feriado) bloques.push(`<p class="cal-aviso">🎌 ${esc(d.feriado.nombre)}: ${d.feriado.se_trabaja === 'no' ? 'no se trabaja' : d.feriado.se_trabaja === 'si' ? 'se trabaja' : 'falta definir si se trabaja'}</p>`);
    if (d.ausentes.length) bloques.push(`<h3>No están</h3><ul>${d.ausentes.map(a => `<li><b>${esc(a.nombre)}</b> · ${a.tipo === 'vacaciones' ? '🏖 de vacaciones' : '📄 de licencia'}${finde ? '' : a.cubren.length
      ? ' · cubre ' + a.cubren.map(c => esc(c.nombre) + (franja(c) ? ' (' + franja(c) + ')' : '')).join(', ')
      : ' · <span class="amarillo">sin reemplazo cargado</span>'}</li>`).join('')}</ul>`);
    Object.keys(SEDES).filter(s => deSede(sede, s)).forEach(s => {
      const t = d.trabajan.filter(x => x.sede === s), sab = d.sabado.filter(x => x.sede === s), cob = d.coberturas.filter(x => x.sede === s);
      if (!t.length && !sab.length && !cob.length) return;
      bloques.push(`<h3>${SEDES[s]}</h3><ul>${
        t.map(x => `<li><b>${esc(x.nombre)}</b> · ${franja(x)}${x.cubre ? ` <span class="cal-cubre">${x.clase ? 'clase guiada (' + esc(x.clase) + '), ' : ''}cubre a ${esc(x.cubre)}</span>` : ''}</li>`).join('')
      }${sab.map(x => `<li><b>${esc(x.nombre)}</b> · sábado${x.ausente ? ' <span class="amarillo">está ausente: hay que cambiarlo</span>' : ''}</li>`).join('')
      }${cob.map(x => `<li>🔁 <b>${esc(x.cubre)}</b>${x.titular ? ' cubre a ' + esc(x.titular) : ' hace horas extra'} · ${String(x.horas).replace('.', ',')} h</li>`).join('')}</ul>`);
    });
    return `<section class="cal-detalle"><h2>${DIAS_LARGOS[diaSemana(f)]} ${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]}</h2>${bloqueTurnos(C, sede, f, esc)}${bloques.join('') || '<p class="vacio">No hay nada cargado para este día.</p>'}</section>`;
  }

  // ---- Vistas tipo Google Calendar: día (una columna por profe) y semana (una columna por día), con horas y scroll ----
  const PX = 52;                                   // alto de una hora
  // Un color por persona, siempre el mismo (Estanislao, 14/12/2026: Belén, Sofía y Fer salían las tres en verde)
  const COLOR_DE = { agustina: '#039be5', belen: '#2e7d32', camila: '#e67c73', emanuel: '#8e24aa', enzo: '#f4511e', estefania: '#3f51b5', fer: '#795548',
    hugo: '#c49000', javier: '#d50000', juana: '#ad1457', santiago: '#616161', sofia: '#ec407a', sol: '#00838f' };
  const PALETA = ['#1a237e', '#ff8f00', '#4a148c', '#006064', '#bf360c', '#37474f', '#880e4f', '#5d4037'];   // para quien se sume al equipo
  const hm = h => { const p = String(h || '0:0').split(':'); return Number(p[0]) * 60 + Number(p[1] || 0); };
  const sumar = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const lunesDe = f => sumar(f, -diaSemana(f));
  const durDe = t => (t.tipo === 'reevaluacion' ? 45 : 60);
  const sinTilde = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  const mismo = (a, b) => { const x = sinTilde(a), y = sinTilde(b); return !!x && !!y && (x === y || x.indexOf(y) === 0 || y.indexOf(x) === 0); };
  const corto = f => Number(f.slice(8)) + ' ' + MESES[Number(f.slice(5, 7)) - 1].slice(0, 3);

  function colorDeNombres(nombres) {
    const usados = [], dados = [];
    nombres.slice().sort().forEach(n => {
      if (dados.some(d => mismo(d[0], n))) return;
      let color = COLOR_DE[sinTilde(n).split(' ')[0]];
      if (!color || usados.indexOf(color) >= 0) color = PALETA.find(c => usados.indexOf(c) < 0) || PALETA[dados.length % PALETA.length];
      usados.push(color); dados.push([n, color]);
    });
    return n => { const d = dados.find(x => mismo(x[0], n)); return d ? d[1] : '#616161'; };
  }

  function colores(C) {
    const nombres = [];
    (C.turnos || []).forEach(t => nombres.push(t.profe));
    Object.keys(C.dias).forEach(f => C.dias[f].trabajan.forEach(x => nombres.push(x.nombre)));
    return colorDeNombres(nombres);
  }

  function ubicar(lista) {
    lista.sort((a, b) => a.ini - b.ini || a.fin - b.fin);
    const grupos = []; let g = null, fin = -1;
    lista.forEach(e => { if (!g || e.ini >= fin) { g = []; grupos.push(g); fin = -1; } g.push(e); fin = Math.max(fin, e.fin); });
    grupos.forEach(gr => {
      const cols = [];
      gr.forEach(e => { let i = cols.findIndex(x => x <= e.ini); if (i < 0) { i = cols.length; cols.push(0); } cols[i] = e.fin; e.col = i; });
      gr.forEach(e => { e.cols = cols.length; });
    });
    return lista;
  }

  function rango(C, fechas, sede) {
    let a = 7, b = 22;
    fechas.forEach(f => {
      turnosDe(C, sede, f).forEach(t => { a = Math.min(a, Math.floor(hm(t.hora) / 60)); b = Math.max(b, Math.ceil((hm(t.hora) + durDe(t)) / 60)); });
      (C.dias[f] ? C.dias[f].trabajan : []).filter(x => deSede(sede, x.sede) && !oculto(x.nombre)).forEach(x => { a = Math.min(a, Math.floor(hm(x.desde) / 60)); b = Math.max(b, Math.ceil(hm(x.hasta) / 60)); });
    });
    return [a, Math.min(b, 24)];
  }

  function bloqueEvento(e, color, h0, esc, conProfe) {
    const t = e.t;
    const top = (e.ini - h0 * 60) * PX / 60, alto = Math.max((e.fin - e.ini) * PX / 60 - 2, 20);
    const ancho = 100 / e.cols;
    const estado = t.estado === 'hecho' ? ' cal-ev-hecho' : t.estado === 'no_vino' ? ' cal-ev-nov' : '';
    return `<button class="cal-ev${estado}" data-accion="cal-evento" data-id="${esc(t.id)}" style="top:${top}px;height:${alto}px;left:calc(${e.col * ancho}% + 1px);width:calc(${ancho}% - 3px);background:${color}" title="${esc(t.hora + ' ' + t.socio + ' · ' + (TIPOS[t.tipo] || t.tipo) + ' · ' + t.profe + (t.agendo ? ' · agendó ' + t.agendo : ''))}"><b>${esc(t.hora)}</b> ${esc(t.socio)}<span>${TIPOS[t.tipo] || esc(t.tipo)}${conProfe ? ' · ' + esc(String(t.profe).split(' ')[0]) : ''}${ESTADOS[t.estado] ? ' ' + ESTADOS[t.estado] : ''}</span>${t.agendo ? `<span>Agendó ${esc(t.agendo.split(' ')[0])}</span>` : ''}</button>`;
  }

  // Las coberturas se ven como un bloque en su horario, en Día y en Semana (Emanuel, 28/12/2026: no le aparecía que tenía que cubrir)
  const coberturasDe = (C, sede, f) => (C.dias[f] ? delDia(C.dias[f], sede).trabajan : []).filter(x => x.cubre && x.desde && !oculto(x.nombre));

  function bloqueCobertura(e, f, color, h0, esc) {
    const x = e.c, ancho = 100 / e.cols;
    const top = (e.ini - h0 * 60) * PX / 60, alto = Math.max((e.fin - e.ini) * PX / 60 - 2, 20);
    const texto = x.nombre.split(' ')[0] + (x.clase ? ' da clase, cubre a ' : ' cubre a ') + x.cubre.split(' ')[0];
    return `<button class="cal-ev cal-ev-cubre" data-accion="cal-nav" data-modo="dia" data-d="${f}" style="top:${top}px;height:${alto}px;left:calc(${e.col * ancho}% + 1px);width:calc(${ancho}% - 3px);background:${color};border:2px dashed #fff" title="${esc(x.desde + ' a ' + x.hasta + ' · ' + texto)}"><b>🔁 ${esc(x.desde)}</b> ${esc(texto)}<span>hasta ${esc(x.hasta)}</span></button>`;
  }

  function columna(C, f, turnos, trabajo, h0, h1, sede, colorDe, esc, conProfe, cubre) {
    const evs = ubicar(turnos.map(t => ({ t: t, ini: hm(t.hora), fin: hm(t.hora) + durDe(t) }))
      .concat((cubre || []).map(c => ({ c: c, ini: hm(c.desde), fin: hm(c.hasta) }))));
    const fondo = (trabajo || []).map(x => `<div class="cal-turno-bg" style="top:${(hm(x.desde) - h0 * 60) * PX / 60}px;height:${(hm(x.hasta) - hm(x.desde)) * PX / 60}px"></div>`).join('');
    const ahora = new Date();
    const linea = f === C.hoy && ahora.getHours() >= h0 && ahora.getHours() < h1
      ? `<div class="cal-ahora" style="top:${(ahora.getHours() * 60 + ahora.getMinutes() - h0 * 60) * PX / 60}px"></div>` : '';
    return `<div class="cal-col${f === C.hoy ? ' hoy' : ''}${trabajo ? ' con-turnos' : ''}" data-accion="cal-hueco" data-f="${f}" data-s="${esc(sede || '')}" style="height:${(h1 - h0) * PX}px">${fondo}${evs.map(e => e.c ? bloqueCobertura(e, f, colorDe(e.c.nombre), h0, esc) : bloqueEvento(e, colorDe(e.t.profe), h0, esc, conProfe)).join('')}${linea}</div>`;
  }

  function eje(h0, h1) {
    let s = '';
    for (let h = h0; h < h1; h++) s += `<div class="cal-hora" style="height:${PX}px"><span>${h > h0 ? String(h).padStart(2, '0') + ':00' : ''}</span></div>`;
    return `<div class="cal-eje">${s}</div>`;
  }

  function armar(cols, cabeceras, extra, h0, h1) {
    const hoy = new Date();
    const ini = Math.max(0, (Math.min(Math.max(hoy.getHours() - 1, 8), 9) - h0) * PX);
    const plantilla = `grid-template-columns: 54px repeat(${cols.length}, minmax(118px, 1fr))`;
    return `<div class="cal-scroll" data-ini="${ini}"><div class="cal-cab" style="${plantilla}"><div class="cal-cab-esq"></div>${cabeceras.join('')}</div>${
      extra ? `<div class="cal-dia-entero" style="${plantilla}"><div class="cal-cab-esq"></div>${extra.join('')}</div>` : ''
    }<div class="cal-cuerpo" style="${plantilla}">${eje(h0, h1)}${cols.join('')}</div></div>`;
  }

  function chipsAusentes(d, esc) {
    return (d.feriado ? `<span class="cal-feriado">🎌 ${esc(d.feriado.nombre)}</span>` : '') +
      d.ausentes.map(a => `<span class="cal-falta">${a.tipo === 'vacaciones' ? '🏖' : '📄'} ${esc(a.nombre.split(' ')[0])}</span>`).join('');
  }

  function vistaSemana(C, sede, f, esc) {
    const lunes = lunesDe(f), fechas = [0, 1, 2, 3, 4, 5, 6].map(n => sumar(lunes, n));
    const [h0, h1] = rango(C, fechas, sede), color = colores(C);
    const cab = fechas.map(x => `<button class="cal-cab-dia${x === C.hoy ? ' hoy' : ''}${x === f ? ' elegido' : ''}" data-accion="cal-nav" data-modo="dia" data-d="${x}"><small>${DIAS[diaSemana(x)]}</small><b>${Number(x.slice(8))}</b></button>`);
    const extra = fechas.map(x => `<div class="cal-dia-celda">${C.dias[x] ? chipsAusentes(delDia(C.dias[x], sede), esc) : ''}</div>`);
    const cols = fechas.map(x => columna(C, x, turnosDe(C, sede, x), null, h0, h1, sede, color, esc, true, coberturasDe(C, sede, x)));
    return armar(cols, cab, extra, h0, h1);
  }

  function vistaDia(C, sede, f, esc) {
    const d = C.dias[f] ? delDia(C.dias[f], sede) : { feriado: null, trabajan: [], ausentes: [], sabado: [], coberturas: [] };
    const cols = [];
    const poner = (nombre, trabajo) => {
      let c = cols.find(x => mismo(x.nombre, nombre));
      if (!c) { c = { nombre: nombre, trabajo: [], turnos: [] }; cols.push(c); }
      if (trabajo) c.trabajo.push(trabajo);
      return c;
    };
    d.trabajan.filter(x => !oculto(x.nombre)).forEach(x => poner(x.nombre, x));
    d.sabado.filter(x => !x.ausente && !oculto(x.nombre)).forEach(x => poner(x.nombre, null));
    turnosDe(C, sede, f).forEach(t => poner(t.profe, null).turnos.push(t));
    const aviso = d.feriado || d.ausentes.length ? `<div class="cal-dia-celda">${chipsAusentes(d, esc)}</div>` : '';
    if (!cols.length) return `<p class="vacio">${OCULTOS.length ? 'No hay nadie para mostrar con los profesionales tildados.' : 'Nadie tiene horario ni evaluaciones este día.'}</p>${aviso}`;
    const [h0, h1] = rango(C, [f], sede), color = colores(C);
    const cab = cols.map(c => `<div class="cal-cab-prof"><i style="background:${color(c.nombre)}"></i>${esc(c.nombre.split(' ')[0])}<small>${c.trabajo.length ? c.trabajo.map(x => x.desde + '–' + x.hasta).join(' · ') : ''}</small></div>`);
    const html = cols.map(c => columna(C, f, c.turnos, c.trabajo.length ? c.trabajo : null, h0, h1, sede, () => color(c.nombre), esc, false, coberturasDe(C, sede, f).filter(x => mismo(x.nombre, c.nombre))));
    return armar(html, cab, aviso ? [`<div class="cal-dia-celda" style="grid-column: 2 / -1">${chipsAusentes(d, esc)}</div>`] : null, h0, h1);
  }

  function detalleTurno(C, id, esc) {
    const t = (C.turnos || []).find(x => x.id === id);
    if (!t) return '';
    const boton = (e, txt) => `<button class="boton claro cal-mini" data-accion="cal-estado" data-id="${esc(t.id)}" data-e="${e}" data-socio="${esc(t.socio)}">${txt}</button>`;
    const puede = !t.guardando && (C.puede_reservar || t.mio);
    return `<h3>${esc(t.socio)}</h3><p>${DIAS_LARGOS[diaSemana(t.fecha)]} ${Number(t.fecha.slice(8))} de ${MESES[Number(t.fecha.slice(5, 7)) - 1]} · <b>${esc(t.hora)}</b></p>
      <p>${TIPOS[t.tipo] || esc(t.tipo)} · ${esc(t.profe)} · ${esc(SEDES[t.sede] || t.sede)} ${ESTADOS[t.estado] || ''}</p>${t.nota ? `<p class="aclara">${esc(t.nota)}</p>` : ''}${t.agendo ? `<p class="aclara">Lo agendó ${esc(t.agendo)}.</p>` : ''}
      <div class="cal-acciones">${!puede ? '' : t.estado === 'agendado' ? (t.fecha <= C.hoy ? boton('hecho', 'Hecho') + boton('no_vino', 'No vino') : '') + botonEditar(C, t, esc) + botonMover(C, t, esc) + (C.puede_reservar ? boton('cancelado', 'Cancelar') : '') : botonEditar(C, t, esc) + botonMover(C, t, esc) + boton('agendado', 'Deshacer')}
      <button class="boton claro cal-mini" data-accion="cerrar-dialogo">Cerrar</button></div>`;
  }

  const tituloRango = (modo, C, f) => {
    if (modo === 'dia') return `${DIAS_LARGOS[diaSemana(f)]} ${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]} ${f.slice(0, 4)}`;
    if (modo === 'semana') { const l = lunesDe(f), d = sumar(l, 6); return `${corto(l)} – ${corto(d)} ${d.slice(0, 4)}`; }
    return nombreMes(C.mes);
  };

  // Barra de arriba, como la de Google: Hoy, flechas, título y Día / Semana / Mes
  function barra(C, modo, f) {
    const paso = modo === 'dia' ? 1 : 7;
    const nav = modo === 'mes'
      ? `<button class="boton claro" data-accion="cal-mes" data-m="${C.hoy.slice(0, 7)}">Hoy</button><button class="boton claro" data-accion="cal-mes" data-m="${otroMes(C.mes, -1)}" aria-label="Mes anterior">‹</button><button class="boton claro" data-accion="cal-mes" data-m="${otroMes(C.mes, 1)}" aria-label="Mes siguiente">›</button>`
      : `<button class="boton claro" data-accion="cal-nav" data-d="${C.hoy}">Hoy</button><button class="boton claro" data-accion="cal-nav" data-d="${sumar(f, -paso)}" aria-label="Anterior">‹</button><button class="boton claro" data-accion="cal-nav" data-d="${sumar(f, paso)}" aria-label="Siguiente">›</button>`;
    const modos = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']].map(([k, n]) => `<button class="chip" data-accion="cal-modo" data-modo="${k}" aria-pressed="${modo === k}">${n}</button>`).join('');
    return `<div class="cal-barra"><div class="cal-nav">${nav}</div><b class="cal-titulo">${tituloRango(modo, C, f)}</b><div class="cal-modos">${modos}</div></div>`;
  }

  // Los profesionales de la sede elegida, para tildarlos o destildarlos (cada uno con su color)
  function panelProfes(C, sede, esc) {
    const nombres = [];
    const sumarN = n => { if (n && !nombres.some(x => x.toLowerCase() === String(n).toLowerCase())) nombres.push(n); };
    (C.turnos || []).filter(t => deSede(sede, t.sede)).forEach(t => sumarN(t.profe));
    Object.keys(C.dias).forEach(f => C.dias[f].trabajan.filter(x => deSede(sede, x.sede)).forEach(x => sumarN(x.nombre)));
    nombres.sort((a, b) => a.localeCompare(b));
    if (nombres.length < 2) return '';
    const color = colores(C);
    const items = nombres.map(n => `<label class="cal-prof"><input type="checkbox" data-accion="cal-prof" data-p="${esc(n)}"${oculto(n) ? '' : ' checked'}><i style="background:${color(n)}"></i>${esc(n)}</label>`).join('');
    return `<div class="cal-profes" role="group" aria-label="Profesionales"><span class="aclara">Profesionales</span>${items}<button class="chip" data-accion="cal-prof-todos">Todos</button><button class="chip" data-accion="cal-prof-nadie">Ninguno</button></div>`;
  }

  // C = lo que devuelve calendario_ver; sede '' = todas; modo: dia | semana | mes (sin modo, el mes de siempre)
  function vista(C, sede, elegido, esc, modo, ocultos) {
    if (!C) return '<div class="cargando">Cargando…</div>';
    OCULTOS = ocultos || [];
    if (C.solo) sede = '';   // el servidor ya mandó solo lo que le corresponde (28/12/2026)
    modo = modo || 'mes';
    const f = C.dias[elegido] ? elegido : (C.dias[C.hoy] ? C.hoy : C.mes + '-01');
    const chips = C.solo ? '' : [['', 'Todas las sedes']].concat(Object.keys(SEDES).map(k => [k, SEDES[k]]))
      .map(([k, n]) => `<button class="chip" data-accion="cal-sede" data-s="${k}" aria-pressed="${sede === k}">${n}</button>`).join('');
    const cabeza = `<h1 class="titulo">Calendario</h1>
      ${C.puede_franjas ? '<button class="boton claro" data-accion="cal-franjas">🕒 Horas para evaluar</button>' : ''}
      ${chips ? `<div class="filtros">${chips}</div>` : ''}${panelProfes(C, sede, esc)}${barra(C, modo, f)}`;
    if (modo === 'mes') {
      return `${cabeza}<p class="bajada">Tocá un día para ver el detalle y reservar.</p>${grilla(C, sede, f, esc)}${detalle(C, sede, f, esc)}`;
    }
    const grande = modo === 'dia' ? vistaDia(C, sede, f, esc) : vistaSemana(C, sede, f, esc);
    return `${cabeza}<div class="cal-agenda">${grande}</div>${modo === 'dia' ? detalle(C, sede, f, esc) : ''}`;
  }

  raiz.PulsoCalendario = { vista, detalleTurno, lunesDe, sumar, colorDeNombres };
})(typeof window !== 'undefined' ? window : globalThis);
