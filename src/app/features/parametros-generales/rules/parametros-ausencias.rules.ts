import type { MetodoDescuentoAusencias } from '../../nomina-mensual/rules/proceso-mensual-motor-entradas.rules';

/** `descuentosBasePorDia` de la configuración: true es días del mes, false es base 30. */
export function metodoAusenciasDesdeBasePorDia(basePorDia: boolean): MetodoDescuentoAusencias {
  return basePorDia ? 'DIAS_MES' : 'BASE_30';
}

export function etiquetaMetodoAusencias(metodo: MetodoDescuentoAusencias): string {
  return metodo === 'DIAS_MES' ? 'En base a los días del mes' : 'En base a 30 días';
}

/**
 * La Dirección del Trabajo acepta los dos métodos si se aplican de forma constante. Se pide
 * confirmar solo cuando esta edición deja el período con un método distinto al del mes anterior.
 * - `nuevo`: lo elegido en el formulario.
 * - `guardadoPeriodo`: lo que el período ya tenía guardado (null si aún no tiene configuración).
 * - `anterior`: el método del mes anterior (o el de la ficha de la empresa); null si no hay con qué comparar.
 */
export function debeConfirmarCambioMetodoAusencias(input: {
  nuevo: boolean;
  guardadoPeriodo: boolean | null;
  anterior: boolean | null;
}): boolean {
  if (input.anterior === null || input.nuevo === input.anterior) {
    return false;
  }
  // Si el período ya estaba con este método, no se vuelve a preguntar en cada guardado.
  return input.guardadoPeriodo !== input.nuevo;
}
