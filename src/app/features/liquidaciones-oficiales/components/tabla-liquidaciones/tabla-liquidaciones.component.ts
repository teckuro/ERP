import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Check, CreditCard, Eye, LucideAngularModule, Printer, RotateCcw } from 'lucide-angular';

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
} from '../../../../shared/components/ui/data-grid';
import { descargarCsv } from '../../../../shared/dominio/csv';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type {
  AccionLiquidacion,
  EstadoLiquidacionVista,
  LiquidacionFila,
  VistaLiquidaciones,
} from '../../models/liquidacion-vista.model';
import {
  accionSiguiente,
  liquidacionesDeVista,
  plural,
  totalLiquido,
  type MesSinLiquidaciones,
} from '../../presenters/liquidaciones-vista.presenter';
import { COLUMNAS_LIQUIDACIONES, filtrosLiquidaciones } from './columnas-liquidaciones';

const TONOS: Readonly<Record<EstadoLiquidacionVista, EstadoTono>> = {
  autorizar: 'pendiente',
  rectificar: 'pendiente',
  pagar: 'curso',
  pagada: 'listo',
};

const ACCIONES = {
  autorizar: { titulo: 'Autorizar', icono: Check },
  registrar_pago: { titulo: 'Registrar pago', icono: CreditCard },
  rectificar_nomina: { titulo: 'Rectificar la nómina', icono: RotateCcw },
} as const;

export interface NominaDelMes {
  id: string;
  etiqueta: string;
}

export interface PedidoLiquidaciones {
  accion: AccionLiquidacion | 'imprimir';
  filas: readonly LiquidacionFila[];
}

/** Liquidaciones de un mes: qué falta autorizar, qué falta pagar y cuánto recibe cada persona. */
@Component({
  selector: 'app-tabla-liquidaciones',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-liquidaciones.component.css',
  templateUrl: './tabla-liquidaciones.component.html',
})
export class TablaLiquidacionesComponent {
  readonly filas = input.required<LiquidacionFila[]>();
  readonly vista = input.required<VistaLiquidaciones>();
  readonly periodo = input('');
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEscribir = input(false);
  /** Por qué el mes no tiene nada que mostrar y a dónde lleva el botón. */
  readonly vacio = input<MesSinLiquidaciones | null>(null);
  /** Nóminas del mes que se ve; el selector aparece solo si hay más de una. */
  readonly nominas = input<readonly NominaDelMes[]>([]);
  readonly idNomina = input<string | null>(null);

  readonly vistaCambia = output<VistaLiquidaciones>();
  readonly nominaCambia = output<string>();
  readonly recargar = output<void>();
  readonly seguir = output<void>();
  readonly ver = output<LiquidacionFila>();
  readonly pedir = output<PedidoLiquidaciones>();

  readonly ojo = Eye;
  readonly impresora = Printer;
  readonly columnas = COLUMNAS_LIQUIDACIONES;
  readonly tamanos = [10, 20, 30, 50];

  readonly visibles = computed(() => liquidacionesDeVista(this.filas(), this.vista()));
  readonly filtros = computed(() => filtrosLiquidaciones(this.filas()));
  readonly pestanas = computed((): GridPestana<VistaLiquidaciones>[] => {
    const pagadas = this.filas().filter((fila) => fila.saldada).length;
    return [
      { id: 'todas', label: 'Todas', count: this.filas().length },
      { id: 'por-pagar', label: 'Por pagar', count: this.filas().length - pagadas },
      { id: 'pagadas', label: 'Pagadas', count: pagadas },
    ];
  });
  readonly textoVacio = computed(() => {
    const vacio = this.vacio();
    if (vacio) return vacio;
    if (this.filas().length === 0) {
      return {
        titulo: 'Esta nómina no tiene liquidaciones',
        descripcion: 'Vuelva a la nómina y complete su último paso para crearlas.',
      };
    }
    return this.vista() === 'por-pagar'
      ? { titulo: 'No queda nada por pagar', descripcion: 'Todos los pagos están registrados.' }
      : { titulo: 'Todavía no hay pagos', descripcion: 'Aquí aparecen las liquidaciones pagadas.' };
  });

  readonly porId = (_: number, fila: LiquidacionFila) => fila.id;
  readonly resumenSeleccion = (filas: LiquidacionFila[]) =>
    `${plural(filas.length, 'seleccionada', 'seleccionadas')}, ${formatearClp(totalLiquido(filas))}`;

  readonly accionesSeleccion = (filas: LiquidacionFila[]): DataGridBulkActionOption[] => {
    const autorizar = filas.filter((fila) => fila.estado === 'autorizar').length;
    const pagar = filas.filter((fila) => fila.estado === 'pagar' && !fila.saldada).length;
    const opcion = (id: string, label: string): DataGridBulkActionOption => ({
      id,
      label,
      tone: 'info',
      skipConfirm: true,
    });
    return [
      ...(this.puedeEscribir() && autorizar ? [opcion('autorizar', `Autorizar ${autorizar}`)] : []),
      ...(this.puedeEscribir() && pagar
        ? [opcion('registrar_pago', `Registrar ${plural(pagar, 'pago', 'pagos')}`)]
        : []),
      opcion('imprimir', 'Imprimir'),
    ];
  };

  tono(fila: LiquidacionFila): EstadoTono {
    return TONOS[fila.estadoVisible];
  }

  siguiente(fila: LiquidacionFila) {
    const accion = this.puedeEscribir() ? accionSiguiente(fila) : null;
    return accion ? { accion, ...ACCIONES[accion] } : null;
  }

  aplicarSeleccion({ action, rows }: DataGridBulkActionEvent<LiquidacionFila>): void {
    const estado = { autorizar: 'autorizar', registrar_pago: 'pagar' }[action];
    this.pedir.emit({
      accion: action as PedidoLiquidaciones['accion'],
      filas: estado
        ? rows.filter(
            (fila) => fila.estado === estado && !(action === 'registrar_pago' && fila.saldada),
          )
        : rows,
    });
  }

  exportar(evento: DataGridExportEvent<LiquidacionFila>): void {
    const columnas = evento.columns.filter((columna) => columna.id !== 'acciones');
    descargarCsv(`liquidaciones-${this.periodo()}.csv`, [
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
