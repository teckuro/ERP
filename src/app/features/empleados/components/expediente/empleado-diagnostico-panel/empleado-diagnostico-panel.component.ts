import { ChangeDetectionStrategy, Component, Input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronRight } from 'lucide-angular/src/icons';
import type { FaltanteFichaEmpleado, FichaEstadoPanelVm } from '../../../models/ficha-empleado.vm';

@Component({
  selector: 'app-empleado-diagnostico-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, LucideAngularModule],
  templateUrl: './empleado-diagnostico-panel.component.html',
  styleUrls: [
    '../../../styles/empleado-expediente-tokens.css',
    '../../../containers/ficha-empleado-container/ficha-empleado-detalle.css',
    '../../../containers/ficha-empleado-container/ficha-empleado-responsive.css',
    './empleado-diagnostico-panel.component.css',
  ],
})
export class EmpleadoDiagnosticoPanelComponent {
  @Input({ required: true }) estado!: FichaEstadoPanelVm;
  @Input({ required: true }) progressStyle!: Record<string, string>;
  @Input() validando = false;
  @Input() puedeEditar = true;
  readonly navegarFaltante = output<FaltanteFichaEmpleado>();
  readonly accionPrincipal = output<void>();
  readonly chevronRightIcon = ChevronRight;
  /** Solo afecta a la vista de una columna; en dos columnas el detalle siempre se ve. */
  readonly detalleExpandido = signal(false);

  etiquetaAlternar(): string {
    if (this.detalleExpandido()) {
      return 'Ocultar detalle';
    }

    const total = this.estado.faltantes.length;
    if (total === 0) {
      return 'Ver detalle';
    }
    return total === 1 ? 'Ver 1 pendiente' : `Ver ${total} pendientes`;
  }

  alternarDetalle(): void {
    this.detalleExpandido.update((expandido) => !expandido);
  }

  /** Contrae el detalle para que la sección elegida quede a la vista. */
  irAFaltante(faltante: FaltanteFichaEmpleado): void {
    this.detalleExpandido.set(false);
    this.navegarFaltante.emit(faltante);
  }
}
