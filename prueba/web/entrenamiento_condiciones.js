// PulsoMOVE · Condiciones y lesiones frecuentes: cómo se adapta un plan outdoor (Emanuel, 08/12/2026).
//
// BORRADOR PARA REVISAR POR UN KINESIÓLOGO. Esto ordena la actividad aeróbica (caminar, trotar, pedalear, nadar) alrededor de una condición.
// NO prescribe fuerza ni ejercicios de rehabilitación: eso va por el plan de kinesiología o de gimnasio de cada persona, y el plan lo dice.
// El profesional lo edita antes de entregarlo; nada de acá reemplaza una evaluación.
//
// Cada condición tiene etapas. Una etapa define, para el plan:
//   running    'no' (no se corre: se camina y se pedalea) · 'caminata-trote' (alternados) · 'suave' (trote continuo suave) · 'libre'
//   trotes     cuántas sesiones de caminata-trote por semana (con 'caminata-trote')
//   maxIntens  el tope de intensidad de cualquier sesión: 'suave' | 'media' | 'alta'
//   evitar     etiquetas de sesiones que NO se pueden elegir (ver ETIQUETAS en entrenamiento_biblioteca.js)
//   factor     cuánto del volumen habitual se hace (1 = el de siempre)
//   maxMin     tope de minutos por sesión (0 = sin tope)
//   cadencia   true: las sesiones de trote llevan la nota del metrónomo
//   pautas     lo que lee la persona (en el bloque «OJO» del plan); sin jerga ni citas
//   pasa       (solo para el profe) criterios para pasar a la etapa siguiente
// y, por condición:
//   base       (solo para el profe) en qué se apoya. Las citas están escritas de memoria: confirmalas antes de usarlas como referencia.
//   banderas   (solo para el profe) cuándo derivar. Lo esencial también va, en palabras simples, dentro de las pautas.
(function (raiz) {
  // Lo que se le dice a la persona en cualquier plan con condición
  const DOLOR = n => `dolor permitido mientras te movés: hasta ${n} de 10, y que a la mañana siguiente no esté peor que antes; si pasa de ahí, bajás el ritmo o cortás`;
  const FUERZA = 'la fuerza y los ejercicios de rehabilitación van por tu plan de kinesiología o de entrenamiento de fuerza: acá solo se ordena lo aeróbico';
  const CADENCIA = 'en los tramos de trote usá un metrónomo o una app: contá tus pasos por minuto en un trote cómodo y subí de 5 a 10% esa cantidad, con pasos cortos y livianos';
  const LUMBAR_ALERTA = 'si hay dolor de noche que no cede, fiebre, pérdida de fuerza en una pierna, adormecimiento en la entrepierna o dificultad para controlar la orina o las heces, consultá hoy mismo a un médico';

  // Las tres etapas más comunes (irritable → recuperando → vuelta al ritmo) se arman con una función para que las condiciones se lean de un vistazo
  function tres(o) {
    const base = { cadencia: false, maxMin: 0 };
    return [
      Object.assign({}, base, { nombre: o.n1 || 'Irritable: bajar la carga', running: 'no', maxIntens: 'suave', evitar: o.e1, factor: 0.6, maxMin: o.m1 || 45, pautas: o.p1, pasa: o.pasa1 }),
      Object.assign({}, base, { nombre: o.n2 || 'Recuperando: volver de a poco', running: 'caminata-trote', trotes: 2, maxIntens: 'suave', evitar: o.e2, factor: 0.8, maxMin: o.m2 || 60, cadencia: !!o.cad2, pautas: o.p2, pasa: o.pasa2 }),
      Object.assign({}, base, { nombre: o.n3 || 'Vuelta al ritmo', running: 'suave', maxIntens: 'media', evitar: o.e3, factor: 0.9, cadencia: !!o.cad3, pautas: o.p3, pasa: o.pasa3 }),
    ];
  }

  // Una etapa escrita a mano: lo que no se dice queda como en las demás (sin metrónomo y sin tope de minutos)
  const E = o => Object.assign({ cadencia: false, maxMin: 0 }, o);

  const CONDICIONES = {
    sfp: {
      nombre: 'Dolor patelofemoral (rodilla)', zona: 'Rodilla',
      resumen: 'Dolor anterior de rodilla que empeora con escaleras, sentadillas, cuestas abajo, correr y estar mucho tiempo sentado.',
      base: [
        'Willy RW et al. Patellofemoral Pain: Clinical Practice Guidelines. J Orthop Sports Phys Ther 2019 (fuerza de cadera y rodilla; reeducación de la carrera; manejo de la carga).',
        'Crossley KM et al. 2016 Patellofemoral pain consensus statement. Br J Sports Med 2016.',
        'Heiderscheit BC et al. Effects of step rate manipulation on joint mechanics during running. Med Sci Sports Exerc 2011 (subir ~5-10% la cadencia reduce la carga articular).',
      ],
      banderas: ['Bloqueo o falsos pasos', 'Derrame articular o rodilla caliente', 'Dolor nocturno o en reposo', 'Traumatismo reciente', 'Sin mejoría en 6 semanas de carga bien manejada'],
      etapas: tres({
        n1: 'Irritable: bajar la carga que duele',
        e1: ['impacto', 'bajada', 'subida', 'cadencia-baja', 'braza', 'intervalos', 'sprint'],
        p1: [DOLOR(3), 'evitá las bajadas largas, las escaleras seguidas y la marcha muy pesada en la bici: pedaleá liviano y con las piernas rápidas', 'el asiento de la bici a una altura que no te haga flexionar de más la rodilla', FUERZA],
        pasa1: 'Dolor ≤ 3/10 en la vida diaria y sin empeorar a las 24 h durante 1-2 semanas; sin derrame; fuerza de cuádriceps y glúteo en progresión.',
        e2: ['bajada', 'cadencia-baja', 'braza', 'intervalos', 'sprint'], cad2: true,
        p2: [DOLOR(3), CADENCIA, 'las bajadas largas todavía no', FUERZA],
        pasa2: 'Completa caminata-trote sin aumentar el dolor a las 24 h; sube volumen un 10% por semana sin reaccionar.',
        e3: ['cadencia-baja', 'braza', 'sprint'], cad3: true,
        p3: [DOLOR(3), CADENCIA, 'sumá una sola cosa nueva por semana (más tiempo, o más ritmo, o una cuesta)', FUERZA],
        pasa3: 'Corre 30-40 min continuos sin dolor; luego se reintroducen cuestas y ritmos de a uno.',
      }),
    },

    tend_rotuliana: {
      nombre: 'Tendinopatía rotuliana', zona: 'Rodilla',
      resumen: 'Dolor localizado bajo la rótula que aparece con la carga (saltos, cuestas, correr) y suele tener rigidez al arrancar.',
      base: [
        'Cook JL, Purdam CR. Is tendon pathology a continuum? Br J Sports Med 2009 (modelo por etapas: reactiva, desorganización, degenerativa).',
        'Malliaras P et al. Achilles and patellar tendinopathy loading programmes. Sports Med 2013.',
        'Kongsgaard M et al. Heavy slow resistance versus eccentric training. Scand J Med Sci Sports 2009.',
        'Monitoreo del dolor: Silbernagel KG et al. Am J Sports Med 2007 (dolor aceptable y respuesta a las 24 h).',
      ],
      banderas: ['Dolor nocturno o en reposo', 'Sospecha de rotura (déficit brusco de extensión, chasquido)', 'Hinchazón importante', 'Sin mejoría en 12 semanas de carga progresiva bien indicada'],
      etapas: tres({
        n1: 'Reactiva: bajar la carga del tendón', e1: ['impacto', 'bajada', 'subida', 'cadencia-baja', 'sprint', 'intervalos'], m1: 45,
        p1: [DOLOR(4), 'evitá los saltos, las cuestas y pedalear con marchas pesadas', 'la carga del tendón (ejercicios isométricos y de fuerza lenta y pesada) va por tu plan de kinesiología: acá solo se ordena lo demás', 'la rigidez de la mañana siguiente es tu medidor'],
        pasa1: 'Dolor ≤ 4/10 en actividades diarias, rigidez matinal que disminuye, tolera caminar 30-45 min sin reacción a las 24 h.',
        n2: 'Carga progresiva: sumar de a poco', e2: ['bajada', 'cadencia-baja', 'sprint', 'intervalos'],
        p2: [DOLOR(4), 'el trote, en tramos cortos y alternados con caminata', 'los saltos y los cambios bruscos de dirección todavía no', FUERZA],
        pasa2: 'Tolera caminata-trote 3-4 sesiones por semana y la fuerza lenta y pesada en progresión sin reacción a las 24 h.',
        n3: 'Retorno: volver al ritmo y a las cuestas', e3: ['sprint'],
        p3: [DOLOR(4), 'las cuestas y los ritmos rápidos se suman de a uno, esperando 48 horas la respuesta del tendón', 'los saltos y el cambio de dirección los habilita tu kinesiólogo', FUERZA],
        pasa3: 'Corre volumen y ritmo previos sin reacción; luego, trabajo elástico (saltos) con criterio del kinesiólogo.',
      }),
    },

    tend_aquiles: {
      nombre: 'Tendinopatía del Aquiles', zona: 'Tobillo y pie',
      resumen: 'Dolor en el tendón de Aquiles, típico de la porción media o de la inserción, con rigidez matinal y dolor al empezar a correr.',
      base: [
        'Martin RL et al. Achilles Pain, Stiffness, and Muscle Power Deficits: Midportion Achilles Tendinopathy Revision. J Orthop Sports Phys Ther 2018.',
        'Silbernagel KG et al. Continued sports activity, using a pain-monitoring model, during rehabilitation in patients with Achilles tendinopathy. Am J Sports Med 2007.',
        'Cook JL, Purdam CR. Br J Sports Med 2009 (continuo del tendón).',
        'En la inserción: evitar la dorsiflexión que comprime el tendón sobre el calcáneo (no estirar la pantorrilla en un escalón).',
      ],
      banderas: ['Chasquido o dolor súbito con debilidad para ponerse en puntas (sospecha de rotura)', 'Hinchazón o calor marcado', 'Dolor nocturno o en reposo', 'Sin mejoría en 12 semanas de carga progresiva bien indicada'],
      etapas: tres({
        n1: 'Reactiva: bajar la carga del tendón', e1: ['impacto', 'subida', 'bajada', 'sprint', 'intervalos'], m1: 45,
        p1: [DOLOR(4), 'tu medidor es la rigidez de la mañana siguiente: si el tendón amanece peor, bajá la actividad ese día', 'las cuestas y los ritmos rápidos todavía no', FUERZA],
        pasa1: 'Dolor ≤ 4/10, rigidez matinal en descenso, camina 30-45 min sin reacción a las 24 h.',
        n2: 'Carga progresiva: sumar de a poco', e2: ['subida', 'sprint', 'intervalos'],
        p2: [DOLOR(4), 'el trote en tramos cortos alternados con caminata', 'las cuestas de a poco y de una por vez', FUERZA],
        pasa2: 'Tolera caminata-trote 3-4 veces por semana; fuerza de pantorrilla lenta y pesada en progresión sin reacción.',
        n3: 'Retorno: volver al ritmo y a las cuestas', e3: ['sprint'],
        p3: [DOLOR(4), 'sumá una sola cosa nueva por semana (más tiempo, o más ritmo, o una cuesta) y esperá 48 horas para ver cómo responde el tendón', FUERZA],
        pasa3: 'Volumen y ritmo previos sin reacción; luego, trabajo elástico (saltos, series rápidas) con criterio del kinesiólogo.',
      }),
    },

    tend_gluteo: {
      nombre: 'Tendinopatía glútea (dolor lateral de cadera)', zona: 'Cadera',
      resumen: 'Dolor lateral de cadera que empeora al acostarse sobre ese lado, al subir escaleras, al cruzar las piernas y al correr.',
      base: [
        'Grimaldi A, Fearon A. Gluteal tendinopathy: integrating pathomechanics and clinical features in its management. J Orthop Sports Phys Ther 2015 (evitar la compresión del tendón: aducción de cadera).',
        'Mellor R et al. Education plus exercise versus corticosteroid injection use versus a wait and see approach on global outcome and pain from gluteal tendinopathy. BMJ 2018.',
      ],
      banderas: ['Dolor nocturno intenso que no mejora con cambios de posición', 'Dolor en la ingle o limitación de la rotación (descartar cadera)', 'Traumatismo reciente', 'Sin mejoría en 12 semanas'],
      etapas: tres({
        n1: 'Reactiva: evitar lo que comprime el tendón', e1: ['impacto', 'subida', 'bajada', 'sprint', 'intervalos'], m1: 45,
        p1: [DOLOR(4), 'evitá cruzar las piernas, dormir apoyada sobre el lado que duele y pararte con la cadera «colgada» hacia un lado', 'en la caminata, pasos de ancho normal, sin que el pie cruce la línea del medio', FUERZA],
        pasa1: 'Dolor ≤ 4/10 en la vida diaria, duerme sin reacción, camina 30 min sin reacción a las 24 h.',
        n2: 'Carga progresiva: sumar de a poco', e2: ['subida', 'bajada', 'sprint', 'intervalos'],
        p2: [DOLOR(4), 'el trote en tramos cortos alternados con caminata, con pasos de ancho normal', 'las escaleras y las cuestas largas todavía no', FUERZA],
        pasa2: 'Tolera caminata-trote 3 veces por semana y la fuerza de abductores en progresión sin reacción.',
        n3: 'Retorno: volver al ritmo y a las cuestas', e3: ['sprint'],
        p3: [DOLOR(4), 'sumá una sola cosa nueva por semana y esperá 48 horas para ver cómo responde', FUERZA],
        pasa3: 'Volumen y ritmo previos sin reacción; cuestas y ritmos reintroducidos de a uno.',
      }),
    },

    fascitis: {
      nombre: 'Fascitis plantar (dolor de talón)', zona: 'Tobillo y pie',
      resumen: 'Dolor en la planta del talón, peor con los primeros pasos de la mañana y después de estar mucho tiempo sentado o de pie.',
      base: [
        'Martin RL et al. Heel Pain—Plantar Fasciitis: Revision 2014. J Orthop Sports Phys Ther 2014.',
        'Rathleff MS et al. High-load strength training improves outcome in patients with plantar fasciitis. Scand J Med Sci Sports 2015.',
      ],
      banderas: ['Dolor nocturno o en reposo', 'Adormecimiento u hormigueo en el pie (descartar atrapamiento nervioso)', 'Hinchazón o calor marcado', 'Sin mejoría en 12 semanas de manejo bien indicado'],
      etapas: tres({
        n1: 'Irritable: bajar la carga del talón', e1: ['impacto', 'subida', 'bajada', 'sprint', 'intervalos'], m1: 45,
        p1: [DOLOR(3), 'tu medidor son los primeros pasos de la mañana: si duelen más que ayer, bajá la actividad', 'calzado firme y con amortiguación, también en casa', FUERZA],
        pasa1: 'Primeros pasos de la mañana en descenso, dolor ≤ 3/10 en la vida diaria, camina 30 min sin reacción a las 24 h.',
        e2: ['subida', 'sprint', 'intervalos'], p2: [DOLOR(3), 'el trote en tramos cortos alternados con caminata, mejor en superficie blanda', 'calzado firme y con amortiguación', FUERZA],
        pasa2: 'Tolera caminata-trote 3 veces por semana sin que empeoren los primeros pasos de la mañana.',
        e3: ['sprint'], p3: [DOLOR(3), 'sumá una sola cosa nueva por semana y esperá 48 horas para ver cómo responde', FUERZA],
        pasa3: 'Volumen y ritmo previos sin reacción.',
      }),
    },

    lumbalgia: {
      nombre: 'Dolor lumbar inespecífico', zona: 'Columna',
      resumen: 'Dolor de espalda baja sin causa grave identificada. La recomendación general es mantenerse activo y volver de forma gradual.',
      base: [
        'Foster NE et al. Prevention and treatment of low back pain: evidence, challenges, and promising directions. Lancet 2018.',
        'NICE. Low back pain and sciatica in over 16s: assessment and management (NG59), 2016.',
        'Qaseem A et al. Noninvasive treatments for acute, subacute, and chronic low back pain: ACP guideline. Ann Intern Med 2017.',
        'Finucane LM et al. International framework for red flags for potential serious spinal pathologies. J Orthop Sports Phys Ther 2020.',
      ],
      banderas: ['Dolor de noche que no cede o en reposo', 'Fiebre, pérdida de peso inexplicada o antecedente oncológico', 'Pérdida de fuerza progresiva en una pierna', 'Adormecimiento en la entrepierna o alteración de esfínteres (urgencia)', 'Traumatismo importante o primer episodio después de los 50 años'],
      etapas: tres({
        n1: 'Irritable: mantenerse en movimiento sin cargar', e1: ['impacto', 'sprint', 'intervalos', 'braza', 'subida', 'bajada'], m1: 40,
        p1: [LUMBAR_ALERTA, 'moverse alivia más que el reposo: mejor varias caminatas cortas que una sola larga', 'no te quedes sentado o sentada más de 45 minutos seguidos', 'en la bici, manillar más alto y postura erguida', 'molestia tolerable: hasta 4 de 10, que se calme al parar o al rato'],
        pasa1: 'Dolor ≤ 3-4/10, tolera 30 min de caminata y la postura sentada sin reacción a las 24 h.',
        e2: ['sprint', 'intervalos', 'braza'], p2: [LUMBAR_ALERTA, 'el trote en tramos cortos alternados con caminata, con pasos suaves', 'molestia tolerable: hasta 4 de 10, que se calme al parar o al rato'],
        pasa2: 'Tolera caminata-trote 3 veces por semana sin reacción a las 24 h; vuelve a las actividades habituales.',
        e3: ['sprint'], p3: [LUMBAR_ALERTA, 'sumá una sola cosa nueva por semana (más tiempo, o más ritmo)', 'molestia tolerable: hasta 4 de 10, que se calme al parar o al rato'],
        pasa3: 'Volumen y ritmo previos sin reacción; sin miedo al movimiento.',
      }),
    },

    mtss: {
      nombre: 'Dolor en la tibia (síndrome de estrés tibial medial)', zona: 'Pierna',
      resumen: 'Dolor difuso en el borde interno de la tibia que aparece al correr y suele aumentar con saltos, cuestas y aumentos bruscos de carga.',
      base: [
        'Moen MH et al. Medial tibial stress syndrome: a critical review. Sports Med 2009.',
        'Winters M et al. Treatment of medial tibial stress syndrome: a systematic review. Sports Med 2013.',
        'Diferenciar de una fractura por estrés: dolor focal, a la presión puntual, que no cede con el reposo y se agrava de noche.',
      ],
      banderas: ['Dolor focal puntual en un punto de la tibia (sospecha de fractura por estrés)', 'Dolor nocturno o en reposo', 'Hinchazón localizada', 'Sin mejoría en 6-8 semanas de carga bien manejada'],
      etapas: tres({
        n1: 'Irritable: bajar el impacto', e1: ['impacto', 'sprint', 'intervalos', 'bajada'], m1: 45,
        p1: [DOLOR(3), 'si el dolor es en un solo punto, que duele al apretar con el dedo o por la noche, consultá a un profesional antes de seguir', 'calzado en buen estado y superficies blandas cuando vuelvas al trote', FUERZA],
        pasa1: 'Dolor ≤ 3/10 en la vida diaria; sin dolor focal; camina 30-45 min sin reacción a las 24 h.',
        e2: ['sprint', 'intervalos'], p2: [DOLOR(3), 'el trote en tramos cortos alternados con caminata, en superficie blanda', 'sumá carga de a poco: un 10% por semana como máximo', FUERZA],
        pasa2: 'Tolera caminata-trote 3 veces por semana sin dolor ni reacción a las 24 h.',
        e3: ['sprint'], p3: [DOLOR(3), 'sumá una sola cosa nueva por semana', FUERZA],
        pasa3: 'Volumen y ritmo previos sin reacción.',
      }),
    },

    banda: {
      nombre: 'Síndrome de la banda iliotibial (dolor lateral de rodilla)', zona: 'Rodilla',
      resumen: 'Dolor en la cara externa de la rodilla que aparece a los pocos minutos de correr o pedalear y empeora en las bajadas.',
      base: [
        'Fredericson M, Weir A. Practical management of iliotibial band friction syndrome in runners. Clin J Sport Med 2006.',
        'Louw M, Deary C. The biomechanical variables involved in the aetiology of iliotibial band syndrome in distance runners. Phys Ther Sport 2014.',
      ],
      banderas: ['Bloqueo o derrame articular', 'Dolor nocturno o en reposo', 'Traumatismo reciente', 'Sin mejoría en 6-8 semanas de carga bien manejada'],
      etapas: tres({
        n1: 'Irritable: bajar lo que irrita', e1: ['impacto', 'bajada', 'subida', 'cadencia-baja', 'sprint', 'intervalos'], m1: 45,
        p1: [DOLOR(3), 'en la bici, revisá que el asiento no esté demasiado alto y evitá la marcha muy pesada', 'evitá las bajadas largas y las calles muy inclinadas hacia un lado', FUERZA],
        pasa1: 'Sin dolor al caminar 30-45 min ni al pedalear suave; reacción a las 24 h nula.',
        e2: ['bajada', 'cadencia-baja', 'sprint', 'intervalos'], cad2: true,
        p2: [DOLOR(3), CADENCIA, 'el trote en tramos cortos alternados con caminata, sin bajadas largas', FUERZA],
        pasa2: 'Tolera caminata-trote 3 veces por semana sin dolor externo de rodilla.',
        e3: ['sprint'], p3: [DOLOR(3), 'las bajadas largas y los ritmos rápidos se suman de a uno, esperando 48 horas la respuesta', 'si corrés en calle, alterná el lado de la calle inclinada', FUERZA],
        pasa3: 'Volumen y ritmo previos sin reacción.',
      }),
    },

    lca: {
      nombre: 'Después de una cirugía de ligamento cruzado anterior (LCA)', zona: 'Rodilla',
      resumen: 'Plan aeróbico que acompaña la rehabilitación posterior a una reconstrucción de LCA. Cada etapa se habilita por criterios, no por semanas.',
      base: [
        'Grindem H et al. Simple decision rules can reduce reinjury risk by 84% after ACL reconstruction. Br J Sports Med 2016 (criterios para volver al deporte).',
        'Kyritsis P et al. Likelihood of ACL graft rupture: not returning to sport after ACL reconstruction. Br J Sports Med 2016.',
        'van Melick N et al. Evidence-based clinical practice update: practice guidelines for anterior cruciate ligament rehabilitation. Br J Sports Med 2016 (guía holandesa; el trote recién con criterios, alrededor de las 12 semanas).',
        'Buckthorpe M et al. Recommendations for hamstring/quadriceps strength and return to running criteria: confirmá en la bibliografía vigente.',
      ],
      banderas: ['Derrame o rodilla caliente que reaparece', 'Sensación de inestabilidad o falsos pasos', 'Dolor que aumenta con la carga progresiva', 'Pérdida de rango de movimiento', 'Fiebre o enrojecimiento en la herida (infección)'],
      etapas: [
        { nombre: 'Etapa 1 · Marcha y movilidad (con rango de movimiento en recuperación)', running: 'no', maxIntens: 'suave', evitar: ['impacto', 'tecnico', 'sprint', 'intervalos', 'bajada', 'subida', 'braza', 'cadencia-baja'], factor: 0.5, maxMin: 35,
          pautas: ['esto acompaña el trabajo de tu kinesiólogo: la fuerza y el control de la rodilla van por tu plan de rehabilitación', 'tu medidor es la rodilla al día siguiente: si se hincha o se calienta, bajá la actividad', 'en la bici, sin resistencia alta y con el asiento a una altura cómoda'],
          pasa: 'Marcha normal sin muletas, rango de movimiento casi completo, sin derrame, control del cuádriceps.' },
        { nombre: 'Etapa 2 · Base aeróbica sin impacto', running: 'no', maxIntens: 'media', evitar: ['impacto', 'tecnico', 'sprint', 'braza'], factor: 0.7, maxMin: 60,
          pautas: ['la fuerza y el control de la rodilla van por tu plan de rehabilitación', 'si la rodilla se hincha o se calienta después de una sesión, bajá la actividad al día siguiente', 'nada de trote todavía: lo habilita tu kinesiólogo'],
          pasa: 'Sin derrame con la carga, fuerza de cuádriceps con diferencia menor a ~20% entre piernas (criterio del kinesiólogo) y controles funcionales aprobados.' },
        { nombre: 'Etapa 3 · Caminata y trote (solo con el alta del kinesiólogo para trotar)', running: 'caminata-trote', trotes: 2, maxIntens: 'suave', evitar: ['tecnico', 'sprint', 'bajada', 'intervalos'], factor: 0.8, maxMin: 60, cadencia: true,
          pautas: ['este tramo se hace solo si tu kinesiólogo ya te autorizó a trotar', CADENCIA, 'si la rodilla se hincha, duele o la sentís insegura, volvé a caminar y avisá', 'los cambios de dirección y los saltos todavía no'],
          pasa: 'Completa caminata-trote sin derrame ni dolor a las 24 h; prueba de saltos y de fuerza aprobada.' },
        { nombre: 'Etapa 4 · Running progresivo', running: 'suave', maxIntens: 'media', evitar: ['tecnico', 'sprint'], factor: 0.9, cadencia: true,
          pautas: [CADENCIA, 'sumá una sola cosa nueva por semana y esperá 48 horas para ver cómo responde la rodilla', 'los cambios de dirección, los saltos y los deportes de contacto los habilita tu kinesiólogo con los controles de fuerza y de saltos'],
          pasa: 'Cumple los criterios de retorno al deporte (fuerza, saltos, confianza) antes de volver a la actividad de contacto o de cambios de dirección.' },
      ],
    },

    menisco: {
      nombre: 'Lesión de menisco (rodilla)', zona: 'Rodilla',
      resumen: 'Dolor en la línea de la articulación de la rodilla, a veces con chasquidos, falsos pasos o bloqueo; empeora con los giros con el pie apoyado, las cuclillas profundas y los pivoteos. Sirve para el manejo sin cirugía y para después de una meniscectomía parcial o una sutura meniscal.',
      base: [
        'Logerstedt DS et al. Knee Pain and Mobility Impairments: Meniscal and Articular Cartilage Lesions. Clinical Practice Guidelines. J Orthop Sports Phys Ther 2018;48:A1-A50.',
        'Kise NJ et al. Exercise therapy versus arthroscopic partial meniscectomy for degenerative meniscal tear in middle aged patients: randomised controlled trial with two year follow-up. BMJ 2016;354:i3740.',
        'Katz JN et al. Surgery versus physical therapy for a meniscal tear and osteoarthritis. N Engl J Med 2013;368:1675-1684.',
        'Spang RC et al. Rehabilitation following meniscal repair: a systematic review. BMJ Open Sport Exerc Med 2018;4:e000212 (la sutura exige más protección que la meniscectomía parcial; los plazos los fija el cirujano).',
      ],
      banderas: ['Bloqueo de la rodilla (no puede estirarla del todo) o falsos pasos repetidos', 'Derrame que vuelve o rodilla caliente', 'Dolor en reposo o que despierta de noche', 'Fiebre o enrojecimiento de la herida después de una cirugía', 'Dolor o hinchazón en la pantorrilla después de una cirugía (descartar trombosis)'],
      etapas: [
        E({ nombre: 'Etapa 1 · Irritable o posoperatorio: sin impacto', running: 'no', maxIntens: 'suave', evitar: ['impacto', 'bajada', 'tecnico', 'sprint', 'intervalos', 'braza', 'cadencia-baja', 'aceleracion'], factor: 0.5, maxMin: 40,
          pautas: [DOLOR(3), 'evitá los giros con el pie apoyado, las cuclillas profundas y ponerte de rodillas', 'en la bici, el asiento a una altura que no te haga doblar de más la rodilla', 'si te operaron, primero se respetan las indicaciones de tu cirujano sobre cuánto doblar y cuánto apoyar', FUERZA],
          pasa: 'Sin derrame ni calor en la rodilla, rango de movimiento completo o el indicado por el cirujano, camina sin cojera y dolor ≤ 3/10 en la vida diaria.' }),
        E({ nombre: 'Etapa 2 · Caminata y bici: sumar tiempo', running: 'no', maxIntens: 'media', evitar: ['impacto', 'bajada', 'tecnico', 'sprint', 'braza', 'cadencia-baja', 'aceleracion'], factor: 0.8, maxMin: 60,
          pautas: [DOLOR(3), 'sumá tiempo de a poco: no más de un 10% por semana', 'evitá los giros con el pie apoyado y las cuclillas profundas', 'si la rodilla se hincha o se calienta después de una sesión, al día siguiente bajá la actividad', FUERZA],
          pasa: 'Camina 45-60 minutos y pedalea 45 sin dolor ni derrame a las 24 h; sube y baja escaleras sin dolor; control de fuerza de cuádriceps aceptable (lo evalúa el kinesiólogo).' }),
        E({ nombre: 'Etapa 3 · Caminata y trote (solo con el alta para trotar)', running: 'caminata-trote', trotes: 2, maxIntens: 'suave', evitar: ['bajada', 'tecnico', 'sprint', 'intervalos', 'braza', 'cadencia-baja', 'aceleracion'], factor: 0.8, maxMin: 60, cadencia: true,
          pautas: ['el trote empieza solo cuando lo autoriza quien te operó o te trata: la fecha la define esa persona, no este plan', DOLOR(3), CADENCIA, 'si la rodilla se hincha, se bloquea o la sentís insegura, volvé a caminar y avisá', 'los giros y los cambios de dirección todavía no'],
          pasa: 'Completa caminata-trote sin derrame ni dolor a las 24 h; fuerza y control de la rodilla aprobados por el kinesiólogo.' }),
        E({ nombre: 'Etapa 4 · Running progresivo', running: 'suave', maxIntens: 'media', evitar: ['bajada', 'tecnico', 'sprint', 'braza', 'cadencia-baja'], factor: 0.9, cadencia: true,
          pautas: [DOLOR(3), CADENCIA, 'sumá una sola cosa nueva por semana y esperá 48 horas para ver cómo responde la rodilla', 'las bajadas largas, los giros y los cambios de dirección los habilita tu kinesiólogo'],
          pasa: 'Corre 30-40 minutos continuos sin dolor ni derrame; después se suman los ritmos y los cambios de dirección de a uno (ver «Retorno a la cancha»).' }),
      ],
    },

    isquios: {
      nombre: 'Distensión de isquiotibiales (parte de atrás del muslo)', zona: 'Muslo',
      resumen: 'Dolor agudo o tirón en la parte de atrás del muslo, muy común en fútbol y rugby al acelerar o al hacer una pasada rápida. Es de las lesiones que más recaen: la vuelta al ritmo se hace por criterios, no por días.',
      base: [
        'Heiderscheit BC et al. Hamstring strain injuries: recommendations for diagnosis, rehabilitation, and injury prevention. J Orthop Sports Phys Ther 2010;40:67-81.',
        'Askling CM et al. Acute hamstring injuries in Swedish elite football: a prospective randomised controlled clinical trial comparing two rehabilitation protocols. Br J Sports Med 2013;47:953-959.',
        'Mendiguchia J, Brughelli M. A return-to-sport algorithm for acute hamstring injuries. Phys Ther Sport 2011;12:2-14.',
        'Ardern CL et al. 2016 Consensus statement on return to sport from the First World Congress in Sports Physical Therapy, Bern. Br J Sports Med 2016;50:853-864.',
      ],
      banderas: ['Dolor muy agudo con sensación de desgarro y hematoma grande que baja por la pierna', 'No puede caminar sin cojear pasados unos días', 'Dolor en la zona del isquion (abajo del glúteo) después de una arrancada', 'Dolor de noche o en reposo que no mejora', 'Recaída: si vuelve, vuelve a evaluación antes de seguir'],
      etapas: [
        E({ nombre: 'Etapa 1 · Agudo: proteger y moverse sin dolor', running: 'no', maxIntens: 'suave', evitar: ['impacto', 'sprint', 'bajada', 'intervalos', 'tecnico', 'aceleracion'], factor: 0.5, maxMin: 40,
          pautas: [DOLOR(3), 'no fuerces el estiramiento de la parte de atrás del muslo ni hagas rebotes: si tira o pincha, parás', 'en la bici, pedaleo liviano y sin arrancadas fuertes ni subidas de pie', FUERZA],
          pasa: 'Camina sin dolor ni cojera, dolor ≤ 3/10 en la vida diaria y sin molestia al palpar la zona; recién ahí empieza el trabajo de fuerza específico con el kinesiólogo.' }),
        E({ nombre: 'Etapa 2 · Caminata y bici: recuperar la carga', running: 'no', maxIntens: 'media', evitar: ['impacto', 'sprint', 'bajada', 'tecnico', 'aceleracion', 'cadencia-baja'], factor: 0.8, maxMin: 60,
          pautas: [DOLOR(3), 'sin arrancadas fuertes ni subidas de pie en la bici', 'sumá tiempo de a poco, no más de un 10% por semana', FUERZA],
          pasa: 'Pedalea 45 minutos y camina 60 sin dolor; fuerza de isquiotibiales en progresión y sin dolor en los controles del kinesiólogo.' }),
        E({ nombre: 'Etapa 3 · Caminata y trote', running: 'caminata-trote', trotes: 2, maxIntens: 'suave', evitar: ['sprint', 'bajada', 'intervalos', 'tecnico', 'aceleracion'], factor: 0.8, maxMin: 60,
          pautas: [DOLOR(3), 'el trote es suave y parejo: nada de arrancadas ni de pasos largos', 'si aparece un tirón, cortás ahí y avisás: no se «camina el dolor»', FUERZA],
          pasa: 'Trota 20-30 minutos seguidos sin dolor ni molestia al día siguiente; fuerza excéntrica de isquiotibiales con diferencia menor a ~10% entre piernas (criterio del kinesiólogo).' }),
        E({ nombre: 'Etapa 4 · Trote continuo y aceleraciones suaves', running: 'suave', maxIntens: 'media', evitar: ['sprint', 'bajada', 'intervalos', 'tecnico'], factor: 0.9,
          pautas: [DOLOR(3), 'las aceleraciones llegan a un ritmo fuerte pero sin llegar a la velocidad máxima', 'sumá una sola cosa nueva por semana y esperá 48 horas para ver cómo responde el muslo', 'las pasadas a máxima velocidad y los cambios de dirección van en el plan «Retorno a la cancha», con el alta del kinesiólogo', FUERZA],
          pasa: 'Corre 30 minutos continuos y hace aceleraciones progresivas sin dolor ni molestia al día siguiente; recién entonces se pasa a los sprints.' }),
      ],
    },

    tobillo: {
      nombre: 'Esguince de tobillo', zona: 'Tobillo',
      resumen: 'Torcedura del tobillo con dolor e hinchazón del lado externo. Se vuelve a la actividad de forma progresiva, sin reposo absoluto, y el terreno irregular y los giros son lo último.',
      base: [
        'Vuurberg G et al. Diagnosis, treatment and prevention of ankle sprains: update of an evidence-based clinical guideline. Br J Sports Med 2018;52:956.',
        'Martin RL et al. Ankle Stability and Movement Coordination Impairments: Lateral Ankle Ligament Sprains Revision 2021. J Orthop Sports Phys Ther 2021;51:CPG1-CPG80.',
        'Bleakley CM et al. Effect of accelerated rehabilitation on function after ankle sprain: randomised controlled trial. BMJ 2010;340:c1964.',
      ],
      banderas: ['No puede apoyar el pie ni dar cuatro pasos seguidos (descartar fractura)', 'Dolor sobre el hueso, no sobre el ligamento (punta del peroné, base del quinto metatarsiano)', 'Hinchazón que no baja en una semana o inestabilidad que se repite', 'Adormecimiento, pie frío o pálido', 'Sin mejoría en 6 semanas'],
      etapas: [
        E({ nombre: 'Etapa 1 · Agudo: cuidar y volver a apoyar', running: 'no', maxIntens: 'suave', evitar: ['impacto', 'tecnico', 'sprint', 'bajada', 'intervalos', 'aceleracion'], factor: 0.5, maxMin: 40,
          pautas: [DOLOR(3), 'caminá sobre terreno parejo y firme, nada de pasto alto ni de piedras', 'si te indicaron vendaje o tobillera, usala', FUERZA],
          pasa: 'Camina sin cojera y sin dolor al apoyar, la hinchazón bajó y el tobillo recupera el movimiento.' }),
        E({ nombre: 'Etapa 2 · Caminata y bici: sumar tiempo', running: 'no', maxIntens: 'media', evitar: ['impacto', 'tecnico', 'sprint', 'bajada', 'aceleracion'], factor: 0.8, maxMin: 60,
          pautas: [DOLOR(3), 'terreno parejo todavía; los senderos con piedras y raíces más adelante', 'sumá tiempo de a poco, no más de un 10% por semana', FUERZA],
          pasa: 'Camina 45-60 minutos sin dolor ni hinchazón posterior; sostiene el equilibrio en un pie sin dolor (control del kinesiólogo).' }),
        E({ nombre: 'Etapa 3 · Caminata y trote por terreno parejo', running: 'caminata-trote', trotes: 2, maxIntens: 'suave', evitar: ['tecnico', 'sprint', 'bajada', 'intervalos', 'aceleracion'], factor: 0.8, maxMin: 60,
          pautas: [DOLOR(3), 'el trote es por tierra firme y pareja', 'si el tobillo se hincha o se siente inestable, volvé a caminar y avisá', 'las piedras, las raíces y los giros todavía no', FUERZA],
          pasa: 'Completa caminata-trote sin dolor ni hinchazón a las 24 h; salta y aterriza en un pie con buen control (prueba del kinesiólogo).' }),
        E({ nombre: 'Etapa 4 · Trote continuo y terreno variado', running: 'suave', maxIntens: 'media', evitar: ['sprint', 'intervalos'], factor: 0.9,
          pautas: [DOLOR(3), 'el terreno irregular se suma de a poco: primero un tramo corto, después más', 'sumá una sola cosa nueva por semana', 'los giros rápidos y las pasadas a máxima velocidad van en el plan «Retorno a la cancha»', FUERZA],
          pasa: 'Corre 30 minutos por terreno variado sin dolor ni inestabilidad; recién entonces se pasa a los giros y a las pasadas rápidas.' }),
      ],
    },

    retorno: {
      nombre: 'Retorno a la cancha (fútbol, rugby): carrera y cambios de dirección', zona: 'Todo el cuerpo',
      resumen: 'Sirve después de una lesión del miembro inferior, cuando ya se corre sin dolor y falta volver a las acciones del deporte. La carrera específica vuelve por escalones —aceleraciones, cambios de dirección, pasadas a máxima velocidad— y cada uno se habilita por criterios, no por fecha. El contacto y el juego con el equipo los define el kinesiólogo junto con el preparador.',
      base: [
        'Ardern CL et al. 2016 Consensus statement on return to sport from the First World Congress in Sports Physical Therapy, Bern. Br J Sports Med 2016;50:853-864.',
        'Taberner M, Allen T, Cohen DD. Progressing rehabilitation after injury: consider the «control-chaos continuum». Br J Sports Med 2019;53:1132-1136.',
        'Gabbett TJ. The training-injury prevention paradox: should athletes be training smarter and harder? Br J Sports Med 2016;50:273-280 (los saltos bruscos de carga son una causa de lesión).',
        'Mendiguchia J, Brughelli M. A return-to-sport algorithm for acute hamstring injuries. Phys Ther Sport 2011;12:2-14 (la exposición progresiva a velocidad máxima como criterio de alta).',
      ],
      banderas: ['Dolor o inflamación nuevos después de una sesión que duran más de 24 horas', 'Sensación de inestabilidad o de que la articulación «se va»', 'Un tirón o molestia en el muslo al acelerar', 'Dolor que aumenta de una sesión a la siguiente', 'Cualquier golpe en la cabeza o mareo después de un impacto: consulta médica antes de seguir'],
      etapas: [
        E({ nombre: 'Etapa 1 · Trote continuo y base', running: 'suave', maxIntens: 'suave', evitar: ['sprint', 'intervalos', 'tecnico', 'aceleracion', 'cambios', 'bajada'], factor: 0.8, maxMin: 50,
          pautas: [DOLOR(3), 'solo trote continuo y parejo: sin arrancadas ni giros todavía', 'sumá tiempo de a poco, no más de un 10% por semana', 'el trabajo de fuerza y de control va por el plan de tu kinesiólogo o de tu preparador'],
          pasa: 'Trota 30 minutos seguidos sin dolor ni molestia a las 24 h; fuerza y saltos de rutina aprobados.' }),
        E({ nombre: 'Etapa 2 · Aceleraciones progresivas y cambios de ritmo', running: 'suave', maxIntens: 'media', evitar: ['sprint', 'cambios', 'tecnico'], factor: 0.9,
          pautas: [DOLOR(3), 'las aceleraciones se hacen de a poco: empezás suave y llegás a un ritmo fuerte, sin la velocidad máxima', 'sumá una sola cosa nueva por semana', 'los giros y las frenadas bruscas todavía no'],
          pasa: 'Completa aceleraciones progresivas hasta un ritmo fuerte sin dolor ni molestia al día siguiente.' }),
        E({ nombre: 'Etapa 3 · Cambios de dirección y frenadas', running: 'libre', maxIntens: 'media', evitar: ['sprint'], factor: 1,
          pautas: [DOLOR(3), 'los giros empiezan abiertos y a trote, y se van cerrando y acelerando de a poco', 'frenás en varios pasos antes de frenar en seco', 'sin contacto ni juego con el equipo todavía'],
          pasa: 'Hace giros y frenadas a velocidad de juego sin dolor, sin inestabilidad y sin molestia al día siguiente.' }),
        E({ nombre: 'Etapa 4 · Pasadas a máxima velocidad y acciones del partido (sin contacto)', running: 'libre', maxIntens: 'alta', evitar: [], factor: 1,
          pautas: [DOLOR(3), 'las pasadas rápidas empiezan al 80% y se van acercando a la velocidad máxima en varias sesiones, nunca de golpe', 'una sesión fuerte por vez y al día siguiente algo suave', 'sin contacto ni juego con el equipo todavía'],
          pasa: 'Hace pasadas a máxima velocidad y repetidas sin dolor ni molestia al día siguiente; tolera el volumen de una semana de entrenamiento del equipo.' }),
        E({ nombre: 'Etapa 5 · Preparado para volver con el equipo', running: 'libre', maxIntens: 'alta', evitar: [], factor: 1,
          pautas: [DOLOR(3), 'el contacto y los entrenamientos con el grupo los habilita tu kinesiólogo junto con tu preparador: este plan es solo tu parte de carrera', 'las primeras semanas con el equipo, mantené una sesión de este plan para no pegar un salto de carga'],
          pasa: 'Cumple los criterios de retorno al deporte (fuerza, saltos, velocidad, confianza) y el equipo médico y técnico lo habilitan.' }),
      ],
    },
  };

  // Los giros, las frenadas y las pasadas a máxima velocidad nunca se habilitan solos desde una lesión: solo el plan de retorno los reintroduce, por escalones
  Object.keys(CONDICIONES).forEach(id => { if (id !== 'retorno') CONDICIONES[id].etapas.forEach(e => { if (e.evitar.indexOf('cambios') < 0) e.evitar.push('cambios'); }); });
  // Y la caminata hacia atrás y de costado no entra en la primera etapa de ninguna condición (la fase irritable o recién operada): empieza desde la segunda
  Object.keys(CONDICIONES).forEach(id => { const e = CONDICIONES[id].etapas[0]; if (e.evitar.indexOf('marcha-variada') < 0) e.evitar.push('marcha-variada'); });

  // Con cuántas etapas arranca cada una y cómo se llama, para que la pantalla pueda ofrecerlas
  function lista() {
    return Object.keys(CONDICIONES).map(id => ({ id, nombre: CONDICIONES[id].nombre, zona: CONDICIONES[id].zona,
      etapas: CONDICIONES[id].etapas.map((e, i) => ({ n: i + 1, nombre: e.nombre })) }));
  }

  const exportar = { CONDICIONES, lista };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoCondiciones = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
