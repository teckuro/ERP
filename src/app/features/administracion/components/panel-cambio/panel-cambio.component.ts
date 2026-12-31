import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { CambioVista, DatoVista } from '../../models/administracion-vista.model';
import { MatrizCambiosComponent } from '../matriz-cambios/matriz-cambios.component';

/** Detalle de un registro del historial. Solo se consulta. */
@Component({
  selector: 'app-panel-cambio',
  imports: [AvisoInfoComponent, MatrizCambiosComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  template: `
    <app-panel-lateral
      [titulo]="cambio().titulo"
      [subtitulo]="cambio().sobre"
      [amplio]="!!cambio().clausulas"
      (cerrar)="cerrar.emit()"
    >
      @if (cambio().estado === 'fallido') {
        <p class="con-info">
          No se completó
          <app-aviso-info
            [avisos]="['El usuario o el perfil quedó como estaba.']"
            tono="info"
            etiqueta="Qué pasó con el cambio"
          />
        </p>
      } @else if (cambio().estado === 'incierto') {
        <p class="con-info">
          Se interrumpió sin confirmar
          <app-aviso-info
            [avisos]="[
              'Se interrumpió antes de confirmar el resultado. Revise cómo quedó el usuario.',
            ]"
            etiqueta="Qué revisar del cambio"
          />
        </p>
      }
      <section class="bloque">
        <dl>
          @for (dato of datos(); track dato.nombre) {
            <div class="par">
              <dt>{{ dato.nombre }}</dt>
              <dd>{{ dato.valor }}</dd>
            </div>
          }
        </dl>
      </section>
      @if (cambio().clausulas; as filas) {
        <app-matriz-cambios class="bloque" [filas]="filas" />
      }
      <p class="texto bloque">Los registros del historial no se pueden cambiar ni borrar.</p>
    </app-panel-lateral>
  `,
})
export class PanelCambioComponent {
  readonly cambio = input.required<CambioVista>();
  readonly cerrar = output<void>();

  readonly datos = computed((): DatoVista[] => [
    { nombre: 'Cuándo', valor: this.cambio().fechaTexto },
    { nombre: 'Quién', valor: this.cambio().quien },
    // El resumen de las cláusulas sobra: la matriz va debajo.
    ...this.cambio().datos.filter(
      ({ nombre }) => !this.cambio().clausulas || nombre !== 'Cláusulas',
    ),
  ]);
}
