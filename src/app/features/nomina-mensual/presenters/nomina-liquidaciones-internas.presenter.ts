/**
 * Presenter de liquidaciones internas por nómina (F18c).
 *
 * Clasifica versiones como vigente, superada o congelada por cierre.
 */

import type { EstadoNomina } from '../models/nomina-periodo.models';
import type { NominaLiquidacionResumen } from '../models/nomina-consolidacion.models';
import { formatearFechaHora } from '../../../shared/dominio/fecha';

export type ClasificacionLiquidacionInterna = 'vigente' | 'superada' | 'congelada';

export type TonoLiquidacionInterna = 'success' | 'neutral' | 'warning';

export interface FilaLiquidacionInterna extends NominaLiquidacionResumen {
  clasificacion: ClasificacionLiquidacionInterna;
  etiquetaClasificacion: string;
  tono: TonoLiquidacionInterna;
}

const ETIQUETAS: Record<ClasificacionLiquidacionInterna, string> = {
  vigente: 'Vigente',
  superada: 'Superada',
  congelada: 'Congelada por cierre',
};

const TONOS: Record<ClasificacionLiquidacionInterna, TonoLiquidacionInterna> = {
  vigente: 'success',
  superada: 'neutral',
  congelada: 'warning',
};

export function clasificarLiquidacionInterna(
  liquidacion: NominaLiquidacionResumen,
  opts: { nominaCerrada: boolean; versionMaxima: number },
): ClasificacionLiquidacionInterna {
  if (opts.nominaCerrada) return 'congelada';
  if (liquidacion.version >= opts.versionMaxima && liquidacion.activo) return 'vigente';
  return 'superada';
}

export function prepararFilasLiquidacionesInternas(
  liquidaciones: readonly NominaLiquidacionResumen[],
  estadoNomina: EstadoNomina,
): FilaLiquidacionInterna[] {
  if (liquidaciones.length === 0) return [];
  const versionMaxima = Math.max(...liquidaciones.map((l) => l.version));
  const nominaCerrada = estadoNomina === 'cerrada' || estadoNomina === 'anulada';

  return [...liquidaciones]
    .sort((a, b) => b.version - a.version)
    .map((liquidacion) => {
      const clasificacion = clasificarLiquidacionInterna(liquidacion, {
        nominaCerrada,
        versionMaxima,
      });
      return {
        ...liquidacion,
        clasificacion,
        etiquetaClasificacion: ETIQUETAS[clasificacion],
        tono: TONOS[clasificacion],
      };
    });
}

export function liquidacionVigente(
  filas: readonly FilaLiquidacionInterna[],
): FilaLiquidacionInterna | null {
  return filas.find((fila) => fila.clasificacion === 'vigente') ?? null;
}

/**
 * La versión que se autoriza, se paga y se entrega. Cerrar la nómina congela los montos, no los
 * pagos: el cierre genera las liquidaciones, así que todo eso ocurre después.
 */
export function liquidacionEnTramite(
  filas: readonly FilaLiquidacionInterna[],
  estadoNomina: EstadoNomina,
): FilaLiquidacionInterna | null {
  if (estadoNomina === 'anulada') return null;
  if (estadoNomina !== 'cerrada') return liquidacionVigente(filas);
  const ultima = filas[0];
  return ultima?.activo ? ultima : null;
}

/** Versión de referencia para medir cobertura de trabajadores (vigente o última materializada). */
export function liquidacionReferenciaCobertura(
  filas: readonly FilaLiquidacionInterna[],
): FilaLiquidacionInterna | null {
  return liquidacionVigente(filas) ?? filas[0] ?? null;
}

export function formatearFechaLiquidacion(iso: string): string {
  if (!iso) return '';
  const texto = formatearFechaHora(iso);
  return texto === '—' ? '' : texto;
}
