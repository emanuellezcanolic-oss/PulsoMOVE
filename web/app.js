// PulsoMOVE · pantallas. Usa PulsoApi (web/api.js) y las reglas de Logica.js (CANALES, RESULTADOS, validarMarca...).
(function () {
  const DEMO = !!window.PulsoDemo;

  function memoria() {
    const m = {};
    return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
  }
  function almacenSeguro() {
    try { localStorage.setItem('pulso_prueba', '1'); localStorage.removeItem('pulso_prueba'); return localStorage; } catch (e) { return memoria(); }
  }

  // Nielsen 1 (visibilidad del estado): se cuentan los pedidos en curso para mostrar «Actualizando…» y la hora del último dato (05/12/2026)
  const base = DEMO ? PulsoDemo.crearFetchDemo() : window.fetch.bind(window);
  let enCurso = 0;
  const raiz = document.documentElement;
  const fetchContado = function () {
    enCurso++; raiz.dataset.cargando = '1';
    return Promise.resolve(base.apply(null, arguments)).finally(() => {
      enCurso = Math.max(0, enCurso - 1);
      raiz.dataset.ultima = String(Date.now());
      if (!enCurso) setTimeout(() => { if (!enCurso) delete raiz.dataset.cargando; }, 350);
    });
  };
  const cliente = PulsoApi.crearCliente({
    url: window.PULSO_URL,
    fetch: fetchContado,
    almacen: DEMO ? memoria() : almacenSeguro(),
  });

  const SEDES = { bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };
  const TURNOS = { manana: 'Mañana', tarde: 'Tarde' };
  const NOMBRE_CANAL = { AU: 'Audio', MP: 'Mensaje personal', MG: 'Mensaje general o plantilla', LL: 'Llamada', PR: 'En persona', 'SIN CONTACTO': 'Sin contacto' };
  const FRASE_GARANTIA = 'Si un profe no te saluda, no te arma tu rutina o no te hace seguimiento, te regalamos el mes siguiente, para darnos la oportunidad de mejorar.';
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  const NOMBRE_RESULTADO = { NOTIFICADO: 'NOTIFICADO (ya se le avisó)' };
  const GUIA_ANTIGUO = ['Saludalo por su nombre y decile quién sos.', 'Contale que hace rato no lo ven y que te acordaste de él.', 'Preguntale cómo anda, si está entrenando, qué está haciendo.', 'Escuchá por qué dejó: si fue horario, precio o salud, ahí está la conversación.', 'Invitalo sin presión: una visita o un turno concreto. Decide él.'];
  const ALERTA_AGENDA_HASTA = '2026-12-18';   // dos semanas desde el 04/12/2026
  const AVISO_AUDIO = 'Para este contacto, mejor un audio: obliga a abrirlo, y escuchar tu tono de voz cambia cómo llega el mensaje. Hablale con tus palabras: un texto armado se nota.';
  // A personas mayores se les sugiere llamar. Es una recomendación razonable y no un resultado probado: la evidencia sobre canales con adultos mayores está dividida.
  const AVISO_LLAMADA = 'Recomendación para personas mayores: que escuchen tu voz, en una llamada o en un audio. El audio lo pueden escuchar varias veces y con calma. Si llamás, probá entre las 10 y las 13, ni temprano ni de noche, y preguntale cómo prefiere que lo contacten. Hablale con tus palabras.';
  const avisoDeCanal = t => (String(t.tipo).indexOf('Socio antiguo') === 0 && String(t.accion).indexOf('Llamarlo') === 0
    ? `<div class="consejo-audio">📞 ${esc(AVISO_LLAMADA)}</div>` : recomiendaAudio(t.tipo) ? `<div class="consejo-audio">🎙️ ${esc(AVISO_AUDIO)}</div>` : '');
  function formularioDe(tipo) {
    const t = String(tipo);
    if (t.indexOf('Cumpleaños') === 0) return { resultado: 'SALUDADO', conCanal: true, detalle: 'Qué se hizo', boton: 'Listo, saludado' };
    if (t.indexOf('Encuesta de baja: no respondió') === 0) return { conCanal: true, etiqueta: 'Qué pasó', opciones: [['ENCUESTA ENVIADA', 'No respondió: le mandé la encuesta'], ['RESPONDIÓ', 'Al final respondió: no hace falta la encuesta']], detalle: 'Qué dijo', boton: 'Guardar' };
    if (t.indexOf('Encuesta de baja') === 0) return { conCanal: true, etiqueta: 'Qué pasó', opciones: [['NOTIFICADO', 'Le escribí: espero respuesta'], ['RESPONDIÓ', 'Respondió: ya sé por qué se va'], ['VUELVE', 'Va a volver']], consejo: 'Primero escribile vos, con tus palabras, para saber por qué se va. Si en 3 días no responde, te vuelve la tarea para mandarle la encuesta. Si responde, no se manda.', detalle: 'Qué dijo', boton: 'Guardar' };
    if (t.indexOf('Felicitar por la constancia: contarle') === 0) return { resultado: 'NOTIFICADO', conCanal: true, detalle: 'Qué te dijo', boton: 'Listo, se lo conté',
      consejo: 'Contale por qué lo hacemos: queremos premiar la constancia, justo cuando empieza la época en que más cuesta sostenerla. Cuentan las últimas 4 semanas, no el mes del calendario. Todavía no hay premio definido: no le prometas nada.' };
    if (t.indexOf('Felicitar por la constancia') === 0) return { conCanal: true, etiqueta: 'Qué eligió', opciones: [['ELIGIÓ PRODUCTO', 'Un producto'], ['ELIGIÓ RECOVERY', 'El pack recovery'], ['LO PIENSA', 'Lo va a pensar']], consejo: 'Decíselo por su nombre: se lo ganó con su constancia, no es un regalo. Lo que elija les llega a Lucía y Emanuel.', detalle: 'Qué producto eligió o qué dijo', boton: 'Guardar' };
    if (t.indexOf('Invitar a escanear') === 0) return { resultado: 'NOTIFICADO', conCanal: true, consejo: 'Ya viene con mucha constancia, pero sin QR no accede al reconocimiento. Mostrale cómo escanear en la próxima visita.', detalle: 'Qué dijo', boton: 'Listo, invitado' };
    if (t.indexOf('Controlar stock') === 0) return { resultado: 'HECHO', conCanal: false, stock: true, consejo: 'Contá lo que hay de verdad. Si un número no coincide con MOVE, o el producto no está cargado, agregalo en MOVE.', detalle: 'Otros productos que haya, o algo para avisar', boton: 'Guardar conteo' };
    // Lista de dudas con opciones para tildar (Emanuel, 04/12/2026): cada ítem de la situación es «Texto|Opción 1|Opción 2»
    if (t.indexOf('Encargo · Quién vendió') === 0) return { resultado: 'HECHO', conCanal: false, quien: true, detalle: 'Algo para aclarar', boton: 'Enviar respuestas' };
    if (t.indexOf('Encargo') === 0) return { resultado: 'HECHO', conCanal: false, detalle: 'Si hay algo para contar', boton: 'Listo' };
    if (t.indexOf('Apertura del turno') === 0) return { resultado: 'HECHO', conCanal: false, checklist: true, detalle: 'Si algo quedó sin hacer, contá por qué', boton: 'Listo' };
    if (t.indexOf('Seguimiento de consulta') === 0) return { resultado: 'SEGUIDO', conCanal: true, detalle: 'Qué respondió', boton: 'Seguimiento hecho' };
    // Dos semanas de alerta (Emanuel, 04/12/2026): que el turno se agende en la Agenda de PulsoMOVE y no solo en Google
    if (t.indexOf('Coordinar') === 0) return { alerta: ALERTA_AGENDA_HASTA >= new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) ? '¡Agendalo en la Agenda de PulsoMOVE!' : '', alertaChica: ALERTA_AGENDA_HASTA >= new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) ? 'Así le aparece solo al profe en el calendario de Google.' : '', recordatorioAgenda: ALERTA_AGENDA_HASTA < new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), conCanal: false, etiqueta: 'Qué pasó', opciones: [['AGENDADA', 'Ya quedó pactada: tiene fecha'], ['SE HIZO', 'Ya se la hicieron: falta que se cargue'], ['REPROGRAMADA', 'La dejamos para más adelante: poné la fecha'], ['NO CONTESTA', 'No contestó: lo intenté'], ['NO SE HACE', 'No quiere o no se va a hacer: contá por qué']], consejo: 'Si ya está pactada, poné la fecha del turno: después de esa fecha miramos en MOVE que se haya cargado. Si ya se la hicieron, a los 2 días miramos en MOVE y, si no aparece cargada, te vuelve la tarea.', detalle: 'Con quién y a qué hora', boton: 'Guardar' };
    if (t.indexOf('Evaluación sin cargar') === 0) return { conCanal: false, etiqueta: 'Qué pasó', opciones: [['REPROGRAMADA', 'Faltó o no se hizo: la reprogramé'], ['SE HIZO', 'Se hizo: falta que el profe la cargue'], ['NO SE HACE', 'No se va a hacer']], detalle: 'Contá qué pasó', boton: 'Guardar' };
    if (t.indexOf('Entrena en otra sede') === 0) return { conCanal: false, etiqueta: '¿Sigue entrenando en la sede donde está registrado?', opciones: [['CORREGIDO', 'No, entrena acá: corregí la sede en MOVE'], ['MULTISEDE', 'Sí, hace doble turno o es multisede: queda como está'], ['DE PASO', 'Sí, acá vino de paso: queda como está']], consejo: 'Preguntale cuando venga. Si no entrena allá, primero corregí la sede en MOVE: recién cuenta cuando MOVE muestra el cambio, y lo miramos cada mañana. Si todavía no pudiste preguntarle, dejala pendiente.', detalle: 'Qué te dijo', boton: 'Guardar' };
    if (t.indexOf('Revisar plan') === 0) return { conCanal: false, etiqueta: 'Qué dijo el profe', opciones: [['LO CAMBIA EL PROFE', 'Se lo va a cambiar'], ['NOTIFICADO', 'Lo ve bien: ya le escribí al socio para ver si le gustaría un cambio'], ['NO HACE FALTA', 'No hace falta cambiarlo por ahora']], consejo: 'Primero hablalo con el profe. Si lo ve bien, escribile vos al socio, con tus palabras, para ver si le gustaría una modificación.', detalle: 'Qué te dijo', boton: 'Guardar' };
    // Pagó y no figura que vino: se confirma antes de liquidarle la comisión al profe (Emanuel, 13/11/2026)
    if (t.indexOf('Confirmar si viene') === 0) return { conCanal: true, etiqueta: '¿Está viniendo?', opciones: [['VIENE', 'Sí, viene: le pedí que escanee el QR cada vez'], ['NO VIENE', 'No viene: le mandé un mensaje']], consejo: 'Te preguntamos porque pagó pero en MOVE no figura ninguna asistencia ese mes. La comisión del profe se liquida solo si el socio viene: si viene y no escanea, el profe pierde esa comisión. Si no viene, escribile para saber cómo está.', detalle: 'Qué te dijo (opcional)', boton: 'Guardar' };
    // Lo pide un profe: no es su entrenado (Emanuel, 10/11/2026)
    if (t.indexOf('Cambiar profesor') === 0) return { conCanal: false, etiqueta: 'Qué hiciste', opciones: [['CORREGIDO', 'Listo: le cambié el profesor en MOVE'], ['SIN CAMBIO', 'Lo dejé como está']], consejo: 'Si el profe no sabe de quién es, fijate en qué horario viene y qué profe está a esa hora, o preguntale al socio cuando venga. Cuando MOVE muestra el profesor nuevo, la renovación del plan le pasa sola a ese profe.', detalle: 'A quién se lo pasaste, o por qué lo dejaste como está', boton: 'Guardar' };
    // La planilla del profe dice uno, pero el socio viene en el turno de otro: recepción le pregunta (Emanuel, 18/11/2026).
    // Si entrena con otro profe, le llega un Telegram a Emanuel (lo manda la PC: pulso_confirmar_profe.py)
    if (t.indexOf('Confirmar profesor') === 0) return { conCanal: false, etiqueta: '¿Con quién entrena?', opciones: [['HECHO', 'Con el profe de la planilla: está bien'], ['NOTIFICADO', 'Con otro profe: le aviso a Emanuel']], consejo: 'Preguntale al socio cuando venga, o al profe que está en su horario. No cambies nada en MOVE: si entrena con otro profe, Emanuel lo resuelve con la planilla.', detalle: 'Si entrena con otro profe: con quién y desde cuándo', boton: 'Guardar' };
    if (t.indexOf('Revisar profesor') === 0) return { resultado: 'SIN CAMBIO', conCanal: false, detalle: 'Por qué se deja como está', obligatorio: true, boton: 'Dejarlo como está' };
    return null;
  }

  const PULSO_ICONO = '<svg class="pulso" viewBox="0 0 44 18" aria-hidden="true"><path d="M1 10 H13 l3 -7 l4 13 l3 -9 l2 3 H43" fill="none" stroke="#798254" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const PULSO_LARGO = 'M2 22 H110 l8 -14 l9 28 l8 -20 l6 6 H290 l8 -14 l9 28 l8 -20 l6 6 H470 l8 -14 l9 28 l8 -20 l6 6 H598';

  const E = {
    vista: null, hoy: '', tareas: null, filtro: 'pendientes', tipo: '', abierta: null, errorForm: '',
    sede: null, ocupacion: null, diaProx: '', sedeElegida: 'bolson', usuarios: null, mensajeLogin: '', personaDni: null, persona: null, rend: null, rendMes: null, rendDni: null, dia: null, adelantar: false, abiertaEn: null, cierres: null, cierrePospuesto: 0, paraAdelantar: 0, celebrado: {},
  };

  const app = document.getElementById('app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Solo los formularios de Google se vuelven link: es lo único que la app le pide mandar
  // Tocar el nombre de un socio abre su ficha en el panel de MOVE (Emanuel, 21/11/2026: "para ahorrar buscar al socio").
  // En lo de profes abre directo la pestaña de rutinas (planes). Solo va el número de socio en la dirección.
  const MOVE_ADMIN = 'https://admin.themoveclub.club/usuarios/';
  const linkSocio = (id, nombre, tab) => (/^\d+$/.test(String(id == null ? '' : id).trim())
    ? `<span class="socio-link" data-accion="ir-socio" data-s="${esc(String(id).trim())}"${tab ? ` data-t="${tab}"` : ''} role="link" tabindex="0" title="Abrir en MOVE">${esc(nombre)} ↗</span>` : esc(nombre));
  const nomSocio = (o, tab) => linkSocio(o && o.socio_id, o && o.socio_nombre, tab) + (o && o.staff ? ' <span class="staff">STAFF</span>' : '');
  const conLinks = s => esc(s).replace(/https:\/\/docs\.google\.com\/forms\/[A-Za-z0-9_\-\/]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
  const historialSocio = t => (t.historial && t.historial.length ? `<details class="historial-socio"><summary>Lo que ya sabemos (${t.historial.length})</summary>${t.historial.map(h => `<span class="nota"><b>${esc(ddmmDe(h.ts))} · ${esc(h.tipo)}${h.resultado ? ' · ' + esc(NOMBRE_RESULTADO[h.resultado] || h.resultado) : ''}</b>${h.detalle ? ': “' + esc(h.detalle) + '”' : ''}</span>`).join('')}</details>` : '');
  const ddmmDe = ts => { const d = new Date(ts); return isNaN(d) ? '' : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
  const ddmm = iso => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
  const tituloDia = iso => { const d = new Date(iso + 'T12:00:00'); return DIAS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1); };
  const roles = () => ((cliente.sesion() || {}).roles || []);
  const tiene = r => roles().indexOf(r) >= 0;

  const horaLocal = iso => new Date(Date.parse(iso) - 3 * 3600 * 1000).toISOString().slice(11, 16);
  const duracion = s => (s < 60 ? s + ' seg' : Math.round(s / 60) + ' min');

  // Avisos del sistema (push del navegador): salen aunque la PC esté en otra pestaña, con PulsoMOVE abierta
  function push(titulo, cuerpo) {
    try {
      if (window.Notification && Notification.permission === 'granted') new Notification(titulo, { body: cuerpo, icon: 'web/logo.png', tag: titulo });
    } catch (e) { /* sin notificaciones */ }
  }
  const avisosPendientes = () => window.Notification && Notification.permission === 'default';

  // Papelitos de verdad: caen con vaivén y giro, cada uno con su desvío y su ritmo. No son emojis (Emanuel, 09/11/2026).
  const COLORES_PAPEL = ['#f2b705', '#f2542d', '#0e9594', '#798254', '#f58a07', '#b8392e'];
  function trozosHtml(cuantos) {
    const al = (a, b) => a + Math.random() * (b - a);
    return Array.from({ length: cuantos }, (_, i) => {
      const izq = al(-4, 104), desvio = Math.round(al(-130, 130)), ancho = Math.round(al(6, 12));
      return `<i style="left:${izq.toFixed(1)}%;--x:${desvio}px;width:${ancho}px;height:${Math.round(ancho * al(1.1, 1.9))}px;background:${COLORES_PAPEL[i % COLORES_PAPEL.length]};border-radius:${i % 4 === 0 ? '50%' : '2px'};animation-delay:${al(0, 1.1).toFixed(2)}s;animation-duration:${al(2.4, 4.6).toFixed(2)}s"></i>`;
    }).join('');
  }

  // Solo los papelitos, sin cartel: sirve detrás de un diálogo que ya dice lo suyo
  function papelitos(cuantos) {
    document.querySelectorAll('.papelitos').forEach(x => x.remove());
    const c = document.createElement('div');
    c.className = 'celebracion papelitos';
    c.innerHTML = trozosHtml(cuantos || 90);
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 6500);
  }

  function celebrar(titulo, texto, grande) {
    push(titulo, texto);
    document.querySelectorAll('.celebracion').forEach(x => x.remove());
    const c = document.createElement('div');
    c.className = 'celebracion' + (grande ? ' grande' : '');
    const trozos = grande ? trozosHtml(90) : '';
    c.innerHTML = `${trozos}<div class="celebracion-caja"><b>${esc(titulo)}</b><span>${esc(texto)}</span>${grande && E.paraAdelantar ? '<button class="boton" data-celebra="adelantar">Adelantar tareas de mañana</button>' : ''}<button class="boton claro" data-celebra="cerrar">Seguir</button></div>`;
    document.body.appendChild(c);
    c.addEventListener('click', ev => {
      const b = ev.target.closest('[data-celebra]');
      if (!b) return;
      c.remove();
      if (b.dataset.celebra === 'adelantar') { E.adelantar = true; E.filtro = 'pendientes'; cargarVista(); }
    });
    if (!grande) setTimeout(() => c.remove(), 3500);
  }

  let temporizadorAviso;
  function aviso(texto, mal) {
    const a = document.getElementById('aviso');
    // con un cuadro abierto, el aviso de abajo queda tapado: el error se muestra adentro del cuadro
    const cuadro = mal && document.querySelector('dialog[open] .dentro');
    if (cuadro) {
      let l = cuadro.querySelector('.aviso-mal[data-error]');
      if (!l) { l = document.createElement('div'); l.className = 'aviso-mal'; l.dataset.error = '1'; l.setAttribute('role', 'alert'); cuadro.appendChild(l); }
      l.textContent = texto; l.scrollIntoView({ block: 'nearest' });
    }
    a.textContent = texto;
    a.className = 'visible' + (mal ? ' mal' : '');
    clearTimeout(temporizadorAviso);
    a.title = mal ? 'Tocá para cerrar' : '';
    a.onclick = () => { a.className = ''; };
    temporizadorAviso = setTimeout(() => { a.className = ''; }, mal ? 15000 : 2600);   // un error se lee con calma (Nielsen 9)
  }

  // Aviso con botón «Deshacer» (Shneiderman 6): la acción ya se hizo; si se toca, se revierte. Dura 8 s.
  function avisoDeshacer(texto, revertir) {
    const a = document.getElementById('aviso');
    a.textContent = texto + ' ';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'aviso-deshacer'; b.textContent = 'Deshacer';
    b.onclick = async ev => {
      ev.stopPropagation(); b.disabled = true;
      try { await revertir(); aviso('↩️ Deshecho.'); } catch (e) { falla(e); }
    };
    a.appendChild(b);
    a.className = 'visible con-deshacer';
    clearTimeout(temporizadorAviso);
    a.onclick = null; a.title = '';
    temporizadorAviso = setTimeout(() => { a.className = ''; }, 8000);
  }

  function falla(e) {
    if (e && e.codigo === 'sin_sesion') { E.mensajeLogin = PulsoApi.mensaje('sin_sesion'); render(); return; }
    aviso(e && e.message ? e.message : PulsoApi.mensaje('interno'), true);
  }

  // ---------- Login y PIN ----------

  function vistaLogin() {
    const practica = DEMO ? `<div class="practica"><b>Modo práctica.</b> Probá con DNI <b>11111111</b> (recepción), <b>22222222</b> (responsable de sede), <b>55555555</b> (profe), <b>55555557</b> (kinesiología) o <b>33333333</b> (admin). PIN <b>${PulsoDemo.PIN}</b>.</div>` : '';
    return `<main class="login"><div class="caja">
      <img src="web/logo.png" alt="The Move Club">
      <svg class="gran-pulso" viewBox="0 0 380 56" aria-hidden="true"><path d="M2 32 H150 l10 -24 l12 44 l10 -32 l8 12 H378"/></svg>
      <h1>Pulso<span>MOVE</span></h1>
      <p class="bajada">Tus tareas de recepción del día.</p>
      <form data-form="login" autocomplete="off">
        <label class="campo">DNI<input name="dni" inputmode="numeric" autocomplete="username" required placeholder="Sin puntos"></label>
        <label class="campo pin">PIN<input name="pin" type="password" inputmode="numeric" maxlength="4" pattern="\\d{4}" autocomplete="current-password" required></label>
        ${E.mensajeLogin ? `<div class="${E.mensajeLogin.startsWith("✅") ? "aviso-ok" : "error-form"}">${esc(E.mensajeLogin)}</div>` : ''}
        <button class="boton ancho">Entrar</button>
      </form>${practica}${DEMO ? '' : '<p class="bajada" style="margin:16px 0 0"><a href="?demo=1">Probar el modo práctica</a>, con datos inventados.</p>'}
    </div></main>`;
  }

  function vistaCambiarPin() {
    const s = cliente.sesion();
    return `<main class="login"><div class="caja">
      <img src="web/logo.png" alt="The Move Club">
      <h1>Tu <span>PIN</span></h1>
      <p class="bajada">Hola, ${esc(s.nombre)}. Elegí un PIN de 4 números que solo sepas vos. No pueden ser todos iguales ni seguidos (como 1234).</p>
      <form data-form="pin" autocomplete="off">
        <label class="campo pin">PIN nuevo<input name="a" type="password" inputmode="numeric" maxlength="4" required></label>
        <label class="campo pin">Repetilo<input name="b" type="password" inputmode="numeric" maxlength="4" required></label>
        ${E.mensajeLogin ? `<div class="${E.mensajeLogin.startsWith("✅") ? "aviso-ok" : "error-form"}">${esc(E.mensajeLogin)}</div>` : ''}
        <button class="boton ancho verde">Guardar PIN</button>
      </form>
    </div></main>`;
  }

  // ---------- Estructura ----------

  // Con coordinación, las pestañas se ordenan en grupos: lo mío, lo de recepción, lo de profes y lo del equipo (Emanuel, 13/11/2026)
  function pestanasDisponibles() {
    const s = cliente.sesion();
    const ocultas = (s && s.ocultas) || [];
    const dir = DIR && s && s.direccion;   // solo quien el servidor habilita (Direccion.js): «Estado del gym» le reemplaza a «Resumen de profes»
    const p = pestanasDeRol((s && s.roles) || []).filter(x => ocultas.indexOf(x[0]) < 0 && !(dir && x[0] === 'pres'));
    if (dir) p.push(['dir', '📈 Estado del gym', 'Estadísticas', 'Dirección']);
    return p;
  }

  // Todo lo que da el rol, antes de sacar lo que se le ocultó a la persona (panel de Equipo, 26/11/2026)
  // La organización nueva (Mi día / Operación / Estadísticas / Gestión) es solo para administración: Lucía, Emanuel y Daniel (dueño, sin tareas operativas).
  // Profes, recepción y coordinación de sede siguen como antes (Emanuel, 05/12/2026: "los cambios van a quedar para los admin").
  function pestanasDeRol(roles) {
    // Talentos va último de los tres: se agrega al final de todo, después de que el informe kinésico se haya puesto en su lugar
    return sumarTalentos(sumarInformeKine(sumarEntrenamiento(roles.indexOf('admin') >= 0 ? pestanasAdmin(roles) : pestanasClasicas(roles), roles), roles), roles);
  }

  // Informe kinésico (15/12/2026, web/informe_kine.js): para profes (kinesiología incluida), coordinación y administración. Va junto a Entrenamiento.
  function sumarInformeKine(p, roles) {
    if (!IK || !(roles.indexOf('profe') >= 0 || roles.indexOf('coordinador') >= 0 || roles.indexOf('admin') >= 0 || roles.indexOf('supervision') >= 0)) return p;
    const i = p.findIndex(x => x[0] === 'entre' || x[0] === 'pmes');
    p.splice(i < 0 ? p.length : i + 1, 0, ['infkine', '🩺 Informe kinésico', 'Mi día']);
    return p;
  }

  // Talentos (15/12/2026): recepción solo carga los CV que le dejan; coordinación, supervisión y administración los trabajan.
  // Va al final por lo mismo que Entrenamiento: la app abre en la primera pestaña y agregar una no tiene que cambiarle
  // la pantalla de arranque a nadie.
  function sumarTalentos(p, roles) {
    const tieneR = r => roles.indexOf(r) >= 0;
    if (!TAL || !(tieneR('recepcion') || tieneR('coordinador') || tieneR('admin') || tieneR('supervision'))) return p;
    p.push(['tal', '🧲 Talentos', tieneR('coordinador') || tieneR('admin') ? 'Gestión' : 'Mi día']);
    return p;
  }

  // La pestaña de Entrenamiento va después de «Mi mes» si la persona es profe, o al final. Nunca primera: la app abre en la primera pestaña,
  // y agregar una pestaña no tiene que cambiar con qué pantalla arranca nadie.
  function sumarEntrenamiento(p, roles) {
    if (!ENT || !(roles.indexOf('profe') >= 0 || roles.indexOf('coordinador') >= 0 || roles.indexOf('admin') >= 0 || roles.indexOf('supervision') >= 0)) return p;
    const i = p.findIndex(x => x[0] === 'pmes');
    p.splice(i < 0 ? p.length : i + 1, 0, ['entre', '🏃 Entrenamiento', 'Mi día']);
    return p;
  }

  function pestanasClasicas(roles) {
    const tiene = r => roles.indexOf(r) >= 0;
    const p = [];
    const coord = tiene('coordinador');
    if (tiene('profe')) p.push(['planes', 'Mis planes', 'Mi día'], ['pmes', tiene('recepcion') ? 'Mis planes: el mes' : 'Mi mes', 'Mi día']);
    if ((tiene('profe') || tiene('recepcion')) && !coord) p.push(['ppl', '📋 Planilla', 'Mi día']);
    if (tiene('recepcion')) p.push(['hoy', 'Mis tareas', 'Mi día'], ['mes', 'Mi mes', 'Mi día']);
    if (coord) p.push(['sede', 'Sede', 'Recepción'], ['rend', 'Rendimiento', 'Recepción']);
    if (tiene('recepcion') || coord) p.push(['consultas', 'Consultas', coord ? 'Recepción' : 'Mi día'], ['pase', 'Pase de turno', coord ? 'Recepción' : 'Mi día']);
    if (tiene('recepcion') || coord) p.push(['espera', '⏳ Lista de espera', coord ? 'Recepción' : 'Mi día']);
    if (tiene('recepcion') || coord) p.push(['reservas', 'Reservas', coord ? 'Recepción' : 'Mi día']);
    if (tiene('recepcion') || coord) p.push(['precios', '💲 Precios', coord ? 'Recepción' : 'Mi día'], ['combos', '🎁 Premio constancia', coord ? 'Recepción' : 'Mi día']);
    if (tiene('recepcion') || coord) p.push(['liq', 'Mis ingresos', coord ? 'Recepción' : 'Mi día']);
    if (tiene('profe') || coord) p.push(['liqpro', coord ? 'Liquidación (sin montos)' : '💰 Mi liquidación', coord ? 'Profes' : 'Mi día']);
    if (coord) p.push(['pres', 'Resumen', 'Profes'], ['profes', 'Planes y llegadas', 'Profes'], ['ppl', '📋 Planilla', 'Profes'], ['phor', 'Horarios y sábados', 'Profes'], ['pliq', 'Tareas del mes', 'Profes']);
    if (coord && !tiene('recepcion')) p.push(['control', '🎛️ Control', 'Gestión']);
    p.push(['cal', '📅 Calendario', coord ? 'Gestión' : 'Mi día']);
    if (coord) p.push(['ped', '📌 Pedidos', 'Gestión'], ['mej', '💡 Mejoras', 'Gestión']);
    p.push(['chat', chatEtiqueta(), coord ? 'Gestión' : 'Mi día']);
    return p;
  }

  function pestanasAdmin(roles) {
    const tiene = r => roles.indexOf(r) >= 0;
    const p = [];
    const coord = tiene('coordinador') || tiene('admin');
    // Reorganización 05/12/2026 (Emanuel): cuatro lugares, cada uno con una sola idea.
    //   Mi día        = lo mío y lo que uso todo el día: mis tareas o planes, mi mes, Planilla, Calendario y Chat (acceso rápido)
    //   Operación     = lo que se hace en recepción durante el turno (solo coordinación; recepción lo tiene en Mi día)
    //   Estadísticas  = solo mirar: sede, rendimiento, resumen y planes de los profes, control (nada se edita acá)
    //   Gestión       = todo lo que coordinación edita o programa: horarios, sábados, ausencias, tareas del mes, pedidos, mejoras, equipo, liquidaciones
    const OP = coord ? 'Operación' : 'Mi día';
    if (tiene('profe')) p.push(['planes', 'Mis planes', 'Mi día'], ['pmes', tiene('recepcion') ? 'Mis planes: el mes' : 'Mi mes', 'Mi día']);   // PulsoMOVE Profes: profes y kinesiólogos
    if (tiene('recepcion')) p.push(['hoy', 'Mis tareas', 'Mi día'], ['mes', 'Mi mes', 'Mi día']);
    // la planilla: el profe ve sus socios (16/11/2026); recepción, la de toda su sede (17/11/2026); coordinación, todas las sedes (04/12/2026)
    if (tiene('profe') || tiene('recepcion') || coord) p.push(['ppl', '📋 Planilla', 'Mi día']);
    p.push(['cal', '📅 Calendario', 'Mi día']);   // quién está, quién falta y quién cubre: todo el equipo (26/11/2026)
    p.push(['chat', chatEtiqueta(), 'Mi día']);   // mensajes entre el equipo: todos
    if (tiene('profe') && !coord) p.push(['liqpro', '💰 Mi liquidación', 'Mi día']);
    if (tiene('recepcion') && !tiene('admin')) p.push(['liq', 'Mis ingresos', 'Mi día']);   // cada una ve lo suyo
    if (tiene('recepcion') || coord) p.push(['consultas', 'Consultas', OP], ['pase', 'Pase de turno', OP]);
    // Lista de espera (24/11/2026): recepción la de su sede, coordinación todas por sede; los profes no la ven
    if (tiene('recepcion') || coord) p.push(['espera', '⏳ Lista de espera', OP]);
    // La ve recepción: es la que contesta "¿a qué hora hay menos gente?" (Emanuel, 09/11/2026)
    if (tiene('recepcion') || coord) p.push(['reservas', 'Reservas', OP]);
    if (tiene('recepcion') || coord) p.push(['combos', '🎁 Premio constancia', OP]);   // combos del premio a la constancia: quién eligió y qué retiró (09/12/2026)
    if (tiene('recepcion') || coord) p.push(['precios', '💲 Precios', OP]);   // lista de precios con buscador; la edita solo quien admin designe (05/12/2026)
    if (coord) {
      p.push(['sede', 'Sede', 'Estadísticas', 'Recepción'], ['rend', 'Rendimiento', 'Estadísticas', 'Recepción'], ['pres', 'Resumen de profes', 'Estadísticas', 'Profes'], ['profes', 'Planes y llegadas', 'Estadísticas', 'Profes']);
      if (!tiene('admin')) p.push(['liqpro', 'Liquidación (sin montos)', 'Estadísticas', 'Profes']);   // coordinación ve a todos sin plata (25/11/2026)
      if (tiene('admin') || (tiene('coordinador') && !tiene('recepcion'))) p.push(['control', '🎛️ Control', 'Estadísticas', 'Equipo']);   // quién hizo qué y cuándo usó la app (30/11/2026)
      if (tiene('admin')) p.push(['resumen', 'Resumen semanal', 'Estadísticas', 'Equipo']);
      p.push(['phor', 'Horarios', 'Gestión'], ['psab', 'Sábados y feriados', 'Gestión'], ['paus', 'Vacaciones y reemplazos', 'Gestión'], ['pliq', tiene('admin') ? 'Comisiones y tareas' : 'Tareas del mes', 'Gestión'], ['ped', '📌 Pedidos', 'Gestión'], ['mej', '💡 Mejoras', 'Gestión']);   // pedidos (18/11/2026) y mejoras (03/12/2026)
      if (tiene('admin')) p.push(['liq', 'Liquidación', 'Gestión'], ['liqpro', 'Liquidación de profes', 'Gestión'], ['admin', 'Equipo', 'Gestión']);   // admin ve a todas, con plata
    }
    return p;
  }

  // Coordinación: arriba los grupos (Mi día, Recepción, Profes, Gestión) y abajo las pestañas del grupo (Emanuel, 13/11/2026)
  const ICONO_GRUPO = { 'Mi día': '🙋', 'Recepción': '🛎️', 'Profes': '🏋️', 'Operación': '🛎️', 'Estadísticas': '📊', 'Gestión': '⚙️' };
  function navegacion(p) {
    if (p.length <= 1) return '';
    const tab = ([k, t]) => `<button role="tab" data-accion="vista" data-v="${k}" aria-selected="${E.vista === k}">${t}</button>`;
    if (!(tiene('coordinador') || tiene('admin'))) return `<nav class="pestanas" role="tablist">${p.map(tab).join('')}</nav>`;
    const grupos = [];
    p.forEach(x => { if (grupos.indexOf(x[2]) < 0) grupos.push(x[2]); });
    const actual = (p.find(x => x[0] === E.vista) || p[0])[2];
    return `<nav class="grupos-nav" aria-label="Secciones">${grupos.map(g => `<button class="grupo-boton" data-accion="grupo" data-g="${esc(g)}" aria-pressed="${g === actual}">${ICONO_GRUPO[g] || ''} ${esc(g)}</button>`).join('')}</nav>
      <nav class="pestanas" role="tablist">${p.filter(x => x[2] === actual).map((x, i, l) => (x[3] && (i === 0 || l[i - 1][3] !== x[3]) ? `<span class="sub-etiqueta" aria-hidden="true">${esc(x[3])}</span>` : '') + tab(x)).join('')}</nav>`;
  }

  function encabezado() {
    const s = cliente.sesion();
    const p = pestanasDisponibles();
    return `<header class="barra">
      <div class="fila">
        <div class="marca">${PULSO_ICONO}<span class="nombre-app">PulsoMOVE</span><img src="web/logo.png" alt="The Move Club"></div>
        <div class="quien"><b>${esc(s.nombre)}</b>${esc(SEDES[s.sede] || '')}${s.turno ? ' · ' + esc(TURNOS[s.turno] || '') : ''}</div>
        <button class="boton-salir" data-accion="salir">Salir</button>
      </div>
      ${navegacion(p)}
    </header>`;
  }

  // ---------- Reservas: el mapa de calor ----------
  // Para contestar "¿a qué hora hay menos gente?" con un dato y no de memoria (Emanuel, 09/11/2026).
  const DIAS_SEM = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const VERDE_OC = .60, AMARILLO_OC = .85;

  function colorOcup(o) {
    if (o == null || o === '') return 'gris';
    return Number(o) < VERDE_OC ? 'verde' : Number(o) < AMARILLO_OC ? 'amarillo' : 'rojo';
  }

  function vistaReservas() {
    const O = E.ocupacion;
    const selector = (tiene('admin') || tiene('coordinador')) && O && O.sedes.length > 1
      ? `<div class="filtros">${O.sedes.map(k => `<button class="chip" data-accion="sede-elegir" data-s="${k}" aria-pressed="${!!O && O.sede === k}">${SEDES[k]}</button>`).join('')}</div>` : '';
    if (!O) return selector + '<div class="cargando">Cargando las reservas…</div>';
    if (!O.patron.length) {
      // Sin el promedio de los meses igual sirve lo que viene: son datos distintos y cada uno se baja aparte
      return selector + `<div class="vacio"><p>Todavía no se calculó el mapa de calor de ${esc(SEDES[O.sede] || O.sede)}.</p>
        <p>Se arma a la mañana con lo que hay en MOVE. Si recién lo activamos, mañana ya vas a verlo.</p></div>
        ${bloqueProximos(O)}${bloqueSinReserva(O)}`;
    }
    const horas = [...new Set(O.patron.map(f => f.hora))].sort();
    const dias = [...new Set(O.patron.map(f => Number(f.clave)))].sort((a, b) => a - b);
    const celda = {};
    O.patron.forEach(f => { celda[f.clave + '|' + f.hora] = f; });
    const pct = f => (f && f.ocupacion !== '' && f.ocupacion != null) ? Math.round(Number(f.ocupacion) * 100) + '%' : '—';

    const filas = horas.map(h => `<tr><th scope="row">${esc(h)}</th>${dias.map(d => {
      const f = celda[d + '|' + h];
      if (!f) return '<td class="oc gris" title="Sin clases a esa hora"></td>';
      const titulo = `${DIAS_SEM[d]} ${h}: ${f.reservas} de ${f.cupo} lugares · medido en ${f.dias} ${f.dias === 1 ? 'día' : 'días'}`;
      return `<td class="oc ${colorOcup(f.ocupacion)}" title="${esc(titulo)}" tabindex="0" data-accion="franja" data-d="${d}" data-h="${esc(h)}"><b>${pct(f)}</b><span>${f.reservas}/${f.cupo}</span></td>`;
    }).join('')}</tr>`).join('');

    const rec = O.recomendadas || [];
    const recomendadas = rec.length
      ? `<div class="recomendadas"><b>Hoy hay más lugar a estas horas</b><div class="chips-hora">${rec.map(f =>
          `<span class="hora-libre"><b>${esc(f.hora)}</b> ${Math.round(Number(f.ocupacion) * 100)}% lleno · entran ${Math.max(0, Math.round(Number(f.cupo) - Number(f.reservas)))} más</span>`).join('')}</div>
        <span class="aclara">Si un socio te pregunta en qué horario hay menos gente, estas son. Es el promedio de los ${esc(DIAS_SEM[O.dia].toLowerCase())} de los últimos meses, no la reserva de hoy.</span></div>`
      : '<div class="recomendadas"><b>Todavía no puedo recomendarte un horario</b><span class="aclara">Hace falta más de un día medido en cada franja. Con unas semanas de datos aparece solo.</span></div>';

    const meses = (O.meses || []).slice(-8);
    const tope = Math.max(1, ...meses.map(m => Number(m.reservas)));
    const tendencia = meses.length > 1 ? `<section class="bloque"><div class="bloque-cab"><h2>Cómo viene mes a mes</h2></div>
      <div class="barras-mes">${meses.map(m => `<div class="barra-mes"><span class="valor">${m.reservas}</span>
        <i style="height:${Math.round(100 * Number(m.reservas) / tope)}%"></i><span class="mes">${esc(String(m.clave).slice(5))}</span></div>`).join('')}</div>
      <span class="aclara">Reservas por mes en ${esc(SEDES[O.sede] || O.sede)}. El último mes puede estar incompleto.</span></section>` : '';

    return selector + `<h1 class="titulo-dia">RESERVAS · ${esc((SEDES[O.sede] || O.sede).toUpperCase())}</h1>
      <p class="bajada">Qué tan llena está cada franja horaria. Sale de las reservas de los últimos meses y del cupo de cada clase en MOVE.</p>
      ${recomendadas}
      ${bloqueProximos(O)}
      ${bloqueSinReserva(O)}
      <section class="bloque"><div class="bloque-cab"><h2>Mapa de calor</h2></div>
        <div class="envoltura-tabla"><table class="calor"><thead><tr><th>Hora</th>${dias.map(d => `<th>${esc(DIAS_SEM[d].slice(0, 3))}</th>`).join('')}</tr></thead><tbody>${filas}</tbody></table></div>
        <div class="leyenda"><span class="oc verde"></span> Hay lugar <span class="oc amarillo"></span> Se está llenando <span class="oc rojo"></span> Lleno <span class="oc gris"></span> Sin clases</div>
        <span class="aclara">Cada casillero dice qué parte del cupo se ocupa en promedio. Tocá uno para ver el detalle.${O.actualizado ? ' Actualizado: ' + esc(String(O.actualizado).slice(0, 10)) : ''}</span>
      </section>
      ${tendencia}`;
  }

  function detalleFranja(d, h) {
    const f = (E.ocupacion.patron || []).find(x => String(x.clave) === String(d) && x.hora === h);
    if (!f) return;
    const libres = Math.max(0, Math.round(Number(f.cupo) - Number(f.reservas)));
    const col = colorOcup(f.ocupacion);
    dialogo(`<h3>${esc(DIAS_SEM[d])} a las ${esc(h)}</h3>
      <p><b>${f.reservas} de ${f.cupo} lugares</b> en promedio · ${col === 'rojo' ? 'está lleno' : col === 'amarillo' ? 'se está llenando' : 'hay lugar'}.</p>
      <p>${libres ? (libres === 1 ? 'Entra 1 persona más.' : `Entran ${libres} personas más.`) : 'No entra nadie más.'} De los que reservan, ${f.asistieron} ${Number(f.asistieron) === 1 ? 'viene' : 'vienen'} y ${f.ausentes} ${Number(f.ausentes) === 1 ? 'falta' : 'faltan'}.</p>
      <p class="aclara">Promedio de ${f.dias} ${f.dias === 1 ? 'día medido' : 'días medidos'} · ${f.clases} ${Number(f.clases) === 1 ? 'clase' : 'clases'} a esa hora${Number(f.sin_cupo) ? ` · ${f.sin_cupo} sin cupo cargado en MOVE` : ''}.</p>
      <button class="boton claro ancho" data-cerrar>Cerrar</button>`, dg => { dg.querySelector('[data-cerrar]').onclick = () => dg.close(); });
  }

  // Los días que vienen, clase por clase, y al tocar una los nombres de quienes reservaron.
  // El mapa de calor es el promedio de los últimos meses; esto es lo que hay anotado de verdad (Emanuel, 10/11/2026).
  function diaCorto(iso, hoy) {
    if (iso === hoy) return 'Hoy';
    const d = new Date(iso + 'T12:00:00Z'), h = new Date(hoy + 'T12:00:00Z');
    if (Math.round((d - h) / 86400000) === 1) return 'Mañana';
    return DIAS_SEM[(d.getUTCDay() + 6) % 7].slice(0, 3) + ' ' + iso.slice(8, 10);
  }

  // En el chip el día va corto por el lugar; en el texto de abajo, con el nombre entero
  function diaLargo(iso, hoy) {
    const c = diaCorto(iso, hoy);
    const d = new Date(iso + 'T12:00:00Z');
    return (c === 'Hoy' || c === 'Mañana' ? c : DIAS_SEM[(d.getUTCDay() + 6) % 7]) + ' ' + iso.slice(8, 10) + '/' + iso.slice(5, 7);
  }

  // El sello viene en UTC: se muestra en la hora de acá, que es la que la persona mira en su reloj
  function cuandoCorto(ts, hoy) {
    const d = new Date(ts);
    if (isNaN(d)) return ts.slice(0, 10);
    const dos = n => String(n).padStart(2, '0');
    const fecha = `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
    return (fecha === hoy ? 'hoy' : dos(d.getDate()) + '/' + dos(d.getMonth() + 1)) + ' ' + dos(d.getHours()) + ':' + dos(d.getMinutes());
  }

  function colorClase(f) {
    return Number(f.cupo) > 0 ? colorOcup(Number(f.reservas) / Number(f.cupo)) : 'gris';
  }

  function bloqueProximos(O) {
    const P = O.proximas || [];
    if (!P.length) {
      return `<section class="bloque"><div class="bloque-cab"><h2>Próximos días</h2></div>
        <span class="aclara">Todavía no se bajaron las reservas de los días que vienen. Se arman a la mañana y se refrescan durante el día.</span></section>`;
    }
    const fechas = [...new Set(P.map(f => f.fecha))].sort();
    const sel = fechas.indexOf(E.diaProx) >= 0 ? E.diaProx : fechas[0];
    const chips = fechas.map(f => {
      const d = P.filter(x => x.fecha === f);
      const anotados = d.reduce((s, x) => s + Number(x.reservas), 0);
      return `<button class="chip" data-accion="prox-dia" data-f="${f}" aria-pressed="${f === sel}">${esc(diaCorto(f, O.hoy))}<small> ${anotados}</small></button>`;
    }).join('');
    const delDia = P.filter(f => f.fecha === sel);
    const total = delDia.reduce((s, x) => s + Number(x.reservas), 0);
    const cupo = delDia.reduce((s, x) => s + Number(x.cupo), 0);
    const clases = delDia.map(f => `<li class="clase-prox ${colorClase(f)}" tabindex="0" data-accion="prox-clase" data-id="${esc(f.horario_id)}">
        <b class="hora">${esc(f.hora)}</b>
        <span class="que"><b>${esc(f.clase || 'Clase')}</b>${f.profe ? `<small>${esc(f.profe)}</small>` : ''}</span>
        <span class="cuenta">${f.reservas}${Number(f.cupo) ? '/' + f.cupo : ''}</span></li>`).join('');
    return `<section class="bloque"><div class="bloque-cab"><h2>Próximos días</h2></div>
      <div class="filtros dias-prox">${chips}</div>
      <p class="aclara">${esc(diaLargo(sel, O.hoy))}: <b>${total}</b> ${total === 1 ? 'reserva' : 'reservas'}${cupo ? ` de ${cupo} lugares` : ''}. Tocá una clase para ver quiénes reservaron.</p>
      <ul class="clases-prox">${clases || '<li class="aclara">Ese día no hay clases cargadas.</li>'}</ul>
      ${O.proximas_actualizado ? `<span class="aclara">Actualizado: ${esc(cuandoCorto(String(O.proximas_actualizado), O.hoy))}. Se refresca varias veces por día.</span>` : ''}</section>`;
  }

  function bloqueSinReserva(O) {
    const S = O.sin_reserva || [];
    if (!S.length) return '';
    return `<section class="bloque"><div class="bloque-cab"><h2>Vienen seguido y no reservaron</h2></div>
      <ul class="sin-reserva">${S.map(f => `<li><b>${esc(f.nombres)}</b><span>${f.reservas} ${Number(f.reservas) === 1 ? 'vez' : 'veces'} en el último mes · suele venir ${esc(f.hora)}</span></li>`).join('')}</ul>
      <span class="aclara">No tienen ninguna reserva en los días que vienen. Es para que lo tengas a mano cuando los veas o los llames: la app no le escribe a nadie.</span></section>`;
  }

  function detalleClase(id) {
    const f = (E.ocupacion.proximas || []).find(x => String(x.horario_id) === String(id));
    if (!f) return;
    const gente = String(f.nombres || '').split(' | ').filter(Boolean);
    const libres = Number(f.cupo) ? Math.max(0, Number(f.cupo) - Number(f.reservas)) : 0;
    dialogo(`<h3>${esc(diaCorto(f.fecha, E.ocupacion.hoy))} a las ${esc(f.hora)}</h3>
      <p><b>${esc(f.clase || 'Clase')}</b>${f.profe ? ' · ' + esc(f.profe) : ''}</p>
      <p>${f.reservas} ${Number(f.reservas) === 1 ? 'reserva' : 'reservas'}${Number(f.cupo) ? ` de ${f.cupo} lugares · ` + (libres ? (libres === 1 ? 'entra 1 más' : `entran ${libres} más`) : 'está completa') : ''}.</p>
      ${gente.length ? `<ol class="lista-socios">${gente.map(n => `<li>${esc(n)}</li>`).join('')}</ol>`
        : '<p class="aclara">Todavía no reservó nadie.</p>'}
      <p class="aclara">Los que están anotados en MOVE para esa clase. Puede cambiar hasta que empiece.</p>
      <button class="boton claro ancho" data-cerrar>Cerrar</button>`, dg => { dg.querySelector('[data-cerrar]').onclick = () => dg.close(); });
  }

  // ---------- Mis tareas ----------

  // La meta del día manda el avance: el total de tareas pendientes es mucho más de lo que entra en un turno
  function avance(hechas, total) {
    const meta = (E.dia && E.dia.hoy && E.dia.hoy.meta) || 0;
    const sobre = meta || total;
    const pct = sobre ? Math.min(100, Math.round(100 * hechas / sobre)) : 0;
    const enCola = cliente.pendientesDeEnvio();
    return `<section class="avance" aria-label="Avance del día">
      <div class="numeros"><b>${hechas}/${sobre}</b><span>${meta ? (hechas >= meta ? '¡meta de hoy cumplida! · seguí sumando' : 'tu meta de hoy · ' + pct + '%') : 'hechas hoy · ' + pct + '%'}</span>
        ${enCola ? `<span class="cola">${enCola} sin enviar todavía</span>` : ''}</div>
      <svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true">
        <path class="base" d="${PULSO_LARGO}" pathLength="100"/>
        <path class="lleno" d="${PULSO_LARGO}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 - pct}"/>
      </svg></section>`;
  }

  function etiquetaEstado(t) {
    if (t.estado === 'pendiente' && E.hoy && String(t.fecha) > E.hoy) return `<span class="estado adelanto">⏩ Del ${ddmm(t.fecha)}</span>`;
    if (t.estado === 'hecha' && (t.resultado_local || (t.marca && t.marca.resultado)) === 'CORREGIDO') return '<span class="estado adelanto">⏳ Falta que MOVE muestre el cambio</span>';
    if (t.estado === 'hecha') return `<span class="estado hecha">✓ ${esc(t.resultado_local || (t.marca && t.marca.resultado) || (seVerificaEnMove(t.tipo) ? 'Verificada en MOVE' : 'Hecha'))}</span>`;
    if (t.dias_pendiente >= 2) return `<span class="estado atrasada">Desde el ${ddmm(t.pendiente_desde)}</span>`;
    if (t.dias_pendiente === 1) return '<span class="estado ayer">De ayer</span>';
    return '';
  }

  const itemsDe = t => String(t.situacion).split(' · ').map(x => x.trim()).filter(Boolean);
  const checklistHtml = items => `<div class="checklist">${items.map(i => `<label><input type="checkbox" data-check="${esc(i)}"><span>${esc(i)}</span></label>`).join('')}</div>`;
  const quienHtml = items => `<div class="checklist">${items.map((it, n) => {
    const [texto, ...ops] = it.split('|');
    return `<fieldset class="quien" data-quien="${esc(texto)}"><legend>${esc(texto)}</legend>${ops.map(o => `<label><input type="radio" name="quien${n}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}</fieldset>`;
  }).join('')}</div>`;
  const CIERRE_BASE = ['Cerrar la caja', 'Baños y bolsas', 'Recepción ordenada', 'Dejar las novedades en el inbox'];

  // Tareas que no son un contacto de retención: formulario corto con el resultado ya puesto
  function formularioSimple(t, f) {
    const canal = f.conCanal ? `<label class="campo">Canal<select name="canal" required><option value="">Elegí…</option>${['AU', 'MP', 'LL', 'PR'].map(v => `<option value="${v}">${esc(NOMBRE_CANAL[v])}</option>`).join('')}</select></label>` : '<input type="hidden" name="canal" value="PR">';
    return `<form class="marca-form" data-form="marcar" data-id="${esc(t.id)}">
      ${f.opciones ? '' : `<input type="hidden" name="resultado" value="${esc(f.resultado)}">`}
      ${avisoDeCanal(t)}
      ${f.recordatorioAgenda ? '<div class="recordatorio-agenda">📅 Recordá agendarlo en la Agenda de PulsoMOVE.</div>' : ''}
      ${f.alerta ? `<div class="alerta-agenda"><b>⚠️ ${esc(f.alerta)}</b><small>${esc(f.alertaChica)}</small></div>` : ''}
      ${f.consejo ? `<div class="consejo-audio">${esc(f.consejo)}</div>` : ''}
      ${f.checklist ? checklistHtml(itemsDe(t)) : ''}
      ${f.quien ? quienHtml(itemsDe(t)) : ''}
      ${f.stock ? `<p class="aclara">Si no hay, poné 0.</p><div class="conteo-stock">${productosStockDe(t.sede).map(p => `<label class="campo">${esc(p)}<input type="number" min="0" max="99999" step="1" inputmode="numeric" required data-stock="${esc(p)}"></label>`).join('')}</div>` : ''}
      <div class="campos">${canal}
        ${f.opciones ? `<label class="campo">${esc(f.etiqueta)}<select name="resultado" required data-accion="resultado"><option value="">Elegí…</option>${f.opciones.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select></label>` : ''}
        ${f.conFecha || f.opciones ? `<label class="campo" data-campo="fecha" ${f.conFecha ? '' : 'hidden'}><span data-ayuda="fecha">${esc(PREGUNTA_FECHA[f.resultado] || 'Fecha')}</span><input name="fecha" type="date" min="${esc(E.hoy)}" ${f.conFecha ? 'required' : ''}></label>` : ''}
        <label class="campo">${esc(f.detalle)} <span class="opcional" data-ayuda="detalle">${f.obligatorio ? '(obligatorio)' : '(opcional)'}</span><textarea name="detalle" maxlength="500" ${f.obligatorio ? 'required' : ''}></textarea></label>
      </div>
      ${E.errorForm ? `<div class="error-form">${esc(E.errorForm)}</div>` : ''}
      <div class="botones"><button class="boton verde">${esc(f.boton)}</button><button type="button" class="boton claro" data-accion="cerrar">Cancelar</button></div>
    </form>`;
  }

  // 549294412345 → +54 9 2944 12-345 (solo para leerlo; el enlace usa el número entero)
  const telefonoLindo = n => { const d = String(n || '').replace(/\D/g, ''); return d.length === 13 ? `+54 9 ${d.slice(3, 7)} ${d.slice(7)}` : d; };

  // Turno en vacaciones de quien lo toma (Emanuel, 23/12/2026): reprogramar desde la tarjeta, verlo en el calendario o escribirle
  const datosAusente = t => { const s = String(t.socio_id).slice(6), i = s.lastIndexOf('_'); return { id: s.slice(0, i), fecha: s.slice(i + 1) }; };
  function bloqueAusente(t) {
    if (String(t.socio_id).indexOf('agaus-') !== 0 || t.estado === 'hecha') return '';
    const d = datosAusente(t);
    const mensaje = `¡Hola ${String(t.socio_nombre).split(' ')[0]}! Te escribimos de MOVE por tu turno del ${d.fecha.slice(8, 10)}/${d.fecha.slice(5, 7)}: ${String(t.profe).split(' ')[0]} no va a estar ese día. ¿Buscamos otro día u horario?`;
    return `<div class="ya-cargada"><button type="button" class="boton verde" data-accion="aus-reprogramar" data-id="${esc(t.id)}">📅 Reprogramar</button>
      <button type="button" class="boton claro" data-accion="aus-ver" data-id="${esc(t.id)}">Ver en el calendario</button>
      ${t.telefono ? `<a class="boton claro" href="https://wa.me/${esc(t.telefono)}?text=${encodeURIComponent(mensaje)}" target="_blank" rel="noopener">💬 Escribirle</a>` : ''}</div>`;
  }

  // Seguimiento de consulta (Emanuel, 03/12/2026): nombre y apellido arriba y el celular a un toque; si falta, se agrega ahí mismo
  function bloqueContactoConsulta(t) {
    if (String(t.tipo).indexOf('Seguimiento de consulta') !== 0) return '';
    const cambiar = `<label class="campo">${t.telefono ? 'Cambiar el celular' : 'Celular de ' + esc(t.socio_nombre)} <span class="opcional">(con código de área, sin 0 ni 15)</span><input type="tel" inputmode="tel" data-tel-consulta placeholder="2944 123456" autocomplete="off"></label>
      <div class="botones"><button type="button" class="boton claro" data-accion="tarea-telefono" data-id="${esc(t.id)}">Guardar celular</button></div>`;
    return `<div class="guia-audio" style="margin-bottom:10px"><b>${esc(t.socio_nombre)}</b>
      ${t.telefono ? `<div class="botones"><a class="boton verde" href="https://wa.me/${esc(t.telefono)}" target="_blank" rel="noopener">💬 Abrir WhatsApp · ${esc(telefonoLindo(t.telefono))}</a></div>` : '<p class="aclara" style="margin:4px 0">Todavía no tiene celular cargado: agregalo para escribirle con un clic.</p>'}
      ${t.telefono ? `<details><summary>Cambiar el celular</summary>${cambiar}</details>` : cambiar}</div>`;
  }

  function formularioMarca(t) {
    const simple = formularioDe(t.tipo);
    if (simple) return bloqueContactoConsulta(t) + formularioSimple(t, simple);
    const opt = (lista, nombres) => lista.map(v => `<option value="${esc(v)}">${esc(nombres ? nombres[v] || v : v)}</option>`).join('');
    return `${bloqueContactoConsulta(t)}<form class="marca-form" data-form="marcar" data-id="${esc(t.id)}">
      ${avisoDeCanal(t)}
      ${String(t.tipo).indexOf('Socio antiguo') === 0 ? `<div class="guia-audio"><b>Ideas para tu audio, con tus palabras</b><ol>${GUIA_ANTIGUO.map(g => `<li>${esc(g)}</li>`).join('')}</ol></div>` : ''}
      <div class="campos">
        <label class="campo">Canal<select name="canal" required><option value="">Elegí…</option>${opt(CANALES, NOMBRE_CANAL)}</select></label>
        <label class="campo">Resultado<select name="resultado" required data-accion="resultado"><option value="">Elegí…</option>${resultadosDe(t.tipo).map(g => `<optgroup label="${esc(g[0])}">${g[1].map(o => `<option value="${esc(o[0])}">${esc(o[0] === o[1] ? (NOMBRE_RESULTADO[o[0]] || o[1]) : o[1])}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label class="campo" data-campo="fecha" hidden><span data-ayuda="fecha">Fecha</span><input name="fecha" type="date" min="${esc(E.hoy)}"></label>
        <label class="campo">Detalle <span class="opcional" data-ayuda="detalle">(opcional)</span><textarea name="detalle" maxlength="500" placeholder="Día y horario del turno, qué dijo…"></textarea></label>
      </div>
      ${E.errorForm ? `<div class="error-form">${esc(E.errorForm)}</div>` : ''}
      <div class="botones"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-accion="cerrar">Cancelar</button></div>
    </form>`;
  }

  // Se cierra sola cuando MOVE muestra el dato: no se marca a mano
  function tarjetaVerificada(t, i) {
    return `<article class="tarjeta${t.estado === 'hecha' ? ' hecha' : ''}" style="--i:${i}"><div class="cabeza">
        <span class="socio">${nomSocio(t)}</span>${etiquetaServicio(t)}${etiquetaEstado(t)}
        <span class="situacion">${esc(t.situacion)}</span>
        <span class="accion">${conLinks(t.accion)}</span>${notaServicio(t)}
        ${t.estado === 'hecha' ? '' : `<span class="nota">Hacelo en MOVE y tocá el botón. Mañana MOVE lo confirma: si sigue igual, la tarea vuelve a aparecer.</span>
        <button class="boton verde" data-accion="hice-en-move" data-id="${esc(t.id)}">Ya lo hice en MOVE</button>`}
      </div></article>`;
  }

  function tarjetaLectura(t, i) {
    const m = t.marca;
    return `<article class="tarjeta${t.estado === 'hecha' ? ' hecha' : ''}" style="--i:${i}"><div class="cabeza">
        <span class="socio">${nomSocio(t)}</span>${etiquetaServicio(t)}${etiquetaEstado(t)}
        <span class="profe">Profe: ${esc(t.profe || '—')}</span>
        <span class="situacion">${esc(t.situacion)}</span>
        <span class="accion">${conLinks(t.accion)}</span>
        ${t.ultima_anotacion ? `<span class="nota">Última anotación: “${esc(t.ultima_anotacion)}”</span>` : ''}${historialSocio(t)}
        ${m ? `<span class="nota"><b>Marcó${m.ts ? ' a las ' + horaLocal(m.ts) : ''}${m.segundos ? ' · ' + duracion(Number(m.segundos)) : ''}${m.adelantada ? ' · adelantada' : ''}:</b> ${esc(NOMBRE_CANAL[m.canal] || m.canal)} · ${esc(m.resultado)}${m.fecha ? ' ' + ddmm(m.fecha) : ''}${m.detalle ? ' · ' + esc(m.detalle) : ''}</span>` : ''}
      </div></article>`;
  }

  // Socios que no usan el servicio del profe: se ve antes de escribirles (Estanislao y Emanuel, 14/12/2026)
  const SERVICIOS = { clases: ['Clases', 'Va a clases: escribile por sus clases y reservas, no por rutina ni evaluación.'],
    libre: ['Libre', 'Entrenamiento libre: usa solo las instalaciones. No le hables de plan ni de profe.'] };
  const etiquetaServicio = t => (SERVICIOS[t.servicio] ? `<span class="servicio ${esc(t.servicio)}">${SERVICIOS[t.servicio][0]}</span>` : '');
  const notaServicio = t => (SERVICIOS[t.servicio] && t.estado !== 'hecha' ? `<span class="nota">${SERVICIOS[t.servicio][1]}</span>` : '');

  // una tarea que se tiene por estar cubriendo a alguien
  const marcaCobertura = t => (t.cubre ? `<span class="de-cobertura">🔁 ${E.dia && E.dia.cobertura ? 'De ' + esc(E.dia.cobertura.titular) : 'Del reemplazo'}</span>` : '');
  function tarjeta(t, i) {
    if (esContactoExtra(t)) {
      return `<article class="tarjeta hecha" style="--i:${i}"><div class="cabeza"><span class="socio">${esc(t.socio_nombre)}</span><span class="estado hecha">✓ ${String(t.tipo).indexOf('Pedido de profe') >= 0 ? 'Pedido de profe' : 'Contacto extra'}</span>
        <span class="situacion">${esc(t.situacion)}</span><span class="accion">${esc(t.accion)}</span></div></article>`;
    }
    if (seVerificaEnMove(t.tipo)) return tarjetaVerificada(t, i);
    if (String(t.tipo).indexOf('Cierre del turno') === 0 && t.estado !== 'hecha') {
      return `<article class="tarjeta" style="--i:${i}"><button class="cabeza" data-accion="probar-cierre-real">
        <span class="socio">Checklist de cierre</span>${marcaCobertura(t)}<span class="situacion">${esc(t.situacion)}</span><span class="accion">Tocá para completarlo antes de irte</span></button></article>`;
    }
    const abierta = E.abierta === t.id;
    return `<article class="tarjeta${t.estado === 'hecha' ? ' hecha' : ''}" style="--i:${i}">
      <button class="cabeza" data-accion="abrir" data-id="${esc(t.id)}" aria-expanded="${abierta}">
        <span class="socio">${nomSocio(t)}</span>${etiquetaServicio(t)}${etiquetaEstado(t)}${marcaCobertura(t)}
        ${t.profe ? `<span class="profe">Profe: ${esc(t.profe)}</span>` : ''}
        ${String(t.tipo).indexOf('Entrena en otra sede') === 0 ? `<span class="cartel-sede">🏠 ${esc(t.situacion)}</span>` : String(t.tipo).indexOf('Encargo · Quién vendió') === 0 ? `<span class="situacion">${itemsDe(t).length} ${itemsDe(t).length === 1 ? 'socio' : 'socios'} para confirmar. Tocá y marcá una opción en cada uno.</span>` : `<span class="situacion">${esc(t.situacion)}</span>`}
        <span class="accion">${conLinks(t.accion)}</span>${notaServicio(t)}
        ${t.ultima_anotacion ? `<span class="nota">Última anotación: “${esc(t.ultima_anotacion)}”</span>` : ''}${historialSocio(t)}
        <span class="ir-marcar ${t.estado === 'hecha' ? 'lista' : ''}">${abierta ? 'Cerrar' : t.estado === 'hecha' ? '✓ Hecha' : 'Marcar'}</span>
      </button>
      ${bloqueAusente(t)}
      ${String(t.tipo).indexOf('Evaluación sin cargar') === 0 && t.estado !== 'hecha' ? `<div class="ya-cargada"><button type="button" class="boton verde" data-accion="eval-cargada" data-id="${esc(t.id)}">✓ Listo, ya está cargada</button><span class="nota">PulsoMOVE lo comprueba en MOVE. Si no aparece, la tarea vuelve.</span></div>` : ''}
      ${String(t.tipo).indexOf('Revisar profesor') === 0 && t.estado !== 'hecha' ? `<div class="ya-cargada"><button type="button" class="boton verde" data-accion="hice-en-move" data-id="${esc(t.id)}">✓ Ya lo cambié en MOVE</button><span class="nota">Mañana MOVE lo confirma: si sigue igual, la tarea vuelve a aparecer.</span></div>` : ''}
      ${abierta ? formularioMarca(t) + formularioEspera(t) : ''}
    </article>`;
  }

  // El avance cuenta lo que se puede marcar: lo que se verifica en MOVE se cierra solo a la mañana siguiente
  function deHoy(t) {
    return !esRecordatorio(t.tipo) && !esContactoExtra(t) && (t.estado === 'hecha' || String(t.fecha) <= E.hoy) && !(seVerificaEnMove(t.tipo) && t.estado !== 'hecha');
  }

  const MAS_CON_PENDIENTES = 3;     // igual que en el servidor
  function panelDia(hechas, total, profes) {
    const D = E.dia;
    const semilla = Number(E.hoy.replace(/-/g, '')) + (cliente.sesion().nombre || '').length;
    const frase = fraseDelDia(hechas, total, semilla);
    return `<section class="saludo"><b>${esc(D ? D.saludo : 'Hola')}</b><p>${esc(frase)}</p></section>
      ${avance(hechas, total)}
      ${D ? bloqueVentasLargas(D) : ''}
      <section class="logros">
        <div class="logro oro"><strong>${D ? D.puntos : 0}</strong><span>puntos del mes</span></div>
        <div class="logro"><strong>${D && D.racha ? '🔥 ' + D.racha : '0'}</strong><span>días seguidos</span></div>
        <div class="logro"><strong>${D ? D.hoy.mensajes : 0}</strong><span>mensajes hoy</span></div>
      </section>
      <p class="aclara">Plan de 3 meses: 10 puntos, el doble que un socio nuevo. Cada tarea adelantada suma uno extra.</p>
      ${D && D.hoy.pendientes ? bloqueIdeas(D, 1) : ''}
      ${D ? bloqueMotivacion(D) : ''}
      ${D && D.coach.length ? `<section class="coach">${D.coach.map(m => `<p class="${esc(m.tono)}">${m.tono === 'logro' ? '★' : '→'} ${esc(m.texto)}</p>`).join('')}</section>` : ''}
      ${profes.length ? `<section class="profes-hoy"><b>Profes de hoy en tu turno</b><p>Recordales que fichen con el QR al ingresar.</p>${profes.map(p => `<div><span>${esc(p.socio_nombre)}</span><em>${esc(String(p.situacion).replace('Primera clase a las ', ''))}</em></div>`).join('')}</section>` : ''}
      ${E.paraAdelantar ? `<button class="boton adelantar ancho" data-accion="adelantar">${E.adelantar ? 'Ocultar las de los próximos días' : `⏩ Adelantar tareas (${E.paraAdelantar})`}</button>`
        : D && tiene('recepcion') && D.hoy.pendientes <= MAS_CON_PENDIENTES ? '<button class="boton adelantar ancho" data-accion="pedir-mas">➕ Quiero más tareas</button>' : ''}
      <button class="boton ancho" data-accion="registrar">Registrar mensaje, consulta o venta</button>
      <button class="boton claro ancho" data-accion="contacto-extra">➕ Contacto extra</button>
      <button class="boton claro ancho" data-accion="pds-anotar">📌 Pedido de un socio para su profe</button>
      <button class="boton claro ancho" data-accion="garantia">Registrar pedido de garantía</button>
      <button class="boton claro ancho" data-accion="trajo-socio">🎁 Un socio trajo a un socio nuevo</button>
      <button class="boton claro ancho" data-accion="ir-combos">🎁 Premio constancia (combos)</button>
      ${avisosPendientes() ? '<button class="boton claro ancho" data-accion="activar-avisos">🔔 Activar avisos en esta PC</button>' : ''}
      ${DEMO ? '<button class="boton claro ancho" data-accion="probar-cierre">Probar la pregunta de cierre</button>' : ''}
      <div class="recordatorio">Todo contacto termina con un turno reservado o una fecha.</div>`;
  }

  // Además de las tareas: un poco de todo. Con tareas pendientes, una idea; al día, varias.
  // Sin tareas pendientes (Emanuel, 04/12/2026): se felicita, se explica y se ofrece algo para seguir (siempre hay socios antiguos para invitar a volver)
function vacioFelicitaciones() {
  const seguir = E.paraAdelantar
    ? `<button class="boton adelantar ancho" data-accion="adelantar">${E.adelantar ? 'Ocultar las de los próximos días' : `⏩ Adelantar tareas (${E.paraAdelantar}) y sumar tareas nuevas`}</button>`
    : '<p><b>¿Querés hacer tareas extra?</b> Suman el doble de puntos y no bajan tu cumplimiento si no las hacés.</p><button class="boton adelantar ancho" data-accion="pedir-mas">➕ Sí, quiero tareas extra</button>';
  return `<div class="vacio felicitaciones"><b>🎉 ¡Felicitaciones! Terminaste todas tus tareas.</b>
    <p>No te quedan tareas pendientes por ahora${E.paraAdelantar ? '' : ' y todavía no hay tareas de los próximos días'}.</p>
    <ul><li>Los socios que hace mucho que no vienen son los que más chances tienen de volver: un audio tuyo cuenta cómo está y le ofrece un turno.</li>
    <li>También podés registrar un mensaje, una consulta o un contacto extra: suman a tu día.</li></ul>${seguir}</div>`;
}

function bloqueIdeas(D, cuantas) {
    const lista = (D.ideas || []).slice(0, cuantas);
    if (!lista.length) return '';
    return `<section class="ideas"><b>${cuantas > 1 ? 'Para seguir sumando' : 'Hoy, además'}</b>${lista.map(i => `<div class="idea"><span class="idea-txt"><strong>${i.emoji} ${esc(i.titulo)}</strong><small>${esc(i.como)} Llevás ${i.llevas} de ${i.meta} este mes${i.puntos ? ` · ${i.puntos} ${i.puntos === 1 ? 'punto' : 'puntos'}` : ''}.</small></span>${i.tipo ? `<button class="boton claro" data-accion="registrar" data-tipo="${esc(i.tipo)}">Registrar</button>` : ''}</div>`).join('')}</section>`;
  }

  // Lo propio y lo del equipo: competencia y pertenencia, sin ranking entre compañeros
  function bloqueMotivacion(D) {
    const ganadas = (D.medallas || []).filter(m => m.ganada);
    const siguiente = (D.medallas || []).filter(m => !m.ganada).sort((a, b) => b.actual / b.meta - a.actual / a.meta)[0];
    const eq = D.equipo || { hechas: 0, faltan: 0 };
    const totalEq = eq.hechas + eq.faltan;
    return `${D.volvieron ? `<section class="impacto">🙌 <b>${D.volvieron === 1 ? '1 socio volvió' : D.volvieron + ' socios volvieron'}</b> este mes después de tu contacto.</section>` : ''}
      ${totalEq ? `<section class="equipo"><b>🤝 Tu sede hoy</b><div class="barrita"><i style="width:${Math.round(100 * eq.hechas / totalEq)}%"></i></div><span>Entre todos: ${eq.hechas} ${eq.hechas === 1 ? "hecha" : "hechas"}, ${eq.faltan} por hacer</span></section>` : ''}
      <section class="medallas"><b>Tus medallas del mes</b>
        ${ganadas.length ? `<div class="medallas-lista">${ganadas.map(m => `<span title="${esc(m.como)}">${m.emoji} ${esc(m.nombre)}</span>`).join('')}</div>` : ''}
        ${siguiente ? `<p>Próxima: ${siguiente.emoji} <b>${esc(siguiente.nombre)}</b> · ${esc(siguiente.como)} (${siguiente.actual}/${siguiente.meta})</p>` : '<p>¡Las ganaste todas este mes! 🎉</p>'}
      </section>`;
  }

  // ---------- Esperando confirmación ----------
  // La persona hizo lo suyo y falta que otra responda: la tarea sale de los pendientes y vuelve el día que elija.
  const SIN_ESPERA = /^(Apertura|Cierre|Controlar stock|Profes de hoy)/;
  function formularioEspera(t) {
    if (SIN_ESPERA.test(String(t.tipo)) || seVerificaEnMove(t.tipo) || t.estado !== 'pendiente') return '';
    const manana = sumarDiasIso(E.hoy, 1);
    return `<details class="espera"><summary>⏳ Estoy esperando una confirmación</summary>
      <form class="marca-form" data-form="marcar" data-id="${esc(t.id)}">
        <input type="hidden" name="canal" value="SIN CONTACTO"><input type="hidden" name="resultado" value="ESPERANDO">
        <p class="aclara">La tarea sale de tus pendientes y no te baja el cumplimiento. Vuelve a aparecer el día que elijas.</p>
        <div class="campos">
          <label class="campo">¿Qué día la vuelvo a mostrar?<input name="fecha" type="date" min="${esc(manana)}" required></label>
          <label class="campo">¿De quién o de qué esperás la respuesta? <span class="opcional">(obligatorio)</span><textarea name="detalle" maxlength="500" required placeholder="Ej.: Emanuel me confirma qué socios reevaluar"></textarea></label>
        </div>
        <div class="botones"><button class="boton verde">Dejarla en espera</button></div>
      </form></details>`;
  }

  function sumarDiasIso(iso, n) {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function bloqueEspera(lista) {
    if (!lista.length) return '';
    return `<section class="grupo espera-lista"><h2>⏳ Esperando confirmación <span class="cuenta">${lista.length}</span></h2>
      <p class="intro-grupo">No te cuentan como pendientes. Cada una vuelve a aparecer el día que elegiste.</p>
      ${lista.map(t => `<article class="tarjeta"><div class="cabeza" style="display:grid;gap:2px;padding:12px 14px">
        <span class="socio">${nomSocio(t)}</span><span class="profe">${esc(t.tipo)}</span>
        <span class="situacion">Espera: ${esc(t.en_espera.detalle)} · vuelve el ${ddmm(t.en_espera.hasta)}</span></div>
        <div class="fila-accion"><button class="boton verde" data-accion="espera-liberar" data-id="${esc(t.id)}">Ya me confirmaron</button></div></article>`).join('')}</section>`;
  }

  // Las ventas que esperan una confirmación explican por qué los números todavía no se movieron
  function bandaVentas() {
    const V = E.dia && E.dia.ventas_largas;
    if (!V) return '';
    const e = V.resumen_espera, p = V.resumen_pedidos;
    const partes = [];
    if (p) partes.push(`<div class="banda-ventas pide"><span>🔔 Tenés <b>${p.total}</b> ${p.total === 1 ? 'pedido de venta sin responder' : 'pedidos de venta sin responder'}${p.dias ? `, el más viejo hace ${p.dias} ${p.dias === 1 ? 'día' : 'días'}` : ', de hoy'}. Hasta que respondas, esas ventas no se suman a quien las vendió.</span><button class="chip" data-accion="ir-ventas">Responder</button></div>`);
    if (e) partes.push(`<div class="banda-ventas"><span>⏳ <b>${e.total}</b> ${e.total === 1 ? 'venta tuya espera' : 'ventas tuyas esperan'} la confirmación de ${esc((e.de_quienes || []).join(' y '))} (${e.nuevos} ${e.nuevos === 1 ? 'socio nuevo' : 'socios nuevos'} · ${e.largos} ${e.largos === 1 ? 'plan' : 'planes'} de 3 meses). La más vieja, hace ${e.dias} ${e.dias === 1 ? 'día' : 'días'}. No se actualizan por semana: se suman apenas las confirme.</span></div>`);
    return partes.join('');
  }

  // ---------- Premio a la constancia (web/combos.js, Api.js: beneficios_combos) ----------
  PulsoCombos.iniciar({ llamar: (a, d) => cliente.llamar(a, d), aviso: (m, mal) => aviso(m, mal), falla: e => falla(e), datos: () => E.combos,
    poner: d => { E.combos = d; render(); PulsoCombos.filtrar(); }, redibujar: () => { render(); PulsoCombos.filtrar(); } });

  // ---------- Lista de precios (web/precios.js, apps-script/Precios.js) ----------
  PulsoPrecios.iniciar({ llamar: (a, d) => cliente.llamar(a, d), aviso: (m, mal) => aviso(m, mal), falla: e => falla(e), datos: () => E.precios,
    poner: d => { E.precios = d; render(); PulsoPrecios.filtrar(); }, redibujar: () => { render(); PulsoPrecios.filtrar(); } });

  // ---------- Pedidos de coordinación (cómo se ven: web/pedidos.js) ----------
  E.pedMios = null; E.ped = null; E.pedForm = null;
  const ESP = PulsoEspera.crear({ cliente, E, esc, aviso, falla, render: () => render(), dialogo: (h, f) => dialogo(h, f), tiene, irA: v => irA(v) });
  const bandaPedidos = () => PulsoPedidos.bandaMios(E.pedMios, esc);
  // Pendientes con socios (web/pendientes.js, apps-script/Pendientes.js)
  // Liquidación de profes y kinesiología (web/liqpro.js, apps-script/LiqProfes.js)
  const TAL = typeof PulsoTalentos !== 'undefined'
    ? PulsoTalentos.crear({ cliente, E, esc, aviso, falla, render: () => render(), dialogo: (h, f) => dialogo(h, f), tiene })
    : null;
  const DIR = typeof PulsoDireccion !== 'undefined' ? PulsoDireccion.crear({ cliente, esc, falla, render: () => render(), dialogo: (h, f) => dialogo(h, f) }) : null;
  const PLP = PulsoLiqPro.crear({ cliente, E, esc, aviso, falla, dialogo: (h, f) => dialogo(h, f), tiene, recargar: () => render(), nombreMes: m => nombreMes(m) });
  // Entrenamiento (07/12/2026, web/entrenamiento.js). Apagado en producción hasta que se encienda en config.js (PULSO_ENTRENAMIENTO = true):
  // sin la llave, o si el módulo no cargó, PulsoMOVE queda exactamente como estaba. En la copia de prueba está siempre encendido.
  const ENT = ((DEMO || window.PULSO_ENTRENAMIENTO === true) && typeof PulsoEntrenamiento !== 'undefined' && typeof PulsoMotor !== 'undefined')
    ? PulsoEntrenamiento.crear({ cliente, esc, aviso, falla, tiene, recargar: () => render() }) : null;
  // Informe kinésico: todo se arma en el dispositivo, no toca el servidor. Apagado en producción hasta PULSO_INFORME_KINE = true en config.js.
  const IK = ((DEMO || window.PULSO_INFORME_KINE === true) && typeof PulsoInformeKine !== 'undefined')
    ? PulsoInformeKine.crear({ esc, aviso, recargar: () => render(), persona: () => ((cliente.sesion() || {}).nombre || '') }) : null;
  const PDS = PulsoPendientes.crear({ cliente, E, esc, aviso, falla, dialogo: (h, f) => dialogo(h, f), tiene, recargar: () => cargarVista() });

  function cargarPedidosMios() {
    cliente.llamar('pedidos_mios').then(r => {
      const igual = E.pedMios && JSON.stringify(E.pedMios) === JSON.stringify(r);
      E.pedMios = r;
      avisarPedidos(r);
      const escribiendo = document.activeElement && document.activeElement.closest && document.activeElement.closest('.pedidos-mios');
      if (!igual && !escribiendo && (E.vista === 'hoy' || E.vista === 'planes')) render();
    }).catch(() => {});
  }

  // Aviso del navegador una vez por día por pedido, cuando falta poco (o ya venció)
  function avisarPedidos(r) {
    if (DEMO) return;
    const alm = almacenSeguro();
    r.pedidos.filter(p => !p.hecho && (p.atrasado || (p.faltan != null && p.faltan <= 3))).forEach(p => {
      const k = 'pulso_ped_' + p.id + '_' + r.hoy;
      if (alm.getItem(k)) return;
      alm.setItem(k, '1');
      push('📌 ' + p.titulo, PulsoPedidos.cuando(p));
    });
  }

  function pedExcel(id) {
    const p = E.ped && E.ped.pedidos.find(x => x.id === id);
    if (!p) return;
    const celda = v => { let s = String(v == null ? '' : v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s; return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const csv = '﻿' + PulsoPedidos.filasExcel(p).map(l => l.map(celda).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'pedido-' + p.titulo.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-') + '-' + p.ciclo + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    aviso('⬇️ Pedido bajado para Excel.');
  }

  // ---------- Propuestas de mejora (Emanuel, 03/12/2026, Mejoras.js / web/mejoras.js) ----------
  // Botón flotante abajo a la izquierda (el del ranking está a la derecha). En modo práctica también va, con lo inventado.
  function botonMejora() {
    if (!cliente.sesion()) return '';
    return PulsoMejoras.botonFlotante(esc, DEMO);
  }

  async function accionMejora(a, el) {
    try {
      if (a === 'mej-abrir') {
        const etiqueta = (pestanasDisponibles().find(x => x[0] === E.vista) || [])[1] || '';
        PulsoMejoras.abrir({ dialogo: dialogo, llamar: (acc, d) => cliente.llamar(acc, d), aviso: aviso, falla: falla, esc: esc, vista: E.vista,
          pantallas: pestanasDisponibles().map(x => [x[0], String(x[1]).replace(/^[^\p{L}\p{N}]+/u, '').trim()]).filter(x => x[1]),
          info: () => ({ equipo: window.innerWidth < 760 ? 'celular' : 'compu', version: versionCargada }) });
      } else if (a === 'mej-filtro') { E.mejFiltro = el.dataset.f; render(); }
      else if (a === 'mej-estado') {
        const campo = [...app.querySelectorAll('[data-mej-resp]')].find(x => x.dataset.mejResp === el.dataset.id);
        el.disabled = true;
        E.mej = await cliente.llamar('mejora_resolver', { id: el.dataset.id, estado: el.dataset.e, respuesta: campo ? campo.value : undefined });
        render();
      }
    } catch (e) { el.disabled = false; falla(e); }
  }

  async function accionPedido(a, el) {
    const id = el.dataset.id;
    try {
      if (a === 'ped-nuevo') { E.pedForm = PulsoPedidos.vacio(); render(); window.scrollTo(0, 0); }
      else if (a === 'ped-cancelar') { E.pedForm = null; render(); }
      else if (a === 'ped-editar') { E.pedForm = Object.assign({}, E.ped.pedidos.find(x => x.id === id)); render(); window.scrollTo(0, 0); }
      else if (a === 'ped-borrar') {
        if (!confirm('¿Borrar este pedido? Se saca de la pantalla de todos y se pierde lo que cargaron.')) return;
        E.ped = await cliente.llamar('pedido_borrar', { id });
        render();
        aviso('🗑️ Pedido borrado.');
      }
      else if (a === 'ped-excel') pedExcel(id);
      else if (a === 'ped-hecho') {
        const campo = [...app.querySelectorAll('[data-ped-nota]')].find(x => x.dataset.pedNota === id);
        el.disabled = true;
        E.pedMios = await cliente.llamar('pedido_hecho', { pedido_id: id, nota: campo ? campo.value.trim() : '' });
        render();
        aviso('✅ Anotado: coordinación lo ve.');
      }
      else if (a === 'ped-deshacer') { E.pedMios = await cliente.llamar('pedido_hecho', { pedido_id: id, hecho: false }); render(); }
      else if (a === 'ped-quitar') { E.pedMios = await cliente.llamar('pedido_item_quitar', { item_id: el.dataset.item }); render(); }
    } catch (e) { el.disabled = false; falla(e); }
  }

  async function enviarFormPedido(tipo, form, btn) {
    btn.disabled = true;
    try {
      if (tipo === 'ped-item') {
        const f = new FormData(form);
        E.pedMios = await cliente.llamar('pedido_item_agregar', { pedido_id: form.dataset.id, texto: String(f.get('texto') || '').trim(), cantidad: String(f.get('cantidad') || '').trim() });
        render();
        aviso('➕ Agregado a la lista.');
        const campo = [...app.querySelectorAll('form[data-form="ped-item"]')].find(x => x.dataset.id === form.dataset.id);
        if (campo) campo.querySelector('input[name=texto]').focus();
        return;
      }
      const d = PulsoPedidos.leerFormulario(form);
      const mal = !d.titulo ? 'Poné un título.' : !d.para_roles.length && !d.para_dnis.length ? 'Elegí a quién le llega: recepción, profes o alguna persona.'
        : !d.cierra ? 'Poné la fecha límite.' : '';
      if (mal) { aviso(mal, true); btn.disabled = false; return; }
      E.ped = await cliente.llamar('pedido_guardar', d);
      E.pedForm = null;
      render();
      aviso('✅ Pedido guardado. Les aparece desde el día de aviso.');
    } catch (e) { btn.disabled = false; falla(e); }
  }

  // ---------- 📅 Turnos de evaluación: recordatorio por WhatsApp (recepción) y lo de hoy (profe) · 03/12/2026 ----------
  // Recepción le escribe al socio 2 días antes (el celular de las reevaluaciones se escribe una vez y queda en el turno). Nada se manda solo.
  const DIA_TURNO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const fechaLarga = iso => DIA_TURNO[new Date(iso + 'T12:00:00Z').getUTCDay()] + ' ' + ddmm(iso);
  const celularWa = txt => { let d = String(txt || '').replace(/\D/g, '').replace(/^00/, ''); if (d.indexOf('54') === 0 && d.length >= 12) return d.indexOf('549') === 0 ? d : '549' + d.slice(2); d = d.replace(/^0/, ''); return d.length === 10 ? '549' + d : (d.length >= 7 && d.length <= 15 ? d : ''); };
  async function cargarTurnosAviso() {
    try {
      const r = await cliente.llamar('agenda_avisos', {});
      const igual = E.turnosAv && JSON.stringify(E.turnosAv) === JSON.stringify(r);
      E.turnosAv = r;
      if (!igual && (E.vista === 'hoy' || E.vista === 'planes') && !document.activeElement.closest('.turnos-aviso')) render();
    } catch (e) { /* la banda no aparece y listo */ }
  }
  function tarjetaTurnoAviso(a, i) {
    const que = a.tipo === 'ingreso' ? 'Evaluación de ingreso' : 'Reevaluación';
    const celular = a.celular ? '' : `<label class="campo">Celular del socio <span class="opcional">(con código de área, sin 0 ni 15)</span><input type="tel" inputmode="tel" data-cel placeholder="2944 123456" autocomplete="off"></label>`;
    return `<article class="tarjeta turno-aviso" style="--i:${i}" data-turno="${esc(a.id)}"><div class="cabeza" style="display:grid;gap:3px;padding:12px 14px">
      <span class="socio">${esc(a.socio)}</span><span class="situacion"><b>📅 ${esc(que)}</b> · ${esc(fechaLarga(a.fecha))} a las ${esc(a.hora)} · ${esc(a.profe)}</span>
      ${a.no_puede ? '<span class="profe">⚠️ Dijo que no puede venir: cancelá el turno y reservale otro.</span>' : ''}</div>
      <div class="esp-cuerpo"><p class="aclara">Mandale este recordatorio por WhatsApp. Si no puede venir, avisanos y le damos otro horario.</p>
      <textarea rows="4" aria-label="Mensaje para el socio" data-texto>${esc(a.mensaje)}</textarea>${celular}
      <div class="botones"><button type="button" class="boton verde" data-accion="turno-wa" data-id="${esc(a.id)}" data-wa="${esc(a.wa || '')}">💬 Abrir WhatsApp</button>
      <button type="button" class="boton claro" data-accion="turno-aviso" data-id="${esc(a.id)}" data-r="avisado">✔ Ya le avisé</button>
      ${a.no_puede ? `<button type="button" class="boton claro" data-accion="cal-estado" data-id="${esc(a.id)}" data-e="cancelado" data-socio="${esc(a.socio)}">Cancelar turno</button>` : `<button type="button" class="boton claro" data-accion="turno-aviso" data-id="${esc(a.id)}" data-r="no_puede">No puede venir</button>`}</div></div></article>`;
  }
  // El día del ingreso: recibirlo y cargarlo en MOVE cuenta como acción de recepción; si la sede tiene café, invitárselo
  const CAFE_TXT = { tomo: 'se lo ofreciste y lo tomó', no_quiso: 'se lo ofreciste y no quiso', no_ofrecido: 'no se lo ofreciste' };
  const CAFE_BOTON = { tomo: 'Sí, lo tomó', no_quiso: 'Se lo ofrecí y no quiso', no_ofrecido: 'No se lo ofrecí' };
  function tarjetaIngresoHoy(x, i) {
    const cafe = x.hay_cafe ? `☕ <b>Recordá invitarle un café.</b> Es parte de la bienvenida.` : `☕ Acá todavía no hay café, pero ya lo vamos a tener: cuando abra, invitale uno.`;
    return `<article class="tarjeta turno-ingreso" style="--i:${i}"><div class="cabeza" style="display:grid;gap:3px;padding:12px 14px">
      <span class="socio">${esc(x.socio)}</span><span class="situacion"><b>🌟 Hoy se evalúa por primera vez</b> · a las ${esc(x.hora)} con ${esc(x.profe)}${x.no_vino ? ' · no vino' : ''}</span></div>
      <div class="esp-cuerpo"><p class="aclara">${cafe}</p>
      <div class="botones"><button type="button" class="boton ${x.cargado ? 'claro' : 'verde'}" data-accion="turno-ingreso" data-id="${esc(x.id)}" data-p="cargado" ${x.cargado ? 'disabled' : ''}>${x.cargado ? '✔ Ya lo cargaste en MOVE' : 'Ya lo recibí y lo cargué en MOVE'}</button></div>
      ${x.hay_cafe ? `<p class="aclara"><b>☕ ¿Le invitaste un café?</b>${x.cafe ? ' Anotado: ' + esc(CAFE_TXT[x.cafe]) + '.' : ''}</p><div class="botones">${Object.keys(CAFE_TXT).map(k => `<button type="button" class="boton ${x.cafe === k ? 'verde' : 'claro'}" data-accion="turno-ingreso" data-id="${esc(x.id)}" data-p="cafe" data-r="${k}">${esc(CAFE_BOTON[k])}</button>`).join('')}</div>` : ''}</div></article>`;
  }
  // Reemplazo (Emanuel, 04 y 08/12/2026): quien trabaja en el lugar de otra persona ve el cartel, y una vez por día también como ventana
  function textoCobertura(c) {
    return `Estás cubriendo a ${esc(c.titular)}, así que hacés sus tareas: son las marcadas <b>«🔁 De ${esc(c.titular)}»</b>. Te tocan los ${esc(c.dias)}, hasta el ${esc(ddmm(c.hasta))}, y cuentan como tuyas.`;
  }
  function bandaCobertura() {
    const c = E.dia && E.dia.cobertura;
    return c ? `<section class="grupo cobertura"><h2>🔁 Hoy cubrís a ${esc(c.titular)}${c.tareas ? ` · ${plural(c.tareas, 'tarea', 'tareas')} de su horario` : ''}</h2><p class="cob-texto">${textoCobertura(c)}</p></section>` : '';
  }
  function avisarCobertura() {
    const c = E.dia && E.dia.cobertura;
    if (!c || document.querySelector('dialog')) return;
    const clave = 'pulso_cobertura_' + c.hoy;
    try { if (localStorage.getItem(clave)) return; } catch (e) { return; }
    dialogo(`<h3>🔁 Hoy cubrís a ${esc(c.titular)}</h3><p>${textoCobertura(c)}</p>
      <div class="botones"><button class="boton verde" id="cob-ok">Entendido</button></div>`, d => {
      d.querySelector('#cob-ok').addEventListener('click', () => { try { localStorage.setItem(clave, '1'); } catch (e) { /* nada */ } d.close(); });
    });
  }
  // Saludo de fin de año a todo el equipo (Emanuel, 23/12/2026): hasta el 4/1, al abrir la app, una vez por día y 4 veces como mucho
  const FIESTAS_HASTA = '2027-01-04', FIESTAS_VECES = 4;
  let fiestasVisto = '';
  function avisarFiestas(s) {
    const d = new Date(), hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (hoy > FIESTAS_HASTA || fiestasVisto === s.nombre || document.querySelector('dialog')) return;
    const clave = 'pulso_fiestas_2026_' + s.nombre;
    try {
      const dias = JSON.parse(localStorage.getItem(clave) || '[]');
      if (dias.indexOf(hoy) >= 0 || dias.length >= FIESTAS_VECES) { fiestasVisto = s.nombre; return; }
      localStorage.setItem(clave, JSON.stringify(dias.concat(hoy)));
    } catch (e) { return; }
    fiestasVisto = s.nombre;
    const nombre = String(s.nombre || '').split(' ')[0];
    dialogo(`<div class="fiestas"><h3>🎄 ¡Felices fiestas, ${esc(nombre)}!</h3>
      <p>Gracias por todo lo que pusiste este año en MOVE. Que lo disfrutes mucho con los tuyos.</p>
      <img src="web/fiestas-2026.jpg" alt="Tarjeta de The Move Club: ¡Feliz Navidad y felices fiestas! Gracias por sumar tu energía, tu dedicación y tu huella en cada entrenamiento. ¡Por un cierre increíble y un 2027 lleno de movimiento!">
      <div class="botones"><button type="button" class="boton verde" id="fiestas-ok">¡Gracias!</button></div></div>`, v => {
      v.querySelector('#fiestas-ok').addEventListener('click', () => v.close());
    });
  }
  function bandaTurnos() {
    const R = E.turnosAv && E.turnosAv.recepcion;
    if (!R || !tiene('recepcion')) return '';
    const hoyIng = (R.ingresos_hoy || []).filter(x => x.en_hora || x.cargado);
    const luego = (R.ingresos_hoy || []).filter(x => !x.en_hora && !x.cargado);
    const ingresos = hoyIng.length ? `<section class="grupo turnos-aviso"><h2>🌟 Ingresos de hoy <span class="cuenta">${hoyIng.length}</span></h2>
      <p class="intro-grupo">Recibirlo y cargarlo en MOVE lleva su tiempo: marcalo y cuenta en tus puntos y en tus ingresos del mes.</p>${hoyIng.map(tarjetaIngresoHoy).join('')}</section>` : (luego.length ? `<p class="aclara">🌟 Hoy se evalúa más tarde: ${luego.map(x => esc(x.hora) + ' ' + esc(x.socio)).join(' · ')}. Un rato antes te aparece acá para recibirlo.</p>` : '');
    if (!R.avisos.length) return ingresos + (R.avisados_hoy ? `<section class="grupo turnos-aviso"><h2>📅 Turnos de evaluación <span class="cuenta">al día</span></h2><p class="intro-grupo">Ya avisaste a ${plural(R.avisados_hoy, 'socio', 'socios')} hoy.</p></section>` : '');
    return ingresos + `<section class="grupo turnos-aviso"><h2>📅 Avisar turnos de evaluación <span class="cuenta">${R.avisos.length}</span></h2>
      <p class="intro-grupo">Se avisa 2 días antes por WhatsApp. Abrí el mensaje, mandalo y marcá qué pasó. <b>Es obligatorio para cerrar el día.</b> Cada aviso cuenta como mensaje y suma un punto. Nada se manda solo.</p>${R.avisos.map(tarjetaTurnoAviso).join('')}</section>`;
  }
  function bandaTurnosProfe() {
    const P = E.turnosAv && E.turnosAv.profe;
    if (!P || (!P.hoy.length && !P.manana.length)) return '';
    const fila = t => `<li><b>${esc(t.hora)}</b> · ${esc(t.socio)} <small>${t.tipo === 'ingreso' ? 'evaluación de ingreso' : 'reevaluación'}${t.no_puede ? ' · ⚠️ avisó que no puede' : t.avisado ? ' · ya confirmado' : ''}</small></li>`;
    return `<section class="grupo turnos-aviso"><h2>📅 Tus evaluaciones <span class="cuenta">${P.hoy.length + P.manana.length}</span></h2>
      ${P.hoy.length ? `<p class="intro-grupo"><b>Hoy</b></p><ul class="lista-turnos">${P.hoy.map(fila).join('')}</ul>` : '<p class="intro-grupo">Hoy no tenés evaluaciones.</p>'}
      ${P.manana.length ? `<p class="intro-grupo"><b>Mañana</b></p><ul class="lista-turnos">${P.manana.map(fila).join('')}</ul>` : ''}</section>`;
  }
  async function accionTurnoIngreso(el) {
    el.disabled = true;
    try { await cliente.llamar('agenda_ingreso', Object.assign({ id: el.dataset.id, paso: el.dataset.p }, el.dataset.r ? { respuesta: el.dataset.r } : {})); aviso(el.dataset.p === 'cargado' ? '✅ Anotado: ingreso cargado. Suma a tus puntos.' : '☕ Anotado.'); cargarTurnosAviso(); cargarVista(); } catch (e) { el.disabled = false; falla(e); }
  }
  async function accionTurnoAviso(el) {
    const caja = el.closest('[data-turno]');
    const cel = caja && caja.querySelector('[data-cel]');
    if (el.dataset.accion === 'turno-wa') {
      let url = (el.dataset.wa || '').split('?')[0];
      const texto = (caja.querySelector('[data-texto]') || {}).value || '';
      if (cel) { const n = celularWa(cel.value); if (!n) { aviso('Escribí el celular del socio (solo números; con código de área si es argentino, ej. 2944 123456).', true); cel.focus(); return; } url = 'https://wa.me/' + n; }
      window.open(url + '?text=' + encodeURIComponent(texto), '_blank', 'noopener');
      return;
    }
    el.disabled = true;
    try {
      await cliente.llamar('agenda_aviso', Object.assign({ id: el.dataset.id, resultado: el.dataset.r }, cel && celularWa(cel.value) ? { celular: cel.value } : {}));
      aviso(el.dataset.r === 'avisado' ? '✅ Anotado: ya le avisaste.' : 'Anotado: no puede venir. Cancelá el turno y reservale otro.');
      cargarTurnosAviso();
    } catch (e) { el.disabled = false; falla(e); }
  }

  async function accionTareaTelefono(el) {
    const campo = el.closest('.guia-audio').querySelector('[data-tel-consulta]');
    if (!celularWa(campo.value)) { aviso('Escribí el celular (solo números; con código de área si es argentino, ej. 2944 123456).', true); campo.focus(); return; }
    el.disabled = true;
    try {
      const r = await cliente.llamar('tarea_telefono', { id: el.dataset.id, telefono: campo.value });
      const t = (E.tareas || []).find(x => x.id === el.dataset.id);
      if (t) (E.tareas || []).forEach(x => { if (x.socio_id === t.socio_id) x.telefono = r.telefono; });
      aviso('Celular guardado.');
      render();
    } catch (e) { el.disabled = false; falla(e); }
  }

  // Para qué es cada mensaje de socio nuevo y qué mandar (Emanuel, 03/12/2026: recepción no sabía el motivo). Semana 2 = mensaje personal; semana 3 = encuesta, solo si respondió.
  const MOTIVOS_NUEVOS = [
    ['Socio nuevo · semana 1: mensaje de bienvenida', 'Entrena libre: solo usa las instalaciones. Alcanza con que se sienta bienvenido.', 'Mandale un mensaje corto de bienvenida. No le hables de rutina, turnos ni profe.'],
    ['Socio nuevo · semana 1', 'Para que el socio arranque bien: con la rutina y los turnos fijos ya reservados es mucho más probable que siga viniendo.', 'Confirmale que tenga su rutina y sus turnos de la semana. Si falta algo, resolvelo en el momento.'],
    ['Socio nuevo · semana 2', 'Para saber, con una pregunta simple, cómo se siente en su primera semana y arreglar a tiempo lo que no le guste. Es un mensaje tuyo, personal: todavía no es una encuesta.', 'Escribile con tus palabras, por ejemplo: «¿Cómo te sentiste en tu primera semana? ¿Hay algo que podamos mejorar?». No le hables de encuestas. Si responde, anotá «Respondió»: la semana que viene (semana 3) se le manda la encuesta. Si hablaron en persona en vez de por mensaje, en Canal elegí «En persona» y en Resultado «Lo hablamos en persona».'],
    ['Socio nuevo · semana 3', 'Es la encuesta de satisfacción: cuenta cómo le fue en el primer tiempo y nos deja mejorar. Solo se le manda a quien respondió el mensaje de la semana 2.', 'Si respondió el mensaje de la semana 2, mandale la encuesta. Si no respondió, no se la mandes.'],
    ['Socio nuevo · semana 4', 'Una revisión corta de 10 minutos con su profe ayuda a ajustar el plan antes de que pierda el ritmo.', 'Reservale 10 minutos con su profe esta semana.'],
  ];
  function motivoDeTipo(tipo) {
    const m = MOTIVOS_NUEVOS.find(x => String(tipo).indexOf(x[0]) === 0);
    return m ? `<div class="motivo-tipo" style="margin:6px 0 10px;padding:10px 12px;border-left:3px solid var(--acento,#16a34a);background:rgba(127,127,127,.08);border-radius:6px"><p style="margin:0 0 4px"><b>💡 Para qué es:</b> ${esc(m[1])}</p><p style="margin:0"><b>✉️ Qué mandarle:</b> ${esc(m[2])}</p></div>` : '';
  }
  function vistaHoy() {
    if (!E.tareas) return '<div class="cargando">Cargando tus tareas…</div>';
    const profes = E.tareas.filter(t => esRecordatorio(t.tipo));
    const sinRecordatorios = E.tareas.filter(t => !esRecordatorio(t.tipo));
    const enEspera = sinRecordatorios.filter(t => t.en_espera && t.estado === 'pendiente');
    const todas = sinRecordatorios.filter(t => !(t.en_espera && t.estado === 'pendiente'));
    const delDia = todas.filter(deHoy);
    const hechas = delDia.filter(t => t.estado === 'hecha').length;
    const tipos = [];
    todas.forEach(t => { if (tipos.indexOf(t.tipo) < 0) tipos.push(t.tipo); });
    const visibles = todas.filter(t => (E.filtro === 'todas' || (E.filtro === 'hechas') === (t.estado === 'hecha')) && (!E.tipo || t.tipo === E.tipo) && (!E.servicio || (t.servicio || 'resto') === E.servicio));
    const porNivel = NIVELES.map(n => [n, tipos.map(tipo => [tipo, visibles.filter(t => t.tipo === tipo && nivelDeTarea(t) === n.n)]).filter(g => g[1].length)]).filter(x => x[1].length);
    const primera = E.filtro === 'pendientes' ? visibles.find(t => t.estado === 'pendiente' && deHoy(t) && !String(t.tipo).startsWith('Cierre')) : null;
    const grupoHtml = ([tipo, lista]) => `<section class="grupo"><h2>${esc(tipo)} <span class="cuenta">${lista.length}</span></h2>${lista[0].intro ? `<p class="intro-grupo">${esc(lista[0].intro)}</p>` : ''}${motivoDeTipo(tipo)}${lista.map(t => tarjeta(t, i++)).join('')}</section>`;
    let i = 0;
    // «Lista de espera de hoy» va justo después del bloque que trae el checklist de apertura (la tarea principal); si no hay apertura pendiente, al final
    let esperaPendiente = true;
    const pedidosProfes = () => PDS.bloqueRecepcion(E.dia && E.dia.pedidos_profes);
    const trasApertura = () => (conApertura ? pedidosProfes() : '') + bandaTurnos() + ESP.bandaHoy();
    // el beneficio por avisar va en primer lugar, solo detrás del checklist de apertura
    const avisar = bandaAvisarBeneficio();
    const conApertura = porNivel.some(([, grupos]) => grupos.some(g => /^Apertura/.test(g[0])));
    let avisado = false;
    const conAvisar = tipo => { if (avisado || !/^Apertura/.test(tipo)) return ''; avisado = true; return avisar; };
    const listaDespuesDeApertura = (n, grupos) => { if (esperaPendiente && grupos.some(g => /^Apertura/.test(g[0]))) { esperaPendiente = false; return true; } return false; };
    const chip = (k, txt) => `<button class="chip" data-accion="filtro" data-f="${k}" aria-pressed="${E.filtro === k}">${txt}</button>`;
    const pend = todas.filter(t => t.estado === 'pendiente' && deHoy(t));
    const urgentes = pend.filter(t => nivelDeTarea(t) === 1).length;
    const meta = (E.dia && E.dia.hoy && E.dia.hoy.meta) || delDia.length;
    const numero = (n, txt, clase, extra) => `<div class="dato ${clase || ''}"><strong>${n}</strong><span>${txt}</span>${extra || ''}</div>`;
    const datos = `<div class="datos-dia">${numero(`${hechas}<small>/${meta}</small>`, 'tu meta de hoy', 'avanza', `<i><b style="width:${Math.min(100, Math.round(100 * hechas / (meta || 1)))}%"></b></i>`)}${
      numero(pend.length, 'pendientes')}${numero(urgentes, 'primero esto', urgentes ? 'alerta' : '')}${numero(E.dia ? E.dia.hoy.mensajes : 0, 'mensajes hoy')}${numero(E.dia ? E.dia.puntos : 0, 'puntos del mes', 'oro', E.dia && E.dia.racha ? `<span>🔥 ${E.dia.racha} días seguidos</span>` : '')}</div>${
      cliente.pendientesDeEnvio() ? `<div class="sin-enviar" role="status">⚠️ ${cliente.pendientesDeEnvio()} sin enviar todavía. No cierres la app hasta que vuelva la conexión.</div>` : ''}`;
    return `<div class="dos-columnas mis-tareas con-derecha"><aside class="lado">${panelDia(hechas, delDia.length, profes)}</aside><aside class="derecha">${bandaReservas()}</aside><div class="principal">
      <h1 class="titulo">${esc(tituloDia(E.hoy))} <span>·</span> hoy</h1>
      <p class="bajada">Ordenadas por prioridad. Tocá una tarea para marcarla.</p>
      ${bannerPlanillaPulso()}
      ${bannerAgendaPulso()}
      ${datos}
      <div class="filtros">${chip('pendientes', 'Pendientes')}${chip('hechas', 'Hechas')}${chip('todas', 'Todas')}
        <select data-accion="tipo" aria-label="Tipo de tarea"><option value="">Todos los tipos</option>${tipos.map(t => `<option ${E.tipo === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        ${E.servicio || todas.some(t => t.servicio) ? `<select data-accion="servicio" aria-label="Clases o libre"><option value="">Todos los socios</option>${[['clases', 'Solo clases'], ['libre', 'Solo libres'], ['resto', 'Entrenados y demás']].map(o => `<option value="${o[0]}" ${E.servicio === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>` : ''}
      </div>
      ${bandaCobertura()}
      ${bloqueAvisosCondicion(E.dia && E.dia.avisos_condicion, 'dia')}
      ${primera ? `<button class="empeza" data-accion="abrir" data-id="${esc(primera.id)}"><b>👉 Empezá por acá</b><span>${esc(primera.socio_nombre)} · ${esc(primera.tipo)}</span></button>` : ''}
      ${conApertura ? '' : pedidosProfes() + avisar}
      ${porNivel.length ? porNivel.map(([n, grupos]) => `<section class="nivel nivel-${n.n}">${n.titulo ? `<h2 class="nivel-titulo">${n.emoji} ${esc(n.titulo)}<small>${esc(n.ayuda)}</small></h2>` : ''}${grupos.map(g => grupoHtml(g) + conAvisar(g[0])).join('')}</section>` + (listaDespuesDeApertura(n, grupos) ? trasApertura() : '')).join('') + (esperaPendiente ? trasApertura() : '')
        : trasApertura() + (E.filtro === 'pendientes' ? vacioFelicitaciones() : '<div class="vacio">No hay tareas para mostrar.</div>')}
      ${bloqueEspera(enEspera)}
      ${E.dia && !E.dia.hoy.pendientes && E.filtro === 'pendientes' ? bloqueIdeas(E.dia, 3) : ''}
    </div></div>`;
  }

  // Cartel grande para recepción (Emanuel, 11/12/2026): los turnos se cargan en PulsoMOVE, no en el calendario de Google
  function bannerAgendaPulso() {
    // Se muestra hasta el domingo 27/12; desde el lunes 28/12 ya no (Emanuel, 23/12/2026)
    if (!tiene('recepcion') || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }) >= '2026-12-28') return '';
    return `<div class="banner-agenda-pulso" role="alert"><b>📣 ¡IMPORTANTE!</b><strong>Cargá la agenda desde PulsoMOVE, <u>no</u> desde el calendario de Google.</strong>
      <span>Reservá el turno en la solapa Calendario, con «➕ Reservar evaluación». Lo que se carga directo en Google no cuenta acá y después alguien tiene que pasarlo a mano.</span></div>`;
  }

  // Cartel grande para recepción (Emanuel, 27/12/2026): la planilla de Pulso pasa a ser la oficial. Hasta el 31/01/2027.
  function bannerPlanillaPulso() {
    if (!tiene('recepcion') || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }) > '2027-01-31') return '';
    return `<div class="banner-agenda-pulso" role="alert"><b>📣 ¡IMPORTANTE!</b><strong>Trabajá con la planilla de Pulso, <u>no</u> con el Excel. Va a ser la oficial.</strong>
      <span>Anotá ahí la condición (activo, derivado, vacaciones, baja) y las observaciones de cada socio. Lo que haya que corregir te aparece acá, en «Corregir en la planilla de Pulso».</span>
      <button class="boton" data-accion="vista" data-v="ppl">📋 Abrir la planilla</button></div>`;
  }

  // ---------- PulsoMOVE Profes: planes a renovar (Profes.js) ----------
  // Profes y kinesiólogos trabajan igual: el socio nuevo hace el plan ese día, después los vencidos y después lo que vence (Emanuel, 10/11/2026).

  function estadoPlan(t) {
    if (t.estado === 'hecha') return '<span class="estado hecha">Hecho</span>';
    if (t.tipo === 'Plan nuevo') return '<span class="estado atrasada">Hoy</span>';
    if (t.atraso > 0) return `<span class="estado atrasada">${t.atraso} día${t.atraso > 1 ? 's' : ''} de atraso</span>`;
    return '';
  }

  function detallePlan(t) {
    if (t.tipo === 'Plan nuevo') return `Socio nuevo${t.alta ? ' desde el ' + ddmm(t.alta) : ''}`;
    if (t.vence) {
      const dias = t.vence < E.planes.hoy ? Math.round((Date.parse(E.planes.hoy) - Date.parse(t.vence)) / 86400000) : 0;
      return (dias ? 'Se le venció el ' : 'Vence el ') + ddmm(t.vence) + (dias ? ` · hace ${dias} día${dias > 1 ? 's' : ''}` : '');
    }
    return t.tipo;
  }

  // Cuánto usó el socio su plan: lo que el profe necesita para decidir si ya es hora de cambiarlo (Emanuel, 06/12/2026).
  // El plan se cambia todos los meses; con 12 veces o más (3 por semana en un mes) o 4 veces con el plan vencido, ya se usó de más.
  const USOS_PLAN_MES = 12, USOS_VENCIDO = 4, USOS_VENCIDO_MUCHO = 8;
  function usoPlan(t) {
    if (t.tipo === 'Plan nuevo' || t.vino_plan === '' || t.vino_plan == null) return '';
    const vp = Number(t.vino_plan), vv = t.vino_vencido === '' || t.vino_vencido == null ? null : Number(t.vino_vencido);
    const vencido = t.vence && t.vence < E.planes.hoy;
    const toca = vp >= USOS_PLAN_MES || (vv != null && vv >= USOS_VENCIDO);
    return `<span class="uso-plan">${vencido && vv != null ? `<span>Ya vino <b>${vez(vv)}</b> desde que se le venció</span>` : ''}
      <span>Hizo este plan <b>${vez(vp)}</b> desde que se armó${t.creado ? ' el ' + esc(ddmm(t.creado)) : ''}</span>
      ${toca ? `<span class="uso-aviso${vv != null && vv >= USOS_VENCIDO_MUCHO ? ' mucho' : ''}">⚠️ Ya lo usó de más: es hora de modificarlo o customizarlo</span>` : ''}</span>`;
  }

  function tarjetaPlan(t, i, puedeMarcar, puedeTraer) {
    return `<article class="tarjeta${t.estado === 'hecha' ? ' hecha' : ''}" style="--i:${i}"><div class="cabeza">
        <span class="socio">${nomSocio(t, 'routines')}</span>${estadoPlan(t)}
        <span class="situacion"><b>${esc(t.tipo)}</b> · ${esc(detallePlan(t))}</span>
        ${usoPlan(t)}
        <span class="accion">${esc(t.accion)}</span>
        ${t.nota ? `<span class="nota">“${esc(t.nota)}”</span>` : ''}
      </div>
      ${puedeTraer ? `<div class="fila-accion"><button class="boton claro" data-accion="plan-traer" data-id="${esc(t.id)}">Traerlo a hoy</button></div>` : ''}
      ${puedeMarcar && t.estado === 'pendiente' ? otraSituacion(t) : ''}
      ${puedeMarcar ? `<div class="fila-accion">${t.estado === 'hecha'
        ? `<button class="boton claro" data-accion="plan-marcar" data-id="${esc(t.id)}" data-hecha="0">Deshacer</button><span class="aclara">Se cierra sola cuando MOVE muestre el plan nuevo.</span>`
        : `<button class="boton verde" data-accion="plan-marcar" data-id="${esc(t.id)}" data-hecha="1">Listo, lo renové</button>`}</div>` : ''}
    </article>`;
  }

  const opcionesRec = lista => lista.map(u => `<option value="${esc(u.dni)}">${esc(u.nombre)}</option>`).join('');

  function opcionesProfes(op) {
    return `<option value="">No sé de quién es</option>${op.profes.map(n => `<option>${esc(n)}</option>`).join('')}`;
  }

  // En las reevaluaciones: siempre la opción de avisar que no es mi entrenado
  function noEsMioSocio(x) {
    const op = (E.planes.mio && E.planes.mio.opciones) || { profes: [], recepcion: [] };
    return `<details class="otra-situacion"><summary>No es mi entrenado</summary>
      <div class="fila-accion"><span class="aclara">Es de</span>
        <select data-noes-profe="${esc(x.socio_id)}" aria-label="De qué profesional es">${opcionesProfes(op)}</select>
        <span class="aclara">· avisarle a</span>
        <select data-noes-rec="${esc(x.socio_id)}" aria-label="A quién de recepción">${opcionesRec(op.recepcion)}</select>
        <button class="boton claro" data-accion="no-es-mio" data-s="${esc(x.socio_id)}" ${op.recepcion.length ? '' : 'disabled'}>Avisar a recepción</button></div>
    </details>`;
  }

  const diaMas = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  function otraSituacion(t) {
    const op = (E.planes.mio && E.planes.mio.opciones) || { profes: [], recepcion: [] };
    return `<details class="otra-situacion"><summary>Otra situación</summary>
      <div class="fila-accion"><span class="aclara">No es mi entrenado, es de</span>
        <select data-otra-profe="${esc(t.id)}" aria-label="De qué profesional es">${opcionesProfes(op)}</select>
        <span class="aclara">· avisarle a</span>
        <select data-otra-rec="${esc(t.id)}" aria-label="A quién de recepción">${opcionesRec(op.recepcion)}</select>
        <button class="boton claro" data-accion="otra-situacion" data-que="otro_profe" data-id="${esc(t.id)}" ${op.recepcion.length ? '' : 'disabled'}>Avisar a recepción</button></div>
      <div class="fila-accion"><span class="aclara">Está de vacaciones, vuelve el</span>
        <input type="date" data-vac="${esc(t.id)}" min="${esc(diaMas(E.planes.hoy, 1))}" max="${esc(diaMas(E.planes.hoy, 60))}" aria-label="Fecha en que vuelve">
        <details class="porque"><summary aria-label="Por qué hace falta la fecha" title="Por qué hace falta la fecha">!</summary><p><b>La fecha es importante.</b> Con ella, el socio sale de tu lista y vuelve solo ese día, y recepción puede cargar las vacaciones para que no cuente como baja. Sin fecha nadie sabe cuándo retomarlo y se puede quedar sin plan.</p></details>
        <button class="boton claro" data-accion="otra-situacion" data-que="vacaciones" data-id="${esc(t.id)}">Guardar vacaciones</button></div>
      <div class="fila-accion"><button class="boton claro" data-accion="otra-situacion" data-que="papel" data-id="${esc(t.id)}">Tiene el plan en papel</button></div>
    </details>`;
  }

  function cifrasPlanes(r) {
    const c = (n, txt, clase) => `<div class="${clase || ''}"><strong>${n}</strong><span>${txt}</span></div>`;
    return `<div class="cifras">${c(r.pendientes_hoy, 'para hoy', r.pendientes_hoy ? '' : 'bien')}${c(r.atrasadas, 'atrasados', r.atrasadas ? 'mal' : 'bien')}${c(r.hechas_hoy, 'hechos hoy', 'bien')}${c(r.hechas_mes, 'hechos este mes')}${c(r.proximas, 'próximos 7 días')}${c(r.en_agenda, 'en los próximos 30 días')}</div>`;
  }

  // Reevaluaciones: solo una recomendación. El profe se la pide a recepción, que la coordina con el socio (Emanuel, 10/11/2026).
  function haceCuanto(x) {
    return x.ultima_eval ? `Última evaluación: ${ddmm(x.ultima_eval)} (hace ${x.dias} días)` : 'Sin evaluación cargada';
  }

  function botonPedir(x) {
    if (x.pedida) return '<span class="estado hecha">Pedida a recepción</span>';
    if (!x.propuesta) return '<span class="aclara">Esta semana no encontramos un horario con vos.</span>';
    const equipo = ((E.planes.mio.reeval.recepcion || {})[x.sede]) || [];
    const opciones = equipo.map(u => `<option value="${esc(u.dni)}" ${u.dni === x.sugerida_dni ? 'selected' : ''}>${esc(u.nombre)}${u.dni === x.sugerida_dni ? ' (está a esa hora)' : ''}</option>`).join('');
    return `${equipo.length > 1 ? `<select data-reeval-a="${esc(x.socio_id)}" aria-label="A quién de recepción">${opciones}</select>` : ''}
      <button class="boton verde" data-accion="reeval-pedir" data-s="${esc(x.socio_id)}" data-f="${esc(x.propuesta.fecha)}" data-h="${esc(x.propuesta.hora)}">${equipo.length === 1 ? 'Pedírsela a ' + esc(equipo[0].nombre.split(' ')[0]) : 'Pedírsela a recepción'}</button>`;
  }

  // Posponer (Emanuel, 02/12/2026): por qué y hasta cuándo; ese día vuelve a recomendarse
  const MOTIVOS_POSPONER = ['Hubo un impasse', 'Lesión o salud', 'Vacaciones o viaje', 'No está en condiciones', 'Otro'];
  function fechaEn(dias) {
    const d = new Date((E.hoy || new Date().toISOString().slice(0, 10)) + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  }
  function posponerSocio(x) {
    return `<details class="otra-situacion"><summary>Posponer la reevaluación</summary>
      <div class="fila-accion"><span class="aclara">Se pospone por</span>
        <select data-pos-motivo="${esc(x.socio_id)}" aria-label="Motivo">${MOTIVOS_POSPONER.map(m => `<option>${esc(m)}</option>`).join('')}</select>
        <span class="aclara">· volvérmela a mostrar el</span>
        <input type="date" data-pos-fecha="${esc(x.socio_id)}" value="${fechaEn(28)}" min="${fechaEn(1)}" aria-label="Fecha para volver a mostrarla">
      </div>
      <div class="fila-accion"><input type="text" data-pos-nota="${esc(x.socio_id)}" maxlength="200" placeholder="Detalle (obligatorio si elegís Otro)" aria-label="Detalle">
        <button class="boton claro" data-accion="reeval-posponer" data-s="${esc(x.socio_id)}">Posponer</button></div>
    </details>`;
  }

  // "Ya la reevalué" (Emanuel, 21/12/2026): el profe pone qué día la hizo; el servidor lo coteja con la evaluación que muestra MOVE
  function yaReevaluadaSocio(x) {
    return `<details class="otra-situacion"><summary>Ya la reevalué</summary>
      <div class="fila-accion"><span class="aclara">La reevalué el</span>
        <input type="date" data-hecha-fecha="${esc(x.socio_id)}" value="${fechaEn(0)}" min="${fechaEn(-60)}" max="${fechaEn(0)}" aria-label="Fecha de la reevaluación">
        <button class="boton claro" data-accion="reeval-hecha" data-s="${esc(x.socio_id)}">Anotar</button></div>
      <p class="aclara">La buscamos en MOVE: si la cargaron en esa fecha (o hasta 4 días después) queda confirmada.</p>
    </details>`;
  }

  function estadoYaHecha(y) {
    if (!y) return '';
    if (y.estado === 'confirmada') return `<span class="estado hecha">✔ Reevaluada el ${esc(ddmm(y.fecha))} · confirmada en MOVE</span>`;
    if (y.estado === 'esperando') return `<span class="estado adelanto">⏳ Reevaluada el ${esc(ddmm(y.fecha))} · esperando que MOVE la muestre</span>`;
    return `<span class="estado atrasada">⚠️ Dijiste que la reevaluaste el ${esc(ddmm(y.fecha))}, pero no la encontramos en MOVE · revisá si está cargada</span>`;
  }

  function tarjetaReeval(x, i) {
    const p = x.propuesta;
    const pos = x.pospuesta, antes = x.estuvo_pospuesta;
    const ya = x.ya_hecha, resuelta = !!ya && ya.estado !== 'no_aparece';
    const estado = pos ? `<span class="estado adelanto">⏸ Pospuesta hasta el ${esc(ddmm(pos.hasta))} · ${esc(pos.motivo)}</span>` : (x.dias != null && x.dias >= (E.planes.mio.reeval.meta_dias || 56) ? '<span class="estado atrasada">Toca reevaluar</span>' : '');
    return `<article class="tarjeta${x.pedida ? ' hecha' : ''}" style="--i:${i}"><div class="cabeza">
        <span class="socio">${nomSocio(x, 'routines')}</span>${x.vacaciones ? `<span class="estado adelanto">🏖 De vacaciones, vuelve el ${esc(ddmm(x.vacaciones))}</span>` : estado}
        <span class="situacion">${esc(haceCuanto(x))}</span>
        ${ya && !x.pedida ? estadoYaHecha(ya) : ''}
        ${antes && !x.pedida ? `<span class="nota">Se había pospuesto por: ${esc(antes.motivo)} (hasta el ${esc(ddmm(antes.hasta))}).</span>` : ''}
        ${p ? `<span class="accion">${x.vacaciones ? 'Proyectada: ' : ''}${esc(tituloDia(p.fecha))}${p.hora ? ' a las ' + esc(p.hora) : ''}</span><span class="nota">${esc(p.motivo)}${x.vacaciones ? ' · a recepción le aparece cuando vuelva' : ''}</span>` : ''}
      </div><div class="fila-accion">${pos ? `<button class="boton claro" data-accion="reeval-quitar" data-s="${esc(x.socio_id)}">Volver a mostrarla ya</button>` : resuelta ? '' : botonPedir(x)}</div>${x.pedida || pos || x.vacaciones ? '' : (resuelta ? '' : posponerSocio(x)) + yaReevaluadaSocio(x) + (resuelta ? '' : noEsMioSocio(x))}</article>`;
  }

  function bloqueReeval(M) {
    const R = M.reeval;
    if (!R) return '';
    let i = 0;
    const filtro = (E.reevalBusca || '').toLowerCase();
    const otros = R.socios.filter(x => !filtro || x.socio_nombre.toLowerCase().indexOf(filtro) >= 0);
    return `<section class="grupo"><h2>🩺 Reevaluaciones recomendadas <span class="cuenta">${R.recomendadas.length}</span></h2>
      <p class="intro-grupo">Es solo una recomendación: una por día, empezando por quien hace más tiempo que no se evalúa, en un horario en que ya viene, con menos gente y con vos. Si te sirve, pedísela a recepción y ellos la coordinan con el socio.</p>
      ${R.recomendadas.length ? R.recomendadas.map(x => tarjetaReeval(x, i++)).join('') : '<div class="vacio">Esta semana no hay reevaluaciones para recomendarte.</div>'}
      ${(R.proyectadas || []).length ? `<h3>🏖 Para cuando vuelvan de vacaciones <span class="cuenta">${R.proyectadas.length}</span></h3>${R.proyectadas.map(x => tarjetaReeval(x, i++)).join('')}` : ''}
      <details class="catalogo"${E.reevalAbierto ? ' open' : ''}><summary data-accion="reeval-abrir">Elegir otro socio (${R.socios.length} activos, de la evaluación más vieja a la más reciente)</summary>
        <input class="buscador" type="search" placeholder="Buscar por nombre" data-accion="reeval-buscar" value="${esc(E.reevalBusca || '')}" aria-label="Buscar socio">
        ${otros.slice(0, 60).map(x => tarjetaReeval(x, i++)).join('')}
        ${otros.length > 60 ? `<p class="aclara">Hay ${otros.length - 60} más: buscalos por nombre.</p>` : ''}
      </details></section>`;
  }

  // Revisión del plan renovado: recomendación, nunca bloquea (Emanuel, 10/11/2026)
  const TEXTO_BANDA = {
    sin_modificar: ['rojo', 'Así no cuenta como plan modificado: lo recomendado es cambiar entre el 30 y el 80% del plan.'],
    poco: ['amarillo', 'Está poco customizado: lo recomendado es cambiar entre el 30 y el 80% del plan.'],
    bien: ['verde', 'Bien: está entre el 30 y el 80%.'],
    casi_todo: ['amarillo', 'Cambiaste casi todo. Para eso usá una plantilla modelo y progresá desde ahí: la idea es que el plan nuevo sea una progresión del anterior.'],
  };
  const PREGUNTA_SALTO = '¿Te parece que esta progresión es correcta para su nivel? Lo recomendado es de a un escalón por plan.';

  function textoSalto(s) {
    const n = Math.abs(s.escalones);
    return `${s.bloque}: ${s.antes} (escalón ${s.esc_antes}) → ${s.despues} (escalón ${s.esc_despues}) · ${s.escalones > 0 ? 'subió' : 'bajó'} ${n} escalones`;
  }

  function tarjetaRevision(r, i, puedeResponder) {
    const [color, texto] = TEXTO_BANDA[r.banda] || ['gris', ''];
    const pct = Math.round(r.pct * 100);
    const saltos = r.saltos || [];
    const respuesta = r.respuesta === 'correcta' ? '✅ Dijiste que la progresión es correcta' : r.respuesta === 'corregir' ? '✏️ Dijiste que la vas a corregir' : r.respuesta === 'visto' ? '👀 Lo viste' : '';
    return `<article class="tarjeta revision" style="--i:${i}"><div class="cabeza">
        <span class="socio">${nomSocio(r, 'routines')}</span><span class="estado ${color === 'verde' ? 'hecha' : color === 'rojo' ? 'atrasada' : 'ayer'}">${pct}% cambiado</span>
        <span class="barra-custom" aria-hidden="true"><span class="zona"></span><span class="marca-pct ${color}" style="left:${Math.min(100, pct)}%"></span></span>
        <span class="situacion">Plan renovado el ${esc(ddmm(r.fecha))}${r.minutos ? ` · lo armaste en ~${r.minutos} min` : ''} · ${esc(texto)}</span>
        ${saltos.length ? `<span class="accion">Hay ${saltos.length} cambio${saltos.length > 1 ? 's' : ''} que saltea${saltos.length > 1 ? 'n' : ''} escalones</span>
          ${saltos.slice(0, 3).map(s => `<span class="nota">${esc(textoSalto(s))}</span>`).join('')}
          ${saltos.length > 3 ? `<details class="catalogo"><summary>Ver los otros ${saltos.length - 3}</summary>${saltos.slice(3).map(s => `<span class="nota">${esc(textoSalto(s))}</span>`).join('')}</details>` : ''}` : ''}
        ${(r.rpe || []).map(x => `<span class="nota">⚠️ ${esc(x.ejercicio)} con RPE ${esc(x.rpe)}: ${esc(x.regla)}</span>`).join('')}
        ${respuesta ? `<span class="nota"><b>${respuesta}</b>${r.nota ? ' · “' + esc(r.nota) + '”' : ''}</span>` : ''}
      </div>
      ${saltos.length && puedeResponder && !r.respuesta ? `<div class="fila-accion"><span class="pregunta-salto">${esc(PREGUNTA_SALTO)}</span>
        <button class="boton verde" data-accion="revision-responder" data-id="${esc(r.id)}" data-r="correcta">Sí, es correcta</button>
        <button class="boton claro" data-accion="revision-responder" data-id="${esc(r.id)}" data-r="corregir">La voy a corregir</button></div>`
        : !saltos.length && puedeResponder && !r.respuesta && r.banda !== 'bien' ? `<div class="fila-accion"><button class="boton claro" data-accion="revision-responder" data-id="${esc(r.id)}" data-r="visto">✔ Visto</button></div>` : ''}
    </article>`;
  }

  // Lo que todavía pide algo: saltos sin responder, o fuera del 30-80% sin "visto". Si el socio ya tiene un plan revisado más nuevo, el viejo no cuenta.
  function revisionesPendientes(lista) {
    const ultima = {};
    lista.forEach(r => { if (!ultima[r.socio_id] || r.fecha > ultima[r.socio_id].fecha) ultima[r.socio_id] = r; });
    return lista.filter(r => ultima[r.socio_id] === r && !r.respuesta && ((r.saltos || []).length || r.banda !== 'bien'));
  }

  function bloqueRevisiones(M) {
    const R = M.revisiones;
    if (!R || !R.lista.length) return '';
    let i = 0;
    const s = R.resumen;
    // Arriba solo lo que pide algo; lo respondido, lo que está bien y lo que ya se volvió a renovar va plegado (Emanuel, 16/11/2026)
    const pendientes = revisionesPendientes(R.lista);
    const resto = R.lista.filter(r => pendientes.indexOf(r) < 0);
    return `<section class="grupo"><h2>🔎 Revisión de tus planes renovados <span class="cuenta">${pendientes.length}</span></h2>
      <p class="intro-grupo">Comparamos cada plan nuevo con el anterior del mismo socio. Es una recomendación: lo ideal es cambiar entre el 30 y el 80% y progresar de a un escalón. En las últimas dos semanas: ${s.en_rango} de ${s.revisados} en el rango.</p>
      ${pendientes.length ? pendientes.map(r => tarjetaRevision(r, i++, true)).join('') : '<div class="vacio">No tenés nada para revisar. 👏</div>'}
      ${resto.length ? `<details class="catalogo"><summary>✓ Ya revisados (${resto.length})</summary>${resto.map(r => tarjetaRevision(r, i++, true)).join('')}</details>` : ''}</section>`;
  }

  // ---------- Mi mes del profe, modo concentrado y medallas (Emanuel, 10/11/2026) ----------
  const CONSEJOS_PROFE = [
    'Silenciá el celular un rato: con el modo concentrado terminás tus planes en una hora.',
    'Un plan a la vez: terminá este antes de abrir el siguiente.',
    'Progresá de a un escalón y cambiá una sola variable por vez.',
    'Si cambiás casi todo, mejor partí de una plantilla modelo y progresá desde ahí.',
    'Mirá el plan anterior antes de armar el nuevo: la idea es que sea su progresión.',
    'Pocas pestañas abiertas: MOVE y PulsoMOVE alcanzan.',
  ];

  function minutosDesde(iso) { return iso ? Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)) : 0; }

  function bandaConcentrado(M) {
    const r = M.resumen, mes = M.mes || {};
    if (mes.hoy_completo) return `<div class="concentrado listo">🎉 Terminaste lo de hoy: ${esc(mes.hoy_completo.planes)} planes${Number(mes.hoy_completo.minutos) ? ' en ' + esc(mes.hoy_completo.minutos) + ' minutos' : ''}.</div>`;
    if (!r.pendientes_hoy) return '';
    const va = mes.primera_marca_hoy ? ` · vas ${minutosDesde(mes.primera_marca_hoy)} min desde el primero` : '';
    return `<div class="concentrado">⏱️ <b>Modo concentrado:</b> te ${r.pendientes_hoy === 1 ? 'falta 1 plan' : 'faltan ' + r.pendientes_hoy + ' planes'}. La idea es terminarlos en una hora${va}.
      ${avisosPendientes() ? '<button class="boton claro" data-accion="activar-avisos">🔔 Activar consejos</button>' : ''}</div>`;
  }

  // Consejos cada 20 minutos mientras quedan planes y la app está abierta
  let relojConsejos = null, consejoN = 0;
  function programarConsejos() {
    clearInterval(relojConsejos);
    relojConsejos = setInterval(() => {
      const M = E.planes && E.planes.mio;
      if (E.vista !== 'planes' || !M || !M.resumen.pendientes_hoy) return;
      push(`Te ${M.resumen.pendientes_hoy === 1 ? 'falta 1 plan' : 'faltan ' + M.resumen.pendientes_hoy + ' planes'}`, CONSEJOS_PROFE[consejoN++ % CONSEJOS_PROFE.length]);
    }, 20 * 60 * 1000);
  }

  function festejarDia(r) {
    if (!r || !r.dia_completo) return;
    const d = r.dia_completo;
    celebrar('¡Día completo!', `Terminaste tus ${d.planes} plan${d.planes === '1' ? '' : 'es'} de hoy${Number(d.minutos) ? ' en ' + d.minutos + ' minutos' : ''}.${Number(d.minutos) <= 60 ? ' ⏱️ En menos de una hora.' : ''}`, true);
  }

  function medallasHtml(lista) {
    return `<div class="medallas-profe">${lista.map(m => `<div class="medalla-profe${m.ganada ? ' ganada' : ''}"><span class="emoji">${m.emoji}</span><b>${esc(m.nombre)}</b>
      <span class="para">${esc(m.para)}</span><span class="avance"><i style="width:${Math.min(100, Math.round(m.n / m.meta * 100))}%"></i></span><span class="cuenta">${m.n} de ${m.meta}${m.ganada ? ' · ¡ganada!' : ''}</span></div>`).join('')}</div>`;
  }

  // Hice el plan de un socio de otro profe (tipo «Plan extra»). Los propios los detecta la PC solos (01/12/2026).
  // solo los que figuran con otro profe: los propios vienen con `profe` vacío
  function sociosDeOtros(M) {
    return ((M && (M.extra || (M.reeval && M.reeval.socios))) || []).filter(x => x.profe);
  }

  function bloquePlanExtra(M) {
    const socios = sociosDeOtros(M);
    // Se muestra siempre: además de los socios de otros profes de tu sede, se puede anotar cualquier socio de MOVE (se cargan al tocar el campo)
    return `<div class="persona plan-extra"><b>➕ Hice el plan de un socio de otro profe</b><span class="turno">Los de tus socios se anotan solos en la carga de la mañana. Si le hiciste el plan a un socio de otro profe, o a alguien que no figura en tu lista (de baja, de otra sede), anotalo acá y te cuenta a vos.</span>
      <input class="buscador" list="socios-extra" data-extra-busca placeholder="Nombre del socio" aria-label="Socio de otro profe al que le hiciste el plan">
      <datalist id="socios-extra">${socios.map(x => `<option value="${esc(x.socio_nombre)}">${esc('Socio de ' + x.profe)}</option>`).join('')}</datalist>
      <div data-extra-res class="sugerencias" role="listbox" aria-label="Socios que coinciden"></div>
      <button class="boton verde ancho" data-accion="plan-extra">Anotar que lo hice yo</button></div>`;
  }

  // Los demás socios de MOVE, que no vienen con la pantalla: se piden la primera vez que se toca el campo
  function resultadosExtra(texto) {
    const cont = app.querySelector('[data-extra-res]');
    if (!cont) return;
    const q = String(texto || '').trim().toLowerCase();
    const base = sociosDeOtros((E.planes && E.planes.mio) || {}).concat(E.planExtraTodos || []);
    if (q.length < 2) { cont.innerHTML = E.planExtraEstado === 'cargando' ? '<span class="turno">Cargando todos los socios…</span>' : ''; return; }
    const vistos = {}, lista = [];
    base.forEach(x => { if (!vistos[x.socio_id] && String(x.socio_nombre).toLowerCase().indexOf(q) >= 0) { vistos[x.socio_id] = true; lista.push(x); } });
    const aviso = E.planExtraEstado === 'cargando' ? '<span class="turno">Cargando todos los socios… si no está, esperá unos segundos.</span>'
      : E.planExtraEstado === 'error' ? '<span class="turno">No se pudo cargar la lista completa. <button class="chip" data-accion="extra-reintentar">Reintentar</button></span>' : '';
    cont.innerHTML = lista.slice(0, 8).map(x => `<button class="chip" role="option" data-accion="extra-elegir" data-id="${esc(x.socio_id)}">${esc(x.socio_nombre)}${x.sede ? ' · ' + esc(SEDES[x.sede] || x.sede) : ''}</button>`).join('')
      + (lista.length ? '' : '<span class="turno">No encontré a nadie con ese nombre. </span>') + aviso;
  }

  // Los demás socios de MOVE, que no vienen con la pantalla: se piden la primera vez que se toca el campo (con reintento y aviso si falla)
  async function traerTodosPlanExtra(campo) {
    if (E.planExtraTodos || E.planExtraTodosPidiendo) return;
    E.planExtraTodosPidiendo = true;
    E.planExtraEstado = 'cargando';
    try {
      let ultimo = null;
      for (let i = 0; i < 2 && !E.planExtraTodos; i++) {
        try { E.planExtraTodos = (await cliente.llamar('profe_plan_extra_todos', {})).socios || []; } catch (e) { ultimo = e; }
      }
      E.planExtraEstado = E.planExtraTodos ? 'listo' : 'error';
      const lista = document.getElementById('socios-extra');
      if (lista && E.planExtraTodos) lista.insertAdjacentHTML('beforeend', E.planExtraTodos.map(x => `<option value="${esc(x.socio_nombre)}"></option>`).join(''));
    } finally { E.planExtraTodosPidiendo = false; const c = app.querySelector('[data-extra-busca]'); resultadosExtra(c && c.value); }
  }

  // ---------- Aviso de condición del socio (Emanuel, 24/11/2026, Avisos.js) ----------
  // "¿Cómo viene Fulano?": socios de la Planilla con el plan vencido y sin renovar. Le llega al profe y a la recepción de la sede;
  // si uno responde, desaparece para el otro. No es una tarea: no cuenta en el cumplimiento.
  const AVISO_MAX_VISIBLES = 5;
  const AVISO_BOTONES = [['renueva', '🔄 Renueva', 'verde'], ['vacaciones', '🌴 Está de vacaciones', 'claro'], ['lesion', '🩹 Se lesionó', 'claro'], ['enfermo', '🤒 Está enfermo', 'claro'],
    ['no_vuelve', '👋 No vuelve', 'claro'], ['sin_respuesta', '📵 Le escribí, no contestó', 'claro'], ['no_se', '🤔 Todavía no sé', 'claro']];
  // «¿Le ofreciste kinesiología?» (Emanuel, 11/12/2026): se pregunta al contar una lesión y vuelve hasta que se conteste
  const KINE_BOTONES = [['si', '✅ Sí, se la ofrecí', 'verde'], ['ya_la_hace', '💪 Ya hace kinesiología', 'claro'], ['no_corresponde', '🚫 No corresponde', 'claro'], ['no_todavia', '⏳ Todavía no', 'claro']];
  const TEXTO_KINE = { si: 'se le ofreció kinesiología', ya_la_hace: 'ya hace kinesiología', no_corresponde: 'kinesiología no corresponde', no_todavia: 'falta ofrecerle kinesiología' };
  const textoRespuestaAviso = h => ({ renueva: '🔄 Renueva' + (h.hasta ? ' el ' + ddmm(h.hasta) : ''), vacaciones: '🌴 Vacaciones' + (h.hasta ? ' hasta el ' + ddmm(h.hasta) : ''),
    vacaciones_pedida: '🌴 Pidió cargar vacaciones' + (h.hasta ? ' hasta el ' + ddmm(h.hasta) : ''), no_vuelve: '👋 No vuelve' + (h.nota ? ': ' + h.nota : ''), no_se: '🤔 Todavía no sabe' + (h.nota ? ': ' + h.nota : ''),
    volvio_vacaciones: '✅ Volvió de vacaciones' + (h.hasta ? ' el ' + ddmm(h.hasta) : '') + ' (escaneó el QR): pasó a activo',
    lesion: '🩹 Se lesionó' + (h.kine ? ' (' + TEXTO_KINE[h.kine] + ')' : '') + (h.nota ? ': ' + h.nota : ''), kine: '🩹 Kinesiología: ' + (TEXTO_KINE[h.kine] || ''), enfermo: '🤒 Está enfermo' + (h.nota ? ': ' + h.nota : ''),
    sin_respuesta: '📵 Le escribieron y no contestó' + (h.nota ? ': ' + h.nota : '') }[h.respuesta] || h.respuesta);

  function tarjetaAviso(a, src) {
    const meta = [a.profe ? 'Profe: ' + a.profe : '', SEDES[a.sede] || ''].filter(Boolean).join(' · ');
    return `<article class="aviso-cond${a.dias >= 1 ? ' insiste' : ''}">
      <b class="aviso-titulo">${esc(a.titulo)}</b>${meta ? `<span class="aviso-meta">${esc(meta)}</span>` : ''}
      ${a.lineas.map(l => `<p>${esc(l)}</p>`).join('')}
      <div class="aviso-botones">${a.kine_pendiente
        ? KINE_BOTONES.map(([k, t, c]) => `<button class="boton ${c}" data-accion="aviso-kine" data-s="${esc(a.socio_id)}" data-k="${k}" data-src="${src}">${t}</button>`).join('')
        : AVISO_BOTONES.map(([r, t, c]) => `<button class="boton ${c}" data-accion="aviso-resp" data-s="${esc(a.socio_id)}" data-r="${r}" data-src="${src}">${t}</button>`).join('')}</div>
    </article>`;
  }

  function bloqueAvisosCondicion(lista, src) {
    if (!lista || !lista.length) return '';
    const vis = lista.slice(0, AVISO_MAX_VISIBLES), resto = lista.slice(AVISO_MAX_VISIBLES);
    return `<section class="avisos-cond"><h2>💬 ¿Cómo siguen? <span class="cuenta">${lista.length}</span></h2>
      <p class="aclara">Estos socios ya cumplieron su plan y todavía no renovaron. Con lo que nos cuentes los acompañamos mejor. Si lo responde otra persona, desaparece para todos.</p>
      ${vis.map(a => tarjetaAviso(a, src)).join('')}
      ${resto.length ? `<details class="catalogo"><summary>Ver ${resto.length} más</summary>${resto.map(a => tarjetaAviso(a, src)).join('')}</details>` : ''}</section>`;
  }

  // El profe no responde «¿Cómo siguen?»: lo hace recepción. Acá ve, en chico, lo que fueron contando de sus socios (Emanuel, 11/12/2026).
  const textoSeguimiento = x => {
    const r = x.respuesta;
    if (!r) return 'Recepción todavía no lo consultó';
    const q = x.quien ? ' · ' + x.quien : '';
    const t = { renueva: '🔄 Renueva' + (x.hasta ? ' el ' + ddmm(x.hasta) : ''), vacaciones: '🌴 De vacaciones' + (x.hasta ? ' hasta el ' + ddmm(x.hasta) : ''), vacaciones_pedida: '🌴 De vacaciones' + (x.hasta ? ' hasta el ' + ddmm(x.hasta) : ''),
      no_vuelve: '👋 No vuelve' + (x.nota ? ': ' + x.nota : ''), no_se: '🤔 Todavía no se sabe', sin_respuesta: '📵 Le escribieron, no contestó',
      lesion: '🩹 Se lesionó' + (x.kine ? ' · ' + TEXTO_KINE[x.kine] : '') + (x.nota ? ': ' + x.nota : ''), enfermo: '🤒 Está enfermo' + (x.nota ? ': ' + x.nota : '') }[r] || r;
    return t + q;
  };
  function bloqueSeguimientoProfe(lista) {
    if (!lista || !lista.length) return '';
    return `<details class="seguimiento-profe"><summary>💬 Cómo siguen tus socios con el plan vencido <span class="cuenta">${lista.length}</span></summary>
      <p class="aclara">Lo cuenta recepción. Acá solo lo ves, para estar al tanto.</p>
      <ul>${lista.map(x => `<li><b>${esc(x.nombre)}</b> <span>${esc(textoSeguimiento(x))}</span></li>`).join('')}</ul></details>`;
  }

  function avisoActual(src, id) {
    const lista = src === 'dia' ? (E.dia && E.dia.avisos_condicion) : src === 'planes' ? (E.planes && E.planes.mio && E.planes.mio.avisos_condicion) : (E.pl && E.pl.avisos);
    return (lista || []).find(x => x.socio_id === id);
  }

  function dialogoAviso(a, respuesta, src) {
    const hoy = E.hoy || (E.pl && E.pl.hoy);
    const directo = tiene('recepcion') || tiene('coordinador') || tiene('admin');
    const cuerpo = {
      renueva: `<h3 class="sin-mayus">🔄 ${esc(a.nombre)} renueva</h3><p class="bajada" style="margin:0">¿Qué día va a pagar? Ese día lo volvemos a mirar.</p>
        <label class="campo">Renueva el<input type="date" name="fecha" min="${esc(hoy)}" max="${esc(a.renueva_max)}" required></label>
        <p class="aclara" style="margin:0">Hasta 10 días desde hoy. No cambia su condición: solo queda anotado.</p>`,
      vacaciones: `<h3 class="sin-mayus">🌴 ${esc(a.nombre)} está de vacaciones</h3>
        <label class="campo">Vuelve el<input type="date" name="fecha" min="${esc(hoy)}" max="${esc(a.vac_max)}" value="${esc(a.pedido_vacaciones ? a.pedido_vacaciones.hasta : '')}" required></label>
        <p class="aclara" style="margin:0">${directo ? 'Quedan cargadas en la planilla: hasta 60 días desde el vencimiento. Si no renueva a la vuelta + 7 días, cuenta como baja del mes en que se fue.' : 'Las vacaciones las carga recepción: le llega tu aviso con la fecha de vuelta y las deja cargadas.'}</p>`,
      no_vuelve: `<h3 class="sin-mayus">👋 ${esc(a.nombre)} no vuelve</h3>
        <label class="campo">Motivo <span class="opcional">(opcional)</span><textarea name="nota" maxlength="200" placeholder="Lo que nos contó"></textarea></label>
        <p class="aclara" style="margin:0">Queda anotado en su ficha. Si no renueva, a los 7 días pasa a baja solo, como siempre.</p>`,
      lesion: `<h3 class="sin-mayus">🩹 ${esc(a.nombre)} se lesionó</h3>
        <fieldset class="campo" style="border:0;padding:0;margin:0"><legend>¿Le ofreciste kinesiología?</legend>
          ${KINE_BOTONES.map(([k, t]) => `<label style="display:block;margin:4px 0"><input type="radio" name="kine" value="${k}" required> ${t.replace(/^\S+\s/, '')}</label>`).join('')}</fieldset>
        <label class="campo">Qué te contó <span class="opcional">(opcional)</span><textarea name="nota" maxlength="200" placeholder="Lo que nos contó"></textarea></label>
        <p class="aclara" style="margin:0">Si todavía no se la ofreciste, te lo volvemos a preguntar hasta que contestes.</p>`,
      enfermo: `<h3 class="sin-mayus">🤒 ${esc(a.nombre)} está enfermo</h3>
        <label class="campo">Qué te contó <span class="opcional">(opcional)</span><textarea name="nota" maxlength="200" placeholder="Lo que nos contó"></textarea></label>
        <p class="aclara" style="margin:0">Queda anotado. En una semana te lo volvemos a preguntar.</p>`,
    }[respuesta];
    dialogo(`<form class="marca-form" style="border:0;padding:0">${cuerpo}
        <div class="botones"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div></form>`, d => {
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const form = d.querySelector('form');
      form.onsubmit = async ev => {
        ev.preventDefault();
        const campo = n => { const x = form.querySelector('[name=' + n + ']'); return x ? String(x.value || '').trim() : ''; };
        const datos = { socio_id: a.socio_id, respuesta: respuesta };
        const conNota = ['no_vuelve', 'lesion', 'enfermo'].indexOf(respuesta) >= 0;
        if (!conNota) datos.fecha = campo('fecha'); else datos.nota = campo('nota');
        if (respuesta === 'lesion') { const k = form.querySelector('[name=kine]:checked'); datos.kine = k ? k.value : ''; if (!datos.kine) { aviso(PulsoApi.mensaje('aviso_sin_kine'), true); return; } }
        if (!conNota && !datos.fecha) { aviso(PulsoApi.mensaje(respuesta === 'renueva' ? 'aviso_sin_fecha' : 'vac_sin_vuelta'), true); return; }
        const btn = form.querySelector('button.verde');
        btn.disabled = true;
        try { await enviarAviso(datos, src, a); d.close(); } catch (e) { btn.disabled = false; falla(e); }
      };
    });
  }

  async function enviarAviso(datos, src, a) {
    const r = await cliente.llamar('aviso_condicion_responder', Object.assign({ sin_lista: true }, datos));   // el servidor no recalcula la lista (era lo lento): se saca de acá
    const sacar = l => (r.avisos || (l || []).filter(x => x.socio_id !== datos.socio_id));
    if (src === 'dia' && E.dia) E.dia.avisos_condicion = sacar(E.dia.avisos_condicion);
    else if (src === 'planes' && E.planes && E.planes.mio) E.planes.mio.avisos_condicion = sacar(E.planes.mio.avisos_condicion);
    if (r.ya_respondido) aviso(`Ya lo contó ${r.ya_respondido.quien || 'otra persona'}: gracias igual. 💛`);
    else aviso({ renueva: `🔄 Anotado: ${a.nombre} renueva el ${ddmm(datos.fecha)}. Ese día lo volvemos a mirar.`,
      vacaciones: r.registrada === 'vacaciones_pedida' ? '🌴 Listo: le avisamos a recepción para que cargue las vacaciones.' : `🌴 Vacaciones cargadas hasta el ${ddmm(datos.fecha)}.`,
      no_vuelve: '👋 Anotado en su ficha. Gracias por contarnos.', no_se: '🤔 Sin problema: te lo volvemos a preguntar el próximo día hábil.',
      lesion: datos.kine === 'no_todavia' ? '🩹 Anotado. Te vuelvo a preguntar por la kinesiología hasta que se la ofrezcas.' : '🩹 Anotado en su ficha. Gracias por contarnos.',
      kine: datos.kine === 'no_todavia' ? '⏳ Dale, te lo vuelvo a preguntar.' : '🩹 Anotado: ' + TEXTO_KINE[datos.kine] + '.',
      enfermo: '🤒 Anotado. En una semana te lo volvemos a preguntar.', sin_respuesta: '📵 Anotado: te lo volvemos a preguntar el próximo día hábil.' }[datos.respuesta]);
    E.pl = null;
    if (src === 'pl') cargarVista(); else render();
    // «No vuelve» es una baja: recepción puede ofrecerle el lugar a alguien de la lista de espera
    if (datos.respuesta === 'no_vuelve' && !r.ya_respondido && (tiene('recepcion') || tiene('coordinador') || tiene('admin'))) ESP.dialogoBaja({ socio_id: datos.socio_id, nombre: a.nombre });
  }

  // ---------- Aviso al dueño: un compañero le hizo el plan a un socio que figura como mío (Emanuel, 24/11/2026, Avisos.js) ----------
  function bloqueAvisosDueno(lista) {
    if (!lista || !lista.length) return '';
    return `<section class="avisos-cond"><h2>🤝 ¿Es tu socio? <span class="cuenta">${lista.length}</span></h2>
      <p class="aclara">Un compañero le hizo el plan a un socio que figura como tuyo. El plan le cuenta a quien lo hizo. Si decís que no es tu socio, pasa a ser suyo y le avisamos a recepción para que lo cambie en MOVE.</p>
      ${lista.map(a => `<article class="aviso-cond"><b class="aviso-titulo">${esc(a.titulo)}</b><span class="aviso-meta">${esc(SEDES[a.sede] || '')}</span>
        <p>${esc(a.lineas[0])}</p>
        <div class="aviso-botones"><button class="boton verde" data-accion="aviso-dueno" data-id="${esc(a.id)}" data-r="si">✅ Sí, es mi socio</button>
        <button class="boton claro" data-accion="aviso-dueno" data-id="${esc(a.id)}" data-r="no">🙅 No es mi socio</button></div></article>`).join('')}</section>`;
  }

  function dialogoAvisoDueno(a) {
    dialogo(`<form class="marca-form" style="border:0;padding:0"><h3 class="sin-mayus">🙅 ${esc(a.socio_nombre)} no es tu socio</h3>
      <p class="bajada" style="margin:0">Pasa a ser socio de ${esc(a.hizo)}, que le hizo el plan. Le avisamos a recepción para que cambie el profe en MOVE.</p>
      ${(a.recepcion || []).length ? `<label class="campo">¿A quién de recepción le avisamos?<select name="dni" required>${a.recepcion.map(u => `<option value="${esc(u.dni)}">${esc(u.nombre)}</option>`).join('')}</select></label>` : ''}
      <div class="botones"><button class="boton verde">Confirmar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div></form>`, d => {
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const form = d.querySelector('form');
      form.onsubmit = async ev => {
        ev.preventDefault();
        const x = form.querySelector('[name=dni]');
        const btn = form.querySelector('button.verde');
        btn.disabled = true;
        try { await enviarAvisoDueno(a, 'no', x ? x.value : ''); d.close(); } catch (e) { btn.disabled = false; falla(e); }
      };
    });
  }

  async function enviarAvisoDueno(a, respuesta, dni) {
    const r = await cliente.llamar('aviso_dueno_responder', { id: a.id, respuesta: respuesta, dni: dni || '' });
    await cargarVista();
    if (r.ya_respondido) aviso('Ya estaba respondido. 💛');
    else if (respuesta === 'si') aviso(`✅ Anotado: ${a.socio_nombre} sigue siendo tu socio. El plan le cuenta a ${a.hizo}.`);
    else aviso(`✅ Listo: ${a.socio_nombre} pasó a ser socio de ${a.hizo}.` + (r.recepcionista ? ` Le avisamos a ${r.recepcionista} para que lo cambie en MOVE.` : ''));
  }

  // ---------- ➕ Contacto extra de recepción (Emanuel, 24/11/2026) ----------
  async function dialogoContactoExtra() {
    const NOMBRE_RES = { NOTIFICADO: 'NOTIFICADO (ya se le avisó)' };
    const d = dialogo(`<h3>➕ Contacto extra</h3>
      <p class="bajada" style="margin:0">¿Le escribiste o llamaste a un socio que no estaba en tu lista de hoy? Queda como hecho y suma en tus mensajes. Si ya lo tenías en la lista, se cierra esa tarea.</p>
      <form class="marca-form" style="border:0;padding:0">
        <label class="campo">Socio<input class="buscador" name="socio" list="socios-extra-rec" autocomplete="off" placeholder="Escribí el nombre" required><span class="aclara" data-carga-socios>Cargando los socios…</span></label>
        <datalist id="socios-extra-rec"></datalist>
        <label class="campo">Canal<select name="canal" required><option value="">Elegí…</option>${['AU', 'MP', 'LL', 'PR'].map(v => `<option value="${v}">${esc(NOMBRE_CANAL[v])}</option>`).join('')}</select></label>
        <label class="campo">Resultado<select name="resultado" required><option value="">Elegí…</option>${resultadosDe('').map(g => `<optgroup label="${esc(g[0])}">${g[1].map(o => `<option value="${esc(o[0])}">${esc(NOMBRE_RES[o[0]] || o[1])}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label class="campo" data-campo="fecha" hidden><span data-ayuda="fecha">Fecha</span><input name="fecha" type="date" min="${esc(E.hoy)}"></label>
        <label class="campo">Nota <span class="opcional" data-ayuda="detalle">(opcional)</span><textarea name="detalle" maxlength="500" placeholder="Qué le dijiste, qué contestó…"></textarea></label>
        <div class="botones"><button class="boton verde">Guardar contacto extra</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
      </form>`);
    d.querySelector('[data-cerrar]').onclick = () => d.close();
    const form = d.querySelector('form');
    const porValor = {};
    try {
      const socios = (await cliente.llamar('contacto_extra_socios', {})).socios;
      const repetidos = {};
      socios.forEach(s => { repetidos[s.nombre] = (repetidos[s.nombre] || 0) + 1; });
      socios.forEach(s => { porValor[(repetidos[s.nombre] > 1 ? `${s.nombre} (n.° ${s.socio_id})` : s.nombre).toLowerCase()] = s; });
      d.querySelector('#socios-extra-rec').innerHTML = socios.map(s => `<option value="${esc(repetidos[s.nombre] > 1 ? `${s.nombre} (n.° ${s.socio_id})` : s.nombre)}">`).join('');
      d.querySelector('[data-carga-socios]').textContent = socios.length ? '' : 'No hay socios cargados en la planilla de tu sede.';
    } catch (e) { d.querySelector('[data-carga-socios]').textContent = 'No pudimos cargar los socios. Cerrá y probá de nuevo.'; }
    const elegido = () => {
      const q = form.socio.value.trim().toLowerCase();
      if (porValor[q]) return porValor[q];
      const par = Object.keys(porValor).filter(k => q.length > 2 && k.indexOf(q) >= 0);
      return par.length === 1 ? porValor[par[0]] : null;
    };
    form.resultado.onchange = () => {
      const r = form.resultado.value;
      form.querySelector('[data-campo=fecha]').hidden = PIDEN_FECHA.indexOf(r) < 0;
      form.fecha.required = PIDEN_FECHA.indexOf(r) >= 0;
      form.querySelector('[data-ayuda=fecha]').textContent = PREGUNTA_FECHA[r] || 'Fecha';
      form.detalle.required = PIDEN_DETALLE.indexOf(r) >= 0;
      form.querySelector('[data-ayuda=detalle]').textContent = PIDEN_DETALLE.indexOf(r) >= 0 ? '(obligatorio)' : '(opcional)';
    };
    form.onsubmit = async ev => {
      ev.preventDefault();
      const s = elegido();
      if (!s) { aviso('Elegí el socio de la lista: escribí su nombre y tocá la sugerencia.', true); return; }
      if (form.resultado.value === 'ESPERANDO') { aviso('Para "esperando" usá la tarea de la lista.', true); return; }
      const btn = form.querySelector('button.verde');
      btn.disabled = true;
      try {
        const r = await cliente.llamar('contacto_extra', { id_marca: (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random()), socio_id: s.socio_id,
          canal: form.canal.value, resultado: form.resultado.value, fecha: form.fecha.value || '', detalle: form.detalle.value.trim() });
        d.close();
        await cargarVista();
        aviso(r.cerro ? `✅ Listo: ${s.nombre} ya estaba en tu lista y cerramos esa tarea (${r.cerro}).` : `✅ Anotado: contacto extra con ${s.nombre}. Suma en tus mensajes y en tus tareas hechas.`);
      } catch (e) { btn.disabled = false; falla(e); }
    };
  }

  // ---------- Auditoría de planes (F2.18): lo que hay que corregir y el puntaje ----------
  const NIVEL_AUD = { optimo: ['verde', 'Óptimo'], mejorar: ['amarillo', 'A mejorar'], critico: ['rojo', 'Crítico'] };
  const SECCION_AUD = { gestion: 'Gestión y vigencia', diagnostico: 'Diagnóstico', metodologia: 'Rigor metodológico', custom: 'Customización', rpe: 'RPE', general: 'Generales' };

  const MOTIVOS_DEJAR = ['Es lo que necesita este socio', 'Lo hablé con coordinación', 'En este caso la auditoría se equivoca', 'Lo corrijo cuando le renueve el plan'];
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);

  function tarjetaHallazgo(h, i, puedeMarcar) {
    const estado = h.estado === 'marcada' ? '<span class="estado hecha">Dijiste que lo corregiste</span>'
      : h.estado === 'dejada' ? '<span class="estado hecha">Lo dejó así</span>'
      : h.estado === 'no_corregido' ? '<span class="estado atrasada">Dijiste que lo corregiste y sigue igual</span>'
      : h.al_renovar ? '<span class="estado ayer">Se corrige al renovar</span>'
      : h.reaparecio ? '<span class="estado ayer">Volvió a aparecer</span>' : h.gravedad === 'r' ? '<span class="estado atrasada">Importante</span>' : '';
    const id = esc(h.id);
    let acciones = '';
    if (puedeMarcar) {
      if (h.estado === 'marcada') acciones = `<div class="fila-accion"><button class="boton claro" data-accion="aud-marcar" data-id="${id}" data-que="deshacer">Deshacer</button><span class="aclara">Mañana lo miramos en MOVE.</span></div>`;
      else if (h.estado === 'dejada') acciones = `<div class="fila-accion"><button class="boton claro" data-accion="aud-marcar" data-id="${id}" data-que="deshacer">Deshacer</button></div>`;
      else acciones = `<div class="fila-accion"><button class="boton claro" data-accion="aud-marcar" data-id="${id}" data-que="corregi">Lo corregí</button>
          <button class="boton claro" data-accion="aud-marcar" data-id="${id}" data-que="otro_dia">Otro día</button></div>
        <details class="otra-situacion"><summary>Prefiero dejarlo así</summary><div class="fila-accion">
          <select data-aud-motivo="${id}" aria-label="Por qué lo dejás así"><option value="">¿Por qué?</option>${MOTIVOS_DEJAR.map(m => `<option>${esc(m)}</option>`).join('')}<option value="otro">Otro motivo</option></select>
          <input type="text" data-aud-nota="${id}" maxlength="200" placeholder="Contá un poco más (opcional)" aria-label="Detalle">
          <button class="boton claro" data-accion="aud-dejar" data-id="${id}">Guardar</button></div>
          <span class="aclara">Coordinación lo ve con tu motivo. No se te vuelve a pedir.</span></details>`;
    }
    return `<article class="tarjeta hallazgo${h.estado === 'marcada' || h.estado === 'dejada' ? ' hecha' : ''}" style="--i:${i}"><div class="cabeza">
        <span class="socio">${nomSocio(h, 'routines')}</span>${estado}
        <span class="profe">${esc(SECCION_AUD[h.seccion] || h.seccion)} · desde el ${esc(ddmm(h.desde))}</span>
        ${h.detalle.slice(0, 6).map(t => `<span class="nota">• ${esc(t)}</span>`).join('')}${h.detalle.length > 6 ? `<span class="nota">… y ${h.detalle.length - 6} más</span>` : ''}
        ${h.estado === 'dejada' && h.motivo ? `<span class="nota motivo">🤚 ${esc(h.motivo)}</span>` : ''}
      </div>${acciones}</article>`;
  }

  function bloqueAuditoria(M) {
    const A = M.auditoria;
    if (!A || (!A.pendientes.length && !(A.dejadas || []).length)) return '';
    let i = 0;
    const D = A.dia;
    const filtro = E.audSeccion || '';
    const lista = A.pendientes.filter(h => !filtro || h.seccion === filtro);
    const secciones = [...new Set(A.pendientes.map(h => h.seccion))];
    const listo = D && D.hechas >= D.meta;
    const hoy = D ? `<h2>🧾 Auditoría · tu meta de hoy <span class="cuenta">${D.hechas} de ${D.meta}</span></h2>
      <p class="intro-grupo">Tenés una hora para planificar. ${D.planes_hoy ? `Hoy te ${D.planes_hoy === 1 ? 'toca 1 plan' : `tocan ${D.planes_hoy} planes`} (~${D.min_planes} min)` : 'Hoy no tenés planes'}${D.min_quedan ? `, así que para la auditoría te quedan ~${D.min_quedan} min: con ${plural(D.meta, 'corrección', 'correcciones')} cumplís.` : ': los planes te ocupan la hora, con 1 corrección cumplís.'}${D.al_renovar ? ` Lo de ${plural(D.al_renovar, 'cosa', 'cosas')} de socios que renovás esta semana se corrige al hacerles el plan nuevo.` : ''}</p>
      <div class="avance-dia"><i style="width:${Math.min(100, Math.round(100 * D.hechas / D.meta))}%"></i></div>
      ${listo ? `<div class="vacio">🎉 Listo lo de la auditoría por hoy.${A.cuantos.pendientes ? ' Si te sobra tiempo, abajo está el resto.' : ''}</div>` : ''}
      ${D.lista.filter(h => h.estado !== 'marcada' && h.estado !== 'dejada').map(h => tarjetaHallazgo(h, i++, true)).join('')}
      ${D.lista.some(h => h.estado === 'marcada' || h.estado === 'dejada') ? `<details class="catalogo"><summary>✓ Lo que ya marcaste hoy (${D.lista.filter(h => h.estado === 'marcada' || h.estado === 'dejada').length}): si te equivocaste, deshacelo</summary>${D.lista.filter(h => h.estado === 'marcada' || h.estado === 'dejada').map(h => tarjetaHallazgo(h, i++, true)).join('')}</details>` : ''}` : `<h2>🧾 Auditoría: para corregir <span class="cuenta">${A.cuantos.pendientes}</span></h2>`;
    return `<section class="grupo">${hoy}
      <p class="aclara">Cuando lo corregís en MOVE se cierra solo a la mañana siguiente; si tocás "Lo corregí", lo miramos primero.${A.cuantos.corregidos_semana ? ` Esta semana corregiste ${A.cuantos.corregidos_semana}. 👏` : ''}</p>
      ${A.pendientes.length ? `<details class="catalogo"${E.audAbierto ? ' open' : ''}><summary data-accion="aud-abrir">Ver todo lo pendiente (${A.cuantos.pendientes}), sin apuro</summary>
        <div class="filtros"><button class="chip" data-accion="aud-seccion" data-s="" aria-pressed="${!filtro}">Todo</button>${secciones.map(s => `<button class="chip" data-accion="aud-seccion" data-s="${s}" aria-pressed="${filtro === s}">${esc(SECCION_AUD[s] || s)}</button>`).join('')}</div>
        ${lista.slice(0, 40).map(h => tarjetaHallazgo(h, i++, true)).join('')}${lista.length > 40 ? `<p class="aclara">Y ${lista.length - 40} más.</p>` : ''}
      </details>` : ''}
      ${(A.dejadas || []).length ? `<details class="catalogo"><summary>Lo que preferiste dejar así (${A.cuantos.dejadas})</summary>${A.dejadas.map(h => tarjetaHallazgo(h, i++, true)).join('')}</details>` : ''}
    </section>`;
  }

  function puntajeAuditoria(A, titulo) {
    if (!A || A.puntaje == null) return '';
    const [color, nivel] = NIVEL_AUD[A.nivel] || ['gris', ''];
    const cambio = A.cambio_semana == null ? '' : A.cambio_semana > 0 ? ` · ▲ ${A.cambio_semana} en la semana` : A.cambio_semana < 0 ? ` · ▼ ${-A.cambio_semana} en la semana` : ' · igual que hace una semana';
    return `<div class="persona auditoria-pts"><b>${esc(titulo || 'Auditoría de tus planes')}</b>
      <div class="pts-grande ${color}"><strong>${A.puntaje}</strong><span>${esc(nivel)}${esc(cambio)}</span></div>
      ${(A.secciones || []).map(s => `<div class="pts-seccion"><span>${esc(s.nombre)}</span><span class="avance"><i class="${s.puntaje >= 80 ? 'verde' : s.puntaje >= 60 ? 'amarillo' : 'rojo'}" style="width:${s.puntaje}%"></i></span><b>${s.puntaje}</b></div>`).join('')}
      ${A.repetido && A.repetido.length ? `<span class="aclara">Lo que más se repite: ${A.repetido.slice(0, 3).map(r => esc(r.que) + ' (' + r.veces + ')').join(' · ')}</span>` : ''}
      <span class="aclara">80 o más: óptimo · 60 a 79: a mejorar · menos de 60: crítico.</span></div>`;
  }

  // Detalle de un día del almanaque: qué profe armó qué plan, a quién, cuántas rutinas y cuánto cambió (Emanuel, 13/11/2026)
  const BANDA_TXT = { sin_modificar: 'casi igual al anterior', poco: 'poco cambio', bien: 'cambio justo (30-80%)', casi_todo: 'casi todo nuevo' };
  function detalleDia(lista, fecha) {
    if (!fecha) return '';
    const filas = lista.map(p => ({ profe: p.profe, items: ((p.coord && p.coord.detalle) || {})[fecha] || [] })).filter(x => x.items.length);
    const cerrar = `<button class="chip" data-accion="alm-dia" data-f="">Cerrar</button>`;
    if (!filas.length) return `<div class="detalle-dia"><div class="detalle-cab"><b>${esc(tituloDia(fecha))}</b>${cerrar}</div><p class="aclara">Ese día no se armó ningún plan.</p></div>`;
    const item = x => {
      const avisos = [];
      if (!x.ok) avisos.push(`<span class="rojo">no cuenta: tiene ${x.r} ${x.r === 1 ? 'rutina' : 'rutinas'} (mínimo ${fecha >= '2026-12-01' ? 3 : 2})</span>`);
      else if (x.f >= 1.5 && x.r < Math.round(x.f)) avisos.push(`<span class="amarillo">viene ${String(x.f).replace('.', ',')} veces por semana y el plan tiene ${x.r} días</span>`);
      return `<li><b>${esc(x.s)}</b> · ${x.t === 'nuevo' ? 'plan nuevo' : 'renovación'} · ${x.r} ${x.r === 1 ? 'rutina' : 'rutinas'}${x.pct != null ? ` · cambió ${x.pct}% <small>(${esc(BANDA_TXT[x.b] || '')})</small>` : ''}${x.f ? ` · viene ${String(x.f).replace('.', ',')}/semana` : ''}${avisos.length ? '<br>' + avisos.join(' · ') : ''}</li>`;
    };
    return `<div class="detalle-dia"><div class="detalle-cab"><b>${esc(tituloDia(fecha))}</b>${cerrar}</div>
      ${filas.map(f => { const ok = f.items.filter(x => x.ok).length; return `<div class="detalle-profe"><b>${esc(f.profe)}</b>: ${ok} ${ok === 1 ? 'plan' : 'planes'}${f.items.length > ok ? ` <small>(+${f.items.length - ok} que no cuentan)</small>` : ''}<ul>${f.items.map(item).join('')}</ul></div>`; }).join('')}
      <p class="aclara">Un plan cuenta si llega al mínimo de rutinas, contando las de casa: 3 para los armados desde el 01/12, 2 para los anteriores. Lo ideal es que tenga tantos días como veces por semana viene el socio. El % compara con su plan anterior.</p></div>`;
  }

  // Membresías: quiénes renovaron (para que el profe lo coteje con su planilla). Sin plata.
  const RESP_VIENE = { sin_preguntar: 'todavía no se preguntó', preguntado: 'recepción lo está confirmando', viene: 'recepción confirmó que viene', no_viene: 'no viene' };
  function bloqueMembresias(M) {
    const L = M.membresias || [];
    if (!L.length) return '';
    const m = L.find(x => x.mes === E.membMes) || L[0];
    return `<section class="grupo"><h2>💳 Renovaron la membresía</h2>
      <p class="intro-grupo">Tus socios que renovaron y vinieron a entrenar en el mes (así cuentan). Si alguien pagó pero no figura que vino, le preguntamos a recepción si está viniendo.</p>
      ${L.length > 1 ? `<div class="filtros">${L.map(x => `<button class="chip" data-accion="memb-mes" data-m="${x.mes}" aria-pressed="${x.mes === m.mes}">${esc(nombreMes(x.mes + '-01'))}</button>`).join('')}</div>` : ''}
      <div class="persona"><div class="cifras"><div class="bien"><strong>${m.renovaciones}</strong><span>renovaron y vinieron</span></div><div><strong>${m.liberados}</strong><span>liberados que vinieron</span></div><div><strong>${m.nuevos}</strong><span>socios nuevos</span></div><div class="${m.sin_venir ? 'mal' : ''}"><strong>${m.sin_venir}</strong><span>pagaron y no figura que vinieron</span></div></div>
      ${m.parcial ? `<span class="aclara">Mes en curso: datos de MOVE hasta el ${esc(ddmm(m.datos_hasta))}.</span>` : ''}</div>
      ${m.renov_lista.length ? `<details class="no-liq"><summary><b>Renovaron (${m.renov_lista.length})</b></summary><ul>${m.renov_lista.map(x => `<li>${esc(x.nombre)}${x.tipo === 'liberado' ? ' <small>(liberado)</small>' : ''}</li>`).join('')}</ul></details>` : ''}
      ${m.sin_venir_lista.length ? `<details class="no-liq"><summary><b>Pagaron y no figura que vinieron (${m.sin_venir_lista.length})</b></summary><ul>${m.sin_venir_lista.map(x => `<li>${esc(x.nombre)} <small class="${ESTADO_VIENE[x.respuesta] ? ESTADO_VIENE[x.respuesta][0] : ''}">${esc(RESP_VIENE[x.respuesta] || '')}</small></li>`).join('')}</ul></details>` : ''}
    </section>`;
  }

  // ---------- Mis mediciones: relojes contra los objetivos de la planilla (Emanuel, 13/11/2026) ----------
  // Un reloj de media vuelta: zonas de color (de la peor a la mejor) y la aguja donde está el profe.
  function svgReloj(o) {
    const W = 220, H = 150, cx = 110, cy = 112, r = 86;
    const ang = v => Math.PI * (1 - Math.max(0, Math.min(1, v / o.max)));
    const pto = (a, rr) => [cx + rr * Math.cos(a), cy - rr * Math.sin(a)];
    const arco = (d, h) => { const [x1, y1] = pto(ang(d), r), [x2, y2] = pto(ang(h), r); return `M${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 0 1 ${x2.toFixed(1)},${y2.toFixed(1)}`; };
    let desde = 0;
    const zonas = o.zonas.map(([hasta, c]) => { const p = `<path d="${arco(desde, Math.min(hasta, o.max))}" class="reloj-zona ${c}"/>`; desde = hasta; return p; }).join('');
    const v = o.v == null ? null : Math.max(0, Math.min(o.max, o.v));
    const aguja = v == null ? '' : (() => { const [x, y] = pto(ang(v), r - 18); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="reloj-aguja"/><circle cx="${cx}" cy="${cy}" r="6" class="reloj-eje"/>`; })();
    return `<div class="reloj"><b>${esc(o.titulo)}</b><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.titulo)}: ${esc(o.valorTxt)}">${zonas}${aguja}
      <text x="${cx}" y="${cy + 34}" text-anchor="middle" class="reloj-valor">${esc(o.valorTxt)}</text></svg>
      <span class="reloj-obj">${o.objetivo}</span>${o.puntos != null ? `<span class="reloj-pts">${o.puntos} ${o.puntos === 1 ? 'punto' : 'puntos'}</span>` : ''}</div>`;
  }

  function bloqueMediciones(M) {
    const m = M.mediciones;
    if (!m) return '';
    const p = m.puntos || {};
    const raro = m.desercion != null && m.serie.length >= 3 && (() => { const ant = m.serie.slice(0, -1).map(x => x.v).sort((a, b) => a - b); const med = ant[Math.floor(ant.length / 2)]; return m.desercion > 30 && m.desercion > med * 1.8; })();
    const relojes = [];
    if (m.metas && m.activos_mes != null) relojes.push(svgReloj({ titulo: 'Activos del mes', v: m.activos_mes, max: Math.round(m.metas[3] * 1.2),
      zonas: [[m.metas[1], 'rojo'], [m.metas[2], 'amarillo'], [m.metas[3], 'verde-claro'], [Math.round(m.metas[3] * 1.2), 'verde']], valorTxt: String(m.activos_mes),
      objetivo: `${esc(m.nivel_txt || '')}${m.faltan_siguiente ? ` · te faltan <b>${m.faltan_siguiente}</b> para el siguiente` : ' · ¡llegaste al máximo!'}<br><small>metas ${m.metas.slice(1).join(' / ')}</small>`, puntos: p.activos }));
    // Puntos con el promedio de los últimos 3 meses cerrados (Emanuel, 24/11/2026); el mes en curso se muestra al lado
    const d3 = m.desercion_3m_info;
    const mesAhora = m.desercion != null ? `<br><small>Este mes vas ${num1(m.desercion)}%${raro ? ' (dato a revisar)' : ''}</small>` : '';
    if (d3 && m.desercion_3m != null) relojes.push(svgReloj({ titulo: 'Deserción · promedio 3 meses', v: m.desercion_3m, max: 40, zonas: [[14, 'verde'], [18, 'verde-claro'], [22, 'amarillo'], [40, 'rojo']],
      valorTxt: num1(m.desercion_3m) + '%', objetivo: `${esc(mesTxt(d3.meses[0]))} a ${esc(mesTxt(d3.meses[d3.meses.length - 1]))}: ${d3.bajas} bajas de ${d3.vencian} que vencían<br><small>${esc(d3.tramos)}</small>${mesAhora}`, puntos: p.desercion }));
    else if (d3 && d3.motivo) relojes.push(svgReloj({ titulo: 'Deserción · promedio 3 meses', v: null, max: 40, zonas: [[14, 'verde'], [18, 'verde-claro'], [22, 'amarillo'], [40, 'rojo']],
      valorTxt: 'sin puntos', objetivo: `${esc(d3.motivo)}${mesAhora}` }));
    else if (m.desercion != null) relojes.push(svgReloj({ titulo: 'Deserción del mes', v: m.desercion, max: 40, zonas: [[14, 'verde'], [18, 'verde-claro'], [22, 'amarillo'], [40, 'rojo']],
      valorTxt: num1(m.desercion) + '%', objetivo: raro ? '<span class="amarillo">Este dato de MOVE parece estar mal: lo estamos revisando.</span>' : 'Los puntos van con el promedio de 3 meses cerrados<br><small>menos es mejor</small>', puntos: p.desercion }));
    if (m.reeval_pct != null) relojes.push(svgReloj({ titulo: 'Reevaluaciones', v: m.reeval_pct, max: 60, zonas: [[15, 'rojo'], [30, 'amarillo'], [60, 'verde']],
      valorTxt: num1(m.reeval_pct) + '%', objetivo: `Objetivo: 30% de tus socios en el mes${m.reeval_n != null ? `<br><small>${m.reeval_n} reevaluados · 1,5 puntos cada uno si llegás</small>` : ''}`, puntos: p.reeval }));
    if (m.perfil_pct != null) relojes.push(svgReloj({ titulo: 'Perfil del socio cargado', v: m.perfil_pct, max: 100, zonas: [[30, 'rojo'], [60, 'amarillo'], [100, 'verde']],
      valorTxt: Math.round(m.perfil_pct) + '%', objetivo: 'Objetivo: más del 30% de tus socios', puntos: p.perfil }));
    if (m.tareas_pct != null) relojes.push(svgReloj({ titulo: 'Tareas del mes', v: m.tareas_pct, max: 100, zonas: [[60, 'rojo'], [80, 'amarillo'], [100, 'verde']],
      valorTxt: m.tareas_pct + '%', objetivo: 'Objetivo: todas · 60% suma 10, 80% suma 15, 100% suma 20', puntos: p.tareas }));
    const serie = (m.serie || []).map(x => ({ l: mesTxt(x.mes), v: x.v, c: x.v <= 20 ? 'verde' : x.v <= 25 ? 'amarillo' : 'rojo' }));
    return `<section class="grupo"><h2>📊 Cómo venís este mes</h2>
      <div class="puntaje-mes"><strong>${num1(m.total)}</strong><span>puntos de objetivos</span><p>${esc(m.mensaje)}</p></div>
      <div class="relojes">${relojes.join('')}</div>
      ${serie.length >= 2 ? `<h3 class="sub-coord">Tu deserción mes a mes</h3>${svgBarras(serie, { unidad: '%', linea: 25, textoLinea: 'objetivo 25%' })}` : ''}
      <p class="aclara">Datos de MOVE${m.datos_hasta ? ' al ' + esc(ddmm(m.datos_hasta)) : ''}: se actualizan cada mañana. La deserción de cada mes queda fija el último día del mes siguiente, y los puntos de deserción van con el promedio de los últimos 3 meses cerrados (bajas ÷ vencimientos, con al menos 60 vencimientos).</p></section>`;
  }

  function vistaMesProfe() {
    if (!E.planes) return '<div class="cargando">Cargando tu mes…</div>';
    const M = E.planes.mio;
    if (!M) return '<div class="vacio">Tu usuario no tiene socios asignados como profe.</div>';
    const s = M.mes || {}, rv = s.revisiones || {}, r = M.resumen;
    const c = (n, txt, clase) => `<div class="${clase || ''}"><strong>${n == null ? '—' : n}</strong><span>${txt}</span></div>`;
    let i = 0;
    const lista = (M.revisiones && M.revisiones.lista) || [];
    const ant = M.meses_anteriores || [];
    const ver = ant.find(x => x.mes === E.pmesVer);
    const chips = ant.length ? `<div class="filtros" role="group" aria-label="Elegir mes"><button class="chip" data-accion="pmes-ver" data-m="" aria-pressed="${!ver}">Este mes</button>${ant.map(x => `<button class="chip" data-accion="pmes-ver" data-m="${x.mes}" aria-pressed="${!!ver && ver.mes === x.mes}">${nombreMes(x.mes)}</button>`).join('')}</div>` : '';
    if (ver) {
      return `${chips}<h1 class="titulo">${nombreMes(ver.mes)} <span>·</span> planes</h1>
        <p class="bajada">Un mes ya cerrado: lo que hiciste, para comparar con este.</p>
        <div class="personas"><div class="persona"><b>Lo que hiciste</b><div class="cifras">${c(ver.planes_hechos, 'planes hechos', 'bien')}${c(ver.en_papel, 'en papel')}${c(ver.derivados, 'derivados a otro profe')}${c(ver.dias_completos, 'días completos')}${c(ver.en_una_hora, 'días en menos de 1 hora')}</div></div></div>`;
    }
    return `${chips}<h1 class="titulo">Tu mes <span>·</span> planes</h1>
      <p class="bajada">Tus números, como los mira la auditoría. Son para vos: no hay ranking entre compañeros.</p>
      <div class="personas">
        ${puntajeAuditoria(M.auditoria)}
        <div class="persona"><b>Planes</b><div class="cifras">${c(r.en_agenda, 'te quedan en los próximos 30 días')}${c(r.atrasadas, 'atrasados hoy', r.atrasadas ? 'mal' : 'bien')}${c(r.hechas_mes, 'hechos este mes', 'bien')}${c(r.pedidos_socio_hechos_mes || 0, 'pedidos de socios resueltos', 'bien')}${c(s.dias_completos, 'días completos')}${c(s.en_una_hora, 'días en menos de 1 hora')}${c(r.en_papel || 0, 'en papel')}</div></div>
        <div class="persona"><b>Customización y progresión (30 días)</b><div class="cifras">${c(rv.revisados, 'planes renovados revisados')}${c(rv.en_rango, 'entre 30 y 80%', 'bien')}${c(rv.casi_todo, 'cambiaste casi todo', rv.casi_todo ? 'mal' : '')}${c(rv.con_saltos, 'con saltos de escalón', rv.con_saltos ? 'mal' : 'bien')}${c(rv.saltos_sin_responder, 'saltos sin responder', rv.saltos_sin_responder ? 'mal' : 'bien')}${c(rv.minutos_mediana != null ? rv.minutos_mediana + ' min' : null, 'tardás en armar un plan (aprox.)')}</div></div>
      </div>
      ${bloqueMediciones(M)}
      ${bloqueMembresias(M)}
      <section class="grupo"><h2>🏅 Medallas del mes</h2>${medallasHtml(s.medallas || [])}</section>
      ${lista.length ? `<section class="grupo"><h2>🔎 Tus planes renovados <span class="cuenta">${lista.length}</span></h2>${lista.map(x => tarjetaRevision(x, i++, true)).join('')}</section>` : ''}`;
  }

  function bloqueHechas(M) {
    const H = M.hechas || [];
    if (!H.length) return '';
    const que = t => (t.estado === 'papel' ? '📄 Plan en papel' : t.estado === 'vacaciones' ? '🏖 ' + (t.nota || 'De vacaciones') : t.estado === 'derivada' ? '↪️ ' + (t.nota || 'Es de otro profe') : '✅ Renovado');
    return `<details class="catalogo hechas-profe"><summary>Lo que ya hiciste (${H.length}): si te equivocaste, deshacelo</summary>
      ${H.map(t => `<div class="hecha-fila"><span><b>${nomSocio(t)}</b> · ${esc(que(t))} · ${esc(ddmmDe(t.hecha_en))}</span>
        <button class="boton claro" data-accion="plan-deshacer" data-id="${esc(t.id)}">Deshacer</button></div>`).join('')}</details>`;
  }

  // Socios sin objetivo cargado en MOVE: preguntarlo y cargarlo es del profe (Emanuel, 03/12/2026)
  function bloqueSinObjetivo(M) {
    const L = M.sin_objetivo || [];
    if (!L.length) return '';
    return `<details class="catalogo sin-objetivo"><summary>🎯 Socios sin objetivo cargado (${L.length}): preguntales qué quieren lograr y cargalo en MOVE</summary>
      <p class="aclara">Se cierra solo cuando MOVE muestra el objetivo del socio.</p>
      ${L.map(s => `<div class="hecha-fila"><span><b>${esc(s.socio_nombre)}</b>${s.sede ? ' · ' + esc(SEDES[s.sede] || s.sede) : ''}</span></div>`).join('')}</details>`;
  }

  // Cartel de fin de semana, hasta el 31/01/2027 (Emanuel, 26/12/2026)
  function avisoFinde(hoy) {
    if (hoy > '2027-01-31' || [0, 6].indexOf(new Date(hoy + 'T12:00:00Z').getUTCDay()) < 0) return '';
    return '<div class="concentrado">📅 <span><b>Es fin de semana: no se asignan planes.</b> Si querés hacer alguno, revisá en la planilla quiénes tienen el plan vencido o vencen la semana que viene, traelos y adelantá. No es lo recomendado: MOVE recomienda hacer los planes durante la semana.</span></div>';
  }

  function avisoEnCola(r) {
    if (!r.en_cola) return '';
    return `<div class="concentrado">📌 <span><b>Te ${r.en_cola === 1 ? 'queda 1 plan pendiente' : 'quedan ' + r.en_cola + ' planes pendientes'} además de los de hoy.</b> Se muestran como mucho 10 por día, los más urgentes; el resto va apareciendo los próximos días.</span></div>`;
  }

  // La meta para dejar de correr de atrás (Emanuel, 30/12/2026)
  function avisoAlDia(r) {
    const a = r && r.al_dia;
    if (!a) return '';
    return `<div class="banda-aviso">🎯 Tenés <b>${a.atrasados}</b> planes atrasados. Haciendo <b>${a.por_dia}</b> por día quedás al día el <b>${esc(ddmm(a.fecha))}</b>; desde esa fecha tu promedio esperado es de <b>${a.despues}</b> por día.${a.mas && a.mas.length ? ` 💡 ${recomendacion(a)}` : ''}</div>`;
  }

  // «Si hacés 2 o 3 más, terminás antes»: la fecha de cada opción la calcula el servidor con la agenda del profe
  const recomendacion = a => (a.mas || []).map(m => `Si hacés <b>${m.n}</b> por día, terminás el <b>${esc(ddmm(m.fecha))}</b>.`).join(' ');

  // El recordatorio que hay que leer, una vez por día mientras haya planes atrasados (Emanuel, 30/12/2026)
  function avisarPlanes() {
    const M = E.planes && E.planes.mio, r = M && M.resumen, a = r && r.al_dia;
    if (!a || !r.pendientes_hoy) return;
    const otro = document.querySelector('dialog');
    if (otro) { otro.addEventListener('close', () => setTimeout(avisarPlanes, 0), { once: true }); return; }   // después del que esté abierto
    const clave = 'pulso_planes_' + a.por_dia + '_' + E.planes.hoy + '_' + (cliente.sesion() || {}).nombre;
    try { if (localStorage.getItem(clave)) return; } catch (e) { return; }
    const despues = plural(a.despues, 'plan', 'planes');
    const texto = `Tu objetivo es de ${plural(a.por_dia, 'plan', 'planes')} por día. Así el ${ddmm(a.fecha)} quedás con la planificación al día.`;
    push('🎯 ' + texto, `Desde esa fecha, tu promedio esperado es de ${despues} por día.`);
    dialogo(`<h3>🎯 Objetivo diario: ${plural(a.por_dia, 'plan', 'planes')}</h3>
      <p>Hoy tenés <b>${a.atrasados}</b> planes atrasados. Sosteniendo un ritmo de <b>${a.por_dia}</b> por día, el <b>${esc(ddmm(a.fecha))}</b> vas a tener la planificación de tus socios al día.</p>
      <p>A partir de esa fecha, si cumplís el objetivo al pie de la letra, tu promedio esperado es de <b>${despues}</b> por día.</p>
      ${a.mas && a.mas.length ? `<p>💡 ${recomendacion(a)}</p>` : ''}
      <div class="botones">${avisosPendientes() ? '<button class="boton claro" data-accion="activar-avisos">🔔 Activar avisos</button>' : ''}<button class="boton verde" id="planes-ok">Leído</button></div>`, d => {
      d.querySelector('#planes-ok').addEventListener('click', () => { try { localStorage.setItem(clave, '1'); } catch (e) { /* nada */ } d.close(); });
    });
  }

  function vistaPlanes() {
    if (!E.planes) return '<div class="cargando">Cargando tus planes…</div>';
    const M = E.planes.mio;
    if (!M) return '<div class="vacio">Tu usuario no tiene socios asignados como profe.</div>';
    let i = 0;
    // lo que ya tildó sale de la lista en el momento: queda abajo, en "Lo que ya hiciste" (Emanuel, 16/11/2026)
    const nuevos = M.hoy.filter(t => t.tipo === 'Plan nuevo' && t.estado !== 'hecha');
    const resto = M.hoy.filter(t => t.tipo !== 'Plan nuevo' && t.estado !== 'hecha');
    const porDia = {};
    M.proximas.forEach(t => { (porDia[t.fecha] = porDia[t.fecha] || []).push(t); });
    const derecha = (bandaTurnosProfe() + avisoCubrir(M) + avisoSabado(M) + avisoAusencia(M)).trim();
    return `<div class="dos-columnas${derecha ? ' con-derecha' : ''}"><aside class="lado"><div class="persona"><b>Tu mes</b>${cifrasPlanes(M.resumen)}</div>
        <p class="aclara">Mientras tengas planes vencidos, cada día son dos más que tu ritmo normal; después, una cantidad pareja para que nadie se te venza. Lo que no llegás a hacer pasa al día siguiente.</p>
        ${PDS.bloqueLado(M)}${bloqueTareasMes(M)}${bloquePlanExtra(M)}${proximosSabados(M)}${resumenVacaciones(M.vacaciones)}</aside>
      ${derecha ? `<aside class="derecha">${derecha}</aside>` : ''}
      <div class="principal">
      <h1 class="titulo">${esc(tituloDia(E.planes.hoy))} <span>·</span> tus planes</h1>
      ${bloqueAvisosDueno(M.avisos_dueno)}
      ${bloqueSeguimientoProfe(M.seguimiento_socios)}
      ${bloqueSinObjetivo(M)}
      ${avisoTareasMes(M)}
      ${M.pendientes_socio && M.pendientes_socio.abiertos.length ? PDS.bloqueProfe(M, E.planes.hoy) : ''}
      <p class="bajada">Primero quien pidió el cambio, después el socio nuevo, después los planes vencidos (antes el que más vino desde que venció y, si empatan, el vencido hace más tiempo) y después los que están por vencer, el más próximo primero. Mientras tengas vencidos son 2 más por día. No se te pide el plan de quien está de baja, dijo que no renueva, está de vacaciones o hace más de 7 días que no renueva y no viene. El plan se cambia todos los meses.</p>
      ${avisoFinde(E.planes.hoy)}
      ${bandaConcentrado(M)}
      ${avisoAlDia(M.resumen)}
      ${avisoEnCola(M.resumen)}
      ${nuevos.length ? `<section class="grupo"><h2>🆕 Plan nuevo, hoy <span class="cuenta">${nuevos.length}</span></h2>${nuevos.map(t => tarjetaPlan(t, i++, true)).join('')}</section>` : ''}
      ${resto.length ? `<section class="grupo"><h2>Para renovar hoy <span class="cuenta">${resto.length}</span></h2>${resto.map(t => tarjetaPlan(t, i++, true)).join('')}</section>`
        : (nuevos.length ? '' : '<div class="vacio">Hoy no tenés planes para renovar. 🎉</div>')}
      ${M.pendientes_socio && !M.pendientes_socio.abiertos.length ? PDS.bloqueProfe(M, E.planes.hoy) : ''}
      ${bloqueAuditoria(M)}
      ${bloqueHechas(M)}
      ${bloqueRevisiones(M)}
      ${bloqueReeval(M)}
      ${M.proximas.length ? `<section class="grupo"><h2>Próximos a renovar <span class="cuenta">${M.proximas.length}</span></h2>
        ${Object.keys(porDia).sort().map(f => `<h3 class="dia-prox">${esc(tituloDia(f))}</h3>${porDia[f].map(t => tarjetaPlan(t, i++, false, true)).join('')}`).join('')}</section>` : ''}
    </div></div>`;
  }

  // ---------- Tablero de coordinación: vencidos que igual vienen, customización y tiempo de armado ----------
  const BANDAS_CUSTOM = [['sin_modificar', 'Menos de 15%: no cuenta como modificado', 'gris'], ['poco', '15 a 30%: poco', 'amarillo'], ['bien', '30 a 80%: bien', 'verde'], ['casi_todo', 'Más de 80%: usar una plantilla modelo', 'rojo']];
  const colorViene = n => (n >= 8 ? 'rojo' : n >= 4 ? 'amarillo' : 'gris');
  const vez = n => n + (n === 1 ? ' vez' : ' veces');

  // Almanaque: cuántos planes armó cada día (los últimos 30), con el número grande
  function almanaque(porDia, desde, hoy, titulo, pedido) {
    const dias = [];
    const d = new Date(desde + 'T12:00:00Z');
    const fin = new Date(hoy + 'T12:00:00Z');
    while (d <= fin) { dias.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
    if (!dias.length) return '';
    const max = Math.max(1, ...dias.map(f => (porDia || {})[f] || 0));
    const vacios = (new Date(dias[0] + 'T12:00:00Z').getUTCDay() + 6) % 7;   // la semana empieza el lunes
    const celdas = Array(vacios).fill('<div class="alm-dia vacio-dia"></div>').concat(dias.map(f => {
      const n = (porDia || {})[f] || 0;
      const finde = [0, 6].indexOf(new Date(f + 'T12:00:00Z').getUTCDay()) >= 0;
      const pide = (pedido || {})[f] || 0;      // lo que se le pidió ese día: queda fijo (Emanuel, 30/12/2026)
      const marca = pide && f < hoy ? (n >= pide ? ' llego' : ' falto') : '';
      return `<div class="alm-dia${finde ? ' finde' : ''}${n ? '' : ' cero'}${marca}${E.almDia === f ? ' elegido' : ''}" data-accion="alm-dia" data-f="${f}" role="button" tabindex="0" style="--int:${(n / max).toFixed(2)}" title="${esc(ddmm(f))}: ${n} plan${n === 1 ? '' : 'es'}${pide ? ' de ' + pide + ' pedidos' : ''}"><em>${esc(f.slice(8, 10))}</em><strong>${n || '·'}</strong>${pide ? `<small>de ${pide}</small>` : ''}</div>`;
    }));
    return `<div class="almanaque"><div class="alm-cab">${titulo ? `<b>${esc(titulo)}</b>` : ''}</div>
      <div class="alm-grilla">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(x => `<div class="alm-sem">${x}</div>`).join('')}${celdas.join('')}</div></div>`;
  }

  function sumarPorDia(lista) {
    const out = {};
    lista.forEach(p => Object.keys(p || {}).forEach(f => { out[f] = (out[f] || 0) + p[f]; }));
    return out;
  }

  // Socios de esta sede que en MOVE tienen un profe de otra: no suman al profe acá, pero se ven para corregirlos (30/12/2026)
  function avisoOtraSede() {
    const L = (E.planes && E.planes.de_otra_sede) || [];
    if (!L.length) return '';
    const total = L.reduce((n, x) => n + x.socios.length, 0);
    return `<details class="aclara otra-sede"><summary>⚠️ ${total} ${total === 1 ? 'socio de esta sede tiene' : 'socios de esta sede tienen'} un profe de otra sede: revisar en MOVE</summary><ul>${L.map(x => `<li><b>${esc(x.profe)}</b>: ${x.socios.map(esc).join(', ')}</li>`).join('')}</ul></details>`;
  }

  function tablaEquipo(eq) {
    const con = eq.filter(p => p.coord);
    if (!con.length) return '';
    const pct = v => (v == null ? '—' : v + '%');
    const filas = con.map(p => {
      const c = p.coord, cu = c.custom || {}, t = c.tiempo || {};
      return `<tr><td><button class="enlace" data-accion="profe-ver" data-p="${esc(p.profe)}">${esc(p.profe)}</button>${c.de_otra_sede ? ' <small title="Tiene socios en esta sede y en otra: los números son de todas sus sedes">(todas sus sedes)</small>' : ''}</td>
        <td class="num">${c.socios}</td><td class="num">${c.horas_semana != null ? c.horas_semana + ' h' : '—'}</td><td class="num">${pct(c.al_dia_pct)}</td><td class="num">${c.vencidos}</td>
        <td class="num ${c.vienen_mucho ? 'rojo' : c.vienen ? 'amarillo' : ''}"><b>${c.vienen}</b>${c.vienen_mucho ? ` <small>(${c.vienen_mucho} con 8+)</small>` : ''}</td>
        <td class="num">${c.renovados}</td><td class="num ${cu.en_rango_pct >= 60 ? 'verde' : cu.en_rango_pct >= 30 ? 'amarillo' : cu.medidos ? 'rojo' : ''}">${cu.medidos ? pct(cu.en_rango_pct) : '—'}</td>
        <td class="num">${cu.medidos ? pct(cu.mediana_pct) : '—'}</td><td class="num">${cu.medidos ? cu.con_saltos + '/' + cu.medidos : '—'}</td>
        <td class="num">${t.mediana_min != null ? t.mediana_min + ' min' : '—'}</td><td class="num">${t.horas_estimadas != null ? '~' + t.horas_estimadas + ' h' : '—'}</td>
        <td class="num">${c.horas_pagadas != null ? c.horas_pagadas + ' h' : '—'}</td><td class="num"><b>${c.planes_por_hora_pagada != null ? c.planes_por_hora_pagada : '—'}</b></td>
        <td class="num ${c.dias_habiles && c.dias_cupo < c.dias_habiles / 2 ? 'rojo' : ''}">${c.dias_habiles ? `${c.dias_cupo}/${c.dias_habiles}` : '—'}</td>
        <td class="num">${p.auditoria && p.auditoria.puntaje != null ? `<b class="aud-linea ${(NIVEL_AUD[p.auditoria.nivel] || [''])[0]}">${p.auditoria.puntaje}</b>` : '—'}</td>
        <td class="para-mirar">${(c.alertas || []).length ? `<span class="alerta-n">⚠️ ${c.alertas.length}</span> ${esc(c.alertas[0])}` : '<span class="verde">✓</span>'}</td></tr>`;
    }).join('');
    const todos = [];
    con.forEach(p => (p.coord.lista || []).forEach(v => { if (v.vino_vencido >= 4) todos.push(Object.assign({ profe: p.profe }, v)); }));
    todos.sort((a, b) => b.vino_vencido - a.vino_vencido);
    return `<section class="bloque tablero-coord"><div class="bloque-cab"><h2>📊 Tablero del equipo</h2><span class="aclara">Datos de MOVE del ${esc(ddmm(con[0].coord.fecha))} · renovaciones de los últimos 30 días</span></div>
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Profe</th><th>Socios</th><th title="Horas por semana según su horario">Horas/sem.</th><th>Al día</th><th>Vencidos</th><th title="Planes vencidos en los que el socio igual vino 4 veces o más desde que venció">Vencidos que igual vienen</th><th>Renovados</th><th title="Planes renovados con un cambio entre 30 y 80% respecto del anterior">Custom. 30-80%</th><th>Cambio (mediana)</th><th title="Planes con un salto de 2 escalones o más">Con saltos</th><th>Min por plan</th><th>Horas armando</th><th title="Una hora extra paga por día hábil para planificar">Horas pagadas</th><th>Planes por hora paga</th><th title="Días en que armó al menos los planes que se le pidieron ese día">Hizo lo pedido</th><th>Auditoría</th><th>Para mirar</th></tr></thead><tbody>${filas}</tbody></table></div>
      ${almanaque(sumarPorDia(con.map(p => p.coord.por_dia)), con[0].coord.desde, con[0].coord.fecha, 'Planes armados de los pedidos · todo el equipo · tocá un día para ver el detalle', sumarPorDia(con.map(p => p.coord.pedido)))}
      ${detalleDia(con, E.almDia)}
      <p class="aclara">Protocolo: el plan se renueva todos los meses. "Vencidos que igual vienen": el socio vino 4 veces o más con el plan vencido (una semana de entrenamiento); 8 o más, dos semanas. Customización comparada con el plan anterior del mismo socio: menos de 15% no cuenta como modificado, 30 a 80% es lo recomendado, más de 80% es casi un plan nuevo (para eso, una plantilla modelo). El tiempo es aproximado: sale de cuándo se creó y se editó cada día del plan en MOVE. Horas pagadas: una hora extra por día hábil (lunes a viernes) en los últimos 30 días, sin descontar francos ni vacaciones.</p>
      ${todos.length ? `<h3 class="sub-coord">🔴 Planes vencidos que más se usaron <span class="cuenta">${todos.length}</span></h3>
        <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Socio</th><th>Profe</th><th>Venció</th><th>Vino desde que venció</th><th>Con este plan</th><th>Por semana</th></tr></thead><tbody>
        ${todos.slice(0, 25).map(v => `<tr><td>${esc(v.nombre)}</td><td>${esc(v.profe.split(' ')[0])}</td><td>hace ${v.dias} días</td><td class="num ${colorViene(v.vino_vencido)}"><b>${vez(v.vino_vencido)}</b></td><td class="num">${vez(v.vino_plan)}</td><td class="num">${v.por_semana}</td></tr>`).join('')}
        </tbody></table></div>${todos.length > 25 ? `<p class="aclara">Y ${todos.length - 25} más: entrá a cada profe para ver todos.</p>` : ''}` : ''}
    </section>`;
  }

  function coordDeProfe(c) {
    if (!c) return '';
    const cu = c.custom || {}, t = c.tiempo || {}, b = cu.bandas || {};
    const total = cu.medidos || 0;
    return `${(c.alertas || []).length ? `<section class="grupo alertas-coord"><h2>⚠️ Para mirar <span class="cuenta">${c.alertas.length}</span></h2>${c.alertas.map(a => `<p class="alerta-coord">${esc(a)}</p>`).join('')}</section>` : ''}
    <div class="personas">
      <div class="persona"><b>Planes vencidos</b><div class="pts-grande ${c.vienen_mucho ? 'rojo' : c.vienen ? 'amarillo' : 'verde'}"><strong>${c.vencidos}</strong><span>de ${c.socios} socios · al día ${c.al_dia_pct}%</span></div>
        <span class="aclara">${c.vienen} igual vinieron 4 veces o más desde que venció${c.vienen_mucho ? ` (${c.vienen_mucho} con 8 o más)` : ''} · ${c.no_vienen} no volvieron a venir · ${c.sin_plan} sin plan.</span></div>
      <div class="persona"><b>Customización (30 días)</b>${total ? BANDAS_CUSTOM.map(([k, txt, col]) => `<div class="pts-seccion"><span>${esc(txt)}</span><span class="avance"><i class="${col}" style="width:${Math.round(100 * (b[k] || 0) / total)}%"></i></span><b>${b[k] || 0}</b></div>`).join('') +
        `<span class="aclara">${total} planes renovados medidos · cambio mediano ${cu.mediana_pct}% · con saltos de 2+ escalones: ${cu.con_saltos} · RPE fuera de lo indicado: ${cu.rpe_fuera}</span>` : '<span class="aclara">Todavía no hay planes renovados medidos.</span>'}</div>
      <div class="persona"><b>Tiempo armando planes</b><div class="pts-grande"><strong>${t.mediana_min != null ? t.mediana_min : '—'}</strong><span>min por plan (mediana)</span></div>
        <span class="aclara">${c.renovados} planes renovados en 30 días${t.horas_estimadas != null ? ` · ~${t.horas_estimadas} h en total` : ''} · medido en ${t.medidos || 0}. Aproximado con las fechas de MOVE: 1-2 min suele ser un plan copiado.</span></div>
      ${c.horas_pagadas != null ? `<div class="persona"><b>Hora extra paga</b><div class="pts-grande"><strong>${c.planes_por_hora_pagada}</strong><span>planes por hora paga</span></div>
        <span class="aclara">${c.planes_30} planes en 30 días (${c.dias_con_planes} días con planes) · ${c.horas_pagadas} h pagadas (1 h por día hábil)${t.horas_estimadas != null ? ` · usó ~${t.horas_estimadas} h armando planes, el ${Math.round(100 * t.horas_estimadas / c.horas_pagadas)}% de lo pago` : ''}.</span></div>` : ''}
    </div>
    ${c.por_dia ? `<section class="grupo"><h2>🗓️ Planes por día</h2>${c.dias_habiles ? `<p class="intro-grupo">En cada día, el número grande es lo que hizo y «de N» lo que se le pidió ese día (no cambia después). Hizo lo pedido en ${c.dias_cupo} de ${c.dias_habiles} días.</p>` : ''}${almanaque(c.por_dia, c.desde, c.fecha, 'Tocá un día para ver a quién le armó el plan', c.pedido)}${detalleDia([{ profe: E.profeVer || '', coord: c }], E.almDia)}</section>` : ''}
    ${(c.lista || []).length ? `<section class="grupo"><h2>📅 Vencidos y cuántas veces vino <span class="cuenta">${c.vencidos}</span></h2>
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Socio</th><th>Venció</th><th>Vino desde que venció</th><th>Con este plan</th><th>Por semana</th></tr></thead><tbody>
      ${c.lista.map(v => `<tr><td>${esc(v.nombre)}</td><td>${esc(ddmm(v.vence))} · hace ${v.dias} días</td><td class="num ${colorViene(v.vino_vencido)}"><b>${vez(v.vino_vencido)}</b></td><td class="num">${vez(v.vino_plan)}</td><td class="num">${v.por_semana}</td></tr>`).join('')}
      </tbody></table></div></section>` : ''}`;
  }

  // ---------- Horarios y sábados: coordinación los carga, al profe le aparece el aviso (Emanuel, 11/11/2026) ----------
  const DIAS_LETRA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const normN = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const mismoN = (a, b) => { const x = normN(a), y = normN(b); if (!x[0] || !y[0]) return false; const [c, l] = x.length <= y.length ? [x, y] : [y, x]; return c.every(t => l.indexOf(t) >= 0); };
  const sabadoLargo = f => { const d = new Date(f + 'T12:00:00Z'); return 'sábado ' + d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()]; };

  function avisoSabado(M) {
    const s = M.sabados && M.sabados.esta_semana;
    if (!s) return '';
    const hoyEs = s.fecha === E.planes.hoy;
    return `<div class="aviso-sabado" role="status"><span class="aviso-sabado-ico">📅</span><div><b>${hoyEs ? 'Hoy, sábado, te toca trabajar' : 'Este ' + esc(sabadoLargo(s.fecha)) + ' te toca trabajar'}</b>
      <span>En ${esc(SEDES[s.sede] || s.sede)}${s.nota ? ' · ' + esc(s.nota) : ''}. ${hoyEs ? '¡Buen sábado!' : 'Acordate de organizar tu semana.'}</span></div></div>`;
  }

  function proximosSabados(M) {
    const S = M.sabados;
    if (!S || !S.proximos.length) return '';
    return `<div class="persona"><b>🗓️ Tus próximos sábados</b>${S.en_el_mes ? `<span class="aclara">Este mes: ${S.en_el_mes} ${S.en_el_mes === 1 ? 'sábado' : 'sábados'}</span>` : ''}<ul class="lista-sabados">${S.proximos.map(s => `<li>${esc(ddmm(s.fecha))} · ${esc(SEDES[s.sede] || s.sede)}${s.nota ? ` <small>${esc(s.nota)}</small>` : ''}</li>`).join('')}</ul></div>`;
  }

  function sabadosDesde(hoy, atras, n) {
    const d = new Date(hoy + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7) - 7 * atras);
    const out = [];
    for (let i = 0; i < n + atras; i++) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 7); }
    return out;
  }

  function profesDeSede(A, sede) {
    const n = [];
    A.horarios.filter(h => h.sede === sede).forEach(h => { if (!n.some(x => mismoN(x, h.profe))) n.push(h.profe); });
    A.profes.filter(p => p.sede === sede).forEach(p => { if (!n.some(x => mismoN(x, p.nombre))) n.push(p.nombre); });
    return n.sort((a, b) => a.localeCompare(b));
  }

  // Feriados: coordinación contesta si se trabaja; si no, se cierra y se puede reordenar
  function preguntaFeriado(A) {
    const lista = (A && A.pregunta_feriado) || [];
    if (!lista.length) return '';
    return lista.map(f => `<div class="aviso-feriado" role="alert"><span class="aviso-sabado-ico">🎌</span><div><b>El ${esc(sabadoLargo(f.fecha))} es feriado: ¿se trabaja?</b>
      <span>${esc(f.nombre)}. Si no se trabaja, el sábado queda cerrado y podés reordenar: cada uno pasa al sábado siguiente, así nadie pierde ni suma de más.</span>
      <div class="fila-accion"><button class="boton verde" data-accion="feriado-resp" data-f="${f.fecha}" data-r="si">Sí, se trabaja</button>
      <button class="boton claro" data-accion="feriado-resp" data-f="${f.fecha}" data-r="no" data-reordenar="1">No: cerrar y reordenar</button>
      <button class="boton claro" data-accion="feriado-resp" data-f="${f.fecha}" data-r="no">No: cerrar sin reordenar</button></div></div></div>`).join('');
  }

  // Quiénes trabajan los sábados: coordinación los tilda por sede
  function bloqueRotacion(A, sedes) {
    return `<div class="rotacion-sedes">${sedes.map(k => {
      const rot = (A.rotaciones || {})[k] || [];
      const edita = A.editables.indexOf(k) >= 0;
      const todos = profesDeSede(A, k);
      rot.forEach(n => { if (!todos.some(x => mismoN(x, n))) todos.push(n); });
      return `<div class="rotacion-sede" data-sede="${k}"><b>${esc(SEDES[k])}</b><span class="aclara">${(A.rotacion_elegida || {})[k] ? 'Elegido por coordinación' : 'Automático: los que están de lunes a viernes'}</span>
        <div class="tildes">${todos.map(n => `<label class="tilde"><input type="checkbox" data-rot="${esc(n)}" ${rot.some(x => mismoN(x, n)) ? 'checked' : ''} ${edita ? '' : 'disabled'}> ${esc(n)}</label>`).join('')}</div>
        ${edita ? `<button class="boton claro" data-accion="rotacion-guardar" data-s="${k}">Guardar quiénes trabajan en ${esc(SEDES[k])}</button>` : ''}</div>`;
    }).join('')}</div>`;
  }

  // Sábados por mes de cada uno (lo cerrado por feriado no cuenta): después se usa para las horas
  function tablaSabadosMes(A, sedes) {
    const hoy = E.planes.hoy;
    const meses = [-1, 0, 1, 2, 3].map(n => { const d = new Date(hoy.slice(0, 7) + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); });
    const nombres = [];
    sedes.forEach(k => (A.rotaciones[k] || []).forEach(n => { if (!nombres.some(x => mismoN(x, n))) nombres.push(n); }));
    (A.por_mes || []).forEach(p => { if (A.sabados.some(s => sedes.indexOf(s.sede) >= 0 && mismoN(s.profe, p.profe)) && !nombres.some(x => mismoN(x, p.profe))) nombres.push(p.profe); });
    if (!nombres.length) return '';
    const cuenta = (n, m) => (A.por_mes || []).filter(p => mismoN(p.profe, n)).reduce((t, p) => t + (p.meses[m] || 0), 0);
    return `<h3 class="sub-coord">Sábados por mes</h3><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Profe</th>${meses.map(m => `<th class="${m === hoy.slice(0, 7) ? 'mes-actual' : ''}">${esc(nombreMes(m + '-01'))}</th>`).join('')}</tr></thead>
      <tbody>${nombres.map(n => `<tr><td>${esc(n)}</td>${meses.map(m => `<td class="num ${m === hoy.slice(0, 7) ? 'mes-actual' : ''}"><b>${cuenta(n, m) || '·'}</b></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="aclara">Cuenta lo pasado y lo ya cargado para adelante. Los sábados cerrados por feriado no suman.</p>`;
  }

  function filaFranja(h, sedes) {
    const dias = h ? String(h.dias).indexOf('-') > 0 ? (() => { const [a, b] = h.dias.split('-').map(Number); const o = []; for (let i = a; i <= b; i++) o.push(i); return o; })() : String(h.dias).split(',').map(Number) : [0, 1, 2, 3, 4];
    const sede = h ? h.sede : sedes[0];
    if (h && sedes.indexOf(h.sede) < 0) {
      return `<div class="franja solo-ver"><span>${esc(SEDES[h.sede] || h.sede)}</span><span>${dias.map(i => DIAS_LETRA[i]).join(' ')}</span><span>${esc(h.desde)} a ${esc(h.hasta)}</span><small class="aclara">la edita otra coordinación</small></div>`;
    }
    return `<div class="franja" data-franja>
      <select data-h="sede" aria-label="Sede">${sedes.map(k => `<option value="${k}" ${k === sede ? 'selected' : ''}>${esc(SEDES[k])}</option>`).join('')}</select>
      <span class="dias-chk">${DIAS_LETRA.map((l, i) => `<label title="${['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][i]}"><input type="checkbox" data-h="d" value="${i}" ${dias.indexOf(i) >= 0 ? 'checked' : ''}><span>${l}</span></label>`).join('')}</span>
      <input type="time" data-h="desde" value="${esc(h ? h.desde : '08:00')}" aria-label="Desde"> <span>a</span> <input type="time" data-h="hasta" value="${esc(h ? h.hasta : '12:00')}" aria-label="Hasta">
      <button type="button" class="chip" data-accion="horario-quitar" title="Quitar esta franja">✕</button></div>`;
  }

  // ---------- Vacaciones y reemplazos (Emanuel, 13/11/2026) ----------
  const TIPO_AUS = { vacaciones: '🏖️ Vacaciones', licencia: '🩹 Licencia', otro: '📌 Ausencia' };
  const nombreCorto = n => String(n || '').split(' ')[0];
  const claseTxt = c => (c.tipo === 'clase' ? ' · clase guiada' + (c.clase ? ': ' + c.clase : '') : '');
  const franjaTxt = c => (c.hora_desde ? 'de ' + c.hora_desde + ' a ' + c.hora_hasta : 'todo su horario') + claseTxt(c);
  const DIAS_COBRA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'];
  const soloDias = c => (c.dias && c.dias.length && c.dias.length < 5 ? ' · solo ' + c.dias.map(i => DIAS_COBRA[i]).join(', ') : '');
  const diasTxt = c => (c.desde === c.hasta ? 'el ' + ddmm(c.desde) : 'del ' + ddmm(c.desde) + ' al ' + ddmm(c.hasta)) + soloDias(c);

  // Una fila "quién lo cubre": profe, días (vacío = toda la ausencia) y franja horaria (vacía = todo el horario)
  function filaCubre(A, de) {      // de: 'recepcion' | 'profe' | sin definir (el formulario nuevo ofrece los dos grupos)
    const op = l => l.map(p => `<option value="${esc(p.dni)}">${esc(p.nombre)} · ${esc(SEDES[p.sede] || p.sede)}</option>`).join('');
    const profes = A.reemplazos || A.profes, rec = (A.recepcion || []).concat(A.direccion || []);
    const lista = de === 'recepcion' ? op(rec) : de === 'profe' ? op(profes) : `<optgroup label="Para un profe o kine">${op(profes)}</optgroup><optgroup label="Para recepción">${op(A.recepcion || [])}</optgroup>`;
    return `<div class="fila-cubre" data-cubre>
      <label>Quién lo cubre<select data-c="profe"><option value="">— elegir —</option>${lista}</select></label>
      <label>Del<input type="date" data-c="desde"></label>
      <label>Al<input type="date" data-c="hasta"></label>
      <span class="dias-chk" role="group" aria-label="Días de la semana en que cubre (sin tildar: todos)">${DIAS_LETRA.slice(0, 5).map((l, i) => `<label title="${DIAS_COBRA[i]}"><input type="checkbox" data-c="dia" value="${i}"><span>${l}</span></label>`).join('')}</span>
      <label>Desde las<input type="time" data-c="hora_desde"></label>
      <label>Hasta las<input type="time" data-c="hora_hasta"></label>
      ${de === 'recepcion' ? '' : '<label>Qué cubre<select data-c="tipo"><option value="">La sala (se puede evaluar)</option><option value="clase">Clase guiada (no se evalúa)</option></select></label><label>Qué clase <span class="opcional">(opcional)</span><input type="text" data-c="clase" maxlength="40" placeholder="Adultos"></label>'}
      <button type="button" class="chip" data-accion="cubre-quitar-fila" title="Quitar esta fila">✕</button></div>`;
  }

  // Lee las filas "quién lo cubre" de un formulario; null si alguna está a medias
  function leerCubren(caja) {
    const out = [];
    for (const f of caja.querySelectorAll('[data-cubre]')) {
      const v = k => f.querySelector('[data-c="' + k + '"]').value;
      const c = { profe_dni: v('profe'), desde: v('desde'), hasta: v('hasta'), hora_desde: v('hora_desde'), hora_hasta: v('hora_hasta'),
        dias: Array.from(f.querySelectorAll('[data-c="dia"]:checked')).map(x => Number(x.value)) };
      if ((f.querySelector('[data-c="tipo"]') || {}).value === 'clase') Object.assign(c, { tipo: 'clase', clase: v('clase').trim() });
      if (!c.profe_dni) { if (c.desde || c.hasta || c.hora_desde || c.hora_hasta || c.dias.length) { aviso('Elegí quién cubre en cada fila.', true); return null; } continue; }
      if (!c.hora_desde !== !c.hora_hasta || (c.hora_desde && c.hora_desde >= c.hora_hasta)) { aviso('La franja horaria necesita las dos horas, y "desde" antes que "hasta". Dejá las dos vacías si cubre todo el horario.', true); return null; }
      if (c.tipo === 'clase' && !c.hora_desde) { aviso('Para una clase guiada cargá a qué hora es.', true); return null; }
      out.push(c);
    }
    return out;
  }

  // Dos coberturas el mismo día y a la misma hora: se les paga a las dos, conviene revisarlo
  function sePisan(cubren) {
    const sinChocar = (x, y) => (x.dias || []).length && (y.dias || []).length && !x.dias.some(d => y.dias.indexOf(d) >= 0);      // lunes/miércoles/viernes de uno y martes/jueves del otro no se pisan
    return cubren.some((x, i) => cubren.slice(i + 1).some(y => !sinChocar(x, y) && x.desde <= y.hasta && y.desde <= x.hasta && (!x.hora_desde || !y.hora_desde || (x.hora_desde < y.hora_hasta && y.hora_desde < x.hora_hasta))));
  }
  const horasTxt = c => (c.horas ? ' · <b>' + String(c.horas).replace('.', ',') + ' h</b>' : ' · <span class="amarillo">0 h: cargale la franja horaria</span>');

  const PAGO_AUS = [['', 'Pago sin definir'], ['vacaciones', 'Paga, a cuenta de vacaciones'], ['paga', 'Paga (retribuida)'], ['no_paga', 'No retribuida (se descuenta)']];
  const opcionesPago = sel => PAGO_AUS.map(([v, n]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${n}</option>`).join('');
  const diasTxtN = n => n + (n === 1 ? ' día' : ' días');

  // Lo que lleva cada uno en el año (profes en "Mis planes", recepción en "Mis ingresos")
  function resumenVacaciones(v) {
    if (!v) return '';
    const otras = [v.otras_pagas ? diasTxtN(v.otras_pagas) + ' de licencia paga' : '', v.sin_goce ? diasTxtN(v.sin_goce) + ' sin goce' : '', v.sin_definir ? diasTxtN(v.sin_definir) + ' de licencia sin definir si se paga' : ''].filter(Boolean);
    return `<div class="persona"><b>🏖️ Tus vacaciones ${esc(v.anio)}</b><span>${v.habiles ? `<strong>${diasTxtN(v.habiles)} hábiles</strong> pedidos (${v.corridos} corridos): ya tomados: ${v.habiles_tomados} · por venir: ${v.habiles_por_venir}.` : 'Todavía no pediste días este año.'}</span>
      ${otras.length ? `<span class="aclara">Además: ${otras.join(' · ')}.</span>` : ''}<span class="aclara">Es por año calendario: lo que no se usa antes de fin de año se pierde.</span></div>`;
  }

  function tablaVacacionesEquipo(A, sedes) {
    const lista = (A.vacaciones || []).filter(x => sedes.indexOf(x.sede) >= 0);
    if (!lista.length) return '';
    return `<h3 class="sub-coord">Días pedidos en ${esc(lista[0].anio)} (se reinicia en enero)</h3><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Persona</th><th>Sede</th><th>Vacaciones (hábiles)</th><th>Corridos</th><th>Ya tomados</th><th>Por venir</th><th>Licencia paga</th><th>Sin goce</th><th>Sin definir</th></tr></thead><tbody>${lista.map(x => `<tr><td>${esc(x.nombre)}</td><td>${esc(SEDES[x.sede] || x.sede)}</td><td class="num"><b>${x.habiles}</b></td><td class="num">${x.corridos}</td><td class="num">${x.habiles_tomados}</td><td class="num">${x.habiles_por_venir}</td><td class="num">${x.otras_pagas || '·'}</td><td class="num">${x.sin_goce || '·'}</td><td class="num">${x.sin_definir || '·'}</td></tr>`).join('')}</tbody></table></div>`;
  }

  // ---------- Calendario de vacaciones (Emanuel, 22/12/2026): quién falta cada día, quién lo cubre, qué queda sin cubrir y qué se pisa ----------
  const aMin = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const aHora = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const horaCorta = h => h.replace(/^0/, '').replace(':00', '');
  const diaSemana = f => (new Date(f + 'T12:00:00Z').getUTCDay() + 6) % 7;   // lunes = 0
  const diasDeFranja = h => { const d = String(h.dias); if (d.indexOf('-') < 0) return d.split(',').map(Number); const [a, b] = d.split('-').map(Number); return Array.from({ length: b - a + 1 }, (x, i) => a + i); };

  // Un ausente en un día: quién lo cubre y qué parte de su horario queda libre. huecos: [[desde, hasta]] en minutos; null = no hay horario cargado
  function diaDeAusente(A, a, f, esRec) {
    const i = diaSemana(f), suyos = A.horarios.filter(h => mismoN(h.profe, a.profe) && diasDeFranja(h).indexOf(i) >= 0);
    if (esRec) {
      const cob = E.cob && E.cob.mes === f.slice(0, 7) ? E.cob.coberturas.filter(c => c.fecha === f && c.titular_dni === a.profe_dni) : null;
      return { cubren: (cob || []).map(c => ({ profe: c.cubre, texto: String(c.horas).replace('.', ',') + ' h' })), sinCubrir: !!cob && !cob.length && i < 5, huecos: null, noSabe: !cob };
    }
    const cubren = a.cubren.filter(c => c.desde <= f && f <= c.hasta && (!(c.dias || []).length || c.dias.indexOf(i) >= 0))
      .map(c => ({ profe: c.profe, hd: c.hora_desde, hh: c.hora_hasta, texto: c.hora_desde ? horaCorta(c.hora_desde) + '–' + horaCorta(c.hora_hasta) : 'todo el horario' }));
    const trabaja = suyos.length > 0 || (i < 5 && !A.horarios.some(h => mismoN(h.profe, a.profe)));
    if (!trabaja) return { cubren: [], sinCubrir: false, huecos: null, libre: true };
    if (!cubren.length) return { cubren: cubren, sinCubrir: true, huecos: null };
    if (!suyos.length || cubren.some(c => !c.hd)) return { cubren: cubren, sinCubrir: false, huecos: null };
    const tapado = cubren.map(c => [aMin(c.hd), aMin(c.hh)]).sort((x, y) => x[0] - y[0]), huecos = [];
    suyos.map(h => [aMin(h.desde), aMin(h.hasta)]).sort((x, y) => x[0] - y[0]).forEach(([d, h]) => {
      let p = d;
      tapado.forEach(([td, th]) => { if (th > p && td < h) { if (td > p) huecos.push([p, td]); p = Math.max(p, th); } });
      if (p < h) huecos.push([p, h]);
    });
    return { cubren: cubren, sinCubrir: false, huecos: huecos.length ? huecos : null };
  }
  const huecosTxt = hs => hs.map(([d, h]) => horaCorta(aHora(d)) + '–' + horaCorta(aHora(h))).join(' y ');

  function calendarioAusencias(A, aus, sedes) {
    const hoy = E.planes.hoy, mes = E.calAus || hoy.slice(0, 7);
    const [anio, m] = mes.split('-').map(Number);
    const total = new Date(Date.UTC(anio, m, 0)).getUTCDate();
    const fechas = Array.from({ length: total }, (x, i) => mes + '-' + String(i + 1).padStart(2, '0'));
    const gente = A.profes.concat(A.recepcion || [], A.direccion || []);
    const sedeDe = dni => (gente.find(p => p.dni === dni) || {}).sede || '';
    const esRec = dni => (A.recepcion || []).some(x => x.dni === dni);
    const delDia = f => {
      const feriado = (A.feriados || []).find(x => x.fecha === f && x.se_trabaja === 'no');
      const faltan = aus.filter(a => a.desde <= f && f <= a.hasta).map(a => Object.assign({ a: a, sede: sedeDe(a.profe_dni), rec: esRec(a.profe_dni) }, feriado ? { cubren: [], sinCubrir: false, huecos: null } : diaDeAusente(A, a, f, esRec(a.profe_dni))));
      // se pisan: dos o más de la misma sede y del mismo equipo afuera el mismo día, o alguien que cubre estando ausente
      const juntos = sedes.map(s => ({ sede: s, n: faltan.filter(x => x.sede === s && !x.libre && !x.rec).length })).filter(x => x.n > 1);
      const fuera = [];
      faltan.forEach(x => x.cubren.forEach(c => { if (faltan.some(y => mismoN(y.a.profe, c.profe))) fuera.push(c.profe + ' figura cubriendo a ' + x.a.profe + ', pero también está ausente'); }));
      return { f: f, feriado: feriado, faltan: faltan, juntos: juntos, fuera: fuera };
    };
    const dias = fechas.map(delDia);
    const sinCubrir = x => x.faltan.some(y => y.sinCubrir || y.huecos);
    const elegido = E.calDia && E.calDia.slice(0, 7) === mes ? E.calDia : (mes === hoy.slice(0, 7) ? hoy : (dias.find(x => x.faltan.length) || dias[0]).f);
    const celda = x => {
      const clase = ['cal-dia', x.f === hoy ? 'es-hoy' : '', x.f === elegido ? 'elegido' : '', diaSemana(x.f) > 4 || x.feriado ? 'finde' : '', x.f < hoy ? 'pasado' : '', x.juntos.length || x.fuera.length ? 'pisa' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${clase}" data-accion="cal-dia" data-f="${x.f}" aria-pressed="${x.f === elegido}" aria-label="${esc(diaCompleto(x.f))}: ${x.faltan.length ? x.faltan.length + ' ausentes' : 'nadie ausente'}">
        <span class="cal-n">${Number(x.f.slice(8))}${x.juntos.length || x.fuera.length ? ' ⚠️' : ''}${x.feriado ? ' <small>feriado</small>' : ''}</span>
        ${x.faltan.map(y => `<span class="cal-aus ${y.sinCubrir ? 'sin' : y.huecos ? 'parte' : y.cubren.length ? 'ok' : ''}"><b>${esc(nombreCorto(y.a.profe))}</b>${y.cubren.length ? '<small>→ ' + y.cubren.map(c => esc(nombreCorto(c.profe))).join(', ') + (y.huecos ? ' (falta ' + huecosTxt(y.huecos) + ')' : '') + '</small>' : y.sinCubrir ? '<small>sin cubrir</small>' : ''}</span>`).join('')}</button>`;
    };
    const d = dias.find(x => x.f === elegido);
    const detalle = `<div class="cal-detalle"><b>${esc(diaCompleto(d.f))}</b>${d.feriado ? ' · feriado, cerrado' : ''}
      ${d.faltan.length ? d.faltan.map(y => `<div><span class="cal-punto ${y.sinCubrir ? 'sin' : y.huecos ? 'parte' : y.cubren.length ? 'ok' : ''}"></span><b>${esc(y.a.profe)}</b> · ${esc(SEDES[y.sede] || y.sede)} · ${esc(TIPO_AUS[y.a.tipo] || y.a.tipo)} hasta el ${esc(ddmm(y.a.hasta))}<br>
        ${y.cubren.length ? 'Cubre: ' + y.cubren.map(c => esc(c.profe) + ' (' + esc(c.texto) + ')').join(', ') : y.sinCubrir ? '<span class="amarillo">Sin reemplazo</span>' : y.libre ? '<span class="aclara">Ese día no tiene horario</span>' : y.noSabe ? '<span class="aclara">Quién la cubre: ver Coberturas, más abajo</span>' : '<span class="aclara">Cerrado</span>'}${y.huecos ? ` · <span class="amarillo">queda sin cubrir de ${huecosTxt(y.huecos)}</span>` : ''}</div>`).join('') : '<p class="aclara">Nadie ausente.</p>'}
      ${d.juntos.map(j => `<div class="amarillo">⚠️ Se pisan: ${j.n} ausentes a la vez en ${esc(SEDES[j.sede])}.</div>`).join('')}${d.fuera.map(t => `<div class="amarillo">⚠️ ${esc(t)}.</div>`).join('')}</div>`;
    const resumen = (lista, texto) => (lista.length ? `<div class="amarillo">${texto}: ${lista.map(x => `<button type="button" class="enlace chico" data-accion="cal-dia" data-f="${x.f}">${esc(ddmm(x.f))}</button>`).join(' ')}</div>` : '');
    return `<div class="cal-caja"><div class="cal-barra"><button type="button" class="chip" data-accion="cal-mes" data-d="-1" aria-label="Mes anterior">‹</button><h3>${esc(MESES[m - 1])} ${anio}</h3><button type="button" class="chip" data-accion="cal-mes" data-d="1" aria-label="Mes siguiente">›</button></div>
      <div class="cal-scroll"><div class="cal-grilla">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(x => `<span class="cal-cab">${x}</span>`).join('')}${'<span></span>'.repeat(diaSemana(fechas[0]))}${dias.map(celda).join('')}</div></div>
      <p class="aclara cal-ref"><span class="cal-punto ok"></span>cubierto <span class="cal-punto parte"></span>cubierto en parte <span class="cal-punto sin"></span>sin cubrir · ⚠️ se pisan</p>
      ${detalle}
      ${resumen(dias.filter(x => x.f >= hoy && sinCubrir(x)), 'Días con horas sin cubrir')}${resumen(dias.filter(x => x.f >= hoy && (x.juntos.length || x.fuera.length)), '⚠️ Días que se pisan')}</div>`;
  }

  function bloqueAusencias(A, sedes) {
    const hoy = E.planes.hoy;
    const profes = A.profes.filter(p => sedes.indexOf(p.sede) >= 0);
    const recepcion = (A.recepcion || []).filter(p => sedes.indexOf(p.sede) >= 0);
    const esRecepcion = dni => (A.recepcion || []).some(x => x.dni === dni);
    const direccion = A.direccion || [];   // Daniel: tiene vacaciones, pero no se le carga quién lo cubre y se ve en todas las sedes
    const esDireccion = dni => direccion.some(x => x.dni === dni);
    const deEstasSedes = a => { if (esDireccion(a.profe_dni)) return true; const p = A.profes.concat(A.recepcion || []).find(x => x.dni === a.profe_dni); return !p || sedes.indexOf(p.sede) >= 0; };
    const aus = (A.ausencias || []).filter(deEstasSedes);
    const edita = A.editables.length > 0;
    const fila = a => `<li class="${a.hasta < hoy ? 'pasada' : ''}" data-aus-id="${esc(a.id)}"><b>${esc(a.profe)}</b> · ${esc(TIPO_AUS[a.tipo] || a.tipo)} del ${esc(ddmm(a.desde))} al ${esc(ddmm(a.hasta))}${a.nota ? ` <small>(${esc(a.nota)})</small>` : ''}
      ${edita ? `<button class="enlace chico" data-accion="aus-borrar" data-id="${esc(a.id)}">quitar</button>` : ''}
      ${a.tipo !== 'vacaciones' ? (edita ? `<select class="aus-pago" data-accion="aus-pago" data-id="${esc(a.id)}" aria-label="¿Se paga?">${opcionesPago(a.pago)}</select>` : `<span class="aclara">${esc((PAGO_AUS.find(x => x[0] === a.pago) || PAGO_AUS[0])[1])}</span>`) : ''}
      ${esDireccion(a.profe_dni) ? '' : a.cubren.length ? `<ul class="lista-cubren">${a.cubren.map((c, i) => `<li>🔁 <b>${esc(c.profe)}</b> ${esc(diasTxt(c))}, ${esc(franjaTxt(c))}${horasTxt(c)} ${edita && a.hasta >= hoy && !esRecepcion(a.profe_dni) && c.hora_desde ? `<button class="enlace chico" data-accion="cubre-clase" data-id="${esc(a.id)}" data-i="${i}">${c.tipo === 'clase' ? 'es la sala' : 'es clase guiada'}</button> ` : ''}${edita && a.hasta >= hoy ? `<button class="enlace chico" data-accion="cubre-sacar" data-id="${esc(a.id)}" data-i="${i}">sacar</button>` : ''}</li>`).join('')}</ul>`
        : esRecepcion(a.profe_dni) ? '<div class="amarillo">Sin reemplazo: sus tareas quedan sin hacer. Elegí quién la cubre.</div>' : '<div class="amarillo">Sin reemplazo: no se le agenda nada esos días.</div>'}
      ${sePisan(a.cubren) ? '<div class="amarillo">⚠️ Hay dos coberturas el mismo día y a la misma hora: se les paga a las dos. Si se repartieron el día, cargá la franja de cada una.</div>' : ''}
      ${edita && a.hasta >= hoy && !esDireccion(a.profe_dni) ? `<details class="agregar-cubre"><summary>+ Agregar quién lo cubre</summary>${filaCubre(A, esRecepcion(a.profe_dni) ? 'recepcion' : 'profe')}<button type="button" class="boton claro" data-accion="cubre-agregar" data-id="${esc(a.id)}">Agregar</button></details>` : ''}</li>`;
    return `<section class="grupo"><h2>🏖️ Vacaciones y reemplazos</h2>
      <p class="intro-grupo">Podés poner uno o varios profes para cubrir a uno, cada uno con sus fechas, sus días de la semana (por ejemplo, uno lunes, miércoles y viernes y otro martes y jueves) y su franja horaria. Más abajo, en esta misma pantalla, están las coberturas de un día suelto y los cambios de turno. Las horas de cada reemplazo (la franja cargada o, si la dejás vacía, el horario de quien falta, de lunes a viernes) se le suman solas a su liquidación a medida que pasan los días. Al que cubre le avisa la app desde 5 días antes: cubre las clases y el horario, no hace los planes del ausente. Quien se va de vacaciones tiene que dejar todo listo y al día antes de irse: los planes que vencen mientras no está se le adelantan y se reparten antes de su salida (más planes por día), haya o no quien lo cubra. En una licencia podés marcar si se paga (las vacaciones se pagan siempre); lo marcado como no retribuida se descuenta solo. Esos días no se le agenda nada: lo que vence a la vuelta se reparte cuando vuelve. La comisión por renovaciones se le liquida igual al profe: son sus socios. Esos sábados tampoco se le asignan.</p>
      ${calendarioAusencias(A, aus, sedes)}
      ${aus.length ? `<ul class="lista-aus">${aus.map(fila).join('')}</ul>` : '<p class="aclara">No hay vacaciones cargadas.</p>'}
      ${tablaVacacionesEquipo(A, sedes)}
      ${edita && (profes.length || recepcion.length) ? `<h3 class="sub-coord">Cargar vacaciones o licencia</h3><div class="form-aus">
        <label>Quién falta<select data-aus="profe">${[['Profes y kinesiólogos', profes], ['Recepción', recepcion], ['Dirección', direccion]].filter(g => g[1].length).map(([n, l]) => `<optgroup label="${n}">${l.map(p => `<option value="${esc(p.dni)}">${esc(p.nombre)} · ${esc(SEDES[p.sede] || p.sede)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label>Desde<input type="date" data-aus="desde" value="${esc(hoy)}"></label>
        <label>Hasta<input type="date" data-aus="hasta" value="${esc(hoy)}"></label>
        <label>Tipo<select data-aus="tipo"><option value="vacaciones">Vacaciones</option><option value="licencia">Licencia</option><option value="otro">Otro</option></select></label>
        <label>¿Se paga? <span class="opcional">(licencia u otro)</span><select data-aus="pago">${opcionesPago('')}</select></label>
        <label class="ancho">Nota<input type="text" data-aus="nota" placeholder="Opcional"></label>
        <div class="cubren-nuevos">${filaCubre(A)}</div>
        <p class="aclara">Si dejás las fechas vacías, cubre toda la ausencia; si no tildás ningún día de la semana, cubre todos; si dejás las horas vacías, cubre todo el horario. Para repartirse la semana, agregá un profe por fila con sus días tildados.</p>
        <div class="fila-accion"><button type="button" class="boton claro" data-accion="cubre-otro">+ Otro profe</button><button class="boton verde" data-accion="aus-guardar">Guardar</button></div></div>
        <template id="tpl-cubre">${filaCubre(A)}</template>` : ''}
    </section>${E.cob ? bloqueCoberturas() : ''}`;
  }

  function avisoAusencia(M) {
    const a = M.ausencia;
    if (!a) return '';
    const hoy = E.planes.hoy;
    const ya = a.desde <= hoy;
    return `<div class="aviso-mes">🏖️ <b>${ya ? 'Estás de ' + esc((TIPO_AUS[a.tipo] || '').replace(/^\S+ /, '').toLowerCase()) + ' hasta el ' + esc(ddmm(a.hasta)) : 'Del ' + esc(ddmm(a.desde)) + ' al ' + esc(ddmm(a.hasta)) + ' tenés ' + esc((TIPO_AUS[a.tipo] || '').replace(/^\S+ /, '').toLowerCase())}.</b>
      ${a.cubren.length ? `Te cubre ${a.cubren.map(c => `${esc(c.profe)} (${esc(diasTxt(c))}, ${esc(franjaTxt(c))})`).join(' y ')}.` : (ya ? 'No se te agenda nada: a la vuelta se te reparte lo pendiente.' : '')}${!ya && a.tipo === 'vacaciones' ? ' <b>Antes de irte dejá todo listo y al día:</b> evaluaciones, reevaluaciones y planes. Se te asignan parejo los planes que se te vencen hasta que vuelvas, por eso vas a tener más planes por día: adelantalos para dejar todo listo antes de las vacaciones.' : ''} Tu comisión por renovaciones se liquida igual.</div>`;
  }

  // Dirección que cubre (Daniel) no tiene «Mis planes»: el aviso le sale arriba de la pantalla que esté mirando (26/12/2026)
  function bandaMisCoberturas() {
    if (!tiene('admin') || tiene('profe') || tiene('recepcion')) return '';
    if (!E.misCubre || Date.now() - E.misCubre.pedido > 3600000) {
      const antes = E.misCubre;
      E.misCubre = { pedido: Date.now(), datos: antes && antes.datos };
      cliente.llamar('mis_coberturas').then(d => { E.misCubre.datos = d; if (!E.abierta) render(); }).catch(() => {});
    }
    const d = E.misCubre.datos;
    if (!d) return '';
    const a = d.ausencia;
    const mias = a ? `<div class="aviso-sabado" role="status"><span class="aviso-sabado-ico">🏖️</span><div><b>${a.tipo === 'vacaciones' ? 'Tus vacaciones' : 'Tu licencia'}</b><span>Del ${esc(diaCompleto(a.desde))} al ${esc(diaCompleto(a.hasta))}.</span></div></div>` : '';
    return mias + avisoCubrir(d, d.hoy);
  }

  // Aviso grande al que le toca cubrir: desde 5 días antes y mientras dura
  function avisoCubrir(M, dia) {
    const hoy = dia || E.planes.hoy;
    const dsem = (new Date(hoy + 'T12:00:00Z').getUTCDay() + 6) % 7;   // 0 = lunes; en fin de semana o día que no le toca no dice «Hoy»
    const tocaHoy = c => c.desde <= hoy && dsem < 5 && (!c.dias || !c.dias.length || c.dias.indexOf(dsem) >= 0);
    return (M.avisos_cubrir || []).map(c => `<div class="aviso-sabado" role="status"><span class="aviso-sabado-ico">🔁</span><div><b>${tocaHoy(c) ? 'Hoy cubrís a ' + esc(c.profe) : 'Recordá: tenés que cubrir a ' + esc(c.profe)}</b>
      <span>${c.desde === c.hasta ? 'El ' + esc(diaCompleto(c.desde)) : 'Del ' + esc(diaCompleto(c.desde)) + ' al ' + esc(diaCompleto(c.hasta))}${esc(soloDias(c))}, ${c.hora_desde ? 'de ' + esc(c.hora_desde) + ' a ' + esc(c.hora_hasta) : 'en todo su horario'}${esc(claseTxt(c))} · ${esc(SEDES[c.sede] || c.sede)}.</span></div></div>`).join('');
  }

  const diaCompleto = f => { const d = new Date(f + 'T12:00:00Z'); return ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getUTCDay()] + ' ' + d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()]; };

  // parte: 'horarios' | 'sabados' | 'ausencias' (05/12/2026: cada cosa en su pantalla, Emanuel)
  function vistaAgendaEquipo(propia, parte) {
    const A = E.planes.agenda;
    if (!A) return '<div class="vacio">No tenés acceso a los horarios del equipo.</div>';
    const hoy = E.planes.hoy;
    const sedes = Object.keys(SEDES).filter(k => (!E.agSede || E.agSede === k) && (A.editables.indexOf(k) >= 0 || tiene('admin')));
    const filtro = A.editables.length === 1 && !tiene('admin') ? '' : `<div class="filtros">${[['', 'Todas las sedes']].concat(Object.keys(SEDES).map(k => [k, SEDES[k]])).map(([k, n]) => `<button class="chip" data-accion="ag-sede" data-s="${k}" aria-pressed="${(E.agSede || '') === k}">${esc(n)}</button>`).join('')}</div>`;
    const fechas = sabadosDesde(hoy, 2, 16);
    const desdeHoy = fechas[2];
    const celda = (f, sede) => {
      const s = A.sabados.find(x => x.fecha === f && x.sede === sede);
      const editable = A.editables.indexOf(sede) >= 0 && f >= desdeHoy;
      if (!editable) return `<td class="${f < desdeHoy ? 'pasado' : ''}">${s && s.profe ? esc(s.profe) : '—'}${s && s.nota ? `<small class="nota-sab">${esc(s.nota)}</small>` : ''}</td>`;
      const ops = profesDeSede(A, sede);
      if (s && s.profe && !ops.some(o => mismoN(o, s.profe))) ops.push(s.profe);
      return `<td><select data-accion="sabado-elegir" data-f="${f}" data-s="${sede}" aria-label="Quién trabaja el sábado ${ddmm(f)} en ${esc(SEDES[sede])}"><option value="">— nadie cargado —</option>${ops.map(o => `<option value="${esc(o)}" ${s && mismoN(o, s.profe) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>${s && s.nota ? `<small class="nota-sab">${esc(s.nota)}</small>` : ''}</td>`;
    };
    const puedeEditar = A.editables.length > 0;
    const feriado = f => (A.feriados || []).find(x => x.fecha === f);
    const colFecha = f => {
      const fe = feriado(f);
      const marca = fe ? `<span class="marca-feriado ${fe.se_trabaja === 'no' ? 'cerrado' : fe.se_trabaja === 'si' ? 'abierto' : ''}" title="${esc(fe.nombre)}">🎌 ${fe.se_trabaja === 'no' ? 'feriado, cerrado' : fe.se_trabaja === 'si' ? 'feriado, se trabaja' : 'feriado: ¿se trabaja?'}</span>` : '';
      const boton = puedeEditar && f >= desdeHoy ? (fe ? `<button class="enlace chico" data-accion="feriado-quitar" data-f="${f}">quitar feriado</button>` : `<button class="enlace chico" data-accion="feriado-marcar" data-f="${f}">es feriado</button>`) : '';
      return `<td><b>${esc(ddmm(f))}</b>${f === desdeHoy ? ' <small>esta semana</small>' : ''}${marca}${boton}</td>`;
    };
    const cab = k => {
      const rot = (A.rotaciones || {})[k] || [];
      return `<th>${esc(SEDES[k])}${rot.length ? `<small class="rot">Rotan: ${rot.map(n => esc(n.split(' ')[0])).join(' → ')}</small>` : ''}${A.editables.indexOf(k) >= 0 ? `<button class="chip" data-accion="sabado-rotar" data-s="${k}" title="Completa los sábados vacíos: le toca a quien hace más tiempo que no va">↻ Completar la rotación</button>` : ''}</th>`;
    };
    const tabla = `<div class="envoltura-tabla"><table class="tabla compacta tabla-sabados"><thead><tr><th>Sábado</th>${sedes.map(cab).join('')}</tr></thead>
      <tbody>${fechas.map(f => `<tr class="${f === desdeHoy ? 'esta-semana' : ''}${feriado(f) ? ' fila-feriado' : ''}">${colFecha(f)}${sedes.map(k => celda(f, k)).join('')}</tr>`).join('')}</tbody></table></div>`;
    // horarios por profe
    const nombres = [];
    A.horarios.forEach(h => { if ((sedes.indexOf(h.sede) >= 0) && !nombres.some(n => mismoN(n, h.profe))) nombres.push(h.profe); });
    A.profes.forEach(p => { if (sedes.indexOf(p.sede) >= 0 && !nombres.some(n => mismoN(n, p.nombre))) nombres.push(p.nombre); });
    nombres.sort((a, b) => a.localeCompare(b));
    const primera = E.agSede || cliente.sesion().sede;
    const editables = A.editables.slice().sort((a, b) => (b === primera) - (a === primera));
    const bloqueProfe = n => {
      const suyos = A.horarios.filter(h => mismoN(h.profe, n));
      const horas = Math.round(suyos.reduce((t, h) => { const m = x => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5)); const d = String(h.dias).indexOf('-') > 0 ? Number(h.dias.split('-')[1]) - Number(h.dias.split('-')[0]) + 1 : String(h.dias).split(',').length; return t + d * (m(h.hasta) - m(h.desde)); }, 0) / 6) / 10;
      return `<div class="horario-profe" data-p="${esc(n)}"><div class="horario-cab"><b>${esc(n)}</b><span class="aclara">${suyos.length ? horas + ' h por semana' : 'sin horario cargado'}</span></div>
        <div class="franjas">${suyos.map(h => filaFranja(h, editables)).join('')}</div>
        ${editables.length ? `<div class="fila-accion"><button type="button" class="boton claro" data-accion="horario-agregar">+ Agregar franja</button><button type="button" class="boton verde" data-accion="horario-guardar">Guardar el horario de ${esc(n.split(' ')[0])}</button></div>` : ''}</div>`;
    };
    return `${propia ? '' : '<button class="chip" data-accion="agenda-cerrar">← Volver a los profes</button>'}
      <h1 class="titulo">${parte === 'ausencias' ? 'Vacaciones y reemplazos' : parte === 'sabados' ? 'Sábados y feriados' : parte === 'horarios' ? 'Horarios' : 'Horarios, sábados y vacaciones'} <span>·</span> profes y kinesiólogos</h1>
      <p class="bajada">${parte === 'ausencias' ? 'Quién se va, hasta cuándo y quién lo cubre. Lo que cubre cada reemplazo se le suma solo en su liquidación.' : parte === 'sabados' ? (tiene('admin') || !(cliente.sesion() || {}).responsable ? 'Lo carga coordinación, en todas las sedes.' : 'Lo carga la responsable de sede, en su sede.') + ' A cada profe le aparece un aviso grande en "Mis planes" desde el lunes de la semana en que le toca el sábado.' : 'Los días y el horario en que cada profe está en la sede. ' + ((cliente.sesion() || {}).responsable ? 'Lo carga la responsable de sede.' : 'Lo carga coordinación.')}</p>
      ${filtro}
      ${!parte || parte === 'sabados' ? `<section class="grupo"><h2>🗓️ Quién trabaja cada sábado</h2>
        <p class="intro-grupo">Se arma solo: en cada sede rotan los profes de turno (mañana, tarde y noche; en Lago Puelo, los dos), y cada sábado le toca a quien hace más tiempo que no va. Se completa todas las mañanas para los próximos 4 meses. Podés cambiar cualquier sábado: se guarda al elegir. Si un sábado es feriado, te preguntamos si se trabaja.</p>
        ${preguntaFeriado(A)}
        <h3 class="sub-coord">¿Quiénes trabajan los sábados?</h3>
        <p class="intro-grupo">Solo los profes que rotan los sábados (las kinesiólogas no). Tildá y guardá: los sábados que había armado la rotación desde la semana que viene se rearman con los tildados. Lo que cargaste a mano no se toca.</p>
        ${bloqueRotacion(A, sedes)}
        ${tabla}
        ${tablaSabadosMes(A, sedes)}</section>` : ''}
      ${!parte || parte === 'horarios' ? `<section class="grupo"><h2>🕒 Horario de cada uno</h2>
        <p class="intro-grupo">Marcá los días y el horario en que cada uno está en la sede. Se usa para proponer las reevaluaciones y para las horas por semana del tablero.</p>
        ${nombres.map(bloqueProfe).join('') || '<div class="vacio">No hay profes cargados.</div>'}</section>` : ''}
      ${!parte || parte === 'ausencias' ? bloqueAusencias(A, sedes) : ''}
      ${!parte || parte === 'horarios' ? `<template id="tpl-franja">${filaFranja(null, editables.length ? editables : ['bolson'])}</template>` : ''}`;
  }

  // ---------- Tareas del mes del profe y comisión (Emanuel, 13/11/2026) ----------
  const plata0 = n => (n == null ? '—' : '$' + Math.round(n).toLocaleString('es-AR'));

  function filaTareaMes(t, puede) {
    const id = esc(t.id);
    return `<li class="tmes ${t.hecha ? 'hecha' : ''}"><label class="tmes-tilde"><input type="checkbox" data-tmes="${id}" ${t.hecha ? 'checked' : ''} ${puede ? '' : 'disabled'}><span>${esc(t.texto)}</span></label>
      ${t.pide_nota || t.nota ? `<div class="tmes-nota">${puede ? `<input type="text" data-tmes-nota="${id}" value="${esc(t.nota)}" placeholder="${esc(t.pide_nota || 'Nota')}" aria-label="${esc(t.pide_nota || 'Nota')}"><button class="chip" data-accion="tmes-nota" data-id="${id}">Guardar</button>` : `<small>${esc(t.nota)}</small>`}</div>` : ''}</li>`;
  }

  function bloqueTareasMes(M) {
    const T = M.tareas_mes;
    if (!T || !T.total) return '';
    return `<div class="persona tareas-mes"><b>📋 Tareas del mes <span class="cuenta">${T.hechas}/${T.total}</span></b>
      <span class="avance"><i class="${T.hechas === T.total ? 'verde' : T.dia > 20 ? 'rojo' : 'amarillo'}" style="width:${T.pct}%"></i></span>
      <p class="consejo-mes">${esc(T.consejo)}</p>
      <ul class="lista-tmes">${T.lista.map(t => filaTareaMes(t, true)).join('')}</ul>
      <span class="aclara">Las marcás vos cuando las hiciste. Suman al objetivo "Tarea mensual" (todas: 20 puntos).</span></div>`;
  }

  // Comunicado arriba: al principio del mes, para que no queden para el final
  function avisoTareasMes(M) {
    const T = M.tareas_mes;
    if (!T || !T.total || T.hechas === T.total) return '';
    if (T.dia > 10 && T.dia <= 20) return '';
    const urgente = T.dia > 20;
    return `<div class="aviso-mes ${urgente ? 'urgente' : ''}">📋 <b>${urgente ? 'Se termina el mes' : 'Arranca el mes'}:</b> ${esc(T.consejo)} <span class="aclara">(${T.hechas} de ${T.total} hechas · están en el costado)</span></div>`;
  }

  function vistaTareasMesCoord() {
    const D = E.planes;
    const tm = D.tareas_mes;
    if (!tm) return '';
    const cual = E.tmesCual === 'siguiente' ? tm.siguiente : tm;
    const mesTxt = m => nombreMes(m + '-01') + ' ' + m.slice(0, 4);
    const editor = `<div class="tmes-editor" data-mes="${esc(cual.mes)}">${cual.lista.map(t => `<div class="tmes-fila" data-tmes-fila data-id="${esc(t.id)}"><input type="text" data-c="texto" value="${esc(t.texto)}" aria-label="Tarea"><input type="text" data-c="pide_nota" value="${esc(t.pide_nota)}" placeholder="Qué anotar (opcional)" aria-label="Qué anotar"><button class="chip" data-accion="tmes-quitar" title="Quitar">✕</button></div>`).join('')}</div>
      <div class="fila-accion"><button class="boton claro" data-accion="tmes-agregar">+ Agregar tarea</button><button class="boton verde" data-accion="tmes-guardar">Guardar las tareas de ${esc(mesTxt(cual.mes))}</button></div>
      <template id="tpl-tmes"><div class="tmes-fila" data-tmes-fila data-id=""><input type="text" data-c="texto" value="" placeholder="Nueva tarea" aria-label="Tarea"><input type="text" data-c="pide_nota" value="" placeholder="Qué anotar (opcional)" aria-label="Qué anotar"><button class="chip" data-accion="tmes-quitar" title="Quitar">✕</button></div></template>`;
    const eq = (D.equipo || []).filter(p => p.tareas_mes);
    const tabla = eq.length ? `<div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Profe</th>${tm.lista.map((t, i) => `<th title="${esc(t.texto)}">${i + 1}</th>`).join('')}<th>Hechas</th><th>Puntos</th></tr></thead><tbody>
      ${eq.map(p => `<tr><td>${esc(p.profe)}</td>${tm.lista.map(t => { const x = p.tareas_mes.lista.find(y => y.id === t.id); return `<td class="num ${x && x.hecha ? 'verde' : ''}" title="${esc(x && x.nota || '')}">${x && x.hecha ? '✔' : '·'}</td>`; }).join('')}<td class="num"><b>${p.tareas_mes.hechas}/${p.tareas_mes.total}</b></td><td class="num">${p.tareas_mes.puntos}</td></tr>`).join('')}
      </tbody></table></div><p class="aclara">Pasá el mouse sobre una ✔ para ver lo que anotó. ${tm.lista.map((t, i) => `${i + 1}: ${esc(t.texto)}`).join(' · ')}</p>` : '';
    return `<section class="grupo"><h2>📋 Tareas del mes</h2>
      <p class="intro-grupo">Las ve cada profe en el costado de "Mis planes" y las marca cuando las hizo. Si un mes no tiene tareas cargadas, arranca con las del mes anterior.${tm.origen !== 'cargadas' ? ' <b>Este mes todavía no las cargaste: se están usando ' + (tm.origen === 'base' ? 'las de octubre de las planillas' : 'las del mes anterior') + '.</b>' : ''}</p>
      <div class="filtros"><button class="chip" data-accion="tmes-cual" data-c="actual" aria-pressed="${E.tmesCual !== 'siguiente'}">${esc(mesTxt(tm.mes))}</button><button class="chip" data-accion="tmes-cual" data-c="siguiente" aria-pressed="${E.tmesCual === 'siguiente'}">${esc(mesTxt(tm.siguiente.mes))}</button></div>
      ${editor}
      ${E.tmesCual === 'siguiente' ? '' : `<h3 class="sub-coord">Cómo van</h3>${tabla}`}</section>`;
  }

  // Los que pagaron y no figura que vinieron: por qué no se liquidan y qué contestó recepción
  const ESTADO_VIENE = { sin_preguntar: ['gris', 'Todavía no se le preguntó a recepción'], preguntado: ['amarillo', 'Preguntado a recepción: falta que conteste'], viene: ['verde', 'Recepción confirmó que viene: se liquida'], no_viene: ['rojo', 'No viene: no se liquida (recepción le escribió)'] };
  function noLiquidados(filas) {
    const con = filas.filter(x => (x.l.sin_venir_lista || []).length);
    if (!con.length) return '';
    return `<h3 class="sub-coord">❓ Por qué no se liquidaron</h3>
      <p class="intro-grupo">Pagaron pero en MOVE no figura ninguna asistencia ese mes (ni QR ni lista de la clase). A recepción de la sede del profe le llega la tarea "¿Está viniendo?" con el motivo: si confirma que viene, le pide que escanee el QR y ese mes se liquida; si no viene, le escribe y no se liquida. Del mes anterior se pregunta enseguida; del mes en curso, desde el día 20.</p>
      ${con.map(({ p, l }) => { const c = {}; l.sin_venir_lista.forEach(s => { c[s.respuesta] = (c[s.respuesta] || 0) + 1; });
        return `<details class="no-liq"><summary><b>${esc(p.profe)}</b>: ${l.sin_venir_lista.length} sin asistencia · ${Object.keys(ESTADO_VIENE).filter(k => c[k]).map(k => `<span class="${ESTADO_VIENE[k][0]}">${c[k]} ${{ sin_preguntar: 'sin preguntar', preguntado: 'esperando', viene: 'vienen', no_viene: 'no vienen' }[k]}</span>`).join(' · ')}</summary>
          <ul>${l.sin_venir_lista.map(s => `<li><span>${esc(s.nombre)}</span> <small class="${ESTADO_VIENE[s.respuesta][0]}">${esc(ESTADO_VIENE[s.respuesta][1])}</small></li>`).join('')}</ul></details>`; }).join('')}`;
  }

  function tablaComisiones() {
    const D = E.planes;
    if (!D.ve_liq) return '';
    const eq = (D.equipo || []).filter(p => (p.liq || []).length);
    if (!eq.length) return '<section class="grupo"><h2>💰 Comisión por renovaciones</h2><div class="vacio">Todavía no hay datos: la PC los calcula todas las mañanas.</div></section>';
    const meses = [];
    eq.forEach(p => p.liq.forEach(l => { if (meses.indexOf(l.mes) < 0) meses.push(l.mes); }));
    meses.sort().reverse();
    const mes = E.liqMes && meses.indexOf(E.liqMes) >= 0 ? E.liqMes : meses[0];
    const filas = eq.map(p => ({ p, l: p.liq.find(x => x.mes === mes) })).filter(x => x.l);
    const total = filas.reduce((t, x) => t + (x.l.comision || 0), 0);
    return `<section class="grupo"><h2>💰 Comisión por renovaciones</h2>
      <p class="intro-grupo">Suman los socios que renuevan la membresía y los liberados, <b>vengan o no ese mes</b> (muchas veces vienen y no escanean el QR). Un plan de 3 meses suma uno en cada mes. Los nuevos y los online no suman a la comisión. El nivel sale de los "activos del mes" (nuevos + los que suman) contra las metas de la planilla, según las horas por semana de cada uno. Lo ve solo coordinación con rol admin.</p>
      <div class="filtros">${meses.map(m => `<button class="chip" data-accion="liq-mes" data-m="${m}" aria-pressed="${m === mes}">${esc(nombreMes(m + '-01'))}</button>`).join('')}</div>
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Profe</th><th title="Renovaron la membresía ese mes">Renovaciones</th><th title="Liberados ese mes">Liberados</th><th title="Hoy no se usa: la asistencia no descuenta">No vinieron</th><th>Nuevos</th><th>Activos del mes</th><th>Metas</th><th>Nivel</th><th>Por socio</th><th>Comisión</th><th title="Lo que calculó la planilla, para comparar">Planilla</th></tr></thead><tbody>
      ${filas.map(({ p, l }) => `<tr><td>${esc(p.profe)}</td><td class="num"><b>${l.renovaciones}</b></td><td class="num">${l.liberados}</td><td class="num ${l.sin_venir >= 10 ? 'amarillo' : ''}">${l.sin_venir || 0}${l.confirmados ? `<small> (${l.confirmados} sí vienen)</small>` : ''}</td><td class="num">${l.nuevos}</td><td class="num">${l.activos_mes}</td>
        <td class="num"><small>${l.metas ? l.metas.slice(1).join(' / ') : '—'}</small></td><td>${esc(l.nivel_txt || '—')}${l.parcial && l.faltan_siguiente ? `<small> · le faltan ${l.faltan_siguiente}</small>` : ''}</td>
        <td class="num">${plata0(l.valor_socio)}</td><td class="num"><b>${plata0(l.comision)}</b></td><td class="num ${l.comision_planilla != null && l.comision != null && Math.abs(l.comision_planilla - l.comision) > 1000 ? 'amarillo' : ''}">${plata0(l.comision_planilla)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td><b>Total</b></td><td colspan="8"></td><td class="num"><b>${plata0(total)}</b></td><td></td></tr></tfoot></table></div>
      ${noLiquidados(filas)}
      <p class="aclara">${filas[0].l.parcial ? `Mes en curso: datos de MOVE hasta el ${esc(ddmm(filas[0].l.datos_hasta))}; el nivel todavía puede subir. ` : ''}"No vinieron" en amarillo cuando son 10 o más: conviene revisar si esos socios entrenan sin que quede registrado (sin QR ni lista de la clase). La planilla en amarillo cuando da distinto: algunas planillas multiplican por otras filas (en noviembre, por las bajas). Las kinesiólogas no tienen planilla: se cuentan sus renovaciones pero no hay metas.</p></section>`;
  }

  async function marcarTareaMes(id, hecha) {
    const M = E.planes && E.planes.mio;
    if (!M || !M.tareas_mes) return;
    const t = M.tareas_mes.lista.find(x => x.id === id);
    const campo = [...app.querySelectorAll('[data-tmes-nota]')].find(x => x.dataset.tmesNota === id);
    const nota = campo ? campo.value.trim() : (t ? t.nota : '');
    const marcar = hecha == null ? !!(t && t.hecha) : hecha;
    try {
      M.tareas_mes = await cliente.llamar('profe_tarea_mes_marcar', { tarea_id: id, hecha: marcar, nota });
      render();
      const T = M.tareas_mes;
      aviso(hecha == null ? '📝 Nota guardada.' : marcar ? (T.hechas === T.total ? '🎉 ¡Completaste las tareas del mes!' : `✅ Bien: llevás ${T.hechas} de ${T.total}.`) : '↩️ Desmarcada.');
    } catch (e) { aviso(PulsoApi.mensaje(e.codigo || e.message), true); render(); }
  }

  // ---------- Resumen de coordinación: Estado del Gym con las Analíticas de MOVE (Emanuel, 13/11/2026) ----------
  // Lo mismo que "Estado del Gym" de MOVE Dashboard (semáforo de deserción, meta de ventas, campana de Gauss, estacionalidad,
  // 2025 contra 2026) pero con los cierres mensuales de MOVE en vez de las planillas.
  const MES_CORTO = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const mesTxt = m => MES_CORTO[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(2, 4);
  const num1 = v => (v == null ? '—' : String(Math.round(v * 10) / 10).replace('.', ','));
  const semaforo = d => (d == null ? ['gris', 'Sin datos'] : d < 15 ? ['verde', 'Bajo control'] : d < 25 ? ['amarillo', 'Moderada'] : ['rojo', 'Crítica']);
  const mediana = xs => { const a = xs.filter(v => v != null).sort((x, y) => x - y); return a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null; };

  // Un mes es "a revisar" si la deserción de la sede se despega mucho de lo habitual (por ejemplo, octubre 2026)
  function mesesRaros(sedes) {
    const raros = {};
    sedes.forEach(s => {
      const vals = Object.keys(s.datos).filter(m => s.datos[m].activos >= 20).map(m => s.datos[m].desercion);
      const med = mediana(vals);
      Object.keys(s.datos).forEach(m => { const d = s.datos[m].desercion; if (med && d != null && d > med * 1.8 && d > 30) (raros[m] = raros[m] || []).push(s.nombre + ' ' + num1(d) + '%'); });
    });
    return raros;
  }

  function svgBarras(serie, opciones) {
    const o = Object.assign({ alto: 150, ancho: 640, unidad: '', linea: null }, opciones || {});
    const max = Math.max(1, ...serie.map(x => x.v || 0), o.linea || 0);
    const n = serie.length, an = o.ancho / n;
    const y = v => o.alto - 18 - (v / max) * (o.alto - 34);
    return `<svg class="grafico" viewBox="0 0 ${o.ancho} ${o.alto}" role="img" aria-label="${esc(o.titulo || '')}">
      ${serie.map((x, i) => x.v == null ? '' : `<rect x="${i * an + an * 0.15}" y="${y(x.v)}" width="${an * 0.7}" height="${o.alto - 18 - y(x.v)}" rx="3" class="barra-${x.c || 'azul'}"><title>${esc(x.l)}: ${num1(x.v)}${o.unidad}</title></rect>
        <text x="${i * an + an / 2}" y="${y(x.v) - 3}" text-anchor="middle" class="graf-valor">${num1(x.v)}</text>`).join('')}
      ${serie.map((x, i) => `<text x="${i * an + an / 2}" y="${o.alto - 4}" text-anchor="middle" class="graf-eje">${esc(x.l)}</text>`).join('')}
      ${o.linea != null ? `<line x1="0" x2="${o.ancho}" y1="${y(o.linea)}" y2="${y(o.linea)}" class="graf-media"/><text x="${o.ancho - 2}" y="${y(o.linea) - 3}" text-anchor="end" class="graf-eje">${o.textoLinea ? esc(o.textoLinea) : 'media ' + num1(o.linea) + o.unidad}</text>` : ''}</svg>`;
  }

  function svgLineas(etiquetas, series, unidad) {
    const W = 640, H = 170;
    const vals = series.flatMap(s => s.v.filter(v => v != null));
    const max = Math.max(1, ...vals);
    const x = i => 20 + i * (W - 40) / Math.max(1, etiquetas.length - 1);
    const y = v => H - 22 - (v / max) * (H - 40);
    return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img">
      ${series.map(s => { const pts = s.v.map((v, i) => (v == null ? null : x(i) + ',' + y(v))); const tramos = []; let t = [];
        pts.forEach(p => { if (p) t.push(p); else if (t.length) { tramos.push(t); t = []; } }); if (t.length) tramos.push(t);
        return tramos.map(tr => `<polyline points="${tr.join(' ')}" class="linea-${s.c}"/>`).join('') + s.v.map((v, i) => v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="3" class="punto-${s.c}"><title>${esc(s.n)} ${esc(etiquetas[i])}: ${num1(v)}${unidad}</title></circle>`).join(''); }).join('')}
      ${etiquetas.map((l, i) => `<text x="${x(i)}" y="${H - 5}" text-anchor="middle" class="graf-eje">${esc(l)}</text>`).join('')}
      </svg><div class="leyenda">${series.map(s => `<span><i class="punto-${s.c}"></i>${esc(s.n)}</span>`).join('')}</div>`;
  }

  // Campana de Gauss: cada profe en su z-score de deserción del mes (como en MOVE Dashboard)
  function svgGauss(filas) {
    const vals = filas.map(f => f.v);
    const m = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - m) * (b - m), 0) / vals.length) || 1;
    const W = 640, H = 190, x = z => W / 2 + z * (W - 40) / 6.4, y = d => H - 30 - d * (H - 60);
    const dens = z => Math.exp(-z * z / 2);
    let curva = '', nucleo = '';
    for (let z = -3.2; z <= 3.21; z += 0.1) { curva += x(z) + ',' + y(dens(z)) + ' '; if (Math.abs(z) <= 1.0001) nucleo += x(z) + ',' + y(dens(z)) + ' '; }
    const pts = filas.map(f => Object.assign({}, f, { z: (f.v - m) / sd }));
    return { m, sd, pts, svg: `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Campana de Gauss de la deserción">
      <polygon points="${x(-1)},${y(0)} ${nucleo} ${x(1)},${y(0)}" class="gauss-nucleo"/>
      <polyline points="${curva}" class="gauss-curva"/>
      ${[-2, -1, 0, 1, 2].map(z => `<text x="${x(z)}" y="${H - 12}" text-anchor="middle" class="graf-eje">${z === 0 ? 'media ' + num1(m) + '%' : (z > 0 ? '+' : '') + z + 'σ'}</text>`).join('')}
      ${pts.map((p, i) => { const zz = Math.max(-3.1, Math.min(3.1, p.z)); const fuera = Math.abs(p.z) >= 1.5; const c = !fuera ? 'gris' : p.z > 0 ? 'rojo' : 'verde';
        return `<circle cx="${x(zz)}" cy="${y(dens(zz))}" r="${fuera ? 8 : 6}" class="gauss-punto-${c}"><title>${esc(p.n)}: ${num1(p.v)}% (z=${p.z >= 0 ? '+' : ''}${num1(p.z)})</title></circle>
          <text x="${x(zz)}" y="${y(dens(zz)) - 11 - (i % 2) * 10}" text-anchor="middle" class="graf-valor">${esc(p.n.split(' ')[0])}</text>`; }).join('')}</svg>` };
  }

  function vistaResumenProfes() {
    const D = E.estado;
    if (!D) return '<div class="cargando">Cargando el estado del gym…</div>';
    const sedes = D.filas.filter(f => f.tipo === 'sede');
    const profes = D.filas.filter(f => f.tipo !== 'sede');
    if (!sedes.length) return '<div class="vacio">Todavía no hay datos de MOVE cargados: la PC los sube todas las mañanas.</div>';
    const todosMeses = Object.keys(sedes[0].datos).sort();
    const mesHoy = D.hoy.slice(0, 7);
    const mes = E.estadoMes && todosMeses.indexOf(E.estadoMes) >= 0 ? E.estadoMes : mesHoy;
    const raros = mesesRaros(sedes);
    const prev = m => { const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
    const haceUnAnio = m => (Number(m.slice(0, 4)) - 1) + m.slice(4);
    const chips = todosMeses.slice(-8).map(m => `<button class="chip" data-accion="estado-mes" data-m="${m}" aria-pressed="${m === mes}">${esc(mesTxt(m))}${raros[m] ? ' ⚠️' : ''}</button>`).join('');
    const enCurso = mes === mesHoy;
    const diasMes = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
    const restan = enCurso ? Math.max(0, diasMes - Number(D.hoy.slice(8, 10))) : 0;

    // Tentativa del mes en curso (Emanuel, 19/11/2026): solo sobre los socios ya decididos, con "falta cerrar el mes"
    const tent = d => enCurso && d && d.real && d.real.en_curso && d.real.tentativa != null;
    const tarjetaProfe = p => {
      const d = p.datos[mes] || {}, dp = p.datos[prev(mes)] || {}, d25 = p.datos[haceUnAnio(mes)] || {};
      const [col, txt] = semaforo(d.desercion);
      const ytd = Object.keys(p.datos).filter(m => m.slice(0, 4) === mes.slice(0, 4) && m <= mes && !raros[m] && p.datos[m].desercion != null && p.datos[m].activos >= 5).map(m => p.datos[m].desercion);
      const prom = ytd.length ? ytd.reduce((a, b) => a + b, 0) / ytd.length : null;
      const dif = d.desercion != null && dp.desercion != null ? d.desercion - dp.desercion : null;
      const vs25 = d25.altas && !enCurso ? Math.round((d.altas - d25.altas) / d25.altas * 100) : null;   // el mes en curso todavía no se compara
      return `<div class="estado-card"><div class="estado-cab"><span class="estado-punto ${col}"></span><div><b>${esc(p.nombre.split(' ')[0])}</b>${p.tipo === 'kine' ? ' <small>kine</small>' : ''}
          <span class="${col}">${txt} · ${num1(d.desercion)}% ${tent(d) ? 'tentativa' : 'deserción'} ${esc(MES_CORTO[Number(mes.slice(5, 7)) - 1])}</span></div></div>
        <div class="estado-chips"><div><strong>${d.activos ?? '—'}</strong><span>activos</span></div><div><strong class="verde">${d.altas ?? '—'}</strong><span>altas</span></div><div><strong class="amarillo">${prom != null ? Math.round(prom) + '%' : '—'}</strong><span>prom. año</span></div>
          ${dif != null && Math.abs(dif) >= 0.5 ? `<div><strong class="${dif > 0 ? 'rojo' : 'verde'}">${dif > 0 ? '↑' : '↓'} ${num1(Math.abs(dif))}%</strong><span>vs ${esc(MES_CORTO[Number(prev(mes).slice(5, 7)) - 1])}</span></div>` : ''}</div>
        ${vs25 != null ? `<div class="estado-vs">vs ${esc(haceUnAnio(mes).slice(0, 4))}: <b class="${vs25 >= 0 ? 'verde' : 'rojo'}">${d.altas - d25.altas >= 0 ? '+' : ''}${d.altas - d25.altas} altas (${vs25 >= 0 ? '+' : ''}${vs25}%)</b></div>` : ''}
        ${tent(d) ? `<div class="estado-vs">⏳ Falta cerrar el mes: ${d.real.no_renovaron} de ${d.real.decididos} decididos no renovaron · quedan ${d.real.en_plazo + d.real.por_vencer} por decidir</div>` : ''}
        ${d.real && d.real.desercion != null && !tent(d) ? `<div class="estado-vs">No renovaron a la semana (caja): ${num1(d.real.desercion)}% · ${d.real.reactivados || 0} volvieron después</div>` : ''}
        ${d.desercion_move != null && Math.abs(d.desercion_move - (d.desercion || 0)) >= 1 ? `<div class="estado-vs">Según MOVE: ${num1(d.desercion_move)}%</div>` : ''}
        ${d.reeval != null ? `<div class="estado-vs">Reevaluó al ${num1(d.reeval)}% · perfil ${num1(d.perfil)}% · objetivo ${num1(d.objetivo)}%</div>` : ''}</div>`;
    };

    const metaSede = s => {
      const d = s.datos[mes] || {};
      const cerrados = Object.keys(s.datos).filter(m => m.slice(0, 4) === mes.slice(0, 4) && m < mes && (s.datos[m].altas || 0) > 0);
      if (!cerrados.length) return '';
      const prom = Math.round(cerrados.reduce((a, m) => a + s.datos[m].altas, 0) / cerrados.length);
      const mejor = cerrados.reduce((a, m) => (s.datos[m].altas > s.datos[a].altas ? m : a), cerrados[0]);
      const mv = s.datos[mejor].altas, act = d.altas || 0;
      const r = d.real || null;
      // Las listas se despliegan tocando el número (Emanuel, 19/11/2026): quiénes son, con su profe y el dato que importa
      const lista = (tipo, titulo, extra) => {
        const xs = (r && r.lista && r.lista[tipo]) || [];
        if (!xs.length) return '';
        return `<details class="lista-estado"><summary>${titulo} (${xs.length})</summary><ul>${xs.map(x => `<li><b>${linkSocio(x[0], x[1], 'routines')}</b> <small>N° ${esc(x[0])} · ${esc(x[2])}${extra(x[3]) ? ' · ' + esc(extra(x[3])) : ''}</small></li>`).join('')}</ul></details>`;
      };
      const fechaCorta = v => (v ? ddmm(String(v)) : '');
      const listas = r ? lista('pendientes', '⏳ Faltan renovar', v => (v ? 'vence ' + fechaCorta(v) : '')) + lista('bajas', '🚪 Bajas', v => (v ? 'venció ' + fechaCorta(v) : ''))
        + lista('atrasados', '💸 Pagaron atrasados', v => v + ' días tarde') + lista('reactivados', '🔁 Volvieron después de la semana (baja + reactivación)', v => v + ' días después') + lista('nuevos', '🆕 Nuevos', () => '') + lista('sin_venir', '😴 Activos que no vinieron', v => (v ? 'última visita ' + fechaCorta(v) : 'sin visitas')) : '';
      const atraso = r && r.pagos_renov ? `<p class="aclara">💸 <b>Pagan atrasados:</b> ${r.atrasados} de ${r.pagos_renov} renovaciones pagas (${num1(r.pct_atrasados)}%)${r.dias_prom != null ? `, ${num1(r.dias_prom)} días de atraso en promedio` : ''} · hasta 7 días: ${r.atraso_hasta_7} · 8 a 15: ${r.atraso_8_15} · más de 15: ${r.atraso_16}. Se cuenta desde el vencimiento, con 2 días de margen. Pagar tarde no es baja: la membresía se renueva desde el vencimiento, pero la plata entra después.</p>` : '';
      const uso = r && r.uso_socios ? `<p class="aclara">🏋️ <b>Uso del gimnasio${enCurso ? ' (hasta hoy)' : ''}:</b> ${num1(r.uso_prom)} visitas por socio activo (${r.uso_visitas} visitas de ${r.uso_socios} socios) · sin venir: ${r.uso_0} · 1 a 4: ${r.uso_1_4} · 5 a 8: ${r.uso_5_8} · 9 a 12: ${r.uso_9_12} · 13 o más: ${r.uso_13}. Cuenta las asistencias por QR y las que marca el profe con el presente.</p>` : '';
      if (!enCurso) return `<div class="meta-sede"><b>Ventas · ${esc(mesTxt(mes))}</b><div class="estado-chips"><div><strong>${act}</strong><span>altas del mes</span></div><div><strong class="${act >= prom ? 'verde' : 'rojo'}">${act - prom >= 0 ? '+' : ''}${act - prom}</strong><span>vs promedio (${prom})</span></div><div><strong>${mv}</strong><span>mejor mes (${esc(mesTxt(mejor))})</span></div></div>${r ? `<p>Vencían <b>${r.a_liquidar}</b> socios: no renovaron a la semana <b>${r.bajas_7 != null ? r.bajas_7 : r.bajas}</b> (deserción ${num1(r.desercion)}%); de esos volvieron después <b>${r.reactivados || 0}</b> y no volvieron <b>${r.bajas}</b> (deserción neta ${num1(r.desercion_neta != null ? r.desercion_neta : r.desercion)}%). Entraron <b>${r.nuevos}</b> nuevos.</p>` : ''}${atraso}${uso}${listas}</div>`;
      // A liquidar = los que tenían que renovar este mes (renovaron + bajas + los que vencen y todavía no renovaron); liquidados = los que
      // renovaron. Los nuevos no entran: no se les dio tiempo de irse (Emanuel, 19/11/2026). Sin dato real, el viejo techo de activos.
      const techo = r ? r.a_liquidar : (d.activos || 0), hechos = r ? r.liquidados : act;
      const falta = r ? r.pendientes : Math.max(0, techo - act), pct = techo ? Math.round(hechos / techo * 100) : 0;
      const frase = r ? `Este mes vencían <b>${techo}</b> socios: ya renovaron <b>${hechos}</b>, se dieron de baja <b>${r.bajas}</b> y faltan <b class="amarillo">${falta}</b>. Pagaron después de la semana (cuentan como baja del mes y después volvieron): <b>${r.reactivados || 0}</b>. Además entraron <b>${r.nuevos}</b> socios nuevos (altas del mes: ${act}; mejor mes ${esc(mesTxt(mejor))}: ${mv}).`
        : techo >= mv ? `Si renuevan los <b>${techo}</b> activos sería <b class="verde">récord</b> (supera a ${esc(mesTxt(mejor))}: ${mv}).`
        : techo >= prom ? `Si renuevan los <b>${techo}</b> se supera el promedio (${prom}), pero no alcanza el récord de ${esc(mesTxt(mejor))} (${mv}).`
        : `Aun renovando los <b>${techo}</b> queda por debajo del promedio (${prom}): hacen falta <b class="amarillo">${prom - techo} altas nuevas</b> además de las renovaciones.`;
      const tentativa = r && r.en_curso && r.tentativa != null ? (() => {
        const falta2 = r.en_plazo + r.por_vencer, [col] = semaforo(r.tentativa);
        return `<div class="tentativa"><b>📉 Tentativa de baja del mes · falta cerrar el mes</b>
          <div class="estado-chips"><div><strong class="${col}">${num1(r.tentativa)}%</strong><span>hasta hoy · ${r.no_renovaron} de ${r.decididos}</span></div><div><strong class="amarillo">${falta2}</strong><span>por decidir</span></div><div><strong>${num1(r.piso)}%</strong><span>mínimo asegurado</span></div></div>
          <p class="aclara">De los <b>${r.vencen_mes}</b> socios que vencen este mes ya se decidieron <b>${r.decididos}</b>: renovaron <b>${r.renovaron_dec}</b> y <b>${r.no_renovaron}</b> pasaron la semana sin renovar. Faltan <b>${falta2}</b> (${r.en_plazo} vencidos hace menos de 7 días y ${r.por_vencer} que todavía no vencen). Si los que faltan se comportan como hasta ahora, el mes cerraría cerca del <b>${num1(r.tentativa)}%</b>; aunque renovaran todos, no baja del <b>${num1(r.piso)}%</b>. El semáforo mira solo lo ya decidido.</p>${lista('no_renovaron', '🚪 Pasaron la semana sin renovar', v => (v ? 'venció ' + fechaCorta(v) : ''))}</div>`;
      })() : '';
      return `<div class="meta-sede">${tentativa}<b>🎯 Renovaciones del mes · ${esc(mesTxt(mes))}</b>
        <div class="estado-chips"><div><strong>${techo}</strong><span>socios a liquidar</span></div><div><strong class="${pct >= 80 ? 'verde' : pct >= 50 ? 'amarillo' : 'rojo'}">${hechos}</strong><span>liquidados · ${pct}%</span></div>
          <div><strong class="amarillo">${falta || '✓'}</strong><span>faltan · ${restan} días</span></div><div><strong>${mv}</strong><span>mejor mes de altas · prom ${prom}</span></div></div>
        <p>${frase}${restan && falta ? ` Para que no quede nadie sin renovar hacen falta <b>${num1(falta / restan)} por día</b>.` : ''}</p>${atraso}${uso}${listas}</div>`;
    };

    // Gauss y homogeneidad: profes (no kines) con datos ese mes
    const conDato = profes.filter(p => p.tipo === 'profe' && p.datos[mes] && p.datos[mes].desercion != null && p.datos[mes].activos >= 10).map(p => ({ n: p.nombre, v: p.datos[mes].desercion }));
    const G = conDato.length >= 3 ? svgGauss(conDato) : null;
    const cv = G ? Math.round(G.sd / (G.m || 1) * 100) : null;
    const outs = G ? G.pts.filter(p => Math.abs(p.z) >= 1.5) : [];

    // Estacionalidad: deserción por mes del año (promedio de los años con datos, sin meses a revisar) contra la media
    const estac = sedes.map(s => {
      const porMes = {};
      Object.keys(s.datos).filter(m => !raros[m] && s.datos[m].activos >= 50 && s.datos[m].desercion != null && s.datos[m].tipo === 'cierre').forEach(m => { (porMes[m.slice(5, 7)] = porMes[m.slice(5, 7)] || []).push(s.datos[m].desercion); });
      const prom = Object.keys(porMes).map(k => ({ k, v: porMes[k].reduce((a, b) => a + b, 0) / porMes[k].length }));
      const media = prom.length ? prom.reduce((a, b) => a + b.v, 0) / prom.length : null;
      return { s, media, prom };
    });
    const proxMes = String(Number(D.hoy.slice(5, 7)) % 12 + 1).padStart(2, '0');

    const anios = [...new Set(todosMeses.map(m => m.slice(0, 4)))];
    return `<h1 class="titulo">Resumen <span>·</span> estado del gym</h1>
      <p class="bajada">Activos y altas, de los cierres mensuales de MOVE. Deserción (semáforo y ranking): socios que no renovaron y no volvieron, sobre los que vencían en el mes. "A la semana (caja)": los que no renovaron a los 7 días de su vencimiento, aunque después vuelvan, porque esa plata no entró. No cuentan los nuevos ni los que están de vacaciones. Datos al ${esc(ddmm(sedes[0].cargada))}. El mes en curso se actualiza cada mañana; cada mes queda fijo el último día del mes siguiente (hasta ahí es provisorio).</p>
      <div class="filtros">${chips}</div>
      ${raros[mes] ? `<div class="aviso-mes urgente">⚠️ <b>Dato a revisar:</b> en ${esc(mesTxt(mes))} MOVE da una deserción que se despega mucho de lo habitual (${esc(raros[mes].join(' · '))}). Puede ser un problema del cálculo de MOVE ese mes: conviene consultarlo con Teo antes de sacar conclusiones. Este mes no entra en los promedios ni en la estacionalidad.</div>` : ''}
      ${sedes.map(s => `<section class="grupo estado-sede"><h2>📍 ${esc(s.nombre)}</h2>${metaSede(s)}
        <div class="estado-lista">${profes.filter(p => p.sede === s.sede).map(tarjetaProfe).join('') || '<div class="vacio">Sin profes.</div>'}</div></section>`).join('')}
      ${G ? `<section class="grupo"><h2>🔔 Campana de Gauss · deserción de ${esc(mesTxt(mes))}</h2>
        <p class="intro-grupo">Cada profe ubicado según cuánto se aparta de la media del equipo. La zona sombreada es lo típico (±1σ); más allá de ±1,5σ se considera fuera de lo común.</p>${G.svg}
        <p>${outs.length ? outs.map(p => `<b class="${p.z > 0 ? 'rojo' : 'verde'}">${esc(p.n.split(' ')[0])}</b> ${p.z > 0 ? 'a acompañar (deserción alta)' : 'como referente (deserción baja)'}`).join(' · ') : `Equipo parejo: nadie se aparta más de 1,5σ de la media (${num1(G.m)}%).`}
          Homogeneidad entre profes: <b class="${cv < 15 ? 'verde' : cv < 30 ? 'amarillo' : 'rojo'}">${cv}% de variación</b> (${cv < 15 ? 'muy parejo' : cv < 30 ? 'variación moderada' : 'mucha dispersión entre profes'}).</p></section>` : ''}
      <section class="grupo"><h2>📅 Estacionalidad · meses de riesgo</h2>
        <p class="intro-grupo">Deserción promedio de cada mes del año (con los años que tiene MOVE, sin los meses a revisar), contra la media de la sede. En rojo, los meses 20% o más por encima: ahí conviene adelantar reevaluaciones y contacto.</p>
        ${estac.filter(e => e.media).map(e => { const serie = MES_CORTO.map((l, i) => { const k = String(i + 1).padStart(2, '0'); const x = e.prom.find(p => p.k === k); return { l, v: x ? x.v : null, c: !x ? 'gris' : x.v >= e.media * 1.2 ? 'rojo' : x.v >= e.media ? 'amarillo' : 'verde' }; });
          const px = e.prom.find(p => p.k === proxMes);
          return `<h3 class="sub-coord">${esc(e.s.nombre)}</h3>${svgBarras(serie, { unidad: '%', linea: e.media, titulo: 'Estacionalidad ' + e.s.nombre })}
            <p class="aclara">${px && px.v >= e.media * 1.2 ? `<b class="rojo">Atención: el mes que viene (${esc(MES_CORTO[Number(proxMes) - 1])}) suele tener más bajas (${num1(px.v)}% contra ${num1(e.media)}% de media).</b> Conviene trabajar a los socios en riesgo este mes.` : `El mes que viene (${esc(MES_CORTO[Number(proxMes) - 1])}) no figura entre los de más bajas.`}</p>`; }).join('')}</section>
      <section class="grupo"><h2>📈 Deserción mes a mes · ${anios.join(' contra ')}</h2>
        ${sedes.map(s => `<h3 class="sub-coord">${esc(s.nombre)}</h3>${svgLineas(MES_CORTO, anios.map((a, i) => ({ n: a, c: ['gris', 'rojo', 'azul'][i % 3], v: MES_CORTO.map((_, k) => { const m = a + '-' + String(k + 1).padStart(2, '0'); const d = s.datos[m]; return d && d.activos >= 20 && !raros[m] ? d.desercion : null; }) })), '%')}`).join('')}
        <p class="aclara">Los puntos que faltan son meses sin datos en MOVE (empezó a usarse a mediados de 2025; Bariloche, en 2026) o marcados como a revisar.</p></section>
      <section class="grupo"><h2>🧾 Altas por mes (nuevos + renovaciones)</h2>
        ${sedes.map(s => `<h3 class="sub-coord">${esc(s.nombre)}</h3>${svgBarras(todosMeses.filter(m => (s.datos[m].altas || 0) > 0).slice(-12).map(m => ({ l: mesTxt(m), v: s.datos[m].altas, c: m === mesHoy ? 'amarillo' : 'azul' })), {})}`).join('')}</section>`;
  }

  function vistaProfes() {
    if (!E.planes) return '<div class="cargando">Cargando los profes…</div>';
    if (E.agendaVer && E.planes.agenda) return vistaAgendaEquipo();
    if (E.tmesVer && E.planes.tareas_mes) return `<button class="chip" data-accion="tmes-cerrar">← Volver a los profes</button><h1 class="titulo">Tareas del mes${E.planes.ve_liq ? ' y comisiones' : ''}</h1>${vistaTareasMesCoord()}${tablaComisiones()}`;
    const eq = E.planes.equipo || [];
    const selector = (tiene('admin') || E.planes.ve_todas) ? `<div class="filtros">${Object.keys(SEDES).map(k => `<button class="chip" data-accion="planes-sede" data-s="${k}" aria-pressed="${E.sedeElegida === k}">${SEDES[k]}</button>`).join('')}</div>` : '';
    if (E.profeVer) {
      const p = eq.find(x => x.profe === E.profeVer);
      if (p) {
        let i = 0;
        return `<button class="chip" data-accion="profe-volver">← Todos los profes</button>
          <h1 class="titulo">${esc(p.profe)}</h1><div class="persona">${cifrasPlanes(p.resumen)}</div>
          ${p.coord && p.coord.horario ? `<p class="bajada">🕒 ${esc(p.coord.horario)} · ${p.coord.horas_semana} h por semana</p>` : ''}
          ${coordDeProfe(p.coord)}
          <section class="grupo"><h2>Lo de hoy <span class="cuenta">${p.hoy.length}</span></h2>${p.hoy.length ? p.hoy.map(t => tarjetaPlan(t, i++, false)).join('') : '<div class="vacio">Nada para hoy.</div>'}</section>
          ${p.auditoria ? `<div class="personas">${puntajeAuditoria(p.auditoria, 'Auditoría')}</div>${(p.auditoria.dejadas || []).length ? `<section class="grupo"><h2>🤚 Prefirió dejarlo así <span class="cuenta">${p.auditoria.cuantos.dejadas}</span></h2><p class="intro-grupo">Lo que la auditoría marcó y el profe decidió no cambiar, con su motivo.</p>${p.auditoria.dejadas.map(h => tarjetaHallazgo(h, i++, false)).join('')}</section>` : ''}${p.auditoria.pendientes.length ? `<section class="grupo"><h2>🧾 Para corregir <span class="cuenta">${p.auditoria.cuantos.pendientes}</span></h2>${p.auditoria.pendientes.map(h => tarjetaHallazgo(h, i++, false)).join('')}</section>` : ''}` : ''}
          ${p.revisiones && p.revisiones.lista.length ? `<section class="grupo"><h2>🔎 Planes renovados (30 días) <span class="cuenta">${p.revisiones.lista.length}</span></h2>${p.revisiones.lista.map(r => tarjetaRevision(r, i++, false)).join('')}</section>` : ''}`;
      }
    }
    return `<h1 class="titulo">Profes <span>·</span> planes al día</h1>
      <p class="bajada">Lo que cada profe y cada kinesiólogo tiene que renovar hoy, lo atrasado y lo que lleva hecho en el mes.</p>
      ${selector}
      ${E.planes.agenda ? preguntaFeriado(E.planes.agenda) : ''}
      ${PDS.bloqueCoord(E.planes.pendientes_socio_atrasados)}
      ${avisoOtraSede()}${tablaEquipo(eq)}
      ${bloqueProfes()}
      ${eq.length ? `<div class="personas">${eq.map(p => `<div class="persona"><b>${esc(p.profe)}</b><span class="turno">${p.con_usuario ? 'Con usuario' : 'Todavía sin usuario en PulsoMOVE'}</span>${cifrasPlanes(p.resumen)}${p.auditoria && p.auditoria.puntaje != null ? `<span class="uso-hoy aud-linea ${(NIVEL_AUD[p.auditoria.nivel] || [''])[0]}">🧾 Auditoría: <b>${p.auditoria.puntaje}</b> ${esc((NIVEL_AUD[p.auditoria.nivel] || ['', ''])[1])}${p.auditoria.cambio_semana ? ` (${p.auditoria.cambio_semana > 0 ? '▲' : '▼'} ${Math.abs(p.auditoria.cambio_semana)})` : ''} · ${p.auditoria.cuantos.pendientes} para corregir${p.auditoria.cuantos.no_corregidos ? ` · ${p.auditoria.cuantos.no_corregidos} dijo que corrigió y sigue` : ''}${p.auditoria.cuantos.dejadas ? ` · ${p.auditoria.cuantos.dejadas} dejó así` : ''}</span>` : ''}${p.dias ? `<span class="uso-hoy">Días completos este mes: ${p.dias.completos} (en menos de 1 hora: ${p.dias.en_una_hora})${p.revisiones && p.revisiones.resumen.minutos_mediana != null ? ` · arma un plan en ~${p.revisiones.resumen.minutos_mediana} min` : ''}${p.resumen.en_papel ? ` · en papel: ${p.resumen.en_papel}` : ''}</span>` : ''}${p.revisiones ? `<span class="uso-hoy">Planes renovados (30 días): ${p.revisiones.resumen.revisados} · en 30-80%: ${p.revisiones.resumen.en_rango} · casi todo cambiado: ${p.revisiones.resumen.casi_todo}${p.revisiones.resumen.con_saltos ? ` · con saltos: ${p.revisiones.resumen.con_saltos} (${p.revisiones.resumen.saltos_sin_responder} sin responder, ${p.revisiones.resumen.corregir} a corregir)` : ''}</span>` : ''}
${p.tareas_mes ? `<span class="uso-hoy">📋 Tareas del mes: ${p.tareas_mes.hechas}/${p.tareas_mes.total}</span>` : ''}${p.ausente ? `<span class="uso-hoy amarillo">🏖️ De ${esc(p.ausente.tipo)} hasta el ${esc(ddmm(p.ausente.hasta))}${p.ausente.cubren.length ? ' · lo cubre ' + esc([...new Set(p.ausente.cubren.map(c => nombreCorto(c.profe)))].join(' y ')) : ' · sin reemplazo'}</span>` : ''}${p.cubrio_mes ? `<span class="uso-hoy">🔁 Este mes hizo ${p.cubrio_mes} ${p.cubrio_mes === 1 ? 'plan' : 'planes'} cubriendo a otro profe</span>` : ''}
        <button class="chip ver-lista" data-accion="profe-ver" data-p="${esc(p.profe)}">Ver lo de hoy</button></div>`).join('')}</div>`
        : '<div class="vacio">Todavía no hay planes cargados para esta sede.</div>'}`;
  }

  // ---------- 📋 Planilla de socios del profe (reemplaza la pestaña "Planilla 2026", Emanuel 16/11/2026) ----------
  // Lo arma la PC cada mañana con los datos de MOVE; acá se mira, se filtra y se corrige la condición y las observaciones.
  // La condición ya viene resuelta por el servidor (la edición a mano manda mientras siga vigente). Sin plata.
  const PL_GRUPOS = [['ACTIVO', 'Activos'], ['VACACIONES', 'Vacaciones'], ['DERIVADO', 'Derivados'], ['LIBERADO', 'Liberados'], ['ONLINE', 'Online'], ['BAJA', 'Bajas']];
  // «por 1 mes» = hasta fin de este mes; 0 = sin fecha de fin
  const finDeMes = (hoy, meses) => (meses ? new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 1 + meses, 0)).toISOString().slice(0, 10) : '');
  const PL_CONDICIONES = ['ACTIVO', 'VACACIONES', 'DERIVADO', 'LIBERADO', 'ONLINE', 'BAJA'];
  const PL_VAC_DIAS = 60;     // vacaciones: como máximo 60 días desde el vencimiento (Emanuel, 24/11/2026)
  const PL_VAC_PLAZO = 7;     // y se cargan hasta 7 días corridos después del vencimiento (la ventana de baja)
  // la fecha local (UTC-3) de un ts ISO, como fechaLocalDe del servidor
  const ddIsoLocal = ts => { const t = Date.parse(ts); return isNaN(t) ? '' : new Date(t - 3 * 3600 * 1000).toISOString().slice(0, 10); };
  const PL_FILTROS = [['todos', 'Todos'], ['activos', 'Activos'], ['semana', 'Servicio vence esta semana'], ['plan_vencido', 'Plan de ejercicio vencido'], ['sin_plan', 'Sin plan de ejercicio'], ['no_renovo', 'No renovó'], ['renovo', 'Renovó este mes'],
    ['nuevos', 'Nuevos'], ['vacaciones', 'Vacaciones'], ['derivados', 'Derivados'], ['bajas', 'Bajas'], ['bajas_mes', 'Bajas del mes'], ['mal_move', '⚠️ Mal asignado en MOVE'], ['nombre', '✏️ Nombre distinto']];
  // Los filtros se combinan (Emanuel, 30/12/2026: «activos» + «plan vencido»). Los de un mismo grupo se excluyen entre sí: elegir otro lo reemplaza.
  const PL_GRUPOS_FILTRO = [['activos', 'vacaciones', 'derivados', 'bajas'], ['no_renovo', 'renovo', 'nuevos', 'bajas_mes'], ['plan_vencido', 'sin_plan']];
  const plSel = () => E.plFiltros || [];
  const plSinGrupo = (sel, k) => { const g = PL_GRUPOS_FILTRO.find(x => x.indexOf(k) >= 0) || [k]; return sel.filter(x => g.indexOf(x) < 0); };
  const plCumple = (f, sel, hoy) => sel.every(k => plFiltra(f, k, hoy));
  const PL_ESTADO_PLAN = { incompleto: ['🧩', 'Plan incompleto: le faltan rutinas (mínimo 3 desde el 01/12, contando las de casa)'], fuera_rango: ['🎨', 'El último plan cambió menos del 30%'], sin_plan: ['∅', 'Sin plan en MOVE'], vencido: ['', 'Plan vencido'] };
  const PL_CANAL = { AU: '🎙️', MP: '💬', MG: '📣', LL: '📞', PR: '🙋', 'SIN CONTACTO': '🚫' };
  const plDias = (iso, hoy) => (iso ? Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(hoy + 'T12:00:00Z')) / 864e5) : null);
  const plFecha = iso => (iso ? Number(iso.slice(8, 10)) + '/' + iso.slice(5, 7) : '');
  // Semáforos de la planilla: vence (amarillo 1-3 días, naranja vencido 0-4, rojo vencido 5 o más), cambio de plan
  // (amarillo toca en 1-3, naranja 0-2 atrasado, rojo 3 o más) y evaluación (naranja desde 45 días, rojo desde 60)
  const plSemVence = d => (d == null ? '' : d >= 1 && d <= 3 ? 'sem-amarillo' : d <= 0 && d >= -4 ? 'sem-naranja' : d <= -5 ? 'sem-rojo' : '');
  const plSemPlan = d => (d == null ? '' : d >= 1 && d <= 3 ? 'sem-amarillo' : d <= 0 && d >= -2 ? 'sem-naranja' : d <= -3 ? 'sem-rojo' : '');
  const plSemEval = d => (d == null ? '' : -d >= 60 ? 'sem-rojo' : -d >= 45 ? 'sem-naranja' : '');
  const plCuando = d => (d == null ? '' : d === 0 ? 'hoy' : d === 1 ? 'mañana' : d === -1 ? 'ayer' : d > 0 ? 'en ' + d + ' días' : 'hace ' + -d + ' días');
  function plMes(v) {
    const s = String(v || '').toUpperCase();
    if (!s) return null;
    if (s.indexOf('NUEVO') === 0) { const quien = String(v).split('·')[1]; return ['nuevo', quien ? quien.trim().slice(0, 5).toUpperCase() : 'NUEVO']; }
    if (s.indexOf('RENUEVA X2') === 0) return ['x2', 'X2'];
    if (s.indexOf('RENUEVA') === 0) return ['renueva', 'REN'];
    if (s.indexOf('BAJA') === 0) return ['baja', 'BAJA'];
    if (s.indexOf('LIBERADO') === 0) return ['liberado', 'LIB'];
    if (s.indexOf('VACACIONES') === 0) return ['vacaciones', 'VAC'];
    if (s.indexOf('NO VINO') === 0) return ['novino', 'NV'];
    if (s.indexOf('DERIV') === 0) return ['derivado', 'DER'];
    if (s.indexOf('ONLINE') === 0) return ['online', 'OL'];
    return ['otro', s.slice(0, 4)];
  }
  const plCond = c => `<span class="pl-cond cond-${esc(String(c || '').toLowerCase())}">${esc(c || '—')}</span>`;
  const plMalMove = f => `En MOVE figura con ${f.profe_move} — falta corregir en MOVE`;
  const plHechoPor = f => `Plan hecho por ${f.plan_hecho_por}`;
  const plNombreViejo = f => `En la planilla figuraba como ${f.nombre_planilla}`;
  const plContactoTxt = f => [f.contacto_canal ? (NOMBRE_CANAL[f.contacto_canal] || f.contacto_canal) : '', f.contacto_resultado, f.contacto_quien, f.contacto_nota ? '“' + f.contacto_nota + '”' : ''].filter(Boolean).join(' · ');

  function plFiltra(f, filtro, hoy) {
    const mes = hoy.slice(0, 7);
    const dv = plDias(f.vence, hoy);
    if (filtro === 'activos') return f.condicion === 'ACTIVO';
    if (filtro === 'semana') return f.condicion !== 'BAJA' && dv != null && dv >= 0 && dv <= 7;
    if (filtro === 'no_renovo') return f.mov_mes === 'no_renovo';
    if (filtro === 'renovo') return f.mov_mes === 'renovo';
    if (filtro === 'nuevos') return f.mov_mes === 'nuevo' || String((f.meses || {})[mes] || '').toUpperCase().indexOf('NUEVO') === 0;
    if (filtro === 'vacaciones') return f.condicion === 'VACACIONES';
    if (filtro === 'derivados') return f.condicion === 'DERIVADO';
    if (filtro === 'bajas') return f.condicion === 'BAJA';
    if (filtro === 'bajas_mes') return f.mov_mes === 'baja';
    if (filtro === 'mal_move') return !!f.profe_move;
    if (filtro === 'nombre') return !!f.nombre_planilla;
    if (filtro === 'plan_vencido') return f.plan_estado === 'vencido';
    if (filtro === 'sin_plan') return f.plan_estado === 'sin_plan';
    return true;
  }

  // Las filas del profe elegido (coordinación) o todas
  function plBase() {
    const P = E.pl;
    if (!P) return [];
    return plBloque(P).filter(f => !E.plProfe || f.profe_dni === E.plProfe);
  }
  const plBloque = P => P.filas.filter(f => !!f.aparte === !!E.plOnline);      // «MOVE Online» (online de otras sedes) no se mezcla con los profes de la sede
  function plVisibles() {
    const sinTildes = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const hoy = E.pl.hoy, q = sinTildes(E.plBusca).trim();
    return plBase().filter(f => plCumple(f, plSel(), hoy) && (!q || sinTildes(f.nombre).indexOf(q) >= 0));
  }

  function plContadores(filas, hoy, cupo) {
    const n = fn => filas.filter(fn).length;
    const activos = n(f => f.condicion === 'ACTIVO');
    const bajasMes = n(f => f.mov_mes === 'baja');
    const desercion = activos + bajasMes ? Math.round(1000 * bajasMes / (activos + bajasMes)) / 10 : null;
    // Cada contador es un botón: al tocarlo filtra la tabla con esos socios (Emanuel 17/11)
    const sel = plSel().length === 1 ? plSel()[0] : '';
    const c = (v, txt, clase, titulo, filtro) => `<button type="button" class="${clase || ''}" data-accion="pl-filtro" data-f="${filtro}" data-bajar="1" aria-pressed="${sel === filtro}" title="${esc((titulo ? titulo + '. ' : '') + 'Tocá para ver quiénes son')}"><strong>${v}</strong><span>${txt}</span></button>`;
    return `<div class="pl-contadores">
      ${c(activos + (cupo ? `<small>/${cupo}</small>` : ''), cupo ? 'activos / cupo' : 'activos', cupo && activos >= cupo ? 'mal' : 'bien', '', 'activos')}
      ${c(n(f => f.mov_mes === 'renovo'), 'renovaron este mes', 'bien', '', 'renovo')}
      ${c(n(f => plFiltra(f, 'semana', hoy)), 'vencen en 7 días', 'aviso', '', 'semana')}
      ${c(n(f => f.mov_mes === 'no_renovo'), 'no renovaron', n(f => f.mov_mes === 'no_renovo') ? 'mal' : '', '', 'no_renovo')}
      ${c(n(f => f.condicion === 'VACACIONES'), 'de vacaciones', '', '', 'vacaciones')}
      ${c(bajasMes, 'bajas del mes', bajasMes ? 'mal' : '', '', 'bajas_mes')}
      ${c(desercion == null ? '—' : num1(desercion) + '%', 'deserción del mes', desercion > 25 ? 'mal' : desercion != null && desercion <= 10 ? 'bien' : '', 'Bajas del mes sobre activos + bajas del mes', 'bajas_mes')}
      ${n(f => f.profe_move) ? c(n(f => f.profe_move), 'mal asignados en MOVE', 'aviso', 'MOVE los tiene con otro profe: hay que corregirlo en MOVE', 'mal_move') : ''}
    </div>`;
  }

  // Columnas de meses: los últimos 12 hasta el actual (en 2026 son enero–diciembre; en enero 2027, febrero 26–enero 27)
  function plColMeses(hoy) {
    const a = Number(hoy.slice(0, 4)), n = a * 12 + Number(hoy.slice(5, 7)) - 1;
    const desde = Math.max(n - 11, 2026 * 12);
    return Array.from({ length: 12 }, (_, k) => { const t = desde + k, y = Math.floor(t / 12), m = t % 12; return { clave: y + '-' + String(m + 1).padStart(2, '0'), m: MES_CORTO[m] + (y === a ? '' : ' ' + String(y).slice(2)) }; });
  }

  function plFila(f, i, hoy, conProfe) {
    const dv = plDias(f.vence, hoy), dp = plDias(f.plan_proximo, hoy), de = plDias(f.ultima_eval, hoy);
    const mesHoy = hoy.slice(0, 7);
    const ep = PL_ESTADO_PLAN[f.plan_estado];
    const meses = plColMeses(hoy).map(({ clave, m }) => {
      const v = (f.meses || {})[clave];
      const x = plMes(v);
      return `<td class="pl-mes${x ? ' mes-' + x[0] : ''}${clave === mesHoy ? ' mes-actual' : ''}"${v ? ` title="${esc(m + ': ' + v)}"` : ''}>${x ? esc(x[1]) : ''}</td>`;
    }).join('');
    const contacto = plContactoTxt(f);
    return `<tr class="pl-fila" data-accion="pl-ficha" data-id="${esc(f.socio_id)}" tabindex="0">
      <td class="pl-socio${f.profe_move ? ' pl-socio-mal' : ''}"${f.profe_move ? ` title="${esc(plMalMove(f))}"` : ''}><span class="pl-n">${i}</span><b>${esc(f.nombre)}</b>${f.staff ? ' <span class="staff">STAFF</span>' : ''}${f.profe_move ? ' <span class="pl-mal" aria-label="Mal asignado en MOVE">⚠️</span>' : ''}${f.nombre_planilla ? ` <span class="pl-mal" title="${esc(plNombreViejo(f))}" aria-label="${esc(plNombreViejo(f))}">✏️</span>` : ''}${f.plan_hecho_por ? ` <span class="pl-plan-por" title="${esc(plHechoPor(f))}">🛠️ Plan hecho por ${esc(f.plan_hecho_por)}</span>` : ''}${conProfe ? `<small>${esc(f.profe_nombre || 'Sin profe')}</small>` : ''}</td>
      <td class="pl-c">${plCond(f.condicion)}${f.condicion_manual ? '<small class="pl-amano" title="Puesta a mano">✋</small>' : ''}${f.condicion === 'LIBERADO' && f.condicion_manual && f.condicion_manual.hasta ? `<small class="pl-hasta">hasta ${esc(plFecha(f.condicion_manual.hasta))}</small>` : ''}</td>
      <td class="pl-fecha ${f.condicion === 'ACTIVO' ? plSemVence(dv) : ''}" title="${esc(f.vence ? 'Vence ' + plCuando(dv) : 'Sin vencimiento en MOVE')}">${esc(plFecha(f.vence)) || '—'}</td>
      <td class="pl-contacto" title="${esc(contacto)}">${f.contacto_fecha ? `${PL_CANAL[f.contacto_canal] || ''} ${esc(plFecha(f.contacto_fecha))}<small>${esc(f.contacto_resultado || '')}</small>` : '<span class="pl-nada">—</span>'}</td>
      <td class="pl-fecha ${plSemPlan(dp)}" title="${esc((f.plan_proximo ? 'Próximo cambio ' + plCuando(dp) : 'Sin fecha') + (ep ? ' · ' + ep[1] : ''))}">${esc(plFecha(f.plan_proximo)) || '—'}${ep && ep[0] ? ` <span class="pl-icono">${ep[0]}</span>` : ''}</td>
      <td class="pl-fecha ${plSemEval(de)}" title="${esc(f.ultima_eval ? 'Evaluado ' + plCuando(de) : 'Sin evaluación')}">${esc(plFecha(f.ultima_eval)) || '—'}</td>
      ${meses}
      <td class="pl-obs" title="${esc(f.observaciones || '')}">${esc(f.observaciones || '')}</td>
    </tr>`;
  }

  function plTabla() {
    const P = E.pl, hoy = P.hoy;
    const filas = plVisibles();
    if (!filas.length) return `<div class="vacio">${P.filas.length ? 'Nadie con este filtro.' : 'Todavía no hay planilla cargada: la arma la PC cada mañana.'}</div>`;
    const conProfe = P.modo === 'equipo' && !E.plProfe;
    let n = 0;
    const cols = 6 + 12 + 1;
    const orden = E.plOrden || null;   // {c: columna, dir: -1 mayor a menor | 1 menor a mayor}
    const grupos = PL_GRUPOS.concat([['', 'Otros']]);
    if (orden && orden.c === 'condicion' && orden.dir < 0) grupos.reverse();
    const cuerpo = grupos.map(([c, titulo]) => {
      const del = filas.filter(f => (c ? f.condicion === c : PL_CONDICIONES.indexOf(f.condicion) < 0)).sort((a, b) => plCompara(a, b, orden, hoy));
      if (!del.length) return '';
      return `<tr class="pl-grupo"><td colspan="${cols}"><span>${esc(titulo)} <small>${del.length}</small></span></td></tr>${del.map(f => plFila(f, ++n, hoy, conProfe)).join('')}`;
    }).join('');
    const th = (c, txt, clase) => {
      const activo = orden && orden.c === c;
      const flecha = activo ? (orden.dir < 0 ? ' ▼' : ' ▲') : '';
      const aria = activo ? (orden.dir < 0 ? 'descending' : 'ascending') : 'none';
      return `<th class="${clase || ''}${activo ? ' pl-ordenada' : ''}" aria-sort="${aria}"><button type="button" class="pl-orden" data-accion="pl-orden" data-c="${c}" title="Ordenar de mayor a menor (otro toque: de menor a mayor; otro más: como estaba)">${txt}${flecha}</button></th>`;
    };
    return `<p class="aclara pl-cuenta">${filas.length} ${filas.length === 1 ? 'socio' : 'socios'} · tocá uno para ver su ficha y corregir la condición · tocá el título de una columna para ordenar</p>
      <div class="pl-envoltura"><table class="pl-tabla"><thead><tr>${th('socio', 'N° · Socio', 'pl-socio')}${th('condicion', 'Condición')}${th('vence', 'Vence servicio')}${th('contacto', 'Últ. contacto')}${th('plan', 'Plan de ejercicio')}${th('eval', 'Evaluación')}
      ${plColMeses(hoy).map(x => th('mes:' + x.clave, x.m, 'pl-mes')).join('')}${th('obs', 'Observaciones', 'pl-obs')}</tr></thead><tbody>${cuerpo}</tbody></table></div>`;
  }

  // Orden por columna (Emanuel 17/11): primer toque de mayor a menor, segundo de menor a mayor, tercero vuelve al
  // orden de siempre (por nombre). Se ordena dentro de cada grupo de condición; los vacíos siempre van al final.
  // En los meses "mayor" es lo que más suma: X2, renueva, nuevo, liberado… y la baja al último.
  const PL_RANGO_MES = { x2: 9, renueva: 8, nuevo: 7, liberado: 6, vacaciones: 5, derivado: 4, online: 3, novino: 2, otro: 1, baja: 0 };
  function plValorOrden(f, c) {
    if (c === 'socio') return String(f.nombre || '').toLowerCase();
    if (c === 'vence') return f.vence || null;
    if (c === 'contacto') return f.contacto_fecha || null;
    if (c === 'plan') return f.plan_proximo || null;
    if (c === 'eval') return f.ultima_eval || null;
    if (c === 'obs') return String(f.observaciones || '').trim().toLowerCase() || null;
    if (c.indexOf('mes:') === 0) { const x = plMes((f.meses || {})[c.slice(4)]); return x ? PL_RANGO_MES[x[0]] : null; }
    return null;
  }
  function plCompara(a, b, orden, hoy) {
    const porNombre = String(a.nombre).localeCompare(String(b.nombre));
    if (!orden || orden.c === 'condicion') return porNombre;
    const va = plValorOrden(a, orden.c), vb = plValorOrden(b, orden.c);
    if (va == null && vb == null) return porNombre;
    if (va == null) return 1;
    if (vb == null) return -1;
    const d = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb));
    return d ? d * orden.dir : porNombre;
  }

  // Las sesiones de kine viven dentro de la Planilla (28/12/2026): las ve el kinesiólogo, la recepción de su sede y administración
  function puedeKine() {
    const s = cliente.sesion() || {};
    return (s.ocultas || []).indexOf('kine') < 0 && (tiene('recepcion') || tiene('admin') || !!s.es_kine);
  }

  function vistaPlanillaYKine() {
    if (!puedeKine()) return vistaPlanilla();
    const kine = E.plModo === 'kine';
    const boton = (m, t) => `<button class="chip" data-accion="pl-modo" data-m="${m}" aria-pressed="${(E.plModo || '') === m}">${t}</button>`;
    return `<div class="filtros">${boton('', '👥 Socios')}${boton('kine', '🩺 Sesiones de kine')}</div>`
      + (kine ? (PLP.cargado(true) ? PLP.vistaKine() : '<div class="cargando">Cargando las sesiones…</div>') : vistaPlanilla());
  }

  function vistaPlanilla() {
    const P = E.pl;
    if (!P) return '<div class="cargando">Cargando la planilla…</div>';
    const equipo = P.modo === 'equipo';
    const base = plBase();
    const hoy = P.hoy;
    const profeSel = equipo && P.profes.length ? `<select data-accion="pl-profe" aria-label="Profe"><option value="">Todos los profes (${plBloque(P).length})</option>${P.profes.map(p => [p, plBloque(P).filter(f => f.profe_dni === p.dni).length]).filter(x => x[1]).map(([p, n]) => `<option value="${esc(p.dni)}"${p.dni === E.plProfe ? ' selected' : ''}>${esc(p.nombre)} (${n})</option>`).join('')}</select>` : '';
    const nOnline = P.filas.filter(f => f.aparte).length;
    const bloques = nOnline || E.plOnline ? `<div class="filtros"><button class="chip" data-accion="pl-online" data-o="" aria-pressed="${!E.plOnline}">🏠 Mi sede <small>${P.filas.length - nOnline}</small></button><button class="chip" data-accion="pl-online" data-o="1" aria-pressed="${!!E.plOnline}">🌐 MOVE Online <small>${nOnline}</small></button></div>` : '';
    const sedes = equipo && P.ve_todas !== false && (tiene('admin') || tiene('coordinador')) ? Object.keys(SEDES).map(k => `<button class="chip" data-accion="pl-sede" data-s="${k}" aria-pressed="${(E.plSede || '') === k}">${SEDES[k]}</button>`).join('') + `<button class="chip" data-accion="pl-sede" data-s="" aria-pressed="${!E.plSede}">Todas</button>` : '';
    const elegido = equipo && E.plProfe ? (P.profes.find(p => p.dni === E.plProfe) || {}).nombre : '';
    const cupo = equipo ? (E.plProfe ? P.cupos[(base[0] || {}).sede] : null) : P.cupo;
    const sel = plSel();
    // el número de cada botón es cuántos quedan si se lo toca, junto con lo que ya está marcado
    const cuenta = k => { const s = k === 'todos' ? [] : plSinGrupo(sel, k).concat(k); return base.filter(f => plCumple(f, s, hoy)).length; };
    const marcado = k => (k === 'todos' ? !sel.length : sel.indexOf(k) >= 0);
    return `<h1 class="titulo">📋 Planilla <span>·</span> ${esc(equipo ? (elegido || (P.sede ? SEDES[P.sede] : 'todas las sedes')) : 'tus socios')}</h1>
      <p class="bajada">Como la planilla de siempre, pero se arma sola con lo que muestra MOVE${P.cargada ? ` (datos del ${esc(plFecha(P.cargada))})` : ''}. La condición y las observaciones se pueden corregir desde la ficha del socio.</p>
      ${bloques}${sedes || profeSel ? `<div class="filtros">${sedes}${profeSel}</div>` : ''}
      ${tiene('profe') || tiene('recepcion') ? '' : bloqueAvisosCondicion(P.avisos, 'pl')}
      ${plContadores(base, hoy, cupo)}
      <div class="filtros pl-filtros">${PL_FILTROS.filter(([k]) => ['mal_move', 'nombre', 'bajas_mes'].indexOf(k) < 0 || cuenta(k) || marcado(k)).map(([k, t]) => `<button class="chip${k === 'mal_move' || k === 'nombre' ? ' chip-mal' : ''}" data-accion="pl-filtro" data-f="${k}" aria-pressed="${marcado(k)}">${esc(t)} <small>${cuenta(k)}</small></button>`).join('')}</div>
      <p class="aclara">Podés marcar varios a la vez, por ejemplo «Activos» y «Plan de ejercicio vencido». «Todos» los limpia.</p>
      <div class="pl-herramientas"><input class="buscador" type="search" placeholder="Buscar socio por nombre" data-pl-buscar value="${esc(E.plBusca || '')}" aria-label="Buscar socio">
        <button class="boton claro" data-accion="pl-excel">⬇️ Excel</button></div>
      <div id="pl-cuerpo">${plTabla()}</div>
      <details class="catalogo pl-leyenda"><summary>Qué significa cada color</summary>
        <p><b>Vence servicio (pago):</b> <span class="pl-ley sem-amarillo">vence en 1 a 3 días</span> <span class="pl-ley sem-naranja">vencido hasta 4 días</span> <span class="pl-ley sem-rojo">vencido 5 días o más</span>. A los 7 días sin renovar pasa solo a BAJA, salvo que tenga otra condición puesta a mano (por ejemplo vacaciones). El color se muestra en los activos.</p>
        <p><b>Plan de ejercicio (próximo cambio):</b> <span class="pl-ley sem-amarillo">toca en 1 a 3 días</span> <span class="pl-ley sem-naranja">atrasado hasta 2 días</span> <span class="pl-ley sem-rojo">atrasado 3 días o más</span> · 🧩 incompleto (menos de 3 rutinas; antes del 01/12, menos de 2) · 🎨 cambió menos del 30%.</p>
        <p><b>Evaluación:</b> <span class="pl-ley sem-naranja">45 días o más</span> <span class="pl-ley sem-rojo">60 días o más</span>.</p>
        <p><b>Meses:</b> ${[['renueva', 'REN', 'renovó'], ['x2', 'X2', 'renovó doble'], ['nuevo', 'NUEVO', 'socio nuevo (o quién lo vendió)'], ['baja', 'BAJA', 'baja'], ['liberado', 'LIB', 'liberado'], ['vacaciones', 'VAC', 'vacaciones'], ['novino', 'NV', 'pagó y no vino'], ['derivado', 'DER', 'derivado'], ['online', 'OL', 'online']].map(([c, t, d]) => `<span class="pl-ley pl-mes mes-${c}">${t}</span> ${d}`).join(' · ')}</p>
        <p>⚠️ junto al nombre: en MOVE figura con otro profe. La planilla manda: hay que corregirlo en MOVE. ✏️: en la planilla vieja estaba escrito con otro nombre (se muestra el de MOVE). ✋: condición puesta a mano.</p>
      </details>`;
  }

  function plFicha(id) {
    const P = E.pl;
    const f = P && P.filas.find(x => x.socio_id === id);
    if (!f) return;
    const hoy = P.hoy;
    const dv = plDias(f.vence, hoy), dp = plDias(f.plan_proximo, hoy), de = plDias(f.ultima_eval, hoy), du = plDias(f.ultima_visita, hoy);
    const ep = PL_ESTADO_PLAN[f.plan_estado];
    const dato = (t, v, clase) => `<div class="${clase || ''}"><span>${t}</span><b>${v || '—'}</b></div>`;
    const meses = plColMeses(hoy).map(({ clave, m }) => { const v = (f.meses || {})[clave]; const x = plMes(v); return `<div class="pl-mes${x ? ' mes-' + x[0] : ''}" title="${esc(v || '')}"><small>${m}</small>${x ? esc(x[1]) : '·'}</div>`; }).join('');
    const man = f.condicion_manual;
    const autoTxt = man ? 'vuelve a la que calcula la planilla' : f.condicion;
    const sel = man ? man.valor : '';
    // Vacaciones con reglas (Emanuel, 24/11/2026): las mismas que valida el servidor, para avisar antes de guardar
    const vacMax = f.vence ? sumarDiasIso(f.vence, PL_VAC_DIAS) : '';
    const vacPlazo = f.vence ? sumarDiasIso(f.vence, PL_VAC_PLAZO) : '';
    const vacPrevia = man && man.valor === 'VACACIONES' && man.quien !== 'planilla vieja' && ddIsoLocal(man.ts) <= vacPlazo;
    const motivoVac = hasta => {
      if (!(tiene('recepcion') || tiene('coordinador') || tiene('admin'))) return 'vac_solo_recepcion';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return 'vac_sin_vuelta';
      if (!f.vence || (hoy > vacPlazo && !vacPrevia)) return 'vac_vencida';
      if (hasta > vacMax) return 'vac_larga';
      return '';
    };
    const txtVac = `Las carga recepción hasta 7 días después del vencimiento, con fecha de vuelta: 60 días como máximo desde el vencimiento${vacMax ? ` (hasta el ${plFecha(vacMax)})` : ''}. Si no renueva a la vuelta + 7 días, cuenta como baja del mes en que se fue.`;
    const formEdit = f.editable ? `<form class="marca-form pl-editar" style="border:0;padding:0">
        <label class="campo">Condición<select name="condicion"><option value=""${!sel ? ' selected' : ''}>Automática (${esc(autoTxt)})</option>${PL_CONDICIONES.map(c => `<option value="${c}"${c === sel ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="campo" data-desde${sel === 'VACACIONES' ? '' : ' hidden'}>Se va el (desde)<input type="date" name="desde" value="${esc(man && man.desde ? man.desde : hoy)}"></label>
        <label class="campo" data-hasta${sel === 'VACACIONES' ? '' : ' hidden'}>Vuelve el (estimado)<input type="date" name="hasta" min="${hoy}"${vacMax ? ` max="${esc(vacMax)}"` : ''} value="${esc(man && man.hasta ? man.hasta : '')}"></label>
        <label class="campo" data-liberado${sel === 'LIBERADO' ? '' : ' hidden'}>Liberado por<select name="liberado">${sel === 'LIBERADO' ? `<option value="igual">Como está${man.hasta ? ' (hasta el ' + esc(plFecha(man.hasta)) + ')' : ' (sin fecha de fin)'}</option>` : ''}<option value="1">Solo este mes</option><option value="2">2 meses</option><option value="3">3 meses</option><option value="6">6 meses</option><option value="12">1 año</option><option value="0">Sin fecha de fin</option></select></label>
        <p class="aclara" data-aclara-cond>${sel === 'VACACIONES' ? esc(txtVac) : sel ? 'Puesta a mano, vale hasta que MOVE cambie el vencimiento (por ejemplo, cuando renueva).' : 'La calcula la planilla con los datos de MOVE. Cambiala solo si hace falta.'}</p>
        ${f.puede_profe && (P.equipo || []).length ? `<label class="campo">Profesional a cargo<select name="profe_dni">${P.equipo.map(p => `<option value="${esc(p.dni)}"${p.dni === f.profe_dni ? ' selected' : ''}>${esc(p.nombre)}</option>`).join('')}${P.equipo.some(p => p.dni === f.profe_dni) ? '' : `<option value="" selected>${esc(f.profe_nombre || 'Sin profe')}</option>`}</select></label>` : ''}
        <label class="campo">Observaciones<textarea name="observaciones" maxlength="300" rows="3">${esc(f.observaciones || '')}</textarea></label>
        <div class="botones"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-cerrar>Cerrar</button></div>
      </form>` : '<div class="botones"><button type="button" class="boton claro" data-cerrar>Cerrar</button></div>';
    dialogo(`<h3>${esc(f.nombre)}</h3>
      <div class="pl-ficha-cab">${plCond(f.condicion)}${man ? `<small>✋ puesta a mano por ${esc(man.quien)}${man.hasta ? ' hasta el ' + esc(plFecha(man.hasta)) : ''}</small>` : ''}<small>${esc(f.profe_nombre || '')} · ${esc(SEDES[f.sede] || f.sede)}</small></div>
      ${f.profe_move ? `<div class="pl-aviso-move">⚠️ ${esc(plMalMove(f))}</div>` : ''}
      ${f.nombre_planilla ? `<div class="pl-aviso-move">✏️ ${esc(plNombreViejo(f))}</div>` : ''}
      <div class="pl-datos">
        ${dato('Vence', f.vence ? esc(plFecha(f.vence)) + ' <small>' + esc(plCuando(dv)) + '</small>' : '', plSemVence(dv))}
        ${dato('Plan', [f.plan_meses ? f.plan_meses + (f.plan_meses === '1' ? ' mes' : ' meses') : '', f.plan_tipo].filter(Boolean).map(esc).join(' · '))}
        ${f.vacaciones ? dato('Vacaciones ' + esc(f.vacaciones.anio), f.vacaciones.cupo == null ? `usó ${f.vacaciones.usados} días` : `quedan ${f.vacaciones.quedan} de ${f.vacaciones.cupo} días <small>(usó ${f.vacaciones.usados})</small>`, f.vacaciones.excedido ? 'sem-rojo' : '') : ''}
        ${f.volvio_vac ? dato('Volvió de vacaciones', esc(plFecha(f.volvio_vac)) + ' <small>escaneó el QR</small>') : ''}
        ${dato('Último cambio de plan', esc(plFecha(f.plan_fecha)) + (f.plan_rutinas ? ` <small>${esc(f.plan_rutinas)} rutinas${f.plan_pct ? ' · ' + esc(f.plan_pct) + '% de cambio' : ''}</small>` : ''))}
        ${dato('Próximo cambio', f.plan_proximo ? esc(plFecha(f.plan_proximo)) + ' <small>' + esc(plCuando(dp)) + '</small>' : '', plSemPlan(dp))}
        ${ep ? dato('Estado del plan', esc(ep[0] + ' ' + ep[1])) : ''}
        ${dato('Última evaluación', f.ultima_eval ? esc(plFecha(f.ultima_eval)) + ' <small>' + esc(plCuando(de)) + '</small>' : '', plSemEval(de))}
        ${dato('Perfil del socio', esc(f.perfil))}
        ${dato('Última vez que vino', f.ultima_visita ? esc(plFecha(f.ultima_visita)) + ' <small>' + esc(plCuando(du)) + '</small>' : '')}
      </div>
      <div class="pl-meses-ficha">${meses}</div>
      <div><b>Contactos de recepción</b>${f.contactos && f.contactos.length ? `<ul class="pl-contactos">${f.contactos.map(c => `<li><b>${esc(plFecha(c.fecha))}</b> ${PL_CANAL[c.canal] || ''} ${esc([NOMBRE_CANAL[c.canal] || c.canal, c.resultado, c.quien].filter(Boolean).join(' · '))}${c.nota ? `<br><small>“${esc(c.nota)}”</small>` : ''}</li>`).join('')}</ul>`
        : f.contacto_fecha ? `<p class="aclara">${esc(plFecha(f.contacto_fecha))} · ${esc(plContactoTxt(f))}${Number(f.contactos_n) > 1 ? ` · ${esc(f.contactos_n)} contactos en 60 días` : ''}</p>` : '<p class="aclara">Sin contactos de recepción registrados.</p>'}</div>
      ${f.aviso_hist && f.aviso_hist.length ? `<div><b>Cómo sigue (avisos)</b><ul class="pl-contactos">${f.aviso_hist.map(h => `<li><b>${esc(plFecha(h.fecha))}</b> ${esc(textoRespuestaAviso(h))}${h.quien ? ' · ' + esc(h.quien) : ''}</li>`).join('')}</ul></div>` : ''}
      ${f.vacaciones && f.vacaciones.tramos.length ? `<div><b>Vacaciones${f.vacaciones.ventana.pack ? ' (dentro del pack: ' + esc(plFecha(f.vacaciones.ventana.desde)) + ' al ' + esc(plFecha(f.vacaciones.ventana.hasta)) + ')' : ' ' + esc(f.vacaciones.anio)}</b><ul class="pl-contactos">${f.vacaciones.tramos.map(t => `<li><b>${esc(plFecha(t.desde))}</b> al ${esc(plFecha(t.vuelta || t.hasta))}${t.vuelta ? ' · volvió antes (escaneó el QR)' : t.estado === 'termino' ? '' : ' · vuelta estimada'} · ${t.dias} ${t.dias === 1 ? 'día' : 'días'}${t.estado === 'en_curso' ? ' · está de vacaciones' : t.estado === 'proxima' ? ' · todavía no se fue' : ''}</li>`).join('')}</ul></div>` : ''}
      ${f.plan_extra_hist && f.plan_extra_hist.length ? `<div><b>Plan extra (quién lo hizo)</b><ul class="pl-contactos">${f.plan_extra_hist.map(h => `<li><b>${esc(plFecha(h.fecha))}</b> Plan hecho por ${esc(h.quien)}${h.dueno ? ' · ' + esc({ pendiente: h.dueno + ' todavía no respondió si es su socio', si: h.dueno + ' confirmó que es su socio', no: h.dueno + ' dijo que no es su socio: pasó a ' + h.quien }[h.aviso] || '') : ''}</li>`).join('')}</ul></div>` : ''}
      ${f.obs_editada ? `<p class="aclara">Observaciones editadas por ${esc(f.obs_editada.quien)} el ${esc(ddmmDe(f.obs_editada.ts))}.</p>` : ''}
      ${formEdit}`, d => {
      d.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = () => d.close(); });
      d.addEventListener('click', ev => { if (tocoAfuera(ev, d)) d.close(); });
      const form = d.querySelector('form.pl-editar');
      if (!form) return;
      const selCond = form.querySelector('[name=condicion]');
      selCond.onchange = () => {
        const vac = selCond.value === 'VACACIONES';
        form.querySelector('[data-hasta]').hidden = !vac;
        form.querySelector('[data-desde]').hidden = !vac;
        form.querySelector('[name=hasta]').required = vac;
        form.querySelector('[data-liberado]').hidden = selCond.value !== 'LIBERADO';
        form.querySelector('[data-aclara-cond]').textContent = vac ? (['vac_solo_recepcion', 'vac_vencida'].indexOf(motivoVac('2000-01-01')) >= 0 ? PulsoApi.mensaje(motivoVac('2000-01-01')) : txtVac) : selCond.value ? 'Puesta a mano, vale hasta que MOVE cambie el vencimiento (por ejemplo, cuando renueva).' : 'La calcula la planilla con los datos de MOVE. Cambiala solo si hace falta.';
      };
      form.querySelector('[name=hasta]').required = sel === 'VACACIONES';
      form.onsubmit = async ev => {
        ev.preventDefault();
        const fd = new FormData(form);
        const cambios = [];
        const cond = String(fd.get('condicion') || ''), lib = String(fd.get('liberado') || '');
        const hasta = cond === 'VACACIONES' ? String(fd.get('hasta') || '') : cond !== 'LIBERADO' ? '' : lib === 'igual' ? (man.hasta || '') : finDeMes(hoy, Number(lib));
        const desde = cond === 'VACACIONES' ? String(fd.get('desde') || hoy) : '';
        if (cond !== sel || ((cond === 'VACACIONES' || cond === 'LIBERADO') && hasta !== ((man && man.hasta) || '')) || (cond === 'VACACIONES' && man && man.desde && desde !== man.desde)) {
          const mv = cond === 'VACACIONES' ? motivoVac(hasta) : '';
          if (mv) { aviso(PulsoApi.mensaje(mv), true); return; }
          cambios.push({ campo: 'condicion', valor: cond, hasta: hasta, desde: desde });
        }
        const obs = String(fd.get('observaciones') || '').trim();
        if (obs !== String(f.observaciones || '').trim()) cambios.push({ campo: 'observaciones', valor: obs });
        const pd = fd.get('profe_dni');
        if (pd && pd !== f.profe_dni) cambios.push({ campo: 'profe_dni', valor: String(pd) });
        if (!cambios.length) { d.close(); return; }
        const btn = form.querySelector('button.verde');
        btn.disabled = true;
        try {
          let nueva = null;
          for (const c of cambios) nueva = (await cliente.llamar('profe_planilla_editar', Object.assign({ socio_id: f.socio_id }, c))).fila;
          const k = P.filas.findIndex(x => x.socio_id === f.socio_id);
          // si el socio pasó a otro profe, el profe deja de verlo
          if (k >= 0) { if (P.modo === 'mio' && nueva.profe_dni !== f.profe_dni) P.filas.splice(k, 1); else P.filas[k] = nueva; }
          d.close();
          render();
          aviso('✅ Guardado en la planilla.');
          // Baja confirmada por recepción: a quién de la lista de espera ofrecerle el lugar (cupo sin verificar)
          if (cond === 'BAJA' && cond !== sel && (tiene('recepcion') || tiene('coordinador') || tiene('admin'))) ESP.dialogoBaja({ socio_id: f.socio_id, nombre: f.nombre });
        } catch (e) { btn.disabled = false; falla(e); }
      };
    });
  }

  // Lo filtrado, para abrir en Excel: CSV con BOM y punto y coma (Excel en castellano lo abre directo)
  function plExcel() {
    const P = E.pl;
    const filas = plVisibles();
    const anio = P.hoy.slice(0, 4);
    const cab = ['N°', 'Condición', 'Socio', 'Profe', 'Vence', 'Último contacto', 'Contacto', 'Próximo cambio de plan', 'Estado del plan', 'Última evaluación', 'Perfil', 'Última visita'].concat(MES_CORTO, ['Observaciones', 'En MOVE figura con', 'Nombre en la planilla vieja', 'Origen']);
    const celda = v => { let s = String(v == null ? '' : v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s; return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const dmy = iso => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
    let n = 0;
    const orden = PL_CONDICIONES.concat(['']);
    const ordenadas = filas.slice().sort((a, b) => { const x = orden.indexOf(a.condicion), y = orden.indexOf(b.condicion); return ((x < 0 ? 99 : x) - (y < 0 ? 99 : y)) || String(a.nombre).localeCompare(String(b.nombre)); });
    const lineas = [cab].concat(ordenadas.map(f => [++n, f.condicion, f.nombre, f.profe_nombre, dmy(f.vence), dmy(f.contacto_fecha), plContactoTxt(f), dmy(f.plan_proximo), f.plan_estado, dmy(f.ultima_eval), f.perfil, dmy(f.ultima_visita)]
      .concat(MES_CORTO.map((m, k) => (f.meses || {})[anio + '-' + String(k + 1).padStart(2, '0')] || ''), [f.observaciones, f.profe_move, f.nombre_planilla, f.origen === 'move' ? 'Entró desde MOVE' : 'Planilla'])));
    const csv = '﻿' + lineas.map(l => l.map(celda).join(';')).join('\r\n');
    const quien = P.modo === 'equipo' ? ((P.profes.find(p => p.dni === E.plProfe) || {}).nombre || P.sede || 'todas') : 'mis-socios';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'planilla-' + String(quien).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-') + '-' + P.hoy + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    aviso(`⬇️ ${filas.length} socios bajados para Excel.`);
  }

  // ---------- Rendimiento ----------

  const MESES =['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const nombreMes = m => MESES[Number(m.slice(5, 7)) - 1];
  const plata = n => '$' + Math.round(n || 0).toLocaleString('es-AR');
  const formato = (v, f) => (v == null ? '—' : f === 'pct' ? Math.round(v * 100) + '%' : Math.round(v * 10) / 10);

  // Con quien recibe el tablero se habla de lo que falta, no de lo que está mal: el rojo queda para quien coordina
  let vistaPropia = false;
  function estadoDe(c) {
    if (c == null) return ['sin', '·', 'Sin datos'];
    if (c >= 0.9) return ['bien', '✓', 'En objetivo'];
    if (c >= 0.6) return ['cerca', '~', 'Cerca'];
    return vistaPropia ? ['cerca', '→', 'Vamos por más'] : ['lejos', '!', 'Lejos'];
  }

  function barras(items, alto) {
    const max = Math.max(1, ...items.map(x => x.valor));
    return `<div class="barras" style="height:${alto || 110}px">${items.map(x => `<div class="barra" title="${esc(x.titulo)}"><span class="barra-num">${x.valor || ''}</span><i style="height:${Math.round(x.valor / max * 100)}%"></i><em>${esc(x.etiqueta)}</em></div>`).join('')}</div>`;
  }

  const horasMin = m => (!m ? '0 min' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'));

  function graficoDias(serie) {
    if (!serie || !serie.length) return '';
    const ult = serie.slice(-14);
    return `<section class="bloque"><div class="bloque-cab"><h2>Tareas hechas por día</h2></div>${barras(ult.map(x => ({ valor: x.hechas, etiqueta: x.fecha.slice(8, 10), titulo: `${ddmm(x.fecha)}: ${x.hechas} hechas` })))}</section>`;
  }

  const hm = m => (m == null ? '—' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  const horas = m => (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min');

  // Solo llega a quien coordina sin atender recepción
  function bloqueUso(p) {
    if (!p.uso || !p.uso.length) return '';
    const ult = p.uso.slice(-7).reverse();
    const seg = {};
    p.uso.forEach(d => Object.keys(d.completando_por_hora).forEach(h => { seg[h] = (seg[h] || 0) + d.completando_por_hora[h]; }));
    const barrasHora = [];
    for (let h = 6; h <= 22; h++) barrasHora.push({ valor: Math.round((seg[h] || 0) / 60), etiqueta: String(h), titulo: `De ${h} a ${h + 1} h: ${Math.round((seg[h] || 0) / 60)} min completando` });
    return `<section class="bloque"><div class="bloque-cab"><h2>Tiempo en su turno</h2><span class="sello">Solo coordinación</span></div>
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Día</th><th>Usando la app</th><th>Abierta sin tocar</th><th>En otra ventana</th><th>Cerrada</th><th>Completando</th><th>Huecos de 40 min o más</th></tr></thead><tbody>${ult.map(d => `<tr><td>${ddmm(d.fecha)}</td>${d.con_senal ? `<td class="num">${horas(d.activo)}</td><td class="num">${horas(d.quieta)}</td><td class="num">${horas(d.otra)}</td><td class="num">${horas(d.cerrada)}</td>` : '<td colspan="4">Sin medir: solo hay marcas de tareas</td>'}<td class="num">${horas(d.completando)}</td><td>${d.huecos.length ? d.huecos.map(h => `<span class="hueco">${hm(h.desde)} a ${hm(h.hasta)}</span>`).join(' ') : '—'}</td></tr>`).join('')}</tbody></table></div>
      <h3 class="sub-bloque">Minutos completando tareas, por hora</h3>${barras(barrasHora, 90)}
      <p class="aclara">Mide la app, no a la persona. Puede estar atendiendo el mostrador, en MOVE o en WhatsApp: "sin tocar", "otra ventana" y "cerrada" no significan que no esté trabajando. No es una medida de rendimiento y no entra en el puntaje: sirve para ver cuándo hay más y menos movimiento y repartir mejor las tareas.</p></section>`;
  }

  function bloqueTiempos(p) {
    const T = p.tiempos;
    if (!T || !T.por_dia.length) return '';
    const horas = [];
    for (let h = 6; h <= 22; h++) horas.push({ valor: T.por_hora[h] || 0, etiqueta: String(h), titulo: `De ${h} a ${h + 1} h: ${T.por_hora[h] || 0} marcas` });
    const ult = T.por_dia.slice(-7).reverse();
    return `<section class="bloque"><div class="bloque-cab"><h2>Cuándo hizo las tareas</h2>${T.segundos_promedio ? `<span class="sello">${duracion(T.segundos_promedio)} por tarea</span>` : ''}</div>
      ${barras(horas, 90)}
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Día</th><th>Primera</th><th>Última</th><th>Tareas</th><th>Por hora</th><th>En tareas</th><th>Le quedaban</th></tr></thead><tbody>${ult.map(d => `<tr><td>${ddmm(d.fecha)}</td><td>${d.primera}</td><td>${d.ultima}</td><td class="num">${d.marcas}</td><td class="num">${d.por_hora == null ? '—' : d.por_hora}</td><td class="num">${horasMin(d.minutos_en_tareas)}</td><td class="num">${d.minutos_libres == null ? '—' : horasMin(d.minutos_libres)}</td></tr>`).join('')}</tbody></table></div>
      <p class="aclara">"Le quedaban" es lo que faltaba para terminar el turno cuando marcó su última tarea: tiempo disponible, no tiempo ocioso, porque también atiende el mostrador. "En tareas" va de que abre la tarjeta a que la guarda y no mide la charla con el socio.</p></section>`;
  }

  function nota(n) {
    return n == null ? '—' : String(n);
  }

  const DETALLE = {
    tareas_pct: v => v.tareas_total ? `${v.tareas_hechas - (v.tareas_extra || 0)} de ${v.tareas_total}${v.tareas_extra ? ` (+${v.tareas_extra} extra${v.pedidos_profes ? `, ${v.pedidos_profes} de profes` : ''})` : ''}` : '',
    apertura_pct: v => v.aperturas ? `${v.aperturas_bien} de ${v.aperturas} días` : '',
    retencion_pct: v => v.retencion_total ? `${v.retencion_logradas} de ${v.retencion_total}` : '',
    promesas_pct: v => v.promesas_total ? `${v.promesas_cumplidas} de ${v.promesas_total}` : '',
    conversion: v => v.consultas ? `${v.nuevos || 0} nuevos con ${v.consultas} consultas` : '',
  };

  function selectorMes(data) {
    const actual = data.hoy.slice(0, 7);
    const d = new Date(actual + '-15T12:00:00');
    d.setMonth(d.getMonth() - 1);
    const anterior = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    return [anterior, actual].map(m => `<button class="chip" data-accion="rend-mes" data-m="${m}" aria-pressed="${data.mes === m}">${nombreMes(m)}</button>`).join('');
  }

  function detallePersona(p, editable, propia) {
    vistaPropia = !!propia;
    const P = p.puntaje, v = p.valores;
    const [cls, ico, txt] = estadoDe(P.total == null ? null : P.total / 100);
    const incentivo = P.incentivo == null ? '' : P.incentivo
      ? '<div class="incentivo si">✓ Incentivos habilitados: el cumplimiento está al día.</div>'
      : `<div class="incentivo no">${propia ? '→ Para habilitar los incentivos, seguí sumando' : '! Incentivos en pausa'}: el cumplimiento está en ${P.grupos[0].puntaje}% y hace falta 90%.</div>`;
    const completo = P.filas.every(f => f.cumple == null || f.cumple >= 1) && P.total != null;
    const grupos = P.grupos.map(g => {
      const filas = P.filas.filter(f => f.grupo === g.nombre);
      const [c2, i2, t2] = estadoDe(g.puntaje == null ? null : g.puntaje / 100);
      return `<section class="bloque"><div class="bloque-cab"><h2>${esc(g.nombre)}</h2><span class="sello ${c2}">${i2} ${nota(g.puntaje)}${g.puntaje == null ? '' : '%'} · ${t2}</span></div>
        ${filas.map(f => {
          const [c3, i3, t3] = estadoDe(f.cumple);
          const det = DETALLE[f.clave] ? DETALLE[f.clave](v) : '';
          return `<div class="metrica"><div class="metrica-fila"><span class="metrica-nombre">${esc(f.nombre)}</span>
              <span class="metrica-valor"><b>${formato(f.valor, f.formato)}</b>${f.objetivo > 0 ? ' / ' + formato(f.objetivo, f.formato) : ''}</span></div>
            <div class="medidor" title="${esc(f.nombre)}: ${formato(f.valor, f.formato)} de ${formato(f.objetivo, f.formato)}${det ? ' (' + esc(det) + ')' : ''}"><i class="${c3}" style="width:${Math.round((f.cumple || 0) * 100)}%"></i></div>
            <div class="metrica-pie"><span class="estado-txt ${c3}">${i3} ${t3}</span>${det ? `<span>${esc(det)}</span>` : ''}
              ${editable ? `<label class="objetivo-edit">Objetivo <input type="number" min="0" step="any" data-objetivo="${f.clave}" data-pct="${f.formato === 'pct' ? 1 : 0}" value="${f.formato === 'pct' ? Math.round(f.objetivo * 100) : f.objetivo}">${f.formato === 'pct' ? '%' : ''}</label>` : ''}</div></div>`;
        }).join('')}</section>`;
    }).join('');
    const dato = (t, val, sub) => `<div class="dato"><strong>${val}</strong><span>${esc(t)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}</div>`;
    const ventas = !propia && v.cajas != null ? `<section class="bloque"><div class="bloque-cab"><h2>Lo que pasó por su caja</h2></div><div class="datos">
        ${v.cobros_plan_monto == null ? dato('Cobros de planes', v.cobros_plan || 0) : dato('Cobros de planes', plata(v.cobros_plan_monto), (v.cobros_plan || 0) + ' cobros')}
        ${v.mostrador_monto == null ? dato('Ventas de mostrador', v.mostrador || 0) : dato('Mostrador', plata(v.mostrador_monto), (v.mostrador || 0) + ' ventas')}
        ${dato('Renovaciones', v.renovaciones || 0)}
        ${dato('Bar y snacks', v.bar || 0)}
        ${dato('Recovery', v.recovery || 0)}
        ${dato('Indumentaria', v.indumentaria || 0)}
        ${dato('Suplementos', v.suplementos || 0)}
        ${dato('Sin clasificar', v.otros || 0)}
        ${dato('Días de caja', v.cajas)}
        ${v.reenganche_total ? dato('Socios antiguos que volvieron', v.reenganches || 0, 'de ' + v.reenganche_total + ' contactados') : ''}
      </div><p class="aclara">Lo cobrado es de quien abrió esa caja, no siempre de quien hizo la venta.</p></section>` : '';
    const actividad = `<section class="bloque"><div class="bloque-cab"><h2>Cargado a mano</h2></div><div class="datos">
        ${v.reenganche_total ? dato('Socios antiguos que volvieron', v.reenganches || 0, 'de ' + v.reenganche_total + ' contactados') : ''}
        ${dato('Consultas', v.consultas || 0)}${dato('Días de prueba', v.dias_prueba || 0, 'objetivo 2')}${dato('Reseñas pedidas', v.resenas || 0)}${dato('Referidos', v.referidos || 0)}
      </div></section>`;
    return `${completo ? '<div class="todo-cumplido">🏆 ¡Todos los objetivos cumplidos! Sos un ejemplo para el equipo.</div>' : ''}<section class="tablero">
        <div class="puntaje"><span class="puntaje-n">${nota(P.total)}</span><span class="puntaje-de">${P.total == null ? '' : 'de 100'}</span>
          <span class="sello ${cls}">${ico} ${txt}</span></div>
        <div class="grupos">${P.grupos.map(g => `<div class="grupo-mini"><strong>${nota(g.puntaje)}</strong><span>${esc(g.nombre)}</span></div>`).join('')}</div>
      </section>${incentivo}${bloqueEscalon(p)}${bloqueNuevosPersona(p, E.rend && E.rend.mes)}<div class="tablero-columnas">${graficoDias(p.serie)}${propia ? '' : bloqueUso(p) + bloqueTiempos(p)}${grupos}${bloqueAcreditadas(p)}${bloqueVentasPersona(p)}${ventas}${actividad}</div>
      ${editable ? `<div class="botones"><button class="boton verde" data-accion="objetivos-guardar" data-dni="${esc(p.dni)}">Guardar objetivos</button></div>` : ''}`;
  }

  function aclaracionDatos(d) {
    const fecha = d.actualizado ? new Date(d.actualizado).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    return `<p class="aclara">Las tareas y lo que cargás se actualizan al momento. Ventas, caja y retención se calculan cada mañana${fecha ? ' (última: ' + esc(fecha) + ')' : ''}. Lo que todavía no tiene datos no resta puntos.</p>`;
  }

  function vistaMes() {
    if (!E.rend) return '<div class="cargando">Calculando tu mes…</div>';
    const s = cliente.sesion();
    const p = E.rend.personas.find(x => x.nombre === s.nombre) || E.rend.personas[0];
    if (!p) return '<div class="vacio">Todavía no hay datos.</div>';
    return `<div class="filtros">${selectorMes(E.rend)}</div>
      <h1 class="titulo">Mi ${nombreMes(E.rend.mes)}</h1><p class="bajada">Cómo vas contra tus objetivos del mes.</p>
      <div class="logros"><div class="logro oro"><strong>${p.puntos || 0}</strong><span>puntos del mes</span></div></div>
      ${detallePersona(p, false, true)}${aclaracionDatos(E.rend)}
      <div class="grupo"><button class="boton ancho" data-accion="registrar">Registrar mensaje, consulta o venta</button></div>`;
  }

  // «El día de cada una»: solo quien ya ve las horas de actividad (admin, o coordinación que no atiende recepción)
  const veDia = () => tiene('admin') || (tiene('coordinador') && !tiene('recepcion'));
  const chipsRend = () => (veDia() ? `<div class="filtros"><button class="chip" data-accion="rend-modo" data-m="" aria-pressed="${!E.rendDia}">📈 El mes</button><button class="chip" data-accion="rend-modo" data-m="dia" aria-pressed="${!!E.rendDia}">📋 El día de cada una</button></div>` : '');
  async function cargarDia() {
    const f = E.rendDia;
    try {
      const r = await cliente.llamar('dia_recepcion', Object.assign({ fecha: f === 'hoy' ? '' : f }, tiene('admin') && E.diaSede ? { sede: E.diaSede } : {}));
      if (!E.rendDia) return;
      E.rendDia = r.fecha; E.dia_rec = r;
      if (E.vista === 'rend') render();
    } catch (e) { falla(e); }
  }

  function vistaRendimiento() {
    if (E.rendDia && veDia()) {
      const filtro = tiene('admin') ? `<div class="filtros"><button class="chip" data-accion="dia-sede" data-s="" aria-pressed="${!E.diaSede}">Todas las sedes</button>${Object.keys(SEDES).map(k => `<button class="chip" data-accion="dia-sede" data-s="${k}" aria-pressed="${E.diaSede === k}">${SEDES[k]}</button>`).join('')}</div>` : '';
      const f = E.rendDia === 'hoy' ? ((E.dia_rec || {}).hoy || new Date().toLocaleDateString('sv-SE')) : E.rendDia;
      return chipsRend() + filtro + PulsoDia.vista(E.dia_rec, f, esc, SEDES);
    }
    const selector = tiene('admin') ? Object.keys(SEDES).map(k => `<button class="chip" data-accion="rend-sede" data-s="${k}" aria-pressed="${E.sedeElegida === k}">${SEDES[k]}</button>`).join('') : '';
    if (!E.rend) return `<div class="filtros">${selector}</div><div class="cargando">Calculando…</div>`;
    const R = E.rend;
    const p = E.rendDni && R.personas.find(x => x.dni === E.rendDni);
    if (p) {
      return `<div class="filtros"><button class="chip" data-accion="rend-volver">← Volver al equipo</button>${selectorMes(R)}</div>
        <h1 class="titulo">${esc(p.nombre)}</h1><p class="bajada">${esc(SEDES[p.sede] || '')} · ${esc(TURNOS[p.turno] || '')} · ${nombreMes(R.mes)}</p>
        <div class="filtros"><button class="chip" data-accion="rend-lista" data-dni="${esc(p.dni)}">Ver su lista de hoy</button></div>
        ${detallePersona(p, tiene('admin'), false)}${aclaracionDatos(R)}`;
    }
    const filas = R.personas.map((x, i) => {
      const P = x.puntaje, v = x.valores;
      const [c] = estadoDe(P.total == null ? null : P.total / 100);
      return `<tr class="fila-tocable" data-accion="rend-persona" data-dni="${esc(x.dni)}" tabindex="0">
        <td class="pos">${i + 1}</td><td><b>${esc(x.nombre)}</b><br><span class="profe">${esc(TURNOS[x.turno] || '')}</span></td>
        <td><span class="sello ${c}">${nota(P.total)}</span></td>
        ${P.grupos.map(g => `<td class="num">${nota(g.puntaje)}</td>`).join('')}
        <td class="num">${v.nuevos || 0}</td><td class="num">${v.mostrador_monto == null ? (v.mostrador || 0) : plata(v.mostrador_monto)}</td><td class="num">${v.tareas_total ? Math.round((v.tareas_pct || 0) * 100) + '%' : '—'}</td></tr>`;
    }).join('');
    return `${chipsRend()}<div class="filtros">${selector}</div><div class="filtros">${selectorMes(R)}</div>
      <h1 class="titulo">Rendimiento <span>·</span> ${nombreMes(R.mes)}</h1>
      <p class="bajada">Tocá una persona para ver el detalle${tiene('admin') ? ' y ajustar sus objetivos' : ''}.</p>
      ${R.personas.length ? `<div class="envoltura-tabla"><table class="tabla"><thead><tr><th>#</th><th>Persona</th><th>Puntaje</th><th>Cumpl.</th><th>Reten.</th><th>Ventas</th><th>Exper.</th><th>Nuevos</th><th>Mostrador</th><th>Tareas</th></tr></thead><tbody>${filas}</tbody></table></div>`
        : '<div class="vacio">No hay recepcionistas cargados en esta sede.</div>'}
      ${bloqueNuevosEquipo(R)}${aclaracionDatos(R)}${bloqueEficiencia(R)}${bloqueCierres()}`;
  }

  // Socios nuevos mes a mes: es la venta que más pesa. Sale de lo cargado en Liquidación (planilla de recepción) y, si no hay, de las cajas del mes entero.
  const NOTA_NUEVOS = 'Los meses con * salen de las cajas de MOVE (cuentan para quien abrió la caja, desde el día 1); el resto, de la planilla de recepción o de lo cargado en Liquidación.';
  function barrasNuevos(serie, actual) {
    const max = Math.max(1, ...serie.map(s => s.nuevos));
    return `<div class="liq-barras">${serie.map(s => `<div class="liq-barra${s.mes === actual ? ' elegida' : ''}" title="${esc(nombreMes(s.mes))}: ${s.nuevos} socios nuevos"><span class="liq-v">${s.nuevos}</span><div class="liq-pila" style="height:${Math.max(3, Math.round(s.nuevos / max * 100))}%"><i class="b-base" style="flex:1"></i></div><span class="mes">${esc(liqMesCorto(s.mes))}${s.fuente === 'cajas' ? '*' : ''}</span></div>`).join('')}</div>`;
  }
  // Cuánto falta para el próximo escalón de la comisión (ver liqEscalon en el backend)
  function bloqueEscalon(p) {
    const e = p.escalon;
    if (!e) return '';
    const num = n => String(Math.round(Number(n) * 10) / 10).replace('.', ',');
    const s = e.siguiente;
    const previo = e.tramo > 0 ? e.metas[e.tramo] : 0;
    const avance = s ? Math.min(100, Math.max(0, Math.round((e.nuevos - previo) / Math.max(1, s.meta - previo) * 100))) : 100;
    const ritmo = e.tramo_proyectado == null ? '' : e.tramo_proyectado > e.tramo
      ? `Al ritmo de este mes llegarías a ${num(e.proyeccion)} y pasarías a ${esc(e.etiqueta_proyectada)}.`
      : e.tramo_proyectado < e.tramo ? `Al ritmo de este mes terminarías en ${num(e.proyeccion)}: ojo, bajarías a ${esc(e.etiqueta_proyectada)}.`
        : `Al ritmo de este mes terminarías en ${num(e.proyeccion)}.`;
    const detalle = e.maximo ? `Estás en el máximo (${esc(e.etiqueta)}): cada socio nuevo vale ${plata(e.tarifa)}.`
      : `Te faltan <b>${s.faltan}</b> para ${esc(s.etiqueta)} (${num(s.meta)}). ${e.dias_restantes ? `Quedan ${e.dias_restantes} días${s.por_dia ? (s.por_dia < 1 ? `: alcanza con uno cada ${Math.max(1, Math.round(1 / s.por_dia))} días` : `: son ${num(s.por_dia)} por día`) : ''}.` : e.ultimo_dia ? 'Hoy es el último día del mes.' : 'El mes terminó.'} Tu comisión pasaría de ${plata(s.comision_hoy)} a ${plata(s.comision_al_llegar)}.`;
    return `<section class="bloque escalon"><div class="bloque-cab"><h2>🎯 Tu próximo escalón</h2><span class="sello">${esc(e.etiqueta)} · ${plata(e.tarifa)} c/u</span></div>
      <div class="metrica-fila"><span class="metrica-nombre">Socios nuevos de ${esc(nombreMes(e.mes))}</span><span class="metrica-valor"><b>${e.nuevos}</b>${s ? ' / ' + num(s.meta) : ''}</span></div>
      <div class="medidor"><i class="${avance >= 100 ? 'bien' : avance >= 50 ? 'cerca' : 'lejos'}" style="width:${avance}%"></i></div>
      <p class="aclara">${detalle} ${ritmo}</p></section>`;
  }

  function bloqueNuevosPersona(p, mes) {
    const S = (p.nuevos_meses || []).slice(-9);
    if (!S.length) return '';
    return `<section class="bloque"><div class="bloque-cab"><h2>⭐ Socios nuevos mes a mes</h2><span class="sello">${S.reduce((a, s) => a + s.nuevos, 0)} en ${S.length} meses</span></div>${barrasNuevos(S, mes)}
      ${S.some(s => s.fuente === 'cajas') ? `<p class="aclara">${NOTA_NUEVOS}</p>` : ''}</section>`;
  }
  function bloqueNuevosEquipo(R) {
    const con = R.personas.filter(p => (p.nuevos_meses || []).length);
    if (!con.length) return '';
    const meses = Array.from(new Set(con.reduce((a, p) => a.concat(p.nuevos_meses.map(s => s.mes)), []))).sort().slice(-8);
    const celda = (p, m) => { const s = p.nuevos_meses.find(x => x.mes === m); return s ? `<td class="num${m === R.mes ? ' actual' : ''}">${s.nuevos}${s.fuente === 'cajas' ? '*' : ''}</td>` : `<td class="num">—</td>`; };
    const total = m => con.reduce((a, p) => a + ((p.nuevos_meses.find(x => x.mes === m) || {}).nuevos || 0), 0);
    return `<section class="bloque"><div class="bloque-cab"><h2>⭐ Socios nuevos mes a mes</h2><span class="sello">La venta que más pesa</span></div>
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Persona</th>${meses.map(m => `<th>${esc(liqMesCorto(m))}</th>`).join('')}</tr></thead>
      <tbody>${con.map(p => `<tr><td><b>${esc(p.nombre)}</b></td>${meses.map(m => celda(p, m)).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><td><b>Equipo</b></td>${meses.map(m => `<td class="num"><b>${total(m)}</b></td>`).join('')}</tr></tfoot></table></div>
      <p class="aclara">${NOTA_NUEVOS}</p></section>`;
  }

  // Solo admin: lo que rinde cada hora de turno
  function bloqueEficiencia(R) {
    const filas = R.personas.filter(p => p.eficiencia);
    if (!filas.length) return '';
    const orden = filas.slice().sort((a, b) => (b.eficiencia.indice == null ? -1 : b.eficiencia.indice) - (a.eficiencia.indice == null ? -1 : a.eficiencia.indice));
    const coma = n => (n == null ? '—' : String(n).replace('.', ','));
    return `<section class="bloque"><div class="bloque-cab"><h2>Eficiencia por hora de turno</h2><span class="sello">${nombreMes(R.mes)}</span></div>
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Persona</th><th>Nivel</th><th>Horas</th><th>Tareas por hora</th><th>Puntos de venta por hora</th><th>Turno usando la app</th></tr></thead>
      <tbody>${orden.map(p => { const e = p.eficiencia; const [c] = estadoDe(e.indice == null ? null : e.indice / 100); return `<tr><td><b>${esc(p.nombre)}</b></td><td><span class="sello ${c}">${e.indice == null ? '—' : e.indice}</span></td><td class="num">${e.horas}</td><td class="num">${coma(e.tareas_hora)}</td><td class="num">${coma(e.ventas_hora)}</td><td class="num">${e.uso_pct == null ? '—' : e.uso_pct + '%'}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="aclara">Nivel de 0 a 100: la mitad son tareas por hora (referencia 4), un cuarto puntos de venta por hora (referencia 1) y un cuarto el turno usando la app (referencia 60%). Las horas salen de los días con actividad o caja por las horas del turno cargado: no hay fichaje. Atender a alguien en persona no se ve en la app, y cada sede tiene distinta cantidad de tareas: sirve para conversar, no para sacar conclusiones solo con el número.</p></section>`;
  }

  // Llegada de los profes: sale sola del QR. Regla del equipo: fichar 15 minutos antes de la primera clase.
  function bloqueProfes() {
    if (!E.profes || !E.profes.length) return '';
    const por = {};
    E.profes.forEach(f => {
      const p = por[f.profe] = por[f.profe] || { nombre: f.profe, dias: 0, a_tiempo: 0, justo: 0, tarde: 0, sin_qr: 0 };
      p.dias++;
      p[f.estado]++;
    });
    const filas = Object.values(por).sort((a, b) => (a.a_tiempo / a.dias) - (b.a_tiempo / b.dias));
    return `<section class="bloque"><div class="bloque-cab"><h2>Llegada de los profes</h2><span class="sello">Últimos 14 días</span></div>
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Profe</th><th>Días</th><th>15 min antes</th><th>Antes de clase</th><th>Tarde</th><th>Sin QR</th></tr></thead>
      <tbody>${filas.map(p => `<tr><td><b>${esc(p.nombre)}</b></td><td class="num">${p.dias}</td><td class="num">${p.a_tiempo}</td><td class="num">${p.justo}</td><td class="num">${p.tarde}</td><td class="num">${p.sin_qr}</td></tr>`).join('')}</tbody></table></div>
      <p class="aclara">Se mide solo, con el QR de entrada y la primera clase de cada día. "Sin QR" no quiere decir que no vino, y un reemplazo puede figurar a nombre del profe titular: conviene hablarlo antes de sacar conclusiones.</p></section>`;
  }

  const estrellasTexto = n => (Number(n) >= 1 ? '★'.repeat(Number(n)) + '☆'.repeat(5 - Number(n)) : '—');
  const notaSede = v => (v == null ? '—' : String(v).replace('.', ',') + ' ★');
  // Los avisos que reciben y por qué están. "Probado" dice de dónde sale cada idea, no que ya sepamos que acá funciona: eso lo va a decir el uso.
  const CATALOGO_AVISOS = [
    ['👀 ¿Seguimos, Ara?', 'A los 40 minutos sin tocar la app, si le quedan tareas. El título cambia', 'La invita a seguir, sin retar'],
    ['⏰ Ara, falta media hora para tu cierre', '30 minutos antes de terminar. La recomendación cambia cada día', 'Le da tiempo de ordenar y de terminar lo que falta'],
    ['🚪 Terminó tu turno: cerrá PulsoMOVE', 'Al terminar el turno', 'Que nadie quede con el usuario de otra persona'],
    ['☀️ ¡Buen arranque, Ara!', 'Al empezar el turno, con el primer socio', 'Da un primer paso claro. Metas cercanas'],
    ['👋 ¡Buena semana, Ara!', 'Los lunes', 'Pertenencia: alguien nota que volviste'],
    ['🔴 Ara, quedan 3 de las primeras', 'Entre el 25% y el 75% del turno', 'Prioridad: lo que se pierde si se deja pasar'],
    ['💪 ¡Ya van 10, Ara!', 'Cada 5 tareas', 'Competencia: avance visible'],
    ['🏆 ¡Superaste a tu yo de ayer!', 'Cuando hace más que el último día', 'Se compara con ella misma, no con otras personas'],
    ['🔥 ¡5 días seguidos!', 'Desde 3 días seguidos', 'Constancia'],
    ['🌱 ¡Nueva medalla!', 'Al ganar una medalla', 'Competencia: las medallas son personales, sin ranking'],
    ['🙌 2 socios volvieron después de tu contacto', 'Cuando vuelve un socio que contactó', 'Sentido: ver a quién le sirvió el trabajo'],
    ['🤝 Entre todos ya van 20', 'Desde la mitad del turno', 'Pertenencia: una meta del equipo de la sede'],
    ['⏳ Ara, última hora de tu turno', 'Última hora, si queda algo', 'Cierre del día'],
    ['⭐ Antes de irte: ¿cómo estuvo hoy?', '15 minutos antes de terminar. La pregunta cambia cada día', 'Escucha: lo que responde le llega a coordinación'],
  ];

  function bloqueCierres() {
    if (!E.cierres) return '';
    const Z = E.cierresResumen;
    const catalogo = `<details class="catalogo"><summary>🔔 Ver los avisos que recibe recepción y para qué está cada uno</summary><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Aviso</th><th>Cuándo</th><th>Para qué</th></tr></thead><tbody>${CATALOGO_AVISOS.filter(x => tiene('admin') || !tiene('recepcion') || x[1].indexOf('sin tocar la app') < 0).map(a => `<tr><td>${esc(a[0])}</td><td>${esc(a[1])}</td><td>${esc(a[2])}</td></tr>`).join('')}</tbody></table></div><p class="aclara">Salen como mucho cada 20 minutos y solo con PulsoMOVE abierta en esa PC.</p></details>`;
    if (!E.cierres.length) return `<section class="bloque"><div class="bloque-cab"><h2>Cómo vivió el día el equipo</h2></div><p class="aclara">Todavía nadie respondió la encuesta del cierre.</p>${catalogo}</section>`;
    const mejores = E.cierres.filter(c => c.lo_mejor).slice(0, 8);
    return `<section class="bloque"><div class="bloque-cab"><h2>Cómo vivió el día el equipo</h2><span class="sello">Últimos 14 días</span></div>
      ${Z ? `<div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Sede</th><th>Respuestas</th><th>Su día</th><th>La sala</th><th>Los profes</th><th>Compañeros</th><th>Los socios</th></tr></thead><tbody>${Z.sedes.map(s => `<tr><td>${esc(SEDES[s.sede] || s.sede)}</td><td class="num">${s.respuestas}</td><td class="num">${notaSede(s.dia)}</td><td class="num">${notaSede(s.sala)}</td><td class="num">${notaSede(s.profes)}</td><td class="num">${notaSede(s.equipo)}</td><td class="num">${notaSede(s.socios)}</td></tr>`).join('')}</tbody></table></div>
      ${Z.bajas ? `<p class="alerta-pulso">⚠️ ${Z.bajas === 1 ? '1 respuesta tiene' : Z.bajas + ' respuestas tienen'} alguna nota de 2 estrellas o menos: conviene hablarlo.</p>` : ''}` : ''}
      ${mejores.length ? `<h3 class="sub-pulso">✨ Lo que contaron</h3>${mejores.map(c => `<p class="lo-mejor">${c.pregunta ? `<small>${esc(c.pregunta)}</small>` : ''}“${esc(c.lo_mejor)}” <em>${esc(c.nombre)} · ${ddmm(c.fecha)}</em></p>`).join('')}` : ''}
      ${catalogo}
      <h3 class="sub-pulso">Cierres de turno</h3>${E.cierres.slice(0, 20).map(c => {
      const r = Object.values(c.respuestas || {}).filter(Boolean);
      return `<div class="metrica"><div class="metrica-fila"><span class="metrica-nombre">${esc(c.nombre)} · ${ddmm(c.fecha)}</span><span class="notas-cierre">Día ${estrellasTexto(c.animo)}${c.sala ? ` · Sala ${estrellasTexto(c.sala)}` : ''}${c.profes ? ` · Profes ${estrellasTexto(c.profes)}` : ''}${c.equipo ? ` · Compañeros ${estrellasTexto(c.equipo)}` : ''}${c.socios ? ` · Socios ${estrellasTexto(c.socios)}` : ''}</span></div>
        <div class="metrica-pie"><span>${esc(c.hechas)} hechas · ${esc(c.pendientes)} pendientes · ${esc(c.mensajes)} mensajes · ${esc(c.consultas)} consultas</span></div>
        ${r.map(x => `<p class="aclara">“${esc(x)}”</p>`).join('')}${c.comentario ? `<p class="aclara">“${esc(c.comentario)}”</p>` : ''}</div>`;
    }).join('')}</section>`;
  }

  // Lo que ya completó en un formulario queda guardado en esta PC hasta enviarlo
  function guardarBorrador(form, clave) {
    const datos = {};
    form.querySelectorAll('input, textarea').forEach(c => {
      if (c.type === 'radio') { if (c.checked) datos[c.name] = c.value; }
      else if (c.type === 'checkbox') datos['✓' + (c.dataset.check || c.name)] = c.checked;
      else if (c.name) datos[c.name] = c.value;
    });
    try { almacenSeguro().setItem(clave, JSON.stringify(datos)); } catch (e) { /* sin almacenamiento no hay borrador */ }
  }

  function restaurarBorrador(form, clave) {
    let datos = null;
    try { datos = JSON.parse(almacenSeguro().getItem(clave) || 'null'); } catch (e) { datos = null; }
    if (!datos) return;
    form.querySelectorAll('input, textarea').forEach(c => {
      if (c.type === 'radio') c.checked = datos[c.name] === c.value;
      else if (c.type === 'checkbox') c.checked = !!datos['✓' + (c.dataset.check || c.name)];
      else if (c.name && datos[c.name] != null) c.value = datos[c.name];
    });
  }

  // El fondo oscuro de un diálogo es el propio <dialog>: se reconoce porque el toque cae fuera de su caja
  function tocoAfuera(ev, d) {
    if (ev.target !== d) return false;
    const r = d.getBoundingClientRect();
    return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
  }

  // Cierre de turno: 15 minutos antes de terminar, unas preguntas según lo que pasó en el día.
  // No ser demasiado exigentes (Emanuel, 26/11/2026): a quien cumplió la meta se lo felicita y no se le pregunta qué faltó;
  // y "¿por qué quedaron?" solo va si no llegó a la meta y además le quedaron varias (no por una o dos).
  const PENDIENTES_PARA_PREGUNTAR = 5;
  function dialogoCierre(prueba) {
    if (document.querySelector('dialog')) return;
    const D = E.dia;
    if (!D) return;
    push('⭐ Antes de irte: ¿cómo estuvo hoy?', 'Son unas pocas estrellas en PulsoMOVE.');
    const delDia = preguntasDelDia(E.hoy, [...String(cliente.sesion().nombre || '')].reduce((a, c) => a + c.charCodeAt(0), 0));
    const estrellas = (nombre, titulo, bajo, alto) => `<fieldset class="estrellas-campo"><legend>${esc(titulo)}</legend><div class="estrellas">${[5, 4, 3, 2, 1].map(n => `<input type="radio" id="${nombre}${n}" name="${nombre}" value="${n}" required><label for="${nombre}${n}" aria-label="${n} de 5">★</label>`).join('')}</div><div class="estrellas-pie"><span>${esc(bajo)}</span><span>${esc(alto)}</span></div></fieldset>`;
    const tareaCierre = (E.tareas || []).find(t => String(t.tipo).indexOf('Cierre del turno') === 0 && t.estado !== 'hecha');
    const items = tareaCierre ? itemsDe(tareaCierre) : CIERRE_BASE;
    // Solo una pregunta de lo que faltó, la más importante: que el cierre siga siendo corto
    let preguntas = [];
    if (!D.hoy.consultas) preguntas.push(['consultas', 'Hoy no registraste consultas. ¿No vino nadie a averiguar por los servicios?']);
    const cumplioMeta = D.hoy.meta && D.hoy.hechas >= D.hoy.meta;
    const exigir = !cumplioMeta && D.hoy.pendientes >= PENDIENTES_PARA_PREGUNTAR;
    if (exigir) preguntas.push(['pendientes', `Te quedaron ${D.hoy.pendientes} tareas pendientes. ¿Qué pasó hoy?`]);
    preguntas = preguntas.slice(-1);
    const felicitacion = cumplioMeta ? `🎉 ¡Felicitaciones! Cumpliste tu meta de hoy: ${D.hoy.hechas} de ${D.hoy.meta}.`
      : !D.hoy.pendientes ? '🎉 ¡Felicitaciones! Dejaste todo al día.'
      : D.hoy.pendientes < PENDIENTES_PARA_PREGUNTAR && D.hoy.hechas ? `👏 ¡Muy bien! Hiciste ${D.hoy.hechas} ${D.hoy.hechas === 1 ? 'tarea' : 'tareas'} y te quedó muy poco.` : '';
    const sinAvisar = tiene('recepcion') && E.turnosAv && E.turnosAv.recepcion ? E.turnosAv.recepcion.avisos.filter(a => !a.no_puede && !(a.fecha === E.hoy && a.hora <= new Date().toTimeString().slice(0, 5))).length : 0;
    dialogo(`<h3>Cierre de turno</h3>
      ${sinAvisar ? `<div class="aviso-mes">📅 Te ${sinAvisar === 1 ? 'falta mandar 1 aviso de turno' : 'faltan mandar ' + sinAvisar + ' avisos de turno'}. Sin eso no podés cerrar el día: tocá «Primero completo lo que falta».</div>` : ''}
      ${felicitacion ? `<div class="aviso-mes">${esc(felicitacion)}</div>` : ''}
      <form class="marca-form" style="border:0;padding:0">
        <div class="campo-titulo">Antes de irte, tildá lo que ya hiciste</div>
        ${checklistHtml(items)}
        ${estrellas('animo', '¿Cómo te sentiste en tu día?', 'Muy mal', 'Muy bien')}
        ${estrellas(delDia.nota.clave, delDia.nota.titulo, delDia.nota.bajo, delDia.nota.alto)}
        <label class="campo">${esc(delDia.abierta)} <span class="opcional">(opcional)</span><textarea name="lo_mejor" maxlength="300"></textarea></label>
        ${preguntas.map(([k, t]) => `<label class="campo pregunta">${esc(t)}<textarea name="r_${k}" maxlength="300" required></textarea></label>`).join('')}
        <label class="campo">Algo más que quieras contar <span class="opcional">(opcional)</span><textarea name="comentario" maxlength="400"></textarea></label>
        <p class="aclara" style="margin:0">Lo lee coordinación: sirve para ayudarte y para mejorar el club, no para retarte.</p>
        <div class="botones"><button class="boton verde">Enviar</button><button type="button" class="boton claro" data-ir>Primero completo lo que falta</button></div>
      </form>`, d => {
      const form = d.querySelector('form');
      const claveBorrador = 'pulso_cierre_' + cliente.sesion().nombre + '_' + E.hoy;
      restaurarBorrador(form, claveBorrador);
      form.addEventListener('input', () => guardarBorrador(form, claveBorrador));
      form.addEventListener('change', () => guardarBorrador(form, claveBorrador));
      const salir = () => { guardarBorrador(form, claveBorrador); E.cierrePospuesto = Date.now() + 10 * 60000; d.close(); };
      d.querySelector('[data-ir]').onclick = salir;
      // En los últimos 15 minutos (o pasado el turno) un toque afuera o Escape no la cierran: a Keila se le cerraba sin darse cuenta (23/12/2026)
      const sinQuererNo = () => { const f = minutosAlFin(); if (f === null || f > 15) salir(); };
      d.addEventListener('cancel', ev => { ev.preventDefault(); sinQuererNo(); });   // Escape
      d.addEventListener('close', () => d.remove());   // si el navegador la cierra igual, que no quede tapando el próximo intento
      d.addEventListener('click', ev => { if (tocoAfuera(ev, d)) sinQuererNo(); });
      form.onsubmit = async ev => {
        ev.preventDefault();
        const f = new FormData(ev.target);
        const respuestas = {};
        preguntas.forEach(([k]) => { respuestas[k] = String(f.get('r_' + k)).trim(); });
        const sinTildar = [...ev.target.querySelectorAll('[data-check]')].filter(c => !c.checked).map(c => c.dataset.check);
        const comentario = String(f.get('comentario') || '').trim();
        if (sinTildar.length && !comentario) { aviso('Tildá todo el checklist, o contá en el comentario por qué algo quedó sin hacer.', true); return; }
        if (sinTildar.length) respuestas.checklist = 'Sin hacer: ' + sinTildar.join(', ');
        const btn = ev.target.querySelector('button');
        btn.disabled = true;
        try {
          await cliente.llamar('cierre_guardar', { animo: Number(f.get('animo')), [delDia.nota.clave]: Number(f.get(delDia.nota.clave)), lo_mejor: String(f.get('lo_mejor') || '').trim(), pregunta: delDia.abierta, respuestas, comentario: String(f.get('comentario') || '').trim() });
          D.cierre_hecho = true;
          try { almacenSeguro().removeItem(claveBorrador); } catch (e) { /* sin almacenamiento no hay borrador */ }
          if (tareaCierre) {
            await cliente.marcar({ tarea_id: tareaCierre.id, abierta_en: new Date().toISOString(), canal: 'PR', resultado: 'HECHO', fecha: '', detalle: respuestas.checklist || '' });
            tareaCierre.estado = 'hecha';
            tareaCierre.resultado_local = 'Checklist hecho';
          }
          d.close();
          const dia = Number(f.get('animo'));
          // Si cumplió la meta, el cierre termina felicitando: es lo último que ve del día (Emanuel, 09/11/2026)
          // Si algo de esto falla, el saludo final se muestra igual: antes el diálogo se cerraba sin decir nada (Keila, 17/12/2026)
          try { render(); revisarLogros(); if (cumplioMeta) papelitos(); } catch (e) { /* el saludo no depende de esto */ }
          dialogoCerrarApp((cumplioMeta ? `¡Cumpliste tu meta de hoy: ${D.hoy.hechas} de ${D.hoy.meta}! ` : '') + (dia >= 4 ? '¡Gracias por contarlo! 🙌 Qué bueno que fue un buen día.' : dia <= 2 ? 'Gracias por contarlo. Coordinación lo va a ver para ayudarte.' : '¡Gracias por contarlo!') + ' ¡Que tengas un lindo día, muchas gracias! 🌿');
        } catch (e) { btn.disabled = false; falla(e); }
      };
    });
  }

  // Avisos personalizados durante el turno, como mucho uno cada 20 minutos
  const CADA_AVISO_MS = 20 * 60000;

  // Registro por minuto del uso de la app. Se manda cada 5 minutos: si no hay red, queda guardado y va después.
  let ultimaInteraccion = Date.now();
  ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel', 'scroll', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { ultimaInteraccion = Date.now(); }, { passive: true, capture: true }));
  const MINUTOS_GRACIA_USO = 3;
  const claveUso = () => 'pulso_uso_' + cliente.sesion().nombre;
  function tomarMinutoDeUso() {
    if (!cliente.sesion() || E.registraUso === false) return;
    const iso = new Date(Date.now() - 3 * 3600000).toISOString();
    const fecha = iso.slice(0, 10), minuto = Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
    const alm = almacenSeguro();
    let q = {};
    try { q = JSON.parse(alm.getItem(claveUso()) || '{}'); } catch (e) { q = {}; }
    const d = q[fecha] = q[fecha] || { activos: [], quieta: [], otra: [] };
    const lista = (document.hidden || !document.hasFocus()) ? (Date.now() - ultimaInteraccion < 60000 ? d.activos : d.otra) : (Date.now() - ultimaInteraccion <= MINUTOS_GRACIA_USO * 60000 ? d.activos : d.quieta);
    if (lista.indexOf(minuto) < 0) lista.push(minuto);
    alm.setItem(claveUso(), JSON.stringify(q));
  }
  async function enviarUso() {
    if (!cliente.sesion()) return;
    const clave = claveUso(), alm = almacenSeguro();
    let q = {};
    try { q = JSON.parse(alm.getItem(clave) || '{}'); } catch (e) { return; }
    for (const fecha of Object.keys(q)) {
      try {
        await cliente.llamar('uso', Object.assign({ fecha: fecha }, q[fecha]));
      } catch (e) { return; }
      let ahora = {};
      try { ahora = JSON.parse(alm.getItem(clave) || '{}'); } catch (e) { ahora = {}; }
      const enviado = q[fecha], resto = ahora[fecha];
      if (resto) ['activos', 'quieta', 'otra'].forEach(k => { resto[k] = resto[k].filter(m => enviado[k].indexOf(m) < 0); });
      if (!resto || !(resto.activos.length + resto.quieta.length + resto.otra.length)) delete ahora[fecha];
      alm.setItem(clave, JSON.stringify(ahora));
    }
  }
  // El servidor dice si a esta persona se le registran horas. Al equipo se le avisó por mensaje, sin cartel en la app (30/11/2026)
  async function preguntarRegistro() {
    if (!cliente.sesion()) return;
    const nombre = cliente.sesion().nombre;
    if (E.registroDe === nombre) return;
    E.registroDe = nombre; E.registraUso = undefined;
    const iso = new Date(Date.now() - 3 * 3600000).toISOString();
    try {
      const r = await cliente.llamar('uso', { fecha: iso.slice(0, 10), activos: [], quieta: [], otra: [] });
      E.registraUso = !!(r && r.registra);
      if (E.registraUso) tomarMinutoDeUso();
    } catch (e) { E.registroDe = ''; }
  }

  function revisarAvisos() {
    avisarVentas();
    const D = E.dia;
    if (!D || !cliente.sesion() || !tiene('recepcion') || !D.hora_fin || !D.hora_inicio) return;
    if (Date.now() - (E.ultimoAviso || 0) < CADA_AVISO_MS) return;
    const min = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const ahora = new Date();
    const clave = 'pulso_avisos_' + E.hoy;
    const alm = almacenSeguro();
    let enviados = {};
    try { enviados = JSON.parse(alm.getItem(clave) || '{}'); } catch (e) { enviados = {}; }
    const a = proximoAviso({
      nombre: cliente.sesion().nombre, minuto: ahora.getHours() * 60 + ahora.getMinutes(), inicio: min(D.hora_inicio), fin: min(D.hora_fin), hechas: D.hoy.hechas, pendientes: D.hoy.pendientes,
      nuevaMedalla: medallaNueva(D), diaSemana: ahora.getDay(), prioritarias: D.prioritarias, volvieron: D.volvieron, equipoHechas: D.equipo ? D.equipo.hechas : 0, equipoFaltan: D.equipo ? D.equipo.faltan : 0,
      minutosSinUso: (Date.now() - ultimaInteraccion) / 60000, enviados: enviados, siguiente: D.siguiente, ayer: D.ayer, racha: D.racha, adelantar: D.para_adelantar, idea: (D.ideas || [])[0], diasSinPlan: D.dias_sin_plan,
    });
    if (!a) return;
    enviados[a.clave] = 1;
    if (a.clave.indexOf('medalla-') === 0) alm.setItem('pulso_medalla_' + E.hoy.slice(0, 7) + '_' + a.clave.slice(8), '1');
    alm.setItem(clave, JSON.stringify(enviados));
    E.ultimoAviso = Date.now();
    push(a.titulo, a.cuerpo);
    aviso(a.titulo);
  }

  // Al irse hay que cerrar la app: la PC es compartida y la sesión no puede quedar abierta con su usuario
  function minutosAlFin() {
    const D = E.dia;
    if (!D || !D.hora_fin) return null;
    const ahora = new Date(), [h, m] = D.hora_fin.split(':').map(Number);
    return h * 60 + m - (ahora.getHours() * 60 + ahora.getMinutes());
  }

  function turnoTerminando() {
    const D = E.dia;
    if (!D || !tiene('recepcion') || !D.hora_fin) return !!(D && D.cierre_hecho);
    const ahora = new Date();
    const [h, m] = D.hora_fin.split(':').map(Number);
    return D.cierre_hecho || h * 60 + m - (ahora.getHours() * 60 + ahora.getMinutes()) <= 30;
  }

  function dialogoCerrarApp(mensaje) {
    dialogo(`<h3>Antes de irte 🚪</h3><p>${esc(mensaje)}</p><p>Cerrá la app para que nadie quede con tu usuario.</p>
      <button class="boton-cerrar-app" data-cerrar>🚪 Cerrar la app</button>
      <button type="button" class="boton claro ancho" data-sigo style="margin-top:8px">Todavía sigo acá</button>`, d => {
      d.querySelector('[data-cerrar]').onclick = () => { d.close(); cerrarApp(); };
      d.querySelector('[data-sigo]').onclick = () => { d.close(); render(); };
    });
  }

  // Muchos se iban sin hacer el cierre del turno, así que no se sale de largo: primero se lo recuerda (Emanuel, 09/11/2026).
  // No lo obliga: si de verdad tiene que irse, puede, pero tiene que decirlo a propósito.
  function faltaElCierre() {
    const D = E.dia;
    return !!(D && cliente.sesion() && tiene('recepcion') && !D.cierre_hecho);
  }

  // Pregunta cada vez que intenta irse, no una sola: irse sin cerrar tiene que costar un clic a propósito
  // Cuando el turno ya está por terminar (últimos 30 minutos o pasado) no se puede salir sin el cierre (Emanuel, 18/12/2026)
  function recordarCierre(seguir) {
    const obliga = turnoTerminando();
    dialogo(`<h3>Te falta la última tarea</h3>
      <p>Todavía no hiciste el <b>cierre del turno</b>: el checklist de antes de irte y las preguntas del día.</p>
      <p class="aclara">Son dos minutos y es lo que mira coordinación para saber cómo estuvo el día y en qué darte una mano.</p>
      ${obliga ? '<p class="aclara">No se puede cerrar la app hasta completar el cierre.</p>' : ''}
      <button class="boton verde ancho" data-ahora>Hacerlo ahora</button>
      <button type="button" class="boton claro ancho" data-igual style="margin-top:8px">${obliga ? 'Volver' : 'Hoy no puedo, me voy igual'}</button>`, d => {
      d.querySelector('[data-ahora]').onclick = () => { d.close(); E.cierrePospuesto = 0; dialogoCierre(); };
      d.querySelector('[data-igual]').onclick = () => { d.close(); if (!obliga) seguir(); };
    });
  }

  // Lo que quedó en memoria es de quien estaba antes: la próxima persona en este aparato no tiene que verlo (30/12/2026)
  function olvidarPantallas() {
    Object.keys(MEMORIA).forEach(k => delete MEMORIA[k]);
    Object.assign(E, { pl: null, plSede: null, plProfe: '', planes: null, cal: null, cons: null, pase: null, liq: null, chat: null, chatConv: null, chatAbierta: null, chatImgs: {}, chatImagen: '',
      ped: null, combos: null, precios: null, mej: null, resumen: null, estado: null, panel: null, ocupacion: null });
    borrarPantallas();
    E.viejoDe = null; E.sinRed = false;
  }
  function borrarPantallas() { try { localStorage.removeItem(CLAVE_PANTALLAS); } catch (e) { /* sin almacenamiento */ } }
  // Lo que ya llegó del servidor desde que se abrió la app: solo lo demás se muestra con el cartel de «guardado»
  const frescas = new Set();
  const clavePantalla = () => [E.vista, E.sedeElegida || '', E.rendMes || '', E.plSede == null ? '' : E.plSede, E.plProfe || ''].join('|');
  const CON_GUARDADO = ['hoy', 'planes', 'pmes', 'profes', 'phor', 'psab', 'paus', 'pliq', 'ppl', 'cal', 'ped', 'combos', 'mej', 'sede', 'consultas', 'pase', 'resumen', 'reservas', 'pres', 'control', 'mes', 'rend'];
  function marcarGuardado() {
    const main = app.querySelector('main.contenedor');
    if (!main || !E.viejoDe || CON_GUARDADO.indexOf(E.vista) < 0 || frescas.has(clavePantalla()) || main.querySelector('.cargando')) return;
    const c = PulsoGuardado.cartel(E.viejoDe, E.sinRed);
    main.insertAdjacentHTML('beforebegin', `<div class="cartel-guardado${c.bloquea ? '' : ' sin-red'}" role="status">${esc(c.texto)}</div>`);
    if (c.bloquea) { main.inert = true; main.classList.add('guardado'); }
  }

  // Al refrescar no se pierde lo que ya se había cargado: se muestra al instante y se actualiza por detrás (30/12/2026).
  // Queda en el aparato (31/12/2026: «que al abrir aparezca lo último»): solo por el día, solo de quien tiene la sesión, y se borra al salir.
  // No se guarda plata (liquidación) ni la lista de usuarios. Las reglas están en web/guardado.js.
  const CLAVE_PANTALLAS = 'pulso_pantallas';
  const DE_PANTALLA = ['hoy', 'tareas', 'dia', 'paraAdelantar', 'pl', 'plSede', 'plProfe', 'sedeElegida', 'veTodas', 'cal', 'ped', 'combos', 'mej', 'sede', 'cons', 'pase', 'resumen', 'ocupacion', 'estado', 'panel'];
  const huellaSesion = () => { const s = cliente.sesion(); return s ? [s.token, versionCargada].join('|') : ''; };
  function guardarPantallas() {
    const quien = huellaSesion();
    if (!quien) return;
    try {
      const e = {};
      DE_PANTALLA.forEach(k => { if (E[k] !== undefined) e[k] = E[k]; });
      // la marca local vuelve desde el servidor; guardarla acá la dejaría pegada
      if (e.tareas) e.tareas = e.tareas.map(t => { const c = Object.assign({}, t); delete c.resultado_local; return c; });
      localStorage.setItem(CLAVE_PANTALLAS, JSON.stringify({ quien: quien, cuando: Date.now(), e: e, memoria: MEMORIA }));
    } catch (err) { borrarPantallas(); }   // no entra: se carga como siempre
  }
  function recuperarPantallas() {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE_PANTALLAS) || 'null');
      if (!PulsoGuardado.sirve(g, huellaSesion(), Date.now())) { borrarPantallas(); return; }
      E.viejoDe = g.cuando;
      DE_PANTALLA.forEach(k => { if (g.e[k] !== undefined && g.e[k] !== null) E[k] = g.e[k]; });
      Object.assign(MEMORIA, g.memoria);
    } catch (err) { /* si algo está mal guardado, se carga como siempre */ }
  }
  window.addEventListener('pagehide', guardarPantallas);
  // en el celular a veces la app se cierra sin avisar: también se guarda al pasar a segundo plano
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarPantallas(); });

  function salirDeLaApp() {
    if (cliente.pendientesDeEnvio() && !confirm('Hay marcas que todavía no se enviaron. Si salís, se pierden. ¿Salir igual?')) return false;
    enviarUso();
    cliente.cerrarSesion();
      // Lo que quedó en memoria es de quien salió: la próxima persona en este aparato no tiene que verlo (30/12/2026)
      olvidarPantallas();
      Object.assign(E, { vista: null, tareas: null, sede: null, usuarios: null, abierta: null, personaDni: null, persona: null, rend: null, rendMes: null, rendDni: null, dia: null, adelantar: false, cierres: null, celebrado: {} });
    return true;
  }

  // El navegador solo deja cerrar solas algunas pestañas: si no se cierra, la sesión igual queda cerrada y se lo decimos
  function cerrarApp() {
    if (faltaElCierre()) return recordarCierre(cerrarApp);
    if (!salirDeLaApp()) return;
    E.mensajeLogin = '✅ Listo, cerraste tu turno. Ya podés cerrar esta pestaña. ¡Que descanses!';
    render();
    try { window.close(); } catch (e) { /* la pestaña sigue abierta */ }
  }

  // Medalla ganada que todavía no se le avisó en esta PC
  function medallaNueva(D) {
    const alm = almacenSeguro();
    return (D.medallas || []).find(m => m.ganada && !alm.getItem('pulso_medalla_' + E.hoy.slice(0, 7) + '_' + m.clave)) || null;
  }

  function revisarCierre() {
    const D = E.dia;
    if (!D || !D.hora_fin || !cliente.sesion() || !tiene('recepcion')) return;
    const ahora = new Date();
    const [h, m] = D.hora_fin.split(':').map(Number);
    const falta = h * 60 + m - (ahora.getHours() * 60 + ahora.getMinutes());
    if (falta <= 0 && falta > -120) {
      const alm = almacenSeguro(), c = 'pulso_fin_' + E.hoy;
      if (!alm.getItem(c)) { alm.setItem(c, '1'); push('🚪 Terminó tu turno', 'Acordate de cerrar PulsoMOVE antes de irte.'); render(); }
    }
    if (falta <= 30 && falta > 15) {
      const alm = almacenSeguro(), c = 'pulso_media_hora_' + E.hoy;
      if (!alm.getItem(c)) {
        alm.setItem(c, '1');
        const a = avisoMediaHora(cliente.sesion().nombre, D.hoy.pendientes, Number(E.hoy.slice(8, 10)));
        push(a.titulo, a.cuerpo);
        aviso(a.titulo + '. ' + a.cuerpo);
      }
    }
    // El botón «Te falta el cierre» aparece solo, sin esperar a que toque algo
    if (falta <= 30 && !D.cierre_hecho && !app.querySelector('.cerrar-app-fijo') && !document.querySelector('dialog')) render();
    if (D.cierre_hecho || Date.now() < E.cierrePospuesto) return;
    if (falta <= 15 && falta > -60) dialogoCierre();
  }

  function dialogoRegistrar(tipo) {
    const opciones = (lista) => lista.map(v => `<option>${esc(v)}</option>`).join('');
    const ORIGEN = ['Local', 'WhatsApp', 'Instagram', 'Recomendación', 'Ex socio'];
    const CATEGORIA = ['Bienvenida', 'Recordatorio de pago', 'Deuda', 'Promoción', 'Seguimiento', 'Encuesta', 'Felicitación', 'Información general'];
    dialogo(`<h3>Registrar</h3>
      <form class="marca-form" style="border:0;padding:0">
        <label class="campo">Qué hiciste<select name="tipo" required>
          <option value="mensaje">Mensaje a un socio, fuera de mis tareas</option><option value="consulta">Consulta de alguien interesado</option>
          <option value="encuesta">Encuesta de bienvenida o de baja a un socio</option>
          <option value="prueba">Día de prueba</option><option value="resena">Pedí una reseña de Google</option><option value="referido">Me pasaron un referido</option></select></label>
        <label class="campo"><span data-nombre-txt>Nombre y apellido de la persona</span><input name="nombre" required></label>
        <label class="campo" data-solo="consulta">Celular <span class="opcional">(obligatorio · con código de área, sin 0 ni 15)</span><input name="telefono" type="tel" inputmode="tel" autocomplete="off" placeholder="2944 123456"></label>
        <label class="campo" data-solo="mensaje">Categoría<select name="categoria">${opciones(CATEGORIA)}</select></label>
        <label class="campo" data-solo="encuesta">Cuál le mandaste<select name="cual"><option value="Bienvenida">Encuesta de bienvenida</option><option value="Baja">Encuesta de baja</option></select></label>
        <label class="campo" data-solo="encuesta">¿Respondió tu mensaje antes?<select name="respondio"><option value="si">Sí, respondió</option><option value="no">Todavía no respondió</option></select></label>
        <p class="aclara" data-solo="encuesta" data-aviso-encuesta style="margin:0"><b>Mandala solo si el socio respondió tu mensaje.</b> Primero escribile con tus palabras: en la bienvenida, cómo viene y cómo se sintió; en la baja, por qué se va. Si no hubo respuesta, esperá: sin esa conversación casi nunca contesta la encuesta.</p>
        <label class="campo" data-solo="mensaje encuesta">Canal<select name="canal"><option value="AU">Audio</option><option value="MP">Mensaje personal</option><option value="LL">Llamada</option><option value="PR">En persona</option></select></label>
        <label class="campo" data-solo="consulta">Interés<select name="interes"><option value="alto">Alto: seguimiento hoy</option><option value="medio">Medio: seguimiento en 48 horas</option><option value="exploratorio">Exploratorio: seguimiento en una semana</option></select></label>
        <label class="campo" data-solo="consulta prueba referido">Cómo llegó<select name="origen">${opciones(ORIGEN)}</select></label>
        <label class="campo">Detalle <span class="opcional">(opcional)</span><textarea name="detalle" maxlength="300"></textarea></label>
        <p class="aclara" data-solo="mensaje encuesta prueba resena referido" style="margin:0">Solo el nombre: el teléfono queda en el celular laboral.</p>
        <div class="botones"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
      </form>`, d => {
      const form = d.querySelector('form');
      const mostrar = () => {
        d.querySelectorAll('[data-solo]').forEach(l => { l.hidden = l.dataset.solo.split(' ').indexOf(form.tipo.value) < 0; });
        form.telefono.required = form.tipo.value === 'consulta';
      };
      // Si todavía no respondió, el aviso se marca: la encuesta va después de la conversación, no en lugar de ella (Emanuel, 10/11/2026)
      const aviso_enc = d.querySelector('[data-aviso-encuesta]');
      const marcarAviso = () => { aviso_enc.classList.toggle('alerta', form.respondio.value === 'no'); };
      form.tipo.onchange = mostrar;
      form.respondio.onchange = marcarAviso;
      if (tipo) form.tipo.value = tipo;
      mostrar();
      marcarAviso();
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      form.onsubmit = async ev => {
        ev.preventDefault();
        const f = new FormData(form);
        const datos = { id: (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random()), tipo: f.get('tipo'), nombre: String(f.get('nombre')).trim(), detalle: String(f.get('detalle') || '').trim() };
        if (datos.tipo === 'mensaje') { datos.categoria = f.get('categoria'); datos.canal = f.get('canal'); }
        if (datos.tipo === 'encuesta') { datos.categoria = f.get('cual'); datos.canal = f.get('canal'); datos.respondio = f.get('respondio'); }
        if (datos.tipo === 'consulta') {
          if (datos.nombre.split(/\s+/).length < 2) { aviso('Falta el apellido: anotá nombre y apellido.', true); return; }
          if (!celularWa(f.get('telefono'))) { aviso('Escribí el celular (solo números; con código de área si es argentino, ej. 2944 123456).', true); return; }
          datos.interes = f.get('interes'); datos.telefono = String(f.get('telefono')).trim();
        }
        if (['consulta', 'prueba', 'referido'].indexOf(datos.tipo) >= 0) datos.origen = f.get('origen');
        const btn = form.querySelector('button');
        btn.disabled = true;
        try {
          await cliente.llamar('registrar', datos);
          d.close();
          aviso(datos.tipo === 'consulta' ? 'Guardado. El seguimiento aparece en tus tareas cuando le toque.'
            : datos.tipo === 'encuesta' && datos.respondio === 'no' ? 'Guardado. La próxima vez, esperá a que responda antes de mandarla.' : 'Guardado.');
          E.rend = null;
          if (E.vista === 'mes' || E.vista === 'tareas') cargarVista();
        } catch (e) { btn.disabled = false; falla(e); }
      };
    });
  }

  // ---------- Lista de una persona, solo lectura ----------

  function vistaPersona() {
    const volver = '<div class="filtros"><button class="chip" data-accion="persona-volver">← Volver a la sede</button></div>';
    if (!E.persona) return volver + '<div class="cargando">Cargando su lista…</div>';
    const P = E.persona;
    // Solo lo que cuenta hoy: los avisos de profes no se marcan y lo de los próximos días (o lo que espera respuesta) todavía no le toca
    const suyas = P.tareas.filter(t => !esRecordatorio(t.tipo) && (t.estado === 'hecha' || String(t.fecha) <= P.hoy));
    const hechas = suyas.filter(t => t.estado === 'hecha').length;
    const tipos = [];
    suyas.forEach(t => { if (tipos.indexOf(t.tipo) < 0) tipos.push(t.tipo); });
    let i = 0;
    return `${volver}<h1 class="titulo">${esc(P.nombre)}</h1>
      <p class="bajada">${esc(SEDES[P.sede] || '')} · ${esc(TURNOS[P.turno] || '')} · ${esc(tituloDia(P.hoy))}. Ves su lista tal cual, sin poder marcar.</p>
      ${avance(hechas, suyas.length)}
      ${tipos.length ? tipos.map(tipo => {
        const lista = suyas.filter(t => t.tipo === tipo);
        return `<section class="grupo"><h2>${esc(tipo)} <span class="cuenta">${lista.length}</span></h2>${lista.map(t => tarjetaLectura(t, i++)).join('')}</section>`;
      }).join('') : '<div class="vacio">Sin tareas para hoy.</div>'}`;
  }

  // ---------- Planes de 3 meses o más: de quién es la venta ----------

  function bloqueVentasLargas(D) {
    const V = D.ventas_largas;
    if (!V || !(V.pedidos.length + V.espera.length + V.cobradas.length + V.de_la_sede.length)) return '';
    const fila = (texto, extra, acciones) => `<div class="venta-larga"><p>${texto}</p>${extra ? `<p class="aclara">${extra}</p>` : ''}<div class="botones">${acciones}</div></div>`;
    const pedidos = V.pedidos.map(v => fila(
      v.cobro_pide ? `<b>${esc(v.pide)}</b> cobró el ${esc(v.plan)} de <b>${nomSocio(v)}</b> y dice que lo vendiste vos. ¿Es así?` : `<b>${esc(v.pide)}</b> dice que vendió el ${esc(v.plan)} de <b>${nomSocio(v)}</b>, que cobraste vos. ¿Es así?`,
      v.cobro_pide ? '' : 'Si decís que no, deciden Lucía y Emanuel.',
      `<button class="boton verde" data-accion="venta-responder" data-id="${esc(v.id)}" data-si="1">Sí, aceptar</button><button class="boton claro" data-accion="venta-responder" data-id="${esc(v.id)}" data-si="">No</button>`)).join('');
    const opciones = v => V.companeros.map(c => `<option value="${esc(c.dni)}" ${c.dni === v.sugerido_dni ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
    const cobradas = V.cobradas.map(v => fila(
      `Cobraste el ${esc(v.plan)} de <b>${nomSocio(v)}</b> el ${ddmm(v.fecha)}. ¿La vendiste vos?`,
      `${v.sugerido ? `💡 ${esc(v.sugerido)} habló con este socio hace poco. ` : ''}Si fue tuya, tocá “Fue mía” y deja de aparecer. Si no hacés nada, la venta queda para vos y esto se va solo a los 7 días.`,
      `<button class="boton verde" data-accion="venta-confirmar" data-id="${esc(v.id)}">Fue mía</button>` + (V.companeros.length ? `<select data-venta-dar="${esc(v.id)}" aria-label="Dar la venta a">${opciones(v)}</select><button class="boton claro" data-accion="venta-dar" data-id="${esc(v.id)}">Dársela</button>` : ''))).join('');
    const sede = V.de_la_sede.map(v => fila(
      `${esc(v.nombre_cobro)} cobró el ${esc(v.plan)} de <b>${nomSocio(v)}</b> el ${ddmm(v.fecha)}.`,
      v.te_sugiere ? '💡 Hablaste con este socio hace poco.' : '',
      `<button class="boton claro" data-accion="venta-pedir" data-id="${esc(v.id)}">La vendí yo</button>`)).join('');
    const espera = V.espera.map(v => `<p class="aclara">⏳ ${esc(v.plan)} de ${nomSocio(v)}: ${v.estado === 'pedida' ? 'falta que responda ' + esc(v.responde) : 'lo deciden Lucía y Emanuel'}.</p>`).join('');
    return `<section class="ventas-largas"><b>🏆 Ventas para confirmar: planes de 3 meses e ingresos</b>${pedidos}${cobradas}${sede}${espera}</section>`;
  }

  // Lucía y Emanuel deciden; coordinación ve cómo quedó
  function bloqueVentasLargasSede(S) {
    const lista = S.ventas_largas || [];
    if (!lista.length) return '';
    const disputa = lista.filter(v => v.estado === 'disputa');
    const resto = lista.filter(v => v.estado === 'asignada' || v.estado === 'confirmada' || v.estado === 'pedida');
    const botones = v => (tiene('admin') ? `<div class="fila-accion"><button class="boton verde" data-accion="venta-decidir" data-id="${esc(v.id)}" data-dni="${esc(v.hacia_dni)}">Es de ${esc(v.nombre_hacia)}</button>${v.dni_cobro ? `<button class="boton claro" data-accion="venta-decidir" data-id="${esc(v.id)}" data-dni="${esc(v.dni_cobro)}">Es de ${esc(v.nombre_cobro)}</button>` : ''}</div>` : '');
    return `<section class="grupo"><h2>🏆 Planes de 3 meses e ingresos <span class="cuenta">${lista.length}</span></h2>
      ${disputa.map(v => `<article class="tarjeta"><div class="cabeza" style="display:grid;gap:2px;padding:12px 14px"><span class="socio">${nomSocio(v)}</span><span class="profe">${esc(v.plan)} · cobró ${esc(v.nombre_cobro)} · lo pide ${esc(v.nombre_hacia)}</span><span class="situacion">No se pusieron de acuerdo: hay que decidir.</span></div>${botones(v)}</article>`).join('')}
      ${resto.length ? `<div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Día</th><th>Socio</th><th>Cobró</th><th>Quedó para</th></tr></thead><tbody>${resto.map(v => `<tr><td>${ddmm(v.fecha)}</td><td>${nomSocio(v)}</td><td>${esc(v.nombre_cobro)}</td><td>${v.estado === 'pedida' ? `⏳ falta que responda ${esc(v.nombre_responde)}` : esc(v.nombre_vendio)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    </section>`;
  }

  const ventasAvisadas = {};
  function avisarVentas() {
    const V = E.dia && E.dia.ventas_largas;
    if (!V) return;
    V.pedidos.forEach(v => {
      if (ventasAvisadas[v.id]) return;
      ventasAvisadas[v.id] = true;
      push('Una venta para revisar', `${v.pide} te escribió por el ${v.plan} de ${v.socio_nombre}.`);
    });
  }

  // ---------- Ventas ----------

  const nro = v => Number(v) || 0;
  const productosDe = f => { try { return JSON.parse(f.productos || '{}'); } catch (e) { return {}; } };
  const CAMPOS_SUMA = ['planes', 'planes_monto', 'nuevos', 'renovaciones', 'largos', 'mostrador', 'mostrador_monto', 'efectivo', 'transferencia', 'mercadopago', 'otros_medios', 'sin_clasificar'];
  function sumarVentas(filas) {
    const t = { productos: {} };
    CAMPOS_SUMA.forEach(k => { t[k] = 0; });
    filas.forEach(f => {
      CAMPOS_SUMA.forEach(k => { t[k] += nro(f[k]); });
      const p = productosDe(f);
      Object.keys(p).forEach(n => { t.productos[n] = (t.productos[n] || 0) + nro(p[n]); });
    });
    return t;
  }
  // Las claves vienen como "Categoría|Producto"
  const partesVenta = k => { const i = String(k).indexOf('|'); return i < 0 ? ['Otros', String(k)] : [k.slice(0, i), k.slice(i + 1)]; };
  const rankingProductos = t => Object.keys(t.productos).map(k => [partesVenta(k)[1], t.productos[k], partesVenta(k)[0]]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const ORDEN_CATEGORIAS = ['Planes', 'Suplementos', 'Indumentaria', 'Bebidas', 'Barritas y snacks', 'Comida', 'Recovery', 'Servicios', 'Planes sueltos', 'Otros'];
  function porCategoria(t) {
    const m = {};
    rankingProductos(t).forEach(([n, c, cat]) => { (m[cat] = m[cat] || { total: 0, items: [] }).total += c; m[cat].items.push([n, c]); });
    return Object.keys(m).sort((a, b) => (ORDEN_CATEGORIAS.indexOf(a) + 1 || 99) - (ORDEN_CATEGORIAS.indexOf(b) + 1 || 99)).map(cat => [cat, m[cat]]);
  }
  function queVendio(t) {
    const partes = [];
    if (t.renovaciones) partes.push(t.renovaciones + (t.renovaciones === 1 ? ' renovación' : ' renovaciones'));
    if (t.nuevos) partes.push(t.nuevos + (t.nuevos === 1 ? ' socio nuevo' : ' socios nuevos'));
    const planes = rankingProductos(t).filter(x => x[2] === 'Planes' && /meses$/.test(x[0])).map(([n, c]) => `${c} de ${n}`);
    return partes.concat(planes, rankingProductos(t).filter(x => x[2] !== 'Planes').map(([n, c]) => `${c} ${n}`)).join(' · ') || 'Sin ventas';
  }
  function barrasProductos(t) {
    const cats = porCategoria(t);
    if (!cats.length) return '<div class="vacio">Sin ventas en este período.</div>';
    const max = Math.max(...cats.map(x => x[1].total));
    return `<div class="ranking-ventas">${cats.map(([cat, x]) => `<div class="categoria-venta"><div class="fila-venta"><b class="nombre-cat">${esc(cat)}</b><div class="medidor"><i class="bien" style="width:${Math.round(x.total / max * 100)}%"></i></div><b>${x.total}</b></div><p class="detalle-cat">${x.items.map(([n, c]) => `${esc(n)} ${c}`).join(' · ')}</p></div>`).join('')}</div>`;
  }
  const PERIODOS_VENTA = [['ayer', 'Último día'], ['semana', '7 días'], ['mes', 'Este mes'], ['pasado', 'Mes pasado']];
  function filtrarPeriodo(filas, hoy, periodo) {
    const mes = hoy.slice(0, 7);
    if (periodo === 'mes') return filas.filter(f => String(f.fecha).indexOf(mes) === 0);
    if (periodo === 'pasado') {
      const d = new Date(mes + '-01T12:00:00Z');
      d.setUTCMonth(d.getUTCMonth() - 1);
      const ant = d.toISOString().slice(0, 7);
      return filas.filter(f => String(f.fecha).indexOf(ant) === 0);
    }
    if (periodo === 'ayer') {
      const ult = filas.map(f => String(f.fecha)).sort().pop();
      return filas.filter(f => String(f.fecha) === ult);
    }
    const d = new Date(hoy + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() - 7);
    const desde = d.toISOString().slice(0, 10);
    return filas.filter(f => String(f.fecha) >= desde);
  }
  // Coordinación: todo lo que pasó por las cajas de la sede
  function bloqueVentas(S) {
    const todas = S.ventas || [];
    if (!todas.length) return '';
    const periodo = E.ventasPeriodo || 'mes';
    const filas = filtrarPeriodo(todas, S.hoy, periodo);
    const t = sumarVentas(filas);
    const montos = S.ve_montos !== false;      // la plata, solo administración: el resto ve cantidades (30/12/2026)
    const $ = html => (montos ? html : '');
    const dato = (n, val, sub) => `<div class="dato"><strong>${val}</strong><span>${esc(n)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}</div>`;
    const grupo = clave => { const m = {}; filas.forEach(f => { (m[f[clave]] = m[f[clave]] || []).push(f); }); return m; };
    const porPersona = grupo('nombre'), porDia = grupo('fecha');
    const personas = Object.keys(porPersona).map(n => [n, sumarVentas(porPersona[n])]).sort((a, b) => (b[1].planes_monto + b[1].mostrador_monto) - (a[1].planes_monto + a[1].mostrador_monto));
    const dias = Object.keys(porDia).sort().reverse().slice(0, 31);
    return `<section class="grupo"><h2>💰 Ventas de la sede</h2>
      <div class="filtros">${PERIODOS_VENTA.map(([k, n]) => `<button class="chip" data-accion="ventas-periodo" data-p="${k}" aria-pressed="${periodo === k}">${n}</button>`).join('')}</div>
      <section class="bloque"><div class="datos">
        ${$(dato('Entró en total', plata(t.planes_monto + t.mostrador_monto)))}
        ${montos ? dato('Por planes', plata(t.planes_monto), t.planes + ' cobros') : dato('Cobros de planes', t.planes)}
        ${montos ? dato('Por mostrador', plata(t.mostrador_monto), t.mostrador + ' ventas') : dato('Ventas de mostrador', t.mostrador)}
        ${dato('Renovaciones', t.renovaciones)}${dato('Socios nuevos', t.nuevos)}${dato('Planes de 3 meses o más', t.largos)}
        ${$(dato('Efectivo', plata(t.efectivo)) + dato('Transferencia', plata(t.transferencia)) + dato('Mercado Pago', plata(t.mercadopago)) + dato('Tarjeta', plata(t.otros_medios)))}
      </div></section>
      <div class="tablero-columnas">
        <section class="bloque"><div class="bloque-cab"><h2>Qué se vendió</h2></div>${barrasProductos(t)}${t.sin_clasificar ? `<p class="aclara">${t.sin_clasificar} ventas con un texto que no se pudo reconocer en la caja.</p>` : ''}</section>
        <section class="bloque"><div class="bloque-cab"><h2>Por persona</h2></div><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Quién</th><th>Planes</th><th>Renov.</th><th>Mostrador</th>${$('<th>Total</th>')}</tr></thead><tbody>${personas.map(([n, x]) => `<tr><td>${esc(n)}</td><td class="num">${x.planes}</td><td class="num">${x.renovaciones}</td><td class="num">${x.mostrador}</td>${$(`<td class="num"><b>${plata(x.planes_monto + x.mostrador_monto)}</b></td>`)}</tr>`).join('')}</tbody></table></div></section>
      </div>
      <section class="bloque"><div class="bloque-cab"><h2>Día por día</h2></div><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Día</th>${$('<th>Entró</th>')}<th>Qué se vendió</th></tr></thead><tbody>${dias.map(d => { const x = sumarVentas(porDia[d]); return `<tr><td>${ddmm(d)}</td>${$(`<td class="num"><b>${plata(x.planes_monto + x.mostrador_monto)}</b></td>`)}<td>${esc(queVendio(x))}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="aclara">Sale de las cajas de MOVE y se actualiza cada mañana. Cada venta cuenta para quien abrió esa caja. Para que se reconozca, hay que escribir en la caja qué se vendió.</p></section></section>`;
  }
  // Lo que vendió cada persona, día por día. En su propia vista no hay plata: el backend no la manda.
  // Lo que se le acreditó en el mes, con nombre y apellido: socios nuevos y planes de 3 meses o más. Lo que espera confirmación va marcado (Emanuel, 10/12/2026).
  function bloqueAcreditadas(p) {
    const A = p.ventas_acreditadas;
    if (!A) return '';
    const lista = (titulo, filas) => `<h3>${titulo} <span class="cuenta">${filas.filter(f => f.cuenta).length}</span></h3>${filas.length
      ? `<ul class="lista-acreditadas">${filas.map(f => `<li><b>${esc(f.socio)}</b> <span class="aclara">${ddmm(f.fecha)}${f.plan ? ' · ' + esc(f.plan) : ''}</span> <small class="${f.espera ? 'amarillo' : 'aclara'}">${esc(f.estado)}</small></li>`).join('')}</ul>`
      : '<p class="aclara">Todavía no hay.</p>'}`;
    return `<section class="bloque"><div class="bloque-cab"><h2>✅ Lo que se te acreditó este mes</h2></div>
      ${lista('Socios nuevos', A.nuevos)}${lista('Planes de 3 meses o más', A.largos)}
      <p class="aclara">Si ves un error (un socio que falta o que no es tuyo), avisale a coordinación. «Esperando confirmación» quiere decir que otra persona tiene que responder; hasta entonces puede cambiar a quién se le acredita.</p></section>`;
  }
  function bloqueVentasPersona(p) {
    const filas = (p.ventas_dias || []).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    if (!filas.length) return '';
    const t = sumarVentas(filas);
    return `<section class="bloque"><div class="bloque-cab"><h2>🛍️ Lo que se vendió en tu caja</h2></div>
      <div class="datos"><div class="dato"><strong>${t.renovaciones}</strong><span>Renovaciones</span></div><div class="dato"><strong>${t.nuevos}</strong><span>Socios nuevos</span></div><div class="dato"><strong>${t.largos}</strong><span>Planes de 3 meses o más</span></div><div class="dato"><strong>${t.mostrador}</strong><span>Ventas de mostrador</span></div></div>
      ${barrasProductos(t)}
      <div class="dias-venta">${filas.map(f => `<div class="dia-venta"><b>${ddmm(f.fecha)}</b><span>${esc(queVendio(sumarVentas([f])))}</span></div>`).join('')}</div></section>`;
  }

  // ---------- Sede ----------

  function bloqueStock(S) {
    const lista = (S.stock || []).filter(f => f.sede === S.sede);
    if (!lista.length) return '';
    return `<details class="grupo"><summary><h2>📦 Stock</h2></summary><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Sede</th><th>Producto</th><th>Hay</th><th>Contó</th><th>Fecha</th></tr></thead><tbody>${lista.map(f => `<tr><td>${esc(SEDES[f.sede] || f.sede)}</td><td>${esc(f.producto)}</td><td class="num"><b>${esc(f.cantidad)}</b></td><td>${esc(f.nombre)}</td><td>${ddmm(f.fecha)}</td></tr>`).join('')}</tbody></table></div></details>`;
  }

  // Beneficio autorizado: va primero (después de la apertura) hasta que alguien de la sede le avise al socio
  const primerNombre = n => { const x = String(n).trim().split(/\s+/)[0].toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); };
  const mensajeBeneficio = b => b.tipo === 'constancia' ? `¡Hola ${primerNombre(b.socio_nombre)}! 👋 Te escribimos de The Move Club ${SEDES[b.sede] || ''}.
¡Felicitaciones por tu constancia! 💪 Te ganaste un premio y podés elegir uno de estos combos:
☕ RELAX: café + botas = gratis
⚡ POWER: bebida + alfajor o bombones = $7.600
🔋 ENERGY: bebida + 1 barrita = $5.500
Además, en suplementos tenés 15% off.
Pasá por recepción y contanos cuál elegís. ¡Nos vemos en el gym!` : `¡Hola ${primerNombre(b.socio_nombre)}! 👋 Te escribimos de The Move Club ${SEDES[b.sede] || ''}.
¡Gracias por traer a ${primerNombre(b.nuevo_socio)} a entrenar con nosotros! 💪 Por eso tenés un beneficio: en tu próxima renovación, contratando el plan de 3 meses, pagás 2.
Cuando vengas a renovar, avisanos en recepción y te lo aplicamos. ¡Nos vemos en el gym!`;

  function bandaAvisarBeneficio() {
    const lista = (E.dia && E.dia.beneficios_avisar) || [];
    if (!lista.length || E.filtro === 'hechas') return '';
    return `<section class="grupo avisar-beneficio"><h2>🎁 Avisar beneficio autorizado <span class="cuenta">${lista.length}</span></h2>
      <p class="intro-grupo">Copiá el mensaje, envialo desde el celular laboral y tocá «Ya le avisé». Con que lo haga una persona de recepción alcanza.</p>
      ${lista.map(b => `<article class="tarjeta"><div class="cabeza" style="display:grid;gap:6px;padding:14px 18px">
        <span class="socio">${esc(b.socio_nombre)}</span>
        <span class="situacion">${b.tipo === 'constancia' ? 'Premio a la constancia' : 'Trajo a ' + esc(b.nuevo_socio)} · autorizado el ${ddmm(b.autorizado)}</span>
        <p class="mensaje-listo">${esc(mensajeBeneficio(b))}</p></div>
        <div class="fila-accion"><button class="boton claro" data-accion="ben-copiar" data-id="${esc(b.id)}">📋 Copiar mensaje</button><button class="boton verde" data-accion="ben-avisado" data-id="${esc(b.id)}">Ya le avisé</button></div></article>`).join('')}</section>`;
  }

  // Solo llegan a Lucía y Emanuel
  function bloqueBeneficios(S) {
    const lista = S.beneficios || [];
    if (!lista.length) return '';
    const fila = b => `<article class="tarjeta"><div class="cabeza" style="display:grid;gap:2px;padding:12px 14px">
        <span class="socio">${nomSocio(b)}</span>
        <span class="profe">${b.tipo === 'referido' ? `Trajo a ${esc(b.nuevo_socio)}: en su próxima renovación de 3 meses paga 2` : `Constancia: ${esc(b.detalle)}`} · ${esc(SEDES[b.sede] || b.sede)}${b.detalle && b.tipo === 'referido' ? ' · ' + esc(b.detalle) : ''}</span>
        </div>
        <div class="fila-accion">${b.estado === 'pendiente'
    ? `<button class="boton verde" data-accion="beneficio" data-id="${esc(b.id)}" data-estado="aprobada">Autorizar</button><button class="boton claro" data-accion="beneficio" data-id="${esc(b.id)}" data-estado="rechazada">Rechazar</button>`
    : `<button class="boton verde" data-accion="beneficio" data-id="${esc(b.id)}" data-estado="aplicada">Cupón creado en MOVE</button>`}</div></article>`;
    const grupo = (titulo, filas) => filas.length ? `<section class="grupo"><h2>${titulo} <span class="cuenta">${filas.length}</span></h2>${filas.map(fila).join('')}</section>` : '';
    // Solo los dudosos (pendientes). Los ya autorizados no se muestran más (Emanuel, 15/12/2026).
    return grupo('🎁 Reconocimientos para autorizar', lista.filter(b => b.estado === 'pendiente'));
  }

  // Coberturas y cambios de turno: son eventuales. Lo que se carga acá ajusta solo las horas de la liquidación del mes.
  function bloqueCoberturas() {
    const C = E.cob;
    if (!C) return '';
    const nombre = dni => (C.personas.find(p => p.dni === dni) || {}).nombre || '';
    const ed = C.coberturas.find(c => c.id === E.cobEditar);
    const sel = (a, b) => a === b ? ' selected' : '';
    const opciones = (vacio, elegido) => (vacio ? '<option value="">Nadie (horas extra)</option>' : '<option value="">Elegí…</option>') + C.personas.map(p => `<option value="${esc(p.dni)}"${sel(p.dni, elegido)}>${esc(p.nombre)}${tiene('admin') ? ' · ' + esc(SEDES[p.sede] || '') : ''}</option>`).join('');
    const lista = C.coberturas.map(c => `<div class="fila-cob"><span><b>${esc(c.cubre)}</b> ${c.titular ? 'cubrió a <b>' + esc(c.titular) + '</b>' : 'hizo horas extra'} · ${ddmm(c.fecha)} · ${String(c.horas).replace('.', ',')} h · ${esc(c.motivo || '')}${c.titular && !c.descuenta ? ' · con goce' : ''}${c.nota ? ' · ' + esc(c.nota) : ''}</span>
      ${c.de_vacaciones ? '<span class="aclara">Sale de Vacaciones y reemplazos</span>' : `<span class="botones"><button class="chip" data-accion="cob-editar" data-id="${esc(c.id)}">Editar</button> <button class="chip" data-accion="cob-borrar" data-id="${esc(c.id)}">Quitar</button></span>`}</div>`).join('');
    return `<section class="grupo"><h2>🔁 Coberturas y cambios de turno <span class="cuenta">${C.coberturas.length}</span></h2>
      <p class="bajada">Cuando alguien cubre a otra persona o cambia el horario por un día. Se suma a quien cubre y se descuenta a quien faltó, y la liquidación del mes se ajusta sola. Es eventual: no cambia el horario fijo de nadie. Las vacaciones y licencias pagas cargadas en Vacaciones se pagan siempre: esos días no se le descuenta nada a quien faltó.</p>
      ${ed ? `<p class="aclara"><b>Estás editando la cobertura del ${ddmm(ed.fecha)}.</b> Cambiá lo que haga falta y guardá.</p>` : ''}
      <form data-form="cob-guardar" class="liq-fila"${ed ? ` data-id="${esc(ed.id)}"` : ''}>
        <label class="campo">Día<input name="fecha" type="date" value="${esc(ed ? ed.fecha : C.hoy)}" required></label>
        <label class="campo">Quién cubrió<select name="cubre" required>${opciones(false, ed && ed.cubre_dni)}</select></label>
        <label class="campo">A quién cubrió<select name="titular">${opciones(true, ed && ed.titular_dni)}</select></label>
        <label class="campo">Horas<input name="horas" type="number" step="0.5" min="0.5" max="16" value="${ed ? ed.horas : 6}" inputmode="decimal" required></label>
        <label class="campo">Motivo<select name="motivo">${C.motivos.map(m => `<option${sel(m, ed && ed.motivo)}>${esc(m)}</option>`).join('')}</select></label>
        <label class="campo">Nota<input name="nota" maxlength="200" placeholder="Opcional" value="${esc(ed ? ed.nota || '' : '')}"></label>
        <label class="campo"><span><input name="goce" type="checkbox"${ed && ed.titular_dni && !ed.descuenta ? ' checked' : ''}> Se le paga igual a quien faltó</span></label>
        <div class="botones"><button class="boton verde">${ed ? 'Guardar cambios' : 'Guardar cobertura'}</button>${ed ? ' <button type="button" class="boton claro" data-accion="cob-cancelar">Cancelar</button>' : ''}</div></form>
      ${lista ? `<div class="lista-cob">${lista}</div>` : '<div class="vacio">No hay coberturas cargadas este mes.</div>'}</section>`;
  }

  // A quién se le puede pasar una tarea: la gente de la sede y, aparte, las demás sedes
  function opcionesDestino(S, actual) {
    const lista = (S.destinos || S.personas.map(p => ({ dni: p.dni, nombre: p.nombre, sede: S.sede }))).filter(p => p.dni !== actual);
    const grupo = (rotulo, ps) => ps.length ? `<optgroup label="${esc(rotulo)}">${ps.map(p => `<option value="${esc(p.dni)}">Pasar a ${esc(p.nombre)}</option>`).join('')}</optgroup>` : '';
    return grupo('De ' + (SEDES[S.sede] || 'esta sede'), lista.filter(p => p.sede === S.sede))
      + Object.keys(SEDES).filter(k => k !== S.sede).map(k => grupo('De ' + SEDES[k], lista.filter(p => p.sede === k))).join('');
  }

  function vistaSede() {
    if (E.personaDni) return vistaPersona();
    const selector = tiene('admin') ? `<div class="filtros">${Object.keys(SEDES).map(k => `<button class="chip" data-accion="sede-elegir" data-s="${k}" aria-pressed="${E.sedeElegida === k}">${SEDES[k]}</button>`).join('')}</div>` : '';
    if (!E.sede) return selector + '<div class="cargando">Cargando la sede…</div>';
    const S = E.sede;
    const nombre = dni => (S.personas.find(p => p.dni === dni) || {}).nombre || 'Otra persona';
    const aclaracion = '<p class="bajada">“Le quedan hoy” son las de hoy y las que arrastra de días anteriores. “Próximos días” son las del resto de la semana, que todavía no le tocan.</p>';
    const personas = S.personas.length ? aclaracion + `<div class="personas">${S.personas.map(p => `<div class="persona ${p.en_vivo ? 'vivo-' + esc(p.en_vivo.color) : ''}"><b>${esc(p.nombre)}</b><span class="turno">${esc(TURNOS[p.turno] || '')}</span>${(p.cubre_a || []).length ? `<span class="de-cobertura">🔁 Cubre a ${esc(p.cubre_a.join(' y '))}: hace sus tareas</span>` : ''}${p.en_vivo ? `<span class="en-vivo">${p.en_vivo.color === 'rojo' ? '🔴' : p.en_vivo.color === 'verde' ? '🟢' : '⚪'} ${esc(p.en_vivo.texto)}</span>` : ''}${p.uso_hoy && p.uso_hoy.con_senal ? `<span class="uso-hoy">Hoy: ${horas(p.uso_hoy.activo)} usando la app · ${horas(p.uso_hoy.completando)} completando</span>` : ''}
        <div class="cifras"><div class="${p.meta && p.hechas_hoy >= p.meta ? 'bien' : ''}"><strong>${p.hechas_hoy}${p.meta ? '/' + p.meta : ''}</strong><span>Hechas hoy${p.meta ? ' · meta' : ''}</span></div><div class="${p.pendientes_hoy > 15 ? 'mal' : ''}"><strong>${p.pendientes_hoy}</strong><span>Le quedan hoy</span></div><div><strong>${p.hechas_semana}</strong><span>Hechas esta semana</span></div><div><strong>${p.proximos_dias}</strong><span>Próximos días</span></div></div>
        ${p.en_espera ? `<span class="aclara">Dejó ${p.en_espera} ${p.en_espera === 1 ? 'tarea' : 'tareas'} esperando una confirmación: no le cuentan como pendientes.</span>` : ''}
        ${p.esperan_move ? `<span class="aclara">Además tiene ${p.esperan_move} ${p.esperan_move === 1 ? 'tarea que espera' : 'tareas que esperan'} a MOVE: no le cuentan como pendientes.</span>` : ''}
        ${p.atrasadas ? `<span class="aclara">De lo que le queda hoy, ${p.atrasadas === 1 ? '1 viene atrasada de días anteriores' : p.atrasadas + ' vienen atrasadas de días anteriores'}.</span>` : ''}
        <button class="chip ver-lista" data-accion="ver-persona" data-dni="${esc(p.dni)}">Ver su lista</button></div>`).join('')}</div>`
      : '<div class="vacio">No hay recepcionistas cargados en esta sede.</div>';
    const alertas = S.alertas.length ? S.alertas.map((t, i) => `<article class="tarjeta" style="--i:${i}">
        <div class="cabeza" style="display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:12px 14px">
          <span class="socio">${nomSocio(t)}</span><span class="estado atrasada">${t.dias_pendiente} días</span>
          <span class="profe">${esc(t.tipo)} · tiene ${esc(t.asignado_nombre || nombre(t.asignado_dni))}</span>
          <span class="accion">${conLinks(t.accion)}</span></div>
        <div class="fila-accion"><select data-reasignar="${esc(t.id)}" aria-label="Pasar a">${opcionesDestino(S, t.asignado_dni)}</select>
          <button class="boton claro" data-accion="reasignar" data-id="${esc(t.id)}">Reasignar</button></div></article>`).join('')
      : '<div class="vacio">Sin tareas atrasadas. Todo al día.</div>';
    const garantias = S.garantias.length ? S.garantias.map(g => `<article class="tarjeta">
        <div class="cabeza" style="display:grid;gap:2px;padding:12px 14px"><span class="socio">${nomSocio(g)}</span>
          <span class="profe">Profe: ${esc(g.profe || '—')} · registró ${esc(nombre(g.registra_dni))} el ${ddmm(g.ts.slice(0, 10))}</span>
          <span class="situacion">“${esc(g.motivo)}”</span></div>
        <div class="fila-accion"><input data-comentario="${esc(g.id)}" placeholder="Comentario (opcional)">
          <button class="boton verde" data-accion="decidir" data-id="${esc(g.id)}" data-estado="aprobada">Regalar el mes siguiente</button>
          <button class="boton claro" data-accion="decidir" data-id="${esc(g.id)}" data-estado="rechazada">Rechazar</button></div></article>`).join('')
      : '<div class="vacio">No hay pedidos de garantía pendientes.</div>';
    return `${selector}<h1 class="titulo">${esc(SEDES[S.sede])} <span>·</span> ${esc(tituloDia(S.hoy))}</h1>
      <p class="bajada">Avance del equipo, ventas, tareas atrasadas y pedidos de garantía.</p>
      ${(S.pedidos_sin_responder || []).length ? `<div class="alerta-roja">⏳ Pedidos de venta sin responder: ${S.pedidos_sin_responder.map(p => `<b>${esc(p.nombre.split(' ')[0])}</b> ${p.total} (${p.dias ? `el más viejo hace ${p.dias} ${p.dias === 1 ? 'día' : 'días'}` : 'de hoy'})`).join(' · ')}. Mientras tanto, esas ventas no figuran en los números de quien las vendió.</div>` : ''}
      ${S.personas.some(p => p.en_vivo && p.en_vivo.color === 'rojo') ? `<div class="alerta-roja">🔴 Para mirar: ${S.personas.filter(p => p.en_vivo && p.en_vivo.color === 'rojo').map(p => esc(p.nombre.split(' ')[0])).join(', ')}</div>` : ''}
      ${bloqueBeneficios(S)}
      ${personas}
      ${bloqueVentasLargasSede(S)}
      ${bloqueVentas(S)}
      ${bloqueStock(S)}
      <section class="grupo"><h2>Atrasadas, 2 días o más <span class="cuenta">${S.alertas.length}</span></h2>${alertas}</section>
      <section class="grupo"><h2>Garantía de atención <span class="cuenta">${S.garantias.length}</span></h2><div class="frase">${esc(FRASE_GARANTIA)}</div><p class="bajada" style="margin-top:8px">Se regala el mes siguiente. Decide el responsable de sede.</p>${garantias}</section>`;
  }

  // ---------- Equipo (admin) ----------

  function vistaAdmin() {
    if (!E.usuarios) return '<div class="cargando">Cargando el equipo…</div>';
    const filas = E.usuarios.map(u => `<tr>
      <td><b>${esc(u.nombre)}</b><br><span class="profe">${esc(SEDES[u.sede] || u.sede)} · ${esc(TURNOS[u.turno] || u.turno)}</span></td>
      <td>${esc(u.roles.join(', '))}</td>
      <td>${u.activo ? (u.bloqueado ? '<span class="estado atrasada">Bloqueado</span>' : '<span class="estado hecha">Activo</span>') : '<span class="estado">Inactivo</span>'}</td>
      <td style="white-space:nowrap">${u.roles.indexOf('admin') >= 0 ? '' : `<button class="boton claro" data-accion="permisos" data-dni="${esc(u.dni)}">👁 Qué ve${(u.ocultas || []).length ? ' (' + u.ocultas.length + ' sin ver)' : ''}</button> `}<button class="boton claro" data-accion="nuevo-pin" data-dni="${esc(u.dni)}" data-nombre="${esc(u.nombre)}">Nuevo PIN</button>
        ${u.roles.indexOf('coordinador') >= 0 && u.roles.indexOf('admin') < 0 ? `<button class="boton claro" data-accion="lectura" data-dni="${esc(u.dni)}" data-nombre="${esc(u.nombre)}" data-activa="${u.lectura ? '0' : '1'}">🔎 Consulta desde Claude: ${u.lectura ? 'sí' : 'no'}</button>${u.lectura ? ` <button class="boton claro" data-accion="lectura-sedes" data-dni="${esc(u.dni)}" data-nombre="${esc(u.nombre)}" data-todas="${u.lectura_todas ? '0' : '1'}">🏠 Consulta: ${u.lectura_todas ? 'todas las sedes' : 'solo su sede'}</button>` : ''}` : ''}
        <button class="boton claro" data-accion="activo" data-dni="${esc(u.dni)}" data-nombre="${esc(u.nombre)}" data-activo="${u.activo ? '0' : '1'}">${u.activo ? 'Desactivar' : 'Activar'}</button></td></tr>`).join('');
    return `<h1 class="titulo">Equipo <span>·</span> ${E.usuarios.length}</h1>
      <p class="bajada">Con <b>👁 Qué ve</b> elegís las pestañas de cada persona. Con <b>🔎 Consulta desde Claude</b> le das a coordinación un acceso de solo lectura (vos ya lo tenés).</p>
      <p class="bajada">El PIN nuevo se muestra una sola vez: anotalo y entregáselo a la persona. En su primer ingreso lo cambia.</p>
      <div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Persona</th><th>Roles</th><th>Estado</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>`;
  }

  // Panel de accesos: una casilla por cada pestaña que le da su rol. "Mis tareas" no se puede sacar.
  function dialogoPermisos(dni) {
    const u = E.usuarios.find(x => x.dni === dni);
    if (!u) return;
    const casillas = pestanasDeRol(u.roles).filter(x => x[0] !== 'hoy').map(([k, t, g]) =>
      `<label class="visto"><input type="checkbox" value="${k}" ${(u.ocultas || []).indexOf(k) < 0 ? 'checked' : ''}> ${k === 'chat' ? '💬 Mensajes' : t} <span class="aclara">${esc(g)}</span></label>`).join('');
    dialogo(`<h3>Qué ve ${esc(u.nombre)}</h3>
      <p>Tildado: lo ve. Destildá lo que no querés que vea. Le cambia la próxima vez que entre.</p>
      ${casillas}
      <div class="botones"><button class="boton claro" id="perm-no">Cancelar</button><button class="boton" id="perm-ok">Guardar</button></div>`, d => {
      d.querySelector('#perm-no').addEventListener('click', () => d.close());
      d.querySelector('#perm-ok').addEventListener('click', async ev => {
        ev.target.disabled = true;
        const ocultas = [...d.querySelectorAll('input:not(:checked)')].map(c => c.value);
        try { await cliente.llamar('usuario_permisos', { dni: dni, ocultas: ocultas }); d.close(); aviso('Guardado'); cargarVista(); }
        catch (e) { ev.target.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
      });
    });
  }

  // ---------- Diálogos ----------

  // Profe de vacaciones / licencia: deja de ofrecerse para agendar esos días (solo la agenda; no toca liquidación ni tareas)
  async function dialogoProfeFuera(fecha, sedePedida, sedesTxt) {
    const sedes = String(sedesTxt || 'puelo').split(',').filter(Boolean);
    const propia = sedes.indexOf(cliente.sesion().sede) >= 0 ? cliente.sesion().sede : sedes[0];
    let sede = sedes.indexOf(sedePedida) >= 0 ? sedePedida : propia;
    const d = dialogo('<h3>Profe de vacaciones</h3><div class="cargando">Cargando…</div>');
    const pintar = async () => {
      let r;
      try { r = await cliente.llamar('agenda_bloqueos_ver', { sede: sede }); } catch (e) { d.close(); aviso(PulsoApi.mensaje(e.codigo || e.message), true); return; }
      const lista = r.bloqueos.length ? `<ul class="cal-turnos">${r.bloqueos.map(b => `<li class="cal-turno"><span><b>${esc(b.profe)}</b> · del ${esc(ddmm(b.desde))} al ${esc(ddmm(b.hasta))}${b.nota ? ' · ' + esc(b.nota) : ''}</span><span class="cal-acciones"><button class="boton claro cal-mini" data-quitar="${esc(b.id)}">Quitar</button></span></li>`).join('')}</ul>` : '<p class="aclara">No hay profes de vacaciones cargados en esta sede.</p>';
      d.querySelector('.dentro').innerHTML = `<h3>Profe de vacaciones</h3>
        <p class="bajada" style="margin:0">Mientras esté cargado, ese profe no aparece para agendar evaluaciones. Lo ya agendado no se mueve solo: se avisa cuántos turnos caen en esos días.</p>
        ${sedes.length > 1 ? `<label class="campo">Sede<select name="sede">${sedes.map(s => `<option value="${esc(s)}" ${s === sede ? 'selected' : ''}>${esc(SEDES[s] || s)}</option>`).join('')}</select></label>` : ''}
        ${lista}
        <form class="marca-form" style="border:0;padding:0">
          <label class="campo">Profe<select name="profe" required>${r.profes.map(p => `<option value="${esc(p.dni)}">${esc(p.nombre)}</option>`).join('')}</select></label>
          <label class="campo">Desde<input name="desde" type="date" value="${esc(fecha)}" required></label>
          <label class="campo">Hasta<input name="hasta" type="date" value="${esc(fecha)}" required></label>
          <label class="campo">Nota <span class="opcional">(opcional)</span><input name="nota" maxlength="120" placeholder="Vacaciones, licencia…"></label>
          <div class="botones"><button class="boton verde">Cargar</button><button type="button" class="boton claro" data-cerrar>Cerrar</button></div>
        </form>`;
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const cs = d.querySelector('[name=sede]'); if (cs) cs.onchange = () => { sede = cs.value; pintar(); };
      d.querySelectorAll('[data-quitar]').forEach(b => { b.onclick = async () => {
        if (!confirm('¿Quitar estas vacaciones? El profe vuelve a ofrecerse para agendar.')) return;
        try { await cliente.llamar('agenda_bloqueo_guardar', { borrar: b.dataset.quitar }); aviso('✅ Quitado.'); pintar(); } catch (e) { aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
      }; });
      const f = d.querySelector('form');
      f.onsubmit = async ev => {
        ev.preventDefault();
        const v = k => f.querySelector('[name=' + k + ']').value;
        if (v('hasta') < v('desde')) { aviso('"Hasta" no puede ser antes de "desde".', true); return; }
        try {
          const g = await cliente.llamar('agenda_bloqueo_guardar', { sede: sede, profe_dni: v('profe'), desde: v('desde'), hasta: v('hasta'), nota: v('nota') });
          aviso(g.afectados.length ? `✅ Cargado. Ojo: ya tiene ${g.afectados.length} turno${g.afectados.length === 1 ? '' : 's'} agendado${g.afectados.length === 1 ? '' : 's'} esos días (${g.afectados.map(t => ddmm(t.fecha) + ' ' + t.hora + ' ' + t.socio).join(', ')}). Hay que reprogramarlos.` : '✅ Cargado. Ya no se le agenda en esos días.');
          pintar();
        } catch (e) { aviso(e.codigo === 'ya_anotado' ? 'Ese profe ya tiene vacaciones cargadas que se pisan con esas fechas.' : PulsoApi.mensaje(e.codigo || e.message), true); }
      };
    };
    pintar();
  }

  // Reservar una evaluación: tipo → hora libre de un profe → socio
  function dialogoTurno(fecha, sedePedida, sedesTxt) {
    const sedes = String(sedesTxt || 'puelo').split(',').filter(Boolean);
    const propia = sedes.indexOf(cliente.sesion().sede) >= 0 ? cliente.sesion().sede : sedes[0];
    let sede = sedes.indexOf(sedePedida) >= 0 ? sedePedida : propia;
    const d = dialogo(`<h3>Reservar evaluación</h3>
      <form class="marca-form" style="border:0;padding:0">
        <p class="bajada" style="margin:0">${esc(ddmm(fecha))}</p>
        <label class="campo">Sede<select name="sede">${sedes.map(s => `<option value="${esc(s)}" ${s === sede ? 'selected' : ''}>${esc(SEDES[s] || s)}</option>`).join('')}</select></label>
        <label class="campo">Qué es<select name="tipo"><option value="reevaluacion">Reevaluación (30 min · 1 punto)</option><option value="ingreso">Evaluación de ingreso (60 min · 2 puntos)</option></select></label>
        <label class="campo">Profe y hora<select name="hueco" required><option value="">Cargando…</option></select><span class="aclara" data-cupo></span></label>
        <label class="campo" data-otra-hora hidden>Hora exacta <span class="opcional">(Santiago, Daniel y la nutricionista pueden a cualquier hora)</span><input name="hora_libre" type="time" step="60"></label>
        <div class="ag-aviso" data-aviso-cupo role="alert" hidden></div>
        <label class="campo">Socio<input name="socio" autocomplete="off" required placeholder="Escribí el nombre"><span class="aclara" data-ayuda-socio></span></label>
        <div class="ag-sugs" data-sugs hidden></div>
        <label class="campo" data-telefono hidden>Celular <span class="opcional">(obligatorio)</span><input name="telefono" type="tel" inputmode="tel" autocomplete="off" placeholder="Con código de área, ej. 2944 123456"></label>
        <label class="campo">Nota <span class="opcional">(opcional)</span><input name="nota" maxlength="200"></label>
        <div class="botones"><button class="boton verde">Reservar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
      </form>`);
    const form = d.querySelector('form'), hueco = form.querySelector('[name=hueco]'), porNombre = {};
    d.querySelector('[data-cerrar]').onclick = () => d.close();
    // Recomendación (no bloquea): el profe elegido ya tiene varias evaluaciones ese día
    let delDia = [];
    const recomendacion = () => {
      const p = delDia.find(x => x.dni === String(hueco.value).split('|')[0]);
      if (!p || p.libre || !(p.lleno || (p.turnos || []).length >= 3)) return '';      // quienes tienen hora libre se arreglan solos: sin recomendación de cupo
      const horas = p.turnos.map(t => t.hora + (t.sede ? ' en ' + (SEDES[t.sede] || t.sede) : '')).join(', ');
      return `${p.nombre.split(' ')[0]} ya tiene ${p.turnos.length} ${p.turnos.length === 1 ? 'evaluación' : 'evaluaciones'} ese día (${horas})${p.lleno ? ' y llegó a su cupo recomendado' : ''}. Podés reservar igual; si se puede, ofrecé ${delDia.some(x => x.dni !== p.dni && (x.horas || []).length) ? 'otro profe u otro día' : 'otro día'}, o hablá con el profe para ver si puede tomar la evaluación.`;
    };
    const avisarCupo = () => {
      const caja = d.querySelector('[data-aviso-cupo]'), t = recomendacion();
      caja.textContent = t ? '⚠️ ' + t : '';
      caja.hidden = !t;
    };
    // quienes tienen hora libre (Santiago, la nutricionista): además de las horas de la lista, se puede escribir cualquier otra
    const otraHora = () => { d.querySelector('[data-otra-hora]').hidden = String(hueco.value).split('|')[1] !== 'otra'; };
    hueco.addEventListener('change', () => { avisarCupo(); otraHora(); });
    const cargarHuecos = async () => {
      hueco.innerHTML = '<option value="">Cargando…</option>';
      delDia = []; avisarCupo();
      try {
        const r = await cliente.llamar('agenda_dia', { fecha: fecha, sede: sede, tipo: form.querySelector('[name=tipo]').value });
        const PREF = { p1: '★ preferida', p2: 'segunda opción', turno: 'en su turno' };
        delDia = r.profes;
        const grupos = r.profes.filter(p => p.horas.length).map(p => `<optgroup label="${esc(p.nombre)}${p.tope ? ` · ${p.usados} de ${p.tope} puntos` : ''}${p.lleno ? ' · ⚠️ cupo completo' : ''}${p.libre ? ' · cualquier hora' : ''}">${p.horas.map(h => `<option value="${esc(p.dni)}|${h.hora}">${h.hora} · ${esc(p.nombre.split(' ')[0])} · ${p.libre ? 'hora libre' : PREF[h.pref]}${h.evitar ? ' · ⚠️ mejor no' : ''}</option>`).join('')}${p.libre ? `<option value="${esc(p.dni)}|otra">Otra hora (la escribo) · ${esc(p.nombre.split(' ')[0])}</option>` : ''}</optgroup>`).join('');
        hueco.innerHTML = grupos ? '<option value="">Elegí…</option>' + grupos : '<option value="">No hay horas libres</option>';
        otraHora();
        d.querySelector('[data-cupo]').textContent = grupos ? '' : (r.motivo || 'No quedan horas libres ese día. Probá otro día.');
      } catch (e) { falla(e); }
    };
    // Ingreso: todavía no es socio → nombre libre y celular obligatorio. Reevaluación: se elige de los socios de la sede.
    const esIngreso = () => form.querySelector('[name=tipo]').value === 'ingreso';
    const ajustarTipo = () => {
      const ing = esIngreso();
      form.querySelector('[data-telefono]').hidden = !ing;
      form.querySelector('[name=telefono]').required = ing;
      form.querySelector('[data-ayuda-socio]').textContent = ing ? 'Nombre y apellido de quien viene a evaluarse.' : 'Elegí al socio de la lista. Si no aparece (por ejemplo, está de baja), escribí nombre y apellido.';
      form.querySelector('[name=socio]').placeholder = ing ? 'Nombre y apellido' : 'Escribí el nombre y elegilo de la lista';
    };
    form.querySelector('[name=tipo]').onchange = () => { ajustarTipo(); cargarHuecos(); cargarSocios(); };
    // Buscador tolerante: encuentra «Fontosi» aunque el socio se llame «Fantozzi» (mismo sonido, letras distintas)
    let listaSocios = [];
    const sonido = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zñ ]/g, ' ')
      .replace(/ph/g, 'f').replace(/qu/g, 'c').replace(/ll/g, 'y').replace(/[kq]/g, 'c').replace(/[zs]/g, 's').replace(/v/g, 'b').replace(/h/g, '').replace(/(.)+/g, '$1');
    const distancia = (a, b) => {
      const m = []; for (let i = 0; i <= a.length; i++) { m[i] = [i]; } for (let j = 1; j <= b.length; j++) { m[0][j] = j; }
      for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return m[a.length][b.length];
    };
    const coincide = (q, palabras) => palabras.some(w => w.indexOf(q) === 0 || (q.length >= 3 && w.indexOf(q) >= 0) || (q.length >= 4 && distancia(q, w.slice(0, q.length + 1)) <= (q.length >= 6 ? 2 : 1)) || (q.length >= 4 && distancia(q, w) <= (q.length >= 6 ? 2 : 1)));
    const mostrarSugerencias = () => {
      const caja = form.querySelector('[data-sugs]'), escrito = form.querySelector('[name=socio]').value.trim();
      const qs = sonido(escrito).split(' ').filter(Boolean);
      if (esIngreso() || !qs.length || porNombre[escrito.toLowerCase()]) { caja.hidden = true; return; }
      const hallados = listaSocios.filter(x => { const pal = sonido(x.etiqueta).split(' ').filter(Boolean); return qs.every(q => coincide(q, pal)); }).slice(0, 8);
      caja.innerHTML = hallados.map(x => `<button type="button" class="ag-sug" data-v="${esc(x.etiqueta)}">${esc(x.etiqueta)}</button>`).join('');
      caja.hidden = !hallados.length;
      caja.querySelectorAll('.ag-sug').forEach(b => { b.onclick = () => { form.querySelector('[name=socio]').value = b.dataset.v; caja.hidden = true; }; });
    };
    form.querySelector('[name=socio]').addEventListener('input', mostrarSugerencias);
    const cargarSocios = () => {
      Object.keys(porNombre).forEach(k => { delete porNombre[k]; });
      listaSocios = [];
      if (esIngreso()) return;
      sociosDeSede(sede).then(r => {
        const rep = {};
        r.socios.forEach(s => { rep[s.nombre] = (rep[s.nombre] || 0) + 1; });
        const etiqueta = s => (rep[s.nombre] > 1 ? `${s.nombre} (n.° ${s.socio_id})` : s.nombre);
        r.socios.forEach(s => { porNombre[etiqueta(s).toLowerCase()] = s; });
        listaSocios = r.socios.map(s => ({ etiqueta: etiqueta(s) }));
        mostrarSugerencias();
      }).catch(falla);
    };
    form.querySelector('[name=sede]').onchange = ev => { sede = ev.target.value; cargarHuecos(); cargarSocios(); };
    ajustarTipo();
    cargarHuecos();
    cargarSocios();
    form.onsubmit = async ev => {
      ev.preventDefault();
      const f = new FormData(form), escrito = String(f.get('socio')).trim(), s = porNombre[escrito.toLowerCase()];
      const [profe, horaElegida] = String(f.get('hueco')).split('|');
      const hora = horaElegida === 'otra' ? String(f.get('hora_libre') || '') : horaElegida;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) { aviso('Elegí la hora.', true); return; }
      if (esIngreso()) {
        if (escrito.split(/\s+/).length < 2) { aviso('Hace falta nombre y apellido.', true); return; }
        if (String(f.get('telefono') || '').replace(/\D/g, '').length < 8) { aviso('El celular es obligatorio en una evaluación de ingreso.', true); return; }
      } else if (!s && escrito.split(/\s+/).length < 2) { aviso('Elegí al socio de la lista o escribí nombre y apellido.', true); return; }
      const nota = recomendacion();
      const quien = !esIngreso() && s ? s.nombre : escrito;
      const datos = { fecha: fecha, sede: sede, tipo: f.get('tipo'), hora: hora, profe_dni: profe, socio_id: !esIngreso() && s ? s.socio_id : '', socio_nombre: quien, telefono: esIngreso() ? String(f.get('telefono')).trim() : '', nota: String(f.get('nota') || '') };
      const p = delDia.find(x => x.dni === profe);
      d.close();      // no se espera al servidor (Emanuel, 17/12/2026): se ve «guardando» y se graba por detrás
      guardarTurno(datos, p ? p.nombre : '', nota);
    };
  }

  // La lista de socios de la sede se pide una sola vez por ratito: abrir el cuadro de nuevo no espera
  const SOCIOS_SEDE = {};
  function sociosDeSede(sede) {
    const c = SOCIOS_SEDE[sede];
    if (c && Date.now() - c.cuando < 10 * 60 * 1000) return c.pedido;
    const pedido = cliente.llamar('agenda_socios', { sede: sede });
    SOCIOS_SEDE[sede] = { cuando: Date.now(), pedido: pedido };
    pedido.catch(() => { delete SOCIOS_SEDE[sede]; });
    return pedido;
  }

  // Editar un turno mal cargado: nombre, celular y nota; día, hora y profe, con «Reprogramar»
  function dialogoEditar(id) {
    const t = E.cal && (E.cal.turnos || []).find(x => x.id === id);
    if (!t) return;
    const mover = (t.estado === 'agendado' || t.estado === 'no_vino') && (E.cal.agenda_sedes || []).indexOf(t.sede) >= 0;
    dialogo(`<h3>Editar reserva</h3><p class="aclara">${ddmm(t.fecha)} a las ${esc(t.hora)} con ${esc(t.profe)}</p>
      <form class="ag-form">
        <label class="campo">Nombre y apellido<input name="nombre" required maxlength="80" value="${esc(t.socio)}"></label>
        <label class="campo">Celular<input name="telefono" type="tel" inputmode="tel" value="${esc(t.telefono || '')}"></label>
        <label class="campo">Nota <span class="opcional">(opcional)</span><input name="nota" maxlength="200" value="${esc(t.nota || '')}"></label>
        ${mover ? '<button type="button" class="boton claro" data-mover>Cambiar día, hora o profe</button>' : ''}
        <div class="botones"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
      </form>`, d => {
      const form = d.querySelector('form'), boton = form.querySelector('button.verde');
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const m = d.querySelector('[data-mover]'); if (m) m.onclick = () => { d.close(); dialogoReprogramar(id); };
      // Se ve corregido al instante y se confirma por detrás; si el servidor no lo acepta, vuelve como estaba (30/12/2026)
      form.onsubmit = async ev => {
        ev.preventDefault();
        const f = new FormData(form), nombre = String(f.get('nombre')).trim();
        const nuevo = { socio: nombre, telefono: String(f.get('telefono') || '').trim(), nota: String(f.get('nota') || '') };
        const antes = { socio: t.socio, telefono: t.telefono, nota: t.nota };
        const pedido = { id: id, socio_nombre: nombre, socio_id: nombre === t.socio ? t.socio_id : '', telefono: nuevo.telefono, nota: nuevo.nota };
        Object.assign(t, nuevo);
        d.close(); render(); aviso('Guardando…');
        try {
          await cliente.llamar('agenda_corregir', pedido);
          aviso('✅ Reserva corregida.'); cargarVista();
        } catch (e) { Object.assign(t, antes); render(); aviso(`No se guardó el cambio de ${antes.socio}.`, true); falla(e); }
      };
    });
  }

  // Reservas que se están grabando: se muestran en el calendario mientras tanto
  let GUARDANDO = [];
  let numeroGuardando = 0;
  const conGuardando = C => { C.turnos = (C.turnos || []).filter(t => !t.guardando).concat(GUARDANDO); return C; };
  window.addEventListener('beforeunload', ev => { if (GUARDANDO.length) { ev.preventDefault(); ev.returnValue = ''; } });

  async function guardarTurno(datos, profe, nota) {
    const cuando = `${ddmm(datos.fecha)} a las ${datos.hora}`;
    const temporal = { id: 'guardando-' + (++numeroGuardando), guardando: true, fecha: datos.fecha, hora: datos.hora, sede: datos.sede, tipo: datos.tipo, profe: profe, socio: '⏳ ' + datos.socio_nombre, estado: 'agendado', nota: datos.nota, mio: false, agendo: cliente.sesion().nombre };
    const pintarCal = () => { if (E.vista === 'cal' && E.cal) { conGuardando(E.cal); render(); } };
    const sacar = () => { GUARDANDO = GUARDANDO.filter(t => t !== temporal); };
    GUARDANDO.push(temporal); pintarCal();
    aviso(`Guardando la reserva de ${datos.socio_nombre}…`);
    try {
      let g;
      try { g = await cliente.llamar('agenda_guardar', datos); }
      catch (e) {
        if ((e.codigo || e.message) !== 'turno_repetido') throw e;
        if (!confirm(`${datos.socio_nombre} ya tiene un turno de este tipo más adelante. ¿Agregar otro el ${cuando}?`)) { sacar(); pintarCal(); aviso('No se agregó el turno.'); return; }
        g = await cliente.llamar('agenda_guardar', Object.assign({}, datos, { otro_mas: true }));
      }
      // queda como un turno más, con sus botones, sin esperar la recarga
      sacar();
      if (E.cal && E.cal.turnos) E.cal.turnos = E.cal.turnos.filter(t => t !== temporal && t.id !== g.id).concat(Object.assign({}, temporal, { id: g.id, guardando: false, socio: datos.socio_nombre, telefono: datos.telefono, socio_id: datos.socio_id }));
      pintarCal();
      aviso(`✅ Reservado: ${datos.socio_nombre}, ${cuando}.${nota ? ' ⚠️ ' + nota.split('. Podés')[0] + '.' : ''}`);
    } catch (e) {
      sacar(); pintarCal();
      aviso(`No se guardó la reserva de ${datos.socio_nombre}.`, true);
      const codigo = e.codigo || e.message;
      // ventana que hay que cerrar a mano: un aviso que se va solo se puede perder
      alert(`⚠️ No se guardó la reserva de ${datos.socio_nombre} (${cuando}).\n\n${PulsoApi.mensaje(codigo)}\n\nMirá el calendario y, si no está, cargala de nuevo.`);
      if (codigo === 'sin_sesion') { falla(e); return; }
    }
    if (E.vista === 'cal') cargarVista();
  }

  // Reprogramar un turno: solo se elige día, profesional y horario libre; el nombre, el celular y la nota pasan solos
  function dialogoReprogramar(id) {
    const t = E.cal && (E.cal.turnos || []).find(x => x.id === id);
    if (!t) return;
    const hoy = E.cal.hoy, finde = f => new Date(f + 'T12:00:00Z').getUTCDay() % 6 === 0;
    let inicial = t.fecha > hoy ? t.fecha : hoy;
    while (finde(inicial)) inicial = PulsoCalendario.sumar(inicial, 1);
    dialogo(`<h3>Reprogramar</h3><p><b>${esc(t.socio)}</b><br><span class="aclara">Ahora: ${ddmm(t.fecha)} a las ${esc(t.hora)} con ${esc(t.profe)} · ${esc(SEDES[t.sede] || t.sede)}</span></p>
      <form class="ag-form">
        <label class="campo">Día<input name="fecha" type="date" required min="${hoy}" value="${inicial}"></label>
        <label class="campo">Profesional<select name="profe" required></select></label>
        <label class="campo">Horario libre<select name="hora" required></select></label>
        <label class="campo" data-otra-hora hidden>Hora exacta <span class="opcional">(cualquier hora)</span><input name="hora_libre" type="time" step="60"></label>
        <p class="aclara" data-motivo></p>
        <div class="botones"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
      </form>`, d => {
      const form = d.querySelector('form'), dia = form.querySelector('[name=fecha]'), prof = form.querySelector('[name=profe]'), hora = form.querySelector('[name=hora]');
      const boton = form.querySelector('button.verde');
      let profes = [], quiero = t.profe, pedido = 0;
      const PREF = { p1: '★ preferida', p2: 'segunda opción', turno: 'en su turno' };
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      const horas = () => {
        const p = profes.find(x => x.dni === prof.value);
        // el mismo día, hora y profesional no es reprogramar
        const libres = p ? p.horas.filter(h => !(dia.value === t.fecha && p.nombre === t.profe && h.hora === t.hora)) : [];
        hora.innerHTML = libres.length ? '<option value="">Elegí…</option>' + libres.map(h => `<option value="${h.hora}">${h.hora} · ${p.libre ? 'hora libre' : PREF[h.pref]}${h.evitar ? ' · ⚠️ mejor no' : ''}</option>`).join('') + (p && p.libre ? '<option value="otra">Otra hora (la escribo)</option>' : '') : '<option value="">No hay horas libres</option>';
        otra();
      };
      const otra = () => { form.querySelector('[data-otra-hora]').hidden = hora.value !== 'otra'; };
      hora.onchange = otra;
      const cargar = async () => {
        const este = ++pedido;
        profes = []; prof.innerHTML = '<option value="">Cargando…</option>'; hora.innerHTML = ''; boton.disabled = true;
        d.querySelector('[data-motivo]').textContent = '';
        try {
          const r = await cliente.llamar('agenda_dia', { fecha: dia.value, sede: t.sede, tipo: t.tipo, reprograma: t.id });
          if (este !== pedido) return;      // cambiaron el día mientras cargaba
          profes = r.profes.filter(p => p.horas.length);
          prof.innerHTML = profes.length ? profes.map(p => `<option value="${esc(p.dni)}"${p.nombre === quiero ? ' selected' : ''}>${esc(p.nombre)}${p.lleno ? ' · ⚠️ cupo completo' : ''}</option>`).join('') : '<option value="">Nadie con horas libres</option>';
          d.querySelector('[data-motivo]').textContent = profes.length ? '' : (r.motivo || 'No quedan horas libres ese día. Probá otro día.');
          horas(); boton.disabled = !profes.length;
        } catch (e) { if (este === pedido) { prof.innerHTML = ''; falla(e); } }
      };
      dia.onchange = () => { if (dia.value) cargar(); };
      prof.onchange = () => { const p = profes.find(x => x.dni === prof.value); if (p) quiero = p.nombre; horas(); };
      form.onsubmit = async ev => {
        ev.preventDefault();
        const horaFinal = hora.value === 'otra' ? form.querySelector('[name=hora_libre]').value : hora.value;
        if (!horaFinal || !prof.value) { aviso('Elegí un horario.', true); return; }
        boton.disabled = true;
        try {
          const r = await cliente.llamar('agenda_reprogramar', { id: t.id, fecha: dia.value, hora: horaFinal, profe_dni: prof.value });
          d.close();
          aviso(`✅ Reprogramado: ${t.socio}, ${ddmm(r.fecha)} a las ${r.hora} con ${r.profe.split(' ')[0]}.`);
          cargarVista();
        } catch (e) { boton.disabled = false; falla(e); cargar(); }
      };
      cargar();
    });
  }

  // La grilla de horas para evaluar: cada toque cambia la marca. El profe marca preferencias; coordinación, bloqueos.
  async function dialogoFranjas(dni, origen, sedeElegida) {
    let r;
    try { r = await cliente.llamar('agenda_franjas_ver', Object.assign(dni ? { profe_dni: dni } : {}, sedeElegida ? { sede: sedeElegida } : {})); } catch (e) { falla(e); return; }
    const mia = r.profes.some(p => p.dni === r.profe_dni && p.nombre === cliente.sesion().nombre);
    origen = origen || (r.coord && !mia ? 'coord' : 'profe');
    const CICLO = origen === 'coord' ? ['', 'no', 'evitar'] : ['', 'p1', 'p2', 'evitar'];
    const TXT = { '': '', p1: '★ 1ª', p2: '2ª', evitar: '⚠️', no: '⛔' };
    const marcas = {};
    r.franjas.filter(f => f.origen === origen).forEach(f => { marcas[f.dia + '|' + f.hora] = f.tipo; });
    const horas = [].concat(...[7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map(n => [(n < 10 ? '0' : '') + n + ':00', (n < 10 ? '0' : '') + n + ':30']));
    const celda = (dia, h) => { const v = marcas[dia + '|' + h] || ''; return `<button type="button" class="fr-celda fr-${v || 'libre'}" data-k="${dia}|${h}" aria-label="${['lunes', 'martes', 'miércoles', 'jueves', 'viernes'][dia]} ${h}">${TXT[v]}</button>`; };
    const d = dialogo(`<h3>Horas para evaluar · ${esc(SEDES[r.sede] || r.sede)}</h3>
      ${r.coord && (r.sedes || []).length > 1 ? `<label class="campo">Sede<select data-sede>${r.sedes.map(s => `<option value="${esc(s)}" ${s === r.sede ? 'selected' : ''}>${esc(SEDES[s] || s)}</option>`).join('')}</select></label>` : ''}
      ${r.coord ? `<label class="campo">Profe<select data-profe>${r.profes.map(p => `<option value="${esc(p.dni)}" ${p.dni === r.profe_dni ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select></label>
      <label class="campo">Qué estás marcando<select data-origen><option value="profe" ${origen === 'profe' ? 'selected' : ''}>Preferencias del profe</option><option value="coord" ${origen === 'coord' ? 'selected' : ''}>Bloqueos de coordinación</option></select></label>` : ''}
      <p class="aclara">${origen === 'coord' ? 'Tocá cada hora: ⛔ no se puede agendar · ⚠️ mejor no.' : 'Tocá cada hora: ★ primera opción · 2ª segunda · ⚠️ mejor no. Si un día no marcás nada, se ofrece todo tu turno.'}</p>
      <div class="fr-grilla"><span></span>${['lun', 'mar', 'mié', 'jue', 'vie'].map(x => `<b>${x}</b>`).join('')}${horas.map(h => `<b>${h.slice(-2) === '30' ? h.slice(0, 5) : h.slice(0, 2) + ' h'}</b>${[0, 1, 2, 3, 4].map(dia => celda(dia, h)).join('')}`).join('')}</div>
      <div class="botones"><button type="button" class="boton verde" data-guardar>Guardar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>`);
    d.querySelector('[data-cerrar]').onclick = () => d.close();
    d.querySelectorAll('.fr-celda').forEach(b => { b.onclick = () => {
      const v = CICLO[(CICLO.indexOf(marcas[b.dataset.k] || '') + 1) % CICLO.length];
      marcas[b.dataset.k] = v; b.className = 'fr-celda fr-' + (v || 'libre'); b.textContent = TXT[v];
    }; });
    const sp = d.querySelector('[data-profe]'), so = d.querySelector('[data-origen]');
    const ss = d.querySelector('[data-sede]');
    if (sp) sp.onchange = () => { d.close(); dialogoFranjas(sp.value, origen, r.sede); };
    if (so) so.onchange = () => { d.close(); dialogoFranjas(r.profe_dni, so.value, r.sede); };
    if (ss) ss.onchange = () => { d.close(); dialogoFranjas('', origen, ss.value); };
    d.querySelector('[data-guardar]').onclick = async ev => {
      ev.target.disabled = true;
      const franjas = Object.keys(marcas).filter(k => marcas[k]).map(k => ({ dia: Number(k.split('|')[0]), hora: k.split('|')[1], tipo: marcas[k] }));
      try { await cliente.llamar('agenda_franjas_guardar', { profe_dni: r.profe_dni, sede: r.sede, origen: origen, franjas: franjas }); d.close(); aviso('✅ Horas guardadas.'); }
      catch (e) { ev.target.disabled = false; falla(e); }
    };
  }

  // Calendario: trae el mes del día elegido y, si la semana cruza de mes, también el otro
  async function cargarCalendario() {
    const modo = E.calModo || 'semana';
    const pedir = m => cliente.llamar('calendario_ver', m ? { mes: m } : {});
    let C = await pedir(modo === 'mes' ? E.calMes : (E.calDia || '').slice(0, 7));
    if (modo === 'mes') return C;
    if (!E.calDia) E.calDia = C.hoy;
    const ini = modo === 'semana' ? PulsoCalendario.lunesDe(E.calDia) : E.calDia;
    const fin = modo === 'semana' ? PulsoCalendario.sumar(ini, 6) : E.calDia;
    for (const m of [ini.slice(0, 7), fin.slice(0, 7)]) {
      if (m === C.mes || (C.otros || []).indexOf(m) >= 0) continue;
      const o = await pedir(m);
      C.turnos = C.turnos.concat(o.turnos);
      Object.assign(C.dias, o.dias);
      C.otros = (C.otros || []).concat(m);
    }
    return C;
  }

  function dialogo(html, alAbrir) {
    const d = document.createElement('dialog');
    d.innerHTML = `<div class="dentro">${html}</div>`;
    document.body.appendChild(d);
    const cerrarNativo = d.close.bind(d);
    d.close = () => { cerrarNativo(); d.remove(); };
    d.showModal();
    if (alAbrir) alAbrir(d);
    return d;
  }

  // Aviso de que desde el lunes 09/11 se miden las estadísticas. Se marca como visto y no vuelve.
  function cartelInicio(clave) {
    if (document.querySelector('dialog')) return;
    dialogo(`<h3>Esta semana: ofrecé el plan de 3 meses</h3>
      <p>Tratemos de vender la mayor cantidad de planes de 3 meses. Ofrecelo a cada socio que renueve y a cada socio nuevo.</p>
      <p><b>¿Por qué?</b> Quien se compromete por 3 meses tiene tiempo de armar el hábito y ver resultados: se queda más, falta menos y es mucho más difícil que se vaya al segundo mes. Es lo que más cuida la adherencia de los socios.</p>
      <p>Además, cada plan de 3 meses te suma 10 puntos, el doble que un socio nuevo.</p>
      <label class="visto"><input type="checkbox" id="cartel-visto"> Lo leí y lo entendí</label>
      <div class="botones"><button class="boton" id="cartel-ok" disabled>Listo</button></div>`, d => {
      const caja = d.querySelector('#cartel-visto'), boton = d.querySelector('#cartel-ok');
      caja.addEventListener('change', () => { boton.disabled = !caja.checked; });
      boton.addEventListener('click', async () => {
        boton.disabled = true;
        try { await cliente.llamar('aviso_visto', { clave: clave }); if (E.dia && E.dia.cartel) E.dia.cartel.visto = true; d.close(); }
        catch (e) { boton.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
      });
      d.addEventListener('cancel', ev => ev.preventDefault());
    });
  }

  function dialogoGarantia() {
    const nombres = (E.tareas || []).map(t => t.socio_nombre);
    dialogo(`<h3>Pedido de garantía</h3>
      <div class="frase">${esc(FRASE_GARANTIA)}</div>
      <p class="bajada" style="margin:0">Recepción solo registra el pedido. Decide el responsable de sede.</p>
      <form data-form="garantia" class="marca-form" style="border:0;padding:0">
        <label class="campo">Socio<input name="socio" list="lista-socios" required></label>
        <datalist id="lista-socios">${nombres.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <label class="campo">Profe<input name="profe"></label>
        <label class="campo">Qué pasó<textarea name="motivo" required placeholder="Con las palabras del socio"></textarea></label>
        <div class="botones"><button class="boton verde">Registrar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
      </form>`, d => {
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      d.querySelector('form').onsubmit = async ev => {
        ev.preventDefault();
        const f = new FormData(ev.target);
        const socio = String(f.get('socio')).trim();
        const t = (E.tareas || []).find(x => x.socio_nombre === socio);
        const btn = ev.target.querySelector('button');
        btn.disabled = true;
        try {
          await cliente.llamar('garantia_crear', { socio_id: t ? t.socio_id : '', socio_nombre: socio, profe: String(f.get('profe') || (t ? t.profe : '')).trim(), motivo: String(f.get('motivo')).trim() });
          d.close();
          aviso('Pedido registrado. Le llega al responsable de sede.');
        } catch (e) { btn.disabled = false; falla(e); }
      };
    });
  }

  function dialogoTrajoSocio() {
    const nombres = (E.tareas || []).map(t => t.socio_nombre);
    dialogo(`<h3>🎁 Un socio trajo a un socio nuevo</h3>
      <p class="bajada" style="margin:0">Cuando renueve con un plan de 3 meses, paga 2. Lo autorizan Lucía y Emanuel.</p>
      <form data-form="trajo" class="marca-form" style="border:0;padding:0">
        <label class="campo">Nombre y apellido del socio que lo trajo<input name="socio" list="lista-socios" required></label>
        <datalist id="lista-socios">${nombres.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <label class="campo">Nombre y apellido del socio nuevo<input name="nuevo" required></label>
        <label class="campo">Detalle <span class="opcional">(opcional)</span><textarea name="detalle" maxlength="300"></textarea></label>
        <div class="botones"><button class="boton verde">Registrar</button><button type="button" class="boton claro" data-cerrar>Cancelar</button></div>
      </form>`, d => {
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      d.querySelector('form').onsubmit = async ev => {
        ev.preventDefault();
        const f = new FormData(ev.target);
        const socio = String(f.get('socio')).trim(), nuevo = String(f.get('nuevo')).trim();
        if (socio.split(/\s+/).length < 2 || nuevo.split(/\s+/).length < 2) { aviso('Hace falta nombre y apellido de los dos.', true); return; }
        const btn = ev.target.querySelector('button');
        btn.disabled = true;
        try {
          await cliente.llamar('beneficio_crear', { socio_nombre: socio, nuevo_socio: nuevo, detalle: String(f.get('detalle') || '').trim() });
          d.close();
          aviso('Registrado. Les llega a Lucía y Emanuel para autorizarlo.');
        } catch (e) { btn.disabled = false; falla(e); }
      };
    });
  }

  // ---------- Carga de datos ----------

  // Si le cambiaron los permisos con la sesión abierta, las pestañas se ponen al día solas
  function actualizarRoles(roles, responsable) {
    const s = cliente.sesion();
    if (s && roles && (roles.join() !== (s.roles || []).join() || !!responsable !== !!s.responsable)) cliente.guardarSesion(Object.assign(s, { roles: roles, responsable: !!responsable }));
  }

  function actualizarOcultas(ocultas) {
    const s = cliente.sesion();
    if (s && ocultas && ocultas.join() !== (s.ocultas || []).join()) cliente.guardarSesion(Object.assign(s, { ocultas: ocultas }));
  }

  // Si una pantalla no pudo cargar por una demora, se vuelve a pedir sola, cada vez más espaciado.
  const REINTENTABLES = ['red', 'ocupado', 'demora', 'interno'];
  let relojVista = null, fallasVista = 0;
  function programarReintentoVista() {
    fallasVista++;
    relojVista = setTimeout(() => {
      if (!cliente.sesion()) return;
      if (E.abierta || document.querySelector('dialog')) { programarReintentoVista(); return; }   // no pisar lo que se está escribiendo
      cargarVista();
    }, Math.min(15000 * fallasVista, 60000));
  }

  // La Planilla es lo más pesado. Se pide por detrás apenas se entra, así al tocar la pestaña ya está (30/12/2026)
  async function traerPlanilla() {
    const sesionAl = (cliente.sesion() || {}).token;
    const coordina = tiene('coordinador') || tiene('admin') || tiene('recepcion');   // recepción: toda su sede
    const P = await cliente.llamar('profe_planilla', coordina ? (tiene('admin') ? { sede: E.plSede == null ? E.sedeElegida : E.plSede } : tiene('coordinador') ? { sede: E.plSede == null ? cliente.sesion().sede : E.plSede } : {}) : { mio: true });   // coordinación abre en su sede (más rápido) y elige «Todas» con un toque (05/12/2026)
    if (((cliente.sesion() || {}).token) !== sesionAl) return;   // salió o entró otra persona mientras tanto
    if (E.plSede == null && (tiene('admin') || tiene('coordinador'))) E.plSede = P.sede;
    if (E.plProfe && !P.profes.some(x => x.dni === E.plProfe)) E.plProfe = '';
    E.pl = P;
    recordar(clavePl(), P);
  }
  let precargada = '';
  function precargarPlanilla() {
    const s = cliente.sesion();
    if (!s || precargada === s.token) return;
    precargada = s.token;
    const tiene_ = v => pestanasDisponibles().some(p => p[0] === v);
    setTimeout(async () => {   // primero la pantalla que se está mirando, y de a un pedido por vez
      try {
        if (tiene_('ppl') && E.vista !== 'ppl' && !E.pl) await traerPlanilla();
        if (tiene_('planes') && E.vista !== 'planes' && !MEMORIA[clavePlanes('planes')]) {
          const planes = await cliente.llamar('profe_tareas', { parte: 'mio' });
          if ((cliente.sesion() || {}).token === s.token) recordar(clavePlanes('planes'), planes);
        }
      } catch (e) { /* se carga al abrir la pestaña */ }
    }, 1500);
  }

  async function cargarVista() {
    clearTimeout(relojVista);
    E.ultimaCarga = Date.now();
    revisarFichajes();
    E.errorCarga = '';
    const pedida_pantalla = clavePantalla();
    E.sinRed = false;
    try {
      if (E.vista === 'hoy' || E.vista === 'planes') cargarPedidosMios();   // por detrás: la pantalla no espera
      if (E.vista === 'hoy' || E.vista === 'planes') cargarTurnosAviso();
      if (E.vista === 'hoy' && tiene('recepcion')) ESP.cargarHoy(() => { if (E.vista === 'hoy' && !document.activeElement.closest('.esp-banda')) render(); });
      if (E.vista === 'espera') { await ESP.cargar(); if (E.espSede === 'metricas' && coordinaEsp()) E.espMetricas = await cliente.llamar('espera_metricas', {}); }
      if (E.vista === 'cal') E.cal = conGuardando(await cargarCalendario());
      if (E.vista === 'ped') {
        if (E.pedForm) return;   // se está escribiendo un pedido: no pisarlo
        E.ped = await cliente.llamar('pedidos_ver');
      } else if (E.vista === 'combos') {
        if (PulsoCombos.buscando()) return;   // se está buscando a alguien: no pisarlo
        E.combos = await cliente.llamar('beneficios_combos', E.combos ? { sede: E.combos.sede } : {});
      } else if (E.vista === 'precios') {
        if (PulsoPrecios.editando()) return;   // se está escribiendo un precio: no pisarlo
        E.precios = await cliente.llamar('precios_ver', E.precios ? { sede: E.precios.sede } : {});
      } else if (E.vista === 'mej') {
        if (document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-mej-resp]')) return;   // se está contestando: no pisarlo
        E.mej = await cliente.llamar('mejoras_ver');
      } else if (E.vista === 'hoy') {
        // los dos pedidos a la vez: antes uno esperaba al otro
        const [r, dia] = await Promise.all([cliente.llamar('mis_tareas', E.adelantar ? { adelantar: true } : {}), cliente.llamar('mi_dia')]);
        E.paraAdelantar = r.para_adelantar || 0;
        E.dia = dia;
        actualizarRoles(E.dia.roles, E.dia.responsable);
        actualizarOcultas(E.dia.ocultas);
        if (E.dia.cartel && !E.dia.cartel.visto) cartelInicio(E.dia.cartel.clave);
        avisarCobertura();
        if (!E.ultimaMarca) E.ultimaMarca = Date.now();
        saludarUnaVez();
        revisarAvisos();
        cargarPaseSinLeer();
        const locales = {};
        (E.tareas || []).forEach(t => { if (t.resultado_local) locales[t.id] = t.resultado_local; });
        E.hoy = r.hoy;
        E.tareas = r.tareas.map(t => Object.assign(t, locales[t.id] ? { resultado_local: locales[t.id] } : {}));
        // si tiene menos tareas que su meta, el servidor le suma socios para recuperar (se pide una vez por entrada y por día)
        if (tiene('recepcion') && E.completado !== E.hoy) {
          E.completado = E.hoy;
          cliente.llamar('completar_dia').then(x => { if (x && x.movidas && !x.nuevas && !E.abierta) cargarVista(); if (x && x.nuevas && !E.abierta) { aviso(x.nuevas === 1 ? 'Te sumamos 1 socio para invitar a volver.' : `Te sumamos ${x.nuevas} socios para invitar a volver.`); cargarVista(); } }).catch(() => {});
        }
      } else if (E.vista === 'sede' && E.personaDni) {
        E.persona = await cliente.llamar('tareas_de', { dni: E.personaDni });
      } else if (E.vista === 'sede') {
        const pedida = E.sedeElegida;
        const datos = await cliente.llamar('sede', tiene('admin') ? { sede: pedida } : {});
        if (pedida !== E.sedeElegida) return;   // respuesta vieja: la de la sede elegida viene en camino
        E.sede = datos;
      } else if (E.vista === 'mes') {
        E.rend = await cliente.llamar('rendimiento', Object.assign(E.rendMes ? { mes: E.rendMes } : {}, tiene('admin') ? { sede: cliente.sesion().sede } : {}));
        recordar(claveRend('mes'), E.rend);
      } else if (E.vista === 'rend') {
        cliente.llamar('cierres_ver').then(c => { E.cierres = c.cierres; E.cierresResumen = c.resumen; if (E.vista === 'rend' && !E.rendDni) render(); }).catch(() => {});
        const pedida = E.sedeElegida + '|' + (E.rendMes || '');
        const datos = await cliente.llamar('rendimiento', Object.assign(E.rendMes ? { mes: E.rendMes } : {}, tiene('admin') ? { sede: E.sedeElegida } : {}));
        if (pedida !== E.sedeElegida + '|' + (E.rendMes || '')) return;
        E.rend = datos;
        recordar(claveRend('rend'), E.rend);
      } else if (E.vista === 'consultas') {
        E.cons = await cliente.llamar('consultas_ver', tiene('admin') && E.sedeElegida ? { sede: E.sedeElegida } : {});
      } else if (E.vista === 'pase') {
        E.pase = await cliente.llamar('pase_ver', tiene('admin') && E.sedeElegida ? { sede: E.sedeElegida } : {});
        E.paseSinLeer = E.pase.sin_leer;
      } else if (E.vista === 'resumen') {
        E.resumen = await cliente.llamar('resumen_semanal', E.resumenActual ? { actual: true } : {});
      } else if (E.vista === 'liq') {
        E.liq = await cliente.llamar('liquidacion_ver', E.liqMes ? { mes: E.liqMes } : {});
        E.liqMes = E.liq.mes;
      } else if (E.vista === 'liqpro') {
        await PLP.cargar(false);
      } else if (E.vista === 'entre') {
        if (ENT) await ENT.cargar();
      } else if (E.vista === 'tal') {
        // La primera vez no se sabe de qué lado está la persona: se prueba la lista y, si está prohibida, se pide solo lo suyo
        if (TAL) await (E.tal ? TAL.cargar() : TAL.cargarPrimera());
      } else if (E.vista === 'dir') {
        await DIR.cargar();
      } else if (E.vista === 'chat') {
        await cargarChat();
        render();
      } else if (E.vista === 'reservas') {
        E.ocupacion = await cliente.llamar('ocupacion_ver', tiene('admin') ? { sede: E.sedeElegida } : tiene('coordinador') ? { sede: E.ocupSede || cliente.sesion().sede } : {});
      } else if (E.vista === 'planes' || E.vista === 'profes' || E.vista === 'pmes' || E.vista === 'phor' || E.vista === 'psab' || E.vista === 'paus' || E.vista === 'pliq') {
        const sedeProfes = E.sedeElegida;
        if (E.vista === 'profes') cliente.llamar('profes_ver', (tiene('admin') || E.veTodas) ? { sede: sedeProfes } : {}).then(c => { if (sedeProfes !== E.sedeElegida) return; E.profes = c.filas; if (E.vista === 'profes' && !E.profeVer && !E.agendaVer) render(); }).catch(() => {});
        const vistaPlanes = E.vista;
        // «Mis planes» pide sin sede (al admin le llega el equipo entero) y los profes piden una: si la primera tarda y llega
        // después, no tiene que pisar lo que se está mirando (Emanuel, 30/12/2026: en El Bolsón salían todos los profes).
        const grupo = v => (partePlanes(v) === 'mio' ? 'mio' : partePlanes(v) + '|' + E.sedeElegida);
        const pedido = grupo(vistaPlanes), parte = partePlanes(vistaPlanes);
        const datos = await cliente.llamar('profe_tareas', Object.assign({ parte: parte }, parte !== 'mio' && (tiene('admin') || E.veTodas) ? { sede: E.sedeElegida } : {}));
        E.veTodas = !!(datos && datos.ve_todas);
        if (pedido !== grupo(E.vista)) return;
        E.planes = datos;
        if (vistaPlanes === 'paus') cliente.llamar('coberturas_ver', {}).then(c => { E.cob = c; if (E.vista === 'paus') render(); }).catch(() => {});      // las coberturas de un día suelto, ahora junto a las vacaciones (22/12/2026)
        recordar(clavePlanes(vistaPlanes), E.planes);
        if (E.vista === 'planes') { programarConsejos(); setTimeout(avisarPlanes, 0); }
      } else if (E.vista === 'ppl' && E.plModo === 'kine' && puedeKine()) {
        await PLP.cargar(true);
      } else if (E.vista === 'ppl') {
        await traerPlanilla();
      } else if (E.vista === 'pres') {
        E.estado = await cliente.llamar('profe_estado', {});
      } else if (E.vista === 'admin') {
        E.usuarios = await cliente.llamar('usuarios_listar');
      } else if (E.vista === 'control') {
        E.panel = await cliente.llamar('panel_control', {});
      }
      fallasVista = 0;
      frescas.add(pedida_pantalla);
      precargarPlanilla();
    } catch (e) {
      E.sinRed = true;
      if (e && e.codigo !== 'sin_sesion') E.errorCarga = e.message;
      const reintenta = e && REINTENTABLES.indexOf(e.codigo) >= 0;
      if (!reintenta || !fallasVista) falla(e);   // el cartel una sola vez, no en cada reintento
      if (reintenta) programarReintentoVista();
    }
    render();
  }

  function saludarUnaVez() {
    const k = 'pulso_saludo_' + E.hoy;
    const alm = almacenSeguro();
    if (DEMO || alm.getItem(k)) return;
    alm.setItem(k, '1');
    const primero = E.dia.coach[0];
    push(E.dia.saludo, primero ? primero.texto : '');
  }

  // Velocidad (13/11/2026): al volver a una pestaña se muestra al instante lo último que se cargó y se actualiza por detrás.
  const MEMORIA = {};
  const recargarEquipo = async () => { E.planes = await cliente.llamar('profe_tareas', Object.assign({ parte: partePlanes(E.vista) }, E.sedeElegida && (tiene('admin') || E.veTodas) ? { sede: E.sedeElegida } : {})); render(); };
  // qué le pide cada pantalla al servidor: lo propio, el equipo o solo la agenda
  const partePlanes = v => (v === 'profes' || v === 'pliq' ? 'equipo' : v === 'phor' || v === 'psab' || v === 'paus' ? 'agenda' : 'mio');
  const clavePlanes = v => (partePlanes(v) === 'mio' ? 'mio' : partePlanes(v) + '|' + (tiene('admin') || E.veTodas ? E.sedeElegida : ''));
  const claveRend = v => v + '|' + (E.rendMes || '') + '|' + (tiene('admin') ? E.sedeElegida : '');
  function recordar(clave, dato) { if (dato) MEMORIA[clave] = dato; }
  const clavePl = () => 'ppl|' + (E.plSede == null ? '' : E.plSede) + '|' + (E.plProfe || '');   // la Planilla es lo más pesado: al volver se ve al instante (05/12/2026)

  const coordinaEsp = () => tiene('coordinador') || tiene('admin');

  function irA(vista) {
    E.vista = vista;
    E.chatAbierta = null; E.chatConv = null; E.chatNuevo = false; E.chatSumar = false; E.chatBorrador = '';
    E.abierta = null;
    E.personaDni = null;
    E.persona = null;
    E.rend = MEMORIA[claveRend(vista)] || null;
    E.rendDni = null;
    E.liqDni = null; E.liqBorrador = null;
    E.planes = MEMORIA[clavePlanes(vista)] || null;
    if (vista === 'ppl') E.pl = MEMORIA[clavePl()] || E.pl || null;
    E.profeVer = null; E.agendaVer = false; E.tmesVer = false;
    render();
    cargarVista();
  }

  // ---------- Render ----------

  // Fichaje en vivo: primera acción de recepción. Se va solo cuando MOVE muestra el QR.
  const tituloFichaje = f => (f.propia ? `${cliente.sesion().nombre.split(' ')[0]}, recordá fichar tu ${f.momento}` : `Recordale a ${f.persona} que fiche su ${f.momento}`);
  function bandaFichajes() {
    const F = E.fichajes || { filas: [], detenido: '' };
    const fila = f => `<div class="fichaje${f.urgente ? ' urgente' : ''}"><div><b>${f.urgente ? '🔴 ' : ''}${esc(tituloFichaje(f))}</b>
      <span>${f.momento === 'entrada' ? 'Empezaba' : 'Terminaba'} a las ${esc(f.hora)}. ${f.propia ? 'Escaneá el QR.' : 'Todavía no escaneó el QR. Con avisarle, tu parte está hecha.'}</span></div>
      ${f.propia ? '' : `<div class="fichaje-botones"><button class="boton" data-accion="fichaje" data-que="recordado" data-id="${esc(f.id)}">Ya le avisé</button><button class="boton claro" data-accion="fichaje" data-que="no_viene" data-id="${esc(f.id)}">${f.momento === 'entrada' ? 'Hoy no viene' : 'Ya se fue'}</button></div>`}</div>`;
    return `<section id="banda-fichajes" class="fichajes">${F.filas.map(fila).join('')}${F.detenido ? `<p class="fichaje-detenido">⚠️ El control de fichaje está frenado desde las ${horaLocal(F.detenido)}: recepción no recibe los recordatorios. Revisá que la PC esté prendida.</p>` : ''}</section>`;
  }
  // Reservas sin QR: debajo del fichaje y plegable, para que no tape la lista del día.
  // Una fila corta por socio: acá va solo lo propio; el consejo del mensaje se dice una vez, arriba (30/12/2026)
  function textoReserva(r) {
    if (r.puede_escanear) return r.recordado ? `Pedido ${horaLocal(r.recordado)}: esperando el QR.` : 'Puede escanear hasta los 15 min.';
    if (r.termino) return 'La clase ya terminó.';
    return `Ya no escanea: le da presente ${r.profe ? esc(r.profe) : 'su profe'}.`;
  }
  function bandaReservas() {
    const R = (E.fichajes && E.fichajes.reservas) || [];
    if (!R.length) return '<section id="banda-reservas" hidden></section>';
    const boton = (r, que, txt, claro) => `<button class="boton${claro ? ' claro' : ''}" data-accion="reserva" data-que="${que}" data-id="${esc(r.id)}">${txt}</button>`;
    const botones = r => (r.puede_escanear ? (r.recordado ? '' : boton(r, 'recordado', 'Le pedí que escanee')) + boton(r, 'contacto', 'No está: le escribí', true)
      : (r.termino ? '' : boton(r, 'profe', 'Avisé al profe')) + boton(r, 'contacto', 'No vino: le escribí', !r.termino));
    const fila = r => `<div class="fichaje"><div class="res-quien"><b>${esc(r.socio)}</b><small>${esc(r.hora)} · ${esc(r.clase)}</small></div><span>${textoReserva(r)}</span><div class="fichaje-botones">${botones(r)}<details class="reserva-nota"><summary>+ nota</summary><input class="reserva-detalle" data-id="${esc(r.id)}" maxlength="300" placeholder="¿Qué pasó?" aria-label="Qué pasó con ${esc(r.socio)}"></details></div></div>`;
    return `<section id="banda-reservas" class="fichajes"><button class="reservas-titulo" data-accion="reservas-plegar" aria-expanded="${E.reservasPlegadas ? 'false' : 'true'}">Sin escanear: ${R.length} <span>${E.reservasPlegadas ? 'Ver' : 'Ocultar'}</span></button>${E.reservasPlegadas ? '' : `<p class="reservas-consejo">Reservaron y no escanearon. Si no vino, escribile con interés genuino, sin reproches.</p>${R.map(fila).join('')}`}</section>`;
  }
  // Las bandas de arriba (fichajes, reservas) se redibujan solas: si cambian de alto, la lista de tareas se corría sola.
  // Se guarda dónde estaba la primera tarjeta a la vista y se vuelve a ese lugar.
  function conservarLugar(fn) {
    const cab = [...app.querySelectorAll('button.cabeza[data-accion="abrir"][data-id]')].find(h => h.getBoundingClientRect().bottom > 0);
    const top = cab ? cab.getBoundingClientRect().top : 0, id = cab ? cab.dataset.id : null;
    fn();
    if (!id) return;
    const n = [...app.querySelectorAll('button.cabeza[data-accion="abrir"][data-id]')].find(h => h.dataset.id === id);
    if (n) { const d = n.getBoundingClientRect().top - top; if (Math.abs(d) > 1) window.scrollBy(0, d); }
  }

  function mostrarFichajes(F) {
    conservarLugar(() => mostrarFichajesSinLugar(F));
  }
  function mostrarFichajesSinLugar(F) {
    E.fichajes = F;
    const banda = document.getElementById('banda-fichajes');
    if (banda) banda.outerHTML = bandaFichajes();
    const reservas = document.getElementById('banda-reservas');
    if (reservas) {
      // Se actualiza cada minuto: no se puede borrar lo que está escribiendo
      const escrito = {};
      reservas.querySelectorAll('.reserva-detalle').forEach(i => { if (i.value) escrito[i.dataset.id] = i.value; });
      const enFoco = document.activeElement && document.activeElement.classList.contains('reserva-detalle') ? document.activeElement.dataset.id : '';
      reservas.outerHTML = bandaReservas();
      document.querySelectorAll('#banda-reservas .reserva-detalle').forEach(i => {
        if (escrito[i.dataset.id]) i.value = escrito[i.dataset.id];
        if (escrito[i.dataset.id] || i.dataset.id === enFoco) i.closest('details').open = true;
        if (i.dataset.id === enFoco) i.focus();
      });
    }
    const vistos = E.fichajesAvisados = E.fichajesAvisados || {};
    F.filas.filter(f => f.urgente && !vistos[f.id + '|' + f.recordado]).forEach(f => {
      vistos[f.id + '|' + f.recordado] = 1;
      push('🔴 ' + tituloFichaje(f), f.propia ? 'Escaneá el QR.' : 'Todavía no escaneó el QR.');
      aviso(tituloFichaje(f));
    });
  }
  async function revisarFichajes() {
    const s = cliente.sesion();
    if (!s || s.debe_cambiar_pin) return;
    try { mostrarFichajes(await cliente.llamar('fichajes_ver')); } catch (e) { /* sin conexión: se reintenta al minuto */ }
  }

  // ---------- Consultas con seguimiento (embudo) ----------
  const ESTADOS_CONSULTA = { abierta: 'Abierta', visita: 'Quedó en venir', prueba: 'Hizo la prueba', vendida: 'Se anotó', perdida: 'No siguió' };
  const INTERES_TXT = { alto: 'interés alto', medio: 'interés medio', exploratorio: 'explorando' };

  function vistaConsultas() {
    const C = E.cons;
    const selector = tiene('admin') ? `<div class="filtros">${Object.keys(SEDES).map(k => `<button class="chip" data-accion="cons-sede" data-s="${k}" aria-pressed="${(E.sedeElegida || C && C.sede) === k}">${SEDES[k]}</button>`).join('')}</div>` : '';
    if (!C) return selector + '<div class="cargando">Cargando las consultas…</div>';
    const em = C.embudo;
    const pct = em.consultas ? Math.round(em.vendida / em.consultas * 100) : 0;
    const dato = (n, v, sub) => `<div class="dato"><strong>${v}</strong><span>${esc(n)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}</div>`;
    const tarjeta = c => {
      const abierta = ['abierta', 'visita', 'prueba'].indexOf(c.estado) >= 0;
      return `<article class="tarjeta cons ${c.vencida ? 'vencida' : ''}"><div class="cabeza" style="display:grid;gap:2px;padding:12px 14px">
          <span class="socio">${esc(c.nombre)} <span class="sello">${esc(ESTADOS_CONSULTA[c.estado] || c.estado)}</span></span>
          <span class="profe">${esc(c.canal || '')} · ${esc(INTERES_TXT[c.interes] || c.interes || '')} · ${ddmm(c.fecha)}${c.quien ? ' · ' + esc(c.quien) : ''}${c.detalle ? ' · ' + esc(c.detalle) : ''}</span>
          ${c.telefono ? `<a class="boton verde" style="justify-self:start" href="https://wa.me/${esc(c.telefono)}" target="_blank" rel="noopener">💬 WhatsApp · ${esc(telefonoLindo(c.telefono))}</a>` : '<span class="aclara">Sin celular: agregalo desde su tarea de seguimiento.</span>'}
          ${c.proximo_fecha ? `<span class="situacion">${c.vencida ? '⏰ Para hoy o atrasado' : 'Próximo paso'} · ${ddmm(c.proximo_fecha)}${c.proximo_paso ? ': ' + esc(c.proximo_paso) : ''}</span>` : ''}
          ${c.nota ? `<span class="aclara">${esc(c.nota)}</span>` : ''}</div>
        <details class="liq-dias"><summary>${abierta ? 'Actualizar' : 'Reabrir o corregir'}</summary>
          <form data-form="cons-guardar" data-id="${esc(c.id)}" class="liq-fila">
            <label class="campo">Cómo está<select name="estado">${Object.keys(ESTADOS_CONSULTA).map(k => `<option value="${k}"${k === c.estado ? ' selected' : ''}>${esc(ESTADOS_CONSULTA[k])}</option>`).join('')}</select></label>
            <label class="campo">Próximo paso el<input name="fecha" type="date" value="${esc(c.proximo_fecha)}"></label>
            <label class="campo">Qué hacer<input name="paso" maxlength="160" value="${esc(c.proximo_paso)}" placeholder="Ej.: confirmar la visita"></label>
            <label class="campo">Nota<input name="nota" maxlength="300" value="${esc(c.nota)}"></label>
            <div class="botones"><button class="boton verde">Guardar</button></div></form></details></article>`;
    };
    return `${selector}<h1 class="titulo">Consultas <span>·</span> ${esc(SEDES[C.sede] || '')}</h1>
      <p class="bajada">Cada consulta que registrás sigue acá hasta que se anota o no sigue. El próximo paso aparece solo en tus tareas del día.</p>
      <section class="bloque"><div class="datos">${dato('Consultas del mes', em.consultas)}${dato('Quedaron en venir', em.visita)}${dato('Hicieron la prueba', em.prueba)}${dato('Se anotaron', em.vendida, pct + '% de las consultas')}${dato('Para hoy', em.para_hoy, em.abiertas + ' abiertas')}</div></section>
      ${C.consultas.length ? C.consultas.map(tarjeta).join('') : '<div class="vacio">No hay consultas registradas en los últimos 60 días.</div>'}
      <p class="aclara">Las consultas se cargan con “Registrar mensaje, consulta o venta”. Acá solo se les da seguimiento.</p>`;
  }

  // ---------- Pase de turno ----------
  function vistaPase() {
    const P = E.pase;
    if (!P) return '<div class="cargando">Cargando el pase de turno…</div>';
    const lineas = t => esc(t).split('\n').filter(x => x.trim()).map(x => `<li>${x}</li>`).join('');
    const bloque = (titulo, t) => (t ? `<div class="pase-bloque"><b>${titulo}</b><ul>${lineas(t)}</ul></div>` : '');
    return `<h1 class="titulo">Pase de turno <span>·</span> ${esc(SEDES[P.sede] || '')}</h1>
      <p class="bajada">Lo que le dejás a quien sigue: qué quedó pendiente, quién espera respuesta y qué novedades hay de sala o de caja.</p>
      <section class="bloque"><div class="bloque-cab"><h2>Dejar un pase</h2></div>
        <form data-form="pase-guardar">
          <label class="campo">Qué quedó pendiente<textarea name="pendientes" rows="3" maxlength="700" placeholder="Una cosa por renglón"></textarea></label>
          <label class="campo">Quién espera respuesta<textarea name="esperando" rows="3" maxlength="700" placeholder="Nombre y qué espera"></textarea></label>
          <label class="campo">Novedades de sala o de caja<textarea name="novedades" rows="3" maxlength="700"></textarea></label>
          <div class="botones"><button class="boton verde">Dejar el pase</button></div></form></section>
      <section class="grupo"><h2>Últimos pases <span class="cuenta">${P.pases.length}</span></h2>
        ${P.pases.length ? P.pases.map(p => `<article class="tarjeta pase ${p.leido ? '' : 'sin-leer'}"><div class="cabeza" style="display:grid;gap:4px;padding:12px 14px">
          <span class="socio">${esc(p.nombre)} · ${ddmm(p.fecha)}${p.turno ? ' · ' + esc(TURNOS[p.turno] || '') : ''}${p.mio ? ' <span class="sello">el tuyo</span>' : ''}${!p.leido ? ' <span class="sello rojo">sin leer</span>' : ''}</span>
          ${bloque('Pendiente', p.pendientes)}${bloque('Esperan respuesta', p.esperando)}${bloque('Novedades', p.novedades)}
          <span class="profe">${p.leyeron ? 'Lo leyeron ' + p.leyeron : 'Todavía no lo leyó nadie'}</span></div>
          ${p.leido ? '' : `<div class="fila-accion"><button class="boton verde" data-accion="pase-leido" data-id="${esc(p.id)}">Lo leí</button></div>`}</article>`).join('') : '<div class="vacio">Todavía no hay pases de turno en esta sede.</div>'}</section>`;
  }

  function bandaPase() {
    if (!E.paseSinLeer) return '';
    return `<div class="banda-pase">📝 Tenés ${E.paseSinLeer === 1 ? 'un pase de turno' : E.paseSinLeer + ' pases de turno'} sin leer <button class="chip" data-accion="vista" data-v="pase">Leer</button></div>`;
  }

  async function cargarPaseSinLeer() {
    try {
      const p = await cliente.llamar('pase_ver', {});
      const antes = E.paseSinLeer;
      E.paseSinLeer = p.sin_leer;
      if (E.vista === 'hoy' && antes !== p.sin_leer) render();
    } catch (e) { /* el pase es un extra: si falla, la pantalla sigue */ }
  }

  // ---------- Ranking entre sedes: el panel lateral ----------
  // Se premian los procesos (quién cumple las tareas), después los planes de 3 meses; los socios nuevos van al final porque no se
  // pueden comparar entre sedes (Bariloche tiene lista de espera). Sin plata. Lo ven recepción, coordinación y administración.
  const MEDALLAS = ['🥇', '🥈', '🥉'];
  const RANKINGS = [['procesos', '✅ Procesos'], ['largos', '🏅 Planes de 3 meses'], ['nuevos', '👥 Socios nuevos']];
  const PERIODOS_LARGOS = [[1, 'Este mes'], [2, 'Últimos 2 meses'], [3, 'Últimos 3 meses']];
  const largosEn = (p, k) => (p.largos_meses || []).slice(-k).reduce((a, m) => a + m.n, 0);
  function veRanking() { return !!modoRanking(); }
  // Qué ranking: coordinación ve el de recepción en el grupo Recepción y el de profes en el grupo Profes; en los otros grupos no hay
  // botón. Cada profe ve el de profes y cada recepcionista el de recepción (Emanuel, 16/11/2026).
  function modoRanking() {
    if (tiene('coordinador') || tiene('admin')) {
      const p = pestanasDisponibles();
      return ['pres', 'profes', 'liqpro'].indexOf(E.vista) >= 0 ? 'profes' : ['sede', 'rend', 'consultas', 'pase', 'espera', 'reservas'].indexOf(E.vista) >= 0 ? 'recepcion' : '';
    }
    if (tiene('recepcion')) return 'recepcion';
    if (tiene('profe')) return 'profes';
    return '';
  }

  function botonRanking() {
    if (!cliente.sesion() || !veRanking()) return '';
    return `<button class="boton-ranking${DEMO ? ' con-cinta' : ''}" data-accion="rank-abrir" aria-label="Abrir el ranking">🏆 <span>Ranking${modoRanking() === 'profes' ? ' profes' : ''}</span></button>`;
  }

  // ---------- Ranking de profes: puntaje sobre 100 con las reglas a la vista ----------
  function panelRankingProfes() {
    const R = E.rankProfes;
    let cuerpo = '<div class="cargando">Armando el ranking…</div>';
    if (R) {
      const num = n => String(n).replace('.', ',');
      const fila = (p, i) => {
        const partes = R.reglas.map(r => {
          const it = p.items[r.clave];
          return `<div class="rkp-item" title="${esc(r.como)}"><span>${r.emoji} ${esc(r.nombre)}</span><div class="medidor"><i class="${it && it.pts >= r.max * .75 ? 'bien' : 'cerca'}" style="width:${it ? Math.round(it.pts / r.max * 100) : 0}%"></i></div>
            <b>${it ? num(it.pts) : '—'}<small>/${r.max}</small></b><em>${it ? esc(it.valor) + (it.extra ? ' · ' + esc(it.extra) : '') : 'sin datos'}</em></div>`;
        }).join('');
        const yo = p.dni === R.mi_dni;
        return `<li class="rk-fila${yo ? ' yo' : ''}"><div class="rk-cab"><span class="rk-puesto">${MEDALLAS[i] || i + 1}</span><b>${esc(p.nombre)}</b><span class="rk-sede">${esc(SEDES[p.sede] || '')}</span><span class="rk-n">${num(p.total)}<small> pts</small></span></div>
          <div class="rkp-items">${partes}</div>
          ${yo && p.donde_sumar ? `<span class="rk-escalon">💡 Donde más podés sumar: ${esc(p.donde_sumar.nombre)} (te faltan ${num(p.donde_sumar.faltan)} puntos)</span>` : ''}</li>`;
      };
      const reglas = `<div class="rkp-reglas"><b>Cómo se suman los 100 puntos</b>${R.reglas.map(r => `<div><span>${r.emoji} <b>${esc(r.nombre)}</b> · hasta ${r.max}</span><small>${esc(r.como)}</small></div>`).join('')}</div>`;
      cuerpo = `<div class="rk-equipo">Lo que más pesa: <b>que tus socios no dejen</b> y <b>que sus planes estén al día y customizados</b>.${R.promedio != null ? ` Promedio del equipo: <b>${num(R.promedio)}</b>.` : ''}</div>
        ${reglas}
        ${R.personas.length ? `<ol class="rk-lista">${R.personas.map(fila).join('')}</ol>` : '<div class="vacio">Todavía no hay datos este mes.</div>'}
        <p class="aclara">Deserción: promedio de los últimos 3 meses cerrados (cada mes queda fijo el último día del mes siguiente). Activos salen de MOVE y se actualizan cada mañana. Planes al día y customización salen del control diario de los planes. Las tareas del mes son las que marcás vos. Sin plata.</p>`;
    }
    return `<div class="rk-fondo" data-accion="rank-cerrar"></div><aside class="rk-panel" role="dialog" aria-label="Ranking de profes">
      <div class="rk-tope"><h2>🏆 Ranking de profes · ${R ? esc(nombreMes(R.mes)) : ''}</h2><button class="chip" data-accion="rank-cerrar">Cerrar</button></div>${cuerpo}</aside>`;
  }

  function panelRanking() {
    if (!E.rankAbierto) return '';
    if (E.rankModo === 'profes') return panelRankingProfes();
    const R = E.rank;
    const tab = E.rankTab || 'procesos';
    let cuerpo = '<div class="cargando">Armando el ranking…</div>';
    if (R) {
      const num = n => String(Math.round(Number(n) * 10) / 10).replace('.', ',');
      const valor = {
        procesos: p => (p.procesos.pct == null ? -1 : p.procesos.pct),
        largos: p => largosEn(p, E.rankPeriodo || 1),
        nuevos: p => p.nuevos,
      }[tab];
      let lista = R.personas.slice();
      if (tab === 'procesos') lista = lista.filter(p => p.procesos.total > 0);
      lista.sort((x, y) => valor(y) - valor(x) || (tab === 'procesos' ? (y.procesos.a_tiempo_pct || 0) - (x.procesos.a_tiempo_pct || 0) || y.procesos.hechas - x.procesos.hechas : y.nuevos - x.nuevos) || String(x.nombre).localeCompare(String(y.nombre)));
      const max = Math.max(1, ...lista.map(p => (tab === 'procesos' ? 100 : valor(p))));
      const fila = (p, i) => {
        const puesto = i + 1;
        const grande = tab === 'procesos' ? (p.procesos.pct == null ? '—' : p.procesos.pct + '%') : valor(p);
        const detalle = tab === 'procesos'
          ? `<span class="rk-pie">${p.procesos.hechas} de ${p.procesos.total} tareas del mes${p.procesos.a_tiempo_pct == null ? '' : ' · ' + p.procesos.a_tiempo_pct + '% en el día'}</span>`
          : tab === 'largos'
            ? `<span class="rk-pie">${(p.largos_meses || []).map(m => esc(nombreMes(m.mes).slice(0, 3)) + ' ' + m.n).join(' · ')}</span>`
            : (() => {
              const dif = p.vs_mes_pasado;
              const flecha = dif > 0 ? `<span class="rk-sube">▲ ${dif}</span>` : dif < 0 ? `<span class="rk-baja">▼ ${Math.abs(dif)}</span>` : '<span class="rk-igual">＝</span>';
              const rec = p.bate_record ? `<span class="rk-record">🔥 ¡Récord nuevo! Su mejor mes era ${p.record.nuevos}</span>`
                : p.record ? `<span class="rk-pie">Su récord: ${p.record.nuevos} (${esc(nombreMes(p.record.mes))}) · le faltan ${p.falta_record} para superarlo</span>` : '';
              const esc2 = p.escalon && p.escalon.etiqueta ? `<span class="rk-escalon">${esc(p.escalon.etiqueta)}${p.escalon.siguiente ? ` · a ${p.escalon.siguiente.faltan} de ${esc(p.escalon.siguiente.etiqueta)}` : p.escalon.maximo ? ' · ¡máximo!' : ''}</span>` : '';
              return `<div class="rk-datos">${flecha}<span class="rk-pie">vs. el mismo día del mes pasado (${p.mes_pasado_a_la_fecha})</span></div>${esc2}${rec}${p.mejor_dia ? `<span class="rk-pie">Mejor día: ${p.mejor_dia.n} el ${ddmm(p.mejor_dia.fecha)}</span>` : ''}`;
            })();
        return `<li class="rk-fila${p.dni === R.mi_dni ? ' yo' : ''}"><div class="rk-cab"><span class="rk-puesto">${MEDALLAS[i] || puesto}</span><b>${esc(p.nombre)}</b><span class="rk-sede">${esc(SEDES[p.sede] || '')}</span><span class="rk-n">${grande}</span></div>
          <div class="medidor"><i class="${puesto === 1 ? 'bien' : 'cerca'}" style="width:${Math.round((tab === 'procesos' ? (p.procesos.pct || 0) : valor(p)) / max * 100)}%"></i></div>${detalle}</li>`;
      };
      const eq = R.equipo;
      const resumen = tab === 'procesos'
        ? `<b>${eq.procesos_pct == null ? '—' : eq.procesos_pct + '%'}</b> de las tareas del mes cumplidas entre todas las sedes`
        : tab === 'largos'
          ? `<b>${R.personas.reduce((a, p) => a + largosEn(p, E.rankPeriodo || 1), 0)}</b> planes de 3 meses o más entre todas las sedes ${(E.rankPeriodo || 1) === 1 ? 'este mes' : 'en los últimos ' + E.rankPeriodo + ' meses'}`
          : `<b>${eq.nuevos}</b> socios nuevos entre todas las sedes${eq.record ? ` · mejor mes: ${eq.record.nuevos} (${esc(nombreMes(eq.record.mes))})` : ''}`;
      const aclara = tab === 'procesos'
        ? 'Es lo que más importa: cumplir los procesos. Cuenta las tareas del mes que cada una ya resolvió sobre las que le tocaron, sin las que esperan a MOVE. Es un porcentaje, así que se compara bien entre sedes.'
        : tab === 'largos'
          ? 'Planes de 3 meses o más vendidos, con el reparto de quién vendió cada uno. Es la venta que más pesa, y la idea es que se sostenga en el tiempo: por eso se puede mirar el mes, los últimos 2 y los últimos 3 meses. Abajo de cada nombre está el detalle mes por mes.'
          : 'Cuenta los socios nuevos de cada caja de MOVE desde el día 1. No se compara entre sedes: en Bariloche hay lista de espera y ahí no se busca que entren muchos. La flecha te compara con vos misma el mes pasado.';
      const periodos = tab === 'largos' ? `<div class="filtros">${PERIODOS_LARGOS.map(([k, n]) => `<button class="chip" data-accion="rank-periodo" data-k="${k}" aria-pressed="${(E.rankPeriodo || 1) === k}">${n}</button>`).join('')}</div>` : '';
      cuerpo = `${periodos}<div class="rk-equipo">${resumen}${tab === 'nuevos' ? `<div class="rk-sedes">${Object.keys(eq.por_sede).map(k => `<span>${esc(SEDES[k] || k)}: <b>${eq.por_sede[k]}</b></span>`).join('')}</div>` : ''}</div>
        ${lista.length ? `<ol class="rk-lista">${lista.map(fila).join('')}</ol>` : '<div class="vacio">Todavía no hay datos este mes.</div>'}
        <p class="aclara">${aclara}</p>`;
    }
    return `<div class="rk-fondo" data-accion="rank-cerrar"></div><aside class="rk-panel" role="dialog" aria-label="Ranking">
      <div class="rk-tope"><h2>🏆 Ranking · ${R ? esc(nombreMes(R.mes)) : ''}</h2><button class="chip" data-accion="rank-cerrar">Cerrar</button></div>
      <div class="filtros">${RANKINGS.map(([k, n]) => `<button class="chip" data-accion="rank-tab" data-t="${k}" aria-pressed="${tab === k}">${n}</button>`).join('')}</div>${cuerpo}</aside>`;
  }

  async function abrirRanking() {
    E.rankAbierto = true;
    E.rankModo = modoRanking();
    render();
    try {
      if (E.rankModo === 'profes') E.rankProfes = await cliente.llamar('ranking_profes', {});
      else E.rank = await cliente.llamar('ranking_ver', {});
    } catch (e) { E.rankAbierto = false; falla(e); }
    render();
  }

  // ---------- Resumen semanal para gerencia (administración) ----------
  function vistaResumen() {
    const R = E.resumen;
    const chips = `<div class="filtros"><button class="chip" data-accion="resumen-semana" data-a="" aria-pressed="${!E.resumenActual}">Semana pasada</button><button class="chip" data-accion="resumen-semana" data-a="1" aria-pressed="${!!E.resumenActual}">Esta semana (en curso)</button></div>`;
    if (!R) return chips + '<div class="cargando">Armando el resumen…</div>';
    const dif = (a, b) => { const d = a - b; return d === 0 ? '＝' : (d > 0 ? '▲ ' : '▼ ') + Math.abs(d); };
    const difP = (a, b) => (b ? (a >= b ? '▲ ' : '▼ ') + Math.abs(Math.round((a - b) / b * 100)) + '%' : '—');
    const T = R.total;
    const filas = R.sedes.map(s => `<tr><td><b>${esc(SEDES[s.sede] || s.sede)}</b></td><td class="num"><b>${s.nuevos}</b> <span class="profe">${dif(s.nuevos, s.nuevos_ant)}</span></td><td class="num">${s.renovaciones} <span class="profe">${dif(s.renovaciones, s.renovaciones_ant)}</span></td><td class="num">${s.largos}</td><td class="num">${plata(s.entro)} <span class="profe">${difP(s.entro, s.entro_ant)}</span></td><td class="num">${s.tareas_pct == null ? '—' : s.tareas_pct + '%'}</td><td class="num">${s.animo == null ? '—' : String(s.animo).replace('.', ',') + '/5'}</td><td class="num">${s.coberturas ? s.coberturas + ' (' + s.horas_cobertura + ' h)' : '—'}</td></tr>`).join('');
    return `${chips}<h1 class="titulo">Resumen semanal</h1><p class="bajada">Del ${ddmm(R.desde)} al ${ddmm(R.hasta)}${R.en_curso ? ' · la semana todavía no terminó' : ''}. Las flechas comparan con la semana anterior.</p>
      <section class="bloque"><div class="datos"><div class="dato"><strong>${T.nuevos}</strong><span>Socios nuevos</span><em>${dif(T.nuevos, T.nuevos_ant)} vs. semana anterior</em></div><div class="dato"><strong>${T.renovaciones}</strong><span>Renovaciones</span><em>${dif(T.renovaciones, T.renovaciones_ant)}</em></div><div class="dato"><strong>${T.largos}</strong><span>Planes de 3 meses o más</span></div><div class="dato"><strong>${plata(T.entro)}</strong><span>Entró en total</span><em>${difP(T.entro, T.entro_ant)}</em></div><div class="dato"><strong>${T.nuevos_mes}</strong><span>Nuevos en lo que va del mes</span></div></div></section>
      <section class="bloque"><div class="bloque-cab"><h2>Por sede</h2></div><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Sede</th><th>Nuevos</th><th>Renov.</th><th>3 meses+</th><th>Entró</th><th>Tareas</th><th>Ánimo</th><th>Coberturas</th></tr></thead><tbody>${filas}</tbody></table></div></section>
      ${R.destacados.length ? `<section class="bloque"><div class="bloque-cab"><h2>🏅 Más socios nuevos de la semana</h2></div>${R.destacados.map((d, i) => `<div class="fila-cob"><span>${MEDALLAS[i]} <b>${esc(d.nombre)}</b> · ${esc(SEDES[d.sede] || '')}</span><b>${d.nuevos}</b></div>`).join('')}</section>` : ''}
      <div class="botones"><button class="boton verde" data-accion="resumen-copiar">Copiar el resumen para mandarlo</button></div>
      <p class="aclara">Sale de las cajas de MOVE, de las tareas hechas y de los cierres de turno. Las tareas son las del equipo de recepción de cada sede.</p>`;
  }

  function textoResumen(R) {
    const mil = n => '$' + Math.round(n).toLocaleString('es-AR');
    const l = [`Resumen semanal The Move Club · ${ddmm(R.desde)} al ${ddmm(R.hasta)}`, '',
      `Socios nuevos: ${R.total.nuevos} (semana anterior ${R.total.nuevos_ant})`, `Renovaciones: ${R.total.renovaciones}`, `Planes de 3 meses o más: ${R.total.largos}`, `Entró: ${mil(R.total.entro)}`, '', 'Por sede:'];
    R.sedes.forEach(s => l.push(`• ${SEDES[s.sede] || s.sede}: ${s.nuevos} nuevos, ${s.renovaciones} renovaciones, ${mil(s.entro)}${s.tareas_pct == null ? '' : ', tareas ' + s.tareas_pct + '%'}${s.animo == null ? '' : ', ánimo ' + String(s.animo).replace('.', ',') + '/5'}${s.coberturas ? ', ' + s.coberturas + ' coberturas' : ''}`));
    if (R.destacados.length) { l.push('', 'Más socios nuevos:'); R.destacados.forEach((d, i) => l.push(`${i + 1}. ${d.nombre} (${SEDES[d.sede] || ''}): ${d.nuevos}`)); }
    return l.join('\n');
  }

  function render() {
    const s = cliente.sesion();
    if (!s) { app.innerHTML = vistaLogin(); return; }
    if (s.debe_cambiar_pin) { app.innerHTML = vistaCambiarPin(); return; }
    setTimeout(() => avisarFiestas(s));
    const disponibles = pestanasDisponibles().map(p => p[0]);
    if (disponibles.indexOf(E.vista) < 0) { E.vista = (!tiene('coordinador') && !tiene('admin') && disponibles.indexOf('hoy') >= 0 ? 'hoy' : (tiene('coordinador') || tiene('admin')) && !tiene('profe') && !tiene('recepcion') && disponibles.indexOf('sede') >= 0 ? 'sede' : disponibles[0]) || null; E.planes = E.planes || MEMORIA[clavePlanes(E.vista)] || null; E.rend = E.rend || MEMORIA[claveRend(E.vista)] || null; setTimeout(cargarVista); }
    const cuerpo = E.vista === 'hoy' ? vistaHoy() : E.vista === 'sede' ? vistaSede() : E.vista === 'admin' ? vistaAdmin() : E.vista === 'mes' ? vistaMes() : E.vista === 'rend' ? vistaRendimiento()
      : E.vista === 'reservas' ? vistaReservas()
      : E.vista === 'control' ? PulsoPanel.vista(E.panel, { sede: E.panelSede, abierto: E.panelAbierto }, esc)
      : E.vista === 'liq' ? vistaLiquidacion()
      : E.vista === 'tal' && TAL ? TAL.vista()
      : E.vista === 'dir' ? DIR.vista()
      : E.vista === 'entre' && ENT ? ENT.vista()
      : E.vista === 'infkine' && IK ? IK.vista()
      : E.vista === 'liqpro' ? PLP.vista()
      : E.vista === 'resumen' ? vistaResumen()
      : E.vista === 'consultas' ? vistaConsultas()
      : E.vista === 'pase' ? vistaPase()
      : E.vista === 'chat' ? vistaChat()
      : E.vista === 'planes' ? vistaPlanes() : E.vista === 'profes' ? vistaProfes() : E.vista === 'pmes' ? vistaMesProfe()
      : E.vista === 'pres' ? vistaResumenProfes()
      : E.vista === 'ppl' ? vistaPlanillaYKine()
      : E.vista === 'cal' ? bannerAgendaPulso() + PulsoCalendario.vista(E.cal, E.calSede || '', E.calDia, esc, E.calModo || 'semana', E.calOcultos || (E.calOcultos = (() => { try { const v = JSON.parse(localStorage.getItem('pulso_cal_ocultos') || '[]'); return Array.isArray(v) ? v : []; } catch (e3) { return []; } })()))
      : E.vista === 'ped' ? PulsoPedidos.vistaCoord(E.ped, E.pedForm, esc)
      : E.vista === 'combos' ? PulsoCombos.vista(E.combos, esc)
      : E.vista === 'precios' ? PulsoPrecios.vista(E.precios, esc)
      : E.vista === 'mej' ? PulsoMejoras.vistaBandeja(E.mej, E.mejFiltro || 'abiertas', esc)
      : E.vista === 'espera' ? ESP.vista()
      : E.vista === 'phor' || E.vista === 'psab' || E.vista === 'paus' ? (E.planes ? vistaAgendaEquipo(true, E.vista === 'psab' ? 'sabados' : E.vista === 'paus' ? 'ausencias' : 'horarios') : '<div class="cargando">Cargando…</div>')
      : E.vista === 'pliq' ? (E.planes ? `<h1 class="titulo">${tiene('admin') ? 'Comisiones y tareas del mes' : 'Tareas del mes'} <span>·</span> profes</h1>${vistaTareasMesCoord()}${tablaComisiones()}` : '<div class="cargando">Cargando…</div>')
      : '<div class="vacio">Tu usuario no tiene ninguna vista asignada. Avisale a Emanuel.</div>';
    const sinDatos = { dir: DIR && !DIR.cargado(), control: !E.panel, hoy: !E.tareas, sede: E.personaDni ? !E.persona : !E.sede, mes: !E.rend, rend: !E.rend, admin: !E.usuarios, reservas: !E.ocupacion, liq: !E.liq, liqpro: !PLP.cargado(false), kine: !PLP.cargado(true), entre: ENT ? !ENT.cargado() : false, tal: TAL ? !TAL.cargado() : false, resumen: !E.resumen, consultas: !E.cons, pase: !E.pase, chat: !E.chat, planes: !E.planes, profes: !E.planes, pmes: !E.planes, phor: !E.planes, pliq: !E.planes, pres: !E.estado, ppl: !E.pl, ped: !E.ped, precios: !E.precios, combos: !E.combos, mej: !E.mej, espera: !E.esp, cal: !E.cal }[E.vista];
    const mostrar = E.errorCarga && sinDatos ? `<div class="vacio" style="margin-top:18px"><p>${esc(E.errorCarga)}</p><p>La pantalla vuelve a intentarlo sola. Tus marcas no se pierden.</p><button class="boton" data-accion="reintentar">Reintentar ahora</button></div>` : cuerpo;
    const bandas = E.vista === 'hoy' ? bandaPedidos() + bandaPase() + bandaVentas() + bandaFichajes() : E.vista === 'planes' ? bandaPedidos() : '';
    const cubrir = bandaMisCoberturas();
    const sc0 = app.querySelector('.cal-scroll'); if (sc0) E.calScroll = sc0.scrollTop;
    // La pantalla no se corre al marcar ni al abrir una tarea (Emanuel, 03/12/2026): se guarda dónde estaba la primera tarjeta a la vista y, al redibujar, se vuelve a ese lugar
    const mismaVista = E.vistaDibujada === E.vista, y0 = window.scrollY;
    let ancla = null;
    // Se ancla a la tarjeta que se tocó (no se mueve al abrirla) o, si se acaba de marcar, a otra a la vista: la marcada se va de lugar y arrastraría la pantalla
    if (mismaVista) {
      const cab = [...app.querySelectorAll('button.cabeza[data-accion="abrir"][data-id]')].filter(h => h.getBoundingClientRect().bottom > 0);
      const h = (E.anclaId && cab.find(x => x.dataset.id === E.anclaId)) || cab.find(x => x.dataset.id !== E.anclaSaltear);
      if (h) ancla = { id: h.dataset.id, top: h.getBoundingClientRect().top };
    }
    E.anclaId = null; E.anclaSaltear = null;
    E.vistaDibujada = E.vista;
    app.innerHTML = encabezado() + `<main class="contenedor${E.vista === 'hoy' ? ' ancho-tareas' : ''}">${E.vista === 'hoy' && bandas ? '<div class="avisos-juntos">' + bandas + '</div>' : bandas}${cubrir}${mostrar}</main>` + (turnoTerminando() && (E.vista === 'hoy' || faltaElCierre()) ? `<button class="cerrar-app-fijo${DEMO ? ' con-cinta' : ''}" data-accion="${faltaElCierre() ? 'hacer-cierre' : 'cerrar-app'}">${faltaElCierre() ? '⏰ Te falta el cierre: completalo antes de irte' : '🚪 Listo por hoy: cerrá la app antes de irte'}</button>` : '') + (DEMO ? '<div class="cinta-practica">Modo práctica · datos inventados</div>' : '') + botonRanking() + panelRanking() + botonMejora();
    marcarGuardado();
    app.classList.toggle('sin-entrada', mismaVista);   // la entrada animada (sube 6 px) solo al cambiar de pantalla, no al tocar una tarjeta
    const sc = app.querySelector('.cal-scroll'); if (sc) sc.scrollTop = E.calScroll != null ? E.calScroll : Number(sc.dataset.ini) || 0;
    if (mismaVista) {
      // Se vuelve a poner en su lugar ahora y otra vez apenas el navegador termina de acomodar (si no, queda corrida)
      const ponerEnLugar = (repaso) => {
        const n = ancla && [...app.querySelectorAll('button.cabeza[data-accion="abrir"][data-id]')].find(h => h.dataset.id === ancla.id);
        if (n) { const d = n.getBoundingClientRect().top - ancla.top; if (Math.abs(d) > 0.5) window.scrollBy(0, d); } else if (!repaso) window.scrollTo(0, y0);
      };
      ponerEnLugar();
      if (ancla) { requestAnimationFrame(() => ponerEnLugar(true)); [40, 90, 150, 300].forEach(ms => setTimeout(() => ponerEnLugar(true), ms)); }
    }
    const abierto = app.querySelector('.marca-form select');
    if (abierto && !E.errorForm) abierto.focus({ preventScroll: true });
    chatDespuesDeRender();
    preguntarRegistro();
    if (!E.chat && !E.chatPidiendo && E.vista !== 'chat') { E.chatPidiendo = true; revisarMensajes().finally(() => { E.chatPidiendo = false; }); }   // el numerito de la pestaña, apenas se entra
  }

  // Reconocimiento apenas ocurre: la mitad, los últimos pasos y la lista completa
  function revisarLogros() {
    const delDia = (E.tareas || []).filter(deHoy);
    const hechas = delDia.filter(t => t.estado === 'hecha').length;
    const total = delDia.length;
    const falta = total - hechas;
    const meta = (E.dia && E.dia.hoy && E.dia.hoy.meta) || 0;
    const una = (k, fn) => { const c = E.hoy + k; if (!E.celebrado[c]) { E.celebrado[c] = true; fn(); } };
    // La meta es el mínimo del día, así que se festeja aunque queden tareas: es el logro que más se repite (Emanuel, 09/11/2026)
    if (meta && hechas >= meta) una('meta', () => celebrar('¡Cumpliste tu meta de hoy!', `Llegaste a ${hechas} de ${meta}.` + (falta ? ` Te quedan ${falta}: cada una que sumes es de más.` : ' Y no te quedó ninguna pendiente.'), true));
    if (total && !falta) una('todo', () => celebrar('¡Lista completa!', 'Dejaste todas las tareas de hoy al día. Excelente trabajo.', true));
    else if (falta === 3) una('3', () => celebrar('¡Te faltan 3!', 'Ya casi está: cerrá estas y dejás todo al día.'));
    else if (total >= 4 && hechas / total >= 0.5) una('mitad', () => celebrar('¡Mitad del día hecha!', `Vas ${hechas} de ${total}. Seguí así.`));
  }

  // ---------- Mensajes entre el equipo ----------
  // Chats de a dos o en grupo. Cada conversación la ven solo quienes participan; las sin movimiento por un año se borran solas.
  const ROL_CHAT = { recepcion: 'Recepción', profe: 'Profe', coordinador: 'Coordinación', admin: 'Administración', supervision: 'Supervisión' };
  const SEDE_CHAT = { bolson: 'El Bolsón', puelo: 'Lago Puelo', bariloche: 'Bariloche' };
  E.chat = null; E.chatAbierta = null; E.chatConv = null; E.chatNuevo = false; E.chatSumar = false; E.chatPersonas = null; E.chatBorrador = ''; E.chatSinLeer = 0;
  // Capturas (30/12/2026): la que está por enviarse y las ya bajadas
  E.chatImagen = ''; E.chatImgs = {};

  const chatPrevia = () => `<div class="chat-previa"${E.chatImagen ? '' : ' hidden'}><img alt="Captura para enviar"${E.chatImagen ? ` src="${E.chatImagen}"` : ''}><button type="button" class="boton claro chico" data-accion="chat-quitar">✕ Quitar</button></div>`;
  const chatAdjuntar = '<label class="boton claro chat-adjuntar" title="Agregar captura o foto">📷<input type="file" accept="image/*" data-chat-archivo hidden></label>';

  function chatPonerImagen(dato) {
    E.chatImagen = dato;
    app.querySelectorAll('.chat-previa').forEach(p => {
      p.hidden = !dato;
      const img = p.querySelector('img');
      if (dato) img.src = dato; else img.removeAttribute('src');
    });
  }

  // Se achica en el aparato antes de mandarla: una captura de 3 MB queda en menos de 500 KB y sube rápido
  function chatLeerImagen(archivo) {
    if (!archivo || archivo.type.indexOf('image/') !== 0) return;
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      let lado = 1600, dato = '';
      do {
        const k = Math.min(1, lado / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        const g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(img, 0, 0, cv.width, cv.height);
        dato = cv.toDataURL('image/jpeg', 0.75);
        lado = Math.round(lado * 0.75);
      } while (dato.length > 650000 && lado > 300);
      URL.revokeObjectURL(url);
      chatPonerImagen(dato);
    };
    img.onerror = () => { URL.revokeObjectURL(url); aviso('No se pudo leer esa imagen.', true); };
    img.src = url;
  }

  app.addEventListener('change', ev => {
    if (!ev.target.matches('[data-chat-archivo]')) return;
    chatLeerImagen(ev.target.files[0]);
    ev.target.value = '';
  });
  document.addEventListener('paste', ev => {
    if (E.vista !== 'chat' || !app.querySelector('[data-chat-texto]') || !ev.clipboardData) return;
    const item = [...ev.clipboardData.items].find(i => i.type.indexOf('image/') === 0);
    if (!item) return;
    ev.preventDefault();
    chatLeerImagen(item.getAsFile());
  });

  // Las capturas se bajan una sola vez, después de dibujar los mensajes
  async function chatBajarImagenes() {
    const id = E.chatAbierta;
    const faltan = ((E.chatConv && E.chatConv.mensajes) || []).filter(m => m.imagen && E.chatImgs[m.id] === undefined);
    for (const m of faltan) {
      E.chatImgs[m.id] = '';
      try { E.chatImgs[m.id] = (await cliente.llamar('chat_imagen', { id, msg: m.id })).datos; } catch (e) { delete E.chatImgs[m.id]; continue; }
      const hueco = app.querySelector(`[data-chat-img="${m.id}"]`);
      if (hueco) hueco.innerHTML = `<img src="${E.chatImgs[m.id]}" alt="Captura">`;
    }
  }
  const chatCaptura = m => (m.imagen ? `<div class="chat-img" data-chat-img="${esc(m.id)}" data-accion="chat-ampliar">${E.chatImgs[m.id] ? `<img src="${E.chatImgs[m.id]}" alt="Captura">` : '<span class="nota">Cargando captura…</span>'}</div>` : '');

  function chatCuando(ts) {
    const d = new Date(ts);
    if (isNaN(d)) return '';
    const hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return d.toDateString() === new Date().toDateString() ? hora : ddmmDe(ts) + ' ' + hora;
  }

  const chatRoles = p => (p.roles || []).map(r => (r === 'coordinador' && p.responsable ? 'Responsable de sede' : ROL_CHAT[r])).filter(Boolean).join(' · ');
  const chatPersona = p => `${esc(p.nombre)}<small>${esc([chatRoles(p), SEDE_CHAT[p.sede]].filter(Boolean).join(' · '))}</small>`;

  async function cargarChat() {
    const l = await cliente.llamar('chat_listar');
    const antes = E.chatSinLeer;
    E.chat = l.conversaciones;
    E.chatSinLeer = l.sin_leer;
    if (E.chatAbierta) {
      E.chatConv = await cliente.llamar('chat_ver', { id: E.chatAbierta });
      const c = E.chat.find(x => x.id === E.chatAbierta);
      if (c && c.sin_leer) {
        E.chatSinLeer -= c.sin_leer;
        c.sin_leer = 0;
        cliente.llamar('chat_leido', { id: E.chatAbierta }).catch(() => {});
      }
    }
    if ((E.chatNuevo || E.chatSumar) && !E.chatPersonas) E.chatPersonas = (await cliente.llamar('chat_personas')).personas;
    tituloMensajes();
    return E.chatSinLeer > antes;
  }

  function chatEtiqueta() {
    return E.chatSinLeer ? `Mensajes <b class="globito">${E.chatSinLeer}</b>` : 'Mensajes';
  }

  function chatElegir(excluir) {
    const ya = excluir || [];
    return `<input type="search" class="chat-buscar" data-chat-buscar placeholder="Buscar por nombre" aria-label="Buscar persona">
      <div class="chat-personas">${(E.chatPersonas || []).filter(p => ya.indexOf(p.pid) < 0).map(p => `<label class="chat-persona" data-nombre="${esc(p.nombre.toLowerCase())}"><input type="checkbox" name="para" value="${esc(p.pid)}"><span>${chatPersona(p)}</span></label>`).join('') || '<p class="nota">No hay más gente para sumar.</p>'}</div>`;
  }

  function vistaChat() {
    const privacidad = '<p class="nota chat-nota">Solo lo ven quienes participan en la conversación. Las que pasan un año sin mensajes se borran solas.</p>';
    if (E.chatNuevo) {
      return `<div class="chat-cabeza"><button class="boton claro chico" data-accion="chat-volver">← Mensajes</button><h2>Mensaje nuevo</h2></div>
        <form data-form="chat-nuevo" class="chat-form" autocomplete="off">
          <p class="nota">Elegí a quién. Con una persona es un chat de a dos; con dos o más, un grupo.</p>
          ${E.chatPersonas ? chatElegir() : '<p class="nota">Cargando…</p>'}
          <label class="campo chat-nombre-grupo" hidden>Nombre del grupo (opcional)<input name="nombre" maxlength="40" placeholder="Ej. Bolsón mañana"></label>
          <label class="campo">Mensaje<textarea name="texto" rows="3" maxlength="1000" data-chat-texto placeholder="Escribí acá, o pegá una captura"></textarea></label>
          ${chatPrevia()}${chatAdjuntar}
          <button class="boton ancho verde">Enviar</button>
        </form>${privacidad}`;
    }
    if (E.chatAbierta && E.chatConv) {
      const c = E.chatConv;
      const ultimoMio = [...c.mensajes].reverse().find(m => m.mio);
      const leyeron = ultimoMio ? c.miembros.filter(m => !m.yo && m.leyo && m.leyo >= ultimoMio.ts).map(m => m.nombre.split(' ')[0]) : [];
      const quienes = c.miembros.filter(m => !m.yo).map(m => m.nombre).join(', ');
      return `<div class="chat-cabeza"><button class="boton claro chico" data-accion="chat-volver">← Mensajes</button>
          <div><h2>${esc(c.nombre)}</h2>${c.tipo === 'grupo' ? `<p class="nota">Con vos: ${esc(quienes)}</p>` : ''}</div>
          ${c.tipo === 'grupo' ? '<button class="boton claro chico" data-accion="chat-sumar">+ Sumar gente</button>' : ''}</div>
        ${E.chatSumar ? `<form data-form="chat-sumar" class="chat-form" autocomplete="off">${E.chatPersonas ? chatElegir(c.miembros.map(m => m.pid)) : '<p class="nota">Cargando…</p>'}<div class="botones"><button class="boton verde">Sumar</button><button type="button" class="boton claro" data-accion="chat-sumar">Cancelar</button></div></form>` : ''}
        <div class="chat-msgs" role="log">
          ${c.hay_mas ? '<p class="nota">Se muestran los últimos mensajes.</p>' : ''}
          ${c.mensajes.map(m => `<div class="chat-msg ${m.mio ? 'mio' : 'otro'}">${m.mio ? '' : `<b>${esc(m.de)}</b>`}${m.ref ? `<span class="chat-ref">Sobre ${esc(m.ref)}</span>` : ''}${chatCaptura(m)}${m.texto ? `<p>${esc(m.texto)}</p>` : ''}<time>${esc(chatCuando(m.ts))}</time></div>`).join('') || '<p class="nota">Todavía no hay mensajes.</p>'}
          ${leyeron.length ? `<p class="nota chat-leido">Leído por ${esc(leyeron.join(', '))}</p>` : ''}
        </div>
        <form data-form="chat-enviar" class="chat-redactar" autocomplete="off">
          <input name="ref" maxlength="80" placeholder="Sobre un socio (opcional)" aria-label="Sobre un socio">
          ${chatPrevia()}
          <div class="chat-fila">${chatAdjuntar}<textarea name="texto" rows="2" maxlength="1000" data-chat-texto placeholder="Escribí o pegá una captura">${esc(E.chatBorrador)}</textarea><button class="boton verde">Enviar</button></div>
        </form>${privacidad}`;
    }
    const lista = E.chat || [];
    return `<div class="chat-cabeza"><h2>Mensajes</h2><button class="boton verde chico" data-accion="chat-nuevo">✉️ Mensaje nuevo</button></div>
      ${lista.length ? `<div class="chat-lista">${lista.map(c => `<button class="chat-item${c.sin_leer ? ' sin-leer' : ''}" data-accion="chat-abrir" data-id="${esc(c.id)}">
          <span class="chat-quien"><b>${esc(c.nombre)}</b>${c.tipo === 'grupo' ? `<small>Grupo · ${c.personas} personas</small>` : ''}</span>
          <span class="chat-ultimo">${c.ultimo ? esc((c.ultimo.mio ? 'Vos: ' : (c.tipo === 'grupo' ? c.ultimo.de.split(' ')[0] + ': ' : '')) + c.ultimo.texto) : 'Sin mensajes'}</span>
          <span class="chat-hora">${c.ultimo ? esc(chatCuando(c.ultimo.ts)) : ''}${c.sin_leer ? `<b class="globito">${c.sin_leer}</b>` : ''}</span></button>`).join('')}</div>`
        : '<div class="vacio"><p>Todavía no tenés conversaciones.</p><p>Tocá “Mensaje nuevo” para escribirle a alguien del equipo o armar un grupo.</p></div>'}
      ${privacidad}`;
  }

  // Después de cada dibujo de la pantalla se completan las capturas que falten
  new MutationObserver(() => { if (E.vista === 'chat' && E.chatConv && app.querySelector('.chat-img')) chatBajarImagenes(); }).observe(app, { childList: true, subtree: true });

  async function accionChat(a, el) {
    if (a === 'chat-quitar') { chatPonerImagen(''); return; }
    if (a === 'chat-ampliar') { el.classList.toggle('grande'); return; }
    if (['chat-abrir', 'chat-volver', 'chat-nuevo'].indexOf(a) >= 0) E.chatImagen = '';
    if (a === 'chat-abrir') { E.chatAbierta = el.dataset.id; E.chatConv = null; E.chatBorrador = ''; E.chatSumar = false; render(); try { await cargarChat(); } catch (e) { falla(e); } render(); }
    else if (a === 'chat-volver') { E.chatAbierta = null; E.chatConv = null; E.chatNuevo = false; E.chatSumar = false; E.chatBorrador = ''; render(); try { await cargarChat(); render(); } catch (e) { /* queda lo que había */ } }
    else if (a === 'chat-nuevo') { E.chatNuevo = true; render(); try { await cargarChat(); render(); } catch (e) { falla(e); } }
    else if (a === 'chat-sumar') { E.chatSumar = !E.chatSumar; render(); if (E.chatSumar && !E.chatPersonas) { try { await cargarChat(); render(); } catch (e) { falla(e); } } }
  }

  async function enviarFormChat(tipo, form) {
    const f = new FormData(form);
    const btn = form.querySelector('button:not([type=button])');
    const para = f.getAll('para');
    const texto = String(f.get('texto') || '').trim();
    try {
      if (tipo === 'chat-nuevo') {
        if (!para.length) { aviso('Elegí al menos a una persona.', true); return; }
        btn.disabled = true;
        if (!texto && !E.chatImagen) { aviso('Escribí algo o agregá una captura.', true); return; }
        btn.disabled = true;
        const r = await cliente.llamar('chat_enviar', { para, texto, imagen: E.chatImagen, nombre: String(f.get('nombre') || '').trim() });
        E.chatImagen = '';
        E.chatNuevo = false; E.chatAbierta = r.id; E.chatConv = null; E.chatBorrador = '';
        await cargarChat();
      } else if (tipo === 'chat-enviar') {
        if (!texto && !E.chatImagen) return;
        btn.disabled = true;
        await cliente.llamar('chat_enviar', { id: E.chatAbierta, texto, imagen: E.chatImagen, ref: String(f.get('ref') || '').trim() });
        E.chatBorrador = ''; E.chatImagen = '';
        await cargarChat();
      } else if (tipo === 'chat-sumar') {
        if (!para.length) { aviso('Elegí a quién sumar.', true); return; }
        btn.disabled = true;
        await cliente.llamar('chat_agregar', { id: E.chatAbierta, para });
        E.chatSumar = false;
        await cargarChat();
        aviso('✅ Listo: ya están en el grupo.');
      }
      render();
    } catch (e) { if (btn) btn.disabled = false; falla(e); }
  }

  // Aviso apenas llega. La pantalla pregunta "¿hay algo nuevo?" con un pedido liviano (chat_novedad: una fila chica, no la mensajería entera):
  // cada 20 s con la app a la vista, cada 60 s en segundo plano, y enseguida al volver a ella. Si algo llegó: numerito en la pestaña y en
  // el título del navegador, sonido corto y aviso del sistema con quién escribió.
  E.chatTs = null;
  let relojMensajes = null;

  function sonidoMensaje() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const c = new Ctx(), t = c.currentTime;
      [[880, 0], [1175, .12]].forEach(([f, d]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.value = f; o.connect(g); g.connect(c.destination);
        g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(.18, t + d + .02); g.gain.exponentialRampToValueAtTime(.0001, t + d + .22);
        o.start(t + d); o.stop(t + d + .25);
      });
      setTimeout(() => c.close && c.close(), 800);
    } catch (e) { /* sin sonido */ }
  }

  function tituloMensajes() {
    document.title = (E.chatSinLeer ? `(${E.chatSinLeer}) ` : '') + 'PulsoMOVE';
  }

  // El cartel vive fuera de #app: render() reescribe todo lo de adentro y se lo llevaría puesto.
  let relojCartel = null;
  // Algunos diálogos de la app (los que se abren con showModal) tapan todo lo demás; un popover queda por encima de ellos.
  function ocultarCartel() {
    const b = document.getElementById('aviso-chat');
    if (!b) return;
    b.className = '';
    try { if (b.matches(':popover-open')) b.hidePopover(); } catch (e) { /* navegador sin popover */ }
  }
  function cartelMensaje(titulo, cuerpo, id) {
    let b = document.getElementById('aviso-chat');
    if (!b) {
      b = document.createElement('div');
      b.id = 'aviso-chat';
      b.setAttribute('role', 'status');
      b.setAttribute('popover', 'manual');
      b.addEventListener('click', ev => {
        if (ev.target.closest('.aviso-chat-x')) { ocultarCartel(); return; }
        const ir = ev.target.closest('[data-ir-chat]');
        if (!ir) return;
        ocultarCartel();
        E.vista = 'chat'; E.chatAbierta = ir.dataset.irChat || null; E.chatConv = null; E.chatNuevo = false; E.chatSumar = false; E.chatBorrador = '';
        render();
        cargarChat().then(render).catch(() => {});
      });
      document.body.appendChild(b);
    }
    b.innerHTML = `<button class="aviso-chat-cuerpo" data-ir-chat="${esc(id || '')}"><b>💬 ${esc(titulo)}</b><span>${esc(cuerpo)}</span></button><button class="aviso-chat-x" aria-label="Cerrar">×</button>`;
    b.className = 'visible';
    try { if (b.showPopover) { if (b.matches(':popover-open')) b.hidePopover(); b.showPopover(); } } catch (e) { /* queda como cartel común */ }
    clearTimeout(relojCartel);
    relojCartel = setTimeout(ocultarCartel, 10000);
  }

  // Al llegar un mensaje con la app abierta, o al abrirla con mensajes sin leer: cartel arriba, sonido y numerito.
  function avisarMensajeNuevo(alAbrir) {
    const c = (E.chat || []).find(x => x.ultimo && !x.ultimo.mio && x.sin_leer);
    if (E.vista === 'chat' && (!c || E.chatAbierta === c.id || !alAbrir)) return;   // ya lo está viendo
    sonidoMensaje();
    const quien = c ? (c.tipo === 'grupo' ? `${c.ultimo.de} en ${c.nombre}` : c.nombre) : 'Alguien del equipo';
    const texto = c ? c.ultimo.texto : '';
    if (E.chatSinLeer > 1) cartelMensaje(`Tenés ${E.chatSinLeer} mensajes sin leer`, c ? `Último de ${quien}: ${texto}` : '', c ? c.id : '');
    else cartelMensaje(quien, texto || 'Mensaje nuevo', c ? c.id : '');
  }

  async function revisarMensajes() {
    clearTimeout(relojMensajes);
    relojMensajes = setTimeout(revisarMensajes, document.hidden ? 120000 : 60000);
    const s = cliente.sesion();
    if (!s || s.debe_cambiar_pin) return;
    try {
      const n = await cliente.llamar('chat_novedad');
      const alAbrir = E.chatTs === null && n.sin_leer > 0;
      const nuevo = E.chatTs !== null && n.ts !== E.chatTs && n.sin_leer > E.chatSinLeer;
      const cambio = n.ts !== E.chatTs || n.sin_leer !== E.chatSinLeer || !E.chat;
      E.chatTs = n.ts;
      if (!cambio) return;
      const antes = JSON.stringify(E.chat);
      await cargarChat();
      tituloMensajes();
      if (nuevo || alAbrir) avisarMensajeNuevo(alAbrir);
      if (E.vista === 'chat') {
        const tx = app.querySelector('[data-chat-texto]');
        if (JSON.stringify(E.chat) !== antes && (!tx || !tx.value) && !E.chatImagen) render();
      } else {
        const b = app.querySelector('.pestanas [data-v="chat"]');
        if (b) b.innerHTML = chatEtiqueta();
      }
    } catch (e) { /* sin conexión o sesión vencida: se reintenta */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarMensajes(); });
  window.addEventListener('focus', () => revisarMensajes());
  setTimeout(revisarMensajes, 2500);

  // Pestaña abierta todo el día (Emanuel, 01/12/2026): la pantalla se actualiza sola cada 5 minutos y al volver a ella.
  // Nunca pisa lo que se está escribiendo ni un cuadro abierto.
  const VISTAS_AUTO = ['hoy', 'sede', 'control', 'cal', 'pase', 'consultas', 'reservas', 'mes', 'rend', 'planes'];
  const CADA_AUTO = 5 * 60 * 1000;
  function refrescarSola() {
    if (document.hidden || !cliente.sesion() || VISTAS_AUTO.indexOf(E.vista) < 0) return;
    if (Date.now() - (E.ultimaCarga || 0) < CADA_AUTO - 5000) return;
    const a = document.activeElement;
    if (E.abierta || E.pedForm || document.querySelector('dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    cargarVista();
  }
  setInterval(refrescarSola, 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(refrescarSola, 400); });

  // la fila de la planilla también se abre con el teclado
  app.addEventListener('keydown', ev => {
    const tr = ev.target.closest && ev.target.closest('tr.pl-fila');
    if (tr && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); plFicha(tr.dataset.id); }
  });

  app.addEventListener('focusin', ev => { if (ev.target.matches && ev.target.matches('[data-extra-busca]')) traerTodosPlanExtra(ev.target); });

  app.addEventListener('input', ev => {
    const t = ev.target;
    if (t.matches && t.matches('[data-extra-busca]')) { E.extraElegido = null; resultadosExtra(t.value); }
    if (t.matches && t.matches('[data-esp-busca]')) { ESP.alEscribir(t); return; }
    if (t.matches && t.matches('[data-tal-busca]')) { if (TAL) TAL.alEscribir(t); return; }
    if (t.matches && t.matches('[data-pl-buscar]')) {
      E.plBusca = t.value;
      const c = document.getElementById('pl-cuerpo');
      if (c && E.pl) c.innerHTML = plTabla();
      return;
    }
    if (t.matches && t.matches('textarea[data-chat-texto]') && E.chatAbierta) E.chatBorrador = t.value;
    else if (t.matches && t.matches('[data-chat-buscar]')) {
      const q = t.value.trim().toLowerCase();
      app.querySelectorAll('.chat-persona').forEach(l => { l.hidden = !!q && l.dataset.nombre.indexOf(q) < 0; });
    } else if (t.matches && t.matches('.chat-persona input')) {
      const n = app.querySelectorAll('.chat-persona input:checked').length;
      const g = app.querySelector('.chat-nombre-grupo');
      if (g) g.hidden = n < 2;
    }
  });

  function chatDespuesDeRender() {
    const m = app.querySelector('.chat-msgs');
    if (m) m.scrollTop = m.scrollHeight;
  }

  // ---------- Liquidación ----------
  // Sueldo por hora + comisión por ingresos nuevos + extras, mes a mes, y las horas que salen del QR de ingreso.
  // Coordinación (admin) ve y edita a todas; cada persona ve solo lo suyo (Emanuel, 12/11/2026).
  const liqPlata = n => (Number(n) < 0 ? '−' : '') + '$' + Math.abs(Math.round(Number(n) || 0)).toLocaleString('es-AR');
  const liqNum = n => (n == null || n === '' ? '—' : String(Math.round(Number(n) * 100) / 100).replace('.', ','));
  const liqCorto = n => (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2).replace('.', ',') + ' M' : Math.round(n / 1000) + ' mil');
  const liqMesCorto = m => nombreMes(m).slice(0, 3) + ' ' + m.slice(2, 4);
  const liqDDMM = f => f.slice(8, 10) + '/' + f.slice(5, 7);
  const LIQ_DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  function liqBorradorDe(p, l) {
    const b = E.liqBorrador;
    if (b && b.dni === p.dni && b.mes === E.liq.mes) return b;
    return { dni: p.dni, mes: E.liq.mes, valor_hora: l.valor_hora || '', horas: l.horas || '', nuevos: l.nuevos_manual ? l.nuevos : '', comision: l.comision_manual ? l.comision : '', nota: l.nota, extras: l.extras.map(x => ({ c: x.c, m: x.m })) };
  }

  function liqCapturar(form) {
    const v = n => { const i = form.querySelector(`[name="${n}"]`); return i ? i.value : ''; };
    return {
      dni: form.dataset.dni, mes: form.dataset.mes, valor_hora: v('valor_hora'), horas: v('horas'), nuevos: v('nuevos'), comision: v('comision'), nota: v('nota'),
      extras: [...form.querySelectorAll('[data-liq-extra]')].map(f => ({ c: f.querySelector('select').value, m: f.querySelector('input').value })),
    };
  }

  function vistaLiquidacion() {
    const D = E.liq;
    if (!D) return '<div class="cargando">Calculando…</div>';
    const admin = D.puede_editar;
    const selector = `<div class="filtros">${D.meses.slice(-12).map(m => `<button class="chip" data-accion="liq-mes" data-m="${m}" aria-pressed="${D.mes === m}">${esc(liqMesCorto(m))}</button>`).join('')}</div>`;
    const p = admin ? D.personas.find(x => x.dni === E.liqDni) : D.personas[0];
    if (p) return `${admin ? '<div class="filtros"><button class="chip" data-accion="liq-volver">← Volver al equipo</button></div>' : ''}${selector}${liqDetalle(p, D, admin)}`;
    const T = D.personas.reduce((a, x) => { const l = x.liquidacion; a.base += l.base; a.comision += l.comision; a.extras += l.total_extras; a.total += l.total; return a; }, { base: 0, comision: 0, extras: 0, total: 0 });
    const filas = D.personas.map(x => {
      const l = x.liquidacion, q = x.qr;
      return `<tr class="fila-tocable" data-accion="liq-persona" data-dni="${esc(x.dni)}" tabindex="0">
        <td><b>${esc(x.nombre)}</b><br><span class="profe">${esc(SEDES[x.sede] || '')}${l.cargado ? '' : ' · sin cargar'}</span></td>
        <td class="num">${liqNum(l.horas)}</td><td class="num">${q.dias_con_qr ? liqNum(q.total) : '—'}</td>
        <td class="num">${l.nuevos == null ? '—' : l.nuevos}${l.etiqueta ? `<br><span class="profe">${esc(l.etiqueta)}</span>` : ''}</td>
        <td class="num">${liqPlata(l.base)}</td><td class="num">${liqPlata(l.comision)}</td><td class="num">${l.total_extras ? liqPlata(l.total_extras) : '—'}</td><td class="num"><b>${liqPlata(l.total)}</b></td></tr>`;
    }).join('');
    return `${selector}<h1 class="titulo">Liquidación <span>·</span> ${nombreMes(D.mes)}</h1>
      <p class="bajada">Tocá una persona para ver el detalle, editar la liquidación y ver sus horas por QR.</p>
      ${D.personas.length ? `<div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Persona</th><th>Horas liquidadas</th><th>Horas por QR</th><th>Nuevos</th><th>Base</th><th>Comisión</th><th>Extras</th><th>Total</th></tr></thead><tbody>${filas}</tbody>
        <tfoot><tr><td colspan="4"><b>Total del equipo</b></td><td class="num"><b>${liqPlata(T.base)}</b></td><td class="num"><b>${liqPlata(T.comision)}</b></td><td class="num"><b>${liqPlata(T.extras)}</b></td><td class="num"><b>${liqPlata(T.total)}</b></td></tr></tfoot></table></div>` : '<div class="vacio">No hay recepcionistas cargados.</div>'}
      <p class="aclara">Sale de las planillas de recepción (pestaña Objetivos): valor hora por horas del mes, más la comisión por ingresos nuevos según el objetivo de la sede, más los extras. Si un mes no está cargado se usa el valor hora y las horas del último mes cargado, y queda marcado "sin cargar". Las horas por QR son una estimación: no reemplazan a las horas liquidadas.</p>
      ${liqConfigForm(D)}`;
  }

  function liqConfigForm(D) {
    const c = D.config, campo = (n, v, ph) => `<input name="${n}" type="number" step="any" min="0" value="${v == null ? '' : esc(v)}" placeholder="${ph || ''}" inputmode="decimal">`;
    const sedes = Object.keys(SEDES).map(s => `<div class="liq-fila"><b>${esc(SEDES[s])}</b>${[0, 1, 2, 3].map(i => `<label class="campo">${esc(D.etiquetas[i])}${campo(`m_${s}_${i}`, (c.metas[s] || [])[i], 'sin objetivo')}</label>`).join('')}</div>`).join('');
    return `<section class="bloque"><div class="bloque-cab"><h2>Objetivos y tarifas · ${nombreMes(D.mes)}</h2><span class="sello">${c.desde ? 'Cargado desde ' + esc(liqMesCorto(c.desde)) : 'Valores de las planillas'}</span></div>
      <form data-form="liq-config" data-mes="${esc(D.mes)}">
        <div class="liq-fila"><b>Plata por ingreso nuevo</b>${[0, 1, 2, 3].map(i => `<label class="campo">${esc(D.etiquetas[i])}${campo('t' + i, c.tarifas[i])}</label>`).join('')}</div>
        <p class="aclara">Ingresos nuevos del mes que hay que alcanzar en cada sede para cada tramo. Los objetivos de las planillas son de 4 horas. Una sede sin objetivos (Bariloche) no calcula la comisión sola: se carga a mano en cada persona.</p>
        ${sedes}
        <div class="botones"><button class="boton verde">Guardar desde ${esc(nombreMes(D.mes))}</button></div>
        <p class="aclara">Vale desde este mes hasta que cargues otra configuración en un mes posterior. Los meses anteriores no cambian.</p>
      </form></section>`;
  }

  function liqDetalle(p, D, admin) {
    const l = p.liquidacion, q = p.qr;
    const filaC = (t, v, cls) => `<tr${cls ? ` class="${cls}"` : ''}><td>${t}</td><td class="num">${v}</td></tr>`;
    const extras = l.extras.map(x => filaC(esc(x.c), liqPlata(x.m))).join('');
    const dif = l.comision_manual && l.comision_calculada != null && l.comision_calculada !== l.comision;
    const metas = l.metas.length === 4 ? `<div class="liq-metas">${l.metas.map((m, i) => `<div class="liq-meta${l.tramo === i ? ' actual' : ''}"><span>${esc(D.etiquetas[i])}</span><b>${liqNum(m)}</b><i>${liqPlata(D.config.tarifas[i])} c/u</i></div>`).join('')}</div>
      <p class="aclara">${l.nuevos == null ? 'Todavía no hay ingresos nuevos para este mes.' : `Llevás ${l.nuevos} ingresos nuevos${l.nuevos_manual ? '' : ' (los cuenta la app)'}. ${l.tramo != null && l.tramo < 3 ? `Para el ${esc(D.etiquetas[l.tramo + 1])} faltan ${liqNum(Math.max(0, l.metas[l.tramo + 1] - l.nuevos))}.` : l.tramo === 3 ? 'Alcanzaste el máximo.' : ''}`}</p>`
      : '<p class="aclara">Esta sede no tiene objetivos de ingresos cargados: la comisión se carga a mano.</p>';
    return `<h1 class="titulo">${esc(p.nombre)} <span>·</span> ${nombreMes(D.mes)}</h1><p class="bajada">${esc(SEDES[p.sede] || '')}${p.turno ? ' · ' + esc(TURNOS[p.turno] || '') : ''}</p>
      ${l.cargado ? '' : '<p class="aclara alerta">Este mes todavía no está cargado: se usan el valor hora y las horas del último mes cargado.</p>'}
      <section class="bloque"><div class="bloque-cab"><h2>${admin ? 'Liquidación del mes' : 'Mis ingresos del mes'}</h2><span class="sello bien">${liqPlata(l.total)}</span></div>
        <table class="tabla compacta liq-resumen"><tbody>
          ${filaC(`Horas: ${liqNum(l.horas)} h × ${liqPlata(l.valor_hora)}`, liqPlata(l.base))}
          ${l.ajuste_horas ? filaC(`<span class="profe">Incluye ${l.ajuste_horas > 0 ? '+' : ''}${liqNum(l.ajuste_horas)} h por coberturas y permisos (planilla: ${liqNum(l.horas_planilla)} h)</span>`, '', 'liq-aparte') : ''}
          ${(p.coberturas || []).map(c => filaC(`<span class="profe">${ddmm(c.fecha)} · ${c.rol === 'cubrio' ? 'Cubriste a ' + esc(c.con || 'otra persona') + ' · +' : (c.con ? esc(c.con) + ' te cubrió · ' + (c.descuenta ? '−' : 'con goce, ') : 'Cambio · ' + (c.descuenta ? '−' : ''))}${liqNum(c.horas)} h</span>`, '', 'liq-aparte')).join('')}
          ${p.sin_goce && p.sin_goce.horas ? filaC(`<span class="profe">Licencia no retribuida (${p.sin_goce.dias.map(ddmm).join(', ')}) · −${liqNum(p.sin_goce.horas)} h</span>`, '', 'liq-aparte') : ''}
          ${filaC(`Comisión por ingresos nuevos${l.comision_manual ? ' (cargada a mano)' : l.tramo != null ? ` · ${l.nuevos} × ${liqPlata(l.tarifa)} · ${esc(l.etiqueta)}` : ''}`, liqPlata(l.comision))}
          ${dif ? filaC(`<span class="profe">Con la regla de objetivos daría ${liqPlata(l.comision_calculada)}</span>`, '', 'liq-aparte') : ''}
          ${extras}
          ${filaC('<b>Total a liquidar</b>', `<b>${liqPlata(l.total)}</b>`, 'liq-total')}
        </tbody></table>
        ${l.nota ? `<p class="aclara">${esc(l.nota)}</p>` : ''}</section>
      ${admin ? '' : resumenVacaciones(p.vacaciones)}
      <section class="bloque"><div class="bloque-cab"><h2>Objetivos de ingresos nuevos</h2></div>${metas}</section>
      ${admin ? liqFormulario(p, l, D) : ''}
      ${liqProgresion(p, D)}
      ${liqQr(p, l, q, D, admin)}`;
  }

  function liqFormulario(p, l, D) {
    const b = liqBorradorDe(p, l);
    const num = (n, v, ph) => `<input name="${n}" type="number" step="any" value="${v == null ? '' : esc(v)}" placeholder="${esc(ph || '')}" inputmode="decimal">`;
    const fila = (x, i) => `<div class="liq-extra" data-liq-extra><select aria-label="Concepto">${D.conceptos.map(c => `<option${c === x.c ? ' selected' : ''}>${esc(c)}</option>`).join('')}${D.conceptos.indexOf(x.c) < 0 && x.c ? `<option selected>${esc(x.c)}</option>` : ''}</select>
      <input type="number" step="any" value="${esc(x.m)}" placeholder="Monto (negativo si se descuenta)" inputmode="decimal" aria-label="Monto"><button type="button" class="boton claro" data-accion="liq-extra-menos" data-i="${i}" aria-label="Quitar">✕</button></div>`;
    return `<section class="bloque"><div class="bloque-cab"><h2>Editar la liquidación</h2><span class="sello">${nombreMes(D.mes)}</span></div>
      <form data-form="liq-guardar" data-dni="${esc(p.dni)}" data-mes="${esc(D.mes)}">
        <div class="liq-fila">
          <label class="campo">Valor por hora${num('valor_hora', b.valor_hora)}</label>
          <label class="campo">Horas del mes${num('horas', b.horas)}</label>
          <label class="campo">Ingresos nuevos <span class="opcional">(vacío: los cuenta la app${l.nuevos_app == null ? '' : ': ' + l.nuevos_app})</span>${num('nuevos', b.nuevos, l.nuevos_app == null ? '' : String(l.nuevos_app))}</label>
          <label class="campo">Comisión a mano <span class="opcional">(vacío: ${l.comision_calculada == null ? 'sin objetivos' : 'la regla da ' + liqPlata(l.comision_calculada)})</span>${num('comision', b.comision)}</label>
        </div>
        <h3 class="liq-sub">Extras del mes</h3>
        ${b.extras.length ? b.extras.map(fila).join('') : '<p class="aclara">Sin extras este mes.</p>'}
        <div class="botones"><button type="button" class="boton claro" data-accion="liq-extra-mas">+ Agregar extra</button></div>
        <label class="campo">Nota <span class="opcional">(opcional)</span><textarea name="nota" maxlength="300">${esc(b.nota)}</textarea></label>
        <div class="botones"><button class="boton verde">Guardar liquidación</button></div>
      </form></section>`;
  }

  function liqProgresion(p, D) {
    const S = p.serie;
    if (!S.length) return '';
    const max = Math.max(1, ...S.map(s => s.total));
    const barras = S.map(s => `<div class="liq-barra${s.mes === D.mes ? ' elegida' : ''}" title="${esc(nombreMes(s.mes))}: ${liqPlata(s.total)}"><span class="liq-v">${liqCorto(s.total)}</span>
      <div class="liq-pila" style="height:${Math.max(3, Math.round(s.total / max * 100))}%">${s.extras > 0 ? `<i class="b-extra" style="flex:${s.extras}"></i>` : ''}${s.comision > 0 ? `<i class="b-com" style="flex:${s.comision}"></i>` : ''}<i class="b-base" style="flex:${Math.max(1, s.base)}"></i></div><span class="mes">${esc(liqMesCorto(s.mes))}</span></div>`).join('');
    const filas = S.slice().reverse().map((s, i, arr) => {
      const ant = arr[i + 1], variacion = ant && ant.total ? Math.round((s.total - ant.total) / ant.total * 1000) / 10 : null;
      const ex = (s.extras_detalle || []).map(x => `${esc(x.c)} ${liqPlata(x.m)}`).join(' · ');
      return `<tr><td>${esc(nombreMes(s.mes))}${s.cargado ? '' : ' <span class="profe">sin cargar</span>'}</td><td class="num">${liqNum(s.horas)}</td><td class="num">${s.nuevos == null ? '—' : s.nuevos}</td><td class="num">${liqPlata(s.base)}</td><td class="num">${liqPlata(s.comision)}</td><td>${ex || '—'}</td><td class="num"><b>${liqPlata(s.total)}</b></td><td class="num">${variacion == null ? '—' : (variacion > 0 ? '+' : '') + String(variacion).replace('.', ',') + '%'}</td></tr>`;
    }).join('');
    return `<section class="bloque"><div class="bloque-cab"><h2>Mes a mes</h2><span class="sello">Últimos ${S.length}</span></div>
      <div class="liq-barras">${barras}</div>
      <p class="liq-leyenda"><i class="b-base"></i>Horas <i class="b-com"></i>Comisión <i class="b-extra"></i>Extras</p>
      <div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Mes</th><th>Horas</th><th>Nuevos</th><th>Base</th><th>Comisión</th><th>Extras</th><th>Total</th><th>Vs. mes anterior</th></tr></thead><tbody>${filas}</tbody></table></div></section>`;
  }

  function liqQr(p, l, q, D, admin) {
    const resumen = q.dias_con_qr
      ? `<div class="liq-metas"><div class="liq-meta"><span>Horas por QR</span><b>${liqNum(q.total)}</b><i>${q.dias_con_qr} días con QR</i></div>
          <div class="liq-meta"><span>Previstas hasta hoy</span><b>${liqNum(q.previstas_pasadas)}</b><i>mes completo: ${liqNum(q.previstas_mes)}</i></div>
          <div class="liq-meta"><span>Liquidadas</span><b>${liqNum(l.horas)}</b><i>${l.horas ? 'el QR lleva el ' + Math.round(q.total / l.horas * 100) + '% de esas horas' : ''}</i></div>
          <div class="liq-meta${q.dias_sin_qr ? ' atencion' : ''}"><span>Días sin QR</span><b>${q.dias_sin_qr}</b><i>días previstos sin escaneo</i></div></div>`
      : '<p class="aclara">Todavía no hay ingresos por QR cargados para este mes.</p>';
    const semanas = q.semanas.length ? `<div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Semana</th><th>Días con QR</th><th>Horas</th></tr></thead><tbody>${q.semanas.map(s => `<tr><td>Desde el ${liqDDMM(s.desde)}</td><td class="num">${s.dias}</td><td class="num"><b>${liqNum(s.horas)}</b></td></tr>`).join('')}</tbody></table></div>` : '';
    const dias = q.dias.length ? `<details class="liq-dias"><summary>Ver día por día</summary><div class="envoltura-tabla"><table class="tabla compacta"><thead><tr><th>Día</th><th>Entrada</th><th>Salida</th><th>Horas</th><th></th></tr></thead><tbody>${q.dias.map(d => `<tr><td>${LIQ_DIAS[(new Date(d.fecha + 'T12:00:00Z').getUTCDay() + 6) % 7]} ${liqDDMM(d.fecha)}</td><td>${esc(d.entrada || '—')}</td><td>${esc(d.salida || '—')}</td><td class="num">${liqNum(d.horas)}</td><td><span class="profe">${d.real ? 'con entrada y salida' : d.fuera ? 'día sin horas previstas' : 'estimada: sin salida por QR'}</span></td></tr>`).join('')}</tbody></table></div></details>` : '';
    const horasDia = admin
      ? `<form data-form="liq-horas" data-dni="${esc(p.dni)}"><div class="liq-fila">${LIQ_DIAS.map((d, i) => `<label class="campo">${d}<input name="d${i}" type="number" step="0.25" min="0" max="16" value="${esc(p.dias_horas[i])}" inputmode="decimal"></label>`).join('')}</div><div class="botones"><button class="boton verde">Guardar horas por día</button></div></form>`
      : `<p class="aclara">Horas previstas por día: ${LIQ_DIAS.map((d, i) => p.dias_horas[i] ? `${d} ${liqNum(p.dias_horas[i])} h` : '').filter(Boolean).join(' · ')}.</p>`;
    return `<section class="bloque"><div class="bloque-cab"><h2>Horas por QR de ingreso</h2><span class="sello">${q.dias_reales} reales · ${q.dias_con_qr - q.dias_reales} estimadas</span></div>
      ${resumen}${semanas}${dias}
      <h3 class="liq-sub">Horas previstas por día</h3>${horasDia}
      <p class="aclara">Cuenta la primera entrada y la última salida de cada día. Si falta la salida o es dudosa, se toman las horas previstas de ese día (se marca "estimada"). Si alguien no escanea, el día queda sin horas: sirve para conversar, no para descontar sin hablarlo.${D.qr_actualizado ? ` Actualizado ${esc(horaLocal(D.qr_actualizado))}.` : ''}</p></section>`;
  }

  // ---------- Eventos ----------

  app.addEventListener('submit', async ev => {
    const form = ev.target;
    const tipo = form.dataset.form;
    if (!tipo) return;
    ev.preventDefault();
    const f = new FormData(form);
    const btn = form.querySelector('button:not([type=button])');
    if (tipo.indexOf('chat-') === 0) { await enviarFormChat(tipo, form); return; }
    if (tipo.indexOf('ped-') === 0) { await enviarFormPedido(tipo, form, btn); return; }
    if (tipo.indexOf('lp-') === 0) { await PLP.enviar(tipo, form, btn); return; }
    if (ENT && tipo.indexOf('ent-') === 0) { await ENT.enviar(tipo, form, btn); return; }
    if (tipo === 'login') {
      btn.disabled = true;
      try {
        const s = await cliente.llamar('login', { dni: f.get('dni'), pin: f.get('pin') });
        cliente.guardarSesion(s);
        olvidarPantallas();   // también si la sesión anterior venció sin tocar «Salir»
        E.mensajeLogin = '';
        E.vista = null;
        E.tareas = null;
        E.chat = null; E.chatSinLeer = 0; E.chatTs = null; E.chatPersonas = null; E.chatAbierta = null; E.chatConv = null;   // los mensajes son de cada persona
        render();
      } catch (e) {
        E.mensajeLogin = e.message;
        render();
      }
    } else if (tipo === 'pin') {
      if (f.get('a') !== f.get('b')) { E.mensajeLogin = 'Los dos PIN no coinciden.'; render(); return; }
      if (!pinValido(String(f.get('a')))) { E.mensajeLogin = PulsoApi.mensaje('pin_invalido'); render(); return; }
      btn.disabled = true;
      try {
        await cliente.llamar('cambiar_pin', { pin_nuevo: f.get('a') });
        cliente.guardarSesion(Object.assign(cliente.sesion(), { debe_cambiar_pin: false }));
        E.mensajeLogin = '';
        render();
        aviso('PIN guardado.');
      } catch (e) { E.mensajeLogin = e.message; render(); }
    } else if (tipo === 'liq-guardar') {
      const b = liqCapturar(form);
      const extras = b.extras.filter(x => x.m !== '').map(x => ({ c: x.c, m: Number(x.m) }));
      btn.disabled = true;
      try {
        await cliente.llamar('liquidacion_guardar', { dni: b.dni, mes: b.mes, datos: { valor_hora: b.valor_hora, horas: b.horas, nuevos: b.nuevos, comision: b.comision, extras, nota: b.nota } });
        E.liqBorrador = null;
        aviso('Liquidación guardada.');
        cargarVista();
      } catch (e) { btn.disabled = false; falla(e); }
    } else if (tipo === 'liq-config') {
      const n = k => f.get(k);
      const tarifas = [0, 1, 2, 3].map(i => n('t' + i));
      const metas = {};
      for (const s of Object.keys(SEDES)) {
        const v = [0, 1, 2, 3].map(i => n(`m_${s}_${i}`));
        if (v.every(x => x === '')) metas[s] = [];
        else if (v.some(x => x === '')) { aviso(`En ${SEDES[s]} completá los 4 objetivos o dejá los 4 vacíos.`, true); return; }
        else metas[s] = v;
      }
      if (tarifas.some(x => x === '')) { aviso('Completá la plata por ingreso nuevo de los 4 tramos.', true); return; }
      btn.disabled = true;
      try { await cliente.llamar('liquidacion_config_guardar', { mes: form.dataset.mes, tarifas, metas }); aviso('Objetivos y tarifas guardados.'); cargarVista(); } catch (e) { btn.disabled = false; falla(e); }
    } else if (tipo === 'cons-guardar') {
      btn.disabled = true;
      try { await cliente.llamar('consulta_actualizar', { id: form.dataset.id, estado: f.get('estado'), proximo_fecha: f.get('fecha') || '', proximo_paso: f.get('paso') || '', nota: f.get('nota') || '' }); aviso('Consulta actualizada.'); cargarVista(); } catch (e) { btn.disabled = false; falla(e); }
    } else if (tipo === 'pase-guardar') {
      btn.disabled = true;
      try { await cliente.llamar('pase_guardar', { pendientes: f.get('pendientes') || '', esperando: f.get('esperando') || '', novedades: f.get('novedades') || '' }); aviso('Pase de turno guardado.'); form.reset(); cargarVista(); } catch (e) { btn.disabled = false; falla(e); }
    } else if (tipo === 'cob-guardar') {
      btn.disabled = true;
      try { await cliente.llamar('cobertura_guardar', { id: form.dataset.id || '', fecha: f.get('fecha'), cubre_dni: f.get('cubre'), titular_dni: f.get('titular') || '', horas: Number(f.get('horas')), motivo: f.get('motivo'), nota: f.get('nota') || '', descuenta: !f.get('goce') }); E.cobEditar = null; aviso('Cobertura guardada: la liquidación del mes ya se ajustó.'); cargarVista(); } catch (e) { btn.disabled = false; falla(e); }
    } else if (tipo === 'liq-horas') {
      btn.disabled = true;
      try { await cliente.llamar('liquidacion_horas_guardar', { dni: form.dataset.dni, dias: [0, 1, 2, 3, 4, 5, 6].map(i => f.get('d' + i) || 0) }); aviso('Horas por día guardadas.'); cargarVista(); } catch (e) { btn.disabled = false; falla(e); }
    } else if (tipo === 'marcar') {
      const marca = { canal: f.get('canal'), resultado: f.get('resultado'), fecha: f.get('fecha') || '', detalle: String(f.get('detalle') || '').trim() };
      const sinTildar = [...form.querySelectorAll('[data-check]')].filter(c => !c.checked).map(c => c.dataset.check);
      if (sinTildar.length) {
        if (!marca.detalle) { E.errorForm = 'Tildá todo, o contá por qué algo quedó sin hacer.'; render(); return; }
        marca.detalle = 'Sin hacer: ' + sinTildar.join(', ') + '. ' + marca.detalle;
      }
      const grupos = [...form.querySelectorAll('[data-quien]')];
      if (grupos.length) {
        const dichas = grupos.map(g => { const c = g.querySelector('input:checked'); return c ? g.dataset.quien + ': ' + c.value : null; });
        if (dichas.some(x => !x)) { E.errorForm = 'Marcá una opción en cada una.'; render(); return; }
        marca.detalle = (dichas.join(' · ') + (marca.detalle ? '. ' + marca.detalle : '')).slice(0, 500);
      }
      if (!marca.canal) { E.errorForm = 'Elegí el canal.'; render(); return; }
      if (validarMarca(marca)) {
        E.errorForm = PIDEN_FECHA.indexOf(marca.resultado) >= 0 && !marca.fecha ? `Con ${marca.resultado} hace falta la fecha.`
          : PIDEN_DETALLE.indexOf(marca.resultado) >= 0 && !marca.detalle ? `Con ${marca.resultado} hace falta escribir el motivo.`
          : 'Elegí el canal y el resultado.';
        render();
        return;
      }
      const conteo = [...form.querySelectorAll('[data-stock]')].map(i => ({ producto: i.dataset.stock, cantidad: i.value }));
      if (conteo.length) marca.stock = conteo;
      const t = E.tareas.find(x => x.id === form.dataset.id);
      btn.disabled = true;
      // La pantalla responde al toque: se muestra como hecha ya mismo y el envío sigue en segundo plano (la marca queda guardada en el equipo antes de enviarse, así que no se pierde).
      // Si el servidor la rechaza, se vuelve atrás y se avisa.
      const antes = { estado: t.estado, resultado_local: t.resultado_local, en_espera: t.en_espera };
      if (marca.resultado === 'ESPERANDO') t.en_espera = { hasta: marca.fecha, detalle: marca.detalle };   // sigue pendiente, pero en espera
      else { t.estado = 'hecha'; t.resultado_local = marca.resultado; }
      E.abierta = null;
      E.errorForm = '';
      E.anclaSaltear = t.id;
      render();
      const pendiente = cliente.marcar(Object.assign({ tarea_id: t.id, abierta_en: E.abiertaEn }, marca));
      aviso(marca.resultado === 'ESPERANDO' ? `Listo: vuelve a aparecer el ${ddmm(marca.fecha)}.` : 'Guardando…');
      const r = await pendiente;
      // Solo se vuelve atrás si rechazaron ESTA tarea: una marca vieja rechazada no la puede dejar como pendiente (31/12/2026)
      const rechazo = r.descartadas.find(d => d.marca.tarea_id === t.id);
      if (rechazo) {
        Object.assign(t, antes);
        E.abierta = t.id;
        render();
        aviso(PulsoApi.mensaje(rechazo.error), true);
        return;
      }
      if (r.descartadas.length) {
        aviso('Una tarea que marcaste antes no se pudo guardar: ' + PulsoApi.mensaje(r.descartadas[0].error), true);
        cargarVista();
        return;
      }
      if (marca.resultado !== 'ESPERANDO') aviso(r.enviada ? (marca.resultado === 'NOTIFICADO' && pideSegundoIntento(t.tipo) && !esSeguimiento(t) ? 'Guardado. Si no responde, te vuelve en unos días.' : 'Guardado.') : 'Guardado en este equipo. Se envía solo cuando vuelva la conexión.', !r.enviada);
      else if (!r.enviada) aviso('Guardado en este equipo. Se envía solo cuando vuelva la conexión.', true);
      E.ultimaMarca = Date.now();
      if (marca.resultado !== 'ESPERANDO') revisarLogros();
      cliente.llamar('mi_dia').then(d => { E.dia = d; if (!E.abierta) render(); revisarAvisos(); }).catch(() => {});
    }
  });

  app.addEventListener('change', ev => {
    const el = ev.target;
    if (el.dataset.accion === 'esp-franja') { ESP.alEscribir(el); return; }
    if (TAL && String(el.dataset.accion || '').indexOf('tal-') === 0) { TAL.accion(el.dataset.accion, el); return; }
    // al elegir el profe, la lista de recepción pasa a ser la de su sede
    if (el.dataset.noesProfe != null || el.dataset.otraProfe != null) {
      const op = E.planes && E.planes.mio && E.planes.mio.opciones;
      const fila = el.closest('.fila-accion'), rec = fila && fila.querySelector('select[data-noes-rec], select[data-otra-rec]');
      if (op && rec) {
        const lista = (op.por_profe || {})[el.value] || op.recepcion;
        rec.innerHTML = opcionesRec(lista);
        fila.querySelector('button').disabled = !lista.length;
      }
      return;
    }
    if (el.dataset.accion === 'tipo') { E.tipo = el.value; render(); }
    if (el.dataset.accion === 'servicio') { E.servicio = el.value; render(); }
    if (el.dataset.tmes) { marcarTareaMes(el.dataset.tmes, el.checked); }
    if (el.dataset.accion === 'aus-pago') {
      cliente.llamar('profe_ausencia_guardar', { id: el.dataset.id, pago: el.value }).then(recargarEquipo).then(() => aviso('✅ Guardado.')).catch(falla);
      return;
    }
    if (el.dataset.accion === 'sabado-elegir') {
      const A = E.planes && E.planes.agenda;
      const s = { fecha: el.dataset.f, sede: el.dataset.s, profe: el.value };
      el.disabled = true;
      cliente.llamar('profe_sabados_guardar', { sabados: [s] }).then(() => {
        if (A) { A.sabados = A.sabados.filter(x => !(x.fecha === s.fecha && x.sede === s.sede)); if (s.profe) A.sabados.push(s); }
        el.disabled = false;
        aviso(s.profe ? `✅ El sábado ${ddmm(s.fecha)} en ${SEDES[s.sede]} va ${s.profe}.` : `Sábado ${ddmm(s.fecha)} sin nadie cargado.`);
      }).catch(e => { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); });
    }
    if (el.dataset.accion === 'pl-profe') { E.plProfe = el.value; render(); }
    if (el.dataset.accion === 'reeval-buscar') { E.reevalBusca = el.value; E.reevalAbierto = true; render(); }
    if (el.dataset.accion === 'resultado') {
      const form = el.closest('form');
      const fecha = PIDEN_FECHA.indexOf(el.value) >= 0;
      const detalle = PIDEN_DETALLE.indexOf(el.value) >= 0;
      form.querySelector('[data-campo=fecha]').hidden = !fecha;
      form.querySelector('[data-ayuda=fecha]').textContent = PREGUNTA_FECHA[el.value] || 'Fecha';
      form.querySelector('[data-ayuda=detalle]').textContent = detalle ? '(motivo, obligatorio)' : '(opcional)';
      form.querySelector('[name=fecha]').required = fecha;
      if (!fecha) form.querySelector('[name=fecha]').value = '';
      form.querySelector('[name=detalle]').required = detalle;
    }
  });

  app.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-accion]');
    if (!el || el.tagName === 'SELECT') return;
    const a = el.dataset.accion;
    if (a === 'turno-wa' || a === 'turno-aviso') { accionTurnoAviso(el); return; }
    if (a === 'tarea-telefono') { accionTareaTelefono(el); return; }
    if (a === 'turno-ingreso') { accionTurnoIngreso(el); return; }
    if (a === 'cal-profe-fuera') { dialogoProfeFuera(el.dataset.f, el.dataset.s, el.dataset.ss); return; }
    if (a === 'cal-reservar') { dialogoTurno(el.dataset.f, el.dataset.s, el.dataset.ss); return; }
    if (a === 'cal-franjas') { dialogoFranjas(); return; }
    if (a === 'cal-editar') { const dlg = el.closest('dialog'); if (dlg) dlg.close(); dialogoEditar(el.dataset.id); return; }
    if (a === 'cal-reprogramar') { const dlg = el.closest('dialog'); if (dlg) dlg.close(); dialogoReprogramar(el.dataset.id); return; }
    if (a === 'cal-estado') {
      if (el.dataset.e === 'cancelado' && !confirm(`¿Cancelar la evaluación de ${el.dataset.socio}?`)) return;
      const dlg = el.closest('dialog'); if (dlg) dlg.close();
      el.disabled = true;
      try { await cliente.llamar('agenda_estado', { id: el.dataset.id, estado: el.dataset.e }); cargarVista(); } catch (e) { el.disabled = false; falla(e); }
      return;
    }
    if (a === 'cal-sede') { E.calSede = el.dataset.s; render(); return; }
    if (a === 'cal-prof' || a === 'cal-prof-todos' || a === 'cal-prof-nadie') {
      const nombres = Array.prototype.map.call(app.querySelectorAll('[data-accion="cal-prof"]'), x => x.dataset.p);
      const oc = (E.calOcultos || []).slice();
      if (a === 'cal-prof') { const i = oc.indexOf(el.dataset.p); if (i >= 0) oc.splice(i, 1); else oc.push(el.dataset.p); }
      E.calOcultos = a === 'cal-prof-todos' ? [] : a === 'cal-prof-nadie' ? nombres : oc;
      try { localStorage.setItem('pulso_cal_ocultos', JSON.stringify(E.calOcultos)); } catch (e2) { /* sin guardar */ }
      render(); return;
    }
    if (a === 'cal-dia') { E.calDia = el.dataset.f; render(); const d = app.querySelector('.cal-detalle'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    if (a === 'cal-mes') { E.calMes = el.dataset.m; E.calDia = ''; cargarVista(); return; }
    if (a === 'cal-nav') { E.calDia = el.dataset.d; if (el.dataset.modo) E.calModo = el.dataset.modo; cargarVista(); return; }
    if (a === 'cal-modo') {
      const nuevo = el.dataset.modo, c = E.cal;
      if (nuevo === 'mes') { E.calMes = (E.calDia || (c && c.hoy) || '').slice(0, 7) || E.calMes; }
      else if (!E.calDia || E.calDia.slice(0, 7) !== (c ? c.mes : '')) E.calDia = (c && c.hoy && c.hoy.slice(0, 7) === (E.calMes || c.mes)) ? c.hoy : ((E.calMes || (c && c.mes)) + '-01');
      E.calModo = nuevo; cargarVista(); return;
    }
    if (a === 'cal-evento') {
      const h = PulsoCalendario.detalleTurno(E.cal, el.dataset.id, esc);
      if (h) dialogo(h, d => {
        d.addEventListener('click', async ev2 => {
          if (tocoAfuera(ev2, d)) { d.close(); return; }
          const b = ev2.target.closest('[data-accion]');
          if (!b) return;
          if (b.dataset.accion === 'cerrar-dialogo') { d.close(); return; }
          if (b.dataset.accion === 'cal-editar') { d.close(); dialogoEditar(b.dataset.id); return; }
          if (b.dataset.accion === 'cal-reprogramar') { d.close(); dialogoReprogramar(b.dataset.id); return; }
          if (b.dataset.accion !== 'cal-estado') return;
          if (b.dataset.e === 'cancelado' && !confirm(`¿Cancelar la evaluación de ${b.dataset.socio}?`)) return;
          b.disabled = true;
          try { await cliente.llamar('agenda_estado', { id: b.dataset.id, estado: b.dataset.e }); d.close(); cargarVista(); } catch (e) { b.disabled = false; falla(e); }
        });
      });
      return;
    }
    if (a === 'cal-hueco') { if (ev.target === el && E.cal && E.cal.puede_reservar && el.dataset.f >= E.cal.hoy && new Date(el.dataset.f + 'T12:00:00Z').getUTCDay()) dialogoTurno(el.dataset.f, el.dataset.s, (E.cal.agenda_sedes || []).join(',')); return; }
    if (a === 'cerrar-dialogo') { const d = el.closest('dialog'); if (d) d.close(); return; }
    if (a === 'ir-socio') {
      ev.preventDefault(); ev.stopPropagation();
      window.open(MOVE_ADMIN + encodeURIComponent(el.dataset.s) + (el.dataset.t ? '?tab=' + encodeURIComponent(el.dataset.t) : ''), '_blank', 'noopener');
      return;
    }
    if (a === 'salir') {
      const irse = () => { if (salirDeLaApp()) render(); };
      if (faltaElCierre()) recordarCierre(irse); else irse();
    } else if (a === 'hacer-cierre') { E.cierrePospuesto = 0; dialogoCierre(); }
    else if (a === 'cerrar-app') cerrarApp();
    else if (a.indexOf('chat-') === 0) accionChat(a, el);
    else if (a.indexOf('ped-') === 0) await accionPedido(a, el);
    else if (a.indexOf('mej-') === 0) await accionMejora(a, el);
    else if (a.indexOf('esp-') === 0) await ESP.accion(a, el);
    else if (a.indexOf('tal-') === 0) { if (TAL) await TAL.accion(a, el); }
    else if (a.indexOf('dir-') === 0) await DIR.accion(a, el);
    else if (a.indexOf('pds-') === 0) await PDS.accion(a, el);
    else if (a.indexOf('lp-') === 0) await PLP.accion(a, el);
    else if (ENT && a.indexOf('ent-') === 0) await ENT.accion(a, el);
    else if (IK && a.indexOf('ik-') === 0) IK.accion(a, el);
    else if (a === 'fichaje') {
      el.disabled = true;
      try {
        const r = await cliente.llamar('fichaje_marcar', { id: el.dataset.id, que: el.dataset.que });
        mostrarFichajes({ filas: r.filas, reservas: E.fichajes ? E.fichajes.reservas : [], detenido: E.fichajes ? E.fichajes.detenido : '' });
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'reserva') {
      el.disabled = true;
      try {
        const campo = [...document.querySelectorAll('.reserva-detalle')].find(i => i.dataset.id === el.dataset.id);
        const r = await cliente.llamar('reserva_marcar', { id: el.dataset.id, que: el.dataset.que, detalle: campo ? campo.value : '' });
        mostrarFichajes(Object.assign({}, E.fichajes, { reservas: r.reservas }));
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'reservas-plegar') { E.reservasPlegadas = !E.reservasPlegadas; conservarLugar(() => { document.getElementById('banda-reservas').outerHTML = bandaReservas(); }); }
    else if (a === 'vista') irA(el.dataset.v);
    else if (a === 'grupo') { const x = pestanasDisponibles().find(q => q[2] === el.dataset.g); if (x) irA(x[0]); }
    else if (a === 'plan-marcar') {
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_marcar', { id: el.dataset.id, hecha: el.dataset.hecha === '1' });
        const M = E.planes && E.planes.mio;
        if (M) {
          const t = M.hoy.find(x => x.id === r.tarea.id);
          if (t) { const antes = t.estado; Object.assign(t, r.tarea); if (antes !== t.estado) { const d = t.estado === 'hecha' ? 1 : -1; M.resumen.hechas_hoy += d; M.resumen.hechas_mes += d; const quedan = M.hoy.filter(x => x.estado === 'pendiente'); M.resumen.pendientes_hoy = quedan.length; M.resumen.atrasadas = quedan.filter(x => x.atraso > 0).length; } }
          // un plan del profe que está cubriendo (vacaciones)
          (M.cubriendo || []).forEach(c => { const x = c.hoy.find(y => y.id === r.tarea.id); if (x) Object.assign(x, r.tarea); });
        }
        if (M && r.dia_completo) M.mes = Object.assign({}, M.mes, { hoy_completo: r.dia_completo, dias_completos: ((M.mes || {}).dias_completos || 0) + 1 });
        render();
        if (el.dataset.hecha === '1') { if (r.dia_completo) festejarDia(r); else aviso('✅ ¡Bien! Plan renovado.'); }
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'pmes-ver') { E.pmesVer = el.dataset.m; render(); }
    else if (a === 'planes-sede') { E.sedeElegida = el.dataset.s; E.planes = null; E.profeVer = null; render(); cargarVista(); }
    else if (a === 'panel-sede') { E.panelSede = el.dataset.s; E.panelAbierto = ''; render(); }
    else if (a === 'panel-abrir') { E.panelAbierto = E.panelAbierto === el.dataset.d ? '' : el.dataset.d; render(); }
    else if (a === 'panel-registrar') {
      el.disabled = true;
      cliente.llamar('panel_registro', { dni: el.dataset.d, registra: !!el.dataset.r }).then(() => cargarVista()).catch(e => { el.disabled = false; falla(e); });
    }
    else if (a === 'profe-ver') { E.profeVer = el.dataset.p; render(); window.scrollTo(0, 0); }
    else if (a === 'profe-volver') { E.profeVer = null; render(); }
    else if (a === 'tmes-abrir') { E.tmesVer = true; render(); window.scrollTo(0, 0); }
    else if (a === 'tmes-cerrar') { E.tmesVer = false; render(); }
    else if (a === 'tmes-cual') { E.tmesCual = el.dataset.c; render(); }
    else if (a === 'liq-mes') { E.liqMes = el.dataset.m; if (E.vista === 'liq') { E.liq = null; E.liqBorrador = null; render(); cargarVista(); } else render(); }   // en Liquidación hay que pedir el mes al servidor (este caso tapaba al de más abajo y noviembre no abría)
    else if (a === 'estado-mes') { E.estadoMes = el.dataset.m; render(); }
    else if (a === 'alm-dia') { E.almDia = E.almDia === el.dataset.f ? '' : el.dataset.f; render(); }
    else if (a === 'memb-mes') { E.membMes = el.dataset.m; render(); }
    else if (a === 'pl-ficha') plFicha(el.dataset.id);
    else if (a === 'pl-filtro') {
      // Desde un contador: si ya estaba elegido, volver a "Todos"; y bajar hasta la tabla para ver quiénes son
      const bajar = el.dataset.bajar === '1';
      const k = el.dataset.f, sel = plSel();
      if (bajar) E.plFiltros = sel.length === 1 && sel[0] === k ? [] : [k];
      else E.plFiltros = k === 'todos' ? [] : sel.indexOf(k) >= 0 ? sel.filter(x => x !== k) : plSinGrupo(sel, k).concat(k);
      render();
      if (bajar) { const t = document.getElementById('pl-cuerpo'); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
    else if (a === 'pl-orden') {
      const c = el.dataset.c, o = E.plOrden;
      E.plOrden = !o || o.c !== c ? { c: c, dir: -1 } : o.dir < 0 ? { c: c, dir: 1 } : null;
      const cuerpo = document.getElementById('pl-cuerpo');
      if (cuerpo && E.pl) cuerpo.innerHTML = plTabla(); else render();
    }
    else if (a === 'pl-modo') { E.plModo = el.dataset.m; render(); cargarVista(); }
    else if (a === 'pl-online') { E.plOnline = !!el.dataset.o; E.plProfe = ''; render(); }
    else if (a === 'pl-sede') { E.plOnline = false; E.plSede = el.dataset.s; E.plProfe = ''; E.pl = MEMORIA[clavePl()] || null; render(); cargarVista(); }
    else if (a === 'pl-excel') plExcel();
    else if (a === 'tmes-quitar') { el.closest('[data-tmes-fila]').remove(); }
    else if (a === 'tmes-agregar') { app.querySelector('.tmes-editor').insertAdjacentHTML('beforeend', app.querySelector('#tpl-tmes').innerHTML); }
    else if (a === 'tmes-guardar') {
      const caja = app.querySelector('.tmes-editor');
      const tareas = [...caja.querySelectorAll('[data-tmes-fila]')].map(f => ({ id: f.dataset.id, texto: f.querySelector('[data-c=texto]').value.trim(), pide_nota: f.querySelector('[data-c=pide_nota]').value.trim() })).filter(t => t.texto);
      if (!tareas.length) { aviso('Cargá al menos una tarea.', true); return; }
      el.disabled = true;
      try {
        await cliente.llamar('profe_tareas_mes_guardar', { mes: caja.dataset.mes, tareas });
        E.planes = await cliente.llamar('profe_tareas', E.sedeElegida ? { sede: E.sedeElegida } : {});
        render();
        aviso(`✅ Guardadas las ${tareas.length} tareas de ${nombreMes(caja.dataset.mes + '-01')}.`);
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'tmes-nota') { await marcarTareaMes(el.dataset.id, null); }
    else if (a === 'ag-sede') { E.agSede = el.dataset.s; render(); }
    else if (a === 'cal-dia') { E.calDia = el.dataset.f; E.calAus = el.dataset.f.slice(0, 7); render(); }
    else if (a === 'cal-mes') {
      const d = new Date((E.calAus || E.planes.hoy.slice(0, 7)) + '-15T12:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + Number(el.dataset.d));
      E.calAus = d.toISOString().slice(0, 7); E.calDia = '';
      render();
    }
    else if (a === 'cubre-otro') { el.closest('.form-aus').querySelector('.cubren-nuevos').insertAdjacentHTML('beforeend', app.querySelector('#tpl-cubre').innerHTML); }
    else if (a === 'cubre-quitar-fila') { const f = el.closest('[data-cubre]'); if (f.parentElement.querySelectorAll('[data-cubre]').length > 1) f.remove(); else f.querySelectorAll('[data-c]').forEach(x => { x.value = ''; }); }
    else if (a === 'aus-guardar') {
      const v = k => (app.querySelector('[data-aus="' + k + '"]') || {}).value || '';
      if (!v('desde') || !v('hasta') || v('hasta') < v('desde')) { aviso('Revisá las fechas: "hasta" no puede ser antes de "desde".', true); return; }
      const cubren = leerCubren(el.closest('.form-aus'));
      if (!cubren) return;
      el.disabled = true;
      try {
        await cliente.llamar('profe_ausencia_guardar', { profe_dni: v('profe'), desde: v('desde'), hasta: v('hasta'), tipo: v('tipo'), pago: v('tipo') === 'vacaciones' ? '' : v('pago'), nota: v('nota'), cubren });
        await recargarEquipo();
        aviso('✅ Guardado. Desde mañana a las 6:00 el reparto ya lo tiene en cuenta.');
      } catch (e) { el.disabled = false; aviso(e.codigo === 'datos_invalidos' ? 'Revisá quién cubre: sus días tienen que estar dentro de la ausencia y no puede cubrirse a sí mismo.' : PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'cubre-agregar' || a === 'cubre-sacar' || a === 'cubre-clase') {
      const au = (E.planes.agenda.ausencias || []).find(x => x.id === el.dataset.id);
      if (!au) return;
      let cubren, antes = null;
      if (a === 'cubre-sacar') {
        cubren = au.cubren.filter((c, i) => i !== Number(el.dataset.i));
        antes = au.cubren.slice();
      } else if (a === 'cubre-clase') {
        cubren = au.cubren.map((c, i) => (i !== Number(el.dataset.i) ? c : Object.assign({}, c, { tipo: c.tipo === 'clase' ? '' : 'clase', clase: c.clase || '' })));
      } else {
        const nuevos = leerCubren(el.closest('.agregar-cubre'));
        if (!nuevos) return;
        if (!nuevos.length) { aviso('Elegí quién lo cubre.', true); return; }
        cubren = au.cubren.concat(nuevos);
      }
      el.disabled = true;
      try {
        await cliente.llamar('profe_ausencia_guardar', { id: au.id, cubren });
        await recargarEquipo();
        if (antes) avisoDeshacer('Cobertura sacada.', async () => { await cliente.llamar('profe_ausencia_guardar', { id: au.id, cubren: antes }); await recargarEquipo(); });
        else aviso('✅ Guardado.');
      } catch (e) { el.disabled = false; aviso(e.codigo === 'datos_invalidos' ? 'Revisá quién cubre: sus días tienen que estar dentro de la ausencia y no puede cubrirse a sí mismo.' : PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'aus-borrar') {
      if (!confirm('¿Quitar estas vacaciones?')) return;
      try {
        await cliente.llamar('profe_ausencia_guardar', { borrar: el.dataset.id });
        E.planes = await cliente.llamar('profe_tareas', E.sedeElegida && tiene('admin') ? { sede: E.sedeElegida } : {});
        render();
      } catch (e) { aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'agenda-abrir') { E.agendaVer = true; render(); window.scrollTo(0, 0); }
    else if (a === 'agenda-cerrar') { E.agendaVer = false; render(); }
    else if (a === 'horario-quitar') { el.closest('[data-franja]').remove(); }
    else if (a === 'horario-agregar') {
      const tpl = app.querySelector('#tpl-franja');
      el.closest('.horario-profe').querySelector('.franjas').insertAdjacentHTML('beforeend', tpl.innerHTML);
    }
    else if (a === 'horario-guardar') {
      const caja = el.closest('.horario-profe');
      const profe = caja.dataset.p;
      const A = E.planes.agenda;
      const porSede = {};
      let mal = false;
      caja.querySelectorAll('[data-franja]').forEach(f => {
        const dias = [...f.querySelectorAll('[data-h=d]:checked')].map(x => x.value).join(',');
        const desde = f.querySelector('[data-h=desde]').value, hasta = f.querySelector('[data-h=hasta]').value, sede = f.querySelector('[data-h=sede]').value;
        if (!dias || !desde || !hasta || desde >= hasta) mal = true;
        (porSede[sede] = porSede[sede] || []).push({ dias, desde, hasta });
      });
      if (mal) { aviso('Revisá las franjas: cada una necesita al menos un día y un horario "desde" antes del "hasta".', true); return; }
      const sedes = Object.keys(porSede);
      A.horarios.filter(h => mismoN(h.profe, profe) && A.editables.indexOf(h.sede) >= 0).forEach(h => { if (sedes.indexOf(h.sede) < 0) sedes.push(h.sede); });
      el.disabled = true;
      try {
        let r = null;
        for (const s of sedes) r = await cliente.llamar('profe_horarios_guardar', { profe, sede: s, filas: porSede[s] || [] });
        E.planes = await cliente.llamar('profe_tareas', E.sedeElegida ? { sede: E.sedeElegida } : {});
        render();
        aviso(`✅ Guardado el horario de ${profe}${r ? ': ' + r.horas_semana + ' h por semana' : ''}.`);
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'rotacion-guardar') {
      const sede = el.dataset.s;
      const caja = el.closest('.rotacion-sede');
      const profes = [...caja.querySelectorAll('[data-rot]:checked')].map(x => x.dataset.rot);
      if (profes.length < 2 && !confirm(`Con ${profes.length ? 'una sola persona' : 'nadie'} no hay rotación en ${SEDES[sede]}: los sábados vacíos quedan para cargar a mano. ¿Guardar igual?`)) return;
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_rotacion_guardar', { sede, profes });
        E.planes = await cliente.llamar('profe_tareas', E.sedeElegida ? { sede: E.sedeElegida } : {});
        render();
        aviso(`✅ En ${SEDES[sede]} trabajan los sábados: ${r.rotacion.map(n => n.split(' ')[0]).join(', ') || 'nadie'}.${r.rearmados ? ` Rearmamos ${r.rearmados} sábados.` : ''}`);
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'sabado-rotar') {
      const sede = el.dataset.s;
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_sabados_generar', { sede });
        E.planes = await cliente.llamar('profe_tareas', E.sedeElegida ? { sede: E.sedeElegida } : {});
        render();
        const n = r.nuevos[sede] || 0;
        aviso(n ? `✅ ${n} sábados de ${SEDES[sede]} cargados con la rotación. Revisalos por si hay vacaciones o cambios.` : `Los sábados de ${SEDES[sede]} ya estaban completos (para la rotación hacen falta al menos dos profes de lunes a viernes).`);
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'feriado-marcar' || a === 'feriado-quitar' || a === 'feriado-resp') {
      const f = el.dataset.f;
      const pedido = { fecha: f };
      if (a === 'feriado-marcar') { const n = prompt(`¿Qué feriado es el sábado ${ddmm(f)}?`, 'Feriado'); if (n === null) return; pedido.nombre = n.trim() || 'Feriado'; }
      if (a === 'feriado-quitar') pedido.borrar = true;
      if (a === 'feriado-resp') { pedido.se_trabaja = el.dataset.r; pedido.reordenar = !!el.dataset.reordenar; }
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_feriado', pedido);
        E.planes = await cliente.llamar('profe_tareas', E.sedeElegida ? { sede: E.sedeElegida } : {});
        render();
        aviso(a === 'feriado-marcar' ? `🎌 Sábado ${ddmm(f)} marcado como feriado: contestá si se trabaja.` : a === 'feriado-quitar' ? `Sábado ${ddmm(f)} sin feriado.`
          : pedido.se_trabaja === 'si' ? `✅ El ${ddmm(f)} se trabaja: queda como estaba.` : `✅ El ${ddmm(f)} queda cerrado${r.movidos ? ` y reordenamos ${r.movidos} sábados: cada uno pasó al siguiente` : ''}.`);
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'reeval-abrir') { E.reevalAbierto = !el.parentElement.open; }
    else if (a === 'aud-seccion') { E.audSeccion = el.dataset.s; E.audAbierto = true; render(); }
    else if (a === 'aud-abrir') { E.audAbierto = !el.parentElement.open; }
    else if (a === 'aud-marcar' || a === 'aud-dejar') {
      const id = el.dataset.id;
      const que = a === 'aud-dejar' ? 'dejar' : el.dataset.que;
      const pedido = { id, que };
      if (que === 'dejar') {
        const campo = attr => [...app.querySelectorAll('[' + attr + ']')].find(x => x.getAttribute(attr) === id);
        const m = (campo('data-aud-motivo') || {}).value || '', nota = ((campo('data-aud-nota') || {}).value || '').trim();
        pedido.motivo = m === 'otro' || !m ? nota : m + (nota ? ': ' + nota : '');
        if (!pedido.motivo) { aviso('Elegí por qué lo dejás así.', true); return; }
      }
      el.disabled = true;
      try {
        await cliente.llamar('profe_auditoria_marcar', pedido);
        E.planes = await cliente.llamar('profe_tareas', {});
        render();
        const A = E.planes.mio && E.planes.mio.auditoria, D = A && A.dia;
        const meta = D && D.hechas >= D.meta && que !== 'deshacer' && que !== 'otro_dia' ? ' 🎉 Cumpliste la meta de hoy.' : '';
        aviso({ corregi: '✅ Anotado: mañana lo miramos en MOVE.', dejar: '🤚 Listo: queda así, con tu motivo.', otro_dia: '📅 Pasa al próximo día hábil.', deshacer: '↩️ Deshecho.' }[que] + meta);
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'contacto-extra') dialogoContactoExtra();
    else if (a === 'ir-combos') irA('combos');
    else if (a === 'aviso-resp') {
      const av = avisoActual(el.dataset.src, el.dataset.s), r = el.dataset.r;
      if (!av) return;
      if (r === 'no_se' || r === 'sin_respuesta') {
        el.disabled = true;
        try { await enviarAviso({ socio_id: av.socio_id, respuesta: r }, el.dataset.src, av); } catch (e) { el.disabled = false; falla(e); }
      } else dialogoAviso(av, r, el.dataset.src);
    }
    else if (a === 'aviso-kine') {
      const av = avisoActual(el.dataset.src, el.dataset.s);
      if (!av) return;
      el.disabled = true;
      try { await enviarAviso({ socio_id: av.socio_id, respuesta: 'kine', kine: el.dataset.k }, el.dataset.src, av); } catch (e) { el.disabled = false; falla(e); }
    }
    else if (a === 'aviso-dueno') {
      const av = (((E.planes || {}).mio || {}).avisos_dueno || []).find(x => x.id === el.dataset.id);
      if (!av) return;
      if (el.dataset.r === 'no') dialogoAvisoDueno(av);
      else { el.disabled = true; try { await enviarAvisoDueno(av, 'si', ''); } catch (e) { el.disabled = false; falla(e); } }
    }
    else if (a === 'extra-elegir') {
      const todos = sociosDeOtros((E.planes && E.planes.mio) || {}).concat(E.planExtraTodos || []);
      const x = todos.find(y => String(y.socio_id) === el.dataset.id);
      const campo = app.querySelector('[data-extra-busca]');
      if (x && campo) { campo.value = x.socio_nombre; E.extraElegido = x; const c = app.querySelector('[data-extra-res]'); if (c) c.innerHTML = ''; }
    }
    else if (a === 'extra-reintentar') { E.planExtraTodos = null; traerTodosPlanExtra(); }
    else if (a === 'plan-extra') {
      const campo = app.querySelector('[data-extra-busca]');
      const socios = sociosDeOtros((E.planes && E.planes.mio) || {}).concat(E.planExtraTodos || []);
      const nombre = (campo && campo.value || '').trim().toLowerCase();
      const s = (E.extraElegido && E.extraElegido.socio_nombre.toLowerCase() === nombre ? E.extraElegido : null) || socios.find(x => x.socio_nombre.toLowerCase() === nombre) || (nombre.length > 2 && socios.filter(x => x.socio_nombre.toLowerCase().indexOf(nombre) >= 0).length === 1 ? socios.find(x => x.socio_nombre.toLowerCase().indexOf(nombre) >= 0) : null);
      if (!s) { aviso('Elegí el socio de la lista: escribí su nombre y tocá la sugerencia.', true); return; }
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_plan_extra', { socio_id: s.socio_id });
        await cargarVista();
        aviso(`✅ Anotado: hiciste el plan de ${s.socio_nombre}. Te cuenta a vos.` + (r.aviso_dueno ? ` Le preguntamos a ${r.aviso_dueno} si es su socio.` : ''));
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'no-es-mio') {
      const s = el.dataset.s, art = el.closest('article');
      const valor = attr => { const x = art.querySelector('select[' + attr + ']'); return x ? x.value : ''; };
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_no_es_mio', { socio_id: s, profe: valor('data-noes-profe'), dni: valor('data-noes-rec') });
        await cargarVista();
        aviso(`✅ Listo: le avisamos a ${r.recepcionista} para que le cambie el profesor. Ya no te aparece.`);
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'plan-traer' || a === 'plan-deshacer') {
      el.disabled = true;
      try {
        const r = await cliente.llamar(a === 'plan-traer' ? 'profe_adelantar' : 'profe_deshacer', { id: el.dataset.id });
        await cargarVista();
        aviso(a === 'plan-traer' ? '👉 Listo: lo tenés para hoy.' : r.aviso_recepcion === 'cancelado' ? '↩️ Deshecho. También cancelamos el aviso a recepción.'
          : r.aviso_recepcion === 'ya_hecho' ? '↩️ Deshecho. Ojo: recepción ya había hecho el cambio de profesor; si hay que volverlo atrás, avisales.' : '↩️ Deshecho: volvió a tu lista.');
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'otra-situacion') {
      const id = el.dataset.id, que = el.dataset.que;
      const valor = attr => { const s = [...app.querySelectorAll('[' + attr + ']')].find(x => x.getAttribute(attr) === id); return s ? s.value : ''; };
      const vuelve = que === 'vacaciones' ? valor('data-vac') : '';
      if (que === 'vacaciones' && !vuelve) {   // sin fecha no se guarda: se abre el porqué
        const porque = el.closest('.fila-accion').querySelector('.porque'); if (porque) porque.open = true;
        aviso('Poné la fecha en que vuelve.', true);
        return;
      }
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_otra_situacion', que === 'papel' ? { id, que } : que === 'vacaciones' ? { id, que, hasta: vuelve } : { id, que, profe: valor('data-otra-profe'), dni: valor('data-otra-rec') });
        await cargarVista();     // así aparece enseguida el socio que ocupa su lugar
        if (r.dia_completo) festejarDia(r);
        else aviso((que === 'papel' ? '📄 Anotado: tiene el plan en papel.' : que === 'vacaciones' ? `🏖 Anotado: vuelve a tu lista el ${ddmm(vuelve)}.` : `✅ Listo: le avisamos a ${r.recepcionista}.`) + (M && M.proximas.length ? ' Si querés, traé uno de los próximos con "Traerlo a hoy".' : ''));
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'revision-responder') {
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_responder_revision', { id: el.dataset.id, respuesta: el.dataset.r });
        const R = E.planes && E.planes.mio && E.planes.mio.revisiones;
        if (R) { const x = R.lista.find(v => v.id === r.revision.id); if (x) { const tenia = (x.saltos || []).length; Object.assign(x, r.revision); if (tenia) R.resumen.saltos_sin_responder = Math.max(0, R.resumen.saltos_sin_responder - 1); } }
        render();
        aviso(el.dataset.r === 'correcta' ? '✅ Anotado: la progresión es correcta.' : el.dataset.r === 'visto' ? '👀 Listo.' : '✏️ Anotado: la vas a corregir en MOVE.');
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'reeval-pedir') {
      el.disabled = true;
      try {
        const sel = [...app.querySelectorAll('select[data-reeval-a]')].find(s => s.dataset.reevalA === el.dataset.s && s.closest('article') === el.closest('article'));
        const r = await cliente.llamar('profe_pedir_reeval', Object.assign({ socio_id: el.dataset.s, fecha: el.dataset.f, hora: el.dataset.h }, sel ? { dni: sel.value } : {}));
        const R = E.planes && E.planes.mio && E.planes.mio.reeval;
        if (R) [].concat(R.recomendadas, R.proyectadas || [], R.socios).forEach(x => { if (x.socio_id === el.dataset.s) x.pedida = true; });
        render();
        aviso(`✅ Listo: se lo pediste a ${r.recepcionista}. Le aparece como tarea importante${r.desde && r.desde > E.planes.hoy ? ' el ' + ddmm(r.desde) + ', cuando vuelva' : ''}.`);
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'reeval-hecha') {
      const art = el.closest('article'), inp = art && art.querySelector(`[data-hecha-fecha="${el.dataset.s}"]`);
      if (!inp || !inp.value) { aviso('Poné qué día la reevaluaste.', true); return; }
      el.disabled = true;
      try {
        const r = await cliente.llamar('profe_ya_reevaluada', { socio_id: el.dataset.s, fecha: inp.value });
        aviso(r.estado === 'confirmada' ? '✅ Listo: la evaluación está en MOVE y coincide.' : `✅ Anotado. La buscamos en MOVE hasta 4 días después del ${ddmm(inp.value)}; si no aparece, te la volvemos a mostrar.`);
        cargarVista();
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'reeval-posponer' || a === 'reeval-quitar') {
      const art = el.closest('article'), campo = c => art && art.querySelector(`[data-pos-${c}="${el.dataset.s}"]`);
      el.disabled = true;
      try {
        if (a === 'reeval-posponer') {
          const motivo = campo('motivo').value, fecha = campo('fecha').value, nota = campo('nota').value.trim();
          if (motivo === 'Otro' && !nota) { el.disabled = false; aviso('Si elegís «Otro», contanos el motivo en el detalle.', true); return; }
          await cliente.llamar('profe_posponer_reeval', { socio_id: el.dataset.s, motivo: motivo, fecha: fecha, nota: nota });
          aviso(`⏸ Listo: te la vuelvo a mostrar el ${ddmm(fecha)}.`);
        } else {
          await cliente.llamar('profe_reeval_quitar', { socio_id: el.dataset.s });
          aviso('✅ Listo: vuelve a aparecer.');
        }
        cargarVista();
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'filtro') { E.filtro = el.dataset.f; E.abierta = null; render(); }
    else if (a === 'abrir') { E.anclaId = el.dataset.id; E.abierta = E.abierta === el.dataset.id ? null : el.dataset.id; E.abiertaEn = new Date().toISOString(); E.errorForm = ''; render(); }
    else if (a === 'adelantar') {
      E.adelantar = !E.adelantar;
      // Al adelantar tienen que aparecer tareas NUEVAS (Emanuel, 04/12/2026): si no le queda ninguna pendiente, el servidor le suma extras (valen doble)
      if (E.adelantar && E.dia && E.dia.hoy.pendientes <= MAS_CON_PENDIENTES) {
        el.disabled = true;
        try {
          const x = await cliente.llamar('completar_dia', { mas: true });
          if (x && x.nuevas) aviso(`Te sumamos ${x.nuevas} ${x.nuevas === 1 ? 'tarea nueva' : 'tareas nuevas'}: cada una que hagas vale doble y, si no las hacés, no bajan tu cumplimiento.`);
        } catch (e) { /* si falla, igual se muestran las de los próximos días */ }
      }
      cargarVista();
    }
    else if (a === 'pedir-mas') {
      el.disabled = true;
      try {
        const x = await cliente.llamar('completar_dia', { mas: true });
        aviso(x && x.nuevas ? `Te sumamos ${x.nuevas} ${x.nuevas === 1 ? 'tarea extra' : 'tareas extra'}: cada una que hagas vale doble y, si no las hacés, no bajan tu cumplimiento.` : 'Por ahora no hay más socios antiguos para sumar. Probá más tarde.');
        cargarVista();
      } catch (e) { el.disabled = false; aviso(PulsoApi.mensaje(e.codigo || e.message), true); }
    }
    else if (a === 'activar-avisos') { Notification.requestPermission().then(() => { render(); if (Notification.permission === 'granted') push('¡Listo!', 'Los avisos de PulsoMOVE van a aparecer acá.'); }); }
    else if (a === 'probar-cierre' || a === 'probar-cierre-real') dialogoCierre(true);
    else if (a === 'rend-lista') { E.vista = 'sede'; E.personaDni = el.dataset.dni; E.persona = null; render(); cargarVista(); }
    else if (a === 'cerrar') { E.abierta = null; E.errorForm = ''; render(); }
    else if (a === 'garantia') dialogoGarantia();
    else if (a === 'trajo-socio') dialogoTrajoSocio();
    else if (a === 'ben-copiar' || a === 'ben-avisado') {
      const b = ((E.dia && E.dia.beneficios_avisar) || []).find(x => x.id === el.dataset.id);
      if (!b) return;
      if (a === 'ben-copiar') {
        try { await navigator.clipboard.writeText(mensajeBeneficio(b)); aviso('Mensaje copiado. Pegalo en el chat del socio.'); }
        catch (e) { aviso('No se pudo copiar: seleccioná el texto y copialo a mano.', true); }
        return;
      }
      el.disabled = true;
      try { const r = await cliente.llamar('beneficio_avisado', { id: b.id }); aviso(r.ya ? 'Ya le habían avisado. 💛' : '✅ Anotado: aviso enviado.'); cargarVista(); }
      catch (e) { el.disabled = false; falla(e); }
    }
    else if (a === 'reintentar') { E.errorCarga = ''; render(); cargarVista(); }
    else if (a === 'registrar') dialogoRegistrar(el.dataset.tipo);
    else if (a === 'rend-mes') { E.rendMes = el.dataset.m; E.rend = null; render(); cargarVista(); }
    else if (a === 'rend-sede') { E.sedeElegida = el.dataset.s; E.rend = null; E.rendDni = null; render(); cargarVista(); }
    else if (a === 'rend-persona') { E.rendDni = el.dataset.dni; render(); window.scrollTo(0, 0); }
    else if (a === 'rend-volver') { E.rendDni = null; render(); }
    else if (a === 'rend-modo') { E.rendDia = el.dataset.m ? 'hoy' : ''; E.dia_rec = null; E.rendDni = null; render(); if (E.rendDia) cargarDia(); }
    else if (a === 'dia-fecha') { E.rendDia = el.dataset.f; E.dia_rec = null; render(); cargarDia(); }
    else if (a === 'dia-sede') { E.diaSede = el.dataset.s; E.dia_rec = null; render(); cargarDia(); }
    else if (a === 'liq-mes') { E.liqMes = el.dataset.m; E.liq = null; E.liqBorrador = null; render(); cargarVista(); }
    else if (a === 'liq-persona') { E.liqDni = el.dataset.dni; E.liqBorrador = null; render(); window.scrollTo(0, 0); }
    else if (a === 'cons-sede') { E.sedeElegida = el.dataset.s; E.cons = null; render(); cargarVista(); }
    else if (a === 'pase-leido') { cliente.llamar('pase_leido', { id: el.dataset.id }).then(() => { cargarVista(); }).catch(falla); }
    else if (a === 'espera-liberar') { const t = (E.tareas || []).find(x => x.id === el.dataset.id); if (t) { t.en_espera = null; E.abierta = t.id; render(); } }
    else if (a === 'ir-ventas') { const v = document.querySelector('.ventas-largas'); if (v) v.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (a === 'hice-en-move') {
      const t = (E.tareas || []).find(x => x.id === el.dataset.id);
      if (!t) return;
      el.disabled = true;
      cliente.marcar({ tarea_id: t.id, abierta_en: new Date().toISOString(), canal: 'SIN CONTACTO', resultado: 'CORREGIDO', fecha: '', detalle: '' }).then(r => {
        if (r.descartadas && r.descartadas.length) { aviso(PulsoApi.mensaje(r.descartadas[0].error), true); el.disabled = false; return; }
        t.estado = 'hecha'; t.resultado_local = 'CORREGIDO'; render(); aviso('Listo: MOVE lo confirma mañana.'); E.ultimaMarca = Date.now(); revisarLogros();
        cliente.llamar('mi_dia').then(d => { E.dia = d; if (!E.abierta) render(); }).catch(() => {});
      }).catch(e => { el.disabled = false; falla(e); });
    }
    else if (a === 'aus-reprogramar' || a === 'aus-ver') {
      const t = (E.tareas || []).find(x => x.id === el.dataset.id);
      if (!t) return;
      const d = datosAusente(t);
      if (a === 'aus-ver') { E.calDia = d.fecha; E.calMes = d.fecha.slice(0, 7); E.calSede = t.sede; irA('cal'); return; }
      el.disabled = true;
      cliente.llamar('calendario_ver', { mes: d.fecha.slice(0, 7) }).then(C => {
        el.disabled = false;
        if (!(C.turnos || []).some(x => x.id === d.id)) { aviso('Ese turno ya cambió. Actualizá las tareas.', true); return; }
        E.cal = C; dialogoReprogramar(d.id);
      }).catch(e => { el.disabled = false; falla(e); });
    }
    // «Evaluación sin cargar»: desaparece al toque; la PC la busca en MOVE cada hora y, si no está, vuelve (Emanuel, 22/12/2026)
    else if (a === 'eval-cargada') {
      const t = (E.tareas || []).find(x => x.id === el.dataset.id);
      if (!t) return;
      el.disabled = true;
      cliente.marcar({ tarea_id: t.id, abierta_en: new Date().toISOString(), canal: 'SIN CONTACTO', resultado: 'SE HIZO', fecha: '', detalle: 'Ya está cargada en MOVE' }).then(r => {
        if (r.descartadas && r.descartadas.length) { aviso(PulsoApi.mensaje(r.descartadas[0].error), true); el.disabled = false; return; }
        t.estado = 'hecha'; t.resultado_local = 'SE HIZO'; E.abierta = null; render(); aviso('Listo: PulsoMOVE lo comprueba en MOVE.'); E.ultimaMarca = Date.now(); revisarLogros();
        cliente.llamar('mi_dia').then(d => { E.dia = d; if (!E.abierta) render(); }).catch(() => {});
      }).catch(e => { el.disabled = false; falla(e); });
    }
    else if (a === 'rank-periodo') { E.rankPeriodo = Number(el.dataset.k) || 1; render(); }
    else if (a === 'rank-tab') { E.rankTab = el.dataset.t; render(); }
    else if (a === 'rank-abrir') { abrirRanking(); }
    else if (a === 'rank-cerrar') { E.rankAbierto = false; render(); }
    else if (a === 'resumen-semana') { E.resumenActual = !!el.dataset.a; E.resumen = null; render(); cargarVista(); }
    else if (a === 'resumen-copiar') { try { navigator.clipboard.writeText(textoResumen(E.resumen)).then(() => aviso('Resumen copiado: pegalo donde lo quieras mandar.')); } catch (e) { aviso('No se pudo copiar.', true); } }
    else if (a === 'cob-editar' || a === 'cob-cancelar') {
      E.cobEditar = a === 'cob-editar' ? el.dataset.id : null;
      render();
      const form = app.querySelector('[data-form="cob-guardar"]');
      if (form && E.cobEditar) form.scrollIntoView({ block: 'center' });
    }
    else if (a === 'cob-borrar') { cliente.llamar('cobertura_borrar', { id: el.dataset.id }).then(() => { aviso('Cobertura quitada.'); cargarVista(); }).catch(falla); }
    else if (a === 'liq-volver') { E.liqDni = null; E.liqBorrador = null; render(); }
    else if (a === 'liq-extra-mas' || a === 'liq-extra-menos') {
      const form = el.closest('form');
      const b = liqCapturar(form);
      if (a === 'liq-extra-mas') b.extras.push({ c: 'Otro', m: '' }); else b.extras.splice(Number(el.dataset.i), 1);
      E.liqBorrador = b;
      render();
    }
    else if (a === 'objetivos-guardar') {
      const valores = {};
      app.querySelectorAll('[data-objetivo]').forEach(i => { if (i.value !== '') valores[i.dataset.objetivo] = Number(i.value) / (i.dataset.pct === '1' ? 100 : 1); });
      el.disabled = true;
      try { await cliente.llamar('objetivos_guardar', { dni: el.dataset.dni, valores }); aviso('Objetivos guardados.'); cargarVista(); } catch (e) { el.disabled = false; falla(e); }
    }
    else if (a === 'ver-persona') { E.personaDni = el.dataset.dni; E.persona = null; render(); cargarVista(); }
    else if (a === 'persona-volver') { E.personaDni = null; E.persona = null; render(); cargarVista(); }
    else if (a === 'ventas-periodo') { E.ventasPeriodo = el.dataset.p; render(); }
    else if (a === 'sede-elegir') { E.ocupSede = el.dataset.s; E.sedeElegida = el.dataset.s; E.sede = null; E.ocupacion = null; E.diaProx = ''; render(); cargarVista(); }
    else if (a === 'franja') detalleFranja(Number(el.dataset.d), el.dataset.h);
    else if (a === 'prox-dia') { E.diaProx = el.dataset.f; render(); }
    else if (a === 'prox-clase') detalleClase(el.dataset.id);
    else if (a === 'reasignar') {
      const dni = app.querySelector(`[data-reasignar="${CSS.escape(el.dataset.id)}"]`).value;
      const sel = app.querySelector(`[data-reasignar="${CSS.escape(el.dataset.id)}"]`);
      if (!confirm(`¿Pasarle esta tarea a ${sel.selectedOptions[0].text.replace(/^Pasar a /, '')}?`)) return;
      el.disabled = true;
      try { await cliente.llamar('reasignar', { tarea_id: el.dataset.id, dni }); aviso('Tarea reasignada.'); cargarVista(); } catch (e) { el.disabled = false; falla(e); }
    } else if (a === 'decidir') {
      const comentario = app.querySelector(`[data-comentario="${CSS.escape(el.dataset.id)}"]`).value;
      if (el.dataset.estado === 'aprobada' && !confirm('¿Regalar el mes siguiente a este socio?')) return;
      el.disabled = true;
      try { await cliente.llamar('garantia_decidir', { id: el.dataset.id, estado: el.dataset.estado, comentario }); aviso('Decisión guardada.'); cargarVista(); } catch (e) { el.disabled = false; falla(e); }
    } else if (a === 'venta-dar' || a === 'venta-pedir' || a === 'venta-responder' || a === 'venta-decidir' || a === 'venta-confirmar') {
      el.disabled = true;
      try {
        if (a === 'venta-dar') await cliente.llamar('venta_larga_pedir', { id: el.dataset.id, dni: app.querySelector(`[data-venta-dar="${CSS.escape(el.dataset.id)}"]`).value });
        if (a === 'venta-pedir') await cliente.llamar('venta_larga_pedir', { id: el.dataset.id });
        if (a === 'venta-confirmar') await cliente.llamar('venta_larga_confirmar', { id: el.dataset.id });
        if (a === 'venta-responder') await cliente.llamar('venta_larga_responder', { id: el.dataset.id, acepta: !!el.dataset.si });
        if (a === 'venta-decidir') await cliente.llamar('venta_larga_decidir', { id: el.dataset.id, dni: el.dataset.dni });
        aviso('Guardado.');
        cargarVista();
      } catch (e) { el.disabled = false; falla(e); }
    } else if (a === 'beneficio') {
      el.disabled = true;
      try { await cliente.llamar('beneficio_decidir', { id: el.dataset.id, estado: el.dataset.estado }); aviso('Guardado.'); cargarVista(); } catch (e) { el.disabled = false; falla(e); }
    } else if (a === 'nuevo-pin') {
      if (!confirm(`¿Generar un PIN nuevo para ${el.dataset.nombre}? El anterior deja de funcionar.`)) return;
      try {
        const r = await cliente.llamar('pin_regenerar', { dni: el.dataset.dni });
        dialogo(`<h3>PIN de ${esc(el.dataset.nombre)}</h3><div class="pin-grande">${esc(r.pin)}</div>
          <p class="bajada" style="margin:0">Anotalo y entregáselo en persona. No se vuelve a mostrar. Lo cambia en su primer ingreso.</p>
          <button class="boton ancho" data-cerrar>Listo</button>`, d => { d.querySelector('[data-cerrar]').onclick = () => d.close(); });
        cargarVista();
      } catch (e) { falla(e); }
    } else if (a === 'permisos') dialogoPermisos(el.dataset.dni);
    else if (a === 'lectura') {
      const dar = el.dataset.activa === '1';
      if (!confirm(dar ? `¿Dar a ${el.dataset.nombre} acceso de solo lectura para consultar quién hace y quién no? Empieza solo con su sede.` : `¿Quitarle a ${el.dataset.nombre} el acceso de consulta? Deja de funcionar al momento.`)) return;
      try { await cliente.llamar('usuario_lectura', { dni: el.dataset.dni, activa: dar }); aviso('Guardado'); cargarVista(); } catch (e) { falla(e); }
    }
    else if (a === 'lectura-sedes') {
      const todas = el.dataset.todas === '1';
      if (!confirm(todas ? `¿Que ${el.dataset.nombre} pueda consultar a todos los profes y recepcionistas, de todas las sedes? Sigue siendo solo lectura y sin plata.` : `¿Que ${el.dataset.nombre} consulte solo su sede?`)) return;
      try { await cliente.llamar('usuario_lectura', { dni: el.dataset.dni, activa: true, todas: todas }); aviso('Guardado'); cargarVista(); } catch (e) { falla(e); }
    }
    else if (a === 'activo') {
      const desactiva = el.dataset.activo !== '1';
      try {
        await cliente.llamar('usuario_activo', { dni: el.dataset.dni, activo: el.dataset.activo === '1' });
        cargarVista();
        if (desactiva) avisoDeshacer((el.dataset.nombre || 'La persona') + ' desactivada: ya no puede entrar.', async () => { await cliente.llamar('usuario_activo', { dni: el.dataset.dni, activo: true }); cargarVista(); });
      } catch (e) { falla(e); }
    }
  });

  // Reenvía lo que quedó sin conexión y actualiza la lista cada tanto (si no hay un formulario abierto)
  async function enviarPendientes() {
    if (!cliente.sesion() || !cliente.pendientesDeEnvio()) return;
    const r = await cliente.enviarCola();
    if (r.descartadas.length) aviso(PulsoApi.mensaje(r.descartadas[0].error), true);
    if (!E.abierta) render();
  }
  window.addEventListener('online', enviarPendientes);
  setInterval(enviarPendientes, 30000);
  setInterval(revisarCierre, 60000);
  setInterval(revisarAvisos, 60000);
  setInterval(revisarFichajes, 180000);
  setInterval(tomarMinutoDeUso, 60000);
  setInterval(enviarUso, 5 * 60000);

  // Versión nueva: quien deja la app abierta (o en el celu sin cerrarla) sigue días con el código viejo. Por eso el panel decía que
  // Agustina no entró (01/12/2026): su app era anterior al registro de uso. Se mira al volver a la app y cada 10 minutos, y recién
  // se recarga cuando no hay nada abierto ni escrito; lo pendiente y las marcas de uso están guardados y se mandan antes.
  const versionCargada = (/web\/config\.js\?v=([0-9a-z]+)/.exec((document.querySelector('script[src*="web/config.js?v="]') || {}).src || '') || [])[1] || '';
  let buscandoVersion = false;
  async function buscarVersionNueva() {
    if (!versionCargada || DEMO || buscandoVersion) return;
    buscandoVersion = true;
    try {
      const r = await fetch(new URL('index.html', location.href).href + '?_=' + Date.now(), { cache: 'no-store' });
      const m = /web\/config\.js\?v=([0-9a-z]+)/.exec(await r.text());
      if (!m || m[1] === versionCargada) return;
      const escribiendo = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (E.abierta || escribiendo || document.querySelector('dialog')) return;   // no pisar lo que se está haciendo: se reintenta
      await enviarUso();
      location.reload();
    } catch (e) { /* sin conexión: se reintenta */ } finally { buscandoVersion = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) buscarVersionNueva(); });
  window.addEventListener('focus', buscarVersionNueva);
  setInterval(buscarVersionNueva, 10 * 60000);

  // (el refresco de cada 5 minutos ya lo hace refrescarSola: no se repite acá, duplicaba los pedidos)

  // Para heuristicas.js (buscador «Ir a…», «dónde estoy»): lee las pestañas y navega, sin tocar datos
  window.PulsoNav = {
    lista: () => (cliente.sesion() ? pestanasDisponibles().map(x => ({ clave: x[0], titulo: String(x[1]).replace(/<[^>]*>/g, ''), grupo: x[2] })) : []),
    ir: k => irA(k),
    actual: () => E.vista,
    iconos: ICONO_GRUPO,
  };

  recuperarPantallas();
  render();
  // el selector de fecha de «El día de cada una»
  document.addEventListener('change', ev => {
    if (ev.target && ev.target.classList && ev.target.classList.contains('dia-fecha') && ev.target.value) { E.rendDia = ev.target.value; E.dia_rec = null; render(); cargarDia(); }
  });
})();
