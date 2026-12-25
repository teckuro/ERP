/**
 * Cómo usa cada pantalla el período de trabajo global (`PeriodoActivoService`).
 * El panel de contexto lo muestra para que el usuario sepa si cambiar el mes
 * tiene efecto en lo que está viendo.
 *
 * - `aplica`: la pantalla muestra datos del período y se recarga al cambiarlo.
 * - `inicial`: lo toma como punto de partida, pero tiene su propio selector de
 *   período (y puede actualizar el global al elegir otro).
 * - `no-aplica`: la pantalla no depende del período. Una nómina abierta usa
 *   el mes de la nómina y no cambia el global (F3).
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
  { patron: /^\/remuneraciones\/(nominas\/.+|nomina-mensual-v2)(\/|$)/, uso: 'no-aplica' },
  { patron: /^(\/remuneraciones)?\/liquidaciones(-oficiales)?$/, uso: 'inicial' },
  { patron: /^\/remuneraciones\/(lre|previred|declaraciones)$/, uso: 'inicial' },
  { patron: /^\/parametros(\/|$)/, uso: 'aplica' },
  { patron: /^\/licencias-medicas$/, uso: 'aplica' },
  { patron: /^\/vacaciones$/, uso: 'no-aplica' },
  { patron: /^\/finiquitos$/, uso: 'no-aplica' },
  { patron: /^\/pagos$/, uso: 'no-aplica' },
  { patron: /^\/vencimientos$/, uso: 'no-aplica' },
  { patron: /^\/reportes$/, uso: 'inicial' },
];

export function resolverUsoPeriodo(url: string): UsoPeriodo {
  const ruta = url.split(/[?#]/)[0] || '/';
  const normalizada = ruta.length > 1 && ruta.endsWith('/') ? ruta.slice(0, -1) : ruta;
  return REGLAS_USO_PERIODO.find((regla) => regla.patron.test(normalizada))?.uso ?? 'no-aplica';
}

export const TEXTO_USO_PERIODO: Record<UsoPeriodo, { etiqueta: string; detalle: string }> = {
  aplica: {
    etiqueta: 'Aplica a esta pantalla',
    detalle: 'Los datos que ve son de este mes. Si lo cambia, la pantalla se recarga.',
  },
  inicial: {
    etiqueta: 'Solo como punto de partida',
    detalle: 'Esta pantalla tiene su propio selector de período; este mes es solo el valor inicial.',
  },
  'no-aplica': {
    etiqueta: 'No aplica a esta pantalla',
    detalle: 'Lo que ve aquí no depende de este mes. El cambio se usará en otras pantallas.',
  },
};

/** Texto del tooltip de ayuda del bloque de período. */
export const AYUDA_PERIODO_TRABAJO =
  'Mes con el que trabaja el ERP; se recuerda al volver a entrar. Lo usan Resumen, Parámetros, ' +
  'Movimientos, Licencias médicas y la ficha del empleado. Nóminas, Liquidaciones, Declaraciones ' +
  'y Reportes tienen su propio selector y lo toman solo como valor inicial. Abrir una nómina no lo cambia.';
