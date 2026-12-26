/** Lo que falta para terminar la nómina, dicho en una línea (campana y franja móvil). */

import type { ShellAviso } from '../../../../layout/shell-page-context.service';
import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import type { EstadoNomina, NominaPeriodo } from '../../models/nomina-periodo.models';
import { estadoNominaToLabel } from '../../presenters/admin-nominas.presenter';
import { esCalculoNoVigente } from '../containers/nomina-mensual-v2-container/facade/nomina-mensual-v2-navegacion';
import { contar, contarPendientes } from './nomina-pasos-vista.presenter';

const FALTA_POR_ESTADO: Readonly<Record<EstadoNomina, string | null>> = {
  borrador: 'Falta confirmar los parámetros',
  dotacion_generada: 'Falta confirmar la dotación',
  en_revision: 'Falta calcular la nómina',
  calculada: 'Falta validar la nómina',
  validada: 'Falta aprobar la nómina',
  aprobada: 'Falta generar las liquidaciones',
  liquidada: 'Falta cerrar la nómina',
  reabierta: 'Falta calcular la nómina de nuevo',
  cerrada: null,
  anulada: null,
};

/** `null`: no falta nada. */
export function construirAvisoGenerador(
  nomina: NominaPeriodo | null,
  movimientosPendientes: number | null,
  /** Por qué el cálculo vigente quedó antiguo; `null` si sigue al día. */
  motivoRecalcular: string | null = null,
): ShellAviso | null {
  if (!nomina) return null;
  const falta = FALTA_POR_ESTADO[nomina.estado];
  if (falta === null) return null;
  const contexto = `${formatearPeriodo(nomina.periodo)}, ${estadoNominaToLabel(nomina.estado).toLowerCase()}`;

  const criticas = contarPendientes(nomina, 'critica');
  const advertencias = contarPendientes(nomina, 'advertencia');
  if (criticas + advertencias > 0) {
    return {
      contexto,
      titulo:
        criticas > 0
          ? `${contar(criticas, 'observación impide', 'observaciones impiden')} aprobar la nómina`
          : contar(advertencias, 'advertencia por decidir', 'advertencias por decidir'),
      cantidad: criticas + advertencias,
    };
  }
  if (motivoRecalcular || esCalculoNoVigente(nomina.evidenciaCalculo)) {
    return {
      contexto,
      titulo: 'Hay que recalcular la nómina',
      detalle:
        motivoRecalcular ?? 'La dotación o los movimientos cambiaron después del último cálculo.',
      cantidad: 1,
    };
  }
  const editable = ['dotacion_generada', 'en_revision', 'reabierta'].includes(nomina.estado);
  if (editable && (movimientosPendientes ?? 0) > 0) {
    return {
      contexto,
      titulo: contar(movimientosPendientes!, 'movimiento por cargar', 'movimientos por cargar'),
      cantidad: movimientosPendientes!,
    };
  }
  return { contexto, titulo: falta };
}
