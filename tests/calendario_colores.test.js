const test = require('node:test');
const assert = require('node:assert');
require('../web/calendario.js');

const EQUIPO = ['Agustina Ostarriecht', 'Belén Juárez', 'Camila Romeo', 'Emanuel Lezcano', 'Enzo Legammari', 'Estefanía Eberstein', 'Fer Sebrie',
  'Hugo Bogado', 'Javier Larramendy', 'Juana', 'Santiago', 'Sofía Bertinotti', 'Sol Carballo'];

test('cada profesional tiene un color propio, también con gente nueva', () => {
  const color = globalThis.PulsoCalendario.colorDeNombres(EQUIPO.concat(['Nueva Uno', 'Nuevo Dos']));
  const usados = EQUIPO.concat(['Nueva Uno', 'Nuevo Dos']).map(color);
  assert.equal(new Set(usados).size, usados.length);
});

test('el color no cambia según quién más aparezca ese mes', () => {
  const todos = globalThis.PulsoCalendario.colorDeNombres(EQUIPO);
  const pocos = globalThis.PulsoCalendario.colorDeNombres(['Sofía Bertinotti', 'Fer Sebrie']);
  assert.equal(pocos('Sofía Bertinotti'), todos('Sofía Bertinotti'));
  assert.equal(pocos('Fer Sebrie'), todos('Fer Sebrie'));
});
