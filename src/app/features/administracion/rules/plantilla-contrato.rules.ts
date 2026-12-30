import type { Clausula } from '../models/plantilla-contrato.model';

/** Los mismos topes que valida la base (CON-01). */
export const MAXIMO_CLAUSULAS = 30;
export const LARGO_TITULO = 80;
export const LARGO_TEXTO = 3000;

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
  const [desconocida] = marcasDesconocidas(clausula.texto, marcas);
  return desconocida === undefined
    ? ''
    : `El dato [${desconocida}] no existe. Use los botones para insertar un dato.`;
}

/** El texto partido para mostrar los datos con otro color. */
export function trozosClausula(
  texto: string,
  marcas: readonly string[],
): { texto: string; dato: boolean }[] {
  return texto
    .split(/(\[[^\][]*\])/)
    .filter(Boolean)
    .map((trozo) => ({
      texto: trozo,
      dato: trozo.startsWith('[') && marcas.includes(trozo.slice(1, -1)),
    }));
}
