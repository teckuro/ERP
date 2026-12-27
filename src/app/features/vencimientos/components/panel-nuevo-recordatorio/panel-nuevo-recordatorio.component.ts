import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import type { NuevoRecordatorio } from '../../models/vencimiento.model';
import { erroresRecordatorio, topeRecordatorio } from '../../rules/vencimientos.rules';

@Component({
  selector: 'app-panel-nuevo-recordatorio',
  imports: [CalendarInputComponent, FormsModule, MessageBoxComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../../../finiquitos/components/panel-finiquitos.css',
  ],
  templateUrl: './panel-nuevo-recordatorio.component.html',
})
export class PanelNuevoRecordatorioComponent {
  readonly hoy = input.required<string>();
  readonly guardando = input(false);
  readonly mensajeError = input('');
  readonly crear = output<NuevoRecordatorio>();
  readonly cerrar = output<void>();

  readonly form = signal<NuevoRecordatorio>({ titulo: '', fecha: '', detalle: '' });
  readonly intentado = signal(false);
  readonly descartando = signal(false);
  readonly tope = computed(() => topeRecordatorio(this.hoy()));
  readonly errores = computed(() =>
    this.intentado() ? erroresRecordatorio(this.form(), this.hoy()) : {},
  );

  cambiar(campo: keyof NuevoRecordatorio, valor: string | null): void {
    this.form.update((form) => ({ ...form, [campo]: valor ?? '' }));
  }

  enviar(): void {
    if (this.guardando()) return;
    this.intentado.set(true);
    if (!Object.keys(this.errores()).length) this.crear.emit(this.form());
  }

  salir(): void {
    if (this.guardando()) return;
    if (Object.values(this.form()).some((valor) => valor.trim())) this.descartando.set(true);
    else this.cerrar.emit();
  }
}
