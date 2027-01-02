import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronRight, Search } from 'lucide-angular/src/icons';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { contieneBusqueda, textoBusqueda } from '../../../../shared/dominio/busqueda';
import { agruparPlazos } from '../../presenters/grupos-plazos.presenter';
import type { FilaVencimiento } from '../../presenters/vencimientos-vista.presenter';

/** Con más plazos que estos se ofrece buscar por nombre. */
const PARA_BUSCAR = 10;

/** Los plazos de un día, o los de varias personas con lo mismo que hacer, uno por uno. */
@Component({
  selector: 'app-panel-plazos',
  imports: [LucideAngularModule, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-plazos.component.html',
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-plazos.component.css',
  ],
})
export class PanelPlazosComponent {
  readonly titulo = input.required<string>();
  readonly subtitulo = input('');
  readonly filas = input.required<readonly FilaVencimiento[]>();
  readonly resolver = output<FilaVencimiento>();
  readonly cerrar = output<void>();

  readonly flecha = ChevronRight;
  readonly lupa = Search;
  readonly busqueda = signal('');
  readonly conBusqueda = computed(() => this.filas().length > PARA_BUSCAR);
  readonly secciones = computed(() => {
    const busqueda = this.busqueda();
    const filas = this.filas().filter((fila) =>
      contieneBusqueda({ busqueda: textoBusqueda([fila.titulo]) }, busqueda),
    );
    const grupos = agruparPlazos(filas, 'panel').map(({ clave, titulo, filas: juntas }) => ({
      clave,
      titulo: juntas.length > 1 ? titulo : '',
      filas: juntas.map((fila) => ({
        fila,
        // En un grupo, el título ya dice qué hacer.
        nombre: juntas.length > 1 ? (fila.persona ?? fila.titulo) : fila.titulo,
        detalle: fila.dias < 0 ? `${fila.plazo}. ${fila.detalle}` : fila.detalle,
      })),
    }));
    // Con un solo grupo su título ya es el del panel.
    return grupos.length === 1 ? [{ ...grupos[0], titulo: '' }] : grupos;
  });
}
