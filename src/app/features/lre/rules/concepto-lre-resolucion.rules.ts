/**
 * Resuelve código LRE para una línea del motor/snapshot.
 * Prioridad: catálogo BD (codigoLre) > codigo_motor > código concepto > mapa estático.
 */
import { resolverCodigoLreConcepto } from './lre-codigo-concepto.rules';

/**
 * La liquidación guarda el código que tenía el concepto al generarla. Si no tenía, vale el que
 * se le asignó después: completar el catálogo no obliga a generar la liquidación de nuevo.
 */
export function conCodigoLreVigente<
  T extends { idConcepto: number | null; codigoLre: string | null },
>(conceptos: readonly T[], codigosVigentes: ReadonlyMap<number, string>): T[] {
  return conceptos.map((concepto) => {
    if (concepto.codigoLre?.trim() || concepto.idConcepto == null) return concepto;
    const codigoLre = codigosVigentes.get(concepto.idConcepto);
    return codigoLre ? { ...concepto, codigoLre } : concepto;
  });
}

export interface ResolverCodigoLreLineaInput {
  codigoLre?: string | null;
  codigo?: string | null;
  codigoMotor?: string | null;
}

export function resolverCodigoLreLinea(input: ResolverCodigoLreLineaInput): string | null {
  const desdeCatalogo = input.codigoLre?.trim();
  if (desdeCatalogo) return desdeCatalogo;

  const desdeMotor = resolverCodigoLreConcepto(input.codigoMotor);
  if (desdeMotor) return desdeMotor;

  return resolverCodigoLreConcepto(input.codigo);
}
