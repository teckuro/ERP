import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ArrowLeft,
  FileOutput,
  FilePenLine,
  History,
  LockOpen,
  UserCheck,
} from 'lucide-angular';

import { bindShellPageContext } from '../../../../../layout/shell-page-context.binding';
import type { ShellIcono, ShellPageContext } from '../../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { MessageBoxComponent } from '../../../../../shared/components/ui/feedback/message-box/message-box.component';
import { WorkspaceLoadingComponent } from '../../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import { CambiosMesService } from '../../../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../../../core/services/periodo-activo.service';
import { mensajeErrorParaUsuario } from '../../../../../core/errors/erp-supabase-user-message';
import { NominaPeriodoService } from '../../../services/nomina-periodo.service';
import { NominaMensualCapabilitiesService } from '../../../services/nomina-mensual-capabilities.service';
import type { EventoAuditoriaNomina, NominaPeriodo } from '../../../models/nomina-periodo.models';
import type { PayrollStepId } from '../../../models/nomina-generador.models';

import { NominaMensualV2OverlaysComponent } from './components/nomina-mensual-v2-overlays/nomina-mensual-v2-overlays.component';
import { NominaMensualV2PasoCalculoComponent } from './components/nomina-mensual-v2-paso-calculo/nomina-mensual-v2-paso-calculo.component';
import { NominaMensualV2PasoCierreComponent } from './components/nomina-mensual-v2-paso-cierre/nomina-mensual-v2-paso-cierre.component';
import { NominaMensualV2PasoDotacionComponent } from './components/nomina-mensual-v2-paso-dotacion/nomina-mensual-v2-paso-dotacion.component';
import { NominaMensualV2PasoMovimientosComponent } from './components/nomina-mensual-v2-paso-movimientos/nomina-mensual-v2-paso-movimientos.component';
import { NominaMensualV2PasoParametrosComponent } from './components/nomina-mensual-v2-paso-parametros/nomina-mensual-v2-paso-parametros.component';
import { NominaMensualV2StepperComponent } from './components/nomina-mensual-v2-stepper/nomina-mensual-v2-stepper.component';
import {
  ORDEN_PASOS_NOMINA,
  RAZON_CIERRE_MODAL_PENDIENTE,
  ejecutarAvancePaso,
  esAvanceHaciaAdelante,
  esPasoCongelado,
  esRetrocesoAPaso,
  indiceMaximoPasoAccesibleEfectivo,
  indiceUltimoPasoCompletadoCabecera,
  obtenerEtiquetaAccionPrincipal,
  obtenerEtiquetaBrevePaso,
  obtenerTituloPaso,
  pasoExcluidoAutoPersistenciaCompletado,
  puedeContinuarPaso,
  type AccionPaso,
  type PasoNominaPort,
  type ResultadoAvancePaso,
} from './facade/nomina-mensual-v2-navegacion';
import { NominaMensualV2TrazabilidadService } from '../../services/nomina-mensual-v2-trazabilidad.service';
import { NominaMensualV2SesionService } from '../../services/nomina-mensual-v2-sesion.service';
import { NominaParametrosBaseAccesoService } from '../../services/nomina-parametros-base-acceso.service';
import { NominaParametrosBaseService } from '../../services/nomina-parametros-base.service';
import { NominaMensualV2OrquestadorPort } from './facade/nomina-mensual-v2-orquestador.port';
import {
  debeConfirmarParametrosAlSalir,
  parametrosYaNoCambian,
} from '../../rules/nomina-parametros-base-acceso.rules';
import {
  NominaPanelRegistroComponent,
  type VistaPanelRegistro,
} from './components/nomina-panel-registro/nomina-panel-registro.component';
import { construirAvisoGenerador } from '../../presenters/nomina-aviso-generador.presenter';
import { motivoRecalcularPorParametros } from '../../presenters/nomina-parametros-diferencias.presenter';
import { contar, contarPendientes } from '../../presenters/nomina-pasos-vista.presenter';
import type { DiferenciaParametroBase } from '../../models/nomina-parametros-base.models';
import type { NominaCabeceraCambiadaEvent } from '../../models/nomina-cabecera-cambiada.models';
import { formatearPeriodo } from '../../../../../shared/dominio/periodo';
import { estadoNominaToLabel } from '../../../presenters/admin-nominas.presenter';
import { etiquetaMetaNomina } from '../../../containers/administrador-nominas-container/utils/admin-nominas-presentacion.util';
import { ErpPermisosRemuneracionesService } from '../../../../../core/auth/erp-permisos-remuneraciones.service';
import { IconoAccionComponent } from '../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

@Component({
  selector: 'app-nomina-mensual-v2-container',
  standalone: true,
  imports: [
    IconoAccionComponent,
    MessageBoxComponent,
    WorkspaceLoadingComponent,
    NominaMensualV2StepperComponent,
    NominaMensualV2PasoParametrosComponent,
    NominaMensualV2PasoDotacionComponent,
    NominaMensualV2PasoMovimientosComponent,
    NominaMensualV2PasoCalculoComponent,
    NominaMensualV2PasoCierreComponent,
    NominaMensualV2OverlaysComponent,
    NominaPanelRegistroComponent,
    AvisoBreveComponent,
  ],
  providers: [NominaMensualV2OrquestadorPort],
  templateUrl: './nomina-mensual-v2-container.html',
  styleUrl: './nomina-mensual-v2-container.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2Container implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly cambiosMes = inject(CambiosMesService);
  private readonly trazabilidadService = inject(NominaMensualV2TrazabilidadService);
  private readonly sesionService = inject(NominaMensualV2SesionService);
  private readonly nominaPeriodoService = inject(NominaPeriodoService);
  readonly orquestador = inject(NominaMensualV2OrquestadorPort);
  private readonly accesoBaseService = inject(NominaParametrosBaseAccesoService);
  private readonly parametrosBaseService = inject(NominaParametrosBaseService);
  private readonly nominaCapabilities = inject(NominaMensualCapabilitiesService);
  private readonly permisosRemuneraciones = inject(ErpPermisosRemuneracionesService);

  /** false = perfil de solo consulta: recorre los pasos sin acciones que modifiquen la nómina. */
  readonly puedeEscribirNomina = computed(() => this.permisosRemuneraciones.puedeEscribirNomina());
  readonly parametrosSoloLectura = computed(() => parametrosYaNoCambian(this.nominaCargada()?.estado));

  private readonly pasoParametros = viewChild(NominaMensualV2PasoParametrosComponent);
  private readonly pasoDotacion = viewChild(NominaMensualV2PasoDotacionComponent);
  private readonly pasoMovimientos = viewChild(NominaMensualV2PasoMovimientosComponent);
  private readonly pasoCalculo = viewChild(NominaMensualV2PasoCalculoComponent);
  private readonly pasoCierre = viewChild(NominaMensualV2PasoCierreComponent);
  private tokenInicializacionPeriodo = 0;
  private ultimoPeriodoInicializado: string | null = null;
  private ultimoNominaIdCargado: string | null = null;
  private idRehidratando: string | null = null;

  readonly currentStep = signal<PayrollStepId>('parameters');
  readonly nominaPeriodoId = signal<string | null>(null);
  readonly nominaCargada = signal<NominaPeriodo | null>(null);
  /** El cálculo de un anticipo no usa lo registrado en Movimientos. */
  readonly periodoRegistrados = computed(() => {
    const nomina = this.nominaCargada();
    return nomina && nomina.naturaleza !== 'anticipo' ? nomina.periodo : null;
  });

  /**
   * Mes con el que trabaja el generador (F3): el de la nómina abierta. Mientras
   * carga, el período global del shell. Abrir una nómina deja el ERP en su mes,
   * para que las demás pantallas sigan con ella; cambiar el global
   * no mueve la nómina abierta.
   */
  readonly periodoTrabajo = computed(
    () => this.nominaCargada()?.periodo || this.periodoActivo.periodoYm(),
  );
  readonly nominaCargaEstado = signal<'idle' | 'loading' | 'ready' | 'not_found' | 'error'>('idle');

  /**
   * Apertura desde administrador (flecha): mantiene un solo overlay hasta que
   * la cabecera, la rehidratación y la carga inicial del paso activo terminen.
   */
  private readonly preparacionInicialActiva = signal(false);

  /** Cabecera de nómina en curso, antes de montar pasos. */
  readonly generadorEnCargaCabecera = computed(
    () => this.nominaCargaEstado() === 'loading' && !!this.nominaPeriodoId(),
  );

  readonly generadorPreparando = computed(() => {
    if (this.generadorEnCargaCabecera()) return true;
    if (!this.preparacionInicialActiva()) return false;
    if (this.nominaCargaEstado() !== 'ready') return true;
    if (!this.pasoVisitadoRehidratado()) return true;
    return this.pasoActivoEnCargaInicial();
  });

  /** Overlay sobre el workspace ya montado (fase 2 de la apertura). */
  readonly preparacionOverlayActiva = computed(
    () => this.generadorPreparando() && this.nominaCargaEstado() === 'ready',
  );

  /**
   * Bloquea toda la pantalla mientras el paso activo guarda o calcula
   * (confirmar dotación, cargar movimientos, calcular, aprobar o cerrar):
   * un clic en otro paso o en el menú a mitad de la operación dejaría la nómina a medias.
   */
  readonly operacionBloqueante = computed(() => {
    if (!this.pasoOperacionEnCurso()) return null;
    switch (this.currentStep()) {
      case 'dotacion':
        return { titulo: 'Guardando dotación', mensaje: 'Espere mientras se confirma la dotación del período.' };
      case 'movements':
        return { titulo: 'Guardando movimientos', mensaje: 'Espere mientras se registran los movimientos del período.' };
      case 'calculation':
        return { titulo: 'Calculando nómina', mensaje: 'Espere mientras se calculan y verifican las remuneraciones.' };
      case 'closure':
        return {
          titulo: this.pasoCierre()?.progreso() ?? 'Procesando cierre',
          mensaje: 'Espere sin cerrar esta ventana.',
        };
      default:
        return null;
    }
  });

  /** Trabajador a abrir en detalle al saltar desde Validación → Dotación. */
  readonly trabajadorDetalleDotacion = signal<string | null>(null);

  /**
   * Banner contextual mostrado tras crear/reabrir una nómina desde el
   * Administrador. Se completa con `?from=create&paso=...&dotacion=...` en la
   * URL y se descarta al primer cambio de paso para no ensuciar la sesión.
   */
  readonly bannerHandoff = signal<string | null>(null);
  private pasoForzadoCreacion: PayrollStepId | null = null;
  private handoffCreacionConsumido = false;

  /**
   * Marca que la rehidratación del último paso visitado para la nómina actual
   * ya se aplicó (o se intentó). Mientras es `false`, el effect de guardado
   * NO escribe, evitando pisar el paso visitado con `parameters` justo
   * después de entrar.
   */
  private readonly pasoVisitadoRehidratado = signal(false);
  readonly rehidratacionError = signal<string | null>(null);

  /** Hasta saber en qué paso abre no se monta ninguno: cargaría Parámetros para descartarlo. */
  readonly pasoListoParaMontar = computed(
    () => !this.nominaPeriodoId() || this.pasoVisitadoRehidratado(),
  );

  readonly pageTitle = computed(() => obtenerTituloPaso(this.currentStep()));

  /** Movimientos recurrentes que faltan por cargar; `null` hasta saberlo. */
  readonly movimientosPendientes = signal<number | null>(null);

  /** Parámetros que cambiaron después del cálculo vigente, y de qué cálculo se trata. */
  private readonly cambiosParametros = signal<{
    idCalculo: number;
    diferencias: readonly DiferenciaParametroBase[];
  } | null>(null);
  /** Cálculo vigente que un cambio de parámetros todavía puede dejar antiguo. */
  private readonly idCalculoPorRevisar = computed(() => {
    const nomina = this.nominaCargada();
    const evidencia = nomina?.evidenciaCalculo;
    if (!evidencia?.calculoVigente || parametrosYaNoCambian(nomina?.estado)) return null;
    return evidencia.idCalculoPeriodo ?? null;
  });
  readonly motivoRecalcular = computed(() => {
    const cambios = this.cambiosParametros();
    if (!cambios?.diferencias.length || cambios.idCalculo !== this.idCalculoPorRevisar()) {
      return null;
    }
    return motivoRecalcularPorParametros(cambios.diferencias);
  });
  /** En Cálculo y Cierre se dice arriba del paso; en los demás basta la barra de pasos. */
  readonly avisoRecalcular = computed(() => {
    const motivo = this.motivoRecalcular();
    if (!motivo) return null;
    switch (this.currentStep()) {
      case 'calculation':
        return `${motivo} Recalcule la nómina.`;
      case 'closure':
        return `${motivo} Vuelva al paso Cálculo y recalcule la nómina.`;
      default:
        return null;
    }
  });

  readonly panel = signal<VistaPanelRegistro | null>(null);
  readonly auditoria = signal<readonly EventoAuditoriaNomina[] | null>(null);
  readonly errorAuditoria = signal<string | null>(null);
  /** Cálculo donde quedaron guardados los parámetros confirmados de esta nómina. */
  readonly idParametrosGuardados = computed(() => {
    const evento = this.orquestador
      .eventosTrazabilidad()
      .find((e) => e.tipoEvento === 'PARAMETROS_CONGELADOS' && e.idSnapshotRelacionado);
    return (
      (evento ? Number(evento.idSnapshotRelacionado) : null)
      ?? this.orquestador.idCalculoPeriodoBase()
      ?? this.orquestador.estadoParametrosBase()?.idCalculoPeriodoBase
      ?? null
    );
  });

  /** Se pidió reabrir desde la cabecera: se confirma al llegar a Cierre. */
  private readonly reaperturaPedida = signal(false);

  /** Lo que hay que hacer en el paso antes de confirmarlo y seguir. */
  readonly accionPropia = computed<AccionPaso | null>(
    () => this.obtenerPasoActivoConComando()?.accionPropia?.() ?? null,
  );

  /** El botón principal, cuando el paso ya no tiene nada propio que hacer. */
  readonly primaryActionLabel = computed(() => {
    const paso = this.currentStep();
    if (paso !== 'calculation') return obtenerEtiquetaAccionPrincipal(paso);
    const nomina = this.nominaCargada();
    const pendientes = contarPendientes(nomina);
    if (pendientes > 0) return `Resolver ${contar(pendientes, 'observación', 'observaciones')}`;
    return obtenerEtiquetaAccionPrincipal(paso);
  });

  readonly parametrosPasoOcupado = computed(() => {
    if (this.currentStep() !== 'parameters') return false;
    const paso = this.pasoParametros();
    return (paso?.parametrosLoading() ?? false) || (paso?.parametrosValidando() ?? false);
  });

  /**
   * Diagnóstico de "completitud" del paso activo. Para `parameters` se
   * deriva de la bandera del orquestador (`parametrosPreparados`); para los
   * pasos 2-5 se delega en el `PasoNominaPort.puedeContinuar()` del
   * ViewChild correspondiente.
   *
   * Si el ViewChild aún no está montado, devuelve `{ok:false}` con razón
   * neutra: el CTA queda deshabilitado durante el render inicial.
   */
  readonly pasoActualCompleto = computed<ResultadoAvancePaso>(() => {
    const paso = this.currentStep();
    if (paso === 'parameters') {
      const componente = this.pasoParametros();
      if (!componente) return { ok: false, razon: 'Cargando parámetros.' };
      if (this.parametrosPasoOcupado()) {
        return { ok: false, razon: 'Procesando parámetros.' };
      }
      if (!this.orquestador.parametrosPreparados()) {
        return {
          ok: false,
          razon: 'Complete los parámetros del período antes de continuar.',
        };
      }
      return { ok: true };
    }
    return puedeContinuarPaso(this.obtenerPasoActivoConComando());
  });

  /**
   * Índice del paso más alto que el cliente considera "completo" según el
   * criterio UI. Combina dos fuentes:
   *  - El paso activo: si su `puedeContinuar()` responde `ok`, su índice cae
   *    en el conjunto.
   *  - El persistido server-side (`maximoPasoCompletado` en la nómina
   *    cargada).
   *
   * Devuelve `-1` si nada está completo (escenario raro: nómina nueva con
   * usuario en `parameters` y parámetros aún no preparados).
   */
  readonly indiceMaximoCompletadoPorContenido = computed(() => {
    const indices: number[] = [];
    // Estado + máximo persistido (G2): una nómina en «Dotación lista» ya
    // tiene Parámetros completo aunque nunca se haya visitado ese paso.
    const nomina = this.nominaCargada();
    const porCabecera = indiceUltimoPasoCompletadoCabecera(
      nomina?.estado ?? null,
      nomina?.maximoPasoCompletado ?? null,
    );
    if (porCabecera >= 0) indices.push(porCabecera);
    if (this.pasoActualCompleto().ok) {
      const paso = this.currentStep();
      if (!pasoExcluidoAutoPersistenciaCompletado(paso)) {
        const idx = ORDEN_PASOS_NOMINA.indexOf(paso);
        if (idx >= 0) indices.push(idx);
      }
    }
    if (this.nominaCargada()?.estado === 'cerrada') {
      const idxCierre = ORDEN_PASOS_NOMINA.indexOf('closure');
      if (idxCierre >= 0) indices.push(idxCierre);
    }
    return indices.length > 0 ? Math.max(...indices) : -1;
  });

  /**
   * Índice máximo al que el usuario puede navegar combinando el techo
   * server-side (`indiceMaximoPasoAccesible(estado)`) con el contenido
   * cliente (`indiceMaximoCompletadoPorContenido + 1`). Es la fuente de
   * verdad que consume el stepper para bloquear pasos no accesibles.
   */
  readonly indiceMaximoAccesibleEfectivo = computed(() =>
    indiceMaximoPasoAccesibleEfectivo(
      this.nominaCargada()?.estado ?? null,
      this.indiceMaximoCompletadoPorContenido(),
    ),
  );

  /**
   * Etiqueta breve del paso activo, útil para mensajes y tooltips que el
   * container construye sin acceder al stepper.
   */
  readonly etiquetaPasoActual = computed(() => obtenerEtiquetaBrevePaso(this.currentStep()));

  constructor() {
    // Effect en constructor para que se limpie con DestroyRef al cerrar el
    // container. Importante: `bindShellPageContext` ya crea su propio effect
    // que reacciona a los signals leídos por `computeShellContext()`.
    effect(() => {
      const periodo = this.periodoTrabajo();
      untracked(() => void this.inicializarSesionPeriodo(periodo));
    });

    // Rehidratación del paso de apertura: corre una sola vez por id de
    // nómina, con la cabecera que ya se cargó. Al limpiarse el id (salida del generador o cambio de nómina),
    // se reinicia el flag para que la próxima entrada vuelva a rehidratar.
    effect(() => {
      const id = this.nominaPeriodoId();
      if (!id) {
        this.pasoVisitadoRehidratado.set(false);
        this.preparacionInicialActiva.set(false);
        return;
      }
      const nomina = this.nominaCargada();
      if (nomina?.id !== id || this.pasoVisitadoRehidratado()) return;
      if (this.idRehidratando === id) return;
      this.idRehidratando = id;
      untracked(() => void this.aplicarRehidratacionPasoVisitado(nomina));
    }, { allowSignalWrites: true });

    effect(() => {
      if (!this.preparacionInicialActiva()) return;
      if (this.generadorPreparando()) return;
      this.preparacionInicialActiva.set(false);
    }, { allowSignalWrites: true });

    // Guardado del paso al cambiar. Sólo escribe después de que la
    // rehidratación se haya aplicado, evitando pisar el paso visitado con el
    // valor que el container tenía antes de leer la cabecera.
    effect(() => {
      const paso = this.currentStep();
      const id = this.nominaPeriodoId();
      if (!id) return;
      if (!this.pasoVisitadoRehidratado()) return;
      void this.nominaPeriodoService.registrarPasoVisitado(id, paso);
    });

    // Registro de máximo paso completado: cuando el paso activo está
    // "poblado correctamente" (criterio UI), persistimos su índice. El
    // service tiene dedupe monótono — solo escribe si supera al último
    // registrado.
    effect(() => {
      const id = this.nominaPeriodoId();
      if (!id) return;
      if (!this.pasoVisitadoRehidratado()) return;
      const completitud = this.pasoActualCompleto();
      if (!completitud.ok) return;
      const paso = this.currentStep();
      if (pasoExcluidoAutoPersistenciaCompletado(paso)) return;
      void this.nominaPeriodoService.registrarPasoCompletado(id, paso);
    });

    effect(() => {
      const idCalculo = this.idCalculoPorRevisar();
      if (idCalculo == null) return;
      untracked(() => void this.revisarParametrosDelCalculo(idCalculo));
    });

    effect(() => {
      const paso = this.pasoMovimientos();
      if (paso && !paso.loading()) this.movimientosPendientes.set(paso.resumen().totalPendientes);
    });

    effect(() => {
      const cierre = this.pasoCierre();
      if (!this.reaperturaPedida() || !cierre || cierre.cargando()) return;
      this.reaperturaPedida.set(false);
      cierre.abrirReaperturaModal();
    });

    bindShellPageContext(this.destroyRef, () => this.computeShellContext(), {
      onPrimaryAction: () => {
        void this.ejecutarAccionPrincipalPasoActual();
      },
    });
  }

  private async aplicarRehidratacionPasoVisitado(nomina: NominaPeriodo): Promise<void> {
    this.rehidratacionError.set(null);
    try {
      this.sincronizarHandoffDesdeQueryParams(this.route.snapshot.queryParamMap);
      const sesion = await this.sesionService.resolverEstadoSesion(nomina.periodo, nomina);
      if (this.nominaPeriodoId() !== nomina.id) return;
      // Si el handoff desde el Administrador (F05) trae paso explícito, lo
      // respetamos: el usuario acaba de crear y debe aterrizar ahí. Si no,
      // la nómina abre en el paso que corresponde a su estado (G2).
      const pasoForzado = this.pasoForzadoCreacion;
      this.pasoForzadoCreacion = null;
      const pasoTarget = pasoForzado ?? sesion.pasoSegunEstado ?? sesion.pasoInicial;
      this.orquestador.estadoParametrosBase.set(sesion.estadoBase);
      if (sesion.contextoTrazabilidad) {
        this.orquestador.actualizarContextoTrazabilidad(sesion.contextoTrazabilidad);
      }
      if (sesion.origenBase && sesion.idCalculoPeriodoBase) {
        this.orquestador.registrarOrigenBaseAlAvanzar(sesion.origenBase, sesion.idCalculoPeriodoBase);
      }
      if (pasoTarget !== this.currentStep()) {
        this.currentStep.set(pasoTarget);
        this.orquestador.pasoActual.set(pasoTarget);
      }
    } catch (error) {
      if (this.nominaPeriodoId() !== nomina.id) return;
      console.warn('[Nómina V2] Rehidratación de paso visitado falló', error);
      this.rehidratacionError.set(
        'No fue posible reanudar el último paso visitado. Revise el avance desde Parámetros o vuelva al administrador.',
      );
    } finally {
      if (this.nominaPeriodoId() === nomina.id) {
        this.idRehidratando = null;
        this.pasoVisitadoRehidratado.set(true);
      }
    }
  }

  ngOnInit(): void {
    // Reinicio defensivo: si quedó residuo de una sesión anterior, lo limpiamos
    // antes de que `bindShellPageContext` empiece a publicar contexto.
    this.currentStep.set('parameters');
    this.ultimoPeriodoInicializado = null;
    this.ultimoNominaIdCargado = null;
    this.orquestador.vincularTrazabilidadService(this.trazabilidadService);
    this.sincronizarHandoffDesdeQueryParams(this.route.snapshot.queryParamMap);

    const idInicial = this.route.snapshot.paramMap.get('nominaPeriodoId');
    if (idInicial) {
      this.nominaPeriodoId.set(idInicial);
      this.nominaCargaEstado.set('loading');
      this.preparacionInicialActiva.set(true);
    }

    this.route.paramMap.subscribe((params) => {
      const id = params.get('nominaPeriodoId');
      this.nominaPeriodoId.set(id);
      if (!id) {
        this.nominaCargaEstado.set('idle');
        this.nominaCargada.set(null);
        this.preparacionInicialActiva.set(false);
        return;
      }
      if (id !== this.ultimoNominaIdCargado) {
        this.ultimoNominaIdCargado = id;
        this.idRehidratando = null;
        this.pasoVisitadoRehidratado.set(false);
        this.nominaCargada.set(null);
        this.nominaCargaEstado.set('loading');
        this.preparacionInicialActiva.set(true);
        void this.cargarNominaProductiva(id);
      }
    });

    this.route.queryParamMap.subscribe((qp) => {
      this.sincronizarHandoffDesdeQueryParams(qp);
    });
  }

  private sincronizarHandoffDesdeQueryParams(qp: { get: (key: string) => string | null }): void {
    const from = qp.get('from');
    const pasoRaw = qp.get('paso');
    const dotacionRaw = qp.get('dotacion');
    const reutilizadaRaw = qp.get('reutilizada');
    const hayHandoffKeys =
      from != null || pasoRaw != null || dotacionRaw != null || reutilizadaRaw != null;

    // Query ya limpia: no tocar `pasoForzadoCreacion` (lo consume la rehidratación).
    if (!hayHandoffKeys) {
      return;
    }

    if (from === 'create') {
      const pasoCreate =
        pasoRaw === 'parameters' || pasoRaw === 'dotacion' ? pasoRaw : null;
      const dotacion = Number(dotacionRaw ?? '0');
      const reutilizada = reutilizadaRaw === '1';
      if (pasoCreate) {
        this.pasoForzadoCreacion = pasoCreate;
        this.currentStep.set(pasoCreate);
        this.orquestador.pasoActual.set(pasoCreate);
      }
      this.bannerHandoff.set(this.componerBannerHandoff(dotacion, reutilizada));
      if (!this.handoffCreacionConsumido) {
        this.handoffCreacionConsumido = true;
        this.limpiarQueryHandoff();
      }
      return;
    }

    const pasoCanonico = normalizarPasoQuery(pasoRaw);
    if (pasoCanonico) {
      this.pasoForzadoCreacion = pasoCanonico;
      this.currentStep.set(pasoCanonico);
      this.orquestador.pasoActual.set(pasoCanonico);
    }

    this.limpiarQueryHandoff();
  }

  private limpiarQueryHandoff(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        from: null,
        paso: null,
        dotacion: null,
        reutilizada: null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private componerBannerHandoff(
    dotacion: number,
    reutilizada: boolean,
  ): string {
    const personas = contar(dotacion, 'persona', 'personas');
    return reutilizada
      ? `Sigue con la nómina que ya existía, con ${personas}`
      : `Nómina creada con ${personas}`;
  }

  /**
   * Limpia el banner contextual del handoff. Se invoca al cambiar de paso
   * para que no acompañe al usuario más allá del aterrizaje inicial.
   */
  cerrarBannerHandoff(): void {
    this.bannerHandoff.set(null);
  }

  private async cargarNominaProductiva(nominaPeriodoId: string): Promise<void> {
    this.nominaCargaEstado.set('loading');
    try {
      const nomina = await this.nominaPeriodoService.obtenerNomina(nominaPeriodoId);
      // Se salió o se abrió otra nómina mientras cargaba: esta ya no decide el mes.
      if (this.destroyRef.destroyed || this.nominaPeriodoId() !== nominaPeriodoId) return;
      if (!nomina) {
        this.nominaCargada.set(null);
        this.nominaCargaEstado.set('not_found');
        return;
      }
      this.nominaCargada.set(nomina);
      this.periodoActivo.setPeriodoYm(nomina.periodo);
      this.nominaCargaEstado.set('ready');
      void this.cargarMovimientosPendientes(nominaPeriodoId);
      const contextoPrevio = this.orquestador.contextoTrazabilidad();
      this.orquestador.actualizarContextoTrazabilidad({
        ...(contextoPrevio ?? { periodo: nomina.periodo }),
        periodo: nomina.periodo,
        nominaPeriodoId: nomina.id,
      });
    } catch (error) {
      console.error('[Nómina V2] No fue posible cargar la nómina', error);
      this.nominaCargada.set(null);
      this.nominaCargaEstado.set('error');
    }
  }

  /** Dato de apoyo de la barra de pasos: si falla, el paso queda sin el número. */
  private async cargarMovimientosPendientes(nominaPeriodoId: string): Promise<void> {
    this.movimientosPendientes.set(null);
    try {
      const resumen = await this.nominaPeriodoService.obtenerResumenMovimientos(nominaPeriodoId);
      if (this.nominaPeriodoId() === nominaPeriodoId) {
        this.movimientosPendientes.set(resumen.totalPendientes);
      }
    } catch {
      console.warn('[Nómina V2] No fue posible contar los movimientos por cargar');
    }
  }

  /** Dato de apoyo: si falla, la nómina se abre igual y solo falta este aviso. */
  private async revisarParametrosDelCalculo(idCalculo: number): Promise<void> {
    const periodo = this.nominaCargada()?.periodo;
    if (!periodo) return;
    try {
      const diferencias = await this.parametrosBaseService.listarCambiosDesdeCalculo(
        periodo,
        idCalculo,
      );
      if (this.idCalculoPorRevisar() === idCalculo) {
        this.cambiosParametros.set({ idCalculo, diferencias });
      }
    } catch {
      console.warn('[Nómina V2] No fue posible comparar los parámetros con los del cálculo');
    }
  }

  abrirPanel(vista: VistaPanelRegistro): void {
    this.panel.set(vista);
    void this.cargarAuditoria();
  }

  cerrarPanel(): void {
    this.panel.set(null);
    this.orquestador.ocultarTrazabilidad();
  }

  async cargarAuditoria(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    this.auditoria.set(null);
    this.errorAuditoria.set(null);
    try {
      const [auditoria] = await Promise.all([
        this.nominaPeriodoService.listarEventosAuditoria(id),
        this.orquestador.mostrarTrazabilidad(),
      ]);
      this.auditoria.set(auditoria);
    } catch (error) {
      this.errorAuditoria.set(mensajeErrorParaUsuario(error, 'cargar el historial de la nómina'));
    }
  }

  private pedirReapertura(): void {
    this.reaperturaPedida.set(true);
    this.intentarIrAPaso('closure');
  }

  async manejarNominaCabeceraCambiada(event: NominaCabeceraCambiadaEvent = {}): Promise<void> {
    if (event.trazabilidad) {
      this.registrarTrazabilidadCabecera(event.trazabilidad);
    }
    const id = this.nominaPeriodoId();
    if (!id) return;
    await this.refrescarNominaCargada(id);
    if (event.registrarPasoCompletado) {
      await this.marcarPasoCompletadoYRefrescarNomina(event.registrarPasoCompletado);
    }
    if (
      event.trazabilidad?.tipo === 'reapertura'
      && this.currentStep() === 'closure'
    ) {
      this.irAPaso('calculation');
    }
  }

  manejarVerEnDotacion(trabajadorId: string): void {
    this.trabajadorDetalleDotacion.set(trabajadorId);
    this.intentarIrAPaso('dotacion');
  }

  limpiarTrabajadorDetalleDotacion(): void {
    this.trabajadorDetalleDotacion.set(null);
  }

  volverAdministrador(): void {
    void this.router.navigate(['/remuneraciones/nominas']);
  }

  private async inicializarSesionPeriodo(periodo: string): Promise<void> {
    const token = ++this.tokenInicializacionPeriodo;
    const cambioPeriodo = this.ultimoPeriodoInicializado !== periodo;
    this.ultimoPeriodoInicializado = periodo;

    // Cuando hay nómina, el effect de rehidratación se encarga del
    // `currentStep` y del estado de parámetros. Si no hay nómina, mantenemos el comportamiento
    // histórico de arrancar en `parameters` y luego ajustar al `pasoInicial`
    // según el estado de parámetros.
    const sinNomina = !this.nominaPeriodoId();

    if (cambioPeriodo) {
      if (sinNomina) {
        this.currentStep.set('parameters');
        this.orquestador.pasoActual.set('parameters');
      }
      this.orquestador.reiniciarPorCambioPeriodo(periodo);
    }
    if (!sinNomina) return;
    try {
      const sesion = await this.sesionService.resolverEstadoSesion(periodo);
      if (token !== this.tokenInicializacionPeriodo) return;
      this.orquestador.estadoParametrosBase.set(sesion.estadoBase);
      if (sesion.contextoTrazabilidad) {
        this.orquestador.actualizarContextoTrazabilidad(sesion.contextoTrazabilidad);
      }
      if (sesion.origenBase && sesion.idCalculoPeriodoBase) {
        this.orquestador.registrarOrigenBaseAlAvanzar(sesion.origenBase, sesion.idCalculoPeriodoBase);
      }
      if (cambioPeriodo) {
        this.currentStep.set(sesion.pasoInicial);
        this.orquestador.pasoActual.set(sesion.pasoInicial);
      }
    } catch (error) {
      if (token !== this.tokenInicializacionPeriodo) return;
      console.error('[Nómina V2] No fue posible restaurar la sesión del período', error);
      if (cambioPeriodo) {
        this.currentStep.set('parameters');
        this.orquestador.pasoActual.set('parameters');
      }
    }
  }

  ngOnDestroy(): void {
    // El helper `bindShellPageContext` libera el contexto del shell vía
    // DestroyRef, sin race con el container siguiente.
    this.orquestador.limpiarAccionPrincipal();
    this.ultimoPeriodoInicializado = null;
  }

  intentarIrAPaso(destinoPaso: PayrollStepId): void {
    if (destinoPaso === this.currentStep()) return;
    if (esPasoCongelado(destinoPaso)) return;
    // Bloqueo por accesibilidad efectiva: si el destino supera el techo
    // (estado server ∩ contenido cliente), ignoramos el click. El stepper
    // pinta el icono lock y el tooltip; aquí blindamos la lógica.
    const indiceDestino = ORDEN_PASOS_NOMINA.indexOf(destinoPaso);
    if (indiceDestino > this.indiceMaximoAccesibleEfectivo()) return;
    if (esRetrocesoAPaso(this.currentStep(), destinoPaso)) {
      // Volver a un paso anterior solo para mirar no cambia nada: se navega
      // sin confirmación. Si hay un cálculo vigente, se avisa (sin bloquear)
      // que modificar ese paso obligará a recalcular.
      this.irAPaso(destinoPaso);
      this.avisarRevisionPasoAnterior(destinoPaso);
      return;
    }
    const nomina = this.nominaCargada();
    if (
      this.currentStep() === 'parameters'
      && esAvanceHaciaAdelante(this.currentStep(), destinoPaso)
      && debeConfirmarParametrosAlSalir({
        estado: nomina?.estado,
        yaConfirmados: nomina?.maximoPasoCompletado != null,
        puedeEscribir: this.puedeEscribirNomina(),
      })
    ) {
      void this.ejecutarAccionPrincipalPasoActual();
      return;
    }
    this.irAPaso(destinoPaso);
  }

  /**
   * Aviso no bloqueante al revisar un paso anterior al Cálculo cuando ya hay
   * un cálculo vigente: mirar no invalida nada, modificar sí.
   */
  private avisarRevisionPasoAnterior(destinoPaso: PayrollStepId): void {
    const evidencia = this.nominaCargada()?.evidenciaCalculo;
    const hayCalculoVigente = !!evidencia?.calculoVigente && (evidencia.versionCalculo ?? 0) > 0;
    const antesDelCalculo = ORDEN_PASOS_NOMINA.indexOf(destinoPaso) < ORDEN_PASOS_NOMINA.indexOf('calculation');
    if (!hayCalculoVigente || !antesDelCalculo) return;
    this.orquestador.establecerAyudaAvance(
      `Está revisando ${obtenerEtiquetaBrevePaso(destinoPaso)}. Si modifica algo, deberá recalcular la nómina.`,
      'revision',
    );
  }

  manejarAvanceDesdeParametros(destinoPaso: PayrollStepId): void {
    void this.persistirAvanceDesdeParametros(destinoPaso);
  }

  private async persistirAvanceDesdeParametros(destinoPaso: PayrollStepId): Promise<void> {
    if (this.parametrosSoloLectura()) {
      this.irAPaso(destinoPaso);
      return;
    }
    if (!(await this.registrarParametrosConfirmados())) return;
    await this.marcarPasoCompletadoYRefrescarNomina('parameters');
    this.orquestador.registrarEventoTrazabilidad(
      this.trazabilidadService.crearEventoLocal({
        paso: 'parameters',
        tipoEvento: 'PARAMETROS_VALIDADOS',
        descripcion: 'Parámetros del período listos para dotación.',
        integridad: { estadoIntegridad: 'registrado' },
      }),
    );
    this.irAPaso(destinoPaso);
  }

  /** `false`: no se pudo guardar el avance; se queda en Parámetros y lo dice. */
  private async registrarParametrosConfirmados(): Promise<boolean> {
    const nominaId = this.nominaPeriodoId();
    if (!nominaId || !this.orquestador.parametrosPreparados()) return true;
    try {
      await this.nominaPeriodoService.registrarParametrosConfirmados(nominaId);
      return true;
    } catch (error) {
      this.orquestador.establecerAyudaAvance(
        mensajeErrorParaUsuario(error, 'guardar el avance de la nómina'),
        'bloqueo',
      );
      return false;
    }
  }

  confirmarAvanceConRevision(): void {
    this.pasoParametros()?.confirmarAvanceConRevision();
  }

  confirmarGuardarBaseYContinuar(): void {
    void this.pasoParametros()?.confirmarGuardarBaseYContinuar();
  }

  confirmarMantenerBaseYContinuar(): void {
    void this.pasoParametros()?.confirmarMantenerBaseYContinuar();
  }

  solicitarActualizarBase(): void {
    this.pasoParametros()?.solicitarActualizarBase();
  }

  confirmarActualizarBaseYContinuar(): void {
    void this.pasoParametros()?.confirmarActualizarBaseYContinuar();
  }

  /**
   * Devuelve la referencia tipada al paso activo que implementa
   * {@link PasoNominaPort}. `null` si el paso no expone comando único
   * (`parameters` se maneja por separado vía `orquestador.ejecutarAccionPrincipal`).
   */
  private obtenerPasoActivoConComando(): PasoNominaPort | null {
    switch (this.currentStep()) {
      case 'dotacion':
        return this.pasoDotacion() ?? null;
      case 'movements':
        return this.pasoMovimientos() ?? null;
      case 'calculation':
        return this.pasoCalculo() ?? null;
      case 'closure':
        return this.pasoCierre() ?? null;
      default:
        return null;
    }
  }

  /**
   * Builder puro del contexto del shell. Lo invoca el effect que registra
   * `bindShellPageContext`; cualquier signal leído aquí dispara la próxima
   * publicación. El handler primario va por la opción `onPrimaryAction` del
   * helper (no se registra aquí).
   */
  private computeShellContext(): ShellPageContext {
    const paso = this.currentStep();
    const parametrosValidando = paso === 'parameters' && (this.pasoParametros()?.parametrosValidando() ?? false);
    const parametrosLoading = paso === 'parameters' && (this.pasoParametros()?.parametrosLoading() ?? false);
    const hayBaseGuardada = !!this.orquestador.estadoParametrosBase()?.idCalculoPeriodoBase;
    const hayDiferencias = !this.parametrosSoloLectura() && (
      this.orquestador.estadoParametrosBase()?.comparacion?.hayDiferencias === true
      || this.orquestador.estadoParametrosBase()?.estado === 'conDiferencias'
    );
    const accionParametros = paso === 'parameters'
      ? this.accesoBaseService.resolverAccionShellParametros({
          hayBaseGuardada,
          validando: parametrosValidando,
          loading: parametrosLoading,
          hayDiferencias,
        })
      : null;
    const nomina = this.nominaCargada();

    // Para los pasos 2..5 (`PasoNominaPort`) el botón queda deshabilitado con
    // tooltip cuando el paso no está poblado correctamente. Parámetros
    // mantiene su rama propia (modales de acceso/diferencias) y la matriz
    // `accesoBaseService.resolverAccionShellParametros` ya define su
    // `disabled`.
    const propia = this.accionPropia();
    const completitud = this.pasoActualCompleto();
    const nominaCargando = this.generadorPreparando();
    const motivoBloqueo =
      paso === 'parameters' ? null
      : propia ? (propia.bloqueada ?? null)
      : completitud.ok ? null
      : completitud.razon;

    return {
      breadcrumbs: [
        { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
        { label: 'Nóminas', path: '/remuneraciones/nominas' },
      ],
      pageTitle: nomina ? formatearPeriodo(nomina.periodo) : this.pageTitle(),
      nota: nomina
        ? [etiquetaMetaNomina(nomina), estadoNominaToLabel(nomina.estado)].filter(Boolean).join(', ')
        : undefined,
      accionesEnFranja: true,
      aviso: construirAvisoGenerador(
        nomina,
        this.movimientosPendientes(),
        this.motivoRecalcular(),
      ),
      iconos: nomina ? this.iconosCabecera(nomina) : undefined,
      primaryAction: !this.puedeEscribirNomina() || nomina?.estado === 'cerrada' ? undefined : {
        label: propia?.etiqueta ?? accionParametros?.label ?? this.primaryActionLabel(),
        disabled: (accionParametros?.disabled ?? false) || motivoBloqueo != null || nominaCargando,
        loading: nominaCargando
          || (paso === 'parameters' ? parametrosValidando : this.pasoOperacionEnCurso()),
        actionId: `nomina-mensual-v2-${propia?.id ?? paso}`,
        tooltip: motivoBloqueo,
      },
    };
  }

  private iconosCabecera(nomina: NominaPeriodo): ShellIcono[] {
    const iconos: ShellIcono[] = [
      {
        id: 'volver',
        label: 'Volver a todas las nóminas',
        icono: ArrowLeft,
        ejecutar: () => this.volverAdministrador(),
      },
      {
        id: 'detalle',
        label: 'Ver detalle e historial',
        icono: History,
        ejecutar: () => this.abrirPanel('detalle'),
      },
      {
        id: 'registro',
        label: 'Ver quién hizo cada paso',
        icono: UserCheck,
        ejecutar: () => this.abrirPanel('pasos'),
      },
    ];
    if (nomina.estado === 'liquidada' || nomina.estado === 'cerrada') {
      iconos.push({
        id: 'liquidaciones',
        label: 'Ver las liquidaciones',
        icono: FileOutput,
        ejecutar: () => this.verLiquidaciones(nomina),
      });
    }
    if (nomina.estado === 'cerrada') {
      if (this.nominaCapabilities.puedeRectificarNomina()) {
        iconos.push({
          id: 'rectificar',
          label: 'Rectificar la nómina',
          icono: FilePenLine,
          ejecutar: () =>
            void this.router.navigate(['/remuneraciones/nominas'], {
              queryParams: { rectificar: nomina.id },
            }),
        });
      }
      if (this.nominaCapabilities.puedeAccionesAdminNomina()) {
        iconos.push({
          id: 'reabrir',
          label: 'Reabrir la nómina',
          icono: LockOpen,
          ejecutar: () => this.pedirReapertura(),
        });
      }
    }
    return iconos;
  }

  private verLiquidaciones(nomina: NominaPeriodo): void {
    const idCalculoPeriodo = nomina.evidenciaCalculo?.idCalculoPeriodo;
    void this.router.navigate(['/remuneraciones/liquidaciones'], {
      queryParams: {
        nominaPeriodoId: nomina.id,
        periodo: nomina.periodo,
        ...(idCalculoPeriodo != null ? { idCalculoPeriodo } : {}),
      },
    });
  }

  private pasoActivoEnCargaInicial(): boolean {
    const paso = this.currentStep();
    switch (paso) {
      case 'parameters': {
        const componente = this.pasoParametros();
        if (!componente) return true;
        return componente.parametrosLoading() || componente.parametrosValidando();
      }
      case 'dotacion': {
        const componente = this.pasoDotacion();
        if (!componente) return true;
        return componente.loading();
      }
      case 'movements': {
        const componente = this.pasoMovimientos();
        if (!componente) return true;
        return componente.loading() && componente.filasTrabajadores().length === 0;
      }
      case 'calculation': {
        const componente = this.pasoCalculo();
        if (!componente) return true;
        return componente.cargando() && !componente.calculoDisponible();
      }
      case 'closure': {
        const componente = this.pasoCierre();
        if (!componente) return true;
        return componente.cargando();
      }
      default:
        return false;
    }
  }

  private pasoOperacionEnCurso(): boolean {
    const paso = this.currentStep();
    switch (paso) {
      case 'dotacion': {
        const dotacion = this.pasoDotacion();
        return !!dotacion && (dotacion.confirmando() || dotacion.aplicandoInclusion() || dotacion.aplicandoMasiva());
      }
      case 'movements':
        return this.pasoMovimientos()?.aplicando() ?? false;
      case 'calculation':
        return this.pasoCalculo()?.calculando() ?? false;
      case 'closure':
        return this.pasoCierre()?.ejecutando() ?? false;
      default:
        return false;
    }
  }

  /**
   * Handler del CTA del shell (AG-NAV-03). Para `parameters` mantiene el flujo
   * existente vía orquestador (modales de acceso/diferencias). Para los pasos
   * 2 a 5 delega en `ejecutarAvancePaso` (función pura del facade) que invoca
   * `avanzar()` del paso activo. Si el comando responde `{ok:true}` y existe
   * un paso siguiente, navega; si responde `{ok:false}` publica la razón en
   * `ayudaAvance`. `closure` no navega (paso terminal).
   */
  async ejecutarAccionPrincipalPasoActual(): Promise<void> {
    const pasoActivo = this.currentStep();
    if (esPasoCongelado(pasoActivo)) return;
    const propia = this.accionPropia();
    if (propia) {
      if (!propia.bloqueada) await propia.ejecutar();
      return;
    }
    if (pasoActivo === 'parameters') {
      if (this.parametrosPasoOcupado()) return;
      this.orquestador.ejecutarAccionPrincipal();
      return;
    }
    if (pasoActivo === 'closure') {
      const paso = this.obtenerPasoActivoConComando();
      const { resultado } = await ejecutarAvancePaso(pasoActivo, paso);
      if (!resultado.ok) {
        // Con la confirmación abierta no hace falta otro aviso detrás.
        const confirmando = resultado.razon === RAZON_CIERRE_MODAL_PENDIENTE;
        this.orquestador.establecerAyudaAvance(confirmando ? null : resultado.razon, 'bloqueo');
        return;
      }
      this.orquestador.establecerAyudaAvance(null);
      return;
    }
    const paso = this.obtenerPasoActivoConComando();
    const { resultado, siguientePaso } = await ejecutarAvancePaso(pasoActivo, paso);
    if (!resultado.ok) {
      this.orquestador.establecerAyudaAvance(resultado.razon, 'bloqueo');
      return;
    }
    this.orquestador.establecerAyudaAvance(null);
    if (pasoActivo === 'dotacion') {
      this.orquestador.registrarEventoTrazabilidad(
        this.trazabilidadService.crearEventoLocal({
          paso: 'dotacion',
          tipoEvento: 'EMPLEADOS_VALIDADOS',
          descripcion: 'Dotación confirmada para el período.',
          integridad: { estadoIntegridad: 'registrado' },
        }),
      );
    } else if (pasoActivo === 'movements') {
      this.orquestador.registrarEventoTrazabilidad(
        this.trazabilidadService.crearEventoLocal({
          paso: 'movements',
          tipoEvento: 'NOVEDADES_REGISTRADAS',
          descripcion: 'Movimientos del período listos para cálculo.',
          integridad: { estadoIntegridad: 'registrado' },
        }),
      );
    }
    if (pasoActivo === 'calculation' && siguientePaso === 'closure') {
      const autoValidacion = await this.autoValidarAntesDeCierre();
      if (!autoValidacion.ok) {
        this.orquestador.establecerAyudaAvance(autoValidacion.razon, 'bloqueo');
        return;
      }
    }
    await this.marcarPasoCompletadoYRefrescarNomina(pasoActivo);
    if (siguientePaso) {
      this.irAPaso(siguientePaso);
    }
  }

  /**
   * Transición calculada → validada al pasar de Cálculo a Cierre.
   * Si hay incidencias pendientes, igual permite entrar a Cierre para resolverlas.
   */
  private async autoValidarAntesDeCierre(): Promise<ResultadoAvancePaso> {
    const id = this.nominaPeriodoId();
    if (!id) {
      return { ok: false, razon: 'No hay nómina activa.' };
    }
    const nomina = this.nominaCargada();
    if (!nomina) {
      return { ok: false, razon: 'Cargando la nómina.' };
    }
    if (['validada', 'aprobada', 'liquidada', 'cerrada'].includes(nomina.estado)) {
      return { ok: true };
    }
    if (nomina.estado !== 'calculada') {
      return { ok: false, razon: 'La nómina no está lista para cerrar.' };
    }
    try {
      const resumen = await this.nominaPeriodoService.obtenerResumenValidacionNomina(id);
      if (!resumen.puedeValidar) {
        // RRHH resuelve en el panel de incidencias del paso Cierre.
        return { ok: true };
      }
      await this.nominaPeriodoService.validarNomina(id);
      this.orquestador.registrarEventoTrazabilidad(
        this.trazabilidadService.crearEventoLocal({
          paso: 'closure',
          tipoEvento: 'PRENOMINA_VALIDADA',
          descripcion: 'Pre-nómina validada para cierre.',
          integridad: { estadoIntegridad: 'registrado' },
        }),
      );
      await this.refrescarNominaCargada(id);
      return { ok: true };
    } catch (error) {
      const mensaje = mensajeErrorParaUsuario(error, 'validar la nómina');
      // Aun con error de validación, permitir Cierre para ver/resolver incidencias.
      this.orquestador.establecerAyudaAvance(mensaje, 'bloqueo');
      return { ok: true };
    }
  }

  /**
   * Persiste el paso recién completado (monótono) y refresca la cabecera de la
   * nómina para que el stepper derive `completed` desde `estado` +
   * `maximoPasoCompletado` sin esperar un reload manual.
   */
  private async marcarPasoCompletadoYRefrescarNomina(paso: PayrollStepId): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    await this.nominaPeriodoService.registrarPasoCompletado(id, paso);
    await this.refrescarNominaCargada(id, paso);
  }

  private async refrescarNominaCargada(
    nominaPeriodoId: string,
    pasoCompletadoFallback?: PayrollStepId,
  ): Promise<void> {
    this.cambiosMes.avisar();
    try {
      const nomina = await this.nominaPeriodoService.obtenerNomina(nominaPeriodoId);
      if (nomina) {
        this.nominaCargada.set(nomina);
        return;
      }
    } catch (error) {
      console.warn('[Nómina V2] No fue posible refrescar cabecera tras avance', error);
    }

    if (!pasoCompletadoFallback) return;
    const actual = this.nominaCargada();
    if (!actual) return;
    const idxNuevo = ORDEN_PASOS_NOMINA.indexOf(pasoCompletadoFallback);
    const idxActual = actual.maximoPasoCompletado
      ? ORDEN_PASOS_NOMINA.indexOf(actual.maximoPasoCompletado)
      : -1;
    if (idxNuevo > idxActual) {
      this.nominaCargada.set({ ...actual, maximoPasoCompletado: pasoCompletadoFallback });
    }
  }

  private irAPaso(destinoPaso: PayrollStepId): void {
    this.orquestador.limpiarModalesAvance();
    if (destinoPaso !== 'parameters' && destinoPaso !== 'dotacion') {
      this.orquestador.establecerAyudaAvance(null);
    }
    if (this.bannerHandoff() && destinoPaso !== this.currentStep()) {
      this.bannerHandoff.set(null);
      this.pasoForzadoCreacion = null;
    }
    this.currentStep.set(destinoPaso);
    this.orquestador.pasoActual.set(destinoPaso);
  }

  private registrarTrazabilidadCabecera(
    evento: NonNullable<NominaCabeceraCambiadaEvent['trazabilidad']>,
  ): void {
    if (evento.tipo === 'cierre') {
      this.orquestador.registrarEventoTrazabilidad(
        this.trazabilidadService.crearEventoLocal({
          paso: 'closure',
          tipoEvento: 'PRENOMINA_APROBADA',
          descripcion: evento.motivo.trim() || 'Nómina cerrada operativamente.',
          integridad: { estadoIntegridad: 'registrado' },
        }),
      );
      return;
    }
    if (evento.tipo === 'aprobacion' || evento.tipo === 'validacion' || evento.tipo === 'liquidaciones') {
      this.orquestador.registrarEventoTrazabilidad(
        this.trazabilidadService.crearEventoLocal({
          paso: 'closure',
          tipoEvento: evento.tipo === 'validacion' ? 'PRENOMINA_VALIDADA' : 'PRENOMINA_APROBADA',
          descripcion: evento.motivo.trim() || 'Cabecera de nómina actualizada.',
          integridad: { estadoIntegridad: 'registrado' },
        }),
      );
      return;
    }
    this.orquestador.registrarEventoTrazabilidad(
      this.trazabilidadService.crearEventoInvalidacion(
        'closure',
        evento.motivo.trim() || 'Nómina reabierta para edición.',
      ),
    );
  }
}

/** Normaliza query `paso` a id canónico del stepper (alias `cierre` → `closure`). */
function normalizarPasoQuery(raw: string | null): PayrollStepId | null {
  if (!raw) return null;
  const alias = raw === 'cierre' ? 'closure' : raw;
  return (ORDEN_PASOS_NOMINA as readonly string[]).includes(alias)
    ? (alias as PayrollStepId)
    : null;
}
