/**
 * Paso Movimientos — Unificación de los 3 tabs (Configurados / Manuales / Omitidos)
 * en una sola grilla por trabajador con detalle en un panel lateral.
 *
 * Principio rector de la feature: "trabajo por excepción · el usuario NO
 * revisa todos los trabajadores". Por eso la fila principal agrega por
 * trabajador (subtotales $ haberes / $ descuentos + contadores ausencias /
 * informativos) y los conceptos quedan en el panel.
 *
 * Idempotencia: `NominaPeriodoService.aplicarRecurrentesANomina` (y su
 * variante por trabajador) respetan la clave (nómina, persona, recurrente,
 * tipo) y NO reaplican omitidos.
 */

import { CommonModule } from '@angular/common';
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
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { Eye, ListPlus, X as XIcon } from 'lucide-angular/src/icons';

import type {
  FilaTrabajadorMovimientos,
  FiltroMovimientosPorTrabajador,
  ItemMovimientoTrabajador,
  MovimientoCategoria,
  MovimientoTipo,
  ResumenMovimientosNomina,
} from '../../../../../models/movimiento-nomina.models';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import type { FilaTrabajadorNominaResumen } from '../../../../../models/nomina-periodo.models';
import type { ConceptoListado } from '../../../../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import { HaberesDescuentosService } from '../../../../../../haberes-descuentos/services/haberes-descuentos.service';
import type {
  PasoNominaPort,
  ResultadoAvancePaso,
} from '../../facade/nomina-mensual-v2-navegacion';
import {
  DataGridCellDirective,
  DataGridComponent,
  type DataGridServerQuery,
} from '../../../../../../../shared/components/ui/data-grid';
import { MessageBoxComponent } from '../../../../../../../shared/components/ui/feedback/message-box/message-box.component';
import { WorkspaceLoadingComponent } from '../../../../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import {
  NominaMensualV2ModalSeleccionConceptoComponent,
  type SeleccionConceptoManualEvento,
} from '../nomina-mensual-v2-modal-seleccion-concepto/nomina-mensual-v2-modal-seleccion-concepto.component';
import { etiquetaCategoriaMovimientoManual } from '../../../../presenters/nomina-seleccion-concepto-manual.presenter';
import {
  COLUMNAS_MOVIMIENTOS_POR_TRABAJADOR,
  FILTROS_MOVIMIENTOS_POR_TRABAJADOR,
  filtroMovimientosDesdeGrid,
  itemAdmiteEliminacion,
  PERSISTENCIA_GRILLA_MOVIMIENTOS_POR_TRABAJADOR,
  statsDesdeResumenMovimientos,
  type StatsMovimientosPorTrabajador,
} from '../../../../presenters/nomina-movimientos-por-trabajador.presenter';
import { formatearClp } from '../../../../../../../shared/dominio/moneda';
import { PuedeEscribirDirective } from '../../../../../../../core/auth/puede-escribir.directive';
import {
  NominaMensualV2PasoMarcoComponent,
  type PasoMetrica,
} from '../nomina-mensual-v2-paso-marco/nomina-mensual-v2-paso-marco.component';
import { ButtonComponent } from '../../../../../../../shared/components/ui/primitives/button.component';

import { NominaMensualV2PasoDetalleComponent } from '../nomina-mensual-v2-paso-detalle/nomina-mensual-v2-paso-detalle.component';
import {
  NominaMensualV2DetalleMovimientosComponent,
  type SolicitudItemMovimiento,
} from '../nomina-mensual-v2-detalle-movimientos/nomina-mensual-v2-detalle-movimientos.component';

interface BorradorManual {
  trabajadorId: string;
  tipo: MovimientoTipo;
  categoria: MovimientoCategoria;
  /** F08: concepto del catálogo (obligatorio para haber/descuento). */
  conceptoId?: number;
  monto?: number;
  glosa?: string;
}

const BORRADOR_MANUAL_INICIAL: BorradorManual = {
  trabajadorId: '',
  tipo: '',
  categoria: 'haber',
};

const RESUMEN_MOVIMIENTOS_VACIO: ResumenMovimientosNomina = {
  trabajadoresConMovimientos: 0,
  trabajadoresConPendientes: 0,
  totalHaberes: 0,
  totalDescuentos: 0,
  totalPendientes: 0,
  totalAplicados: 0,
};

@Component({
  selector: 'app-nomina-mensual-v2-paso-movimientos',
  standalone: true,
  imports: [
    PuedeEscribirDirective,
    NominaMensualV2PasoMarcoComponent,
    NominaMensualV2PasoDetalleComponent,
    NominaMensualV2DetalleMovimientosComponent,
    ButtonComponent,
    CommonModule,
    FormsModule,
    DataGridComponent,
    DataGridCellDirective,
    MessageBoxComponent,
    WorkspaceLoadingComponent,
    NominaMensualV2ModalSeleccionConceptoComponent,
    LucideAngularModule,
  ],
  templateUrl: './nomina-mensual-v2-paso-movimientos.component.html',
  styleUrl: './nomina-mensual-v2-paso-movimientos.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoMovimientosComponent implements PasoNominaPort {
  readonly closeIcon = XIcon;
  readonly iconoVer = Eye;
  readonly iconoCargar = ListPlus;

  private readonly servicio = inject(NominaPeriodoService);
  private readonly haberesDescuentos = inject(HaberesDescuentosService);

  readonly nominaPeriodoId = input<string | null>(null);
  /** Primer día del rango legal de la nómina — vigencia del catálogo asignable. */
  readonly fechaInicioNomina = input<string | null>(null);
  readonly preparacionExterna = input(false);

  readonly loading = signal(false);
  /** Hay una acción de cambio masivo en curso (cargar pendientes globales). */
  readonly aplicando = signal(false);
  /** Hay una acción de cambio en curso para un trabajador o item específico. */
  readonly trabajos = signal<Set<string>>(new Set());
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);

  /** Filas agrupadas por trabajador (página actual, agregadas en servidor). */
  readonly filasTrabajadores = signal<FilaTrabajadorMovimientos[]>([]);
  /** Total de trabajadores del filtro vigente (paginación servidor). */
  readonly totalFiltrado = signal(0);
  /** Stats globales desde RPC (independientes de la página visible). */
  readonly resumen = signal<ResumenMovimientosNomina>(RESUMEN_MOVIMIENTOS_VACIO);
  /** Filtro vigente traducido desde la grilla (server-side). */
  readonly filtro = signal<FiltroMovimientosPorTrabajador>({});
  readonly pagina = signal(1);
  readonly pageSize = signal(25);
  /** Trabajadores de la dotación (alimenta el modal manual). */
  readonly trabajadores = signal<FilaTrabajadorNominaResumen[]>([]);
  /** Búsqueda incremental del search del modal manual. */
  readonly busquedaTrabajador = signal('');
  readonly buscandoTrabajadores = signal(false);
  private secuenciaBusquedaTrabajador = 0;

  /** Modal manual. */
  readonly modalManualAbierto = signal(false);
  /** Modal secundario: catálogo de concepto + categoría. */
  readonly modalConceptoAbierto = signal(false);
  readonly borradorManual = signal<BorradorManual>({ ...BORRADOR_MANUAL_INICIAL });
  /** F08: catálogo de conceptos asignables (selector del modal manual). */
  readonly conceptosCatalogo = signal<ConceptoListado[]>([]);
  readonly cargandoConceptos = signal(false);
  readonly conceptoSeleccionado = computed(() => {
    const conceptoId = this.borradorManual().conceptoId;
    if (conceptoId == null) return null;
    return this.conceptosCatalogo().find((c) => c.idConcepto === conceptoId) ?? null;
  });
  readonly resumenConceptoManual = computed(() => {
    const borrador = this.borradorManual();
    const concepto = this.conceptoSeleccionado();
    if (concepto) {
      return {
        nombre: `${concepto.nombre} (${concepto.codigo})`,
        categoriaEtiqueta: etiquetaCategoriaMovimientoManual(borrador.categoria),
      };
    }
    if (borrador.categoria === 'ausencia' && borrador.tipo === 'AUSENCIA') {
      return {
        nombre: 'Ausencia del período',
        categoriaEtiqueta: etiquetaCategoriaMovimientoManual('ausencia'),
      };
    }
    if (borrador.categoria === 'informativo' && borrador.tipo === 'INFORMATIVO') {
      return {
        nombre: 'Informativo del período',
        categoriaEtiqueta: etiquetaCategoriaMovimientoManual('informativo'),
      };
    }
    return null;
  });
  /** La categoría del borrador exige concepto de catálogo. */
  readonly categoriaRequiereConcepto = computed(() => {
    const categoria = this.borradorManual().categoria;
    return categoria === 'haber' || categoria === 'descuento';
  });
  readonly puedeGuardarManual = computed(() => {
    const b = this.borradorManual();
    if (!b.trabajadorId) return false;
    if (this.categoriaRequiereConcepto()) return b.conceptoId != null;
    return Boolean(b.tipo);
  });
  /**
   * Ficha del trabajador con el que se abrió el modal desde una fila. Cuando
   * está presente la UI muestra una ficha fija (nombre + RUT + cargo) en
   * lugar del buscador + select, evitando que el usuario re-busque al
   * trabajador del que viene clickeando. `null` cuando el modal se abre desde
   * el CTA global (sin contexto).
   */
  readonly trabajadorPreseleccionadoModal = signal<{
    trabajadorId: string;
    nombre: string;
    rut: string;
    cargo?: string;
    centroCosto?: string;
  } | null>(null);

  // -- Presenter / grilla unificada -----------------------------------------

  readonly columnasGrilla = COLUMNAS_MOVIMIENTOS_POR_TRABAJADOR;
  readonly filtrosGrilla = computed(() =>
    FILTROS_MOVIMIENTOS_POR_TRABAJADOR(this.filasTrabajadores()),
  );
  readonly persistenciaGrilla = PERSISTENCIA_GRILLA_MOVIMIENTOS_POR_TRABAJADOR;
  readonly statsGlobales = computed<StatsMovimientosPorTrabajador>(() =>
    statsDesdeResumenMovimientos(this.resumen()),
  );

  readonly metricas = computed<PasoMetrica[]>(() => {
    const s = this.statsGlobales();
    return [
      { id: 'con-movimientos', valor: s.trabajadoresConMovimientos, etiqueta: 'con movimientos' },
      {
        id: 'pendientes',
        valor: s.trabajadoresConPendientes,
        etiqueta: 'con pendientes',
        tono: 'revisar',
        ocultarEnCero: true,
      },
      { id: 'haberes', valor: formatearClp(s.totalHaberes), etiqueta: 'en haberes' },
      { id: 'descuentos', valor: formatearClp(s.totalDescuentos), etiqueta: 'en descuentos' },
    ];
  });

  /** TrackBy estable por trabajador. */
  readonly trackByTrabajador = (
    _index: number,
    fila: FilaTrabajadorMovimientos,
  ): string => fila.trabajadorId;
  readonly itemAdmiteEliminacion = itemAdmiteEliminacion;

  /** Hay al menos un pendiente global → CTA "Cargar pendientes" habilitado. */
  readonly hayPendientesGlobales = computed(() => this.statsGlobales().totalPendientes > 0);

  /** El paso queda válido cuando hay al menos un movimiento aplicado (global, no por página). */
  readonly puedeAvanzar = computed(() => this.resumen().totalAplicados > 0);

  /** Identidades para fallback en mensajes (compatibilidad con specs previos). */
  private readonly identidadesTrabajador = new Map<
    string,
    { nombre: string; rut: string }
  >();

  /** Trabajadores cuyos items se están consultando. */
  readonly itemsCargando = signal<Set<string>>(new Set());

  /** Trabajador abierto en el panel lateral. */
  readonly trabajadorDetalle = signal<string | null>(null);
  readonly filaDetalle = computed(
    () => this.filasTrabajadores().find((f) => f.trabajadorId === this.trabajadorDetalle()) ?? null,
  );
  readonly subtituloDetalle = computed(() => {
    const fila = this.filaDetalle();
    return [fila?.rut, fila?.cargo, fila?.centroCosto].filter(Boolean).join(' · ');
  });
  readonly cargandoDetalle = computed(() => this.filaDetalle()?.itemsCargados === false);

  /** Descarta respuestas de cargas anteriores que llegan tarde. */
  private secuenciaCarga = 0;

  constructor() {
    effect(() => {
      const id = this.nominaPeriodoId();
      if (id) {
        this.pagina.set(1);
        this.filtro.set({});
        this.cerrarDetalle();
        untracked(() => void this.cargar(true));
      }
    });
  }

  private sincronizarIdentidades(filas: FilaTrabajadorNominaResumen[]): void {
    for (const fila of filas) {
      this.identidadesTrabajador.set(fila.trabajadorId, {
        nombre: fila.nombre,
        rut: fila.rut,
      });
    }
  }

  nombreTrabajador(trabajadorId: string): string {
    return this.identidadesTrabajador.get(trabajadorId)?.nombre ?? 'Trabajador sin identificar';
  }

  rutTrabajador(trabajadorId: string): string {
    return this.identidadesTrabajador.get(trabajadorId)?.rut ?? '';
  }

  async cargar(refrescarResumen = true): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    const secuencia = ++this.secuenciaCarga;
    this.loading.set(true);
    this.error.set(null);
    try {
      const paginacion = { page: this.pagina(), pageSize: this.pageSize(), total: 0 };
      const [pagina, resumen] = await Promise.all([
        this.servicio.filtrarMovimientosPorTrabajador(id, this.filtro(), paginacion),
        refrescarResumen
          ? this.servicio.obtenerResumenMovimientos(id)
          : Promise.resolve(this.resumen()),
      ]);
      if (refrescarResumen) {
        this.resumen.set(resumen);
      }
      if (secuencia !== this.secuenciaCarga) return;
      this.filasTrabajadores.set(pagina.filas);
      this.totalFiltrado.set(pagina.total);
      this.sincronizarIdentidadesDesdeFilas(pagina.filas);
      await this.rehidratarDetalle();
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible cargar los movimientos: ${mensaje}`);
    } finally {
      if (secuencia === this.secuenciaCarga) this.loading.set(false);
    }
  }

  async manejarConsultaServidor(consulta: DataGridServerQuery): Promise<void> {
    this.pagina.set(consulta.page);
    this.pageSize.set(consulta.pageSize);
    this.filtro.set(filtroMovimientosDesdeGrid(consulta.filterValues));
    await this.cargar(false);
  }

  // -- Detalle lateral: items bajo demanda (BKL-02) ---------------------------

  async abrirDetalle(fila: FilaTrabajadorMovimientos): Promise<void> {
    this.trabajadorDetalle.set(fila.trabajadorId);
    await this.rehidratarDetalle();
  }

  cerrarDetalle(): void {
    this.trabajadorDetalle.set(null);
  }

  resolverSolicitudItem({ accion, item }: SolicitudItemMovimiento): Promise<void> {
    switch (accion) {
      case 'cargar':
        return this.cargarItem(item, this.trabajadorDetalle() ?? '');
      case 'omitir':
        return this.omitirItem(item);
      case 'reaplicar':
        return this.reaplicarItem(item);
      case 'eliminar':
        return this.eliminarItemManual(item);
    }
  }

  private async cargarItemsDeFila(trabajadorId: string): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    this.itemsCargando.update((s) => new Set(s).add(trabajadorId));
    try {
      const items = await this.servicio.listarItemsMovimientosDeTrabajador(id, trabajadorId);
      this.filasTrabajadores.update((filas) =>
        filas.map((fila) =>
          fila.trabajadorId === trabajadorId
            ? { ...fila, items, itemsCargados: true }
            : fila,
        ),
      );
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible cargar el detalle del trabajador: ${mensaje}`);
      this.cerrarDetalle();
    } finally {
      this.itemsCargando.update((s) => {
        const nuevo = new Set(s);
        nuevo.delete(trabajadorId);
        return nuevo;
      });
    }
  }

  /** Consulta los items del trabajador abierto; si salió de la página, cierra el panel. */
  private async rehidratarDetalle(): Promise<void> {
    const fila = this.filaDetalle();
    if (!fila) {
      this.cerrarDetalle();
      return;
    }
    if (fila.itemsCargados !== false) return;
    await this.cargarItemsDeFila(fila.trabajadorId);
  }

  private sincronizarIdentidadesDesdeFilas(filas: FilaTrabajadorMovimientos[]): void {
    for (const fila of filas) {
      this.identidadesTrabajador.set(fila.trabajadorId, {
        nombre: fila.nombre,
        rut: fila.rut,
      });
    }
  }

  // -- Acciones globales -----------------------------------------------------

  async cargarPendientesGlobales(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    this.aplicando.set(true);
    this.error.set(null);
    this.mensaje.set(null);
    try {
      const aplicados = await this.servicio.aplicarRecurrentesANomina(id);
      const nuevos = aplicados.filter((m) => m.estado === 'aplicado').length;
      this.mensaje.set(
        nuevos === 0
          ? 'No había pendientes por cargar.'
          : `Se cargaron ${nuevos} movimientos a la nómina.`,
      );
      await this.cargar();
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible cargar los pendientes: ${mensaje}`);
    } finally {
      this.aplicando.set(false);
    }
  }

  // -- Acciones por trabajador (acción masiva por fila) ----------------------

  async cargarPendientesDeTrabajador(trabajadorId: string): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    this.marcarTrabajoActivo(`tr:${trabajadorId}`);
    this.error.set(null);
    this.mensaje.set(null);
    try {
      const aplicados = await this.servicio.aplicarRecurrentesDeTrabajador(id, trabajadorId);
      this.mensaje.set(
        aplicados.length === 0
          ? 'No había pendientes para este trabajador.'
          : `Se cargaron ${aplicados.length} movimientos al trabajador.`,
      );
      await this.cargar();
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible cargar los pendientes del trabajador: ${mensaje}`);
    } finally {
      this.terminarTrabajoActivo(`tr:${trabajadorId}`);
    }
  }

  // -- Acciones por item (panel lateral) -----------------------------

  async cargarItem(item: ItemMovimientoTrabajador, trabajadorId: string): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    if (item.estado !== 'pendiente' || !item.recurrenteId) return;
    this.marcarTrabajoActivo(`item:${item.itemId}`);
    this.error.set(null);
    try {
      await this.servicio.aplicarRecurrenteIndividual(id, trabajadorId, item.recurrenteId);
      this.mensaje.set('Movimiento cargado a la nómina.');
      await this.cargar();
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible cargar el movimiento: ${mensaje}`);
    } finally {
      this.terminarTrabajoActivo(`item:${item.itemId}`);
    }
  }

  async omitirItem(item: ItemMovimientoTrabajador): Promise<void> {
    if (!item.movimientoNominaId) return;
    this.marcarTrabajoActivo(`item:${item.itemId}`);
    this.error.set(null);
    try {
      await this.servicio.omitirMovimiento(item.movimientoNominaId);
      this.mensaje.set('Movimiento omitido este mes.');
      await this.cargar();
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible omitir el movimiento: ${mensaje}`);
    } finally {
      this.terminarTrabajoActivo(`item:${item.itemId}`);
    }
  }

  async reaplicarItem(item: ItemMovimientoTrabajador): Promise<void> {
    if (!item.movimientoNominaId) return;
    this.marcarTrabajoActivo(`item:${item.itemId}`);
    this.error.set(null);
    try {
      await this.servicio.aplicarMovimiento(item.movimientoNominaId);
      this.mensaje.set('Movimiento reaplicado.');
      await this.cargar();
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible reaplicar el movimiento: ${mensaje}`);
    } finally {
      this.terminarTrabajoActivo(`item:${item.itemId}`);
    }
  }

  async eliminarItemManual(item: ItemMovimientoTrabajador): Promise<void> {
    if (!item.movimientoNominaId || !this.itemAdmiteEliminacion(item)) return;
    this.marcarTrabajoActivo(`item:${item.itemId}`);
    this.error.set(null);
    try {
      await this.servicio.eliminarMovimientoManual(item.movimientoNominaId);
      this.mensaje.set('Movimiento manual eliminado.');
      await this.cargar();
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible eliminar el movimiento: ${mensaje}`);
    } finally {
      this.terminarTrabajoActivo(`item:${item.itemId}`);
    }
  }

  // -- Estado "trabajos en curso" -------------------------------------------

  estaTrabajando(claveTrabajo: string): boolean {
    return this.trabajos().has(claveTrabajo);
  }

  estaCargandoTrabajador(trabajadorId: string): boolean {
    return this.estaTrabajando(`tr:${trabajadorId}`);
  }

  private marcarTrabajoActivo(clave: string): void {
    this.trabajos.update((s) => {
      const nuevo = new Set(s);
      nuevo.add(clave);
      return nuevo;
    });
  }

  private terminarTrabajoActivo(clave: string): void {
    this.trabajos.update((s) => {
      if (!s.has(clave)) return s;
      const nuevo = new Set(s);
      nuevo.delete(clave);
      return nuevo;
    });
  }

  // -- Banners (app-message-box) ---------------------------------------------

  descartarError(): void {
    this.error.set(null);
  }

  descartarMensaje(): void {
    this.mensaje.set(null);
  }

  // -- Modal manual ----------------------------------------------------------

  abrirModalManual(trabajadorIdPreseleccionado?: string): void {
    this.borradorManual.set({
      ...BORRADOR_MANUAL_INICIAL,
      trabajadorId: trabajadorIdPreseleccionado ?? '',
    });
    if (trabajadorIdPreseleccionado) {
      const ficha = this.resolverFichaTrabajador(trabajadorIdPreseleccionado);
      this.trabajadorPreseleccionadoModal.set(ficha);
    } else {
      this.trabajadorPreseleccionadoModal.set(null);
      // Sin preselección el select necesita opciones: primera página de la
      // dotación vía servidor (la búsqueda incremental refina después).
      if (this.trabajadores().length === 0) {
        void this.buscarTrabajadores('');
      }
    }
    void this.cargarConceptosCatalogo();
    this.error.set(null);
    this.modalManualAbierto.set(true);
  }

  private resolverFechaReferenciaConceptos(): Date {
    const fechaInicio = this.fechaInicioNomina()?.trim();
    if (fechaInicio) {
      const ref = new Date(`${fechaInicio}T12:00:00`);
      if (Number.isFinite(ref.getTime())) {
        return ref;
      }
    }
    return new Date();
  }

  private async cargarConceptosCatalogo(): Promise<void> {
    this.cargandoConceptos.set(true);
    try {
      this.conceptosCatalogo.set(
        await this.haberesDescuentos.listarConceptos(this.resolverFechaReferenciaConceptos()),
      );
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible cargar el catálogo de conceptos: ${mensaje}`);
    } finally {
      this.cargandoConceptos.set(false);
    }
  }

  cerrarModalManual(): void {
    this.modalManualAbierto.set(false);
    this.modalConceptoAbierto.set(false);
    this.busquedaTrabajador.set('');
    this.trabajadorPreseleccionadoModal.set(null);
  }

  abrirModalConcepto(): void {
    if (this.conceptosCatalogo().length === 0 && !this.cargandoConceptos()) {
      void this.cargarConceptosCatalogo();
    }
    this.modalConceptoAbierto.set(true);
  }

  cerrarModalConcepto(): void {
    this.modalConceptoAbierto.set(false);
  }

  confirmarConceptoDesdePicker(seleccion: SeleccionConceptoManualEvento): void {
    if (seleccion.origen === 'catalogo') {
      this.borradorManual.update((b) => ({
        ...b,
        conceptoId: seleccion.conceptoId,
        categoria: seleccion.categoria,
        tipo: seleccion.tipo,
      }));
    } else {
      this.borradorManual.update((b) => ({
        ...b,
        conceptoId: undefined,
        categoria: seleccion.categoria,
        tipo: seleccion.tipo,
      }));
    }
    this.modalConceptoAbierto.set(false);
  }

  private resolverFichaTrabajador(trabajadorId: string): {
    trabajadorId: string;
    nombre: string;
    rut: string;
    cargo?: string;
    centroCosto?: string;
  } {
    const dotacion = this.trabajadores().find((t) => t.trabajadorId === trabajadorId);
    if (dotacion) {
      return {
        trabajadorId,
        nombre: dotacion.nombre,
        rut: dotacion.rut,
        cargo: dotacion.cargo,
        centroCosto: dotacion.centroCosto,
      };
    }
    const filaGrilla = this.filasTrabajadores().find((f) => f.trabajadorId === trabajadorId);
    if (filaGrilla) {
      return {
        trabajadorId,
        nombre: filaGrilla.nombre,
        rut: filaGrilla.rut,
        cargo: filaGrilla.cargo,
        centroCosto: filaGrilla.centroCosto,
      };
    }
    return {
      trabajadorId,
      nombre: this.nombreTrabajador(trabajadorId),
      rut: this.rutTrabajador(trabajadorId),
    };
  }

  async crearMovimientoManual(): Promise<void> {
    const id = this.nominaPeriodoId();
    const borrador = this.borradorManual();
    if (!id || !this.puedeGuardarManual()) return;
    this.aplicando.set(true);
    this.error.set(null);
    try {
      await this.servicio.agregarMovimientoManual({
        nominaPeriodoId: id,
        trabajadorId: borrador.trabajadorId,
        tipo: borrador.tipo,
        categoria: borrador.categoria,
        conceptoId: borrador.conceptoId,
        monto: borrador.monto,
        estado: 'aplicado',
        glosa: borrador.glosa,
      });
      this.mensaje.set('Movimiento manual agregado.');
      this.cerrarModalManual();
      await this.cargar();
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error desconocido';
      this.error.set(`No fue posible agregar el movimiento: ${mensaje}`);
    } finally {
      this.aplicando.set(false);
    }
  }

  actualizarTrabajadorManual(valor: string): void {
    this.borradorManual.update((b) => ({ ...b, trabajadorId: valor.trim() }));
  }

  async buscarTrabajadores(valor: string): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;

    const busqueda = valor.trim();
    const secuencia = ++this.secuenciaBusquedaTrabajador;
    this.busquedaTrabajador.set(valor);
    this.buscandoTrabajadores.set(true);
    try {
      const pagina = await this.servicio.filtrarDotacion(
        id,
        busqueda ? { busqueda } : {},
        { page: 1, pageSize: 50, total: 0 },
      );
      if (secuencia === this.secuenciaBusquedaTrabajador) {
        this.trabajadores.set(pagina.filas);
        this.sincronizarIdentidades(pagina.filas);
      }
    } catch (error) {
      if (secuencia === this.secuenciaBusquedaTrabajador) {
        const mensaje = error instanceof Error ? error.message : 'Error desconocido';
        this.error.set(`No fue posible buscar trabajadores: ${mensaje}`);
      }
    } finally {
      if (secuencia === this.secuenciaBusquedaTrabajador) {
        this.buscandoTrabajadores.set(false);
      }
    }
  }

  actualizarTipoManual(valor: MovimientoTipo): void {
    this.borradorManual.update((b) => ({ ...b, tipo: valor }));
  }

  limpiarConceptoManual(): void {
    this.borradorManual.update((b) => ({
      ...b,
      conceptoId: undefined,
      tipo: '',
      categoria: 'haber',
    }));
  }

  actualizarMontoManual(valor: number | null): void {
    this.borradorManual.update((b) => ({ ...b, monto: valor ?? undefined }));
  }

  actualizarGlosaManual(valor: string): void {
    this.borradorManual.update((b) => ({ ...b, glosa: valor.trim() || undefined }));
  }

  // -- Navegación ------------------------------------------------------------

  puedeContinuar(): ResultadoAvancePaso {
    if (this.loading()) {
      return { ok: false, razon: 'Cargando los movimientos.' };
    }
    if (this.aplicando()) {
      return { ok: false, razon: 'Hay movimientos aplicándose.' };
    }
    if (!this.puedeAvanzar()) {
      return {
        ok: false,
        razon: 'Cargue al menos un movimiento configurado o agregue uno manual antes de continuar.',
      };
    }
    return { ok: true };
  }

  async avanzar(): Promise<ResultadoAvancePaso> {
    return this.puedeContinuar();
  }
}
