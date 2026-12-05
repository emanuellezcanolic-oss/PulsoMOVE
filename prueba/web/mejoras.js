// PulsoMOVE · Propuestas de mejora (Emanuel, 03/12/2026): el botón flotante, el formulario guiado y la bandeja de coordinación.
// Solo arma pantallas y habla con el servidor por las funciones que le pasa app.js (dialogo, llamar, aviso, falla). Mejoras.js es el otro lado.
(function (raiz) {
  const MIN = 25;   // las mismas letras mínimas que pide el servidor
  const TIPOS = {
    falla: { icono: '🐞', titulo: 'Algo no funciona', ayuda: '¿Qué pasó? Con nombres y lo que viste',
      ejemplo: 'Ej.: A Fulano de tal no le aparece Javier Alvarez en su lista. Me aparece 2 veces María Pérez en Mis planes desde el lunes.',
      esperaba: 'Ej.: Que María Pérez salga una sola vez.' },
    idea: { icono: '💡', titulo: 'Una idea para mejorar', ayuda: '¿Qué te gustaría que se pueda hacer, y para qué?',
      ejemplo: 'Ej.: Poder filtrar la planilla por los que vencen esta semana, para llamar primero a esos socios.',
      esperaba: 'Ej.: Un botón "Vencen esta semana" arriba de la lista.' },
  };
  const ESTADOS = { nueva: ['🆕', 'Nueva'], vista: ['👀', 'Vista'], resuelta: ['✅', 'Resuelta'], no_se_hace: ['🚫', 'No se hace'] };
  const ROLES = { profe: 'Profe', recepcion: 'Recepción', coordinador: 'Coordinación', admin: 'Admin' };
  const SEDES = { bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };

  function cuando(ts) {
    const d = new Date(ts);
    if (isNaN(d)) return '';
    const p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function botonFlotante(esc, conCinta) {
    return `<button class="boton-mejora${conCinta ? ' con-cinta' : ''}" data-accion="mej-abrir" aria-label="Propuesta de mejora: contanos qué no funciona o qué mejorarías">💡 <span>Propuesta de mejora</span></button>`;
  }

  // Lo que se le contestó a esta persona, para que vea que sirvió
  function misPropuestas(lista, esc) {
    if (!lista || !lista.length) return '';
    return `<div class="mej-mias"><b class="mej-sub">Lo que ya mandaste</b>${lista.map(m => {
      const e = ESTADOS[m.estado] || ESTADOS.nueva;
      return `<article class="mej-mia"><div class="mej-fila"><span class="mej-estado ${esc(m.estado)}">${e[0]} ${e[1]}</span><small>${esc(cuando(m.ts))}${m.donde ? ' · ' + esc(m.donde) : ''}</small></div>
        <p>${esc(m.texto)}</p>${m.respuesta ? `<p class="mej-resp"><b>${esc(m.resp_nombre || 'Coordinación')}:</b> ${esc(m.respuesta)}</p>` : ''}</article>`;
    }).join('')}</div>`;
  }

  function formulario(ctx, esc) {
    const t = TIPOS[ctx.tipo];
    const pantallas = ctx.pantallas.concat([['', 'Otra / en general']]);
    return `<form class="mej-form" data-mej-form>
      <h3>💡 Propuesta de mejora</h3>
      <p class="bajada">Contanos cosas <b>concretas</b>: a quién, en qué pantalla, qué pasó. Así lo podemos arreglar rápido.</p>
      <div class="mej-tipos" role="radiogroup" aria-label="Qué querés contar">${Object.keys(TIPOS).map(k => `<label class="mej-tipo${k === ctx.tipo ? ' activo' : ''}"><input type="radio" name="tipo" value="${k}"${k === ctx.tipo ? ' checked' : ''}> ${TIPOS[k].icono} ${TIPOS[k].titulo}</label>`).join('')}</div>
      <label class="campo">¿En qué pantalla?<select name="donde">${pantallas.map(p => `<option value="${esc(p[1])}"${p[0] === ctx.vista ? ' selected' : ''}>${esc(p[1])}</option>`).join('')}</select></label>
      <label class="campo">¿De qué socio o persona se trata? <span class="opcional">(si aplica)</span><input type="text" name="quien" maxlength="120" placeholder="Ej.: Javier Alvarez, Bolsón" autocomplete="off"></label>
      <label class="campo"><span data-mej-ayuda>${esc(t.ayuda)}</span><textarea name="texto" maxlength="1500" required placeholder="${esc(t.ejemplo)}" data-mej-texto></textarea></label>
      <small class="mej-cuenta" data-mej-cuenta>Escribí al menos ${MIN} letras: qué pasa, dónde y con quién.</small>
      <label class="campo">¿Cómo debería ser? <span class="opcional">(opcional)</span><textarea name="esperaba" maxlength="600" class="corta" placeholder="${esc(t.esperaba)}" data-mej-esperaba></textarea></label>
      <details class="mej-guia"><summary>¿Qué sirve y qué no?</summary>
        <p>✅ <i>“Desde el lunes no me aparece Javier Alvarez en Mis planes, y María Pérez sale 2 veces.”</i></p>
        <p>❌ <i>“No anda” · “Está lento” · “Falla”</i> — sin nombres ni pantalla no podemos encontrarlo.</p></details>
      <div class="botones"><button class="boton verde" data-mej-enviar>Enviar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
      ${misPropuestas(ctx.mias, esc)}
    </form>`;
  }

  // Abre el diálogo. api: { dialogo, llamar, aviso, falla, esc, pantallas: [[clave, etiqueta]], vista, info: () => ({equipo, version}) }
  function abrir(api) {
    const ctx = { tipo: 'falla', vista: api.vista, pantallas: api.pantallas, mias: null };
    api.dialogo(formulario(ctx, api.esc), d => {
      const form = d.querySelector('[data-mej-form]');
      const texto = form.querySelector('[data-mej-texto]'), cuenta = form.querySelector('[data-mej-cuenta]'), boton = form.querySelector('[data-mej-enviar]');
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const contar = () => {
        const n = texto.value.trim().length;
        cuenta.textContent = n >= MIN ? '👍 Listo para enviar.' : `Escribí al menos ${MIN} letras: qué pasa, dónde y con quién (${n}/${MIN}).`;
        cuenta.classList.toggle('ok', n >= MIN);
      };
      texto.addEventListener('input', contar);
      form.querySelectorAll('input[name=tipo]').forEach(r => r.addEventListener('change', () => {
        const t = TIPOS[r.value];
        form.querySelectorAll('.mej-tipo').forEach(l => l.classList.toggle('activo', l.querySelector('input').checked));
        form.querySelector('[data-mej-ayuda]').textContent = t.ayuda;
        texto.placeholder = t.ejemplo;
        form.querySelector('[data-mej-esperaba]').placeholder = t.esperaba;
      }));
      // lo ya mandado, por detrás: el formulario no espera
      api.llamar('mejoras_mias', {}).then(r => {
        if (!d.isConnected) return;
        form.querySelector('.mej-mias')?.remove();
        form.insertAdjacentHTML('beforeend', misPropuestas(r.mejoras, api.esc));
      }).catch(() => {});
      form.onsubmit = async ev => {
        ev.preventDefault();
        const campo = n => String((form.querySelector('[name=' + n + ']') || {}).value || '').trim();
        if (campo('texto').length < MIN) { api.aviso('Contanos un poco más: qué pasa, en qué pantalla y con quién. Mínimo ' + MIN + ' letras.', true); texto.focus(); return; }
        boton.disabled = true;
        try {
          const i = api.info();
          await api.llamar('mejora_enviar', { tipo: form.querySelector('input[name=tipo]:checked').value, donde: campo('donde'), quien: campo('quien'), texto: campo('texto'), esperaba: campo('esperaba'), equipo: i.equipo, version: i.version });
          d.close();
          api.aviso('💡 ¡Gracias! Le llegó a Emanuel. Si hace falta, te contestamos por acá.');
        } catch (e) { boton.disabled = false; api.falla(e); }
      };
      texto.focus();
    });
  }

  // ---------- Bandeja de coordinación ----------

  function tarjeta(m, esc) {
    const e = ESTADOS[m.estado] || ESTADOS.nueva;
    const t = TIPOS[m.tipo] || TIPOS.falla;
    const quien = [m.nombre, (m.roles || []).map(r => ROLES[r]).filter(Boolean).join(' · '), SEDES[m.sede] || ''].filter(Boolean).join(' · ');
    const dato = (r, v) => (v ? `<p class="mej-dato"><b>${r}:</b> ${esc(v)}</p>` : '');
    const boton = (est, txt) => (m.estado === est ? '' : `<button class="chip" data-accion="mej-estado" data-id="${esc(m.id)}" data-e="${est}">${txt}</button>`);
    return `<article class="mej-card ${esc(m.estado)}">
      <div class="mej-fila"><span class="mej-estado ${esc(m.estado)}">${e[0]} ${e[1]}</span><span class="mej-tipo-chip">${t.icono} ${t.titulo}</span><small>${esc(cuando(m.ts))}${m.equipo ? ' · ' + (m.equipo === 'celular' ? '📱' : '💻') : ''}</small></div>
      <b class="mej-quien">${esc(quien)}</b>
      ${dato('Pantalla', m.donde)}${dato('Socio / persona', m.quien)}
      <p class="mej-texto">${esc(m.texto)}</p>${dato('Cómo debería ser', m.esperaba)}
      ${m.respuesta ? `<p class="mej-resp"><b>${esc(m.resp_nombre || '')}:</b> ${esc(m.respuesta)}</p>` : ''}
      <div class="mej-acciones"><input type="text" maxlength="600" data-mej-resp="${esc(m.id)}" placeholder="Contestale (opcional, lo ve la persona)" value="${esc(m.respuesta || '')}" aria-label="Respuesta">
        ${boton('vista', '👀 Vista')}${boton('resuelta', '✅ Resuelta')}${boton('no_se_hace', '🚫 No se hace')}${m.estado !== 'nueva' ? boton('nueva', '↩︎ Reabrir') : ''}</div>
    </article>`;
  }

  function vistaBandeja(B, filtro, esc) {
    if (!B) return '<div class="cargando">Cargando…</div>';
    const lista = B.mejoras.filter(m => (filtro === 'abiertas' ? m.estado === 'nueva' || m.estado === 'vista' : filtro === 'cerradas' ? m.estado === 'resuelta' || m.estado === 'no_se_hace' : true));
    const chip = (k, t) => `<button class="chip${filtro === k ? ' activo' : ''}" data-accion="mej-filtro" data-f="${k}" aria-pressed="${filtro === k}">${t}</button>`;
    return `<h1 class="titulo">Propuestas de mejora <span>·</span> equipo</h1>
      <p class="bajada">Lo que cuentan los profes y recepción: fallas con nombre y pantalla, e ideas. Marcá cada una y contestale a quien la mandó.</p>
      <div class="mej-filtros">${chip('abiertas', `Abiertas (${B.nuevas + B.vistas})`)}${chip('cerradas', 'Cerradas')}${chip('todas', `Todas (${B.total})`)}</div>
      ${lista.length ? lista.map(m => tarjeta(m, esc)).join('') : '<div class="vacio">No hay propuestas en esta lista.</div>'}`;
  }

  raiz.PulsoMejoras = { botonFlotante, abrir, vistaBandeja };
})(typeof window !== 'undefined' ? window : globalThis);
