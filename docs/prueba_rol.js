// Copia de prueba: en vez de DNI y PIN, un toque por usuario. Solo existe en /prueba (modo práctica, datos inventados).
(function () {
  const app = document.getElementById('app');
  const PIN = '2580';
  const ROLES = [
    ['🛎️', 'Recepción mañana', '11111111', 'Mis tareas, Planilla, Consultas'],
    ['🛎️', 'Recepción tarde', '11111112', 'Lo mismo, turno tarde'],
    ['🧭', 'Responsable de sede', '22222222', 'Recepción + coordinación de su sede'],
    ['👑', 'Coordinación general', '44444444', 'Todo, con plata'],
    ['🛠️', 'Admin', '33333333', 'Todo lo de gestión y equipo'],
    ['🏋️', 'Profe mañana', '55555555', 'Mis planes, Planilla'],
    ['🏋️', 'Profe tarde', '55555556', 'Mis planes, Planilla'],
    ['🩺', 'Kinesiología', '55555557', 'Mis planes, mi liquidación'],
    ['🏋️', 'Profe Lago Puelo', '55555558', 'Otra sede'],
  ];
  function picker() {
    const form = app.querySelector('main.login form[data-form="login"]');
    if (!form || app.querySelector('.elegir-rol')) return;
    form.hidden = true;
    const practica = app.querySelector('.practica'); if (practica) practica.hidden = true;
    const caja = document.createElement('div');
    caja.className = 'elegir-rol';
    caja.innerHTML = '<p class="bajada" style="margin:8px 0">Elegí con quién querés probar. Un toque y entrás.</p><div class="roles">' +
      ROLES.map(r => `<button type="button" class="rol" data-dni="${r[2]}"><span aria-hidden="true">${r[0]}</span><b>${r[1]}</b><small>${r[3]}</small></button>`).join('') + '</div>';
    form.after(caja);
    caja.addEventListener('click', e => {
      const b = e.target.closest('.rol'); if (!b) return;
      form.querySelector('[name=dni]').value = b.dataset.dni;
      form.querySelector('[name=pin]').value = PIN;
      form.hidden = false;                         // el envío necesita el formulario visible para algunos navegadores
      form.requestSubmit();
    });
  }
  function cambiar() {
    if (!app.querySelector('header.barra')) { document.querySelectorAll('.cambiar-usuario').forEach(x => x.remove()); return; }
    if (document.querySelector('.cambiar-usuario')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cambiar-usuario'; b.textContent = '🔁 Cambiar de usuario';
    b.addEventListener('click', () => { const s = app.querySelector('.boton-salir'); if (s) s.click(); });
    document.body.appendChild(b);
  }
  new MutationObserver(() => { picker(); cambiar(); }).observe(app, { childList: true });
  picker(); cambiar();
})();
