import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  type OnInit,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Bell, ChevronRight, Plus } from 'lucide-angular/src/icons';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorAccion } from '../../../../core/errors/erp-supabase-user-message';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso, ShellPageContext } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import type { LicenciaMedica } from '../../../licencias-medicas/models/licencia-medica.model';
import { LicenciasMedicasService } from '../../../licencias-medicas/services/licencias-medicas.service';
import type { NominaPeriodoResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import type { NovedadMensual } from '../../../nomina-mensual/novedades/models/novedad-mensual.model';
import { NovedadesMensualesService } from '../../../nomina-mensual/novedades/services/novedades-mensuales.service';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import type { ParametroGeneral } from '../../../parametros-generales/models/parametro-general.model';
import { ParametrosGeneralesService } from '../../../parametros-generales/services/parametros-generales.service';
import type { AvanceMes } from '../../../proceso-mes/models/avance-mes.model';
import { AvanceMesService } from '../../../proceso-mes/services/avance-mes.service';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { PanelNuevoRecordatorioComponent } from '../../../vencimientos/components/panel-nuevo-recordatorio/panel-nuevo-recordatorio.component';
import type { NuevoRecordatorio } from '../../../vencimientos/models/vencimiento.model';
import { plazosMensuales } from '../../../vencimientos/rules/plazos-regla.rules';
import { puedeEditarRecordatorios } from '../../../vencimientos/rules/vencimientos.rules';
import { PlazosService, type PlazosLeidos } from '../../../vencimientos/services/plazos.service';
import { VencimientosService } from '../../../vencimientos/services/vencimientos.service';
import { GraficoCostoComponent } from '../../components/grafico-costo/grafico-costo.component';
import { MapaPlazosComponent } from '../../components/mapa-plazos/mapa-plazos.component';
import { PanelRecordatoriosComponent } from '../../components/panel-recordatorios/panel-recordatorios.component';
import {
  comparacionesCosto,
  construirDetalleCostoMes,
  construirGraficoCosto,
  nombreMes,
  rangoHabitual,
  textoHabitual,
} from '../../rules/resumen-costo-mes.rules';
import {
  comoOrden,
  construirHilos,
  enMinuscula,
  hitosCalendario,
} from '../../rules/resumen-hilos.rules';
import {
  construirResumenOperativo,
  formatearValorEconomico,
  formatearValorKpi,
  periodoAnteriorYm,
  type ResumenParametrosEconomicos,
} from '../../rules/resumen-operativo.rules';
import { construirRecordatorios } from '../../rules/resumen-recordatorios.rules';

interface PanelAbierto {
  tipo: 'lista' | 'nuevo';
  /** Día del calendario desde el que se abrió. */
  dia: string | null;
}

/**
 * Pantalla inicial: qué hay que hacer hoy y si se llega a tiempo. Lo pendiente es siempre lo de hoy;
 * las flechas del mes cambian el costo y los datos del pie.
 */
@Component({
  selector: 'app-resumen-container',
  imports: [
    AvisoBreveComponent,
    AvisoInfoComponent,
    GraficoCostoComponent,
    IconoAccionComponent,
    LucideAngularModule,
    MapaPlazosComponent,
    MessageBoxComponent,
    PanelNuevoRecordatorioComponent,
    PanelRecordatoriosComponent,
    RouterLink,
  ],
  templateUrl: './resumen-container.html',
  styleUrl: './resumen-container.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResumenContainer implements OnInit {
  readonly iconoIr = ChevronRight;
  readonly iconoMas = Plus;
  readonly iconoRecordatorio = Bell;
  readonly formatearClp = formatearClp;
  readonly formatearValorKpi = formatearValorKpi;
  readonly formatearValorEconomico = formatearValorEconomico;
  readonly enMinuscula = enMinuscula;
  readonly nombreMes = nombreMes;
  readonly ayudaHabitual =
    'Lo habitual es el valor central de los 6 meses anteriores, con un margen de 5 % hacia arriba y hacia abajo.';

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
  private readonly vencimientos = inject(VencimientosService);
  private readonly cambios = inject(CambiosMesService);

  readonly cargandoHoy = signal(true);
  readonly cargandoMes = signal(true);
  private readonly erroresHoy = signal<readonly string[]>([]);
  private readonly erroresMes = signal<readonly string[]>([]);
  readonly ultimaActualizacion = signal('');

  /** Lo de hoy: no cambia con las flechas del mes. */
  readonly nominas = signal<NominaPeriodoResumen[] | null>(null);
  private readonly empleadosHoy = signal<EmpleadoListado[] | null>(null);
  private readonly licencias = signal<LicenciaMedica[] | null>(null);
  private readonly novedades = signal<NovedadMensual[] | null>(null);
  private readonly avance = signal<AvanceMes | null>(null);
  readonly leidos = signal<PlazosLeidos | null>(null);
  readonly errorPlazos = signal(false);

  /** Lo del mes de la cabecera. */
  private readonly empleadosMes = signal<EmpleadoListado[] | null>(null);
  private readonly parametros = signal<ResumenParametrosEconomicos | null>(null);
  private readonly parametrosAnterior = signal<ResumenParametrosEconomicos | null>(null);

  private solicitudHoy = 0;
  private solicitudMes = 0;
  private solicitudPlazos = 0;
  /** Cuando la cabecera está en el mes de hoy, las dos lecturas piden los mismos empleados. */
  private pedidoEmpleados: { periodo: string; lista: Promise<EmpleadoListado[]> } | null = null;

  /** Mes que se mira en el gráfico; sin elegir, el de la cabecera. */
  readonly mesElegido = signal<string | null>(null);

  readonly panel = signal<PanelAbierto | null>(null);
  /** Recordatorio que se guarda; 0 si es nuevo. */
  readonly guardando = signal<number | null>(null);
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  /** Lo marcado con el panel abierto sigue a la vista, para poder deshacerlo. */
  private readonly marcados = signal<ReadonlySet<number>>(new Set());

  readonly puedeEditar = computed(() => puedeEditarRecordatorios(this.permisos.permisosModulos()));
  readonly hoy = computed(() => this.leidos()?.hoy ?? hoyEnSantiago(new Date()));

  readonly mensajeErrorCarga = computed(() => {
    const errores = [...new Set([...this.erroresHoy(), ...this.erroresMes()])];
    if (!errores.length) return null;
    const lista =
      errores.length === 1
        ? errores[0]
        : `${errores.slice(0, -1).join(', ')} y ${errores[errores.length - 1]}`;
    return `No pudimos cargar ${lista}. Revise su conexión y reintente.`;
  });

  private readonly atencion = computed(
    () =>
      construirResumenOperativo({
        periodoYm: this.hoy().slice(0, 7),
        nominas: this.nominas(),
        empleados: this.empleadosHoy(),
        licenciasPendientes: this.licencias(),
        novedades: this.novedades(),
      }).atencion,
  );
  private readonly plazos = computed(() => {
    const leidos = this.leidos();
    return leidos && plazosMensuales(leidos.vencimientos, leidos.hoy, leidos.conNomina);
  });
  /** `null` mientras no se sepa qué vence: una lista a medias parecería completa. */
  readonly grupos = computed(() =>
    this.cargandoHoy() || (!this.leidos() && !this.errorPlazos())
      ? null
      : construirHilos({
          hoy: this.hoy(),
          plazos: this.plazos(),
          vencimientos: this.leidos()?.vencimientos ?? [],
          avance: this.avance(),
          atencion: this.atencion(),
          nominas: this.nominas() ?? [],
        }),
  );
  readonly hitos = computed(() =>
    hitosCalendario(
      this.hoy(),
      this.plazos() ?? [],
      this.leidos()?.vencimientos ?? [],
      this.grupos() ?? [],
    ),
  );

  readonly recordatorios = computed(() =>
    construirRecordatorios(this.leidos()?.vencimientos ?? [], this.hoy()),
  );
  readonly filasPanel = computed(() =>
    construirRecordatorios(this.leidos()?.vencimientos ?? [], this.hoy(), this.marcados()),
  );
  readonly diasConAviso = computed(() => new Set(this.recordatorios().map(({ fecha }) => fecha)));

  readonly mesCosto = computed(() => this.mesElegido() ?? this.periodoActivo.periodoYm());
  readonly anioCosto = computed(() => this.mesCosto().slice(0, 4));
  readonly detalle = computed(() =>
    construirDetalleCostoMes(this.nominas() ?? [], this.mesCosto()),
  );
  readonly habitual = computed(() => rangoHabitual(this.nominas() ?? [], this.mesCosto()));
  readonly comparaciones = computed(() =>
    comparacionesCosto(this.nominas() ?? [], this.mesCosto()),
  );
  readonly situacionCosto = computed(() => {
    const { total, estadoTexto } = this.detalle();
    const habitual = textoHabitual(total, this.habitual());
    return habitual ? `${habitual}, ${enMinuscula(estadoTexto)}` : estadoTexto;
  });
  /** Doce meses hasta hoy; con la cabecera más adelante o más atrás, hasta que ese mes se vea. */
  readonly grafico = computed(() => {
    const nominas = this.nominas();
    if (!nominas) return null;
    const hoy = this.hoy().slice(0, 7);
    const mes = this.periodoActivo.periodoYm();
    let primero = hoy;
    for (let i = 0; i < 11; i++) primero = periodoAnteriorYm(primero);
    return construirGraficoCosto(nominas, mes > hoy || mes < primero ? mes : hoy);
  });

  readonly datosMes = computed(() =>
    construirResumenOperativo({
      periodoYm: this.periodoActivo.periodoYm(),
      nominas: null,
      empleados: this.empleadosMes(),
      licenciasPendientes: null,
      novedades: null,
      parametros: this.parametros(),
      parametrosAnterior: this.parametrosAnterior(),
    }),
  );
  readonly kpisPersonas = computed(() => {
    const textos: Readonly<Record<string, string>> = {
      'empleados-activos': 'activos',
      'aptos-nomina': 'aptos',
    };
    return this.datosMes()
      .kpis.filter(({ id }) => id in textos)
      .map(({ id, value, ruta }) => ({
        id,
        value,
        texto: textos[id],
        ruta: ruta.split('?')[0],
        queryParams: this.router.parseUrl(ruta).queryParams,
      }));
  });

  private readonly aviso = computed((): ShellAviso | null | undefined => {
    const grupos = this.grupos();
    if (!grupos) return undefined;
    const porHacer = grupos.flatMap((grupo) =>
      grupo.listas.filter((tarea) => !tarea.falla).map((tarea) => ({ grupo, tarea })),
    );
    const primera = porHacer[0];
    if (!primera) return null;
    const { grupo, tarea } = primera;
    return {
      contexto: `${grupo.titulo}. ${grupo.cuando}`,
      titulo: this.puedeEditar() ? comoOrden(tarea.titulo) : tarea.titulo,
      detalle: tarea.detalle,
      cantidad: porHacer.length,
      // En celular la pantalla parte por lo mismo.
      sinFranja: true,
      accion: {
        label: this.puedeEditar() ? tarea.accion : 'Ver detalle',
        ejecutar: () => void this.router.navigate([tarea.ruta], { queryParams: tarea.queryParams }),
      },
    };
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    effect(() => {
      this.periodoActivo.periodoYm();
      untracked(() => {
        this.mesElegido.set(null);
        void this.cargarMes();
      });
    });
  }

  ngOnInit(): void {
    void this.cargarPlazos();
    void this.cargarHoy();
  }

  actualizar(): void {
    this.pedidoEmpleados = null;
    void this.cargarPlazos(true);
    void this.cargarHoy(true);
    void this.cargarMes();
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
  async cargarHoy(desdeCero = false): Promise<void> {
    const solicitud = ++this.solicitudHoy;
    this.cargandoHoy.set(true);
    this.erroresHoy.set([]);
    const periodo = hoyEnSantiago(new Date()).slice(0, 7);

    // Sin «Ver», la base devuelve vacío (SEC-12): se muestra «sin datos», no un cero.
    await this.permisos.asegurarPermisosPerfil().catch(() => undefined);
    const ver = this.permisos.permisosModulos();
    const errores: string[] = [];
    const leer = async <T>(
      puede: boolean,
      nombre: string,
      pedir: () => Promise<T>,
    ): Promise<T | null> => {
      if (!puede) return null;
      try {
        return await pedir();
      } catch {
        errores.push(nombre);
        return null;
      }
    };
    const [nominas, empleados, licencias, novedades, avance] = await Promise.all([
      leer(ver.nominas.ver, 'nóminas', () => this.nominaService.listarResumenes()),
      leer(ver.empleados.ver, 'empleados', () => this.pedirEmpleados(periodo)),
      leer(ver.licencias.ver, 'licencias médicas', () =>
        this.licenciasService.listar({ estado: 'pendiente_revision' }),
      ),
      leer(ver.movimientos.ver, 'movimientos del mes', () =>
        this.novedadesService.listarNovedadesPeriodo(periodo),
      ),
      leer(true, 'el avance del mes', () =>
        this.avanceMes.delMes(periodo, desdeCero ? 0 : undefined),
      ),
    ]);
    if (solicitud !== this.solicitudHoy) return;
    this.nominas.set(nominas);
    this.empleadosHoy.set(empleados);
    this.licencias.set(licencias);
    this.novedades.set(novedades);
    this.avance.set(avance);
    this.erroresHoy.set(errores);
    this.ultimaActualizacion.set(formatearMarcaTiempo(new Date()));
    this.cargandoHoy.set(false);
  }

  /** Empleados y parámetros del mes de la cabecera. */
  async cargarMes(): Promise<void> {
    const solicitud = ++this.solicitudMes;
    this.cargandoMes.set(true);
    const periodo = this.periodoActivo.periodoYm();
    const errores: string[] = [];
    await this.permisos.asegurarPermisosPerfil().catch(() => undefined);
    const puedeVer = this.permisos.permisosModulos().empleados.ver;
    const [empleados, parametros] = await Promise.all([
      puedeVer
        ? this.pedirEmpleados(periodo).catch(() => {
            errores.push('empleados');
            return null;
          })
        : null,
      this.leerParametros(periodo).catch(() => {
        errores.push('parámetros económicos');
        return { actual: null, anterior: null };
      }),
    ]);
    if (solicitud !== this.solicitudMes) return;
    this.empleadosMes.set(empleados);
    this.parametros.set(mapearParametrosEconomicos(parametros.actual));
    this.parametrosAnterior.set(mapearParametrosEconomicos(parametros.anterior));
    this.erroresMes.set(errores);
    this.cargandoMes.set(false);
  }

  abrirRecordatorios(dia: string | null): void {
    this.marcados.set(new Set());
    this.abrir({ tipo: 'lista', dia });
  }

  nuevoRecordatorio(): void {
    if (this.puedeEditar()) this.abrir({ tipo: 'nuevo', dia: null });
  }

  cerrarPanel(): void {
    if (this.guardando() === null) this.panel.set(null);
  }

  async crear(nuevo: NuevoRecordatorio): Promise<void> {
    const creado = await this.guardar(0, 'crear el recordatorio', () =>
      this.vencimientos.crearRecordatorio(nuevo),
    );
    if (!creado) return;
    this.avisoBreve.set('Recordatorio creado');
    this.abrirRecordatorios(nuevo.fecha);
  }

  async marcar({ id, listo }: { id: number; listo: boolean }): Promise<void> {
    this.marcados.update((ids) => new Set([...ids, id]));
    await this.guardar(id, 'guardar el recordatorio', () =>
      this.vencimientos.marcarRecordatorio(id, listo),
    );
  }

  /** Si falla, el panel queda abierto con lo escrito y el motivo. */
  private async guardar(id: number, accion: string, tarea: () => Promise<void>): Promise<boolean> {
    if (this.guardando() !== null || !this.puedeEditar()) return false;
    this.guardando.set(id);
    this.errorPanel.set('');
    try {
      await tarea();
      this.cambios.avisar();
      await this.cargarPlazos();
      return true;
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorAccion(error, accion));
      return false;
    } finally {
      this.guardando.set(null);
    }
  }

  private abrir(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.panel.set(panel);
  }

  private pedirEmpleados(periodo: string): Promise<EmpleadoListado[]> {
    if (this.pedidoEmpleados?.periodo !== periodo) {
      const lista = this.empleadosService.listarConCompletitud(periodo);
      const pedido = { periodo, lista };
      this.pedidoEmpleados = pedido;
      // Un error no se guarda: al reintentar se pide de nuevo.
      lista.catch(() => {
        if (this.pedidoEmpleados === pedido) this.pedidoEmpleados = null;
      });
    }
    return this.pedidoEmpleados!.lista;
  }

  /** El valor de un mes sin publicar es el último conocido: se compara con el que había antes. */
  private async leerParametros(
    periodo: string,
  ): Promise<Record<'actual' | 'anterior', ParametroGeneral | null>> {
    const previo = periodoAnteriorYm(periodo);
    const [actual, anterior] = await Promise.all([
      this.parametrosService.obtenerUltimoHastaPeriodo(periodo),
      this.parametrosService.obtenerUltimoHastaPeriodo(previo).catch(() => null),
    ]);
    if (!actual || actual.periodo !== anterior?.periodo) return { actual, anterior };
    const antes = await this.parametrosService
      .obtenerUltimoHastaPeriodo(periodoAnteriorYm(previo))
      .catch(() => null);
    return { actual, anterior: antes?.periodo === actual.periodo ? null : antes };
  }

  private contextoShell(): ShellPageContext {
    return {
      breadcrumbs: [{ label: 'Inicio' }, { label: 'Resumen' }],
      pageTitle: this.periodoActivo.etiqueta(),
      mes: mesDeTrabajo(this.periodoActivo),
      aviso: this.aviso(),
      pageSubtitle: 'Punto lleno: se puede hacer hoy. Punto hueco: espera a otra tarea.',
    };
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
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(fecha);
}
