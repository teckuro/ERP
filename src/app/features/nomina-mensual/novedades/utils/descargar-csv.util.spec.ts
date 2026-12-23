import { armarCsv } from './descargar-csv.util';

describe('armarCsv', () => {
  it('parte con BOM y separa con punto y coma, como lo espera Excel en español', () => {
    expect(
      armarCsv([
        ['RUT', 'Días'],
        ['11.111.111-1', '2'],
      ]),
    ).toBe('\uFEFF"RUT";"Días"\r\n"11.111.111-1";"2"\r\n');
  });

  it('escapa las comillas', () => {
    expect(armarCsv([['Bono "meta"']])).toContain('"Bono ""meta"""');
  });

  it.each(['=1+1', '@SUMA(A1)', '+cmd', '-cmd', '\t=1'])('neutraliza la fórmula %s', (texto) => {
    expect(armarCsv([[texto]])).toContain(`"'${texto}"`);
  });

  it.each(['+$80.000', '-45300', '−$45.300'])('deja los montos con signo: %s', (monto) => {
    expect(armarCsv([[monto]])).toContain(`"${monto}"`);
  });
});
