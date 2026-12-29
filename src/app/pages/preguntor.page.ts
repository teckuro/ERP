import { ChangeDetectionStrategy, Component } from '@angular/core';

import { PreguntorContainerComponent } from '../features/asistente-preguntor/containers/preguntor-container/preguntor-container.component';

@Component({
  selector: 'app-preguntor-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PreguntorContainerComponent],
  template: `<app-preguntor-container />`,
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
export class PreguntorPage {}
