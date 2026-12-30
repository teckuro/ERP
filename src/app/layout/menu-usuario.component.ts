import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ChevronUpIcon, KeyRoundIcon, LucideAngularModule, PowerIcon } from 'lucide-angular';

import { getEtiquetaAmbiente } from '../config/runtime-config';
import { AuthService } from '../core/auth/auth.service';
import { CambiosSinGuardarService } from '../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { etiquetaRolRemuneraciones } from '../core/auth/erp-permisos-remuneraciones.rules';
import { ErpPermisosRemuneracionesService } from '../core/auth/erp-permisos-remuneraciones.service';
import { CerrarSesionService } from './cerrar-sesion.service';
import { esCuentaDemo, inicialesDe, nombreVisible } from './cuenta-usuario.rules';

/** Botón al pie del menú lateral: quién está conectado, cambiar contraseña y cerrar sesión. */
@Component({
  selector: 'app-menu-usuario',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.solo-iconos]': 'soloIconos()',
    '(document:pointerdown)': 'alPulsarFuera($event)',
  },
  template: `
    @if (abierto()) {
      <div class="menu">
        <p>{{ esDemo() ? 'Cuenta de pruebas' : correo() }}</p>
        <div
          #lista
          id="erp-menu-usuario"
          role="menu"
          aria-label="Su cuenta"
          (keydown)="alPulsarTecla($event)"
        >
          @if (!esDemo()) {
            <button type="button" role="menuitem" tabindex="-1" (click)="elegirCambiar()">
              <lucide-icon [img]="llave" [size]="18" aria-hidden="true" />
              Cambiar contraseña
            </button>
          }
          <button
            type="button"
            role="menuitem"
            tabindex="-1"
            [attr.aria-disabled]="cierre.cerrando() || null"
            (click)="cerrarSesion()"
          >
            <lucide-icon [img]="apagar" [size]="18" aria-hidden="true" />
            {{ cierre.cerrando() ? 'Cerrando sesión…' : 'Cerrar sesión' }}
          </button>
        </div>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
      </div>
    }
    <button
      #boton
      type="button"
      class="usuario"
      aria-haspopup="menu"
      aria-controls="erp-menu-usuario"
      [attr.aria-expanded]="abierto()"
      [attr.aria-label]="'Su cuenta: ' + nombre() + ', ' + rol()"
      [attr.title]="soloIconos() ? nombre() + ' · ' + rol() : null"
      (click)="abierto() ? cerrar() : abrir()"
      (keydown.arrowup)="abrir($event, true)"
      (keydown.arrowdown)="abrir($event)"
    >
      <span class="iniciales" aria-hidden="true">{{ iniciales() }}</span>
      <span class="datos">
        <span class="nombre">{{ nombre() }}</span>
        <span class="rol">{{ rol() }}</span>
      </span>
      <lucide-icon class="flecha" [img]="flecha" [size]="16" aria-hidden="true" />
    </button>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      flex: none;
      border-top: 1px solid var(--erp-linea);
      padding: 6px 8px;
      color: var(--erp-tinta);
    }
    button {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 10px;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: -2px;
    }
    .usuario {
      min-height: 46px;
      border-radius: 6px;
      padding: 4px 8px;
    }
    .usuario:hover,
    .usuario[aria-expanded='true'] {
      background: var(--erp-primary-soft);
    }
    .iniciales {
      display: grid;
      width: 28px;
      height: 28px;
      flex: none;
      place-items: center;
      border-radius: 50%;
      background: var(--erp-elegido);
      color: var(--erp-primary-hover);
      font-size: var(--erp-letra-12);
      font-weight: 600;
    }
    .usuario[aria-expanded='true'] .iniciales {
      background: #ffffff;
    }
    .datos {
      display: grid;
      min-width: 0;
      flex: 1;
      gap: 1px;
      line-height: calc(16 / 13);
    }
    .datos > span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nombre {
      font-size: var(--erp-letra-13);
      font-weight: 600;
    }
    .rol {
      color: var(--erp-tinta-2);
      font-size: var(--erp-letra-13);
    }
    .flecha {
      display: inline-flex;
      flex: none;
      color: var(--erp-tinta-2);
      transition: transform 180ms;
    }
    .usuario[aria-expanded='true'] .flecha {
      transform: rotate(180deg);
    }
    .menu {
      position: absolute;
      right: 8px;
      bottom: calc(100% + 4px);
      left: 8px;
      border-radius: 16px;
      background: #ffffff;
      padding: 6px;
      box-shadow:
        0 0 0 1px rgba(13, 40, 46, 0.08),
        0 1px 2px rgba(13, 40, 46, 0.1),
        0 4px 10px rgba(13, 40, 46, 0.09),
        0 14px 32px rgba(13, 40, 46, 0.15);
      transform-origin: 20% 100%;
      animation: menu-usuario-entra 150ms cubic-bezier(0.2, 0.75, 0.25, 1);
    }
    @keyframes menu-usuario-entra {
      from {
        opacity: 0;
        transform: translateY(6px) scale(0.97);
      }
    }
    .menu p {
      margin: 0;
      padding: 6px 10px 8px;
      color: var(--erp-tinta-2);
      font-size: var(--erp-letra-13);
      line-height: 18px;
      overflow-wrap: anywhere;
    }
    .menu p.error {
      color: var(--erp-error-texto);
      font-weight: 500;
    }
    .menu button {
      min-height: 44px;
      border-radius: 10px;
      padding: 0 10px;
      font-size: var(--erp-letra-14);
      transition: background-color 150ms;
    }
    .menu button:hover,
    .menu button:focus {
      background: var(--erp-primary-soft);
    }
    .menu lucide-icon {
      display: inline-flex;
      color: var(--erp-tinta-2);
    }
    :host(.solo-iconos) .menu {
      right: auto;
      width: 232px;
    }
    :host(.solo-iconos) .usuario {
      justify-content: center;
      padding: 4px 0;
    }
    :host(.solo-iconos) :is(.datos, .flecha) {
      display: none;
    }
    @media (prefers-reduced-motion: reduce) {
      .menu {
        animation: none;
      }
      .flecha,
      .menu button {
        transition: none;
      }
    }
  `,
})
export class MenuUsuarioComponent {
  readonly soloIconos = input(false);
  readonly cambiarContrasena = output<void>();

  private readonly auth = inject(AuthService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly inyector = inject(Injector);
  private readonly raiz = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');
  protected readonly cierre = inject(CerrarSesionService);
  private readonly cambios = inject(CambiosSinGuardarService);

  protected readonly abierto = signal(false);
  protected readonly error = signal('');
  protected readonly llave = KeyRoundIcon;
  protected readonly apagar = PowerIcon;
  protected readonly flecha = ChevronUpIcon;

  protected readonly correo = computed(() => this.auth.currentEmail() ?? '');
  protected readonly nombre = computed(() => nombreVisible(this.auth.currentUser()));
  protected readonly iniciales = computed(() => inicialesDe(this.auth.currentUser()));
  protected readonly rol = computed(() => etiquetaRolRemuneraciones(this.permisos.rol()));
  protected readonly esDemo = computed(() =>
    esCuentaDemo(this.correo(), getEtiquetaAmbiente(), this.auth.currentUser()?.app_metadata),
  );

  protected abrir(evento?: Event, alFinal = false): void {
    evento?.preventDefault();
    this.error.set('');
    this.abierto.set(true);
    afterNextRender(
      () =>
        this.opciones()
          .at(alFinal ? -1 : 0)
          ?.focus(),
      {
        injector: this.inyector,
      },
    );
  }

  protected cerrar(): void {
    this.abierto.set(false);
    this.boton().nativeElement.focus();
  }

  protected alPulsarTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      // Solo el menú: que no se cierre también lo que hay debajo.
      evento.preventDefault();
      evento.stopPropagation();
      this.cerrar();
      return;
    }
    if (evento.key === 'Tab') {
      // El foco sigue desde el botón, como si el menú no hubiera estado.
      this.cerrar();
      return;
    }
    const opciones = this.opciones();
    const actual = opciones.findIndex((opcion) => opcion === evento.target);
    const destino = {
      ArrowDown: actual + 1,
      ArrowUp: actual - 1 + opciones.length,
      Home: 0,
      End: opciones.length - 1,
    }[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    opciones[destino % opciones.length]?.focus();
  }

  protected alPulsarFuera(evento: Event): void {
    if (this.abierto() && !this.raiz.nativeElement.contains(evento.target as Node)) {
      this.abierto.set(false);
    }
  }

  protected elegirCambiar(): void {
    // El foco queda en el botón: ahí vuelve cuando se cierra el panel.
    this.cerrar();
    this.cambiarContrasena.emit();
  }

  protected async cerrarSesion(): Promise<void> {
    this.error.set('');
    // Se pregunta antes: sin sesión ya no se podría guardar.
    if (!(await this.cambios.puedeSalir())) return;
    try {
      await this.cierre.cerrar();
    } catch {
      this.error.set('No se pudo cerrar la sesión. Intente nuevamente.');
    }
  }

  private opciones(): HTMLElement[] {
    return [
      ...(this.lista()?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
    ];
  }
}
