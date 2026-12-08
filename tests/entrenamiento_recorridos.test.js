// Recorridos de campo dibujados y carga de un plan desde la PC (08/12/2026).
const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const M = require('../web/entrenamiento_motor.js');
const { repoFalso, depsFalsas, usuario, PROPS } = require('./repo_falso');

const BELEN = usuario({ dni: '20111222', nombre: 'Belén', roles: 'profe', sede: 'bolson' });
const entorno = () => depsFalsas({ repo: repoFalso({ usuarios: [BELEN] }), hoy: '2026-12-08', ahora: Date.parse('2026-12-08T15:00:00Z') });
const pedir = (d, u, req) => L.manejar({ ...req, token: L.manejar({ accion: 'login', dni: u.dni, pin: '4831' }, d).data.token }, d);
const SOCIO = { socio_id: '1001', sede: 'bolson', nombre: 'Persona De Prueba', nivel: '2' };

const TXT = ['# BASES', 'EC | movilidad', '', '# SEMANA 1 | 4 h | arrancamos', "DIA | A | 60' | Carrera", "PR | 20' | trote",
  'REC | Corte de 45° | 2 × 3 por lado | acel 8 60 45; acel 8 60 | apoyar con la pierna de afuera', "AF | 8' | suave"].join('\n');

test('la línea REC se lee, se dibuja con metros y ángulo, y sobrevive a la edición', () => {
  const f = M.parsearFicha(TXT);
  assert.equal(f.semanas[0].dias[0].rec.length, 1);
  const html = M.renderFicha(f);
  assert.match(html, /<svg[\s\S]*8 m[\s\S]*<\/svg>/);
  assert.match(html, />45°<\/text>/);
  assert.deepEqual(M.parsearFicha(M.fichaATexto(f)).semanas[0].dias[0].rec, f.semanas[0].dias[0].rec);
});

test('un tramo mal escrito se ignora y lo que escribe una persona no se ejecuta', () => {
  assert.deepEqual(M.parsearTramos('volar 8; acel x; constructor 5; <b>; freno 5 30'), [{ tipo: 'freno', m: 5, pct: 30, giro: 0, barrido: 0 }]);
  assert.equal(M.parsearTramos('trote~ 12 60 -90')[0].barrido, -90);
  const html = M.renderFicha(M.parsearFicha(TXT.replace('Corte de 45°', '<img src=x onerror=alert(1)>')));
  assert.ok(!html.includes('<img'));
});

test('la PC carga un plan con su clave: crea la ficha una vez y no repite el plan', () => {
  const d = entorno();
  L.manejar({ accion: 'cargar_socios_move', clave: PROPS.CLAVE_CARGA, filas: [SOCIO] }, d);
  const cargar = (extra) => L.manejar({ accion: 'cargar_plan_entrenamiento', clave: PROPS.CLAVE_CARGA, socio_id: '1001', por_nombre: 'Emanuel', plan: { txt: TXT, dep: 'Fútbol' }, ...extra }, d);
  assert.equal(cargar({ clave: 'otra' }).error, 'clave');
  assert.equal(cargar({ socio_id: '999' }).error, 'no_existe');
  const a = cargar().data, b = cargar().data;
  assert.equal(a.ya_estaba, false);
  assert.equal(b.ya_estaba, true);
  assert.equal(d.repo.hojas.entr_atletas.length, 1);
  assert.equal(d.repo.hojas.entr_planes.length, 1);
  const planes = pedir(d, BELEN, { accion: 'entr_planes', atleta_id: a.atleta_id }).data.planes;
  assert.equal(planes[0].por, 'Emanuel');
});

test('una versión nueva reemplaza a la anterior de la PC, pero no a la que corrigió una persona', () => {
  const d = entorno();
  L.manejar({ accion: 'cargar_socios_move', clave: PROPS.CLAVE_CARGA, filas: [SOCIO] }, d);
  const cargar = (txt, reemplaza) => L.manejar({ accion: 'cargar_plan_entrenamiento', clave: PROPS.CLAVE_CARGA, socio_id: '1001', por_nombre: 'Emanuel', reemplaza, plan: { txt } }, d);
  const a = cargar(TXT).data;
  const b = cargar(TXT + '\nNOTA | dos', a.plan_id).data;
  assert.equal(b.reemplazado, true);
  const lista = () => pedir(d, BELEN, { accion: 'entr_planes', atleta_id: a.atleta_id }).data.planes;
  assert.deepEqual(lista().map(p => p.id), [b.plan_id]);
  pedir(d, BELEN, { accion: 'entr_plan_guardar', atleta_id: a.atleta_id, plan: { id: b.plan_id, txt: TXT + '\nNOTA | corregido a mano' } });
  assert.equal(cargar(TXT + '\nNOTA | tres', b.plan_id).error, 'prohibido');
  assert.equal(lista().length, 1);
});
