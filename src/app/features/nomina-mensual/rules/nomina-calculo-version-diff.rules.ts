import { VERSION_MOTOR_PARAMETROS_BASE } from './nomina-parametros-base-snapshot.rules';

/**
 * F09: resumen comparable entre versiones de cálculo de una misma nómina.
 */
export interface ResumenCalculoVersionComparable {
  idCalculoPeriodo: number;
  versionCalculo: number;
  totalTrabajadores: number;
  totalHaberes: number;
  totalDescuentos: number;
  totalLiquido: number;
}

export interface DiffCampoCalculoVersion {
  campo: keyof Omit<ResumenCalculoVersionComparable, 'idCalculoPeriodo' | 'versionCalculo'>;
  anterior: number;
  actual: number;
  delta: number;
}

export interface DiffCalculoVersionResultado {
  versionAnterior: number;
  versionActual: number;
  campos: DiffCampoCalculoVersion[];
  hayCambios: boolean;
}

const CAMPOS_DIFF: Array<keyof Omit<ResumenCalculoVersionComparable, 'idCalculoPeriodo' | 'versionCalculo'>> = [
  'totalTrabajadores',
  'totalHaberes',
  'totalDescuentos',
  'totalLiquido',
];

export function compararResumenesCalculoVersion(
  anterior: ResumenCalculoVersionComparable,
  actual: ResumenCalculoVersionComparable,
): DiffCalculoVersionResultado {
  const campos: DiffCampoCalculoVersion[] = [];
  for (const campo of CAMPOS_DIFF) {
    const valorAnterior = Number(anterior[campo] ?? 0);
    const valorActual = Number(actual[campo] ?? 0);
    if (valorAnterior !== valorActual) {
      campos.push({
        campo,
        anterior: valorAnterior,
        actual: valorActual,
        delta: valorActual - valorAnterior,
      });
    }
  }
  return {
    versionAnterior: anterior.versionCalculo,
    versionActual: actual.versionCalculo,
    campos,
    hayCambios: campos.length > 0,
  };
}

export function ordenarResumenesPorVersion(
  resumenes: readonly ResumenCalculoVersionComparable[],
): ResumenCalculoVersionComparable[] {
  return [...resumenes].sort((a, b) => a.versionCalculo - b.versionCalculo);
}

/** Los parámetros guardados de la nómina (F06) comparten tabla con los cálculos. */
export function esSnapshotCalculoNomina(versionMotor: string): boolean {
  return versionMotor !== VERSION_MOTOR_PARAMETROS_BASE;
}
