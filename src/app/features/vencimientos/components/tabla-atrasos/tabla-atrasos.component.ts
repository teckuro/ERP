import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { Check } from 'lucide-angular/src/icons';

import {
  COLUMNAS_ATRASO,
  type MesAtrasado,
} from '../../presenters/calendario-vencimientos.presenter';
import type { FilaVencimiento } from '../../presenters/vencimientos-vista.presenter';

/** Atrasos de la empresa de varios meses. Lo que se debe lleva fondo; lo demás queda en blanco. */
@Component({
  selector: 'app-tabla-atrasos',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tabla-atrasos.component.html',
  styleUrl: './tabla-atrasos.component.css',
})
export class TablaAtrasosComponent {
  readonly meses = input.required<readonly MesAtrasado[]>();
  readonly resolver = output<FilaVencimiento>();

  readonly columnas = COLUMNAS_ATRASO;
  readonly visto = Check;
}
