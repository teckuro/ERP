import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import type { VistaComparacion } from '../../../../presenters/nomina-comparacion.presenter';
import { IconoAccionComponent } from '../../../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** «¿Por qué cambió?»: este mes frente al anterior, de una persona o de toda la nómina. */
@Component({
  selector: 'app-nomina-comparacion-mes',
  imports: [IconoAccionComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './nomina-comparacion-mes.component.css',
  template: `
    @let v = vista();
    <dl class="cifras">
      @for (cifra of v.cifras; track cifra.etiqueta) {
        <div>
          <dt>{{ cifra.etiqueta }}</dt>
          <dd [attr.data-tono]="cifra.tono">
            {{ cifra.valor }}
            @if (cifra.nota) {
              <small>{{ cifra.nota }}</small>
            }
          </dd>
        </div>
      }
    </dl>
    <p class="frase">{{ v.frase }}</p>
    @for (grupo of v.grupos; track grupo.titulo) {
      <section class="grupo">
        <h3>
          {{ grupo.titulo }}
          <span>Efecto en el líquido</span>
        </h3>
        <ul>
          @for (fila of grupo.filas; track fila.id) {
            <ng-container
              [ngTemplateOutlet]="linea"
              [ngTemplateOutletContext]="{ $implicit: fila }"
            />
          }
        </ul>
      </section>
    }
    @if (v.grupos.length > 0) {
      <p class="total">
        Diferencia total <strong [attr.data-tono]="v.tono">{{ v.diferencia }}</strong>
      </p>
    }
    @if (v.sinCambios.length > 0) {
      <button
        type="button"
        class="enlace"
        [attr.aria-expanded]="verTodo()"
        (click)="verTodo.set(!verTodo())"
      >
        <app-icono-accion de="Ver" />
        @if (verTodo()) {
          Ver solo lo que cambió
        } @else if (v.sinCambios.length === 1) {
          Ver también 1 concepto sin cambios
        } @else {
          Ver también {{ v.sinCambios.length }} conceptos sin cambios
        }
      </button>
      @if (verTodo()) {
        <ul>
          @for (fila of v.sinCambios; track fila.id) {
            <ng-container
              [ngTemplateOutlet]="linea"
              [ngTemplateOutletContext]="{ $implicit: fila }"
            />
          }
        </ul>
      }
    }

    <ng-template #linea let-fila>
      <li class="linea">
        <span class="linea__texto">
          <span class="linea__nombre">
            {{ fila.nombre }}
            @if (fila.marca) {
              <span class="marca-cambio">{{ fila.marca }}</span>
            }
          </span>
          <small>{{ fila.motivo }}</small>
        </span>
        <span class="linea__monto">
          <strong [attr.data-tono]="fila.tono">{{ fila.efecto }}</strong>
          @if (fila.detalle) {
            <small>{{ fila.detalle }}</small>
          }
        </span>
      </li>
    </ng-template>
  `,
})
export class NominaComparacionMesComponent {
  readonly vista = input.required<VistaComparacion>();
  readonly verTodo = signal(false);
}
