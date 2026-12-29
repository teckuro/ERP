import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { ChevronRightIcon, LucideAngularModule, XIcon } from 'lucide-angular';

import { FechaPipe } from '../shared/pipes/fecha.pipe';
import { agruparNotificaciones, type ShellNotificacion } from './shell-notificaciones';
import type { ShellAviso } from './shell-page-context.service';

/** Panel de la campana: aviso de la pantalla y tareas con plazo: de hoy, próximas y vencidas. */
@Component({
  selector: 'app-shell-notificaciones-panel',
  standalone: true,
  imports: [LucideAngularModule, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      #panel
      class="notif"
      role="dialog"
      aria-labelledby="notif-titulo"
      tabindex="-1"
      [attr.aria-busy]="cargando()"
    >
      <div class="notif__cab">
        <h2 id="notif-titulo">Notificaciones</h2>
        <button
          type="button"
          class="notif__x"
          aria-label="Cerrar"
          title="Cerrar"
          (click)="cerrar.emit()"
        >
          <lucide-icon [img]="equis" aria-hidden="true"></lucide-icon>
        </button>
      </div>

      <div class="notif__lista">
        @if (aviso(); as a) {
          <h3 class="notif__grupo">En esta pantalla</h3>
          <div class="notif__aviso">
            <p class="notif__detalle">{{ a.contexto }}</p>
            <p class="notif__titulo">{{ a.titulo }}</p>
            @if (a.detalle) {
              <p class="notif__detalle">{{ a.detalle }}</p>
            }
            @if (a.accion; as accion) {
              <button type="button" class="notif__accion" (click)="accionAviso.emit()">
                {{ accion.label }}
              </button>
            }
          </div>
        }

        @for (grupo of grupos(); track grupo.id) {
          <h3 class="notif__grupo">
            {{ grupo.titulo }} <span>{{ grupo.total }}</span>
          </h3>
          <ul>
            @for (n of grupo.visibles; track n.id) {
              <li>
                <button
                  type="button"
                  class="notif__fila"
                  [class]="'notif__fila--' + grupo.id"
                  (click)="elegir.emit(n)"
                >
                  <span class="notif__icono" aria-hidden="true">
                    <lucide-icon [img]="n.icono"></lucide-icon>
                  </span>
                  <span class="notif__texto">
                    <span class="notif__tipo">
                      <span>{{ n.tipo }}</span>
                      <span class="notif__plazo">{{ n.plazo }}</span>
                    </span>
                    <span class="notif__titulo">{{ n.titulo }}</span>
                    <span class="notif__detalle">{{ n.detalle }}</span>
                    <span class="notif__detalle">
                      {{ grupo.id === 'vencida' ? 'Venció' : 'Vence' }} el {{ n.fecha | fecha }}
                    </span>
                  </span>
                  <lucide-icon class="notif__ir" [img]="ir" aria-hidden="true"></lucide-icon>
                </button>
              </li>
            }
          </ul>
          @if (grupo.ocultas) {
            <p class="notif__mas">y {{ grupo.ocultas }} más en Vencimientos</p>
          }
        }

        @if (error()) {
          <div class="notif__aviso" role="alert">
            <p>No se pudieron leer las notificaciones.</p>
            <button type="button" class="notif__accion" (click)="reintentar.emit()">
              Reintentar
            </button>
          </div>
        } @else if (avisoFallos()) {
          <p class="notif__aviso" role="alert">{{ avisoFallos() }}</p>
        } @else if (!grupos().length) {
          <p class="notif__aviso" role="status">
            {{ cargando() ? 'Leyendo las notificaciones…' : 'No hay nada vencido ni por vencer.' }}
          </p>
        }
      </div>

      <div class="notif__pie">
        <button type="button" (click)="verTodas.emit()">
          @if (notificaciones().length > 1) {
            Ver las {{ notificaciones().length }} en Vencimientos
          } @else {
            Ver Vencimientos
          }
        </button>
      </div>
    </section>
  `,
  styleUrl: './shell-notificaciones-panel.component.css',
})
export class ShellNotificacionesPanelComponent {
  readonly aviso = input<ShellAviso | null>(null);
  readonly notificaciones = input<readonly ShellNotificacion[]>([]);
  readonly cargando = input(false);
  readonly error = input(false);
  readonly avisoFallos = input('');

  readonly cerrar = output<void>();
  readonly accionAviso = output<void>();
  readonly elegir = output<ShellNotificacion>();
  readonly verTodas = output<void>();
  readonly reintentar = output<void>();

  readonly equis = XIcon;
  readonly ir = ChevronRightIcon;
  readonly grupos = computed(() => agruparNotificaciones(this.notificaciones()));
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  constructor() {
    afterNextRender(() => this.panel().nativeElement.focus({ preventScroll: true }));
  }
}
