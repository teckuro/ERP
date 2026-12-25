import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ChevronLeftIcon, ChevronRightIcon, LucideAngularModule } from 'lucide-angular';

import { ShellPageContextService } from './shell-page-context.service';

/** Aviso de la pantalla en móvil: franja bajo la cabecera, con el avance del mes si lo hay. */
@Component({
  selector: 'app-shell-aviso-franja',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mes(); as m) {
      <div class="franja franja--mes">
        <button
          type="button"
          class="franja__icono"
          title="Mes anterior"
          aria-label="Mes anterior"
          [disabled]="!m.anterior"
          (click)="m.anterior?.()"
        >
          <lucide-icon [img]="anteriorIcon" aria-hidden="true"></lucide-icon>
        </button>
        <span class="franja__mes">{{ m.etiqueta }}</span>
        <button
          type="button"
          class="franja__icono"
          title="Mes siguiente"
          aria-label="Mes siguiente"
          [disabled]="!m.siguiente"
          (click)="m.siguiente?.()"
        >
          <lucide-icon [img]="siguienteIcon" aria-hidden="true"></lucide-icon>
        </button>
        <span class="franja__iconos">
          @for (icono of iconos(); track icono.id) {
            <button
              type="button"
              class="franja__icono"
              [title]="icono.label"
              [attr.aria-label]="icono.label"
              (click)="icono.ejecutar()"
            >
              <lucide-icon [img]="icono.icono" aria-hidden="true"></lucide-icon>
            </button>
          }
        </span>
      </div>
    }
    @if (accionesEnFranja()) {
      <section class="franja" aria-label="Aviso y acciones">
        <p class="franja__contexto">
          <strong>{{ titulo() }}</strong> {{ nota() }}
        </p>
        @if (aviso(); as a) {
          <p class="franja__titulo">{{ a.titulo }}</p>
        }
        <div class="franja__acciones">
          @if (accion(); as principal) {
            <button
              type="button"
              class="franja__accion"
              data-testid="franja-accion"
              [title]="principal.tooltip ?? principal.label"
              [attr.aria-busy]="principal.loading ?? false"
              [disabled]="principal.disabled || principal.loading"
              (click)="ejecutarAccion()"
            >
              {{ principal.label }}
            </button>
          }
          @for (icono of iconos(); track icono.id) {
            <button
              type="button"
              class="franja__icono"
              [title]="icono.label"
              [attr.aria-label]="icono.label"
              (click)="icono.ejecutar()"
            >
              <lucide-icon [img]="icono.icono" aria-hidden="true"></lucide-icon>
            </button>
          }
        </div>
      </section>
    } @else if (aviso(); as a) {
      <section class="franja" [class.franja--bajo-mes]="mes()" aria-label="Aviso">
        @if (contextoAviso(); as texto) {
          <p class="franja__contexto">{{ texto }}</p>
        }
        <p class="franja__titulo">{{ a.titulo }}</p>
        @if (a.accion; as boton) {
          <button type="button" class="franja__accion" (click)="boton.ejecutar()">
            {{ boton.label }}
          </button>
        }
        @if (a.pasos?.length) {
          <div class="franja__pasos" aria-hidden="true">
            @for (paso of a.pasos; track paso.label) {
              <span class="franja__paso" [attr.data-estado]="paso.estado"></span>
            }
          </div>
          @if (pasoActual(); as actual) {
            <p class="franja__contexto">Paso actual: {{ actual }}</p>
          }
        }
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: none;
      }

      @media (max-width: 767px) {
        :host {
          display: block;
          flex: none;
        }
      }

      .franja {
        padding: 14px 16px 16px;
        background: #14304f;
        color: #ffffff;
      }

      .franja--mes {
        display: flex;
        align-items: center;
        padding: 4px 4px 4px 2px;
      }

      .franja--bajo-mes {
        padding-top: 0;
      }

      .franja__mes {
        font-size: 14px;
        font-weight: 600;
        line-height: 20px;
        white-space: nowrap;
      }

      .franja__iconos {
        display: flex;
        margin-left: auto;
      }

      .franja__icono {
        display: grid;
        width: 44px;
        height: 44px;
        place-items: center;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: #ffffff;
        padding: 0;
        cursor: pointer;
      }

      .franja__icono:disabled {
        opacity: 0.4;
      }

      .franja__icono lucide-icon {
        width: 18px;
        height: 18px;
      }

      .franja__icono:focus-visible {
        outline: 2px solid #ffffff;
        outline-offset: -4px;
      }

      .franja p {
        margin: 0;
      }

      .franja__contexto {
        color: #c9d6e5;
        font-size: 13px;
        line-height: 18px;
      }

      .franja__titulo {
        padding-top: 2px;
        font-size: 19px;
        font-weight: 600;
        line-height: 25px;
        text-wrap: balance;
      }

      .franja__accion {
        min-height: 44px;
        margin-top: 12px;
        padding: 0 16px;
        border: 0;
        border-radius: 6px;
        background: #ffffff;
        color: #14304f;
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
      }

      .franja__contexto strong {
        color: #ffffff;
        font-weight: 600;
      }

      .franja__acciones {
        display: flex;
        align-items: center;
        padding-top: 10px;
      }

      .franja__acciones .franja__accion {
        min-width: 0;
        margin: 0 6px 0 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .franja__acciones .franja__icono {
        flex: none;
      }

      .franja__accion:disabled {
        opacity: 0.55;
      }

      .franja__accion:focus-visible {
        outline: 2px solid #ffffff;
        outline-offset: 2px;
      }

      .franja__pasos {
        display: flex;
        align-items: center;
        margin: 18px 0 8px;
      }

      .franja__paso {
        position: relative;
        flex: 1 1 0;
        height: 14px;
      }

      .franja__paso:last-child {
        flex: 0 0 14px;
      }

      .franja__paso::before {
        content: '';
        position: absolute;
        top: 2px;
        left: 0;
        z-index: 1;
        box-sizing: border-box;
        width: 10px;
        height: 10px;
        border: 1px solid #8fb0d2;
        border-radius: 50%;
        background: #14304f;
      }

      .franja__paso:not(:last-child)::after {
        content: '';
        position: absolute;
        top: 6px;
        right: 0;
        left: 10px;
        border-top: 1px dashed #6d8dae;
      }

      .franja__paso[data-estado='listo']::before {
        border-color: #ffffff;
        background: #ffffff;
      }

      .franja__paso[data-estado='listo']:not(:last-child)::after {
        border-top: 2px solid #ffffff;
      }

      .franja__paso[data-estado='actual']::before {
        top: 0;
        width: 14px;
        height: 14px;
        border: 4px solid #f3cf7a;
      }

      .franja__paso[data-estado='actual']:not(:last-child)::after {
        left: 14px;
      }
    `,
  ],
})
export class ShellAvisoFranjaComponent {
  private readonly contexto = inject(ShellPageContextService);
  readonly anteriorIcon = ChevronLeftIcon;
  readonly siguienteIcon = ChevronRightIcon;
  readonly aviso = this.contexto.aviso;
  readonly mes = this.contexto.mes;
  readonly iconos = this.contexto.iconos;
  /** El mes ya está sobre el aviso: «Diciembre 2026, falta confirmar» queda en «Falta confirmar». */
  readonly contextoAviso = computed(() => {
    const texto = this.aviso()?.contexto ?? '';
    const mes = this.mes()?.etiqueta;
    if (!mes || !texto.startsWith(mes)) return texto;
    const resto = texto.slice(mes.length).replace(/^,\s*/, '');
    return resto.charAt(0).toUpperCase() + resto.slice(1);
  });
  readonly accionesEnFranja = this.contexto.accionesEnFranja;
  readonly accion = this.contexto.primaryAction;
  readonly titulo = this.contexto.pageTitle;
  readonly nota = this.contexto.nota;
  readonly pasoActual = computed(
    () => this.aviso()?.pasos?.find((paso) => paso.estado === 'actual')?.label ?? null,
  );

  ejecutarAccion(): void {
    this.contexto.invokePrimaryAction();
  }
}
