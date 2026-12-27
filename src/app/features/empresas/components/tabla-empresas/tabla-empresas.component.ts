import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Eye, Info, LucideAngularModule, Pencil } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  type DataGridExportEvent,
} from '../../../../shared/components/ui/data-grid';
import { descargarCsv } from '../../../../shared/dominio/csv';
import type { EmpresaVista } from '../../models/empresa-vista.model';
import { COLUMNAS_EMPRESAS, FILTROS_EMPRESAS } from './columnas-empresas';

@Component({
  selector: 'app-tabla-empresas',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-empresas.component.css',
  templateUrl: './tabla-empresas.component.html',
})
export class TablaEmpresasComponent {
  readonly empresas = input.required<EmpresaVista[]>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEditar = input(false);
  readonly recargar = output<void>();
  readonly comoAgregar = output<void>();
  readonly ver = output<EmpresaVista>();
  readonly editar = output<EmpresaVista>();

  readonly ojo = Eye;
  readonly lapiz = Pencil;
  readonly info = Info;
  readonly columnas = COLUMNAS_EMPRESAS;
  readonly filtros = FILTROS_EMPRESAS;

  readonly porId = (_: number, empresa: EmpresaVista) => empresa.idEmpresa;

  /** Segunda línea de la tarjeta en el celular. */
  resumen({ rutFormateado, trabajadores }: EmpresaVista): string {
    if (trabajadores === null) return rutFormateado;
    return `${rutFormateado}, ${trabajadores} ${trabajadores === 1 ? 'persona' : 'personas'}`;
  }

  exportar({ rows, columns }: DataGridExportEvent<EmpresaVista>): void {
    const columnas = columns.filter((columna) => columna.field);
    descargarCsv('empresas.csv', [
      columnas.map((columna) => columna.header),
      ...rows.map((fila) =>
        columnas.map((columna) => String((columna.field && fila[columna.field]) ?? '')),
      ),
    ]);
  }
}
