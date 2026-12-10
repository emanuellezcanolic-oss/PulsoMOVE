// PulsoMOVE · Planes modelo de cancha (fútbol y rugby): aceleración, frenado, cambios de dirección y resistencia (Emanuel, 08/12/2026).
// Son planes de CORRER (regla de Emanuel): entrada en calor suave, bloque principal y vuelta suave; sin planchas, saltos ni ejercicios de gimnasio,
// y sin nada de apto médico o cardiovascular (eso se hace al ingresar). Los recorridos van como líneas REC y la ficha los dibuja.
// No usa IA ni red: las mismas variables dan siempre el mismo plan.
(function (raiz) {
  const DEPORTES = ['Fútbol', 'Rugby'];
  const NIVELES = ['Principiante', 'Intermedio', 'Avanzado'];
  const FOCOS = [['aceleracion', 'Aceleración y frenado'], ['giros', 'Cambios de dirección y giros'], ['resistencia', 'Resistencia con idas y vueltas'], ['mixto', 'Pretemporada completa'], ['retorno', 'Retorno al juego (rodilla)']];
  const DIAS = [2, 3], SEMANAS = [4, 8];
  const nombreFoco = id => (FOCOS.find(x => x[0] === id) || FOCOS[0])[1];

  // ---------- Recorridos ----------
  // tramo: tipo metros %velocidad giro-al-final (+ derecha, - izquierda); curva: metros de arco y grados que dobla
  const T = (tipo, m, pct, giro) => tipo + ' ' + m + ' ' + pct + ' ' + (giro || 0);
  const C = (tipo, m, pct, barrido) => tipo + '~ ' + m + ' ' + pct + ' ' + barrido;
  function R(titulo, series, reps, lados, pausa, nota, tramos) {
    let metros = 0, giros = 0;
    tramos.forEach((t, i) => { const p = t.split(' '); metros += Number(p[1]); if (!/~/.test(p[0]) && Number(p[3]) && i < tramos.length - 1) giros++; });
    const n = series * reps * lados;
    return { titulo, dosis: series + ' × ' + reps + (lados === 2 ? ' por lado' : '') + ' · pausa ' + pausa, tramos: tramos.join('; '), nota, metros: metros * n, giros: giros * n, min: Math.max(5, Math.round(n * 0.75 / 5) * 5) };
  }

  // Cuánto se exige cada semana. Primero sube la velocidad y después se cierra el ángulo (o se acorta la frenada): nunca las dos cosas juntas.
  function carga(op, w) {
    const k = NIVELES.indexOf(op.nivel), p = (w - 1) % 4, b = Math.floor((w - 1) / 4);
    const paso = (p >= 2 ? 1 : 0) + b;   // 0, 1 o 2
    return {
      k, p, b, w,
      vel: Math.min(95, [65, 72, 80][k] + [0, 5, 5, 0][p] + b * 5),
      angulo: [[45, 60, 90], [60, 90, 135], [90, 135, 180]][k][paso],
      freno: Math.max(4, [12, 10, 8][k] - paso * 2),
      reps: [3, 4, 5][k] + [0, 1, 1, -1][p],
      series: k === 0 ? 1 : 2,
    };
  }

  const RUGBY = op => op.deporte === 'Rugby';
  const pelota = op => (RUGBY(op) ? 'con la pelota en las dos manos' : 'conduciendo la pelota');

  const tope = c => Math.min(135, c.angulo);   // el giro de 180° va en «ida y vuelta»
  const DRILL = {
    progresivo: (op, c) => R('Acelerar y frenar', c.series, c.reps, 1, '45 s', 'Subí de a poco y usá toda la zona roja para parar, con pasos cortos y cadera atrás.', [T('acel', RUGBY(op) ? [10, 12, 15][c.k] : [12, 15, 20][c.k], c.vel), T('freno', c.freno, 30)]),
    salidas: (op, c) => R('Salidas cortas', c.series, c.reps, 1, '40 s', 'Salí desde parado, tronco inclinado y empujando el piso hacia atrás. Volvé caminando.', [T('acel', RUGBY(op) ? [5, 8, 10][c.k] : [8, 10, 12][c.k], c.vel)]),
    doble: (op, c) => R('Acelerar, frenar y volver a salir', c.series, Math.max(2, c.reps - 1), 1, '1 min', 'Frená sin quedarte clavado: apenas llegás al control, volvés a salir.', [T('acel', 10, c.vel), T('freno', c.freno, 40), T('acel', 10, c.vel)]),
    retroceso: (op, c) => R(RUGBY(op) ? 'Subir y replegar en línea' : 'Ir y volver de espaldas', 1, c.reps + 1, 1, '40 s', 'Frená en el cono y volvé corriendo hacia atrás, mirando al frente.', [T('acel', RUGBY(op) ? 8 : 10, c.vel - 10, 180), T('atras', RUGBY(op) ? 8 : 10, 50)]),
    lanzado: (op, c) => R('Pasada lanzada', 1, c.reps, 1, '2 min', 'Entrá trotando y recién en el segundo tramo soltá la velocidad. Frená largo.', [T('trote', 10, 50), T('acel', [15, 20, 25][c.k], Math.min(95, c.vel + 5)), T('freno', 12, 30)]),
    curva: (op, c) => R('Carrera en curva', 1, c.reps, 2, '40 s', 'Una vez empezando a la derecha y otra a la izquierda.', [C('acel', [12, 15, 18][c.k], c.vel - 5, 90), C('acel', [12, 15, 18][c.k], c.vel - 5, -90)]),
    corte: (op, c) => R('Corte de ' + tope(c) + '°', c.series, Math.max(2, c.reps - 1), 2, '45 s', 'El penúltimo paso es largo para frenar; salís empujando con la pierna de afuera. Repetir en espejo.', [T('acel', [8, 10, 10][c.k], c.vel - (c.angulo >= 90 ? 10 : 0), tope(c)), T('acel', 8, c.vel - (c.angulo >= 90 ? 10 : 0))]),
    zigzag: (op, c) => { const a = c.angulo > 90 ? 90 : c.angulo; return R('Zigzag de ' + a + '°', 1, c.reps, 2, '45 s', 'Dos cortes seguidos sin perder la postura. Repetir en espejo.', [T('acel', 8, c.vel, a), T('acel', 8, c.vel, -a), T('acel', 8, c.vel)]); },
    vuelta: (op, c) => R('Ida y vuelta (180°)', c.series, Math.max(2, c.reps - 1), 2, '1 min', 'Frená antes de la línea, girá con varios apoyos cortos y salí de nuevo. Cambiá el pie de giro.', [T('acel', [8, 10, 15][c.k], c.vel - 5, 180), T('acel', [8, 10, 15][c.k], c.vel - 5)]),
    circuito: (op, c) => R('Circuito: corte, giro y frenada', 1, Math.max(2, c.reps - 1), 2, '1 min', 'Aprendé el recorrido caminando antes de correrlo. Repetir en espejo.', [T('acel', 10, c.vel, 45), T('acel', 8, c.vel, -tope(c)), T('acel', 8, c.vel), T('freno', c.freno, 30)]),
    gesto: (op, c) => RUGBY(op)
      ? R('Evasión ' + pelota(op), 1, c.reps, 2, '45 s', 'Entrá a velocidad media, marcá el paso hacia un lado y salí fuerte para el otro.', [T('trote', 8, 60, 45), T('pelota', 4, c.vel - 10, -90), T('pelota', 10, c.vel)])
      : R('Conducción en curva', 1, c.reps, 2, '30 s', 'Pelota pegada al pie, mirando adelante cada dos toques.', [C('pelota', 10, c.vel - 15, 60), C('pelota', 10, c.vel - 15, -60), T('pelota', 8, c.vel - 10)]),
    lanzadera: (op, c) => R('Lanzadera', 2, [3, 4, 5][c.k], 1, '30 s entre repeticiones y 2 min entre series', 'Ritmo parejo: la última repetición tan rápida como la primera.', [T('acel', [15, 20, 25][c.k], 75, 180), T('acel', [15, 20, 25][c.k], 75)]),
    repetidos: (op, c) => R('Pasadas repetidas con corte', 2, [4, 5, 6][c.k], 1, '20 s entre pasadas y 3 min entre series', 'Cortas y fuertes, con poca pausa, como en el partido.', [T('acel', RUGBY(op) ? 10 : 15, c.vel, c.p % 2 ? -45 : 45), T('acel', 10, c.vel)]),
  };

  // Bloques de carrera sin dibujo: [minutos, texto]
  function intermitente(op, c) {
    const series = 2 + (c.p === 2 ? 1 : 0) - (c.k === 0 ? 1 : 0), min = [4, 5, 6][c.k] + c.b;
    const metros = [55, 65, 75][c.k] + c.b * 5 - (RUGBY(op) ? 5 : 0);
    return [series * (min + 2), series + ' × ' + min + ' min alternando 15 s corriendo fuerte (unos ' + metros + ' m) y 15 s caminando, con 2 min caminando entre series'];
  }
  const continuo = (op, c) => { const m = [15, 20, 25][c.k] + c.b * 5 - (c.p === 3 ? 5 : 0); return [m, m + ' min de trote continuo, a un ritmo en el que puedas hablar']; };

  // ---------- Las sesiones de cada foco: [nombre, recorridos, bloques] ----------
  const SESION = {
    aceleracion: [['Arrancar y frenar', ['salidas', 'progresivo'], [continuo]], ['Frenar y volver a salir', ['doble', 'retroceso', 'lanzado'], []], ['Velocidad y repetición', ['salidas', 'repetidos'], [intermitente]]],
    giros: [['Curvas y cortes', ['curva', 'corte'], [continuo]], ['Zigzag e ida y vuelta', ['zigzag', 'vuelta'], []], ['Recorridos de partido', ['circuito', 'gesto'], [intermitente]]],
    resistencia: [['Intermitente', ['lanzadera'], [intermitente]], ['Fondo y cambios de ritmo', ['lanzado'], [continuo]], ['Pasadas repetidas', ['repetidos'], [intermitente]]],
    mixto: [['Aceleración y frenado', ['salidas', 'progresivo', 'retroceso'], []], ['Cambios de dirección', ['corte', 'zigzag', 'vuelta'], []], ['Resistencia de partido', ['lanzadera', 'gesto'], [intermitente]]],
  };

  function etiqueta(op, w) {
    if (w === 1) return 'arrancamos y aprendemos los recorridos';
    const p = (w - 1) % 4;
    if (p === 3) return 'aflojamos para asimilar';
    if (p === 2) return op.foco === 'resistencia' ? 'la semana con más volumen' : 'ángulos más cerrados y frenadas más cortas';
    return p === 0 ? 'bloque nuevo, un poco más rápido' : 'sumamos velocidad';
  }

  const limpio = t => String(t).replace(/\|/g, '/');
  const linea = (...c) => c.map(limpio).join(' | ');
  const horas = m => Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
  const lineaRec = r => linea('REC', r.titulo, r.dosis, r.tramos, r.nota);

  function diaCancha(op, c, letra, def) {
    const [nombre, recs, bloques] = def;
    const dibujos = recs.map(x => DRILL[x](op, c)), partes = bloques.map(f => f(op, c));
    const campo = dibujos.reduce((a, r) => a + r.min, 0);
    const total = 10 + campo + partes.reduce((a, x) => a + x[0], 0) + 5;
    const metros = dibujos.reduce((a, r) => a + r.metros, 0), giros = dibujos.reduce((a, r) => a + r.giros, 0);
    const L = [linea('DIA', letra, total + "'", nombre),
      linea('EC', "10'", c.k === 0 && c.w === 1 ? '5 min de caminata rápida y 5 min de trote suave' : '5 min de trote suave y 5 min subiendo el ritmo, con 3 carreras progresivas'),
      linea('PR', campo + "'", 'Cancha (dibujos abajo): ' + metros + ' m' + (giros ? ' · ' + giros + ' cambios de dirección' : ''))];
    partes.forEach(x => L.push(linea('PR', x[0] + "'", x[1])));
    dibujos.forEach(r => L.push(lineaRec(r)));
    L.push(linea('AF', "5'", 'Trote muy suave o caminando'));
    return { lineas: L, total };
  }

  const OJO = ['Cancha o piso parejo, con calzado que no patine', 'El porcentaje de los dibujos es de tu velocidad máxima', 'En las vueltas de 180° se va y se vuelve por la misma línea',
    'Dejá al menos un día entre dos sesiones', 'Si aparece dolor, hinchazón o una molestia que cambia tu forma de correr, cortás y avisás a tu profe'];

  const bases = ojo => ['# BASES', linea('EC', 'Trote suave y carreras progresivas'), linea('AF', 'Trote muy suave o caminando'), linea('OJO', ...ojo)];

  // ---------- Retorno al juego (rodilla), mes 1: 2 días de carrera y 2 de bici ----------
  const D = (titulo, series, reps, lados, pausa, nota, tramos) => R(titulo, series, reps, lados, pausa, nota, tramos);
  const CARRERA = [
    ['Volver a correr con metrónomo', 'Medir la cadencia y trotar sin respuesta de la rodilla.', [26, 'Medir cadencia (trote cómodo, contar pasos 30 s, dos veces) y poner el metrónomo a esa cadencia más 5 %. 8 × (1 min de trote + 2 min caminando), en línea recta'], []],
    ['Más repeticiones, menos pausa', 'Tolerar 10 minutos de trote acumulado.', [25, '10 × (1 min de trote con metrónomo + 1 min 30 s caminando). En las últimas 3, sacar el metrónomo 20 s y volver'], []],
    ['Primeras aceleraciones suaves', 'Acelerar progresivo y frenar largo, sin brusquedad.', [24, '8 × (2 min de trote con metrónomo + 1 min caminando)'],
      [D('Progresivo con frenada larga', 1, 5, 1, 'volver caminando', 'Subir de a poco y usar los 15 m completos para parar.', [T('acel', 15, 60), T('freno', 15, 40)])]],
    ['Aceleración y desaceleración', 'Empezar a acortar la zona de frenado.', [24, '6 × (3 min de trote + 1 min caminando). Metrónomo solo en los primeros 30 s'],
      [D('10 + 10', 2, 4, 1, "40 s entre repeticiones y 2 min entre series", 'Frenar con pasos cortos, cadera atrás y tronco apenas adelante.', [T('acel', 10, 65), T('freno', 10, 40)]),
        D('Ida y vuelta en retroceso', 1, 4, 1, '40 s', 'Se detiene en el cono y vuelve hacia atrás: todavía sin girar corriendo.', [T('trote', 10, 50, 180), T('atras', 10, 40)])]],
    ['Curvas y primer cambio de dirección', 'Cargar la rodilla en curva y en cortes abiertos, sabiendo el recorrido.', [21, '3 × 6 min de trote continuo + 1 min caminando'],
      [D('Frenada 10 + 8', 1, 6, 1, '45 s', 'Igual que antes, con 2 m menos para frenar.', [T('acel', 10, 70), T('freno', 8, 40)]),
        D('Carrera en curva', 1, 3, 2, '40 s', 'Una vez empezando a la derecha y otra a la izquierda.', [C('trote', 12, 60, 90), C('trote', 12, 60, -90)]),
        D('Corte de 45°', 2, 3, 2, '30 s entre repeticiones y 2 min entre series', 'Dibujo a la derecha (apoya el pie izquierdo). Repetir en espejo.', [T('acel', 8, 60, 45), T('acel', 8, 60)])]],
    ['45° más rápido y 90° lento', 'Subir velocidad en el ángulo conocido y presentar el de 90°.', [22, '2 × 10 min de trote continuo + 2 min caminando'],
      [D('Corte de 45°', 1, 4, 2, '40 s', 'Dibujo a la izquierda. Repetir en espejo.', [T('acel', 10, 70, -45), T('acel', 8, 70)]),
        D('Corte de 90° controlado', 1, 3, 2, '45 s', 'Penúltimo apoyo largo para frenar antes del cono.', [T('acel', 8, 50, 90), T('trote', 8, 50)]),
        D('Conducción en curva', 1, 3, 2, '30 s', 'Pelota controlada, sin quiebres.', [C('pelota', 10, 50, 60), C('pelota', 10, 50, -60)])]],
    ['Frenar corto y encadenar', 'Frenada en 5 m y dos cambios seguidos.', [20, '20 min de trote continuo a ritmo de conversación'],
      [D('Frenada 10 + 5', 2, 3, 1, '45 s entre repeticiones y 2 min entre series', 'Parar en 5 m y quedar 2 s quieto y estable.', [T('acel', 10, 75), T('freno', 5, 30)]),
        D('Zigzag 45° + 45°', 1, 3, 2, '45 s', 'Dos cortes seguidos. Repetir en espejo.', [T('acel', 8, 70, 45), T('acel', 8, 70, -45), T('acel', 8, 70)]),
        D('Corte de 90°', 1, 3, 2, '45 s', 'Dibujo a la izquierda (apoya el pie derecho). Repetir en espejo.', [T('acel', 10, 65, -90), T('acel', 8, 65)])]],
    ['Giro de 125° a baja velocidad y circuito', 'Probar el ángulo cerrado y armar un recorrido conocido.', [20, '15 min de trote continuo + 4 × 20 m progresivos'],
      [D('Corte de 125°', 1, 3, 2, '1 min', 'Solo si las sesiones 5 a 7 salieron sin molestias. Frenar antes de girar.', [T('acel', 8, 55, 125), T('acel', 6, 55)]),
        D('Circuito: 45° + 90° + frenada', 1, 3, 2, '1 min', 'Recorrido memorizado, sin sorpresas.', [T('acel', 10, 70, 45), T('acel', 8, 70, -90), T('acel', 8, 70), T('freno', 4, 30)]),
        D('Conducción y vuelta de 180°', 1, 2, 2, '45 s', 'Girar con la pelota en varios apoyos cortos, no en uno solo.', [T('pelota', 10, 55, 180), T('pelota', 10, 55)])]],
  ];
  const BICI = [[45, '10 min suave · 30 min parejo, esfuerzo 3-4 de 10 · 5 min suave'], [45, '10 min suave · 5 × (1 min pedaleando ágil + 4 min suave) · 10 min'], [50, '10 min · 35 min parejo, esfuerzo 4 de 10 · 5 min'],
    [55, '15 min · 6 × (2 min esfuerzo 6 de 10 + 2 min suave), sentado · 16 min'], [60, '10 min · 45 min parejo, esfuerzo 4 de 10 · 5 min'], [55, '15 min · 5 × (3 min esfuerzo 7 de 10 + 2 min suave), sentado · 15 min'],
    [60, '10 min · 45 min parejos con 6 × 10 s ágiles · 5 min'], [60, '15 min · 2 series de 8 × (30 s fuerte + 30 s suave), 4 min entre series · 25 min']];

  function textoRetorno() {
    const L = bases(['VERDE, avanzás: dolor 0 a 2 sobre 10 que se va en el día y sin hinchazón a la mañana siguiente', 'AMARILLO, repetís la sesión: dolor 3 o 4, o molestia que sigue al otro día sin hinchazón',
      'ROJO, frenás y avisás: dolor 5 o más, hinchazón, bloqueo o falla de la rodilla', 'Antes de empezar: caminar 30 minutos sin dolor', 'Semana: día A carrera, B bici suave, C bici, D carrera. Dejá al menos dos días entre las dos carreras',
      'El porcentaje de los dibujos es de tu velocidad máxima. En las vueltas de 180° se va y se vuelve por la misma línea']);
    const carrera = (i, letra) => {
      const [nombre, obj, principal, recs] = CARRERA[i], campo = recs.length ? 10 : 0, total = 15 + principal[0] + campo;
      const out = [linea('DIA', letra, total + "'", 'Carrera ' + (i + 1) + ': ' + nombre), linea('EC', "10'", i < 2 ? 'Caminata rápida' : '5 min de caminata y 5 min de trote suave'), linea('PR', principal[0] + "'", principal[1])];
      if (campo) out.push(linea('PR', campo + "'", 'Cancha (dibujos abajo): ' + recs.reduce((a, r) => a + r.metros, 0) + ' m'));
      recs.forEach(r => out.push(lineaRec(r)));
      out.push(linea('NOTA', obj), linea('AF', "5'", 'Caminando suave'));
      return { lineas: out, total };
    };
    const bici = (i, letra) => ({ lineas: [linea('DIA', letra, BICI[i][0] + "'", 'Bicicleta ' + (i % 2 + 1)), linea('PR', BICI[i][0] + "'", BICI[i][1])], total: BICI[i][0] });
    const rotulos = ['volvemos a correr', 'empezamos a acelerar y frenar', 'curvas y cambios de dirección', 'la más completa del mes'];
    for (let s = 0; s < 4; s++) {
      const dias = [carrera(2 * s, 'A'), bici(2 * s, 'B'), bici(2 * s + 1, 'C'), carrera(2 * s + 1, 'D')];
      L.push('', linea('# SEMANA ' + (s + 1), horas(dias.reduce((a, d) => a + d.total, 0)), rotulos[s]));
      dias.forEach(d => L.push(...d.lineas));
    }
    return L.join('\n');
  }

  // ---------- Armar y listar ----------
  function normalizar(o) {
    o = o || {};
    const foco = FOCOS.some(x => x[0] === o.foco) ? o.foco : 'mixto';
    const deporte = DEPORTES.indexOf(o.deporte) >= 0 ? o.deporte : 'Fútbol';
    if (foco === 'retorno') return { deporte, foco, nivel: 'Principiante', dias: 4, semanas: 4 };
    return { deporte, foco, nivel: NIVELES.indexOf(o.nivel) >= 0 ? o.nivel : 'Principiante', dias: DIAS.indexOf(Number(o.dias)) >= 0 ? Number(o.dias) : 3, semanas: SEMANAS.indexOf(Number(o.semanas)) >= 0 ? Number(o.semanas) : 4 };
  }
  function titulo(o) {
    const op = normalizar(o);
    return [op.deporte, nombreFoco(op.foco), op.foco === 'retorno' ? '' : op.nivel, op.semanas + ' semanas', op.dias + ' días por semana'].filter(Boolean).join(' · ');
  }

  const BASE_COD = ['Dos\'Santos T. y col. Sports Medicine 2018: ángulo y velocidad de entrada cambian la carga del cambio de dirección.', 'Harper D. y col. Sports Medicine 2022: la desaceleración exige fuerzas altas y se entrena aparte.'];
  function disenoDe(op) {
    const d = [{ tema: 'Cómo progresa', texto: 'Primero sube la velocidad y después se cierra el ángulo o se acorta la frenada, nunca las dos cosas juntas. Cada cuarta semana afloja.', base: BASE_COD }];
    if (op.foco === 'resistencia' || op.foco === 'mixto') d.push({ tema: 'Resistencia', texto: 'Carrera intermitente de 15 s y pasadas repetidas.', base: ['Buchheit M, Laursen PB. Sports Medicine 2013: cómo programar el entrenamiento intervalado.'] });
    if (op.foco === 'retorno') d.push({ tema: 'Retorno después de una lesión de rodilla', texto: 'Armado para una lesión de menisco tratada sin cirugía. El alta la decide kinesiología por criterios, no por las semanas.', base: ['Buckthorpe M. y col. JOSPT 2019: rehabilitación en campo por etapas (pensado para cruzado, aplicado por analogía).'] });
    d.push({ tema: 'Criterio profesional', texto: 'Los metros, repeticiones, porcentajes y pausas son una propuesta para ajustar a cada persona: ningún estudio fija esos números.', base: [] });
    return d;
  }

  function armar(o) {
    const op = normalizar(o);
    let txt;
    if (op.foco === 'retorno') txt = textoRetorno();
    else {
      const L = bases(OJO);
      for (let w = 1; w <= op.semanas; w++) {
        const c = carga(op, w);
        let defs = SESION[op.foco].slice(0, op.dias);
        // con dos días, la pretemporada completa igual lleva el trabajo de resistencia
        if (op.foco === 'mixto' && op.dias === 2) defs = [defs[0], [defs[1][0] + ' y resistencia', defs[1][1].slice(0, 2), [intermitente]]];
        const dias = defs.map((def, i) => diaCancha(op, c, 'ABC'[i], def));
        L.push('', linea('# SEMANA ' + w, horas(dias.reduce((a, d) => a + d.total, 0)), etiqueta(op, w)));
        dias.forEach(d => L.push(...d.lineas));
      }
      txt = L.join('\n');
    }
    return { txt, titulo: titulo(op), opciones: op, profe: null, diseno: disenoDe(op) };
  }

  // Un modelo por cada deporte, foco y nivel; los días y las semanas se eligen aparte y valen para todos
  function listar(f) {
    f = f || {};
    const out = [];
    for (const deporte of DEPORTES) for (const [foco] of FOCOS) for (const nivel of (foco === 'retorno' ? [''] : NIVELES)) {
      if (f.deporte && f.deporte !== deporte) continue;
      if (f.foco && f.foco !== foco) continue;
      if (f.nivel && foco !== 'retorno' && f.nivel !== nivel) continue;
      const op = normalizar({ deporte, foco, nivel, dias: f.dias, semanas: f.semanas });
      out.push({ opciones: op, titulo: titulo(op) });
    }
    return out;
  }

  // ---------- Armar a mi manera: el profe elige los recorridos (forma, distancias, ángulos) y de ahí sale el plan ----------
  const TIPOS = [['acel', 'Acelerar'], ['freno', 'Frenar'], ['trote', 'Trote'], ['atras', 'De espaldas'], ['pelota', 'Con pelota']];
  const GIROS = [0, 30, 45, 60, 90, 125, 135, 180];
  const MAX_TRAMOS = 12;
  const tr = (tipo, m, pct, giro, curva) => ({ tipo, m, pct, giro: giro || 0, curva: !!curva });
  const FORMAS = [
    ['frenada', 'Acelerar y frenar', 1, () => [tr('acel', 15, 70), tr('freno', 8, 30)]],
    ['corte', 'Corte', 2, () => [tr('acel', 10, 70, 90), tr('acel', 8, 70)]],
    ['zigzag', 'Zigzag', 2, () => [tr('acel', 8, 70, 45), tr('acel', 8, 70, -45), tr('acel', 8, 70)]],
    ['vuelta', 'Ida y vuelta', 2, () => [tr('acel', 10, 70, 180), tr('acel', 10, 70)]],
    ['curva', 'Curva', 2, () => [tr('acel', 15, 65, 90, true), tr('acel', 15, 65, -90, true)]],
    ['cuadrado', 'Cuadrado', 2, () => [tr('acel', 10, 65, 90), tr('acel', 10, 65, 90), tr('acel', 10, 65, 90), tr('acel', 10, 65)]],
  ];
  function nuevoRec(forma) {
    const f = FORMAS.find(x => x[0] === forma) || FORMAS[0];
    return { forma: f[0], titulo: f[1], series: 1, reps: 4, lados: f[2], pausa: '45 s', nota: '', tramos: f[3]() };
  }
  // Un tramo más: el anterior pasa a doblar para el otro lado que el último giro, así un corte se vuelve zigzag
  function sumarTramo(rec) {
    const t = rec.tramos;
    if (!t.length || t.length >= MAX_TRAMOS) return rec;
    const ult = t[t.length - 1];
    const previo = t.slice(0, -1).reverse().find(x => x.giro && !x.curva);
    if (!ult.giro) ult.giro = previo ? -previo.giro : 45;
    t.push(tr(ult.tipo === 'freno' ? 'acel' : ult.tipo, ult.m, ult.pct, ult.curva ? -ult.giro : 0, ult.curva));
    return rec;
  }
  const espejar = rec => { rec.tramos.forEach(t => { if (Math.abs(t.giro) !== 180) t.giro = -t.giro || 0; }); return rec; };

  const entre = (v, a, b, si) => { const n = Math.round(Number(v)); return Number.isFinite(n) && String(v).trim() !== '' ? Math.max(a, Math.min(b, n)) : si; };
  const corto = (t, n) => String(t == null ? '' : t).replace(/[\r\n;]+/g, ' ').trim().slice(0, n);
  // Del recorrido del profe a la línea REC. extra: puntos de velocidad que se suman esa semana; menos: repeticiones que se sacan
  function dibujo(rec, extra, menos) {
    const tramos = rec.tramos.slice(0, MAX_TRAMOS).map(t => {
      const tipo = TIPOS.some(x => x[0] === t.tipo) ? t.tipo : 'acel';
      const base = entre(t.pct, 0, 100, 70);
      const pct = tipo === 'acel' || tipo === 'pelota' ? Math.max(base, Math.min(95, base + (extra || 0))) : base;
      const m = entre(t.m, 1, 200, 10), giro = entre(t.giro, -180, 180, 0);
      return t.curva && giro ? C(tipo, m, pct, giro) : T(tipo, m, pct, giro);
    });
    const series = entre(rec.series, 1, 10, 1), reps = Math.max(1, entre(rec.reps, 1, 30, 4) - (menos && entre(rec.reps, 1, 30, 4) > 2 ? 1 : 0));
    return R(corto(rec.titulo, 60) || 'Recorrido', series, reps, Number(rec.lados) === 2 ? 2 : 1, corto(rec.pausa, 40) || '45 s', corto(rec.nota, 200), tramos);
  }

  const EXTRAS = [['', 'Nada más'], ['intermitente', 'Intermitente 15 y 15'], ['trote', 'Trote continuo']];
  const textoExtra = (tipo, min) => (tipo === 'trote' ? min + ' min de trote continuo, a un ritmo en el que puedas hablar' : min + ' min alternando 15 s corriendo fuerte y 15 s caminando');

  function armarPropio(p) {
    p = p || {};
    const deporte = DEPORTES.indexOf(p.deporte) >= 0 ? p.deporte : 'Fútbol';
    const dias = entre(p.dias, 1, 3, 1), semanas = entre(p.semanas, 1, 8, 4), sube = p.sube !== 'no';
    const sesiones = [];
    for (let i = 0; i < dias; i++) {
      const s = (p.sesiones || [])[i] || {};
      const extra = EXTRAS.some(x => x[0] === s.extra) ? s.extra : '';
      if (!(s.recs || []).length && !extra) throw new Error('Al día ' + 'ABC'[i] + ' le falta un recorrido (o un bloque de carrera).');
      sesiones.push({ recs: (s.recs || []).slice(0, 8), extra, min: entre(s.extraMin, 5, 60, 15), nombre: corto(s.nombre, 60) });
    }
    const L = bases(OJO);
    for (let w = 1; w <= semanas; w++) {
      const ciclo = (w - 1) % 4, bloque = Math.floor((w - 1) / 4);
      const mas = sube ? [0, 5, 10, 0][ciclo] + bloque * 5 : 0, menos = sube && ciclo === 3;
      const armados = sesiones.map((s, i) => {
        const recs = s.recs.map(r => dibujo(r, mas, menos));
        const campo = recs.reduce((a, r) => a + r.min, 0), extraMin = s.extra ? s.min : 0, total = 10 + campo + extraMin + 5;
        const metros = recs.reduce((a, r) => a + r.metros, 0), giros = recs.reduce((a, r) => a + r.giros, 0);
        const out = [linea('DIA', 'ABC'[i], total + "'", s.nombre || (recs.length ? 'Cancha' : 'Carrera')), linea('EC', "10'", '5 min de trote suave y 5 min subiendo el ritmo, con 3 carreras progresivas')];
        if (recs.length) out.push(linea('PR', campo + "'", 'Cancha (dibujos abajo): ' + metros + ' m' + (giros ? ' · ' + giros + ' cambios de dirección' : '')));
        if (extraMin) out.push(linea('PR', extraMin + "'", textoExtra(s.extra, extraMin)));
        recs.forEach(r => out.push(lineaRec(r)));
        out.push(linea('AF', "5'", 'Trote muy suave o caminando'));
        return { lineas: out, total };
      });
      const rotulo = w === 1 ? 'arrancamos y aprendemos los recorridos' : !sube ? 'repetimos y afinamos la técnica' : ciclo === 3 ? 'aflojamos para asimilar' : ciclo === 0 ? 'bloque nuevo, un poco más rápido' : 'sumamos velocidad';
      L.push('', linea('# SEMANA ' + w, horas(armados.reduce((a, d) => a + d.total, 0)), rotulo));
      armados.forEach(d => L.push(...d.lineas));
    }
    const nombre = [corto(p.nombre, 80) || deporte + ' · armado a medida', semanas + (semanas === 1 ? ' semana' : ' semanas'), dias + (dias === 1 ? ' día' : ' días') + ' por semana'].join(' · ');
    const diseno = [{ tema: 'Armado por el profe', texto: 'Los recorridos, las distancias, los ángulos y las repeticiones son los que se eligieron.' + (sube ? ' La velocidad de «acelerar» y «con pelota» sube 5 puntos en la semana 2 y 10 en la 3; en la 4 vuelve a la inicial, con una repetición menos.' : ' Todas las semanas son iguales.'), base: [] }];
    return { txt: L.join('\n'), titulo: nombre, opciones: { deporte, dias, semanas }, profe: null, diseno };
  }

  const exportar = { armar, listar, normalizar, titulo, DEPORTES, NIVELES, FOCOS, DIAS, SEMANAS, TIPOS, GIROS, FORMAS, EXTRAS, MAX_TRAMOS, nuevoRec, sumarTramo, espejar, dibujo, armarPropio };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoCampo = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
