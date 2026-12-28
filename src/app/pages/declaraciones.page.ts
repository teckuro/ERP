import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { DeclaracionesContainer } from '../features/declaraciones/containers/declaraciones-container/declaraciones-container';
import type { PestanaDeclaraciones } from '../features/declaraciones/models/declaracion-vista.model';
import { Dj1887Container } from '../features/dj1887/containers/dj1887-container/dj1887-container';

export function pestanaDeclaracionesDesdeQuery(valor: unknown): PestanaDeclaraciones {
  return valor === 'previred' || valor === 'dj1887' ? valor : 'lre';
}

/** La pestaña vive en `?pestana=` (N-1) y el resto de los parámetros se conserva. */
@Component({
  selector: 'app-declaraciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DeclaracionesContainer, Dj1887Container],
  template: `
    @let actual = pestana();
    @if (actual === 'dj1887') {
      <app-dj1887-container (pestanaCambia)="seleccionar($event)" />
    } @else {
      <app-declaraciones-container [tipo]="actual" (tipoCambia)="seleccionar($event)" />
    }
  `,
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

  seleccionar(pestana: PestanaDeclaraciones): void {
    if (pestana === this.pestana()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { pestana },
      queryParamsHandling: 'merge',
    });
  }
}
