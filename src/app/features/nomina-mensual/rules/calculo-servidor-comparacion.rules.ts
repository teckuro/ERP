import type {
  LiquidacionCalculada,
  MotorCalculoPeriodoResultado,
} from '../models/proceso-mensual.model';

/**
 * CALC-SRV-01 (fase 1, modo comparar): el servidor recalcula la nómina con el
 * mismo motor y compara su resultado con el cálculo que guardó el navegador.
 * Funciones puras: sin Angular ni red.
 */

/** Campos que se comparan por trabajador. Son los que llegan a la liquidación. */
export const CAMPOS_COMPARADOS_TRABAJADOR = [
  'estado',
  'totalHaberes',
  'totalDescuentos',
  'liquidoAPago',
  'baseImponiblePrevisional',
  'baseTributable',
  'cotizacionAfp',
  'cotizacionSalud',
  'cotizacionAfc',
  'impuestoUnico',
  'cotizacionSis',
  'cotizacionSanna',
  'cotizacionLey16744',
  'cotizacionRentabilidadProtegida',
  'cotizacionExpectativaVida',
  'cotizacionCuentaIndividualEmpleador',
  'cotizacionTrabajoPesadoEmpleador',
] as const satisfies readonly (keyof LiquidacionCalculada)[];

export type CampoComparadoTrabajador = (typeof CAMPOS_COMPARADOS_TRABAJADOR)[number];

export interface DiferenciaCalculoTrabajador {
  idPersona: number;
  campo: CampoComparadoTrabajador | 'presencia';
  /** Valor del cálculo guardado (navegador). `null` si el trabajador no está. */
  guardado: number | string | null;
  /** Valor recalculado en el servidor. `null` si el trabajador no está. */
  servidor: number | string | null;
}

export interface ComparacionCalculoServidor {
  coincide: boolean;
  trabajadoresComparados: number;
  /** Trabajadores con al menos una diferencia (cuenta todos, aunque se acote la lista). */
  trabajadoresConDiferencia: number;
  diferencias: DiferenciaCalculoTrabajador[];
  totales: {
    guardado: { haberes: number; descuentos: number; liquido: number };
    servidor: { haberes: number; descuentos: number; liquido: number };
  };
}

/** Tolerancia en pesos: los montos se guardan redondeados a entero. */
const TOLERANCIA_PESOS = 1;

/** Tope de diferencias devueltas, para no inflar la respuesta ni los logs. */
export const MAX_DIFERENCIAS_REPORTADAS = 50;

export function compararCalculoServidor(
  guardado: MotorCalculoPeriodoResultado,
  servidor: MotorCalculoPeriodoResultado,
): ComparacionCalculoServidor {
  const diferencias: DiferenciaCalculoTrabajador[] = [];
  const guardadoPorPersona = new Map(guardado.liquidaciones.map((l) => [l.idPersona, l]));
  const servidorPorPersona = new Map(servidor.liquidaciones.map((l) => [l.idPersona, l]));
  const ids = [...new Set([...guardadoPorPersona.keys(), ...servidorPorPersona.keys()])].sort(
    (a, b) => a - b,
  );

  for (const idPersona of ids) {
    const g = guardadoPorPersona.get(idPersona);
    const s = servidorPorPersona.get(idPersona);
    if (!g || !s) {
      diferencias.push({
        idPersona,
        campo: 'presencia',
        guardado: g ? 'presente' : null,
        servidor: s ? 'presente' : null,
      });
      continue;
    }
    for (const campo of CAMPOS_COMPARADOS_TRABAJADOR) {
      // Los cálculos anteriores a la reforma no traen sus aportes: ausente es 0.
      const guardadoCampo = g[campo] ?? 0;
      const servidorCampo = s[campo] ?? 0;
      if (!valoresIguales(guardadoCampo, servidorCampo)) {
        diferencias.push({ idPersona, campo, guardado: guardadoCampo, servidor: servidorCampo });
      }
    }
  }

  return {
    coincide: diferencias.length === 0,
    trabajadoresComparados: ids.length,
    trabajadoresConDiferencia: new Set(diferencias.map((d) => d.idPersona)).size,
    diferencias: diferencias.slice(0, MAX_DIFERENCIAS_REPORTADAS),
    totales: {
      guardado: totalesDe(guardado),
      servidor: totalesDe(servidor),
    },
  };
}

function valoresIguales(a: number | string, b: number | string): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= TOLERANCIA_PESOS;
  }
  return a === b;
}

function totalesDe(resultado: MotorCalculoPeriodoResultado) {
  return {
    haberes: resultado.resumen.totalHaberes,
    descuentos: resultado.resumen.totalDescuentos,
    liquido: resultado.resumen.totalLiquidoPreliminar,
  };
}
