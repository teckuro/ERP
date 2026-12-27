import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { getEtiquetaAmbiente } from '../config/runtime-config';
import { AuthService, ErrorIngreso } from '../core/auth/auth.service';
import { AccesoMarcoComponent } from './acceso-marco.component';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AccesoMarcoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso.css',
  template: `
    <app-acceso-marco
      titulo="Ingresar"
      [bajada]="
        contrasenaGuardada
          ? 'Contraseña guardada. Ya puede ingresar con ella.'
          : 'Use su correo de la empresa.'
      "
      [error]="mensajeError()"
    >
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="campo">
          <label for="login-email">Correo</label>
          <input
            id="login-email"
            type="email"
            autocomplete="username"
            formControlName="email"
            [attr.aria-invalid]="showEmailError() || null"
            [attr.aria-describedby]="showEmailError() ? 'login-email-error' : null"
          />
          @if (showEmailError()) {
            <p id="login-email-error" class="campo__error" role="alert">
              Escriba un correo válido.
            </p>
          }
        </div>

        <div class="campo">
          <label for="login-password">Contraseña</label>
          <input
            id="login-password"
            [type]="showPassword() ? 'text' : 'password'"
            autocomplete="current-password"
            formControlName="password"
            [attr.aria-invalid]="showPasswordError() || null"
            [attr.aria-describedby]="showPasswordError() ? 'login-password-error' : null"
          />
          @if (showPasswordError()) {
            <p id="login-password-error" class="campo__error" role="alert">
              Escriba su contraseña.
            </p>
          }
        </div>

        <label class="mostrar">
          <input type="checkbox" [checked]="showPassword()" (change)="togglePasswordVisibility()" />
          <span>Mostrar contraseña</span>
        </label>

        <button
          class="boton"
          type="submit"
          [disabled]="isSubmitting()"
          [attr.aria-busy]="isSubmitting()"
        >
          {{ isSubmitting() ? 'Ingresando…' : 'Ingresar' }}
        </button>
      </form>

      <a class="enlace" routerLink="/recuperar-contrasena" [state]="{ correo: form.value.email }">
        Olvidé mi contraseña
      </a>
      @if (mostrarDemo) {
        <button class="enlace" type="button" [disabled]="isSubmitting()" (click)="loginDemo()">
          Entrar como demo
        </button>
      }
    </app-acceso-marco>
  `,
})
export class LoginPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly estadoNavegacion = this.router.currentNavigation()?.extras.state;

  readonly isSubmitting = signal(false);
  readonly submitted = signal(false);
  readonly mensajeError = signal<string | null>(null);
  readonly showPassword = signal(false);

  protected readonly contrasenaGuardada = this.estadoNavegacion?.['contrasenaGuardada'] === true;
  /** La cuenta demo es solo para la base de pruebas. */
  protected readonly mostrarDemo = getEtiquetaAmbiente() === 'dev';

  readonly form = new FormGroup({
    email: new FormControl(correoDe(this.estadoNavegacion), {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  async ngOnInit(): Promise<void> {
    const session = await this.auth.getSession();
    if (session?.user) {
      await this.router.navigateByUrl(this.safeReturnUrl());
    }
  }

  // Solo al enviar: si apareciera al salir del campo, movería el enlace que se está tocando.
  showEmailError(): boolean {
    return this.submitted() && this.form.controls.email.invalid;
  }

  showPasswordError(): boolean {
    return this.submitted() && this.form.controls.password.invalid;
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((value) => !value);
  }

  async loginDemo(): Promise<void> {
    this.form.setValue({
      email: 'demo@demo.cl',
      password: 'DEMO1234',
    });
    await this.submit();
  }

  async submit(): Promise<void> {
    if (this.isSubmitting()) return;
    this.submitted.set(true);
    this.mensajeError.set(null);
    if (this.form.invalid) return;

    this.isSubmitting.set(true);
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.login(email, password);
      await this.router.navigateByUrl(this.safeReturnUrl());
    } catch (error: unknown) {
      this.mensajeError.set(
        error instanceof ErrorIngreso
          ? error.message
          : 'No pudimos ingresar. Intente nuevamente en unos minutos.',
      );
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private safeReturnUrl(): string {
    const value = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/';
    if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/login')) return '/';
    return value;
  }
}

/** El correo viaja en el estado de la navegación, nunca en la dirección. */
function correoDe(estado: Record<string, unknown> | undefined): string {
  const correo = estado?.['correo'];
  return typeof correo === 'string' ? correo : '';
}
