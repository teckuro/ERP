import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import { AuthService, ErrorIngreso } from '../core/auth/auth.service';
import { cumpleRequisitosContrasena, requisitosContrasena } from '../pages/acceso.rules';
import { crearCuentaRegresiva } from '../pages/cuenta-regresiva';
import { PanelLateralComponent } from '../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CampoContrasenaComponent } from '../shared/components/ui/forms/campo-contrasena.component';
import { textoClaveNoCoincide } from './cuenta-usuario.rules';
import { IconoAccionComponent } from '../shared/components/ui/primitives/icono-accion/icono-accion.component';

type Campo = 'actual' | 'nueva' | 'repetir';

/** Panel para cambiar la contraseña sin salir de la pantalla en que se está trabajando. */
@Component({
  selector: 'app-cambiar-contrasena',
  standalone: true,
  imports: [
    IconoAccionComponent,
    ReactiveFormsModule,
    PanelLateralComponent,
    CampoContrasenaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-panel-lateral
      titulo="Cambiar contraseña"
      subtitulo="Al guardarla se cierran sus otras sesiones."
      (cerrar)="alCerrar()"
    >
      <form id="form-cambiar-contrasena" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <input
          class="correo"
          type="text"
          autocomplete="username"
          readonly
          tabindex="-1"
          aria-hidden="true"
          [value]="auth.currentEmail() ?? ''"
        />
        <app-campo-contrasena
          #campoActual
          idCampo="cambiar-actual"
          etiqueta="Contraseña actual"
          [control]="form.controls.actual"
          [error]="errores().actual ?? null"
        />
        <div>
          <app-campo-contrasena
            #campoNueva
            idCampo="cambiar-nueva"
            etiqueta="Contraseña nueva"
            autocompletar="new-password"
            ayuda="cambiar-requisitos"
            [control]="form.controls.nueva"
            [error]="errores().nueva ?? null"
          />
          <ul id="cambiar-requisitos">
            @for (requisito of requisitos(); track requisito.texto) {
              <li [class.cumple]="requisito.cumple">
                <span class="marca-req" aria-hidden="true"></span>{{ requisito.texto
                }}<span class="solo-lector">{{ requisito.cumple ? ', cumplido' : ', falta' }}</span>
              </li>
            }
          </ul>
        </div>
        <app-campo-contrasena
          #campoRepetir
          idCampo="cambiar-repetir"
          etiqueta="Repítala"
          autocompletar="new-password"
          [control]="form.controls.repetir"
          [error]="errores().repetir ?? null"
        />
        @if (bloqueo.activa()) {
          <p class="nota nota--alerta" role="alert">Cinco intentos fallidos.</p>
        } @else if (error()) {
          <p class="nota nota--error" role="alert">{{ error() }}</p>
        }
      </form>
      <div pie class="pie">
        <button
          type="submit"
          form="form-cambiar-contrasena"
          class="boton boton--principal"
          [disabled]="guardando() || bloqueo.activa()"
          [attr.aria-busy]="guardando()"
        >
          <app-icono-accion de="Guardar" />
          @if (guardando()) {
            Guardando…
          } @else if (bloqueo.activa()) {
            Espere {{ bloqueo.texto() }}
          } @else {
            Guardar
          }
        </button>
      </div>
    </app-panel-lateral>
  `,
  styleUrls: ['../shared/components/ui/feedback/panel-lateral/panel-piezas.css'],
  styles: `
    /* La cuenta regresiva va en el botón deshabilitado y tiene que leerse. */
    .boton--principal:disabled {
      opacity: 1;
      background: var(--erp-linea);
      color: var(--erp-tinta-2);
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    /* Para que el gestor de contraseñas sepa a qué cuenta pertenece. */
    .correo,
    .solo-lector {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      border: 0;
      padding: 0;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    #cambiar-requisitos {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 18px;
      padding-top: 9px;
      color: var(--erp-tinta-2);
      font-size: var(--erp-letra-14);
      line-height: 20px;
    }
    li {
      display: flex;
      align-items: center;
    }
    li.cumple {
      color: var(--erp-tinta);
    }
    .marca-req {
      display: grid;
      width: 18px;
      height: 18px;
      flex: none;
      box-sizing: border-box;
      place-items: center;
      margin-right: 7px;
      border: 1.5px solid var(--erp-borde);
      border-radius: 50%;
    }
    .cumple .marca-req {
      border-color: var(--erp-primary);
      background: var(--erp-primary);
    }
    .cumple .marca-req::after {
      width: 8px;
      height: 4px;
      border: solid #ffffff;
      border-width: 0 0 1.75px 1.75px;
      transform: translateY(-1px) rotate(-45deg);
      content: '';
    }
  `,
})
export class CambiarContrasenaComponent {
  readonly cerrar = output<void>();
  /** Con el texto que confirma lo que pasó. */
  readonly guardada = output<string>();

  protected readonly auth = inject(AuthService);
  protected readonly bloqueo = crearCuentaRegresiva();
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly errores = signal<Partial<Record<Campo, string>>>({});

  protected readonly form = new FormGroup({
    actual: new FormControl('', { nonNullable: true }),
    nueva: new FormControl('', { nonNullable: true }),
    repetir: new FormControl('', { nonNullable: true }),
  });

  private readonly nueva = toSignal(this.form.controls.nueva.valueChanges, { initialValue: '' });
  protected readonly requisitos = computed(() => requisitosContrasena(this.nueva()));

  private readonly campoActual = viewChild.required<CampoContrasenaComponent>('campoActual');
  private readonly campoNueva = viewChild.required<CampoContrasenaComponent>('campoNueva');
  private readonly campoRepetir = viewChild.required<CampoContrasenaComponent>('campoRepetir');

  constructor() {
    // Al abrir, el foco va al primer campo (después de que el panel tomó el suyo).
    afterNextRender(() => this.campoActual().enfocar());
    for (const campo of ['actual', 'nueva', 'repetir'] as const) {
      this.form.controls[campo].valueChanges
        .pipe(takeUntilDestroyed())
        .subscribe(() => this.errores.update((actual) => ({ ...actual, [campo]: undefined })));
    }
    this.contarBloqueo();
  }

  protected alCerrar(): void {
    // Mientras guarda no se cierra: se perdería el resultado.
    if (!this.guardando()) this.cerrar.emit();
  }

  protected async guardar(): Promise<void> {
    if (this.guardando() || this.bloqueo.activa()) return;
    this.error.set('');
    this.errores.set({});
    const { actual, nueva, repetir } = this.form.getRawValue();
    if (!actual) return this.marcar('actual', 'Escriba su contraseña actual.');
    if (!cumpleRequisitosContrasena(nueva)) return this.marcar('nueva', 'Faltan requisitos.');
    if (nueva !== repetir) {
      return this.marcar('repetir', repetir ? 'No son iguales.' : 'Repita la contraseña.');
    }

    this.guardando.set(true);
    try {
      const otrasCerradas = await this.auth.cambiarContrasena(actual, nueva);
      this.guardada.emit(
        otrasCerradas
          ? 'Contraseña guardada.'
          : 'Contraseña guardada. No se pudieron cerrar sus otras sesiones.',
      );
    } catch (error: unknown) {
      this.rechazar(error);
    } finally {
      this.guardando.set(false);
    }
  }

  private rechazar(error: unknown): void {
    const motivo = error instanceof ErrorIngreso ? error.motivo : 'otro';
    if (motivo === 'no-coincide' && this.auth.intentosRestantes() > 0) {
      this.marcar('actual', textoClaveNoCoincide(this.auth.intentosRestantes()));
    } else if (motivo === 'no-coincide' || motivo === 'bloqueo') {
      this.contarBloqueo();
    } else if (motivo === 'igual-anterior' || motivo === 'debil') {
      this.marcar('nueva', (error as ErrorIngreso).message);
    } else {
      this.error.set(
        error instanceof ErrorIngreso
          ? error.message
          : 'No fue posible guardar la contraseña. Intente nuevamente.',
      );
    }
  }

  private marcar(campo: Campo, texto: string): void {
    this.errores.set({ [campo]: texto });
    const campos = {
      actual: this.campoActual,
      nueva: this.campoNueva,
      repetir: this.campoRepetir,
    };
    campos[campo]().enfocar(true);
  }

  private contarBloqueo(): void {
    this.bloqueo.iniciar(
      () => this.auth.loginCooldownRemainingSec(),
      () => this.campoActual().enfocar(true),
    );
  }
}
