/**
 * Cómo usa cada pantalla el período de trabajo global (`PeriodoActivoService`).
 * El panel de contexto lo muestra para que el usuario sepa si cambiar el mes
 * tiene efecto en lo que está viendo.
 *
 * - `aplica`: la pantalla muestra datos del período y se recarga al cambiarlo.
 * - `inicial`: lo toma como punto de partida, pero tiene su propio selector de
 *   período (y puede actualizar el global al elegir otro).
 * - `no-aplica`: la pantalla no depende del período.
 *
 * Al conectar una pantalla nueva a `PeriodoActivoService`, registrarla aquí.
 */
export type UsoPeriodo = 'aplica' | 'inicial' | 'no-aplica';

type ReglaUsoPeriodo = { patron: RegExp; uso: UsoPeriodo };

/** Se evalúan en orden; gana la primera que coincide. */
const REGLAS_USO_PERIODO: readonly ReglaUsoPeriodo[] = [
  { patron: /^\/$/, uso: 'aplica' },
  { patron: /^\/empleados\/nuevo$/, uso: 'no-aplica' },
  { patron: /^\/empleados\/[^/]+/, uso: 'aplica' },
  { patron: /^(\/remuneraciones)?\/haberes-descuentos(\/|$)/, uso: 'aplica' },
  { patron: /^(\/remuneraciones)?\/movimientos-variables(\/|$)/, uso: 'aplica' },
  { patron: /^\/remuneraciones\/(novedades-mensuales|movimientos)(\/|$)/, uso: 'aplica' },
  { patron: /^\/remuneraciones\/nominas$/, uso: 'inicial' },
  { patron: /^\/remuneraciones\/(nominas\/.+|nomina-mensual-v2)(\/|$)/, uso: 'inicial' },
  { patron: /^(\/remuneraciones)?\/liquidaciones(-oficiales)?$/, uso: 'inicial' },
  { patron: /^\/parametros(\/|$)/, uso: 'inicial' },
];

export function resolverUsoPeriodo(url: string): UsoPeriodo {
  const ruta = url.split(/[?#]/)[0] || '/';
  const normalizada = ruta.length > 1 && ruta.endsWith('/') ? ruta.slice(0, -1) : ruta;
  return REGLAS_USO_PERIODO.find((regla) => regla.patron.test(normalizada))?.uso ?? 'no-aplica';
}

export const TEXTO_USO_PERIODO: Record<UsoPeriodo, { etiqueta: string; detalle: string }> = {
  aplica: {
    etiqueta: 'Aplica a esta pantalla',
    detalle: 'Los datos que ves son de este mes. Si lo cambias, la pantalla se recarga.',
  },
  inicial: {
    etiqueta: 'Solo como punto de partida',
    detalle: 'Esta pantalla tiene su propio selector de período; este mes es solo el valor inicial.',
  },
  'no-aplica': {
    etiqueta: 'No aplica a esta pantalla',
    detalle: 'Lo que ves aquí no depende del mes. El cambio se usará en otras pantallas.',
  },
};

/** Texto del tooltip de ayuda del bloque de período. */
export const AYUDA_PERIODO_TRABAJO =
  'Mes con el que trabaja el ERP. Lo usan Resumen, Movimientos, Recurrentes y la ficha del empleado. ' +
  'Nóminas, Liquidaciones y Parámetros tienen su propio selector y lo toman solo como valor inicial.';
