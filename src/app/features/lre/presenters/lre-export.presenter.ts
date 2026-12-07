import type { DataGridColumn, DataGridFilter } from '../../../shared/components/ui/data-grid/data-grid.types';
import { etiquetaPeriodoDesdeYm } from '../../../core/services/periodo-activo.service';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { ETIQUETAS_ESTADO_NOMINA } from '../../nomina-mensual/presenters/admin-nominas.presenter';
import { formatearFechaHora } from '../../../shared/dominio/fecha';
import type { LreLineaExport, LreTrabajadorLibro } from '../models/lre-export.model';
import { normalizar } from '../rules/lre-identificacion.rules';

export const PERSISTENCIA_GRILLA_LRE_EXPORT = 'lre-export-lineas-grid-v1';

export const COLUMNAS_LRE_EXPORT: DataGridColumn<LreLineaExport>[] = [
  {
    id: 'rut',
    header: 'RUT',
    field: 'rut',
    type: 'text',
    width: '9rem',
    minWidth: '8rem',
    priorityResponsive: 'primary',
    hideable: false,
    filterable: true,
  },
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombreTrabajador',
    type: 'text',
    width: '22%',
    minWidth: '12rem',
    priorityResponsive: 'primary',
    filterable: true,
  },
  {
    id: 'codigo',
    header: 'Código LRE',
    field: 'codigoLre',
    type: 'text',
    width: '7rem',
    minWidth: '6rem',
    align: 'center',
    headerClass: 'text-center',
    cellClass: 'text-center',
    priorityResponsive: 'primary',
    filterable: true,
  },
  {
    id: 'concepto',
    header: 'Concepto',
    field: 'nombreConcepto',
    type: 'text',
    width: '26%',
    minWidth: '10rem',
    priorityResponsive: 'secondary',
    filterable: true,
  },
  {
    id: 'tipo',
    header: 'Tipo',
    field: 'tipo',
    type: 'text',
    width: '7rem',
    minWidth: '6rem',
    align: 'center',
    headerClass: 'text-center',
    cellClass: 'text-center',
    priorityResponsive: 'secondary',
    filterable: true,
  },
  {
    id: 'monto',
    header: 'Monto',
    field: 'monto',
    type: 'number',
    width: '8rem',
    minWidth: '7rem',
    align: 'right',
    headerClass: 'text-right',
    cellClass: 'text-right',
    priorityResponsive: 'primary',
    filterable: false,
  },
];

export function etiquetaOpcionNominaLre(nomina: NominaPeriodoResumen): string {
  const periodo = etiquetaPeriodoDesdeYm(nomina.periodo);
  const estado = ETIQUETAS_ESTADO_NOMINA[nomina.estado] ?? nomina.estado;
  return `${periodo} · ${nomina.empresaNombre} (${estado})`;
}

/** Fecha corta para auditoría de descarga (misma densidad que Previred). */
export function formatearFechaExportacionLre(iso: string): string {
  if (Number.isNaN(new Date(iso).getTime())) return iso;
  return formatearFechaHora(iso);
}

export const PERSISTENCIA_GRILLA_LIBRO = 'lre-libro-trabajadores-grid-v1';

function columnaMonto(
  id: string,
  header: string,
  field: keyof LreTrabajadorLibro,
  prioridad: 'primary' | 'secondary' = 'secondary',
): DataGridColumn<LreTrabajadorLibro> {
  return {
    id,
    header,
    field,
    type: 'number',
    width: '7rem',
    minWidth: '6rem',
    align: 'right',
    headerClass: 'text-right',
    cellClass: 'text-right',
    filterable: false,
    priorityResponsive: prioridad,
  };
}

/** Libro: una fila por trabajador con los montos principales. El detalle va en el panel. */
export const COLUMNAS_LIBRO_TRABAJADORES: DataGridColumn<LreTrabajadorLibro>[] = [
  {
    id: 'trabajador',
    header: 'Trabajador',
    field: 'nombreTrabajador',
    type: 'text',
    width: '22%',
    minWidth: '11rem',
    filterable: false,
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'rut',
    header: 'RUT',
    field: 'rut',
    type: 'text',
    width: '8rem',
    minWidth: '7rem',
    filterable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'dias',
    header: 'Días',
    field: 'diasTrabajados',
    type: 'number',
    width: '4rem',
    minWidth: '3.5rem',
    align: 'right',
    headerClass: 'text-right',
    cellClass: 'text-right',
    filterable: false,
    priorityResponsive: 'secondary',
  },
  columnaMonto('imponible', 'Imponible', 'baseImponible'),
  columnaMonto('haberes', 'Haberes', 'totalHaberes'),
  columnaMonto('afp', 'AFP', 'cotizacionAfp'),
  columnaMonto('salud', 'Salud', 'cotizacionSalud'),
  columnaMonto('afc', 'Cesantía', 'seguroCesantia'),
  columnaMonto('impuesto', 'Impuesto', 'impuesto'),
  columnaMonto('descuentos', 'Descuentos', 'totalDescuentos'),
  columnaMonto('liquido', 'Líquido', 'liquido', 'primary'),
  {
    id: 'datosDt',
    header: 'Datos DT',
    width: '8rem',
    minWidth: '7rem',
    sortable: false,
    filterable: false,
    priorityResponsive: 'primary',
  },
];

export function crearFiltrosLibro(): DataGridFilter<LreTrabajadorLibro>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar',
      field: 'nombreTrabajador',
      type: 'text',
      operator: 'contains',
      matchMode: 'tokens',
      placeholder: 'Nombre, RUT o cargo',
      predicate: (fila, value) => {
        const tokens = normalizar(String(value ?? '')).split(' ').filter(Boolean);
        if (tokens.length === 0) return true;
        const texto = normalizar([fila.nombreTrabajador, fila.rut, fila.cargo ?? ''].join(' '));
        return tokens.every((t) => texto.includes(t));
      },
    },
    {
      id: 'datosDt',
      label: 'Datos DT',
      field: 'rut',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos',
      options: [
        { label: 'Completos', value: 'completos' },
        { label: 'Con pendientes', value: 'pendientes' },
      ],
      predicate: (fila, value) => {
        if (value === 'completos') return fila.pendientes.length === 0;
        if (value === 'pendientes') return fila.pendientes.length > 0;
        return true;
      },
    },
  ];
}

/** Monto en pesos chilenos sin decimales: $1.234.567. */
export function montoClp(valor: number | null | undefined): string {
  const n = Math.round(Number(valor ?? 0));
  return `$${n.toLocaleString('es-CL', { maximumFractionDigits: 0 })}`;
}

/** Nombre legible de las columnas 11xx del panel de detalle. */
export const ETIQUETAS_IDENTIFICACION_LRE: readonly (readonly [codigo: string, etiqueta: string])[] = [
  ['1102', 'Inicio del contrato'],
  ['1103', 'Término del contrato'],
  ['1104', 'Causal de término'],
  ['1105', 'Región'],
  ['1106', 'Comuna'],
  ['1107', 'Tipo de jornada'],
  ['1141', 'AFP'],
  ['1142', 'IPS (ex INP)'],
  ['1143', 'Salud'],
  ['1151', 'Seguro de cesantía'],
  ['1110', 'CCAF'],
  ['1152', 'Mutual'],
  ['1111', 'Cargas familiares'],
  ['1114', 'Tramo asignación familiar'],
  ['1115', 'Días trabajados'],
  ['1116', 'Días de licencia'],
];
