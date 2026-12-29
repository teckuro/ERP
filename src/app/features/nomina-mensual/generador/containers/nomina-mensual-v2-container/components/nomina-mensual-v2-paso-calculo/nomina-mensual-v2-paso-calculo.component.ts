import { mensajeErrorAccion } from '../../../../../../../core/errors/erp-supabase-user-message';
/**
 * Paso Cálculo del generador.
 *
 * Calcula con el motor vía adapter y muestra lo guardado: una fila por trabajador, su cambio
 * respecto del mes anterior y, bajo demanda, su desglose y su liquidación.
 */

import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ArrowLeftRight, Calculator, Eye, FileStack, FileText, GitCompare } from 'lucide-angular/src/icons';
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
  FilaCalculoTrabajadorListado,
  NominaPeriodo,
  ResumenCalculoNomina,
  ResumenValidacionNomina,
} from '../../../../../models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import { NominaPeriodoCalculoAdapterService } from '../../../../../services/nomina-periodo-calculo-adapter.service';
import {
  NominaComparacionMensualService,
  type MesAnteriorCalculo,
} from '../../../../../services/nomina-comparacion-mensual.service';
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
  buildLiquidacionDocumentoSheetFromCalculada,
  enriquecerDocumentoDesdeCalculo,
  type LiquidacionDocumentoCierreInput,
  type LiquidacionDocumentoDetalleInput,
  type LiquidacionDocumentoTrabajadorMetaInput,
} from '../../../../../../../shared/components/documento-liquidacion-sheet';
import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
} from '../../../../../../../shared/components/ui/data-grid';
import { MessageBoxComponent } from '../../../../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import {
  PERSISTENCIA_GRILLA_CALCULO,
  columnasCalculo,
  construirFiltrosCalculo,
  filasDePestana,
  pestanasCalculo,
  presentarFilaCalculo,
  presentarFilaCalculoListado,
  tonoEstadoCalculo,
  type FilaCalculoTrabajador,
  type PestanaCalculo,
} from '../../../../presenters/paso-calculo-fila.presenter';
import {
  montoConSigno,
  nombreMes,
  porcentajeConSigno,
  presentarComparacion,
  presentarComparacionTotal,
  tonoCambio,
} from '../../../../presenters/nomina-comparacion.presenter';
import {
  presentarVersionesCalculo,
  type VersionCalculoVista,
} from '../../../../presenters/nomina-versiones-calculo.presenter';
import type { PasoAviso } from '../../../../models/nomina-paso-aviso.models';
import { variacionRelativa } from '../../../../../rules/nomina-comparacion-mensual.rules';
import { LiquidacionPreviewModalComponent } from '../../../../components/liquidacion-preview-modal/liquidacion-preview-modal.component';
import type {
  AccionPaso,
  PasoNominaPort,
  ResultadoAvancePaso,
} from '../../facade/nomina-mensual-v2-navegacion';
import { esCalculoNoVigente } from '../../facade/nomina-mensual-v2-navegacion';
import type { TotalesRectificacionVista } from '../../../../../rules/proceso-mensual-motor-rectificacion.rules';
import { NominaMensualV2OrquestadorPort } from '../../facade/nomina-mensual-v2-orquestador.port';
import { NominaMensualV2TrazabilidadService } from '../../../../services/nomina-mensual-v2-trazabilidad.service';
import { formatearClp } from '../../../../../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../../../../../shared/dominio/periodo';
import { ErpPermisosRemuneracionesService } from '../../../../../../../core/auth/erp-permisos-remuneraciones.service';
import { PuedeEscribirDirective } from '../../../../../../../core/auth/puede-escribir.directive';
import { NominaComparacionMesComponent } from '../nomina-comparacion-mes/nomina-comparacion-mes.component';
import {
  NominaPanelCalculoComponent,
  type PestanaPanelCalculo,
} from '../nomina-panel-calculo/nomina-panel-calculo.component';
import { NominaPanelVersionesComponent } from '../nomina-panel-versiones/nomina-panel-versiones.component';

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
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LiquidacionPreviewModalComponent,
    LucideAngularModule,
    MessageBoxComponent,
    NominaComparacionMesComponent,
    NominaPanelCalculoComponent,
    NominaPanelVersionesComponent,
    PanelLateralComponent,
    PuedeEscribirDirective,
    RouterLink,
  ],
  templateUrl: './nomina-mensual-v2-paso-calculo.component.html',
  styleUrls: ['../../paso-grilla.css', './nomina-mensual-v2-paso-calculo.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoCalculoComponent implements PasoNominaPort {
  readonly iconoVer = Eye;
  readonly iconoLiquidacion = FileText;
  readonly iconoVersiones = FileStack;
  readonly iconoCambio = ArrowLeftRight;
  readonly iconoComparar = GitCompare;
  readonly iconoRecalcular = Calculator;

  private readonly calculoAdapter = inject(NominaPeriodoCalculoAdapterService);
  private readonly documentoLiquidacion = inject(DocumentoLiquidacionService);
  private readonly parametrosGenerales = inject(ParametrosGeneralesService);
  private readonly servicio = inject(NominaPeriodoService);
  private readonly orquestador = inject(NominaMensualV2OrquestadorPort);
  private readonly trazabilidadService = inject(NominaMensualV2TrazabilidadService);
  private readonly bloqueosCalculo = inject(NominaBloqueosCalculoService);
  private readonly verificaciones = inject(NominaCalculoVerificacionRepository);
  private readonly comparaciones = inject(NominaComparacionMensualService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly sombraServidor = inject(CALCULO_SERVIDOR_SOMBRA, { optional: true });

  readonly nominaPeriodoId = input<string | null>(null);
  readonly preparacionExterna = input(false);
  readonly nominaCabeceraCambiada = output<void>();

  readonly nomina = signal<NominaPeriodo | null>(null);
  readonly preValidacion = signal<ResumenValidacionNomina | null>(null);
  readonly resumenCalculo = signal<ResumenCalculoNomina | null>(null);
  readonly filasGrilla = signal<FilaCalculoTrabajador[]>([]);
  /** Cálculo del mes anterior; `null` si no hay con qué comparar. */
  readonly mesAnterior = signal<MesAnteriorCalculo | null>(null);
  readonly pestana = signal<PestanaCalculo>('todos');
  readonly calculando = signal(false);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly errorCarga = signal<string | null>(null);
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

  readonly versionesAbierto = signal(false);
  readonly versiones = signal<VersionCalculoVista[] | null>(null);
  readonly errorVersiones = signal<string | null>(null);
  readonly periodo = computed(() => {
    const nomina = this.nomina();
    return nomina ? formatearPeriodo(nomina.periodo) : '';
  });
  readonly textoVerificacion = computed(() => {
    const { verificado, verificando } = this.vistaVerificacion();
    if (verificado) return 'Verificado por el servidor: obtuvo los mismos montos.';
    return verificando ? 'Verificando en el servidor…' : 'Sin verificación del servidor.';
  });

  readonly nombreMesAnterior = computed(() => {
    const mes = this.mesAnterior();
    return mes ? nombreMes(mes.periodo) : null;
  });

  /** Las filas con su cambio respecto del mes anterior. */
  readonly filas = computed<FilaCalculoTrabajador[]>(() => {
    const mes = this.mesAnterior();
    if (!mes) return this.filasGrilla();
    return this.filasGrilla().map((fila) => {
      const previa = mes.filas.get(fila.idPersona);
      return previa
        ? {
            ...fila,
            cambio: fila.liquidoAPago - previa.liquidoAPago,
            cambioRelativo: variacionRelativa(previa.liquidoAPago, fila.liquidoAPago),
          }
        : { ...fila, cambio: null, cambioRelativo: null };
    });
  });
  readonly filasVisibles = computed(() => filasDePestana(this.filas(), this.pestana()));
  readonly pestanas = computed(() => pestanasCalculo(this.filas(), !!this.mesAnterior()));
  readonly columnas = computed(() => {
    const cambio = this.cambioTotal();
    return columnasCalculo(
      this.nombreMesAnterior(),
      cambio && { filas: this.filasGrilla().length, texto: cambio.monto },
    );
  });

  /** Diferencia del líquido total con el mes anterior. */
  readonly cambioTotal = computed(() => {
    const mes = this.mesAnterior();
    if (!mes) return null;
    const anterior = [...mes.filas.values()].reduce((total, f) => total + f.liquidoAPago, 0);
    const actual = this.filasGrilla().reduce((total, f) => total + f.liquidoAPago, 0);
    return this.presentarCambio(actual - anterior, variacionRelativa(anterior, actual));
  });

  readonly comparacionTotalAbierta = signal(false);
  readonly comparacionTotal = computed(() => {
    const mes = this.mesAnterior();
    const nomina = this.nomina();
    if (!this.comparacionTotalAbierta() || !mes || !nomina) return null;
    return presentarComparacionTotal(
      this.filasGrilla(),
      [...mes.filas.values()],
      mes.periodo,
      nomina.periodo,
    );
  });

  /** Trabajador abierto en el panel lateral. */
  readonly trabajadorDetalle = signal<string | null>(null);
  readonly pestanaPanel = signal<PestanaPanelCalculo>('desglose');
  readonly cargandoDetalle = signal(false);
  private readonly liquidacionAnterior = signal<LiquidacionCalculada | null>(null);
  readonly filaDetalle = computed(
    () => this.filas().find((f) => f.trabajadorId === this.trabajadorDetalle()) ?? null,
  );
  readonly comparacionDetalle = computed(() => {
    const actual = this.filaDetalle()?.origen;
    const anterior = this.liquidacionAnterior();
    const mes = this.mesAnterior();
    const nomina = this.nomina();
    if (!actual || !anterior || !mes || !nomina) return null;
    return presentarComparacion(anterior, actual, mes.periodo, nomina.periodo);
  });

  readonly vistaImpresionAbierta = signal(false);
  private readonly empresaDocumento = signal<DocumentoLiquidacionEmpresa | null>(null);
  private readonly extrasDocumento = signal<{
    trabajadorMeta: LiquidacionDocumentoTrabajadorMetaInput;
    detalle: LiquidacionDocumentoDetalleInput;
    cierre: LiquidacionDocumentoCierreInput;
    numeroDocumento: string;
    fechaEmision: string | null;
  } | null>(null);
  /** Con qué se arma la hoja de la liquidación, en el panel y al imprimir. */
  readonly documento = computed(() => {
    const liquidacion = this.filaDetalle()?.origen;
    const extras = this.extrasDocumento();
    if (!liquidacion || !extras) return null;
    const nomina = this.nomina();
    return {
      ...extras,
      liquidacion,
      empresa: this.empresaDocumento() ?? {
        razonSocial: nomina?.empresaNombre || 'Empleador',
        rut: null,
        direccion: null,
      },
      nomina: {
        periodo: nomina?.periodo || liquidacion.periodo,
        fechaPago: nomina?.fechaPago || null,
      },
    };
  });
  readonly hojaDocumento = computed(() => {
    const documento = this.documento();
    return documento ? buildLiquidacionDocumentoSheetFromCalculada(documento) : null;
  });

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

  readonly versionCalculo = computed(() => this.nomina()?.evidenciaCalculo?.versionCalculo ?? 0);

  /** Totales de la rectificación, en una línea. */
  readonly resumenRectificacion = computed(() => {
    const totales = this.esRectificacion() ? this.totalesRectificacion() : null;
    if (!totales) return null;
    return `Líquido original ${formatearClp(totales.original.liquido)}, diferencia ${montoConSigno(totales.diferencia.liquido)}, acumulado ${formatearClp(totales.acumulado.liquido)}.`;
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

  readonly filtros = construirFiltrosCalculo();
  readonly persistenceKey = PERSISTENCIA_GRILLA_CALCULO;
  readonly estadoVacio = computed(() => {
    if (this.calculoDisponible()) {
      return {
        titulo: 'Nadie en esta vista',
        detalle: 'Elija «Todos» para ver a los demás trabajadores.',
      };
    }
    return this.calculoNoVigente()
      ? {
          titulo: 'Hay que recalcular la nómina',
          detalle: 'La dotación o los movimientos cambiaron después del último cálculo.',
        }
      : {
          titulo: 'Aún no se ha calculado',
          detalle: 'Presione «Calcular nómina» para ver el desglose por trabajador.',
        };
  });

  readonly formatearClp = formatearClp;
  readonly tonoEstado = tonoEstadoCalculo;

  readonly puedeEditar = this.permisos.puedeEscribirNomina;

  readonly motivoNoRecalcular = computed(() => {
    if (this.puedeCalcular()) return null;
    if (this.calculando()) return 'La nómina se está calculando.';
    return 'Resuelva las incidencias críticas antes de recalcular.';
  });

  cambioDeFila(fila: FilaCalculoTrabajador) {
    return this.presentarCambio(fila.cambio ?? null, fila.cambioRelativo ?? null);
  }

  private presentarCambio(monto: number | null, relativo: number | null) {
    if (monto === null) return { monto: 'Nuevo', porcentaje: '', tono: 'suma' as const };
    // Los decimales del cálculo dejaban «+$0» y «−$0»: en pesos no hubo cambio.
    if (Math.round(monto) === 0) return { monto: 'Igual', porcentaje: '', tono: 'igual' as const };
    return {
      monto: montoConSigno(monto),
      porcentaje: porcentajeConSigno(relativo),
      tono: tonoCambio(monto),
    };
  }

  trackByTrabajador(_: number, fila: FilaCalculoTrabajador): string {
    return fila.trabajadorId;
  }

  constructor() {
    effect(() => {
      const id = this.nominaPeriodoId();
      if (id) {
        this.pestana.set('todos');
        this.cerrarDetalle();
        void this.cargar(id);
      }
    });
  }

  private async cargar(nominaPeriodoId: string): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(null);
    this.resumenCalculo.set(null);
    this.filasGrilla.set([]);
    this.mesAnterior.set(null);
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
        await Promise.all([
          this.cargarGrilla(),
          this.cargarMesAnterior(nomina),
          this.cargarVerificacion(nominaPeriodoId),
        ]);
      } else {
        this.verificacionGuardada.set(null);
      }
    } catch (error) {
      this.errorCarga.set(mensajeErrorAccion(error, 'cargar el cálculo'));
    } finally {
      this.cargando.set(false);
    }
  }

  async recargar(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (id) await this.cargar(id);
  }

  private async cargarGrilla(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    const [filas, resumen] = await Promise.all([
      this.calculoAdapter.listarFilasCalculo(id),
      this.calculoAdapter.obtenerResumenCalculo(id),
    ]);
    const prevision = await this.calculoAdapter
      .listarPrevisionTrabajadores(filas.map((fila) => fila.idPersona))
      .catch(() => new Map<number, { afp: string | null; salud: string | null }>());
    this.filasGrilla.set(
      filas.map((fila) => {
        const presentada = presentarFilaCalculoListado(fila);
        const datos = prevision.get(fila.idPersona);
        return datos ? { ...presentada, afp: datos.afp, salud: datos.salud } : presentada;
      }),
    );
    this.resumenCalculo.set(resumen ?? RESUMEN_CALCULO_VACIO);
  }

  /** Sin el mes anterior el cálculo se revisa igual: solo no se compara. */
  private async cargarMesAnterior(nomina: NominaPeriodo): Promise<void> {
    this.mesAnterior.set(await this.comparaciones.cargarMesAnterior(nomina).catch(() => null));
  }

  async abrirDetalle(
    fila: FilaCalculoTrabajador,
    pestana: PestanaPanelCalculo = 'desglose',
  ): Promise<void> {
    this.trabajadorDetalle.set(fila.trabajadorId);
    this.pestanaPanel.set(pestana);
    this.liquidacionAnterior.set(null);
    this.extrasDocumento.set(null);
    this.cargandoDetalle.set(true);
    try {
      const previa = this.mesAnterior()?.filas.get(fila.idPersona);
      const [liquidacion, anterior] = await Promise.all([
        this.cargarLiquidacion(fila),
        previa ? this.cargarLiquidacionAnterior(previa) : null,
      ]);
      if (this.trabajadorDetalle() !== fila.trabajadorId) return;
      this.liquidacionAnterior.set(anterior);
      if (liquidacion) await this.prepararDocumento(liquidacion);
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar el desglose'));
      this.cerrarDetalle();
    } finally {
      this.cargandoDetalle.set(false);
    }
  }

  cerrarDetalle(): void {
    this.trabajadorDetalle.set(null);
    this.vistaImpresionAbierta.set(false);
  }

  /** Completa la fila con su desglose guardado. */
  private async cargarLiquidacion(
    fila: FilaCalculoTrabajador,
  ): Promise<LiquidacionCalculada | null> {
    if (fila.origen) return fila.origen;
    const periodo = this.nomina()?.periodo;
    if (!fila.idCalculoTrabajador || !periodo) return null;
    const detalle = await this.calculoAdapter.obtenerDetalleTrabajadorCalculo(
      fila.idCalculoTrabajador,
      periodo,
    );
    if (!detalle) return null;
    const completa = presentarFilaCalculo(detalle.liquidacion, {
      afp: inferirAfp(detalle.liquidacion) ?? fila.afp,
      salud: inferirSalud(detalle.liquidacion) ?? fila.salud,
      sueldoBase: detalle.trabajador.sueldoBase,
    });
    this.filasGrilla.update((filas) =>
      filas.map((f) =>
        f.trabajadorId === fila.trabajadorId
          ? { ...completa, detalleCargado: true, idCalculoTrabajador: fila.idCalculoTrabajador }
          : f,
      ),
    );
    return detalle.liquidacion;
  }

  private cargarLiquidacionAnterior(
    previa: FilaCalculoTrabajadorListado,
  ): Promise<LiquidacionCalculada | null> {
    return this.comparaciones.cargarLiquidacion(previa, this.mesAnterior()!.periodo);
  }

  async abrirVersiones(): Promise<void> {
    const nomina = this.nomina();
    if (!nomina) return;
    this.versionesAbierto.set(true);
    this.versiones.set(null);
    this.errorVersiones.set(null);
    try {
      this.versiones.set(
        presentarVersionesCalculo(
          await this.calculoAdapter.listarVersionesCalculo(nomina.id),
          this.versionCalculo(),
          !this.calculoNoVigente(),
        ),
      );
    } catch (error) {
      this.errorVersiones.set(mensajeErrorAccion(error, 'cargar las versiones del cálculo'));
    }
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
      this.pestana.set('todos');
      await Promise.all([this.cargarGrilla(), this.cargarMesAnterior(nomina)]);
      if (this.nomina()?.naturaleza === 'rectificacion') {
        this.totalesRectificacion.set(await this.calculoAdapter.obtenerTotalesRectificacion(nomina.id));
      }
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

  /** Mientras no haya un cálculo vigente, calcular es lo que corresponde. */
  accionPropia(): AccionPaso | null {
    if (this.calculoDisponible() || this.cargando() || this.errorCarga()) return null;
    if (!this.puedeEditar()) return null;
    return {
      id: 'calcular',
      etiqueta: this.calculoNoVigente() ? 'Recalcular nómina' : 'Calcular nómina',
      bloqueada: this.motivoNoRecalcular(),
      ejecutar: () => this.calcular(),
    };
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

  private async prepararDocumento(liquidacion: LiquidacionCalculada): Promise<void> {
    const fila = this.filaDetalle();
    if (!fila) return;
    const periodo = this.nomina()?.periodo || liquidacion.periodo;
    const [parametros] = await Promise.all([
      this.parametrosGenerales.obtenerUltimoHastaPeriodo(periodo).catch(() => null),
      this.cargarEmpresaDocumento(),
    ]);
    this.extrasDocumento.set(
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

  imprimir(): void {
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
