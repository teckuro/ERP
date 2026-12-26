import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronDown } from 'lucide-angular/src/icons';

import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import type { IdEtapaMes } from '../../models/avance-mes.model';
import { nombreEtapaMes, ORDEN_ETAPAS_MES } from '../../rules/avance-mes.rules';
import { AvanceMesService } from '../../services/avance-mes.service';

/** Al entrar desde otra parte del ERP se consulta de nuevo, salvo que recién se haya hecho. */
const RECIEN_MS = 5_000;

/**
 * Cabecera del mes: las seis etapas, cómo va cada una y el enlace a su pantalla. En celular
 * queda en una línea con la etapa en que se está, y se despliega al tocarla.
 */
@Component({
  selector: 'app-franja-mes',
  imports: [RouterLink, LucideAngularModule],
  templateUrl: './franja-mes.component.html',
  styleUrl: './franja-mes.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FranjaMesComponent {
  private readonly servicio = inject(AvanceMesService);
  private readonly cambios = inject(CambiosMesService);
  private readonly periodoActivo = inject(PeriodoActivoService);

  readonly etapa = input.required<IdEtapaMes | 'resumen'>();

  readonly iconoAbrir = ChevronDown;
  readonly avance = this.servicio.avance;
  readonly mes = this.periodoActivo.etiqueta;
  readonly nombres = ORDEN_ETAPAS_MES.map((id) => ({ id, nombre: nombreEtapaMes(id) }));
  /** Solo en celular; se cierra al cambiar de pantalla. */
  readonly abierta = linkedSignal({ source: this.etapa, computation: () => false });

  /** Texto de la línea de celular: la etapa en que se está o, en Resumen, la que sigue. */
  readonly linea = computed(() => {
    const avance = this.avance();
    if (!avance) return 'Consultando el avance';
    const actual = avance.etapas.find((x) => x.id === this.etapa());
    if (actual) return `${actual.nombre}: ${actual.nota.toLowerCase()}`;
    if (avance.siguiente) return `Sigue ${avance.siguiente.nombre}`;
    return avance.listas === avance.etapas.length ? 'Mes terminado' : 'Sin tareas por ahora';
  });

  constructor() {
    let vigencia: number | undefined = RECIEN_MS;
    effect(() => {
      this.servicio.clave();
      this.cambios.version();
      this.etapa();
      untracked(() => void this.servicio.asegurar(vigencia));
      vigencia = undefined;
    });
  }

  alternar(): void {
    this.abierta.update((abierta) => !abierta);
  }
}
