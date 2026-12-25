import { sumarMeses } from '../../vacaciones/rules/saldo-vacaciones.rules';

/** `aaaa-mm` de la UF que corresponde: la del mes anterior al del pago. */
export const periodoUf = (fechaPago: string): string => sumarMeses(fechaPago, -1).slice(0, 7);

/** Aviso cuando se calculó con una UF anterior porque la definitiva aún no existe. */
export function avisoUfProvisional(ufPeriodo: string | null, fechaPago: string): string {
  if (!ufPeriodo || ufPeriodo === periodoUf(fechaPago)) return '';
  const [anio, mes] = ufPeriodo.split('-');
  return `Se usa la UF de ${mes}-${anio} mientras se publica la definitiva.`;
}

const CON_BASE: readonly string[] = ['anios-servicio', 'aviso-previo', 'obra-faena'];

export const usaUf = (haberes: readonly { clave: string }[]): boolean =>
  haberes.some((linea) => CON_BASE.includes(linea.clave));
