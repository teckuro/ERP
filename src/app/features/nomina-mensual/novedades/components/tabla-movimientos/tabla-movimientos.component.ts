import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Eye, LucideAngularModule, Plus, Upload } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type DataGridBulkActionEvent,
  type DataGridBulkActionOption,
  type DataGridExportEvent,
  type EstadoTono,
  type GridPestana,
} from '../../../../../shared/components/ui/data-grid';
import type {
  EstadoTrabajadorMovimientos,
  MovimientoVista,
  TrabajadorMovimientosFila,
  VistaMovimientos,
} from '../../models/movimiento-vista.model';
import { movimientosDeVista } from '../../presenters/movimientos-vista.presenter';
import { descargarCsv } from '../../../../../shared/dominio/csv';
import {
  COLUMNAS_TRABAJADOR,
  columnasMovimiento,
  filtrosMovimiento,
  filtrosTrabajador,
} from './columnas-movimientos';

const TONOS_TRABAJADOR: Readonly<Record<EstadoTrabajadorMovimientos, EstadoTono>> = {
  autorizar: 'pendiente',
  incompleta: 'pendiente',
  listo: 'listo',
  sin: 'neutro',
};

const VACIOS: Readonly<Record<Exclude<VistaMovimientos, 'trabajador'>, readonly [string, string]>> =
  {
    mes: [
      'No hay haberes ni descuentos de este mes',
      'Aquí aparecen bonos, comisiones, anticipos y descuentos que se pagan una sola vez.',
    ],
    repiten: [
      'No hay movimientos que se repitan',
      'Aquí aparecen los bonos fijos y los descuentos en cuotas que se aplican cada mes.',
    ],
    ausencias: [
      'No hay ausencias este mes',
      'Aquí aparecen permisos y faltas. Las licencias médicas llegan solas.',
    ],
  };

/** Listado de Movimientos: por trabajador o por tipo, siempre con la misma grilla. */
@Component({
  selector: 'app-tabla-movimientos',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-movimientos.component.css',
  templateUrl: './tabla-movimientos.component.html',
})
export class TablaMovimientosComponent {
  readonly vista = input.required<VistaMovimientos>();
  readonly trabajadores = input.required<TrabajadorMovimientosFila[]>();
  readonly movimientos = input.required<readonly MovimientoVista[]>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeRegistrar = input(false);
  readonly periodo = input('');
  readonly vistaCambia = output<VistaMovimientos>();
  readonly recargar = output<void>();
  readonly registrar = output<readonly number[]>();
  readonly importar = output<void>();
  readonly verTrabajador = output<number>();
  readonly verMovimiento = output<MovimientoVista>();

  readonly ojo = Eye;
  readonly mas = Plus;
  readonly subir = Upload;
  readonly columnasTrabajador = COLUMNAS_TRABAJADOR;
  readonly tamanos = [10, 20, 30, 50];

  readonly filtrosTrabajador = computed(() => filtrosTrabajador(this.trabajadores()));
  private readonly porVista = computed(() => ({
    mes: movimientosDeVista(this.movimientos(), 'mes'),
    repiten: movimientosDeVista(this.movimientos(), 'repiten'),
    ausencias: movimientosDeVista(this.movimientos(), 'ausencias'),
  }));
  readonly pestanas = computed((): GridPestana<VistaMovimientos>[] => {
    const { mes, repiten, ausencias } = this.porVista();
    return [
      { id: 'trabajador', label: 'Por trabajador', count: this.trabajadores().length },
      { id: 'mes', label: 'Del mes', count: mes.length },
      { id: 'repiten', label: 'Se repiten', count: repiten.length },
      { id: 'ausencias', label: 'Ausencias', count: ausencias.length },
    ];
  });
  /** La grilla recuerda columnas y filtros por pestaña: al cambiar se crea otra. */
  readonly vistasMovimiento = computed(() => {
    const vista = this.vista();
    if (vista === 'trabajador') return [];
    const [titulo, descripcion] = VACIOS[vista];
    return [
      {
        id: vista,
        columnas: columnasMovimiento(vista),
        filas: this.porVista()[vista],
        filtros: filtrosMovimiento(this.porVista()[vista]),
        titulo,
        descripcion,
      },
    ];
  });

  readonly accionesMasivas = computed((): DataGridBulkActionOption[] =>
    this.puedeRegistrar()
      ? [
          {
            id: 'registrar',
            label: 'Registrar para los seleccionados',
            tone: 'info',
            skipConfirm: true,
          },
        ]
      : [],
  );

  readonly porPersona = (_: number, fila: TrabajadorMovimientosFila) => fila.idPersona;
  readonly porClave = (_: number, fila: MovimientoVista) => fila.clave;
  readonly noSeleccionable = (fila: TrabajadorMovimientosFila) => fila.fichaIncompleta;

  tonoTrabajador(fila: TrabajadorMovimientosFila): EstadoTono {
    return TONOS_TRABAJADOR[fila.estado];
  }

  registrarSeleccion(evento: DataGridBulkActionEvent<TrabajadorMovimientosFila>): void {
    this.registrar.emit(evento.rows.map((fila) => fila.idPersona));
  }

  /** «Camila Araya Pino, cada mes, sin término»: segunda línea en móvil. */
  resumen(movimiento: MovimientoVista): string {
    const { persona, detalle } = movimiento;
    return detalle ? `${persona}, ${detalle[0].toLowerCase()}${detalle.slice(1)}` : persona;
  }

  exportar<T extends object>(evento: DataGridExportEvent<T>, nombre: string): void {
    const columnas = evento.columns.filter((columna) => columna.field);
    descargarCsv(`movimientos-${nombre}-${this.periodo()}.csv`, [
      columnas.map((columna) => columna.header),
      ...evento.rows.map((fila, indice) =>
        columnas.map((columna) => {
          const valor = columna.field ? fila[columna.field] : '';
          return String(columna.format ? columna.format(valor, fila, indice) : (valor ?? ''));
        }),
      ),
    ]);
  }
}
