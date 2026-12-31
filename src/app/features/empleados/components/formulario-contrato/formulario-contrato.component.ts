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
  signal,
  type OnInit,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { fechaLocalIso, formatearFecha } from '../../../../shared/dominio/fecha';
import type {
  CampoContrato,
  DatosContrato,
  VistaContrato,
} from '../../models/contrato-documento.model';
import {
  DIAS_PAGO,
  DOCUMENTOS_ENTREGADOS,
  FORMAS_PAGO,
  NOMBRES_TIPO_CONTRATO,
  erroresPorCampo,
} from '../../utils/contrato-documento.presenter';
import { AvisosContratoComponent } from '../avisos-contrato/avisos-contrato.component';
import { CampoJornadaComponent } from '../campo-jornada/campo-jornada.component';
import { tramoFormulario } from '../campo-jornada/tramo-formulario';
import { EnlaceFichaComponent } from '../enlace-ficha/enlace-ficha.component';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Lo que falta para el contrato y no está en la ficha. La vista previa la pide el contenedor. */
@Component({
  selector: 'app-formulario-contrato',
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
  templateUrl: './formulario-contrato.component.html',
  styleUrls: [
    '../form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './formulario-contrato.component.css',
  ],
})
export class FormularioContratoComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Sus `datos` llenan el formulario al abrirlo; después manda lo que se escribe. */
  readonly vista = input.required<VistaContrato>();
  /** Sin acceso no se ofrece el enlace: se dice a quién pedirlo. */
  readonly puedeAbrir = input<{ empresa: boolean; plantilla: boolean }>({
    empresa: true,
    plantilla: true,
  });
  /** Se intentó emitir: cada campo muestra lo suyo. */
  readonly intentado = input(false);
  readonly emitiendo = input(false);
  readonly mensajeError = input('');
  readonly cambiar = output<DatosContrato>();
  readonly mirar = output<CampoContrato | null>();
  readonly emitir = output<void>();
  readonly cancelar = output<void>();

  readonly diasPago = DIAS_PAGO;
  readonly formasPago = FORMAS_PAGO;
  readonly documentos = DOCUMENTOS_ENTREGADOS;
  readonly hoy = fechaLocalIso(new Date());
  /** Lo dice solo la primera vista; se avisa mientras el formulario está abierto. */
  readonly copiadoDe = signal<number | null>(null);
  /** Beneficios, zona y procedencia: pocos contratos los llevan. */
  readonly masDatos = signal(false);

  readonly form = this.fb.group({
    funciones: '',
    lugar: '',
    obra: '',
    variable: '',
    turnos: false,
    horarios: this.fb.array([tramoFormulario(this.fb)]),
    colacion: 60,
    diaPago: '',
    formaPago: '',
    zona: '',
    procedencia: '',
    beneficios: '',
    documentos: '',
    fecha: '',
    opcionales: this.fb.control<string[]>([]),
  });

  /** Conviene revisarlo, pero no impide emitir. */
  readonly avisos = computed(() => {
    const numero = this.copiadoDe();
    const copiado = `Las funciones y el horario vienen del contrato N° ${numero}, del mismo cargo. Revíselos.`;
    return numero ? [copiado, ...this.vista().avisos] : this.vista().avisos;
  });
  readonly tipo = computed(() => NOMBRES_TIPO_CONTRATO[this.vista().tipo]);
  readonly inicio = computed(() => formatearFecha(this.vista().inicio));
  readonly firmarHasta = computed(() => formatearFecha(this.vista().firmarHasta));
  readonly errores = computed((): Partial<Record<CampoContrato, string>> => {
    if (!this.intentado()) return {};
    return erroresPorCampo(this.vista().faltan);
  });

  ngOnInit(): void {
    const { horarios, ...datos } = this.vista().datos;
    this.form.controls.horarios.clear({ emitEvent: false });
    horarios.forEach((tramo) =>
      this.form.controls.horarios.push(tramoFormulario(this.fb, tramo), { emitEvent: false }),
    );
    this.form.patchValue(datos, { emitEvent: false });
    this.copiadoDe.set(this.vista().copiadoDe ?? null);
    this.masDatos.set(!!(datos.beneficios || datos.zona || datos.procedencia));
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.cambiar.emit(this.form.getRawValue()));
  }

  marcarOpcional(clave: string): void {
    const { opcionales } = this.form.controls;
    opcionales.setValue(
      opcionales.value.includes(clave)
        ? opcionales.value.filter((otra) => otra !== clave)
        : [...opcionales.value, clave],
    );
  }

  /** Lleva al campo, también desde el documento. */
  enfocar(campo: CampoContrato): void {
    if (campo === 'beneficios' || campo === 'zona' || campo === 'procedencia') {
      this.masDatos.set(true);
    }
    const propios: Partial<Record<CampoContrato, string>> = {
      horario: '#horario-0 input, #contrato-turnos',
      fecha: '[data-campo="fecha"] input',
    };
    this.enfocarElemento(propios[campo] ?? `#contrato-${campo}`);
  }

  alAbrirMas(evento: Event): void {
    this.masDatos.set((evento.target as HTMLDetailsElement).open);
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
