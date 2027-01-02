import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronRight } from 'lucide-angular/src/icons';

import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';
import type { GrupoPlazos } from '../../presenters/grupos-plazos.presenter';

/** Lo que cuelga de una fecha, punto por punto. El primero puede ir grande, con su botón. */
@Component({
  selector: 'app-grupos-plazos',
  imports: [IconoAccionComponent, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol>
      @for (grupo of grupos(); track grupo.clave) {
        @if (destacar() && $first) {
          <li class="tarea lidera" [attr.data-clase]="grupo.clase" [attr.data-clave]="grupo.clave">
            <h3>{{ grupo.titulo }}</h3>
            <p>{{ grupo.detalle }}</p>
            <button
              type="button"
              class="accion"
              [class.accion--suave]="soloConsulta()"
              data-testid="resolver-primero"
              (click)="abrir.emit(grupo)"
            >
              <app-icono-accion [de]="grupo.boton" />{{ grupo.boton }}
            </button>
          </li>
        } @else {
          <li class="tarea" [attr.data-clase]="grupo.clase" [attr.data-clave]="grupo.clave">
            <button type="button" class="fila" (click)="abrir.emit(grupo)">
              <span>
                @if (grupo.persona) {
                  <i>{{ grupo.accion }}</i> {{ grupo.persona }}
                } @else {
                  {{ grupo.titulo }}
                }
                <small>{{ grupo.detalle }}</small></span
              >
              <lucide-icon [img]="flecha" [size]="16" aria-hidden="true" />
            </button>
          </li>
        }
      }
    </ol>
  `,
  styleUrls: ['../hilo-plazos.css', './grupos-plazos.component.css'],
})
export class GruposPlazosComponent {
  readonly grupos = input.required<readonly GrupoPlazos[]>();
  readonly destacar = input(false);
  readonly soloConsulta = input(false);
  readonly abrir = output<GrupoPlazos>();

  readonly flecha = ChevronRight;
}
