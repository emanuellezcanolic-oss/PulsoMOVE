// PulsoMOVE · Dirección, «Estado del gym»: cómo viene día por día, qué meses son difíciles y la deserción de cada profe (Emanuel, 31/12/2026). Las cuentas y el permiso están en apps-script/Direccion.js.
// Tocar un número abre sus socios; tocar un socio abre su planilla. No se guarda nada en el aparato.
(function (raiz) {
  const SEDES = [['Todas', 'Todas'], ['bolson', 'El Bolsón'], ['puelo', 'Lago Puelo'], ['bariloche', 'Bariloche']];
  const NOMBRE_SEDE = { bolson: 'El Bolsón', puelo: 'Lago Puelo', bariloche: 'Bariloche', sin: 'Sin sede' };
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const TITULOS = { pago: 'Ya pagaron', gracia: 'En gracia (1 a 5 días)', debe: 'Deben hace 6 a 30 días', pausa: 'De vacaciones', baja: 'Los que se fueron', abierta: 'De vacaciones, sin volver', volvio: 'Debían y volvieron a pagar', perdido: 'Debían y no volvieron en 30 días', plazo: 'Deben, todavía en plazo' };
  // Las cuentas están en Direccion.js (dirSenales): [cómo se dice, en corto]
  const SENAL = { ausente: ['Llevaban 2 semanas o más sin venir', 'sin venir'], poco: ['Venían menos de 1 vez por semana', 'venía poco'], cayo: ['Venían la mitad que el mes anterior', 'venía cada vez menos'], primero: ['Era su primer plan', 'primer plan'], viejo: ['Plan de entrenamiento sin renovar hace más de un mes', 'plan viejo'], sinregistro: ['Sin visitas registradas en 2 meses', 'sin visitas registradas'] };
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

  // ¿La diferencia entre dos grupos es más que suerte? Con 2,7 desvíos, igual que entre profes: se miran varias señales a la vez.
  function distinto(a, n, b, m) {
    const t = (a + b) / (n + m), e = Math.sqrt(t * (1 - t) * (1 / n + 1 / m));
    return n >= 10 && m >= 10 && e > 0 && Math.abs(a / n - b / m) > 2.7 * e;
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
      const cerro = datos().meses.filter(x => !x.sedes.Todas.pendiente).pop() || datos().meses[datos().meses.length - 1];      // el mes pasado recién cierra 30 días después
      mes = m >= actual() ? (cerro ? cerro.mes : '') : m;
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

    // Todo junto: la deserción, grande, y al lado cómo está la plata del mes que se está mirando
    function tarjetas() {
      if (ultimoDia(sel) < 0) return '';
      const x = serie()[i], c = comparar(x, serie().find(y => y[0] === mesAtras(x[0])));
      const cartel = { igual: '', subio: ' · ▲ subió', bajo: ' · ▼ bajó' }[c.estado] || '';
      const b = (n, cual, t, mas) => `<button class="dir-num" data-accion="dir-lista" data-cual="${cual}"><small>${t} ›</small><b>${n}</b><small>${mas}</small></button>`;
      const de = n => pct(parte(n, x[1])) + ' del total';
      return `<div class="dir-num"><small>Ya pagaron</small><b>${x[1] - x[2] - x[3] - x[4]}</b><small>de ${x[1]} que vencían</small></div>${b(x[3], 'debe', 'Deben hace 6 a 30 días', de(x[3]) + cartel)}${b(x[2], 'gracia', 'En gracia, 1 a 5 días', 'todavía en término')}${b(x[4], 'pausa', 'De vacaciones', 'no son baja todavía')}`;
    }

    // El mes que está corriendo, del 1 a hoy (Emanuel, 02/01/2027). Solo cuando se mira el mes actual.
    // Contra el mes anterior recién desde el día 7: antes, un feriado alcanza para que parezca que nadie paga.
    function enCurso() {
      const C = datos().curso, x = C && C.mes === sel && C.sedes[sede];
      if (!x) return '';
      const hoy = datos().hoy, dia = Number(hoy.slice(8)), dias = Number(finDe(C.mes).slice(8)), cierra = new Date(Date.parse(finDe(C.mes) + 'T12:00:00Z') + 31 * 86400000).toISOString().slice(0, 10);
      const T = { pago: 'ya pagaron', gracia: 'en gracia, 1 a 5 días', debe: 'deben hace 6 días o más', pausa: 'de vacaciones' }, hay = Object.keys(T).filter(k => x[k]);
      const gente = (C.gente || []).filter(g => sede === 'Todas' || g[0] === sede).reduce((l, g) => { const q = l.find(y => y[1] === g[1] && y[2] === g[2]); if (q) { q[3] += g[3]; q[4] += g[4]; } else l.push(g.slice()); return l; }, []).sort((a, b) => (a[1] === SIN) - (b[1] === SIN) || b[3] - a[3]);
      return `<section class="dir-caja"><div class="dir-fila"><h2>${nombreMes(C.mes)[0].toUpperCase() + nombreMes(C.mes).slice(1)}, hasta hoy</h2><span>día ${dia} de ${dias}</span></div>
        ${x.base ? `<div class="dir-resumen"><strong>${x.pago} de ${x.base}</strong><span>${x.pago === 1 ? 'ya pagó' : 'ya pagaron'}, de los que vencieron del 1 al ${dm(hoy)}</span></div>
        <div class="dir-rbarra dir-curso"><span>${hay.map(k => `<button class="dir-c-${k}" style="flex:${x[k]}" data-accion="dir-lista" data-cual="${k}" data-m="${C.mes}" aria-label="${x[k]} ${T[k]}">${x[k]}</button>`).join('')}</span></div>
        <div class="dir-leyenda">${hay.map(k => `<span><i class="dir-c-${k}"></i>${T[k]}</span>`).join('')}</div>` : `<p>Todavía no venció nadie en ${nombreMes(C.mes)}.</p>`}
        ${dia >= 7 && x.antes.base ? `<p class="aclara">A esta altura de ${nombreMes(mesMas(C.mes, -1))} habían vencido ${x.antes.base} y ya ${x.antes.pago === 1 ? 'había pagado 1' : 'habían pagado ' + x.antes.pago}.</p>` : ''}
        ${gente.length ? `<div class="dir-gente">${gente.map(g => `<div><b>${esc(g[1])}</b><small>${g[2] ? 'readaptación · ' : ''}${pl(g[3], 'vencía', 'vencían')}</small><em>${g[4]} ${g[4] === 1 ? 'pagó' : 'pagaron'}</em></div>`).join('')}</div>` : ''}
        <p class="aclara">La deserción de ${nombreMes(C.mes)} se termina de saber el ${conAnio(cierra)}: el que vence el último día tiene 30 días para pagar.</p></section>`;
    }
    const finDe = m => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0, 12)).toISOString().slice(0, 10);

    // Últimos 12 meses terminados de la sede, para ver la deserción de un vistazo
    function doce(hasta, alto) {
      const v = datos().meses.filter(m => m.mes <= hasta && m.mes >= '2026' && !m.sedes.Todas.pendiente && m.sedes[sede] && m.sedes[sede].base).slice(-12);
      if (v.length < 2) return '';
      const W = 360, H = alto || 92, a = W / 12, p = v.map(m => parte(m.sedes[sede].baja, m.sedes[sede].base)), tope = Math.max.apply(null, p.concat(10)), x0 = W - a * v.length;
      return `<svg class="dir-svg dir-doces" viewBox="0 0 ${W} ${H}" role="img" aria-label="Deserción de los últimos meses">${v.map((m, n) => {
        const h = p[n] * (H - 38) / tope, x = x0 + n * a, si = m.mes === mes;
        return `<rect class="${si ? 'dir-si' : 'dir-no'}" x="${x + 3}" width="${a - 6}" y="${H - 18 - h}" height="${h}" rx="3"><title>${nombreMes(m.mes)}: ${pct(p[n])}</title></rect><text x="${x + a / 2}" y="${H - 23 - h}" text-anchor="middle"${si ? ' class="dir-elegido"' : ''}>${Math.round(p[n])}</text><text x="${x + a / 2}" y="${H - 4}" text-anchor="middle"${si ? ' class="dir-elegido"' : ''}>${MESES[Number(m.mes.slice(5)) - 1][0].toUpperCase()}</text>`;
      }).join('')}</svg>`;
    }

    // De los que debían a fin de cada mes, cuántos volvieron a pagar en los 30 días siguientes
    function recuperados() {
      const v = datos().meses.filter(m => m.mes <= mesMas(sel, 0) && m.sedes[sede] && m.sedes[sede].debian && suma3(m.sedes[sede].debian)).slice(-6);
      if (!v.length) return '';
      const tope = Math.max.apply(null, v.map(m => suma3(m.sedes[sede].debian)));
      const b = (m, d, cual, t) => (d[cual] ? `<button class="dir-r-${cual}" style="flex:${d[cual]}" data-accion="dir-lista" data-cual="${cual}" data-m="${m.mes}" title="${d[cual]} ${t}" aria-label="${nombreMes(m.mes)}: ${d[cual]} ${t}">${d[cual]}</button>` : '');
      return `<section class="dir-caja"><h2>De los que debían, cuántos recuperamos</h2><p class="aclara">Socios que debían el último día de cada mes y qué pasó en los 30 días siguientes. Tocá un color para ver quiénes son.</p>
        <div class="dir-leyenda"><span><i class="dir-r-volvio"></i>volvieron a pagar</span><span><i class="dir-r-perdido"></i>no volvieron en ese plazo</span>${v.some(m => m.sedes[sede].debian.plazo) ? '<span><i class="dir-r-plazo"></i>todavía en plazo</span>' : ''}</div>
        ${v.map(m => { const d = m.sedes[sede].debian, n = suma3(d); return `<div class="dir-rec"><span><b>${MESES[Number(m.mes.slice(5)) - 1].slice(0, angosto() ? 3 : 12)}</b><small>debían ${n}</small></span><span class="dir-rbarra"><span style="width:${100 * n / tope}%">${b(m, d, 'volvio', 'volvieron a pagar')}${b(m, d, 'perdido', 'no volvieron')}${b(m, d, 'plazo', 'todavía en plazo')}</span></span><em>${d.plazo ? 'abierto' : Math.round(parte(d.volvio, n)) + '%'}</em></div>`; }).join('')}</section>`;
    }
    const suma3 = d => d.volvio + d.perdido + d.plazo;

    // Lo que anticipa una baja, con todos los vencimientos cerrados desde enero de 2026
    function avisa() {
      const r = (datos().riesgo || {})[sede];
      if (!r || r.dias.reduce((s, x) => s + x[0], 0) < 200) return '';
      const T = ['Vino esa semana', '1 a 2 semanas sin venir', '2 a 3 semanas', '3 semanas a 2 meses', 'Más de 2 meses o nunca registró'], v = r.dias.map(x => parte(x[1], x[0])), tope = Math.max.apply(null, v), base = v[0];
      const veces = Math.round(v[2] / base), A = parte(r.plan.dia[1], r.plan.dia[0]), B = parte(r.plan.vencido[1], r.plan.vencido[0]), hayPlan = r.plan.dia[0] >= 60 && r.plan.vencido[0] >= 60, igual = hayPlan && !distinto(r.plan.dia[1], r.plan.dia[0], r.plan.vencido[1], r.plan.vencido[0]);
      return `<section class="dir-caja"><h2>Qué avisa que alguien se va</h2><p class="aclara">De cada 100 socios, cuántos se fueron según los días que llevaban sin venir cuando les vencía.</p>
        ${v.map((p, n) => (r.dias[n][0] < 15 ? '' : `<div class="dir-avisa${n === 2 || n === 3 ? ' dir-alerta' : ''}"><span>${T[n]}</span><span class="dir-tira"><i style="width:${Math.max(1, 100 * p / tope)}%"></i></span><b>${Math.round(p)}</b></div>`)).join('')}
        ${r.dias[2][0] >= 15 && veces >= 2 ? `<p>El que lleva <b>2 a 3 semanas sin venir</b> se va <b>${veces} veces más</b> que el que vino esa semana.</p>` : ''}
        ${hayPlan ? `<p class="aclara"><b>¿Y el plan vencido?</b> Entre los que sí vienen, se van ${Math.round(B)} de cada 100 con el plan vencido y ${Math.round(A)} con el plan al día. ${igual ? 'No alcanza para decir que el plan vencido anticipe una baja: lo que avisa es que dejen de venir.' : B > A ? 'El plan vencido también avisa.' : ''} (Del plan hay datos desde octubre de 2026.)</p>` : ''}
        ${r.deben ? `<button class="dir-aviso" data-accion="dir-lista" data-cual="debe" data-hoy="1" data-f="ausente">📞 De los que deben hoy, <b>${r.deben}</b> ya llevaban 2 semanas o más sin venir. ${r.deben === 1 ? 'Es el que más riesgo tiene' : 'Son los que más riesgo tienen'} ›</button>` : ''}</section>`;
    }

    function cerrado() {
      const m = delMes(), falta = m ? m.abierta + m.pendiente : 0;
      const suyas = (datos().historial || []).filter(x => x[0] === mes && (x[7] === 'm') === !!m && (sede === 'Todas' || x[1] === sede));
      const viejo = m ? null : { base: suma(suyas, 3), baja: suma(suyas, 4) };
      const ultimoCerrado = mes && sel >= actual() && mes !== sel;
      const arriba = `<section class="dir-caja" data-dir-cierre>`, cabeza = ultimoCerrado ? `${nombreMes(mes)}, el último mes cerrado` : nombreMes(mes || sel);
      const hero = (t, n, abajo, abre) => (abre ? `<button class="dir-hero" data-accion="dir-lista" data-cual="baja"><span class="dir-h1">Deserción</span><small>${cabeza}${t}</small><strong>${n}</strong><span>${abajo}</span>${doce(mes)}<em>Ver quiénes se fueron y por qué ›</em></button>` : `<div class="dir-hero"><span class="dir-h1">Deserción</span><small>${cabeza}${t}</small><strong>${n}</strong><span>${abajo}</span></div>`);
      const tablero = h => `${arriba}<div class="dir-tablero${ultimoDia(sel) < 0 ? ' dir-solo' : ''}">${h}<div class="dir-cuatro" data-dir-numeros>${tarjetas()}</div></div>${barra()}`;
      if (!(m ? m.base : viejo.base)) return tablero(hero('', '—', 'Esta sede no tiene datos de ese mes.')) + '</section>';
      const porQuien = {};
      suyas.forEach(x => { const k = x[2] + '|' + (x[8] || ''), q = porQuien[k] = porQuien[k] || { profe: x[2], tipo: x[8] || '', base: 0, baja: 0 }; q.base += x[3]; q.baja += x[4]; });
      const sinSede = m && sede !== 'Todas' ? (datos().meses.find(x => x.mes === mes).sedes.sin || {}).baja || 0 : 0;
      const gente = Object.keys(porQuien).map(k => porQuien[k]).sort((x, y) => (x.profe === SIN) - (y.profe === SIN) || y.base - x.base);
      const uno = q => `<b>${esc(q.profe)}</b><small>${q.tipo ? 'readaptación · ' : ''}${q.baja} de ${q.base}</small><em>${pct(parte(q.baja, q.base))}</em>`;
      const previo = m && datos().meses.find(x => x.mes === mesMas(mes, -1)), q = previo && previo.sedes[sede], cambio = q && q.base && !m.pendiente ? ` · un mes antes ${pct(parte(q.baja, q.base))}` : '';
      return tablero(m ? hero(m.pendiente ? ' · todavía abierto' : m.abierta ? ' · provisorio' : '', pct(parte(m.baja, m.base)), `${pl(m.baja, 'se fue', 'se fueron')} de ${m.base} que vencían${cambio}`, true)
        : hero(' · según las planillas viejas', pct(parte(viejo.baja, viejo.base)), `${viejo.baja} de ${viejo.base}`))
        + (m ? `${m.pendiente ? `<p class="aclara"><b>${nombreMes(mes)} todavía no cerró:</b> ${pl(m.pendiente, 'socio está', 'socios están')} dentro de los 30 días para pagar. El número va a subir.</p>` : ''}
        ${m.abierta ? `<button class="dir-aviso" data-accion="dir-lista" data-cual="abierta">🏖️ <b>${m.abierta}</b> de vacaciones todavía no ${m.abierta === 1 ? 'volvió' : 'volvieron'}. Si no vuelven, son baja de ${nombreMes(mes)}: quedaría en <b>${pct(parte(m.baja + m.abierta, m.base))}</b> ›</button>` : ''}
        ${sinSede ? `<p class="aclara">Ojo: ese mes hubo ${pl(sinSede, 'baja más', 'bajas más')} que MOVE no dice de qué sede ${sinSede === 1 ? 'era' : 'eran'}. ${sinSede === 1 ? 'Está' : 'Están'} en «Todas».</p>` : ''}`
          : '<p class="aclara">De esta época hay totales de cada profe, no la lista de socios. Contaban distinto que ahora: no compares el porcentaje con los de 2026.</p>')
        + `<h3 class="sin-mayus">Con quién estaban, ${nombreMes(mes)}</h3><div class="dir-gente">${gente.map(q => (m ? `<button data-accion="dir-lista" data-cual="baja" data-p="${esc(q.profe)}" data-t="${q.tipo}">${uno(q)}</button>` : `<div>${uno(q)}</div>`)).join('')}</div></section>`;
    }

    function barra() {
      if (ultimoDia(sel) < 0) return `<p class="aclara">El día por día hay desde ${nombreMes(serie()[0][0])}. De ${nombreMes(sel)} está el cierre.</p>`;
      const x = serie()[i];
      return `<div class="dir-mover"><div class="dir-fila"><span data-dir-frase>${frase(x)}</span><span>Mové la fecha: <b data-dir-fecha>${conAnio(x[0])}</b></span></div>
        <input type="range" class="dir-barra" data-dir-dia aria-label="Fecha" min="${tramo()[0]}" max="${tramo()[1]}" value="${i}"></div>`;
    }
    const frase = x => `Las cuatro tarjetas: a quiénes les tocaba pagar del <b>${dm(siguiente(mesAtras(x[0])))}</b> al <b>${dm(x[0])}</b>`;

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
      const m = lista.indexOf(mesSes) >= 0 ? mesSes : lista.filter(y => y <= sel && kines.some(k => de(y, k.nombre))).pop() || sel, tope = Math.max.apply(null, S.filter(x => lista.indexOf(x[0]) >= 0).map(x => x[2] + otras(x)).concat(10));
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
        <div data-dir-curso>${enCurso()}</div>${cerrado()}${avisa()}${recuperados()}${profes()}${kines()}${estacion()}`;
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
        document.querySelector('[data-dir-curso]').innerHTML = enCurso();
        const nuevo = document.createElement('div'), viejo = document.querySelector('[data-dir-cierre]');
        nuevo.innerHTML = cerrado();
        viejo.querySelector('.dir-hero').replaceWith(nuevo.querySelector('.dir-hero'));
        viejo.querySelector('.dir-gente').replaceWith(nuevo.querySelector('.dir-gente') || document.createElement('div'));
      }
      document.querySelector('[data-dir-fecha]').textContent = conAnio(serie()[i][0]);
      document.querySelector('[data-dir-frase]').innerHTML = frase(serie()[i]);
      document.querySelector('[data-dir-numeros]').innerHTML = tarjetas();
    });

    // Al soltarla se acomoda el resto (profes, kinesiólogos y sesiones) al mes en que quedó
    document.addEventListener('change', ev => { if (ev.target.matches && ev.target.matches('[data-dir-dia]') && datos()) render(); });

    function detalle(s, cual) {
      if (cual === 'volvio' || cual === 'pago') return 'pagó el ' + dm(s.pago);
      if (cual === 'baja' || cual === 'perdido') return s.pago ? 'volvió el ' + dm(s.pago) : s.aviso ? 'avisó el ' + dm(s.aviso) : pl(s.dias, 'día', 'días') + ' sin pagar';
      if (cual === 'pausa' || cual === 'abierta') return 'plazo hasta el ' + dm(s.limite);
      return pl(s.dias, 'día', 'días') + (s.aviso ? ' · avisó que no vuelve' : '');
    }

    // Las 8 semanas antes de vencer, una barrita por semana
    const semanas = s => (s.semanas ? `<span class="dir-ocho" role="img" aria-label="Visitas por semana, las últimas 8 semanas: ${s.semanas.split('').join(', ')}">${s.semanas.split('').map(n => `<i style="height:${Math.min(5, Number(n)) * 20}%"></i>`).join('')}</span>` : '<span class="dir-ocho"></span>');
    const sinVenir = s => (s.sinvenir === '' ? '' : Number(s.sinvenir) >= 999 ? 'nunca registró visitas' : Number(s.sinvenir) > 60 ? 'más de 2 meses sin venir' : Number(s.sinvenir) < 2 ? 'vino hasta el final' : s.sinvenir + ' días sin venir');

    // Los que se fueron contra los que siguieron, en los mismos vencimientos
    function comun(c, filtro) {
      const b = c.baja, s = c.sigue, de = (g, k) => (k === 'primero' ? g.n : k === 'viejo' ? g.plan : g.visitas);
      const v = Object.keys(SENAL).filter(k => de(b, k) && de(s, k)).map(k => ({ k: k, b: parte(b.con[k] || 0, de(b, k)), s: parte(s.con[k] || 0, de(s, k)), claro: distinto(b.con[k] || 0, de(b, k), s.con[k] || 0, de(s, k)) })).sort((x, y) => (y.claro && y.b > y.s) - (x.claro && x.b > x.s) || (y.b - y.s) - (x.b - x.s));
      if (!v.length) return '';
      return `<h4>Qué tenían en común</h4><div class="dir-leyenda"><span><i class="dir-r-perdido"></i>los ${b.n} que se fueron</span><span><i class="dir-r-volvio"></i>los ${s.n} que siguieron</span></div>
        ${v.map(x => `<button class="dir-comun" data-senal="${x.k}" aria-pressed="${filtro === x.k}"><span><b>${SENAL[x.k][0]}</b><small class="${x.claro && x.b > x.s ? 'dir-t-peor' : ''}">${x.claro ? (x.b > x.s ? '⚠️ más común en los que se fueron' : 'más común en los que siguieron') : 'sin diferencia clara'}</small></span><span class="dir-par"><span><i class="dir-r-perdido" style="width:${Math.max(1, x.b * 0.8)}%"></i>${Math.round(x.b)}%</span><span><i class="dir-r-volvio" style="width:${Math.max(1, x.s * 0.8)}%"></i>${Math.round(x.s)}%</span></span></button>`).join('')}
        ${b.visitas >= 5 && s.visitas >= 5 ? tendencia(c) : ''}<p class="aclara">Tocá una señal para ver solo esos socios. Hay visitas registradas de ${b.visitas} de los ${b.n}${b.plan ? ` y plan de entrenamiento de ${b.plan}` : '; del plan de entrenamiento hay datos desde octubre de 2026'}.</p>`;
    }

    function tendencia(c) {
      const W = angosto() ? 340 : 720, H = 190, m = g => g.semanas.map(x => x / g.visitas), B = m(c.baja), S = m(c.sigue), tope = Math.max(2, Math.ceil(Math.max.apply(null, B.concat(S)) * 2) / 2);
      const X = n => 30 + n * (W - 74) / 7, Y = v => H - 24 - v * (H - 40) / tope, num = v => v.toFixed(1).replace('.', ',');
      let g = '';
      for (let v = 0; v <= tope; v += tope > 2 ? 1 : 0.5) g += `<line x1="30" x2="${W - 40}" y1="${Y(v)}" y2="${Y(v)}" class="dir-guia"/><text x="24" y="${Y(v) + 4}" text-anchor="end">${num(v)}</text>`;
      [0, 1, 2, 3, 4, 5, 6, 7].forEach(n => { g += `<text x="${X(n)}" y="${H - 5}" text-anchor="middle">${n === 7 ? 'última' : '−' + (7 - n)}</text>`; });
      [[S, 'volvio'], [B, 'perdido']].forEach(([v, k]) => { g += `<polyline class="dir-t-${k}" points="${v.map((y, n) => X(n).toFixed(1) + ',' + Y(y).toFixed(1)).join(' ')}"/>${v.map((y, n) => `<circle class="dir-t-${k}" cx="${X(n)}" cy="${Y(y)}" r="4"><title>${n === 7 ? 'Última semana' : 7 - n + ' semanas antes'}: ${num(y)} visitas</title></circle>`).join('')}<text x="${W - 34}" y="${Y(v[7]) + 4}" class="dir-elegido">${num(v[7])}</text>`; });
      return `<h4>Cuántas veces por semana venían</h4><p class="aclara">Promedio de las 8 semanas antes de que les venciera.</p><svg class="dir-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Visitas por semana de los que se fueron y de los que siguieron">${g}</svg>`;
    }

    async function lista(cual, profe, mesProfe, tipo, enSede, diaFijo, filtro) {
      const porMes = !!mesProfe || ['gracia', 'debe', 'pausa'].indexOf(cual) < 0, elMes = mesProfe || mes, cuando = porMes ? Object.assign({ mes: elMes }, profe ? { profe: profe, tipo: tipo || '' } : {}) : { dia: diaFijo || serie()[i][0] };
      const d = dialogo(`<div class="dir-lista"><div class="dir-fila"><h3 class="sin-mayus">${TITULOS[cual]}</h3><button class="chip" data-cerrar>Cerrar</button></div>
        <p class="aclara">${profe ? esc(profe) : NOMBRE_SEDE[sede] || 'Las tres sedes'} · ${porMes ? nombreMes(elMes) : 'al ' + conAnio(cuando.dia)}</p><div data-cuerpo><div class="cargando">Buscando…</div></div></div>`);
      const cuerpo = d.querySelector('[data-cuerpo]');
      d.querySelector('[data-cerrar]').onclick = () => d.close();
      try {
        const r = await cliente.llamar('direccion_lista', Object.assign({ sede: profe ? enSede || 'Todas' : sede, cual: cual }, cuando)), c = r.comparacion;
        const dibujar = () => {
          const socios = r.socios.filter(s => !filtro || s.senales.indexOf(filtro) >= 0);
          cuerpo.innerHTML = `${c ? `<div class="dir-resumen"><strong>${pct(parte(r.socios.length, c.total))}</strong><span><b>${pl(r.socios.length, 'socio se fue', 'socios se fueron')}</b> y ${c.sigue.n === 1 ? 'siguió 1' : 'siguieron ' + c.sigue.n}${c.total > r.socios.length + c.sigue.n ? ` · ${c.total - r.socios.length - c.sigue.n} por definir` : ''}</span></div>${r.socios.length ? comun(c, filtro) : ''}<h4 data-quienes>Quiénes se fueron</h4>` : ''}
          ${filtro ? `<p><button class="chip" data-todos aria-pressed="true">${SENAL[filtro][0]} ✕</button></p>` : ''}<p><b>${pl(socios.length, 'socio', 'socios')}</b>${socios.length ? ' · tocá uno para ver su planilla' : ''}</p>` + socios.map((s, n) =>
            `<button class="dir-socio" data-n="${n}"><span><b>${esc(s.nombre)}</b><small>${esc(NOMBRE_SEDE[s.sede])} · ${esc(s.profe)} · vencía el ${dm(s.vencio)}${s.arrastre ? ' · arrastre' : ''}</small>${marcas(s)}</span><em>${semanas(s)}${esc(detalle(s, cual))}</em></button>`).join('');
          cuerpo.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => ficha(cuerpo, socios[Number(b.dataset.n)], dibujar); });
          cuerpo.querySelectorAll('[data-senal]').forEach(b => { b.onclick = () => { filtro = filtro === b.dataset.senal ? '' : b.dataset.senal; dibujar(); cuerpo.querySelector('[data-quienes]').scrollIntoView({ block: 'start' }); }; });
          const todos = cuerpo.querySelector('[data-todos]');
          if (todos) todos.onclick = () => { filtro = ''; dibujar(); };
        };
        dibujar();
      } catch (e) { d.close(); falla(e); }
    }
    const marcas = s => `<span class="dir-marcas">${s.sinvenir !== '' && Number(s.sinvenir) <= 60 ? `<i${s.senales.indexOf('ausente') < 0 ? ' class="dir-gris"' : ''}>${sinVenir(s)}</i>` : ''}${s.senales.filter(k => k !== 'ausente').map(k => `<i>${SENAL[k][1]}</i>`).join('')}</span>`;

    async function ficha(cuerpo, s, volver) {
      cuerpo.innerHTML = '<div class="cargando">Abriendo la planilla…</div>';
      let r;
      try { r = await cliente.llamar('direccion_socio', { socio_id: s.socio_id }); } catch (e) { volver(); falla(e); return; }
      const conVisitas = r.vencimientos.find(v => v.vencio === s.vencio && v.semanas);
      const p = r.planilla, dato = (t, v) => (v ? `<div><small>${t}</small><b>${esc(v)}</b></div>` : '');
      cuerpo.innerHTML = `<button class="chip" data-volver>‹ Volver a la lista</button><h3 class="sin-mayus">${esc(r.nombre)}</h3>
        <p class="aclara">${esc(NOMBRE_SEDE[r.sede])} · ${esc(r.profe)}</p>
        ${conVisitas ? `<h4>Cómo venía antes del ${dm(conVisitas.vencio)}</h4><div class="dir-vino">${conVisitas.semanas.split('').map((n, k) => `<span><b>${n}</b><i style="height:${Math.min(6, Number(n)) * 10}px"></i><small>${k === 7 ? 'última' : '−' + (7 - k)}</small></span>`).join('')}</div><p class="aclara">Visitas por semana · ${sinVenir(conVisitas)}</p>${marcas(Object.assign({}, conVisitas, { sinvenir: '' }))}` : ''}
        <h4>Pagos</h4>${r.vencimientos.map(v => `<div class="dir-venc"><span>Vencía el <b>${dm(v.vencio)}</b>${v.pago ? ' · pagó el ' + dm(v.pago) : ''}${v.aviso ? ' · avisó que no vuelve el ' + dm(v.aviso) : ''}</span><em>${ESTADO[v.estado]}${v.estado === 'corte' || v.estado === 'debe' ? ' · ' + pl(v.dias, 'día', 'días') : ''}</em></div>`).join('')}
        <h4>Planilla</h4>${p ? `<div class="dir-datos">${dato('Condición', p.condicion_auto)}${dato('Vence', dm(p.vence))}${dato('Última visita', dm(p.ultima_visita))}${dato('Plan', p.plan_tipo)}${dato('Próximo plan', dm(p.plan_proximo))}${dato('Última evaluación', dm(p.ultima_eval))}${dato('Último contacto', p.contacto_fecha ? [dm(p.contacto_fecha), p.contacto_quien, p.contacto_canal, p.contacto_resultado].filter(Boolean).join(' · ') : '')}</div>${p.contacto_nota ? `<p>💬 ${esc(p.contacto_nota)}</p>` : ''}${p.observaciones ? `<p>📝 ${esc(p.observaciones)}</p>` : ''}`
          : '<p class="aclara">Ya no está en la planilla de Pulso. Sus pagos salen de MOVE.</p>'}`;
      cuerpo.querySelector('[data-volver]').onclick = volver;
    }

    function accion(a, el) {
      if (a === 'dir-lista') return lista(el.dataset.cual, el.dataset.p, el.dataset.m, el.dataset.t, sede, el.dataset.hoy ? serie()[serie().length - 1][0] : '', el.dataset.f);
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
      render();
    }

    return { cargar, vista, accion, cargado: () => !!datos() };
  }

  const exportar = { crear, comparar, distinto, mesAtras, estacional, porProfe };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoDireccion = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
