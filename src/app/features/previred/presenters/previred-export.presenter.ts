import type { DataGridColumn, DataGridFilter } from '../../../shared/components/ui/data-grid/data-grid.types';
import { etiquetaPeriodoDesdeYm } from '../../../core/services/periodo-activo.service';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { ETIQUETAS_ESTADO_NOMINA } from '../../nomina-mensual/presenters/admin-nominas.presenter';
import { formatearFechaHora } from '../../../shared/dominio/fecha';
import type { PreviredLineaExport, PreviredTrabajadorFila } from '../models/previred-export.model';

export const PERSISTENCIA_GRILLA_PREVIRED_EXPORT = 'previred-export-lineas-grid-v1';

export const COLUMNAS_PREVIRED_EXPORT: DataGridColumn<PreviredLineaExport>[] = [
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
    header: 'Código',
    field: 'codigoMovimiento',
    type: 'text',
    width: '6.5rem',
    minWidth: '6rem',
    align: 'center',
    headerClass: 'text-center',
    cellClass: 'text-center',
    priorityResponsive: 'primary',
    filterable: true,
  },
  {
    id: 'glosa',
    header: 'Glosa',
    field: 'glosa',
    type: 'text',
    width: '28%',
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

export function etiquetaOpcionNominaPrevired(nomina: NominaPeriodoResumen): string {
  const periodo = etiquetaPeriodoDesdeYm(nomina.periodo);
  const estado = ETIQUETAS_ESTADO_NOMINA[nomina.estado] ?? nomina.estado;
  return `${periodo} · ${nomina.empresaNombre} (${estado})`;
}

export function formatearMontoPrevired(monto: number): string {
  return new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }).format(monto);
}

export function formatearFechaExportacionPrevired(iso: string): string {
  return formatearFechaHora(iso);
}

export const PERSISTENCIA_GRILLA_PREVIRED_TRABAJADORES = 'previred-trabajadores-grid-v1';

function columnaMontoPrevired(
  id: string,
  header: string,
  field: keyof PreviredTrabajadorFila,
): DataGridColumn<PreviredTrabajadorFila> {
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
    priorityResponsive: 'secondary',
  };
}

/** Una fila por trabajador: ficha previsional, montos y si entra al archivo 105. */
export const COLUMNAS_PREVIRED_TRABAJADORES: DataGridColumn<PreviredTrabajadorFila>[] = [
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
    id: 'afp',
    header: 'AFP',
    field: 'afp',
    type: 'text',
    width: '8rem',
    minWidth: '6rem',
    filterable: false,
    priorityResponsive: 'secondary',
  },
  {
    id: 'salud',
    header: 'Salud',
    field: 'salud',
    type: 'text',
    width: '8rem',
    minWidth: '6rem',
    filterable: false,
    priorityResponsive: 'secondary',
  },
  columnaMontoPrevired('imponible', 'Imponible', 'baseImponible'),
  columnaMontoPrevired('cotAfp', 'Cot. AFP', 'cotizacionAfp'),
  columnaMontoPrevired('cotSalud', 'Cot. salud', 'cotizacionSalud'),
  columnaMontoPrevired('cotAfc', 'Cesantía', 'cotizacionCesantia'),
  {
    id: 'estado',
    header: 'Archivo 105',
    width: '8rem',
    minWidth: '7rem',
    sortable: false,
    filterable: false,
    priorityResponsive: 'primary',
  },
];

export function crearFiltrosTrabajadoresPrevired(): DataGridFilter<PreviredTrabajadorFila>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar',
      field: 'nombreTrabajador',
      type: 'text',
      operator: 'contains',
      matchMode: 'tokens',
      placeholder: 'Nombre, RUT, AFP o salud',
      predicate: (fila, value) => {
        const tokens = normalizarBusquedaPrevired(String(value ?? '')).split(' ').filter(Boolean);
        if (tokens.length === 0) return true;
        const texto = normalizarBusquedaPrevired(
          [fila.nombreTrabajador, fila.rut, fila.afp ?? '', fila.salud ?? ''].join(' '),
        );
        return tokens.every((t) => texto.includes(t));
      },
    },
    {
      id: 'estado',
      label: 'Archivo 105',
      field: 'rut',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos',
      options: [
        { label: 'Listos', value: 'listos' },
        { label: 'Con observaciones', value: 'observaciones' },
        { label: 'Fuera del archivo', value: 'fuera' },
      ],
      predicate: (fila, value) => {
        if (value === 'listos') return fila.exportable && fila.advertencias.length === 0;
        if (value === 'observaciones') return fila.advertencias.length > 0;
        if (value === 'fuera') return !fila.exportable;
        return true;
      },
    },
  ];
}

export type PreviredEstadoFila = 'listo' | 'revisar' | 'fuera';

export function estadoFilaPrevired(fila: PreviredTrabajadorFila): PreviredEstadoFila {
  if (!fila.exportable) return 'fuera';
  return fila.advertencias.length > 0 ? 'revisar' : 'listo';
}

export const ETIQUETA_ESTADO_FILA_PREVIRED: Readonly<Record<PreviredEstadoFila, string>> = {
  listo: 'Listo',
  revisar: 'Revisar',
  fuera: 'Fuera del archivo',
};

function normalizarBusquedaPrevired(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
