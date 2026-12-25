import { ChangeDetectionStrategy, Component } from '@angular/core';

import { PagosContainer } from '../features/pagos/containers/pagos-container/pagos-container';

@Component({
  selector: 'app-pagos-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PagosContainer],
  template: `<app-pagos-container />`,
  styles: [
    `
      :host {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        width: 100%;
        min-width: 0;
        min-height: 0;
        height: 100%;
        overflow: hidden;
        box-sizing: border-box;
      }
    `,
  ],
})
export class PagosPage {}
