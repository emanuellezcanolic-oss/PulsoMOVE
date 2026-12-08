// PulsoMOVE · El día de cada una (Emanuel, 08/12/2026): todo lo registrado en un día, lado a lado. Se abre desde Rendimiento.
(function () {
  const CANAL = { AU: 'Audio', MP: 'Mensaje personal', MG: 'Mensaje general', LL: 'Llamada', PR: 'En persona', 'SIN CONTACTO': 'Sin contacto' };
  const ANIMO = { 1: '😞', 2: '🙁', 3: '😐', 4: '🙂', 5: '😄' };
  const dm = f => f.slice(8, 10) + '/' + f.slice(5, 7);
  const minutos = m => (m == null ? '—' : m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min');
  const correr = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  function barraFecha(fecha, hoy, esc) {
    return `<div class="filtros">
      <button class="chip" data-accion="dia-fecha" data-f="${esc(correr(fecha, -1))}">‹ Día anterior</button>
      <input type="date" class="dia-fecha" value="${esc(fecha)}" max="${esc(hoy)}" aria-label="Día">
      ${fecha < hoy ? `<button class="chip" data-accion="dia-fecha" data-f="${esc(correr(fecha, 1))}">Día siguiente ›</button><button class="chip" data-accion="dia-fecha" data-f="${esc(hoy)}">Hoy</button>` : ''}
    </div>`;
  }

  function tabla(P, esc, sedes) {
    const marca = t => (t.estado === 'hecha' ? '✅ ' + t.hora : t.estado === 'falta' ? '❌ no' : '—');
    const caja = k => p => (p.caja ? p.caja[k] : '—');
    const grupos = [
      ['Turno', [['Fichó (entrada a salida)', p => (p.entrada ? p.entrada + (p.salida ? ' a ' + p.salida : '') : '—')], ['Apertura del turno', p => marca(p.apertura)], ['Cierre del turno', p => marca(p.cierre)], ['Usando la app', p => minutos(p.usando)]]],
      ['Tareas y contactos', [['Tareas hechas', p => p.n.tareas], ['Pendientes ahora', p => (p.n.pendientes == null ? '—' : p.n.pendientes)], ['Mensajes enviados (texto o audio)', p => p.n.mensajes], ['De esos, audios', p => p.n.audios], ['Llamadas', p => p.n.llamadas], ['Hablado en persona', p => p.n.en_persona], ['Socios que reservaron, vuelven o pagan', p => p.n.reservaron]]],
      ['Calendario y consultas', [['Agendó en el calendario', p => (p.n.agendados ? p.n.agendados + (p.n.agendados_ingreso ? ` (${p.n.agendados_ingreso} de ingreso)` : '') : 0)], ['Avisos de turno', p => p.n.avisos_turno], ['Consultas anotadas', p => p.n.consultas], ['Días de prueba', p => p.n.pruebas], ['Reseñas pedidas', p => p.n.resenas], ['Referidos', p => p.n.referidos]]],
      ['Su caja en MOVE', [['Cobros de planes', caja('planes')], ['Nuevos ingresos', caja('nuevos')], ['Renovaciones', caja('renovaciones')], ['Ventas de mostrador', caja('mostrador')]]],
    ];
    return `<div class="envoltura-tabla"><table class="tabla compacta dia-tabla"><thead><tr><th></th>${P.map(p => `<th>${esc(p.nombre.split(' ')[0])}<br><small>${esc(sedes[p.sede] || '')}</small></th>`).join('')}</tr></thead><tbody>
      ${grupos.map(([titulo, filas]) => `<tr class="dia-grupo"><th colspan="${P.length + 1}">${titulo}</th></tr>${filas.map(([n, f]) => `<tr><td>${n}</td>${P.map(p => `<td class="num">${esc(String(f(p)))}</td>`).join('')}</tr>`).join('')}`).join('')}
    </tbody></table></div>`;
  }

  function persona(p, esc, sedes) {
    const horas = [];
    for (let h = 6; h <= 22; h++) horas.push({ h: h, n: p.horas[h] || 0 });
    const max = Math.max(1, ...horas.map(x => x.n));
    const dijo = p.dijo ? [p.dijo.comentario, p.dijo.lo_mejor].concat(Object.keys(p.dijo.respuestas || {}).map(k => p.dijo.respuestas[k])).filter(x => typeof x === 'string' && x.trim()) : [];
    return `<details class="bloque dia-persona"><summary><b>${esc(p.nombre)}</b> · ${esc(sedes[p.sede] || '')} · ${p.n.acciones} ${p.n.acciones === 1 ? 'acción anotada' : 'acciones anotadas'}${p.dijo ? ' · cerró con ' + (ANIMO[p.dijo.animo] || '') : ''}</summary>
      ${p.dijo ? `<p class="dia-dijo"><b>Lo que contó al cerrar:</b> ${dijo.length ? dijo.map(x => '«' + esc(x) + '»').join(' · ') : 'sin comentarios'}</p>` : '<p class="aclara">No hizo el cierre de turno en la app.</p>'}
      <h3 class="sub-bloque">Acciones por hora</h3>
      <div class="barras" style="height:90px">${horas.map(x => `<div class="barra" title="De ${x.h} a ${x.h + 1} h: ${x.n}"><span class="barra-num">${x.n || ''}</span><i style="height:${Math.round(x.n / max * 100)}%"></i><em>${x.h}</em></div>`).join('')}</div>
      ${p.huecos.length ? `<p class="aclara">Ratos de una hora o más sin nada anotado: ${p.huecos.map(h => `<span class="hueco">${esc(h.desde)} a ${esc(h.hasta)}</span>`).join(' ')}. Puede haber estado atendiendo: sirve para preguntar en qué se le fue.</p>` : ''}
      ${p.tipos.length ? `<h3 class="sub-bloque">En qué tipo de tareas</h3><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Tarea</th><th>Marcas</th><th>Con la tarjeta abierta</th></tr></thead><tbody>${p.tipos.map(t => `<tr><td>${esc(t.tipo)}</td><td class="num">${t.n}</td><td class="num">${t.segundos ? minutos(Math.max(1, Math.round(t.segundos / 60))) : '—'}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${p.acciones.length ? `<h3 class="sub-bloque">Todo lo que hizo, en orden</h3><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Hora</th><th>Qué</th><th>Socio</th><th>Cómo quedó</th></tr></thead><tbody>${p.acciones.map(a => `<tr><td>${esc(a.hora)}</td><td>${esc(a.que)}</td><td>${esc(a.socio)}</td><td>${esc([CANAL[a.como] || a.como, a.resultado].filter(Boolean).join(' · '))}${a.detalle ? `<br><small>${esc(a.detalle)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="aclara">Sin acciones anotadas ese día.</p>'}
    </details>`;
  }

  // ¿hay algo de esa persona ese día? (fichó, anotó algo, cobró o tenía turno)
  const estuvo = p => !!(p.entrada || p.n.acciones || p.n.tareas || p.caja || p.usando || p.dijo || p.apertura.estado !== 'sin');

  function vista(R, fecha, esc, sedes) {
    if (!R || R.fecha !== fecha) return `<h1 class="titulo">El día <span>·</span> ${dm(fecha)}</h1><div class="cargando">Juntando lo del día…</div>`;
    const si = R.personas.filter(estuvo), no = R.personas.filter(p => !estuvo(p));
    return `${barraFecha(R.fecha, R.hoy, esc)}
      <h1 class="titulo">El día <span>·</span> ${dm(R.fecha)}${R.fecha === R.hoy ? ' (hoy, en curso)' : ''}</h1>
      ${R.sedes.length ? `<div class="datos">${R.sedes.map(s => `<div class="dato"><strong>${s.nuevos} · ${s.renovaciones}</strong><span>${esc(sedes[s.sede] || s.sede)}: nuevos · renovaciones</span><em>${s.mostrador} ventas de mostrador</em></div>`).join('')}</div>` : '<p class="aclara">Todavía no hay caja de MOVE cargada para este día.</p>'}
      ${si.length ? tabla(si, esc, sedes) + si.map(p => persona(p, esc, sedes)).join('') : '<div class="vacio">Nadie de recepción dejó nada ese día.</div>'}
      ${si.length && no.length ? `<p class="aclara">Sin nada ese día: ${no.map(p => esc(p.nombre.split(' ')[0])).join(', ')}.</p>` : ''}
      <p class="aclara">Solo figura lo anotado en la app y lo cobrado en MOVE: atender el mostrador o escribir por WhatsApp sin anotarlo no aparece. La caja se carga a la mañana y a la noche, y cuenta para quien la abrió. La hora de fichada llega al día siguiente.</p>`;
  }

  window.PulsoDia = { vista: vista };
})();
