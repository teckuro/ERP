import type { DiferenciaParametroBase } from '../models/nomina-parametros-base.models';

const MAXIMO_VISIBLE = 12;

/** Nombre que ve el usuario; las demás claves usan la etiqueta que ya traen. */
const NOMBRES: Readonly<Record<string, string>> = {
  uf: 'UF',
  utm: 'UTM',
  uta: 'UTA',
  sueldoMinimo: 'Sueldo mínimo',
  sueldoMinimo18a65: 'Sueldo mínimo, 18 a 65 años',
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

function valor(texto: string | null): string {
  if (texto == null || texto.trim() === '') return 'sin valor';
  const numero = Number(texto);
  return Number.isFinite(numero)
    ? numero.toLocaleString('es-CL', { maximumFractionDigits: 6 })
    : texto;
}
