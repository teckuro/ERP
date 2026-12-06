import type { VerificacionCalculoServidor } from '../../models/calculo-servidor-verificacion.models';
import type { PasoAviso } from '../containers/nomina-mensual-v2-container/components/nomina-mensual-v2-paso-marco/nomina-mensual-v2-paso-marco.component';

/**
 * CALC-SRV-01: qué muestra el paso Cálculo según la última verificación del
 * servidor. Solo cuenta si verificó el cálculo vigente (mismo snapshot): una
 * verificación de un cálculo anterior no dice nada del actual.
 */
export interface VistaVerificacionServidor {
  /** El servidor obtuvo el mismo resultado para el cálculo vigente. */
  verificado: boolean;
  /** Aviso a mostrar si el servidor obtuvo montos distintos. */
  aviso: PasoAviso | null;
}

const SIN_VERIFICACION: VistaVerificacionServidor = { verificado: false, aviso: null };

export function presentarVerificacionServidor(
  verificacion: VerificacionCalculoServidor | null,
  idCalculoVigente: number | null | undefined,
): VistaVerificacionServidor {
  if (!verificacion || idCalculoVigente == null || verificacion.idCalculoPeriodo !== idCalculoVigente) {
    return SIN_VERIFICACION;
  }
  if (verificacion.coincide) {
    return { verificado: true, aviso: null };
  }
  const n = verificacion.trabajadoresConDiferencia;
  const trabajadores = n === 1 ? '1 trabajador' : `${n} trabajadores`;
  return {
    verificado: false,
    aviso: {
      id: 'verificacion-servidor',
      tono: 'revisar',
      texto:
        `La verificación del servidor obtuvo montos distintos en ${trabajadores}. ` +
        'Recalcule la nómina; si el aviso sigue, revise los datos de esos trabajadores antes de cerrar.',
    },
  };
}
