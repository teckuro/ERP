/** Art. 32 del Código del Trabajo: la hora extra se paga con al menos 50 % de recargo. */
const RECARGO_HORA_EXTRA = 1.5;

/**
 * Monto de las horas extra según la Dirección del Trabajo: sueldo dividido por 30, por los 28 días
 * de cuatro semanas, dividido por las horas de esas cuatro semanas, con el recargo del 50 %.
 * Con 42 horas semanales el factor es 0,0083333. Sin redondear: el motor lleva a pesos el total.
 */
export function montoHorasExtra(sueldo: number, horasSemanales: number, horas: number): number {
  return ((sueldo / 30) * 28 * RECARGO_HORA_EXTRA * horas) / (horasSemanales * 4);
}

/** Horas informadas en una entrada del mes, o `null` si no viene en horas. */
export function horasInformadas(entrada: {
  cantidad: number | null;
  unidad: string | null;
}): number | null {
  const { cantidad } = entrada;
  const unidad = (entrada.unidad ?? '').trim().toLowerCase();
  if (unidad !== 'horas' && unidad !== 'hora') return null;
  return cantidad != null && Number.isFinite(cantidad) && cantidad > 0 ? cantidad : null;
}
