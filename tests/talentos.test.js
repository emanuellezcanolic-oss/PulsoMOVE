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

test('talentos: la ficha no puede pisar las páginas del documento', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  como(d, '20555666', { accion: 'tal_guardar', id, candidato: { cv_paginas: [PAG(1)], notas: 'otra cosa' } });
  const c = ver(d, '20555666').data.candidatos[0];
  assert.equal(c.notas, 'otra cosa');
  assert.deepEqual(c.cv_paginas, []);      // lo demás se guarda; las páginas no se tocan desde acá
});

// ---------- documentos guardados en Drive ----------
const FOTO = (txt, mime) => (mime || 'image/jpeg').replace(/^/, 'data:') + ';base64,' + Buffer.from(txt).toString('base64');
const subir = (d, dni, id, n, datos) => como(d, dni, { accion: 'tal_doc_subir', id, n, datos: datos === undefined ? FOTO('pagina ' + n) : datos });

test('documentos: se suben en orden, se ven con el contenido exacto y el id de Drive nunca sale', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  assert.equal(subir(d, '20999000', id, 0).data.paginas, 1);      // la recepcionista que lo cargó puede subir
  assert.equal(subir(d, '20555666', id, 1).data.paginas, 2);      // y coordinación también
  const lista = ver(d, '20555666').data;
  assert.deepEqual(lista.candidatos[0].cv_paginas, ['drive', 'drive']);
  assert.equal(JSON.stringify(lista).indexOf('ARCHIVO'), -1);    // el id del archivo no viaja a la pantalla
  const p0 = como(d, '20555666', { accion: 'tal_doc_ver', id, n: 0 });
  assert.equal(p0.ok, true, JSON.stringify(p0));
  assert.equal(p0.data.datos, FOTO('pagina 0'));                 // vuelve exactamente lo que se subió
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id, n: 1 }).data.datos, FOTO('pagina 1'));
  assert.equal(Object.keys(d.archivos.guardados).length, 2);
  // los tres formatos de imagen sirven
  assert.equal(subir(d, '20555666', id, 2, FOTO('x', 'image/png')).ok, true);
  assert.equal(subir(d, '20555666', id, 3, FOTO('x', 'image/webp')).ok, true);
  // recepción cuenta al candidato como «con CV» aunque solo tenga páginas, sin ver nada más
  assert.equal(como(d, '20999000', { accion: 'tal_mios' }).data.mios[0].con_cv, true);
});

test('documentos: subir una página que ya existe la reemplaza y borra el archivo viejo', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  subir(d, '20555666', id, 0, FOTO('version vieja'));
  subir(d, '20555666', id, 0, FOTO('version nueva'));
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id, n: 0 }).data.datos, FOTO('version nueva'));
  assert.equal(Object.keys(d.archivos.guardados).length, 1);     // no quedan archivos huérfanos en Drive
  assert.equal(ver(d, '20555666').data.candidatos[0].cv_paginas.length, 1);
});

test('documentos: quién puede subir y quién puede ver', () => {
  const d = entorno();
  const mio = cargar(d, '20999000', { nombre: 'Ana Gómez' }).data.id;
  const ajeno = cargar(d, '20999002', { nombre: 'Juan Pérez' }).data.id;
  assert.equal(subir(d, '20999000', ajeno, 0).error, 'prohibido');   // una recepcionista no toca lo que cargó otra
  assert.equal(subir(d, '20222000', mio, 0).error, 'prohibido');     // un profe no entra
  assert.equal(subir(d, '20999000', mio, 0).ok, true);
  // ver el documento: solo quien ve todo. Recepción solo carga.
  assert.equal(como(d, '20999000', { accion: 'tal_doc_ver', id: mio, n: 0 }).error, 'prohibido');
  assert.equal(como(d, '20222000', { accion: 'tal_doc_ver', id: mio, n: 0 }).error, 'prohibido');
  ['20555666', '20777888', '20111000'].forEach(dni => assert.equal(como(d, dni, { accion: 'tal_doc_ver', id: mio, n: 0 }).ok, true, dni));
  // y si se le oculta la pestaña a alguien, tampoco ve los documentos por la puerta de atrás
  como(d, '20111000', { accion: 'usuario_permisos', dni: '20555666', ocultas: ['tal'] });
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id: mio, n: 0 }).error, 'prohibido');
});

test('documentos: solo entran imágenes bien formadas y de tamaño razonable', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  const malo = datos => subir(d, '20999000', id, 0, datos).error;
  assert.equal(malo(FOTO('x', 'image/gif')), 'datos_invalidos');
  assert.equal(malo(FOTO('x', 'application/pdf')), 'datos_invalidos');
  assert.equal(malo(FOTO('x', 'image/svg+xml')), 'datos_invalidos');         // un SVG puede llevar scripts
  assert.equal(malo('data:image/jpeg;base64,esto no es base64!!'), 'datos_invalidos');
  assert.equal(malo('https://evil.example/x.jpg'), 'datos_invalidos');
  assert.equal(malo(''), 'datos_invalidos');
  assert.equal(malo(null), 'datos_invalidos');
  assert.equal(malo({ no: 'texto' }), 'datos_invalidos');
  assert.equal(malo('data:image/jpeg;base64,' + 'A'.repeat(1500004)), 'datos_invalidos');   // pasa el tope
  assert.equal(Object.keys(d.archivos.guardados).length, 0);                 // nada de eso llegó a Drive
  // número de página inválido, o con huecos
  [-1, 1.5, 'x', 12, 99, null].forEach(n => assert.equal(subir(d, '20999000', id, n).error, 'datos_invalidos', String(n)));
  assert.equal(subir(d, '20999000', id, 1).error, 'datos_invalidos');         // la 2 sin la 1: no quedan huecos
  assert.equal(subir(d, '20999000', 'tal-noexiste', 0).error, 'no_existe');
});

test('documentos: nadie puede pedir un archivo que no sea de ese candidato', () => {
  const d = entorno();
  const a = cargar(d, '20999000', { nombre: 'Ana Gómez' }).data.id;
  const b = cargar(d, '20999002', { nombre: 'Juan Pérez' }).data.id;
  subir(d, '20555666', a, 0, FOTO('doc de Ana'));
  // Juan no tiene páginas: por más que se pida, no aparece el archivo de Ana
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id: b, n: 0 }).error, 'no_existe');
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id: a, n: 5 }).error, 'no_existe');
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id: a, n: -1 }).error, 'no_existe');
  // un id de Drive escrito a mano, desde cualquier puerta, no entra: ni al importar ni al guardar
  const idDrive = Object.keys(d.archivos.guardados)[0];
  como(d, '20111000', { accion: 'tal_importar', candidatos: [{ nombre: 'Rosa Medina', cv_paginas: ['drive:' + idDrive, 'drive:ARCHIVOAJENO123456'] }] });
  como(d, '20555666', { accion: 'tal_guardar', id: b, candidato: { cv_paginas: ['drive:' + idDrive] } });
  const todos = ver(d, '20555666').data.candidatos;
  assert.deepEqual(todos.find(c => c.nombre === 'Rosa Medina').cv_paginas, []);
  assert.deepEqual(todos.find(c => c.id === b).cv_paginas, []);
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id: todos.find(c => c.nombre === 'Rosa Medina').id, n: 0 }).error, 'no_existe');
});

test('documentos: una página que es un link de Cloudinary no se pide a Drive, y un archivo borrado a mano no rompe nada', () => {
  const d = entorno();
  const id = como(d, '20111000', { accion: 'tal_importar', candidatos: [{ nombre: 'Mariano Nieto', cv_paginas: [PAG(1)] }] }).data.candidatos[0].id;
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id, n: 0 }).error, 'no_existe');   // ese se muestra directo con su link
  const id2 = cargar(d, '20999000').data.id;
  subir(d, '20999000', id2, 0);
  // se simula que alguien lo borró de Drive a mano
  const real = d.archivos.leer; d.archivos.leer = () => { throw new Error('File not found'); };
  assert.equal(como(d, '20555666', { accion: 'tal_doc_ver', id: id2, n: 0 }).error, 'no_existe');
  d.archivos.leer = real;
  // y sin Drive configurado el servidor lo dice como error interno, no como «datos inválidos»
  const sin = entorno(); sin.archivos = undefined;
  const id3 = cargar(sin, '20999000').data.id;
  assert.equal(subir(sin, '20999000', id3, 0).error, 'interno');
});

test('documentos: el revisor prueba Drive de verdad y dice qué falta, solo para administración', () => {
  const d = entorno();
  const id = cargar(d, '20999000').data.id;
  cargar(d, '20999000', { nombre: 'Juan Pérez' });
  subir(d, '20999000', id, 0);
  assert.equal(como(d, '20555666', { accion: 'tal_doc_estado' }).error, 'prohibido');    // coordinación no
  assert.equal(como(d, '20999000', { accion: 'tal_doc_estado' }).error, 'prohibido');    // recepción tampoco
  const r = como(d, '20111000', { accion: 'tal_doc_estado' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual([r.data.candidatos, r.data.con_documento, r.data.drive.ok], [2, 1, true]);
  assert.equal(Object.keys(d.archivos.guardados).length, 1);        // la prueba no deja su imagen en Drive: solo queda la página real
  // Drive sin autorizar: se devuelve el mensaje de Google tal cual, no un error genérico
  const sinPermiso = entorno();
  sinPermiso.archivos.guardar = () => { throw new Error('Se necesita autorización para realizar esta acción.'); };
  const e1 = como(sinPermiso, '20111000', { accion: 'tal_doc_estado' });
  assert.equal(e1.ok, true);
  assert.equal(e1.data.drive.ok, false);
  assert.match(e1.data.drive.detalle, /Se necesita autorización/);
  // se puede guardar pero no leer: también se dice
  const sinLeer = entorno();
  sinLeer.archivos.leer = () => { throw new Error('No se encontró el archivo'); };
  assert.match(como(sinLeer, '20111000', { accion: 'tal_doc_estado' }).data.drive.detalle, /No se encontró/);
  assert.equal(Object.keys(sinLeer.archivos.guardados).length, 0);   // y aun así se limpia lo que se guardó
  // servidor sin almacenamiento
  const sin = entorno(); sin.archivos = undefined;
  assert.equal(como(sin, '20111000', { accion: 'tal_doc_estado' }).data.drive.ok, false);
});

test('talentos: volver a traer completa la entrevista sin pisar lo que ya se escribió en PulsoMOVE', () => {
  const d = entorno();
  const traer = c => como(d, '20111000', { accion: 'tal_importar', candidatos: [c] });
  traer({ nombre: 'Ana Gómez', entrevista: { respuestas: { b0q0: 4 }, nota: 'veredicto' } });
  const id = ver(d, '20555666').data.candidatos[0].id;
  como(d, '20555666', { accion: 'tal_entrevista', id, entrevista: { respuestas: { b0q0: 2 }, nota: 'veredicto', notas: 'escrita acá' } });
  const r = traer({ nombre: 'Ana Gómez', entrevista: { respuestas: { b0q0: 4, b0q1: 5 }, obs: { b0q0: 'puntual' }, seguimiento: { cv: true }, notas: 'vieja', proximo: '2026-12-20' } });
  assert.equal(r.data.completados, 1);
  const e = r.data.candidatos[0].entrevista;
  assert.deepEqual(e.respuestas, { b0q0: 2, b0q1: 5 });
  assert.deepEqual(e.obs, { b0q0: 'puntual' });
  assert.deepEqual(e.seguimiento, { cv: true });
  assert.equal(e.notas, 'escrita acá');
  assert.equal(e.proximo, '2026-12-20');
  // una tercera vez no cambia nada
  const otra = traer({ nombre: 'Ana Gómez', entrevista: { respuestas: { b0q1: 5 }, proximo: '2026-12-20' } });
  assert.equal(otra.data.completados, 0);
  assert.equal(otra.data.salteados, 1);
});
