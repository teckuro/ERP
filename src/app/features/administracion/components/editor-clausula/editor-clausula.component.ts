import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import type { Clausula, CuandoClausula } from '../../models/plantilla-contrato.model';
import { OPCIONES_CUANDO } from '../../presenters/plantillas-contrato.presenter';
import {
  LARGO_TEXTO,
  LARGO_TITULO,
  type CampoClausula,
} from '../../rules/plantilla-contrato.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Título, texto y uso de una cláusula. Cada cambio avisa; se guarda con toda la plantilla. */
@Component({
  selector: 'app-editor-clausula',
  imports: [IconoAccionComponent, AvisoInfoComponent, FormsModule],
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
  /** Datos que pide la ley y que ninguna cláusula tiene todavía. */
  readonly faltan = input<readonly string[]>([]);
  readonly problema = input('');
  readonly campoProblema = input<CampoClausula>('texto');
  readonly cambiar = output<Partial<Clausula>>();
  readonly listo = output<void>();

  readonly opcionesCuando = OPCIONES_CUANDO;
  readonly largoTitulo = LARGO_TITULO;
  readonly largoTexto = LARGO_TEXTO;
  readonly problemaTitulo = computed(() =>
    this.campoProblema() === 'titulo' ? this.problema() : '',
  );
  readonly problemaTexto = computed(() =>
    this.campoProblema() === 'texto' ? this.problema() : '',
  );
  /** Primero lo que falta en la plantilla. */
  readonly grupos = computed(() => {
    const faltan = this.faltan();
    const otras = this.marcas().filter((marca) => !faltan.includes(marca));
    return [
      { id: 'clausula-faltan', titulo: 'Datos que faltan en la plantilla', marcas: faltan },
      {
        id: 'clausula-insertar',
        titulo: faltan.length ? 'Otros datos' : 'Insertar un dato',
        marcas: otras,
      },
    ].filter(({ marcas }) => marcas.length);
  });
  private readonly texto = viewChild.required<ElementRef<HTMLTextAreaElement>>('texto');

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
