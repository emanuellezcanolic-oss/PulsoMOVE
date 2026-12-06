// Lista de precios de recepción (Precios.js). Precios inventados: el repositorio no trae cifras reales de ninguna sede salvo la carga inicial de Bariloche.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const ADMIN = usuario({ dni: '40000001', nombre: 'Admin Prueba', roles: 'recepcion,coordinador,admin', sede: 'bolson' });
const EDITORA = usuario({ dni: '40000002', nombre: 'Editora Prueba', roles: 'recepcion', sede: 'bariloche' });
const COORD = usuario({ dni: '40000005', nombre: 'Coord Prueba', roles: 'recepcion,coordinador', sede: 'bolson' });
const REC = usuario({ dni: '40000003', nombre: 'Recep Prueba', roles: 'recepcion', sede: 'bariloche' });
const PROFE = usuario({ dni: '40000004', nombre: 'Profe Prueba', roles: 'profe', sede: 'bolson' });

const entorno = (extra = {}) => depsFalsas({ repo: repoFalso({ usuarios: [ADMIN, EDITORA, REC, PROFE, COORD], ...extra }), hoy: '2026-12-05', ahora: Date.parse('2026-12-05T15:00:00Z') });
const pedir = (d, req) => L.manejar(req, d);
const entrar = (d, dni) => pedir(d, { accion: 'login', dni, pin: '4831' }).data.token;
const con = () => entorno({ precios_config: [{ clave: 'editores', valor: EDITORA.dni }] });
const nuevo = { categoria: 'Bebidas', nombre: 'Agua 500 ml', variantes: [{ n: 'Precio', v: 900 }], sede: 'bariloche' };

test('recepción ve los precios de su sede pero no puede editar', () => {
  const d = con();
  const t = entrar(d, REC.dni);
  const r = pedir(d, { accion: 'precios_ver', token: t }).data;
  assert.equal(r.sede, 'bariloche');
  assert.equal(r.puede_editar, false);
  assert.equal(r.personas, undefined, 'la lista de personas es de administración');
  assert.equal(pedir(d, { accion: 'precios_guardar', token: t, ...nuevo }).error, 'prohibido');
  assert.equal(pedir(d, { accion: 'precios_inicial', token: t }).error, 'prohibido');
});

test('un profe no ve la lista de precios', () => {
  const d = con();
  assert.equal(pedir(d, { accion: 'precios_ver', token: entrar(d, PROFE.dni) }).error, 'prohibido');
});

test('solo el editor designado guarda, cambia y borra; el resto de la gente los lee', () => {
  const d = con();
  const te = entrar(d, EDITORA.dni);
  const g = pedir(d, { accion: 'precios_guardar', token: te, ...nuevo });
  assert.ok(g.ok, JSON.stringify(g));
  assert.equal(g.data.puede_editar, true);
  const id = g.data.items[0].id;
  assert.deepEqual(g.data.items[0].variantes, [{ n: 'Precio', v: 900 }]);
  assert.equal(g.data.items[0].por, 'Editora Prueba');
  assert.ok(pedir(d, { accion: 'precios_guardar', token: te, ...nuevo, id, variantes: [{ n: 'Efectivo', v: 950 }, { n: 'Tarjeta', v: 1000 }] }).ok);
  assert.equal(d.repo.hojas.precios.length, 1, 'cambiar no duplica');
  const lee = pedir(d, { accion: 'precios_ver', token: entrar(d, REC.dni), sede: 'bariloche' }).data;
  assert.deepEqual(lee.items[0].variantes.map(v => v.v), [950, 1000]);
  assert.equal(pedir(d, { accion: 'precios_borrar', token: entrar(d, REC.dni), id, sede: 'bariloche' }).error, 'prohibido');
  assert.ok(pedir(d, { accion: 'precios_borrar', token: te, id, sede: 'bariloche' }).ok);
  assert.equal(d.repo.hojas.precios.length, 0);
});

test('administración y coordinación editan sin que nadie las designe', () => {
  const d = entorno();
  for (const u of [ADMIN, COORD]) {
    const r = pedir(d, { accion: 'precios_guardar', token: entrar(d, u.dni), ...nuevo, nombre: 'Artículo de ' + u.nombre });
    assert.ok(r.ok, u.nombre);
    assert.equal(r.data.puede_editar, true);
  }
  assert.equal(d.repo.hojas.precios.length, 2);
  assert.equal(pedir(d, { accion: 'precios_guardar', token: entrar(d, EDITORA.dni), ...nuevo }).error, 'prohibido', 'recepción común no, salvo que la sumen');
});

test('quien solo lee ve únicamente las sedes que tienen lista (hoy, Bariloche)', () => {
  const d = entorno();
  pedir(d, { accion: 'precios_guardar', token: entrar(d, COORD.dni), ...nuevo });
  const rec = pedir(d, { accion: 'precios_ver', token: entrar(d, REC.dni), sede: 'bolson' }).data;
  assert.equal(rec.sede, 'bariloche', 'la sede pedida no tiene lista: se abre la que sí');
  assert.deepEqual(rec.sedes, ['bariloche']);
  assert.equal(rec.hay_inicial, false);
  assert.deepEqual(pedir(d, { accion: 'precios_ver', token: entrar(d, COORD.dni) }).data.sedes, ['bariloche', 'bolson', 'puelo'], 'quien edita ve todas');
});

test('datos inválidos: sin precio, precio negativo o sede inventada', () => {
  const d = con();
  const te = entrar(d, EDITORA.dni);
  assert.equal(pedir(d, { accion: 'precios_guardar', token: te, ...nuevo, variantes: [] }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'precios_guardar', token: te, ...nuevo, variantes: [{ n: 'x', v: -5 }] }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'precios_guardar', token: te, ...nuevo, sede: 'marte' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'precios_guardar', token: te, ...nuevo, nombre: '' }).error, 'datos_invalidos');
});

test('administración designa quién edita; nadie más puede', () => {
  const d = entorno();
  assert.equal(pedir(d, { accion: 'precios_guardar', token: entrar(d, EDITORA.dni), ...nuevo }).error, 'prohibido', 'sin editores, nadie edita');
  assert.equal(pedir(d, { accion: 'precios_editores_guardar', token: entrar(d, REC.dni), dnis: [REC.dni] }).error, 'prohibido');
  const r = pedir(d, { accion: 'precios_editores_guardar', token: entrar(d, ADMIN.dni), dnis: [EDITORA.dni, '99999999'] });
  assert.ok(r.ok);
  assert.deepEqual(r.data.editores, [EDITORA.dni], 'un DNI que no existe se descarta');
  assert.ok(r.data.personas.length >= 4);
  assert.ok(pedir(d, { accion: 'precios_guardar', token: entrar(d, EDITORA.dni), ...nuevo }).ok);
});

test('la carga inicial de Bariloche la pide el editor una sola vez', () => {
  const d = con();
  const te = entrar(d, EDITORA.dni);
  assert.equal(pedir(d, { accion: 'precios_ver', token: te }).data.hay_inicial, true);
  const r = pedir(d, { accion: 'precios_inicial', token: te });
  assert.ok(r.ok);
  assert.equal(r.data.hay_inicial, false);
  assert.ok(r.data.items.length > 40);
  assert.ok(r.data.items.every(x => x.variantes.length && x.variantes.every(v => v.v > 0)));
  const k = r.data.items.find(x => x.nombre === '1 sesión a la semana');
  assert.deepEqual(k.variantes.map(v => v.v), [4000, 4300, 3800]);
  assert.equal(pedir(d, { accion: 'precios_inicial', token: te }).error, 'datos_invalidos', 'no se pisa lo que ya hay');
});

test('cada sede tiene su lista', () => {
  const d = con();
  const te = entrar(d, EDITORA.dni);
  pedir(d, { accion: 'precios_guardar', token: te, ...nuevo });
  assert.equal(pedir(d, { accion: 'precios_ver', token: te, sede: 'bolson' }).data.items.length, 0);
  assert.equal(pedir(d, { accion: 'precios_ver', token: te, sede: 'bariloche' }).data.items.length, 1);
});

test('la carga inicial por clave de la PC deja la lista y no pisa lo que hay', () => {
  const d = entorno();
  d.props.CLAVE_CARGA = 'clave-prueba';
  assert.equal(pedir(d, { accion: 'precios_cargar_inicial', clave: 'mala' }).error, 'clave');
  const r = pedir(d, { accion: 'precios_cargar_inicial', clave: 'clave-prueba' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.ok(r.data.cargados > 40);
  assert.equal(d.repo.hojas.precios.length, r.data.cargados);
  assert.equal(pedir(d, { accion: 'precios_cargar_inicial', clave: 'clave-prueba' }).error, 'datos_invalidos');
});

test('la carga inicial por clave también deja la lista de Lago Puelo, aparte de Bariloche', () => {
  const d = entorno();
  d.props.CLAVE_CARGA = 'clave-prueba';
  assert.ok(pedir(d, { accion: 'precios_cargar_inicial', clave: 'clave-prueba', sede: 'bariloche' }).ok);
  assert.ok(pedir(d, { accion: 'precios_cargar_inicial', clave: 'clave-prueba', sede: 'puelo' }).ok);
  assert.equal(pedir(d, { accion: 'precios_cargar_inicial', clave: 'clave-prueba', sede: 'puelo' }).error, 'datos_invalidos');
  assert.ok(pedir(d, { accion: 'precios_cargar_inicial', clave: 'clave-prueba', sede: 'bolson' }).ok);
  assert.equal(pedir(d, { accion: 'precios_cargar_inicial', clave: 'clave-prueba', sede: 'marte' }).error, 'datos_invalidos');
  const n = d.repo.hojas.precios.filter(x => x.sede === 'puelo').length;
  assert.ok(pedir(d, { accion: 'precios_cargar_inicial', clave: 'clave-prueba', sede: 'puelo', reemplazar: true }).ok);
  assert.equal(d.repo.hojas.precios.filter(x => x.sede === 'puelo').length, n, 'reemplazar no duplica');
  assert.ok(d.repo.hojas.precios.every(x => JSON.parse(x.variantes).every(v => v.v > 0)));
  const ids = d.repo.hojas.precios.map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, 'ids únicos entre sedes');
});
