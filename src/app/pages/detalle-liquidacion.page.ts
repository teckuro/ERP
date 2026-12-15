import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideAngularModule } from 'lucide-angular';

import { mensajeErrorSupabaseParaUsuario } from '../core/errors/erp-supabase-user-message';
import {
  DocumentoLiquidacionService,
  type DocumentoLiquidacionEmpresa,
} from '../core/services/documento-liquidacion.service';
import { WorkspaceLoadingComponent } from '../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import { MessageBoxComponent } from '../shared/components/ui/feedback/message-box/message-box.component';
import { LiquidacionDetallePanelComponent } from '../features/liquidaciones-oficiales/components/liquidacion-detalle-panel/liquidacion-detalle-panel';
import { LiquidacionPreviewModalComponent } from '../features/nomina-mensual/generador/components/liquidacion-preview-modal/liquidacion-preview-modal.component';
import { LiquidacionesOficialesService } from '../features/liquidaciones-oficiales/services/liquidaciones-oficiales.service';
import { NominaPeriodoService } from '../features/nomina-mensual/services/nomina-periodo.service';
import type { EstadoNomina } from '../features/nomina-mensual/models/nomina-periodo.models';
import type { LiquidacionConcepto, LiquidacionEmision, LiquidacionRevisionEvento, LiquidacionTrabajador } from '../features/liquidaciones-oficiales/models/liquidacion-oficial.model';
import { LiquidacionesModalHistorialTrabajadorComponent } from '../features/liquidaciones-oficiales/components/liquidaciones-modal-historial-trabajador/liquidaciones-modal-historial-trabajador.component';
import {
  LiquidacionesModalAccionLoteComponent,
  type ConfirmacionAccionLote,
} from '../features/liquidaciones-oficiales/components/liquidaciones-modal-accion-lote/liquidaciones-modal-accion-lote.component';
import type { LiquidacionCalculada } from '../features/nomina-mensual/models/proceso-mensual.model';
import {
  buildLiquidacionAccionUiView,
  estadoInicialLiquidacionUi,
  siguienteEstadoLiquidacionUi,
  type LiquidacionAccionUiAction,
  type LiquidacionAccionUiEstado,
} from '../features/liquidaciones-oficiales/rules/liquidaciones-acciones-ui.rules';
import { mapLiquidacionOficialAPreview, mapDocumentoExtrasDesdeLiquidacionOficial } from '../features/liquidaciones-oficiales/rules/liquidaciones-preview.mapper';
import { ParametrosGeneralesService } from '../features/parametros-generales/services/parametros-generales.service';
import { EmpleadosService } from '../features/empleados/services/empleados.service';
import { EmpresasService } from '../features/empresas/services/empresas.service';
import type {
  LiquidacionDocumentoCierreInput,
  LiquidacionDocumentoDetalleInput,
  LiquidacionDocumentoTrabajadorMetaInput,
} from '../shared/components/documento-liquidacion-sheet';
import { esLiquidacionesSoloLectura } from '../features/nomina-mensual/rules/nomina-liquidaciones-internas-ui.rules';
import { bindShellPageContext } from '../layout/shell-page-context.binding';
import { ErpPermisosRemuneracionesService } from '../core/auth/erp-permisos-remuneraciones.service';

function etiquetaCanalEmision(canal: LiquidacionEmision['canal']): string {
  return canal === 'impresion_navegador' ? 'Impresión' : 'Vista oficial';
}

@Component({
  selector: 'app-detalle-liquidacion-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    LucideAngularModule,
    WorkspaceLoadingComponent,
    MessageBoxComponent,
    LiquidacionDetallePanelComponent,
    LiquidacionPreviewModalComponent,
    LiquidacionesModalHistorialTrabajadorComponent,
    LiquidacionesModalAccionLoteComponent,
  ],
  template: `
    <section class="liq-det-page" aria-label="Detalle de liquidación">
      <header class="liq-det-page__head">
        <div>
          <p class="liq-det-page__eyebrow">Liquidación por trabajador</p>
          <h1>{{ trabajador()?.nombreTrabajador || 'Detalle de liquidación' }}</h1>
          @if (periodoLabel(); as periodo) {
            <p class="liq-det-page__meta">{{ periodo }}</p>
          }
        </div>
        <a class="liq-det-page__back" [routerLink]="rutaListado()" [queryParams]="queryListado()">
          <lucide-icon name="arrow-left" aria-hidden="true"></lucide-icon>
          {{ etiquetaVolver() }}
        </a>
      </header>

      @if (cargando()) {
        <app-workspace-loading
          scope="shell"
          title="Cargando liquidación"
          message="Estamos consultando el comprobante del trabajador."
        />
      } @else if (error()) {
        <p class="liq-det-page__meta" role="status">No se pudo cargar el comprobante.</p>
      } @else if (trabajador(); as fila) {
        @if (soloLectura()) {
          <p class="liq-det-page__note" role="status">
            Nómina cerrada o anulada. Puede revisar e imprimir, pero no modificar estados.
          </p>
        }

        @if (ultimaEmision(); as emision) {
          <p class="liq-det-page__emision" role="status">
            Última visualización: {{ etiquetaCanalEmision(emision.canal) }} ·
            {{ formatearFecha(emision.emitidoEn) }}
          </p>
        }

        <div class="liq-det-page__actions">
          @if (accionView().primaryAction; as primary) {
            <button
              type="button"
              class="liq-det-page__icon-btn is-primary"
              [title]="primary.ariaLabel"
              [attr.aria-label]="primary.ariaLabel"
              (click)="ejecutarAccion(primary)"
            >
              <lucide-icon [name]="primary.icon" aria-hidden="true"></lucide-icon>
            </button>
          }
          <button
            type="button"
            class="liq-det-page__icon-btn"
            title="Ver historial de movimientos"
            aria-label="Ver historial de movimientos"
            (click)="abrirHistorial()"
          >
            <lucide-icon name="history" aria-hidden="true"></lucide-icon>
          </button>
          <button
            type="button"
            class="liq-det-page__icon-btn"
            title="Ver e imprimir"
            aria-label="Ver e imprimir"
            (click)="abrirPreview()"
          >
            <lucide-icon name="file-text" aria-hidden="true"></lucide-icon>
          </button>
        </div>

        <app-liquidacion-detalle-panel
          [trabajador]="fila"
          [conceptos]="conceptos()"
          [estadoTrabajador]="estadoTrabajadorUi()"
        />
      }

      <app-liquidaciones-modal-historial-trabajador
        [abierto]="!!historialTrabajador()"
        [trabajador]="historialTrabajador()"
        [eventos]="historialEventos()"
        [emisiones]="historialEmisiones()"
        [cargando]="historialCargando()"
        [error]="historialError()"
        (cerrar)="cerrarHistorial()"
      />

      <app-liquidaciones-modal-accion-lote
        [abierto]="pagoAbierto()"
        accion="registrar_pago"
        [aplicables]="trabajador() ? [trabajador()!] : []"
        [guardando]="pagoGuardando()"
        [error]="pagoError()"
        (confirmar)="confirmarPago($event)"
        (cerrar)="cerrarPago()"
      />

      @if (previewLiquidacion(); as liqPdf) {
        <app-liquidacion-preview-modal
          modoEmision="oficial"
          [borrador]="estadoRevision() === 'pendiente_autorizar'"
          [liquidacion]="liqPdf"
          [empresa]="
            empresaDocumento() ?? {
              razonSocial: empresaNombre() || 'Empleador',
              rut: null,
              direccion: null,
            }
          "
          [nomina]="{
            periodo: periodoNomina() || liqPdf.periodo,
            fechaPago: fechaPagoNomina(),
          }"
          [trabajadorMeta]="previewExtras()?.trabajadorMeta ?? null"
          [detalle]="previewExtras()?.detalle ?? null"
          [cierre]="previewExtras()?.cierre ?? null"
          [numeroDocumento]="previewExtras()?.numeroDocumento ?? null"
          [fechaEmision]="previewExtras()?.fechaEmision ?? null"
          (cerrar)="cerrarPreview()"
          (imprimirSolicitado)="imprimirPreview()"
        ></app-liquidacion-preview-modal>
      }

      @if (error(); as mensaje) {
        <app-message-box
          mode="modal"
          variant="danger"
          title="No se pudo cargar"
          [message]="mensaje"
          secondaryLabel="Cerrar"
          primaryLabel="Volver a liquidaciones"
          [dismissible]="true"
          (secondary)="volverListado()"
          (dismiss)="volverListado()"
          (action)="volverListado()"
        />
      }
    </section>
  `,
  styles: [
    `
      .liq-det-page {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        gap: 12px;
        min-height: 0;
        padding: 12px 16px;
        overflow: auto;
      }
      .liq-det-page__head {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        align-items: flex-start;
      }
      .liq-det-page__eyebrow {
        margin: 0;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #64748b;
      }
      .liq-det-page__head h1 {
        margin: 4px 0 0;
        font-size: 18px;
        font-weight: 600;
        color: #0f172a;
      }
      .liq-det-page__meta {
        margin: 4px 0 0;
        font-size: 13px;
        color: #64748b;
      }
      .liq-det-page__back {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        color: #1e3a8a;
        text-decoration: none;
      }
      .liq-det-page__emision {
        margin: 0;
        padding: 8px 10px;
        border: 1px solid #e2e8f0;
        border-radius: 6px;
        background: #f8fafc;
        font-size: 12px;
        color: #475569;
      }
      .liq-det-page__note {
        margin: 0;
        padding: 8px 10px;
        border: 1px solid #e2e8f0;
        border-radius: 6px;
        background: #f8fafc;
        font-size: 12px;
        color: #475569;
      }
      .liq-det-page__actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .liq-det-page__icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        padding: 0;
        border: 1px solid #e2e8f0;
        border-radius: 5px;
        background: #fff;
        color: #334155;
        cursor: pointer;
      }
      .liq-det-page__icon-btn lucide-icon {
        width: 16px;
        height: 16px;
      }
      .liq-det-page__icon-btn.is-primary {
        border-color: #1e3a8a;
        background: #1e3a8a;
        color: #fff;
      }
      .liq-det-page__icon-btn:focus-visible {
        outline: 2px solid #1e3a8a;
        outline-offset: 1px;
      }
    `,
  ],
})
export class DetalleLiquidacionPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(LiquidacionesOficialesService);
  private readonly nominaService = inject(NominaPeriodoService);
  private readonly documentoLiquidacion = inject(DocumentoLiquidacionService);
  private readonly parametrosGenerales = inject(ParametrosGeneralesService);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly empresasService = inject(EmpresasService);

  readonly etiquetaCanalEmision = etiquetaCanalEmision;

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly trabajador = signal<LiquidacionTrabajador | null>(null);
  readonly conceptos = signal<LiquidacionConcepto[]>([]);
  readonly ultimaEmision = signal<LiquidacionEmision | null>(null);
  readonly estadoRevision = signal<LiquidacionAccionUiEstado>('pendiente_autorizar');
  readonly empresaNombre = signal<string | null>(null);
  readonly periodoNomina = signal<string | null>(null);
  readonly fechaPagoNomina = signal<string | null>(null);
  readonly previewLiquidacion = signal<LiquidacionCalculada | null>(null);
  readonly previewExtras = signal<{
    trabajadorMeta: LiquidacionDocumentoTrabajadorMetaInput;
    detalle: LiquidacionDocumentoDetalleInput;
    cierre: LiquidacionDocumentoCierreInput;
    numeroDocumento: string;
    fechaEmision: string | null;
  } | null>(null);
  readonly empresaDocumento = signal<DocumentoLiquidacionEmpresa | null>(null);

  readonly historialTrabajador = signal<LiquidacionTrabajador | null>(null);

  readonly historialEventos = signal<readonly LiquidacionRevisionEvento[]>([]);

  readonly historialEmisiones = signal<readonly LiquidacionEmision[]>([]);

  readonly historialCargando = signal(false);

  readonly historialError = signal<string | null>(null);

  readonly queryParams = toSignal(this.route.queryParams, { initialValue: {} });
  readonly idTrabajador = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });

  readonly soloLectura = computed(() => {
    const estado = this.nominaEstado();
    return estado != null && esLiquidacionesSoloLectura(estado);
  });

  private readonly permisos = inject(ErpPermisosRemuneracionesService);

  /** I-8: el perfil de consulta no ve acciones de revisión, aunque la nómina esté abierta. */
  readonly puedeEscribir = computed(
    () => !this.soloLectura() && (this.permisos.permisosModulos()['liquidaciones']?.editar ?? false),
  );

  readonly nominaEstado = signal<EstadoNomina | null>(null);

  readonly accionView = computed(() =>
    buildLiquidacionAccionUiView(this.estadoRevision(), { soloLectura: !this.puedeEscribir() }),
  );

  readonly estadoTrabajadorUi = computed(() => {
    const view = this.accionView();
    return { label: view.estadoLabel, tono: view.estadoTone };
  });

  readonly periodoLabel = computed(() => {
    const periodo = this.periodoNomina();
    const empresa = this.empresaNombre();
    if (periodo && empresa) return `${empresa} · ${periodo}`;
    return periodo;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    bindShellPageContext(
      destroyRef,
      () => ({
        breadcrumbs: [
          { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
          { label: 'Liquidaciones', path: '/remuneraciones/liquidaciones' },
          { label: this.trabajador()?.nombreTrabajador ?? 'Detalle' },
        ],
      }),
    );

    void this.cargar();
  }

  rutaListado(): string {
    return '/remuneraciones/liquidaciones';
  }

  queryListado(): Record<string, string> {
    const params = this.queryParams() as Record<string, unknown>;
    const nominaPeriodoId = params['nominaPeriodoId'];
    return typeof nominaPeriodoId === 'string' && nominaPeriodoId.trim()
      ? { nominaPeriodoId: nominaPeriodoId.trim() }
      : {};
  }

  etiquetaVolver(): string {
    return this.queryListado()['nominaPeriodoId']
      ? 'Volver al listado de trabajadores'
      : 'Volver a liquidaciones';
  }

  volverListado(): void {
    void this.router.navigate([this.rutaListado()], { queryParams: this.queryListado() });
  }

  formatearFecha(value: string): string {
    return new Intl.DateTimeFormat('es-CL', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
  }

  private async cargar(): Promise<void> {
    const raw = this.idTrabajador().get('id');
    const id = Number(raw);
    if (!Number.isFinite(id) || id <= 0) {
      this.error.set('La liquidación solicitada no es válida.');
      this.cargando.set(false);
      return;
    }

    this.cargando.set(true);
    this.error.set(null);
    try {
      const [trabajador, conceptos, emision] = await Promise.all([
        this.service.obtenerTrabajadorLiquidacion(id),
        this.service.obtenerDetalleTrabajador(id),
        this.service.obtenerUltimaEmisionTrabajador(id).catch(() => null),
      ]);
      if (!trabajador) {
        this.error.set('No encontramos la liquidación del trabajador.');
        return;
      }
      this.trabajador.set(trabajador);
      this.conceptos.set(conceptos);
      this.ultimaEmision.set(emision);
      this.estadoRevision.set(estadoInicialLiquidacionUi(trabajador));

      const params = this.queryParams() as Record<string, unknown>;
      const nominaId = typeof params['nominaPeriodoId'] === 'string' ? params['nominaPeriodoId'] : null;
      if (nominaId) {
        const nomina = await this.nominaService.obtenerNomina(nominaId);
        this.empresaNombre.set(nomina?.empresaNombre ?? null);
        this.periodoNomina.set(nomina?.periodo ?? null);
        this.fechaPagoNomina.set(nomina?.fechaPago ?? null);
        this.nominaEstado.set(nomina?.estado ?? null);
      }
    } catch (err) {
      this.error.set(mensajeErrorSupabaseParaUsuario(err, 'cargar el detalle de la liquidación'));
    } finally {
      this.cargando.set(false);
    }
  }

  async abrirHistorial(): Promise<void> {
    const trabajador = this.trabajador();
    if (!trabajador) return;
    this.historialTrabajador.set(trabajador);
    this.historialEventos.set([]);
    this.historialEmisiones.set([]);
    this.historialError.set(null);
    this.historialCargando.set(true);

    try {
      const { eventos, emisiones } = await this.service.consultarHistorialRevisionTrabajador(
        trabajador.idLiquidacionTrabajador,
      );
      if (this.historialTrabajador()?.idLiquidacionTrabajador === trabajador.idLiquidacionTrabajador) {
        this.historialEventos.set(eventos);
        this.historialEmisiones.set(emisiones);
      }
    } catch (err) {
      if (this.historialTrabajador()?.idLiquidacionTrabajador === trabajador.idLiquidacionTrabajador) {
        this.historialError.set(
          mensajeErrorSupabaseParaUsuario(err, 'cargar el historial de la liquidación'),
        );
      }
    } finally {
      if (this.historialTrabajador()?.idLiquidacionTrabajador === trabajador.idLiquidacionTrabajador) {
        this.historialCargando.set(false);
      }
    }
  }

  cerrarHistorial(): void {
    this.historialTrabajador.set(null);
    this.historialEventos.set([]);
    this.historialEmisiones.set([]);
    this.historialCargando.set(false);
    this.historialError.set(null);
  }

  readonly pagoAbierto = signal(false);
  readonly pagoGuardando = signal(false);
  readonly pagoError = signal<string | null>(null);

  cerrarPago(): void {
    if (this.pagoGuardando()) return;
    this.pagoAbierto.set(false);
    this.pagoError.set(null);
  }

  /** LIQ-PAGO-01: el pago se guarda solo con forma y fecha; sin estado optimista. */
  async confirmarPago(confirmacion: ConfirmacionAccionLote): Promise<void> {
    const trabajador = this.trabajador();
    if (!trabajador || !confirmacion.pago || this.pagoGuardando()) return;
    this.pagoGuardando.set(true);
    this.pagoError.set(null);
    try {
      const actualizado = await this.service.guardarEstadoRevisionTrabajador(
        trabajador.idLiquidacionTrabajador,
        'pago_registrado',
        'registrar_pago',
        confirmacion.pago,
      );
      this.trabajador.set(actualizado);
      this.estadoRevision.set(actualizado.estadoRevision ?? 'pago_registrado');
      this.pagoAbierto.set(false);
    } catch (err) {
      this.pagoError.set(mensajeErrorSupabaseParaUsuario(err, 'registrar el pago'));
    } finally {
      this.pagoGuardando.set(false);
    }
  }

  ejecutarAccion(action: LiquidacionAccionUiAction): void {
    if (!this.puedeEscribir()) return;
    const trabajador = this.trabajador();
    if (!trabajador) return;
    // H2: la rectificación se resuelve creando la nómina rectificatoria en el Administrador.
    if (action.tipo === 'rectificar_nomina') {
      const nominaId = this.queryListado()['nominaPeriodoId'];
      void this.router.navigate(['/remuneraciones/nominas'], {
        queryParams: nominaId ? { rectificar: nominaId } : {},
      });
      return;
    }
    if (action.tipo === 'registrar_pago') {
      this.pagoError.set(null);
      this.pagoAbierto.set(true);
      return;
    }
    const siguiente = siguienteEstadoLiquidacionUi(this.estadoRevision(), action.tipo);
    if (siguiente === this.estadoRevision()) return;
    this.estadoRevision.set(siguiente);
    void this.service
      .guardarEstadoRevisionTrabajador(trabajador.idLiquidacionTrabajador, siguiente, action.tipo)
      .then((actualizado) => {
        this.trabajador.set(actualizado);
        this.estadoRevision.set(actualizado.estadoRevision ?? siguiente);
      })
      .catch(() => {
        this.error.set('No se pudo guardar el estado. Intente nuevamente.');
      });
  }

  async abrirPreview(): Promise<void> {
    const trabajador = this.trabajador();
    if (!trabajador) return;
    let conceptos = this.conceptos();
    if (!conceptos.length) {
      conceptos = await this.service.obtenerDetalleTrabajador(trabajador.idLiquidacionTrabajador);
      this.conceptos.set(conceptos);
    }
    if (!conceptos.length) {
      this.error.set('No hay conceptos materializados para mostrar la liquidación.');
      return;
    }
    const periodo = this.periodoNomina() ?? '—';
    await this.cargarEmpresaDocumento();
    const [parametros, ficha, configCliente, catalogos, idMutualEmpresa] = await Promise.all([
      periodo !== '—'
        ? this.parametrosGenerales.obtenerUltimoHastaPeriodo(periodo).catch(() => null)
        : Promise.resolve(null),
      trabajador.idPersona
        ? this.empleadosService.obtenerPorId(trabajador.idPersona).catch(() => null)
        : Promise.resolve(null),
      periodo !== '—'
        ? this.parametrosGenerales.obtenerClienteConfigVigente(periodo).catch(() => null)
        : Promise.resolve(null),
      periodo !== '—'
        ? this.parametrosGenerales.listarCatalogos(periodo).catch(() => null)
        : Promise.resolve(null),
      periodo !== '—'
        ? this.empresasService.obtenerIdMutualEmpresaActiva(periodo).catch(() => null)
        : Promise.resolve(null),
    ]);
    this.previewLiquidacion.set(mapLiquidacionOficialAPreview({ trabajador, conceptos, periodo }));
    this.previewExtras.set(
      mapDocumentoExtrasDesdeLiquidacionOficial({
        trabajador,
        conceptos,
        periodo,
        empresa: this.empresaDocumento(),
        parametros: parametros ? { uf: parametros.uf, utm: parametros.utm } : null,
        emision: this.ultimaEmision(),
        ficha,
        configCliente,
        catalogos,
        idMutualEmpresa,
      }),
    );
    // H1: ver no es emitir. La emisión se registra al imprimir.
  }

  cerrarPreview(): void {
    this.previewLiquidacion.set(null);
    this.previewExtras.set(null);
  }

  private async cargarEmpresaDocumento(): Promise<void> {
    if (this.empresaDocumento()) return;
    const empresa = await this.documentoLiquidacion.obtenerEmpresaDocumento(this.empresaNombre());
    this.empresaDocumento.set(empresa);
  }

  imprimirPreview(): void {
    const trabajador = this.trabajador();
    if (trabajador) {
      void this.service.registrarEmisionLiquidacionTrabajador(trabajador.idLiquidacionTrabajador, 'impresion_navegador')
        .then((emision) => this.ultimaEmision.set(emision))
        .catch(() => undefined);
    }
    if (typeof window !== 'undefined') window.print();
  }
}
