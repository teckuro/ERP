import { mensajeErrorAccion } from '../../../../../../../core/errors/erp-supabase-user-message';
/**
 * Modal "Agregar trabajadores" — F07 paginación servidor.
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  type DataGridBulkActionEvent,
  type DataGridBulkActionOption,
  type DataGridServerQuery,
} from '../../../../../../../shared/components/ui/data-grid';
import { PanelLateralComponent } from '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type {
  FiltroTrabajadoresElegiblesNomina,
  ResumenTrabajadoresElegiblesNomina,
} from '../../../../../models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import {
  COLUMNAS_INCLUIR_TRABAJADORES,
  FILTROS_INCLUIR_TRABAJADORES,
  PERSISTENCIA_PICKER_TRABAJADORES,
  filtroTrabajadoresElegiblesDesdeGrid,
  type FilaTrabajadorElegible,
} from '../../../../presenters/nomina-incluir-trabajadores.presenter';

const RESUMEN_VACIO: ResumenTrabajadoresElegiblesNomina = {
  totalActivos: 0,
  elegibles: 0,
  yaEnNomina: 0,
};

import { rutConPuntos } from '../../../../../../../shared/dominio/rut';

@Component({
  selector: 'app-nomina-mensual-v2-modal-incluir-trabajadores',
  standalone: true,
  imports: [DataGridCellDirective, DataGridComponent, EstadoFilaComponent, PanelLateralComponent],
  templateUrl: './nomina-mensual-v2-modal-incluir-trabajadores.component.html',
  styleUrl: './nomina-mensual-v2-modal-incluir-trabajadores.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2ModalIncluirTrabajadoresComponent {
  readonly rutConPuntos = rutConPuntos;
  private readonly servicio = inject(NominaPeriodoService);

  readonly nominaPeriodoId = input<string | null>(null);

  /** Se están agregando los elegidos: no se cierra ni se repite. */
  readonly aplicando = input(false);
  readonly errorInclusion = input<string | null>(null);

  readonly incluir = output<string[]>();
  readonly cerrar = output<void>();

  readonly columnas = COLUMNAS_INCLUIR_TRABAJADORES;
  readonly persistenceKey = PERSISTENCIA_PICKER_TRABAJADORES;
  readonly accionesMasivas: DataGridBulkActionOption[] = [
    {
      id: 'incluir-en-nomina',
      label: 'Incluir seleccionados',
      tone: 'success',
      confirmLabel: 'Incluir en la nómina',
      confirmTitle: 'Incluir trabajadores',
      confirmMessage:
        'Los trabajadores seleccionados se agregarán a la nómina de este mes.',
    },
  ];

  readonly cargando = signal(true);
  readonly errorMensaje = signal<string | null>(null);
  readonly filas = signal<FilaTrabajadorElegible[]>([]);
  readonly totalFiltrado = signal(0);
  readonly resumen = signal<ResumenTrabajadoresElegiblesNomina>(RESUMEN_VACIO);
  readonly filtro = signal<FiltroTrabajadoresElegiblesNomina>({});
  readonly pagina = signal(1);
  readonly pageSize = signal(50);

  readonly subtitulo = computed(() => {
    const { elegibles, yaEnNomina } = this.resumen();
    return `${elegibles} por agregar, ${yaEnNomina} ya en la nómina`;
  });
  readonly filtros = computed(() => FILTROS_INCLUIR_TRABAJADORES([]));
  /** Bloquea la casilla de quienes ya están en la dotación del período. */
  readonly filaSeleccionBloqueada = (fila: FilaTrabajadorElegible): boolean => fila.yaEnNomina;

  /** Descarta respuestas de cargas anteriores que llegan tarde. */
  private secuenciaCarga = 0;

  constructor() {
    effect(() => {
      const id = this.nominaPeriodoId();
      if (!id) return;
      this.pagina.set(1);
      this.filtro.set({});
      untracked(() => void this.cargar(true));
    });
  }

  async cargar(refrescarResumen = false): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) {
      this.filas.set([]);
      this.totalFiltrado.set(0);
      this.resumen.set(RESUMEN_VACIO);
      return;
    }
    const secuencia = ++this.secuenciaCarga;
    this.cargando.set(true);
    this.errorMensaje.set(null);
    try {
      const paginacion = {
        page: this.pagina(),
        pageSize: this.pageSize(),
        total: 0,
      };
      const [listado, resumenActual] = await Promise.all([
        this.servicio.listarTrabajadoresElegiblesNomina(id, this.filtro(), paginacion),
        refrescarResumen
          ? this.servicio.obtenerResumenTrabajadoresElegibles(id)
          : Promise.resolve(this.resumen()),
      ]);
      if (refrescarResumen) {
        this.resumen.set(resumenActual);
      }
      if (secuencia !== this.secuenciaCarga) return;
      this.filas.set(listado.filas);
      this.totalFiltrado.set(listado.total);
    } catch (error) {
      this.errorMensaje.set(mensajeErrorAccion(error, 'cargar los trabajadores'));
      if (refrescarResumen) {
        this.resumen.set(RESUMEN_VACIO);
      }
      if (secuencia !== this.secuenciaCarga) return;
      this.filas.set([]);
      this.totalFiltrado.set(0);
    } finally {
      if (secuencia === this.secuenciaCarga) this.cargando.set(false);
    }
  }

  async manejarConsultaServidor(consulta: DataGridServerQuery): Promise<void> {
    this.pagina.set(consulta.page);
    this.pageSize.set(consulta.pageSize);
    this.filtro.set(filtroTrabajadoresElegiblesDesdeGrid(consulta.filterValues));
    await this.cargar(false);
  }

  trackFila = (_index: number, fila: FilaTrabajadorElegible) => fila.id;

  manejarAccionMasiva(evento: DataGridBulkActionEvent<FilaTrabajadorElegible>): void {
    if (evento.action !== 'incluir-en-nomina') return;
    const ids = evento.rows
      .filter((fila) => !fila.yaEnNomina)
      .map((fila) => fila.id);
    if (ids.length === 0) return;
    this.incluir.emit(ids);
  }

  cerrarPicker(): void {
    if (this.aplicando()) return;
    this.cerrar.emit();
  }
}
