/**
 * L4: ingreso mínimo mensual que corresponde a cada trabajador según su edad.
 *
 * La ley fija un monto general (18 a 65 años) y otro menor para menores de 18 y mayores de 65.
 * Se usa el menor solo si la persona estuvo todo el mes en ese tramo: en el mes en que cumple 18
 * rige el general y, para mayores de 65, desde el mes siguiente a cumplir 66, el mismo corte que
 * `fn_obtener_perfil_laboral_persona`. Sin fecha de nacimiento o sin parámetro, rige el general.
 */
import type { ParametroGeneral } from '../../parametros-generales/models/parametro-general.model';
import { aniosCumplidos } from './proceso-mensual-afc.rules';
import { diasEnMes } from './proceso-mensual-motor-entradas.rules';

export type CampoSueldoMinimo =
  | 'sueldoMinimo18a65'
  | 'sueldoMinimo'
  | 'sueldoMinimoMenor18Mayor65';

export interface SueldoMinimoTrabajador {
  valor: number;
  campo: CampoSueldoMinimo;
}

export function resolverSueldoMinimoTrabajador(
  parametros: ParametroGeneral | null,
  periodo: string,
  fechaNacimiento: string | null | undefined,
): SueldoMinimoTrabajador | null {
  if (!parametros) return null;
  const reducido = parametros.sueldoMinimoMenor18Mayor65;
  if (reducido != null && reducido > 0 && tramoReducidoTodoElMes(periodo, fechaNacimiento)) {
    return { valor: reducido, campo: 'sueldoMinimoMenor18Mayor65' };
  }
  if (parametros.sueldoMinimo18a65 != null) {
    return { valor: parametros.sueldoMinimo18a65, campo: 'sueldoMinimo18a65' };
  }
  return parametros.sueldoMinimo == null
    ? null
    : { valor: parametros.sueldoMinimo, campo: 'sueldoMinimo' };
}

function tramoReducidoTodoElMes(periodo: string, fechaNacimiento?: string | null): boolean {
  const dias = diasEnMes(periodo);
  if (dias === 0 || !/^\d{4}-\d{2}-\d{2}/.test(fechaNacimiento ?? '')) return false;
  const menorTodoElMes = aniosCumplidos(fechaNacimiento!, `${periodo}-${dias}`) < 18;
  const mayorTodoElMes = aniosCumplidos(fechaNacimiento!, `${periodo}-01`) > 65;
  return menorTodoElMes || mayorTodoElMes;
}
