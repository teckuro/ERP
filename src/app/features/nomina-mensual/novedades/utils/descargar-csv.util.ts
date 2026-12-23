/** Con BOM y punto y coma, para que Excel en español muestre bien las tildes y las columnas. */
export function armarCsv(filas: readonly (readonly string[])[]): string {
  return `\uFEFF${filas.map((fila) => fila.map(celdaCsv).join(';')).join('\r\n')}\r\n`;
}

/** Un texto que parte como fórmula se ejecutaría al abrirlo en Excel: se antepone un apóstrofo. */
function celdaCsv(valor: string): string {
  const seguro = /^[=@\t\r]|^[+-](?![\d$])/.test(valor) ? `'${valor}` : valor;
  return `"${seguro.replace(/"/g, '""')}"`;
}

export function descargarCsv(nombre: string, filas: readonly (readonly string[])[]): void {
  const url = URL.createObjectURL(new Blob([armarCsv(filas)], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}
