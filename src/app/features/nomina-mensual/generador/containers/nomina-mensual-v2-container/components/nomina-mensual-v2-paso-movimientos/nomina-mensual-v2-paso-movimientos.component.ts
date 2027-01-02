import { mensajeErrorAccion } from '../../../../../../../core/errors/erp-supabase-user-message';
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
import { Eye, ListPlus, Plus } from 'lucide-angular/src/icons';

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
import { CamposAusenciaComponent } from '../../../../../novedades/components/campos-ausencia/campos-ausencia.component';
import type { FormularioMovimiento } from '../../../../../novedades/models/movimiento-vista.model';
import {
  formularioInicial,
  validarFormularioMovimiento,
} from '../../../../../novedades/rules/movimiento-registro.rules';
import { RegistroMovimientosService } from '../../../../../novedades/services/registro-movimientos.service';
import { AuthService } from '../../../../../../../core/auth/auth.service';
import { NovedadesMensualesService } from '../../../../../novedades/services/novedades-mensuales.service';
import { itemsDeRegistrados } from '../../../../../rules/movimientos-registrados.rules';
import type { ConceptoListado } from '../../../../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import { HaberesDescuentosService } from '../../../../../../haberes-descuentos/services/haberes-descuentos.service';
import type {
  AccionPaso,
  PasoNominaPort,
  ResultadoAvancePaso,
} from '../../facade/nomina-mensual-v2-navegacion';
import {
  DataGridCellDirective,
  AccionesFilaComponent,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type DataGridServerQuery,
} from '../../../../../../../shared/components/ui/data-grid';
import { MessageBoxComponent } from '../../../../../../../shared/components/ui/feedback/message-box/message-box.component';
import { AvisoBreveComponent } from '../../../../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { PanelLateralComponent } from '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
  type SearchSelectValue,
} from '../../../../../../../shared/components/ui/forms/search-select.component';
import { construirItemsPickerConceptoManual, opcionDeConcepto } from '../../../../presenters/nomina-seleccion-concepto-manual.presenter';
import {
  cargaDeFila,
  columnasMovimientosPorTrabajador,
  FILTROS_MOVIMIENTOS_POR_TRABAJADOR,
  filtroDePestanaMovimientos,
  filtroMovimientosDesdeGrid,
  itemAdmiteEliminacion,
  PERSISTENCIA_GRILLA_MOVIMIENTOS_POR_TRABAJADOR,
  pestanasMovimientos,
  statsDesdeResumenMovimientos,
  type PestanaMovimientosNomina,
  type StatsMovimientosPorTrabajador,
} from '../../../../presenters/nomina-movimientos-por-trabajador.presenter';
import { formatearClp } from '../../../../../../../shared/dominio/moneda';
import { PuedeEscribirDirective } from '../../../../../../../core/auth/puede-escribir.directive';
import { ErpPermisosRemuneracionesService } from '../../../../../../../core/auth/erp-permisos-remuneraciones.service';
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

/** Lo que entrega como máximo la consulta de dotación. */
const MAXIMO_POR_PAGINA = 200;

const RESUMEN_MOVIMIENTOS_VACIO: ResumenMovimientosNomina = {
  trabajadoresConMovimientos: 0,
  trabajadoresConPendientes: 0,
  totalHaberes: 0,
  totalDescuentos: 0,
  totalPendientes: 0,
  totalAplicados: 0,
};

import { rutConPuntos } from '../../../../../../../shared/dominio/rut';
import { IconoAccionComponent } from '../../../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

@Component({
  selector: 'app-nomina-mensual-v2-paso-movimientos',
  standalone: true,
  imports: [
    IconoAccionComponent,
    AccionesFilaComponent,
    AvisoBreveComponent,
    CamposAusenciaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    FormsModule,
    GridPestanasComponent,
    LucideAngularModule,
    MessageBoxComponent,
    NominaMensualV2DetalleMovimientosComponent,
    PanelLateralComponent,
    SearchSelectComponent,
  ],
  templateUrl: './nomina-mensual-v2-paso-movimientos.component.html',
  styleUrls: [
    '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../../../../../../empleados/components/form-empleado-shared.css',
    '../../paso-grilla.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoMovimientosComponent implements PasoNominaPort {
  readonly rutConPuntos = rutConPuntos;
  readonly formatearClp = formatearClp;
  readonly iconoVer = Eye;
  readonly iconoCargar = ListPlus;
  readonly iconoAgregar = Plus;

  private readonly servicio = inject(NominaPeriodoService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  readonly puedeEditarNominas = computed(
    () => this.permisos.permisosModulos()['nominas']?.editar ?? false,
  );
  private readonly haberesDescuentos = inject(HaberesDescuentosService);
  private readonly novedades = inject(NovedadesMensualesService);
  private readonly registro = inject(RegistroMovimientosService);
  private readonly auth = inject(AuthService);

  readonly nominaPeriodoId = input<string | null>(null);
  /** Primer día del rango legal de la nómina — vigencia del catálogo asignable. */
  readonly fechaInicioNomina = input<string | null>(null);
  /** Mes (`aaaa-mm`) de lo registrado en Movimientos; `null` si esta nómina no lo usa. */
  readonly periodoRegistrados = input<string | null>(null);
  readonly preparacionExterna = input(false);
  readonly nominaCabeceraCambiada = output<void>();

  readonly loading = signal(false);
  /** Hay una acción de cambio masivo en curso (cargar pendientes globales). */
  readonly aplicando = signal(false);
  /** Hay una acción de cambio en curso para un trabajador o item específico. */
  readonly trabajos = signal<Set<string>>(new Set());
  /** Falló la lista: se resuelve recargando. */
  readonly errorCarga = signal<string | null>(null);
  /** Falló una acción: se avisa y la lista sigue igual. */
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
  readonly pestana = signal<PestanaMovimientosNomina>('todos');
  readonly pestanas = computed(() => pestanasMovimientos(this.resumen()));
  private readonly filtroVigente = computed(() =>
    filtroDePestanaMovimientos(this.pestana(), this.filtro()),
  );
  /** Sin filtros, el total del mes es el de la nómina. */
  readonly totalesCompletos = computed(() => Object.keys(this.filtroVigente()).length === 0);
  readonly pagina = signal(1);
  readonly pageSize = signal(25);
  /** Trabajadores de la dotación (alimenta el modal manual). */
  readonly trabajadores = signal<FilaTrabajadorNominaResumen[]>([]);
  readonly buscandoTrabajadores = signal(false);

  /** Modal manual. */
  readonly modalManualAbierto = signal(false);
  /** El error del formulario se muestra dentro del panel. */
  readonly errorManual = signal<string | null>(null);
  readonly borradorManual = signal<BorradorManual>({ ...BORRADOR_MANUAL_INICIAL });
  /** F08: catálogo de conceptos asignables (selector del modal manual). */
  readonly conceptosCatalogo = signal<ConceptoListado[]>([]);
  readonly cargandoConceptos = signal(false);
  /** Una ausencia se guarda en Movimientos: un anticipo no la usa y hace falta poder escribir ahí. */
  private readonly puedeRegistrarAusencia = computed(
    () =>
      this.periodoRegistrados() !== null &&
      (this.permisos.permisosModulos()['movimientos']?.editar ?? false),
  );
  private readonly itemsConcepto = computed(() =>
    construirItemsPickerConceptoManual(this.conceptosCatalogo(), this.puedeRegistrarAusencia()),
  );
  readonly opcionesConcepto = computed<SearchSelectOption[]>(() =>
    this.itemsConcepto().map(opcionDeConcepto),
  );
  /** Id de la opción elegida en «Concepto»; `null` sin elegir. */
  readonly conceptoElegido = signal<string | null>(null);
  readonly opcionesTrabajador = computed<SearchSelectOption[]>(() =>
    this.trabajadores().map((fila) => ({
      value: fila.trabajadorId,
      label: fila.nombre,
      description: fila.rut,
    })),
  );
  readonly esAusencia = computed(() => this.borradorManual().categoria === 'ausencia');
  readonly esInformativo = computed(() => this.borradorManual().categoria === 'informativo');
  readonly ausencia = signal<FormularioMovimiento>(formularioInicial('ausencia', ''));
  /** Se muestran al intentar guardar, no mientras se completa. */
  readonly intentoAusencia = signal(false);
  private readonly faltasAusencia = computed(() =>
    validarFormularioMovimiento(
      { ...this.ausencia(), personas: [Number(this.borradorManual().trabajadorId)] },
      this.periodoRegistrados() ?? '',
    ),
  );
  readonly erroresAusencia = computed(() =>
    this.intentoAusencia() ? this.faltasAusencia() : {},
  );
  /** La categoría del borrador exige concepto de catálogo. */
  readonly categoriaRequiereConcepto = computed(() => {
    const categoria = this.borradorManual().categoria;
    return categoria === 'haber' || categoria === 'descuento';
  });
  readonly manualConCambios = computed(() => {
    const { trabajadorId, monto, glosa } = this.borradorManual();
    return (
      trabajadorId !== (this.trabajadorPreseleccionadoModal()?.trabajadorId ?? '') ||
      this.conceptoElegido() !== null ||
      monto !== BORRADOR_MANUAL_INICIAL.monto ||
      !!glosa?.trim()
    );
  });
  readonly puedeGuardarManual = computed(() => {
    const b = this.borradorManual();
    if (!b.trabajadorId) return false;
    if (this.categoriaRequiereConcepto()) return b.conceptoId != null && (b.monto ?? 0) > 0;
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

  readonly columnasGrilla = computed(() => columnasMovimientosPorTrabajador(this.resumen()));
  readonly cargaDeFila = cargaDeFila;
  readonly filtrosGrilla = computed(() =>
    FILTROS_MOVIMIENTOS_POR_TRABAJADOR(this.filasTrabajadores()),
  );
  readonly persistenciaGrilla = PERSISTENCIA_GRILLA_MOVIMIENTOS_POR_TRABAJADOR;
  readonly statsGlobales = computed<StatsMovimientosPorTrabajador>(() =>
    statsDesdeResumenMovimientos(this.resumen()),
  );

  /** TrackBy estable por trabajador. */
  readonly trackByTrabajador = (
    _index: number,
    fila: FilaTrabajadorMovimientos,
  ): string => fila.trabajadorId;
  readonly itemAdmiteEliminacion = itemAdmiteEliminacion;

  /** Hay al menos un pendiente global → CTA "Cargar pendientes" habilitado. */
  readonly hayPendientesGlobales = computed(() => this.statsGlobales().totalPendientes > 0);

  /** Nómina a la que corresponde el resumen: sin él, un total en cero no significa «sin movimientos». */
  private readonly resumenDeNomina = signal<string | null>(null);
  private readonly resumenCargado = computed(() => {
    const id = this.nominaPeriodoId();
    return !!id && this.resumenDeNomina() === id;
  });

  /** Un mes sin movimientos es válido; lo que no se puede es dejar todo lo pendiente sin cargar. */
  readonly puedeAvanzar = computed(() => {
    const { totalAplicados, totalPendientes } = this.resumen();
    return this.resumenCargado() && (totalAplicados > 0 || totalPendientes === 0);
  });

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
    return [rutConPuntos(fila?.rut), fila?.cargo, fila?.centroCosto].filter(Boolean).join(', ');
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
        this.pestana.set('todos');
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
    this.errorCarga.set(null);
    try {
      const paginacion = { page: this.pagina(), pageSize: this.pageSize(), total: 0 };
      const [pagina, resumen] = await Promise.all([
        this.servicio.filtrarMovimientosPorTrabajador(id, this.filtroVigente(), paginacion),
        refrescarResumen
          ? this.servicio.obtenerResumenMovimientos(id)
          : Promise.resolve(this.resumen()),
      ]);
      if (refrescarResumen && id === this.nominaPeriodoId()) {
        this.resumen.set(resumen);
        this.resumenDeNomina.set(id);
      }
      if (secuencia !== this.secuenciaCarga) return;
      this.filasTrabajadores.set(pagina.filas);
      this.totalFiltrado.set(pagina.total);
      this.sincronizarIdentidadesDesdeFilas(pagina.filas);
      await this.rehidratarDetalle();
    } catch (error) {
      this.errorCarga.set(mensajeErrorAccion(error, 'cargar los movimientos'));
    } finally {
      if (secuencia === this.secuenciaCarga) this.loading.set(false);
    }
  }

  elegirPestana(pestana: PestanaMovimientosNomina): void {
    this.pestana.set(pestana);
    this.pagina.set(1);
    void this.cargar(false);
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
      const [propios, registrados] = await Promise.all([
        this.servicio.listarItemsMovimientosDeTrabajador(id, trabajadorId),
        this.listarRegistrados(trabajadorId),
      ]);
      const items = [...registrados, ...propios];
      this.filasTrabajadores.update((filas) =>
        filas.map((fila) =>
          fila.trabajadorId === trabajadorId
            ? { ...fila, items, itemsCargados: true }
            : fila,
        ),
      );
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar el detalle del trabajador'));
      this.cerrarDetalle();
    } finally {
      this.itemsCargando.update((s) => {
        const nuevo = new Set(s);
        nuevo.delete(trabajadorId);
        return nuevo;
      });
    }
  }

  /** Lo registrado en Movimientos y las licencias, con el nombre de su concepto. */
  private async listarRegistrados(trabajadorId: string): Promise<ItemMovimientoTrabajador[]> {
    const periodo = this.periodoRegistrados();
    if (!periodo) return [];
    const novedades = await this.novedades.listarNovedadesPeriodoYPersona(
      periodo,
      Number(trabajadorId),
    );
    const conceptos = novedades.some((n) => n.idConcepto != null)
      ? await this.haberesDescuentos.listarConceptos(this.resolverFechaReferenciaConceptos())
      : [];
    return itemsDeRegistrados(novedades, conceptos);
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
          : nuevos === 1
            ? 'Se cargó 1 movimiento a la nómina.'
            : `Se cargaron ${nuevos} movimientos a la nómina.`,
      );
      await this.actualizarTrasGuardar();
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar los pendientes'));
    } finally {
      this.aplicando.set(false);
    }
  }

  /** Todo cambio deja el cálculo sin vigencia: la cabecera también debe saberlo. */
  private async actualizarTrasGuardar(): Promise<void> {
    await this.cargar();
    this.nominaCabeceraCambiada.emit();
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
          : aplicados.length === 1
            ? 'Se cargó 1 movimiento al trabajador.'
            : `Se cargaron ${aplicados.length} movimientos al trabajador.`,
      );
      await this.actualizarTrasGuardar();
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar los pendientes del trabajador'));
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
      await this.actualizarTrasGuardar();
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar el movimiento'));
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
      await this.actualizarTrasGuardar();
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'omitir el movimiento'));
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
      await this.actualizarTrasGuardar();
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'reaplicar el movimiento'));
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
      await this.actualizarTrasGuardar();
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'eliminar el movimiento'));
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
    this.conceptoElegido.set(null);
    this.ausencia.set(formularioInicial('ausencia', ''));
    this.intentoAusencia.set(false);
    this.errorManual.set(null);
    if (trabajadorIdPreseleccionado) {
      const ficha = this.resolverFichaTrabajador(trabajadorIdPreseleccionado);
      this.trabajadorPreseleccionadoModal.set(ficha);
    } else {
      this.trabajadorPreseleccionadoModal.set(null);
      if (this.trabajadores().length === 0) void this.cargarTrabajadores();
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
      this.errorManual.set(mensajeErrorAccion(error, 'cargar el catálogo de conceptos'));
    } finally {
      this.cargandoConceptos.set(false);
    }
  }

  cerrarModalManual(): void {
    if (this.aplicando()) return;
    this.modalManualAbierto.set(false);
    this.trabajadorPreseleccionadoModal.set(null);
  }

  elegirConcepto(valor: SearchSelectValue): void {
    const item = this.itemsConcepto().find((opcion) => opcion.itemId === valor) ?? null;
    this.conceptoElegido.set(item?.itemId ?? null);
    this.borradorManual.update((b) => ({
      ...b,
      conceptoId: item?.origen === 'catalogo' ? item.conceptoId : undefined,
      categoria: item?.categoria ?? 'haber',
      tipo: item === null ? '' : item.origen === 'catalogo' ? item.codigo : item.tipo,
      // El monto de un informativo no llegaría al sueldo: ni se pide ni se guarda.
      monto: item?.origen === 'operativo' ? undefined : b.monto,
    }));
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
    if (!id || this.aplicando() || !this.puedeGuardarManual()) return;
    if (this.esAusencia()) {
      await this.registrarAusencia(Number(borrador.trabajadorId), borrador.glosa);
      return;
    }
    this.aplicando.set(true);
    this.errorManual.set(null);
    try {
      await this.servicio.agregarMovimientoManual({
        nominaPeriodoId: id,
        trabajadorId: borrador.trabajadorId,
        tipo: borrador.tipo,
        categoria: borrador.categoria,
        conceptoId: borrador.conceptoId,
        monto: borrador.monto,
        estado: 'aplicado',
        glosa: borrador.glosa?.trim() || undefined,
      });
      this.mensaje.set('Movimiento agregado a la nómina.');
      this.modalManualAbierto.set(false);
      await this.actualizarTrasGuardar();
    } catch (error) {
      this.errorManual.set(mensajeErrorAccion(error, 'agregar el movimiento'));
    } finally {
      this.aplicando.set(false);
    }
  }

  cambiarAusencia(cambios: Partial<FormularioMovimiento>): void {
    this.ausencia.update((actual) => ({ ...actual, ...cambios }));
  }

  /**
   * Queda en Movimientos, con sus días y su motivo: de ahí la leen el cálculo, Previred y el
   * Libro de remuneraciones. Guardada solo en la nómina no descontaba nada.
   */
  private async registrarAusencia(idPersona: number, glosa?: string): Promise<void> {
    const periodo = this.periodoRegistrados();
    const usuario = this.auth.currentUser()?.id;
    this.intentoAusencia.set(true);
    if (!periodo || Object.keys(this.faltasAusencia()).length > 0) return;
    if (!usuario) {
      this.errorManual.set('Su sesión expiró. Vuelva a iniciar sesión.');
      return;
    }
    this.aplicando.set(true);
    this.errorManual.set(null);
    try {
      const { fallos } = await this.registro.registrar(
        { ...this.ausencia(), personas: [idPersona], observacion: glosa ?? '' },
        { periodo, usuario, concepto: null },
      );
      if (fallos.length > 0) {
        this.errorManual.set(fallos[0].motivo);
        return;
      }
      this.mensaje.set('Ausencia agregada a la nómina.');
      this.modalManualAbierto.set(false);
      await this.actualizarTrasGuardar();
    } finally {
      this.aplicando.set(false);
    }
  }

  actualizarTrabajadorManual(valor: SearchSelectValue): void {
    this.borradorManual.update((b) => ({ ...b, trabajadorId: String(valor ?? '') }));
  }

  /** Toda la dotación, de a páginas: el buscador filtra sobre la lista completa. */
  private async cargarTrabajadores(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    this.buscandoTrabajadores.set(true);
    try {
      const filas: FilaTrabajadorNominaResumen[] = [];
      for (let page = 1; ; page += 1) {
        const pagina = await this.servicio.filtrarDotacion(
          id,
          {},
          { page, pageSize: MAXIMO_POR_PAGINA, total: 0 },
        );
        filas.push(...pagina.filas);
        if (pagina.filas.length === 0 || filas.length >= pagina.total) break;
      }
      this.trabajadores.set(filas);
      this.sincronizarIdentidades(filas);
    } catch (error) {
      this.errorManual.set(mensajeErrorAccion(error, 'cargar los trabajadores'));
    } finally {
      this.buscandoTrabajadores.set(false);
    }
  }

  actualizarMontoManual(valor: number | null): void {
    this.borradorManual.update((b) => ({
      ...b,
      monto: valor != null && Number.isFinite(valor) ? valor : undefined,
    }));
  }

  actualizarGlosaManual(valor: string): void {
    this.borradorManual.update((b) => ({ ...b, glosa: valor || undefined }));
  }

  // -- Navegación ------------------------------------------------------------

  /** Con movimientos por cargar, cargarlos es lo que corresponde antes de confirmar. */
  accionPropia(): AccionPaso | null {
    const pendientes = this.resumen().totalPendientes;
    if (pendientes === 0 || !this.puedeEditarNominas()) return null;
    return {
      id: 'cargar-movimientos',
      etiqueta: pendientes === 1 ? 'Cargar 1 pendiente' : `Cargar ${pendientes} pendientes`,
      bloqueada: this.aplicando() || this.loading() ? 'Se están cargando los movimientos.' : null,
      ejecutar: () => this.cargarPendientesGlobales(),
    };
  }

  puedeContinuar(): ResultadoAvancePaso {
    if (this.loading()) {
      return { ok: false, razon: 'Cargando los movimientos.' };
    }
    if (this.aplicando()) {
      return { ok: false, razon: 'Hay movimientos aplicándose.' };
    }
    if (!this.resumenCargado()) {
      return { ok: false, razon: 'No se han podido revisar los movimientos. Actualice la lista.' };
    }
    if (!this.puedeAvanzar()) {
      return { ok: false, razon: 'Cargue los movimientos pendientes antes de continuar.' };
    }
    return { ok: true };
  }

  async avanzar(): Promise<ResultadoAvancePaso> {
    return this.puedeContinuar();
  }
}
