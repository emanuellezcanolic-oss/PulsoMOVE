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

// Regla de Emanuel: un plan de correr es solo correr (13/12/2026: la IA seguía metiendo circuitos de fuerza en casa)
test('a la IA no se le pide fuerza ni ejercicios en un plan de correr o caminar', async () => {
  for (const dep of ['Running', 'Trail Running', 'Caminata / Trekking']) {
    for (const modo of ['nuevo', 'cambio']) {
      const h = hooks();
      await M.generar(modo, params({ dep }), h);
      const pedido = h.llamadas[0].cuerpo.messages.map(x => x.content).join('\n');
      assert.match(pedido, /PLAN DE CORRER = SOLO CORRER/, dep);
      assert.doesNotMatch(pedido, /día fijo de fuerza|Circuito de fuerza|La fuerza va a peso del cuerpo|fuerza 2×|isométricos si dolor/i, dep + ' ' + modo);
    }
  }
  const h = hooks();
  await M.generar('nuevo', params({ dep: 'Ciclismo de Ruta' }), h);
  assert.doesNotMatch(h.llamadas[0].cuerpo.messages[0].content, /PLAN DE CORRER = SOLO CORRER/);
});

test('si igual la IA mete ejercicios en un plan de correr, la revisión lo avisa', async () => {
  const malo = CANNED + '\nDIA | B | 30\' | Circuito\nPR | 20\' | sentadillas, plancha lateral y puente de glúteos';
  const r = await M.generar('nuevo', params({ sem: '4', dias: '3' }), hooks(() => ok(malo)));
  assert.match(r.revision, /solo correr/i);
});

test('la condición elegida le llega a la IA, y al seguir un plan recibe cómo terminó y las semanas pedidas', async () => {
  const h = hooks();
  await M.generar('nuevo', params({ condicion: 'Banda iliotibial, etapa 1' }), h);
  assert.match(h.llamadas[0].cuerpo.messages[1].content, /CONDICIÓN O LESIÓN.*Banda iliotibial, etapa 1/);
  const s = hooks();
  await M.generar('evolucionar', params({ planActual: 'ARRANQUE ' + 'x'.repeat(3000) + ' FINAL DEL PLAN', sem: '6' }), s);
  const pedido = s.llamadas[0].cuerpo.messages[1].content;
  assert.ok(pedido.includes('FINAL DEL PLAN') && !pedido.includes('ARRANQUE') && pedido.includes('Nuevo bloque de 6 semanas'));
});
