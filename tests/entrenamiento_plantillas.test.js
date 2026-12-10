// Plantillas (08/12/2026): un plan guardado se comparte con el equipo y se reutiliza con otro socio sin gastar IA.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const EMA = usuario({ dni: '20777888', nombre: 'Emanuel', roles: 'admin', sede: 'bolson' });
const LUCIA = usuario({ dni: '20555666', nombre: 'Lucía', roles: 'coordinador', sede: 'bolson' });
const ANA = usuario({ dni: '30111111', nombre: 'Ana', roles: 'recepcion', sede: 'bolson' });
const BELEN = usuario({ dni: '20111222', nombre: 'Belén', roles: 'profe', sede: 'bolson' });
const LEO = usuario({ dni: '20333444', nombre: 'Leo', roles: 'profe', sede: 'puelo' });

const entorno = () => depsFalsas({ repo: repoFalso({ usuarios: [EMA, LUCIA, ANA, BELEN, LEO] }), hoy: '2026-12-08', ahora: Date.parse('2026-12-08T15:00:00Z') });
const pedir = (d, u, req) => L.manejar({ ...req, token: L.manejar({ accion: 'login', dni: u.dni, pin: '4831' }, d).data.token }, d);
const PLAN = "# SEMANA 1 | 1 h | arrancamos\nDIA | A | 30' | Caminata\nPR | 25' | caminata rápida\n# SEMANA 2 | 1 h | sumamos\nDIA | A | 35' | Caminata\nPR | 30' | caminata rápida";

function escenario() {
  const d = entorno();
  const a1 = pedir(d, BELEN, { accion: 'entr_atleta_guardar', atleta: { nombre: 'Primera Socia', dep: 'Caminata / Trekking', nivel: 'Principiante' } }).data.atleta.id;
  const a2 = pedir(d, LEO, { accion: 'entr_atleta_guardar', atleta: { nombre: 'Segundo Socio', dep: 'Caminata / Trekking', nivel: 'Principiante' } }).data.atleta.id;
  const plan = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { txt: PLAN, dep: 'Caminata / Trekking', obj: 'Bajar de peso', nivel: 'Principiante' } }).data.plan;
  return { d, a1, a2, plan };
}
const marcar = (d, u, id, nombre = 'Caminata para arrancar') => pedir(d, u, { accion: 'entr_plan_plantilla', id, nombre });

test('un plan guardado se marca como plantilla y todo el equipo la ve, sin el texto', () => {
  const { d, plan } = escenario();
  assert.equal(pedir(d, LEO, { accion: 'entr_plantillas' }).data.plantillas.length, 0);
  const r = marcar(d, BELEN, plan.id);
  assert.equal(r.ok, true);
  assert.equal(r.data.plan.plantilla, 'Caminata para arrancar');
  const lista = pedir(d, LEO, { accion: 'entr_plantillas' }).data.plantillas;
  assert.equal(lista.length, 1);
  assert.deepEqual({ n: lista[0].nombre, dep: lista[0].dep, obj: lista[0].obj, nivel: lista[0].nivel, sem: lista[0].semanas, por: lista[0].por }, { n: 'Caminata para arrancar', dep: 'Caminata / Trekking', obj: 'Bajar de peso', nivel: 'Principiante', sem: 2, por: 'Belén' });
  assert.equal(JSON.stringify(lista).includes('caminata rápida'), false);   // la lista es liviana: el texto no viaja
});

test('recepción no ve ni toca las plantillas; el nombre tiene que ser un nombre', () => {
  const { d, plan } = escenario();
  for (const req of [{ accion: 'entr_plantillas' }, { accion: 'entr_plan_plantilla', id: plan.id, nombre: 'Algo' }, { accion: 'entr_plantilla_usar', plantilla_id: plan.id, atleta_id: 'x' }]) {
    assert.equal(pedir(d, ANA, req).error, 'prohibido', req.accion);
  }
  assert.equal(marcar(d, BELEN, plan.id, '').error, 'datos_invalidos');
  assert.equal(marcar(d, BELEN, plan.id, 'ab').error, 'datos_invalidos');
  assert.equal(marcar(d, BELEN, 'pl-nope').error, 'no_existe');
  assert.equal(pedir(d, LEO, { accion: 'entr_plantillas' }).data.plantillas.length, 0);
});

test('usar una plantilla copia el plan a la ficha de otro socio, sin IA y sin tocar el original', () => {
  const { d, a1, a2, plan } = escenario();
  marcar(d, BELEN, plan.id);
  const t = pedir(d, LEO, { accion: 'entr_plantillas' }).data.plantillas[0];
  const r = pedir(d, LEO, { accion: 'entr_plantilla_usar', plantilla_id: t.id, atleta_id: a2 });
  assert.equal(r.ok, true);
  assert.equal(r.data.plantilla, 'Caminata para arrancar');
  assert.equal(r.data.plan.txt, PLAN);
  assert.equal(r.data.plan.por, 'Leo');
  assert.equal(r.data.plan.atleta_id, a2);
  assert.equal(r.data.plan.plantilla, '');   // la copia no es una plantilla
  const delSegundo = pedir(d, LEO, { accion: 'entr_planes', atleta_id: a2 }).data.planes;
  assert.equal(delSegundo.length, 1);
  assert.equal(pedir(d, LEO, { accion: 'entr_atletas' }).data.atletas.find(a => a.id === a2).n_planes, 1);
  assert.equal(pedir(d, LEO, { accion: 'entr_planes', atleta_id: a1 }).data.planes.length, 1);   // el de la primera socia sigue igual
  assert.equal(d.repo.hojas.entr_planes.find(x => x.id === plan.id).plantilla, 'Caminata para arrancar');
  assert.equal(pedir(d, LEO, { accion: 'entr_plantillas' }).data.plantillas.length, 1);          // y sigue siendo una sola plantilla
  assert.equal(d.llamadas, undefined);                                                           // nada de la IA
});

test('un doble toque en «Usar» no duplica el plan, y no se usa una plantilla en un socio que no existe', () => {
  const { d, a2, plan } = escenario();
  marcar(d, BELEN, plan.id);
  const usar = () => pedir(d, LEO, { accion: 'entr_plantilla_usar', plantilla_id: plan.id, atleta_id: a2 });
  const p1 = usar().data.plan.id, p2 = usar().data.plan.id;
  assert.equal(p1, p2);
  assert.equal(d.repo.hojas.entr_planes.filter(x => x.atleta_id === a2).length, 1);
  assert.equal(pedir(d, LEO, { accion: 'entr_plantilla_usar', plantilla_id: plan.id, atleta_id: 'at-nope' }).error, 'no_existe');
  assert.equal(pedir(d, LEO, { accion: 'entr_plantilla_usar', plantilla_id: 'pl-nope', atleta_id: a2 }).error, 'no_existe');
  // un plan que NO es plantilla no se puede usar como tal
  const suelto = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a2, plan: { txt: PLAN + '\nPR | 5\' | otra cosa' } }).data.plan;
  assert.equal(pedir(d, LEO, { accion: 'entr_plantilla_usar', plantilla_id: suelto.id, atleta_id: a2 }).error, 'no_existe');
});

test('sacar una plantilla: quien la hizo, quien la marcó o coordinación; otro profe no', () => {
  const { d, plan } = escenario();
  marcar(d, LEO, plan.id, 'Marcada por Leo');   // Leo la marca; el plan lo hizo Belén
  assert.equal(pedir(d, LEO, { accion: 'entr_plan_plantilla', id: plan.id, quitar: true }).ok, true);   // quien la marcó
  marcar(d, LEO, plan.id, 'Otra vez');
  assert.equal(pedir(d, BELEN, { accion: 'entr_plan_plantilla', id: plan.id, quitar: true }).ok, true);  // quien hizo el plan
  marcar(d, BELEN, plan.id, 'De Belén');
  const tercero = usuario({ dni: '20999111', nombre: 'Tercero', roles: 'profe', sede: 'bolson' });
  d.repo.hojas.usuarios.push(tercero);
  assert.equal(pedir(d, tercero, { accion: 'entr_plan_plantilla', id: plan.id, quitar: true }).error, 'prohibido');
  assert.equal(pedir(d, LUCIA, { accion: 'entr_plan_plantilla', id: plan.id, quitar: true }).ok, true);  // coordinación
  assert.equal(pedir(d, LEO, { accion: 'entr_plantillas' }).data.plantillas.length, 0);
});

test('borrar el plan original lo saca de las plantillas, pero las copias ya hechas quedan', () => {
  const { d, a2, plan } = escenario();
  marcar(d, BELEN, plan.id);
  const copia = pedir(d, LEO, { accion: 'entr_plantilla_usar', plantilla_id: plan.id, atleta_id: a2 }).data.plan.id;
  assert.equal(pedir(d, BELEN, { accion: 'entr_plan_borrar', id: plan.id }).ok, true);
  assert.equal(pedir(d, LEO, { accion: 'entr_plantillas' }).data.plantillas.length, 0);
  assert.equal(pedir(d, LEO, { accion: 'entr_planes', atleta_id: a2 }).data.planes.map(p => p.id).join(), copia);
});

test('hay un tope de plantillas y buscar plantillas no espera turno', () => {
  const lectura = L.accionesDeLectura();
  assert.ok(lectura.includes('entr_plantillas'));
  for (const a of ['entr_plan_plantilla', 'entr_plantilla_usar']) assert.ok(!lectura.includes(a), a);
  const { d, a1 } = escenario();
  d.repo.hojas.entr_planes = Array.from({ length: 300 }, (_, i) => ({ id: 'pl-' + i, atleta_id: a1, fecha: '2026-12-01', dep: 'x', obj: 'y', nivel: 'Principiante', txt: PLAN, por_dni: BELEN.dni, por_nombre: 'Belén', ts: '2026-12-01T10:00:00.000Z', borrado: '', plantilla: 'P' + i, plantilla_por: 'Belén' }));
  const nuevo = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { txt: PLAN + '\nPR | 5\' | distinto' } }).data.plan;
  assert.equal(marcar(d, BELEN, nuevo.id, 'Una más').error, 'datos_invalidos');
});

test('un plan de la biblioteca guarda con qué variables se armó (solo las conocidas) y lo devuelve; si no viene de la biblioteca, queda vacío', () => {
  const { d, a1 } = escenario();
  const bib = { deporte: 'Running', nivel: 'Intermedio', fase: 'base', objetivo: 'salud', intensidad: 'suave', desnivel: 'plano', dias: 4, semanas: 8, condicion: 'sfp', etapa: 2, seed: 3, pasos: 8000, pasosCam: true, agenda: ['Ciclismo de Ruta', '', 'Día de pasos', 'Natación'] };
  const r = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { txt: PLAN + '\nPR | 5\' | otra cosa', dep: 'Running', obj: 'x', nivel: 'Intermedio', bib: JSON.stringify(Object.assign({ inyectado: '<script>', hack: 1 }, bib)) } });
  assert.equal(r.ok, true);
  assert.deepEqual(JSON.parse(r.data.plan.bib), bib);
  assert.equal(pedir(d, LEO, { accion: 'entr_planes', atleta_id: a1 }).data.planes.find(p => p.id === r.data.plan.id).bib.includes('inyectado'), false);
  // editar el texto no pierde el origen
  const e = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { id: r.data.plan.id, txt: PLAN + '\nPR | 6\' | editado a mano' } });
  assert.deepEqual(JSON.parse(e.data.plan.bib), bib);
  for (const malo of ['', 'no es json', '[1,2]', '"x"', '{}', null, 5]) {
    const x = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { txt: PLAN + '\nNOTA | ' + String(malo), dep: 'Running', bib: malo } });
    assert.equal(x.ok, true);
    assert.equal(x.data.plan.bib, '', 'valor raro: ' + malo);
  }
  const normal = pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { txt: PLAN + '\nNOTA | sin biblioteca', dep: 'Running' } });
  assert.equal(normal.data.plan.bib, '');
});

test('el día a día y los pasos de un plan de la biblioteca se guardan; un día con un deporte desconocido o una agenda larga se descartan', () => {
  const { d, a1 } = escenario();
  const guardar = bib => pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { txt: PLAN + '\nNOTA | ' + Math.random(), dep: 'Running', bib: JSON.stringify(bib) } }).data.plan.bib;
  assert.deepEqual(JSON.parse(guardar({ deporte: 'Running', agenda: ['', 'Natación', 'Día de pasos'], pasosCam: true, pasos: 7000 })).agenda, ['', 'Natación', 'Día de pasos']);
  assert.deepEqual(JSON.parse(guardar({ deporte: 'Running', agenda: ['Ajedrez', 'Natación'] })).agenda, ['', 'Natación']);
  assert.equal(JSON.parse(guardar({ deporte: 'Running', agenda: ['', ''] })).agenda, undefined, 'una agenda vacía no se guarda');
  assert.equal(JSON.parse(guardar({ deporte: 'Running', agenda: [1, 2, 3, 4, 5, 6, 7, 8] })).agenda, undefined, 'más de 7 días no se guarda');
  assert.equal(JSON.parse(guardar({ deporte: 'Running', pasos: 5 })).pasos, undefined);
  assert.equal(JSON.parse(guardar({ deporte: 'Running', pasos: 99999 })).pasos, undefined);
  assert.equal(JSON.parse(guardar({ deporte: 'Running', pasosCam: 'x' })).pasosCam, undefined);
});

test('el servidor guarda cómo se contó el esfuerzo (esfuerzo de 0 a 10 o pulsaciones) y el pulso máximo, solo con valores conocidos', () => {
  const { d, a1 } = escenario();
  const guardar = bib => JSON.parse(pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { txt: PLAN + '\nNOTA | ' + Math.random(), dep: 'Running', bib: JSON.stringify(Object.assign({ deporte: 'Running' }, bib)) } }).data.plan.bib);
  assert.deepEqual([guardar({ medida: 'fc', fcMax: 182 }).medida, guardar({ medida: 'fc', fcMax: 182 }).fcMax], ['fc', 182]);
  assert.equal(guardar({ medida: 'rpe' }).medida, 'rpe');
  assert.equal(guardar({ medida: 'habla' }).medida, undefined, 'el habla es lo de siempre y no se guarda');
  assert.equal(guardar({ medida: 'potencia' }).medida, undefined);
  for (const malo of [99, 231, 'x', null]) assert.equal(guardar({ fcMax: malo }).fcMax, undefined, 'pulso máximo ' + malo);
  assert.equal(guardar({ fcMax: 180.4 }).fcMax, 180);
});

test('el servidor guarda qué sesión se eligió para cada día (códigos, hasta 4 por día y 7 días) y descarta lo que no es una lista', () => {
  const { d, a1 } = escenario();
  const guardar = bib => JSON.parse(pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a1, plan: { txt: PLAN + '\nNOTA | ' + Math.random(), dep: 'Fútbol / Rugby', bib: JSON.stringify(Object.assign({ deporte: 'Fútbol / Rugby' }, bib)) } }).data.plan.bib);
  const g = guardar({ preferidas: [['fut-zigzag', 'fut-fartlek'], [], ['fut-larga']] });
  assert.equal(g.deporte, 'Fútbol / Rugby');
  assert.deepEqual(g.preferidas, [['fut-zigzag', 'fut-fartlek'], [], ['fut-larga']]);
  assert.equal(guardar({ preferidas: 'fut-larga' }).preferidas, undefined);
  assert.equal(guardar({ preferidas: [[], []] }).preferidas, undefined, 'una lista vacía no se guarda');
  assert.equal(guardar({ preferidas: [[], [], [], [], [], [], [], ['x']] }).preferidas, undefined, 'más de 7 días no se guarda');
  assert.equal(guardar({ preferidas: [['a', 'b', 'c', 'd', 'e', 'f']] }).preferidas[0].length, 4);
});
