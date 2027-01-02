import type { Vencimiento } from '../models/vencimiento.model';

/** Lo mismo que hacer para distintas personas, en el orden en que conviene verlo. */
export const FAMILIAS_VENCIMIENTO = [
  'crear-contrato',
  'licencia',
  'finiquito',
  'contrato',
  'firma',
  'firma-dt',
  'anexo',
  'anexo-dt',
  'vacaciones',
] as const;
export type FamiliaVencimiento = (typeof FAMILIAS_VENCIMIENTO)[number];

const TITULOS: Readonly<Record<FamiliaVencimiento, (cantidad: number) => string>> = {
  'crear-contrato': (n) => `Hacer ${n} contratos`,
  licencia: (n) => `Tramitar ${n} licencias médicas`,
  finiquito: (n) => `Pagar ${n} finiquitos`,
  contrato: (n) => `Terminan ${n} contratos`,
  firma: (n) => `Firmar ${n} contratos`,
  'firma-dt': (n) => `Registrar ${n} contratos en la DT`,
  anexo: (n) => `Firmar ${n} anexos`,
  'anexo-dt': (n) => `Registrar ${n} anexos en la DT`,
  vacaciones: (n) => `Dar vacaciones a ${n} personas`,
};

/** Sale del comienzo del id. Solo para lo que es de una persona. */
export function familiaDe({ id, titulo }: Pick<Vencimiento, 'id' | 'titulo'>): FamiliaVencimiento {
  const familia = id.replace(/-\d+$/, '');
  return (
    titulo.startsWith('Registrar en la DT') ? `${familia}-dt` : familia
  ) as FamiliaVencimiento;
}

/** Con dos o más. En pasado, lo que ya venció. */
export function tituloFamilia(
  familia: FamiliaVencimiento,
  cantidad: number,
  vencido = false,
): string {
  const titulo = TITULOS[familia]?.(cantidad) ?? `${cantidad} plazos`;
  return vencido ? titulo.replace(/^Terminan/, 'Terminaron') : titulo;
}
