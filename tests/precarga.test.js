// Las pantallas pesadas piden todas sus hojas en un solo viaje a Google (Emanuel, 31/12/2026: «Mis planes» tardaba 11 s).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function armar(batch) {
  const llamadas = { hoja: [], batch: [] };
  const DATOS = { usuarios: [['1', 'Uno']], sedes_x: [] };
  const ctx = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'ID' }) },
    SpreadsheetApp: { openById: () => ({
      getSheets: () => Object.keys(DATOS).map(n => ({ getName: () => n, getMaxColumns: () => 26 })),
      getSheetByName: n => (n in DATOS ? { getName: () => n, getLastRow: () => DATOS[n].length + 1, getMaxColumns: () => 26,
        getRange: () => ({ getDisplayValues: () => { llamadas.hoja.push(n); return DATOS[n]; } }) } : null),
    }) },
    Sheets: batch ? { Spreadsheets: { Values: { batchGet: (id, o) => { llamadas.batch.push(o.ranges); return batch(o); } } } } : undefined,
  });
  for (const a of ['Logica.js', 'Api.js', 'Hojas.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', a), 'utf8'), ctx);
  return { repo: vm.runInContext('repoHojas()', ctx), llamadas };
}

test('precargar trae las hojas en un viaje y leer no vuelve a pedirlas', () => {
  const { repo, llamadas } = armar(o => ({ valueRanges: o.ranges.map(() => ({ values: [['9', 'Nueve']] })) }));
  repo.precargar(['usuarios', 'profe_tareas']);
  assert.equal(llamadas.batch.length, 1);
  assert.equal(llamadas.batch[0].length, 1, 'la hoja que todavía no existe no se pide');
  assert.match(llamadas.batch[0][0], /^'usuarios'!A2:[A-Z]+$/);
  assert.equal(repo.leer('usuarios')[0].dni, '9');
  assert.equal(repo.leer('profe_tareas').length, 0);
  assert.deepEqual(llamadas.hoja, []);
});

test('si el viaje único falla, se lee hoja por hoja como antes', () => {
  const { repo, llamadas } = armar(() => { throw new Error('sin servicio'); });
  repo.precargar(['usuarios']);
  assert.equal(repo.leer('usuarios')[0].dni, '1');
  assert.deepEqual(llamadas.hoja, ['usuarios']);
});

test('sin el servicio de hojas no pasa nada', () => {
  const { repo } = armar(null);
  repo.precargar(['usuarios']);
  assert.equal(repo.leer('usuarios')[0].dni, '1');
});
