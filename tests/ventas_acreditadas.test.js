// Mi mes: lo que se le acreditó a cada recepcionista, con nombre y apellido (Emanuel, 10/12/2026)
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const ANA = usuario({ dni: '30123456', nombre: 'Ana Prueba', sede: 'bolson', roles: 'recepcion' });
const BETO = usuario({ dni: '28999888', nombre: 'Beto Prueba', sede: 'bolson', roles: 'recepcion' });
const PROFE = usuario({ dni: '27111222', nombre: 'Profe Prueba', sede: 'bolson', roles: 'profe' });
const HOY = '2026-12-10';
const v = o => Object.assign({ id: 'x', fecha: '2026-12-03', sede: 'bolson', dni_cobro: ANA.dni, nombre_cobro: 'Ana Prueba', socio_id: '1', socio_nombre: 'Socio Uno', plan: 'ingreso', tipo: 'nuevo', largo: 'no',
  sugerido_dni: '', estado: 'cobro', pide_dni: '', responde_dni: '', hacia_dni: '', dni_vendio: '', ts_pedido: '', ts_decidido: '', decide_dni: '' }, o);
function entorno(filas) {
  return depsFalsas({ repo: repoFalso({ usuarios: [ANA, BETO, PROFE], tareas: [], registro: [], rendimiento: [], objetivos: [], actividad: [], ventas_largas: filas }), hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
}
const mias = (d, dni) => {
  const tok = L.manejar({ accion: 'login', dni, pin: '4831' }, d).data.token;
  return L.manejar({ accion: 'rendimiento', token: tok, mes: '2026-12' }, d).data.personas.find(p => p.dni === dni).ventas_acreditadas;
};

test('lo cobrado y confirmado figura como acreditado; el plan largo aparece en su lista, con nombre completo', () => {
  const d = entorno([v({ id: '1', socio_nombre: 'Ana Gómez' }), v({ id: '2', socio_nombre: 'Luis Paz', largo: '1', estado: 'confirmada', dni_vendio: ANA.dni }),
    v({ id: '3', socio_nombre: 'Viejo', fecha: '2026-11-20' }), v({ id: '4', socio_nombre: 'De otra', dni_cobro: BETO.dni })]);
  const r = mias(d, ANA.dni);
  assert.deepEqual(r.nuevos.map(f => f.socio + '|' + f.estado), ['Ana Gómez|acreditada', 'Luis Paz|acreditada']);
  assert.deepEqual(r.largos.map(f => f.socio), ['Luis Paz']);
});

test('lo que espera confirmación se marca; lo que otra le sacó o le pidió se ve de los dos lados', () => {
  const d = entorno([
    v({ id: '1', socio_nombre: 'Pedida a Ana', estado: 'pedida', pide_dni: BETO.dni, responde_dni: ANA.dni, hacia_dni: BETO.dni }),
    v({ id: '2', socio_nombre: 'Pedida por Ana', dni_cobro: BETO.dni, estado: 'pedida', pide_dni: ANA.dni, responde_dni: BETO.dni, hacia_dni: ANA.dni }),
    v({ id: '3', socio_nombre: 'Cedida', estado: 'asignada', dni_vendio: BETO.dni })]);
  const a = mias(d, ANA.dni).nuevos;
  const por = n => a.find(f => f.socio === n);
  assert.equal(por('Pedida a Ana').cuenta, true);
  assert.match(por('Pedida a Ana').estado, /esperando confirmación · la pidió Beto Prueba/);
  assert.equal(por('Pedida por Ana').cuenta, false);
  assert.match(por('Pedida por Ana').estado, /esperando confirmación de Beto Prueba/);
  assert.match(por('Cedida').estado, /se acreditó a Beto Prueba/);
  assert.equal(por('Cedida').cuenta, false);
});

test('el profe no tiene este bloque', () => {
  const d = entorno([v({})]);
  const tok = L.manejar({ accion: 'login', dni: PROFE.dni, pin: '4831' }, d).data.token;
  const r = L.manejar({ accion: 'rendimiento', token: tok, mes: '2026-12' }, d);
  assert.ok(!r.data || !(r.data.personas || []).some(p => p.ventas_acreditadas));
});
