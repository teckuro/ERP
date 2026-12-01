import type { NominaCalculoPeriodoSnapshot } from '../models/proceso-mensual.model';

export const VERSION_MOTOR_PARAMETROS_BASE = 'PARAMETROS-BASE-01';
export const CODIGO_TRAZA_PARAMETROS_BASE = 'PARAMETROS_BASE_SNAPSHOT';

/** El cálculo guardado es una base de parámetros y no un cálculo de trabajadores. */
export function esSnapshotParametrosBase(cabecera: NominaCalculoPeriodoSnapshot): boolean {
  if (cabecera.versionMotor === VERSION_MOTOR_PARAMETROS_BASE) {
    return true;
  }
  return cabecera.trazabilidad?.some((t) => t.codigo === CODIGO_TRAZA_PARAMETROS_BASE) ?? false;
}
