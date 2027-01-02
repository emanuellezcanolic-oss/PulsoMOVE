// PulsoMOVE · lo único que toca Google: la planilla privada, las Propiedades del script y doPost.

const COLUMNAS = {
  usuarios: ['dni', 'nombre', 'sede', 'turno', 'roles', 'pin_hash', 'sal', 'debe_cambiar_pin', 'intentos', 'bloqueado_hasta', 'activo', 'hora_inicio', 'hora_fin'],
  tareas: ['id', 'fecha', 'sede', 'socio_id', 'socio_nombre', 'profe', 'tipo', 'prioridad', 'situacion', 'accion',
           'ultima_anotacion', 'asignado_dni', 'pendiente_desde', 'estado', 'hecha_en', 'intro', 'pasada', 'telefono', 'cubre'],
  registro: ['id_marca', 'ts', 'tarea_id', 'fecha_tarea', 'sede', 'socio_id', 'socio_nombre', 'tipo', 'dni', 'canal',
             'resultado', 'fecha_resultado', 'detalle', 'segundos', 'adelantada'],
  actividad: ['id', 'ts', 'dni', 'sede', 'tipo', 'nombre', 'categoria', 'canal', 'origen', 'interes', 'detalle', 'telefono'],
  rendimiento: ['mes', 'dni', 'datos', 'actualizado'],
  uso: ['ts', 'dni', 'fecha', 'activos', 'quieta', 'otra'],
  uso_config: ['dni', 'registra', 'en', 'por_dni'],
  stock: ['ts', 'fecha', 'sede', 'dni', 'nombre', 'producto', 'cantidad'],
  ventas: ['fecha', 'sede', 'dni', 'nombre', 'planes', 'planes_monto', 'nuevos', 'renovaciones', 'largos', 'mostrador', 'mostrador_monto', 'efectivo', 'transferencia', 'mercadopago', 'otros_medios', 'productos', 'sin_clasificar'],
  ventas_largas: ['id', 'fecha', 'sede', 'dni_cobro', 'nombre_cobro', 'socio_id', 'socio_nombre', 'plan', 'tipo', 'largo', 'sugerido_dni', 'estado', 'pide_dni', 'responde_dni', 'hacia_dni', 'dni_vendio', 'ts_pedido', 'ts_decidido', 'decide_dni'],
  // Seguimiento de consultas (Seguimiento.js): el estado y el próximo paso de cada consulta registrada en `actividad`
  consulta_estado: ['id', 'estado', 'proximo_fecha', 'proximo_paso', 'nota', 'dni', 'sede', 'actualizado'],
  // Pase de turno: lo que deja quien termina para quien sigue (leidos: dni separados por coma)
  pases: ['id', 'fecha', 'sede', 'dni', 'nombre', 'turno', 'pendientes', 'esperando', 'novedades', 'ts', 'leidos'],
  coberturas: ['id', 'fecha', 'titular_dni', 'cubre_dni', 'horas', 'descuenta', 'motivo', 'nota', 'creado_por', 'actualizado'],
  beneficios: ['id', 'ts', 'tipo', 'sede', 'socio_nombre', 'nuevo_socio', 'detalle', 'registra_dni', 'estado', 'decide_dni', 'comentario', 'decidido_en', 'avisado_dni', 'avisado_en', 'combo', 'consumo'],
  objetivos: ['dni', 'clave', 'valor'],
  // Liquidación (Liquidacion.js): dni + mes → datos en JSON. dni '*' es la configuración del mes; mes 'horas' son las horas por día de la persona
  liquidacion: ['dni', 'mes', 'datos', 'actualizado'],
  // Ingreso por QR de cada día de recepción: primera entrada y última salida (lo carga la PC)
  liq_qr: ['dni', 'fecha', 'entrada', 'salida', 'n', 'actualizado'],
  // Mapa de calor de reservas: tipo 'patron' (clave = día de la semana 0-6) o 'mes' (clave = AAAA-MM)
  ocupacion: ['sede', 'tipo', 'clave', 'dia', 'hora', 'dias', 'clases', 'cupo', 'reservas', 'asistieron', 'ausentes', 'ocupacion', 'sin_cupo', 'actualizado'],
  // Reservas de los próximos días: tipo 'franja' (una clase, con los nombres de los anotados) o
  // 'sin_reserva' (alguien que suele venir y todavía no reservó). Del socio va el nombre y nada más.
  proximas: ['sede', 'tipo', 'fecha', 'hora', 'clase', 'profe', 'horario_id', 'cupo', 'reservas', 'nombres', 'actualizado'],
  profes: ['fecha', 'sede', 'profe_id', 'profe', 'clase', 'qr', 'estado'],
  fichajes: ['id', 'fecha', 'sede', 'persona_id', 'persona', 'dni', 'momento', 'hora', 'estado', 'desde_ts', 'cerrada_ts', 'recordado_ts', 'recordado_dni', 'no_viene_ts', 'no_viene_dni'],
  fichajes_control: ['ts'],
  avisos: ['dni', 'clave', 'ts', 'nombre'],
  reservas_qr: ['id', 'fecha', 'sede', 'socio_id', 'socio', 'clase', 'profe', 'hora', 'fin', 'estado', 'desde_ts', 'cerrada_ts', 'recordado_ts', 'recordado_dni', 'resuelta_ts', 'resuelta_dni', 'resultado', 'detalle'],
  servidor: ['ts', 'evento', 'accion', 'dueno', 'ms'],
  // Entrenamiento (Entrenamiento.js, 07/12/2026): atletas y sus planes. tests y metricas van como JSON; borrado '1' = ocultado, no perdido
  entr_atletas: ['id', 'nombre', 'fnac', 'sexo', 'peso', 'altura', 'dep', 'nivel', 'email', 'lesiones', 'vam_t', 'vam_k', 'ftp', 'obj', 'notas', 'tests', 'metricas',
                 'creado', 'creado_dni', 'creado_nombre', 'actualizado', 'actualizado_dni', 'actualizado_nombre', 'n_planes', 'ultimo_plan', 'borrado', 'move_id'],
  // Lo que MOVE sabe de cada socio, para armar la ficha sin volver a escribirla (lo sube la PC con cargar_socios_move; reemplaza la hoja entera).
  // Todo es texto como viene de MOVE: se ordena al traerlo a Entrenamiento. `datos` guarda cualquier otro dato útil como JSON.
  socios_move: ['socio_id', 'sede', 'nombre', 'fnac', 'sexo', 'peso', 'altura', 'objetivo', 'nivel', 'lesiones', 'email', 'datos', 'actualizado'],
  // plantilla: nombre con el que un plan se comparte con el equipo para reutilizarlo con otros socios sin gastar IA ('' = no es plantilla). origen: de qué plantilla salió.
  entr_planes: ['id', 'atleta_id', 'fecha', 'dep', 'obj', 'nivel', 'txt', 'por_dni', 'por_nombre', 'ts', 'borrado', 'plantilla', 'plantilla_por', 'origen', 'enviado_ts', 'enviado_dni', 'enviado_nombre'],   // enviado_*: quién le mandó el plan al socio por WhatsApp
  cierres: ['fecha', 'ts', 'dni', 'nombre', 'sede', 'animo', 'respuestas', 'comentario', 'hechas', 'pendientes', 'mensajes', 'consultas', 'sala', 'profes', 'lo_mejor', 'equipo', 'socios', 'pregunta'],
  // PulsoMOVE Profes: planes a renovar por profe. No confundir con `profes`, que es la llegada por QR
  profe_tareas: ['id', 'fecha', 'sede', 'profe', 'profe_dni', 'socio_id', 'socio_nombre', 'tipo', 'accion', 'vence', 'alta', 'estado', 'hecha_en', 'hecha_dni', 'nota', 'cargada', 'cerrada_en', 'vino_vencido', 'vino_plan', 'creado', 'vuelve'],
  // Socios activos de cada profe con su última evaluación y los horarios en que suelen venir (pulso_profes.py)
  profe_reeval: ['id', 'sede', 'profe', 'profe_dni', 'socio_id', 'socio_nombre', 'ultima_eval', 'dias', 'habitos', 'cargada', 'sin_objetivo'],
  // "Ya la reevalué": el profe dice qué día la hizo y se coteja con MOVE (Emanuel, 21/12/2026)
  reeval_hechas: ['id', 'sede', 'socio_id', 'socio_nombre', 'profe_dni', 'profe', 'fecha', 'creada'],
  // Reevaluaciones pospuestas por el profe (impasse, lesión, vacaciones...): hasta qué fecha y por qué (Emanuel, 02/12/2026)
  reeval_pospuestas: ['id', 'sede', 'socio_id', 'socio_nombre', 'profe_dni', 'profe', 'motivo', 'hasta', 'creada', 'nota'],
  // Revisión del plan renovado contra el anterior: % customizado, saltos de escalón, RPE y la respuesta del profe
  profe_revision: ['id', 'fecha', 'sede', 'profe', 'profe_dni', 'socio_id', 'socio_nombre', 'pct', 'banda', 'saltos', 'rpe', 'respuesta', 'respondida_en', 'nota', 'minutos', 'dias_plan'],
  // Auditoría de planes (F2.18): hallazgos como tareas, y el puntaje de cada profe por día
  profe_auditoria: ['id', 'fecha', 'ultima', 'sede', 'profe', 'profe_dni', 'socio_id', 'socio_nombre', 'seccion', 'gravedad', 'texto', 'cuantos', 'estado', 'marcada_en', 'corregido_en', 'reaparecio', 'motivo', 'pospuesta'],
  // Tablero de coordinación: lo que calcula la PC por profe (vencidos y cuántas veces vino, customización, tiempo). Solo la última corrida
  // Horario de cada profe y kinesiólogo en cada sede (lo carga la PC; días 0=lunes … 6=domingo, '0-4' o '0,2,4')
  profe_horarios: ['profe', 'sede', 'dias', 'desde', 'hasta'],
  // A quién le toca cada sábado en cada sede (lo carga coordinación en la app; arrancó con las planillas)
  profe_sabados: ['fecha', 'sede', 'profe', 'profe_dni', 'nota', 'por_dni', 'en'],
  // Sábados feriados: si se trabaja o no (lo contesta coordinación)
  profe_feriados: ['fecha', 'nombre', 'se_trabaja', 'borrado', 'por_dni', 'en'],
  // Quiénes trabajan los sábados en cada sede (tildados por coordinación; profes separados por |)
  profe_rotacion: ['sede', 'profes', 'por_dni', 'en'],
  // Tareas del mes de los profes (las arma coordinación) y lo que marcó cada profe
  profe_tmes: ['mes', 'id', 'texto', 'pide_nota', 'orden', 'por_dni', 'en'],
  profe_tmes_hechas: ['mes', 'tarea_id', 'dni', 'hecha', 'nota', 'en'],
  // Comisión por renovaciones de cada profe por mes (la calcula la PC; solo la ve coordinación con rol admin)
  profe_liq: ['mes', 'profe', 'profe_dni', 'sede', 'datos', 'cargada'],
  // Vacaciones y licencias de los profes, con quién los cubre
  profe_ausencias: ['id', 'profe', 'profe_dni', 'desde', 'hasta', 'tipo', 'reemplazo', 'reemplazo_dni', 'nota', 'por_dni', 'en', 'cubren', 'pago'],
  // Estado del Gym: analíticas de MOVE por sede y por profe, mes a mes (JSON). Solo la última carga
  profe_estado: ['clave', 'tipo', 'nombre', 'sede', 'datos', 'cargada'],
  profe_coord: ['fecha', 'profe', 'profe_dni', 'sede', 'datos'],
  profe_puntajes: ['fecha', 'profe', 'profe_dni', 'socios', 'puntaje', 'gestion', 'diagnostico', 'metodologia', 'custom', 'rpe'],
  // Días en que el profe terminó todo lo del día, y cuánto tardó desde la primera marca
  profe_dias: ['dni', 'fecha', 'primera_ts', 'completado_ts', 'planes', 'minutos'],
  // Planilla de socios de cada profe (reemplaza la pestaña "Planilla 2026"). La arma la PC cada mañana y la reemplaza entera.
  // meses: JSON {"AAAA-MM": "RENUEVA" | "BAJA" | ...}. Sin plata.
  profe_planilla: ['socio_id', 'sede', 'profe_dni', 'profe_nombre', 'nombre', 'condicion_auto', 'vence', 'plan_meses', 'plan_tipo',
                   'plan_fecha', 'plan_proximo', 'plan_rutinas', 'plan_pct', 'plan_estado', 'ultima_eval', 'perfil', 'ultima_visita',
                   'contacto_fecha', 'contacto_quien', 'contacto_canal', 'contacto_resultado', 'contacto_nota', 'contactos_n',
                   'meses', 'mov_mes', 'observaciones', 'profe_move', 'origen', 'nombre_planilla', 'cargada'],
  // Lo que cambia la app sobre la planilla (condición a mano, observaciones, dueño). La PC la lee y no la pisa.
  profe_planilla_edit: ['socio_id', 'campo', 'valor', 'hasta', 'vence_al_editar', 'ts', 'dni', 'desde'],   // desde: solo VACACIONES (día en que empiezan)
  // Aviso "¿Cómo viene?" (Avisos.js): una fila por respuesta. vence = el vencimiento al que respondían; hasta = fecha de renovación o de vuelta.
  // respuesta: renueva | vacaciones | vacaciones_pedida (la pidió un profe) | no_vuelve | no_se. Se borran solas a los 180 días.
  // Socios que no usan el servicio del profe: solo clases o libres (lo sube la PC; reemplaza la hoja entera)
  socio_servicio: ['socio_id', 'servicio'],
  aviso_condicion: ['id', 'socio_id', 'sede', 'profe_dni', 'vence', 'respuesta', 'hasta', 'nota', 'dni', 'nombre', 'ts', 'kine'],
  // Propuestas de mejora (Mejoras.js, 03/12/2026): lo que el equipo cuenta que no funciona o que se puede mejorar. estado: nueva | vista | resuelta | no_se_hace.
  mejoras: ['id', 'ts', 'fecha', 'dni', 'nombre', 'sede', 'roles', 'tipo', 'donde', 'quien', 'texto', 'esperaba', 'equipo', 'version', 'estado', 'respuesta', 'resp_dni', 'resp_nombre', 'resp_ts'],
  // Talentos (Talentos.js, 15/12/2026): candidatos para trabajar en MOVE. etapa: nuevo | leido | entrevista | prueba | contratado | descartado.
  // El CV y el video viven en Cloudinary y acá queda la dirección; cv_texto es el texto del CV, de donde sale la lectura.
  // analisis y entrevista van como JSON. borrado '1' = ocultado, no perdido.
  talentos: ['id', 'ts', 'fecha', 'nombre', 'sede', 'localidad', 'especialidad', 'titulo', 'email', 'telefono',
             'matricula', 'matricula_prov', 'matricula_vence', 'disponible', 'pretension', 'origen',
             'etapa', 'etapa_ts', 'descarte', 'cv_url', 'video_url', 'cv_texto', 'analisis', 'entrevista', 'puntaje',
             'notas', 'referencias', 'alta_dni', 'alta_nombre', 'actualizado', 'act_dni', 'act_nombre', 'borrado',
             'cv_paginas'],   // cv_paginas: JSON con los links de las páginas del CV escaneado (Cloudinary). Va al final: las hojas se leen por posición
  // Aviso al dueño (Avisos.js, 24/11/2026): un profe anotó un Plan extra de un socio que figura como de otro. estado: pendiente | si | no.
  // tarea_id = el Plan extra en profe_tareas. Se borran solas a los 180 días.
  aviso_dueno: ['id', 'tarea_id', 'socio_id', 'socio_nombre', 'sede', 'hizo_dni', 'hizo_nombre', 'dueno_dni', 'dueno_nombre', 'estado', 'ts', 'respondida_ts', 'respondio_dni'],
  // Agenda de evaluaciones (Agenda.js): los turnos, y las horas que marca cada profe (origen 'profe') o bloquea coordinación ('coord')
  agenda: ['id', 'tipo', 'sede', 'fecha', 'hora', 'profe', 'profe_dni', 'socio_id', 'socio_nombre', 'estado', 'nota', 'creado_por', 'creado', 'actualizado',
           'google_estado', 'google_evento', 'google_calendario', 'google_intentos', 'google_error',   // AgendaGoogle.js: pendiente | ok | error | sin_calendario
           'telefono',       // obligatorio en las evaluaciones de ingreso (03/12/2026)
           'aviso', 'aviso_en', 'aviso_por',
           'ingreso', 'ingreso_en', 'ingreso_por', 'cafe'],   // el día del ingreso: «cargado» en MOVE y café ofrecido      // recordatorio 2 días antes por WhatsApp: '' | avisado | no_puede (03/12/2026)
  // Todos los socios de cada sede (de la API de MOVE, 03/12/2026): de acá sale la lista de las reevaluaciones. Sin DNI ni plata. La PC la reemplaza entera.
  socios_sede: ['socio_id', 'sede', 'nombre'],
  // Eventos de cobertura ya escritos en Google (AgendaGoogle.js)
  cobertura_google: ['clave', 'calendario', 'evento', 'fecha', 'titulo'],
  agenda_bloqueos: ['id', 'profe_dni', 'profe', 'sede', 'desde', 'hasta', 'nota', 'por_dni', 'en'],
  agenda_franjas: ['profe_dni', 'sede', 'dia', 'hora', 'tipo', 'origen', 'por_dni', 'en'],
  chat_conv: ['id', 'tipo', 'nombre', 'miembros', 'creada_por', 'creada', 'ultimo_ts'],
  chat_msg: ['id', 'conv_id', 'ts', 'dni', 'nombre', 'texto', 'ref', 'imagen'],   // imagen: id del archivo en Drive (capturas, 30/12/2026)
  chat_lect: ['conv_id', 'dni', 'ts'],
  chat_aviso: ['dni', 'sin_leer', 'ts'],
  // Pedidos de coordinación (Pedidos.js): tareas sueltas y listas con fecha de cierre. para_* separados por coma; los artículos y las marcas
  // llevan el cierre ("ciclo") al que pertenecen, así un pedido que se repite conserva el historial.
  pedidos: ['id', 'tipo', 'titulo', 'detalle', 'para_roles', 'para_sedes', 'para_dnis', 'de_dni', 'de_nombre', 'cierra', 'avisar_dias', 'repite', 'estado', 'creado', 'actualizado'],
  // Lista de precios (Precios.js): variantes = JSON [{n, v}]; precios_config guarda quién edita (clave 'editores', DNIs separados por coma)
  precios: ['id', 'sede', 'categoria', 'nombre', 'detalle', 'variantes', 'nota', 'actualizado', 'por_nombre'],
  precios_config: ['clave', 'valor'],
  pedidos_items: ['id', 'pedido_id', 'ciclo', 'sede', 'dni', 'nombre', 'texto', 'cantidad', 'ts'],
  pedidos_hechos: ['pedido_id', 'ciclo', 'dni', 'nombre', 'sede', 'nota', 'ts'],
  // Lista de espera (ListaEspera.js, 24/11/2026). Una fila por persona; el estado es un campo, no un color. pases: JSON [{lugares, ts, tipo, motivo}].
  espera: ['id', 'sede', 'sede_interes', 'fecha_alta', 'prioridad', 'nombre', 'celular', 'horario_texto', 'franjas', 'observaciones', 'estado', 'estado_ts', 'derivacion', 'evaluacion', 'interesado',
           'origen', 'referido_por', 'contacto_dni', 'consentimiento_fecha', 'consentimiento_canal', 'baja_pedida', 'intentos', 'recon_n', 'ultimo_contacto', 'proximo_contacto',
           'ultimo_mensaje_ts', 'ultima_respuesta', 'respondio_alguna_vez', 'lugar_ref', 'ofertas_perdidas', 'pases', 'fecha_ingreso', 'nota_pausa', 'cargada', 'creado_por'],
  espera_hist: ['id', 'persona_id', 'ts', 'dni', 'nombre', 'tipo', 'mensaje_clave', 'resultado', 'detalle', 'verif', 'verif_ts'],
  espera_ofertas: ['id', 'persona_id', 'sede', 'franja', 'ts', 'vence_ts', 'estado', 'dni', 'motivo'],
  espera_benef: ['id', 'persona_id', 'sede', 'ts', 'beneficio', 'estado', 'dni', 'nombre', 'canjeado_ts'],
  espera_config: ['clave', 'valor'],
  // Pendientes con socios (Pendientes.js, 25/11/2026): lo que un socio le pidió al profe. estado: pendiente | hecho | no_corresponde.
  socio_pendientes: ['id', 'sede', 'socio_id', 'socio_nombre', 'profe_dni', 'profe_nombre', 'que', 'limite', 'estado', 'motivo', 'creado_ts', 'creado_dni', 'creado_nombre',
                     'creado_rol', 'derivado_de_dni', 'derivado_de_nombre', 'resuelto_ts', 'resuelto_dni', 'resuelto_nombre',
                     'categoria', 'para', 'turno'],
  // Liquidación de profes y kinesiología (LiqProfes.js, 25/11/2026). tipo: config (dni '*': valores del mes) | persona (lo de cada profe en el mes) |
  // estado (dni '*': liquidada) | cierre (cuentas congeladas) | reclamo (id) | entreno (id = mes de plan marcado «sí entrenó», con historial). Los valores reales los carga admin; el repositorio no trae ninguno.
  liqpro: ['mes', 'dni', 'tipo', 'id', 'datos', 'actualizado'],
  // Movimientos de cada profe por período (pagos del 6 al 5): los calcula la PC. Sin plata.
  liqpro_mov: ['periodo', 'profe', 'profe_dni', 'sede', 'datos', 'cargada'],
  // Sesiones de kinesiología por paciente y día. estado: importada (de la planilla vieja, falta confirmar) | confirmada
  liqpro_sesiones: ['id', 'mes', 'fecha', 'kine_dni', 'paciente', 'tipo', 'nota', 'estado', 'por_dni', 'ts'],
  // Lo que Emanuel decidió que cada persona NO ve (panel de Equipo). ocultas: claves de pestañas separadas por coma
  permisos: ['dni', 'ocultas', 'actualizado', 'por_dni'],
  // Quién puede consultar en solo lectura (Lectura.js). version sube al quitarlo: lo anterior deja de servir
  lectura: ['dni', 'activa', 'version', 'actualizado', 'por_dni', 'todas'],
  // Tarjetas que no se supo a quién mandar (Puerta.js, 30/12/2026): fueron a la de por defecto y la PC le pregunta a Emanuel
  tarjeta_duda: ['id', 'ts', 'clase', 'sede', 'socio_nombre', 'dni'],
  // Panel de Dirección (Direccion.js, 31/12/2026): un vencimiento por fila, y los totales ya armados. Los sube la PC enteros
  direccion_venc: ['socio_id', 'nombre', 'sede', 'profe', 'vencio', 'pago', 'pausa', 'limite', 'aviso', 'visita', 'tipo', 'arrastre', 'previas', 'sinvenir', 'semanas', 'plan'],
  direccion: ['clave', 'datos', 'hoy'],
  garantia: ['id', 'ts', 'sede', 'socio_id', 'socio_nombre', 'profe', 'motivo', 'registra_dni', 'estado', 'decide_dni',
             'comentario', 'decidido_en'],
};
const ZONA = 'America/Argentina/Buenos_Aires';

function propiedades() {
  return PropertiesService.getScriptProperties();
}

function planilla() {
  return SpreadsheetApp.openById(propiedades().getProperty('ID_PLANILLA'));
}

// Repositorio sobre la planilla: filas como objetos, todo como texto.
// Velocidad (13/11/2026): dentro de un mismo pedido cada hoja se lee de Google una sola vez. Antes, la pestaña Profes
// de coordinación leía 91 veces (la misma hoja por cada profe) y tardaba 5 a 10 segundos. Lo leído se guarda como
// valores y cada leer() arma objetos nuevos, así nadie modifica sin querer lo que lee otro; escribir y agregar lo olvidan.
function repoHojas() {
  const libro = planilla();
  const hojas = {};
  const valores = {};
  const buscarHoja = nombre => (nombre in hojas ? hojas[nombre] : (hojas[nombre] = libro.getSheetByName(nombre)));
  const hoja = nombre => {
    if (!COLUMNAS[nombre]) throw new Error('Hoja desconocida: ' + nombre);
    let h = buscarHoja(nombre);
    if (!h) {   // hojas agregadas después de la instalación
      h = libro.insertSheet(nombre);
      // Una hoja nueva trae 26 columnas: si la nuestra tiene más, se agregan (si no, el rango queda fuera de la hoja y falla)
      if (h.getMaxColumns() < COLUMNAS[nombre].length) h.insertColumnsAfter(h.getMaxColumns(), COLUMNAS[nombre].length - h.getMaxColumns());
      h.getRange(1, 1, 1, COLUMNAS[nombre].length).setValues([COLUMNAS[nombre]]).setFontWeight('bold');
      h.getRange(1, 1, h.getMaxRows(), COLUMNAS[nombre].length).setNumberFormat('@');
      h.setFrozenRows(1);
      hojas[nombre] = h;
    } else if (h.getMaxColumns() < COLUMNAS[nombre].length) {   // quedó a medio crear (o la hoja creció)
      h.insertColumnsAfter(h.getMaxColumns(), COLUMNAS[nombre].length - h.getMaxColumns());
    }
    return h;
  };
  const leerValores = nombre => {
    if (nombre in valores) return valores[nombre];
    const h = buscarHoja(nombre);
    const n = h ? h.getLastRow() - 1 : 0;
    // Si la hoja todavía tiene menos columnas que las nuevas (antes de correr instalar), se lee lo que hay y lo demás queda vacío
    valores[nombre] = n < 1 ? [] : h.getRange(2, 1, n, Math.min(COLUMNAS[nombre].length, h.getMaxColumns())).getDisplayValues();
    return valores[nombre];
  };
  const letra = n => (n > 26 ? letra(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + (n - 1) % 26);
  const aFilas = (nombre, objetos) => objetos.map(o => COLUMNAS[nombre].map(c => (o[c] == null ? '' : String(o[c]))));
  return {
    // Trae varias hojas en un solo viaje a Google (31/12/2026): leerlas de a una era casi todo el tiempo de las pantallas
    // pesadas. Si no se puede, no pasa nada: leer() las pide de a una, como siempre. Solo para pedidos de lectura.
    precargar: function (nombres) {
      try {
        if (typeof Sheets === 'undefined') return;
        const hay = {};
        libro.getSheets().forEach(h => { hay[h.getName()] = h; });
        const piden = nombres.filter(n => COLUMNAS[n] && hay[n] && !(n in valores));
        if (!piden.length) return;
        const r = Sheets.Spreadsheets.Values.batchGet(propiedades().getProperty('ID_PLANILLA'),
          { ranges: piden.map(n => "'" + n + "'!A2:" + letra(Math.min(COLUMNAS[n].length, hay[n].getMaxColumns()))), valueRenderOption: 'FORMATTED_VALUE' });
        piden.forEach((n, i) => { valores[n] = (r.valueRanges[i].values || []).map(f => f.map(String)); });
      } catch (e) { /* se leen de a una */ }
    },
    // Las lecturas no esperan turno: no crean hojas, y lo que falta todavía se lee como vacío.
    leer: function (nombre) {
      if (!COLUMNAS[nombre]) throw new Error('Hoja desconocida: ' + nombre);
      const cols = COLUMNAS[nombre];
      return leerValores(nombre).map(fila => {
        const o = {};
        cols.forEach((c, i) => { o[c] = fila[i] == null ? '' : fila[i]; });
        return o;
      });
    },
    escribir: function (nombre, objetos) {
      delete valores[nombre];
      const h = hoja(nombre);
      const cols = COLUMNAS[nombre].length;
      const habia = h.getLastRow() - 1;
      h.getRange(1, 1, 1, cols).setValues([COLUMNAS[nombre]]);
      // Primero se pisa y recién después se borra lo que sobra: quien lee en ese momento nunca encuentra la hoja vacía.
      if (objetos.length) h.getRange(2, 1, objetos.length, cols).setNumberFormat('@').setValues(aFilas(nombre, objetos));
      if (habia > objetos.length) h.getRange(2 + objetos.length, 1, habia - objetos.length, cols).clearContent();
    },
    // Solo las filas cuya columna vale eso, sin leer la hoja entera: [{ indice, fila }]. Marcar una tarea leía ~7000 (17/12/2026).
    buscar: function (nombre, columna, valor) {
      const h = buscarHoja(nombre), cols = COLUMNAS[nombre], col = cols.indexOf(columna) + 1;
      const n = h ? h.getLastRow() - 1 : 0;
      if (n < 1 || !col || !valor) return [];
      return h.getRange(2, col, n, 1).createTextFinder(String(valor)).matchEntireCell(true).matchCase(true).findAll().map(r => {
        const v = h.getRange(r.getRow(), 1, 1, Math.min(cols.length, h.getMaxColumns())).getDisplayValues()[0];
        const o = {};
        cols.forEach((c, i) => { o[c] = v[i] == null ? '' : v[i]; });
        return { indice: r.getRow() - 2, fila: o };
      });
    },
    // Cambia UNA fila (indice = su posición en lo que devolvió leer, desde 0) sin reescribir la hoja entera: con miles de filas
    // reescribir todo ocupaba el turno y hacía esperar a todos (03/12/2026).
    actualizar: function (nombre, indice, objeto) {
      const h = hoja(nombre);
      const cols = COLUMNAS[nombre].length;
      if (!(indice >= 0) || indice >= h.getLastRow() - 1) throw new Error('Fila inexistente en ' + nombre);
      const fila = aFilas(nombre, [objeto])[0];
      h.getRange(2 + indice, 1, 1, cols).setNumberFormat('@').setValues([fila]);
      if (nombre in valores) valores[nombre][indice] = fila;
    },
    agregar: function (nombre, objeto) {
      delete valores[nombre];
      const h = hoja(nombre);
      h.getRange(h.getLastRow() + 1, 1, 1, COLUMNAS[nombre].length).setNumberFormat('@').setValues(aFilas(nombre, [objeto]));
    },
    // Agrega sin turno: no pisa aunque haya otro escribiendo.
    anexar: function (nombre, objeto) {
      delete valores[nombre];
      hoja(nombre).appendRow(aFilas(nombre, [objeto])[0]);
    },
  };
}

function aHex(bytes) {
  return bytes.map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function aleatorioHex(n) {
  let s = '';
  while (s.length < 2 * n) s += Utilities.getUuid().replace(/-/g, '');
  return s.slice(0, 2 * n);
}

// La carpeta privada de Drive donde viven los documentos de los candidatos. Se crea sola la primera vez y se recuerda su id.
// Es privada: solo la cuenta dueña del script la ve. Los CV tienen datos personales y no tienen que quedar en links públicos.
function carpetaTalentos(p) {
  const id = p.getProperty('CARPETA_TALENTOS');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* la borraron: se crea otra */ }
  }
  const carpeta = DriveApp.createFolder('PulsoMOVE · Talentos (documentos de CV, privada)');
  p.setProperty('CARPETA_TALENTOS', carpeta.getId());
  return carpeta;
}

function archivoEnCarpetaTalentos(p, archivo) {
  const id = p.getProperty('CARPETA_TALENTOS');
  if (!id) return false;
  const padres = archivo.getParents();
  while (padres.hasNext()) if (padres.next().getId() === id) return true;
  return false;
}

// Correr UNA vez a mano desde el editor de Apps Script: Google pide permiso para usar Drive y la carpeta queda creada.
// Hasta que se autorice, subir y ver documentos de Talentos falla con un error de permisos.
function autorizarDrive() {
  const carpeta = carpetaTalentos(propiedades());
  Logger.log('Listo. Carpeta privada de documentos: ' + carpeta.getUrl());
}

// Las capturas que se mandan por el chat (30/12/2026): otra carpeta privada de la cuenta dueña. Solo se sirve lo que esté adentro.
function archivosDelChat(p) {
  const carpeta = () => {
    const id = p.getProperty('CARPETA_CHAT');
    if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* la borraron: se crea otra */ } }
    const nueva = DriveApp.createFolder('PulsoMOVE · Capturas del chat (privada)');
    p.setProperty('CARPETA_CHAT', nueva.getId());
    return nueva;
  };
  const propio = id => {
    const f = DriveApp.getFileById(id), c = p.getProperty('CARPETA_CHAT'), padres = f.getParents();
    while (padres.hasNext()) if (padres.next().getId() === c) return f;
    throw new Error('Archivo fuera de la carpeta del chat');
  };
  return {
    guardar: (nombre, mime, base64) => carpeta().createFile(Utilities.newBlob(Utilities.base64Decode(base64), mime, nombre)).getId(),
    leer: id => { const b = propio(id).getBlob(); return { mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) }; },
    borrar: id => { propio(id).setTrashed(true); },
  };
}

function depsGoogle() {
  const p = propiedades();
  return {
    repo: repoHojas(),
    ahora: () => Date.now(),
    hoy: () => Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'),
    sha256: s => aHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)),
    hmac: (s, k) => Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, k, Utilities.Charset.UTF_8)).replace(/=+$/, ''),
    aleatorio: aleatorioHex,
    props: {
      CLAVE_CARGA: p.getProperty('CLAVE_CARGA'),
      SECRETO_TOKEN: p.getProperty('SECRETO_TOKEN'),
      PIMIENTA: p.getProperty('PIMIENTA'),
      DIRECCION_DNI: p.getProperty('DIRECCION_DNI'),   // quién ve el panel de Dirección; vacío = nadie
      GROQ_KEY: p.getProperty('GROQ_KEY'),   // la IA del generador de entrenamiento; solo la usa el servidor (Entrenamiento.js)
      GROQ_KEY_POR: p.getProperty('GROQ_KEY_POR'),
      GROQ_KEY_TS: p.getProperty('GROQ_KEY_TS'),
    },
    // Guarda o borra (valor vacío) la clave de la IA y sus dos datos. Solo esos tres nombres: nada más se puede escribir por acá.
    guardarPropiedad: (k, v) => {
      if (['GROQ_KEY', 'GROQ_KEY_POR', 'GROQ_KEY_TS'].indexOf(k) < 0) throw new Error('Propiedad no permitida');
      if (v == null || v === '') p.deleteProperty(k); else p.setProperty(k, String(v));
    },
    // Quién ve el panel de Dirección: se fija una sola vez. Si ya hay alguien, no se cambia por acá.
    fijarDireccion: dni => { if (!p.getProperty('DIRECCION_DNI')) p.setProperty('DIRECCION_DNI', String(dni)); },
    // Documentos de los candidatos (Talentos.js): se guardan en una carpeta privada de Drive de la cuenta dueña del script.
    // Nunca se sirve un archivo que no esté en esa carpeta, aunque alguien conozca otro id.
    archivos: {
      guardar: (nombre, mime, base64) => carpetaTalentos(p).createFile(Utilities.newBlob(Utilities.base64Decode(base64), mime, nombre)).getId(),
      leer: id => {
        const f = DriveApp.getFileById(id);
        if (!archivoEnCarpetaTalentos(p, f)) throw new Error('Archivo fuera de la carpeta de Talentos');
        return { mime: f.getBlob().getContentType(), base64: Utilities.base64Encode(f.getBlob().getBytes()) };
      },
      borrar: id => {
        const f = DriveApp.getFileById(id);
        if (archivoEnCarpetaTalentos(p, f)) f.setTrashed(true);
      },
    },
    archivosChat: archivosDelChat(p),
    // Salida a internet, solo para la IA. Devuelve el estado y el cuerpo tal cual, también en los errores (un 429 trae cuánto esperar).
    http: (url, o) => {
      const r = UrlFetchApp.fetch(url, { method: o.method, headers: o.headers, payload: o.body, contentType: 'application/json', muteHttpExceptions: true });
      return { status: r.getResponseCode(), cuerpo: r.getContentText() };
    },
  };
}

function respuesta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return respuesta({ ok: false, error: 'datos_invalidos' });
  }
  if (req && req.accion === 'iniciar_clave') return respuesta(iniciarClave(req));
  return respuesta(atenderPedido(req, ambienteGoogle()));
}

// Lo que atenderPedido necesita de Google. Anotar nunca puede romper un pedido.
function ambienteGoogle() {
  const lock = LockService.getScriptLock();
  const cache = CacheService.getScriptCache();
  return {
    ahora: () => Date.now(),
    deps: depsGoogle,
    // Cuenta de intentos de entrar en la memoria del script. Si falla, no frena y nunca rompe un pedido.
    contador: {
      leer: k => { try { return Number(cache.get('c:' + k)) || 0; } catch (e) { return 0; } },
      sumar: (k, ttlSeg) => {
        try {
          const n = (Number(cache.get('c:' + k)) || 0) + 1;
          cache.put('c:' + k, String(n), ttlSeg);
          return n;
        } catch (e) { return 0; }
      },
      borrar: k => { try { cache.remove('c:' + k); } catch (e) { /* nada */ } },
    },
    tomarTurno: () => lock.tryLock(ESPERA_TURNO_MS),
    soltarTurno: () => { cache.remove('turno'); lock.releaseLock(); },
    guardar: () => SpreadsheetApp.flush(),   // antes de soltar el turno, para que el siguiente ya vea lo guardado
    marcarDueno: accion => { try { cache.put('turno', accion + ' desde ' + new Date().toISOString(), 600); } catch (e) { /* solo sirve para diagnosticar */ } },
    dueno: () => { try { return cache.get('turno') || ''; } catch (e) { return ''; } },
    anotar: nota => {
      try {
        // Con el servidor trabado llegan muchos seguidos: alcanza con uno por minuto
        if (nota.evento === 'ocupado') {
          if (cache.get('anotado_ocupado')) return;
          cache.put('anotado_ocupado', '1', 60);
        }
        console.warn('PulsoMOVE ' + nota.evento + ' ' + nota.accion + ' ' + (nota.dueno || nota.ms));
        repoHojas().anexar('servidor', Object.assign({ ts: new Date().toISOString() }, nota));
      } catch (e) { /* nada */ }
    },
  };
}

// La primera visita del dueño (que autoriza el script) crea la planilla.
function doGet() {
  if (!propiedades().getProperty('ID_PLANILLA')) instalar();
  return respuesta({ ok: true, data: 'PulsoMOVE' });
}

// La clave de carga la genera la computadora que carga las tareas y se fija una sola vez: después no se puede cambiar
// por la web (para cambiarla, borrar CLAVE_CARGA en Propiedades del script).
function iniciarClave(req) {
  const p = propiedades();
  if (p.getProperty('CLAVE_CARGA') || typeof req.clave !== 'string' || !/^[0-9a-f]{64}$/.test(req.clave)) {
    return { ok: false, error: 'clave' };
  }
  p.setProperty('CLAVE_CARGA', req.clave);
  return { ok: true, data: {} };
}

// ---------- Para correr a mano desde el editor ----------

// Dice qué está puesto y qué falta (sin mostrar los valores). Mientras falte CLAVE_CARGA, cualquiera que conozca la URL puede fijarla primero.
function revisarInstalacion() {
  const p = propiedades();
  ['ID_PLANILLA', 'SECRETO_TOKEN', 'PIMIENTA', 'CLAVE_CARGA'].forEach(k => Logger.log(k + ': ' + (p.getProperty(k) ? 'puesta' : 'FALTA')));
  Logger.log('GROQ_KEY (opcional, para la pestaña Entrenamiento): ' + (p.getProperty('GROQ_KEY') ? 'puesta' : 'falta'));
  if (!p.getProperty('CLAVE_CARGA')) Logger.log('AVISO: falta CLAVE_CARGA. Mandarla con iniciar_clave (paso 7 de docs/instalar-backend.md) antes de que lo haga otra persona.');
}

// ---------- Agenda → Google Calendar (AgendaGoogle.js) ----------

// El Calendario de Google como lo pide AgendaGoogle.js. Sin invitados: no se manda ningún mail.
function calendarioGoogle() {
  const buscarCal = id => { const c = CalendarApp.getCalendarById(id); if (!c) throw new Error('No se puede abrir el calendario (¿falta compartirlo con esta cuenta?)'); return c; };
  return {
    resolver: (nombre, descripcion) => {
      if (nombre.indexOf('@') > 0) return buscarCal(nombre).getId();      // calendario principal de una cuenta: su id es el mail
      const cs = CalendarApp.getCalendarsByName(nombre).filter(c => !descripcion || (descripcion === '-' ? !c.getDescription() : c.getDescription() === descripcion));
      if (cs.length !== 1) throw new Error('Calendario «' + nombre + '»: se encontraron ' + cs.length + ' (tiene que ser uno)');
      return cs[0].getId();
    },
    // el evento se reconoce por su marca, en el día del turno
    buscar: (calId, pulsoId, fecha) => {
      const ini = new Date(fecha + 'T00:00:00-03:00'), fin = new Date(fecha + 'T23:59:59-03:00');
      const ev = buscarCal(calId).getEvents(ini, fin).find(e => e.getTag('pulso_id') === pulsoId);
      return ev ? ev.getId() : '';
    },
    crear: (calId, e) => {
      const opciones = { description: e.descripcion, location: e.lugar };
      // día completo (vacaciones): el último día va incluido y Google pide el siguiente; al mediodía para que no se corra la fecha
      const mediodia = f => new Date(f + 'T12:00:00-03:00');
      const ev = e.diaCompleto ? buscarCal(calId).createAllDayEvent(e.titulo, mediodia(e.desde), new Date(mediodia(e.hasta).getTime() + 86400000), opciones)
        : buscarCal(calId).createEvent(e.titulo, new Date(e.desde), new Date(e.hasta), opciones);
      ev.setTag('pulso_id', e.pulsoId);
      return ev.getId();
    },
    // los eventos de un rango de días (para el control de la Agenda): solo lo que hace falta para compararlos
    listar: (calId, desde, hasta) => buscarCal(calId).getEvents(new Date(desde + 'T00:00:00-03:00'), new Date(hasta + 'T23:59:59-03:00')).map(e => ({
      id: e.getId(), titulo: e.getTitle(), fecha: Utilities.formatDate(e.getStartTime(), ZONA, 'yyyy-MM-dd'), hora: Utilities.formatDate(e.getStartTime(), ZONA, 'HH:mm'),
      diaCompleto: e.isAllDayEvent(), recurrente: e.isRecurringEvent(), creado: Utilities.formatDate(e.getDateCreated(), ZONA, 'yyyy-MM-dd'),
    })),
    actualizar: (calId, eventoId, e) => {
      const ev = buscarCal(calId).getEventById(eventoId);
      if (ev) { ev.setTitle(e.titulo); ev.setDescription(e.descripcion); }      // si lo borraron a mano, no se vuelve a crear
    },
    borrar: (calId, eventoId) => {
      const cal = buscarCal(calId);
      try {
        const ev = cal.getEventById(eventoId);
        if (ev) ev.deleteEvent();
      } catch (e) {
        // si ya no está (lo borraron a mano), no hay nada que borrar: no es un error
        if (!/no existe|ya se ha eliminado|not exist|already been deleted|not found/i.test(String((e && e.message) || e))) throw e;
      }
    },
  };
}

// Control de la Agenda (AgendaControl.js): tres veces por día (mañana, tarde y noche) compara la Agenda con los calendarios de Google y
// le deja una tarea a la recepcionista de la sede por cada cosa rara. Va colgado de la tarea de cada 5 minutos: no hay nada nuevo que instalar.
function controlAgendaSiToca() {
  const p = PropertiesService.getScriptProperties();
  const ahora = new Date();
  const hora = Number(Utilities.formatDate(ahora, ZONA, 'H'));
  const ventana = hora < 7 || hora >= 21 ? '' : hora < 13 ? 'm' : hora < 18 ? 't' : 'n';
  const marca = Utilities.formatDate(ahora, ZONA, 'yyyy-MM-dd') + ventana + '2';   // el «2» hace que corra una vez apenas se publica la regla del 16/12
  if (!ventana || p.getProperty('AGENDA_CONTROL') === marca) return;
  p.setProperty('AGENDA_CONTROL', marca);
  controlAgenda();
}

// También se puede correr a mano desde el editor para ver qué encuentra (deja las tareas igual)
function controlAgenda() {
  const deps = depsGoogle(), cal = calendarioGoogle(), hoy = deps.hoy();
  const leidos = [];
  let sinLeer = 0;
  Object.keys(AGENDA_CALENDARIOS).forEach(sede => AGENDA_CALENDARIOS[sede].filter(d => !d.soloEscribir).forEach(def => {
    try {
      const calId = cal.resolver(def.calendario, def.descripcion || '');
      leidos.push({ sede: sede, profe: def.profe[0], calId: calId, eventos: cal.listar(calId, hoy, sumarDiasProfe(hoy, CONTROL_DIAS_ADELANTE)) });
    } catch (e) { sinLeer++; console.warn('PulsoMOVE control_agenda: no se pudo leer ' + def.calendario + ' · ' + String((e && e.message) || e).slice(0, 120)); }
  }));
  const am = ambienteGoogle();
  if (!am.tomarTurno()) { console.warn('PulsoMOVE control_agenda sin turno'); return; }
  try {
    am.marcarDueno('control_agenda');
    // los relevos de recepción se aplican acá también, para que no dependan de que la PC haya cargado ese día
    const dr = depsGoogle(), gente = dr.repo.leer('usuarios'), lista = dr.repo.leer('tareas');
    const rel = aplicarRelevos(gente, lista, hoy);
    if (rel.usuarios) dr.repo.escribir('usuarios', gente);
    if (rel.tareas) dr.repo.escribir('tareas', lista);
    const r = agendaControlar(depsGoogle(), leidos);
    agendaAvisarAusentes(depsGoogle());      // turnos que caen en vacaciones o licencia
    // lo que ya está resuelto se cierra solo; si algún calendario no se pudo leer no se cierra nada
    const cerradas = sinLeer ? 0 : agendaCerrarResueltas(depsGoogle(), leidos);
    am.guardar();
    Logger.log('Control de la Agenda: ' + r.hallazgos + ' cosas para mirar, ' + r.nuevas + ' tareas nuevas' + (r.sin_recepcion ? ', ' + r.sin_recepcion + ' sin recepcionista' : '') + ', ' + cerradas + ' cerradas solas');
  } finally {
    am.soltarTurno();
  }
}

// A pedido (accion «agenda_traer_google», con clave): lee los calendarios de Google y carga en la Agenda lo que falta. `simular: true` solo lo muestra.
function agendaTraerDeGoogle(req, am) {
  const deps = am.deps(), cal = calendarioGoogle(), hoy = deps.hoy();
  const leidos = [], fallas = [];
  Object.keys(AGENDA_CALENDARIOS).forEach(sede => AGENDA_CALENDARIOS[sede].filter(d => !d.soloEscribir).forEach(def => {
    try {
      const calId = cal.resolver(def.calendario, def.descripcion || '');
      leidos.push({ sede: sede, profe: def.profe[0], calId: calId, eventos: cal.listar(calId, hoy, sumarDiasProfe(hoy, CONTROL_DIAS_ADELANTE)) });
    } catch (e) { fallas.push(def.calendario + ': ' + String((e && e.message) || e).slice(0, 100)); }
  }));
  if (!am.tomarTurno()) return { ok: false, error: 'ocupado' };
  try {
    am.marcarDueno('agenda_traer_google');
    const d = am.deps();
    const armado = agendaTraerDeGoogleArmar(d, leidos);
    if (req.simular === true) return { ok: true, data: { simulado: true, nuevos: armado.nuevos, omitidos: armado.omitidos, fallas: fallas, leidos: leidos.map(l => l.sede + '|' + l.profe + '|' + l.eventos.length) } };
    const r = agendaTraerDeGoogleAplicar(d, armado);
    if (req.cerrar_resueltas === true && !fallas.length) r.cerradas_por_resueltas = agendaCerrarResueltas(d, leidos);
    am.guardar();
    return { ok: true, data: Object.assign(r, { nuevos: armado.nuevos.map(f => [f.sede, f.profe, f.fecha, f.hora, f.tipo, f.socio_nombre, f.telefono]), omitidos: armado.omitidos, fallas: fallas }) };
  } finally {
    am.soltarTurno();
  }
}

// La tarea programada (cada 5 minutos). Las llamadas a Google van fuera del turno; solo anotar el resultado lo toma.
function sincronizarAgendaGoogle() {
  try { controlAgendaSiToca(); } catch (e) { console.warn('PulsoMOVE control_agenda: ' + String((e && e.message) || e).slice(0, 200)); }
  try { sincronizarCoberturasGoogle(); } catch (e) { console.warn('PulsoMOVE cobertura_google: ' + String((e && e.message) || e).slice(0, 200)); }
  const trabajos = agendaGoogleTrabajos(depsGoogle());
  if (!trabajos.length) return;
  const cal = calendarioGoogle();
  const resultados = trabajos.map(t => agendaGoogleEjecutar(t, cal));
  const am = ambienteGoogle();
  if (!am.tomarTurno()) { console.warn('PulsoMOVE agenda_google sin turno: se reintenta en la próxima vuelta'); return; }
  try {
    am.marcarDueno('agenda_google');
    const r = agendaGoogleAplicar(depsGoogle(), resultados);
    am.guardar();
    if (r.errores) console.warn('PulsoMOVE agenda_google con errores: ' + r.errores);
  } finally {
    am.soltarTurno();
  }
}

// Las coberturas de vacaciones al calendario del que cubre. Igual que la agenda: Google fuera del turno, anotar adentro.
function sincronizarCoberturasGoogle() {
  const trabajos = coberturaGoogleTrabajos(depsGoogle());
  if (!trabajos.length) return;
  const cal = calendarioGoogle();
  const resultados = trabajos.map(t => coberturaGoogleEjecutar(t, cal));
  const am = ambienteGoogle();
  if (!am.tomarTurno()) { console.warn('PulsoMOVE cobertura_google sin turno: se reintenta en la próxima vuelta'); return; }
  try {
    am.marcarDueno('cobertura_google');
    const r = coberturaGoogleAplicar(depsGoogle(), resultados);
    am.guardar();
    if (r.errores) console.warn('PulsoMOVE cobertura_google con errores: ' + resultados.filter(x => !x.ok).map(x => x.error).join(' | ').slice(0, 300));
  } finally {
    am.soltarTurno();
  }
}

// A mano, una sola vez: deja la tarea programada cada 5 minutos (si ya estaba, no la duplica).
function instalarSincronizacionAgenda() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sincronizarAgendaGoogle').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sincronizarAgendaGoogle').timeBased().everyMinutes(5).create();
  Logger.log('Listo: sincronizarAgendaGoogle corre cada 5 minutos.');
}

// A mano, una sola vez: comprueba que se encuentren los calendarios y, si está todo bien, deja la tarea cada 5 minutos.
function activarAgendaGoogle() {
  const r = agendaGoogleProbar(depsGoogle(), calendarioGoogle());
  r.forEach(x => Logger.log((x.ok ? 'OK    ' : 'FALTA ') + x.sede + ' · ' + x.profe + (x.calendario ? ' → ' + x.calendario : '') + (x.motivo ? ' · ' + x.motivo : '')));
  if (r.some(x => x.calendario && !x.ok)) { Logger.log('NO se activó: falta encontrar algún calendario (compartirlo con esta cuenta).'); return; }
  instalarSincronizacionAgenda();
}

// A mano, para probar: crea un turno de prueba (Eliana Almada, reevaluación, viernes 4/12 a las 17:00, en Turnero Ema) y lo manda a Google ya.
// Para ver cómo se borra, cancelar ese turno en la Agenda de PulsoMOVE: a los 5 minutos desaparece del calendario.
function pruebaAgendaGoogle() {
  const deps = depsGoogle();
  const u = deps.repo.leer('usuarios').find(x => mismoProfe('Emanuel Lezcano', x.nombre));
  if (!u) { Logger.log('No encuentro a Emanuel Lezcano en los usuarios.'); return; }
  const am = ambienteGoogle();
  if (!am.tomarTurno()) { Logger.log('El servidor está ocupado: probar de nuevo en un minuto.'); return; }
  try {
    const filas = deps.repo.leer('agenda');
    if (!filas.some(f => f.id === 'ag-prueba-eliana')) {
      const ts = new Date().toISOString();
      filas.push({ id: 'ag-prueba-eliana', tipo: 'reevaluacion', sede: 'puelo', fecha: '2026-12-04', hora: '17:00', profe: u.nombre, profe_dni: u.dni,
        socio_id: '', socio_nombre: 'Eliana Almada', estado: 'agendado', nota: 'PRUEBA de PulsoMOVE: se puede cancelar', creado_por: u.dni, creado: ts, actualizado: ts, google_estado: 'pendiente' });
      deps.repo.escribir('agenda', filas);
      am.guardar();
    }
  } finally { am.soltarTurno(); }
  sincronizarAgendaGoogle();
  const f = depsGoogle().repo.leer('agenda').find(x => x.id === 'ag-prueba-eliana');
  Logger.log('Turno de prueba: ' + f.google_estado + (f.google_error ? ' · ' + f.google_error : '') + (f.google_evento ? ' · evento creado en Google' : ''));
}

// A mano, antes de activar: dice si se encuentra el calendario de cada profe. No crea ni cambia nada.
function probarCalendariosAgenda() {
  agendaGoogleProbar(depsGoogle(), calendarioGoogle()).forEach(r => Logger.log((r.ok ? 'OK    ' : 'FALTA ') + r.sede + ' · ' + r.profe + (r.calendario ? ' → ' + r.calendario : '') + (r.motivo ? ' · ' + r.motivo : '')));
}

// Crea la planilla privada y los secretos internos. Se puede volver a correr sin romper nada.
function instalar() {
  const p = propiedades();
  if (!p.getProperty('ID_PLANILLA')) {
    const libro = SpreadsheetApp.create('PulsoMOVE (privada)');
    p.setProperty('ID_PLANILLA', libro.getId());
  }
  const libro = planilla();
  Object.keys(COLUMNAS).forEach(nombre => {
    const h = libro.getSheetByName(nombre) || libro.insertSheet(nombre);
    const cols = COLUMNAS[nombre];
    if (h.getMaxColumns() < cols.length) h.insertColumnsAfter(h.getMaxColumns(), cols.length - h.getMaxColumns());
    h.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    h.getRange(1, 1, h.getMaxRows(), cols.length).setNumberFormat('@');
    h.setFrozenRows(1);
  });
  libro.getSheets().forEach(h => { if (!COLUMNAS[h.getName()] && libro.getSheets().length > 1) libro.deleteSheet(h); });
  ['SECRETO_TOKEN', 'PIMIENTA'].forEach(k => {
    if (!p.getProperty(k)) p.setProperty(k, aleatorioHex(32));
  });
  Logger.log('Listo. Planilla: ' + libro.getUrl());
}

