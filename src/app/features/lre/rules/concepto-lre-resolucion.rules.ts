/**
 * Resuelve código LRE para una línea del motor/snapshot.
 * Prioridad: catálogo BD (codigoLre) > codigo_motor > código concepto > mapa estático.
 */
import { resolverCodigoLreConcepto } from './lre-codigo-concepto.rules';

/** Aportes que las liquidaciones antiguas guardaron sin código ni concepto. */
const CODIGO_LRE_POR_APORTE: Readonly<Record<string, string>> = {
  'SIS empleador': '4155',
  'SANNA empleador': '4152',
  'Mutual empleador': '4152',
};

/**
 * La liquidación guarda el código que tenía el concepto al generarla. Si no tenía, vale el que
 * se le asignó después: completar el catálogo no obliga a generar la liquidación de nuevo.
 */
export function conCodigoLreVigente<
  T extends {
    idConcepto: number | null;
    codigoLre: string | null;
    nombre?: string;
    tipo?: string;
    clasificacion?: string | null;
  },
>(conceptos: readonly T[], codigosVigentes: ReadonlyMap<number, string>): T[] {
  return conceptos.map((concepto) => {
    if (concepto.codigoLre?.trim()) return concepto;
    if (concepto.idConcepto == null) {
      const aporte =
        concepto.tipo === 'cotizacion' || concepto.clasificacion === 'aporte_referencia';
      const codigoFijo = aporte ? CODIGO_LRE_POR_APORTE[concepto.nombre ?? ''] : undefined;
      return codigoFijo ? { ...concepto, codigoLre: codigoFijo } : concepto;
    }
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
