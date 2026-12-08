import { COMUNAS_CUT_LRE } from '../../lre/rules/lre-comunas-cut';
import { codigoComunaLre, codigoRegionDesdeComuna } from '../../lre/rules/lre-identificacion.rules';

/** Nombre de cada región según los dígitos del código CUT de la comuna. */
const REGIONES_CUT: Readonly<Record<number, string>> = {
  1: 'Tarapacá',
  2: 'Antofagasta',
  3: 'Atacama',
  4: 'Coquimbo',
  5: 'Valparaíso',
  6: "Libertador General Bernardo O'Higgins",
  7: 'Maule',
  8: 'Biobío',
  9: 'La Araucanía',
  10: 'Los Lagos',
  11: 'Aysén del General Carlos Ibáñez del Campo',
  12: 'Magallanes y de la Antártica Chilena',
  13: 'Metropolitana de Santiago',
  14: 'Los Ríos',
  15: 'Arica y Parinacota',
  16: 'Ñuble',
};

export interface ComunaEmpresaOpcion {
  value: string;
  label: string;
  description: string;
}

/** Comunas que reconoce el Libro de Remuneraciones (columna 1106), por nombre. */
export const COMUNAS_EMPRESA_OPCIONES: readonly ComunaEmpresaOpcion[] = [...COMUNAS_CUT_LRE]
  .map(([codigo, nombre]) => ({
    value: nombre,
    label: nombre,
    description: regionDeCodigoComuna(codigo) ?? '',
  }))
  .sort((a, b) => a.label.localeCompare(b.label, 'es'));

function regionDeCodigoComuna(codigo: number): string | null {
  return REGIONES_CUT[codigoRegionDesdeComuna(codigo)] ?? null;
}

/** Región de una comuna escrita con o sin tildes; null si la comuna no se reconoce. */
export function regionDeComuna(nombre: string | null | undefined): string | null {
  const codigo = codigoComunaLre(nombre);
  return codigo == null ? null : regionDeCodigoComuna(codigo);
}

/** Nombre oficial de la comuna (con tildes) si se reconoce; null si no. */
export function comunaOficial(nombre: string | null | undefined): string | null {
  const codigo = codigoComunaLre(nombre);
  if (codigo == null) return null;
  return COMUNAS_CUT_LRE.find(([c]) => c === codigo)?.[1] ?? null;
}

export function comunaReconocida(nombre: string | null | undefined): boolean {
  return codigoComunaLre(nombre) != null;
}
