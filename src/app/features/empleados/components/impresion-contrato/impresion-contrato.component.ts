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

import type { HojaContrato } from '../../models/contrato-documento.model';
import { HojaContratoComponent } from '../hoja-contrato/hoja-contrato.component';

const CLASE_IMPRIMIENDO = 'imprimiendo-contrato';

/**
 * No se ve en pantalla: al crearse abre la ventana de impresión del navegador, igual que la del
 * finiquito y la del certificado.
 */
@Component({
  selector: 'app-impresion-contrato',
  imports: [HojaContratoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Hay que ocultar el resto de la página al imprimir.
  encapsulation: ViewEncapsulation.None,
  styleUrl: './impresion-contrato.component.css',
  template: `<app-hoja-contrato [hoja]="hoja()" />`,
})
export class ImpresionContratoComponent {
  readonly hoja = input.required<HojaContrato>();
  /** Nombre que propone el navegador al guardar el PDF: sin datos de personas. */
  readonly archivo = input('contrato');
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
      documento.title = this.archivo();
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
