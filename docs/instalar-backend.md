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
