/**
 * Trabajo pesado (campos 37 a 39) y APV individual (40 a 44) del archivo Previred.
 *
 * - Trabajo pesado (Ley 19.404, art. 17 bis del DL 3.500): 4 %, o 2 % si es menos pesado, mitad de la
 *   persona y mitad de la empresa. Previred acepta solo 02,00 o 04,00 y espera renta × tasa.
 * - APV: Previred rechaza un monto sin institución o sin forma de pago, y la forma indirecta (por la
 *   AFP) de quien está en el régimen antiguo.
 */
import { formatearClp } from '../../../shared/dominio/moneda';
import type { LiquidacionConcepto } from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import { esLineaApv } from '../../nomina-mensual/rules/proceso-mensual-apv.rules';
import type { PreviredAdvertencia } from '../models/previred-export.model';
import type {
  PreviredApvFicha,
  PreviredTrabajadorEnriquecido,
} from './previred-trabajador-datos.rules';

const CODIGOS_LRE_PESADO = ['3154', '4154'];
const CODIGOS_LRE_APV_COLECTIVO = ['3157', '3158'];
const TASA_PESADO = 4;
const TASA_MENOS_PESADO = 2;
/** La liquidación redondea por separado la parte de la persona y la de la empresa. */
const TOLERANCIA_PESADO = 2;
const FORMA_PAGO_INDIRECTA = 2;

export function esConceptoTrabajoPesado(concepto: LiquidacionConcepto): boolean {
  return CODIGOS_LRE_PESADO.includes(concepto.codigoLre?.trim() ?? '');
}

/** El APV sin régimen tributario no tiene código del Libro: se reconoce por su nombre. */
export function esConceptoApv(concepto: LiquidacionConcepto): boolean {
  return (
    concepto.tipo !== 'haber' &&
    !CODIGOS_LRE_APV_COLECTIVO.includes(concepto.codigoLre?.trim() ?? '') &&
    !/colectivo/i.test(concepto.nombre) &&
    esLineaApv({
      codigo: concepto.codigo ?? '',
      descripcion: concepto.nombre,
      codigoLre: concepto.codigoLre,
    })
  );
}

export interface CamposPrevired {
  campos: Record<number, number>;
  advertencias: PreviredAdvertencia[];
}

export function resolverTrabajoPesadoPrevired(input: {
  nombre: string;
  conceptos: readonly LiquidacionConcepto[];
  baseImponible: number;
  ficha: Pick<PreviredTrabajadorEnriquecido, 'tipoTrabajoPesado' | 'cargo' | 'pensionado'>;
}): CamposPrevired {
  const { nombre, baseImponible, ficha } = input;
  const monto = sumar(input.conceptos.filter(esConceptoTrabajoPesado));
  const tasaFicha =
    ficha.tipoTrabajoPesado === 'PESADO'
      ? TASA_PESADO
      : ficha.tipoTrabajoPesado === 'MENOS_PESADO'
        ? TASA_MENOS_PESADO
        : null;

  if (monto === 0) {
    return {
      campos: {},
      advertencias:
        // Al pensionado no se le exige: SP, oficio 1.476 de 2016.
        tasaFicha != null && baseImponible > 0 && ficha.pensionado !== true
          ? [
              recalcular(
                `${nombre}: su puesto es de trabajo pesado y la liquidación no trae esa cotización.`,
              ),
            ]
          : [],
    };
  }
  // Una diferencia a la baja la bloquea el control de montos negativos.
  if (monto < 0) return { campos: { 39: monto }, advertencias: [] };

  const calza = (tasa: number) =>
    Math.abs(monto - cotizacionPesado(baseImponible, tasa)) <= TOLERANCIA_PESADO;
  const tasa =
    tasaFicha ?? [TASA_PESADO, TASA_MENOS_PESADO].find((candidata) => calza(candidata)) ?? null;
  if (baseImponible <= 0 || tasa == null || !calza(tasa)) {
    const problema = `${nombre}: el trabajo pesado (${formatearClp(monto)}) no calza con su renta imponible.`;
    return {
      campos: { 38: tasa ?? 0, 39: monto },
      advertencias: [
        baseImponible > 0
          ? recalcular(problema)
          : // Una rectificación que solo agrega el trabajo pesado no trae renta: Previred no la recibe así.
            {
              nivel: 'bloqueo',
              mensaje: `${problema} Corrija la planilla del mes en Previred.`,
            },
      ],
    };
  }
  return {
    campos: { 38: tasa, 39: cotizacionPesado(baseImponible, tasa) },
    advertencias: ficha.cargo?.trim()
      ? []
      : [
          {
            nivel: 'bloqueo',
            mensaje: `${nombre}: falta el nombre de su puesto de trabajo pesado. Complete el cargo en la ficha y vuelva a calcular la nómina.`,
            seccion: 'laboral',
          },
        ],
  };
}

export function resolverApvPrevired(input: {
  nombre: string;
  conceptos: readonly LiquidacionConcepto[];
  apv: PreviredApvFicha | null;
  regimenPrevired: string;
}): CamposPrevired {
  const { nombre, apv } = input;
  const lineas = input.conceptos.filter((c) => esConceptoApv(c) && c.monto !== 0);
  const monto = sumar(lineas);
  const institucion = Number(apv?.codigoInstitucion ?? 0) || 0;
  const formaPago = Number(apv?.codigoFormaPago ?? 0) || 0;
  const advertencias: PreviredAdvertencia[] = [];

  if (monto !== 0) {
    const faltan = [
      ...(institucion > 0 ? [] : ['la institución']),
      ...(formaPago > 0 ? [] : ['la forma de pago']),
    ];
    if (faltan.length) {
      advertencias.push({
        nivel: 'bloqueo',
        mensaje: `${nombre}: tiene APV (${formatearClp(monto)}) y falta ${faltan.join(' y ')}. Complételo en la ficha y vuelva a calcular la nómina.`,
        seccion: 'prevision',
      });
    } else if (formaPago === FORMA_PAGO_INDIRECTA && input.regimenPrevired === 'INP') {
      advertencias.push({
        nivel: 'bloqueo',
        mensaje: `${nombre}: está en el régimen antiguo y su APV debe pagarse en forma directa. Corríjalo en la ficha y vuelva a calcular la nómina.`,
        seccion: 'prevision',
      });
    }
    if (lineas.length > 1) {
      advertencias.push({
        nivel: 'revision',
        mensaje: `${nombre}: tiene ${lineas.length} descuentos de APV y el archivo los suma en la institución de su ficha. Si son de instituciones distintas, sepárelos en Previred.`,
      });
    }
  }

  // Lo paga la empresa y la nómina no lo calcula.
  const deposito = apv?.depositoConvenido ?? 0;
  if (deposito > 0) {
    advertencias.push({
      nivel: 'revision',
      mensaje: `${nombre}: su ficha tiene un depósito convenido (${formatearClp(deposito)}) y la nómina no lo calcula. Agréguelo en Previred si corresponde a este mes.`,
    });
  }

  return {
    campos: monto === 0 ? {} : { 40: institucion, 42: formaPago, 43: monto },
    advertencias,
  };
}

function cotizacionPesado(baseImponible: number, tasa: number): number {
  return Math.round((baseImponible * tasa) / 100);
}

function sumar(conceptos: readonly LiquidacionConcepto[]): number {
  return Math.round(conceptos.reduce((total, c) => total + Number(c.monto ?? 0), 0));
}

function recalcular(problema: string): PreviredAdvertencia {
  return {
    nivel: 'bloqueo',
    mensaje: `${problema} Vuelva a calcular la nómina.`,
    recalcular: true,
  };
}
