/** Un RUT ya unido («25050001-7») con sus puntos. Otro texto queda igual. */
export function rutConPuntos(rut: string | null | undefined): string {
  const partes = /^([\d.]+)-([\dkK])$/.exec(rut?.trim() ?? '');
  return partes ? formatRut(partes[1].replaceAll('.', ''), partes[2].toUpperCase()) : (rut ?? '');
}

/** «76000000» y «0» como «76.000.000-0». */
export function formatRut(rut: string, dv: string): string {
  if (!rut || !dv) {
    return rut || 'Sin RUT';
  }

  const reversedDigits = rut.split('').reverse();
  const parts: string[] = [];

  for (let index = 0; index < reversedDigits.length; index += 3) {
    parts.push(
      reversedDigits
        .slice(index, index + 3)
        .reverse()
        .join(''),
    );
  }

  return `${parts.reverse().join('.')}-${dv}`;
}
