import { etiquetaPeriodoDesdeYm } from '../../core/services/periodo-activo.service';

/** Rango de años aceptado para un periodo de remuneración. */
const ANIO_MIN = 2000;
const ANIO_MAX = 2100;

/**
 * Periodo de remuneración `YYYY-MM` válido: mes 01–12 y año entre 2000 y 2100.
 * Tolera espacios alrededor; no acepta `YYYY-M` ni fechas completas.
 */
export function esPeriodoRemuneracionValido(periodo: string | null | undefined): boolean {
  if (typeof periodo !== 'string') return false;
  const valor = periodo.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(valor)) return false;
  const anio = Number(valor.slice(0, 4));
  return anio >= ANIO_MIN && anio <= ANIO_MAX;
}

/**
 * Período en pantalla: `2026-05` o `2026-05-01` → «Mayo 2026». Ausente: `—`.
 * Es lo que usa el pipe `periodo`; sirve también para armar textos en TypeScript.
 */
export function formatearPeriodo(valor: string | null | undefined): string {
  const texto = valor?.trim();
  if (!texto) return '—';
  return etiquetaPeriodoDesdeYm(/^\d{4}-\d{2}-\d{2}$/.test(texto) ? texto.slice(0, 7) : texto);
}

/** Mes `YYYY-MM` que está `meses` antes (negativo) o después. */
export function desplazarPeriodo(periodo: string, meses: number): string {
  const [anio, mes] = periodo.split('-').map(Number);
  const total = anio * 12 + (mes - 1) + meses;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
