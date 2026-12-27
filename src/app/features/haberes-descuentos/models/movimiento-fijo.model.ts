import type { HaberDescuentoTipoValor } from './haber-descuento-asignacion.model';

/** Lo que se escribe al registrar o editar un movimiento fijo. */
export interface FormularioMovimientoFijo {
  idConcepto: number | null;
  idContrato: number | null;
  tipoValor: HaberDescuentoTipoValor;
  /** Como lo escribe la persona: «80.000» o «1,5». */
  valor: string;
  periodicidad: string;
  desde: string;
  hasta: string;
  observacion: string;
  activo: boolean;
}
