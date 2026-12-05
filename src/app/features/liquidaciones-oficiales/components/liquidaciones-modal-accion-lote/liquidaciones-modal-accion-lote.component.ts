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

import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import type { MessageBoxAction } from '../../../../shared/components/ui/feedback/message-box/message-box.types';
import type { LiquidacionTrabajador } from '../../models/liquidacion-oficial.model';
import {
  FORMAS_PAGO_LIQUIDACION,
  datosPagoSonValidos,
  validarDatosPago,
  type DatosPagoLiquidacion,
  type LiquidacionAccionLote,
  type LiquidacionExcluidaLote,
  type LiquidacionFormaPago,
} from '../../rules/liquidaciones-pago.rules';

export interface ConfirmacionAccionLote {
  accion: LiquidacionAccionLote;
  ids: number[];
  pago?: DatosPagoLiquidacion;
}

/**
 * LIQ-PAGO-01: confirma una acción sobre una o varias liquidaciones.
 * Muestra cuántas se procesan y cuáles quedan fuera con su motivo (I-13) y, para el
 * pago, pide forma y fecha. Sirve igual para una fila que para una selección.
 */
@Component({
  selector: 'app-liquidaciones-modal-accion-lote',
  standalone: true,
  imports: [FormsModule, MessageBoxComponent, CalendarInputComponent],
  templateUrl: './liquidaciones-modal-accion-lote.component.html',
  styleUrl: './liquidaciones-modal-accion-lote.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiquidacionesModalAccionLoteComponent {
  readonly abierto = input(false);
  readonly accion = input<LiquidacionAccionLote>('registrar_pago');
  readonly aplicables = input<readonly LiquidacionTrabajador[]>([]);
  readonly excluidas = input<readonly LiquidacionExcluidaLote[]>([]);
  readonly guardando = input(false);
  /** Error ya traducido para RRHH (mensajeErrorSupabaseParaUsuario). */
  readonly error = input<string | null>(null);

  readonly confirmar = output<ConfirmacionAccionLote>();
  readonly cerrar = output<void>();

  readonly formasPago = FORMAS_PAGO_LIQUIDACION;
  readonly hoy = fechaLocalIso(new Date());

  readonly formaPago = signal<LiquidacionFormaPago | null>(null);
  readonly fechaPago = signal<string | null>(this.hoy);
  readonly intentoConfirmar = signal(false);
  readonly confirmandoDescarte = signal(false);

  readonly esPago = computed(() => this.accion() === 'registrar_pago');
  readonly cantidad = computed(() => this.aplicables().length);

  readonly errores = computed(() =>
    this.esPago() && this.intentoConfirmar()
      ? validarDatosPago({ formaPago: this.formaPago(), fechaPago: this.fechaPago() }, this.hoy)
      : {},
  );

  readonly titulo = computed(() => {
    if (this.esPago()) return 'Registrar pago';
    return this.cantidad() === 1 ? 'Autorizar liquidación' : 'Autorizar liquidaciones';
  });

  readonly resumen = computed(() => {
    const n = this.cantidad();
    if (n === 0) return 'Ninguna de las liquidaciones seleccionadas admite esta acción.';
    const sujeto = n === 1 ? '1 liquidación' : `${n} liquidaciones`;
    return this.esPago()
      ? `Se registrará el pago de ${sujeto}.`
      : `Se autorizará${n === 1 ? '' : 'n'} ${sujeto} para pago.`;
  });

  readonly hayCambios = computed(
    () => this.esPago() && (this.formaPago() !== null || this.fechaPago() !== this.hoy),
  );

  readonly acciones = computed<MessageBoxAction[]>(() => {
    if (this.confirmandoDescarte()) {
      return [
        { label: 'Seguir editando', value: 'seguir', role: 'secondary', align: 'left' },
        { label: 'Descartar datos', value: 'descartar', role: 'danger', align: 'right' },
      ];
    }
    if (this.cantidad() === 0) {
      return [{ label: 'Cerrar', value: 'cancelar', role: 'secondary', align: 'right' }];
    }
    return [
      { label: 'Cancelar', value: 'cancelar', role: 'secondary', align: 'left', disabled: this.guardando() },
      {
        label: this.guardando() ? 'Guardando…' : this.titulo(),
        value: 'confirmar',
        role: 'primary',
        align: 'right',
        disabled: this.guardando(),
      },
    ];
  });

  constructor() {
    // Cada apertura parte limpia: no arrastra la forma de pago de la selección anterior.
    effect(() => {
      if (this.abierto()) {
        this.formaPago.set(null);
        this.fechaPago.set(this.hoy);
        this.intentoConfirmar.set(false);
        this.confirmandoDescarte.set(false);
      }
    });
  }

  seleccionarFormaPago(valor: LiquidacionFormaPago): void {
    this.formaPago.set(valor);
  }

  cambiarFechaPago(valor: string): void {
    this.fechaPago.set(valor || null);
  }

  onAccion(valor: string): void {
    switch (valor) {
      case 'confirmar':
        this.intentarConfirmar();
        return;
      case 'cancelar':
        this.solicitarCierre();
        return;
      case 'seguir':
        this.confirmandoDescarte.set(false);
        return;
      case 'descartar':
        this.cerrar.emit();
        return;
    }
  }

  /** F-13: si hay datos de pago escritos, pide confirmar antes de cerrar. */
  solicitarCierre(): void {
    if (this.guardando()) return;
    if (this.hayCambios() && !this.confirmandoDescarte()) {
      this.confirmandoDescarte.set(true);
      return;
    }
    this.cerrar.emit();
  }

  private intentarConfirmar(): void {
    if (this.guardando() || this.cantidad() === 0) return;
    const ids = this.aplicables().map((fila) => fila.idLiquidacionTrabajador);
    if (!this.esPago()) {
      this.confirmar.emit({ accion: 'autorizar', ids });
      return;
    }
    this.intentoConfirmar.set(true);
    const pago: DatosPagoLiquidacion = { formaPago: this.formaPago(), fechaPago: this.fechaPago() };
    if (!datosPagoSonValidos(validarDatosPago(pago, this.hoy))) return;
    this.confirmar.emit({ accion: 'registrar_pago', ids, pago });
  }
}

function fechaLocalIso(fecha: Date): string {
  const offset = fecha.getTimezoneOffset() * 60_000;
  return new Date(fecha.getTime() - offset).toISOString().slice(0, 10);
}
