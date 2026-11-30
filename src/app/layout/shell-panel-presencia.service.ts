import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import { ShellPageContextService } from './shell-page-context.service';
import { resolverUsoPeriodo } from './shell-periodo-uso.config';

/**
 * Decide si la pantalla actual necesita el panel de contexto derecho.
 * Solo aparece (y solo ocupa ancho) donde se ocupa: pantallas que usan el
 * período de trabajo o que publican estado / acción principal. En el resto el
 * contenido mantiene su ancho completo, como antes del panel.
 */
@Injectable({ providedIn: 'root' })
export class ShellPanelPresenciaService {
  private readonly router = inject(Router);
  private readonly shellContext = inject(ShellPageContextService);

  private readonly urlActual = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly usoPeriodo = computed(() => resolverUsoPeriodo(this.urlActual()));

  /** El bloque de período se muestra solo donde la pantalla lo usa. */
  readonly muestraPeriodo = computed(() => this.usoPeriodo() !== 'no-aplica');

  readonly tieneAccionesDePantalla = computed(
    () => !!this.shellContext.statusChip() || !!this.shellContext.primaryAction(),
  );

  readonly tienePanel = computed(() => this.muestraPeriodo() || this.tieneAccionesDePantalla());
}
