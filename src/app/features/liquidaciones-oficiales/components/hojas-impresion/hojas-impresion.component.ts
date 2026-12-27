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

import { LiquidacionDocumentoSheetComponent } from '../../../../shared/components/documento-liquidacion-sheet';
import type { HojaLiquidacion } from '../../services/impresion-liquidaciones.service';

const CLASE_IMPRIMIENDO = 'imprimiendo-liquidaciones';

/**
 * Hojas que se imprimen, una por página. No se ven en pantalla: al crearse abre la
 * ventana de impresión del navegador, que también permite guardar un PDF.
 */
@Component({
  selector: 'app-hojas-impresion',
  imports: [LiquidacionDocumentoSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // La hoja común ya usa estilos globales; aquí hace falta ocultar el resto de la página.
  encapsulation: ViewEncapsulation.None,
  styleUrl: './hojas-impresion.component.css',
  template: `
    @for (hoja of hojas(); track hoja.id) {
      <app-liquidacion-documento-sheet [vista]="hoja.vista" [borrador]="hoja.borrador" />
    }
  `,
})
export class HojasImpresionComponent {
  readonly hojas = input.required<readonly HojaLiquidacion[]>();
  /** Nombre que propone el navegador al guardar el PDF. Sin datos de personas. */
  readonly nombre = input.required<string>();
  readonly terminado = output<void>();

  constructor() {
    const documento = inject(DOCUMENT);
    const anfitrion = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const ventana = documento.defaultView;
    const tituloOriginal = documento.title;
    const alTerminar = () => this.terminado.emit();

    afterNextRender(async () => {
      // Hijo directo de `body`: así la impresión puede ocultar todo lo demás.
      documento.body.appendChild(anfitrion);
      await imagenesListas(anfitrion);
      if (!anfitrion.isConnected || !ventana) return;
      documento.body.classList.add(CLASE_IMPRIMIENDO);
      documento.title = this.nombre();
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

/** El logo tiene que estar cargado o la hoja sale sin él. */
function imagenesListas(raiz: HTMLElement): Promise<unknown> {
  return Promise.all(
    [...raiz.querySelectorAll('img')].map((imagen) => imagen.decode?.().catch(() => undefined)),
  );
}
