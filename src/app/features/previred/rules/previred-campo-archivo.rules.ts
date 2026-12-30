import type { LiquidacionConcepto } from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import { COTIZACIONES_TRABAJADOR } from '../../lre/rules/lre-formato-oficial.rules';

/** Destino especial: enrutar cotización salud según tipo institución. */
export type PreviredDestinoCampoSalud = 'SALUD_FONASA' | 'SALUD_ISAPRE_OBLIGATORIA';

export type PreviredDestinoCampoArchivo = number | PreviredDestinoCampoSalud;

export interface CatalogoCampoArchivoEntrada {
  codigoLre: string;
  campoArchivo: number | null;
  destinoSalud?: PreviredDestinoCampoSalud | null;
}

export interface AgregarConceptosCampoArchivoInput {
  conceptos: readonly LiquidacionConcepto[];
  catalogo: readonly CatalogoCampoArchivoEntrada[];
  saludTipo: 'FONASA' | 'ISAPRE' | null;
  incluirAportesEmpleador: boolean;
  /** Mutual de la empresa en código Previred; `00` es ISL. */
  codigoMutual: string;
}

export interface AgregarConceptosCampoArchivoResult {
  montosPorCampo: Record<number, number>;
  conceptosSinCampo: number;
  conceptosAgregados: number;
  /** Cotizaciones y aportes con monto que no llegan a ningún campo del archivo. */
  conceptosPerdidos: LiquidacionConcepto[];
}

/** Mapeo estático LRE → campo Previred (fallback si BD no tiene columna). */
export const MAPEO_LRE_CAMPO_PREVIRED_ESTATICO: Readonly<Record<string, PreviredDestinoCampoArchivo>> = {
  '3141': 28,
  '3143': 'SALUD_FONASA',
  '3151': 101,
  '4151': 102,
  '4155': 29,
  '4158': 95,
  '4159': 94,
  // La cuenta individual que paga la empresa se suma a la cotización AFP del trabajador.
  '4160': 28,
  '2311': 22,
  '3161': 0,
};

/** Mapeo por código interno de concepto cuando falta LRE. */
export const MAPEO_CONCEPTO_CODIGO_CAMPO_PREVIRED: Readonly<Record<string, number>> = {
  AFP: 28,
  SALUD: 70,
  CESANTIA: 101,
  AFC_EMPLEADOR: 102,
  SIS_EMPLEADOR: 29,
  ASIGNACION_FAMILIAR: 22,
  IMPUESTO_RENTA: 0,
};

const CAMPOS_SUMARABLES = new Set(
  Object.values(MAPEO_LRE_CAMPO_PREVIRED_ESTATICO).filter(
    (v): v is number => typeof v === 'number' && v > 0,
  ),
);

export function indexarCatalogoCampoArchivo(
  entradas: readonly CatalogoCampoArchivoEntrada[],
): ReadonlyMap<string, CatalogoCampoArchivoEntrada> {
  const indice = new Map<string, CatalogoCampoArchivoEntrada>();
  for (const entrada of entradas) {
    const clave = entrada.codigoLre.trim();
    if (!clave) continue;
    indice.set(clave, entrada);
  }
  return indice;
}

function esAporteReferenciaEmpleador(concepto: LiquidacionConcepto): boolean {
  return concepto.tipo === 'cotizacion' || concepto.clasificacion === 'aporte_referencia';
}

/** Accidentes del trabajo y SANNA: van a la mutual (98) o al ISL (71) según la empresa. */
const CODIGO_LRE_ACCIDENTES_SANNA = '4152';

/** Lo que se entera en Previred: aportes de la empresa y cotizaciones del trabajador. */
function debeLlegarAlArchivo(concepto: LiquidacionConcepto): boolean {
  return (
    esAporteReferenciaEmpleador(concepto) ||
    COTIZACIONES_TRABAJADOR.has(concepto.codigoLre?.trim() ?? '')
  );
}

function resolverDestinoCampo(
  concepto: LiquidacionConcepto,
  catalogo: ReadonlyMap<string, CatalogoCampoArchivoEntrada>,
  saludTipo: 'FONASA' | 'ISAPRE' | null,
  codigoMutual: string,
): number | null {
  const codigoLre = concepto.codigoLre?.trim();
  if (codigoLre === CODIGO_LRE_ACCIDENTES_SANNA) {
    return codigoMutual === '00' ? 71 : 98;
  }
  if (codigoLre) {
    const entrada = catalogo.get(codigoLre);
    if (entrada?.destinoSalud) {
      // El catálogo solo marca que es salud: el campo depende de la institución de la persona.
      return entrada.destinoSalud === 'SALUD_FONASA' && saludTipo === 'FONASA' ? 70 : 80;
    }
    if (entrada?.campoArchivo != null && entrada.campoArchivo > 0) {
      return entrada.campoArchivo;
    }
    const estatico = MAPEO_LRE_CAMPO_PREVIRED_ESTATICO[codigoLre];
    if (estatico === 'SALUD_FONASA') {
      return saludTipo === 'FONASA' ? 70 : 80;
    }
    if (typeof estatico === 'number' && estatico > 0) {
      return estatico;
    }
  }

  const codigo = concepto.codigo?.trim().toUpperCase();
  if (codigo && MAPEO_CONCEPTO_CODIGO_CAMPO_PREVIRED[codigo] != null) {
    const destino = MAPEO_CONCEPTO_CODIGO_CAMPO_PREVIRED[codigo];
    if (codigo === 'SALUD') {
      return saludTipo === 'FONASA' ? 70 : 80;
    }
    return destino > 0 ? destino : null;
  }

  return null;
}

export function agregarConceptosACamposPrevired(
  input: AgregarConceptosCampoArchivoInput,
): AgregarConceptosCampoArchivoResult {
  const indice = indexarCatalogoCampoArchivo(input.catalogo);
  const montosPorCampo: Record<number, number> = {};
  let conceptosSinCampo = 0;
  let conceptosAgregados = 0;
  const conceptosPerdidos: LiquidacionConcepto[] = [];

  for (const concepto of input.conceptos) {
    if (concepto.monto === 0) continue;
    if (!input.incluirAportesEmpleador && esAporteReferenciaEmpleador(concepto)) {
      if (concepto.codigo?.trim().toUpperCase() !== 'SIS_EMPLEADOR') continue;
    }

    const destino = resolverDestinoCampo(concepto, indice, input.saludTipo, input.codigoMutual);
    if (destino == null) {
      if (debeLlegarAlArchivo(concepto)) conceptosPerdidos.push(concepto);
      if (concepto.monto !== 0 && concepto.codigoLre?.trim()) {
        conceptosSinCampo++;
      }
      continue;
    }

    montosPorCampo[destino] = (montosPorCampo[destino] ?? 0) + concepto.monto;
    conceptosAgregados++;
  }

  return { montosPorCampo, conceptosSinCampo, conceptosAgregados, conceptosPerdidos };
}

/**
 * Con caja de compensación: la caja recibe su parte del 7 % de Fonasa (90, y el resto queda en el
 * 70), descuenta las cargas (91) y cobra el crédito social (85). Sin caja, las cargas van en el 73.
 */
export function repartirConCajaPrevired(input: {
  montosPorCampo: Readonly<Record<number, number>>;
  conCaja: boolean;
  baseImponible: number;
  saludTipo: 'FONASA' | 'ISAPRE' | null;
  tasaSaludCcaf: number;
  creditoSocial: number;
}): Record<number, number> {
  const montos = { ...input.montosPorCampo };
  const cargas = (montos[22] ?? 0) + (montos[23] ?? 0) - (montos[24] ?? 0);
  if (!input.conCaja) {
    if (cargas !== 0) montos[73] = cargas;
    return montos;
  }
  if (cargas !== 0) montos[91] = cargas;
  if (input.creditoSocial !== 0) montos[85] = input.creditoSocial;
  const salud = montos[70] ?? 0;
  if (input.saludTipo === 'FONASA' && salud > 0) {
    const caja = Math.min(salud, Math.round(input.baseImponible * input.tasaSaludCcaf));
    montos[90] = caja;
    montos[70] = salud - caja;
  }
  return montos;
}

export function aplicarRentasImponiblesPrevired(input: {
  montosPorCampo: Record<number, number>;
  baseImponible: number;
  /** Renta del seguro de cesantía: su tope es más alto que el de AFP y salud. */
  baseCesantia: number;
  regimenPrevisional: string;
  saludTipo: 'FONASA' | 'ISAPRE' | null;
  ccafCodigoPrevired: string | null;
  mutualCodigoPrevired: string | null;
}): Record<number, number> {
  const montos = { ...input.montosPorCampo };
  const base = Math.max(0, Math.round(input.baseImponible));

  if (input.regimenPrevisional === 'AFP') {
    montos[27] = base;
  }

  if (input.saludTipo === 'ISAPRE') {
    montos[77] = base;
  }

  if (input.saludTipo === 'FONASA' && montos[70] == null) {
    montos[70] = montos[70] ?? 0;
  }

  // El motor decide si hay seguro (edad, pensión, tipo de contrato): el 100 acompaña al 101 y 102.
  if ((montos[101] ?? 0) > 0 || (montos[102] ?? 0) > 0) {
    montos[100] = Math.max(0, Math.round(input.baseCesantia));
  }

  if (input.ccafCodigoPrevired && input.ccafCodigoPrevired !== '00') {
    montos[84] = base;
  }

  if (input.mutualCodigoPrevired && input.mutualCodigoPrevired !== '00') {
    montos[97] = base;
  }

  // El 64 es obligatorio si se informa IPS, Fonasa (70), ISL (71) o cargas sin caja (73).
  if (
    input.regimenPrevisional === 'INP' ||
    input.regimenPrevisional === 'IPS' ||
    (input.saludTipo === 'FONASA' && (montos[70] ?? 0) > 0) ||
    (montos[71] ?? 0) > 0 ||
    (montos[73] ?? 0) > 0
  ) {
    montos[64] = base;
  }

  return montos;
}

export function camposPreviredRequeridosCubiertos(montos: Record<number, number>): boolean {
  return CAMPOS_SUMARABLES.size > 0;
}
