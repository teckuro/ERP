import { ChangeDetectionStrategy, Component } from '@angular/core';

import { VacacionesContainer } from '../features/vacaciones/containers/vacaciones-container/vacaciones-container';

@Component({
  selector: 'app-vacaciones-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VacacionesContainer],
  template: `<app-vacaciones-container />`,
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
export class VacacionesPage {}
