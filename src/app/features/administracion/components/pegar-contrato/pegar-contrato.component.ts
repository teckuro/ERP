import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import type { Clausula } from '../../models/plantilla-contrato.model';
import { clausulasDesdeTexto } from '../../rules/pegar-contrato.rules';
import { MAXIMO_CLAUSULAS } from '../../rules/plantilla-contrato.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Un contrato que la empresa ya usa, pegado desde Word o PDF, separado en cláusulas. */
@Component({
  selector: 'app-pegar-contrato',
  imports: [IconoAccionComponent, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pegar-contrato.component.html',
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './pegar-contrato.component.css',
  ],
})
export class PegarContratoComponent {
  readonly usar = output<Pick<Clausula, 'titulo' | 'texto'>[]>();
  readonly cancelar = output<void>();

  readonly texto = signal('');
  readonly problema = signal('');
  /** Lo que se va separando mientras se pega. */
  readonly encontradas = computed(() => clausulasDesdeTexto(this.texto()));
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');

  constructor() {
    afterNextRender(() => this.campo().nativeElement.focus());
  }

  escribir(texto: string): void {
    this.texto.set(texto);
    this.problema.set('');
  }

  separar(): void {
    const clausulas = this.encontradas();
    if (clausulas.length && clausulas.length <= MAXIMO_CLAUSULAS) {
      this.usar.emit(clausulas);
      return;
    }
    this.problema.set(
      clausulas.length
        ? `El contrato tiene ${clausulas.length} cláusulas y el máximo es ${MAXIMO_CLAUSULAS}.`
        : 'No se encontraron cláusulas. Cada una debe partir con PRIMERO, SEGUNDO… o con 1., 2.…',
    );
    this.campo().nativeElement.focus();
  }
}
