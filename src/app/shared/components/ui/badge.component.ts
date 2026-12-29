import { Component, HostBinding, Input } from '@angular/core';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'default';
type BadgeSize = 'sm' | 'md';

@Component({
  selector: 'app-badge',
  standalone: true,
  template: ` <ng-content /> `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        border: 1px solid var(--erp-linea);
        border-radius: 0.45rem;
        background: var(--erp-fondo-suave);
        color: var(--erp-tinta-3);
        font-weight: 650;
        line-height: 1;
        white-space: nowrap;
      }

      :host(.erp-badge--sm) {
        padding: 0.22rem 0.5rem;
        font-size: var(--erp-letra-12);
      }

      :host(.erp-badge--md) {
        padding: 0.28rem 0.62rem;
        font-size: var(--erp-letra-12);
      }

      :host(.erp-badge--success) {
        border-color: var(--erp-listo-linea);
        background: var(--erp-listo-fondo);
        color: var(--erp-listo-texto);
      }

      :host(.erp-badge--warning) {
        border-color: var(--erp-aviso-linea);
        background: var(--erp-aviso-fondo);
        color: var(--erp-aviso-texto);
      }

      :host(.erp-badge--error) {
        border-color: var(--erp-error-linea);
        background: var(--erp-error-fondo);
        color: var(--erp-error);
      }

      :host(.erp-badge--info) {
        border-color: var(--erp-linea-fuerte);
        background: var(--erp-primary-soft);
        color: var(--erp-primary-hover);
      }
    `,
  ],
})
export class BadgeComponent {
  @Input() variant: BadgeVariant = 'default';
  @Input() size: BadgeSize = 'md';

  @HostBinding('class')
  get hostClass(): string {
    return `erp-badge erp-badge--${this.variant} erp-badge--${this.size}`;
  }
}
