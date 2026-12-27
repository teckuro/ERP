import { etiquetaPeriodoDesdeYm } from '../../../../core/services/periodo-activo.service';
import type { MovimientoVista } from '../models/movimiento-vista.model';

export interface AvisoMovimientos {
  contexto: string;
  titulo: string;
  detalle: string;
  cantidad: number;
  /** El primero que hay que revisar. */
  movimiento: MovimientoVista;
}

/** Lo que falta autorizar en el mes; `null` si no hay nada pendiente. */
export function avisoMovimientos(
  movimientos: readonly MovimientoVista[],
  periodo: string,
): AvisoMovimientos | null {
  const pendientes = movimientos.filter((movimiento) => movimiento.estado === 'autorizar');
  if (pendientes.length === 0) return null;
  const [primero] = pendientes;
  return {
    contexto: etiquetaPeriodoDesdeYm(periodo),
    titulo:
      pendientes.length === 1
        ? 'Falta autorizar 1 movimiento'
        : `Falta autorizar ${pendientes.length} movimientos`,
    detalle: `${primero.nombre} de ${primero.persona}${pendientes.length > 1 ? ' y otros' : ''}. No entran a la nómina hasta autorizarlos.`,
    cantidad: pendientes.length,
    movimiento: primero,
  };
}

export function textoGuardado(porAutorizar: boolean, cuantos: number): string {
  const base =
    cuantos === 1 ? 'Movimiento registrado' : `Movimiento registrado para ${cuantos} personas`;
  return porAutorizar ? `${base}, falta autorizarlo` : base;
}
