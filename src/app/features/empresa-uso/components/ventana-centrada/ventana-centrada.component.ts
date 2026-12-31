import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';

/**
 * Ventana al centro, para lo que pide una decisión importante. Se comporta igual que
 * `app-panel-lateral` (foco, Escape, cambios sin guardar); solo cambian el lugar y la forma.
 */
@Component({
  selector: 'app-ventana-centrada',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fondo" (click)="pedirCerrar()"></div>
    <section
      #panel
      class="ventana"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      [attr.aria-labelledby]="idTitulo"
    >
      <header>
        <div>
          <h2 [id]="idTitulo">{{ titulo() }}</h2>
          @if (subtitulo()) {
            <p>{{ subtitulo() }}</p>
          }
        </div>
        <button type="button" aria-label="Cerrar" title="Cerrar" (click)="pedirCerrar()">
          <lucide-icon [img]="equis" [size]="18" aria-hidden="true" />
        </button>
      </header>
      <div class="cuerpo"><ng-content /></div>
      <footer><ng-content select="[pie]" /></footer>
    </section>
  `,
  styleUrl: './ventana-centrada.component.css',
})
export class VentanaCentradaComponent extends PanelLateralComponent {}
