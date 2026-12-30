import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { bindShellPageContext } from '../layout/shell-page-context.binding';

/** F2 · Página para rutas que no existen (ruta `**` dentro del shell). */
@Component({
  selector: 'app-no-encontrada-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideAngularModule, RouterLink],
  template: `
    <section class="erp-fullscreen-page nf-page" aria-labelledby="nf-titulo">
      <div class="nf-card">
        <span class="nf-icon" aria-hidden="true">
          <lucide-icon name="file-search" [size]="22"></lucide-icon>
        </span>
        <p class="nf-code">Error 404</p>
        <h2 id="nf-titulo" class="nf-title">No encontramos esta página</h2>
        <p class="nf-text">
          La dirección <code class="nf-url">{{ url }}</code> no existe o cambió de lugar.
          Revise el enlace o vuelva al Resumen para continuar.
        </p>
        <div class="nf-actions">
          <a class="nf-btn nf-btn--primary" routerLink="/">
            <lucide-icon name="home" [size]="16" aria-hidden="true"></lucide-icon>
            Ir al Resumen
          </a>
          <button type="button" class="nf-btn nf-btn--ghost" (click)="volver()">
            <lucide-icon name="arrow-left" [size]="16" aria-hidden="true"></lucide-icon>
            Volver
          </button>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        --nf-surface: var(--bitacora-surface, #ffffff);
        --nf-surface-soft: var(--bitacora-surface-soft, var(--erp-fondo-suave));
        --nf-border: var(--bitacora-border, var(--erp-linea));
        --nf-text: var(--bitacora-text, var(--erp-tinta));
        --nf-muted: var(--bitacora-muted, var(--erp-tinta-3));
        --nf-primary: var(--erp-primary);
        --nf-primary-hover: var(--erp-primary-hover);
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        width: 100%;
        min-width: 0;
        min-height: 0;
        height: 100%;
      }

      .nf-page {
        display: flex;
        flex: 1 1 auto;
        align-items: center;
        justify-content: center;
        min-height: 0;
        padding: 24px;
        background: var(--nf-surface);
      }

      .nf-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        max-width: 440px;
        text-align: center;
      }

      .nf-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        border-radius: 10px;
        background: var(--nf-surface-soft);
        border: 1px solid var(--nf-border);
        color: var(--nf-muted);
      }

      .nf-code {
        margin: 16px 0 0;
        font-size: var(--erp-letra-12);
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--nf-muted);
      }

      .nf-title {
        margin: 4px 0 0;
        font-size: var(--erp-letra-18);
        font-weight: 600;
        line-height: 1.3;
        color: var(--nf-text);
      }

      .nf-text {
        margin: 8px 0 0;
        font-size: var(--erp-letra-13);
        line-height: 1.5;
        color: var(--nf-muted);
      }

      .nf-url {
        padding: 1px 6px;
        border-radius: 4px;
        background: var(--nf-surface-soft);
        font-size: var(--erp-letra-12);
        color: var(--nf-text);
        word-break: break-all;
      }

      .nf-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
        margin-top: 20px;
      }

      .nf-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        padding: 0 14px;
        border: 1px solid transparent;
        border-radius: 8px;
        font-size: var(--erp-letra-13);
        font-weight: 500;
        text-decoration: none;
        cursor: pointer;
      }

      .nf-btn--primary {
        border-color: var(--nf-primary);
        background: var(--nf-primary);
        color: #fff;
      }

      .nf-btn--primary:hover {
        background: var(--nf-primary-hover);
      }

      .nf-btn--ghost {
        border-color: var(--nf-border);
        background: var(--nf-surface);
        color: var(--nf-text);
      }

      .nf-btn--ghost:hover {
        background: var(--nf-surface-soft);
      }

      .nf-btn:focus-visible {
        outline: 2px solid var(--nf-primary);
        outline-offset: 2px;
      }
    `,
  ],
})
export class NoEncontradaPage {
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  /** Ruta pedida, para que la persona vea qué dirección falló. */
  readonly url = this.router.url;

  constructor() {
    const destroyRef = inject(DestroyRef);
    bindShellPageContext(destroyRef, () => ({
      pageTitle: 'Página no encontrada',
      breadcrumbs: [{ label: 'Página no encontrada' }],
    }));
  }

  volver(): void {
    // Si se entró directo a la URL no hay historial dentro del ERP: ir al Resumen.
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/');
  }
}
