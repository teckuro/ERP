import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { BellIcon, LucideAngularModule } from 'lucide-angular';

import {
  FUENTE_NOTIFICACIONES,
  textoContador,
  type ShellNotificacion,
} from './shell-notificaciones';
import { ShellNotificacionesPanelComponent } from './shell-notificaciones-panel.component';
import { ShellPageContextService } from './shell-page-context.service';

/** Al cambiar de pantalla no se vuelve a leer antes de este tiempo; al abrir la campana, siempre. */
const VIGENCIA_MS = 5 * 60_000;

/**
 * Campana de la cabecera: el aviso de la pantalla actual y las tareas con plazo de
 * toda la empresa. En móvil el aviso de la pantalla va además en la franja
 * (`ShellAvisoFranjaComponent`).
 */
@Component({
  selector: 'app-shell-aviso-boton',
  standalone: true,
  imports: [LucideAngularModule, ShellNotificacionesPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-abierto]': 'abierto()',
    '(document:click)': 'cerrarSiEsAfuera($event)',
    '(document:keydown.escape)': 'cerrarYVolver()',
  },
  template: `
    <button
      #boton
      type="button"
      class="aviso-btn"
      [class.aviso-btn--hay]="!!aviso() && !cantidad()"
      aria-haspopup="dialog"
      [attr.aria-expanded]="abierto()"
      [attr.aria-label]="nombreBoton()"
      [title]="nombreBoton()"
      (click)="alternar()"
    >
      <lucide-icon [img]="campana" aria-hidden="true"></lucide-icon>
      @if (contador(); as texto) {
        <span class="aviso-btn__numero" aria-hidden="true">{{ texto }}</span>
      }
    </button>
    @if (abierto()) {
      <app-shell-notificaciones-panel
        [aviso]="aviso()"
        [notificaciones]="notificaciones()"
        [cargando]="cargando()"
        [error]="error()"
        [avisoFallos]="avisoFallos()"
        (cerrar)="cerrarYVolver()"
        (accionAviso)="ejecutarAviso()"
        (elegir)="abrir($event)"
        (verTodas)="verTodas()"
        (reintentar)="cargar()"
      />
    }
  `,
  styles: [
    `
      :host {
        position: relative;
        display: block;
      }

      .aviso-btn {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--erp-tinta-3);
        cursor: pointer;
      }

      @media (max-width: 1024px) {
        .aviso-btn {
          height: 44px;
        }
      }

      .aviso-btn:hover,
      .aviso-btn[aria-expanded='true'] {
        background: var(--erp-fondo-2);
        color: var(--erp-tinta);
      }

      .aviso-btn--hay,
      .aviso-btn--hay:hover,
      .aviso-btn--hay[aria-expanded='true'] {
        color: var(--erp-aviso-texto);
      }

      .aviso-btn lucide-icon {
        width: 17px;
        height: 17px;
      }

      .aviso-btn__numero {
        position: absolute;
        top: -3px;
        right: -7px;
        box-sizing: border-box;
        min-width: 20px;
        height: 18px;
        padding: 0 5px;
        border-radius: 9px;
        background: var(--erp-error);
        box-shadow: 0 0 0 2px #ffffff;
        color: #ffffff;
        font-size: var(--erp-letra-12);
        font-weight: 600;
        line-height: 18px;
        text-align: center;
      }

      .aviso-btn:focus-visible {
        outline: 2px solid var(--erp-primary);
        outline-offset: 2px;
      }

      /* En móvil el panel usa el ancho de la cabecera, no el del botón. */
      @media (max-width: 767px) {
        :host {
          position: static;
        }
      }
    `,
  ],
})
export class ShellAvisoBotonComponent {
  private readonly contexto = inject(ShellPageContextService);
  private readonly fuente = inject(FUENTE_NOTIFICACIONES, { optional: true });
  private readonly router = inject(Router);
  private readonly raiz: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');

  readonly campana = BellIcon;
  /** El de la pantalla, salvo que ya sea una de las notificaciones. */
  readonly aviso = computed(() => {
    const aviso = this.contexto.aviso();
    return aviso && !aviso.yaEnCampana ? aviso : null;
  });
  readonly notificaciones = signal<readonly ShellNotificacion[]>([]);
  readonly cargando = signal(false);
  readonly error = signal(false);
  readonly avisoFallos = signal('');
  readonly abierto = signal(false);
  private solicitud = 0;
  private leidoEn = 0;

  readonly cantidad = computed(
    () => this.notificaciones().length + (this.aviso()?.cantidad ? 1 : 0),
  );
  readonly contador = computed(() => textoContador(this.cantidad()));
  readonly nombreBoton = computed(() => {
    const cantidad = this.cantidad();
    if (cantidad)
      return `Notificaciones: ${cantidad} ${cantidad === 1 ? 'pendiente' : 'pendientes'}`;
    if (this.aviso()) return 'Notificaciones: hay un aviso de esta pantalla';
    if (this.error() || this.avisoFallos()) return 'Notificaciones: no se pudo leer todo';
    return 'Notificaciones';
  });

  constructor() {
    afterNextRender(() => void this.cargar());
    this.router.events.pipe(takeUntilDestroyed()).subscribe((evento) => {
      if (evento instanceof NavigationEnd && Date.now() - this.leidoEn > VIGENCIA_MS) {
        void this.cargar();
      }
    });
  }

  /** Mientras relee deja a la vista lo que ya había. */
  async cargar(desdeCero = false): Promise<void> {
    if (!this.fuente) return;
    const solicitud = ++this.solicitud;
    this.leidoEn = Date.now();
    this.cargando.set(true);
    this.error.set(false);
    try {
      const carga = await this.fuente.cargar(desdeCero);
      if (solicitud !== this.solicitud) return;
      this.notificaciones.set(carga.notificaciones);
      this.avisoFallos.set(carga.avisoFallos);
    } catch {
      if (solicitud !== this.solicitud) return;
      this.notificaciones.set([]);
      this.avisoFallos.set('');
      this.error.set(true);
    }
    this.cargando.set(false);
  }

  alternar(): void {
    this.abierto.update((abierto) => !abierto);
    if (this.abierto() && !this.cargando()) void this.cargar(true);
  }

  cerrar(): void {
    this.abierto.set(false);
  }

  /** Con la X o Escape el foco vuelve a la campana. */
  cerrarYVolver(): void {
    if (!this.abierto()) return;
    this.cerrar();
    this.boton().nativeElement.focus();
  }

  cerrarSiEsAfuera(evento: Event): void {
    if (this.abierto() && !evento.composedPath().includes(this.raiz.nativeElement)) this.cerrar();
  }

  ejecutarAviso(): void {
    const accion = this.aviso()?.accion;
    this.cerrar();
    accion?.ejecutar();
  }

  abrir({ ruta, queryParams }: ShellNotificacion): void {
    this.cerrar();
    void this.router.navigate([ruta], { queryParams });
  }

  verTodas(): void {
    this.cerrar();
    void this.router.navigate(['/vencimientos']);
  }
}
