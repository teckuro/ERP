import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterOutlet } from '@angular/router';

import { TablaEmpleadosComponent } from '../../components/tabla-empleados/tabla-empleados';
import type { FichaEmpleadoContainer } from '../ficha-empleado-container/ficha-empleado-container';
import type { VentanaFlujoContainer } from '../ventana-flujo-container/ventana-flujo-container';
import type { EmpleadoListado } from '../../models/empleado-listado.model';
import {
  PAGINA_VACIA,
  type ConsultaEmpleados,
  type PaginaEmpleados,
  type VistaListadoEmpleados,
} from '../../models/empleado-listado-pagina.model';
import { EmpleadosService } from '../../services/empleados.service';
import {
  DataGridBulkActionEvent,
  DataGridBulkActionResult,
  DataGridServerQuery,
} from '../../../../shared/components/ui/data-grid';
import { LecturaEnTurno } from '../../../../core/services/lectura-en-turno';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mensajeErrorSupabaseParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { WorkspaceLoadingComponent } from '../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import {
  bloqueosDesactivacion,
  mensajeBloqueoDesactivacion,
  type BloqueoDesactivacion,
} from '../../rules/empleado-desactivacion.rules';
import {
  cantidadOmitidos,
  estadoMasivoDesdeValor,
  estadoResultadoCambioEstado,
  mensajeOmitidos,
  mensajeResultadoCambioEstado,
  seccionesOmitidos,
  separarParaCambioEstado,
  type OmitidosCambioEstado,
} from '../../rules/empleado-cambio-estado-masivo.rules';
import { vecinosDe, type VecinosFicha } from '../../rules/vecinos-ficha.rules';
import {
  VISTAS_LISTADO_EMPLEADOS,
  crearFiltrosGridTablaEmpleados,
  etiquetaEstadoEmpleado,
  rangosSugeridos,
  vistasConCantidad,
} from '../../utils/tabla-empleados-listado.presenter';

const SIN_OMITIDOS: OmitidosCambioEstado = {
  conAltaPendiente: [],
  fichasIncompletas: [],
  sinDatosTermino: [],
  enNominasSinCerrar: [],
};

const ORDEN_INICIAL = { columnId: 'nombre', direction: 'asc' } as const;

interface Recorrido {
  id: number | null;
  vecinos: VecinosFicha | null;
}

@Component({
  selector: 'app-listado-empleados',
  imports: [
    CommonModule,
    TablaEmpleadosComponent,
    MessageBoxComponent,
    RouterOutlet,
    WorkspaceLoadingComponent,
  ],
  providers: [LecturaEnTurno],
  templateUrl: './listado-empleados-container.html',
  styleUrl: './listado-empleados-container.css',
})
export class ListadoEmpleadosContainer implements OnInit {
  private readonly empleadosService = inject(EmpleadosService);
  private readonly lecturas = inject(LecturaEnTurno);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);

  readonly puedeEditarEmpleados = computed(() => this.permisos.permisosModulos().empleados.editar);

  /** La página a la vista. Mientras llega otra, sigue esta. */
  readonly pagina = signal<PaginaEmpleados>(PAGINA_VACIA);
  /** Lo último que pidió la grilla. `null` hasta que avisa con qué filtros y orden abre. */
  private readonly consultaGrilla = signal<DataGridServerQuery | null>(null);
  /** Pestaña activa (E5). Con un filtro de situación desde el Resumen se muestran todos. */
  readonly vista = signal<VistaListadoEmpleados>('activos');
  /** Sin carga terminada las cantidades serían cero, y no es lo mismo que no haber nadie. */
  readonly vistas = computed(() =>
    this.cargando() ? VISTAS_LISTADO_EMPLEADOS : vistasConCantidad(this.pagina().vistas),
  );
  /** Primera carga o «Refrescar»: no hay nada útil que mostrar todavía. */
  readonly cargando = signal(true);
  /** Se pide otra página, orden o filtro: la lista actual sigue a la vista. */
  readonly actualizando = signal(false);
  readonly mensajeError = signal<string | null>(null);
  readonly cargandoAccionMasiva = signal(false);
  readonly resultadoAccionMasiva = signal<DataGridBulkActionResult<EmpleadoListado> | null>(null);
  readonly descargando = signal(false);
  readonly errorDescarga = signal<string | null>(null);
  readonly navegandoCreacion = signal(false);
  readonly filtroSituacionFicha = signal<'incompletas' | 'aptas' | null>(null);
  /** Empleado inactivo que espera confirmación para reactivarse (REQ-052). */
  readonly empleadoPorReactivar = signal<EmpleadoListado | null>(null);
  /** Empleado que espera confirmación para desactivarse desde el menú de su fila. */
  readonly empleadoPorDesactivar = signal<EmpleadoListado | null>(null);
  /** Motivo por el que no se puede desactivar (nóminas no cerradas o error al revisarlas). */
  readonly motivoBloqueoDesactivar = signal<string | null>(null);
  /** Seleccionados que el cambio de estado no alcanzó, agrupados por motivo. */
  readonly omitidos = signal<OmitidosCambioEstado>(SIN_OMITIDOS);
  /** Estado que se intentó aplicar, para el título del detalle de omitidos. */
  readonly etiquetaEstadoOmitidos = signal('');
  readonly hayOmitidos = computed(() => cantidadOmitidos(this.omitidos()) > 0);
  readonly mensajeOmitidos = computed(() =>
    mensajeOmitidos(this.omitidos(), this.etiquetaEstadoOmitidos()),
  );
  readonly seccionesOmitidos = computed(() => seccionesOmitidos(this.omitidos()));
  /** Personas del resultado, de todas las páginas y en su orden: por ahí avanza la ficha. */
  private readonly resultado = computed(() => this.pagina().ids.map((id) => ({ id })));
  private readonly rangos = rangosSugeridos(crearFiltrosGridTablaEmpleados());
  /** Solo vale la respuesta del último pedido: una anterior puede llegar después. */
  private pedido = 0;
  private cargaPendiente: Promise<void> | null = null;
  private readonly ficha = signal<FichaEmpleadoContainer | null>(null);
  /** Con un enlace directo no hay un listado que recorrer: la ficha se abre antes que él. */
  private readonly abiertaDesdeListado = signal(false);
  readonly idAbierto = computed(() => this.ficha()?.empleadoId() ?? null);
  /**
   * Quien sale del resultado con la ficha abierta (se desactivó, se completó lo que faltaba)
   * conserva a sus vecinos, para seguir con la persona siguiente.
   */
  private readonly recorrido = linkedSignal<Recorrido, Recorrido>({
    source: () => {
      const id = this.idAbierto();
      const desdeListado = this.abiertaDesdeListado();
      return { id, vecinos: desdeListado ? vecinosDe(this.resultado(), id) : null };
    },
    computation: (actual, previo) =>
      actual.vecinos === null && previo?.value.id === actual.id
        ? previo.value
        : actual,
  });
  private readonly vecinos = computed(() => this.recorrido().vecinos);
  /** Evita dos revisiones en paralelo si se hace doble clic en «Desactivar». */
  readonly revisandoDesactivar = signal(false);

  constructor() {
    effect(() => this.ficha()?.vecinos.set(this.vecinos()));
  }

  ngOnInit(): void {
    this.filtroSituacionFicha.set(this.leerFiltroSituacion());
    if (this.filtroSituacionFicha() !== null) {
      this.vista.set('todos');
    }
  }

  /** La grilla avisa sola la primera vez, ya con los filtros y el orden que recordaba. */
  alCambiarConsulta(consulta: DataGridServerQuery): void {
    this.consultaGrilla.set(consulta);
    void this.programarCarga();
  }

  cambiarVista(vista: VistaListadoEmpleados): void {
    this.vista.set(vista);
    void this.programarCarga();
  }

  /** «Refrescar» o «Reintentar». */
  async cargarEmpleados(): Promise<void> {
    this.cargando.set(true);
    await this.leerPagina();
  }

  /** Cambiar de pestaña también vuelve a la primera página: ambos avisos piden una sola vez. */
  private programarCarga(): Promise<void> {
    this.actualizando.set(true);
    this.cargaPendiente ??= Promise.resolve().then(() => {
      this.cargaPendiente = null;
      return this.leerPagina();
    });
    return this.cargaPendiente;
  }

  /** Cambiar rápido de pestaña no acumula consultas: espera la que está en curso y lee la última. */
  private leerPagina(): Promise<void> {
    if (!this.consultaGrilla()) {
      return Promise.resolve();
    }
    const pedido = ++this.pedido;
    return this.lecturas.pedir(() => this.leerPedido(pedido));
  }

  private async leerPedido(pedido: number): Promise<void> {
    const consulta = this.consulta();
    if (!consulta) {
      return;
    }
    this.mensajeError.set(null);

    try {
      let pagina = await this.pedirPagina(consulta);
      const ultima = Math.max(1, Math.ceil(pagina.total / (consulta.porPagina ?? pagina.total)));
      const paginaPerdida = pagina.filas.length === 0 && pagina.total > 0 && consulta.pagina > ultima;
      if (paginaPerdida && pedido === this.pedido) {
        // La página dejó de existir (se desactivó a su última persona): se muestra la que quedó.
        pagina = await this.pedirPagina({ ...consulta, pagina: ultima });
      }
      if (pedido === this.pedido) {
        this.pagina.set(pagina);
      }
    } catch (err) {
      if (pedido === this.pedido) {
        this.mensajeError.set(mensajeErrorSupabaseParaUsuario(err, 'cargar el listado de empleados'));
      }
    } finally {
      if (pedido === this.pedido) {
        this.cargando.set(false);
        this.actualizando.set(false);
      }
    }
  }

  private consulta(): ConsultaEmpleados | null {
    const grilla = this.consultaGrilla();
    return (
      grilla && {
        vista: this.vista(),
        filtros: grilla.filterValues,
        orden: grilla.orden ?? ORDEN_INICIAL,
        pagina: grilla.page,
        porPagina: grilla.pageSize,
        rangos: this.rangos,
      }
    );
  }

  private pedirPagina(consulta: ConsultaEmpleados): Promise<PaginaEmpleados> {
    return this.empleadosService.listarPagina(consulta, this.periodoActivo.periodoYm());
  }

  /** Todas las filas del resultado a la vista, para descargarlas o cambiarles el estado. */
  private async leerResultado(): Promise<EmpleadoListado[]> {
    const consulta = this.consulta();
    if (!consulta) {
      return [];
    }
    // Solo quienes se veían al pedirlo: nadie más entra por haber cambiado mientras tanto.
    const vistos = new Set(this.pagina().ids);
    const { filas } = await this.pedirPagina({ ...consulta, pagina: 1, porPagina: null });
    return filas.filter(({ id }) => vistos.has(id));
  }

  readonly leerTodas = async (): Promise<EmpleadoListado[] | null> => {
    this.descargando.set(true);
    try {
      return await this.leerResultado();
    } catch (err) {
      this.errorDescarga.set(mensajeErrorSupabaseParaUsuario(err, 'descargar el listado'));
      return null;
    } finally {
      this.descargando.set(false);
    }
  };

  /** Sobre el listado se abre la ficha o la ventana de un trámite. */
  alAbrir(abierto: FichaEmpleadoContainer | VentanaFlujoContainer): void {
    if ('empleadoId' in abierto) this.alAbrirFicha(abierto);
  }

  alCerrar(): void {
    if (this.ficha()) {
      this.alCerrarFicha();
    } else {
      // En la ventana se pudo crear a alguien o cambiar su contrato.
      void this.programarCarga();
    }
  }

  /** La ficha se abre como panel; el cambio de estado pasa por las mismas revisiones que la fila. */
  alAbrirFicha(ficha: FichaEmpleadoContainer): void {
    this.abiertaDesdeListado.set(!this.cargando());
    this.ficha.set(ficha);
    ficha.desactivar.subscribe((empleado) => void this.solicitarDesactivar(empleado));
    ficha.reactivar.subscribe((empleado) => this.empleadoPorReactivar.set(empleado));
  }

  alCerrarFicha(): void {
    const recargar = this.ficha()?.huboCambios();
    this.ficha.set(null);
    if (recargar) {
      void this.programarCarga();
    }
  }

  async crearEmpleado(): Promise<void> {
    if (this.navegandoCreacion()) {
      return;
    }
    this.navegandoCreacion.set(true);

    try {
      await this.router.navigate(['/empleados/nuevo'], { queryParams: { modo: 'avanzado' } });
    } finally {
      this.navegandoCreacion.set(false);
    }
  }

  /**
   * Cambia el estado solo de los seleccionados. No toca a quienes ya estaban en ese estado ni
   * a quienes siguen en el alta; para sacar a alguien de la nómina revisa que no esté en una
   * nómina sin cerrar (REQ-021); para activar exige la ficha completa, y para desvincular la
   * fecha de término y la causal del contrato.
   */
  async manejarAccionMasiva(event: DataGridBulkActionEvent<EmpleadoListado>): Promise<void> {
    if (this.cargandoAccionMasiva()) {
      return;
    }
    let filas = event.rows;
    let total = filas.length;
    const idFicha = this.idAbierto();
    const destino = estadoMasivoDesdeValor(event.value);
    this.resultadoAccionMasiva.set(null);
    this.omitidos.set(SIN_OMITIDOS);

    if (destino === null) {
      this.resultadoAccionMasiva.set({
        action: event.action,
        rows: event.rows,
        status: 'error',
        processed: 0,
        total,
        message: 'La acción no corresponde a un estado de empleado. No se modificó ningún registro.',
      });
      return;
    }

    const etiqueta = etiquetaEstadoEmpleado(destino);
    this.cargandoAccionMasiva.set(true);

    try {
      if (event.scope === 'all-filtered') {
        total = this.pagina().total;
        filas = await this.leerResultado();
        total = filas.length;
      }
      const { aCambiar, sinCambio, conAltaPendiente } = separarParaCambioEstado(filas, destino);
      const omitidos: OmitidosCambioEstado = {
        conAltaPendiente: conAltaPendiente.map((empleado) => empleado.nombre),
        fichasIncompletas: [],
        sinDatosTermino: [],
        enNominasSinCerrar: [],
      };
      let actualizados: number[] = [];

      if (destino === 'activo') {
        const { aptas, sinNomina, fichasIncompletas } = await this.empleadosService.activarPersonas(
          aCambiar,
          this.periodoActivo.periodoYm(),
        );
        const incompletas = new Set(fichasIncompletas);
        omitidos.fichasIncompletas = aCambiar
          .filter((empleado) => incompletas.has(empleado.id))
          .map((empleado) => empleado.nombre);
        actualizados = [...aptas, ...sinNomina];
      } else {
        let candidatos = aCambiar;
        if (destino === 'desvinculado') {
          const sinDatos = new Set(await this.empleadosService.sinDatosDeTermino(aCambiar));
          omitidos.sinDatosTermino = aCambiar
            .filter((empleado) => sinDatos.has(empleado.id))
            .map((empleado) => empleado.nombre);
          candidatos = aCambiar.filter((empleado) => !sinDatos.has(empleado.id));
        }
        omitidos.enNominasSinCerrar =
          candidatos.length > 0 ? await this.revisarBloqueos(candidatos) : [];
        const bloqueados = new Set(omitidos.enNominasSinCerrar.map((bloqueo) => bloqueo.id));
        const permitidos = candidatos
          .map((empleado) => empleado.id)
          .filter((id) => !bloqueados.has(id));
        actualizados =
          permitidos.length > 0
            ? await this.empleadosService.actualizarEstadoPersonas(permitidos, destino)
            : [];
      }

      this.etiquetaEstadoOmitidos.set(etiqueta);
      this.omitidos.set(omitidos);

      const listos = actualizados.length + sinCambio.length;
      this.resultadoAccionMasiva.set({
        action: event.action,
        rows: filas,
        status: estadoResultadoCambioEstado(listos, total),
        processed: listos,
        total,
        message: mensajeResultadoCambioEstado(etiqueta, actualizados.length, sinCambio.length, total),
      });
    } catch (err) {
      this.resultadoAccionMasiva.set({
        action: event.action,
        rows: filas,
        status: 'error',
        processed: 0,
        total,
        message: mensajeErrorSupabaseParaUsuario(err, 'actualizar el estado de los empleados'),
      });
    } finally {
      this.cargandoAccionMasiva.set(false);
    }
    // El cambio mueve a las personas de pestaña y cambia las cantidades: se vuelve a leer.
    void this.programarCarga();

    const resultado = this.resultadoAccionMasiva();
    const ficha = this.ficha();
    // Mientras se guardaba pudo pasar a otra persona: el resultado no es de ella.
    if (ficha && resultado && this.idAbierto() === idFicha) {
      await ficha.mostrarResultado(resultado.message ?? '', resultado.status === 'error');
    }
  }

  cerrarOmitidos(): void {
    this.omitidos.set(SIN_OMITIDOS);
  }

  /**
   * Reactivar desde el menú (REQ-052): mismo camino que «Activo» en masa, que recalcula la
   * aptitud con la regla única y no activa fichas incompletas.
   */
  async confirmarReactivar(): Promise<void> {
    const empleado = this.empleadoPorReactivar();
    this.empleadoPorReactivar.set(null);
    if (!empleado) {
      return;
    }
    await this.manejarAccionMasiva({
      action: 'activate',
      value: 'activo',
      label: 'Activo',
      rows: [empleado],
    });
  }

  /** Antes de confirmar, revisa que la persona no esté en una nómina no cerrada (REQ-021). */
  async solicitarDesactivar(empleado: EmpleadoListado): Promise<void> {
    if (this.revisandoDesactivar()) {
      return;
    }
    this.revisandoDesactivar.set(true);

    try {
      const [bloqueo] = await this.revisarBloqueos([empleado]);
      if (bloqueo) {
        this.motivoBloqueoDesactivar.set(
          mensajeBloqueoDesactivacion(bloqueo.nombre, bloqueo.periodos),
        );
        return;
      }
      this.empleadoPorDesactivar.set(empleado);
    } catch (err) {
      this.motivoBloqueoDesactivar.set(
        mensajeErrorSupabaseParaUsuario(err, 'revisar las nóminas del empleado'),
      );
    } finally {
      this.revisandoDesactivar.set(false);
    }
  }

  async confirmarDesactivar(): Promise<void> {
    const empleado = this.empleadoPorDesactivar();
    this.empleadoPorDesactivar.set(null);
    if (!empleado) {
      return;
    }
    // Reutiliza el mismo camino que la acción masiva «Inactivo» (repositorio + resultado en la grilla).
    await this.manejarAccionMasiva({
      action: 'deactivate',
      value: 'inactivo',
      label: 'Inactivo',
      rows: [empleado],
    });
  }

  private async revisarBloqueos(
    empleados: readonly EmpleadoListado[],
  ): Promise<BloqueoDesactivacion[]> {
    const nominas = await this.empleadosService.listarNominasDePersonas(
      empleados.map((empleado) => empleado.id),
    );
    return bloqueosDesactivacion(empleados, nominas);
  }

  private leerFiltroSituacion(): 'incompletas' | 'aptas' | null {
    const valor = this.route.snapshot.queryParamMap.get('filtro');
    return valor === 'incompletas' || valor === 'aptas' ? valor : null;
  }
}
