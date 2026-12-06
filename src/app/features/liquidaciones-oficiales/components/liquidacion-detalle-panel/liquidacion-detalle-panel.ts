import { EstadoVacioComponent } from '../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { formatearClp } from '../../../../shared/dominio/moneda';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';

import type { LiquidacionConcepto, LiquidacionTrabajador } from '../../models/liquidacion-oficial.model';
import {
  esAporteReferenciaEmpleador,
  etiquetaConceptoDetalle,
  resumirAportesEmpleador,
} from '../../rules/liquidacion-detalle-panel.rules';
import { formatearFecha } from '../../../../shared/dominio/fecha';

export type LiquidacionDetallePanelModo = 'resumen' | 'detallado';

export interface EstadoTrabajadorDetalleUi {
  label: string;
  tono: 'pending' | 'review' | 'ok' | 'danger';
}

const TOLERANCIA_CUADRATURA_PESOS = 1;

@Component({
  selector: 'app-liquidacion-detalle-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, LucideAngularModule, EstadoVacioComponent],
  templateUrl: './liquidacion-detalle-panel.html',
  styleUrl: './liquidacion-detalle-panel.css',
})
export class LiquidacionDetallePanelComponent {
  @Input() trabajador: LiquidacionTrabajador | null = null;
  @Input() conceptos: LiquidacionConcepto[] = [];
  @Input() estadoTrabajador: EstadoTrabajadorDetalleUi | null = null;
  @Input() modo: LiquidacionDetallePanelModo = 'resumen';
  @Input() permitirExpandir = true;
  @Input() permitirCerrar = true;

  @Output() expandirDetalle = new EventEmitter<void>();
  @Output() cerrarDetalle = new EventEmitter<void>();

  esDetallado(): boolean {
    return this.modo === 'detallado';
  }

  haberes(): LiquidacionConcepto[] {
    return this.conceptos.filter((c) => c.tipo === 'haber');
  }

  descuentos(): LiquidacionConcepto[] {
    return this.conceptos.filter(
      (c) => c.tipo !== 'haber' && !esAporteReferenciaEmpleador(c),
    );
  }

  aportesResumen() {
    return resumirAportesEmpleador(this.conceptos);
  }

  tieneAportes(): boolean {
    return this.aportesResumen().total > 0;
  }

  detalleConcepto(concepto: LiquidacionConcepto): string | null {
    return etiquetaConceptoDetalle(concepto);
  }

  cuadraturaOk(): boolean {
    if (!this.trabajador) return true;
    const esperado = this.trabajador.totalHaberes - this.trabajador.totalDescuentos;
    return Math.abs(esperado - this.trabajador.liquidoPagar) <= TOLERANCIA_CUADRATURA_PESOS;
  }

  money(value: number): string {
    return formatearClp(value);
  }

  fechaCorta(value: string | null): string {
    if (!value) return 'No informado';
    if (Number.isNaN(new Date(value).getTime())) return value;
    return formatearFecha(value);
  }
}
