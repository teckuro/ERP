import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronRight } from 'lucide-angular/src/icons';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso, ShellPageContext } from '../../../../layout/shell-page-context.service';
import { formatearClp } from '../../../../shared/dominio/moneda';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import { LicenciasMedicasService } from '../../../licencias-medicas/services/licencias-medicas.service';
import { LiquidacionesOficialesService } from '../../../liquidaciones-oficiales/services/liquidaciones-oficiales.service';
import { LreExportService } from '../../../lre/services/lre-export.service';
import { PreviredExportService } from '../../../previred/services/previred-export.service';
import type { LicenciaMedica } from '../../../licencias-medicas/models/licencia-medica.model';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import type { NominaPeriodoResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import { NovedadesMensualesService } from '../../../nomina-mensual/novedades/services/novedades-mensuales.service';
import type { NovedadMensual } from '../../../nomina-mensual/novedades/models/novedad-mensual.model';
import { ParametrosGeneralesService } from '../../../parametros-generales/services/parametros-generales.service';
import type { ParametroGeneral } from '../../../parametros-generales/models/parametro-general.model';
import { WorkspaceLoadingComponent } from '../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import {
  contarEmpleadosActivos,
  contarEmpleadosAptos,
  contarFichasIncompletas,
  contarMovimientosRevision,
  construirResumenOperativo,
  formatearValorEconomico,
  formatearValorKpi,
  periodoAnteriorYm,
  type ResumenParametrosEconomicos,
} from '../../rules/resumen-operativo.rules';
import {
  construirChecklistMes,
  contarLicenciasDelPeriodo,
  nominaPrincipalDelMes,
} from '../../rules/resumen-checklist-mes.rules';
import { construirBarrasCosto, construirDetalleCostoMes } from '../../rules/resumen-costo-mes.rules';
import {
  construirPendientesHoy,
  construirRecorridoMes,
  pendientesMesesAnteriores,
} from '../../rules/resumen-pendientes.rules';

@Component({
  selector: 'app-resumen-container',
  standalone: true,
  imports: [
    RouterLink,
    LucideAngularModule,
    WorkspaceLoadingComponent,
    MessageBoxComponent,
  ],
  templateUrl: './resumen-container.html',
  styleUrl: './resumen-container.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResumenContainer implements OnInit {
  readonly iconoIr = ChevronRight;
  private readonly router = inject(Router);
  readonly periodoActivo = inject(PeriodoActivoService);
  private readonly nominaService = inject(NominaPeriodoService);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly licenciasService = inject(LicenciasMedicasService);
  private readonly liquidacionesService = inject(LiquidacionesOficialesService);
  private readonly lreService = inject(LreExportService);
  private readonly previredService = inject(PreviredExportService);
  private readonly novedadesService = inject(NovedadesMensualesService);
  private readonly parametrosService = inject(ParametrosGeneralesService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly destroyRef = inject(DestroyRef);
  private pantallaInicializada = false;

  readonly loading = signal(true);
  readonly erroresCarga = signal<string[]>([]);
  readonly nominas = signal<NominaPeriodoResumen[] | null>(null);
  readonly empleados = signal<EmpleadoListado[] | null>(null);
  readonly licenciasPendientes = signal<LicenciaMedica[] | null>(null);
  readonly novedades = signal<NovedadMensual[] | null>(null);
  readonly parametros = signal<ResumenParametrosEconomicos | null>(null);
  readonly parametrosAnterior = signal<ResumenParametrosEconomicos | null>(null);
  /** Período del registro de parámetros vigente (puede ser de un mes anterior). */
  readonly parametrosPeriodo = signal<string | null>(null);
  readonly declaraciones = signal<{ lre: boolean; previred: boolean } | null>(null);
  readonly ultimaActualizacion = signal('');

  /** Mes que se mira en el gráfico; sin elegir, el período activo. */
  readonly mesElegido = signal<string | null>(null);

  readonly formatearClp = formatearClp;
  readonly formatearValorKpi = formatearValorKpi;
  readonly formatearValorEconomico = formatearValorEconomico;

  readonly mensajeErrorCarga = computed(() => {
    const errores = this.erroresCarga();
    if (!errores.length) {
      return null;
    }
    const lista =
      errores.length === 1
        ? errores[0]
        : `${errores.slice(0, -1).join(', ')} y ${errores[errores.length - 1]}`;
    return `No pudimos cargar ${lista}. Revise su conexión y reintente.`;
  });

  readonly snapshot = computed(() =>
    construirResumenOperativo({
      periodoYm: this.periodoActivo.periodoYm(),
      nominas: this.nominas(),
      empleados: this.empleados(),
      licenciasPendientes: this.licenciasPendientes(),
      novedades: this.novedades(),
      parametros: this.parametros(),
      parametrosAnterior: this.parametrosAnterior(),
    }),
  );

  /** G1 · Qué falta para cerrar el mes activo. */
  readonly checklist = computed(() => {
    const empleados = this.empleados();
    const novedades = this.novedades();
    const licencias = this.licenciasPendientes();
    const parametrosPeriodo = this.parametrosPeriodo();
    const economicos = this.snapshot().economicos;
    return construirChecklistMes({
      periodoYm: this.periodoActivo.periodoYm(),
      etiquetaMes: this.periodoActivo.etiqueta().toLowerCase(),
      nominas: this.nominas(),
      parametros: parametrosPeriodo
        ? {
            periodo: parametrosPeriodo,
            faltantes: economicos
              .filter((item) => item.id !== 'dolar' && !item.disponible)
              .map((item) => item.label),
          }
        : null,
      empleados: empleados
        ? {
            activos: contarEmpleadosActivos(empleados),
            aptos: contarEmpleadosAptos(empleados),
            incompletas: contarFichasIncompletas(empleados),
          }
        : null,
      licenciasPendientes: licencias
        ? contarLicenciasDelPeriodo(licencias, this.periodoActivo.periodoYm())
        : null,
      movimientosRevision: novedades ? contarMovimientosRevision(novedades) : null,
      declaraciones: this.declaraciones(),
    });
  });

  readonly recorrido = computed(() => construirRecorridoMes(this.checklist()));
  readonly pendientes = computed(() => [
    ...pendientesMesesAnteriores(this.nominas() ?? [], this.periodoActivo.periodoYm()),
    ...construirPendientesHoy(this.checklist(), this.snapshot().atencion),
  ]);
  readonly barras = computed(() =>
    construirBarrasCosto(this.snapshot().evolucion, this.nominas() ?? []),
  );
  /** Costo del período activo. */
  readonly detalle = computed(() =>
    construirDetalleCostoMes(this.nominas() ?? [], this.periodoActivo.periodoYm()),
  );
  /** Costo del mes elegido en el gráfico. */
  readonly detalleMes = computed(() => {
    const elegido = this.mesElegido();
    return elegido ? construirDetalleCostoMes(this.nominas() ?? [], elegido) : this.detalle();
  });

  readonly kpisPersonas = computed(() =>
    this.snapshot()
      .kpis.filter((kpi) => kpi.id === 'empleados-activos' || kpi.id === 'aptos-nomina')
      .map((kpi) => {
        const url = this.router.parseUrl(kpi.ruta);
        return { ...kpi, ruta: kpi.ruta.split('?')[0], queryParams: url.queryParams };
      }),
  );

  readonly textoSinPendientes = computed(() =>
    this.checklist().pasos.some((paso) => paso.estado === 'sin-datos')
      ? 'No se pudieron consultar todos los pasos del mes.'
      : 'No quedan pendientes.',
  );

  private readonly aviso = computed((): ShellAviso | null | undefined => {
    if (this.loading()) {
      return undefined;
    }
    const siguiente = this.checklist().siguiente;
    if (!siguiente) {
      return null;
    }
    return {
      contexto: this.periodoActivo.etiqueta(),
      titulo: siguiente.titulo,
      detalle: siguiente.detalle,
      cantidad: this.pendientes().length || undefined,
      accion: {
        label: siguiente.accion,
        ejecutar: () =>
          void this.router.navigate([siguiente.ruta], { queryParams: siguiente.queryParams }),
      },
      pasos: this.recorrido().map(({ label, estado }) => ({ label, estado })),
    };
  });

  constructor() {
    bindShellPageContext(this.destroyRef, () => this.computeShellContext());

    effect(() => {
      const periodo = this.periodoActivo.periodoYm();
      if (!this.pantallaInicializada) {
        return;
      }
      untracked(() => {
        this.mesElegido.set(null);
        void this.cargar();
      });
    });
  }

  ngOnInit(): void {
    void this.cargar().finally(() => {
      this.pantallaInicializada = true;
    });
  }

  private computeShellContext(): ShellPageContext {
    return {
      breadcrumbs: [
        { label: 'Inicio' },
        { label: 'Resumen' },
      ],
      pageTitle: this.periodoActivo.etiqueta(),
      mes: mesDeTrabajo(this.periodoActivo),
      aviso: this.aviso(),
      pageSubtitle: 'Estado del período y tareas pendientes del mes.',
    };
  }

  async cargar(): Promise<void> {
    this.loading.set(true);
    this.erroresCarga.set([]);
    const periodo = this.periodoActivo.periodoYm();
    const periodoPrev = periodoAnteriorYm(periodo);

    // Sin «Ver», la base devuelve vacío (SEC-12): se muestra «sin datos», no un cero.
    await this.permisos.asegurarPermisosPerfil();
    const ver = this.permisos.permisosModulos();
    const siVe = <T>(puede: boolean, pedir: () => Promise<T>): Promise<T | null> =>
      puede ? pedir() : Promise.resolve(null);

    const [nominasR, empleadosR, licenciasR, novedadesR, parametrosR, parametrosPrevR] =
      await Promise.allSettled([
        siVe(ver.nominas.ver, () => this.nominaService.listarResumenes()),
        siVe(ver.empleados.ver, () => this.empleadosService.listarConCompletitud(periodo)),
        siVe(ver.licencias.ver, () =>
          this.licenciasService.listar({ estado: 'pendiente_revision' }),
        ),
        siVe(ver.movimientos.ver, () => this.novedadesService.listarNovedadesPeriodo(periodo)),
        this.parametrosService.obtenerUltimoHastaPeriodo(periodo),
        this.parametrosService.obtenerUltimoHastaPeriodo(periodoPrev),
      ]);

    const errores: string[] = [];
    if (nominasR.status === 'rejected') {
      errores.push('nóminas');
    }
    if (empleadosR.status === 'rejected') {
      errores.push('empleados');
    }
    if (licenciasR.status === 'rejected') {
      errores.push('licencias médicas');
    }
    if (novedadesR.status === 'rejected') {
      errores.push('novedades del período');
    }
    if (parametrosR.status === 'rejected') {
      errores.push('parámetros económicos');
    }
    this.erroresCarga.set(errores);

    this.nominas.set(nominasR.status === 'fulfilled' ? nominasR.value : null);
    this.empleados.set(empleadosR.status === 'fulfilled' ? empleadosR.value : null);
    this.licenciasPendientes.set(licenciasR.status === 'fulfilled' ? licenciasR.value : null);
    this.novedades.set(novedadesR.status === 'fulfilled' ? novedadesR.value : null);
    this.parametros.set(
      parametrosR.status === 'fulfilled' ? mapearParametrosEconomicos(parametrosR.value) : null,
    );
    this.parametrosPeriodo.set(
      parametrosR.status === 'fulfilled' ? (parametrosR.value?.periodo ?? '').slice(0, 7) : null,
    );
    this.declaraciones.set(
      nominasR.status === 'fulfilled' && nominasR.value && ver.liquidaciones.ver
        ? await this.consultarDeclaraciones(periodo, nominasR.value)
        : null,
    );

    let previos: ResumenParametrosEconomicos | null =
      parametrosPrevR.status === 'fulfilled'
        ? mapearParametrosEconomicos(parametrosPrevR.value)
        : null;
    const actualRaw = parametrosR.status === 'fulfilled' ? parametrosR.value : null;
    const prevRaw = parametrosPrevR.status === 'fulfilled' ? parametrosPrevR.value : null;
    if (actualRaw && prevRaw && actualRaw.periodo === prevRaw.periodo) {
      try {
        const earlier = await this.parametrosService.obtenerUltimoHastaPeriodo(
          periodoAnteriorYm(periodoPrev),
        );
        previos =
          earlier && earlier.periodo !== actualRaw.periodo
            ? mapearParametrosEconomicos(earlier)
            : null;
      } catch {
        previos = null;
      }
    }
    this.parametrosAnterior.set(previos);
    this.ultimaActualizacion.set(formatearMarcaTiempo(new Date()));
    this.loading.set(false);
  }

  /**
   * LRE y Previred solo se consultan cuando la nómina del mes ya tiene
   * liquidaciones; antes el paso está bloqueado y no hace falta ir a la base.
   */
  private async consultarDeclaraciones(
    periodo: string,
    nominas: NominaPeriodoResumen[],
  ): Promise<{ lre: boolean; previred: boolean } | null> {
    const nomina = nominaPrincipalDelMes(nominas, periodo);
    if (!nomina || (nomina.estado !== 'liquidada' && nomina.estado !== 'cerrada')) {
      return null;
    }
    try {
      const liquidacion = await this.liquidacionesService.obtenerLiquidacionPeriodo(periodo);
      if (!liquidacion) {
        return { lre: false, previred: false };
      }
      const [lre, previred] = await Promise.all([
        this.lreService.obtenerExportaciones(liquidacion.idLiquidacionPeriodo),
        this.previredService.obtenerExportaciones(liquidacion.idLiquidacionPeriodo),
      ]);
      // Sin la tabla de historial no se puede saber si se descargó: sin datos.
      if (!lre.tablaDesplegada || !previred.tablaDesplegada) {
        return null;
      }
      return { lre: lre.registro != null, previred: previred.registro != null };
    } catch {
      return null;
    }
  }
}

function mapearParametrosEconomicos(
  parametro: ParametroGeneral | null,
): ResumenParametrosEconomicos | null {
  if (!parametro) {
    return null;
  }
  return {
    uf: parametro.uf,
    utm: parametro.utm,
    uta: parametro.uta,
    sueldoMinimo: parametro.sueldoMinimo,
    dolarObservado: null,
  };
}

function formatearMarcaTiempo(fecha: Date): string {
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(fecha);
}
