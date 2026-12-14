// Socios de MOVE en Entrenamiento (07/12/2026): la PC sube lo que MOVE sabe de cada socio y la ficha se arma sola.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const M = require('../web/entrenamiento_motor.js');
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const EMA = usuario({ dni: '20777888', nombre: 'Emanuel', roles: 'admin', sede: 'bolson' });
const ANA = usuario({ dni: '30111111', nombre: 'Ana', roles: 'recepcion', sede: 'bolson' });
const BELEN = usuario({ dni: '20111222', nombre: 'Belén', roles: 'profe', sede: 'bolson' });
const LEO = usuario({ dni: '20333444', nombre: 'Leo', roles: 'profe', sede: 'puelo' });

const entorno = () => depsFalsas({ repo: repoFalso({ usuarios: [EMA, ANA, BELEN, LEO] }), hoy: '2026-12-07', ahora: Date.parse('2026-12-07T15:00:00Z') });
const pedir = (d, u, req) => L.manejar({ ...req, token: L.manejar({ accion: 'login', dni: u.dni, pin: '4831' }, d).data.token }, d);
const cargarPC = (d, filas, clave = PROPS.CLAVE_CARGA) => L.manejar({ accion: 'cargar_socios_move', clave, filas }, d);

const SOCIO = { socio_id: '1001', sede: 'bolson', nombre: 'Fernando Kosovsky', fnac: '1980-05-10', sexo: 'M', peso: '78,5', altura: '176', objetivo: 'Correr los 10 km en menos de 55 minutos', nivel: 'Intermedio', lesiones: 'Cirugía de rodilla 2019', email: 'fer@mail.com' };

// ---------- La PC sube los datos ----------

test('la PC sube los socios con su clave y la hoja se reemplaza entera', () => {
  const d = entorno();
  assert.equal(cargarPC(d, [SOCIO], 'clave-equivocada').error, 'clave');
  assert.equal(cargarPC(d, [SOCIO], '').error, 'clave');
  assert.equal(d.repo.hojas.socios_move, undefined);
  const r = cargarPC(d, [SOCIO, { ...SOCIO, socio_id: '1002', nombre: 'Maximiliano Elvera' }]);
  assert.deepEqual(r.data, { filas: 2, descartadas: 0 });
  assert.equal(d.repo.hojas.socios_move.length, 2);
  assert.equal(d.repo.hojas.socios_move[0].actualizado, '2026-12-07T15:00:00.000Z');
  cargarPC(d, [{ ...SOCIO, socio_id: '1003', nombre: 'Otra Persona' }]);   // la carga siguiente reemplaza, no suma
  assert.deepEqual(d.repo.hojas.socios_move.map(f => f.socio_id), ['1003']);
});

test('una fila mal armada se descarta y se cuenta, sin frenar a las demás', () => {
  const d = entorno();
  const r = cargarPC(d, [SOCIO, { ...SOCIO, socio_id: '' }, { ...SOCIO, socio_id: '2', nombre: 'A' }, { ...SOCIO, socio_id: '3', sede: 'marte' }, { ...SOCIO, socio_id: '1001', nombre: 'Repetido' }, null, 'texto', { ...SOCIO, socio_id: '4', nombre: 'Ana López', fnac: 'cualquier cosa', peso: 'abc' }]);
  assert.deepEqual(r.data, { filas: 2, descartadas: 6 });
  assert.deepEqual(d.repo.hojas.socios_move.map(f => f.socio_id), ['1001', '4']);
  assert.equal(cargarPC(d, 'no es lista').error, 'datos_invalidos');
  assert.equal(cargarPC(d, Array(5001).fill(SOCIO)).error, 'datos_invalidos');
});

test('los datos de más se acotan y un extra enorme no se guarda', () => {
  const d = entorno();
  cargarPC(d, [{ ...SOCIO, lesiones: 'x'.repeat(5000), objetivo: 'y'.repeat(2000), extra: { plan: 'Mensual' } }, { ...SOCIO, socio_id: '9', nombre: 'Otro Socio', extra: { basura: 'z'.repeat(4000) } }]);
  assert.equal(d.repo.hojas.socios_move[0].lesiones.length, 2000);
  assert.equal(d.repo.hojas.socios_move[0].objetivo.length, 600);
  assert.equal(d.repo.hojas.socios_move[0].datos, '{"plan":"Mensual"}');
  assert.equal(d.repo.hojas.socios_move[1].datos, '');
});

test('entran los socios de cualquier sede: también MOVE Online y los que no tienen sede', () => {
  const d = entorno();
  const r = cargarPC(d, [{ ...SOCIO, socio_id: '1575', sede: 'online', nombre: 'Sebastián Leiva' }, { ...SOCIO, socio_id: '7', sede: 'sin_sede', nombre: 'Sin Sede' }]);
  assert.deepEqual(r.data, { filas: 2, descartadas: 0 });
  assert.equal(pedir(d, BELEN, { accion: 'entr_socios_move', q: 'leiva' }).data.socios[0].sede, 'online');
});

// ---------- Buscar al socio ----------

test('se busca por nombre sin importar tildes ni mayúsculas, y cada palabra por separado', () => {
  const d = entorno();
  cargarPC(d, [SOCIO, { ...SOCIO, socio_id: '1002', nombre: 'María José Pérez' }, { ...SOCIO, socio_id: '1003', nombre: 'Maximiliano Elvera' }]);
  const buscar = q => pedir(d, BELEN, { accion: 'entr_socios_move', q }).data;
  assert.deepEqual(buscar('maria jose').socios.map(s => s.nombre), ['María José Pérez']);
  assert.deepEqual(buscar('PEREZ').socios.map(s => s.nombre), ['María José Pérez']);
  assert.deepEqual(buscar('elvera maxi').socios.map(s => s.nombre), ['Maximiliano Elvera']);
  assert.deepEqual(buscar('ma').socios.map(s => s.nombre), ['María José Pérez', 'Maximiliano Elvera']);
  assert.deepEqual(buscar('a').socios, []);   // con una sola letra no se lista a todo el club
  assert.deepEqual(buscar('').socios, []);
  assert.equal(buscar('fer').total, 3);
  assert.equal(buscar('fer').actualizado, '2026-12-07T15:00:00.000Z');
});

test('antes de la primera carga, la búsqueda dice que no hay socios y no falla', () => {
  const r = pedir(entorno(), BELEN, { accion: 'entr_socios_move', q: 'fernando' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, { socios: [], total: 0, actualizado: '' });
});

test('los datos de MOVE los ven profes, coordinación y admin; recepción no', () => {
  const d = entorno();
  cargarPC(d, [SOCIO]);
  for (const u of [BELEN, LEO, EMA]) assert.equal(pedir(d, u, { accion: 'entr_socios_move', q: 'fernando' }).ok, true, u.nombre);
  assert.equal(pedir(d, ANA, { accion: 'entr_socios_move', q: 'fernando' }).error, 'prohibido');
  assert.equal(pedir(d, ANA, { accion: 'entr_atleta_importar', socio_id: '1001' }).error, 'prohibido');
  assert.equal(L.manejar({ accion: 'entr_socios_move', q: 'fer' }, d).error, 'sin_sesion');
});

// ---------- Traer la ficha ----------

test('la ficha se arma con lo que trae MOVE: objetivo, nivel, nacimiento, sexo, peso, altura y lesiones', () => {
  const d = entorno();
  cargarPC(d, [SOCIO]);
  const r = pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: '1001' });
  assert.equal(r.ok, true);
  const a = r.data.atleta;
  assert.deepEqual({ n: a.nombre, f: a.fnac, s: a.sexo, p: a.peso, al: a.altura, o: a.obj, nv: a.nivel, l: a.lesiones, e: a.email, m: a.move_id, por: a.creado_por },
    { n: 'Fernando Kosovsky', f: '1980-05-10', s: 'Masculino', p: '78.5', al: '176', o: 'Correr los 10 km en menos de 55 minutos', nv: 'Intermedio', l: 'Cirugía de rodilla 2019', e: 'fer@mail.com', m: '1001', por: 'Belén' });
  assert.deepEqual(r.data.avisos, []);
  assert.equal(r.data.ya_existia, false);
  // y queda en la lista de todos, con el vínculo a MOVE
  assert.equal(pedir(d, LEO, { accion: 'entr_atletas' }).data.atletas[0].move_id, '1001');
});

test('el nivel de MOVE se acepta solo si es uno de los cinco: A, B o C no se traducen solos', () => {
  const d = entorno();
  cargarPC(d, [{ ...SOCIO, nivel: 'B' }, { ...SOCIO, socio_id: '2', nombre: 'Sin Nivel', nivel: '' }, { ...SOCIO, socio_id: '3', nombre: 'Con Tilde', nivel: 'elite' }, { ...SOCIO, socio_id: '4', nombre: 'En Minúscula', nivel: 'PRINCIPIANTE' }]);
  const imp = id => pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: id }).data;
  const b = imp('1001');
  assert.equal(b.atleta.nivel, '');   // no se adivina
  assert.match(b.avisos[0], /«B»/);
  assert.match(b.avisos[0], /Elegí el nivel/);
  assert.match(imp('2').avisos[0], /no tiene el nivel/);
  assert.equal(imp('3').atleta.nivel, 'Élite');
  assert.equal(imp('4').atleta.nivel, 'Principiante');
});

test('los niveles 1, 2 y 3 de MOVE se traducen a Principiante, Intermedio y Avanzado, y se avisa para que el profe los revise', () => {
  const d = entorno();
  cargarPC(d, [{ ...SOCIO, nivel: '1' }, { ...SOCIO, socio_id: '2', nombre: 'Dos Intermedio', nivel: '2' }, { ...SOCIO, socio_id: '3', nombre: 'Tres Avanzado', nivel: ' 3 ' }, { ...SOCIO, socio_id: '4', nombre: 'Con Palabra', nivel: 'Nivel 2' }]);
  const imp = id => pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: id }).data;
  const uno = imp('1001');
  assert.equal(uno.atleta.nivel, 'Principiante');
  assert.match(uno.avisos[0], /«1» y se tradujo a Principiante/);
  assert.match(uno.avisos[0], /competitivo o de élite/);
  assert.equal(imp('2').atleta.nivel, 'Intermedio');
  assert.equal(imp('3').atleta.nivel, 'Avanzado');
  assert.equal(imp('4').atleta.nivel, 'Intermedio');
  // el profe lo puede cambiar y lo cambiado no se pisa
  const a = imp('2').atleta;
  assert.equal(pedir(d, BELEN, { accion: 'entr_atleta_guardar', atleta: { id: a.id, nivel: 'Competitivo' } }).data.atleta.nivel, 'Competitivo');
  assert.equal(imp('2').atleta.nivel, 'Competitivo');
});

test('lo que no es 1, 2 ni 3 sigue sin traducirse: 0, 4, 10, 1.5, A o textos raros dejan la ficha sin nivel', () => {
  const d = entorno();
  const valores = ['0', '4', '10', '1.5', '1,5', '12', '-1', 'A', 'B', 'alto', 'nivel', '1 y 2', '2º'];
  cargarPC(d, valores.map((v, i) => ({ ...SOCIO, socio_id: 'x' + i, nombre: 'Prueba ' + i, nivel: v })));
  valores.forEach((v, i) => {
    const r = pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: 'x' + i }).data;
    assert.equal(r.atleta.nivel, '', JSON.stringify(v));
    assert.match(r.avisos[0], /no es uno de los cinco/, JSON.stringify(v));
  });
});

test('los datos sucios de MOVE se ordenan o se dejan vacíos, y se avisa', () => {
  const d = entorno();
  cargarPC(d, [
    { socio_id: '1', sede: 'bolson', nombre: 'Fecha Argentina', fnac: '14/03/1985', sexo: 'Femenino', peso: '60', altura: '1,65', objetivo: 'Bajar de peso', nivel: 'Principiante' },
    { socio_id: '2', sede: 'bolson', nombre: 'Fecha Imposible', fnac: '31/02/1990', sexo: 'quién sabe', peso: '5', altura: '900', objetivo: '', nivel: 'Intermedio' },
    { socio_id: '3', sede: 'bolson', nombre: 'Todo Vacío' },
    { socio_id: '4', sede: 'bolson', nombre: 'Peso Con Coma', fnac: '1990-01-05T00:00:00', sexo: 'mujer', peso: '72,3 kg', altura: '170' },
  ]);
  const imp = id => pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: id }).data;
  const a = imp('1').atleta;
  assert.deepEqual({ f: a.fnac, s: a.sexo, al: a.altura }, { f: '1985-03-14', s: 'Femenino', al: '165' });   // 1,65 m → 165 cm
  const b = imp('2');
  assert.deepEqual({ f: b.atleta.fnac, s: b.atleta.sexo, p: b.atleta.peso, al: b.atleta.altura }, { f: '', s: '', p: '', al: '' });
  assert.ok(b.avisos.some(x => /fecha de nacimiento/.test(x)) && b.avisos.some(x => /objetivo/.test(x)));
  const c = imp('3');
  assert.equal(c.atleta.nombre, 'Todo Vacío');
  assert.ok(c.avisos.length >= 2);
  const e = imp('4').atleta;
  assert.deepEqual({ f: e.fnac, s: e.sexo, p: e.peso }, { f: '1990-01-05', s: 'Femenino', p: '72.3' });
});

test('traer dos veces al mismo socio no duplica la ficha ni pisa lo que cargó el equipo', () => {
  const d = entorno();
  cargarPC(d, [SOCIO]);
  const primero = pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: '1001' }).data.atleta;
  pedir(d, BELEN, { accion: 'entr_atleta_guardar', atleta: { id: primero.id, obj: 'Objetivo cambiado por la profe', ftp: '250' } });
  const segundo = pedir(d, LEO, { accion: 'entr_atleta_importar', socio_id: '1001' });
  assert.equal(segundo.data.ya_existia, true);
  assert.equal(segundo.data.atleta.id, primero.id);
  assert.equal(segundo.data.atleta.obj, 'Objetivo cambiado por la profe');
  assert.equal(d.repo.hojas.entr_atletas.length, 1);
  // la búsqueda marca que ya tiene ficha
  assert.equal(pedir(d, LEO, { accion: 'entr_socios_move', q: 'fernando' }).data.socios[0].atleta_id, primero.id);
  // si la ficha se borra, se puede volver a traer
  pedir(d, EMA, { accion: 'entr_atleta_borrar', id: primero.id });
  assert.equal(pedir(d, LEO, { accion: 'entr_socios_move', q: 'fernando' }).data.socios[0].atleta_id, '');
  assert.equal(pedir(d, LEO, { accion: 'entr_atleta_importar', socio_id: '1001' }).data.ya_existia, false);
  assert.equal(d.repo.hojas.entr_atletas.length, 2);
});

test('un socio que no está en MOVE no se puede traer', () => {
  const d = entorno();
  assert.equal(pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: '1001' }).error, 'no_existe');
  cargarPC(d, [SOCIO]);
  assert.equal(pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: '9999' }).error, 'no_existe');
  assert.equal(pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: '' }).error, 'no_existe');
  assert.equal(pedir(d, BELEN, { accion: 'entr_atleta_importar' }).error, 'no_existe');
});

test('buscar no espera turno; traer una ficha sí, y la carga de la PC también', () => {
  const lectura = L.accionesDeLectura();
  assert.ok(lectura.includes('entr_socios_move'));
  assert.ok(!lectura.includes('entr_atleta_importar'));
  assert.ok(!lectura.includes('cargar_socios_move'));
});

// ---------- Y llega al prompt ----------

test('el objetivo, el nivel y los datos de MOVE llegan al pedido que se le hace a la IA', async () => {
  const d = entorno();
  cargarPC(d, [SOCIO]);
  const a = pedir(d, BELEN, { accion: 'entr_atleta_importar', socio_id: '1001' }).data.atleta;
  const llamadas = [];
  const H = { progreso() {}, logo: '', profe: 'P', llamarIA: async (ruta, cuerpo) => { llamadas.push(cuerpo); return { estado: 200, cuerpo: JSON.stringify({ choices: [{ message: { content: "# SEMANA 1 | 1 h | x\nDIA | A | 30' | Continuo\nPR | 20' | trote" }, finish_reason: 'stop' }] }) }; } };
  await M.generar('nuevo', { atletaId: a.id, atleta: a, dep: 'Running', obj: '10K', dias: '3', sem: '4', mon: 'Por km y ritmo (min/km)', fondoDia: 'Sábado', ctx: { lugares: ['Parque o aire libre'], material: ['Sin material'] } }, H);
  const pedido = llamadas[0].messages.map(m => m.content).join('\n');
  assert.match(pedido, /ATLETA: Fernando Kosovsky/);
  assert.match(pedido, /Objetivo: Correr los 10 km en menos de 55 minutos/);   // el de MOVE, no el genérico del formulario
  assert.match(pedido, /Nivel: Intermedio/);
  assert.match(pedido, /Masculino/);
  assert.match(pedido, /78\.5kg/);
  assert.match(pedido, /Lesiones previas: Cirugía de rodilla 2019/);
});
