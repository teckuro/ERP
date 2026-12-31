import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ReglaDiasComponent } from '../../../../shared/components/ui/regla-dias/regla-dias.component';
import {
  columnaDe,
  type MarcaRegla,
} from '../../../../shared/components/ui/regla-dias/regla-dias.rules';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { PlazoMensual } from '../../../vencimientos/rules/plazos-regla.rules';
import { mesDe, ubicarHitos } from '../../rules/linea-plazos.rules';
import type { PrincipalResumen } from '../../rules/resumen-principal.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Lo primero que vence, con su monto y su botón, y los plazos que siguen sobre la regla de días. */
@Component({
  selector: 'app-linea-plazos',
  imports: [IconoAccionComponent, ReglaDiasComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './linea-plazos.component.html',
  styleUrl: './linea-plazos.component.css',
})
export class LineaPlazosComponent {
  readonly hoy = input.required<string>();
  /** `null` mientras se leen. */
  readonly plazos = input.required<readonly PlazoMensual[] | null>();
  readonly marcas = input<readonly MarcaRegla[] | null>(null);
  readonly principal = input.required<PrincipalResumen | null>();
  readonly error = input(false);
  readonly reintentar = output<void>();

  readonly primero = computed(() => this.plazos()?.[0] ?? null);
  readonly columna = computed(
    () => (columnaDe(this.hoy(), this.primero()?.fecha ?? this.hoy()) ?? 0) + 1,
  );
  readonly hitos = computed(() =>
    ubicarHitos((this.plazos() ?? []).slice(1), this.hoy(), this.columna()),
  );
  readonly monto = computed(() => {
    const monto = this.principal()?.monto ?? null;
    return monto === null ? '' : formatearClp(monto);
  });
  readonly fecha = computed(() => {
    const fecha = this.primero()?.fecha ?? this.hoy();
    return { dia: String(Number(fecha.slice(8))), mes: mesDe(fecha) };
  });
}
