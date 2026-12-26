import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { PeriodoActivoService } from '../core/services/periodo-activo.service';
import { ParametrosContainer } from '../features/parametros-generales/containers/parametros-container/parametros-container';
import type { PestanaParametros } from '../features/parametros-generales/models/parametros-vista.model';
import { NOMBRES_PESTANA } from '../features/parametros-generales/rules/parametros-completitud.rules';

export function pestanaParametrosDesdeQuery(valor: unknown): PestanaParametros {
  return typeof valor === 'string' && Object.hasOwn(NOMBRES_PESTANA, valor)
    ? (valor as PestanaParametros)
    : 'empresa';
}

/** La pestaña vive en `?pestana=` (N-1). `?periodo=` elige el mes al entrar desde otra pantalla. */
@Component({
  selector: 'app-parametros-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ParametrosContainer],
  template: `<app-parametros-container
    [pestana]="pestana()"
    (pestanaCambia)="seleccionar($event)"
  />`,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class ParametrosPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly periodoActivo = inject(PeriodoActivoService);

  private readonly parametrosRuta = toSignal(this.route.queryParamMap, { requireSync: true });
  readonly pestana = computed(() =>
    pestanaParametrosDesdeQuery(this.parametrosRuta().get('pestana')),
  );

  constructor() {
    const periodo = computed(() => this.parametrosRuta().get('periodo'));
    effect(() => {
      const pedido = periodo();
      if (pedido) untracked(() => this.periodoActivo.setPeriodoYm(pedido));
    });
  }

  seleccionar(pestana: PestanaParametros): void {
    if (pestana === this.pestana()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      // El mes ya quedó elegido: dejarlo en la URL lo volvería a imponer al recargar.
      queryParams: { pestana, periodo: null },
      queryParamsHandling: 'merge',
    });
  }
}
