import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideAngularModule, Pencil } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  GridPestanasComponent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import type { PerfilVista, VistaAdministracion } from '../../models/administracion-vista.model';
import { COLUMNAS_PERFILES } from './columnas-perfiles';

@Component({
  selector: 'app-tabla-perfiles',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../tabla-administracion.css',
  templateUrl: './tabla-perfiles.component.html',
})
export class TablaPerfilesComponent {
  readonly perfiles = input.required<PerfilVista[]>();
  readonly pestanas = input.required<readonly GridPestana[]>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly elegirVista = output<VistaAdministracion>();
  readonly recargar = output<void>();
  readonly crear = output<void>();
  readonly abrir = output<number>();

  readonly lapiz = Pencil;
  readonly columnas = COLUMNAS_PERFILES;

  readonly porId = (_: number, perfil: PerfilVista) => perfil.id;
}
