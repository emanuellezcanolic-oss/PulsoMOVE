# Backend de PulsoMOVE: cómo se instala y se actualiza

El código de `apps-script/` se sube a Google con [clasp](https://github.com/google/clasp) desde la computadora del pipeline.

## Una sola vez (dueño de la cuenta)

1. Activar la API en <https://script.google.com/home/usersettings>.
2. `npx @google/clasp@3.4.1 login` y aceptar en el navegador.
3. `npx @google/clasp@3.4.1 create-script --type standalone --title PulsoMOVE --rootDir apps-script`
   (deja `.clasp.json`, que no se sube al repo; volver a poner `apps-script/appsscript.json` como está en el repo).
4. `npx @google/clasp@3.4.1 push --force` y `npx @google/clasp@3.4.1 create-deployment --description "PulsoMOVE v1"`.
5. Guardar la URL `https://script.google.com/macros/s/<id>/exec` en `%USERPROFILE%\.move\pulso_url.txt`.
6. En el editor de Apps Script, ejecutar `instalar` una vez y autorizar los permisos (crea la planilla privada).
7. Generar la clave de carga en `%USERPROFILE%\.move\pulso_clave.txt` (64 caracteres hex) y mandarla una sola vez
   con la acción `iniciar_clave`. Después la web ya no permite cambiarla.
   Ojo: hasta que se manda la clave, cualquiera que conozca la URL del script puede fijarla primero.
8. En el editor de Apps Script, ejecutar `revisarInstalacion` y mirar el registro: `ID_PLANILLA`, `SECRETO_TOKEN`, `PIMIENTA` y
   `CLAVE_CARGA` tienen que decir «puesta». Si dice AVISO, falta mandar la clave.

## Cada vez que cambia el código

```bash
npx @google/clasp@3.4.1 push --force
npx @google/clasp@3.4.1 update-deployment <id> --description "PulsoMOVE vN"
```

Así la URL no cambia.

## Frenos de entrada

Los intentos de entrar (`login` y `lectura_entrar`) escriben en la planilla y piden el turno global, así que una avalancha dejaba a todas las sedes esperando.
Ahora, antes de pedir turno, el servidor cuenta en su memoria: un DNI con 5 fallos seguidos responde `bloqueado` durante 15 minutos, y más de 120 intentos por minuto
responden `ocupado`. Un ingreso correcto borra los fallos de ese DNI, y si la memoria falla no se frena nada.

## Agenda en Google Calendar (Lago Puelo y Bariloche)

Cada turno que recepción reserva en la Agenda aparece solo en el calendario de Google del profe (Turnero Javi, Turnero Agus, Turnero Ema). Los profes lo miran desde su celular; no se reserva en Google. No se manda ningún mail ni se invita a nadie.

Cómo funciona: al reservar o cancelar, la app solo deja el turno como «pendiente» (`google_estado`). Una tarea programada, cada 5 minutos, hace las llamadas a Google fuera del turno global y anota el resultado. Si Google falla, reintenta hasta 5 veces; los profes sin calendario cargado quedan como `sin_calendario`.

Antes de subir (una sola vez):
1. Cada calendario tiene que estar compartido con la cuenta que publica PulsoMOVE, con permiso «Hacer cambios en los eventos».
2. Subir el código y volver a autorizar el script (pide permiso para Google Calendar y para programar tareas). Hasta autorizar, la web puede dejar de responder.
3. En el editor de Apps Script, ejecutar `instalar` (agrega a la hoja `agenda` las columnas `google_*`).
4. Ejecutar `probarCalendariosAgenda` y mirar el registro: cada profe tiene que decir «OK». No crea nada.
5. Ejecutar `instalarSincronizacionAgenda` (deja la tarea cada 5 minutos).

Los turnos reservados antes de activarlo no se copian a Google. Cambiar un calendario o sumar un profe: `AGENDA_CALENDARIOS` en `AgendaGoogle.js`.

Bariloche (desde 02/12/2026): se reserva igual desde la Agenda. Solo Sol tiene calendario (`Sol`, que `movebariloche@gmail.com` debe compartir con «Hacer cambios en eventos»); los turnos de Camila, Hugo y Estefanía quedan `sin_calendario` hasta que se agregue su calendario en `AGENDA_CALENDARIOS`.

El Bolsón (desde 02/12/2026): calendarios `Evaluaciones Belen`, `Evaluaciones Enzo`, `Sofi Bertinotti Evaluaciones` y el `Turnero Ema` sin descripción (el de Puelo lleva `LAGOPUELO`; en `AGENDA_CALENDARIOS` la descripción `'-'` significa «sin descripción»). Daniel El Khazen está mapeado a `Pacientes Nutri` pero solo recibe turnos cuando tenga rol `profe` y un horario en `profe_horarios`.

## Entrenamiento: atletas, planes y generador con IA (07/12/2026)

La pestaña **Entrenamiento** (`web/entrenamiento.js`, motor en `web/entrenamiento_motor.js`, servidor en `apps-script/Entrenamiento.js`) la ven profes,
kinesiólogos, coordinación y administración; recepción no. Todos ven a todos los atletas. Las fichas incluyen lesiones y cirugías (datos de salud).

**Está apagada en producción hasta que se encienda a propósito.** Mientras no se haga el paso 5, mergear no cambia nada de lo que ve la gente.
En la copia de prueba (`/prueba`) está siempre encendida, con atletas inventados y una IA de juguete.

Orden para ponerla en marcha (el 1, el 2 y el 4 los hace el dueño de la cuenta; el 3, administración):

1. `npx @google/clasp@3.4.1 push --force` (sube `Entrenamiento.js`; `.claspignore` es una lista de permitidos y ya lo incluye).
2. En el editor de Apps Script, ejecutar `revisarInstalacion` una vez y **aceptar el permiso nuevo** («conectarse a un servicio externo»): hace falta para llamar a Groq.
3. Cargar la clave de Groq: **desde la propia pantalla**, entrando como administración a Entrenamiento → «⚙️ IA del club» (pegar la clave, «Guardar» y «Probar conexión»).
   Es **una sola para todo el equipo**. Se guarda en las Propiedades del script (`GROQ_KEY`, con `GROQ_KEY_POR` y `GROQ_KEY_TS`) y **nunca vuelve a mostrarse**: el panel solo dice
   cómo termina, quién la cargó y cuándo. No pasa por ningún navegador de profe ni queda en el repositorio. Solo `admin` puede verla o cambiarla.
   (También se puede cargar a mano en el editor de Apps Script; `revisarInstalacion` dice si está «puesta».)
4. `npx @google/clasp@3.4.1 update-deployment <id> --description "PulsoMOVE vN"` (la URL no cambia). Las hojas `entr_atletas` y `entr_planes` se crean solas al primer uso.
5. Encender la pestaña: en `web/config.js`, agregar `window.PULSO_ENTRENAMIENTO = true;`, y publicar.

Para apagarla de nuevo, borrar esa línea. Para sacársela a una persona en particular, el panel Equipo → «Qué ve» (aparece como «Entrenamiento»).

Cosas a tener en cuenta:
- El plan gratuito de Groq da 8000 tokens por minuto **en total**: como la cuenta es una sola, si dos personas generan a la vez, la segunda espera (el mensaje lo dice).
- La IA no espera turno en el servidor (`entr_ia` es de lectura): una generación larga no deja a recepción esperando.
- Los planes se guardan como texto, nunca como HTML, y todo lo que se dibuja se escapa.
- Si en una PC compartida sale una persona y entra otra, la pantalla de Entrenamiento se reinicia: no queda abierta la ficha ni el plan de la anterior.

## Socios de MOVE en Entrenamiento (07/12/2026)

Para que «Traer de MOVE» arme la ficha sola, la PC sube a la hoja `socios_move` lo que MOVE sabe de cada socio. Es el mismo estilo que `pulso_socios_sede.py`:
un POST a la URL de la Apps Script con la clave de carga (`%USERPROFILE%\.move\pulso_clave.txt`), que **reemplaza la hoja entera**.

```json
{ "accion": "cargar_socios_move", "clave": "<clave de carga>",
  "filas": [ { "socio_id": "1001", "sede": "bolson", "nombre": "Nombre Apellido",
               "fnac": "1980-05-10", "sexo": "M", "peso": "78.5", "altura": "176",
               "objetivo": "texto libre", "nivel": "Intermedio", "lesiones": "texto libre",
               "email": "a@b.com", "extra": { "cualquier otro dato útil": "…" } } ] }
```

- Obligatorios: `socio_id`, `nombre` y `sede` (`bolson`, `bariloche` o `puelo`). Todo lo demás puede faltar o venir vacío.
- Una fila mal armada se descarta y se cuenta (la respuesta trae `filas` y `descartadas`); no frena a las demás. Hasta 5000 filas.
- `fnac` acepta `1985-03-14` o `14/03/1985`; `sexo`, M/F o masculino/femenino; `altura` en cm o en metros.
- **`nivel`:** mandalo **tal cual está en MOVE**, sin traducir. La app lo traduce al traer la ficha:
  `1` → Principiante, `2` → Intermedio, `3` → Avanzado (equivalencia definida por Emanuel el 08/12/2026), y también acepta los cinco nombres de la app
  (`Principiante`, `Intermedio`, `Avanzado`, `Competitivo`, `Élite`, sin importar tildes ni mayúsculas). La ficha avisa que el nivel se tradujo y el profe lo puede cambiar.
  Competitivo y Élite no tienen número en MOVE: los elige el profe a mano.
  Cualquier otro valor (`0`, `4`, `A`, `B`, `C`...) **no se traduce solo**: la ficha queda sin nivel y avisa, porque el nivel maneja todo el plan.
- `extra` guarda cualquier otro dato como JSON (hasta 3000 letras). Hoy no se usa en el plan; sirve para ver qué más trae MOVE.
- Esto lleva datos de salud (lesiones): la hoja es privada y solo la leen profes, kinesiólogos, coordinación y administración, por Entrenamiento.

## Entrenamiento: biblioteca de planes, plantillas del equipo y editor (08/12/2026)

La pestaña Entrenamiento suma la **Biblioteca** (planes modelo para correr, trail, bici, natación y caminata, con condiciones y lesiones por etapas),
«Armar plan» sin IA, el editor del plan en pantalla, el día a día, los días de pasos y la forma de contar el esfuerzo (habla, esfuerzo de 0 a 10 y pulsaciones).
Los archivos nuevos de la web son `web/entrenamiento_biblioteca.js`, `web/entrenamiento_condiciones.js`, `web/entrenamiento_plantillas.js` y
`web/planificacion_2022.js` (se cargan solos, solo cuando se abre la Biblioteca o se arma un plan; no pesan al entrar).

**Servidor primero, web después.** Sin el servidor nuevo todo anda, salvo la pestaña «Del equipo» de la Biblioteca y «Guardar como plantilla».

1. `npx @google/clasp@3.4.1 push --force` (sube `Entrenamiento.js`, `Api.js` y `Hojas.js`).
2. `npx @google/clasp@3.4.1 update-deployment <id> --description "PulsoMOVE vN"` (la URL no cambia).
3. Nada que configurar a mano: la hoja `entr_planes` suma sola tres columnas al final (`plantilla`, `plantilla_por`, `origen`) y `entr_atletas` una (`move_id`); los datos que ya hay no se tocan.

Acciones nuevas (todas con la sesión del equipo; recepción no entra): `entr_plantillas` (lista, sin el texto), `entr_plan_plantilla` (marcar o quitar una plantilla),
`entr_plantilla_usar` (copiar una plantilla a otro socio). `entr_plan_guardar` ahora también guarda con qué variables se armó un plan de la biblioteca
(solo valores conocidos), para poder decir cuánto se editó respecto del original.

### Agregado el 10/12/2026: elegir el plan según la necesidad, retorno a la cancha y solo la parte al aire libre

- La Biblioteca abre en **«Según la necesidad»**: el profe cuenta qué necesita el socio y una consulta corta a la IA (o, sin IA, un criterio por palabras) elige condición, etapa,
  deporte y qué sesión va cada día; el plan lo arma el algoritmo. La IA no escribe sesiones. Usa la misma ruta `entr_ia` de siempre (no hay acciones nuevas).
- Condiciones nuevas: lesión de menisco, distensión de isquiotibiales, esguince de tobillo y **retorno a la cancha** (fútbol, rugby), más el deporte «Fútbol / Rugby».
- `entr_plan_guardar` guarda además **qué sesión se eligió para cada día** (`preferidas`) dentro de la variable `bib`. Es el mismo paso del servidor de arriba (clasp push + update-deployment):
  sin él todo anda, pero un plan armado con sesiones elegidas se guarda sin ese dato y el «editado X%» se calcula contra el plan sin elegir.
- El generador con IA y el plan del club ya no escriben ejercicios de gimnasio ni de fuerza, y un plan de caminata no lleva trote salvo que se sume en «También hace».

### Agregado el 11/12/2026: plantillas por lesión, plan para la casa y memoria por socio

- Cada etapa de cada lesión trae plantillas ya armadas (todo caminando, todo en bici, alternadas, caminata variada, para la casa, trote o cancha) y cuatro formas de medir (habla, pasos, frecuencia cardíaca, podómetro). Nueva actividad «En casa».
- `entr_plan_guardar` acepta «En casa» en el día a día de un plan de la biblioteca: es el mismo paso del servidor de arriba (clasp push + update-deployment).
- Lo que el profe carga en el generador y en «Según la necesidad» queda guardado **por socio y por usuario, en el navegador** (nada se sube). «Guardar en la ficha» suma el texto al historial de lesiones del socio (eso sí lo ve todo el equipo, con las acciones de siempre).
