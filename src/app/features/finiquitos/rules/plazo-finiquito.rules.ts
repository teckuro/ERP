import { feriadosDe, sumarDias } from '../../../shared/dominio/feriados';
import { esFechaValida } from '../../vacaciones/rules/dias-vacaciones.rules';

const DIAS_HABILES_PARA_PAGAR = 10;

/**
 * Art. 177 del Código del Trabajo: último día para pagar y poner el finiquito a disposición, el
 * décimo día hábil desde el día siguiente al término. Para este plazo el sábado es hábil
 * (dictámenes DT 3866/42 de 2013 y 4185/63 de 2014). Fechas `aaaa-mm-dd`.
 */
export function plazoPago(termino: string): string | null {
  if (!esFechaValida(termino)) return null;
  let fecha = termino;
  for (let quedan = DIAS_HABILES_PARA_PAGAR; quedan > 0;) {
    fecha = sumarDias(fecha, 1);
    const domingo = new Date(`${fecha}T00:00:00Z`).getUTCDay() === 0;
    if (!domingo && !feriadosDe(Number(fecha.slice(0, 4))).has(fecha)) quedan--;
  }
  return fecha;
}
