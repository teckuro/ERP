import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { computePosition, flip, offset, shift } from '@floating-ui/dom';
import { LucideAngularModule } from 'lucide-angular';
import { Info } from 'lucide-angular/src/icons';

/**
 * Ícono de información que, al apretarlo, dice qué conviene revisar.
 * Lo que impide seguir no va aquí: se muestra siempre a la vista.
 */
@Component({
  selector: 'app-aviso-info',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './aviso-info.component.html',
  styleUrl: './aviso-info.component.css',
})
export class AvisoInfoComponent {
  private static siguiente = 0;

  readonly avisos = input.required<readonly string[]>();
  /** Nombre del botón para quien no ve el ícono. */
  readonly etiqueta = input('Ver qué revisar');
  /** `aviso`: hay algo que revisar. `info`: solo explica un dato. */
  readonly tono = input<'aviso' | 'info'>('aviso');

  readonly icono = Info;
  readonly id = `aviso-info-${AvisoInfoComponent.siguiente++}`;
  readonly nombre = computed(() => {
    const cantidad = this.avisos().length;
    return cantidad > 1 ? `${this.etiqueta()} (${cantidad})` : this.etiqueta();
  });
  /** Hasta calcular su lugar no se ve, para que no salte. */
  readonly ubicado = signal(false);

  private readonly boton = viewChild<ElementRef<HTMLButtonElement>>('boton');
  private readonly globo = viewChild<ElementRef<HTMLElement>>('globo');

  /** Solo cierra el globo: sin esto, Escape también cerraría el panel de abajo. */
  private readonly alPulsarTecla = (evento: KeyboardEvent): void => {
    if (evento.key !== 'Escape') return;
    evento.preventDefault();
    evento.stopPropagation();
    this.globo()?.nativeElement.hidePopover();
  };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.dejarDeEscuchar());
  }

  async alCambiar(evento: Event): Promise<void> {
    this.dejarDeEscuchar();
    this.ubicado.set(false);
    if ((evento as ToggleEvent).newState !== 'open') return;
    document.addEventListener('keydown', this.alPulsarTecla, true);
    // El globo no sigue a la página: si algo se desplaza, se cierra.
    document.addEventListener('scroll', this.alDesplazar, true);
    const boton = this.boton()?.nativeElement;
    const globo = this.globo()?.nativeElement;
    if (!boton || !globo) return;
    const { x, y } = await computePosition(boton, globo, {
      placement: 'bottom',
      strategy: 'fixed',
      middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 12 })],
    });
    globo.style.left = `${Math.round(x)}px`;
    globo.style.top = `${Math.round(y)}px`;
    this.ubicado.set(true);
  }

  private readonly alDesplazar = (evento: Event): void => {
    const globo = this.globo()?.nativeElement;
    if (globo && !globo.contains(evento.target as Node)) globo.hidePopover();
  };

  private dejarDeEscuchar(): void {
    document.removeEventListener('keydown', this.alPulsarTecla, true);
    document.removeEventListener('scroll', this.alDesplazar, true);
  }
}
