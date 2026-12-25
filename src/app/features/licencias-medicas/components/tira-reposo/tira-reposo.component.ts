import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { BarraReposo } from '../../models/licencia-vista.model';
import { diasDelMes, fraseReposo } from '../../presenters/licencias-vista.presenter';

/** Los días de reposo del mes, una barra por licencia. */
@Component({
  selector: 'app-tira-reposo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tira-reposo.component.css',
  templateUrl: './tira-reposo.component.html',
})
export class TiraReposoComponent {
  readonly periodo = input.required<string>();
  readonly barras = input.required<readonly BarraReposo[]>();
  /** Fecha de hoy (aaaa-mm-dd): marca el día si es del mes que se ve. */
  readonly hoy = input('');
  readonly abrir = output<number>();

  readonly frase = computed(() => fraseReposo(this.barras(), this.periodo()));
  readonly dias = computed(() =>
    Array.from({ length: diasDelMes(this.periodo()) }, (_, indice) => indice + 1),
  );
  readonly diaHoy = computed(() =>
    this.hoy().startsWith(this.periodo()) ? Number(this.hoy().slice(8, 10)) : 0,
  );

  /** La primera columna es el nombre: el día 1 parte en la línea 2. */
  columna(barra: BarraReposo): string {
    return `${barra.desde + 1} / ${barra.hasta + 2}`;
  }

  descripcion(barra: BarraReposo): string {
    const estado = barra.porRevisar ? 'por revisar' : 'en la nómina';
    return `Ver la licencia de ${barra.nombre}, del ${barra.desde} al ${barra.hasta}, ${estado}`;
  }
}
