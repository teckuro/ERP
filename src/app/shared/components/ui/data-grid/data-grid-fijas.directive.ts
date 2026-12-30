import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/**
 * Mide las columnas fijas a la derecha y deja en la tabla la distancia de cada una al borde:
 * `--data-grid-fija-1` (la última destacada, junto a Acciones) y `--data-grid-fija-2`. El ancho
 * real depende del contenido, así que no se puede escribir a mano en el CSS.
 */
@Directive({ selector: 'table[appDataGridFijas]' })
export class DataGridFijasDirective {
  private readonly tabla = inject<ElementRef<HTMLTableElement>>(ElementRef).nativeElement;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const tamano = new ResizeObserver(() => this.medir());
      const observar = () => {
        tamano.disconnect();
        this.tabla.querySelectorAll('thead th').forEach((th) => tamano.observe(th));
      };
      // Al mostrar u ocultar columnas cambian los títulos que hay que medir.
      const titulos = new MutationObserver(observar);
      titulos.observe(this.tabla.tHead!, { childList: true, subtree: true });
      observar();
      destroyRef.onDestroy(() => {
        tamano.disconnect();
        titulos.disconnect();
      });
    });
  }

  private medir(): void {
    const ancho = (clase: string) =>
      this.tabla.querySelector<HTMLElement>(`thead .${clase}`)?.getBoundingClientRect().width ?? 0;
    const acciones = ancho('data-grid-actions-cell');
    this.tabla.style.setProperty('--data-grid-fija-1', `${acciones}px`);
    this.tabla.style.setProperty(
      '--data-grid-fija-2',
      `${acciones + ancho('data-grid-fija--1')}px`,
    );
  }
}
