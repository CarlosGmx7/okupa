// Módulo "Evento": la vista del evento especial y la pantalla oculta para prepararlo (no aparece en el inicio).
import { crearPantallasEvento } from './pantallas.js';
import { crearVistaEvento } from './vista.js';

const pantallas = crearPantallasEvento();

export default {
  id: 'evento',
  nombre: 'Evento',
  rutas: { '': crearVistaEvento(), preparar: pantallas.preparar },
};
