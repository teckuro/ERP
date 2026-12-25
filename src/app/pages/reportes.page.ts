import { ChangeDetectionStrategy, Component } from '@angular/core';

import { ReportesContainer } from '../features/reportes/containers/reportes-container/reportes-container';

@Component({
  selector: 'app-reportes-page',
  imports: [ReportesContainer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<app-reportes-container />',
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      width: 100%;
      min-width: 0;
      min-height: 0;
      height: 100%;
    }
  `,
})
export class ReportesPage {}
