// Entrenamiento (07/12/2026): atletas, planes y la IA del generador, adentro de PulsoMOVE.
// Lo ven todos menos recepción, y todos ven a todos los atletas. Las fichas tienen datos de salud.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const EMA = usuario({ dni: '20777888', nombre: 'Emanuel', roles: 'admin', sede: 'bolson' });
const LUCIA = usuario({ dni: '20555666', nombre: 'Lucía', roles: 'coordinador', sede: 'bolson' });
const ANA = usuario({ dni: '30111111', nombre: 'Ana', roles: 'recepcion', sede: 'bolson' });
const BELEN = usuario({ dni: '20111222', nombre: 'Belén', roles: 'profe', sede: 'bolson' });
const LEO = usuario({ dni: '20333444', nombre: 'Leo', roles: 'profe', sede: 'puelo' });
const KINE = usuario({ dni: '20999000', nombre: 'Kine', roles: 'profe', sede: 'bolson' });
const MIXTA = usuario({ dni: '20123123', nombre: 'Mixta', roles: 'recepcion,profe', sede: 'bolson' });

function entorno({ clave = 'gsk_clave_de_prueba', http } = {}) {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [EMA, LUCIA, ANA, BELEN, LEO, KINE, MIXTA] }), hoy: '2026-12-07', ahora: Date.parse('2026-12-07T15:00:00Z') });
  if (clave) d.props.GROQ_KEY = clave;
  d.llamadas = [];
  d.guardadas = [];
  d.guardarPropiedad = (k, v) => { d.guardadas.push(k); if (v === '' || v == null) delete d.props[k]; else d.props[k] = v; };
  d.http = http || ((url, o) => { d.llamadas.push({ url, o }); return { status: 200, cuerpo: JSON.stringify({ choices: [{ message: { content: 'hola' }, finish_reason: 'stop' }] }) }; });
  return d;
}
const tokens = new Map();
const pedir = (d, u, req) => {
  const dni = typeof u === 'string' ? u : u.dni;
  return L.manejar({ ...req, token: L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token }, d);
};
const ficha = { nombre: 'Fernando Kosovsky', fnac: '1980-05-10', sexo: 'M', peso: '78', altura: '176', dep: 'Running', nivel: 'Intermedio', lesiones: 'Cirugía de rodilla 2019', obj: '10 km' };
const guardar = (d, u, atleta, extra = {}) => pedir(d, u, { accion: 'entr_atleta_guardar', atleta, ...extra });
const PLAN = '# SEMANA 1 | 1 h 40 | reconocer\nDIA | A | 30\' | Fraccionado\nPR | 15\' | trote suave continuo';

// ---------- Quién entra ----------

test('entran profes, kinesiólogos, coordinación y administración; recepción sola, no', () => {
  const d = entorno();
  for (const u of [BELEN, KINE, LUCIA, EMA, MIXTA]) assert.equal(pedir(d, u, { accion: 'entr_atletas' }).ok, true, u.nombre);
  assert.equal(pedir(d, ANA, { accion: 'entr_atletas' }).error, 'prohibido');
  assert.equal(L.manejar({ accion: 'entr_atletas', token: 'x' }, d).error, 'sin_sesion');
});

test('recepción no llega a ninguna acción de entrenamiento, ni escribiendo ni leyendo', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  for (const req of [{ accion: 'entr_atletas' }, { accion: 'entr_atleta_guardar', atleta: ficha }, { accion: 'entr_atleta_borrar', id },
    { accion: 'entr_planes', atleta_id: id }, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: PLAN } }, { accion: 'entr_plan_borrar', id: 'x' },
    { accion: 'entr_ia', ruta: 'models' }]) {
    assert.equal(pedir(d, ANA, req).error, 'prohibido', req.accion);
  }
  assert.equal(d.llamadas.length, 0);   // y la clave de la IA no se usó
});

test('coordinación puede esconderle la pestaña a una persona y entonces tampoco entra por la puerta de atrás', () => {
  const d = entorno();
  d.repo.hojas.permisos = [{ dni: BELEN.dni, ocultas: 'entre' }];
  assert.equal(pedir(d, BELEN, { accion: 'entr_atletas' }).error, 'prohibido');
  assert.equal(pedir(d, LEO, { accion: 'entr_atletas' }).ok, true);
});

// ---------- Atletas ----------

test('todos los profes ven a todos los atletas, venga de quien venga la carga', () => {
  const d = entorno();
  guardar(d, BELEN, ficha);
  guardar(d, LEO, { ...ficha, nombre: 'Maximiliano Elvera' });
  const lista = pedir(d, KINE, { accion: 'entr_atletas' }).data.atletas;
  assert.deepEqual(lista.map(a => a.nombre), ['Fernando Kosovsky', 'Maximiliano Elvera']);
  assert.equal(lista[0].creado_por, 'Belén');
  assert.equal(lista[1].creado_por, 'Leo');
  assert.equal(lista[0].lesiones, 'Cirugía de rodilla 2019');
});

test('un atleta nuevo necesita nombre y el nivel tiene que ser uno de los cinco', () => {
  const d = entorno();
  assert.equal(guardar(d, BELEN, { ...ficha, nombre: '' }).error, 'datos_invalidos');
  assert.equal(guardar(d, BELEN, { ...ficha, nombre: 'A' }).error, 'datos_invalidos');
  assert.equal(guardar(d, BELEN, { ...ficha, nivel: 'Crack' }).error, 'datos_invalidos');
  assert.equal(guardar(d, BELEN, null).error, 'datos_invalidos');
  assert.equal(d.repo.hojas.entr_atletas, undefined);
  const ok = guardar(d, BELEN, ficha);
  assert.match(ok.data.atleta.id, /^at-/);
  assert.equal(ok.data.atleta.nivel, 'Intermedio');
});

test('al corregir la ficha solo cambia lo que llega: no se pierden los tests ni las métricas', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  pedir(d, BELEN, { accion: 'entr_atleta_guardar', atleta: { id, tests: [{ type: 'VAM', result: '16', date: '2026-11-01', notes: '' }], metricas: [{ semana: 'S1', lun: '5', mie: '6', dom: '10', fc: '52' }] } });
  const r = guardar(d, LEO, { id, peso: '76' });
  assert.equal(r.ok, true);
  assert.equal(r.data.atleta.peso, '76');
  assert.equal(r.data.atleta.nombre, 'Fernando Kosovsky');
  assert.equal(r.data.atleta.tests.length, 1);
  assert.equal(r.data.atleta.metricas[0].dom, '10');
  assert.equal(r.data.atleta.actualizado_por, 'Leo');
  assert.equal(r.data.atleta.creado_por, 'Belén');
  assert.equal(guardar(d, LEO, { id, nombre: '' }).error, 'datos_invalidos');   // si manda el nombre, no puede vaciarlo
});

test('si otra persona cambió la ficha mientras tanto, avisa en vez de pisarla', () => {
  const d = entorno();
  const a = guardar(d, BELEN, ficha).data.atleta;
  d.t += 60000;
  assert.equal(guardar(d, LEO, { id: a.id, peso: '75' }, { base: a.actualizado }).ok, true);
  d.t += 60000;
  assert.equal(guardar(d, BELEN, { id: a.id, peso: '99' }, { base: a.actualizado }).error, 'entr_conflicto');   // Belén tenía la versión vieja
  assert.equal(pedir(d, BELEN, { accion: 'entr_atletas' }).data.atletas[0].peso, '75');
});

test('un atleta que no existe no se puede editar y los datos se acotan', () => {
  const d = entorno();
  assert.equal(guardar(d, BELEN, { id: 'at-nope', peso: '70' }).error, 'no_existe');
  const largo = guardar(d, BELEN, { ...ficha, lesiones: 'x'.repeat(5000) }).data.atleta;
  assert.equal(largo.lesiones.length, 2000);
  const id = largo.id;
  assert.equal(guardar(d, BELEN, { id, metricas: Array.from({ length: 600 }, () => ({ semana: 'S' })) }).error, 'datos_invalidos');
  assert.equal(guardar(d, BELEN, { id, tests: 'no es lista' }).error, 'datos_invalidos');
  const limpio = guardar(d, BELEN, { id, metricas: [{ semana: 'S1', lun: '5', raro: '<script>alert(1)</script>' }] }).data.atleta.metricas[0];
  assert.equal(limpio.raro, undefined);   // lo que no es de la métrica no se guarda
});

test('borrar oculta al atleta sin perderlo: lo borra quien lo cargó o coordinación', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  assert.equal(pedir(d, LEO, { accion: 'entr_atleta_borrar', id }).error, 'prohibido');   // otro profe, no
  assert.equal(pedir(d, BELEN, { accion: 'entr_atleta_borrar', id }).ok, true);
  assert.equal(pedir(d, LEO, { accion: 'entr_atletas' }).data.atletas.length, 0);
  assert.equal(d.repo.hojas.entr_atletas[0].borrado, '1');   // sigue en la planilla
  assert.equal(guardar(d, LEO, { id, peso: '70' }).error, 'no_existe');
  const otro = guardar(d, LEO, { ...ficha, nombre: 'Otra Persona' }).data.atleta.id;
  assert.equal(pedir(d, LUCIA, { accion: 'entr_atleta_borrar', id: otro }).ok, true);   // coordinación borra cualquiera
});

// ---------- Planes ----------

test('se guarda el plan de un atleta y todos lo ven, el más nuevo primero', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  const p1 = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: PLAN, dep: 'Running', obj: '10 km', nivel: 'Intermedio' } });
  assert.equal(p1.ok, true);
  assert.match(p1.data.plan.id, /^pl-/);
  d.t += 3600000;
  pedir(d, LEO, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: PLAN + '\nPR | 5\' | otra cosa más' } });
  const lista = pedir(d, KINE, { accion: 'entr_planes', atleta_id: id }).data.planes;
  assert.equal(lista.length, 2);
  assert.equal(lista[0].por, 'Leo');
  assert.equal(lista[1].dep, 'Running');
  const a = pedir(d, KINE, { accion: 'entr_atletas' }).data.atletas[0];
  assert.equal(a.n_planes, 2);
  assert.equal(a.ultimo_plan, '2026-12-07');
});

test('un doble toque en Guardar no duplica el plan', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  const a = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: PLAN } }).data.plan.id;
  const b = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: PLAN } }).data.plan.id;
  assert.equal(a, b);
  assert.equal(d.repo.hojas.entr_planes.length, 1);
  assert.equal(pedir(d, BELEN, { accion: 'entr_atletas' }).data.atletas[0].n_planes, 1);
});

test('el plan se guarda solo como texto y se puede corregir', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  const guardado = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: PLAN, html: '<img src=x onerror=alert(1)>' } }).data.plan;
  assert.equal(Object.keys(d.repo.hojas.entr_planes[0]).includes('html'), false);   // nunca se guarda HTML
  const corregido = pedir(d, LEO, { accion: 'entr_plan_guardar', atleta_id: id, plan: { id: guardado.id, txt: PLAN + '\nNOTA | ojo con la rodilla' } });
  assert.equal(corregido.ok, true);
  assert.equal(d.repo.hojas.entr_planes.length, 1);
  assert.match(d.repo.hojas.entr_planes[0].txt, /ojo con la rodilla/);
  assert.equal(d.repo.hojas.entr_planes[0].por_nombre, 'Leo');
});

test('un plan no se guarda vacío, ni demasiado largo, ni para un atleta que no existe', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  assert.equal(pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: '  ' } }).error, 'datos_invalidos');
  assert.equal(pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: 'x'.repeat(46000) } }).error, 'entr_plan_largo');
  assert.equal(pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: 'at-nope', plan: { txt: PLAN } }).error, 'no_existe');
  assert.equal(pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { id: 'pl-nope', txt: PLAN } }).error, 'no_existe');
  assert.equal(d.repo.hojas.entr_planes, undefined);
});

test('borrar un plan lo oculta y actualiza la cuenta: lo borra quien lo hizo o coordinación', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  const plan = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: PLAN } }).data.plan.id;
  assert.equal(pedir(d, LEO, { accion: 'entr_plan_borrar', id: plan }).error, 'prohibido');
  assert.equal(pedir(d, BELEN, { accion: 'entr_plan_borrar', id: plan }).ok, true);
  assert.equal(pedir(d, LEO, { accion: 'entr_planes', atleta_id: id }).data.planes.length, 0);
  assert.equal(pedir(d, LEO, { accion: 'entr_atletas' }).data.atletas[0].n_planes, 0);
  assert.equal(d.repo.hojas.entr_planes[0].borrado, '1');
  assert.equal(pedir(d, BELEN, { accion: 'entr_plan_borrar', id: plan }).error, 'no_existe');
});

// ---------- La IA ----------

const CHAT = { accion: 'entr_ia', ruta: 'chat', cuerpo: { model: 'llama-3.3-70b-versatile', max_tokens: 3000, temperature: 0.6, messages: [{ role: 'system', content: 'sos un profe' }, { role: 'user', content: 'armá un plan' }] } };

test('la IA responde con la clave del club y la clave nunca vuelve al navegador', () => {
  const d = entorno();
  const r = pedir(d, BELEN, CHAT);
  assert.equal(r.ok, true);
  assert.equal(r.data.estado, 200);
  assert.match(r.data.cuerpo, /hola/);
  assert.equal(JSON.stringify(r).includes('gsk_clave_de_prueba'), false);
  assert.equal(d.llamadas.length, 1);
  assert.equal(d.llamadas[0].url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(d.llamadas[0].o.headers.Authorization, 'Bearer gsk_clave_de_prueba');
  assert.equal(d.llamadas[0].o.method, 'post');
});

test('a Groq solo llegan los campos que usa la app y con tope: la clave no sirve para otra cosa', () => {
  const d = entorno();
  const r = pedir(d, BELEN, { accion: 'entr_ia', ruta: 'chat', cuerpo: { ...CHAT.cuerpo, max_tokens: 999999, stream: true, tools: [{ x: 1 }], n: 50, user: 'otro' } });
  assert.equal(r.ok, true);
  const enviado = JSON.parse(d.llamadas[0].o.body);
  assert.deepEqual(Object.keys(enviado).sort(), ['max_tokens', 'messages', 'model', 'temperature']);
  assert.equal(enviado.max_tokens, 6000);
  assert.deepEqual(enviado.messages[1], { role: 'user', content: 'armá un plan' });
  // rutas, roles y tamaños fuera de lo permitido
  assert.equal(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'audio/transcriptions', cuerpo: CHAT.cuerpo }).error, 'datos_invalidos');
  assert.equal(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'constructor', cuerpo: CHAT.cuerpo }).error, 'datos_invalidos');
  assert.equal(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'chat', cuerpo: { ...CHAT.cuerpo, messages: [{ role: 'tool', content: 'x' }] } }).error, 'datos_invalidos');
  assert.equal(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'chat', cuerpo: { ...CHAT.cuerpo, messages: [{ role: 'user', content: 'x'.repeat(61000) }] } }).error, 'datos_invalidos');
  assert.equal(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'chat', cuerpo: { ...CHAT.cuerpo, messages: Array(21).fill({ role: 'user', content: 'x' }) } }).error, 'datos_invalidos');
  assert.equal(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'chat', cuerpo: { ...CHAT.cuerpo, model: 'm'.repeat(100) } }).error, 'datos_invalidos');
  assert.equal(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'chat' }).error, 'datos_invalidos');
  // la continuación de un plan largo (sistema + pedido + 8 vueltas de ida y vuelta) sí tiene que pasar
  const vueltas = [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }];
  for (let i = 0; i < 8; i++) vueltas.push({ role: 'assistant', content: 'a' }, { role: 'user', content: 'c' });
  assert.equal(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'chat', cuerpo: { ...CHAT.cuerpo, messages: vueltas } }).ok, true);
  assert.equal(d.llamadas.length, 2);   // ninguno de los rechazados llegó a Groq
});

test('la lista de modelos se pide con GET y sin cuerpo', () => {
  const d = entorno();
  assert.equal(pedir(d, LEO, { accion: 'entr_ia', ruta: 'models' }).ok, true);
  assert.equal(d.llamadas[0].url, 'https://api.groq.com/openai/v1/models');
  assert.equal(d.llamadas[0].o.method, 'get');
  assert.equal(d.llamadas[0].o.body, undefined);
});

test('un 429 de Groq vuelve tal cual: el navegador lee de ahí cuánto esperar', () => {
  const cuerpo = JSON.stringify({ error: { message: 'Rate limit reached for model on tokens per minute (TPM): Limit 8000, Used 5981, Requested 2600. Please try again in 8.1s.' } });
  const d = entorno({ http: () => ({ status: 429, cuerpo }) });
  const r = pedir(d, BELEN, CHAT);
  assert.equal(r.ok, true);
  assert.equal(r.data.estado, 429);
  assert.equal(r.data.cuerpo, cuerpo);
});

test('sin clave cargada o sin conexión, avisa con un código claro', () => {
  assert.equal(pedir(entorno({ clave: '' }), BELEN, CHAT).error, 'ia_sin_clave');
  const caido = entorno({ http: () => { throw new Error('DNS'); } });
  assert.equal(pedir(caido, BELEN, CHAT).error, 'ia_sin_conexion');
});

test('la IA no espera turno: es de lectura y no deja a recepción esperando', () => {
  const lectura = L.accionesDeLectura();
  for (const a of ['entr_atletas', 'entr_planes', 'entr_ia']) assert.ok(lectura.includes(a), a);
  for (const a of ['entr_atleta_guardar', 'entr_atleta_borrar', 'entr_plan_guardar', 'entr_plan_borrar']) assert.ok(!lectura.includes(a), a);
});

// ---------- La clave de la IA: la carga administración y nunca vuelve a salir ----------

const CLAVE_NUEVA = 'gsk_' + 'AbCd1234'.repeat(5) + 'WXYZ';
const guardarClave = (d, u, clave) => pedir(d, u, { accion: 'entr_clave_guardar', clave });

test('solo administración ve y toca la clave: ni coordinación, ni profes, ni recepción', () => {
  const d = entorno();
  for (const u of [LUCIA, BELEN, KINE, ANA, MIXTA]) {
    for (const req of [{ accion: 'entr_clave_estado' }, { accion: 'entr_clave_guardar', clave: CLAVE_NUEVA }, { accion: 'entr_clave_borrar' }, { accion: 'entr_clave_probar' }]) {
      assert.equal(pedir(d, u, req).error, 'prohibido', u.nombre + ' ' + req.accion);
    }
  }
  assert.equal(d.guardadas.length, 0);   // y no se escribió nada
  assert.equal(L.manejar({ accion: 'entr_clave_estado', token: 'x' }, d).error, 'sin_sesion');
});

test('la clave se guarda, se usa enseguida y la respuesta no la trae completa', () => {
  const d = entorno({ clave: '' });
  assert.equal(pedir(d, EMA, { accion: 'entr_clave_estado' }).data.puesta, false);
  assert.equal(pedir(d, BELEN, CHAT).error, 'ia_sin_clave');
  const r = guardarClave(d, EMA, '  ' + CLAVE_NUEVA + '  ');
  assert.equal(r.ok, true);
  assert.deepEqual({ puesta: r.data.puesta, termina_en: r.data.termina_en, por: r.data.por }, { puesta: true, termina_en: 'WXYZ', por: 'Emanuel' });
  assert.equal(JSON.stringify(r).includes(CLAVE_NUEVA), false);
  assert.equal(JSON.stringify(r).includes(CLAVE_NUEVA.slice(0, 20)), false);
  assert.equal(d.props.GROQ_KEY, CLAVE_NUEVA);   // se guardó sin los espacios
  assert.ok(pedir(d, EMA, { accion: 'entr_clave_estado' }).data.ts.startsWith('2026-12-07'));
  // un profe ya puede generar, y el servidor usa la clave nueva
  assert.equal(pedir(d, BELEN, CHAT).ok, true);
  assert.equal(d.llamadas[0].o.headers.Authorization, 'Bearer ' + CLAVE_NUEVA);
});

test('cambiar la clave reemplaza la anterior', () => {
  const d = entorno();
  guardarClave(d, EMA, CLAVE_NUEVA);
  pedir(d, BELEN, CHAT);
  assert.equal(d.llamadas[0].o.headers.Authorization, 'Bearer ' + CLAVE_NUEVA);
  assert.equal(pedir(d, EMA, { accion: 'entr_clave_estado' }).data.termina_en, 'WXYZ');
});

test('algo que no parece una clave de Groq no se guarda', () => {
  const d = entorno({ clave: '' });
  for (const mala of ['', 'hola', 'gsk_', 'gsk_corta', 'gsk_' + 'a'.repeat(19), 'sk-' + 'a'.repeat(40), 'gsk_' + 'a'.repeat(20) + ' ' + 'b'.repeat(10), 'gsk_' + 'a'.repeat(20) + '"><script>1</script>', 'gsk_' + 'a'.repeat(200), 'gsk_' + 'a'.repeat(20) + '\n' + 'b'.repeat(10)]) {
    assert.equal(guardarClave(d, EMA, mala).error, 'ia_clave_invalida', JSON.stringify(mala).slice(0, 40));
  }
  assert.equal(guardarClave(d, EMA, undefined).error, 'ia_clave_invalida');
  assert.equal(d.guardadas.length, 0);
  assert.equal(d.props.GROQ_KEY, undefined);
});

test('quitar la clave la borra del servidor y la IA deja de funcionar', () => {
  const d = entorno();
  assert.equal(pedir(d, EMA, { accion: 'entr_clave_borrar' }).data.puesta, false);
  assert.equal(d.props.GROQ_KEY, undefined);
  assert.equal(d.props.GROQ_KEY_POR, undefined);
  assert.equal(pedir(d, BELEN, CHAT).error, 'ia_sin_clave');
});

test('probar la conexión devuelve solo el estado y cuántos modelos hay, nunca el cuerpo ni la clave', () => {
  const d = entorno({ http: (url, o) => { d.llamadas.push({ url, o }); return { status: 200, cuerpo: JSON.stringify({ data: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], eco: o.headers.Authorization }) }; } });
  const r = pedir(d, EMA, { accion: 'entr_clave_probar' });
  assert.deepEqual(r.data, { estado: 200, modelos: 3 });
  assert.equal(JSON.stringify(r).includes('gsk_'), false);
  assert.equal(d.llamadas[0].url, 'https://api.groq.com/openai/v1/models');
  const rechazada = entorno({ http: () => ({ status: 401, cuerpo: '{"error":{"message":"Invalid API Key"}}' }) });
  assert.deepEqual(pedir(rechazada, EMA, { accion: 'entr_clave_probar' }).data, { estado: 401, modelos: 0 });
  assert.equal(pedir(entorno({ clave: '' }), EMA, { accion: 'entr_clave_probar' }).error, 'ia_sin_clave');
  assert.equal(pedir(entorno({ http: () => { throw new Error('DNS'); } }), EMA, { accion: 'entr_clave_probar' }).error, 'ia_sin_conexion');
});

test('la clave completa no aparece en ninguna respuesta, hoja ni error, pase lo que pase', () => {
  const d = entorno({ clave: '' });
  const vistos = [];
  const anotar = r => { vistos.push(JSON.stringify(r)); return r; };
  anotar(guardarClave(d, EMA, CLAVE_NUEVA));
  anotar(pedir(d, EMA, { accion: 'entr_clave_estado' }));
  anotar(pedir(d, EMA, { accion: 'entr_clave_probar' }));
  anotar(pedir(d, BELEN, CHAT));
  anotar(pedir(d, BELEN, { accion: 'entr_ia', ruta: 'models' }));
  anotar(pedir(d, ANA, { accion: 'entr_clave_estado' }));
  anotar(pedir(d, EMA, { accion: 'entr_atletas' }));
  const caido = entorno({ http: () => { throw new Error('falló con la clave ' + CLAVE_NUEVA); } });
  guardarClave(caido, EMA, CLAVE_NUEVA);
  anotar(pedir(caido, BELEN, CHAT));   // el error de conexión no arrastra el mensaje original
  for (const v of vistos) assert.equal(v.includes(CLAVE_NUEVA), false, v.slice(0, 120));
  assert.equal(JSON.stringify(d.repo.hojas).includes(CLAVE_NUEVA), false);
  assert.equal(JSON.stringify(caido.repo.hojas).includes(CLAVE_NUEVA), false);
});

test('guardar y quitar la clave esperan turno; mirar y probar no', () => {
  const lectura = L.accionesDeLectura();
  for (const a of ['entr_clave_estado', 'entr_clave_probar']) assert.ok(lectura.includes(a), a);
  for (const a of ['entr_clave_guardar', 'entr_clave_borrar']) assert.ok(!lectura.includes(a), a);
});

test('plan enviado por WhatsApp: se marca, se desmarca y la PC ve los planes de socios de MOVE sin el texto', () => {
  const d = entorno();
  const id = guardar(d, BELEN, ficha).data.atleta.id;
  const plan = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: id, plan: { txt: PLAN, dep: 'Caminata', obj: 'pasos', nivel: 'Intermedio' } }).data.plan;
  assert.equal(plan.enviado, '');
  assert.equal(pedir(d, ANA, { accion: 'entr_plan_enviado', id: plan.id }).error, 'prohibido');   // recepción no
  // sin socio de MOVE vinculado no hay nada para la PC; con la clave equivocada, tampoco
  assert.equal(L.manejar({ accion: 'entr_planes_pc', clave: 'mal' }, d).error, 'clave');
  assert.deepEqual(L.manejar({ accion: 'entr_planes_pc', clave: PROPS.CLAVE_CARGA }, d).data.planes, []);
  d.repo.hojas.entr_atletas[0].move_id = '77';
  let pc = L.manejar({ accion: 'entr_planes_pc', clave: PROPS.CLAVE_CARGA }, d).data.planes;
  assert.deepEqual([pc.length, pc[0].socio_id, pc[0].enviado, pc[0].txt], [1, '77', '', undefined]);
  const r = pedir(d, LEO, { accion: 'entr_plan_enviado', id: plan.id });
  assert.equal(r.ok, true);
  assert.equal(r.data.plan.enviado_por, 'Leo');
  pc = L.manejar({ accion: 'entr_planes_pc', clave: PROPS.CLAVE_CARGA }, d).data.planes;
  assert.notEqual(pc[0].enviado, '');
  assert.equal(pedir(d, LEO, { accion: 'entr_plan_enviado', id: plan.id, quitar: true }).data.plan.enviado, '');
});
