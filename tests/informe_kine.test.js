// Informe kinésico (15/12/2026): cuentas, lectura de fotos y armado del informe. Datos inventados, ninguno real.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const K = require('../web/informe_kine.js');
const EV = require('../web/informe_kine_evidencia.js');

test('asimetría: (mayor − menor) ÷ mayor × 100', () => {
  assert.strictEqual(Math.round(K.asimetria(45, 44) * 10) / 10, 2.2);
  assert.strictEqual(Math.round(K.asimetria(30, 40) * 10) / 10, 25);
  assert.strictEqual(K.asimetria(null, 40), null);
  assert.strictEqual(K.asimetria(0, 0), null);
});

test('movilidad: criterios de MOVE', () => {
  assert.deepStrictEqual(K.lecturaMovilidad('libre', 50, 49, 2), [['simétrica', 'verde']]);
  assert.deepStrictEqual(K.lecturaMovilidad('libre', 50, 30, 40), [['diferencia', 'ambar']]);
  assert.deepStrictEqual(K.lecturaMovilidad('tobillo', 45, 44, 2), [['sobre 40°', 'verde']]);
  assert.deepStrictEqual(K.lecturaMovilidad('tobillo', 45, 38, 15.5), [['izquierda reducida', 'ambar']]);
  assert.deepStrictEqual(K.lecturaMovilidad('rotacion_total', 95, 93, 2), [['sobre 90°', 'verde']]);
  assert.deepStrictEqual(K.lecturaMovilidad('rotacion_total', 85, 85, 0), [['intermedio (80–90°)', 'ambar']]);
  assert.deepStrictEqual(K.lecturaMovilidad('rotacion_total', 70, 70, 0), [['por debajo de 80°', 'ambar']]);
});

test('carga: lee fechas con y sin año y avisa lo que no entiende', () => {
  const r = K.leerCarga('13/11 4,3\n2026-11-16 15.2 km\n\nbasura\n31/02 5', '2026-12-10');
  assert.deepStrictEqual(r.regs, [{ f: '2026-11-13', km: 4.3 }, { f: '2026-11-16', km: 15.2 }]);
  assert.strictEqual(r.errores.length, 2);
  // una fecha sin año que caería después de la evaluación es del año anterior
  assert.strictEqual(K.leerCarga('20/12 5', '2026-01-10').regs[0].f, '2025-12-20');
});

test('carga: semanas de 7 días hacia atrás desde la evaluación', () => {
  const { regs } = K.leerCarga('10/11 10\n12/11 5\n20/11 8\n26/11 20\n03/12 30', '2026-12-04');
  const sem = K.semanasCarga(regs, '2026-12-04', 3);
  assert.deepStrictEqual(sem.map(s => s.km), [13 - 5, 20, 30].map((x, i) => [8, 20, 30][i]));
  assert.strictEqual(sem[2].ini, '2026-11-28');
  assert.strictEqual(sem[2].fin, '2026-12-04');
});

// puntos de un cuerpo inventado: 33 puntos, solo importan los que usa la lectura
function cuerpo(m) {
  const l = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.99 }));
  Object.keys(m).forEach(i => { l[i] = Object.assign({ visibility: 0.99 }, m[i]); });
  return l;
}

test('foto de perfil: flexión de rodilla, tronco y profundidad', () => {
  // hombro 11, cadera 23, rodilla 25, tobillo 27, talón 29, pie 31 (cuerpo mirando a la derecha)
  const l = cuerpo({ 11: { x: 0.40, y: 0.30 }, 23: { x: 0.40, y: 0.60 }, 25: { x: 0.55, y: 0.55 }, 27: { x: 0.50, y: 0.85 }, 29: { x: 0.46, y: 0.88 }, 31: { x: 0.58, y: 0.88 } });
  const r = K.leerPerfil(K.puntos(l, 1000, 1000));
  assert.strictEqual(r.medidas.lado, 'izquierdo');
  assert.strictEqual(r.medidas.tronco, 0);
  assert.strictEqual(r.medidas.profundidad, 'profunda');
  assert.ok(r.medidas.flexion === 118, 'flexión ' + r.medidas.flexion);
  assert.ok(r.conf >= 0.5);
});

test('foto de frente: rodilla por dentro de la línea del pie = colapso', () => {
  // cadera i=23 (x .60) d=24 (x .40); rodilla derecha (26) cae hacia adentro
  const l = cuerpo({ 23: { x: 0.60, y: 0.50 }, 24: { x: 0.40, y: 0.50 }, 25: { x: 0.62, y: 0.70 }, 26: { x: 0.52, y: 0.70 }, 27: { x: 0.63, y: 0.90 }, 28: { x: 0.37, y: 0.90 } });
  const r = K.leerFrente(K.puntos(l, 1000, 1000));
  assert.deepStrictEqual(r.medidas.colapso, ['derecha']);
  const sin = K.leerFrente(K.puntos(cuerpo({ 23: { x: 0.60, y: 0.50 }, 24: { x: 0.40, y: 0.50 }, 25: { x: 0.64, y: 0.70 }, 26: { x: 0.36, y: 0.70 }, 27: { x: 0.63, y: 0.90 }, 28: { x: 0.37, y: 0.90 } }), 1000, 1000));
  assert.deepStrictEqual(sin.medidas.colapso, []);
});

const base = () => Object.assign(K.borradorVacio('Lic. Prueba'), { nombre: 'Socio de Prueba', edad: '40', fecha: '2026-12-10', region: 'Rodilla' });

test('informe: solo aparece lo que se cargó y todo lo escrito va escapado', () => {
  const f = base();
  f.nombre = '<img src=x onerror=alert(1)>';
  f.antecedentes[0].dato = '<script>x</script> corre **3 veces** por semana';
  f.pruebas = [{ prueba: 'Prueba A', resultado: 'positivo', lectura: '', tono: '' }];
  const { html } = K.htmlInforme(f, {});
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('<strong>3 veces</strong>'));
  assert.ok(html.includes('presente'));          // «positivo» completa la lectura
  assert.ok(!html.includes('Movilidad'));        // sin mediciones, sin sección
  assert.ok(!html.includes('Carga de entrenamiento'));
});

test('informe: movilidad con asimetría y rotación total calculadas', () => {
  const f = base();
  f.movilidad = [
    { nombre: 'Tobillo', tipo: 'tobillo', d: '45', i: '44', lectura: '' },
    { nombre: 'RI', tipo: 'rot_int', d: '40', i: '38', lectura: '' },
    { nombre: 'RE', tipo: 'rot_ext', d: '50', i: '45', lectura: '' },
    { nombre: 'Rotación total', tipo: 'rotacion_total', d: '', i: '', lectura: '' },
  ];
  const { html, avisos } = K.htmlInforme(f, {});
  assert.deepStrictEqual(avisos, []);
  assert.ok(html.includes('2,2%'));             // 45 vs 44
  assert.ok(html.includes('90°') && html.includes('83°'));   // 40+50 y 38+45
  assert.ok(html.includes('sobre 40°'));
  assert.ok(html.includes('intermedio (80–90°)') || html.includes('izquierda intermedio'));
});

test('informe: la rotación total sin sus dos rotaciones avisa en vez de inventar', () => {
  const f = base();
  f.movilidad = [{ nombre: 'Rotación total', tipo: 'rotacion_total', d: '', i: '', lectura: '' }];
  assert.strictEqual(K.htmlInforme(f, {}).avisos.length, 1);
});

test('informe: carga de carrera arma gráfico, semanas y razón aguda:crónica', () => {
  const f = base();
  f.cargaTxt = ['10/11 6', '13/11 5', '17/11 7', '20/11 6', '24/11 8', '27/11 6', '01/12 7', '03/12 21', '05/12 17', '08/12 14'].join('\n');
  f.cargaDestacar = '3/12';
  const { html, refs } = K.htmlInforme(f, {});
  assert.ok(html.includes('<svg') && html.includes('Máximo previo'));
  assert.ok(html.includes('Volumen de carrera antes de la lesión'));
  assert.ok(/razón de carga aguda:crónica es de \d/.test(html));
  assert.deepStrictEqual(refs.sort(), ['bowen2019', 'ding2026', 'gabbett2016']);
});

test('informe: fotos con lectura automática salen en la tabla de hallazgos; las no incluidas, no', () => {
  const f = base();
  const perfil = { vista: 'perfil', estado: 'ok', incluir: true, dataUrl: 'data:image/jpeg;base64,AAAA', medidas: { lado: 'izquierdo', flexion: 95, tronco: 34, direccion: 'adelante', profundidad: 'profunda' } };
  const frente = { vista: 'frente', estado: 'ok', incluir: false, dataUrl: 'data:image/jpeg;base64,BBBB', medidas: { adentro: { derecha: 1, izquierda: 2 }, colapso: [] } };
  const { html } = K.htmlInforme(f, { perfil, frente, extra: [] });
  assert.ok(html.includes('inclinado hacia adelante'));
  assert.ok(html.includes('data:image/jpeg;base64,AAAA'));
  assert.ok(!html.includes('BBBB'));
  assert.ok(html.includes('Medidas aproximadas'));
  // corregir el número a mano cambia el texto
  perfil.medidas.tronco = 10;
  assert.ok(K.htmlInforme(f, { perfil }).html.includes('erguido'));
});

test('informe: guías y plan con cita traen sus referencias, sin repetirlas', () => {
  const f = base();
  f.guias = ['lumbar_guia_activo', 'lumbar_guia_reposo'];
  f.plan = [{ t: 'bib', id: 'lumbar_plan_ejercicio' }, { t: 'libre', texto: 'Control en **2 semanas**' }];
  const { html, refs } = K.htmlInforme(f, {});
  assert.ok(refs.length > 0 && new Set(refs).size === refs.length);
  refs.forEach(r => assert.ok(EV.referencias[r], r));
  assert.ok(html.includes('Control en <strong>2 semanas</strong>'));
  assert.ok(html.includes('Referencias'));
});

test('evidencia: todo bloque tiene lugar, nombre y referencias que existen', () => {
  Object.keys(EV.bloques).forEach(id => {
    const b = EV.bloques[id];
    assert.ok(b.lugar && b.nombre !== undefined, id);
    (b.refs || []).forEach(r => assert.ok(EV.referencias[r], id + ' → ' + r));
  });
  // lo que afirma una guía lleva autor y año
  Object.keys(EV.bloques).filter(id => EV.bloques[id].lugar === 'guias').forEach(id => assert.match(EV.bloques[id].respaldo, /\(\w[^)]*\d{4}\)/, id));
});

test('privacidad: el módulo no habla con el servidor ni guarda en disco', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'informe_kine.js'), 'utf8');
  assert.ok(!/cliente\.llamar|fetch\(|XMLHttpRequest|localStorage|sendBeacon/.test(src));
});

test('carga: si la última salida quedó más de una semana antes de la evaluación, las semanas terminan en esa salida', () => {
  const f = base();
  f.fecha = '2026-12-15';
  f.cargaTxt = ['10/11 6', '17/11 7', '24/11 8', '01/12 7', '03/12 21', '08/12 14'].join('\n');
  const { html } = K.htmlInforme(f, {});
  assert.ok(html.includes('2 al 8/12'));
  assert.ok(!html.includes('9 al 15/12'));
});

const TS = require('../web/informe_kine_tests.js');

test('pruebas por zona: están las 9 zonas y cada prueba trae su referencia', () => {
  assert.deepStrictEqual(Object.keys(TS), ['hombro', 'codo', 'cervical', 'lumbar', 'cadera', 'rodilla', 'tobillo', 'mano', 'pie']);
  const tests = z => TS[z].secs.reduce((a, s) => a + s.items.filter(i => i.k === 'test').length, 0);
  Object.keys(TS).forEach(z => assert.ok(tests(z) >= 10, z + ' tiene ' + tests(z)));
  const total = Object.keys(TS).reduce((a, z) => a + tests(z), 0);
  assert.ok(total >= 200, 'total ' + total);
  const lachman = TS.rodilla.secs.find(s => s.etq === 'LCA').items.find(i => /Lachman/.test(i.n));
  assert.match(lachman.s, /Sn 0\.85/);
});

test('pruebas por zona: solo salen en el informe las que se marcaron, con sus lados', () => {
  const f = base();
  const sec = TS.rodilla.secs.find(s => s.etq === 'LCA'), lach = sec.items.find(i => /Lachman/.test(i.n)), cajon = sec.items.find(i => /Cajón anterior/.test(i.n));
  f.res[K.claveRes('rodilla', 'LCA', lach.n)] = { d: 'pos', i: 'neg', c: {} };
  f.res[K.claveRes('rodilla', 'LCA', cajon.n)] = { d: '', i: '', c: {} };    // sin marcar: no sale
  const { html } = K.htmlInforme(f, {});
  assert.ok(html.includes('Pruebas de rodilla'));
  assert.ok(html.includes('Lachman'));
  assert.ok(!html.includes('Cajón anterior'));
  assert.ok(html.includes('positivo') && html.includes('negativo'));
  assert.ok(html.includes('Sn 0.85'));
  assert.ok(!html.includes('Pruebas de hombro'));
});

test('pruebas por zona: campos, ROM y escalas; lo escrito va escapado', () => {
  const f = base();
  const rom = TS.cadera.secs.find(s => s.etq === 'ROM').items[0];
  f.res[K.claveRes('cadera', 'ROM', rom.n)] = { c: { 0: '110', 1: '<b>3</b>' } };
  const esc1 = TS.codo.secs.find(s => s.etq === 'Escalas').items[0];
  f.res[K.claveRes('codo', 'Escalas', esc1.n)] = { v: '45/100' };
  const { html } = K.htmlInforme(f, {});
  assert.ok(html.includes('Pruebas de cadera') && html.includes('110'));
  assert.ok(!html.includes('<b>3</b>') && html.includes('&lt;b&gt;3&lt;/b&gt;'));
  assert.ok(html.includes('45/100'));
});

test('pruebas por zona: los emojis de las planillas no pasan al informe impreso', () => {
  const f = base();
  const sec = TS.rodilla.secs.find(s => s.etq === 'LCA'), lach = sec.items.find(i => /Lachman/.test(i.n));
  assert.ok(/\p{Extended_Pictographic}/u.test(lach.n));
  f.res[K.claveRes('rodilla', 'LCA', lach.n)] = { d: 'pos', i: '', c: {} };
  assert.ok(!/\p{Extended_Pictographic}/u.test(K.htmlInforme(f, {}).html));
});
