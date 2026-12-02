import { AfterViewInit, Directive, ElementRef, HostListener, OnDestroy, inject, input, output } from '@angular/core';
import { retenerFoco } from '../../../../shared/components/ui/feedback/trampa-foco.util';

/**
 * Comportamiento de diálogo propio (A-6): recibe el foco al abrir, retiene Tab,
 * cierra con Escape y devuelve el foco a quien lo abrió.
 */
@Directive({
  selector: '[nmDialogo]',
  standalone: true,
  host: { tabindex: '-1' },
})
export class NmDialogoDirective implements AfterViewInit, OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private liberarFoco: (() => void) | null = null;
  private previo: HTMLElement | null = null;

  readonly nmDialogoCerrar = output<void>();
  /** Selector del primer control que recibe el foco; sin él, el foco queda en el diálogo. */
  readonly nmDialogoFoco = input('');

  ngAfterViewInit(): void {
    const host = this.el.nativeElement;
    const activo = host.ownerDocument.activeElement;
    this.previo = activo instanceof HTMLElement && !host.contains(activo) ? activo : null;
    this.liberarFoco = retenerFoco(host);
    host.focus({ preventScroll: true });
    const selector = this.nmDialogoFoco();
    if (selector) {
      setTimeout(() => host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));
    }
  }

  ngOnDestroy(): void {
    this.liberarFoco?.();
    if (this.previo?.isConnected) {
      this.previo.focus({ preventScroll: true });
    }
  }

  @HostListener('keydown.escape', ['$event'])
  alEscape(event: Event): void {
    if (event.defaultPrevented) {
      return;
    }
    event.preventDefault();
    this.nmDialogoCerrar.emit();
  }
}
