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
