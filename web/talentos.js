// PulsoMOVE · Talentos: cómo se ve y qué pasa al tocar (Emanuel, 15/12/2026). Lo que decide el servidor está en apps-script/Talentos.js.
// Dos pantallas distintas según quién entra:
//   · Recepción: un botón para cargar un candidato y la lista de lo que subió ella. Nada más.
//   · Coordinación, supervisión y administración: la lista completa, la ficha, la lectura del CV y las entrevistas.
// El CV y el video se suben a Cloudinary desde el navegador (una planilla no guarda archivos) y al servidor va la dirección.
// El texto del CV se saca acá (pdf.js para los PDF, OCR para las fotos) y se manda como texto: así la IA del servidor no
// necesita leer imágenes y el pedido queda chico.
(function (raiz) {
  const SEDES = { cualquiera: 'Cualquier sede', bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };
  const ESPECIALIDADES = ['Kinesiólogo', 'Entrenador', 'Nutricionista', 'Recepcionista', 'Otro'];
  const DISPONIBLE = { '': 'Sin definir', inmediata: 'Inmediata', '15 dias': 'En 15 días', '30 dias': 'En 30 días' };
  const ETAPAS = {
    nuevo: ['🆕', 'Nuevo', 'gris'], leido: ['📖', 'CV leído', 'celeste'], entrevista: ['🗣️', 'En entrevista', 'amarillo'],
    prueba: ['🏋️', 'Clase de prueba', 'violeta'], contratado: ['✅', 'Contratado', 'verde'], descartado: ['🚫', 'Descartado', 'rojo'],
  };
  const ORDEN_ETAPAS = ['nuevo', 'leido', 'entrevista', 'prueba', 'contratado', 'descartado'];
  // La cuenta va fija acá a propósito: si se pudiera cambiar desde la pantalla, cualquiera podría desviar los CV y los videos a otro lado.
  const CLOUD = { cuenta: 'yzlpdm55', preset: 'talent_videos' };
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js';
  const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
  const TESSERACT = 'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.1/tesseract.min.js';
  const MAX_ARCHIVO = 25 * 1024 * 1024;   // 25 MB: un CV o un video corto de presentación entran de sobra
  const MAX_TEXTO = 45000;

  // Lo que se le pregunta a cada perfil en la entrevista. El peso de la técnica va primero a propósito: es lo que
  // más dice sobre cómo va a trabajar con los socios (RRHH, 03/12/2026).
  const COMPETENCIAS = {
    'Kinesiólogo': [
      ['tecnica', 'Razonamiento clínico', 30, 'Cómo evalúa, qué mira primero, cómo decide el tratamiento'],
      ['practica', 'Experiencia práctica', 20, 'Casos que manejó, con qué poblaciones trabajó'],
      ['trato', 'Trato con el socio', 20, 'Cómo explica, cómo escucha, cómo sostiene la adherencia'],
      ['equipo', 'Trabajo en equipo', 15, 'Cómo se coordina con profes y recepción'],
      ['proyecto', 'Interés en el proyecto', 15, 'Qué busca, por cuánto tiempo, qué espera de MOVE'],
    ],
    'Entrenador': [
      ['tecnica', 'Criterio de entrenamiento', 30, 'Cómo progresa cargas, cómo adapta a cada persona'],
      ['practica', 'Experiencia práctica', 20, 'Con qué poblaciones y en qué contextos trabajó'],
      ['trato', 'Trato con el socio', 20, 'Cómo corrige, cómo motiva, cómo sostiene la adherencia'],
      ['equipo', 'Trabajo en equipo', 15, 'Cómo se coordina con kinesiología y recepción'],
      ['proyecto', 'Interés en el proyecto', 15, 'Qué busca, por cuánto tiempo, qué espera de MOVE'],
    ],
    'Recepcionista': [
      ['trato', 'Trato con la gente', 30, 'Cómo recibe, cómo resuelve un reclamo, cómo cuida el clima'],
      ['orden', 'Orden y método', 25, 'Cómo lleva varias cosas a la vez sin perder ninguna'],
      ['venta', 'Manejo comercial', 20, 'Cómo ofrece un plan sin presionar'],
      ['equipo', 'Trabajo en equipo', 15, 'Cómo se coordina con profes y coordinación'],
      ['proyecto', 'Interés en el proyecto', 10, 'Qué busca, por cuánto tiempo, qué espera de MOVE'],
    ],
  };
  const COMPETENCIAS_GENERAL = [
    ['tecnica', 'Conocimiento del oficio', 30, 'Qué sabe hacer y cómo lo explica'],
    ['practica', 'Experiencia práctica', 20, 'Dónde trabajó y qué resolvió'],
    ['trato', 'Trato con la gente', 20, 'Cómo escucha y cómo explica'],
    ['equipo', 'Trabajo en equipo', 15, 'Cómo se coordina con los demás'],
    ['proyecto', 'Interés en el proyecto', 15, 'Qué busca y qué espera de MOVE'],
  ];
  const NOTAS = [[1, 'Muy por debajo'], [2, 'Por debajo'], [3, 'Cumple'], [4, 'Por encima'], [5, 'Muy por encima']];

  function competenciasDe(especialidad) {
    return COMPETENCIAS[especialidad] || (especialidad === 'Nutricionista' ? COMPETENCIAS['Kinesiólogo'] : COMPETENCIAS_GENERAL);
  }

  // El puntaje es el promedio ponderado de lo que se puso, sobre lo que se puso: una entrevista a medio llenar
  // no baja el puntaje, solo lo hace menos firme.
  function puntajeDe(especialidad, respuestas) {
    const comp = competenciasDe(especialidad);
    let suma = 0, peso = 0;
    comp.forEach(([clave, , p]) => {
      const n = Number(respuestas && respuestas[clave]);
      if (n >= 1 && n <= 5) { suma += (n / 5) * p; peso += p; }
    });
    return peso ? Math.round((suma / peso) * 100) : null;
  }

  function dmy(iso) {
    return iso ? String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7) : '';
  }

  function cuando(ts) {
    const d = new Date(ts);
    if (isNaN(d)) return '';
    const p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // Carga un script de una sola vez y avisa cuando está. Si no llega, la pantalla sigue andando sin él.
  const cargados = {};
  function cargarScript(url) {
    if (cargados[url]) return cargados[url];
    cargados[url] = new Promise((listo, falla_) => {
      const s = document.createElement('script');
      s.src = url;
      s.onload = () => listo(true);
      s.onerror = () => { delete cargados[url]; falla_(new Error('no se pudo cargar ' + url)); };
      document.head.appendChild(s);
    });
    return cargados[url];
  }

  function tipoDeArchivo(file) {
    const mime = ((file && file.type) || '').toLowerCase();
    const ext = ((file && file.name) || '').toLowerCase().split('.').pop();
    // En Android y en los archivos que llegan por WhatsApp el tipo suele venir vacío: por eso también se mira la extensión
    if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
    if (mime.indexOf('image/') === 0 || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif'].indexOf(ext) >= 0) return 'imagen';
    if (mime.indexOf('video/') === 0 || ['mp4', 'mov', 'webm', 'avi', 'mkv', 'm4v'].indexOf(ext) >= 0) return 'video';
    return 'otro';
  }

  function subirACloudinary(file, tipo, alAvanzar) {
    return new Promise((listo, falla_) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('upload_preset', CLOUD.preset);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', 'https://api.cloudinary.com/v1_1/' + CLOUD.cuenta + '/' + (tipo === 'video' ? 'video' : 'auto') + '/upload', true);
      if (alAvanzar && xhr.upload) xhr.upload.onprogress = e => { if (e.lengthComputable) alAvanzar(Math.round((e.loaded / e.total) * 100)); };
      xhr.onload = () => {
        let d = null;
        try { d = JSON.parse(xhr.responseText); } catch (e) { /* respuesta rara */ }
        if (d && d.secure_url) listo(d.secure_url);
        else falla_(new Error((d && d.error && d.error.message) || 'Cloudinary no aceptó el archivo'));
      };
      xhr.onerror = () => falla_(new Error('No hay conexión con Cloudinary'));
      xhr.ontimeout = () => falla_(new Error('La subida tardó demasiado'));
      xhr.timeout = 180000;
      xhr.send(fd);
    });
  }

  // Texto de un PDF. El workerSrc hay que ponerlo sí o sí: sin eso, el primer PDF roto deja a pdf.js inservible por el resto de la sesión.
  async function textoDePdf(file) {
    await cargarScript(PDFJS);
    const pdfjs = raiz.pdfjsLib;
    if (!pdfjs) throw new Error('pdf.js no cargó');
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: buf }).promise;
    const partes = [];
    for (let i = 1; i <= Math.min(doc.numPages, 12); i++) {
      const pag = await doc.getPage(i);
      const t = await pag.getTextContent();
      partes.push(t.items.map(x => x.str).join(' '));
    }
    return partes.join('\n').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO);
  }

  // Texto de una foto del CV: el reconocimiento se hace acá, en el navegador, y no gasta nada de la IA.
  async function textoDeImagen(file, alAvanzar) {
    await cargarScript(TESSERACT);
    const T = raiz.Tesseract;
    if (!T || !T.recognize) throw new Error('el lector de imágenes no cargó');
    const r = await T.recognize(file, 'spa', {
      logger: m => { if (alAvanzar && m && m.status === 'recognizing text') alAvanzar(Math.round((m.progress || 0) * 100)); },
    });
    return String((r && r.data && r.data.text) || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO);
  }

  function crear(ctx) {
    const { cliente, E, esc, aviso, falla, render, dialogo, tiene } = ctx;

    const datos = () => E.tal || null;
    const soloCarga = () => !!(E.tal && E.tal.solo_carga);
    const cargado = () => !!E.tal;

    // La web y el servidor se publican por separado: si la web salió primero, el servidor todavía no conoce las acciones
    // de Talentos y contesta «datos_invalidos». En vez de un error suelto, la pantalla lo explica.
    function sinServidor(e) {
      if (!e || e.codigo !== 'datos_invalidos') return false;
      E.talSinServidor = true;
      E.tal = { candidatos: [], mios: [], total: 0, nuevos: 0, solo_carga: !!E.talSoloCarga };
      return true;
    }

    async function cargar() {
      // Recepción pide solo lo suyo; quien ve todo pide la lista entera. El servidor decide igual, esto es para no pedir de más.
      try {
        E.tal = await cliente.llamar(E.talSoloCarga ? 'tal_mios' : 'tal_ver');
        E.talSinServidor = false;
        if (E.tal && E.tal.solo_carga) E.talSoloCarga = true;
      } catch (e) {
        if (!sinServidor(e)) throw e;
      }
    }

    // La primera vez no se sabe de qué lado está la persona: se prueba la lista y, si está prohibida, se pide lo suyo.
    async function cargarPrimera() {
      try {
        E.tal = await cliente.llamar('tal_ver');
        E.talSoloCarga = false;
        E.talSinServidor = false;
      } catch (e) {
        if (sinServidor(e)) return;
        if (e.codigo !== 'prohibido') throw e;
        try {
          E.tal = await cliente.llamar('tal_mios');
          E.talSoloCarga = true;
          E.talSinServidor = false;
        } catch (e2) {
          if (!sinServidor(e2)) throw e2;
        }
      }
    }

    // ---------- Recepción: cargar y ver lo que cargó ----------

    function vistaCarga() {
      const d = datos();
      const mios = (d && d.mios) || [];
      return `<h1 class="titulo">🧲 Talentos</h1>
        <p class="bajada">Cargá el CV de quien se acerca a dejar el currículum. Coordinación lo mira y sigue desde ahí.</p>
        <button class="boton ancho verde" data-accion="tal-nuevo">➕ Cargar un candidato</button>
        ${mios.length ? `<div class="tal-mios"><b class="tal-sub">Lo que cargaste</b>${mios.map(m => `
          <article class="tal-mio">
            <div class="tal-fila"><b>${esc(m.nombre)}</b><small>${esc(dmy(m.fecha))}</small></div>
            <small>${esc(m.especialidad || '')} · ${esc(SEDES[m.sede] || m.sede || '')}</small>
            <div class="tal-chips">${m.con_cv ? '<span class="tal-chip">📄 CV</span>' : '<span class="tal-chip falta">Sin CV</span>'}${m.con_video ? '<span class="tal-chip">🎥 Video</span>' : ''}</div>
          </article>`).join('')}</div>`
          : '<p class="aclara">Todavía no cargaste ninguno.</p>'}`;
    }

    // ---------- Coordinación: la lista completa ----------

    function filtros() {
      const f = E.talFiltro || (E.talFiltro = { etapa: 'abiertos', sede: '', especialidad: '', busca: '' });
      const opcion = (v, t, actual) => `<option value="${esc(v)}"${v === actual ? ' selected' : ''}>${esc(t)}</option>`;
      return `<div class="tal-filtros">
        <input type="search" data-tal-busca placeholder="Buscar por nombre" value="${esc(f.busca)}" aria-label="Buscar candidato">
        <select data-accion="tal-filtro" data-campo="etapa" aria-label="Etapa">
          ${opcion('abiertos', 'En juego', f.etapa)}${opcion('', 'Todas las etapas', f.etapa)}
          ${ORDEN_ETAPAS.map(k => opcion(k, ETAPAS[k][0] + ' ' + ETAPAS[k][1], f.etapa)).join('')}
        </select>
        <select data-accion="tal-filtro" data-campo="sede" aria-label="Sede">
          ${opcion('', 'Todas las sedes', f.sede)}${Object.keys(SEDES).map(k => opcion(k, SEDES[k], f.sede)).join('')}
        </select>
        <select data-accion="tal-filtro" data-campo="especialidad" aria-label="Especialidad">
          ${opcion('', 'Todos los perfiles', f.especialidad)}${ESPECIALIDADES.map(k => opcion(k, k, f.especialidad)).join('')}
        </select>
      </div>`;
    }

    function filtrados() {
      const d = datos();
      const f = E.talFiltro || {};
      const busca = (f.busca || '').toLowerCase().trim();
      return ((d && d.candidatos) || []).filter(c =>
        (f.etapa === 'abiertos' ? ['contratado', 'descartado'].indexOf(c.etapa) < 0 : !f.etapa || c.etapa === f.etapa)
        && (!f.sede || c.sede === f.sede)
        && (!f.especialidad || c.especialidad === f.especialidad)
        && (!busca || (c.nombre || '').toLowerCase().indexOf(busca) >= 0 || (c.titulo || '').toLowerCase().indexOf(busca) >= 0));
    }

    function tarjeta(c) {
      const e = ETAPAS[c.etapa] || ETAPAS.nuevo;
      return `<article class="tal-cand ${esc(e[2])}" data-accion="tal-ficha" data-id="${esc(c.id)}" role="button" tabindex="0">
        <div class="tal-fila">
          <b>${esc(c.nombre)}</b>
          <span class="tal-etapa ${esc(c.etapa)}">${e[0]} ${e[1]}</span>
        </div>
        <small>${esc(c.especialidad || '')}${c.titulo && c.titulo !== c.especialidad ? ' · ' + esc(c.titulo) : ''}</small>
        <div class="tal-chips">
          <span class="tal-chip">🏢 ${esc(SEDES[c.sede] || c.sede || '')}</span>
          ${c.cv_url || c.cv_texto || (c.cv_paginas && c.cv_paginas.length) ? '<span class="tal-chip">📄 CV</span>' : '<span class="tal-chip falta">Sin CV</span>'}
          ${c.video_url ? '<span class="tal-chip">🎥 Video</span>' : ''}
          ${c.disponible ? `<span class="tal-chip">✅ ${esc(DISPONIBLE[c.disponible] || c.disponible)}</span>` : ''}
          ${c.puntaje != null ? `<span class="tal-chip puntaje">${c.puntaje}%</span>` : ''}
        </div>
        <small class="tal-pie">Cargado el ${esc(dmy(c.fecha))}${c.alta ? ' por ' + esc(c.alta) : ''}</small>
      </article>`;
    }

    function vistaLista() {
      const d = datos();
      const lista = filtrados();
      return `<h1 class="titulo">🧲 Talentos <span>·</span> ${d.total} ${d.total === 1 ? 'candidato' : 'candidatos'}</h1>
        <p class="bajada">${d.nuevos ? `Hay ${d.nuevos} ${d.nuevos === 1 ? 'candidato nuevo' : 'candidatos nuevos'} sin mirar.` : 'No hay candidatos nuevos sin mirar.'}</p>
        <button class="boton verde" data-accion="tal-nuevo">➕ Cargar un candidato</button>
        ${filtros()}
        ${lista.length ? `<div class="tal-lista">${lista.map(tarjeta).join('')}</div>`
          : '<p class="vacio">No hay candidatos con esos filtros.</p>'}
        ${tiene && tiene('admin') ? `<details class="tal-traer"><summary>Traer los candidatos de la app vieja</summary>
          <p class="aclara">Una sola vez. En la app de reclutamiento tocá «Bajar los candidatos», te va a dar un archivo, y elegilo acá.
          A quien ya esté cargado no se lo repite.</p>
          <button class="boton claro" data-accion="tal-traer">📥 Elegir el archivo</button></details>` : ''}`;
    }

    function vista() {
      if (E.talSinServidor) {
        return `<h1 class="titulo">🧲 Talentos</h1>
          <div class="vacio" style="margin-top:18px">
            <p><b>Falta un paso para que esto ande.</b></p>
            <p>La pantalla ya está, pero el servidor de PulsoMOVE todavía no tiene la parte de Talentos.</p>
            <p>Avisale a Emanuel: tiene que subir el backend desde su computadora. Mientras tanto, el resto de PulsoMOVE funciona normal.</p>
            <button class="boton" data-accion="reintentar">Probar de nuevo</button>
          </div>`;
      }
      if (!datos()) return '<div class="cargando">Cargando…</div>';
      return soloCarga() ? vistaCarga() : vistaLista();
    }

    // ---------- Cargar un candidato ----------

    function formularioCarga() {
      return `<h3 class="sin-mayus">➕ Cargar un candidato</h3>
        <p class="bajada" style="margin:0">Con el nombre y el CV alcanza. Lo demás ayuda a encontrarlo después.</p>
        <label class="campo">Nombre y apellido<input name="nombre" maxlength="120" required placeholder="Ana Gómez"></label>
        <label class="campo">Para qué sede
          <select name="sede">${Object.keys(SEDES).map(k => `<option value="${k}">${esc(SEDES[k])}</option>`).join('')}</select></label>
        <label class="campo">Perfil
          <select name="especialidad">${ESPECIALIDADES.map(k => `<option value="${esc(k)}"${k === 'Otro' ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></label>
        <label class="campo">Celular <span class="opcional">(opcional)</span><input name="telefono" maxlength="40" placeholder="2944 123456"></label>
        <label class="campo">Correo <span class="opcional">(opcional)</span><input name="email" type="email" maxlength="120"></label>
        <label class="campo">¿Cómo llegó? <span class="opcional">(opcional)</span><input name="origen" maxlength="80" placeholder="Se acercó al mostrador, Instagram, un socio lo recomendó…"></label>
        <label class="campo">CV <span class="opcional">(PDF o foto)</span><input name="cv" type="file" accept=".pdf,image/*"></label>
        <label class="campo">Video de presentación <span class="opcional">(opcional)</span><input name="video" type="file" accept="video/*"></label>
        <div class="tal-estado" data-tal-estado></div>
        <div class="botones"><button class="boton claro" value="cancel" formmethod="dialog">Cancelar</button><button class="boton verde" data-tal-guardar>Guardar</button></div>`;
    }

    function dialogoCargar() {
      const d = dialogo(`<form data-tal-form>${formularioCarga()}</form>`, caja => {
        const form = caja.querySelector('[data-tal-form]');
        const estado = caja.querySelector('[data-tal-estado]');
        const boton = caja.querySelector('[data-tal-guardar]');
        const decir = t => { estado.textContent = t; };
        form.addEventListener('submit', async ev => {
          ev.preventDefault();
          const nombre = (form.nombre.value || '').replace(/\s+/g, ' ').trim();
          if (nombre.split(' ').filter(Boolean).length < 2) { decir('Falta el apellido: anotá nombre y apellido.'); form.nombre.focus(); return; }
          const archivoCv = form.cv.files[0] || null;
          const archivoVideo = form.video.files[0] || null;
          if (archivoCv && archivoCv.size > MAX_ARCHIVO) { decir('El CV pesa más de 25 MB. Mandá uno más liviano.'); return; }
          if (archivoVideo && archivoVideo.size > MAX_ARCHIVO) { decir('El video pesa más de 25 MB. Mandá uno más corto.'); return; }
          boton.disabled = true;
          try {
            let cvUrl = '', cvTexto = '', videoUrl = '';
            if (archivoCv) {
              const tipo = tipoDeArchivo(archivoCv);
              decir('Subiendo el CV…');
              cvUrl = await subirACloudinary(archivoCv, 'auto', p => decir('Subiendo el CV… ' + p + '%'));
              // Si el texto no sale, el candidato se guarda igual: el archivo ya está y el texto se puede sacar después
              try {
                if (tipo === 'pdf') { decir('Leyendo el CV…'); cvTexto = await textoDePdf(archivoCv); }
                else if (tipo === 'imagen') { decir('Leyendo la foto del CV…'); cvTexto = await textoDeImagen(archivoCv, p => decir('Leyendo la foto del CV… ' + p + '%')); }
              } catch (e) {
                decir('El archivo quedó guardado, pero no se pudo leer el texto.');
              }
            }
            if (archivoVideo) {
              decir('Subiendo el video…');
              videoUrl = await subirACloudinary(archivoVideo, 'video', p => decir('Subiendo el video… ' + p + '%'));
            }
            decir('Guardando…');
            E.tal = await cliente.llamar('tal_cargar', {
              nombre: nombre, sede: form.sede.value, especialidad: form.especialidad.value,
              telefono: form.telefono.value, email: form.email.value, origen: form.origen.value,
              cv_url: cvUrl, video_url: videoUrl, cv_texto: cvTexto,
            });
            d.close();
            aviso('✅ ' + nombre + ' quedó cargado' + (cvTexto ? '' : cvUrl ? ' (el CV se subió, falta leerlo)' : ' (sin CV)'));
            render();
          } catch (e) {
            boton.disabled = false;
            decir(e.message || 'No se pudo guardar. Probá de nuevo.');
          }
        });
      });
      return d;
    }

    // ---------- La ficha ----------

    function fichaDe(id) {
      const d = datos();
      return ((d && d.candidatos) || []).find(c => c.id === id) || null;
    }

    // Las páginas del CV escaneado. Si no hay (un candidato cargado directo desde Talentos), una foto de CV subida a Cloudinary
    // cuenta como su única página; un PDF no: se abre aparte.
    const ES_IMAGEN = /\.(jpe?g|png|webp|gif|bmp)(\?.*)?$/i;
    function paginasDe(c) {
      if (c && Array.isArray(c.cv_paginas) && c.cv_paginas.length) return c.cv_paginas;
      return c && c.cv_url && ES_IMAGEN.test(c.cv_url) ? [c.cv_url] : [];
    }

    // El documento a todo el ancho de la ficha. Tocar una página la abre a pantalla completa.
    function bloqueDocumento(c) {
      const pag = paginasDe(c);
      if (!pag.length) {
        return `<p class="aclara">No hay un documento guardado para ver acá.</p>
          ${c.cv_url ? `<p><a class="boton" href="${esc(c.cv_url)}" target="_blank" rel="noopener">📄 Abrir el CV original</a></p>` : ''}`;
      }
      return `<div class="tal-doc">
        <div class="tal-doc-barra"><b>${pag.length} ${pag.length === 1 ? 'página' : 'páginas'}</b><span>Tocá una página para verla a pantalla completa.</span></div>
        ${pag.map((src, i) => `<figure class="tal-pag">
          <img src="${esc(src)}" alt="Página ${i + 1} del CV" loading="lazy" data-accion="tal-zoom" data-id="${esc(c.id)}" data-i="${i}">
          <figcaption>Página ${i + 1} de ${pag.length} · <a href="${esc(src)}" target="_blank" rel="noopener">Abrir en otra pestaña</a></figcaption>
        </figure>`).join('')}
      </div>`;
    }

    function bloqueCV(c) {
      if (!c.cv_texto && !c.cv_url) return '<p class="aclara">No hay CV cargado.</p>';
      const lectura = c.analisis;
      return `${c.cv_url ? `<p><a class="boton claro" href="${esc(c.cv_url)}" target="_blank" rel="noopener">📄 Abrir el CV original</a></p>` : ''}
        ${lectura ? bloqueLectura(lectura)
          : c.cv_texto ? `<button class="boton" data-accion="tal-leer" data-id="${esc(c.id)}">✨ Leer el CV con la IA</button>
            <details class="tal-crudo"><summary>Ver el texto tal cual salió</summary><pre>${esc(c.cv_texto)}</pre></details>`
          : '<p class="aclara">El archivo está, pero no se le pudo sacar el texto. Se puede volver a cargar.</p>'}`;
    }

    function bloqueLectura(a) {
      const lista = (xs, armar) => (Array.isArray(xs) && xs.length ? '<ul>' + xs.map(armar).join('') + '</ul>' : '');
      return `<div class="tal-lectura">
        ${a.perfil ? `<p>${esc(a.perfil)}</p>` : ''}
        ${Array.isArray(a.formacion) && a.formacion.length ? `<b class="tal-sub">Formación</b>${lista(a.formacion, f => `<li><b>${esc(f.titulo || '')}</b>${f.institucion ? ' · ' + esc(f.institucion) : ''}${f.fecha ? ' <small>' + esc(f.fecha) + '</small>' : ''}</li>`)}` : ''}
        ${Array.isArray(a.experiencia) && a.experiencia.length ? `<b class="tal-sub">Experiencia</b>${lista(a.experiencia, x => `<li><b>${esc(x.cargo || '')}</b>${x.empresa ? ' · ' + esc(x.empresa) : ''}${x.fecha ? ' <small>' + esc(x.fecha) + '</small>' : ''}${x.descripcion ? '<br><small>' + esc(x.descripcion) + '</small>' : ''}</li>`)}` : ''}
        ${Array.isArray(a.habilidades) && a.habilidades.length ? `<b class="tal-sub">Habilidades</b><div class="tal-chips">${a.habilidades.slice(0, 20).map(h => `<span class="tal-chip">${esc(h)}</span>`).join('')}</div>` : ''}
      </div>`;
    }

    function bloqueEntrevista(c) {
      const comp = competenciasDe(c.especialidad);
      const r = (c.entrevista && c.entrevista.respuestas) || {};
      return `<form data-tal-entrevista data-id="${esc(c.id)}">
        <p class="aclara">Puntuá lo que pudiste ver. Lo que dejes vacío no cuenta en el puntaje.</p>
        ${comp.map(([clave, titulo, peso, ayuda]) => `
          <fieldset class="tal-comp">
            <legend>${esc(titulo)} <small>${peso}%</small></legend>
            <p class="aclara">${esc(ayuda)}</p>
            <div class="tal-notas">${NOTAS.map(([n, t]) => `
              <label title="${esc(t)}"><input type="radio" name="${esc(clave)}" value="${n}"${Number(r[clave]) === n ? ' checked' : ''}> ${n}</label>`).join('')}</div>
          </fieldset>`).join('')}
        <label class="campo">Lo que te quedó de la charla<textarea name="nota" maxlength="1500" rows="4">${esc((c.entrevista && c.entrevista.nota) || '')}</textarea></label>
        <div class="botones"><button class="boton verde">Guardar la entrevista</button></div>
      </form>`;
    }

    function bloqueDatos(c) {
      return `<form data-tal-datos data-id="${esc(c.id)}">
        <label class="campo">Nombre y apellido<input name="nombre" maxlength="120" value="${esc(c.nombre)}" required></label>
        <label class="campo">Para qué sede
          <select name="sede">${Object.keys(SEDES).map(k => `<option value="${k}"${c.sede === k ? ' selected' : ''}>${esc(SEDES[k])}</option>`).join('')}</select></label>
        <label class="campo">Perfil
          <select name="especialidad">${ESPECIALIDADES.map(k => `<option value="${esc(k)}"${c.especialidad === k ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></label>
        <label class="campo">Título tal como figura en el CV<input name="titulo" maxlength="120" value="${esc(c.titulo || '')}"></label>
        <label class="campo">Celular<input name="telefono" maxlength="40" value="${esc(c.telefono || '')}"></label>
        <label class="campo">Correo<input name="email" type="email" maxlength="120" value="${esc(c.email || '')}"></label>
        <label class="campo">Dónde vive<input name="localidad" maxlength="80" value="${esc(c.localidad || '')}"></label>
        <div class="tal-dos">
          <label class="campo">Matrícula<input name="matricula" maxlength="40" value="${esc(c.matricula || '')}"></label>
          <label class="campo">Provincia<input name="matricula_prov" maxlength="40" value="${esc(c.matricula_prov || '')}"></label>
        </div>
        <label class="campo">Vence la matrícula<input name="matricula_vence" type="date" value="${esc(c.matricula_vence || '')}"></label>
        <label class="campo">Desde cuándo puede empezar
          <select name="disponible">${Object.keys(DISPONIBLE).map(k => `<option value="${esc(k)}"${c.disponible === k ? ' selected' : ''}>${esc(DISPONIBLE[k])}</option>`).join('')}</select></label>
        <label class="campo">Pretensión<input name="pretension" maxlength="60" value="${esc(c.pretension || '')}" placeholder="Lo que pidió"></label>
        <label class="campo">¿Cómo llegó?<input name="origen" maxlength="80" value="${esc(c.origen || '')}"></label>
        <label class="campo">Referencias<textarea name="referencias" maxlength="800" rows="3">${esc(c.referencias || '')}</textarea></label>
        <label class="campo">Notas<textarea name="notas" maxlength="1500" rows="3">${esc(c.notas || '')}</textarea></label>
        <div class="botones"><button class="boton verde">Guardar los datos</button></div>
      </form>`;
    }

    function dialogoFicha(id) {
      const c = fichaDe(id);
      if (!c) return null;
      const pestana = E.talPestana || (paginasDe(c).length ? 'doc' : 'cv');
      const e = ETAPAS[c.etapa] || ETAPAS.nuevo;
      const cuerpo = pestana === 'doc' ? bloqueDocumento(c) : pestana === 'entrevista' ? bloqueEntrevista(c) : pestana === 'datos' ? bloqueDatos(c)
        : pestana === 'video' ? (c.video_url ? `<video src="${esc(c.video_url)}" controls playsinline style="width:100%;border-radius:12px"></video>` : '<p class="aclara">No hay video cargado.</p>')
        : bloqueCV(c);
      return dialogo(`<div class="tal-ficha">
        <div class="tal-fila"><h3 class="sin-mayus">${esc(c.nombre)}</h3><span class="tal-etapa ${esc(c.etapa)}">${e[0]} ${e[1]}</span></div>
        <small>${esc(c.especialidad || '')}${c.titulo && c.titulo !== c.especialidad ? ' · ' + esc(c.titulo) : ''} · ${esc(SEDES[c.sede] || c.sede || '')}${c.telefono ? ' · ' + esc(c.telefono) : ''}${c.email ? ' · ' + esc(c.email) : ''}</small>
        ${c.descarte ? `<p class="tal-descarte"><b>Descartado:</b> ${esc(c.descarte)}</p>` : ''}
        ${c.puntaje != null ? `<p class="tal-puntaje">Puntaje de la entrevista: <b>${c.puntaje}%</b></p>` : ''}
        <nav class="pestanas" role="tablist">
          ${[['doc', '🖼️ Documento'], ['cv', '📄 CV leído'], ['entrevista', '🗣️ Entrevista'], ['video', '🎥 Video'], ['datos', '📝 Datos']]
            .map(([k, t]) => `<button role="tab" data-accion="tal-pestana" data-p="${k}" data-id="${esc(c.id)}" aria-selected="${pestana === k}">${t}</button>`).join('')}
        </nav>
        <div class="tal-cuerpo">${cuerpo}</div>
        <div class="tal-etapas">
          <b class="tal-sub">Mover a</b>
          ${ORDEN_ETAPAS.filter(k => k !== c.etapa).map(k => `<button class="boton claro" data-accion="tal-etapa" data-id="${esc(c.id)}" data-etapa="${k}">${ETAPAS[k][0]} ${ETAPAS[k][1]}</button>`).join('')}
        </div>
        <div class="botones">
          <button class="boton claro" data-accion="tal-cerrar">Cerrar</button>
          <button class="boton claro peligro" data-accion="tal-borrar" data-id="${esc(c.id)}">Quitar de la lista</button>
        </div>
      </div>`, caja => {
        // app.js solo escucha los clics dentro de #app, y un diálogo vive colgado del body: los engancha acá
        caja.addEventListener('click', async ev => {
          if (ev.target === caja) { caja.close(); return; }   // tocar afuera cierra
          const b = ev.target.closest('[data-accion]');
          if (!b || b.tagName === 'SELECT') return;
          const a = b.dataset.accion;
          if (a.indexOf('tal-') !== 0) return;
          ev.preventDefault();
          await accion(a, b);
        });
        const entrevista = caja.querySelector('[data-tal-entrevista]');
        if (entrevista) entrevista.addEventListener('submit', ev => { ev.preventDefault(); guardarEntrevista(c, entrevista, caja); });
        const datosForm = caja.querySelector('[data-tal-datos]');
        if (datosForm) datosForm.addEventListener('submit', ev => { ev.preventDefault(); guardarDatos(c, datosForm, caja); });
      });
    }

    // Visor a pantalla completa: una página por vez, con flechas, y «Más grande» para leer la letra chica.
    function abrirVisor(id, i) {
      const c = fichaDe(id);
      const pag = paginasDe(c);
      if (!c || !pag.length) return;
      i = Math.max(0, Math.min(pag.length - 1, i));
      dialogo(`<div class="tal-visor">
        <div class="tal-visor-barra">
          <span><b>${esc(c.nombre)}</b> · página ${i + 1} de ${pag.length}</span>
          <span class="tal-visor-acc">
            ${i > 0 ? '<button class="boton claro" data-v="ant" aria-label="Página anterior">◀</button>' : ''}
            ${i < pag.length - 1 ? '<button class="boton claro" data-v="sig" aria-label="Página siguiente">▶</button>' : ''}
            <button class="boton claro" data-v="zoom">🔍 Más grande</button>
            <button class="boton" data-v="cerrar">Cerrar</button>
          </span>
        </div>
        <div class="tal-visor-cuerpo"><img src="${esc(pag[i])}" alt="Página ${i + 1} del CV"></div>
      </div>`, caja => {
        const raiz_ = caja.querySelector('.tal-visor');
        const ir = n => { caja.close(); abrirVisor(id, n); };
        const alternarZoom = () => {
          raiz_.classList.toggle('grande');
          const b = caja.querySelector('[data-v="zoom"]');
          if (b) b.textContent = raiz_.classList.contains('grande') ? '🔍 Más chico' : '🔍 Más grande';
        };
        caja.addEventListener('click', ev => {
          if (ev.target === caja) { caja.close(); return; }
          if (ev.target.tagName === 'IMG') { alternarZoom(); return; }
          const b = ev.target.closest('[data-v]');
          if (!b) return;
          if (b.dataset.v === 'cerrar') caja.close();
          else if (b.dataset.v === 'zoom') alternarZoom();
          else if (b.dataset.v === 'ant') ir(i - 1);
          else if (b.dataset.v === 'sig') ir(i + 1);
        });
        caja.addEventListener('keydown', ev => {
          if (ev.key === 'ArrowLeft' && i > 0) ir(i - 1);
          else if (ev.key === 'ArrowRight' && i < pag.length - 1) ir(i + 1);
        });
      });
    }

    async function guardarEntrevista(c, form, caja) {
      const respuestas = {};
      competenciasDe(c.especialidad).forEach(([clave]) => {
        const marcado = form.querySelector('input[name="' + clave + '"]:checked');
        if (marcado) respuestas[clave] = Number(marcado.value);
      });
      const puntaje = puntajeDe(c.especialidad, respuestas);
      try {
        E.tal = await cliente.llamar('tal_entrevista', {
          id: c.id, entrevista: { respuestas: respuestas, nota: form.nota.value, perfil: c.especialidad },
          puntaje: puntaje == null ? undefined : puntaje,
        });
        caja.close();
        aviso('✅ Entrevista guardada' + (puntaje == null ? '' : ' · ' + puntaje + '%'));
        render();
      } catch (e) {
        falla(e);
      }
    }

    async function guardarDatos(c, form, caja) {
      const campos = ['nombre', 'sede', 'especialidad', 'titulo', 'telefono', 'email', 'localidad', 'matricula',
        'matricula_prov', 'matricula_vence', 'disponible', 'pretension', 'origen', 'referencias', 'notas'];
      const candidato = {};
      campos.forEach(k => { if (form[k]) candidato[k] = form[k].value; });
      try {
        E.tal = await cliente.llamar('tal_guardar', { id: c.id, candidato: candidato });
        caja.close();
        aviso('✅ Datos guardados');
        render();
      } catch (e) {
        falla(e);
      }
    }

    // ---------- La lectura del CV con la IA ----------

    let modelos = null;
    async function modeloParaLeer() {
      if (modelos) return modelos;
      const r = await cliente.llamar('tal_ia', { ruta: 'models' });
      let lista = [];
      try { lista = (JSON.parse(r.cuerpo).data || []).map(m => m.id); } catch (e) { /* respuesta rara */ }
      // Se pregunta cuáles hay en vez de clavar un nombre: Groq da de baja modelos cada tanto y la pantalla dejaba de andar
      const preferidos = ['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'];
      modelos = preferidos.find(p => lista.indexOf(p) >= 0) || lista[0] || null;
      if (!modelos) throw new Error('La cuenta de Groq no tiene ningún modelo disponible.');
      return modelos;
    }

    async function leerCV(id) {
      const c = fichaDe(id);
      if (!c || !c.cv_texto) return;
      aviso('✨ Leyendo el CV…');
      try {
        const modelo = await modeloParaLeer();
        const pedido = 'Recibís el texto crudo de un CV sacado de un PDF o de una foto: puede tener palabras pegadas y sin formato. '
          + 'Devolvé SOLO JSON válido, sin explicaciones ni backticks, con esta forma:\n'
          + '{"perfil":"2 a 4 oraciones sobre quién es","experiencia":[{"cargo":"","empresa":"","fecha":"","descripcion":""}],'
          + '"formacion":[{"titulo":"","institucion":"","fecha":""}],"habilidades":[""],"titulo":"el título profesional principal",'
          + '"email":"","telefono":"","localidad":"","matricula":""}\n\nCV:\n';
        const r = await cliente.llamar('tal_ia', {
          ruta: 'chat',
          cuerpo: { model: modelo, temperature: 0.1, max_tokens: 2000, messages: [{ role: 'user', content: pedido + c.cv_texto.slice(0, 12000) }] },
        });
        if (r.estado === 429) { aviso('⏳ La IA está al límite por un rato. Probá de nuevo en unos minutos.'); return; }
        if (r.estado !== 200) { aviso('La IA contestó con un error (' + r.estado + ').'); return; }
        const crudo = JSON.parse(r.cuerpo).choices[0].message.content.replace(/```json/g, '').replace(/```/g, '').trim();
        const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}');
        if (desde < 0 || hasta < 0) throw new Error('la IA no devolvió JSON');
        const a = JSON.parse(crudo.slice(desde, hasta + 1));
        // Lo que la IA encontró y en la ficha está vacío se completa solo; lo que ya estaba cargado a mano no se pisa
        const candidato = { analisis: a };
        [['titulo', 'titulo'], ['email', 'email'], ['telefono', 'telefono'], ['localidad', 'localidad'], ['matricula', 'matricula']]
          .forEach(([de, a_]) => { if (a[de] && !c[a_]) candidato[a_] = String(a[de]).slice(0, 120); });
        E.tal = await cliente.llamar('tal_guardar', { id: id, candidato: candidato });
        if (c.etapa === 'nuevo') E.tal = await cliente.llamar('tal_etapa', { id: id, etapa: 'leido' });
        aviso('✅ CV leído');
        render();
        abrirFicha(id);
      } catch (e) {
        falla(e.codigo ? e : { message: e.message || 'No se pudo leer el CV.' });
      }
    }

    // ---------- Acciones ----------

    let abierta = null;
    function abrirFicha(id) {
      if (abierta) { try { abierta.close(); } catch (e) { /* ya cerrada */ } }
      abierta = dialogoFicha(id);
    }

    async function accion(a, el) {
      const id = el && el.dataset ? el.dataset.id : '';
      if (a === 'tal-nuevo') { dialogoCargar(); return; }
      if (a === 'tal-traer') { traerDeLaAppVieja(); return; }
      if (a === 'tal-ficha') { E.talPestana = paginasDe(fichaDe(id) || {}).length ? 'doc' : 'cv'; abrirFicha(id); return; }
      if (a === 'tal-zoom') { abrirVisor(id, Number(el.dataset.i) || 0); return; }
      if (a === 'tal-pestana') { E.talPestana = el.dataset.p; abrirFicha(id); return; }
      if (a === 'tal-cerrar') { if (abierta) { try { abierta.close(); } catch (e) { /* ya cerrada */ } abierta = null; } return; }
      if (a === 'tal-leer') { await leerCV(id); return; }
      if (a === 'tal-filtro') {
        E.talFiltro = Object.assign({}, E.talFiltro, { [el.dataset.campo]: el.value });
        render();
        return;
      }
      if (a === 'tal-etapa') {
        const etapa = el.dataset.etapa;
        if (etapa === 'descartado') { dialogoDescartar(id); return; }
        try {
          E.tal = await cliente.llamar('tal_etapa', { id: id, etapa: etapa });
          if (abierta) { try { abierta.close(); } catch (e) { /* ya cerrada */ } abierta = null; }
          aviso('✅ ' + ETAPAS[etapa][0] + ' ' + ETAPAS[etapa][1]);
          render();
        } catch (e) { falla(e); }
        return;
      }
      if (a === 'tal-borrar') {
        const c = fichaDe(id);
        dialogo(`<h3 class="sin-mayus">¿Quitar a ${esc(c ? c.nombre : 'este candidato')} de la lista?</h3>
          <p>No se pierde: queda guardado y fuera de la vista. Si lo necesitás de vuelta, avisale a Emanuel.</p>
          <div class="botones"><button class="boton claro" value="cancel" formmethod="dialog">No</button>
          <button class="boton peligro" data-tal-confirma>Sí, quitarlo</button></div>`, caja => {
          caja.querySelector('[data-tal-confirma]').addEventListener('click', async () => {
            try {
              E.tal = await cliente.llamar('tal_borrar', { id: id });
              caja.close();
              if (abierta) { try { abierta.close(); } catch (e) { /* ya cerrada */ } abierta = null; }
              aviso('Quitado de la lista');
              render();
            } catch (e) { falla(e); }
          });
        });
      }
    }

    function dialogoDescartar(id) {
      const c = fichaDe(id);
      dialogo(`<h3 class="sin-mayus">Descartar a ${esc(c ? c.nombre : '')}</h3>
        <p class="bajada" style="margin:0">¿Por qué no sigue? Queda anotado: la próxima búsqueda arranca sabiendo más.</p>
        <label class="campo">Motivo<textarea data-tal-motivo maxlength="300" rows="3" placeholder="No tiene matrícula al día, pidió más de lo que podemos, no le sirve el horario…"></textarea></label>
        <div class="botones"><button class="boton claro" value="cancel" formmethod="dialog">Cancelar</button>
        <button class="boton peligro" data-tal-confirma>Descartar</button></div>`, caja => {
        caja.querySelector('[data-tal-confirma]').addEventListener('click', async () => {
          const motivo = caja.querySelector('[data-tal-motivo]').value.trim();
          if (motivo.length < 5) { aviso('Contanos en pocas palabras por qué se descarta.'); return; }
          try {
            E.tal = await cliente.llamar('tal_etapa', { id: id, etapa: 'descartado', descarte: motivo });
            caja.close();
            if (abierta) { try { abierta.close(); } catch (e) { /* ya cerrada */ } abierta = null; }
            aviso('Descartado');
            render();
          } catch (e) { falla(e); }
        });
      });
    }

    // Trae de una vez los candidatos que quedaron en la app de reclutamiento. El archivo lo baja esa app;
    // acá solo se lee y se manda por tandas, porque un pedido de Apps Script no aguanta cientos de CV juntos.
    function traerDeLaAppVieja() {
      const elegir = document.createElement('input');
      elegir.type = 'file';
      elegir.accept = '.json,application/json';
      elegir.addEventListener('change', async () => {
        const archivo = elegir.files[0];
        if (!archivo) return;
        try {
          const lista = JSON.parse(await archivo.text());
          const candidatos = Array.isArray(lista) ? lista : (lista && Array.isArray(lista.candidatos) ? lista.candidatos : null);
          if (!candidatos || !candidatos.length) { aviso('Ese archivo no tiene candidatos adentro.', true); return; }
          let traidos = 0, salteados = 0, sinNombre = 0;
          for (let i = 0; i < candidatos.length; i += 200) {
            aviso('Trayendo… ' + Math.min(i + 200, candidatos.length) + ' de ' + candidatos.length);
            const r = await cliente.llamar('tal_importar', { candidatos: candidatos.slice(i, i + 200) });
            traidos += r.importados; salteados += r.salteados; sinNombre += r.sin_nombre;
            E.tal = r;
          }
          render();
          aviso('✅ ' + traidos + (traidos === 1 ? ' candidato traído' : ' candidatos traídos')
            + (salteados ? ' · ' + salteados + ' ya estaban' : '')
            + (sinNombre ? ' · ' + sinNombre + ' sin apellido, quedaron afuera' : ''));
        } catch (e) {
          falla(e.codigo ? e : { message: 'No se pudo leer el archivo: ' + (e.message || 'no parece un .json') });
        }
      });
      elegir.click();
    }

    // La búsqueda se escribe sin volver a dibujar toda la pantalla: así no se pierde el cursor
    function alEscribir(el) {
      E.talFiltro = Object.assign({}, E.talFiltro, { busca: el.value });
      const caja = document.querySelector('.tal-lista');
      if (!caja) { render(); return; }
      const lista = filtrados();
      caja.innerHTML = lista.length ? lista.map(tarjeta).join('') : '';
    }

    return { vista, cargar, cargarPrimera, cargado, accion, alEscribir, soloCarga };
  }

  raiz.PulsoTalentos = { crear: crear, puntajeDe: puntajeDe, competenciasDe: competenciasDe, tipoDeArchivo: tipoDeArchivo, ETAPAS: ETAPAS, SEDES: SEDES };
})(typeof window !== 'undefined' ? window : globalThis);
