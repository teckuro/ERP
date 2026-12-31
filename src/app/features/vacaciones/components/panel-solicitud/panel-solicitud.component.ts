import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import type { SolicitudVacaciones } from '../../models/vacaciones.model';
import type { Revision } from '../../rules/revision-solicitud.rules';
import { redondearDias } from '../../rules/saldo-vacaciones.rules';
import { diasTexto, type FilaSolicitud } from '../../presenters/vacaciones-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

export interface Aprobacion {
  diasAnticipo: number;
  acuerdoAnticipo: boolean;
}

/** Ver, responder o anular una solicitud. */
@Component({
  selector: 'app-panel-solicitud',
  imports: [IconoAccionComponent, FormsModule, MessageBoxComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-vacaciones.css',
  ],
  templateUrl: './panel-solicitud.component.html',
})
export class PanelSolicitudComponent {
  readonly fila = input.required<FilaSolicitud>();
  readonly solicitud = input.required<SolicitudVacaciones>();
  /** Solo para las pendientes. */
  readonly revision = input<Revision | null>(null);
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly aprobar = output<Aprobacion>();
  readonly rechazar = output<string>();
  readonly anular = output<string>();
  readonly comprobante = output<void>();
  readonly cerrar = output<void>();

  private readonly id = computed(() => this.solicitud().id);
  readonly errorAcuerdo = linkedSignal({ source: this.id, computation: () => '' });
  readonly confirmando = signal<'rechazar' | 'anular' | null>(null);
  /** Se conserva si falla el envío; solo cambia con la solicitud. */
  readonly motivo = linkedSignal({ source: this.id, computation: () => '' });
  readonly errorMotivo = linkedSignal({ source: this.id, computation: () => '' });

  readonly pendiente = computed(() => this.fila().estado === 'sol');
  readonly vigente = computed(() => ['cur', 'apr', 'tom'].includes(this.fila().estado));
  readonly subtitulo = computed(
    () => `${this.fila().area}, ${this.fila().estadoTexto.toLowerCase()}`,
  );
  readonly anticipo = computed(() =>
    this.pendiente() ? redondearDias(this.revision()?.anticipo ?? 0) : 0,
  );
  private readonly claveAcuerdo = computed(() => {
    const { id, acuerdoAnticipo, diasAnticipo } = this.solicitud();
    const coincide = acuerdoAnticipo && redondearDias(diasAnticipo) === this.anticipo();
    return `${id}|${this.anticipo()}|${coincide}`;
  });
  /** Premarcada solo si se anticipa lo mismo que se acordó al registrar. */
  readonly acuerdo = linkedSignal({
    source: this.claveAcuerdo,
    computation: (clave) => clave.endsWith('true'),
  });
  readonly datos = computed(() => {
    const solicitud = this.solicitud();
    const revision = this.pendiente() ? this.revision() : null;
    const saldo = revision?.saldoDespues;
    return [
      { nombre: 'Desde', valor: formatearFecha(solicitud.desde) },
      { nombre: 'Hasta', valor: formatearFecha(solicitud.hasta) },
      // Al aprobar, la base vuelve a contar: en las pendientes se muestra lo de hoy.
      { nombre: 'Días hábiles', valor: String(revision?.dias ?? solicitud.diasHabiles) },
      { nombre: 'Pedidas el', valor: formatearFecha(solicitud.solicitadaEl) },
      ...(saldo === null || saldo === undefined
        ? []
        : [{ nombre: 'Saldo después', valor: diasTexto(saldo) }]),
      ...(solicitud.comentario ? [{ nombre: 'Comentario', valor: solicitud.comentario }] : []),
    ];
  });
  readonly empezada = computed(() => ['cur', 'tom'].includes(this.fila().estado));
  readonly mensajeAnular = computed(() => {
    if (this.empezada()) {
      return 'Úselo solo si se registró por error. Los días vuelven a su saldo.';
    }
    return this.pendiente()
      ? 'La solicitud queda anulada con su motivo.'
      : 'Los días vuelven a su saldo.';
  });
  readonly sePagan = computed(() => ['sol', 'cur', 'apr'].includes(this.fila().estado));

  constructor() {
    // Si falla, el mensaje queda en el panel: la ventana no debe taparlo.
    effect(() => {
      if (this.mensajeError()) this.confirmando.set(null);
    });
  }

  enviarAprobacion(): void {
    if (this.guardando() || !this.revision() || this.revision()!.bloqueos.length) return;
    const diasAnticipo = this.anticipo();
    if (diasAnticipo > 0 && !this.acuerdo()) {
      this.errorAcuerdo.set('Confirme que hay acuerdo por escrito.');
      return;
    }
    this.aprobar.emit({ diasAnticipo, acuerdoAnticipo: diasAnticipo > 0 });
  }

  preguntar(accion: 'rechazar' | 'anular'): void {
    this.errorMotivo.set('');
    this.confirmando.set(accion);
  }

  confirmar(): void {
    if (this.guardando()) return;
    const motivo = this.motivo().trim();
    if (!motivo) {
      this.errorMotivo.set('Escriba el motivo.');
      return;
    }
    const accion = this.confirmando();
    this.confirmando.set(null);
    if (accion === 'rechazar') this.rechazar.emit(motivo);
    if (accion === 'anular') this.anular.emit(motivo);
  }
}
