/**
 * Escribe un `.xlsx` de una hoja sin dependencias: un zip sin comprimir con XML adentro.
 * Los textos van como `inlineStr`, así Excel no quita ceros iniciales ni evalúa fórmulas.
 */

export type CeldaXlsx = string | number;

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NS = 'http://schemas.openxmlformats.org';

export function armarXlsx(filas: readonly (readonly CeldaXlsx[])[]): Uint8Array<ArrayBuffer> {
  const hoja = filas
    .map((fila, f) => {
      const celdas = fila.map((valor, c) => celda(`${columna(c)}${f + 1}`, valor)).join('');
      return `<row r="${f + 1}">${celdas}</row>`;
    })
    .join('');
  return zip([
    [
      '[Content_Types].xml',
      `<Types xmlns="${NS}/package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        `<Override PartName="/xl/workbook.xml" ContentType="${TIPO_XLSX}.main+xml"/>` +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
    ],
    [
      '_rels/.rels',
      `<Relationships xmlns="${NS}/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        '</Relationships>',
    ],
    [
      'xl/workbook.xml',
      `<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships">` +
        '<sheets><sheet name="Pagos" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `<Relationships xmlns="${NS}/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
        '</Relationships>',
    ],
    [
      'xl/worksheets/sheet1.xml',
      `<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetData>${hoja}</sheetData></worksheet>`,
    ],
  ]);
}

export function descargarXlsx(nombre: string, filas: readonly (readonly CeldaXlsx[])[]): void {
  const url = URL.createObjectURL(new Blob([armarXlsx(filas)], { type: TIPO_XLSX }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

function celda(referencia: string, valor: CeldaXlsx): string {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return `<c r="${referencia}"><v>${valor}</v></c>`;
  }
  // Un texto que parte como fórmula podría ejecutarse al copiarlo o guardarlo como CSV.
  const texto = String(valor);
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `<c r="${referencia}" t="inlineStr"><is><t xml:space="preserve">${escapar(seguro)}</t></is></c>`;
}

function escapar(texto: string): string {
  return (
    texto
      // Caracteres de control que XML no admite.
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  );
}

/** 0 → A, 26 → AA. */
function columna(indice: number): string {
  const resto = String.fromCharCode(65 + (indice % 26));
  return indice < 26 ? resto : columna(Math.floor(indice / 26) - 1) + resto;
}

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = TABLA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Zip sin compresión (método 0), con nombres en UTF-8 y fecha fija. */
function zip(archivos: readonly (readonly [string, string])[]): Uint8Array<ArrayBuffer> {
  const codificador = new TextEncoder();
  const locales: Uint8Array[] = [];
  const indice: Uint8Array[] = [];
  let posicion = 0;
  for (const [nombre, contenido] of archivos) {
    const n = codificador.encode(nombre);
    const datos = codificador.encode(contenido);
    // Desde «versión» hasta «largo extra»: igual en la cabecera local y en el índice.
    const comun = bytes([20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(datos), 4]);
    const tamanos = bytes([datos.length, 4], [datos.length, 4], [n.length, 2], [0, 2]);
    locales.push(bytes([0x04034b50, 4]), comun, tamanos, n, datos);
    indice.push(
      bytes([0x02014b50, 4], [20, 2]),
      comun,
      tamanos,
      bytes([0, 2], [0, 2], [0, 2], [0, 4], [posicion, 4]),
      n,
    );
    posicion += 30 + n.length + datos.length;
  }
  const largoIndice = indice.reduce((suma, parte) => suma + parte.length, 0);
  const fin = bytes(
    [0x06054b50, 4],
    [0, 2],
    [0, 2],
    [archivos.length, 2],
    [archivos.length, 2],
    [largoIndice, 4],
    [posicion, 4],
    [0, 2],
  );
  return unir([...locales, ...indice, fin]);
}

/** Enteros little-endian de 2 o 4 bytes. */
function bytes(...campos: [number, 2 | 4][]): Uint8Array {
  return Uint8Array.from(
    campos.flatMap(([valor, largo]) =>
      Array.from({ length: largo }, (_, i) => (valor >>> (8 * i)) & 0xff),
    ),
  );
}

function unir(partes: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const salida = new Uint8Array(partes.reduce((suma, parte) => suma + parte.length, 0));
  let posicion = 0;
  for (const parte of partes) {
    salida.set(parte, posicion);
    posicion += parte.length;
  }
  return salida;
}
