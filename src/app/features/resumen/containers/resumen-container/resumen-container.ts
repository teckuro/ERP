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
import {
  CalendarPlus,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  FileText,
  HeartPulse,
  Landmark,
  Settings,
  Users,
} from 'lucide-angular/src/icons';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso, ShellPageContext } from '../../../../layout/shell-page-context.service';
import { formatearClp } from '../../../../shared/dominio/moneda';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import { LicenciasMedicasService } from '../../../licencias-medicas/services/licencias-medicas.service';
import type { LicenciaMedica } from '../../../licencias-medicas/models/licencia-medica.model';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import type { NominaPeriodoResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import { NovedadesMensualesService } from '../../../nomina-mensual/novedades/services/novedades-mensuales.service';
import type { NovedadMensual } from '../../../nomina-mensual/novedades/models/novedad-mensual.model';
import { ParametrosGeneralesService } from '../../../parametros-generales/services/parametros-generales.service';
import type { ParametroGeneral } from '../../../parametros-generales/models/parametro-general.model';
import { AvanceMesService } from '../../../proceso-mes/services/avance-mes.service';
import { WorkspaceLoadingComponent } from '../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import {
  construirResumenOperativo,
  formatearValorEconomico,
  formatearValorKpi,
  periodoAnteriorYm,
  type ResumenParametrosEconomicos,
} from '../../rules/resumen-operativo.rules';
import {
  construirBarrasCosto,
  construirDetalleCostoMes,
} from '../../rules/resumen-costo-mes.rules';
import {
  construirPendientesHoy,
  pendientesMesesAnteriores,
  pendienteVencidos,
} from '../../rules/resumen-pendientes.rules';

import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { marcasDeRegla, plazosMensuales } from '../../../vencimientos/rules/plazos-regla.rules';
import { PlazosService, type PlazosLeidos } from '../../../vencimientos/services/plazos.service';
import { LineaPlazosComponent } from '../../components/linea-plazos/linea-plazos.component';
import { construirPrincipal } from '../../rules/resumen-principal.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** El ícono con que el menú muestra cada módulo. */
const ICONOS = {
  Parámetros: Settings,
  Movimientos: CalendarPlus,
  Nóminas: ClipboardList,
  Liquidaciones: FileCheck2,
  Pagos: Landmark,
  Declaraciones: FileText,
  Empleados: Users,
  'Licencias médicas': HeartPulse,
} as const;

@Component({
  selector: 'app-resumen-container',
  standalone: true,
  imports: [
    IconoAccionComponent,
    LineaPlazosComponent,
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
  readonly iconos: Readonly<Record<string, typeof ChevronRight>> = ICONOS;
  private readonly router = inject(Router);
  readonly periodoActivo = inject(PeriodoActivoService);
  private readonly nominaService = inject(NominaPeriodoService);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly licenciasService = inject(LicenciasMedicasService);
  private readonly avanceMes = inject(AvanceMesService);
  private readonly novedadesService = inject(NovedadesMensualesService);
  private readonly parametrosService = inject(ParametrosGeneralesService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly plazosService = inject(PlazosService);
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
  readonly ultimaActualizacion = signal('');
  /** Plazos de la empresa; cargan aparte y no frenan el resto. */
  readonly leidos = signal<PlazosLeidos | null>(null);
  readonly errorPlazos = signal(false);
  private solicitudPlazos = 0;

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
  readonly avance = this.avanceMes.avance;
  readonly hoy = computed(() => this.leidos()?.hoy ?? hoyEnSantiago(new Date()));
  readonly plazos = computed(() => {
    const leidos = this.leidos();
    return leidos && plazosMensuales(leidos.vencimientos, leidos.hoy, leidos.conNomina);
  });
  readonly marcas = computed(() => {
    const leidos = this.leidos();
    return leidos ? marcasDeRegla(leidos.vencimientos, leidos.hoy, leidos.conNomina) : null;
  });
  readonly principal = computed(() =>
    construirPrincipal(
      this.plazos()?.[0] ?? null,
      this.avance(),
      this.periodoActivo.periodoYm(),
      this.nominas() ?? [],
    ),
  );
  /** Todo lo pendiente, sin lo que ya se dice arriba. */
  readonly pendientes = computed(() => {
    const avance = this.avance();
    const yaDicho = this.leidos() || this.errorPlazos() ? this.principal()?.etapa : null;
    return [
      ...pendienteVencidos(this.leidos()?.vencimientos ?? []),
      ...pendientesMesesAnteriores(this.nominas() ?? [], this.periodoActivo.periodoYm()),
      ...(avance ? construirPendientesHoy(avance, this.snapshot().atencion) : []),
    ].filter(({ id }) => id !== yaDicho);
  });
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
    this.avance()?.etapas.every((etapa) => etapa.estado !== 'sin-datos') !== true
      ? 'No se pudieron consultar todas las etapas del mes.'
      : 'No quedan pendientes.',
  );

  private readonly aviso = computed((): ShellAviso | null | undefined => {
    if (this.loading()) {
      return undefined;
    }
    const siguiente = this.avance()?.siguiente;
    if (!siguiente) {
      return null;
    }
    return {
      contexto: this.periodoActivo.etiqueta(),
      titulo: siguiente.titulo,
      detalle: siguiente.detalle,
      cantidad: this.pendientes().length || undefined,
      // En celular la pantalla parte por lo primero que vence.
      sinFranja: true,
      accion: {
        label: siguiente.accion,
        ejecutar: () =>
          void this.router.navigate([siguiente.ruta], { queryParams: siguiente.queryParams }),
      },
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
      breadcrumbs: [{ label: 'Inicio' }, { label: 'Resumen' }],
      pageTitle: this.periodoActivo.etiqueta(),
      mes: mesDeTrabajo(this.periodoActivo),
      aviso: this.aviso(),
      pageSubtitle: 'Estado del período y tareas pendientes del mes.',
    };
  }

  async cargarPlazos(desdeCero = false): Promise<void> {
    const solicitud = ++this.solicitudPlazos;
    this.errorPlazos.set(false);
    try {
      const leidos = await this.plazosService.leer(desdeCero);
      if (solicitud === this.solicitudPlazos) this.leidos.set(leidos);
    } catch {
      if (solicitud !== this.solicitudPlazos) return;
      this.leidos.set(null);
      this.errorPlazos.set(true);
    }
  }

  /** `desdeCero` vuelve a consultar también el avance del mes, aunque sea reciente. */
  async cargar(desdeCero = false): Promise<void> {
    void this.cargarPlazos(desdeCero);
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
        this.avanceMes.asegurar(desdeCero ? 0 : undefined),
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
