const test = require('node:test');
const assert = require('node:assert');
const L = require('./cargar').cargar();
const { repoFalso, depsFalsas, usuario } = require('./repo_falso');

// 30/12/2026: a la recepcionista de la tarde le aparecían las reservas sin QR de las clases de la mañana
const recep = (dni, nombre, hora_inicio, hora_fin) => Object.assign(usuario({ dni: dni, nombre: nombre, roles: 'recepcion', sede: 'bolson' }), { hora_inicio: hora_inicio, hora_fin: hora_fin });      // usuario() no copia los horarios
const MANANA = recep('31000011', 'Lucia Uno', '08:00', '15:00');
const TARDE = recep('31000012', 'Gise Dos', '15:00', '21:00');
const HOY = '2026-12-30';
const reserva = (id, hora) => ({ id: id, fecha: HOY, sede: 'bolson', socio_id: id, socio: 'Socio ' + id, clase: 'Clase', profe: '', hora: hora, fin: '', estado: 'falta', resuelta_ts: '', recordado_ts: '' });

function ver(quien, horaAr, extra) {
  const ahora = Date.parse(HOY + 'T' + horaAr + ':00-03:00');
  const d = depsFalsas({ repo: repoFalso({ usuarios: [MANANA, TARDE] }), hoy: HOY, ahora: ahora });
  d.repo.hojas.fichajes_control = [{ ts: new Date(ahora).toISOString() }];
  d.repo.hojas.reservas_qr = [reserva('7', '07:00'), reserva('10', '10:00'), reserva('17', '17:00')];
  d.repo.hojas.fichajes = [{ id: 'f', fecha: HOY, sede: 'bolson', persona_id: '9', persona: 'Profe', dni: '', momento: 'entrada', hora: '10:00', estado: 'falta', recordado_ts: '', no_viene_ts: '' }];
  Object.assign(d.repo.hojas, extra || {});
  const token = L.manejar({ accion: 'login', dni: quien.dni, pin: '4831' }, d).data.token;
  const r = L.manejar({ accion: 'fichajes_ver', token: token }, d).data;
  return { reservas: r.reservas.map(x => x.hora), fichajes: r.filas.map(x => x.hora) };
}

test('cada turno ve solo lo de su horario; lo de antes de abrir va al primer turno', () => {
  assert.deepEqual(ver(TARDE, '17:30'), { reservas: ['17:00'], fichajes: [] });
  assert.deepEqual(ver(MANANA, '12:00').reservas, ['07:00', '10:00']);      // la de las 17 es de la tarde
  assert.deepEqual(ver(MANANA, '12:00').fichajes, ['10:00']);
});

test('si la de la mañana está ausente, lo suyo lo ve quien sigue: no queda nada sin dueño', () => {
  const falta = { profe_ausencias: [{ id: 'a', profe: MANANA.nombre, profe_dni: MANANA.dni, desde: HOY, hasta: HOY, tipo: 'vacaciones' }] };
  assert.deepEqual(ver(TARDE, '17:30', falta), { reservas: ['07:00', '10:00', '17:00'], fichajes: ['10:00'] });
});
