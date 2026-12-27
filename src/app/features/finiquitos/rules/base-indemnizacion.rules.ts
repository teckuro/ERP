import { sumarDias } from '../../../shared/dominio/feriados';
import { esFechaValida } from '../../vacaciones/rules/dias-vacaciones.rules';

export type ClaseConceptoBase =
  | 'sueldo'
  | 'gratificacion'
  | 'colacion'
  | 'movilizacion'
  | 'variable'
  | 'otro_fijo'
  | 'horas_extra'
  | 'asignacion_familiar'
  | 'esporadico';

export interface MesBase {
  /** `aaaa-mm` */
  periodo: string;
  /** Mes trabajado entero: sin licencia médica ni ingreso a mitad de mes. */
  completo: boolean;
  conceptos: readonly { clase: ClaseConceptoBase; monto: number }[];
}

export interface EntradaBase {
  meses: readonly MesBase[];
  variable: boolean;
  /** `aaaa-mm-dd` */
  termino: string;
}

export interface BaseIndemnizacion {
  base: number | null;
  /** Meses usados, del más reciente al más antiguo. */
  periodos: string[];
  /** La Corte Suprema las incluye si son habituales: no se suman, solo se avisa. */
  horasExtraHabituales: boolean;
}

/** Consultas DT 60596 y 60589 y ORD. 2461/40 de 2011. */
const EXCLUIDAS: ReadonlySet<ClaseConceptoBase> = new Set<ClaseConceptoBase>([
  'horas_extra',
  'asignacion_familiar',
  'esporadico',
]);

const sumar = (mes: MesBase, entra: (clase: ClaseConceptoBase) => boolean): number =>
  mes.conceptos
    .filter((concepto) => !EXCLUIDAS.has(concepto.clase) && entra(concepto.clase))
    .reduce((total, concepto) => total + concepto.monto, 0);

function montoBase(completos: readonly MesBase[], variable: boolean): number {
  const ultimo = completos[0];
  if (!variable) return sumar(ultimo, () => true);
  const tres = completos.slice(0, 3);
  const promedio =
    tres.reduce((total, mes) => total + sumar(mes, (clase) => clase === 'variable'), 0) /
    tres.length;
  return sumar(ultimo, (clase) => clase !== 'variable') + promedio;
}

/**
 * Art. 172 del Código del Trabajo: última remuneración mensual; la parte variable se promedia en
 * los últimos tres meses. Solo cuentan meses completos, incluido el del término si este cae en su
 * último día.
 */
export function baseIndemnizacion({ meses, variable, termino }: EntradaBase): BaseIndemnizacion {
  const mesTermino = termino.slice(0, 7);
  const cierraMes = esFechaValida(termino) && sumarDias(termino, 1).slice(0, 7) !== mesTermino;
  const completos = meses
    .filter(
      (mes) =>
        mes.completo && (mes.periodo < mesTermino || (cierraMes && mes.periodo === mesTermino)),
    )
    .sort((a, b) => b.periodo.localeCompare(a.periodo));
  const ultimosTres = completos.slice(0, 3);
  const usados = variable ? ultimosTres : completos.slice(0, 1);

  return {
    base: completos.length ? Math.round(montoBase(completos, variable)) : null,
    periodos: usados.map((mes) => mes.periodo),
    horasExtraHabituales:
      ultimosTres.length === 3 &&
      ultimosTres.every((mes) =>
        mes.conceptos.some((c) => c.clase === 'horas_extra' && c.monto > 0),
      ),
  };
}
