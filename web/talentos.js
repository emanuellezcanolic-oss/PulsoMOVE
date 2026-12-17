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

  // Cada página que se guarda: ancho suficiente para leer la letra chica sin que pese de más
  const ANCHO_PAGINA = 1400;
  const MAX_PAGINAS_DOC = 12;               // lo que guarda el servidor por candidato
  const MAX_LETRAS_PAGINA = 1400000;        // un poco menos que el tope del servidor, para que nunca la rechace
  // Igual que el servidor: dos veces el mismo nombre, sin mayúsculas ni espacios de más, es la misma persona
  const nombreClave = n => String(n == null ? '' : n).toLowerCase().replace(/\s+/g, ' ').trim();

  // Pasa lo dibujado a un JPEG que entre en lo que acepta el servidor: primero baja la calidad y, si no alcanza, el tamaño
  function aJpegChico(lienzo) {
    let l = lienzo;
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      for (const q of [0.8, 0.68, 0.55, 0.42]) {
        const url = l.toDataURL('image/jpeg', q);
        if (url.length <= MAX_LETRAS_PAGINA) return url;
      }
      const chico = document.createElement('canvas');
      chico.width = Math.round(l.width * 0.8);
      chico.height = Math.round(l.height * 0.8);
      chico.getContext('2d').drawImage(l, 0, 0, chico.width, chico.height);
      l = chico;
    }
    throw new Error('La página pesa demasiado');
  }

  async function paginaDePdfAJpeg(pag) {
    const base = pag.getViewport({ scale: 1 });
    const vp = pag.getViewport({ scale: Math.min(3, ANCHO_PAGINA / base.width) });
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(vp.width);
    lienzo.height = Math.round(vp.height);
    const c = lienzo.getContext('2d');
    c.fillStyle = '#fff';                   // un PDF sin fondo salía negro al pasarlo a JPEG
    c.fillRect(0, 0, lienzo.width, lienzo.height);
    await pag.render({ canvasContext: c, viewport: vp }).promise;
    return aJpegChico(lienzo);
  }

  // El texto de un PDF y sus páginas como imágenes. El workerSrc hay que ponerlo sí o sí: sin eso, el primer PDF roto
  // deja a pdf.js inservible por el resto de la sesión. Si una página no se puede dibujar, el resto sigue.
  async function analizarPdf(file) {
    await cargarScript(PDFJS);
    const pdfjs = raiz.pdfjsLib;
    if (!pdfjs) throw new Error('pdf.js no cargó');
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: buf }).promise;
    const partes = [], paginas = [];
    for (let i = 1; i <= Math.min(doc.numPages, 12); i++) {
      const pag = await doc.getPage(i);
      try {
        const t = await pag.getTextContent();
        partes.push(t.items.map(x => x.str).join(' '));
      } catch (e) { /* una página sin texto no frena a las demás */ }
      if (i <= MAX_PAGINAS_DOC) {
        try { paginas.push(await paginaDePdfAJpeg(pag)); } catch (e) { console.error('No se pudo dibujar la página ' + i, e); }
      }
    }
    return { texto: partes.join('\n').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO), paginas: paginas };
  }

  // Una foto de CV como una página: se achica si es enorme (una foto de celular pesa varios MB) y se pasa a JPEG
  async function fotoAPagina(file) {
    let fuente = null, ancho = 0, alto = 0;
    if (raiz.createImageBitmap) {
      try { fuente = await raiz.createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {
        try { fuente = await raiz.createImageBitmap(file); } catch (e2) { fuente = null; }
      }
      if (fuente) { ancho = fuente.width; alto = fuente.height; }
    }
    if (!fuente) {
      const url = URL.createObjectURL(file);
      try {
        fuente = await new Promise((ok, mal) => {
          const i = new Image();
          i.onload = () => ok(i);
          i.onerror = () => mal(new Error('No se pudo abrir la imagen'));
          i.src = url;
        });
      } finally { URL.revokeObjectURL(url); }
      ancho = fuente.naturalWidth; alto = fuente.naturalHeight;
    }
    if (!ancho || !alto) throw new Error('La imagen está vacía');
    const escala = Math.min(1, ANCHO_PAGINA / ancho);
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(alto * escala);
    const c = lienzo.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, lienzo.width, lienzo.height);
    c.drawImage(fuente, 0, 0, lienzo.width, lienzo.height);
    return aJpegChico(lienzo);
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

    // Las imágenes de los documentos se piden de a una y se recuerdan un rato, así volver a abrir un candidato es instantáneo.
    // Un documento son varias páginas de cientos de KB: nada de esto viaja con la lista, solo se pide al abrir la pestaña Documento.
    const docs = {};            // 'idCandidato:n' → imagen lista para mostrar
    const docsOrden = [];       // para soltar las más viejas y que la pantalla no engorde sin límite
    const docsEnVuelo = {};     // lo que se está pidiendo ahora mismo, para no pedirlo dos veces
    function pedirPagina(id, n) {
      const k = id + ':' + n;
      if (docs[k]) return Promise.resolve(docs[k]);
      if (!docsEnVuelo[k]) {
        docsEnVuelo[k] = cliente.llamar('tal_doc_ver', { id: id, n: n })
          .then(r => {
            docs[k] = r.datos;
            docsOrden.push(k);
            while (docsOrden.length > 24) delete docs[docsOrden.shift()];
            return r.datos;
          })
          .finally(() => { delete docsEnVuelo[k]; });
      }
      return docsEnVuelo[k];
    }

    // Sube las páginas de un candidato, de a una y en orden, con un reintento por página. Devuelve cuántas subió y, si
    // alguna falló dos veces seguidas, el error (se corta ahí: lo que ya subió queda y se puede seguir después).
    async function subirPaginas(id, paginas, desde, alAvanzar) {
      let subidas = 0;
      for (let i = desde; i < paginas.length; i++) {
        let ultimo = null;
        for (let intento = 0; intento < 2; intento++) {
          try {
            await cliente.llamar('tal_doc_subir', { id: id, n: i, datos: paginas[i] });
            ultimo = null;
            break;
          } catch (e) { ultimo = e; }
        }
        if (ultimo) return { subidas: subidas, fallo: ultimo };
        subidas++;
        delete docs[id + ':' + i];          // si había una versión en memoria, ya no vale
        if (alAvanzar) alAvanzar(i + 1, paginas.length);
      }
      return { subidas: subidas, fallo: null };
    }

    // Dice qué pasó con palabras que sirvan: el error técnico no le dice nada a quien está cargando un CV
    function motivoDeFallo(e) {
      const c = e && e.codigo;
      if (c === 'prohibido') return 'No tenés permiso para subir este documento.';
      if (c === 'datos_invalidos') return 'El servidor no aceptó la página. Si pasa con todos los documentos, falta actualizar el backend de Google.';
      if (c === 'interno') return 'Falló el servidor al guardar en Drive. Si pasa siempre, falta autorizar Drive en Google (la función autorizarDrive, una sola vez).';
      return (e && e.message) || 'No se pudo subir.';
    }

    // En una PC compartida, recepción sale y coordinación entra SIN recargar la página: lo que quedó en memoria es de la
    // otra persona (otra lista, otro permiso, y sus documentos). Se reconoce por el token, que cambia en cada ingreso.
    const sesionActual = () => ((cliente.sesion() || {}).token || '');
    function sinRastrosDeOtraSesion() {
      if (E.talSesion === sesionActual()) return;
      E.talSesion = sesionActual();
      E.tal = null;
      E.talSoloCarga = undefined;
      E.talSinServidor = false;
      E.talFiltro = undefined;
      E.talPestana = undefined;
      Object.keys(docs).forEach(k => delete docs[k]);
      docsOrden.length = 0;
    }
    const datos = () => (E.tal && E.talSesion === sesionActual() ? E.tal : null);
    const soloCarga = () => !!(datos() && datos().solo_carga);
    const cargado = () => !!datos();

    // La web y el servidor se publican por separado: si la web salió primero, el servidor todavía no conoce las acciones
    // de Talentos y contesta «datos_invalidos». En vez de un error suelto, la pantalla lo explica.
    function sinServidor(e) {
      if (!e || e.codigo !== 'datos_invalidos') return false;
      E.talSinServidor = true;
      E.tal = { candidatos: [], mios: [], total: 0, nuevos: 0, solo_carga: !!E.talSoloCarga };
      return true;
    }

    async function cargar() {
      sinRastrosDeOtraSesion();
      if (!E.tal || E.talSoloCarga === undefined) return cargarPrimera();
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
      sinRastrosDeOtraSesion();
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
        <div class="tal-barra-acc">
          <button class="boton verde" data-accion="tal-nuevo">➕ Cargar un candidato</button>
          ${tiene && tiene('admin') ? '<button class="boton claro" data-accion="tal-revisar">🔎 Revisar documentos</button>' : ''}
        </div>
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
        <div class="botones"><button type="button" class="boton claro" data-tal-cancelar>Cancelar</button><button class="boton verde" data-tal-guardar>Guardar</button></div>`;
    }

    function dialogoCargar() {
      const d = dialogo(`<form data-tal-form>${formularioCarga()}</form>`, caja => {
        const form = caja.querySelector('[data-tal-form]');
        caja.querySelector('[data-tal-cancelar]').addEventListener('click', () => caja.close());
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
            let cvTexto = '', paginas = [], videoUrl = '', avisoVideo = '';
            if (archivoCv) {
              const tipo = tipoDeArchivo(archivoCv);
              if (tipo !== 'pdf' && tipo !== 'imagen') {
                boton.disabled = false;
                decir('Ese archivo no se puede leer. Subí el CV como PDF o como foto.');
                return;
              }
              // Si algo de esto falla el candidato se guarda igual: el texto o el documento se pueden subir después desde la ficha
              try {
                if (tipo === 'pdf') {
                  decir('Leyendo el CV…');
                  const r = await analizarPdf(archivoCv);
                  cvTexto = r.texto;
                  paginas = r.paginas;
                } else {
                  decir('Preparando el documento…');
                  paginas = [await fotoAPagina(archivoCv)];
                  decir('Leyendo la foto del CV…');
                  try { cvTexto = await textoDeImagen(archivoCv, p => decir('Leyendo la foto del CV… ' + p + '%')); } catch (e) { /* sin texto: igual se guarda con su documento */ }
                }
              } catch (e) {
                console.error('No se pudo preparar el CV', e);
              }
            }
            if (archivoVideo) {
              // El video sigue yendo a Cloudinary (es demasiado grande para Drive a través del servidor). Si falla, no se pierde el resto.
              try {
                decir('Subiendo el video…');
                videoUrl = await subirACloudinary(archivoVideo, 'video', p => decir('Subiendo el video… ' + p + '%'));
              } catch (e) {
                avisoVideo = ' · el video no se pudo subir (' + (e.message || 'error') + '): se puede agregar después';
              }
            }
            decir('Guardando…');
            const r = await cliente.llamar('tal_cargar', {
              nombre: nombre, sede: form.sede.value, especialidad: form.especialidad.value,
              telefono: form.telefono.value, email: form.email.value, origen: form.origen.value,
              video_url: videoUrl, cv_texto: cvTexto,
            });
            // Recepción recibe solo lo suyo; quien ve todo necesita la lista entera, que esta respuesta no trae
            if (r.solo_carga) E.tal = r; else await cargar();
            let avisoDoc = '';
            if (paginas.length) {
              decir('Subiendo el documento…');
              const sub = await subirPaginas(r.id, paginas, 0, (n, t) => decir('Subiendo el documento… ' + n + ' de ' + t));
              if (sub.fallo) avisoDoc = ' · el documento no se pudo subir (' + motivoDeFallo(sub.fallo) + ') y coordinación lo puede subir desde la ficha';
              else avisoDoc = ' con su documento';
              if (!r.solo_carga) await cargar();
            } else if (archivoCv) {
              avisoDoc = ' · el CV no se pudo leer; coordinación lo puede subir desde la ficha';
            }
            d.close();
            aviso('✅ ' + nombre + ' quedó cargado' + avisoDoc + avisoVideo + (archivoCv ? '' : ' (sin CV)'), !!(avisoVideo || (avisoDoc && avisoDoc.indexOf('no se pudo') >= 0)));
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
    // Las páginas que viven en Drive ('drive') no vienen con la lista: se piden de a una, la primera enseguida, y aparecen mientras se lee.
    function bloqueDocumento(c) {
      const pag = paginasDe(c);
      if (!pag.length) {
        return `<p class="aclara">No hay un documento guardado para ver acá.</p>
          ${c.cv_url ? `<p><a class="boton" href="${esc(c.cv_url)}" target="_blank" rel="noopener">📄 Abrir el CV original</a></p>` : ''}
          <p><button class="boton ${c.cv_url ? 'claro' : ''}" data-accion="tal-subir-doc" data-id="${esc(c.id)}">📎 Subir el documento (PDF o foto)</button></p>`;
      }
      return `<div class="tal-doc">
        <div class="tal-doc-barra"><b>${pag.length} ${pag.length === 1 ? 'página' : 'páginas'}</b><span>Tocá una página para verla a pantalla completa.</span></div>
        ${pag.map((entrada, i) => {
          const enDrive = entrada === 'drive';
          return `<figure class="tal-pag${enDrive ? ' cargando' : ''}" data-i="${i}">
            <img ${enDrive ? '' : `src="${esc(entrada)}" loading="lazy"`} alt="Página ${i + 1} del CV" data-accion="tal-zoom" data-id="${esc(c.id)}" data-i="${i}">
            ${enDrive ? '<div class="tal-pag-espera">Cargando la página…</div>' : ''}
            <figcaption>Página ${i + 1} de ${pag.length}${enDrive ? '' : ` · <a href="${esc(entrada)}" target="_blank" rel="noopener">Abrir en otra pestaña</a>`}</figcaption>
          </figure>`;
        }).join('')}
      </div>`;
    }

    // Pide las páginas de Drive una tras otra y las va poniendo en su lugar. Si se cierra la ficha se deja de pedir.
    function cargarPaginasDrive(c, caja) {
      const pag = paginasDe(c);
      (async () => {
        for (let i = 0; i < pag.length; i++) {
          if (pag[i] !== 'drive') continue;
          if (!caja.isConnected) return;
          const figura = () => caja.querySelector('.tal-pag[data-i="' + i + '"]');
          try {
            const src = await pedirPagina(c.id, i);
            const f = figura();
            if (f) { f.querySelector('img').src = src; f.classList.remove('cargando'); }
          } catch (e) {
            const f = figura();
            if (f) {
              f.classList.remove('cargando');
              f.classList.add('error');
              f.querySelector('.tal-pag-espera').textContent = 'No se pudo cargar esta página. Probá de nuevo en un momento.';
            }
          }
        }
      })();
    }

    // El CV ordenado como en la app de reclutamiento: encabezado y una sección por tema. Si todavía no está ordenado, al
    // abrir esta pestaña lo ordena la IA sola; el texto crudo queda plegado abajo por si hace falta.
    const ordenado = a => !!(a && (a.perfil || (a.experiencia || []).length || (a.formacion || []).length));
    const ordenando = {}, sinOrdenar = {};

    function bloqueCV(c) {
      if (!c.cv_texto && !c.cv_url) return '<p class="aclara">No hay CV cargado.</p>';
      const original = c.cv_url ? `<p><a class="boton claro" href="${esc(c.cv_url)}" target="_blank" rel="noopener">📄 Abrir el CV original</a></p>` : '';
      if (!c.cv_texto) return original + (ordenado(c.analisis) ? bloqueLectura(c, c.analisis)
        : '<p class="aclara">El archivo está, pero no se le pudo sacar el texto. Se puede volver a cargar.</p>');
      const crudo = `<details class="tal-crudo"><summary>Ver el texto tal cual salió</summary><pre>${esc(c.cv_texto)}</pre></details>`;
      if (ordenado(c.analisis)) {
        return `${original}${bloqueLectura(c, c.analisis)}${crudo}
          <p><button class="boton claro" data-accion="tal-leer" data-id="${esc(c.id)}">🔄 Ordenar de nuevo</button></p>`;
      }
      const estado = sinOrdenar[c.id]
        ? `<p class="aclara">${esc(sinOrdenar[c.id])}</p><button class="boton" data-accion="tal-leer" data-id="${esc(c.id)}">✨ Ordenar el CV con la IA</button>`
        : '<p class="tal-ordenando">✨ La IA está ordenando el CV…</p>';
      return `${original}${estado}${crudo}`;
    }

    function bloqueLectura(c, a) {
      const hay = xs => (Array.isArray(xs) ? xs.filter(Boolean) : []);
      const seccion = (icono, titulo, items, cuerpo) => (items ? `<details class="tal-sec" open>
        <summary><span class="tal-sec-ico">${icono}</span><b>${titulo}</b><span class="tal-sec-n">${items}</span></summary>
        <div class="tal-sec-cuerpo">${cuerpo}</div></details>` : '');
      const entradas = (xs, titulo, lugar) => xs.map(x => `<div class="tal-item">
          <div class="tal-item-cab"><b>${esc(x[titulo] || '')}</b>${x.fecha ? `<span class="tal-item-fecha">${esc(x.fecha)}</span>` : ''}</div>
          ${x[lugar] ? `<div class="tal-item-lugar">${esc(x[lugar])}</div>` : ''}${x.descripcion ? `<p>${esc(x.descripcion)}</p>` : ''}
        </div>`).join('');
      const ICONOS = { email: '📧', telefono: '📞', ubicacion: '📍', web: '🌐' };
      // lo que la lectura no encontró se completa con lo cargado en la ficha
      let contacto = hay(a.contacto).filter(x => x.valor);
      if (!contacto.length) contacto = [['email', c.email], ['telefono', c.telefono], ['ubicacion', c.localidad]]
        .filter(([, v]) => v).map(([tipo, valor]) => ({ tipo: tipo, valor: valor }));
      const iniciales = String(c.nombre || '?').split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase();
      const exp = hay(a.experiencia), form = hay(a.formacion), cap = hay(a.capacitaciones), hab = hay(a.habilidades), idi = hay(a.idiomas);
      return `<div class="tal-cv">
        <div class="tal-cv-cab"><span class="tal-avatar">${esc(iniciales)}</span>
          <div><small>Currículum vitae</small><b>${esc(c.nombre)}</b><span>${esc(c.titulo || c.especialidad || '')}</span></div></div>
        ${seccion('📬', 'Contacto', contacto.length, contacto.map(x => `<div>${ICONOS[x.tipo] || '📌'} ${esc(x.valor)}</div>`).join(''))}
        ${seccion('🎯', 'Perfil profesional', a.perfil ? 1 : 0, `<p>${esc(a.perfil || '')}</p>`)}
        ${seccion('💼', 'Experiencia laboral', exp.length, entradas(exp, 'cargo', 'empresa'))}
        ${seccion('🎓', 'Formación', form.length, entradas(form, 'titulo', 'institucion'))}
        ${seccion('📚', 'Capacitaciones', cap.length, entradas(cap, 'nombre', 'institucion'))}
        ${seccion('⚡', 'Habilidades', hab.length, `<div class="tal-chips">${hab.slice(0, 30).map(h => `<span class="tal-chip">${esc(h)}</span>`).join('')}</div>`)}
        ${seccion('🌐', 'Idiomas', idi.length, idi.map(x => `<div class="tal-item-cab"><b>${esc(x.idioma || '')}</b><span class="tal-item-fecha">${esc(x.nivel || '')}</span></div>`).join(''))}
      </div>`;
    }

    // Se pide una sola vez por candidato; si falla queda el botón para reintentar
    function ordenarSiHaceFalta(c) {
      if (!c.cv_texto || ordenado(c.analisis) || ordenando[c.id] || sinOrdenar[c.id]) return;
      leerCV(c.id, true);
    }

    function bloqueEntrevista(c) {
      const E_ = raiz.PulsoEntrevista;
      const x = E_.normalizar(c.entrevista);
      const total = E_.puntaje(c.especialidad, x.respuestas);
      const bloques = E_.bloques(c.especialidad);
      const fecha = v => `value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '')}"`;
      return `<form data-tal-entrevista data-id="${esc(c.id)}">
        <div class="tal-total" data-tal-total>${resumenEntrevista(c.especialidad, x.respuestas, total)}</div>
        <p class="aclara">Rojo 1-2 · Amarillo 3 · Verde 4-5</p>
        ${bloques.map((b, i) => `
          <h4 class="tal-bloque" style="border-color:${esc(b.color)}">${esc(b.titulo)}</h4>
          ${b.preguntas.map((q, j) => {
            const k = 'b' + i + 'q' + j;
            return `<fieldset class="tal-comp">
              <legend>${esc(q.texto)}</legend>
              <p class="aclara">💡 ${esc(q.hint)}</p>
              <div class="tal-notas">${[1, 2, 3, 4, 5].map(n => `
                <label class="tal-n${n}"><input type="radio" name="${k}" value="${n}"${Number(x.respuestas[k]) === n ? ' checked' : ''}> ${n}</label>`).join('')}</div>
              <textarea name="obs_${k}" maxlength="600" rows="2" placeholder="Observación…" aria-label="Observación">${esc(x.obs[k] || '')}</textarea>
            </fieldset>`;
          }).join('')}`).join('')}
        <button type="button" class="boton claro" data-accion="tal-entrevista-ia" data-id="${esc(c.id)}">🤖 Analizar con IA · veredicto psicológico</button>
        ${x.ia ? `<div class="tal-ia">${esc(x.ia)}</div>` : ''}
        <h4 class="tal-bloque">✅ Checklist de seguimiento</h4>
        ${E_.SEGUIMIENTO.map(([k, t, conFecha]) => `
          <div class="tal-check"><label><input type="checkbox" name="seg_${k}"${x.seguimiento[k] ? ' checked' : ''}> ${t}</label>
            ${conFecha ? `<input type="date" name="seg_${k}_fecha" aria-label="Fecha" ${fecha(x.seguimiento[k + '_fecha'])}>` : ''}</div>`).join('')}
        <label class="campo">📝 Notas generales<textarea name="notas" maxlength="3000" rows="4">${esc(x.notas)}</textarea></label>
        <label class="campo">📅 Próximo contacto<input type="date" name="proximo" ${fecha(x.proximo)}></label>
        <div class="botones"><button class="boton verde">Guardar la entrevista</button></div>
      </form>`;
    }

    function resumenEntrevista(perfil, respuestas, total) {
      if (total == null) return '<b>Puntaje de entrevista</b>: todavía sin puntuar';
      const v = raiz.PulsoEntrevista.veredicto(total);
      const sin = raiz.PulsoEntrevista.faltan(perfil, respuestas);
      return `<b>Puntaje de entrevista</b>: <span class="tal-num">${total}/100</span> <span class="tal-veredicto ${v.clase}">${v.texto}</span>`
        + (sin ? `<br><small>${sin === 1 ? 'Falta 1 pregunta' : 'Faltan ' + sin + ' preguntas'}: cada una sin puntuar cuenta como cero.</small>` : '');
    }

    // Lo que está en el formulario, con la misma forma que se guarda
    function leerEntrevista(c, form) {
      const E_ = raiz.PulsoEntrevista;
      const previa = E_.normalizar(c.entrevista);
      const respuestas = Object.assign({}, previa.respuestas), obs = Object.assign({}, previa.obs), seguimiento = {};
      E_.claves(c.especialidad).forEach(({ clave }) => {
        const marcado = form.querySelector('input[name="' + clave + '"]:checked');
        if (marcado) respuestas[clave] = Number(marcado.value);
        const t = form.querySelector('[name="obs_' + clave + '"]').value.trim();
        if (t) obs[clave] = t; else delete obs[clave];
      });
      E_.SEGUIMIENTO.forEach(([k, , conFecha]) => {
        if (form.querySelector('[name="seg_' + k + '"]').checked) seguimiento[k] = true;
        const f = conFecha ? form.querySelector('[name="seg_' + k + '_fecha"]').value : '';
        if (f) seguimiento[k + '_fecha'] = f;
      });
      return { respuestas: respuestas, obs: obs, seguimiento: seguimiento, ia: previa.ia, notas: form.querySelector('[name="notas"]').value,
        proximo: form.querySelector('[name="proximo"]').value, perfil: c.especialidad };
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

    // El número guardado puede ser el del CV (lo traía la app vieja): si hay preguntas puntuadas manda la entrevista
    function puntajeDeFicha(c) {
      const E_ = raiz.PulsoEntrevista;
      const p = E_.puntaje(c.especialidad, E_.normalizar(c.entrevista).respuestas);
      if (p != null) return `<p class="tal-puntaje">Puntaje de la entrevista: <b>${p}%</b></p>`;
      return c.puntaje != null ? `<p class="tal-puntaje">Puntaje del CV: <b>${c.puntaje}%</b></p>` : '';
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
        ${puntajeDeFicha(c)}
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
        if (pestana === 'doc') cargarPaginasDrive(c, caja);
        caja.dataset.talId = c.id;
        caja.dataset.talPestana = pestana;
        if (pestana === 'cv') setTimeout(() => ordenarSiHaceFalta(c), 0);   // después: así «abierta» ya es esta ficha
        const entrevista = caja.querySelector('[data-tal-entrevista]');
        if (entrevista) {
          entrevista.addEventListener('submit', ev => { ev.preventDefault(); guardarEntrevista(c, entrevista, caja); });
          entrevista.addEventListener('change', () => {
            const x = leerEntrevista(c, entrevista);
            entrevista.querySelector('[data-tal-total]').innerHTML = resumenEntrevista(c.especialidad, x.respuestas, raiz.PulsoEntrevista.puntaje(c.especialidad, x.respuestas));
          });
        }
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
      const enDrive = pag[i] === 'drive';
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
        <div class="tal-visor-cuerpo">
          <img ${enDrive ? 'hidden' : `src="${esc(pag[i])}"`} alt="Página ${i + 1} del CV">
          ${enDrive ? '<div class="tal-visor-espera">Cargando la página…</div>' : ''}
        </div>
      </div>`, caja => {
        const raiz_ = caja.querySelector('.tal-visor');
        const ir = n => { caja.close(); abrirVisor(id, n); };
        const alternarZoom = () => {
          raiz_.classList.toggle('grande');
          const b = caja.querySelector('[data-v="zoom"]');
          if (b) b.textContent = raiz_.classList.contains('grande') ? '🔍 Más chico' : '🔍 Más grande';
        };
        if (enDrive) {
          pedirPagina(id, i).then(src => {
            if (!caja.isConnected) return;
            const img = caja.querySelector('.tal-visor-cuerpo img');
            img.src = src;
            img.hidden = false;
            const e = caja.querySelector('.tal-visor-espera');
            if (e) e.remove();
          }).catch(() => {
            const e = caja.querySelector('.tal-visor-espera');
            if (e) e.textContent = 'No se pudo cargar esta página. Probá de nuevo en un momento.';
          });
        }
        // la que sigue se pide por adelantado: pasar de página es instantáneo
        if (i + 1 < pag.length && pag[i + 1] === 'drive') pedirPagina(id, i + 1).catch(() => {});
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

    async function mandarEntrevista(c, entrevista) {
      const puntaje = raiz.PulsoEntrevista.puntaje(c.especialidad, entrevista.respuestas);
      E.tal = await cliente.llamar('tal_entrevista', { id: c.id, entrevista: entrevista, puntaje: puntaje == null ? undefined : puntaje });
      return puntaje;
    }

    async function guardarEntrevista(c, form, caja) {
      try {
        const puntaje = await mandarEntrevista(c, leerEntrevista(c, form));
        caja.close();
        aviso('✅ Entrevista guardada' + (puntaje == null ? '' : ' · ' + puntaje + '%'));
        render();
      } catch (e) {
        falla(e);
      }
    }

    // Primero guarda lo que está escrito (así el análisis no se hace sobre algo que después se pierde) y después pregunta
    async function analizarEntrevista(id, boton) {
      const c = fichaDe(id);
      const form = boton.closest('form');
      if (!c || !form) return;
      boton.disabled = true;
      boton.textContent = '🤖 Analizando…';
      try {
        const entrevista = leerEntrevista(c, form);
        await mandarEntrevista(c, entrevista);
        const modelo = await modeloParaLeer();
        const r = await cliente.llamar('tal_ia', {
          ruta: 'chat',
          cuerpo: { model: modelo, temperature: 0.4, max_tokens: 800, messages: [{ role: 'user', content: raiz.PulsoEntrevista.pedidoIA(c, entrevista) }] },
        });
        if (r.estado === 429) { aviso('⏳ La IA está al límite por un rato. Lo que puntuaste quedó guardado.', true); return; }
        if (r.estado !== 200) { aviso('La IA contestó con un error (' + r.estado + '). Lo que puntuaste quedó guardado.', true); return; }
        entrevista.ia = String(JSON.parse(r.cuerpo).choices[0].message.content).trim().slice(0, 6000);
        await mandarEntrevista(c, entrevista);
        render();
        abrirFicha(id);
      } catch (e) {
        falla(e.codigo ? e : { message: e.message || 'No se pudo analizar la entrevista.' });
      } finally {
        boton.disabled = false;
        boton.textContent = '🤖 Analizar con IA · veredicto psicológico';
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

    async function leerCV(id, solo) {
      const c = fichaDe(id);
      if (!c || !c.cv_texto || ordenando[id]) return;
      ordenando[id] = true;
      delete sinOrdenar[id];
      // la ficha se vuelve a dibujar solo si todavía se está mirando este CV
      const sigueAca = () => abierta && abierta.isConnected && abierta.open && abierta.dataset.talId === id && abierta.dataset.talPestana === 'cv';
      const fallo = t => { sinOrdenar[id] = t; if (!solo) aviso(t, true); };
      if (!solo && sigueAca()) abrirFicha(id);
      try {
        const modelo = await modeloParaLeer();
        const pedido = 'Recibís el texto crudo de un CV sacado de un PDF o de una foto: puede tener palabras pegadas, letras separadas y sin formato. '
          + 'Devolvé SOLO JSON válido, sin explicaciones ni backticks, con esta forma:\n'
          + '{"contacto":[{"tipo":"email|telefono|ubicacion|web","valor":""}],"perfil":"2 a 4 oraciones sobre quién es",'
          + '"experiencia":[{"cargo":"","empresa":"","fecha":"","descripcion":""}],"formacion":[{"titulo":"","institucion":"","fecha":""}],'
          + '"capacitaciones":[{"nombre":"","institucion":"","fecha":""}],"habilidades":[""],"idiomas":[{"idioma":"","nivel":""}],'
          + '"titulo":"el título o profesión principal","puesto":"Kinesiólogo|Entrenador|Nutricionista|Recepcionista|Otro",'
          + '"email":"","telefono":"","localidad":"","matricula":""}\nNo inventes: lo que no esté en el CV va vacío.\n\nCV:\n';
        const r = await cliente.llamar('tal_ia', {
          ruta: 'chat',
          cuerpo: { model: modelo, temperature: 0.1, max_tokens: 3000, messages: [{ role: 'user', content: pedido + c.cv_texto.slice(0, 12000) }] },
        });
        if (r.estado === 429) { fallo('⏳ La IA está al límite por un rato. Probá de nuevo en unos minutos.'); return; }
        if (r.estado !== 200) { fallo('La IA contestó con un error (' + r.estado + ').'); return; }
        const crudo = JSON.parse(r.cuerpo).choices[0].message.content.replace(/```json/g, '').replace(/```/g, '').trim();
        const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}');
        if (desde < 0 || hasta < 0) throw new Error('la IA no devolvió JSON');
        const a = JSON.parse(crudo.slice(desde, hasta + 1));
        if (!ordenado(a)) throw new Error('la IA no encontró qué ordenar');
        // Lo que la IA encontró y en la ficha está vacío se completa solo; lo que ya estaba cargado a mano no se pisa
        const candidato = { analisis: Object.assign({}, c.analisis || {}, a) };
        [['titulo', 'titulo'], ['email', 'email'], ['telefono', 'telefono'], ['localidad', 'localidad'], ['matricula', 'matricula']]
          .forEach(([de, a_]) => { if (a[de] && !c[a_]) candidato[a_] = String(a[de]).slice(0, 120); });
        if (c.especialidad === 'Otro' && a.puesto !== 'Otro' && ESPECIALIDADES.indexOf(a.puesto) >= 0) candidato.especialidad = a.puesto;
        E.tal = await cliente.llamar('tal_guardar', { id: id, candidato: candidato });
        // ordenarlo al abrir no mueve de etapa: eso pasa cuando alguien lo pide
        if (!solo && c.etapa === 'nuevo') E.tal = await cliente.llamar('tal_etapa', { id: id, etapa: 'leido' });
        if (!solo) aviso('✅ CV ordenado');
        render();
      } catch (e) {
        console.error('No se pudo ordenar el CV', e);
        fallo(e && e.codigo && e.message ? e.message : 'No se pudo ordenar el CV. Probá de nuevo.');
      } finally {
        delete ordenando[id];
        if (sigueAca()) abrirFicha(id);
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
      if (a === 'tal-subir-doc') { subirDocumentoDeFicha(id); return; }
      if (a === 'tal-revisar') { await revisarDocumentos(); return; }
      if (a === 'tal-entrevista-ia') { await analizarEntrevista(id, el); return; }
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
          <div class="botones"><button type="button" class="boton claro" data-tal-cancelar>No</button>
          <button class="boton peligro" data-tal-confirma>Sí, quitarlo</button></div>`, caja => {
          caja.querySelector('[data-tal-cancelar]').addEventListener('click', () => caja.close());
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
        <div class="botones"><button type="button" class="boton claro" data-tal-cancelar>Cancelar</button>
        <button class="boton peligro" data-tal-confirma>Descartar</button></div>`, caja => {
        caja.querySelector('[data-tal-cancelar]').addEventListener('click', () => caja.close());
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

    // Sube el documento de un candidato desde su ficha (cuando no se pudo al cargarlo, o nunca tuvo): PDF o foto → páginas.
    // También saca el texto si la ficha no lo tenía, así queda lista para «Leer el CV con la IA».
    function subirDocumentoDeFicha(id) {
      const c = fichaDe(id);
      if (!c) return;
      const elegir = document.createElement('input');
      elegir.type = 'file';
      elegir.accept = '.pdf,image/*';
      elegir.addEventListener('change', async () => {
        const archivo = elegir.files[0];
        if (!archivo) return;
        if (archivo.size > MAX_ARCHIVO) { aviso('Ese archivo pesa más de 25 MB. Mandá uno más liviano.', true); return; }
        try {
          const tipo = tipoDeArchivo(archivo);
          if (tipo !== 'pdf' && tipo !== 'imagen') { aviso('Ese archivo no se puede leer. Subí un PDF o una foto.', true); return; }
          aviso('Preparando el documento…');
          let paginas = [], texto = '';
          if (tipo === 'pdf') { const r = await analizarPdf(archivo); paginas = r.paginas; texto = r.texto; }
          else { paginas = [await fotoAPagina(archivo)]; }
          if (!paginas.length) { aviso('No se pudo armar el documento de ese archivo.', true); return; }
          const r = await subirPaginas(id, paginas, 0, (n, t) => aviso('Subiendo el documento… ' + n + ' de ' + t));
          if (r.fallo) aviso('El documento no se pudo subir: ' + motivoDeFallo(r.fallo), true);
          else {
            if (texto && !c.cv_texto) await cliente.llamar('tal_guardar', { id: id, candidato: { cv_texto: texto } });
            aviso('✅ Documento subido');
          }
          await cargar();
          E.talPestana = 'doc';
          render();
          abrirFicha(id);
        } catch (e) {
          falla(e && e.codigo ? e : { message: 'No se pudo subir el documento: ' + ((e && e.message) || 'error') });
        }
      });
      elegir.click();
    }

    // Revisa si los documentos están listos para andar y dice qué falta con palabras claras. Quien instala no puede mirar los
    // registros del servidor: esto prueba Drive de verdad y muestra el mensaje real de Google.
    async function revisarDocumentos() {
      aviso('Revisando…');
      let r = null, error = null;
      try { r = await cliente.llamar('tal_doc_estado'); } catch (e) { error = e; }
      const fila = (bien, titulo, detalle) => `<p style="margin:0">${bien ? '✅' : '❌'} <b>${titulo}</b>${detalle ? `<br><small>${detalle}</small>` : ''}</p>`;
      let cuerpo;
      if (error && error.codigo === 'datos_invalidos') {
        // el servidor no conoce la acción: es el backend viejo
        cuerpo = fila(false, 'El servidor de Google todavía no tiene los documentos',
          'Falta subir el backend con clasp (<code>push --force</code> y <code>update-deployment</code>). Hasta entonces los documentos no pueden guardarse.');
      } else if (error) {
        cuerpo = fila(false, 'No se pudo revisar', esc(error.message || 'Probá de nuevo en un momento.'));
      } else {
        const faltan = r.candidatos - r.con_documento;
        cuerpo = fila(true, 'El servidor está actualizado')
          + fila(r.drive.ok, r.drive.ok ? 'Drive está autorizado y funciona' : 'Drive no está listo',
            r.drive.ok ? '' : esc(r.drive.detalle || 'No se pudo usar Drive.') + '<br>Si dice que falta autorización: en el editor de Apps Script ejecutá la función <b>autorizarDrive</b> una vez y tocá <b>Permitir</b>.')
          + fila(faltan === 0, r.con_documento + ' de ' + r.candidatos + (r.candidatos === 1 ? ' candidato tiene' : ' candidatos tienen') + ' documento',
            faltan > 0 && r.drive.ok ? 'Para los ' + (faltan === 1 ? 'que falta' : faltan + ' que faltan') + ': en la app de los CV tocá «Bajar los candidatos» y acá «Traer los candidatos de la app vieja».' : '');
      }
      dialogo(`<h3 class="sin-mayus">Revisión de documentos</h3>${cuerpo}<div class="botones"><button class="boton" data-tal-listo>Listo</button></div>`, caja => {
        caja.querySelector('[data-tal-listo]').addEventListener('click', () => caja.close());
      });
    }

    // Trae de una vez los candidatos que quedaron en la app de reclutamiento. El archivo lo baja esa app: trae los datos y las
    // páginas del documento como imágenes. Los datos van por tandas (un pedido de Apps Script no aguanta cientos de CV juntos) y
    // las páginas de a una, a la carpeta privada de Drive. Se puede repetir: a quien ya está no se lo duplica, y a quien tiene
    // el documento a medias se le completa lo que falta.
    function traerDeLaAppVieja() {
      const elegir = document.createElement('input');
      elegir.type = 'file';
      elegir.accept = '.json,application/json';
      elegir.addEventListener('change', async () => {
        const archivo = elegir.files[0];
        if (!archivo) return;
        let panel = null;
        const decir = t => { const e = panel && panel.querySelector('[data-tal-progreso]'); if (e) e.innerHTML = t; };
        try {
          const lista = JSON.parse(await archivo.text());
          const candidatos = Array.isArray(lista) ? lista : (lista && Array.isArray(lista.candidatos) ? lista.candidatos : null);
          if (!candidatos || !candidatos.length) { aviso('Ese archivo no tiene candidatos adentro.', true); return; }
          panel = dialogo(`<h3 class="sin-mayus">Trayendo los candidatos</h3>
            <p class="bajada" style="margin:0" data-tal-progreso>Empezando…</p>
            <p class="aclara" style="margin:0">No cierres esta pestaña hasta que termine. Con documentos puede tardar varios minutos.</p>`);

          // Las imágenes no van con los datos: se guardan aparte, por nombre, para subirlas después de que el candidato exista
          const imagenes = {};
          const sinImagenes = candidatos.map(c => {
            const { cv_paginas_datos: datosPaginas, ...resto } = c || {};
            if (Array.isArray(datosPaginas) && datosPaginas.length) {
              imagenes[nombreClave(resto.nombre)] = datosPaginas.filter(x => typeof x === 'string').slice(0, MAX_PAGINAS_DOC);
            }
            return resto;
          });

          let traidos = 0, salteados = 0, sinNombre = 0;
          for (let i = 0; i < sinImagenes.length; i += 100) {
            decir('Trayendo los datos… ' + Math.min(i + 100, sinImagenes.length) + ' de ' + sinImagenes.length);
            const r = await cliente.llamar('tal_importar', { candidatos: sinImagenes.slice(i, i + 100) });
            traidos += r.importados; salteados += r.salteados; sinNombre += r.sin_nombre;
            E.tal = r;
          }

          // Los documentos. Solo se le sube a quien tiene un nombre único en la lista: con dos personas iguales no hay forma de saber
          // a cuál corresponde, y es preferible avisar que ponerle el documento a la equivocada.
          const todos = (E.tal && E.tal.candidatos) || [];
          const cuantos = {};
          todos.forEach(c => { const k = nombreClave(c.nombre); cuantos[k] = (cuantos[k] || 0) + 1; });
          const pendientes = [], repetidos = [];
          let yaTenian = 0;
          todos.forEach(c => {
            const k = nombreClave(c.nombre);
            const pag = imagenes[k];
            if (!pag || !pag.length) return;
            if (cuantos[k] > 1) { if (repetidos.indexOf(c.nombre) < 0) repetidos.push(c.nombre); return; }
            if ((c.cv_paginas || []).length >= pag.length) { yaTenian++; return; }
            pendientes.push({ c: c, pag: pag });
          });
          const total = pendientes.reduce((n, x) => n + x.pag.length - (x.c.cv_paginas || []).length, 0);
          let hechas = 0, paginasSubidas = 0;
          const fallidos = [];
          let motivo = '';
          for (const { c, pag } of pendientes) {
            const desde = (c.cv_paginas || []).length;
            const r = await subirPaginas(c.id, pag, desde, () => {
              hechas++;
              decir('Subiendo los documentos… ' + hechas + ' de ' + total + '<br><small>' + esc(c.nombre) + '</small>');
            });
            paginasSubidas += r.subidas;
            if (r.fallo) { fallidos.push(c.nombre); motivo = motivoDeFallo(r.fallo); hechas += pag.length - desde - r.subidas; }
          }

          panel.close();
          panel = null;
          await cargar();
          render();
          const linea = (n, txt) => (n ? `<p style="margin:0">${txt}</p>` : '');
          dialogo(`<h3 class="sin-mayus">${fallidos.length ? '⚠️ Quedó a medias' : '✅ Listo'}</h3>
            <p style="margin:0"><b>${traidos}</b> ${traidos === 1 ? 'candidato traído' : 'candidatos traídos'}${salteados ? ' · ' + salteados + ' ya estaban' : ''}</p>
            ${linea(sinNombre, `${sinNombre} sin apellido, quedaron afuera (cargalos a mano).`)}
            ${total || yaTenian ? `<p style="margin:0">📄 <b>${paginasSubidas}</b> ${paginasSubidas === 1 ? 'página de documento subida' : 'páginas de documentos subidas'}${yaTenian ? ' · ' + yaTenian + (yaTenian === 1 ? ' candidato ya tenía el suyo' : ' candidatos ya tenían el suyo') : ''}</p>` : ''}
            ${linea(repetidos.length, `🔁 Hay más de una persona llamada ${repetidos.map(esc).join(', ')}: no se les subió el documento para no ponerlo en la equivocada. Se puede subir desde la ficha.`)}
            ${fallidos.length ? `<p class="aviso-mal" style="margin:0"><b>Falló el documento de ${fallidos.length}:</b> ${fallidos.slice(0, 8).map(esc).join(', ')}${fallidos.length > 8 ? ' y ' + (fallidos.length - 8) + ' más' : ''}.<br>${esc(motivo)}<br>Volvé a traer el mismo archivo: se retoma desde donde quedó, sin repetir nada.</p>` : ''}
            <div class="botones"><button class="boton" data-tal-listo>Listo</button></div>`, caja => {
            caja.querySelector('[data-tal-listo]').addEventListener('click', () => caja.close());
          });
        } catch (e) {
          if (panel) panel.close();
          falla(e && e.codigo ? e : { message: 'No se pudo leer el archivo: ' + ((e && e.message) || 'no parece un .json') });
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

  raiz.PulsoTalentos = { crear: crear, tipoDeArchivo: tipoDeArchivo, ETAPAS: ETAPAS, SEDES: SEDES };
})(typeof window !== 'undefined' ? window : globalThis);
