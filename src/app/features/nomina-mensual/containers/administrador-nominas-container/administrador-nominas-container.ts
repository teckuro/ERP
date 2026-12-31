/**
 * Administrador de Nóminas — bandeja de N nóminas por período.
 *
 * Pantalla rectora de F2 (`NOM-REBUILD-NOMINA-MENSUAL-01`). En F3 (fusion)
 * pasa a consumir el servicio productivo `NominaPeriodoService` contra BD real.
 *
 * Documento rector: `docs/codex/modulos/nomina-mensual/arquitectura-administrador-generador.md`.
 */

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { DataGridComponent } from '../../../../shared/components/ui/data-grid/data-grid.component';
import { DataGridCellDirective } from '../../../../shared/components/ui/data-grid/data-grid.directives';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import type { MessageBoxAction } from '../../../../shared/components/ui/feedback/message-box/message-box.types';
import { formatearClp } from '../../../../shared/dominio/moneda';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso, ShellPageContext } from '../../../../layout/shell-page-context.service';
import { esPeriodoRemuneracionValido } from '../../../../shared/dominio/periodo';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mensajeErrorSupabaseParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { NominaPeriodoService } from '../../services/nomina-periodo.service';
import { NominaPeriodoCalculoAdapterService } from '../../services/nomina-periodo-calculo-adapter.service';
import { NominaMensualCapabilitiesService } from '../../services/nomina-mensual-capabilities.service';
import { NominaFeatureGatesService } from '../../services/nomina-feature-gates.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { resolverUsuarioResponsableActual } from '../../../../core/auth/auth-user-label';
import type {
  EventoAuditoriaNomina,
  NominaPeriodoResumen,
  ResumenValidacionNomina,
} from '../../models/nomina-periodo.models';
import {
  COLUMNAS_ADMIN_NOMINAS,
  PERSISTENCIA_GRILLA_ADMIN,
  crearFiltrosAdminNominas,
  mensajeEmptyFiltradoAdminNominas,
  avisoNominaPendiente,
  ordenarResumenesOperativos,
} from '../../presenters/admin-nominas.presenter';
import { nominaRequiereAccion } from '../../rules/nomina-periodo-state.rules';
import {
  desgloseIncidencias,
  estadoNominaToBadge,
  etiquetaMaximoPasoCompletado,
  etiquetaMetaNomina,
  formatearActualizada,
  formatearActualizadaCompleta,
  formatearRangoLegal,
  mostrarEnCurso,
  proximoPasoToIcon,
  proximoPasoToLabel,
  siguienteAccionFila,
  tooltipAvanceFila,
} from './utils/admin-nominas-presentacion.util';
import {
  AdminNominasModalNuevaNominaComponent,
  type NominaCreadaEvento,
} from './components/admin-nominas-modal-nueva-nomina/admin-nominas-modal-nueva-nomina.component';
import {
  AdminNominasModalRectificacionComponent,
  type RectificacionCreadaEvento,
} from './components/admin-nominas-modal-rectificacion/admin-nominas-modal-rectificacion.component';
import {
  AdminNominasPanelNominaComponent,
  type TabPanelNomina,
} from './components/admin-nominas-panel-nomina/admin-nominas-panel-nomina.component';
import { AdminNominasModalCadenaRectificacionComponent } from './components/admin-nominas-modal-cadena-rectificacion/admin-nominas-modal-cadena-rectificacion.component';
import {
  filaTieneAccion as evaluarAccionFila,
  puedeCrearRectificacion,
  tieneLiquidaciones,
} from '../../rules/admin-nominas.rules';
import type { TotalesRectificacionVista } from '../../rules/proceso-mensual-motor-rectificacion.rules';
import {
  agruparRectificacionesPorOrigen,
  etiquetaAccionPrimariaFila,
  puedeConsultarOriginal,
  rectificacionesDeOrigen,
} from '../../rules/nomina-rectificacion-ui.rules';
import {
  etiquetaCadenaEnOriginal,
  etiquetaSublineaRectificacion,
} from '../../presenters/nomina-rectificacion-ui.presenter';
import { PeriodoPipe } from '../../../../shared/pipes/periodo.pipe';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

type AccionAdministrativa = 'eliminar' | 'reabrir';

interface AccionAdministrativaPendiente {
  tipo: AccionAdministrativa;
  nomina: NominaPeriodoResumen;
}

@Component({
  selector: 'app-administrador-nominas-container',
  standalone: true,
  imports: [
    IconoAccionComponent,
    CommonModule,
    LucideAngularModule,
    PeriodoPipe,
    DataGridComponent,
    DataGridCellDirective,
    MessageBoxComponent,
    AdminNominasModalNuevaNominaComponent,
    AdminNominasModalRectificacionComponent,
    AdminNominasPanelNominaComponent,
    AdminNominasModalCadenaRectificacionComponent,
  ],
  templateUrl: './administrador-nominas-container.html',
  styleUrl: './administrador-nominas-container.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdministradorNominasContainer {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly servicio = inject(NominaPeriodoService);
  private readonly calculoAdapter = inject(NominaPeriodoCalculoAdapterService);
  private readonly capabilities = inject(NominaMensualCapabilitiesService);
  private readonly featureGates = inject(NominaFeatureGatesService);
  private readonly authService = inject(AuthService);
  readonly periodoActivo = inject(PeriodoActivoService);
  private readonly cambiosMes = inject(CambiosMesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly resumenes = signal<NominaPeriodoResumen[]>([]);
  /** Pestaña activa del panel lateral de la nómina seleccionada. */
  readonly panelTab = signal<TabPanelNomina>('resumen');
  readonly modalNuevaAbierto = signal(false);
  readonly rectificacionOrigen = signal<NominaPeriodoResumen | null>(null);
  readonly cadenaRectificacionOrigen = signal<NominaPeriodoResumen | null>(null);
  readonly resumenSeleccionado = signal<ResumenValidacionNomina | null>(null);
  readonly resumenLoading = signal(false);
  readonly resumenError = signal<string | null>(null);
  readonly totalesRectificacionSeleccionada = signal<TotalesRectificacionVista | null>(null);
  /** Nómina cuyo detalle se muestra en el panel lateral. */
  readonly nominaSeleccionada = signal<NominaPeriodoResumen | null>(null);
  readonly cargando = signal(false);
  readonly errorCarga = signal<string | null>(null);
  /** Como acción propia, la X cierra el aviso en vez de reintentar y volver a abrirlo. */
  readonly accionesErrorCarga: MessageBoxAction[] = [
    { label: 'Reintentar', value: 'reintentar', role: 'primary' },
  ];
  readonly accionPendiente = signal<AccionAdministrativaPendiente | null>(null);
  readonly motivoAccion = signal('');
  readonly ejecutandoAccion = signal(false);
  readonly errorAccion = signal<string | null>(null);

  readonly historialNomina = signal<NominaPeriodoResumen | null>(null);
  readonly historialEventos = signal<EventoAuditoriaNomina[]>([]);
  readonly historialLoading = signal(false);
  readonly historialError = signal<string | null>(null);

  /**
   * Mapa usuarioId → nombre construido desde los eventos cargados y el usuario
   * actual, para enriquecer etiquetas del historial sin ampliar el select del repo.
   */
  readonly mapaUsuariosHistorial = computed(() => {
    const mapa = new Map<string, string>();
    for (const evento of this.historialEventos()) {
      const id = evento.usuarioId?.trim();
      const nombre = evento.usuarioNombre?.trim();
      if (id && nombre) {
        mapa.set(id, nombre);
      }
    }
    const responsable = resolverUsuarioResponsableActual(this.authService.currentUser());
    if (responsable.id && responsable.nombre) {
      mapa.set(responsable.id, responsable.nombre);
    }
    return mapa;
  });

  readonly resolverUsuarioHistorial = (usuarioId: string | undefined): string | null => {
    if (!usuarioId) return null;
    return this.mapaUsuariosHistorial().get(usuarioId) ?? null;
  };

  readonly columnas = COLUMNAS_ADMIN_NOMINAS;
  readonly persistenceKey = PERSISTENCIA_GRILLA_ADMIN;

  readonly filtros = computed(() => crearFiltrosAdminNominas(this.resumenes()));
  readonly resumenesOrdenados = computed(() => ordenarResumenesOperativos(this.resumenes()));

  readonly rectificacionesPorOrigen = computed(() =>
    agruparRectificacionesPorOrigen(this.resumenes()),
  );

  readonly etiquetaAccionPrimariaFila = etiquetaAccionPrimariaFila;
  readonly puedeConsultarOriginalFila = puedeConsultarOriginal;
  readonly etiquetaSublineaRectificacion = etiquetaSublineaRectificacion;
  readonly etiquetaCadenaEnOriginal = etiquetaCadenaEnOriginal;

  readonly puedeCrearNomina = computed(() => this.capabilities.puedeEscribirNomina());

  readonly tooltipCrearNomina = computed(() =>
    this.puedeCrearNomina()
      ? ''
      : 'Su perfil es de solo consulta. No puede crear nóminas.',
  );

  readonly emptyFiltrado = computed(() =>
    mensajeEmptyFiltradoAdminNominas(this.resumenes()),
  );

  readonly emptyTitleFiltrado = computed(() =>
    this.emptyFiltrado()?.title ?? 'No hay nóminas que coincidan con los filtros.',
  );

  readonly emptyDescriptionFiltrado = computed(() =>
    this.emptyFiltrado()?.description
      ?? 'Ajuste la búsqueda o limpie los filtros para ver más resultados.',
  );

  /** Texto del ícono ⓘ de la cabecera: qué se hace en esta pantalla. */
  readonly subtitulo = computed(() => 'Cree, abra y administre las nóminas de cada período.');

  /** Aviso de la cabecera: la nómina más reciente que no puede avanzar. */
  private readonly aviso = computed((): ShellAviso | null | undefined => {
    if (this.cargando() || this.errorCarga()) return undefined;
    const vista = avisoNominaPendiente(this.resumenesOrdenados());
    if (!vista) return null;
    const { nomina, ...textos } = vista;
    return {
      ...textos,
      accion: { label: 'Continuar nómina', ejecutar: () => this.abrirGenerador(nomina) },
    };
  });

  /** Mes pedido en el enlace para la nómina nueva. */
  readonly periodoEnlace = signal<string | null>(null);

  constructor() {
    bindShellPageContext(this.destroyRef, () => this.computeShellContext());
    const gates = this.featureGates.cargar();
    const resumenes = this.cargarResumenes();
    this.abrirNuevaDesdeEnlace();
    void Promise.all([gates, resumenes]).then(() => this.abrirRectificacionDesdeEnlace());
  }

  /**
   * H2: `?rectificar=<id>` (desde una liquidación con rectificación solicitada)
   * abre el modal de rectificación de esa nómina, si su estado y los permisos lo
   * permiten. Se limpia el parámetro para que recargar no lo reabra.
   */
  private abrirRectificacionDesdeEnlace(): void {
    const id = this.route?.snapshot.queryParamMap.get('rectificar');
    if (!id) return;
    const fila = this.resumenes().find((r) => r.id === id);
    if (fila && this.puedeCrearRectificacionFila(fila)) {
      this.abrirRectificacion(fila);
    } else if (fila && fila.estado !== 'cerrada') {
      this.errorAccion.set('Para rectificar esta nómina, primero ciérrela.');
    } else if (fila && !this.featureGates.gates().rectificacion) {
      this.errorAccion.set('La rectificación de nóminas no está habilitada para su empresa.');
    } else {
      this.errorAccion.set('No es posible rectificar esa nómina con su perfil.');
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { rectificar: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /**
   * `?nueva=1` (desde el checklist del Resumen, G1) abre directo el modal de
   * nueva nómina; `&periodo=aaaa-mm` propone ese mes. Se limpian los parámetros
   * para que recargar no lo reabra.
   */
  private abrirNuevaDesdeEnlace(): void {
    if (this.route?.snapshot.queryParamMap.get('nueva') !== '1') return;
    const periodo = this.route.snapshot.queryParamMap.get('periodo');
    this.periodoEnlace.set(esPeriodoRemuneracionValido(periodo) ? periodo : null);
    this.abrirNuevaNomina();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: periodo === null ? { nueva: null } : { nueva: null, periodo: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private computeShellContext(): ShellPageContext {
    const mes = mesDeTrabajo(this.periodoActivo);
    return {
      breadcrumbs: [
        { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
        { label: 'Nóminas' },
        { label: mes.etiqueta },
      ],
      pageTitle: mes.etiqueta,
      mes,
      aviso: this.aviso(),
      pageSubtitle: this.subtitulo(),
    };
  }

  readonly trackResumen = (_index: number, fila: NominaPeriodoResumen): string => fila.id;

  formatearClp = formatearClp;
  estadoNominaToBadge = estadoNominaToBadge;
  formatearActualizada = formatearActualizada;
  formatearActualizadaCompleta = formatearActualizadaCompleta;
  proximoPasoToLabel = proximoPasoToLabel;
  proximoPasoToIcon = proximoPasoToIcon;
  desgloseIncidencias = desgloseIncidencias;
  tooltipAvanceFila = tooltipAvanceFila;
  siguienteAccionFila = siguienteAccionFila;
  mostrarEnCurso = mostrarEnCurso;
  etiquetaMaximoPasoCompletado = etiquetaMaximoPasoCompletado;
  etiquetaMetaNomina = etiquetaMetaNomina;
  formatearRangoLegal = formatearRangoLegal;
  tieneLiquidaciones = tieneLiquidaciones;

  filaTieneAccion(fila: NominaPeriodoResumen, accion: Parameters<typeof evaluarAccionFila>[1]): boolean {
    return evaluarAccionFila(fila, accion, { esAdmin: this.capabilities.esAdmin() });
  }

  /** Sin cálculo vigente el total de la base es 0 o quedó de una versión anterior: no se muestra. */
  tieneTotalCalculado(fila: NominaPeriodoResumen): boolean {
    return !!fila.evidenciaCalculo?.idCalculoPeriodo && fila.evidenciaCalculo.calculoVigente !== false;
  }

  liquidacionesDeshabilitadas(fila: NominaPeriodoResumen): boolean {
    return this.filaTieneAccion(fila, 'ver-liquidaciones')
      && !fila.evidenciaCalculo?.idCalculoPeriodo;
  }

  puedeVerResumenFila(fila: NominaPeriodoResumen): boolean {
    return this.filaTieneAccion(fila, 'ver-resumen');
  }

  puedeEliminarFila(fila: NominaPeriodoResumen): boolean {
    return this.filaTieneAccion(fila, 'eliminar');
  }

  puedeReabrirFila(fila: NominaPeriodoResumen): boolean {
    return this.filaTieneAccion(fila, 'reabrir');
  }

  /**
   * Marca visual de prioridad para la celda "Siguiente acción". Se activa
   * cuando la fila requiere acción del equipo (estado abierto) o cuando tiene
   * incidencias críticas pendientes. No depende del filtro activo, refleja la
   * situación real del registro.
   */
  esFilaPrioritaria(fila: NominaPeriodoResumen): boolean {
    if (fila.totalIncidenciasCriticas > 0) return true;
    return nominaRequiereAccion(fila.estado) && (fila.requiereAccion ?? true);
  }

  async cargarResumenes(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(null);
    try {
      const lista = await this.servicio.listarResumenes();
      this.resumenes.set(lista);
      const seleccionada = this.nominaSeleccionada();
      if (seleccionada) {
        const fresca = lista.find((r) => r.id === seleccionada.id);
        if (fresca) this.nominaSeleccionada.set(fresca);
        else this.cerrarPanel();
      }
    } catch (err) {
      this.errorCarga.set(
        mensajeErrorSupabaseParaUsuario(err, 'cargar las nóminas'),
      );
    } finally {
      this.cargando.set(false);
    }
  }

  abrirNuevaNomina(): void {
    if (!this.capabilities.puedeEscribirNomina()) return;
    this.modalNuevaAbierto.set(true);
  }

  cerrarNuevaNomina(): void {
    this.periodoEnlace.set(null);
    this.modalNuevaAbierto.set(false);
  }

  abrirRectificacion(fila: NominaPeriodoResumen): void {
    if (!this.puedeCrearRectificacionFila(fila)) return;
    // Una sola ventana a la vez.
    this.cerrarPanel();
    this.rectificacionOrigen.set(fila);
  }

  cerrarRectificacion(): void {
    this.rectificacionOrigen.set(null);
  }

  onRectificacionCreada(evento: RectificacionCreadaEvento): void {
    this.resumenes.update((lista) => {
      const sinDuplicado = lista.filter((r) => r.id !== evento.resumen.id);
      return [evento.resumen, ...sinDuplicado];
    });
    this.rectificacionOrigen.set(null);
    this.abrirGenerador(evento.resumen, {
      from: 'create',
      siguientePaso: evento.resultado.siguientePaso,
      totalIniciales: evento.resultado.totalTrabajadores,
      reutilizada: false,
    });
  }

  puedeCrearRectificacionFila(fila: NominaPeriodoResumen): boolean {
    return puedeCrearRectificacion({
      estado: fila.estado,
      gateRectificacion: this.featureGates.gates().rectificacion,
      puedeEscribir: this.capabilities.puedeRectificarNomina(),
    });
  }

  onNominaCreada(evento: NominaCreadaEvento): void {
    // Si la nómina ya existía (idempotencia F05), evitamos duplicar en la
    // lista; si es nueva, la insertamos arriba para que el usuario la vea.
    this.resumenes.update((lista) => {
      const sinDuplicado = lista.filter((r) => r.id !== evento.resumen.id);
      return [evento.resumen, ...sinDuplicado];
    });
    this.modalNuevaAbierto.set(false);
    this.abrirGenerador(evento.resumen, {
      from: 'create',
      siguientePaso: evento.siguientePaso,
      totalIniciales: evento.totalTrabajadoresIniciales,
      reutilizada: evento.reutilizada,
    });
  }

  /**
   * Abre el panel lateral de la nómina. Carga en paralelo el resumen de
   * validación (observaciones) y el historial administrativo, para que
   * cambiar de pestaña no espere otra consulta.
   */
  abrirDetalle(fila: NominaPeriodoResumen, tab: TabPanelNomina = 'resumen'): Promise<void> {
    this.panelTab.set(tab);
    if (this.nominaSeleccionada()?.id === fila.id && !this.resumenError() && !this.historialError()) {
      return Promise.resolve();
    }
    this.nominaSeleccionada.set(fila);
    return Promise.all([this.cargarResumenPanel(fila), this.cargarHistorialPanel(fila)]).then(() => undefined);
  }

  abrirResumen(fila: NominaPeriodoResumen): Promise<void> {
    return this.abrirDetalle(fila, 'resumen');
  }

  abrirHistorial(fila: NominaPeriodoResumen): Promise<void> {
    return this.abrirDetalle(fila, 'historial');
  }

  reintentarPanel(): void {
    const fila = this.nominaSeleccionada();
    if (!fila) return;
    void Promise.all([this.cargarResumenPanel(fila), this.cargarHistorialPanel(fila)]);
  }

  private async cargarResumenPanel(fila: NominaPeriodoResumen): Promise<void> {
    this.resumenSeleccionado.set(null);
    this.resumenError.set(null);
    this.resumenLoading.set(true);
    this.totalesRectificacionSeleccionada.set(null);
    try {
      const [resumen, totales] = await Promise.all([
        this.servicio.obtenerResumenValidacionNomina(fila.id),
        fila.naturaleza === 'rectificacion'
          ? this.calculoAdapter.obtenerTotalesRectificacion(fila.id)
          : Promise.resolve(null),
      ]);
      if (this.nominaSeleccionada()?.id !== fila.id) return;
      this.resumenSeleccionado.set(resumen);
      this.totalesRectificacionSeleccionada.set(totales);
    } catch (err) {
      if (this.nominaSeleccionada()?.id !== fila.id) return;
      const mensaje = mensajeErrorSupabaseParaUsuario(err, 'cargar el resumen de la nómina');
      this.resumenError.set(mensaje);
    } finally {
      if (this.nominaSeleccionada()?.id === fila.id) {
        this.resumenLoading.set(false);
      }
    }
  }

  consultarOriginalDesdeResumen(): void {
    const fila = this.nominaSeleccionada();
    if (!fila?.nominaOrigenId) return;
    const origen = this.resumenes().find((r) => r.id === fila.nominaOrigenId);
    if (!origen) return;
    void this.abrirResumen(origen);
  }

  conteoRectificaciones(fila: NominaPeriodoResumen): number {
    return rectificacionesDeOrigen(this.resumenes(), fila.id).length;
  }

  abrirCadenaRectificacion(fila: NominaPeriodoResumen): void {
    if (fila.estado !== 'cerrada' || this.conteoRectificaciones(fila) === 0) return;
    this.cadenaRectificacionOrigen.set(fila);
  }

  cerrarCadenaRectificacion(): void {
    this.cadenaRectificacionOrigen.set(null);
  }

  onAbrirRectificacionDesdeCadena(fila: NominaPeriodoResumen): void {
    this.cadenaRectificacionOrigen.set(null);
    this.abrirGenerador(fila);
  }

  onConsultarOriginalDesdeCadena(): void {
    const origen = this.cadenaRectificacionOrigen();
    if (!origen) return;
    this.cadenaRectificacionOrigen.set(null);
    void this.abrirResumen(origen);
  }

  cerrarResumen(): void {
    this.resumenSeleccionado.set(null);
    this.resumenLoading.set(false);
    this.resumenError.set(null);
    this.nominaSeleccionada.set(null);
    this.totalesRectificacionSeleccionada.set(null);
  }

  private async cargarHistorialPanel(fila: NominaPeriodoResumen): Promise<void> {
    this.historialNomina.set(fila);
    this.historialEventos.set([]);
    this.historialError.set(null);
    this.historialLoading.set(true);
    try {
      const eventos = await this.servicio.listarEventosAuditoria(fila.id);
      // Si el usuario cerró el panel o abrió otra fila mientras cargábamos,
      // evitamos pisar el estado: solo aplicamos si seguimos en la misma.
      if (this.historialNomina()?.id === fila.id) {
        this.historialEventos.set(eventos);
      }
    } catch (err) {
      if (this.historialNomina()?.id === fila.id) {
        const mensaje = mensajeErrorSupabaseParaUsuario(err, 'cargar el historial de la nómina');
        this.historialError.set(mensaje);
      }
    } finally {
      if (this.historialNomina()?.id === fila.id) {
        this.historialLoading.set(false);
      }
    }
  }

  cerrarHistorial(): void {
    this.historialNomina.set(null);
    this.historialEventos.set([]);
    this.historialLoading.set(false);
    this.historialError.set(null);
  }

  cerrarPanel(): void {
    this.cerrarResumen();
    this.cerrarHistorial();
  }

  abrirGenerador(
    fila: NominaPeriodoResumen,
    contexto?: {
      from?: 'create';
      siguientePaso?: 'parameters' | 'dotacion';
      totalIniciales?: number;
      reutilizada?: boolean;
    },
  ): void {
    const queryParams = contexto
      ? {
          from: contexto.from ?? null,
          paso: contexto.siguientePaso ?? null,
          dotacion: contexto.totalIniciales ?? null,
          reutilizada: contexto.reutilizada ? '1' : null,
        }
      : undefined;
    void this.router.navigate(['/remuneraciones/nominas', fila.id], {
      queryParams: queryParams ?? {},
    });
  }

  solicitarAccion(tipo: AccionAdministrativa, nomina: NominaPeriodoResumen): void {
    this.accionPendiente.set({ tipo, nomina });
    this.motivoAccion.set('');
    this.errorAccion.set(null);
  }

  cancelarAccion(): void {
    if (this.ejecutandoAccion()) return;
    this.accionPendiente.set(null);
    this.motivoAccion.set('');
    this.errorAccion.set(null);
  }

  cerrarErrorAccion(): void {
    this.errorAccion.set(null);
  }

  accionTituloModal(tipo: AccionAdministrativa): string {
    if (tipo === 'reabrir') return 'Reabrir nómina';
    return 'Eliminar nómina';
  }

  accionMessageBoxVariant(tipo: AccionAdministrativa): 'warning' | 'danger' {
    return tipo === 'reabrir' ? 'warning' : 'danger';
  }

  accionRequiereMotivo(tipo: AccionAdministrativa): boolean {
    return tipo === 'reabrir';
  }

  accionDetalle(tipo: AccionAdministrativa): string {
    if (tipo === 'eliminar') {
      return 'Se eliminará la nómina junto con sus segmentos, movimientos, incidencias y eventos de auditoría. Esta operación no se puede deshacer. Tras eliminar podrá crear una nueva nómina para esta empresa, período y tipo.';
    }
    return '';
  }

  async confirmarAccion(): Promise<void> {
    if (this.ejecutandoAccion()) return;
    const pendiente = this.accionPendiente();
    if (!pendiente) return;
    const motivo = this.motivoAccion().trim();
    if (pendiente.tipo === 'reabrir' && !motivo) {
      this.errorAccion.set('Indique el motivo de la acción.');
      return;
    }
    this.ejecutandoAccion.set(true);
    this.errorAccion.set(null);
    try {
      if (pendiente.tipo === 'eliminar') {
        await this.servicio.eliminarNomina(pendiente.nomina.id);
      } else {
        await this.servicio.reabrirNomina(pendiente.nomina.id, { motivo });
      }
      this.accionPendiente.set(null);
      this.motivoAccion.set('');
      this.errorAccion.set(null);
      if (this.nominaSeleccionada()?.id === pendiente.nomina.id) {
        this.cerrarPanel();
      }
      await this.cargarResumenes();
    } catch (error) {
      this.accionPendiente.set(null);
      this.motivoAccion.set('');
      this.errorAccion.set(
        mensajeErrorSupabaseParaUsuario(error, 'completar la acción'),
      );
    } finally {
      this.ejecutandoAccion.set(false);
      this.cambiosMes.avisar();
    }
  }

  consultarOriginal(fila: NominaPeriodoResumen): void {
    if (!puedeConsultarOriginal(fila) || !fila.nominaOrigenId) return;
    const origen = this.resumenes().find((r) => r.id === fila.nominaOrigenId);
    if (origen) void this.abrirResumen(origen);
  }

  verLiquidaciones(fila: NominaPeriodoResumen): void {
    if (!tieneLiquidaciones(fila.estado) || !fila.evidenciaCalculo?.idCalculoPeriodo) return;
    void this.router.navigate(['/remuneraciones/liquidaciones'], {
      queryParams: {
        periodo: fila.periodo,
        nominaPeriodoId: fila.id,
        idCalculoPeriodo: fila.evidenciaCalculo.idCalculoPeriodo,
      },
    });
  }
}
