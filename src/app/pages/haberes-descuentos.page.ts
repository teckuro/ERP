import { ChangeDetectionStrategy, Component } from '@angular/core';

import { HaberesDescuentosContainer } from '../features/haberes-descuentos/containers/haberes-descuentos-container/haberes-descuentos-container';

@Component({
  selector: 'app-haberes-descuentos-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HaberesDescuentosContainer],
  template: `<app-haberes-descuentos-container />`,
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
export class HaberesDescuentosPage {}
