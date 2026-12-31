import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { PanelLateralComponent } from '../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type {
  ItemCampoModalAccionAvanzada,
  RevisionNormativaBitacoraAlta,
  VmPendientesAlta,
} from '../../../models/empleado-alta-avanzada.vm';
import { IconoAccionComponent } from '../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Qué falta para terminar el alta: revisiones legales y datos por paso, cada uno con su enlace. */
@Component({
  selector: 'app-alta-pendientes',
  standalone: true,
  imports: [IconoAccionComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-panel-lateral
      titulo="Pendientes del alta"
      [subtitulo]="subtitulo()"
      (cerrar)="cerrar.emit()"
    >
      @for (caso of vm().revisiones; track caso.id) {
        <section class="pendientes__bloque">
          <h3>{{ caso.titulo }}</h3>
          <p>{{ caso.detalle }}</p>
          <div class="pendientes__acciones">
            @if (caso.puedeAplicarCorreccion) {
              <button
                type="button"
                class="pendientes__boton pendientes__aplicar"
                (click)="aplicarRevision.emit(caso)"
              >
                <app-icono-accion
                  [de]="caso.origen === 'aplicabilidad' ? 'Ir al campo' : 'Aplicar sugerencia'"
                />
                {{ caso.origen === 'aplicabilidad' ? 'Ir al campo' : 'Aplicar sugerencia' }}
              </button>
            } @else {
              <button
                type="button"
                class="pendientes__boton"
                (click)="irAPaso.emit(caso.stepIndex)"
              >
                <app-icono-accion de="Ir al paso" />
                Ir al paso
              </button>
            }
            @if (caso.bajoRevision) {
              <span class="pendientes__marca">En revisión</span>
            } @else if (caso.origen === 'coherencia') {
              <button
                type="button"
                class="pendientes__enlace pendientes__dejar"
                (click)="dejarEnRevision.emit(caso)"
              >
                <app-icono-accion de="Dejar en revisión" />
                Dejar en revisión
              </button>
            }
          </div>
        </section>
      }

      @for (paso of vm().pasos; track paso.stepIndex) {
        <section class="pendientes__bloque">
          <h3>{{ paso.label }}</h3>
          <ul>
            @for (dato of paso.datos; track dato.id) {
              <li>
                <button type="button" class="pendientes__dato" (click)="irADato.emit(dato)">
                  {{ dato.detail }}
                </button>
              </li>
            }
          </ul>
        </section>
      }

      @if (vm().pasos[0]; as primero) {
        <button
          pie
          type="button"
          class="pendientes__boton pendientes__boton--principal"
          (click)="irAPaso.emit(primero.stepIndex)"
        >
          <app-icono-accion de="Ir a" />
          Ir a {{ nombrePaso(primero.label) }}
        </button>
      }
    </app-panel-lateral>
  `,
  styleUrl: './alta-pendientes.component.css',
})
export class AltaPendientesComponent {
  readonly vm = input.required<VmPendientesAlta>();

  readonly cerrar = output<void>();
  readonly irADato = output<ItemCampoModalAccionAvanzada>();
  readonly irAPaso = output<number>();
  readonly aplicarRevision = output<RevisionNormativaBitacoraAlta>();
  readonly dejarEnRevision = output<RevisionNormativaBitacoraAlta>();

  readonly subtitulo = computed(() => {
    const { pasos, revisiones } = this.vm();
    const partes = [
      pasos.length && `${pasos.length} ${pasos.length === 1 ? 'paso' : 'pasos'} por completar`,
      revisiones.length &&
        `${revisiones.length} ${revisiones.length === 1 ? 'revisión legal' : 'revisiones legales'}`,
    ].filter(Boolean);
    return partes.length ? partes.join(' y ') : 'No queda nada por completar';
  });

  /** En medio de una frase va en minúscula, salvo las siglas. */
  nombrePaso(texto: string): string {
    if (texto === texto.toUpperCase()) return texto;
    return texto.charAt(0).toLowerCase() + texto.slice(1);
  }
}
