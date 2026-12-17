const test = require('node:test');
const assert = require('node:assert');
const { crearCliente } = require('../web/api.js');

function almacenFalso() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m };
}

// fetch de prueba: responde con la función `servidor(cuerpo)`; si devuelve 'RED' simula sin conexión
function fetchFalso(servidor) {
  const pedidos = [];
  const f = async (url, opciones) => {
    const cuerpo = JSON.parse(opciones.body);
    pedidos.push(cuerpo);
    const r = servidor(cuerpo);
    if (r === 'RED') throw new TypeError('Failed to fetch');
    return { json: async () => r };
  };
  f.pedidos = pedidos;
  return f;
}

test('llamar manda POST text/plain con el token y devuelve data', async () => {
  let opciones;
  const fetch = async (url, o) => { opciones = o; return { json: async () => ({ ok: true, data: 7 }) }; };
  const c = crearCliente({ url: 'https://x/exec', fetch, almacen: almacenFalso() });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  assert.equal(await c.llamar('mis_tareas'), 7);
  assert.equal(opciones.method, 'POST');
  assert.match(opciones.headers['Content-Type'], /^text\/plain/);
  assert.deepEqual(JSON.parse(opciones.body), { accion: 'mis_tareas', token: 'tk' });
});

test('error del servidor → excepción con código; sin_sesion borra la sesión', async () => {
  const almacen = almacenFalso();
  const c = crearCliente({ url: 'u', fetch: fetchFalso(() => ({ ok: false, error: 'sin_sesion' })), almacen });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  await assert.rejects(c.llamar('mis_tareas'), e => e.codigo === 'sin_sesion');
  assert.equal(c.sesion(), null);
});

test('sin conexión → código red', async () => {
  const c = crearCliente({ url: 'u', fetch: fetchFalso(() => 'RED'), almacen: almacenFalso() });
  await assert.rejects(c.llamar('login'), e => e.codigo === 'red');
});

test('marcar sin conexión queda en cola y se envía después, una sola vez', async () => {
  let conectado = false;
  const fetch = fetchFalso(() => (conectado ? { ok: true, data: {} } : 'RED'));
  const almacen = almacenFalso();
  const c = crearCliente({ url: 'u', fetch, almacen });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  const r = await c.marcar({ tarea_id: 'T1', canal: 'LL', resultado: 'RESERVA' });
  assert.equal(r.enviada, false);
  assert.equal(c.pendientesDeEnvio(), 1);
  // la cola sobrevive a recargar la página
  const c2 = crearCliente({ url: 'u', fetch, almacen });
  assert.equal(c2.pendientesDeEnvio(), 1);
  conectado = true;
  await c2.enviarCola();
  assert.equal(c2.pendientesDeEnvio(), 0);
  const marcas = fetch.pedidos.filter(p => p.accion === 'marcar');
  assert.ok(marcas.every(p => p.id_marca === marcas[0].id_marca && p.token === 'tk'));
});

test('cola: error definitivo descarta, ocupado conserva y corta', async () => {
  const respuestas = { T1: { ok: false, error: 'no_existe' }, T2: { ok: false, error: 'ocupado' }, T3: { ok: true, data: {} } };
  const fetch = fetchFalso(p => respuestas[p.tarea_id]);
  const c = crearCliente({ url: 'u', fetch, almacen: almacenFalso(), esperar: () => Promise.resolve() });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  for (const t of ['T1', 'T2', 'T3']) await c.marcar({ tarea_id: t, canal: 'LL', resultado: 'RESERVA' });
  // T1 se descartó, T2 quedó (ocupado) y T3 espera detrás de T2
  assert.equal(c.pendientesDeEnvio(), 2);
  respuestas.T2 = { ok: true, data: {} };
  const r = await c.enviarCola();
  assert.equal(c.pendientesDeEnvio(), 0);
  assert.deepEqual(r.descartadas, []);
});

test('cola: 5 marcas seguidas son 5 pedidos, y la rechazada se le informa a quien la hizo', async () => {
  const fetch = fetchFalso(p => (p.tarea_id === 'T3' ? { ok: false, error: 'prohibido' } : { ok: true, data: {} }));
  const c = crearCliente({ url: 'u', fetch, almacen: almacenFalso() });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  const r = await Promise.all(['T1', 'T2', 'T3', 'T4', 'T5'].map(t => c.marcar({ tarea_id: t, canal: 'LL', resultado: 'RESERVA' })));
  assert.equal(fetch.pedidos.length, 5);
  assert.deepEqual(r.map(x => x.enviada), [true, true, false, true, true]);
  assert.equal(r[2].descartadas[0].error, 'prohibido');
  assert.equal(c.pendientesDeEnvio(), 0);
});

test('cola: descartadas se informan', async () => {
  const c = crearCliente({ url: 'u', fetch: fetchFalso(() => ({ ok: false, error: 'prohibido' })), almacen: almacenFalso() });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  const r = await c.marcar({ tarea_id: 'T9', canal: 'LL', resultado: 'RESERVA' });
  assert.equal(r.enviada, false);
  assert.equal(r.descartadas.length, 1);
  assert.equal(r.descartadas[0].error, 'prohibido');
});

test('mensaje en castellano para cada código', () => {
  const { mensaje } = require('../web/api.js');
  for (const k of ['credenciales', 'bloqueado', 'pin_invalido', 'sin_sesion', 'prohibido', 'datos_invalidos', 'no_existe', 'red', 'ocupado', 'interno', 'debe_cambiar_pin'])
    assert.ok(mensaje(k).length > 10, k);
  assert.ok(mensaje('raro').length > 10);
});

test('una sesión incompleta vuelve a la pantalla de entrada', () => {
  const c = crearCliente({ url: 'u', fetch: fetchFalso(() => ({ ok: true, data: {} })), almacen: almacenFalso() });
  [{}, { token: 'tk' }, { token: 'tk', nombre: 'Ana' }, { token: 'tk', nombre: 'Ana', roles: [] }].forEach(s => {
    c.guardarSesion(s);
    assert.equal(c.sesion(), null);
  });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  assert.equal(c.sesion().nombre, 'Ana');
});

test('ocupado: reintenta solo y sigue sin que la persona haga nada', async () => {
  let n = 0;
  const esperas = [];
  const fetch = fetchFalso(() => (++n < 3 ? { ok: false, error: 'ocupado' } : { ok: true, data: { listo: 1 } }));
  const c = crearCliente({ url: 'u', fetch, almacen: almacenFalso(), esperar: ms => { esperas.push(ms); return Promise.resolve(); } });
  assert.deepEqual(await c.llamar('login', {}), { listo: 1 });
  assert.equal(n, 3);
  assert.equal(esperas.length, 2);
  assert.ok(esperas[1] > esperas[0]);
});

test('ocupado: después de los reintentos avisa', async () => {
  const fetch = fetchFalso(() => ({ ok: false, error: 'ocupado' }));
  const c = crearCliente({ url: 'u', fetch, almacen: almacenFalso(), esperar: () => Promise.resolve() });
  await assert.rejects(c.llamar('login', {}), e => e.codigo === 'ocupado');
  assert.equal(fetch.pedidos.length, 3);
});

test('los otros errores no se reintentan', async () => {
  const fetch = fetchFalso(() => ({ ok: false, error: 'interno' }));
  const c = crearCliente({ url: 'u', fetch, almacen: almacenFalso(), esperar: () => Promise.resolve() });
  await assert.rejects(c.llamar('login', {}), e => e.codigo === 'interno');
  assert.equal(fetch.pedidos.length, 1);
});

test('un pedido colgado se corta y no se repite solo', async () => {
  let llamadas = 0;
  const fetch = (u, o) => { llamadas++; return new Promise((res, rej) => o.signal.addEventListener('abort', () => rej(new Error('abort')))); };
  const c = crearCliente({ url: 'u', fetch, almacen: almacenFalso(), limiteMs: 5 });
  await assert.rejects(c.llamar('marcar', {}), e => e.codigo === 'demora');
  assert.equal(llamadas, 1);
});

test('una marca cortada por demora queda en la cola', async () => {
  const fetch = (u, o) => new Promise((res, rej) => o.signal.addEventListener('abort', () => rej(new Error('abort'))));
  const c = crearCliente({ url: 'u', fetch, almacen: almacenFalso(), limiteMs: 5 });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  const r = await c.marcar({ tarea_id: 'T1', canal: 'LL', resultado: 'RESERVA' });
  assert.equal(r.enviada, false);
  assert.equal(c.pendientesDeEnvio(), 1);
});

test('los mensajes de demora no prometen lo que no pasa', () => {
  const { mensaje } = require('../web/api.js');
  for (const k of ['ocupado', 'demora', 'interno']) assert.ok(!/reintenta solo/i.test(mensaje(k)), k);
  assert.ok(mensaje('demora').length > 10);
});

test('lecturas idénticas en camino se juntan en un solo pedido; las escrituras no', async () => {
  const fetch = fetchFalso(() => ({ ok: true, data: 1 }));
  const c = crearCliente({ url: 'u', fetch, almacen: almacenFalso() });
  c.guardarSesion({ token: 'tk', nombre: 'Ana', roles: ['recepcion'] });
  await Promise.all([c.llamar('mis_tareas'), c.llamar('mis_tareas'), c.llamar('mis_tareas')]);
  assert.equal(fetch.pedidos.length, 1);
  await c.llamar('mis_tareas');
  assert.equal(fetch.pedidos.length, 2);
  await Promise.all([c.llamar('marcar', { id: 1 }), c.llamar('marcar', { id: 1 })]);
  assert.equal(fetch.pedidos.length, 4);
});
