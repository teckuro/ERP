import { mensajeErrorAccion } from '../../../../../../../core/errors/erp-supabase-user-message';
/**
 * Paso Cálculo — Generador V2 (rediseño NOIA-CALC-DESGLOSE-01).
 *
 * Orquesta el motor V1 vía adapter, persiste snapshot al generar y presenta
 * resultados paginados server-side desde BD (BKL-09). El desglose lateral
 * y la previsualización PDF cargan el detalle del trabajador bajo demanda.
 */

import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Eye, FileStack, FileText } from 'lucide-angular/src/icons';
import { construirContextoGeneradorNomina } from '../../../../presenters/nomina-generador-context.presenter';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import type {
  LiquidacionCalculada,
  MotorCalculoPeriodoResultado,
} from '../../../../../models/proceso-mensual.model';
import type {
  FiltroCalculoPorTrabajador,
  NominaPeriodo,
  ResumenCalculoNomina,
  ResumenValidacionNomina,
} from '../../../../../models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import { NominaPeriodoCalculoAdapterService } from '../../../../../services/nomina-periodo-calculo-adapter.service';
import { CALCULO_SERVIDOR_SOMBRA } from '../../../../../services/calculo-servidor-sombra.service';
import { NominaBloqueosCalculoService } from '../../../../../services/nomina-bloqueos-calculo.service';
import {
  textoBloqueosTrabajador,
  type BloqueoTrabajador,
} from '../../../../../rules/nomina-bloqueos-trabajador.rules';
import { enlaceCompletarFicha } from '../../../../../../empleados/rules/enlace-completar-ficha.rules';
import { NominaCalculoVerificacionRepository } from '../../../../../data-access/nomina-calculo-verificacion.repository';
import type { VerificacionCalculoServidor } from '../../../../../models/calculo-servidor-verificacion.models';
import {
  ID_AVISO_VERIFICACION_SERVIDOR,
  ID_AVISO_VERIFICAR_SERVIDOR,
  presentarDiferenciasPorTrabajador,
  presentarVerificacionServidor,
  type TrabajadorDiferenciaVista,
} from '../../../../presenters/paso-calculo-verificacion.presenter';
import { MAX_DIFERENCIAS_REPORTADAS } from '../../../../../rules/calculo-servidor-comparacion.rules';
import {
  DocumentoLiquidacionService,
  type DocumentoLiquidacionEmpresa,
} from '../../../../../../../core/services/documento-liquidacion.service';
import { ParametrosGeneralesService } from '../../../../../../parametros-generales/services/parametros-generales.service';
import {
  enriquecerDocumentoDesdeCalculo,
  type LiquidacionDocumentoCierreInput,
  type LiquidacionDocumentoDetalleInput,
  type LiquidacionDocumentoTrabajadorMetaInput,
} from '../../../../../../../shared/components/documento-liquidacion-sheet';
import {
  DataGridCellDirective,
  DataGridComponent,
  type DataGridServerQuery,
} from '../../../../../../../shared/components/ui/data-grid';
import { MessageBoxComponent } from '../../../../../../../shared/components/ui/feedback/message-box/message-box.component';
import { WorkspaceLoadingComponent } from '../../../../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import {
  COLUMNAS_GRILLA_CALCULO,
  PERSISTENCIA_GRILLA_CALCULO,
  construirFiltrosCalculo,
  filtroCalculoDesdeGrid,
  presentarFilaCalculo,
  presentarFilaCalculoListado,
  statsDesdeResumenCalculo,
  type FilaCalculoTrabajador,
  type LineaDesgloseCalculo,
  type StatsCalculoCabecera,
} from '../../../../presenters/paso-calculo-fila.presenter';
import { LiquidacionPreviewModalComponent } from '../../../../components/liquidacion-preview-modal/liquidacion-preview-modal.component';
import type {
  PasoNominaPort,
  ResultadoAvancePaso,
} from '../../facade/nomina-mensual-v2-navegacion';
import { MENSAJE_CALCULO_NO_VIGENTE, esCalculoNoVigente } from '../../facade/nomina-mensual-v2-navegacion';
import type { TotalesRectificacionVista } from '../../../../../rules/proceso-mensual-motor-rectificacion.rules';
import { NominaMensualV2OrquestadorPort } from '../../facade/nomina-mensual-v2-orquestador.port';
import { NominaMensualV2TrazabilidadService } from '../../../../services/nomina-mensual-v2-trazabilidad.service';
import {
  resumenUltimoRecalculo,
  type DiffRecalculoView,
} from '../../../../presenters/nomina-calculo-version-diff.presenter';
import { formatearClp } from '../../../../../../../shared/dominio/moneda';
import { PuedeEscribirDirective } from '../../../../../../../core/auth/puede-escribir.directive';
import {
  NominaMensualV2PasoMarcoComponent,
  type PasoAviso,
  type PasoMetrica,
} from '../nomina-mensual-v2-paso-marco/nomina-mensual-v2-paso-marco.component';
import { ButtonComponent } from '../../../../../../../shared/components/ui/primitives/button.component';

import { NominaMensualV2PasoDetalleComponent } from '../nomina-mensual-v2-paso-detalle/nomina-mensual-v2-paso-detalle.component';
import { NominaMensualV2DetalleCalculoComponent } from '../nomina-mensual-v2-detalle-calculo/nomina-mensual-v2-detalle-calculo.component';
import { FechaPipe } from '../../../../../../../shared/pipes/fecha.pipe';
import { EstadoVacioComponent } from '../../../../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';

const ID_AVISO_BLOQUEOS = 'bloqueos-trabajador';

const RESUMEN_CALCULO_VACIO: ResumenCalculoNomina = {
  trabajadoresCalculados: 0,
  totalHaberes: 0,
  totalDescuentos: 0,
  totalLiquido: 0,
  conAdvertencias: 0,
  conBloqueos: 0,
};

@Component({
  selector: 'app-nomina-mensual-v2-paso-calculo',
  standalone: true,
  imports: [
    PuedeEscribirDirective,
    EstadoVacioComponent,
    NominaMensualV2PasoMarcoComponent,
    NominaMensualV2PasoDetalleComponent,
    NominaMensualV2DetalleCalculoComponent,
    ButtonComponent,
    LucideAngularModule,
    CommonModule,
    RouterLink,
    DataGridComponent,
    DataGridCellDirective,
    MessageBoxComponent,
    WorkspaceLoadingComponent,
    LiquidacionPreviewModalComponent,
    FechaPipe,
  ],
  templateUrl: './nomina-mensual-v2-paso-calculo.component.html',
  styleUrl: './nomina-mensual-v2-paso-calculo.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoCalculoComponent implements PasoNominaPort {
  readonly iconoVer = Eye;
  readonly iconoLiquidacion = FileText;

  private readonly calculoAdapter = inject(NominaPeriodoCalculoAdapterService);
  private readonly documentoLiquidacion = inject(DocumentoLiquidacionService);
  private readonly parametrosGenerales = inject(ParametrosGeneralesService);
  private readonly servicio = inject(NominaPeriodoService);
  private readonly orquestador = inject(NominaMensualV2OrquestadorPort);
  private readonly trazabilidadService = inject(NominaMensualV2TrazabilidadService);
  private readonly bloqueosCalculo = inject(NominaBloqueosCalculoService);
  private readonly verificaciones = inject(NominaCalculoVerificacionRepository);
  private readonly sombraServidor = inject(CALCULO_SERVIDOR_SOMBRA, { optional: true });

  readonly nominaPeriodoId = input<string | null>(null);
  readonly preparacionExterna = input(false);
  readonly nominaCabeceraCambiada = output<void>();

  readonly nomina = signal<NominaPeriodo | null>(null);
  readonly preValidacion = signal<ResumenValidacionNomina | null>(null);
  readonly resumenCalculo = signal<ResumenCalculoNomina | null>(null);
  readonly filasGrilla = signal<FilaCalculoTrabajador[]>([]);
  readonly totalFiltrado = signal(0);
  readonly filtro = signal<FiltroCalculoPorTrabajador>({});
  readonly pagina = signal(1);
  readonly pageSize = signal(25);
  readonly calculando = signal(false);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  /** Trabajadores que impidieron el último intento de cálculo. */
  readonly bloqueos = signal<BloqueoTrabajador[]>([]);
  readonly parametrosBloqueantes = signal<string[]>([]);
  readonly bloqueosAbierto = signal(false);
  readonly textoBloqueos = computed(() =>
    this.bloqueos().length > 0
      ? textoBloqueosTrabajador(this.bloqueos().length)
      : 'Faltan parámetros del período para calcular la nómina.',
  );
  readonly totalesRectificacion = signal<TotalesRectificacionVista | null>(null);
  readonly diffRecalculo = signal<DiffRecalculoView | null>(null);
  /** CALC-SRV-01: última verificación del servidor leída de la base. */
  private readonly verificacionGuardada = signal<VerificacionCalculoServidor | null>(null);
  /** CALC-SRV-02: la empresa exige la verificación del servidor para aprobar. */
  private readonly verificacionObligatoria = signal(false);

  /** La más reciente entre la leída de la base y la que acaba de responder el servidor. */
  private readonly verificacion = computed<VerificacionCalculoServidor | null>(() => {
    const id = this.nominaPeriodoId();
    const enVivo = this.sombraServidor?.ultimaVerificacion();
    const guardada = this.verificacionGuardada();
    const vivoAplica = enVivo && enVivo.nominaPeriodoId === id ? enVivo : null;
    if (!vivoAplica) return guardada;
    if (!guardada) return vivoAplica;
    return vivoAplica.verificadoAt >= guardada.verificadoAt ? vivoAplica : guardada;
  });

  /** Modal «Diferencias por trabajador» (null = cerrado). */
  readonly diferenciasModal = signal<TrabajadorDiferenciaVista[] | null>(null);
  readonly diferenciasCargando = signal(false);
  /** La lista guardada se acota: avisa si hay más trabajadores con diferencia que los listados. */
  readonly diferenciasIncompletas = computed(() => {
    const v = this.verificacion();
    const listados = this.diferenciasModal()?.length ?? 0;
    return !!v && v.diferencias.length >= MAX_DIFERENCIAS_REPORTADAS && v.trabajadoresConDiferencia > listados;
  });

  readonly vistaVerificacion = computed(() => {
    const estado = this.sombraServidor?.estado();
    return presentarVerificacionServidor(this.verificacion(), this.resumenCalculo()?.idCalculoPeriodo, {
      fase: estado && estado.nominaPeriodoId === this.nominaPeriodoId() ? estado.fase : null,
      obligatoria: this.verificacionObligatoria(),
      puedeVerificar: this.sombraServidor?.disponible() ?? false,
    });
  });

  readonly esRectificacion = computed(() => this.nomina()?.naturaleza === 'rectificacion');

  /** Modal «Versiones del cálculo»: contexto de la nómina, fecha, verificación y cambios del último recálculo. */
  readonly iconoVersiones = FileStack;
  readonly versionesAbierto = signal(false);
  readonly contextoVersiones = computed(() => construirContextoGeneradorNomina(this.nomina()).items);

  readonly filaPreviewAbierta = signal<string | null>(null);
  readonly liquidacionPreviewCargada = signal<LiquidacionCalculada | null>(null);
  readonly previewCargando = signal(false);
  readonly empresaDocumento = signal<DocumentoLiquidacionEmpresa | null>(null);
  readonly previewExtras = signal<{
    trabajadorMeta: LiquidacionDocumentoTrabajadorMetaInput;
    detalle: LiquidacionDocumentoDetalleInput;
    cierre: LiquidacionDocumentoCierreInput;
    numeroDocumento: string;
    fechaEmision: string | null;
  } | null>(null);

  readonly detalleCargando = signal<Set<string>>(new Set());

  /** Trabajador abierto en el panel lateral. */
  readonly trabajadorDetalle = signal<string | null>(null);
  readonly filaDetalle = computed(
    () => this.filasGrilla().find((f) => f.trabajadorId === this.trabajadorDetalle()) ?? null,
  );
  readonly subtituloDetalle = computed(() => {
    const fila = this.filaDetalle();
    const afp = fila?.afp ? `AFP ${fila.afp}` : '';
    return [fila?.rut, fila?.tipoContrato, afp, fila?.salud].filter(Boolean).join(' · ');
  });
  readonly cargandoDetalle = computed(() => this.detalleCargando().has(this.trabajadorDetalle() ?? ''));
  readonly liquidoDetalle = computed(() => formatearClp(this.filaDetalle()?.liquidoAPago ?? 0));

  readonly calculoDisponible = computed(
    () =>
      !!this.nomina()?.evidenciaCalculo?.calculoVigente
      && (this.resumenCalculo()?.trabajadoresCalculados ?? 0) > 0,
  );

  readonly puedeCalcular = computed(() => {
    if (this.calculando()) return false;
    const valid = this.preValidacion();
    return !!valid && valid.puedeCalcular;
  });

  readonly puedeAvanzar = computed(() => this.calculoDisponible());

  readonly calculoNoVigente = computed(() => esCalculoNoVigente(this.nomina()?.evidenciaCalculo));

  private readonly calculoNoVigenteAvisoCerrado = signal(false);

  readonly mostrarModalCalculoNoVigente = computed(
    () => this.calculoNoVigente() && !this.calculoNoVigenteAvisoCerrado(),
  );

  private readonly resetAvisoCalculoNoVigente = effect(() => {
    if (!this.calculoNoVigente()) {
      this.calculoNoVigenteAvisoCerrado.set(false);
    }
  });

  readonly versionCalculo = computed(() => this.nomina()?.evidenciaCalculo?.versionCalculo ?? 0);
  readonly tituloVersiones = computed(() => {
    const version = this.versionCalculo();
    return version > 0 ? `Versiones del cálculo (vigente: versión ${version})` : 'Versiones del cálculo';
  });

  readonly mostrarDiffRecalculo = computed(
    () => this.calculoDisponible() && this.versionCalculo() > 1 && !!this.diffRecalculo(),
  );

  readonly statsCabecera = computed<StatsCalculoCabecera>(() =>
    statsDesdeResumenCalculo(this.resumenCalculo()),
  );

  readonly metricas = computed<PasoMetrica[]>(() => {
    const s = this.statsCabecera();
    const metricas: PasoMetrica[] = [
      { id: 'calculados', valor: s.trabajadoresCalculados, etiqueta: 'calculados' },
      { id: 'haberes', valor: formatearClp(s.totalHaberes), etiqueta: 'en haberes' },
      { id: 'descuentos', valor: formatearClp(s.totalDescuentos), etiqueta: 'en descuentos' },
      { id: 'liquido', valor: formatearClp(s.totalLiquido), etiqueta: 'líquido total' },
      {
        id: 'advertencias',
        valor: s.conAdvertencias,
        etiqueta: 'con advertencias',
        tono: 'revisar',
        ocultarEnCero: true,
      },
      {
        id: 'bloqueos',
        valor: s.conBloqueos,
        etiqueta: 'con bloqueos',
        tono: 'bloqueo',
        ocultarEnCero: true,
      },
    ];
    const rect = this.esRectificacion() ? this.totalesRectificacion() : null;
    if (rect) {
      metricas.push(
        { id: 'original', valor: formatearClp(rect.original.liquido), etiqueta: 'líquido original' },
        { id: 'diferencia', valor: formatearClp(rect.diferencia.liquido), etiqueta: 'diferencia de líquido' },
        { id: 'acumulado', valor: formatearClp(rect.acumulado.liquido), etiqueta: 'líquido acumulado' },
      );
    }
    return metricas;
  });

  readonly avisos = computed<PasoAviso[]>(() => {
    const avisos: PasoAviso[] = [];
    const valid = this.preValidacion();
    if (valid && !valid.puedeCalcular) {
      const recalculo = this.calculoDisponible();
      avisos.push({
        id: 'incidencias',
        tono: recalculo ? 'revisar' : 'bloqueo',
        texto: `Resuelva las incidencias críticas en Dotación antes de ${recalculo ? 'recalcular' : 'calcular'}.`,
      });
    }
    if (this.bloqueos().length > 0 || this.parametrosBloqueantes().length > 0) {
      avisos.push({
        id: ID_AVISO_BLOQUEOS,
        tono: 'bloqueo',
        texto: this.textoBloqueos(),
        accion: 'Ver qué falta',
      });
    }
    const avisoServidor = this.calculoDisponible() ? this.vistaVerificacion().aviso : null;
    if (avisoServidor) avisos.push(avisoServidor);
    return avisos;
  });

  readonly filtrosGrilla = computed(() => construirFiltrosCalculo(this.filasGrilla()));

  readonly filaPreview = computed<FilaCalculoTrabajador | null>(() => {
    const trabajadorId = this.filaPreviewAbierta();
    if (!trabajadorId) return null;
    return this.filasGrilla().find((f) => f.trabajadorId === trabajadorId) ?? null;
  });

  readonly liquidacionPreview = computed(() => this.liquidacionPreviewCargada());

  readonly columnas = COLUMNAS_GRILLA_CALCULO;
  readonly persistenceKey = PERSISTENCIA_GRILLA_CALCULO;
  readonly mensajeCalculoNoVigente = MENSAJE_CALCULO_NO_VIGENTE;

  textoCtaCalculo(): string {
    if (this.calculando()) return 'Calculando…';
    return this.calculoDisponible() ? 'Recalcular' : 'Calcular nómina';
  }

  totalLineas(lineas: readonly LineaDesgloseCalculo[]): number {
    let total = 0;
    for (const l of lineas) total += l.monto ?? 0;
    return total;
  }

  constructor() {
    effect(() => {
      const id = this.nominaPeriodoId();
      if (id) {
        this.pagina.set(1);
        this.filtro.set({});
        this.cerrarDetalle();
        void this.cargar(id);
      }
    });
  }

  private async cargar(nominaPeriodoId: string): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    this.resumenCalculo.set(null);
    this.filasGrilla.set([]);
    this.totalFiltrado.set(0);
    try {
      const [nomina, validacion] = await Promise.all([
        this.servicio.obtenerNomina(nominaPeriodoId),
        this.servicio.obtenerResumenValidacionNomina(nominaPeriodoId),
      ]);
      this.nomina.set(nomina);
      this.preValidacion.set(validacion);

      if (nomina?.naturaleza === 'rectificacion') {
        this.totalesRectificacion.set(await this.calculoAdapter.obtenerTotalesRectificacion(nominaPeriodoId));
      } else {
        this.totalesRectificacion.set(null);
      }

      if (nomina?.evidenciaCalculo?.calculoVigente) {
        await this.cargarGrilla(true);
        await this.cargarDiffRecalculo(nominaPeriodoId);
        await this.cargarVerificacion(nominaPeriodoId);
      } else {
        this.diffRecalculo.set(null);
        this.verificacionGuardada.set(null);
      }
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'preparar el cálculo'));
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarGrilla(refrescarResumen: boolean): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    const paginacion = { page: this.pagina(), pageSize: this.pageSize(), total: 0 };
    const [pagina, resumen] = await Promise.all([
      this.calculoAdapter.listarFilasCalculoPaginado(id, this.filtro(), paginacion),
      refrescarResumen
        ? this.calculoAdapter.obtenerResumenCalculo(id)
        : Promise.resolve(this.resumenCalculo()),
    ]);
    const prevision = await this.calculoAdapter
      .listarPrevisionTrabajadores(pagina.filas.map((fila) => fila.idPersona))
      .catch(() => new Map<number, { afp: string | null; salud: string | null }>());
    this.filasGrilla.set(
      pagina.filas.map((fila) => {
        const presentada = presentarFilaCalculoListado(fila);
        const datos = prevision.get(fila.idPersona);
        return datos ? { ...presentada, afp: datos.afp, salud: datos.salud } : presentada;
      }),
    );
    this.totalFiltrado.set(pagina.total);
    if (refrescarResumen) {
      this.resumenCalculo.set(resumen ?? RESUMEN_CALCULO_VACIO);
    }
    await this.rehidratarDetalle();
  }

  async manejarConsultaServidor(consulta: DataGridServerQuery): Promise<void> {
    this.pagina.set(consulta.page);
    this.pageSize.set(consulta.pageSize);
    this.filtro.set(filtroCalculoDesdeGrid(consulta.filterValues));
    this.cargando.set(true);
    try {
      await this.cargarGrilla(false);
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar el cálculo'));
    } finally {
      this.cargando.set(false);
    }
  }

  async abrirDetalle(fila: FilaCalculoTrabajador): Promise<void> {
    this.trabajadorDetalle.set(fila.trabajadorId);
    await this.rehidratarDetalle();
  }

  cerrarDetalle(): void {
    this.trabajadorDetalle.set(null);
  }

  private async cargarDetalleFila(trabajadorId: string): Promise<void> {
    const fila = this.filasGrilla().find((f) => f.trabajadorId === trabajadorId);
    const periodo = this.nomina()?.periodo;
    if (!fila?.idCalculoTrabajador || !periodo) return;

    this.detalleCargando.update((s) => new Set(s).add(trabajadorId));
    try {
      const detalle = await this.calculoAdapter.obtenerDetalleTrabajadorCalculo(
        fila.idCalculoTrabajador,
        periodo,
      );
      if (!detalle) return;
      const filaCompleta = presentarFilaCalculo(detalle.liquidacion, {
        afp: inferirAfp(detalle.liquidacion) ?? fila.afp,
        salud: inferirSalud(detalle.liquidacion) ?? fila.salud,
        sueldoBase: detalle.trabajador.sueldoBase,
      });
      this.filasGrilla.update((filas) =>
        filas.map((f) =>
          f.trabajadorId === trabajadorId
            ? { ...filaCompleta, detalleCargado: true, idCalculoTrabajador: fila.idCalculoTrabajador }
            : f,
        ),
      );
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar el desglose'));
      this.cerrarDetalle();
    } finally {
      this.detalleCargando.update((s) => {
        const next = new Set(s);
        next.delete(trabajadorId);
        return next;
      });
    }
  }

  /** Consulta el desglose del trabajador abierto; si salió de la página, cierra el panel. */
  private async rehidratarDetalle(): Promise<void> {
    const fila = this.filaDetalle();
    if (!fila) {
      this.cerrarDetalle();
      return;
    }
    if (fila.detalleCargado) return;
    await this.cargarDetalleFila(fila.trabajadorId);
  }

  async calcular(): Promise<void> {
    const nomina = this.nomina();
    if (!nomina) return;
    this.calculando.set(true);
    this.error.set(null);
    this.bloqueos.set([]);
    this.parametrosBloqueantes.set([]);
    try {
      const { resultado } = await this.calculoAdapter.calcular(nomina.id);
      this.nomina.set(await this.servicio.obtenerNomina(nomina.id));
      this.preValidacion.set(await this.servicio.obtenerResumenValidacionNomina(nomina.id));
      this.pagina.set(1);
      this.filtro.set({});
      await this.cargarGrilla(true);
      if (this.nomina()?.naturaleza === 'rectificacion') {
        this.totalesRectificacion.set(await this.calculoAdapter.obtenerTotalesRectificacion(nomina.id));
      }
      await this.cargarDiffRecalculo(nomina.id);
      await this.registrarEventoCalculo(nomina, resultado);
      this.registrarEventoCalculoTrazabilidad(resultado);
      this.nominaCabeceraCambiada.emit();
    } catch (error) {
      await this.explicarCalculoRechazado(nomina.id, error);
    } finally {
      this.calculando.set(false);
    }
  }

  /** Si el rechazo se debe a trabajadores o parámetros del período, los muestra; si no, el motivo original. */
  private async explicarCalculoRechazado(nominaPeriodoId: string, error: unknown): Promise<void> {
    const bloqueos = await this.bloqueosCalculo.listarBloqueos(nominaPeriodoId).catch(() => null);
    if (!bloqueos || (bloqueos.trabajadores.length === 0 && bloqueos.parametros.length === 0)) {
      this.error.set(mensajeErrorAccion(error, 'ejecutar el cálculo'));
      return;
    }
    this.bloqueos.set(bloqueos.trabajadores);
    this.parametrosBloqueantes.set(bloqueos.parametros);
    this.bloqueosAbierto.set(true);
  }

  enlaceFicha(bloqueo: BloqueoTrabajador) {
    return enlaceCompletarFicha(
      bloqueo.idPersona,
      { tipo: 'nomina', nominaId: this.nominaPeriodoId() ?? '' },
      bloqueo.problemas[0]?.seccion,
    );
  }

  private registrarEventoCalculoTrazabilidad(resultado: MotorCalculoPeriodoResultado): void {
    const resumen = resultado.resumen;
    this.orquestador.registrarEventoTrazabilidad(
      this.trazabilidadService.crearEventoLocal({
        paso: 'calculation',
        tipoEvento: 'CALCULO_EJECUTADO',
        descripcion: `${resumen.totalTrabajadoresCalculados} trabajadores calculados · líquido $${resumen.totalLiquidoPreliminar.toLocaleString('es-CL')}`,
        integridad: { estadoIntegridad: 'registrado' },
      }),
    );
  }

  resolverAviso(aviso: PasoAviso): void {
    if (aviso.id === ID_AVISO_VERIFICACION_SERVIDOR) {
      void this.abrirDiferencias();
    } else if (aviso.id === ID_AVISO_BLOQUEOS) {
      this.bloqueosAbierto.set(true);
    } else if (aviso.id === ID_AVISO_VERIFICAR_SERVIDOR) {
      void this.verificarDeNuevo();
    }
  }

  /** CALC-SRV-02: pide otra verificación del cálculo vigente sin recalcular. */
  async verificarDeNuevo(): Promise<void> {
    const nominaPeriodoId = this.nominaPeriodoId();
    if (!nominaPeriodoId || !this.sombraServidor) return;
    if (await this.sombraServidor.verificar(nominaPeriodoId)) {
      await this.cargarVerificacion(nominaPeriodoId);
    }
  }

  /** Abre el modal con las diferencias del servidor por trabajador (nombre y RUT del snapshot). */
  async abrirDiferencias(): Promise<void> {
    const verificacion = this.verificacion();
    if (!verificacion || verificacion.coincide) return;
    const ids = [...new Set(verificacion.diferencias.map((d) => d.idPersona))];
    this.diferenciasCargando.set(true);
    let identidades: Awaited<ReturnType<NominaCalculoVerificacionRepository['listarIdentidades']>> = [];
    try {
      if (verificacion.idCalculoPeriodo != null) {
        identidades = await this.verificaciones.listarIdentidades(verificacion.idCalculoPeriodo, ids);
      }
    } catch {
      // Sin nombres se muestran por id: las diferencias siguen siendo útiles.
    } finally {
      this.diferenciasCargando.set(false);
    }
    this.diferenciasModal.set(presentarDiferenciasPorTrabajador(verificacion.diferencias, identidades));
  }

  cerrarDiferencias(): void {
    this.diferenciasModal.set(null);
  }

  /** CALC-SRV-01/02: no bloquea el paso si las tablas aún no existen o falla la lectura. */
  private async cargarVerificacion(nominaPeriodoId: string): Promise<void> {
    const [verificacion, obligatoria] = await Promise.allSettled([
      this.verificaciones.obtenerUltima(nominaPeriodoId),
      this.verificaciones.verificacionObligatoria(),
    ]);
    this.verificacionGuardada.set(verificacion.status === 'fulfilled' ? verificacion.value : null);
    this.verificacionObligatoria.set(obligatoria.status === 'fulfilled' && obligatoria.value);
  }

  private async cargarDiffRecalculo(nominaPeriodoId: string): Promise<void> {
    try {
      const diffs = await this.calculoAdapter.obtenerDiffsRecalculo(nominaPeriodoId);
      this.diffRecalculo.set(resumenUltimoRecalculo(diffs));
    } catch {
      this.diffRecalculo.set(null);
    }
  }

  private async registrarEventoCalculo(
    nomina: NominaPeriodo,
    resultado: MotorCalculoPeriodoResultado,
  ): Promise<void> {
    try {
      await this.servicio.registrarEventoAuditoria({
        nominaPeriodoId: nomina.id,
        accion: 'calculada',
        motivo: `${resultado.resumen.totalTrabajadoresCalculados} trabajadores calculados · líquido $${resultado.resumen.totalLiquidoPreliminar.toLocaleString('es-CL')}`,
      });
    } catch (error) {
      console.error('[Cálculo] No fue posible registrar evento de auditoría', error);
    }
  }

  puedeContinuar(): ResultadoAvancePaso {
    if (this.cargando()) {
      return { ok: false, razon: 'Cargando el resumen de cálculo.' };
    }
    if (this.calculando()) {
      return { ok: false, razon: 'Cálculo en curso.' };
    }
    if (this.calculoNoVigente()) {
      return {
        ok: false,
        razon: 'El cálculo no está vigente. Vuelva a procesarlo antes de continuar.',
      };
    }
    if (!this.puedeAvanzar()) {
      return { ok: false, razon: 'Procese el cálculo antes de continuar.' };
    }
    return { ok: true };
  }

  async avanzar(): Promise<ResultadoAvancePaso> {
    return this.puedeContinuar();
  }

  cerrarModalCalculoNoVigente(): void {
    this.calculoNoVigenteAvisoCerrado.set(true);
  }

  async abrirPreview(fila: FilaCalculoTrabajador): Promise<void> {
    this.filaPreviewAbierta.set(fila.trabajadorId);
    this.liquidacionPreviewCargada.set(fila.origen ?? null);
    this.previewExtras.set(null);
    void this.cargarEmpresaDocumento();
    if (fila.origen) {
      await this.armarPreviewExtras(fila, fila.origen);
      return;
    }

    const periodo = this.nomina()?.periodo;
    if (!fila.idCalculoTrabajador || !periodo) return;

    this.previewCargando.set(true);
    try {
      const detalle = await this.calculoAdapter.obtenerDetalleTrabajadorCalculo(
        fila.idCalculoTrabajador,
        periodo,
      );
      if (detalle) {
        this.liquidacionPreviewCargada.set(detalle.liquidacion);
        this.filasGrilla.update((filas) =>
          filas.map((f) => {
            if (f.trabajadorId !== fila.trabajadorId) return f;
            const completa = presentarFilaCalculo(detalle.liquidacion, {
              afp: inferirAfp(detalle.liquidacion) ?? f.afp,
              salud: inferirSalud(detalle.liquidacion) ?? f.salud,
              sueldoBase: detalle.trabajador.sueldoBase,
            });
            return {
              ...completa,
              detalleCargado: true,
              idCalculoTrabajador: fila.idCalculoTrabajador,
            };
          }),
        );
        await this.armarPreviewExtras(
          {
            ...fila,
            afp: inferirAfp(detalle.liquidacion) ?? fila.afp,
            salud: inferirSalud(detalle.liquidacion) ?? fila.salud,
            sueldoBase: detalle.trabajador.sueldoBase ?? fila.sueldoBase,
          },
          detalle.liquidacion,
        );
      }
    } finally {
      this.previewCargando.set(false);
    }
  }

  cerrarPreview(): void {
    this.filaPreviewAbierta.set(null);
    this.liquidacionPreviewCargada.set(null);
    this.previewExtras.set(null);
  }

  private async armarPreviewExtras(
    fila: FilaCalculoTrabajador,
    liquidacion: LiquidacionCalculada,
  ): Promise<void> {
    const periodo = this.nomina()?.periodo || liquidacion.periodo;
    await this.cargarEmpresaDocumento();
    const parametros = await this.parametrosGenerales
      .obtenerUltimoHastaPeriodo(periodo)
      .catch(() => null);
    this.previewExtras.set(
      enriquecerDocumentoDesdeCalculo({
        liquidacion,
        periodo,
        empresa: this.empresaDocumento(),
        parametros: parametros ? { uf: parametros.uf, utm: parametros.utm } : null,
        idReferencia: fila.idPersona,
        trabajadorMeta: {
          afp: fila.afp,
          salud: fila.salud,
          tipoContrato: fila.tipoContrato,
          sueldoBase: fila.sueldoBase,
        },
      }),
    );
  }

  private async cargarEmpresaDocumento(): Promise<void> {
    if (this.empresaDocumento()) return;
    const empresa = await this.documentoLiquidacion.obtenerEmpresaDocumento(
      this.nomina()?.empresaNombre,
    );
    this.empresaDocumento.set(empresa);
  }

  imprimirPreview(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }
}

function inferirAfp(liq: LiquidacionCalculada): string | null {
  const linea = liq.descuentosLegales.find((d) => d.codigo === 'AFP');
  if (!linea) return null;
  const match = /AFP\s+(.+)$/i.exec(linea.descripcion);
  const nombre = match?.[1]?.trim();
  if (!nombre || /trabajador/i.test(nombre)) return null;
  return nombre;
}

function inferirSalud(liq: LiquidacionCalculada): string | null {
  const linea = liq.descuentosLegales.find((d) => d.codigo === 'SALUD');
  if (!linea) return null;
  if (/Fonasa/i.test(linea.descripcion)) return 'Fonasa';
  if (/Isapre/i.test(linea.descripcion)) {
    const match = /Isapre\s+(.+)$/i.exec(linea.descripcion);
    return match?.[1]?.trim() ?? 'Isapre';
  }
  return null;
}
