import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { LreExportContainer } from '../features/lre/containers/lre-export-container/lre-export-container';
import { PreviredExportContainer } from '../features/previred/containers/previred-export-container/previred-export-container';

export type PestanaDeclaraciones = 'lre' | 'previred';

const PESTANAS: readonly { id: PestanaDeclaraciones; label: string }[] = [
  { id: 'lre', label: 'Libro de remuneraciones' },
  { id: 'previred', label: 'Previred' },
];

export function pestanaDeclaracionesDesdeQuery(valor: unknown): PestanaDeclaraciones {
  return valor === 'previred' ? 'previred' : 'lre';
}

/**
 * H4: el Libro de remuneraciones (LRE) y Previred son las dos declaraciones del
 * mes y comparten período y nómina: van en una sola pantalla con pestañas. La
 * pestaña vive en `?pestana=` (N-1) y el resto de los parámetros se conserva.
 */
@Component({
  selector: 'app-declaraciones-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LreExportContainer, PreviredExportContainer],
  template: `
    <nav class="declaraciones-pestanas" role="tablist" aria-label="Declaraciones del mes">
      @for (item of pestanas; track item.id) {
        <button
          type="button"
          role="tab"
          class="declaraciones-pestanas__tab"
          [class.is-active]="pestana() === item.id"
          [attr.aria-selected]="pestana() === item.id"
          [attr.data-testid]="'declaraciones-' + item.id"
          (click)="seleccionar(item.id)"
        >
          {{ item.label }}
        </button>
      }
    </nav>
    <div class="declaraciones-panel" role="tabpanel">
      @if (pestana() === 'previred') {
        <app-previred-export-container />
      } @else {
        <app-lre-export-container />
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      width: 100%;
      min-width: 0;
      min-height: 0;
      height: 100%;
      overflow: hidden;
    }
    .declaraciones-pestanas {
      display: flex;
      flex: 0 0 auto;
      gap: 4px;
      border-bottom: 1px solid #e2e8f0;
    }
    .declaraciones-pestanas__tab {
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      padding: 10px 12px 8px;
      color: #475569;
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
    }
    .declaraciones-pestanas__tab:hover {
      color: #0f172a;
    }
    .declaraciones-pestanas__tab.is-active {
      border-bottom-color: #1f4e8c;
      color: #1f4e8c;
    }
    .declaraciones-pestanas__tab:focus-visible {
      outline: 2px solid #1f4e8c;
      outline-offset: -2px;
    }
    .declaraciones-panel {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }
  `,
})
export class DeclaracionesPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly pestanas = PESTANAS;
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
