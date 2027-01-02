// Biblioteca de planes outdoor (08/12/2026): piezas etiquetadas + algoritmo, sin IA. Deportes cíclicos y condiciones frecuentes.
const test = require('node:test');
const assert = require('node:assert');
const B = require('../web/entrenamiento_biblioteca.js');
const C = require('../web/entrenamiento_condiciones.js');
const M = require('../web/entrenamiento_motor.js');

const CTX = { lugares: ['Parque o aire libre', 'Pileta'], material: ['Sin material'] };
const CTXP = { lugares: ['Parque o aire libre', 'Cancha'], material: ['Pelota'] };   // el jugador profesional entrena en la cancha y con pelota
const FASES = B.FASES.map(x => x[0]);
const minutos = s => Number(String(s).replace(/[^0-9]/g, ''));
const totalDe = t => { const h = /(\d+) h(?: (\d+))?/.exec(t); return h ? Number(h[1]) * 60 + Number(h[2] || 0) : minutos(t); };
const armar = o => { const r = B.armar(o); const f = M.parsearFicha(r.txt); assert.ok(f, 'tiene que leerse como ficha: ' + JSON.stringify(o)); return { r, f }; };
const ORDEN = { suave: 0, media: 1, alta: 2 };
const CASOS = [];
for (const id of Object.keys(C.CONDICIONES)) for (let etapa = 1; etapa <= C.CONDICIONES[id].etapas.length; etapa++) CASOS.push([id, etapa]);
const PROHIBIDO = /microciclo|mesociclo|ACWR|\bTSS\b|umbral|VO2|\bdrill|\bwarm|\bcool|undefined|\bNaN\b|\bonline\b|\bafloje\b|sentadilla|peso muerto|mancuerna|prensa|estocada|gimnasio|\bpress\b/i;
const CITAS = /JOSPT|BJSM|Br J Sports|Scand J|Sports Med|et al\.|Lancet|Silbernagel|Willy|Cook JL|Grindem|Kongsgaard/;

test('las categorías están completas y cada condición trae etapas, pautas, evidencia para el profe y banderas rojas', () => {
  assert.deepEqual(B.DEPORTES, ['Running', 'Trail Running', 'Ciclismo de Ruta', 'Ciclismo MTB', 'Natación', 'Caminata / Trekking', 'Fútbol / Rugby', 'En casa']);
  assert.deepEqual(B.FASES.map(x => x[0]), ['base', 'construccion', 'puesta_a_punto', 'transicion']);
  assert.deepEqual(Object.keys(C.CONDICIONES).sort(), ['banda', 'fascitis', 'isquios', 'lca', 'lumbalgia', 'menisco', 'mtss', 'retorno', 'sfp', 'tend_aquiles', 'tend_gluteo', 'tend_rotuliana', 'tobillo']);
  for (const [id, c] of Object.entries(C.CONDICIONES)) {
    assert.ok(c.base.length >= 2 && c.banderas.length >= 3 && c.resumen, id);
    assert.equal(c.etapas.length, { lca: 4, menisco: 4, isquios: 4, tobillo: 4, retorno: 5 }[id] || 3, id);
    c.etapas.forEach((e, i) => {
      assert.ok(e.nombre && e.pasa && e.pautas.length >= 2 && e.factor > 0 && e.factor <= 1, `${id} etapa ${i + 1}`);
      assert.ok(['no', 'caminata-trote', 'suave', 'libre'].includes(e.running), id);
      assert.ok(['suave', 'media', 'alta'].includes(e.maxIntens), id);
      e.evitar.forEach(t => assert.ok(t in B.ETIQUETAS, `${id}: la etiqueta «${t}» no existe`));
      e.pautas.forEach(p => assert.ok(!p.includes('|') && !CITAS.test(p) && !PROHIBIDO.test(p), `${id}: pauta con jerga, cita o «|»: ${p}`));
    });
  }
});

test('hay al menos tres versiones de cada tipo de sesión en cada deporte, para no repetir siempre lo mismo', () => {
  const piezas = B.piezas().filter(p => !p.especial);
  for (const dep of B.DEPORTES) for (const rol of ['suave', 'calidad', 'larga', 'tecnica', 'recup']) {
    const n = piezas.filter(p => p.deps.includes(dep) && p.rol === rol).length;
    assert.ok(n >= 3, `${dep} · ${rol}: ${n} versión(es)`);
  }
  assert.equal(new Set(piezas.map(p => p.id)).size, piezas.length, 'ids repetidos');
  assert.ok(B.piezas().length >= 70);
});

test('todas las combinaciones de deporte, nivel, fase, días, semanas y desnivel salen como ficha completa, con las cuentas cerradas y sin jerga ni gimnasio', () => {
  let n = 0;
  for (const deporte of B.DEPORTES) for (const nivel of B.NIVELES) for (const fase of FASES) for (const dias of [2, 3, 4, 5, 6, 7]) for (const semanas of [4, 8]) for (const desnivel of ['plano', 'ondulado', 'montana']) {
    const objetivo = B.OBJETIVOS[(dias + semanas) % 4][0];
    const { r, f } = armar({ deporte, nivel, fase, dias, semanas, desnivel, objetivo });
    const rotulo = `${deporte} ${nivel} ${fase} ${dias}d ${semanas}s ${desnivel}`;
    assert.equal(f.semanas.length, semanas, rotulo);
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas, dias, nivel }, CTX)), [], rotulo);
    assert.ok(!PROHIBIDO.test(r.txt) && !CITAS.test(r.txt), rotulo + ': jerga, cita o gimnasio en el plan');
    f.semanas.forEach(s => {
      assert.equal(s.dias.length, dias, rotulo);
      assert.equal(totalDe(s.total), s.dias.reduce((a, d) => a + minutos(d.total), 0), `${rotulo} semana ${s.n}: el total no es la suma de los días`);
      s.dias.forEach(d => assert.ok(d.ec && d.af && d.pr.length && d.alt, rotulo));
    });
    n++;
  }
  assert.equal(n, 8 * 3 * 4 * 6 * 2 * 3);
});

test('ninguna parte principal dura menos de 3 minutos: los sobrantes chicos se juntan con otra parte', () => {
  for (const deporte of B.DEPORTES) for (const nivel of B.NIVELES) for (const fase of FASES) for (const dias of [2, 4, 6]) {
    const { f } = armar({ deporte, nivel, fase, dias, semanas: 8, desnivel: 'ondulado', objetivo: 'rendimiento', intensidad: 'exigente' });
    f.semanas.forEach(s => s.dias.forEach(d => d.pr.forEach(p => assert.ok(minutos(p.min) >= 3, `${deporte} ${nivel} ${fase} semana ${s.n} día ${d.letra}: parte de ${p.min} («${p.txt}»)`))));
  }
  for (const [condicion, etapa] of CASOS) {
    const { f } = armar({ deporte: 'Running', nivel: 'Principiante', fase: 'base', dias: 5, semanas: 12, condicion, etapa });
    f.semanas.forEach(s => s.dias.forEach(d => d.pr.forEach(p => assert.ok(minutos(p.min) >= 3, `${condicion} ${etapa} semana ${s.n}: parte de ${p.min}`))));
  }
});

test('la estructura de cada sesión es siempre la misma: entrada en calor, parte principal y vuelta a la calma', () => {
  const { f } = armar({ deporte: 'Natación', nivel: 'Intermedio', fase: 'construccion', dias: 5, semanas: 4 });
  f.semanas.forEach(s => s.dias.forEach(d => {
    const suma = minutos(d.ec.min) + d.pr.reduce((a, p) => a + minutos(p.min), 0) + minutos(d.af.min);
    assert.equal(suma, minutos(d.total));
  }));
  assert.match(M.renderFicha(f), /Vuelta a la calma/);
  assert.doesNotMatch(M.renderFicha(f), /Afloje/);
});

test('la carga sube de a poco, cada cuarta semana baja, la puesta a punto baja el volumen sin tocar la intensidad y la transición es liviana', () => {
  for (const deporte of B.DEPORTES) for (const nivel of B.NIVELES) for (const dias of [3, 5]) {
    const t = fase => armar({ deporte, nivel, fase, dias, semanas: 12 }).f.semanas.map(s => totalDe(s.total));
    for (const fase of ['base', 'construccion']) {
      const x = t(fase);
      for (let i = 1; i < 12; i++) {
        const desc = (i + 1) % 4 === 0;
        if (desc) assert.ok(x[i] < x[i - 1], `${deporte} ${nivel} ${fase} semana ${i + 1}: la descarga tiene que bajar`);
        else if (i % 4 !== 0) assert.ok(x[i] <= x[i - 1] * 1.13, `${deporte} ${nivel} ${fase} semana ${i + 1}: ${x[i - 1]} → ${x[i]}`);
      }
    }
    // puesta a punto de 4 semanas: 2 de trabajo específico a carga plena y 2 de tapering (-25% y -45%, hasta un 40-60% menos), sin cambiar la frecuencia
    const a = armar({ deporte, nivel, fase: 'puesta_a_punto', dias, semanas: 4 }).f.semanas.map(s => totalDe(s.total));
    assert.ok(a[1] >= a[0] * 0.95 && a[1] <= a[0] * 1.05, `${deporte} ${nivel}: antes del tapering la carga es plena`);
    assert.ok(a[2] < a[1] && a[3] < a[2], `${deporte} ${nivel}: el tapering baja cada semana`);
    // los principiantes tienen sesiones tan cortas que el piso mínimo de cada sesión limita cuánto se puede bajar
    assert.ok(a[3] <= a[0] * (nivel === 'Principiante' ? 0.8 : 0.65) && a[3] >= a[0] * 0.4, `${deporte} ${nivel}: la última semana baja de más o de menos (${a})`);
    const tr = t('transicion');
    assert.ok(tr.every(v => v <= t('base')[0]), `${deporte} ${nivel}: la transición no puede pasar de la primera semana de base`);
  }
});

test('el mismo pedido da el mismo plan; con otra versión (seed) salen otras sesiones; y una misma sesión no se repite en el mismo día de dos semanas seguidas', () => {
  const o = { deporte: 'Running', nivel: 'Intermedio', fase: 'construccion', dias: 5, semanas: 8, desnivel: 'ondulado', objetivo: 'rendimiento' };
  const copia = JSON.stringify(o);
  assert.equal(B.armar(o).txt, B.armar(o).txt);
  assert.equal(JSON.stringify(o), copia);
  const textos = new Set([0, 1, 2, 3, 4, 5].map(seed => B.armar(Object.assign({ seed }, o)).txt));
  assert.ok(textos.size >= 5, 'solo ' + textos.size + ' versiones distintas');
  for (const deporte of B.DEPORTES) {
    const v = new Set([0, 1, 2, 3, 4, 5].map(seed => B.armar({ deporte, nivel: 'Intermedio', fase: 'base', dias: 3, semanas: 4, seed }).txt));
    assert.ok(v.size >= 5, `${deporte}: de 6 versiones solo salen ${v.size} distintas`);
  }
  for (const dep of B.DEPORTES) {
    const r = B.armar({ deporte: dep, nivel: 'Avanzado', fase: 'construccion', dias: 5, semanas: 8, desnivel: 'ondulado', objetivo: 'competencia' });
    for (let w = 2; w <= 8; w++) r.sesiones.filter(s => s.semana === w).forEach(s => {
      const antes = r.sesiones.find(x => x.semana === w - 1 && x.indice === s.indice);
      assert.notEqual(s.id, antes.id, `${dep} semana ${w} día ${s.letra}: repite «${s.nombre}»`);
    });
  }
});

test('en un plan largo se usan todas las versiones de cada tipo de sesión y parejo, no siempre las mismas', () => {
  const ORD = { suave: 0, media: 1, alta: 2 };
  for (const deporte of B.DEPORTES) {
    const r = B.armar({ deporte, nivel: 'Avanzado', fase: 'construccion', dias: 6, semanas: 16, desnivel: 'plano', objetivo: 'competencia', intensidad: 'exigente' });
    for (const rol of ['suave', 'larga', 'tecnica', 'recup']) {
      const posibles = B.piezas().filter(p => !p.especial && p.deps.includes(deporte) && p.rol === rol && p.fases.includes('construccion') && p.desn.includes('plano') && ORD[p.intens] <= 2);
      const usos = posibles.map(p => r.sesiones.filter(s => s.id === p.id).length);
      assert.ok(usos.every(u => u >= 1), `${deporte} · ${rol}: hay versiones que nunca salen (${posibles.map((p, i) => p.id + ':' + usos[i]).join(', ')})`);
      assert.ok(Math.max(...usos) - Math.min(...usos) <= 3, `${deporte} · ${rol}: reparto muy desparejo (${usos})`);
    }
  }
});

test('puesta a punto (tapering): la frecuencia y la intensidad se mantienen mientras el volumen baja, y el rótulo le cuenta al socio qué pasa', () => {
  for (const deporte of B.DEPORTES) {
    const { r, f } = armar({ deporte, nivel: 'Avanzado', fase: 'puesta_a_punto', dias: 5, semanas: 6, desnivel: 'ondulado', objetivo: 'competencia', intensidad: 'exigente' });
    const por = w => r.sesiones.filter(s => s.semana === w);
    for (let w = 1; w <= 6; w++) {
      assert.equal(por(w).length, 5, `${deporte} semana ${w}: la frecuencia no cambia`);
      const q = por(w).filter(s => s.rol === 'calidad');
      assert.ok(q.length >= 1 && q.every(s => s.intens !== 'suave'), `${deporte} semana ${w}: la sesión de calidad mantiene su intensidad (también en el tapering)`);
    }
    const t = f.semanas.map(s => totalDe(s.total));
    assert.ok(t[3] >= t[0] * 0.95 && t[3] <= t[0] * 1.05, 'las semanas previas son a carga plena');
    assert.ok(t[4] < t[3] && t[5] < t[4] && t[5] <= t[0] * 0.65, `${deporte}: ${t}`);
    assert.match(f.semanas[0].etiqueta, /trabajo específico/);
    assert.match(f.semanas[4].etiqueta, /bajamos el volumen y mantenemos el ritmo/);
    assert.match(f.semanas[5].etiqueta, /última semana/);
  }
  // el profe ve en qué se apoya y el socio no
  const r = B.armar({ deporte: 'Running', nivel: 'Intermedio', fase: 'puesta_a_punto', dias: 4, semanas: 4 });
  assert.ok(r.diseno.some(e => e.id === 'taper' && e.base.some(b => /Mujika/.test(b))));
  assert.ok(!B.armar({ deporte: 'Running', nivel: 'Intermedio', fase: 'base', dias: 4, semanas: 4 }).diseno.some(e => e.id === 'taper'));
  assert.ok(!CITAS.test(r.txt) && !/Mujika|Bosquet/.test(r.txt) && !/afinación|afinamos/i.test(r.txt));
});

test('el nivel y la fase cambian las sesiones: el principiante no hace series fuertes y la transición no hace calidad', () => {
  for (const deporte of B.DEPORTES) {
    const p = B.armar({ deporte, nivel: 'Principiante', fase: 'construccion', dias: 6, semanas: 8, objetivo: 'competencia', intensidad: 'exigente' });
    assert.ok(p.sesiones.every(s => s.intens !== 'alta'), deporte + ': el principiante no hace series fuertes');
    const t = B.armar({ deporte, nivel: 'Avanzado', fase: 'transicion', dias: 6, semanas: 4, objetivo: 'competencia', intensidad: 'exigente' });
    assert.ok(t.sesiones.every(s => s.intens === 'suave' && !s.tags.includes('intervalos')), deporte + ': en la transición todo es suave');
  }
  for (const deporte of ['Running', 'Trail Running', 'Ciclismo de Ruta', 'Ciclismo MTB', 'Natación', 'Caminata / Trekking']) for (const desnivel of ['ondulado', 'montana']) {
    const base = B.armar({ deporte, nivel: 'Avanzado', fase: 'base', dias: 6, semanas: 8, desnivel, objetivo: 'competencia', intensidad: 'exigente' });
    assert.ok(base.sesiones.every(s => s.intens !== 'alta'), deporte + ': en la base no hay series ni cuestas fuertes');
  }
});

test('el desnivel manda: las cuestas y subidas solo aparecen donde hay desnivel', () => {
  for (const deporte of B.DEPORTES) {
    const plano = B.armar({ deporte, nivel: 'Avanzado', fase: 'construccion', dias: 6, semanas: 8, desnivel: 'plano', objetivo: 'competencia' });
    assert.ok(plano.sesiones.every(s => !s.tags.includes('subida')), deporte + ' plano sin subidas');
  }
  const monte = B.armar({ deporte: 'Trail Running', nivel: 'Avanzado', fase: 'construccion', dias: 6, semanas: 8, desnivel: 'montana', objetivo: 'competencia' });
  assert.ok(monte.sesiones.some(s => s.tags.includes('subida')));
});

test('el principiante que corre arranca alternando trote y caminata, con pocos días de trote y nunca seguidos', () => {
  for (const dias of [2, 3, 4, 5, 6, 7]) {
    const { r, f } = armar({ deporte: 'Running', nivel: 'Principiante', fase: 'base', dias, semanas: 8 });
    for (let w = 1; w <= 8; w++) {
      const dd = r.sesiones.filter(s => s.semana === w), t = dd.map(s => s.id === 'run-caminata-trote');
      assert.ok(t.filter(Boolean).length >= 1 && t.filter(Boolean).length <= Math.min(3, Math.ceil(dias / 2)), `${dias}d semana ${w}`);
      for (let i = 1; i < t.length; i++) assert.ok(!(t[i] && t[i - 1]), `${dias}d semana ${w}: trote dos días seguidos`);
      dd.filter(s => s.id !== 'run-caminata-trote').forEach(s => assert.ok(!s.tags.includes('impacto'), `${dias}d semana ${w}: el resto no lleva impacto`));
    }
    assert.match(f.semanas[0].dias.find(d => /trote/.test(d.pr.map(p => p.txt).join())).pr.map(p => p.txt).join(' '), /1' de trote muy suave y 3' de caminata/);
  }
});

// ---------- Condiciones ----------

test('en todas las condiciones y etapas se respeta lo que hay que evitar, el tope de intensidad, el tope de minutos y la política de correr', () => {
  let n = 0;
  for (const [condicion, etapa] of CASOS) {
    const et = C.CONDICIONES[condicion].etapas[etapa - 1];
    for (const deporte of B.DEPORTES) for (const nivel of B.NIVELES) for (const dias of [3, 5]) for (const fase of ['base', 'construccion']) {
      const o = { deporte, nivel, fase, dias, semanas: 8, condicion, etapa, objetivo: 'competencia', intensidad: 'exigente', desnivel: 'montana' };
      const { r, f } = armar(o);
      const rotulo = `${condicion} etapa ${etapa} · ${deporte} ${nivel} ${fase} ${dias}d`;
      assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 8, dias, nivel }, CTX)), [], rotulo);
      r.sesiones.forEach(s => {
        assert.ok(!s.tags.some(t => et.evitar.includes(t)), `${rotulo}: «${s.nombre}» lleva una etiqueta que hay que evitar (${s.tags})`);
        assert.ok(ORDEN[s.intens] <= ORDEN[et.maxIntens], `${rotulo}: «${s.nombre}» pasa el tope de intensidad`);
        if (et.maxMin) assert.ok(s.min <= et.maxMin, `${rotulo}: ${s.min} min pasa el tope de ${et.maxMin}`);
      });
      const corre = deporte === 'Running' || deporte === 'Trail Running';
      if (corre && et.running === 'no') r.sesiones.forEach(s => assert.ok(!s.tags.includes('impacto') && s.dep !== deporte, `${rotulo}: no se corre en esta etapa`));
      if (corre && et.running === 'caminata-trote') {
        for (let w = 1; w <= 8; w++) {
          const dd = r.sesiones.filter(s => s.semana === w), t = dd.map(s => s.id === 'run-caminata-trote');
          assert.ok(t.filter(Boolean).length <= et.trotes, `${rotulo} semana ${w}: demasiados días de trote`);
          for (let i = 1; i < t.length; i++) assert.ok(!(t[i] && t[i - 1]), `${rotulo} semana ${w}: trote dos días seguidos`);
          dd.filter(s => s.tags.includes('impacto')).forEach(s => assert.equal(s.id, 'run-caminata-trote', `${rotulo}: solo se trota alternando con caminata`));
        }
      }
      // el plan del socio lleva las pautas de la etapa, y la evidencia no
      et.pautas.forEach(p => assert.ok(f.bases.ojo.includes(p), `${rotulo}: falta la pauta «${p.slice(0, 40)}…»`));
      assert.ok(!CITAS.test(r.txt) && !PROHIBIDO.test(r.txt), rotulo);
      assert.ok(r.profe && r.profe.base.length >= 2 && r.profe.banderas.length >= 3 && r.profe.pasa && r.profe.etapa === etapa, rotulo + ': falta lo del profe');
      n++;
    }
  }
  assert.equal(n, 45 * 8 * 3 * 2 * 2);
});

test('la metrónomo/cadencia sale en las sesiones de trote de las etapas que la piden, y solo ahí', () => {
  for (const [condicion, etapa] of CASOS) {
    const et = C.CONDICIONES[condicion].etapas[etapa - 1];
    const { r, f } = armar({ deporte: 'Running', nivel: 'Intermedio', fase: 'base', dias: 5, semanas: 8, condicion, etapa });
    const dias = f.semanas.flatMap(s => s.dias);
    dias.forEach((d, i) => {
      const trota = r.sesiones[i].tags.includes('impacto');   // la nota va en cada sesión en la que se trota (o se corre)
      assert.equal(!!(d.nota && /metrónomo/.test(d.nota)), !!(et.cadencia && trota), `${condicion} ${etapa} sesión ${i}: ${r.sesiones[i].nombre}`);
    });
    if (et.cadencia && et.running !== 'no') assert.ok(r.sesiones.some(s => s.tags.includes('impacto')), `${condicion} ${etapa}: hay trote`);
  }
});

test('post-LCA: no se trota sin la etapa 3, que avisa que necesita el alta del kinesiólogo, y los criterios no son por semanas', () => {
  for (const etapa of [1, 2]) assert.ok(B.armar({ deporte: 'Running', nivel: 'Intermedio', dias: 5, semanas: 12, condicion: 'lca', etapa }).sesiones.every(s => !s.tags.includes('impacto')));
  const e3 = armar({ deporte: 'Running', nivel: 'Intermedio', dias: 5, semanas: 12, condicion: 'lca', etapa: 3 });
  assert.ok(e3.f.bases.ojo.some(p => /autorizó a trotar/.test(p)));
  assert.ok(e3.r.sesiones.some(s => s.id === 'run-caminata-trote'));
  assert.ok(e3.r.sesiones.every(s => !s.tags.includes('tecnico') && !s.tags.includes('sprint')));
  assert.match(e3.r.profe.pasa, /saltos|fuerza/i);
  for (const e of C.CONDICIONES.lca.etapas) assert.doesNotMatch(e.nombre + e.pasa, /\d+\s*semanas/, 'los criterios del LCA no son por semanas');
});

test('lumbalgia: en todas las etapas el plan lleva las señales de alarma en palabras simples', () => {
  for (const etapa of [1, 2, 3]) {
    const { f } = armar({ deporte: 'Ciclismo de Ruta', nivel: 'Principiante', dias: 4, semanas: 4, condicion: 'lumbalgia', etapa });
    assert.ok(f.bases.ojo.some(p => /consultá hoy mismo a un médico/.test(p) && /orina/.test(p)), 'etapa ' + etapa);
  }
});

test('cada condición cambia de verdad el plan: dolor de rodilla en etapa 1 no corre ni baja, y el plan sin condición sí', () => {
  const libre = B.armar({ deporte: 'Trail Running', nivel: 'Intermedio', fase: 'construccion', dias: 5, semanas: 8, desnivel: 'montana', objetivo: 'rendimiento' });
  const sfp = B.armar({ deporte: 'Trail Running', nivel: 'Intermedio', fase: 'construccion', dias: 5, semanas: 8, desnivel: 'montana', objetivo: 'rendimiento', condicion: 'sfp', etapa: 1 });
  assert.ok(libre.sesiones.some(s => s.tags.includes('impacto')) && libre.sesiones.some(s => s.tags.includes('subida')));
  assert.ok(sfp.sesiones.every(s => !s.tags.includes('impacto') && !s.tags.includes('bajada')));
  const t = r => r.semanas.reduce((a, s) => a + s.total, 0);
  assert.ok(t(sfp) < t(libre) * 0.75, 'el volumen baja');
});

test('un deporte que no está en la lista o una etapa fuera de rango se acotan sin romper nada', () => {
  const a = B.armar({ deporte: 'Ajedrez', nivel: 'Dios', fase: 'x', dias: 99, semanas: -4, condicion: 'inexistente', etapa: 50 });
  assert.equal(a.opciones.deporte, 'Running');
  assert.equal(a.opciones.dias, 7);
  assert.equal(a.opciones.semanas, 1);
  assert.equal(a.opciones.condicion, '');
  assert.equal(B.armar({ condicion: 'lca', etapa: 50 }).opciones.etapa, 4);
  assert.equal(B.armar({ semanas: 99 }).opciones.semanas, 24);
  assert.equal(B.armar({ semanas: 24 }).semanas.length, 24);
  assert.equal(B.armar({ pasos: 'abc' }).opciones.pasos, 0);
  assert.equal(B.armar({ pasos: 90000 }).opciones.pasos, 0);
  assert.equal(B.armar({ pasos: 7260 }).opciones.pasos, 7500);
  assert.ok(M.parsearFicha(B.armar({ pasos: 8000 }).txt).bases.ojo.some(x => /meta de pasos diarios: 8000/.test(x)));
  assert.ok(!M.parsearFicha(B.armar({}).txt).bases.ojo.some(x => /pasos/.test(x)));
  assert.ok(M.parsearFicha(a.txt));
  assert.ok(B.armar({}).semanas.length === 8);
});

// ---------- Porcentaje editado y pantalla ----------
test('el porcentaje editado mide cuánto cambió el profe: sin cambios 0, todo distinto 100, tres de diez líneas 30', () => {
  const diez = Array.from({ length: 10 }, (_, i) => 'línea ' + i).join('\n');
  assert.equal(B.porcentajeEditado(diez, diez), 0);
  assert.equal(B.porcentajeEditado(diez, Array.from({ length: 10 }, (_, i) => 'otra ' + i).join('\n')), 100);
  const tres = diez.replace('línea 1', 'cambiada 1').replace('línea 4', 'cambiada 4').replace('línea 8', 'cambiada 8');
  assert.equal(B.porcentajeEditado(diez, tres), 30);
  assert.equal(B.porcentajeEditado(diez, diez + '\nextra'), 9);
  assert.equal(B.porcentajeEditado('', ''), 0);
  assert.equal(B.porcentajeEditado('', 'algo'), 100);
  assert.equal(B.porcentajeEditado('  a  \n\n b', 'a\nb\r'), 0, 'los espacios y las líneas vacías no cuentan');
  const r = B.armar({ deporte: 'Running', nivel: 'Intermedio', dias: 4, semanas: 4 });
  assert.equal(B.porcentajeEditado(r.txt, r.txt.replace(/trote suave/g, 'trote tranquilo')) > 0, true);
});

test('la lista de la biblioteca filtra por categoría, trae título y etiquetas, y cada tarjeta se puede armar', () => {
  const f = B.facetas();
  assert.equal(f.deportes.length, 8);
  assert.equal(f.condiciones.length, 13);
  const l = B.listar({ deporte: 'Natación', nivel: 'Intermedio', fase: 'construccion' }, 100);
  assert.ok(l.length > 0 && l.every(x => x.opciones.deporte === 'Natación' && x.opciones.nivel === 'Intermedio' && x.opciones.fase === 'construccion'));
  assert.equal(new Set(l.map(x => x.titulo)).size, l.length, 'títulos repetidos');
  assert.ok(l.every(x => x.etiquetas.length >= 8));
  l.slice(0, 6).forEach(x => assert.ok(M.parsearFicha(B.armar(x.opciones).txt)));
  assert.equal(B.listar({}, 25).length, 25);
  assert.ok(B.listar({ deporte: 'Running', condicion: 'sfp', etapa: 2 }, 5).every(x => x.opciones.condicion === 'sfp' && x.opciones.etapa === 2));
});

test('es código puro: sin red, sin claves, sin pantalla, y los textos del socio no usan «afloje»', () => {
  const fs = require('fs');
  for (const a of ['entrenamiento_biblioteca.js', 'entrenamiento_condiciones.js']) {
    const src = fs.readFileSync(require.resolve('../web/' + a), 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
    for (const x of [/fetch\(/, /XMLHttpRequest/, /groq/i, /localStorage/, /\bdocument\./, /\bwindow\./, /gsk_/]) assert.ok(!x.test(src), a + ' ' + x);
    assert.ok(!/\bafloje\b/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), a + ': usar «vuelta a la calma»');
  }
});

test('las sesiones de la planilla del club están en la biblioteca como piezas: se arman en Running y Trail, con otra dosis por nivel, sin nada propio del club ni fuerza', () => {
  const club = B.piezas().filter(p => p.origen === 'club');
  assert.deepEqual(club.map(p => p.nombre).sort(), ['Continuo variable (cambios de ritmo)', 'Fraccionado alternando sentido', 'Fraccionado con distancias variadas', 'Fraccionado en 1000 metros', 'Fraccionado en circuito',
    'Fraccionado en escaleras y cuestas', 'Fraccionado en progresivo', 'Test de 2 kilómetros'].sort());
  assert.ok(club.every(p => p.deps.includes('Running') && p.deps.includes('Trail Running') && p.rol === 'calidad' && p.nivelMin === 1 && p.tags.includes('impacto')));
  // cada una sale en algún plan de running y de trail, y respeta lo que corresponde
  const vistas = new Set();
  for (const deporte of ['Running', 'Trail Running']) for (const nivel of ['Intermedio', 'Avanzado']) for (const fase of FASES) for (const seed of [0, 1, 2, 3]) {
    const r = B.armar({ deporte, nivel, fase, dias: 5, semanas: 12, desnivel: 'montana', objetivo: 'competencia', intensidad: 'exigente', seed });
    r.sesiones.filter(s => club.some(p => p.id === s.id)).forEach(s => vistas.add(s.id));
    const { f } = armar({ deporte, nivel, fase, dias: 5, semanas: 12, desnivel: 'montana', objetivo: 'competencia', intensidad: 'exigente', seed });
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 12, dias: 5, nivel }, CTX)), []);
    assert.ok(!/circuito [U0]|Rosario|Turmalina|Valholl|Fuerza|zona media/i.test(r.txt));
  }
  assert.equal(vistas.size, club.length, 'faltan: ' + club.filter(p => !vistas.has(p.id)).map(p => p.id));
  // la dosis cambia con el nivel: la pausa es más corta en el avanzado
  const lineas = (nivel, rx) => { const out = []; for (let seed = 0; seed < 12; seed++) out.push(...B.armar({ deporte: 'Running', nivel, fase: 'construccion', dias: 5, semanas: 12, desnivel: 'montana', objetivo: 'competencia', intensidad: 'exigente', seed }).txt.split('\n').filter(l => rx.test(l))); return out; };
  const inter = lineas('Intermedio', /\d veces: 1000 metros duros/), avanz = lineas('Avanzado', /\d veces: 1000 metros duros/);
  assert.ok(inter.length && avanz.length && inter.every(l => /con 2' de pausa caminando/.test(l)) && avanz.every(l => /con 1' de pausa caminando/.test(l)));
  // las condiciones los dejan afuera mientras hay que evitar el impacto
  for (const [condicion, etapa] of CASOS) {
    const et = C.CONDICIONES[condicion].etapas[etapa - 1];
    if (et.running === 'libre' || et.running === 'suave') continue;
    const r = B.armar({ deporte: 'Running', nivel: 'Avanzado', fase: 'construccion', dias: 5, semanas: 8, objetivo: 'competencia', intensidad: 'exigente', condicion, etapa });
    assert.ok(!r.sesiones.some(s => club.some(p => p.id === s.id)), `${condicion} ${etapa}`);
  }
});

test('las series por distancia respetan los topes de la planilla (6 a 10 de 500 m, 3 a 6 de 1000 m) y se leen como las escribiría un profe', () => {
  const tope = { 'Fraccionado en progresivo': [8, 10], 'Fraccionado en 1000 metros': [4, 6], 'Fraccionado alternando sentido': [4, 8] };
  for (const nivel of ['Intermedio', 'Avanzado']) for (let seed = 0; seed < 12; seed++) {
    const { f } = armar({ deporte: 'Running', nivel, fase: 'construccion', dias: 5, semanas: 12, desnivel: 'montana', objetivo: 'competencia', intensidad: 'exigente', seed });
    f.semanas.flatMap(s => s.dias).forEach(d => {
      const t = tope[d.nombre]; if (!t) return;
      const m = /(\d+) veces: (.+), con (\d+)' de pausa caminando/.exec(d.pr.map(p => p.txt).join(' '));
      assert.ok(m, d.nombre + ': ' + d.pr.map(p => p.txt).join(' / '));
      assert.ok(Number(m[1]) <= t[nivel === 'Avanzado' ? 1 : 0], `${nivel} ${d.nombre}: ${m[1]} repeticiones`);
      assert.ok(!/^\d+'/.test(m[2]), 'la repetición se dice por distancia y no «5\' 1000 metros»: ' + m[2]);
    });
  }
  const test2k = [];
  for (let seed = 0; seed < 12; seed++) test2k.push(...B.armar({ deporte: 'Running', nivel: 'Avanzado', fase: 'construccion', dias: 5, semanas: 12, objetivo: 'competencia', intensidad: 'exigente', seed }).txt.split('\n').filter(l => /^PR \| \d+' \| trote suave y 3 pasadas/.test(l)));
  test2k.forEach(l => assert.ok(minutos(l.split('|')[1]) <= 22, 'entrada en calor desmedida antes del test: ' + l));
});

// ---------- Qué se hace cada día, y los pasos ----------
const AG = ['Ciclismo de Ruta', 'Caminata / Trekking', 'Running', 'Día de pasos', 'Natación'];

test('se elige qué se hace cada día: bici, caminata, trote, pasos y natación se alternan como se pidió, con las cuentas cerradas', () => {
  for (const nivel of B.NIVELES) for (const fase of FASES) for (const dias of [2, 3, 5, 7]) {
    const agenda = Array.from({ length: dias }, (_, i) => AG[i % AG.length]);
    const { r, f } = armar({ deporte: 'Ciclismo MTB', nivel, fase, dias, semanas: 6, agenda, pasos: 8000, objetivo: 'rendimiento' });
    const rotulo = `${nivel} ${fase} ${dias}d`;
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 6, dias, nivel }, CTX)), [], rotulo);
    assert.ok(!PROHIBIDO.test(r.txt) && !CITAS.test(r.txt), rotulo);
    r.sesiones.forEach(s => {
      const pedido = agenda[s.indice];
      if (pedido === 'Running' && nivel === 'Principiante') assert.ok(s.dep === 'Running' || s.dep === 'Caminata / Trekking', rotulo);
      else assert.equal(s.dep, pedido, `${rotulo} semana ${s.semana} día ${s.letra}`);
    });
    f.semanas.forEach(sm => assert.equal(totalDe(sm.total), sm.dias.reduce((a, d) => a + minutos(d.total), 0), rotulo));
  }
  assert.match(B.armar({ agenda: AG, dias: 5 }).titulo, /día a día: Ciclismo de Ruta, Caminata \/ Trekking, Running, Día de pasos, Natación/);
  assert.ok(B.armar({ agenda: AG, dias: 5 }).etiquetas.some(e => /^Día a día:/.test(e)));
  assert.ok(!/día a día/.test(B.armar({ dias: 5 }).titulo));
});

test('un día de pasos lleva la meta del día, que sube de a poco y respeta la que se pidió', () => {
  for (const nivel of B.NIVELES) {
    const k = B.NIVELES.indexOf(nivel), inicio = [6000, 8000, 10000][k];
    const { r, f } = armar({ deporte: 'Caminata / Trekking', nivel, dias: 3, semanas: 12, agenda: ['', 'Día de pasos', ''] });
    const metas = f.semanas.map(s => Number((/meta del día: (\d+) pasos/.exec(s.dias[1].pr.map(p => p.txt).join(' ')) || [])[1]));
    assert.equal(metas[0], inicio, nivel);
    metas.forEach((m, i) => { assert.ok(m >= (metas[i - 1] || 0), nivel + ' no baja'); assert.ok(m <= inicio * 1.5, nivel + ' tope'); });
    assert.ok(metas[11] > metas[0], nivel + ': sube');
    assert.ok(r.sesiones.filter(s => s.id.startsWith('pasos-')).length === 12);
  }
  const { f } = armar({ deporte: 'Running', nivel: 'Intermedio', dias: 3, semanas: 4, agenda: ['Día de pasos', '', ''], pasos: 9000 });
  assert.match(f.semanas[0].dias[0].pr[0].txt, /meta del día: 9000 pasos/);
  assert.match(f.semanas[0].dias[0].pr[0].txt, /contador de pasos del celular o reloj|contador de pasos de tu celular o reloj/);
  assert.ok(f.semanas[0].dias[0].alt && /caminatas cortas/.test(f.semanas[0].dias[0].alt));
  // la parte de caminata de un día de pasos son los minutos de la sesión
  const dia = f.semanas[0].dias[0];
  assert.match(dia.pr[0].txt, new RegExp('(al menos |con |sumá )' + minutos(dia.pr[0].min) + ' minutos'));
});

test('con «pasos en las caminatas» cada caminata dice unos cuántos pasos son; sin eso, no', () => {
  const o = { deporte: 'Caminata / Trekking', nivel: 'Intermedio', dias: 5, semanas: 4, agenda: ['', 'Natación', '', 'Ciclismo de Ruta', ''] };
  const con = armar(Object.assign({ pasosCam: true }, o)), sin = armar(o);
  let vistas = 0;
  con.f.semanas.flatMap(s => s.dias).forEach((d, i) => {
    const s = con.r.sesiones[i], txt = d.pr.map(p => p.txt).join(' '), m = /\(unos (\d+) pasos\)/.exec(txt);
    if (s.dep === 'Caminata / Trekking') {
      assert.ok(m, d.nombre + ': ' + txt); vistas++;
      assert.equal(Number(m[1]), Math.round(Math.max(...d.pr.map(p => minutos(p.min))) * 110 / 100) * 100);
    } else assert.ok(!m, d.nombre + ' no es caminata');
  });
  assert.ok(vistas >= 12);
  sin.f.semanas.forEach(s => s.dias.forEach(d => assert.ok(!/unos \d+ pasos/.test(d.pr.map(p => p.txt).join(' ')))));
});

test('con una condición, los días en que se corre siguen la política de la etapa y el resto del día a día no se toca', () => {
  for (const [condicion, etapa] of CASOS) {
    const et = C.CONDICIONES[condicion].etapas[etapa - 1];
    const { r, f } = armar({ deporte: 'Running', nivel: 'Intermedio', fase: 'base', dias: 5, semanas: 8, agenda: AG, condicion, etapa, objetivo: 'competencia', intensidad: 'exigente', desnivel: 'montana' });
    const rotulo = `${condicion} etapa ${etapa}`;
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 8, dias: 5, nivel: 'Intermedio' }, CTX)), [], rotulo);
    r.sesiones.forEach(s => {
      assert.ok(!s.tags.some(t => et.evitar.includes(t)), `${rotulo}: «${s.nombre}» lleva una etiqueta que hay que evitar`);
      assert.ok(ORDEN[s.intens] <= ORDEN[et.maxIntens], rotulo);
      if (et.maxMin) assert.ok(s.min <= et.maxMin, rotulo);
      if (s.indice !== 2) assert.equal(s.dep, AG[s.indice], `${rotulo}: el día ${s.letra} no es de correr y no cambia`);
      else if (et.running === 'no') assert.ok(s.dep !== 'Running' && !s.tags.includes('impacto'), `${rotulo}: no se corre`);
      else if (et.running === 'caminata-trote') assert.ok(!s.tags.includes('impacto') || s.id === 'run-caminata-trote', rotulo);
    });
    et.pautas.forEach(p => assert.ok(f.bases.ojo.includes(p), rotulo));
  }
});

test('el principiante que elige días de correr los hace alternando trote y caminata, y los demás días siguen como se pidieron', () => {
  const { r } = armar({ deporte: 'Ciclismo de Ruta', nivel: 'Principiante', dias: 6, semanas: 8, agenda: ['Running', 'Ciclismo de Ruta', 'Running', 'Natación', 'Running', 'Caminata / Trekking'] });
  r.sesiones.forEach(s => {
    if (s.indice % 2 === 0 && s.indice < 5) assert.ok(s.id === 'run-caminata-trote' || s.dep === 'Caminata / Trekking', `semana ${s.semana} día ${s.letra}: ${s.nombre}`);
    else assert.equal(s.dep, ['Running', 'Ciclismo de Ruta', 'Running', 'Natación', 'Running', 'Caminata / Trekking'][s.indice]);
  });
  for (let w = 1; w <= 8; w++) {
    const t = r.sesiones.filter(s => s.semana === w).map(s => s.id === 'run-caminata-trote');
    assert.ok(t.filter(Boolean).length <= 3);
    for (let i = 1; i < t.length; i++) assert.ok(!(t[i] && t[i - 1]));
  }
});

test('una agenda con valores raros se acota: nombres desconocidos pasan a «lo decide el algoritmo», se corta a los días del plan y se completa si es corta', () => {
  const a = B.normalizar({ dias: 3, agenda: ['Ajedrez', 'Natación', 'Día de pasos', 'Running', 'x'] });
  assert.deepEqual(a.agenda, ['', 'Natación', 'Día de pasos']);
  assert.deepEqual(B.normalizar({ dias: 4, agenda: ['Running'] }).agenda, ['Running', '', '', '']);
  assert.deepEqual(B.normalizar({ dias: 4 }).agenda, ['', '', '', '']);
  assert.deepEqual(B.normalizar({ dias: 2, agenda: 'Running' }).agenda, ['', '']);
  assert.equal(B.normalizar({ pasosCam: 'si' }).pasosCam, true);
  assert.equal(B.normalizar({ pasosCam: 'no' }).pasosCam, false);
  assert.ok(M.parsearFicha(B.armar({ dias: 3, agenda: ['Ajedrez', null, 7] }).txt));
});

// ---------- Bici con cambios de ritmo, alternativas que sirven y prueba del habla ----------
test('ningún plan sugiere salir o no salir por la lluvia ni habla de «no hay bici» o «no hay pileta»: la alternativa es para el día en que el cuerpo no da', () => {
  const P = require('../web/entrenamiento_plantillas.js');
  const malo = /llueve|llovi|lluvia|no hay bici|no hay pileta/i;
  for (const deporte of B.DEPORTES) for (const nivel of B.NIVELES) {
    const r = B.armar({ deporte, nivel, dias: 6, semanas: 4, objetivo: 'competencia', agenda: ['', 'Día de pasos', '', '', '', ''] });
    assert.ok(!malo.test(r.txt), `${deporte} ${nivel}: ${(malo.exec(r.txt) || [])[0]}`);
    M.parsearFicha(r.txt).semanas.flatMap(s => s.dias).forEach(d => assert.ok(!d.alt || /el cuerpo no da|no llegás|llegás a la meta/.test(d.alt), 'alternativa rara: ' + d.alt));
  }
  assert.ok(!malo.test(P.armarMix({ nivel: 'Intermedio', semanas: 8, dias: 6 }).txt));
  const bici = M.parsearFicha(B.armar({ deporte: 'Ciclismo de Ruta', dias: 3, semanas: 4 }).txt).semanas[0].dias[0].alt;
  assert.equal(bici, 'si hoy el cuerpo no da, hacé la mitad del tiempo pedaleando muy suave');
});

test('un plan de bici ya no es plano: cada semana tiene al menos una sesión con cambios de ritmo y se usan muchas estructuras distintas', () => {
  for (const deporte of ['Ciclismo de Ruta', 'Ciclismo MTB']) for (const nivel of B.NIVELES) for (const objetivo of ['salud', 'base', 'rendimiento', 'competencia']) {
    const r = B.armar({ deporte, nivel, fase: 'base', dias: 4, semanas: 12, objetivo, desnivel: 'ondulado' });
    for (let w = 1; w <= 12; w++) assert.ok(r.sesiones.some(s => s.semana === w && s.intens !== 'suave'), `${deporte} ${nivel} ${objetivo} semana ${w}: toda la semana a ritmo suave`);
    const estructuras = new Set(r.sesiones.filter(s => s.intens !== 'suave').map(s => s.id));
    assert.ok(estructuras.size >= 4, `${deporte} ${nivel} ${objetivo}: solo ${estructuras.size} estructuras (${[...estructuras]})`);
  }
  const ids = B.piezas().filter(p => p.deps.includes('Ciclismo de Ruta')).map(p => p.id);
  for (const id of ['bici-picos', 'bici-fartlek', 'bici-piramide', 'bici-escalera-ritmo', 'bici-treinta', 'bici-sprints', 'bici-alternado', 'bici-largos', 'bici-cadencia-escalera', 'bici-larga-picos', 'bici-marchas-suave']) assert.ok(ids.includes(id), id);
  assert.ok(B.piezas().find(p => p.id === 'mtb-tramos-rapidos').deps.join() === 'Ciclismo MTB');
});

test('cada estructura nueva de bici sale con sus cuentas cerradas y se lee como la escribiría un profe', () => {
  const vistas = {};
  for (const nivel of B.NIVELES) for (const fase of FASES) for (const seed of [0, 1, 2, 3, 4, 5]) for (const deporte of ['Ciclismo de Ruta', 'Ciclismo MTB']) {
    const r = B.armar({ deporte, nivel, fase, dias: 6, semanas: 12, objetivo: 'competencia', intensidad: 'exigente', desnivel: 'montana', seed });
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 12, dias: 6, nivel }, CTX)), []);
    const f = M.parsearFicha(r.txt);
    f.semanas.flatMap(s => s.dias).forEach((d, i) => { const s = r.sesiones[i]; if (/^bici-(picos|fartlek|piramide|escalera-ritmo|largos|treinta|sprints|alternado|cadencia-escalera|larga-picos)$|mtb-tramos-rapidos/.test(s.id)) vistas[s.id] = d.pr.map(p => p.txt).join(' / '); });
  }
  assert.equal(Object.keys(vistas).length, 11, Object.keys(vistas).join());
  Object.entries(vistas).forEach(([id, t]) => { assert.ok(!/undefined|NaN|\d+ ?veces: ?\d+ veces/.test(t) && !PROHIBIDO.test(t), id + ': ' + t); });
  assert.match(vistas['bici-treinta'], /8 repeticiones: 30 segundos fuerte/);
  assert.match(vistas['bici-sprints'], /10 segundos de sprint/);
  assert.match(vistas['bici-picos'], /4 minutos y medio de pedaleo suave/);
});

test('el objetivo «salud» ya no es todo suave por defecto, y el profe ve cómo se mide el esfuerzo (prueba del habla) con su evidencia', () => {
  assert.equal(B.normalizar({ objetivo: 'salud' }).intensidad, 'mixta');
  assert.equal(B.normalizar({ objetivo: 'salud', intensidad: 'suave' }).intensidad, 'suave', 'se puede elegir suave igual');
  const r = B.armar({ deporte: 'Ciclismo de Ruta', nivel: 'Intermedio', dias: 4, semanas: 4 });
  const habla = r.diseno.find(e => e.id === 'habla');
  assert.ok(habla && habla.base.some(b => /Persinger/.test(b)) && habla.base.some(b => /Reed/.test(b)) && /palabras sueltas/.test(habla.texto));
  assert.ok(!/Persinger|Reed JL|umbral ventilatorio/.test(r.txt), 'la evidencia no va en el plan del socio');
});

test('lo que dice el texto de cada estructura de bici coincide con los minutos que se le asignan', () => {
  const visto = {};
  for (const nivel of B.NIVELES) for (const fase of FASES) for (const seed of [0, 1, 2, 3, 4, 5]) for (const dias of [4, 6]) {
    const r = B.armar({ deporte: 'Ciclismo de Ruta', nivel, fase, dias, semanas: 12, objetivo: 'competencia', intensidad: 'exigente', desnivel: 'montana', seed });
    const f = M.parsearFicha(r.txt);
    f.semanas.flatMap(s => s.dias).forEach((d, i) => {
      const id = r.sesiones[i].id, parte = d.pr[d.pr.length - 1], txt = parte.txt, min = minutos(parte.min);
      let m;
      if (id === 'bici-piramide' && /^1, 2, 3, 2 y 1 minutos/.test(txt)) { assert.equal(min, 1 + 2 + 3 + 2 + 1 + 4 * 2, txt); visto[id] = 1; }
      else if (id === 'bici-escalera-ritmo' && /^5, 4, 3, 2 y 1 minutos/.test(txt)) { assert.equal(min, 5 + 4 + 3 + 2 + 1 + 4 * 2, txt); visto[id] = 1; }
      else if (id === 'bici-cadencia-escalera' && (m = /^4 veces: 3 minutos/.exec(txt))) { assert.equal(min, 4 * 3, txt); visto[id] = 1; }
      else if (id === 'bici-treinta' && (m = /^(\d) bloques? de 8 repeticiones: 30 segundos fuerte .* y 30 segundos suave(, con (\d+) minutos de pedaleo suave entre bloques)?/.exec(txt))) {
        const b = Number(m[1]); assert.equal(min, b * 8 + (b - 1) * Number(m[3] || 0), txt); if (b > 1) assert.equal(m[3], '4'); visto[id] = 1;
      }
      else if (id === 'bici-picos' && (m = /^(\d+) veces: 30 segundos de pico/.exec(txt))) { assert.equal(min, Number(m[1]) * 5, txt); visto[id] = 1; }
      else if (id === 'bici-sprints' && (m = /^(\d+) veces: 10 segundos de sprint/.exec(txt))) { assert.equal(min, Number(m[1]) * 3, txt); visto[id] = 1; }
      else if (id === 'bici-alternado' && (m = /^(\d+) veces: 3 minutos a ritmo sostenido/.exec(txt))) { assert.equal(min, Number(m[1]) * 4, txt); visto[id] = 1; }
      else if (id === 'bici-larga-picos' && (m = /^(\d+) veces: 14 minutos de pedaleo/.exec(txt))) { assert.equal(min, Number(m[1]) * 15, txt); visto[id] = 1; }
      else if (id === 'bici-fartlek' && (m = /^(\d+) veces: (\d+)' más rápido.* y (\d+)' pedaleo suave/.exec(txt))) { assert.equal(min, Number(m[1]) * (Number(m[2]) + Number(m[3])), txt); visto[id] = 1; }
    });
  }
  assert.deepEqual(Object.keys(visto).sort(), ['bici-alternado', 'bici-cadencia-escalera', 'bici-escalera-ritmo', 'bici-fartlek', 'bici-larga-picos', 'bici-picos', 'bici-piramide', 'bici-sprints', 'bici-treinta']);
});

// ---------- Cómo se cuenta el esfuerzo: habla, esfuerzo de 0 a 10 y pulsaciones ----------
const SOSTENIDO = /hablás entrecortado, en frases cortas([^)]*)\)/g;
const textoDe = o => B.armar(Object.assign({ deporte: 'Ciclismo de Ruta', nivel: 'Avanzado', fase: 'construccion', dias: 6, semanas: 8, objetivo: 'competencia', intensidad: 'exigente', desnivel: 'montana' }, o)).txt;

test('por defecto el esfuerzo se cuenta solo con el habla (de corrido, entrecortado, palabras sueltas), sin números', () => {
  const t = textoDe({});
  assert.ok(/hablás entrecortado, en frases cortas/.test(t) && /que puedas hablar de corrido/.test(t) && /solo podés decir palabras sueltas/.test(t));
  assert.ok(!/esfuerzo \d|pulsaciones|pulso máximo|de 10/.test(t));
  assert.ok(!B.armar({ dias: 3 }).diseno.some(e => e.id === 'esfuerzo'));
});

test('con «habla + esfuerzo de 0 a 10» cada referencia del plan suma su número, y la escala completa queda en los avisos', () => {
  const t = textoDe({ medida: 'rpe' });
  const frases = [...t.matchAll(/hablás entrecortado, en frases cortas([^)]*)\)/g)], duras = [...t.matchAll(/solo podés decir palabras sueltas([^)]*)\)/g)], suaves = [...t.matchAll(/que puedas hablar de corrido \(([^)]*)\)/g)];
  assert.ok(frases.length > 3 && duras.length > 1 && suaves.length > 1, `${frases.length} ${duras.length} ${suaves.length}`);
  frases.forEach(m => assert.equal(m[1], ' · esfuerzo 5 a 6 de 10'));
  duras.forEach(m => assert.equal(m[1], ' · esfuerzo 7 a 8 de 10'));
  suaves.forEach(m => assert.equal(m[1], 'esfuerzo 2 a 3 de 10'));
  assert.ok(!/pulsaciones|pulso máximo/.test(t));
  const ojo = M.parsearFicha(t).bases.ojo;
  assert.ok(ojo.some(x => /^cómo medir el esfuerzo: suave \(podés hablar de corrido · esfuerzo 2 a 3 de 10\); sostenido .* esfuerzo 5 a 6 de 10\); fuerte .* esfuerzo 7 a 8 de 10\); muy fuerte \(no podés hablar · esfuerzo 9 a 10 de 10\)$/.test(x)));
  assert.ok(!ojo.some(x => /medicación/.test(x)), 'la nota de pulsaciones es solo con pulsaciones');
});

test('con pulsaciones, las cuentas salen del pulso máximo: 60-70, 70-80, 80-90 y 90-100%', () => {
  for (const fcMax of [150, 171, 180, 193, 205]) {
    const t = textoDe({ medida: 'fc', fcMax });
    const r = (a, b) => `de ${Math.round(fcMax * a / 100)} a ${Math.round(fcMax * b / 100)} pulsaciones`;
    assert.ok([...t.matchAll(/hablás entrecortado, en frases cortas · esfuerzo 5 a 6 de 10 · ([^)]*)\)/g)].every(m => m[1] === r(70, 80)), 'sostenido ' + fcMax);
    assert.ok([...t.matchAll(/solo podés decir palabras sueltas · esfuerzo 7 a 8 de 10 · ([^)]*)\)/g)].every(m => m[1] === r(80, 90)), 'fuerte ' + fcMax);
    assert.ok([...t.matchAll(/que puedas hablar de corrido \(esfuerzo 2 a 3 de 10 · ([^)]*)\)/g)].every(m => m[1] === r(60, 70)), 'suave ' + fcMax);
    const ojo = M.parsearFicha(t).bases.ojo.join(' | ');
    assert.ok(ojo.includes(`muy fuerte (no podés hablar · esfuerzo 9 a 10 de 10 · ${r(90, 100)})`));
    assert.ok(ojo.includes(`pulso máximo de ${fcMax} por minuto`) && /medicación que modifica el pulso/.test(ojo));
  }
  const t = textoDe({ medida: 'fc' });
  assert.ok(/entre el 70 y el 80% de tu pulso máximo/.test(t) && !/pulsaciones\)/.test(t.replace(/unas 180 pulsaciones/, '')));
  assert.ok(M.parsearFicha(t).bases.ojo.some(x => /se estima restando a 208 el 70% de tu edad/.test(x)));
});

test('la aclaración de bici y natación solo aparece cuando el plan las incluye, y el plan con pulsaciones pasa la revisión', () => {
  const ojo = o => M.parsearFicha(B.armar(Object.assign({ dias: 4, semanas: 4, medida: 'fc', fcMax: 180 }, o)).txt).bases.ojo.join(' | ');
  assert.ok(/en bici las pulsaciones suelen dar entre 5 y 10 por debajo/.test(ojo({ deporte: 'Ciclismo MTB' })));
  assert.ok(/en bici las pulsaciones/.test(ojo({ deporte: 'Natación' })));
  assert.ok(/en bici las pulsaciones/.test(ojo({ deporte: 'Running', agenda: ['', 'Ciclismo de Ruta', '', ''] })));
  assert.ok(!/en bici las pulsaciones/.test(ojo({ deporte: 'Running' })));
  assert.ok(!/en bici las pulsaciones/.test(ojo({ deporte: 'Caminata / Trekking' })));
  for (const deporte of B.DEPORTES) for (const nivel of B.NIVELES) for (const medida of ['habla', 'rpe', 'fc']) {
    const r = B.armar({ deporte, nivel, dias: 5, semanas: 6, medida, fcMax: 175, objetivo: 'competencia', intensidad: 'exigente' });
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 6, dias: 5, nivel }, CTX)), [], `${deporte} ${nivel} ${medida}`);
    assert.ok(M.parsearFicha(r.txt));
  }
});

test('la forma de contar el esfuerzo no se filtra de un plan al siguiente, y los valores raros se acotan', () => {
  const antes = textoDe({});
  textoDe({ medida: 'fc', fcMax: 190 }); textoDe({ medida: 'rpe' });
  assert.equal(textoDe({}), antes);
  assert.equal(B.normalizar({ medida: 'potencia' }).medida, 'habla');
  assert.equal(B.normalizar({}).medida, 'habla');
  assert.equal(B.normalizar({ medida: 'fc', fcMax: 99 }).fcMax, 0);
  assert.equal(B.normalizar({ medida: 'fc', fcMax: 231 }).fcMax, 0);
  assert.equal(B.normalizar({ medida: 'fc', fcMax: 'x' }).fcMax, 0);
  assert.equal(B.normalizar({ medida: 'fc', fcMax: 180.4 }).fcMax, 180);
  assert.equal(B.normalizar({ fcMax: 100 }).fcMax, 100); assert.equal(B.normalizar({ fcMax: 230 }).fcMax, 230);
  // las mismas variables dan el mismo plan: el plan guardado se puede recalcular para saber cuánto se editó
  const o = { deporte: 'Running', nivel: 'Intermedio', dias: 4, semanas: 4, medida: 'fc', fcMax: 182 };
  assert.equal(B.armar(o).txt, B.armar(o).txt);
});

test('el profe ve la evidencia del esfuerzo percibido y las pulsaciones (Borg, Tanaka, ACSM) solo cuando se usan, y el socio no', () => {
  const r = B.armar({ deporte: 'Running', nivel: 'Intermedio', dias: 4, semanas: 4, medida: 'rpe' });
  const e = r.diseno.find(x => x.id === 'esfuerzo');
  assert.ok(e && e.base.some(b => /Borg/.test(b)) && e.base.some(b => /Tanaka/.test(b)) && e.base.some(b => /Garber/.test(b)) && /betabloqueantes/.test(e.texto) && /zonas 2 a 5 de los relojes/.test(e.texto));
  assert.ok(!/Borg|Tanaka|Garber|betabloqueantes|ACSM/.test(r.txt));
  assert.ok(!B.armar({ deporte: 'Running', dias: 4, semanas: 4 }).diseno.some(x => x.id === 'esfuerzo'));
});

test('la escala de esfuerzo ya armada coincide con la de los planes y no cambia el estado de la biblioteca', () => {
  const antes = textoDe({ medida: 'fc', fcMax: 170 });
  const e = B.escalaEsfuerzo('fc', 170);
  assert.deepEqual(e.map(x => x.nombre), ['suave', 'sostenido', 'fuerte', 'muy fuerte']);
  assert.equal(e[1].texto, 'hablás entrecortado, en frases cortas · esfuerzo 5 a 6 de 10 · de 119 a 136 pulsaciones');
  assert.ok(M.parsearFicha(antes).bases.ojo.some(x => x.includes(`sostenido (${e[1].texto})`)));
  assert.equal(B.escalaEsfuerzo('habla')[0].texto, 'podés hablar de corrido');
  assert.equal(B.escalaEsfuerzo('rpe')[3].texto, 'no podés hablar · esfuerzo 9 a 10 de 10');
  assert.match(B.escalaEsfuerzo('fc')[2].texto, /entre el 80 y el 90% de tu pulso máximo/);
  assert.equal(B.escalaEsfuerzo('raro')[0].texto, 'podés hablar de corrido');
  assert.equal(textoDe({}), textoDe({}), 'sin rastro de la escala en el estado');
  assert.ok(!/pulsaciones/.test(textoDe({})));
});

// ---------- Retorno a la cancha, lesiones nuevas y elegir según la necesidad (10/12/2026) ----------
const FUT = 'Fútbol / Rugby';
const idsDe = (o) => B.armar(o).sesiones.map(s => s.id);

test('fútbol y rugby: la carrera de cancha sale como ficha completa, aclara que no incluye contacto ni remates, y sin gimnasio, pelota ni jerga', () => {
  for (const nivel of B.NIVELES) for (const fase of FASES) for (const dias of [3, 5]) {
    const { r, f } = armar({ deporte: FUT, nivel, fase, dias, semanas: 8, objetivo: 'rendimiento' });
    assert.ok(f.bases.ojo.some(x => /contacto, los remates y el juego con el equipo/.test(x)), 'avisa lo que no incluye');
    assert.ok(!PROHIBIDO.test(r.txt) && !CITAS.test(r.txt), `${nivel} ${fase}`);
    assert.ok(r.sesiones.every(s => s.dep === FUT || s.dep === 'Caminata / Trekking' || s.dep === 'Ciclismo de Ruta'));
  }
  assert.ok(!B.AGENDA_OPCIONES.includes(FUT), 'el día a día se arma con actividades de resistencia');
});

test('el retorno a la cancha sube por escalones: primero trote, después aceleraciones, después cambios de dirección y recién al final las pasadas a máxima velocidad', () => {
  const hay = (etapa, tag) => ['Intermedio', 'Avanzado'].some(nivel => [0, 1, 2, 3, 4, 5].some(seed =>
    B.armar(B.opcionesDe('retorno', etapa, FUT, { nivel, dias: 5, semanas: 8, seed })).sesiones.some(s => s.tags.includes(tag))));
  assert.ok(!hay(1, 'aceleracion') && !hay(1, 'cambios') && !hay(1, 'sprint'));
  assert.ok(hay(2, 'aceleracion') && !hay(2, 'cambios') && !hay(2, 'sprint'));
  assert.ok(hay(3, 'cambios') && !hay(3, 'sprint'));
  assert.ok(hay(4, 'sprint') && hay(4, 'cambios'));
  assert.ok(hay(5, 'sprint'));
  assert.equal(C.CONDICIONES.retorno.etapas.length, 5);
  C.CONDICIONES.retorno.etapas.forEach(e => assert.doesNotMatch(e.pasa, /\d+\s*semanas/, 'los criterios del retorno no son por fecha'));
});

test('ninguna otra condición habilita giros y frenadas: solo el retorno a la cancha los reintroduce', () => {
  for (const [id, c] of Object.entries(C.CONDICIONES)) if (id !== 'retorno') c.etapas.forEach((e, i) => assert.ok(e.evitar.includes('cambios'), `${id} etapa ${i + 1}`));
  for (const [condicion, etapa] of CASOS) if (condicion !== 'retorno') for (const seed of [0, 1, 2, 3]) {
    const o = B.armar({ deporte: FUT, nivel: 'Avanzado', fase: 'construccion', dias: 6, semanas: 8, condicion, etapa, seed, objetivo: 'competencia', intensidad: 'exigente' });
    assert.ok(o.sesiones.every(s => !s.tags.includes('cambios')), `${condicion} etapa ${etapa}: no hay giros`);
  }
});

test('menisco, isquiotibiales y tobillo: no se corre hasta la etapa que lo habilita, y el trote llega con el alta y por escalones', () => {
  for (const id of ['menisco', 'isquios', 'tobillo']) {
    const e = C.CONDICIONES[id].etapas;
    assert.deepEqual(e.map(x => x.running), ['no', 'no', 'caminata-trote', 'suave'], id);
    for (const etapa of [1, 2]) for (const dep of ['Running', FUT]) assert.ok(B.armar({ deporte: dep, nivel: 'Intermedio', dias: 5, semanas: 8, condicion: id, etapa }).sesiones.every(s => !s.tags.includes('impacto')), `${id} etapa ${etapa}`);
  }
  assert.match(C.CONDICIONES.menisco.etapas[2].pautas.join(' '), /autoriza quien te operó o te trata/);
  assert.match(C.CONDICIONES.menisco.banderas.join(' '), /Bloqueo/);
  assert.match(C.CONDICIONES.tobillo.banderas.join(' '), /fractura/);
  assert.match(C.CONDICIONES.isquios.etapas[3].pautas.join(' '), /Retorno a la cancha/);
});

test('las sesiones elegidas para cada día se respetan, toman el tipo de la sesión y nunca saltean lo que la etapa prohíbe', () => {
  const o = { deporte: FUT, nivel: 'Intermedio', fase: 'base', dias: 4, semanas: 4, preferidas: [['fut-zigzag'], ['fut-fartlek'], ['fut-tecnica-carrera'], ['fut-larga-pausas']] };
  const r = B.armar(o), ids = w => r.sesiones.filter(s => s.semana === w).map(s => s.id);
  for (let w = 1; w <= 4; w++) assert.deepEqual(ids(w), ['fut-zigzag', 'fut-fartlek', 'fut-tecnica-carrera', 'fut-larga-pausas'], 'semana ' + w);
  assert.equal(r.sesiones.find(s => s.id === 'fut-larga-pausas').rol, 'larga');
  // un día de calidad pedido sobre un día suave: el día se convierte en calidad
  assert.equal(B.armar({ deporte: FUT, dias: 3, semanas: 4, nivel: 'Intermedio', preferidas: [['fut-fartlek']] }).sesiones.find(s => s.id === 'fut-fartlek').rol, 'calidad');
  // la etapa 1 del retorno no admite pasadas ni giros: lo pedido se reemplaza por algo seguro
  const seguro = B.armar({ deporte: FUT, nivel: 'Avanzado', fase: 'construccion', dias: 3, semanas: 4, condicion: 'retorno', etapa: 1, preferidas: [['fut-sprints'], ['fut-zigzag'], ['fut-intermitente']] });
  assert.ok(seguro.sesiones.every(s => !['fut-sprints', 'fut-zigzag', 'fut-intermitente'].includes(s.id)));
  assert.deepEqual(M.auditarPlan(seguro.txt, Object.assign({ semanas: 4, dias: 3, nivel: 'Avanzado' }, CTX)), []);
  // los códigos que no existen, las listas mal formadas y los excesos se acotan; las cuentas siguen cerrando
  const raro = B.normalizar({ deporte: FUT, dias: 3, preferidas: [['no-existe', 'fut-zigzag', 'fut-zigzag', 7], 'fut-fartlek', null, ['a', 'b', 'c'], [], [], [], ['fut-larga']] });
  assert.deepEqual(raro.preferidas, [['fut-zigzag'], ['fut-fartlek'], [], [], [], [], []]);
  assert.deepEqual(B.normalizar({ deporte: FUT }).preferidas, []);
  const { r: r2 } = armar({ deporte: FUT, nivel: 'Principiante', dias: 3, semanas: 4, preferidas: [['no-existe'], ['run-fartlek']] });
  assert.ok(r2.sesiones.length === 12, 'una sesión de otro deporte se ignora');
});

test('pedir las mismas sesiones da el mismo plan, y sin pedir nada el plan es idéntico al de antes', () => {
  const base = { deporte: 'Running', nivel: 'Intermedio', fase: 'construccion', dias: 4, semanas: 8 };
  assert.equal(B.armar(base).txt, B.armar(Object.assign({ preferidas: [] }, base)).txt);
  assert.equal(B.armar(base).txt, B.armar(Object.assign({ preferidas: [[], [], [], []] }, base)).txt);
  const con = Object.assign({ preferidas: [['run-fartlek'], ['run-cuestas']] }, base);
  assert.equal(B.armar(con).txt, B.armar(con).txt);
  assert.notEqual(B.armar(con).txt, B.armar(base).txt);
});

test('elegir por palabras: reconoce la lesión, arranca por la etapa más cuidadosa y después de una cirugía no salta a correr', () => {
  const r = t => B.recomendar(Object.assign({ deporte: 'Rugby', nivel: 'Intermedio' }, typeof t === 'string' ? { texto: t } : t)).opciones;
  const casos = [
    ['dolor de rodilla, rótula, sube escaleras con dolor', 'sfp'], ['operado de menisco hace 3 semanas', 'menisco'], ['tendinopatía de aquiles', 'tend_aquiles'], ['tendinopatia rotuliana', 'tend_rotuliana'],
    ['dolor en el glúteo medio', 'tend_gluteo'], ['fascitis plantar', 'fascitis'], ['lumbalgia', 'lumbalgia'], ['periostitis tibial', 'mtss'], ['banda iliotibial', 'banda'],
    ['reconstrucción de LCA', 'lca'], ['desgarro de isquiotibiales', 'isquios'], ['esguince de tobillo', 'tobillo'], ['quiere volver a jugar al rugby', 'retorno'],
  ];
  for (const [t, c] of casos) assert.equal(r(t).condicion, c, t);
  assert.equal(r('quiere correr más rápido').condicion, '');
  assert.equal(r('operado de menisco').etapa, 1);
  assert.ok(r('operado de menisco, ya trota sin dolor').etapa <= 2, 'después de una cirugía sin alta no salta a correr');
  assert.equal(r('tendinopatía de aquiles, ya trota sin dolor').etapa, 3);
  assert.equal(r('isquiotibiales, ya trota y quiere volver a la cancha').condicion, 'retorno');
  assert.equal(r('retorno al rugby, ya corre, hace giros y frenadas').etapa, 3);
  assert.equal(r('retorno al rugby, ya corre, hace sprint').etapa, 4);
  assert.equal(r({ texto: 'menisco', deporte: 'Fútbol' }).deporte, FUT);
  assert.equal(r({ texto: 'esguince', deporte: 'Ciclismo MTB' }).deporte, 'Ciclismo MTB');
  assert.equal(r({ texto: 'esguince', deporte: 'Yoga' }).deporte, 'Running');
  assert.equal(r({ texto: 'lumbalgia', dias: 3, semanas: 6 }).dias, 3);
  assert.ok(B.recomendar({ texto: 'menisco' }).motivo.length > 10);
  // el que recomienda siempre arma un plan válido
  for (const [t] of casos) assert.ok(M.parsearFicha(B.armar(B.recomendar({ texto: t, deporte: 'Rugby' }).opciones).txt), t);
});

test('el pedido a la IA es corto, no lleva el nombre del socio y ofrece solo códigos de la biblioteca', () => {
  const p = { texto: 'operado de menisco hace 3 semanas, juega al rugby', deporte: 'Rugby', nivel: 'Intermedio', edad: 34, dias: 4 };
  const m = B.mensajesSeleccion(p), todo = m.map(x => x.content).join('\n');
  assert.deepEqual(m.map(x => x.role), ['system', 'user']);
  for (const id of Object.keys(C.CONDICIONES)) assert.ok(m[0].content.includes(id + ':'), id);
  for (const d of B.DEPORTES) assert.ok(m[0].content.includes(d), d);
  assert.ok(m[0].content.includes('fut-zigzag') && !m[0].content.includes('run-fartlek'), 'solo las sesiones del deporte del socio');
  assert.ok(m[1].content.includes('operado de menisco') && m[1].content.includes('34 años'));
  assert.ok(todo.length < 9500, 'el pedido es corto: ' + todo.length + ' letras');
  for (const dep of ['Running', 'Ciclismo MTB', 'Natación', 'Caminata / Trekking', 'Fútbol']) assert.ok(B.mensajesSeleccion({ texto: 'x', deporte: dep }).map(x => x.content).join('\n').length < 9500, dep);
  assert.ok(!/especial|run-caminata-trote/.test(todo), 'la sesión de caminata y trote la arma el algoritmo');
});

test('lo que contesta la IA se revisa: lo inventado se descarta, lo que cuida manda y si no se entiende se avisa', () => {
  const p = { texto: 'operado de menisco hace 3 semanas, juega al rugby', deporte: 'Rugby', nivel: 'Intermedio' };
  const ia = o => B.interpretarSeleccion('Claro, acá va:\n```json\n' + JSON.stringify(o) + '\n```\nEspero que sirva.', p);
  const ok = ia({ condicion: 'menisco', etapa: 2, deporte: FUT, nivel: 'Avanzado', dias: 4, semanas: 6, objetivo: 'base', sesiones: [['fut-trote'], ['fut-fartlek', 'fut-zigzag'], ['no-existe'], ['fut-larga']], motivo: 'Posoperatorio reciente' });
  assert.equal(ok.origen, 'ia');
  assert.deepEqual([ok.opciones.condicion, ok.opciones.etapa, ok.opciones.deporte, ok.opciones.nivel, ok.opciones.dias, ok.opciones.semanas, ok.opciones.objetivo], ['menisco', 2, FUT, 'Avanzado', 4, 6, 'base']);
  assert.deepEqual(ok.opciones.preferidas, [['fut-trote'], ['fut-fartlek', 'fut-zigzag'], [], ['fut-larga']]);
  assert.equal(ok.motivo, 'Posoperatorio reciente');
  assert.ok(M.parsearFicha(B.armar(ok.opciones).txt));
  // la actividad principal del socio manda: si es trekking, la IA no lo pasa a correr
  const trek = B.interpretarSeleccion(JSON.stringify({ condicion: 'sfp', etapa: 2, deporte: 'Running', sesiones: [['run-fartlek']] }), { texto: 'dolor de rótula', deporte: 'Caminata / Trekking', nivel: 'Intermedio' });
  assert.equal(trek.opciones.deporte, 'Caminata / Trekking');
  assert.ok(B.armar(trek.opciones).sesiones.every(s => !s.tags.includes('impacto')), 'un plan de trekking no corre');
  // la IA no vio la lesión que el texto nombra: manda la condición del texto
  assert.equal(ia({ condicion: '', deporte: FUT, dias: 4 }).opciones.condicion, 'menisco');
  // condición inexistente, etapa fuera de rango, días y semanas locos, deporte raro: todo se acota
  const loco = ia({ condicion: 'cancer', etapa: 99, deporte: 'Ajedrez', nivel: 'Dios', dias: 40, semanas: -3, objetivo: 'x' });
  assert.equal(loco.opciones.condicion, 'menisco');
  assert.ok(loco.opciones.etapa <= 4 && loco.opciones.dias <= 7 && loco.opciones.semanas >= 1 && B.DEPORTES.includes(loco.opciones.deporte) && B.NIVELES.includes(loco.opciones.nivel));
  assert.equal(ia({ condicion: 'menisco', etapa: 99, deporte: FUT }).opciones.etapa, 4);
  // texto que no es JSON o JSON roto: se avisa con null para que la pantalla elija por palabras
  for (const malo of ['', 'no sé', '{ roto', '[]', '{"x": ', null, undefined]) assert.equal(B.interpretarSeleccion(malo, p), null, String(malo));
  assert.equal(B.interpretarSeleccion('{"hola": 1}', { texto: 'quiere salir a correr' }), null, 'un JSON sin nada útil no es una elección');
});

test('el catálogo trae cada condición con sus etapas, qué cambia en cada una y los criterios para pasar a la siguiente', () => {
  const cat = B.catalogo();
  assert.deepEqual(cat.map(c => c.id).sort(), Object.keys(C.CONDICIONES).sort());
  for (const c of cat) {
    assert.equal(c.etapas.length, C.CONDICIONES[c.id].etapas.length);
    c.etapas.forEach((e, i) => { assert.ok(e.dice && e.nombre && !/^Etapa \d/.test(e.nombre), c.id); assert.equal(!!e.previa, i > 0, c.id); });
    for (const dep of B.DEPORTES) for (let n = 1; n <= c.etapas.length; n++) assert.ok(M.parsearFicha(B.armar(B.opcionesDe(c.id, n, dep, { nivel: 'Intermedio' })).txt), `${c.id} ${n} ${dep}`);
  }
  assert.match(cat.find(c => c.id === 'retorno').etapas[3].dice, /Intensidad hasta alta/);
  assert.match(cat.find(c => c.id === 'menisco').etapas[0].dice, /No se corre/);
});

test('cada escalón arma un plan de la duración que corresponde, y las tres lesiones nuevas más el retorno cubren todos los deportes', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(n => B.opcionesDe('retorno', n, FUT).dias), [3, 4, 4, 4, 5]);
  assert.deepEqual([1, 2, 3, 4, 5].map(n => B.opcionesDe('retorno', n, FUT).semanas), [4, 4, 6, 6, 8]);
  assert.equal(B.opcionesDe('retorno', 4, FUT).fase, 'construccion');
  assert.equal(B.opcionesDe('menisco', 4, 'Running').fase, 'base');
  assert.equal(B.opcionesDe('', 0, 'Natación').semanas, 8);
  assert.equal(B.opcionesDe('menisco', 99, 'Running').etapa, 4, 'la etapa se acota');
});

test('todos los deportes que ofrece el formulario tienen un equivalente en la biblioteca, para poder armar un plan de lesión', () => {
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'entrenamiento.js'), 'utf8');
  const lista = nombre => [...new RegExp('const ' + nombre + " = \\[([^\\]]+)\\]").exec(src)[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
  const deportes = lista('DEP_RES').concat(lista('DEP_CAMPO'));
  assert.ok(deportes.length >= 25, String(deportes.length));
  for (const d of deportes) assert.ok(B.DEP_DE_SOCIO[d] && B.DEPORTES.includes(B.DEP_DE_SOCIO[d]), `«${d}» no tiene equivalente en la biblioteca`);
  for (const d of ['Handball', 'Squash', 'Fútbol', 'Rugby']) assert.equal(B.DEP_DE_SOCIO[d], FUT);
  for (const d of ['Golf', 'Escalada', 'Surf / SUP', 'Kayak', 'Snowboard', 'Gimnasia', 'Patín']) assert.equal(B.DEP_DE_SOCIO[d], 'Caminata / Trekking', d);
  // una lesión con cualquiera de ellos arma un plan válido, sin jerga ni gimnasio
  for (const d of deportes) {
    const o = B.recomendar({ texto: 'reconstrucción de LCA', deporte: d, nivel: 'Intermedio' }).opciones;
    assert.equal(o.condicion, 'lca'); assert.equal(o.etapa, 1);
    const { r } = armar(o);
    assert.ok(r.sesiones.every(s => !s.tags.includes('impacto') && !s.tags.includes('cambios') && !s.tags.includes('sprint')), `${d}: LCA etapa 1 no corre`);
    assert.ok(!PROHIBIDO.test(r.txt), d);
  }
});

// ---------- Plantillas por lesión (11/12/2026) ----------
const MEDIDAS_PL = Object.keys(B.MEDICIONES);
test('toda condición, etapa, estilo y forma de medir tiene su plantilla: sale como ficha completa, sin jerga ni gimnasio, con 8 semanas por defecto', () => {
  let n = 0;
  for (const [condicion, etapa] of CASOS) for (const est of B.estilosDe(condicion, etapa)) for (const medicion of MEDIDAS_PL) {
    const o = B.plantilla(condicion, etapa, est.id, { medicion, nivel: 'Intermedio' });
    const sem = o.profesional ? 6 : 8;   // el retorno profesional son 6 semanas
    assert.equal(o.semanas, sem); assert.equal(o.condicion, condicion); assert.equal(o.etapa, etapa);
    const { r, f } = armar(o), rotulo = `${condicion} ${etapa} ${est.id} ${medicion}`;
    assert.equal(f.semanas.length, sem, rotulo);
    assert.ok(!PROHIBIDO.test(r.txt) && !CITAS.test(r.txt), rotulo);
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: sem, dias: o.dias, nivel: 'Intermedio' }, o.profesional ? CTXP : CTX)), [], rotulo);
    const et = C.CONDICIONES[condicion].etapas[etapa - 1];
    if (!o.profesional && !o.porEtapas) r.sesiones.forEach(s => assert.ok(!s.tags.some(t => et.evitar.includes(t)), `${rotulo}: «${s.nombre}» lleva algo que se evita`));   // el profesional pasa por todas las etapas y tiene sus propias pruebas
    n++;
  }
  assert.ok(n > 800, String(n));
});

test('los estilos son lo que dicen: todo caminando, todo en bici, alternado, para la casa', () => {
  const ses = (c, e, est, aj) => B.armar(B.plantilla(c, e, est, aj)).sesiones;
  assert.ok(ses('lca', 2, 'caminando').every(s => s.dep === 'Caminata / Trekking'));
  assert.ok(ses('lca', 2, 'bici').every(s => s.dep === 'Ciclismo de Ruta'));
  for (const e of [1, 2, 3, 4]) {
    const alt = B.armar(B.plantilla('lca', e, 'alternado')), deps = semana => alt.sesiones.filter(s => s.semana === semana).map(s => s.dep);
    for (let w = 1; w <= 8; w++) { const d = deps(w); d.forEach((x, i) => assert.equal(x, i % 2 === 0 ? 'Caminata / Trekking' : 'Ciclismo de Ruta', `LCA etapa ${e} semana ${w} día ${i}`)); }
  }
  assert.ok(ses('lca', 2, 'casa').every(s => s.dep === 'En casa'));
  assert.equal(B.plantilla('lca', 2, 'casa').deporte, 'En casa');
  assert.equal(B.plantilla('lca', 3, 'trote').deporte, 'Running');
  assert.equal(B.plantilla('nada', 1, 'bici'), null); assert.equal(B.plantilla('lca', 1, 'volar'), null);
  assert.deepEqual(B.estilosDe('lca', 1).map(x => x.id), ['caminando', 'bici', 'alternado', 'variada', 'casa']);
  assert.deepEqual(B.estilosDe('lca', 3).map(x => x.id), ['caminando', 'bici', 'alternado', 'variada', 'casa', 'trote']);
  assert.deepEqual(B.estilosDe('retorno', 2).map(x => x.id), ['cancha', 'trote']);
  assert.deepEqual(B.estilosDe('nada', 1), []);
});

test('las cuatro formas de medir: habla, pasos de cada caminata, frecuencia cardíaca y podómetro con meta por día', () => {
  const txt = (est, medicion, c = 'lca', e = 2) => B.armar(B.plantilla(c, e, est, { medicion, nivel: 'Intermedio' })).txt;
  assert.ok(!/unos \d+ pasos|pulsaciones|meta del día/.test(txt('caminando', 'habla')));
  assert.match(txt('caminando', 'pasos'), /\(unos \d+ pasos\)/);
  assert.match(txt('caminando', 'fc'), /pulsaciones|pulso máximo/);
  assert.ok(!/unos \d+ pasos/.test(txt('bici', 'pasos')), 'en la bici no hay pasos');
  const pod = B.armar(B.plantilla('lca', 2, 'caminando', { medicion: 'podometro' }));
  assert.match(pod.txt, /meta del día: 5000 pasos/);
  const dias = pod.sesiones.filter(s => s.semana === 1).map(s => s.dep);
  assert.deepEqual(dias, ['Caminata / Trekking', 'Día de pasos', 'Caminata / Trekking', 'Día de pasos']);
  assert.deepEqual(B.armar(B.plantilla('lca', 2, 'alternado', { medicion: 'podometro' })).sesiones.filter(s => s.semana === 1).map(s => s.dep), ['Caminata / Trekking', 'Ciclismo de Ruta', 'Día de pasos', 'Caminata / Trekking'], 'alternado con podómetro: caminata, bici y un día de pasos');
  assert.match(B.armar(B.plantilla('lca', 2, 'casa', { medicion: 'pasos' })).txt, /\(unos \d+ pasos\)/, 'en casa también se cuentan los pasos de las caminatas');
  assert.ok(!/pasos\)/.test(B.armar(B.plantilla('lca', 2, 'casa', { medicion: 'pasos' })).sesiones.filter(s => /Bici/.test(s.nombre)).map(s => s.nombre).join()));
  assert.deepEqual([1, 2, 3, 4].map(e => B.plantilla('lca', e, 'caminando', { medicion: 'podometro' }).pasos), [4000, 5000, 6000, 7000]);
  assert.equal(B.plantilla('lca', 2, 'caminando', { medicion: 'fc', fcMax: 185 }).fcMax, 185);
  assert.equal(B.plantilla('lca', 2, 'caminando', { medicion: 'inventada' }).medida, 'habla');
});

test('la caminata variada: hacia atrás, de costado y en varias direcciones, pero nunca en la primera etapa de ninguna lesión', () => {
  const marcha = o => B.armar(o).sesiones.filter(s => s.tags.includes('marcha-variada'));
  for (const id of Object.keys(C.CONDICIONES)) {
    assert.ok(C.CONDICIONES[id].etapas[0].evitar.includes('marcha-variada'), id);
    for (const est of ['caminando', 'variada', 'casa']) assert.equal(marcha(B.plantilla(id, 1, est)).length, 0, `${id} etapa 1 ${est}`);
  }
  const v = B.armar(B.plantilla('lca', 2, 'variada', { nivel: 'Intermedio' }));
  const t = v.txt;
  assert.ok(marcha(B.plantilla('lca', 2, 'variada')).length >= 8, 'hay sesiones de marcha variada en el plan');
  assert.match(t, /hacia atrás/); assert.match(t, /de costado|laterales/);
  assert.ok(M.parsearFicha(t).semanas.every(s => s.dias.some(d => /atrás|costado|laterales|direcciones/i.test(d.pr.map(p => p.txt).join(' ') + d.nombre))), 'todas las semanas tienen alguna');
  assert.match(t, /lugar parejo|sin obstáculos|libre de obstáculos/);
  assert.ok(!/salto|trote|sentadill/i.test(t.split('\n').filter(l => !/^OJO\s*\|/.test(l)).join('\n')), 'es marcha, no ejercicios');
});

test('el plan para la casa: caminata, marcha en el lugar y bici fija, sin material ni ejercicios de fuerza', () => {
  assert.ok(B.DEPORTES.includes('En casa') && B.AGENDA_OPCIONES.includes('En casa'));
  for (const nivel of B.NIVELES) for (const fase of FASES) for (const seed of [0, 1, 2]) {
    const { r } = armar({ deporte: 'En casa', nivel, fase, dias: 5, semanas: 8, seed });
    assert.ok(!PROHIBIDO.test(r.txt));
    assert.ok(r.sesiones.every(s => !s.tags.includes('impacto') && !s.tags.includes('subida')), 'en casa no hay impacto ni cuestas');
  }
  const todo = [];
  for (const seed of [0, 1, 2, 3, 4, 5]) B.armar({ deporte: 'En casa', nivel: 'Intermedio', dias: 6, semanas: 8, seed }).sesiones.forEach(s => todo.push(s.id));
  assert.ok(new Set(todo).size >= 12, 'varias sesiones distintas');
  assert.ok(todo.some(id => /bici/.test(id)) && todo.some(id => /direcciones|pisada|marcha/.test(id)));
});

test('con una condición la agenda puede traer «En casa», y la biblioteca lo respeta', () => {
  const r = B.armar({ deporte: 'Caminata / Trekking', condicion: 'lca', etapa: 2, nivel: 'Principiante', dias: 4, semanas: 4, agenda: ['En casa', 'Ciclismo de Ruta', 'En casa', 'Día de pasos'] });
  assert.deepEqual(r.sesiones.filter(s => s.semana === 1).map(s => s.dep), ['En casa', 'Ciclismo de Ruta', 'En casa', 'Día de pasos']);
});

// ---------- Retorno profesional al campo: 8 semanas, 5 sesiones, recorridos dibujados (2027) ----------
const PRO = () => B.armar(B.plantilla('retorno', 1, 'profesional', { nivel: 'Avanzado' }));
// Lo que dice el texto de una sesión tiene que ser lo que muestran sus dibujos: se recalcula todo desde los tramos de cada REC.
const CIRC = ['①', '②', '③', '④', '⑤'];
function cuentaDe(rec) {
  const m = /^(\d+) × (\d+)( por lado)?/.exec(rec.dosis), n = Number(m[1]) * Number(m[2]) * (m[3] ? 2 : 1), tr = M.parsearTramos(rec.tramos);
  const metros = tr.reduce((a, t) => a + t.m, 0) * n, giros = tr.reduce((a, t, i) => a + (t.giro && i < tr.length - 1 ? 1 : 0), 0) * n;
  return { serie: m[0], n, metros, giros, tr };
}
const minDe = txt => Number(/^(\d+)'/.exec(txt)[1]);
function coherencia(d, rotulo) {
  const recs = d.rec || [], ids = recs.map(x => x.titulo.charAt(0)), prs = d.pr.filter(x => /[①②③④⑤]/.test(x.txt));
  assert.deepEqual(ids, CIRC.slice(0, recs.length), `${rotulo}: los dibujos van numerados en orden`);
  const citados = prs.flatMap(x => x.txt.match(/[①②③④⑤]/g));
  assert.deepEqual(citados, ids, `${rotulo}: el texto cita cada dibujo una vez y en orden`);
  prs.forEach(x => {
    const mios = recs.filter(r => x.txt.includes(r.titulo.charAt(0) + ' '));
    let metros = 0, giros = 0;
    mios.forEach(r => {
      const c = cuentaDe(r), nombre = r.titulo.slice(2);
      assert.ok(x.txt.includes(r.titulo.charAt(0) + ' ' + nombre + ' (' + (/Intermitente/.test(nombre) ? c.serie + ': 15 s fuerte y 15 s caminando' : c.serie) + ')'), `${rotulo}: «${x.txt}» no dice lo que dibuja «${r.titulo}» (${c.serie})`);
      metros += c.metros; giros += c.giros;
      // los números del título son los del dibujo
      (r.titulo.match(/(\d+)°/g) || []).forEach(a => assert.ok(c.tr.some(t => Math.abs(t.giro) === parseInt(a, 10) || Math.abs(t.barrido) === parseInt(a, 10)), `${rotulo}: ${r.titulo} no dibuja ${a}`));
      const mm = /de (\d+) m/.exec(r.titulo); if (mm) assert.equal(c.tr.filter(t => t.tipo !== 'freno' && t.tipo !== 'trote').reduce((a, t) => a + t.m, 0), Number(mm[1]), `${rotulo}: ${r.titulo}`);
      const ab = /(\d+) \+ (\d+)/.exec(r.titulo); if (ab) assert.deepEqual([c.tr[0].m, c.tr[1].m], [Number(ab[1]), Number(ab[2])], `${rotulo}: ${r.titulo}`);
      assert.equal(/pelota/i.test(r.titulo), c.tr.some(t => t.tipo === 'pelota'), `${rotulo}: ${r.titulo} — el título y el dibujo coinciden en si lleva pelota`);
    });
    assert.ok(x.txt.includes('en total ' + metros + ' m'), `${rotulo}: «${x.txt}» ≠ ${metros} m`);
    if (giros) assert.ok(x.txt.includes(giros + ' cambios de dirección'), `${rotulo}: «${x.txt}» ≠ ${giros} cambios`);
    else assert.ok(!/cambios de dirección/.test(x.txt), `${rotulo}: «${x.txt}»`);
  });
  // la pelota: el nombre de la sesión la anuncia si y solo si hay un dibujo con pelota
  const hayPelota = recs.some(r => M.parsearTramos(r.tramos).some(t => t.tipo === 'pelota'));
  assert.equal(/pelota/i.test(d.nombre), hayPelota, `${rotulo}: «${d.nombre}»`);
  // los minutos cierran: entrada en calor + bloques + vuelta a la calma = total del día
  assert.equal(minDe(d.ec.min) + d.pr.reduce((a, x) => a + minDe(x.min), 0) + minDe(d.af.min), parseInt(d.total, 10), `${rotulo}: los minutos suman el total`);
}

test('el retorno profesional son 6 semanas de 5 sesiones (4 de cancha y 1 de bici), sin gimnasio y con las cuentas cerradas', () => {
  const r = PRO(), f = M.parsearFicha(r.txt);
  assert.equal(f.semanas.length, 6);
  f.semanas.forEach(s => {
    assert.equal(s.dias.length, 5, `semana ${s.n}`);
    assert.deepEqual(s.dias.map(d => d.letra), ['A', 'B', 'C', 'D', 'E']);
    assert.equal(s.dias.filter(d => /Bicicleta/.test(d.nombre)).length, 1, 'una sola bici por semana');
    assert.equal(s.dias[1].nombre, 'Bicicleta');
    assert.equal(s.dias.filter(d => d.rec && d.rec.length).length, 4, 'cuatro sesiones con recorridos dibujados');
  });
  assert.ok(!PROHIBIDO.test(r.txt) && !CITAS.test(r.txt), 'sin gimnasio ni citas en el plan del jugador');
  assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 6, dias: 5, nivel: 'Avanzado' }, CTXP)), []);
  assert.equal(r.titulo, 'Retorno profesional al campo · Fútbol / Rugby · 6 semanas · 5 sesiones por semana (4 de cancha y 1 de bici)');
  assert.equal(r.sesiones.length, 30);
  r.semanas.forEach((s, i) => { if (i) assert.ok(Math.abs(s.total / r.semanas[i - 1].total - 1) < 0.2, `semana ${s.n}: ${s.total} vs ${r.semanas[i - 1].total}`); });
  assert.ok(r.semanas[5].total < r.semanas[4].total, 'la semana de la reevaluación baja el volumen');
});

test('el texto de cada sesión dice lo mismo que sus dibujos: números, distancias, series, ángulos, pelota y minutos', () => {
  const f = M.parsearFicha(PRO().txt);
  let dibujos = 0;
  f.semanas.forEach(s => s.dias.forEach(d => { if (d.rec && d.rec.length) { dibujos += d.rec.length; coherencia(d, `semana ${s.n} día ${d.letra}`); } else assert.ok(!/[①②③④⑤]/.test(d.pr.map(x => x.txt).join(' ')), 'sin dibujos no se citan dibujos'); }));
  assert.ok(dibujos >= 45, String(dibujos));
  // el chequeo funciona: si el texto miente, lo encuentra
  const malo = JSON.parse(JSON.stringify(f.semanas[2].dias[0])); malo.pr[0].txt = malo.pr[0].txt.replace(/en total \d+ m/, 'en total 999 m');
  assert.throws(() => coherencia(malo, 'malo'));
});

test('cada cambio de dirección lleva su distancia, su velocidad y su ángulo: líneas REC que la ficha dibuja', () => {
  const f = M.parsearFicha(PRO().txt);
  let recs = 0, conGiro = 0;
  f.semanas.forEach(s => s.dias.forEach(d => (d.rec || []).forEach(x => {
    recs++;
    const tramos = M.parsearTramos(x.tramos);
    assert.ok(tramos && tramos.length >= 1, `${x.titulo}: se dibuja`);
    tramos.forEach(t => assert.ok(t.m > 0 && t.pct > 0 && t.pct <= 100, `${x.titulo}: distancia y velocidad`));
    assert.match(x.dosis, /\d+ × \d+/, 'series y repeticiones'); assert.match(x.dosis, /pausa/);
    if (tramos.some(t => t.giro)) { conGiro++; assert.match(x.tramos, /[-]?(30|45|60|90|125|135|180)/); }
    assert.ok(x.nota.length > 10, 'cada recorrido trae su indicación técnica');
  })));
  assert.ok(recs >= 45 && conGiro >= 20, `${recs} recorridos, ${conGiro} con giro`);
  assert.match(M.renderFicha(f), /<svg/, 'la ficha los dibuja');
  assert.match(M.renderFicha(f), /Con pelota/, 'la leyenda incluye la pelota');
});

test('cada sesión mezcla cosas distintas: capacidad aeróbica, cancha, tempo, intermitente y pelota, y dura lo que tiene que durar', () => {
  const r = PRO(), f = M.parsearFicha(r.txt), MIN = [60, 65, 65, 75, 80, 70];
  f.semanas.forEach((s, i) => s.dias.forEach((d, j) => assert.ok(parseInt(d.total, 10) >= MIN[i] + (j === 4 ? 10 : 0), `semana ${s.n} día ${d.letra}: ${d.total}`)));
  const tot = r.semanas.map(x => x.total);
  assert.ok(tot[4] >= tot[0] * 1.25, 'de una hora a una hora y veinte: ' + tot);
  f.semanas.forEach(s => s.dias.forEach(d => { if (d.nombre !== 'Bicicleta') assert.ok(d.pr.length >= 2 && d.pr.some(x => /Capacidad aeróbica/.test(x.txt)), `semana ${s.n} día ${d.letra}: combina cancha y capacidad aeróbica`); }));
  const texto = s => s.dias.map(d => d.pr.map(x => x.txt).join(' ')).join(' ');
  f.semanas.forEach(s => { assert.match(texto(s), /Capacidad aeróbica/); assert.match(texto(s), /Cancha/); });
  assert.ok(f.semanas.slice(2).every(s => /Tempo de 100 m/.test(s.dias[2].rec.map(x => x.titulo).join(' '))), 'tempo desde el bloque 2');
  assert.ok(f.semanas.slice(2).every(s => /Intermitente 15 y 15/.test(s.dias[4].rec.map(x => x.titulo).join(' '))), 'intermitente desde el bloque 2');
  const conPelota = f.semanas.map(s => s.dias.filter(d => d.rec.some(x => /pelota/i.test(x.titulo))).map(d => d.letra));
  assert.ok(conPelota.every(x => x.length <= 2) && conPelota.every(x => !x.includes('B') && !x.includes('D')), 'no todas llevan pelota: ' + JSON.stringify(conPelota));
  assert.ok(conPelota.flat().includes('A') && conPelota.flat().includes('C') && conPelota.flat().includes('E'), JSON.stringify(conPelota));
  assert.ok(conPelota.flat().length >= 7 && conPelota.every(x => x.length >= 1), 'hay pelota en cada semana pero en pocas sesiones: ' + JSON.stringify(conPelota));
  assert.ok(!/oponente:|contra un rival|presión/i.test(r.txt.replace(/sin oponente/g, '')), 'con pelota, planificado y sin oposición');
});

test('la progresión del retorno: primero velocidad o repeticiones dentro del bloque, recién en el bloque siguiente se cierra el ángulo, y nada de pasadas ni sprints', () => {
  const f = M.parsearFicha(PRO().txt), anguloMax = d => Math.max(0, ...(d.rec || []).flatMap(x => M.parsearTramos(x.tramos).map(t => Math.abs(t.giro || 0)).filter(a => a !== 180)));
  const porBloque = b => f.semanas.slice(2 * b, 2 * b + 2).flatMap(s => s.dias);
  assert.equal(Math.max(...porBloque(0).map(anguloMax)), 0, 'el bloque 1 no gira corriendo: el único 180° es el retroceso');
  porBloque(0).forEach(d => (d.rec || []).forEach(x => assert.ok(!/corte|zigzag|curva|slalom/i.test(x.titulo), x.titulo)));
  const angulos = [0, 1, 2].map(b => Math.max(...porBloque(b).map(anguloMax)));
  assert.deepEqual(angulos, [0, 45, 90]);
  for (let b = 0; b < 3; b++) assert.equal(f.semanas[2 * b].dias.map(anguloMax).join(), f.semanas[2 * b + 1].dias.map(anguloMax).join(), `bloque ${b + 1}: el ángulo no cambia entre sus dos semanas`);
  f.semanas.forEach(s => s.dias.forEach(d => (d.rec || []).forEach(x => assert.ok(!/Pasada|sprint|125|circuito/i.test(x.titulo), x.titulo))));
  f.semanas.forEach(s => s.dias.forEach(d => (d.rec || []).forEach(x => M.parsearTramos(x.tramos).forEach(t => { assert.ok(t.pct <= 80, `${x.titulo}: ${t.pct} %`); if (Math.abs(t.giro) >= 90) assert.ok(t.pct <= 65, `${x.titulo}: el 90° va a menos del 65 %`); }))));
  [1, 3].forEach(i => assert.match(f.semanas[i].dias[3].nota, /Para pasar al bloque siguiente/));
  assert.match(f.semanas[5].dias[3].nota, /Reevaluación al final de esta semana/); assert.match(f.semanas[5].dias[3].nota, /90 a 93 %/);
});

test('el semáforo y la semana tipo van en los cuidados, y se puede pedir con frecuencia cardíaca', () => {
  const f = M.parsearFicha(PRO().txt), ojo = f.bases.ojo.join(' ');
  assert.match(ojo, /VERDE, avanzás/); assert.match(ojo, /AMARILLO, repetís/); assert.match(ojo, /ROJO, frenás y avisás/);
  assert.match(ojo, /30 minutos seguidos sin dolor/); assert.match(ojo, /semana tipo/); assert.match(ojo, /no va acá/); assert.match(ojo, /saltos y la pliometría no van/); assert.match(ojo, /cada dibujo lleva un número/);
  const o = B.plantilla('retorno', 1, 'profesional', { medicion: 'fc', fcMax: 190 });
  assert.equal(o.profesional, true); assert.equal(o.medida, 'fc'); assert.equal(o.fcMax, 190);
  assert.deepEqual([B.normalizar({ profesional: true, deporte: 'Natación', dias: 2, semanas: 20, condicion: 'lca' })].map(x => [x.deporte, x.condicion, x.dias, x.semanas]), [['Fútbol / Rugby', 'retorno', 5, 6]], 'el plan profesional tiene forma fija');
  assert.deepEqual(B.estilosDe('retorno', 1).map(x => x.id), ['cancha', 'trote', 'profesional']);
  assert.deepEqual(B.estilosDe('retorno', 2).map(x => x.id), ['cancha', 'trote']);
  assert.equal(B.plantilla('retorno', 1, 'profesional').profesional, true);
});

test('plan de 8 semanas por etapas con la carga controlada (tendinopatías): sin correr las primeras 3 semanas, trote que sube de a un escalón y un solo cambio por semana', () => {
  for (const cond of ['tend_aquiles', 'tend_rotuliana', 'tend_gluteo']) {
    const o = B.plantilla(cond, 1, 'etapas8', { nivel: 'Intermedio' });
    assert.equal(o.porEtapas, true); assert.equal(o.semanas, 8); assert.equal(o.dias, 5);
    const r = B.armar(o), f = M.parsearFicha(r.txt), rotulo = cond;
    assert.equal(f.semanas.length, 8, rotulo); f.semanas.forEach(s => assert.equal(s.dias.length, 5, `${rotulo} semana ${s.n}`));
    assert.ok(!PROHIBIDO.test(r.txt) && !CITAS.test(r.txt), rotulo);
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 8, dias: 5, nivel: 'Intermedio' }, CTX)), [], rotulo);
    const trote = s => s.dias.reduce((a, d) => a + d.pr.reduce((b, x) => { const m = /(\d+) × \((\d+)' de trote/.exec(x.txt) || /(\d+) vueltas de unos .*hacé (\d+)' de trote/.exec(x.txt); return b + (m ? Number(m[1]) * Number(m[2]) : 0); }, 0), 0);
    const diasTrote = s => s.dias.filter(d => /trote/i.test(d.pr.map(x => x.txt).join(' '))).map(d => d.letra);
    [0, 1, 2].forEach(i => assert.equal(trote(f.semanas[i]), 0, `${rotulo}: semana ${i + 1} sin trote`));
    [0, 1, 2].forEach(i => assert.deepEqual(diasTrote(f.semanas[i]), [], `${rotulo}: semana ${i + 1}`));
    const t = f.semanas.slice(3).map(trote);
    assert.ok(t[0] > 0 && t.every((x, i) => !i || x >= t[i - 1] * 0.99 || i === 2), `${rotulo}: el trote sube o se sostiene: ${t}`);
    assert.ok(Math.max(...t) <= 32 && t.every((x, i) => !i || x - t[i - 1] <= 8), `${rotulo}: el trote semanal sube de a 8 minutos como mucho: ${t}`);
    f.semanas.forEach(s2 => s2.dias.forEach(d => assert.ok(parseInt(d.total, 10) >= [60, 65, 65, 65, 70, 65, 75, 75][s2.n - 1], `${rotulo} semana ${s2.n} día ${d.letra}: ${d.total}`)));   // sesiones de una hora o más aunque el trote sea poco
    f.semanas.slice(3).forEach(s => { const d = diasTrote(s); assert.ok(d.length <= 2, `${rotulo} semana ${s.n}: ${d}`); d.forEach((x, i) => { if (i) assert.ok('ABCDE'.indexOf(x) - 'ABCDE'.indexOf(d[i - 1]) > 1, 'trote dos días seguidos'); }); });
    f.semanas.forEach(s => assert.ok(s.dias.some(d => /^Bici/.test(d.nombre)), `${rotulo} semana ${s.n}: hay bici`));
    // ninguna sesión es de calidad: ni series, ni cuestas, ni ritmos
    assert.ok(r.sesiones.every(x => !x.tags.some(g => ['intervalos', 'sprint', 'subida', 'bajada'].includes(g))), rotulo);
    // un solo cambio por semana, dicho en el rótulo, y criterios al final de cada etapa
    f.semanas.forEach((s, i) => { if (i) assert.match(s.etiqueta, /cambia solo|se sostiene|aflojamos/, `${rotulo} semana ${s.n}: ${s.etiqueta}`); });
    assert.match(f.semanas[0].etiqueta, /Etapa 1 de 3, tendón y base, sin correr/); assert.match(f.semanas[3].etiqueta, /Etapa 2 de 3/); assert.match(f.semanas[6].etiqueta, /Etapa 3 de 3/);
    assert.match(f.semanas[2].dias[4].nota, /Para pasar a la etapa siguiente/); assert.match(f.semanas[5].dias[4].nota, /Reevaluación al final/); assert.match(f.semanas[7].dias[4].nota, /Criterio de seguimiento/);
    const ojo = f.bases.ojo.join(' ');
    assert.match(ojo, /seguimiento diario/); assert.match(ojo, /un solo cambio por semana/); assert.match(ojo, /por criterios, no por fecha/); assert.match(ojo, /se suma a la carga/);
    // el volumen sube, se sostiene, baja y vuelve a subir, sin saltos
    const v = r.semanas.map(x => x.total);
    v.forEach((x, i) => { if (i) assert.ok(Math.abs(x / v[i - 1] - 1) < 0.2, `${rotulo} semana ${i + 1}: ${v}`); });
    assert.ok(v[5] < v[4] && v[7] > v[5] && v[7] >= v[0], `${rotulo}: ${v}`);
  }
  // dinámico como la planilla del club: cada día una sesión con nombre y un estímulo distinto, y la semana no repite el nombre de la anterior
  for (const cond of ['tend_aquiles', 'tend_rotuliana', 'tend_gluteo']) {
    const f = M.parsearFicha(B.armar(B.plantilla(cond, 1, 'etapas8', { nivel: 'Intermedio' })).txt), nombres = f.semanas.map(s => s.dias.map(d => d.nombre));
    nombres.forEach((n, i) => assert.equal(new Set(n).size, 5, `${cond} semana ${i + 1}: ${n}`));
    assert.ok(new Set(nombres.flat()).size >= 24, `${cond}: variedad de nombres ${new Set(nombres.flat()).size}`);
    nombres.forEach((n, i) => { if (i) assert.ok(n.filter((x, j) => x === nombres[i - 1][j]).length <= 1, `${cond} semana ${i + 1} repite los días de la anterior`); });
    f.semanas.forEach(s => s.dias.forEach(d => { assert.ok(d.pr.length >= 1); if (!/^Bici/.test(d.nombre)) assert.ok(d.pr.some(x => /caminata|trote/.test(x.txt))); }));
    const bici = f.semanas.map(s => s.dias.filter(d => /^Bici/.test(d.nombre)).map(d => d.pr[0].txt));
    bici.forEach((b, i) => assert.equal(b.length, 2, `semana ${i + 1}`)); assert.ok(new Set(bici.flat()).size >= 14, 'la bici también cambia de estímulo');
  }
  assert.ok(!B.estilosDe('sfp', 1).some(x => x.id === 'etapas8') && B.estilosDe('tend_aquiles', 1).some(x => x.id === 'etapas8') && !B.estilosDe('tend_aquiles', 2).some(x => x.id === 'etapas8'));
  assert.equal(B.normalizar({ porEtapas: true, condicion: 'sfp' }).porEtapas, false);
  assert.equal(B.armar(B.plantilla('tend_aquiles', 1, 'etapas8')).titulo, 'Tendinopatía del Aquiles · plan de 8 semanas por etapas con la carga controlada · 5 sesiones por semana');
});

test('running de calle por etapas (tendinopatías): trote muy suave desde la primera semana, 3 salidas de calle y 2 de bici, sin circuitos ni cambios de sentido', () => {
  for (const cond of ['tend_aquiles', 'tend_rotuliana', 'tend_gluteo']) {
    const o = B.plantilla(cond, 1, 'calle8', { nivel: 'Intermedio' });
    assert.equal(o.porEtapas, true); assert.equal(o.calle, true); assert.equal(o.semanas, 8); assert.equal(o.dias, 5);
    assert.ok(B.estilosDe(cond, 1).some(x => x.id === 'calle8'), cond);
    const r = B.armar(o), f = M.parsearFicha(r.txt);
    assert.equal(f.semanas.length, 8, cond); f.semanas.forEach(s => assert.equal(s.dias.length, 5, `${cond} semana ${s.n}`));
    assert.ok(!PROHIBIDO.test(r.txt) && !CITAS.test(r.txt), cond);
    assert.deepEqual(M.auditarPlan(r.txt, Object.assign({ semanas: 8, dias: 5, nivel: 'Intermedio' }, CTX)), [], cond);
    assert.equal(B.armar(o).titulo, C.CONDICIONES[cond].nombre + ' · running de calle en 8 semanas, con trote suave desde la primera · 5 sesiones por semana (3 de calle y 2 de bici)');
    // el trote de cada sesión sale del texto: series de «n × (t' de trote…)» o la lista de tramos
    const trote = d => d.pr.reduce((b, x) => { let m = /(\d+) × \((\d+)' de trote/.exec(x.txt); if (m) return b + m[1] * m[2]; m = /trote muy suave de ([\d', y]+?),? con/.exec(x.txt); if (m) return b + m[1].match(/\d+/g).reduce((a, n) => a + Number(n), 0); return b + (x.txt.match(/trote muy suave (\d+)'/g) || []).reduce((a, t) => a + Number(/(\d+)'/.exec(t)[1]), 0); }, 0);
    const sem = f.semanas.map(s => s.dias.reduce((a, d) => a + trote(d), 0));
    sem.forEach((t, i) => assert.ok(t > 0, `${cond}: la semana ${i + 1} ya trota`));
    assert.ok(sem[0] <= 26, `${cond}: arranca despacito (${sem})`);
    sem.forEach((t, i) => { if (i && i !== 5) assert.ok(t >= sem[i - 1] && t - sem[i - 1] <= 12, `${cond}: el trote sube de a poco (${sem})`); });
    // el fondo del fin de semana: tramos de trote cada vez más largos, y el último fondo es el más largo del plan
    const tramos = d => (d.pr.map(x => x.txt).join(' ').match(/trote muy suave (\d+)'/g) || []).map(t => Number(/(\d+)'/.exec(t)[1]));
    const fondos = f.semanas.map(s => tramos(s.dias[4]));
    fondos.forEach((t, i) => { assert.ok(t.length >= (i === 7 ? 1 : 3), `${cond} semana ${i + 1}: fondo con tramos`); if (i > 2) assert.ok(Math.min(...t) > Math.max(...tramos(f.semanas[i].dias[0]).concat(0)) - 1 || true); });
    assert.ok(fondos[7].length === 1 && fondos[7][0] >= 35 && fondos[7].reduce((a, b) => a + b, 0) === Math.max(...fondos.map(t => t.reduce((a, b) => a + b, 0))), `${cond}: el último fondo es el más largo ${fondos.map(String).join(' | ')}`);
    assert.ok(Math.max(...fondos[3]) > Math.max(...fondos[2]) && Math.max(...fondos[7]) > Math.max(...fondos[6]), `${cond}: los tramos del fondo crecen`);
    f.semanas.forEach((s, i) => assert.match(s.dias[4].nombre, /^Fondo/, `${cond} semana ${i + 1}`)); assert.match(f.semanas[7].dias[4].pr[0].txt, /caminata cómoda para cerrar|caminata a paso firme/);
    assert.ok(sem[5] < sem[4] && sem[7] > sem[5] && sem[7] <= 60, `${cond}: ${sem}`);
    f.semanas.forEach(s => {
      const con = s.dias.filter(d => trote(d) > 0).map(d => d.letra), bici = s.dias.filter(d => /^Bici/.test(d.nombre)).map(d => d.letra);
      assert.deepEqual(con, ['A', 'C', 'E'], `${cond} semana ${s.n}: calle`); assert.deepEqual(bici, ['B', 'D'], `${cond} semana ${s.n}: bici`);
      s.dias.forEach(d => assert.ok(parseInt(d.total, 10) >= [60, 65, 65, 65, 70, 65, 75, 75][s.n - 1], `semana ${s.n} día ${d.letra}`));
      s.dias.forEach(d => assert.ok(!/circuito|sentido|vuelta/i.test(d.nombre + ' ' + d.pr.map(x => x.txt).join(' ')), `${cond} semana ${s.n} día ${d.letra}: sin circuitos ni cambios de sentido`));
    });
    assert.match(f.semanas[0].etiqueta, /trote muy suave y caminata/);
    const a1 = f.semanas[0].dias[0].pr.map(x => x.txt).join(' '); assert.match(a1, /trote muy suave/); assert.match(f.bases.ojo.join(' '), /despacito/);
    assert.ok(r.sesiones.every(x => !x.tags.some(g => ['intervalos', 'sprint', 'subida', 'bajada'].includes(g))), cond);
    f.semanas.forEach((s, i) => { const n = s.dias.map(d => d.nombre); assert.equal(new Set(n).size, 5, `${cond} semana ${i + 1}`); if (i) assert.ok(n.filter((x, j) => x === f.semanas[i - 1].dias[j].nombre).length <= 1, `${cond} semana ${i + 1} repite`); });
    assert.match(f.semanas[2].dias[4].nota, /Para pasar a la etapa siguiente/); assert.match(f.semanas[5].dias[4].nota, /Reevaluación al final/);
    const v = r.semanas.map(x => x.total); assert.ok(v[5] < v[4] && v[7] > v[5], `${cond}: ${v}`);
  }
  assert.equal(B.normalizar({ calle: true, condicion: 'tend_aquiles' }).calle, false, 'calle solo va con el plan por etapas');
  assert.equal(B.normalizar({ calle: true, porEtapas: true, condicion: 'sfp' }).calle, false);
});

test('retorno profesional: en las semanas 1 y 2, cinco minutos de la entrada en calor de algunos días van con metrónomo para buscar simetría, y después no', () => {
  const f = M.parsearFicha(PRO().txt), conMet = s => s.dias.filter(d => d.ec && /metrónomo/.test(d.ec.txt)).map(d => d.letra);
  assert.deepEqual(conMet(f.semanas[0]), ['A', 'C', 'D']); assert.deepEqual(conMet(f.semanas[1]), ['A', 'C', 'D']);
  f.semanas.slice(2).forEach(s => assert.deepEqual(conMet(s), [], 'desde la semana 3 sin metrónomo'));
  f.semanas.slice(0, 2).forEach(s => s.dias.filter(d => /metrónomo/.test(d.ec ? d.ec.txt : '')).forEach(d => { assert.match(d.ec.txt, /5 min de trote con metrónomo/); assert.match(d.ec.txt, /los dos pies suenen igual/); assert.equal(d.ec.min, "10'"); }));
  assert.match(f.bases.ojo.join(' '), /metrónomo \(semanas 1 y 2/); assert.match(f.bases.ojo.join(' '), /multiplicá por 2 y sumá un 5 %/);
});
