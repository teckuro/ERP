import { mensajeErrorAccion } from '../../../../../../../core/errors/erp-supabase-user-message';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  OnInit,
  Output,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { Check, ChevronRight, LucideAngularModule } from 'lucide-angular';

import { MessageBoxComponent } from '../../../../../../../shared/components/ui/feedback/message-box/message-box.component';
import type { MessageBoxSection } from '../../../../../../../shared/components/ui/feedback/message-box/message-box.types';
import { WorkspaceLoadingComponent } from '../../../../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import { formatearFechaHora } from '../../../../../../../shared/dominio/fecha';
import { formatearPeriodo } from '../../../../../../../shared/dominio/periodo';
import { PeriodoActivoService } from '../../../../../../../core/services/periodo-activo.service';
import type { PayrollStepId } from '../../../../../models/nomina-generador.models';
import type {
  OrigenBaseParametrosAlAvanzar,
} from '../../../../models/nomina-parametros-base.models';
import type {
  NominaParametrosResumen,
  ParametroResumenBloqueo,
  ParametroResumenAreaId,
} from '../../../../models/nomina-parametros-resumen.models';
import type { PestanaParametros } from '../../../../../../parametros-generales/models/parametros-vista.model';
import { construirFilasParametros } from '../../../../presenters/nomina-parametros-lista.presenter';
import { NominaParametrosBaseService } from '../../../../services/nomina-parametros-base.service';
import { NominaParametrosBaseAccesoService } from '../../../../services/nomina-parametros-base-acceso.service';
import { ayudaAvanceParametrosConBase } from '../../../../rules/nomina-parametros-base-acceso.rules';
import { NominaParametrosResumenService } from '../../../../services/nomina-parametros-resumen.service';
import { NominaMensualV2OrquestadorPort } from '../../facade/nomina-mensual-v2-orquestador.port';
import type { NominaParametrosContext } from '../../../../models/nomina-parametros-context.models';
import {
  buildNominaParametrosContext,
  esContextoParametrosCompleto,
} from '../../../../rules/nomina-parametros-rango.rules';
import type { TipoNomina } from '../../../../../models/nomina-periodo.models';

type ParametrosCargaOverlayPresentacion = {
  titulo: string;
  mensaje: string;
};

type ModalPendientesParametrosTipo = 'preparacion' | 'oficiales';

type GrupoModalPendientesParametros = {
  areaId: ParametroResumenAreaId;
  titulo: string;
  cantidad: number;
  bloqueos: ParametroResumenBloqueo[];
};

type ResultadoValidacionPaso = 'permitido' | 'advertencia' | 'bloqueado';

interface EstadoPendientesPasoParametros {
  tieneBloqueos: boolean;
  tieneRevisiones: boolean;
  puedeContinuar: boolean;
  resultado: ResultadoValidacionPaso;
}

@Component({
  selector: 'app-nomina-mensual-v2-paso-parametros',
  standalone: true,
  imports: [LucideAngularModule, MessageBoxComponent, WorkspaceLoadingComponent],
  templateUrl: './nomina-mensual-v2-paso-parametros.component.html',
  styleUrls: ['./nomina-mensual-v2-paso-parametros.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoParametrosComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly orquestador = inject(NominaMensualV2OrquestadorPort);
  private readonly parametrosResumenService = inject(NominaParametrosResumenService);
  private readonly parametrosBaseService = inject(NominaParametrosBaseService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly accesoBaseService = inject(NominaParametrosBaseAccesoService);
  private tokenCargaPeriodo = 0;
  readonly iconoListo = Check;
  readonly iconoAbrir = ChevronRight;
  private accionPendienteTrasConfirmacionAdmin: (() => void) | null = null;

  readonly nominaPeriodoId = input<string | null>(null);
  readonly periodoNomina = input<string | null>(null);
  readonly fechaInicioNomina = input<string | null>(null);
  readonly fechaFinNomina = input<string | null>(null);
  readonly empresaIdNomina = input<string | null>(null);
  readonly tipoNomina = input<TipoNomina>('mensual');
  readonly preparacionExterna = input(false);

  readonly contextoParametros = computed((): NominaParametrosContext | null => {
    const id = this.nominaPeriodoId();
    const periodo = this.periodoNomina();
    const fechaInicio = this.fechaInicioNomina();
    const fechaFin = this.fechaFinNomina();
    if (!id || !periodo || !fechaInicio || !fechaFin) return null;
    return buildNominaParametrosContext({
      id,
      periodo,
      fechaInicio,
      fechaFin,
      empresaId: this.empresaIdNomina() ?? '',
      tipo: this.tipoNomina(),
    });
  });

  @Output() avanceSolicitado = new EventEmitter<PayrollStepId>();
  @Output() resumenActualizado = new EventEmitter<void>();

  readonly parametrosResumen = signal<NominaParametrosResumen | null>(null);
  readonly modalPendientesParametros = signal<{ tipo: ModalPendientesParametrosTipo } | null>(null);
  readonly parametrosLoading = signal(true);
  readonly parametrosValidando = signal(false);
  readonly parametrosRedirigiendo = signal(false);
  readonly parametrosError = signal<string | null>(null);
  readonly filas = computed(() => construirFilasParametros(this.parametrosResumen()));
  readonly titulo = computed(
    () => `Parámetros de ${formatearPeriodo(this.periodoNomina() ?? this.periodoActivo.periodoYm()).toLowerCase()}`,
  );
  readonly estadoBase = computed(() => this.orquestador.estadoParametrosBase());
  readonly hayDiferenciasBase = computed(() => this.estadoBase()?.comparacion?.hayDiferencias ?? false);
  readonly fechaGuardado = computed(() => {
    const fecha = this.estadoBase()?.fechaBaseGuardada;
    return fecha ? formatearFechaHora(fecha) : null;
  });
  readonly hayBaseParametrosGuardada = computed(() => !!this.estadoBase()?.idCalculoPeriodoBase);
  readonly permisosRecargaBase = computed(() => this.accesoBaseService.resolverPermisos());

  readonly parametrosCargaOverlay = computed((): ParametrosCargaOverlayPresentacion | null => {
    if (this.preparacionExterna() && !this.parametrosRedirigiendo()) {
      return null;
    }
    if (this.parametrosRedirigiendo()) {
      return {
        titulo: 'Abriendo parámetros',
        mensaje: 'Preparando el mantenedor del período seleccionado.',
      };
    }
    if (this.parametrosLoading()) {
      return {
        titulo: 'Cargando parámetros',
        mensaje: 'Consultando la configuración normativa y operativa del período.',
      };
    }
    if (this.parametrosValidando()) {
      return {
        titulo: 'Preparando nómina',
        mensaje: 'Revisando parámetros y configuración guardada antes de continuar.',
      };
    }
    return null;
  });

  readonly parametrosAlertaTipo = computed((): 'error' | 'bloqueo' | 'revision' | 'oficiales' | 'diferencias' | null => {
    if (this.parametrosLoading()) return null;
    if (this.parametrosError()) return 'error';
    if (this.hayDiferenciasBase()) return 'diferencias';
    const resumen = this.parametrosResumen();
    if (!resumen) return null;
    if (resumen.bloqueosPreparacion > 0) return 'bloqueo';
    if (resumen.advertenciasOficiales > 0) return 'oficiales';
    if (resumen.requiereRevision > 0) return 'revision';
    return null;
  });

  readonly alertaRevisionTitulo = computed(() => {
    const resumen = this.parametrosResumen();
    const bloqueos = resumen?.bloqueos ?? 0;
    if (bloqueos > 0) {
      const etiquetaItem = bloqueos === 1 ? 'parámetro obligatorio pendiente' : 'parámetros obligatorios pendientes';
      return `Hay ${bloqueos} ${etiquetaItem}`;
    }
    const cantidad = resumen?.requiereRevision ?? 0;
    const etiquetaItem = cantidad === 1 ? 'ítem' : 'ítems';
    const etiquetaVerbo = cantidad === 1 ? 'requiere' : 'requieren';
    return `Hay ${cantidad} ${etiquetaItem} que ${etiquetaVerbo} revisión`;
  });

  readonly alertaRevisionDescripcion = computed(() => {
    const resumen = this.parametrosResumen();
    if ((resumen?.bloqueos ?? 0) > 0) {
      return 'Puede confirmar los parámetros como están o corregirlos primero.';
    }
    const cantidad = resumen?.requiereRevision ?? 0;
    if (cantidad === 0) return '';
    return 'Puede confirmar los parámetros de todos modos. El cálculo los revisa otra vez.';
  });

  readonly alertaBloqueoTitulo = computed(() => {
    const cantidad = this.parametrosResumen()?.bloqueosPreparacion ?? 0;
    const etiquetaItem = cantidad === 1
      ? 'parámetro obligatorio pendiente'
      : 'parámetros obligatorios pendientes';
    return `Hay ${cantidad} ${etiquetaItem}`;
  });

  readonly alertaBloqueoDescripcion = computed(() => {
    const cantidad = this.parametrosResumen()?.bloqueosPreparacion ?? 0;
    const etiquetaAccion = cantidad === 1 ? 'Corríjalo' : 'Corríjalos';
    return `${etiquetaAccion} en Parámetros antes de preparar la nómina.`;
  });

  readonly alertaOficialesTitulo = computed(() => {
    const cantidad = this.parametrosResumen()?.advertenciasOficiales ?? 0;
    const etiquetaItem = cantidad === 1
      ? 'oficial pendiente, no bloqueante'
      : 'oficiales pendientes, no bloqueantes';
    return `Hay ${cantidad} ${etiquetaItem}`;
  });

  readonly alertaOficialesDescripcion = computed(() =>
    'Puede preparar la nómina. Estos valores oficiales mensuales se actualizarán cuando estén disponibles.',
  );

  constructor() {
    effect(() => {
      const contexto = this.contextoParametros();
      if (!contexto) {
        this.parametrosLoading.set(false);
        return;
      }
      void this.cargarParametrosResumen(contexto);
    });
    effect(() => {
      if (this.parametrosLoading() || this.parametrosValidando()) {
        this.orquestador.establecerAyudaAvance(null);
        return;
      }
      const resumen = this.parametrosResumen();
      if (!resumen) {
        this.orquestador.establecerAyudaAvance(null);
        return;
      }
      if (this.hayBaseParametrosGuardada()) {
        this.orquestador.establecerAyudaAvance(
          ayudaAvanceParametrosConBase({
            esAdmin: this.permisosRecargaBase().puedeRecargarBase,
            hayDiferencias: this.hayDiferenciasBase(),
          }),
          this.hayDiferenciasBase() ? 'revision' : null,
        );
        return;
      }
      if (resumen.bloqueosPreparacion > 0) {
        this.orquestador.establecerAyudaAvance(
          'Complete los datos pendientes del mes antes de preparar la nómina.',
          'bloqueo',
        );
        return;
      }
      if (resumen.advertenciasOficiales > 0) {
        this.orquestador.establecerAyudaAvance(
          'Hay oficiales mensuales pendientes. No bloquean la preparación del período.',
          'revision',
        );
        return;
      }
      if (resumen.requiereRevision > 0) {
        this.orquestador.establecerAyudaAvance('Hay observaciones pendientes. Revíselas antes de continuar.', 'revision');
        return;
      }
      this.orquestador.establecerAyudaAvance(null);
    });
  }

  ngOnInit(): void {
    const limpiarAccionPrincipal = this.orquestador.registrarAccionPrincipal(() => void this.prepararNomina());
    this.destroyRef.onDestroy(() => {
      limpiarAccionPrincipal();
      this.orquestador.establecerAyudaAvance(null);
    });
  }

  evaluarAvance(destinoPaso: PayrollStepId): void {
    const estado = this.obtenerEstadoPendientesPasoParametros();
    if (estado.resultado === 'bloqueado') {
      const resumen = this.parametrosResumen();
      this.orquestador.modalAvanceParametros.set({
        tipo: 'bloqueo',
        pendientes: (resumen?.pendientesPreparacion ?? []).map((item) => `${item.titulo}: ${item.detalle ?? 'Pendiente'}`),
      });
      return;
    }
    if (estado.resultado === 'advertencia') {
      this.orquestador.modalAvanceParametros.set({ tipo: 'revision', destinoPaso });
      return;
    }
    this.orquestador.modalAvanceParametros.set(null);
    this.avanceSolicitado.emit(destinoPaso);
  }

  confirmarAvanceConRevision(): void {
    const modal = this.orquestador.modalAvanceParametros();
    if (modal?.tipo !== 'revision') return;
    this.orquestador.modalAvanceParametros.set(null);
    this.avanceSolicitado.emit(modal.destinoPaso);
  }

  cerrarModalAvanceParametros(): void {
    this.orquestador.modalAvanceParametros.set(null);
  }

  irAPendientesParametros(): void {
    this.orquestador.modalAvanceParametros.set(null);
    this.abrirModalPendientesParametros('preparacion');
  }

  abrirTablaDiferencias(): void {
    const diferencias = this.estadoBase()?.comparacion?.diferencias ?? [];
    if (diferencias.length === 0) return;
    this.orquestador.modalTablaDiferenciasParametrosBase.set({ diferencias });
  }

  abrirModalPendientesParametros(tipo: ModalPendientesParametrosTipo): void {
    this.modalPendientesParametros.set({ tipo });
  }

  cerrarModalPendientesParametros(): void {
    this.modalPendientesParametros.set(null);
  }

  tituloModalPendientesParametros(tipo: ModalPendientesParametrosTipo): string {
    return tipo === 'preparacion' ? 'Pendientes para preparar' : 'Oficiales pendientes';
  }

  mensajeModalPendientesParametros(tipo: ModalPendientesParametrosTipo): string {
    return tipo === 'preparacion'
      ? 'Complete estos datos del mes antes de preparar la nómina.'
      : 'Estos oficiales mensuales no bloquean la preparación del período.';
  }

  itemsModalPendientesParametros(tipo: ModalPendientesParametrosTipo): ParametroResumenBloqueo[] {
    return tipo === 'preparacion'
      ? (this.parametrosResumen()?.pendientesPreparacion ?? [])
      : (this.parametrosResumen()?.advertenciasNoBloqueantes ?? []);
  }

  gruposModalPendientesParametros(tipo: ModalPendientesParametrosTipo): GrupoModalPendientesParametros[] {
    return this.agruparPendientesParametros(this.itemsModalPendientesParametros(tipo)).map(([areaId, bloqueos]) => ({
      areaId,
      titulo: this.parametroAreaTitulo(areaId),
      cantidad: bloqueos.length,
      bloqueos,
    }));
  }

  async confirmarGuardarBaseYContinuar(): Promise<void> {
    const modal = this.orquestador.modalPrepararNomina();
    if (!modal) return;
    try {
      await this.ejecutarGuardadoBase(modal.resumen, 'recienGuardada');
      this.orquestador.modalPrepararNomina.set(null);
    } catch (error) {
      console.error('[Nómina V2] Error guardando base de parámetros', error);
      this.parametrosError.set(this.mensajeErrorPersistenciaBase(error));
      this.resumenActualizado.emit();
    }
  }

  async confirmarMantenerBaseYContinuar(): Promise<void> {
    const modal = this.orquestador.modalDiferenciasParametrosBase();
    if (!modal) return;
    this.orquestador.modalDiferenciasParametrosBase.set(null);
    const origen = this.parametrosBaseService.origenTrasAccionDiferencias('mantener');
    try {
      await this.parametrosBaseService.registrarMantenerBaseConDiferencias(
        modal.idCalculoPeriodoBase,
        modal.resumen,
        this.contextoParametros(),
      );
      await this.actualizarEstadoBase(modal.resumen.periodo, this.contextoParametros());
      this.orquestador.registrarOrigenBaseAlAvanzar(origen, modal.idCalculoPeriodoBase);
      await this.orquestador.recomputarTrazabilidad(false);
      this.continuarHaciaAlcance(modal.resumen);
    } catch (error) {
      console.error('[Nómina V2] Error registrando mantener base con diferencias', error);
      this.parametrosError.set(this.mensajeErrorPersistenciaBase(error));
      this.resumenActualizado.emit();
    }
  }

  solicitarActualizarBase(): void {
    if (this.interceptarRecargaBaseGuardada(() => this.abrirModalActualizarBaseDesdeDiferencias())) {
      return;
    }
    this.abrirModalActualizarBaseDesdeDiferencias();
  }

  async confirmarActualizarBaseYContinuar(): Promise<void> {
    const modal = this.orquestador.modalActualizarParametrosBase();
    if (!modal) return;
    await this.ejecutarConfirmarActualizarBase(modal.resumen);
  }

  confirmarRecargaBaseParametrosAdmin(): void {
    const accion = this.accionPendienteTrasConfirmacionAdmin;
    this.accionPendienteTrasConfirmacionAdmin = null;
    this.orquestador.modalAccesoBaseParametros.set(null);
    accion?.();
  }

  cerrarModalAccesoBaseParametros(): void {
    this.accionPendienteTrasConfirmacionAdmin = null;
    this.orquestador.modalAccesoBaseParametros.set(null);
  }

  private async ejecutarConfirmarActualizarBase(resumen: NominaParametrosResumen): Promise<void> {
    try {
      await this.ejecutarGuardadoBase(resumen, 'actualizadaExplicitamente');
      this.orquestador.modalActualizarParametrosBase.set(null);
    } catch (error) {
      console.error('[Nómina V2] Error actualizando base de parámetros', error);
      this.parametrosError.set(this.mensajeErrorPersistenciaBase(error));
      this.resumenActualizado.emit();
    }
  }

  async cargarParametrosResumen(contexto: NominaParametrosContext): Promise<void> {
    const token = ++this.tokenCargaPeriodo;
    this.parametrosLoading.set(true);
    this.parametrosError.set(null);
    try {
      const resumen = await this.parametrosResumenService.obtenerResumenParaNomina(contexto);
      if (token !== this.tokenCargaPeriodo) return;
      this.parametrosResumen.set(resumen);
      this.actualizarContextoTrazabilidad(resumen);
      await this.actualizarEstadoBase(resumen.periodo, contexto);
      if (token !== this.tokenCargaPeriodo) return;
      this.resumenActualizado.emit();
    } catch (error) {
      if (token !== this.tokenCargaPeriodo) return;
      console.error('[Nómina V2] Error cargando parámetros', error);
      this.parametrosError.set('No fue posible cargar el resumen de parámetros.');
      this.resumenActualizado.emit();
    } finally {
      if (token !== this.tokenCargaPeriodo) return;
      this.parametrosLoading.set(false);
      this.resumenActualizado.emit();
    }
  }

  async prepararNomina(): Promise<void> {
    await this.ejecutarPrepararNomina();
  }

  private async ejecutarPrepararNomina(): Promise<void> {
    const contexto = this.contextoParametros();
    if (!esContextoParametrosCompleto(contexto)) {
      this.parametrosError.set('La nómina aún no está lista para consultar parámetros.');
      return;
    }
    this.parametrosValidando.set(true);
    this.parametrosError.set(null);
    this.resumenActualizado.emit();
    try {
      const resumen = await this.parametrosResumenService.obtenerResumenParaNomina(contexto);
      if (this.contextoParametros()?.nominaPeriodoId !== contexto.nominaPeriodoId) return;
      this.parametrosResumen.set(resumen);
      this.actualizarContextoTrazabilidad(resumen);
      const estadoBase = await this.actualizarEstadoBase(resumen.periodo, contexto);
      if (this.contextoParametros()?.nominaPeriodoId !== contexto.nominaPeriodoId) return;
      this.resumenActualizado.emit();

      const rama = this.parametrosBaseService.resolverRamaAccionPreparacion(resumen, estadoBase);
      switch (rama.tipo) {
        case 'bloqueado':
          this.orquestador.modalAvanceParametros.set({
            tipo: 'bloqueo',
            pendientes: rama.pendientes.map((item) => `${item.titulo}: ${item.detalle ?? 'Pendiente'}`),
          });
          break;
        case 'guardar': {
          const preview = await this.parametrosBaseService.construirVistaPreviaParametrosBase(resumen, resumen.periodo);
          this.orquestador.modalPrepararNomina.set({ preview, resumen });
          break;
        }
        case 'continuar':
          this.orquestador.registrarOrigenBaseAlAvanzar(rama.origen, rama.idCalculoPeriodoBase);
          await this.orquestador.recomputarTrazabilidad(false);
          this.continuarHaciaAlcance(resumen);
          break;
        case 'diferencias':
          this.orquestador.modalDiferenciasParametrosBase.set({
            resumen: rama.resumen,
            idCalculoPeriodoBase: rama.idCalculoPeriodoBase,
            diferencias: rama.diferencias,
          });
          break;
      }
    } catch (error) {
      console.error('[Nómina V2] Error preparando nómina', error);
      this.parametrosError.set(this.mensajeErrorPreparacion(error));
      this.resumenActualizado.emit();
    } finally {
      this.parametrosValidando.set(false);
      this.resumenActualizado.emit();
    }
  }

  /** Abre Parámetros en el mes de la nómina, que puede no ser el que se está trabajando. */
  irAParametros(pestana: PestanaParametros): void {
    this.parametrosRedirigiendo.set(true);
    const periodo = this.parametrosResumen()?.periodo;
    void this.router
      .navigate(['/parametros'], { queryParams: { pestana, periodo } })
      .catch(() => this.parametrosRedirigiendo.set(false));
  }

  /** Mapea los bloqueos al contrato de `MessageBoxSection` agrupando por área. */
  sectionsPendientesParaMessageBox(tipo: ModalPendientesParametrosTipo): MessageBoxSection[] {
    const grupos = this.gruposModalPendientesParametros(tipo);
    return grupos.map((grupo) => ({
      title: `${grupo.titulo} (${grupo.cantidad})`,
      tone: tipo === 'preparacion' ? 'warning' : 'attention',
      items: grupo.bloqueos.map((bloqueo) => `${bloqueo.titulo}: ${bloqueo.detalle ?? 'Pendiente'}`),
    }));
  }

  parametroAreaTitulo(areaId: ParametroResumenAreaId): string {
    return this.parametrosResumen()?.areas.find((area) => area.id === areaId)?.titulo ?? areaId;
  }

  private abrirModalActualizarBaseDesdeDiferencias(): void {
    const modal = this.orquestador.modalDiferenciasParametrosBase();
    if (!modal) return;
    this.orquestador.modalDiferenciasParametrosBase.set(null);
    this.orquestador.modalActualizarParametrosBase.set({ resumen: modal.resumen });
  }

  private interceptarRecargaBaseGuardada(accion: () => void): boolean {
    const contexto = this.contextoParametros();
    const evaluacion = this.accesoBaseService.evaluarIntentoRecarga(
      this.hayBaseParametrosGuardada(),
      contexto?.periodo ?? this.periodoActivo.periodoYm(),
    );
    if (!this.accesoBaseService.debeInterceptarRecarga(evaluacion)) {
      return false;
    }
    const modal = this.accesoBaseService.modalParaEvaluacion(evaluacion);
    if (modal) {
      if (evaluacion.accion === 'confirmar') {
        this.accionPendienteTrasConfirmacionAdmin = accion;
      }
      this.orquestador.modalAccesoBaseParametros.set(modal);
    }
    return true;
  }

  private async ejecutarGuardadoBase(
    resumen: NominaParametrosResumen,
    origen: OrigenBaseParametrosAlAvanzar,
  ): Promise<void> {
    const contexto = this.contextoParametros();
    const guardado = origen === 'actualizadaExplicitamente'
      ? await this.parametrosBaseService.actualizarSnapshotParametrosBase(resumen, contexto)
      : await this.parametrosBaseService.guardarSnapshotParametrosBase(resumen, origen, contexto);
    await this.actualizarEstadoBase(resumen.periodo, contexto);
    this.orquestador.registrarOrigenBaseAlAvanzar(origen, guardado.idCalculoPeriodoBase);
    await this.orquestador.recomputarTrazabilidad(false);
    this.continuarHaciaAlcance(resumen);
  }

  private continuarHaciaAlcance(resumen: NominaParametrosResumen): void {
    this.actualizarContextoTrazabilidad(resumen);
    this.orquestador.modalAvanceParametros.set(null);
    this.avanceSolicitado.emit('dotacion');
  }

  private async actualizarEstadoBase(periodo: string, contexto: NominaParametrosContext | null = this.contextoParametros()) {
    const estado = contexto
      ? await this.parametrosBaseService.obtenerEstadoBaseNomina(contexto)
      : await this.parametrosBaseService.obtenerEstadoBasePeriodo(periodo);
    this.orquestador.estadoParametrosBase.set(estado);
    return estado;
  }

  private actualizarContextoTrazabilidad(resumen: NominaParametrosResumen): void {
    const contexto = this.contextoParametros();
    this.orquestador.actualizarContextoTrazabilidad({
      periodo: resumen.periodo,
      nominaPeriodoId: contexto?.nominaPeriodoId ?? resumen.nominaPeriodoId ?? null,
      parametrosResumen: {
        seccionesListas: resumen.seccionesListas,
        seccionesTotal: resumen.seccionesTotales,
        controlesVerificados: resumen.controlesVerificados,
        bloqueos: resumen.bloqueos,
        advertencias: resumen.requiereRevision,
      },
      parametrosBase: this.orquestador.origenBaseParametrosAlAvanzar()
        ? {
            origen: this.orquestador.origenBaseParametrosAlAvanzar()!,
            idCalculoPeriodoBase: this.orquestador.idCalculoPeriodoBase() ?? 0,
            fechaBaseGuardada: this.orquestador.estadoParametrosBase()?.fechaBaseGuardada ?? null,
          }
        : undefined,
    });
  }

  private mensajeErrorPersistenciaBase(error: unknown): string {
    const detalle = error instanceof Error ? error.message : '';
    if (/row-level security|RLS|permission denied/i.test(detalle)) {
      return 'No fue posible guardar la configuración de parámetros. Su sesión no tiene permiso de escritura. Inicie sesión nuevamente o pida acceso a administración.';
    }
    return mensajeErrorAccion(error, 'guardar la configuración de parámetros');
  }

  private mensajeErrorPreparacion(error: unknown): string {
    const detalle = error instanceof Error ? error.message : '';
    if (/row-level security|RLS|permission denied/i.test(detalle)) {
      return 'No fue posible consultar o guardar la configuración de parámetros por permisos de la sesión.';
    }
    return mensajeErrorAccion(error, 'preparar la nómina con la configuración guardada');
  }

  private obtenerEstadoPendientesPasoParametros(): EstadoPendientesPasoParametros {
    const resumen = this.parametrosResumen();
    const tieneBloqueos = (resumen?.bloqueosPreparacion ?? 0) > 0;
    const tieneRevisiones = (resumen?.requiereRevision ?? 0) > 0 || (resumen?.advertenciasOficiales ?? 0) > 0;
    const puedeContinuar = resumen?.puedePreparar ?? false;
    let resultado: ResultadoValidacionPaso = 'permitido';
    if (tieneBloqueos) {
      resultado = 'bloqueado';
    } else if (tieneRevisiones) {
      resultado = 'advertencia';
    }
    return { tieneBloqueos, tieneRevisiones, puedeContinuar, resultado };
  }

  private agruparPendientesParametros(
    bloqueos: readonly ParametroResumenBloqueo[],
  ): Array<[ParametroResumenAreaId, ParametroResumenBloqueo[]]> {
    const grupos = new Map<ParametroResumenAreaId, ParametroResumenBloqueo[]>();
    for (const bloqueo of bloqueos) {
      const grupo = grupos.get(bloqueo.areaId) ?? [];
      grupo.push(bloqueo);
      grupos.set(bloqueo.areaId, grupo);
    }
    return [...grupos.entries()];
  }
}
