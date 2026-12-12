// Motor del generador de planes (07/12/2026): lo que no puede cambiar al traerlo de EntrenadorMOVE.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const M = require('../web/entrenamiento_motor.js');

const CANNED = "# SEMANA 1 | 1 h 40 | reconocer\nDIA | A | 30' | Fraccionado\nEC | 10' | la de siempre\nPR | 15' | 15' de trote suave continuo\nAF | 5' | el de siempre";
const ok = texto => ({ estado: 200, cuerpo: JSON.stringify({ choices: [{ message: { content: texto }, finish_reason: 'stop' }] }) });
const atleta = (o = {}) => Object.assign({ id: 'a1', nombre: 'Fernando', fnac: '1980-05-10', sexo: 'Masculino', peso: '78', altura: '176', dep: 'Running', nivel: 'Intermedio', lesiones: '', obj: '10K', tests: [], metricas: [] }, o);
const params = (o = {}) => Object.assign({ atletaId: 'a1', atleta: atleta(), dep: 'Running', obj: '10K', dias: '4', sem: '8', mon: 'Por km y ritmo (min/km)', fondoDia: 'Domingo', ctx: { lugares: ['Parque o aire libre'], material: ['Sin material'] } }, o);
function hooks(responder) {
  const h = { llamadas: [], avances: [], logo: '', profe: 'Prueba' };
  h.progreso = m => h.avances.push(m);
  h.llamarIA = async (ruta, cuerpo) => { h.llamadas.push({ ruta, cuerpo: JSON.parse(JSON.stringify(cuerpo)) }); return responder ? responder(h.llamadas.length, cuerpo) : ok(CANNED); };
  return h;
}

test('el motor no está atado al navegador: sin pantalla, sin almacenamiento local, sin llamadas directas a internet', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'entrenamiento_motor.js'), 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const prohibido of [/\bdocument\./, /\bwindow\./, /localStorage/, /\bfetch\(/, /getElementById/, /querySelector/, /getGroqKey/, /gsk_/]) assert.ok(!prohibido.test(src), String(prohibido));
});

test('la clave de la IA no pasa por acá: el motor pide por la ruta del servidor y nunca arma un encabezado de autorización', async () => {
  const h = hooks();
  await M.generar('nuevo', params(), h);
  assert.ok(h.llamadas.length >= 1);
  for (const l of h.llamadas) {
    assert.equal(l.ruta, 'chat');
    assert.equal(JSON.stringify(l.cuerpo).includes('Authorization'), false);
    assert.deepEqual(Object.keys(l.cuerpo).sort(), ['max_tokens', 'messages', 'model', 'temperature']);
  }
});

test('un plan corto sale en UNA llamada y uno largo en varias, sin esperas de más', async () => {
  const cuantas = async (sem, dias, nivel) => { const h = hooks(); await M.generar('nuevo', params({ sem, dias, atleta: atleta({ nivel }) }), h); return h.llamadas.length; };
  assert.equal(await cuantas('4', '3', 'Principiante'), 1);
  assert.equal(await cuantas('8', '4', 'Intermedio'), 1);
  assert.ok(await cuantas('12', '6', 'Intermedio') >= 2);
  assert.ok(await cuantas('24', '7', 'Avanzado') >= 3);
});

test('entrada + salida de cada llamada queda debajo de los 8000 tokens por minuto del plan gratuito', async () => {
  const { estTok, GROQ_TPM } = M._afinacion;
  let probadas = 0;
  for (const sem of ['4', '8', '12', '16', '20', '24']) {
    for (const dias of ['2', '3', '4', '5', '6', '7']) {
      for (const [dep, nivel] of [['Running', 'Intermedio'], ['Running', 'Principiante'], ['Ciclismo MTB', 'Avanzado'], ['Triatlón', 'Competitivo']]) {
        const h = hooks();
        await M.generar('nuevo', params({ sem, dias, dep, atleta: atleta({ dep, nivel, ftp: nivel === 'Principiante' ? '' : '250' }) }), h);
        for (const l of h.llamadas) {
          const total = estTok(JSON.stringify(l.cuerpo.messages)) + l.cuerpo.max_tokens;
          assert.ok(total < GROQ_TPM, `${dep} ${nivel} ${sem}x${dias}: ${total} tokens en una sola llamada`);
          probadas++;
        }
      }
    }
  }
  assert.ok(probadas > 144);
});

test('lo que escribe el modelo (o una persona) nunca se ejecuta: el plan y la revisión salen escapados', async () => {
  const malo = "# SEMANA 1 | 1 h | <img src=x onerror=alert(1)>\nDIA | A | 30' | <script>alert(2)</script>\nPR | 15' | trote <b onclick=x>suave</b>";
  const r = await M.generar('nuevo', params({ sem: '4', dias: '3' }), hooks(() => ok(malo)));
  for (const campo of [r.html, r.revision]) {
    // (el <b class="fnom"> es de la propia app; lo que no puede aparecer es lo que vino en el texto)
    assert.equal(/<img|<script|<b onclick/i.test(campo), false, campo.slice(0, 200));
  }
  // y el respaldo en texto libre (cuando el modelo no respeta el formato) también
  const libre = M.mdToHtml('## Plan\n<img src=x onerror=alert(1)>\n- ítem <script>x</script>');
  assert.equal(/<img|<script/i.test(libre), false);
  assert.match(libre, /&lt;img/);
  assert.equal(M.esc('"><svg onload=1>'), '&quot;&gt;&lt;svg onload=1&gt;');
});

test('la cabecera de impresión escapa el nombre, el objetivo y quién imprime', async () => {
  const r = await M.generar('nuevo', params({ sem: '4', dias: '3', obj: '<i>x</i>', atleta: atleta({ nombre: '<b>Ana</b>' }) }), hooks());
  M.usarCabecera('x.png"><script>2</script>', '"><script>1</script>');
  const cab = M.cabeceraImpresion(r.a, r.dep, r.obj);
  assert.equal(/<script|<b>Ana|<i>x/.test(cab), false);
  assert.match(cab, /&lt;b&gt;Ana/);
  M.usarCabecera('', '');
});

test('el plan se devuelve en formato ficha y corregido, con el aviso de revisión', async () => {
  const r = await M.generar('nuevo', params({ sem: '4', dias: '3' }), hooks(() => ok(CANNED + '\nPR | 5\' | high-cadence suave')));
  assert.equal(r.parcial, false);
  assert.ok(r.semanas >= 1);
  assert.match(r.html, /class="ent-ficha"/);
  assert.equal(/high-cadence/i.test(r.txt), false);   // los anglicismos se traducen en código
  assert.equal(typeof r.revision, 'string');
});

test('ante un 429 espera lo que dice el propio error y reintenta; si no se libera, devuelve un error claro', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const limite = { estado: 429, cuerpo: JSON.stringify({ error: { message: 'Rate limit reached on tokens per minute (TPM): Limit 8000, Used 5981, Requested 2600. Please try again in 6s.' } }) };
  const h1 = hooks(n => (n === 1 ? limite : ok(CANNED)));
  const p = M.generar('nuevo', params({ sem: '4', dias: '3' }), h1);
  for (let i = 0; i < 20; i++) { t.mock.timers.tick(1000); await new Promise(r => setImmediate(r)); }
  const r = await p;
  assert.equal(h1.llamadas.length, 2);
  assert.ok(h1.avances.some(m => /usaste 5981 de 8000/.test(m)), 'muestra el estado real que informó Groq');
  // siempre 429: corta por tope y le devuelve el control a la persona
  const h2 = hooks(() => limite);
  const q = M.generar('nuevo', params({ sem: '4', dias: '3' }), h2);
  q.catch(() => {});
  for (let i = 0; i < 400; i++) { t.mock.timers.tick(1000); await new Promise(r => setImmediate(r)); }
  await assert.rejects(q, e => e.status === 429 && /todo el equipo/.test(e.message));
  assert.ok(h2.llamadas.length <= 5);
  assert.ok(r.txt);
});

test('si la IA se corta a mitad de camino, el plan parcial no se tira', async () => {
  const sem = n => `# SEMANA ${n} | 1 h | x\nDIA | A | 30' | Fraccionado\nPR | 15' | trote suave\n`;
  const h = hooks(n => (n === 1 ? ok(sem(1) + sem(2) + sem(3) + sem(4)) : { estado: 500, cuerpo: '{}' }));
  const r = await M.generar('nuevo', params({ sem: '24', dias: '7' }), h);
  assert.equal(r.parcial, true);
  assert.ok(r.semanas >= 1 && r.semanas < 24);
  assert.ok(r.error && r.error.status === 500);
  assert.match(r.html, /class="ent-ficha"/);
});

test('clave inválida y modelo dado de baja se distinguen por el estado, para que la pantalla decida qué hacer', async () => {
  await assert.rejects(M.generar('nuevo', params({ sem: '4', dias: '3' }), hooks(() => ({ estado: 401, cuerpo: '{}' }))), e => e.status === 401 && /clave de la IA del club/.test(e.message));
  await assert.rejects(M.generar('nuevo', params({ sem: '4', dias: '3' }), hooks(() => ({ estado: 404, cuerpo: '{}' }))), e => e.status === 404 && /ya no está disponible/.test(e.message));
});

test('los otros modos: evolucionar pide un plan anterior; lesión y cambio de objetivo arman su pedido', async () => {
  await assert.rejects(M.generar('evolucionar', params({ planActual: '' }), hooks()), e => e.aviso === true);
  const h = hooks();
  await M.generar('evolucionar', params({ planActual: 'SEMANA 1\n'.repeat(50) }), h);
  assert.match(h.llamadas[0].cuerpo.messages[1].content, /\[ACTUALIZAR/);
  const l = hooks();
  await M.generar('lesion', params({ planActual: 'x'.repeat(100), lesion: { detalle: 'tendón de Aquiles', nivel: '4-6' } }), l);
  assert.match(l.llamadas[0].cuerpo.messages[1].content, /tendón de Aquiles \| Nivel: 4-6\/10/);
  const c = hooks();
  await M.generar('cambio', params(), c);
  assert.match(c.llamadas[0].cuerpo.messages[1].content, /Rediseñá/);
  assert.equal(/Redesenh/.test(JSON.stringify(c.llamadas)), false);
});

test('principiante no recibe jerga de potencia, y sin datos de VAM o FTP la IA trabaja con esfuerzo percibido', async () => {
  const h = hooks();
  await M.generar('nuevo', params({ sem: '4', dias: '3', atleta: atleta({ nivel: 'Principiante' }) }), h);
  const usuario = h.llamadas[0].cuerpo.messages[1].content;
  assert.doesNotMatch(usuario, /FTP: ND|VAM: ND/);
  assert.match(usuario, /SIN datos de VAM\/FTP/);
});

// ---------- Arreglos del 08/12/2026, vistos en una generación real ----------

test('si Groq rechaza un pedido por pasarse del minuto (413), aprende cuánto pesa de verdad, achica la salida y reintenta', async () => {
  M._afinacion.reiniciarCalibracion();
  const REAL = 2.7;   // letras por token de un modelo más "pesado" que el 3,4 que se supone (en la realidad: Limit 8000, Requested 8708)
  const rechazos = [];
  const simular = h => (n, cuerpo) => {
    const letras = cuerpo.messages.reduce((a, m) => a + m.content.length + 4, 0);
    const pedido = Math.ceil(letras / REAL) + cuerpo.max_tokens;
    if (pedido > 8000) {
      rechazos.push(pedido);
      return { estado: 413, cuerpo: JSON.stringify({ error: { message: 'Request too large for model `x` in organization `y` service tier `on_demand` on tokens per minute (TPM): Limit 8000, Requested ' + pedido + ', please reduce your message size and try again.' } }) };
    }
    return ok(CANNED);
  };
  const h1 = hooks();
  h1.llamarIA = async (ruta, cuerpo) => { h1.llamadas.push({ ruta, cuerpo }); return simular(h1)(h1.llamadas.length, cuerpo); };
  const r = await M.generar('nuevo', params({ sem: '8', dias: '5' }), h1);
  assert.ok(r.txt && !r.parcial, 'el plan sale igual');
  assert.ok(rechazos.length >= 1, 'el primer pedido se pasaba del límite');
  assert.ok(rechazos.length <= 2, 'pero no se queda reintentando: ' + rechazos.length);
  const aprendido = M._afinacion.calibracion();
  assert.ok(aprendido < 3.0 && aprendido > 2.4, 'aprendió el peso real: ' + aprendido);
  // y la siguiente generación ya no recibe ningún rechazo
  const antes = rechazos.length;
  const h2 = hooks();
  h2.llamarIA = async (ruta, cuerpo) => { h2.llamadas.push({ ruta, cuerpo }); return simular(h2)(h2.llamadas.length, cuerpo); };
  await M.generar('nuevo', params({ sem: '12', dias: '6' }), h2);
  assert.equal(rechazos.length, antes);
  M._afinacion.reiniciarCalibracion();
});

test('si ni achicando la salida entra, el error es claro y no se reintenta sin fin', async () => {
  M._afinacion.reiniciarCalibracion();
  let pedidos = 0;
  const h = hooks();
  h.llamarIA = async () => { pedidos++; return { estado: 413, cuerpo: JSON.stringify({ error: { message: 'Request too large ... on tokens per minute (TPM): Limit 8000, Requested 12000, please reduce your message size' } }) }; };
  await assert.rejects(M.generar('nuevo', params({ sem: '4', dias: '3' }), h), e => e.status === 413 && /demasiado largo/.test(e.message));
  assert.ok(pedidos <= 3, 'pedidos: ' + pedidos);
  M._afinacion.reiniciarCalibracion();
});

test('el formato que se le manda a la IA ya no tiene marcadores para copiar, y si igual los copia no se dibujan y se avisa', async () => {
  const h = hooks();
  await M.generar('nuevo', params({ sem: '4', dias: '3' }), h);
  const sistema = h.llamadas[0].cuerpo.messages[0].content;
  assert.doesNotMatch(sistema, /EC \| paso/);
  assert.doesNotMatch(sistema, /OJO \| cuidado/);
  assert.match(sistema, /EC \| 8' de trote o caminata suave/);
  const copiado = '# BASES\nEC | paso | paso | paso\nAF | paso | paso\nOJO | cuidado | cuidado\n\n' + CANNED;
  const r = await M.generar('nuevo', params({ sem: '4', dias: '3' }), hooks(() => ok(copiado)));
  assert.doesNotMatch(r.html, /<li>paso<\/li>/);
  assert.doesNotMatch(r.html, /<li>cuidado<\/li>/);
  assert.match(r.revision, /bases \(entrada en calor, vuelta a la calma y cuidados\) salieron sin completar/);
  // las bases bien escritas siguen dibujándose y no avisan
  const bien = "# BASES\nEC | 8' de trote suave | movilidad de cadera\nAF | 5' caminando\nOJO | si algo duele, se corta ahí\n\n" + CANNED;
  const r2 = await M.generar('nuevo', params({ sem: '4', dias: '3' }), hooks(() => ok(bien)));
  assert.match(r2.html, /movilidad de cadera/);
  assert.doesNotMatch(r2.revision, /salieron sin completar/);
});

// ---- Varias actividades, meta de pasos y composición corporal (08/12/2026) ----
const promptDe = async o => { const h = hooks(); await M.generar('nuevo', params(Object.assign({ sem: '4', dias: '3' }, o)), h); return h.llamadas[0].cuerpo.messages[0].content; };

test('un solo deporte sumado sigue saliendo como siempre: el plan combinado de dos deportes no cambió', async () => {
  const p = await promptDe({ dep2: 'Ciclismo MTB' });
  assert.ok(p.includes('🔀 PLAN COMBINADO: Running (principal) + Ciclismo MTB (secundario)'));
  assert.ok(p.includes('Este atleta hace los dos. Armá UN plan solo que los integre'));
  assert.ok(p.includes('Los partidos y entrenamientos de Ciclismo MTB SON carga de entrenamiento'));
  assert.ok(!p.includes('Esta persona hace las'));
});

test('caminata + bici + trote suave: un solo plan con las tres, cada sesión dice cuál es y el trote entra de a poco', async () => {
  const p = await promptDe({ dep: 'Caminata / Trekking', otras: ['Bici', 'Trote suave'] });
  assert.ok(p.includes('🔀 PLAN COMBINADO: Caminata / Trekking + Bici + Trote suave'));
  assert.ok(p.includes('Esta persona hace las 3 actividades'));
  assert.ok(/el nombre de la sesión la lleva/.test(p));
  assert.ok(/nunca dos días seguidos/.test(p));
  assert.ok(!p.includes('Este atleta hace los dos'));
});

test('el segundo deporte y las actividades tildadas se suman, sin repetidas ni la que ya es la principal', async () => {
  const p = await promptDe({ dep: 'Running', dep2: 'Natación', otras: ['Natación', 'Bici', 'Bici'] });
  assert.ok(p.includes('PLAN COMBINADO: Running + Natación + Bici\n'));
  const q = await promptDe({ dep: 'Caminata / Trekking', otras: ['Caminata'] });
  assert.ok(!q.includes('PLAN COMBINADO'), '«Caminata» ya está en la principal');
  const r = await promptDe({ dep: 'Running', otras: ['Running'] });
  assert.ok(!r.includes('PLAN COMBINADO'));
});

test('la meta de pasos entra al plan solo si es razonable', async () => {
  const p = await promptDe({ pasos: '8000' });
  assert.ok(p.includes('META DE PASOS DIARIOS: 8000'));
  assert.ok(/primer ítem de OJO/.test(p));
  for (const malo of ['', '0', '5', '99999', 'abc', undefined]) assert.ok(!(await promptDe({ pasos: malo })).includes('PASOS DIARIOS'), String(malo));
});

test('sin las opciones nuevas el prompt no menciona combinaciones ni pasos', async () => {
  const p = await promptDe({});
  assert.ok(!/PLAN COMBINADO|PASOS DIARIOS|Esta persona hace/.test(p));
  const q = await promptDe({ otras: [], pasos: '' });
  assert.equal(q, p);
});

test('los pasos y las actividades también viajan en los tramos siguientes de un plan largo (el contexto de la primera llamada no se pierde)', async () => {
  const h = hooks();
  await M.generar('nuevo', params({ sem: '12', dias: '6', dep: 'Caminata / Trekking', otras: ['Bici', 'Trote suave'], pasos: '7000' }), h);
  assert.ok(h.llamadas.length >= 2);
  for (const l of h.llamadas) { const sys = l.cuerpo.messages[0].content; assert.ok(/PLAN COMBINADO: Caminata \/ Trekking \+ Bici \+ Trote suave/.test(sys) && /7000/.test(sys)); }
});

// ---- Editar el plan en pantalla y volver a guardarlo (08/12/2026) ----
test('una ficha pasa a texto y vuelve igual: nada se pierde al editar (biblioteca, plan combinado y plan dinámico)', () => {
  const B = require('../web/entrenamiento_biblioteca.js');
  const P = require('../web/entrenamiento_plantillas.js');
  const D = require('../web/planificacion_2022.js');
  const textos = [];
  for (const deporte of B.DEPORTES) for (const nivel of B.NIVELES) textos.push(B.armar({ deporte, nivel, dias: 5, semanas: 6, pasos: 8000, pasosCam: true, agenda: ['Natación', '', 'Día de pasos', 'Running', ''] }).txt);
  for (const [condicion, etapa] of [['lca', 3], ['sfp', 2], ['lumbalgia', 1]]) textos.push(B.armar({ deporte: 'Running', nivel: 'Intermedio', dias: 4, semanas: 4, condicion, etapa }).txt);
  textos.push(P.armarMix({ nivel: 'Intermedio', semanas: 8, dias: 5, pasos: 8500 }).txt);
  for (const dosis of ['A', 'B', 'C']) textos.push(P.armarClub(D, { dosis, semanas: 22 }).txt);
  textos.push(CANNED);
  for (const t of textos) {
    const a = M.parsearFicha(t), b = M.parsearFicha(M.fichaATexto(a));
    assert.ok(a && b);
    assert.deepEqual(b, a);
  }
});

test('al editar se recalculan los totales: un día suma su entrada en calor, su parte principal y su vuelta a la calma, y la semana suma los días', () => {
  const f = M.parsearFicha("# SEMANA 1 | 9 h | x\nDIA | A | 99' | Caminata\nEC | 5 | suave\nPR | 20 | firme\nPR | 10' | tramos\nAF | 5' | estirar\nDIA | B | 1' | Bici\nPR | 55 | rodaje\nAF | 5 | soltar");
  M.recalcularFicha(f);
  const d = f.semanas[0].dias;
  assert.equal(d[0].total, "40'"); assert.equal(d[1].total, "60'");
  assert.equal(f.semanas[0].total, '1 h 40');
  assert.deepEqual(d[0].ec, { min: "5'", txt: 'suave' });                 // «5» pasa a «5'»
  f.semanas[0].dias[0].pr[0].min = '50';
  M.recalcularFicha(f);
  assert.equal(f.semanas[0].dias[0].total, "70'"); assert.equal(f.semanas[0].total, '2 h 10');
});

test('los planes escritos en kilómetros se dejan como están al recalcular, y el «|» que se escribe adentro de un texto no rompe la ficha', () => {
  const f = M.parsearFicha("# SEMANA 1 | 38 km | arrancamos\nDIA | A | 8 km | Fraccionado\nEC | | 2 km suave\nPR | | 6 x 500 m\nAF | | 1 km");
  M.recalcularFicha(f);
  assert.equal(f.semanas[0].total, '38 km'); assert.equal(f.semanas[0].dias[0].total, '8 km');
  f.semanas[0].dias[0].nombre = 'Series | pasadas'; f.semanas[0].dias[0].pr[0].txt = '6 x 500 m | pausa 1\'';
  const g = M.parsearFicha(M.fichaATexto(f));
  assert.equal(g.semanas[0].dias[0].nombre, 'Series / pasadas');
  assert.equal(g.semanas[0].dias[0].pr[0].txt, "6 x 500 m / pausa 1'");
  assert.equal(g.semanas[0].dias.length, 1);
});

test('un plan editado se ve igual que uno recién armado: se dibuja con renderFicha y sigue pasando la revisión de sumas', () => {
  const B = require('../web/entrenamiento_biblioteca.js');
  const f = M.parsearFicha(B.armar({ deporte: 'Running', nivel: 'Intermedio', dias: 4, semanas: 4 }).txt);
  f.semanas[1].dias[0].pr[0].min = '30'; f.semanas[1].dias[0].pr[0].txt = 'trote suave y parejo, editado por el profe';
  f.semanas[2].dias.splice(1, 1);   // se quita un día
  M.recalcularFicha(f);
  const txt = M.fichaATexto(f);
  assert.deepEqual(M.auditarPlan(txt, { semanas: 4, dias: 4, nivel: 'Intermedio' }), []);
  assert.match(M.renderFicha(M.parsearFicha(txt)), /editado por el profe/);
  assert.equal(M.parsearFicha(txt).semanas[2].dias.length, 3);
});

test('el ejemplo del prompt no le enseña a la IA a proponer alternativas por lluvia: la alternativa es para el día en que el cuerpo no da', async () => {
  const p = await promptDe({});
  assert.ok(!/si llovi[oó]|si llueve/i.test(p));
  assert.ok(/ALT \| si el cuerpo no da/.test(p));
});

// ---- Cómo se cuenta el esfuerzo, también para la IA (08/12/2026) ----
const BIB = require('../web/entrenamiento_biblioteca.js');
const esf = (medida, fcMax) => ({ medida, niveles: BIB.escalaEsfuerzo(medida, fcMax).map(x => [x.nombre, x.texto]), monitoreo: medida === 'fc' ? 'esfuerzo percibido de 0 a 10, prueba del habla y pulsaciones' : 'esfuerzo percibido de 0 a 10 y prueba del habla' });

test('la IA recibe las cuatro referencias de esfuerzo ya calculadas, con las pulsaciones de la persona, y el monitoreo cambia', async () => {
  const p = await promptDe({ esfuerzo: esf('fc', 180) });
  assert.ok(p.includes('📏 CÓMO SE CUENTA EL ESFUERZO'));
  assert.ok(p.includes('- suave: (podés hablar de corrido · esfuerzo 2 a 3 de 10 · de 108 a 126 pulsaciones)'));
  assert.ok(p.includes('- sostenido: (hablás entrecortado, en frases cortas · esfuerzo 5 a 6 de 10 · de 126 a 144 pulsaciones)'));
  assert.ok(p.includes('- fuerte: (solo podés decir palabras sueltas · esfuerzo 7 a 8 de 10 · de 144 a 162 pulsaciones)'));
  assert.ok(p.includes('- muy fuerte: (no podés hablar · esfuerzo 9 a 10 de 10 · de 162 a 180 pulsaciones)'));
  assert.ok(/se copian/.test(p) && /5 x 3' sostenido \(hablás entrecortado/.test(p));
  const h = hooks(); await M.generar('nuevo', params({ sem: '4', dias: '3', mon: 'Potencia y TSS (ciclismo)', esfuerzo: esf('rpe') }), h);
  const user = h.llamadas[0].cuerpo.messages.map(m => m.content).join('\n');
  assert.ok(/Monitoreo: esfuerzo percibido de 0 a 10 y prueba del habla/.test(user) && !/Potencia y TSS/.test(user), 'el esfuerzo elegido reemplaza al monitoreo viejo');
  assert.ok(!/pulsaciones/.test(await promptDe({ esfuerzo: esf('rpe') })));
});

test('sin pedir otra forma de contar el esfuerzo el pedido a la IA es el de siempre', async () => {
  const base = await promptDe({});
  assert.equal(await promptDe({ esfuerzo: null }), base);
  assert.equal(await promptDe({ esfuerzo: esf('habla') }).then(x => x.includes('CÓMO SE CUENTA EL ESFUERZO')), true, 'el habla sola con niveles también se explica si se manda');
  assert.ok(!base.includes('CÓMO SE CUENTA EL ESFUERZO'));
  assert.equal(await promptDe({ esfuerzo: { niveles: [] } }), base);
  assert.equal(await promptDe({ esfuerzo: 'x' }), base);
});

test('en un plan largo las referencias viajan en todos los tramos y la entrada más la salida sigue debajo del límite', async () => {
  const h = hooks();
  await M.generar('nuevo', params({ sem: '12', dias: '6', dep: 'Ciclismo de Ruta', esfuerzo: esf('fc', 175) }), h);
  assert.ok(h.llamadas.length >= 2);
  for (const l of h.llamadas) {
    const sys = l.cuerpo.messages[0].content;
    assert.ok(sys.includes('(podés hablar de corrido · esfuerzo 2 a 3 de 10 · de 105 a 123 pulsaciones)'), 'las pulsaciones viajan en cada tramo');
    const entrada = M._afinacion.estTok(l.cuerpo.messages.map(m => m.content).join(''));
    assert.ok(entrada + l.cuerpo.max_tokens <= M._afinacion.MARGEN_TPM, `${entrada} + ${l.cuerpo.max_tokens}`);
  }
});

test('el plan que escribe la IA se revisa: si se pidió contar el esfuerzo y casi no lo hace, o faltan las pulsaciones, se avisa', async () => {
  const sin = await M.generar('nuevo', params({ sem: '4', dias: '3', esfuerzo: esf('fc', 180) }), hooks());
  assert.match(sin.revision, /contar el esfuerzo de 0 a 10 y el plan lo hace pocas veces/);
  assert.match(sin.revision, /pulsaciones y el plan no las nombra/);
  const con = Array.from({ length: 4 }, (_, i) => `# SEMANA ${i + 1} | 1 h | x\nDIA | A | 30' | Rodaje\nEC | 5' | suave\nPR | 20' | rodaje (hablás entrecortado, en frases cortas · esfuerzo 5 a 6 de 10 · de 126 a 144 pulsaciones)\nAF | 5' | suave`).join('\n');
  const bien = await M.generar('nuevo', params({ sem: '4', dias: '3', esfuerzo: esf('fc', 180) }), hooks(() => ok(con)));
  assert.doesNotMatch(bien.revision, /esfuerzo|pulsaciones y el plan/);
  const nada = await M.generar('nuevo', params({ sem: '4', dias: '3' }), hooks());
  assert.doesNotMatch(nada.revision, /contar el esfuerzo/, 'sin pedirlo no se revisa');
  assert.deepEqual(M.auditarPlan(con, { semanas: 4, dias: 3, nivel: 'Intermedio', medida: 'rpe' }).filter(x => /esfuerzo/.test(x)), []);
});

test('una consulta corta a la IA (elegir un plan de la biblioteca) es una sola llamada, devuelve el texto y traduce los errores', async () => {
  const B = require('../web/entrenamiento_biblioteca.js');
  const h = hooks((n, cuerpo) => ok('{"condicion":"menisco","etapa":1,"deporte":"Fútbol / Rugby","sesiones":[["fut-trote"]],"motivo":"x"}'));
  const mensajes = B.mensajesSeleccion({ texto: 'operado de menisco', deporte: 'Rugby', nivel: 'Intermedio' });
  const txt = await M.consultarIA(h, mensajes, 600);
  assert.equal(h.llamadas.length, 1, 'una sola llamada');
  assert.equal(h.llamadas[0].ruta, 'chat');
  assert.equal(h.llamadas[0].cuerpo.messages.length, 2);
  assert.ok(h.llamadas[0].cuerpo.max_tokens <= 600, 'la respuesta es corta');
  assert.equal(JSON.stringify(h.llamadas[0].cuerpo).includes('Authorization'), false);
  assert.ok(B.interpretarSeleccion(txt, { texto: 'operado de menisco' }));
  const h2 = hooks(() => ({ estado: 401, cuerpo: JSON.stringify({ error: { message: 'Invalid API Key' } }) }));
  await assert.rejects(() => M.consultarIA(h2, mensajes), e => e.status === 401 && /clave/i.test(e.message));
  assert.equal(h2.llamadas.length, 1, 'un error de clave no se reintenta');
});

// ---------- Solo la parte al aire libre, y la caminata es caminata (10/12/2026) ----------
const GIM_PROMPT = /sentadill|estocad|zona media|pliometr|fuerza 2×|FUERZA — fases|core →|lunges|Fuerza funcional|circuito de fuerza|en fuerza\)/i;
const PLAN_GIM = "# BASES\nEC | 8' de caminata lenta | movilidad de cadera\nAF | 5' caminando | estirar suave\nOJO | si algo molesta, se corta\n\n"
  + "# SEMANA 1 | 2 h 20 | arrancamos\nDIA | A | 45' | Caminata fácil\nEC | 8' | la de siempre\nPR | 32' | caminata continua a paso cómodo\nAF | 5' | el de siempre\n"
  + "DIA | B | 40' | Técnica y fuerza ligera\nEC | 8' | movilidad de cadera y tobillo\nPR | 27' | circuito sin material: 2 min sentadillas, 2 min estocadas alternas, 2 min apoyos en banco, repetir 3 veces\nNOTA | ritmo controlado\nAF | 5' | el de siempre\n"
  + "DIA | C | 45' | Cuestas suaves\nEC | 8' | 3 min de trotes suaves en plano para preparar la subida\nPR | 32' | 6 subidas de 30 s en cuesta, bajada trotando suave como pausa\nALT | si la rodilla molesta, 4 subidas y bajar caminando en vez de trotar\nAF | 5' | el de siempre\n";

test('el generador con IA no recibe nada de fuerza ni de gimnasio, y se le dice que el plan es solo la parte al aire libre', async () => {
  const sistemas = [];
  for (const dep of ['Running', 'Trail Running', 'Ciclismo de Ruta', 'Ciclismo MTB', 'Natación', 'Caminata / Trekking', 'Triatlón', 'Fútbol', 'Rugby']) for (const nivel of ['Principiante', 'Avanzado']) for (const ctx of [{ lugares: ['Parque o aire libre'], material: ['Sin material'] }, { lugares: ['Gimnasio'], material: ['Mancuernas o pesas'] }]) {
    const h = hooks();
    await M.generar('nuevo', params({ dep, ctx, sem: '4', dias: '3', atleta: atleta({ dep, nivel }) }), h);
    const s = h.llamadas[0].cuerpo.messages[0].content;
    assert.match(s, /ALCANCE DEL PLAN: es solo la parte aeróbica al aire libre/, dep);
    assert.match(s, /ningún ejercicio de gimnasio ni de fuerza/);
    assert.doesNotMatch(s, GIM_PROMPT, `${dep} ${nivel}: el prompt enseña fuerza`);
    sistemas.push(s);
  }
  assert.equal(sistemas.length, 36);
});

test('con caminata como actividad principal el plan es de caminata: pasos, ritmo y pendiente, sin biblioteca de running ni trote', async () => {
  const h = hooks();
  await M.generar('nuevo', params({ dep: 'Caminata / Trekking', sem: '4', dias: '3', atleta: atleta({ dep: 'Caminata / Trekking', nivel: 'Intermedio' }) }), h);
  const s = h.llamadas[0].cuerpo.messages[0].content;
  assert.match(s, /ACTIVIDAD PRINCIPAL: CAMINATA/);
  assert.match(s, /ninguna sesión lleva trote, carrera ni «caminata y trote»/);
  assert.match(s, /BIBLIOTECA CAMINATA Y TREKKING/);
  assert.doesNotMatch(s, /Daniels|Pfitzinger|MARATÓN|BIBLIOTECA RUNNING|1-2 km de trote/);
  assert.match(s, /pasos por minuto/);
  // si el profe suma trote, se puede alternar
  const h2 = hooks();
  await M.generar('nuevo', params({ dep: 'Caminata / Trekking', dep2: 'Running', sem: '4', dias: '3' }), h2);
  assert.match(h2.llamadas[0].cuerpo.messages[0].content, /el profe pidió sumar trote/);
  const h3 = hooks();
  await M.generar('nuevo', params({ dep: 'Caminata / Trekking', otras: ['Trote suave'], sem: '4', dias: '3' }), h3);
  assert.match(h3.llamadas[0].cuerpo.messages[0].content, /el profe pidió sumar trote/);
  // un plan de running sigue igual: no recibe nada de caminata
  const h4 = hooks();
  await M.generar('nuevo', params({ dep: 'Running', sem: '4', dias: '3' }), h4);
  assert.doesNotMatch(h4.llamadas[0].cuerpo.messages[0].content, /ACTIVIDAD PRINCIPAL: CAMINATA|BIBLIOTECA CAMINATA/);
});

test('si la IA escribe ejercicios de gimnasio, la sesión se reemplaza por una de la actividad con los mismos minutos, y el profe lo ve', async () => {
  const h = hooks(() => ok(PLAN_GIM));
  const r = await M.generar('nuevo', params({ dep: 'Caminata / Trekking', sem: '1', dias: '3', atleta: atleta({ dep: 'Caminata / Trekking' }) }), h);
  assert.doesNotMatch(r.txt, M.GIMNASIO);
  const f = M.parsearFicha(r.txt), b = f.semanas[0].dias[1];
  assert.equal(b.nombre, 'Caminata a paso firme');
  assert.equal(b.pr.length, 1);
  assert.equal(b.pr[0].min, "27'", 'conserva los minutos');
  assert.equal(b.total, "40'");
  assert.equal(f.semanas[0].dias[0].nombre, 'Caminata fácil', 'lo que estaba bien no se toca');
  assert.match(r.revision, /Se reemplazaron 1 sesión o parte que traía ejercicios de gimnasio o de fuerza/);
  assert.deepEqual(M.auditarPlan(r.txt, { semanas: 1, dias: 3, nivel: 'Intermedio' }).filter(x => /gimnasio|fuerza/.test(x)), []);
});

test('un plan de caminata no trae trote ni carrera, salvo que el profe lo haya sumado', async () => {
  const sin = hooks(() => ok(PLAN_GIM));
  const r = await M.generar('nuevo', params({ dep: 'Caminata / Trekking', sem: '1', dias: '3', atleta: atleta({ dep: 'Caminata / Trekking' }) }), sin);
  assert.doesNotMatch(r.txt, /trot|corr(er|iendo)/i);
  assert.match(r.txt, /caminata suave en plano para preparar la subida/);
  assert.match(r.txt, /bajada caminando suave como pausa/);
  assert.match(r.txt, /4 subidas y bajar caminando\n/, 'queda coherente con lo que había');
  assert.match(r.revision, /se pasó a caminata/);
  const con = hooks(() => ok(PLAN_GIM));
  const r2 = await M.generar('nuevo', params({ dep: 'Caminata / Trekking', dep2: 'Running', sem: '1', dias: '3', atleta: atleta({ dep: 'Caminata / Trekking' }) }), con);
  assert.match(r2.txt, /trotes suaves en plano/, 'con trote pedido no se toca');
  assert.doesNotMatch(r2.revision, /se pasó a caminata/);
});

test('la revisión de gimnasio no toca un plan limpio, respeta cada deporte y también avisa si algo se le escapa', () => {
  const limpio = "# BASES\nEC | a | b\nAF | c\nOJO | la fuerza y los ejercicios de rehabilitación van por tu plan de kinesiología\n\n# SEMANA 1 | 1 h | x\nDIA | A | 30' | Rodaje\nEC | 8' | e\nPR | 17' | pedaleo cómodo\nAF | 5' | f";
  const o = M.soloOutdoor(limpio, { dep: 'Ciclismo de Ruta' });
  assert.deepEqual([o.texto === limpio, o.gimnasio, o.trote], [true, 0, 0]);
  assert.deepEqual(M.auditarPlan(limpio, { semanas: 1, dias: 1 }).filter(x => /gimnasio|fuerza/.test(x)), [], 'el renglón de cuidados puede decir que la fuerza va por otro plan');
  const sucio = limpio.replace('pedaleo cómodo', 'sentadillas con peso');
  const casos = { 'Ciclismo de Ruta': /Rodaje suave/, 'Natación': /Nado continuo suave/, 'Running': /Trote suave continuo/, 'Fútbol': /Trote suave continuo/, 'Caminata / Trekking': /Caminata a paso firme/ };
  for (const [dep, nombre] of Object.entries(casos)) assert.match(M.soloOutdoor(sucio, { dep }).texto, nombre, dep);
  assert.match(M.auditarPlan(sucio, { semanas: 1, dias: 1 }).join(' '), /ejercicio de gimnasio o de fuerza/);
  for (const palabra of ['sentadillas', 'estocadas', 'peso muerto', 'press banca', 'mancuernas', 'zona media', 'pliometría', 'circuito de fuerza', 'fuerza ligera', 'burpees', 'planchas', 'apoyos en banco']) assert.match(palabra, M.GIMNASIO, palabra);
  for (const bien of ['marcha activa: braceo y zancada', 'subidas fuertes', 'ritmo con fuerza en el último tramo', 'plancha de hielo', 'puente colgante', 'caminata por la costanera']) assert.doesNotMatch(bien, M.GIMNASIO, bien);
});

// ---------- Una lesión registrada manda, y los deportes de campo salen en formato ficha (11/12/2026) ----------
test('si la ficha tiene una lesión o una cirugía, el pedido a la IA se lo dice y le pone el cuidado por encima del objetivo; sin lesión no agrega nada', async () => {
  for (const dep of ['Running', 'Caminata / Trekking', 'Handball', 'Fútbol', 'Ciclismo MTB']) {
    const con = hooks();
    await M.generar('nuevo', params({ dep, sem: '4', dias: '3', atleta: atleta({ dep, lesiones: 'Reconstrucción de LCA rodilla derecha hace 2 meses' }) }), con);
    const s = con.llamadas[0].cuerpo.messages[0].content;
    assert.match(s, /LESIONES REGISTRADAS EN LA FICHA: «Reconstrucción de LCA rodilla derecha hace 2 meses»/, dep);
    assert.match(s, /manda sobre el objetivo y sobre el deporte/);
    assert.match(s, /sesiones son de caminata y pedaleo suave/);
    for (const nada of ['', 'ninguna', 'Ninguno', 'no', '—']) {
      const sin = hooks();
      await M.generar('nuevo', params({ dep, sem: '4', dias: '3', atleta: atleta({ dep, lesiones: nada }) }), sin);
      assert.doesNotMatch(sin.llamadas[0].cuerpo.messages[0].content, /LESIONES REGISTRADAS/, `${dep} «${nada}»`);
    }
  }
});

test('los deportes de campo piden y reciben el formato de ficha: nada de markdown, de «Foco», de fuerza ni de cierres sueltos', async () => {
  for (const dep of ['Fútbol', 'Handball', 'Rugby', 'Hockey', 'Squash']) {
    const h = hooks();
    await M.generar('nuevo', params({ dep, sem: '4', dias: '3', atleta: atleta({ dep }) }), h);
    const sis = h.llamadas[0].cuerpo.messages[0].content, usr = h.llamadas[0].cuerpo.messages[1].content;
    assert.match(usr, /# SEMANA 1/, dep);
    assert.match(usr, /No escribas nada después de la última semana/);
    assert.doesNotMatch(usr, /## SEMANA|\*\*Foco|\*\*Objetivo|DISTRIBUCIÓN ENERGÉTICA|PROGRESIÓN ACWR|Zonas Personalizadas/, `${dep}: el pedido pide markdown`);
    assert.doesNotMatch(sis, /\*\*Carga:\*\*|\*\*Entrada en calor|\*\*Parte principal|\*\*Vuelta a la calma|Fuerza funcional|Pliometría/, `${dep}: el prompt enseña el formato viejo`);
    assert.match(sis, /FORMATO DE SALIDA/);
  }
  // los demás deportes tampoco piden el formato viejo
  for (const dep of ['Running', 'Ciclismo de Ruta', 'Natación', 'Caminata / Trekking']) {
    const h = hooks();
    await M.generar('nuevo', params({ dep, sem: '4', dias: '3', atleta: atleta({ dep }) }), h);
    const sis = h.llamadas[0].cuerpo.messages[0].content, usr = h.llamadas[0].cuerpo.messages[1].content;
    assert.doesNotMatch(usr, /## SEMANA|Zonas Personalizadas|Progresión de Cargas|Formato texto por sesión/, dep);
    assert.doesNotMatch(sis, /\*\*Carga:\*\*|\*\*Entrada en calor|\*\*Parte principal/, dep);
  }
});

// ---------- El plan siempre se dibuja con el mismo diseño, venga como venga de la IA (12/12/2026) ----------
const PLAN_MD = "SEMANA 1 — Control\nObjetivo: medir la respuesta del cuerpo.\nFoco: SIT – Recuperación – HIIT\n\nDÍA A — SIT\nEntrada en calor: 15 min de activación preventiva – movilidad de cadera, isquios y tobillo,## SEMANA 1 — Control\nObjetivo: medir la respuesta del cuerpo.\n\n"
  + "DÍA A — SIT\nEntrada en calor: 15 min de activación preventiva – movilidad de cadera, isquios y tobillo.\nParte principal: 6 × 30 m pique máximo, RPE 9/10, pausa completa 2 min entre repeticiones.\nVuelta a la calma: 5 min de trote muy suave + estiramientos.\nCarga: 40 min | RPE 7/10\n\n"
  + "DÍA B — Recuperación\n**Entrada en calor:** 10 min caminata\n**Parte principal:** 20 min de trote suave\n**Vuelta a la calma:** 5 min\n**Carga:** 35 min | RPE 3/10\n\n"
  + "## SEMANA 2 — Descarga\n### DÍA A — Fondo\n- Entrada en calor (10 min): caminata y movilidad\n- Parte principal (30 min): trote suave y parejo\n- Vuelta a la calma (5 min): estirar\n";

test('un plan escrito en markdown se pasa al formato de ficha: semanas, días, minutos y nombres, sin duplicados ni títulos sueltos', () => {
  const t = M.aFicha(PLAN_MD), f = M.parsearFicha(t);
  assert.ok(f, 'se lee como ficha');
  assert.equal(f.semanas.length, 2);
  const [s1, s2] = f.semanas;
  assert.deepEqual(s1.dias.map(d => d.letra + ':' + d.nombre), ['A:SIT', 'B:Recuperación'], 'el día A escrito dos veces queda una sola vez');
  assert.equal(s1.etiqueta, 'vemos cómo responde el cuerpo', 'el nombre del microciclo pasa a palabras comunes');
  assert.equal(s2.etiqueta, 'aflojamos para asimilar');
  const a = s1.dias[0];
  assert.deepEqual([a.ec.min, a.pr[0].min, a.af.min, a.total], ["15'", "20'", "5'", "40'"], 'los minutos de la parte principal salen del total');
  assert.ok(!/^15 min/.test(a.ec.txt) && !/##|\*\*/.test(t), 'sin minutos repetidos en el texto ni restos de markdown');
  assert.deepEqual(s2.dias[0].pr.map(p => p.min), ["30'"]);
  assert.equal(s1.total, '1 h 15', 'el total de la semana se vuelve a sumar');
  assert.ok(f.bases.ojo.length >= 1);
  assert.doesNotMatch(t, /Control|Foco|Objetivo/, 'no quedan nombres técnicos');
});

test('un plan que ya está en formato de ficha no cambia, y uno mezclado (una parte en ficha y otra en prosa) se completa', () => {
  const ficha = "# BASES\nEC | 5' de caminata | movilidad\nAF | 5' caminando | estirar\nOJO | si algo molesta, se corta\n\n# SEMANA 1 | 30' | arrancamos\nDIA | A | 30' | Caminata\nEC | 5' | la de siempre\nPR | 20' | caminata a paso firme\nAF | 5' | el de siempre\n";
  assert.deepEqual(M.fichaFlexible(ficha), M.parsearFicha(ficha));
  const otra = M.parsearFicha(M.aFicha(ficha));
  assert.deepEqual(otra, M.parsearFicha(ficha), 'pasar por aFicha no deforma una ficha, ni sus bases');
  const mezcla = ficha + "\nSEMANA 2 — Carga\nDÍA A — Tramos\nEntrada en calor: 5 min caminata\nParte principal: 25 min con tramos\nVuelta a la calma: 5 min\n";
  const f = M.fichaFlexible(mezcla);
  assert.equal(f.semanas.length, 2);
  assert.equal(f.semanas[0].dias[0].nombre, 'Caminata');
  assert.equal(f.semanas[1].dias[0].pr[0].min, "25'");
  for (const malo of ['', 'hola', 'Entrada en calor: 5 min', '# BASES\nEC | a']) assert.equal(M.aFicha(malo), null, JSON.stringify(malo));
  assert.equal(M.fichaFlexible('hola'), null);
});

test('si Groq escribe el plan con otro formato, igual sale con el diseño de siempre y se le avisa al profe', async () => {
  const h = hooks(() => ok(PLAN_MD));
  const r = await M.generar('nuevo', params({ dep: 'Handball', sem: '2', dias: '2', atleta: atleta({ dep: 'Handball' }) }), h);
  const f = M.parsearFicha(r.txt);
  assert.ok(f && f.semanas.length === 2, 'el texto guardado ya es una ficha');
  assert.match(r.html, /class="ent-ficha"/, 'se dibuja con renderFicha y no con el texto suelto');
  assert.doesNotMatch(r.html, /##|\*\*|Foco:/);
  assert.match(r.revision, /otro formato/);
  // y un plan que ya viene bien no muestra ese aviso
  const bien = hooks(() => ok(CANNED));
  const r2 = await M.generar('nuevo', params({ sem: '1', dias: '1' }), bien);
  assert.doesNotMatch(r2.revision, /otro formato/);
});
