import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../core/auth/auth.service';
import { AccesoMarcoComponent } from './acceso-marco.component';
import { AccesoNotaComponent } from './acceso-nota.component';
import { correoDeEstado, esLimiteDePedidos, motivoCorreo } from './acceso.rules';
import { crearCuentaRegresiva } from './cuenta-regresiva';

const ESPERA_REENVIO_MS = 60_000;
const MAXIMO_REENVIOS = 3;
const LIMITE = 'Espere unos minutos para pedir otro.';

@Component({
  selector: 'app-recuperar-contrasena-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AccesoMarcoComponent, AccesoNotaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso.css',
  template: `
    <app-acceso-marco
      [titulo]="emailEnviado() ? 'Revise su correo' : 'Recuperar contraseña'"
      [anuncio]="anuncio()"
    >
      @if (emailEnviado(); as correo) {
        <p class="sub sub--titulo">
          Si <strong>{{ correo }}</strong> tiene acceso, recibirá un enlace.
        </p>
        @if (mensajeError()) {
          <app-acceso-nota tipo="error" [texto]="mensajeError()!" />
        }
        @if (limite()) {
          <app-acceso-nota tipo="espera" [texto]="textoLimite" />
        } @else {
          <button
            class="boton boton--dos"
            type="button"
            [attr.aria-disabled]="espera.activa() || null"
            [attr.aria-busy]="isSubmitting() || null"
            (click)="reenviar()"
          >
            @if (espera.activa()) {
              <span aria-hidden="true">Reenviar en {{ espera.texto() }}</span>
              <span class="sr">Reenviar, disponible en un minuto</span>
            } @else {
              {{ isSubmitting() ? 'Enviando…' : 'Reenviar' }}
            }
          </button>
        }
        <div class="pie">
          <a class="enlace" routerLink="/login" queryParamsHandling="preserve" [state]="{ correo }">
            Volver
          </a>
          <button class="enlace" type="button" (click)="reintentar()">Otro correo</button>
        </div>
      } @else {
        <form class="pila" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="campo">
            <label for="recovery-email">Correo</label>
            <input
              #campoCorreo
              id="recovery-email"
              type="email"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              formControlName="email"
              [attr.aria-invalid]="errorCorreo() ? true : null"
              [attr.aria-describedby]="errorCorreo() ? 'recovery-email-error' : null"
            />
            @if (errorCorreo()) {
              <p id="recovery-email-error" class="campo__error" role="alert">
                {{ errorCorreo() }}
              </p>
            }
          </div>
          @if (mensajeError()) {
            <app-acceso-nota tipo="error" [texto]="mensajeError()!" />
          }
          @if (limite()) {
            <app-acceso-nota tipo="espera" [texto]="textoLimite" />
          }
          <button class="boton" type="submit" [attr.aria-busy]="isSubmitting() || null">
            {{ isSubmitting() ? 'Enviando…' : 'Enviar enlace' }}
          </button>
        </form>
        <div class="pie">
          <a
            class="enlace"
            routerLink="/login"
            queryParamsHandling="preserve"
            [state]="{ correo: form.controls.email.value }"
          >
            Volver
          </a>
        </div>
      }
    </app-acceso-marco>
  `,
})
export class RecuperarContrasenaPage {
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly marco = viewChild.required(AccesoMarcoComponent);
  private readonly campoCorreo = viewChild<ElementRef<HTMLInputElement>>('campoCorreo');
  private reenvios = 0;

  readonly isSubmitting = signal(false);
  readonly mensajeError = signal<string | null>(null);
  readonly emailEnviado = signal('');
  protected readonly errorCorreo = signal<string | null>(null);
  protected readonly textoLimite = LIMITE;
  protected readonly limite = signal(false);
  protected readonly anuncio = signal('');
  protected readonly espera = crearCuentaRegresiva();

  readonly form = new FormGroup({
    email: new FormControl(correoDeEstado(inject(Router).currentNavigation()?.extras.state), {
      nonNullable: true,
    }),
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.errorCorreo.set(null));
    this.enfocarCorreo();
  }

  reintentar(): void {
    this.emailEnviado.set('');
    this.mensajeError.set(null);
    this.limite.set(false);
    this.anuncio.set('');
    this.form.reset({ email: '' });
    this.enfocarCorreo();
  }

  async submit(): Promise<void> {
    if (this.isSubmitting()) return;
    this.mensajeError.set(null);
    const correo = this.form.controls.email.value.trim();
    const motivo = motivoCorreo(correo);
    this.errorCorreo.set(motivo);
    if (motivo) {
      this.campoCorreo()?.nativeElement.focus();
      return;
    }

    if (!(await this.pedirEnlace(correo))) return;
    this.reenvios = 0;
    this.limite.set(false);
    this.emailEnviado.set(correo);
    this.anuncio.set(`Si ${correo} tiene acceso, recibirá un enlace.`);
    this.marco().enfocarTitulo();
  }

  protected async reenviar(): Promise<void> {
    if (this.isSubmitting() || this.espera.activa()) return;
    this.mensajeError.set(null);
    if (!(await this.pedirEnlace(this.emailEnviado()))) return;
    this.reenvios++;
    this.anuncio.set('Pedido enviado. Revise también el correo no deseado.');
    if (this.reenvios >= MAXIMO_REENVIOS) this.mostrarLimite();
  }

  private async pedirEnlace(correo: string): Promise<boolean> {
    this.isSubmitting.set(true);
    try {
      await this.auth.solicitarRecuperacionContrasena(correo);
    } catch (error: unknown) {
      const motivo = error instanceof Error ? error.message : 'No fue posible enviar el correo.';
      if (esLimiteDePedidos(motivo)) this.mostrarLimite();
      else this.mensajeError.set(motivo);
      return false;
    } finally {
      this.isSubmitting.set(false);
    }
    const hasta = Date.now() + ESPERA_REENVIO_MS;
    this.espera.iniciar(() => Math.max(0, Math.ceil((hasta - Date.now()) / 1000)));
    return true;
  }

  private mostrarLimite(): void {
    this.limite.set(true);
    this.anuncio.set(LIMITE);
    // El botón de reenviar, que tenía el foco, desaparece.
    if (this.emailEnviado()) this.marco().enfocarTitulo();
  }

  private enfocarCorreo(): void {
    afterNextRender(() => this.campoCorreo()?.nativeElement.focus(), { injector: this.injector });
  }
}
