// PulsoMOVE · Biblioteca de planes outdoor: categorías, piezas y algoritmo (Emanuel, 08/12/2026).
//
// En vez de guardar planes enteros, se guardan PIEZAS etiquetadas (sesiones con varias versiones cada una) y un algoritmo que arma el plan según las
// variables elegidas: deporte, fase, nivel, objetivo, intensidad, desnivel, días, semanas y, si hace falta, una condición (lesión) con su etapa.
// No usa IA ni red: sale al instante y siempre da el mismo resultado para las mismas variables (cambiando `seed` salen otras versiones).
// Solo deportes cíclicos al aire libre y en pileta (correr, trail, bici, natación, caminata). Gimnasio y fuerza NO van acá: ya tienen su app.
//
// La estructura de cada sesión es siempre la misma del generador: entrada en calor (EC) · parte principal (PR) · vuelta a la calma (AF).
// Lo del profe no va adentro del plan del socio (sin zonas, porcentajes, nombres de planificación ni citas). La evidencia en la que se apoya cada
// condición vive en entrenamiento_condiciones.js y se le muestra al profe, nunca al socio.
(function (raiz) {
  const CND = (typeof require === 'function' && typeof module !== 'undefined' && module.exports) ? require('./entrenamiento_condiciones.js') : raiz.PulsoCondiciones;
  const CONDICIONES = CND.CONDICIONES;

  // ---------- Categorías ----------
  const FUTBOL = 'Fútbol / Rugby';   // la carrera de los deportes de cancha, sin pelota ni contacto: aceleraciones, cambios de dirección y pasadas
  const DEPORTES = ['Running', 'Trail Running', 'Ciclismo de Ruta', 'Ciclismo MTB', 'Natación', 'Caminata / Trekking', FUTBOL, 'En casa'];
  const FASES = [['base', 'Preparación general · base'], ['construccion', 'Preparación específica'], ['puesta_a_punto', 'Puesta a punto (tapering)'], ['transicion', 'Transición · descanso activo']];
  const NIVELES = ['Principiante', 'Intermedio', 'Avanzado'];
  const OBJETIVOS = [['salud', 'Salud y constancia'], ['base', 'Base aeróbica'], ['rendimiento', 'Mejorar el rendimiento'], ['competencia', 'Prepararse para una prueba']];
  const INTENSIDADES = [['suave', 'Suave'], ['mixta', 'Mixta'], ['exigente', 'Con calidad']];
  const DESNIVELES = [['plano', 'Plano'], ['ondulado', 'Ondulado'], ['montana', 'Montaña']];
  const DESNIVEL_DEFECTO = { 'Running': 'plano', 'Trail Running': 'ondulado', 'Ciclismo de Ruta': 'plano', 'Ciclismo MTB': 'ondulado', 'Natación': 'plano', 'Caminata / Trekking': 'plano', [FUTBOL]: 'plano', 'En casa': 'plano' };
  const INTENSIDAD_DE_OBJETIVO = { salud: 'mixta', base: 'mixta', rendimiento: 'mixta', competencia: 'exigente' };
  const PASOS = 'Día de pasos';   // un día que no se mide en kilómetros ni en series sino en cantidad de pasos del día (la persona los cuenta con su celular o reloj)
  const AGENDA_OPCIONES = DEPORTES.filter(d => d !== FUTBOL).concat([PASOS]);   // el día a día se arma con actividades de resistencia
  const corre = d => d === 'Running' || d === 'Trail Running' || d === FUTBOL;
  const ORDEN = { suave: 0, media: 1, alta: 2 };
  const nombreDe = (lista, id) => (lista.find(x => x[0] === id) || [])[1] || id;
  const ETIQUETAS = {   // lo que una sesión puede tener, y que una condición puede pedir que se evite
    impacto: 'golpe contra el suelo (trote)', bajada: 'bajadas', subida: 'subidas', 'cadencia-baja': 'marcha pesada con pedaleo lento', braza: 'patada de pecho',
    intervalos: 'series o intervalos fuertes', sprint: 'pasadas a máxima velocidad', tecnico: 'terreno técnico o irregular', cadencia: 'trabajo de pasos o pedaleo rápido',
    aceleracion: 'aceleraciones progresivas', cambios: 'cambios de dirección y frenadas', 'marcha-variada': 'caminata hacia atrás y de costado',
  };

  // ---------- Tiempos: minutos totales de cada sesión en la primera semana, con entrada en calor y vuelta a la calma [Principiante, Intermedio, Avanzado] ----------
  const TIEMPOS = {
    'Running': { suave: [30, 40, 50], calidad: [35, 50, 60], larga: [45, 70, 100], tecnica: [30, 40, 45], recup: [25, 30, 35] },
    'Ciclismo de Ruta': { suave: [45, 60, 80], calidad: [50, 70, 90], larga: [75, 120, 180], tecnica: [40, 55, 70], recup: [35, 45, 60] },
    'Ciclismo MTB': { suave: [40, 60, 75], calidad: [45, 65, 85], larga: [70, 110, 160], tecnica: [40, 55, 65], recup: [30, 40, 50] },
    'Natación': { suave: [25, 35, 45], calidad: [30, 40, 50], larga: [35, 50, 65], tecnica: [25, 35, 40], recup: [20, 25, 30] },
    'Caminata / Trekking': { suave: [35, 50, 65], calidad: [40, 55, 70], larga: [60, 90, 150], tecnica: [30, 40, 50], recup: [25, 30, 40] },
    'Día de pasos': { suave: [30, 40, 50], calidad: [30, 40, 50], larga: [45, 60, 75], tecnica: [30, 40, 50], recup: [25, 30, 35] },
  };
  TIEMPOS[FUTBOL] = TIEMPOS.Running;
  TIEMPOS['En casa'] = { suave: [25, 35, 45], calidad: [30, 40, 50], larga: [40, 60, 75], tecnica: [25, 35, 40], recup: [20, 25, 30] };
  TIEMPOS['Trail Running'] = {};
  Object.keys(TIEMPOS.Running).forEach(r => { TIEMPOS['Trail Running'][r] = TIEMPOS.Running[r].map(x => Math.round(x * 1.1)); });

  // Entrada en calor y vuelta a la calma de cada deporte: [minutos, texto]
  const BASE_DEP = {
    'Running': { ec: [8, 'caminata y trote muy suave'], af: [5, 'caminando y estirar suave'], ecTxt: ["8' de caminata y trote muy suave", 'movilidad de tobillos, rodillas y cadera'], afTxt: ["5' caminando", 'estirar suave lo que se trabajó'],
      alt: 'si hoy el cuerpo no da, hacé la mitad del tiempo, caminando o trotando muy suave' },
    'Ciclismo de Ruta': { ec: [10, 'pedaleo muy suave, subiendo de a poco'], af: [5, 'pedaleo muy suave y estirar'], ecTxt: ["10' de pedaleo muy suave", 'subí la cadencia de a poco'], afTxt: ["5' de pedaleo muy suave", 'estirar suave piernas y espalda'],
      alt: 'si hoy el cuerpo no da, hacé la mitad del tiempo pedaleando muy suave' },
    'Natación': { ec: [8, 'nado suave alternando estilos'], af: [5, 'nado muy suave y estirar'], ecTxt: ["8' de nado suave alternando estilos", 'movilidad de hombros'], afTxt: ["5' de nado muy suave", 'estirar hombros y espalda'],
      alt: 'si hoy el cuerpo no da, hacé la mitad del tiempo nadando muy suave' },
    'Caminata / Trekking': { ec: [5, 'caminata lenta y movilidad'], af: [5, 'caminata lenta y estirar'], ecTxt: ["5' de caminata lenta", 'movilidad de tobillos y cadera'], afTxt: ["5' de caminata lenta", 'estirar suave lo que se trabajó'],
      alt: 'si hoy no llegás con el tiempo, dividilo en dos caminatas cortas durante el día' },
  };
  BASE_DEP['Día de pasos'] = Object.assign({}, BASE_DEP['Caminata / Trekking'], { alt: 'si hoy no llegás a la meta, sumá lo que falte con caminatas cortas de 10 minutos durante el día' });
  BASE_DEP[FUTBOL] = { ec: [10, 'caminata, trote muy suave y movilidad'], af: [5, 'caminando y estirar suave'], ecTxt: ["10' de caminata y trote muy suave", 'movilidad de tobillos, rodillas y cadera'], afTxt: ["5' caminando", 'estirar suave lo que se trabajó'],
    alt: BASE_DEP.Running.alt };
  BASE_DEP['En casa'] = { ec: [5, 'caminata lenta por la casa y movilidad'], af: [5, 'caminata lenta y estirar suave'], ecTxt: ["5' de caminata lenta por la casa", 'movilidad de tobillos, rodillas y cadera'], afTxt: ["5' de caminata lenta", 'estirar suave lo que se trabajó'],
    alt: 'si hoy el cuerpo no da, hacé la mitad del tiempo, caminando despacio por la casa' };
  BASE_DEP['Trail Running'] = BASE_DEP.Running; BASE_DEP['Ciclismo MTB'] = BASE_DEP['Ciclismo de Ruta'];

  // ---------- Piezas: las sesiones, con sus versiones ----------
  // Cada pieza: dep (deportes), rol (suave, calidad, larga, tecnica, recup), id, nombre, tags, nivelMin (0 P, 1 I, 2 A), fases, desn (desniveles donde sirve),
  // intens (suave, media, alta) y gen(minutosDeLaParteprincipal, contexto) → [[minutos, texto], ...] con los minutos sumando exactamente la parte principal.
  const V = [];
  const TODAS_FASES = ['base', 'construccion', 'puesta_a_punto', 'transicion'];
  const def = (deps, rol, id, nombre, o, gen) => V.push(Object.assign({ deps, rol, id, nombre, tags: [], nivelMin: 0, fases: TODAS_FASES, desn: ['plano', 'ondulado', 'montana'], intens: 'suave' }, o, { gen }));
// Cómo se cuenta el esfuerzo. Siempre se dice con la prueba del habla (hablar de corrido, entrecortado, palabras sueltas); a pedido se suma el esfuerzo
  // percibido de 0 a 10 (escala de Borg) y las pulsaciones (porcentaje del pulso máximo: la persona lo sabe, o se estima por la edad).
  // Las cuatro zonas coinciden con las zonas 2 a 5 de los relojes (60-70, 70-80, 80-90 y 90-100% del pulso máximo).
  const ESFUERZOS = {
    suave: { nombre: 'suave', habla: 'podés hablar de corrido', rpe: '2 a 3', fc: [60, 70] },
    sostenido: { nombre: 'sostenido', habla: 'hablás entrecortado, en frases cortas', rpe: '5 a 6', fc: [70, 80] },
    fuerte: { nombre: 'fuerte', habla: 'solo podés decir palabras sueltas', rpe: '7 a 8', fc: [80, 90] },
    maximo: { nombre: 'muy fuerte', habla: 'no podés hablar', rpe: '9 a 10', fc: [90, 100] },
  };
  const ESF = { medida: 'habla', fcMax: 0 };   // lo fija armar() mientras arma un plan
  // lo que se suma al habla según la medida elegida: «esfuerzo 5 a 6 de 10 · de 126 a 144 pulsaciones»
  const extrasEsfuerzo = n => {
    const e = ESFUERZOS[n], x = [];
    if (ESF.medida !== 'habla') x.push(`esfuerzo ${e.rpe} de 10`);
    if (ESF.medida === 'fc') x.push(ESF.fcMax ? `de ${Math.round(ESF.fcMax * e.fc[0] / 100)} a ${Math.round(ESF.fcMax * e.fc[1] / 100)} pulsaciones` : `entre el ${e.fc[0]} y el ${e.fc[1]}% de tu pulso máximo`);
    return x;
  };
  const esfuerzo = n => [ESFUERZOS[n].habla].concat(extrasEsfuerzo(n)).join(' · ');
  const HABLA = { toString: () => 'que puedas hablar de corrido' + (extrasEsfuerzo('suave').length ? ' (' + extrasEsfuerzo('suave').join(' · ') + ')' : '') };
  const FRASES = { toString: () => esfuerzo('sostenido') };
  const DURO = { toString: () => esfuerzo('fuerte') };
  const T = (m, t) => [[m, t]];
  // «n veces: a' de A y b' de B», con lo que sobra al principio como entrada en ritmo; si la sesión es muy corta para repetir, queda continua
  function reps(m, a, b, ta, tb, entrada) {
    let n = Math.floor(m / (a + b));
    if (n < 2) return [[m, entrada || 'suave y parejo, entrando de a poco en ritmo']];
    let sobra = m - n * (a + b);
    if (sobra > 0 && sobra < 3) {   // un sobrante de 1 o 2 minutos no es una parte: se junta con una repetición, o la sesión queda continua
      if (n <= 2) return [[m, entrada || 'suave y parejo, entrando de a poco en ritmo']];
      n--; sobra += a + b;
    }
    const L = [];
    if (sobra > 0) L.push([sobra, entrada || 'suave, entrando de a poco en ritmo']);
    L.push([n * (a + b), `${n} veces: ${a}' ${ta} y ${b}' ${tb}`]);
    return L;
  }
  // Series por distancia, como en la planilla del club: «n veces: 1000 metros duros, con 1' de pausa caminando». tiempo = lo que tarda cada repetición;
  // tope = cuántas repeticiones como máximo (lo que sobra se corre suave antes de empezar)
  function repsDist(m, tiempo, pausa, tope, texto, entrada) {
    let n = Math.floor(m / (tiempo + pausa));
    if (n < 2) return [[m, entrada || 'suave y parejo, entrando de a poco en ritmo']];
    n = Math.min(n, tope);
    if (m - n * (tiempo + pausa) > 0 && m - n * (tiempo + pausa) < 3 && n > 2) n--;
    const sobra = m - n * (tiempo + pausa), L = [];
    if (sobra > 0) L.push([sobra, entrada || 'trote suave, entrando de a poco en ritmo']);
    L.push([n * (tiempo + pausa), `${n} veces: ${texto}, con ${pausa}' de pausa caminando`]);
    return L;
  }
  // Repeticiones de duración fija (el texto cuenta cómo se reparten adentro): «n veces: …». Lo que sobra al principio se pedalea suave.
  function ciclos(m, ciclo, tope, texto, entrada) {
    let n = Math.min(tope, Math.floor(m / ciclo));
    if (n < 2) return [[m, entrada || 'pedaleo suave y parejo, entrando de a poco en ritmo']];
    let sobra = m - n * ciclo;
    if (sobra > 0 && sobra < 3) { if (n <= 2) return [[m, entrada || 'pedaleo suave y parejo, entrando de a poco en ritmo']]; n--; sobra += ciclo; }   // un sobrante de 1 o 2 minutos no es una parte
    const L = [];
    if (sobra > 0) L.push([sobra, entrada || 'pedaleo suave, entrando de a poco en ritmo']);
    L.push([n * ciclo, `${n} veces: ${texto}`]);
    return L;
  }
  // Un bloque de duración fija al final de la parte principal (con calentamiento suave antes); si la sesión es muy corta, queda continua
  const bloque = (m, fijo, texto, entrada, corto) => (m >= fijo + 8 ? [[m - fijo, entrada || 'pedaleo suave, subiendo de a poco el ritmo'], [fijo, texto]] : T(m, corto || 'pedaleo cómodo y parejo'));
  const tercios = m => { const a = Math.round(m / 3), b = Math.round(m / 3); return [a, b, m - a - b]; };
  const RUN = ['Running', 'Trail Running'], TRAIL = ['Trail Running'], RUTA_MTB = ['Ciclismo de Ruta', 'Ciclismo MTB'], MTB = ['Ciclismo MTB'], NAT = ['Natación'], CAM = ['Caminata / Trekking'];

  // Trote y caminata alternados: se sube de a un escalón [minutos de trote, minutos de caminata]
  const ESCALERA = [[1, 3], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [8, 2], [10, 2]];

  // Correr
  def(RUN, 'suave', 'run-suave', 'Rodaje suave continuo', { tags: ['impacto'] }, m => T(m, `trote suave y parejo, ${HABLA}`));
  def(RUN, 'suave', 'run-suave-cad', 'Rodaje suave con pasos cortos', { tags: ['impacto', 'cadencia'] }, m => m >= 20 ? [[m - 8, `trote suave y parejo, ${HABLA}`], [8, 'pasos más cortos y rápidos, livianos, sin acelerar el ritmo']] : T(m, `trote suave y parejo, ${HABLA}`));
  def(RUN, 'suave', 'run-suave-blando', 'Rodaje suave por terreno blando', { tags: ['impacto'] }, m => T(m, 'trote suave por tierra o pasto, eligiendo lo más blando del recorrido'));
  def(RUN, 'suave', 'run-caminata-trote', 'Caminata y trote alternados', { tags: ['impacto'], especial: true }, (m, c) => {
    const [t, cm] = ESCALERA[c.esc || 0], L = [];
    let n = Math.max(1, Math.floor(m / (t + cm))), sobra = m - n * (t + cm);
    if (c.maxTrote && n * t > c.maxTrote) {   // sesión larga con poco trote: los tramos de trote los fija el plan y el resto del tiempo se camina
      n = Math.max(1, Math.floor(c.maxTrote / t));
      const caminar = m - n * (t + cm);
      return [[n * (t + cm), `${n} veces: ${t}' de trote muy suave y ${cm}' de caminata a paso firme`]].concat(caminar > 0 ? [[caminar, 'caminata a paso firme y pareja, esfuerzo 4 de 10, con una pausa corta cada 15 minutos para mover tobillos y cadera']] : []);
    }
    if (sobra > 0 && sobra < 3) {
      if (n === 1) return [[m, `${t}' de trote muy suave y el resto caminando a paso firme`]];
      n--; sobra += t + cm;
    }
    if (sobra > 0) L.push([sobra, 'caminata a paso firme para que el cuerpo entre en calor']);
    L.push([n * (t + cm), `${n} veces: ${t}' de trote muy suave y ${cm}' de caminata a paso firme`]);
    return L;
  });
  def(RUN, 'calidad', 'run-fartlek', 'Fartlek (juego de ritmos)', { nivelMin: 1, intens: 'media', tags: ['impacto', 'intervalos'], fases: ['base', 'construccion'] }, (m, c) => reps(m, c.k >= 2 ? 3 : 2, 2, `algo más rápido (${FRASES})`, 'trote suave'));
  def(RUN, 'calidad', 'run-series', 'Series cortas', { nivelMin: 1, intens: 'alta', tags: ['impacto', 'intervalos'], fases: ['construccion', 'puesta_a_punto'] }, (m, c) => reps(m, c.k >= 2 ? 2 : 1, 2, `rápido (${DURO})`, 'trote muy suave o caminata'));
  def(RUN, 'calidad', 'run-sostenido', 'Trote a ritmo sostenido', { nivelMin: 1, intens: 'media', tags: ['impacto'], fases: ['base', 'construccion', 'puesta_a_punto'] }, m => {
    if (m < 20) return T(m, `trote a ritmo sostenido (${FRASES})`);
    const medio = Math.min(25, m - 10), sobra = m - medio, ini = Math.ceil(sobra / 2), fin = sobra - ini, L = [[ini, 'trote suave para entrar en ritmo'], [medio, `a ritmo sostenido (${FRASES})`]];
    if (fin > 0) L.push([fin, 'trote suave para terminar']);
    return L;
  });
  def(RUN, 'calidad', 'run-progresivo', 'Trote progresivo', { nivelMin: 1, intens: 'media', tags: ['impacto'], fases: ['base', 'construccion'] }, m => { if (m < 9) return T(m, 'trote suave y parejo'); const [a, b, c] = tercios(m); return [[a, 'trote suave'], [b, `un poco más rápido (${FRASES})`], [c, 'ritmo sostenido, sin llegar a ahogarte']]; });
  def(RUN, 'calidad', 'run-cuestas', 'Cuestas', { nivelMin: 1, intens: 'alta', tags: ['impacto', 'subida', 'bajada', 'intervalos'], desn: ['ondulado', 'montana'], fases: ['base', 'construccion'] }, m => reps(m, 1, 2, `subiendo fuerte (${DURO})`, 'bajando trotando muy suave'));
  // Tipos de sesión tomados de la planificación de running del club (la planilla de 22 microciclos con las dosis A, B y C), pasados a piezas:
  // se quitó lo que es propio del club (circuitos con nombre, el circuito de fuerza) y la dosis pasa a depender del nivel (el nivel intermedio
  // trabaja como la dosis A y el avanzado como la C: más repeticiones y pausa más corta). Las distancias de la planilla se expresan en tiempo.
  const CLUB = { origen: 'club' };
  def(RUN, 'calidad', 'run-escaleras', 'Fraccionado en escaleras y cuestas', Object.assign({ nivelMin: 1, intens: 'media', tags: ['impacto', 'subida', 'bajada', 'intervalos'], desn: ['ondulado', 'montana'], fases: ['base', 'construccion'] }, CLUB),
    (m, c) => repsDist(m, 3, 2, c.k >= 2 ? 6 : 4, 'subir una cuesta de unos 300 metros o una escalera de unos 25 escalones (la que tengas cerca) a esfuerzo moderado, y bajar suave'));
  def(RUN, 'calidad', 'run-alternando', 'Fraccionado alternando sentido', Object.assign({ nivelMin: 1, intens: 'media', tags: ['impacto', 'intervalos'], fases: ['base', 'construccion'] }, CLUB),
    (m, c) => repsDist(m, 4, c.k >= 2 ? 1 : 2, c.k >= 2 ? 8 : 4, `un circuito de unos 800 metros algo duro (${FRASES}), cambiando el sentido en cada vuelta`));
  def(RUN, 'calidad', 'run-prog-500', 'Fraccionado en progresivo', Object.assign({ nivelMin: 1, intens: 'media', tags: ['impacto', 'intervalos'], fases: ['base', 'construccion'] }, CLUB),
    (m, c) => repsDist(m, 2, c.k >= 2 ? 1 : 2, c.k >= 2 ? 10 : 8, '500 metros en progresivo: empezás suave y terminás fuerte'));
  def(RUN, 'calidad', 'run-1000', 'Fraccionado en 1000 metros', Object.assign({ nivelMin: 1, intens: 'alta', tags: ['impacto', 'intervalos'], fases: ['construccion', 'puesta_a_punto'] }, CLUB),
    (m, c) => repsDist(m, 5, c.k >= 2 ? 1 : 2, c.k >= 2 ? 6 : 4, `1000 metros duros (${DURO})`));
  def(RUN, 'calidad', 'run-piramide', 'Fraccionado con distancias variadas', Object.assign({ nivelMin: 1, intens: 'alta', tags: ['impacto', 'intervalos'], fases: ['construccion', 'puesta_a_punto'] }, CLUB),
    (m, c) => m >= 35 ? [[m - 31, 'trote suave para entrar en ritmo'], [31, 'tramos de 400, 500, 600 y 800 metros, de a dos, a ritmo duro, con ' + (c.k >= 2 ? '1 minuto' : '2 minutos') + ' de pausa caminando entre cada uno']]
      : repsDist(m, 3, c.k >= 2 ? 1 : 2, 4, 'tramo de unos 600 metros a ritmo duro'));
  def(RUN, 'calidad', 'run-variable', 'Continuo variable (cambios de ritmo)', Object.assign({ nivelMin: 1, intens: 'media', tags: ['impacto', 'intervalos'], fases: ['base', 'construccion', 'puesta_a_punto'] }, CLUB),
    m => reps(m, 4, 2, `más rápido (${FRASES})`, 'trote suave'));
  def(RUN, 'calidad', 'run-circuito', 'Fraccionado en circuito', Object.assign({ nivelMin: 1, intens: 'media', tags: ['impacto', 'intervalos'], fases: ['construccion', 'puesta_a_punto'] }, CLUB),
    (m, c) => reps(m, c.k >= 2 ? 18 : 15, 3, `dando vueltas a un circuito a ritmo sostenido (${FRASES})`, 'trote suave'));
  def(RUN, 'calidad', 'run-test2k', 'Test de 2 kilómetros', Object.assign({ nivelMin: 1, intens: 'alta', tags: ['impacto', 'intervalos', 'sprint'], fases: ['construccion'] }, CLUB),
    m => {
      if (m < 20) return T(m, 'trote suave y parejo');
      const antes = Math.min(m - 12, 18), despues = m - 12 - antes;
      const L = [[despues > 0 && despues < 3 ? antes + despues : antes, 'trote suave y 3 pasadas cortas de 20 segundos para soltar'], [12, '2 kilómetros al mejor ritmo posible, parejo desde el primer metro (anotá el tiempo) y el resto caminando']];
      if (despues >= 3) L.push([despues, 'trote muy suave para terminar']);
      return L;
    });
  def(RUN, 'larga', 'run-fondo', 'Fondo continuo', { tags: ['impacto'] }, m => T(m, 'trote suave y parejo; si hace falta, caminás 1 minuto cada 20 y seguís'));
  def(RUN, 'larga', 'run-fondo-pausas', 'Fondo con pausas caminando', { tags: ['impacto'] }, m => T(m, 'trote suave; cada 15 minutos caminás 1 minuto y seguís, para llegar entero al final'));
  def(RUN, 'larga', 'run-fondo-prog', 'Fondo progresivo', { nivelMin: 1, intens: 'media', tags: ['impacto'] }, m => m >= 30 ? [[m - 10, 'trote suave y parejo'], [10, `últimos 10 minutos un poco más rápido (${FRASES})`]] : T(m, 'trote suave y parejo'));
  def(TRAIL, 'larga', 'trail-fondo', 'Fondo con desnivel', { nivelMin: 1, intens: 'media', tags: ['impacto', 'subida', 'bajada'], desn: ['ondulado', 'montana'] }, m => T(m, 'trote suave por senda con subidas y bajadas: las subidas empinadas se caminan a paso firme y las bajadas se hacen con pasos cortos y controlados'));
  def(RUN, 'tecnica', 'run-cadencia', 'Cadencia y postura', { tags: ['impacto', 'cadencia'] }, m => reps(m, 1, 2, 'pasos cortos y rápidos, livianos, con el cuerpo erguido', 'trote suave como te salga'));
  def(RUN, 'tecnica', 'run-pasadas', 'Técnica y pasadas', { nivelMin: 1, intens: 'media', tags: ['impacto', 'intervalos', 'sprint'] }, m => m >= 15 ? [[m - 6, 'trote suave y parejo'], [6, '6 veces: 15 segundos de pasada rápida y relajada y 45 segundos caminando']] : T(m, 'trote suave y parejo'));
  def(TRAIL, 'tecnica', 'trail-bajada', 'Técnica de bajada', { nivelMin: 1, intens: 'media', tags: ['impacto', 'bajada', 'tecnico'], desn: ['ondulado', 'montana'] }, m => T(m, 'trote suave por terreno irregular y, en las bajadas, pasos cortos y livianos con la mirada unos metros adelante'));
  def(RUN, 'tecnica', 'run-postura', 'Postura y respiración', { tags: ['impacto', 'cadencia'] }, m => T(m, 'trote suave llevando la atención a la postura: hombros sueltos, torso erguido y respiración rítmica (3 pasos al inspirar y 2 al exhalar)'));
  def(RUN, 'tecnica', 'run-cuestas-suaves', 'Trote con cuestas cortas suaves', { tags: ['impacto', 'subida'], desn: ['ondulado', 'montana'], fases: ['base', 'construccion'] }, m => T(m, 'trote suave por un recorrido con subidas cortas: en las subidas, pasos cortos y el mismo esfuerzo, sin acelerar'));
  def(RUN, 'recup', 'run-recup', 'Trote de recuperación', { tags: ['impacto'] }, m => T(m, 'trote muy suave, más lento de lo que te sale; si querés caminar un tramo, caminás'));
  def(RUN, 'recup', 'run-recup-cam', 'Caminata de recuperación', {}, m => T(m, 'caminata suave y relajada, sin apuro'));
  def(RUN, 'recup', 'run-recup-mov', 'Caminata y movilidad', {}, m => T(m, 'caminata tranquila parando cada 10 minutos a mover tobillos, rodillas y cadera'));

  // Bici (ruta y MTB)
  def(RUTA_MTB, 'suave', 'bici-rodaje', 'Rodaje suave', {}, m => T(m, `pedaleo cómodo y parejo, ${HABLA}`));
  def(RUTA_MTB, 'suave', 'bici-liviano', 'Rodaje con pedaleo liviano', { tags: ['cadencia'] }, m => T(m, 'pedaleo liviano con un piñón cómodo y las piernas girando rápidas, sin hacer fuerza'));
  def(RUTA_MTB, 'suave', 'bici-camino', 'Rodaje por camino tranquilo', {}, m => T(m, 'pedaleo cómodo por un camino con poco tránsito, disfrutando el recorrido'));
  def(MTB, 'suave', 'mtb-senda', 'Rodaje suave por senda', { tags: ['tecnico'] }, m => T(m, 'pedaleo cómodo por una senda sin dificultades técnicas'));
  // Cambios de ritmo en la bici: son las estructuras habituales del ciclismo (picos, pirámides, escaleras, series cortas, sprints, cadencia),
  // contadas con la prueba del habla en lugar de vatios o zonas, así sirven sin potenciómetro.
  def(RUTA_MTB, 'suave', 'bici-marchas-suave', 'Rodaje con cambios de marcha', { tags: ['cadencia-baja'] }, m => T(m, 'pedaleo cómodo cambiando de marcha cada 5 minutos: una más pesada, una más liviana, siempre con el mismo esfuerzo'));
  def(RUTA_MTB, 'calidad', 'bici-picos', 'Rodaje con picos cortos', { intens: 'media' }, m => ciclos(m, 5, 8, `30 segundos de pico más rápido (${FRASES}) y 4 minutos y medio de pedaleo suave`));
  def(RUTA_MTB, 'calidad', 'bici-fartlek', 'Fartlek en bici', { intens: 'media', fases: ['base', 'construccion', 'puesta_a_punto'] }, m => reps(m, 2, 3, `más rápido, a gusto (${FRASES})`, 'pedaleo suave'));
  def(RUTA_MTB, 'calidad', 'bici-piramide', 'Pirámide de esfuerzos', { nivelMin: 1, intens: 'media', fases: ['base', 'construccion', 'puesta_a_punto'] },
    m => bloque(m, 17, `1, 2, 3, 2 y 1 minutos a ritmo sostenido (${FRASES}), con 2 minutos de pedaleo suave entre cada uno`, null, `pedaleo cómodo con algunos tramos a ritmo sostenido (${FRASES})`));
  def(RUTA_MTB, 'calidad', 'bici-escalera-ritmo', 'Escalera de ritmo', { nivelMin: 1, intens: 'media', fases: ['base', 'construccion', 'puesta_a_punto'] },
    m => bloque(m, 23, `5, 4, 3, 2 y 1 minutos, cada uno un poco más fuerte que el anterior (de frases cortas a palabras sueltas), con 2 minutos de pedaleo suave entre cada uno`, null, `pedaleo cómodo con tramos cada vez más fuertes`));
  def(RUTA_MTB, 'calidad', 'bici-largos', 'Tramos largos a ritmo sostenido', { nivelMin: 1, intens: 'media' }, (m, c) => reps(m, c.k >= 2 ? 15 : 12, 4, `a ritmo sostenido (${FRASES})`, 'pedaleo suave'));
  def(RUTA_MTB, 'calidad', 'bici-treinta', 'Series de 30 segundos', { nivelMin: 1, intens: 'alta', tags: ['intervalos'], fases: ['construccion', 'puesta_a_punto'] }, m => {
    if (m < 12) return T(m, 'pedaleo cómodo y parejo');
    const bloques = Math.max(1, Math.min(3, Math.floor((m + 4) / 12))), usado = bloques * 8 + (bloques - 1) * 4, L = [];
    if (m - usado > 0) L.push([m - usado, 'pedaleo suave, subiendo de a poco el ritmo']);
    L.push([usado, `${bloques} ${bloques === 1 ? 'bloque' : 'bloques'} de 8 repeticiones: 30 segundos fuerte (${DURO}) y 30 segundos suave` + (bloques > 1 ? ', con 4 minutos de pedaleo suave entre bloques' : '')]);
    return L;
  });
  def(RUTA_MTB, 'calidad', 'bici-sprints', 'Sprints cortos', { nivelMin: 1, intens: 'alta', tags: ['intervalos', 'sprint'], fases: ['construccion', 'puesta_a_punto'] }, m => ciclos(m, 3, 8, '10 segundos de sprint, lo más fuerte que puedas, y casi 3 minutos de pedaleo muy suave para recuperarte del todo'));
  def(RUTA_MTB, 'calidad', 'bici-alternado', 'Alternando ritmo sostenido y más fuerte', { nivelMin: 2, intens: 'alta', tags: ['intervalos'], fases: ['construccion', 'puesta_a_punto'] },
    m => ciclos(m, 4, 6, `3 minutos a ritmo sostenido (${FRASES}) y 1 minuto bastante más fuerte (${DURO}), sin parar`));
  def(RUTA_MTB, 'tecnica', 'bici-cadencia-escalera', 'Escalera de cadencia', { tags: ['cadencia'] }, m => bloque(m, 12, '4 veces: 3 minutos subiendo la cadencia cada minuto (cómoda, rápida, muy rápida) con el mismo esfuerzo y sin rebotar en el asiento', null, 'pedaleo cómodo, subiendo la cadencia de a poco cada 5 minutos'));
  def(RUTA_MTB, 'larga', 'bici-larga-picos', 'Salida larga con picos', { intens: 'media' }, m => ciclos(m, 15, 8, `14 minutos de pedaleo cómodo y 1 minuto más rápido (${FRASES})`, 'pedaleo cómodo y parejo'));
  def(MTB, 'calidad', 'mtb-tramos-rapidos', 'Senda con tramos rápidos', { nivelMin: 1, intens: 'media', tags: ['tecnico'], fases: ['base', 'construccion', 'puesta_a_punto'] }, m => ciclos(m, 6, 6, `1 minuto rápido por un tramo de senda sin dificultad (${FRASES}) y 5 minutos de pedaleo cómodo`));
  def(RUTA_MTB, 'calidad', 'bici-cambios', 'Rodaje con cambios de ritmo suaves', { intens: 'media' }, m => reps(m, 2, 4, `un poco más de ritmo (${FRASES})`, 'pedaleo cómodo'));
  def(RUTA_MTB, 'calidad', 'bici-sostenido', 'Tramos a ritmo sostenido', { nivelMin: 1, intens: 'media' }, (m, c) => reps(m, c.k >= 2 ? 10 : 8, 4, `a ritmo sostenido (${FRASES})`, 'pedaleo suave'));
  def(RUTA_MTB, 'calidad', 'bici-intervalos', 'Intervalos fuertes', { nivelMin: 1, intens: 'alta', tags: ['intervalos'], fases: ['construccion', 'puesta_a_punto'] }, m => reps(m, 3, 3, `fuerte (${DURO})`, 'pedaleo suave'));
  def(RUTA_MTB, 'calidad', 'bici-subidas', 'Subidas sentado', { nivelMin: 1, intens: 'media', tags: ['subida', 'bajada'], desn: ['ondulado', 'montana'] }, m => reps(m, 4, 3, 'subiendo sentado a ritmo sostenido', 'bajando y recuperando'));
  def(RUTA_MTB, 'calidad', 'bici-fuerza', 'Marcha pesada con pedaleo lento', { nivelMin: 1, intens: 'media', tags: ['cadencia-baja'], fases: ['construccion', 'puesta_a_punto'] }, m => reps(m, 4, 3, 'con una marcha más pesada, pedaleando despacio y parejo', 'pedaleo suave'));
  def(RUTA_MTB, 'larga', 'bici-larga', 'Salida larga', {}, m => T(m, 'pedaleo cómodo y parejo, a un ritmo que puedas sostener de principio a fin'));
  def(RUTA_MTB, 'larga', 'bici-larga-tramos', 'Salida larga con tramos', { nivelMin: 1, intens: 'media' }, m => {
    if (m < 60) return T(m, 'pedaleo cómodo y parejo');
    const a = Math.round(m * 0.35), x = 36;
    return [[a, 'pedaleo cómodo'], [x, `3 veces: 8' a ritmo sostenido (${FRASES}) y 4' suaves`], [m - a - x, 'pedaleo cómodo hasta terminar']];
  });
  def(RUTA_MTB, 'larga', 'bici-larga-ondulada', 'Salida larga con subidas', { tags: ['subida', 'bajada'], desn: ['ondulado', 'montana'] }, m => T(m, 'pedaleo cómodo por un recorrido con subidas: las subidas, sentado y a ritmo cómodo'));
  def(MTB, 'larga', 'mtb-larga', 'Salida larga de senda', { nivelMin: 1, intens: 'media', tags: ['tecnico', 'subida', 'bajada'], desn: ['ondulado', 'montana'] }, m => T(m, 'pedaleo cómodo por senda; las subidas empinadas a ritmo cómodo y las bajadas con control'));
  def(RUTA_MTB, 'tecnica', 'bici-pedaleo', 'Pedaleo redondo y cadencia', { tags: ['cadencia'] }, m => reps(m, 1, 3, 'piernas muy rápidas y livianas, sin rebotar sobre el asiento', 'pedaleo cómodo'));
  def(RUTA_MTB, 'tecnica', 'bici-marchas', 'Pedaleo fluido y cambios de marcha', {}, m => T(m, 'pedaleo cómodo cambiando de marcha antes de cada subida o tramo, para que las piernas mantengan siempre el mismo ritmo'));
  def(RUTA_MTB, 'tecnica', 'bici-curvas', 'Pedaleo parejo y curvas', {}, m => T(m, 'pedaleo cómodo practicando trayectorias suaves en las curvas, mirada al frente y pedales nivelados'));
  def(MTB, 'tecnica', 'mtb-tecnica', 'Técnica de bajada y curvas', { nivelMin: 1, intens: 'media', tags: ['tecnico', 'bajada'] }, m => T(m, 'pedaleo suave hasta una bajada sin dificultad para practicar: mirada al frente, pedales nivelados, peso atrás y frenado suave, 5 o 6 repeticiones con recuperación'));
  def(RUTA_MTB, 'recup', 'bici-recup', 'Rodaje de recuperación', {}, m => T(m, 'pedaleo muy suave con un piñón liviano, sin mirar el ritmo'));
  def(RUTA_MTB, 'recup', 'bici-paseo', 'Paseo en bici', {}, m => T(m, 'paseo tranquilo en bici, a un ritmo con el que podrías charlar todo el tiempo'));
  def(RUTA_MTB, 'recup', 'bici-recup-llano', 'Rodaje de recuperación por camino llano', {}, m => T(m, 'pedaleo muy tranquilo por un camino llano, soltando piernas y espalda'));

  // Natación
  def(NAT, 'suave', 'nat-continuo', 'Nado continuo suave', {}, m => T(m, 'nado continuo y cómodo, respirando parejo; si necesitás parar, pausas de 20 segundos'));
  def(NAT, 'suave', 'nat-respiracion', 'Nado suave con respiración alternada', {}, m => T(m, 'nado cómodo respirando cada 3 brazadas, alternando el lado'));
  def(NAT, 'suave', 'nat-tramos-largos', 'Nado en tramos largos suaves', {}, m => T(m, 'nado cómodo en tramos largos, con 20 segundos de pausa entre cada uno'));
  def(NAT, 'suave', 'nat-espalda', 'Crol y espalda alternados', {}, m => T(m, 'nado suave alternando crol y espalda cada 4 minutos, respirando parejo'));
  def(NAT, 'calidad', 'nat-juego', 'Juego de ritmos en el agua', { intens: 'media' }, m => reps(m, 2, 2, `nado más rápido (${FRASES} al parar)`, 'nado suave'));
  def(NAT, 'calidad', 'nat-progresivo', 'Nado progresivo', { intens: 'media' }, m => { if (m < 9) return T(m, 'nado cómodo y parejo'); const [a, b, c] = tercios(m); return [[a, 'nado cómodo'], [b, `un poco más rápido (${FRASES} al parar)`], [c, 'nado a ritmo sostenido, sin llegar a ahogarte']]; });
  def(NAT, 'calidad', 'nat-ritmo', 'Series a ritmo sostenido', { intens: 'media' }, m => reps(m, 4, 1, `nado a ritmo sostenido (${FRASES} al parar)`, 'nado muy suave'));
  def(NAT, 'calidad', 'nat-cortas', 'Series cortas', { nivelMin: 1, intens: 'alta', tags: ['intervalos'] }, m => reps(m, 1, 1, `nado fuerte (${DURO})`, 'nado muy suave'));
  def(NAT, 'larga', 'nat-largo', 'Nado largo continuo', {}, m => T(m, 'nado continuo y cómodo, con ritmo parejo de principio a fin'));
  def(NAT, 'larga', 'nat-largo-estilos', 'Nado largo alternando estilos', { tags: ['braza'] }, m => T(m, 'nado cómodo cambiando de estilo cada 10 minutos (crol, espalda y pecho), con ritmo parejo'));
  def(NAT, 'larga', 'nat-largo-pausas', 'Nado largo con pausas cortas', {}, m => T(m, 'nado cómodo; cada 8 minutos una pausa de 20 segundos para respirar y seguir'));
  def(NAT, 'tecnica', 'nat-tecnica', 'Técnica de brazada y patada', {}, m => T(m, 'alternar 4 minutos de patada con tabla, 4 de brazada (con pull buoy si hay) y 4 de nado completo suave, hasta completar el tiempo'));
  def(NAT, 'tecnica', 'nat-bilateral', 'Técnica de respiración bilateral', {}, m => T(m, 'nado cómodo respirando cada 3 brazadas, alternando el lado, y atención a que la cabeza gire sin levantarse'));
  def(NAT, 'tecnica', 'nat-estilos', 'Nado combinando estilos', { tags: ['braza'] }, m => T(m, 'nado cómodo alternando crol, espalda y pecho, atendiendo a la técnica de cada uno'));
  def(NAT, 'recup', 'nat-recup', 'Nado de recuperación', {}, m => T(m, 'nado muy suave alternando crol y espalda'));
  def(NAT, 'recup', 'nat-recup-espalda', 'Espalda suave', {}, m => T(m, 'nado suave de espalda, soltando hombros y respiración'));
  def(NAT, 'recup', 'nat-recup-patada', 'Patada suave y brazada cómoda', {}, m => T(m, 'patada suave con tabla y brazada cómoda, sin apuro'));

  // Día de pasos: la meta es la cantidad de pasos de todo el día; adentro va una caminata de la duración de la sesión
  const DIA_PASOS = ['Día de pasos'];
  def(DIA_PASOS, 'suave', 'pasos-meta', 'Día de pasos', { origen: 'pasos' }, (m, c) => T(m, `meta del día: ${c.pasos} pasos en total, juntados como quieras (mirá el contador de pasos de tu celular o reloj); al menos ${m} minutos seguidos son de caminata a paso firme`));
  def(DIA_PASOS, 'suave', 'pasos-repartido', 'Día de pasos repartido', { origen: 'pasos' }, (m, c) => T(m, `meta del día: ${c.pasos} pasos en total (contador de pasos del celular o reloj); repartilos en caminatas cortas durante el día y sumá ${m} minutos de caminata a paso firme`));
  def(DIA_PASOS, 'suave', 'pasos-movilidad', 'Día de pasos y movilidad', { origen: 'pasos' }, (m, c) => T(m, `meta del día: ${c.pasos} pasos en total (contador de pasos del celular o reloj), con ${m} minutos de caminata cómoda y algunas pausas para mover cadera, hombros y espalda`));

  // Caminata y trekking
  def(CAM, 'suave', 'cam-firme', 'Caminata a paso firme', {}, m => T(m, 'caminata a paso firme: podés hablar, pero no cantar'));
  def(CAM, 'suave', 'cam-movilidad', 'Caminata y movilidad', {}, m => T(m, 'caminata cómoda, parando cada 10 minutos a mover cadera, hombros y espalda'));
  def(CAM, 'suave', 'cam-paisaje', 'Caminata por un lugar lindo', {}, m => T(m, 'caminata cómoda por un lugar que te guste, sin mirar el reloj'));
  def(CAM, 'calidad', 'cam-tramos', 'Caminata con tramos más rápidos', { intens: 'media' }, m => reps(m, 3, 2, `a paso rápido (${FRASES})`, 'a paso normal'));
  def(CAM, 'calidad', 'cam-subidas', 'Caminata en subidas', { intens: 'media', tags: ['subida', 'bajada'], desn: ['ondulado', 'montana'] }, m => reps(m, 3, 3, 'subiendo a paso firme', 'bajando tranquilo o en plano'));
  def(CAM, 'calidad', 'cam-intervalos', 'Caminata con intervalos', { nivelMin: 1, intens: 'media', tags: ['intervalos'] }, m => reps(m, 5, 2, `a paso muy rápido (${DURO})`, 'a paso suave'));
  def(CAM, 'larga', 'cam-larga', 'Salida larga caminando', {}, m => T(m, 'caminata cómoda y pareja, con una pausa corta si la necesitás'));
  def(CAM, 'larga', 'cam-larga-pausas', 'Salida larga con pausas', {}, m => T(m, 'caminata cómoda; cada 20 minutos una pausa de 2 minutos para estirar y recuperar'));
  def(CAM, 'larga', 'cam-larga-desnivel', 'Trekking con desnivel', { intens: 'media', tags: ['subida', 'bajada', 'tecnico'], desn: ['ondulado', 'montana'] }, m => T(m, 'caminata por sendero con subidas y bajadas: las subidas a ritmo cómodo y las bajadas con pasos cortos y controlados'));
  def(CAM, 'tecnica', 'cam-marcha', 'Marcha activa: braceo y zancada', {}, m => T(m, 'caminata a paso firme con el torso erguido, los brazos flexionados y pasos del largo que te resulte cómodo'));
  def(CAM, 'tecnica', 'cam-pisada', 'Caminata con foco en la pisada', {}, m => T(m, 'caminata a paso firme apoyando primero el talón y rodando el pie hasta la punta, con pasos parejos y sin saltitos'));
  def(CAM, 'tecnica', 'cam-pasos', 'Caminata contando pasos', { tags: ['cadencia'] }, m => T(m, 'caminata a paso firme; durante 1 minuto contá tus pasos y tratá de sostener ese ritmo parejo todo el tiempo'));
  def(CAM, 'recup', 'cam-recup', 'Caminata suave y estirar', {}, m => T(m, 'caminata suave y relajada, parando a estirar suave si el cuerpo lo pide'));
  def(CAM, 'recup', 'cam-recup-resp', 'Caminata y respiración', {}, m => T(m, 'caminata suave llevando el aire profundo hacia la panza, con los hombros sueltos'));
  def(CAM, 'recup', 'cam-recup-2', 'Caminata muy tranquila', {}, m => T(m, 'caminata muy tranquila, a un paso más lento que el habitual'));

  // Más sesiones de correr: aceleraciones dentro del rodaje, escalera de ritmo y fondo con cambios suaves
  def(RUN, 'suave', 'run-strides', 'Rodaje con aceleraciones suaves', { nivelMin: 1, intens: 'media', tags: ['impacto', 'aceleracion'] },
    m => ciclos(m, 8, 6, 'trote suave y parejo y, al final, una aceleración progresiva de unos 20 segundos (sin llegar al máximo) y trote muy suave para recuperar', 'trote suave, entrando de a poco en ritmo'));
  def(RUN, 'calidad', 'run-escalera-ritmo', 'Escalera de ritmo', { nivelMin: 1, intens: 'media', tags: ['impacto', 'intervalos'], fases: ['base', 'construccion', 'puesta_a_punto'] },
    m => (m >= 31 ? [[m - 23, 'trote suave para entrar en ritmo'], [23, `5, 4, 3, 2 y 1 minutos, cada uno un poco más fuerte que el anterior (de frases cortas a palabras sueltas), con 2 minutos de trote muy suave entre cada uno`]] : reps(m, 3, 2, `algo más rápido (${FRASES})`, 'trote suave')));
  def(RUN, 'larga', 'run-fondo-cambios', 'Fondo con cambios de ritmo suaves', { nivelMin: 1, intens: 'media', tags: ['impacto'] },
    m => reps(m, 9, 1, 'trote suave y parejo', `1 minuto algo más rápido (${FRASES})`, 'trote suave y parejo, entrando de a poco en ritmo'));
  def(CAM, 'calidad', 'cam-progresiva', 'Caminata progresiva', { intens: 'media' },
    m => { if (m < 9) return T(m, 'caminata a paso firme y parejo'); const [a, b, c] = tercios(m); return [[a, 'caminata a paso cómodo'], [b, `a paso rápido (${FRASES})`], [c, 'a paso cómodo para terminar']]; });

  // Caminata variada: tramos hacia atrás y de costado, en un lugar parejo y sin obstáculos y siempre a paso lento (marcha, no ejercicio de fuerza)
  def(CAM, 'tecnica', 'cam-atras', 'Caminata con tramos hacia atrás', { tags: ['marcha-variada'] },
    m => reps(m, 4, 1, 'caminata a paso cómodo hacia adelante', 'caminata lenta hacia atrás, en un lugar parejo y sin obstáculos, mirando por encima del hombro', 'caminata a paso cómodo, entrando de a poco en ritmo'));
  def(CAM, 'tecnica', 'cam-lateral', 'Caminata con pasos laterales', { tags: ['marcha-variada'] },
    m => reps(m, 5, 2, 'caminata a paso cómodo', 'pasos laterales a paso lento, un lado y después el otro, en un lugar parejo', 'caminata a paso cómodo, entrando de a poco en ritmo'));
  def(CAM, 'tecnica', 'cam-multidireccion', 'Caminata en varias direcciones', { tags: ['marcha-variada'] },
    m => ciclos(m, 6, 8, '3 minutos hacia adelante, 1 hacia atrás, 1 de costado hacia la derecha y 1 hacia la izquierda, todo a paso lento y en un lugar parejo', 'caminata cómoda, entrando de a poco en ritmo'));

  // Plan para la casa: todo dentro de la casa o el patio (caminata, marcha en el lugar y, si hay, bici fija). Nada de ejercicios de fuerza.
  const CASA = ['En casa'];
  const enCasa = { camina: true };
  def(CASA, 'suave', 'casa-pasillo', 'Caminata por la casa y el patio', enCasa, m => T(m, `caminata continua dando vueltas por la casa, el patio o el pasillo, a paso cómodo, ${HABLA}`));
  def(CASA, 'suave', 'casa-marcha', 'Marcha en el lugar y vueltas', enCasa, m => reps(m, 5, 1, 'marcha en el lugar braceando', 'caminata lenta por la casa', 'caminata cómoda por la casa'));
  def(CASA, 'suave', 'casa-bici-suave', 'Bici fija suave', {}, m => T(m, `pedaleo suave y parejo en la bici fija o el rodillo, sin resistencia alta, ${HABLA}`));
  def(CASA, 'calidad', 'casa-tramos', 'Tramos más rápidos en casa', { camina: true, intens: 'media' }, m => reps(m, 3, 2, `a paso rápido por la casa o el patio (${FRASES})`, 'a paso cómodo', 'caminata cómoda por la casa'));
  def(CASA, 'calidad', 'casa-bici-ritmo', 'Bici fija con cambios de ritmo', { intens: 'media' }, m => reps(m, 3, 2, `pedaleo algo más rápido (${FRASES})`, 'pedaleo suave', 'pedaleo suave y parejo'));
  def(CASA, 'calidad', 'casa-progresiva', 'Caminata progresiva en casa', { camina: true, intens: 'media' },
    m => { if (m < 9) return T(m, 'caminata a paso firme y parejo'); const [a, b, c] = tercios(m); return [[a, 'caminata a paso cómodo'], [b, `a paso rápido (${FRASES})`], [c, 'a paso cómodo para terminar']]; });
  def(CASA, 'larga', 'casa-larga', 'Caminata larga por la casa y el patio', enCasa, m => T(m, 'caminata cómoda y pareja por la casa y el patio, con una pausa corta si la necesitás'));
  def(CASA, 'larga', 'casa-larga-pausas', 'Caminata larga con pausas', enCasa, m => T(m, 'caminata cómoda; cada 15 minutos una pausa de 1 minuto para tomar agua y soltar los hombros'));
  def(CASA, 'larga', 'casa-bici-larga', 'Bici fija larga', {}, m => T(m, 'pedaleo cómodo y parejo en la bici fija, a un ritmo que puedas sostener de principio a fin'));
  def(CASA, 'tecnica', 'casa-direcciones', 'Caminata hacia adelante, atrás y de costado', { camina: true, tags: ['marcha-variada'] },
    m => ciclos(m, 6, 8, '3 minutos hacia adelante, 1 hacia atrás, 1 de costado hacia la derecha y 1 hacia la izquierda, a paso lento y con el lugar libre de obstáculos', 'caminata cómoda por la casa, entrando de a poco en ritmo'));
  def(CASA, 'tecnica', 'casa-pisada', 'Caminata con foco en la pisada', enCasa, m => T(m, 'caminata a paso cómodo apoyando primero el talón y rodando el pie hasta la punta, con los hombros relajados'));
  def(CASA, 'tecnica', 'casa-pasos', 'Caminata contando pasos', { camina: true, tags: ['cadencia'] }, m => T(m, 'caminata a paso firme por la casa y el patio; durante 1 minuto contá tus pasos y tratá de sostener esa cantidad todo el tiempo'));
  def(CASA, 'recup', 'casa-recup', 'Caminata suave y estirar', enCasa, m => T(m, 'caminata suave y relajada por la casa, parando a estirar suave si el cuerpo lo pide'));
  def(CASA, 'recup', 'casa-recup-mov', 'Caminata y movilidad', enCasa, m => T(m, 'caminata lenta parando cada 10 minutos a mover tobillos, rodillas y cadera'));
  def(CASA, 'recup', 'casa-recup-bici', 'Bici fija muy suave', {}, m => T(m, 'pedaleo muy suave en la bici fija, sin resistencia, soltando las piernas'));

  // Fútbol y rugby: la parte de carrera, sin pelota ni contacto y con lo que hay en una plaza o una cancha (marcas hechas con botellas, buzos o ramas).
  // Cada escalón del retorno (trote continuo → aceleraciones → cambios de dirección → pasadas a máxima velocidad) es una etiqueta distinta, así una lesión
  // puede pedir que se evite el siguiente hasta tener el alta.
  const FUT = [FUTBOL];
  def(FUT, 'suave', 'fut-trote', 'Trote suave continuo', { tags: ['impacto'] }, m => T(m, `trote suave y parejo, ${HABLA}`));
  def(FUT, 'suave', 'fut-trote-pasto', 'Trote suave por la cancha o el pasto', { tags: ['impacto'] }, m => T(m, 'trote suave por el pasto o la tierra de una cancha o una plaza, eligiendo lo más blando'));
  def(FUT, 'suave', 'fut-trote-vueltas', 'Trote suave dando vueltas a la cancha', { tags: ['impacto'] }, m => T(m, 'trote suave alrededor de una cancha o una plaza, cambiando el sentido cada 10 minutos'));
  def(FUT, 'calidad', 'fut-fartlek', 'Fartlek de cancha', { intens: 'media', tags: ['impacto', 'intervalos'], fases: ['base', 'construccion', 'puesta_a_punto'] }, (m, c) => reps(m, c.k >= 2 ? 3 : 2, 2, `algo más rápido (${FRASES})`, 'trote suave'));
  def(FUT, 'calidad', 'fut-aceleraciones', 'Aceleraciones progresivas', { intens: 'media', tags: ['impacto', 'aceleracion'] },
    (m, c) => ciclos(m, 3, c.k >= 2 ? 10 : 8, 'una aceleración progresiva de unos 40 metros —empezás suave y terminás fuerte, sin llegar al máximo— y volver caminando hasta recuperar', 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-zigzag', 'Zigzag entre marcas', { intens: 'media', tags: ['impacto', 'cambios'] },
    m => ciclos(m, 4, 6, '2 vueltas a un zigzag de 5 marcas separadas por 3 metros (botellas, buzos o ramas), a trote y después algo más rápido, y 2 minutos de caminata', 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-frenadas', 'Aceleración y frenada', { nivelMin: 1, intens: 'media', tags: ['impacto', 'cambios', 'aceleracion'], fases: ['base', 'construccion', 'puesta_a_punto'] },
    m => ciclos(m, 4, 6, '4 repeticiones de acelerar unos 15 metros y frenar en 3 o 4 pasos, volviendo caminando, y pausa hasta completar los 4 minutos', 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-giros', 'Giros abiertos y cerrados', { nivelMin: 1, intens: 'media', tags: ['impacto', 'cambios'], fases: ['base', 'construccion', 'puesta_a_punto'] },
    m => ciclos(m, 4, 6, 'un circuito de 20 metros de ida y vuelta con giros: primero abiertos y a trote, después cerrados y algo más rápidos, y 2 minutos de caminata', 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-sprints', 'Pasadas a máxima velocidad', { nivelMin: 1, intens: 'alta', tags: ['impacto', 'sprint'], fases: ['base', 'construccion', 'puesta_a_punto'] },
    (m, c) => ciclos(m, 4, c.k >= 2 ? 8 : 6, '1 pasada de 30 metros a máxima velocidad y caminata de vuelta hasta recuperar del todo', 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-intermitente', 'Trabajo intermitente como en el partido', { nivelMin: 1, intens: 'alta', tags: ['impacto', 'intervalos'], fases: ['construccion', 'puesta_a_punto'] },
    (m, c) => ciclos(m, 4, c.k >= 2 ? 8 : 6, `3 minutos de 15 segundos fuerte (${DURO}) y 15 segundos de trote suave, y 1 minuto de caminata`, 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'larga', 'fut-larga', 'Trote continuo largo', { tags: ['impacto'] }, m => T(m, `trote suave y parejo; si hace falta, caminás 1 minuto cada 20 y seguís (${HABLA})`));
  def(FUT, 'larga', 'fut-larga-cambios', 'Trote largo con cambios de ritmo suaves', { nivelMin: 1, intens: 'media', tags: ['impacto'] },
    m => reps(m, 9, 1, 'trote suave y parejo', `1 minuto algo más rápido (${FRASES})`, 'trote suave y parejo, entrando de a poco en ritmo'));
  def(FUT, 'larga', 'fut-larga-pausas', 'Trote largo con pausas caminando', { tags: ['impacto'] }, m => T(m, 'trote suave; cada 15 minutos caminás 1 minuto y seguís'));
  def(FUT, 'tecnica', 'fut-tecnica-carrera', 'Técnica de carrera', { tags: ['impacto', 'cadencia'] },
    m => T(m, 'trote suave y, cada 3 minutos, 20 metros con rodillas altas, 20 con talones al glúteo y 20 con pasos cortos y rápidos, volviendo caminando'));
  def(FUT, 'tecnica', 'fut-coordinacion', 'Coordinación y pasos cortos', { tags: ['impacto', 'cadencia'] }, m => reps(m, 1, 2, 'pasos cortos y rápidos, livianos, apoyando bajo el cuerpo', 'trote suave'));
  def(FUT, 'tecnica', 'fut-movilidad', 'Movilidad dinámica y trote', { tags: ['impacto'] }, m => T(m, 'trote muy suave alternado con 1 minuto de movilidad: círculos de cadera, flexión suave de rodillas y marcha con elevación de rodillas'));
  def(FUT, 'recup', 'fut-recup', 'Trote de recuperación', { tags: ['impacto'] }, m => T(m, 'trote muy suave, más lento de lo que te sale; si querés, intercalás caminata'));
  def(FUT, 'recup', 'fut-recup-cam', 'Caminata de recuperación', {}, m => T(m, 'caminata suave y relajada, sin apuro'));
  def(FUT, 'recup', 'fut-recup-mov', 'Caminata y movilidad', {}, m => T(m, 'caminata tranquila parando cada 10 minutos a mover tobillos, rodillas y cadera'));
  // Cambios de dirección con la distancia de cada tramo escrita (para el retorno a la cancha): lanzadera, adelante y atrás, desplazamientos laterales y giros de 180 grados.
  // Y el tempo de cancha: repeticiones de 100 metros a ritmo sostenido, con pausas cronometradas.
  const FASES_CANCHA = ['base', 'construccion', 'puesta_a_punto'];
  def(FUT, 'calidad', 'fut-tempo', 'Tempo de cancha', { nivelMin: 1, intens: 'media', tags: ['impacto', 'intervalos'], fases: FASES_CANCHA },
    (m, c) => ciclos(m, 4, c.k >= 2 ? 8 : 6, `3 repeticiones de 100 metros a ritmo de tempo (fuerte pero parejo, ${FRASES}), con 40 segundos de pausa caminando entre cada una y 1 minuto de pausa antes de la serie siguiente`, 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-lanzadera', 'Lanzadera 5-10-5', { nivelMin: 1, intens: 'media', tags: ['impacto', 'cambios', 'aceleracion'], fases: FASES_CANCHA },
    m => ciclos(m, 4, 6, 'lanzadera 5-10-5: salís del centro, 5 metros hacia la derecha, 10 metros hacia la izquierda y 5 metros de vuelta al centro; 2 repeticiones empezando hacia cada lado, con 45 segundos de pausa caminando entre cada una', 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-adelante-atras', 'Adelante y atrás', { intens: 'media', tags: ['impacto', 'cambios'], fases: FASES_CANCHA },
    m => ciclos(m, 4, 6, '15 metros hacia adelante a ritmo fuerte, 15 metros hacia atrás trotando de espaldas y otros 15 metros hacia adelante; 3 repeticiones con 45 segundos de pausa caminando entre cada una', 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-laterales', 'Desplazamientos laterales', { intens: 'media', tags: ['impacto', 'cambios'], fases: FASES_CANCHA },
    m => ciclos(m, 4, 6, '5 metros de costado hacia la derecha, 5 metros hacia la izquierda, 3 veces seguidas, y después acelerar 10 metros hacia adelante; 3 repeticiones con 45 segundos de pausa caminando entre cada una', 'trote suave, entrando de a poco en ritmo'));
  def(FUT, 'calidad', 'fut-giro-180', 'Giros de 180 grados', { nivelMin: 1, intens: 'media', tags: ['impacto', 'cambios', 'aceleracion'], fases: FASES_CANCHA },
    m => ciclos(m, 4, 6, 'acelerar 10 metros, frenar en 3 pasos, girar 180 grados y volver 10 metros a ritmo fuerte; 3 repeticiones girando hacia la derecha y 3 hacia la izquierda, con 40 segundos de pausa caminando', 'trote suave, entrando de a poco en ritmo'));


  // En qué se apoyan las decisiones de diseño. Es para el profe (la biblioteca lo muestra); nunca va dentro del plan del socio.
  // Las citas están escritas de memoria: confirmalas antes de usarlas como referencia.
  const EVIDENCIA = [
    { id: 'taper', tema: 'Puesta a punto (tapering)', texto: 'Bajar el volumen un 40-60% durante 1 a 3 semanas, de forma progresiva, manteniendo la intensidad y la frecuencia, mejora el rendimiento alrededor de un 2-3%.',
      base: ['Mujika I, Padilla S. Scientific bases for precompetition tapering strategies. Med Sci Sports Exerc 2003;35:1182-1187.', 'Bosquet L et al. Effects of tapering on performance: a meta-analysis. Med Sci Sports Exerc 2007;39:1358-1365.', 'Mujika I (ed.). Tapering and Peaking for Optimal Performance. Human Kinetics, 2009.'] },
    { id: 'fases', tema: 'Fases del plan (preparación general, específica, puesta a punto y transición)', texto: 'Organización clásica de la periodización: de lo general a lo específico, la competencia y un período de descanso activo.',
      base: ['Matveev LP. Fundamentos del entrenamiento deportivo (periodización clásica).', 'Bompa TO, Haff GG. Periodization: Theory and Methodology of Training. Human Kinetics (5.ª ed.).'] },
    { id: 'progresion', tema: 'Progresión de la carga', texto: 'Subir de a poco (alrededor de un 6% por semana en este armador) y evitar saltos bruscos. La «regla del 10%» tiene poco sustento directo: lo que se asocia con más lesiones son los aumentos muy grandes (por ejemplo más del 30% en una semana). Una semana de descarga cada cuatro es una práctica habitual con evidencia directa limitada.',
      base: ['Nielsen RO et al. Excessive progression in weekly running distance and risk of running-related injuries. J Orthop Sports Phys Ther 2014;44:739-747.', 'Buist I et al. No effect of a graded training program on the number of running-related injuries in novice runners. Am J Sports Med 2010;38:248-257.', 'Gabbett TJ. The training-injury prevention paradox. Br J Sports Med 2016;50:273-280.'] },
    { id: 'habla', tema: 'Cómo se cuenta el esfuerzo en el plan (prueba del habla)', texto: 'Se describe con lo que puede decir la persona mientras se mueve, porque no hace falta pulsómetro ni potenciómetro: si habla de corrido, está por debajo del primer umbral ventilatorio (esfuerzo suave); si solo dice frases cortas, está cerca de ese umbral (ritmo sostenido); si dice palabras sueltas, cerca o por encima del segundo umbral (esfuerzo duro). Es una guía aproximada y varía entre personas.',
      base: ['Persinger R, Foster C, Gibson M, Fater DCW, Porcari JP. Consistency of the talk test for exercise prescription. Med Sci Sports Exerc 2004;36:1632-1636.', 'Reed JL, Pipe AL. The talk test: a useful tool for prescribing and monitoring exercise intensity. Curr Opin Cardiol 2014.'] },
    { id: 'esfuerzo', tema: 'Esfuerzo percibido (0 a 10) y pulsaciones', texto: 'Los cuatro niveles del plan se relacionan así: suave (hablás de corrido, esfuerzo 2 a 3, 60-70% del pulso máximo), sostenido (entrecortado, 5 a 6, 70-80%), fuerte (palabras sueltas, 7 a 8, 80-90%) y muy fuerte (no podés hablar, 9 a 10, 90-100%). Coinciden con las zonas 2 a 5 de los relojes deportivos. El pulso máximo se estima por la edad (208 menos 0,7 por la edad), con un error habitual de unos 10 latidos; si hay una prueba máxima, usar ese valor. Las pulsaciones se desvían con el calor, el sueño, la deshidratación, la medicación (betabloqueantes) y el tipo de actividad (en bici y en agua suelen ser más bajas); por eso el esfuerzo percibido y el habla mandan cuando no coinciden.',
      base: ['Borg GAV. Psychophysical bases of perceived exertion. Med Sci Sports Exerc 1982;14:377-381.', 'Borg G. Borg\'s Perceived Exertion and Pain Scales. Human Kinetics, 1998.', 'Tanaka H, Monahan KD, Seals DR. Age-predicted maximal heart rate revisited. J Am Coll Cardiol 2001;37:153-156.', 'Garber CE et al. ACSM position stand: quantity and quality of exercise for developing and maintaining fitness in apparently healthy adults. Med Sci Sports Exerc 2011;43:1334-1359 (clasificación de la intensidad por pulsaciones y esfuerzo percibido).'] },
    { id: 'intensidad', tema: 'Distribución de la intensidad', texto: 'La mayor parte del volumen a intensidad baja y una porción menor a intensidad alta, según el nivel y la fase. En principiantes no hay sesiones de intensidad alta.',
      base: ['Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform 2010;5:276-291.', 'Stöggl T, Sperlich B. Polarized training has greater impact on key endurance variables than threshold, high intensity, or high volume training. Front Physiol 2014;5:33.'] },
  ];

  // ---------- Algoritmo ----------
  const clamp = (a, b, x) => Math.max(a, Math.min(b, x));
  const m5 = x => Math.round(x / 5) * 5;
  const CARGA = n => n - Math.floor(n / 4);   // semanas de carga (sin contar descargas) que hubo hasta la semana n
  const horas = m => (m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '') : m + "'");

  function normalizar(o) {
    o = o || {};
    if (o.porEtapas === true && o.profesional !== true && CON_ETAPAS.indexOf(o.condicion) >= 0) o = Object.assign({}, o, { deporte: 'Running', etapa: 1, dias: 5, semanas: 8, agenda: [], preferidas: [], pasos: 0, pasosCam: false });   // el plan por etapas tiene su forma fija
    if (o.profesional === true) o = Object.assign({}, o, { deporte: FUTBOL, condicion: 'retorno', etapa: 1, dias: 5, semanas: 8, agenda: [], preferidas: [], pasos: 0, pasosCam: false });   // el plan profesional tiene su forma fija
    const dep = DEPORTES.indexOf(o.deporte) >= 0 ? o.deporte : 'Running';
    const objetivo = OBJETIVOS.some(x => x[0] === o.objetivo) ? o.objetivo : 'salud';
    const condicion = CONDICIONES[o.condicion] ? o.condicion : '';
    return {
      deporte: dep,
      nivel: NIVELES.indexOf(o.nivel) >= 0 ? o.nivel : 'Principiante',
      fase: FASES.some(x => x[0] === o.fase) ? o.fase : 'base',
      objetivo: objetivo,
      intensidad: INTENSIDADES.some(x => x[0] === o.intensidad) ? o.intensidad : INTENSIDAD_DE_OBJETIVO[objetivo],
      desnivel: DESNIVELES.some(x => x[0] === o.desnivel) ? o.desnivel : DESNIVEL_DEFECTO[dep],
      dias: clamp(2, 7, Math.round(Number(o.dias) || 4)),
      semanas: clamp(1, 24, Math.round(Number(o.semanas) || 8)),
      agenda: Array.from({ length: clamp(2, 7, Math.round(Number(o.dias) || 4)) }, (_, i) => (Array.isArray(o.agenda) && AGENDA_OPCIONES.indexOf(o.agenda[i]) >= 0 ? o.agenda[i] : '')),
      pasosCam: o.pasosCam === true || o.pasosCam === 'si',
      medida: ['habla', 'rpe', 'fc'].indexOf(o.medida) >= 0 ? o.medida : 'habla',
      fcMax: Number(o.fcMax) >= 100 && Number(o.fcMax) <= 230 ? Math.round(Number(o.fcMax)) : 0,
      pasos: (Number(o.pasos) >= 2000 && Number(o.pasos) <= 30000) ? Math.round(Number(o.pasos) / 500) * 500 : 0,
      condicion: condicion,
      etapa: condicion ? clamp(1, CONDICIONES[condicion].etapas.length, Math.round(Number(o.etapa) || 1)) : 0,
      seed: Math.abs(Math.round(Number(o.seed) || 0)) % 1000,
      // las sesiones que se prefieren para cada día (una lista por día, hasta 4): solo cuentan las que existen y, al armar, solo las que son seguras para la etapa
      profesional: o.profesional === true,
      porEtapas: o.porEtapas === true && CON_ETAPAS.indexOf(o.condicion) >= 0 && o.profesional !== true,
      sinCorrer: o.profesional === true && o.sinCorrer === true,
      preferidas: (Array.isArray(o.preferidas) ? o.preferidas : []).slice(0, 7).map(l => (Array.isArray(l) ? l : [l]).filter((x, j, a) => typeof x === 'string' && V.some(v => v.id === x) && a.indexOf(x) === j).slice(0, 4)),
    };
  }

  // Puesta a punto (tapering): las últimas 1 a 3 semanas bajan el volumen (de forma progresiva, más rápido al principio) hasta un 40-60% menos,
  // y se mantienen la frecuencia y la intensidad. Antes de eso, las semanas son de trabajo específico a carga plena.
  // Fuente: Mujika y Padilla 2003; Bosquet y cols. 2007 (metaanálisis); Mujika (ed.) 2009.
  const TAPER = { 1: [0.55], 2: [0.75, 0.55], 3: [0.8, 0.65, 0.5] };
  const semanasDeTaper = n => (n <= 2 ? n : (n <= 6 ? 2 : 3));
  // Cuánto se hace cada semana (1 = la primera). Tres semanas que suben ~6% y una de descarga; la afinación baja de a poco; la transición es liviana y pareja.
  function factorSemana(fase, w, n) {
    if (fase === 'transicion') return 0.6;
    if (fase === 'puesta_a_punto') { const t = semanasDeTaper(n), i = w - 1 - (n - t); return i < 0 ? 1 : TAPER[t][i]; }
    if ((w - 1) % 4 === 3) return (1 + 0.06 * CARGA(w - 2)) * 0.75;
    return 1 + 0.06 * CARGA(w - 1);
  }
  const esDescarga = (fase, w) => (fase === 'base' || fase === 'construccion') && (w - 1) % 4 === 3;

  function rolesDe(dias, intens) {
    const q = intens === 'suave' ? 'suave' : 'calidad', q2 = intens === 'exigente' ? 'calidad' : 'suave';
    return { 2: [q, 'larga'], 3: ['suave', q, 'larga'], 4: ['suave', q, 'tecnica', 'larga'], 5: ['suave', q, 'suave', 'tecnica', 'larga'],
      6: ['suave', q, 'recup', q2, 'tecnica', 'larga'], 7: ['suave', q, 'recup', q2, 'tecnica', 'larga', 'recup'] }[dias];
  }

  // A qué deporte toca cada día de la semana, y cuáles son los de caminata-trote
  function depsDeLaSemana(op, roles, pol, trotes) {
    const base = roles.map((r, i) => op.agenda[i] || op.deporte);   // lo que eligió quien arma el plan para cada día, o el deporte principal
    const salida = base.map(d => ({ dep: d, dep0: d, trote: false }));
    const cruzado = i => (pol === 'principiante' ? 'Caminata / Trekking' : (i % 2 === 0 ? 'Caminata / Trekking' : 'Ciclismo de Ruta'));
    if (pol === 'no') return salida.map((x, i) => corre(x.dep0) ? { dep: cruzado(i), dep0: x.dep0, trote: false } : x);
    if (pol === 'caminata-trote' || pol === 'principiante') {
      let n = 0;
      const ok = (i, ronda) => corre(base[i]) && !salida[i].trote && !(i > 0 && salida[i - 1].trote) && !(i < salida.length - 1 && salida[i + 1].trote)
        && (ronda === 1 ? ['suave', 'tecnica', 'calidad'].indexOf(roles[i]) >= 0 : roles[i] !== 'recup');
      for (const ronda of [1, 2]) for (let i = 0; i < roles.length && n < trotes; i++) if (ok(i, ronda)) { salida[i].trote = true; n++; }
      return salida.map((x, i) => (x.trote || !corre(x.dep0)) ? x : { dep: cruzado(i), dep0: x.dep0, trote: false });
    }
    return salida;
  }

  // Número que depende de la versión, la semana y el día y que cambia mucho con cualquiera de los tres: así cada versión elige otras sesiones
  function mezcla(seed, w, i) {
    let h = Math.imul(seed + 1, 2654435761) ^ Math.imul(w + 1, 40503) ^ Math.imul(i + 1, 69069);
    h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917);
    return (h ^ (h >>> 16)) >>> 0;
  }

  const PIEZAS = id => V.find(v => v.id === id);

  function armar(opciones) {
    const op = normalizar(opciones);
    ESF.medida = op.medida; ESF.fcMax = op.fcMax;
    try { return op.profesional ? armarProfesional(op) : op.porEtapas ? armarPorEtapas(op) : armarPlan(op); } finally { ESF.medida = 'habla'; ESF.fcMax = 0; }
  }

  // ---------- Retorno profesional al campo: 8 semanas, 5 sesiones por semana (4 de carrera y 1 de bici) ----------
  // Los recorridos van como líneas REC (tipo metros %velocidad giro) y la ficha los dibuja: cada cambio de dirección lleva su distancia, su ángulo y su velocidad.
  // Progresión: cuatro bloques de dos semanas. Dentro de un bloque sube la velocidad o las repeticiones (nunca el ángulo); recién al cambiar de bloque se cierra el ángulo
  // o se acorta la frenada. El gimnasio no está acá: el jugador lo sigue con su propio plan.
  const tr = (tipo, m, pct, giro) => tipo + ' ' + m + ' ' + pct + ' ' + (giro || 0);
  const cv = (tipo, m, pct, barrido) => tipo + '~ ' + m + ' ' + pct + ' ' + barrido;
  function rec(titulo, series, reps, lados, pausa, nota, tramos) {
    let metros = 0, giros = 0;
    tramos.forEach((t, i) => { const q = t.split(' '); metros += Number(q[1]); if (!/~/.test(q[0]) && Number(q[3]) && i < tramos.length - 1) giros++; });
    const n = series * reps * lados;
    const r = { titulo, dosis: series + ' × ' + reps + (lados === 2 ? ' por lado' : '') + ' · pausa ' + pausa, tramos: tramos.join('; '), nota, metros: metros * n, giros: giros * n, min: Math.max(5, Math.round(n * 0.75 / 5) * 5) };
    Object.defineProperty(r, 'args', { value: [titulo, series, reps, lados, pausa, nota, tramos] });   // para duplicar las series sin repetir los datos
    return r;
  }
  // En el perfil «todavía no corre» cada sesión dura al menos una hora en total (entrada en calor, trabajo y vuelta a la calma): se duplican las series y, si falta, se suma un bloque aeróbico.
  let semDia = 1, perfilPro = false;
  const MIN_PRO = [60, 60, 65, 65, 70, 75, 80, 85];   // minutos mínimos de cada sesión (entrada en calor y vuelta a la calma incluidas); el día largo suma 10 más
  function relleno(letra, falta) {
    if (!perfilPro) return 'Bloque aeróbico: ' + rellenoDia;
    if (letra === 'A' && semDia % 2 === 1) return 'Con pelota, sin oponente: conducí la pelota en zigzag entre 6 marcas separadas 5 m (30 m) a trote, volvé caminando sin pelota y repetí durante ' + falta + ' minutos. La pelota siempre cerca del pie y la cabeza levantada.';
    return 'Bloque aeróbico: trote continuo a ritmo de conversación, sin dolor ni hinchazón';
  }
  let minDia = 0, rellenoDia = 'caminata a paso firme y pareja, esfuerzo 4 de 10, por terreno parejo';
  const doblar = r => rec(r.args[0], r.args[1] * 2, r.args[2], r.args[3], r.args[4], r.args[5], r.args[6]);
  const lin = (...c) => c.map(x => String(x).replace(/\|/g, '/')).join(' | ');
  const BICI_PRO = [[55, "10' suave · 40' parejo, esfuerzo 3-4 de 10 · 5' suave", '85 a 95 rpm'], [55, "10' suave · 5 × (1' a 100 rpm + 4' suave) · 20' parejo, esfuerzo 4", 'Técnica de pedaleo'],
    [60, "10' suave · 45' parejo, esfuerzo 4 de 10 · 5' suave", 'Fondo aeróbico'], [65, "15' suave · 6 × (2' esfuerzo 6 de 10 + 2' suave), sentado · 26' parejo, esfuerzo 4", 'Sentado'],
    [70, "10' suave · 55' parejo, esfuerzo 4 de 10 · 5' suave", 'Fondo aeróbico'], [65, "15' suave · 5 × (3' esfuerzo 7 de 10 + 2' suave), sentado · 25' parejo, esfuerzo 4", 'Sentado'],
    [70, "10' suave · 55' esfuerzo 4 con 6 × 10 s ágiles · 5' suave", 'Fondo aeróbico'], [70, "15' suave · 2 series de 8 × (30 s esfuerzo 8 + 30 s suave), 4' entre series · 35' suave", 'Parecido al juego']];
  const ROTULOS_PRO = ['volvemos a correr y aprendemos los recorridos', 'sumamos un poco de velocidad', 'curvas y primeros cortes abiertos', 'más velocidad en los cortes', 'cortes de 45° y 90°',
    'más velocidad en los cambios', 'giros cerrados y pasadas', 'la semana más completa'];
  const NOMBRES_BLOQUE = ['Trote y primeras aceleraciones', 'Curvas y cortes abiertos', 'Cambios de dirección', 'Giros cerrados, pasadas y circuito'];

  // Una semana: [campo 1, bici, tempo o continuo, campo 2, intermitente o fondo]. p = 0 la primera semana del bloque, 1 la segunda (+5 puntos de velocidad o una repetición más)
  function diasPro(w, sc) {
    perfilPro = !sc; semDia = w; minDia = sc ? 60 : MIN_PRO[w - 1]; rellenoDia = w <= 4 ? 'caminata a paso firme y pareja, esfuerzo 4 de 10, por terreno parejo' : 'trote continuo a ritmo de conversación, sin dolor ni hinchazón';
    if (sc && w <= 4) return diasSinCorrer(w);
    const b = Math.floor((w - 1) / 2) - (sc ? 1 : 0), p = (w - 1) % 2, v = (a, m) => a + p * (m === undefined ? 5 : m);
    const C1 = [
      { nombre: 'Aceleración suave y frenada larga', obj: 'Acelerar progresivo y frenar largo, sin brusquedad.', run: [15 + 5 * p, `${15 + 5 * p}' de trote continuo a ritmo de conversación`],
        recs: [rec('Progresivo con frenada larga', 1, 5 + p, 1, 'volver caminando', 'Subir de a poco y usar los 15 m completos para parar.', [tr('acel', 15, v(60)), tr('freno', 15, 40)])] },
      { nombre: 'Frenada corta y curvas', obj: 'Cargar la rodilla en curva y acortar la zona de frenado.', run: [25, "25' de trote continuo a ritmo de conversación"],
        recs: [rec('Frenada 10 + 8', 1, 6, 1, '45 s', 'Igual que antes, con 2 m menos para frenar.', [tr('acel', 10, v(70)), tr('freno', 8, 40)]),
          rec('Carrera en curva', 1, 3 + p, 2, '40 s', 'Una vez empezando a la derecha y otra a la izquierda.', [cv('trote', 12, v(60), 90), cv('trote', 12, v(60), -90)])] },
      { nombre: 'Cortes de 45° y 90°', obj: 'Subir velocidad en el ángulo conocido y presentar el de 90°.', run: [26, "2 × 12' de trote continuo + 2' de caminata"],
        recs: [rec('Corte de 45°', 1, 4, 2, '40 s', 'Dibujo a la izquierda. Repetir en espejo.', [tr('acel', 10, v(70), -45), tr('acel', 8, v(70))]),
          rec('Corte de 90° controlado', 1, 3, 2, '45 s', 'Penúltimo apoyo largo para frenar antes de la marca.', [tr('acel', 8, v(50), 90), tr('trote', 8, v(50))]),
          rec('Desplazamiento lateral', 1, 4, 2, '40 s', '5 m de costado hacia un lado y 5 m de vuelta, sin cruzar los pies (la ida y la vuelta van por la misma línea); al terminar, salir 10 m hacia adelante al 60%.', [tr('trote', 5, 50, 180), tr('trote', 5, 50)])] },
      { nombre: 'Corte de 90° rápido y giro de 125°', obj: 'Subir velocidad en el 90° y probar el ángulo cerrado a baja velocidad.', run: [25, "20' de trote continuo + 4 × 20 m progresivos"],
        recs: [rec('Corte de 90°', 1, 4, 2, '45 s', 'Dibujo a la derecha (apoya el pie izquierdo). Repetir en espejo.', [tr('acel', 10, v(75), 90), tr('acel', 8, v(75))]),
          rec('Corte de 125°', 1, 3, 2, '1 min', 'Solo si las sesiones anteriores salieron en verde. Frenar antes de girar.', [tr('acel', 8, v(55), 125), tr('acel', 6, v(55))]),
          rec('Vuelta de 180° (10 + 10)', 1, 3, 2, '45 s', 'Frená antes de la línea, girá con varios apoyos cortos y salí de nuevo. Cambiá el pie de giro.', [tr('acel', 10, v(60), 180), tr('acel', 10, v(60))])] },
    ][b];
    const C2 = [
      { nombre: 'Aceleración y desaceleración', obj: 'Empezar a acortar la zona de frenado.', run: [15 + 5 * p, `${15 + 5 * p}' de trote continuo a ritmo de conversación`],
        recs: [rec('10 + 10', 2, 4 + p, 1, '40 s entre repeticiones y 2 min entre series', 'Frenar con pasos cortos, cadera atrás y tronco apenas adelante.', [tr('acel', 10, v(65)), tr('freno', 10, 40)]),
          rec('Ida y vuelta en retroceso', 1, 4 + p, 1, '40 s', 'Se detiene en la marca y vuelve hacia atrás: todavía sin girar corriendo.', [tr('trote', 10, 50, 180), tr('atras', 10, 40)])] },
      { nombre: 'Primer cambio de dirección (45°)', obj: 'Cortes abiertos y planificados, sabiendo el recorrido.', run: [28, "4 × 6' de trote continuo + 1' de caminata"],
        recs: [rec('Corte de 45°', 2, 3, 2, '30 s entre repeticiones y 2 min entre series', 'Dibujo a la derecha (apoya el pie izquierdo). Repetir en espejo.', [tr('acel', 8, v(60), 45), tr('acel', 8, v(60))]),
          rec('Ida y vuelta en retroceso', 1, 4, 1, '40 s', 'Se detiene en la marca y vuelve hacia atrás, mirando al frente.', [tr('trote', 10, 50, 180), tr('atras', 10, 40)])] },
      { nombre: 'Zigzag y frenada corta', obj: 'Frenada en 5 m y dos cambios seguidos.', run: [25, "25' de trote continuo a ritmo de conversación"],
        recs: [rec('Frenada 10 + 5', 2, 3, 1, '45 s entre repeticiones y 2 min entre series', 'Parar en 5 m y quedar 2 s quieto y estable.', [tr('acel', 10, v(70)), tr('freno', 5, 30)]),
          rec('Zigzag 45° + 45°', 1, 3, 2, '45 s', 'Dos cortes seguidos. Repetir en espejo.', [tr('acel', 8, v(70), 45), tr('acel', 8, v(70), -45), tr('acel', 8, v(70))]),
          rec('Corte de 90°', 1, 3, 2, '45 s', 'Dibujo a la izquierda (apoya el pie derecho). Repetir en espejo.', [tr('acel', 10, v(65), -90), tr('acel', 8, v(65))])] },
      { nombre: 'Pasada lanzada y circuito de partido', obj: 'Velocidad alta controlada y un recorrido planificado, sin estímulos sorpresa.', run: [20, "20' de trote continuo"],
        recs: [rec('Pasada lanzada', 1, 3 + p, 1, '2 min', 'Entrá trotando y recién en el segundo tramo soltá la velocidad. Frená largo.', [tr('trote', 10, 50), tr('acel', 30, v(85)), tr('freno', 15, 40)]),
          rec('Circuito: 45° + 90° + frenada', 1, 3, 2, '1 min', 'Recorrido memorizado, sin estímulos sorpresa.', [tr('acel', 10, v(70), 45), tr('acel', 8, v(70), -90), tr('acel', 8, v(70)), tr('freno', 4, 30)]),
          rec('Repetidos con corte', 2, 4 + p, 1, '20 s entre pasadas y 3 min entre series', 'Cortas y fuertes, con poca pausa, como en el partido.', [tr('acel', 15, 80, p ? -45 : 45), tr('acel', 10, 80)])] },
    ][b];
    const tempo = [
      [25 + 5 * p, `${25 + 5 * p}' de trote continuo a ritmo de conversación`, 'Trote continuo'],
      [14 + 2 * p, `2 series de ${4 + p} × 100 m a ritmo de tempo (fuerte pero parejo, esfuerzo 6 de 10, hablás entrecortado), con 40 s de pausa caminando entre repeticiones y 2 min entre series`, 'Tempo de cancha'],
      [17 + 3 * p, `3 series de ${4 + p} × 100 m a ritmo de tempo (esfuerzo 6 a 7 de 10), con 40 s de pausa caminando entre repeticiones y 2 min entre series`, 'Tempo de cancha'],
      [20 + 3 * p, `3 series de ${5 + p} × 100 m a ritmo de tempo (esfuerzo 7 de 10), con 40 s de pausa caminando entre repeticiones y 2 min entre series`, 'Tempo de cancha'],
    ][sc ? b - 1 : b];
    const inter = [
      [35 + 5 * p, `${35 + 5 * p}' de trote continuo suave, caminando 1 minuto cada 20`, 'Fondo suave'],
      [14 + 3 * p, `2 series de ${5 + p} min alternando 15 s corriendo fuerte (unos 60 m) y 15 s caminando, con 2 min caminando entre series`, 'Intermitente 15 y 15'],
      [22 + 3 * p, `3 series de ${5 + p} min alternando 15 s corriendo fuerte (unos 65 m) y 15 s caminando, con 2 min caminando entre series`, 'Intermitente 15 y 15'],
      [24 + 3 * p, `3 series de ${6 + p} min alternando 15 s corriendo fuerte (unos 70 m) y 15 s caminando, con 2 min caminando entre series`, 'Intermitente 15 y 15'],
    ][b];
    const ec = w === 1 ? '5 min de caminata rápida y 5 min de trote suave' : '5 min de trote suave y 5 min subiendo el ritmo, con 3 carreras progresivas';
    const conPelota = !sc && b >= 1 && p === 1 && tempo[2] === 'Tempo de cancha';
    if (conPelota) { tempo[1] = tempo[1].replace('a ritmo de tempo', 'conduciendo la pelota a ritmo de tempo').replace('con 40 s', 'la pelota siempre cerca del pie y la cabeza levantada, con 40 s'); tempo[2] = 'Tempo con pelota'; }
    if (sc && tempo[2] === 'Tempo de cancha') { tempo[0] += 6; tempo[1] = tempo[1].replace(/^(\d) series/, (m, n) => (Number(n) + 1) + ' series'); }   // una hora por sesión: una serie más
    const bk = sc ? BICI_SC[4 + p][0] : BICI_PRO[w - 1];
    const intX = sc ? (b === 2 ? [30, "30' de trote continuo suave, caminando 1 minuto cada 15", 'Trote continuo suave'] : null) : inter;
    if (!sc && b >= 1 && p === 0 && intX[2] === 'Intermitente 15 y 15') { intX[1] = intX[1].replace('alternando 15 s corriendo fuerte', 'alternando 15 s conduciendo la pelota fuerte').replace('y 15 s caminando', 'y 15 s caminando sin pelota'); intX[2] = 'Intermitente 15 y 15 con pelota'; }
    const masDiez = f => { minDia += 10; const r = f(); minDia -= 10; return r; };
    return [diaCampo(C1, 'A', 1, ec), diaBici(bk), diaSimple(tempo, 'C', tempo[2] === 'Trote continuo' ? 'Mismo ritmo de charla durante todo el trote.' : 'En las repeticiones de 100 m la última sale igual que la primera.', ec), diaCampo(C2, 'D', 2, ec),
      masDiez(() => intX ? diaSimple(intX, 'E', b === 0 ? 'Suave: si la rodilla o el muslo molestan, se corta y se avisa.' : 'Las 15 s fuertes salen iguales de principio a fin.', ec) : diaBici(BICI_SC[4 + p][1], 'E'))];
  }

  // Los días ya armados: cancha (con recorridos dibujados), un bloque simple y la bici
  function diaCampo(c, letra, n, ec, af) {
    if (minDia && c.recs.length && 10 + c.run[0] + c.recs.reduce((a, r) => a + r.min, 0) + 5 < minDia) c = Object.assign({}, c, { recs: c.recs.map(doblar) });
    const campoMin = c.recs.reduce((a, r) => a + r.min, 0), metros = c.recs.reduce((a, r) => a + r.metros, 0), giros = c.recs.reduce((a, r) => a + r.giros, 0);
    const falta = minDia ? Math.max(0, minDia - (10 + c.run[0] + campoMin + 5)) : 0, total = 10 + c.run[0] + campoMin + falta + 5;
    const L = [lin('DIA', letra, total + "'", (c.rotulo === 'Día' ? '' : (c.rotulo || 'Campo ' + n) + ': ') + c.nombre), lin('EC', "10'", ec), lin('PR', c.run[0] + "'", c.run[1])];
    if (c.recs.length) L.push(lin('PR', campoMin + "'", 'Cancha (dibujos abajo): ' + metros + ' m' + (giros ? ' · ' + giros + ' cambios de dirección' : '')));
    c.recs.forEach(r => L.push(lin('REC', r.titulo, r.dosis, r.tramos, r.nota)));
    if (falta) L.push(lin('PR', falta + "'", relleno(letra, falta)));
    L.push(lin('NOTA', c.obj), lin('AF', "5'", af || 'Trote muy suave o caminando'));
    return { lineas: L, total, nombre: c.nombre, metros, giros, recs: c.recs, foco: c.nombre };
  }
  function diaSimple(t, letra, nota, ec, af) {
    const falta = minDia ? Math.max(0, minDia - (10 + t[0] + 5)) : 0, total = 10 + t[0] + falta + 5;
    return { lineas: [lin('DIA', letra, total + "'", t[2]), lin('EC', "10'", ec), lin('PR', t[0] + "'", t[1])].concat(falta ? [lin('PR', falta + "'", relleno(letra, falta))] : [], [lin('NOTA', nota), lin('AF', "5'", af || 'Trote muy suave o caminando')]), total, nombre: t[2], metros: 0, giros: 0, recs: [] };
  }
  function diaBici(bk, letra) {
    if (minDia && bk[0] < minDia) bk = [minDia, bk[1] + ' · sumá ' + (minDia - bk[0]) + "' a paso parejo, esfuerzo 4 de 10, antes de la vuelta a la calma", bk[2]];
    return { lineas: [lin('DIA', letra || 'B', bk[0] + "'", 'Bicicleta'), lin('PR', bk[0] + "'", bk[1]), lin('NOTA', bk[2] + '. Regular por esfuerzo percibido (0 a 10). Asiento con la rodilla en 25-35° de flexión abajo. Si llega cargado, la bici baja a 30 minutos suaves.')], total: bk[0], nombre: 'Bicicleta', metros: 0, giros: 0, recs: [] };
  }

  // ---- Perfil «todavía no corre» (por ejemplo, a los 6 meses de una reconstrucción de ligamento): las semanas 1 y 2 son de caminata y bici, y el trote llega en la 3.
  // Las semanas 3 a 8 siguen el mismo camino que el otro perfil, un bloque más atrás: trote por intervalos, curvas y cortes abiertos, y cortes de 90° solo si la reevaluación lo habilita.
  const BICI_SC = [[[60, "10' suave · 40' parejo, esfuerzo 4 de 10 · 10' suave", '85 a 95 rpm'], [60, "10' suave · 5 × (1' a 100 rpm + 4' suave) · 25' parejo, esfuerzo 4", 'Técnica de pedaleo']],
    [[65, "10' suave · 45' parejo, esfuerzo 4 de 10 · 10' suave", '85 a 95 rpm'], [65, "15' suave · 6 × (2' esfuerzo 6 de 10 + 2' suave), sentado · 26' parejo, esfuerzo 4", 'Sentado']],
    [[70, "10' suave · 50' parejo, esfuerzo 4 de 10 · 10' suave", 'Fondo aeróbico'], [65, "15' suave · 3 × (8' esfuerzo 5 a 6 de 10 + 3' suave) · 17' suave", 'Tempo en bici, sentado']],
    [[70, "10' suave · 50' parejo, esfuerzo 4 de 10 con 6 × 10 s ágiles · 10' suave", 'Fondo aeróbico'], [65, "15' suave · 5 × (3' esfuerzo 7 de 10 + 2' suave), sentado · 25' parejo, esfuerzo 4", 'Sentado']],
    [[70, "10' suave · 50' parejo, esfuerzo 4 de 10 · 10' suave", 'Fondo aeróbico'], [65, "15' suave · 3 × (8' esfuerzo 5 a 6 de 10 + 3' suave) · 17' suave", 'Tempo en bici, sentado']],
    [[70, "10' suave · 50' parejo, esfuerzo 4 de 10 · 10' suave", 'Fondo aeróbico'], [65, "15' suave · 5 × (3' esfuerzo 7 de 10 + 2' suave), sentado · 25' parejo, esfuerzo 4", 'Sentado']]];
  const ROTULOS_SC = ['sin correr: caminata, bici y marcha en varias direcciones', 'sumamos tiempo, todavía sin impacto', 'volvemos a trotar por intervalos', 'primeras aceleraciones y frenadas largas', 'curvas y cortes abiertos',
    'más velocidad en los cortes', 'solo si la reevaluación lo habilita: cortes de 90°', 'zigzag y frenada corta'];
  const NOMBRES_BLOQUE_SC = ['Base sin correr', 'Trote por intervalos en línea recta', 'Curvas y cortes abiertos', 'Cortes de 90° y frenada corta (solo si la reevaluación lo habilita)'];

  function diasSinCorrer(w) {
    minDia = 60; rellenoDia = w <= 2 ? 'caminata rápida y pareja, esfuerzo 5 de 10, por terreno parejo' : 'caminata a paso firme y pareja, esfuerzo 4 de 10, por terreno parejo';
    const p = (w - 1) % 2, b = Math.floor((w - 1) / 2), ec = "10' de caminata rápida", efCam = 'Caminando suave';
    let A, D, C;
    if (b === 0) {
      A = { nombre: 'Caminata rápida', obj: 'Sin dolor ni hinchazón: si aparece, se corta y se avisa.', run: [40 + 5 * p, `${40 + 5 * p}' de caminata rápida y pareja, esfuerzo 5 de 10, por terreno parejo`], recs: [], rotulo: 'Día' };
      C = { nombre: 'Caminata en varias direcciones', obj: 'Marcha lenta, en un lugar parejo y sin obstáculos: adelante, atrás y de costado, sin apuro ni saltos.', run: [20 + 5 * p, `${20 + 5 * p}' de caminata a paso firme`],
        recs: [rec('Ida y vuelta en retroceso, caminando', 1, 4 + p, 1, '30 s', 'Paso corto y mirando por encima del hombro; la ida y la vuelta van por la misma línea.', [tr('trote', 10, 20, 180), tr('atras', 10, 20)]),
          rec('Desplazamiento lateral, caminando', 1, 4 + p, 2, '30 s', '5 m de costado hacia un lado y 5 m de vuelta, sin cruzar los pies; la ida y la vuelta van por la misma línea.', [tr('trote', 5, 25, 180), tr('trote', 5, 25)])], rotulo: 'Día' };
      D = { nombre: 'Caminata larga', obj: 'Terreno parejo y a paso cómodo: la rodilla es el medidor.', run: [45 + 15 * p, `${45 + 15 * p}' de caminata cómoda y pareja, esfuerzo 3 a 4 de 10`], recs: [], rotulo: 'Día' };
      const bs = BICI_SC[b === 0 ? p : 0];
      return [diaCampo(A, 'A', 1, ec, efCam), diaBici(bs[0], 'B'), diaCampo(C, 'C', 2, ec, efCam), diaSimple([D.run[0], D.run[1], D.nombre], 'D', D.obj, ec, efCam), diaBici(bs[1], 'E')];
    }
    // semanas 3 y 4: trote por intervalos, en línea recta (las cuatro primeras carreras del plan de retorno)
    const CARR = [
      { nombre: 'Volver a correr con metrónomo', obj: 'Medir la cadencia y trotar sin respuesta de la rodilla.', run: [26, "Medir cadencia: trote cómodo y contar pasos 30 s, dos veces; metrónomo a esa cadencia más 5 %. 8 × (1' de trote con metrónomo + 2' de caminata). Pasos cortos, apoyo cerca del cuerpo, «correr silencioso». Cancha o piso parejo, en línea recta: dar la vuelta caminando."], recs: [] },
      { nombre: 'Más repeticiones, menos pausa', obj: 'Tolerar 10 minutos de trote acumulado.', run: [25, "10 × (1' de trote con metrónomo + 1 min 30 s de caminata). En las últimas 3 repeticiones, sacar el metrónomo 20 s y volver, para ver si sostiene el ritmo."], recs: [] },
      { nombre: 'Primeras aceleraciones suaves', obj: 'Acelerar progresivo y frenar largo, sin brusquedad.', run: [24, "8 × (2' de trote con metrónomo + 1' de caminata)"],
        recs: [rec('Progresivo con frenada larga', 1, 5, 1, 'volver caminando', 'Subir de a poco y usar los 15 m completos para parar.', [tr('acel', 15, 60), tr('freno', 15, 40)])] },
      { nombre: 'Aceleración y desaceleración', obj: 'Empezar a acortar la zona de frenado.', run: [24, "6 × (3' de trote + 1' de caminata). Metrónomo solo en los primeros 30 s de cada repetición."],
        recs: [rec('10 + 10', 2, 4, 1, '40 s entre repeticiones y 2 min entre series', 'Frenar con pasos cortos, cadera atrás y tronco apenas adelante.', [tr('acel', 10, 65), tr('freno', 10, 40)]),
          rec('Ida y vuelta en retroceso', 1, 4, 1, '40 s', 'Se detiene en la marca y vuelve hacia atrás: todavía sin girar corriendo.', [tr('trote', 10, 50, 180), tr('atras', 10, 40)])] }];
    const c1 = CARR[2 * p], c2 = CARR[2 * p + 1], bs = BICI_SC[2 + p];
    const cm = { nombre: 'Caminata en varias direcciones', obj: 'Marcha lenta en un lugar parejo: adelante, atrás y de costado.', run: [25, "25' de caminata a paso firme"],
      recs: [rec('Ida y vuelta en retroceso, caminando', 1, 6, 1, '30 s', 'Paso corto y mirando por encima del hombro; la ida y la vuelta van por la misma línea.', [tr('trote', 10, 25, 180), tr('atras', 10, 25)]),
        rec('Desplazamiento lateral, caminando', 1, 5, 2, '30 s', '5 m de costado hacia un lado y 5 m de vuelta, sin cruzar los pies.', [tr('trote', 5, 30, 180), tr('trote', 5, 30)])], rotulo: 'Día' };
    const trote = (x, k) => Object.assign({ rotulo: 'Carrera ' + (2 * p + k) }, x);
    return [diaCampo(trote(c1, 1), 'A', 1, ec, efCam), diaBici(bs[0], 'B'), diaCampo(cm, 'C', 2, ec, efCam), diaCampo(trote(c2, 2), 'D', 3, ec, efCam), diaBici(bs[1], 'E')];
  }


  // ---------- Plan de 8 semanas por etapas, con la carga controlada (tendinopatías) ----------
  // Tres etapas (semanas 1 a 3, 4 a 6 y 7 a 8) que se arman con las reglas de cada etapa de la condición. Cada semana cambia UNA sola cosa (el tiempo, el impacto o la distancia) y el volumen
  // sube, se sostiene, baja y vuelve a subir. Pasar de etapa depende de los criterios de la etapa anterior, no de la fecha: si no se cumplen, se repite la etapa.
  const CON_ETAPAS = ['tend_aquiles', 'tend_rotuliana', 'tend_gluteo'];
  const MIN_ETAPAS = [60, 65, 65, 70, 70, 65, 75, 80];   // minutos mínimos por sesión, semana a semana (entrada en calor y vuelta a la calma incluidas)
  const MAX_TROTE = [0, 0, 0, 8, 10, 10, 14, 16];   // minutos de trote por sesión (dos sesiones con trote por semana): el trote sube de a poco aunque la sesión dure más
  const BLOQUES_8 = [
    { etapa: 1, semanas: 3, agenda: ['Caminata / Trekking', 'Ciclismo de Ruta', 'Caminata / Trekking', 'Ciclismo de Ruta', 'Caminata / Trekking'], fijos: [0.85, 0.95, 0.95] },
    { etapa: 2, semanas: 3, agenda: ['', 'Ciclismo de Ruta', '', 'Caminata / Trekking', ''], fijos: [0.55, 0.57, 0.52], escs: [0, 1, 1], minTrote: 40 },
    // la etapa 3 sigue con caminata y trote (un escalón más de trote por semana): pasar de bloques cortos a correr seguido sería un salto de carga
    { etapa: 3, mec: 2, semanas: 2, agenda: ['', 'Ciclismo de Ruta', '', 'Ciclismo de Ruta', ''], fijos: [0.58, 0.63], escs: [2, 3], minTrote: 42 }];
  const ROTULOS_8 = ['arrancamos con caminata y bici, sin trote', 'cambia solo el tiempo', 'se sostiene: mismo tiempo que la semana anterior', 'cambia solo el impacto: primeros bloques de caminata y trote',
    'cambia solo el tiempo de trote', 'se sostiene y aflojamos un poco: reevaluación al final', 'si la reevaluación lo habilita, cambia solo el tiempo', 'cambia solo el tiempo de la salida larga'];
  const NOMBRES_8 = { 1: 'tendón y base, sin correr', 2: 'vuelta gradual a correr', 3: 'progresión de volumen' };
  function armarPorEtapas(op) {
    const c = CONDICIONES[op.condicion];
    let desde = 0, base = null;
    const cuerpo = [], semanas = [], sesiones = [];
    const conNota = (L, ini, fin, texto) => {
      let i = -1;
      for (let j = ini; j < fin; j++) if (/^NOTA \|/.test(L[j])) i = j;
      if (i >= 0) { L[i] = L[i] + ' · ' + texto; return; }
      for (let j = ini; j < fin; j++) if (/^(ALT|AF) \|/.test(L[j])) { L.splice(j, 0, 'NOTA | ' + texto); return; }
      L.splice(fin, 0, 'NOTA | ' + texto);
    };
    BLOQUES_8.forEach((b, i) => {
      const et = c.etapas[b.etapa - 1];
      const sub = normalizar(Object.assign({}, op, { porEtapas: false, etapa: b.mec || b.etapa, semanas: b.semanas, agenda: b.agenda, seed: op.seed + i, fase: 'base', intensidad: 'suave', deporte: 'Running', dias: 5, preferidas: [] }));
      sub.fijos = b.fijos; sub.escs = b.escs || null; sub.minTrote = b.minTrote || 0; sub.minSes = MIN_ETAPAS.slice(desde, desde + b.semanas); sub.maxTrote = MAX_TROTE.slice(desde, desde + b.semanas);
      const r = armarPlan(sub), L = r.txt.split('\n'), iSem = L.findIndex(x => /^# SEMANA /.test(x));
      if (!base) base = L.slice(0, iSem);
      const W = L.slice(iSem).map(x => x.replace(/^# SEMANA (\d+)( \| [^|]*\| )(.*)$/, (m, n, mid) => '# SEMANA ' + (Number(n) + desde) + mid + ((Number(n) === 1 ? 'Etapa ' + b.etapa + ' de 3, ' + NOMBRES_8[b.etapa] + ': ' : '') + ROTULOS_8[Number(n) + desde - 1])));
      const dias = W.map((x, j) => (/^DIA \|/.test(x) ? j : -1)).filter(j => j >= 0), ult = dias[dias.length - 1];
      conNota(W, ult, W.length, (i === 2 ? 'Criterio de seguimiento: ' : 'Para pasar a la etapa siguiente: ') + et.pasa + (i === 2 ? ' Las carreras largas se deciden con el kinesiólogo.' : ' Si no se cumple, se repite esta etapa.') + (i === 1 ? ' Reevaluación al final de esta semana.' : ''));
      cuerpo.push(W.join('\n'));
      r.semanas.forEach(s => semanas.push(Object.assign({}, s, { n: s.n + desde })));
      r.sesiones.forEach(s => sesiones.push(Object.assign({}, s, { semana: s.semana + desde })));
      desde += b.semanas;
    });
    const k = base.findIndex(x => /^OJO \|/.test(x));
    const extra = ['seguimiento diario: anotá la rigidez de la mañana, el dolor durante la sesión y el dolor del día siguiente; si al día siguiente está peor que antes, la sesión siguiente baja',
      'un solo cambio por semana: el tiempo, el impacto o la distancia, nunca dos juntos', 'se pasa de etapa por criterios, no por fecha', 'el dolor no alcanza como único indicador: la carga la fija el plan y el dolor es una señal de alarma',
      'lo que hagas por fuera del plan (bici de más, carrera, entrenamiento libre) se suma a la carga: avisalo antes de la sesión', 'la fuerza del tendón y del pie va por tu plan de kinesiología o de sala: acá no va'];
    if (k >= 0) base[k] = base[k] + ' | ' + extra.join(' | ');
    return { txt: base.concat(cuerpo).join('\n'), titulo: titulo(op), opciones: op, semanas: semanas, sesiones: sesiones, etiquetas: etiquetasDe(op).concat(['Plan por etapas con la carga controlada']), profe: profeDe(Object.assign({}, op, { etapa: 1 })), diseno: disenoDe(op) };
  }

  function armarProfesional(op) {
    const sc = op.sinCorrer, cr = CONDICIONES.retorno, L = ['# BASES', lin('EC', sc ? 'Caminata rápida y movilidad' : 'Caminata rápida y trote suave', 'carreras progresivas antes de los recorridos'), lin('AF', 'Trote muy suave o caminando'),
      ...(sc ? [      lin('OJO', 'VERDE, avanzás: dolor 0 a 2 sobre 10 que se va dentro de las 24 h y sin hinchazón a la mañana siguiente', 'AMARILLO, repetís la sesión: dolor 3 o 4, o una molestia que sigue al otro día sin hinchazón',
        'ROJO, frenás y avisás: dolor 5 o más, hinchazón, bloqueo o falla de la rodilla', 'antes de la primera sesión: caminar 30 minutos seguidos sin dolor ni hinchazón',
        'todavía no se corre: las semanas 1 y 2 son de caminata y bici; el trote empieza en la semana 3, solo sin derrame ni dolor y con el visto bueno del kinesiólogo',
        'el porcentaje de los dibujos es de tu velocidad máxima percibida: primero ángulos abiertos y lentos; después más velocidad y más ángulo, nunca las dos cosas juntas', 'en las vueltas de 180° se va y se vuelve por la misma línea',
        'semana tipo: día A caminata o carrera, B bici, C caminata en varias direcciones o trote continuo, D caminata larga o carrera, E bici o trote suave; entre las dos sesiones de carrera, al menos un día de diferencia',
        'los saltos y la pliometría no van en este plan: se trabajan en la sala, con control del aterrizaje, con su propio plan',
        'el trabajo de sala sigue con su propio plan y no va acá: conviene que la sesión de cancha no caiga el día siguiente a la sala de piernas',
        'este plan es solo la parte de caminata, carrera y bici: el contacto, los remates y el juego con el equipo los habilita tu kinesiólogo junto con tu preparador')] : [
      lin('OJO', 'VERDE, avanzás: dolor 0 a 2 sobre 10 que se va dentro de las 24 h y sin hinchazón a la mañana siguiente', 'AMARILLO, repetís la sesión: dolor 3 o 4, o una molestia que sigue al otro día sin hinchazón',
        'ROJO, frenás y avisás: dolor 5 o más, hinchazón, bloqueo o falla de la articulación o un tirón en el muslo', 'antes de la primera sesión: correr 30 minutos seguidos sin dolor ni molestia a las 24 horas',
        'el porcentaje de los dibujos es de tu velocidad máxima percibida: primero ángulos abiertos y lentos; después más velocidad y más ángulo, nunca las dos cosas juntas', 'en las vueltas de 180° se va y se vuelve por la misma línea',
        'semana tipo: día A cancha, B bici, C tempo o trote continuo, D cancha, E intermitente o fondo; entre las dos sesiones de cancha, al menos un día de diferencia',
        'el trabajo de sala sigue con su propio plan y no va acá: conviene que la sesión de cancha no caiga el día siguiente a la sala de piernas',
        'este plan es solo la parte de carrera y bici: el contacto, los remates y el juego con el equipo los habilita tu kinesiólogo junto con tu preparador')])];
    const semanas = [], sesiones = [], tabla = [];
    for (let w = 1; w <= 8; w++) {
      const dias = diasPro(w, sc), b = Math.floor((w - 1) / 2);
      L.push('', '# SEMANA ' + w + ' | ' + horas(dias.reduce((a, d) => a + d.total, 0)) + ' | ' + (w % 2 === 1 ? 'Bloque ' + (b + 1) + ' de 4, ' + (sc ? NOMBRES_BLOQUE_SC : NOMBRES_BLOQUE)[b].toLowerCase() + ': ' : '') + (sc ? ROTULOS_SC : ROTULOS_PRO)[w - 1]);
      dias.forEach((d, i) => {
        let ls = d.lineas.slice();
        if (i === 3 && w % 2 === 0) {   // al final del bloque, el criterio para seguir
          const CRITERIOS_SC = ['Para empezar a trotar (semana 3): camina 30 minutos seguidos sin dolor ni hinchazón y sin derrame a la mañana siguiente; el visto bueno para trotar lo da el kinesiólogo. Si no se cumple, se repite este bloque.',
            'Para pasar a los cambios de dirección: trota 20 minutos seguidos sin dolor ni derrame, y la fuerza de la pierna operada sigue subiendo en su plan de sala. Si no se cumple, se repite este bloque.',
            'Reevaluación al terminar el bloque (saltos, perímetros, movilidad, escala de confianza y dinamometría): el bloque siguiente empieza solo si no hay derrame ni dolor y la fuerza y los saltos de la pierna operada llegan al criterio de alta (90 a 93 % de la otra pierna). Si no, se repite este bloque.',
            'Criterio de alta: ' + cr.etapas[4].pasa + ' Antes del alta, test 505. Fuera de este plan: pasadas a máxima velocidad, cambios de dirección ante una señal (reaccionar, no memorizar), duelos y juego con el equipo.'];
          const texto = sc ? CRITERIOS_SC[b] : (w === 8 ? 'Criterio de alta: ' + cr.etapas[4].pasa + ' Antes del alta, test 505. Fuera de este plan: cambios de dirección ante una señal (reaccionar, no memorizar), duelos y juego con el equipo.' : 'Para pasar al bloque siguiente: ' + cr.etapas[b].pasa + ' Si no se cumple, se repite este bloque.');
          const k = ls.findIndex(x => /^NOTA \|/.test(x)); ls[k] = ls[k] + ' · ' + texto;
        }
        L.push(...ls);
        const esBici = d.nombre === 'Bicicleta', anda = /^Caminata/.test(d.nombre), sinImpacto = esBici || anda || (sc && w <= 2);
        sesiones.push({ semana: w, indice: i, letra: 'ABCDE'[i], rol: esBici ? 'suave' : 'calidad', id: 'pro-' + (i + 1) + '-b' + (b + 1), nombre: d.nombre, dep: esBici ? 'Ciclismo de Ruta' : anda ? 'Caminata / Trekking' : FUTBOL, min: d.total,
          tags: sinImpacto ? (d.giros && !esBici ? ['marcha-variada'] : []) : ['impacto'].concat(d.giros ? ['cambios'] : [], d.nombre.indexOf('Pasada') >= 0 ? ['sprint'] : []), intens: esBici ? 'suave' : 'media' });
        if (d.recs.length) tabla.push({ semana: w, sesion: 'Día ' + 'ABCDE'[i], foco: d.nombre, metros: d.metros, giros: d.giros });
      });
      semanas.push({ n: w, total: dias.reduce((a, d) => a + d.total, 0), sesiones: 5, descarga: false });
    }
    const diseno = [{ id: 'progresion-cancha', tema: 'Cómo progresa el retorno al campo', texto: 'Cuatro bloques de dos semanas. Dentro de un bloque sube la velocidad o las repeticiones; al pasar de bloque se cierra el ángulo o se acorta la frenada, nunca las dos cosas juntas. Cada bloque se habilita por criterios de dolor y derrame, no por el calendario.',
      base: ['Dos\'Santos T. y col. Sports Medicine 2018: el ángulo y la velocidad de entrada determinan la carga del cambio de dirección; progresar de cortes abiertos a cerrados.', 'Harper D. y col. Sports Medicine 2022: la desaceleración exige fuerzas altas y se entrena aparte.',
        'Buckthorpe M. y col. JOSPT 2019: rehabilitación en campo por etapas (movimiento, condición, gesto deportivo y carga).', 'Taberner M. y col. Br J Sports Med 2019: progresar la rehabilitación con el continuo control-caos.', 'Ardern C. y col. Br J Sports Med 2016: consenso sobre la vuelta al deporte.']},
      { id: 'criterio-profesional', tema: 'Criterio profesional, no evidencia', texto: 'Los metros, repeticiones, porcentajes, pausas y cortes del semáforo de este plan son una propuesta para que la ajustes: ningún estudio fija esos números para el caso. Las citas están escritas de memoria: confirmalas.', base: [] }];
    return { txt: L.join('\n'), titulo: titulo(op), opciones: op, semanas: semanas, sesiones: sesiones, etiquetas: etiquetasDe(op).concat(['Retorno profesional al campo', '5 sesiones por semana · una de bici']), profe: profeDe(Object.assign({}, op, { etapa: 1 })), diseno: diseno, tabla: tabla };
  }

  function armarPlan(op) {
    const k = NIVELES.indexOf(op.nivel);
    const cond = op.condicion ? CONDICIONES[op.condicion] : null, et = cond ? cond.etapas[op.etapa - 1] : null;
    const deportes = op.agenda.map(a => a || op.deporte), esRun = deportes.some(corre), personalizada = op.agenda.some(Boolean);   // si algún día se corre, la política de las condiciones y del principiante rige para esos días
    // lo que se puede pedir como máximo
    let tope = { suave: 'suave', mixta: 'media', exigente: 'alta' }[op.intensidad];
    const bajar = c => { if (ORDEN[c] < ORDEN[tope]) tope = c; };
    if (k === 0) bajar('media');
    if (op.fase === 'base') bajar('media');
    if (op.fase === 'transicion') bajar('suave');
    if (et) bajar(et.maxIntens);
    const evitar = et ? et.evitar : [];
    const pol = et ? (esRun ? et.running : 'libre') : (esRun && k === 0 ? 'principiante' : 'libre');
    const trotes = pol === 'caminata-trote' ? (et.trotes || 2) : (pol === 'principiante' ? Math.min(3, Math.ceil(op.dias / 2)) : 0);
    const base = BASE_DEP[(pol === 'no' && deportes.every(corre)) || new Set(deportes).size > 1 ? 'Caminata / Trekking' : (deportes[0] === 'Día de pasos' ? 'Caminata / Trekking' : op.agenda[0] || op.deporte)];
    const L = [], semanas = [], sesiones = [], usos = {};
    const roles0 = rolesDe(op.dias, tope === 'suave' ? 'suave' : op.intensidad);

    // Las bases se escriben una vez, para este deporte
    L.push('# BASES');
    L.push('EC | ' + base.ecTxt.join(' | '));
    L.push('AF | ' + base.afTxt.join(' | '));
    const ojo = ['si algo molesta de una forma distinta a la de siempre, se corta ahí y se consulta', 'el ritmo es el de poder hablar de corrido: si no podés, bajalo'];
    if (et) et.pautas.forEach(p => ojo.push(p));
    if (deportes.some(d => d === FUTBOL)) ojo.push('este plan es solo la parte de carrera: el contacto, los remates y el juego con el equipo los habilita tu kinesiólogo junto con tu preparador');
    if (op.medida !== 'habla') {
      // la escala completa, una sola vez, para que la persona tenga las referencias a mano
      ojo.push('cómo medir el esfuerzo: ' + ['suave', 'sostenido', 'fuerte', 'maximo'].map(n => `${ESFUERZOS[n].nombre} (${esfuerzo(n)})`).join('; '));
    }
    if (op.medida === 'fc') {
      ojo.push(op.fcMax ? `las pulsaciones se calcularon con un pulso máximo de ${op.fcMax} por minuto: si el tuyo es otro, avisale al profe` : 'tu pulso máximo se estima restando a 208 el 70% de tu edad (a los 40 años: 208 menos 28, unas 180 pulsaciones) y puede errar en 10 pulsaciones');
      ojo.push('las pulsaciones son una guía y cambian con el calor, el sueño y el cansancio: si tomás medicación que modifica el pulso, guiate por el esfuerzo y el habla');
      if (deportes.some(d => d === 'Ciclismo de Ruta' || d === 'Ciclismo MTB' || d === 'Natación')) ojo.push('en bici las pulsaciones suelen dar entre 5 y 10 por debajo que corriendo, y en natación todavía menos: guiate sobre todo por cómo te sentís');
    }
    if (op.pasos) ojo.push('meta de pasos diarios: ' + op.pasos + '; son los días entre sesiones y se suman al entrenamiento');
    
    L.push('OJO | ' + ojo.join(' | '));

    // La meta de pasos por día sube de a poco (500 cada dos semanas, hasta un 50% más) y es la misma en la semana de descarga
    const pasosBase = op.pasos || [6000, 8000, 10000][k];
    const pasosDe = w => Math.min(Math.max(pasosBase, Math.round(pasosBase * 1.5 / 500) * 500), Math.round((pasosBase + 500 * Math.floor((w - 1) / 2)) / 500) * 500);
    let escPrev = -1;
    for (let w = 1; w <= op.semanas; w++) {
      const f = op.fijos ? op.fijos[w - 1] : factorSemana(op.fase, w, op.semanas), descarga = op.fijos ? false : esDescarga(op.fase, w);   // fijos: el volumen de cada semana lo fija el plan por etapas
      let esc = op.escs ? op.escs[w - 1] : Math.min(ESCALERA.length - 1, Math.floor(CARGA(w - 1) * 0.75));
      if (descarga && escPrev >= 0) esc = Math.max(0, escPrev - 1);
      escPrev = esc;
      const roles = roles0.map(r => (r === 'calidad' && tope === 'suave') ? 'suave' : r).map((r, i) => {
        const dep0 = op.agenda[i] || op.deporte, p = (op.preferidas[i] || []).map(PIEZAS).filter(x => x && x.deps.indexOf(dep0) >= 0 && !x.especial)[0];
        return p ? p.rol : r;   // si se pidió una sesión para ese día, el día toma su tipo (y su duración)
      });
      const deps = depsDeLaSemana(op, roles, pol, trotes);
      let total = 0, resto = 0;   // el redondeo a 5 minutos se reparte entre los días de la semana para que el total suba parejo
      const dias = roles.map((rol, i) => {
        const d = deps[i], dep = d.dep, b = BASE_DEP[dep];
        // la pieza: la de caminata-trote si toca, o la menos usada y que no se repita con la semana anterior en el mismo día
        let v;
        if (d.trote) v = PIEZAS('run-caminata-trote');
        else {
          const cand = V.filter(x => x.deps.indexOf(dep) >= 0 && !x.especial && x.nivelMin <= k && x.fases.indexOf(op.fase) >= 0 && x.desn.indexOf(op.desnivel) >= 0
            && ORDEN[x.intens] <= ORDEN[tope] && !x.tags.some(t => evitar.indexOf(t) >= 0));
          const de = r => cand.filter(x => x.rol === r);
          let c = de(rol); if (!c.length) c = de('suave'); if (!c.length) c = de('recup'); if (!c.length) c = cand;
          const pref = c.filter(x => (op.preferidas[i] || []).indexOf(x.id) >= 0);   // lo pedido para este día, si es seguro; si no, lo de siempre
          if (pref.length) c = pref;
          if (!c.length) c = V.filter(x => x.id === 'cam-firme');
          const previa = sesiones.length ? (sesiones.filter(s => s.semana === w - 1 && s.indice === i)[0] || {}).id : null;
          const arranque = mezcla(op.seed, w, i) % c.length;
          v = c.map((x, j) => ({ x, p: (usos[x.id] || 0) * 10 + (x.id === previa ? 100 : 0) + ((j - arranque + c.length) % c.length) })).sort((a, b2) => a.p - b2.p)[0].x;
        }
        usos[v.id] = (usos[v.id] || 0) + 1;
        const tabla = TIEMPOS[d.trote ? d.dep0 : dep] || TIEMPOS['Caminata / Trekking'];
        const ideal = tabla[rol][k] * f * (et ? et.factor : 1) + resto;
        let min = m5(ideal); resto = ideal - min;
        if (et && et.maxMin) min = Math.min(min, et.maxMin);
        if (op.minSes) min = Math.max(min, op.minSes[w - 1] + (i === roles.length - 1 ? 20 : 0));   // plan por etapas: sesiones de una hora o más, y la salida larga 20 minutos más
        if (d.trote && op.minTrote) min = Math.max(min, op.minTrote);   // para que los bloques de trote y caminata alcancen a repetirse
        const ecMin = d.trote ? BASE_DEP.Running.ec[0] : b.ec[0], afMin = d.trote ? BASE_DEP.Running.af[0] : b.af[0];
        min = Math.max(Math.max(20, Math.floor((ecMin + afMin + 10) / 5) * 5), min);   // como mínimo, entrada en calor, vuelta a la calma y 10 minutos de trabajo
        const bd = d.trote ? BASE_DEP.Running : b;
        const partes = v.gen(min - ecMin - afMin, { k, w, esc, fase: op.fase, pasos: pasosDe(w), maxTrote: op.maxTrote ? op.maxTrote[w - 1] : 0 });
        if (op.pasosCam && (dep === 'Caminata / Trekking' || v.camina) && !d.trote) {   // «unos 2200 pasos»: con unos 110 pasos por minuto de caminata a paso firme
          let g = 0; partes.forEach((x, j) => { if (x[0] > partes[g][0]) g = j; });
          if (partes[g][0] >= 10) partes[g] = [partes[g][0], partes[g][1] + ' (unos ' + Math.round(partes[g][0] * 110 / 100) * 100 + ' pasos)'];
        }
        total += min;
        const nota = (et && et.cadencia && v.tags.indexOf('impacto') >= 0) ? 'usá el metrónomo o la app: tu cantidad de pasos por minuto subida de 5 a 10%, con pasos cortos y livianos' : '';
        return { rol, v, min, ecMin, afMin, bd, partes, nota, dep: d.trote ? d.dep0 : dep };
      });
      const etiqueta = op.fase === 'transicion' ? 'volvemos con calma, sin apuro'
        : op.fase === 'puesta_a_punto' ? (w <= op.semanas - semanasDeTaper(op.semanas) ? 'trabajo específico, con todo el ritmo' : w === op.semanas ? 'última semana: poco volumen y buenas piernas para la prueba' : 'bajamos el volumen y mantenemos el ritmo')
          : descarga ? 'aflojamos para asimilar' : w === 1 ? (et ? 'arrancamos con cuidado' : 'arrancamos: acomodamos el cuerpo') : (w - 1) % 4 === 2 ? 'la semana más fuerte del mes' : 'sumamos de a poco';
      L.push('');
      L.push('# SEMANA ' + w + ' | ' + horas(total) + ' | ' + etiqueta);
      dias.forEach((s, i) => {
        const letra = String.fromCharCode(65 + i);
        L.push('DIA | ' + letra + ' | ' + s.min + "' | " + s.v.nombre);
        L.push('EC | ' + s.ecMin + "' | " + s.bd.ec[1]);
        s.partes.forEach(p => L.push('PR | ' + p[0] + "' | " + p[1]));
        if (s.nota) L.push('NOTA | ' + s.nota);
        L.push('ALT | ' + s.bd.alt);
        L.push('AF | ' + s.afMin + "' | " + s.bd.af[1]);
        sesiones.push({ semana: w, indice: i, letra, rol: s.rol, id: s.v.id, nombre: s.v.nombre, dep: s.dep, min: s.min, tags: s.v.tags.slice(), intens: s.v.intens });
      });
      semanas.push({ n: w, total: total, sesiones: dias.length, descarga: descarga });
    }
    return { txt: L.join('\n'), titulo: titulo(op), opciones: op, semanas: semanas, sesiones: sesiones, etiquetas: etiquetasDe(op), profe: profeDe(op), diseno: disenoDe(op) };
  }

  // Las cuatro referencias de esfuerzo ya armadas (con las pulsaciones de esta persona), para usarlas fuera de la biblioteca, por ejemplo en el pedido a la IA
  function escalaEsfuerzo(medida, fcMax) {
    const m0 = ESF.medida, f0 = ESF.fcMax;
    ESF.medida = ['habla', 'rpe', 'fc'].indexOf(medida) >= 0 ? medida : 'habla';
    ESF.fcMax = Number(fcMax) >= 100 && Number(fcMax) <= 230 ? Math.round(Number(fcMax)) : 0;
    try { return ['suave', 'sostenido', 'fuerte', 'maximo'].map(n => ({ nombre: ESFUERZOS[n].nombre, texto: esfuerzo(n) })); } finally { ESF.medida = m0; ESF.fcMax = f0; }
  }

  function titulo(op) {
    op = normalizar(op);
    if (op.porEtapas) return CONDICIONES[op.condicion].nombre + ' · plan de 8 semanas por etapas con la carga controlada · 5 sesiones por semana';
    if (op.profesional) return op.sinCorrer ? 'Retorno profesional al campo, todavía sin correr · ' + op.deporte + ' · 8 semanas · 5 sesiones por semana (con bici)' : 'Retorno profesional al campo · ' + op.deporte + ' · 8 semanas · 5 sesiones por semana (4 de carrera y 1 de bici)';
    const c = op.condicion ? ' · ' + CONDICIONES[op.condicion].nombre + ' (etapa ' + op.etapa + ')' : '';
    const ag = op.agenda.some(Boolean) ? ' · día a día: ' + op.agenda.map(a => a || op.deporte).join(', ') : '';
    return [op.deporte, op.nivel, nombreDe(FASES, op.fase), op.semanas + ' semanas', op.dias + ' días por semana'].join(' · ') + ag + c;
  }
  function etiquetasDe(op) {
    const e = [op.deporte, op.nivel, nombreDe(FASES, op.fase), nombreDe(OBJETIVOS, op.objetivo), 'Intensidad ' + nombreDe(INTENSIDADES, op.intensidad).toLowerCase(), 'Desnivel: ' + nombreDe(DESNIVELES, op.desnivel).toLowerCase(), op.dias + ' días', op.semanas + ' semanas'];
    if (op.agenda.some(Boolean)) e.push('Día a día: ' + op.agenda.map(a => a || op.deporte).join(', '));
    if (op.condicion) e.push(CONDICIONES[op.condicion].nombre);
    return e;
  }
  // Qué evidencia de diseño aplica a este plan (para el profe)
  function disenoDe(op) {
    return EVIDENCIA.filter(e => (e.id !== 'taper' || op.fase === 'puesta_a_punto') && (e.id !== 'esfuerzo' || op.medida !== 'habla')).map(e => ({ id: e.id, tema: e.tema, texto: e.texto, base: e.base.slice() }));
  }
  // Lo que se le muestra al profe (nunca al socio): en qué se apoya, cuándo derivar y cuándo pasar a la etapa siguiente
  function profeDe(op) {
    if (!op.condicion) return null;
    const c = CONDICIONES[op.condicion], e = c.etapas[op.etapa - 1];
    return { condicion: op.condicion, nombre: c.nombre, zona: c.zona, resumen: c.resumen, etapa: op.etapa, etapaNombre: e.nombre, pasa: e.pasa, base: c.base.slice(), banderas: c.banderas.slice() };
  }

  // Cuánto se cambió un plan respecto del original (0-100): líneas que ya no están sobre el total. Sirve para recordarle al profe que lo personalice.
  function porcentajeEditado(original, editado) {
    const a = String(original || '').split('\n').map(x => x.trim()).filter(Boolean), b = String(editado || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (!a.length) return b.length ? 100 : 0;
    let prev = new Array(b.length + 1).fill(0);
    for (let i = 1; i <= a.length; i++) {
      const cur = [0];
      for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
      prev = cur;
    }
    const comunes = prev[b.length];
    return Math.round(100 * (1 - comunes / Math.max(a.length, b.length)));
  }

  // ---------- Para la pantalla de la biblioteca ----------
  function facetas() {
    return { deportes: DEPORTES.slice(), fases: FASES.map(x => x.slice()), niveles: NIVELES.slice(), objetivos: OBJETIVOS.map(x => x.slice()), intensidades: INTENSIDADES.map(x => x.slice()),
      desniveles: DESNIVELES.map(x => x.slice()), dias: [3, 4, 5], semanas: [4, 8, 12], condiciones: CND.lista(), etiquetasDeSesion: Object.assign({}, ETIQUETAS) };
  }
  // Planes modelo que cumplen los filtros (todos los campos son opcionales). Se arman recién cuando se abren: acá solo se listan sus variables.
  function listar(f, limite) {
    f = f || {};
    const out = [], tope = limite || 60, uno = x => (x === undefined || x === '' ? null : x);
    const pide = (v, lista) => (uno(v) ? [v] : lista);
    for (const deporte of pide(f.deporte, DEPORTES)) for (const nivel of pide(f.nivel, NIVELES)) for (const fase of pide(f.fase, FASES.map(x => x[0])))
      for (const objetivo of pide(f.objetivo, OBJETIVOS.map(x => x[0]))) for (const desnivel of pide(f.desnivel, (deporte === 'Natación' || deporte === 'En casa') ? ['plano'] : DESNIVELES.map(x => x[0])))
        for (const dias of pide(f.dias, [3, 4, 5])) for (const semanas of pide(f.semanas, [4, 8, 12])) {
          if (out.length >= tope) return out;
          const o = { deporte, nivel, fase, objetivo, desnivel, dias: Number(dias), semanas: Number(semanas), condicion: f.condicion || '', etapa: f.etapa || 0, intensidad: f.intensidad };
          const n = normalizar(o);
          out.push({ opciones: n, titulo: titulo(n) + ' · ' + nombreDe(OBJETIVOS, n.objetivo).toLowerCase() + ' · ' + nombreDe(DESNIVELES, n.desnivel).toLowerCase(), etiquetas: etiquetasDe(n) });
        }
    return out;
  }

  // ---------- Elegir según la necesidad ----------
  // La IA no escribe el plan: elige de esta biblioteca (condición, etapa, deporte y qué sesión va cada día) con un pedido corto, y el algoritmo lo arma.
  // Si la IA no responde, el mismo pedido lo resuelve un criterio por palabras. Lo elegido nunca saltea los filtros de seguridad de la etapa.
  const sinTildes = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const DEP_DE_SOCIO = { 'Running': 'Running', 'Trail Running': 'Trail Running', 'Ciclismo de Ruta': 'Ciclismo de Ruta', 'Ciclismo MTB': 'Ciclismo MTB', 'Natación': 'Natación', 'Caminata / Trekking': 'Caminata / Trekking',
    'Spinning': 'Ciclismo de Ruta', 'Spinning / Indoor': 'Ciclismo de Ruta', 'Triatlón': 'Running', 'Duatlón': 'Running', 'Atletismo de Campo': 'Running', 'Remo': 'Caminata / Trekking', 'Esquí de Fondo': 'Caminata / Trekking',
    'Deportes de Combate': 'Caminata / Trekking', 'Handball': FUTBOL, 'Squash': FUTBOL, 'Béisbol / Sóftbol': FUTBOL, 'Patín': 'Caminata / Trekking', 'Golf': 'Caminata / Trekking', 'Gimnasia': 'Caminata / Trekking',
    'Escalada': 'Caminata / Trekking', 'Surf / SUP': 'Caminata / Trekking', 'Kayak': 'Caminata / Trekking', 'Snowboard': 'Caminata / Trekking', 'Fútbol': FUTBOL, 'Rugby': FUTBOL, 'Hockey': FUTBOL, 'Basketball': FUTBOL, 'Voley': FUTBOL, 'Tenis': FUTBOL, 'Pádel': FUTBOL };
  // lo que dice el texto del profe o de la ficha → condición (en orden: lo más específico y lo que más cuida, primero)
  const PALABRAS = [
    ['lca', /\blca\b|cruzado/], ['menisco', /menisc/], ['isquios', /isquio|hamstring|parte (de atras|posterior) del muslo|desgarro de muslo/], ['tobillo', /esguince|torcedura|tobillo/],
    ['tend_aquiles', /aquiles/], ['tend_rotuliana', /rotuliana|rodilla del saltador/], ['tend_gluteo', /gluteo|trocant|bursitis/], ['fascitis', /fascitis|plantar/],
    ['banda', /iliotibial|\bbit\b/], ['mtss', /mtss|periostitis|canillitas|tibial|shin ?splint/], ['sfp', /patelofemoral|rotula|condromalacia|dolor anterior de (la )?rodilla|rodilla de corredor/], ['lumbalgia', /lumbalg|lumbar|espalda baja|ciatic/],
  ];
  const RETORNO = /retorno|volver a (jugar|la cancha|entrenar con (el equipo|el grupo))|vuelta a la cancha|vuelta al deporte|alta deportiva/;
  // etapa por defecto de cada escalón, y cuánto dura el plan: lo más cuidadoso cuando no hay datos
  const DIAS_ETAPA = [3, 4, 4, 4, 5], SEM_ETAPA = [4, 4, 6, 6, 8];

  function opcionesDe(condicion, etapa, deporte, aj) {
    aj = aj || {};
    const c = CONDICIONES[condicion], n = c ? clamp(1, c.etapas.length, Math.round(Number(etapa) || 1)) : 0;
    const tardio = condicion === 'retorno' && n >= 3;
    return normalizar(Object.assign({ deporte: deporte, condicion: condicion || '', etapa: n, nivel: 'Principiante', fase: tardio ? 'construccion' : 'base', objetivo: tardio ? 'rendimiento' : 'salud', intensidad: condicion === 'retorno' && n >= 4 ? 'exigente' : undefined,   // las pasadas a máxima velocidad piden poder trabajar fuerte
      dias: n ? DIAS_ETAPA[Math.min(n, 5) - 1] : 4, semanas: n ? SEM_ETAPA[Math.min(n, 5) - 1] : 8 }, aj));
  }

  function recomendar(p) {
    p = p || {};
    const t = sinTildes(p.texto), motivo = [];
    let cond = '';
    for (const [id, re] of PALABRAS) if (re.test(t)) { cond = id; break; }
    const corriendo = /(ya|esta)\s+(corre|trota|trotando|corriendo)|trota sin dolor|corre sin dolor|sin dolor al (correr|trotar)/.test(t);
    if (RETORNO.test(t) && (!cond || corriendo)) cond = 'retorno';
    const dep = DEP_DE_SOCIO[p.deporte] || (cond === 'retorno' ? FUTBOL : 'Running');
    let etapa = 1;
    if (cond) {
      const operado = /oper|cirug|post ?op|reconstruc|sutura/.test(t), alta = /alta (del |de la |de )?(kine|kinesi|medic|cirujan|traumat)|autoriz/.test(t);
      if (corriendo) etapa = cond === 'retorno' ? 2 : 3;
      if (cond === 'retorno' && /cambios? de direccion|giros?|frenadas?/.test(t)) etapa = 3;
      if (cond === 'retorno' && /sprint|velocidad maxima|pasadas/.test(t)) etapa = 4;
      if (!operado && /sin dolor|sin molestias|ya camina bien|camina sin dolor/.test(t)) etapa = Math.max(etapa, 2);
      if (operado && !alta && cond !== 'retorno') etapa = Math.min(etapa, 2);   // después de una cirugía no se salta a correr sin el alta
      motivo.push('Por lo que contás, la necesidad parece ser «' + CONDICIONES[cond].nombre + '»' + (etapa === 1 ? ': se arranca por la etapa más cuidadosa, que se sube cuando se cumplan los criterios.' : ' en la etapa ' + etapa + '.'));
    } else motivo.push('No se detectó una lesión o condición: se arma un plan general para el deporte del socio.');
    const aj = {};
    ['nivel', 'dias', 'semanas', 'objetivo'].forEach(k => { if (p[k]) aj[k] = p[k]; });
    return { opciones: opcionesDe(cond, etapa, dep, aj), motivo: motivo.join(' '), origen: 'reglas' };
  }

  // Las sesiones del deporte, en lista corta, para que la IA elija por código
  function sesionesDe(dep) { return V.filter(v => v.deps.indexOf(dep) >= 0 && !v.especial).map(v => v.id + ' · ' + v.rol + ' · ' + v.intens + ' · ' + v.nombre); }

  function mensajesSeleccion(p) {
    p = p || {};
    const dep = DEP_DE_SOCIO[p.deporte] || 'Running';
    const conds = Object.keys(CONDICIONES).map(id => id + ': ' + CONDICIONES[id].nombre + ' [' + CONDICIONES[id].etapas.map((e, i) => (i + 1) + '=' + e.nombre.replace(/^Etapa \d · /, '')).join('; ') + ']');
    const sistema = [
      'Sos un asistente de un club deportivo y ELEGÍS un plan de una biblioteca cerrada para un socio. No escribís el plan: elegís códigos de las listas y la biblioteca lo arma.',
      'Respondé únicamente un objeto JSON, sin texto antes ni después, con estas claves:',
      '"condicion": código de la lista de condiciones, o "" si no hay lesión ni condición.',
      '"etapa": número de etapa de esa condición (0 si no hay condición). Si falta información, elegí la etapa más cuidadosa; con dolor en reposo, dolor de noche, bloqueo, fiebre o pérdida de fuerza, la etapa 1.',
      '"deporte": el deporte habitual del socio, tal como figura en el pedido; solo si no figura, uno de la lista de deportes. La actividad principal del socio no se cambia.',
      '"nivel": Principiante, Intermedio o Avanzado.',
      '"dias": de 2 a 6. "semanas": de 4 a 12. "objetivo": salud, base, rendimiento o competencia.',
      '"sesiones": una lista por día de entrenamiento (A, B, C…), cada una con 1 a 3 códigos de la lista de sesiones, de modo que los días fuertes queden separados por días suaves y el día largo vaya al final. Si elegís un deporte distinto al de la lista de sesiones, dejá "sesiones" vacío.',
      '"motivo": una frase corta, para el profe, que explique la elección.',
      'Usá solo códigos que figuren en las listas.',
      '', 'CONDICIONES', conds.join('\n'), '', 'DEPORTES', DEPORTES.join(' · '), '', 'SESIONES DE ' + dep.toUpperCase() + ' (código · tipo · intensidad · nombre)', sesionesDe(dep).join('\n'),
    ].join('\n');
    const usuario = ['Socio: nivel ' + (p.nivel || 'sin dato') + (p.edad ? ', ' + p.edad + ' años' : '') + ', deporte habitual: ' + (p.deporte || 'sin dato') + '.',
      'Qué necesita según el profe: «' + String(p.texto || '').slice(0, 500) + '».', p.dias ? 'Días por semana pedidos: ' + p.dias + '.' : '', p.semanas ? 'Semanas pedidas: ' + p.semanas + '.' : ''].filter(Boolean).join('\n');
    return [{ role: 'system', content: sistema }, { role: 'user', content: usuario }];
  }

  // Lo que contestó la IA, ya revisado: lo que no existe se descarta y lo que cuida (una lesión que el texto nombra) manda sobre lo que elija la IA
  function interpretarSeleccion(texto, p) {
    const a = String(texto || ''), i = a.indexOf('{'), j = a.lastIndexOf('}');
    if (i < 0 || j <= i) return null;
    let r; try { r = JSON.parse(a.slice(i, j + 1)); } catch (e) { return null; }
    if (!r || typeof r !== 'object') return null;
    const reglas = recomendar(p), cond = CONDICIONES[r.condicion] ? r.condicion : '';
    let condicion = cond, etapa = cond ? Number(r.etapa) || 1 : 0;
    if (!cond && reglas.opciones.condicion) { condicion = reglas.opciones.condicion; etapa = reglas.opciones.etapa; }   // el texto nombra una lesión y la IA no la vio
    const deporte = (p && DEP_DE_SOCIO[p.deporte]) || (DEPORTES.indexOf(r.deporte) >= 0 ? r.deporte : reglas.opciones.deporte);   // la actividad principal del socio manda
    const aj = { preferidas: Array.isArray(r.sesiones) ? r.sesiones : [] };
    if (NIVELES.indexOf(r.nivel) >= 0) aj.nivel = r.nivel; else if (p && p.nivel) aj.nivel = p.nivel;
    if (Number(r.dias) >= 2 && Number(r.dias) <= 6) aj.dias = Number(r.dias);
    if (Number(r.semanas) >= 4 && Number(r.semanas) <= 12) aj.semanas = Number(r.semanas);
    if (OBJETIVOS.some(x => x[0] === r.objetivo)) aj.objetivo = r.objetivo;
    if (!condicion && !r.deporte && !aj.preferidas.length) return null;
    return { opciones: opcionesDe(condicion, etapa, deporte, aj), motivo: String(r.motivo || '').slice(0, 300), origen: 'ia' };
  }

  // Para la pantalla: cada condición con sus etapas y qué cambia en cada una
  const dice = e => ({ no: 'No se corre: los días de carrera pasan a caminata y bici.', 'caminata-trote': 'Caminata y trote alternados.', suave: 'Trote continuo y suave.', libre: 'Se corre sin restricciones propias de la lesión.' }[e.running])
    + ' Intensidad hasta ' + { suave: 'suave', media: 'media', alta: 'alta' }[e.maxIntens] + (e.maxMin ? ', sesiones de hasta ' + e.maxMin + ' minutos' : '') + '.'
    + (e.evitar.length ? ' Se evita: ' + e.evitar.map(t => ETIQUETAS[t]).filter(Boolean).join(', ') + '.' : '');
  function catalogo() {
    return CND.lista().map(c => ({ id: c.id, nombre: c.nombre, zona: c.zona, resumen: CONDICIONES[c.id].resumen,
      etapas: CONDICIONES[c.id].etapas.map((e, i) => ({ n: i + 1, nombre: e.nombre.replace(/^Etapa \d · /, ''), dice: dice(e), previa: i ? CONDICIONES[c.id].etapas[i - 1].pasa : '' })) }));
  }


  // ---------- Plantillas por lesión ----------
  // Cada etapa de cada condición tiene plantillas ya armadas: un ESTILO (todo caminando, todo en bici, alternado, variada, para la casa, trote o cancha) y una forma
  // de MEDIR (habla, pasos de cada caminata, pulsaciones o podómetro con meta de pasos por día). Se combinan en el momento y se personalizan después.
  const ESTILOS = {
    caminando: ['Todo caminando', 'Todos los días caminando: se progresa por tiempo y ritmo.'],
    bici: ['Todo en bici', 'Todos los días en bici, con cambios de ritmo suaves.'],
    alternado: ['Caminata y bici alternadas', 'Un día caminata y otro bici, de manera alternada.'],
    variada: ['Caminata variada', 'Caminata con tramos hacia atrás y de costado, alternada con caminata común.'],
    casa: ['Plan para la casa', 'Todo dentro de la casa o el patio: caminata, marcha en el lugar y, si hay, bici fija.'],
    profesional: ['Retorno profesional en 8 semanas', 'Para un jugador: 5 sesiones por semana (4 de carrera y 1 de bici), recorridos dibujados con distancias, ángulos y velocidad, y tempos. Va en cuatro bloques con criterios para avanzar.'],
    profesionalsc: ['Retorno profesional, todavía sin correr', 'Para un jugador que todavía no corre (por ejemplo, a los 6 meses de una reconstrucción de ligamento): 2 semanas de caminata y bici, trote por intervalos desde la 3, y cambios de dirección recién en la 5, con reevaluación antes de los cortes de 90°.'],
    etapas8: ['Plan de 8 semanas por etapas', 'Tres etapas (tendón y base sin correr, vuelta gradual a correr y progresión de volumen), 5 sesiones por semana con bici y caminata, y un solo cambio por semana.'],
    trote: ['Caminata y trote', 'Para las etapas que ya habilitan trotar, con las pautas de la lesión.'],
    cancha: ['Carrera de cancha', 'Para fútbol, rugby y otros deportes de cancha: solo la parte de carrera, sin contacto.'],
  };
  const MEDICIONES = { habla: 'Solo con el habla y la sensación', pasos: 'Contando los pasos de cada caminata', fc: 'Con frecuencia cardíaca', podometro: 'Con podómetro: meta de pasos por día' };
  const META_PASOS = [4000, 5000, 6000, 7000, 8000];   // meta diaria sugerida por etapa; el profe la corrige

  function estilosDe(condicion, etapa) {
    const c = CONDICIONES[condicion];
    if (!c) return [];
    const e = c.etapas[clamp(1, c.etapas.length, Math.round(Number(etapa) || 1)) - 1];
    const l = CON_ETAPAS.indexOf(condicion) >= 0 && c.etapas.indexOf(e) === 0 ? ['caminando', 'bici', 'alternado', 'variada', 'casa', 'etapas8'] : condicion === 'retorno' ? ['cancha', 'trote'].concat(e && c.etapas.indexOf(e) === 0 ? ['profesional', 'profesionalsc'] : []) : ['caminando', 'bici', 'alternado', 'variada', 'casa'].concat(e.running !== 'no' ? ['trote'] : []);
    return l.map(id => ({ id: id, nombre: ESTILOS[id][0], dice: ESTILOS[id][1] }));
  }
  function plantilla(condicion, etapa, estilo, aj) {
    aj = aj || {};
    const c = CONDICIONES[condicion];
    if (!c || !ESTILOS[estilo]) return null;
    const n = clamp(1, c.etapas.length, Math.round(Number(etapa) || 1)), dias = clamp(2, 7, Math.round(Number(aj.dias) || DIAS_ETAPA[Math.min(n, 5) - 1]));
    const med = MEDICIONES[aj.medicion] ? aj.medicion : 'habla';
    if (estilo === 'etapas8') return opcionesDe(condicion, 1, 'Running', { porEtapas: true, nivel: aj.nivel || 'Intermedio', medida: med === 'fc' ? 'fc' : 'habla', fcMax: med === 'fc' && aj.fcMax ? aj.fcMax : 0 });
    if (estilo === 'profesional' || estilo === 'profesionalsc') return opcionesDe(condicion, 1, FUTBOL, { profesional: true, sinCorrer: estilo === 'profesionalsc', nivel: aj.nivel || 'Avanzado', medida: med === 'fc' ? 'fc' : 'habla', fcMax: med === 'fc' && aj.fcMax ? aj.fcMax : 0, objetivo: 'rendimiento' });
    const dep = { caminando: 'Caminata / Trekking', bici: 'Ciclismo de Ruta', alternado: 'Caminata / Trekking', variada: 'Caminata / Trekking', casa: 'En casa', trote: 'Running', cancha: FUTBOL }[estilo];
    let agenda = [], preferidas = [];
    if (estilo === 'alternado') agenda = Array.from({ length: dias }, (_, i) => (i % 2 === 0 ? 'Caminata / Trekking' : 'Ciclismo de Ruta'));
    const conPodometro = aj.medicion === 'podometro';
    if (estilo === 'alternado' && conPodometro) agenda = Array.from({ length: dias }, (_, i) => (i % 3 === 2 ? PASOS : (i % 3 === 0 ? 'Caminata / Trekking' : 'Ciclismo de Ruta')));   // caminata, bici y un día de pasos
    if (estilo === 'variada') preferidas = Array.from({ length: dias }, (_, i) => (i % 2 === 0 ? ['cam-multidireccion', 'cam-atras', 'cam-lateral'] : []));
    const o = { condicion: condicion, etapa: n, deporte: dep, dias: dias, semanas: aj.semanas || 8, nivel: aj.nivel || 'Principiante', preferidas: preferidas, medida: 'habla' };
    if (med === 'pasos') o.pasosCam = true;
    if (med === 'fc') { o.medida = 'fc'; if (aj.fcMax) o.fcMax = aj.fcMax; }
    if (med === 'podometro') {
      o.pasos = META_PASOS[Math.min(n, 5) - 1];
      if (estilo !== 'alternado') agenda = Array.from({ length: dias }, (_, i) => (i % 2 === 1 ? PASOS : ''));   // un día de por medio es «de pasos»: se mide con el podómetro del celular o del reloj
    }
    o.agenda = agenda;
    return opcionesDe(condicion, n, dep, o);
  }

  function piezas() { return V.map(v => ({ id: v.id, nombre: v.nombre, deps: v.deps.slice(), rol: v.rol, tags: v.tags.slice(), nivelMin: v.nivelMin, intens: v.intens, fases: v.fases.slice(), desn: v.desn.slice(), especial: !!v.especial, origen: v.origen || '' })); }

  const exportar = { ESTILOS, MEDICIONES, estilosDe, plantilla, FUTBOL, DEP_DE_SOCIO, opcionesDe, recomendar, mensajesSeleccion, interpretarSeleccion, catalogo, armar, normalizar, titulo, EVIDENCIA, ESFUERZOS, escalaEsfuerzo, AGENDA_OPCIONES, PASOS, etiquetasDe, porcentajeEditado, facetas, listar, piezas, DEPORTES, FASES, NIVELES, OBJETIVOS, INTENSIDADES, DESNIVELES, ETIQUETAS, CONDICIONES };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoBiblioteca = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
