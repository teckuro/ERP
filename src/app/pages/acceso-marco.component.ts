import { ChangeDetectionStrategy, Component, ElementRef, input, viewChild } from '@angular/core';

import { getDemoHref, getSupportMailtoHref } from '../config/runtime-config';
import { AccesoMesComponent } from './acceso-mes.component';

/** Marco común de ingresar, recuperar y crear contraseña: el formulario y, detrás, el mes. */
@Component({
  selector: 'app-acceso-marco',
  standalone: true,
  imports: [AccesoMesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso-marco.css',
  template: `
    <div class="acceso" [class.saliendo]="saliendo()" [class.compacto]="compacto()">
      <main class="hoja" aria-labelledby="acceso-titulo">
        <p class="marca">ERP Remuneraciones</p>
        <div class="contenido">
          <h1 #encabezado id="acceso-titulo" tabindex="-1" [class.sr]="tituloOculto()">
            {{ titulo() }}
          </h1>
          <ng-content></ng-content>
        </div>
      </main>
      <div class="extras">
        @if (conDemo() && demoHref) {
          <a [href]="demoHref">Usar demo</a>
        }
        <a [href]="soporteHref" aria-label="Ayuda: escribir al administrador">Ayuda</a>
      </div>
      <app-acceso-mes />
      <p class="sr" role="status">{{ anuncio() }}</p>
    </div>
  `,
})
export class AccesoMarcoComponent {
  readonly titulo = input.required<string>();
  readonly tituloOculto = input(false);
  /** Texto solo para el lector de pantalla cuando algo cambia. */
  readonly anuncio = input('');
  /** Para formularios largos: empieza más arriba. */
  readonly compacto = input(false);
  /** Ofrece «Usar demo» junto a la ayuda. */
  readonly conDemo = input(false);
  /** Al entrar, el mes baja y el formulario se apaga. */
  readonly saliendo = input(false);

  protected readonly demoHref = getDemoHref();
  protected readonly soporteHref = getSupportMailtoHref();
  private readonly encabezado = viewChild.required<ElementRef<HTMLElement>>('encabezado');

  enfocarTitulo(): void {
    this.encabezado().nativeElement.focus({ preventScroll: true });
  }
}
