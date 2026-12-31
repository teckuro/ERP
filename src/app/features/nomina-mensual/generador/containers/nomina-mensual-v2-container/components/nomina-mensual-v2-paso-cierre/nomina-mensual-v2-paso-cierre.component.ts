import { CambiosSinGuardarService } from '../../../../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { mensajeErrorAccion } from '../../../../../../../core/errors/erp-supabase-user-message';
/**
 * Paso Cierre del generador: qué falta para cerrar, las incidencias por decidir y las
 * liquidaciones generadas. Lo que corresponde hacer va en el botón de la cabecera.
 */

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Check } from 'lucide-angular/src/icons';
import { MessageBoxComponent } from '../../../../../../../shared/components/ui/feedback/message-box/message-box.component';
import { AvisoBreveComponent } from '../../../../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { EstadoFilaComponent } from '../../../../../../../shared/components/ui/data-grid';
import { formatearClp } from '../../../../../../../shared/dominio/moneda';

import { NominaCalculoVerificacionRepository } from '../../../../../data-access/nomina-calculo-verificacion.repository';
import type {
  IncidenciaNomina,
  NominaPeriodo,
  ResumenValidacionNomina,
} from '../../../../../models/nomina-periodo.models';
import type {
  NominaConsolidacion,
  NominaLiquidacionResumen,
} from '../../../../../models/nomina-consolidacion.models';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import { NominaMensualCapabilitiesService } from '../../../../../services/nomina-mensual-capabilities.service';
import {
  advertenciaPendiente,
  etiquetaEstadoDecisionIncidencia,
  incidenciaCriticaPendiente,
} from '../../../../../rules/nomina-validacion-incidencias.rules';
import {
  accionCierre,
  accionEtapaFallida,
  confirmacionCierre,
  hayDiferenciasServidor,
  observacionesPendientes,
  presentarDiferenciasCierre,
  requisitosCierre,
  textoCierreInterrumpido,
  textoDiferenciasCierre,
  textoEtapaEnCurso,
  type DatosCierre,
  type DiferenciasCierre,
} from '../../../../presenters/nomina-cierre.presenter';
import { contar } from '../../../../presenters/nomina-pasos-vista.presenter';
import type {
  AccionPaso,
  PasoNominaPort,
  ResultadoAvancePaso,
} from '../../facade/nomina-mensual-v2-navegacion';
import {
  MENSAJE_CALCULO_NO_VIGENTE,
  RAZON_CIERRE_MODAL_PENDIENTE,
  esCalculoNoVigente,
} from '../../facade/nomina-mensual-v2-navegacion';
import type { NominaCabeceraCambiadaEvent } from '../../../../models/nomina-cabecera-cambiada.models';
import {
  formatearFechaLiquidacion,
  liquidacionReferenciaCobertura,
  liquidacionVigente,
  prepararFilasLiquidacionesInternas,
} from '../../../../../presenters/nomina-liquidaciones-internas.presenter';
import {
  calcularTrabajadoresSinLiquidacion,
  esLiquidacionesSoloLectura,
  puedeRegenerarLiquidacionesInternas,
} from '../../../../../rules/nomina-liquidaciones-internas-ui.rules';
import {
  etapasPendientesCierre,
  type EtapaCierreNomina,
} from '../../../../../rules/nomina-cierre-etapas.rules';
import { PuedeEscribirDirective } from '../../../../../../../core/auth/puede-escribir.directive';
import { IconoAccionComponent } from '../../../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';
type FiltroSeveridadIncidencia = 'todas' | 'critica' | 'advertencia';

const ETIQUETAS_TIPO_INCIDENCIA: Record<string, string> = {
  datos_incompletos: 'Datos incompletos',
  prevision: 'Previsión',
  bancario: 'Datos bancarios',
  movimiento: 'Movimiento',
  calculo: 'Cálculo',
  dotacion: 'Dotación',
  'dotacion-vacia': 'Dotación',
  'trabajador-duplicado-en-segmentos': 'Dotación',
};

function etiquetaTipoIncidencia(tipo: string): string {
  return ETIQUETAS_TIPO_INCIDENCIA[tipo] ?? 'Revisión requerida';
}

@Component({
  selector: 'app-nomina-mensual-v2-paso-cierre',
  standalone: true,
  imports: [
    IconoAccionComponent,
    AvisoBreveComponent,
    EstadoFilaComponent,
    LucideAngularModule,
    MessageBoxComponent,
    PuedeEscribirDirective,
  ],
  templateUrl: './nomina-mensual-v2-paso-cierre.component.html',
  styleUrls: ['../../paso-grilla.css', './nomina-mensual-v2-paso-cierre.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoCierreComponent implements PasoNominaPort {
  private readonly servicio = inject(NominaPeriodoService);
  private readonly capabilities = inject(NominaMensualCapabilitiesService);
  private readonly verificaciones = inject(NominaCalculoVerificacionRepository);
  private readonly router = inject(Router);

  readonly iconoCumplido = Check;
  readonly formatearClp = formatearClp;
  readonly formatearFechaLiquidacion = formatearFechaLiquidacion;

  private readonly listaIncidencias = viewChild<ElementRef<HTMLElement>>('listaIncidencias');

  readonly nominaPeriodoId = input<string | null>(null);
  readonly preparacionExterna = input(false);
  readonly nominaCabeceraCambiada = output<NominaCabeceraCambiadaEvent>();
  readonly verEnDotacionSolicitado = output<string>();

  readonly nomina = signal<NominaPeriodo | null>(null);
  readonly resumen = signal<ResumenValidacionNomina | null>(null);
  readonly consolidaciones = signal<readonly NominaConsolidacion[]>([]);
  readonly liquidaciones = signal<readonly NominaLiquidacionResumen[]>([]);
  readonly diferencias = signal<DiferenciasCierre | null>(null);
  private readonly liquidosNegativos = signal<readonly string[]>([]);
  readonly cargando = signal(false);
  readonly ejecutando = signal(false);
  private readonly etapaEnCurso = signal<EtapaCierreNomina | null>(null);
  /** Qué se está haciendo mientras la pantalla está bloqueada. */
  readonly progreso = computed(() => {
    const etapa = this.etapaEnCurso();
    return etapa ? textoEtapaEnCurso(etapa) : null;
  });
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly motivoCierre = signal('');
  readonly motivoReapertura = signal('');
  readonly mostrarReabrir = signal(false);
  readonly confirmarCierreVisible = signal(false);
  readonly confirmarGeneracionLiquidacionesVisible = signal(false);
  readonly filtroSeveridad = signal<FiltroSeveridadIncidencia>('todas');
  readonly busquedaIncidencia = signal('');
  /** Advertencia que se está justificando. */
  readonly justificando = signal<string | null>(null);
  readonly procesandoDecision = signal<string | null>(null);
  readonly justificaciones = signal<Record<string, string>>({});
  readonly etiquetaTipoIncidencia = etiquetaTipoIncidencia;

  readonly esMensualConsolidadora = computed(() => {
    const n = this.nomina();
    return n?.tipo === 'mensual' && n.naturaleza === 'liquidacion_legal';
  });

  private readonly datosCierre = computed<DatosCierre | null>(() => {
    const nomina = this.nomina();
    const resumen = this.resumen();
    if (!nomina || !resumen) return null;
    const referencia = liquidacionReferenciaCobertura(this.filasLiquidaciones());
    return {
      nomina,
      resumen,
      porConciliar: this.esMensualConsolidadora() ? this.consolidaciones().length : null,
      conLiquidacion: referencia?.totalTrabajadores ?? null,
      diferencias: this.diferencias(),
      liquidosNegativos: this.liquidosNegativos(),
    };
  });

  readonly requisitos = computed(() => {
    const datos = this.datosCierre();
    return datos ? requisitosCierre(datos) : [];
  });
  /** Los que hay que tener antes; lo que hace la propia acción de cerrar no se cuenta. */
  private readonly previos = computed(() => this.requisitos().filter((r) => !r.alCerrar));
  readonly tituloRequisitos = computed(() => {
    const previos = this.previos();
    return `Requisitos, ${previos.filter((r) => r.cumplido).length} de ${previos.length}`;
  });
  private readonly pendientes = computed(() =>
    this.previos().filter((r) => !r.cumplido && !r.soloAviso),
  );

  readonly todoCumplido = computed(
    () => this.requisitos().length > 0 && this.pendientes().length === 0,
  );
  readonly textoDiferencias = computed(() =>
    textoDiferenciasCierre(this.nomina()?.estado ?? 'borrador'),
  );
  /** Quien no puede cerrar deja la nómina aprobada y con sus liquidaciones. */
  private readonly destino = computed(() => (this.puedeCerrar() ? 'cerrada' : 'liquidada'));
  readonly confirmacion = computed(() => {
    const datos = this.datosCierre();
    return datos ? confirmacionCierre(datos, this.destino()) : null;
  });
  readonly cerrada = computed(() => this.nomina()?.estado === 'cerrada');
  readonly puedeCerrar = this.capabilities.puedeCerrarNomina;
  readonly puedeConsolidar = this.capabilities.puedeConsolidarNomina;
  readonly puedeGenerarLiquidaciones = this.capabilities.puedeGenerarLiquidaciones;

  readonly calculoNoVigente = computed(() => esCalculoNoVigente(this.nomina()?.evidenciaCalculo));
  readonly versionCalculo = computed(() => this.nomina()?.evidenciaCalculo?.versionCalculo ?? 0);
  readonly mensajeCalculoNoVigente = MENSAJE_CALCULO_NO_VIGENTE;

  readonly filasLiquidaciones = computed(() =>
    prepararFilasLiquidacionesInternas(
      this.liquidaciones(),
      this.nomina()?.estado ?? 'borrador',
    ),
  );
  readonly liquidacionVigente = computed(() => liquidacionVigente(this.filasLiquidaciones()));
  readonly soloLecturaLiquidaciones = computed(() =>
    esLiquidacionesSoloLectura(this.nomina()?.estado ?? 'borrador'),
  );
  readonly puedeRegenerarLiquidaciones = computed(() =>
    puedeRegenerarLiquidacionesInternas(
      this.nomina()?.estado ?? 'borrador',
      !this.calculoNoVigente(),
    ) && this.puedeGenerarLiquidaciones(),
  );
  readonly trabajadoresSinLiquidacion = computed(() => {
    const filas = this.filasLiquidaciones();
    const referencia = liquidacionReferenciaCobertura(filas);
    const dotacionIds = this.nomina()?.trabajadorIds.length ?? 0;
    const totalNomina = dotacionIds > 0
      ? dotacionIds
      : (this.resumen()?.totalTrabajadores ?? referencia?.totalTrabajadores ?? 0);
    return calcularTrabajadoresSinLiquidacion(
      totalNomina,
      referencia?.totalTrabajadores,
      { hayLotesMaterializados: filas.length > 0 },
    );
  });
  readonly textoSinLiquidacion = computed(() => {
    const faltan = this.trabajadoresSinLiquidacion();
    return faltan > 0 ? `${contar(faltan, 'trabajador', 'trabajadores')} sin liquidación.` : '';
  });
  readonly etiquetaAccionLiquidaciones = computed(() =>
    this.liquidaciones().length > 0 ? 'Regenerar liquidaciones' : 'Generar liquidaciones',
  );

  readonly incidenciasFiltradas = computed<IncidenciaNomina[]>(() => {
    const resumen = this.resumen();
    if (!resumen) return [];
    const filtro = this.filtroSeveridad();
    const busqueda = this.busquedaIncidencia().trim().toLowerCase();
    const todas = [...resumen.incidenciasCriticas, ...resumen.advertencias];

    return todas.filter((inc) => {
      if (filtro !== 'todas' && inc.severidad !== filtro) return false;
      if (busqueda && !inc.mensaje.toLowerCase().includes(busqueda)) return false;
      return true;
    });
  });

  readonly totalIncidencias = computed(() => {
    const r = this.resumen();
    return r ? r.incidenciasCriticas.length + r.advertencias.length : 0;
  });

  readonly fechaCierre = computed(() => {
    const n = this.nomina();
    return formatearFechaLiquidacion(n?.closedAt ?? n?.updatedAt ?? '');
  });

  /** Con liquidaciones ya generadas: la primera vez se hace desde la cabecera. */
  readonly ofreceRegenerar = computed(
    () =>
      ['aprobada', 'liquidada'].includes(this.nomina()?.estado ?? '') &&
      this.liquidaciones().length > 0 &&
      this.puedeGenerarLiquidaciones(),
  );

  readonly porConciliar = computed(() =>
    this.cerrada() || !this.esMensualConsolidadora() ? [] : this.consolidaciones(),
  );

  readonly resumenReaperturaSections = computed(() => {
    const liquidos = this.liquidaciones().filter((l) => l.activo);
    const version = this.versionCalculo();
    const items = liquidos.slice(0, 5).map(
      (l) =>
        `Versión ${l.version}: ${contar(l.totalTrabajadores, 'trabajador', 'trabajadores')}, ${formatearClp(l.totalLiquido)}`,
    );
    return [
      {
        title: 'Qué pierde vigencia',
        text: `El cálculo (versión ${version || '—'}) quedará no vigente y deberá recalcular.`,
        tone: 'attention' as const,
      },
      {
        title: 'Liquidaciones afectadas',
        text:
          liquidos.length === 0
            ? 'No hay liquidaciones vigentes en esta nómina.'
            : 'Dejarán de estar vigentes.',
        items: items.length > 0 ? items : undefined,
        tone: liquidos.length > 0 ? ('attention' as const) : ('neutral' as const),
      },
      {
        title: 'Consecuencia',
        text: 'Tras reabrir, revise dotación y movimientos, recalcule y regenere las liquidaciones si corresponde.',
        tone: 'info' as const,
      },
    ];
  });

  /** Resolver, conciliar o completar el cierre, que valida, aprueba, genera y cierra de una vez. */
  accionPropia(): AccionPaso | null {
    const datos = this.datosCierre();
    if (!datos || this.cargando()) return null;
    switch (accionCierre(datos)) {
      case 'resolver':
        return {
          id: 'resolver',
          etiqueta: `Resolver ${contar(observacionesPendientes(datos), 'observación', 'observaciones')}`,
          ejecutar: () =>
            this.listaIncidencias()?.nativeElement.scrollIntoView({ behavior: 'smooth' }),
        };
      case 'conciliar':
        return {
          id: 'conciliar',
          etiqueta: `Conciliar ${contar(this.consolidaciones().length, 'pago', 'pagos')}`,
          bloqueada: this.puedeConsolidar() ? null : 'Su perfil no puede conciliar nóminas.',
          ejecutar: () => this.aplicarConsolidaciones(),
        };
      case 'cerrar': {
        const diagnostico = this.puedeContinuar();
        return {
          id: 'cerrar',
          etiqueta: this.etiquetaCierre(),
          bloqueada: diagnostico.ok ? null : diagnostico.razon,
          ejecutar: () => this.solicitarCierre(),
        };
      }
      case null:
        return null;
    }
  }

  private etiquetaCierre(): string {
    return this.nomina()?.estado === 'liquidada'
      ? 'Cerrar nómina'
      : (this.confirmacion()?.titulo ?? 'Cerrar nómina');
  }

  /** Se revisa todo el camino antes de partir, para no detenerse a la mitad por un permiso. */
  private permisoFaltante(): string | null {
    const estado = this.nomina()?.estado;
    const etapas = (estado && etapasPendientesCierre(estado, this.destino())) || [];
    if (!etapas.length) return 'El cierre requiere rol de administración de remuneraciones.';
    const permisos: Record<EtapaCierreNomina, [puede: () => boolean, accion: string]> = {
      validar: [this.capabilities.puedeValidarNomina, 'validar nóminas'],
      aprobar: [this.capabilities.puedeAprobarNomina, 'aprobar nóminas'],
      liquidaciones: [this.puedeGenerarLiquidaciones, 'generar liquidaciones'],
      cerrar: [this.puedeCerrar, 'cerrar nóminas'],
    };
    const falta = etapas.find((etapa) => !permisos[etapa][0]());
    return falta ? `Su perfil no puede ${permisos[falta][1]}.` : null;
  }

  constructor() {
    inject(CambiosSinGuardarService).registrar(() => {
      const incidencia = this.justificando();
      return incidencia !== null && !!this.justificaciones()[incidencia]?.trim();
    });
    effect(() => {
      const id = this.nominaPeriodoId();
      if (id) void this.cargar(id);
    });
  }

  private async cargar(nominaPeriodoId: string): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const nomina = await this.servicio.obtenerNomina(nominaPeriodoId);
      const [resumen, consolidaciones, liquidaciones, diferencias, negativos] = await Promise.all([
        this.servicio.obtenerResumenValidacionNomina(nominaPeriodoId),
        nomina?.tipo === 'mensual' && nomina.naturaleza === 'liquidacion_legal'
          ? this.servicio.listarConsolidacionesPendientes(nominaPeriodoId)
          : Promise.resolve([]),
        this.servicio.listarLiquidacionesNomina(nominaPeriodoId),
        this.leerDiferencias(nominaPeriodoId, nomina?.evidenciaCalculo?.idCalculoPeriodo),
        this.leerLiquidosNegativos(nomina),
      ]);
      this.nomina.set(nomina);
      this.resumen.set(resumen);
      this.consolidaciones.set(consolidaciones);
      this.liquidaciones.set(liquidaciones);
      this.diferencias.set(diferencias);
      this.liquidosNegativos.set(negativos);
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar el resumen de cierre'));
    } finally {
      this.cargando.set(false);
    }
  }

  /**
   * En una rectificación el líquido es una diferencia y puede ser negativo. Si no se puede leer,
   * la pantalla sigue: la base igual impide cerrar.
   */
  private async leerLiquidosNegativos(nomina: NominaPeriodo | null): Promise<readonly string[]> {
    const idCalculo = nomina?.evidenciaCalculo?.idCalculoPeriodo;
    if (idCalculo == null || nomina?.naturaleza === 'rectificacion') return [];
    try {
      return await this.verificaciones.listarLiquidosNegativos(idCalculo);
    } catch {
      return [];
    }
  }

  /** Si la verificación no se puede leer, el cierre funciona igual que sin ella. */
  private async leerDiferencias(
    nominaPeriodoId: string,
    idCalculo: number | null | undefined,
  ): Promise<DiferenciasCierre | null> {
    if (idCalculo == null) return null;
    try {
      const verificacion = await this.verificaciones.obtenerUltima(nominaPeriodoId);
      if (!hayDiferenciasServidor(verificacion, idCalculo)) return null;
      const ids = [...new Set(verificacion.diferencias.map((d) => d.idPersona))];
      const identidades = await this.verificaciones
        .listarIdentidades(idCalculo, ids)
        .catch(() => []);
      return presentarDiferenciasCierre(verificacion, identidades);
    } catch {
      return null;
    }
  }

  recargar(): void {
    const id = this.nominaPeriodoId();
    if (id && !this.cargando()) void this.cargar(id);
  }

  cambiarFiltroSeveridad(value: FiltroSeveridadIncidencia): void {
    this.filtroSeveridad.set(value);
  }

  setJustificacion(incidenciaId: string, value: string): void {
    this.justificaciones.update((actual) => ({ ...actual, [incidenciaId]: value }));
  }

  incidenciaCriticaPendiente(inc: IncidenciaNomina): boolean {
    return incidenciaCriticaPendiente(inc);
  }

  advertenciaPendiente(inc: IncidenciaNomina): boolean {
    return advertenciaPendiente(inc);
  }

  emitirVerEnDotacion(trabajadorId: string | undefined): void {
    if (trabajadorId) this.verEnDotacionSolicitado.emit(trabajadorId);
  }

  tonoIncidencia(inc: IncidenciaNomina): 'critico' | 'pendiente' | 'listo' {
    if (incidenciaCriticaPendiente(inc)) return 'critico';
    return advertenciaPendiente(inc) ? 'pendiente' : 'listo';
  }

  /** Pendiente: de qué es; decidida: cómo se decidió. */
  textoIncidencia(inc: IncidenciaNomina): string {
    const pendiente = incidenciaCriticaPendiente(inc) || advertenciaPendiente(inc);
    return pendiente
      ? etiquetaTipoIncidencia(inc.tipo)
      : etiquetaEstadoDecisionIncidencia(inc.estadoDecision ?? 'pendiente');
  }

  async marcarResuelta(inc: IncidenciaNomina): Promise<void> {
    await this.decidirIncidencia(inc, 'registrar la resolución', () =>
      this.servicio.registrarDecisionIncidencia(inc.id, 'resolver'),
    );
  }

  async aceptarAdvertencia(inc: IncidenciaNomina): Promise<void> {
    const justificacion = this.justificaciones()[inc.id]?.trim() ?? '';
    if (!justificacion) {
      this.error.set('Indique una justificación antes de aceptar la advertencia.');
      return;
    }
    await this.decidirIncidencia(inc, 'aceptar la advertencia', async () => {
      await this.servicio.registrarDecisionIncidencia(inc.id, 'aceptar', justificacion);
      this.justificando.set(null);
    });
  }

  /** Con la última decisión, la nómina queda validada sin otro paso. */
  private async decidirIncidencia(
    inc: IncidenciaNomina,
    accion: string,
    registrar: () => Promise<unknown>,
  ): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    this.procesandoDecision.set(inc.id);
    this.error.set(null);
    try {
      await registrar();
      const valida =
        this.nomina()?.estado === 'calculada' &&
        (await this.servicio.obtenerResumenValidacionNomina(id)).puedeValidar;
      if (valida) {
        await this.servicio.validarNomina(id);
        this.mensaje.set('Incidencias resueltas.');
      }
      await this.cargar(id);
      this.nominaCabeceraCambiada.emit(
        valida
          ? { trazabilidad: { tipo: 'validacion', motivo: 'Incidencias resueltas y nómina validada.' } }
          : {},
      );
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, accion));
    } finally {
      this.procesandoDecision.set(null);
    }
  }

  async aplicarConsolidaciones(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id || !this.esMensualConsolidadora()) return;
    this.ejecutando.set(true);
    this.error.set(null);
    try {
      const resultado = await this.servicio.aplicarConsolidaciones(id);
      this.mensaje.set(
        `Se ${resultado.aplicadas === 1 ? 'descontó' : 'descontaron'} ${contar(resultado.aplicadas, 'pago', 'pagos')} del mes.`,
      );
      await this.cargar(id);
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'aplicar la conciliación'));
    } finally {
      this.ejecutando.set(false);
    }
  }

  async generarLiquidaciones(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    this.confirmarGeneracionLiquidacionesVisible.set(false);
    this.ejecutando.set(true);
    this.error.set(null);
    try {
      await this.servicio.generarLiquidacionesNomina(id);
      this.mensaje.set(
        this.liquidaciones().length > 0
          ? 'Liquidaciones regeneradas. La versión anterior quedó como superada.'
          : 'Liquidaciones generadas.',
      );
      await this.cargar(id);
      this.nominaCabeceraCambiada.emit({
        trazabilidad: { tipo: 'liquidaciones', motivo: 'Liquidaciones generadas.' },
      });
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'generar liquidaciones'));
    } finally {
      this.ejecutando.set(false);
    }
  }

  solicitarGeneracionLiquidaciones(): void {
    if (!this.puedeRegenerarLiquidaciones()) return;
    this.confirmarGeneracionLiquidacionesVisible.set(true);
  }

  verLiquidacionesCompletas(): void {
    const id = this.nominaPeriodoId();
    if (!id) return;
    const nomina = this.nomina();
    const idCalculo = nomina?.evidenciaCalculo?.idCalculoPeriodo;
    const periodo = nomina?.periodo ?? this.liquidacionVigente()?.periodo;
    void this.router.navigate(['/remuneraciones/liquidaciones'], {
      queryParams: {
        nominaPeriodoId: id,
        ...(periodo ? { periodo } : {}),
        ...(idCalculo != null ? { idCalculoPeriodo: idCalculo } : {}),
      },
    });
  }

  /** Una sola confirmación: valida, aprueba, genera las liquidaciones y cierra. */
  async completarCierre(): Promise<void> {
    const id = this.nominaPeriodoId();
    const nomina = this.nomina();
    if (!id || !nomina || this.ejecutando() || !this.puedeContinuar().ok) return;
    const destino = this.destino();
    const boton = this.etiquetaCierre();
    const motivo = this.motivoCierre().trim();
    this.confirmarCierreVisible.set(false);
    this.ejecutando.set(true);
    this.error.set(null);
    let fallo: string | null = null;
    try {
      await this.servicio.completarCierre(id, {
        destino,
        idCalculoConfirmado: nomina.evidenciaCalculo?.idCalculoPeriodo ?? null,
        motivo: motivo || undefined,
        alIniciarEtapa: (etapa) => this.etapaEnCurso.set(etapa),
      });
    } catch (error) {
      fallo = mensajeErrorAccion(error, accionEtapaFallida(this.etapaEnCurso()));
    }
    try {
      // Con falla pudo quedar una parte hecha, o todo si solo se perdió la respuesta.
      await this.cargar(id);
      const actual = this.error() ? nomina.estado : (this.nomina()?.estado ?? nomina.estado);
      if (fallo && actual !== destino) {
        this.error.set(`${fallo}${textoCierreInterrumpido(nomina.estado, actual, boton)}`);
        this.nominaCabeceraCambiada.emit({});
        return;
      }
      this.mensaje.set(
        destino === 'cerrada' ? 'Nómina cerrada.' : 'Nómina aprobada y liquidaciones generadas.',
      );
      this.nominaCabeceraCambiada.emit(
        destino === 'cerrada'
          ? {
              registrarPasoCompletado: 'closure',
              trazabilidad: { tipo: 'cierre', motivo: motivo || 'Nómina cerrada operativamente.' },
            }
          : { trazabilidad: { tipo: 'liquidaciones', motivo: 'Liquidaciones generadas.' } },
      );
    } finally {
      this.etapaEnCurso.set(null);
      this.ejecutando.set(false);
    }
  }

  solicitarCierre(): void {
    if (this.puedeContinuar().ok) this.confirmarCierreVisible.set(true);
  }

  puedeContinuar(): ResultadoAvancePaso {
    if (this.cerrada()) {
      return { ok: false, razon: 'La nómina ya está cerrada.' };
    }
    if (this.ejecutando()) {
      return { ok: false, razon: 'Cierre en curso.' };
    }
    if (this.cargando()) {
      return { ok: false, razon: 'Cargando el resumen de cierre.' };
    }
    if (!this.todoCumplido()) {
      const falta = this.pendientes()[0];
      return {
        ok: false,
        razon: falta ? `Falta un requisito: ${falta.titulo.toLowerCase()}.` : 'Faltan requisitos.',
      };
    }
    const sinPermiso = this.permisoFaltante();
    if (sinPermiso) return { ok: false, razon: sinPermiso };
    return { ok: true };
  }

  async avanzar(): Promise<ResultadoAvancePaso> {
    const diagnostico = this.puedeContinuar();
    if (!diagnostico.ok) return diagnostico;
    this.solicitarCierre();
    return { ok: false, razon: RAZON_CIERRE_MODAL_PENDIENTE };
  }

  abrirReaperturaModal(): void {
    this.motivoReapertura.set('');
    this.error.set(null);
    this.mostrarReabrir.set(true);
  }

  cancelarReapertura(): void {
    if (this.ejecutando()) return;
    this.mostrarReabrir.set(false);
    this.motivoReapertura.set('');
    this.error.set(null);
  }

  async reabrirNomina(): Promise<void> {
    if (this.ejecutando()) return;
    const id = this.nominaPeriodoId();
    const motivo = this.motivoReapertura().trim();
    if (!id || !motivo) {
      this.error.set('Ingrese un motivo para reabrir la nómina.');
      return;
    }
    this.ejecutando.set(true);
    this.error.set(null);
    try {
      await this.servicio.reabrirNomina(id, { motivo });
      this.mensaje.set('Nómina reabierta para edición.');
      const refrescada = await this.servicio.obtenerNomina(id);
      this.nomina.set(refrescada);
      this.nominaCabeceraCambiada.emit({
        trazabilidad: { tipo: 'reapertura', motivo },
      });
      this.mostrarReabrir.set(false);
      this.motivoReapertura.set('');
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'reabrir la nómina'));
    } finally {
      this.ejecutando.set(false);
    }
  }

  etiquetaTipoConsolidacion(tipo: string): string {
    return tipo === 'anticipo' ? 'Anticipo' : 'Pago extraordinario';
  }
}
