import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../core/auth/auth.service';
import { AccesoMarcoComponent } from './acceso-marco.component';
import {
  cumpleRequisitosContrasena,
  enlaceTraeError,
  requisitosContrasena,
} from './acceso.rules';

type EstadoEnlace = 'comprobando' | 'vigente' | 'vencido';

@Component({
  selector: 'app-actualizar-contrasena-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AccesoMarcoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso.css',
  template: `
    <app-acceso-marco [titulo]="titulo()" [bajada]="bajada()" [error]="mensajeError()">
      @switch (enlace()) {
        @case ('vencido') {
          <a class="boton" routerLink="/recuperar-contrasena">Pedir otro enlace</a>
          <a class="enlace" routerLink="/login">Volver a ingresar</a>
        }
        @case ('vigente') {
          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="campo">
              <label for="new-password">Nueva contraseña</label>
              <input
                id="new-password"
                [type]="showPassword() ? 'text' : 'password'"
                autocomplete="new-password"
                formControlName="password"
                aria-describedby="new-password-requisitos"
                [attr.aria-invalid]="showPasswordError() || null"
              />
              @if (showPasswordError()) {
                <p class="campo__error" role="alert">Complete los requisitos.</p>
              }
            </div>

            <div class="campo">
              <label for="confirm-password">Repítala</label>
              <input
                id="confirm-password"
                [type]="showPassword() ? 'text' : 'password'"
                autocomplete="new-password"
                formControlName="confirmPassword"
                [attr.aria-invalid]="showConfirmPasswordError() || null"
                [attr.aria-describedby]="
                  showConfirmPasswordError() ? 'confirm-password-error' : null
                "
              />
              @if (showConfirmPasswordError()) {
                <p id="confirm-password-error" class="campo__error" role="alert">
                  Las contraseñas no son iguales.
                </p>
              }
            </div>

            <ul id="new-password-requisitos" class="requisitos">
              @for (requisito of requisitos(); track requisito.texto) {
                <li [class.cumple]="requisito.cumple">
                  {{ requisito.cumple ? 'Listo' : 'Falta' }}: {{ requisito.texto }}
                </li>
              }
            </ul>

            <label class="mostrar">
              <input
                type="checkbox"
                [checked]="showPassword()"
                (change)="togglePasswordVisibility()"
              />
              <span>Mostrar contraseña</span>
            </label>

            <button
              class="boton"
              type="submit"
              [disabled]="isSubmitting()"
              [attr.aria-busy]="isSubmitting()"
            >
              {{ isSubmitting() ? 'Guardando…' : 'Guardar contraseña' }}
            </button>
          </form>
          <!-- Con la sesión abierta, /login devolvería a esta misma pantalla. -->
          <button class="enlace" type="button" [disabled]="isSubmitting()" (click)="volver()">
            Cancelar
          </button>
        }
      }
    </app-acceso-marco>
  `,
})
export class ActualizarContrasenaPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly isSubmitting = signal(false);
  readonly submitted = signal(false);
  readonly enlace = signal<EstadoEnlace>('comprobando');
  readonly showPassword = signal(false);
  /** Se fija al entrar: al guardar, la marca desaparece junto con la sesión. */
  readonly passwordTemporal = signal(false);
  readonly mensajeError = signal<string | null>(null);

  readonly form = new FormGroup({
    password: new FormControl('', { nonNullable: true }),
    confirmPassword: new FormControl('', { nonNullable: true }),
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  protected readonly requisitos = computed(() =>
    requisitosContrasena(this.valores().password ?? ''),
  );

  protected readonly titulo = computed(() =>
    this.enlace() === 'vencido' ? 'El enlace ya no sirve' : 'Crear nueva contraseña',
  );

  protected readonly bajada = computed(() => {
    switch (this.enlace()) {
      case 'comprobando':
        return 'Comprobando el enlace…';
      case 'vencido':
        return 'Venció o ya se usó. Pida otro y ábralo apenas le llegue.';
      case 'vigente':
        return this.passwordTemporal()
          ? 'Ingresó con una contraseña temporal. Cámbiela para entrar al sistema.'
          : 'Al guardarla se cierran sus otras sesiones.';
    }
  });

  async ngOnInit(): Promise<void> {
    const { hash, search } = globalThis.location;
    const vigente =
      !enlaceTraeError(hash, search) && (await this.auth.esperarSesionRecuperacion());
    this.passwordTemporal.set(this.auth.debeCambiarPassword());
    this.enlace.set(vigente ? 'vigente' : 'vencido');
  }

  async volver(): Promise<void> {
    try {
      await this.auth.logout();
    } finally {
      await this.router.navigateByUrl('/login');
    }
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((value) => !value);
  }

  showPasswordError(): boolean {
    return this.submitted() && !cumpleRequisitosContrasena(this.form.controls.password.value);
  }

  showConfirmPasswordError(): boolean {
    const { password, confirmPassword } = this.form.getRawValue();
    return (
      this.submitted() && cumpleRequisitosContrasena(password) && password !== confirmPassword
    );
  }

  async submit(): Promise<void> {
    if (this.enlace() !== 'vigente' || this.isSubmitting()) return;
    this.submitted.set(true);
    this.mensajeError.set(null);
    if (this.showPasswordError() || this.showConfirmPasswordError()) return;

    this.isSubmitting.set(true);
    try {
      await this.auth.actualizarContrasena(this.form.controls.password.value);
    } catch (error: unknown) {
      this.mensajeError.set(
        error instanceof Error ? error.message : 'No fue posible actualizar la contraseña.',
      );
      this.isSubmitting.set(false);
      return;
    }

    // La contraseña ya quedó guardada: un problema al cerrar la sesión no es un error de guardado.
    try {
      await this.auth.logout();
    } catch {
      // Sigue a la pantalla de ingreso.
    }
    await this.router.navigateByUrl('/login', { state: { contrasenaGuardada: true } });
  }
}
