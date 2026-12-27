import type {
  DiffCalculoVersionResultado,
  DiffCampoCalculoVersion,
} from '../../rules/nomina-calculo-version-diff.rules';

export interface CampoDiffRecalculoView {
  id: string;
  label: string;
  anterior: string;
  actual: string;
  delta: string;
  deltaPositivo: boolean;
}

export interface DiffRecalculoView {
  id: string;
  titulo: string;
  campos: CampoDiffRecalculoView[];
}

const ETIQUETAS_CAMPO: Record<DiffCampoCalculoVersion['campo'], string> = {
  totalTrabajadores: 'Trabajadores',
  totalHaberes: 'Haberes',
  totalDescuentos: 'Descuentos',
  totalLiquido: 'Líquido',
};

function formatearValor(campo: DiffCampoCalculoVersion['campo'], valor: number): string {
  if (campo === 'totalTrabajadores') return String(valor);
  return `$${Math.round(valor).toLocaleString('es-CL')}`;
}

function formatearDelta(campo: DiffCampoCalculoVersion['campo'], delta: number): string {
  if (campo === 'totalTrabajadores') {
    const prefijo = delta > 0 ? '+' : '';
    return `${prefijo}${delta}`;
  }
  const prefijo = delta > 0 ? '+' : delta < 0 ? '−' : '';
  return `${prefijo}$${Math.abs(Math.round(delta)).toLocaleString('es-CL')}`;
}

export function presentarDiffRecalculo(diff: DiffCalculoVersionResultado): DiffRecalculoView | null {
  if (!diff.hayCambios) return null;
  return {
    id: `${diff.versionAnterior}-${diff.versionActual}`,
    // Sin números de versión: la secuencia de snapshots no coincide con la «Versión vigente»
    // de la nómina (version_calculo), y mostrar ambas confundía.
    titulo: 'Cambios respecto del cálculo anterior',
    campos: diff.campos.map((campo) => ({
      id: campo.campo,
      label: ETIQUETAS_CAMPO[campo.campo],
      anterior: formatearValor(campo.campo, campo.anterior),
      actual: formatearValor(campo.campo, campo.actual),
      delta: formatearDelta(campo.campo, campo.delta),
      deltaPositivo: campo.delta > 0,
    })),
  };
}
