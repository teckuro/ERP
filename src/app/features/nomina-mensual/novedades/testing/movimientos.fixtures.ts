import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import type {
  ConceptoListado,
  HaberDescuentoAsignacionListado,
  HaberDescuentoAsignacionPrevalidacionMensualFila,
} from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type { NovedadMensual } from '../models/novedad-mensual.model';

/** Datos ficticios para los specs de Movimientos. */
export function empleadoFicticio(datos: Partial<EmpleadoListado> = {}): EmpleadoListado {
  return {
    id: 1,
    idContrato: 10,
    nombre: 'Ana Prueba Rojas',
    rut: '11.111.111-1',
    cargo: 'Analista',
    departamento: 'CC Norte',
    departamentoEmpresa: 'Bodega',
    fechaIngreso: '01-03-2024',
    sueldoBase: 1_000_000,
    monedaContrato: 'CLP',
    estado: 'activo',
    estadoFicha: 'VALIDO',
    aptoParaRemuneraciones: true,
    pasoAltaAvanzada: null,
    ...datos,
  } as EmpleadoListado;
}

export function conceptoFicticio(datos: Partial<ConceptoListado> = {}): ConceptoListado {
  return {
    idConcepto: 5,
    codigo: 'BONO',
    nombre: 'Bono de producción',
    tipo: 'HABER',
    naturaleza: 'IMPONIBLE',
    imponible: true,
    tributable: true,
    codigoLre: null,
    ...datos,
  };
}

export const CONCEPTO_DESCUENTO = conceptoFicticio({
  idConcepto: 6,
  codigo: 'PREST',
  nombre: 'Préstamo interno',
  tipo: 'DESCUENTO',
  naturaleza: null,
});

export function novedadFicticia(datos: Partial<NovedadMensual> = {}): NovedadMensual {
  return {
    idNovedad: 100,
    periodo: '2026-12',
    idPersona: 1,
    idContrato: null,
    idConcepto: 5,
    categoria: 'haber_variable',
    tipoMovimiento: 'haber',
    cantidad: null,
    unidad: null,
    monto: 80_000,
    moneda: 'CLP',
    origen: 'manual',
    fechaEvento: null,
    estado: 'aprobada',
    observacion: null,
    referenciaExterna: null,
    codigoMotivoAusencia: null,
    idLicencia: null,
    creadoPor: null,
    aprobadoPor: null,
    fechaAprobacion: null,
    fechaCreacion: '2026-12-01T12:00:00Z',
    fechaActualizacion: '2026-12-01T12:00:00Z',
    ...datos,
  };
}

export function asignacionFicticia(
  datos: Partial<HaberDescuentoAsignacionListado> = {},
): HaberDescuentoAsignacionListado {
  return {
    idAsignacion: 200,
    idPersona: 1,
    idConcepto: 6,
    idContrato: null,
    codigoConcepto: 'PREST',
    nombreConcepto: 'Préstamo interno',
    tipoConcepto: 'DESCUENTO',
    naturalezaConcepto: null,
    codigoLre: null,
    esSistemaConcepto: false,
    calculoAutomaticoConcepto: false,
    imponible: false,
    tributable: false,
    monto: 45_300,
    porcentaje: null,
    valorMoneda: null,
    tipoValor: 'FIJO',
    tipohaber: null,
    periodicidad: 'MENSUAL',
    vigenciaInicio: '2026-06-01',
    vigenciaFin: '2028-05-31',
    observacion: null,
    estado: true,
    ...datos,
  };
}

export function filaAsignacion(
  datos: Partial<HaberDescuentoAsignacionListado> = {},
  intersectaPeriodo = true,
): HaberDescuentoAsignacionPrevalidacionMensualFila {
  return { asignacion: asignacionFicticia(datos), estadoVigencia: 'ACTIVA', intersectaPeriodo };
}
