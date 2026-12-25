import { ChangeDetectionStrategy, Component } from '@angular/core';

import { VencimientosContainer } from '../features/vencimientos/containers/vencimientos-container/vencimientos-container';

@Component({
  selector: 'app-vencimientos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VencimientosContainer],
  template: `<app-vencimientos-container />`,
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
      box-sizing: border-box;
    }
  `,
})
export class VencimientosPage {}
