import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ChevronRight, LucideAngularModule } from 'lucide-angular';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { DetallePersona } from '../../presenters/vacaciones-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Cómo se forma el saldo de una persona y sus solicitudes. */
@Component({
  selector: 'app-panel-persona',
  imports: [IconoAccionComponent, AvisoInfoComponent, LucideAngularModule, PanelLateralComponent],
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
          <p class="con-info">
            <span class="marca">Tiene más de dos períodos acumulados</span>
            <app-aviso-info
              [avisos]="[
                'La ley permite acumular hasta dos. Programe sus vacaciones cuanto antes.',
              ]"
              etiqueta="Qué hacer con los períodos acumulados"
            />
          </p>
        </section>
      }
      @if (ficha.faltaSaldo) {
        <section class="bloque">
          <p class="con-info">
            <span class="marca">Falta su saldo de partida</span>
            <app-aviso-info
              [avisos]="[
                'Se cuentan todos los días desde su ingreso. Si ya tomó vacaciones antes de usar el ERP, indique cuántos días le quedaban en «Editar datos de vacaciones».',
              ]"
              etiqueta="Qué hacer con el saldo de partida"
            />
          </p>
        </section>
      }
      <section class="bloque">
        <h3 class="titulo-info">
          Cómo se forma su saldo
          @if (ficha.avisoIngreso) {
            <app-aviso-info [avisos]="[ficha.avisoIngreso]" etiqueta="Revise la fecha de ingreso" />
          }
        </h3>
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
          <app-icono-accion de="Editar datos de vacaciones" />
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
            <app-icono-accion de="Registrar vacaciones" />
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
