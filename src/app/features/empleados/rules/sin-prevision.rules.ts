import type { CondicionTrabajadorCodigo } from '../models/empleado-perfil-laboral.model';
import type { TipoRegimenPrevisional } from '../models/empleado.model';

/**
 * Un trabajador dependiente no elige quedar sin previsión: sin AFP lo afilia la ley. «Sin previsión»
 * solo vale para quien se acogió a la exención por edad o pensión (art. 69 del DL 3.500) o para el
 * técnico extranjero de la Ley 18.156.
 */
export type MotivoSinPrevision = Extract<
  CondicionTrabajadorCodigo,
  'EXENTO_COTIZACION_PENSION' | 'TECNICO_EXTRANJERO_EXENTO'
>;

export function motivoSinPrevision(condiciones: {
  exentoCotizacionPension?: boolean | null;
  tecnicoExtranjeroExento?: boolean | null;
}): MotivoSinPrevision | null {
  if (condiciones.tecnicoExtranjeroExento) return 'TECNICO_EXTRANJERO_EXENTO';
  return condiciones.exentoCotizacionPension ? 'EXENTO_COTIZACION_PENSION' : null;
}

/** Todos cotizan salud, también los exentos de AFP, menos el técnico extranjero sin previsión chilena. */
export function requiereSaludEnFicha(
  tipo: TipoRegimenPrevisional | null | undefined,
  tecnicoExtranjeroExento: boolean | null | undefined,
): boolean {
  return tipo != null && !(tipo === 'NINGUNA' && tecnicoExtranjeroExento === true);
}
