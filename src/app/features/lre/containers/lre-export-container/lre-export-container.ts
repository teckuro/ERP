import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import type { MessageBoxSection } from '../../../../shared/components/ui/feedback/message-box/message-box.types';
import { WorkspaceLoadingComponent } from '../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import { EstadoVacioComponent } from '../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { DataGridComponent } from '../../../../shared/components/ui/data-grid/data-grid.component';
import { DataGridCellDirective } from '../../../../shared/components/ui/data-grid/data-grid.directives';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import { mensajeErrorSupabaseParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import type { NominaPeriodoResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import type {
  LreBorradorExport,
  LreCanalExportacion,
  LreExportacionRegistro,
  LreTrabajadorLibro,
} from '../../models/lre-export.model';
import {
  COLUMNAS_LIBRO_TRABAJADORES,
  ETIQUETAS_IDENTIFICACION_LRE,
  PERSISTENCIA_GRILLA_LIBRO,
  crearFiltrosLibro,
  formatearFechaExportacionLre,
  montoClp,
} from '../../presenters/lre-export.presenter';
import { descargarCsvLre, listoParaEnvioDt, puedeDescargarLre } from '../../rules/lre-export.rules';
import { descargarFormatoOficialLre } from '../../rules/lre-formato-oficial.rules';
import { LreExportService } from '../../services/lre-export.service';
import { SeleccionNominaExportableModalComponent } from '../../../remuneraciones-salidas/components/seleccion-nomina-exportable-modal/seleccion-nomina-exportable-modal.component';
import {
  PERSISTENCIA_SELECCION_NOMINA_LRE,
  construirContextoOrigenSalidaExterna,
  elegirNominaInicialSalidaExport,
  etiquetaNominaActivaSalidaExport,
  rutaLiquidacionesNomina,
} from '../../../remuneraciones-salidas/presenters/salida-externa-layout.presenter';
import { construirEmptySalidaExterna } from '../../../remuneraciones-salidas/rules/salida-externa-vacio.rules';
import { EmpresaActivaService } from '../../../../core/services/empresa-activa.service';

type LreAlertaInlineDismissId = 'feedback' | 'none';
type LreDescargaPendiente = 'csv' | 'formato_oficial';

@Component({
  selector: 'app-lre-export-container',
  standalone: true,
  host: { class: 'sal-ext-host' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    LucideAngularModule,
    MessageBoxComponent,
    WorkspaceLoadingComponent,
    EstadoVacioComponent,
    DataGridComponent,
    DataGridCellDirective,
    SeleccionNominaExportableModalComponent,
  ],
  templateUrl: './lre-export-container.html',
  styleUrls: [
    './lre-export-container.css',
    '../../../remuneraciones-salidas/remuneraciones-salida-layout.css',
  ],
})
export class LreExportContainer {
  private readonly service = inject(LreExportService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly router = inject(Router);
  private readonly empresaActiva = inject(EmpresaActivaService);

  readonly nominas = signal<readonly NominaPeriodoResumen[]>([]);
  readonly nominaId = signal<string | null>(null);
  readonly borrador = signal<LreBorradorExport | null>(null);
  readonly ultimaExportacion = signal<LreExportacionRegistro | null>(null);
  readonly cargandoNominas = signal(false);
  readonly cargandoBorrador = signal(false);
  readonly registrandoDescarga = signal(false);
  readonly feedbackDescarga = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly modalNominaAbierto = signal(false);
  readonly modalAdvertenciasAbierto = signal(false);
  readonly modalConfirmarDescargaAbierto = signal(false);
  readonly descargaPendiente = signal<LreDescargaPendiente | null>(null);

  readonly trabajadorSeleccionado = signal<LreTrabajadorLibro | null>(null);
  /** Liquidación cuyo aviso de observaciones ya se mostró al entrar. */
  private avisoMostradoPara: number | null = null;

  readonly columnasLibro = COLUMNAS_LIBRO_TRABAJADORES;
  readonly filtrosLibro = crearFiltrosLibro();
  readonly persistenciaLibro = PERSISTENCIA_GRILLA_LIBRO;
  readonly etiquetasIdentificacion = ETIQUETAS_IDENTIFICACION_LRE;
  readonly montoClp = montoClp;
  readonly trackTrabajador = (_: number, fila: LreTrabajadorLibro) => fila.idLiquidacionTrabajador;

  readonly trabajadoresLibro = computed(() => this.borrador()?.trabajadores ?? []);

  readonly totalLiquido = computed(() =>
    this.trabajadoresLibro().reduce((acc, t) => acc + t.liquido, 0),
  );

  readonly listoDt = computed(() => listoParaEnvioDt(this.borrador()));

  /** Conceptos sin código más trabajadores con datos pendientes. */
  /** Dónde se corrige lo pendiente: conceptos, la ficha de la empresa o la de los trabajadores. */
  readonly destinoAdvertencias = computed((): 'conceptos' | 'empresa' | 'empleados' => {
    if ((this.borrador()?.conceptosSinCodigoLre ?? 0) > 0) return 'conceptos';
    const pendientes = this.trabajadoresLibro().flatMap((t) => t.pendientes);
    return pendientes.length > 0 && pendientes.every((p) => p.codigo === '1106') ? 'empresa' : 'empleados';
  });

  readonly etiquetaDestinoAdvertencias = computed(() => {
    const destino = this.destinoAdvertencias();
    return destino === 'conceptos' ? 'Ir a conceptos' : destino === 'empresa' ? 'Ir a empresas' : 'Ir a empleados';
  });

  readonly totalObservaciones = computed(() => {
    const b = this.borrador();
    if (!b) return 0;
    return b.conceptosSinCodigoLre + (b.trabajadoresConPendientes ?? 0);
  });
  readonly persistenciaSeleccionNomina = PERSISTENCIA_SELECCION_NOMINA_LRE;
  readonly formatearFechaExportacionLre = formatearFechaExportacionLre;

  readonly etiquetaNominaActiva = computed(() =>
    etiquetaNominaActivaSalidaExport(this.nominas(), this.nominaId()),
  );

  readonly nominasParaModal = computed(() => [...this.nominas()]);

  readonly nominaActiva = computed(() => {
    const id = this.nominaId();
    if (!id) return null;
    return this.nominas().find((n) => n.id === id) ?? null;
  });

  readonly contextoOrigen = computed(() => {
    const borrador = this.borrador();
    if (!borrador) return null;
    return construirContextoOrigenSalidaExterna({
      borrador: {
        periodo: borrador.periodo,
        empresaNombre: borrador.empresaNombre,
        versionLiquidacion: borrador.versionLiquidacion,
        totalTrabajadores: borrador.totalTrabajadores,
        lineasCount: borrador.lineas.length,
      },
      nomina: this.nominaActiva(),
    });
  });

  readonly rutaLiquidaciones = computed(() => rutaLiquidacionesNomina(this.nominaId()));

  readonly puedeDescargar = computed(() => puedeDescargarLre(this.borrador()));

  readonly puedeDescargarDt = computed(() => {
    const b = this.borrador();
    return listoParaEnvioDt(b) && puedeDescargarLre(b);
  });

  readonly cargaInicial = computed(
    () => this.cargandoNominas() || (this.cargandoBorrador() && !this.borrador()),
  );
  readonly cargaBorradorOverlay = computed(
    () => this.cargandoBorrador() && !!this.borrador(),
  );

  readonly emptyVm = computed(() => construirEmptySalidaExterna('lre'));

  readonly mostrarToolbar = computed(
    () => !this.cargaInicial() && !this.error() && this.nominas().length > 0,
  );

  readonly origenNotaOperativa = computed(() => {
    if (this.ultimaExportacion()) return null;
    return this.contextoOrigen()?.nota ?? null;
  });

  readonly mensajeModalAdvertencias = computed(() => {
    const b = this.borrador();
    if (!b) return '';
    const partes: string[] = [];
    if (b.conceptosSinCodigoLre > 0) {
      partes.push(`${b.conceptosSinCodigoLre} concepto(s) sin código LRE no entran en el archivo`);
    }
    if ((b.trabajadoresConPendientes ?? 0) > 0) {
      partes.push(`${b.trabajadoresConPendientes} trabajador(es) tienen datos pendientes para la DT`);
    }
    return partes.length ? `${partes.join(' y ')}.` : 'No hay observaciones.';
  });

  readonly seccionesAdvertencia = computed((): MessageBoxSection[] => {
    const b = this.borrador();
    if (!b) return [];
    const secciones: MessageBoxSection[] = [];
    const sinCodigo = b.conceptosSinCodigo ?? [];
    if (sinCodigo.length > 0) {
      secciones.push({
        title: 'Conceptos sin código LRE',
        tone: 'attention',
        items: sinCodigo.map(
          (c) => `${c.nombreConcepto}: ${c.nombreTrabajador} (${montoClp(c.monto)})`,
        ),
      });
    }
    const conPendientes = (b.trabajadores ?? []).filter((t) => t.pendientes.length > 0);
    if (conPendientes.length > 0) {
      secciones.push({
        title: 'Datos pendientes por trabajador',
        tone: 'attention',
        items: conPendientes.map(
          (t) => `${t.nombreTrabajador}: ${t.pendientes.map((p) => p.campo.toLowerCase()).join(', ')}`,
        ),
      });
    }
    return secciones;
  });

  readonly mensajeConfirmarDescarga = computed(() => {
    if (this.descargaPendiente() === 'formato_oficial') {
      return 'Se descargará el archivo para cargar en Mi DT: una fila por trabajador. La carga en el portal la hace usted.';
    }
    return 'Se descargará el CSV de revisión interna, con una línea por concepto. No sirve para cargar en la DT.';
  });

  readonly seccionesConfirmarDescarga = computed((): MessageBoxSection[] => {
    const borrador = this.borrador();
    if (!borrador) return [];
    const items = [`${borrador.totalTrabajadores} trabajador(es)`];
    if (borrador.conceptosSinCodigoLre > 0) {
      items.push(`${borrador.conceptosSinCodigoLre} concepto(s) sin código quedan fuera del archivo`);
    }
    return [{ title: 'Resumen', tone: 'neutral', items }];
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    bindShellPageContext(
      destroyRef,
      () => {
        const borrador = this.borrador();
        return {
          breadcrumbs: [
            { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
            { label: 'Declaraciones', path: '/remuneraciones/declaraciones' },
            { label: 'Libro de remuneraciones' },
          ],
          statusChip: this.cargandoBorrador()
            ? { label: 'Cargando…', tone: 'neutral' }
            : borrador
              ? {
                  label: this.listoDt() ? 'Listo para la DT' : 'Por revisar',
                  tone: this.listoDt()
                    ? 'success'
                    : this.puedeDescargar()
                      ? 'warning'
                      : 'danger',
                }
              : this.nominas().length === 0
                ? { label: this.emptyVm().chipLabel, tone: 'neutral' }
                : { label: 'Sin nómina', tone: 'neutral' },
          primaryAction: this.puedeDescargarDt()
            ? {
                label: 'Descargar archivo DT',
                actionId: 'lre:descargar-oficial',
                disabled: this.cargandoBorrador() || this.registrandoDescarga(),
                loading: this.registrandoDescarga(),
              }
            : this.puedeDescargar()
              ? {
                  label: 'Descargar CSV de revisión',
                  actionId: 'lre:descargar-csv',
                  disabled: this.cargandoBorrador() || this.registrandoDescarga(),
                  loading: this.registrandoDescarga(),
                }
              : undefined,
        };
      },
      {
        onPrimaryAction: () => {
          if (this.puedeDescargarDt()) {
            this.solicitarDescargaOficial();
            return;
          }
          this.solicitarDescargaCsv();
        },
      },
    );

    void this.cargarNominas();
  }

  etiquetaCanal(canal: LreCanalExportacion): string {
    if (canal === 'formato_oficial_dt') return 'Oficial DT';
    if (canal === 'formato_dt_v1') return 'Formato DT';
    return 'CSV borrador';
  }

  abrirModalNomina(): void {
    this.modalNominaAbierto.set(true);
  }

  cerrarModalNomina(): void {
    this.modalNominaAbierto.set(false);
  }

  abrirModalAdvertencias(): void {
    this.modalAdvertenciasAbierto.set(true);
  }

  cerrarModalAdvertencias(): void {
    this.modalAdvertenciasAbierto.set(false);
  }

  cerrarModalConfirmarDescarga(): void {
    this.modalConfirmarDescargaAbierto.set(false);
    this.descargaPendiente.set(null);
  }

  onAlertaInlineDismiss(dismissId?: LreAlertaInlineDismissId): void {
    if (dismissId === 'feedback') {
      this.feedbackDescarga.set(null);
    }
  }

  seleccionarTrabajador(fila: LreTrabajadorLibro): void {
    this.trabajadorSeleccionado.set(fila);
  }

  cerrarDetalle(): void {
    this.trabajadorSeleccionado.set(null);
  }

  tituloPendientes(fila: LreTrabajadorLibro): string {
    return ['Falta para quedar listo:', ...fila.pendientes.map((p) => `• ${p.campo}: ${p.motivo}`)].join('\n');
  }

  irAEmpleados(): void {
    this.cerrarModalAdvertencias();
    void this.router.navigateByUrl('/empleados');
  }

  irADestinoAdvertencias(): void {
    const destino = this.destinoAdvertencias();
    if (destino === 'conceptos') return this.irAConceptos();
    if (destino === 'empleados') return this.irAEmpleados();
    this.cerrarModalAdvertencias();
    // Abre la ficha de la empresa activa en el panel, donde se elige la comuna.
    const idEmpresa = this.empresaActiva.empresaActivaId();
    void this.router.navigate(['/empresas'], idEmpresa ? { queryParams: { empresa: idEmpresa } } : {});
  }

  irAConceptos(): void {
    this.cerrarModalAdvertencias();
    void this.router.navigateByUrl('/remuneraciones/conceptos');
  }

  solicitarDescargaCsv(): void {
    if (!this.puedeDescargar()) return;
    this.descargaPendiente.set('csv');
    this.modalConfirmarDescargaAbierto.set(true);
  }

  solicitarDescargaOficial(): void {
    if (!this.puedeDescargarDt()) return;
    this.descargaPendiente.set('formato_oficial');
    this.modalConfirmarDescargaAbierto.set(true);
  }

  confirmarDescargaPendiente(): void {
    const pendiente = this.descargaPendiente();
    this.cerrarModalConfirmarDescarga();
    if (pendiente === 'formato_oficial') {
      void this.descargarFormatoOficial();
      return;
    }
    if (pendiente === 'csv') {
      void this.descargarCsv();
    }
  }

  onNominaSeleccionadaEnModal(nomina: NominaPeriodoResumen): void {
    this.modalNominaAbierto.set(false);
    if (nomina.id !== this.nominaId()) {
      void this.onNominaChange(nomina.id);
    }
  }

  async cargarNominas(): Promise<void> {
    this.cargandoNominas.set(true);
    this.error.set(null);
    try {
      const nominas = await this.service.listarNominasExportables();
      this.nominas.set(nominas);
      const inicial = elegirNominaInicialSalidaExport(nominas, this.periodoActivo.periodoYm());
      if (inicial && !this.nominaId()) {
        this.nominaId.set(inicial.id);
        await this.cargarBorrador(inicial.id);
      }
    } catch (err) {
      this.error.set(
        mensajeErrorSupabaseParaUsuario(err, 'cargar las nóminas exportables'),
      );
    } finally {
      this.cargandoNominas.set(false);
    }
  }

  async onNominaChange(id: string): Promise<void> {
    this.nominaId.set(id);
    await this.cargarBorrador(id);
  }

  reintentarCarga(): void {
    const id = this.nominaId();
    if (id && this.nominas().length > 0) {
      void this.cargarBorrador(id);
      return;
    }
    void this.cargarNominas();
  }

  async recargarBorrador(): Promise<void> {
    const id = this.nominaId();
    if (!id) return;
    await this.cargarBorrador(id, { preserveBorrador: true });
  }

  async descargarCsv(): Promise<void> {
    const borrador = this.borrador();
    if (!borrador || !this.puedeDescargar()) return;
    await this.ejecutarDescarga(borrador, 'csv_borrador', () => descargarCsvLre(borrador));
  }

  async descargarFormatoOficial(): Promise<void> {
    const borrador = this.borrador();
    if (!borrador || !this.puedeDescargarDt()) return;
    const rutEmpleador = await this.service.obtenerRutEmpleador(borrador.empresaNombre);
    await this.ejecutarDescarga(borrador, 'formato_oficial_dt', () =>
      descargarFormatoOficialLre(borrador, { rutEmpleador }),
    );
  }

  private async ejecutarDescarga(
    borrador: LreBorradorExport,
    canal: LreCanalExportacion,
    descargar: () => void,
  ): Promise<void> {
    this.registrandoDescarga.set(true);
    this.feedbackDescarga.set(null);
    try {
      const registro = await this.service.registrarDescarga(borrador, canal);
      this.ultimaExportacion.set(registro);
      descargar();
    } catch {
      this.feedbackDescarga.set(
        'El archivo se descargó, pero no se pudo registrar la exportación en el servidor. Revise la conexión o el despliegue de la fase.',
      );
      descargar();
    } finally {
      this.registrandoDescarga.set(false);
    }
  }

  private async cargarBorrador(
    id: string,
    opts?: { preserveBorrador?: boolean },
  ): Promise<void> {
    this.cargandoBorrador.set(true);
    this.error.set(null);
    this.feedbackDescarga.set(null);
    if (!opts?.preserveBorrador) {
      this.borrador.set(null);
      this.trabajadorSeleccionado.set(null);
      this.ultimaExportacion.set(null);
    }
    try {
      const borrador = await this.service.construirBorradorDesdeNomina(id);
      if (!borrador) {
        this.error.set(
          'No hay liquidación oficial disponible para la nómina seleccionada. Genere liquidaciones antes de exportar.',
        );
        return;
      }
      this.borrador.set(borrador);
      const seleccion = this.trabajadorSeleccionado();
      this.trabajadorSeleccionado.set(
        seleccion
          ? (borrador.trabajadores ?? []).find(
              (t) => t.idLiquidacionTrabajador === seleccion.idLiquidacionTrabajador,
            ) ?? null
          : null,
      );
      if (this.totalObservaciones() > 0 && this.avisoMostradoPara !== borrador.idLiquidacionPeriodo) {
        this.avisoMostradoPara = borrador.idLiquidacionPeriodo;
        this.modalAdvertenciasAbierto.set(true);
      }
      const exportacion = await this.service.obtenerUltimaExportacion(
        borrador.idLiquidacionPeriodo,
      );
      this.ultimaExportacion.set(exportacion.registro);
    } catch (err) {
      this.error.set(
        mensajeErrorSupabaseParaUsuario(err, 'preparar el borrador del libro de remuneraciones'),
      );
    } finally {
      this.cargandoBorrador.set(false);
    }
  }
}
