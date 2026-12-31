/**
 * Lo que un técnico extranjero exento cotiza fuera de Chile y la empresa le descuenta en el mes.
 *
 * - No es renta hasta el tope imponible de la AFP: rebaja la base del impuesto (Ley 18.156, art. 2;
 *   SII, circular 54 de 1982 y oficio 2.758 de 2002).
 * - Va en el código 3146 del Libro (Suplemento LRE de la Dirección del Trabajo). Ese código, puesto en
 *   el concepto, es lo que lo identifica.
 * - El tope es uno solo para lo que pagan el trabajador y la empresa. El aporte de la empresa no se
 *   registra en la nómina, así que aquí solo se compara lo descontado al trabajador.
 */
import { formatearClp } from '../../../shared/dominio/moneda';
import type { LineaLiquidacionCalculada, MotorCalculoIssue } from '../models/proceso-mensual.model';

export const LRE_COTIZACION_EXTERIOR = '3146';

type Aviso = Pick<MotorCalculoIssue, 'codigo' | 'mensaje'>;

export interface RebajaCotizacionExterior {
  /** Lo descontado en el mes. */
  descontado: number;
  /** Lo que baja la base del impuesto. */
  rebaja: number;
  aviso: Aviso | null;
}

export function resolverCotizacionExterior(
  descuentos: readonly LineaLiquidacionCalculada[],
  tecnicoExento: boolean,
  topeImponible: number | null,
): RebajaCotizacionExterior {
  const descontado = descuentos
    .filter((linea) => linea.codigoLre?.trim() === LRE_COTIZACION_EXTERIOR)
    .reduce((total, linea) => total + linea.monto, 0);
  const sinRebaja = (codigo: string, mensaje: string): RebajaCotizacionExterior => ({
    descontado,
    rebaja: 0,
    aviso: { codigo, mensaje },
  });

  if (descontado <= 0) return { descontado: 0, rebaja: 0, aviso: null };
  if (!tecnicoExento) {
    return sinRebaja(
      'COTIZACION_EXTERIOR_SIN_EXENCION',
      'Se descontó una cotización fuera de Chile, pero este mes no figura como técnico extranjero exento. No se rebajó el impuesto: revise su ficha.',
    );
  }
  if (topeImponible == null) {
    return sinRebaja(
      'COTIZACION_EXTERIOR_SIN_TOPE',
      'Falta el tope imponible del período: la cotización fuera de Chile se descontó sin rebajar el impuesto.',
    );
  }
  return {
    descontado,
    rebaja: Math.min(descontado, topeImponible),
    aviso:
      descontado > topeImponible
        ? {
            codigo: 'COTIZACION_EXTERIOR_SOBRE_TOPE',
            mensaje: `La cotización fuera de Chile supera el tope imponible. Rebaja el impuesto solo hasta ${formatearClp(topeImponible)}.`,
          }
        : null,
  };
}
