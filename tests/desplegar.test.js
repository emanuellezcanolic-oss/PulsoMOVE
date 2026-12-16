// desplegar-backend.js: sube el backend y actualiza EL MISMO despliegue. Se prueba con un «npx» de mentira (no toca Google)
// y un servidor local que contesta «datos_invalidos» (backend viejo) hasta que se actualiza el despliegue, y «sin_sesion» después.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'desplegar-backend.js');
const ID = 'AKfycbTESTIDdelDespliegue123';
const saltear = process.platform === 'win32' ? 'el npx de mentira es un script de bash' : false;

// Una carpeta de PulsoMOVE de mentira, con lo mínimo que el script mira
function carpeta({ clasp = true, ignore = '**/**\n!Talentos.js\n', talentos = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulso-desplegar-'));
  fs.mkdirSync(path.join(dir, 'web')); fs.mkdirSync(path.join(dir, 'apps-script')); fs.mkdirSync(path.join(dir, 'bin'));
  fs.writeFileSync(path.join(dir, 'web', 'config.js'), "window.PULSO_URL = 'https://script.google.com/macros/s/" + ID + "/exec';\n");
  if (talentos) fs.writeFileSync(path.join(dir, 'apps-script', 'Talentos.js'), '// x\n');
  fs.writeFileSync(path.join(dir, '.claspignore'), ignore);
  if (clasp) fs.writeFileSync(path.join(dir, '.clasp.json'), '{}');
  fs.copyFileSync(SCRIPT, path.join(dir, 'desplegar-backend.js'));
  // npx de mentira: anota lo que le piden y se comporta según FAKE_*; «update-deployment» deja una marca que el servidor lee
  fs.writeFileSync(path.join(dir, 'bin', 'npx'), `#!/bin/bash
echo "$@" >> "$FAKE_LOG"
case "$*" in
  *push*) if [ "$FAKE_PUSH" = "falla" ]; then echo "Error: no hay credenciales, corré clasp login"; exit 1; fi
          echo "└─ apps-script/Talentos.js"; echo "Pushed 24 files."; exit 0;;
  *update-deployment*) if [ "$FAKE_UPDATE" = "falla" ]; then echo "Error: despliegue inexistente"; exit 1; fi
          [ "$FAKE_QUEDA_VIEJO" = "1" ] || touch "$FAKE_MARCA"; echo "Updated deployment"; exit 0;;
esac
exit 0
`, { mode: 0o755 });
  return dir;
}

// El servidor de mentira: viejo hasta que existe la marca (que deja el «update-deployment» del npx de mentira)
function servidor(marca) {
  return new Promise(listo => {
    const s = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: fs.existsSync(marca) ? 'sin_sesion' : 'datos_invalidos' }));
    });
    s.listen(0, '127.0.0.1', () => listo({ s, url: 'http://127.0.0.1:' + s.address().port + '/macros/s/' + ID + '/exec' }));
  });
}

async function correr(dir, { url, marca, extra = {} }) {
  const log = path.join(dir, 'npx.log');
  fs.writeFileSync(log, '');
  // async: el servidor de mentira vive en este mismo proceso y no puede estar bloqueado mientras el script le pregunta
  const r = await new Promise(listo => {
    const h = require('child_process').spawn('node', ['desplegar-backend.js'], {
      cwd: dir, env: { ...process.env, PATH: path.join(dir, 'bin') + path.delimiter + process.env.PATH, PULSO_URL_PRUEBA: url, PULSO_PRUEBA_RAPIDA: '1', FAKE_LOG: log, FAKE_MARCA: marca, ...extra },
    });
    let salida = '';
    h.stdout.on('data', d => { salida += d; }); h.stderr.on('data', d => { salida += d; });
    h.on('close', codigo => listo({ codigo, salida }));
  });
  return { ...r, llamadas: fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) };
}

test('desplegar: sube, actualiza el MISMO despliegue y confirma que el servidor quedó al día', { skip: saltear }, async () => {
  const dir = carpeta(); const marca = path.join(dir, 'marca');
  const { s, url } = await servidor(marca);
  try {
    const r = await correr(dir, { url, marca });
    assert.equal(r.codigo, 0, r.salida);
    if (process.env.VER) console.log(r.salida);
    assert.match(r.salida, /Listo: el servidor de Google ya tiene los documentos/);
    assert.match(r.salida, /autorizarDrive/);                                   // y dice qué falta después
    assert.equal(r.llamadas.length, 2, r.llamadas.join(' | '));
    assert.match(r.llamadas[0], /@google\/clasp@3\.4\.1 push --force/);
    // el id del despliegue sale de la URL de web/config.js: no se adivina ni se busca
    assert.match(r.llamadas[1], new RegExp('update-deployment ' + ID + ' --description PulsoMOVE-Talentos-documentos-\\d{4}-\\d{2}-\\d{2}'));
    assert.ok(!r.llamadas.some(l => /create-deployment|deploy(?!ment)/.test(l.replace('update-deployment', ''))), 'no crea despliegues nuevos');
  } finally { s.close(); }
});

test('desplegar: si el servidor ya está al día no sube nada', { skip: saltear }, async () => {
  const dir = carpeta(); const marca = path.join(dir, 'marca'); fs.writeFileSync(marca, '');
  const { s, url } = await servidor(marca);
  try {
    const r = await correr(dir, { url, marca });
    assert.equal(r.codigo, 0, r.salida);
    assert.match(r.salida, /El servidor ya tiene los documentos\. No hay nada que subir/);
    assert.deepEqual(r.llamadas, []);
  } finally { s.close(); }
});

test('desplegar: se frena antes de tocar Google si algo falta, y dice qué', { skip: saltear }, async () => {
  const casos = [
    [{ clasp: false }, /Falta el archivo \.clasp\.json/],
    [{ ignore: '**/**\n!Api.js\n' }, /\.claspignore no habilita Talentos\.js/],
    [{ talentos: false }, /Falta apps-script\/Talentos\.js/],
  ];
  for (const [opciones, mensaje] of casos) {
    const dir = carpeta(opciones); const marca = path.join(dir, 'marca');
    const { s, url } = await servidor(marca);
    try {
      const r = await correr(dir, { url, marca });
      assert.equal(r.codigo, 1, r.salida);
      assert.match(r.salida, mensaje);
      assert.match(r.salida, /No se cambió nada en Google/);
      assert.deepEqual(r.llamadas, [], 'no llamó a clasp');
    } finally { s.close(); }
  }
});

test('desplegar: si clasp falla al subir, no toca el despliegue y explica el ingreso', { skip: saltear }, async () => {
  const dir = carpeta(); const marca = path.join(dir, 'marca');
  const { s, url } = await servidor(marca);
  try {
    const r = await correr(dir, { url, marca, extra: { FAKE_PUSH: 'falla' } });
    assert.equal(r.codigo, 1);
    assert.match(r.salida, /clasp no pudo subir el código/);
    assert.match(r.salida, /clasp@3\.4\.1 login/);
    assert.equal(r.llamadas.length, 1);                                         // solo el push: el despliegue no se tocó
    assert.ok(!fs.existsSync(marca));
  } finally { s.close(); }
});

test('desplegar: si falla actualizar el despliegue, avisa que NO cree uno nuevo', { skip: saltear }, async () => {
  const dir = carpeta(); const marca = path.join(dir, 'marca');
  const { s, url } = await servidor(marca);
  try {
    const r = await correr(dir, { url, marca, extra: { FAKE_UPDATE: 'falla' } });
    assert.equal(r.codigo, 1);
    assert.match(r.salida, /NO crees un despliegue nuevo/);
  } finally { s.close(); }
});

test('desplegar: si el servidor sigue viejo después de actualizar, no dice que salió bien', { skip: saltear }, async () => {
  const dir = carpeta(); const marca = path.join(dir, 'marca');
  const { s, url } = await servidor(marca);
  try {
    const r = await correr(dir, { url, marca, extra: { FAKE_QUEDA_VIEJO: '1' } });
    assert.equal(r.codigo, 1);
    assert.match(r.salida, /el servidor sigue desactualizado/);
    assert.doesNotMatch(r.salida, /✅ Listo/);
  } finally { s.close(); }
});

test('desplegar: sin conexión a Google lo sube igual y manda a comprobar desde la pantalla', { skip: saltear }, async () => {
  const dir = carpeta(); const marca = path.join(dir, 'marca');
  const r = await correr(dir, { url: 'http://127.0.0.1:1/macros/s/' + ID + '/exec', marca });
  assert.equal(r.codigo, 0, r.salida);
  assert.match(r.salida, /no pude comprobarlo/);
  assert.match(r.salida, /Revisar documentos/);
  assert.equal(r.llamadas.length, 2);
});
