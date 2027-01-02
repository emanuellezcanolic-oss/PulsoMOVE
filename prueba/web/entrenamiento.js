// PulsoMOVE · Entrenamiento: atletas, planes y generador de planes con IA (Emanuel, 07/12/2026).
// Es EntrenadorMOVE traído adentro. La ven profes, kinesiólogos, coordinación y administración; recepción no.
// app.js lo crea con lo que necesita y le pasa las acciones "ent-…" y los formularios "ent-…". El motor del generador (prompt,
// armado por tramos, formato ficha, revisión) está en entrenamiento_motor.js; el servidor, en apps-script/Entrenamiento.js.
// Todo lo que se dibuja desde datos pasa por esc(): las fichas y los planes los comparte todo el equipo.
(function (raiz) {
  const DEP_RES = ['Running', 'Trail Running', 'Ciclismo de Ruta', 'Ciclismo MTB', 'Natación', 'Triatlón', 'Duatlón', 'Remo', 'Esquí de Fondo', 'Spinning / Indoor', 'Caminata / Trekking'];
  const DEP_CAMPO = ['Fútbol', 'Rugby', 'Hockey', 'Basketball', 'Tenis', 'Voley', 'Pádel', 'Atletismo de Campo', 'Deportes de Combate', 'Handball', 'Squash', 'Golf', 'Béisbol / Sóftbol', 'Patín', 'Gimnasia', 'Escalada', 'Surf / SUP', 'Kayak', 'Snowboard'];
  const NIVELES = ['Principiante', 'Intermedio', 'Avanzado', 'Competitivo', 'Élite'];
  const OBJ = [
    ['Deportes de campo', ['Pretemporada — Base física', 'En temporada — Mantenimiento y rendimiento', 'Período competitivo — Pico de forma', 'Postemporada — Recuperación activa', 'Mejorar potencia y explosividad', 'Mejorar velocidad y aceleración (sprint)', 'Prevención de lesiones']],
    ['Salud', ['Bajar de peso', 'Mejorar la composición corporal', 'Mejorar salud cardiovascular', 'Iniciarse en el deporte', 'Recuperación y rehabilitación']],
    ['Competencia', ['5K', '10K', 'Media Maratón (21K)', 'Maratón (42K)', 'Trail corto (hasta 25K)', 'Trail medio (25-50K)', 'Ultra Trail (+50K)', 'Triatlón Sprint', 'Triatlón Olímpico', 'Ironman', 'Ciclismo en ruta', 'MTB XCO', 'Mejorar marca personal']],
  ];
  const OTRAS = ['Caminata', 'Bici', 'Trote suave', 'Natación'];
  // Lo que resuelve la biblioteca sin IA, y cómo se traduce lo que se elige en la pantalla a sus categorías
  const DEP_BIB = ['Running', 'Trail Running', 'Ciclismo de Ruta', 'Ciclismo MTB', 'Natación', 'Caminata / Trekking'];
  const ACT_DE_DEP = { 'Caminata / Trekking': 'caminata', 'Ciclismo de Ruta': 'bici', 'Ciclismo MTB': 'bici', 'Running': 'trote', 'Trail Running': 'trote' };
  const ACT_DE_OTRA = { 'Caminata': 'caminata', 'Bici': 'bici', 'Trote suave': 'trote' };
  const FASE_DE_OBJETIVO = { salud: 'base', base: 'base', rendimiento: 'construccion', competencia: 'construccion' };
  const MEDICION = ['Por km y ritmo (min/km)', 'Por tiempo y FC', 'Combinación km + tiempo + FC', 'Potencia y TSS (ciclismo)', 'Metros y tiempos (natación)'];
  const FONDO = ['Sábado', 'Domingo', 'Viernes', 'Jueves'];
  const TEMPORADA = [['pretemporada', 'Pretemporada (8-12 sem antes)'], ['preparacion', 'Período preparatorio general'], ['temporada', 'En temporada (competencias semanales)'], ['postemporada', 'Postemporada / Transición']];
  // El orden importa: el motor arma el prompt con las casillas en este orden, igual que EntrenadorMOVE
  const LUGARES = ['Parque o aire libre', 'Calle o vereda', 'Pista de atletismo', 'Senderos o montaña', 'Gimnasio', 'Casa (poco espacio)', 'Cancha o club', 'Pileta'];
  const MATERIAL = ['Sin material', 'Bandas elásticas', 'Mancuernas o pesas', 'Soga', 'Conos o marcas', 'Pelota', 'Compañeros para entrenar', 'Reloj con pulso'];
  const TESTS = ['VAM 2000m', 'Cooper 12min', 'FTP 20min (ciclismo)', 'VO2max estimado', 'FC reposo', 'FC máxima', 'Umbral anaeróbico', 'Tiempo en 5K', 'Tiempo en 10K', 'Tiempo en 21K', 'Tiempo en 42K', 'Otro'];
  const DOLOR = [['1-3', 'Leve: seguir con modificaciones'], ['4-6', 'Moderado: bajar la carga bastante'], ['7-10', 'Severo: descanso activo y derivar']];
  const DIAS_SEM = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
  const NOMBRE_DIA = { lun: 'Lun', mar: 'Mar', mie: 'Mié', jue: 'Jue', vie: 'Vie', sab: 'Sáb', dom: 'Dom' };

  // Estilos del plan: se usan en pantalla (con los colores de PulsoMOVE) y en la hoja que se imprime (con los mismos colores fijos)
  const CSS_FICHA = `
.ent-ficha{font-size:13px;line-height:1.5}
.ent-ficha .fbases{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
.ent-ficha .fbx{min-width:0;border:1px solid var(--linea);background:var(--suave);border-radius:6px;padding:9px 12px}
.ent-ficha .fbx h4{margin:0 0 5px;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--verde-texto)}
.ent-ficha .fbx.ojo{border-color:var(--rojo);background:var(--rojo-claro)}
.ent-ficha .fbx.ojo h4{color:var(--rojo)}
.ent-ficha .fbx ol{margin:0;padding-left:17px}
.ent-ficha .fbx li{margin-bottom:2px;break-inside:avoid}
/* horizontal: entrada en calor y vuelta a la calma lado a lado, y «tener en cuenta» a lo ancho, en dos columnas */
.ent-ficha .fbx.ojo{grid-column:1/-1}
.ent-ficha .fbx.ojo ol{columns:2;column-gap:28px}
@media (max-width:620px){.ent-ficha .fbases{grid-template-columns:1fr}.ent-ficha .fbx.ojo ol{columns:1}}
.ent-ficha .ftab{width:100%;border-collapse:collapse;margin:0}
.ent-ficha .fwk td{background:var(--verde-texto);color:#fff;font-weight:700;letter-spacing:1.5px;font-size:13px;padding:5px 11px;border-radius:3px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ent-ficha .fwk span{float:right;font-weight:400;font-size:11px;opacity:.9;letter-spacing:.5px}
.ent-ficha .ftab th{width:62px;text-align:left;vertical-align:top;padding:6px 7px 6px 2px;font-size:13px;border-bottom:1px solid var(--linea);font-weight:600}
.ent-ficha .ftab th i{display:block;font-style:normal;font-weight:400;font-size:11px;color:var(--verde-texto)}
.ent-ficha .fdia{padding:0;border-bottom:1px solid var(--linea);vertical-align:top}
.ent-ficha .fl{display:flex;align-items:stretch;line-height:20px}
.ent-ficha .fl:first-child>span{padding-top:6px}
.ent-ficha .fl:last-child>span{padding-bottom:6px}
.ent-ficha .fet{flex:none;width:118px;padding-right:9px;font-size:11px;color:var(--gris);text-align:right}
.ent-ficha .fco{flex:1;min-width:0;padding-left:10px;border-left:2px solid var(--linea)}
.ent-ficha .fnota{color:var(--gris);font-style:italic}
.ent-ficha .fnom{display:inline-block;color:var(--verde-texto);letter-spacing:1px;text-transform:uppercase;font-size:11px;margin-bottom:2px}
.ent-ficha .falt{color:var(--gris);font-size:12px}
.ent-ficha .ftab tr{page-break-inside:avoid}
.ent-ficha .frecs{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px;padding:4px 0 6px}
.ent-ficha .frecs figure{margin:0;padding:5px 7px;background:#fff;color:#1e1e1b;border:1px solid #d9d6d3;border-radius:6px;break-inside:avoid}
.ent-ficha .frecs figcaption{font-weight:700;font-size:12px;line-height:1.35}
.ent-ficha .frecs figcaption i{display:block;font-style:normal;font-weight:400;font-size:11px;color:#555}
.ent-ficha .frecs svg{display:block;width:100%;height:auto}
.ent-ficha .frecs p{margin:0;font-size:11px;color:#555}
.ent-ficha .fley{display:flex;flex-wrap:wrap;gap:10px;padding-bottom:7px;font-size:11px;color:var(--gris)}
.ent-ficha .fley:empty,.ent-ficha .frecs:empty{display:none}
.ent-ficha .fley svg{vertical-align:middle;margin-right:4px;background:#fff;border-radius:2px}
@media (max-width:520px){.ent-ficha .fet{width:84px;text-align:left}.ent-ficha .ftab th{width:44px}}
`;

  const CSS = CSS_FICHA + `
.ent h2{font:700 16px var(--display);margin:22px 0 8px}
.ent-aclara{color:var(--gris);font-size:12.5px;margin:4px 0 0}
.ent-barra{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0}
.ent-buscar{flex:1;min-width:180px;padding:10px 12px;border:1.5px solid var(--linea);border-radius:var(--radio);background:var(--hoja)}
.ent-lista{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));margin-top:6px}
.ent-card{display:block;width:100%;text-align:left;background:var(--hoja);border:1px solid var(--linea);border-radius:var(--radio);padding:12px 14px;box-shadow:var(--sombra)}
.ent-card b{display:block;font:700 15px/1.2 var(--display);margin-bottom:3px}
.ent-meta{color:var(--gris);font-size:12.5px}
.ent-pie{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}
.ent-pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600;background:var(--suave);color:var(--tinta)}
.ent-pill.n-prin{background:var(--verde-claro);color:var(--verde-texto)}
.ent-pill.n-inte{background:#dbe7f3;color:#244a73}
.ent-pill.n-alto{background:var(--naranja-claro);color:#7a5209}
.ent-pill.ok{background:var(--verde-claro);color:var(--verde-texto)}
.ent-pill.medio{background:var(--naranja-claro);color:#7a5209}
.ent-pill.mal{background:var(--rojo-claro);color:var(--rojo)}
.ent-profe{background:var(--suave);border:1px solid var(--linea);border-radius:var(--radio);padding:8px 12px;margin:8px 0;font-size:12.5px}
.ent-profe summary{cursor:pointer;font-weight:600}
.ent-profe ul{margin:4px 0 8px 18px;padding:0}
.ent-ed-sem{background:var(--hoja);border:1px solid var(--linea);border-radius:var(--radio);padding:8px 12px;margin:8px 0}
.ent-ed-sem>summary{cursor:pointer;padding:4px 0}
.ent-ed-dia{border:1px solid var(--linea);border-radius:var(--radio);padding:10px;margin:10px 0;background:var(--suave)}
.ent-ed-fila{display:flex;gap:6px;align-items:flex-start;margin:5px 0}
.ent-ed-fila span{width:118px;flex:none;font-size:12px;color:var(--gris);padding-top:9px}
.ent-ed-in{padding:8px 10px;border:1.5px solid var(--linea);border-radius:8px;background:var(--hoja);font:inherit;min-width:0;width:100%}
.ent-ed-fila .ent-ed-min{flex:none;width:66px;text-align:center}
.ent-ed-dia .campo{margin:5px 0}
@media (max-width:520px){.ent-ed-fila{flex-wrap:wrap}.ent-ed-fila span{width:100%}}
.ent-caja{background:var(--hoja);border:1px solid var(--linea);border-radius:var(--radio);padding:14px;margin:12px 0}
.ent-aviso{background:var(--naranja-claro);color:#7a5209;border-radius:8px;padding:8px 11px;font-size:13px;margin:8px 0}
.ent-alerta{background:var(--rojo-claro);color:var(--rojo);border-radius:8px;padding:8px 11px;font-size:13.5px;margin:8px 0}
.ent-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
.ent-grid .campo{display:grid;gap:4px;font-size:13px;font-weight:600}
.ent-grid .campo input:not([type=checkbox]),.ent-grid .campo select,.ent-grid .campo textarea{width:100%;padding:9px 11px;border:1.5px solid var(--linea);border-radius:8px;background:var(--hoja);font-weight:400}
.ent-grid .campo.ancho{grid-column:1/-1}
.ent-checks{display:flex;flex-wrap:wrap;gap:2px 14px}
.ent-checks input{width:auto;flex:none;margin:0}
.ent-checks label{display:inline-flex;gap:6px;align-items:center;font-size:13.5px;padding:4px 0}
.ent-fila{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ent-plan{border:1px solid var(--linea);border-radius:var(--radio);background:var(--hoja);padding:14px;margin:10px 0}
.ent-plan-item{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--suave)}
.ent-prog{border:1.5px dashed var(--verde);border-radius:var(--radio);padding:16px;margin:12px 0;background:var(--verde-claro);color:var(--verde-texto);font-weight:600}
.ent-prog small{display:block;font-weight:400;margin-top:4px}
.ent-met{width:100%;border-collapse:collapse;font-size:13px}
.ent-met th,.ent-met td{padding:5px 6px;border-bottom:1px solid var(--suave);text-align:right}
.ent-met th:first-child,.ent-met td:first-child{text-align:left}
.ent-met-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(72px,1fr));gap:6px;margin-top:10px}
.ent-met-form input{width:100%;padding:7px 8px;border:1.5px solid var(--linea);border-radius:8px;background:var(--hoja)}
.ent-svg{width:100%;height:90px;display:block;margin:6px 0}
.ent-x{background:none;border:0;color:var(--gris);font-size:15px;padding:2px 6px}
.ent-tramo{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;align-items:end;border:1px solid var(--linea);border-radius:var(--radio);padding:8px;margin:8px 0;background:var(--suave)}
.ent-tramo .campo{display:grid;gap:3px;font-size:12px;font-weight:600}
.ent-tramo input,.ent-tramo select{width:100%;padding:8px 9px;border:1.5px solid var(--linea);border-radius:8px;background:var(--hoja);font:inherit;font-weight:400;min-width:0}
.ent-arm-dibujo{max-width:420px}
.ent-arm-dibujo .frecs{grid-template-columns:1fr}
`;

  const CSS_IMPRESION = `
:root{--verde:#798254;--verde-texto:#5a6240;--linea:#e4e4e4;--gris:#777;--hoja:#fff;--suave:#f7faf6;--tinta:#000;--rojo:#a93226;--rojo-claro:#fdf4f3}
@page{margin:0}
.hoja-imp{width:100%;border-collapse:collapse}
.hoja-imp>thead>tr>td,.hoja-imp>tfoot>tr>td{height:12mm;padding:0}
.hoja-imp>tbody>tr>td{padding:0 13mm;vertical-align:top}
.ent-ficha .fwk{break-after:avoid;page-break-after:avoid}
body{font:9pt/1.38 'Helvetica Neue',Arial,sans-serif;color:#000;margin:0}
.print-hdr{display:flex;align-items:center;border-bottom:2px solid #5a6240;padding-bottom:10px;margin-bottom:14px}
h2,h3{font-size:11pt;margin:12px 0 4px}
p{margin:4px 0}
` + CSS_FICHA;

  function crear(c) {
    const esc = c.esc;
    const M = raiz.PulsoMotor;
    const cliente = c.cliente;
    const archivo = ruta => { try { return new URL(ruta, raiz.document.baseURI).href; } catch (e) { return ''; } };
    const LOGO = archivo('web/logo-isotipo.svg'), LOGO_TEXTO = archivo('web/logo-texto.svg');
    const nombre = () => (cliente.sesion() || {}).nombre || '';
    const esCoord = () => c.tiene('admin') || c.tiene('coordinador');

    const S = {
      listo: false, v: 'lista', id: null, buscar: '', editar: null, planes: {}, plan: null, editarTexto: false, lesionAbierta: false, modeloListo: false,
      form: formVacio(), gen: { estado: 'libre' },
      hechos: { dosis: 'B', semanas: '8', plantillas: null }, move: { socios: [], total: null, actualizado: '', q: '' }, avisoImport: null,   // socios de MOVE: lo que se buscó y los avisos de la última ficha traída
      bib: bibVacio(), edicion: null,   // edicion: el plan que se está editando en pantalla
      clave: null, claveMsg: null,   // la clave de la IA: solo administración ve el estado, y la clave en sí nunca vuelve del servidor
    };

    // La pantalla de biblioteca: qué se mira, con qué filtros y qué plan modelo está abierto
    function bibVacio() { return { fuente: 'necesidad', plant: { semanas: '8', medicion: 'habla' }, nec: { texto: null, dias: '', semanas: '', sel: null, estado: 'libre', msg: '' }, f: { deporte: '', nivel: '', fase: '', objetivo: '', desnivel: '', dias: '', semanas: '', condicion: '', etapa: '1' }, sel: null, seed: 0, campo: { deporte: '', nivel: '', foco: '', dias: '3', semanas: '4' }, campoSel: null, propio: false, arm: armVacio() }; }
    // «Armar a mi manera»: el plan que el profe va armando (borr = el recorrido que está dibujando; edit = cuál del día está corrigiendo)
    function armVacio() { return { nombre: '', deporte: 'Fútbol', dias: '2', semanas: '4', sube: 'si', dia: 0, borr: null, edit: null, ver: false, sesiones: [0, 1, 2].map(() => ({ nombre: '', recs: [], extra: '', extraMin: '15' })) }; }


    // ---------- Lo que el profe ya cargó, por socio ----------
    // El generador y «Según la necesidad» se vaciaban cada vez que se volvía a entrar. Ahora lo cargado queda guardado POR SOCIO, en este navegador y por usuario
    // (no sale de la PC): al elegir de nuevo al socio vuelve el deporte, los saltos, las notas, la lesión, los días… tal como estaban.
    // Lo que tiene que valer para todo el equipo (la lesión, las cirugías) va a la ficha: «Guardar en la ficha» en «Según la necesidad».
    const MEMORIA = 'pulso_ent_memoria_v1';
    const claveMemoria = () => { const s0 = cliente.sesion() || {}; return MEMORIA + ':' + (s0.dni || s0.nombre || ''); };
    function leerMemoria() {
      try { const m = JSON.parse(raiz.localStorage.getItem(claveMemoria()) || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch (e) { return {}; }
    }
    function recordar() {
      try {
        const f = JSON.parse(JSON.stringify(S.form)); delete f.atletaId;
        const n = S.bib.nec, m = leerMemoria();
        m[S.form.atletaId || '_'] = { t: Date.now(), f: f, nec: { texto: n.texto, dias: n.dias, semanas: n.semanas } };
        const ids = Object.keys(m);
        if (ids.length > 80) ids.sort((a, b) => (m[a].t || 0) - (m[b].t || 0)).slice(0, ids.length - 80).forEach(k => { delete m[k]; });   // se guardan los 80 socios más recientes
        raiz.localStorage.setItem(claveMemoria(), JSON.stringify(m));
      } catch (e) { /* sin almacenamiento (ventana privada, sitio bloqueado): anda igual, solo que no recuerda */ }
    }
    let relojMemoria = null;
    const recordarPronto = () => { clearTimeout(relojMemoria); relojMemoria = setTimeout(recordar, 250); };
    // Vuelve a poner lo guardado de ese socio. Solo se aceptan valores del mismo tipo que los de un formulario vacío (lo viejo o roto se ignora).
    function restaurar(id) {
      const g = id ? leerMemoria()[id] : null;
      if (!g || !g.f || typeof g.f !== 'object') return false;
      const base = formVacio();
      Object.keys(base).forEach(k => {
        const v = g.f[k];
        if (k === 'atletaId' || v === undefined || v === null || Array.isArray(v) !== Array.isArray(base[k]) || typeof v !== typeof base[k]) return;
        S.form[k] = Array.isArray(v) ? v.map(x => String(x)).slice(0, 12) : v;
      });
      if (DEP_RES.concat(DEP_CAMPO).indexOf(S.form.dep) < 0) S.form.dep = base.dep;
      if (g.nec && typeof g.nec === 'object') S.bib.nec = { texto: g.nec.texto == null ? null : String(g.nec.texto).slice(0, 500), dias: String(g.nec.dias || ''), semanas: String(g.nec.semanas || ''), sel: null, estado: 'libre', msg: '' };
      return true;
    }

    function formVacio() {
      return { atletaId: '', dep: 'Running', dep2: '', otras: [], pasos: '', agenda: [], pasosCam: '', medida: '', fcMax: '', fase: '', desnivel: '', intensidad: '', nivelBib: '', condicion: '', etapa: '1', version: '0', obj: '', dias: '4', sem: '12', mon: MEDICION[0], fondoDia: 'Sábado', fechaEvento: '', notas: '', posicion: '', temporada: 'pretemporada',
        lugares: ['Parque o aire libre'], material: ['Sin material'], lesionDetalle: '', lesionNivel: '1-3' };
    }

    // Todo lo que está en pantalla es de la persona que entró. Si en la misma PC entra otra, no puede ver la ficha ni el plan que dejó abierto
    // la anterior: se vuelve a empezar de cero. Se compara con el token de la sesión, que cambia en cada ingreso.
    let dueno;
    function reiniciar() {
      Object.assign(S, { listo: false, v: 'lista', id: null, buscar: '', editar: null, atletas: [], planes: {}, plan: null, editarTexto: false, lesionAbierta: false,
        form: formVacio(), gen: { estado: 'libre' }, bib: bibVacio(), edicion: null, clave: null, claveMsg: null, hechos: { dosis: 'B', semanas: '8', plantillas: null }, move: { socios: [], total: null, actualizado: '', q: '' }, avisoImport: null });
      M.usarCabecera('', '');
    }
    function verificarDueno() {
      const t = (cliente.sesion() || {}).token || '';
      if (dueno !== undefined && dueno !== t) reiniciar();
      dueno = t;
      return t;
    }

    // Los estilos se agregan una sola vez, con prefijo propio: no tocan nada de lo que ya existe
    if (raiz.document && !raiz.document.getElementById('ent-estilos')) {
      const st = raiz.document.createElement('style');
      st.id = 'ent-estilos';
      st.textContent = CSS;
      raiz.document.head.appendChild(st);
    }

    const atl = id => S.atletas.find(a => a.id === id);
    const canon = (lista, marcadas) => lista.filter(x => (marcadas || []).indexOf(x) >= 0);
    const num = v => String(Math.round(Number(v) * 10) / 10).replace('.', ',');

    // ---------- Datos ----------

    async function cargar() {
      verificarDueno();
      const r = await cliente.llamar('entr_atletas', {});
      if (c.tiene('admin')) { try { S.clave = await cliente.llamar('entr_clave_estado', {}); } catch (e) { S.clave = null; } }
      S.atletas = r.atletas;
      S.listo = true;
      if (S.id && !atl(S.id)) { S.id = null; if (S.v === 'ficha' || S.v === 'editar') S.v = 'lista'; }
    }

    async function cargarPlanes(id) {
      const r = await cliente.llamar('entr_planes', { atleta_id: id });
      S.planes[id] = r.planes;
    }

    // Guarda solo lo que cambió. Si otra persona tocó la ficha mientras tanto, el servidor avisa y se recarga en vez de pisarla.
    async function guardarAtleta(datos) {
      const a = atl(S.id);
      try {
        const r = await cliente.llamar('entr_atleta_guardar', { atleta: Object.assign({ id: a.id }, datos), base: a.actualizado });
        const i = S.atletas.findIndex(x => x.id === a.id);
        S.atletas[i] = r.atleta;
        return r.atleta;
      } catch (e) {
        if (e.codigo === 'entr_conflicto') { await cargar(); c.recargar(); }
        throw e;
      }
    }

    // ---------- Pantallas ----------

    function nivelClase(n) { return /^principiante/i.test(n) ? 'n-prin' : /^intermedio/i.test(n) ? 'n-inte' : 'n-alto'; }

    function acwrPill(a) {
      const v = M.calcACWR(a);
      if (!v) return '';
      const cls = v < 0.8 ? 'medio' : v <= 1.3 ? 'ok' : v <= 1.5 ? 'medio' : 'mal';
      return `<span class="ent-pill ${cls}" title="Carga de esta semana comparada con la de las últimas cuatro">Carga ${v.toFixed(2).replace('.', ',')}</span>`;
    }

    function tarjetas() {
      const q = S.buscar.trim().toLowerCase();
      const xs = S.atletas.filter(a => !q || (a.nombre + ' ' + a.dep).toLowerCase().indexOf(q) >= 0);
      if (!xs.length) return `<p class="ent-aclara">${S.atletas.length ? 'No hay nadie con ese nombre.' : 'Todavía no hay atletas cargados. Tocá «Nuevo atleta» para empezar.'}</p>`;
      return xs.map(a => `<button class="ent-card" data-accion="ent-abrir" data-id="${esc(a.id)}"><b>${esc(a.nombre)}</b>
        <span class="ent-meta">${esc(a.dep || 'Sin deporte')}${a.fnac ? ' · ' + M.edad(a.fnac) + ' años' : ''}</span>
        <span class="ent-pie">${a.nivel ? `<span class="ent-pill ${nivelClase(a.nivel)}">${esc(a.nivel)}</span>` : ''}<span class="ent-pill">${a.n_planes} ${a.n_planes === 1 ? 'plan' : 'planes'}</span>${acwrPill(a)}</span></button>`).join('');
    }

    function vistaLista() {
      return `<h1 class="titulo">Entrenamiento <span>·</span> atletas</h1>
        <p class="ent-aclara">Fichas y planes de todos los socios del club. Las fichas incluyen datos de salud: son de uso interno del equipo.</p>
        <div class="ent-barra"><input class="ent-buscar" data-ent="buscar" type="search" placeholder="Buscar por nombre o deporte" value="${esc(S.buscar)}" aria-label="Buscar atleta">
          <button class="boton verde" data-accion="ent-nuevo">➕ Nuevo atleta</button><button class="boton claro" data-accion="ent-move">⬇️ Traer de MOVE</button><button class="boton claro" data-accion="ent-biblio">📚 Biblioteca</button><button class="boton claro" data-accion="ent-ir-generar" data-id="">✨ Generar un plan</button></div>
        <div class="ent-lista" id="ent-lista">${tarjetas()}</div>${cajaClave()}`;
    }

    // ---------- Planes ya hechos: sin gastar IA ----------
    // Dos fuentes: los que están en el sistema (la planificación del club) y los que el equipo guarda como plantilla. La IA queda para lo que no esté resuelto.

    const promesas = {};
    function cargarScript(nombre) {
      if (promesas[nombre]) return promesas[nombre];
      const yo = raiz.document.querySelector('script[src*="entrenamiento.js"]');
      const base = (yo && yo.src) || '';
      promesas[nombre] = new Promise((ok, mal) => {
        const t = raiz.document.createElement('script');
        t.src = base.replace(/entrenamiento\.js/, nombre);
        t.onload = ok; t.onerror = () => { delete promesas[nombre]; mal(new Error('No se pudo cargar ' + nombre)); };
        raiz.document.head.appendChild(t);
      });
      return promesas[nombre];
    }
    // La biblioteca (motor y condiciones), las plantillas y los datos del club pesan y casi nadie los necesita al entrar: se piden cuando hacen falta
    const cargarBib = () => (raiz.PulsoBiblioteca ? Promise.resolve() : cargarScript('entrenamiento_condiciones.js').then(() => cargarScript('entrenamiento_biblioteca.js')));
    const cargarPlantillasJs = () => (raiz.PulsoPlantillas ? Promise.resolve() : cargarScript('entrenamiento_plantillas.js'));
    const cargarClub = () => ((raiz.PULSO_PLAN_2022 && raiz.PulsoPlantillas) ? Promise.resolve() : Promise.all([cargarScript('planificacion_2022.js'), cargarPlantillasJs()]));

    const cargarCampo = () => (raiz.PulsoCampo ? Promise.resolve() : cargarScript('entrenamiento_campo.js'));

    const nivelDe = n => (n === 'Principiante' ? 'Principiante' : n === 'Intermedio' ? 'Intermedio' : n ? 'Avanzado' : '');
    function objetivoBib(o) {
      const g = (OBJ.find(([, l]) => l.indexOf(o) >= 0) || [])[0];
      return g === 'Salud' ? 'salud' : g === 'Competencia' ? (o === 'Mejorar marca personal' ? 'rendimiento' : 'competencia') : 'rendimiento';
    }
    function opcionesBib(f) {
      const a = atl(f.atletaId), obj = objetivoBib(f.obj);
      const Bb = raiz.PulsoBiblioteca;
      return { deporte: (DEP_BIB.indexOf(f.dep) < 0 && Bb && Bb.DEP_DE_SOCIO[f.dep]) || f.dep, nivel: f.nivelBib || nivelDe(a && a.nivel) || 'Principiante', fase: f.fase || FASE_DE_OBJETIVO[obj], objetivo: obj, intensidad: f.intensidad || undefined,
        desnivel: f.desnivel || undefined, dias: Number(f.dias), semanas: Number(f.sem), pasos: Number(f.pasos) || 0, pasosCam: f.pasosCam === 'si', medida: f.medida || 'habla', fcMax: Number(f.fcMax) || (f.medida === 'fc' && atl(f.atletaId) && atl(f.atletaId).fnac ? Math.round(208 - 0.7 * M.edad(atl(f.atletaId).fnac)) : 0), agenda: Array.from({ length: Number(f.dias) || 4 }, (_, i) => f.agenda[i] || ''), condicion: f.condicion || '', etapa: Number(f.etapa) || 1, seed: Number(f.version) || 0 };
    }
    // Qué camino toma «Armar plan»: la biblioteca, el plan combinado de caminata + bici + trote (también sin IA), o la IA para lo que no está resuelto
    // Una lesión o una cirugía no se resuelve con un plan hecho por la IA: se arma por etapas desde la biblioteca, con criterios para avanzar
    function irANecesidad(msg, texto) {
      S.v = 'biblio'; S.lesionAbierta = false;
      S.bib.fuente = 'necesidad'; S.bib.sel = null;
      S.bib.nec = { texto: texto == null ? null : texto, dias: '', semanas: '', sel: null, estado: 'libre', msg: msg || '' };
      c.recargar(); raiz.scrollTo(0, 0);
    }
    function rutaDe(f) {
      // si se eligió qué hacer cada día, lo arma la biblioteca (y no se mezcla con «También hace»)
      if (f.agenda.slice(0, Number(f.dias) || 4).some(Boolean)) return f.otras.length || f.dep2 ? 'agenda-y-otras' : DEP_BIB.indexOf(f.dep) < 0 ? 'agenda-deporte' : 'bib';
      const extras = f.otras.map(x => ACT_DE_OTRA[x] || 'otra').concat(f.dep2 ? [ACT_DE_DEP[f.dep2] || 'otra'] : []);
      if (!extras.length) return (DEP_BIB.indexOf(f.dep) >= 0 || (f.condicion && raiz.PulsoBiblioteca && raiz.PulsoBiblioteca.DEP_DE_SOCIO[f.dep])) ? 'bib' : 'ia';
      if (f.condicion) return 'condicion-varias';
      const acts = [ACT_DE_DEP[f.dep]].concat(extras).filter(Boolean);
      return acts.length === 1 + extras.length && new Set(acts).size >= 2 && acts.every(x => x !== 'otra') ? 'mix' : 'ia';
    }

    // Las plantillas del equipo que más se parecen a lo que se pide (mismo deporte, objetivo y nivel) van primero
    function plantillasOrdenadas() {
      const f = S.form, a = atl(f.atletaId), nivel = a && a.nivel;
      const puntos = t => (t.dep === f.dep ? 2 : 0) + (f.obj && t.obj === f.obj ? 1 : 0) + (nivel && t.nivel === nivel ? 1 : 0);
      return (S.hechos.plantillas || []).slice().sort((x, y) => puntos(y) - puntos(x) || String(x.nombre).localeCompare(String(y.nombre), 'es')).map(t => Object.assign({ puntos: puntos(t) }, t));
    }

    function contenidoFuente(fuente) {
      const h = S.hechos, f = S.form;
      if (fuente === 'equipo') {
        if (h.plantillas === null) return '<p class="ent-aclara">Cargando…</p>';
        const lista = plantillasOrdenadas();
        if (!lista.length) return '<p class="ent-aclara">Todavía no hay planes del equipo. Abrí un plan guardado y tocá «⭐ Guardar como plantilla»: queda para que lo use cualquier profe con otro socio.</p>';
        const hay = !!f.atletaId;
        return (hay ? '' : '<div class="ent-aviso">Elegí un socio arriba: el plan se guarda en su ficha.</div>') + lista.slice(0, 15).map(t => `<div class="ent-plan-item"><span><b>${esc(t.nombre)}</b>${t.puntos >= 3 ? ' <span class="ent-pill ok">parecido a lo que pedís</span>' : ''}<br>
          <span class="ent-meta">${esc(t.dep || '')}${t.obj ? ' · ' + esc(t.obj) : ''}${t.nivel ? ' · ' + esc(t.nivel) : ''} · ${t.semanas} ${t.semanas === 1 ? 'semana' : 'semanas'} · de ${esc(t.por || '')}</span></span>
          <button class="boton verde" data-accion="ent-plantilla-usar" data-id="${esc(t.id)}"${hay ? '' : ' disabled'}>Usar</button></div>`).join('') + (lista.length > 15 ? `<p class="ent-aclara">Hay ${lista.length - 15} más: se muestran primero las más parecidas.</p>` : '');
      }
      if (!(raiz.PULSO_PLAN_2022 && raiz.PulsoPlantillas)) return '<p class="ent-aclara">Cargando…</p>';
      const km = d => raiz.PulsoPlantillas.kmSemanaTipica(raiz.PULSO_PLAN_2022, d);
      return `<div class="ent-grid">
          <label class="campo">Dosis<select data-ent-h="dosis">${['A', 'B', 'C'].map(d => opcion(d, d + ' · unos ' + km(d) + ' km por semana', h.dosis)).join('')}</select></label>
          <label class="campo">Semanas<select data-ent-h="semanas">${[4, 8, 12, 16, 20, 22].map(n => opcion(n, n, h.semanas)).join('')}</select></label>
        </div>
        <p class="ent-aclara">Plan dinámico de running en tres dosis (A, B y C): es el mismo plan con más o menos kilómetros y series, no tres planes distintos. Elegí la que le corresponde a la persona. Cada semana es distinta —arranque, trabajo, la más fuerte, descarga— y cada día tiene su sesión con nombre. Después se personaliza.</p>
        <div class="botones" style="margin-top:8px"><button class="boton verde" data-accion="ent-club-armar">⚡ Armar el plan</button></div>`;
    }

    // La evidencia y lo que hay que revisar: es para el profe, no se imprime ni se copia
    function panelProfe(out) {
      const p = out.profe, d = out.diseno || [];
      const lista = xs => '<ul>' + xs.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
      let h = '<details class="no-print ent-profe"><summary>🎓 Para el profe: en qué se basa y qué revisar</summary>';
      if (p) h += `<p><b>${esc(p.nombre)}</b> · etapa ${p.etapa}: ${esc(p.etapaNombre)}</p><p>${esc(p.resumen)}</p><p><b>Para pasar a la etapa siguiente:</b> ${esc(p.pasa)}</p><p><b>Derivar a evaluación si hay:</b></p>${lista(p.banderas)}<p><b>Evidencia de la condición:</b></p>${lista(p.base)}`;
      d.forEach(e => { h += `<p><b>${esc(e.tema)}.</b> ${esc(e.texto)}</p>${lista(e.base)}`; });
      return h + '<p class="ent-aclara">Las citas están escritas de memoria: confirmalas antes de usarlas como referencia. Esto no reemplaza la evaluación de kinesiología.</p></details>';
    }
    const avisoBib = out => `<div class="no-print ent-aviso"><b>📚 Armado con la biblioteca, sin gastar IA.</b> Es un punto de partida: se recomienda personalizarlo al menos un 30% para este socio (sus tiempos, sus días, su historia). Editalo desde su ficha.</div>${panelProfe(out)}`;

    // En la pantalla del plan guardado: de dónde salió y cuánto se editó respecto del original (el algoritmo siempre da el mismo plan para las mismas variables)
    function infoBib(p) {
      let o; try { o = JSON.parse(p.bib); } catch (e) { return ''; }
      const B = raiz.PulsoBiblioteca;
      if (!B) { cargarBib().then(() => c.recargar()).catch(() => {}); return '<p class="ent-aclara">📚 Plan de la biblioteca…</p>'; }
      const orig = B.armar(o), pct = B.porcentajeEditado(orig.txt, p.txt);
      return `<p><span class="ent-pill ok">📚 De la biblioteca</span> <span class="ent-pill ${pct >= 30 ? 'ok' : 'medio'}">editado ${pct}%</span></p>
        ${pct >= 30 ? '' : '<div class="ent-aviso">Todavía se parece mucho al plan modelo. Se recomienda personalizarlo al menos un 30% para este socio antes de entregarlo.</div>'}${panelProfe(orig)}`;
    }

    // Un plan ya hecho se muestra, se revisa y se guarda en la ficha igual que uno hecho con IA
    function mostrarHecho(txt, dep, obj, aviso, bib) {
      const ficha = M.parsearFicha(txt);
      const a = atl(S.form.atletaId) || null;
      S.gen = { estado: 'listo', guardado: null, errGuardar: '',
        r: { txt: txt, html: ficha ? M.renderFicha(ficha) : M.mdToHtml(txt), revision: aviso || '', a: a, dep: dep, obj: obj, aid: S.form.atletaId || '', parcial: false, semanas: M.contarSemanas(txt), bib: bib || '' } };
    }

    // ---------- Traer un socio de MOVE ----------

    function resultadosMove() {
      const m = S.move;
      if (m.total === null) return '<p class="ent-aclara">Cargando…</p>';
      if (!m.total) return '<div class="ent-aviso">Todavía no hay socios de MOVE cargados. Se suben desde la PC del club; hasta entonces podés armar la ficha a mano con «Nuevo atleta».</div>';
      const q = m.q.trim();
      if (q.length < 2) return '<p class="ent-aclara">Escribí al menos dos letras del nombre.</p>';
      if (!m.socios.length) return '<p class="ent-aclara">No hay ningún socio con ese nombre en MOVE.</p>';
      const sedes = { bolson: 'El Bolsón', bariloche: 'Bariloche', puelo: 'Lago Puelo' };
      return m.socios.map(x => `<div class="ent-plan-item"><span><b>${esc(x.nombre)}</b> <span class="ent-meta">· ${esc(sedes[x.sede] || x.sede)}</span><br>
        <span class="ent-meta">${x.objetivo ? 'Objetivo: ' + esc(x.objetivo.length > 90 ? x.objetivo.slice(0, 90) + '…' : x.objetivo) : 'Sin objetivo en MOVE'}${x.nivel ? ' · Nivel en MOVE: ' + esc(x.nivel) : ''}</span></span>
        ${x.atleta_id ? `<button class="boton claro" data-accion="ent-abrir" data-id="${esc(x.atleta_id)}">Ya tiene ficha: abrir</button>` : `<button class="boton verde" data-accion="ent-importar" data-id="${esc(x.socio_id)}">Traer ficha</button>`}</div>`).join('');
    }

    function metaMove() {
      const m = S.move, cuando = m.actualizado ? new Date(m.actualizado).toLocaleDateString('es-AR') : '';
      return 'Busca al socio en MOVE y arma su ficha con lo que MOVE sabe: nacimiento, sexo, peso, altura, objetivo, nivel y lesiones.' + (m.total ? ' Datos de MOVE al ' + esc(cuando) + ' · ' + m.total + ' socios.' : '');
    }

    function vistaMove() {
      const m = S.move;
      return `<div class="ent-barra"><button class="boton claro" data-accion="ent-lista">← Atletas</button></div>
        <h1 class="titulo">Traer de MOVE</h1>
        <p class="ent-aclara" id="ent-move-meta">${metaMove()}</p>
        <div class="ent-barra"><input class="ent-buscar" data-ent="moveQ" type="search" placeholder="Nombre o apellido del socio" value="${esc(m.q)}" aria-label="Buscar socio en MOVE" autocomplete="off"></div>
        <div id="ent-move-res" class="ent-caja">${resultadosMove()}</div>`;
    }

    let busquedaMove = 0, relojMove = null;
    async function buscarMove(q) {
      const mio = ++busquedaMove;
      try {
        const r = await cliente.llamar('entr_socios_move', { q: q });
        if (mio !== busquedaMove || S.v !== 'move') return;   // llegó tarde: ya se escribió otra cosa o se salió de la pantalla
        S.move.socios = r.socios; S.move.total = r.total; S.move.actualizado = r.actualizado;
        const caja = raiz.document.getElementById('ent-move-res'), meta = raiz.document.getElementById('ent-move-meta');
        if (caja) caja.innerHTML = resultadosMove();
        if (meta) meta.innerHTML = metaMove();
      } catch (e) { c.falla(e); }
    }

    // ---------- La clave de la IA (solo administración) ----------

    function cajaClave() {
      if (!c.tiene('admin') || !S.clave) return '';
      const k = S.clave, m = S.claveMsg;
      const cuando = k.ts ? new Date(k.ts).toLocaleDateString('es-AR') : '';
      const estado = k.puesta
        ? `<span class="ent-pill ok">Clave cargada · termina en ····${esc(k.termina_en)}</span> <span class="ent-meta">${k.por ? 'La cargó ' + esc(k.por) : ''}${cuando ? ' el ' + esc(cuando) : ''}</span>`
        : '<span class="ent-pill mal">Falta cargar la clave: nadie puede generar planes</span>';
      return `<h2>⚙️ IA del club <span class="ent-pill">solo administración</span></h2><div class="ent-caja">
        <p style="margin:0 0 8px">${estado}</p>
        ${m ? `<div class="${m.ok ? 'ent-aviso' : 'ent-alerta'}" role="status" ${m.ok ? 'style="background:var(--verde-claro);color:var(--verde-texto)"' : ''}>${esc(m.texto)}</div>` : ''}
        <form data-form="ent-clave" autocomplete="off"><div class="ent-grid"><label class="campo ancho">${k.puesta ? 'Cambiar la clave de Groq' : 'Clave de Groq'}
          <input name="clave" type="password" autocomplete="new-password" spellcheck="false" autocapitalize="off" maxlength="140" placeholder="gsk_…" required></label></div>
          <div class="botones" style="margin-top:10px"><button class="boton verde">${k.puesta ? 'Guardar la nueva clave' : 'Guardar clave'}</button>
          ${k.puesta ? '<button type="button" class="boton claro" data-accion="ent-clave-probar">Probar conexión</button><button type="button" class="boton claro" data-accion="ent-clave-borrar">Quitar la clave</button>' : ''}</div></form>
        <p class="ent-aclara">Es una sola clave para todo el equipo. Se guarda en el servidor y <b>no vuelve a mostrarse</b>: ni acá ni en ninguna otra pantalla. Se consigue gratis en console.groq.com/keys.
        Con el plan gratuito el límite es de 8000 tokens por minuto entre todos los profes juntos.</p></div>`;
    }

    async function probarClave() {
      const r = await cliente.llamar('entr_clave_probar', {});
      S.claveMsg = r.estado === 200 ? { ok: true, texto: '✅ Conectó con Groq: ' + r.modelos + ' modelos disponibles. Los profes ya pueden generar planes.' }
        : r.estado === 401 ? { ok: false, texto: 'Groq no aceptó esa clave (401): está mal copiada o fue revocada. Generá una nueva en console.groq.com/keys.' }
        : r.estado === 429 ? { ok: true, texto: 'La clave es válida, pero Groq está en su límite por minuto en este momento. Probá de nuevo en un minuto.' }
        : { ok: false, texto: 'Groq respondió con el error ' + r.estado + '. Probá de nuevo en un momento.' };
      S.modeloListo = false;   // que la próxima generación vuelva a buscar el modelo vigente
    }

    const opcion = (v, t, sel) => `<option value="${esc(v)}"${String(sel) === String(v) ? ' selected' : ''}>${esc(t == null ? v : t)}</option>`;
    const selectDep = (name, valor, conVacio) => `<select name="${name}" data-ent="${name}">${conVacio ? opcion('', '— solo el deporte principal —', valor) : ''}<optgroup label="Resistencia">${DEP_RES.map(d => opcion(d, d, valor)).join('')}</optgroup><optgroup label="Deportes de campo">${DEP_CAMPO.map(d => opcion(d, d, valor)).join('')}</optgroup></select>`;

    function vistaEditar() {
      const e = S.editar || {};
      const nuevo = !e.id;
      const campo = (n, t, extra) => `<label class="campo">${t}<input name="${n}" value="${esc(e[n] || '')}" ${extra || ''}></label>`;
      const depActual = e.dep || 'Running';
      const deps = DEP_RES.map(d => (d === 'Spinning / Indoor' ? 'Spinning' : d)).concat(DEP_CAMPO);
      const depOpc = deps.indexOf(depActual) < 0 && depActual ? [depActual] : [];   // un deporte viejo de la ficha no se pierde
      return `<h1 class="titulo">${nuevo ? 'Nuevo atleta' : 'Editar ficha'}</h1>
        <form class="ent-caja" data-form="ent-atleta" autocomplete="off"><div class="ent-grid">
          ${campo('nombre', 'Nombre completo', 'required maxlength="120" placeholder="Nombre y apellido"')}
          ${campo('fnac', 'Fecha de nacimiento', 'type="date"')}
          <label class="campo">Sexo<select name="sexo"><option value=""></option>${['Masculino', 'Femenino', 'No binario'].map(x => opcion(x, x, e.sexo)).join('')}</select></label>
          ${campo('peso', 'Peso (kg)', 'inputmode="decimal" maxlength="8" placeholder="70"')}
          ${campo('altura', 'Altura (cm)', 'inputmode="decimal" maxlength="8" placeholder="170"')}
          <label class="campo">Deporte principal<select name="dep">${depOpc.map(d => opcion(d, d, depActual)).join('')}<optgroup label="Resistencia">${DEP_RES.map(d => (d === 'Spinning / Indoor' ? 'Spinning' : d)).map(d => opcion(d, d, depActual)).join('')}</optgroup><optgroup label="Deportes de campo">${DEP_CAMPO.map(d => opcion(d, d, depActual)).join('')}</optgroup></select></label>
          <label class="campo">Nivel<select name="nivel">${NIVELES.map(n => opcion(n, n, e.nivel || 'Intermedio')).join('')}</select></label>
          ${campo('email', 'Email', 'type="email" maxlength="120" placeholder="atleta@email.com"')}
          <label class="campo ancho">Historial de lesiones y cirugías<textarea name="lesiones" rows="2" maxlength="2000" placeholder="Ej: rodilla izquierda (2023)">${esc(e.lesiones || '')}</textarea></label>
          ${campo('vamT', 'Test VAM 2000 m (mm:ss)', 'maxlength="5" placeholder="08:30"')}
          ${campo('ftp', 'FTP (W), solo ciclismo', 'inputmode="numeric" maxlength="8" placeholder="220"')}
          <label class="campo ancho">Objetivo actual<input name="obj" maxlength="600" value="${esc(e.obj || '')}" placeholder="Ej: Maratón de Buenos Aires, mayo 2027"></label>
        </div>
        <div class="botones" style="margin-top:14px"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-accion="ent-cancelar">Cancelar</button></div></form>`;
    }

    // ---------- Ficha del atleta ----------

    function seccionPlanes(a) {
      const ps = S.planes[a.id];
      const lista = ps === undefined ? '<p class="ent-aclara">Cargando planes…</p>' : !ps.length ? '<p class="ent-aclara">Todavía no tiene planes guardados.</p>'
        : ps.map(p => `<div class="ent-plan-item"><span><b>${esc(p.dep || 'Plan')}</b>${p.obj ? ' · ' + esc(p.obj) : ''}<br><span class="ent-meta">${esc(String(p.fecha).split('-').reverse().join('/'))} · ${esc(p.por || '')}</span></span>
          <button class="boton claro" data-accion="ent-ver-plan" data-id="${esc(p.id)}">Abrir</button></div>`).join('');
      return `<h2>Planes</h2><div class="ent-caja">${lista}</div>`;
    }

    function seccionTests(a) {
      const ts = a.tests || [];
      const filas = ts.length ? ts.map((t, i) => `<div class="ent-plan-item"><span><b>${esc(t.type)}</b>: ${esc(t.result)} <span class="ent-meta">${esc(t.date || '')}${t.notes ? ' · ' + esc(t.notes) : ''}</span></span><button class="ent-x" data-accion="ent-quitar-test" data-i="${i}" aria-label="Quitar este test">✕</button></div>`).join('')
        : '<p class="ent-aclara">Sin tests cargados.</p>';
      return `<h2>Tests</h2><div class="ent-caja">${filas}
        <form data-form="ent-test" class="ent-fila" style="margin-top:10px" autocomplete="off"><select name="type" aria-label="Tipo de test">${TESTS.map(t => opcion(t, t, '')).join('')}</select>
          <input name="result" required maxlength="120" placeholder="Resultado" aria-label="Resultado"><input name="date" type="date" aria-label="Fecha"><button class="boton claro">Agregar test</button></form></div>`;
    }

    function graficoBarras(ms) {
      const u = ms.slice(-12), t = u.map(m => M.wtotal(m));
      const max = Math.max(1, Math.max.apply(null, t)), w = 100 / 12;   // siempre 12 lugares: con pocas semanas las barras no se hacen enormes
      return `<svg class="ent-svg" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Kilómetros por semana">${t.map((v, i) => `<rect x="${(i * w + w * 0.12).toFixed(2)}" y="${(40 - v / max * 38).toFixed(2)}" width="${(w * 0.76).toFixed(2)}" height="${(v / max * 38).toFixed(2)}" rx=".6" fill="var(--verde)"><title>${esc(u[i].semana)}: ${num(v)} km</title></rect>`).join('')}</svg>`;
    }

    function seccionCarga(a) {
      const ms = a.metricas || [];
      const acwr = M.calcACWR(a);
      const filas = ms.slice(-8).map((m, k, arr) => { const i = ms.length - arr.length + k; return `<tr><td>${esc(m.semana)}</td><td>${num(M.wtotal(m))} km</td><td>${esc(m.fc || '—')}</td><td><button class="ent-x" data-accion="ent-quitar-sem" data-i="${i}" aria-label="Quitar la semana ${esc(m.semana)}">✕</button></td></tr>`; }).join('');
      const campos = DIAS_SEM.map(d => `<input name="${d}" inputmode="decimal" maxlength="8" placeholder="${NOMBRE_DIA[d]}" aria-label="Km del ${NOMBRE_DIA[d]}">`).join('');
      return `<h2>Carga de entrenamiento ${acwr ? acwrPill(a) : ''}</h2><div class="ent-caja">
        ${ms.length ? graficoBarras(ms) + `<table class="ent-met"><thead><tr><th>Semana</th><th>Total</th><th>FC reposo</th><th></th></tr></thead><tbody>${filas}</tbody></table>` : '<p class="ent-aclara">Cargá los km de cada semana y el plan se arma desde lo que el atleta realmente hace.</p>'}
        <form data-form="ent-semana" autocomplete="off"><div class="ent-met-form"><input name="semana" required maxlength="20" placeholder="Semana" aria-label="Nombre de la semana" value="S${ms.length + 1}">${campos}<input name="fc" inputmode="numeric" maxlength="6" placeholder="FC" aria-label="Frecuencia cardíaca en reposo"></div>
        <div class="botones" style="margin-top:8px"><button class="boton claro">Agregar semana</button></div></form></div>`;
    }

    function vistaFicha() {
      const a = atl(S.id);
      if (!a) return '<div class="cargando">Cargando…</div>';
      const borra = esCoord() || a.creado_por === nombre();
      const datos = [a.sexo, a.fnac ? M.edad(a.fnac) + ' años' : '', a.peso ? a.peso + ' kg' : '', a.altura ? a.altura + ' cm' : '', a.vamK ? 'VAM ' + a.vamK + ' km/h' : '', a.ftp ? 'FTP ' + a.ftp + ' W' : ''].filter(Boolean);
      return `<div class="ent-barra"><button class="boton claro" data-accion="ent-lista">← Atletas</button></div>
        <h1 class="titulo">${esc(a.nombre)}</h1>
        <div class="ent-pie" style="margin-bottom:6px"><span class="ent-pill">${esc(a.dep || 'Sin deporte')}</span>${a.nivel ? `<span class="ent-pill ${nivelClase(a.nivel)}">${esc(a.nivel)}</span>` : ''}${acwrPill(a)}</div>
        <p class="ent-meta">${esc(datos.join(' · '))}${a.email ? ' · ' + esc(a.email) : ''}</p>
        ${S.avisoImport && S.avisoImport.id === a.id && S.avisoImport.lista.length ? `<div class="ent-aviso" role="status"><b>Ficha traída de MOVE.</b> Revisá esto:<ul style="margin:6px 0 0;padding-left:18px">${S.avisoImport.lista.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${a.obj ? `<p><b>Objetivo:</b> ${esc(a.obj)}</p>` : ''}
        ${a.move_id && !a.lesiones ? '<div class="ent-aviso"><b>Sin lesiones cargadas.</b> MOVE no las trae: preguntale al socio y cargalas en «Editar ficha» (escribí «Ninguna» si no tiene). Mientras esté vacío, el plan se arma suponiendo que no hay lesiones.</div>' : ''}
        ${!a.nivel ? '<div class="ent-alerta"><b>Falta el nivel.</b> Maneja todo el plan: elegilo en «Editar ficha» antes de generar.</div>' : ''}
        ${a.lesiones ? `<div class="ent-alerta"><b>Lesiones y cirugías:</b> ${esc(a.lesiones)}</div>` : ''}
        <div class="botones"><button class="boton verde" data-accion="ent-ir-generar" data-id="${esc(a.id)}">✨ Generar plan</button><button class="boton claro" data-accion="ent-editar">Editar ficha</button>${borra ? '<button class="boton claro" data-accion="ent-borrar-atl">Borrar</button>' : ''}</div>
        <p class="ent-aclara">Cargada por ${esc(a.creado_por || '—')}${a.actualizado_por ? ' · última modificación de ' + esc(a.actualizado_por) : ''}.</p>
        ${seccionPlanes(a)}${seccionCarga(a)}${seccionTests(a)}
        <h2>Notas</h2><form class="ent-caja" data-form="ent-notas"><label class="campo" style="display:grid;gap:4px"><textarea name="notas" rows="3" maxlength="4000" placeholder="Observaciones sobre este atleta" style="width:100%;padding:9px 11px;border:1.5px solid var(--linea);border-radius:8px;background:var(--hoja)">${esc(a.notas || '')}</textarea></label><div class="botones" style="margin-top:8px"><button class="boton claro">Guardar notas</button></div></form>`;
    }

    // ---------- Generador ----------

    function avisoDatos(a) {
      if (!a) return '';
      const faltan = [];
      if (!a.fnac) faltan.push('fecha de nacimiento');
      if (!a.peso) faltan.push('peso');
      if (a.move_id && !a.lesiones) faltan.push('lesiones (MOVE no las trae; vacío se asume que no hay)');
      if (!a.nivel) faltan.push('nivel (sin nivel, el plan se arma como Intermedio)');
      if (!(a.metricas || []).some(m => M.wtotal(m) > 0)) faltan.push('registro de carga');
      return `<span class="ent-pill ${nivelClase(a.nivel || 'Intermedio')}">El plan se adapta al nivel: ${esc(a.nivel || 'Intermedio')}</span>${faltan.length ? `<div class="ent-aviso">Falta cargar: ${esc(faltan.join(', '))}. Sin eso el plan se arma con supuestos.</div>` : ''}`;
    }

    // Lo que la biblioteca necesita además de lo que ya tiene el formulario
    function ajustesBib(f, a) {
      const B = raiz.PulsoBiblioteca;
      if (!B) return '<p class="ent-aclara">Cargando la biblioteca…</p>';
      const cond = B.facetas().condiciones, ec = cond.find(x => x.id === f.condicion);
      return `<h2 style="font-size:14px">Plan de la biblioteca <span class="ent-pill ok">sin IA · al instante</span></h2>
        <div class="ent-grid">
          <label class="campo">Fase<select data-ent="fase">${opcion('', 'Según el objetivo', f.fase)}${B.FASES.map(([v, t]) => opcion(v, t, f.fase)).join('')}</select></label>
          <label class="campo">Nivel<select data-ent="nivelBib">${opcion('', a && a.nivel ? 'El del atleta (' + a.nivel + ')' : 'Principiante', f.nivelBib)}${B.NIVELES.map(n => opcion(n, n, f.nivelBib)).join('')}</select></label>
          <label class="campo">Intensidad<select data-ent="intensidad">${opcion('', 'Según el objetivo', f.intensidad)}${B.INTENSIDADES.map(([v, t]) => opcion(v, t, f.intensidad)).join('')}</select></label>
          <label class="campo">Desnivel<select data-ent="desnivel">${opcion('', 'Según el deporte', f.desnivel)}${B.DESNIVELES.map(([v, t]) => opcion(v, t, f.desnivel)).join('')}</select></label>
          <label class="campo">Condición o lesión<select data-ent="condicion">${opcion('', 'Ninguna', f.condicion)}${cond.map(x => opcion(x.id, x.nombre, f.condicion)).join('')}</select></label>
          ${ec ? `<label class="campo">Etapa<select data-ent="etapa">${ec.etapas.map(e => opcion(e.n, e.n + ' · ' + e.nombre, f.etapa)).join('')}</select></label>` : ''}
          <label class="campo">Versión<select data-ent="version">${[0, 1, 2, 3, 4, 5].map(n => opcion(n, 'Versión ' + (n + 1), f.version)).join('')}</select></label>
          <label class="campo">Cómo se cuenta el esfuerzo (también para la IA)<select data-ent="medida">${opcion('', 'Solo con el habla (de corrido, entrecortado, palabras sueltas)', f.medida)}${opcion('rpe', 'Habla + esfuerzo de 0 a 10', f.medida)}${opcion('fc', 'Habla + esfuerzo + pulsaciones', f.medida)}</select></label>
          ${f.medida === 'fc' ? `<label class="campo">Pulso máximo (opcional)<input type="number" min="100" max="230" data-ent="fcMax" value="${esc(f.fcMax)}" placeholder="${a && a.fnac ? 'Si no lo sabés: ' + Math.round(208 - 0.7 * M.edad(a.fnac)) + ' (por la edad)' : 'Si no lo sabés, se explica cómo estimarlo'}"></label>` : ''}
          <label class="campo">Pasos en las caminatas<select data-ent="pasosCam">${opcion('', 'No indicar', f.pasosCam)}${opcion('si', 'Indicar los pasos de cada caminata', f.pasosCam)}</select></label>
        </div>
        <h2 style="font-size:13.5px;margin-top:14px">Qué hacés cada día <span class="ent-meta">(opcional: si lo dejás así, lo decide el algoritmo)</span></h2>
        <div class="ent-grid">${Array.from({ length: Number(f.dias) || 4 }, (_, i) => `<label class="campo">Día ${String.fromCharCode(65 + i)}<select data-ent-ag="${i}">${opcion('', 'Lo decide el algoritmo', f.agenda[i] || '')}${B.AGENDA_OPCIONES.map(x => opcion(x, x === B.PASOS ? 'Día de pasos (meta de pasos)' : x, f.agenda[i] || '')).join('')}</select></label>`).join('')}</div>
        <p class="ent-aclara">Podés alternar actividades (un día bici, otro caminata, otro trote suave…) y poner días de pasos: la meta de pasos se escribe arriba y la persona la controla con el contador de su celular o reloj. «Armar plan» usa la biblioteca cuando el deporte está resuelto (correr, trail, bici, natación, caminata, o caminata + bici + trote suave) y le pide a la IA solo lo que no. Con una condición, el plan evita lo que irrita y baja la carga; no reemplaza la evaluación de kinesiología.</p>`;
    }

    function vistaFormGen() {
      const f = S.form, a = atl(f.atletaId), campo = M.isFieldSport(f.dep);
      const ocupado = S.gen.estado === 'generando';
      const checks = (lista, marcadas, tipo) => `<div class="ent-checks">${lista.map(x => `<label><input type="checkbox" data-ent-ctx="${tipo}" value="${esc(x)}"${marcadas.indexOf(x) >= 0 ? ' checked' : ''}> ${esc(x)}</label>`).join('')}</div>`;
      return `<div class="ent-caja"><div class="ent-grid">
          <label class="campo ancho">Atleta<select data-ent="atletaId"><option value="">— Sin atleta (plan genérico) —</option>${S.atletas.map(x => opcion(x.id, x.nombre + ' · ' + (x.dep || ''), f.atletaId)).join('')}</select></label>
        </div>${avisoDatos(a)}
        <div class="ent-grid" style="margin-top:10px">
          <label class="campo">Deporte${selectDep('dep', f.dep, false)}</label>
          <label class="campo">Sumar un segundo deporte${selectDep('dep2', f.dep2, true)}</label>
          <div class="campo ancho"><span>También hace (se suma al plan: caminata + bici + trote suave, por ejemplo)</span>${checks(OTRAS, f.otras, 'otras')}</div>
          <label class="campo">Meta de pasos por día (opcional)<input type="number" min="2000" max="30000" step="500" data-ent="pasos" value="${esc(f.pasos)}" placeholder="Ej: 8000"></label>
          <label class="campo">Objetivo<select data-ent="obj">${opcion('', '— Elegí un objetivo —', f.obj)}${OBJ.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(o => opcion(o, o, f.obj)).join('')}</optgroup>`).join('')}</select></label>
          <label class="campo">Días por semana<select data-ent="dias">${[2, 3, 4, 5, 6, 7].map(n => opcion(n, n, f.dias)).join('')}</select></label>
          <label class="campo">Semanas<select data-ent="sem">${[4, 8, 12, 16, 20, 24].map(n => opcion(n, n, f.sem)).join('')}</select></label>
          ${campo ? `<label class="campo">Posición<input data-ent="posicion" maxlength="60" value="${esc(f.posicion)}" placeholder="Ej: Delantero, Medio, Arquero"></label>
          <label class="campo">Momento de la temporada<select data-ent="temporada">${TEMPORADA.map(([v, t]) => opcion(v, t, f.temporada)).join('')}</select></label>`
          : `<label class="campo">Día de fondo largo<select data-ent="fondoDia">${FONDO.map(d => opcion(d, d, f.fondoDia)).join('')}</select></label>`}
          <label class="campo">Cómo se mide el trabajo<select data-ent="mon">${MEDICION.map(m => opcion(m, m, f.mon)).join('')}</select></label>
          <label class="campo">Fecha del evento (si hay)<input data-ent="fechaEvento" type="date" value="${esc(f.fechaEvento)}"></label>
          <label class="campo ancho">Notas para la IA<textarea data-ent="notas" rows="2" maxlength="600" placeholder="Ej: molestia en la rodilla izquierda, entrena de mañana">${esc(f.notas)}</textarea></label>
        </div>
        ${ajustesBib(f, a)}
        <h2 style="font-size:14px">Dónde entrena</h2>${checks(LUGARES, f.lugares, 'lugares')}
        <h2 style="font-size:14px">Con qué cuenta</h2>${checks(MATERIAL, f.material, 'material')}
        ${f.atletaId ? '<p class="ent-aclara">Lo que cargues acá queda guardado para este socio en este navegador: al volver a elegirlo, no hace falta completarlo de nuevo.</p>' : ''}
        <div class="botones" style="margin-top:14px">
          <button class="boton verde" data-accion="ent-gen" data-modo="nuevo"${ocupado ? ' disabled' : ''}>⚡ Armar plan</button>
          <button class="boton claro" data-accion="ent-gen" data-modo="nuevo-ia"${ocupado ? ' disabled' : ''} title="Lo escribe la IA desde cero: tarda y usa la cuota">🤖 Plan nuevo con IA</button>
          <button class="boton claro" data-accion="ent-gen" data-modo="evolucionar"${ocupado ? ' disabled' : ''} title="Sigue desde el último plan guardado del atleta">🔄 Seguir el plan</button>
          <button class="boton claro" data-accion="ent-lesion-abrir"${ocupado ? ' disabled' : ''}>🩹 Adaptar por lesión</button>
          <button class="boton claro" data-accion="ent-gen" data-modo="cambio"${ocupado ? ' disabled' : ''}>🎯 Cambio de objetivo</button></div>
        ${S.lesionAbierta ? `<div class="ent-caja" style="background:var(--suave)"><div class="ent-alerta">Esto no reemplaza la evaluación de kinesiología. Si hay dolor en reposo o de noche, pérdida de fuerza o de sensibilidad, hinchazón marcada o un golpe fuerte reciente, derivá a evaluación médica antes de entrenar.</div>
          <div class="ent-grid"><label class="campo ancho">Qué le duele o qué lesión tiene<input data-ent="lesionDetalle" maxlength="300" value="${esc(f.lesionDetalle)}" placeholder="Ej: dolor en el tendón de Aquiles derecho al correr"></label>
          <label class="campo">Intensidad del dolor<select data-ent="lesionNivel">${DOLOR.map(([v, t]) => opcion(v, v + ' · ' + t, f.lesionNivel)).join('')}</select></label></div>
          <div class="botones" style="margin-top:10px"><button class="boton verde" data-accion="ent-gen" data-modo="lesion"${ocupado ? ' disabled' : ''}>Elegir el plan para esta lesión</button></div></div>` : ''}</div>`;
    }

    // idPlan: el plan guardado que se está mirando. compartir: se puede guardar como plantilla (cualquiera del equipo). editar: se puede corregir o borrar (quien lo hizo o coordinación).
    function acciones(idPlan, compartir, editar, desdeGen) {
      return `<div class="ent-barra"><button class="boton claro" data-accion="ent-imprimir">🖨️ Imprimir / PDF</button><button class="boton claro" data-accion="ent-copiar">📋 Copiar texto</button><button class="boton claro" data-accion="ent-wa">💬 WhatsApp</button>${idPlan && compartir ? '<button class="boton claro" data-accion="ent-plantilla-marcar">⭐ Guardar como plantilla</button>' : ''}${desdeGen ? '<button class="boton claro" data-accion="ent-editar-gen">✏️ Editar plan</button>' : ''}${idPlan && editar ? '<button class="boton claro" data-accion="ent-editar-plan">✏️ Editar plan</button><button class="chip" data-accion="ent-editar-texto" title="Para quien prefiera ver el plan como líneas de texto">Editar como texto</button><button class="boton claro" data-accion="ent-borrar-plan">Borrar plan</button>' : ''}</div>`;
    }

    // ---------- Editar el plan en pantalla ----------
    // Cada sesión tiene sus campos (nombre, tiempos y texto); los totales de cada día y de cada semana se vuelven a sumar al guardar.

    const celda = (path, x, titulo) => x ? `<div class="ent-ed-fila"><span>${titulo}</span><input class="ent-ed-in ent-ed-min" data-ed="${path}.min" value="${esc(x.min)}" aria-label="${titulo}: minutos" inputmode="numeric"><textarea class="ent-ed-in" rows="2" data-ed="${path}.txt" aria-label="${titulo}">${esc(x.txt)}</textarea></div>` : '';

    function vistaEditor() {
      const e = S.edicion, f = e.f;
      const bases = [['ec', 'Entrada en calor (un paso por línea)'], ['af', 'Vuelta a la calma (un paso por línea)'], ['ojo', 'Tener en cuenta (un aviso por línea)']]
        .map(([k, t]) => `<label class="campo ancho">${t}<textarea data-ed="b.${k}" rows="${Math.max(2, f.bases[k].length + 1)}">${esc(f.bases[k].join('\n'))}</textarea></label>`).join('');
      const semanas = f.semanas.map((sm, i) => `<details class="ent-ed-sem"${i === 0 ? ' open' : ''}><summary><b>Semana ${esc(sm.n)}</b> <span class="ent-meta">${esc(sm.total)} · ${esc(sm.etiqueta)}</span></summary>
        <label class="campo ancho">Cómo se la cuento al socio<input class="ent-ed-in" data-ed="s.${i}.etiqueta" value="${esc(sm.etiqueta)}"></label>
        ${sm.dias.map((d, j) => `<div class="ent-ed-dia"><div class="ent-fila"><b>Día ${esc(d.letra)}</b>
            <input class="ent-ed-in" data-ed="d.${i}.${j}.nombre" value="${esc(d.nombre)}" style="flex:1;min-width:150px" aria-label="Nombre de la sesión"><span class="ent-pill">${esc(d.total)}</span>
            <button class="chip" data-accion="ent-ed-quitar" data-i="${i}" data-j="${j}">Quitar día</button></div>
          ${celda(`d.${i}.${j}.ec`, d.ec, 'Entrada en calor')}${d.pr.map((p, k) => celda(`d.${i}.${j}.pr.${k}`, p, 'Parte principal')).join('')}
          <label class="campo ancho">Nota<textarea class="ent-ed-in" rows="2" data-ed="d.${i}.${j}.nota">${esc(d.nota)}</textarea></label>
          <label class="campo ancho">Si no se puede<textarea class="ent-ed-in" rows="2" data-ed="d.${i}.${j}.alt">${esc(d.alt)}</textarea></label>
          ${celda(`d.${i}.${j}.af`, d.af, 'Vuelta a la calma')}</div>`).join('')}
        <div class="botones"><button class="boton claro" data-accion="ent-ed-agregar" data-i="${i}">➕ Agregar día</button></div></details>`).join('');
      return `<div class="ent-barra"><button class="boton claro" data-accion="ent-ed-cancelar">← Volver sin guardar</button></div>
        <h1 class="titulo">Editar el plan</h1>
        <p class="ent-aclara">Cambiá lo que haga falta: los nombres, los tiempos y los textos. Los totales de cada día y de cada semana se suman solos al guardar. Después lo imprimís desde el plan.</p>
        <div class="botones" style="margin:10px 0"><button class="boton verde" data-accion="ent-ed-guardar">💾 Guardar cambios</button><button class="boton claro" data-accion="ent-ed-guardar-imprimir">🖨️ Guardar e imprimir</button></div>
        <details class="ent-ed-sem"><summary><b>Entrada en calor, vuelta a la calma y avisos</b> <span class="ent-meta">(valen para todo el plan)</span></summary><div class="ent-grid">${bases}</div></details>
        ${semanas}
        <div class="botones" style="margin:14px 0"><button class="boton verde" data-accion="ent-ed-guardar">💾 Guardar cambios</button><button class="boton claro" data-accion="ent-ed-cancelar">Cancelar</button></div>`;
    }

    // Lo que se escribe en un campo va directo a la ficha que se está editando (sin volver a dibujar: así no se pierde el cursor)
    function setEd(e, path, v) {
      if (!e) return;
      const p = path.split('.'), f = e.f;
      if (p[0] === 'b') f.bases[p[1]] = v.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
      else if (p[0] === 's') f.semanas[Number(p[1])][p[2]] = v;
      else if (p[0] === 'd') {
        const d = f.semanas[Number(p[1])].dias[Number(p[2])];
        if (!d) return;
        if (p[3] === 'nombre' || p[3] === 'nota' || p[3] === 'alt') d[p[3]] = v;
        else if (p[3] === 'ec' || p[3] === 'af') { if (d[p[3]]) d[p[3]][p[4]] = v; }
        else if (p[3] === 'pr') { if (d.pr[Number(p[4])]) d.pr[Number(p[4])][p[5]] = v; }
      }
    }

    function abrirEditor(destino) {
      const txt = destino === 'plan' ? (S.plan && S.plan.txt) : (S.gen.r && S.gen.r.txt);
      const f = M.fichaFlexible(txt || '');
      if (!f) {
        if (destino === 'plan') { S.editarTexto = true; c.recargar(); c.aviso('Este plan no tiene el formato de ficha: se edita como texto.'); } else c.aviso('Este plan no se puede editar en pantalla.');
        return;
      }
      S.edicion = { destino: destino, f: JSON.parse(JSON.stringify(f)) };
      c.recargar(); raiz.scrollTo(0, 0);
    }

    async function guardarEdicion(imprimirDespues) {
      const e = S.edicion;
      if (!e) return;
      M.recalcularFicha(e.f);
      const txt = M.fichaATexto(e.f);
      if (!M.parsearFicha(txt)) { c.aviso('El plan no puede quedar sin sesiones.'); return; }
      if (txt.length > 45000) { c.aviso('El plan quedó demasiado largo para guardarlo.'); return; }
      try {
        if (e.destino === 'plan') {
          const p = S.plan;
          const r = await cliente.llamar('entr_plan_guardar', { atleta_id: p.atleta_id, plan: { id: p.id, txt: txt } });
          if (S.planes[p.atleta_id] !== undefined) S.planes[p.atleta_id] = S.planes[p.atleta_id].map(x => (x.id === p.id ? r.plan : x));   // si la lista de ese socio todavía no se cargó, se carga sola al abrir su ficha
          S.plan = r.plan;
        } else {
          const r = S.gen.r;
          r.txt = txt; r.html = M.renderFicha(M.parsearFicha(txt)); r.semanas = M.contarSemanas(txt);
        }
      } catch (err) { c.falla(err); return; }
      S.edicion = null; c.recargar(); raiz.scrollTo(0, 0); c.aviso('✅ Cambios guardados.');
      if (imprimirDespues) setTimeout(imprimir, 350);
    }

    // ---------- Biblioteca de planes ----------

    // El plan elegido, armado y a la vista, con la versión, el panel del profe y el botón para usarlo
    function bloqueAbierto(B) {
      const b = S.bib;
      let abierto = '';
      if (b.sel) {
        const out = B.armar(Object.assign({}, b.sel, { seed: b.seed })), hay = !!S.form.atletaId;
        const ficha = M.parsearFicha(out.txt);
        abierto = `<div class="ent-caja" id="ent-bib-abierto"><h2 style="margin-top:0">${esc(out.titulo)}</h2>
          <div class="ent-fila"><label class="campo" style="margin:0">Versión <select data-ent-b="seed">${[0, 1, 2, 3, 4, 5].map(n => opcion(n, 'Versión ' + (n + 1), b.seed)).join('')}</select></label>
            <button class="boton verde" data-accion="ent-bib-usar"${hay ? '' : ' disabled'}>Usar con este socio</button><button class="chip" data-accion="ent-bib-cerrar">Cerrar</button></div>
          ${hay ? '' : '<div class="ent-aviso">Elegí un socio arriba: el plan se guarda en su ficha y ahí se personaliza.</div>'}
          ${panelProfe(out)}<div class="ent-plan"><div id="ent-plan">${ficha ? M.renderFicha(ficha) : ''}</div></div></div>`;
      }
      return abierto;
    }

    function contenidoAlgoritmo(B) {
      const b = S.bib, f = b.f, fa = B.facetas(), ec = fa.condiciones.find(x => x.id === f.condicion);
      const sel = (k, titulo, ops, todos) => `<label class="campo">${titulo}<select data-ent-b="${k}">${opcion('', todos, f[k])}${ops.map(([v, t]) => opcion(v, t, f[k])).join('')}</select></label>`;
      const lista = B.listar({ deporte: f.deporte, nivel: f.nivel, fase: f.fase, objetivo: f.objetivo, desnivel: f.desnivel, dias: f.dias, semanas: f.semanas, condicion: f.condicion, etapa: Number(f.etapa) || 1 }, 18);
      const abierto = bloqueAbierto(B);
      return `<div class="ent-grid">
          ${sel('deporte', 'Deporte', fa.deportes.map(x => [x, x]), 'Todos')}${sel('nivel', 'Nivel', fa.niveles.map(x => [x, x]), 'Todos')}${sel('fase', 'Fase', fa.fases, 'Todas')}
          ${sel('objetivo', 'Objetivo', fa.objetivos, 'Todos')}${sel('desnivel', 'Desnivel', fa.desniveles, 'Todos')}${sel('dias', 'Días por semana', fa.dias.map(x => [x, x]), 'Todos')}
          ${sel('semanas', 'Semanas', fa.semanas.map(x => [x, x]), 'Todas')}${sel('condicion', 'Condición o lesión', fa.condiciones.map(x => [x.id, x.nombre]), 'Ninguna')}
          ${ec ? `<label class="campo">Etapa<select data-ent-b="etapa">${ec.etapas.map(e => opcion(String(e.n), e.n + ' · ' + e.nombre, f.etapa)).join('')}</select></label>` : ''}</div>
        ${abierto}
        <h2 style="font-size:14px">Planes modelo <span class="ent-pill">${lista.length === 18 ? 'primeros 18 · afiná los filtros' : lista.length}</span></h2>
        ${lista.map((x, i) => `<div class="ent-plan-item"><span><b>${esc(x.titulo)}</b><br><span class="ent-meta">${x.etiquetas.slice(3).map(esc).join(' · ')}</span></span>
          <button class="boton claro" data-accion="ent-bib-ver" data-i="${i}">Ver</button></div>`).join('') || '<p class="ent-aclara">No hay planes con esa combinación.</p>'}`;
    }


    // ---------- Elegir según la necesidad ----------
    // El profe cuenta qué necesita el socio; la IA (con una consulta corta) o un criterio por palabras elige condición, etapa, deporte y qué sesión va cada día,
    // y la biblioteca arma el plan. La IA no escribe sesiones: por eso es rápido y casi no gasta cuota.
    const ORIGEN_NEC = { ia: '🤖 Elegido por la IA', reglas: '📋 Elegido por palabras clave, sin IA', catalogo: '📚 Del catálogo' };
    function textoNec() {
      const n = S.bib.nec, a = atl(S.form.atletaId);
      return n.texto === null ? [a && a.lesiones, a && a.notas].filter(Boolean).join('. ') : n.texto;
    }
    function perfilNec() {
      const a = atl(S.form.atletaId), n = S.bib.nec;
      return { texto: textoNec(), deporte: a ? a.dep : '', nivel: nivelDe(a && a.nivel) || '', edad: a && a.fnac ? M.edad(a.fnac) : 0, dias: n.dias, semanas: n.semanas };
    }
    function elegidoNec(B) {
      const n = S.bib.nec, sel = n.sel;
      if (!sel) return '';
      const o = sel.opciones, fa = B.facetas(), ec = fa.condiciones.find(x => x.id === o.condicion), nombres = {};
      B.piezas().forEach(x => { nombres[x.id] = x.nombre; });
      const dias = o.preferidas.some(l => l.length) ? '<p class="ent-aclara"><b>Sesiones elegidas:</b> ' + o.preferidas.map((l, i) => l.length ? 'Día ' + String.fromCharCode(65 + i) + ': ' + l.map(x => esc(nombres[x] || x)).join(' o ') : '').filter(Boolean).join(' · ') + '. Si alguna no es segura para la etapa, la biblioteca elige otra.</p>' : '';
      const campo = (k, t, ops, v) => `<label class="campo">${t}<select data-ent-n="${k}">${ops.map(([x, y]) => opcion(x, y, v)).join('')}</select></label>`;
      return `<div class="ent-caja" id="ent-nec-elegido"><h2 style="margin-top:0">Plan elegido <span class="ent-pill ok">${ORIGEN_NEC[sel.origen] || ''}</span></h2>
        ${sel.motivo ? `<p>${esc(sel.motivo)}</p>` : ''}${dias}
        <div class="ent-grid">
          ${campo('condicion', 'Condición o lesión', [['', 'Ninguna']].concat(fa.condiciones.map(x => [x.id, x.nombre])), o.condicion)}
          ${ec ? campo('etapa', 'Etapa', ec.etapas.map(e => [String(e.n), e.n + ' · ' + e.nombre]), String(o.etapa)) : ''}
          ${campo('deporte', 'Deporte', fa.deportes.map(x => [x, x]), o.deporte)}
          ${campo('nivel', 'Nivel', fa.niveles.map(x => [x, x]), o.nivel)}
          ${campo('dias', 'Días por semana', [2, 3, 4, 5, 6, 7].map(x => [String(x), String(x)]), String(o.dias))}
          ${campo('semanas', 'Semanas', [4, 6, 8, 12, 16].map(x => [String(x), String(x)]), String(o.semanas))}
        </div><p class="ent-aclara">Cambiá lo que haga falta: el plan se vuelve a armar al instante. Se recomienda personalizarlo después al menos un 30%.</p></div>`;
    }
    function contenidoNecesidad(B) {
      const n = S.bib.nec, ocupado = n.estado === 'pensando', hay = !!S.form.atletaId, a0 = atl(S.form.atletaId), t0 = textoNec().trim();
      const guardable = !!a0;
      const cat = B.catalogo().map(c => `<details style="margin:6px 0"${S.bib.abierta === c.id ? ' open' : ''}><summary><b>${esc(c.nombre)}</b> <span class="ent-meta">${esc(c.zona)}</span></summary>
        <p class="ent-aclara">${esc(c.resumen)}</p>
        ${c.etapas.map(e => `<div style="margin:8px 0"><b>Etapa ${e.n} · ${esc(e.nombre)}</b><br><span class="ent-meta">${esc(e.dice)}${e.previa ? ' Para pasar a esta etapa: ' + esc(e.previa) : ''}</span>
          <div class="ent-fila" style="margin-top:4px">${B.estilosDe(c.id, e.n).map(x => `<button class="chip" title="${esc(x.dice)}" data-accion="ent-nec-plant" data-c="${esc(c.id)}" data-e="${e.n}" data-s="${esc(x.id)}">${esc(x.nombre)}</button>`).join('')}</div>
          <details style="margin-top:2px"><summary class="ent-meta">Armar por deporte</summary><div class="ent-fila" style="margin-top:4px">${B.DEPORTES.map(d => `<button class="chip" data-accion="ent-nec-ver" data-c="${esc(c.id)}" data-e="${e.n}" data-d="${esc(d)}">${esc(d)}</button>`).join('')}</div></details></div>`).join('')}</details>`).join('');
      const pl = S.bib.plant;
      return `<div class="ent-caja"><label class="campo ancho">Qué necesita este socio
          <textarea data-ent-nq="texto" rows="3" maxlength="500" placeholder="Ej: operado de menisco hace 3 semanas, juega al rugby y quiere volver a la cancha">${esc(textoNec())}</textarea></label>
        <div class="ent-grid" style="margin-top:8px">
          <label class="campo">Días por semana<select data-ent-nq="dias">${opcion('', 'Que lo decida el sistema', n.dias)}${[2, 3, 4, 5, 6].map(x => opcion(String(x), x, n.dias)).join('')}</select></label>
          <label class="campo">Semanas<select data-ent-nq="semanas">${opcion('', 'Que lo decida el sistema', n.semanas)}${[4, 6, 8, 12].map(x => opcion(String(x), x, n.semanas)).join('')}</select></label>
        </div>
        <div class="botones" style="margin-top:10px"><button class="boton verde" data-accion="ent-nec-elegir"${ocupado ? ' disabled' : ''}>🤖 Elegir el plan con IA</button>
          <button class="boton claro" data-accion="ent-nec-reglas"${ocupado ? ' disabled' : ''} title="No usa IA: busca palabras como menisco, rótula, aquiles, esguince…">📋 Elegir sin IA</button>
          ${guardable ? '<button class="boton claro" data-accion="ent-nec-ficha" title="Suma este texto al historial de lesiones del socio, para todo el equipo">💾 Guardar en la ficha</button>' : ''}</div>
        ${hay ? '<p class="ent-aclara">Lo que escribís queda guardado para este socio en este navegador. Si es una lesión o una cirugía, guardala en la ficha para que la vea todo el equipo.</p>' : ''}
        <p class="ent-aclara">La IA <b>no escribe</b> el plan: elige de la biblioteca qué condición, etapa y sesiones corresponden, con una sola consulta corta. El plan sale armado al instante y siempre respeta lo que hay que evitar en cada etapa. No se le envía el nombre del socio.</p>
        ${ocupado ? `<div class="ent-prog" role="status"><span id="ent-nec-msg">${esc(n.msg || 'Consultando a la IA…')}</span></div>` : n.msg ? `<div class="ent-aviso">${esc(n.msg)}</div>` : ''}</div>
        ${elegidoNec(B)}${bloqueAbierto(B)}
        <h2 style="font-size:14px">Plantillas por lesión o condición</h2>
        <p class="ent-aclara">Cada etapa trae plantillas ya armadas: elegí cuántas semanas y cómo se mide, y tocá el estilo (todo caminando, todo en bici, alternado, variada, para la casa…). Sale al instante y después se personaliza. Cada etapa se habilita por criterios, no por fecha; los criterios están debajo de cada etapa.</p>
        <div class="ent-grid">
          <label class="campo">Semanas<select data-ent-np="semanas">${[4, 6, 8, 12, 16].map(x => opcion(String(x), x, pl.semanas)).join('')}</select></label>
          <label class="campo">Cómo se mide<select data-ent-np="medicion">${Object.keys(B.MEDICIONES).map(k => opcion(k, B.MEDICIONES[k], pl.medicion)).join('')}</select></label>
        </div>${cat}`;
    }

    // Modelos de cancha (fútbol y rugby): solo correr, con los recorridos dibujados
    function contenidoCampo() {
      const K = raiz.PulsoCampo, b = S.bib, f = b.campo;
      if (!K) return '<p class="ent-aclara">Cargando…</p>';
      const sel = (k, titulo, ops, todos) => `<label class="campo">${titulo}<select data-ent-c="${k}">${todos ? opcion('', todos, f[k]) : ''}${ops.map(([v, t]) => opcion(v, t, f[k])).join('')}</select></label>`;
      const lista = K.listar(f);
      let abierto = '';
      if (b.campoSel) {
        const out = K.armar(b.campoSel), hay = !!S.form.atletaId, ficha = M.parsearFicha(out.txt);
        abierto = `<div class="ent-caja" id="ent-bib-abierto"><h2 style="margin-top:0">${esc(out.titulo)}</h2>
          <div class="ent-fila"><button class="boton verde" data-accion="ent-campo-usar"${hay ? '' : ' disabled'}>Usar con este socio</button><button class="chip" data-accion="ent-campo-cerrar">Cerrar</button></div>
          ${hay ? '' : '<div class="ent-aviso">Elegí un socio arriba: el plan se guarda en su ficha y ahí se personaliza.</div>'}
          ${panelProfe(out)}<div class="ent-plan"><div id="ent-plan">${ficha ? M.renderFicha(ficha) : ''}</div></div></div>`;
      }
      const modo = (v, t) => `<button class="chip" aria-pressed="${b.propio === v}" data-accion="ent-arm-modo" data-p="${v ? 1 : ''}">${t}</button>`;
      const modos = `<div class="ent-fila" style="margin:0 0 10px">${modo(false, 'Modelos listos')}${modo(true, 'Armar a mi manera')}</div>`;
      if (b.propio) return modos + contenidoArmador(K);
      return modos + `<div class="ent-grid">
          ${sel('deporte', 'Deporte', K.DEPORTES.map(x => [x, x]), 'Todos')}${sel('foco', 'Qué trabaja', K.FOCOS, 'Todo')}${sel('nivel', 'Nivel', K.NIVELES.map(x => [x, x]), 'Todos')}
          ${sel('dias', 'Días por semana', K.DIAS.map(x => [x, x]))}${sel('semanas', 'Semanas', K.SEMANAS.map(x => [x, x]))}</div>
        ${abierto}
        <h2 style="font-size:14px">Modelos de cancha <span class="ent-pill">${lista.length}</span></h2>
        ${lista.map((x, i) => `<div class="ent-plan-item"><span><b>${esc(x.titulo)}</b></span><button class="boton claro" data-accion="ent-campo-ver" data-i="${i}">Ver</button></div>`).join('') || '<p class="ent-aclara">No hay planes con esa combinación.</p>'}`;
    }

    // El armador: se elige una forma, se cambian distancias y ángulos viendo el dibujo, y se agrega al día
    function dibujoArm(K) {
      const r = S.bib.arm.borr;
      if (!r) return '';
      const d = K.dibujo(r, 0, false);
      return M.htmlRecorridos([d]) + `<p class="ent-aclara">${d.metros} m en total${d.giros ? ' · ' + d.giros + ' cambios de dirección' : ''} · unos ${d.min} min</p>`;
    }
    function contenidoArmador(K) {
      const a = S.bib.arm, dias = Number(a.dias), s = a.sesiones[a.dia];
      const elegir = (k, titulo, ops, v, extra) => `<label class="campo">${titulo}<select data-ent-arm="${k}"${extra || ''}>${ops.map(([x, t]) => opcion(x, t, v)).join('')}</select></label>`;
      const escribir = (k, titulo, v, extra) => `<label class="campo">${titulo}<input data-ent-arm="${k}" value="${esc(v)}" ${extra || ''}></label>`;
      const numero = (k, titulo, v, min, max) => escribir(k, titulo, v, `type="number" inputmode="numeric" min="${min}" max="${max}"`);
      const giros = [[0, 'Sigue derecho']].concat(...K.GIROS.filter(g => g).map(g => (g === 180 ? [[180, 'Media vuelta (180°)']] : [[g, g + '° a la derecha'], [-g, g + '° a la izquierda']])));
      const r = a.borr;
      const editor = !r ? '' : `
        <div class="ent-ficha ent-arm-dibujo" id="ent-arm-dibujo">${dibujoArm(K)}</div>
        <p class="ent-aclara">Cada tramo es una línea del dibujo. «Al final» es lo que hace al terminar ese tramo (el giro del último tramo no se dibuja).</p>
        ${r.tramos.map((t, i) => `<div class="ent-tramo">
          ${elegir('t.' + i + '.tipo', 'Tramo ' + (i + 1), K.TIPOS, t.tipo)}
          ${numero('t.' + i + '.m', 'Metros', t.m, 1, 200)}
          ${numero('t.' + i + '.pct', 'Velocidad %', t.pct, 0, 100)}
          ${elegir('t.' + i + '.giro', t.curva ? 'Cuánto dobla' : 'Al final', giros, t.giro)}
          ${elegir('t.' + i + '.curva', 'Forma', [['', 'Recto'], ['1', 'En curva']], t.curva ? '1' : '')}
          ${r.tramos.length > 1 ? `<button class="chip" data-accion="ent-arm-sin-tramo" data-i="${i}">Sacar tramo ${i + 1}</button>` : ''}</div>`).join('')}
        <div class="ent-fila"><button class="chip" data-accion="ent-arm-mas"${r.tramos.length >= K.MAX_TRAMOS ? ' disabled' : ''}>+ Otro tramo</button><button class="chip" data-accion="ent-arm-espejo">Cambiar de lado</button></div>
        <div class="ent-grid" style="margin-top:10px">
          ${escribir('r.titulo', 'Nombre del recorrido', r.titulo, 'maxlength="60"')}
          ${numero('r.series', 'Series', r.series, 1, 10)}
          ${numero('r.reps', 'Repeticiones', r.reps, 1, 30)}
          ${elegir('r.lados', 'Repetir en espejo', [[1, 'No'], [2, 'Sí, para los dos lados']], r.lados)}
          ${escribir('r.pausa', 'Pausa', r.pausa, 'maxlength="40"')}
          ${escribir('r.nota', 'Indicación para el socio (opcional)', r.nota, 'maxlength="200"')}</div>
        <div class="ent-fila" style="margin-top:10px"><button class="boton verde" data-accion="ent-arm-agregar">${a.edit === null ? 'Agregar al día ' + 'ABC'[a.dia] : 'Guardar el cambio'}</button><button class="chip" data-accion="ent-arm-descartar">Descartar</button></div>`;
      let plan = '';
      if (a.ver) {
        try {
          const out = K.armarPropio(a), ficha = M.parsearFicha(out.txt), hay = !!S.form.atletaId;
          plan = `<div class="ent-caja" id="ent-bib-abierto"><h2 style="margin-top:0">${esc(out.titulo)}</h2>
            <div class="ent-fila"><button class="boton verde" data-accion="ent-arm-usar"${hay ? '' : ' disabled'}>Usar con este socio</button><button class="chip" data-accion="ent-arm-cerrar">Cerrar</button></div>
            ${hay ? '' : '<div class="ent-aviso">Elegí un socio arriba: el plan se guarda en su ficha.</div>'}
            <div class="ent-plan"><div id="ent-plan">${ficha ? M.renderFicha(ficha) : ''}</div></div></div>`;
        } catch (e) { plan = `<div class="ent-aviso" id="ent-bib-abierto">${esc(e.message)}</div>`; }
      }
      return `<div class="ent-grid">
          ${escribir('nombre', 'Nombre del plan (opcional)', a.nombre, 'maxlength="80" placeholder="Ej: Cambios de dirección, delanteros"')}
          ${elegir('deporte', 'Deporte', K.DEPORTES.map(x => [x, x]), a.deporte)}
          ${elegir('dias', 'Días por semana', [1, 2, 3].map(x => [x, x]), a.dias)}
          ${elegir('semanas', 'Semanas', [1, 2, 4, 6, 8].map(x => [x, x]), a.semanas)}
          ${elegir('sube', 'Semana a semana', [['si', 'Subir la velocidad de a poco'], ['no', 'Todas iguales']], a.sube)}</div>
        <h2>1 · Elegí el día</h2>
        <div class="ent-fila">${Array.from({ length: dias }, (_, i) => `<button class="chip" aria-pressed="${a.dia === i}" data-accion="ent-arm-dia" data-i="${i}">Día ${'ABC'[i]} (${a.sesiones[i].recs.length})</button>`).join('')}</div>
        ${s.recs.map((x, i) => `<div class="ent-plan-item"><span><b>${esc(x.titulo)}</b><br><span class="ent-meta">${esc(K.dibujo(x, 0, false).dosis)} · ${K.dibujo(x, 0, false).metros} m</span></span>
          <span class="ent-fila"><button class="chip" data-accion="ent-arm-editar" data-i="${i}">Cambiar</button><button class="chip" data-accion="ent-arm-quitar" data-i="${i}">Quitar</button></span></div>`).join('') || '<p class="ent-aclara">Este día todavía no tiene recorridos.</p>'}
        <div class="ent-grid" style="margin-top:8px">
          ${escribir('s.nombre', 'Nombre del día (opcional)', s.nombre, 'maxlength="60"')}
          ${elegir('s.extra', 'Además de los recorridos', K.EXTRAS, s.extra)}
          ${s.extra ? numero('s.extraMin', 'Minutos de ese bloque', s.extraMin, 5, 60) : ''}</div>
        <h2>2 · Dibujá un recorrido</h2>
        <div class="ent-fila">${K.FORMAS.map(([id, t]) => `<button class="chip" aria-pressed="${!!r && r.forma === id}" data-accion="ent-arm-forma" data-p="${id}">${t}</button>`).join('')}</div>
        ${editor}
        <h2>3 · Armá el plan</h2>
        <div class="ent-fila"><button class="boton verde" data-accion="ent-arm-ver">Ver el plan</button><button class="chip" data-accion="ent-arm-limpiar">Empezar de nuevo</button></div>
        ${plan}`;
    }
    function accionArmador(a, el) {
      const K = raiz.PulsoCampo, arm = S.bib.arm, s = arm.sesiones[arm.dia], i = Number(el.dataset.i);
      const copia = x => JSON.parse(JSON.stringify(x));
      if (a === 'ent-arm-modo') { S.bib.propio = !!el.dataset.p; S.bib.campoSel = null; }
      else if (a === 'ent-arm-dia') { arm.dia = i; arm.edit = null; }
      else if (a === 'ent-arm-forma') arm.borr = K.nuevoRec(el.dataset.p);
      else if (a === 'ent-arm-mas') K.sumarTramo(arm.borr);
      else if (a === 'ent-arm-sin-tramo') arm.borr.tramos.splice(i, 1);
      else if (a === 'ent-arm-espejo') K.espejar(arm.borr);
      else if (a === 'ent-arm-descartar') { arm.borr = null; arm.edit = null; }
      else if (a === 'ent-arm-agregar') {
        if (arm.edit === null && s.recs.length >= 8) { c.aviso('Hasta 8 recorridos por día.'); return; }
        if (arm.edit === null) s.recs.push(arm.borr); else s.recs[arm.edit] = arm.borr;
        arm.borr = null; arm.edit = null;
      }
      else if (a === 'ent-arm-editar') { arm.borr = copia(s.recs[i]); arm.edit = i; }
      else if (a === 'ent-arm-quitar') { s.recs.splice(i, 1); arm.borr = null; arm.edit = null; }
      else if (a === 'ent-arm-ver') arm.ver = true;
      else if (a === 'ent-arm-cerrar') arm.ver = false;
      else if (a === 'ent-arm-limpiar') S.bib.arm = armVacio();
      c.recargar();
      if (a === 'ent-arm-ver') setTimeout(() => { const n = raiz.document.getElementById('ent-bib-abierto'); if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
    }
    // Lo que se escribe en el armador se guarda y solo se vuelve a hacer el dibujo (así no se pierde el foco)
    function cambioArmador(t, confirmado) {
      const arm = S.bib.arm, p = t.dataset.entArm.split('.'), v = t.value;
      if (p[0] === 't') { const x = arm.borr && arm.borr.tramos[Number(p[1])]; if (!x) return; x[p[2]] = p[2] === 'curva' ? !!v : p[2] === 'giro' ? Number(v) : v; }
      else if (p[0] === 'r') { if (!arm.borr) return; arm.borr[p[1]] = v; }
      else if (p[0] === 's') arm.sesiones[arm.dia][p[1]] = v;
      else { arm[p[0]] = v; if (p[0] === 'dias') { arm.dia = Math.min(arm.dia, Number(v) - 1); arm.edit = null; } }
      if (confirmado && t.tagName === 'SELECT' && (p[0] === 'dias' || p[1] === 'extra' || p[2] === 'curva')) { c.recargar(); return; }
      const n = raiz.document.getElementById('ent-arm-dibujo');
      if (n && (p[0] === 't' || p[0] === 'r')) n.innerHTML = dibujoArm(raiz.PulsoCampo);
    }

    function vistaBiblio() {
      const B = raiz.PulsoBiblioteca, b = S.bib, h = S.hechos;
      const pestana = (id, t) => `<button class="chip" aria-pressed="${b.fuente === id}" data-accion="ent-bib-fuente" data-p="${id}">${t}</button>`;
      const cuerpo = b.fuente === 'necesidad' ? (B ? contenidoNecesidad(B) : '<p class="ent-aclara">Cargando la biblioteca…</p>') : b.fuente === 'campo' ? contenidoCampo() : b.fuente === 'equipo' ? contenidoFuente('equipo') : b.fuente === 'dinamico' ? contenidoFuente('club') : (B ? contenidoAlgoritmo(B) : '<p class="ent-aclara">Cargando la biblioteca…</p>');
      return `<div class="ent-barra"><button class="boton claro" data-accion="ent-lista">← Atletas</button></div>
        <h1 class="titulo">Biblioteca de planes</h1>
        <p class="ent-aclara">Planes modelo para correr, trail, bici, natación, caminata y cancha (fútbol y rugby), ordenados por fase, nivel, objetivo y desnivel. Son un punto de partida: se usan con un socio y se personalizan (se recomienda cambiar al menos un 30%). Los de condiciones o lesiones apoyan el trabajo de kinesiología y no lo reemplazan.</p>
        <div class="ent-caja"><label class="campo ancho">Para qué socio<select data-ent="atletaId"><option value="">— Elegí un socio para guardar el plan en su ficha —</option>${S.atletas.map(x => opcion(x.id, x.nombre + ' · ' + (x.dep || ''), S.form.atletaId)).join('')}</select></label></div>
        <div class="ent-fila" style="margin:8px 0">${pestana('necesidad', '🎯 Según la necesidad')}${pestana('algoritmo', 'Planes modelo')}${pestana('campo', 'Fútbol y rugby (cancha)')}${pestana('dinamico', 'Running dinámico (A, B, C)')}${pestana('equipo', 'Del equipo' + (h.plantillas ? ' (' + h.plantillas.length + ')' : ''))}</div>${cuerpo}`;
    }

    function vistaGenerador() {
      if (S.edicion && S.edicion.destino === 'gen') return vistaEditor();
      const g = S.gen;
      let cuerpo = '';
      if (g.estado === 'generando') cuerpo = `<div class="ent-prog" role="status"><span id="ent-prog">${esc(g.progreso || 'Generando…')}</span><small>Puede tardar uno o dos minutos. Podés ir a otra pestaña: el plan queda esperándote acá.</small></div>`;
      else if (g.estado === 'error') cuerpo = `<div class="ent-alerta" role="alert">${esc(g.mensaje)}</div>`;
      else if (g.estado === 'listo') {
        const r = g.r;
        cuerpo = `${r.parcial ? `<div class="ent-alerta" role="alert">Plan incompleto (${r.semanas} semanas): ${esc(r.error ? r.error.message : '')}</div>` : ''}
          ${g.guardado ? `<div class="ent-aviso" style="background:var(--verde-claro);color:var(--verde-texto)">✅ Guardado en la ficha de ${esc(r.a ? r.a.nombre : '')}.</div>` : g.errGuardar ? `<div class="ent-alerta">No se pudo guardar en la ficha: ${esc(g.errGuardar)} <button class="boton claro" data-accion="ent-guardar-gen">Reintentar</button></div>` : !r.aid ? '<div class="ent-aviso">Plan sin atleta: no se guardó en ninguna ficha. Imprimilo o copialo ahora.</div>' : ''}
          ${acciones(g.guardado ? g.guardado.id : '', true, false, true)}<div class="ent-plan"><div id="ent-plan">${r.revision || ''}${r.html}</div></div>`;
      }
      const x = atl(S.form.atletaId);
      return `<div class="ent-barra"><button class="boton claro" data-accion="ent-lista">← Atletas</button>${x ? `<button class="boton claro" data-accion="ent-abrir" data-id="${esc(x.id)}">← ${esc(x.nombre)}</button>` : ''}</div><h1 class="titulo">Generar un plan</h1>${vistaFormGen()}${cuerpo}`;
    }

    function vistaPlan() {
      if (S.edicion && S.edicion.destino === 'plan') return vistaEditor();
      const p = S.plan, a = atl(p.atleta_id);
      const f = M.fichaFlexible(p.txt);   // un plan guardado con otro formato se dibuja igual, con el diseño de siempre
      const html = f ? M.renderFicha(f) : M.mdToHtml(p.txt);
      const puedeBorrar = esCoord() || p.por === nombre();
      return `<div class="ent-barra"><button class="boton claro" data-accion="ent-abrir" data-id="${esc(p.atleta_id)}">← ${esc(a ? a.nombre : 'Atleta')}</button></div>
        <h1 class="titulo">${esc(p.dep || 'Plan')}</h1>
        <p class="ent-meta">${esc(p.obj || '')} · ${esc(String(p.fecha).split('-').reverse().join('/'))} · ${esc(p.por || '')}</p>
        ${p.bib ? infoBib(p) : ''}
        ${p.plantilla ? `<p><span class="ent-pill ok">⭐ Plantilla del equipo: ${esc(p.plantilla)}</span> ${esCoord() || p.por === nombre() || p.plantilla_por === nombre() ? '<button class="chip" data-accion="ent-plantilla-quitar">Quitar de plantillas</button>' : ''}</p>` : ''}
        ${S.editarTexto ? `<form data-form="ent-plan-txt"><textarea name="txt" rows="22" maxlength="45000" style="width:100%;padding:10px;border:1.5px solid var(--linea);border-radius:8px;background:var(--hoja);font:13px/1.5 monospace">${esc(p.txt)}</textarea>
          <p class="ent-aclara">El plan se guarda como texto con el formato de líneas (DIA | A | …). Cambiá lo que haga falta y guardá.</p><div class="botones"><button class="boton verde">Guardar cambios</button><button type="button" class="boton claro" data-accion="ent-cancelar-texto">Cancelar</button></div></form>`
        : `${acciones(p.id, !p.plantilla, puedeBorrar)}<div class="ent-plan"><div id="ent-plan">${html}</div></div>`}`;
    }

    function vista() {
      verificarDueno();
      if (S.edicion && !((S.edicion.destino === 'plan' && S.v === 'plan') || (S.edicion.destino === 'gen' && S.v === 'gen'))) S.edicion = null;   // el editor solo vive en la pantalla del plan
      if (!S.listo) return '<div class="cargando">Cargando…</div>';
      const cuerpo = S.v === 'biblio' ? vistaBiblio() : S.v === 'move' ? vistaMove() : S.v === 'editar' ? vistaEditar() : S.v === 'ficha' ? vistaFicha() : S.v === 'gen' ? vistaGenerador() : S.v === 'plan' && S.plan ? vistaPlan() : vistaLista();
      return `<section class="ent">${cuerpo}</section>`;
    }

    // ---------- Generar ----------

    async function asegurarModelo(forzar) {
      if (S.modeloListo && !forzar) return;
      try {
        const r = await cliente.llamar('entr_ia', { ruta: 'models' });
        if (r.estado === 200) {
          const ids = (JSON.parse(r.cuerpo).data || []).map(m => m.id).filter(id => id && !M.GROQ_MODEL_EXCLUDE.test(id)).sort();
          if (ids.length) { M.usarModelo(M.elegirModelo(ids)); S.modeloListo = true; }
        }
      } catch (e) { /* si no se puede pedir la lista, se usa el modelo de siempre y el error real sale al generar */ }
    }

    // Cómo se cuenta el esfuerzo para la IA: las cuatro referencias ya calculadas (con las pulsaciones de esta persona)
    function esfuerzoParaIA(f) {
      const B = raiz.PulsoBiblioteca;
      if (!f.medida || !B) return null;
      const o = opcionesBib(f);
      return { medida: f.medida, niveles: B.escalaEsfuerzo(f.medida, o.fcMax).map(x => [x.nombre, x.texto]), monitoreo: f.medida === 'fc' ? 'esfuerzo percibido de 0 a 10, prueba del habla y pulsaciones' : 'esfuerzo percibido de 0 a 10 y prueba del habla' };
    }

    function parametros(modo, planActual) {
      const f = S.form, a = atl(f.atletaId);
      return { atletaId: f.atletaId, atleta: a || null, dep: f.dep, dep2: f.dep2, otras: f.otras.slice(), pasos: f.pasos, esfuerzo: esfuerzoParaIA(f), obj: f.obj, dias: f.dias, sem: f.sem, mon: f.mon, notas: f.notas, fechaEvento: f.fechaEvento,
        posicion: f.posicion, temporada: f.temporada, fondoDia: f.fondoDia, ctx: { lugares: canon(LUGARES, f.lugares), material: canon(MATERIAL, f.material) },
        planActual: planActual || '', lesion: { detalle: f.lesionDetalle, nivel: f.lesionNivel }, kb: { plans: [], refs: [] } };
    }


    // Elige el plan: con una consulta corta a la IA o, si no hay IA o no contesta, por palabras. Siempre termina con un plan elegido.
    async function elegirPlan(conIA) {
      const n = S.bib.nec, mio = verificarDueno();
      try { await cargarBib(); } catch (e) { c.falla(e); return; }
      const B = raiz.PulsoBiblioteca, perfil = perfilNec();
      if (perfil.texto.trim().length < 3) { n.msg = 'Contá qué necesita el socio: una lesión, el deporte o lo que quiere lograr.'; c.recargar(); return; }
      let res = null, aviso = '';
      if (conIA) {
        n.estado = 'pensando'; n.msg = 'Consultando a la IA…'; c.recargar();
        try {
          await asegurarModelo(false);
          const H = { progreso: m => { n.msg = m; const x = raiz.document.getElementById('ent-nec-msg'); if (x) x.textContent = m; }, llamarIA: (ruta, cuerpo) => cliente.llamar('entr_ia', { ruta: ruta, cuerpo: cuerpo }) };
          res = B.interpretarSeleccion(await M.consultarIA(H, B.mensajesSeleccion(perfil), 700), perfil);
          if (!res) aviso = 'La IA no devolvió una elección que se pueda usar: se eligió por palabras clave.';
        } catch (e) { aviso = (e.message || 'No se pudo consultar a la IA.') + ' Se eligió por palabras clave.'; }
      }
      if (verificarDueno() !== mio) return;
      if (!res) res = B.recomendar(perfil);
      n.estado = 'libre'; n.msg = aviso; n.sel = res; S.bib.sel = res.opciones; S.bib.seed = 0;
      c.recargar();
      setTimeout(() => { const x = raiz.document.getElementById('ent-nec-elegido'); if (x && x.scrollIntoView) x.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
    }
    // El profe corrige lo elegido: el plan se arma de nuevo con lo que cambió
    function editarNec(k, v) {
      const B = raiz.PulsoBiblioteca, n = S.bib.nec;
      if (!B || !n.sel) return;
      const o = n.sel.opciones;
      let nuevo;
      if (k === 'condicion') nuevo = B.opcionesDe(v, 1, o.deporte, { nivel: o.nivel });
      else if (k === 'etapa') nuevo = B.opcionesDe(o.condicion, Number(v), o.deporte, { nivel: o.nivel });
      else if (k === 'deporte') nuevo = B.normalizar(Object.assign({}, o, { deporte: v, preferidas: [], agenda: [] }));
      else nuevo = B.normalizar(Object.assign({}, o, { [k]: v }));
      n.sel = Object.assign({}, n.sel, { opciones: nuevo }); S.bib.sel = nuevo; c.recargar();
    }

    function fallaGen(mensaje) { S.gen = { estado: 'error', mensaje: mensaje }; c.recargar(); }

    // El plan sale de la biblioteca (o del plan combinado) en el momento, sin tocar la IA
    async function armarSinIA(ruta) {
      const mio = verificarDueno(), f = S.form;
      try { await cargarBib(); if (ruta === 'mix') await cargarPlantillasJs(); } catch (e) { fallaGen(e.message); return; }
      if (verificarDueno() !== mio) return;
      if (ruta === 'mix') {
        const o = opcionesBib(f), nombres = { caminata: 'caminata', bici: 'bici', trote: 'trote suave' };
        const acts = [ACT_DE_DEP[f.dep]].concat(f.otras.map(x => ACT_DE_OTRA[x]), f.dep2 ? [ACT_DE_DEP[f.dep2]] : []).filter((x, i, l) => x && l.indexOf(x) === i);
        const out = raiz.PulsoPlantillas.armarMix({ nivel: o.nivel === 'Principiante' ? 'Principiante' : 'Intermedio', dias: o.dias, semanas: o.semanas, pasos: o.pasos, actividades: acts });
        mostrarHecho(out.txt, f.dep, f.obj + ' · ' + acts.map(x => nombres[x]).join(' + '), '<div class="no-print ent-aviso"><b>Plan combinado armado sin IA.</b> Revisá que sirva para este socio (nivel, salud, lesiones) y personalizalo al menos un 30%.'
          + (o.semanas > 12 ? ' El combinado se arma hasta 12 semanas.' : '') + '</div>');
      } else {
        const out = raiz.PulsoBiblioteca.armar(opcionesBib(f));
        mostrarHecho(out.txt, f.dep, f.obj, avisoBib(out), JSON.stringify(out.opciones));
      }
      await guardarGenerado();
      if (verificarDueno() !== mio) return;
      c.recargar(); escrolearAlPlan();
    }

    async function generar(modo) {
      if (S.gen.estado === 'generando') return;
      const forzarIA = modo === 'nuevo-ia';
      if (forzarIA) modo = 'nuevo';
      const mio = verificarDueno();
      const fallo = m => { if (verificarDueno() === mio) fallaGen(m); };   // un error que llega cuando ya entró otra persona no se le muestra a ella
      const f = S.form;
      if (modo === 'lesion') {
        if (f.lesionDetalle.trim().length < 3) { fallo('Contá qué le duele o qué lesión tiene.'); return; }
        const a1 = atl(f.atletaId);
        irANecesidad('Para una lesión el plan se arma por etapas, con criterios para pasar a la siguiente. Revisá el texto y elegí el plan.', [f.lesionDetalle.trim(), a1 && a1.lesiones].filter(Boolean).join('. '));
        return;
      }
      if (!f.condicion) {
        // del historial solo cuentan las lesiones que pueden seguir vigentes: una con año de hace dos o más (por ejemplo «esguince (2024)») ya pasó
        const anio = new Date().getFullYear(), vigentes = String((atl(f.atletaId) || {}).lesiones || '').split(/[.;\n]+/).filter(x => { const y = (/\b(19|20)\d{2}\b/.exec(x) || [])[0]; return !y || Number(y) > anio - 2; }).join('. ');
        const a0 = atl(f.atletaId), txt = [vigentes, f.notas].filter(Boolean).join('. ');
        if (txt.trim().length >= 3) {
          try { await cargarBib(); } catch (e) { /* si la biblioteca no carga, sigue como antes */ }
          const B0 = raiz.PulsoBiblioteca, det = B0 ? B0.recomendar({ texto: txt, deporte: a0 && a0.dep }).opciones.condicion : '';
          if (det && det !== 'retorno') {
            const nombre = (B0.facetas().condiciones.find(x => x.id === det) || {}).nombre || det;
            irANecesidad('En la ficha figura una lesión o una cirugía («' + nombre + '»). Un plan hecho por la IA no la tiene en cuenta: acá se arma por etapas, con criterios para avanzar. Revisá lo que dice la ficha y elegí el plan.', null);
            return;
          }
        }
      }
      if (!f.obj) { fallo('Elegí un objetivo antes de generar.'); return; }
      if (modo === 'nuevo' && !forzarIA) {
        const ruta = rutaDe(f);
        if (ruta === 'agenda-y-otras') { fallo('Elegí una sola forma de combinar: qué hacés cada día, o «También hace». Las dos juntas no.'); return; }
        if (ruta === 'agenda-deporte') { fallo('Para elegir qué hacer cada día, el deporte principal tiene que ser correr, trail, bici, natación o caminata.'); return; }
        if (ruta === 'condicion-varias') { fallo('Con una condición o lesión se arma un deporte por vez: sacá las actividades que se suman, o dejá la condición en «Ninguna».'); return; }
        if (ruta === 'ia' && f.condicion) { fallo('Para una condición o lesión la biblioteca necesita un deporte de resistencia: correr, trail, bici, natación o caminata. Elegí uno de esos deportes o dejá la condición en «Ninguna».'); return; }
        if (ruta !== 'ia') { await armarSinIA(ruta); return; }
      }
      let planActual = '';
      if (modo === 'evolucionar' || modo === 'lesion') {
        if (!f.atletaId) { fallo('Elegí un atleta: el plan nuevo sigue desde su último plan guardado.'); return; }
        try { if (S.planes[f.atletaId] === undefined) await cargarPlanes(f.atletaId); } catch (e) { fallo(e.message); return; }
        const ult = (S.planes[f.atletaId] || [])[0];
        if (!ult) { fallo('Este atleta todavía no tiene un plan guardado para seguir. Generá primero un plan nuevo.'); return; }
        planActual = ult.txt;
      }
      if (f.medida) { try { await cargarBib(); } catch (e) { fallo(e.message); return; } }   // las referencias de esfuerzo salen de la biblioteca
      S.gen = { estado: 'generando', progreso: 'Preparando…' };
      c.recargar();
      M.usarCabecera(LOGO, nombre(), LOGO_TEXTO);
      const H = { logo: LOGO, profe: nombre(),
        progreso: m => { if (verificarDueno() !== mio) return; S.gen.progreso = m; const n = raiz.document.getElementById('ent-prog'); if (n) n.textContent = m; },
        llamarIA: (ruta, cuerpo) => cliente.llamar('entr_ia', { ruta: ruta, cuerpo: cuerpo }) };
      await asegurarModelo(false);
      let r = null;
      for (let intento = 0; intento < 2 && !r; intento++) {
        try {
          r = await M.generar(modo, parametros(modo, planActual), H);
          if (r.vacio) { fallo('La IA devolvió una respuesta vacía. Probá de nuevo.'); return; }
        } catch (e) {
          // un modelo dado de baja se cambia solo por otro vigente y se reintenta una vez
          if (e.status === 404 && intento === 0) { await asegurarModelo(true); continue; }
          if (e.status === 401 || e.codigo === 'ia_sin_clave') { fallo(e.message); return; }
          fallo(e.message || 'No se pudo generar el plan.');
          return;
        }
      }
      if (verificarDueno() !== mio) return;   // la persona que lo pidió ya salió: el plan no se le muestra a otra
      S.gen = { estado: 'listo', r: r, guardado: null, errGuardar: '' };
      await guardarGenerado();
      if (verificarDueno() !== mio) return;
      c.recargar();
    }

    // El plan se guarda solo en la ficha del atleta, como texto
    async function guardarGenerado() {
      const g = S.gen, r = g.r;
      if (!r || !r.aid) return;
      try {
        const resp = await cliente.llamar('entr_plan_guardar', { atleta_id: r.aid, plan: { txt: r.txt, dep: r.dep, obj: r.obj, nivel: (r.a && r.a.nivel) || '', bib: r.bib || '' } });
        g.guardado = resp.plan; g.errGuardar = '';
        if (S.planes[r.aid] !== undefined) S.planes[r.aid].unshift(resp.plan);
        cargar().catch(() => {});
      } catch (e) { g.errGuardar = e.message; }
    }

    // ---------- Imprimir y compartir ----------

    function textoVisible() {
      const n = raiz.document.getElementById('ent-plan');
      if (!n) return '';
      const ocultos = Array.from(n.querySelectorAll('.no-print'));   // avisos y evidencia son del profe: no viajan en el texto del socio
      ocultos.forEach(x => { x.style.display = 'none'; });
      const t = n.innerText;
      ocultos.forEach(x => { x.style.display = ''; });
      return t;
    }

    function imprimir() {
      const n = raiz.document.getElementById('ent-plan');
      if (!n) return;
      const p = S.v === 'plan' ? S.plan : null;
      const a = p ? atl(p.atleta_id) : (S.gen.r && S.gen.r.a);
      const dep = p ? p.dep : S.gen.r.dep, obj = p ? p.obj : S.gen.r.obj;
      M.usarCabecera(LOGO, nombre(), LOGO_TEXTO);
      // la revisión automática es para el profe: no se imprime
      const cuerpo = n.cloneNode(true);
      cuerpo.querySelectorAll('.no-print').forEach(x => x.remove());
      const f = raiz.document.createElement('iframe');
      f.setAttribute('aria-hidden', 'true');
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      raiz.document.body.appendChild(f);
      const d = f.contentWindow.document;
      d.open();
      d.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Plan · ${esc(a ? a.nombre : '')}</title><style>${CSS_IMPRESION}</style></head><body><table class="hoja-imp"><thead><tr><td></td></tr></thead><tbody><tr><td>${M.cabeceraImpresion(a, dep, obj)}${cuerpo.innerHTML}</td></tr></tbody><tfoot><tr><td></td></tr></tfoot></table></body></html>`);
      d.close();
      // se imprime recién cuando cargaron los logos (con un tope, para no quedar esperando sin internet)
      const logos = Promise.all(Array.from(d.images).map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
      Promise.race([logos, new Promise(r => setTimeout(r, 4000))]).then(() => setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { c.aviso('No se pudo abrir la impresión.'); } setTimeout(() => f.remove(), 60000); }, 300));
    }

    async function copiar(txt, ok) {
      try { await raiz.navigator.clipboard.writeText(txt); c.aviso(ok); } catch (e) { c.aviso('No se pudo copiar. Seleccioná el texto y copialo a mano.'); }
    }

    // ---------- Acciones y formularios ----------

    async function accion(a, el) {
      verificarDueno();
      const id = el.dataset.id;
      try {
        if (a === 'ent-nuevo') { S.editar = {}; S.v = 'editar'; c.recargar(); }
        else if (a === 'ent-editar') { S.editar = Object.assign({}, atl(S.id)); S.v = 'editar'; c.recargar(); }
        else if (a === 'ent-cancelar') { S.v = S.id ? 'ficha' : 'lista'; c.recargar(); }
        else if (a === 'ent-lista') { S.v = 'lista'; S.id = null; S.avisoImport = null; c.recargar(); }
        else if (a === 'ent-move') {
          S.v = 'move'; S.move.q = ''; S.move.socios = []; c.recargar(); raiz.scrollTo(0, 0);
          await buscarMove('');   // trae el total y la fecha de los datos aunque todavía no se haya escrito nada
        }
        else if (a === 'ent-importar') {
          el.disabled = true;
          const r = await cliente.llamar('entr_atleta_importar', { socio_id: id });
          await cargar();
          S.id = r.atleta.id; S.v = 'ficha'; S.avisoImport = { id: r.atleta.id, lista: r.avisos }; S.planes[S.id] = S.planes[S.id] || [];
          c.recargar(); raiz.scrollTo(0, 0);
          c.aviso(r.ya_existia ? 'Ese socio ya tenía ficha: la abrí.' : '✅ Ficha armada con los datos de MOVE.');
        }
        else if (a === 'ent-abrir') {
          S.id = id; S.v = 'ficha'; S.plan = null; c.recargar(); raiz.scrollTo(0, 0);
          if (S.planes[id] === undefined) { await cargarPlanes(id); if (S.v === 'ficha' && S.id === id) c.recargar(); }
        }
        else if (a === 'ent-ir-generar') {
          S.v = 'gen'; S.gen = S.gen.estado === 'generando' ? S.gen : { estado: 'libre' };
          if ((id || '') !== S.form.atletaId) { S.form.otras = []; S.form.pasos = ''; S.form.agenda = []; S.form.pasosCam = ''; S.form.fcMax = ''; S.form.condicion = ''; S.form.etapa = '1'; }   // lo que se suma, los pasos, el día a día y la condición son de una persona: no se arrastran a otra
          if (id) prefill(id);
          c.recargar(); raiz.scrollTo(0, 0);
          cargarBib().then(() => c.recargar()).catch(() => {});
        }
        else if (a === 'ent-lesion-abrir') { S.lesionAbierta = !S.lesionAbierta; c.recargar(); }
        else if (a === 'ent-gen') await generar(el.dataset.modo);
        else if (a === 'ent-biblio') {
          S.v = 'biblio'; c.recargar(); raiz.scrollTo(0, 0);
          cargarBib().then(() => c.recargar()).catch(e => c.falla(e));
        }
        else if (a === 'ent-bib-fuente') {
          S.bib.fuente = el.dataset.p; S.bib.sel = null; c.recargar();
          if (S.bib.fuente === 'equipo') await recargarPlantillas();
          if (S.bib.fuente === 'campo') cargarCampo().then(() => c.recargar()).catch(e => c.falla(e));
          if (S.bib.fuente === 'dinamico') cargarClub().then(() => c.recargar()).catch(e => c.falla(e));
        }
        else if (a === 'ent-bib-ver') {
          const B = raiz.PulsoBiblioteca, f = S.bib.f;
          const l = B.listar({ deporte: f.deporte, nivel: f.nivel, fase: f.fase, objetivo: f.objetivo, desnivel: f.desnivel, dias: f.dias, semanas: f.semanas, condicion: f.condicion, etapa: Number(f.etapa) || 1 }, 18);
          S.bib.sel = (l[Number(el.dataset.i)] || {}).opciones || null; S.bib.seed = 0; c.recargar();
          setTimeout(() => { const n = raiz.document.getElementById('ent-bib-abierto'); if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
        }
        else if (a === 'ent-nec-ficha') {
          const x = atl(S.form.atletaId); if (!x) return;
          const t = textoNec().trim(), ya = String(x.lesiones || '').trim();
          if (t.length < 3) { c.aviso('Escribí primero lo que necesita el socio.'); return; }
          if (ya.toLowerCase().indexOf(t.toLowerCase()) >= 0) { c.aviso('Eso ya está en la ficha de ' + x.nombre + '.'); return; }
          const nuevo = ya && t.toLowerCase().indexOf(ya.toLowerCase()) === 0 ? t : (ya ? ya.replace(/[.\s]+$/, '') + '. ' + t : t);
          const antes = S.id; S.id = x.id;
          try { await guardarAtleta({ lesiones: nuevo.slice(0, 2000) }); S.bib.nec.texto = null; c.recargar(); c.aviso('✅ Guardado en la ficha de ' + x.nombre + '.'); }
          catch (e) { c.falla(e); } finally { S.id = antes; }
        }
        else if (a === 'ent-nec-elegir') await elegirPlan(true);
        else if (a === 'ent-nec-reglas') await elegirPlan(false);
        else if (a === 'ent-nec-plant') {
          try { await cargarBib(); } catch (e) { c.falla(e); return; }
          const B = raiz.PulsoBiblioteca, at = atl(S.form.atletaId), pl = S.bib.plant, est = B.ESTILOS[el.dataset.s];
          const o = B.plantilla(el.dataset.c, Number(el.dataset.e), el.dataset.s, { semanas: Number(pl.semanas) || 8, medicion: pl.medicion, nivel: nivelDe(at && at.nivel) || 'Principiante', fcMax: Number(S.form.fcMax) || 0 });
          if (!o) return;
          S.bib.nec.sel = { opciones: o, motivo: 'Plantilla «' + est[0] + '» · ' + B.MEDICIONES[pl.medicion].toLowerCase() + ' · ' + o.semanas + ' semanas. ' + est[1] + ' Cambiá lo que haga falta: se vuelve a armar al instante.', origen: 'catalogo' };
          S.bib.abierta = el.dataset.c; S.bib.nec.msg = ''; S.bib.sel = o; S.bib.seed = 0; c.recargar();
          setTimeout(() => { const n = raiz.document.getElementById('ent-nec-elegido'); if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
        }
        else if (a === 'ent-nec-ver') {
          try { await cargarBib(); } catch (e) { c.falla(e); return; }
          const B = raiz.PulsoBiblioteca, at = atl(S.form.atletaId);
          const o = B.opcionesDe(el.dataset.c, Number(el.dataset.e), el.dataset.d, { nivel: nivelDe(at && at.nivel) || 'Principiante' });
          S.bib.nec.sel = { opciones: o, motivo: '', origen: 'catalogo' }; S.bib.abierta = el.dataset.c; S.bib.nec.msg = ''; S.bib.sel = o; S.bib.seed = 0; c.recargar();
          setTimeout(() => { const n = raiz.document.getElementById('ent-nec-elegido'); if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
        }
        else if (a === 'ent-bib-cerrar') { S.bib.sel = null; c.recargar(); }
        else if (a === 'ent-bib-usar') {
          if (!S.form.atletaId || !S.bib.sel) { c.aviso('Elegí un socio arriba: el plan se guarda en su ficha.'); return; }
          const out = raiz.PulsoBiblioteca.armar(Object.assign({}, S.bib.sel, { seed: S.bib.seed }));
          el.disabled = true;
          mostrarHecho(out.txt, out.opciones.deporte, out.titulo, avisoBib(out), JSON.stringify(out.opciones));
          await guardarGenerado(); irAlPlan(); c.recargar(); raiz.scrollTo(0, 0);
        }
        else if (a === 'ent-campo-ver') {
          S.bib.campoSel = (raiz.PulsoCampo.listar(S.bib.campo)[Number(el.dataset.i)] || {}).opciones || null; c.recargar();
          setTimeout(() => { const n = raiz.document.getElementById('ent-bib-abierto'); if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
        }
        else if (a === 'ent-campo-cerrar') { S.bib.campoSel = null; c.recargar(); }
        else if (a === 'ent-arm-usar') {
          if (!S.form.atletaId) { c.aviso('Elegí un socio arriba: el plan se guarda en su ficha.'); return; }
          const out = raiz.PulsoCampo.armarPropio(S.bib.arm);
          el.disabled = true;
          mostrarHecho(out.txt, out.opciones.deporte, out.titulo, '<div class="no-print ent-aviso"><b>Plan armado a mano, sin gastar IA.</b> Si lo querés reusar con otros socios, guardalo como plantilla.</div>' + panelProfe(out));
          await guardarGenerado(); irAlPlan(); c.recargar(); raiz.scrollTo(0, 0);
        }
        else if (a.indexOf('ent-arm-') === 0) accionArmador(a, el);
        else if (a === 'ent-campo-usar') {
          if (!S.form.atletaId || !S.bib.campoSel) { c.aviso('Elegí un socio arriba: el plan se guarda en su ficha.'); return; }
          const out = raiz.PulsoCampo.armar(S.bib.campoSel);
          el.disabled = true;
          mostrarHecho(out.txt, out.opciones.deporte, out.titulo, '<div class="no-print ent-aviso"><b>Modelo de cancha, sin gastar IA.</b> Revisalo y ajustalo para este socio.</div>' + panelProfe(out));
          await guardarGenerado(); irAlPlan(); c.recargar(); raiz.scrollTo(0, 0);
        }
        else if (a === 'ent-club-armar') {
          await cargarClub();
          const dosis = S.hechos.dosis, n = Number(S.hechos.semanas) || 8;
          const out = raiz.PulsoPlantillas.armarClub(raiz.PULSO_PLAN_2022, { dosis: dosis, semanas: n });
          mostrarHecho(out.txt, 'Running', 'Running dinámico · dosis ' + dosis + ' · ' + out.semanas.length + ' semanas');
          await guardarGenerado(); irAlPlan(); c.recargar(); raiz.scrollTo(0, 0);
        }
        else if (a === 'ent-plantilla-usar') {
          if (!S.form.atletaId) { c.aviso('Elegí un atleta arriba: el plan se guarda en su ficha.'); return; }
          el.disabled = true;
          const aid = S.form.atletaId;
          const r = await cliente.llamar('entr_plantilla_usar', { plantilla_id: id, atleta_id: aid });
          mostrarHecho(r.plan.txt, r.plan.dep, r.plan.obj, '<div class="no-print ent-aviso"><b>Plan armado desde la plantilla «' + esc(r.plantilla) + '».</b> Revisá que sirva para este socio: su nivel y sus lesiones.</div>');
          S.gen.guardado = r.plan;
          if (S.planes[aid] !== undefined) S.planes[aid].unshift(r.plan);
          cargar().catch(() => {});
          irAlPlan(); c.recargar(); raiz.scrollTo(0, 0);
        }
        else if (a === 'ent-plantilla-marcar') {
          const p = S.v === 'plan' ? S.plan : (S.gen.guardado || null);
          if (!p) { c.aviso('Primero tiene que estar guardado en una ficha.'); return; }
          const sugerido = [p.dep, p.obj].filter(Boolean).join(' · ').slice(0, 80);
          const nombre = raiz.prompt('Nombre de la plantilla.\n\nAntes de compartirla, revisá que el plan no nombre a la persona ni sus lesiones: lo va a ver todo el equipo.', sugerido);
          if (!nombre || nombre.trim().length < 3) return;
          const r = await cliente.llamar('entr_plan_plantilla', { id: p.id, nombre: nombre.trim() });
          if (S.v === 'plan') S.plan = r.plan; else S.gen.guardado = r.plan;
          S.hechos.plantillas = null;
          c.recargar(); c.aviso('⭐ Guardada como plantilla: los demás profes la pueden usar sin gastar IA.');
        }
        else if (a === 'ent-plantilla-quitar') {
          if (!raiz.confirm('¿Quitar este plan de las plantillas? Lo que ya se copió a otras fichas no cambia.')) return;
          const r = await cliente.llamar('entr_plan_plantilla', { id: S.plan.id, quitar: true });
          S.plan = r.plan; S.hechos.plantillas = null; c.recargar(); c.aviso('Quitada de las plantillas.');
        }
        else if (a === 'ent-guardar-gen') { await guardarGenerado(); c.recargar(); }
        else if (a === 'ent-ver-plan') { S.plan = (S.planes[S.id] || []).find(p => p.id === id); S.v = 'plan'; S.editarTexto = false; c.recargar(); raiz.scrollTo(0, 0); }
        else if (a === 'ent-editar-plan') abrirEditor('plan');
        else if (a === 'ent-editar-gen') { if (S.gen.guardado) { irAlPlan(); abrirEditor('plan'); } else abrirEditor('gen'); }
        else if (a === 'ent-editar-texto') { S.editarTexto = true; c.recargar(); }
        else if (a === 'ent-ed-cancelar') { S.edicion = null; c.recargar(); raiz.scrollTo(0, 0); }
        else if (a === 'ent-ed-guardar') await guardarEdicion(false);
        else if (a === 'ent-ed-guardar-imprimir') await guardarEdicion(true);
        else if (a === 'ent-ed-quitar') {
          const sm = S.edicion.f.semanas[Number(el.dataset.i)];
          if (sm.dias.length < 2) { c.aviso('Cada semana necesita al menos un día.'); return; }
          sm.dias.splice(Number(el.dataset.j), 1);
          sm.dias.forEach((d, n) => { d.letra = String.fromCharCode(65 + n); });
          c.recargar();
        }
        else if (a === 'ent-ed-agregar') {
          const sm = S.edicion.f.semanas[Number(el.dataset.i)];
          if (sm.dias.length >= 7) { c.aviso('Una semana tiene como máximo 7 días.'); return; }
          sm.dias.push({ letra: String.fromCharCode(65 + sm.dias.length), total: "30'", nombre: 'Nueva sesión', ec: { min: "5'", txt: 'caminata suave' }, pr: [{ min: "20'", txt: 'escribí acá el trabajo de la sesión' }], nota: '', alt: '', af: { min: "5'", txt: 'caminando y estirar suave' } });
          c.recargar();
        }
        else if (a === 'ent-cancelar-texto') { S.editarTexto = false; c.recargar(); }
        else if (a === 'ent-borrar-plan') {
          if (!raiz.confirm('¿Borrar este plan? No se puede deshacer desde la app.')) return;
          const p = S.plan;
          await cliente.llamar('entr_plan_borrar', { id: p.id });
          S.planes[p.atleta_id] = (S.planes[p.atleta_id] || []).filter(x => x.id !== p.id);
          S.plan = null; S.v = 'ficha'; await cargar(); c.recargar(); c.aviso('Plan borrado.');
        }
        else if (a === 'ent-borrar-atl') {
          const x = atl(S.id);
          if (!raiz.confirm('¿Borrar la ficha de ' + x.nombre + '? Deja de verse en la lista.')) return;
          await cliente.llamar('entr_atleta_borrar', { id: x.id });
          S.id = null; S.v = 'lista'; await cargar(); c.recargar(); c.aviso('Ficha borrada.');
        }
        else if (a === 'ent-quitar-test') {
          const x = atl(S.id); const i = Number(el.dataset.i);
          await guardarAtleta({ tests: x.tests.filter((_, k) => k !== i) }); c.recargar();
        }
        else if (a === 'ent-quitar-sem') {
          const x = atl(S.id); const i = Number(el.dataset.i);
          if (!raiz.confirm('¿Quitar la semana ' + (x.metricas[i] || {}).semana + '?')) return;
          await guardarAtleta({ metricas: x.metricas.filter((_, k) => k !== i) }); c.recargar();
        }
        else if (a === 'ent-clave-probar') { await probarClave(); c.recargar(); }
        else if (a === 'ent-clave-borrar') {
          if (!raiz.confirm('¿Quitar la clave de la IA? Hasta que cargues otra, nadie va a poder generar planes.')) return;
          S.clave = await cliente.llamar('entr_clave_borrar', {}); S.claveMsg = { ok: true, texto: 'Clave quitada.' }; c.recargar();
        }
        else if (a === 'ent-imprimir') imprimir();
        else if (a === 'ent-copiar') await copiar(textoVisible(), 'Plan copiado.');
        else if (a === 'ent-wa') {
          const t = textoVisible().replace(/^(SEMANA \d+.*)$/gm, '*$1*').replace(/^(Día [A-G])\b/gm, '*$1*').trim();
          await copiar(t, 'Texto copiado, listo para pegar en WhatsApp.');
        }
      } catch (e) { c.falla(e); }
    }

    async function recargarPlantillas() {
      const mio = verificarDueno();
      try {
        const r = await cliente.llamar('entr_plantillas', {});
        if (verificarDueno() !== mio) return;
        S.hechos.plantillas = r.plantillas; c.recargar();
      } catch (e) { c.falla(e); }
    }

    // Un plan que se acaba de guardar se abre en su pantalla; si no se pudo guardar (o no hay socio), queda en el generador con el aviso
    function irAlPlan() {
      const g = S.gen;
      if (g.guardado) { S.plan = g.guardado; S.id = g.guardado.atleta_id; S.v = 'plan'; S.editarTexto = false; } else S.v = 'gen';
    }

    function escrolearAlPlan() {
      setTimeout(() => { const n = raiz.document.getElementById('ent-plan'); if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80);
    }

    function prefill(id) {
      const x = atl(id); if (!x) return;
      if (S.form.atletaId !== id) { S.form.otras = []; S.form.pasos = ''; S.form.agenda = []; S.form.pasosCam = ''; S.form.fcMax = ''; S.form.condicion = ''; S.form.etapa = '1'; }
      const cambio = S.form.atletaId !== id;
      if (cambio) S.form = Object.assign(formVacio(), { atletaId: id });   // cada socio arranca de cero: nada de lo cargado de otro (notas, lesión, deporte) pasa a su pantalla
      S.form.atletaId = id;
      const lista = DEP_RES.concat(DEP_CAMPO);
      const d = lista.indexOf(x.dep) >= 0 ? x.dep : (lista.find(y => x.dep && y.indexOf(x.dep) === 0) || S.form.dep);   // «Spinning» de la ficha es «Spinning / Indoor» acá
      S.form.dep = d;
      if (cambio) restaurar(id);   // lo que el profe ya había cargado de este socio pisa lo que viene de la ficha
    }

    async function enviar(tipo, form, btn) {
      verificarDueno();
      const f = new FormData(form);
      const v = n => String(f.get(n) == null ? '' : f.get(n)).trim();
      btn.disabled = true;
      try {
        if (tipo === 'ent-atleta') {
          const m = /^(\d{1,2}):(\d{2})$/.exec(v('vamT'));
          const vamK = m ? (2 / (parseInt(m[1], 10) + parseInt(m[2], 10) / 60) * 60).toFixed(1) : '';
          const datos = { nombre: v('nombre'), fnac: v('fnac'), sexo: v('sexo'), peso: v('peso'), altura: v('altura'), dep: v('dep'), nivel: v('nivel'), email: v('email'), lesiones: v('lesiones'), vamT: v('vamT'), vamK: v('vamT') ? vamK : '', ftp: v('ftp'), obj: v('obj') };
          if (S.editar && S.editar.id) { S.id = S.editar.id; await guardarAtleta(datos); }
          else { const r = await cliente.llamar('entr_atleta_guardar', { atleta: datos }); await cargar(); S.id = r.atleta.id; S.planes[S.id] = []; }
          S.avisoImport = null; S.v = 'ficha'; c.recargar(); c.aviso('✅ Guardado.');
        } else if (tipo === 'ent-test') {
          const a = atl(S.id);
          await guardarAtleta({ tests: (a.tests || []).concat([{ type: v('type'), result: v('result'), date: v('date'), notes: '' }]) }); c.recargar(); c.aviso('✅ Test guardado.');
        } else if (tipo === 'ent-semana') {
          const a = atl(S.id), s = { semana: v('semana'), fc: v('fc') };
          DIAS_SEM.forEach(d => { s[d] = v(d).replace(',', '.'); });
          await guardarAtleta({ metricas: (a.metricas || []).concat([s]) }); c.recargar(); c.aviso('✅ Semana guardada.');
        } else if (tipo === 'ent-clave') {
          // La clave viaja una sola vez al servidor. No se guarda en ninguna variable: el campo se vacía al volver a dibujar.
          S.clave = await cliente.llamar('entr_clave_guardar', { clave: v('clave') });
          form.reset();
          await probarClave();
          c.recargar();
        } else if (tipo === 'ent-notas') {
          await guardarAtleta({ notas: v('notas') }); c.aviso('✅ Notas guardadas.'); btn.disabled = false;
        } else if (tipo === 'ent-plan-txt') {
          const p = S.plan;
          const r = await cliente.llamar('entr_plan_guardar', { atleta_id: p.atleta_id, plan: { id: p.id, txt: String(f.get('txt') || '') } });
          if (S.planes[p.atleta_id] !== undefined) S.planes[p.atleta_id] = S.planes[p.atleta_id].map(x => (x.id === p.id ? r.plan : x));
          S.plan = r.plan; S.editarTexto = false; c.recargar(); c.aviso('✅ Plan guardado.');
        }
      } catch (e) { btn.disabled = false; c.falla(e); }
    }

    // ---------- Campos del generador: se guardan al escribir, sin volver a dibujar la pantalla (así no se pierde el foco) ----------
    const app = raiz.document && raiz.document.getElementById('app');
    if (app) {
      // en la fase de captura, antes de que el cambio llegue a su campo: si lo que cambia es el socio, se guarda ya lo del anterior
      const alCambiar = ev => { const d0 = ev.target && ev.target.dataset; if (ev.type === 'change' && d0 && d0.ent === 'atletaId') { clearTimeout(relojMemoria); recordar(); } else recordarPronto(); };
      app.addEventListener('input', alCambiar, true);
      app.addEventListener('change', alCambiar, true);
      app.addEventListener('input', ev => {
        const t = ev.target, k = t.dataset && t.dataset.ent;
        if (t.dataset && t.dataset.ed) { setEd(S.edicion, t.dataset.ed, t.value); return; }
        if (t.dataset && t.dataset.entNq) { S.bib.nec[t.dataset.entNq] = t.value; return; }
        if (t.dataset && t.dataset.entArm) { cambioArmador(t, false); return; }
        if (!k) return;
        if (k === 'moveQ') { S.move.q = t.value; clearTimeout(relojMove); relojMove = setTimeout(() => buscarMove(S.move.q), 250); return; }
        if (k === 'buscar') { S.buscar = t.value; const l = raiz.document.getElementById('ent-lista'); if (l) l.innerHTML = tarjetas(); return; }
        if (k in S.form && t.tagName !== 'SELECT') S.form[k] = t.value;
      });
      app.addEventListener('change', ev => {
        const t = ev.target;
        if (t.dataset && t.dataset.entNq) { S.bib.nec[t.dataset.entNq] = t.value; return; }
        if (t.dataset && t.dataset.entNp) { S.bib.plant[t.dataset.entNp] = t.value; return; }
        if (t.dataset && t.dataset.entN) { editarNec(t.dataset.entN, t.value); return; }
        if (t.dataset && t.dataset.entArm) { cambioArmador(t, true); return; }
        if (t.dataset && t.dataset.entC) { S.bib.campo[t.dataset.entC] = t.value; S.bib.campoSel = null; c.recargar(); return; }
        if (t.dataset && t.dataset.entH) { S.hechos[t.dataset.entH] = t.value; return; }
        if (t.dataset && t.dataset.entAg !== undefined) { S.form.agenda[Number(t.dataset.entAg)] = t.value; return; }
        if (t.dataset && t.dataset.entB) {
          const k = t.dataset.entB;
          if (k === 'seed') S.bib.seed = Number(t.value) || 0; else { S.bib.f[k] = t.value; if (k === 'condicion') S.bib.f.etapa = '1'; S.bib.sel = null; }
          c.recargar(); return;
        }
        if (t.dataset && t.dataset.entCtx) {
          const tipo = t.dataset.entCtx, l = S.form[tipo];
          S.form[tipo] = t.checked ? l.concat([t.value]) : l.filter(x => x !== t.value);
          return;
        }
        const k = t.dataset && t.dataset.ent;
        if (!k || !(k in S.form)) return;
        if (k === 'atletaId' && S.form.atletaId !== t.value) S.form = formVacio();   // otro socio: la pantalla arranca de cero (después vuelve lo que ya se había cargado de ese socio)
        S.form[k] = t.value;
        if (k === 'atletaId') { prefill(t.value); S.bib.nec = { texto: null, dias: '', semanas: '', sel: null, estado: 'libre', msg: '' }; if (S.bib.fuente === 'necesidad') S.bib.sel = null; restaurar(t.value); }   // otra persona: lo que se había elegido era de la anterior
        if (k === 'atletaId' || k === 'dep' || k === 'condicion' || k === 'dias' || k === 'medida') { if (k === 'condicion') S.form.etapa = '1'; c.recargar(); }   // cambian los campos que se muestran
      });
    }

    return { cargar, vista, accion, enviar, cargado: () => S.listo, estado: S };
  }

  raiz.PulsoEntrenamiento = { crear: crear };
})(window);
