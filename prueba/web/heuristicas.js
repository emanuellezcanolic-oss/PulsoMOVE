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

  /* ---- Alto del encabezado, para que el menú lateral empiece justo debajo ---- */
  function medir() {
    const b = app.querySelector('header.barra');
    if (b) document.documentElement.style.setProperty('--alto-barra', b.offsetHeight + 'px');
  }

  /* ---- Los grupos como barra inferior en el celular: ícono arriba, nombre abajo ---- */
  function grupos_sin_uso() {
    app.querySelectorAll('.grupo-boton:not([data-ico])').forEach(b => {
      const t = b.textContent.trim(), i = t.indexOf(' ');
      if (i < 1) return;
      b.dataset.ico = '1';
      b.innerHTML = `<span class="g-ico" aria-hidden="true">${t.slice(0, i)}</span><span class="g-nombre">${t.slice(i + 1)}</span>`;
      b.setAttribute('aria-label', t.slice(i + 1));
    });
  }

  function pasar() { try { medir(); } catch (e) { console.warn('heurísticas:', e.message); } }
  new MutationObserver(pasar).observe(app, { childList: true });
  pasar();
})();
