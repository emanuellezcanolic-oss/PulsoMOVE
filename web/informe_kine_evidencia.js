// PulsoMOVE · Informe kinésico: evidencia con cita (Emanuel, 15/12/2026).
// Son los textos y las referencias de los informes aprobados por el Lic. Lezcano (10 y 11/12/2026). Nada se agrega acá sin cita verificada.
// Es la misma biblioteca de la skill informe-kinesico-move (scripts/biblioteca_evidencia.json), con el lugar del informe donde va cada bloque.
(function (raiz) {
  const D = {
  "referencias": {
    "wong2016": "Wong JJ, et al. Clinical practice guidelines for the noninvasive management of low back pain (OPTIMa). *Eur J Pain*. 2016.",
    "oliveira2018": "Oliveira CB, et al. Clinical practice guidelines for the management of non-specific low back pain in primary care: an updated overview. *Eur Spine J*. 2018.",
    "comachio2024": "Comachio J, et al. Clinical guidelines are silent on the recommendation of physical activity and exercise therapy for low back pain. *J Sci Med Sport*. 2024.",
    "zhou2024": "Zhou T, et al. Recent clinical practice guidelines for the management of low back pain: a global comparison. *BMC Musculoskelet Disord*. 2024.",
    "zaina2023": "Zaina F, et al. Clinical practice guidelines for non-specific low back pain: WHO Package of Interventions for Rehabilitation. *Arch Phys Med Rehabil*. 2023.",
    "waddell1997": "Waddell G, et al. Systematic reviews of bed rest and advice to stay active for acute low back pain. *Br J Gen Pract*. 1997.",
    "hagen2005": "Hagen KB, et al. The updated Cochrane review of bed rest for low back pain and sciatica. *Spine*. 2005.",
    "dahm2010": "Dahm KT, et al. Advice to rest in bed versus advice to stay active for acute low-back pain and sciatica. *Cochrane Database Syst Rev*. 2010.",
    "hayden2021": "Hayden JA, et al. Exercise therapy for chronic low back pain. *Cochrane Database Syst Rev*. 2021.",
    "cashin2021": "Cashin AG, et al. Making exercise count: considerations for the role of exercise in back pain treatment. *Musculoskeletal Care*. 2021.",
    "bull2020": "Bull FC, et al. World Health Organization 2020 guidelines on physical activity and sedentary behaviour. *Br J Sports Med*. 2020;54(24):1451-1462.",
    "mliczek2026": "Mliczek A, et al. Iliotibial Band Syndrome (ITBS) – etiology, diagnosis and physiotherapeutic management. A literature review. *Quality in Sport*. 2026.",
    "ferrero2026": "Ferrero A, et al. Revisión sistemática sobre el síndrome de la banda iliotibial. *Orthop Res Rev*. 2026.",
    "sanchez2024": "Sanchez-Alvarado A, et al. Effects of conservative treatment strategies for iliotibial band syndrome on pain and function in runners: a systematic review. *Front Sports Act Living*. 2024.",
    "fredericson2000": "Fredericson M, et al. Hip abductor weakness in distance runners with iliotibial band syndrome. *Clin J Sport Med*. 2000;10(3):169-175.",
    "gabbett2016": "Gabbett TJ. The training—injury prevention paradox: should athletes be training smarter and harder? *Br J Sports Med*. 2016.",
    "bowen2019": "Bowen L, et al. Spikes in acute:chronic workload ratio (ACWR) associated with a 5–7 times greater injury rate in English Premier League football players. *Br J Sports Med*. 2019.",
    "ding2026": "Ding L, et al. Acute:chronic workload ratio and load management for team sports: a multilevel meta-analysis. *Front Public Health*. 2026.",
    "miccio2021": "Miccio S, et al. *Muscles Ligaments Tendons J*. 2021 (síndrome de la banda iliotibial)."
  },
  "bloques": {
    "lumbar_guia_activo": {
      "recomendacion": "**Mantenerse activo** y retomar las actividades habituales.",
      "respaldo": "Las guías de alta calidad para dolor lumbar agudo indican animar a volver a la actividad (Wong 2016; Oliveira 2018). En una revisión de 18 guías, 16 recomendaron mantenerse activo y todas, al menos un tipo de ejercicio supervisado (Comachio 2024).",
      "refs": [
        "wong2016",
        "oliveira2018",
        "comachio2024"
      ],
      "lugar": "guias",
      "nombre": "Dolor lumbar: mantenerse activo"
    },
    "lumbar_guia_reposo": {
      "recomendacion": "**Evitar el reposo en cama.** Si hay reposo, que sea el mínimo.",
      "respaldo": "Las guías recomiendan evitar el reposo en cama (Oliveira 2018). El reposo no es un tratamiento eficaz y puede retrasar la recuperación (Waddell 1997); frente al consejo de mantenerse activo, produce algo más de dolor y menor recuperación funcional (Hagen 2005; Dahm 2010).",
      "refs": [
        "oliveira2018",
        "waddell1997",
        "hagen2005",
        "dahm2010"
      ],
      "lugar": "guias",
      "nombre": "Dolor lumbar: evitar el reposo en cama"
    },
    "lumbar_guia_ejercicio": {
      "recomendacion": "**Ejercicio** en el dolor lumbar persistente.",
      "respaldo": "Las guías recomiendan ejercicio terapéutico en el dolor lumbar crónico (Zhou 2024; Wong 2016). Es probablemente más eficaz que no tratar y que la educación sola (Hayden 2021).",
      "refs": [
        "zhou2024",
        "wong2016",
        "hayden2021"
      ],
      "lugar": "guias",
      "nombre": "Dolor lumbar: ejercicio en el dolor persistente"
    },
    "lumbar_guia_educacion": {
      "recomendacion": "**Educación y autocuidado.**",
      "respaldo": "Todo paciente con dolor lumbar debe recibir educación, tranquilización y pautas de autocontrol (Wong 2016), incluyendo expectativas de recuperación y mantenimiento de las actividades habituales (Zaina 2023).",
      "refs": [
        "wong2016",
        "zaina2023"
      ],
      "lugar": "guias",
      "nombre": "Dolor lumbar: educación y autocuidado"
    },
    "lumbar_guias_nota": {
      "texto": "Las guías coinciden en el sentido general, pero aportan poco detalle sobre el tipo, la intensidad y la frecuencia del ejercicio (Comachio 2024).",
      "refs": [
        "comachio2024"
      ],
      "lugar": "guias_nota",
      "nombre": ""
    },
    "lumbar_plan_ejercicio": {
      "texto": "**Ejercicio supervisado y progresivo:** fuerza de piernas y cadera, estabilidad del tronco y control motor (Hayden 2021).",
      "refs": [
        "hayden2021"
      ],
      "lugar": "plan",
      "nombre": "Dolor lumbar: ejercicio supervisado y progresivo"
    },
    "lumbar_plan_educacion": {
      "texto": "**Educación y adherencia:** comprender el dolor y sostener la práctica en el tiempo (Cashin 2021).",
      "refs": [
        "cashin2021"
      ],
      "lugar": "plan",
      "nombre": "Dolor lumbar: educación y adherencia"
    },
    "lumbar_plan_actividad": {
      "texto": "**Actividad física regular:** fuerza al menos 2 días por semana (Bull 2020).",
      "refs": [
        "bull2020"
      ],
      "lugar": "plan",
      "nombre": "Actividad física regular (fuerza 2 días por semana)"
    },
    "cintilla_diagnostico": {
      "texto": "El diagnóstico del síndrome de la cintilla iliotibial es principalmente clínico, basado en la historia y en el dolor sobre el epicóndilo femoral lateral, con los tests de Noble y Ober como apoyo (Mliczek et al., 2026). No existen criterios diagnósticos estandarizados (Ferrero et al., 2026).",
      "refs": [
        "mliczek2026",
        "ferrero2026"
      ],
      "lugar": "nota_pruebas",
      "nombre": "Cintilla iliotibial: cómo se diagnostica"
    },
    "cintilla_etapa_aguda": {
      "texto": "**Etapa aguda (primeros días):** reposo relativo, es decir, reducir la carga y evitar correr y las actividades que reproducen el dolor (Mliczek et al., 2026). Mantener actividad que no genere dolor, como caminar suave. En esta fase se utilizan medios como hielo y ondas de choque, y el trabajo de estiramiento y fortalecimiento se incorpora al salir de la fase aguda (Miccio et al., 2021).",
      "refs": [
        "mliczek2026",
        "miccio2021"
      ],
      "lugar": "plan",
      "nombre": "Cintilla iliotibial: etapa aguda"
    },
    "cintilla_fortalecimiento": {
      "texto": "**Fortalecimiento de cadera:** el eje del tratamiento es el fortalecimiento de los abductores de cadera, en especial el glúteo medio, junto con la cadena cinética (Mliczek et al., 2026; Sanchez-Alvarado et al., 2024). En corredores con este síndrome, un programa de 6 semanas centrado en el glúteo medio permitió volver a correr sin dolor a 22 de 24 deportistas (Fredericson et al., 2000). Se progresa de ejercicios sin carga a ejercicios con carga y a un pie, siempre sin dolor.",
      "refs": [
        "mliczek2026",
        "sanchez2024",
        "fredericson2000"
      ],
      "lugar": "plan",
      "nombre": "Cintilla iliotibial: fortalecimiento de cadera"
    },
    "cintilla_foco": {
      "texto": "El foco está en el fortalecimiento más que en el estiramiento de la cintilla (Mliczek et al., 2026).",
      "refs": [
        "mliczek2026"
      ],
      "lugar": "plan",
      "nombre": "Cintilla iliotibial: fortalecer más que estirar"
    },
    "cintilla_carga_factores": {
      "texto": "En el síndrome de la cintilla iliotibial, los errores de entrenamiento figuran entre los factores asociados, junto con la mecánica de cadera y rodilla (Mliczek et al., 2026).",
      "refs": [
        "mliczek2026"
      ],
      "lugar": "carga_contexto",
      "nombre": "Cintilla iliotibial: errores de entrenamiento"
    }
  }
};
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
  else raiz.PulsoKineEvidencia = D;
})(typeof window !== 'undefined' ? window : globalThis);
