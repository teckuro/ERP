import type { GridPestana } from '../../../shared/components/ui/data-grid';
import type { PestanaDeclaraciones } from '../models/declaracion-vista.model';

const PESTANAS: readonly { id: PestanaDeclaraciones; label: string }[] = [
  { id: 'previred', label: 'Previred' },
  { id: 'lre', label: 'Libro de remuneraciones' },
  { id: 'dj1887', label: 'DJ 1887' },
];

/** `notas`: texto junto al nombre («enviado», «vence hoy»). */
export function pestanasDeclaraciones(
  notas: Partial<Readonly<Record<PestanaDeclaraciones, string>>> = {},
): GridPestana<PestanaDeclaraciones>[] {
  return PESTANAS.map((pestana) => ({ ...pestana, nota: notas[pestana.id] ?? '' }));
}
