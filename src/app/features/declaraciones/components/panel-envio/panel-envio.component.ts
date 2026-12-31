import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  validarEnvio,
  type EnvioDeclaracion,
} from '../../../remuneraciones-salidas/rules/envio-declaracion.rules';
import type { TipoDeclaracion } from '../../models/declaracion-vista.model';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

const TEXTOS: Readonly<Record<TipoDeclaracion, { folio: string; ayuda: string }>> = {
  previred: {
    folio: 'Folio de la planilla',
    ayuda: 'Está en el comprobante de pago que entrega Previred.',
  },
  lre: {
    folio: 'Número del comprobante',
    ayuda: 'Está en el comprobante que entrega Mi DT al recibir el libro.',
  },
};

/** Deja constancia de que la declaración ya se envió en su portal. */
@Component({
  selector: 'app-panel-envio',
  imports: [IconoAccionComponent, CalendarInputComponent, FormsModule, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-envio.component.css',
  ],
  templateUrl: './panel-envio.component.html',
})
export class PanelEnvioComponent {
  readonly tipo = input.required<TipoDeclaracion>();
  /** «Previred, noviembre 2026» */
  readonly subtitulo = input('');
  /** Primer día del mes que se declara. */
  readonly desde = input.required<string>();
  readonly hoy = input.required<string>();
  /** Envío ya anotado, para corregirlo. */
  readonly envio = input<EnvioDeclaracion | null>(null);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly registrar = output<EnvioDeclaracion>();
  readonly cerrar = output<void>();

  readonly textos = computed(() => TEXTOS[this.tipo()]);
  readonly folio = linkedSignal(() => this.envio()?.folio ?? '');
  readonly fecha = linkedSignal(() => this.envio()?.fecha ?? this.hoy());
  readonly intentado = signal(false);
  readonly conCambios = computed(
    () =>
      this.folio() !== (this.envio()?.folio ?? '') ||
      this.fecha() !== (this.envio()?.fecha ?? this.hoy()),
  );
  readonly errores = computed(() =>
    validarEnvio(
      { folio: this.folio(), fecha: this.fecha() },
      { desde: this.desde(), hoy: this.hoy() },
    ),
  );

  guardar(): void {
    this.intentado.set(true);
    if (this.guardando() || Object.keys(this.errores()).length > 0) return;
    this.registrar.emit({ folio: this.folio(), fecha: this.fecha() });
  }
}
