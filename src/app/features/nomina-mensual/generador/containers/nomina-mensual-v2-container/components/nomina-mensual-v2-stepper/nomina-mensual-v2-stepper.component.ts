import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CheckIcon, LucideAngularModule } from 'lucide-angular';

import type { PayrollStepId } from '../../../../../models/nomina-generador.models';
import type { NominaPeriodo } from '../../../../../models/nomina-periodo.models';
import {
  construirPasosNomina,
  type PasoNominaVista,
} from '../../../../presenters/nomina-pasos-vista.presenter';

/** Los cinco pasos de la nómina, con cómo va cada uno. En móvil, solo los círculos. */
@Component({
  selector: 'app-nomina-mensual-v2-stepper',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './nomina-mensual-v2-stepper.component.html',
  styleUrl: './nomina-mensual-v2-stepper.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2StepperComponent {
  readonly pasoActual = input.required<PayrollStepId>();
  /** Con `null` (cargando) ningún paso se da por hecho. */
  readonly nomina = input<NominaPeriodo | null>(null);
  readonly movimientosPendientes = input<number | null>(null);
  readonly motivoRecalcular = input<string | null>(null);
  /** El paso actual está guardando: se puede volver, pero no avanzar. */
  readonly avanceDesdePasoActualBloqueado = input(false);
  /** Último paso que se puede abrir según el estado de la nómina. */
  readonly indiceMaximoAccesible = input(Number.MAX_SAFE_INTEGER);
  readonly pasoSeleccionado = output<PayrollStepId>();

  readonly iconoListo = CheckIcon;

  readonly pasos = computed(() =>
    construirPasosNomina({
      nomina: this.nomina(),
      pasoActual: this.pasoActual(),
      indiceMaximoAccesible: this.indiceMaximoAccesible(),
      avanceBloqueado: this.avanceDesdePasoActualBloqueado(),
      movimientosPendientes: this.movimientosPendientes(),
      motivoRecalcular: this.motivoRecalcular(),
    }),
  );

  elegir(paso: PasoNominaVista): void {
    if (paso.deshabilitado || paso.actual) return;
    this.pasoSeleccionado.emit(paso.id);
  }
}
