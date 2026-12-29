import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Aviso de «sin datos»: texto centrado en un recuadro, igual al de `app-data-grid`. Usar en
 * cualquier zona vacía (paso sin cálculo, panel sin movimientos, historial). La explicación va como
 * contenido y admite énfasis (`<strong>`); una acción opcional lleva el atributo `estadoVacioAccion`.
 * Con la clase `estado-vacio--compacto` ocupa solo su alto.
 */
@Component({
  selector: 'app-estado-vacio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel" role="status">
      <h3>{{ titulo() }}</h3>
      <p><ng-content /></p>
      <div class="accion"><ng-content select="[estadoVacioAccion]" /></div>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      box-sizing: border-box;
      min-height: 14rem;
      padding: 24px 16px;
    }

    :host(.estado-vacio--compacto) {
      min-height: 0;
      padding: 12px 0;
    }

    .panel {
      box-sizing: border-box;
      width: min(100%, 440px);
      padding: 24px 28px;
      border: 1px solid var(--erp-linea);
      border-radius: 8px;
      background: #ffffff;
      text-align: center;
    }

    h3,
    p {
      margin: 0;
      font-size: var(--erp-letra-14);
      line-height: 20px;
    }

    h3 {
      color: var(--erp-tinta);
      font-weight: 600;
    }

    p {
      margin-top: 4px;
      color: var(--erp-tinta-2);
    }

    .accion {
      margin-top: 14px;
    }

    p:empty,
    .accion:empty {
      display: none;
    }
  `,
})
export class EstadoVacioComponent {
  readonly titulo = input.required<string>();
}
