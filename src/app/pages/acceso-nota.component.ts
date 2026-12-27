import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  CheckIcon,
  CircleAlertIcon,
  ClockIcon,
  LucideAngularModule,
  WifiOffIcon,
} from 'lucide-angular';

const ICONOS = {
  listo: CheckIcon,
  espera: ClockIcon,
  error: CircleAlertIcon,
  conexion: WifiOffIcon,
} as const;

/** Aviso de una línea dentro de los formularios de acceso. */
@Component({
  selector: 'app-acceso-nota',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso.css',
  template: `
    <p
      class="nota"
      [class.nota--aviso]="tipo() === 'espera'"
      [class.nota--error]="esError()"
      [attr.role]="esError() ? 'alert' : null"
    >
      <lucide-icon [img]="icono()" [size]="20" aria-hidden="true" />
      <span>{{ texto() }}</span>
    </p>
  `,
})
export class AccesoNotaComponent {
  readonly tipo = input.required<keyof typeof ICONOS>();
  readonly texto = input.required<string>();

  protected readonly icono = computed(() => ICONOS[this.tipo()]);
  protected readonly esError = computed(
    () => this.tipo() === 'error' || this.tipo() === 'conexion',
  );
}
