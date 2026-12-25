import { ChangeDetectionStrategy, Component } from '@angular/core';

import { FiniquitosContainer } from '../features/finiquitos/containers/finiquitos-container/finiquitos-container';

@Component({
  selector: 'app-finiquitos-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FiniquitosContainer],
  template: `<app-finiquitos-container />`,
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
export class FiniquitosPage {}
