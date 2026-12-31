import { INICIO_LISTA } from '../../../shared/dominio/texto-contrato';
import type { Clausula } from '../models/plantilla-contrato.model';
import { LARGO_TITULO, claveNueva } from './plantilla-contrato.rules';

const UNIDAD =
  '(?:primer[oa]|segund[oa]|tercer[oa]|cuart[oa]|quint[oa]|sext[oa]|s[eé]ptim[oa]|octav[oa]|noven[oa])';
const ORDINAL = `(?:(?:d[eé]cim[oa]|vig[eé]sim[oa]|trig[eé]sim[oa])(?:\\s*${UNIDAD})?|(?:und|duod)[eé]cim[oa]|${UNIDAD})`;
/** «PRIMERO:», «Cláusula segunda.-», «DÉCIMO TERCERO». Exige un signo o que la línea termine ahí. */
const CON_ORDINAL = new RegExp(
  `^\\s*(?:cl[aá]usula\\s+)?${ORDINAL}\\s*(?:[:.\\-–—º°]+\\s*|$)(.*)$`,
  'i',
);
/** «1.», «2)», «3.-», «Cláusula 4:». */
const CON_NUMERO = /^\s*(?:cl[aá]usula\s+)?(\d{1,2})\s*(?:[.)°º:][-–\s]*|[-–]\s+)(.*)$/i;
const FIRMAS = /^\s*(?:[_.…\s]{8,}$|_{4,}|firmas?\b)/i;
/** Hasta dónde un comienzo de cláusula se lee como título. */
const PALABRAS_TITULO = 8;

/** Arts. 22 y 30: sin límite de jornada no hay horas extraordinarias. */
const HORAS_EXTRA = /^(?:horas? extra|sobretiempo)/i;

/** Título para una cláusula que no lo trae, según de qué habla su comienzo. */
const TITULOS: readonly (readonly [RegExp, string])[] = [
  [/horas? extraordinari|sobretiempo/i, 'Horas extraordinarias'],
  [/jornada|horario/i, 'Jornada'],
  [/gratificaci/i, 'Gratificación'],
  [/sueldo|remuneraci/i, 'Remuneración'],
  [/ejemplar/i, 'Ejemplares'],
  [/ingres[oó] (?:al|a prestar)/i, 'Fecha de ingreso'],
  [/indefinid|duraci[oó]n|vigencia/i, 'Duración'],
  [/confidencial|reserva/i, 'Confidencialidad'],
  [/prohib/i, 'Prohibiciones'],
  [/fijan (?:su )?domicilio/i, 'Domicilio'],
  [/reglamento/i, 'Reglamento interno'],
  [/servicios como|trabajar como|desempeñ|cargo|funci[oó]n/i, 'Funciones'],
  [/lugar|sucursal|ubicad/i, 'Lugar de trabajo'],
  [/oblig/i, 'Obligaciones'],
];
const SIN_TITULO = 'Otros acuerdos';

const contarPalabras = (texto: string): number => texto.split(/\s+/).filter(Boolean).length;

/** Lo copiado de un PDF trae la frase cortada en cada línea: se vuelve a unir. */
export function unirLineas(texto: string): string {
  const unidas: string[] = [];
  let nueva = true;
  for (const cruda of texto.split(/\r?\n/)) {
    const linea = cruda.replace(/[\t\u00a0 ]+/g, ' ').trim();
    if (!linea) {
      nueva = true;
      continue;
    }
    const anterior = unidas.at(-1) ?? '';
    const sigue =
      !nueva &&
      !/[.:;]$/.test(anterior) &&
      !INICIO_LISTA.test(linea) &&
      (/^[a-zñáéíóú]/.test(linea) || anterior.length > 60);
    if (sigue) unidas[unidas.length - 1] = `${anterior} ${linea}`;
    else unidas.push(linea);
    nueva = false;
  }
  return unidas.join('\n');
}

/** «JORNADA DE TRABAJO» → «Jornada de trabajo»; «De la jornada» → «Jornada». */
function limpiarTitulo(titulo: string): string {
  const limpio = titulo
    .replace(/^de(?:l| las?| los)?\s+/i, '')
    .replace(/[\s.:\-–—]+$/, '')
    .trim();
  const texto = limpio === limpio.toUpperCase() ? limpio.toLowerCase() : limpio;
  return (texto.charAt(0).toUpperCase() + texto.slice(1)).slice(0, LARGO_TITULO);
}

/** Separa el título, si la cláusula parte con uno, del resto de la primera línea. */
function separarTitulo(primera: string, haySiguiente: boolean): { titulo: string; resto: string } {
  const [, inicio, resto] = /^([^.:]{3,80})(?:[.:][-–—\s]*)(.*)$/.exec(primera) ?? [];
  const candidato = inicio ?? primera;
  const queda = resto ?? '';
  const esTitulo =
    contarPalabras(candidato) <= PALABRAS_TITULO &&
    (queda || haySiguiente) &&
    // «El trabajador se obliga a:» es el comienzo de la frase, no un título.
    (candidato === candidato.toUpperCase() ||
      !/^(?:el|la|los|las|se|en|para|por)\s/i.test(candidato));
  return esTitulo
    ? { titulo: limpiarTitulo(candidato), resto: queda }
    : { titulo: '', resto: primera };
}

/**
 * Las cláusulas de un contrato pegado desde Word o PDF. Lo de antes de la primera (las partes) y las
 * firmas no entran: los pone el sistema con los datos de la ficha. Sin cláusulas, `[]`.
 */
export function clausulasDesdeTexto(texto: string): { titulo: string; texto: string }[] {
  const lineas = unirLineas(texto).split('\n');
  const conOrdinal = lineas.some((linea) => CON_ORDINAL.test(linea));
  const bloques: string[][] = [];
  for (const linea of lineas) {
    let comienzo: string | null = null;
    if (conOrdinal) {
      comienzo = CON_ORDINAL.exec(linea)?.[1] ?? null;
    } else {
      // Solo el número que sigue: así una lista numerada dentro de una cláusula no la corta.
      const [, numero, resto] = CON_NUMERO.exec(linea) ?? [];
      if (Number(numero) === bloques.length + 1) comienzo = resto;
    }
    if (comienzo !== null) bloques.push([comienzo]);
    else bloques.at(-1)?.push(linea);
  }
  const ultimo = bloques.at(-1);
  const firmas = ultimo?.findIndex((linea, i) => i > 0 && FIRMAS.test(linea)) ?? -1;
  if (ultimo && firmas > 0) ultimo.splice(firmas);

  return bloques
    .map(([primera, ...siguientes]) => {
      const { titulo, resto } = separarTitulo(primera, siguientes.length > 0);
      const cuerpo = [resto, ...siguientes].filter(Boolean).join('\n');
      const comienzo = cuerpo.slice(0, 200);
      const propuesto = TITULOS.find(([habla]) => habla.test(comienzo))?.[1] ?? SIN_TITULO;
      return { titulo: titulo || propuesto, texto: cuerpo };
    })
    .filter((clausula) => clausula.texto);
}

/**
 * La plantilla nueva: lo pegado va en todos los contratos, salvo las horas extraordinarias, que
 * dependen de la jornada. Se conservan, antes del cierre, las
 * cláusulas que solo salen cuando existe su dato (haberes, beneficios, zona…).
 */
export function plantillaDesdePegado(
  pegadas: readonly { titulo: string; texto: string }[],
  actuales: readonly Clausula[],
): readonly Clausula[] {
  const conservadas = actuales.filter(({ cuando }) => cuando === 'dato' || cuando === 'variable');
  const nuevas: Clausula[] = [];
  for (const { titulo, texto } of pegadas) {
    // Con el mismo título es la misma cláusula: los cambios dicen qué le cambió al texto.
    const misma = actuales.find(
      (actual) =>
        actual.titulo.toLowerCase() === titulo.toLowerCase() &&
        ![...conservadas, ...nuevas].some((una) => una.clave === actual.clave),
    );
    const clave = misma?.clave ?? claveNueva([...actuales, ...nuevas]);
    nuevas.push({ clave, titulo, texto, cuando: HORAS_EXTRA.test(titulo) ? 'jornada' : 'siempre' });
  }
  return [...nuevas.slice(0, -1), ...conservadas, ...nuevas.slice(-1)];
}
