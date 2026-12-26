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
  hayDiferenciasServidor,
  presentarDiferenciasCierre,
  requisitosCierre,
  textoDiferenciasCierre,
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
import { PuedeEscribirDirective } from '../../../../../../../core/auth/puede-escribir.directive';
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
  readonly cargando = signal(false);
  readonly ejecutando = signal(false);
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly motivoCierre = signal('');
  readonly motivoReapertura = signal('');
  readonly mostrarReabrir = signal(false);
  readonly confirmarCierreVisible = signal(false);
  readonly confirmarAprobacionVisible = signal(false);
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
    };
  });

  readonly requisitos = computed(() => {
    const datos = this.datosCierre();
    return datos ? requisitosCierre(datos) : [];
  });
  readonly tituloRequisitos = computed(() => {
    const requisitos = this.requisitos();
    return `Requisitos, ${requisitos.filter((r) => r.cumplido).length} de ${requisitos.length}`;
  });
  private readonly pendientes = computed(() => 
    this.requisitos().filter((r) => !r.cumplido && !r.soloAviso),
  );

  readonly todoCumplido = computed(
    () => this.requisitos().length > 0 && this.pendientes().length === 0,
  );
  readonly textoDiferencias = computed(() =>
    textoDiferenciasCierre(this.nomina()?.estado ?? 'borrador'),
  );
  /** Se repite al aprobar y al cerrar: es la última oportunidad de verlo. */
  private readonly avisoDiferencias = computed(() => {
    const diferencias = this.diferencias();
    return diferencias
      ? `El servidor obtuvo otros montos en ${contar(diferencias.personas, 'persona', 'personas')}. Revíselos antes de seguir. `
      : '';
  });
  readonly mensajeCierre = computed(
    () =>
      `${this.avisoDiferencias()}Quedará bloqueada. Para cambiar algo después deberá rectificarla o reabrirla.`,
  );
  readonly cerrada = computed(() => this.nomina()?.estado === 'cerrada');
  readonly puedeAprobar = computed(
    () =>
      this.capabilities.puedeAprobarNomina()
      && this.nomina()?.estado === 'validada'
      && !this.calculoNoVigente(),
  );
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

  readonly mensajeAprobacion = computed(() => {
    const n = this.nomina();
    if (!n) return '';
    const personas = contar(n.trabajadorIds.length, 'persona', 'personas');
    return `${this.avisoDiferencias()}Líquido por ${formatearClp(n.totalLiquido)} a ${personas}. Después podrá generar las liquidaciones.`;
  });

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

  /** Lo que hay que hacer antes de cerrar; sin nada pendiente, la cabecera ofrece cerrar. */
  accionPropia(): AccionPaso | null {
    const datos = this.datosCierre();
    if (!datos || this.cargando()) return null;
    const sinPermiso = (puede: boolean, verbo: string) =>
      puede ? null : `Su perfil no puede ${verbo} nóminas.`;
    switch (accionCierre(datos)) {
      case 'resolver': {
        const { resumen } = datos;
        const pendientes =
          (resumen.conIncidenciasCriticas ?? 0) +
          (resumen.advertenciasPendientes ?? resumen.conAdvertencias ?? 0);
        return {
          id: 'resolver',
          etiqueta: `Resolver ${contar(pendientes, 'observación', 'observaciones')}`,
          ejecutar: () =>
            this.listaIncidencias()?.nativeElement.scrollIntoView({ behavior: 'smooth' }),
        };
      }
      case 'conciliar':
        return {
          id: 'conciliar',
          etiqueta: `Conciliar ${contar(this.consolidaciones().length, 'pago', 'pagos')}`,
          bloqueada: sinPermiso(this.puedeConsolidar(), 'conciliar'),
          ejecutar: () => this.aplicarConsolidaciones(),
        };
      case 'validar':
        return {
          id: 'validar',
          etiqueta: 'Validar nómina',
          bloqueada: sinPermiso(this.capabilities.puedeValidarNomina(), 'validar'),
          ejecutar: () => this.validarNomina(),
        };
      case 'aprobar':
        return {
          id: 'aprobar',
          etiqueta: 'Aprobar nómina',
          bloqueada: sinPermiso(this.puedeAprobar(), 'aprobar'),
          ejecutar: () => this.solicitarAprobacion(),
        };
      case 'liquidaciones':
        return {
          id: 'liquidaciones',
          etiqueta: 'Generar liquidaciones',
          bloqueada: this.puedeGenerarLiquidaciones()
            ? null
            : 'Su perfil no puede generar liquidaciones.',
          ejecutar: () => this.solicitarGeneracionLiquidaciones(),
        };
      case null:
        return null;
    }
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
      const [resumen, consolidaciones, liquidaciones, diferencias] = await Promise.all([
        this.servicio.obtenerResumenValidacionNomina(nominaPeriodoId),
        nomina?.tipo === 'mensual' && nomina.naturaleza === 'liquidacion_legal'
          ? this.servicio.listarConsolidacionesPendientes(nominaPeriodoId)
          : Promise.resolve([]),
        this.servicio.listarLiquidacionesNomina(nominaPeriodoId),
        this.leerDiferencias(nominaPeriodoId, nomina?.evidenciaCalculo?.idCalculoPeriodo),
      ]);
      this.nomina.set(nomina);
      this.resumen.set(resumen);
      this.consolidaciones.set(consolidaciones);
      this.liquidaciones.set(liquidaciones);
      this.diferencias.set(diferencias);
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cargar el resumen de cierre'));
    } finally {
      this.cargando.set(false);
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

  async validarNomina(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id || this.ejecutando()) return;
    this.ejecutando.set(true);
    this.error.set(null);
    try {
      await this.servicio.validarNomina(id);
      this.mensaje.set('Nómina validada. Ya puede aprobarla.');
      await this.cargar(id);
      this.nominaCabeceraCambiada.emit({
        trazabilidad: { tipo: 'validacion', motivo: 'Nómina validada sin incidencias pendientes.' },
      });
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'validar la nómina'));
    } finally {
      this.ejecutando.set(false);
    }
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
        this.mensaje.set('Incidencias resueltas. Ya puede aprobar la nómina.');
      }
      await this.cargar(id);
      this.nominaCabeceraCambiada.emit(
        valida
          ? { trazabilidad: { tipo: 'validacion', motivo: 'Incidencias resueltas; nómina validada.' } }
          : {},
      );
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, accion));
    } finally {
      this.procesandoDecision.set(null);
    }
  }

  async aprobarNomina(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) return;
    this.confirmarAprobacionVisible.set(false);
    this.ejecutando.set(true);
    this.error.set(null);
    try {
      await this.servicio.aprobarNomina(id);
      this.mensaje.set('Nómina aprobada. Ya puede generar las liquidaciones.');
      await this.cargar(id);
      this.nominaCabeceraCambiada.emit({ trazabilidad: { tipo: 'aprobacion', motivo: 'Nómina aprobada.' } });
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'aprobar la nómina'));
    } finally {
      this.ejecutando.set(false);
    }
  }

  solicitarAprobacion(): void {
    if (this.puedeAprobar()) this.confirmarAprobacionVisible.set(true);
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

  async cerrarNomina(): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id || !this.todoCumplido()) return;
    this.confirmarCierreVisible.set(false);
    this.ejecutando.set(true);
    this.error.set(null);
    try {
      await this.servicio.cerrarNomina(id, { motivo: this.motivoCierre().trim() || undefined });
      this.mensaje.set('Nómina cerrada.');
      const refrescada = await this.servicio.obtenerNomina(id);
      this.nomina.set(refrescada);
      this.nominaCabeceraCambiada.emit({
        registrarPasoCompletado: 'closure',
        trazabilidad: {
          tipo: 'cierre',
          motivo: this.motivoCierre().trim() || 'Nómina cerrada operativamente.',
        },
      });
    } catch (error) {
      this.error.set(mensajeErrorAccion(error, 'cerrar la nómina'));
    } finally {
      this.ejecutando.set(false);
    }
  }

  solicitarCierre(): void {
    if (this.todoCumplido()) this.confirmarCierreVisible.set(true);
  }

  puedeContinuar(): ResultadoAvancePaso {
    if (this.cerrada()) {
      return { ok: false, razon: 'La nómina ya está cerrada.' };
    }
    if (!this.puedeCerrar()) {
      return {
        ok: false,
        razon: 'El cierre requiere rol de administración de remuneraciones.',
      };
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
