/**
 * Lee la primera hoja de un `.xlsx` o un `.csv` como texto, sin dependencias: un `.xlsx` es un
 * zip con XML adentro y el navegador ya sabe descomprimir y leer ambos.
 */

const MAXIMO_BYTES = 2 * 1024 * 1024;
/** Tope de lo descomprimido: un zip chico puede esconder un XML enorme. */
const MAXIMO_XML = 20 * 1024 * 1024;

export class ErrorPlanilla extends Error {}

const NO_ES_PLANILLA = 'No se pudo leer el archivo. Use un Excel (.xlsx) o un CSV.';

export async function leerPlanilla(archivo: File): Promise<string[][]> {
  const nombre = archivo.name.toLowerCase();
  if (nombre.endsWith('.xls')) {
    throw new ErrorPlanilla('Es un Excel antiguo (.xls). Guárdelo como .xlsx e intente otra vez.');
  }
  if (!nombre.endsWith('.xlsx') && !nombre.endsWith('.csv'))
    throw new ErrorPlanilla(NO_ES_PLANILLA);
  if (archivo.size > MAXIMO_BYTES) throw new ErrorPlanilla('El archivo pesa más de 2 MB.');
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  return nombre.endsWith('.csv') ? leerCsv(decodificar(bytes)) : leerXlsx(bytes);
}

/** Excel en español suele guardar el CSV en windows-1252. */
function decodificar(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function leerCsv(texto: string): string[][] {
  const contenido = texto.replace(/^\uFEFF/, '');
  const separador = elegirSeparador(contenido);
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let entreComillas = false;
  const cerrarFila = () => {
    fila.push(celda);
    filas.push(fila);
    fila = [];
    celda = '';
  };
  for (let i = 0; i < contenido.length; i++) {
    const letra = contenido[i];
    if (entreComillas) {
      if (letra !== '"') celda += letra;
      else if (contenido[i + 1] === '"') {
        celda += '"';
        i++;
      } else entreComillas = false;
    } else if (letra === '"' && celda === '') entreComillas = true;
    else if (letra === separador) {
      fila.push(celda);
      celda = '';
    } else if (letra === '\n') cerrarFila();
    else if (letra !== '\r') celda += letra;
  }
  if (celda || fila.length > 0) cerrarFila();
  return filas;
}

function elegirSeparador(texto: string): string {
  const primera = texto.split(/\r?\n/).find((linea) => linea.trim()) ?? '';
  const contar = (separador: string) => primera.split(separador).length;
  return [';', '\t', ','].reduce((mejor, actual) =>
    contar(actual) > contar(mejor) ? actual : mejor,
  );
}

async function leerXlsx(bytes: Uint8Array): Promise<string[][]> {
  try {
    const archivos = indiceZip(bytes);
    const ruta = await rutaPrimeraHoja(bytes, archivos);
    const compartidos = archivos.has('xl/sharedStrings.xml')
      ? textosCompartidos(await leerXml(bytes, archivos, 'xl/sharedStrings.xml'))
      : [];
    return celdasDeHoja(await leerXml(bytes, archivos, ruta), compartidos);
  } catch (error) {
    if (error instanceof ErrorPlanilla) throw error;
    throw new ErrorPlanilla(NO_ES_PLANILLA);
  }
}

interface EntradaZip {
  metodo: number;
  comprimido: number;
  posicion: number;
}

/** Directorio central del zip: está al final y dice dónde empieza cada archivo. */
function indiceZip(bytes: Uint8Array): Map<string, EntradaZip> {
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fin = bytes.length - 22;
  while (fin >= 0 && vista.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) throw new ErrorPlanilla(NO_ES_PLANILLA);
  const cantidad = vista.getUint16(fin + 10, true);
  let posicion = vista.getUint32(fin + 16, true);
  const entradas = new Map<string, EntradaZip>();
  for (let i = 0; i < cantidad; i++) {
    if (vista.getUint32(posicion, true) !== 0x02014b50) throw new ErrorPlanilla(NO_ES_PLANILLA);
    const largoNombre = vista.getUint16(posicion + 28, true);
    const nombre = new TextDecoder().decode(
      bytes.subarray(posicion + 46, posicion + 46 + largoNombre),
    );
    entradas.set(nombre, {
      metodo: vista.getUint16(posicion + 10, true),
      comprimido: vista.getUint32(posicion + 20, true),
      posicion: vista.getUint32(posicion + 42, true),
    });
    posicion +=
      46 +
      largoNombre +
      vista.getUint16(posicion + 30, true) +
      vista.getUint16(posicion + 32, true);
  }
  return entradas;
}

async function leerXml(
  bytes: Uint8Array,
  archivos: ReadonlyMap<string, EntradaZip>,
  nombre: string,
): Promise<Document> {
  const entrada = archivos.get(nombre);
  if (!entrada) throw new ErrorPlanilla(NO_ES_PLANILLA);
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const inicio =
    entrada.posicion +
    30 +
    vista.getUint16(entrada.posicion + 26, true) +
    vista.getUint16(entrada.posicion + 28, true);
  const datos = bytes.slice(inicio, inicio + entrada.comprimido);
  const contenido = entrada.metodo === 0 ? datos : await descomprimir(datos);
  const xml = new DOMParser().parseFromString(
    new TextDecoder().decode(contenido),
    'application/xml',
  );
  if (xml.getElementsByTagName('parsererror').length > 0) throw new ErrorPlanilla(NO_ES_PLANILLA);
  return xml;
}

async function descomprimir(datos: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const origen = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(control) {
      control.enqueue(datos);
      control.close();
    },
  });
  const flujo = origen.pipeThrough(new DecompressionStream('deflate-raw'));
  const lector = flujo.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > MAXIMO_XML) {
      await lector.cancel();
      throw new ErrorPlanilla('La planilla es demasiado grande. Deje solo las filas por importar.');
    }
    partes.push(value);
  }
  const salida = new Uint8Array(total);
  let posicion = 0;
  for (const parte of partes) {
    salida.set(parte, posicion);
    posicion += parte.length;
  }
  return salida;
}

/** La primera hoja del libro no siempre es `sheet1.xml`: el orden lo da `workbook.xml`. */
async function rutaPrimeraHoja(
  bytes: Uint8Array,
  archivos: ReadonlyMap<string, EntradaZip>,
): Promise<string> {
  const libro = await leerXml(bytes, archivos, 'xl/workbook.xml');
  const relaciones = await leerXml(bytes, archivos, 'xl/_rels/workbook.xml.rels');
  const id = elementos(libro, 'sheet')[0]?.getAttribute('r:id');
  const destino = elementos(relaciones, 'Relationship')
    .find((relacion) => relacion.getAttribute('Id') === id)
    ?.getAttribute('Target');
  if (!destino) throw new ErrorPlanilla(NO_ES_PLANILLA);
  return destino.startsWith('/') ? destino.slice(1) : `xl/${destino}`;
}

function elementos(raiz: Document | Element, nombre: string): Element[] {
  return Array.from(raiz.getElementsByTagNameNS('*', nombre));
}

function textoDe(elemento: Element): string {
  return elementos(elemento, 't')
    .map((texto) => texto.textContent ?? '')
    .join('');
}

function textosCompartidos(xml: Document): string[] {
  return elementos(xml, 'si').map(textoDe);
}

function celdasDeHoja(xml: Document, compartidos: readonly string[]): string[][] {
  const filas: string[][] = [];
  for (const [indice, fila] of elementos(xml, 'row').entries()) {
    const numero = Number(fila.getAttribute('r')) || indice + 1;
    const celdas: string[] = [];
    for (const [columna, celda] of elementos(fila, 'c').entries()) {
      celdas[columnaDeReferencia(celda.getAttribute('r')) ?? columna] = valorCelda(
        celda,
        compartidos,
      );
    }
    filas[numero - 1] = Array.from(celdas, (celda) => celda ?? '');
  }
  return Array.from(filas, (fila) => fila ?? []);
}

/** `C7` es la tercera columna: 2. */
function columnaDeReferencia(referencia: string | null): number | null {
  const letras = /^[A-Z]+/.exec(referencia ?? '')?.[0];
  if (!letras) return null;
  return [...letras].reduce((total, letra) => total * 26 + letra.charCodeAt(0) - 64, 0) - 1;
}

function valorCelda(celda: Element, compartidos: readonly string[]): string {
  const tipo = celda.getAttribute('t');
  if (tipo === 'inlineStr') return textoDe(celda);
  const valor = elementos(celda, 'v')[0]?.textContent ?? '';
  if (tipo === 's') return compartidos[Number(valor)] ?? '';
  if (tipo || !valor) return valor;
  // Los números vienen con punto decimal: se pasan a coma para no confundirlos con miles.
  const numero = Number(valor);
  return Number.isFinite(numero) ? String(numero).replace('.', ',') : valor;
}
