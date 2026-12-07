import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';

import { ORDEN_PASOS_NOMINA, type PayrollStepId } from '../../../../../models/nomina-generador.models';
import type { EventoTrazabilidadNomina } from '../../../../models/nomina-trazabilidad.models';
import { TooltipComponent } from '../../../../../../../shared/components/ui/tooltip/tooltip.component';
import { tituloPasoTrazabilidad } from '../../../../mappers/nomina-trazabilidad.mapper';
import type { TipoModalDetallePasoNomina } from '../../facade/nomina-mensual-v2-orquestador.port';
import { formatoFechaTrazabilidad } from '../../../../utils/nomina-trazabilidad-presentacion.util';
import { NominaMensualV2OrquestadorPort } from '../../facade/nomina-mensual-v2-orquestador.port';

@Component({
  selector: 'app-nomina-mensual-v2-trazabilidad-drawer',
  standalone: true,
  imports: [LucideAngularModule, TooltipComponent],
  templateUrl: './nomina-mensual-v2-trazabilidad-drawer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class NominaMensualV2TrazabilidadDrawerComponent {
  readonly orquestador = inject(NominaMensualV2OrquestadorPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly tituloPaso = tituloPasoTrazabilidad;
  readonly formatoFecha = formatoFechaTrazabilidad;

  /** Paso elegido en los filtros; `null` muestra todos. */
  readonly pasoFiltro = signal<PayrollStepId | null>(null);

  /** Eventos agrupados por paso, en el orden del flujo y lo más reciente primero. */
  readonly gruposDisponibles = computed(() => {
    const porPaso = new Map<PayrollStepId, EventoTrazabilidadNomina[]>();
    for (const evento of this.orquestador.eventosTrazabilidad()) {
      const lista = porPaso.get(evento.paso) ?? [];
      lista.push(evento);
      porPaso.set(evento.paso, lista);
    }
    return ORDEN_PASOS_NOMINA.filter((paso) => porPaso.has(paso)).map((paso) => ({
      paso,
      eventos: [...(porPaso.get(paso) ?? [])].sort((a, b) => b.fechaEvento.localeCompare(a.fechaEvento)),
    }));
  });

  readonly gruposVisibles = computed(() => {
    const paso = this.pasoFiltro();
    const grupos = this.gruposDisponibles();
    return paso ? grupos.filter((grupo) => grupo.paso === paso) : grupos;
  });

  filtrarPaso(paso: PayrollStepId | null): void {
    this.pasoFiltro.set(paso);
  }

  constructor() {
    effect(() => {
      const abierto = this.orquestador.trazabilidadDrawerAbierto();
      document.body.classList.toggle('nmv2-trazabilidad-scroll-lock', abierto);
    });
    this.destroyRef.onDestroy(() => {
      document.body.classList.remove('nmv2-trazabilidad-scroll-lock');
    });
  }

  cerrar(): void {
    this.orquestador.cerrarTrazabilidadCompleta();
  }

  /** Escape cierra primero el modal hijo (responsable/control); el panel sigue abierto. */
  @HostListener('document:keydown.escape', ['$event'])
  cerrarConEscape(event?: Event): void {
    if (event?.defaultPrevented || this.orquestador.trazabilidadPasoActivo() !== null) {
      return;
    }
    if (this.orquestador.trazabilidadDrawerAbierto()) {
      this.cerrar();
    }
  }

  /** El detalle del paso se abre sobre el panel: al cerrarlo se vuelve a la trazabilidad. */
  abrirDetallePaso(paso: PayrollStepId, tipo: TipoModalDetallePasoNomina = 'history'): void {
    this.orquestador.abrirTrazabilidadPaso(paso, tipo);
  }
}
