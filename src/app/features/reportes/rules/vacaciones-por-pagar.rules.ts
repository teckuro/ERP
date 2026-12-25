import { esDiaHabil, sumarDias } from '../../../shared/dominio/feriados';

/**
 * Feriado compensatorio, art. 73 del Código del Trabajo, según la doctrina de la Dirección del
 * Trabajo: el saldo hábil se cuenta desde el día siguiente, sumando los sábados, domingos y
 * feriados que quedan entremedio; la fracción de día se agrega al final.
 */
export function diasCorridosPorPagar(
  saldoHabil: number,
  hoy: string,
  feriadosEmpresa: ReadonlySet<string> = new Set(),
): number {
  if (saldoHabil <= 0) return 0;
  let porContar = Math.floor(saldoHabil);
  const fraccion = saldoHabil - porContar;
  let corridos = 0;
  for (let fecha = sumarDias(hoy, 1); porContar > 0; fecha = sumarDias(fecha, 1)) {
    corridos++;
    if (esDiaHabil(fecha) && !feriadosEmpresa.has(fecha)) porContar--;
  }
  return Math.round((corridos + fraccion) * 100) / 100;
}

/** Valor del día: sueldo base mensual dividido por 30. */
export function valorFeriado(sueldoBase: number, diasCorridos: number): number {
  return Math.round((sueldoBase * diasCorridos) / 30);
}
