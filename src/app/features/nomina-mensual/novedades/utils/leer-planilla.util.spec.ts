import { describe, expect, it } from 'vitest';

import { leerCsv, leerPlanilla } from './leer-planilla.util';

async function comprimir(texto: string): Promise<Uint8Array> {
  const flujo = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(control) {
      control.enqueue(new TextEncoder().encode(texto) as Uint8Array<ArrayBuffer>);
      control.close();
    },
  }).pipeThrough(new CompressionStream('deflate-raw'));
  const partes: number[] = [];
  const lector = flujo.getReader();
  for (let parte = await lector.read(); !parte.done; parte = await lector.read()) {
    partes.push(...parte.value);
  }
  return Uint8Array.from(partes);
}

/** Zip mínimo: cabeceras locales, directorio central y cierre. */
async function xlsx(archivos: Record<string, string>): Promise<File> {
  const cuerpo: number[] = [];
  const directorio: number[] = [];
  const n = (valor: number, bytes: number) =>
    Array.from({ length: bytes }, (_, i) => (valor >>> (8 * i)) & 255);
  for (const [nombre, texto] of Object.entries(archivos)) {
    const datos = await comprimir(texto);
    const letras = [...new TextEncoder().encode(nombre)];
    const posicion = cuerpo.length;
    const comun = [
      ...n(20, 2),
      ...n(0, 2),
      ...n(8, 2),
      ...n(0, 4),
      ...n(0, 4),
      ...n(datos.length, 4),
      ...n(texto.length, 4),
      ...n(letras.length, 2),
      ...n(0, 2),
    ];
    cuerpo.push(...n(0x04034b50, 4), ...comun, ...letras, ...datos);
    directorio.push(
      ...n(0x02014b50, 4),
      ...n(20, 2),
      ...comun,
      ...n(0, 10),
      ...n(posicion, 4),
      ...letras,
    );
  }
  const cantidad = Object.keys(archivos).length;
  const fin = [
    ...n(0x06054b50, 4),
    ...n(0, 4),
    ...n(cantidad, 2),
    ...n(cantidad, 2),
    ...n(directorio.length, 4),
    ...n(cuerpo.length, 4),
    ...n(0, 2),
  ];
  return new File([Uint8Array.from([...cuerpo, ...directorio, ...fin])], 'Movimientos.XLSX');
}

const LIBRO = {
  'xl/workbook.xml':
    '<workbook xmlns="m" xmlns:r="r"><sheets><sheet name="Datos" sheetId="4" r:id="rId7"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':
    '<Relationships><Relationship Id="rId7" Target="worksheets/sheet3.xml"/></Relationships>',
};

describe('leerCsv', () => {
  it('detecta el separador y respeta las comillas', () => {
    expect(leerCsv('\uFEFFa;b\r\n"x;1";"di ""hola"""\r\n')).toEqual([
      ['a', 'b'],
      ['x;1', 'di "hola"'],
    ]);
    expect(leerCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(leerCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(leerCsv('')).toEqual([]);
  });
});

describe('leerPlanilla', () => {
  it('lee la primera hoja de un xlsx, con saltos, textos con formato y decimales', async () => {
    const archivo = await xlsx({
      ...LIBRO,
      'xl/sharedStrings.xml':
        '<sst><si><t>RUT o nombre</t></si><si><r><t>Bono de </t></r><r><t>producción</t></r></si></sst>',
      'xl/worksheets/sheet3.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Monto</t></is></c></row>' +
        '<row r="3"><c r="B3" t="s"><v>1</v></c><c r="C3"><v>84500.5</v></c></row></sheetData></worksheet>',
    });
    expect(await leerPlanilla(archivo)).toEqual([
      ['RUT o nombre', '', 'Monto'],
      [],
      ['', 'Bono de producción', '84500,5'],
    ]);
  });

  it('lee un csv guardado por Excel en windows-1252', async () => {
    const archivo = new File(
      [Uint8Array.from([0x4d, 0x75, 0xf1, 0x6f, 0x7a, 0x3b, 0x31])],
      'mes.csv',
    );
    expect(await leerPlanilla(archivo)).toEqual([['Muñoz', '1']]);
  });

  it.each([
    ['foto.png', 'Use un Excel (.xlsx) o un CSV'],
    ['antiguo.xls', 'Guárdelo como .xlsx'],
    ['roto.xlsx', 'No se pudo leer el archivo'],
  ])('rechaza %s con una explicación', async (nombre, mensaje) => {
    await expect(leerPlanilla(new File(['nada'], nombre))).rejects.toThrow(mensaje);
  });

  it('rechaza archivos de más de 2 MB', async () => {
    const archivo = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'grande.csv');
    await expect(leerPlanilla(archivo)).rejects.toThrow('más de 2 MB');
  });
});
