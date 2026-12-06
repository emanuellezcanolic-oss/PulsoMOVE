# PulsoMOVE · qué aplicar de los marcos de UX (06/12/2026)

Revisado contra el código real (`web/app.js`, `heuristicas.js`, `heuristicas.css`, `orden.js`). Nada de esto está implementado todavía: es la lista para elegir.

## Lo que ya tiene (no repetir)
- Nielsen (05/12): barra «Actualizando…», hora del último dato, migas «Gestión › Horarios», buscador «Ir a…» (Ctrl+K), foco visible, botones de 44 px en táctil, aviso de error que dura 15 s.
- Motivación: meta del día, racha de días, felicitación al terminar (`app.js` ~457, ~596, ~621).
- Reversión: «Deshacer» en pedidos, plan, auditoría y calendario.
- Cola de envío sin conexión (`pendientesDeEnvio`) y guardado de lo último visto (`orden.js`, localStorage).
- 4 grupos de navegación (Mi día / Operación / Estadísticas / Gestión) y diseño oscuro.

## Huecos encontrados (hechos, no opinión)
1. **14 `confirm()` nativos** del navegador (borrar pedido, quitar vacaciones, cancelar evaluación, regalar mes, generar PIN, desactivar persona…). Feos, no dicen qué pasó después y no se pueden deshacer.
2. ~~No es instalable~~ (descartado: se usa desde la computadora).
3. **Coordinación ve ~25 pestañas** repartidas en 4 grupos; «Mis tareas» medía ~17 pantallas (informe del 27/11).
4. Formatos de DNI/plata poco tolerantes (hay que probarlo).
5. Mensajes de error genéricos («el servidor tardó demasiado») sin decir qué hacer.

---

## 1. Las 8 reglas de oro (Shneiderman)

| Regla | Estado | Propuesta |
|---|---|---|
| 1 Consistencia | Parcial: etiquetas con y sin emoji mezcladas («📋 Planilla» vs «Consultas») | Un solo criterio de íconos en pestañas; mismo verbo en botones (Guardar / Cancelar siempre iguales) |
| 2 Atajos para expertos | Hay Ctrl+K | Atajos de teclado en recepción (J/K entre tareas, E = hecha); «repetir último» en Consultas |
| 3 Feedback informativo | Bueno (aviso, barra) | Decir el resultado concreto: «Tarea pasada a Ara», no solo «Listo» |
| 4 Cierre de secuencias | Hay felicitación | Cierre también en Pase de turno y apertura: «Apertura completa, 8/8» |
| 5 Prevenir errores | `confirm()` en destructivas | Confirmar solo lo irreversible; lo demás se hace y se ofrece Deshacer |
| 6 Reversión fácil | Parcial | **Deshacer de 8 s** (toast) en lugar de los 14 `confirm()` |
| 7 Control del usuario | Bueno | No mover pantalla sola al refrescar datos (mantener scroll y lo que se está escribiendo) |
| 8 Menos memoria | Migas, Ir a… | Recordar última sede/filtro por persona; mostrar el dato de la tarea en la propia tarea (no pedir ir a otra pantalla) |

## 2. Principios de Tognazzini
- **Valores por defecto**: precargar sede, fecha y responsable según quién entró.
- **Proteger el trabajo**: guardar borradores de formularios largos (Precios, Pedidos) para que un cuelgue o llamada no los pierda.
- **Reducir latencia**: respuesta optimista (marcar hecha al toque, sincronizar atrás) + esqueletos de carga en vez de «Cargando…». Atiende lo ya medido: servidor lento.
- **Ley de Fitts**: acciones frecuentes grandes y cerca de donde ya está el mouse; el botón «Ranking» flotante que tapa botones (informe 27/11) se reubica.
- **Anticipación**: precargar la próxima tarea / el próximo día.
- **Navegación visible y estado**: ya hay migas; sumar contadores (ej. «Mis tareas · 5») en la pestaña.
- **Color**: nunca solo color (ya hay regla); revisar contraste del gris sobre fondo oscuro.

## 3. Principios de Norman
- **Signifiers**: lo que se toca debe verse tocable (tarjetas que se abren con flecha ▸; hoy algunas son solo texto).
- **Mapeo**: las acciones aparecen junto al dato (botón «Pasar a…» dentro de la tarjeta).
- **Restricciones**: fecha y horas con selector, no texto libre; deshabilitar lo imposible con el motivo visible.
- **Modelo conceptual**: nombrar igual en toda la app («tarea», «pedido», «plan») y evitar jerga interna (`liqpro`, «completarDia»).
- **Errores**: separar «me equivoqué de botón» (resbalón → deshacer) de «no entendí» (error de concepto → ayuda en contexto, una línea).

## 4. Leyes de psicología aplicadas

| Ley | Dónde pega en PulsoMOVE | Acción |
|---|---|---|
| **Hick** (más opciones, más tiempo) | ~25 pestañas de coordinación | Pantalla de inicio por rol con 3–5 accesos; el resto en «Más» |
| **Miller** (7±2) | «Mis tareas» de 17 pantallas | Agrupar por tipo, abrir solo el grupo actual (tarjetas plegables ya existen) |
| **Fitts** | Botones chicos en lista | Botón de acción principal siempre visible en la tarjeta |
| **Jakob** (esperan lo que ya conocen) | Tablas y buscadores | Comportarse como Excel/Sheets: orden por columna, filtro, Ctrl+F |
| **Doherty** (<400 ms) | Servidor lento | Respuesta optimista + indicador de progreso |
| **Zeigarnik** (lo inconcluso pesa) | Tareas pendientes | Contador «te quedan 3» siempre visible; retomar donde dejó |
| **Objetivo gradual** | Meta del día | Ya hay barra; mostrar «2 más para tu meta» |
| **Pico-final** | Final de turno | Resumen cálido al cerrar el Pase de turno |
| **Von Restorff** (lo distinto se nota) | Urgentes | Un solo color/ícono reservado para «vencida» y que nada más lo use |
| **Tesler** (la complejidad no desaparece) | Reglas de plan, liquidación | Esconderla en «ver cómo se calculó», no quitarla |
| **Postel** (tolerante al entrar) | DNI, teléfono, precios | Aceptar «12.345.678», espacios, coma/punto |
| **Pareto** | 20 % de pantallas = 80 % del uso | Medir con «Control» y poner arriba las 5 más usadas |
| **Efecto estético-usabilidad** | Diseño oscuro con fotos | Mantener; cuidar legibilidad sobre la foto |
| **Sobrecarga de elección** | Listas de precios (200 ítems) | Ya hay buscador y categorías; sumar «favoritos» y «más consultados» |

## 5. Heurísticas por rubro (se usa desde la COMPUTADORA, no el celular)
Se descartó todo lo de celular: app instalable, zona del pulgar, teclados móviles, barra inferior.

**Recepción (PC, con el socio delante)**
- Mouse + teclado: atajos y Tab ordenado; el buscador siempre a mano (ya está Ctrl+K).
- Interrupciones constantes: no perder lo escrito; volver a donde se estaba.
- Pantalla grande: tablas con columnas fijas, orden y filtro; aprovechar el ancho, no apilar en una sola columna angosta.
- Números clave (cupo, vencimiento) grandes para leer de lejos.

**Herramienta interna con plata (admin/liquidación)**
- Dinero: separador de miles, mes y signo siempre visibles; confirmar repitiendo el monto, no con «¿Seguro?».
- Auditoría visible: quién cambió qué y cuándo. Permisos dichos en pantalla («Solo ves lo tuyo»).

---

## Revisión de riesgo: ¿cada cambio puede romper el funcionamiento normal? (probado en la demo, 06/12)
Cada acción corre en el navegador con `?demo=1` (backend real, datos inventados).

| Propuesta | Riesgo para la app | Veredicto |
|---|---|---|
| Deshacer en lugar de `confirm()` | **Solo es seguro si la acción tiene vuelta atrás.** Probado: «Desactivar» → «Activar» funciona y vuelve al estado anterior. Pero «Nuevo PIN» (el viejo se pierde), «Regalar mes» y «Borrar pedido» (se pierde lo cargado) NO se pueden deshacer. | Hacerlo solo en las reversibles (desactivar, quitar vacaciones/cobertura, cancelar evaluación, pasar tarea). **Mantener el aviso** en PIN, regalar mes y borrar pedido. Y hacer la acción al instante y deshacer revirtiendo: nunca «esperar 8 s y recién guardar» (si cierran la pestaña se pierde). |
| Respuesta optimista | El servidor es una sola fila de turnos; si falla o tarda, la pantalla mostraría algo que no pasó | Solo con vuelta atrás visible si falla. Dejar para el final, junto con el trabajo de velocidad. |
| Contadores en pestañas | Piden datos de cada pestaña al abrir: más pedidos al servidor lento | Usar datos que ya se traen; no sumar llamadas. |
| Atajos de teclado | Pueden chocar con escribir en un campo | Que no actúen si el foco está en un input. |
| Inicio por rol con pocos accesos | Cambia dónde están las cosas: el equipo se pierde | Última etapa, solo con tu OK; mantener pestañas actuales. |
| Mensajes de resultado / errores claros | Solo texto | Sin riesgo. |
| Tolerar formato (DNI, plata) | Si se «limpia» mal puede cambiar un valor guardado | Probar con tests antes (hay 501). |

Descartado por ser celular: app instalable (además un service worker podría servir archivos viejos y chocar con el sistema `?v=` de cada publicación), teclados móviles, barra inferior.

## Orden sugerido (PC)
1. Deshacer en las acciones reversibles (conservando el aviso en las irreversibles).
2. Mensajes de resultado concretos y errores con qué hacer.
3. Tolerancia de formato en DNI y plata (con pruebas).
4. Contadores en pestañas y «te quedan N» (sin llamadas nuevas).
5. Atajos de teclado en recepción.
6. Respuesta rápida + esqueletos de carga (con el trabajo de velocidad).
7. Inicio por rol (mueve cosas de lugar; al final y con OK).

Antes de publicar cada etapa: pruebas, revisar nombres de clase repetidos (aprendido el 30/11) y, si afecta a profes, actualizar presentación y manual.
