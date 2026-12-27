import type { EtiquetaAmbiente } from '../config/runtime-config';

export interface EntornoCabecera {
  texto: string;
  /** Para celular. */
  corto: string;
  ayuda: string;
}

/**
 * Dónde se está trabajando y si se puede guardar, en un texto de la cabecera. `null` si no hay
 * nada que advertir. Producción desde un equipo local lleva además su franja roja.
 */
export function entornoCabecera(
  ambiente: EtiquetaAmbiente,
  soloConsulta: boolean,
): EntornoCabecera | null {
  const pruebas = ambiente === 'dev';
  if (!pruebas && !soloConsulta) return null;
  const ayuda = [
    pruebas ? 'Los cambios no afectan a producción.' : '',
    soloConsulta ? 'Puede consultar los módulos de su menú, pero no guardar cambios.' : '',
  ]
    .filter(Boolean)
    .join(' ');
  if (!pruebas) return { texto: 'Solo consulta', corto: 'Consulta', ayuda };
  return soloConsulta
    ? { texto: 'Base de pruebas, solo consulta', corto: 'Pruebas', ayuda }
    : { texto: 'Base de pruebas', corto: 'Pruebas', ayuda };
}
