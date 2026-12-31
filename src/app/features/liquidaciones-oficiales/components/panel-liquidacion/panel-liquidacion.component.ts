import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { GridPestanasComponent } from '../../../../shared/components/ui/data-grid';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type {
  AccionLiquidacion,
  DocumentoLiquidacionVista,
  LiquidacionFila,
} from '../../models/liquidacion-vista.model';
import type { MovimientoLiquidacion } from '../../presenters/liquidaciones-revision-historial.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

type PestanaLiquidacion = 'documento' | 'aportes' | 'movimientos';

/** Todo lo de una liquidación que se pide al abrirla. */
export interface DetalleLiquidacion {
  documento: DocumentoLiquidacionVista;
  movimientos: MovimientoLiquidacion[];
}

/** La liquidación de una persona: el documento, los aportes de la empresa y lo que se hizo con ella. */
@Component({
  selector: 'app-panel-liquidacion',
  imports: [IconoAccionComponent, AvisoInfoComponent, GridPestanasComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-liquidacion.component.css',
  ],
  templateUrl: './panel-liquidacion.component.html',
})
export class PanelLiquidacionComponent {
  readonly fila = input.required<LiquidacionFila>();
  readonly empresa = input.required<{ razonSocial: string; rut?: string | null }>();
  readonly periodo = input.required<string>();
  /** `null` mientras carga. */
  readonly detalle = input<DetalleLiquidacion | null>(null);
  readonly errorDetalle = input('');
  readonly mensajeError = input('');
  readonly puedeEscribir = input(false);
  readonly ocupado = input(false);
  readonly pedir = output<AccionLiquidacion | 'imprimir'>();
  readonly reintentar = output<void>();
  readonly cerrar = output<void>();

  readonly pesos = formatearClp;
  readonly pestana = signal<PestanaLiquidacion>('documento');
  readonly pestanas = [
    { id: 'documento' as const, label: 'Documento' },
    { id: 'aportes' as const, label: 'Aportes de la empresa' },
    { id: 'movimientos' as const, label: 'Movimientos' },
  ];
  /** En una rectificación los montos son solo la diferencia con la nómina original. */
  readonly esDiferencia = computed(() => this.fila().liquidacion.metadata['diferencial'] === true);
  readonly avisoPagoAnterior = computed(() => {
    const { pagoAnterior, saldada, porPagar } = this.fila();
    if (!pagoAnterior) return '';
    const cuando = pagoAnterior.fecha ? ` el ${formatearFecha(pagoAnterior.fecha)}` : '';
    return `Este sueldo ya se pagó con la versión ${pagoAnterior.version}${cuando}, por ${formatearClp(pagoAnterior.monto)}. ${
      saldada
        ? 'No lo pague otra vez.'
        : `Falta una diferencia de ${formatearClp(porPagar)}: páguela desde Pagos.`
    }`;
  });
  readonly dias = computed(() => this.fila().liquidacion.diasTrabajados);
  readonly grupos = computed(() => {
    const documento = this.detalle()?.documento;
    if (!documento) return [];
    return [
      { titulo: 'Haberes', lineas: documento.haberes, total: this.fila().haberes },
      { titulo: 'Descuentos', lineas: documento.descuentos, total: this.fila().descuentos },
    ];
  });

  readonly acciones = computed((): { id: AccionLiquidacion; etiqueta: string }[] => {
    if (!this.puedeEscribir()) return [];
    switch (this.fila().estadoRevision) {
      case 'pendiente_autorizar':
        return [{ id: 'autorizar', etiqueta: 'Autorizar' }];
      case 'autorizada':
        // Si ya cobró todo con una versión anterior, registrarlo otra vez duplicaría el pago.
        return this.fila().saldada ? [] : [{ id: 'registrar_pago', etiqueta: 'Registrar pago' }];
      case 'pago_registrado':
        return [{ id: 'enviar_documento', etiqueta: 'Marcar entregada' }];
      case 'rectificacion_solicitada':
        return [{ id: 'rectificar_nomina', etiqueta: 'Rectificar la nómina' }];
      default:
        return [];
    }
  });
  readonly puedePedirRectificacion = computed(
    () =>
      this.puedeEscribir() &&
      !['pendiente_autorizar', 'rectificacion_solicitada'].includes(this.fila().estadoRevision),
  );
}
