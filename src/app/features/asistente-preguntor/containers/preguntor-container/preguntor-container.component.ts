import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import {
  AsistentePreguntorError,
  AsistentePreguntorService,
} from '../../../../core/services/asistente-preguntor.service';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import {
  type EstadoAsistente,
  parrafosDeRespuesta,
  tituloRespuesta,
} from '../../rules/asistente.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

const ALTO_RENGLON = 32;
const RENGLONES_VACIA = 5;
const RENGLONES_TOPE = 6;
const DURACION_VIAJE_MS = 220;

@Component({
  selector: 'app-preguntor-container',
  imports: [IconoAccionComponent],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './preguntor-container.component.html',
  styleUrl: './preguntor-container.component.css',
  host: { '(window:resize)': 'ajustarCampo()' },
})
export class PreguntorContainerComponent {
  private readonly asistente = inject(AsistentePreguntorService);
  private readonly injector = inject(Injector);

  private readonly pantalla = viewChild.required<ElementRef<HTMLElement>>('pantalla');
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');
  private readonly acciones = viewChild.required<ElementRef<HTMLElement>>('acciones');
  private readonly hoja = viewChild.required<ElementRef<HTMLElement>>('hoja');

  readonly pregunta = signal('');
  readonly estado = signal<EstadoAsistente>('vacia');
  readonly respuesta = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly segundos = signal(0);
  private readonly consultada = signal('');

  readonly cargando = computed(() => this.estado() === 'consultando');
  readonly hayTexto = computed(() => this.pregunta().trim().length > 0);
  readonly preguntaCambio = computed(() => this.pregunta().trim() !== this.consultada());
  readonly titulo = computed(() => tituloRespuesta(this.estado(), this.preguntaCambio()));
  readonly parrafos = computed(() => parrafosDeRespuesta(this.respuesta() ?? ''));
  readonly anuncio = computed(() => {
    const estado = this.estado();
    if (estado === 'vacia') return '';
    const titulo = tituloRespuesta(estado, false);
    return estado === 'error' ? `${titulo}. ${this.error()}` : titulo;
  });

  readonly lineasEspera = [100, 96, 98, 62, 97, 100, 94, 41];

  /** Cambia al consultar y al limpiar: una respuesta de un turno viejo se descarta. */
  private turno = 0;
  private reloj: ReturnType<typeof setInterval> | undefined;

  constructor() {
    const destroyRef = inject(DestroyRef);
    bindShellPageContext(destroyRef, () => ({ breadcrumbs: [{ label: 'Asistente' }] }));
    destroyRef.onDestroy(() => {
      this.turno++;
      clearInterval(this.reloj);
    });
    afterNextRender(() => {
      this.ajustarCampo();
      void document.fonts?.ready.then(() => this.ajustarCampo());
    });
  }

  escribir(texto: string): void {
    this.pregunta.set(texto);
    this.ajustarCampo();
  }

  async enviar(): Promise<void> {
    if (this.cargando() || !this.hayTexto()) return;

    const pregunta = this.pregunta().trim();
    const turno = ++this.turno;
    this.consultada.set(pregunta);
    this.respuesta.set(null);
    this.error.set(null);
    this.cambiarEstado('consultando');
    this.contarSegundos();

    try {
      const texto = await this.asistente.consultar(pregunta);
      if (turno !== this.turno) return;
      this.respuesta.set(texto);
      this.cambiarEstado('respuesta');
    } catch (err: unknown) {
      if (turno !== this.turno) return;
      this.error.set(
        err instanceof AsistentePreguntorError
          ? err.message
          : 'No se pudo completar la consulta. Intente de nuevo.',
      );
      this.cambiarEstado('error');
    } finally {
      if (turno === this.turno) clearInterval(this.reloj);
    }
  }

  limpiar(): void {
    this.turno++;
    clearInterval(this.reloj);
    this.pregunta.set('');
    this.consultada.set('');
    this.respuesta.set(null);
    this.error.set(null);
    this.cambiarEstado('vacia');
    this.campo().nativeElement.focus({ preventScroll: true });
  }

  /** Vacía muestra cinco renglones; con respuesta, los que use la pregunta. Tope: seis. */
  ajustarCampo(): void {
    const campo = this.campo().nativeElement;
    campo.classList.remove('asistente__campo--lleno');
    let aire = parseFloat(getComputedStyle(campo).paddingTop) || 0;
    campo.style.height = `${ALTO_RENGLON + aire}px`;
    const usados = Math.round((campo.scrollHeight - aire) / ALTO_RENGLON);
    const lleno = usados > RENGLONES_TOPE;
    if (lleno) {
      campo.classList.add('asistente__campo--lleno');
      aire = 0;
    }
    const minimo = this.estado() === 'vacia' ? RENGLONES_VACIA : 1;
    const filas = Math.min(RENGLONES_TOPE, Math.max(minimo, usados));
    campo.style.height = `${filas * ALTO_RENGLON + aire}px`;
  }

  private contarSegundos(): void {
    const inicio = Date.now();
    clearInterval(this.reloj);
    this.segundos.set(0);
    this.reloj = setInterval(
      () => this.segundos.set(Math.floor((Date.now() - inicio) / 1000)),
      1000,
    );
  }

  /** Los botones y la hoja viajan desde donde estaban hasta su lugar nuevo. */
  private cambiarEstado(estado: EstadoAsistente): void {
    const piezas = [this.acciones().nativeElement, this.hoja().nativeElement];
    const antes = piezas.map((pieza) => pieza.getBoundingClientRect().top);
    this.estado.set(estado);

    afterNextRender(
      () => {
        this.pantalla().nativeElement.scrollTop = 0;
        this.hoja().nativeElement.scrollTop = 0;
        for (const pieza of piezas) this.cancelarViaje(pieza);
        this.ajustarCampo();
        if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        piezas.forEach((pieza, i) => {
          const salto = antes[i] - pieza.getBoundingClientRect().top;
          if (Math.abs(salto) < 1) return;
          pieza.animate?.([{ transform: `translateY(${salto}px)` }, { transform: 'none' }], {
            duration: DURACION_VIAJE_MS,
            easing: 'ease-out',
            id: 'viaje',
          });
        });
      },
      { injector: this.injector },
    );
  }

  private cancelarViaje(pieza: HTMLElement): void {
    for (const animacion of pieza.getAnimations?.() ?? []) {
      if (animacion.id === 'viaje') animacion.cancel();
    }
  }
}
