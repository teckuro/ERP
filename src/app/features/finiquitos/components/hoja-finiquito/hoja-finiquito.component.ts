import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';

import { formatearClp } from '../../../../shared/dominio/moneda';
import type { Documento } from '../../presenters/finiquitos-vista.presenter';

const CLASE_IMPRIMIENDO = 'imprimiendo-finiquito';

/**
 * Hoja del finiquito. No se ve en pantalla: al crearse abre la ventana de impresión del
 * navegador, igual que el comprobante de Vacaciones.
 */
@Component({
  selector: 'app-hoja-finiquito',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Hay que ocultar el resto de la página al imprimir.
  encapsulation: ViewEncapsulation.None,
  styleUrl: './hoja-finiquito.component.css',
  template: `
    @let datos = documento();
    <h1>{{ datos.titulo }}</h1>
    <p>{{ datos.parrafo }}</p>
    <table>
      <tbody>
        @for (linea of datos.haberes; track linea.clave) {
          <tr>
            <th>
              {{ linea.titulo }}<br /><small>{{ linea.detalle }}</small>
            </th>
            <td>{{ clp(linea.monto) }}</td>
          </tr>
        }
        @for (linea of datos.descuentos; track linea.clave) {
          <tr>
            <th>
              {{ linea.titulo }}<br /><small>{{ linea.detalle }}</small>
            </th>
            <td>−{{ clp(linea.monto) }}</td>
          </tr>
        }
        <tr class="hoja-finiquito__total">
          <th>Total</th>
          <td>{{ datos.total }}</td>
        </tr>
      </tbody>
    </table>
    <p>Son {{ datos.totalPalabras }}.</p>
    @if (datos.cotizaciones) {
      <p>{{ datos.cotizaciones }}</p>
    }
    @if (!datos.fallecimiento) {
      <p>Reserva de derechos:</p>
      @if (datos.reserva) {
        <p>{{ datos.reserva }}</p>
      } @else {
        <p class="hoja-finiquito__espacio"></p>
      }
    }
    <div class="hoja-finiquito__firmas">
      @if (datos.fallecimiento) {
        <p>Recibí conforme<br />{{ datos.recibe }}<br />RUT ____________</p>
      } @else {
        <p>Firma del trabajador<br />{{ datos.trabajador }}<br />RUT {{ datos.rut }}</p>
      }
      <p>
        Firma del empleador<br />
        @if (datos.firmaEmpresa) {
          {{ datos.firmaEmpresa }}<br />
        }
        {{ datos.empresa }}
      </p>
    </div>
  `,
})
export class HojaFiniquitoComponent {
  readonly documento = input.required<Documento>();
  readonly terminado = output<void>();
  readonly clp = formatearClp;

  constructor() {
    const documento = inject(DOCUMENT);
    const anfitrion = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const ventana = documento.defaultView;
    const tituloOriginal = documento.title;
    const alTerminar = () => this.terminado.emit();

    afterNextRender(() => {
      // Hijo directo de `body`: así la impresión puede ocultar todo lo demás.
      documento.body.appendChild(anfitrion);
      if (!ventana) return;
      documento.body.classList.add(CLASE_IMPRIMIENDO);
      // Nombre que propone el navegador al guardar el PDF: sin datos de personas.
      documento.title = 'finiquito';
      ventana.addEventListener('afterprint', alTerminar, { once: true });
      ventana.print();
    });

    inject(DestroyRef).onDestroy(() => {
      ventana?.removeEventListener('afterprint', alTerminar);
      documento.body.classList.remove(CLASE_IMPRIMIENDO);
      documento.title = tituloOriginal;
      anfitrion.remove();
    });
  }
}
