"""Copia la app de verdad a /prueba (modo práctica permanente, un toque por usuario, sin DNI ni PIN).
Uso: python -X utf8 docs/sincronizar_prueba.py   (desde la carpeta PulsoMOVE). Después: git add prueba; commit; push."""
import os, shutil
raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(raiz)
shutil.rmtree('prueba', ignore_errors=True)
os.makedirs('prueba')
for d in ('web', 'apps-script'):
    shutil.copytree(d, os.path.join('prueba', d), ignore=shutil.ignore_patterns('.clasp.json'))
shutil.copy('docs/prueba_rol.js', 'prueba/web/rol.js')
shutil.copy('docs/prueba_rol.css', 'prueba/web/rol.css')
s = open('index.html', encoding='utf-8').read()
a = "if (new URLSearchParams(location.search).has('demo')) {"
assert a in s
s = s.replace(a, "if (true) {   // PRUEBA: siempre en modo práctica, con datos inventados")
s = s.replace('<title>PulsoMOVE</title>', '<title>PulsoMOVE · PRUEBA</title>')
s = s.replace('  <link rel="stylesheet" href="web/heuristicas.css', '  <link rel="stylesheet" href="web/rol.css">\n  <link rel="stylesheet" href="web/heuristicas.css')
s = s.replace('  <script src="web/heuristicas.js', '  <script src="web/rol.js"></script>\n  <script src="web/heuristicas.js')
# cada copia lleva una versión nueva: así el navegador no usa archivos viejos guardados (por eso «se veía igual»)
import re, time
s = re.sub(r'\?v=\d{8}[a-z0-9]*', '?v=' + time.strftime('%Y%m%d%H%M%S'), s)
open('prueba/index.html', 'w', encoding='utf-8').write(s)
open('prueba/LEEME.md', 'w', encoding='utf-8').write("""# Copia de prueba
PulsoMOVE en modo práctica permanente: datos inventados, un toque por usuario, no toca la planilla real ni al equipo.
Sirve para probar cambios antes de publicarlos. Se genera con docs/sincronizar_prueba.py y se borra al publicar o descartar.
""")
print('prueba lista')
