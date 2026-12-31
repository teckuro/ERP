import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { Undo2 } from 'lucide-angular/src/icons';

import { AccionesFilaComponent } from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import type { FilaCambio } from '../../presenters/cambios-plantilla.presenter';

/** Cláusula por cláusula: qué cambió, cómo estaba y cómo queda. */
@Component({
  selector: 'app-matriz-cambios',
  imports: [AccionesFilaComponent, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './matriz-cambios.component.html',
  styleUrl: './matriz-cambios.component.css',
})
export class MatrizCambiosComponent {
  readonly filas = input.required<readonly FilaCambio[]>();
  /** En el historial solo se consulta. */
  readonly conDeshacer = input(false);
  readonly deshacer = output<string>();

  readonly deshacerIcon = Undo2;
}
