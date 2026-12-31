// PulsoMOVE · cliente de la Apps Script: sesión, pedidos y cola de marcas sin conexión.
(function (raiz) {
  const CLAVE_SESION = 'pulso_sesion';
  const CLAVE_COLA = 'pulso_cola';
  // Errores que no se arreglan reintentando: la marca se descarta y se avisa
  const DEFINITIVOS = ['prohibido', 'no_existe', 'datos_invalidos', 'ya_pedida', 'sin_recepcion', 'ya_avisado', 'ya_anotado', 'sin_lugar', 'turno_repetido', 'turno_mismo_dia', 'vac_solo_recepcion', 'vac_sin_vuelta', 'vac_vencida', 'vac_larga', 'aviso_sin_fecha', 'aviso_fecha_lejos', 'aviso_sin_kine', 'celular_invalido', 'espera_semana', 'espera_baja_pedida', 'espera_oferta_activa', 'espera_tope_beneficio', 'espera_sin_lugar', 'espera_nombre_incompleto', 'espera_sin_franja', 'pendiente_sin_profe', 'pendiente_sin_motivo', 'pendiente_sin_recepcion', 'avisos_pendientes', 'liquidada', 'periodo_abierto', 'mejora_corta', 'mejora_tope', 'tal_tope', 'tal_lleno', 'tal_sin_motivo'];
  // "ocupado" garantiza que el pedido no se hizo, así que repetirlo es seguro aunque guarde datos.
  const ESPERAS_OCUPADO = [3000, 8000];
  // Fallas que alcanzan a cualquier envío: ahí se corta la cola. Las demás son de esa marca sola y las siguientes igual salen (31/12/2026)
  const FRENAN_LA_COLA = ['red', 'demora', 'ocupado', 'sin_sesion', 'debe_cambiar_pin'];
  const LIMITE_MS = 90000;   // el servidor espera su turno hasta 20 s; más que esto ya es un pedido colgado

  const MENSAJES = {
    credenciales: 'DNI o PIN incorrectos.',
    bloqueado: 'Demasiados intentos seguidos. Probá de nuevo en 15 minutos.',
    pin_invalido: 'Ese PIN no sirve: tienen que ser 4 números, no todos iguales ni seguidos (como 1234), y distinto del anterior.',
    sin_sesion: 'Tu sesión terminó. Entrá de nuevo con tu DNI y PIN.',
    debe_cambiar_pin: 'Antes de seguir tenés que elegir tu PIN nuevo.',
    prohibido: 'No tenés permiso para hacer eso.',
    datos_invalidos: 'Faltan datos o hay algo mal cargado. Revisá el formulario.',
    datos_incompletos: 'Llegaron menos datos que la última vez: se dejó lo anterior.',
    no_existe: 'Esa tarea o ese pedido ya no está. Actualizá la pantalla.',
    ya_pedida: 'Recepción ya tiene para coordinarle una reevaluación a este socio.',
    ya_avisado: 'Recepción ya tiene el aviso para cambiarle el profesor a este socio.',
    sin_lugar: 'Esa hora ya no está libre (o el profe llegó a su cupo del día). Elegí otra.',
    turno_repetido: 'Ese socio ya tiene un turno de ese tipo agendado.',
    turno_mismo_dia: 'Ese socio ya tiene un turno de ese tipo ese mismo día. Para cambiarlo, tocalo en el calendario.',
    ya_anotado: 'Ese plan ya está anotado: no hace falta cargarlo otra vez.',
    vac_solo_recepcion: 'Las vacaciones las carga recepción (o coordinación): pedíselo a recepción con la fecha de vuelta.',
    vac_sin_vuelta: 'Para cargar vacaciones hace falta la fecha de vuelta.',
    vac_vencida: 'Las vacaciones se cargan hasta 7 días después del vencimiento. Ya pasó ese plazo: si no renueva, cuenta como baja.',
    vac_larga: 'Las vacaciones son de 60 días como máximo desde que vence la membresía. Elegí una fecha de vuelta más cercana.',
    aviso_sin_kine: 'Contanos si le ofreciste kinesiología al socio lesionado.',
    aviso_sin_fecha: 'Poné la fecha en que va a renovar así lo volvemos a mirar ese día.',
    aviso_fecha_lejos: 'La fecha de renovación puede ser hasta 10 días desde hoy. Si es más lejos, tocá "Todavía no sé" y lo volvemos a mirar.',
    nombre_incompleto: 'Falta el apellido: anotá nombre y apellido (al menos dos palabras).',
    avisos_pendientes: 'Todavía no podés cerrar el día: te faltan avisos de turnos. Cerrá esta ventana, mandalos desde «Avisar turnos de evaluación» y marcá cada uno.',
    celular_invalido: 'Ese celular no parece válido. Escribí solo números (entre 7 y 15), con el código de área si es argentino (por ejemplo 2944 123456).',
    espera_semana: 'A esa persona ya se le escribió esta semana. Esperá unos días para no ser pesados.',
    espera_baja_pedida: 'Esa persona pidió la baja de la lista: no se la puede volver a poner sin que lo pida ella.',
    espera_oferta_activa: 'Esa persona ya tiene un lugar ofrecido que todavía no venció.',
    espera_tope_beneficio: 'Se alcanzó el tope de beneficios de este mes en la sede.',
    espera_sin_lugar: 'Esa persona todavía no cuenta con un lugar calculado (falta reconfirmar o cargar el horario).',
    espera_nombre_incompleto: 'Falta el apellido: anotá nombre y apellido (al menos dos palabras).',
    espera_sin_franja: 'Falta la franja horaria: marcá si le interesa a la mañana, a la tarde o las dos.',
    pendiente_sin_profe: 'Ese socio no tiene un profe con usuario en PulsoMOVE. Elegí a qué profe se lo anotamos.',
    pendiente_sin_recepcion: 'No hay nadie de recepción cargado en esa sede.',
    pendiente_sin_motivo: 'Contanos en pocas palabras por qué no corresponde, así queda claro para todos.',
    liquidada: 'Ese mes ya está liquidado: no se puede cambiar. Coordinación puede reabrirlo.',
    periodo_abierto: 'El período todavía está abierto: se puede liquidar a partir del día 6.',
    mejora_corta: 'Contanos un poco más: qué pasa, en qué pantalla y con quién. Mínimo 25 letras.',
    mejora_tope: 'Ya mandaste varias propuestas hoy. Seguimos mañana, así las podemos mirar bien.',
    sin_recepcion: 'No hay nadie de recepción cargado en esa sede para pasarle el pedido. Avisale a Emanuel.',
    entr_conflicto: 'Otra persona cambió esta ficha mientras la tenías abierta. Ya se actualizó: revisá y volvé a hacer el cambio.',
    entr_plan_largo: 'Ese plan es demasiado largo para guardarlo. Generá menos semanas o dividilo en dos.',
    ia_clave_invalida: 'Esa clave no tiene el formato de una clave de Groq: empieza con gsk_ y no lleva espacios. Copiala de nuevo desde console.groq.com/keys.',
    tal_tope: 'Ya cargaste muchos candidatos hoy. Seguimos mañana.',
    tal_lleno: 'La lista de candidatos llegó al tope. Avisale a Emanuel para archivar los viejos.',
    tal_sin_motivo: 'Contanos en pocas palabras por qué se descarta, así la próxima búsqueda arranca sabiendo más.',
    ia_sin_clave: 'La IA todavía no está activada: falta cargar la clave en el servidor. Avisale a Emanuel.',
    ia_sin_conexion: 'No se pudo llegar a la IA. Probá de nuevo en un momento.',
    red: 'No hay conexión. Lo que marques se guarda en este equipo y se envía solo.',
    ocupado: 'El servidor está demorado. Esperá un momento y probá de nuevo.',
    demora: 'El servidor tardó demasiado en contestar. Esperá un momento y probá de nuevo.',
    interno: 'Algo falló en el servidor. Probá de nuevo en un momento; si sigue, avisale a Emanuel.',
  };

  function mensaje(codigo) {
    return MENSAJES[codigo] || 'Algo salió mal. Probá de nuevo.';
  }

  function ErrorPulso(codigo) {
    this.codigo = codigo;
    this.message = mensaje(codigo);
  }

  function nuevoId() {
    const c = raiz.crypto;
    if (c && c.randomUUID) return c.randomUUID();
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  }

  function crearCliente(opciones) {
    const { url, fetch, almacen } = opciones;
    const esperar = opciones.esperar || (ms => new Promise(res => setTimeout(res, ms)));
    const limiteMs = opciones.limiteMs || LIMITE_MS;

    const leerJson = (k, def) => {
      try { const v = almacen.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; }
    };
    const guardarJson = (k, v) => { try { almacen.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };

    // Una sesión sin token, nombre o roles no sirve: se vuelve a la pantalla de entrada en vez de dejar a la persona sin vistas (Ara, 05/11/2026)
    const sesion = () => {
      const s = leerJson(CLAVE_SESION, null);
      return s && s.token && s.nombre && Array.isArray(s.roles) && s.roles.length ? s : null;
    };
    const guardarSesion = s => guardarJson(CLAVE_SESION, s);
    const cerrarSesion = () => { try { almacen.removeItem(CLAVE_SESION); } catch (e) { /* nada */ } };
    // Si el equipo no deja guardar (almacenamiento lleno), la cola queda en memoria: nunca se da por enviada una marca que no salió
    let sinLugar = null;
    const cola = () => sinLugar || leerJson(CLAVE_COLA, []);
    const guardarCola = v => {
      try { almacen.setItem(CLAVE_COLA, JSON.stringify(v)); sinLugar = null; } catch (e) { sinLugar = v; }
    };
    // En una PC compartida, lo que quedó sin enviar de otra persona espera a que vuelva a entrar ella
    const quien = () => (sesion() || {}).nombre || '';
    const esMia = m => !m.de || m.de === quien();

    // Un pedido colgado se corta para que la pantalla no quede esperando. No se repite solo porque pudo haberse hecho.
    async function pedir(cuerpo) {
      const corte = raiz.AbortController ? new raiz.AbortController() : null;
      const reloj = corte ? setTimeout(() => corte.abort(), limiteMs) : null;
      try {
        const resp = await fetch(url, Object.assign({ method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cuerpo) }, corte ? { signal: corte.signal } : {}));
        return await resp.json();
      } catch (e) {
        throw new ErrorPulso(corte && corte.signal.aborted ? 'demora' : 'red');
      } finally {
        if (reloj) clearTimeout(reloj);
      }
    }

    // Pedidos que solo leen: si ya hay uno igual en camino, se espera ese en vez de mandar otro (03/12/2026). Con el servidor lento los
    // refrescos de fondo se amontonaban; la respuesta es la misma, así que para quien usa la app no cambia nada.
    const SOLO_LEEN = ['chat_novedad', 'fichajes_ver', 'mi_dia', 'mis_tareas', 'panel_control', 'dia_recepcion', 'agenda_avisos', 'agenda_dia', 'sede', 'rendimiento', 'consultas_ver', 'pase_ver', 'ocupacion_ver', 'calendario_ver', 'profe_planilla', 'profe_tareas', 'mis_coberturas', 'chat_listar', 'chat_imagen', 'espera_ver', 'liquidacion_ver'];
    const enCamino = {};
    function llamar(accion, datos) {
      if (SOLO_LEEN.indexOf(accion) < 0) return llamarYa(accion, datos);
      const s = sesion();
      const k = accion + '|' + (s && s.token ? s.token : '') + '|' + JSON.stringify(datos || {});
      if (enCamino[k]) return enCamino[k];
      const p = llamarYa(accion, datos);
      enCamino[k] = p;
      const soltar = () => { if (enCamino[k] === p) delete enCamino[k]; };
      p.then(soltar, soltar);
      return p;
    }

    async function llamarYa(accion, datos) {
      const s = sesion();
      const cuerpo = Object.assign({ accion: accion }, s && s.token ? { token: s.token } : {}, datos || {});
      let r = await pedir(cuerpo);
      for (let i = 0; i < ESPERAS_OCUPADO.length && r && r.error === 'ocupado'; i++) {
        await esperar(ESPERAS_OCUPADO[i]);
        r = await pedir(cuerpo);
      }
      if (!r || !r.ok) {
        const codigo = (r && r.error) || 'interno';
        if (codigo === 'sin_sesion') cerrarSesion();
        throw new ErrorPulso(codigo);
      }
      return r.data;
    }

    // De a un envío por vez: si se marcaban varias seguidas, cada una reenviaba las que ya iban en camino (5 marcas eran 24 pedidos
    // haciendo fila en el servidor, 17/12/2026).
    let turnoCola = Promise.resolve();
    const rechazadas = {};      // id_marca → la marca que el servidor rechazó, para avisarle a quien la hizo
    function enviarCola() {
      const p = turnoCola.then(enviarAhora);
      turnoCola = p.catch(() => {});
      return p;
    }

    // Envía la cola en orden. Una marca que falla queda para después sin frenar a las otras, salvo que la falla sea de conexión o de sesión.
    async function enviarAhora() {
      const descartadas = [];
      const probadas = {};
      const siguiente = () => cola().filter(x => esMia(x) && !probadas[x.id_marca])[0];
      for (let m = siguiente(); m; m = siguiente()) {
        probadas[m.id_marca] = true;
        try {
          await llamar('marcar', m);
        } catch (e) {
          if (FRENAN_LA_COLA.indexOf(e.codigo) >= 0) break;
          if (DEFINITIVOS.indexOf(e.codigo) < 0) continue;
          descartadas.push(rechazadas[m.id_marca] = { marca: m, error: e.codigo });
        }
        guardarCola(cola().filter(x => x.id_marca !== m.id_marca));
      }
      return { descartadas: descartadas };
    }

    // Guarda la marca en la cola y trata de enviarla ya. enviada=false si quedó esperando conexión.
    async function marcar(datos) {
      const m = Object.assign({ id_marca: nuevoId() }, quien() ? { de: quien() } : {}, datos);
      guardarCola(cola().concat([m]));
      const r = await enviarCola();
      const mia = rechazadas[m.id_marca];      // puede haberla mandado el envío de una marca anterior
      return { enviada: !mia && !cola().some(x => x.id_marca === m.id_marca),
               descartadas: mia && r.descartadas.indexOf(mia) < 0 ? r.descartadas.concat([mia]) : r.descartadas };
    }

    return {
      llamar, marcar, enviarCola, sesion, guardarSesion, cerrarSesion,
      pendientesDeEnvio: () => cola().filter(esMia).length,
    };
  }

  const exportar = { crearCliente, mensaje, ErrorPulso };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoApi = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
