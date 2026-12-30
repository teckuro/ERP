import type { ConceptoListado } from '../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type {
  ItemMovimientoTrabajador,
  MovimientoCategoria,
  MovimientoUnidad,
} from '../models/movimiento-nomina.models';
import { etiquetaMotivoAusencia } from '../novedades/models/motivo-ausencia.model';
import type { NovedadMensual } from '../novedades/models/novedad-mensual.model';
import { novedadPorAutorizar } from '../novedades/rules/novedades-mensuales.rules';
import { fechaHastaDesdeCantidad } from '../novedades/utils/novedades-ausencia-rango.util';

/** Misma clasificación que el cálculo y que `listar_movimientos_trabajadores_nomina`. */
export function categoriaDeRegistrado({
  categoria,
  tipoMovimiento,
}: Pick<NovedadMensual, 'categoria' | 'tipoMovimiento'>): MovimientoCategoria {
  if (categoria === 'ausencia_descuento_tiempo' || categoria === 'licencia_permiso') {
    return 'ausencia';
  }
  if (categoria === 'anticipo_descuento_unico' || tipoMovimiento === 'descuento') {
    return 'descuento';
  }
  if (
    categoria === 'haber_variable' ||
    categoria === 'tiempo_trabajado_adicional' ||
    tipoMovimiento === 'haber'
  ) {
    return 'haber';
  }
  return 'informativo';
}

/** Lo registrado en Movimientos y las licencias, para el detalle de la persona en la nómina. */
export function itemsDeRegistrados(
  novedades: readonly NovedadMensual[],
  conceptos: readonly Pick<ConceptoListado, 'idConcepto' | 'nombre'>[],
): ItemMovimientoTrabajador[] {
  const nombres = new Map(conceptos.map((c) => [c.idConcepto, c.nombre]));
  return novedades
    .filter(({ estado }) => estado === 'aprobada' || novedadPorAutorizar(estado))
    .map((novedad): ItemMovimientoTrabajador => {
      const categoria = categoriaDeRegistrado(novedad);
      return {
        itemId: `reg::${novedad.idNovedad}`,
        origen: 'registrado',
        estado: novedad.estado === 'aprobada' ? 'aplicado' : 'por-autorizar',
        concepto:
          categoria === 'ausencia'
            ? etiquetaMotivoAusencia(novedad.codigoMotivoAusencia) || 'Ausencia'
            : (nombres.get(novedad.idConcepto ?? 0) ?? 'Concepto no disponible'),
        categoria,
        monto: novedad.monto ?? undefined,
        cantidad: novedad.cantidad ?? undefined,
        unidad: (novedad.unidad as MovimientoUnidad | null) ?? undefined,
        vigenciaDesde: novedad.fechaEvento ?? undefined,
        vigenciaHasta:
          (categoria === 'ausencia' &&
            novedad.fechaEvento &&
            fechaHastaDesdeCantidad(novedad.fechaEvento, novedad.cantidad)) ||
          undefined,
        glosa: novedad.observacion?.trim() || undefined,
      };
    });
}
