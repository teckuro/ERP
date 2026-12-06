import type { DiferenciaCalculoTrabajador } from '../rules/calculo-servidor-comparacion.rules';

/** CALC-SRV-01: última verificación en el servidor del cálculo de una nómina. */
export interface VerificacionCalculoServidor {
  nominaPeriodoId: string;
  /** Snapshot comparado; la verificación vale solo si coincide con el cálculo vigente. */
  idCalculoPeriodo: number | null;
  coincide: boolean;
  trabajadoresComparados: number;
  trabajadoresConDiferencia: number;
  verificadoAt: string;
  /** Hasta MAX_DIFERENCIAS_REPORTADAS diferencias (id de persona y montos). */
  diferencias: DiferenciaCalculoTrabajador[];
}

/** Nombre y RUT del trabajador tal como quedaron en el snapshot comparado. */
export interface TrabajadorCalculoIdentidad {
  idPersona: number;
  rut: string;
  nombre: string;
}
