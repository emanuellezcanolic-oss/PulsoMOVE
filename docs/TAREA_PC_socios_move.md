# Tarea para la PC: subir los socios de MOVE a Entrenamiento

Esta tarea la hace la sesión de Claude que corre en la PC de Emanuel (la que ya sube datos a PulsoMOVE con `clasp` y los scripts `pulso_*.py`).
La dejó escrita la sesión «MOVE planificador» (en la nube), que no puede tocar la PC ni el Google de Emanuel.

**Reglas:** no tocar nada más que lo de abajo. No mostrar en el chat ni en logs nombres de socios ni datos de salud (lesiones, objetivos): solo cantidades y nombres de campos.

## Pasos, en orden

1. `git pull origin main`, `npm test` (tienen que pasar **556**) y subir el servidor: `npx @google/clasp@3.4.1 push --force`.
   Después `update-deployment` del **mismo** deployment (misma URL).
2. Verificar que el servidor tomó el código: mandar `{"accion":"cargar_socios_move","clave":"x","filas":[]}` a la URL de `web/config.js`.
   Tiene que responder error `clave`. Si responde `datos_invalidos`, el deploy no tomó: frenar y avisar a Emanuel.
3. Armar el proceso que sube los socios, **con la misma herramienta y el mismo lenguaje que ya usan los otros procesos que suben datos a PulsoMOVE en esta PC**
   (no hace falta que sea Python: puede ser `movecli`, PowerShell, Node o lo que ya esté en uso; mirar cómo sube hoy `socios_sede` y copiar ese estilo).
   Tiene que subir **todos** los socios de todas las sedes, con la clave de carga (`%USERPROFILE%\.move\pulso_clave.txt`), un POST a la URL de `web/config.js`.
   Cada fila tiene los campos de «Socios de MOVE en Entrenamiento» en `docs/instalar-backend.md`:
   obligatorios `socio_id`, `nombre` y `sede` (`bolson`, `bariloche` o `puelo`); opcionales `fnac`, `sexo`, `peso`, `altura`, `objetivo`,
   `nivel` (**tal cual está en MOVE**, no traducirlo), `lesiones`, `email` y `extra` (objeto con otros datos útiles de MOVE).
   Los datos salen de MOVE por la misma vía que ya se usa para `socios_sede`; `movecli` ya está instalado y actualizado en esta PC.
4. Correrlo una vez. Informar **solo**: cuántas filas subió, cuántas se descartaron y qué valores **distintos** de `nivel` aparecen
   (por ejemplo A, B, C o Principiante...), sin nombres de socios. Después programarlo una vez por día, como los otros.
5. Avisar a Emanuel: que escriba **«ya cargó los datos»** en el chat «MOVE planificador», para que se publique la pantalla.
