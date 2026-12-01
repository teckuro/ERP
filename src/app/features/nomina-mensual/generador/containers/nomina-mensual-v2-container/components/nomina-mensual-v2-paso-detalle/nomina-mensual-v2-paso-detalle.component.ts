/**
 * Panel lateral para revisar el detalle de un trabajador sin perder el listado.
 *
 * No es modal: la grilla sigue disponible y se puede elegir otro trabajador con
 * el panel abierto. Recibe el foco al abrirse y lo devuelve al cerrarse.
 */

import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-nomina-paso-detalle',
  standalone: true,
  templateUrl: './nomina-mensual-v2-paso-detalle.component.html',
  styleUrl: './nomina-mensual-v2-paso-detalle.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoDetalleComponent {
  readonly titulo = input.required<string>();
  readonly subtitulo = input('');
  readonly cerrar = output<void>();

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  constructor() {
    const origen = inject(DOCUMENT).activeElement as HTMLElement | null;
    afterNextRender(() => this.panel().nativeElement.focus());
    inject(DestroyRef).onDestroy(() => queueMicrotask(() => origen?.focus()));
  }
}
