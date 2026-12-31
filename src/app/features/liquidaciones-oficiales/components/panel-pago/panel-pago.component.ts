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
import { RouterLink } from '@angular/router';

import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { LiquidacionFila } from '../../models/liquidacion-vista.model';
import { totalLiquido } from '../../presenters/liquidaciones-vista.presenter';
import {
  datosPagoSonValidos,
  FORMAS_PAGO_LIQUIDACION,
  primerDiaDePago,
  validarDatosPago,
  type DatosPagoLiquidacion,
  type LiquidacionFormaPago,
} from '../../rules/liquidaciones-pago.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

const FORMA_INICIAL: LiquidacionFormaPago = 'transferencia';

/** Deja constancia de un pago ya hecho, para una o varias personas. */
@Component({
  selector: 'app-panel-pago',
  imports: [
    IconoAccionComponent,
    CalendarInputComponent,
    FormsModule,
    PanelLateralComponent,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-pago.component.css',
  ],
  templateUrl: './panel-pago.component.html',
})
export class PanelPagoComponent {
  readonly filas = input.required<readonly LiquidacionFila[]>();
  /** Fecha de hoy `aaaa-mm-dd`: un pago no puede registrarse a futuro. */
  readonly hoy = input.required<string>();
  /** El plan incluye la pantalla Pagos. */
  readonly conPagos = input(true);
  readonly conVolver = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');
  /** Personas con una versión anterior de esta liquidación ya pagada. */
  readonly conPagoPrevio = input<readonly string[]>([]);
  readonly registrar = output<DatosPagoLiquidacion>();
  readonly volver = output<void>();
  readonly cerrar = output<void>();

  readonly formas = FORMAS_PAGO_LIQUIDACION;
  readonly forma = signal<LiquidacionFormaPago>(FORMA_INICIAL);
  readonly fecha = linkedSignal(() => this.hoy());
  readonly conCambios = computed(
    () => this.forma() !== FORMA_INICIAL || this.fecha() !== this.hoy(),
  );
  /** Un pago no puede ser anterior a la autorización de la liquidación. */
  readonly desde = computed(() => primerDiaDePago(this.filas().map((fila) => fila.liquidacion)));
  readonly intentado = signal(false);
  readonly pesos = formatearClp;
  readonly total = computed(() => formatearClp(totalLiquido(this.filas())));
  readonly subtitulo = computed(() =>
    this.filas().length === 1 ? this.filas()[0].nombre : `${this.filas().length} personas`,
  );
  readonly errores = computed(() =>
    validarDatosPago(
      { formaPago: this.forma(), fechaPago: this.fecha() },
      this.hoy(),
      this.desde(),
    ),
  );

  guardar(): void {
    this.intentado.set(true);
    if (this.guardando() || !datosPagoSonValidos(this.errores())) return;
    this.registrar.emit({ formaPago: this.forma(), fechaPago: this.fecha() });
  }
}
