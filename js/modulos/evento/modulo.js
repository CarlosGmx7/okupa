// Módulo "Evento": pantalla oculta para preparar el evento especial (no aparece en el inicio).
import { crearPantallasEvento } from './pantallas.js';

const pantallas = crearPantallasEvento();

export default {
  id: 'evento',
  nombre: 'Evento',
  rutas: { preparar: pantallas.preparar },
};
