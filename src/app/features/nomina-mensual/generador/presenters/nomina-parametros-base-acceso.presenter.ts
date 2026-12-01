import type {
  ModalAccesoBaseParametrosPort,
  VistaModalAccesoBaseParametros,
} from '../models/nomina-parametros-base-acceso.models';
import type { MessageBoxSection } from '../../../../shared/components/ui/feedback/message-box/message-box.types';

export const SECCIONES_MSG_BOX_SIN_PERMISO_RECARGA_BASE: MessageBoxSection[] = [
  {
    title: 'Configuración ya preparada',
    text: 'La configuración de parámetros de este período ya está guardada. Solo un administrador puede volver a cargarla con los valores actuales.',
    tone: 'attention',
  },
];

export function seccionesMsgBoxConfirmarRecargaBase(periodoEtiqueta: string): MessageBoxSection[] {
  return [
    {
      title: `Período ${periodoEtiqueta}`,
      text: 'Se reemplazará la configuración guardada por los parámetros actuales del mantenedor.',
      tone: 'attention',
    },
    {
      title: 'Repercusiones',
      text: 'Quedará un nuevo registro en la trazabilidad del paso Parámetros. Si ya avanzó, revise los pasos posteriores.',
      tone: 'attention',
    },
    {
      title: 'Recomendación',
      text: 'Use esta acción solo si corrigió valores en Parámetros y necesita que el cálculo use la versión actual.',
      tone: 'neutral',
    },
  ];
}

export const MENSAJE_SIN_PERMISO_RECARGA_BASE =
  'La configuración del período ya está preparada. Pida acceso a administración si necesita actualizar los parámetros guardados.';

export const MENSAJE_CONFIRMAR_RECARGA_BASE =
  'Volver a preparar o actualizar la configuración guardará de nuevo los parámetros actuales para este período.';

export function construirVistaModalAccesoBase(
  modal: ModalAccesoBaseParametrosPort,
): VistaModalAccesoBaseParametros {
  switch (modal.tipo) {
    case 'sinPermiso':
      return {
        variant: 'blocked',
        title: 'Configuración ya preparada',
        message: MENSAJE_SIN_PERMISO_RECARGA_BASE,
        sections: SECCIONES_MSG_BOX_SIN_PERMISO_RECARGA_BASE,
        primaryLabel: 'Entendido',
      };
    case 'confirmarRecargaBase':
      return {
        variant: 'decision',
        title: `Recargar configuración de ${modal.periodoEtiqueta}`,
        message: MENSAJE_CONFIRMAR_RECARGA_BASE,
        sections: seccionesMsgBoxConfirmarRecargaBase(modal.periodoEtiqueta),
        primaryLabel: 'Continuar',
        secondaryLabel: 'Cancelar',
      };
  }
}
