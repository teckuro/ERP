import type {
  LiquidacionConcepto,
  LiquidacionTrabajador,
} from '../models/liquidacion-oficial.model';
import { presentarLiquidaciones } from '../presenters/liquidaciones-vista.presenter';

/** Liquidación ficticia pendiente de autorizar. */
export function crearLiquidacion(
  cambios: Partial<LiquidacionTrabajador> = {},
): LiquidacionTrabajador {
  return {
    idLiquidacionTrabajador: 10,
    idPersona: 1,
    idContrato: 1,
    rut: '11.111.111-1',
    nombreTrabajador: 'Ana Prueba',
    cargo: null,
    centroCosto: null,
    fechaIngreso: null,
    diasTrabajados: 30,
    baseImponible: 1000,
    baseTributable: 800,
    totalHaberes: 1000,
    totalDescuentos: 200,
    totalAportesEmpleadorReferencia: 0,
    liquidoPagar: 800,
    estado: 'generada',
    estadoRevision: 'pendiente_autorizar',
    formaPago: null,
    fechaPago: null,
    observaciones: [],
    metadata: {},
    ...cambios,
  };
}

export function crearConcepto(cambios: Partial<LiquidacionConcepto> = {}): LiquidacionConcepto {
  return {
    idLiquidacionConcepto: 1,
    idLiquidacionTrabajador: 10,
    idConcepto: null,
    codigo: null,
    codigoLre: null,
    nombre: 'Sueldo base',
    tipo: 'haber',
    clasificacion: null,
    cantidad: null,
    base: null,
    tasa: null,
    monto: 1000,
    orden: 1,
    metadata: {},
    ...cambios,
  };
}

export const crearFilas = (...liquidaciones: Partial<LiquidacionTrabajador>[]) =>
  presentarLiquidaciones(liquidaciones.map(crearLiquidacion), new Map());
