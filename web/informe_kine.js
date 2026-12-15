// PulsoMOVE · Informe kinésico (Emanuel, 15/12/2026).
// Arma el informe de evaluación kinesiológica de The MOVE Club (A4, para imprimir o guardar como PDF) con lo que carga el kinesiólogo:
// antecedentes, pruebas, movilidad con asimetrías, calidad de movimiento (lectura automática de fotos de sentadilla), carga de carrera,
// conclusión y plan con evidencia citada. Solo kinesiología: no lleva el muñeco anatómico ni composición corporal.
// TODO pasa en el navegador: lo escrito y las fotos no se mandan al servidor ni se guardan (el borrador vive en esta pestaña y se borra al cerrarla).
// El lector de movimiento (MediaPipe) se baja la primera vez que se usa; las fotos se leen en el dispositivo, no se suben.
// Misma lógica que la skill informe-kinesico-move (PC de Emanuel): si cambia una, cambia la otra.
// La parte de cuentas (asimetrías, carga, geometría de las fotos) es pura y se prueba con Node; la pantalla vive en crear().
(function (raiz) {
  const EV = (typeof module !== 'undefined' && module.exports) ? require('./informe_kine_evidencia.js') : raiz.PulsoKineEvidencia;
  const TS = (typeof module !== 'undefined' && module.exports) ? require('./informe_kine_tests.js') : raiz.PulsoKineTests;
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  // Criterios operativos de cribado de MOVE para leer las fotos (no son umbrales diagnósticos).
  const CRIT = { visibilidadMin: 0.5, profundidadProfunda: 0.15, profundidadParcial: -0.40, troncoInclinado: 20, valgoUmbral: 5 };
  const LM = { nariz: 0, hombro_i: 11, hombro_d: 12, cadera_i: 23, cadera_d: 24, rodilla_i: 25, rodilla_d: 26, tobillo_i: 27, tobillo_d: 28, talon_i: 29, talon_d: 30, pie_i: 31, pie_d: 32 };
  const MEDIAPIPE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
  const MODELO = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';

  // ---------- Texto y números ----------

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  // **negrita** y *cursiva*, siempre después de escapar
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*(?!\*)(.+?)\*(?!\*)/g, '$1<em>$2</em>');
  const aNum = s => { const n = parseFloat(String(s == null ? '' : s).replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const num = (x, dec) => {
    if (x === null || x === undefined || x === '' || !Number.isFinite(Number(x))) return '—';
    const n = Number(x);
    const d = dec === undefined ? (Math.abs(n - Math.round(n)) < 1e-9 ? 0 : 1) : dec;
    return n.toFixed(d).replace('.', ',');
  };
  const dia = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
  const isoDe = n => new Date(n * 86400000).toISOString().slice(0, 10);
  const ddmm = iso => (+iso.slice(8, 10)) + '/' + (+iso.slice(5, 7));
  const fechaLarga = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  const hoyIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  // ---------- Movilidad ----------

  function asimetria(d, i) {
    if (d == null || i == null) return null;
    const may = Math.max(d, i);
    return may ? (may - Math.min(d, i)) / may * 100 : null;
  }

  const bandaRotTotal = v => (v < 80 ? 'por debajo de 80°' : v <= 90 ? 'intermedio (80–90°)' : 'sobre 90°');

  // Criterios de MOVE: asimetría menor al 10 %; tobillo mayor a 40°; rotación total de cadera mayor a 90° (80–90 intermedio, menos de 80 a mejorar).
  function lecturaMovilidad(tipo, d, i, asim) {
    const out = [];
    if (d == null || i == null) return out;
    const dif = asim != null && asim >= 10;
    if (tipo === 'tobillo') {
      const bajos = [['derecha', d], ['izquierda', i]].filter(x => x[1] <= 40).map(x => x[0]);
      if (bajos.length === 2) { out.push(['bajo 40°', 'ambar']); if (dif) out.push(['diferencia', 'ambar']); }
      else if (bajos.length === 1) out.push([bajos[0] + ' reducida', 'ambar']);
      else { out.push(['sobre 40°', 'verde']); if (dif) out.push(['diferencia', 'ambar']); }
    } else if (tipo === 'rotacion_total') {
      const bd = bandaRotTotal(d), bi = bandaRotTotal(i);
      if (bd === bi) out.push([bd, bd.indexOf('sobre') === 0 ? 'verde' : 'ambar']);
      else out.push([(d < i ? 'derecha ' + bd : 'izquierda ' + bi), 'ambar']);
      if (dif) out.push(['diferencia', 'ambar']);
    } else out.push(dif ? ['diferencia', 'ambar'] : ['simétrica', 'verde']);
    return out;
  }

  // ---------- Carga de carrera ----------

  // Una salida por línea: «2026-11-13 4,3», «13/11 4,3» o «13/11/2026 4,3 km». Sin año, se usa el de la evaluación (o el anterior si quedaría después).
  function leerCarga(texto, evalIso) {
    const regs = [], errores = [];
    const anioEval = +evalIso.slice(0, 4);
    String(texto || '').split(/\r?\n/).forEach((l, n) => {
      const s = l.trim();
      if (!s) return;
      const m = s.match(/^(\d{1,4})[/.-](\d{1,2})(?:[/.-](\d{1,4}))?\s*[:;,]?\s+(\d+(?:[.,]\d+)?)\s*(?:km)?$/i);
      let y, mo, d;
      if (m) {
        if (m[1].length === 4) { y = +m[1]; mo = +m[2]; d = +m[3]; } else { d = +m[1]; mo = +m[2]; y = m[3] ? (+m[3] < 100 ? 2000 + (+m[3]) : +m[3]) : null; }
      }
      const km = m ? aNum(m[4]) : null;
      const valida = m && d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && km != null && km > 0 && km <= 300 && !(m[1].length === 4 && m[3] === undefined);
      if (!valida) { errores.push('Línea ' + (n + 1) + ': «' + s + '» (escribila como 13/11 4,3)'); return; }
      let anio = y || anioEval;
      let iso = anio + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      if (!y && dia(iso) > dia(evalIso)) { anio -= 1; iso = anio + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
      if (isoDe(dia(iso)) !== iso) { errores.push('Línea ' + (n + 1) + ': esa fecha no existe'); return; }
      regs.push({ f: iso, km: km });
    });
    regs.sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : 0));
    return { regs, errores };
  }

  // Semanas de 7 días hacia atrás desde la fecha de evaluación
  function semanasCarga(regs, evalIso, n) {
    const bloques = [];
    let fin = dia(evalIso);
    for (let k = 0; k < n; k++) {
      const ini = fin - 6;
      const r = regs.filter(x => dia(x.f) >= ini && dia(x.f) <= fin && x.km > 0);
      bloques.push({ ini: isoDe(ini), fin: isoDe(fin), km: r.reduce((a, x) => a + x.km, 0), salidas: r.length });
      fin = ini - 1;
    }
    return bloques.reverse();
  }

  const etqSemana = b => (b.ini.slice(5, 7) === b.fin.slice(5, 7) ? (+b.ini.slice(8, 10)) + ' al ' + ddmm(b.fin) : ddmm(b.ini) + ' al ' + ddmm(b.fin));

  function svgCarga(regs, f0, f1, destacarDesde, maxPrev, etqDest) {
    const W = 680, H = 250, pl = 34, pr = 14, pt = 40, pb = 34;
    const dias = dia(f1) - dia(f0) + 1;
    const top = Math.max.apply(null, regs.map(r => r.km));
    const ymax = Math.max(10, Math.ceil(top / 10) * 10);
    const paso = ymax <= 40 ? 10 : 20;
    const slot = (W - pl - pr) / dias, bw = Math.min(14, slot * 0.72);
    const y = v => pt + (H - pt - pb) * (1 - v / ymax);
    const s = ['<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" font-family="Inter, Segoe UI, Arial, sans-serif">'];
    for (let v = 0; v <= ymax; v += paso) {
      s.push('<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" stroke="#e3e6e4" stroke-width="0.8"/>');
      s.push('<text x="' + (pl - 6) + '" y="' + (y(v) + 3).toFixed(1) + '" font-size="8" fill="#6b7370" text-anchor="end">' + v + '</text>');
    }
    regs.forEach(r => {
      const cx = pl + (dia(r.f) - dia(f0) + 0.5) * slot, alto = (H - pt - pb) * r.km / ymax;
      const dest = destacarDesde && r.f >= destacarDesde;
      s.push('<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + y(r.km).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + alto.toFixed(1) + '" fill="' + (dest ? '#d9822b' : '#9aa3a0') + '"/>');
      s.push('<text x="' + cx.toFixed(1) + '" y="' + (y(r.km) - 3).toFixed(1) + '" font-size="8" text-anchor="middle" fill="#111312" font-weight="' + (dest ? 700 : 400) + '">' + num(r.km) + '</text>');
    });
    if (maxPrev) {
      const yy = y(maxPrev);
      s.push('<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" stroke="#6b7370" stroke-width="1" stroke-dasharray="4 3"/>');
      s.push('<text x="' + (pl + (W - pl - pr) * 0.52).toFixed(1) + '" y="' + (yy - 4).toFixed(1) + '" font-size="8" fill="#566059" text-anchor="middle">Máximo previo: ' + num(maxPrev) + ' km</text>');
    }
    const marcas = [];
    for (let k = 0; k < dias; k += 7) marcas.push(k);
    if (dias - 1 - marcas[marcas.length - 1] > 2) marcas.push(dias - 1);
    marcas.forEach(k => s.push('<text x="' + (pl + (k + 0.5) * slot).toFixed(1) + '" y="' + (H - pb + 12) + '" font-size="8" fill="#6b7370" text-anchor="middle">' + ddmm(isoDe(dia(f0) + k)) + '</text>'));
    const lx = W - pr - 190;
    s.push('<rect x="' + lx + '" y="8" width="8" height="8" fill="#9aa3a0"/><text x="' + (lx + 12) + '" y="15.5" font-size="8" fill="#566059">Entrenamiento habitual</text>');
    if (destacarDesde) s.push('<rect x="' + lx + '" y="21" width="8" height="8" fill="#d9822b"/><text x="' + (lx + 12) + '" y="28.5" font-size="8" fill="#566059">' + esc(etqDest) + '</text>');
    s.push('</svg>');
    return s.join('');
  }

  // ---------- Lectura de fotos (geometría pura sobre los puntos del cuerpo) ----------

  // lms: puntos normalizados de MediaPipe ({x, y, visibility}); devuelve {clave: [x, y, visibilidad]} en píxeles
  function puntos(lms, w, h) {
    const p = {};
    Object.keys(LM).forEach(k => { const l = lms[LM[k]]; p[k] = [l.x * w, l.y * h, l.visibility == null ? 1 : l.visibility]; });
    return p;
  }
  const xy = a => [a[0], a[1]];
  const grados = r => r * 180 / Math.PI;
  function angulo(a, b, c) {
    const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
    const n = Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]);
    return n ? grados(Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / n)))) : NaN;
  }

  // Perfil: flexión de rodilla, inclinación del tronco y profundidad, del lado que mira a la cámara
  function leerPerfil(p) {
    const vis = s => Math.min(p['hombro_' + s][2], p['cadera_' + s][2], p['rodilla_' + s][2], p['tobillo_' + s][2]);
    const s = vis('i') >= vis('d') ? 'i' : 'd';
    const S = xy(p['hombro_' + s]), H = xy(p['cadera_' + s]), K = xy(p['rodilla_' + s]), A = xy(p['tobillo_' + s]);
    const flex = 180 - angulo(H, K, A);
    const miraDerecha = p['pie_' + s][0] > p['talon_' + s][0];
    const dx = S[0] - H[0], dy = H[1] - S[1];
    const tronco = dy !== 0 ? grados(Math.atan2(Math.abs(dx), dy)) : 90;
    const muslo = Math.hypot(K[0] - H[0], K[1] - H[1]);
    const d = muslo ? (H[1] - K[1]) / muslo : 0;
    const prof = d >= CRIT.profundidadProfunda ? 'profunda' : d > CRIT.profundidadParcial ? 'media' : 'superficial';
    return {
      conf: vis(s),
      medidas: { lado: s === 'i' ? 'izquierdo' : 'derecho', flexion: Math.round(flex), tronco: Math.round(tronco), direccion: ((dx > 0) === miraDerecha) ? 'adelante' : 'atrás', profundidad: prof },
      dibujo: { lineas: [[S, H, K, A]], etiquetas: [{ xy: K, dx: 1, dy: -1, t: 'flexión rodilla ≈{flexion}°' }, { xy: S, dx: 1, dy: 0, t: 'tronco ≈{tronco}°' }] },
    };
  }

  // Frente: si la rodilla queda por dentro de la línea del pie (positivo = hacia la línea media)
  function leerFrente(p) {
    const xm = (p.cadera_i[0] + p.cadera_d[0]) / 2;
    const desv = {}, etiquetas = [], lineas = [], confs = [];
    [['d', 'derecha'], ['i', 'izquierda']].forEach(([s, lado]) => {
      const H = xy(p['cadera_' + s]), K = xy(p['rodilla_' + s]), A = xy(p['tobillo_' + s]);
      confs.push(Math.min(p['cadera_' + s][2], p['rodilla_' + s][2], p['tobillo_' + s][2]));
      const sentido = xm > A[0] ? 1 : -1;
      const ang = grados(Math.atan2((K[0] - A[0]) * sentido, Math.abs(K[1] - A[1]) || 1));
      desv[lado] = Math.round(ang * 10) / 10;
      lineas.push([H, K, A]);
      etiquetas.push({ xy: K, lado: K[0] > xm ? 1 : -1, ang: ang, t: ang >= CRIT.valgoUmbral ? 'rodilla ' + Math.round(ang) + '° adentro' : 'rodilla alineada' });
    });
    const colapso = Object.keys(desv).filter(l => desv[l] >= CRIT.valgoUmbral);
    return { conf: Math.min.apply(null, confs), medidas: { adentro: desv, colapso: colapso }, dibujo: { lineas: lineas, etiquetas: etiquetas, frente: true } };
  }

  // Lo que se cuenta de cada foto, con los números que haya en este momento (el kinesiólogo puede corregirlos)
  function hallazgosDeFoto(foto) {
    const m = foto.medidas;
    if (foto.vista === 'perfil') {
      const inclinado = m.tronco >= CRIT.troncoInclinado;
      return [
        { gesto: 'Profundidad', pill: m.profundidad, tono: m.profundidad === 'profunda' ? 'verde' : 'ambar', texto: 'flexión de rodilla ≈' + m.flexion + '°.' },
        { gesto: 'Tronco', pill: inclinado ? 'inclinado hacia ' + m.direccion : 'erguido', tono: inclinado ? 'ambar' : 'verde', texto: '≈' + m.tronco + '° respecto de la vertical en el perfil.' },
      ];
    }
    return m.colapso.length
      ? [{ gesto: 'Rodillas', pill: 'colapso hacia adentro', tono: 'rojo', texto: 'la rodilla ' + m.colapso.join(' y ') + ' queda por dentro de la línea del pie.' }]
      : [{ gesto: 'Rodillas', pill: 'sin colapso hacia adentro', tono: 'verde', texto: 'se mantienen sobre la línea de los pies.' }];
  }

  function pieDeFoto(foto) {
    const m = foto.medidas;
    if (foto.vista === 'perfil') {
      const inclinado = m.tronco >= CRIT.troncoInclinado;
      return '**Perfil.** Flexión de rodilla ≈' + m.flexion + '°; ' + (inclinado ? 'tronco inclinado ≈' + m.tronco + '° hacia ' + m.direccion + '.' : 'tronco erguido (≈' + m.tronco + '°).');
    }
    return m.colapso.length ? '**Frente.** Rodilla ' + m.colapso.join(' y ') + ' por dentro de la línea del pie.' : '**Frente.** Rodillas sobre la línea de los pies, sin colapso hacia adentro.';
  }

  // ---------- Pruebas por zona (catálogo de las planillas de MoveMetrics) ----------

  const claveRes = (z, etq, n) => z + '|' + etq + '|' + n;
  const vacioRes = v => !v || (!v.d && !v.i && !Object.keys(v.c || {}).some(k => String(v.c[k]).trim() && v.c[k] !== false) && !String(v.v || '').trim());
  const ESTADO = { pos: ['positivo', 'rojo'], neg: ['negativo', 'verde'] };

  // Devuelve [{zona, secciones: [{etq, tests, campos, escalas}]}] con solo lo que se cargó
  function resultadosZonas(res) {
    res = res || {};
    const out = [];
    Object.keys(TS).forEach(z => {
      const secs = [];
      TS[z].secs.forEach(sec => {
        const tests = [], campos = [], escalas = [];
        sec.items.forEach(it => {
          const v = res[claveRes(z, sec.etq, it.n)];
          if (vacioRes(v)) return;
          if (sec.k === 'escalas') { if (String(v.v || '').trim()) escalas.push({ n: it.n, v: String(v.v).trim() }); return; }
          const extra = (it.c || []).map((c, i) => [c.l, v.c ? v.c[i] : '', c.t]).filter(x => String(x[1] == null ? '' : x[1]).trim() && x[1] !== false);
          if (it.k === 'test') { if (v.d || v.i || extra.length) tests.push({ n: it.n, s: it.s, r: it.r, d: v.d, i: v.i, extra: extra }); }
          else if (extra.length) campos.push({ n: it.n, s: it.s, extra: extra });
        });
        if (tests.length || campos.length || escalas.length) secs.push({ etq: sec.etq, tests, campos, escalas });
      });
      if (secs.length) out.push({ zona: TS[z].n, secciones: secs });
    });
    return out;
  }

  const sinEmoji = t => String(t || '').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2B50\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
  const valorExtra = x => (x[1] === true ? 'sí' : esc(x[1]));

  function htmlZonas(res) {
    let h = '';
    resultadosZonas(res).forEach(z => {
      h += '<div class="sec">' + cabeza('Examen kinésico · ' + z.zona, 'Pruebas de ' + z.zona.toLowerCase());
      z.secciones.forEach(sec => {
        if (sec.tests.length) {
          h += '<h3 class="t2 titulo">' + esc(sec.etq) + '</h3><table class="tb"><thead><tr><th>Prueba</th><th style="width:15%">Derecha</th><th style="width:15%">Izquierda</th><th>Referencia</th></tr></thead><tbody>' +
            sec.tests.map(t => {
              const cel = k => (t[k] ? pill(ESTADO[t[k]][0], ESTADO[t[k]][1]) : '—');
              const ex = t.extra.length ? '<div style="color:#566059;font-size:6.6pt;margin-top:2pt">' + t.extra.map(x => esc(x[0]) + ': ' + valorExtra(x)).join(' · ') + '</div>' : '';
              return '<tr><td>' + esc(sinEmoji(t.n)) + ex + '</td><td>' + cel('d') + '</td><td>' + cel('i') + '</td><td style="color:#566059;font-size:6.8pt">' + esc(sinEmoji([t.s, t.r].filter(Boolean).join(' — '))) + '</td></tr>';
            }).join('') + '</tbody></table>';
        }
        if (sec.campos.length) {
          h += '<h3 class="t2 titulo">' + esc(sec.etq) + '</h3><table class="tb"><thead><tr><th style="width:30%">Medición</th><th>Dato</th></tr></thead><tbody>' +
            sec.campos.map(c => '<tr><td>' + esc(sinEmoji(c.n)) + (c.s ? '<div style="color:#566059;font-size:6.6pt">' + esc(sinEmoji(c.s)) + '</div>' : '') + '</td><td>' + c.extra.map(x => '<span style="margin-right:8pt"><span style="color:#566059">' + esc(x[0]) + ':</span> <b>' + valorExtra(x) + '</b></span>').join('') + '</td></tr>').join('') + '</tbody></table>';
        }
        if (sec.escalas.length) {
          h += '<h3 class="t2 titulo">Escalas</h3><table class="tb"><thead><tr><th>Escala</th><th class="num">Puntaje</th></tr></thead><tbody>' + sec.escalas.map(e => '<tr><td>' + esc(e.n) + '</td><td class="res">' + esc(e.v) + '</td></tr>').join('') + '</tbody></table>';
        }
      });
      h += '</div>';
    });
    return h;
  }

  // ---------- Informe (HTML) ----------

  const LOGO = '<svg class="logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 377.519"><g fill="#1e1e1b"><path transform="matrix(1,0,0,-1,162.5839,306.2398)" d="M0 0-29.815-47.207H-133.021C-136.217-47.207-138.159-43.686-136.455-40.984L66.13 280.274C67.723 282.802 71.409 282.799 72.999 280.269L124.229 198.767 95.657 151.56 68.326 193.798-52.176 1.242Z"/><path transform="matrix(1,0,0,-1,437.416,306.2398)" d="M0 0 29.815-47.207H133.021C136.217-47.207 138.159-43.686 136.455-40.984L-66.13 280.274C-67.723 282.802-71.409 282.799-72.999 280.269L-124.229 198.767-95.657 151.56-68.326 193.798 52.176 1.242Z"/><path transform="matrix(1,0,0,-1,300.3007,215.62941)" d="M0 0 57.838-92.956H-58.742ZM-2.807 81.566-141.444-137.818H140.557L4.07 81.542C2.488 84.084-1.207 84.097-2.807 81.566"/></g></svg>';

  const CSS_DOC = `
.ik-doc{font-family:Inter,"Segoe UI","Helvetica Neue",Arial,sans-serif;color:#111312;font-size:8.5pt;line-height:1.38;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-align:left}
.ik-doc *{box-sizing:border-box}
.ik-doc .titulo{font-family:Arial,"Liberation Sans",Helvetica,sans-serif;font-weight:700;font-style:italic;text-transform:uppercase;margin:0;letter-spacing:0;color:#111312}
.ik-doc .cab{display:flex;align-items:center;gap:12pt}
.ik-doc .cab .logo{width:34pt;height:21.5pt}
.ik-doc .cab .marca{font-weight:700;font-size:11.5pt;letter-spacing:.16em;text-transform:uppercase;line-height:1.1}
.ik-doc .cab .sub{font-size:6.8pt;letter-spacing:.2em;color:#6b7370;text-transform:uppercase;margin-top:2pt}
.ik-doc .cab .fecha{margin-left:auto;font-size:10pt;color:#6b7370}
.ik-doc .tprin{font-size:30pt;line-height:1.05;margin:12pt 0 8pt;padding-bottom:8pt;border-bottom:2.4pt solid #0f9a40}
.ik-doc .datos{display:flex;padding:6pt 0 8pt;border-bottom:.6pt solid #e3e6e4;margin-bottom:8pt}
.ik-doc .datos>div{flex:1}
.ik-doc .datos .k{font-size:6.2pt;letter-spacing:.18em;color:#6b7370;text-transform:uppercase;margin-bottom:3pt}
.ik-doc .datos .v{font-size:9.5pt;font-weight:700}
.ik-doc .sec{margin-top:10pt}
.ik-doc .etq{font-size:6.8pt;letter-spacing:.22em;text-transform:uppercase;font-weight:700;color:#0f9a40;margin:0 0 2pt;break-after:avoid}
.ik-doc h2.t1{font-size:18pt;line-height:1.1;margin:0 0 6pt;break-after:avoid}
.ik-doc h3.t2{font-size:13pt;line-height:1.1;margin:8pt 0 5pt;break-after:avoid}
.ik-doc table.tb{break-inside:avoid;width:100%;border-collapse:collapse;border:.6pt solid #d6dad7;margin:0 0 4pt}
.ik-doc table.tb th{background:#f3f5f3;text-align:left;font-size:6.4pt;letter-spacing:.16em;text-transform:uppercase;color:#566059;padding:5pt 6pt;border-bottom:.6pt solid #d6dad7;font-weight:600}
.ik-doc table.tb td{padding:5.5pt 6pt;border-bottom:.6pt solid #d6dad7;vertical-align:middle;font-size:7.6pt}
.ik-doc table.tb tr{break-inside:avoid}
.ik-doc table.tb tr:last-child td{border-bottom:none}
.ik-doc .num{text-align:right}
.ik-doc td.res{font-family:Arial,"Liberation Sans",sans-serif;font-style:italic;font-weight:700;font-size:12pt;color:#0b7a32}
.ik-doc td.centro{text-align:right;font-size:7.6pt}
.ik-doc td.aspecto{width:18%}
.ik-doc .pill{display:inline-block;padding:1.5pt 7pt;border-radius:99pt;font-size:7pt;font-weight:600;margin:1pt 3pt 1pt 0;white-space:nowrap}
.ik-doc .pill.verde{background:#cdebd8;color:#0b7a32}
.ik-doc .pill.ambar{background:#ece2c7;color:#8a6200}
.ik-doc .pill.rojo{background:#f6d5d3;color:#b3261e}
.ik-doc .pill.gris{background:#dfe2e0;color:#566059}
.ik-doc .resumen{background:#f3f5f3;border-left:2.4pt solid #0f9a40;padding:6pt 10pt 6pt 14pt;margin:8pt 0 0;break-inside:avoid}
.ik-doc .resumen ul{margin:0;padding-left:12pt}
.ik-doc .resumen li{margin:3pt 0;font-size:7.8pt}
.ik-doc .nota{color:#566059;font-size:9.2pt;line-height:1.4;border-top:.6pt solid #e3e6e4;padding-top:6pt;margin:4pt 0 0;max-width:78%}
.ik-doc .parrafo{font-size:8.4pt;line-height:1.42;max-width:70%;margin:0 0 6pt}
.ik-doc .fotos{display:flex;gap:7pt;margin:2pt 0 4pt}
.ik-doc .fotos figure{margin:0;flex:0 0 calc((100% - 14pt) / 3);max-width:calc((100% - 14pt) / 3);break-inside:avoid}
.ik-doc .fotos img{width:100%;height:auto;display:block}
.ik-doc .fotos figcaption{font-size:6.6pt;color:#566059;margin-top:3pt;line-height:1.3}
.ik-doc .fotos figcaption b{color:#111312}
.ik-doc ol.lista{padding-left:14pt;margin:0}
.ik-doc ol.lista li{margin:4pt 0;font-size:7.8pt;break-inside:avoid}
.ik-doc ol.refs{padding-left:14pt;margin:4pt 0 0;font-size:6.4pt;color:#444}
.ik-doc ol.refs li{margin:2.5pt 0}
.ik-doc .grafico{border:.6pt solid #d6dad7;padding:6pt;margin:2pt 0 6pt;break-inside:avoid}
.ik-doc .grafico svg{width:100%;height:auto;display:block}
.ik-doc .grafico .pie{font-size:6.6pt;color:#6b7370;padding:2pt 0 0 28pt}
.ik-doc .firma{margin-top:14pt;padding-top:8pt;border-top:.6pt solid #e3e6e4;font-size:7pt;color:#566059;break-inside:avoid}
.ik-doc .firma b{display:block;color:#111312;letter-spacing:.08em;text-transform:uppercase;font-size:7.6pt}
`;

  const tono = t => (['verde', 'ambar', 'rojo', 'gris'].indexOf(t) >= 0 ? t : 'gris');
  const pill = (t, to) => '<span class="pill ' + tono(to) + '">' + esc(t) + '</span>';
  const cabeza = (etq, tit, nivel) => (etq ? '<div class="etq">' + esc(etq) + '</div>' : '') + (tit ? (nivel === 2 ? '<h3 class="t2 titulo">' + esc(tit) + '</h3>' : '<h2 class="t1 titulo">' + esc(tit) + '</h2>') : '');
  const nota = t => (t ? '<p class="nota">' + md(t) + '</p>' : '');
  const llenos = l => (l || []).filter(x => String(x == null ? '' : x).trim());

  // f: lo cargado en pantalla; fotos: {perfil, frente, extra: [...]} con {vista, medidas, dataUrl, incluir}
  function htmlInforme(f, fotos) {
    fotos = fotos || {};
    const refs = [], avisos = [];
    const usar = ids => (ids || []).forEach(i => { if (!EV.referencias[i]) throw new Error('Referencia inexistente: ' + i); if (refs.indexOf(i) < 0) refs.push(i); });
    const bloque = id => { const b = EV.bloques[id]; if (!b) throw new Error('Bloque inexistente: ' + id); usar(b.refs); return b; };
    const fecha = f.fecha || hoyIso();
    let h = '';

    // Cabecera
    const datos = [['Socio', esc(f.nombre)]];
    if (String(f.edad || '').trim()) datos.push(['Edad', esc(String(f.edad).trim()) + ' años']);
    datos.push(['Evaluación', fechaLarga(fecha)]);
    if (String(f.evalua || '').trim()) datos.push(['Evaluó', esc(f.evalua.trim())]);
    h += '<div class="cab">' + LOGO + '<div><div class="marca">The Move Club</div><div class="sub">Evaluación kinésica' + (String(f.region || '').trim() ? ' · ' + esc(f.region.trim()) : '') + '</div></div><div class="fecha">' + fechaLarga(fecha) + '</div></div>';
    h += '<h1 class="titulo tprin">Informe de evaluación</h1><div class="datos">' + datos.map(d => '<div><div class="k">' + d[0] + '</div><div class="v">' + d[1] + '</div></div>').join('') + '</div>';

    // Antecedentes
    const ant = (f.antecedentes || []).filter(a => String(a.dato || '').trim());
    if (ant.length) h += '<div class="sec">' + cabeza('Motivo de consulta', 'Antecedentes y estado actual') + '<table class="tb"><thead><tr><th>Aspecto</th><th>Dato</th></tr></thead><tbody>' + ant.map(a => '<tr><td class="aspecto">' + esc(a.aspecto) + '</td><td>' + md(a.dato) + '</td></tr>').join('') + '</tbody></table></div>';

    // Resumen
    const res = llenos(f.resumen);
    if (res.length) h += '<div class="sec"><div class="etq">Resumen</div><div class="resumen"><ul>' + res.map(x => '<li>' + md(x) + '</li>').join('') + '</ul></div></div>';

    // Pruebas
    const pr = (f.pruebas || []).filter(x => String(x.prueba || '').trim());
    if (pr.length) {
      const filas = pr.map(x => {
        const r = String(x.resultado || '').trim(), rl = r.toLowerCase();
        const to = x.tono || (rl === 'positivo' ? 'rojo' : rl === 'negativo' ? 'verde' : 'gris');
        const lect = String(x.lectura || '').trim() || (rl === 'positivo' ? 'presente' : rl === 'negativo' ? 'sin hallazgo' : '');
        return '<tr><td>' + md(x.prueba) + '</td><td class="res num">' + esc(r) + '</td><td>' + (lect ? pill(lect, to) : '') + '</td></tr>';
      }).join('');
      const partes = [];
      if (f.evPruebas) partes.push(bloque('cintilla_diagnostico').texto);
      if (String(f.pruebasNota || '').trim()) partes.push(f.pruebasNota.trim());
      h += '<div class="sec">' + cabeza(f.pruebasEtq, f.pruebasTit || 'Pruebas y dolor') + '<table class="tb"><thead><tr><th>Prueba</th><th class="num">Resultado</th><th>Lectura</th></tr></thead><tbody>' + filas + '</tbody></table>' + nota(partes.join(' ')) + '</div>';
    }

    // Pruebas por zona (planillas)
    h += htmlZonas(f.res);

    // Movilidad
    const mov = (f.movilidad || []).filter(x => String(x.nombre || '').trim());
    if (mov.length) {
      let filas = '';
      const vistos = {}, tipos = {};
      mov.forEach(x => {
        let d = aNum(x.d), i = aNum(x.i);
        const tipoFila = x.tipo || 'libre';
        tipos[tipoFila] = true;
        if (tipoFila === 'rotacion_total') {
          const ri = vistos.rot_int, re = vistos.rot_ext;
          if (!(ri && re && ri[0] != null && ri[1] != null && re[0] != null && re[1] != null)) { avisos.push('La rotación total necesita rotación interna y externa con los dos lados.'); return; }
          d = ri[0] + re[0]; i = ri[1] + re[1];
        }
        vistos[tipoFila] = [d, i];
        if (d == null && i == null) return;
        const asim = asimetria(d, i);
        const lect = String(x.lectura || '').trim() ? [[x.lectura.trim(), 'ambar']] : lecturaMovilidad(tipoFila, d, i, asim);
        filas += '<tr><td>' + md(x.nombre) + '</td><td class="res">' + num(d) + (d != null ? '°' : '') + '</td><td class="res">' + num(i) + (i != null ? '°' : '') + '</td><td class="centro">' + (asim != null ? num(asim, 1) + '%' : '—') + '</td><td>' + lect.map(l => pill(l[0], l[1])).join('') + '</td></tr>';
      });
      if (filas) {
        const crit = ['asimetría menor al 10%'];
        if (tipos.tobillo) crit.push('tobillo mayor a 40°');
        if (tipos.rotacion_total) crit.push('rotación total de cadera mayor a 90° (80–90 intermedio, menos de 80 a mejorar)');
        const unidos = crit.length === 1 ? crit[0] : crit.length === 2 ? crit[0] + ' y ' + crit[1] : crit[0] + '; ' + crit[1] + '; ' + crit[2];
        h += '<div class="sec">' + cabeza('Movilidad', f.movTit || 'Rango de movimiento y asimetrías') + '<table class="tb"><thead><tr><th>Medición</th><th>Derecha</th><th>Izquierda</th><th class="num">Asimetría</th><th>Lectura</th></tr></thead><tbody>' + filas + '</tbody></table>' + nota('Asimetría = (mayor − menor) ÷ mayor × 100. Criterios de MOVE: ' + unidos + '.' + (String(f.movNota || '').trim() ? ' ' + f.movNota.trim() : '')) + '</div>';
      }
    }

    // Calidad de movimiento (fotos)
    const figs = [];
    const hall = {};
    ['perfil', 'frente'].forEach(v => {
      const ft = fotos[v];
      if (!ft || !ft.incluir || ft.estado === 'sin_deteccion' || !ft.dataUrl) return;
      figs.push('<figure><img src="' + ft.dataUrl + '" alt=""><figcaption>' + md(pieDeFoto(ft)) + '</figcaption></figure>');
      hallazgosDeFoto(ft).forEach(x => { hall[x.gesto] = x; });
    });
    const automatica = figs.length > 0;
    (fotos.extra || []).forEach(e => { if (e.dataUrl) figs.push('<figure><img src="' + e.dataUrl + '" alt=""><figcaption>' + (String(e.titulo || '').trim() ? '<b>' + md(e.titulo.trim()) + '</b> ' : '') + md(e.pie || '') + '</figcaption></figure>'); });
    const manual = (f.hallazgos || []).filter(x => String(x.gesto || '').trim() && (String(x.texto || '').trim() || String(x.pill || '').trim()));
    manual.forEach(x => { hall[x.gesto.trim()] = { gesto: x.gesto.trim(), pill: String(x.pill || '').trim(), tono: x.tono || 'ambar', texto: String(x.texto || '').trim() }; });
    if (figs.length || Object.keys(hall).length) {
      const orden = ['Rodillas', 'Profundidad', 'Tronco'];
      const claves = Object.keys(hall).sort((a, b) => { const ia = orden.indexOf(a), ib = orden.indexOf(b); return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib); });
      const tab = claves.length ? '<table class="tb"><thead><tr><th style="width:18%">Gesto</th><th>Hallazgo</th></tr></thead><tbody>' + claves.map(k => '<tr><td>' + esc(hall[k].gesto) + '</td><td>' + (hall[k].pill ? pill(hall[k].pill, hall[k].tono) + ' ' : '') + md(hall[k].texto) + '</td></tr>').join('') + '</tbody></table>' : '';
      h += '<div class="sec">' + cabeza('Calidad de movimiento', f.fotosTit || 'Sentadilla') + (figs.length ? '<div class="fotos">' + figs.join('') + '</div>' : '') + tab + nota(automatica ? 'Medidas aproximadas a partir de las fotografías.' : '') + '</div>';
    }

    // Carga de carrera
    const cg = leerCarga(f.cargaTxt, fecha);
    if (cg.regs.length >= 2) {
      const regs = cg.regs.filter(r => r.f <= fecha);
      const f0 = regs[0].f, f1 = regs[regs.length - 1].f;
      // las semanas se cuentan desde la evaluación; si la última salida quedó más de una semana antes (la lesión frenó el entrenamiento), desde esa salida
      const ancla = dia(fecha) - dia(f1) > 6 ? f1 : fecha;
      const sem = semanasCarga(regs, ancla, 4), previas = sem.slice(0, -1), ult = sem[sem.length - 1];
      const prom = previas.length ? previas.reduce((a, b) => a + b.km, 0) / previas.length : 0;
      const ratio = prom > 0 ? ult.km / prom : null;
      const dest = String(f.cargaDestacar || '').trim() ? leerCarga(f.cargaDestacar.trim() + ' 1', fecha).regs[0] : null;
      const destIso = dest ? dest.f : null;
      const antes = regs.filter(r => (destIso ? r.f < destIso : dia(r.f) < dia(ult.ini)));
      const maxPrev = antes.length ? Math.max.apply(null, antes.map(r => r.km)) : 0;
      const etqDest = destIso ? ddmm(destIso) + ' al ' + ddmm(f1) + ' (carrera)' : '';
      const grafico = '<div class="grafico">' + svgCarga(regs, f0, f1, destIso, maxPrev, etqDest) + '<div class="pie">Distancia diaria de carrera (km), ' + ddmm(f0) + ' al ' + ddmm(f1) + '/' + f1.slice(0, 4) + '. Los días sin barra no registran carrera.</div></div>';
      const filas = sem.map((b, k) => '<tr><td>' + etqSemana(b) + '</td><td class="res">' + num(b.km, 1) + ' km</td><td class="centro">' + b.salidas + '</td><td>' + (k < sem.length - 1 ? pill('base', 'gris') : ratio != null ? pill(num(ratio, 1) + ' veces el promedio previo', ratio >= 2 ? 'rojo' : 'gris') : '') + '</td></tr>').join('');
      const tabla = '<table class="tb"><thead><tr><th>Semana</th><th>Distancia</th><th class="num">Salidas</th><th>Lectura</th></tr></thead><tbody>' + filas + '</tbody></table>';
      let p1 = 'En las ' + previas.length + ' semanas anteriores recorrió en promedio **' + num(prom, 1) + ' km por semana** y su salida más larga fue de **' + num(maxPrev || Math.max.apply(null, regs.map(r => r.km)), 1) + ' km**. En la última semana acumuló **' + num(ult.km, 1) + ' km** en ' + ult.salidas + ' salidas.';
      if (destIso) {
        const dd = regs.filter(r => r.f >= destIso), tot = dd.reduce((a, r) => a + r.km, 0), prevTot = previas.reduce((a, b) => a + b.km, 0);
        p1 += ' Entre el ' + (+dd[0].f.slice(8, 10)) + ' y el ' + (+dd[dd.length - 1].f.slice(8, 10)) + ' de ' + MESES[+dd[dd.length - 1].f.slice(5, 7) - 1] + ' acumuló **' + num(tot, 1) + ' km** en ' + dd.length + ' salidas (' + dd.map(r => num(r.km, 1) + ' km').join(', ') + '), frente a ' + num(prevTot, 1) + ' km de las ' + previas.length + ' semanas previas juntas.';
        if (maxPrev > 0) p1 += ' La más corta de esas salidas equivale a ' + num(Math.min.apply(null, dd.map(r => r.km)) / maxPrev, 1) + ' veces la más larga de su historial reciente (' + num(maxPrev, 1) + ' km).';
      }
      if (ratio != null) p1 += ' Comparando la última semana con el promedio de las anteriores, la razón de carga aguda:crónica es de ' + num(ratio, 1) + '.';
      let extra = '<p class="parrafo">' + md(p1) + '</p>';
      if (f.cargaEvid !== false) {
        usar(['gabbett2016', 'bowen2019', 'ding2026']);
        extra += '<h3 class="t2 titulo">Por qué importa la carga</h3><p class="parrafo">Las lesiones por sobreuso de tejidos blandos se vinculan menos con el entrenamiento en sí y más con aumentos excesivos y rápidos de la carga para los que el tejido no estaba preparado (Gabbett, 2016). Entrenar con regularidad protege: los deportistas habituados a cargas altas se lesionan menos que quienes entrenan poco y suben de golpe. La relación entre la carga de la última semana (aguda) y la de las semanas previas (crónica) se usa para detectar esos picos. En jugadores de fútbol profesional, un pico de esa razón cercano o superior a 2,0 se asoció con un riesgo de lesión no de contacto de 3,7 a 6,7 veces mayor, sobre todo si la carga crónica era baja (Bowen et al., 2019). La síntesis más reciente indica que es un indicador de apoyo y no una herramienta predictiva por sí sola, que debe interpretarse junto con otros datos del deportista (Ding et al., 2026).</p>';
      }
      if (f.evCarga) extra += '<p class="parrafo">' + md(bloque('cintilla_carga_factores').texto) + '</p>';
      const lim = 'El registro analizado comprende solo las carreras guardadas entre el ' + ddmm(f0) + ' y el ' + ddmm(f1) + '; otros entrenamientos no están incluidos. ' + (previas.length <= 4 ? 'Con apenas ' + previas.length + ' semanas de base, la carga crónica es una estimación aproximada. ' : '') + 'Los estudios citados se realizaron en deportistas de equipo, de modo que se toman como referencia general.';
      h += '<div class="sec">' + cabeza('Carga de entrenamiento', 'Volumen de carrera antes de la lesión') + grafico + tabla + extra + nota(lim) + '</div>';
    }

    // Conclusión
    const parr = String(f.conclusion || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    if (parr.length) h += '<div class="sec">' + cabeza('Conclusión', 'Lectura de la evaluación') + parr.map(x => '<p class="parrafo">' + md(x) + '</p>').join('') + '</div>';

    // Guías clínicas (solo bloques con cita)
    const gs = (f.guias || []).filter(id => EV.bloques[id] && EV.bloques[id].lugar === 'guias');
    if (gs.length) {
      const filas = gs.map(id => { const b = bloque(id); return '<tr><td style="width:30%">' + md(b.recomendacion) + '</td><td>' + md(b.respaldo) + '</td></tr>'; }).join('');
      h += '<div class="sec">' + cabeza('Actividad física y reposo', 'Qué dicen las guías clínicas') + '<table class="tb"><thead><tr><th>Recomendación</th><th>Respaldo</th></tr></thead><tbody>' + filas + '</tbody></table>' + nota(bloque('lumbar_guias_nota').texto) + '</div>';
    }

    // Plan
    const plan = (f.plan || []).map(x => (x.t === 'bib' ? (EV.bloques[x.id] ? bloque(x.id).texto : '') : String(x.texto || '').trim())).filter(Boolean);
    if (plan.length) h += '<div class="sec">' + cabeza('Recomendaciones', f.planTit || 'Plan de trabajo') + '<ol class="lista">' + plan.map(x => '<li>' + md(x) + '</li>').join('') + '</ol></div>';

    // Referencias
    if (refs.length) h += '<div class="sec"><div class="etq">Referencias</div><ol class="refs">' + refs.map(i => '<li>' + md(EV.referencias[i]) + '</li>').join('') + '</ol></div>';

    // Firma
    const quien = String(f.evalua || '').trim().toUpperCase();
    h += '<div class="firma">' + (quien ? '<b>' + esc(quien) + '</b>Kinesiología · The MOVE Club<br>' : '') + '<b style="margin-top:6pt">The MOVE Club</b>Tel. 2944-701014 · @the.move.club</div>';
    return { html: '<div class="ik-doc">' + h + '</div>', avisos: avisos, refs: refs };
  }

  // ---------- Pantalla ----------

  const CSS_UI = `
.ik h2{font:700 16px var(--display);margin:22px 0 8px}
.ik-aclara{color:var(--gris);font-size:12.5px;margin:4px 0 0}
.ik-caja{background:var(--hoja);border:1px solid var(--linea);border-radius:var(--radio);padding:14px;margin:12px 0}
.ik-caja h2{margin:0 0 4px}
.ik-aviso{background:var(--naranja-claro);color:#7a5209;border-radius:8px;padding:8px 11px;font-size:13px;margin:8px 0}
.ik-priv{background:var(--verde-claro);color:var(--verde-texto);border-radius:8px;padding:8px 11px;font-size:13px;margin:8px 0}
.ik-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
.ik label{display:grid;gap:4px;font-size:13px;font-weight:600}
.ik input:not([type=checkbox]):not([type=file]),.ik select,.ik textarea{width:100%;padding:9px 11px;border:1.5px solid var(--linea);border-radius:8px;background:var(--hoja);font:inherit;font-weight:400;min-width:0}
.ik .ancho{grid-column:1/-1}
.ik-fila{display:grid;gap:8px;grid-template-columns:1fr auto;align-items:start;border-top:1px solid var(--suave);padding:8px 0}
.ik-fila:first-of-type{border-top:0}
.ik-fila .ik-campos{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}
.ik-x{background:none;border:0;color:var(--gris);font-size:18px;padding:6px 8px}
.ik-checks label{display:flex;gap:8px;align-items:flex-start;font-weight:400;font-size:13.5px;padding:4px 0}
.ik-checks input{width:auto;flex:none;margin-top:3px}
.ik-fotos{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(250px,1fr))}
.ik-foto img{width:100%;height:auto;border-radius:8px;display:block}
.ik-foto .ik-meta{font-size:12.5px;color:var(--gris);margin:6px 0}
.ik-barra{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0}
.ik-hoja{background:#fff;color:#111312;border:1px solid var(--linea);border-radius:6px;padding:18px 20px;margin:12px 0;max-width:794px;overflow-x:auto}
.ik-zonas{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.ik-zonas button{padding:7px 12px;border-radius:99px;border:1.5px solid var(--linea);background:var(--hoja);color:inherit;font:inherit;font-size:13px;cursor:pointer}
.ik-zonas button.on{background:var(--verde-claro);border-color:var(--verde);color:var(--verde-texto);font-weight:700}
.ik-zonas button i{font-style:normal;font-size:11px;opacity:.75;margin-left:4px}
.ik-test{border:1px solid var(--linea);border-radius:var(--radio);padding:10px 12px;margin:8px 0;background:var(--hoja)}
.ik-test.hecho{border-color:var(--verde)}
.ik-test h4{margin:0;font:700 13.5px var(--texto)}
.ik-test .ik-sub{font-size:12px;color:var(--gris);margin:2px 0 6px}
.ik-lados{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ik-lado b{font-size:11px;letter-spacing:.05em;color:var(--gris)}
.ik-pn{display:flex;gap:6px;margin:4px 0}
.ik-pn button{flex:1;padding:7px 4px;border-radius:8px;border:1.5px solid var(--linea);background:var(--hoja);color:inherit;font:inherit;font-size:12.5px;cursor:pointer}
.ik-pn button.on-pos{background:var(--rojo-claro);border-color:var(--rojo);color:var(--rojo);font-weight:700}
.ik-pn button.on-neg{background:var(--verde-claro);border-color:var(--verde);color:var(--verde-texto);font-weight:700}
.ik-extra{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:6px}
.ik-extra label{font-size:12px}
.ik-extra label.chk{display:flex;gap:8px;align-items:flex-start;font-weight:400}
.ik-extra label.chk input{width:auto;margin-top:3px}
.ik-pie{position:sticky;bottom:0;background:var(--papel);padding:10px 0;margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid var(--linea)}
`;

  const CSS_IMP = '@page{size:A4;margin:13mm 14mm 14mm 14mm}html,body{margin:0;padding:0;background:#fff}' + CSS_DOC;

  const FILAS_VACIAS = {
    antecedentes: () => ({ aspecto: '', dato: '' }),
    resumen: () => '',
    pruebas: () => ({ prueba: '', resultado: '', lectura: '', tono: '' }),
    movilidad: () => ({ nombre: '', tipo: 'libre', d: '', i: '', lectura: '' }),
    hallazgos: () => ({ gesto: '', pill: '', tono: 'ambar', texto: '' }),
    plan: () => ({ t: 'libre', texto: '' }),
  };
  const TIPOS_MOV = [['libre', 'Otra medición'], ['tobillo', 'Tobillo (flexión dorsal)'], ['rot_int', 'Rotación interna de cadera'], ['rot_ext', 'Rotación externa de cadera'], ['rotacion_total', 'Rotación total de cadera (se calcula)']];
  const TONOS = [['', 'Automático'], ['verde', 'Verde: sin hallazgo'], ['ambar', 'Ámbar: atención'], ['rojo', 'Rojo: presente'], ['gris', 'Gris']];

  function borradorVacio(persona) {
    return {
      nombre: '', edad: '', fecha: hoyIso(), region: '', evalua: persona || '',
      antecedentes: [{ aspecto: 'Contexto', dato: '' }, { aspecto: 'Síntoma', dato: '' }, { aspecto: 'Momento de la evaluación', dato: '' }, { aspecto: 'Diagnóstico kinésico', dato: '' }],
      resumen: [''],
      res: {},
      pruebasEtq: 'Examen kinésico', pruebasTit: 'Otras pruebas', pruebas: [FILAS_VACIAS.pruebas()], pruebasNota: '', evPruebas: false,
      movTit: 'Rango de movimiento y asimetrías', movilidad: [FILAS_VACIAS.movilidad()], movNota: '',
      fotosTit: 'Sentadilla', hallazgos: [],
      cargaTxt: '', cargaDestacar: '', cargaEvid: true, evCarga: false,
      conclusion: '', guias: [], plan: [FILAS_VACIAS.plan()],
    };
  }

  function crear(c) {
    const doc = raiz.document;
    const CLAVE = 'pulso_ik_borrador';
    const persona = () => (c.persona ? c.persona() : '') || '';
    const S = { v: 'form', zona: '', sec: 0, f: null, fotos: { perfil: null, frente: null, extra: [] }, msg: '', leyendo: '', errores: [] };
    let pose = null, reloj = null;

    try { const g = raiz.sessionStorage && raiz.sessionStorage.getItem(CLAVE); if (g) S.f = Object.assign(borradorVacio(persona()), JSON.parse(g)); } catch (e) { S.f = null; }
    if (!S.f) S.f = borradorVacio(persona());

    if (doc && !doc.getElementById('ik-estilos')) {
      const st = doc.createElement('style');
      st.id = 'ik-estilos';
      st.textContent = CSS_UI + CSS_DOC;
      doc.head.appendChild(st);
    }

    function guardar() {
      clearTimeout(reloj);
      reloj = setTimeout(() => { try { raiz.sessionStorage.setItem(CLAVE, JSON.stringify(S.f)); } catch (e) { /* sin lugar: el borrador no se guarda */ } }, 300);
    }

    // ---------- Lector de movimiento (MediaPipe, en el dispositivo) ----------

    async function cargarPose() {
      if (pose) return pose;
      pose = (async () => {
        const m = await import(MEDIAPIPE + '/vision_bundle.mjs');
        const files = await m.FilesetResolver.forVisionTasks(MEDIAPIPE + '/wasm');
        return m.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODELO, delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1 });
      })();
      pose.catch(() => { pose = null; });
      return pose;
    }

    // Dibuja el esqueleto sobre la foto limpia; sin números cuando se corrigió un valor a mano
    function componer(foto) {
      const w = foto.base.width, h = foto.base.height;
      const cv = doc.createElement('canvas');
      cv.width = w; cv.height = h;
      const x = cv.getContext('2d');
      x.drawImage(foto.base, 0, 0);
      const ancho = Math.max(4, Math.round(w / 260));
      x.strokeStyle = x.fillStyle = '#f2c200';
      x.lineWidth = ancho; x.lineJoin = 'round'; x.lineCap = 'round';
      foto.dibujo.lineas.forEach(l => {
        x.beginPath(); l.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke();
        l.forEach(p => { x.beginPath(); x.arc(p[0], p[1], ancho * 1.4, 0, Math.PI * 2); x.fill(); });
      });
      if (!foto.editado) {
        const tam = Math.max(16, Math.round(w / 46));
        x.font = '700 ' + tam + 'px Arial, sans-serif';
        x.lineWidth = Math.max(2, tam / 9); x.strokeStyle = '#141414'; x.fillStyle = '#f2c200';
        foto.dibujo.etiquetas.forEach(e => {
          const t = e.t.replace('{flexion}', foto.auto.flexion).replace('{tronco}', foto.auto.tronco);
          const tx = e.lado ? (e.lado > 0 ? e.xy[0] + ancho * 3 : e.xy[0] - ancho * 3 - x.measureText(t).width) : e.xy[0] + ancho * 3;
          const ty = e.xy[1] + (e.dy || 0) * ancho * 3;
          x.strokeText(t, tx, ty); x.fillText(t, tx, ty);
        });
      }
      foto.dataUrl = cv.toDataURL('image/jpeg', 0.85);
    }

    async function leerFoto(vista, archivo) {
      S.leyendo = vista; S.msg = 'Cargando el lector de movimiento (la primera vez tarda unos segundos)…'; c.recargar();
      try {
        const lector = await cargarPose();
        S.msg = 'Leyendo la foto…'; c.recargar();
        const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
        const esc2 = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
        const base = doc.createElement('canvas');
        base.width = Math.round(bmp.width * esc2); base.height = Math.round(bmp.height * esc2);
        base.getContext('2d').drawImage(bmp, 0, 0, base.width, base.height);
        const r = lector.detect(base);
        if (!r.landmarks || !r.landmarks.length) {
          S.fotos[vista] = { vista, estado: 'sin_deteccion', incluir: false, aviso: 'No se detectó una persona. Probá con otra foto: cuerpo entero, buena luz y nadie más en el cuadro.' };
        } else {
          const L = vista === 'perfil' ? leerPerfil(puntos(r.landmarks[0], base.width, base.height)) : leerFrente(puntos(r.landmarks[0], base.width, base.height));
          const ok = L.conf >= CRIT.visibilidadMin;
          const foto = { vista, estado: ok ? 'ok' : 'revisar', conf: Math.round(L.conf * 100) / 100, medidas: L.medidas, auto: Object.assign({}, L.medidas), dibujo: L.dibujo, base, incluir: ok, editado: false,
            aviso: ok ? '' : 'Se ve poco el cuerpo en esta foto: revisá que los puntos caigan bien antes de incluirla.' };
          componer(foto);
          S.fotos[vista] = foto;
        }
        S.msg = '';
      } catch (e) {
        S.msg = '';
        S.fotos[vista] = null;
        c.aviso('No se pudo leer la foto. Revisá la conexión (el lector se baja la primera vez) y probá de nuevo.');
      }
      S.leyendo = '';
      c.recargar();
    }

    async function agregarExtra(archivo) {
      try {
        const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
        const e2 = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
        const cv = doc.createElement('canvas');
        cv.width = Math.round(bmp.width * e2); cv.height = Math.round(bmp.height * e2);
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
        S.fotos.extra.push({ dataUrl: cv.toDataURL('image/jpeg', 0.85), titulo: '', pie: '' });
        c.recargar();
      } catch (e) { c.aviso('No se pudo abrir esa foto.'); }
    }

    // ---------- Formulario ----------

    const inp = (ruta, valor, extra) => '<input data-ik="' + ruta + '" value="' + esc(valor) + '" ' + (extra || '') + '>';
    const area = (ruta, valor, filas, ph) => '<textarea data-ik="' + ruta + '" rows="' + (filas || 2) + '" placeholder="' + esc(ph || '') + '">' + esc(valor) + '</textarea>';
    const sel = (ruta, valor, ops) => '<select data-ik="' + ruta + '">' + ops.map(o => '<option value="' + esc(o[0]) + '"' + (o[0] === valor ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    const quitar = (lista, i) => '<button type="button" class="ik-x" title="Quitar" aria-label="Quitar" data-accion="ik-quitar" data-lista="' + lista + '" data-i="' + i + '">✕</button>';
    const agregar = (lista, texto) => '<button type="button" class="boton claro" data-accion="ik-agregar" data-lista="' + lista + '">＋ ' + texto + '</button>';
    const evidencia = (lugar, lista, marcados, attr) => Object.keys(EV.bloques).filter(id => EV.bloques[id].lugar === lugar).map(id => '<label><input type="checkbox" ' + attr + '="' + id + '"' + (marcados.indexOf(id) >= 0 ? ' checked' : '') + '><span>' + esc(EV.bloques[id].nombre) + '</span></label>').join('');

    function cajaDatos(f) {
      return '<div class="ik-caja"><h2>1. Datos del socio</h2><div class="ik-grid">' +
        '<label class="ancho">Nombre y apellido' + inp('nombre', f.nombre, 'maxlength="120" placeholder="Nombre y apellido" required') + '</label>' +
        '<label>Edad' + inp('edad', f.edad, 'inputmode="numeric" maxlength="3" placeholder="40"') + '</label>' +
        '<label>Fecha de la evaluación' + inp('fecha', f.fecha, 'type="date"') + '</label>' +
        '<label>Zona evaluada' + inp('region', f.region, 'maxlength="60" placeholder="Rodilla, columna lumbar…"') + '</label>' +
        '<label>Evaluó' + inp('evalua', f.evalua, 'maxlength="80" placeholder="Lic. Nombre Apellido"') + '</label></div></div>';
    }

    function cajaAntecedentes(f) {
      return '<div class="ik-caja"><h2>2. Antecedentes y estado actual</h2><p class="ik-aclara">Contá solo lo que dijo el socio y lo que se midió. Podés usar **negrita**.</p>' +
        f.antecedentes.map((a, i) => '<div class="ik-fila"><div class="ik-campos">' + '<label>Aspecto' + inp('antecedentes.' + i + '.aspecto', a.aspecto, 'maxlength="60"') + '</label>' + '<label class="ancho">Dato' + area('antecedentes.' + i + '.dato', a.dato, 2) + '</label></div>' + quitar('antecedentes', i) + '</div>').join('') +
        '<div class="ik-barra">' + agregar('antecedentes', 'Agregar fila') + '</div>' +
        '<h2>Resumen (opcional)</h2><p class="ik-aclara">Una frase por línea, por ejemplo «**Diagnóstico:** …».</p>' +
        f.resumen.map((x, i) => '<div class="ik-fila"><div class="ik-campos">' + area('resumen.' + i, x, 2) + '</div>' + quitar('resumen', i) + '</div>').join('') +
        '<div class="ik-barra">' + agregar('resumen', 'Agregar punto') + '</div></div>';
    }

    function cajaPruebas(f) {
      return '<div class="ik-caja"><h2>5. Otras pruebas</h2><div class="ik-grid"><label>Rótulo de la sección' + inp('pruebasEtq', f.pruebasEtq, 'maxlength="60"') + '</label><label>Título' + inp('pruebasTit', f.pruebasTit, 'maxlength="60"') + '</label></div>' +
        '<p class="ik-aclara">Si el resultado es «positivo» o «negativo», la lectura y el color se completan solos.</p>' +
        f.pruebas.map((x, i) => '<div class="ik-fila"><div class="ik-campos"><label>Prueba' + inp('pruebas.' + i + '.prueba', x.prueba, 'maxlength="120"') + '</label><label>Resultado' + inp('pruebas.' + i + '.resultado', x.resultado, 'maxlength="40" list="ik-res"') + '</label><label>Lectura (opcional)' + inp('pruebas.' + i + '.lectura', x.lectura, 'maxlength="60"') + '</label><label>Color' + sel('pruebas.' + i + '.tono', x.tono || '', TONOS) + '</label></div>' + quitar('pruebas', i) + '</div>').join('') +
        '<datalist id="ik-res"><option value="positivo"><option value="negativo"></datalist>' +
        '<div class="ik-barra">' + agregar('pruebas', 'Agregar prueba') + '</div>' +
        '<label>Interpretación de las pruebas (opcional)' + area('pruebasNota', f.pruebasNota, 2) + '</label>' +
        '<div class="ik-checks">' + evidencia('nota_pruebas', 'ev', f.evPruebas ? ['cintilla_diagnostico'] : [], 'data-ik-ev-pruebas') + '</div></div>';
    }

    const nHechos = (z) => { let n = 0; const res = S.f.res || {}; TS[z].secs.forEach(sec => sec.items.forEach(it => { if (!vacioRes(res[claveRes(z, sec.etq, it.n)])) n++; })); return n; };

    function controlHtml(key, c, i, v) {
      const val = v && v.c ? v.c[i] : '';
      const at = 'data-ikr="' + esc(key) + '" data-ikc="' + i + '" data-ikt="' + c.t + '"';
      if (c.t === 'chk') return '<label class="chk"><input type="checkbox" ' + at + (val === true ? ' checked' : '') + '><span>' + esc(c.l) + '</span></label>';
      if (c.t === 'sel') return '<label>' + esc(c.l) + '<select ' + at + '>' + (c.o || []).map(o => '<option value="' + esc(o) + '"' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label>';
      return '<label>' + esc(c.l) + '<input ' + at + ' value="' + esc(val) + '"' + (c.t === 'num' ? ' inputmode="decimal" maxlength="8"' : ' maxlength="200"') + '></label>';
    }

    function itemZona(z, sec, it) {
      const key = claveRes(z, sec.etq, it.n);
      const v = (S.f.res || {})[key] || {};
      const hecho = !vacioRes(v);
      const cab = '<h4>' + esc(it.n) + '</h4>' + ((it.s || it.r) ? '<div class="ik-sub">' + esc([it.s, it.r].filter(Boolean).join(' — ')) + '</div>' : '');
      if (sec.k === 'escalas') return '<div class="ik-test' + (hecho ? ' hecho' : '') + '">' + cab + '<label>Puntaje / resultado<input data-ikr="' + esc(key) + '" data-ikt="esc" value="' + esc(v.v || '') + '" maxlength="60"></label></div>';
      const extra = (it.c || []).length ? '<div class="ik-extra">' + it.c.map((c, i) => controlHtml(key, c, i, v)).join('') + '</div>' : '';
      if (it.k === 'test') {
        const lado = (k, t) => '<div class="ik-lado"><b>' + t + '</b><div class="ik-pn" data-pn="' + esc(key) + '|' + k + '"><button type="button" data-accion="ik-res" data-key="' + esc(key) + '" data-lado="' + k + '" data-v="pos" class="' + (v[k] === 'pos' ? 'on-pos' : '') + '">+ POS</button><button type="button" data-accion="ik-res" data-key="' + esc(key) + '" data-lado="' + k + '" data-v="neg" class="' + (v[k] === 'neg' ? 'on-neg' : '') + '">– NEG</button></div></div>';
        return '<div class="ik-test' + (hecho ? ' hecho' : '') + '" id="ikt-' + esc(key) + '">' + cab + '<div class="ik-lados">' + lado('d', 'DERECHA / BILATERAL') + lado('i', 'IZQUIERDA') + '</div>' + extra + '</div>';
      }
      return '<div class="ik-test' + (hecho ? ' hecho' : '') + '">' + cab + extra + '</div>';
    }

    function cajaZonas(f) {
      const zs = Object.keys(TS);
      const botones = '<div class="ik-zonas">' + zs.map(z => '<button type="button" data-accion="ik-zona" data-z="' + z + '" class="' + (S.zona === z ? 'on' : '') + '">' + TS[z].n + (nHechos(z) ? '<i>' + nHechos(z) + '</i>' : '') + '</button>').join('') + '</div>';
      let cuerpo = '<p class="ik-aclara">Elegí la zona: están las pruebas de cada planilla, con su sensibilidad/especificidad y cita. Marcá solo las que hiciste: lo que no marques no aparece en el informe.</p>';
      if (S.zona && TS[S.zona]) {
        const Z = TS[S.zona], sec = Z.secs[Math.min(S.sec, Z.secs.length - 1)];
        cuerpo += '<div class="ik-zonas">' + Z.secs.map((x, i) => '<button type="button" data-accion="ik-sec" data-i="' + i + '" class="' + (x === sec ? 'on' : '') + '">' + esc(x.etq) + '</button>').join('') + '</div>' + sec.items.map(it => itemZona(S.zona, sec, it)).join('');
      }
      return '<div class="ik-caja"><h2>4. Pruebas por zona</h2>' + botones + cuerpo + '</div>';
    }

    function cajaMovilidad(f) {
      return '<div class="ik-caja"><h2>6. Movilidad</h2><p class="ik-aclara">Cargá derecha e izquierda: la asimetría y la lectura se calculan solas (criterios de MOVE: asimetría menor al 10 %, tobillo mayor a 40°, rotación total de cadera mayor a 90°).</p>' +
        f.movilidad.map((x, i) => '<div class="ik-fila"><div class="ik-campos"><label class="ancho">Medición' + inp('movilidad.' + i + '.nombre', x.nombre, 'maxlength="120"') + '</label><label>Tipo' + sel('movilidad.' + i + '.tipo', x.tipo, TIPOS_MOV) + '</label>' +
          (x.tipo === 'rotacion_total' ? '' : '<label>Derecha (°)' + inp('movilidad.' + i + '.d', x.d, 'inputmode="decimal" maxlength="6"') + '</label><label>Izquierda (°)' + inp('movilidad.' + i + '.i', x.i, 'inputmode="decimal" maxlength="6"') + '</label>') +
          '<label>Lectura propia (opcional)' + inp('movilidad.' + i + '.lectura', x.lectura, 'maxlength="40" placeholder="Ej: limitada"') + '</label></div>' + quitar('movilidad', i) + '</div>').join('') +
        '<div class="ik-barra">' + agregar('movilidad', 'Agregar medición') + '<button type="button" class="boton claro" data-accion="ik-mov-cadera">＋ Tobillo y cadera</button></div>' +
        '<label>Nota extra (opcional)' + inp('movNota', f.movNota, 'maxlength="300"') + '</label></div>';
    }

    function tarjetaFoto(v, etiqueta) {
      const ft = S.fotos[v];
      const entrada = '<label>' + (ft ? 'Cambiar la foto' : 'Elegir la foto') + '<input type="file" accept="image/*" data-ik-foto="' + v + '"></label>';
      if (S.leyendo === v) return '<div class="ik-foto"><b>' + etiqueta + '</b><p class="ik-aclara">' + esc(S.msg) + '</p></div>';
      if (!ft) return '<div class="ik-foto"><b>' + etiqueta + '</b><p class="ik-aclara">Cuerpo entero, de ' + (v === 'perfil' ? 'costado' : 'frente') + ', en lo más profundo de la sentadilla.</p>' + entrada + '</div>';
      if (ft.estado === 'sin_deteccion') return '<div class="ik-foto"><b>' + etiqueta + '</b><div class="ik-aviso">' + esc(ft.aviso) + '</div>' + entrada + '</div>';
      const m = ft.medidas;
      const datos = v === 'perfil'
        ? '<div class="ik-grid"><label>Flexión de rodilla (°)<input data-ik-med="flexion" data-vista="perfil" value="' + esc(m.flexion) + '" inputmode="numeric" maxlength="3"></label><label>Tronco (°)<input data-ik-med="tronco" data-vista="perfil" value="' + esc(m.tronco) + '" inputmode="numeric" maxlength="3"></label></div><p class="ik-meta">Profundidad: ' + esc(m.profundidad) + ' · lado medido: ' + esc(m.lado) + '.</p>'
        : '<p class="ik-meta">Rodilla hacia adentro respecto del pie: derecha ' + num(m.adentro.derecha) + '°, izquierda ' + num(m.adentro.izquierda) + '° (negativo = hacia afuera). ' + (m.colapso.length ? 'Colapso hacia adentro en la ' + esc(m.colapso.join(' y ')) + '.' : 'Sin colapso hacia adentro.') + '</p>';
      return '<div class="ik-foto"><b>' + etiqueta + '</b><img src="' + ft.dataUrl + '" alt="Foto con la lectura automática">' + (ft.aviso ? '<div class="ik-aviso">' + esc(ft.aviso) + '</div>' : '') + datos +
        '<div class="ik-checks"><label><input type="checkbox" data-ik-incluir="' + v + '"' + (ft.incluir ? ' checked' : '') + '><span>Incluir en el informe</span></label></div>' + entrada + '<button type="button" class="boton claro" data-accion="ik-foto-quitar" data-vista="' + v + '">Quitar</button></div>';
    }

    function cajaFotos(f) {
      return '<div class="ik-caja"><h2>7. Calidad de movimiento</h2><p class="ik-aclara">Subí las fotos de la sentadilla: se leen en este dispositivo (no se suben a ningún lado) y dibujan el esqueleto con los ángulos. Son medidas aproximadas, con unos 10° de error en la rodilla: mirá la foto y corregí el número si hace falta.</p>' +
        '<label>Nombre de la prueba' + inp('fotosTit', f.fotosTit, 'maxlength="60" placeholder="Sentadilla overhead"') + '</label>' +
        '<div class="ik-fotos" style="margin-top:10px">' + tarjetaFoto('perfil', 'Perfil') + tarjetaFoto('frente', 'Frente') + '</div>' +
        (S.fotos.extra.length ? '<h2>Otras fotos</h2>' + S.fotos.extra.map((e, i) => '<div class="ik-fila"><div class="ik-campos"><img src="' + e.dataUrl + '" alt="" style="max-width:160px;border-radius:8px"><label>Título<input data-ik-extra="titulo" data-i="' + i + '" value="' + esc(e.titulo) + '" maxlength="80" placeholder="Rotación interna de cadera."></label><label>Pie de foto<input data-ik-extra="pie" data-i="' + i + '" value="' + esc(e.pie) + '" maxlength="200" placeholder="En prono: derecha 32° e izquierda 28° (goniómetro)."></label></div><button type="button" class="ik-x" title="Quitar" aria-label="Quitar" data-accion="ik-extra-quitar" data-i="' + i + '">✕</button></div>').join('') : '') +
        '<div class="ik-barra"><label>＋ Agregar otra foto (sin lectura automática)<input type="file" accept="image/*" data-ik-extra-nueva="1"></label></div>' +
        '<h2>Hallazgos propios (opcional)</h2>' +
        f.hallazgos.map((x, i) => '<div class="ik-fila"><div class="ik-campos"><label>Gesto' + inp('hallazgos.' + i + '.gesto', x.gesto, 'maxlength="40" placeholder="Cabeza y cuello"') + '</label><label>Etiqueta' + inp('hallazgos.' + i + '.pill', x.pill, 'maxlength="40" placeholder="extendidos hacia atrás"') + '</label><label>Color' + sel('hallazgos.' + i + '.tono', x.tono, TONOS.slice(1)) + '</label><label class="ancho">Detalle' + inp('hallazgos.' + i + '.texto', x.texto, 'maxlength="200"') + '</label></div>' + quitar('hallazgos', i) + '</div>').join('') +
        '<div class="ik-barra">' + agregar('hallazgos', 'Agregar hallazgo') + '</div></div>';
    }

    function cajaCarga(f) {
      const cg = leerCarga(f.cargaTxt, f.fecha || hoyIso());
      return '<div class="ik-caja"><h2>8. Carga de carrera (opcional)</h2><p class="ik-aclara">Para lesiones de corredores: una salida por línea, con fecha y kilómetros (ej: «13/11 4,3»). Con eso se arma el gráfico, las semanas y la razón de carga aguda:crónica.</p>' +
        '<label>Salidas' + area('cargaTxt', f.cargaTxt, 6, '13/11 4,3\n16/11 15,2') + '</label>' +
        (cg.errores.length ? '<div class="ik-aviso">' + cg.errores.map(esc).join('<br>') + '</div>' : (f.cargaTxt.trim() && cg.regs.length < 2 ? '<div class="ik-aviso">Hacen falta al menos 2 salidas.</div>' : '')) +
        '<label>Marcar como pico desde el día (opcional)' + inp('cargaDestacar', f.cargaDestacar, 'maxlength="12" placeholder="7/12"') + '</label>' +
        '<div class="ik-checks"><label><input type="checkbox" data-ik-flag="cargaEvid"' + (f.cargaEvid !== false ? ' checked' : '') + '><span>Incluir «Por qué importa la carga» (Gabbett 2016, Bowen 2019, Ding 2026)</span></label>' + evidencia('carga_contexto', 'ev', f.evCarga ? ['cintilla_carga_factores'] : [], 'data-ik-ev-carga') + '</div></div>';
    }

    function cajaCierre(f) {
      const bibPlan = Object.keys(EV.bloques).filter(id => EV.bloques[id].lugar === 'plan');
      return '<div class="ik-caja"><h2>9. Conclusión</h2><label>Lectura de la evaluación' + area('conclusion', f.conclusion, 5, 'Interpretación con los datos de este informe. Los párrafos se separan con una línea en blanco.') + '</label></div>' +
        '<div class="ik-caja"><h2>10. Guías clínicas (opcional)</h2><p class="ik-aclara">Son textos con cita ya revisados. Las referencias se agregan solas.</p><div class="ik-checks">' + evidencia('guias', 'ev', f.guias, 'data-ik-guia') + '</div></div>' +
        '<div class="ik-caja"><h2>11. Plan</h2><p class="ik-aclara">Escribí el plan o sumá bloques con cita. Todo lo que afirme una guía necesita su cita.</p>' +
        f.plan.map((x, i) => '<div class="ik-fila"><div class="ik-campos">' + (x.t === 'bib' ? '<p class="ik-aclara ancho"><b>Con cita:</b> ' + esc(EV.bloques[x.id] ? EV.bloques[x.id].nombre : x.id) + '</p>' : '<label class="ancho">Paso del plan' + area('plan.' + i + '.texto', x.texto, 2, '**Mantenerse activo:** …') + '</label>') + '</div>' + quitar('plan', i) + '</div>').join('') +
        '<div class="ik-barra">' + agregar('plan', 'Agregar paso') + '<select id="ik-plan-bib">' + '<option value="">Agregar bloque con cita…</option>' + bibPlan.map(id => '<option value="' + id + '">' + esc(EV.bloques[id].nombre) + '</option>').join('') + '</select><button type="button" class="boton claro" data-accion="ik-plan-bib">Agregar</button></div></div>';
    }

    function vistaForm() {
      const f = S.f;
      return '<h1 class="titulo">Informe kinésico</h1>' +
        '<div class="ik-priv">🔒 Todo se arma en este dispositivo: lo que escribas y las fotos no se envían ni se guardan en el servidor. El borrador se borra al cerrar esta pestaña.</div>' +
        '<p class="ik-aclara">Informe de evaluación solo de kinesiología (sin muñeco anatómico), para pasar a los kinesiólogos. Completá lo que tengas: lo vacío no aparece.</p>' +
        cajaDatos(f) + cajaAntecedentes(f) + cajaZonas(f) + cajaPruebas(f) + cajaMovilidad(f) + cajaFotos(f) + cajaCarga(f) + cajaCierre(f) +
        '<div class="ik-pie"><button type="button" class="boton verde" data-accion="ik-previa">Ver el informe</button><button type="button" class="boton claro" data-accion="ik-borrar">Borrar todo</button></div>';
    }

    function vistaPrevia() {
      let r;
      try { r = htmlInforme(S.f, S.fotos); } catch (e) { return '<h1 class="titulo">Informe kinésico</h1><div class="ik-aviso">No se pudo armar el informe: ' + esc(e.message) + '</div><button class="boton claro" data-accion="ik-editar">Volver</button>'; }
      return '<div class="ik-barra"><button class="boton claro" data-accion="ik-editar">← Seguir editando</button><button class="boton verde" data-accion="ik-imprimir">🖨️ Imprimir / guardar PDF</button></div>' +
        (r.avisos.length ? '<div class="ik-aviso">' + r.avisos.map(esc).join('<br>') + '</div>' : '') +
        '<p class="ik-aclara">En el cuadro de impresión elegí «Guardar como PDF». Revisá el informe antes de pasarlo.</p>' +
        '<div class="ik-hoja">' + r.html + '</div>';
    }

    function vista() {
      if (!S.f.evalua && !S.evaluaPuesto) { S.f.evalua = persona(); S.evaluaPuesto = true; }   // el nombre de quien entró (la sesión empieza después de crear el módulo)
      return '<section class="ik">' + (S.v === 'previa' ? vistaPrevia() : vistaForm()) + '</section>';
    }

    // ---------- Acciones ----------

    function imprimir() {
      let r;
      try { r = htmlInforme(S.f, S.fotos); } catch (e) { c.aviso('No se pudo armar el informe.'); return; }
      const fr = doc.createElement('iframe');
      fr.setAttribute('aria-hidden', 'true');
      fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      doc.body.appendChild(fr);
      const d = fr.contentWindow.document;
      d.open();
      d.write('<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe ' + esc(S.f.nombre) + '</title><style>' + CSS_IMP + '</style></head><body>' + r.html + '</body></html>');
      d.close();
      const imgs = Promise.all(Array.from(d.images).map(i => (i.complete ? null : new Promise(ok => { i.onload = i.onerror = ok; }))));
      Promise.race([imgs, new Promise(ok => setTimeout(ok, 4000))]).then(() => setTimeout(() => {
        try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { c.aviso('No se pudo abrir la impresión.'); }
        setTimeout(() => fr.remove(), 60000);
      }, 200));
    }

    function conScroll() { const y = raiz.scrollY; c.recargar(); raiz.scrollTo(0, y); }

    function accion(a, el) {
      const lista = el.dataset.lista, i = Number(el.dataset.i);
      if (a === 'ik-agregar') { S.f[lista].push(FILAS_VACIAS[lista]()); c.recargar(); }
      else if (a === 'ik-quitar') { S.f[lista].splice(i, 1); if (!S.f[lista].length && lista !== 'hallazgos') S.f[lista].push(FILAS_VACIAS[lista]()); guardar(); c.recargar(); }
      else if (a === 'ik-mov-cadera') {
        const base = S.f.movilidad.filter(x => String(x.nombre || '').trim() || x.d || x.i);
        S.f.movilidad = base.concat([
          { nombre: 'Movilidad de tobillo (flexión dorsal en estocada)', tipo: 'tobillo', d: '', i: '', lectura: '' },
          { nombre: 'Rotación interna de cadera', tipo: 'rot_int', d: '', i: '', lectura: '' },
          { nombre: 'Rotación externa de cadera', tipo: 'rot_ext', d: '', i: '', lectura: '' },
          { nombre: 'Rotación total de cadera', tipo: 'rotacion_total', d: '', i: '', lectura: '' }]);
        guardar(); c.recargar();
      }
      else if (a === 'ik-plan-bib') {
        const s = doc.getElementById('ik-plan-bib');
        if (!s || !s.value) { c.aviso('Elegí un bloque de la lista.'); return; }
        const vacio = S.f.plan.length === 1 && S.f.plan[0].t === 'libre' && !String(S.f.plan[0].texto).trim();
        if (vacio) S.f.plan = [];
        S.f.plan.push({ t: 'bib', id: s.value }); guardar(); c.recargar();
      }
      else if (a === 'ik-zona') { S.zona = S.zona === el.dataset.z ? '' : el.dataset.z; S.sec = 0; conScroll(); }
      else if (a === 'ik-sec') { S.sec = i; conScroll(); }
      else if (a === 'ik-res') {
        const key = el.dataset.key, k = el.dataset.lado, v = el.dataset.v;
        const r = S.f.res[key] = S.f.res[key] || { c: {} };
        r[k] = r[k] === v ? '' : v; guardar();
        const caja = el.closest('.ik-pn');
        caja.querySelectorAll('button').forEach(b => { b.className = r[k] === b.dataset.v ? 'on-' + b.dataset.v : ''; });
        const t = el.closest('.ik-test'); if (t) t.classList.toggle('hecho', !vacioRes(r));
      }
      else if (a === 'ik-foto-quitar') { S.fotos[el.dataset.vista] = null; c.recargar(); }
      else if (a === 'ik-extra-quitar') { S.fotos.extra.splice(i, 1); c.recargar(); }
      else if (a === 'ik-previa') {
        if (!String(S.f.nombre).trim()) { c.aviso('Falta el nombre del socio.'); return; }
        S.v = 'previa'; c.recargar(); raiz.scrollTo(0, 0);
      }
      else if (a === 'ik-editar') { S.v = 'form'; c.recargar(); raiz.scrollTo(0, 0); }
      else if (a === 'ik-imprimir') imprimir();
      else if (a === 'ik-borrar') {
        if (!raiz.confirm('¿Borrar todo lo cargado en este informe? No se puede deshacer.')) return;
        S.f = borradorVacio(persona()); S.fotos = { perfil: null, frente: null, extra: [] }; S.v = 'form';
        try { raiz.sessionStorage.removeItem(CLAVE); } catch (e) { /* nada que borrar */ }
        c.recargar(); raiz.scrollTo(0, 0);
      }
    }

    function setRuta(ruta, valor) {
      const p = ruta.split('.');
      let o = S.f;
      for (let k = 0; k < p.length - 1; k++) o = o[p[k]];
      o[p[p.length - 1]] = valor;
    }

    function setCampo(t) {
      const d = t.dataset, key = d.ikr;
      const r = S.f.res[key] = S.f.res[key] || { c: {} };
      if (d.ikt === 'esc') r.v = t.value;
      else r.c[d.ikc] = d.ikt === 'chk' ? t.checked : (d.ikt === 'sel' && /^[—-]/.test(t.value) ? '' : t.value);
      guardar();
      const caja = t.closest('.ik-test'); if (caja) caja.classList.toggle('hecho', !vacioRes(r));
    }

    const app = doc && doc.getElementById('app');
    if (app) {
      app.addEventListener('input', ev => {
        const t = ev.target, d = t.dataset || {};
        if (d.ik) { setRuta(d.ik, t.value); guardar(); }
        else if (d.ikr !== undefined) { setCampo(t); }
        else if (d.ikExtra) { S.fotos.extra[Number(d.i)][d.ikExtra] = t.value; }
        else if (d.ikMed) {
          const foto = S.fotos[d.vista], n = aNum(t.value);
          if (foto && n != null) { foto.medidas[d.ikMed] = Math.round(n); foto.editado = true; componer(foto); }
        }
      });
      app.addEventListener('change', ev => {
        const t = ev.target, d = t.dataset || {};
        if (d.ikr !== undefined) { setCampo(t); return; }
        if (d.ik === undefined && !d.ikFoto && !d.ikExtraNueva && d.ikIncluir === undefined && d.ikFlag === undefined && d.ikGuia === undefined && d.ikEvPruebas === undefined && d.ikEvCarga === undefined) return;
        if (d.ik && /\.tipo$/.test(d.ik)) { setRuta(d.ik, t.value); guardar(); c.recargar(); }
        else if (d.ikFoto) { if (t.files && t.files[0]) leerFoto(d.ikFoto, t.files[0]); }
        else if (d.ikExtraNueva) { if (t.files && t.files[0]) agregarExtra(t.files[0]); }
        else if (d.ikIncluir !== undefined) { S.fotos[d.ikIncluir].incluir = t.checked; }
        else if (d.ikFlag !== undefined) { S.f[d.ikFlag] = t.checked; guardar(); }
        else if (d.ikGuia !== undefined) {
          S.f.guias = t.checked ? S.f.guias.concat([d.ikGuia]) : S.f.guias.filter(x => x !== d.ikGuia);
          guardar();
        }
        else if (d.ikEvPruebas !== undefined) { S.f.evPruebas = t.checked; guardar(); }
        else if (d.ikEvCarga !== undefined) { S.f.evCarga = t.checked; guardar(); }
        else if (d.ik) { guardar(); }
      });
    }

    return { vista, accion, cargado: () => true, cargar: async () => {}, estado: S };
  }

  const exportar = { crear, htmlInforme, resultadosZonas, claveRes, asimetria, lecturaMovilidad, leerCarga, semanasCarga, leerPerfil, leerFrente, puntos, hallazgosDeFoto, pieDeFoto, borradorVacio, CRIT };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoInformeKine = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
