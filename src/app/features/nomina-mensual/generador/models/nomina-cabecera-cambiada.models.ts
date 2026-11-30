import type { PayrollStepId } from '../../models/nomina-generador.models';

/** Payload emitido por pasos cuando la cabecera de nómina cambia en servidor. */
export type NominaCabeceraCambiadaEvent = {
  registrarPasoCompletado?: PayrollStepId;
  trazabilidad?:
    | { tipo: 'cierre'; motivo: string }
    | { tipo: 'reapertura'; motivo: string }
    | { tipo: 'aprobacion'; motivo: string }
    | { tipo: 'validacion'; motivo: string }
    | { tipo: 'liquidaciones'; motivo: string };
};
