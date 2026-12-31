// Carga los archivos de apps-script en un contexto aislado, como los ve Apps Script (ámbito global compartido).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ARCHIVOS = ['Logica.js', 'Api.js', 'Profes.js', 'Chat.js', 'Liquidacion.js', 'Ranking.js', 'Seguimiento.js', 'Pedidos.js', 'Avisos.js', 'ListaEspera.js', 'Pendientes.js', 'LiqProfes.js', 'Lectura.js', 'Calendario.js', 'Agenda.js', 'AgendaGoogle.js', 'AgendaControl.js', 'Panel.js', 'Mejoras.js', 'Precios.js', 'Entrenamiento.js', 'Talentos.js', 'Visibilidad.js', 'Puerta.js', 'Direccion.js'];

function cargar() {
  const ctx = vm.createContext({});
  for (const a of ARCHIVOS) {
    const ruta = path.join(__dirname, '..', 'apps-script', a);
    if (fs.existsSync(ruta)) vm.runInContext(fs.readFileSync(ruta, 'utf8'), ctx, { filename: a });
  }
  // Las constantes no quedan en el contexto por sí solas: se exponen las que miran las pruebas
  vm.runInContext('this.RESULTADOS = RESULTADOS; this.promesasVigentes = promesasVigentes; this.fusionarCargaDetalle = fusionarCargaDetalle; this.PIDEN_FECHA = PIDEN_FECHA; this.PREGUNTA_FECHA = PREGUNTA_FECHA; this.GRUPOS_RESULTADO = GRUPOS_RESULTADO; this.NIVELES = NIVELES; this.metaDelDia = metaDelDia; this.esContactoConSocio = esContactoConSocio; this.MENSAJES_ESPERA = MENSAJES_ESPERA; this.LE_ESTADOS = LE_ESTADOS; this.LE_CONFIG_DEFECTO = LE_CONFIG_DEFECTO; this.ACCIONES_PARA_PRUEBAS = () => ACCIONES;', ctx);
  return ctx;
}

module.exports = { cargar };
