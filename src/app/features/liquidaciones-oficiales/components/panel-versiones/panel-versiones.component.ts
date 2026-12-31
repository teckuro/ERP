import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import {
  EstadoFilaComponent,
  GridPestanasComponent,
} from '../../../../shared/components/ui/data-grid';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearFechaHora } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { FilaLiquidacionInterna } from '../../../nomina-mensual/presenters/nomina-liquidaciones-internas.presenter';
import type { MovimientoLiquidacion } from '../../presenters/liquidaciones-revision-historial.presenter';
import { presentarDiffVersionLiquidacion } from '../../presenters/liquidaciones-version-diff.presenter';
import { diffVersionLiquidacionConAnterior } from '../../rules/liquidaciones-version-diff.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

const POR_TANDA = 50;

/** Versiones de las liquidaciones de una nómina y todo lo que se hizo con ellas. */
@Component({
  selector: 'app-panel-versiones',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    PanelLateralComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-versiones.component.css',
  ],
  templateUrl: './panel-versiones.component.html',
})
export class PanelVersionesComponent {
  readonly periodo = input.required<string>();
  readonly versiones = input.required<readonly FilaLiquidacionInterna[]>();
  readonly idActiva = input.required<number | null>();
  /** `null` mientras carga. */
  readonly historial = input<readonly MovimientoLiquidacion[] | null>(null);
  readonly errorHistorial = input('');
  readonly mensajeError = input('');
  readonly puedeGenerar = input(false);
  readonly ocupado = input(false);
  readonly elegir = output<number>();
  readonly generar = output<void>();
  readonly verHistorial = output<void>();
  readonly cerrar = output<void>();

  readonly pesos = formatearClp;
  readonly fechaHora = formatearFechaHora;
  readonly pestana = signal<'versiones' | 'historial'>('versiones');
  readonly cuantos = signal(POR_TANDA);
  readonly pestanas = [
    { id: 'versiones' as const, label: 'Versiones' },
    { id: 'historial' as const, label: 'Historial' },
  ];
  readonly visibles = computed(() => this.historial()?.slice(0, this.cuantos()) ?? []);
  readonly quedan = computed(() => (this.historial()?.length ?? 0) - this.visibles().length);
  /** Qué cambió en la versión que se ve respecto de la anterior. */
  readonly cambios = computed(() => {
    const activa = this.versiones().find((v) => v.idLiquidacionPeriodo === this.idActiva());
    const diff = diffVersionLiquidacionConAnterior(this.versiones(), activa ?? null);
    const vista = presentarDiffVersionLiquidacion(diff);
    return diff && vista ? { anterior: diff.versionAnterior, campos: vista.campos } : null;
  });

  cambiar(pestana: 'versiones' | 'historial'): void {
    this.pestana.set(pestana);
    if (pestana === 'historial' && !this.historial()) this.verHistorial.emit();
  }

  verMas(): void {
    this.cuantos.update((cuantos) => cuantos + POR_TANDA);
  }
}
