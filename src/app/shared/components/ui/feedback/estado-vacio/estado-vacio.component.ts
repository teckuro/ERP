import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { LucideAngularModule, type LucideIconData } from 'lucide-angular';
import { Inbox } from 'lucide-angular/src/icons';

/**
 * Estado vacío estándar: texto centrado en un recuadro, con el mismo aspecto que el
 * estado vacío de `app-data-grid`. Usar en cualquier zona sin datos (paso sin cálculo,
 * panel sin movimientos, historial vacío). La descripción va como contenido proyectado
 * para permitir énfasis (`<strong>`). Una acción opcional (enlace o botón) se proyecta
 * con el atributo `estadoVacioAccion`.
 */
@Component({
  selector: 'app-estado-vacio',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="estado-vacio__panel" role="status">
      <div class="estado-vacio__marca" aria-hidden="true">
        @if (iconoNombre) {
          <lucide-icon [name]="iconoNombre" [size]="18"></lucide-icon>
        } @else {
          <lucide-icon [img]="icono" [size]="18"></lucide-icon>
        }
      </div>
      @if (kicker) {
        <p class="estado-vacio__kicker">{{ kicker }}</p>
      }
      <h3 class="estado-vacio__titulo">{{ titulo }}</h3>
      <p class="estado-vacio__descripcion"><ng-content /></p>
      <div class="estado-vacio__accion"><ng-content select="[estadoVacioAccion]" /></div>
    </div>
  `,
  styles: [
    `
      :host {
        display: grid;
        place-items: center;
        min-height: 14rem;
        padding: 1.5rem 1rem;
        box-sizing: border-box;
      }

      :host(.estado-vacio--compacto) {
        min-height: 0;
        padding: 0.75rem;
      }

      .estado-vacio__panel {
        display: grid;
        width: min(100%, 30rem);
        justify-items: center;
        gap: 0.55rem;
        border: 1px solid #daddd6;
        border-radius: 0.6rem;
        background: #fafaf7;
        padding: 1.25rem;
        text-align: center;
        box-sizing: border-box;
      }

      .estado-vacio__marca {
        display: grid;
        width: 2.4rem;
        height: 2.4rem;
        place-items: center;
        border: 1px solid #daddd6;
        border-radius: 0.5rem;
        background: #ffffff;
        color: #647084;
      }

      .estado-vacio__kicker,
      .estado-vacio__titulo,
      .estado-vacio__descripcion {
        margin: 0;
      }

      .estado-vacio__kicker {
        color: #647084;
        font-size: 0.68rem;
        font-weight: 650;
        letter-spacing: 0.1em;
        line-height: 1;
        text-transform: uppercase;
      }

      .estado-vacio__titulo {
        color: #172033;
        font-size: 0.96rem;
        font-weight: 650;
        line-height: 1.25;
      }

      .estado-vacio__descripcion {
        max-width: 26rem;
        color: #647084;
        font-size: 0.82rem;
        font-weight: 450;
        line-height: 1.45;
      }

      .estado-vacio__descripcion:empty,
      .estado-vacio__accion:empty {
        display: none;
      }

      .estado-vacio__accion {
        margin-top: 0.25rem;
      }
    `,
  ],
})
export class EstadoVacioComponent {
  @Input({ required: true }) titulo = '';
  /** Rótulo superior en mayúsculas, igual que la grilla («Registro pendiente»). Vacío lo oculta. */
  @Input() kicker = 'Registro pendiente';
  @Input() icono: LucideIconData = Inbox;
  /** Nombre de un ícono registrado en el proveedor de lucide; tiene prioridad sobre `icono`. */
  @Input() iconoNombre = '';
}
