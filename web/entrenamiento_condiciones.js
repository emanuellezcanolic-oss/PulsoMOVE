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
  };

  // Con cuántas etapas arranca cada una y cómo se llama, para que la pantalla pueda ofrecerlas
  function lista() {
    return Object.keys(CONDICIONES).map(id => ({ id, nombre: CONDICIONES[id].nombre, zona: CONDICIONES[id].zona,
      etapas: CONDICIONES[id].etapas.map((e, i) => ({ n: i + 1, nombre: e.nombre })) }));
  }

  const exportar = { CONDICIONES, lista };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoCondiciones = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
