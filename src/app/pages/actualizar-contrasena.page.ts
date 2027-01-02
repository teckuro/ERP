import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../core/auth/auth.service';
import { CampoContrasenaComponent } from '../shared/components/ui/forms/campo-contrasena.component';
import { AccesoMarcoComponent } from './acceso-marco.component';
import { AccesoNotaComponent } from './acceso-nota.component';
import {
  cumpleRequisitosContrasena,
  enlaceTraeError,
  esIgualALaAnterior,
  requisitosContrasena,
} from './acceso.rules';

type EstadoEnlace = 'comprobando' | 'vigente' | 'vencido';

const TITULOS: Record<EstadoEnlace, string> = {
  comprobando: 'Comprobando enlace…',
  vigente: 'Crear contraseña',
  vencido: 'El enlace venció',
};

@Component({
  selector: 'app-actualizar-contrasena-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AccesoMarcoComponent,
    AccesoNotaComponent,
    CampoContrasenaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso.css',
  template: `
    <app-acceso-marco [titulo]="encabezado()" [anuncio]="anuncio()">
      @if (enlace() === 'vigente') {
        <p class="sub sub--titulo">
          {{
            passwordTemporal()
              ? 'Entró con una contraseña temporal. Cree la suya.'
              : 'Al guardarla se cierran sus otras sesiones.'
          }}
        </p>
        <form class="pila" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <!-- Para que el gestor de contraseñas guarde la nueva en la cuenta que corresponde. -->
          <input
            class="sr"
            type="email"
            autocomplete="username"
            readonly
            tabindex="-1"
            aria-hidden="true"
            [value]="auth.currentEmail() ?? ''"
          />
          <div>
            <app-campo-contrasena
              class="nombre-dentro"
              idCampo="new-password"
              etiqueta="Contraseña nueva"
              autocompletar="new-password"
              ayuda="new-password-requisitos"
              [control]="form.controls.password"
              [error]="errorNueva()"
            />
            <ul id="new-password-requisitos" class="requisitos">
              @for (requisito of requisitos(); track requisito.texto) {
                <li [class.cumple]="requisito.cumple" [class.falta]="requisito.falta">
                  <i aria-hidden="true"></i>
                  <span
                    >{{ requisito.texto
                    }}<span class="sr">{{
                      requisito.cumple ? ', cumplido' : ', falta'
                    }}</span></span
                  >
                </li>
              }
            </ul>
          </div>
          <app-campo-contrasena
            class="nombre-dentro"
            idCampo="confirm-password"
            etiqueta="Repítala"
            autocompletar="new-password"
            [control]="form.controls.confirmPassword"
            [error]="errorRepetida()"
          />
          @if (mensajeError()) {
            <app-acceso-nota tipo="error" [texto]="mensajeError()!" />
          }
          <button class="boton" type="submit" [attr.aria-busy]="isSubmitting() || null">
            {{ isSubmitting() ? 'Guardando…' : 'Guardar' }}
          </button>
        </form>
        <div class="pie">
          <!-- Con la sesión abierta, /login devolvería a esta misma pantalla. -->
          <button class="enlace" type="button" [disabled]="isSubmitting()" (click)="volver()">
            Cancelar
          </button>
        </div>
      } @else {
        @if (enlace() === 'comprobando') {
          <div class="comprueba" aria-hidden="true"><i></i></div>
        }
        <a
          class="boton"
          [class.boton--dos]="enlace() === 'comprobando'"
          routerLink="/recuperar-contrasena"
        >
          Pedir otro
        </a>
        <div class="pie"><a class="enlace" routerLink="/login">Volver</a></div>
      }
    </app-acceso-marco>
  `,
})
export class ActualizarContrasenaPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly marco = viewChild.required(AccesoMarcoComponent);
  private readonly campos = viewChildren(CampoContrasenaComponent);

  readonly isSubmitting = signal(false);
  readonly enlace = signal<EstadoEnlace>('comprobando');
  /** Se fija al entrar: al guardar, la marca desaparece junto con la sesión. */
  readonly passwordTemporal = signal(false);
  readonly mensajeError = signal<string | null>(null);
  protected readonly errorNueva = signal<string | null>(null);
  protected readonly errorRepetida = signal<string | null>(null);

  readonly form = new FormGroup({
    password: new FormControl('', { nonNullable: true }),
    confirmPassword: new FormControl('', { nonNullable: true }),
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  protected readonly requisitos = computed(() =>
    requisitosContrasena(this.valores().password ?? '').map((requisito) => ({
      ...requisito,
      falta: this.errorNueva() !== null && !requisito.cumple,
    })),
  );
  protected readonly encabezado = computed(() => TITULOS[this.enlace()]);
  protected readonly anuncio = computed(() =>
    this.isSubmitting() ? 'Guardando…' : this.enlace() === 'vigente' ? '' : this.encabezado(),
  );

  constructor() {
    const { password, confirmPassword } = this.form.controls;
    password.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.errorNueva.set(null));
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.errorRepetida.set(null));
    confirmPassword.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.mensajeError.set(null));
  }

  async ngOnInit(): Promise<void> {
    const { hash, search } = globalThis.location;
    const vigente = !enlaceTraeError(hash, search) && (await this.auth.esperarSesionRecuperacion());
    this.passwordTemporal.set(this.auth.debeCambiarPassword());
    this.enlace.set(vigente ? 'vigente' : 'vencido');
    afterNextRender(() => (vigente ? this.campos()[0]?.enfocar() : this.marco().enfocarTitulo()), {
      injector: this.injector,
    });
  }

  async volver(): Promise<void> {
    try {
      await this.auth.logout();
    } finally {
      await this.router.navigateByUrl('/login');
    }
  }

  async submit(): Promise<void> {
    if (this.enlace() !== 'vigente' || this.isSubmitting() || !this.revisar()) return;

    const nueva = this.form.controls.password.value;
    // Al guardar se cierra la sesión y con ella se pierde el correo.
    const correo = this.auth.currentEmail() ?? '';
    this.mensajeError.set(null);
    this.isSubmitting.set(true);
    try {
      await this.auth.actualizarContrasena(nueva);
    } catch (error: unknown) {
      this.isSubmitting.set(false);
      this.explicarRechazo(error);
      return;
    }

    // Desde aquí la contraseña ya quedó guardada: otro problema no es un error de guardado.
    if (this.passwordTemporal() && (await this.entrarCon(correo, nueva))) return;
    try {
      await this.auth.logout();
    } catch {
      // Sigue a la pantalla de ingreso.
    }
    await this.router.navigateByUrl('/login', { state: { contrasenaGuardada: true, correo } });
  }

  private revisar(): boolean {
    const { password, confirmPassword } = this.form.getRawValue();
    if (!cumpleRequisitosContrasena(password)) {
      this.errorNueva.set('Faltan requisitos.');
      this.campos()[0].enfocar();
      return false;
    }
    if (password !== confirmPassword) {
      this.errorRepetida.set(confirmPassword ? 'No son iguales.' : 'Repita la contraseña.');
      this.campos()[1].enfocar(true);
      return false;
    }
    return true;
  }

  private explicarRechazo(error: unknown): void {
    const motivo =
      error instanceof Error ? error.message : 'No fue posible actualizar la contraseña.';
    if (esIgualALaAnterior(motivo)) {
      this.errorNueva.set('Use una distinta de la anterior.');
      this.campos()[0].enfocar(true);
      return;
    }
    this.mensajeError.set(motivo);
  }

  private async entrarCon(correo: string, clave: string): Promise<boolean> {
    try {
      await this.auth.login(correo, clave);
      return await this.router.navigateByUrl('/');
    } catch {
      return false;
    }
  }
}
