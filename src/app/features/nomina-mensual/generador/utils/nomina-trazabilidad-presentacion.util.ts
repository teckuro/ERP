import { formatearFechaHora } from '../../../../shared/dominio/fecha';

export function formatoFechaTrazabilidad(iso: string | null | undefined): string {
  if (!iso) return 'Sin registro';
  if (Number.isNaN(new Date(iso).getTime())) return iso;
  return formatearFechaHora(iso);
}
