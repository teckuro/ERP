/** Monedas en que se pacta un plan de isapre. */
export type MonedaPlanSalud = 'CLP' | 'UF';

export interface MonedaCatalogo {
  readonly value: number;
  readonly label: string;
  readonly codigo?: string | null;
}

/** `null` si la moneda falta o no sirve para un plan: el cálculo no debe suponer pesos. */
export function resolverMonedaPlanSalud(
  idMoneda: number | null,
  monedas: readonly MonedaCatalogo[],
): MonedaPlanSalud | null {
  const moneda = monedas.find(({ value }) => value === idMoneda);
  if (!moneda) return null;
  const codigo = (moneda.codigo ?? '').trim().toUpperCase();
  const nombre = moneda.label.trim().toUpperCase();
  if (codigo === 'UF' || nombre === 'UF' || nombre.includes('UNIDAD DE FOMENTO')) return 'UF';
  if (codigo === 'CLP' || nombre.includes('PESO')) return 'CLP';
  return null;
}
