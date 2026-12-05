// Mejoras de usabilidad (05/12/2026), pensadas con las 10 heurísticas de Nielsen. No toca datos, acciones ni permisos:
// solo ayuda a saber dónde se está, a llegar rápido a cualquier pantalla y a ver qué está pasando.
//   H1  Visibilidad del estado ........ barra «Actualizando…» y hora del último dato
//   H3  Control y libertad ............ migas «Gestión › Horarios» con vuelta al grupo; Esc cierra el buscador
//   H6  Reconocer en vez de recordar .. el grupo muestra su ícono
//   H9  Errores ....................... el aviso rojo dura 15 s y se cierra con un toque (en app.js)
(function () {
  const app = document.getElementById('app');
  if (!app) return;
  const sinTilde = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const hhmm = ms => new Date(Number(ms)).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });

  /* ---- Migas y estado: «🙋 Mi día › Planilla · Actualizado 14:32» ---- */
  function migas() {
    const barra = app.querySelector('header.barra');
    if (!barra || !window.PulsoNav) return;
    let m = barra.querySelector('.donde');
    if (!m) { m = document.createElement('div'); m.className = 'donde'; m.setAttribute('role', 'navigation'); m.setAttribute('aria-label', 'Dónde estoy'); barra.appendChild(m); }
    const lista = PulsoNav.lista(), actual = lista.find(x => x.clave === PulsoNav.actual());
    if (!actual) { m.hidden = true; return; }
    const grupos = [...new Set(lista.map(x => x.grupo))];
    m.hidden = grupos.length < 2;            // quien tiene un solo grupo no necesita migas
    const ico = (PulsoNav.iconos || {})[actual.grupo] || '';
    const u = document.documentElement.dataset.ultima;
    const nuevo = `<span class="ruta">${ico} ${actual.grupo} <i aria-hidden="true">›</i> <b>${actual.titulo}</b></span><span class="estado-datos" aria-live="polite">${u ? 'Actualizado ' + hhmm(u) : ''}</span>`;
    if (m.dataset.html !== nuevo) { m.innerHTML = nuevo; m.dataset.html = nuevo; }
  }

  /* ---- Los grupos como barra inferior en el celular: ícono arriba, nombre abajo ---- */
  function grupos() {
    app.querySelectorAll('.grupo-boton:not([data-ico])').forEach(b => {
      const t = b.textContent.trim(), i = t.indexOf(' ');
      if (i < 1) return;
      b.dataset.ico = '1';
      b.innerHTML = `<span class="g-ico" aria-hidden="true">${t.slice(0, i)}</span><span class="g-nombre">${t.slice(i + 1)}</span>`;
      b.setAttribute('aria-label', t.slice(i + 1));
    });
  }

  function pasar() { try { migas(); grupos(); } catch (e) { console.warn('heurísticas:', e.message); } }
  new MutationObserver(pasar).observe(app, { childList: true });
  new MutationObserver(migas).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ultima'] });
  pasar();
})();
