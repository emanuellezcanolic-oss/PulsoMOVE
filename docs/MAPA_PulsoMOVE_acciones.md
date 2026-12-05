# Mapa de PulsoMOVE: todas las acciones y qué modifica qué (05/12/2026)

Sacado del código real (web, servidor y tareas de la PC). Hay 184 acciones en el servidor, 4 grupos de pestañas y 12 tareas programadas en la PC.
Cada punto dice: **qué se hace**, **quién lo hace** y **qué cambia** (entre paréntesis, la hoja del Excel donde queda).

---

## 0. Cómo está armado (las 3 patas)

1. **La PC de Emanuel** baja datos de MOVE todos los días y los sube al servidor. Es lo que *llena* PulsoMOVE.
2. **El servidor** (Google Apps Script + una planilla de Google con 70 hojas). Guarda todo y calcula lo que se ve.
3. **La web** (las pestañas). Es donde la gente marca, anota y mira.

La regla de oro del sistema: **MOVE manda** (planes, socios, reservas, pagos) y **PulsoMOVE manda** en lo que la gente hace (tareas hechas, avisos, pedidos, chat, horarios cargados a mano).

## 1. Quién entra y qué ve

| Rol | Qué ve |
|---|---|
| Recepción | Mi día (Mis tareas, Mi mes, Consultas, Pase de turno, Lista de espera, Reservas, Mis ingresos, Planilla de su sede), Calendario, Chat |
| Profe / kinesiólogo | Mis planes, Mi mes, Planilla de sus socios, Mi liquidación, Calendario, Chat |
| Coordinador | Todo lo de recepción y profes de **todas las sedes**, sin plata; más Control, Pedidos, Mejoras. Edita solo su sede |
| Admin (Emanuel) | Todo, con plata; más Resumen semanal y Equipo |
| Solo lectura | Una versión de consulta para coordinación, sin dinero (se entra con otro acceso) |

Los grupos de arriba (solo coordinación y admin): **Mi día · Recepción · Profes · Gestión**.

---

## 2. Pestaña por pestaña

### GRUPO MI DÍA / RECEPCIÓN

**Mis tareas (hoy)** — recepción
- Ver la lista del día (contactos a socios: renovar, vencidos, ausentes, nuevos, etc.).
- Marcar una tarea (hecha, no atiende, no contesta, rechaza…), anotar situación, llamar por teléfono, adelantar tareas, completar el día, contacto extra (un socio no listado).
- Cambia: las tareas (estado), el registro de marcas (quién y cuándo), los beneficios y el stock si la tarea los usa. Alimenta Mi mes, Rendimiento, Ranking, Liquidación y el Resumen semanal.

**Mi mes** — recepción: cuántas hizo, a tiempo, extras. Solo lee (tareas, registro).

**Consultas** — recepción y coordinación: socios con una consulta abierta, estado, próximo paso y fecha. Cambia: estado de consulta (y la tarea asociada).

**Pase de turno** — quien termina deja un pase (pendientes, esperando, novedades); quien entra lo marca leído. Cambia: pases.

**Lista de espera** — recepción de su sede, coordinación todas: anotar personas, prioridad, ofrecer un cupo, resolver la oferta, dar un beneficio, ver métricas, configurar. Cambia: lista de espera, historial, ofertas, beneficios de espera, configuración. La PC la carga y la importa desde la planilla vieja.

**Reservas (mapa de calor)** — solo lee ocupación y próximas clases (lo carga la PC). Responde "¿a qué hora hay menos gente?".

**Mis ingresos / Liquidación (recepción)** — cada recepcionista ve la suya; admin ve todas. Cambia (admin): liquidación, coberturas (quién cubrió a quién), horas, configuración. Lee: rendimiento, ventas, QR de entrada y salida, ausencias.

**Sede / Rendimiento** — coordinación: tablero de la sede (tareas, ventas, garantías, beneficios, stock, uso de la app). Solo lee, más objetivos (se guardan por persona) y garantías/beneficios (crear y decidir).

### GRUPO PROFES

**Mis planes (profe)** — la agenda del profe: planes a renovar, vencidos, revisión del plan, reevaluaciones, auditoría, tareas con socios.
- Marcar listo, "otra situación", deshacer, "no es mío" (pasa a otro profe), adelantar, plan extra, posponer o quitar reevaluación, responder la revisión del plan, pedir reevaluación a otro profesional.
- Cambia: tareas del profe y sus días trabajados (`profe_dias`, que alimenta comisión y panel de control), y a veces crea una tarea para recepción.

**Mi mes / Tareas del mes** — tareas mensuales del profe (las define coordinación). Cambia: tareas del mes y las hechas.

**Planilla** — la lista de socios de cada profe con estado, vencimiento y condición. El profe ve los suyos; recepción los de su sede; **coordinación y admin los de todas las sedes**. Editar un dato guarda una edición aparte que "pisa" lo automático hasta una fecha. Avisos de condición (vacaciones, derivado, etc.) se responden desde Mi día.

**Resumen / Planes y llegadas** — coordinación: tablero por profe (vencidos, vigentes, planes armados por día con almanaque, cuánto cambió cada plan, cuántas veces vino el socio). Solo lee lo que carga la PC.

**Horarios y sábados** — coordinación: horarios de cada profe, rotación de sábados, feriados, ausencias (vacaciones y licencias con reemplazo). Cambia: horarios, sábados (se generan solos 4 meses), feriados, rotación, ausencias.

**Liquidación de profes / Comisiones y tareas / Tareas del mes** — comisión por renovaciones (viene de MOVE), movimientos, sesiones de kinesiología, reclamos. Admin ve plata; coordinación no.

### GRUPO GESTIÓN

**Control** — quién hizo qué y cuándo usó la app. Lee el registro y el uso.

**Resumen semanal** (admin) — cierres de turno, coberturas, ventas, tareas.

**Equipo** (admin) — altas, PIN, activar/desactivar, permisos, "solo lectura".

**Calendario** — todos: quién está, quién falta, quién cubre. Lee ausencias, horarios, sábados, feriados, coberturas. También hay una **Agenda** (reevaluaciones y evaluaciones con turnos, bloqueos y franjas) que puede sincronizarse con Google Calendar.

**Pedidos** — coordinación manda pedidos o listas con cierre (ej. limpieza) a recepción y profes; ellos marcan hecho o suman ítems.

**Mejoras** — cualquiera propone una mejora de la app; coordinación/admin las resuelve.

**Chat** — mensajes entre el equipo (conversaciones, grupos, sin leer).

**Cierre de turno** — al terminar el turno recepción responde ánimo, hechas, pendientes y un comentario; se junta en el Resumen semanal y se manda por Telegram.

---

## 3. Lo que hace la PC (alimenta todo)

| Tarea | Cuándo | Qué carga |
|---|---|---|
| PulsoMOVE diario | Lunes a viernes 6:00 | Baja MOVE y **rearma las tareas de recepción**; después el módulo profes (ver abajo), liquidación de profes, estado del gym, ocupación, próximas clases, QR de liquidación, respaldo y cierres por Telegram |
| PulsoMOVE domingo | Domingo 18:00 | Deja cargado el lunes |
| Fichajes | cada 5 min | Fichaje en vivo por QR (entrada/salida de recepción y profes) |
| Reservas / próximas | cada 3 h | Próximos 8 días con quién reservó |
| Ventas | cada hora | Ventas y planes largos |
| Planilla rápida | cada hora | Refresca la planilla de socios |
| Reporte lunes / viernes | 6:45 / 7:15 | Reportes por Telegram |
| Asignador de tareas | periódica | Corrige a quién está asignada cada tarea |
| Cobertura recepción | sábado / domingo | Aplica y devuelve la cobertura del sábado |

**Dentro del diario, el módulo profes** hace, en este orden: planes a renovar y reevaluaciones → detecta planes renovados editando rutinas → revisión del plan contra el anterior → auditoría de planes → tablero de coordinación → planilla de socios → comisiones → controla que el vencimiento coincida en todos lados (Venceplaneitor).

Además, agentes de Claude programados: chequeo diario 1:00 (Dexterneitor), auditor del manual (sábados 10:00), control de la carga (lunes 7:15), revisión de carga de tareas (viernes 18:00), respuesta a Teo en Basecamp (9 y 17 h).

---

## 4. Quién modifica a quién (las cadenas importantes)

1. **MOVE → PC → tareas de recepción → Mis tareas → Rendimiento / Ranking / Mi mes / Liquidación / Resumen semanal.** Todo lo que recepción marca vuelve a esas pestañas.
2. **MOVE (rutinas del socio) → PC → planes a renovar del profe → Mis planes → días trabajados → comisión y Panel de control.**
3. **Rutinas editadas en MOVE → "planes detectados" → tarea del profe marcada hecha sola → Planes y llegadas.** La fecha cuenta el día de trabajo (antes de las 6:00 vale el día anterior). Solo cuenta si cambió 30 % o más.
4. **Vencimiento del plan** (una sola verdad: MOVE) → Planilla, agenda del profe, tablero y avisos. Venceplaneitor controla que coincidan.
5. **Editar la Planilla** → guarda una edición que manda sobre lo automático → puede crear o cerrar una tarea.
6. **Marcar "No es mío" / "Otra situación"** → mueve la tarea a otra persona y puede crear una tarea para recepción.
7. **Avisos (condición del socio, de dueño de una tarea)** → responder cambia la planilla y crea tareas de profe/recepción.
8. **Horarios de profes + ausencias + sábados + feriados + coberturas** → Calendario, Agenda (reevaluaciones), Liquidación de recepción y de profes.
9. **Fichajes QR** → Liquidación (horas reales) y Reservas del día.
10. **Lista de espera → beneficios y ofertas**; las ofertas se cruzan con las próximas clases y la ocupación.
11. **Pedidos de coordinación** → aparecen en Mi día de recepción/profes → quedan en el Resumen semanal.
12. **Chat, Mejoras, Pase de turno**: independientes; no modifican otras cosas.

## 5. Dónde está el despelote (mi lectura)

- **Tres "Planilla"** con el mismo nombre en lugares distintos (Mi día, Profes y el servidor).
- **Cuatro liquidaciones**: recepción (Mis ingresos/Liquidación), profes (Liquidación de profes), "Comisiones y tareas" y "Tareas del mes". Se llaman distinto según el rol pero son pocas ideas.
- **Mi mes / Mis planes: el mes / Tareas del mes** son lo mismo (cuántas hice) en tres pestañas.
- **Agenda, Calendario, Horarios y sábados** son una sola cosa (quién está y cuándo) repartida en tres.
- **Resumen** (Profes), **Resumen semanal** (Gestión), **Planes y llegadas** y **Control** muestran partes del mismo tablero.
- **Mi día mezcla dos mundos** (tareas de recepción y de profe) según rol.
- **Reglas del plan repartidas**: la regla de "cuándo cuenta un plan" vive en 4 lugares (detección, tablero, planilla, tareas). Por eso hubo que corregir fechas y porcentajes en cada uno.
- **El nombre del profe y el de la sede se resuelven en varios lugares** (por eso hubo tareas con la persona equivocada).

### Cómo reordenaría (propuesta, sin tocar nada todavía)

1. **Inicio por rol**: una sola pantalla "Hoy" (qué tengo que hacer) y una "Mi mes" (cómo voy) para todos.
2. **Socios**: una sola ficha (planilla + consultas + pendientes + lista de espera) en vez de cuatro lugares.
3. **Gente y tiempo**: unir Calendario, Agenda y Horarios y sábados en "Equipo y horarios".
4. **Plata**: una sola pestaña "Liquidaciones" con filtros por tipo.
5. **Tableros de coordinación**: un solo "Tablero" con secciones (Sede, Profes, Rendimiento, Control).
6. **Comunicación**: Chat, Pedidos, Mejoras y Pase de turno juntos.
7. **Una sola regla de plan** en un solo lugar del código, usada por todos.

---

## 6. Etapa 1 hecha (05/12/2026, sin publicar todavía)

Pestañas nuevas (coordinación y admin; recepción y profes siguen con todo en Mi día):

- **🙋 Mi día**: Mis tareas / Mis planes, Mi mes, Planilla, Calendario, Chat (acceso rápido).
- **🛎️ Operación**: Consultas, Pase de turno, Lista de espera, Reservas.
- **📊 Estadísticas** (solo mirar): Sede, Rendimiento, Resumen de profes, Planes y llegadas, Control, Resumen semanal, Liquidación sin montos.
- **⚙️ Gestión** (todo lo que se edita): Horarios y sábados (ausencias, vacaciones), Tareas del mes, Pedidos, Mejoras, Liquidaciones, Equipo.

Otros cambios: «¿Cómo siguen?» sale de la Planilla cuando la persona ya lo tiene en Mi día; la Planilla de coordinación abre en su sede (con «Todas» a un toque) y al volver a ella se ve al instante.

Falta (etapa 2): ver meses anteriores (Mi mes, liquidaciones, rendimiento); filtro por sede en Gestión; Estadísticas separadas por recepción / profes.

### Gestión dividida (05/12/2026)
«Horarios y sábados» pasó a tres pantallas: **Horarios**, **Sábados y feriados** y **Vacaciones y reemplazos**. El agente **Coberturaneitor** vigila que una ausencia con reemplazo quede igual en calendario, agenda, tareas y liquidación (al que cubre se le suman las horas). Ya existía el cálculo para profes («Reemplazaste a X»); hueco conocido: la ausencia de una recepcionista no genera sola su cobertura en la liquidación de recepción.
