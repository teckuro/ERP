import type { DiferenciaParametroBase } from '../models/nomina-parametros-base.models';

const MAXIMO_VISIBLE = 12;

/** Nombre que ve el usuario; las demás claves usan la etiqueta que ya traen. */
const NOMBRES: Readonly<Record<string, string>> = {
  uf: 'UF',
  utm: 'UTM',
  uta: 'UTA',
  sueldoMinimo: 'Sueldo mínimo',
  sueldoMinimo18a65: 'Sueldo mínimo, 18 a 65 años',
  gratificacion: 'Gratificación legal',
  immGratificacion: 'Tope de la gratificación legal',
};

/** Una línea por parámetro que cambió, con el valor guardado y el actual. */
export function describirDiferencias(diferencias: readonly DiferenciaParametroBase[]): string[] {
  const lineas = diferencias
    .slice(0, MAXIMO_VISIBLE)
    .map(
      (d) =>
        `${NOMBRES[d.clave] ?? d.etiqueta}: antes ${valor(d.valorBase)}, ahora ${valor(d.valorActual)}`,
    );
  const resto = diferencias.length - lineas.length;
  return resto > 0 ? [...lineas, `Y ${resto} más`] : lineas;
}

/** Por qué el cálculo quedó antiguo, en una frase. */
export function motivoRecalcularPorParametros(
  diferencias: readonly DiferenciaParametroBase[],
): string {
  const que =
    diferencias.length === 1
      ? `Cambió un parámetro: ${NOMBRES[diferencias[0].clave] ?? diferencias[0].etiqueta}.`
      : `Cambiaron ${diferencias.length} parámetros.`;
  return `${que} El cálculo se hizo con los valores anteriores.`;
}

function valor(texto: string | null): string {
  if (texto == null || texto.trim() === '') return 'sin valor';
  if (texto === 'true') return 'sí';
  if (texto === 'false') return 'no';
  const numero = Number(texto);
  return Number.isFinite(numero)
    ? numero.toLocaleString('es-CL', { maximumFractionDigits: 6 })
    : texto;
}
