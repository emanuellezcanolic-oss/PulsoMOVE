#!/usr/bin/env node
// PulsoMOVE · sube el backend (apps-script/) a Google y deja el despliegue que ya está en uso al día. Un solo comando:
//
//     node desplegar-backend.js          (o doble clic en desplegar-backend.bat, en Windows)
//
// Hace lo que antes eran seis pasos a mano y se podían hacer mal:
//   1. trae lo último del repositorio (si no, se subiría código viejo),
//   2. comprueba que Talentos.js esté habilitado para subirse (.claspignore es una lista blanca: si falta, no se sube y nadie avisa),
//   3. sube todo con clasp,
//   4. actualiza EL MISMO despliegue que usa la web. Su id es el tramo de la URL de web/config.js, así que no hay que buscarlo ni
//      adivinarlo, y nunca se crea uno nuevo: otro despliegue sería otra URL y PulsoMOVE entero dejaría de andar,
//   5. pregunta al servidor si ya conoce las acciones nuevas y lo dice con palabras claras.
// Se puede repetir las veces que haga falta: si el servidor ya está al día, no toca nada.
//
// No guarda ni muestra ninguna clave. Necesita .clasp.json en esta carpeta (lo deja la instalación; está en .gitignore).

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const RAIZ = __dirname;
const CLASP = '@google/clasp@3.4.1';
// el servidor a veces tarda unos segundos en tomar el despliegue nuevo (PULSO_PRUEBA_RAPIDA existe solo para las pruebas)
const ESPERAS_MS = process.env.PULSO_PRUEBA_RAPIDA ? [0, 30, 30] : [0, 6000, 12000];

const linea = t => console.log(t);
const titulo = t => console.log('\n▶ ' + t);

function parar(mensaje) {
  console.error('\n❌ ' + mensaje);
  console.error('\nNo se cambió nada en Google. Cuando lo resuelvas, volvé a correr este mismo comando.');
  process.exit(1);
}

// npx en Windows es npx.cmd y necesita shell; los argumentos de abajo no llevan espacios para que eso no los rompa
function correr(comando, args) {
  const r = spawnSync(comando, args, { cwd: RAIZ, encoding: 'utf8', shell: process.platform === 'win32' });
  return { ok: r.status === 0, salida: ((r.stdout || '') + (r.stderr || '')).trim(), error: r.error };
}

const clasp = args => correr('npx', ['--yes', CLASP].concat(args));
const dormir = ms => new Promise(listo => setTimeout(listo, ms));

// La URL del servidor: lo que la web usa de verdad. PULSO_URL_PRUEBA existe solo para poder probar este script sin tocar Google.
function leerUrl() {
  if (process.env.PULSO_URL_PRUEBA) return process.env.PULSO_URL_PRUEBA;
  const f = path.join(RAIZ, 'web', 'config.js');
  if (!fs.existsSync(f)) parar('No encuentro web/config.js. ¿Estás en la carpeta de PulsoMOVE?');
  const m = /https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec/.exec(fs.readFileSync(f, 'utf8'));
  if (!m) parar('No encuentro la dirección del servidor en web/config.js.');
  return m[0];
}

function idDeDespliegue(url) {
  const m = /\/macros\/s\/([A-Za-z0-9_-]+)\/exec/.exec(url);
  return m ? m[1] : null;
}

// Le pregunta al servidor por una acción que solo existe en el backend nuevo. Sin sesión, un servidor al día contesta
// «sin_sesion» (conoce la acción pero no sabe quién pregunta); uno viejo contesta «datos_invalidos» (no la conoce).
async function estadoDelServidor(url) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'tal_doc_estado' }), redirect: 'follow' });
    const j = await r.json();
    if (j && j.error === 'sin_sesion') return 'al_dia';
    if (j && j.error === 'datos_invalidos') return 'viejo';
    return 'raro:' + JSON.stringify(j).slice(0, 120);
  } catch (e) {
    return 'sin_red:' + (e && e.message ? e.message : e);
  }
}

async function esperarAlDia(url) {
  let ultimo = '';
  for (const ms of ESPERAS_MS) {
    if (ms) { linea('   …esperando ' + ms / 1000 + ' segundos a que Google tome el cambio'); await dormir(ms); }
    ultimo = await estadoDelServidor(url);
    if (ultimo === 'al_dia' || ultimo.startsWith('sin_red')) return ultimo;
  }
  return ultimo;
}

(async () => {
  linea('PulsoMOVE · subir el backend a Google');

  if (typeof fetch !== 'function') parar('Esta computadora tiene un Node muy viejo. Actualizalo desde https://nodejs.org (la versión recomendada) y volvé a correr esto.');

  const url = leerUrl();
  const id = idDeDespliegue(url);
  if (!id) parar('La dirección del servidor no tiene el formato esperado: ' + url);

  titulo('1/5 Traigo lo último del repositorio');
  if (fs.existsSync(path.join(RAIZ, '.git'))) {
    const g = correr('git', ['pull', '--ff-only']);
    if (!g.ok) parar('No pude traer lo último del repositorio:\n' + g.salida + '\n\nSi tenés cambios propios sin guardar en esta carpeta, resolvelos y volvé a correr esto. Si no, subiría código viejo.');
    linea('   ' + (g.salida.split('\n').pop() || 'listo'));
  } else {
    linea('   (esta carpeta no es un repositorio de git: se sube tal cual está)');
  }

  titulo('2/5 Compruebo que estén los archivos nuevos');
  if (!fs.existsSync(path.join(RAIZ, 'apps-script', 'Talentos.js'))) parar('Falta apps-script/Talentos.js. La carpeta está desactualizada.');
  const ignore = fs.existsSync(path.join(RAIZ, '.claspignore')) ? fs.readFileSync(path.join(RAIZ, '.claspignore'), 'utf8') : '';
  if (!/^!Talentos\.js\s*$/m.test(ignore)) parar('.claspignore no habilita Talentos.js: clasp no lo subiría y no avisaría. La carpeta está desactualizada.');
  if (!fs.existsSync(path.join(RAIZ, '.clasp.json'))) {
    parar('Falta el archivo .clasp.json: esta carpeta no está conectada a tu proyecto de Google.\n'
      + 'Lo deja la instalación original. Si lo perdiste, se vuelve a crear con «npx ' + CLASP + ' login» y «npx ' + CLASP + ' clone <id del script>» (el id está en la URL del editor de Apps Script).');
  }
  linea('   todo en orden');

  titulo('3/5 Pregunto cómo está el servidor ahora');
  const antes = await estadoDelServidor(url);
  if (antes === 'al_dia') {
    linea('   ✅ El servidor ya tiene los documentos. No hay nada que subir.');
    linea('\nSiguiente paso: en el editor de Apps Script ejecutá la función «autorizarDrive» (una sola vez) y tocá «Permitir».');
    linea('Después, en PulsoMOVE, Talentos → «🔎 Revisar documentos».');
    return;
  }
  linea(antes === 'viejo' ? '   está desactualizado (como se esperaba): lo actualizo' : '   no pude saberlo (' + antes + '): sigo igual');

  titulo('4/5 Subo el backend a Google');
  const push = clasp(['push', '--force']);
  linea(push.salida.split('\n').slice(-8).map(l => '   ' + l).join('\n'));
  if (!push.ok) {
    parar('clasp no pudo subir el código.\n' + (/login|auth|credential|token/i.test(push.salida)
      ? 'Parece un problema de ingreso. Corré «npx ' + CLASP + ' login», elegí tu cuenta de Google y volvé a correr esto.'
      : 'Mirá el mensaje de arriba.'));
  }
  if (!/Talentos/.test(push.salida)) linea('   ⚠️ La salida no nombra Talentos.js. No es seguro que se haya subido: la comprobación del final lo confirma.');

  titulo('5/5 Actualizo el despliegue que usa la web (el mismo, no uno nuevo)');
  const fecha = new Date().toISOString().slice(0, 10);
  const dep = clasp(['update-deployment', id, '--description', 'PulsoMOVE-Talentos-documentos-' + fecha]);
  linea(dep.salida.split('\n').slice(-6).map(l => '   ' + l).join('\n'));
  if (!dep.ok) parar('clasp no pudo actualizar el despliegue ' + id.slice(0, 12) + '…\nMirá el mensaje de arriba. NO crees un despliegue nuevo: cambiaría la dirección y PulsoMOVE dejaría de funcionar.');

  titulo('Compruebo que el servidor ya los tenga');
  const despues = await esperarAlDia(url);
  if (despues === 'al_dia') {
    linea('\n✅ Listo: el servidor de Google ya tiene los documentos.');
    linea('\nQuedan dos cosas, las dos en el navegador:');
    linea('  1. En el editor de Apps Script ejecutá la función «autorizarDrive» (una sola vez) y tocá «Permitir».');
    linea('  2. En PulsoMOVE: Talentos → «🔎 Revisar documentos». Tienen que salir dos tildes verdes.');
  } else if (despues.startsWith('sin_red')) {
    linea('\n⚠️ Se subió, pero desde esta computadora no pude comprobarlo (' + despues.slice(8) + ').');
    linea('Comprobalo en PulsoMOVE: Talentos → «🔎 Revisar documentos».');
  } else if (despues === 'viejo') {
    parar('Se subió el código, pero el servidor sigue desactualizado.\nEl despliegue que se actualizó (' + id.slice(0, 12) + '…) no parece ser el que atiende la dirección de web/config.js. Avisá y lo revisamos.');
  } else {
    linea('\n⚠️ Se subió, pero el servidor contestó algo inesperado: ' + despues + '\nProbá en PulsoMOVE: Talentos → «🔎 Revisar documentos».');
  }
})();
