// Orden y comodidad (29/11): acomoda la pantalla después de cada dibujo. No toca datos, acciones ni permisos.
// app.js reemplaza todo el contenido de #app; este archivo reacciona a eso, antes de que se vea.
(function () {
  const app = document.getElementById('app');
  const CLAVE = 'pulso_orden';
  let memoria = {};
  try { memoria = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { memoria = {}; }
  const recordar = (k, v) => { memoria[k] = v; try { localStorage.setItem(CLAVE, JSON.stringify(memoria)); } catch (e) { /* sin almacenamiento: dura hasta recargar */ } };

  let vistaAnterior = null;
  const angosta = () => matchMedia('(max-width: 899px)').matches;
  // Bloques de consulta que arrancan cerrados (después manda lo que elija la persona)
  const CERRADOS = { planes: /próximos a renovar|reevaluaciones|revisión de tus planes/i };

  const vista = () => { const t = app.querySelector('.pestanas [aria-selected="true"]'); return t ? t.dataset.v : (app.querySelector('header.barra') ? 'unica' : 'ingreso'); };
  const nombreDe = el => el.textContent.replace(/[0-9]+([.,/][0-9]+)*/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

  /* ---- 1. Al cambiar de pestaña: arriba, y la pestaña elegida a la vista ---- */
  function alCambiar(v) {
    const t = app.querySelector('.pestanas [aria-selected="true"]');
    if (t) { const n = t.parentElement; n.scrollLeft = Math.max(0, t.offsetLeft - n.offsetLeft - (n.clientWidth - t.offsetWidth) / 2); }
    if (vistaAnterior !== null && v !== vistaAnterior) window.scrollTo(0, 0);
    vistaAnterior = v;
  }

  /* ---- 2. Lo de hoy primero ---- */
  function loDeHoy(v) {
    const principal = app.querySelector('.dos-columnas > .principal');
    if (!principal) return;
    const avisos = principal.querySelector(':scope > .avisos-cond');
    if (v === 'hoy' && avisos) {                       // la apertura («Primero esto») va antes que «¿Cómo siguen?»
      const primero = principal.querySelector(':scope > .nivel');
      if (primero) primero.after(avisos);
    }
    if (v === 'planes') {                              // plan nuevo y renovar hoy, antes que el resto
      const grupos = [...principal.querySelectorAll(':scope > .grupo')].filter(g => /plan nuevo, hoy|para renovar hoy/i.test((g.querySelector('h2') || {}).textContent || ''));
      const vacio = principal.querySelector(':scope > .vacio');
      const ancla = avisos || principal.querySelector(':scope > .bajada');
      if (ancla) grupos.concat(!grupos.length && vacio ? [vacio] : []).forEach(g => ancla.before(g));
    }
  }

  /* ---- 3. Botones de registrar siempre a mano ---- */
  function acciones(v) {
    if (v !== 'hoy') return;
    const lado = app.querySelector('.dos-columnas > .lado');
    if (!lado) return;
    const botones = [...lado.querySelectorAll(':scope > .boton')];
    if (!botones.length) return;
    const caja = document.createElement('div');
    caja.className = 'acciones-lado';
    botones.sort((a, b) => (b.dataset.accion === 'registrar') - (a.dataset.accion === 'registrar'));   // el más usado, primero
    botones.forEach(b => caja.appendChild(b));
    const datos = app.querySelector('.principal > .datos-dia');
    if (angosta() && datos) datos.after(caja);
    else { const saludo = lado.querySelector(':scope > .saludo'); if (saludo) saludo.after(caja); else lado.prepend(caja); }
  }

  /* ---- 4. Nada flotante encima de los botones: Ranking y cierre de turno van al encabezado ---- */
  function sinFlotantes() {
    const fila = app.querySelector('header.barra .fila');
    if (!fila) return;
    const salir = fila.querySelector('.boton-salir');
    ['.cerrar-app-fijo', '.boton-ranking'].forEach(s => { const b = app.querySelector(':scope > ' + s); if (b && salir) fila.insertBefore(b, salir); });
  }

  /* ---- 5. Grupos y bloques plegables, con contador ---- */
  function plegables(v) {
    app.querySelectorAll('main section.grupo, main section.bloque, main section.avisos-cond').forEach(sec => {
      if (sec.dataset.plegable) return;
      const cab = sec.querySelector(':scope > h2, :scope > .bloque-cab');
      const h2 = cab && (cab.tagName === 'H2' ? cab : cab.querySelector('h2'));
      if (!h2 || h2.querySelector('button, a, select, input')) return;
      sec.dataset.plegable = '1';
      cab.classList.add('cab-plegable');
      const clave = v + '|' + nombreDe(h2);
      if (!h2.querySelector('.cuenta')) {
        const n = sec.querySelectorAll('.tarjeta').length;
        if (n) { const c = document.createElement('span'); c.className = 'cuenta'; c.textContent = n; h2.append(' ', c); }
      }
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pliegue';
      while (h2.firstChild) b.appendChild(h2.firstChild);
      h2.appendChild(b);
      const abierto = clave in memoria ? memoria[clave] : !(CERRADOS[v] && CERRADOS[v].test(h2.textContent));
      const poner = a => { sec.classList.toggle('plegado', !a); b.setAttribute('aria-expanded', a); };
      poner(abierto);
      b.addEventListener('click', () => { const a = sec.classList.contains('plegado'); poner(a); recordar(clave, a); });
    });
  }

  /* ---- 6. Explicaciones largas detrás de «¿Cómo funciona?» ---- */
  function explicaciones(v) {
    app.querySelectorAll('main .intro-grupo, main .bajada, main .lado > p.aclara, main .avisos-cond > p.aclara').forEach(p => {
      if (p.closest('details, form, .login') || p.textContent.trim().length < 130 || p.querySelector('button, input, select, a')) return;
      const d = document.createElement('details');
      d.className = 'como';
      const fecha = p.textContent.match(/Datos al \d{1,2}\/\d{1,2}/i);       // la fecha de los datos queda a la vista
      const s = document.createElement('summary');
      s.textContent = '¿Cómo funciona?' + (fecha ? ' · ' + fecha[0] : '');
      const clave = v + '|como|' + nombreDe(p).slice(0, 30);
      d.open = !!memoria[clave];
      p.before(d); d.append(s, p);
      d.addEventListener('toggle', () => recordar(clave, d.open));
    });
  }

  /* ---- 7. Subir: solo cuando se bajó mucho ---- */
  const subir = document.createElement('button');
  subir.type = 'button'; subir.className = 'subir'; subir.textContent = '↑ Subir'; subir.hidden = true;
  subir.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  document.body.appendChild(subir);
  const verSubir = () => { subir.hidden = !(window.scrollY > window.innerHeight * 1.2) || !!document.querySelector('dialog[open]'); };
  addEventListener('scroll', verSubir, { passive: true });

  // «Responder» una venta lleva a ese bloque: que no quede escondido
  app.addEventListener('click', e => {
    if (!e.target.closest('[data-accion="ir-ventas"]')) return;
    const x = app.querySelector('.ventas-largas'), sec = x && x.closest('.plegado');
    if (sec) sec.querySelector('.pliegue').click();
  }, true);

  function ordenar() {
    if (!app.querySelector('header.barra')) { vistaAnterior = null; verSubir(); return; }
    const v = vista();
    app.dataset.vista = v;
    [loDeHoy, acciones, sinFlotantes, plegables, explicaciones].forEach(f => { try { f(v); } catch (e) { console.warn('orden:', e.message); } });
    alCambiar(v);
    verSubir();
  }
  new MutationObserver(ordenar).observe(app, { childList: true });
  ordenar();
})();
