/**
 * Columnas y filtros para elegir una nómina con liquidaciones (Libro de remuneraciones y Previred).
 */

import type {
  DataGridColumn,
  DataGridFilter,
} from '../../../shared/components/ui/data-grid/data-grid.types';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type {
  EstadoNomina,
  NominaPeriodoResumen,
} from '../../nomina-mensual/models/nomina-periodo.models';
import { ETIQUETAS_ESTADO_NOMINA } from '../../nomina-mensual/presenters/admin-nominas.presenter';

export const COLUMNAS_SELECCION_NOMINA_LIQUIDACION: DataGridColumn<NominaPeriodoResumen>[] = [
  {
    id: 'periodo',
    header: 'Período',
    field: 'periodo',
    type: 'text',
    width: '9rem',
    minWidth: '8rem',
    priorityResponsive: 'primary',
    hideable: false,
    filterable: false,
  },
  {
    id: 'empresa',
    header: 'Empresa',
    field: 'empresaNombre',
    type: 'text',
    width: '24%',
    minWidth: '12rem',
    priorityResponsive: 'primary',
    filterable: false,
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'estado',
    type: 'text',
    width: '9rem',
    minWidth: '8rem',
    align: 'center',
    headerClass: 'text-center',
    cellClass: 'text-center',
    priorityResponsive: 'primary',
    filterable: false,
  },
  {
    id: 'liquido',
    header: 'Líquido',
    field: 'totalLiquido',
    type: 'number',
    width: '8rem',
    minWidth: '7rem',
    align: 'right',
    headerClass: 'text-right',
    cellClass: 'text-right',
    priorityResponsive: 'secondary',
    filterable: false,
  },
  {
    id: 'acciones',
    header: 'Acciones',
    width: '9.5rem',
    minWidth: '9rem',
    align: 'center',
    sortable: false,
    hideable: false,
    filterable: false,
    headerClass: 'text-center',
    cellClass: 'text-center',
  },
];

function normalizarTextoBusquedaLiquidacion(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function textoBusquedaNominaLiquidacion(fila: NominaPeriodoResumen): string {
  return normalizarTextoBusquedaLiquidacion([
    fila.empresaNombre,
    fila.periodo,
    formatearPeriodo(fila.periodo),
    ETIQUETAS_ESTADO_NOMINA[fila.estado],
  ].join(' '));
}

/** Filtros del modal de búsqueda de nómina (liquidada/cerrada con comprobantes). */
export function crearFiltrosSeleccionNominaLiquidacion(
  resumenes: readonly NominaPeriodoResumen[],
): DataGridFilter<NominaPeriodoResumen>[] {
  const periodos = [...new Set(resumenes.map((r) => r.periodo))].sort().reverse();
  const estadosPresentes = [...new Set(resumenes.map((r) => r.estado))];

  const filtros: DataGridFilter<NominaPeriodoResumen>[] = [
    {
      id: 'busqueda',
      label: 'Buscar',
      field: 'empresaNombre',
      type: 'text',
      operator: 'contains',
      matchMode: 'tokens',
      placeholder: 'Empresa, período o estado',
      predicate: (fila, value) => {
        const termino = String(value ?? '').trim();
        if (!termino) return true;
        const tokens = normalizarTextoBusquedaLiquidacion(termino).split(/\s+/).filter(Boolean);
        const texto = textoBusquedaNominaLiquidacion(fila);
        return tokens.every((token) => texto.includes(token));
      },
    },
  ];

  if (periodos.length > 1) {
    filtros.push({
      id: 'periodo',
      label: 'Período',
      field: 'periodo',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos los períodos',
      options: periodos.map((p) => ({ label: formatearPeriodo(p), value: p })),
    });
  }

  if (estadosPresentes.length > 1) {
    filtros.push({
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos los estados',
      options: estadosPresentes.map((estado) => ({
        label: ETIQUETAS_ESTADO_NOMINA[estado as EstadoNomina],
        value: estado,
      })),
    });
  }

  return filtros;
}
