import type { ConceptoMantenimientoFila } from '../models/haber-descuento-asignacion.model';

export type ConceptoLreEstadoUi =
  | 'directo_con_codigo'
  | 'requiere_asignacion'
  | 'pendiente_normativo'
  | 'deriva_operativa'
  | 'no_exportable';

export type ConceptoLreEstadoInput = Pick<
  ConceptoMantenimientoFila,
  | 'idCatalogoLre'
  | 'codigoLre'
  | 'estrategiaLre'
  | 'requiereExportacionLre'
>;

const ESTRATEGIAS_PENDIENTE: ReadonlySet<string> = new Set([
  'PENDIENTE_NORMATIVO',
  'DESCOMPONER_CONCEPTO',
]);

const ESTRATEGIAS_DERIVA: ReadonlySet<string> = new Set([
  'DERIVA_DIAS_TRABAJADOS',
  'DERIVA_REBAJA_TRIBUTARIA',
]);

export function clasificarEstadoLreConcepto(row: ConceptoLreEstadoInput): ConceptoLreEstadoUi {
  const estrategia = (row.estrategiaLre ?? 'DIRECTO').trim().toUpperCase();

  if (!row.requiereExportacionLre || estrategia === 'NO_EXPORTABLE') {
    return 'no_exportable';
  }

  if (ESTRATEGIAS_DERIVA.has(estrategia)) {
    return 'deriva_operativa';
  }

  if (ESTRATEGIAS_PENDIENTE.has(estrategia)) {
    return 'pendiente_normativo';
  }

  if ((row.codigoLre ?? '').trim() || row.idCatalogoLre != null) {
    return 'directo_con_codigo';
  }

  if (estrategia === 'DIRECTO') {
    return 'requiere_asignacion';
  }

  return 'pendiente_normativo';
}
