# PulsoMOVE: por qué anda lento (informe de Dexterneutor, 03/12/2026)

Qué se hizo: solo lectura de código (apps-script y web), análisis de la copia local de todas las hojas (respaldo.json, 21.983 filas) y de los logs de la PC. No se tocó el servidor ni se corrió ninguna acción pesada. Los tiempos en segundos de las mejoras son **estimaciones** (no hay forma de medir Google desde acá sin tocar producción): se confirman midiendo antes y después con el registro `servidor`.

## Resumen en una frase

El servidor atiende **un pedido de escritura a la vez** (un solo turno global) y cada escritura lee y reescribe hojas enteras. Con ~15 personas con la app abierta, solo el pedido `uso` (cada 5 minutos por persona) ocupa el turno casi todo el tiempo; el resto hace cola. Lo que se ve como «marcar tarda 20 s» y «El servidor tardó demasiado» es sobre todo **cola esperando el turno**, no que cada cosa sea tan lenta.

## Causas, de mayor a menor impacto

### 1. La hoja `uso` tiene 7.035 filas y solo hacen falta 132 (impacto muy alto, riesgo bajo)
- Evidencia: hay 132 combinaciones persona+día distintas, pero 7.035 filas (6.903 repetidas). Hay 99 combinaciones con filas duplicadas; la última duplicada es del 30/11 23:41. Es el resto de una versión vieja que guardaba una fila cada 5 minutos; el código actual (`registrarUso`, Api.js) ya guarda una sola fila por persona y día, pero **no limpia lo anterior** (solo borra lo de más de 40 días y recién desde `cargar_tareas`, que casi no pasa).
- Comprobado con el respaldo: juntando las filas repetidas quedan 132 filas y **exactamente los mismos 41.735 minutos registrados** (no se pierde ningún dato).
- Por qué pega tanto: cada `uso` (acción que toma el turno) lee las 7.035 filas (42.210 celdas) y **reescribe todas** (otras 42.210) para cambiar una sola fila. Con ~15 personas mandando cada 5 minutos son ~3 pedidos por minuto, de 15 a 20 s cada uno: el turno queda ocupado entre 45 y 60 s de cada minuto (75 a 100 %). Es la causa principal de los 15-22 s en `marcar`, `uso` y `agenda_avisos`: mayormente están **esperando turno**.
- Además la hoja `uso` la lee `rendimiento` (admin) y `sede`: se aliviana también el panel.
- Arreglo A (puntual): una función de mantenimiento que junta las filas repetidas por persona+día (unión de minutos) y reescribe `uso` una vez. Lo corro yo con tu OK, una sola vez, en un momento de poca gente. Mejora estimada: cada `uso` pasa de ~15-20 s a ~1-2 s; el turno baja de ~90 % a ~10 % de ocupación.
- Arreglo B (de fondo): que `registrarUso` actualice **solo la fila de esa persona y ese día** (o agregue una) en vez de reescribir la hoja. Archivos: `Hojas.js` (nueva operación `actualizarFila` en `repoHojas`) y `Api.js` (`registrarUso`). Así no vuelve a pasar aunque haya más gente. Riesgo bajo (queda un respaldo: si el repo de pruebas no tiene `actualizarFila`, usa `escribir`).
- Arreglo C (barato, ya): que `registrarUso` no tome el turno cuando solo pregunta si se registra (`preguntarRegistro` manda `uso` con listas vacías al entrar; hoy igual hace cola).

### 2. `marcar` lee 134.000 celdas y reescribe las 4.911 tareas por cambiar una (impacto alto, riesgo bajo-medio)
- Evidencia (Api.js `marcar`): lee `tareas` (88.398 celdas) y `registro` (45.420), agrega a `registro` y después `repo.escribir('tareas', tareas)`: 88.398 celdas escritas con formato de texto, para cambiar el estado de una sola fila. Idéntico patrón en `reasignar`, `contacto_extra` (agregar), `completar_dia`, `profe_*` (Profes.js 721 y 2278) y `cargar_tareas`.
- Arreglo: la misma operación `actualizarFila` de `repoHojas` (escribe solo el rango de esa fila; el índice sale de la posición del objeto en lo leído, y como todo ocurre dentro del turno no puede haber cambiado). Aplicar primero a `marcar` (la acción más frecuente y la que más duele a recepción) y a `uso`. Mejora estimada: `marcar` de ~15-20 s a ~3-4 s. Riesgo: se corrompe una fila si el índice no coincide; se cubre con prueba (`node --test`) y verificando que la fila escrita tenga el mismo `id`.

### 3. Pedidos de solo lectura que igual hacen cola (impacto alto, riesgo muy bajo)
- `agenda_avisos` **no está en `SOLO_LECTURA`** (Api.js línea 1705) aunque solo lee (Agenda.js `agendaAvisos` no escribe nada). La web la llama en cada carga de «Hoy» y «Planes» de **todas** las personas (`cargarTurnosAviso`, app.js ~744): por eso aparece con 15 s en el registro. Arreglo: agregar `'agenda_avisos'` a `SOLO_LECTURA`. Una línea, mejora inmediata (deja de esperar turno).
- `espera_hoy` (recepción, en cada carga de Hoy) también toma turno: llama `leBarrer`, que puede escribir ofertas vencidas. Revisar si se puede separar la lectura de la limpieza (la limpieza en la PC o en una sola llamada al día). Es un segundo paso, requiere mirar ListaEspera.js con calma.
- Efecto colateral: `ESPERAS_OCUPADO = [3000, 8000]` en web/api.js: cuando el servidor contesta «ocupado» la web **reintenta dos veces**, así que cada demora genera más pedidos justo cuando está saturado.

### 4. Cada pedido lee hojas enteras (impacto medio, riesgo bajo si se hace por partes)
Celdas que lee cada acción frecuente (filas × columnas del respaldo de hoy):
| Acción | Celdas leídas | Escribe |
|---|---|---|
| `mis_tareas` | ~162.000 (tareas, registro, reservas_qr) | nada |
| `mi_dia` | ~145.000 (tareas, registro, actividad, cierres, ventas_largas...) | nada |
| `rendimiento` (admin) | ~192.000 (incluye `uso` 42.000) | nada |
| `fichajes_ver` (cada minuto por pestaña) | ~34.000 (incluye reservas_qr 28.000) | nada |
| `usuarios_resumen` (PC) | ~89.000 | nada |
| `marcar` | ~134.000 | tareas 88.000 |
| `uso` | 42.000 | 42.000 |
Cada llamada además abre la planilla de nuevo (`openById`). Fichajes y reservas ya están acotados (35 días; 376 y 1.552 filas, no crecen más). Total del libro hoy: ~278.000 celdas solo en las hojas del respaldo, más las de profes (planilla de socios 1.763 × 31, etc.).
- Arreglo (segundo paso, cuando lo anterior esté): cache corto (`CacheService`, 20-60 s) para los pedidos de solo lectura más repetidos (`fichajes_ver`, `chat_novedad`), invalidado con una marca de versión cuando alguien escribe. Mejora estimada: baja a la mitad los pedidos que llegan a la hoja. Riesgo medio (consistencia); no hacerlo antes de los puntos 1 a 3.

### 5. Crecimiento sin límite o con límite que todavía no actúa (impacto medio a largo plazo)
- `tareas`: 4.911 filas (3.043 hechas, 1.334 cerradas, 534 pendientes). `DIAS_GUARDAR_TAREAS = 60` (Logica.js 350) **todavía no borra nada**: la tarea más vieja es del 03/11 (30 días). Entran unas 156 por día: sin cambios llega a ~9.000 filas a fines de diciembre y se estabiliza cerca de ~9.500 a 10.000 (ya con 60 días). Hoy hay 2.975 hechas/cerradas de hace más de 7 días y 2.032 de hace más de 14.
- Qué usa la app de esas filas: «Hoy» (pendientes y hechas de hoy), rachas (40 días) y los números del mes de Rendimiento (solo el mes que se mira). Las hechas/cerradas viejas solo se usan para ver meses anteriores.
- Propuesta: dejar 35 días calientes y pasar lo anterior a una hoja `tareas_archivo` que no lee ninguna pantalla (se mira solo para rendimiento de meses anteriores, o se congela el número del mes al cerrar). Con 35 días la hoja `tareas` quedaría en ~5.500 y estable, en vez de ~10.000. **Lo decide Emanuel** (ver abajo), porque cambia qué se puede ver de meses viejos.
- `registro`: 3.028 filas, sin límite, +138 por día (~50.000 por año). Lo lee casi todo (`mis_tareas`, `mi_dia`, `rendimiento`, `marcar`: la revisión de duplicados lee todo). Propuesta: guardar 120 días y archivar el resto. El historial por socio muestra las últimas marcas (HISTORIAL_MAXIMO), no necesita más.
- `uso`: con el arreglo A queda en ~5 filas por día (13 personas) y el límite de 40 días alcanza.
- `proximas` (2.393) y `reservas_qr` / `fichajes`: ya acotadas (próximos 7 días y 35 días). No tocar.
- `agenda` (610 filas × 27 columnas) crece despacio (turnos futuros hasta mayo 2027); sin problema por ahora.

### 6. Carga de la web y de la PC (impacto medio; multiplica por la cantidad de personas)
Web (app.js), por cada pestaña abierta y visible:
- `chat_novedad` cada 20 s (`revisarMensajes`, 60 s si la pestaña está oculta): ~180 pedidos por hora por persona.
- `fichajes_ver` cada 60 s (más una vez en cada carga de pantalla): ~85 por hora.
- Refresco de pantalla (`CADA_AUTO` = 5 min, `refrescarSola` cada 60 s) **más** otro `setInterval` de 5 min (línea 5224) que recarga sin mirar a qué hora fue la última carga: quedan dos relojes que hacen lo mismo. «Hoy» dispara en cada carga `mis_tareas`, `mi_dia`, `agenda_avisos`, `pedidos_mios`, `fichajes_ver` y, para recepción, `espera_hoy` (+ `completar_dia` una vez por día): 6 a 7 pedidos. «Rendimiento» dispara `rendimiento` + `cierres_ver` (admin: ~192.000 celdas).
- `uso` cada 5 minutos (toma turno).
- Total: unos 350 pedidos por hora por pestaña. Con 15 pestañas son ~5.000 por hora, y unos ~450 por hora toman turno (`uso`, `agenda_avisos`, `espera_hoy`, `marcar`, etc.). **Sí, varias personas multiplican la carga**, y con el turno ocupado cada demora dispara reintentos (punto 3).
- Arreglos baratos en la web: sacar el `setInterval` duplicado de la línea 5224 (queda solo `refrescarSola`); `chat_novedad` cada 60 s visible (30 s si hay un chat abierto) en lugar de 20 s; `fichajes_ver` cada 2 minutos y solo para quien lo ve (recepción en turno y profes); no volver a llamarlo en cada `cargarVista`. Mejora estimada: baja ~60 % de los pedidos de fondo. Riesgo bajo: el mensaje nuevo tarda hasta 1 minuto en aparecer (hoy 20 s); hablar con Emanuel si importa.
PC (tareas programadas):
- `fichajes` cada 5 min: `cargar_fichajes` toma turno, lee fichajes y reservas_qr (34.000 celdas) y reescribe solo si hay cambios. Hoy desde las 18:10 hay varios `TimeoutError` en su log (el servidor no contesta a tiempo): es **síntoma**, no causa.
- `planilla rápida` cada 30 min: hoy subió la planilla de socios (1.763 filas × 31 = ~55.000 celdas, reemplazada entera) **10 veces** (una por pago nuevo) más las comisiones, todo con turno. Propuesta: juntar y subir como mucho una vez por hora, o solo la fila cambiada. Un error SSL a las 16:37 coincide con la saturación.
- `confirmar profesor` cada 30 min: `usuarios_resumen` (89.000 celdas) y `bajar_registro` (45.000). Liviano comparado con lo demás.
- `sincronizarAgendaGoogle` (cada 5 min, Hojas.js): lee `agenda` (16.470 celdas) fuera del turno y solo toma turno si hay turnos pendientes de mandar a Google. Es **barato**: unos 1 a 2 s por corrida, ~7 min de ejecución por día. No es una causa. Mejora mínima posible: pasarlo a cada 10 minutos.

## Arreglos propuestos, en orden de aplicación

| # | Qué | Archivo / función | Mejora estimada | Riesgo | Quién |
|---|---|---|---|---|---|
| 1 | Juntar filas repetidas de `uso` (una vez): 7.035 → 132 filas, mismos minutos | función de mantenimiento nueva (Api.js o Hojas.js), la corro yo | Turno de ~90 % a ~10 % ocupado; `uso`, `marcar` y `agenda_avisos` bajan de 15-20 s a pocos segundos | Bajo (no se pierde ningún minuto; se hace con copia previa) | Dexterneutor, con OK |
| 2 | `'agenda_avisos'` a `SOLO_LECTURA` | Api.js línea 1705 | `agenda_avisos` deja de esperar turno (15 s a ~2-3 s) | Muy bajo | Dexterneutor, con OK |
| 3 | `repoHojas.actualizarFila`; usarlo en `registrarUso` y `marcar` | Hojas.js, Api.js, pruebas | `marcar` de ~15-20 s a ~3-4 s; `uso` de ~15 s a ~1 s para siempre | Bajo-medio (con pruebas) | Dexterneutor, con OK |
| 4 | `preguntarRegistro` (uso vacío) sin tomar turno | Api.js | Saca ~un pedido con turno por cada ingreso | Bajo | Dexterneutor |
| 5 | Menos pedidos de fondo en la web: sacar reloj duplicado, `chat_novedad` 60 s, `fichajes_ver` 2 min | app.js | ~60 % menos pedidos de fondo | Bajo | Dexterneutor; Emanuel decide los 60 s |
| 6 | Planilla rápida: subir como mucho 1 vez por hora; `espera_hoy` sin escribir | pulso_planilla_rapida.py, ListaEspera.js | Menos turnos largos durante el día | Medio (tocar ListaEspera.js) | Dexterneutor |
| 7 | Poda: `tareas` 35 días calientes + archivo; `registro` 120 días + archivo | Logica.js (`DIAS_GUARDAR_TAREAS`), Api.js, hoja nueva `tareas_archivo` | Hojas ~45 % más chicas, lecturas más rápidas y estables | Medio (cambia qué se ve de meses viejos) | Emanuel decide |
| 8 | Cache corto de lecturas repetidas | Hojas.js / Api.js | A la mitad los pedidos que llegan a la hoja | Medio | Más adelante |

Los puntos 1 a 4 se pueden aplicar sin cambiar nada de lo que ve la gente. Orden recomendado: 2 (una línea) → 1 (mantenimiento de `uso`) → 3 y 4 (con pruebas) → medir en `servidor_ver` → 5 → 6 → 7.

## Qué decide Emanuel
1. OK para correr **una vez** el mantenimiento de `uso` (junta filas repetidas; no pierde minutos; un rato con la copia de seguridad hecha). Mejor a la noche o un fin de semana.
2. OK para publicar los arreglos 2, 3 y 4 (después de pasar las pruebas) y medir al día siguiente.
3. Cuánta historia de tareas quiere ver en Rendimiento de meses anteriores (propuesta: 35 días calientes y el resto en archivo; o dejarlo como está hasta enero y decidir con la hoja en ~9.000 filas).
4. Si le sirve que el aviso de mensaje nuevo tarde hasta 1 minuto en lugar de 20 s (para bajar los pedidos de fondo).
5. Si hay que dejar de reintentar solo cuando el servidor contesta «ocupado» (hoy reintenta dos veces a los 3 y 8 s).

## Qué no se pudo comprobar
- Los tiempos reales en Google de leer/escribir cada hoja (no se midió: requiere tocar el servidor). Las mejoras en segundos son estimaciones; hay que confirmarlas con `servidor_ver` antes y después.
- Los 4 de 11 pedidos livianos que se cuelgan más de 40 s: puede ser el mismo turno saturado o el tope de ejecuciones simultáneas de Apps Script (30 por usuario); con la mejora de `uso` se ve si desaparecen.
- La hoja `servidor` y las hojas de profes (profe_tareas, profe_planilla, profe_reeval) no vienen en el respaldo; se analizaron solo por el código y los logs.

## Medición de la tarde (03/12, 19:50 a 19:58 hora Argentina, Velociraptor)
Solo lectura, un pedido a la vez, sin reintentos, tope de 60 s por pedido, sin correr `respaldo`. 9 pedidos en total (8 de la tanda + 1 servidor_ver extra para leer la hoja).
| Pedido | Segundos | Resultado |
|---|---|---|
| servidor_ver | 2,7 | ok |
| bajar_registro (desde hoy) | 63 | colgado (sin respuesta en 60 s) |
| servidor_ver | 63 | colgado |
| reservas_bajar | 3,9 | ok |
| servidor_ver | 60 | colgado |
| usuarios_resumen | 3,9 | ok |
| bajar_registro | 60 | colgado |
| servidor_ver | 62 | colgado |
| servidor_ver (extra, luego) | 3,2 | ok |
- Se colgaron 5 de 9 (la base del 03/12 era 3 a 5 de 8: **no mejoró**, queda igual). Los que contestaron tardaron 2,7 a 3,9 s (mediana ~3,5 s). No hay tiempos intermedios: o responde en ~3 s o no responde en 60 s.
- Dato raro: `servidor_ver` es de solo lectura (no toma turno) y se colgó 3 de 5 veces, mientras `usuarios_resumen` (89.000 celdas, toma turno) y `reservas_bajar` contestaron en 4 s. O sea, **el turno global no parece ser lo que cuelga estos pedidos**; apunta al tope de ejecuciones simultáneas de Apps Script/Google (cada pedido colgado puede seguir corriendo del lado de Google y ocupar lugar) o a algo en la lectura de las hojas `servidor`/`registro` (no probado). Ojo: mis pedidos colgados no dejaron fila en `servidor`, o sea que no llegaron a ejecutarse (o siguen sin terminar).
- Hoja `servidor` (últimas 50 filas, 02/12 20:15 a 03/12 16:51 hora Argentina): 49 `lento`/`ocupado`. Cuenta de `marcar` lentos (15 a 22 s, hasta 30 s el 02/12): sigue apareciendo el 03/12 todo el día (11:24, 11:37, 12:25, 14:33, 14:51, 16:01 y ráfagas 16:11 a 16:54 UTC-3 equivale a 13:11 a 13:54...), y `uso` lento hasta las 16:51. Dos `ocupado` (02/12 y 03/12 16:02 y 19:51 UTC). Pedidos de >190 s: `fichajes_ver` 210 s (02/12), `chat_novedad` 193 s (03/12 11:45 ART). Desde las 19:51 UTC (16:51 ART) hasta las 22:56 UTC no hay filas nuevas (poca gente a la tarde-noche, o ya aplicó una mejora; no se puede separar con 50 filas).
- No se puede comparar antes/después con la hoja `servidor` porque `servidor_ver` devuelve solo las últimas 50 filas y no se sabe a qué hora se publicó cada cambio. Para medir bien hace falta que Emanuel/quien publica anote hora de cada publicación.
- Qué falta: (1) saber si `marcar` y `uso` lentos del 03/12 son anteriores a publicar `actualizar` por fila (si son posteriores, la mejora no alcanzó); (2) ver qué cuelga las lecturas sin turno: probar `servidor_ver` y `bajar_registro` varias veces de a una en horario de poca gente, y mirar en el panel de Apps Script (Ejecuciones) cuántas hay en curso; (3) poda de `tareas`/`registro` (punto 7), cache (punto 8) y `espera_hoy` sin escribir (punto 6) siguen pendientes.

## Revisión 14/12/2026 (antes de publicar: etiqueta clases/libre, vacaciones en profes, colores del calendario)
- `mis_tareas` lee una hoja más (`socio_servicio`, 2 columnas, solo socios de clases o libres). Es de solo lectura, no toma turno. Costo extra chico, no medido en Google.
- `cargar_socio_servicio`: una escritura por día desde la PC (al final de `pulso.ps1`). Sin poda necesaria: se reemplaza entera.
- Vacaciones del profe: escribía `profe_tareas` entera; queda con `actualizar` (una fila). 709 pruebas OK. Sin medición de tiempo en producción.
- Web: sin pedidos nuevos ni más frecuentes.
