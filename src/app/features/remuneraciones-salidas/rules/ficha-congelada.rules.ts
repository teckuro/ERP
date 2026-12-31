/**
 * Datos de la ficha para declarar un mes (M22). La nómina guarda una copia de la ficha con la que
 * calculó; Previred y el Libro informan esa copia, no la ficha de hoy: si la persona cambió de AFP
 * después del cierre, el mes ya pagado se declara con la AFP que se cotizó.
 */

import type { CargasFicha } from './cargas-familiares.rules';

/** Columnas de `vw_persona_factores` que usan Previred y el Libro. */
export interface FilaFichaDeclaracion {
  id_persona: number | null;
  id_contrato: number | null;
}

/** Trabajo pesado, APV y paso a indefinido: no están en `vw_persona_factores`. */
export interface CotizacionesExtraFicha {
  cargo: string | null;
  /** PESADO o MENOS_PESADO. */
  tipoTrabajoPesado: string | null;
  indefinidoDesde?: string | null;
  apv: ApvFicha | null;
}

export interface ApvFicha {
  id_institucion_apv: number | null;
  id_forma_pago_apv: number | null;
  deposito_convenido_apvi: number | null;
}

/** Tramo y tipos de carga: los de la nómina calculada. */
export interface FichaCongelada extends CargasFicha {
  idPersona: number;
  idContrato: number | null;
  /** Fila de `vw_persona_factores` al calcular la nómina. */
  resumen: Readonly<Record<string, unknown>>;
  /** Códigos de las condiciones activas (pensionado, etc.). */
  condiciones: ReadonlySet<string>;
  /** Contrato y APV con que se calculó: Previred informa el puesto y la institución. */
  cotizacionesExtra?: CotizacionesExtraFicha;
}

/** Identifican a la persona y no cambian el cálculo: vale lo corregido hoy en la ficha. */
const IDENTIDAD = new Set([
  'rut',
  'dv',
  'nombres',
  'apellido_paterno',
  'apellido_materno',
  'sexo',
  'id_pais',
  'pais',
]);

/** Si la copia los trae vacíos, se completan con la ficha del mismo contrato. */
const COMPLETABLES = new Set(['fecha_nacimiento', 'tipo_jornada_nombre', 'fretiro']);

/**
 * Una fila por persona y contrato. Con copia congelada manda la copia; quien no la tiene (nóminas
 * anteriores a guardarla) sigue saliendo de la ficha viva.
 */
export function aplicarFichasCongeladas<T extends FilaFichaDeclaracion>(
  vivas: readonly T[],
  congeladas: ReadonlyMap<number, FichaCongelada>,
  columnas: readonly (keyof T & string)[],
): T[] {
  const sinCopia = vivas.filter((f) => f.id_persona == null || !congeladas.has(f.id_persona));
  const conCopia = [...congeladas.values()].map((copia) => {
    const delaPersona = vivas.filter((f) => f.id_persona === copia.idPersona);
    const mismoContrato = delaPersona.find((f) => f.id_contrato === copia.idContrato);
    const identidad = mismoContrato ?? delaPersona[0];
    const fila: Record<string, unknown> = {};
    for (const columna of columnas) {
      const guardado = copia.resumen[columna] ?? null;
      if (IDENTIDAD.has(columna)) fila[columna] = identidad?.[columna] ?? guardado;
      else if (COMPLETABLES.has(columna))
        fila[columna] = guardado ?? mismoContrato?.[columna] ?? null;
      else fila[columna] = guardado;
    }
    return { ...fila, id_persona: copia.idPersona, id_contrato: copia.idContrato } as T;
  });
  return [...conCopia, ...sinCopia];
}
