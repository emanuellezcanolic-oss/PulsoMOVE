// PulsoMOVE · Panel de control: cómo se ve (Emanuel, 30/11/2026).
// Solo arma el HTML. Lo que pasa al tocar un botón vive en app.js (acciones que empiezan con "panel-").
(function (raiz) {
  const SEDES = { bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };
  const ROLES = { profe: 'Profe', kine: 'Kinesiología', recepcion: 'Recepción' };
  const ESTADOS = {
    ninguno: ['🔴', 'No hizo ninguno'], algunos: ['🟡', 'Hizo algunos'], todo: ['✅', 'Hizo todo'],
    nada: ['⚪', 'Nada para hoy'], ausente: ['🏖️', 'Ausente'],
  };
  const ORDEN = ['ninguno', 'algunos', 'todo', 'nada', 'ausente'];
  const dmy = iso => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
  const hora = m => (m == null ? '—' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  const rato = m => (m == null ? '—' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''));

  const fila = (titulo, valor, clase) => `<div class="pc-fila${clase ? ' ' + clase : ''}"><span>${titulo}</span><b>${valor}</b></div>`;
  const barra = (n, total) => `<div class="pc-barra"><i style="width:${total ? Math.round(n / total * 100) : 0}%"></i></div>`;

  function actividad(p) {
    const d = p.dias[p.dias.length - 1], m = p.mes_app;
    if (!p.registra) return fila('App', 'no se registran horas', 'pc-gris');
    const mes = fila('En el mes', m.dias ? `entró ${m.dias} ${m.dias === 1 ? 'día' : 'días'} · usándola ${rato(m.usando)}` : 'no entró a la app', m.dias ? '' : 'pc-mal');
    if (d.entro == null) return fila('App', 'hoy sin actividad registrada', 'pc-gris') + mes;
    return fila('Entró', `${hora(d.entro)} · última ${hora(d.ultima)}`) + fila('Usándola', `${rato(d.usando)} · sin tocar ${rato(d.sin_tocar)}`) + mes;
  }

  function semana(p) {
    const cols = p.rol === 'recepcion' ? ['Tareas'] : ['Planes', 'Correcciones', 'En MOVE'];
    const valores = (d, i) => (p.rol === 'recepcion' ? [d.tareas] : [d.planes, d.correcciones, p.move ? p.move.por_dia[i] : '—']);
    return `<div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Día</th>${cols.map(c => `<th>${c}</th>`).join('')}<th>Entró</th><th>Última</th><th>Usando</th><th>Sin tocar</th></tr></thead><tbody>${p.dias.map((d, i) =>
      `<tr><td>${dmy(d.fecha)}</td>${valores(d, i).map(v => `<td>${v}</td>`).join('')}<td>${hora(d.entro)}</td><td>${hora(d.ultima)}</td><td>${rato(d.usando)}</td><td>${rato(d.sin_tocar)}</td></tr>`).reverse().join('')}</tbody></table></div>`;
  }

  function cuadro(p, data, abierto, esc) {
    const [icono, texto] = ESTADOS[p.estado];
    let cuerpo = '';
    if (p.planes) {
      const total = p.planes.hechos + p.planes.pendientes;
      cuerpo += fila('Planes de hoy', `${p.planes.hechos} de ${total}`) + barra(p.planes.hechos, total)
        + (p.planes.extras ? fila('Extras (no asignados)', `+${p.planes.extras}`) : '')
        + fila('Atrasados', p.planes.atrasados, p.planes.atrasados ? 'pc-mal' : '') + fila('Hechos en el mes', p.planes.mes);
    }
    if (p.move) cuerpo += fila(`Armados en MOVE (al ${dmy(p.move.al)})`, `${p.move.ultimo} ese día · ${p.move.semana} en 7 días`);
    if (p.correcciones) cuerpo += fila('Correcciones', `hoy ${p.correcciones.hoy} · 7 días ${p.correcciones.semana} · quedan ${p.correcciones.abiertas}`);
    if (p.tareas_mes) cuerpo += fila('Tareas del mes', `${p.tareas_mes.hechas} de ${p.tareas_mes.total}`);
    if (p.pedidos_socios) cuerpo += fila('Pedidos de socios sin resolver', p.pedidos_socios);
    if (p.recepcion) {
      const total = p.recepcion.hechas + p.recepcion.pendientes;
      cuerpo += fila('Tareas de recepción hoy', `${p.recepcion.hechas} de ${total}`) + (p.planes ? '' : barra(p.recepcion.hechas, total));
    }
    return `<article class="pc-cuadro pc-${p.estado}${abierto ? ' pc-ancho' : ''}">
      <header><div><b>${esc(p.nombre)}</b><small>${ROLES[p.rol]} · ${esc(SEDES[p.sede] || p.sede || '')}</small></div><span class="pc-estado">${icono} ${texto}${p.ausente ? ' hasta el ' + dmy(p.ausente.hasta) : ''}</span></header>
      ${cuerpo}${actividad(p)}
      <div class="pc-botones"><button class="chip" data-accion="panel-abrir" data-d="${esc(p.dni)}" aria-expanded="${abierto}">${abierto ? 'Cerrar' : 'Ver los 7 días'}</button>
      ${data.puede_activar ? `<button class="chip" data-accion="panel-registrar" data-d="${esc(p.dni)}" data-r="${p.registra ? '' : '1'}">${p.registra ? 'Dejar de registrar horas' : 'Registrar horas'}</button>` : ''}</div>
      ${abierto ? semana(p) : ''}</article>`;
  }

  function resumen(lista) {
    const profes = lista.filter(p => p.planes);
    const suma = (l, f) => l.reduce((n, p) => n + f(p), 0);
    const hechos = suma(profes, p => p.planes.hechos), total = hechos + suma(profes, p => p.planes.pendientes);
    const rec = lista.filter(p => p.recepcion);
    const rh = suma(rec, p => p.recepcion.hechas), rt = rh + suma(rec, p => p.recepcion.pendientes);
    const c = (n, txt, clase) => `<div class="${clase || ''}"><strong>${n}</strong><span>${txt}</span></div>`;
    const cuantos = e => lista.filter(p => p.estado === e).length;
    return `<div class="persona"><div class="cifras">${c(`${hechos}/${total}`, 'planes de hoy')}${c(suma(profes, p => p.correcciones.hoy), 'correcciones hoy')}${c(`${rh}/${rt}`, 'tareas de recepción')}${c(cuantos('todo'), 'hicieron todo', 'bien')}${c(cuantos('algunos'), 'hicieron algunos')}${c(cuantos('ninguno'), 'no hicieron ninguno', cuantos('ninguno') ? 'mal' : 'bien')}</div></div>`;
  }

  // f: { sede: '' (todas) | clave de sede, abierto: dni }
  function vista(data, f, esc) {
    if (!data) return '<div class="cargando">Armando el panel…</div>';
    const lista = data.personas.filter(p => !f.sede || p.sede === f.sede).sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado) || a.nombre.localeCompare(b.nombre));
    const chips = [['', 'Todas las sedes']].concat(Object.keys(SEDES).map(k => [k, SEDES[k]]))
      .map(([k, t]) => `<button class="chip" data-accion="panel-sede" data-s="${k}" aria-pressed="${(f.sede || '') === k}">${t}</button>`).join('');
    const grupo = (titulo, l) => (l.length ? `<section class="grupo"><h2>${titulo} <span class="cuenta">${l.length}</span></h2><div class="pc-grilla">${l.map(p => cuadro(p, data, f.abierto === p.dni, esc)).join('')}</div></section>` : '');
    return `<h1 class="titulo">Panel de control <span>·</span> hoy ${dmy(data.hoy)}</h1>
      <p class="bajada">Cada persona con todo lo suyo, tenga socios en la sede que tenga. La sede del filtro es la de la persona.</p>
      <div class="filtros">${chips}</div>
      ${resumen(lista)}
      ${grupo('Profes y kinesiología', lista.filter(p => p.rol !== 'recepcion'))}
      ${grupo('Recepción', lista.filter(p => p.rol === 'recepcion'))}
      <p class="aclara">Los planes y correcciones salen de lo que cada uno marcó en la app; «Armados en MOVE» es lo que mostraba MOVE en la última lectura. «Usándola» cuenta los minutos en que tocó la pantalla, movió el mouse o escribió; «sin tocar», con la app abierta y quieta o en otra ventana. No ve qué hace fuera de la app: quien está en sala o en MOVE puede estar trabajando igual. El registro de profes y kinesiología empieza el 01/12/2026: antes de esa fecha no hay datos.</p>`;
  }

  raiz.PulsoPanel = { vista };
})(typeof window !== 'undefined' ? window : globalThis);
