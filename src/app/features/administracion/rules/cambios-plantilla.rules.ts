import type { Clausula } from '../models/plantilla-contrato.model';

/** En el historial, el texto va solo en las cláusulas que cambiaron (CON-05). */
export type VersionClausula = Omit<Clausula, 'texto'> & { texto?: string };

export type CampoCambio = 'titulo' | 'texto' | 'cuando' | 'lugar';

export interface DetalleCambio {
  campo: CampoCambio;
  /** Vacío si la cláusula no estaba. */
  antes: string;
  /** Vacío si la cláusula se quitó. */
  ahora: string;
}

export interface CambioClausula {
  clave: string;
  titulo: string;
  tipo: 'agregada' | 'quitada' | 'cambiada';
  detalles: DetalleCambio[];
}

/** Las que cambiaron de lugar. Correrse porque se agregó o se quitó otra no cuenta. */
function movidas(antes: readonly VersionClausula[], ahora: readonly VersionClausula[]) {
  const lugar = new Map(antes.map(({ clave }, i) => [clave, i]));
  const comunes = ahora.filter(({ clave }) => lugar.has(clave)).map(({ clave }) => clave);
  // La serie más larga que conserva su orden se queda quieta; el resto se movió.
  const series: string[][] = [];
  for (const clave of comunes) {
    const previa = series
      .filter((serie) => (lugar.get(serie.at(-1) ?? '') ?? 0) < (lugar.get(clave) ?? 0))
      .reduce<string[]>((mejor, serie) => (serie.length > mejor.length ? serie : mejor), []);
    series.push([...previa, clave]);
  }
  const quietas = new Set(
    series.reduce<string[]>((mejor, serie) => (serie.length > mejor.length ? serie : mejor), []),
  );
  return new Set(comunes.filter((clave) => !quietas.has(clave)));
}

const debajoDe = (previa: VersionClausula | undefined): string =>
  previa ? `Debajo de «${previa.titulo || 'Cláusula nueva'}»` : 'Al comienzo';

/** Qué cambió en cada cláusula, en el orden de la plantilla. Las que se quitaron van al final. */
export function cambiosPlantilla(
  antes: readonly VersionClausula[],
  ahora: readonly VersionClausula[],
): CambioClausula[] {
  const previas = new Map(antes.map((clausula, i) => [clausula.clave, { ...clausula, i }]));
  const quedan = new Set(ahora.map(({ clave }) => clave));
  const deLugar = movidas(antes, ahora);

  const cambios = ahora.map((nueva, i): CambioClausula => {
    const { clave, titulo } = nueva;
    const previa = previas.get(clave);
    if (!previa) {
      const detalles: DetalleCambio[] = [
        { campo: 'texto', antes: '', ahora: nueva.texto ?? '' },
        { campo: 'cuando', antes: '', ahora: nueva.cuando },
      ];
      return { clave, titulo, tipo: 'agregada', detalles };
    }
    const detalles = (['titulo', 'texto', 'cuando'] as const)
      .filter((campo) => (previa[campo] ?? '') !== (nueva[campo] ?? ''))
      .map((campo): DetalleCambio => {
        return { campo, antes: previa[campo] ?? '', ahora: nueva[campo] ?? '' };
      });
    if (deLugar.has(clave)) {
      // El número no sirve: también cambia al agregar o quitar otra.
      const [antesDe, ahoraDe] = [antes[previa.i - 1], ahora[i - 1]];
      detalles.push({ campo: 'lugar', antes: debajoDe(antesDe), ahora: debajoDe(ahoraDe) });
    }
    return { clave, titulo, tipo: 'cambiada', detalles };
  });
  const quitadas = antes
    .filter(({ clave }) => !quedan.has(clave))
    .map(({ clave, titulo, texto }): CambioClausula => {
      const detalles: DetalleCambio[] = [{ campo: 'texto', antes: texto ?? '', ahora: '' }];
      return { clave, titulo, tipo: 'quitada', detalles };
    });
  return [...cambios.filter(({ detalles }) => detalles.length > 0), ...quitadas];
}

/** Deja una cláusula como estaba: su texto y su lugar. Las demás no cambian. */
export function deshacerCambio(
  antes: readonly Clausula[],
  ahora: readonly Clausula[],
  clave: string,
): readonly Clausula[] {
  const lugar = antes.findIndex((clausula) => clausula.clave === clave);
  const original = antes[lugar];
  if (!original) return ahora.filter((clausula) => clausula.clave !== clave);
  const estaba = ahora.some((clausula) => clausula.clave === clave);
  if (estaba && !movidas(antes, ahora).has(clave)) {
    return ahora.map((clausula) => (clausula.clave === clave ? original : clausula));
  }
  const resto = ahora.filter((clausula) => clausula.clave !== clave);
  const lugares = new Map(resto.map((clausula, i) => [clausula.clave, i]));
  // Debajo de la más cercana de las que tenía encima.
  const desde = antes
    .slice(0, lugar)
    .reduce((debajo, previa) => (lugares.get(previa.clave) ?? debajo - 1) + 1, 0);
  return [...resto.slice(0, desde), original, ...resto.slice(desde)];
}

/** Lo que cambió dentro de un texto, sin cortar palabras: `[igual, distinto, igual]`. */
export function marcarDiferencia(
  texto: string,
  otro: string,
): readonly [inicio: string, distinto: string, fin: string] {
  if (!texto || !otro) return [texto, '', ''];
  const [a, b] = [texto.split(/(\s+)/), otro.split(/(\s+)/)];
  const tope = Math.min(a.length, b.length);
  let inicio = 0;
  while (inicio < tope && a[inicio] === b[inicio]) inicio++;
  let fin = 0;
  while (fin < tope - inicio && a.at(-1 - fin) === b.at(-1 - fin)) fin++;
  const corte = a.length - fin;
  return [a.slice(0, inicio).join(''), a.slice(inicio, corte).join(''), a.slice(corte).join('')];
}
