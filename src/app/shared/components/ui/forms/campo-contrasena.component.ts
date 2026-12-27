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
      color: #172033;
      font-size: 14px;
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
      border: 1px solid #7c8798;
      border-radius: var(--campo-radio, 6px);
      background: #ffffff;
      padding: 0 48px 0 var(--campo-relleno, 12px);
      color: inherit;
      font: inherit;
      font-size: var(--campo-letra, 14px);
      transition: border-color 150ms;
    }
    input:hover {
      border-color: #4f6684;
    }
    input:focus {
      border-color: #1f4e8c;
      outline: 3px solid #6a92c4;
    }
    input[aria-invalid='true'] {
      border-color: #8c2626;
      background: #fffafa;
      box-shadow: inset 0 0 0 1px #8c2626;
    }
    input[aria-invalid='true']:focus {
      outline-color: #c2706a;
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
      color: #4d596b;
      transform: translateY(-50%);
      cursor: pointer;
    }
    button:hover {
      color: #172033;
    }
    button:focus-visible {
      outline: 2px solid #1f4e8c;
      outline-offset: -4px;
    }
    p {
      margin: 6px 0 0;
      font-weight: 500;
    }
    .mayus {
      color: #6b4409;
    }
    .error {
      color: #8c2626;
    }
    @media (max-width: 859px) {
      /* Con menos de 16 px, Safari de iPhone acerca la página al tocar el campo. */
      input {
        height: max(44px, var(--campo-alto, 44px));
        font-size: 16px;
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
