import type {
  EmpleadoFichaDiagnostico,
  EmpleadoFichaValidacionFormTab,
} from './empleado-diagnostico.rules';

export type { EmpleadoFichaDiagnostico, EmpleadoFichaValidacionSnapshot } from './empleado-diagnostico.rules';
export { evaluarDiagnosticoFichaEmpleado, snapshotValidacionDesdePayload } from './empleado-diagnostico.rules';

export type AltaValidationStepId = EmpleadoFichaValidacionFormTab;

export interface ReglaValidacionAltaEvaluada {
  id: string;
  stepId: AltaValidationStepId;
  wizardStep: number;
  sectionTitle: string;
  label: string;
  detail: string;
  actionLabel?: string;
  severity: 'error' | 'warning' | 'info';
  blocking: boolean;
  complete: boolean;
  visible: boolean;
  sourcePath: string;
  category?: string;
}

export function mapDiagnosticoItemsToEvaluatedRules(
  diagnostico: EmpleadoFichaDiagnostico,
): ReglaValidacionAltaEvaluada[] {
  return diagnostico.items.map((item) => ({
    id: item.id,
    stepId: item.formTab,
    wizardStep: item.wizardStep,
    sectionTitle: item.category ?? item.seccion,
    label: item.label,
    detail: item.detalle,
    actionLabel: item.accion,
    severity: item.severity,
    blocking: item.blocking,
    complete: item.complete,
    visible: item.visible,
    sourcePath: item.controlPath,
    category: item.category,
  }));
}
