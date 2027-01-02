/** Observaciones del motor sobre un trabajador, dichas para RRHH y puestas junto a su línea. */

import type { MotorCalculoIssue } from '../../models/proceso-mensual.model';
import type { BloqueDesglose, LineaBloqueDesglose } from './paso-calculo-fila.presenter';

type Observacion = Pick<MotorCalculoIssue, 'codigo' | 'mensaje' | 'severidad'>;

const TEXTOS: Readonly<Record<string, string>> = {
  AUSENCIA_SIN_DIAS:
    'Tiene una ausencia sin días y no se descontó. Elimínela y agréguela de nuevo con sus fechas.',
  ENTRADA_SIN_MONTO: 'Un movimiento del mes no tiene monto y no se calculó.',
  ENTRADA_NO_SOPORTADA: 'Tiene un movimiento que el sistema aún no calcula. No cambia los montos.',
  TOPE_IMPONIBLE_NO_DISPONIBLE: 'Falta el tope imponible del mes en Parámetros.',
  TOPE_IMPONIBLE_APLICADO:
    'Sus haberes superan el tope imponible del mes. AFP y salud se calculan solo hasta ese tope.',
  SANNA_NO_DEFINIDO: 'Falta la tasa de la Ley SANNA. No afecta el líquido.',
  LEY_16744_INCOMPLETA: 'Falta la tasa de la mutual. No afecta el líquido.',
  GRATIFICACION_SIN_CONFIGURACION: 'No se calculó la gratificación porque falta configurarla.',
  GRATIFICACION_DESACTIVADA_EMPRESA:
    'La empresa no paga gratificación mensual según los Parámetros de este mes.',
  GRATIFICACION_TOPE_APLICADO:
    'El 25 % de sus haberes supera el tope mensual, así que se pagó el tope. Se calcula con el sueldo mínimo del mes.',
  ANTICIPO_DESCONTADO: 'Se descontó del líquido el anticipo de este mes.',
  ASIGNACION_FAMILIAR_SIN_TRAMO:
    'Tiene cargas familiares sin tramo. No se calculó la asignación familiar.',
  IMM_PROPORCIONAL_APLICADO:
    'Tiene jornada parcial: su sueldo se compara con el mínimo proporcional a sus horas.',
  IMPUESTO_CALCULADO: 'Se calculó con la tabla de impuesto único de este mes.',
  IMPUESTO_TABLA_NO_DISPONIBLE:
    'Falta la tabla del impuesto único del mes. No se descontó impuesto.',
  IMPUESTO_TRAMO_NO_ENCONTRADO:
    'No se encontró su tramo de impuesto único. No se descontó impuesto.',
};

/** Comienzo del código de la observación y la línea del desglose que explica. */
const LINEA_POR_CODIGO: readonly (readonly [string, string])[] = [
  ['GRATIFICACION_', 'GRATIFICACION_ART_50'],
  ['IMPUESTO_', 'IMPUESTO_UNICO'],
  ['ZONA_EXTREMA_', 'IMPUESTO_UNICO'],
  ['TECNICO_EXTRANJERO_IMPUESTO', 'IMPUESTO_UNICO'],
  ['COTIZACION_EXTERIOR_', 'IMPUESTO_UNICO'],
  ['SUELDO_', 'SUELDO_BASE'],
  ['IMM_', 'SUELDO_BASE'],
  ['SEMANA_CORRIDA_', 'SEMANA_CORRIDA'],
  ['ASIGNACION_FAMILIAR_', 'ASIGNACION_FAMILIAR'],
  ['ANTICIPO_', 'ANTICIPO'],
  ['APV_', 'APV'],
  ['TOPE_IMPONIBLE_', 'Imponible para AFP y salud'],
  ['SANNA_', 'Ley SANNA'],
  ['LEY_16744_', 'Mutual'],
  ['TOPE_DESCUENTOS_', 'Total descuentos'],
  ['LIQUIDO_', 'Líquido a pago'],
];

/** `aviso`: hay algo que revisar. `info`: solo explica cómo se llegó al monto. */
export interface AvisoDesglose {
  tono: 'aviso' | 'info';
  textos: string[];
}

export interface ObservacionesDesglose {
  /** Impiden pagar: van siempre a la vista. */
  bloqueos: string[];
  porLinea: ReadonlyMap<LineaBloqueDesglose, AvisoDesglose>;
  /** Las que no explican una línea, o cuya línea no está en el desglose. */
  generales: AvisoDesglose | null;
}

export function ubicarObservacionesCalculo(
  issues: readonly Observacion[],
  bloques: readonly BloqueDesglose[],
): ObservacionesDesglose {
  const lineas = bloques.flatMap((bloque) => bloque.lineas);
  const porLinea = new Map<LineaBloqueDesglose, Observacion[]>();
  const generales: Observacion[] = [];
  for (const issue of issues) {
    if (issue.severidad === 'BLOQUEO') continue;
    const id = LINEA_POR_CODIGO.find(([inicio]) => issue.codigo.startsWith(inicio))?.[1];
    // Un código puede repetirse (dos anticipos): la explicación va una vez, en la primera línea.
    const linea = lineas.find((candidata) => candidata.id === id);
    if (linea) porLinea.set(linea, [...(porLinea.get(linea) ?? []), issue]);
    else generales.push(issue);
  }
  return {
    bloqueos: textosUnicos(issues.filter((issue) => issue.severidad === 'BLOQUEO')),
    porLinea: new Map([...porLinea].map(([linea, propias]) => [linea, aviso(propias)])),
    generales: generales.length ? aviso(generales) : null,
  };
}

/** Con solo explicaciones no hay nada que completar en la ficha. */
export function hayAlgoQueRevisar(issues: readonly Pick<Observacion, 'severidad'>[]): boolean {
  return issues.some((issue) => issue.severidad !== 'INFO');
}

function aviso(issues: readonly Observacion[]): AvisoDesglose {
  return { tono: hayAlgoQueRevisar(issues) ? 'aviso' : 'info', textos: textosUnicos(issues) };
}

function textosUnicos(issues: readonly Observacion[]): string[] {
  return [...new Set(issues.map((issue) => TEXTOS[issue.codigo] ?? issue.mensaje))];
}
