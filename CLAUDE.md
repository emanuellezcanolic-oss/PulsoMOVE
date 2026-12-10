# PulsoMOVE: reglas de la pestaña Entrenamiento

- **Alcance: solo la parte al aire libre** (caminar, trotar, pedalear, nadar y, en deportes de cancha, carrera con aceleraciones y cambios de dirección).
  **Nunca ejercicios de gimnasio ni de fuerza** (sentadillas, estocadas, peso muerto, press, zona media, pliometría, circuitos de fuerza), ni livianos ni con el peso del cuerpo.
  Los socios ya entrenan fuerza en el gimnasio con otro plan. Vale para la IA, la biblioteca y el plan del club. En `web/entrenamiento_motor.js`: `REGLA_ALCANCE` (en positivo) y
  `soloOutdoor()` / `GIMNASIO`, que reemplaza en código cualquier sesión de gimnasio que escriba el modelo.
- **La actividad principal manda.** Caminata / trekking no lleva trote ni carrera (se varía por tiempo, ritmo, pendiente, pasos y días con meta de pasos); solo se trota si el profe lo suma
  en «También hace» o en un segundo deporte. Igual para bici y natación.
- El plan del socio no lleva jerga de profe ni citas: la evidencia va solo en el panel «Para el profe».
- No se commitean claves. La de Groq vive en el servidor.
- Antes de publicar en `main` (la app real), confirmar con Emanuel. La copia de práctica es `prueba/`.
