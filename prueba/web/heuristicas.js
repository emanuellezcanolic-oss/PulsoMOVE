// Mejoras de usabilidad (05/12/2026), pensadas con las 10 heurísticas de Nielsen. No toca datos, acciones ni permisos:
// solo ayuda a saber dónde se está, a llegar rápido a cualquier pantalla y a ver qué está pasando.
//   H1  Visibilidad del estado ........ barra «Actualizando…» y hora del último dato
//   H3  Control y libertad ............ migas «Gestión › Horarios» con vuelta al grupo; Esc cierra el buscador
//   H6  Reconocer en vez de recordar .. «Ir a…» lista todas las pantallas con su grupo; el grupo muestra su ícono
//   H7  Eficiencia .................... Ctrl+K o «/» abren el buscador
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

  /* ---- «Ir a…» ---- */
  let dlg;
  function abrirBuscador() {
    if (!window.PulsoNav || !PulsoNav.lista().length) return;
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'ir-a';
      dlg.innerHTML = '<form method="dialog"><label for="ir-a-q">Ir a…</label><input id="ir-a-q" type="search" autocomplete="off" placeholder="Escribí: planilla, horarios, vacaciones…"><ul role="listbox" aria-label="Pantallas"></ul><p class="ayuda">↑ ↓ para moverte · Enter para entrar · Esc para cerrar</p></form>';
      document.body.appendChild(dlg);
      const q = dlg.querySelector('input');
      q.addEventListener('input', pintar);
      dlg.addEventListener('keydown', e => {
        const items = [...dlg.querySelectorAll('li')], i = items.findIndex(x => x.classList.contains('sel'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mover(items, i, e.key === 'ArrowDown' ? 1 : -1); }
        else if (e.key === 'Enter') { e.preventDefault(); const x = items[Math.max(0, i)]; if (x) ir(x.dataset.k); }
      });
      dlg.addEventListener('click', e => { const li = e.target.closest('li'); if (li) ir(li.dataset.k); else if (e.target === dlg) dlg.close(); });
    }
    dlg.querySelector('input').value = '';
    pintar();
    if (!dlg.open) dlg.showModal();
    dlg.querySelector('input').focus();
  }
  function mover(items, i, d) {
    if (!items.length) return;
    items.forEach(x => x.classList.remove('sel'));
    const n = items[(i + d + items.length) % items.length];
    n.classList.add('sel'); n.scrollIntoView({ block: 'nearest' });
  }
  function ir(k) { dlg.close(); PulsoNav.ir(k); }
  function pintar() {
    const q = sinTilde(dlg.querySelector('input').value).trim();
    const ico = PulsoNav.iconos || {};
    const hay = PulsoNav.lista().filter(x => !q || sinTilde(x.titulo + ' ' + x.grupo).indexOf(q) >= 0);
    dlg.querySelector('ul').innerHTML = hay.length
      ? hay.map((x, n) => `<li role="option" data-k="${x.clave}" class="${n === 0 ? 'sel' : ''}${x.clave === PulsoNav.actual() ? ' actual' : ''}"><span>${ico[x.grupo] || ''}</span><b>${x.titulo}</b><small>${x.grupo}</small></li>`).join('')
      : '<li class="vacio" aria-disabled="true">No encontré esa pantalla. Probá con otra palabra.</li>';
  }
  addEventListener('keydown', e => {
    const campo = /^(input|textarea|select)$/i.test((e.target.tagName || '')) || e.target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrirBuscador(); }
    else if (e.key === '/' && !campo && !document.querySelector('dialog[open]')) { e.preventDefault(); abrirBuscador(); }
  });
  app.addEventListener('click', e => { if (e.target.closest('[data-ir-a]')) abrirBuscador(); });

  function botonBuscar() {
    const fila = app.querySelector('header.barra .fila');
    if (!fila || fila.querySelector('[data-ir-a]') || !window.PulsoNav || !PulsoNav.lista().length) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'boton-buscar'; b.dataset.irA = '1';
    b.innerHTML = '<span aria-hidden="true">🔍</span> Ir a…<kbd>Ctrl K</kbd>';
    b.setAttribute('aria-label', 'Ir a otra pantalla (Ctrl K)');
    const salir = fila.querySelector('.boton-salir');
    fila.insertBefore(b, salir || null);
  }

  function pasar() { try { migas(); grupos(); botonBuscar(); } catch (e) { console.warn('heurísticas:', e.message); } }
  new MutationObserver(pasar).observe(app, { childList: true });
  new MutationObserver(migas).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ultima'] });
  pasar();
})();
