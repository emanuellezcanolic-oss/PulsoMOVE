// Lo último cargado se muestra al abrir la app y se actualiza solo (Emanuel, 31/12/2026). Lo viejo no puede pasar por actual.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const G = require('../web/guardado.js');

const AHORA = new Date(2026, 11, 31, 15, 0).getTime();
const guardado = (extra) => Object.assign({ quien: 'tok|1', cuando: new Date(2026, 11, 31, 9, 5).getTime(), e: {}, memoria: {} }, extra);

test('sirve lo de hoy de la misma persona', () => { assert.equal(G.sirve(guardado(), 'tok|1', AHORA), true); });
test('no sirve lo de ayer, aunque sea de hace pocas horas', () => {
  assert.equal(G.sirve(guardado({ cuando: new Date(2026, 11, 30, 23, 50).getTime() }), 'tok|1', new Date(2026, 11, 31, 0, 10).getTime()), false);
});
test('no sirve lo de otra persona ni si no hay sesión', () => {
  assert.equal(G.sirve(guardado(), 'otro|1', AHORA), false);
  assert.equal(G.sirve(guardado({ quien: '' }), '', AHORA), false);
  assert.equal(G.sirve(null, 'tok|1', AHORA), false);
});
test('mientras actualiza avisa la hora y no deja marcar; sin conexión avisa y deja trabajar', () => {
  const a = G.cartel(new Date(2026, 11, 31, 9, 5).getTime(), false);
  assert.match(a.texto, /Guardado de las 09:05.*actualizando/i);
  assert.equal(a.bloquea, true);
  const s = G.cartel(new Date(2026, 11, 31, 9, 5).getTime(), true);
  assert.match(s.texto, /sin conexión.*09:05/i);
  assert.equal(s.bloquea, false);
});
test('la web lo carga antes que la app y guarda en el aparato, no solo en la pestaña', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.indexOf('web/guardado.js') > 0 && html.indexOf('web/guardado.js') < html.indexOf('web/app.js'));
  const app = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');
  assert.match(app, /localStorage\.setItem\(CLAVE_PANTALLAS/);
  assert.doesNotMatch(app, /sessionStorage\.(set|get)Item\(CLAVE_PANTALLAS/);
});
