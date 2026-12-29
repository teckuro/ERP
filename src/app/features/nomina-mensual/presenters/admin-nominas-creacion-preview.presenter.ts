/**
 * Presenter de la grilla de trabajadores en el preview de creación (BKL-10).
 */

import type { DataGridColumn } from '../../../shared/components/ui/data-grid/data-grid.types';
import { rutConPuntos } from '../../../shared/dominio/rut';
import type {
  TrabajadorExcluidoPreview,
  TrabajadorIncluidoPreview,
} from '../models/nomina-creacion-preview.models';

export interface FilaPreviewCreacionTrabajador extends TrabajadorIncluidoPreview {
  id: string;
}

export const COLUMNAS_PREVIEW_CREACION_TRABAJADORES: DataGridColumn<FilaPreviewCreacionTrabajador>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    type: 'text',
    minWidth: '180px',
    filterable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'rut',
    header: 'RUT',
    field: 'rut',
    type: 'text',
    width: '140px',
    filterable: false,
  },
  {
    id: 'cargo',
    header: 'Cargo',
    field: 'cargo',
    type: 'text',
    minWidth: '140px',
    filterable: false,
  },
];

export interface FilaExcluidoCreacion extends TrabajadorExcluidoPreview {
  id: string;
  /** El motivo se resuelve completando la ficha (no es una baja ni un contrato terminado). */
  seCorrigeEnFicha: boolean;
}

export const COLUMNAS_EXCLUIDOS_CREACION: DataGridColumn<FilaExcluidoCreacion>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    type: 'text',
    minWidth: '180px',
    filterable: false,
  },
  {
    id: 'motivoHumano',
    header: 'Por qué queda fuera',
    field: 'motivoHumano',
    type: 'text',
    minWidth: '200px',
    filterable: false,
    sinTituloEnMovil: true,
  },
  {
    id: 'acciones',
    header: 'Acciones',
    width: '80px',
    filterable: false,
    sortable: false,
  },
];

export function mapearFilasExcluidosCreacion(
  filas: readonly TrabajadorExcluidoPreview[],
): FilaExcluidoCreacion[] {
  return filas.map((fila) => ({
    ...fila,
    id: String(fila.idPersona),
    seCorrigeEnFicha: fila.motivo === 'ficha_no_apta',
  }));
}

export function mapearFilasPreviewCreacion(
  filas: readonly TrabajadorIncluidoPreview[],
): FilaPreviewCreacionTrabajador[] {
  return filas.map((fila) => ({
    ...fila,
    id: String(fila.idPersona),
    rut: rutConPuntos(fila.rut),
    cargo: fila.cargo ?? '—',
  }));
}
