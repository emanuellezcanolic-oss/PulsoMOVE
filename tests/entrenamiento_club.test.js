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
  assert.equal(sesiones, 3447);   // sin los días que eran solo fuerza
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
  assert.match(a.txt, /DIA \| [A-G] \| 10 km \|/);
  assert.match(c.txt, /DIA \| [A-G] \| 18 km \|/);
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

// ---- «1/2 cuestas» y las abreviaturas de la planilla, en palabras (08/12/2026) ----
test('«3 x 3 1/2 cuestas» se lee «3 series de 3 cuestas y media», y «3 x 1/2 escalera», «3 series de media escalera»', () => {
  const l = P.limpiar;
  assert.equal(l("Fraccionado\n\n3 x 3 1/2 cuestas + 3 x 4 1/2 escaleras\nIntensidad: moderado\nPausa: 2'"), "Fraccionado · 3 series de 3 cuestas y media + 3 series de 4 escaleras y media · Intensidad: moderado · Pausa: 2'");
  assert.equal(l("2 series x 5 1/2 cuestas"), '2 series de 5 cuestas y media');
  assert.equal(l('3 x 4 escaleras y medias'), '3 series de 4 escaleras y media');
  assert.equal(l('3 x 5 escaleras y media'), '3 series de 5 escaleras y media');
  assert.equal(l('3 x 1/2 escalera en estocada'), '3 series de media escalera en estocada');
  assert.equal(l('3 x 1/2 escaleras max vel'), '3 series de media escalera a máxima velocidad');
  assert.equal(l('2 x 4 medias escaleras'), '2 series de 4 medias escaleras');
  assert.equal(l('3 x 3 a 4 escaleras completas'), '3 series de 3 a 4 escaleras completas');
  assert.equal(l('3 x 10\' circuito 0'), "3 x 10' circuito 0", 'lo que no es de cuestas ni escaleras no se toca');
});

test('las pausas chica y grande (mP y MP) y los saltos de la escalera se escriben completos', () => {
  const l = P.limpiar;
  assert.equal(l("mP: 1' / MP: 2'"), "Pausa corta de 1' entre repeticiones y pausa larga de 2' entre series");
  assert.equal(l("MP: 1'; MP: 2'"), "Pausa corta de 1' entre repeticiones y pausa larga de 2' entre series");
  assert.equal(l('Circuito + 30" mP ⏎ + 500m progresivo + 2\' MP'), 'Circuito + 30" de pausa corta · + 500 m progresivo + 2\' de pausa larga');
  assert.equal(l('3 x 1/2 escalera salto max bipodal'), '3 series de media escalera saltando lo más alto posible con los dos pies');
  assert.equal(l('3 x 1/2 escalera ssalto 1 pie · Alternando 1 bloque c/ pie'), '3 series de media escalera saltando con un pie · Alternando 1 bloque con cada pie');
  assert.equal(l('3 x 1/2 escalera salto reactivo 2 pies'), '3 series de media escalera con saltos rápidos con los dos pies, apenas tocando cada escalón');
  assert.equal(l('Subir rapido, bajar suave'), 'Subir rápido, bajar suave');
});

test('en las 66 combinaciones no queda ningún «1/2», «mP» ni «MP», y cada sesión de cuestas o escaleras se explica con medidas aproximadas', () => {
  let conTerreno = 0;
  for (const dosis of DOSIS) for (let n = 1; n <= 22; n++) {
    const r = P.armarClub(D, { dosis, semanas: n });
    assert.ok(!/1\/2|\b[mM]P\b|\by medias\b/.test(r.txt), `${dosis} ${n}: quedó una abreviatura`);
    const f = M.parsearFicha(r.txt);
    f.semanas.forEach(s => s.dias.forEach(d => {
      const t = d.pr.map(p => p.txt).join(' ');
      if (/cuesta|escalera/i.test(t)) {
        conTerreno++;
        assert.ok(/300 metros/.test(d.nota) && /25 escalones/.test(d.nota) && /la que tengas cerca/.test(d.nota) && /y media/i.test(d.nota), `${dosis} ${n} ${d.nombre}: falta la explicación del terreno`);
        assert.ok(/sin cuestas ni escaleras cerca: usá la que tengas/.test(d.alt) && /90 segundos/.test(d.alt), 'la alternativa explica qué hacer sin terreno');
      }
      assert.ok(!d.nota || d.nota.length <= 900, 'la explicación no es un texto interminable');
    }));
  }
  assert.ok(conTerreno >= 30, `${conTerreno} con terreno`);
});

test('la medida de una cuesta sale de la planilla («cuestas (300m~)») y las explicaciones nombran cada tipo de sesión', () => {
  assert.ok(JSON.stringify(D).includes('300m~'));
  assert.equal(P.MEDIDAS.cuesta, 300); assert.equal(P.MEDIDAS.mediaCuesta, 150);
  assert.match(P.explicar('Fraccionado alternando sentido · 4 x un circuito de 800 m'), /cambiar de dirección en cada vuelta/);
  assert.match(P.explicar('Fraccionado · 6 x 500 m en progresivo'), /Fraccionado: corrés tramos/);
  assert.match(P.explicar('Continuo variable · cambios de ritmo'), /Continuo variable/);
  assert.match(P.explicar('Continuo uniforme · 5 km suave'), /mismo ritmo todo el tiempo/);
  assert.match(P.explicar('Test de 2 km · 2 km al mejor ritmo'), /anotás el tiempo/);
  assert.match(P.explicar('Pausa corta de 1 entre repeticiones'), /pausa corta es la que hacés entre repeticiones/i);
  assert.equal(P.explicar('Movilidad articular'), '');
  assert.ok(!/\|/.test(P.explicar('Fraccionado | en cuestas')));
});

// Regla de Emanuel (13/12/2026): un plan de correr es solo correr, también el del club
test('las 66 combinaciones no traen fuerza, zona media, saltos, técnica ni movilidad', () => {
  for (const dosis of DOSIS) for (let n = 1; n <= 22; n++) {
    const r = P.armarClub(D, { dosis, semanas: n });
    const hallado = /fuerza(?! a)|zona media|salto|estocada|plancha|puente|sentadilla|\bdril|ejercicios de t[eé]cnica|t[eé]cnica de carrera|movilidad|estabilidad/i.exec(r.txt);
    assert.equal(hallado, null, `${dosis} ${n}: ${hallado && r.txt.slice(Math.max(0, hallado.index - 80), hallado.index + 60)}`);
  }
});

test('la distancia de la prueba cambia la salida larga de la plantilla', () => {
  require('../web/entrenamiento_condiciones.js');
  const B = require('../web/entrenamiento_biblioteca.js');
  const largo = distancia => Math.max(...B.armar({ deporte: 'Running', nivel: 'Intermedio', objetivo: 'competencia', dias: 3, semanas: 8, distancia }).sesiones.filter(s => s.rol === 'larga').map(s => s.min));
  assert.ok(largo('5k') < largo('10k') && largo('10k') < largo('21k') && largo('21k') < largo('42k'), [largo('5k'), largo('10k'), largo('21k'), largo('42k')].join(' '));
  assert.equal(B.armar({ deporte: 'Running', distancia: 'cualquiera' }).opciones.distancia, '');
});
