// Premio a la constancia: combo elegido y consumo por ítem (Api.js: beneficios_combos, beneficio_combo, beneficio_consumo).
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const REC_BAR = usuario({ dni: '40000001', nombre: 'Keila Prueba', roles: 'recepcion', sede: 'bariloche' });
const REC_BOL = usuario({ dni: '40000002', nombre: 'Lucía Prueba', roles: 'recepcion', sede: 'bolson' });
const COORD = usuario({ dni: '40000003', nombre: 'Coord Prueba', roles: 'recepcion,coordinador', sede: 'bolson' });
const PROFE = usuario({ dni: '40000004', nombre: 'Profe Prueba', roles: 'profe', sede: 'bariloche' });

const ben = (id, sede, nombre, extra = {}) => ({ id, ts: '2026-12-08T12:00:00.000Z', tipo: 'constancia', sede, socio_nombre: nombre, nuevo_socio: '', detalle: '14 días con QR en 4 semanas', registra_dni: '', estado: 'aprobada', decide_dni: '1', comentario: '', decidido_en: '2026-12-08T13:00:00.000Z', avisado_dni: '', avisado_en: '', combo: '', consumo: '', ...extra });

const entorno = () => depsFalsas({
  repo: repoFalso({
    usuarios: [REC_BAR, REC_BOL, COORD, PROFE],
    beneficios: [
      ben('1-a', 'bariloche', 'Rosa Medina'),
      ben('2-a', 'bariloche', 'Ana Pérez', { combo: 'relax' }),
      ben('3-a', 'bariloche', 'Pendiente Sinautorizar', { estado: 'pendiente' }),
      { ...ben('4-a', 'bariloche', 'Elena Referida'), tipo: 'referido' },
      ben('5-a', 'bolson', 'Marta Bolsón'),
    ],
  }),
  hoy: '2026-12-09', ahora: Date.parse('2026-12-09T15:00:00Z'),
});
const pedir = (d, req) => L.manejar(req, d);
const entrar = (d, dni) => pedir(d, { accion: 'login', dni, pin: '4831' }).data.token;

test('recepción ve solo los socios autorizados de su sede', () => {
  const d = entorno();
  const r = pedir(d, { accion: 'beneficios_combos', token: entrar(d, REC_BAR.dni) });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.sede, 'bariloche');
  assert.deepEqual(r.data.items.map(x => x.socio_nombre), ['Ana Pérez', 'Rosa Medina'], 'ni los pendientes, ni los referidos, ni los de otra sede');
  assert.deepEqual(r.data.sedes, ['bariloche']);
  assert.equal(r.data.combos.relax.items.join(), 'cafe,botas');
});

test('coordinación elige la sede; recepción no puede mirar otra', () => {
  const d = entorno();
  assert.equal(pedir(d, { accion: 'beneficios_combos', token: entrar(d, COORD.dni), sede: 'bariloche' }).data.sede, 'bolson', 'responsable de sede: solo la suya');
  d.repo.hojas.lectura = [{ dni: COORD.dni, activa: 'true', todas: 'true' }];
  const c = pedir(d, { accion: 'beneficios_combos', token: entrar(d, COORD.dni), sede: 'bariloche' }).data;
  assert.equal(c.sede, 'bariloche');
  assert.equal(c.sedes.length, 3);
  const r = pedir(d, { accion: 'beneficios_combos', token: entrar(d, REC_BAR.dni), sede: 'bolson' }).data;
  assert.equal(r.sede, 'bariloche', 'recepción siempre ve la suya');
});

test('un profe no entra', () => {
  const d = entorno();
  assert.equal(pedir(d, { accion: 'beneficios_combos', token: entrar(d, PROFE.dni) }).error, 'prohibido');
});

test('se elige el combo y se tilda lo retirado, con quién y cuándo', () => {
  const d = entorno();
  const t = entrar(d, REC_BAR.dni);
  assert.ok(pedir(d, { accion: 'beneficio_combo', token: t, id: '1-a', combo: 'energy' }).ok);
  let r = pedir(d, { accion: 'beneficio_consumo', token: t, id: '1-a', item: 'barrita', hecho: true });
  assert.ok(r.ok, JSON.stringify(r));
  const x = r.data.items.find(i => i.id === '1-a');
  assert.equal(x.combo, 'energy');
  assert.equal(x.consumo.length, 1);
  assert.equal(x.consumo[0].item, 'barrita');
  assert.equal(x.consumo[0].nombre, 'Keila Prueba');
  // se puede sumar el suplemento y quitar lo tildado de más
  r = pedir(d, { accion: 'beneficio_consumo', token: t, id: '1-a', item: 'suplemento', hecho: true });
  assert.equal(r.data.items.find(i => i.id === '1-a').consumo.length, 2);
  r = pedir(d, { accion: 'beneficio_consumo', token: t, id: '1-a', item: 'barrita', hecho: false });
  assert.deepEqual(r.data.items.find(i => i.id === '1-a').consumo.map(c => c.item), ['suplemento']);
});

test('no se tilda algo que no es del combo, ni sin combo elegido', () => {
  const d = entorno();
  const t = entrar(d, REC_BAR.dni);
  assert.equal(pedir(d, { accion: 'beneficio_consumo', token: t, id: '1-a', item: 'cafe', hecho: true }).error, 'datos_invalidos', 'sin combo');
  assert.equal(pedir(d, { accion: 'beneficio_consumo', token: t, id: '2-a', item: 'barrita', hecho: true }).error, 'datos_invalidos', 'RELAX no trae barrita');
  assert.ok(pedir(d, { accion: 'beneficio_consumo', token: t, id: '2-a', item: 'botas', hecho: true }).ok);
});

test('alfajor o bombones, uno solo', () => {
  const d = entorno();
  const t = entrar(d, REC_BAR.dni);
  pedir(d, { accion: 'beneficio_combo', token: t, id: '1-a', combo: 'power' });
  assert.ok(pedir(d, { accion: 'beneficio_consumo', token: t, id: '1-a', item: 'alfajor', hecho: true }).ok);
  assert.equal(pedir(d, { accion: 'beneficio_consumo', token: t, id: '1-a', item: 'bombones', hecho: true }).error, 'datos_invalidos');
});

test('con algo ya retirado no se cambia de combo; sin nada retirado sí', () => {
  const d = entorno();
  const t = entrar(d, REC_BAR.dni);
  assert.ok(pedir(d, { accion: 'beneficio_combo', token: t, id: '2-a', combo: 'power' }).ok, 'sin retirar se corrige');
  pedir(d, { accion: 'beneficio_consumo', token: t, id: '2-a', item: 'bebida', hecho: true });
  assert.equal(pedir(d, { accion: 'beneficio_combo', token: t, id: '2-a', combo: 'relax' }).error, 'datos_invalidos');
  assert.equal(pedir(d, { accion: 'beneficio_combo', token: t, id: '2-a', combo: 'inventado' }).error, 'datos_invalidos');
});

test('recepción de otra sede no toca los socios de esta; pendientes y referidos tampoco', () => {
  const d = entorno();
  const t = entrar(d, REC_BOL.dni);
  assert.equal(pedir(d, { accion: 'beneficio_combo', token: t, id: '1-a', combo: 'relax' }).error, 'prohibido');
  const t2 = entrar(d, REC_BAR.dni);
  assert.equal(pedir(d, { accion: 'beneficio_combo', token: t2, id: '3-a', combo: 'relax' }).error, 'datos_invalidos', 'sin autorizar');
  assert.equal(pedir(d, { accion: 'beneficio_combo', token: t2, id: '4-a', combo: 'relax' }).error, 'datos_invalidos', 'referido');
  assert.equal(pedir(d, { accion: 'beneficio_combo', token: t2, id: 'no-existe', combo: 'relax' }).error, 'no_existe');
});
