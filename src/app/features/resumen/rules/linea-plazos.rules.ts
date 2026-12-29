import { columnaDe, DIAS_REGLA } from '../../../shared/components/ui/regla-dias/regla-dias.rules';
import type { PlazoMensual } from '../../vencimientos/rules/plazos-regla.rules';
import { textoPlazo } from '../../vencimientos/presenters/vencimientos-vista.presenter';

/** Días que ocupa el bloque principal: bajo él, los hitos van en el nivel de abajo. */
const DIAS_PRINCIPAL = 20;
/** Un hito a menos días que esto del siguiente cambia de nivel para no taparlo. */
const DIAS_ENTRE_HITOS = 14;
/** Desde aquí el texto va a la izquierda de su línea, o se saldría de la pantalla. */
const COLUMNA_AL_REVES = DIAS_REGLA - 7;

export interface HitoLinea {
  plazo: PlazoMensual;
  /** Columna de la regla, desde 1. */
  columna: number;
  nivel: 'alto' | 'bajo';
  alReves: boolean;
  cuando: string;
  dia: string;
  mes: string;
}

export const mesDe = (fecha: string): string =>
  new Intl.DateTimeFormat('es-CL', { month: 'long', timeZone: 'UTC' }).format(new Date(fecha));

/**
 * Los plazos que siguen al principal, cada uno sobre su día. Se ubican de derecha a izquierda: el
 * último va alto y al revés, y el que tiene cerca baja para que ninguna línea cruce un texto.
 */
export function ubicarHitos(
  plazos: readonly PlazoMensual[],
  hoy: string,
  columnaPrincipal: number,
): HitoLinea[] {
  return plazos.reduceRight<HitoLinea[]>((hitos, plazo) => {
    const dia = columnaDe(hoy, plazo.fecha);
    if (dia === null) return hitos;
    const columna = dia + 1;
    const alReves = columna > COLUMNA_AL_REVES;
    const siguiente = hitos[0];
    const topa = siguiente?.nivel === 'alto' && siguiente.columna - columna < DIAS_ENTRE_HITOS;
    const bajoPrincipal = !alReves && columna - columnaPrincipal < DIAS_PRINCIPAL;
    const hito: HitoLinea = {
      plazo,
      columna,
      nivel: bajoPrincipal || topa ? 'bajo' : 'alto',
      alReves,
      cuando: textoPlazo(plazo.dias),
      dia: String(Number(plazo.fecha.slice(8))),
      mes: mesDe(plazo.fecha),
    };
    return [hito, ...hitos];
  }, []);
}
