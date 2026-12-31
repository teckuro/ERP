import type {
  ConceptoDj,
  DeclaracionDj,
  FiniquitoDj,
  JornadaDj,
  LiquidacionDj,
} from '../models/dj1887.model';
import { datosAnioDj } from '../rules/dj1887-anio.rules';
import { calcularDj1887 } from '../rules/dj1887-calculo.rules';

/** Datos inventados: RUT de prueba con dígito válido. */
export const RUT_ANA = '11.111.111-1';
export const RUT_LUIS = '9.123.456-4';

const haber = (codigoLre: string, monto: number, tributable = true): ConceptoDj => ({
  tipo: 'haber',
  codigoLre,
  tributable,
  monto,
});
export const descuento = (codigoLre: string, monto: number): ConceptoDj => ({
  tipo: 'descuento',
  codigoLre,
  tributable: false,
  monto,
});

/** El cierre de la nómina guarda el impuesto único con su propio tipo, no como descuento. */
export const impuesto = (monto: number): ConceptoDj => ({
  tipo: 'impuesto',
  codigoLre: '3161',
  tributable: false,
  monto,
});

/** Sueldo de 1.500.000 más 50.000 de colación, con 250.000 de cotizaciones y 20.000 de impuesto. */
export function crearLiquidacion(cambios: Partial<LiquidacionDj> = {}): LiquidacionDj {
  return {
    periodo: '2026-01',
    idPersona: 1,
    nombre: 'Ana Prueba Rojas',
    rut: RUT_ANA,
    baseTributable: 1_250_000,
    baseImponible: 1_500_000,
    totalHaberes: 1_550_000,
    esRectificacion: false,
    pagada: true,
    fechaPago: '2026-12-30',
    conceptos: [
      haber('2101', 1_500_000),
      haber('2301', 50_000, false),
      descuento('3141', 150_000),
      descuento('3143', 90_000),
      descuento('3151', 10_000),
      impuesto(20_000),
      { tipo: 'cotizacion', codigoLre: '4151', tributable: false, monto: 36_000 },
    ],
    ...cambios,
  };
}

export function crearFiniquito(cambios: Partial<FiniquitoDj> = {}): FiniquitoDj {
  return {
    idPersona: 1,
    nombre: 'Ana Prueba Rojas',
    rut: RUT_ANA,
    termino: '2026-03-15',
    pagado: true,
    lineas: [
      { clave: 'vacaciones', monto: 300_000 },
      { clave: 'anios-servicio', monto: 1_000_000 },
      { clave: 'liquido-mes', monto: 700_000 },
    ],
    descuentos: [
      { clave: 'aporte-cesantia', monto: 100_000 },
      { clave: 'prestamos-anticipos', monto: 40_000 },
    ],
    ...cambios,
  };
}

export function calcular(
  liquidaciones: readonly LiquidacionDj[],
  finiquitos: readonly FiniquitoDj[] = [],
  jornadas: ReadonlyMap<number, readonly (JornadaDj | null)[]> = new Map([
    [1, ['C']],
    [2, ['P']],
  ]),
) {
  return calcularDj1887({ anio: datosAnioDj(2026)!, liquidaciones, finiquitos, jornadas });
}

export function crearDeclaracion(
  liquidaciones: readonly LiquidacionDj[] = [crearLiquidacion()],
): DeclaracionDj {
  return {
    anio: 2026,
    ...calcular(liquidaciones),
    pendientes: { sinNomina: [], sinLiquidar: [], extraordinarios: [] },
  };
}
