import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChevronRight, LucideAngularModule } from 'lucide-angular';

import { AvisoInfoComponent } from '../../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { PanelLateralComponent } from '../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { MovimientoVista, PersonaMovimientos } from '../../models/movimiento-vista.model';
import {
  cantidadEnTexto,
  tituloMovimientosDelMes,
} from '../../presenters/movimientos-vista.presenter';

/** Todo lo que una persona tiene en el mes; cada movimiento abre su detalle. */
@Component({
  selector: 'app-panel-trabajador-movimientos',
  imports: [AvisoInfoComponent, LucideAngularModule, PanelLateralComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  styles: `
    .con-info {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-bottom: 16px;
    }

    .con-info a {
      color: var(--erp-primary);
      font-weight: 500;
      text-underline-offset: 3px;
    }
  `,
  templateUrl: './panel-trabajador-movimientos.component.html',
})
export class PanelTrabajadorMovimientosComponent {
  readonly persona = input.required<PersonaMovimientos>();
  /** Movimientos de la persona, incluidos los anulados. */
  readonly movimientos = input.required<readonly MovimientoVista[]>();
  readonly periodo = input.required<string>();
  readonly puedeRegistrar = input(false);
  /** Cuando se llegó desde la nómina, para volver a ella. */
  readonly rutaNomina = input<string | null>(null);
  readonly cerrar = output<void>();
  readonly abrir = output<MovimientoVista>();
  readonly registrar = output<void>();
  readonly volverANomina = output<void>();

  readonly flecha = ChevronRight;
  readonly titulo = computed(() => tituloMovimientosDelMes(this.periodo()));
  readonly mes = computed(() => this.titulo().replace(/^Movimientos de /, ''));
  readonly vigentes = computed(() => this.movimientos().filter((m) => m.estado !== 'anulado'));
  readonly anulados = computed(() => this.movimientos().filter((m) => m.estado === 'anulado'));

  montoODias(movimiento: MovimientoVista): string {
    return movimiento.dias != null
      ? cantidadEnTexto(movimiento.dias, 'dias')
      : movimiento.montoTexto;
  }
}
