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
import { RouterLink } from '@angular/router';

import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { fechaLocalIso, formatearFecha } from '../../../../shared/dominio/fecha';
import type {
  CampoContrato,
  DatosContrato,
  FaltaContrato,
  TramoHorario,
  VistaContrato,
} from '../../models/contrato-documento.model';
import {
  DIAS_PAGO,
  DIAS_SEMANA,
  DOCUMENTOS_ENTREGADOS,
  FORMAS_PAGO,
  NOMBRES_TIPO_CONTRATO,
  repartirFaltas,
  tituloFaltas,
} from '../../utils/contrato-documento.presenter';

const COLACIONES = [30, 45, 60, 90, 120];
const MAXIMO_TRAMOS = 7;

/** Lo que falta para el contrato y no está en la ficha. La vista previa la pide el contenedor. */
@Component({
  selector: 'app-formulario-contrato',
  imports: [CalendarInputComponent, ReactiveFormsModule, RouterLink],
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

  readonly dias = DIAS_SEMANA;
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
    horarios: this.fb.array([this.tramo({ dias: [], entra: '', sale: '' })]),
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

  readonly tipo = computed(() => NOMBRES_TIPO_CONTRATO[this.vista().tipo]);
  readonly inicio = computed(() => formatearFecha(this.vista().inicio));
  readonly firmarHasta = computed(() => formatearFecha(this.vista().firmarHasta));
  private readonly faltas = computed(() => repartirFaltas(this.vista().faltan));
  readonly faltanAqui = computed(() => this.faltas().aqui);
  readonly faltanFuera = computed(() =>
    this.faltas().fuera.map((falta) => ({ ...falta, enlace: this.enlace(falta) })),
  );
  readonly tituloFaltas = computed(() => tituloFaltas(this.faltanAqui().length));
  readonly errores = computed((): Partial<Record<CampoContrato, string>> => {
    if (!this.intentado()) return {};
    // El primero de cada campo.
    return Object.fromEntries(
      [...this.faltanAqui()].reverse().map(({ campo, texto }) => [campo, `${texto}.`]),
    );
  });
  /** La de la ficha puede no ser una de las comunes. */
  readonly colaciones = computed(() =>
    [...new Set([...COLACIONES, this.vista().datos.colacion])].sort((a, b) => a - b),
  );

  ngOnInit(): void {
    const { horarios, ...datos } = this.vista().datos;
    this.form.controls.horarios.clear({ emitEvent: false });
    horarios.forEach((tramo) =>
      this.form.controls.horarios.push(this.tramo(tramo), { emitEvent: false }),
    );
    this.form.patchValue(datos, { emitEvent: false });
    this.copiadoDe.set(this.vista().copiadoDe ?? null);
    this.masDatos.set(!!(datos.beneficios || datos.zona || datos.procedencia));
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.cambiar.emit(this.form.getRawValue()));
  }

  marcarDia(indice: number, dia: number): void {
    const { dias } = this.form.controls.horarios.at(indice).controls;
    const elegidos = dias.value.includes(dia)
      ? dias.value.filter((otro) => otro !== dia)
      : [...dias.value, dia].sort((a, b) => a - b);
    // Un día va en un solo horario: al marcarlo aquí, sale del otro.
    this.form.controls.horarios.controls.forEach(({ controls }, i) => {
      if (i !== indice && controls.dias.value.includes(dia)) {
        controls.dias.setValue(
          controls.dias.value.filter((otro) => otro !== dia),
          { emitEvent: false },
        );
      }
    });
    dias.setValue(elegidos);
  }

  get puedeSumarHorario(): boolean {
    return this.form.controls.horarios.length < MAXIMO_TRAMOS;
  }

  /** Parte del último, que casi siempre cambia solo en la salida. */
  sumarHorario(): void {
    const { horarios } = this.form.controls;
    const { entra, sale } = horarios.at(-1).getRawValue();
    horarios.push(this.tramo({ dias: [], entra, sale }));
    this.enfocarElemento(`#horario-${horarios.length - 1} input`);
  }

  quitarHorario(indice: number): void {
    this.form.controls.horarios.removeAt(indice);
    this.enfocarElemento('[data-testid="contrato-otro-horario"]');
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

  private tramo({ dias, entra, sale }: TramoHorario) {
    return this.fb.group({ dias: this.fb.control<number[]>(dias), entra, sale });
  }

  /** `ruta` nula: esta persona no puede abrir esa pantalla. */
  private enlace({ en }: FaltaContrato): { ruta: (string | number)[] | null; texto: string } {
    const puede = this.puedeAbrir();
    switch (en) {
      case 'empresa':
        return puede.empresa
          ? { ruta: ['/empresas'], texto: 'Ir a Empresas' }
          : { ruta: null, texto: 'Pídalo al dueño del ERP.' };
      case 'plantilla':
        return puede.plantilla
          ? { ruta: ['/administracion'], texto: 'Ir a Administrador' }
          : { ruta: null, texto: 'Pídalo a un administrador.' };
      default:
        return { ruta: ['/empleados', this.vista().idPersona], texto: 'Ir a la ficha' };
    }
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
