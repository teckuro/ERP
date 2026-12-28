import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { getEtiquetaAmbiente } from '../config/runtime-config';
import { AuthService, ErrorIngreso } from '../core/auth/auth.service';
import { CampoContrasenaComponent } from '../shared/components/ui/forms/campo-contrasena.component';
import { AccesoMarcoComponent } from './acceso-marco.component';
import { AccesoNotaComponent } from './acceso-nota.component';
import {
  correoDeEstado,
  motivoCorreo,
  nombrePantalla,
  rutaRetorno,
  textoNoCoincide,
} from './acceso.rules';
import { leerCorreoRecordado, recordarCorreo } from './correo-recordado';
import { crearCuentaRegresiva } from './cuenta-regresiva';

/** Lo que alcanza a verse de la salida antes de cambiar de pantalla. */
const SALIDA_MS = 160;

@Component({
  selector: 'app-login-page',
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
    <app-acceso-marco
      titulo="Ingresar"
      [tituloOculto]="true"
      [anuncio]="anuncio()"
      [conDemo]="mostrarDemo"
      [demoDetenida]="isSubmitting() || espera.activa()"
      [saliendo]="saliendo()"
      (demo)="loginDemo()"
    >
      <form class="pila" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (contrasenaGuardada) {
          <app-acceso-nota tipo="listo" texto="Contraseña guardada." />
        } @else if (pantallaPedida()) {
          <p class="sub sub--titulo">
            Ingrese para abrir <strong>{{ pantallaPedida() }}</strong>.
          </p>
        }

        @if (cuenta()) {
          <div class="cuenta">
            <p>{{ cuenta() }}</p>
            <button class="enlace" type="button" (click)="usarOtraCuenta()">Otra cuenta</button>
          </div>
          <!-- Para que el gestor de contraseñas sepa de qué cuenta es la clave. -->
          <input
            class="sr"
            type="email"
            autocomplete="username"
            readonly
            tabindex="-1"
            aria-hidden="true"
            [value]="cuenta()"
          />
        } @else {
          <div class="campo">
            <label for="login-email">Correo</label>
            <input
              #campoCorreo
              id="login-email"
              type="email"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              formControlName="email"
              [attr.aria-invalid]="errorCorreo() ? true : null"
              [attr.aria-describedby]="errorCorreo() ? 'login-email-error' : null"
            />
            @if (errorCorreo()) {
              <p id="login-email-error" class="campo__error" role="alert">{{ errorCorreo() }}</p>
            }
          </div>
        }

        <app-campo-contrasena
          idCampo="login-password"
          [control]="form.controls.password"
          [error]="errorClave()"
        />

        <label class="recordar">
          <input type="checkbox" [checked]="recordar()" (change)="cambiarRecordar($event)" />
          <span>Recordar correo</span>
        </label>

        @if (espera.activa()) {
          <app-acceso-nota tipo="espera" texto="Cinco intentos fallidos." />
        } @else if (mensajeError()) {
          <app-acceso-nota
            [tipo]="sinConexion() ? 'conexion' : 'error'"
            [texto]="mensajeError()!"
          />
        }

        <button
          #boton
          class="boton"
          type="submit"
          [attr.aria-disabled]="espera.activa() || null"
          [attr.aria-busy]="isSubmitting() || null"
        >
          @if (espera.activa()) {
            <!-- El lector no lee la cuenta segundo a segundo. -->
            <span aria-hidden="true">Espere {{ espera.texto() }}</span>
            <span class="sr">Ingresar, en espera</span>
          } @else {
            {{ isSubmitting() ? 'Ingresando…' : 'Ingresar' }}
          }
        </button>
      </form>

      <div class="pie">
        <a
          class="enlace"
          routerLink="/recuperar-contrasena"
          queryParamsHandling="preserve"
          [state]="{ correo: form.controls.email.value }"
        >
          Olvidé mi contraseña
        </a>
        @if (mostrarDemo) {
          <a class="enlace" routerLink="/usar-demo">Usar demo</a>
        }
      </div>
    </app-acceso-marco>
  `,
})
export class LoginPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly estadoNavegacion = this.router.currentNavigation()?.extras.state;
  /** Angular reutiliza la página si solo cambia el destino: se lee siempre el vigente. */
  private readonly parametros = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly retorno = computed(() =>
    rutaRetorno(this.parametros()?.get('returnUrl') ?? null),
  );
  private readonly correoGuardado = leerCorreoRecordado();
  private readonly correoInicial = correoDeEstado(this.estadoNavegacion) || this.correoGuardado;

  private readonly campoCorreo = viewChild<ElementRef<HTMLInputElement>>('campoCorreo');
  private readonly campoClave = viewChild.required(CampoContrasenaComponent);
  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');

  readonly isSubmitting = signal(false);
  readonly mensajeError = signal<string | null>(null);
  protected readonly sinConexion = signal(false);
  protected readonly errorCorreo = signal<string | null>(null);
  protected readonly errorClave = signal<string | null>(null);
  protected readonly anuncio = signal('');
  protected readonly saliendo = signal(false);
  protected readonly espera = crearCuentaRegresiva();

  /** Correo recordado que se muestra en vez del campo. */
  protected readonly cuenta = signal(
    this.correoInicial === this.correoGuardado ? this.correoGuardado : '',
  );
  protected readonly recordar = signal(this.cuenta() !== '');

  protected readonly contrasenaGuardada = this.estadoNavegacion?.['contrasenaGuardada'] === true;
  protected readonly pantallaPedida = computed(() => nombrePantalla(this.retorno()));
  /** La cuenta demo es solo para la base de pruebas. */
  protected readonly mostrarDemo = getEtiquetaAmbiente() === 'dev';

  readonly form = new FormGroup({
    email: new FormControl(this.correoInicial, { nonNullable: true }),
    password: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    const { email, password } = this.form.controls;
    email.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.errorCorreo.set(null));
    password.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.errorClave.set(null));

    afterNextRender(() => {
      if (this.correoInicial) this.campoClave().enfocar();
      else this.campoCorreo()?.nativeElement.focus();
      if (this.contrasenaGuardada) this.anuncio.set('Contraseña guardada.');
    });
  }

  async ngOnInit(): Promise<void> {
    if (this.auth.loginCooldownRemainingSec() > 0) this.esperar();
    const session = await this.auth.getSession();
    if (session?.user) await this.router.navigateByUrl(this.retorno());
  }

  protected cambiarRecordar(evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.recordar.set(marcado);
    if (!marcado) recordarCorreo('');
  }

  protected usarOtraCuenta(): void {
    recordarCorreo('');
    this.recordar.set(false);
    this.cuenta.set('');
    this.form.reset({ email: '', password: '' });
    this.mensajeError.set(null);
    afterNextRender(() => this.campoCorreo()?.nativeElement.focus(), { injector: this.injector });
  }

  async loginDemo(): Promise<void> {
    if (this.isSubmitting() || this.espera.activa()) return;
    this.limpiarErrores();
    await this.ingresar('demo@demo.cl', 'DEMO1234', true);
  }

  async submit(): Promise<void> {
    if (this.isSubmitting() || this.espera.activa()) return;
    this.limpiarErrores();
    const correo = this.form.controls.email.value.trim();
    const motivo = motivoCorreo(correo);
    if (motivo) {
      this.errorCorreo.set(motivo);
      this.campoCorreo()?.nativeElement.focus();
      return;
    }
    if (!this.form.controls.password.value) {
      this.errorClave.set('Escriba su contraseña.');
      this.campoClave().enfocar();
      return;
    }
    await this.ingresar(correo, this.form.controls.password.value);
  }

  private async ingresar(correo: string, clave: string, esDemo = false): Promise<void> {
    this.isSubmitting.set(true);
    this.anuncio.set('Ingresando…');
    try {
      await this.auth.login(correo, clave);
    } catch (error: unknown) {
      this.isSubmitting.set(false);
      this.anuncio.set('');
      this.explicarRechazo(error, esDemo);
      return;
    }

    if (!esDemo) recordarCorreo(this.recordar() ? correo : '');
    try {
      await this.mostrarSalida();
      await this.router.navigateByUrl(this.retorno());
    } finally {
      this.saliendo.set(false);
      this.isSubmitting.set(false);
    }
  }

  private explicarRechazo(error: unknown, esDemo: boolean): void {
    if (this.auth.loginCooldownRemainingSec() > 0) {
      this.form.controls.password.reset();
      this.esperar();
      this.boton().nativeElement.focus();
      return;
    }
    const motivo = error instanceof ErrorIngreso ? error.motivo : 'otro';
    if (motivo === 'no-coincide' && !esDemo) {
      this.errorClave.set(textoNoCoincide(this.auth.intentosRestantes()));
      this.campoClave().enfocar(true);
      return;
    }
    this.sinConexion.set(motivo === 'sin-conexion');
    this.mensajeError.set(
      this.sinConexion()
        ? 'Sin conexión. Lo escrito no se pierde.'
        : `No pudimos ${esDemo ? 'abrir la demo' : 'ingresar'}. Intente nuevamente en unos minutos.`,
    );
    this.boton().nativeElement.focus();
  }

  private esperar(): void {
    const segundos = this.auth.loginCooldownRemainingSec();
    this.anuncio.set(`Cinco intentos fallidos. Podrá ingresar en ${segundos} segundos.`);
    this.espera.iniciar(
      () => this.auth.loginCooldownRemainingSec(),
      () => {
        this.anuncio.set('Ya puede ingresar de nuevo.');
        // Si está corrigiendo el correo, no se le quita el cursor.
        const activo = document.activeElement;
        if (activo === document.body || activo === this.boton().nativeElement) {
          this.campoClave().enfocar();
        }
      },
    );
  }

  private limpiarErrores(): void {
    this.mensajeError.set(null);
    this.sinConexion.set(false);
    this.errorCorreo.set(null);
    this.errorClave.set(null);
  }

  private async mostrarSalida(): Promise<void> {
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    this.saliendo.set(true);
    await new Promise((listo) => setTimeout(listo, SALIDA_MS));
  }
}
