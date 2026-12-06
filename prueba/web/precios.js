// PulsoMOVE · Lista de precios de recepción (Emanuel, 05/12/2026). Reemplaza la planilla de Excel: buscador, categorías y tarjetas fáciles de leer.
// La ven recepción y coordinación; solo edita quien administración designó (el servidor lo vuelve a controlar). Apps Script del otro lado: Precios.js.
// Se engancha solo al documento (data-pre-*), así app.js solo tiene que dibujar la vista y guardar el último dato.
(function (raiz) {
  const SEDES = { bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };
  const plata = n => '$ ' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const sinTildes = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const L = { q: '', cat: '', form: null };   // buscador, categoría elegida y artículo que se está editando (null = ninguno; {} = nuevo)

  function categorias(items) {
    const out = [];
    items.forEach(x => { if (out.indexOf(x.categoria) < 0) out.push(x.categoria); });
    return out;
  }

  function tarjeta(x, editar, esc) {
    const precios = x.variantes.map(v => `<div class="pre-precio"><span>${esc(v.n || 'Precio')}</span><b>${plata(v.v)}</b></div>`).join('');
    const q = sinTildes([x.categoria, x.nombre, x.detalle, x.nota].join(' '));
    return `<article class="pre-item" data-pre-q="${esc(q)}" data-pre-cat="${esc(x.categoria)}">
      <div class="pre-nombre"><b>${esc(x.nombre)}</b>${x.detalle ? `<small>${esc(x.detalle)}</small>` : ''}</div>
      <div class="pre-precios">${precios}</div>
      ${x.nota ? `<p class="pre-nota">${esc(x.nota)}</p>` : ''}
      ${editar ? `<div class="pre-acciones"><button class="chip" data-pre-editar="${esc(x.id)}">Editar</button><button class="chip" data-pre-borrar="${esc(x.id)}" aria-label="Borrar ${esc(x.nombre)}">Borrar</button></div>` : ''}
    </article>`;
  }

  function formulario(D, esc) {
    const f = L.form, v = f.variantes && f.variantes.length ? f.variantes : [{ n: '', v: '' }];
    const filas = [0, 1, 2, 3].map(i => `<div class="pre-var"><input name="vn${i}" maxlength="40" placeholder="Etiqueta (ej. Efectivo)" value="${esc(v[i] ? v[i].n : '')}" aria-label="Etiqueta del precio ${i + 1}">
      <input name="vv${i}" inputmode="decimal" placeholder="Precio" value="${esc(v[i] ? v[i].v : '')}" aria-label="Precio ${i + 1}"></div>`).join('');
    return `<form class="pre-form" data-pre-form data-id="${esc(f.id || '')}">
      <h3>${f.id ? 'Editar artículo' : 'Artículo nuevo'}</h3>
      <label class="campo">Categoría<input name="categoria" maxlength="60" list="pre-cats" required value="${esc(f.categoria || '')}"><datalist id="pre-cats">${categorias(D.items).map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label class="campo">Nombre<input name="nombre" maxlength="100" required value="${esc(f.nombre || '')}"></label>
      <div class="campo"><span>Precios <small class="opcional">hasta 4; dejá vacío lo que no uses</small></span>${filas}</div>
      <label class="campo">Nota <span class="opcional">(opcional, ej. entrega mínima)</span><input name="nota" maxlength="200" value="${esc(f.nota || '')}"></label>
      <div class="botones"><button class="boton verde">Guardar</button><button type="button" class="boton claro" data-pre-cancelar>Cancelar</button></div>
    </form>`;
  }

  function panelEditores(D, esc) {
    if (!D.personas) return '';
    const nombres = D.personas.filter(p => (D.editores || []).indexOf(p.dni) >= 0).map(p => p.nombre);
    return `<details class="pre-admin"><summary>⚙️ Otras personas que editan los precios${nombres.length ? ': ' + esc(nombres.join(', ')) : ' (ninguna)'}</summary>
      <form data-pre-editores><p class="aclara">Administración y coordinación siempre pueden cambiar precios. Acá podés sumar a otra persona; el resto de recepción los ve sin editar.</p>
      <div class="pre-personas">${D.personas.map(p => `<label><input type="checkbox" name="ed" value="${esc(p.dni)}"${(D.editores || []).indexOf(p.dni) >= 0 ? ' checked' : ''}> ${esc(p.nombre)} <small>${esc(SEDES[p.sede] || p.sede || '')}</small></label>`).join('')}</div>
      <div class="botones"><button class="boton verde">Guardar</button></div></form></details>`;
  }

  function vista(D, esc) {
    if (!D) return '<div class="cargando">Cargando los precios…</div>';
    const cats = categorias(D.items), editar = D.puede_editar;
    const sedes = `<div class="pre-sedes" role="group" aria-label="Sede">${D.sedes.map(s => `<button class="chip" data-pre-sede="${esc(s)}" aria-pressed="${s === D.sede}">${esc(SEDES[s] || s)}</button>`).join('')}</div>`;
    const chips = `<div class="pre-cats" role="group" aria-label="Categorías"><button class="chip" data-pre-cat="" aria-pressed="${!L.cat}">Todo</button>${cats.map(c => `<button class="chip" data-pre-cat="${esc(c)}" aria-pressed="${L.cat === c}">${esc(c)}</button>`).join('')}</div>`;
    const vacio = !D.items.length
      ? `<div class="vacio">Todavía no hay precios cargados para ${esc(SEDES[D.sede] || D.sede)}.${editar && D.hay_inicial ? ' <button class="boton verde" data-pre-inicial>Cargar la lista de diciembre (Bariloche)</button>' : ''}</div>` : '';
    return `<h1 class="titulo">Precios <span>·</span> ${esc(SEDES[D.sede] || D.sede)}</h1>
      ${panelEditores(D, esc)}
      ${sedes}
      <div class="pre-barra"><input type="search" class="pre-buscar" data-pre-buscar placeholder="Buscar: gimnasio, kinesiología, agua, jarabe…" value="${esc(L.q)}" aria-label="Buscar precio" autocomplete="off">
        ${editar ? '<button class="boton verde" data-pre-nuevo>＋ Artículo</button>' : ''}</div>
      ${editar ? '' : '<p class="aclara">Solo lectura: los precios los cambian administración y coordinación.</p>'}
      ${L.form && editar ? formulario(D, esc) : ''}
      ${chips}
      ${vacio}
      <div class="pre-lista" data-pre-lista>${cats.map(c => `<section class="pre-grupo" data-pre-grupo="${esc(c)}"><h2>${esc(c)}</h2>${D.items.filter(x => x.categoria === c).map(x => tarjeta(x, editar, esc)).join('')}</section>`).join('')}</div>
      <p class="vacio pre-sinres" data-pre-sinres hidden>No hay precios que coincidan con la búsqueda.</p>`;
  }

  // Muestra y esconde sin volver a dibujar (el buscador responde letra a letra)
  function filtrar() {
    const lista = document.querySelector('[data-pre-lista]');
    if (!lista) return;
    const q = sinTildes(L.q).trim().split(/\s+/).filter(Boolean);
    let vistos = 0;
    lista.querySelectorAll('.pre-item').forEach(el => {
      const ok = (!L.cat || el.dataset.preCat === L.cat) && q.every(w => el.dataset.preQ.indexOf(w) >= 0);
      el.hidden = !ok;
      if (ok) vistos++;
    });
    lista.querySelectorAll('.pre-grupo').forEach(g => { g.hidden = !g.querySelector('.pre-item:not([hidden])'); });
    const sin = document.querySelector('[data-pre-sinres]');
    if (sin) sin.hidden = vistos > 0 || !lista.children.length;
  }

  function leer(form) {
    const f = new FormData(form), g = n => String(f.get(n) == null ? '' : f.get(n)).trim();
    const variantes = [0, 1, 2, 3].map(i => ({ n: g('vn' + i), v: g('vv' + i).replace(/\./g, '').replace(',', '.') })).filter(x => x.v !== '');
    return { id: form.dataset.id || undefined, categoria: g('categoria'), nombre: g('nombre'), nota: g('nota'), variantes: variantes };
  }

  // api: { llamar(accion, datos), aviso, falla, datos(): lo último que trajo el servidor, poner(d): lo guarda y vuelve a dibujar }
  function iniciar(api) {
    if (raiz.__preListo) return;
    raiz.__preListo = true;
    document.addEventListener('input', ev => { if (ev.target.matches && ev.target.matches('[data-pre-buscar]')) { L.q = ev.target.value; filtrar(); } });
    document.addEventListener('click', async ev => {
      const el = ev.target.closest && ev.target.closest('[data-pre-sede],[data-pre-cat],[data-pre-nuevo],[data-pre-editar],[data-pre-borrar],[data-pre-cancelar],[data-pre-inicial]');
      if (!el) return;
      const D = api.datos();
      try {
        if (el.dataset.preSede !== undefined) { L.form = null; api.poner(await api.llamar('precios_ver', { sede: el.dataset.preSede })); }
        else if (el.dataset.preCat !== undefined && el.matches('.chip')) { L.cat = el.dataset.preCat; api.redibujar(); filtrar(); }
        else if (el.dataset.preNuevo !== undefined) { L.form = {}; api.redibujar(); }
        else if (el.dataset.preCancelar !== undefined) { L.form = null; api.redibujar(); }
        else if (el.dataset.preEditar) { L.form = Object.assign({}, D.items.find(x => x.id === el.dataset.preEditar)); api.redibujar(); window.scrollTo(0, 0); }
        else if (el.dataset.preBorrar) {
          const x = D.items.find(i => i.id === el.dataset.preBorrar);
          if (!confirm('¿Borrar «' + (x ? x.nombre : '') + '» de la lista de precios?')) return;
          api.poner(await api.llamar('precios_borrar', { sede: D.sede, id: el.dataset.preBorrar })); api.aviso('🗑️ Borrado.');
        } else if (el.dataset.preInicial !== undefined) { el.disabled = true; api.poner(await api.llamar('precios_inicial', {})); api.aviso('✅ Lista cargada.'); }
      } catch (e) { api.falla(e); }
    });
    document.addEventListener('submit', async ev => {
      const form = ev.target;
      if (!form.matches || !form.matches('[data-pre-form],[data-pre-editores]')) return;
      ev.preventDefault();
      const D = api.datos(), btn = form.querySelector('button:not([type=button])');
      if (btn) btn.disabled = true;
      try {
        if (form.matches('[data-pre-form]')) {
          const d = leer(form);
          if (!d.variantes.length) { api.aviso('Poné al menos un precio.', true); if (btn) btn.disabled = false; return; }
          L.form = null;
          api.poner(await api.llamar('precios_guardar', Object.assign({ sede: D.sede }, d)));
          api.aviso('✅ Precio guardado.');
        } else {
          api.poner(await api.llamar('precios_editores_guardar', { dnis: [...form.querySelectorAll('input[name=ed]:checked')].map(x => x.value) }));
          api.aviso('✅ Guardado.');
        }
      } catch (e) { if (btn) btn.disabled = false; api.falla(e); }
    });
  }

  raiz.PulsoPrecios = { vista: vista, iniciar: iniciar, filtrar: filtrar, editando: () => !!L.form, buscando: () => !!(document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-pre-buscar]')) };
})(typeof window !== 'undefined' ? window : globalThis);
