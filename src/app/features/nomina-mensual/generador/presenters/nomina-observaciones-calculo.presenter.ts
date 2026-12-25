/** Observaciones del motor sobre un trabajador, dichas para RRHH. */

import type { MotorCalculoIssue } from '../../models/proceso-mensual.model';

const TEXTOS: Readonly<Record<string, string>> = {
  ENTRADA_SIN_MONTO: 'Un movimiento del mes no tiene monto y no se calculó.',
  TOPE_IMPONIBLE_NO_DISPONIBLE: 'Falta el tope imponible del mes en Parámetros.',
  SANNA_NO_DEFINIDO: 'Falta la tasa de la Ley SANNA. No afecta el líquido.',
  LEY_16744_INCOMPLETA: 'Falta la tasa de la mutual. No afecta el líquido.',
  GRATIFICACION_SIN_CONFIGURACION: 'No se calculó la gratificación porque falta configurarla.',
  ASIGNACION_FAMILIAR_SIN_TRAMO:
    'Tiene cargas familiares sin tramo. No se calculó la asignación familiar.',
  IMPUESTO_TABLA_NO_DISPONIBLE:
    'Falta la tabla del impuesto único del mes. No se descontó impuesto.',
  IMPUESTO_TRAMO_NO_ENCONTRADO:
    'No se encontró su tramo de impuesto único. No se descontó impuesto.',
};

export function presentarObservacionesCalculo(
  issues: readonly Pick<MotorCalculoIssue, 'codigo' | 'mensaje'>[],
): string[] {
  return [...new Set(issues.map((issue) => TEXTOS[issue.codigo] ?? issue.mensaje))];
}
