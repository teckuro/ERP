import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ChevronRight, LucideAngularModule } from 'lucide-angular';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { DetallePersona } from '../../presenters/vacaciones-vista.presenter';

/** Cómo se forma el saldo de una persona y sus solicitudes. */
@Component({
  selector: 'app-panel-persona',
  imports: [LucideAngularModule, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-vacaciones.css',
  ],
  template: `
    @let ficha = detalle();
    <app-panel-lateral
      [titulo]="ficha.titulo"
      [subtitulo]="ficha.subtitulo"
      (cerrar)="cerrar.emit()"
    >
      @if (ficha.sobreMaximo) {
        <section class="bloque">
          <span class="marca">Tiene más de dos períodos acumulados</span>
          <p class="texto">
            La ley permite acumular hasta dos. Programe sus vacaciones cuanto antes.
          </p>
        </section>
      }
      @if (ficha.faltaSaldo) {
        <section class="bloque">
          <span class="marca">Falta su saldo de partida</span>
          <p class="texto">
            Se cuentan todos los días desde su ingreso. Si ya tomó vacaciones antes de usar el ERP,
            indique cuántos días le quedaban en «Editar datos de vacaciones».
          </p>
        </section>
      }
      @if (ficha.avisoIngreso) {
        <p class="nota nota--alerta">{{ ficha.avisoIngreso }}</p>
      }
      <section class="bloque">
        <h3>Cómo se forma su saldo</h3>
        <dl>
          @for (linea of ficha.lineas; track linea.nombre) {
            <div class="par" [class.par--total]="linea.total">
              <dt>
                {{ linea.nombre }}
                @if (linea.detalle) {
                  <small>{{ linea.detalle }}</small>
                }
              </dt>
              <dd class="sin-cortar">{{ linea.valor }}</dd>
            </div>
          }
        </dl>
      </section>
      <section class="bloque">
        @if (ficha.solicitudes.length) {
          <h3>Sus solicitudes</h3>
          <ul>
            @for (solicitud of ficha.solicitudes; track solicitud.id) {
              <li>
                <button type="button" class="fila" (click)="abrirSolicitud.emit(solicitud.id)">
                  <span class="fila__texto">
                    <strong>{{ solicitud.fechas }}</strong>
                    <small>{{ solicitud.estado }}</small>
                  </span>
                  <span class="fila__monto">{{ solicitud.dias }}</span>
                  <lucide-icon [img]="flecha" [size]="16" aria-hidden="true" />
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="texto">No tiene solicitudes registradas.</p>
        }
      </section>
      @if (puedeEditar()) {
        <button
          type="button"
          class="enlace-boton"
          data-testid="editar-datos"
          (click)="editar.emit()"
        >
          Editar datos de vacaciones
        </button>
      }
      @if (puedeEditar()) {
        <div pie class="pie">
          <button
            type="button"
            class="boton boton--principal"
            data-testid="registrar-desde-persona"
            (click)="registrar.emit()"
          >
            Registrar vacaciones
          </button>
        </div>
      }
    </app-panel-lateral>
  `,
})
export class PanelPersonaComponent {
  readonly detalle = input.required<DetallePersona>();
  readonly puedeEditar = input(false);
  readonly registrar = output<void>();
  readonly editar = output<void>();
  readonly abrirSolicitud = output<number>();
  readonly cerrar = output<void>();

  readonly flecha = ChevronRight;
}
