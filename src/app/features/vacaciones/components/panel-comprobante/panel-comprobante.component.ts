import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { ComprobanteVacaciones } from '../../presenters/vacaciones-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Comprobante de feriado, para firmarlo e imprimirlo. */
@Component({
  selector: 'app-panel-comprobante',
  imports: [IconoAccionComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-vacaciones.css',
  ],
  template: `
    <app-panel-lateral
      titulo="Comprobante de feriado"
      [subtitulo]="nombre()"
      [conVolver]="true"
      (volver)="!guardando() && volver.emit()"
      (cerrar)="!guardando() && cerrar.emit()"
    >
      @if (mensajeError()) {
        <p class="nota nota--error" role="alert">{{ mensajeError() }}</p>
      }
      @if (comprobante(); as hoja) {
        <section class="bloque">
          <h3>{{ hoja.empresa }}</h3>
          <p class="texto">{{ hoja.texto }}</p>
        </section>
        <dl class="bloque">
          <div class="par">
            <dt>Saldo que conserva</dt>
            <dd>{{ hoja.saldo }}</dd>
          </div>
          <div class="par">
            <dt>Firma del trabajador</dt>
            <dd>{{ hoja.firmadoEl ? 'Firmado el ' + hoja.firmadoEl : 'Pendiente' }}</dd>
          </div>
          <div class="par">
            <dt>Firma del empleador</dt>
            <dd>{{ hoja.firmaEmpleador }}</dd>
          </div>
        </dl>
      } @else if (!mensajeError()) {
        <p class="texto" role="status">Preparando el comprobante…</p>
      }
      @if (comprobante(); as hoja) {
        <div pie class="pie">
          @if (puedeEditar() && !hoja.firmadoEl) {
            <button
              type="button"
              class="boton boton--principal"
              data-testid="registrar-firma"
              [disabled]="guardando()"
              (click)="firmar.emit()"
            >
              <app-icono-accion de="Registrar firma" />
              Registrar firma
            </button>
          }
          <button type="button" class="boton" data-testid="imprimir" (click)="imprimir.emit()">
            <app-icono-accion de="Imprimir o PDF" />
            Imprimir o PDF
          </button>
        </div>
      }
    </app-panel-lateral>
  `,
})
export class PanelComprobanteComponent {
  readonly nombre = input.required<string>();
  readonly comprobante = input<ComprobanteVacaciones | null>(null);
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly firmar = output<void>();
  readonly imprimir = output<void>();
  readonly volver = output<void>();
  readonly cerrar = output<void>();
}
