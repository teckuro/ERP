const NOMINA_ABIERTA = /^\/remuneraciones\/nominas\/[^/]+/;

/** La franja del mes acompaña solo a una nómina abierta; las demás pantallas no la llevan. */
export function llevaFranjaMes(url: string): boolean {
  return NOMINA_ABIERTA.test(url.split(/[?#]/)[0]);
}
