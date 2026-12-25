import type { LiquidacionAccionUiEstado } from '../rules/liquidaciones-acciones-ui.rules';
import type { LiquidacionTrabajador } from './liquidacion-oficial.model';

export type VistaLiquidaciones = 'todas' | 'por-pagar' | 'pagadas';

export type EstadoLiquidacionVista = 'autorizar' | 'rectificar' | 'pagar' | 'pagada';

/** Una fila del listado: lo que se ve más la liquidación guardada. */
export interface LiquidacionFila {
  id: number;
  nombre: string;
  rut: string;
  departamento: string;
  cargo: string;
  estado: EstadoLiquidacionVista;
  estadoTexto: string;
  ordenEstado: number;
  /** Estado guardado en la base: define qué acciones acepta. */
  estadoRevision: LiquidacionAccionUiEstado;
  /** Tiene el pago registrado, aunque después se haya pedido rectificarla. */
  pagada: boolean;
  /** Fecha ISO o vacío. */
  pagadaEl: string;
  haberes: number;
  descuentos: number;
  liquido: number;
  busqueda: string;
  liquidacion: LiquidacionTrabajador;
}

export interface LineaLiquidacionVista {
  nombre: string;
  /** Cómo se obtuvo. Ej.: «10 % de $900.000». */
  nota: string;
  monto: number;
}

export interface DocumentoLiquidacionVista {
  haberes: LineaLiquidacionVista[];
  descuentos: LineaLiquidacionVista[];
  aportes: LineaLiquidacionVista[];
  totalAportes: number;
  /** Porcentaje de los haberes que recibe la persona; `null` si no hay haberes. */
  porcentajeLiquido: number | null;
}

export type AccionLiquidacion =
  | 'autorizar'
  | 'registrar_pago'
  | 'enviar_documento'
  | 'solicitar_rectificacion'
  | 'rectificar_nomina';
