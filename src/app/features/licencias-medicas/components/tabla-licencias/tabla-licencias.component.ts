import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Eye, LucideAngularModule, Pencil } from 'lucide-angular';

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
  EstadoLicenciaVista,
  LicenciaFila,
  VistaLicencias,
} from '../../models/licencia-vista.model';
import { enDias } from '../../presenters/licencias-vista.presenter';
import { COLUMNAS_LICENCIAS, FILTROS_LICENCIAS } from './columnas-licencias';

const TONOS: Readonly<Record<EstadoLicenciaVista, EstadoTono>> = {
  revisar: 'pendiente',
  vinculada: 'listo',
  rechazada: 'neutro',
};

const SIN_CORREO: Partial<typeof VACIOS> = {
  todas: ['Aún no hay licencias', 'Se registran a mano.'],
  revisar: ['No hay licencias por revisar', 'Las que falte revisar aparecen aquí.'],
};

const VACIOS: Readonly<Record<VistaLicencias, readonly [string, string]>> = {
  todas: ['Aún no hay licencias', 'Llegan por correo o se registran a mano.'],
  revisar: ['No hay licencias por revisar', 'Las que lleguen por correo aparecen aquí.'],
  vinculada: ['No hay licencias en la nómina', 'Aquí quedan las que ya descuentan días.'],
  rechazada: ['No hay licencias rechazadas', 'Aquí quedan con su motivo, sin afectar la nómina.'],
};

@Component({
  selector: 'app-tabla-licencias',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-licencias.component.css',
  templateUrl: './tabla-licencias.component.html',
})
export class TablaLicenciasComponent {
  readonly filas = input.required<readonly LicenciaFila[]>();
  readonly vista = input.required<VistaLicencias>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEditar = input(false);
  /** El plan incluye recibirlas por correo. */
  readonly porCorreo = input(true);
  readonly vistaCambia = output<VistaLicencias>();
  readonly recargar = output<void>();
  readonly registrar = output<void>();
  readonly abrir = output<number>();

  readonly ojo = Eye;
  readonly lapiz = Pencil;
  readonly columnas = COLUMNAS_LICENCIAS;
  readonly filtros = FILTROS_LICENCIAS;
  readonly tamanos = [10, 20, 30, 50];

  readonly visibles = computed(() => {
    const vista = this.vista();
    return this.filas()
      .filter((fila) => vista === 'todas' || fila.estado === vista)
      .sort((a, b) => a.ordenEstado - b.ordenEstado || b.desde.localeCompare(a.desde));
  });
  readonly pestanas = computed((): GridPestana<VistaLicencias>[] => {
    const cuantas = (estado: EstadoLicenciaVista) =>
      this.filas().filter((fila) => fila.estado === estado).length;
    return [
      { id: 'todas', label: 'Todas', count: this.filas().length },
      { id: 'revisar', label: 'Por revisar', count: cuantas('revisar') },
      { id: 'vinculada', label: 'En la nómina', count: cuantas('vinculada') },
      { id: 'rechazada', label: 'Rechazadas', count: cuantas('rechazada') },
    ];
  });
  readonly vacio = computed(
    () => (this.porCorreo() ? null : SIN_CORREO[this.vista()]) ?? VACIOS[this.vista()],
  );

  readonly porId = (_: number, fila: LicenciaFila) => fila.id;

  tono(fila: LicenciaFila): EstadoTono {
    return TONOS[fila.estado];
  }

  porRevisar(fila: LicenciaFila): boolean {
    return this.puedeEditar() && fila.estado === 'revisar';
  }

  diasEnTexto(fila: LicenciaFila): string {
    return fila.dias === null ? '—' : enDias(fila.dias);
  }

  exportar({ rows, columns }: DataGridExportEvent<LicenciaFila>): void {
    const columnas = columns.filter((columna) => columna.field);
    descargarCsv(`licencias-medicas-${this.vista()}.csv`, [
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
