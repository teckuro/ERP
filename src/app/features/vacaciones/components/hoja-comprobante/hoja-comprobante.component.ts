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

import type { ComprobanteVacaciones } from '../../presenters/vacaciones-vista.presenter';

const CLASE_IMPRIMIENDO = 'imprimiendo-comprobante';

/**
 * Hoja del comprobante. No se ve en pantalla: al crearse abre la ventana de impresión del
 * navegador, que también permite guardar un PDF (igual que las hojas de liquidaciones).
 */
@Component({
  selector: 'app-hoja-comprobante',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Hay que ocultar el resto de la página al imprimir.
  encapsulation: ViewEncapsulation.None,
  styleUrl: './hoja-comprobante.component.css',
  template: `
    @let datos = comprobante();
    <h1>Comprobante de feriado</h1>
    <p class="hoja-comprobante__empresa">
      {{ datos.empresa }}{{ datos.rutEmpresa ? ', RUT ' + datos.rutEmpresa : '' }}
    </p>
    <p>{{ datos.texto }}</p>
    <p>Saldo que conserva: {{ datos.saldo }}.</p>
    <div class="hoja-comprobante__firmas">
      <p>Firma del trabajador<br />{{ datos.trabajador }}</p>
      <p>Firma del empleador<br />{{ datos.firmaEmpleador }}</p>
    </div>
  `,
})
export class HojaComprobanteComponent {
  readonly comprobante = input.required<ComprobanteVacaciones>();
  readonly terminado = output<void>();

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
      documento.title = 'comprobante-de-feriado';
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
