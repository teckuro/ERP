import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { PanelLateralComponent } from '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { FechaPipe } from '../../../../../../../shared/pipes/fecha.pipe';
import type { VersionCalculoVista } from '../../../../presenters/nomina-versiones-calculo.presenter';

/** Los cálculos guardados de la nómina y cuánto cambió cada uno. */
@Component({
  selector: 'app-nomina-panel-versiones',
  imports: [PanelLateralComponent, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  template: `
    <app-panel-lateral
      titulo="Versiones del cálculo"
      [subtitulo]="periodo()"
      (cerrar)="cerrar.emit()"
    >
      <p class="nota">{{ verificacion() }}</p>
      @if (error()) {
        <p class="nota nota--error" role="alert">{{ error() }}</p>
      } @else if (versiones(); as lista) {
        @for (version of lista; track version.id) {
          <section class="bloque">
            <h3>{{ version.titulo }}</h3>
            <p class="texto">{{ version.fecha | fecha: 'hora' }}</p>
            <dl>
              <div class="par">
                <dt>Trabajadores</dt>
                <dd class="sin-cortar">{{ version.trabajadores }}</dd>
              </div>
              <div class="par">
                <dt>Líquido</dt>
                <dd class="sin-cortar">
                  <strong>{{ version.liquido }}</strong>
                  @if (version.cambio) {
                    <small
                      [class.suma]="version.tono === 'suma'"
                      [class.descuenta]="version.tono === 'descuenta'"
                      >{{ version.cambio }}</small
                    >
                  }
                </dd>
              </div>
            </dl>
          </section>
        } @empty {
          <p class="texto">Aún no hay un cálculo guardado.</p>
        }
      } @else {
        <p class="texto" role="status">Cargando las versiones…</p>
      }
    </app-panel-lateral>
  `,
})
export class NominaPanelVersionesComponent {
  readonly periodo = input('');
  readonly verificacion = input.required<string>();
  /** `null` mientras se cargan. */
  readonly versiones = input<VersionCalculoVista[] | null>(null);
  readonly error = input<string | null>(null);
  readonly cerrar = output<void>();
}
