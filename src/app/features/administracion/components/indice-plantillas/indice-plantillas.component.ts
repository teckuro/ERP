import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { EstadoFilaComponent } from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import type { TipoPlantilla } from '../../models/plantilla-contrato.model';
import type { FilaClausula } from '../../presenters/plantillas-contrato.presenter';

/** Las plantillas que hay, la exigencia de revisión y las cláusulas de la que se está viendo. */
@Component({
  selector: 'app-indice-plantillas',
  imports: [AvisoInfoComponent, EstadoFilaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './indice-plantillas.component.html',
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    './indice-plantillas.component.css',
  ],
})
export class IndicePlantillasComponent {
  readonly tipos =
    input.required<
      readonly { id: TipoPlantilla; nombre: string; estado: string; revisada: boolean }[]
    >();
  readonly tipo = input.required<TipoPlantilla>();
  readonly exigirRevision = input(false);
  readonly guardando = input(false);
  readonly filas = input.required<readonly FilaClausula[]>();
  /** Clave de la cláusula que se está editando. */
  readonly editando = input('');
  readonly elegir = output<TipoPlantilla>();
  readonly exigir = output<Event>();
  readonly ir = output<string>();
}
