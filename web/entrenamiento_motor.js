// PulsoMOVE · Motor del generador de planes de entrenamiento (Emanuel, 07/12/2026).
// Es el motor de EntrenadorMOVE (prompt, bibliotecas, escala por nivel, armado por tramos, formato ficha, revisión automática)
// traído tal cual: se copió por bloques, no se reescribió, para no cambiar lo que ya estaba afinado. Lo único distinto:
//   · No toca la pantalla ni guarda nada: recibe los datos y devuelve el plan (ver generar).
//   · La IA se llama por el servidor (H.llamarIA). La clave nunca pasa por el navegador.
//   · Todo texto que se dibuja se escapa: los planes se comparten entre profes.
(function (raiz) {
let _H=null;   // lo que la pantalla le presta al motor: progreso(msg) y llamarIA(ruta, cuerpo)
let _modelo="";
let _cab={logo:"",profe:""};   // membrete de impresión: logo del club y quién imprime
function usarCabecera(logo,profe,texto){_cab={logo:String(logo||""),profe:String(profe||""),texto:String(texto||"")}}
function getGroqModel(){return _modelo||GROQ_MODEL_FALLBACK}
function usarModelo(m){if(String(m||"")!==_modelo)_charsPorTok=3.4;_modelo=String(m||"")}
function respuestaIA(r){
  const cuerpo=String((r&&r.cuerpo)||""), estado=Number(r&&r.estado)||0;
  const res={ok:estado>=200&&estado<300,status:estado,
    json:async()=>JSON.parse(cuerpo), text:async()=>cuerpo};
  res.clone=()=>res;
  return res;
}
// Ya no hay un lugar donde cargar la clave: es una sola y vive en el servidor

function edad(fn){if(!fn)return"—";return Math.floor((Date.now()-new Date(fn))/ 31557600000)}
function wtotal(m){return["lun","mar","mie","jue","vie","sab","dom"].reduce((s,d)=>s+(parseFloat(m[d])||0),0)}
function calcACWR(a){
  const m=a.metricas||[];if(!m.length)return null;
  const tots=m.map(x=>parseFloat(wtotal(x).toFixed(1)));
  const ag=tots.slice(-1)[0]||0;
  const sl=tots.slice(-4);
  const cr=sl.length?sl.reduce((s,v)=>s+v,0)/sl.length:0;
  return cr>0?ag/cr:null;
}
function acwrBadge(a){
  const v=calcACWR(a);if(!v)return"";
  if(v<0.8)return`<span class="badge bb">ACWR:${v.toFixed(2)}</span>`;
  if(v<=1.3)return`<span class="badge bg">ACWR:${v.toFixed(2)}</span>`;
  if(v<=1.5)return`<span class="badge bo">ACWR:${v.toFixed(2)}</span>`;
  return`<span class="badge br">ACWR:${v.toFixed(2)}</span>`;
}
const FIELD_SPORTS=["Fútbol","Rugby","Hockey","Basketball","Tenis","Voley","Pádel","Atletismo de Campo","Deportes de Combate","Handball", "Squash", "Golf", "Béisbol / Sóftbol", "Patín", "Gimnasia", "Escalada", "Surf / SUP", "Kayak", "Snowboard"];
function isFieldSport(d){return FIELD_SPORTS.some(s=>d&&d.startsWith(s.split(" ")[0]));}
const GROQ_MODEL_PREF=["llama-3.3-70b-versatile","llama-3.1-70b-versatile","moonshotai/kimi-k2-instruct-0905","moonshotai/kimi-k2-instruct","openai/gpt-oss-120b","meta-llama/llama-4-maverick-17b-128e-instruct","deepseek-r1-distill-llama-70b","qwen/qwen3-32b","meta-llama/llama-4-scout-17b-16e-instruct","openai/gpt-oss-20b","llama-3.1-8b-instant","gemma2-9b-it"];
/* modelos que no sirven para generar texto (audio, imagen, moderación) */
const GROQ_MODEL_EXCLUDE=/whisper|tts|guard|embed|playai|moderation|safety|prompt-?guard/i;
const GROQ_MODEL_FALLBACK="llama-3.3-70b-versatile";
function elegirModelo(ids){
  for(const pref of GROQ_MODEL_PREF)if(ids.includes(pref))return pref;
  return ids[0]||"";
}
const RUN_LIB=`BIBLIOTECA RUNNING (esto es TU fundamento como entrenador; NO nombres a estos autores dentro del plan):
ZONAS E INTENSIDADES (Daniels, "Daniels' Running Formula", sistema VDOT): cada sesión con un propósito claro.
- E (fácil, ~65-79% FCmáx): base aeróbica, capilarización, corazón; ritmo conversacional; la mayoría del volumen.
- M (ritmo de maratón).
- T (umbral, "cómodamente duro", ~ritmo sostenible 1 h): eleva el umbral de lactato; tempo continuo 20-40 min o cruise intervals con pausa corta.
- I (intervalos, ~95-100% VO2máx): repeticiones de 3-5 min; sube el VO2máx.
- R (repeticiones, más rápido que ritmo de 1500-3000 m): repes cortas con recuperación completa; velocidad y economía de carrera.
Fijar ritmos con el VDOT del atleta; si no hay dato, usar rangos por nivel, nunca inventar valores.
MARATÓN (Pfitzinger & Douglas, "Advanced Marathoning"): mesociclos resistencia base → umbral+resistencia → específico de carrera → afinamiento (taper). Tipos de sesión: recuperación, aeróbico general, medio-largo, tirada larga, umbral (LT/tempo), VO2máx, ritmo de maratón y carreras de preparación (tune-up). Construcción progresiva del volumen y recuperación entre sesiones de calidad.
ULTRA / TRAIL (Koop, "Training Essentials for Ultrarunning"): la intensidad bien dosificada pesa más que solo acumular kilómetros; entrenar con especificidad al terreno de la carrera (desnivel positivo/vertical y tipo de superficie); periodización hacia el evento; ensayar la estrategia de alimentación e hidratación y hacer "gut training" (entrenar el intestino), porque en ultra la nutrición decide la carrera.
DISTRIBUCIÓN (Seiler / Fitzgerald, "80/20 Running"): ~80% del tiempo en baja intensidad (E) y ~20% en alta (T/I/R); lo fácil, realmente fácil.
PERIODIZACIÓN Y CARGA: de lo general a lo específico; microciclos con descarga periódica; cadencia objetivo ~170-185 ppm; progresión conservadora del volumen (~≤10%/sem) y respetar el ACWR 0.8-1.3 (Gabbett).`;
const CIC_LIB=`BIBLIOTECA CICLISMO (esto es TU fundamento como entrenador; NO nombres a estos autores dentro del plan):
FUNDAMENTO (Allen & Coggan, "Training and Racing with a Power Meter"): FTP como ancla; 7 zonas de potencia; carga por TSS/IF/NP; PMC → CTL (fitness, 42 d), ATL (fatiga, 7 d), TSB (frescura). Rampa de CTL segura ≤ ~5-8 TSS/semana.
INTENSIDAD (Friel, "Manual de entrenamiento del ciclista", 4ª ed): la intensidad es el factor decisivo, no solo el volumen. Construir primero una base aeróbica amplia (modelo pirámide) antes de la alta intensidad. Medir con potencia (ideal), FC o RPE de Borg; el umbral funcional (FTP/UL) es la referencia central.
PERIODIZACIÓN (Friel): períodos Preparación → Base → Fortalecimiento → Máximo → Carrera → Transición. De lo general a lo específico: volumen alto e intensidad baja al inicio; luego baja el volumen y sube la intensidad y la especificidad. Semana de descarga/recuperación cada 4ª semana (cada 3ª en mayores de 40) en Base y Fortalecimiento: NO saltarla. Apuntar a 2-3 picos de forma por año, no forma constante todo el año.
CAPACIDADES (Friel): resistencia aeróbica (casi todo el año), vigor/fuerza en bici (subidas, marchas largas), habilidades de velocidad (cadencia y técnica de pedaleo), resistencia muscular (tipo contrarreloj, clave), resistencia anaeróbica (VO2máx) y potencia (sprints).
SESIONES CLAVE (potencia): Z2 fondo largo (base metabólica y mitocondrial, San Millán); esfuerzo controlado sostenido al 88-94% del FTP; Umbral 2×20 min 95-105%; alternancias por encima y por debajo del umbral; VO2máx 5×3 min 110-120% o series 30/15 (Rønnestad). Cadencia 85-95 rpm. Distribución polarizada ~80/20 (Seiler): mayoría en Z2, minoría en Z4-Z5.
TEST (Friel): reevaluar FTP/potencia crítica cada 4-6 semanas para reajustar zonas y carga.`;

/* La app registra el volumen semanal en la pestaña Métricas y nunca se lo
   mandaba a la IA: sin ese dato, la semana 1 de todo plan era una adivinanza
   y el ACWR que el prompt pedía calcular no tenía de dónde salir. */
function bloqueCargaActual(a){
  const m=(a&&a.metricas)||[];
  const tots=m.map(x=>+wtotal(x).toFixed(1)).filter(v=>v>0);
  if(!tots.length) return `
📊 CARGA PREVIA: el profesor no cargó todavía el registro semanal de este atleta.
No tenés con qué anclar el punto de partida, así que arrancá conservador: la semana 1 tiene que ser claramente abordable y servir para medir dónde está parado. Decilo en una línea al principio del plan y ajustá desde ahí.`;
  const ult=tots.slice(-8);
  const prom=+(ult.reduce((x,v)=>x+v,0)/ult.length).toFixed(1);
  const ultima=ult[ult.length-1], pico=Math.max(...ult);
  const acwr=calcACWR(a);
  const fila=m[m.length-1]||{};
  const diasEnt=["lun","mar","mie","jue","vie","sab","dom"].filter(d=>parseFloat(fila[d])>0).length;
  const fcs=m.map(x=>parseFloat(x.fc)).filter(v=>v>0).slice(-3);
  let t=`
📊 CARGA REAL QUE VIENE HACIENDO (registro del profesor, últimas ${ult.length} semana${ult.length>1?"s":""}, en km):
- Semana a semana: ${ult.join(" / ")}
- Última: ${ultima} | Promedio: ${prom} | Máximo: ${pico}`;
  if(diasEnt) t+=`\n- Días que entrenó la última semana: ${diasEnt}`;
  if(fcs.length) t+=`\n- Frecuencia cardíaca en reposo: ${fcs.join(" / ")}`;
  if(acwr){
    const lec=acwr>1.3?"viene de un salto de carga; NO le subas el volumen todavía, esta primera semana sostené o bajá"
             :acwr<0.8?"viene de un parate o de semanas flojas; reconstruí de a poco, no retomes donde había quedado"
             :"la carga viene pareja; podés progresar normalmente";
    t+=`\n- Relación carga aguda/crónica: ${acwr.toFixed(2)} — ${lec}`;
  }
  t+=`
⚠️ ESTO MANDA SOBRE CUALQUIER VOLUMEN TEÓRICO. La semana 1 del plan arranca cerca de ${prom} km, con 10% más como techo. Si viene haciendo ${ultima} km, no le armes una semana de 100 km porque "corresponde a la fase". El plan continúa lo que esta persona ya hace; no empieza de cero ni de una tabla.`;
  return t;
}

/* Bibliotecas simplificadas para principiantes: las completas están llenas de
   FTP/TSS/sweet-spot y esa jerga se filtraba al plan de un debutante. */
const CIC_LIB_BASICO=`BIBLIOTECA CICLISMO — NIVEL INICIAL (fundamento para vos, el entrenador; NO copies esta jerga al plan):
BASE AERÓBICA (Friel; San Millán): al principio casi todo el trabajo es suave y continuo. En alguien que empieza, lo que más rinde es sumar tiempo arriba de la bici de forma cómoda y constante, no hacer series duras.
PROGRESIÓN SEGURA: subir el tiempo total no más de ~10% por semana; cada 3ª o 4ª semana bajar el volumen ~30% para asimilar. Nunca subir volumen y dificultad en la misma semana.
INTENSIDAD (Seiler 80/20): la enorme mayoría del tiempo tiene que ser suave, de charla cómoda. Lo poco intenso se hace bien descansado.
PRIMEROS PASOS: la prioridad es la constancia, la técnica básica (frenar, cambiar de marchas, tomar curvas, subir sentado) y la confianza en el terreno. La fuerza y la velocidad vienen después.
CADENCIA: pedalear cómodo alrededor de 80-90 pedaladas por minuto, sin trancarse en marchas duras.`;

const RUN_LIB_BASICO=`BIBLIOTECA RUNNING — NIVEL INICIAL (fundamento para vos, el entrenador; NO copies esta jerga al plan):
BASE AERÓBICA (Daniels; Seiler 80/20): casi todo el trabajo es trote suave y conversado. En alguien que empieza, la constancia rinde más que la intensidad.
PROGRESIÓN SEGURA: subir el tiempo total no más de ~10% por semana; cada 3ª o 4ª semana bajar ~30%. El salto de volumen es la causa más común de lesión en debutantes.
MÉTODO TROTE-CAMINATA: en las primeras semanas alternar minutos de trote suave con minutos de caminata es lo más seguro y efectivo; ir alargando el trote y acortando la caminata.
IMPACTO: correr sobre superficies blandas cuando se pueda, y no correr días seguidos hasta que la base esté armada.
TÉCNICA: pasos cortos y frecuentes, hombros relajados, respiración cómoda.`;

/* El plan se adapta al nivel del atleta: un principiante no debe recibir
   vatios, FTP ni series máximas, y el volumen arranca mucho más abajo. */
function bloqueNivel(nivel){
  const n=String(nivel||"").toLowerCase();
  if(n.indexOf("principiante")===0) return `
🟢 NIVEL DEL ATLETA: PRINCIPIANTE — ESTO MANDA SOBRE CUALQUIER OTRA INDICACIÓN:

LENGUAJE (lo lee alguien que recién arranca):
- CRITERIO: si el atleta no lo puede medir con un reloj común o con su propia sensación, no va en el plan. Quedan afuera todos los indicadores de laboratorio, de potenciómetro y de planilla de entrenador, y también sus siglas. Tampoco aclarás que no tenés ese dato: simplemente no se menciona.
- Nada de tablas de zonas, ni de porcentajes de frecuencia cardíaca, ni de pulsaciones calculadas a partir de la edad.
- La ÚNICA escala de esfuerzo es el RPE de 1 a 10, explicado en palabras: 1-3 muy suave (podrías cantar), 4-5 suave (charlás tranquilo), 6-7 exigente (hablás cortado), 8-10 muy fuerte (no podés hablar).
- Escribí "esfuerzo suave / moderado / fuerte", nunca "Z2" ni "85% FCmax".
- No incluyas tabla de zonas ni supuestos de frecuencia cardíaca máxima.

CARGA (arrancá bajo en serio):
- Máximo 3 días de entrenamiento por semana, aunque se pidan más: los días restantes son descanso o caminata suave y movilidad.
- Sesiones de 30 a 50 minutos durante las primeras 4 semanas.
- La salida larga arranca en 50-60 minutos y crece de a 10 minutos por semana como mucho.
- El tiempo total semanal sube 10% por semana como máximo. Cada 4ª semana bajá el volumen ~30%.
- En bici de montaña: el desnivel positivo arranca en 100-150 m por salida y progresa de a poco. NUNCA 300 m en la primera semana.
- Las distancias van acordes: en montaña un principiante hace 8-12 km en una hora, no 20.

INTENSIDAD (nada de esfuerzos máximos al principio):
- Semanas 1 a 4: TODO entre RPE 2 y 6. PROHIBIDAS las series a RPE 8, 9 o 10, los piques máximos y las repeticiones al límite.
- Recién desde la semana 5, y si el plan es largo, aparecen esfuerzos cortos hasta RPE 7.
- CADA semana tiene al menos UNA sesión claramente fácil: corta, continua, sin series, para disfrutar y recuperar.

SIMPLICIDAD (que se pueda ejecutar sin pensar):
- Máximo 3 indicaciones por bloque. Nada de entradas en calor con 4 ejercicios distintos.
- Entrada en calor: 10 minutos muy suave, y listo.
- Parte principal: UNA sola consigna clara por sesión (ej: "40 minutos continuos a esfuerzo suave, charlando cómodo").
- Vuelta a la calma: 5 minutos muy suave + estiramientos de piernas.
- Cerrá cada sesión con un renglón "Cómo saber que lo hiciste bien:" en lenguaje cotidiano.`;

  if(n.indexOf("intermedio")===0) return `
🟡 NIVEL DEL ATLETA: INTERMEDIO:
- Podés usar zonas Z1-Z5 y frecuencia cardíaca, siempre acompañadas del RPE equivalente.
- Usá FTP, VAM o VDOT SOLO si el dato figura en la ficha del atleta. Si no figura, no lo menciones ni supongas un valor: trabajá con RPE y sensaciones.
- Series y cambios de ritmo sí, pero la mayoría del tiempo sigue siendo suave (80/20).
- Al menos una sesión por semana claramente fácil.`;

  return `
🔴 NIVEL DEL ATLETA: ${nivel||"Avanzado"}:
- Podés usar el marco técnico completo (zonas, umbral, VO2máx, TSS/CTL, cadencia, potencia) siempre que el dato exista en la ficha.
- Si falta FTP, VAM o VDOT, trabajá con RPE y frecuencia cardíaca: no inventes valores.
- Mantené igual la distribución 80/20 y una sesión de recuperación real por semana.`;
}


/* Una lesión o una cirugía registrada en la ficha manda sobre el objetivo y sobre el deporte. */
const bloqueLesiones=l=>{
  const t=String(l||"").trim();
  if(t.length<3||/^(ning[uú]n[oa]?(\s+lesi[oó]n)?|no|nada|sin lesiones?|-|—|n\/a)$/i.test(t)) return "";
  return `
🩹 LESIONES REGISTRADAS EN LA FICHA: «${t.slice(0,300)}». Esto manda sobre el objetivo y sobre el deporte: el plan arranca con carga baja y sube solo si no hay dolor. Mientras haya una lesión o una cirugía reciente, las sesiones son de caminata y pedaleo suave; el trote llega de a poco, y las pasadas a máxima velocidad, los cambios de dirección bruscos y los saltos no entran. En BASES, el renglón OJO lleva una pauta sobre esa lesión y cuándo consultar.`;
};

/* ALCANCE. Los socios del club ya hacen su fuerza en el gimnasio, con otra aplicación y otro plan. Este generador es solo de la parte al aire libre:
   caminar, trotar, pedalear, nadar y, en deportes de cancha, la carrera con aceleraciones y cambios de dirección. Se escribe en positivo (lo que sí es el plan)
   porque una lista de lo prohibido funciona como menú; lo que se escape lo corrige GIMNASIO en código. */
const REGLA_ALCANCE=`
🎯 ALCANCE DEL PLAN: es solo la parte aeróbica al aire libre. Cada sesión es una actividad continua o por tramos de caminar, trotar, pedalear o nadar (y, en deportes de cancha, carrera con aceleraciones y cambios de dirección). Los socios del club hacen su fuerza en el gimnasio con otro plan, así que acá no se escribe ningún ejercicio de gimnasio ni de fuerza, ni liviano ni con el peso del cuerpo. Las sesiones técnicas son de técnica de la propia actividad: pisada, pedaleo, brazada, postura, respiración.`;

/* La caminata como actividad principal: no es un plan de running con otro nombre. */
const CAM_LIB=`BIBLIOTECA CAMINATA Y TREKKING (fundamento para vos, el entrenador; NO nombres a estos autores dentro del plan):
INTENSIDAD (Tudor-Locke; Garber/ACSM): caminar a unos 100 pasos por minuto ya es esfuerzo moderado; a paso firme, de 110 a 130. Se dosifica con la prueba del habla y el esfuerzo percibido (Borg), no con el pulso.
PASOS (Paluch y cols. 2022; Tudor-Locke): los pasos diarios y la cadencia son metas concretas y motivantes; subir de a poco, alrededor de un 10% por semana.
CARGA (Gabbett; Nielsen): los saltos bruscos de tiempo o de desnivel son los que lesionan; subir el tiempo o la pendiente, no las dos cosas a la vez, y bajar cada cuarta semana.
ESTÍMULOS PARA VARIAR (todos caminando): paso cómodo continuo, tramos a paso firme o rápido, subidas y bajadas, terreno de sendero, salida larga de trekking con mochila liviana, caminata con foco en la pisada y el braceo, y días con meta de pasos.
ADHERENCIA: lo que mantiene a la persona caminando es el disfrute y la variedad de lugares; una salida distinta cada tanto.`;

const bloqueCaminata=(trote)=>`
🥾 ACTIVIDAD PRINCIPAL: CAMINATA / TREKKING. Todo el plan es caminar: ${trote?"el profe pidió sumar trote, así que se puede alternar con caminata y trote en algunas sesiones":"ninguna sesión lleva trote, carrera ni «caminata y trote»; si una variante pide correr, la caminata la reemplaza"}. El plan progresa por tiempo, por ritmo (cómodo, firme, rápido), por pendiente y terreno, por pasos por minuto y por días con meta de pasos, y se describe con esas medidas.`;

/* Revisión en código de lo que el modelo escribió. Dos cosas que no deberían pasar y, si pasan, no llegan al socio:
   1) ejercicios de gimnasio o de fuerza: la sesión entera se reemplaza por una de la actividad, con los mismos minutos;
   2) trote o carrera en un plan de caminata (salvo que el profe haya sumado trote): se pasa a caminata. */
const GIMNASIO=/sentadill|estocad|peso muerto|press\s+(de\s+)?banca|press militar|mancuerna|kettlebell|prensa de|\bpolea|\bsquats?\b|\blunges?\b|dominadas?|hip thrust|puentes? de (gl[uú]te|cadera)|flexiones de brazos?|abdominales|burpees?|pliometr|saltos? (al cajón|al banco|sobre)|cajón|apoyos? en banco|zona media|circuito (de fuerza|sin material)|fuerza (ligera|funcional|m[aá]xima|de zona)|trabajo de fuerza|ejercicios? de fuerza|\by fuerza\b|isom[eé]trico|elevaciones? de (gemelos?|talones?)|planchas\b|plancha (frontal|lateral|abdominal)/i;
const SESION_DE={
  caminata:["Caminata a paso firme","caminata a paso firme y parejo: podés hablar, pero no cantar"],
  bici:["Rodaje suave","pedaleo cómodo y parejo, que puedas hablar de corrido"],
  nado:["Nado continuo suave","nado continuo y cómodo, respirando parejo"],
  trote:["Trote suave continuo","trote suave y parejo, que puedas hablar de corrido"]};
function actividadDe(dep){
  const d=String(dep||"").toLowerCase();
  return /camin|trek/.test(d)?"caminata":/cicl|bici|spinning|mtb/.test(d)?"bici":/nat/.test(d)?"nado":"trote";
}
function soloOutdoor(txt,o){
  o=o||{};
  const f=parsearFicha(txt);
  if(!f) return {texto:txt,gimnasio:0,trote:0};
  const act=actividadDe(o.dep), [nombre,base]=SESION_DE[act];
  let gim=0, tro=0;
  const num=x=>{const m=/^\s*(\d+)\s*['’´]?\s*$/.exec(String(x==null?"":x));return m?+m[1]:null};
  const tieneGim=d=>[d.nombre,d.nota,d.ec&&d.ec.txt,d.af&&d.af.txt].concat((d.pr||[]).map(x=>x.txt)).some(x=>GIMNASIO.test(String(x||"")));
  f.semanas.forEach(s=>s.dias.forEach(d=>{
    if(!tieneGim(d)) return;
    const mins=(d.pr||[]).map(x=>num(x.min)), todos=mins.length&&mins.every(x=>x!==null);
    d.nombre=nombre; d.nota="";
    d.pr=[{min:todos?mins.reduce((a,b)=>a+b,0)+"'":((d.pr[0]||{}).min||""),txt:base}];
    if(d.ec&&GIMNASIO.test(d.ec.txt)) d.ec.txt="movilidad de tobillos, rodillas y cadera";
    if(d.af&&GIMNASIO.test(d.af.txt)) d.af.txt="estirar suave lo que se trabajó";
    if(GIMNASIO.test(d.alt||"")) d.alt="";
    gim++;
  }));
  ["ec","af","ojo"].forEach(k=>{ f.bases[k]=(f.bases[k]||[]).filter(x=>{ if(GIMNASIO.test(x)){gim++;return false;} return true; }); });
  if(o.soloCaminata){
    const A=[[/\s+en vez de (?:trotar|correr)\b/gi,""],[/caminata y trote|trote y caminata|caminata-trote/gi,"caminata"],[/trotes?\s+(muy\s+)?suaves?/gi,"caminata suave"],[/trotar/gi,"caminar"],[/trotando/gi,"caminando"],[/trot[aá]s/gi,"caminás"],[/\btrotes?\b/gi,"caminata"],[/\bcorrer\b/gi,"caminar"],[/\bcorriendo\b/gi,"caminando"],[/\brodaje\b/gi,"caminata"]];
    const arr=t=>{ let r=String(t==null?"":t); A.forEach(([re,es])=>{ r=r.replace(re,()=>{tro++;return es;}); }); return r; };
    f.semanas.forEach(s=>s.dias.forEach(d=>{
      d.nombre=arr(d.nombre); d.nota=arr(d.nota); d.alt=arr(d.alt);
      if(d.ec)d.ec.txt=arr(d.ec.txt); if(d.af)d.af.txt=arr(d.af.txt);
      (d.pr||[]).forEach(x=>{x.txt=arr(x.txt);});
    }));
    ["ec","af","ojo"].forEach(k=>{ f.bases[k]=(f.bases[k]||[]).map(arr); });
  }
  return {texto:(gim||tro)?fichaATexto(f):txt,gimnasio:gim,trote:tro};
}

/* El plan salía plagado de inglés ("high-cadence drills", "cornering"). */
const GLOSARIO_COMUN=`- drill / drills → ejercicios de técnica
- foam roller → rodillo de masaje
- sprint → pique (esfuerzo máximo corto)
- warm-up / cool-down → entrada en calor / vuelta a la calma
- easy / recovery → suave / regenerativo
- pace → ritmo`;

const GLOSARIO_CICL=`- high-cadence → cadencia alta
- single-leg / one-leg → con una sola pierna
- track-stand → equilibrio sin apoyar el pie
- cornering → técnica de curvas
- esfuerzo controlado sostenido → esfuerzo controlado sostenido
- over-under → alternar por encima y por debajo del umbral
- seated / standing → sentado / parado sobre los pedales
- hard-gear → marcha dura`;

const GLOSARIO_RUN=`- long run → fondo largo\n- intervals / repeats → pasadas (series)
- tempo run → ritmo controlado
- strides → progresivos cortos
- cross-training → trabajo cruzado`;

/* El glosario se arma según el deporte. Mandarlo entero hacía que un plan de
   running saliera hablando de pedaleo: el modelo copiaba las frases de
   traducción de ciclismo como si fueran contenido de la sesión. */
function reglaEspanol(isCicl,isField,deporte){
  const glos=[GLOSARIO_COMUN];
  if(isCicl)glos.push(GLOSARIO_CICL);
  else if(!isField)glos.push(GLOSARIO_RUN);
  return `
🗣️ REGLA DE IDIOMA: el plan se escribe ÍNTEGRAMENTE en español rioplatense. Ninguna palabra en inglés, ni siquiera entre comillas.

⚠️ EL GLOSARIO DE ABAJO ES UNA AYUDA DE TRADUCCIÓN PARA VOS, NO ES TEXTO DEL PLAN.
Nunca copies estas frases literalmente dentro de una sesión, ni entre comillas. Describí cada ejercicio con tus propias palabras.
${glos.join("\n")}

⚠️ COHERENCIA DE DEPORTE — este plan es de ${deporte}.
Cada ejercicio, cada gesto, cada parte del equipo y cada palabra que uses tienen que pertenecer a ${deporte}.
Antes de escribir un ejercicio, preguntate: ¿esto se hace en ${deporte}? Si pertenece a otro deporte, para este plan no existe.

Si un término técnico no tiene traducción usual, escribilo en español y aclaralo entre paréntesis la primera vez.`;
}

/* Los totales semanales no cerraban con la suma de las sesiones. */
const REGLA_COHERENCIA=`
🔢 REGLA DE NÚMEROS — los totales tienen que cerrar:
- El "Volumen total" de la semana es EXACTAMENTE la suma de las distancias de sus sesiones, y el tiempo total la suma de sus duraciones. Sumá antes de escribir.
- Nunca declares un volumen semanal menor que la suma de sus propias sesiones.
- Las distancias tienen que ser coherentes con la duración y con la velocidad real del deporte y del terreno: en montaña se avanza mucho más lento que en ruta, y en subida más lento todavía.
- El porcentaje 80/20 que declarás tiene que coincidir con el tiempo que realmente asignaste a esfuerzo suave y a esfuerzo fuerte esa semana.`;

/* Repertorio y reglas sacados de la planificación 2022 del club (22
   microciclos en Excel). Lo que la hacía viva: cada día una sesión con
   nombre propio y estímulo distinto, microciclos que no van siempre en el
   mismo orden, volumen que sube y baja, y eventos sociales metidos en el
   calendario para sostener la adherencia. */
const ADHERENCIA_LIB=`BIBLIOTECA — VARIACIÓN Y ADHERENCIA (fundamento tuyo; NO nombres a estos autores dentro del plan):
Monotonía (Foster 1998): semanas sin variación de carga se asocian a enfermedad y sobreentrenamiento.
Carga ondulante (Rhea 2002) y concentrada (Verkhoshansky; Issurin): alternar rinde más que subir lineal, y el choque se paga con descarga.
Lesión (Gabbett 2016; Nielsen 2014): lastima el salto brusco, no el volumen alto.
Abandono (Dishman): la mitad deja el programa en seis meses. Un plan que no se cumple no sirve.
Motivación (Deci y Ryan; Teixeira 2012): autonomía, competencia y vínculo. Las alternativas, los tests y el grupo cubren las tres.
Grupo (Burke 2006): acompañado se adhiere más que solo.
Disfrute (Williams 2008; Rhodes y Kates 2015): cómo la pasa DURANTE la sesión predice si sigue meses después.
Si-entonces (Gollwitzer y Sheeran 2006): dejar escrito "si pasa X, hago Y" aumenta el cumplimiento.`;

const REPERTORIO=`
🎛️ REPERTORIO DE SESIONES — cada día lleva NOMBRE y un estímulo distinto. Elegí del repertorio según lo que toque:
- Fraccionado: N × distancia fuerte con pausa definida (6 × 500 m, pausa 1'30).
- Fraccionado en escaleras: N × M escaleras, subir rápido y bajar suave.
- Fraccionado alternando sentido: las series cambian de dirección o de terreno.
- Pasadas: repeticiones largas a ritmo controlado.
- Cuestas: repeticiones en subida, la bajada es la pausa.
- Continuo uniforme: ritmo parejo de punta a punta.
- Continuo variable: alterna tramos (1' fuerte × 2' suave, o 600 m fuerte × 400 m suave).
- Continuo progresivo: arranca suave y termina fuerte.
- Continuo intensivo: sostenido y exigente, más corto que un fondo.
- Continuo en circuito: vueltas a un circuito con subida dura y bajada suave.
- Fondo: la salida larga, suave.
- Técnica de carrera.
- Test: para medir y reajustar la carga.
- Doble turno: dos sesiones el mismo día. Solo en semana de choque y con nivel para bancarlo.`;

/* Cómo escalaba el club la misma sesión entre sus niveles A, B y C.
   El nivel no cambia QUÉ se hace: cambia la dosis. */
function escalaNivel(nivel){
  return `
📊 LA MISMA SESIÓN, DISTINTA DOSIS — nivel de este atleta: ${nivel}.
El nivel NO cambia el tipo de trabajo ni la estructura de la semana. Entrada en calor y vuelta a la calma son iguales para todos. Lo que cambia es la dosis, en este orden:
1. Repeticiones: 6 × 500 m / 8 × 500 m / 10 × 500 m. Tres escaleras / cuatro / cinco. Tres vueltas al circuito / cuatro / cinco.
2. Pausa: más corta a mayor nivel (1'30 → 1'). Subir la densidad sin tocar el volumen.
3. Volumen de las continuas: 4 / 5 / 6 km. O 20' / 30' / 40'.
4. Rótulo de intensidad: "algo duro" abajo, "duro" o "muy duro" arriba.
5. En las series escalonadas se agrega un tramo más al final (1600+1000+600+1600, y arriba +1200), no un tipo de trabajo distinto.
Referencia de volumen semanal del club: el nivel medio hace alrededor de 1,3 veces el del inicial, y el alto cerca de 1,5 veces.`;
}

const REGLA_DINAMISMO=`
🔀 QUE NO PAREZCA UNA PLANILLA:
1. Cada día, un estímulo distinto y con nombre propio. Nunca dos días seguidos del mismo tipo.
2. Los microciclos no van siempre en el mismo orden. El choque es la semana pico y SIEMPRE lo sigue una descarga de 20-25% menos.
3. El volumen no sube en escalones iguales: sube, se sostiene, baja y vuelve a subir.
4. Dentro de un mismo tipo de sesión cambiá la receta entre semanas: distancia, pausa, terreno, sentido, orden de los bloques.
5. Cada 3 o 4 semanas, algo que dé ganas de ir: salida en grupo, sesión en otro lugar, una larga sin reloj, un test, o una carrera corta como objetivo. Ponele nombre.
6. Una sesión fácil de verdad por semana. El día de descanso, sin tarea.
7. Todo el plan es de la actividad al aire libre: la fuerza la hace el socio en el gimnasio con otro plan.
8. En la sesión más dura y en la más larga, dejá la versión alternativa.`;


/* Lo que sale de la app se lo entrega el profe AL SOCIO. Toda la
   nomenclatura de planificación (microciclos, ACWR, mesociclos, zonas) es
   andamiaje del entrenador: sirve para construir el plan, no va adentro. */
/* El modelo no sabe la fecha y proponía alternativas "por si hay hielo" en
   plena primavera. Se le pasa el mes y la estación del hemisferio sur. */
function bloqueEpoca(){
  const m=new Date().getMonth();
  const meses=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  const est=(m<=1||m===11)?"verano":m<=4?"otoño":m<=7?"invierno":"primavera";
  const clima={verano:"calor; el riesgo es el golpe de calor, no el frío",
               otoño:"temperaturas suaves y días más cortos",
               invierno:"frío y, en zona de montaña, posible nieve o piso helado",
               primavera:"temperaturas suaves, días más largos, puede haber viento o barro después de la lluvia"}[est];
  return `
📅 ÉPOCA: estamos en ${meses[m]}, ${est} en Argentina (hemisferio sur): ${clima}.
Cualquier referencia al clima o al terreno tiene que corresponder a esta época. No propongas alternativas por nieve o hielo fuera del invierno.`;
}

const REGLA_DESTINATARIO=`
👤 ESTE DOCUMENTO SE LO DAN AL SOCIO, no es la planilla del entrenador. Él necesita saber qué hace cada día, cuánto dura y cómo tiene que sentirse.
La nomenclatura de planificación es andamiaje tuyo y adentro del plan NO aparece: microciclo, mesociclo, ajuste, control, carga, choque, descarga, ACWR, TSS, umbral, VO2, porcentajes de distribución, autores ni citas.
Para describir una semana decí lo que le pasa a él: "arrancamos", "subimos un escalón", "la más fuerte del mes", "aflojamos para asimilar", "medimos cómo venís".
Si algo no le cambia lo que va a hacer mañana, no va.`;


/* ─────── FORMATO DE FICHA ───────
   La estructura del plan no se deja librada a cómo el modelo decida escribir:
   se le pide un formato estricto, línea por línea, y la app lo dibuja. Si el
   modelo se sale del formato, se cae al render de markdown de siempre. */
const FORMATO_FICHA=`
FORMATO DE SALIDA — respetalo línea por línea. No escribas nada fuera de él: ni introducción, ni comentarios, ni cierre.

# BASES
EC | 8' de trote o caminata suave | movilidad de tobillos, rodillas y cadera | 3 progresivos de 20 segundos
AF | 5' caminando | estirar suave lo que se trabajó
OJO | si algo molesta, se corta ahí | sin dolor no hay sesión

# SEMANA 1 | duración total | qué le pasa al socio esa semana, en palabras comunes
DIA | A | duración | nombre de la sesión
EC | minutos | la de siempre
PR | minutos | el trabajo del día, en una línea
NOTA | acotación corta
ALT | la versión alternativa
AF | minutos | el de siempre

ALT es la versión reducida de ESA sesión: menos series, menos tiempo, u otra superficie donde hacer el mismo trabajo. No son consejos generales ni advertencias de seguridad: nada de llevar agua, avisar a dónde vas, hidratarte, abrigarte ni usar protector. Si no tenés una alternativa de entrenamiento concreta, no pongas la línea.
REGLAS: BASES va una sola vez al principio, escrita para ESTE socio y su deporte (el ejemplo de arriba es solo el formato) (entrada en calor, vuelta a la calma y cuidados comunes). Los días son A, B, C, nunca lunes ni martes. EC + PR + AF suman exacto la duración del día. PR es UNA línea; si hay varios bloques separalos con ·. NOTA y ALT son opcionales: ALT solo en la sesión más dura y en la más larga. Si la entrada en calor cambia ese día, describila en vez de "la de siempre". Sin asteriscos, negritas, viñetas ni tablas.

EJEMPLO:
DIA | B | 45' | Cuestas
EC | 12' | la de siempre + 3 trotes de 20 m
PR | 28' | 8 subidas de 45" a ritmo fuerte, bajando trotando · 3' de trote entre la cuarta y la quinta
NOTA | la octava tiene que salir como la primera; si la sexta ya se te cae, cortá ahí
ALT | si el cuerpo no da, 6 subidas y volvés suave; si te quedan 30', hacés 5 y volvés
AF | 5' | el de siempre`;

/* Convierte el texto del modelo en una estructura. Devuelve null si no vino
   en formato ficha, para poder caer al render de siempre. */
// Si el modelo copia el formato sin completarlo («paso», «cuidado»), eso no es contenido y no se dibuja
const esItemReal=x=>!!x&&!/^(paso|pasos|cuidado|cuidados)$/i.test(String(x).trim());
function parsearFicha(txt){
  const out={bases:{ec:[],af:[],ojo:[]},semanas:[]};
  let sem=null, dia=null;
  String(txt).split(/\r?\n/).forEach(linea=>{
    const l=linea.trim(); if(!l)return;
    const m=l.match(/^#{1,3}\s*SEMANA\s*(\d+)\s*(?:[|–—-]\s*([^|]*))?(?:[|–—-]\s*(.*))?$/i);
    if(m){ sem={n:+m[1],total:(m[2]||"").trim(),etiqueta:(m[3]||"").trim(),dias:[]}; out.semanas.push(sem); dia=null; return; }
    if(/^#{1,3}\s*BASES/i.test(l)){ sem=null; dia=null; return; }
    const c=l.split("|").map(x=>x.trim());
    const tag=(c[0]||"").toUpperCase().replace("Í","I");
    if(tag==="DIA"&&sem){ dia={letra:c[1]||"",total:c[2]||"",nombre:c[3]||"",ec:null,pr:[],rec:[],nota:"",alt:"",af:null}; sem.dias.push(dia); return; }
    if(tag==="REC"&&dia){ dia.rec.push({titulo:c[1]||"",dosis:c[2]||"",tramos:c[3]||"",nota:c.slice(4).join(" · ")}); return; }
    if(tag==="EC"){ dia?dia.ec={min:c[1]||"",txt:c.slice(2).join(" · ")}:out.bases.ec=c.slice(1).filter(esItemReal); return; }
    if(tag==="AF"){ dia?dia.af={min:c[1]||"",txt:c.slice(2).join(" · ")}:out.bases.af=c.slice(1).filter(esItemReal); return; }
    if(tag==="OJO"&&!dia){ out.bases.ojo=c.slice(1).filter(esItemReal); return; }
    if(tag==="PR"&&dia){ dia.pr.push({min:c[1]||"",txt:c.slice(2).join(" · ")}); return; }
    if(tag==="NOTA"&&dia){ dia.nota=c.slice(1).join(" "); return; }
    if(tag==="ALT"&&dia){ dia.alt=c.slice(1).join(" "); return; }
  });
  const dias=out.semanas.reduce((n,s)=>n+s.dias.length,0);
  return (out.semanas.length&&dias)?out:null;
}

/* El camino de vuelta de parsearFicha: una ficha (la que se editó en pantalla) otra vez en el formato de líneas.
   El «|» separa campos: si alguien lo escribe adentro de un texto, se cambia por «/» para no romper la ficha. */
function fichaATexto(f){
  const lim=t=>String(t==null?"":t).replace(/\s*\|\s*/g," / ").replace(/[\r\n]+/g," ").trim();
  const L=["# BASES"];
  ["ec","af","ojo"].forEach(k=>{ const it=(f.bases&&f.bases[k]||[]).map(lim).filter(Boolean); if(it.length)L.push(k.toUpperCase()+" | "+it.join(" | ")); });
  f.semanas.forEach(s=>{
    L.push("");
    L.push("# SEMANA "+lim(s.n)+" | "+lim(s.total)+" | "+lim(s.etiqueta));
    s.dias.forEach(d=>{
      L.push("DIA | "+lim(d.letra)+" | "+lim(d.total)+" | "+lim(d.nombre));
      if(d.ec)L.push("EC | "+lim(d.ec.min)+" | "+lim(d.ec.txt));
      (d.pr||[]).forEach(x=>L.push("PR | "+lim(x.min)+" | "+lim(x.txt)));
      (d.rec||[]).forEach(r=>L.push("REC | "+lim(r.titulo)+" | "+lim(r.dosis)+" | "+lim(r.tramos)+" | "+lim(r.nota)));
      if(d.nota)L.push("NOTA | "+lim(d.nota));
      if(d.alt)L.push("ALT | "+lim(d.alt));
      if(d.af)L.push("AF | "+lim(d.af.min)+" | "+lim(d.af.txt));
    });
  });
  return L.join("\n");
}

/* Después de editar: «5» pasa a «5'», y el total de cada día y de cada semana se vuelve a sumar (si los tiempos están en minutos;
   los planes escritos en kilómetros se dejan como están). */
function recalcularFicha(f){
  const aMin=x=>{const m=/^\s*(\d+)\s*['’´]?\s*$/.exec(String(x==null?"":x));return m?+m[1]:null};
  const horasTxt=m=>m>=60?Math.floor(m/60)+" h"+(m%60?" "+String(m%60).padStart(2,"0"):""):m+"'";
  f.semanas.forEach(s=>{
    let todos=true,total=0;
    s.dias.forEach(d=>{
      const partes=[d.ec].concat(d.pr||[],[d.af]).filter(Boolean);
      partes.forEach(p=>{ if(/^\s*\d+\s*$/.test(String(p.min==null?"":p.min)))p.min=String(p.min).trim()+"'"; });
      const mins=partes.map(p=>aMin(p.min));
      if(partes.length&&mins.every(x=>x!==null)){ const t=mins.reduce((a,b)=>a+b,0); d.total=t+"'"; total+=t; }
      else todos=false;
    });
    if(todos&&s.dias.length)s.total=horasTxt(total);
  });
  return f;
}


/* El plan SIEMPRE se dibuja con el mismo diseño (renderFicha). Groq es un modelo de texto: a veces no respeta el formato de líneas y escribe títulos, negritas
   y «Entrada en calor:» en prosa. En vez de mostrar eso tal cual, aFicha() lo lee —con o sin formato— y lo pasa al formato de ficha; lo que sí se entiende
   (semanas, días, entrada en calor, parte principal, vuelta a la calma, minutos) se conserva. Devuelve null si no encuentra semanas con días. */
const ETIQUETA_SEMANA={ajuste:"arrancamos con cuidado",control:"vemos cómo responde el cuerpo",carga:"sumamos trabajo",choque:"la semana más fuerte",descarga:"aflojamos para asimilar",mantenimiento:"mantenemos lo logrado"};
function aFicha(txt){
  const limpia=l=>String(l).replace(/^\s*(?:#{1,6}\s*|[-*•▪]\s+)/,"").replace(/\*\*|__|`/g,"").trim();
  const mins=x=>{const m=/(\d+)\s*(?:min(?:utos)?\b|['’´])/i.exec(String(x||""));return m?+m[1]:null};
  const lider=x=>{const m=/^\s*(?:unos\s+)?(\d+)\s*(?:min(?:utos)?\b|['’´])\s*(?:de\s+)?/i.exec(String(x||""));return m?{n:+m[1],resto:String(x).slice(m[0].length).trim()}:null};   // «15 min de trote»: los minutos van aparte
  const soloMin=x=>{const m=/^\s*(\d+)\s*['’´]?\s*$/.exec(String(x||""));return m?+m[1]:null};
  const reSem=/^SEMANA\s*(\d+)\s*(?:[—–:|-]+\s*(.*))?$/i, reDia=/^D[IÍ]A\s*([A-G]|\d)\b\s*(?:[—–:|.-]+\s*(.*))?$/i;
  const reCampo=/^(entrada en calor|calentamiento|parte principal|principal|vuelta a la calma|enfriamiento|carga|objetivo|foco|nota|notas|alternativa|versi[oó]n alternativa)\s*(?:\(([^)]*)\))?\s*:\s*(.*)$/i;
  const semanas=[], bases={ec:[],af:[],ojo:[]}; let sem=null,dia=null,ultimo=null;
  const nueva=(n)=>{ if(sem&&sem.n===n) return sem; sem={n,etiqueta:"",total:"",dias:[]}; semanas.push(sem); dia=null; ultimo=null; return sem; };
  const nuevoDia=(letra,nombre,total)=>{ if(!sem) nueva(1); const L=String(letra).toUpperCase(), i=sem.dias.findIndex(d=>d.letra===L); dia={letra:L,nombre:(nombre||"").trim(),total:total||"",ec:null,pr:[],af:null,nota:"",alt:"",carga:null}; if(i>=0) sem.dias.splice(i,1); sem.dias.push(dia); ultimo=null; };   // el mismo día escrito dos veces: queda el último
  // un título pegado al final de otra línea («…tobillo,## SEMANA 1») pasa a su propia línea
  for(const cruda of String(txt||"").replace(/\r/g,"").replace(/([^\n#])\s*(#{1,3}\s*SEMANA\s*\d)/gi,"$1\n$2").split("\n")){
    const l0=limpia(cruda); if(!l0) continue;
    const c=l0.split("|").map(x=>x.trim()), tag=(c[0]||"").toUpperCase().replace("Í","I");
    // formato de ficha (también si vino mezclado con prosa)
    const ms=/^SEMANA\s*(\d+)$/i.exec(c[0]||"");
    if(c.length>=2&&ms){ const w=nueva(+ms[1]); w.total=c[1]||""; w.etiqueta=c.slice(2).join(" · "); continue; }
    if(c.length>=3&&tag==="DIA"){ nuevoDia(c[1],c[3],c[2]); continue; }
    if(c.length>=2&&!dia&&!sem&&["EC","AF","OJO"].indexOf(tag)>=0){ bases[tag.toLowerCase()]=c.slice(1).filter(esItemReal); continue; }   // las bases de la ficha, si las trae
    if(c.length>=2&&dia&&["EC","PR","AF"].indexOf(tag)>=0){ const x={min:c[1]||"",txt:c.slice(2).join(" · ")}; if(tag==="EC")dia.ec=x; else if(tag==="AF")dia.af=x; else dia.pr.push(x); ultimo=x; continue; }
    if(c.length>=4&&dia&&tag==="REC"){ (dia.rec=dia.rec||[]).push({titulo:c[1]||"",dosis:c[2]||"",tramos:c[3]||"",nota:c.slice(4).join(" · ")}); continue; }
    if(c.length>=2&&dia&&tag==="NOTA"){ dia.nota=c.slice(1).join(" "); continue; }
    if(c.length>=2&&dia&&tag==="ALT"){ dia.alt=c.slice(1).join(" "); continue; }
    let m=reSem.exec(l0);
    if(m){ const w=nueva(+m[1]); if(m[2]&&!w.etiqueta) w.etiqueta=m[2].trim(); continue; }
    m=reDia.exec(l0);
    if(m){ nuevoDia(m[1],m[2]); continue; }
    m=reCampo.exec(l0);
    if(m){
      const k=m[1].toLowerCase(), extra=m[2]||"", val=m[3].trim();
      if(!dia){ if(sem&&/objetivo/.test(k)&&!sem.etiqueta) sem.etiqueta=val; ultimo=null; continue; }   // «Objetivo» y «Foco» de la semana
      if(/foco/.test(k)){ ultimo=null; continue; }
      if(/objetivo/.test(k)){ ultimo=null; continue; }
      if(/^carga/.test(k)){ dia.carga=mins(val)||mins(extra); ultimo=null; continue; }
      if(/^nota/.test(k)){ dia.nota=val; ultimo=null; continue; }
      if(/alternativa/.test(k)){ dia.alt=val; ultimo=null; continue; }
      const ld=lider(val), me=mins(extra);
      const x={min:me!=null?me+"'":(ld?ld.n+"'":""),txt:ld?ld.resto:val};
      if(!x.txt) x.txt=/calor|calentamiento/.test(k)?"la de siempre":/calma|enfriamiento/.test(k)?"el de siempre":"el trabajo del día";
      if(/calor|calentamiento/.test(k)) dia.ec=x; else if(/calma|enfriamiento/.test(k)) dia.af=x; else dia.pr.push(x);
      ultimo=x; continue;
    }
    if(ultimo&&dia) ultimo.txt+=" "+l0;   // renglón de continuación
  }
  const dias=semanas.reduce((n,w)=>n+w.dias.length,0);
  if(!semanas.length||!dias) return null;
  semanas.forEach(w=>{
    const e=ETIQUETA_SEMANA[String(w.etiqueta||"").toLowerCase().replace(/[^a-záéíóúñ]/g,"")];
    if(e) w.etiqueta=e; else if(/^(ajuste|control|carga|choque|descarga|mantenimiento)\b/i.test(w.etiqueta||"")) w.etiqueta=ETIQUETA_SEMANA[/^(\w+)/.exec(w.etiqueta.toLowerCase())[1]]||"";
    w.dias.forEach(d=>{
      if(!d.nombre) d.nombre="Sesión";
      const mEc=d.ec?soloMin(d.ec.min):null, mAf=d.af?soloMin(d.af.min):null;
      const total=d.carga||soloMin(d.total)||null;
      d.pr.forEach(x=>{ if(!x.min) x.min=""; });
      // «Parte principal» sin minutos: lo que falta del total del día
      if(d.pr.length===1&&!d.pr[0].min&&total&&mEc!=null&&mAf!=null&&total>mEc+mAf) d.pr[0].min=(total-mEc-mAf)+"'";
      d.total=d.total&&!soloMin(d.total)?d.total:(total?total+"'":d.total||"");
      if(d.ec&&!d.ec.min) d.ec.min="";
      if(d.af&&!d.af.min) d.af.min="";
    });
  });
  if(!bases.ojo.length) bases.ojo=["si algo molesta de una forma distinta a la de siempre, se corta ahí y se consulta"];
  const f={bases:bases,semanas:semanas.map(w=>({n:w.n,total:w.total||"",etiqueta:w.etiqueta||"",dias:w.dias.map(d=>({letra:d.letra,total:d.total||"",nombre:d.nombre,ec:d.ec,pr:d.pr.filter(x=>x.txt),rec:d.rec||[],nota:d.nota,alt:d.alt,af:d.af}))}))};
  f.semanas.forEach(w=>w.dias.forEach(d=>{ if(!d.pr.length) d.pr=[{min:"",txt:"el trabajo del día, como lo indique el profe"}]; }));
  recalcularFicha(f);
  return fichaATexto(f);
}
/* La ficha de un texto, venga como venga: en formato de ficha, o en cualquier otro (se pasa con aFicha). */
function fichaFlexible(txt){
  const f=parsearFicha(txt);
  const n=contarSemanas(txt);
  if(f&&f.semanas.length>=n) return f;
  const t=aFicha(txt);
  const g=t?parsearFicha(t):null;
  return g&&(!f||g.semanas.length>f.semanas.length)?g:f;
}

function esc(t){return String(t||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

/* ─────── RECORRIDOS DE CAMPO (F3.5 de Basecamp) ───────
   Línea del día: REC | título | dosis | tramos | nota
   Tramos separados por «;», cada uno «tipo metros %velocidad giro»: giro en grados al final del tramo (+ derecha, - izquierda).
   Con «~» después del tipo el tramo es una curva y el último número son los grados que dobla. El dibujo sale solo de esos datos. */
const REC_TIPOS={acel:["#798254",5,"","Acelerar"],freno:["#a4432f",5,"","Frenar"],trote:["#8a8784",3,"8 6","Trote"],atras:["#1e1e1b",3,"2 6","Retroceso"],pelota:["#c08a2c",5,"","Con pelota"]};

function parsearTramos(txt){
  const lim=(v,a,b)=>Math.max(a,Math.min(b,v));
  return String(txt||"").split(";").slice(0,12).map(t=>{
    const m=/^\s*([a-z]+)(~?)\s+(\d+(?:[.,]\d+)?)(?:\s+(\d+))?(?:\s+([+-]?\d+))?\s*$/i.exec(t);
    if(!m||!Object.prototype.hasOwnProperty.call(REC_TIPOS,m[1].toLowerCase()))return null;
    const metros=lim(parseFloat(m[3].replace(",",".")),0,200), ang=lim(parseInt(m[5]||"0",10),-180,180);
    return metros?{tipo:m[1].toLowerCase(),m:metros,pct:lim(parseInt(m[4]||"0",10),0,100),giro:m[2]?0:ang,barrido:m[2]?ang:0}:null;
  }).filter(Boolean);
}

function svgRecorrido(tramos){
  if(!tramos.length)return "";
  const rad=g=>g*Math.PI/180, n1=v=>v.toFixed(1);
  let x=0,y=0,h=0;
  const rec=tramos.map(t=>{
    const pts=[[x,y]], pasos=t.barrido?24:1;
    for(let i=0;i<pasos;i++){
      h+=t.barrido/pasos/2;
      x+=t.m/pasos*Math.cos(rad(h)); y+=t.m/pasos*Math.sin(rad(h));
      h+=t.barrido/pasos/2;
      pts.push([x,y]);
    }
    const fin=h;
    // la vuelta de 180° se dibuja apenas abierta para que ida y vuelta no se pisen
    h+=Math.abs(t.giro)<180?t.giro:173;
    return {t,pts,h:fin};
  });
  const todos=[].concat(...rec.map(r=>r.pts)), xs=todos.map(a=>a[0]), ys=todos.map(a=>a[1]);
  const minX=Math.min(...xs), minY=Math.min(...ys), ancho=Math.max(...xs)-minX, alto=Math.max(...ys)-minY;
  const W=340,H=220,M=44, k=Math.min((W-2*M)/Math.max(ancho,1),(H-2*M)/Math.max(alto,1));
  const ox=(W-ancho*k)/2-minX*k, oy=(H-alto*k)/2-minY*k;
  const p=a=>[a[0]*k+ox,a[1]*k+oy];
  const lineas=[], giros=[], textos=[];
  const texto=(tx,ty,s,tam,color,peso)=>`<text x="${n1(tx)}" y="${n1(ty)}" text-anchor="middle" font-family="Arial" font-size="${tam}" font-weight="${peso||400}" fill="${color}">${s}</text>`;
  rec.forEach((r,i)=>{
    const t=r.t, [color,grosor,trazo]=REC_TIPOS[t.tipo], q=r.pts.map(p), curva=q.length>2;
    lineas.push(`<path d="M${q.map(a=>n1(a[0])+" "+n1(a[1])).join(" L")}" fill="none" stroke="${color}" stroke-width="${grosor}" stroke-dasharray="${trazo}" stroke-linecap="round"/>`);
    const j=Math.max(1,Math.floor(q.length*0.62)), a=q[j-1], b=q[j], f=curva?1:0.62;
    lineas.push(`<path d="M-6 -6 L5 0 L-6 6 Z" fill="${color}" transform="translate(${n1(a[0]+(b[0]-a[0])*f)} ${n1(a[1]+(b[1]-a[1])*f)}) rotate(${Math.round(Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI)})"/>`);
    const medio=Math.floor(q.length/2);
    const mid=curva?q[medio]:[(q[0][0]+q[1][0])/2,(q[0][1]+q[1][1])/2];
    const a0=curva?q[medio-1]:q[0], a1=curva?q[medio+1]:q[1];
    // después de doblar a la derecha el arco del giro queda a la izquierda: la distancia va del otro lado para no pisarlo
    const previo=i?rec[i-1].t.giro:0, lado=previo>0&&previo<150?1:-1;
    const nv=Math.atan2(a1[1]-a0[1],a1[0]-a0[0])+lado*Math.PI/2, tx=mid[0]+25*Math.cos(nv), ty=mid[1]+25*Math.sin(nv);
    textos.push(texto(tx,ty,String(t.m).replace(".",",")+" m",17,"#1e1e1b",700)+(t.pct?texto(tx,ty+15,t.pct+"%",13,"#666"):""));
    if(t.giro&&i<rec.length-1){
      const v=q[q.length-1], g=Math.abs(t.giro), antes=r.h, despues=r.h+(g<180?t.giro:173), R=17;
      const en=(ang,d)=>[v[0]+d*Math.cos(rad(ang)),v[1]+d*Math.sin(rad(ang))];
      const ini=en(antes,R), fin=en(despues,R), guia=en(antes,30), et=en(antes+(despues-antes)/2,38);
      giros.push(`<line x1="${n1(v[0])}" y1="${n1(v[1])}" x2="${n1(guia[0])}" y2="${n1(guia[1])}" stroke="#bbb" stroke-dasharray="3 3"/>`+
        `<path d="M${n1(ini[0])} ${n1(ini[1])} A${R} ${R} 0 0 ${t.giro>0?1:0} ${n1(fin[0])} ${n1(fin[1])}" fill="none" stroke="#a4432f" stroke-width="1.5"/>`+
        `<circle cx="${n1(v[0])}" cy="${n1(v[1])}" r="5" fill="#e8892b"/>`+texto(et[0],et[1]+6,g+"°",18,"#a4432f",700));
    }
  });
  const s=p(rec[0].pts[0]), e=p(rec[rec.length-1].pts[rec[rec.length-1].pts.length-1]);
  const marcas=`<circle cx="${n1(s[0])}" cy="${n1(s[1])}" r="6" fill="#798254"/>`+texto(s[0],s[1]+23,"SALIDA",12,"#555")+`<rect x="${n1(e[0]-5)}" y="${n1(e[1]-5)}" width="10" height="10" fill="#1e1e1b"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${lineas.join("")}${giros.join("")}${marcas}${textos.join("")}</svg>`;
}

function htmlRecorridos(recs){
  if(!recs||!recs.length)return "";
  const usados={};
  const figs=recs.map(r=>{
    const tramos=parsearTramos(r.tramos);
    tramos.forEach(t=>{usados[t.tipo]=true});
    return `<figure><figcaption>${esc(r.titulo)}<i>${esc(r.dosis)}</i></figcaption>${svgRecorrido(tramos)}<p>${esc(r.nota)}</p></figure>`;
  }).join("");
  const leyenda=Object.keys(REC_TIPOS).filter(k=>usados[k]).map(k=>{const [c,g,tz,n]=REC_TIPOS[k];return `<span><svg width="30" height="8"><line x1="2" y1="4" x2="28" y2="4" stroke="${c}" stroke-width="${g}" stroke-dasharray="${tz}"/></svg>${n}</span>`}).join("");
  return `<div class="frecs">${figs}</div><div class="fley">${leyenda}</div>`;
}

function renderFicha(f){
  const caja=(t,items,cls)=>items&&items.length
    ? `<div class="fbx ${cls||""}"><h4>${esc(t)}</h4><ol>${items.map(i=>"<li>"+esc(i)+"</li>").join("")}</ol></div>`:"";
  const bases=`<div class="fbases">
    ${caja("Entrada en calor",f.bases.ec)}
    ${caja("Vuelta a la calma",f.bases.af)}
    ${caja("Tener en cuenta",f.bases.ojo,"ojo")}
  </div>`;
  const semanas=f.semanas.map(s=>{
    const filas=s.dias.map(d=>{
      const et=[], co=[];
      if(d.ec){et.push("Entrada en calor "+esc(d.ec.min));co.push(esc(d.ec.txt))}
      d.pr.forEach(x=>{et.push("Principal "+esc(x.min));co.push("<b>"+esc(x.txt)+"</b>")});
      if(d.nota)co[co.length-1]=(co[co.length-1]||"")+' <span class="fnota">— '+esc(d.nota)+"</span>";
      if(d.alt){et.push("Si no se puede");co.push('<span class="falt">'+esc(d.alt)+"</span>")}
      if(d.af){et.push("Vuelta a la calma "+esc(d.af.min));co.push(esc(d.af.txt))}
      return `<tr><th>Día ${esc(d.letra)}<i>${esc(d.total)}</i></th>
        <td class="fdia" colspan="2">${d.nombre?'<div class="fl"><span class="fet"></span><span class="fco"><b class="fnom">'+esc(d.nombre)+"</b></span></div>":""}${co.map((t,i)=>'<div class="fl"><span class="fet">'+(et[i]||"")+'</span><span class="fco">'+t+"</span></div>").join("")}${htmlRecorridos(d.rec)}</td></tr>`;
    }).join("");
    const der=[s.total,s.etiqueta].filter(Boolean).join(" · ");
    return `<tr class="fwk"><td colspan="3">SEMANA ${s.n}${der?'<span>'+esc(der)+'</span>':''}</td></tr>`+filas;
  }).join("");
  return `<div class="ent-ficha">${bases}<table class="ftab">${semanas}</table></div>`;
}

/* El plan le mandaba "juego reducido 3 vs 3" y "sentadilla con carga" a un
   socio que entrena SOLO en un parque. El prompt asumía infraestructura de
   club; ahora el contexto real limita todo lo que se puede prescribir. */
function bloqueContexto(ctx){
  const lug=(ctx.lugares||[]), mat=(ctx.material||[]);
  if(!lug.length&&!mat.length)return "";
  const tiene=x=>mat.indexOf(x)>=0, donde=x=>lug.indexOf(x)>=0;
  const solo=!tiene("Compañeros para entrenar");
  const sinMaterial=tiene("Sin material")||mat.filter(m=>m!=="Sin material"&&m!=="Reloj con pulso"&&m!=="Compañeros para entrenar").length===0;
  const sinCancha=!donde("Cancha o club")&&!donde("Gimnasio");
  let t=`
📍 DÓNDE Y CON QUÉ ENTRENA — esto limita TODO el plan, por encima de cualquier metodología:
- Lugar: ${lug.length?lug.join(", "):"no especificado"}
- Dispone de: ${mat.length?mat.join(", "):"no especificado"}

Antes de escribir cada ejercicio preguntate: ¿esta persona puede hacerlo hoy, en ese lugar y con eso? Si la respuesta es no, elegí otro que busque el mismo estímulo y sí se pueda.`;
  if(solo)t+=`
- ENTRENA SOLO. Todo lo que necesite rivales o compañeros queda afuera: nada de juego reducido, partidos de práctica, pases en parejas ni ejercicios de a dos. El mismo estímulo se logra en forma individual: ida y vuelta entre dos marcas, cambios de dirección y frenadas contra referencias del lugar, piques en cuesta, bloques intermitentes por tiempo (por ejemplo 15 segundos fuerte / 15 suave).`;
  if(sinCancha)t+=`
- NO HAY CANCHA NI GIMNASIO. El plan se hace con lo que ofrece la calle o el parque: distancias entre árboles o postes, bancos, escaleras, cuestas, el borde del cordón. Nombrá esas referencias concretas en los ejercicios.`;
  if(sinMaterial)t+=`
- SIN MATERIAL. Todo se hace con lo que ofrece el lugar: el camino, las cuestas, las escaleras, las referencias del parque. Nada que necesite pesas, máquinas, conos, pelotas ni bandas.`;
  if(donde("Casa (poco espacio)"))t+=`
- ESPACIO CHICO EN CASA. Lo que se haga adentro tiene que entrar en pocos metros cuadrados y sin saltos ruidosos.`;
  if(!tiene("Reloj con pulso"))t+=`
- No tiene reloj con pulso: la intensidad se indica por sensación (RPE) y por la prueba de si puede hablar o no mientras se mueve.`;
  return t;
}

/* Cómo se cuenta el esfuerzo: las referencias ya vienen calculadas (el habla, el esfuerzo de 0 a 10 y, si se pidió, las pulsaciones de ESTA persona).
   La IA no calcula nada: las copia. */
function bloqueEsfuerzo(esf){
  if(!esf||!Array.isArray(esf.niveles)||!esf.niveles.length)return "";
  const lineas=esf.niveles.slice(0,4).map(n=>`- ${String(n[0]).slice(0,20)}: (${String(n[1]).slice(0,220)})`).join("\n");
  return `
📏 CÓMO SE CUENTA EL ESFUERZO
Cada esfuerzo del plan se escribe con su nivel y las referencias de esa línea, tal cual:
${lineas}
- En cada parte principal y en cada serie va el nivel con su paréntesis completo, por ejemplo "5 x 3' sostenido (${String((esf.niveles[1]||[])[1]||"").slice(0,220)})".
- Las cifras ya están calculadas para esta persona: se copian.
- Las referencias de esfuerzo del plan son estas cuatro y ninguna otra.`;
}

/* Plan combinado: el atleta hace dos deportes y necesita UN plan, no dos
   pegados. Lo que más rompe un mix es apilar días duros de deportes
   distintos sin darse cuenta de que el cuerpo es uno solo. */
function bloqueMix(dep1,dep2,otras){
  // las actividades que se suman a la principal: el segundo deporte de siempre y/o las que tilda el profe (caminata, bici, trote suave...)
  const sumadas=[dep2].concat(Array.isArray(otras)?otras:[]).map(x=>String(x||"").trim()).filter((x,i,l)=>x&&dep1.toLowerCase().indexOf(x.toLowerCase())!==0&&l.indexOf(x)===i);   // sin repetir la principal ("Caminata" ya está en "Caminata / Trekking")
  if(!sumadas.length)return "";
  if(sumadas.length>1)return bloqueMixVarias(dep1,sumadas);
  dep2=sumadas[0];
  return `
🔀 PLAN COMBINADO: ${dep1} (principal) + ${dep2} (secundario)
Este atleta hace los dos. Armá UN plan solo que los integre, no dos planes pegados uno atrás del otro.

- Cada día del plan dice qué deporte toca. Si un día lleva los dos, aclarás el orden y por qué va en ese orden.
- Los partidos y entrenamientos de ${dep2} SON carga de entrenamiento: entran en el volumen semanal y en la distribución de intensidad. Contalos.
- Juntá lo exigente en los mismos días y dejá los demás realmente suaves. Dos días duros seguidos de deportes distintos siguen siendo dos días duros seguidos.
- Después de un partido o una sesión exigente va un día suave o descanso, nunca una sesión de calidad del otro deporte.
- Cuando en un mismo día vayan técnica y trabajo físico fuerte, la técnica va primero, con el cuerpo fresco.
- Lo específico de cada deporte sale de ese deporte: los cambios de dirección, las frenadas y el gesto técnico se entrenan jugando. El otro deporte aporta lo que el primero no da por sí solo.
- Si una semana se complica, se recorta volumen suave. La sesión clave de cada deporte es lo último que se toca.
- Decí en una línea, al principio del plan, cómo se reparten los dos deportes en la semana y por qué.`;
}

/* Tres o más actividades (ej. caminata + bici + trote suave): se reparten los días de la semana; la carga total la manda el cuerpo, no cada actividad por separado. */
function bloqueMixVarias(dep1,lista){
  const todas=[dep1].concat(lista), n=todas.length;
  return `
🔀 PLAN COMBINADO: ${todas.join(" + ")}
Esta persona hace las ${n} actividades. Armá UN plan solo que las integre, no ${n} planes pegados.

- Cada día dice qué actividad toca y el nombre de la sesión la lleva (por ejemplo "Caminata a paso firme", "Bici suave", "Trote suave con pausas caminando"). Repartí los días para que ninguna quede relegada.
- Todas las actividades SON carga de entrenamiento: entran juntas en el volumen semanal. Los totales de cada semana suman las ${n}.
- Lo más exigente va en pocos días y el resto realmente suave. Después de un día exigente, uno suave.
- El trote, si está entre las actividades, se introduce de a poco: tramos cortos de trote muy suave alternados con caminata, nunca dos días seguidos, y recién cuando la persona ya sostiene la constancia de las otras actividades.
- Si una semana se complica, se recorta primero lo suave; la sesión larga de la semana es lo último que se toca.
- Decí en una línea, al principio del plan, cómo se reparten las actividades en la semana y por qué.`;
}

/* Meta de pasos diarios: es movimiento fuera de las sesiones, no una sesión más. */
function bloquePasos(pasos){
  const n=Math.round(Number(pasos));
  if(!(n>=2000&&n<=30000))return "";
  return `
👣 META DE PASOS DIARIOS: ${n} al empezar, subiendo de a poco (alrededor de 500 cada dos semanas) y sin pasar de un 50% más que la meta de partida.
- Los pasos se suman al entrenamiento y no lo reemplazan: son el movimiento de los días entre sesiones.
- Escribí la meta en la etiqueta de cada semana (por ejemplo "· pasos diarios: ${n}") y en el primer ítem de OJO de las bases.`;
}

/* Especificidad pedida para MTB con bici de ruta disponible. */
const MTB_BLOCK=`
🚵 ESPECIFICIDAD MTB / RUTA:
- Aclará SIEMPRE con qué bicicleta se hace cada sesión: "MTB", "Ruta" o "MTB o Ruta (indistinto)".
- Ruta (o rodillo): resistencia continua, acumular tiempo y kilómetros suaves, trabajo de cadencia y rodajes progresivos.
- MTB: desnivel, subidas, cambios de ritmo, terreno irregular, técnica, descensos y esfuerzos cortos propios del monte.
- La salida larga semanal va preferentemente en MTB; si se hace en ruta, aclaralo y usala para resistencia aeróbica.
- Usá el desnivel positivo (D+) como variable de carga propia: progresalo gradualmente y NO lo subas todas las semanas junto con el volumen.
- Diferenciá desnivel acumulado de la salida, largo de cada subida e intensidad de cada subida.
- Variá los formatos entre semanas: rodajes suaves, subidas sostenidas, cambios de ritmo, series cortas y largas, fartlek, bloques de ritmo controlado, repeticiones en subida, trabajo de cadencia, rodajes progresivos, salidas largas y sesiones técnicas. No repitas "60 minutos suaves" todas las semanas.
- En MTB no te ates a los vatios: el terreno los hace saltar. Priorizá el RPE y, si hay, la frecuencia cardíaca.`;

/* Regla que impide que el modelo abrevie las semanas 2 en adelante. */
const REGLA_COMPLETITUD=`
⚠️ TODAS las semanas van con el mismo detalle que la primera. Nada de "ídem", "igual que la semana anterior" ni remitir una sesión a otra: cada sesión se escribe entera. Si te quedás sin espacio, cortá donde estés y seguí en la respuesta siguiente; nunca abrevies para que entre.`;

/* ── Generación larga con continuación automática ──────────────────────────
   Un plan de 12 semanas con TODAS las sesiones detalladas son ~20.000 tokens,
   muy por encima de lo que entra en una sola respuesta. Por eso, si el modelo
   corta por límite de longitud (finish_reason "length"), se le pide que siga
   exactamente donde quedó y se van pegando los pedazos.                      */
const GROQ_MAX_TOKENS=3000;
const GROQ_MAX_CONT=8;
const CONTINUAR_MSG="Continuá EXACTAMENTE donde cortaste, sin repetir nada de lo ya escrito, sin resumir y sin volver a hacer una introducción. Mantené el mismo nivel de detalle en cada sesión (Entrada en calor / Parte principal / Vuelta a la calma / Carga). Si estabas a mitad de una sesión, terminala.";

/* Las almohadillas son opcionales: si el modelo escribe "SEMANA 3 — Carga"
   sin markdown, igual tiene que contarse (si no, el progreso y los avisos
   quedaban en cero justo cuando el plan salía mal). */
function contarSemanas(t){return (String(t).match(/^[^\S\n]*#{0,3}[^\S\n]*SEMANA[^\S\n]+\d+/gim)||[]).length}

/* El plan gratuito de Groq limita los tokens POR MINUTO (8000 en on_demand).
   Cuando se pasa, el 429 trae el tiempo exacto de espera: en vez de fallar,
   esperamos ese tiempo con la cuenta a la vista y reintentamos. */
const GROQ_MAX_429=4;

/* Groq limita por minuto y nosotros estábamos adivinando cuánto quedaba.
   Ahora la app lleva su propia cuenta de lo consumido en los últimos 60s y,
   si el pedido no entra, espera ANTES de hacer una llamada condenada al 429.
   El 429 además trae el estado real de la cuenta: se lee y se muestra. */
const ESPERA_MAX_MS=150000;  // 2 min 30 de espera acumulada como mucho
let _limiteReal=8000;        // lo que Groq informe que permite la cuenta

// «Request too large … Limit 8000, Requested 8708»: un solo pedido que no entra en el minuto, por más que se espere
function leerExceso(msg){
  const m=/Limit\s+(\d+),\s*(?:Used\s+\d+,\s*)?Requested\s+(\d+)/i.exec(msg||"");
  return m?{limite:+m[1],pedido:+m[2]}:null;
}
function leerLimites(msg){
  const m=/Limit\s+(\d+),\s*Used\s+(\d+),\s*Requested\s+(\d+)/i.exec(msg||"");
  if(!m) return null;
  _limiteReal=+m[1];
  return {limite:+m[1],usado:+m[2],pedido:+m[3]};
}

function esperaDe429(msg){
  const m=/try again in ([\d.]+)\s*s/i.exec(msg||"");
  const seg=m?Math.ceil(parseFloat(m[1]))+2:30;
  return Math.max(5,Math.min(95,seg));
}
let _avancePlan="";
async function esperarConCuenta(seg,motivo){
  for(let s=seg;s>0;s--){
    _H.progreso(`${_avancePlan?_avancePlan+" — ":""}${motivo} ${s}s…`);
    await new Promise(r=>setTimeout(r,1000));
  }
}
async function pedirAGroq(key,msgs,maxTok){
  const arranque=Date.now();
  let r=0, rechazos=0;
  for(;;){
    const salida=maxTok||GROQ_MAX_TOKENS;
    const res=respuestaIA(await _H.llamarIA("chat",{model:getGroqModel(),max_tokens:salida,temperature:0.3,messages:msgs}));
    // No entra en el minuto: se aprende cuánto pesa de verdad y se reintenta con una salida más corta, en vez de rendirse
    if(res.status===413&&rechazos<2){
      let d={};try{d=await res.clone().json()}catch{}
      const ex=leerExceso(d&&d.error&&d.error.message);
      if(ex){
        aprenderTokenizador(msgs,ex.pedido-salida);
        const nueva=salida-(ex.pedido-ex.limite)-150;
        if(nueva>=700){maxTok=nueva;rechazos++;continue;}
      }
      return res;
    }
    if(res.status!==429) return res;
    let d={};try{d=await res.clone().json()}catch{}
    const msg=d&&d.error&&d.error.message;
    const info=leerLimites(msg);
    const seg=esperaDe429(msg);
    // Tope duro de espera acumulada: antes de esto se quedaba dando vueltas
    // varios minutos sin devolverle el control al profesor.
    if(r>=GROQ_MAX_429 || (Date.now()-arranque)+seg*1000 > ESPERA_MAX_MS) return res;
    await esperarConCuenta(seg,
      info?`Groq: usaste ${info.usado} de ${info.limite} tokens este minuto. Sigo en`
          :"Groq llegó a su límite por minuto. Sigo en");
    r++;
  }
}

async function groqChat(messages,onProgress,maxTok){
  const key="";
  let msgs=messages.slice(), full="";
  for(let i=0;i<=GROQ_MAX_CONT;i++){
    const res=await pedirAGroq(key,msgs,maxTok);
    if(!res.ok){
      const err=new Error(await groqErrorMsg(res));
      err.status=res.status;err.parcial=full;
      throw err;
    }
    const data=await res.json();
    const ch=(data.choices&&data.choices[0])||{};
    const parte=(ch.message&&ch.message.content)||"";
    full+=parte;
    if(onProgress)onProgress(full,i);
    if(ch.finish_reason!=="length")break;      // el modelo terminó por su cuenta
    if(i===GROQ_MAX_CONT)break;                // tope de reintentos
    msgs=msgs.concat([{role:"assistant",content:parte},{role:"user",content:CONTINUAR_MSG}]);
  }
  return full;
}

/* ─────────── GENERACIÓN POR TRAMOS ───────────
   El bucle de continuación reenvía todo el historial en cada vuelta, así que
   la entrada crece al cuadrado: un plan de 12 semanas acumulaba ~284.000
   tokens de entrada y la segunda llamada ya excedía el límite por minuto del
   plan gratuito. Acá cada tramo arranca con contexto fresco: la estrategia
   pactada y la última semana escrita, nada más. */
/* Partir en tramos cuesta tiempo: cada llamada extra consume del límite por
   minuto y obliga a esperar. Así que el tramo se calcula para que entre la
   mayor cantidad de semanas posible en una sola llamada, en vez de usar un
   número fijo. Un plan de 4 semanas × 3 días entra entero y no espera nada. */
const GROQ_TPM=8000;            // plan gratuito on_demand
const MARGEN_TPM=7200;          // aire para no rozar el límite
const TOPE_SALIDA=4000;

/* Cuántas letras entran en un token depende del modelo: con otro modelo el mismo texto pesa hasta 20% más y el pedido pasa del límite
   (en una generación real: Limit 8000, Requested 8708). El primer valor es el de siempre; si Groq rechaza un pedido, dice cuánto pidió de
   verdad y de ahí se aprende el real para todos los cálculos siguientes. Solo baja (más prudente), nunca sube. */
let _charsPorTok=3.4;
const estTok=t=>Math.ceil(String(t||"").length/_charsPorTok);
function reiniciarCalibracion(){_charsPorTok=3.4}
function aprenderTokenizador(msgs,entradaReal){
  if(!(entradaReal>200))return;
  const letras=msgs.reduce((n,m)=>n+String(m.content||"").length+4,0);
  _charsPorTok=Math.max(1.8,Math.min(_charsPorTok,letras/entradaReal));
}

function planificarTramos(semN,dias,tokEntrada){
  // Una sesión en formato ficha ocupa ~60 tokens. Con 90 hay 50% de margen y,
  // si aun así se corta, groqChat continúa: cuesta lo mismo que partir de más.
  const porSem=Math.max(220,(+dias||4)*60);
  const disponible=Math.max(900,MARGEN_TPM-tokEntrada);
  const maxSem=Math.max(1,Math.floor(disponible/porSem));
  const semPorTramo=Math.max(1,Math.min(semN,maxSem,12));
  return {semPorTramo,tramos:Math.ceil(semN/semPorTramo),porSem};
}
function salidaParaTramo(semanas,porSem,esPrimero){
  return Math.min(TOPE_SALIDA,Math.ceil(semanas*porSem*1.25)+(esPrimero?350:0));
}
/* El techo real lo pone el límite por minuto: pedir más de lo que entra
   garantiza un 429 y una espera. Se recorta contra la entrada real. */
function salidaQueEntra(deseada,sys,user){
  const libre=MARGEN_TPM-estTok(sys)-estTok(user)-120;
  return Math.max(900,Math.min(deseada,libre));
}


function ultimaSemanaDe(t){
  const idx=[...t.matchAll(/^[^\S\n]*#{0,3}[^\S\n]*SEMANA[^\S\n]+\d+/gim)].map(m=>m.index);
  return idx.length ? t.slice(idx[idx.length-1]).trim().slice(0,1200) : t.slice(-1200);
}
function soloSemanas(t){
  // En los tramos 2+ el modelo a veces vuelve a presentar el plan: se descarta
  // todo lo anterior al primer encabezado de semana.
  const m=t.match(/^[^\S\n]*#{0,3}[^\S\n]*SEMANA[^\S\n]+\d+/im);
  return m && m.index>0 ? t.slice(m.index) : t;
}

async function generarPorTramos(systemPrompt,userBase,semN,onProgress,dias,systemCont){
  const sysCont=systemCont||systemPrompt;
  const plan=planificarTramos(semN,dias,estTok(sysCont)+estTok(userBase)+500);
  const tramos=plan.tramos;
  let full="", estrategia="", ultima="";
  for(let i=0;i<tramos;i++){
    const desde=i*plan.semPorTramo+1, hasta=Math.min(semN,(i+1)*plan.semPorTramo);
    const ultimo=(hasta>=semN);
    let up;
    if(i===0){
      up=userBase+`

📌 ALCANCE DE ESTA RESPUESTA: escribí la estrategia general y SOLO las semanas ${desde} a ${hasta}${ultimo?", y después cerrá el plan con las secciones finales":". NO escribas las semanas siguientes ni cierres el plan: sigue en la próxima respuesta"}.`;
    }else{
      up=userBase+`

📌 [CONTINUACIÓN DEL MISMO PLAN — ya escribiste hasta la semana ${desde-1} inclusive]

Esta es la estrategia que ya definiste para este plan:
${estrategia}

Así quedó la última semana que escribiste:
${ultima}

TU TAREA AHORA: escribir únicamente las semanas ${desde} a ${hasta}, continuando la progresión desde esos números concretos, con el mismo formato y el mismo nivel de detalle.
No repitas la estrategia, no vuelvas a presentar el plan y no reescribas las semanas anteriores: empezá directamente por el encabezado de la semana ${desde}.${ultimo?`
Al terminar la semana ${semN}, cerrá el plan con las secciones finales.`:`
NO cierres el plan todavía.`}`;
    }
    let parte;
    try{
      parte=await groqChat(
        [{role:"system",content:i===0?systemPrompt:sysCont},{role:"user",content:up}],
        acc=>onProgress(full+"\n"+acc,desde,hasta),
        salidaQueEntra(salidaParaTramo(hasta-desde+1,plan.porSem,i===0),i===0?systemPrompt:sysCont,up)
      );
    }catch(err){
      const este=i===0?String(err.parcial||""):soloSemanas(String(err.parcial||""));
      err.parcial=(full+(full&&este.trim()?"\n\n":"")+este).trim();
      throw err;
    }
    const limpio=(i===0?parte:soloSemanas(parte)).trim();
    if(!limpio)continue;
    full+=(full?"\n\n":"")+limpio;
    if(i===0){
      const corte=parte.search(/^[^\S\n]*#{0,3}[^\S\n]*SEMANA[^\S\n]+1\b/im);
      estrategia=(corte>0?parte.slice(0,corte):parte.slice(0,800)).trim().slice(0,800);
    }
    ultima=ultimaSemanaDe(limpio);
  }
  return full;
}
async function generarPlan(modo,P,H){
  modo = modo||"nuevo";
  _H=H;

  const aid=P.atletaId||"";
  const dep=(P.dep||"").replace(/[🏃⛰️🚴🚵🏊🏅🚣⛷️🚲🥾]/gu,"").trim();
  const obj=P.obj||"";
  const dias=P.dias;
  const sem=P.sem;
  const mon=P.esfuerzo&&P.esfuerzo.monitoreo?P.esfuerzo.monitoreo:P.mon;   // si se eligió cómo contar el esfuerzo, eso es el monitoreo
  const notas=P.notas||"";
  const fechaEvento=P.fechaEvento||"";

  // Get athlete data
  const a=P.atleta||null;
  // Solo se mandan los datos que existen: mandar "FTP: ND" hacía que la IA
  // hablara de FTP en planes de principiantes que no tienen ese dato.
  let atlInfo;
  if(a){
    const campos=[`ATLETA: ${a.nombre}`,`${edad(a.fnac)} años`];
    if(a.sexo)campos.push(a.sexo);
    if(a.peso)campos.push(a.peso+"kg");
    if(a.altura)campos.push(a.altura+"cm");
    campos.push("Deporte: "+a.dep,"Nivel: "+a.nivel);
    if(a.vamK)campos.push("VAM: "+a.vamK+" km/h");
    if(a.ftp)campos.push("FTP: "+a.ftp+"W");
    campos.push("Lesiones previas: "+(a.lesiones||"ninguna"));
    const tests=(a.tests||[]).map(t=>t.type+": "+t.result).join("; ");
    if(tests)campos.push("Tests: "+tests);
    campos.push("Objetivo: "+(a.obj||obj));
    if(!a.vamK&&!a.ftp)campos.push("SIN datos de VAM/FTP: trabajá con RPE, no menciones esos indicadores");
    atlInfo=campos.join(" | ")+bloqueCargaActual(a);
  }else{
    atlInfo=`Deporte: ${dep} | Nivel: Intermedio | Objetivo: ${obj}`;
  }

  // Get current plan text from editor if exists
  const planActual=String(P.planActual||"").slice(0,800);

  // KB context - use fully to improve plan quality
  const kb=P.kb||{plans:[],refs:[]};
  const kbPlans=kb.plans.slice(0,3).map((p,i)=>`PLAN MODELO ${i+1} "${p.title}":\n${p.content.slice(0,600)}`).join("\n\n");
  const kbRefs=kb.refs.slice(0,3).map(r=>`REFERENCIA (${r.type}): ${r.content.slice(0,400)}`).join("\n\n");
  const kbShort=(kbPlans+kbRefs).slice(0,1800);

  // Build fechaStr
  const fechaStr=fechaEvento?" | Fecha evento: "+fechaEvento:"";

  // ── SYSTEM PROMPT ──
  const isTrail = dep.toLowerCase().includes("trail");
  const isCicl = dep.toLowerCase().includes("cicl") || dep.toLowerCase().includes("spinning");
  const isNat = dep.toLowerCase().includes("nat");

  const dep_clean=(P.dep||dep).replace(/[🏃⛰️🚴🚵🏊🏅🚣⛷️🚲🥾]/gu,"").trim();
  const dep2=(P.dep2||"").trim();
  const otras=Array.isArray(P.otras)?P.otras.slice(0,6):[];
  const pasos=Math.round(Number(P.pasos))||0;
  const ctx={lugares:(P.ctx&&P.ctx.lugares)||[],material:(P.ctx&&P.ctx.material)||[]};
  const entrenaSolo=ctx.material.indexOf("Compañeros para entrenar")<0;
  const isField=isFieldSport(dep_clean);
  const posicion=isField?(P.posicion||""):"";
  const temporada=isField?(P.temporada||"pretemporada"):"";
  const fondoDia=isField?"N/A":(P.fondoDia||"Sábado");
  const isTri=/tri|dua/i.test(dep_clean);
  const nivelAtl=(a&&a.nivel)||"Intermedio";
  const esPrinc=/^principiante/i.test(nivelAtl);
  const runLib=esPrinc?RUN_LIB_BASICO:RUN_LIB, cicLib=esPrinc?CIC_LIB_BASICO:CIC_LIB;
  const isCam=/camin|trek/i.test(dep_clean);
  const pideTrote=[dep2].concat(otras).some(x=>/trot|corr|running|trail/i.test(String(x||"")));   // caminata + trote pedido: ahí sí se puede trotar
  const libBlock=isField?"":(isCam?CAM_LIB:(isTri?(runLib+"\n\n"+cicLib):(isCicl?cicLib:runLib)));

  const systemPrompt = isField ? `Sos el preparador físico del club The Move Club (Argentina). Generás planes para DEPORTES DE CAMPO (fútbol, básquet, hockey, etc.). Solo el plan, sin introducciones.

${REGLA_DESTINATARIO}
${REGLA_ALCANCE}${bloqueLesiones(a&&a.lesiones)}
${bloqueEpoca()}

⚠️ REGLA ABSOLUTA: Este es un deporte de campo, NO running. PROHIBIDO generar series de 1000m, 2000m, ni rodajes continuos como método principal. El trabajo aeróbico se hace con pelota o en circuitos intermitentes.

BASES CIENTÍFICAS OBLIGATORIAS PARA DEPORTES DE CAMPO:
- Jovanovic HIIT & Agile Periodization: ondulación de carga semanal, SIT (series de pique máximo), RSA (capacidad de repetir piques), SSG (Small Sided Games)
- Bompa: bloques Acumulación → Transformación → Realización según fase de temporada
- Gabbett: ACWR 0.8-1.3, carga crónica vs aguda
- Estructura energética del fútbol: ~90 min, ~1000 acciones explosivas, 600-700m en piques, 10-15% alta intensidad

TIPOS DE SESIÓN para fútbol/deportes de campo:
• SIT (piques máximos): 6-10 × 30-40m pique máximo, pausa completa 2-3min (potencia anaeróbica aláctica)
• RSA (piques repetidos): 5-8 × 20-30m piques con pausa incompleta 20-30seg (resistencia anaeróbica)
• HIIT intermitente: 10-15 × (10seg pique / 20seg trote) o 6×4min Z4 con 3min pausa (aeróbico potencia)
• Juego reducido (SSG): 3vs3 o 4vs4 en espacio reducido, 4-6 series de 4-6min, pausa 2-3min (aeróbico + técnico)
• Potencia en carrera: aceleraciones, cambios de dirección y frenadas
• Técnico-táctico: trabajo con pelota integrando estímulo físico

CONTENIDO DE CADA SESIÓN (va en las líneas EC, PR y AF del formato de salida):
EC (unos 15 min): activación preventiva (cadera, isquios, tobillo), movilidad dinámica y aceleraciones progresivas de 30-40 m.
PR: ejercicios intermitentes según el tipo de sesión, repeticiones × duración o distancia, intensidad (esfuerzo de 0 a 10 o habla) y pausa cronometrada.
AF: trote suave de 5 a 8 minutos y estiramiento de cuádriceps, isquios, gemelos y cadera.

PERIODIZACIÓN por temporada:
- Pretemporada: base aeróbica y carrera específica (aceleraciones, SIT, HIIT intermitente, SSG)
- En temporada: 30% físico + 70% técnico-táctico con carga física integrada, recuperación post-partido
- Postemporada: recuperación activa, regeneración, trabajo compensatorio

${FORMATO_FICHA}
${bloqueNivel(nivelAtl)}
${bloqueMix(dep_clean,dep2,otras)}${bloquePasos(pasos)}${bloqueEsfuerzo(P.esfuerzo)}
${bloqueContexto(ctx)}
${ADHERENCIA_LIB}
${REGLA_DINAMISMO}
${reglaEspanol(isCicl,isField,dep_clean)}
${REGLA_COHERENCIA}
${REGLA_COMPLETITUD}` 

: `Sos el Head Coach de The Move Club (Argentina). Solo el plan, sin introducciones.
REGLA: No inventás datos. Todo basado en ciencia validada.
${REGLA_DESTINATARIO}
${REGLA_ALCANCE}${bloqueLesiones(a&&a.lesiones)}
${bloqueEpoca()}

${isCam?"RESISTENCIA: Seiler (80/20 polarizado), Tudor-Locke (pasos y cadencia), Gabbett (ACWR 0.8-1.3).":"RESISTENCIA: Daniels (VDOT/zonas), Seiler (80/20 polarizado), Pfitzinger (volumen), Koop (trail), Friel (TSS/CTL), House-Johnston (Uphill Athlete), Gabbett (ACWR 0.8-1.3)."}
PERIODIZACIÓN: Microciclos Ajuste→Control→Carga→Descarga (3:1). Z1=suave Z2=ligero Z3=algo duro Z4=duro Z5=máximo. Si no hay VAM/FTP: rangos por nivel, nunca inventar valores.

${libBlock}

CONTENIDO DE CADA SESIÓN (va en las líneas EC, PR y AF del formato de salida):
${isCam?"EC (5-10 min): caminata lenta y movilidad de tobillos y cadera.\nPR: tiempo y ritmo (cómodo, firme o rápido), pendiente o terreno, y pasos si corresponde.\nAF: 5 min de caminata lenta y estiramiento suave.":"EC (10-15 min): ejercicios de técnica específicos, activación y rodaje suave.\nPR: series × distancia o tiempo, intensidad (esfuerzo de 0 a 10 o habla) y pausa cronometrada.\nAF: 5 a 10 min de movimiento muy suave y estiramiento."}
${isTrail?"TRAIL: incluir D+ estimado, tipo terreno, técnica subida (cadencia corta 85-90spm) y bajada (excéntrico)":""}

${FORMATO_FICHA}
${bloqueNivel(nivelAtl)}
${isCam?bloqueCaminata(pideTrote):""}${bloqueMix(dep_clean,dep2,otras)}${bloquePasos(pasos)}${bloqueEsfuerzo(P.esfuerzo)}
${bloqueContexto(ctx)}
${isCicl?MTB_BLOCK:""}
${ADHERENCIA_LIB}
${esPrinc?"":REPERTORIO}
${esPrinc?"":escalaNivel(nivelAtl)}
${REGLA_DINAMISMO}
${reglaEspanol(isCicl,isField,dep_clean)}
${REGLA_COHERENCIA}
${REGLA_COMPLETITUD}`;

    // ── USER PROMPT BY MODE ──
  let userPrompt="";

  if(modo==="nuevo"){
    const trailNote = isTrail
      ? "\nPARA TRAIL: en cada sesión incluir D+ estimado, tipo de terreno y técnica específica de subida/bajada."
      : "";
    const fieldUserNote = isField ? `
DEPORTE DE CAMPO — ${dep}
Posición: ${posicion||"no especificada"} | Momento temporada: ${temporada}
Días disponibles: ${dias} días/semana | Duración: ${sem} semanas${fechaStr}
${notas?"NOTAS: "+notas:""}

Generá el plan completo de ${sem} semanas para ${dep}, en el formato de salida de las instrucciones: BASES una sola vez y después cada semana con sus días A, B, C…
Cada día es una sesión con nombre propio (aceleraciones, piques, trabajo intermitente, cambios de dirección, trote suave, recuperación). ${entrenaSolo?"El trabajo aeróbico es intermitente y de ejecución individual.":"El trabajo aeróbico es intermitente o con juego reducido."}
En la línea PR va el trabajo del día: repeticiones × distancia o tiempo, intensidad (esfuerzo de 0 a 10 o habla) y pausa.

CANTIDAD EXACTA A ESCRIBIR: ${sem} semanas × ${dias} días = ${(+sem)*(+dias)} sesiones, TODAS desarrolladas por completo.
Numerá las semanas de "# SEMANA 1" a "# SEMANA ${sem}", sin saltear ninguna. No escribas nada después de la última semana.`
    : `[NUEVO PLAN DE ENTRENAMIENTO PERSONALIZADO]
${atlInfo}
CONFIGURACIÓN: ${dep} | Objetivo: ${obj} | ${dias} días/semana | ${sem} semanas${fechaStr} | Monitoreo: ${mon}
DÍA DE FONDO LARGO: ${fondoDia}
${notas?"NOTAS DEL PROFESOR: "+notas:""}${trailNote}

Generá el plan completo semana a semana. Microciclos: Ajuste (sem 1-2) → Control → Carga → Descarga, luego nuevo bloque con +5-8% volumen.

IMPORTANTE: usá el formato de salida de las instrucciones, sin tablas: cada día con sus líneas DIA, EC, PR, NOTA, ALT y AF.
El fondo largo va siempre el ${fondoDia} y es la sesión de mayor volumen de la semana.

CANTIDAD EXACTA A ESCRIBIR: ${sem} semanas × ${dias} días = ${(+sem)*(+dias)} sesiones de entrenamiento, TODAS desarrolladas por completo.
Numerá las semanas de "# SEMANA 1" a "# SEMANA ${sem}", sin saltear ninguna. No escribas nada después de la última semana.`;

    userPrompt = isField
      ? (atlInfo + "\n" + fieldUserNote)
      : fieldUserNote;

  } else if(modo==="evolucionar"){
    if(!planActual){throw Object.assign(new Error("Primero generá un plan para poder evolucionarlo"),{aviso:true});}
    userPrompt=`[ACTUALIZAR - SIGUIENTE BLOQUE]
${atlInfo}
DÍA DE FONDO LARGO: ${fondoDia}

RESUMEN DEL PLAN ANTERIOR:
${planActual.slice(0,600)}...

INSTRUCCIONES:
- Continuá desde donde terminó el plan anterior (no repetir semanas ya hechas)
- Aplicá sobrecarga progresiva Bompa: +5-8% volumen si ACWR < 1.3, mantener si ACWR 1.3-1.5
- Nuevo bloque de 4-8 semanas según el progreso
- Aumentá la complejidad de las sesiones (más series, menor recuperación, mayor intensidad)
- Mantené la estructura: Ajuste→Control→Carga→Descarga
- ${isTrail?"Para trail: incrementá D+ gradualmente, introducir terrenos más técnicos":"Para running: introducir más trabajo Z3-Z4 en semanas de carga"}
- Mismo formato de salida de las instrucciones, sin tablas: días A, B, C… con sus líneas DIA, EC, PR, NOTA, ALT y AF (el fondo largo va el ${fondoDia}).`;
  }
  else if(modo==="lesion"){
    const dolor=(P.lesion&&P.lesion.detalle)||"dolor no especificado";
    const nivelDolor=(P.lesion&&P.lesion.nivel)||"1-3";
    userPrompt=`[READAPTAR - Lesión]
${atlInfo}
DOLOR/LESIÓN: ${dolor} | Nivel: ${nivelDolor}/10
${planActual?"PLAN ACTUAL:\n"+planActual:""}

Ajustá la carga según evidencia: isométricos si dolor moderado, descanso activo si severo. Evitá impacto en zona afectada. Indicá cuándo retomar carga normal.`;
  }
  else if(modo==="cambio"){
    userPrompt=`[CAMBIO DE OBJETIVO]
${atlInfo}
NUEVO OBJETIVO: ${obj} | ${dep} | ${dias} días/sem | ${sem} semanas | Día fondo largo: ${fondoDia}
${notas?"Notas: "+notas:""}

Rediseñá el plan desde el perfil actual del atleta hacia el nuevo objetivo. Mantené la base aeróbica construida.`;
  }

  H.progreso("Generando con IA científica... ⚡");
  const semN=parseInt(sem,10)||0;
  const prog=(acc,desde,hasta)=>{
    const n=Math.max(contarSemanas(acc),desde?desde-1:0);
    _avancePlan=semN?`Semana ${Math.min(n||desde||1,semN)} de ${semN}`:"";
    H.progreso(semN?`Escribiendo el plan... semana ${Math.min(n||desde||1,semN)} de ${semN} ⚡`:"Generando con IA científica... ⚡");
  };
  // Los bloques de bibliografía fundamentan el plan, pero una vez definida
  // la estrategia no hace falta repetirlos en cada tramo.
  let systemCont=systemPrompt;
  [libBlock, esPrinc?"":REPERTORIO, esPrinc?"":escalaNivel(nivelAtl), ADHERENCIA_LIB].forEach(bl=>{
    if(bl) systemCont=systemCont.split(bl).join("");
  });
  const plan0=planificarTramos(semN||1,dias,estTok(systemCont)+estTok(userPrompt)+500);
  // Corrige, revisa y deja listo para dibujar. El texto que se guarda es el corregido, nunca HTML.
  const terminar=(crudo,parcial)=>{
    let base=crudo, otroFormato=false;
    {const f0=parsearFicha(crudo);
     if(!f0||f0.semanas.length<contarSemanas(crudo)){ const conv=aFicha(crudo); if(conv&&parsearFicha(conv)&&(!f0||parsearFicha(conv).semanas.length>f0.semanas.length)){ base=conv; otroFormato=true; } }}
    const fix=corregirAnglicismos(base);
    const so=soloOutdoor(fix.texto,{dep:dep_clean,soloCaminata:isCam&&!pideTrote});
    const t=so.texto;
    const ajustes=[];
    if(otroFormato)ajustes.push("La IA escribió el plan con otro formato: se pasó al formato de siempre. Revisá los tiempos de cada sesión.");
    if(so.gimnasio)ajustes.push(`Se reemplazaron ${so.gimnasio} ${so.gimnasio>1?"sesiones o partes que traían":"sesión o parte que traía"} ejercicios de gimnasio o de fuerza por ${so.gimnasio>1?"sesiones":"una sesión"} de la actividad, con los mismos minutos: este plan es solo la parte al aire libre.`);
    if(so.trote)ajustes.push("El plan es de caminata y traía trote o carrera: se pasó a caminata. Si querés sumar trote, elegilo en «También hace».");
    const avisos=auditarPlan(t,{semanas:semN,dias:+dias,nivel:nivelAtl,lugares:ctx.lugares,material:ctx.material,medida:P.esfuerzo&&P.esfuerzo.medida});
    const ficha=parsearFicha(t);
    return {txt:t,html:ficha?renderFicha(ficha):mdToHtml(t),revision:panelRevision(avisos,fix.cambios,ajustes),a,dep,obj,aid,parcial:!!parcial,semanas:contarSemanas(t)};
  };
  try{
    const txt = (modo==="nuevo"&&plan0.tramos>1)
      ? await generarPorTramos(systemPrompt,userPrompt,semN,prog,dias,systemCont)
      : await groqChat([{role:"system",content:systemPrompt},{role:"user",content:userPrompt}],
          acc=>prog(acc), salidaQueEntra(salidaParaTramo(semN||1,plan0.porSem,true),systemPrompt,userPrompt));
    if(!txt.trim()) return {vacio:true};
    return terminar(txt,false);
  }catch(err){
    // si ya se había generado parte del plan, no la tiramos: se devuelve igual, marcada como incompleta
    if(err.parcial&&(contarSemanas(err.parcial)>0||err.parcial.trim().length>400)){
      const r=terminar(err.parcial,true);
      r.error=err;
      return r;
    }
    throw err;
  }
}

async function groqErrorMsg(res){
  let d={};try{d=await res.json()}catch{}
  const m=d&&d.error&&d.error.message?d.error.message:"";
  if(res.status===401)return "La clave de la IA del club no es válida o fue revocada (401). Avisale a Emanuel para que cargue una nueva.";
  if(res.status===403)return "La key no tiene permisos para este modelo (403). "+m;
  if(res.status===404)return "El modelo "+getGroqModel()+" ya no está disponible (404). Se busca otro solo: probá de nuevo. "+m;
  if(res.status===413||res.status===422)return "El pedido es demasiado largo para el límite por minuto de la IA, aun después de achicarlo. Probá con menos semanas o acortá las notas del atleta. "+m;
  if(res.status===429){
    const lim=leerLimites(m);
    return "Tu cuenta de Groq llegó al límite de tokens por minuto"+
      (lim?` (usaste ${lim.usado} de ${lim.limite}; este plan necesita ${lim.pedido})`:"")+
      ". La cuenta de la IA es una sola para todo el equipo, así que puede que otra persona esté generando un plan ahora. Esperá un minuto completo sin tocar nada, o generá un plan de menos semanas.";
  }
  if(res.status>=500)return "Groq está con problemas en este momento ("+res.status+"). Reintentá en unos minutos.";
  return m||("Error "+res.status);
}
function mdToHtml(t){
  t=esc(String(t==null?"":t));   // el texto del plan es dato, no HTML: se escapa antes de armar etiquetas
  return t
    .replace(/^## (.+)$/gm,"<h2>$1</h2>")
    .replace(/^### (.+)$/gm,"<h3>$1</h3>")
    .replace(/^#### (.+)$/gm,"<h4 style=\"font-size:12px;letter-spacing:1px;text-transform:uppercase;color:var(--tx2);margin:10px 0 4px\">$1</h4>")
    .replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>")
    .replace(/\*(.+?)\*/g,"<em>$1</em>")
    .replace(/`(.+?)`/g,"<code style=\"font-family:var(--fm);background:var(--s2);padding:1px 5px;font-size:12px\">$1</code>")
    .replace(/^\| (.+)$/gm,(m)=>{
      const cells=m.split("|").filter(c=>c.trim());
      return "<tr>"+cells.map(c=>"<td style=\"padding:6px 10px;border:1px solid var(--b1)\">"+c.trim()+"</td>").join("")+"</tr>";
    })
    .replace(/(<tr>.*<\/tr>\n?)+/g,m=>`<table style="width:100%;border-collapse:collapse;margin:10px 0;font-size:13px">${m}</table>`)
    .replace(/^- (.+)$/gm,"<li>$1</li>")
    .replace(/^(\d+)\. (.+)$/gm,"<li>$2</li>")
    .replace(/(<li>.*<\/li>\n?)+/g,m=>`<ul style="padding-left:18px;margin:6px 0">${m}</ul>`)
    .replace(/^---$/gm,"<hr style=\"border-color:var(--b1);margin:16px 0\">")
    .replace(/\n\n/g,"</p><p style=\"margin:5px 0\">")
    .replace(/^(?!<[h|u|t|p|l|h])(.+)$/gm,m=>m.trim()?`<p style="margin:5px 0">${m}</p>`:"");
}

/* ──────────────── REVISIÓN AUTOMÁTICA DEL PLAN ────────────────
   Lo que se puede verificar con código no se le pide al modelo por texto:
   pedirlo costaba tokens y se cumplía a medias. Los anglicismos se corrigen
   solos; lo que exige criterio se le avisa al profesor. */
const ANGLICISMOS=(()=>{
  /* El separador tolera guion normal, guion tipográfico (‑ – —) y espacio:
     los modelos y los PDF emiten cualquiera de ellos. */
  const G="[-\\u2010-\\u2015\\s]?";
  const pares=[
    ["drills?","ejercicios de técnica"],
    ["high"+G+"cadence","cadencia alta"],
    ["single"+G+"leg","con una sola pierna"],
    ["one"+G+"leg","con una sola pierna"],
    ["track"+G+"stand","equilibrio sin apoyar el pie"],
    ["cornering","técnica de curvas"],
    ["sweet"+G+"spot","esfuerzo controlado sostenido"],
    ["over"+G+"unders?","alternancias sobre y bajo el umbral"],
    ["foam"+G+"roll(?:er|ing)?","rodillo de masaje"],
    ["progressive cadence","cadencia progresiva"],
    ["hard"+G+"gear","marcha dura"],
    ["cool"+G+"down","vuelta a la calma"],
    ["warm"+G+"up","entrada en calor"],
    ["cross"+G+"training","trabajo cruzado"],
    ["long run","fondo largo"],
    ["lunges","estocadas"],
    ["sprints","piques"],
    ["sprint","pique"],
    ["seated","sentado"],
    ["standing","parado"],
    ["core","zona media"]
  ];
  return pares.map(([pat,es])=>[new RegExp("\\b"+pat+"\\b","gi"),es]);
})();

function corregirAnglicismos(t){
  let n=0, enc=[];
  ANGLICISMOS.forEach(([re,es])=>{
    t=t.replace(re,m=>{n++;if(enc.indexOf(m)<0)enc.push(m);return es});
  });
  return {texto:t,cambios:n,encontrados:enc};
}

/* Compara el volumen declarado de cada semana contra la suma de sus sesiones. */
/* En formato ficha el total va en el encabezado (# SEMANA 1 | 33 km | ...) y
   el de cada día en su línea DIA. El auditor viejo buscaba "Volumen:" y por eso
   dejó de controlar las sumas al cambiar de formato. */
function auditarSumasFicha(f){
  const av=[];
  if(!f) return av;
  const num=t=>{const m=/(\d+(?:[.,]\d+)?)\s*(km|k)\b/i.exec(String(t||""));return m?parseFloat(m[1].replace(",",".")):null};
  f.semanas.forEach(sem=>{
    const dec=num(sem.total);
    if(dec===null)return;
    const dias=sem.dias.map(d=>num(d.total)).filter(v=>v!==null);
    if(dias.length<2)return;
    const suma=dias.reduce((a,b)=>a+b,0);
    if(Math.abs(suma-dec)/Math.max(suma,1)>0.1)
      av.push(`Semana ${sem.n}: declara ${dec} km y los días suman ${Math.round(suma*10)/10} km.`);
  });
  return av;
}

function auditarSumas(txt){
  const av=[], part=txt.split(/^[^\S\n]*#{0,3}[^\S\n]*SEMANA[^\S\n]+(\d+)/gim);
  for(let i=1;i<part.length;i+=2){
    const cuerpo=part[i+1]||"";
    const dec=cuerpo.match(/(?:Volumen|Carga)[^\n:]{0,20}:[^\n]*?[≈~]?\s*(\d+(?:[.,]\d+)?)\s*km/i);
    if(!dec)continue;
    const ses=[...cuerpo.matchAll(/^[^\S\n]*\**\s*Carga[^\n:]{0,12}:\s*\**\s*[≈~]?\s*(\d+(?:[.,]\d+)?)\s*km/gim)]
      .map(m=>parseFloat(m[1].replace(",",".")));
    if(ses.length<2)continue;
    const suma=ses.reduce((x,v)=>x+v,0), declarado=parseFloat(dec[1].replace(",","."));
    if(Math.abs(suma-declarado)/Math.max(suma,1)>0.15)
      av.push(`Semana ${part[i]}: declara ${declarado} km y las sesiones suman ${Math.round(suma)} km.`);
  }
  return av;
}

/* Chequea que el plan no prescriba cosas que el atleta no puede hacer.
   Es verificable con regex, así que se comprueba en código. */
function auditarRecursos(txt,ctx){
  const av=[], mat=(ctx&&ctx.material)||[], lug=(ctx&&ctx.lugares)||[];
  const tiene=x=>mat.indexOf(x)>=0, donde=x=>lug.indexOf(x)>=0;
  const halla=re=>{const m=txt.match(re)||[];return [...new Set(m.map(x=>x.toLowerCase().trim()))]};
  if(!tiene("Compañeros para entrenar")){
    const g=halla(/juego reducido|\bSSG\b|\d\s*vs\s*\d|en parejas|con un compañer[oa]|rondo/gi);
    if(g.length)av.push(`Entrena solo y el plan pide: ${g.join(", ")}.`);
  }
  if(!donde("Gimnasio")&&!tiene("Mancuernas o pesas")){
    const g=halla(/mancuerna\w*|barra olímpica|press banca|máquina de \w+|peso muerto con barra|con carga moderada|gimnasio/gi);
    if(g.length)av.push(`No tiene pesas ni gimnasio y el plan pide: ${g.join(", ")}.`);
  }
  if(!tiene("Conos o marcas")){
    const g=halla(/\bconos?\b/gi);
    if(g.length)av.push("El plan usa conos y no están entre el material disponible.");
  }
  if(!tiene("Pelota")){
    const g=halla(/pelota|balón|pases de fútbol/gi);
    if(g.length)av.push(`No tiene pelota y el plan pide: ${g.join(", ")}.`);
  }
  if(!tiene("Bandas elásticas")&&/banda\s+elástica/i.test(txt))av.push("El plan usa bandas elásticas y no están disponibles.");
  if(!donde("Pileta")&&/\bpileta\b|\bnatación\b/i.test(txt))av.push("El plan incluye natación y no hay pileta disponible.");
  return av;
}

/* El plan es para el socio: la nomenclatura de planificación no va adentro.
   Pedirlo por prompt no alcanza, así que se verifica. */
/* Las alternativas tienen que ser de entrenamiento, no consejos de vida. */
function auditarRelleno(txt){
  const av=[];
  const f=txt.match(/llev[áa] agua|hidrat[áa]te|avis[áa] (?:por dónde|a dónde|a alguien)|abrig[áa]te|protector solar|us[áa] gorra|cargá el celular/gi)||[];
  if(f.length)av.push(`Hay consejos de relleno en vez de alternativas de entrenamiento: ${[...new Set(f.map(x=>x.toLowerCase()))].join(", ")}.`);
  const mes=new Date().getMonth();
  const invierno=(mes>=5&&mes<=7);
  if(!invierno){
    const h=txt.match(/\bhielo\b|\bnieve\b|\bhelad[ao]\b|\bescarcha\b/gi)||[];
    if(h.length)av.push(`El plan menciona ${[...new Set(h.map(x=>x.toLowerCase()))].join(", ")} y no estamos en invierno.`);
  }
  return av;
}

function auditarJergaDeProfe(txt){
  const av=[];
  const tecnico=txt.match(/\bACWR\b|\bTSS\b|\bCTL\b|\bATL\b|\bmesociclos?\b|\bmicrociclos?\b|carga (?:aguda|crónica)|\bVO2\s?m[áa]x\b|umbral an?aer[óo]bico|\b80\/20\b|polarizad[oa]/gi)||[];
  const u=[...new Set(tecnico.map(x=>x.toLowerCase()))];
  if(u.length)av.push(`El plan usa vocabulario de entrenador: ${u.join(", ")}.`);
  // nombres de microciclo usados como rótulo de semana
  const rot=[...txt.matchAll(/^[^\S\n]*#{0,3}[^\S\n]*SEMANA[^\n]*\|([^|\n]*)$/gim)]
    .map(m=>m[1].trim().toLowerCase())
    .filter(x=>/^(ajuste|control|carga|choque|descarga|descargar|mantenimiento|adaptaci[óo]n|transici[óo]n)$/.test(x));
  if(rot.length)av.push(`Hay ${rot.length} semana${rot.length>1?"s":""} rotulada${rot.length>1?"s":""} con el nombre técnico del microciclo (${[...new Set(rot)].join(", ")}) en vez de decir qué le pasa al socio.`);
  const citas=txt.match(/\((?:[A-ZÁÉÍÓÚ][a-zá-ú]+(?:\s+y\s+cols\.?)?,?\s*)(?:19|20)\d\d\)/g)||[];
  if(citas.length)av.push(`Hay citas bibliográficas dentro del plan: ${citas.slice(0,3).join(", ")}.`);
  return av;
}

function auditarPlan(txt,ctx){
  const av=[];
  const n=contarSemanas(txt);
  if(ctx.semanas&&n&&n<ctx.semanas) av.push(`Salieron ${n} de las ${ctx.semanas} semanas pedidas.`);
  av.push(...auditarSumas(txt));
  av.push(...auditarSumasFicha(parsearFicha(txt)));
  av.push(...auditarRecursos(txt,ctx));
  av.push(...auditarJergaDeProfe(txt));
  av.push(...auditarRelleno(txt));
  if(/^\s*(EC|AF|OJO)\s*\|\s*(paso|cuidado)\s*(\||$)/im.test(txt)) av.push("Las bases (entrada en calor, vuelta a la calma y cuidados) salieron sin completar: pedí el plan de nuevo o escribilas a mano en «Corregir texto».");
  if(ctx.medida==="rpe"||ctx.medida==="fc"){
    const n=(txt.match(/esfuerzo \d+ a \d+ de 10/g)||[]).length;
    if(n<Math.max(1,ctx.semanas||1))av.push("Se pidió contar el esfuerzo de 0 a 10 y el plan lo hace pocas veces: revisá que cada sesión lleve sus referencias.");
    if(ctx.medida==="fc"&&!/pulsaciones|pulso máximo/i.test(txt))av.push("Se pidieron pulsaciones y el plan no las nombra.");
  }
  if(/^principiante/i.test(ctx.nivel||"")){
    const j=txt.match(/\bFTP\b|\bTSS\b|\bVO2\s?m[áa]x\b|%\s*FC\s?m[áa]x|\bZ[1-5]\b|\bvatios\b|\bumbral\b/gi)||[];
    const u=[...new Set(j.map(x=>x.toUpperCase()))];
    if(u.length) av.push(`Nivel inicial, pero el plan usa: ${u.join(", ")}.`);
  }
  const gim=String(txt).split(/\r?\n/).filter(l=>!/^\s*OJO\s*\|/i.test(l)).join("\n").match(GIMNASIO);   // el renglón de cuidados puede decir que la fuerza va por otro plan
  if(gim)av.push(`El plan trae un ejercicio de gimnasio o de fuerza («${gim[0].toLowerCase()}»): este plan es solo la parte al aire libre. Sacalo o reemplazalo desde «Editar plan».`);
  if(/(como se indica|según lo detallado|bloques como descritos|series descritas|la progresión indicada|como se describi)/i.test(txt))
    av.push("Hay sesiones que se remiten a sí mismas en vez de describir el trabajo.");
  return av;
}

function panelRevision(avisos,corregidos,ajustes){
  ajustes=ajustes||[];
  if(!avisos.length&&!corregidos&&!ajustes.length) return "";
  const items=[];
  ajustes.forEach(a=>items.push(`<li>${a}</li>`));
  if(corregidos) items.push(`<li>Se tradujeron ${corregidos} término${corregidos>1?"s":""} en inglés.</li>`);
  avisos.forEach(a=>items.push(`<li>${a}</li>`));
  const hayAlerta=avisos.length>0;
  return `<div class="no-print" style="margin:0 0 14px;padding:10px 13px;border-radius:6px;font-size:12px;line-height:1.6;
    background:${hayAlerta?"rgba(230,126,34,.10)":"rgba(46,204,113,.10)"};
    border:1px solid ${hayAlerta?"rgba(230,126,34,.45)":"rgba(46,204,113,.45)"}">
    <strong style="letter-spacing:1px">${hayAlerta?"⚠️ REVISÁ ESTO ANTES DE ENTREGARLO":"✅ REVISIÓN AUTOMÁTICA"}</strong>
    <ul style="margin:7px 0 0 16px;padding:0">${items.join("")}</ul></div>`;
}

/* El membrete solo existía en la pantalla del atleta: imprimir desde el
   generador salía sin logo, sin nombre y sin fecha. */
function cabeceraImpresion(a,dep,obj){
  const src=_cab.logo;
  const hoy=new Date().toLocaleDateString("es-AR");
  return `<div class="print-hdr">
    ${src?`<img src="${esc(src)}" alt="" style="width:64px;height:41px;object-fit:contain;flex:none">`:""}
    <div style="margin-left:14px">
      ${_cab.texto?`<img src="${esc(_cab.texto)}" alt="THE MOVE CLUB" style="display:block;width:190px;height:22px;object-fit:contain;object-position:left;margin-bottom:5px">`:`<div style="font-family:'Bebas Neue',sans-serif;font-size:24px;letter-spacing:3px">THE MOVE CLUB</div>`}
      <div style="font-size:11px;color:#666;letter-spacing:2px">PLAN DE ENTRENAMIENTO</div>
    </div>
    <div style="margin-left:auto;text-align:right;font-size:12px">
      <div style="font-weight:700;font-size:16px">${esc(a?a.nombre:"")}</div>
      <div style="color:#666">${esc(dep||"")}${obj?" · "+esc(obj):""}</div>
      <div style="color:#666">${hoy} · Prof. ${esc(_cab.profe)}</div>
    </div>
  </div>`;
}

function generar(modo,P,H){return generarPlan(modo,P,H)}
/* Una consulta corta a la IA (por ejemplo, elegir un plan de la biblioteca): una sola llamada, sin armar planes. Devuelve el texto de la respuesta. */
async function consultarIA(H,mensajes,maxTok){
  _H=H;
  const res=await pedirAGroq("",mensajes,maxTok||700);
  if(!res.ok){const err=new Error(await groqErrorMsg(res));err.status=res.status;throw err;}
  const data=await res.json();
  const ch=(data.choices&&data.choices[0])||{};
  return (ch.message&&ch.message.content)||"";
}
const exportar={generar,consultarIA,aFicha,fichaFlexible,soloOutdoor,GIMNASIO,usarModelo,usarCabecera,elegirModelo,GROQ_MODEL_EXCLUDE,GROQ_MODEL_FALLBACK,parsearFicha,renderFicha,parsearTramos,htmlRecorridos,fichaATexto,recalcularFicha,mdToHtml,corregirAnglicismos,auditarPlan,panelRevision,cabeceraImpresion,
  contarSemanas,isFieldSport,FIELD_SPORTS,edad,wtotal,calcACWR,esc,bloqueNivel,groqErrorMsgDe:groqErrorMsg,leerLimites,
  _afinacion:{reiniciarCalibracion,calibracion:()=>_charsPorTok,planificarTramos,salidaParaTramo,salidaQueEntra,estTok,MARGEN_TPM,TOPE_SALIDA,GROQ_TPM}};
if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
else raiz.PulsoMotor = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
