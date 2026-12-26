import type { EmpleadoListado } from '../../empleados/models/empleado-listado.model';
import type { LicenciaMedica } from '../../licencias-medicas/models/licencia-medica.model';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import type { LiquidacionReporte } from '../models/reportes.model';

/** Datos ficticios para los specs de Reportes. */
export function liquidacionFicticia(datos: Partial<LiquidacionReporte> = {}): LiquidacionReporte {
  return {
    idLiquidacionPeriodo: 1,
    idLiquidacionTrabajador: 1,
    idPersona: 1,
    nombre: 'Ana Prueba Rojas',
    centroCosto: null,
    haberes: 1_000_000,
    descuentos: 200_000,
    liquido: 800_000,
    aportes: 50_000,
    ...datos,
  };
}

export function empleadoFicticio(datos: Partial<EmpleadoListado> = {}): EmpleadoListado {
  return {
    id: 1,
    idContrato: 10,
    // `departamento` es el nombre del centro de costo.
    departamento: 'CC Norte',
    departamentoEmpresa: 'Bodega',
    sueldoBase: 900_000,
    monedaContrato: 'CLP',
    ...datos,
  } as EmpleadoListado;
}

export function licenciaFicticia(datos: Partial<LicenciaMedica> = {}): LicenciaMedica {
  return {
    idLicencia: 1,
    idPersona: 1,
    tipo: 'comun',
    observacion: 'Observación reservada',
    fechaInicio: '2026-11-02',
    fechaTermino: '2026-11-06',
    estado: 'registrada',
    nombreTrabajador: 'Ana Prueba Rojas',
    ...datos,
  } as LicenciaMedica;
}

export function nominaFicticia(datos: Partial<NominaPeriodoResumen> = {}): NominaPeriodoResumen {
  return {
    id: 'n1',
    periodo: '2026-11',
    naturaleza: 'liquidacion_legal',
    estado: 'cerrada',
    createdAt: '2026-11-25T12:00:00Z',
    empresaNombre: 'Empresa Prueba',
    evidenciaCalculo: { idCalculoPeriodo: 1 },
    ...datos,
  } as NominaPeriodoResumen;
}
