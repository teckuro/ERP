import type { IdEtapaMes } from '../models/avance-mes.model';

const ETAPA_POR_RUTA: readonly (readonly [string, IdEtapaMes])[] = [
  ['/parametros', 'parametros'],
  ['/remuneraciones/novedades-mensuales', 'movimientos'],
  ['/remuneraciones/nominas', 'nomina'],
  ['/remuneraciones/liquidaciones', 'liquidaciones'],
  ['/pagos', 'pagos'],
  ['/remuneraciones/declaraciones', 'declaraciones'],
];

/**
 * Etapa del proceso del mes a la que pertenece una pantalla. `resumen` muestra el avance sin
 * estar en ninguna; `null` son las pantallas que no lo llevan (Personas, Configuración).
 */
export function etapaDeRuta(url: string): IdEtapaMes | 'resumen' | null {
  const ruta = url.split(/[?#]/)[0];
  if (ruta === '/' || ruta === '') return 'resumen';
  return ETAPA_POR_RUTA.find(([base]) => ruta === base || ruta.startsWith(`${base}/`))?.[1] ?? null;
}
