import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { Check } from 'lucide-angular/src/icons';

import type { Cinta } from '../../presenters/cinta-vencimientos.presenter';
import { diasEntre } from '../../rules/vencimientos.rules';

/** Menos que esto al mover el mouse es un clic, no un arrastre. */
const PX_ARRASTRE = 4;
/** Un día más cerca del borde que esto no se ve entero con su hilo. */
const PX_BORDE = 28;

const sinMovimiento = (): boolean =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;

/**
 * El calendario como una cinta que se corre: con la barra, el dedo, el mouse o el teclado. De cada
 * día cuelga un punto por pendiente; con muchos, una barra con el número.
 */
@Component({
  selector: 'app-cinta-dias',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cinta-dias.component.html',
  styleUrl: './cinta-dias.component.css',
  host: {
    '[style.--dia.px]': 'ancho()',
    '[style.--colgante.px]': 'cinta().alto',
    '[style.--margen.px]': 'margen()',
  },
})
export class CintaDiasComponent {
  readonly cinta = input.required<Cinta>();
  readonly hoy = input.required<string>();
  /** Ancho entero de un día, para que cada línea caiga en un píxel exacto. */
  readonly ancho = input.required<number>();
  readonly margen = input.required<number>();
  /** Lo que se ve de la cinta. */
  readonly visible = input.required<number>();
  readonly elegido = input<string | null>(null);
  /** El primero de «Después»: su hilo también baja. */
  readonly siguiente = input<string | null>(null);
  /** Día que queda al comienzo cuando se abre. */
  readonly inicio = input.required<string>();
  readonly elegir = output<string>();
  /** AvPág y RePág pasan de mes. */
  readonly paso = output<1 | -1>();

  readonly visto = Check;
  private readonly caja = viewChild.required<ElementRef<HTMLElement>>('caja');
  readonly izquierda = signal(0);
  readonly arrastrando = signal(false);
  private arrastre: { x: number; desde: number; movio: boolean } | null = null;
  /** El clic que termina un arrastre no elige el día. */
  private ignorarClic = false;
  private ubicada: { primera: string; ancho: number } | null = null;

  readonly largo = computed(() => this.margen() * 2 + this.cinta().dias.length * this.ancho());
  /** Índice del primer día a la vista. */
  private readonly indice = computed(() =>
    Math.min(this.cinta().dias.length - 1, Math.round(this.izquierda() / this.ancho())),
  );
  readonly primera = computed(() => this.cinta().dias[this.indice()].fecha);
  private readonly ultimoIndice = computed(() =>
    Math.max(0, Math.floor((this.largo() - this.visible()) / this.ancho())),
  );
  /** Lo más lejos que se puede correr. */
  readonly ultimaPrimera = computed(
    () => this.cinta().dias[Math.min(this.ultimoIndice(), this.cinta().dias.length - 1)].fecha,
  );
  readonly alComienzo = computed(() => this.indice() <= 0);
  readonly alFinal = computed(() => this.indice() >= this.ultimoIndice());
  /** Con Tab se llega a un solo día; entre ellos se pasa con las flechas. */
  readonly conFoco = computed(() => {
    const conAlgo = this.cinta().dias.filter(({ collar }) => collar);
    const elegido = this.elegido();
    return (
      conAlgo.find(({ fecha }) => fecha === elegido) ??
      conAlgo.find(({ antes }) => !antes) ??
      conAlgo[0]
    )?.fecha;
  });

  constructor() {
    // Al abrir parte en `inicio`; si cambian los días o su ancho, se queda en la misma fecha.
    afterRenderEffect(() => {
      const primera = this.cinta().dias[0].fecha;
      const ancho = this.ancho();
      untracked(() => {
        const antes = this.ubicada;
        if (antes?.primera === primera && antes.ancho === ancho) return;
        const fecha = antes
          ? Math.round(this.izquierda() / antes.ancho) + diasEntre(primera, antes.primera)
          : diasEntre(primera, this.inicio());
        this.ubicada = { primera, ancho };
        const caja = this.caja().nativeElement;
        caja.scrollLeft = Math.max(0, fecha) * ancho;
        this.izquierda.set(caja.scrollLeft);
      });
    });
  }

  /** Centro del día respecto del borde izquierdo de lo que se ve. */
  xDe(fecha: string): number {
    const dias = diasEntre(this.cinta().dias[0].fecha, fecha);
    return this.margen() + dias * this.ancho() - this.izquierda() + Math.round(this.ancho() / 2);
  }

  irA(fecha: string): void {
    const izquierda = Math.max(0, diasEntre(this.cinta().dias[0].fecha, fecha)) * this.ancho();
    const behavior = sinMovimiento() ? 'instant' : 'smooth';
    this.caja().nativeElement.scrollTo?.({ left: izquierda, behavior });
  }

  aLaVista(fecha: string): void {
    const x = this.xDe(fecha);
    if (x >= PX_BORDE && x <= this.visible() - PX_BORDE) return;
    const indice = diasEntre(this.cinta().dias[0].fecha, fecha) - 3;
    this.irA(this.cinta().dias[Math.max(0, indice)].fecha);
  }

  alCorrer(): void {
    this.izquierda.set(this.caja().nativeElement.scrollLeft);
  }

  alElegir(fecha: string): void {
    if (this.ignorarClic) return;
    this.elegir.emit(fecha);
  }

  tomar(evento: PointerEvent): void {
    this.ignorarClic = false;
    // Con el dedo la cinta ya se corre sola.
    if (evento.pointerType !== 'mouse' || evento.button !== 0) return;
    this.arrastre = {
      x: evento.clientX,
      desde: this.caja().nativeElement.scrollLeft,
      movio: false,
    };
  }

  arrastrar(evento: PointerEvent): void {
    const { arrastre } = this;
    if (!arrastre) return;
    // El botón se soltó fuera de la ventana.
    if (!evento.buttons) {
      this.soltar();
      return;
    }
    const corrido = evento.clientX - arrastre.x;
    if (!arrastre.movio && Math.abs(corrido) > PX_ARRASTRE) {
      arrastre.movio = true;
      this.arrastrando.set(true);
    }
    if (arrastre.movio) this.caja().nativeElement.scrollLeft = arrastre.desde - corrido;
  }

  soltar(): void {
    if (this.arrastre?.movio) {
      this.ignorarClic = true;
      setTimeout(() => (this.ignorarClic = false));
    }
    this.arrastre = null;
    this.arrastrando.set(false);
  }

  alPulsar(evento: KeyboardEvent, fecha: string): void {
    const conAlgo = this.cinta().dias.filter(({ collar }) => collar);
    const indice = conAlgo.findIndex((dia) => dia.fecha === fecha);
    if (evento.key === 'PageDown' || evento.key === 'PageUp') {
      evento.preventDefault();
      this.paso.emit(evento.key === 'PageDown' ? 1 : -1);
      return;
    }
    const destino = {
      ArrowLeft: conAlgo[indice - 1],
      ArrowRight: conAlgo[indice + 1],
      Home: conAlgo.find(({ antes }) => !antes),
      End: conAlgo[conAlgo.length - 1],
    }[evento.key];
    if (!destino) return;
    evento.preventDefault();
    this.caja()
      .nativeElement.querySelector<HTMLElement>(`[data-dia="${destino.fecha}"]`)
      ?.focus({ preventScroll: true });
    this.aLaVista(destino.fecha);
  }
}
