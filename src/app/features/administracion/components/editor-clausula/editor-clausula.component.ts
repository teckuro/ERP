import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  input,
  output,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import type { Clausula, CuandoClausula } from '../../models/plantilla-contrato.model';
import { OPCIONES_CUANDO } from '../../presenters/plantillas-contrato.presenter';
import { LARGO_TEXTO, LARGO_TITULO } from '../../rules/plantilla-contrato.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Título, texto y uso de una cláusula. Cada cambio avisa; se guarda con toda la plantilla. */
@Component({
  selector: 'app-editor-clausula',
  imports: [IconoAccionComponent, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './editor-clausula.component.html',
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './editor-clausula.component.css',
  ],
})
export class EditorClausulaComponent {
  readonly clausula = input.required<Clausula>();
  readonly marcas = input.required<readonly string[]>();
  readonly problema = input('');
  readonly cambiar = output<Partial<Clausula>>();
  readonly quitar = output<void>();
  readonly listo = output<void>();

  readonly opcionesCuando = OPCIONES_CUANDO;
  readonly largoTitulo = LARGO_TITULO;
  readonly largoTexto = LARGO_TEXTO;
  private readonly titulo = viewChild.required<ElementRef<HTMLInputElement>>('titulo');
  private readonly texto = viewChild.required<ElementRef<HTMLTextAreaElement>>('texto');

  constructor() {
    afterNextRender(() =>
      (this.clausula().titulo ? this.texto() : this.titulo()).nativeElement.focus(),
    );
  }

  elegirCuando(cuando: CuandoClausula): void {
    this.cambiar.emit({ cuando });
  }

  /** En el lugar del cursor, sin perder el foco del texto. */
  insertar(marca: string): void {
    const campo = this.texto().nativeElement;
    campo.setRangeText(`[${marca}]`, campo.selectionStart, campo.selectionEnd, 'end');
    this.cambiar.emit({ texto: campo.value });
    campo.focus();
  }
}
