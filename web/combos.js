// PulsoMOVE · Premio a la constancia en recepción (Emanuel, 09/12/2026).
// Lista con buscador de los socios a los que se les autorizó el premio: cada uno se abre para anotar qué combo eligió (RELAX, POWER o ENERGY)
// y tildar lo que ya retiró (café, botas, bebida, alfajor o bombones, barrita, suplemento). Apps Script del otro lado: Api.js (beneficios_combos).
// Se engancha solo al documento (data-cb-*), así app.js solo dibuja la vista y guarda el último dato.
(function (raiz) {
  const SEDES = { bariloche: 'Bariloche', bolson: 'El Bolsón', puelo: 'Lago Puelo' };
  const sinTildes = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const L = { q: '', f: 'todos', abiertos: {} };   // buscador, filtro elegido y socios abiertos (para que no se cierren al tildar)

  const hechos = x => x.consumo.map(c => c.item);
  const estado = x => !x.combo ? 'sin' : (x.consumo.length ? 'retiro' : 'elegido');

  function fila(x, D, esc) {
    const combo = x.combo ? D.combos[x.combo] : null;
    const cosas = combo ? combo.items.concat(['suplemento']) : [];
    const ya = hechos(x);
    const resumen = !combo ? '<span class="cb-sello cb-sin">Sin elegir</span>'
      : `<span class="cb-sello cb-${esc(x.combo)}">${esc(combo.nombre)}</span>${x.consumo.length ? `<span class="cb-retiro">${x.consumo.map(c => esc(D.cosas[c.item])).join(' · ')}</span>` : '<span class="cb-retiro cb-nada">Nada retirado</span>'}`;
    const elegir = `<div class="cb-elegir"><p>Elegí el combo que pidió:</p>${Object.keys(D.combos).map(k => `<button class="boton claro cb-combo" data-cb-combo="${esc(k)}" data-id="${esc(x.id)}"><b>${esc(D.combos[k].nombre)}</b><small>${esc(D.combos[k].texto)} · ${esc(D.combos[k].precio)}</small></button>`).join('')}</div>`;
    const cuerpo = !combo ? elegir : `<div class="cb-cosas">${cosas.map(c => {
      const reg = x.consumo.find(r => r.item === c);
      return `<label class="cb-cosa${reg ? ' cb-hecha' : ''}"><input type="checkbox" data-cb-item="${esc(c)}" data-id="${esc(x.id)}"${reg ? ' checked' : ''}> <span>${esc(D.cosas[c])}</span>${reg ? `<small>${esc(reg.nombre)} · ${esc(String(reg.ts).slice(8, 10) + '/' + String(reg.ts).slice(5, 7))}</small>` : ''}</label>`;
    }).join('')}</div>
      <p class="cb-pie">${esc(combo.nombre)}: ${esc(combo.texto)} · ${esc(combo.precio)}${combo.items.indexOf('alfajor') >= 0 ? ' · alfajor o bombones, uno solo' : ''}.${x.consumo.length ? '' : ` <button class="chip" data-cb-combo="" data-id="${esc(x.id)}">Cambiar de combo</button>`}</p>`;
    return `<details class="cb-socio" data-cb-id="${esc(x.id)}" data-cb-q="${esc(sinTildes(x.socio_nombre))}" data-cb-est="${estado(x)}"${L.abiertos[x.id] ? ' open' : ''}>
      <summary><span class="cb-nombre">${esc(x.socio_nombre)}</span><span class="cb-resumen">${resumen}</span></summary>
      <div class="cb-cuerpo">${x.detalle ? `<p class="cb-motivo">${esc(x.detalle)}</p>` : ''}${cuerpo}</div></details>`;
  }

  function contar(D) {
    const n = { todos: D.items.length, sin: 0, elegido: 0, retiro: 0 };
    D.items.forEach(x => { n[estado(x)]++; });
    return n;
  }

  function vista(D, esc) {
    if (!D) return '<div class="cargando">Cargando el premio a la constancia…</div>';
    const n = contar(D);
    const sedes = D.sedes.length > 1 ? `<div class="pre-sedes" role="group" aria-label="Sede">${D.sedes.map(s => `<button class="chip" data-cb-sede="${esc(s)}" aria-pressed="${s === D.sede}">${esc(SEDES[s] || s)}</button>`).join('')}</div>` : '';
    const filtros = [['todos', 'Todos'], ['sin', 'Sin elegir'], ['elegido', 'Elegido, falta retirar'], ['retiro', 'Ya retiraron algo']]
      .map(([k, t]) => `<button class="chip" data-cb-filtro="${k}" aria-pressed="${L.f === k}">${t} <span class="cuenta">${n[k]}</span></button>`).join('');
    const combos = Object.keys(D.combos).map(k => `<li><b>${esc(D.combos[k].nombre)}</b> ${esc(D.combos[k].texto)} · ${esc(D.combos[k].precio)}</li>`).join('');
    return `<h1 class="titulo">Premio a la constancia <span>·</span> ${esc(SEDES[D.sede] || D.sede)}</h1>
      ${sedes}
      <details class="cb-ayuda"><summary>¿Qué incluye cada combo?</summary><ul>${combos}<li>En suplementos, 15% off (se anota como «Suplemento»).</li></ul></details>
      <div class="pre-barra"><input type="search" class="pre-buscar" data-cb-buscar placeholder="Buscar por nombre o apellido…" value="${esc(L.q)}" aria-label="Buscar socio" autocomplete="off"></div>
      <div class="pre-cats" role="group" aria-label="Filtro">${filtros}</div>
      ${D.items.length ? '' : `<div class="vacio">Todavía no hay socios con el premio autorizado en ${esc(SEDES[D.sede] || D.sede)}.</div>`}
      <div class="cb-lista" data-cb-lista>${D.items.map(x => fila(x, D, esc)).join('')}</div>
      <p class="vacio" data-cb-sinres hidden>Ningún socio coincide con la búsqueda.</p>`;
  }

  // Muestra y esconde sin volver a dibujar (el buscador responde letra a letra)
  function filtrar() {
    const lista = document.querySelector('[data-cb-lista]');
    if (!lista) return;
    const q = sinTildes(L.q).trim().split(/\s+/).filter(Boolean);
    let vistos = 0;
    lista.querySelectorAll('.cb-socio').forEach(el => {
      const ok = (L.f === 'todos' || el.dataset.cbEst === L.f) && q.every(w => el.dataset.cbQ.indexOf(w) >= 0);
      el.hidden = !ok;
      if (ok) vistos++;
    });
    const sin = document.querySelector('[data-cb-sinres]');
    if (sin) sin.hidden = vistos > 0 || !lista.children.length;
  }

  // api: { llamar(accion, datos), aviso, falla, datos(): lo último que trajo el servidor, poner(d): lo guarda y vuelve a dibujar }
  function iniciar(api) {
    if (raiz.__cbListo) return;
    raiz.__cbListo = true;
    document.addEventListener('input', ev => { if (ev.target.matches && ev.target.matches('[data-cb-buscar]')) { L.q = ev.target.value; filtrar(); } });
    // recuerda qué socios están abiertos
    document.addEventListener('toggle', ev => { const el = ev.target; if (el.matches && el.matches('.cb-socio')) { if (el.open) L.abiertos[el.dataset.cbId] = true; else delete L.abiertos[el.dataset.cbId]; } }, true);
    document.addEventListener('click', async ev => {
      const el = ev.target.closest && ev.target.closest('[data-cb-sede],[data-cb-filtro],[data-cb-combo]');
      if (!el) return;
      try {
        if (el.dataset.cbSede !== undefined) api.poner(await api.llamar('beneficios_combos', { sede: el.dataset.cbSede }));
        else if (el.dataset.cbFiltro !== undefined) { L.f = el.dataset.cbFiltro; api.redibujar(); }
        else { el.disabled = true; L.abiertos[el.dataset.id] = true; api.poner(await api.llamar('beneficio_combo', { id: el.dataset.id, combo: el.dataset.cbCombo })); api.aviso(el.dataset.cbCombo ? '✅ Combo anotado.' : 'Combo quitado.'); }
      } catch (e) { api.falla(e); api.redibujar(); }
    });
    document.addEventListener('change', async ev => {
      const el = ev.target;
      if (!el.matches || !el.matches('[data-cb-item]')) return;
      el.disabled = true;
      L.abiertos[el.dataset.id] = true;
      try { api.poner(await api.llamar('beneficio_consumo', { id: el.dataset.id, item: el.dataset.cbItem, hecho: el.checked })); api.aviso(el.checked ? '✅ Anotado.' : 'Quitado.'); }
      catch (e) { api.falla(e); api.redibujar(); }
    });
  }

  raiz.PulsoCombos = { vista: vista, iniciar: iniciar, filtrar: filtrar, buscando: () => !!(document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-cb-buscar]')) };
})(typeof window !== 'undefined' ? window : globalThis);
