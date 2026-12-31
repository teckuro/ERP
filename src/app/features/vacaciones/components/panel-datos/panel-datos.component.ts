import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import type { CambioDatos, PersonaVacaciones } from '../../models/vacaciones.model';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

interface Formulario {
  cuentaDesde: string;
  saldoFecha: string;
  saldoDias: string;
  diasAnuales: 15 | 20;
  mesesOtros: string;
  acreditadoEl: string;
  mesesMisma: string;
}

type Errores = Partial<Record<keyof Formulario, string>>;

const MESES_MAXIMOS = 720;

function mesesValidos(texto: string): number | null {
  const limpio = texto.trim();
  if (!limpio) return 0;
  return /^\d+$/.test(limpio) && Number(limpio) <= MESES_MAXIMOS ? Number(limpio) : null;
}

/** Lo que el saldo necesita saber y no está en el contrato. */
@Component({
  selector: 'app-panel-datos',
  imports: [IconoAccionComponent, CalendarInputComponent, FormsModule, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-vacaciones.css',
  ],
  templateUrl: './panel-datos.component.html',
})
export class PanelDatosComponent {
  readonly persona = input.required<PersonaVacaciones>();
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly guardar = output<CambioDatos>();
  readonly volver = output<void>();
  readonly cerrar = output<void>();

  private readonly idContrato = computed(() => this.persona().idContrato);
  /** Solo se reinicia al cambiar de persona: una recarga no borra lo escrito. */
  private readonly inicial = linkedSignal<number, Formulario>({
    source: this.idContrato,
    computation: () => {
      const { datos } = untracked(this.persona);
      return {
        cuentaDesde: datos.cuentaDesde ?? '',
        saldoFecha: datos.saldoInicialFecha ?? '',
        saldoDias:
          datos.saldoInicialDias === null ? '' : String(datos.saldoInicialDias).replace('.', ','),
        diasAnuales: datos.diasAnuales,
        mesesOtros: datos.mesesOtrosEmpleadores ? String(datos.mesesOtrosEmpleadores) : '',
        acreditadoEl: datos.acreditadoEl ?? '',
        mesesMisma: datos.mesesMismaEmpresa ? String(datos.mesesMismaEmpresa) : '',
      };
    },
  });
  readonly formulario = linkedSignal(() => this.inicial());
  readonly conCambios = computed(
    () => JSON.stringify(this.formulario()) !== JSON.stringify(this.inicial()),
  );
  readonly errores = linkedSignal<number, Errores>({
    source: this.idContrato,
    computation: () => ({}),
  });

  cambiar(cambio: Partial<Formulario>): void {
    this.formulario.update((actual) => ({ ...actual, ...cambio }));
    this.errores.set({});
  }

  enviar(): void {
    if (this.guardando()) return;
    const f = this.formulario();
    const errores: Errores = {};
    const texto = f.saldoDias.trim().replace(',', '.');
    const saldo = texto === '' ? null : Number(texto);
    if (texto !== '' && !/^-?\d{1,4}(\.\d{1,2})?$/.test(texto)) {
      errores.saldoDias = 'Escriba los días, con dos decimales como máximo.';
    }
    if (f.saldoFecha && texto === '') errores.saldoDias = 'Indique los días a esa fecha.';
    if (!f.saldoFecha && texto !== '') errores.saldoFecha = 'Indique la fecha de ese saldo.';
    const otros = mesesValidos(f.mesesOtros);
    const misma = mesesValidos(f.mesesMisma);
    const rango = `Escriba meses entre 0 y ${MESES_MAXIMOS}.`;
    if (otros === null) errores.mesesOtros = rango;
    if (misma === null) errores.mesesMisma = rango;
    this.errores.set(errores);
    if (Object.keys(errores).length) return;
    this.guardar.emit({
      idContrato: this.persona().idContrato,
      cuentaDesde: f.cuentaDesde || null,
      diasAnuales: f.diasAnuales,
      saldoInicialFecha: f.saldoFecha || null,
      saldoInicialDias: saldo,
      mesesOtrosEmpleadores: otros!,
      mesesMismaEmpresa: misma!,
      acreditadoEl: f.acreditadoEl || null,
    });
  }
}
