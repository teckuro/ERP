import { ChangeDetectionStrategy, Component, HostBinding, Input } from '@angular/core';

export type WorkspaceLoadingScope = 'parent' | 'shell' | 'viewport';

/**
 * Overlay de carga tipo bitácora / workspace (panel centrado + spinner).
 *
 * - `fill`: overlay absoluto sobre el padre (`position: relative`) — nivel B.
 * - `scope="shell"`: overlay fijo solo sobre el área de contenido del ERP (sin menú/header) — nivel A.
 * - `scope="viewport"`: overlay fijo a pantalla completa — nivel A′ (modales bloqueantes / fuera del shell).
 *
 * Los offsets de `shell` usan `--erp-shell-header-height` / `--erp-shell-nav-width`
 * (definidos en `layout-shell`) con fallback alineado a `shell-navigation.config`.
 */
@Component({
  selector: 'app-workspace-loading',
  standalone: true,
  template: `
    <div class="erp-workspace-loading__backdrop">
      <div class="erp-workspace-loading__panel">
        <span class="erp-workspace-loading__spinner" aria-hidden="true"></span>
        <div class="erp-workspace-loading__copy">
          <p class="erp-workspace-loading__title">{{ title || message }}</p>
          @if (title) {
            <p class="erp-workspace-loading__message">{{ message }}</p>
          }
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        box-sizing: border-box;
      }

      :host(.erp-workspace-loading--fill) {
        position: absolute;
        inset: 0;
        z-index: 20;
        width: auto;
        min-width: 0;
        min-height: 0;
      }

      :host(.erp-workspace-loading--shell) {
        position: fixed;
        top: var(--erp-shell-header-height, 52px);
        left: var(--erp-shell-nav-width, 248px);
        right: 0;
        bottom: 0;
        z-index: 11000;
        width: auto;
        min-width: 0;
        min-height: 0;
      }

      :host(.erp-workspace-loading--viewport) {
        position: fixed;
        inset: 0;
        z-index: 12000;
        width: auto;
        min-width: 0;
        min-height: 0;
      }

      .erp-workspace-loading__backdrop {
        display: grid;
        width: 100%;
        height: 100%;
        min-height: 100%;
        place-items: center;
        align-content: center;
        justify-items: center;
        border: 0;
        border-radius: 0;
        background: rgb(255 255 255 / 0.86);
        backdrop-filter: blur(2px);
        box-sizing: border-box;
      }

      :host(.erp-workspace-loading--shell) .erp-workspace-loading__backdrop,
      :host(.erp-workspace-loading--viewport) .erp-workspace-loading__backdrop {
        min-height: 100%;
        background: rgb(255 255 255 / 0.9);
      }

      .erp-workspace-loading__panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0;
        width: min(100% - 32px, 394px);
        border: 1px solid var(--erp-linea-fuerte);
        border-radius: 22px;
        background: #ffffff;
        padding: 40px 32px 32px;
        text-align: center;
        box-shadow: 0 24px 60px rgb(15 23 42 / 0.14);
      }

      .erp-workspace-loading__spinner {
        flex: 0 0 auto;
        width: 2rem;
        height: 2rem;
        margin-bottom: 16px;
        border: 2px solid var(--erp-linea-suave);
        border-top-color: var(--erp-primary);
        border-radius: 999px;
        animation: erp-workspace-loading-spin 0.75s linear infinite;
      }

      .erp-workspace-loading__copy {
        display: grid;
        gap: 4px;
        max-width: 22rem;
      }

      .erp-workspace-loading__title {
        margin: 0;
        color: var(--erp-tinta);
        font-size: var(--erp-letra-16);
        font-weight: 600;
        line-height: calc(20 / 16);
      }

      .erp-workspace-loading__message {
        margin: 0;
        color: var(--erp-tinta-3);
        font-size: var(--erp-letra-13);
        line-height: calc(18 / 13);
      }

      @keyframes erp-workspace-loading-spin {
        to {
          transform: rotate(1turn);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .erp-workspace-loading__spinner {
          animation: none;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkspaceLoadingComponent {
  /** Si se entrega, el `message` pasa a ser la línea secundaria. */
  @Input() title: string | null = null;
  @Input({ required: true }) message!: string;

  /** Overlay absoluto sobre el contenedor padre (nivel B). Ignorado si scope ≠ parent. */
  @Input() fill = false;

  /**
   * `parent`: respeta fill sobre el padre.
   * `shell`: overlay fijo solo sobre el contenido ERP (recomendado para cargas de pantalla).
   * `viewport`: overlay fijo a toda la ventana.
   */
  @Input() scope: WorkspaceLoadingScope = 'parent';

  @HostBinding('class.erp-workspace-loading--fill')
  get isFillOverlay(): boolean {
    return this.fill && this.scope === 'parent';
  }

  @HostBinding('class.erp-workspace-loading--shell')
  get isShellScope(): boolean {
    return this.scope === 'shell';
  }

  @HostBinding('class.erp-workspace-loading--viewport')
  get isViewportScope(): boolean {
    return this.scope === 'viewport';
  }

  @HostBinding('attr.role')
  readonly role = 'status';

  @HostBinding('attr.aria-live')
  readonly ariaLive = 'polite';
}
