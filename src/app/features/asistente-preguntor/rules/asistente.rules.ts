export type EstadoAsistente = 'vacia' | 'consultando' | 'respuesta' | 'error';

/** Separa la respuesta en párrafos por las líneas en blanco. Los saltos simples se conservan. */
export function parrafosDeRespuesta(texto: string): string[] {
  return texto
    .replace(/\r\n/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((parrafo) => parrafo.trim())
    .filter(Boolean);
}

/** Título de la zona de respuesta: siempre dice que contesta una IA (T-11). */
export function tituloRespuesta(estado: EstadoAsistente, preguntaCambio: boolean): string {
  switch (estado) {
    case 'vacia':
      return 'Aquí responde una IA';
    case 'consultando':
      return 'Consultando a la IA';
    case 'error':
      return 'No se pudo consultar';
    case 'respuesta':
      return preguntaCambio
        ? 'Respuesta de IA a la pregunta anterior'
        : 'Respuesta generada por IA';
  }
}
