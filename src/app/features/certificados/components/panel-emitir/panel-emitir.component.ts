import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { SearchSelectComponent } from '../../../../shared/components/ui/forms/search-select.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { diasTexto } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import {
  TIPOS_CERTIFICADO,
  type PedidoCertificado,
  type SaldoCertificado,
  type TipoCertificado,
  type TrabajadorCertificable,
} from '../../models/certificado.model';
import { opcionesTrabajador } from '../../presenters/certificados-vista.presenter';

/** Qué se necesita para emitir: la persona, el certificado y para qué. */
@Component({
  selector: 'app-panel-emitir',
  imports: [
    FormsModule,
    MessageBoxComponent,
    PanelLateralComponent,
    RouterLink,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../../../finiquitos/components/panel-finiquitos.css',
  ],
  templateUrl: './panel-emitir.component.html',
})
export class PanelEmitirComponent implements OnInit {
  /** `null` mientras se cargan. */
  readonly trabajadores = input.required<readonly TrabajadorCertificable[] | null>();
  readonly errorTrabajadores = input('');
  readonly idInicial = input<number | null>(null);
  readonly conRenta = input(false);
  readonly saldo = input<SaldoCertificado | null>(null);
  readonly errorSaldo = input('');
  readonly hoy = input.required<string>();
  readonly guardando = input(false);
  readonly mensajeError = input('');

  /** Contrato del que se necesita el saldo de vacaciones. */
  readonly pedirSaldo = output<number>();
  readonly emitir = output<PedidoCertificado>();
  readonly cerrar = output<void>();

  readonly idContrato = signal<number | null>(null);
  readonly tipo = signal<TipoCertificado | ''>('');
  readonly destino = signal('');
  readonly intentado = signal(false);
  readonly descartando = signal(false);

  readonly opciones = computed(() => opcionesTrabajador(this.trabajadores() ?? []));
  readonly tipos = computed(() =>
    (Object.entries(TIPOS_CERTIFICADO) as [TipoCertificado, string][]).filter(
      ([tipo]) => tipo !== 'renta' || this.conRenta(),
    ),
  );
  private readonly trabajador = computed(
    () => this.trabajadores()?.find((t) => t.idContrato === this.idContrato()) ?? null,
  );
  readonly conTermino = computed(
    () => this.tipo() === 'vacaciones' && !!this.trabajador()?.terminado,
  );
  private readonly contratoDelSaldo = computed(() =>
    this.tipo() === 'vacaciones' && this.trabajador() && !this.trabajador()!.terminado
      ? this.idContrato()
      : null,
  );
  readonly conSaldo = computed(() => this.contratoDelSaldo() !== null);
  readonly saldoTexto = computed(() => {
    const saldo = this.saldo();
    return saldo ? `${diasTexto(saldo.dias)} días hábiles` : '';
  });
  readonly fechaSaldo = computed(() => formatearFecha(this.hoy()));
  readonly bloqueado = computed(
    () => this.conTermino() || (this.conSaldo() && (!this.saldo() || this.saldo()!.faltaSaldo)),
  );

  constructor() {
    effect(() => {
      const contrato = this.contratoDelSaldo();
      if (contrato !== null) untracked(() => this.pedirSaldo.emit(contrato));
    });
  }

  ngOnInit(): void {
    this.idContrato.set(this.idInicial());
  }

  enviar(): void {
    if (this.guardando()) return;
    this.intentado.set(true);
    const trabajador = this.trabajador();
    const tipo = this.tipo();
    if (!trabajador || !tipo || this.bloqueado()) return;
    this.emitir.emit({
      idContrato: trabajador.idContrato,
      tipo,
      destino: this.destino(),
      dias: tipo === 'vacaciones' ? this.saldo()!.dias : null,
    });
  }

  salir(): void {
    if (this.guardando()) return;
    const escrito =
      this.idContrato() !== this.idInicial() || !!this.tipo() || !!this.destino().trim();
    if (escrito) this.descartando.set(true);
    else this.cerrar.emit();
  }
}
