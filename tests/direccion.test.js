const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const DUENO = usuario({ dni: '20000001', nombre: 'Dueño Prueba', roles: 'admin,profe', sede: 'bolson' });
const OTRO_ADMIN = usuario({ dni: '20000002', nombre: 'Otro Admin', roles: 'admin', sede: 'bolson' });
const COORD = usuario({ dni: '20000003', nombre: 'Coordinación', roles: 'coordinador', sede: 'puelo' });
const PROFE = usuario({ dni: '20000004', nombre: 'Profe Prueba', roles: 'profe', sede: 'puelo' });
const RECE = usuario({ dni: '20000005', nombre: 'Recepción', roles: 'recepcion', sede: 'bolson' });
const HOY = '2027-01-15';
const pedir = (d, req) => L.manejar(req, d);
const entrar = (d, dni) => pedir(d, { accion: 'login', dni, pin: '4831' }).data;
const plano = x => JSON.parse(JSON.stringify(x));
let n = 0;
const venc = (vencio, mas) => Object.assign({ socio_id: String(++n), nombre: 'Socio ' + n, sede: 'bolson', profe: 'Profe Prueba', vencio, pago: '', pausa: '', visita: '' }, mas);

function entorno(filas, hojas) {
  const d = depsFalsas({ repo: repoFalso(Object.assign({ usuarios: [DUENO, OTRO_ADMIN, COORD, PROFE, RECE] }, hojas)), hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
  d.props.DIRECCION_DNI = '20000001';
  if (filas) d.carga = pedir(d, { accion: 'cargar_direccion', clave: PROPS.CLAVE_CARGA, hoy: HOY, filas });
  return d;
}
const final = (e, hoy = HOY) => L.dirFinal(L.dirCompletar(e, [], []), hoy);

test('solo entra quien está habilitado en la configuración privada; ser administrador no alcanza', () => {
  const d = entorno([venc('2027-01-02')]);
  assert.equal(d.carga.ok, true);
  assert.equal(pedir(d, { accion: 'direccion_ver', token: entrar(d, '20000001').token }).ok, true);
  for (const dni of ['20000002', '20000003', '20000004', '20000005']) {
    const s = entrar(d, dni);
    assert.equal(s.direccion, undefined);
    for (const accion of ['direccion_ver', 'direccion_lista', 'direccion_socio']) {
      assert.equal(pedir(d, { accion, token: s.token, dia: HOY, cual: 'debe', socio_id: '1' }).error, 'prohibido', accion);
    }
  }
  assert.equal(pedir(d, { accion: 'direccion_ver' }).error, 'sin_sesion');
  assert.equal(entrar(d, '20000001').direccion, true);
});

test('sin nadie configurado no entra nadie', () => {
  for (const nadie of ['', undefined, null]) {
    const d = entorno([venc('2027-01-02')]);
    d.props.DIRECCION_DNI = nadie;
    assert.equal(pedir(d, { accion: 'direccion_ver', token: entrar(d, '20000001').token }).error, 'prohibido');
  }
});

test('subir datos pide la clave de la PC', () => {
  assert.equal(pedir(entorno(), { accion: 'cargar_direccion', clave: 'otra', filas: [venc('2027-01-02')] }).error, 'clave');
});

test('mes móvil: del día siguiente al mismo día del mes anterior hasta hoy', () => {
  assert.equal(L.dirMesAtras('2027-01-15'), '2026-12-15');
  assert.equal(L.dirMesAtras('2027-03-31'), '2027-02-28');
  const d = entorno([venc('2026-12-15'), venc('2026-12-16'), venc('2027-01-15')]);
  const v = pedir(d, { accion: 'direccion_ver', token: entrar(d, '20000001').token }).data;
  const ult = plano(v.dias.Todas).pop();
  assert.equal(ult[0], HOY);
  assert.equal(ult[1], 2);
});

test('en vivo: pagó, gracia de 1 a 5 días, debe desde el día 6 y vacaciones', () => {
  const est = (e, dia = HOY) => L.dirEstado(L.dirCompletar(e, [], []), dia);
  assert.equal(est(venc('2027-01-10')), 'gracia');
  assert.equal(est(venc('2027-01-09')), 'debe');
  assert.equal(est(venc('2027-01-09', { pago: '2027-01-15' })), 'pago');
  assert.equal(est(venc('2027-01-09', { pago: '2027-01-15' }), '2027-01-14'), 'gracia');   // mirando hacia atrás, todavía no había pagado
  assert.equal(est(venc('2027-01-01', { pausa: '1' })), 'pausa');
});

test('baja real: a los 30 días sin pagar todavía no, a los 31 sí; paga el 28 = no es baja', () => {
  assert.equal(final(venc('2026-12-16')), 'pendiente');
  assert.equal(final(venc('2026-12-15')), 'baja');
  assert.equal(final(venc('2026-11-20', { pago: '2026-11-28' })), 'sigue');
  assert.equal(final(venc('2026-11-01', { pago: '2026-12-01' })), 'sigue');
  assert.equal(final(venc('2026-11-01', { pago: '2026-12-02' })), 'baja');   // pagó después: la baja queda
});

test('vacaciones: por definir en plazo; si no vuelve, baja del mes en que se fue', () => {
  assert.equal(final(venc('2026-11-20', { pausa: '1' })), 'abierta');
  assert.equal(final(venc('2026-11-20', { pausa: '1' }), '2027-01-26'), 'abierta');   // 67 días
  assert.equal(final(venc('2026-11-20', { pausa: '1' }), '2027-01-27'), 'baja');
  const conVuelta = hasta => [{ socio_id: '9', campo: 'condicion', valor: 'VACACIONES', hasta, vence_al_editar: '2026-11-20', ts: '2026-11-21T10:00:00Z' }];
  const e = L.dirCompletar(venc('2026-11-20', { socio_id: '9' }), conVuelta('2027-01-05'), []);
  assert.equal(L.dirFinal(e, '2027-01-12'), 'abierta');   // vuelta + 7
  assert.equal(L.dirFinal(e, '2027-01-13'), 'baja');
  const corta = L.dirCompletar(venc('2026-11-20', { socio_id: '9' }), conVuelta('2026-11-25'), []);
  assert.equal(L.dirFinal(corta, '2026-12-20'), 'pendiente');   // nadie en vacaciones tiene menos plazo que los 30 días de todos
  assert.equal(L.dirFinal(corta, '2026-12-21'), 'baja');
  const larga = L.dirCompletar(venc('2026-11-20', { socio_id: '9' }), conVuelta('2027-06-01'), []);
  assert.equal(L.dirFinal(larga, '2027-01-27'), 'baja');   // tope de 60 días + 7
});

test('avisó que no vuelve: baja en el momento; si después paga, se anula', () => {
  const av = [{ socio_id: '9', vence: '2027-01-05', respuesta: 'no_vuelve', ts: '2027-01-06T10:00:00Z' }];
  assert.equal(L.dirFinal(L.dirCompletar(venc('2027-01-05', { socio_id: '9' }), [], av), HOY), 'baja');
  assert.equal(L.dirFinal(L.dirCompletar(venc('2027-01-05', { socio_id: '9', pago: '2027-01-12' }), [], av), HOY), 'sigue');
  const cambio = av.concat([{ socio_id: '9', vence: '2027-01-05', respuesta: 'renueva', ts: '2027-01-07T10:00:00Z' }]);
  assert.equal(L.dirFinal(L.dirCompletar(venc('2027-01-05', { socio_id: '9' }), [], cambio), HOY), 'pendiente');
  assert.equal(L.dirFinal(L.dirCompletar(venc('2027-01-05', { socio_id: '8' }), [], av), HOY), 'pendiente');
  // en vivo sigue contando entre los que deben: si saliera de la cuenta, el número bajaría justo cuando alguien se va
  assert.equal(L.dirEstado(L.dirCompletar(venc('2027-01-05', { socio_id: '9' }), [], av), HOY), 'debe');
});

test('cada número es igual a su lista, todos los días y en todas las sedes; las sedes suman el total', () => {
  const filas = [];
  for (let i = 0; i < 400; i++) {
    const v = L.sumarDias('2026-08-01', (i * 37) % 168);
    filas.push(venc(v, { socio_id: 's' + (i % 170), sede: ['bolson', 'puelo', 'bariloche', 'sin'][i % 4], pago: i % 3 ? L.sumarDias(v, (i * 7) % 45) : '', pausa: i % 11 ? '' : '1' }));
  }
  const d = entorno(filas.map(f => Object.assign(f, { pago: f.pago > HOY ? '' : f.pago })));
  const token = entrar(d, '20000001').token;
  const v = pedir(d, { accion: 'direccion_ver', token }).data;
  const dias = v.dias.Todas.map(x => x[0]);
  for (const dia of dias.filter((x, i) => i % 9 === 0).concat(HOY)) {
    const suma = [0, 0, 0, 0];
    for (const sede of ['bolson', 'puelo', 'bariloche', 'sin', 'Todas']) {
      const x = v.dias[sede].find(y => y[0] === dia);
      ['gracia', 'debe', 'pausa'].forEach((cual, i) => {
        const l = pedir(d, { accion: 'direccion_lista', token, dia, sede, cual }).data.socios;
        assert.equal(l.length, x[i + 2], [dia, sede, cual].join(' '));
        assert.equal(new Set(l.map(y => y.socio_id)).size, l.length, 'nadie dos veces');
      });
      for (let i = 0; i < 4; i++) suma[i] += (sede === 'Todas' ? -1 : 1) * x[i + 1];
    }
    // un socio que cambió de sede cuenta una sola vez: en la de su último vencimiento
    assert.deepEqual(suma, [0, 0, 0, 0], dia);
  }
  for (const m of v.meses) {
    for (const sede of ['bolson', 'puelo', 'bariloche', 'sin', 'Todas']) {
      for (const cual of ['baja', 'abierta']) {
        assert.equal(pedir(d, { accion: 'direccion_lista', token, mes: m.mes, sede, cual }).data.socios.length, m.sedes[sede][cual], [m.mes, sede, cual].join(' '));
      }
    }
  }
});

test('un mes queda provisorio mientras haya alguien por definir', () => {
  const d = entorno([venc('2026-11-20', { pausa: '1' }), venc('2026-11-03'), venc('2026-11-04', { pago: '2026-11-04' }), venc('2026-10-05')]);
  const v = pedir(d, { accion: 'direccion_ver', token: entrar(d, '20000001').token }).data;
  const mes = m => plano(v.meses.find(x => x.mes === m).sedes.Todas);
  const cuatro = m => { const x = mes(m); return [x.base, x.baja, x.abierta, x.pendiente]; };
  assert.deepEqual(cuatro('2026-11'), [3, 1, 1, 0]);
  assert.deepEqual(cuatro('2026-10'), [1, 1, 0, 0]);
  assert.equal(v.meses.some(x => x.mes === '2027-01'), false);   // el mes en curso se mira en vivo
});

test('una carga vacía, rota o a medias no pisa lo bueno', () => {
  const filas = Array.from({ length: 50 }, () => venc('2027-01-02'));
  const d = entorno(filas);
  const cargar = f => pedir(d, { accion: 'cargar_direccion', clave: PROPS.CLAVE_CARGA, hoy: HOY, filas: f }).error;
  assert.equal(cargar([]), 'datos_invalidos');
  assert.equal(cargar(filas.slice(0, 20)), 'datos_incompletos');
  assert.equal(cargar(filas.concat([venc('31/12/2026')])), 'datos_invalidos');
  assert.equal(cargar(filas.concat([venc('2027-01-02', { sede: 'otra' })])), 'datos_invalidos');
  assert.equal(d.repo.leer('direccion_venc').length, 50);
});

test('la planilla del socio: sus vencimientos y lo que sabe Pulso; si ya no está en la planilla, lo dice', () => {
  const d = entorno([venc('2026-12-03', { socio_id: '70', pago: '2026-12-11' }), venc('2027-01-03', { socio_id: '70' }), venc('2027-01-04', { socio_id: '71' })],
    { profe_planilla: [{ socio_id: '70', sede: 'bolson', nombre: 'Socio 70', condicion_auto: 'ACTIVO', observaciones: 'nota', plan_proximo: '2027-01-20', contacto_fecha: '2027-01-08', contacto_quien: 'Recepción' }] });
  const token = entrar(d, '20000001').token;
  const s = pedir(d, { accion: 'direccion_socio', token, socio_id: '70' }).data;
  assert.deepEqual(plano(s.vencimientos.map(x => [x.vencio, x.estado, x.dias])), [['2027-01-03', 'debe', 12], ['2026-12-03', 'corte', 8]]);
  assert.equal(s.planilla.contacto_quien, 'Recepción');
  assert.equal(pedir(d, { accion: 'direccion_socio', token, socio_id: '71' }).data.planilla, null);
  assert.equal(pedir(d, { accion: 'direccion_socio', token, socio_id: '999' }).error, 'no_existe');
});

test('mirar el panel no escribe nada', () => {
  const d = entorno([venc('2027-01-02', { socio_id: '5' })]);
  const token = entrar(d, '20000001').token;
  const antes = JSON.stringify(d.repo.hojas);
  pedir(d, { accion: 'direccion_ver', token });
  pedir(d, { accion: 'direccion_lista', token, dia: HOY, cual: 'debe' });
  pedir(d, { accion: 'direccion_socio', token, socio_id: '5' });
  assert.equal(JSON.stringify(d.repo.hojas), antes);
  for (const a of ['direccion_ver', 'direccion_lista', 'direccion_socio']) assert.ok(L.accionesDeLectura().indexOf(a) >= 0);
});

test('la web avisa una suba solo si no puede ser casualidad', () => {
  const W = require('../web/direccion.js');
  assert.equal(W.comparar(['d', 733, 76, 140, 59], ['a', 721, 60, 112, 40]).estado, 'igual');
  assert.equal(W.comparar(['d', 733, 0, 200, 0], ['a', 721, 0, 112, 0]).estado, 'subio');
  assert.equal(W.comparar(['d', 733, 0, 60, 0], ['a', 721, 0, 112, 0]).estado, 'bajo');
  assert.equal(W.comparar(['d', 733, 0, 60, 0], undefined).antes, null);
  for (const f of ['2027-03-31', '2027-01-15', '2028-03-30']) assert.equal(W.mesAtras(f), L.dirMesAtras(f));
});

const W2 = require('../web/direccion.js');
const mesesDe = (a, desde = 1, hasta = 12) => Array.from({ length: hasta - desde + 1 }, (_, i) => a + '-' + String(desde + i).padStart(2, '0'));

test('estacionalidad: cada mes contra el promedio de su año; un mes sin cerrar no entra', () => {
  const pico = m => (m.slice(5) === '01' ? 40 : 20);
  const h = mesesDe('2025').map(m => [m, 'bolson', 'A', 100, pico(m), 0, 0, 'p'])
    .concat([['2025-12', 'bolson', 'A', 100, 10, 0, 0, 'm']], mesesDe('2026', 1, 11).map(m => [m, 'bolson', 'A', 100, pico(m) / 2, 0, 0, 'm']), [['2026-12', 'bolson', 'A', 100, 1, 0, 50, 'm']]);
  const e = W2.estacional(h, 'Todas');
  assert.deepEqual(e.anios.map(a => a.anio), ['2025', '2026']);
  assert.ok(Math.abs(e.anios[0].indices[0] - e.anios[1].indices[0]) < 1e-9, 'misma forma aunque un año tenga la mitad de bajas');
  assert.equal(e.anios[1].indices[11], null);
  assert.equal(e.normal[0].siempre, 'dificil');
  assert.equal(W2.estacional(h.slice(5), 'Todas').anios.length, 1);   // sin un año entero no hay «mes normal»
});

test('por profe: la misma diferencia es normal con pocos socios y llamativa con muchos; sin profe no entra en la media', () => {
  const con = n => W2.porProfe([['2026-10', 'bolson', 'A', n, n * 0.3, 0, 0, 'm'], ['2026-10', 'bolson', 'B', 1000, 180, 0, 0, 'm'], ['2026-10', 'sin', 'Sin profe', 900, 900, 0, 0, 'm']], 'Todas', 6).profes.find(x => x.profe === 'A');
  assert.equal(con(70).estado, 'igual');
  assert.equal(con(1000).estado, 'peor');
  assert.equal(con(20).estado, 'pocos');
  assert.ok(con(1000).media < 25);
});

test('un derivado no es baja del que lo derivó, y cada baja por profe es igual a su lista', () => {
  const filas = [venc('2026-10-05', { socio_id: '80', profe: 'Uno', pago: '2026-10-05' }), venc('2026-11-05', { socio_id: '80', profe: 'Dos' }), venc('2026-11-06', { profe: 'Uno', pago: '2026-11-07' })];
  const d = entorno(filas), token = entrar(d, '20000001').token, v = pedir(d, { accion: 'direccion_ver', token }).data;
  const bajas = p => v.historial.filter(x => x[2] === p).reduce((s, x) => s + x[4], 0);
  assert.equal(bajas('Uno'), 0);
  assert.equal(bajas('Dos'), 1);
  for (const profe of ['Uno', 'Dos']) assert.equal(pedir(d, { accion: 'direccion_lista', token, mes: '2026-11', cual: 'baja', profe }).data.socios.length, bajas(profe));
});

test('los meses que la PC ya no manda quedan guardados como cerraron; las planillas viejas no se duplican', () => {
  const vieja = [['2025-03', 'bolson', 'A', 50, 10]], d = entorno();
  const subir = (hoy, filas) => pedir(d, { accion: 'cargar_direccion', clave: PROPS.CLAVE_CARGA, hoy, filas, historia: vieja });
  assert.equal(subir('2026-12-31', [venc('2026-01-05'), venc('2026-02-05')]).ok, true);
  assert.equal(subir('2027-01-15', [venc('2026-02-05'), venc('2026-03-05')]).ok, true);
  const v = pedir(d, { accion: 'direccion_ver', token: entrar(d, '20000001').token }).data;
  assert.deepEqual(plano(v.historial.map(x => x[0] + x[7])), ['2025-03p', '2026-01m', '2026-02m', '2026-03m']);
  assert.equal(pedir(d, { accion: 'cargar_direccion', clave: PROPS.CLAVE_CARGA, hoy: HOY, filas: [venc('2026-02-05'), venc('2026-03-05')], historia: [['2025-03', 'bolson', 'A', 5, 10]] }).error, 'datos_invalidos');
});

test('profes con profes y kinesiólogos con kinesiólogos: la media de un grupo no toca a la del otro', () => {
  const personas = [{ nombre: 'Kine', tipo: 'kine', sede: 'puelo' }];
  const h = [];
  ['2026-09', '2026-10', '2026-11'].forEach(m => h.push([m, 'bolson', 'Uno', 50, 5, 0, 0, 'm', '', 0, 0], [m, 'puelo', 'Dos', 50, 5, 0, 0, 'm', '', 0, 0], [m, 'puelo', 'Kine', 30, 15, 0, 0, 'm', 'k', 0, 0], [m, 'puelo', 'Kine', 40, 40, 0, 0, 'm', '', 0, 0]));
  const P = W2.porProfe(h, 'Todas', 3, personas, ''), K = W2.porProfe(h, 'Todas', 3, personas, 'k');
  assert.deepEqual(P.profes.map(x => [x.profe, x.tasa, Math.round(x.media)]), [['Uno', 10, 10], ['Dos', 10, 10]]);
  assert.deepEqual(K.profes.map(x => [x.profe, x.tasa, x.base]), [['Kine', 50, 90]]);
});

test('el que ya no trabaja conserva sus bajas y su arrastre, y se lo compara aunque no tenga socios en el último mes', () => {
  const filas = [venc('2026-10-05', { socio_id: '1', profe: 'Viejo' }), venc('2026-10-20', { socio_id: '2', profe: 'Viejo', arrastre: '1' }), venc('2026-10-21', { socio_id: '3', profe: 'Viejo', arrastre: '1', pago: '2026-10-21' }), venc('2026-11-21', { socio_id: '3', profe: 'Nuevo', pago: '2026-11-21' })];
  const d = entorno(filas), v = pedir(d, { accion: 'direccion_ver', token: entrar(d, '20000001').token }).data;
  const viejo = v.historial.filter(x => x[2] === 'Viejo');
  assert.deepEqual(plano(viejo.map(x => [x[0], x[3], x[4], x[9], x[10]])), [['2026-10', 3, 2, 2, 1]]);
  const l = pedir(d, { accion: 'direccion_lista', token: entrar(d, '20000001').token, mes: '2026-10', cual: 'baja', profe: 'Viejo' }).data.socios;
  assert.deepEqual(plano(l.map(x => [x.socio_id, x.arrastre]).sort()), [['1', ''], ['2', '1']]);
  const h = [['2026-10', 'bolson', 'Viejo', 80, 16, 0, 0, 'm', '', 20, 5], ['2026-10', 'bolson', 'Nuevo', 80, 8, 0, 0, 'm', '', 0, 0], ['2026-11', 'bolson', 'Nuevo', 90, 9, 0, 0, 'm', '', 0, 0]];
  const x = W2.porProfe(h, 'Todas', 3, [{ nombre: 'Viejo', tipo: 'profe', hasta: '2026-10-09' }], '').profes.find(p => p.profe === 'Viejo');
  assert.deepEqual([x.alcanza, x.arrastre, x.bajasArrastre, x.hasta], [true, 20, 5, '2026-10-09']);
});

test('sesiones de kinesiología: los meses cargados en Pulso salen de ahí, los de antes de las planillas; las anuladas no cuentan', () => {
  const d = entorno();
  d.repo.escribir('usuarios', d.repo.leer('usuarios').concat([usuario({ dni: '20000009', nombre: 'Kine', roles: 'profe' })]));
  const s = (id, tipo, estado) => ({ id, mes: '2026-12', fecha: '2026-12-10', kine_dni: '20000009', paciente: 'x' + id, tipo, nota: '', estado: estado || 'confirmada', por_dni: '', ts: '' });
  d.repo.escribir('liqpro_sesiones', [s('1', 'SESIÓN 0'), s('2', 'X2'), s('3', 'X2 M', 'importada'), s('4', 'X3', 'anulada')]);
  const carga = sesiones => pedir(d, { accion: 'cargar_direccion', clave: PROPS.CLAVE_CARGA, hoy: HOY, filas: [venc('2027-01-02')], personas: [{ nombre: 'Kine', tipo: 'kine', sede: 'puelo' }], sesiones });
  assert.equal(carga([['2026-10', 'Kine', 4, 1, 0, 0], ['2026-12', 'Kine', 99, 0, 0, 0]]).ok, true);
  assert.deepEqual(plano(pedir(d, { accion: 'direccion_ver', token: entrar(d, '20000001').token }).data.sesiones), [['2026-10', 'Kine', 4, 1, 0, 0], ['2026-12', 'Kine', 1, 0, 2, 0]]);
  assert.equal(carga([['mal', 'Kine', 1, 0, 0, 0]]).error, 'datos_invalidos');
});

test('lo que entró de las planillas viejas queda guardado aunque las planillas se borren', () => {
  const personas = [{ nombre: 'Kine', tipo: 'kine', sede: 'puelo' }], d = entorno();
  const subir = mas => pedir(d, Object.assign({ accion: 'cargar_direccion', clave: PROPS.CLAVE_CARGA, hoy: HOY, filas: [venc('2027-01-02')], personas }, mas));
  assert.equal(subir({ historia: [['2025-03', 'bolson', 'A', 50, 10], ['2025-04', 'bolson', 'A', 40, 8]], sesiones: [['2026-03', 'Kine', 4, 1, 0, 0]] }).ok, true);
  assert.equal(subir({}).ok, true);
  assert.equal(subir({ historia: [['2025-04', 'bolson', 'A', 40, 9]] }).ok, true);
  const v = pedir(d, { accion: 'direccion_ver', token: entrar(d, '20000001').token }).data;
  assert.deepEqual(plano(v.historial.map(x => [x[0], x[3], x[4]])), [['2025-03', 50, 10], ['2025-04', 40, 9]]);
  assert.deepEqual(plano(v.sesiones), [['2026-03', 'Kine', 4, 1, 0, 0]]);
});

test('el dueño se fija una sola vez, por su usuario admin; después ninguna carga lo cambia', () => {
  const d = entorno(); let fijado = '';
  delete d.props.DIRECCION_DNI;
  d.fijarDireccion = dni => { fijado = dni; d.props.DIRECCION_DNI = dni; };
  const subir = dueno => pedir(d, { accion: 'cargar_direccion', clave: PROPS.CLAVE_CARGA, hoy: HOY, filas: [venc('2027-01-02')], dueno });
  assert.equal(subir('Profe Prueba').error, 'no_existe');
  assert.equal(fijado, '');
  assert.equal(subir('Dueño Prueba').ok, true);
  assert.equal(subir('Otro Admin').ok, true);
  assert.equal(fijado, '20000001');
});

test('señales: lo que se sabía el día que vencía; sin datos no se inventa nada', () => {
  const s = mas => plano(L.dirSenales(venc('2026-11-10', mas)));
  assert.deepEqual(s({}), []);
  assert.deepEqual(s({ sinvenir: '', semanas: '', plan: '', previas: '3' }), []);
  assert.deepEqual(s({ sinvenir: '2', semanas: '22222222', plan: 'dia', previas: '3' }), []);
  assert.deepEqual(s({ sinvenir: '13', semanas: '22222220' }), []);
  assert.deepEqual(s({ sinvenir: '14', semanas: '22222100' }), ['ausente', 'poco', 'cayo']);
  assert.deepEqual(s({ sinvenir: '60', semanas: '00000000' }), ['ausente']);
  assert.deepEqual(s({ sinvenir: '999', semanas: '00000000', previas: '0', plan: 'viejo' }), ['sinregistro', 'primero', 'viejo']);
  assert.deepEqual(s({ sinvenir: '1', semanas: '22222222', plan: 'vencido' }), []);
});

test('la comparación suma lo mismo que la lista, y el que no tiene visitas bajadas no cuenta como ausente', () => {
  const d = entorno([venc('2026-11-03', { sinvenir: '20', semanas: '11111000', previas: '0' }), venc('2026-11-04'), venc('2026-11-05', { pago: '2026-11-06', sinvenir: '1', semanas: '22222222', previas: '4', plan: 'dia' }), venc('2026-11-20', { pausa: '1', sinvenir: '30', semanas: '00000000' })]);
  const r = pedir(d, { accion: 'direccion_lista', token: entrar(d, '20000001').token, mes: '2026-11', cual: 'baja' }).data;
  assert.equal(r.socios.length, r.comparacion.baja.n);
  assert.equal(r.comparacion.total, 4);   // el de vacaciones también vencía ese mes
  assert.deepEqual([r.comparacion.baja.n, r.comparacion.baja.visitas, r.comparacion.baja.con.ausente, r.comparacion.sigue.n, r.comparacion.sigue.plan], [2, 1, 1, 1, 1]);
  assert.deepEqual(plano(r.comparacion.sigue.semanas), [2, 2, 2, 2, 2, 2, 2, 2]);
});

test('recuperados: los que debían a fin de mes, 30 días para todos los meses, y cada número igual a su lista', () => {
  const filas = [venc('2026-09-10', { pago: '2026-09-10' }), venc('2026-11-10', { pago: '2026-12-30' }), venc('2026-11-11', { pago: '2026-12-31' }), venc('2026-11-12'), venc('2026-11-27'), venc('2026-12-10'), venc('2026-12-11', { pago: '2027-01-05' })];
  const d = entorno(filas), token = entrar(d, '20000001').token, v = pedir(d, { accion: 'direccion_ver', token }).data;
  const de = m => plano(v.meses.find(x => x.mes === m).sedes.Todas.debian);
  assert.deepEqual(de('2026-11'), { volvio: 1, perdido: 2, plazo: 0 });
  assert.deepEqual(de('2026-12'), { volvio: 1, perdido: 0, plazo: 1 });
  for (const mes of ['2026-11', '2026-12']) for (const cual of ['volvio', 'perdido', 'plazo']) assert.equal(pedir(d, { accion: 'direccion_lista', token, mes, cual }).data.socios.length, de(mes)[cual], mes + cual);
});

test('el riesgo mira solo vencimientos con el plazo cumplido', () => {
  const con = { sinvenir: '15', semanas: '11111100' };
  const r = L.dirRiesgo([venc('2026-11-03', con), venc('2026-11-04', Object.assign({ pago: '2026-11-04' }, con)), venc('2027-01-05', Object.assign({ pago: '2027-01-05' }, con)), venc('2027-01-06', con)].map(e => L.dirCompletar(e, [], [])), HOY);
  assert.deepEqual(plano(r.Todas.dias[2]), [2, 1]);
  assert.equal(r.Todas.deben, 1);
});

test('la web marca una señal solo si la diferencia no puede ser suerte', () => {
  assert.equal(W2.distinto(56, 120, 95, 560), true);
  assert.equal(W2.distinto(18, 115, 64, 530), false);
  assert.equal(W2.distinto(5, 5, 0, 500), false);
});

test('el mes en curso: del 1 a hoy, cada número igual a su lista, y el mes anterior a la misma altura', () => {
  const filas = [venc('2026-12-14', { pago: '2026-12-15' }), venc('2026-12-10', { pago: '2026-12-20' }), venc('2026-12-20'), venc('2026-12-31'),
    venc('2027-01-01', { pago: '2027-01-02' }), venc('2027-01-02'), venc('2027-01-12', { sede: 'puelo' }), venc('2027-01-03', { pausa: '1' }), venc('2027-01-15', { pago: '2026-12-28' })];
  const d = entorno(filas), token = entrar(d, '20000001').token, c = pedir(d, { accion: 'direccion_ver', token }).data.curso;
  assert.equal(c.mes, '2027-01');
  assert.deepEqual(plano(c.sedes.Todas), { base: 5, pago: 2, gracia: 1, debe: 1, pausa: 1, antes: { base: 2, pago: 1, gracia: 1, debe: 0, pausa: 0 } });
  for (const sede of ['Todas', 'bolson', 'puelo']) for (const cual of ['pago', 'gracia', 'debe', 'pausa'])
    assert.equal(pedir(d, { accion: 'direccion_lista', token, mes: '2027-01', sede, cual }).data.socios.length, c.sedes[sede][cual], sede + cual);
  assert.equal(c.gente.reduce((s, g) => s + g[3], 0), 5);
  assert.equal(pedir(d, { accion: 'direccion_lista', token, mes: '2026-12', cual: 'pago' }).error, 'datos_invalidos');
});

test('el mes en curso el 1 de enero compara con el 1 de diciembre, y a fin de mes no se pasa de largo', () => {
  const f = [venc('2026-12-01'), venc('2026-12-02'), venc('2027-01-01')].map(e => L.dirCompletar(e, [], []));
  assert.deepEqual([L.dirEnCurso(f, '2027-01-01').sedes.Todas.base, L.dirEnCurso(f, '2027-01-01').sedes.Todas.antes.base], [1, 1]);
  const g = [venc('2027-02-28'), venc('2027-03-31')].map(e => L.dirCompletar(e, [], []));
  assert.equal(L.dirEnCurso(g, '2027-03-31').sedes.Todas.antes.base, 1);
});
