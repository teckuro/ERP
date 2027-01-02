import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ChevronLeftIcon, ChevronRightIcon, LucideAngularModule } from 'lucide-angular';

import { ShellPageContextService } from './shell-page-context.service';
import { IconoAccionComponent } from '../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Aviso de la pantalla en móvil: franja bajo la cabecera, con el avance del mes si lo hay. */
@Component({
  selector: 'app-shell-aviso-franja',
  standalone: true,
  imports: [IconoAccionComponent, LucideAngularModule, NgTemplateOutlet],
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
          <ng-container [ngTemplateOutlet]="botonesVista" />
        </span>
      </div>
    } @else if (vistas().length) {
      <div class="franja franja--mes">
        <span class="franja__mes franja__mes--solo">{{ vistaActiva() }}</span>
        <span class="franja__iconos"><ng-container [ngTemplateOutlet]="botonesVista" /></span>
      </div>
    }
    <ng-template #botonesVista>
      @for (vista of vistas(); track vista.id) {
        <button
          type="button"
          class="franja__icono"
          [title]="vista.label"
          [attr.aria-label]="vista.label"
          [attr.aria-pressed]="vista.activa"
          (click)="vista.elegir()"
        >
          <lucide-icon [img]="vista.icono" aria-hidden="true"></lucide-icon>
        </button>
      }
    </ng-template>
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
              <app-icono-accion [de]="principal.label" />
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
            <app-icono-accion [de]="boton.label" />
            {{ boton.label }}
          </button>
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
        background: var(--erp-marca);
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
        font-size: var(--erp-letra-14);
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

      .franja__mes--solo {
        padding-left: 12px;
      }

      .franja__icono[aria-pressed='true'] {
        background: var(--erp-primary);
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
        color: var(--erp-primary-linea);
        font-size: var(--erp-letra-13);
        line-height: 18px;
      }

      .franja__titulo {
        padding-top: 2px;
        font-size: var(--erp-letra-18);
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
        color: var(--erp-marca);
        font: inherit;
        font-size: var(--erp-letra-14);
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
        padding: 0 12px;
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
    `,
  ],
})
export class ShellAvisoFranjaComponent {
  private readonly contexto = inject(ShellPageContextService);
  readonly anteriorIcon = ChevronLeftIcon;
  readonly siguienteIcon = ChevronRightIcon;
  readonly aviso = computed(() => {
    const aviso = this.contexto.aviso();
    return aviso?.sinFranja ? null : aviso;
  });
  readonly mes = this.contexto.mes;
  readonly iconos = this.contexto.iconos;
  readonly vistas = this.contexto.vistas;
  readonly vistaActiva = computed(() => this.vistas().find(({ activa }) => activa)?.label ?? '');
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

  ejecutarAccion(): void {
    this.contexto.invokePrimaryAction();
  }
}
