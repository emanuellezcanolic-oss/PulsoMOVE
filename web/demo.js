// PulsoMOVE · modo práctica (?demo=1): corre el backend real (Logica.js + Api.js) en el navegador,
// con datos inventados en memoria. No se conecta a nada ni guarda nada en la planilla.
(function (raiz) {
  // Hash y firma de juguete: alcanzan porque todo vive en memoria y se borra al recargar
  function hashJuguete(s) {
    let h1 = 0x811c9dc5, h2 = 0x1b873593;
    for (let i = 0; i < s.length; i++) {
      h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0;
      h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822507) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  function hoyIso() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function diaHabilAntes(iso, n) {
    const d = new Date(iso + 'T12:00:00Z');
    while (n > 0) {
      d.setUTCDate(d.getUTCDate() - 1);
      if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n--;
    }
    return d.toISOString().slice(0, 10);
  }

  function diaHabilDespues(iso, n) {
    const d = new Date(iso + 'T12:00:00Z');
    while (n > 0) {
      d.setUTCDate(d.getUTCDate() + 1);
      if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n--;
    }
    return d.toISOString().slice(0, 10);
  }

  const PIMIENTA = 'demo';
  const PIN = '2580';
  const USUARIOS = [
    { dni: '11111111', nombre: 'Rocío (práctica)', sede: 'bolson', turno: 'manana', roles: 'recepcion', hora_inicio: '08:00', hora_fin: '14:00' },
    { dni: '11111112', nombre: 'Tomás (práctica)', sede: 'bolson', turno: 'tarde', roles: 'recepcion', hora_inicio: '15:00', hora_fin: '21:00' },
    { dni: '22222222', nombre: 'Responsable de sede (práctica)', sede: 'bolson', turno: 'manana', roles: 'recepcion,coordinador' },
    { dni: '44444444', nombre: 'Coordinación general (práctica)', sede: 'bolson', turno: 'manana', roles: 'recepcion,coordinador,admin' },
    { dni: '33333333', nombre: 'Admin (práctica)', sede: 'bolson', turno: 'manana', roles: 'admin' },
    { dni: '55555555', nombre: 'Profe Mañana (práctica)', sede: 'bolson', turno: 'manana', roles: 'profe' },
    { dni: '55555556', nombre: 'Profe Tarde (práctica)', sede: 'bolson', turno: 'tarde', roles: 'profe' },
    { dni: '55555557', nombre: 'Kine (práctica)', sede: 'bolson', turno: 'manana', roles: 'profe' },
    { dni: '55555558', nombre: 'Profe Puelo (práctica)', sede: 'puelo', turno: 'manana', roles: 'profe' },
  ];

  function semilla() {
    const hoy = hoyIso();
    const usuarios = USUARIOS.map(u => Object.assign({}, u, {
      sal: 's' + u.dni, pin_hash: hashJuguete('s' + u.dni + ':' + PIN + ':' + PIMIENTA),
      debe_cambiar_pin: 'false', intentos: '0', bloqueado_hasta: '', activo: 'true',
    }));
    let n = 0;
    const t = (dni, tipo, prioridad, nombre, profe, situacion, accion, extra) => Object.assign({
      id: 'demo-' + (++n), fecha: hoy, sede: 'bolson', socio_id: 'D' + n, socio_nombre: nombre, profe: profe, tipo: tipo,
      prioridad: String(prioridad), situacion: situacion, accion: accion, ultima_anotacion: '', asignado_dni: dni,
      pendiente_desde: hoy, estado: 'pendiente', hecha_en: '',
    }, extra || {});
    const R = '11111111', C = '22222222', T = '11111112', G = '44444444';
    const tareas = [
      t(R, 'Socio nuevo · semana 2', 1, 'Valentina Ríos', 'Profe Sol', 'Alta el 27/10 · 2.ª semana', 'Mandar el mensaje de semana 2', { intro: 'Mensaje: “¿Cómo te sentiste en tu primera semana? ¿Algo que podamos mejorar?”.' }),
      t(R, 'Socio nuevo · semana 2', 1, 'Joaquín Paz', 'Profe Leo', 'Alta el 28/10 · 2.ª semana', 'Mandar el mensaje de semana 2'),
      t(R, 'Vence en 7 días', 2, 'Marta Quiroga', 'Profe Sol', 'Vence en 5 días', 'Mensaje personal y renovar con turnos reservados. Coordinale una reevaluación con Profe Sol: la última fue hace 120 días · Proponele modificar el plan con Profe Sol para renovar energías: lleva 70 días con el mismo · Revisen su objetivo: "correr 10 km en marzo"'),
      t(R, 'Pagó y no viene', 3, 'Diego Ferreyra', 'Profe Leo', 'Pagó y no viene: 18 días', 'Llamar, proponer día y horario concretos',
        { pendiente_desde: diaHabilAntes(hoy, 2), ultima_anotacion: 'Dijo que vuelve después del viaje' }),
      t(R, 'Faltó toda la semana pasada', 5, 'Carla Benítez', 'Profe Ana', 'Venía 3 veces por semana; la pasada, 0', 'Preguntar qué pasó y reservarle el próximo turno',
        { pendiente_desde: diaHabilAntes(hoy, 1) }),
      t(R, 'Asignarle profesor', 7, 'Nadia Campos', '', 'Socio vigente sin profesor en MOVE', 'Asignarle profesor en MOVE. Sugerido: Profe Sol (da el horario en que más viene)'),
      t(R, 'Cumpleaños del socio', 0, 'Paula Ibáñez', 'Profe Sol', 'Cumple el sábado, en 3 días', 'Pensar algo con su profe: un saludo o un detalle en su próximo turno'),
      t(R, 'Encuesta de baja', 85, 'Ramiro Núñez', '', 'Su plan terminó hace 16 días y no renovó', 'Escribirle un mensaje personal para saber por qué se va. Si no responde, recién ahí se manda la encuesta', { intro: 'Saber por qué se va e invitarlo a volver. Mensaje personal, sin presión.' }),
      t(R, 'Revisar profesor', 91, 'Clara Gómez', 'Profe Leo', 'Tiene asignado a Profe Leo, pero 7 de sus últimas 8 asistencias fueron en horarios de Profe Sol', 'Hablarlo con los dos profes y, si corresponde, pasarla a Profe Sol en MOVE', { intro: 'Quien lo evalúa y le arma el plan tiene que ser quien le hace el seguimiento. Se cierra sola si MOVE muestra otro profesor; si hay un motivo para dejarlo, anotalo.' }),
      t(R, 'Coordinar reevaluación', 92, 'Lía Benítez', 'Profe Sol', 'Riesgo moderado de baja · última evaluación hace 120 días', 'Hablar con Profe Sol para coordinarle una reevaluación'),
      t(R, 'Coordinar evaluación inicial', 92, 'Tomás Rey', 'Profe Leo', 'No tiene ninguna evaluación cargada en MOVE', 'Hablar con Profe Leo para coordinarle la evaluación inicial y que se la cargue en MOVE'),
      t(R, 'Evaluación sin cargar', 3, 'Paula Soria', 'Profe Sol', 'Tenía reevaluación el 02/11 y MOVE no muestra ninguna cargada', 'Averiguar por qué no se cargó. Si se hizo, pedirle a Profe Sol que la cargue. Si faltó o no se hizo, te sugerimos reprogramarla'),
      t(R, 'Corregir calendario', 1, 'Calendario: Profe Ana', '', 'Ya no trabaja y hoy figura a las 13:00, 14:00', 'Cambiarlo en el calendario de MOVE por el profe que esté hoy'),
      t(R, 'Profes de hoy', 0, 'Profe Sol', '', 'Primera clase a las 08:00', 'Recordarle que fiche con el QR al ingresar'),
      t(R, 'Profes de hoy', 0, 'Profe Leo', '', 'Primera clase a las 09:00', 'Recordarle que fiche con el QR al ingresar'),
      t(R, 'Cierre del turno', 95, 'Cierre de mi turno', '', 'Cerrar la caja · Baños y bolsas · Recepción ordenada · Dejar las novedades en el inbox', 'Hacerlo antes de irte'),
      t(R, 'Apertura del turno', -1, 'Apertura de mi turno', '', 'Contar la caja y registrar · Revisar el inbox y las novedades · Recepción y baños en orden', 'Hacerlo al llegar'),
      t(R, 'Completar ficha', 88, 'Bruno Cáceres', '', 'Falta en su ficha: contacto de emergencia', 'Pedirle el dato cuando venga y cargarlo en MOVE'),
      t(R, 'Le vence el plan esta semana', 2, 'Elena Ruiz', 'Profe Leo', 'Vence el viernes', 'Mensaje personal y renovar con turnos reservados', { fecha: diaHabilDespues(hoy, 1), pendiente_desde: diaHabilDespues(hoy, 1) }),
      t(R, 'Le vence el plan esta semana', 2, 'Omar Díaz', 'Profe Sol', 'Vence el sábado', 'Mensaje personal y renovar con turnos reservados', { fecha: diaHabilDespues(hoy, 1), pendiente_desde: diaHabilDespues(hoy, 1) }),
      t(R, 'Entrena en otra sede', 93, 'Lucía Vera', 'Profe Sol', 'Registrado en Lago Puelo · 5 de sus últimas 6 reservas fueron en El Bolsón · Su plan vale solo en El Bolsón', 'Preguntarle si entrena acá, o si hace doble turno o es multisede. Si entrena acá, corregir en MOVE la sede y, si hace falta, el profe, y avisarle a Profe Sol', { intro: 'Viene a tu sede, pero está registrado en otra. Cuando venga, preguntale si entrena acá, si hace doble turno o si es multisede. Si entrena acá, corregí la sede en MOVE: recién cuenta cuando MOVE muestra el cambio, y lo miramos cada mañana.' }),
      t(R, 'Revisar plan con el profe', 94, 'Bruno Sosa', 'Profe Leo', 'Tiene el mismo plan desde hace 94 días (desde el 01/08)', 'Hablar con Profe Leo para ver si le cambia el plan. Si lo ve bien, escribirle al socio para ver si le gustaría una modificación', { intro: 'Primero hablalo con el profe. Si lo ve bien, escribile vos al socio, con tus palabras, para ver si le gustaría modificar el plan. Se cierra sola cuando MOVE muestra un plan nuevo.' }),
      t(R, 'Socio antiguo: invitarlo a volver', 80, 'Mariano Luna', 'Profe Sol', 'Entrenó 9 meses con Profe Sol · hace 2 meses que no viene', 'Mandarle un audio: cómo anda, si está entrenando, qué está haciendo', { intro: 'Son los que más chances tienen de volver. Lo primero es saber cómo está: la invitación viene después.' }),
      t(R, 'Socio nuevo · semana 1: confirmar rutina y turnos fijos', 3, 'Abril Sosa', 'Profe Ana', 'Alta el lunes', 'No tiene reservas activas: ayudalo a reservar esta semana y a dejar sus días fijos', { intro: 'Se dio de alta en los últimos 7 días.' }),
      t(R, 'Vencieron y no renovaron: recuperar', 4, 'Gustavo Herrera', 'Profe Leo', 'Venció hace 8 días', 'Llamar: renovar con un turno concreto', { intro: 'Vencieron hace menos de 15 días. Llamar con un turno concreto para volver.' }),
      t(R, 'Felicitar por la constancia', 3, 'Rosa Medina', 'Profe Sol', '14 días con QR en las últimas 4 semanas', 'Felicitarlo en persona o con un mensaje personal', { intro: 'Cuatro semanas seguidas viniendo 3 veces o más, con QR. Se lo ganó.' }),
      t(R, 'Invitar a escanear el QR', 3, 'Pablo Rey', 'Profe Leo', 'Viene 3 veces por semana, pero sin QR', 'Mostrarle cómo escanear: sin QR no accede al reconocimiento de constancia'),
      t(R, 'Encuesta de baja: no respondió', 85, 'Hernán Vega', '', 'Le escribieron hace 3 días y no respondió', 'Enviarle la encuesta de baja'),
      t(R, 'Controlar stock', 1, 'Stock para los reconocimientos', '', 'Contá lo que hay en tu sede', 'Controlar y cargar lo que hay; si no coincide con MOVE, agregarlo en MOVE'),
      t(R, 'Viene menos que antes', 6, 'Julieta Mansilla', 'Profe Sol', 'Bajó 58% · ahora 1,2 por semana', 'Preguntar qué cambió y reservarle el próximo turno', { intro: 'Su asistencia cayó a la mitad o más. Hablarle en la próxima visita o mandarle un mensaje: preguntar qué cambió.' }),
      t(R, 'De vacaciones: volver a preguntar', 7, 'Facundo Rojas', 'Profe Ana', 'Avisó vacaciones', 'Pedir fecha de vuelta y reservar', { intro: 'Pedir una fecha de vuelta y reservarle ese día.' }),
      t(R, 'Para hablar cuando vengan', 9, 'Sofía Herrera', 'Profe Leo', 'Cuando venga, en la puerta', 'Nunca reservó en la app: enseñarle a reservar y escanear', { intro: 'Marcala cuando lo veas en la puerta, en cualquier día de la semana.' }),
      t(R, 'Seguimiento de consulta', 8, 'Agustina Peralta', '', 'Consultó hace 3 días por entrenamiento personalizado', 'Preguntarle si pudo decidir y ofrecerle una clase de prueba'),
      t(R, 'Riesgo alto: prevenir antes de que venza', 6, 'Sergio Molina', 'Profe Ana', '21 días sin venir · bajó 60%', 'Hablar en persona o llamar; cerrar con turno o fecha'),
      t(R, 'Vence en 7 días', 2, 'Inés Duarte', 'Profe Leo', 'Vence en 3 días', 'Llamar y reservarle el turno', { estado: 'hecha', hecha_en: new Date().toISOString() }),
      t(T, 'Riesgo alto', 6, 'Pablo Sosa', 'Profe Ana', '30 días sin venir', 'Llamar', { pendiente_desde: diaHabilAntes(hoy, 3) }),
      t(T, 'Socio nuevo · semana 3', 1, 'Emilia Vera', 'Profe Sol', '3.ª semana: encuesta', 'Mandar la encuesta (respondió el mensaje de semana 2)'),
      t(G, 'Vence en 7 días', 2, 'Nora Paz', 'Profe Leo', 'Vence el viernes', 'Llamar y reservarle el turno'),
      t(C, 'Vence en 7 días', 2, 'Hugo Acosta', 'Profe Leo', 'Vence el viernes', 'Llamar y reservarle el turno'),
    ];
    // Lista de espera (ListaEspera.js): personas, celulares y fechas inventados. Bolsón con dos recepcionistas (mañana y tarde) y un par de filas de otras sedes para la vista de coordinación.
    const dia = n => { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
    let nEsp = 0;
    const per = (nombre, o) => ((p) => Object.assign(p, { contacto_dni: p.contacto_dni || (p.franjas === 'tarde' ? T : R) }))(Object.assign({ id: 'le-demo' + (++nEsp), sede: 'bolson', sede_interes: 'bolson', fecha_alta: dia(20), prioridad: '3', nombre: nombre, celular: '549294455' + String(5000 + nEsp),
      horario_texto: '8 a 10', franjas: 'manana', observaciones: '', estado: 'esperando', estado_ts: '', derivacion: '', evaluacion: '', interesado: '', origen: 'demo', referido_por: '', contacto_dni: '',
      consentimiento_fecha: dia(20), consentimiento_canal: 'mostrador', baja_pedida: '', intentos: '0', recon_n: '0', ultimo_contacto: '', proximo_contacto: '', ultimo_mensaje_ts: '', ultima_respuesta: '',
      respondio_alguna_vez: '', lugar_ref: '', ofertas_perdidas: '0', pases: '[]', fecha_ingreso: '', nota_pausa: '', cargada: dia(1), creado_por: '' }, o));
    const espera = [
      per('Valeria Montes (práctica)', { prioridad: '1', fecha_alta: dia(12), origen: 'kine', observaciones: 'Termina kinesiología la semana próxima', estado: 'nuevo' }),
      per('Ignacio Barrios (práctica)', { prioridad: '2', fecha_alta: dia(40), respondio_alguna_vez: 'true', ultima_respuesta: dia(10), estado: 'reconfirmo', lugar_ref: '3' }),
      per('Camila Ferrero (práctica)', { fecha_alta: dia(55), respondio_alguna_vez: 'true', ultima_respuesta: dia(8), estado: 'reconfirmo', pases: JSON.stringify([{ lugares: 5, ts: dia(3) + 'T12:00:00Z', tipo: 'referido', motivo: 'Trajo a 2 personas que se anotaron', auto: true }]) }),
      per('Lautaro Gil (práctica)', { fecha_alta: dia(61), estado: 'contactado', intentos: '1', ultimo_contacto: dia(5), ultimo_mensaje_ts: dia(5) + 'T15:00:00Z' }),
      per('Mora Escobar (práctica)', { fecha_alta: dia(8), estado: 'nuevo', consentimiento_fecha: '', consentimiento_canal: '' }),
      per('Sebastián Ríos (práctica)', { fecha_alta: dia(100), estado: 'nuevo', consentimiento_fecha: '' }),
      per('Julieta Paz (práctica)', { fecha_alta: dia(130), estado: 'nuevo', consentimiento_fecha: '' }),
      per('Matías Luna (práctica)', { fecha_alta: dia(15), estado: 'evaluacion_agendada', evaluacion: 'SI' }),
      per('Renata Soto (práctica)', { fecha_alta: dia(35), estado: 'pausa', nota_pausa: 'Sin respuesta tras 3 intentos', intentos: '3' }),
      per('Tomás Arce (práctica)', { fecha_alta: dia(70), estado: 'descartado', baja_pedida: dia(30) }),
      per('Ariana Vidal (práctica)', { fecha_alta: dia(25), estado: 'ingreso', fecha_ingreso: dia(2) }),
      per('Franco Medina (práctica)', { horario_texto: '16 a 20', franjas: 'tarde', fecha_alta: dia(33), prioridad: '1', origen: 'RF', estado: 'reconfirmo', respondio_alguna_vez: 'true', ultima_respuesta: dia(12) }),
      per('Noelia Campos (práctica)', { horario_texto: '17 a 19', franjas: 'tarde', fecha_alta: dia(45), estado: 'esperando' }),
      per('Bruno Salas (práctica)', { horario_texto: '18 a 20', franjas: 'tarde', fecha_alta: dia(9), estado: 'nuevo' }),
      per('Paula Ibarra (práctica)', { horario_texto: '9 a 12', franjas: 'manana', fecha_alta: dia(22), referido_por: 'Camila Ferrero (práctica)' }),
      per('Hernán Quiroz (práctica)', { sede: 'bariloche', sede_interes: 'bariloche', horario_texto: '7 a 10', fecha_alta: dia(30), prioridad: '2' }),
      per('Daniela Ocampo (práctica)', { sede: 'bariloche', sede_interes: 'bariloche', horario_texto: '16 a 20', franjas: 'tarde', fecha_alta: dia(18) }),
      per('Gonzalo Peña (práctica)', { sede: 'puelo', sede_interes: 'puelo', horario_texto: '8 a 10', fecha_alta: dia(14) }),
      // Vienen de la planilla vieja con datos incompletos: se marcan «Faltan datos» y la tarea del día propone completarlos (25/11/2026)
      per('Rodri', { celular: '', fecha_alta: dia(26), estado: 'nuevo', origen: 'planilla manana', creado_por: 'pc', consentimiento_fecha: '', consentimiento_canal: '' }),
      per('Coni', { fecha_alta: dia(19), estado: 'nuevo', origen: 'planilla manana', creado_por: 'pc', consentimiento_fecha: '', consentimiento_canal: '' }),
      per('Elena Ruiz (práctica)', { fecha_alta: dia(110), estado: 'cerrado_amable', intentos: '3', recon_n: '2', ultimo_contacto: dia(20) }),
    ];
    const espera_hist = [{ id: 'lh-d1', persona_id: 'le-demo4', ts: dia(5) + 'T15:00:00Z', dni: R, nombre: 'Rocío (práctica)', tipo: 'contacto', mensaje_clave: 'primer_contacto_p3', resultado: 'sin_respuesta', detalle: 'Primer contacto', verif: 'sin_comprobar', verif_ts: dia(4) + 'T12:00:00Z' },
      { id: 'lh-d2', persona_id: 'le-demo3', ts: dia(30) + 'T14:00:00Z', dni: R, nombre: 'Rocío (práctica)', tipo: 'contacto', mensaje_clave: 'reconfirmacion', resultado: 'respondio_si', detalle: '', verif: 'comprobada', verif_ts: dia(29) + 'T12:00:00Z' },
      { id: 'lh-d3', persona_id: 'le-demo3', ts: dia(8) + 'T14:00:00Z', dni: R, nombre: 'Rocío (práctica)', tipo: 'contacto', mensaje_clave: 'estado_lista', resultado: 'respondio_si', detalle: '', verif: 'comprobada', verif_ts: dia(7) + 'T12:00:00Z' }];
    const garantia = [{
      id: 'G-demo', ts: new Date().toISOString(), sede: 'bolson', socio_id: 'D20', socio_nombre: 'Rosa Medina', profe: 'Profe Leo',
      motivo: 'Dice que nadie le armó la rutina en 3 semanas', registra_dni: R, estado: 'pendiente', decide_dni: '', comentario: '', decidido_en: '',
    }];
    const mes = hoy.slice(0, 7);
    const venta = (o) => JSON.stringify(Object.assign({ cajas: 12, cobros_plan: 31, cobros_plan_monto: 2150000, mostrador: 24, mostrador_monto: 386000, bar: 18, recovery: 3, indumentaria: 1, suplementos: 2, otros: 0, tienda: 3, renovaciones: 22, retencion_total: 16, retencion_logradas: 9, retencion_pct: 9 / 16, dias_sin_plan_largo: 4, promesas_total: 5, promesas_cumplidas: 4, promesas_pct: 0.8, aperturas: 12, aperturas_bien: 10, apertura_pct: 10 / 12 }, o));
    const rendimiento = [
      { mes, dni: R, datos: venta({ nuevos: 9, planes_largos: 4 }), actualizado: new Date().toISOString() },
      { mes, dni: T, datos: venta({ nuevos: 13, planes_largos: 7, mostrador_monto: 512000, retencion_logradas: 11, retencion_pct: 11 / 16, aperturas_bien: 7, apertura_pct: 7 / 12 }), actualizado: new Date().toISOString() },
      { mes, dni: C, datos: venta({ nuevos: 6, planes_largos: 2, mostrador_monto: 214000, retencion_logradas: 5, retencion_pct: 5 / 16 }), actualizado: new Date().toISOString() },
    ];
    const rango = (d, n) => Array.from({ length: n }, (_, i) => d + i).join(',');
    const ventas = [];
    const CATALOGO = ['Bebidas|Agua', 'Bebidas|Gatorade', 'Bebidas|Café', 'Barritas y snacks|Barritas', 'Barritas y snacks|Alfajor proteico', 'Recovery|Botas', 'Suplementos|Creatina', 'Suplementos|Proteína', 'Indumentaria|Remera', 'Indumentaria|Gorra'];
    for (let i = 1; i <= 34; i++) {
      const d = new Date(hoy + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() - i);
      if (d.getUTCDay() === 0) continue;
      const fecha = d.toISOString().slice(0, 10);
      [[R, 'Rocío (práctica)', 1], [T, 'Tomás (práctica)', 2]].forEach(([dni, nombre, k]) => {
        const productos = {};
        CATALOGO.forEach((p, j) => { const n = (i * k + j * 3) % (j < 4 ? 4 : 7) === 0 ? 1 + (i + j) % 2 : 0; if (n) productos[p] = n; });
        const cuantos = Object.values(productos).reduce((a, b) => a + b, 0) + 0;
        const renovaciones = (i + k) % 3 === 0 ? 2 : 1, nuevos = (i + k) % 5 === 0 ? 1 : 0;
        productos['Planes|Mensual'] = renovaciones; if (nuevos) productos['Planes|3 meses'] = nuevos;
        const planes = renovaciones + nuevos, planes_monto = planes * 99000, mostrador_monto = cuantos * 6500;
        ventas.push({ fecha, sede: 'bolson', dni, nombre, planes, planes_monto, nuevos, renovaciones, largos: nuevos, mostrador: cuantos, mostrador_monto, efectivo: planes_monto, transferencia: mostrador_monto, mercadopago: 0, otros_medios: 0, productos: JSON.stringify(productos), sin_clasificar: 0 });
      });
    }
    const ayerDemo = (() => { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
    const larga = o => Object.assign({ fecha: ayerDemo, sede: 'bolson', socio_id: '', plan: 'plan de 3 meses', tipo: 'renovacion', sugerido_dni: '', estado: 'cobro', pide_dni: '', responde_dni: '', hacia_dni: '', dni_vendio: '', ts_pedido: '', ts_decidido: '', decide_dni: '' }, o);
    const ventas_largas = [
      larga({ id: 'VL1', dni_cobro: T, nombre_cobro: 'Tomás (práctica)', socio_nombre: 'Carla Benítez', estado: 'pedida', pide_dni: T, responde_dni: R, hacia_dni: R }),
      larga({ id: 'VL2', dni_cobro: R, nombre_cobro: 'Rocío (práctica)', socio_nombre: 'Martín Suárez', sugerido_dni: T }),
      larga({ id: 'VL3', dni_cobro: T, nombre_cobro: 'Tomás (práctica)', socio_nombre: 'Julia Ponce', sugerido_dni: R }),
      larga({ id: 'VL4', dni_cobro: T, nombre_cobro: 'Tomás (práctica)', socio_nombre: 'Andrés Rey', estado: 'disputa', pide_dni: R, responde_dni: T, hacia_dni: R }),
      larga({ id: 'VL5', dni_cobro: T, nombre_cobro: 'Tomás (práctica)', socio_nombre: 'Lucas Prieto', plan: 'ingreso', tipo: 'nuevo', largo: 'no', sugerido_dni: R }),
    ];
    // Una clase recién empezada y otra de hace media hora, según la hora en que se abra la práctica
    const reservasDemo = dia => {
      const ahora = new Date(), hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
      const m = Math.max(40, ahora.getHours() * 60 + ahora.getMinutes());
      const fila = (id, socio, profe, ini) => ({ id, fecha: dia, sede: 'bolson', socio_id: id, socio, clase: 'Entrenamiento Libre', profe, hora: hhmm(ini), fin: hhmm(ini + 60), estado: 'falta', desde_ts: ahora.toISOString(), cerrada_ts: '', recordado_ts: '', recordado_dni: '', resuelta_ts: '', resuelta_dni: '', resultado: '', detalle: '' });
      return [fila('RS1', 'Clara Benítez', 'Profe Sol', m - 30), fila('RS2', 'Pablo Rey', 'Profe Sol', m - 11)];
    };
    const fichajeDemo = (id, persona, dni, hora) => ({ id, fecha: hoy, sede: 'bolson', persona_id: id, persona, dni, momento: 'entrada', hora, estado: 'falta', desde_ts: new Date().toISOString(), cerrada_ts: '', recordado_ts: '', recordado_dni: '', no_viene_ts: '', no_viene_dni: '' });
    // Mapa de calor de práctica, con la forma de los datos reales de Bolsón: valle al mediodía y pico a media mañana
    const ocupacionDemo = () => {
      const perfil = { '07:00': .25, '08:00': .35, '09:00': .40, '10:00': .68, '11:00': .90, '12:00': .15, '13:00': .28,
                       '14:00': .45, '15:00': .55, '16:00': .62, '17:00': .50, '18:00': .78, '19:00': .95, '20:00': .72, '21:00': .38 };
      const sedes = { bolson: 1, puelo: .8, bariloche: 1.1 };
      const filas = [];
      Object.keys(sedes).forEach(sede => {
        for (let d = 0; d < 5; d++) {
          Object.keys(perfil).forEach(hora => {
            const cupo = 20;
            const oc = Math.min(1.1, perfil[hora] * sedes[sede] * (d === 4 ? .8 : d === 0 ? 1.05 : 1));
            const reservas = Math.round(cupo * oc);
            filas.push({ sede, tipo: 'patron', clave: String(d), dia: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'][d], hora,
              dias: '12', clases: '2', cupo: String(cupo), reservas: String(reservas),
              asistieron: String(Math.round(reservas * .85)), ausentes: String(reservas - Math.round(reservas * .85)),
              ocupacion: String((reservas / cupo).toFixed(4)), sin_cupo: '0', actualizado: new Date().toISOString() });
          });
        }
        [['2026-06', 1620], ['2026-07', 1480], ['2026-08', 1710], ['2026-09', 1890], ['2026-10', 2040], ['2026-11', 640]].forEach(([mes, n]) => {
          const r = Math.round(n * sedes[sede]);
          filas.push({ sede, tipo: 'mes', clave: mes, dia: '', hora: '', dias: '0', clases: '0', cupo: '0', reservas: String(r),
            asistieron: String(Math.round(r * .85)), ausentes: String(r - Math.round(r * .85)), ocupacion: '', sin_cupo: '0', actualizado: new Date().toISOString() });
        });
      });
      return filas;
    };
    // Los próximos 8 días de práctica: nombres inventados, para ver cómo queda la lista de anotados
    const proximasDemo = () => {
      const nombres = ['Marta Quiroga', 'Juan Paz', 'Lucía Fernández', 'Rosa Medina', 'Diego Ayala', 'Carla Benítez',
                       'Andrés Rey', 'Sofía Barros', 'Nicolás Vera', 'Paula Giménez', 'Martín Soto', 'Elena Cruz'];
      const horas = ['07:00', '09:00', '11:00', '14:00', '18:00', '19:00'];
      const clases = { '07:00': 'Entrenamiento Personalizado', '09:00': 'Entrenamiento Personalizado', '11:00': 'Readaptación Física',
                       '14:00': 'Strong Women', '18:00': 'Entrenamiento Personalizado', '19:00': 'Entrenamiento Libre' };
      const ts = new Date().toISOString();
      const filas = [];
      Object.keys({ bolson: 1, puelo: 1, bariloche: 1 }).forEach(sede => {
        for (let i = 0; i < 8; i++) {
          const f = new Date(hoy + 'T12:00:00Z');
          f.setUTCDate(f.getUTCDate() + i);
          const fecha = f.toISOString().slice(0, 10);
          horas.forEach((hora, j) => {
            const cupo = hora === '11:00' ? 6 : hora === '14:00' ? 8 : 15;
            // Lo de hoy está casi lleno y lo de la semana que viene recién arranca: así se reserva de verdad
            const cuantos = Math.max(0, Math.round(cupo * (i === 0 ? .9 : i === 1 ? .5 : .2) * (j % 2 ? 1 : .7)));
            const gente = nombres.slice((i + j) % 5, (i + j) % 5 + cuantos);
            filas.push({ sede, tipo: 'franja', fecha, hora, clase: clases[hora], profe: j % 2 ? 'Belén Juárez' : 'Profe Leo',
              horario_id: `${sede}-${fecha}-${hora}`, cupo: String(cupo), reservas: String(gente.length), nombres: gente.join(' | '), actualizado: ts });
          });
        }
        [['Rosa Medina', '19:00', 9], ['Nicolás Vera', '09:00', 7], ['Elena Cruz', '18:00', 5]].forEach(([n, h, v]) => {
          filas.push({ sede, tipo: 'sin_reserva', fecha: '', hora: h, clase: '', profe: '', horario_id: '',
            cupo: '0', reservas: String(v), nombres: n, actualizado: ts });
        });
      });
      return filas;
    };
    // PulsoMOVE Profes: la agenda que armaría pulso_profes.py, con socios inventados
    const pp = (n, profe, dni, fecha, tipo, vence, extra) => Object.assign({ id: 'pp-D' + n, fecha, sede: 'bolson', profe, profe_dni: dni, socio_id: 'P' + n,
      socio_nombre: ['Lucía Ferro', 'Martín Ibarra', 'Carla Sosa', 'Pedro Gómez', 'Ana Ríos', 'Jorge Paz', 'Nora Díaz', 'Iván Molina', 'Sara Luna', 'Raúl Vera', 'Elsa Cano', 'Tito Rey'][n % 12],
      tipo, accion: { 'Plan nuevo': 'Socio nuevo: armarle el plan hoy', 'Plan vencido': 'El plan ya venció: renovarlo', 'Renovar plan': 'Le vence el plan: renovarlo antes del vencimiento' }[tipo],
      vence, alta: '', estado: 'pendiente', hecha_en: '', hecha_dni: '', nota: '', cargada: hoy, cerrada_en: '' }, extra || {});
    const B = '55555555', Z = '55555556';
    const profe_tareas = [
      pp(1, 'Profe Mañana (práctica)', B, hoy, 'Plan nuevo', '', { alta: hoy }),
      pp(2, 'Profe Mañana (práctica)', B, diaHabilAntes(hoy, 1), 'Plan vencido', diaHabilAntes(hoy, 20), { vino_vencido: '11', vino_plan: '21', creado: diaHabilAntes(hoy, 50) }),
      pp(3, 'Profe Mañana (práctica)', B, hoy, 'Plan vencido', diaHabilAntes(hoy, 3), { vino_vencido: '2', vino_plan: '9', creado: diaHabilAntes(hoy, 28) }),
      pp(4, 'Profe Mañana (práctica)', B, hoy, 'Renovar plan', diaHabilDespues(hoy, 2), { vino_vencido: '0', vino_plan: '13', creado: diaHabilAntes(hoy, 28) }),
      pp(5, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 1), 'Renovar plan', diaHabilDespues(hoy, 3)),
      pp(6, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 1), 'Renovar plan', diaHabilDespues(hoy, 4)),
      pp(7, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 2), 'Renovar plan', diaHabilDespues(hoy, 5)),
      pp(8, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 3), 'Renovar plan', diaHabilDespues(hoy, 6)),
      pp(21, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 1), 'Plan vencido', diaHabilAntes(hoy, 5)),
      pp(22, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 2), 'Plan vencido', diaHabilAntes(hoy, 6)),
      pp(23, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 3), 'Plan vencido', diaHabilAntes(hoy, 7)),
      pp(24, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 4), 'Plan vencido', diaHabilAntes(hoy, 8)),
      pp(25, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 5), 'Plan vencido', diaHabilAntes(hoy, 9)),
      pp(26, 'Profe Mañana (práctica)', B, diaHabilDespues(hoy, 6), 'Plan vencido', diaHabilAntes(hoy, 10)),
      pp(9, 'Profe Tarde (práctica)', Z, hoy, 'Plan vencido', diaHabilAntes(hoy, 2)),
      pp(10, 'Profe Tarde (práctica)', Z, hoy, 'Renovar plan', diaHabilDespues(hoy, 1), { estado: 'hecha', hecha_en: new Date().toISOString(), hecha_dni: Z }),
      pp(11, 'Profe Tarde (práctica)', Z, diaHabilDespues(hoy, 2), 'Renovar plan', diaHabilDespues(hoy, 4)),
    ];
    // Reevaluaciones: socios del profe de práctica, de la evaluación más vieja a la más reciente, con sus horarios de siempre
    const PM = 'Profe Mañana (práctica)';
    const atras = n => { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
    const profe_reeval = [['Marta Quiroga', 210, '1-08:00:6|3-08:00:5'], ['Juan Paz', 150, '2-10:00:4'], ['Lucía Fernández', 120, ''], ['Rosa Medina', 95, '0-15:00:3|4-15:00:3'],
      ['Diego Ayala', 70, '3-10:00:2'], ['Carla Benítez', 40, '1-08:00:7'], ['Andrés Rey', 20, '2-15:00:5']].map(([n, dias, h], k) => ({
      id: 're-R' + k, sede: 'bolson', profe: PM, profe_dni: B, socio_id: 'R' + k, socio_nombre: n, ultima_eval: atras(dias), dias: String(dias), habitos: h, cargada: hoy }));
    // Socios de otro profe: para «Hice el plan de un socio de otro profe»
    ['Inés Prueba', 'Tomás Ejemplo'].forEach((n, k) => profe_reeval.push({ id: 're-O' + k, sede: 'bolson', profe: 'Profe Tarde (práctica)', profe_dni: Z, socio_id: 'O' + k,
      socio_nombre: n, ultima_eval: atras(30), dias: '30', habitos: '', cargada: hoy }));
    // Pendientes con socios (Pendientes.js): lo que un socio le pidió al profe. Uno con más de 3 días hábiles (coordinación lo ve).
    const tsAntes = n => diaHabilAntes(hoy, n) + 'T13:00:00.000Z';
    const ps = (id, socio, nombre, profeDni, profeNombre, que, desde, x) => Object.assign({ id: 'ps-demo' + id, sede: 'bolson', socio_id: socio, socio_nombre: nombre, profe_dni: profeDni, profe_nombre: profeNombre,
      que: que, limite: '', estado: 'pendiente', motivo: '', creado_ts: desde, creado_dni: profeDni, creado_nombre: profeNombre, creado_rol: 'profe', derivado_de_dni: '', derivado_de_nombre: '',
      resuelto_ts: '', resuelto_dni: '', resuelto_nombre: '' }, x || {});
    const socio_pendientes = [
      ps(1, 'R1', 'Juan Paz', B, PM, 'Cambiar la fecha de la evaluación al jueves', tsAntes(5), { creado_dni: R, creado_nombre: 'Rocío (práctica)', creado_rol: 'recepcion' }),
      ps(2, 'R3', 'Rosa Medina', B, PM, 'Marcarle la planificación de la semana', new Date().toISOString(), { limite: diaHabilDespues(hoy, 2) }),
      ps(3, 'R5', 'Carla Benítez', B, PM, 'Pasarle la rutina para hacer en casa', tsAntes(1), { estado: 'hecho', resuelto_ts: new Date().toISOString(), resuelto_dni: B, resuelto_nombre: PM }),
      ps(4, 'V1', 'Iván Molina', Z, 'Profe Tarde (práctica)', 'Ajustarle un ejercicio que le molesta en la rodilla', tsAntes(6), { creado_dni: T, creado_nombre: 'Tomás (práctica)', creado_rol: 'recepcion' }),
      ps(5, 'R5', 'Carla Benítez', '', 'Recepción', 'Avisarle que el jueves cambia el horario', new Date().toISOString(), { para: 'recepcion', categoria: 'mensaje', turno: 'manana', creado_dni: B, creado_nombre: PM }),
    ];
    const proximasProfe = [];
    for (let i = 1; i < 8; i++) {
      const f = new Date(hoy + 'T12:00:00Z'); f.setUTCDate(f.getUTCDate() + i);
      const fecha = f.toISOString().slice(0, 10);
      [['08:00', 12, 9], ['10:00', 12, 3], ['15:00', 12, 6]].forEach(([hora, cupo, res]) => proximasProfe.push({ sede: 'bolson', tipo: 'franja', fecha, hora,
        clase: 'Entrenamiento Personalizado', profe: PM, horario_id: `pm-${fecha}-${hora}`, cupo: String(cupo), reservas: String((res + i) % cupo), nombres: '', actualizado: new Date().toISOString() }));
    }
    // Revisión de planes renovados: lo que armaría pulso_planes_revision.py
    const J = x => JSON.stringify(x);
    const profe_revision = [
      { id: 'rev-D1', fecha: atras(1), sede: 'bolson', profe: PM, profe_dni: B, socio_id: 'V1', socio_nombre: 'Iván Molina', pct: '0.96', banda: 'casi_todo',
        saltos: J([{ bloque: 'Bloque N°2', antes: 'Bisagra de cadera con disco', esc_antes: 0, despues: 'Peso muerto búlgaro con barra', esc_despues: 3, escalones: 3 },
          { bloque: 'Bloque N°3', antes: 'Remo con banda', esc_antes: 0, despues: 'Remo con barra en bisagra', esc_despues: 2, escalones: 2 }]),
        rpe: J([{ bloque: 'Movilidad', ejercicio: 'Movilidad de cadera en cuadrupedia', rpe: 8, regla: 'En movilidad el RPE tendría que ser menor a 7' }]), respuesta: '', respondida_en: '', nota: '' },
      { id: 'rev-D2', fecha: atras(2), sede: 'bolson', profe: PM, profe_dni: B, socio_id: 'V2', socio_nombre: 'Sara Luna', pct: '0.55', banda: 'bien', saltos: '[]', rpe: '[]', respuesta: '', respondida_en: '', nota: '' },
      { id: 'rev-D3', fecha: atras(3), sede: 'bolson', profe: PM, profe_dni: B, socio_id: 'V3', socio_nombre: 'Raúl Vera', pct: '0.12', banda: 'sin_modificar', saltos: '[]', rpe: '[]', respuesta: '', respondida_en: '', nota: '' },
    ];
    // Auditoría de planes: lo que subiría pulso_auditoria.py
    const au = (n, socio, seccion, gravedad, texto, extra) => Object.assign({ id: 'au-D' + n + '-' + seccion, fecha: atras(3), ultima: hoy, sede: 'bolson', profe: PM, profe_dni: B,
      socio_id: 'A' + n, socio_nombre: socio, seccion, gravedad, texto, cuantos: String(texto.split(' | ').length), estado: 'pendiente', marcada_en: '', corregido_en: '', reaparecio: '' }, extra || {});
    const profe_auditoria = [
      au(1, 'Lucía Ferro', 'gestion', 'r', 'El plan no fue modificado, solo se le cambió la fecha (plan creado el 01/09/2026)'),
      au(2, 'Martín Ibarra', 'custom', 'a', 'Día A: falta el bloque de movilidad | Sentadilla copa se repite el Día A y Día B'),
      au(3, 'Carla Sosa', 'rpe', 'a', 'Chequear el RPE en la movilidad: Día B · Movilidad de cadera con RPE 8', { estado: 'no_corregido', marcada_en: atras(1) + 'T12:00:00.000Z' }),
      au(4, 'Pedro Gómez', 'metodologia', 'a', 'Día A · Bloque N°2: Salto al cajón: los pliométricos van en el Bloque N°1', { reaparecio: '1' }),
      au(5, 'Ana Ríos', 'general', 'a', 'Borrar rutinas viejas (3): siguen asignadas días de planes anteriores'),
      au(6, 'Jorge Paz', 'diagnostico', 'a', 'Cargar un objetivo concreto en la app'),
      au(7, 'Nora Díaz', 'custom', 'a', 'Copia del plan modelo (AFG 1 A.K): solo se customizó el 14% de los ejercicios', { estado: 'dejada', marcada_en: atras(2) + 'T12:00:00.000Z', motivo: 'Es lo que necesita este socio: recién empieza' }),
      au(8, 'Iván Molina', 'gestion', 'a', 'Cada día del plan tiene una fecha de vencimiento diferente'),
      au(9, 'Elsa Cano', 'diagnostico', 'a', 'Cargar la fecha de evaluación en el excel'),
    ];
    const pp_ = (dias, puntaje) => ({ fecha: atras(dias), profe: PM, profe_dni: B, socios: '80', puntaje: String(puntaje), gestion: '58', diagnostico: '41', metodologia: '96', custom: '84', rpe: '90' });
    const profe_puntajes = [pp_(14, 64), pp_(7, 68), pp_(0, 71)];
    // Tablero de coordinación: lo que subiría pulso_coordinacion.py
    const venc = (n, nombre, dias, vino, plan) => ({ socio_id: 'C' + n, nombre, vence: atras(dias), dias, vino_vencido: vino, vino_plan: plan, por_semana: Math.round(vino / Math.max(1, dias / 7) * 10) / 10 });
    const porDia = semilla => { const o = {}; for (let k = 0; k < 30; k++) { const f = atras(k); const dw = new Date(f + 'T12:00:00Z').getUTCDay(); const n = dw === 0 || dw === 6 ? 0 : (k * semilla + 3) % 6; if (n) o[f] = n; } return o; };
    const cd = (profe, dni, d) => ({ fecha: hoy, profe, profe_dni: dni, sede: 'bolson', datos: J(Object.assign({ desde: atras(29), horas_pagadas: 22, horas_semana: 32.5, horario: 'Bolsón: lun a vie 07:00 a 13:30', cupo: 1, pedido: porDia(1), dias_habiles: 20, dias_cupo: d.custom.en_rango_pct < 30 ? 6 : 14,
      alertas: d.custom.en_rango_pct >= 30 ? [] : ['Hace 1.9 planes por hora paga y solo el 23% está customizado (30-80%): con ese tiempo tendría que customizar más', 'Llegó a su cupo de 4 planes por día en 6 de 20 días hábiles', '2 socios entrenan hace 2 semanas o más con el plan vencido'] }, d,
      { por_dia: porDia(d.socios % 5 + 2), detalle: (() => { const p = porDia(d.socios % 5 + 2); const nombres = ['Lucía Ferro', 'Martín Ibarra', 'Carla Sosa', 'Pedro Gómez', 'Ana Ríos', 'Jorge Paz']; const o = {};
        Object.keys(p).forEach((f, j) => { o[f] = Array.from({ length: p[f] }, (_, k) => ({ id: 'D' + j + k, s: nombres[(j + k) % 6], t: k % 3 ? 'renov' : 'nuevo', r: 2 + ((j + k) % 2), ok: true, f: 1.5 + ((j + k) % 3) * 0.5, pct: k % 3 ? 35 + ((j * 13 + k * 7) % 60) : null, b: k % 3 ? 'bien' : '' }));
          if (j % 4 === 0) o[f].push({ id: 'X' + j, s: 'Raúl Vera', t: 'renov', r: 1, ok: false, f: 2, pct: 20, b: 'poco' }); }); return o; })() }, (() => { const p = porDia(d.socios % 5 + 2); const n = Object.values(p).reduce((a, b) => a + b, 0); return { planes_30: n, dias_con_planes: Object.keys(p).length, planes_por_hora_pagada: Math.round(n / 22 * 10) / 10 }; })())) });
    const profe_coord = [
      cd(PM, B, { socios: 82, vigentes: 61, vencidos: 17, sin_plan: 4, renovados: 44, al_dia_pct: 74, vienen: 4, vienen_mucho: 2, no_vienen: 6, veces_vencidos: 51,
        custom: { medidos: 40, mediana_pct: 92, bandas: { sin_modificar: 1, poco: 2, bien: 9, casi_todo: 28 }, en_rango_pct: 23, con_saltos: 31, rpe_fuera: 6 },
        tiempo: { medidos: 38, mediana_min: 14, horas_medidas: 9.6, horas_estimadas: 10.3 },
        lista: [venc(1, 'Elsa Cano', 21, 12, 30), venc(2, 'Tito Rey', 15, 8, 20), venc(3, 'Nora Díaz', 30, 5, 9), venc(4, 'Jorge Paz', 9, 4, 16), venc(5, 'Ana Ríos', 40, 1, 3), venc(6, 'Pedro Gómez', 60, 0, 0)] }),
      cd('Profe Tarde (práctica)', Z, { socios: 64, vigentes: 55, vencidos: 7, sin_plan: 2, renovados: 38, al_dia_pct: 86, vienen: 1, vienen_mucho: 0, no_vienen: 4, veces_vencidos: 9,
        custom: { medidos: 30, mediana_pct: 64, bandas: { sin_modificar: 0, poco: 3, bien: 21, casi_todo: 6 }, en_rango_pct: 70, con_saltos: 8, rpe_fuera: 2 },
        tiempo: { medidos: 28, mediana_min: 22, horas_medidas: 10.1, horas_estimadas: 13.9 },
        lista: [venc(7, 'Iván Molina', 12, 5, 14), venc(8, 'Sara Luna', 33, 2, 8), venc(9, 'Raúl Vera', 18, 0, 6)] }),
    ];
    // Horarios y sábados de práctica: el sábado de esta semana le toca al profe de la mañana
    const profe_horarios = [{ profe: 'Profe Mañana (práctica)', sede: 'bolson', dias: '0-4', desde: '07:00', hasta: '13:30' }, { profe: 'Profe Tarde (práctica)', sede: 'bolson', dias: '0-4', desde: '13:30', hasta: '20:00' }, { profe: 'Profe Puelo (práctica)', sede: 'puelo', dias: '0-4', desde: '08:00', hasta: '15:00' }];
    const sab = n => { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7) + 7 * n); return d.toISOString().slice(0, 10); };
    const profe_sabados = [-2, -1, 0, 1, 2, 3].map(n => ({ fecha: sab(n), sede: 'bolson', profe: n % 2 ? 'Profe Tarde (práctica)' : 'Profe Mañana (práctica)', profe_dni: n % 2 ? Z : B, nota: '', por_dni: 'planilla', en: '' }));
    const profe_feriados = [{ fecha: sab(2), nombre: 'Feriado de práctica', se_trabaja: '', borrado: '', por_dni: '', en: '' }];
    // Liquidación de práctica: cifras inventadas, para ver cómo se ve la pestaña
    const liquidacionDemo = () => {
      const mesAtras = n => { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); };
      const filas = [];
      [[R, 6500, [0, 14, 9, 22, 18]], [T, 6000, [0, 8, 11, 12, 20]]].forEach(([dni, vh, nuevos]) => {
        for (let i = 4; i >= 0; i--) {
          const datos = { valor_hora: vh + (4 - i) * 250, horas: 120, nuevos: nuevos[4 - i] || 0, extras: i === 2 ? [{ c: 'Aguinaldo', m: 380000 }] : (i === 0 ? [{ c: 'Extra objetivo', m: 12000 }] : []) };
          if (i === 4) delete datos.nuevos;
          filas.push({ dni, mes: mesAtras(i), datos: JSON.stringify(datos), actualizado: '' });
        }
      });
      const qr = [];
      [R, T].forEach(dni => { for (let k = 1; k <= 12; k++) { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - k); const f = d.toISOString().slice(0, 10); const dw = d.getUTCDay(); if (dw === 0 || dw === 6) continue; qr.push({ dni, fecha: f, entrada: dni === R ? '07:58' : '14:57', salida: k % 3 ? (dni === R ? '14:05' : '21:04') : '', n: '2', actualizado: new Date().toISOString() }); } });
      return { liquidacion: filas, liq_qr: qr };
    };
    const liqDemo = liquidacionDemo();
    // Comisión de práctica: números inventados (los reales viven en la planilla privada)
    const mesPrev = (() => { const d = new Date(hoy.slice(0, 7) + '-01T12:00:00Z'); d.setUTCDate(0); return d.toISOString().slice(0, 7); })();
    const liqD = (r, n, l, nivel, parcial) => JSON.stringify({ renovaciones: r, sin_venir: Math.round(r / 6), nuevos: n, liberados: l, online: 0, activos_mes: r + n + l, horas_semana: 30, metas: [40, 41, 50, 60], nivel, nivel_txt: ['No alcanzado', 'Objetivo 1', 'Objetivo 2', 'Máximo'][nivel], valores: [500, 600, 700, 800], valor_socio: [500, 600, 700, 800][nivel], comision: [500, 600, 700, 800][nivel] * (r + l), sin_venir_lista: [{ socio_id: 'D' + r, nombre: 'Laura Benítez', sede: 'bolson' }, { socio_id: 'E' + r, nombre: 'Tomás Rivas', sede: 'bolson' }], renov_lista: [{ socio_id: 'R1', nombre: 'Nora Díaz', tipo: 'renueva' }, { socio_id: 'R2', nombre: 'Iván Molina', tipo: 'renueva' }, { socio_id: 'R3', nombre: 'Sara Luna', tipo: 'liberado' }], comision_planilla: null, faltan_siguiente: nivel < 3 ? [40, 41, 50, 60][nivel + 1] - (r + n + l) : 0, parcial, datos_hasta: hoy });
    // Una pregunta de práctica para recepción: pagó y no figura que vino
    tareas.push({ id: hoy + '-bolson-viene-D58-' + mesPrev, fecha: hoy, sede: 'bolson', socio_id: 'viene-D58-' + mesPrev, socio_nombre: 'Laura Benítez', profe: 'Profe Mañana (práctica)',
      tipo: 'Confirmar si viene · comisión del profe', prioridad: '2', situacion: 'Laura Benítez pagó el mes pasado, pero en MOVE no figura ninguna asistencia ese mes (ni QR ni lista de la clase). Te preguntamos porque, si no vino, a Profe no se le liquida la comisión de ese socio',
      accion: '¿Está viniendo? Si viene, pedile que escanee el QR cada vez que entra. Si no viene, mandale un mensaje para saber cómo está', ultima_anotacion: '', asignado_dni: R, pendiente_desde: hoy, estado: 'pendiente', hecha_en: '', intro: '' });
    const profe_liq = [
      { mes: mesPrev, profe: 'Profe Mañana (práctica)', profe_dni: B, sede: 'bolson', datos: liqD(58, 4, 2, 3, false), cargada: hoy },
      { mes: mesPrev, profe: 'Profe Tarde (práctica)', profe_dni: Z, sede: 'bolson', datos: liqD(44, 3, 1, 2, false), cargada: hoy },
      { mes: hoy.slice(0, 7), profe: 'Profe Mañana (práctica)', profe_dni: B, sede: 'bolson', datos: liqD(21, 1, 1, 0, true), cargada: hoy },
      { mes: hoy.slice(0, 7), profe: 'Profe Tarde (práctica)', profe_dni: Z, sede: 'bolson', datos: liqD(17, 2, 0, 0, true), cargada: hoy },
    ];
    // Liquidación de profes y kinesiología de práctica: TODO inventado (los valores reales los carga admin en la hoja de configuración)
    const lpPer = f => { const m = f.slice(0, 7); if (Number(f.slice(8, 10)) >= 6) return m; const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
    const lpMas = (m, k) => { const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + k); return d.toISOString().slice(0, 7); };
    const pAct = lpPer(hoy), pAnt = lpMas(pAct, -1), pAnt2 = lpMas(pAct, -2);
    const K = '55555557';
    const lpFila = (tipo, mes, dni, datos, id) => ({ mes, dni, tipo, id: id || '', datos: JSON.stringify(datos), actualizado: '' });
    const lpMov = (mes, profe, dni, d) => ({ periodo: mes, profe, profe_dni: dni, sede: 'bolson', datos: JSON.stringify(Object.assign({ x2: 0, online: 0, datos_hasta: hoy, parcial: mes === pAct, lista: [{ nombre: 'Nora Díaz', tipo: 'renueva', fecha: hoy }, { nombre: 'Iván Molina', tipo: 'x2', fecha: hoy }, { nombre: 'Sara Luna', tipo: 'liberado' }] }, d)), cargada: hoy });
    const liqpro = [
      lpFila('config', pAnt2, '*', { valores: [500, 600, 700, 800], tarifas: { 'SESIÓN 0': 30000, X1: 28000, 'X1 M': 29000, X2: 25000, 'X2 M': 26000, X3: 22000, 'X3 M': 23000 }, valor_plantilla: 20000 }),
      lpFila('persona', pAnt2, B, { tipo: 'profe', valor_hora: 9000, horas_mes: 110, horas_semana: 30, monotributo: 70000 }),
      lpFila('persona', pAnt2, Z, { tipo: 'profe', valor_hora: 9000, horas_mes: 110, horas_semana: 27.5, monotributo: 70000 }),
      lpFila('persona', pAnt2, K, { tipo: 'kine', valor_hora: 13000, horas_mes: 60, metas: [10, 15, 20, 30], valores: [2000, 2500, 3000, 3500], monotributo: 70000 }),
      lpFila('persona', pAnt, B, { home_horas: 20, sabados: 2, extras: [{ c: 'Horas extra / clases', m: 90000 }, { c: 'Consumo staff', m: 12000 }] }),
      lpFila('persona', pAnt, K, { plantillas: 4, extras: [{ c: 'Horas extra / clases', m: 120000 }] }),
    ];
    const liqpro_mov = [
      lpMov(pAnt, 'Profe Mañana (práctica)', B, { renovaciones: 36, x2: 4, liberados: 3, nuevos: 9, sin_asistencia: [{ clave: 'D1-9-2', socio_id: 'D1', nombre: 'Marta Quiroga', mes: 2, de: 3 }, { clave: 'D2-8-3', socio_id: 'D2', nombre: 'Juan Paz', mes: 3, de: 3 }] }), lpMov(pAnt, 'Profe Tarde (práctica)', Z, { renovaciones: 30, x2: 3, liberados: 2, nuevos: 7 }), lpMov(pAnt, 'Kine (práctica)', K, { renovaciones: 16, x2: 0, liberados: 1, nuevos: 2 }),
      lpMov(pAct, 'Profe Mañana (práctica)', B, { renovaciones: 21, x2: 2, liberados: 1, nuevos: 3 }), lpMov(pAct, 'Profe Tarde (práctica)', Z, { renovaciones: 15, x2: 1, liberados: 0, nuevos: 2 }), lpMov(pAct, 'Kine (práctica)', K, { renovaciones: 8, x2: 0, liberados: 0, nuevos: 1 }),
    ];
    const diaDe = (m, n) => m + '-' + String(n).padStart(2, '0');
    const sesK = (m, lista) => lista.map(([n, pac, tipo, estado], i) => ({ id: 'S-d' + m + i, mes: m, fecha: diaDe(m, n), kine_dni: K, paciente: pac, tipo, nota: '', estado: estado || 'confirmada', por_dni: K, ts: '' }));
    const mesK = hoy.slice(0, 7), mesKAnt = lpMas(mesK, -1);
    const liqpro_sesiones = sesK(mesKAnt, [[2, 'Marta Quiroga', 'SESIÓN 0'], [9, 'Marta Quiroga', 'X1'], [16, 'Marta Quiroga', 'X1'], [3, 'Juan Paz', 'SESIÓN 0'], [10, 'Juan Paz', 'X2'], [17, 'Juan Paz', 'X2 M'], [6, 'Rosa Medina', 'X1 M'], [13, 'Rosa Medina', 'X1 M'], [8, 'Hugo Sosa', 'X3']])
      .concat(sesK(mesK, [[2, 'Marta Quiroga', 'X1'], [9, 'Marta Quiroga', 'X1', 'importada'], [3, 'Juan Paz', 'X2'], [10, 'Juan Paz', 'X2', 'importada'], [5, 'Lucía Fernández', 'SESIÓN 0'], [12, 'Lucía Fernández', 'X1']]));
    liqpro.push(lpFila('entreno', pAnt, B, { entreno: true, nombre: 'Juan Paz', historial: [{ ts: new Date().toISOString(), por: 'Admin (práctica)', entreno: true }] }, 'D2-8-3'));
    liqpro.push(lpFila('reclamo', pAnt, B, { ts: new Date().toISOString(), linea: 'Comisión por renovaciones', texto: 'Creo que me faltan dos renovaciones de la última semana.', estado: 'abierto', respuesta: '' }, 'R-demo1'));
    // Vacaciones de práctica: el profe de la tarde se fue esta semana y lo cubre el de la mañana
    const masDias = n => { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const profe_ausencias = [{ id: 'au-' + Z + '-' + hoy, profe: 'Profe Tarde (práctica)', profe_dni: Z, desde: hoy, hasta: masDias(6), tipo: 'vacaciones', reemplazo: 'Profe Mañana (práctica)', reemplazo_dni: B, nota: '', por_dni: G, en: '' }];
    // Estado del gym de práctica (números inventados): 18 meses por sede y por profe
    const serieDemo = (base, desc, semilla) => { const o = {}; const d0 = new Date(hoy.slice(0, 7) + '-15T12:00:00Z'); for (let k = 17; k >= 0; k--) { const d = new Date(d0); d.setUTCMonth(d.getUTCMonth() - k); const m = d.toISOString().slice(0, 7); const mm = d.getUTCMonth();
      const est = [1.1, 1.3, 1, 0.9, 0.9, 1, 1.2, 0.9, 0.8, 0.9, 1.1, 1.4][mm]; o[m] = { tipo: k ? 'cierre' : 'en_curso', activos: Math.round(base * (1 + ((k * semilla) % 7) / 40)), altas: Math.round(base * (k ? 0.92 : 0.45) - (k * semilla) % 9), desercion: Math.round(desc * est * (1 + ((k + semilla) % 5) / 12) * 10) / 10, reeval: 10 + (k * 3 + semilla) % 25, perfil: 80 + (k + semilla) % 15, objetivo: 70 + (k * 2 + semilla) % 25 }; } return o; };
    // Deserción real, atrasos, uso y listas para desplegar (como los arma la PC con pulso_estado_real.py): nombres inventados
    // Las bajas siguen la deserción de cada uno (desc), para que en el ranking aparezcan los distintos tramos de puntos
    function conRealDemo(tipo, serie, desc) {
      Object.keys(serie).forEach((m, k) => {
        const d = serie[m];
        const ren = Math.round((d.activos || 100) * 0.72), baj = Math.max(1, Math.round(ren * (desc || 12) / 100 * (0.9 + (k % 3) / 10))), nue = Math.round((d.altas || 20) * 0.25);
        const enCurso = m === hoy.slice(0, 7);
        const rea = Math.round(ren * 0.08); d.desercion_move = d.desercion; d.desercion = Math.round(baj / (ren + baj) * 1000) / 10;
        d.real = { renuevan: ren, bajas: baj, reactivados: rea, bajas_7: baj + rea, vencian: ren + baj, desercion_neta: Math.round(baj / (ren + baj) * 1000) / 10, nuevos: nue, pendientes: enCurso ? 9 : 0, desercion: Math.round((baj + rea) / (ren + baj) * 1000) / 10, a_liquidar: ren + baj + (enCurso ? 9 : 0), liquidados: ren,
          pagos_renov: ren, atrasados: Math.round(ren * 0.3), pct_atrasados: 30, dias_prom: 9.5, atraso_hasta_7: Math.round(ren * 0.2), atraso_8_15: Math.round(ren * 0.06), atraso_16: Math.round(ren * 0.04),
          uso_socios: ren + nue, uso_visitas: (ren + nue) * 6, uso_prom: 6, uso_0: 4, uso_1_4: 20, uso_5_8: 40, uso_9_12: 25, uso_13: 10 };
        if (enCurso) {   // tentativa del mes en curso: solo sobre los ya decididos
          const dec = Math.round(ren * 0.6), nr = Math.max(1, Math.round(dec * 0.1)), ep = 6, pv = Math.round(ren * 0.3), base = dec + ep + pv;
          Object.assign(d.real, { en_curso: true, vencen_mes: base, decididos: dec, renovaron_dec: dec - nr, no_renovaron: nr, en_plazo: ep, por_vencer: pv,
            tentativa: Math.round(nr / dec * 1000) / 10, piso: Math.round(nr / base * 1000) / 10, techo: Math.round((nr + ep + pv) / base * 1000) / 10 });
          d.desercion = d.real.tentativa;
        }
        if (tipo === 'sede' && k >= Object.keys(serie).length - 2) d.real.lista = {
          pendientes: [['PL4', 'Domínguez Paula', 'Profe', hoy], ['PL5', 'Escobar Martín', 'Profe', hoy]],
          bajas: [['PL7', 'Giménez Hugo', 'Profe', hoy]], atrasados: [['PL6', 'Ferreyra Daniela', 'Profe', 12], ['PL1', 'Acosta Valeria', 'Profe', 4]],
          nuevos: [['PL11', 'Ledesma Nicolás', 'Profe', '']], no_renovaron: [['PL7', 'Giménez Hugo', 'Profe', hoy]], reactivados: [['PL6', 'Ferreyra Daniela', 'Profe', 12]], sin_venir: [['PL3', 'Cabrera Luján', 'Profe', '']] };
      });
      return serie;
    }
    const profe_estado = [['sede:bolson', 'sede', 'El Bolsón', 'bolson', 360, 18, 1], ['sede:puelo', 'sede', 'Lago Puelo', 'puelo', 220, 16, 2], ['sede:bariloche', 'sede', 'Bariloche', 'bariloche', 225, 15, 3],
      ['prof:1', 'profe', 'Profe Mañana (práctica)', 'bolson', 95, 14, 4], ['prof:2', 'profe', 'Profe Tarde (práctica)', 'bolson', 85, 22, 5], ['prof:3', 'profe', 'Profe Noche (práctica)', 'bolson', 60, 30, 6], ['prof:4', 'kine', 'Kine (práctica)', 'bolson', 20, 12, 2]]
      .map(([clave, tipo, nombre, sede, base, desc, sem]) => ({ clave, tipo, nombre, sede, datos: JSON.stringify(conRealDemo(tipo, serieDemo(base, desc, sem), desc)), cargada: hoy }));
    // 📋 Planilla de socios de práctica: nombres inventados, un caso de cada cosa (vence, baja automática, vacaciones, derivado, MOVE con otro profe…)
    const enDias = n => { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const mesHoy = Number(hoy.slice(5, 7)), anioHoy = hoy.slice(0, 4);
    // patrón: lo que va en cada mes desde enero ('' = vacío); el último elemento es el mes actual
    const mesesPl = (...pat) => { const o = {}; const desde = mesHoy - pat.length + 1; pat.forEach((v, k) => { const m = desde + k; if (v && m >= 1) o[anioHoy + '-' + String(m).padStart(2, '0')] = v; }); return o; };
    const ren = n => Array.from({ length: n }, () => 'RENUEVA');
    const plFila = (id, nombre, x) => Object.assign({ socio_id: 'PL' + id, sede: 'bolson', profe_dni: B, profe_nombre: 'Profe Mañana (práctica)', nombre,
      condicion_auto: 'ACTIVO', vence: enDias(15 + (id % 9)), plan_meses: '1', plan_tipo: 'paga', plan_fecha: enDias(-(8 + (id % 12))), plan_proximo: enDias(22 - (id % 12)),
      plan_rutinas: String(2 + (id % 3)), plan_pct: String(35 + (id * 7) % 40), plan_estado: 'ok', ultima_eval: enDias(-(10 + (id * 3) % 30)), perfil: id % 4 ? 'Si' : 'No',
      ultima_visita: enDias(-(id % 4)), contacto_fecha: '', contacto_quien: '', contacto_canal: '', contacto_resultado: '', contacto_nota: '', contactos_n: '0',
      meses: JSON.stringify(mesesPl(...ren(8), 'RENUEVA', 'RENUEVA', 'RENUEVA')), mov_mes: 'renovo', observaciones: '', profe_move: '', origen: 'planilla', nombre_planilla: '', cargada: hoy }, x || {},
      x && x.meses && typeof x.meses === 'object' ? { meses: JSON.stringify(x.meses) } : {});
    const profe_planilla = [
      plFila(1, 'Acosta Valeria'), plFila(2, 'Benítez Ramiro', { nombre_planilla: 'Benitez Rami' }), plFila(3, 'Cabrera Luján', { observaciones: 'Viene con la hermana, prefiere la mañana' }),
      plFila(4, 'Domínguez Paula', { vence: enDias(2), mov_mes: 'por_vencer', meses: mesesPl(...ren(8), 'RENUEVA', 'RENUEVA', '') }),
      plFila(5, 'Escobar Martín', { vence: enDias(1), mov_mes: 'por_vencer', meses: mesesPl(...ren(9), 'RENUEVA', '') }),
      plFila(6, 'Ferreyra Daniela', { vence: enDias(-3), mov_mes: 'no_renovo', meses: mesesPl(...ren(9), 'RENUEVA', ''), contacto_fecha: enDias(-1), contacto_quien: 'Tomás (práctica)', contacto_canal: 'MP', contacto_resultado: 'NOTIFICADO', contacto_nota: 'Le recordé el vencimiento', contactos_n: '2' }),
      plFila(7, 'Giménez Hugo', { condicion_auto: 'BAJA', vence: enDias(-9), mov_mes: 'baja', plan_estado: 'vencido', plan_proximo: enDias(-12), meses: mesesPl(...ren(8), 'RENUEVA', 'RENUEVA', 'BAJA'), observaciones: 'Baja automática: 9 días vencido sin renovar' }),
      plFila(8, 'Herrera Sofía', { vence: enDias(-12), condicion_auto: 'BAJA', mov_mes: '—', meses: mesesPl(...ren(8), 'RENUEVA', 'RENUEVA', 'VACACIONES'), observaciones: 'Se fue a Chile, vuelve a fin de mes' }),
      plFila(9, 'Ibáñez Tomás', { condicion_auto: 'BAJA', meses: mesesPl(...ren(5), 'DERIVADO', '', '', '', '', ''), mov_mes: '—', vence: enDias(-150), plan_estado: 'sin_plan', plan_proximo: '', plan_fecha: '', observaciones: 'Pasó a funcional de la tarde' }),
      plFila(10, 'Juárez Camila', { condicion_auto: 'LIBERADO', plan_tipo: 'liberado', mov_mes: 'renovo', meses: mesesPl('LIBERADO', 'LIBERADO', 'LIBERADO', 'LIBERADO', 'LIBERADO', 'LIBERADO', 'LIBERADO', 'LIBERADO', 'LIBERADO', 'LIBERADO', 'LIBERADO'), observaciones: 'Staff (canje)' }),
      plFila(11, 'Ledesma Nicolás', { mov_mes: 'nuevo', meses: mesesPl('NUEVO·Rocío'), plan_fecha: enDias(-5), plan_proximo: enDias(26), ultima_eval: enDias(-5), contacto_fecha: hoy, contacto_quien: 'Rocío (práctica)', contacto_canal: 'PR', contacto_resultado: 'SALUDADO', contacto_nota: 'Bienvenida en recepción', contactos_n: '1' }),
      plFila(12, 'Medina Florencia', { mov_mes: 'nuevo', origen: 'move', meses: mesesPl('', '', 'NUEVO') }),
      plFila(13, 'Núñez Agustín', { meses: mesesPl(...ren(8), 'RENUEVA', 'NO VINO', 'RENUEVA'), ultima_visita: enDias(-20), observaciones: 'En octubre pagó y no vino' }),
      plFila(14, 'Ojeda Lucía', { plan_proximo: enDias(-4), plan_fecha: enDias(-35) }),
      plFila(15, 'Paz Gonzalo', { plan_proximo: enDias(-1), plan_fecha: enDias(-32) }),
      plFila(16, 'Quiroga Elena', { plan_proximo: enDias(2) }),
      plFila(17, 'Ríos Matías', { plan_estado: 'incompleto', plan_rutinas: '1', plan_pct: '' }),
      plFila(18, 'Sosa Carolina', { plan_estado: 'fuera_rango', plan_pct: '92' }),
      plFila(19, 'Torres Julián', { nombre_planilla: 'Torres Juli', ultima_eval: enDias(-72), perfil: 'No' }),
      plFila(20, 'Vera Mariana', { ultima_eval: enDias(-50) }),
      plFila(21, 'Zapata Bruno', { profe_move: 'Profe Tarde (práctica)', observaciones: 'Viene a la mañana: es de Profe Mañana' }),
      plFila(22, 'Aguirre Noelia', { profe_move: 'Profe Noche (práctica)', vence: enDias(3), mov_mes: 'por_vencer', meses: mesesPl(...ren(9), 'RENUEVA', '') }),
      plFila(23, 'Blanco Federico', { meses: mesesPl(...ren(6), 'RENUEVA X2', '', 'RENUEVA', 'RENUEVA', 'RENUEVA') }),
      plFila(24, 'Castro Rocío', { condicion_auto: 'ONLINE', plan_tipo: 'online', meses: mesesPl(...ren(4), 'ONLINE', 'ONLINE', 'ONLINE', 'ONLINE', 'ONLINE', 'ONLINE', 'ONLINE') }),
      plFila(25, 'Díaz Leandro', { condicion_auto: 'BAJA', vence: enDias(-40), mov_mes: '—', plan_estado: 'sin_plan', plan_proximo: '', meses: mesesPl(...ren(6), 'RENUEVA', 'BAJA', '', '', '') }),
      plFila(27, 'Arce Joaquín', { origen: 'move', mov_mes: 'renovo', plan_estado: 'sin_plan', plan_proximo: '', plan_fecha: '', ultima_eval: '', meses: mesesPl('', '', 'RENUEVA', 'RENUEVA') }),
      plFila(26, 'Funes Antonella', { vence: enDias(0), mov_mes: 'por_vencer', meses: mesesPl(...ren(9), 'RENUEVA', '') }),
      // del profe de la tarde y de otra sede, para coordinación
      plFila(40, 'Gómez Pilar', { profe_dni: Z, profe_nombre: 'Profe Tarde (práctica)' }),
      plFila(41, 'Luna Esteban', { profe_dni: Z, profe_nombre: 'Profe Tarde (práctica)', vence: enDias(-2), mov_mes: 'no_renovo', meses: mesesPl(...ren(9), 'RENUEVA', '') }),
      plFila(42, 'Molina Sara', { profe_dni: Z, profe_nombre: 'Profe Tarde (práctica)', profe_move: 'Profe Mañana (práctica)' }),
      plFila(43, 'Rivas Iván', { profe_dni: Z, profe_nombre: 'Profe Tarde (práctica)', condicion_auto: 'BAJA', vence: enDias(-8), mov_mes: 'baja', meses: mesesPl(...ren(9), 'RENUEVA', 'BAJA') }),
      plFila(50, 'Pereyra Inés', { sede: 'puelo', profe_dni: '', profe_nombre: 'Profe Puelo (práctica)' }),
      plFila(51, 'Suárez Diego', { sede: 'puelo', profe_dni: '', profe_nombre: 'Profe Puelo (práctica)', vence: enDias(2), mov_mes: 'por_vencer' }),
    ];
    const tsHace = h => new Date(Date.now() - h * 3600e3).toISOString();
    // Aviso "¿Cómo viene?" (modo práctica): Ferreyra (venció hace 3 días), Funes (vence hoy) y Luna (otro profe) están sin responder;
    // Soria la pidió el profe como vacaciones (le queda a recepción) y Peralta ya dijo cuándo renueva (silenciado, se ve en su ficha)
    profe_planilla.push(plFila(61, 'Soria Natalia', { vence: enDias(-2), mov_mes: 'no_renovo', meses: mesesPl(...ren(9), 'RENUEVA', '') }),
      plFila(62, 'Peralta Hugo', { vence: enDias(-1), mov_mes: 'no_renovo', meses: mesesPl(...ren(9), 'RENUEVA', '') }));
    const aviso_condicion = [
      { id: 'ac-demo-1', socio_id: 'PL61', sede: 'bolson', profe_dni: B, vence: enDias(-2), respuesta: 'vacaciones_pedida', hasta: enDias(14), nota: '', dni: B, nombre: 'Profe Mañana (práctica)', ts: tsHace(3) },
      { id: 'ac-demo-2', socio_id: 'PL62', sede: 'bolson', profe_dni: B, vence: enDias(-1), respuesta: 'renueva', hasta: enDias(3), nota: '', dni: '11111111', nombre: 'Rocío (práctica)', ts: tsHace(2) },
    ];
    const profe_planilla_edit = [
      { socio_id: 'PL8', campo: 'condicion', valor: 'VACACIONES', hasta: enDias(12), vence_al_editar: enDias(-12), ts: tsHace(80), dni: B },
      { socio_id: 'PL9', campo: 'condicion', valor: 'DERIVADO', hasta: '', vence_al_editar: enDias(-150), ts: tsHace(400), dni: 'planilla' },
    ];
    const registroPl = [
      { id_marca: 'pl-m1', ts: tsHace(30), tarea_id: 'demo-pl-1', fecha_tarea: enDias(-1), sede: 'bolson', socio_id: 'PL6', socio_nombre: 'Ferreyra Daniela', tipo: 'Vence el plan', dni: T, canal: 'MP', resultado: 'NOTIFICADO', fecha_resultado: '', detalle: 'Le recordé el vencimiento', segundos: '40', adelantada: '' },
      { id_marca: 'pl-m2', ts: tsHace(200), tarea_id: 'demo-pl-2', fecha_tarea: enDias(-8), sede: 'bolson', socio_id: 'PL6', socio_nombre: 'Ferreyra Daniela', tipo: 'Vence el plan', dni: R, canal: 'LL', resultado: 'NO RESPONDE', fecha_resultado: '', detalle: '', segundos: '60', adelantada: '' },
      { id_marca: 'pl-m3', ts: tsHace(1), tarea_id: 'demo-pl-3', fecha_tarea: hoy, sede: 'bolson', socio_id: 'PL4', socio_nombre: 'Domínguez Paula', tipo: 'Vence el plan', dni: R, canal: 'AU', resultado: 'PAGA', fecha_resultado: enDias(2), detalle: 'Paga el jueves cuando viene', segundos: '35', adelantada: '' },
    ];
    const mas = n => { const d = new Date(hoy + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const ag = (n, hora, tipo, socio) => ({ id: 'ag-demo' + n + hora, tipo, sede: 'puelo', fecha: mas(n), hora, profe: 'Profe Puelo (práctica)', profe_dni: '55555558', socio_id: String(900 + n), socio_nombre: socio, estado: 'agendado', nota: '', creado_por: 'demo', creado: '', actualizado: '', google_estado: '', google_evento: '', google_calendario: '', google_intentos: '', google_error: '' });
    const agenda = [ag(0, '09:00', 'ingreso', 'Ana Ejemplo'), ag(0, '10:00', 'reevaluacion', 'Beto Prueba'), ag(0, '12:00', 'reevaluacion', 'Caro Demo'), ag(1, '08:00', 'ingreso', 'Dani Muestra'), ag(2, '11:00', 'reevaluacion', 'Eva Práctica')];
    // Entrenamiento: atletas inventados (nada de esto es un socio real)
    const entr_atletas = [
      { id: 'at-demo1', nombre: 'Atleta de práctica Uno', fnac: '1985-03-14', sexo: 'Masculino', peso: '78', altura: '176', dep: 'Running', nivel: 'Intermedio', email: '', lesiones: 'Esguince de tobillo (2024)', vam_t: '', vam_k: '', ftp: '', obj: '10K',
        notas: '', tests: '[]', metricas: JSON.stringify([{ semana: 'S1', lun: '5', mar: '', mie: '6', jue: '', vie: '5', sab: '', dom: '10', fc: '52' }, { semana: 'S2', lun: '6', mar: '', mie: '6', jue: '', vie: '6', sab: '', dom: '12', fc: '51' }, { semana: 'S3', lun: '6', mar: '', mie: '7', jue: '', vie: '6', sab: '', dom: '14', fc: '51' }]),
        creado: hoy + 'T12:00:00.000Z', creado_dni: '55555555', creado_nombre: 'Profe Mañana (práctica)', actualizado: hoy + 'T12:00:00.000Z', actualizado_dni: '55555555', actualizado_nombre: 'Profe Mañana (práctica)', n_planes: '0', ultimo_plan: '', borrado: '' },
      { id: 'at-demo2', nombre: 'Atleta de práctica Dos', fnac: '1995-07-02', sexo: 'Femenino', peso: '60', altura: '165', dep: 'Pádel', nivel: 'Principiante', email: '', lesiones: '', vam_t: '', vam_k: '', ftp: '', obj: 'Iniciarse en el deporte',
        notas: '', tests: '[]', metricas: '[]', creado: hoy + 'T12:00:00.000Z', creado_dni: '55555556', creado_nombre: 'Profe Tarde (práctica)', actualizado: hoy + 'T12:00:00.000Z', actualizado_dni: '55555556', actualizado_nombre: 'Profe Tarde (práctica)', n_planes: '1', ultimo_plan: hoy, borrado: '' },
    ];
    // Una plantilla del equipo de ejemplo (en la realidad la marca un profe desde un plan guardado)
    const entr_planes = [{ id: 'pl-demo1', atleta_id: 'at-demo2', fecha: hoy, dep: 'Caminata / Trekking', obj: 'Bajar de peso', nivel: 'Principiante',
      txt: "# BASES\nEC | 5' de caminata suave | movilidad de tobillos y cadera\nAF | 5' caminando | estirar suave\nOJO | si algo duele, se corta ahí\n\n# SEMANA 1 | 2 h 30 | arrancamos\nDIA | A | 30' | Caminata\nPR | 30' | caminata a paso cómodo, que puedas hablar\nDIA | B | 30' | Caminata\nPR | 30' | caminata un poco más rápida\nDIA | C | 40' | Caminata larga\nPR | 40' | caminata cómoda por un lugar lindo\n\n# SEMANA 2 | 3 h | sumamos\nDIA | A | 35' | Caminata\nPR | 35' | caminata a paso cómodo\nDIA | B | 35' | Caminata\nPR | 35' | caminata un poco más rápida\nDIA | C | 50' | Caminata larga\nPR | 50' | caminata cómoda",
      por_dni: '55555556', por_nombre: 'Profe Tarde (práctica)', ts: hoy + 'T12:00:00.000Z', borrado: '', plantilla: 'Caminata para arrancar (ejemplo)', plantilla_por: 'Profe Tarde (práctica)', origen: '' }];
    // Socios de MOVE inventados (en la realidad los sube la PC desde la API de MOVE)
    const socios_move = [
      { socio_id: '9001', sede: 'bolson', nombre: 'Socio de práctica Ana Gómez', fnac: '1990-06-21', sexo: 'F', peso: '62', altura: '1,66', objetivo: 'Correr su primera carrera de 5 km', nivel: 'Principiante', lesiones: '', email: '', datos: '', actualizado: hoy + 'T09:00:00.000Z' },
      { socio_id: '9002', sede: 'bolson', nombre: 'Socio de práctica Luis Pérez', fnac: '14/03/1978', sexo: 'Masculino', peso: '84,5', altura: '178', objetivo: 'Bajar de peso y mejorar la salud cardiovascular', nivel: 'B', lesiones: 'Dolor lumbar recurrente', email: '', datos: '', actualizado: hoy + 'T09:00:00.000Z' },
      { socio_id: '9003', sede: 'puelo', nombre: 'Socio de práctica María José Díaz', fnac: '', sexo: '', peso: '', altura: '', objetivo: '', nivel: '', lesiones: '', email: '', datos: '', actualizado: hoy + 'T09:00:00.000Z' },
      { socio_id: '9004', sede: 'bolson', nombre: 'Socio de práctica Tomás Ruiz', fnac: '1985-11-02', sexo: 'M', peso: '75', altura: '180', objetivo: 'Preparar una media maratón en abril', nivel: '3', lesiones: 'Esguince de tobillo derecho (2024)', email: '', datos: '', actualizado: hoy + 'T09:00:00.000Z' },
    ];
    // Candidatos inventados para ver la pantalla de Talentos (15/12/2026). Sin archivos: en la práctica no se sube nada a Cloudinary.
    const talentos = [
      { id: 'tal-demo1', ts: hoy + 'T10:00:00.000Z', fecha: hoy, nombre: 'Ana Gómez (práctica)', sede: 'bolson', localidad: 'El Bolsón',
        especialidad: 'Kinesiólogo', titulo: 'Lic. en Kinesiología y Fisiatría', email: 'ana@ejemplo.com', telefono: '2944 123456',
        matricula: '', matricula_prov: '', matricula_vence: '', disponible: 'inmediata', pretension: '', origen: 'Se acercó al mostrador',
        etapa: 'nuevo', etapa_ts: hoy + 'T10:00:00.000Z', descarte: '', cv_url: '', video_url: '',
        cv_texto: 'Licenciada en Kinesiología y Fisiatría, Universidad Nacional de Río Negro, 2019. Tres años en consultorio de rehabilitación deportiva. Experiencia en lesiones de rodilla y hombro. Curso de punción seca, 2022. Disponibilidad inmediata.',
        analisis: '', entrevista: '', puntaje: '', notas: '', referencias: '', alta_dni: R, alta_nombre: 'Rocío (práctica)',
        actualizado: hoy + 'T10:00:00.000Z', act_dni: R, act_nombre: 'Rocío (práctica)', borrado: '' },
      { id: 'tal-demo2', ts: diaHabilAntes(hoy, 3) + 'T16:00:00.000Z', fecha: diaHabilAntes(hoy, 3), nombre: 'Luis Pérez (práctica)', sede: 'cualquiera', localidad: 'Lago Puelo',
        especialidad: 'Entrenador', titulo: 'Profesor de Educación Física', email: '', telefono: '2944 987654',
        matricula: '', matricula_prov: '', matricula_vence: '', disponible: '15 dias', pretension: '', origen: 'Instagram',
        etapa: 'entrevista', etapa_ts: diaHabilAntes(hoy, 1) + 'T16:00:00.000Z', descarte: '', cv_url: '', video_url: '',
        cv_texto: 'Profesor de Educación Física. Cinco años dando clases de funcional y entrenamiento de fuerza. Trabajó con adultos mayores.',
        analisis: '', entrevista: JSON.stringify({ respuestas: { tecnica: 4, practica: 4, trato: 5, equipo: 3 }, nota: 'Muy buen trato. Falta ver cómo progresa cargas.', perfil: 'Entrenador' }),
        puntaje: '82', notas: '', referencias: '', alta_dni: T, alta_nombre: 'Tomás (práctica)',
        actualizado: diaHabilAntes(hoy, 1) + 'T16:00:00.000Z', act_dni: C, act_nombre: 'Responsable de sede (práctica)', borrado: '' },
    ];
    return { talentos, socio_servicio: [{ socio_id: 'D1', servicio: 'libre' }, { socio_id: 'D3', servicio: 'clases' }], socios_move, entr_atletas, entr_planes, agenda, liquidacion: liqDemo.liquidacion, liq_qr: liqDemo.liq_qr, liqpro, liqpro_mov, liqpro_sesiones, coberturas: [], uso_config: ['55555555', '55555556', '55555557'].map(dni => ({ dni, registra: 'true' })), profe_liq, profe_ausencias, profe_estado, profe_horarios, profe_sabados, profe_feriados, profe_tareas, profe_reeval, profe_revision, profe_auditoria, profe_puntajes, profe_coord, proximas: proximasDemo().concat(proximasProfe), fichajes: [fichajeDemo('FI1', 'Profe Sol', '', '08:00'), fichajeDemo('FI2', 'Rocío (práctica)', R, '08:00')], fichajes_control: [{ ts: new Date().toISOString() }], reservas_qr: reservasDemo(hoy), ventas, ventas_largas, stock: [{ ts: new Date().toISOString(), fecha: hoy, sede: 'bolson', dni: R, nombre: 'Rocío (práctica)', producto: 'Proteína ENA 930 g', cantidad: '5' }], beneficios: [{ id: 'B-aviso', ts: new Date().toISOString(), tipo: 'referido', sede: 'bolson', socio_nombre: 'Elena Prueba', nuevo_socio: 'Nora Ejemplo', detalle: '', registra_dni: R, estado: 'aprobada', decide_dni: '', comentario: '', decidido_en: new Date().toISOString() }, { id: 'B-demo', ts: new Date().toISOString(), tipo: 'referido', sede: 'bolson', socio_nombre: 'Marta Quiroga', nuevo_socio: 'Juan Paz', detalle: '', registra_dni: R, estado: 'pendiente', decide_dni: '', comentario: '', decidido_en: '' }, { id: 'B-const1', ts: new Date().toISOString(), tipo: 'constancia', sede: 'bolson', socio_nombre: 'Laura Giménez', nuevo_socio: '', detalle: '16 días con QR en 4 semanas', registra_dni: '', estado: 'aprobada', decide_dni: '', comentario: '', decidido_en: new Date().toISOString(), combo: 'relax', consumo: JSON.stringify([{ item: 'cafe', ts: new Date().toISOString(), dni: R, nombre: 'Rocío (práctica)' }]) }, { id: 'B-const2', ts: new Date().toISOString(), tipo: 'constancia', sede: 'bolson', socio_nombre: 'Pablo Duarte', nuevo_socio: '', detalle: '13 días con QR en 4 semanas', registra_dni: '', estado: 'aprobada', decide_dni: '', comentario: '', decidido_en: new Date().toISOString() }, { id: 'B-demo2', ts: new Date().toISOString(), tipo: 'constancia', sede: 'puelo', socio_nombre: 'Rosa Medina', nuevo_socio: '', detalle: '14 días con QR en 4 semanas', registra_dni: '', estado: 'pendiente', decide_dni: '', comentario: '', decidido_en: '' }], uso: [{ ts: hoy + 'T12:00:00.000Z', dni: '55555555', fecha: hoy, activos: rango(482, 95) + ',' + rango(700, 20), quieta: rango(577, 90), otra: '' }, { ts: hoy + 'T12:00:00.000Z', dni: '55555556', fecha: hoy, activos: rango(905, 15), quieta: rango(920, 40), otra: rango(960, 20) }, { ts: hoy + 'T12:00:00.000Z', dni: R, fecha: hoy, activos: rango(480, 50) + ',' + rango(600, 70), quieta: rango(530, 30), otra: rango(560, 25) }], ocupacion: ocupacionDemo(), usuarios, tareas, espera, espera_hist, espera_ofertas: [], espera_benef: [], espera_config: [], socio_pendientes, registro: registroPl, profe_planilla, profe_planilla_edit, aviso_condicion, garantia, rendimiento, actividad: [{ id: 'AC-d1', ts: new Date(Date.now() - 3 * 864e5).toISOString(), dni: R, sede: 'bolson', tipo: 'consulta', nombre: 'Marta Quiroga', categoria: '', canal: 'WhatsApp', origen: 'Instagram', interes: 'alto', detalle: 'Quiere probar funcional' }, { id: 'AC-d2', ts: new Date(Date.now() - 6 * 864e5).toISOString(), dni: T, sede: 'bolson', tipo: 'consulta', nombre: 'Juan Paz', categoria: '', canal: 'Mostrador', origen: '', interes: 'medio', detalle: '' }, { id: 'AC-d3', ts: new Date(Date.now() - 864e5).toISOString(), dni: R, sede: 'bolson', tipo: 'consulta', nombre: 'Lucía Fernández', categoria: '', canal: 'Instagram', origen: '', interes: 'exploratorio', detalle: 'Pregunta por precios' }], consulta_estado: [{ id: 'AC-d1', estado: 'visita', proximo_fecha: hoy, proximo_paso: 'Confirmar la clase de prueba del sábado', nota: '', dni: R, sede: 'bolson', actualizado: new Date().toISOString() }, { id: 'AC-d2', estado: 'prueba', proximo_fecha: '', proximo_paso: '', nota: 'Le gustó, evalúa el plan de 3 meses', dni: T, sede: 'bolson', actualizado: new Date().toISOString() }], pases: [{ id: 'P-d1', fecha: hoy, sede: 'bolson', dni: T, nombre: 'Tomás (práctica)', turno: 'tarde', pendientes: 'Llamar a Marta por la clase de prueba\nControlar el stock de proteína', esperando: 'Juan Paz espera el precio del plan de 3 meses', novedades: 'La caja cerró justa. El aire de la sala 2 hace ruido.', ts: new Date().toISOString(), leidos: '' }], objetivos: [], cierres: [
      { fecha: hoy, ts: hoy + 'T17:30:00.000Z', dni: T, nombre: 'Tomás (práctica)', sede: 'bolson', animo: '5', respuestas: '{}', comentario: '', hechas: '18', pendientes: '0', mensajes: '9', consultas: '2', sala: '4', profes: '', equipo: '', socios: '', pregunta: '😊 ¿Algún socio te alegró el día? Contanos.', lo_mejor: 'Un socio me contó que volvió a correr sin dolor.' },
      { fecha: hoy, ts: hoy + 'T13:30:00.000Z', dni: C, nombre: 'Responsable de sede (práctica)', sede: 'bolson', animo: '3', respuestas: '{}', comentario: 'A la tarde se llenó la sala de golpe.', hechas: '12', pendientes: '4', mensajes: '6', consultas: '1', sala: '2', profes: '', equipo: '', socios: '', pregunta: '', lo_mejor: '' },
    ] };
  }

  // En la práctica no se llama a ninguna IA: se arma un plan de juguete con el mismo formato que pide el generador, para ver cómo queda
  function iaDeJuguete(url, o) {
    if (/\/models$/.test(url)) return { status: 200, cuerpo: JSON.stringify({ data: [{ id: 'llama-3.3-70b-versatile' }] }) };
    const texto = (JSON.parse(o.body || '{}').messages || []).map(m => m.content).join('\n');
    // La lectura de un CV (Talentos) pide un JSON con otra forma: se contesta de juguete para ver cómo queda la ficha
    if (texto.indexOf('"formacion"') >= 0) {
      return { status: 200, cuerpo: JSON.stringify({ choices: [{ message: { content: JSON.stringify({
        perfil: 'Profesional con formación de grado y experiencia en rehabilitación deportiva. Esto es una lectura de práctica: la IA de verdad arma este resumen con el texto del CV.',
        experiencia: [{ cargo: 'Kinesióloga', empresa: 'Consultorio de práctica', fecha: '2019 - 2022', descripcion: 'Rehabilitación de lesiones deportivas' }],
        formacion: [{ titulo: 'Lic. en Kinesiología y Fisiatría', institucion: 'Universidad Nacional de Río Negro', fecha: '2019' }],
        habilidades: ['Rehabilitación deportiva', 'Punción seca', 'Evaluación funcional'],
        titulo: 'Lic. en Kinesiología y Fisiatría', email: '', telefono: '', localidad: '', matricula: '',
      }) }, finish_reason: 'stop' }] }) };
    }
    let desde = 1, hasta = 4;
    const r = /semanas (\d+) a (\d+)/.exec(texto);
    if (r) { desde = +r[1]; hasta = +r[2]; } else { const t = /(\d+) semanas/.exec(texto); if (t) hasta = Math.min(+t[1], 24); }
    const etiquetas = ['arrancamos', 'sumamos un poco', 'la más fuerte del mes', 'aflojamos para asimilar'];
    let out = desde === 1 ? "# BASES\nEC | 10' de trote suave | movilidad de cadera | 3 progresivos de 20 segundos\nAF | 5' caminando | estirar suave\nOJO | si algo molesta, cortá ahí\n\n" : '';
    for (let n = desde; n <= hasta; n++) {
      out += `# SEMANA ${n} | 1 h 30 | ${etiquetas[(n - 1) % 4]}\nDIA | A | 30' | Continuo uniforme\nEC | 8' | el de siempre\nPR | 17' | trote suave de poder hablar\nALT | si el cuerpo no da, 14' y lo cerrás caminando\nAF | 5' | el de siempre\n`;
      out += `DIA | B | 40' | Fraccionado\nEC | 10' | el de siempre\nPR | 25' | 5 x 3' algo duro · 2' de trote entre cada una\nNOTA | la última tiene que salir como la primera\nAF | 5' | el de siempre\n`;
      out += `DIA | C | 20' | Fondo\nEC | 5' | el de siempre\nPR | 12' | trote cómodo y parejo\nAF | 3' | el de siempre\n\n`;
    }
    return { status: 200, cuerpo: JSON.stringify({ choices: [{ message: { content: out.trim() }, finish_reason: 'stop' }] }) };
  }

  // Ocho meses de vencimientos inventados para el panel de Dirección
  function vencimientosDemo(hoy) {
    const N = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elena', 'Franco', 'Gala', 'Hugo', 'Inés', 'Julián'], A = ['Prueba', 'Ejemplo', 'Muestra', 'Ensayo', 'Práctica', 'Ficticio', 'Demo'];
    const filas = [];
    for (let s = 0; s < 420; s++) {
      const sede = ['bolson', 'puelo', 'bariloche'][s % 3];
      let vencio = raiz.sumarDias(hoy, -240 + (s * 17) % 210);
      for (let k = 0; vencio <= hoy; k++) {
        const azar = parseInt(hashJuguete(s + '-' + k).slice(-6), 16) % 100;      // el final del hash: el principio se repite entre parecidos
        const tarda = azar < 68 ? azar % 6 : azar < 83 ? 6 + azar % 20 : azar < 86 ? 34 : -1;
        const pago = tarda < 0 ? '' : raiz.sumarDias(vencio, tarda);
        filas.push({ socio_id: 'dir' + s, nombre: N[s % 10] + ' ' + A[s % 7] + ' ' + (s + 1), sede: sede, profe: ['Profe A', 'Profe B'][s % 2] + ' (práctica)', vencio: vencio, pago: pago > hoy ? '' : pago, pausa: azar > 79 && azar < 90 ? '1' : '', visita: '' });
        if (!pago || pago > hoy) break;
        vencio = raiz.sumarDias(tarda > 5 ? pago : vencio, 30);
      }
    }
    return filas;
  }

  function crearFetchDemo() {
    const hojas = semilla();
    const copia = x => JSON.parse(JSON.stringify(x));
    const deps = {
      repo: {
        leer: h => copia(hojas[h] || []),
        escribir: (h, filas) => { hojas[h] = copia(filas); },
        agregar: (h, fila) => { (hojas[h] = hojas[h] || []).push(copia(fila)); },
        actualizar: (h, indice, fila) => { hojas[h][indice] = copia(fila); },
        buscar: (h, c, v) => (hojas[h] || []).map((f, i) => ({ indice: i, fila: copia(f) })).filter(x => x.fila[c] === v),
      },
      ahora: () => Date.now(),
      hoy: hoyIso,
      sha256: hashJuguete,
      hmac: (s, k) => hashJuguete(k + '|' + s),
      aleatorio: n => { let s = ''; while (s.length < 2 * n) s += Math.random().toString(16).slice(2); return s.slice(0, 2 * n); },
      props: { CLAVE_CARGA: '', SECRETO_TOKEN: 'demo', PIMIENTA: PIMIENTA, GROQ_KEY: 'demo', DIRECCION_DNI: '44444444' },
      http: iaDeJuguete,
      // Drive de mentira para los documentos de Talentos: queda en memoria y se pierde al recargar, como todo lo de la práctica
      archivos: (() => {
        const guardados = {}; let n = 0;
        return {
          guardar: (nombre, mime, base64) => { const id = 'DEMO' + String(++n).padStart(8, '0') + 'abc'; guardados[id] = { mime, base64 }; return id; },
          leer: id => { if (!guardados[id]) throw new Error('No existe'); return { mime: guardados[id].mime, base64: guardados[id].base64 }; },
          borrar: id => { delete guardados[id]; },
        };
      })(),
      archivosChat: (() => {
        const guardados = {}; let n = 0;
        return {
          guardar: (nombre, mime, base64) => { const id = 'CAPTURA' + (++n); guardados[id] = { mime, base64 }; return id; },
          leer: id => { if (!guardados[id]) throw new Error('No existe'); return guardados[id]; },
          borrar: id => { delete guardados[id]; },
        };
      })(),
      avisoDesde: '2000-01-01',   // en la práctica el aviso se ve desde hoy, no desde el 30/11

    };
    deps.guardarPropiedad = (k, v) => { if (v) deps.props[k] = v; else delete deps.props[k]; };   // en la práctica la «clave» vive solo en memoria
    raiz.cargarDireccion({ clave: 'demo', filas: vencimientosDemo(hoyIso()) }, Object.assign({}, deps, { props: Object.assign({}, deps.props, { CLAVE_CARGA: 'demo' }) }));
    return async (url, opciones) => {
      await new Promise(r => setTimeout(r, 150));
      const r = raiz.manejar(JSON.parse(opciones.body), deps);
      return { json: async () => r };
    };
  }

  raiz.PulsoDemo = { crearFetchDemo, USUARIOS, PIN };
})(window);
