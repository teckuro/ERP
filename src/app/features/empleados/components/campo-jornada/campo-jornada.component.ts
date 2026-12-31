import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, type FormControl } from '@angular/forms';

import { DIAS_SEMANA } from '../../utils/contrato-documento.presenter';
import { tramoFormulario, type HorariosFormulario } from './tramo-formulario';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

const COLACIONES = [30, 45, 60, 90, 120];
const MAXIMO_TRAMOS = 7;

/** Horario y colación. Lo usan el contrato y el anexo, sobre los controles de cada formulario. */
@Component({
  selector: 'app-campo-jornada',
  imports: [IconoAccionComponent, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campo-jornada.component.html',
  styleUrls: [
    '../form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './campo-jornada.component.css',
  ],
})
export class CampoJornadaComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly turnos = input.required<FormControl<boolean>>();
  readonly horarios = input.required<HorariosFormulario>();
  readonly colacion = input.required<FormControl<number>>();
  /** Horas semanales que suma, ya con coma decimal. */
  readonly horas = input<string | null>(null);
  readonly errorHorario = input('');
  readonly errorColacion = input('');

  readonly dias = DIAS_SEMANA;

  /** La de la ficha puede no ser una de las comunes. */
  colaciones(): number[] {
    return [...new Set([...COLACIONES, this.colacion().value])].sort((a, b) => a - b);
  }

  puedeSumar(): boolean {
    return this.horarios().length < MAXIMO_TRAMOS;
  }

  marcarDia(indice: number, dia: number): void {
    const { dias } = this.horarios().at(indice).controls;
    const elegidos = dias.value.includes(dia)
      ? dias.value.filter((otro) => otro !== dia)
      : [...dias.value, dia].sort((a, b) => a - b);
    // Un día va en un solo horario: al marcarlo aquí, sale del otro.
    this.horarios().controls.forEach(({ controls }, i) => {
      if (i !== indice && controls.dias.value.includes(dia)) {
        controls.dias.setValue(
          controls.dias.value.filter((otro) => otro !== dia),
          { emitEvent: false },
        );
      }
    });
    dias.setValue(elegidos);
  }

  /** Parte del último, que casi siempre cambia solo en la salida. */
  sumarHorario(): void {
    const horarios = this.horarios();
    const { entra, sale } = horarios.at(-1).getRawValue();
    horarios.push(tramoFormulario(this.fb, { dias: [], entra, sale }));
    this.enfocar(`#horario-${horarios.length - 1} input`);
  }

  quitarHorario(indice: number): void {
    this.horarios().removeAt(indice);
    this.enfocar('[data-testid="contrato-otro-horario"]');
  }

  private enfocar(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
