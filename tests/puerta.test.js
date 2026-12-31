// LA PUERTA (Emanuel, 30/12/2026): toda tarjeta o tarea de un socio la ve y la tiene solo quien corresponde, decidido en un solo lugar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const gente = (dni, nombre, sede, turno, hora_inicio, hora_fin, roles) => Object.assign(usuario({ dni, nombre, sede, turno, roles: roles || 'recepcion' }), { hora_inicio, hora_fin });
const ARA = gente('31000001', 'Araceli Uno', 'puelo', 'manana', '08:00', '14:00');
const AZUL = gente('31000002', 'Azul Dos', 'puelo', 'tarde', '15:00', '21:00');
const LUCIA = gente('31000003', 'Lucía Tres', 'bolson', 'manana', '08:00', '15:00', 'recepcion,coordinador,admin');
const GISE = gente('31000004', 'Giselle Cuatro', 'bolson', 'tarde', '15:00', '21:00');
const KEILA = gente('31000005', 'Keila Almada', 'bariloche', 'manana', '07:00', '15:00', 'recepcion,coordinador');
const RUBEN = gente('31000006', 'Rubén Seis', 'bariloche', 'tarde', '15:00', '21:00');
const PROFE = usuario({ dni: '31000010', nombre: 'Profe Tarde', sede: 'bolson', turno: 'tarde', roles: 'profe' });
const EQUIPO = [ARA, AZUL, LUCIA, GISE, KEILA, RUBEN, PROFE];
const HOY = '2026-12-30';   // miércoles

const datos = extra => Object.assign({ hoy: HOY, coberturas: () => [], ausencias: () => [], horarios: () => [], habitos: () => '' }, extra || {});
const p = extra => L.puertaDe(EQUIPO, datos(extra));
const quien = (t, extra) => { const d = p(extra).duenoDe(t); return [d.u && d.u.dni, d.motivo]; };

test('manda la hora: la que trabaja a esa hora en la sede; en un hueco, la que entra después', () => {
  assert.deepEqual(quien({ sede: 'bolson', hora: '10:00' }), [LUCIA.dni, 'horario']);
  assert.deepEqual(quien({ sede: 'bolson', hora: '18:00', profe: 'Otro' }), [GISE.dni, 'horario']);
  assert.deepEqual(quien({ sede: 'puelo', hora: '14:30' }), [AZUL.dni, 'horario']);
  assert.deepEqual(quien({ sede: 'puelo', hora: '07:00' }), [ARA.dni, 'horario']);
});

test('sin hora: el turno del profe, salvo que el socio asista casi siempre en el otro y haya con qué afirmarlo', () => {
  const t = { sede: 'bolson', socio_id: 'antiguo-77', profe: PROFE.nombre };
  assert.deepEqual(quien(t), [GISE.dni, 'profe']);
  assert.deepEqual(quien(t, { habitos: () => '1-09:00:5|3-18:00:1' }), [LUCIA.dni, 'asistencia']);
  assert.deepEqual(quien(t, { habitos: () => '1-09:00:3' }), [GISE.dni, 'profe']);                  // 3 visitas no alcanzan
  assert.deepEqual(quien(t, { habitos: () => '1-09:00:3|3-18:00:3' }), [GISE.dni, 'profe']);        // mitad y mitad no es «mayormente»
});

test('ausente: quien la cubre (también con vacaciones cargadas en ausencias y cobertura de otra hora)', () => {
  const cob = { coberturas: () => [{ fecha: HOY, titular_dni: KEILA.dni, cubre_dni: RUBEN.dni, horas: '8' }] };
  assert.deepEqual(quien({ sede: 'bariloche', hora: '10:00' }, cob), [RUBEN.dni, 'horario']);
  assert.equal(p(cob).duenoDe({ sede: 'bariloche', hora: '10:00' }).titular.dni, KEILA.dni);      // se guarda a nombre de la titular
});

test('sin dato para decidir: Bolsón Lucía, Lago Puelo Araceli, Bariloche Keila (o quien la cubra), y queda marcado como duda', () => {
  assert.deepEqual(quien({ sede: 'bolson' }), [LUCIA.dni, 'duda']);
  assert.deepEqual(quien({ sede: 'puelo', profe: 'Alguien Sin Horario' }), [ARA.dni, 'duda']);
  assert.deepEqual(quien({ sede: 'bariloche' }), [KEILA.dni, 'duda']);
  const cob = { coberturas: () => [{ fecha: HOY, titular_dni: KEILA.dni, cubre_dni: RUBEN.dni, horas: '8' }] };
  assert.deepEqual(quien({ sede: 'bariloche' }, cob), [RUBEN.dni, 'duda']);
  assert.equal(p().duenoDe({ sede: 'bariloche' }).duda, true);
});

test('online: la encargada online, sea cual sea la sede', () => {
  assert.deepEqual(quien({ sede: 'bolson', online: true, hora: '18:00' }), [KEILA.dni, 'online']);
});

test('nunca dos, nunca ninguna, nunca de otra sede: cualquier combinación de sede y hora', () => {
  ['puelo', 'bolson', 'bariloche'].forEach(sede => {
    for (let h = 6; h <= 23; h++) {
      const g = p();
      const ven = EQUIPO.filter(u => g.esMia(u, { sede, hora: h + ':00' }));
      assert.equal(ven.length, 1, sede + ' ' + h);
      assert.equal(ven[0].sede, sede);
    }
  });
});

// ---- Carga de tareas ----
const tarea = (id, socio, sede, asignado, extra) => Object.assign({ id, socio_id: socio, socio_nombre: 'S ' + id, sede, asignado_dni: asignado, estado: 'pendiente', tipo: 'Socio nuevo', profe: '' }, extra);
const ONLINE = { dni: KEILA.dni, ids: [] };

test('guardia: las de hablar con el profe van a su turno; lo que no tiene dato va a la de por defecto y queda anotado', () => {
  const t = [tarea('a', 'antiguo-1', 'bolson', LUCIA.dni, { tipo: 'Socio antiguo: invitarlo a volver', profe: PROFE.nombre }),
    tarea('b', '2', 'bolson', GISE.dni), tarea('c', '3', 'bolson', GISE.dni),
    tarea('d', '4', 'bolson', LUCIA.dni, { tipo: 'Coordinar reevaluación', profe: PROFE.nombre, pasada: HOY })];
  const dudas = [];
  L.guardiaResponsable(t, EQUIPO, ONLINE, p(), { 'bolson|2': true }, dudas);
  assert.deepEqual(t.map(x => x.asignado_dni), [GISE.dni, LUCIA.dni, GISE.dni, LUCIA.dni]);      // c: responsable válido sin nada en contra; d: movida a mano
  assert.deepEqual(dudas.map(d => d.id), ['b']);
});

test('cargar_tareas anota las dudas y tarjetas_duda las entrega a la PC', () => {
  const d = depsFalsas({ repo: repoFalso({ usuarios: EQUIPO }), hoy: HOY, ahora: Date.parse(HOY + 'T12:00:00Z') });
  const nueva = { fecha: HOY, sede: 'bolson', socio_id: '9', socio_nombre: 'Socia Nueve', profe: '', tipo: 'Socio nuevo', prioridad: '1', situacion: '', accion: '', asignado_dni: GISE.dni, sin_dato: true };
  const r = L.manejar({ accion: 'cargar_tareas', clave: PROPS.CLAVE_CARGA, fecha: HOY, tareas: [nueva], cerrar: [], encargada_online: KEILA.dni, online_ids: [] }, d);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(d.repo.hojas.tareas[0].asignado_dni, LUCIA.dni);
  const x = L.manejar({ accion: 'tarjetas_duda', clave: PROPS.CLAVE_CARGA }, d).data.dudas;
  assert.deepEqual(x.map(a => [a.sede, a.socio_nombre, a.quien]), [['bolson', 'Socia Nueve', LUCIA.nombre]]);
  assert.equal(L.manejar({ accion: 'tarjetas_duda' }, d).error, 'clave');
});

test('reasignar_tareas no le pone una tarea a quien no puede tenerla, ni con forzar', () => {
  const d = depsFalsas({ repo: repoFalso({ usuarios: EQUIPO, tareas: [tarea('a', '1', 'bolson', LUCIA.dni)] }), hoy: HOY });
  const r = L.manejar({ accion: 'reasignar_tareas', clave: PROPS.CLAVE_CARGA, cambios: [{ tarea_id: 'a', asignado_dni: AZUL.dni, forzar: true }] }, d).data;
  assert.deepEqual([r.reasignadas, r.bloqueadas], [0, 1]);
  assert.equal(d.repo.hojas.tareas[0].asignado_dni, LUCIA.dni);
  assert.equal(L.manejar({ accion: 'reasignar_tareas', clave: PROPS.CLAVE_CARGA, cambios: [{ tarea_id: 'a', asignado_dni: GISE.dni }] }, d).data.reasignadas, 1);
});

// ---- Inventario: lo nuevo tiene que pasar por la puerta ----
const RAIZ = path.join(__dirname, '..');
const leer = (dir) => fs.readdirSync(path.join(RAIZ, dir)).filter(f => f.endsWith('.js')).map(f => [f, fs.readFileSync(path.join(RAIZ, dir, f), 'utf8')]);

// Cada función del servidor que le pone dueño a una tarea, y por qué está bien:
const ASIGNAN = {
  // deciden por la puerta
  puerta: ['agendaControlAplicar', 'agendaAvisarAusentes', 'aplicarMove', 'guardiaResponsable', 'crearPreguntasViene', 'profePedirReeval', 'consultaActualizar'],
  // queda a nombre de quien la está haciendo
  propia: ['contactoExtra', 'registrar', 'checklistDeSabado', 'completarDia', 'psContarEnRecepcion'],
  // la mueve una persona a propósito, o una ausencia, un relevo o el paso de lo atrasado dentro del mismo turno
  aparte: ['reasignar', 'reasignarTareas', 'aplicarRelevos', 'aplicarCoberturas', 'aplicarAnotadas', 'fusionarCargaDetalle', 'ordenarViejas', 'avisarCambioDeProfe'],
};
test('ningún camino nuevo asigna tareas sin estar anotado acá', () => {
  const vistos = {};
  leer('apps-script').forEach(([archivo, codigo]) => {
    let fn = '';
    const cuerpos = {};
    codigo.split(/\r?\n/).forEach(l => {
      const m = /^(?:async )?function (\w+)|^const (\w+) *=/.exec(l);
      if (m) fn = m[1] || m[2];
      (cuerpos[fn] = cuerpos[fn] || []).push(l);
    });
    Object.keys(cuerpos).forEach(n => {
      if (cuerpos[n].some(l => !/^\s*\/\//.test(l) && /asignado_dni\s*=(?!=)|asignado_dni\s*:/.test(l))) vistos[n] = cuerpos[n].join('\n');
    });
  });
  const anotadas = [].concat(...Object.values(ASIGNAN));
  assert.deepEqual(Object.keys(vistos).filter(n => anotadas.indexOf(n) < 0), [], 'función nueva que asigna tareas: hacela pasar por puerta() (Puerta.js) y anotala acá');
  ASIGNAN.puerta.forEach(n => assert.match(vistos[n] || '', /puerta\(|duenoDe\(|recepcionPara\(/, n + ' dejó de pasar por la puerta'));
});

// Las listas y bandas que recepción ve armadas en pantalla: cada una tiene que filtrar con la puerta
const FILTRAN = { 'Api.js': ['contextoFichaje', 'beneficiosParaAvisar'], 'Avisos.js': ['avisosDeMiTurno'], 'Agenda.js': ['agendaLeToca'], 'Pendientes.js': ['psVeRecepcion'], 'ListaEspera.js': ['leDueno'] };
test('las listas armadas en pantalla pasan por la puerta', () => {
  const codigo = Object.fromEntries(leer('apps-script'));
  Object.keys(FILTRAN).forEach(f => FILTRAN[f].forEach(n => {
    const i = codigo[f].indexOf('function ' + n + '(');
    assert.ok(i >= 0, n);
    assert.match(codigo[f].slice(i, codigo[f].indexOf('\n}', i)), /puerta\(|\.esMia\(|\.duenoDe\(|pu\.esMia/, f + ' · ' + n);
  }));
});

// Bandas y bloques de la web. Una nueva falla hasta que se la anote: si le habla a recepción de un socio, el servidor la filtra con la puerta.
const BANDAS = 'bandaAvisarBeneficio bandaCobertura bandaConcentrado bandaFichajes bandaHoy bandaMios bandaMisCoberturas bandaPase bandaReservas bandaTurnos bandaTurnosProfe bandaVentas ' +
  'bloqueAcreditadas bloqueAusencias bloqueAusente bloqueAuditoria bloqueAvisosCondicion bloqueAvisosDueno bloqueBeneficios bloqueCV bloqueCargaActual bloqueCierres bloqueCobertura bloqueCoberturas ' +
  'bloqueComision bloqueCompletar bloqueContactoConsulta bloqueContexto bloqueCoord bloqueDatos bloqueDocumento bloqueEficiencia bloqueEntrevista bloqueEpoca bloqueEscalon bloqueEsfuerzo bloqueEspera ' +
  'bloqueEvento bloqueHechas bloqueIdeas bloqueLado bloqueLectura bloqueMediciones bloqueMembresias bloqueMix bloqueMixVarias bloqueMotivacion bloqueNivel bloqueNuevosEquipo bloqueNuevosPersona ' +
  'bloqueObjetivos bloquePasos bloquePlanExtra bloqueProfe bloqueProfes bloqueProximos bloqueRecepcion bloqueReclamos bloqueReeval bloqueRevisiones bloqueRotacion bloqueSeguimientoProfe bloqueSesiones ' +
  'bloqueSinAsistencia bloqueSinObjetivo bloqueSinReserva bloqueStock bloqueTareasMes bloqueTiempos bloqueTurnos bloqueUso bloqueVentas bloqueVentasLargas bloqueVentasLargasSede bloqueVentasPersona';
test('no aparece una banda o bloque nuevo en la web sin revisar quién lo ve', () => {
  const hay = [];
  leer('web').forEach(([, c]) => { for (const m of c.matchAll(/function ((?:banda|bloque)[A-Z]\w*)\(/g)) hay.push(m[1]); });
  assert.deepEqual([...new Set(hay)].filter(n => BANDAS.split(' ').indexOf(n) < 0), []);
});

// Cada acción del servidor está clasificada: una nueva obliga a decir si muestra tarjetas (y entonces pasa por la puerta)
const TARJETAS = 'mis_tareas mi_dia completar_dia fichajes_ver agenda_avisos espera_hoy profe_planilla aviso_condicion_responder';
const OTRAS = ('login cambiar_pin marcar contacto_extra mejora_enviar mejoras_mias mejoras_ver mejora_resolver tal_cargar tal_mios tal_ver tal_guardar tal_etapa tal_entrevista tal_borrar tal_ia tal_importar tal_doc_subir tal_doc_ver tal_doc_estado ' +
  'aviso_dueno_responder contacto_extra_socios cargar_tareas reasignar_tareas tarjetas_duda beneficios_autorizar cargar_coberturas cubre_marcar_clase bajar_registro usuarios_resumen sede reasignar tareas_de registrar cierre_guardar cierres_ver respaldo ' +
  'cargar_profes profes_ver cargar_fichajes fichaje_marcar reserva_marcar aviso_visto reservas_bajar servidor_ver rendimiento objetivos_guardar cargar_rendimiento cargar_ocupacion cargar_proximas ocupacion_ver garantia_crear garantia_decidir ' +
  'usuarios_cargar pin_regenerar usuarios_listar usuario_activo usuario_permisos usuario_lectura lectura_entrar lectura_todas_pc lectura uso beneficio_crear beneficio_decidir beneficio_avisado beneficios_borrar beneficios_combos beneficio_combo beneficio_consumo cargar_beneficios ' +
  'cargar_ventas cargar_ventas_largas venta_larga_pedir venta_larga_confirmar venta_larga_responder venta_larga_decidir cargar_profe_tareas cargar_profe_planes_hechos profe_tareas panel_control dia_recepcion panel_registro profe_marcar cargar_profe_reeval profe_pedir_reeval ' +
  'profe_posponer_reeval profe_ya_reevaluada profe_reeval_quitar cargar_profe_revision profe_responder_revision profe_otra_situacion profe_adelantar profe_deshacer profe_no_es_mio profe_plan_extra profe_plan_extra_todos cargar_profe_auditoria profe_auditoria_marcar ' +
  'profe_auditoria_marcadas profe_por_verificar verificar_profe evaluaciones_cargadas cargar_profe_coordinacion cargar_profe_horarios cargar_profe_sabados profe_horarios_guardar profe_sabados_guardar profe_sabados_generar profe_feriado profe_rotacion_guardar profe_tarea_mes_marcar ' +
  'profe_tareas_mes_guardar cargar_profe_liq profe_ausencia_guardar profe_ausencias cargar_profe_estado profe_estado cargar_profe_planilla profe_planilla_ediciones planilla_vacaciones_tarjetas profe_planilla_editar liquidacion_ver coberturas_ver ranking_ver ranking_profes ' +
  'consultas_ver consulta_actualizar tarea_telefono uso_compactar pase_ver pase_guardar pase_leido resumen_semanal cobertura_guardar cobertura_borrar liquidacion_guardar liquidacion_config_guardar liquidacion_horas_guardar cargar_liquidacion liquidacion_auditar cargar_liq_qr ' +
  'chat_personas chat_listar chat_novedad chat_ver chat_imagen chat_leido chat_enviar chat_agregar espera_ver espera_mensaje espera_historial espera_alta espera_actualizar espera_pase espera_resultado espera_candidatos espera_ofrecer espera_oferta_resolver espera_beneficio espera_beneficios_de ' +
  'espera_metricas espera_config_guardar cargar_espera cargar_espera_evidencia pedidos_mios pedidos_ver precios_ver precios_guardar precios_borrar precios_inicial precios_cargar_inicial precios_editores_guardar calendario_ver mis_coberturas agenda_dia agenda_socios ' +
  'cargar_socios_sede agenda_guardar agenda_corregir agenda_estado agenda_reprogramar agenda_aviso agenda_ingreso agenda_bloqueos_ver agenda_bloqueo_guardar agenda_franjas_ver agenda_franjas_guardar agenda_franjas_cargar pedido_guardar pedido_borrar pedido_hecho pedido_item_agregar ' +
  'pedido_item_quitar liqpro_ver kine_ver liqpro_config_guardar liqpro_persona_guardar liqpro_liquidar liqpro_entreno liqpro_reclamo liqpro_reclamo_resolver liqpro_sesion_guardar liqpro_sesion_borrar liqpro_sesiones_confirmar cargar_liqpro_mov cargar_liqpro_config cargar_liqpro_sesiones ' +
  'socio_pendiente_socios socio_pendiente_anotar cargar_pendientes_recepcion socio_pendiente_resolver socio_pendiente_derivar entr_atletas entr_atleta_guardar entr_atleta_borrar entr_planes entr_plan_guardar entr_plan_borrar entr_plan_enviado entr_planes_pc entr_ia cargar_socios_move ' +
  'cargar_socio_servicio cargar_plan_entrenamiento entr_socios_move entr_atleta_importar entr_plantillas entr_plan_plantilla entr_plantilla_usar entr_clave_estado entr_clave_guardar entr_clave_borrar entr_clave_probar cargar_direccion direccion_ver direccion_lista direccion_socio');
test('no aparece una acción nueva sin decidir si sus tarjetas pasan por la puerta', () => {
  const sabidas = (TARJETAS + ' ' + OTRAS).split(' ');
  assert.deepEqual(Object.keys(L.ACCIONES_PARA_PRUEBAS()).filter(a => sabidas.indexOf(a) < 0), []);
});

test('todo archivo del servidor se sube a Google (.claspignore es lista blanca)', () => {
  const lista = fs.readFileSync(path.join(RAIZ, '.claspignore'), 'utf8').split(/\r?\n/);
  assert.deepEqual(leer('apps-script').map(x => x[0]).filter(f => lista.indexOf('!' + f) < 0), []);
});

// «Ya lo cambié en MOVE» en Revisar profesor (Emanuel, 30/12/2026): queda hecha por quien la marcó; la PC mira MOVE al otro día
test('Revisar profesor se puede marcar como cambiado en MOVE y la web ofrece el botón', () => {
  const fs = require('node:fs'), path = require('node:path');
  const web = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');
  assert.match(web, /indexOf\('Revisar profesor'\) === 0 && t\.estado !== 'hecha' \? `<div class="ya-cargada"><button[^`]*data-accion="hice-en-move"/);
  const L = require('./cargar').cargar();
  assert.equal(L.validarMarca({ canal: 'SIN CONTACTO', resultado: 'CORREGIDO', fecha: '', detalle: '' }), null);
  assert.equal(L.seVerificaEnMove('Revisar profesor'), false);
});
