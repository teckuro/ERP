import { repartirCargas } from '../../remuneraciones-salidas/rules/cargas-familiares.rules';

/** Tipos de carga que se guardan: nunca más que el total, que es lo que acepta la base. */
export function cargasPorTipo(contrato: {
  cargas: number | null;
  cargasMaternales: number | null;
  cargasInvalidas: number | null;
}): { cargasMaternales: number; cargasInvalidas: number } {
  const { maternales, invalidas } = repartirCargas(contrato.cargas, {
    cargasMaternales: contrato.cargasMaternales ?? 0,
    cargasInvalidas: contrato.cargasInvalidas ?? 0,
  });
  return { cargasMaternales: maternales, cargasInvalidas: invalidas };
}

/** Solo tiene sentido en un contrato indefinido; en los demás se guarda vacío. */
export function indefinidoDesde(contrato: {
  relacionLaboral: string | null;
  tipoContrato: string | null;
  indefinidoDesde: string;
}): string | null {
  return contrato.relacionLaboral !== 'HONORARIOS' && contrato.tipoContrato === 'INDEFINIDO'
    ? contrato.indefinidoDesde || null
    : null;
}

/** Tipos que Previred informa como contratación a plazo fijo. */
export const esContratoConPlazo = (tipo: string | null | undefined): boolean =>
  tipo === 'PLAZO_FIJO' || tipo === 'OBRA_SERVICIO';
