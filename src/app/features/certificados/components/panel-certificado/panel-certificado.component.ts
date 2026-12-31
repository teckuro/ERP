import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { DocumentoCertificado } from '../../presenters/certificados-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** El certificado tal como quedó emitido. */
@Component({
  selector: 'app-panel-certificado',
  imports: [IconoAccionComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../../../finiquitos/components/panel-finiquitos.css',
  ],
  template: `
    @let datos = documento();
    <app-panel-lateral
      [titulo]="numero() ? 'Certificado N° ' + numero() : 'Certificado'"
      [subtitulo]="nombre()"
      (cerrar)="cerrar.emit()"
    >
      @if (mensajeError()) {
        <p class="nota nota--error" role="alert">{{ mensajeError() }}</p>
      } @else if (!datos) {
        <p class="texto" role="status">Cargando el certificado…</p>
      } @else {
        <section class="bloque">
          <h3>{{ datos.titulo }}</h3>
          <p class="texto">{{ datos.parrafo }}</p>
        </section>
        @if (datos.lineas.length) {
          <dl class="bloque">
            @for (linea of datos.lineas; track linea.titulo) {
              <div class="par">
                <dt>
                  {{ linea.titulo }}
                  @if (linea.detalle) {
                    <small>{{ linea.detalle }}</small>
                  }
                </dt>
                <dd class="sin-cortar">{{ linea.valor }}</dd>
              </div>
            }
            @if (datos.total; as total) {
              <div class="par par--total">
                <dt>{{ total.titulo }}</dt>
                <dd class="sin-cortar" data-testid="promedio">{{ total.valor }}</dd>
              </div>
            }
          </dl>
        }
        <p class="texto bloque">{{ datos.cierre }} {{ datos.lugar }}.</p>
      }

      <div pie class="pie">
        @if (datos) {
          <button
            type="button"
            class="boton boton--principal"
            data-testid="imprimir-certificado"
            (click)="imprimir.emit()"
          >
            <app-icono-accion de="Imprimir o PDF" />
            Imprimir o PDF
          </button>
        }
      </div>
    </app-panel-lateral>
  `,
})
export class PanelCertificadoComponent {
  readonly numero = input('');
  readonly nombre = input('');
  readonly documento = input<DocumentoCertificado | null>(null);
  readonly mensajeError = input('');
  readonly imprimir = output<void>();
  readonly cerrar = output<void>();
}
