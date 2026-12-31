// PulsoMOVE · Dirección, «Estado del gym»: cómo viene día por día, qué meses son difíciles y la deserción de cada profe (Emanuel, 31/12/2026). Las cuentas y el permiso están en apps-script/Direccion.js.
// Tocar un número abre sus socios; tocar un socio abre su planilla. No se guarda nada en el aparato.
(function (raiz) {
  const SEDES = [['Todas', 'Todas'], ['bolson', 'El Bolsón'], ['puelo', 'Lago Puelo'], ['bariloche', 'Bariloche']];
  const NOMBRE_SEDE = { bolson: 'El Bolsón', puelo: 'Lago Puelo', bariloche: 'Bariloche', sin: 'Sin sede' };
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const TITULOS = { gracia: 'En gracia (1 a 5 días)', debe: 'Deben hace 6 a 30 días', pausa: 'De vacaciones', baja: 'Bajas reales', abierta: 'De vacaciones, sin volver' };
  const ESTADO = { renovo: '✅ Renovó', corte: '🟠 Renovó con corte', volvio: '🏖️ Volvió de vacaciones', gracia: '🔵 En gracia', debe: '🟠 Debe', pausa: '🏖️ De vacaciones', abierta: '🏖️ De vacaciones', baja: '🔴 Baja real' };
  const dm = iso => (iso ? Number(iso.slice(8, 10)) + '/' + Number(iso.slice(5, 7)) : '');
  const conAnio = iso => dm(iso) + '/' + iso.slice(0, 4);
  const nombreMes = m => MESES[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4);
  const pct = v => v.toFixed(1).replace('.', ',') + ' %';
  const parte = (n, total) => (total ? 100 * n / total : 0);
  const pl = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);

  function mesAtras(iso) {
    const a = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)), d = Number(iso.slice(8, 10));
    return new Date(Date.UTC(a, m - 2, Math.min(d, new Date(Date.UTC(a, m - 1, 0)).getUTCDate()), 12)).toISOString().slice(0, 10);
  }
  const siguiente = iso => new Date(Date.parse(iso + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);

  // Contra el mismo día del mes anterior. Si la diferencia puede ser casualidad, se dice; no se inventa una suba.
  function comparar(x, antes) {
    const p = parte(x[3], x[1]);
    if (!antes || !antes[1] || !x[1]) return { p: p, antes: null, estado: '' };
    const q = parte(antes[3], antes[1]);
    const margen = 1.96 * 100 * Math.sqrt(p / 100 * (1 - p / 100) / x[1] + q / 100 * (1 - q / 100) / antes[1]);
    return { p: p, antes: q, estado: Math.abs(p - q) < margen ? 'igual' : p > q ? 'subio' : 'bajo' };
  }

  const mesMas = (m, n) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 15)).toISOString().slice(0, 7);
  const suma = (l, c) => l.reduce((t, x) => t + x[c], 0);
  const SIN = 'Sin profe', MINIMO = 60;
  // Historial (Direccion.js): [mes, sede, profe, vencían, bajas, vacaciones por definir, en plazo, fuente]. Hasta 2025, planillas; desde 2026, MOVE.
  const cerrados = h => { const abiertos = {}; h.forEach(x => { if (x[6]) abiertos[x[0]] = 1; }); return h.filter(x => !abiertos[x[0]]); };
  const delAnio = x => (x[0] < '2026' ? 'p' : 'm') === x[7];

  // Índice de estacionalidad: cada mes contra el promedio de SU año, así no se mezclan dos formas de contar ni un año bueno con uno malo.
  // El año en curso se compara con los últimos 12 meses cerrados. Lo normal de cada mes pesa más el año con más socios.
  function estacional(historial, sede) {
    const h = cerrados(historial), t = {};
    h.forEach(x => {
      const k = x[7] + x[0], f = t[k] = t[k] || { base: 0, baja: 0, con: 0, bajaCon: 0, b: 0, j: 0 };
      f.base += x[3]; f.baja += x[4];
      if (x[1] !== 'sin') { f.con += x[3]; f.bajaCon += x[4]; }
      if (sede === 'Todas' || x[1] === sede) { f.b += x[3]; f.j += x[4]; }
    });
    // Los que se fueron hace mucho no tienen sede en MOVE: se reparten entre las tres, si no los meses viejos parecen mejores de lo que fueron
    const tasa = k => { const f = t[k]; return !f || !f.b ? null : f.j / f.b * (sede !== 'Todas' && f.bajaCon ? f.baja / f.base / (f.bajaCon / f.con) : 1); };
    const doce = (fuente, hasta) => { const v = []; for (let n = 0; n < 12; n++) v.push(tasa(fuente + mesMas(hasta, -n))); return v.some(x => x === null) ? null : v.reduce((a, b) => a + b, 0) / 12; };
    const anios = [];
    h.filter(delAnio).map(x => x[0].slice(0, 4)).filter((a, i, l) => l.indexOf(a) === i).sort().forEach(a => {
      const fuente = a < '2026' ? 'p' : 'm', con = [];
      for (let m = 1; m <= 12; m++) con.push(a + '-' + String(m).padStart(2, '0'));
      const ultimo = con.filter(m => tasa(fuente + m) !== null).pop(), nivel = ultimo && doce(fuente, ultimo);
      if (nivel) anios.push({ anio: a, nivel: nivel, ultimo: ultimo, tasas: con.map(m => tasa(fuente + m)), indices: con.map(m => { const v = tasa(fuente + m); return v === null ? null : v / nivel; }), bases: con.map(m => (t[fuente + m] || { b: 0 }).b) });
    });
    const normal = [];
    for (let m = 0; m < 12; m++) {
      const v = anios.filter(a => a.indices[m] !== null), peso = v.reduce((s, a) => s + a.bases[m], 0);
      const i = peso ? v.reduce((s, a) => s + a.indices[m] * a.bases[m], 0) / peso : null;
      normal.push({ indice: i, veces: v.length, siempre: v.length > 1 && v.every(a => a.indices[m] > 1.05) ? 'dificil' : v.length > 1 && v.every(a => a.indices[m] < 0.95) ? 'tranquilo' : 'varia' });
    }
    return { anios: anios, normal: normal, nivel: anios.length ? anios[anios.length - 1].nivel : null };
  }

  // Profes con profes, kinesiólogos con kinesiólogos (tipo 'k': readaptación física). El gimnasio que cubre un kinesiólogo no entra en ninguna de las dos.
  const grupo = (h, tipo, personas) => {
    const kines = (personas || []).filter(p => p.tipo === 'kine').map(p => p.nombre);
    return h.filter(x => x[2] !== SIN && (x[8] || '') === tipo && (tipo === 'k') === (kines.indexOf(x[2]) >= 0));
  };

  // Cada uno contra la media de su grupo EN LOS MISMOS MESES. Al que ya no trabaja no se le pide que tenga socios en el último mes. `margen`: cuánto puede alejarse por pura suerte según cuántos socios tiene
  // (2,7 desvíos: mirando a diez profes a la vez, con 2 casi siempre saltaría alguno sin motivo).
  function porProfe(historial, sede, meses, personas, tipo) {
    const todos = grupo(cerrados(historial), tipo || '', personas).filter(x => x[7] === 'm'), casa = {};
    const ficha = p => (personas || []).find(q => q.nombre === p) || {}, seFue = p => ficha(p).hasta || '';
    todos.forEach(x => { if (x[1] !== 'sin') { const c = casa[x[2]] = casa[x[2]] || {}; c[x[1]] = (c[x[1]] || 0) + x[3]; } });
    const sedeDe = p => Object.keys(casa[p] || {}).sort((a, b) => casa[p][b] - casa[p][a])[0];
    const h = todos.filter(x => sede === 'Todas' || sedeDe(x[2]) === sede);
    const lista = h.map(x => x[0]).filter((m, i, l) => l.indexOf(m) === i).sort().slice(-meses), media = {};
    lista.forEach(m => { const f = h.filter(x => x[0] === m); media[m] = suma(f, 4) / suma(f, 3); });
    const r = h.map(x => x[2]).filter((p, i, l) => l.indexOf(p) === i).map(p => {
      const f = h.filter(x => x[2] === p && lista.indexOf(x[0]) >= 0), n = suma(f, 3), b = suma(f, 4);
      const esperadas = f.reduce((s, x) => s + x[3] * media[x[0]], 0), desvio = Math.sqrt(f.reduce((s, x) => s + x[3] * media[x[0]] * (1 - media[x[0]]), 0));
      return { profe: p, sede: sedeDe(p), base: n, baja: b, tasa: parte(b, n), media: parte(esperadas, n), desvio: parte(desvio, n), desde: ficha(p).desde || '', hasta: seFue(p), arrastre: suma(f.filter(x => x[9]), 9), bajasArrastre: suma(f.filter(x => x[10]), 10),
        alcanza: n >= MINIMO && (!!seFue(p) || suma(f.filter(x => x[0] === lista[lista.length - 1]), 3) >= 15) };
    }).filter(x => x.base);
    r.forEach(x => { x.estado = !x.alcanza ? 'pocos' : Math.abs(x.tasa - x.media) <= 2.7 * x.desvio ? 'igual' : x.tasa > x.media ? 'peor' : 'mejor'; });
    return { meses: lista, media: media, profes: r.sort((a, b) => a.tasa - b.tasa) };
  }

  function crear({ cliente, esc, falla, render, dialogo }) {
    let D = null, sede = 'Todas', i = -1, mes = '', de = '', mesEst = -1, periodo = 6, quien = '', mesSes = '', sel = '';
    const yo = () => (cliente.sesion() || {}).token || '';
    const datos = () => (D && de === yo() ? D : null);      // lo que cargó una persona no lo ve la siguiente en el mismo aparato
    const serie = () => datos().dias[sede] || [];
    // Si de ese mes hay planilla vieja, manda ella: en 2025 MOVE no guarda la sede de los que se fueron y una sede daría casi 0
    const delMes = () => { if ((datos().historial || []).some(x => x[0] === mes && x[7] === 'p')) return undefined; const m = datos().meses.find(x => x.mes === mes); return m && m.sedes[sede]; };

    // `sel` es el mes elegido; `mes`, el que se muestra cerrado (si el elegido es el actual, el último terminado)
    const actual = () => datos().hoy.slice(0, 7);
    const conDatos = () => (datos().historial || []).map(x => x[0]).concat((datos().dias.Todas || []).map(x => x[0].slice(0, 7))).filter((m, k, l) => l.indexOf(m) === k).sort();
    const hastaMes = m => (datos().historial || []).filter(x => x[0] <= m);
    const hastaAnio = () => hastaMes(sel.slice(0, 4) + '-12');
    function elegir(m) {
      sel = m; mesSes = '';
      const ultimo = datos().meses.length ? datos().meses[datos().meses.length - 1].mes : '';
      mes = m >= actual() ? ultimo : m;
    }
    const ultimoDia = m => { let n = -1; serie().forEach((x, k) => { if (x[0].slice(0, 7) === m) n = k; }); return n; };
    // La barra recorre el año elegido; a principio de año suma los meses anteriores para que no quede vacía
    function tramo() {
      const s = serie(), a = sel.slice(0, 4), fin = s.reduce((r, x, k) => (x[0].slice(0, 4) <= a ? k : r), -1), ini = s.findIndex(x => x[0].slice(0, 4) === a);
      return [Math.max(0, Math.min(ini, fin - 152)), fin];
    }

    async function cargar() {
      const dueno = yo();
      const r = await cliente.llamar('direccion_ver', {});
      const ultimo = i < 0 || !datos() || !sel || sel === actual();
      D = r; de = dueno;
      if (ultimo || i >= serie().length) i = serie().length - 1;
      if (ultimo || conDatos().indexOf(sel) < 0) elegir(actual());
    }

    function numeros() {
      const x = serie()[i], atras = mesAtras(x[0]);
      const c = comparar(x, serie().find(y => y[0] === atras));
      const cartel = { igual: ['', 'Sin cambio claro'], subio: ['dir-mal', '▲ Subió: mirarlo'], bajo: ['dir-bien', '▼ Bajó'] }[c.estado];
      const b = (n, cual, t) => `<button class="dir-num${cual === 'debe' ? ' dir-foco' : ''}" data-accion="dir-lista" data-cual="${cual}"><b>${n}</b><small>${t} ›</small></button>`;
      return `<p class="dir-frase">Del <b>${dm(siguiente(atras))}</b> al <b>${dm(x[0])}</b> les tocaba pagar a <b>${pl(x[1], 'socio', 'socios')}</b>:</p>
        <div class="dir-cuatro"><div class="dir-num"><b>${x[1] - x[2] - x[3] - x[4]}</b><small>ya pagaron</small></div>${b(x[2], 'gracia', 'en gracia (1 a 5 días)')}${b(x[3], 'debe', 'deben hace 6 a 30 días')}${b(x[4], 'pausa', 'de vacaciones')}</div>
        <button class="dir-grande" data-accion="dir-lista" data-cual="debe"><small>Deben hace 6 a 30 días</small><strong>${pct(c.p)}</strong>
        <span>${cartel ? `<i class="${cartel[0]}">${cartel[1]}</i> · un mes antes ${pct(c.antes)}` : 'Todavía no hay un mes antes para comparar'}</span></button>`;
    }

    function linea() {
      const [desde, hasta] = tramo(), s = serie().slice(desde, hasta + 1), k0 = i - desde, v = s.map(x => parte(x[3], x[1])), W = raiz.innerWidth < 820 ? 560 : 1080, H = 230;
      const tope = Math.max(30, Math.ceil(Math.max.apply(null, v) / 10) * 10);
      const X = n => 44 + n * (W - 64) / Math.max(1, s.length - 1), Y = n => H - 26 - n * (H - 42) / tope;
      let g = '';
      for (let t = 0; t <= tope; t += 10) g += `<line x1="44" x2="${W - 20}" y1="${Y(t)}" y2="${Y(t)}" class="dir-guia"/><text x="36" y="${Y(t) + 4}" text-anchor="end">${t}%</text>`;
      s.forEach((x, n) => { if (x[0].slice(8) === '01') g += `<text x="${X(n)}" y="${H - 6}">1/${Number(x[0].slice(5, 7))}</text>`; });
      g += `<polyline class="dir-linea" points="${v.map((y, n) => X(n).toFixed(1) + ',' + Y(y).toFixed(1)).join(' ')}"/><line x1="${X(k0)}" x2="${X(k0)}" y1="10" y2="${H - 26}" class="dir-hoy"/><circle cx="${X(k0)}" cy="${Y(v[k0])}" r="5" class="dir-punto"/>`;
      const ancho = (W - 64) / Math.max(1, s.length - 1);
      s.forEach((x, n) => { g += `<rect x="${X(n) - ancho / 2}" y="0" width="${ancho}" height="${H - 26}" fill="transparent" data-accion="dir-dia" data-i="${n + desde}"><title>${dm(x[0])}: ${pct(v[n])} · ${x[3]} de ${x[1]}</title></rect>`; });
      return `<svg class="dir-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Porcentaje de socios que deben, día por día">${g}</svg>`;
    }

    function cerrado() {
      const m = delMes(), falta = m ? m.abierta + m.pendiente : 0;
      const suyas = (datos().historial || []).filter(x => x[0] === mes && (x[7] === 'm') === !!m && (sede === 'Todas' || x[1] === sede));
      const viejo = m ? null : { base: suma(suyas, 3), baja: suma(suyas, 4) };
      const titulo = `<section class="dir-caja" data-dir-cierre><h2>Cómo cerró ${mes ? nombreMes(mes) : 'el mes'}</h2>${mes && sel !== mes ? `<p class="aclara">${nombreMes(sel)} todavía no cerró: este es el último mes terminado.</p>` : ''}`;
      if (!(m ? m.base : viejo.base)) return titulo + '<p class="aclara">Esta sede no tiene datos de ese mes.</p></section>';
      const porQuien = {};
      suyas.forEach(x => { const k = x[2] + '|' + (x[8] || ''), q = porQuien[k] = porQuien[k] || { profe: x[2], tipo: x[8] || '', base: 0, baja: 0 }; q.base += x[3]; q.baja += x[4]; });
      const sinSede = m && sede !== 'Todas' ? (datos().meses.find(x => x.mes === mes).sedes.sin || {}).baja || 0 : 0;
      const gente = Object.keys(porQuien).map(k => porQuien[k]).sort((x, y) => (x.profe === SIN) - (y.profe === SIN) || y.base - x.base);
      const uno = q => `<b>${esc(q.profe)}</b><small>${q.tipo ? 'readaptación · ' : ''}${q.baja} de ${q.base}</small><em>${pct(parte(q.baja, q.base))}</em>`;
      return titulo + (m ? `<button class="dir-grande" data-accion="dir-lista" data-cual="baja"><small>Bajas reales${falta ? ' · provisorio' : ''}</small><strong>${pct(parte(m.baja, m.base))}</strong><span>${m.baja} de ${m.base} que vencían ›</span></button>
        ${m.abierta ? `<button class="dir-aviso" data-accion="dir-lista" data-cual="abierta">🏖️ <b>${m.abierta}</b> de vacaciones todavía no ${m.abierta === 1 ? 'volvió' : 'volvieron'}. Si no vuelven, son baja de ${nombreMes(mes)}: quedaría en <b>${pct(parte(m.baja + m.abierta, m.base))}</b> ›</button>` : ''}
        ${m.pendiente ? `<p class="aclara">${pl(m.pendiente, 'socio todavía está', 'socios todavía están')} dentro de los 30 días para pagar.</p>` : ''}
        ${sinSede ? `<p class="aclara">Ojo: ese mes hubo ${pl(sinSede, 'baja más', 'bajas más')} que MOVE no dice de qué sede ${sinSede === 1 ? 'era' : 'eran'}. ${sinSede === 1 ? 'Está' : 'Están'} en «Todas».</p>` : ''}`
        : `<div class="dir-grande"><small>Bajas, según las planillas viejas</small><strong>${pct(parte(viejo.baja, viejo.base))}</strong><span>${viejo.baja} de ${viejo.base}</span></div><p class="aclara">De esta época hay totales de cada profe, no la lista de socios. Contaban distinto que ahora: no compares el porcentaje con los de 2026.</p>`)
        + `<div class="dir-gente">${gente.map(q => (m ? `<button data-accion="dir-lista" data-cual="baja" data-p="${esc(q.profe)}" data-t="${q.tipo}">${uno(q)}</button>` : `<div>${uno(q)}</div>`)).join('')}</div></section>`;
    }

    // Año y mes: un solo lugar para elegir la fecha, y toda la pantalla se va a ese mes
    function calendario() {
      const hay = conDatos(), anio = sel.slice(0, 4), aniosHay = hay.map(m => m.slice(0, 4)).filter((a, k, l) => l.indexOf(a) === k);
      return `<div class="dir-cal" data-dir-cal><div class="filtros" role="group" aria-label="Año">${aniosHay.map(a => `<button class="chip" data-accion="dir-anio" data-a="${a}" aria-pressed="${a === anio}">${a}</button>`).join('')}</div>
        <div class="dir-doce" role="group" aria-label="Mes">${MESES.map((t, n) => { const m = anio + '-' + String(n + 1).padStart(2, '0'); return `<button data-accion="dir-ir" data-m="${m}" aria-label="${nombreMes(m)}" aria-pressed="${m === sel}"${hay.indexOf(m) < 0 ? ' disabled' : ''}>${t.slice(0, 3)}</button>`; }).join('')}</div></div>`;
    }

    const angosto = () => raiz.innerWidth < 820;
    // Años superpuestos: el más viejo apenas se ve, el actual va fuerte. `series`: [{ nombre, v: [12 valores o null] }]
    function anios(series, o) {
      const W = angosto() ? 360 : 1080, H = angosto() ? 220 : 270, todos = [].concat.apply([], series.map(s => s.v)).concat(o.media || []).filter(x => x !== null && x !== undefined);
      const paso = o.paso, min = Math.min(o.min, Math.floor(Math.min.apply(null, todos) / paso) * paso), max = Math.max(o.max, Math.ceil(Math.max.apply(null, todos) / paso) * paso);
      const X = m => 52 + m * (W - 76) / 11, Y = v => H - 26 - (v - min) * (H - 40) / (max - min);
      let g = '';
      for (let v = min; v <= max + 0.001; v += paso) g += `<line x1="44" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" class="${v === o.cero ? 'dir-hoy' : 'dir-guia'}"/><text x="40" y="${Y(v) + 4}" text-anchor="end">${o.eje(v)}</text>`;
      MESES.forEach((m, n) => { g += `<text x="${X(n)}" y="${H - 6}" text-anchor="middle"${n === o.elegido ? ' class="dir-elegido"' : ''}>${angosto() ? m[0].toUpperCase() : m.slice(0, 3)}</text>`; });
      const trazo = v => { let d = '', corte = true; v.forEach((y, n) => { if (y === null || y === undefined) corte = true; else { d += (corte ? 'M' : 'L') + X(n).toFixed(1) + ' ' + Y(y).toFixed(1); corte = false; } }); return d; };
      if (o.media) g += `<path d="${trazo(o.media)}" class="dir-media"/>`;
      if (o.elegido >= 0) g += `<line x1="${X(o.elegido)}" x2="${X(o.elegido)}" y1="8" y2="${H - 26}" class="dir-guia"/>`;
      series.forEach((s, k) => {
        const fuerza = series.length - 1 - k, clase = 'dir-anio dir-hace' + Math.min(2, fuerza);
        g += `<path d="${trazo(s.v)}" class="${clase}"/>`;
        s.v.forEach((y, n) => { if (y !== null && y !== undefined) g += `<circle cx="${X(n)}" cy="${Y(y)}" r="${fuerza ? 3 : 5}" class="${clase}"/>`; });
      });
      MESES.forEach((m, n) => { g += `<rect x="${X(n) - (W - 76) / 22}" y="0" width="${(W - 76) / 11}" height="${H}" fill="transparent" data-accion="${o.accion}" data-m="${n}"><title>${m}: ${series.map(s => s.nombre + ' ' + (s.v[n] === null || s.v[n] === undefined ? '—' : o.eje(s.v[n]))).join(' · ')}</title></rect>`; });
      return `<div class="dir-leyenda">${series.map((s, k) => `<span><i class="dir-hace${Math.min(2, series.length - 1 - k)}"></i>${s.nombre}</span>`).join('')}${o.media ? `<span><i class="dir-media"></i>${o.leyenda}</span>` : ''}</div><svg class="dir-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.titulo}">${g}</svg>`;
    }

    const signo = v => (v > 0 ? '+' : '') + Math.round(v) + '%';
    function estacion() {
      const E = estacional(datos().historial || [], sede);
      if (!E.anios.length) return datos().historial && datos().historial.length ? '<section class="dir-caja"><h2>Qué meses son más difíciles</h2><p class="aclara">Esta sede todavía no tiene un año entero de datos. Mirá «Todas».</p></section>' : '';
      const ahora = Number(datos().hoy.slice(5, 7)) - 1, m = mesEst < 0 ? (ahora + 1) % 12 : mesEst, x = E.normal[m];
      const dice = { dificil: ['dir-mal', 'Siempre más difícil'], tranquilo: ['dir-bien', 'Siempre más tranquilo'], varia: ['', 'Cambia según el año'] }[x.siempre];
      return `<section class="dir-caja"><h2>Qué meses son más difíciles</h2><p class="aclara">Cuánta más o menos gente se va que en un mes normal de ese año. Tocá un mes.</p>
        ${anios(E.anios.map(a => ({ nombre: a.anio, v: a.indices.map(v => (v === null ? null : 100 * v - 100)) })), { paso: 25, min: -50, max: 50, cero: 0, eje: signo, elegido: m, accion: 'dir-est', titulo: 'Estacionalidad de la deserción, por año' })}
        <div class="dir-mesx"><div><small>${MESES[m][0].toUpperCase() + MESES[m].slice(1)}${mesEst < 0 ? ', el mes que viene' : ''}</small><strong>${x.indice === null ? '—' : signo(100 * x.indice - 100)}</strong><span><i class="${dice[0]}">${dice[1]}</i>${x.indice === null ? '' : ` · es normal que se vayan <b>${Math.round(100 * x.indice * E.nivel)} de cada 100</b>`}</span></div>
        <div class="dir-anios">${E.anios.map(a => `<div><small>${a.anio}</small><b>${a.tasas[m] === null ? 'sin cerrar' : pct(100 * a.tasas[m])}</b></div>`).join('')}</div></div>
        <p class="aclara">Hasta 2025 sale de las planillas viejas${E.anios.some(a => a.anio === '2024') ? ' (2024: solo las de ' + esc(datos().historial.filter(x => x[0].slice(0, 4) === '2024').map(x => x[2].split(' ')[0]).filter((n, k, l) => l.indexOf(n) === k).join(' y ')) + ')' : ''}; desde 2026, de MOVE. Se cuentan distinto: compará la forma de las líneas, no los porcentajes entre años.</p></section>`;
    }

    function campana(x, tope) {
      const pts = [], a = Math.max(x.desvio, 0.3);
      for (let k = -27; k <= 27; k++) { const z = k / 10; pts.push(((x.media + z * a) * 100 / tope).toFixed(2) + ',' + (38 - 30 * Math.exp(-z * z / 2)).toFixed(2)); }
      return `<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><rect x="${(x.media - 2.7 * a) * 100 / tope}" width="${5.4 * a * 100 / tope}" y="8" height="30"/><polygon points="${pts.join(' ')}"/><line x1="${x.media * 100 / tope}" x2="${x.media * 100 / tope}" y1="4" y2="38"/></svg><i class="dir-bola dir-${x.estado}" style="left:${Math.min(98, x.tasa * 100 / tope)}%"></i>`;
    }

    function unProfe(P, x, tipo) {
      const h = grupo(cerrados(hastaAnio()), tipo, datos().personas), mio = h.filter(y => y[2] === x.profe && delAnio(y)), del = mio.map(y => y[0].slice(0, 4)).filter((a, k, l) => l.indexOf(a) === k).sort();
      const media = m => { const f = h.filter(y => y[0] === m && delAnio(y)); return f.length ? parte(suma(f, 4), suma(f, 3)) : null; };
      const tasa = m => { const f = mio.filter(y => y[0] === m); return suma(f, 3) >= 10 ? parte(suma(f, 4), suma(f, 3)) : null; };
      const con = a => MESES.map((_, n) => a + '-' + String(n + 1).padStart(2, '0')), ult = del[del.length - 1];
      const cuantos = suma((datos().derivados || []).filter(d => d[1] === x.profe && P.meses.indexOf(d[0]) >= 0), 2);
      return `<div class="dir-uno">${anios(del.map(a => ({ nombre: a, v: con(a).map(tasa) })), { paso: 10, min: 0, max: 30, eje: v => Math.round(v) + '%', media: con(ult).map(media), leyenda: tipo ? 'media de los kinesiólogos' : 'media de los profes', elegido: -1, accion: 'dir-pmes', titulo: 'Deserción de ' + esc(x.profe) + ', mes a mes' })}
        <p class="aclara">Tocá un mes de ${ult} para ver quiénes se fueron.</p>
        ${x.hasta ? `<p class="dir-sello">🔖 <b>Trabajó ${x.desde ? 'desde ' + nombreMes(x.desde) + ' ' : ''}hasta el ${dm(x.hasta)}/${x.hasta.slice(0, 4)}.</b> ${x.arrastre ? `Después vencieron ${pl(x.arrastre, 'socio suyo', 'socios suyos')} y ${x.bajasArrastre === 1 ? 'se fue 1' : 'se fueron ' + x.bajasArrastre}: es su arrastre y cuenta para él.` : ''} Quien renovó después ya cuenta para el profe que lo tiene ahora.</p>` : ''}
        <div class="dir-anios">${del.map(a => { const f = mio.filter(y => y[0].slice(0, 4) === a), n = suma(f, 3); return `<div><small>Todo ${a}</small><b>${pct(parte(suma(f, 4), n))}</b><small>media ${pct(f.reduce((s, y) => s + y[3] * media(y[0]), 0) / n)}</small></div>`; }).join('')}${tipo ? '' : `<div><small>Derivados a otro</small><b>${cuantos}</b><small>no le cuentan como baja</small></div>`}</div></div>`;
    }

    const sello = x => (x.hasta ? ` · hasta el ${dm(x.hasta)}` : '');
    function filas(P, v, tipo) {
      const tope = Math.max(35, Math.max.apply(null, v.map(x => Math.max(x.tasa, x.media + 3.4 * x.desvio))) + 2);
      const ESTADOS = { igual: 'normal', mejor: '▼ mejor', peor: '▲ mirarlo' };
      return v.map(x => `<button class="dir-profe" data-accion="dir-profe" data-p="${esc(x.profe)}" aria-expanded="${quien === x.profe}"><span><b>${esc(x.profe)}</b><small>${x.baja} de ${x.base}${sello(x)}</small></span><span class="dir-campana">${campana(x, tope)}</span><span><b>${pct(x.tasa)}</b><small class="dir-t-${x.estado}">${signoPuntos(x.tasa - x.media)} · ${ESTADOS[x.estado]}</small></span></button>${quien === x.profe ? unProfe(P, x, tipo) : ''}`).join('');
    }

    function sesiones(kines) {
      const S = datos().sesiones || [], anio = sel.slice(0, 4), ahora = anio === actual().slice(0, 4) ? actual() : anio + '-12', lista = [];
      for (let n = -11; n <= 0; n++) lista.push(mesMas(ahora, n));
      const de = (m, k) => S.find(x => x[0] === m && x[1] === k), otras = x => x[3] + x[4] + x[5];
      if (!kines.some(k => lista.some(m => de(m, k.nombre)))) return '';
      const m = lista.indexOf(mesSes) >= 0 ? mesSes : sel, tope = Math.max.apply(null, S.filter(x => lista.indexOf(x[0]) >= 0).map(x => x[2] + otras(x)).concat(10));
      const W = 360, H = 110, X = n => 8 + n * (W - 16) / 12, a = (W - 16) / 12 - 6, alto = n => n * (H - 34) / tope;
      return `<h3 class="sin-mayus">Sesiones por mes</h3><div class="dir-leyenda"><span><i class="dir-s0"></i>Sesión 0 (evaluación)</span><span><i class="dir-s1"></i>Sesiones</span></div>
        <div class="dir-kines">${kines.map(k => {
          const x = de(m, k.nombre);
          const barras = lista.map((y, n) => {
            const f = de(y, k.nombre), cero = f ? alto(f[2]) : 0, mas = f ? alto(otras(f)) : 0, pie = H - 18;
            return `${f ? `<rect class="dir-s0" x="${X(n)}" width="${a}" y="${pie - cero}" height="${cero}"/><rect class="dir-s1" x="${X(n)}" width="${a}" y="${pie - cero - mas - (mas ? 2 : 0)}" height="${mas}"/><text x="${X(n) + a / 2}" y="${pie - cero - mas - 6}" text-anchor="middle">${f[2] + otras(f)}</text>` : ''}<text x="${X(n) + a / 2}" y="${H - 4}" text-anchor="middle"${y === m ? ' class="dir-elegido"' : ''}>${MESES[Number(y.slice(5)) - 1][0].toUpperCase()}</text><rect x="${X(n) - 3}" y="0" width="${a + 6}" height="${H}" fill="transparent" data-accion="dir-ses" data-m="${y}"><title>${nombreMes(y)}: ${f ? f[2] + ' sesión 0 y ' + otras(f) + ' sesiones' : 'sin datos'}</title></rect>`;
          }).join('');
          return `<div class="dir-kine"><b>${esc(k.nombre)}</b><small>${NOMBRE_SEDE[k.sede]}</small><svg class="dir-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sesiones por mes de ${esc(k.nombre)}">${barras}</svg>
            <div class="dir-cuatro"><div class="dir-num"><b>${x ? x[2] : '—'}</b><small>sesión 0</small></div><div class="dir-num"><b>${x ? otras(x) : '—'}</b><small>sesiones${x && otras(x) ? ': ' + [1, 2, 3].map(n => (x[2 + n] ? 'x' + n + ' ' + x[2 + n] : '')).filter(Boolean).join(' · ') : ''}</small></div></div></div>`;
        }).join('')}</div><p class="aclara"><b>${nombreMes(m)}${m === actual() ? ', todavía abierto' : ''}.</b> Tocá otro mes para verlo. x1, x2 y x3 son las veces por semana. Hasta octubre de 2026 sale de la planilla de cada kinesiólogo; desde noviembre, de Pulso.</p>`;
    }

    function kines() {
      const todos = (datos().personas || []).filter(p => p.tipo === 'kine'), suyos = todos.filter(p => sede === 'Todas' || p.sede === sede);
      if (!suyos.length) return '';
      const P = porProfe(hastaMes(sel), 'Todas', periodo, datos().personas, 'k');       // siempre contra los otros kinesiólogos, aunque se mire una sola sede
      const v = P.profes.filter(x => x.alcanza && suyos.some(p => p.nombre === x.profe)), pocos = P.profes.filter(x => !x.alcanza && suyos.some(p => p.nombre === x.profe));
      return `<section class="dir-caja"><h2>Kinesiólogos</h2>${v.length ? `<h3 class="sin-mayus">Deserción en readaptación física</h3><p class="aclara">Últimos ${pl(P.meses.length, 'mes cerrado', 'meses cerrados')}, cada uno contra los otros kinesiólogos.</p>${filas(P, v, 'k')}` : ''}
        ${pocos.length ? `<p class="aclara">Con pocos socios para comparar: ${pocos.map(x => `${esc(x.profe)} (${x.baja} de ${x.base})`).join(', ')}.</p>` : ''}${sesiones(suyos)}
        <p class="aclara">Nutrición: en espera, hasta que tenga su liquidación.</p></section>`;
    }

    function profes() {
      const P = porProfe(hastaMes(sel), sede, periodo, datos().personas, ''), v = P.profes.filter(x => x.alcanza), pocos = P.profes.filter(x => !x.alcanza && x.base >= 10);
      if (!v.length) return '';
      return `<section class="dir-caja"><div class="dir-fila"><h2>Deserción de cada profe</h2><div class="filtros">${[3, 6, 12].map(n => `<button class="chip" data-accion="dir-periodo" data-n="${n}" aria-pressed="${periodo === n}">${n} meses</button>`).join('')}</div></div>
        <p class="aclara">La sombra es lo que puede pasar por suerte: con pocos socios es más ancha. Solo si el punto cae afuera hay algo para mirar. Tocá un profe para verlo mes a mes.</p>
        ${filas(P, v, '')}
        <p class="aclara">Meses cerrados: ${nombreMes(P.meses[0])} a ${nombreMes(P.meses[P.meses.length - 1])}. La raya es la media de los profes en esos mismos meses. Un derivado no es baja: pasa a contar para quien lo recibió.${pocos.length ? ' Con pocos socios para comparar: ' + pocos.map(x => esc(x.profe)).join(', ') + '.' : ''}</p></section>`;
    }
    const signoPuntos = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',') + ' de la media';

    function vista() {
      if (!datos()) return '<div class="cargando">Armando el panel…</div>';
      const titulo = '<h1 class="titulo">Estado <span>·</span> del gym</h1>';
      if (!serie().length) return titulo + '<div class="vacio">Todavía no se cargaron datos. La computadora los sube a la mañana.</div>';
      return `${titulo}<p class="bajada">Datos al ${dm(datos().hoy)}. Solo lo ves vos.</p>
        <div class="filtros">${SEDES.map(([k, t]) => `<button class="chip" data-accion="dir-sede" data-s="${k}" aria-pressed="${sede === k}">${t}</button>`).join('')}</div>
        ${calendario()}
        ${ultimoDia(sel) < 0 ? `<section class="dir-caja"><h2>Cómo viene, día por día</h2><p class="aclara">El día por día hay desde ${nombreMes(serie()[0][0])}. De ${nombreMes(sel)} está el cierre, acá abajo.</p></section>` : `<section class="dir-caja"><div class="dir-fila"><h2>Cómo viene, día por día</h2><span>Mové la fecha: <b data-dir-fecha>${conAnio(serie()[i][0])}</b></span></div>
        <input type="range" class="dir-barra" data-dir-dia aria-label="Fecha" min="${tramo()[0]}" max="${tramo()[1]}" value="${i}"><div data-dir-numeros>${numeros()}</div></section>
        <section class="dir-caja"><h2>De cada 100 que tenían que pagar, cuántos deben</h2><div data-dir-linea>${linea()}</div></section>`}${cerrado()}${profes()}${kines()}${estacion()}`;
    }

    // Al mover la barra se redibuja solo lo que cambia: si se rearma la pantalla, la barra se suelta del dedo
    document.addEventListener('input', ev => {
      const t = ev.target;
      if (!t.matches || !t.matches('[data-dir-dia]') || !datos()) return;
      i = Number(t.value);
      const m = serie()[i][0].slice(0, 7);
      if (m !== sel) {
        elegir(m);
        document.querySelector('[data-dir-cal]').outerHTML = calendario();
        document.querySelector('[data-dir-cierre]').outerHTML = cerrado();
      }
      document.querySelector('[data-dir-fecha]').textContent = conAnio(serie()[i][0]);
      document.querySelector('[data-dir-numeros]').innerHTML = numeros();
      document.querySelector('[data-dir-linea]').innerHTML = linea();
    });

    // Al soltarla se acomoda el resto (profes, kinesiólogos y sesiones) al mes en que quedó
    document.addEventListener('change', ev => { if (ev.target.matches && ev.target.matches('[data-dir-dia]') && datos()) render(); });

    function detalle(s, cual) {
      if (cual === 'baja') return s.pago ? 'volvió el ' + dm(s.pago) : s.aviso ? 'avisó el ' + dm(s.aviso) : pl(s.dias, 'día', 'días') + ' sin pagar';
      if (cual === 'pausa' || cual === 'abierta') return 'plazo hasta el ' + dm(s.limite);
      return pl(s.dias, 'día', 'días') + (s.aviso ? ' · avisó que no vuelve' : '');
    }

    async function lista(cual, profe, mesProfe, tipo, enSede) {
      const delMesCerrado = cual === 'baja' || cual === 'abierta', elMes = mesProfe || mes, cuando = delMesCerrado ? Object.assign({ mes: elMes }, profe ? { profe: profe, tipo: tipo || '' } : {}) : { dia: serie()[i][0] };
      const d = dialogo(`<div class="dir-lista"><div class="dir-fila"><h3 class="sin-mayus">${TITULOS[cual]}</h3><button class="chip" data-cerrar>Cerrar</button></div>
        <p class="aclara">${profe ? esc(profe) : NOMBRE_SEDE[sede] || 'Las tres sedes'} · ${delMesCerrado ? nombreMes(elMes) : 'al ' + conAnio(cuando.dia)}</p><div data-cuerpo><div class="cargando">Buscando…</div></div></div>`);
      const cuerpo = d.querySelector('[data-cuerpo]');
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      try {
        const socios = (await cliente.llamar('direccion_lista', Object.assign({ sede: profe ? enSede || 'Todas' : sede, cual: cual }, cuando))).socios;
        const dibujar = () => {
          cuerpo.innerHTML = `<p><b>${pl(socios.length, 'socio', 'socios')}</b>${socios.length ? ' · tocá uno para ver su planilla' : ''}</p>` + socios.map((s, n) =>
            `<button class="dir-socio" data-n="${n}"><span><b>${esc(s.nombre)}</b><small>${esc(NOMBRE_SEDE[s.sede])} · ${esc(s.profe)} · vencía el ${dm(s.vencio)}${s.arrastre ? ' · arrastre' : ''}</small></span><em>${esc(detalle(s, cual))}</em></button>`).join('');
          cuerpo.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => ficha(cuerpo, socios[Number(b.dataset.n)], dibujar); });
        };
        dibujar();
      } catch (e) { d.close(); falla(e); }
    }

    async function ficha(cuerpo, s, volver) {
      cuerpo.innerHTML = '<div class="cargando">Abriendo la planilla…</div>';
      let r;
      try { r = await cliente.llamar('direccion_socio', { socio_id: s.socio_id }); } catch (e) { volver(); falla(e); return; }
      const p = r.planilla, dato = (t, v) => (v ? `<div><small>${t}</small><b>${esc(v)}</b></div>` : '');
      cuerpo.innerHTML = `<button class="chip" data-volver>‹ Volver a la lista</button><h3 class="sin-mayus">${esc(r.nombre)}</h3>
        <p class="aclara">${esc(NOMBRE_SEDE[r.sede])} · ${esc(r.profe)}</p>
        <h4>Pagos</h4>${r.vencimientos.map(v => `<div class="dir-venc"><span>Vencía el <b>${dm(v.vencio)}</b>${v.pago ? ' · pagó el ' + dm(v.pago) : ''}${v.aviso ? ' · avisó que no vuelve el ' + dm(v.aviso) : ''}</span><em>${ESTADO[v.estado]}${v.estado === 'corte' || v.estado === 'debe' ? ' · ' + pl(v.dias, 'día', 'días') : ''}</em></div>`).join('')}
        <h4>Planilla</h4>${p ? `<div class="dir-datos">${dato('Condición', p.condicion_auto)}${dato('Vence', dm(p.vence))}${dato('Última visita', dm(p.ultima_visita))}${dato('Plan', p.plan_tipo)}${dato('Próximo plan', dm(p.plan_proximo))}${dato('Última evaluación', dm(p.ultima_eval))}${dato('Último contacto', p.contacto_fecha ? [dm(p.contacto_fecha), p.contacto_quien, p.contacto_canal, p.contacto_resultado].filter(Boolean).join(' · ') : '')}</div>${p.contacto_nota ? `<p>💬 ${esc(p.contacto_nota)}</p>` : ''}${p.observaciones ? `<p>📝 ${esc(p.observaciones)}</p>` : ''}`
          : '<p class="aclara">Ya no está en la planilla de Pulso. Sus pagos salen de MOVE.</p>'}`;
      cuerpo.querySelector('[data-volver]').onclick = volver;
    }

    function accion(a, el) {
      if (a === 'dir-lista') return lista(el.dataset.cual, el.dataset.p, '', el.dataset.t, sede);
      if (a === 'dir-pmes') {
        const tipo = (datos().personas || []).some(p => p.nombre === quien && p.tipo === 'kine') ? 'k' : '';
        const h = grupo(cerrados(hastaAnio()), tipo, datos().personas).filter(x => x[2] === quien && delAnio(x)), ult = h.map(x => x[0].slice(0, 4)).sort().pop(), m = ult + '-' + String(Number(el.dataset.m) + 1).padStart(2, '0');
        if (datos().meses.some(x => x.mes === m) && h.some(x => x[0] === m)) return lista('baja', quien, m, tipo);
        return;
      }
      if (a === 'dir-ir' || a === 'dir-anio') {
        const hay = conDatos(), suyo = el.dataset.a + sel.slice(4);
        elegir(a === 'dir-ir' ? el.dataset.m : hay.indexOf(suyo) >= 0 ? suyo : hay.filter(m => m.slice(0, 4) === el.dataset.a).pop());
        mesEst = Number(sel.slice(5)) - 1; quien = '';
        if (ultimoDia(sel) >= 0) i = ultimoDia(sel);
      } else if (a === 'dir-sede') { sede = el.dataset.s; quien = ''; }
      else if (a === 'dir-ses') mesSes = el.dataset.m;
      else if (a === 'dir-est') mesEst = Number(el.dataset.m);
      else if (a === 'dir-periodo') periodo = Number(el.dataset.n);
      else if (a === 'dir-profe') quien = quien === el.dataset.p ? '' : el.dataset.p;
      else if (a === 'dir-dia') { i = Number(el.dataset.i); elegir(serie()[i][0].slice(0, 7)); }
      render();
    }

    return { cargar, vista, accion, cargado: () => !!datos() };
  }

  const exportar = { crear, comparar, mesAtras, estacional, porProfe };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoDireccion = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
