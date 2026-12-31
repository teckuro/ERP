import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-angular/src/icons';

import { AccionesFilaComponent } from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { sinCortar } from '../../../../shared/dominio/texto-contrato';
import type { Clausula } from '../../models/plantilla-contrato.model';
import type { FilaClausula } from '../../presenters/plantillas-contrato.presenter';
import { EditorClausulaComponent } from '../editor-clausula/editor-clausula.component';

/** La hoja del contrato: se edita sobre lo que se va a imprimir. */
@Component({
  selector: 'app-hoja-plantilla',
  imports: [AccionesFilaComponent, EditorClausulaComponent, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hoja-plantilla.component.html',
  styleUrl: './hoja-plantilla.component.css',
})
export class HojaPlantillaComponent {
  readonly filas = input.required<readonly FilaClausula[]>();
  readonly marcas = input.required<readonly string[]>();
  /** Datos que pide la ley y que el texto todavía no tiene. */
  readonly faltan = input<readonly string[]>([]);
  /** Clave de la cláusula abierta. */
  readonly editando = input('');
  /** Ya se intentó guardar: el editor muestra qué falta. */
  readonly intentado = input(false);
  readonly guardando = input(false);
  /** Llegó al máximo de cláusulas. */
  readonly llena = input(false);
  /** Sin plantillas propias en el plan, el texto solo se lee (PLAN-01). */
  readonly editable = input(true);
  readonly mover = output<{ clave: string; paso: -1 | 1 }>();
  /** Agrega una cláusula debajo de esta. */
  readonly agregar = output<string>();
  readonly editar = output<string>();
  readonly escribir = output<{ clave: string; cambio: Partial<Clausula> }>();
  readonly quitar = output<string>();
  readonly listo = output<string>();

  readonly subirIcon = ArrowUp;
  readonly bajarIcon = ArrowDown;
  readonly agregarIcon = Plus;
  readonly editarIcon = Pencil;
  readonly quitarIcon = Trash2;
  protected readonly sinCortar = sinCortar;
}
