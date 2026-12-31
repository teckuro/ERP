import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { MessageBoxComponent } from '../../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { MovimientoVista } from '../../models/movimiento-vista.model';
import {
  accionesMovimiento,
  datosMovimiento,
  textosConfirmacion,
  type AccionMovimiento,
} from '../../presenters/movimiento-detalle.presenter';
import { IconoAccionComponent } from '../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

export interface DecisionMovimiento {
  accion: Exclude<AccionMovimiento, 'editar'>;
  motivo: string;
}

/** Un movimiento con sus datos y lo que se puede hacer con él. */
@Component({
  selector: 'app-panel-detalle-movimiento',
  imports: [
    IconoAccionComponent,
    FormsModule,
    MessageBoxComponent,
    PanelLateralComponent,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  templateUrl: './panel-detalle-movimiento.component.html',
})
export class PanelDetalleMovimientoComponent {
  readonly movimiento = input.required<MovimientoVista>();
  readonly periodo = input.required<string>();
  readonly conVolver = input(false);
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');
  readonly cerrar = output<void>();
  readonly volver = output<void>();
  readonly editar = output<void>();
  readonly decidir = output<DecisionMovimiento>();

  readonly datos = computed(() => datosMovimiento(this.movimiento(), this.periodo()));
  readonly acciones = computed(() =>
    this.puedeEditar() ? accionesMovimiento(this.movimiento(), this.periodo()) : [],
  );
  readonly confirmando = signal<Exclude<AccionMovimiento, 'editar'> | null>(null);
  readonly textos = computed(() => {
    const accion = this.confirmando();
    return accion ? textosConfirmacion(accion, this.movimiento(), this.periodo()) : null;
  });
  readonly motivo = signal('');
  readonly errorMotivo = signal('');

  constructor() {
    // Si falla, el mensaje queda en el panel: la ventana no debe taparlo.
    effect(() => {
      if (this.mensajeError()) this.confirmando.set(null);
    });
  }

  elegir(accion: AccionMovimiento): void {
    if (accion === 'editar') {
      this.editar.emit();
      return;
    }
    this.motivo.set('');
    this.errorMotivo.set('');
    this.confirmando.set(accion);
  }

  confirmar(): void {
    const accion = this.confirmando();
    if (!accion || this.guardando()) return;
    const motivo = this.motivo().trim();
    if (this.textos()?.campo && !motivo) {
      this.errorMotivo.set('Escriba el motivo.');
      return;
    }
    this.confirmando.set(null);
    this.decidir.emit({ accion, motivo });
  }
}
