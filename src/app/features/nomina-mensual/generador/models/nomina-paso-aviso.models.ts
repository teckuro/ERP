/** Aviso de un paso del generador, sobre su contenido. */
export interface PasoAviso {
  id: string;
  tono: 'revisar' | 'bloqueo';
  texto: string;
  /** Etiqueta del botón del aviso, p. ej. «Ver qué falta». */
  accion?: string;
}
