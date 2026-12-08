// Biblioteca de planes del club (08/12/2026): la planificación de running 2022 en A, B y C, armada al instante y sin IA.
const test = require('node:test');
const assert = require('node:assert');
const D = require('../web/planificacion_2022.js');
const P = require('../web/entrenamiento_plantillas.js');
const M = require('../web/entrenamiento_motor.js');

const CTX = { lugares: ['Parque o aire libre'], material: ['Sin material'] };
const DOSIS = ['A', 'B', 'C'];

test('la planificación se leyó completa: 22 microciclos con sus tres dosis y la grilla de kilómetros', () => {
  assert.deepEqual(Object.keys(D.micros).map(Number).sort((a, b) => a - b), Array.from({ length: 22 }, (_, i) => i + 1));
  for (const n of Object.keys(D.micros)) assert.deepEqual(Object.keys(D.micros[n].b).sort(), DOSIS, 'micro ' + n);
  assert.equal(D.macro.length, 24);
  assert.deepEqual(D.macro[0].total, { A: 38, B: 44, C: 50 });
});

test('las 66 combinaciones (3 dosis x 22 semanas) salen como ficha, completas y sin jerga de profe', () => {
  const prohibido = /\bVAM\b|%|\bZ[1-5]\b|microciclo|mesociclo|ver .*abajo|\bonline\b|\bapp\b|SocioPlus|\bdrill|⏎|undefined|\bNaN\b|\bafloje\b/i;
  let sesiones = 0;
  for (const dosis of DOSIS) {
    for (let n = 1; n <= 22; n++) {
      const r = P.armarClub(D, { dosis, semanas: n });
      const f = M.parsearFicha(r.txt);
      assert.ok(f, `${dosis} ${n}: no se lee como ficha`);
      assert.equal(f.semanas.length, n, `${dosis} ${n}: semanas`);
      f.semanas.forEach(s => {
        sesiones += s.dias.length;
        assert.ok(s.dias.length >= 3, `${dosis} ${n} semana ${s.n}: ${s.dias.length} sesiones`);
        s.dias.forEach(d => assert.ok(d.pr.length && d.pr[0].txt.trim(), `${dosis} ${n} semana ${s.n} día ${d.letra}: sin trabajo`));
      });
      assert.equal(prohibido.test(r.txt), false, `${dosis} ${n}: ${(prohibido.exec(r.txt) || [])[0]}`);
      assert.equal(M.corregirAnglicismos(r.txt).cambios, 0, `${dosis} ${n}: anglicismos`);
      assert.deepEqual(M.auditarPlan(r.txt, { semanas: n, dias: 5, nivel: 'Intermedio', lugares: CTX.lugares, material: CTX.material }), [], `${dosis} ${n}`);
    }
  }
  assert.equal(sesiones, 3910);
});

test('A, B y C son el mismo plan en tres dosis: mismas semanas, más kilómetros y más series de A a C', () => {
  const [a, b, c] = DOSIS.map(dosis => P.armarClub(D, { dosis, semanas: 12 }));
  const tipos = r => r.semanas.map(s => s.tipo).join();
  assert.equal(tipos(a), tipos(b));
  assert.equal(tipos(b), tipos(c));
  a.semanas.forEach((s, i) => { if (s.total && b.semanas[i].total) { assert.ok(s.total <= b.semanas[i].total && b.semanas[i].total <= c.semanas[i].total, 'semana ' + s.n); } });
  assert.deepEqual([a, b, c].map(r => r.semanas[0].total), [38, 44, 50]);
  assert.notEqual(a.txt, c.txt);
  // el fondo largo de la semana 3 crece con la dosis (10, 15 y 18 km en la grilla)
  assert.match(a.txt, /DIA \| E \| 10 km \| Doble turno/);
  assert.match(c.txt, /DIA \| E \| 18 km \| Doble turno/);
});

test('la lógica dinámica se conserva: las semanas no siguen siempre el mismo orden, y la semana de descarga baja el volumen', () => {
  const r = P.armarClub(D, { dosis: 'B', semanas: 22 });
  const tipos = r.semanas.map(s => s.tipo);
  assert.ok(tipos.includes('Mantenimiento'));
  assert.notEqual(tipos[8], tipos[0]);   // el primer mes arranca con Ajuste y el tercero con Control: no es siempre la misma secuencia
  assert.deepEqual(tipos.slice(0, 4), ['Ajuste', 'Control', 'Choque', 'Descarga']);
  assert.deepEqual(tipos.slice(4, 8), ['Ajuste', 'Carga', 'Choque', 'Descarga']);
  assert.deepEqual(tipos.slice(8, 12), ['Control', 'Carga', 'Choque', 'Descarga']);
  [3, 7, 11, 15, 19].forEach(n => { const choque = r.semanas[n - 1], descarga = r.semanas[n]; if (choque.total && descarga.total) assert.ok(descarga.total < choque.total, 'descarga de la semana ' + (n + 1)); });
});

test('a cada semana se le cuenta al socio qué le pasa, en palabras comunes y no con el nombre del microciclo', () => {
  const r = P.armarClub(D, { dosis: 'A', semanas: 8 });
  const f = M.parsearFicha(r.txt);
  const etiquetas = f.semanas.map(s => s.etiqueta);
  assert.deepEqual(etiquetas.slice(0, 4), ['arrancamos: acomodamos el cuerpo', 'seguimos y vemos cómo venís', 'la semana más fuerte del mes', 'aflojamos para asimilar lo trabajado']);
  for (const e of etiquetas) assert.doesNotMatch(e, /ajuste|control|carga|choque|descarga|microciclo/i);
  assert.deepEqual(M.auditarPlan(r.txt, { semanas: 8, dias: 5, nivel: 'Intermedio', lugares: CTX.lugares, material: CTX.material }), []);
});

test('la semana 10 viene sin kilómetros en la planilla original: se omite el total en vez de inventarlo', () => {
  const r = P.armarClub(D, { dosis: 'B', semanas: 10 });
  assert.match(r.txt, /# SEMANA 10 \|  \| sumamos trabajo/);
  assert.equal(r.semanas[9].total, 0);
});

test('lo que se pide fuera de rango se acota y un tipo de dosis raro vuelve a A', () => {
  assert.equal(P.armarClub(D, { dosis: 'B', semanas: 99 }).semanas.length, 22);
  assert.equal(P.armarClub(D, { dosis: 'B', semanas: -5 }).semanas.length, 1);
  assert.equal(P.armarClub(D, { dosis: 'B', semanas: 0 }).semanas.length, 4);   // sin dato, el valor de siempre
  assert.equal(P.armarClub(D, { dosis: 'B', semanas: 'x' }).semanas.length, 4);
  assert.equal(P.armarClub(D, { dosis: 'Z', semanas: 4 }).dosis, 'A');
});

test('la limpieza saca lo que es del profe, arregla la ortografía de la planilla y no inventa nada', () => {
  const l = P.limpiar;
  assert.equal(l('Fraccionado\nIntensidad: 85% Ritmo VAM (algo duro)\nPausa: 1\''), "Fraccionado · Intensidad: algo duro · Pausa: 1'");
  assert.equal(l('Continuo uniforme\n4 kilometros, suave (60% VAM)'), 'Continuo uniforme · 4 kilómetros, suave');
  assert.equal(l('Drilles tecnicos (5min) + 2km de trote suave'), 'Ejercicios de técnica (5 min) + 2 km de trote suave');
  assert.equal(l('3 kilometro suave de afloje'), '3 kilómetros suave de vuelta a la calma');
  assert.equal(l('1600mts suave como afloje'), '1600 m suave de vuelta a la calma');
  assert.equal(l('1 kilometro suave'), '1 kilómetro suave');
  assert.equal(l('Circuito de fuerza (ver abajo) 10 min', '(a, b)'), 'Circuito de fuerza (a, b) 10 min');
  assert.equal(l('Circuito de fuerza (ver abajo) 10 min'), 'Circuito de fuerza 10 min');
  assert.equal(l('Realizar primiero el circuito 1\nCircuito de fuerza desde la App'), 'Realizar primero el circuito 1 · Circuito de fuerza');
  assert.equal(l('Continuo UNIFORME\n10 km, 1400mts'), 'Continuo uniforme · 10 km, 1400 m');
  assert.equal(l('3 a 4 x ver circuito (600mts)'), '3 a 4 x un circuito de 600 m');
  assert.equal(l('Intensidad: suave (zona 2)'), 'Intensidad: suave');
  assert.equal(l('   \n\n  '), '');
});

test('armar un plan del club no usa IA ni red: es una función pura que tarda milisegundos', () => {
  const t = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) P.armarClub(D, { dosis: 'C', semanas: 22 });
  const ms = Number(process.hrtime.bigint() - t) / 1e6 / 20;
  assert.ok(ms < 50, 'cada plan de 22 semanas tardó ' + ms + ' ms');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'web', 'entrenamiento_plantillas.js'), 'utf8');
  assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|llamarIA|localStorage|document\./);
});
