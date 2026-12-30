import type { FormatoDocumento } from '../models/documento-trabajador.model';

/** Igual que `file_size_limit` del bucket. */
export const MAX_BYTES_DOCUMENTO = 10 * 1024 * 1024;

/** Cuántos bytes del inicio bastan para reconocer el formato. */
export const BYTES_FIRMA = 1024;

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG = [0xff, 0xd8, 0xff];

/**
 * Formato según el contenido, no el nombre: una foto del teléfono renombrada a .jpg no se podría
 * abrir después. Un PDF puede traer unos bytes antes de su firma.
 */
export function formatoPorContenido(inicio: Uint8Array): FormatoDocumento | null {
  const empiezaCon = (firma: readonly number[], desde = 0) =>
    firma.every((byte, i) => inicio[desde + i] === byte);
  if (empiezaCon(PNG)) return 'image/png';
  if (empiezaCon(JPG)) return 'image/jpeg';
  return inicio.some((_, i) => empiezaCon(PDF, i)) ? 'application/pdf' : null;
}

/** Por qué no se puede guardar el archivo, o `''`. */
export function problemaArchivo(bytes: number, formato: FormatoDocumento | null): string {
  if (bytes === 0) return 'El archivo está vacío. Elija otro.';
  if (bytes > MAX_BYTES_DOCUMENTO) return 'El archivo pesa más de 10 MB. Elija uno más liviano.';
  return formato ? '' : 'Elija un archivo PDF, JPG o PNG.';
}
