// Plan combinado (08/12/2026): caminata + bici + trote suave, armado en el código, sin IA.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../web/entrenamiento_plantillas.js');
const M = require('../web/entrenamiento_motor.js');

const minutos = s => Number(String(s).replace(/[^0-9]/g, ''));
const armar = o => { const r = P.armarMix(o); const f = M.parsearFicha(r.txt); assert.ok(f, 'tiene que leerse como ficha'); return { r, f }; };
const diasDe = s => s.dias.map(d => minutos(d.total));
const NIVELES = ['Principiante', 'Intermedio'];

test('todas las combinaciones (nivel × días × semanas × actividades) son fichas válidas, con las cuentas cerradas y sin jerga', () => {
  const prohibido = /microciclo|mesociclo|ACWR|\bTSS\b|umbral|VO2|\bdrill|\bwarm|\bcool|undefined|\bNaN\b|\bonline\b|\bafloje\b/i;
  const combos = [['caminata'], ['bici'], ['trote'], ['caminata', 'bici'], ['caminata', 'trote'], ['bici', 'trote'], ['caminata', 'bici', 'trote']];
  let n = 0;
  for (const nivel of NIVELES) for (const dias of [2, 3, 4, 5, 6, 7]) for (const semanas of [4, 8, 12]) for (const actividades of combos) {
    const { r, f } = armar({ nivel, dias, semanas, actividades });
    const rotulo = `${nivel} ${dias}d ${semanas}s ${actividades}`;
    assert.equal(f.semanas.length, semanas, rotulo);
    assert.deepEqual(M.auditarPlan(r.txt, { semanas, dias, nivel }), [], rotulo);
    assert.ok(!prohibido.test(r.txt), rotulo + ': jerga o basura en el plan');
    for (const s of f.semanas) {
      assert.equal(s.dias.length, dias, rotulo + ' semana ' + s.n);
      assert.ok(s.dias.every(d => d.pr.length && d.ec && d.af), rotulo);
      // el total de la semana es la suma de sus días
      const suma = diasDe(s).reduce((a, b) => a + b, 0);
      const h = /(\d+) h(?: (\d+))?/.exec(s.total);
      const declarado = h ? Number(h[1]) * 60 + Number(h[2] || 0) : minutos(s.total);
      assert.equal(declarado, suma, rotulo + ' semana ' + s.n + ': ' + s.total + ' vs ' + suma);
    }
    n++;
  }
  assert.equal(n, 2 * 6 * 3 * 7);
});

test('el aviso médico llega a la ficha: la línea OJO es una sola y trae las cuatro advertencias', () => {
  const { f } = armar({ nivel: 'Principiante', semanas: 4, dias: 3 });
  assert.ok(f.bases.ojo.some(x => /dolor en el pecho/.test(x) && /médico/.test(x)));
  assert.ok(f.bases.ojo.some(x => /meta de pasos/.test(x)));
  assert.ok(f.bases.ojo.length >= 4);
});

test('la carga sube de a poco: nunca más de ~12% entre semanas seguidas que no son descarga, y la descarga baja', () => {
  for (const nivel of NIVELES) for (const dias of [3, 5, 7]) {
    const { r } = armar({ nivel, dias, semanas: 12 });
    const t = r.semanas.map(s => s.total);
    for (let i = 1; i < t.length; i++) {
      if (r.semanas[i].descarga) assert.ok(t[i] < t[i - 1], `${nivel} ${dias}d semana ${i + 1}: la descarga tiene que bajar`);
      else if (!r.semanas[i - 1].descarga) assert.ok(t[i] <= t[i - 1] * 1.12, `${nivel} ${dias}d semana ${i + 1}: ${t[i - 1]} → ${t[i]}`);
    }
    assert.deepEqual(r.semanas.map(s => s.descarga), Array.from({ length: 12 }, (_, i) => i % 4 === 3));
  }
});

test('los pasos diarios arrancan según el nivel, nunca bajan, no se pasan del tope y se pueden elegir', () => {
  const a = armar({ nivel: 'Principiante', semanas: 12, dias: 5 }).r.semanas.map(s => s.pasos);
  assert.equal(a[0], 6000);
  for (let i = 1; i < a.length; i++) assert.ok(a[i] >= a[i - 1]);
  assert.ok(a[11] <= 9000, 'tope = 1,5 veces el de partida');
  assert.ok(a[11] > a[0] && a[11] >= 7500, 'a lo largo de las semanas la meta de pasos sube');
  assert.equal(armar({ nivel: 'Intermedio', semanas: 4, dias: 4 }).r.semanas[0].pasos, 8000);
  const c = armar({ nivel: 'Principiante', semanas: 4, dias: 4, pasos: 7000 });
  assert.equal(c.r.semanas[0].pasos, 7000);
  assert.ok(/pasos diarios: 7000/.test(c.f.semanas[0].etiqueta));
  // un valor absurdo se acota
  assert.equal(armar({ nivel: 'Principiante', semanas: 4, dias: 4, pasos: 90000 }).r.semanas[0].pasos, 12000);
  assert.equal(armar({ nivel: 'Principiante', semanas: 4, dias: 4, pasos: 10 }).r.semanas[0].pasos, 3000);
});

test('el trote respeta a quien empieza: no aparece en las primeras semanas del principiante, nunca dos días seguidos y siempre alternado con caminata', () => {
  for (const [dias, actividades] of [3, 4, 5, 6, 7].flatMap(d => [['caminata', 'bici', 'trote'], ['trote'], ['bici', 'trote']].map(a => [d, a]))) {
    const { f } = armar({ nivel: 'Principiante', semanas: 12, dias, actividades });
    f.semanas.forEach(s => {
      const trote = s.dias.map(d => /trote/i.test(d.nombre));
      if (s.n <= 2) assert.ok(!trote.some(Boolean), `${dias}d semana ${s.n}: todavía no hay trote`);
      for (let i = 1; i < trote.length; i++) assert.ok(!(trote[i] && trote[i - 1]), `${dias}d semana ${s.n}: trote dos días seguidos`);
      assert.ok(trote.filter(Boolean).length <= Math.ceil(dias / 3));
      s.dias.filter(d => /trote/i.test(d.nombre)).forEach(d => assert.ok(/de trote muy suave y \d+' de caminata/.test(d.pr[0].txt) && d.alt, `${dias}d semana ${s.n}: el trote va con pausas caminando y con alternativa`));
    });
  }
});

test('el trote sube de a un escalón y en la semana de descarga no se hace más largo que en la anterior', () => {
  const { f } = armar({ nivel: 'Principiante', semanas: 12, dias: 4, actividades: ['trote', 'caminata'] });
  const tramo = s => { const d = s.dias.find(x => /trote/i.test(x.nombre)); if (!d) return 0; const m = /(\d+) veces: (\d+)' de trote/.exec(d.pr[0].txt); return m ? Number(m[1]) * Number(m[2]) : 0; };
  const t = f.semanas.map(tramo);
  assert.ok(t.some(x => x > 0));
  for (let i = 1; i < t.length; i++) if (t[i] && t[i - 1]) assert.ok(t[i] <= t[i - 1] * 1.8 || i % 4 === 0, 'semana ' + (i + 1) + ': ' + t[i - 1] + ' → ' + t[i]);
  f.semanas.filter(s => s.n % 4 === 0 && s.n > 4).forEach(s => assert.ok(tramo(s) <= tramo(f.semanas[s.n - 2]), 'descarga semana ' + s.n));
});

test('se respetan las actividades elegidas: lo que no se tilda no aparece', () => {
  const sin = (acts, rx) => armar({ nivel: 'Intermedio', semanas: 8, dias: 6, actividades: acts }).f.semanas.every(s => s.dias.every(d => !rx.test(d.nombre)));
  assert.ok(sin(['caminata', 'bici'], /trote/i));
  assert.ok(sin(['caminata', 'trote'], /bici/i));
  assert.ok(sin(['bici'], /trote|caminata/i));
  const solo = armar({ nivel: 'Principiante', semanas: 4, dias: 4, actividades: ['bici'] }).f;
  assert.ok(solo.semanas.every(s => s.dias.every(d => /bici/i.test(d.nombre))));
  const camina = armar({ nivel: 'Principiante', semanas: 4, dias: 4, actividades: ['caminata'] }).f;
  assert.ok(camina.semanas.every(s => s.dias.every(d => /caminata|caminando/i.test(d.nombre))));
});

test('la salida larga cae siempre en el último día y es la más larga de la semana', () => {
  for (const nivel of NIVELES) for (const dias of [3, 5, 7]) {
    const { f } = armar({ nivel, semanas: 8, dias });
    f.semanas.forEach(s => {
      const m = diasDe(s), ultimo = s.dias[s.dias.length - 1];
      assert.ok(/larga/i.test(ultimo.nombre), `${nivel} ${dias}d semana ${s.n}`);
      assert.equal(m[m.length - 1], Math.max(...m), `${nivel} ${dias}d semana ${s.n}: la larga es la más larga`);
    });
  }
});

test('cada tramo difícil entra desde la semana 3 y el nombre de cada sesión describe lo que dice su texto', () => {
  const { f } = armar({ nivel: 'Principiante', semanas: 8, dias: 7, actividades: ['caminata', 'bici'] });
  f.semanas.forEach(s => s.dias.forEach(d => {
    if (/tramos (más rápidos|de más ritmo)/.test(d.nombre)) {
      assert.ok(s.n >= 3, 'tramos con ritmo recién desde la semana 3');
      assert.ok(/tramos/.test(d.pr[0].txt), 'el texto cuenta los tramos que anuncia el nombre');
    }
    if (/subidas/.test(d.nombre)) assert.ok(/subidas/.test(d.pr[0].txt));
    if (/movilidad/.test(d.nombre)) assert.ok(/mover cadera/.test(d.pr[0].txt));
  }));
});

test('los valores raros se acotan: nivel desconocido, días y semanas fuera de rango, sin actividades', () => {
  const a = P.armarMix({ nivel: 'Élite', semanas: 99, dias: 0, actividades: [] });
  assert.equal(a.nivel, 'Principiante');
  assert.equal(a.semanas.length, 12);
  assert.ok(a.semanas.every(s => s.sesiones >= 2));
  assert.equal(P.armarMix({ nivel: 'Intermedio', semanas: 4, dias: 40 }).semanas[0].sesiones, 7);
  assert.equal(P.armarMix({}).semanas.length, 8);
  assert.ok(M.parsearFicha(a.txt));
});

test('es una función pura: dos llamadas iguales dan el mismo texto y las opciones no se modifican', () => {
  const o = { nivel: 'Intermedio', semanas: 8, dias: 5, actividades: ['caminata', 'bici', 'trote'], pasos: 8500 };
  const copia = JSON.stringify(o);
  assert.equal(P.armarMix(o).txt, P.armarMix(o).txt);
  assert.equal(JSON.stringify(o), copia);
});

test('el plan sale sin llamar a la IA: no hay red ni claves en el módulo', () => {
  const fs = require('fs');
  const src = fs.readFileSync(require.resolve('../web/entrenamiento_plantillas.js'), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|groq|llamar\(/i.test(src));
});
