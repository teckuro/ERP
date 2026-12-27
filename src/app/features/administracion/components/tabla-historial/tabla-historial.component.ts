import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Eye, LucideAngularModule } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type DataGridExportEvent,
  type EstadoTono,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { descargarCsv } from '../../../../shared/dominio/csv';
import type {
  CambioVista,
  EstadoCambio,
  VistaAdministracion,
} from '../../models/administracion-vista.model';
import { COLUMNAS_HISTORIAL, filtrosHistorial } from './columnas-historial';

const TONOS: Readonly<Record<EstadoCambio, EstadoTono>> = {
  listo: 'listo',
  fallido: 'neutro',
  incierto: 'pendiente',
};

@Component({
  selector: 'app-tabla-historial',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../tabla-administracion.css',
  templateUrl: './tabla-historial.component.html',
})
export class TablaHistorialComponent {
  readonly cambios = input.required<CambioVista[]>();
  readonly pestanas = input.required<readonly GridPestana[]>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly elegirVista = output<VistaAdministracion>();
  readonly recargar = output<void>();
  readonly abrir = output<string>();

  readonly ojo = Eye;
  readonly tamanos = [10, 25, 50, 100];
  readonly columnas = COLUMNAS_HISTORIAL;
  readonly filtros = computed(() => filtrosHistorial(this.cambios()));

  readonly porId = (_: number, cambio: CambioVista) => cambio.id;

  tono(cambio: CambioVista): EstadoTono {
    return TONOS[cambio.estado];
  }

  exportar({ rows }: DataGridExportEvent<CambioVista>): void {
    descargarCsv('historial-de-cambios.csv', [
      ['Cuándo', 'Qué se hizo', 'Sobre', 'Pantalla', 'Quién', 'Resultado', 'Detalle'],
      ...rows.map((fila) => [
        fila.fechaTexto,
        fila.titulo,
        fila.sobre,
        fila.pantalla,
        fila.quien,
        fila.estadoTexto,
        fila.datos.map(({ nombre, valor }) => `${nombre}: ${valor}`).join('. '),
      ]),
    ]);
  }
}
