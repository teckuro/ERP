import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { diasDeRegla, mesesDeRegla, textoRegla, type MarcaRegla } from './regla-dias.rules';

/**
 * Las próximas cinco semanas en una franja, con los plazos marcados. Solo informa: lo que se puede
 * hacer con cada plazo va en la pantalla. En celular no se muestra (35 días no caben): ahí la
 * pantalla lista los plazos.
 *
 * Los días usan la misma grilla (`--regla-dias` columnas y `--regla-margen` a los lados) que lo que
 * se apoye encima, para que una línea caiga exacto en el borde de su día.
 */
@Component({
  selector: 'app-regla-dias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'texto()', '[class.compacta]': 'compacta()' },
  template: `
    <div class="dias">
      @for (dia of dias(); track dia.fecha) {
        <div
          class="dia"
          [class.hoy]="dia.hoy"
          [class.libre]="dia.libre"
          [class.tramo]="dia.tramo"
          [class.marca]="dia.marca"
          [attr.data-lado]="dia.lado"
          [attr.title]="dia.detalle || null"
        >
          <span>{{ dia.numero }}</span>
          <small>{{ dia.pie }}</small>
        </div>
      }
    </div>
    @if (!compacta()) {
      <div class="meses">
        @for (mes of meses(); track mes.periodo) {
          <span [style.grid-column]="'span ' + mes.dias">{{ mes.nombre }}</span>
        }
      </div>
    }
  `,
  styles: `
    :host {
      --regla-marca: #7fd0c0;
      --regla-dia: #d6e6e8;
      --regla-pie: #a8c6ca;
      --regla-libre: #86abb0;
      --regla-corte: #3d666d;

      container-type: inline-size;
      display: block;
      flex: none;
      box-sizing: border-box;
      background: var(--erp-marca);
      padding: 0 28px;
    }

    .dias,
    .meses {
      display: grid;
      grid-template-columns: repeat(35, minmax(0, 1fr));
    }

    .dia {
      display: flex;
      flex-direction: column;
      align-items: center;
      box-sizing: border-box;
      height: 56px;
      padding-top: 8px;
      color: var(--regla-dia);
      font-size: var(--erp-letra-14);
      font-variant-numeric: tabular-nums;
      line-height: 20px;
      white-space: nowrap;
    }

    small {
      color: var(--regla-pie);
      font-size: var(--erp-letra-12);
      line-height: 16px;
    }

    .libre,
    .libre small {
      color: var(--regla-libre);
    }

    .tramo {
      background: var(--erp-primary);
    }

    .tramo small,
    .tramo.libre,
    .tramo.libre small {
      color: var(--regla-dia);
    }

    .marca {
      box-shadow: inset 0 4px var(--regla-marca);
    }

    .marca,
    .marca small {
      color: #ffffff;
      font-weight: 600;
    }

    .hoy {
      background: #ffffff;
    }

    .hoy,
    .hoy small {
      color: var(--erp-marca);
      font-weight: 600;
    }

    .meses {
      height: 28px;
      color: var(--regla-pie);
      font-size: var(--erp-letra-12);
      line-height: 16px;
      white-space: nowrap;
    }

    .meses span:not(:first-child, :empty) {
      height: 20px;
      box-shadow: inset 1px 0 var(--regla-corte);
      padding-left: 8px;
    }

    :host(.compacta) .dia {
      height: 48px;
      padding-top: 6px;
    }

    .dia[data-lado='inicio'] {
      align-items: flex-start;
      padding-left: 7px;
    }

    .dia[data-lado='fin'] {
      align-items: flex-end;
      padding-right: 7px;
    }

    @container (max-width: 860px) {
      .dia {
        font-size: var(--erp-letra-12);
      }

      .dia[data-lado] {
        padding-right: 1px;
        padding-left: 1px;
      }

      /* «hoy» es más ancho que un día: el blanco crece hacia el margen. */
      .hoy[data-lado] {
        align-items: flex-end;
        padding-right: 3px;
        margin-left: -8px;
      }
    }

    @media (max-width: 767px) {
      :host {
        display: none;
      }
    }
  `,
})
export class ReglaDiasComponent {
  readonly hoy = input.required<string>();
  /** `null` mientras se leen: se ven los días, sin afirmar que no hay plazos. */
  readonly marcas = input<readonly MarcaRegla[] | null>([]);
  readonly compacta = input(false);
  /** Plazo que se destaca: pinta el tramo que queda desde hoy. */
  readonly hasta = input<string | null>(null);

  readonly dias = computed(() =>
    diasDeRegla(this.hoy(), this.marcas() ?? [], {
      compacta: this.compacta(),
      hasta: this.hasta(),
    }),
  );
  readonly meses = computed(() => mesesDeRegla(this.hoy()));
  readonly texto = computed(() => textoRegla(this.marcas()));
}
