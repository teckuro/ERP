import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { AvisoVersionNuevaComponent } from './layout/aviso-version-nueva.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AvisoVersionNuevaComponent],
  templateUrl: './app.html',
  styles: []
})
export class App {
}
