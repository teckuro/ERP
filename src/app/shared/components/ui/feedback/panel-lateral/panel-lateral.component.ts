import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  InjectionToken,
  OnDestroy,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { ArrowLeftIcon, LucideAngularModule, XIcon } from 'lucide-angular';

import { CambiosSinGuardarService } from '../../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { retenerFoco } from '../trampa-foco.util';

let siguienteId = 0;

/** Lo provee una ventana: los paneles que se abren dentro van al centro y no a la derecha. */
export const PANEL_CENTRADO = new InjectionToken<boolean>('PANEL_CENTRADO');

/**
 * Panel que entra por la derecha sobre la pantalla: detalle o tarea corta sin perder el lugar.
 * El contenido va suelto; las pestañas llevan el atributo `pestanas` y los
 * botones, `pie`.
 */
@Component({
  selector: 'app-panel-lateral',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'alPulsarEscape($event)' },
  template: `
    <div class="panel-lateral__fondo" (click)="pedirCerrar()"></div>
    <section
      #panel
      class="panel-lateral"
      [class.panel-lateral--amplio]="amplio()"
      [class.panel-lateral--centrado]="centrado"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      [attr.aria-labelledby]="idTitulo"
    >
      <header class="panel-lateral__cabecera">
        @if (conVolver()) {
          <button
            type="button"
            class="panel-lateral__x panel-lateral__volver"
            aria-label="Volver"
            title="Volver"
            (click)="pedirVolver()"
          >
            <lucide-icon [img]="flecha" [size]="18" aria-hidden="true" />
          </button>
        }
        <div>
          <h2 [id]="idTitulo">{{ titulo() }}</h2>
          @if (subtitulo()) {
            <p>{{ subtitulo() }}</p>
          }
        </div>
        <button
          type="button"
          class="panel-lateral__x"
          aria-label="Cerrar"
          title="Cerrar"
          (click)="pedirCerrar()"
        >
          <lucide-icon [img]="equis" [size]="18" aria-hidden="true" />
        </button>
      </header>
      <div class="panel-lateral__pestanas"><ng-content select="[pestanas]" /></div>
      <div class="panel-lateral__cuerpo"><ng-content /></div>
      <footer class="panel-lateral__pie"><ng-content select="[pie]" /></footer>
    </section>
  `,
  styleUrl: './panel-lateral.component.css',
})
export class PanelLateralComponent implements AfterViewInit, OnDestroy {
  readonly titulo = input.required<string>();
  readonly subtitulo = input('');
  /** Más ancho, para formularios con muchos campos. */
  readonly amplio = input(false);
  /** Flecha a la izquierda del título, cuando el panel se abrió desde otro panel. */
  readonly conVolver = input(false);
  /** Hay algo escrito sin guardar: cerrar, volver o salir de la pantalla pregunta antes. */
  readonly conCambios = input(false);
  /** Guardando: no se puede cerrar ni volver. */
  readonly ocupado = input(false);
  readonly cerrar = output<void>();
  readonly volver = output<void>();

  readonly centrado = inject(PANEL_CENTRADO, { optional: true }) ?? false;
  readonly equis = XIcon;
  readonly flecha = ArrowLeftIcon;
  readonly idTitulo = `erp-panel-lateral-${siguienteId++}`;

  private readonly cambios = inject(CambiosSinGuardarService);
  private readonly documento = inject(DOCUMENT);
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private origen: HTMLElement | null = null;
  private soltarFoco?: () => void;

  constructor() {
    this.cambios.registrar(() => this.conCambios());
  }

  /** También para el «Cancelar» del pie: `#panel` y `panel.pedirCerrar()`. */
  pedirCerrar(): void {
    this.salir(() => this.cerrar.emit());
  }

  pedirVolver(): void {
    this.salir(() => this.volver.emit());
  }

  private salir(accion: () => void): void {
    if (!this.ocupado()) this.cambios.antesDePerder(this.conCambios(), accion);
  }

  ngAfterViewInit(): void {
    this.origen = this.documento.activeElement as HTMLElement | null;
    this.soltarFoco = retenerFoco(this.panel().nativeElement);
    this.panel().nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.soltarFoco?.();
    const activo = this.documento.activeElement;
    // Solo se devuelve el foco si nadie lo tomó (p. ej. el campo al que llevó el panel).
    if (!activo || activo === this.documento.body || this.panel().nativeElement.contains(activo)) {
      this.origen?.focus({ preventScroll: true });
    }
  }

  alPulsarEscape(evento: Event): void {
    // Con una ventana de confirmación encima, Escape es para esa ventana.
    const encima = this.documento.activeElement?.closest('[aria-modal="true"]');
    if (evento.defaultPrevented || (encima && encima !== this.panel().nativeElement)) return;
    evento.preventDefault();
    this.pedirCerrar();
  }
}
