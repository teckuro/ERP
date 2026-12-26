import { ChangeDetectionStrategy, Component, EventEmitter, Output, ViewEncapsulation, computed, inject } from '@angular/core';

import { MessageBoxComponent } from '../../../../../../../shared/components/ui/feedback/message-box/message-box.component';
import type {
  MessageBoxAction,
  MessageBoxSection,
} from '../../../../../../../shared/components/ui/feedback/message-box/message-box.types';
import type { DiferenciaParametroBase } from '../../../../models/nomina-parametros-base.models';
import { describirDiferencias } from '../../../../presenters/nomina-parametros-diferencias.presenter';
import { NominaParametrosBaseAccesoService } from '../../../../services/nomina-parametros-base-acceso.service';
import { NominaMensualV2OrquestadorPort } from '../../facade/nomina-mensual-v2-orquestador.port';

const SECCIONES_MSG_BOX_BLOQUEO_PARAMETROS: MessageBoxSection[] = [
  {
    title: 'Pendiente',
    text: 'Complete los datos del mes antes de preparar la nómina.',
    tone: 'attention',
  },
];

const SECCIONES_MSG_BOX_REVISION_PARAMETROS: MessageBoxSection[] = [
  {
    title: 'Observaciones',
    text: 'Puede continuar, pero quedarán pendientes para revisar más adelante.',
    tone: 'attention',
  },
];

@Component({
  selector: 'app-nomina-mensual-v2-overlays',
  standalone: true,
  imports: [MessageBoxComponent],
  templateUrl: './nomina-mensual-v2-overlays.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class NominaMensualV2OverlaysComponent {
  readonly orquestador = inject(NominaMensualV2OrquestadorPort);
  private readonly accesoBaseService = inject(NominaParametrosBaseAccesoService);

  readonly seccionesMsgBoxRevisionParametros = SECCIONES_MSG_BOX_REVISION_PARAMETROS;
  private readonly puedeActualizarBase = computed(
    () => this.accesoBaseService.resolverPermisos().puedeActualizarBaseEnDiferencias,
  );
  readonly mensajeDiferencias = computed(() =>
    this.puedeActualizarBase()
      ? 'Elija si mantiene la configuración guardada o la actualiza con los valores actuales.'
      : 'La nómina seguirá con la configuración guardada. Solo administración puede actualizarla.',
  );
  /** Con acciones propias, la X y la tecla Esc solo cierran: no eligen por el usuario. */
  readonly accionesDiferencias = computed((): MessageBoxAction[] => [
    ...(this.puedeActualizarBase()
      ? [{ label: 'Actualizar', value: 'actualizar', role: 'secondary', align: 'left' } as const]
      : [{ label: 'Cancelar', value: 'cancelar', role: 'secondary', align: 'left' } as const]),
    { label: 'Mantener configuración', value: 'mantener', role: 'primary', align: 'right' },
  ]);

  seccionesMsgBoxBloqueoParametros(pendientes?: readonly string[]): MessageBoxSection[] {
    if (!pendientes?.length) {
      return SECCIONES_MSG_BOX_BLOQUEO_PARAMETROS;
    }
    return [
      {
        title: 'Pendientes obligatorios',
        text: 'Complete estos datos del mes antes de preparar la nómina.',
        tone: 'attention',
        items: [...pendientes],
      },
    ];
  }

  @Output() cerrarModal = new EventEmitter<void>();
  @Output() confirmarAvanceConRevision = new EventEmitter<void>();
  @Output() confirmarGuardarBaseYContinuar = new EventEmitter<void>();
  @Output() confirmarMantenerBaseYContinuar = new EventEmitter<void>();
  @Output() solicitarActualizarBase = new EventEmitter<void>();
  @Output() confirmarActualizarBaseYContinuar = new EventEmitter<void>();

  seccionesPrepararNomina(preview: {
    seccionesListas: number;
    seccionesTotales: number;
    controlesVerificados: number;
    totalParametrosCongelados: number;
  }): MessageBoxSection[] {
    return [
      {
        title: 'Base a guardar',
        text: `${preview.seccionesListas}/${preview.seccionesTotales} secciones listas. ${preview.totalParametrosCongelados} parámetros guardados.`,
        tone: 'neutral',
      },
    ];
  }

  seccionesTablaDiferencias(diferencias: DiferenciaParametroBase[]): MessageBoxSection[] {
    return [
      {
        title: 'Qué cambió',
        tone: 'attention',
        items: describirDiferencias(diferencias),
      },
    ];
  }

  elegirEnDiferencias(accion: string): void {
    if (accion === 'mantener') this.confirmarMantenerBaseYContinuar.emit();
    else if (accion === 'actualizar') this.solicitarActualizarBase.emit();
    else this.cerrarModalDiferenciasBase();
  }

  cerrarModalAvanceParametros(): void {
    this.orquestador.modalAvanceParametros.set(null);
    this.cerrarModal.emit();
  }

  cerrarModalPrepararNomina(): void {
    this.orquestador.modalPrepararNomina.set(null);
    this.cerrarModal.emit();
  }

  cerrarModalDiferenciasBase(): void {
    this.orquestador.modalDiferenciasParametrosBase.set(null);
    this.cerrarModal.emit();
  }

  cerrarModalActualizarBase(): void {
    this.orquestador.modalActualizarParametrosBase.set(null);
    this.cerrarModal.emit();
  }

  cerrarModalTablaDiferencias(): void {
    this.orquestador.modalTablaDiferenciasParametrosBase.set(null);
    this.cerrarModal.emit();
  }
}
