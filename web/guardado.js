// Lo último que se cargó queda en el aparato para mostrarlo al abrir, mientras llega lo nuevo (Emanuel, 31/12/2026).
// Reglas: solo de la misma persona y del mismo día; con lo viejo en pantalla no se marca nada salvo que no haya conexión.
(function (raiz) {
  'use strict';
  const dia = ms => new Date(ms).toDateString();
  const sirve = (g, quien, ahora) => !!(g && quien && g.quien === quien && g.e && dia(g.cuando) === dia(ahora));
  const hora = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const cartel = (cuando, sinConexion) => (sinConexion
    ? { texto: 'Sin conexión con el servidor: esto es lo guardado de las ' + hora(cuando) + ', puede estar desactualizado.', bloquea: false }
    : { texto: 'Guardado de las ' + hora(cuando) + ' · actualizando… En unos segundos podés marcar.', bloquea: true });
  const exportar = { sirve, cartel };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportar;
  else raiz.PulsoGuardado = exportar;
})(typeof window !== 'undefined' ? window : globalThis);
