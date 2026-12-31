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

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import { CAUSALES_TERMINO_LRE } from '../../../empleados/catalogs/causal-termino-lre.options';
import type {
  Consulta,
  ContextoCalculo,
  Finiquito,
  GuardarFiniquito,
  Trabajador,
} from '../../models/finiquito.model';
import {
  calcular,
  conAporte,
  conAviso,
  erroresFormulario,
  fechaPagoSugerida,
  formDe,
  formInicial,
  notaBase,
  notaRemuneracion,
  type ErroresFiniquito,
  type FormFiniquito,
} from '../../presenters/finiquito-formulario.presenter';
import { avisoUfProvisional, usaUf } from '../../rules/uf-finiquito.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Nuevo finiquito o edición de uno en revisión, con el cálculo a la vista. */
@Component({
  selector: 'app-panel-formulario',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    CalendarInputComponent,
    FormsModule,
    PanelLateralComponent,
    RouterLink,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-finiquitos.css',
  ],
  templateUrl: './panel-formulario.component.html',
})
export class PanelFormularioComponent implements OnInit {
  /** Solo para uno nuevo. */
  readonly candidatos = input<readonly Trabajador[]>([]);
  readonly idInicial = input<number | null>(null);
  readonly finiquito = input<Finiquito | null>(null);
  readonly contexto = input<ContextoCalculo | null>(null);
  readonly errorContexto = input('');
  readonly hoy = input.required<string>();
  /** Sin tope, el calendario solo ofrece hasta el año en curso. */
  protected readonly tope = computed(() => `${Number(this.hoy().slice(0, 4)) + 1}-12-31`);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly consultar = output<Consulta>();
  readonly guardar = output<GuardarFiniquito>();
  readonly volver = output<void>();
  readonly cerrar = output<void>();

  readonly form = signal<FormFiniquito>(formInicial());
  readonly errores = signal<ErroresFiniquito>({});
  private readonly inicial = signal('');
  readonly conCambios = computed(() => JSON.stringify(this.form()) !== this.inicial());
  private fechaEscrita = false;

  readonly causales = CAUSALES_TERMINO_LRE.map((c) => ({ value: c.value, label: c.label }));
  readonly clp = formatearClp;

  readonly trabajador = computed(
    () =>
      this.finiquito()?.trabajador ??
      this.candidatos().find((t) => t.idContrato === this.form().idContrato) ??
      null,
  );
  readonly opciones = computed((): SearchSelectOption<number>[] =>
    this.candidatos().map((t) => ({
      value: t.idContrato,
      label: t.nombre,
      description: t.rut,
    })),
  );
  private readonly consulta = computed((): Consulta | null => {
    const trabajador = this.trabajador();
    const { termino, fechaPago } = this.form();
    return trabajador && termino >= trabajador.inicio && fechaPago >= termino && termino
      ? { idContrato: trabajador.idContrato, termino, fechaPago }
      : null;
  });
  private readonly clave = computed(() => {
    const consulta = this.consulta();
    return consulta ? `${consulta.idContrato}|${consulta.termino}|${consulta.fechaPago}` : '';
  });
  readonly calculo = computed(() => calcular(this.trabajador(), this.form(), this.contexto()));
  /** El contexto que corresponde a lo que se está mirando. */
  readonly vigente = computed(() => {
    const contexto = this.contexto();
    return contexto &&
      `${contexto.idContrato}|${contexto.termino}|${contexto.fechaPago}` === this.clave()
      ? contexto
      : null;
  });
  readonly calculando = computed(() => !!this.clave() && !this.vigente() && !this.errorContexto());
  readonly aviso = computed(() => conAviso(this.form().causal));
  readonly aporte = computed(() => conAporte(this.form().causal));
  readonly notaBase = computed(() => notaBase(this.vigente()));
  readonly conSaldo = computed(
    () => (this.vigente()?.saldoVacaciones ?? 0) > 0 || this.form().remuneracion !== null,
  );
  readonly notaRemuneracion = computed(() => notaRemuneracion(this.vigente()));
  readonly avisoUf = computed(() => {
    const calculo = this.calculo();
    return calculo && usaUf(calculo.resultado.haberes)
      ? avisoUfProvisional(this.vigente()?.ufPeriodo ?? null, this.form().fechaPago)
      : '';
  });
  /** Lo que conviene revisar pero no impide crear el finiquito. */
  readonly porRevisar = computed(() => {
    const avisos = this.calculo()?.resultado.avisos ?? [];
    return [this.avisoUf(), ...avisos.filter((a) => !a.bloquea).map((a) => a.texto)].filter(
      Boolean,
    );
  });
  readonly sinCodigo = computed(() =>
    this.form().base === null ? (this.vigente()?.conceptosSinCodigo ?? []).join(', ') : '',
  );
  readonly liquidacion = computed(() => {
    const pendiente = this.vigente()?.liquidacionMes;
    if (!pendiente) return null;
    const mes = formatearPeriodo(pendiente.periodo).split(' ')[0].toLowerCase();
    return `Incluir el líquido de ${mes} (${formatearClp(pendiente.liquido)})`;
  });
  readonly subtitulo = computed(() => {
    if (this.finiquito()) return this.finiquito()!.trabajador.nombre;
    const trabajador = this.trabajador();
    return trabajador
      ? `${trabajador.area}, ingresó el ${formatearFecha(trabajador.inicio)}`
      : 'Se calcula con los datos del sistema';
  });

  constructor() {
    effect(() => {
      if (!this.clave()) return;
      untracked(() => this.consultar.emit(this.consulta()!));
    });
  }

  ngOnInit(): void {
    const finiquito = this.finiquito();
    this.form.set(finiquito ? formDe(finiquito) : formInicial(this.idInicial()));
    this.fechaEscrita = !!finiquito;
    this.inicial.set(JSON.stringify(this.form()));
  }

  cambiar<C extends keyof FormFiniquito>(campo: C, valor: FormFiniquito[C]): void {
    this.form.update((form) => ({ ...form, [campo]: valor }));
    this.errores.set({});
  }

  cambiarTermino(valor: string | null): void {
    const termino = valor ?? '';
    this.cambiar('termino', termino);
    if (!this.fechaEscrita) this.cambiar('fechaPago', fechaPagoSugerida(termino, this.hoy()));
  }

  cambiarFechaPago(valor: string | null): void {
    this.fechaEscrita = !!valor;
    this.cambiar('fechaPago', valor ?? '');
  }

  monto(
    campo: 'base' | 'remuneracion' | 'aporte' | 'prestamos' | 'otro',
    valor: number | null,
  ): void {
    this.cambiar(campo, valor);
  }

  enviar(): void {
    if (this.guardando()) return;
    const errores = erroresFormulario(this.form(), this.trabajador(), this.hoy());
    this.errores.set(errores);
    const calculo = this.calculo();
    if (Object.keys(errores).length || !calculo || calculo.bloqueado) return;
    this.guardar.emit({
      id: this.finiquito()?.id ?? null,
      idContrato: this.trabajador()!.idContrato,
      datos: calculo.datos,
      totalEsperado: calculo.resultado.total,
    });
  }
}
