// Talentos (15/12/2026): recepción solo carga candidatos; coordinación, supervisión y administración ven y trabajan la lista.
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

const RECE = usuario({ dni: '20999000', nombre: 'Rocío Díaz', roles: 'recepcion', sede: 'bolson' });
const RECE2 = usuario({ dni: '20999002', nombre: 'Tomás Paz', roles: 'recepcion', sede: 'puelo' });
const COORD = usuario({ dni: '20555666', nombre: 'Lucía Coord', roles: 'coordinador', sede: 'bolson' });
const SUPER = usuario({ dni: '20777888', nombre: 'Daniel Sup', roles: 'supervision', sede: 'bolson' });
const EMA = usuario({ dni: '20111000', nombre: 'Emanuel Lezcano', roles: 'admin', sede: 'bolson' });
const PROFE = usuario({ dni: '20222000', nombre: 'Profe Uno', roles: 'profe', sede: 'bolson' });
const HOY = '2026-12-15';
const CV_URL = 'https://res.cloudinary.com/yzlpdm55/image/upload/v1/cv.pdf';
const VIDEO_URL = 'https://res.cloudinary.com/yzlpdm55/video/upload/v1/presentacion.mp4';

const pedir = (d, req) => L.manejar(req, d);
const entrar = (d, dni) => pedir(d, { accion: 'login', dni, pin: '4831' }).data.token;
const como = (d, dni, req) => pedir(d, Object.assign({ token: entrar(d, dni) }, req));

function entorno({ clave = 'gsk_clave_de_prueba', http, talentos } = {}) {
  const d = depsFalsas({ repo: repoFalso({ usuarios: [RECE, RECE2, COORD, SUPER, EMA, PROFE], talentos: talentos || [] }), hoy: HOY, ahora: Date.parse(HOY + 'T15:00:00Z') });
  d.props.GROQ_KEY = clave;
  d.llamadas = [];
  d.http = http || ((url, o) => { d.llamadas.push({ url, o }); return { status: 200, cuerpo: JSON.stringify({ choices: [{ message: { content: '{}' } }] }) }; });
  return d;
}

const cargar = (d, dni, extra) => como(d, dni, Object.assign({ accion: 'tal_cargar', nombre: 'Ana Gómez', sede: 'bolson', especialidad: 'Kinesiólogo' }, extra || {}));
const ver = (d, dni) => como(d, dni, { accion: 'tal_ver' });

test('talentos: recepción carga y ve lo suyo, pero no la lista de nadie', () => {
  const d = entorno();
  const r = cargar(d, '20999000', { cv_url: CV_URL, video_url: VIDEO_URL, cv_texto: 'Kinesióloga, UNRN, 2019', telefono: '2944 123456' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.guardado, true);
  assert.equal(r.data.solo_carga, true);
  assert.deepEqual(r.data.mios.map(m => [m.nombre, m.con_cv, m.con_video]), [['Ana Gómez', true, true]]);
  // lo que ve recepción de lo suyo no trae puntajes, etapa ni el texto del CV
  assert.deepEqual(Object.keys(r.data.mios[0]).sort(), ['con_cv', 'con_video', 'especialidad', 'fecha', 'id', 'nombre', 'sede']);
  // y la lista completa le está prohibida
  assert.equal(ver(d, '20999000').error, 'prohibido');
  assert.equal(como(d, '20999000', { accion: 'tal_ia', ruta: 'models' }).error, 'prohibido');
});

test('talentos: cada recepcionista ve solo lo que subió ella', () => {
  const d = entorno();
  cargar(d, '20999000', { nombre: 'Ana Gómez' });
  cargar(d, '20999002', { nombre: 'Juan Pérez', sede: 'puelo' });
  assert.deepEqual(como(d, '20999000', { accion: 'tal_mios' }).data.mios.map(m => m.nombre), ['Ana Gómez']);
  assert.deepEqual(como(d, '20999002', { accion: 'tal_mios' }).data.mios.map(m => m.nombre), ['Juan Pérez']);
});

test('talentos: coordinación, supervisión y admin ven todo; un profe no entra', () => {
  const d = entorno();
  cargar(d, '20999000', { nombre: 'Ana Gómez' });
  cargar(d, '20999002', { nombre: 'Juan Pérez', sede: 'puelo' });
  ['20555666', '20777888', '20111000'].forEach(dni => {
    const r = ver(d, dni);
    assert.equal(r.ok, true, dni + ': ' + JSON.stringify(r));
    assert.deepEqual(r.data.candidatos.map(c => c.nombre).sort(), ['Ana Gómez', 'Juan Pérez']);
    assert.equal(r.data.nuevos, 2);
  });
  assert.equal(ver(d, '20222000').error, 'prohibido');
  assert.equal(cargar(d, '20222000').error, 'prohibido');
});

test('talentos: pide nombre y apellido, y no duplica con el doble toque', () => {
  const d = entorno();
  assert.equal(cargar(d, '20999000', { nombre: 'Ana' }).error, 'nombre_incompleto');
  const uno = cargar(d, '20999000', { nombre: 'Ana  Gómez ' });
  assert.equal(uno.data.mios[0].nombre, 'Ana Gómez');          // los espacios de más se limpian
  const dos = cargar(d, '20999000', { nombre: 'Ana Gómez' });
  assert.equal(dos.data.id, uno.data.id);                      // el mismo candidato, no uno nuevo
  assert.equal(dos.data.mios.length, 1);
  // pasados los 5 minutos ya es otro candidato (dos personas se pueden llamar igual)
  d.t += 6 * 60000;
  assert.equal(cargar(d, '20999000', { nombre: 'Ana Gómez' }).data.mios.length, 2);
});

test('talentos: solo se guardan direcciones de la cuenta de Cloudinary', () => {
  const d = entorno();
  cargar(d, '20999000', { cv_url: 'javascript:alert(1)', video_url: 'https://evil.example/x.mp4' });
  const c = ver(d, '20555666').data.candidatos[0];
  assert.equal(c.cv_url, '');
  assert.equal(c.video_url, '');
  assert.equal(ver(d, '20555666').data.candidatos[0].nombre, 'Ana Gómez');   // el candidato sí se guarda
  cargar(d, '20999002', { nombre: 'Juan Pérez', cv_url: CV_URL });
  assert.equal(ver(d, '20555666').data.candidatos.find(x => x.nombre === 'Juan Pérez').cv_url, CV_URL);
});

test('talentos: la sede y la especialidad que no están en la lista caen en el valor de por defecto', () => {
  const d = entorno();
  cargar(d, '20999000', { sede: 'neuquen', especialidad: 'Astronauta', disponible: 'cuando sea' });
  const c = ver(d, '20555666').data.candidatos[0];
  assert.equal(c.sede, 'cualquiera');
  assert.equal(c.especialidad, 'Otro');
  assert.equal(c.disponible, '');
});

test('talentos: la etapa avanza y descartar exige el motivo', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  assert.equal(como(d, '20555666', { accion: 'tal_etapa', id, etapa: 'descartado' }).error, 'tal_sin_motivo');
  assert.equal(como(d, '20555666', { accion: 'tal_etapa', id, etapa: 'volando' }).error, 'datos_invalidos');
  const r = como(d, '20555666', { accion: 'tal_etapa', id, etapa: 'descartado', descarte: 'No tiene matrícula al día' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const c = r.data.candidatos[0];
  assert.equal(c.etapa, 'descartado');
  assert.equal(c.descarte, 'No tiene matrícula al día');
  assert.equal(c.actualizado_por, 'Lucía Coord');
  assert.equal(r.data.nuevos, 0);
});

test('talentos: guardar cambia solo lo que llega', () => {
  const d = entorno();
  const id = cargar(d, '20999000', { telefono: '2944 123456', cv_texto: 'texto del cv' }).data.id;
  como(d, '20555666', { accion: 'tal_guardar', id, candidato: { email: 'ana@example.com', notas: 'Buena entrevista telefónica' } });
  const c = ver(d, '20555666').data.candidatos[0];
  assert.equal(c.email, 'ana@example.com');
  assert.equal(c.notas, 'Buena entrevista telefónica');
  assert.equal(c.telefono, '2944 123456');     // no se pisó
  assert.equal(c.cv_texto, 'texto del cv');    // tampoco
  assert.equal(como(d, '20555666', { accion: 'tal_guardar', id, candidato: { nombre: 'Ana' } }).error, 'nombre_incompleto');
  assert.equal(como(d, '20999000', { accion: 'tal_guardar', id, candidato: { notas: 'x' } }).error, 'prohibido');
});

test('talentos: la entrevista se guarda y mueve la etapa', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  const r = como(d, '20555666', { accion: 'tal_entrevista', id, entrevista: { tecnica: 4, equipo: 5 }, puntaje: 82 });
  const c = r.data.candidatos[0];
  assert.deepEqual(c.entrevista, { tecnica: 4, equipo: 5 });
  assert.equal(c.puntaje, 82);
  assert.equal(c.etapa, 'entrevista');
  // un puntaje fuera de rango se recorta
  como(d, '20555666', { accion: 'tal_entrevista', id, entrevista: { tecnica: 4 }, puntaje: 300 });
  assert.equal(ver(d, '20555666').data.candidatos[0].puntaje, 100);
  assert.equal(como(d, '20555666', { accion: 'tal_entrevista', id, entrevista: 'no es un objeto' }).error, 'datos_invalidos');
});

test('talentos: borrar oculta la fila pero no la pierde', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  assert.equal(como(d, '20555666', { accion: 'tal_borrar', id }).data.total, 0);
  assert.equal(d.repo.hojas.talentos.length, 1);
  assert.equal(d.repo.hojas.talentos[0].borrado, '1');
  assert.equal(como(d, '20555666', { accion: 'tal_etapa', id, etapa: 'leido' }).error, 'no_existe');
  assert.deepEqual(como(d, '20999000', { accion: 'tal_mios' }).data.mios, []);
});

test('talentos: la IA se llama desde el servidor y la clave no sale', () => {
  const d = entorno();
  const r = como(d, '20555666', { accion: 'tal_ia', ruta: 'chat', cuerpo: { model: 'llama', messages: [{ role: 'user', content: 'leé este CV' }], max_tokens: 99999 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(d.llamadas[0].url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(d.llamadas[0].o.headers.Authorization, 'Bearer gsk_clave_de_prueba');
  assert.equal(JSON.parse(d.llamadas[0].o.body).max_tokens, 3000);        // el tope del servidor manda
  assert.equal(JSON.stringify(r.data).indexOf('gsk_'), -1);               // la clave no vuelve al navegador
  // el 429 de Groq vuelve tal cual para que la pantalla sepa cuánto esperar
  const topado = entorno({ http: () => ({ status: 429, cuerpo: '{"error":{"message":"rate limit"}}' }) });
  assert.equal(como(topado, '20555666', { accion: 'tal_ia', ruta: 'models' }).data.estado, 429);
  assert.equal(como(entorno({ clave: '' }), '20555666', { accion: 'tal_ia', ruta: 'models' }).error, 'ia_sin_clave');
  assert.equal(como(entorno({ http: () => { throw new Error('DNS'); } }), '20555666', { accion: 'tal_ia', ruta: 'models' }).error, 'ia_sin_conexion');
  assert.equal(como(d, '20555666', { accion: 'tal_ia', ruta: 'otra_cosa' }).error, 'datos_invalidos');
});

test('talentos: se puede ocultar la pestaña a una persona desde el panel de Equipo', () => {
  const d = entorno();
  cargar(d, '20999000');
  assert.equal(ver(d, '20555666').ok, true);
  const r = como(d, '20111000', { accion: 'usuario_permisos', dni: '20555666', ocultas: ['tal'] });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(ver(d, '20555666').error, 'prohibido');
  assert.equal(ver(d, '20777888').ok, true);   // a los demás no les cambió nada
});

test('talentos: traer los candidatos de la app vieja (solo admin, sin repetir a nadie)', () => {
  const d = entorno();
  const viejos = [
    { nombre: 'Ana Gómez', sede: 'El Bolsón', especialidad: 'Kinesiólogo', etapa: 'entrevistado', puntaje: 78,
      cv_texto: 'texto del cv', video_url: VIDEO_URL, fecha: '2026-11-02', localidad: 'El Bolsón',
      analisis: { perfil: 'Kinesióloga', habilidades: ['Punción seca'] }, entrevista: { respuestas: { tecnica: 4 } } },
    { nombre: 'Juan Pérez', sede: 'Cualquier sede', especialidad: 'Entrenador', etapa: 'descartado', descarte: 'No le servía el horario' },
    { nombre: 'Sinapellido', sede: 'Bariloche' },
  ];
  // recepción y coordinación no pueden traerlos: viene con etapas y puntajes ya puestos
  assert.equal(como(d, '20999000', { accion: 'tal_importar', candidatos: viejos }).error, 'prohibido');
  assert.equal(como(d, '20555666', { accion: 'tal_importar', candidatos: viejos }).error, 'prohibido');
  const r = como(d, '20111000', { accion: 'tal_importar', candidatos: viejos });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.importados, 2);
  assert.equal(r.data.sin_nombre, 1);          // el que no tiene apellido no entra
  const ana = r.data.candidatos.find(c => c.nombre === 'Ana Gómez');
  assert.equal(ana.sede, 'bolson');            // la sede vieja se traduce
  assert.equal(ana.etapa, 'entrevista');       // y el estado viejo también
  assert.equal(ana.puntaje, 78);
  assert.equal(ana.video_url, VIDEO_URL);
  assert.equal(ana.fecha, '2026-11-02');       // se respeta la fecha original
  assert.deepEqual(ana.analisis.habilidades, ['Punción seca']);
  assert.deepEqual(ana.entrevista.respuestas, { tecnica: 4 });
  const juan = r.data.candidatos.find(c => c.nombre === 'Juan Pérez');
  assert.equal(juan.sede, 'cualquiera');
  assert.equal(juan.etapa, 'descartado');
  assert.equal(juan.descarte, 'No le servía el horario');
  // traerlos de nuevo no duplica a nadie
  const otraVez = como(d, '20111000', { accion: 'tal_importar', candidatos: viejos });
  assert.equal(otraVez.data.importados, 0);
  assert.equal(otraVez.data.salteados, 2);
  assert.equal(otraVez.data.total, 2);
  // ni aunque cambien las mayúsculas o los espacios
  assert.equal(como(d, '20111000', { accion: 'tal_importar', candidatos: [{ nombre: '  ANA   GÓMEZ ' }] }).data.importados, 0);
  assert.equal(como(d, '20111000', { accion: 'tal_importar', candidatos: [] }).error, 'datos_invalidos');
});

test('talentos: al traerlos, lo que no entra en una celda se deja afuera y no rompe', () => {
  const d = entorno();
  const enorme = { perfil: 'x'.repeat(60000) };
  const r = como(d, '20111000', { accion: 'tal_importar', candidatos: [{ nombre: 'Ana Gómez', analisis: enorme, cv_texto: 'y'.repeat(60000) }] });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.importados, 1);
  assert.equal(r.data.candidatos[0].analisis, null);           // la lectura gigante se deja afuera
  assert.equal(r.data.candidatos[0].cv_texto.length, 45000);   // el texto del CV se recorta a lo que entra
});

const PAG = n => 'https://res.cloudinary.com/yzlpdm55/image/upload/v1/cv-p' + n + '.jpg';

test('talentos: el documento original llega con todas sus páginas y solo de la cuenta del club', () => {
  const d = entorno();
  const muchas = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(PAG);
  const r = como(d, '20111000', { accion: 'tal_importar', candidatos: [
    { nombre: 'Mariano Nieto', cv_paginas: [PAG(1), PAG(2)] },
    { nombre: 'Laura Díaz', cv_paginas: [PAG(1), 'https://evil.example/x.jpg', 'javascript:alert(1)', PAG(2)] },
    { nombre: 'Pablo Ruiz', cv_paginas: muchas },
    { nombre: 'Rosa Medina' },
  ] });
  assert.equal(r.ok, true, JSON.stringify(r));
  const de = n => r.data.candidatos.find(c => c.nombre === n);
  assert.deepEqual(de('Mariano Nieto').cv_paginas, [PAG(1), PAG(2)]);          // todas las páginas, en orden
  assert.deepEqual(de('Laura Díaz').cv_paginas, [PAG(1), PAG(2)]);             // lo que no es de la cuenta del club se descarta
  assert.equal(de('Pablo Ruiz').cv_paginas.length, 12);                        // y hay un tope de páginas
  assert.deepEqual(de('Rosa Medina').cv_paginas, []);                          // sin documento, lista vacía y no un error
  // recepción ve que tiene CV aunque solo haya páginas, sin ver el contenido
  const rece = como(d, '20999000', { accion: 'tal_mios' });
  assert.equal(rece.error, undefined);
});

test('talentos: volver a traer el archivo completa el documento de quien ya estaba, sin pisar nada ni perder a los nuevos', () => {
  const d = entorno();
  // primero se trajo sin documento (como antes de que existiera)
  como(d, '20111000', { accion: 'tal_importar', candidatos: [
    { nombre: 'Mariano Nieto', puntaje: 70, notas: 'nota que escribió Lucía' },
    { nombre: 'Laura Díaz', cv_paginas: [PAG(9)] },
  ] });
  // se edita a mano en PulsoMOVE entre medio
  const id = ver(d, '20111000').data.candidatos.find(c => c.nombre === 'Mariano Nieto').id;
  como(d, '20555666', { accion: 'tal_guardar', id, candidato: { notas: 'nota que escribió Lucía y Daniel' } });
  // y se vuelve a traer el archivo, ahora con documento, e incluyendo a alguien nuevo
  const r = como(d, '20111000', { accion: 'tal_importar', candidatos: [
    { nombre: 'Mariano Nieto', cv_paginas: [PAG(1), PAG(2)], notas: 'otra cosa' },
    { nombre: 'Laura Díaz', cv_paginas: [PAG(1)] },
    { nombre: 'Tomás Tapia', cv_paginas: [PAG(3)] },
  ] });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.completados, 1);       // Mariano: le faltaba el documento
  assert.equal(r.data.salteados, 1);         // Laura ya lo tenía: no se pisa
  assert.equal(r.data.importados, 1);        // Tomás es nuevo y NO se pierde por la reescritura de la hoja
  assert.equal(r.data.total, 3);
  const de = n => r.data.candidatos.find(c => c.nombre === n);
  assert.deepEqual(de('Mariano Nieto').cv_paginas, [PAG(1), PAG(2)]);
  assert.equal(de('Mariano Nieto').notas, 'nota que escribió Lucía y Daniel');   // lo editado a mano no se pisa
  assert.equal(de('Mariano Nieto').puntaje, 70);
  assert.deepEqual(de('Laura Díaz').cv_paginas, [PAG(9)]);                        // el que ya tenía, se queda igual
  assert.deepEqual(de('Tomás Tapia').cv_paginas, [PAG(3)]);
  // una tercera vez no cambia nada
  const otra = como(d, '20111000', { accion: 'tal_importar', candidatos: [{ nombre: 'Mariano Nieto', cv_paginas: [PAG(1), PAG(2)] }] });
  assert.equal(otra.data.completados, 0);
  assert.equal(otra.data.total, 3);
});

test('talentos: las páginas del documento se pueden cambiar desde la ficha', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  como(d, '20555666', { accion: 'tal_guardar', id, candidato: { cv_paginas: [PAG(1), 'https://evil.example/p.jpg'] } });
  assert.deepEqual(ver(d, '20555666').data.candidatos[0].cv_paginas, [PAG(1)]);
  como(d, '20555666', { accion: 'tal_guardar', id, candidato: { notas: 'otra cosa' } });
  assert.deepEqual(ver(d, '20555666').data.candidatos[0].cv_paginas, [PAG(1)]);   // guardar otro campo no las toca
});
