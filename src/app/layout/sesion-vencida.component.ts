import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule, XIcon } from 'lucide-angular';

import { AuthService, ErrorIngreso } from '../core/auth/auth.service';
import { irAlIngreso } from '../core/auth/salida-demo';
import { crearCuentaRegresiva } from '../pages/cuenta-regresiva';
import { retenerFoco } from '../shared/components/ui/feedback/trampa-foco.util';
import { CampoContrasenaComponent } from '../shared/components/ui/forms/campo-contrasena.component';
import { CerrarSesionService } from './cerrar-sesion.service';
import { textoClaveNoCoincide } from './cuenta-usuario.rules';
import { IconoAccionComponent } from '../shared/components/ui/primitives/icono-accion/icono-accion.component';

type EstadoEnlace = 'sin-pedir' | 'enviando' | 'enviado';

/**
 * Retoma la sesión sin salir de la pantalla: lo escrito debajo no se toca. La ventana sigue a
 * `sesionVencida`, así que también se cierra sola si la persona ingresa en otra pestaña.
 */
@Component({
  selector: 'app-sesion-vencida',
  standalone: true,
  imports: [
    IconoAccionComponent,
    ReactiveFormsModule,
    LucideAngularModule,
    CampoContrasenaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:focusin)': 'recordarFoco($event)',
  },
  template: `
    @if (auth.sesionVencida()) {
      @if (abierta()) {
        <dialog
          #ventana
          tabindex="-1"
          aria-modal="true"
          aria-labelledby="sesion-vencida-titulo"
          aria-describedby="sesion-vencida-texto"
          (cancel)="$event.preventDefault(); cerrarVentana()"
        >
          <header>
            <h2 id="sesion-vencida-titulo">Su sesión venció</h2>
            <button
              type="button"
              class="x"
              aria-label="Cerrar"
              title="Cerrar"
              (click)="cerrarVentana()"
            >
              <lucide-icon [img]="equis" [size]="18" aria-hidden="true" />
            </button>
          </header>
          <p id="sesion-vencida-texto" class="texto">Lo escrito no se pierde.</p>
          <p class="correo">{{ auth.currentEmail() }}</p>
          <form (submit)="$event.preventDefault(); ingresar()" novalidate>
            <input type="hidden" autocomplete="username" [value]="auth.currentEmail() ?? ''" />
            <app-campo-contrasena
              #campo
              idCampo="sesion-clave"
              [control]="clave"
              [error]="errorClave()"
            />
            @if (bloqueo.activa()) {
              <p class="nota nota--alerta" role="alert">Cinco intentos fallidos.</p>
            } @else if (error()) {
              <p class="nota nota--error" role="alert">{{ error() }}</p>
            }
            @if (enlace() === 'enviado') {
              <p class="nota" role="status">
                Enlace enviado. Cree su contraseña en otra pestaña y vuelva aquí.
              </p>
            }
            <button
              type="submit"
              class="principal"
              [attr.aria-disabled]="bloqueo.activa() || null"
              [attr.aria-busy]="ingresando()"
            >
              <app-icono-accion de="Ingresar" />
              @if (ingresando()) {
                Ingresando…
              } @else if (bloqueo.activa()) {
                Espere {{ bloqueo.texto() }}
              } @else {
                Ingresar
              }
            </button>
          </form>
          <div class="enlaces">
            <button
              type="button"
              class="enlace"
              [attr.aria-disabled]="enlace() === 'enviando' || null"
              (click)="pedirEnlace()"
            >
              <app-icono-accion
                [de]="enlace() === 'enviando' ? 'Enviando…' : 'Olvidé mi contraseña'"
              />
              {{ enlace() === 'enviando' ? 'Enviando…' : 'Olvidé mi contraseña' }}
            </button>
            <button
              type="button"
              class="enlace"
              [attr.aria-disabled]="cierre.cerrando() || ingresando() || null"
              (click)="salirSinGuardar()"
            >
              <app-icono-accion
                [de]="cierre.cerrando() ? 'Cerrando sesión…' : 'Cerrar sesión sin guardar'"
              />
              {{ cierre.cerrando() ? 'Cerrando sesión…' : 'Cerrar sesión sin guardar' }}
            </button>
          </div>
        </dialog>
      } @else {
        <div #franja class="franja" role="status" [class.franja--encima]="hayAlgoDebajo()">
          <span>Su sesión venció. Lo escrito sigue aquí.</span>
          <button #retomar type="button" (click)="abierta.set(true)">Ingresar</button>
        </div>
      }
    }
  `,
  styleUrl: './sesion-vencida.component.css',
})
export class SesionVencidaComponent {
  /** Texto para el aviso breve de la aplicación. */
  readonly aviso = output<string>();

  protected readonly auth = inject(AuthService);
  protected readonly cierre = inject(CerrarSesionService);
  private readonly router = inject(Router);

  protected readonly equis = XIcon;
  protected readonly clave = new FormControl('', { nonNullable: true });
  protected readonly bloqueo = crearCuentaRegresiva();
  protected readonly abierta = signal(true);
  protected readonly ingresando = signal(false);
  protected readonly enlace = signal<EstadoEnlace>('sin-pedir');
  protected readonly errorClave = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly hayAlgoDebajo = signal(false);

  private readonly ventana = viewChild<ElementRef<HTMLDialogElement>>('ventana');
  private readonly campo = viewChild<CampoContrasenaComponent>('campo');
  private readonly franja = viewChild<ElementRef<HTMLElement>>('franja');
  private readonly retomar = viewChild<ElementRef<HTMLElement>>('retomar');

  /** Dónde estaba escribiendo la persona. */
  private origen: HTMLElement | null = null;
  private estabaVencida = false;

  constructor() {
    this.clave.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.errorClave.set(null));

    effect(() => {
      const vencida = this.auth.sesionVencida();
      untracked(() => (vencida ? this.alVencer() : this.alTerminar()));
    });

    effect((alLimpiar) => {
      const ventana = this.ventana()?.nativeElement;
      if (!ventana) return;
      untracked(() => alLimpiar(this.mostrar(ventana)));
    });

    effect(() => this.retomar()?.nativeElement.focus());

    effect(() => {
      if (!this.auth.cierreEnOtraPestana()) return;
      // La marca se retira al final: mientras dura, ninguna pantalla puede retener la salida.
      void irAlIngreso(this.router).finally(() => this.auth.atenderCierreEnOtraPestana());
    });
  }

  protected cerrarVentana(): void {
    this.hayAlgoDebajo.set(this.hayModal());
    this.abierta.set(false);
  }

  protected async ingresar(): Promise<void> {
    if (this.ingresando() || this.bloqueo.activa()) return;
    this.error.set('');
    if (!this.clave.value) {
      this.marcarClave('Escriba su contraseña.');
      return;
    }

    this.ingresando.set(true);
    try {
      await this.auth.reingresar(this.clave.value);
    } catch (error: unknown) {
      this.rechazar(error);
    } finally {
      this.ingresando.set(false);
    }
  }

  protected async pedirEnlace(): Promise<void> {
    if (this.enlace() === 'enviando') return;
    this.error.set('');
    this.enlace.set('enviando');
    try {
      await this.auth.solicitarRecuperacionContrasena(this.auth.currentEmail() ?? '');
      this.enlace.set('enviado');
    } catch (error: unknown) {
      this.enlace.set('sin-pedir');
      this.error.set(error instanceof Error ? error.message : 'No fue posible enviar el enlace.');
    }
  }

  protected async salirSinGuardar(): Promise<void> {
    if (this.ingresando()) return;
    try {
      await this.cierre.cerrar();
    } catch {
      // `logout` ya vació la sesión en esta pestaña: solo falta salir.
      await irAlIngreso(this.router);
    }
  }

  /** Con la ventana cerrada se puede seguir escribiendo: el foco vuelve al último lugar. */
  protected recordarFoco(evento: Event): void {
    if (!this.auth.sesionVencida() || this.abierta()) return;
    const destino = evento.target;
    this.hayAlgoDebajo.set(this.hayModal());
    if (destino instanceof HTMLElement && !this.franja()?.nativeElement.contains(destino)) {
      this.origen = destino;
    }
  }

  private alVencer(): void {
    this.estabaVencida = true;
    this.origen = document.activeElement as HTMLElement | null;
    this.clave.reset();
    this.errorClave.set(null);
    this.error.set('');
    this.enlace.set('sin-pedir');
    this.abierta.set(true);
  }

  private alTerminar(): void {
    if (!this.estabaVencida) return;
    this.estabaVencida = false;
    this.clave.reset();
    // Sin usuario fue un cierre: se va a /login y no hay nada que retomar.
    if (!this.auth.currentUser() || this.auth.cierreEnOtraPestana()) return;
    // Primero sale la ventana, que mientras está abierta no deja enfocar lo de abajo.
    this.ventana()?.nativeElement.close?.();
    if (this.origen?.isConnected) this.origen.focus({ preventScroll: true });
    this.aviso.emit('Sesión abierta. Si estaba guardando, guarde de nuevo.');
  }

  private mostrar(ventana: HTMLDialogElement): () => void {
    if (ventana.showModal) ventana.showModal();
    else ventana.setAttribute('open', '');
    const soltarFoco = retenerFoco(ventana);
    // Antes que nadie: Escape cierra esta ventana y no lo que está debajo.
    const alPulsar = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return;
      evento.preventDefault();
      evento.stopImmediatePropagation();
      this.cerrarVentana();
    };
    window.addEventListener('keydown', alPulsar, true);
    this.contarBloqueo();
    this.campo()?.enfocar();
    return () => {
      window.removeEventListener('keydown', alPulsar, true);
      soltarFoco();
    };
  }

  private rechazar(error: unknown): void {
    const motivo = error instanceof ErrorIngreso ? error.motivo : 'otro';
    const restantes = this.auth.intentosRestantes();
    if (motivo === 'no-coincide' && restantes > 0) {
      this.marcarClave(textoClaveNoCoincide(restantes));
    } else if (motivo === 'no-coincide' || motivo === 'bloqueo') {
      this.clave.reset();
      this.contarBloqueo();
    } else if (motivo === 'sin-conexion') {
      this.error.set('Sin conexión. Lo escrito no se pierde.');
    } else {
      this.error.set('No pudimos ingresar. Intente nuevamente en unos minutos.');
    }
  }

  private marcarClave(texto: string): void {
    this.errorClave.set(texto);
    this.campo()?.enfocar(true);
  }

  private contarBloqueo(): void {
    this.bloqueo.iniciar(
      () => this.auth.loginCooldownRemainingSec(),
      () => this.campo()?.enfocar(),
    );
  }

  private hayModal(): boolean {
    const propia = this.ventana()?.nativeElement;
    return [...document.querySelectorAll('[aria-modal="true"]')].some((modal) => modal !== propia);
  }
}
