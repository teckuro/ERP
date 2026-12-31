import type { Clausula, MarcaExigida } from '../models/plantilla-contrato.model';

/** Los mismos topes que valida la base (CON-01). */
export const MAXIMO_CLAUSULAS = 40;
export const LARGO_TITULO = 80;
export const LARGO_TEXTO = 6000;

/** Mueve la cláusula un lugar. En el borde, la lista queda igual. */
export function moverClausula(
  clausulas: readonly Clausula[],
  clave: string,
  paso: -1 | 1,
): readonly Clausula[] {
  const desde = clausulas.findIndex((clausula) => clausula.clave === clave);
  const hasta = desde + paso;
  if (desde < 0 || hasta < 0 || hasta >= clausulas.length) return clausulas;
  const nuevas = [...clausulas];
  [nuevas[desde], nuevas[hasta]] = [nuevas[hasta], nuevas[desde]];
  return nuevas;
}

/** La cláusula nueva, debajo de otra. Sin esa otra, al final. */
export function agregarDebajo(
  clausulas: readonly Clausula[],
  nueva: Clausula,
  debajoDe = '',
): readonly Clausula[] {
  const lugar = clausulas.findIndex(({ clave }) => clave === debajoDe) + 1 || clausulas.length;
  return [...clausulas.slice(0, lugar), nueva, ...clausulas.slice(lugar)];
}

/** `propia-1`, `propia-2`…: la primera que no se use. */
export function claveNueva(clausulas: readonly Clausula[]): string {
  const usadas = new Set(clausulas.map(({ clave }) => clave));
  let numero = 1;
  while (usadas.has(`propia-${numero}`)) numero++;
  return `propia-${numero}`;
}

/** Los datos entre corchetes que no existen en la plantilla. */
export function marcasDesconocidas(texto: string, marcas: readonly string[]): string[] {
  const escritas = [...texto.matchAll(/\[([^\][]*)\]/g)].map(([, marca]) => marca);
  return [...new Set(escritas)].filter((marca) => !marcas.includes(marca));
}

/** Por qué no se puede guardar la cláusula, o `''`. */
export function problemaClausula(clausula: Clausula, marcas: readonly string[]): string {
  if (!clausula.titulo.trim()) return 'Escriba el título.';
  if (!clausula.texto.trim()) return 'Escriba el texto.';
  if (clausula.titulo.trim().length > LARGO_TITULO) return 'El título es demasiado largo.';
  if (clausula.texto.trim().length > LARGO_TEXTO) return 'El texto es demasiado largo. Divídalo.';
  const [desconocida] = marcasDesconocidas(clausula.texto, marcas);
  return desconocida === undefined
    ? ''
    : `El dato [${desconocida}] no existe. Use los botones para insertar un dato.`;
}

export type CampoClausula = 'titulo' | 'texto';

/** El campo que tiene lo que dice `problemaClausula`. */
export function campoConProblema({ titulo }: Clausula): CampoClausula {
  const largo = titulo.trim().length;
  return !largo || largo > LARGO_TITULO ? 'titulo' : 'texto';
}

/** Los datos que exige la ley y que ninguna cláusula pide todavía. */
export function marcasQueFaltan(
  clausulas: readonly Clausula[],
  exigidas: readonly MarcaExigida[],
): MarcaExigida[] {
  return exigidas.filter(
    ({ marca, cuando }) =>
      !clausulas.some(
        (clausula) => clausula.cuando === cuando && clausula.texto.includes(`[${marca}]`),
      ),
  );
}

/** El texto partido en trozos: los datos aparte, con su ejemplo si se piden. */
export function trozosClausula(
  texto: string,
  marcas: readonly string[],
  ejemplos: Readonly<Record<string, string>> | null = null,
): { t: string; dato: boolean }[] {
  return texto
    .split(/(\[[^\][]*\])/)
    .filter(Boolean)
    .map((t) => {
      const marca = t.slice(1, -1);
      const dato = t.startsWith('[') && marcas.includes(marca);
      return { t: dato ? (ejemplos?.[marca] ?? t) : t, dato };
    });
}
