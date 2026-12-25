import { diaHabilDelMes } from '../../../shared/dominio/feriados';
import type { TipoDeclaracion } from '../models/declaracion-vista.model';

const DIAS_HABILES_LIBRO = 15;
const DIA_PREVIRED = '13';

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

function mesSiguiente(periodo: string): string {
  const [anio, mes] = periodo.split('-').map(Number);
  return mes === 12 ? `${anio + 1}-01` : `${anio}-${String(mes + 1).padStart(2, '0')}`;
}

/**
 * Último día para declarar las remuneraciones de un mes.
 * - Previred: el pago electrónico vence el día 13 del mes siguiente y no se corre aunque sea
 *   feriado (DL 3.500, artículo 19).
 * - Libro de remuneraciones electrónico: dentro de los 15 primeros días hábiles del mes siguiente
 *   (Dirección del Trabajo).
 */
export function vencimientoDeclaracion(tipo: TipoDeclaracion, periodo: string): string {
  const mes = mesSiguiente(periodo);
  return tipo === 'previred' ? `${mes}-${DIA_PREVIRED}` : diaHabilDelMes(mes, DIAS_HABILES_LIBRO);
}

/** `2026-12-22` → «22 de diciembre». */
export function diaYMes(fecha: string): string {
  const [, mes, dia] = fecha.split('-').map(Number);
  return `${dia} de ${MESES[mes - 1]}`;
}

export function textoVencimiento(vence: string, hoy: string): string {
  if (vence === hoy) return `Vence hoy, ${diaYMes(vence)}`;
  return `${vence < hoy ? 'Venció' : 'Vence'} el ${diaYMes(vence)}`;
}
