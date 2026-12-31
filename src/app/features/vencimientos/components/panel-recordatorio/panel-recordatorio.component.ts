import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import type { Recordatorio } from '../../models/vencimiento.model';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

@Component({
  selector: 'app-panel-recordatorio',
  imports: [IconoAccionComponent, MessageBoxComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  template: `
    @let datos = recordatorio();
    <app-panel-lateral [titulo]="datos.titulo" subtitulo="Recordatorio" (cerrar)="salir()">
      @if (mensajeError()) {
        <p class="nota nota--error" role="alert">{{ mensajeError() }}</p>
      }
      <dl>
        <div class="par">
          <dt>Fecha límite</dt>
          <dd class="sin-cortar">{{ fecha() }}</dd>
        </div>
        <div class="par">
          <dt>
            Detalle
            <small>{{ datos.detalle || 'Sin detalle' }}</small>
          </dt>
        </div>
      </dl>

      <div pie class="pie">
        @if (puedeEditar()) {
          <button
            type="button"
            class="boton boton--principal"
            data-testid="marcar-recordatorio"
            [disabled]="guardando()"
            (click)="marcar.emit(!datos.listo)"
          >
            <app-icono-accion [de]="datos.listo ? 'Volver a pendiente' : 'Marcar como listo'" />
            {{ datos.listo ? 'Volver a pendiente' : 'Marcar como listo' }}
          </button>
          <button
            type="button"
            class="boton"
            data-testid="eliminar-recordatorio"
            [disabled]="guardando()"
            (click)="confirmando.set(true)"
          >
            <app-icono-accion de="Eliminar" />
            Eliminar
          </button>
        }
      </div>
    </app-panel-lateral>

    @if (confirmando()) {
      <app-message-box
        variant="decision"
        mode="modal"
        width="sm"
        title="¿Eliminar este recordatorio?"
        message="Dejará de verlo toda la empresa."
        primaryLabel="Eliminar"
        secondaryLabel="Cancelar"
        (action)="confirmar()"
        (secondary)="confirmando.set(false)"
        (dismiss)="confirmando.set(false)"
      />
    }
  `,
})
export class PanelRecordatorioComponent {
  readonly recordatorio = input.required<Recordatorio>();
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');
  readonly marcar = output<boolean>();
  readonly eliminar = output<void>();
  readonly cerrar = output<void>();

  readonly confirmando = signal(false);
  readonly fecha = computed(() => formatearFecha(this.recordatorio().fecha));

  confirmar(): void {
    this.confirmando.set(false);
    this.eliminar.emit();
  }

  salir(): void {
    if (!this.guardando()) this.cerrar.emit();
  }
}
