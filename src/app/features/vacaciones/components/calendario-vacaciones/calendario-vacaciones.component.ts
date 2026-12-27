import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { Calendario } from '../../presenters/vacaciones-vista.presenter';

/** Quién estará de vacaciones en las próximas diez semanas. */
@Component({
  selector: 'app-calendario-vacaciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './calendario-vacaciones.component.css',
  template: `
    <section aria-label="Calendario de vacaciones">
      <h3>Próximas diez semanas</h3>
      <div class="lienzo">
        <div class="ancho">
          <div class="fila fila--semanas">
            @for (semana of calendario().semanas; track semana.columna) {
              <span class="semana" [style.grid-column]="semana.columna + ' / span 7'">{{
                semana.texto
              }}</span>
            }
          </div>
          @for (tira of calendario().tiras; track tira.id) {
            <button
              type="button"
              class="fila fila--persona"
              title="Ver solicitud"
              [attr.aria-label]="
                'Ver la solicitud de ' +
                tira.nombre +
                ', ' +
                tira.dias +
                (tira.porResponder ? ', por responder' : '')
              "
              (click)="abrir.emit(tira.id)"
            >
              <span class="nombre">{{ tira.nombre }}</span>
              <span
                class="tira"
                [class.tira--pendiente]="tira.porResponder"
                [style.grid-column]="tira.inicio + ' / ' + tira.fin"
                >{{ tira.dias }}</span
              >
            </button>
          }
        </div>
      </div>
    </section>
  `,
})
export class CalendarioVacacionesComponent {
  readonly calendario = input.required<Calendario>();
  readonly abrir = output<number>();
}
