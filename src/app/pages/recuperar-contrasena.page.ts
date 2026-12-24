import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../core/auth/auth.service';
import { AccesoMarcoComponent } from './acceso-marco.component';

@Component({
  selector: 'app-recuperar-contrasena-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AccesoMarcoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso.css',
  template: `
    <app-acceso-marco
      [titulo]="emailEnviado() ? 'Revise su correo' : 'Recuperar contraseña'"
      [bajada]="bajada()"
      [error]="mensajeError()"
    >
      @if (emailEnviado(); as correo) {
        <a class="boton" routerLink="/login" [state]="{ correo }">Volver a ingresar</a>
        <button class="enlace" type="button" (click)="reintentar()">Usar otro correo</button>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="campo">
            <label for="recovery-email">Correo</label>
            <input
              id="recovery-email"
              type="email"
              autocomplete="username"
              formControlName="email"
              [attr.aria-invalid]="showEmailError() || null"
              [attr.aria-describedby]="showEmailError() ? 'recovery-email-error' : null"
            />
            @if (showEmailError()) {
              <p id="recovery-email-error" class="campo__error" role="alert">
                Escriba un correo válido.
              </p>
            }
          </div>

          <button
            class="boton"
            type="submit"
            [disabled]="isSubmitting()"
            [attr.aria-busy]="isSubmitting()"
          >
            {{ isSubmitting() ? 'Enviando…' : 'Enviar enlace' }}
          </button>
        </form>
        <a class="enlace" routerLink="/login" [state]="{ correo: form.value.email }">
          Volver a ingresar
        </a>
      }
    </app-acceso-marco>
  `,
})
export class RecuperarContrasenaPage {
  private readonly auth = inject(AuthService);
  private readonly correoInicial: unknown =
    inject(Router).currentNavigation()?.extras.state?.['correo'];

  readonly isSubmitting = signal(false);
  readonly submitted = signal(false);
  readonly mensajeError = signal<string | null>(null);
  readonly emailEnviado = signal('');

  protected readonly bajada = computed(() =>
    this.emailEnviado()
      ? `Si ${this.emailEnviado()} tiene acceso, recibirá un enlace que sirve una sola vez. ` +
        'Si no aparece en unos minutos, revise el correo no deseado.'
      : 'Le enviaremos un enlace para crear una nueva.',
  );

  readonly form = new FormGroup({
    email: new FormControl(typeof this.correoInicial === 'string' ? this.correoInicial : '', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });

  showEmailError(): boolean {
    return this.submitted() && this.form.controls.email.invalid;
  }

  reintentar(): void {
    this.emailEnviado.set('');
    this.mensajeError.set(null);
    this.submitted.set(false);
  }

  async submit(): Promise<void> {
    if (this.isSubmitting()) return;
    this.submitted.set(true);
    this.mensajeError.set(null);
    if (this.form.invalid) return;

    this.isSubmitting.set(true);
    try {
      const email = this.form.controls.email.value.trim();
      await this.auth.solicitarRecuperacionContrasena(email);
      this.emailEnviado.set(email);
    } catch (error: unknown) {
      this.mensajeError.set(
        error instanceof Error ? error.message : 'No fue posible enviar el correo.',
      );
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
