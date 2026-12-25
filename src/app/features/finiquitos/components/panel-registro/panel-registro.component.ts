import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type {
  Finiquito,
  Firma,
  FormaPagoFiniquito,
  MinistroDeFe,
  Pago,
} from '../../models/finiquito.model';
import {
  esFallecimiento,
  FORMAS_PAGO,
  MINISTROS_DE_FE,
} from '../../presenters/finiquitos-vista.presenter';

interface ErroresRegistro {
  fecha?: string;
  opcion?: string;
  recibe?: string;
  reserva?: string;
}

/** Registrar (o corregir) la firma o el recibo, o registrar el pago. */
@Component({
  selector: 'app-panel-registro',
  imports: [CalendarInputComponent, FormsModule, MessageBoxComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-finiquitos.css',
  ],
  templateUrl: './panel-registro.component.html',
})
export class PanelRegistroComponent implements OnInit {
  readonly tipo = input.required<'firma' | 'pago'>();
  readonly finiquito = input.required<Finiquito>();
  readonly hoy = input.required<string>();
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly firmar = output<Firma>();
  readonly pagar = output<Pago>();
  readonly volver = output<void>();
  readonly cerrar = output<void>();

  readonly fecha = signal('');
  readonly opcion = signal('');
  readonly recibe = signal('');
  readonly conReserva = signal(false);
  readonly reserva = signal('');
  readonly errores = signal<ErroresRegistro>({});
  readonly descartando = signal<'volver' | 'cerrar' | null>(null);
  private inicial = '';

  readonly esRecibo = computed(
    () => this.tipo() === 'firma' && esFallecimiento(this.finiquito().causal),
  );
  readonly titulo = computed(() => {
    if (this.tipo() === 'pago') return 'Registrar pago';
    return this.esRecibo() ? 'Registrar recibo' : 'Registrar firma';
  });
  readonly opciones = computed(() =>
    Object.entries(this.tipo() === 'firma' ? MINISTROS_DE_FE : FORMAS_PAGO),
  );
  readonly total = computed(() => formatearClp(this.finiquito().total));

  ngOnInit(): void {
    const { firmadoEl, firmadoAnte, reserva } = this.finiquito();
    const corrige = this.tipo() === 'firma' && !!firmadoEl;
    this.fecha.set(corrige ? firmadoEl! : this.hoy());
    this.opcion.set(corrige ? (firmadoAnte ?? '') : '');
    this.recibe.set(corrige ? this.finiquito().recibe : '');
    this.conReserva.set(corrige && !!reserva);
    this.reserva.set(corrige ? reserva : '');
    this.inicial = this.estado();
  }

  enviar(): void {
    if (this.guardando()) return;
    const errores: ErroresRegistro = {};
    const fecha = this.fecha();
    const { termino } = this.finiquito();
    if (!fecha || fecha < termino || fecha > this.hoy()) {
      errores.fecha = `Debe estar entre el ${formatearFecha(termino)} y hoy.`;
    }
    const recibo = this.esRecibo();
    if (recibo && !this.recibe().trim()) errores.recibe = 'Escriba quién recibe.';
    if (!recibo && !this.opcion()) errores.opcion = 'Elija una opción.';
    const firma = this.tipo() === 'firma';
    if (firma && this.conReserva() && !this.reserva().trim()) {
      errores.reserva = 'Escriba qué reservó.';
    }
    this.errores.set(errores);
    if (Object.keys(errores).length) return;
    if (firma) {
      this.firmar.emit({
        fecha,
        ante: recibo ? 'recibo' : (this.opcion() as MinistroDeFe),
        reserva: !recibo && this.conReserva() ? this.reserva().trim() : '',
        recibe: recibo ? this.recibe().trim() : '',
      });
    } else {
      this.pagar.emit({ fecha, forma: this.opcion() as FormaPagoFiniquito });
    }
  }

  salir(destino: 'volver' | 'cerrar'): void {
    if (this.guardando()) return;
    if (this.estado() !== this.inicial) this.descartando.set(destino);
    else this[destino].emit();
  }

  descartar(): void {
    const destino = this.descartando();
    this.descartando.set(null);
    if (destino) this[destino].emit();
  }

  private estado(): string {
    return JSON.stringify([
      this.fecha(),
      this.opcion(),
      this.recibe(),
      this.conReserva(),
      this.reserva(),
    ]);
  }
}
