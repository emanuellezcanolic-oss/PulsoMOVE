// PulsoMOVE · Pendientes con socios: cómo se ven y qué pasa al tocar (Emanuel, 25/11/2026). El servidor está en apps-script/Pendientes.js.
// app.js lo crea con lo que necesita (cliente, estado E, esc, aviso, falla, dialogo, tiene, recargar) y le pasa las acciones que empiezan con "pds-".
(function (raiz) {
  const SEDES = { bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };
  const dmy = iso => (iso ? String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7) : '');
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
  const EJEMPLOS = ['Cambiar la fecha de la evaluación', 'Marcarle la planificación', 'Ajustarle un ejercicio que le molesta', 'Pasarle la rutina para hacer en casa'];

  function cuandoTxt(p) {
    const partes = ['Lo pidió el ' + dmy(p.desde) + (p.creado_rol === 'recepcion' ? ' (lo anotó ' + String(p.creado_nombre || '').split(' ')[0] + ', de recepción)' : '')];
    if (p.derivado_de_nombre) partes.push('te lo pasó ' + String(p.derivado_de_nombre).split(' ')[0]);
    if (p.limite) partes.push(p.limite < p.hoy ? 'tenía fecha el ' + dmy(p.limite) : 'para el ' + dmy(p.limite));
    return partes.join(' · ');
  }

  // Busca el socio por lo escrito en el campo: nombre exacto, «nombre (n.° id)» o una sola coincidencia
  function elegirSocio(socios, valor) {
    const q = String(valor || '').trim().toLowerCase();
    if (!q) return null;
    const exacto = socios.filter(s => s.etiqueta.toLowerCase() === q);
    if (exacto.length === 1) return exacto[0];
    const par = socios.filter(s => q.length > 2 && s.etiqueta.toLowerCase().indexOf(q) >= 0);
    return par.length === 1 ? par[0] : null;
  }

  function conEtiquetas(socios) {
    const n = {};
    socios.forEach(s => { n[s.nombre] = (n[s.nombre] || 0) + 1; });
    return socios.map(s => Object.assign({}, s, { etiqueta: n[s.nombre] > 1 ? `${s.nombre} (n.° ${s.socio_id})` : s.nombre }));
  }

  // Las mismas categorías que valida el servidor (PS_CATEGORIAS)
  const CATEGORIAS = [['mensaje', 'Mandarle un mensaje a un socio', 'si'], ['turno', 'Coordinar un turno o una evaluación', 'si'], ['cobro', 'Cobro o renovación', 'si'],
    ['sede', 'Materiales, limpieza o algo de la sede', 'no'], ['otro', 'Otra cosa', 'opcional']];

  function crear(c) {
    const { cliente, E, esc, aviso, falla, dialogo, tiene, recargar } = c;

    // ---------- Bloque del profe: «📌 Pendientes con socios» ----------
    function tarjeta(p, hoy) {
      const v = Object.assign({ hoy: hoy }, p);
      return `<article class="pds-item${p.atrasado ? ' pds-atrasado' : ''}${p.vence_hoy ? ' pds-hoy' : ''}"><div class="pds-cab"><b>${esc(p.socio_nombre)}</b><span class="aclara">${esc(cuandoTxt(v))}</span></div>
        <p class="pds-que">“${esc(p.que)}”</p>
        ${p.atrasado ? `<p class="aclara pds-aviso">Lleva ${plural(p.dias_habiles, 'día hábil', 'días hábiles')} esperando: coordinación ya lo ve. Si no corresponde, marcalo así y listo.</p>` : ''}
        ${p.es_plan && p.puede_derivar ? '<p class="aclara">Si es un plan de otro profe que hacés vos, anotalo también en «➕ Hice el plan de un socio de otro profe» así te cuenta.</p>' : ''}
        <div class="botones"><button class="boton verde" data-accion="pds-hecho" data-id="${esc(p.id)}">✅ Hecho</button>
          <button class="boton claro" data-accion="pds-no" data-id="${esc(p.id)}">No corresponde</button>
          ${p.puede_derivar ? `<button class="boton claro" data-accion="pds-derivar" data-id="${esc(p.id)}">Pasárselo a ${esc(p.puede_derivar)}</button>` : ''}</div></article>`;
    }

    // Lo que le pedí a otro: para no perderlo de vista (30/11/2026)
    function pedidosAOtros(lista) {
      const como = p => (p.estado === 'pendiente' ? '⏳ pendiente' : p.estado === 'hecho' ? '✅ hecho el ' + dmy(p.resuelto) : (p.para === 'recepcion' ? '🚫 no se pudo: ' : '🚫 no corresponde: ') + p.motivo);
      return `<ul class="pl-contactos">${lista.map(p => `<li><b>${esc(p.socio_nombre || p.categoria_nombre)}</b> ${esc(p.que)} <small>→ ${esc(String(p.profe_nombre).split(' ')[0])} · ${esc(como(p))}</small></li>`).join('')}</ul>`;
    }

    // Lo que pediste a otros se muestra solo mientras está pendiente: lo resuelto ya no ocupa la pantalla (Emanuel, 30/12/2026)
    const sinResolver = P => ((P && P.pedidos) || []).filter(p => p.estado === 'pendiente');

    function bloqueProfe(M, hoy) {
      const P = M && M.pendientes_socio;
      if (!P) return '';
      const abiertos = P.abiertos || [], hechos = P.resueltos_hoy || [];
      const dueno = {};
      (M.extra || []).forEach(s => { if (s.profe) dueno[s.socio_id] = s.profe; });
      const lista = abiertos.map(p => tarjeta(Object.assign({}, p, { puede_derivar: dueno[p.socio_id] ? dueno[p.socio_id].split(' ')[0] : '' }), hoy)).join('');
      return `<section class="grupo pds"><h2>📌 Pendientes con socios <span class="cuenta">${abiertos.length || 'al día'}</span></h2>
        <p class="intro-grupo">Lo que un socio te pidió y no querés olvidarte. Aparece todos los días hasta que lo marques «Hecho». No te baja nada mientras está pendiente y, cuando lo resolvés, suma como tarea hecha.</p>
        ${lista || '<div class="vacio">No tenés pedidos de socios pendientes. 🙌</div>'}
        ${sinResolver(P).length ? `<details class="catalogo" open><summary>Lo que pediste a otros (${sinResolver(P).length})</summary>${pedidosAOtros(sinResolver(P))}</details>` : ''}
        ${hechos.length ? `<details class="catalogo"><summary>Resueltos hoy (${hechos.length})</summary>${hechos.map(p => `<div class="hecha-fila"><span><b>${esc(p.socio_nombre)}</b> · ${p.estado === 'hecho' ? '✅ Hecho' : '🚫 No corresponde: ' + esc(p.motivo)} · “${esc(p.que)}”</span>
          <button class="boton claro" data-accion="pds-deshacer" data-id="${esc(p.id)}">Deshacer</button></div>`).join('')}</details>` : ''}
        <div class="fila-accion"><button class="boton claro" data-accion="pds-anotar">➕ Anotar un pedido</button><button class="boton claro" data-accion="pds-recepcion">📨 Pedirle algo a recepción</button>${P.hechos_mes ? `<span class="aclara">Este mes resolviste ${plural(P.hechos_mes, 'pedido', 'pedidos')}.</span>` : ''}</div></section>`;
    }

    // Panel lateral del profe: quién pidió qué, y anotar uno nuevo sin bajar hasta el final (Emanuel, 26/11/2026)
    function bloqueLado(M) {
      const P = M && M.pendientes_socio;
      if (!P) return '';
      const abiertos = P.abiertos || [];
      return `<div class="persona pds-lado"><b>📌 Pedidos</b>
        ${abiertos.length ? `<ul class="pl-contactos">${abiertos.map(p => `<li><b>${esc(p.socio_nombre)}</b> ${esc(p.que)}${p.limite ? ` <small>(para el ${esc(dmy(p.limite))})</small>` : ''}</li>`).join('')}</ul>` : '<span class="turno">¿Un socio te pidió algo? Anotalo con su nombre y para cuándo.</span>'}
        ${sinResolver(P).length ? `<span class="turno">Pediste a otros:</span>${pedidosAOtros(sinResolver(P))}` : ''}
        <button class="boton verde ancho" data-accion="pds-recepcion">📨 Pedirle algo a recepción</button>
        <button class="boton claro ancho" data-accion="pds-anotar">➕ Anotar un pedido de un socio</button></div>`;
    }

    // ---------- Recepción: lo que le pidieron los profes (14/12/2026) ----------
    function bloqueRecepcion(R) {
      if (!R || !((R.abiertos || []).length || (R.resueltos_hoy || []).length)) return '';
      const abiertos = R.abiertos || [], hechos = R.resueltos_hoy || [];
      // Las correcciones de planilla van aparte y de a 8, para que no tapen las tareas del día (27/12/2026)
      const deProfes = abiertos.filter(p => p.categoria !== 'planilla'), planilla = abiertos.filter(p => p.categoria === 'planilla');
      const tarjetaRec = p => `<article class="pds-item${p.atrasado ? ' pds-atrasado' : ''}${p.vence_hoy ? ' pds-hoy' : ''}"><div class="pds-cab"><b>Pedido de ${esc(String(p.creado_nombre).split(' ')[0])}</b><span class="aclara">${esc(p.categoria_nombre)} · ${esc(dmy(p.desde))}${p.limite ? ' · para el ' + esc(dmy(p.limite)) : ''}</span></div>
        ${p.socio_nombre ? `<p class="pds-que"><b>${esc(p.socio_nombre)}</b></p>` : ''}<p class="pds-que">“${esc(p.que)}”</p>
        <div class="botones"><button class="boton verde" data-accion="pds-hecho" data-id="${esc(p.id)}">✅ Hecho</button>
          <button class="boton claro" data-accion="pds-no" data-id="${esc(p.id)}">No se pudo</button></div></article>`;
      const deLaPlanilla = !planilla.length ? '' : `<section class="grupo pds pds-recepcion"><h2>📋 Corregir en la planilla de Pulso <span class="cuenta">${planilla.length}</span></h2>
        ${planilla.slice(0, 8).map(tarjetaRec).join('')}
        ${planilla.length > 8 ? `<p class="aclara">Quedan ${planilla.length - 8} más: aparecen a medida que resolvés estas.</p>` : ''}</section>`;
      if (!deProfes.length && !hechos.length) return deLaPlanilla;
      return `<section class="grupo pds pds-recepcion"><h2>📨 Pedidos de los profes <span class="cuenta">${deProfes.length || 'al día'}</span></h2>
        ${deProfes.map(tarjetaRec).join('')}
        ${hechos.length ? `<details class="catalogo"><summary>Resueltos hoy (${hechos.length})</summary>${hechos.map(p => `<div class="hecha-fila"><span><b>${esc(p.socio_nombre || p.categoria_nombre)}</b> · ${p.estado === 'hecho' ? '✅ Hecho' : '🚫 No se pudo: ' + esc(p.motivo)} · “${esc(p.que)}”</span>
          <button class="boton claro" data-accion="pds-deshacer" data-id="${esc(p.id)}">Deshacer</button></div>`).join('')}</details>` : ''}</section>` + deLaPlanilla;
    }

    // ---------- El profe le pide algo a recepción ----------
    async function dialogoRecepcion() {
      const d = dialogo(`<h3>📨 Pedirle algo a recepción</h3>
        <p class="bajada" style="margin:0">Le aparece como tarea, a tu nombre, a la recepción de tu turno. Vos ves cuándo lo hacen.</p>
        <form class="marca-form" style="border:0;padding:0">
          <label class="campo">¿Qué tipo de pedido es?<select name="categoria" required><option value="">Elegí una opción</option>${CATEGORIAS.map(x => `<option value="${x[0]}">${esc(x[1])}</option>`).join('')}</select></label>
          <label class="campo" data-socio hidden>Socio <span class="opcional" data-opcional hidden>(si corresponde)</span><input class="buscador" name="socio" list="socios-pds" autocomplete="off" placeholder="Escribí el nombre"><span class="aclara" data-carga>Cargando los socios…</span></label>
          <datalist id="socios-pds"></datalist>
          <label class="campo">¿Qué hay que hacer?<textarea name="que" maxlength="200" required placeholder="Ej.: avisarle que cambia el horario del jueves"></textarea></label>
          <label class="campo">Para cuándo <span class="opcional">(opcional)</span><input type="date" name="limite" min="${esc(E.hoy || '')}"></label>
          <div class="botones"><button class="boton verde">Enviar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
        </form>`);
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const form = d.querySelector('form');
      const tipo = () => (CATEGORIAS.find(x => x[0] === form.categoria.value) || [])[2] || 'no';
      form.categoria.onchange = () => {
        d.querySelector('[data-socio]').hidden = tipo() === 'no';
        d.querySelector('[data-opcional]').hidden = tipo() !== 'opcional';
      };
      let socios = [];
      try {
        socios = conEtiquetas((await cliente.llamar('socio_pendiente_socios', {})).socios);
        d.querySelector('#socios-pds').innerHTML = socios.map(s => `<option value="${esc(s.etiqueta)}"></option>`).join('');
        d.querySelector('[data-carga]').textContent = '';
      } catch (e) { d.querySelector('[data-carga]').textContent = 'No pudimos cargar los socios. Cerrá y probá de nuevo.'; }
      form.onsubmit = async ev => {
        ev.preventDefault();
        const escrito = form.socio.value.trim();
        const s = tipo() === 'no' ? null : elegirSocio(socios, escrito);
        if (!s && (tipo() === 'si' || (tipo() === 'opcional' && escrito))) { aviso('Elegí el socio de la lista: escribí su nombre y tocá la sugerencia.', true); return; }
        if (form.que.value.trim().length < 3) { aviso('Contá en pocas palabras qué hay que hacer.', true); return; }
        const btn = form.querySelector('button.verde');
        btn.disabled = true;
        try {
          await cliente.llamar('socio_pendiente_anotar', { para: 'recepcion', categoria: form.categoria.value, socio_id: s ? s.socio_id : '', que: form.que.value.trim(), limite: form.limite.value || '' });
          d.close();
          if (recargar) await recargar();
          aviso('📨 Enviado a recepción. Le aparece como tarea hasta que la resuelvan.');
        } catch (e) { btn.disabled = false; falla(e); }
      };
    }

    // ---------- Coordinación: lo que lleva más de 3 días hábiles ----------
    function bloqueCoord(lista) {
      if (!lista || !lista.length) return '';
      return `<section class="grupo pds pds-coord"><h2>📌 Pedidos esperando <span class="cuenta">${lista.length}</span></h2>
        <p class="intro-grupo">Estos pedidos llevan más de 3 días hábiles sin resolver. Quizás a quien le toca está a full: un recordatorio amable o una mano suele alcanzar.</p>
        <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Le toca a</th><th>Socio</th><th>Qué pidió</th><th>Desde</th><th>Días hábiles</th><th>Lo anotó</th></tr></thead><tbody>
        ${lista.map(p => `<tr><td>${esc(p.profe_nombre)}</td><td>${esc(p.socio_nombre || p.categoria_nombre)}</td><td>${esc(p.que)}${p.limite ? ` <small>(para el ${esc(dmy(p.limite))})</small>` : ''}</td><td>${esc(dmy(p.desde))}</td><td class="num"><b>${p.dias_habiles}</b></td><td>${esc(p.creado_nombre)}</td></tr>`).join('')}
        </tbody></table></div></section>`;
    }

    // ---------- Anotar (profe o recepción) ----------
    async function dialogoAnotar() {
      const esProfe = tiene('profe');
      const d = dialogo(`<h3>📌 Anotar un pedido</h3>
        <p class="bajada" style="margin:0">${esProfe ? 'Para vos o para otro profesional: queda en su lista todos los días hasta que lo marque hecho, y vos ves cómo va.' : 'Lo que un socio le pidió a su profe: le llega al profe y queda en su lista hasta que lo resuelva.'}</p>
        <form class="marca-form" style="border:0;padding:0">
          <label class="campo">Socio<input class="buscador" name="socio" list="socios-pds" autocomplete="off" placeholder="Escribí el nombre" required><span class="aclara" data-carga>Cargando los socios…</span></label>
          <datalist id="socios-pds"></datalist>
          <div data-para></div>
          <label class="campo">¿Qué hay que hacer?<input name="que" maxlength="200" required list="pds-ejemplos" placeholder="Ej.: ${esc(EJEMPLOS[0].toLowerCase())}"></label>
          <datalist id="pds-ejemplos">${EJEMPLOS.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
          <label class="campo">Para cuándo <span class="opcional">(opcional)</span><input type="date" name="limite" min="${esc(E.hoy || '')}"></label>
          <p class="aclara" data-plan hidden>Si es un plan que hacés vos para un socio de otro profe, acordate de anotarlo también en «➕ Hice el plan de un socio de otro profe»: así te cuenta a vos.</p>
          <div class="botones"><button class="boton verde">Anotar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
        </form>
        <div data-anotados></div>`);
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const form = d.querySelector('form');
      let D = { socios: [], profes: [], anotados: [] };
      try {
        D = await cliente.llamar('socio_pendiente_socios', {});
        D.socios = conEtiquetas(D.socios);
        d.querySelector('#socios-pds').innerHTML = D.socios.map(s => `<option value="${esc(s.etiqueta)}">${s.profe ? esc('Socio de ' + s.profe) : ''}</option>`).join('');
        d.querySelector('[data-carga]').textContent = D.socios.length ? '' : 'No hay socios cargados para tu sede.';
        if (D.anotados.length) d.querySelector('[data-anotados]').innerHTML = `<details class="catalogo"><summary>Lo que anotaste en las últimas dos semanas (${D.anotados.length})</summary><ul class="pl-contactos">${D.anotados.map(p => `<li><b>${esc(dmy(p.desde))}</b> ${esc(p.socio_nombre)} · ${esc(p.que)} · para ${esc(String(p.profe_nombre).split(' ')[0])} · ${p.estado === 'pendiente' ? 'pendiente' : p.estado === 'hecho' ? '✅ hecho' : '🚫 no corresponde: ' + esc(p.motivo)}</li>`).join('')}</ul></details>`;
      } catch (e) { d.querySelector('[data-carga]').textContent = 'No pudimos cargar los socios. Cerrá y probá de nuevo.'; }
      const caja = d.querySelector('[data-para]');
      const pintarPara = () => {
        const s = elegirSocio(D.socios, form.socio.value);
        if (esProfe) {
          const yo = D.yo || '';
          const tocado = form.profe_dni && form.profe_dni.dataset.tocado ? form.profe_dni.value : null;
          const dueno = s && s.profe && s.profe_dni && s.profe_dni !== yo ? s.profe_dni : '';
          const marcado = tocado != null ? tocado : dueno || yo;
          const opcion = (dni, texto) => `<option value="${esc(dni)}" ${dni === marcado ? 'selected' : ''}>${esc(texto)}</option>`;
          caja.innerHTML = `<label class="campo">¿Quién lo hace?<select name="profe_dni">${opcion(yo, 'Yo (queda en mi lista)')}${D.profes.filter(p => p.dni !== yo)
            .map(p => opcion(p.dni, p.nombre + (p.dni === dueno ? ' (su profe)' : SEDES[p.sede] ? ' · ' + SEDES[p.sede] : ''))).join('')}</select></label>`;
          if (tocado != null) form.profe_dni.dataset.tocado = '1';
          return;
        }
        if (!s) { caja.innerHTML = ''; return; }
        const otros = D.profes.filter(p => p.sede === s.sede || !s.sede || !s.profe);
        caja.innerHTML = `<label class="campo">¿Para qué profe?<select name="profe_dni"><option value="">${s.profe ? esc(s.profe) + ' (su profe)' : 'Elegí un profe'}</option>${otros.filter(p => p.dni !== s.profe_dni).map(p => `<option value="${esc(p.dni)}">${esc(p.nombre)}</option>`).join('')}</select></label>`;
      };
      const pintarPlan = () => {
        const s = elegirSocio(D.socios, form.socio.value);
        const mio = form.profe_dni && form.profe_dni.value === D.yo;
        d.querySelector('[data-plan]').hidden = !(esProfe && s && s.profe && s.profe_dni !== D.yo && mio && /\bplan|planific|rutina/i.test(form.que.value));
      };
      form.socio.addEventListener('input', () => { pintarPara(); pintarPlan(); });
      form.socio.addEventListener('change', () => { pintarPara(); pintarPlan(); });
      form.que.addEventListener('input', pintarPlan);
      caja.addEventListener('change', ev => { ev.target.dataset.tocado = '1'; pintarPlan(); });
      pintarPara();
      form.onsubmit = async ev => {
        ev.preventDefault();
        const s = elegirSocio(D.socios, form.socio.value);
        if (!s) { aviso('Elegí el socio de la lista: escribí su nombre y tocá la sugerencia.', true); return; }
        if (form.que.value.trim().length < 3) { aviso('Contá en pocas palabras qué pidió el socio.', true); return; }
        const pr = form.querySelector('[name=profe_dni]');
        const btn = form.querySelector('button.verde');
        btn.disabled = true;
        try {
          const res = await cliente.llamar('socio_pendiente_anotar', { socio_id: s.socio_id, que: form.que.value.trim(), limite: form.limite.value || '', profe_dni: pr ? pr.value : '' });
          d.close();
          if (recargar) await recargar();
          aviso(res.recordar_plan_extra ? `📌 Anotado. Como el plan lo hacés vos, acordate de cargarlo también en «Hice el plan de un socio de otro profe».`
            : esProfe && res.pendiente.derivado_de_nombre ? `📌 Listo: se lo pasamos a ${res.para_nombre}. Le aparece en su lista hasta que lo resuelva.`
              : esProfe ? '📌 Anotado: te aparece todos los días hasta que lo marques hecho.'
                : `📌 Listo: le anotamos el pedido a ${res.para_nombre}. Le aparece en su lista hasta que lo resuelva.`);
        } catch (e) { btn.disabled = false; falla(e); }
      };
    }

    function dialogoNo(id, deRecepcion) {
      const d = dialogo(`<form class="marca-form" style="border:0;padding:0"><h3 class="sin-mayus">🚫 ${deRecepcion ? 'No se pudo' : 'No corresponde'}</h3>
        <p class="bajada" style="margin:0">Contanos en pocas palabras por qué, así queda claro para ${deRecepcion ? 'el profe' : 'el socio'} y para coordinación.</p>
        <label class="campo">Motivo<textarea name="motivo" maxlength="200" required placeholder="${deRecepcion ? 'Ej.: no contesta, no hay stock…' : 'Ej.: ya lo resolvió recepción, el socio cambió de idea…'}"></textarea></label>
        <div class="botones"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div></form>`);
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const form = d.querySelector('form');
      form.onsubmit = async ev => {
        ev.preventDefault();
        if (form.motivo.value.trim().length < 3) { aviso('Escribí el motivo en pocas palabras.', true); return; }
        try { await resolver(id, 'no_corresponde', form.motivo.value.trim()); d.close(); } catch (e) { falla(e); }
      };
    }

    async function resolver(id, resultado, motivo) {
      const r = await cliente.llamar('socio_pendiente_resolver', { id: id, resultado: resultado, motivo: motivo || '' });
      if (E.planes && E.planes.mio && r.mios) E.planes.mio.pendientes_socio = r.mios;
      if (recargar) await recargar();
      aviso(resultado === 'hecho' ? `✅ ¡Bien! Resuelto el pedido de ${r.pendiente.socio_nombre}. Suma como tarea hecha.` : resultado === 'pendiente' ? '↩️ Volvió a tu lista.' : '👌 Anotado como «no corresponde».');
    }

    async function accion(a, el) {
      const id = el && el.dataset.id;
      try {
        if (a === 'pds-anotar') await dialogoAnotar();
        else if (a === 'pds-recepcion') await dialogoRecepcion();
        else if (a === 'pds-hecho') { el.disabled = true; await resolver(id, 'hecho'); }
        else if (a === 'pds-deshacer') { el.disabled = true; await resolver(id, 'pendiente'); }
        else if (a === 'pds-no') dialogoNo(id, !!(el.closest && el.closest('.pds-recepcion')));
        else if (a === 'pds-derivar') {
          el.disabled = true;
          const r = await cliente.llamar('socio_pendiente_derivar', { id: id });
          if (recargar) await recargar();
          aviso(`📌 Listo: se lo pasamos a ${r.para_nombre}. Ya no te aparece.`);
        }
      } catch (e) { if (el) el.disabled = false; falla(e); }
    }

    return { bloqueProfe, bloqueLado, bloqueRecepcion, bloqueCoord, dialogoAnotar, accion };
  }

  raiz.PulsoPendientes = { crear: crear, elegirSocio: elegirSocio, conEtiquetas: conEtiquetas, SEDES: SEDES };
})(typeof window !== 'undefined' ? window : globalThis);
