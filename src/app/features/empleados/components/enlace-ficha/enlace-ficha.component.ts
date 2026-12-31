import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ExternalLink } from 'lucide-angular/src/icons';

import { TooltipComponent } from '../../../../shared/components/ui/tooltip/tooltip.component';

/** Junto al título: abre la ficha sin perder lo escrito. */
@Component({
  selector: 'app-enlace-ficha',
  imports: [LucideAngularModule, RouterLink, TooltipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tooltip text="Abrir la ficha en otra pestaña">
      <a
        target="_blank"
        aria-label="Abrir la ficha en otra pestaña"
        data-testid="contrato-abrir-ficha"
        [routerLink]="['/empleados', idPersona()]"
      >
        <span>Ficha</span>
        <lucide-icon [img]="icono" [size]="16" aria-hidden="true" />
      </a>
    </app-tooltip>
  `,
  styleUrl: './enlace-ficha.component.css',
})
export class EnlaceFichaComponent {
  readonly idPersona = input.required<number>();

  readonly icono = ExternalLink;
}
