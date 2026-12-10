// PulsoMOVE · Planes del club: planes ya escritos que se arman al instante, sin IA (Emanuel, 08/12/2026).
// El primero es la planificación de running de 2022 del club (22 microciclos con las dosis A, B y C), leída tal cual de la planilla
// (web/planificacion_2022.js, generada de «Planificación 2022.xlsx»). A, B y C son el MISMO plan en tres dosis, no tres planes: el profe elige
// la que corresponde a cada persona. Lo que sale es el plan de UN socio, en el formato de ficha del generador (BASES + SEMANA/DIA/EC/PR/AF),
// así que se dibuja, se imprime y se guarda igual que uno hecho con IA.
//
// Lo del profe no va adentro del plan del socio (REGLA_DESTINATARIO): sin nombres de microciclo, sin porcentajes de VAM, sin «ver abajo».
(function (raiz) {
  const DIAS = ['Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado', 'Domingo'];

  // Cómo se le cuenta cada tipo de semana al socio, en palabras comunes
  const ETIQUETA = {
    Ajuste: 'arrancamos: acomodamos el cuerpo',
    Control: 'seguimos y vemos cómo venís',
    Carga: 'sumamos trabajo',
    Choque: 'la semana más fuerte del mes',
    Descarga: 'aflojamos para asimilar lo trabajado',
    Descargar: 'aflojamos para asimilar lo trabajado',
    Mantenimiento: 'sostenemos lo ganado',
  };

  const sinTildes = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const mayus = t => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

  // Los renglones de la planilla se pegan en UNA línea: la ficha escribe el trabajo del día en una línea
  function limpiar(t, pie) {
    let s = String(t == null ? '' : t).replace(/\r/g, '').replace(/\s*⏎\s*/g, '\n');
    // lo que remite a la app o a la modalidad online era del contexto de la pandemia
    s = s.replace(/\(?\s*o pedir plan de fuerza por app\s*\w*\s*\)?/gi, '').replace(/\bdesde la app\b/gi, '').replace(/\bonline\b[^\n]*/gi, '');
    s = s.replace(/\(\s*presencial\s*\)/gi, '');
    // los porcentajes de VAM, zonas y ritmos técnicos son del profe: el socio lee «algo duro», «suave»
    s = s.replace(/\(?\s*\d{2,3}\s*%\s*(del\s*)?(ritmo\s*)?VAM\s*\)?/gi, '').replace(/\bTEST de la VAM\b/gi, 'Test de 2 km').replace(/\bRitmo VAM\b/gi, '').replace(/\bVAM\b/g, '');
    s = s.replace(/\(\s*zona\s*2\s*\)/gi, '').replace(/\bzona\s*2\b/gi, 'suave');
    // errores de tipeo y abreviaturas
    s = s.replace(/\bDrill(?:es|s)?\s+t[eé]cnicos?\b/gi, 'Ejercicios de técnica').replace(/\bDrill(?:es|s)?\b/gi, 'ejercicios de técnica');
    s = s.replace(/\bMov\.?\s*art\.?/gi, 'Movilidad articular').replace(/\bcircuto\b/gi, 'circuito').replace(/\bsauva\b/gi, 'suave');
    // los circuitos «de los 8», «0», «A», «B» son del terreno del club: acá queda un circuito de esa distancia
    s = s.replace(/\bver circuito\s*\((\d+)\s*m(?:ts)?\)/gi, 'un circuito de $1 m').replace(/\bver circuito\b/gi, 'el circuito');
    if (pie) s = s.replace(/\(ver abajo\)/gi, pie);
    s = s.replace(/\(?\s*ver\s+[^)\n]*abajo\s*\)?/gi, '').replace(/^vuelta del test$/gim, '');
    s = s.replace(/\b(?:como|de)\s+afloje\b/gi, 'de vuelta a la calma').replace(/\bafloje\b/gi, 'vuelta a la calma');
    // «3 x 3 1/2 cuestas» es «3 series de 3 cuestas y media»; «3 x 1/2 escalera» es «3 series de media escalera»
    s = s.replace(/(\d+)\s+1\/2\s+(cuestas?|escaleras?)\b/gi, '$1 $2 y media').replace(/\b1\/2\s+(cuestas?|escaleras?)\b/gi, 'media $1').replace(/(\d+)\s+(escaleras?)\s+y\s+medias\b/gi, '$1 $2 y media');
    s = s.replace(/\b(\d+)\s*(?:series\s*)?x\s*(\d+(?:\s*a\s*\d+)?\s+(?:cuestas?|escaleras?)|(?:\d+\s+)?medias?\s+(?:cuestas?|escaleras?)|\()/gi, '$1 series de $2').replace(/\bmedia\s+escaleras\b/gi, 'media escalera');
    // la pausa chica entre repeticiones (mP) y la grande entre series (MP)
    s = s.replace(/\b[mM]P:?\s*(\d+['’´]?)\s*[;\/]\s*[mM]P:?\s*(\d+['’´]?)/g, 'pausa corta de $1 entre repeticiones y pausa larga de $2 entre series')
      .replace(/(\d+['’´"]+)\s*mP\b/g, '$1 de pausa corta').replace(/(\d+['’´"]+)\s*MP\b/g, '$1 de pausa larga');
    // los ejercicios de fuerza en escalera, en palabras
    s = s.replace(/\bsalto\s+m[aá]x\.?\s+bipodal\b/gi, 'subiendo lo más rápido posible').replace(/\bsalto\s+reactivo\s+2\s+pies\b/gi, 'subiendo rápido, apenas tocando cada escalón')
      .replace(/\bs?salto\s+1\s+pie\b/gi, 'subiendo de a un escalón, alternando el pie de arranque').replace(/\ben\s+estocadas?\b/gi, 'a paso largo, de a dos escalones').replace(/\bfuerza\s+en\s+escaleras?\b/gi, 'Trabajo en escaleras').replace(/\brapido\b/gi, m => (m[0] === 'R' ? 'Rápido' : 'rápido')).replace(/\bm[aá]x\.?\s*vel\.?\b/gi, 'a máxima velocidad').replace(/\bc\/\s*pie\b/gi, 'con cada pie');
    // faltas de ortografía de la planilla
    s = s.replace(/\bprimiero\b/gi, 'primero').replace(/\bssalto\b/gi, 'salto').replace(/\bdinamicos\b/gi, 'dinámicos').replace(/\btecnica\b/gi, 'técnica')
      .replace(/\belongacion\b/gi, 'elongación').replace(/\bsegundo turno\b/gi, 'segundo turno').replace(/\bmax\b/gi, 'máx.');
    // GRITOS: «Continuo UNIFORME» se lee «Continuo uniforme»
    s = s.replace(/\b[A-ZÁÉÍÓÚÑ]{3,}\b/g, m => m.toLowerCase());
    // «Intensidad:(Duro)» → «Intensidad: duro»
    s = s.replace(/Intensidad:\s*\(([^)]+)\)/gi, (m, x) => 'Intensidad: ' + x.toLowerCase()).replace(/Intensidad:\s*([A-ZÁÉÍÓÚ])/g, (m, x) => 'Intensidad: ' + x.toLowerCase());
    s = s.replace(/\s*\+\s*(\n|$)/g, '$1').replace(/(\d)(min)\b/gi, '$1 $2');
    // unidades
    s = s.replace(/(\d)\s*mts?\b/gi, '$1 m').replace(/(\d)\s*km\b/gi, '$1 km').replace(/\bkilometros?\b/gi, m => (m.toLowerCase().endsWith('s') ? 'kilómetros' : 'kilómetro')).replace(/\bmts\b/gi, 'm').replace(/(\d)´/g, "$1'");
    s = s.replace(/(\d)m\b/g, '$1 m');   // «500m» → «500 m»
    // «3 kilómetro» → «3 kilómetros» (la planilla a veces lo deja en singular)
    s = s.replace(/(\d+(?:[.,]\d+)?)\s+kilómetro\b/g, (m, n) => (Number(String(n).replace(',', '.')) === 1 ? m : n + ' kilómetros'));
    // un renglón por idea, todo en una línea; sin «|» (separa columnas) ni vacíos
    const partes = s.split('\n').map(x => x.replace(/\|/g, '/').replace(/\s+/g, ' ').trim()).filter(x => x && !/^(intensidad:?|pausa:?)$/i.test(x));
    return partes.map(mayus).join(' · ').replace(/(\s·\s)+/g, ' · ').replace(/^\s*·\s*|\s*·\s*$/g, '').replace(/\(\s*\)/g, '').trim();
  }

  const esDescanso = t => !t || /^descanso\b/i.test(String(t).trim());

  // Lo de gimnasio no va en este plan (los socios hacen su fuerza en el gimnasio, con otro plan): zona media, circuitos de fuerza y pliométricos se sacan.
  function sinGim(t) {
    if (t == null) return t;
    let s = String(t).replace(/\b(?:zona\s*media|circuito\s+(?:de\s+)?fuerza|fuerza\s+en\s+desnivel|fuerza\s+submaxima|fuerza(?=\s*\(\s*\d)|multisaltos?|saltabilidad|estabilidad|saltos?\s+(?:en|de)\s+soga|saltos?\s+(?:unilaterales?|laterales?|reactivos?)(?:\s+(?:al|en)\s+\w+)?|pliometr[ií]as?|pliom[eé]tricos?)\b(?:\s*\([^)\n]*\)|\s+\d+\s*(?:min(?:utos)?|['’´]))?(?:\s*\+)?/gi, '');
    s = s.replace(/(?:⏎|\n)\s*fuerza\s*(?:⏎|\n)\s*o\s*(?=⏎|\n|$)/gi, '').replace(/(?:⏎|\n)\s*fuerza\s*(?=⏎|\n|$)/gi, '');   // «Fuerza O Continuo»: queda el continuo
    s = s.replace(/primer turno:?\s*(?:·\s*)?(?=⏎|\n|$)/gi, '');
    if (!/primer turno/i.test(s)) s = s.replace(/segundo turno:?\s*/gi, '');
    return s.replace(/(?:⏎|\n)\s*(?=⏎|\n|$)/g, '').trim();
  }

  // Una sesión del día: algunas semanas el fondo largo o la fuerza están escritos en la fila de entrada en calor
  function sesionDe(v, pieDelDia) {
    const ec = v && sinGim(v[0]), pp = v && sinGim(v[1]), vc = v && sinGim(v[2]);
    if (esDescanso(pp) && esDescanso(ec)) return null;
    if (!esDescanso(pp)) {
      return { ec: limpiar(esDescanso(ec) ? '' : ec), pr: limpiar(pp, pieDelDia), af: limpiar(esDescanso(vc) ? '' : vc), crudo: pp };
    }
    // solo hay texto en la fila de entrada en calor: ese texto ES la sesión (fondo largo, fuerza...)
    if (/^(movilidad articular|elongaci[oó]n)\b/i.test(String(ec).trim()) && String(ec).trim().length < 30) return null;
    const solo = limpiar(ec, pieDelDia);
    return { ec: '', pr: /^fuerza$/i.test(solo) ? 'Trote suave y parejo, que puedas hablar de corrido' : solo, af: limpiar(esDescanso(vc) ? '' : vc), crudo: ec };
  }

  // El nombre de la sesión sale del trabajo principal, como lo escribió el profe
  function nombreDe(crudo, pr) {
    const texto = String(crudo || '');
    if (/primer turno|segundo turno/i.test(texto)) return 'Doble turno';
    const lin = texto.replace(/⏎/g, '\n').split('\n').map(x => limpiar(x)).filter(Boolean);
    let primera = lin[0] || pr || 'Sesión';
    if (/^zona media/i.test(primera) && lin[1]) primera = lin[1];                                  // la zona media es un agregado corto: el trabajo es lo que sigue
    else if (/^(circuito (de )?fuerza|fuerza)\b/i.test(primera) && lin[1] && !/^\d/.test(lin[1])) return 'Escaleras y ' + lin[1].replace(/\s*[·(].*$/, '').toLowerCase();
    let n = primera.replace(/\s*\(\d+[’'´]?\s*(min)?\)\s*$/i, '').replace(/[:.]+$/, '').replace(/\s*[\/·].*$/, '');
    if (/^fuerza$/i.test(n)) return 'Trote suave';
    if (/^\d/.test(n) || n.length < 3) n = /\d\s*x\s*\d|pausa|series/i.test(pr) ? 'Fraccionado' : /fondo|kil/i.test(pr) ? 'Fondo' : 'Sesión';
    return mayus(n.slice(0, 44));
  }

  // Las líneas de pie de la planilla (los ejercicios de cada circuito) se pegan a las sesiones que dicen «ver abajo»
  function pieDeDia(pie, dia) {
    const clave = sinTildes(dia);
    const hallados = Object.keys(pie || {}).filter(k => sinTildes(k).indexOf(clave.slice(0, 5)) >= 0 || /escalera/.test(sinTildes(k)) && clave === 'martes');
    const lista = hallados.flatMap(k => pie[k]).filter(Boolean).map(x => limpiar(x));
    return lista.length ? '(' + lista.join(', ') + ')' : '';
  }

  const NECESITA_TERRENO = /escalera|cuesta/i;

  // Medidas aproximadas del terreno. La planilla dice «cuestas (300 m~)» para una cuesta completa; la escalera no trae medida y es una estimación:
  // ajustala con la del terreno real si hace falta.
  const MEDIDAS = { cuesta: 300, mediaCuesta: 150, escalera: 25, mediaEscalera: 12 };

  // Una explicación corta de cómo se hace cada tipo de sesión del club, para que el socio entienda qué le piden y por qué.
  // Va como nota de la sesión. Se arma según lo que dice la sesión.
  function explicar(texto) {
    const t = sinTildes(texto);
    const E = [];
    if (/fuerza en escalera|trabajo en escalera/.test(t)) E.push('Trabajo en escaleras: subidas por una escalera (a paso largo, de a dos escalones, y una subida a máxima velocidad). Cada bloque es media escalera (unos ' + MEDIDAS.mediaEscalera + ' escalones) y descansás 2 minutos entre bloques. Si tenés una molestia de rodilla, tobillo o tendón, subí de a un escalón y sin apurarte.');
    if (/cuesta|escalera/.test(t)) E.push('Cuesta o escalera, la que tengas cerca. Una cuesta completa son unos ' + MEDIDAS.cuesta + ' metros de subida (media cuesta, unos ' + MEDIDAS.mediaCuesta + ') y una escalera completa, unos ' + MEDIDAS.escalera + ' escalones (media escalera, unos ' + MEDIDAS.mediaEscalera + '). «Y media» es una subida completa más una de la mitad del largo. Se sube fuerte y se baja suave, caminando o trotando muy suave.');
    if (/alternando sentido/.test(t)) E.push('Alternar el sentido es cambiar de dirección en cada vuelta del circuito: una vuelta para un lado y la siguiente al revés.');
    else if (/fraccionado/.test(t) && !/cuesta|escalera/.test(t)) E.push('Fraccionado: corrés tramos con pausas para recuperar. El último tiene que salir parecido al primero: si sale mucho peor, bajá un poco el ritmo.');
    if (/progresivo/.test(t)) E.push('En progresivo, cada tramo va un poco más rápido que el anterior.');
    if (/continuo variable/.test(t)) E.push('Continuo variable: cambiás el ritmo sin parar, con tramos más rápidos y tramos suaves.');
    if (/continuo uniforme/.test(t)) E.push('Continuo uniforme: el mismo ritmo todo el tiempo, uno con el que puedas hablar.');
    if (/test de 2 km/.test(t)) E.push('Test de 2 km: corrés parejo desde el primer metro, anotás el tiempo y sirve para ver cómo venís mejorando.');
    if (/pausa corta|pausa larga/.test(t)) E.push('La pausa corta es la que hacés entre repeticiones y la pausa larga, la que hacés entre series.');
    if (/algo duro|moderado|\bduro\b/.test(t)) E.push('Cómo se siente: moderado, hablás con frases; algo duro, hablás entrecortado, en frases cortas; duro, solo palabras sueltas.');
    return E.join(' ').replace(/\|/g, '/');
  }

  // Arma el plan en formato ficha. datos = web/planificacion_2022.js; dosis = A, B o C; semanas = 1..22
  function armarClub(datos, opciones) {
    const dosis = ['A', 'B', 'C'].indexOf(opciones.dosis) >= 0 ? opciones.dosis : 'A';
    const n = Math.max(1, Math.min(22, Math.round(Number(opciones.semanas) || 4)));
    const desde = 1;
    const semanas = [];
    const L = [];
    L.push('# BASES');
    L.push("EC | movilidad articular | 2 km de trote suave | ejercicios de técnica y progresiones cortas");
    L.push('AF | 1 a 2 km de trote muy suave | elongación general');
    L.push("OJO | si algo molesta, se corta ahí y se avisa | en las series el esfuerzo es fuerte pero parejo: la última tiene que salir como la primera");
    for (let w = desde; w < desde + n; w++) {
      const micro = datos.micros[w], macro = (datos.macro || []).find(x => x.w === w);
      if (!micro) break;
      const bloque = micro.b[dosis] || micro.b.A || {};
      const kmDia = (macro && macro.km && macro.km[dosis]) || {};
      const total = macro && macro.total && macro.total[dosis] > 0 ? macro.total[dosis] : 0;
      const etiqueta = ETIQUETA[micro.t] || '';
      L.push('');
      L.push('# SEMANA ' + w + ' | ' + (total ? total + ' km' : '') + ' | ' + etiqueta);
      let letra = 0;
      const dias = DIAS.filter(d => bloque[d]).map(d => [d, sesionDe(bloque[d], pieDeDia(micro.p, d))]).filter(x => x[1]);
      // La grilla de kilómetros a veces pone el fondo largo el domingo y la sesión está el sábado (o al revés): los kilómetros que quedan sin
      // sesión ese día se le dan a la sesión sin kilómetros que corresponde
      const conSesion = dias.map(x => x[0]);
      const sobran = DIAS.filter(d => kmDia[d] && conSesion.indexOf(d) < 0).map(d => kmDia[d]);
      const kmDeSesion = {};
      dias.forEach(([d, s]) => {
        if (kmDia[d]) kmDeSesion[d] = kmDia[d];
        else if (sobran.length && !/^fuerza\b/i.test(nombreDe(s.crudo, s.pr))) kmDeSesion[d] = sobran.shift();
      });
      dias.forEach(([d, s]) => {
        const km = kmDeSesion[d];
        L.push('DIA | ' + String.fromCharCode(65 + letra++) + ' | ' + (km ? km + ' km' : '') + ' | ' + nombreDe(s.crudo, s.pr));
        if (s.ec) L.push('EC | | ' + s.ec);
        L.push('PR | | ' + s.pr);
        const exp = explicar(s.pr + ' ' + s.ec + ' ' + s.crudo);
        if (exp) L.push('NOTA | ' + exp);
        if (NECESITA_TERRENO.test(s.crudo)) L.push('ALT | sin cuestas ni escaleras cerca: usá la que tengas, y si no hay ninguna, las mismas repeticiones en llano: unos 90 segundos a ritmo fuerte por cada cuesta (unos 20 por cada escalera) y con la misma pausa');
        if (s.af) L.push('AF | | ' + s.af);
      });
      semanas.push({ n: w, tipo: micro.t, total: total, sesiones: dias.length });
    }
    return { txt: L.join('\n'), semanas: semanas, dosis: dosis };
  }

  // Lo que se muestra al elegir: kilómetros de una semana típica de cada dosis
  function kmSemanaTipica(datos, dosis) {
    const m = (datos.macro || []).find(x => x.w === 1);
    return m && m.total ? m.total[dosis] : 0;
  }

  // ---------- Plan combinado: caminata + bici + trote suave (salud y composición corporal) ----------
  // No sale de la planilla del club: lo armamos con la misma lógica de ondas (tres semanas que suben y una de descarga), partiendo de poco.
  // Criterios generales de actividad física para la salud: constancia antes que intensidad, subir de a poco (~6% por semana), una descarga
  // cada cuatro semanas, el trote se introduce de a ratos alternando con caminata, y se avisa cuándo cortar. Es un punto de partida para revisar.

  const NIVELES_MIX = {
    // minutos de la primera semana (con entrada en calor y vuelta a la calma), pasos diarios de partida, en qué escalón del trote arranca
    // y cuántas semanas pasan antes de que aparezca el primer trote
    Principiante: { caminata: 30, bici: 35, larga: 45, pasos: 6000, trote: 0, pasoTrote: 2 },
    Intermedio: { caminata: 40, bici: 45, larga: 70, pasos: 8000, trote: 2, pasoTrote: 0 },
  };
  // trote / caminata / repeticiones: se sube de a un escalón (el trote total y la duración de la sesión nunca bajan al subir), y en la descarga se vuelve al escalón anterior
  const ESCALERA_TROTE = [[1, 3, 5], [1, 2, 8], [2, 2, 6], [3, 2, 5], [4, 2, 5], [5, 2, 5], [6, 2, 5], [8, 2, 4], [10, 2, 4]];
  const VARIANTES_CAMINATA = [
    { n: 'Caminata a paso firme', t: 'caminata a paso firme: podés hablar, pero no cantar' },
    { n: 'Caminata con tramos más rápidos', t: "caminata a paso firme con 4 tramos de 3' más rápidos (hablás entrecortado, en frases cortas) y 2' suaves entre cada uno", desde: 3 },
    { n: 'Caminata en subidas suaves', t: 'caminata a paso firme por subidas suaves, bajando sin apuro' },
    { n: 'Caminata y movilidad', t: 'caminata cómoda, parando cada 10 minutos a mover cadera, hombros y espalda' },
  ];
  const VARIANTES_BICI = [
    { n: 'Bici suave', t: 'pedaleo cómodo, que puedas hablar de corrido' },
    { n: 'Bici con tramos de más ritmo', t: "pedaleo cómodo con 3 tramos de 3' con más ritmo (hablás entrecortado, en frases cortas) y 2' suaves entre cada uno", desde: 3 },
    { n: 'Bici por terreno variado', t: 'pedaleo cómodo por un camino con subidas y bajadas suaves' },
  ];
  const variante = (lista, rot, w) => { const v = lista[rot % lista.length]; return v.desde && w < v.desde ? lista[0] : v; };
  const redondeo5 = m => Math.max(15, Math.round(m / 5) * 5);
  const horas = m => (m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '') : m + "'");

  // Cuánto se sube cada semana: +6% sobre la última semana de carga, tres semanas que crecen y una de descarga (la cuarta, al 75%).
  // La descarga no cuenta como escalón: la semana que sigue retoma donde se había quedado, un poquito más arriba.
  function factorSemana(w) {
    const carga = n => n - Math.floor(n / 4);          // cuántas semanas de carga hubo antes de la semana n+1
    if ((w - 1) % 4 === 3) return (1 + 0.06 * carga(w - 2)) * 0.75;
    return 1 + 0.06 * carga(w - 1);
  }

  // Qué actividad toca cada día de la semana: se reparten parejo, el trote nunca dos días seguidos y la salida larga va al final
  function repartoSemana(dias, actividades, hayTrote) {
    const permitidas = actividades.filter(a => a !== 'trote' || hayTrote);
    const base = permitidas.length ? permitidas : ['caminata'];
    const lista = [];
    const sinLarga = Math.max(1, dias - 1);
    for (let i = 0; i < sinLarga; i++) {
      let a = base[i % base.length];
      if (a === 'trote' && lista[lista.length - 1] === 'trote') a = base.find(x => x !== 'trote') || 'caminata';
      lista.push(a);
    }
    // el trote, como mucho en un día de cada tres
    let trotes = 0;
    const tope = Math.max(1, Math.ceil(dias / 3));
    for (let i = 0; i < lista.length; i++) if (lista[i] === 'trote' && ++trotes > tope) lista[i] = base.find(x => x !== 'trote') || 'caminata';
    if (dias >= 2) lista.push(base.indexOf('bici') >= 0 ? 'larga-bici' : 'larga-caminata');
    return lista;
  }

  function armarMix(opciones) {
    const nivel = NIVELES_MIX[opciones.nivel] ? opciones.nivel : 'Principiante';
    const cfg = NIVELES_MIX[nivel];
    const n = [4, 8, 12].indexOf(Number(opciones.semanas)) >= 0 ? Number(opciones.semanas) : Math.max(1, Math.min(12, Math.round(Number(opciones.semanas) || 8)));
    const dias = Math.max(2, Math.min(7, Math.round(Number(opciones.dias) || 5)));
    const act = ['caminata', 'bici', 'trote'].filter(a => (opciones.actividades || ['caminata', 'bici', 'trote']).indexOf(a) >= 0);
    const actividades = act.length ? act : ['caminata'];
    const pasosBase = Math.max(3000, Math.min(12000, Math.round(Number(opciones.pasos) || cfg.pasos)));
    const topePasos = Math.max(pasosBase, Math.min(12000, Math.round(pasosBase * 1.5 / 500) * 500));
    const L = [];
    L.push('# BASES');
    L.push("EC | 5' de caminata suave | movilidad de tobillos, rodillas y cadera");
    L.push("AF | 5' de caminata muy suave | estirar suave lo que se trabajó");
    L.push('OJO | si aparece dolor en el pecho, mareo o falta de aire fuera de lo normal, se corta y se consulta con un médico | el ritmo es el de poder hablar de corrido: si no podés, aflojá | los días sin sesión, movete lo normal y fijate de llegar a la meta de pasos | en las semanas más livianas el cuerpo se acomoda y se asienta lo ganado');   // una sola línea OJO: si hubiera dos, la segunda pisa a la primera y se pierde el aviso médico
    const semanas = [];
    let escalon = cfg.trote - 1, escalonFijo = -1;
    for (let w = 1; w <= n; w++) {
      const f = factorSemana(w), descarga = (w - 1) % 4 === 3;
      const hayTrote = actividades.indexOf('trote') >= 0 && w > cfg.pasoTrote;
      const pasos = Math.min(topePasos, Math.round((pasosBase + 500 * Math.floor((w - 1) / 2)) / 500) * 500);
      if (hayTrote && !descarga) escalon = Math.min(ESCALERA_TROTE.length - 1, escalon + 1);
      const reparto = repartoSemana(dias, actividades, hayTrote);
      let total = 0;
      const bloque = [];
      reparto.forEach((a, i) => {
        const letra = String.fromCharCode(65 + i);
        let min, nombre, pr, ec = "5'", af = "5'", alt;
        const rot = (w + i) % 4;
        if (a === 'trote') {
          const e = ESCALERA_TROTE[Math.max(0, descarga ? Math.max(0, escalon - 1) : escalon)];
          min = e[2] * (e[0] + e[1]) + 10;
          nombre = 'Trote suave con pausas caminando';
          pr = (min - 10) + "' | " + e[2] + ' veces: ' + e[0] + "' de trote muy suave y " + e[1] + "' de caminata a paso firme";
          alt = 'si el cuerpo no da, todo caminando a paso firme el mismo tiempo';
        } else if (a === 'bici' || a === 'larga-bici') {
          const larga = a === 'larga-bici';
          min = redondeo5((larga ? cfg.larga : cfg.bici) * f);
          const v = variante(VARIANTES_BICI, rot, w);
          nombre = larga ? 'Salida larga en bici' : v.n;
          pr = (min - 10) + "' | " + (larga ? 'pedaleo cómodo y parejo, por un lugar que te guste, que puedas hablar' : v.t);
          alt = 'si hoy el cuerpo no da, hacé la mitad del tiempo pedaleando muy suave';
        } else {
          const larga = a === 'larga-caminata';
          min = redondeo5((larga ? cfg.larga : cfg.caminata) * f);
          const v = variante(VARIANTES_CAMINATA, rot, w);
          nombre = larga ? 'Salida larga caminando' : v.n;
          pr = (min - 10) + "' | " + (larga ? 'caminata cómoda y pareja por un lugar que te guste, con una pausa corta si la necesitás' : v.t);
          alt = 'si hoy no llegás con el tiempo, dividilo en dos caminatas cortas durante el día';
        }
        total += min;
        bloque.push({ letra, min, nombre, pr, alt, ec, af });
      });
      const etiqueta = descarga ? 'aflojamos para asimilar · pasos diarios: ' + pasos : (w === 1 ? 'arrancamos: acomodamos el cuerpo' : 'sumamos de a poco') + ' · pasos diarios: ' + pasos;
      L.push('');
      L.push('# SEMANA ' + w + ' | ' + horas(total) + ' | ' + etiqueta);
      bloque.forEach(b => {
        L.push('DIA | ' + b.letra + ' | ' + b.min + "' | " + b.nombre);
        L.push('EC | ' + b.ec + ' | caminata suave');
        L.push('PR | ' + b.pr);
        L.push('ALT | ' + b.alt);
        L.push('AF | ' + b.af + ' | caminata muy suave y estirar');
      });
      semanas.push({ n: w, total: total, sesiones: bloque.length, pasos: pasos, descarga: descarga });
    }
    return { txt: L.join('\n'), semanas: semanas, nivel: nivel };
  }

  const exportar = { armarClub, armarMix, explicar, MEDIDAS, kmSemanaTipica, limpiar, ETIQUETA, DIAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoPlantillas = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
