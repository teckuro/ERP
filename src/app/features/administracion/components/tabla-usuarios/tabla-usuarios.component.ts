import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideAngularModule, Pencil } from 'lucide-angular';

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
  EstadoUsuario,
  UsuarioVista,
  VistaAdministracion,
} from '../../models/administracion-vista.model';
import { COLUMNAS_USUARIOS, filtrosUsuarios } from './columnas-usuarios';

const TONOS: Readonly<Record<EstadoUsuario, EstadoTono>> = {
  pendiente: 'pendiente',
  activo: 'listo',
  sinAcceso: 'neutro',
};

@Component({
  selector: 'app-tabla-usuarios',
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
  templateUrl: './tabla-usuarios.component.html',
})
export class TablaUsuariosComponent {
  readonly usuarios = input.required<UsuarioVista[]>();
  readonly pestanas = input.required<readonly GridPestana[]>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly elegirVista = output<VistaAdministracion>();
  readonly recargar = output<void>();
  readonly crear = output<void>();
  readonly abrir = output<string>();

  readonly lapiz = Pencil;
  readonly columnas = COLUMNAS_USUARIOS;
  readonly filtros = computed(() => filtrosUsuarios(this.usuarios()));

  readonly porId = (_: number, usuario: UsuarioVista) => usuario.id;

  tono(usuario: UsuarioVista): EstadoTono {
    return TONOS[usuario.estado];
  }

  exportar({ rows, columns }: DataGridExportEvent<UsuarioVista>): void {
    const columnas = columns.filter((columna) => columna.field);
    descargarCsv('usuarios.csv', [
      columnas.map((columna) => columna.header),
      ...rows.map((fila, indice) =>
        columnas.map((columna) => {
          const valor = columna.field ? fila[columna.field] : '';
          return String(columna.format ? columna.format(valor, fila, indice) : (valor ?? ''));
        }),
      ),
    ]);
  }
}
