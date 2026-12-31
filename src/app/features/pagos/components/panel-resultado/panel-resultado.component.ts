import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { DetallePago, Rechazo } from '../../models/pago.model';
import { MOTIVOS_RECHAZO, plural } from '../../presenters/pagos-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Marcar lo que el banco rechazó; lo demás queda pagado. */
@Component({
  selector: 'app-panel-resultado-pago',
  imports: [IconoAccionComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-resultado.component.css',
  ],
  templateUrl: './panel-resultado.component.html',
})
export class PanelResultadoPagoComponent {
  readonly glosa = input.required<string>();
  readonly detalle = input<readonly DetallePago[] | null>(null);
  readonly errorDetalle = input('');
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly registrar = output<Rechazo[]>();
  readonly volver = output<void>();
  readonly cerrar = output<void>();

  /** Por id de detalle: presente si fue rechazado; vacío mientras no tenga motivo. */
  readonly rechazos = signal<ReadonlyMap<number, string>>(new Map());
  readonly conCambios = computed(() => this.rechazos().size > 0);
  readonly intentado = signal(false);
  readonly motivos = MOTIVOS_RECHAZO;
  readonly clp = formatearClp;

  readonly boton = computed(() => {
    const rechazadas = this.rechazos().size;
    if (!rechazadas) return 'Todas quedaron pagadas';
    const pagadas = (this.detalle()?.length ?? 0) - rechazadas;
    return `Registrar ${plural(pagadas, 'pagada', 'pagadas')} y ${plural(rechazadas, 'rechazada', 'rechazadas')}`;
  });

  marcar(id: number, rechazado: boolean): void {
    const rechazos = new Map(this.rechazos());
    if (rechazado) rechazos.set(id, '');
    else rechazos.delete(id);
    this.rechazos.set(rechazos);
  }

  motivo(id: number, motivo: string): void {
    this.rechazos.set(new Map(this.rechazos()).set(id, motivo));
  }

  enviar(): void {
    if (this.guardando() || !this.detalle()?.length) return;
    this.intentado.set(true);
    const rechazos = [...this.rechazos()];
    if (rechazos.some(([, motivo]) => !motivo)) return;
    this.registrar.emit(rechazos.map(([idDetalle, motivo]) => ({ idDetalle, motivo })));
  }
}
