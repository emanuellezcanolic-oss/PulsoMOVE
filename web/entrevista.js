// La entrevista de la app de reclutamiento, copiada tal cual (preguntas, pesos y veredicto) a PulsoMOVE (17/12/2026).
(function (raiz) {
  'use strict';

  function bloques(perfil) {
      // sin tildes: con «Kinesiólogo» la app vieja no encontraba «kinesio» y mostraba las preguntas generales
      var sp = (perfil||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      var isKine = sp.includes('kinesio') || sp.includes('fisio');
      var isEntrenador = sp.includes('entrenador') || sp.includes('personal trainer') || sp.includes('profesor') || sp.includes('educacion fisica') || sp.includes('educación física');
      var isNutricion = sp.includes('nutri');
      var isRecepcion = sp.includes('recep') || sp.includes('administra');

      return [
          {
              titulo: 'BLOQUE 1 — Estructura Personal',
              color: '#667eea',
              preguntas: [
                  { texto: '¿Cómo empezó tu semana y qué es lo primero que hacés al levantarte?', hint: 'Buscá: rutinas, estructura mental, proactividad.', peso: 1 },
                  { texto: '¿Quién arma la cama en tu casa y cada cuánto? ¿Qué 3 hábitos diarios te ponen orgulloso/a?', hint: 'Buscá: disciplina, orden, autoexigencia.', peso: 1.5 },
                  { texto: '¿Cómo es un fin de semana típico en tu vida?', hint: 'Buscá: equilibrio, actividad física, descanso activo.', peso: 1 },
                  { texto: 'Contame algo significativo que te haya pasado (un error o fracaso) y qué aprendiste.', hint: 'Buscá: accountability, no culpar a terceros, aprendizaje.', peso: 1.5 },
                  { texto: 'Contame de una situación laboral donde las cosas salieron muy mal. ¿Cuál fue tu responsabilidad en eso?', hint: 'Buscá: locus de control interno, madurez.', peso: 2 },
                  { texto: '¿Cuáles son tus tres valores no negociables en un ambiente laboral?', hint: 'Buscá: alineación con MOVE, integridad, compromiso.', peso: 1.5 },
              ]
          },
          {
              titulo: 'BLOQUE 2 — Excelencia Técnica',
              color: '#f59e0b',
              preguntas: isKine ? [
                  { texto: 'Llega un paciente post-op de LCA: ¿Qué evaluaciones de rendimiento usás y por qué?', hint: 'Buscá: tests específicos (Limb Symmetry, hop tests), razonamiento clínico.', peso: 2 },
                  { texto: '¿Cómo convencés a un corredor de que debe hacer entrenamiento de fuerza?', hint: 'Buscá: educación al paciente, evidencia científica.', peso: 1.5 },
                  { texto: '¿Qué es lo que NO puede faltar en tu indagación inicial con un nuevo ingresante?', hint: 'Buscá: anamnesis completa, objetivos, red flags.', peso: 1.5 },
                  { texto: 'Un paciente con dolor crónico tiene pánico a moverse. ¿Cómo construís confianza para el primer ejercicio?', hint: 'Buscá: kinesiofobia, graded exposure, vínculo terapéutico.', peso: 2 },
                  { texto: '¿Cómo manejás a un paciente que se vuelve dependiente de la camilla y se resiste a ganar autonomía?', hint: 'Buscá: límites profesionales, educación en dolor.', peso: 1.5 },
              ] : isEntrenador ? [
                  { texto: 'Un deportista quiere mejorar su salto vertical: ¿Qué evaluaciones usás y cómo periodizás?', hint: 'Buscá: CMJ, encoder, periodización específica.', peso: 2 },
                  { texto: '¿Cómo detectás desbalances musculares en un atleta joven y cómo los corregís?', hint: 'Buscá: FMS, asimetrías, plan correctivo.', peso: 1.5 },
                  { texto: '¿Qué es lo que NO puede faltar en la primera consulta con un nuevo ingresante?', hint: 'Buscá: historial, objetivos, evaluación funcional.', peso: 1.5 },
                  { texto: 'Tenés un alumno "sabelotodo" que cuestiona tus ejercicios frente al grupo. ¿Cómo retomás el liderazgo?', hint: 'Buscá: manejo de egos, asertividad, no entrar en conflicto.', peso: 2 },
                  { texto: '¿Cómo te das cuenta, antes de que deje de venir, que un alumno está perdiendo el entusiasmo?', hint: 'Buscá: detección temprana, acción proactiva.', peso: 1.5 },
              ] : isNutricion ? [
                  { texto: 'Un paciente se larga a llorar porque el estrés lo desbordó. ¿Qué hacés con los 15 minutos que quedan?', hint: 'Buscá: inteligencia emocional, derivación, contención.', peso: 2 },
                  { texto: '¿Cómo manejás a un paciente perfeccionista que se castiga cuando no cumple el plan al 100%?', hint: 'Buscá: negociación, flexibilidad cognitiva, adherencia.', peso: 2 },
                  { texto: '¿Cómo convencés a un paciente resistente al cambio de que pequeñas modificaciones valen la pena?', hint: 'Buscá: motivational interviewing, empatía.', peso: 1.5 },
              ] : isRecepcion ? [
                  { texto: 'Entra un socio con lenguaje corporal de pésimo día. ¿Cómo adaptás tu atención?', hint: 'Buscá: lectura de personas, hospitalidad, empatía activa.', peso: 2 },
                  { texto: 'Tenés que decirle a un socio histórico que ya no puede usar su horario de siempre. ¿Cómo lo manejás?', hint: 'Buscá: comunicación asertiva, fidelización.', peso: 2 },
              ] : [
                  { texto: '¿Qué evaluaciones o herramientas usás para medir el progreso de tus clientes/pacientes?', hint: 'Buscá: métricas, evidencia, sistematización.', peso: 2 },
                  { texto: '¿Qué es lo que NO puede faltar en tu primera interacción con alguien nuevo?', hint: 'Buscá: escucha activa, diagnóstico, objetivos claros.', peso: 1.5 },
              ]
          },
          {
              titulo: 'BLOQUE 3 — Compromiso con MOVE',
              color: '#10b981',
              preguntas: [
                  { texto: 'Si el software de seguimiento falla, ¿cómo garantizás la calidad y el registro de tus próximas 4 sesiones?', hint: 'Buscá: cultura del dato, plan B, responsabilidad.', peso: 2 },
                  { texto: '¿Qué hacés cuando un paciente/socio empieza a faltar o pierde la motivación?', hint: 'Buscá: fidelización, proactividad, venta de salud.', peso: 1.5 },
                  { texto: '¿Qué hacés cuando un socio te ignora una corrección después de haberle dedicado mucho tiempo?', hint: 'Buscá: paciencia, estrategias de persuasión vs. resignación.', peso: 1.5 },
                  { texto: 'Si hoy yo fuera un socio que entra por primera vez con vergüenza por su estado físico, ¿qué me dirías primero?', hint: 'Buscá: empatía real, servicio, no sermón.', peso: 1.5 },
                  { texto: 'Si tuvieras que dar una capacitación interna a tus compañeros, ¿sobre qué tema sería y cómo lo harías?', hint: 'Buscá: liderazgo, expertise, generosidad.', peso: 1.5 },
                  { texto: '¿Qué estás dispuesto/a a dar para que este equipo sea el mejor de la región?', hint: 'Buscá: ambición alineada, compromiso real.', peso: 2 },
                  { texto: '¿Qué tendría que pasar en los próximos 6 meses para que sientas que aceptar este trabajo fue la mejor decisión de tu vida?', hint: 'Buscá: expectativas realistas, visión compartida con MOVE.', peso: 1.5 },
              ]
          }
      ];
  }

  const claves = perfil => {
    const lista = [];
    bloques(perfil).forEach((b, i) => b.preguntas.forEach((q, j) => lista.push({ clave: 'b' + i + 'q' + j, q: q, bloque: b })));
    return lista;
  };
  const nota = (r, clave) => { const n = Number(r && r[clave]); return n >= 1 && n <= 5 ? n : 0; };

  // Igual que en la app vieja: la pregunta sin puntuar cuenta como cero. Sin ninguna puntuada no hay puntaje.
  function puntaje(perfil, respuestas) {
    let suma = 0, peso = 0, alguna = false;
    claves(perfil).forEach(({ clave, q }) => {
      const n = nota(respuestas, clave);
      if (n) alguna = true;
      suma += n * q.peso;
      peso += q.peso;
    });
    return alguna ? Math.round((suma / (peso * 5)) * 100) : null;
  }

  const faltan = (perfil, respuestas) => claves(perfil).filter(x => !nota(respuestas, x.clave)).length;

  function veredicto(p) {
    if (p >= 70) return { clase: 'verde', texto: '✅ CONTRATAR' };
    if (p >= 45) return { clase: 'amarillo', texto: '⚠️ OBSERVAR' };
    return { clase: 'rojo', texto: '❌ DESCARTAR' };
  }

  // Deja siempre la misma forma. Lo importado traía la devolución de la IA en «nota»; lo cargado con los cinco
  // puntajes anteriores de PulsoMOVE traía ahí una nota escrita a mano.
  function normalizar(e) {
    const x = e || {};
    const respuestas = x.respuestas || {};
    const porPreguntas = Object.keys(respuestas).some(k => /^b\d+q\d+$/.test(k));
    const suelta = x.nota || '';
    return {
      respuestas: respuestas, obs: x.obs || {}, seguimiento: x.seguimiento || {}, proximo: x.proximo || '', perfil: x.perfil || '',
      ia: x.ia || (porPreguntas ? suelta : ''),
      notas: x.notas || (porPreguntas ? '' : suelta),
    };
  }

  function pedidoIA(c, e) {
    let resumen = '';
    bloques(c.especialidad).forEach((b, i) => {
      resumen += b.titulo + ':\n';
      b.preguntas.forEach((q, j) => {
        const k = 'b' + i + 'q' + j, o = (e.obs || {})[k];
        resumen += '- ' + q.texto + ' → Puntaje: ' + (nota(e.respuestas, k) || 'Sin puntuar') + (o ? ' | Obs: ' + o : '') + '\n';
      });
    });
    return 'Actuá como un PhD en Psicología Organizacional y Selección de Personal. Analizá las respuestas de la entrevista del candidato para el puesto de '
      + (c.especialidad || 'profesional de salud') + ' en MOVE (centro de kinesiología y entrenamiento de alto rendimiento).\n\nDatos del candidato: '
      + c.nombre + ' | Score automático: ' + (puntaje(c.especialidad, e.respuestas) || 0) + '/100\n\nResumen de la entrevista (puntaje 1-5 por pregunta):\n' + resumen
      + '\n\nTu análisis debe incluir:\n1. BANDERAS ROJAS (actitudes peligrosas o riesgosas detectadas)\n2. BANDERAS VERDES (fortalezas y rasgos de líder)\n3. VEREDICTO FINAL: CONTRATAR / OBSERVAR (con capacitación) / DESCARTAR\n4. Justificación breve del veredicto en 2-3 oraciones.\n\nSé directo y profesional. No repitas los puntajes, interpretá los patrones.';
  }

  const SEGUIMIENTO = [['cv', '📄 CV revisado', false], ['videollamada', '📹 Video llamada', true], ['tecnica', '🔧 Entrevista técnica', true],
    ['rrhh', '👥 Entrevista RRHH', true], ['oferta', '💼 Oferta enviada', false]];

  raiz.PulsoEntrevista = { bloques, claves, puntaje, faltan, veredicto, normalizar, pedidoIA, SEGUIMIENTO };
})(typeof window !== 'undefined' ? window : globalThis);
