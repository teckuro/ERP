import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterOutlet } from '@angular/router';
import { LucideAngularModule, XIcon } from 'lucide-angular';

import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { PANEL_CENTRADO } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { retenerFoco } from '../../../../shared/components/ui/feedback/trampa-foco.util';
import { saleDeEmpleados } from '../../rules/ventana-flujo.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Lo que cada ruta dice de su ventana, en `data`. */
export interface DatosVentanaFlujo {
  /** Para las pantallas que no publican su título. */
  titulo?: string;
  /** Pestaña de la ficha a la que se vuelve al cerrar. */
  pestana?: string;
}

/**
 * Ventana grande sobre el listado, para lo que se abre desde Empleados: el alta, el contrato y
 * las pantallas de otros módulos. Cada una conserva su dirección propia (N-3).
 */
@Component({
  selector: 'app-ventana-flujo-container',
  imports: [IconoAccionComponent, LucideAngularModule, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ventana-flujo-container.html',
  styleUrl: './ventana-flujo-container.css',
  // Lo que la pantalla publica (título, acción, cerrar) va en esta ventana y no en la cabecera.
  providers: [ShellPageContextService, { provide: PANEL_CENTRADO, useValue: true }],
  host: { '(document:keydown.escape)': 'alPulsarEscape($event)' },
})
export class VentanaFlujoContainer implements AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute).snapshot;
  private readonly documento = inject(DOCUMENT);
  private readonly contexto = inject(ShellPageContextService);
  private readonly ventana = viewChild.required<ElementRef<HTMLElement>>('ventana');
  private readonly datos = this.ruta.data as DatosVentanaFlujo;
  private origen: HTMLElement | null = null;
  private soltarFoco?: () => void;

  readonly equis = XIcon;
  readonly titulo = computed(
    () => this.datos.titulo ?? this.contexto.breadcrumbs().at(-1)?.label ?? '',
  );
  readonly nota = this.contexto.nota;
  readonly accion = this.contexto.primaryAction;
  readonly etiquetaCerrar = computed(() => this.contexto.cerrar()?.label ?? 'Cerrar');

  /** La ruta pregunta por los cambios sin guardar (`cambiosSinGuardarGuard`). */
  cerrar(): void {
    const propio = this.contexto.cerrar();
    if (propio) {
      propio.ejecutar();
      return;
    }
    const id = this.ruta.paramMap.get('id');
    const { pestana } = this.datos;
    void this.router.navigate(id ? ['/empleados', id] : ['/empleados'], {
      queryParams: pestana ? { pestana } : {},
    });
  }

  ejecutarAccion(): void {
    this.contexto.invokePrimaryAction();
  }

  ngAfterViewInit(): void {
    const ventana = this.ventana().nativeElement;
    this.origen = this.documento.activeElement as HTMLElement | null;
    this.soltarFoco = retenerFoco(ventana);
    ventana.focus({ preventScroll: true });
    // En captura: antes de que `routerLink` cambie de pantalla.
    ventana.addEventListener('click', this.abrirAparte, true);
  }

  ngOnDestroy(): void {
    this.soltarFoco?.();
    const activo = this.documento.activeElement;
    if (
      !activo ||
      activo === this.documento.body ||
      this.ventana().nativeElement.contains(activo)
    ) {
      this.origen?.focus({ preventScroll: true });
    }
  }

  alPulsarEscape(evento: Event): void {
    if (evento.defaultPrevented) return;
    const ventana = this.ventana().nativeElement;
    // Con un panel o una confirmación encima, Escape es para ellos.
    const encima = this.documento.activeElement?.closest('[aria-modal="true"]');
    if (ventana.querySelector('[aria-modal="true"]') || (encima && encima !== ventana)) return;
    evento.preventDefault();
    this.cerrar();
  }

  /** Un enlace a otro módulo se abre en otra pestaña: aquí no se sale de Empleados. */
  private readonly abrirAparte = (evento: MouseEvent): void => {
    const enlace = (evento.target as Element).closest('a');
    if (!enlace || !saleDeEmpleados(enlace, this.documento.location.origin)) return;
    evento.preventDefault();
    evento.stopPropagation();
    this.documento.defaultView?.open(enlace.href, '_blank', 'noopener');
  };
}
