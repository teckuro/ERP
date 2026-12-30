import { formatearFecha } from '../../../shared/dominio/fecha';
import type {
  CuandoClausula,
  PlantillaContrato,
  TipoPlantilla,
} from '../models/plantilla-contrato.model';

export const NOMBRES_PLANTILLA: Readonly<Record<TipoPlantilla, string>> = {
  INDEFINIDO: 'Indefinido',
  PLAZO_FIJO: 'Plazo fijo',
  OBRA_SERVICIO: 'Obra o faena',
};

export const NOTA_CUANDO: Readonly<Record<CuandoClausula, string>> = {
  siempre: '',
  opcional: 'Opcional',
  variable: 'Solo con sueldo variable',
  dato: 'Solo si hay datos',
};

export const OPCIONES_CUANDO: readonly { id: CuandoClausula; texto: string }[] = [
  { id: 'siempre', texto: 'En todos los contratos' },
  { id: 'opcional', texto: 'Opcional: se elige en cada contrato' },
  { id: 'variable', texto: 'Solo con sueldo variable' },
  { id: 'dato', texto: 'Solo si hay datos, como beneficios' },
];

export function estadoRevision({ revisadaEl }: PlantillaContrato): string {
  return revisadaEl ? `Revisada el ${formatearFecha(revisadaEl)}` : 'Sin revisar';
}

export function notaRevision({ revisadaPor }: PlantillaContrato): string {
  return revisadaPor
    ? `La revisó ${revisadaPor}. Si cambia un texto, vuelve a quedar sin revisar.`
    : 'Pida a un abogado laboral que la revise antes de usarla con trabajadores.';
}
