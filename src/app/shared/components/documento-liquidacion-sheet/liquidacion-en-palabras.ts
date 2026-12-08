/**
 * Convierte un monto entero en CLP a su expresión en palabras en español
 * (sin decimales). Pensado para el footer de la liquidación tipo PDF.
 */

const UNIDADES = [
  '',
  'uno',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
  'diez',
  'once',
  'doce',
  'trece',
  'catorce',
  'quince',
  'dieciséis',
  'diecisiete',
  'dieciocho',
  'diecinueve',
  'veinte',
];

const DECENAS = [
  '',
  '',
  'veinti',
  'treinta',
  'cuarenta',
  'cincuenta',
  'sesenta',
  'setenta',
  'ochenta',
  'noventa',
];

const CENTENAS = [
  '',
  'ciento',
  'doscientos',
  'trescientos',
  'cuatrocientos',
  'quinientos',
  'seiscientos',
  'setecientos',
  'ochocientos',
  'novecientos',
];

function menorMil(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const centenas = CENTENAS[c];
  const restoPal = menorCien(resto);
  if (!centenas) return restoPal;
  if (!restoPal) return centenas;
  return `${centenas} ${restoPal}`;
}

function menorCien(n: number): string {
  if (n <= 20) return UNIDADES[n];
  if (n < 30) {
    const u = n - 20;
    return u === 0 ? 'veinte' : `veinti${UNIDADES[u]}`;
  }
  const d = Math.floor(n / 10);
  const u = n % 10;
  const decenas = DECENAS[d];
  if (u === 0) return decenas;
  return `${decenas} y ${UNIDADES[u]}`;
}

/** Apócope delante de sustantivo: «veintiuno» → «veintiún», «uno» → «un». */
function apocope(palabras: string): string {
  if (palabras.endsWith('veintiuno')) return `${palabras.slice(0, -'veintiuno'.length)}veintiún`;
  if (palabras === 'uno' || palabras.endsWith(' uno')) return `${palabras.slice(0, -3)}un`;
  return palabras;
}

function bloqueMiles(n: number): string {
  if (n === 0) return '';
  if (n === 1) return 'mil';
  return `${apocope(menorMil(n))} mil`;
}

export function liquidoEnPalabras(monto: number): string {
  if (!Number.isFinite(monto) || monto < 0) return '';
  const entero = Math.floor(monto);
  if (entero === 0) return 'cero pesos';
  if (entero === 1) return 'un peso';

  const millones = Math.floor(entero / 1000000);
  const resto = entero - millones * 1000000;
  const miles = Math.floor(resto / 1000);
  const unidades = resto - miles * 1000;

  const partes: string[] = [];
  if (millones > 0) {
    partes.push(millones === 1 ? 'un millón' : `${apocope(menorMil(millones))} millones`);
  }
  if (miles > 0) {
    partes.push(bloqueMiles(miles));
  }
  if (unidades > 0) {
    partes.push(apocope(menorMil(unidades)));
  }
  const palabras = partes.join(' ').replace(/\s+/g, ' ').trim();
  // «un millón de pesos», «dos millones de pesos»: con millones exactos va «de».
  const conector = millones > 0 && resto === 0 ? ' de' : '';
  return `${palabras}${conector} pesos`;
}
