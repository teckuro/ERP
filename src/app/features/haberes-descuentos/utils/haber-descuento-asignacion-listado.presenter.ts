import type {
  DataGridColumn,
  DataGridFilter,
  EstadoTono,
} from '../../../shared/components/ui/data-grid';
import { contieneBusqueda, textoBusqueda } from '../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearClp } from '../../../shared/dominio/moneda';
import type {
  ConceptoListado,
  HaberDescuentoAsignacionListado,
} from '../models/haber-descuento-asignacion.model';
import type { FilaGridHaberDescuento } from '../models/haber-descuento-asignacion-listado.vm';

type EstadoVigencia = FilaGridHaberDescuento['estadoVigencia'];

export const TONOS_VIGENCIA: Readonly<Record<EstadoVigencia, EstadoTono>> = {
  ACTIVA: 'listo',
  FUTURA: 'curso',
  VENCIDA: 'neutro',
  CERRADA: 'neutro',
  INVALIDA: 'critico',
};

const PERIODICIDADES: Readonly<Record<string, string>> = {
  MENSUAL: 'Mensual',
  QUINCENAL: 'Quincenal',
  OCASIONAL: 'Ocasional',
  UNICA: 'Única vez',
};

export function etiquetaPeriodicidad(valor: string | null): string {
  return PERIODICIDADES[valor ?? ''] ?? (valor?.trim() || '—');
}

/** Solo lo que está corriendo o por empezar se puede cambiar; lo demás es historial. */
export function esOperativa(fila: Pick<FilaGridHaberDescuento, 'estadoVigencia'>): boolean {
  return fila.estadoVigencia === 'ACTIVA' || fila.estadoVigencia === 'FUTURA';
}

export function etiquetaTipoConceptoHd(tipo: string | null): string {
  if (tipo === 'HABER') {
    return 'Haber';
  }
  if (tipo === 'DESCUENTO') {
    return 'Descuento';
  }
  if (tipo === 'APORTE_EMPLEADOR') {
    return 'Aporte empleador';
  }
  return tipo?.trim() ? tipo : '—';
}

export function etiquetaNaturalezaConcepto(n: string | null): string {
  if (n === 'IMPONIBLE') {
    return 'Imponible';
  }
  if (n === 'NO_IMPONIBLE') {
    return 'No imponible';
  }
  return n?.trim() ? n : '—';
}

export function formatPorcentajeAsignacion(value: number): string {
  return new Intl.NumberFormat('es-CL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function etiquetaValorAsignacion(row: HaberDescuentoAsignacionListado): string {
  if (row.tipoValor === 'PORCENTAJE') {
    return row.porcentaje == null ? '—' : `${formatPorcentajeAsignacion(row.porcentaje)} %`;
  }
  if (row.tipoValor === 'UF' || row.tipoValor === 'UTM') {
    return row.valorMoneda == null
      ? '—'
      : `${Number(row.valorMoneda).toLocaleString('es-CL', { maximumFractionDigits: 4 })} ${row.tipoValor}`;
  }
  return row.monto == null ? '—' : formatearClp(Number(row.monto));
}

type Columna = DataGridColumn<FilaGridHaberDescuento>;

export function crearColumnasGridHaberDescuento(): Columna[] {
  return [
    {
      id: 'nombreConcepto',
      filterable: false,
      header: 'Concepto',
      field: 'nombreConcepto',
      minWidth: '200px',
      hideable: false,
    },
    {
      id: 'tipoConcepto',
      filterable: false,
      header: 'Tipo',
      field: 'tipoConcepto',
      width: '116px',
      format: (_valor, fila) => etiquetaTipoConceptoHd(fila.tipoConcepto),
      priorityResponsive: 'tertiary',
    },
    {
      id: 'valorAsignacion',
      filterable: false,
      header: 'Valor',
      field: 'valorAsignacion',
      align: 'right',
      width: '136px',
      sortable: false,
      hideable: false,
      priorityResponsive: 'secondary',
    },
    {
      id: 'estadoVigenciaEtiqueta',
      filterable: false,
      header: 'Estado',
      field: 'estadoVigenciaEtiqueta',
      width: '112px',
      priorityResponsive: 'secondary',
    },
    {
      id: 'vigenciaInicio',
      filterable: false,
      header: 'Desde',
      field: 'vigenciaInicio',
      width: '116px',
      format: (valor) => formatearFecha(valor as string | null),
      priorityResponsive: 'tertiary',
    },
    {
      id: 'vigenciaFin',
      filterable: false,
      header: 'Hasta',
      field: 'vigenciaFin',
      width: '120px',
      format: (valor) => (valor ? formatearFecha(valor as string) : 'Sin término'),
      priorityResponsive: 'tertiary',
    },
    {
      id: 'periodicidad',
      filterable: false,
      header: 'Cada cuánto',
      field: 'periodicidad',
      width: '124px',
      format: (valor) => etiquetaPeriodicidad(valor as string | null),
      visible: false,
      priorityResponsive: 'tertiary',
    },
    {
      id: 'codigoLre',
      filterable: false,
      header: 'Código del libro',
      field: 'codigoLre',
      width: '138px',
      format: (valor) => String(valor || '—'),
      priorityResponsive: 'tertiary',
    },
    {
      id: 'naturalezaConcepto',
      filterable: false,
      header: 'Naturaleza',
      field: 'naturalezaConcepto',
      width: '130px',
      format: (_valor, fila) => etiquetaNaturalezaConcepto(fila.naturalezaConcepto),
      visible: false,
      priorityResponsive: 'tertiary',
    },
    {
      id: 'acciones',
      header: 'Acciones',
      width: '104px',
      align: 'center',
      sortable: false,
      hideable: false,
      priorityResponsive: 'secondary',
    },
  ];
}

export function crearFiltrosGridHaberDescuento(): DataGridFilter<FilaGridHaberDescuento>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar',
      field: 'busqueda',
      type: 'text',
      placeholder: 'Nombre o código',
      predicate: contieneBusqueda,
    },
    {
      id: 'estadoVigencia',
      label: 'Estado',
      field: 'estadoVigencia',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todas',
      initialValue: 'OPERATIVAS',
      options: [
        { label: 'Activas y futuras', value: 'OPERATIVAS' },
        { label: 'Activas', value: 'ACTIVA' },
        { label: 'Futuras', value: 'FUTURA' },
        { label: 'Vencidas', value: 'VENCIDA' },
        { label: 'Cerradas', value: 'CERRADA' },
        { label: 'Inválidas', value: 'INVALIDA' },
      ],
      predicate: (row, value) => {
        if (typeof value !== 'string' || value === '') {
          return true;
        }
        if (value === 'OPERATIVAS') {
          return esOperativa(row);
        }
        return row.estadoVigencia === value;
      },
    },
  ];
}

export function aFilasGridHaberDescuento(
  rows: readonly HaberDescuentoAsignacionListado[],
): FilaGridHaberDescuento[] {
  return rows.map((r) => {
    const estadoVigencia = r.estadoVigencia ?? 'INVALIDA';
    return {
      ...r,
      estadoVigencia,
      estadoVigenciaEtiqueta: r.estadoVigenciaEtiqueta ?? 'Inválida',
      valorAsignacion: etiquetaValorAsignacion(r),
      busqueda: textoBusqueda([r.nombreConcepto, r.codigoConcepto, r.codigoLre]),
    };
  });
}

export function normalizarTextoConcepto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function debeMostrarCuotasRecurrente(
  concepto: Pick<ConceptoListado, 'codigo' | 'nombre' | 'tipo' | 'naturaleza'> | null,
): boolean {
  if (!concepto) {
    return false;
  }
  const texto = normalizarTextoConcepto(
    [concepto.codigo, concepto.nombre, concepto.tipo, concepto.naturaleza]
      .filter(Boolean)
      .join(' '),
  );
  return ['prestamo', 'anticipo', 'reintegro', 'cuota', 'pactado'].some((token) =>
    texto.includes(token),
  );
}
