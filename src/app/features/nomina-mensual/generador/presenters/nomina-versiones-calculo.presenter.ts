/** Cálculos guardados de una nómina, para comparar cada uno con el que reemplazó. */

import { formatearClp } from '../../../../shared/dominio/moneda';
import type { NominaCalculoPeriodoSnapshot } from '../../models/proceso-mensual.model';
import { montoConSigno, tonoCambio, type TonoCambio } from './nomina-comparacion.presenter';

export interface VersionCalculoVista {
  id: number;
  titulo: string;
  fecha: string;
  trabajadores: number;
  liquido: string;
  /** Diferencia de líquido con el cálculo anterior; vacío en el primero. */
  cambio: string;
  tono: TonoCambio;
}

/** Recibe los cálculos del más reciente al más antiguo. */
export function presentarVersionesCalculo(
  guardados: readonly NominaCalculoPeriodoSnapshot[],
  versionVigente: number,
  vigenciaActual: boolean,
): VersionCalculoVista[] {
  return guardados.map((version, i) => {
    const previa = guardados[i + 1];
    const diferencia = previa ? version.totalLiquido - previa.totalLiquido : 0;
    return {
      id: version.idCalculoPeriodo ?? i,
      titulo: tituloVersion(i, versionVigente, vigenciaActual),
      fecha: version.fechaGeneracion,
      trabajadores: version.totalTrabajadores,
      liquido: formatearClp(version.totalLiquido),
      cambio: !previa
        ? ''
        : diferencia === 0
          ? 'Mismo líquido que el anterior'
          : `${montoConSigno(diferencia)} que el anterior`,
      tono: tonoCambio(diferencia),
    };
  });
}

function tituloVersion(posicion: number, version: number, vigente: boolean): string {
  if (posicion > 0) return 'Cálculo anterior';
  return vigente ? `Versión ${version}, vigente` : `Versión ${version}, desactualizada`;
}
