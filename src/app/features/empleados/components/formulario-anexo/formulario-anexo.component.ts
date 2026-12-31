import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  type OnInit,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { fechaLocalIso } from '../../../../shared/dominio/fecha';
import type { DatosAnexo, TemaAnexo, VistaAnexo } from '../../models/contrato-anexo.model';
import type { CampoContrato } from '../../models/contrato-documento.model';
import { TEMAS_ANEXO, textoCambio } from '../../utils/contrato-anexo.presenter';
import { DIAS_PAGO, FORMAS_PAGO, erroresPorCampo } from '../../utils/contrato-documento.presenter';
import { AvisosContratoComponent } from '../avisos-contrato/avisos-contrato.component';
import { CampoJornadaComponent } from '../campo-jornada/campo-jornada.component';
import { tramoFormulario } from '../campo-jornada/tramo-formulario';
import { EnlaceFichaComponent } from '../enlace-ficha/enlace-ficha.component';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Qué cambia del contrato y desde cuándo. La vista previa la pide el contenedor. */
@Component({
  selector: 'app-formulario-anexo',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    AvisosContratoComponent,
    CalendarInputComponent,
    CampoJornadaComponent,
    EnlaceFichaComponent,
    ReactiveFormsModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './formulario-anexo.component.html',
  styleUrls: [
    '../form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../formulario-contrato/formulario-contrato.component.css',
    './formulario-anexo.component.css',
  ],
})
export class FormularioAnexoComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Sus `datos` llenan el formulario al abrirlo; después manda lo que se escribe. */
  readonly vista = input.required<VistaAnexo>();
  readonly puedeAbrir = input.required<{ empresa: boolean; plantilla: boolean }>();
  readonly intentado = input(false);
  readonly emitiendo = input(false);
  readonly mensajeError = input('');
  readonly cambiar = output<DatosAnexo>();
  readonly mirar = output<CampoContrato | null>();
  readonly emitir = output<void>();
  readonly cancelar = output<void>();

  readonly diasPago = DIAS_PAGO;
  readonly formasPago = FORMAS_PAGO;
  readonly hoy = fechaLocalIso(new Date());

  readonly form = this.fb.group({
    temas: this.fb.control<TemaAnexo[]>([]),
    funciones: '',
    lugar: '',
    variable: '',
    turnos: false,
    horarios: this.fb.array([tramoFormulario(this.fb)]),
    colacion: 60,
    diaPago: '',
    formaPago: '',
    otro: '',
    rige: '',
    fecha: '',
    contratoFecha: '',
  });

  /** La variable solo se ofrece si la ficha la tiene. */
  readonly temas = computed(() =>
    TEMAS_ANEXO.filter(({ id }) => id !== 'variable' || this.vista().conVariable).map((tema) => ({
      ...tema,
      cambio: textoCambio(this.vista().cambios, tema.id),
    })),
  );
  readonly errores = computed((): Partial<Record<CampoContrato, string>> =>
    this.intentado() ? erroresPorCampo(this.vista().faltan) : {},
  );

  ngOnInit(): void {
    const { horarios, ...datos } = this.vista().datos;
    this.form.controls.horarios.clear({ emitEvent: false });
    horarios.forEach((tramo) =>
      this.form.controls.horarios.push(tramoFormulario(this.fb, tramo), { emitEvent: false }),
    );
    this.form.patchValue(datos, { emitEvent: false });
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.cambiar.emit({ ...this.vista().datos, ...this.form.getRawValue() }));
  }

  marcarTema(tema: TemaAnexo): void {
    const { temas } = this.form.controls;
    temas.setValue(
      temas.value.includes(tema)
        ? temas.value.filter((otro) => otro !== tema)
        : [...temas.value, tema],
    );
  }

  /** Lleva al campo, también desde el documento. */
  enfocar(campo: CampoContrato): void {
    const propios: Partial<Record<CampoContrato, string>> = {
      temas: '#anexo-temas input',
      horario: '#horario-0 input, #contrato-turnos',
      colacion: '#contrato-colacion',
      fecha: '[data-campo="fecha"] input',
      rige: '[data-campo="rige"] input',
      contratoFecha: '[data-campo="contratoFecha"] input',
    };
    this.enfocarElemento(propios[campo] ?? `#anexo-${campo}`);
  }

  enfocarResumen(): void {
    this.enfocarElemento('#contrato-errores');
  }

  alEnfocar(evento: FocusEvent): void {
    const campo = (evento.target as HTMLElement).closest<HTMLElement>('[data-campo]');
    this.mirar.emit((campo?.dataset['campo'] as CampoContrato | undefined) ?? null);
  }

  private enfocarElemento(selector: string): void {
    afterNextRender(
      () => {
        const elemento = this.host.nativeElement.querySelector<HTMLElement>(selector);
        elemento?.focus();
        elemento?.scrollIntoView?.({ block: 'center' });
      },
      { injector: this.injector },
    );
  }
}
