import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { DeclaracionesContainer } from '../features/declaraciones/containers/declaraciones-container/declaraciones-container';
import type { TipoDeclaracion } from '../features/declaraciones/models/declaracion-vista.model';

export function pestanaDeclaracionesDesdeQuery(valor: unknown): TipoDeclaracion {
  return valor === 'previred' ? 'previred' : 'lre';
}

/** La pestaña vive en `?pestana=` (N-1) y el resto de los parámetros se conserva. */
@Component({
  selector: 'app-declaraciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DeclaracionesContainer],
  template: `<app-declaraciones-container [tipo]="pestana()" (tipoCambia)="seleccionar($event)" />`,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class DeclaracionesPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly pestanaQuery = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('pestana'))),
    { initialValue: this.route.snapshot.queryParamMap.get('pestana') },
  );
  readonly pestana = computed(() => pestanaDeclaracionesDesdeQuery(this.pestanaQuery()));

  seleccionar(pestana: TipoDeclaracion): void {
    if (pestana === this.pestana()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { pestana },
      queryParamsHandling: 'merge',
    });
  }
}
