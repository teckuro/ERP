import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { EyeIcon, EyeOffIcon, LucideAngularModule } from 'lucide-angular';

/**
 * Campo de contraseña con botón para verla y aviso de Bloq Mayús.
 * Las medidas se ajustan desde afuera con `--campo-alto` y `--campo-radio`.
 * Con la clase `nombre-dentro`, el nombre va dentro del campo (pantallas de acceso).
 */
@Component({
  selector: 'app-campo-contrasena',
  standalone: true,
  imports: [ReactiveFormsModule, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label [attr.for]="idCampo()">{{ etiqueta() }}</label>
    <div class="caja">
      <input
        #entrada
        [id]="idCampo()"
        [type]="visible() ? 'text' : 'password'"
        [attr.autocomplete]="autocompletar()"
        autocapitalize="none"
        spellcheck="false"
        [formControl]="control()"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="descritoPor()"
        (keydown)="revisarMayusculas($event)"
        (keyup)="revisarMayusculas($event)"
        (blur)="bloqMayus.set(false)"
      />
      <button
        type="button"
        [attr.aria-label]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
        [title]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
        (click)="alternar()"
      >
        <lucide-icon [img]="visible() ? ojoTachado : ojo" [size]="20" aria-hidden="true" />
      </button>
    </div>
    @if (bloqMayus()) {
      <p class="mayus" [id]="idCampo() + '-mayus'">Bloq Mayús está activado.</p>
    }
    @if (error()) {
      <p class="error" [id]="idCampo() + '-error'" role="alert">{{ error() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      color: var(--erp-tinta);
      font-size: var(--erp-letra-14);
      line-height: 20px;
    }
    label {
      display: block;
      margin-bottom: 5px;
      font-weight: 500;
    }
    .caja {
      position: relative;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      height: var(--campo-alto, 40px);
      border: 1px solid var(--erp-borde);
      border-radius: var(--campo-radio, 6px);
      background: #ffffff;
      padding: 0 48px 0 var(--campo-relleno, 12px);
      color: inherit;
      font: inherit;
      font-size: var(--campo-letra, 14px);
      transition: border-color 150ms;
    }
    input:hover {
      border-color: var(--erp-tinta-3);
    }
    input:focus {
      border-color: var(--erp-primary);
      outline: 3px solid var(--erp-primary-medio);
    }
    input[aria-invalid='true'] {
      border-color: var(--erp-error-texto);
      background: var(--erp-error-fondo);
      box-shadow: inset 0 0 0 1px var(--erp-error-texto);
    }
    input[aria-invalid='true']:focus {
      outline-color: var(--erp-error);
    }
    button {
      position: absolute;
      top: 50%;
      right: 2px;
      display: grid;
      place-items: center;
      width: 44px;
      height: min(44px, 100%);
      border: 0;
      border-radius: var(--campo-radio, 6px);
      background: transparent;
      color: var(--erp-tinta-2);
      transform: translateY(-50%);
      cursor: pointer;
    }
    button:hover {
      color: var(--erp-tinta);
    }
    button:focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: -4px;
    }
    p {
      margin: 6px 0 0;
      font-weight: 500;
    }
    .mayus {
      color: var(--erp-aviso-texto);
    }
    .error {
      color: var(--erp-error-texto);
    }
    :host(.nombre-dentro) {
      position: relative;
      label {
        position: absolute;
        z-index: 1;
        top: calc(var(--campo-alto) / 2 - 19px);
        left: calc(var(--campo-relleno) + 1px);
        margin: 0;
        color: var(--erp-tinta-2);
        font-size: var(--erp-letra-13);
        line-height: 16px;
        pointer-events: none;
        transition: color 120ms;
      }
      input {
        padding-top: 18px;
        transition:
          border-color 120ms,
          box-shadow 120ms;
      }
      input:focus {
        outline: 0;
        box-shadow:
          inset 0 0 0 1px var(--erp-primary),
          0 0 0 4px rgba(15, 96, 104, 0.16);
      }
      input[aria-invalid='true']:focus {
        box-shadow:
          inset 0 0 0 1px var(--erp-error-texto),
          0 0 0 4px rgba(179, 55, 47, 0.16);
      }
      button {
        right: 6px;
        border-radius: 10px;
      }
      button:hover {
        background: var(--erp-fondo-2);
      }
      p {
        padding-left: calc(var(--campo-relleno) + 1px);
      }
    }
    :host(.nombre-dentro:focus-within) label {
      color: var(--erp-primary);
    }
    :host(.nombre-dentro:has([aria-invalid='true'])) label {
      color: var(--erp-error-texto);
    }
    @media (max-width: 859px) {
      /* Con menos de 16 px, Safari de iPhone acerca la página al tocar el campo. */
      input {
        height: max(44px, var(--campo-alto, 44px));
        font-size: var(--erp-letra-16);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      input {
        transition: none;
      }
    }
  `,
})
export class CampoContrasenaComponent {
  readonly idCampo = input.required<string>();
  readonly etiqueta = input('Contraseña');
  readonly control = input.required<FormControl<string>>();
  readonly autocompletar = input<'current-password' | 'new-password'>('current-password');
  readonly error = input<string | null>(null);
  /** Id de un texto propio de la pantalla que explica el campo, por ejemplo los requisitos. */
  readonly ayuda = input<string | null>(null);

  protected readonly visible = signal(false);
  protected readonly bloqMayus = signal(false);
  protected readonly ojo = EyeIcon;
  protected readonly ojoTachado = EyeOffIcon;

  protected readonly descritoPor = computed(() => {
    const id = this.idCampo();
    const partes = [
      this.ayuda(),
      this.bloqMayus() ? `${id}-mayus` : null,
      this.error() ? `${id}-error` : null,
    ].filter(Boolean);
    return partes.length > 0 ? partes.join(' ') : null;
  });

  private readonly entrada = viewChild.required<ElementRef<HTMLInputElement>>('entrada');

  enfocar(seleccionar = false): void {
    const campo = this.entrada().nativeElement;
    campo.focus();
    if (seleccionar) campo.select();
  }

  protected alternar(): void {
    this.visible.update((valor) => !valor);
    this.enfocar();
  }

  protected revisarMayusculas(evento: KeyboardEvent): void {
    // El autocompletado del navegador dispara `keydown` sin este método.
    if (typeof evento.getModifierState !== 'function') return;
    this.bloqMayus.set(evento.getModifierState('CapsLock'));
  }
}
