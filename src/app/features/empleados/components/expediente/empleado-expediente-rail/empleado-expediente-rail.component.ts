import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  output,
  viewChildren,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import type { ItemNavegacionFichaEmpleado } from '../../../models/ficha-empleado.vm';
import type { ClaveTabFichaEmpleado } from '../../../models/ficha-empleado-tabs.config';
import { etiquetaEstadoNavegacion } from '../../../rules/ficha-empleado-presentacion.rules';

@Component({
  selector: 'app-empleado-expediente-rail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  templateUrl: './empleado-expediente-rail.component.html',
  styleUrls: [
    '../../../styles/empleado-expediente-tokens.css',
    '../../../containers/ficha-empleado-container/ficha-empleado-expediente.css',
    '../../../containers/ficha-empleado-container/ficha-empleado-responsive.css',
    './empleado-expediente-rail.component.css',
  ],
})
export class EmpleadoExpedienteRailComponent {
  @Input({ required: true }) items!: ItemNavegacionFichaEmpleado[];
  @Input({ required: true }) totalBloques!: number;
  readonly seleccionarTab = output<ClaveTabFichaEmpleado>();
  readonly etiquetaEstado = etiquetaEstadoNavegacion;
  private readonly pestanas = viewChildren<ElementRef<HTMLButtonElement>>('pestana');

  /** Flechas, Inicio y Fin cambian de pestaña; Tab entra y sale del grupo (A-5). */
  moverConTeclado(evento: KeyboardEvent, indice: number): void {
    const total = this.items.length;
    const destinos: Record<string, number> = {
      ArrowRight: (indice + 1) % total,
      ArrowLeft: (indice - 1 + total) % total,
      Home: 0,
      End: total - 1,
    };
    const destino = destinos[evento.key];

    if (destino === undefined || evento.ctrlKey || evento.altKey || evento.metaKey) {
      return;
    }

    evento.preventDefault();
    this.pestanas()[destino]?.nativeElement.focus();
    this.seleccionarTab.emit(this.items[destino].clave);
  }
}
