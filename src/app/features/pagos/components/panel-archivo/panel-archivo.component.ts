import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GridPestanasComponent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { DetallePago } from '../../models/pago.model';
import type { FormatoArchivo } from '../../presenters/archivo-banco.presenter';
import {
  esperaResultado,
  notaDetalle,
  type FilaArchivo,
} from '../../presenters/pagos-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

type Pestana = 'resumen' | 'contenido';

/** Un archivo del banco: en qué está, qué lleva y qué sigue. */
@Component({
  selector: 'app-panel-archivo-pago',
  imports: [
    IconoAccionComponent,
    GridPestanasComponent,
    MessageBoxComponent,
    PanelLateralComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css'],
  styles: `
    dl + .bloque {
      margin-top: 20px;
    }

    ol {
      padding-left: 18px;
      list-style: decimal;
    }
  `,
  templateUrl: './panel-archivo.component.html',
})
export class PanelArchivoPagoComponent {
  readonly archivo = input.required<FilaArchivo>();
  readonly detalle = input<readonly DetallePago[] | null>(null);
  readonly errorDetalle = input('');
  readonly hoy = input.required<string>();
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly resultado = output<void>();
  readonly descargar = output<FormatoArchivo | undefined>();
  readonly anular = output<void>();
  readonly cerrar = output<void>();

  readonly pestana = signal<Pestana>('resumen');
  readonly confirmando = signal(false);
  readonly pestanas: GridPestana<Pestana>[] = [
    { id: 'resumen', label: 'Resumen' },
    { id: 'contenido', label: 'Contenido' },
  ];
  readonly clp = formatearClp;
  readonly fecha = formatearFecha;
  readonly nota = notaDetalle;
  readonly paraSantander = computed(() => this.archivo().cuenta.startsWith('Santander'));
  readonly espera = computed(() => esperaResultado(this.archivo().fecha, this.hoy()));

  confirmar(): void {
    this.confirmando.set(false);
    this.anular.emit();
  }
}
