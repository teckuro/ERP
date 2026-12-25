import { sumarDias } from '../../../shared/dominio/feriados';
import { resolverCodigoLreConcepto } from '../../lre/rules/lre-codigo-concepto.rules';
import type { ClaseConceptoBase, MesBase } from './base-indemnizacion.rules';

/**
 * Códigos del suplemento del Libro de remuneraciones electrónico y cómo entran en la base del
 * art. 172. Lo que no está aquí y es 21xx se toma como remuneración que se percibe cada mes.
 */
const CLASE_POR_CODIGO: Readonly<Record<string, ClaseConceptoBase>> = {
  '2101': 'sueldo',
  '2102': 'horas_extra',
  '2103': 'variable',
  '2104': 'variable',
  '2105': 'variable',
  '2106': 'gratificacion',
  '2107': 'variable',
  '2108': 'variable',
  '2109': 'variable',
  '2110': 'esporadico',
  '2111': 'otro_fijo',
  '2112': 'variable',
  '2113': 'variable',
  '2114': 'esporadico',
  '2115': 'otro_fijo',
  // Devengadas en más de un mes: no son mensuales.
  '2116': 'esporadico',
  '2117': 'esporadico',
  '2118': 'esporadico',
  '2119': 'esporadico',
  '2120': 'esporadico',
  '2121': 'esporadico',
  '2122': 'esporadico',
  '2123': 'esporadico',
  '2124': 'otro_fijo',
  '2161': 'sueldo',
  '2203': 'otro_fijo',
  '2301': 'colacion',
  '2302': 'movilizacion',
  '2304': 'otro_fijo',
  '2305': 'otro_fijo',
  '2311': 'asignacion_familiar',
};

export interface ConceptoLiquidado {
  tipo: string;
  codigo: string | null;
  codigoLre: string | null;
  nombre?: string;
  monto: number;
}

const codigoDe = (concepto: ConceptoLiquidado): string | null =>
  concepto.codigoLre?.trim() || resolverCodigoLreConcepto(concepto.codigo);

/** Haberes sin código del Libro de los meses usados en la base, por nombre. */
export function conceptosSinCodigo(
  filas: readonly LiquidacionMes[],
  periodos: readonly string[],
): string[] {
  const nombres = filas
    .filter((fila) => periodos.includes(fila.periodo))
    .flatMap((fila) => fila.conceptos)
    .filter((c) => c.tipo === 'haber' && c.monto > 0 && !codigoDe(c))
    .map((c) => c.nombre?.trim() ?? '')
    .filter(Boolean);
  return [...new Set(nombres)];
}

/**
 * La liquidación del mes del término no sirve si paga más días que los trabajados (misma regla
 * que la base). Si el término es fin de mes, no hay nada que revisar.
 */
export function pagaDeMas(diasTrabajados: number | null, inicio: string, termino: string): boolean {
  if (sumarDias(termino, 1).slice(0, 7) !== termino.slice(0, 7)) return false;
  const primerDia = `${termino.slice(0, 7)}-01`;
  const desde = inicio > primerDia ? inicio : primerDia;
  const corridos = Math.round((Date.parse(termino) - Date.parse(desde)) / 86_400_000) + 1;
  return diasTrabajados === null || diasTrabajados > corridos;
}

/** `null`: no es un haber. Subsidios, reembolsos e indemnizaciones quedan como esporádicos. */
export function claseConcepto(concepto: ConceptoLiquidado): ClaseConceptoBase | null {
  if (concepto.tipo !== 'haber') return null;
  const codigo = codigoDe(concepto);
  if (!codigo) return 'otro_fijo';
  return CLASE_POR_CODIGO[codigo] ?? (codigo.startsWith('21') ? 'otro_fijo' : 'esporadico');
}

export interface LiquidacionMes {
  /** `aaaa-mm` */
  periodo: string;
  diasTrabajados: number | null;
  conceptos: readonly ConceptoLiquidado[];
}

/**
 * Une las filas de cada mes (original y rectificación). Mes completo: 30 días trabajados en todas
 * sus filas y sin ingreso a mitad de mes.
 */
export function mesesBase(filas: readonly LiquidacionMes[], inicio: string): MesBase[] {
  const meses = new Map<string, MesBase & { conceptos: MesBase['conceptos'][number][] }>();
  for (const fila of filas) {
    let mes = meses.get(fila.periodo);
    if (!mes) {
      mes = { periodo: fila.periodo, completo: inicio <= `${fila.periodo}-01`, conceptos: [] };
      meses.set(fila.periodo, mes);
    }
    if (fila.diasTrabajados !== null && fila.diasTrabajados < 30) mes.completo = false;
    for (const concepto of fila.conceptos) {
      const clase = claseConcepto(concepto);
      if (clase) mes.conceptos.push({ clase, monto: concepto.monto });
    }
  }
  return [...meses.values()];
}
