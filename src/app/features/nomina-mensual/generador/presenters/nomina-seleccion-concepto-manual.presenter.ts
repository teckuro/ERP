import type { ConceptoListado } from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type { SearchSelectOption } from '../../../../shared/components/ui/forms/search-select.component';
import type { MovimientoCategoria } from '../../models/movimiento-nomina.models';

export type ItemPickerConceptoManual =
  | {
      itemId: string;
      origen: 'catalogo';
      conceptoId: number;
      nombre: string;
      codigo: string;
      categoria: 'haber' | 'descuento';
      imponible: boolean;
      tributable: boolean;
    }
  | {
      itemId: string;
      origen: 'operativo';
      categoria: 'ausencia' | 'informativo';
      nombre: string;
      tipo: string;
    };

const ETIQUETAS_CATEGORIA: Record<MovimientoCategoria, string> = {
  haber: 'Haber',
  descuento: 'Descuento',
  ausencia: 'Ausencia',
  informativo: 'Informativo',
};

export function etiquetaCategoriaMovimientoManual(categoria: MovimientoCategoria): string {
  return ETIQUETAS_CATEGORIA[categoria] ?? categoria;
}

export function construirItemsPickerConceptoManual(
  conceptos: readonly ConceptoListado[],
  conAusencia = true,
): ItemPickerConceptoManual[] {
  const catalogo: ItemPickerConceptoManual[] = conceptos.map((concepto) => {
    const tipoUpper = (concepto.tipo ?? '').toUpperCase();
    const categoria: 'haber' | 'descuento' = tipoUpper === 'DESCUENTO' ? 'descuento' : 'haber';
    return {
      itemId: `cat:${concepto.idConcepto}`,
      origen: 'catalogo',
      conceptoId: concepto.idConcepto,
      nombre: concepto.nombre,
      codigo: concepto.codigo,
      categoria,
      imponible: concepto.imponible,
      tributable: concepto.tributable,
    };
  });

  const operativos: ItemPickerConceptoManual[] = [
    {
      itemId: 'op:AUSENCIA',
      origen: 'operativo',
      categoria: 'ausencia',
      nombre: 'Ausencia del período',
      tipo: 'AUSENCIA',
    },
    {
      itemId: 'op:INFORMATIVO',
      origen: 'operativo',
      categoria: 'informativo',
      nombre: 'Informativo del período',
      tipo: 'INFORMATIVO',
    },
  ];

  return [
    ...catalogo,
    ...operativos.filter((item) => conAusencia || item.categoria !== 'ausencia'),
  ].sort((a, b) => {
    const cat = a.categoria.localeCompare(b.categoria, 'es');
    if (cat !== 0) return cat;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

/** «Bono de producción», «Haber, código C104». */
export function opcionDeConcepto(item: ItemPickerConceptoManual): SearchSelectOption {
  return {
    value: item.itemId,
    label: item.nombre,
    description:
      item.origen === 'catalogo'
        ? `${etiquetaCategoriaMovimientoManual(item.categoria)}, código ${item.codigo}`
        : etiquetaCategoriaMovimientoManual(item.categoria),
  };
}
