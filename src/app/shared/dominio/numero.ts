/** «84.500» son miles y «1,5» decimales, como se escribe en Chile. */
export function leerNumero(texto: string): number | null {
  const limpio = texto.replace(/[$\s]/g, '');
  if (!limpio) return null;
  const sinMiles = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpio) ? limpio.replace(/\./g, '') : limpio;
  const valor = Number(sinMiles.replace(',', '.'));
  return Number.isFinite(valor) ? valor : null;
}

/** El mismo número, escrito para volver a editarlo en un campo de texto. */
export function numeroEditable(valor: number | null | undefined): string {
  return valor == null ? '' : String(valor).replace('.', ',');
}
