import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterOutlet } from '@angular/router';

import { TablaEmpleadosComponent } from '../../components/tabla-empleados/tabla-empleados';
import type { FichaEmpleadoContainer } from '../ficha-empleado-container/ficha-empleado-container';
import type { EmpleadoListado, EstadoMasivoEmpleado } from '../../models/empleado-listado.model';
import { EmpleadosService } from '../../services/empleados.service';
import {
  DataGridBulkActionEvent,
  DataGridBulkActionResult,
} from '../../../../shared/components/ui/data-grid';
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
  empleadoEnVista,
  etiquetaEstadoEmpleado,
  vistasConCantidad,
  type VistaListadoEmpleados,
} from '../../utils/tabla-empleados-listado.presenter';

const SIN_OMITIDOS: OmitidosCambioEstado = {
  conAltaPendiente: [],
  fichasIncompletas: [],
  sinDatosTermino: [],
  enNominasSinCerrar: [],
};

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
  templateUrl: './listado-empleados-container.html',
  styleUrl: './listado-empleados-container.css',
})
export class ListadoEmpleadosContainer implements OnInit {
  private readonly empleadosService = inject(EmpleadosService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);

  readonly puedeEditarEmpleados = computed(() => this.permisos.permisosModulos().empleados.editar);

  readonly empleados = signal<EmpleadoListado[]>([]);
  /** Pestaña activa (E5). Con un filtro de situación desde el Resumen se muestran todos. */
  readonly vista = signal<VistaListadoEmpleados>('activos');
  /** Sin carga terminada las cantidades serían cero, y no es lo mismo que no haber nadie. */
  readonly vistas = computed(() =>
    this.cargando() ? VISTAS_LISTADO_EMPLEADOS : vistasConCantidad(this.empleados()),
  );
  readonly empleadosVisibles = computed(() =>
    this.empleados().filter((empleado) => empleadoEnVista(empleado, this.vista())),
  );
  readonly cargando = signal(true);
  readonly mensajeError = signal<string | null>(null);
  readonly cargandoAccionMasiva = signal(false);
  readonly resultadoAccionMasiva = signal<DataGridBulkActionResult<EmpleadoListado> | null>(null);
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
  /** Resultado del listado, filtrado y ordenado: por ahí avanza la ficha. */
  readonly filasVisibles = signal<readonly EmpleadoListado[]>([]);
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
      return { id, vecinos: desdeListado ? vecinosDe(this.filasVisibles(), id) : null };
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

  async ngOnInit(): Promise<void> {
    this.filtroSituacionFicha.set(this.leerFiltroSituacion());
    if (this.filtroSituacionFicha() !== null) {
      this.vista.set('todos');
    }
    await this.cargarEmpleados();
  }

  async cargarEmpleados(): Promise<void> {
    this.cargando.set(true);
    this.mensajeError.set(null);

    try {
      this.empleados.set(
        await this.empleadosService.listarConCompletitud(this.periodoActivo.periodoYm()),
      );
    } catch (err) {
      this.mensajeError.set(mensajeErrorSupabaseParaUsuario(err, 'cargar el listado de empleados'));
    } finally {
      this.cargando.set(false);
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
      void this.cargarEmpleados();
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
    const total = event.rows.length;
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
    const { aCambiar, sinCambio, conAltaPendiente } = separarParaCambioEstado(event.rows, destino);
    this.cargandoAccionMasiva.set(true);

    try {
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
        this.aplicarEstadoLocal(aptas, destino);
        this.aplicarEstadoLocal(sinNomina, destino, { participaEnNomina: false });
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
        this.aplicarEstadoLocal(actualizados, destino);
      }

      this.etiquetaEstadoOmitidos.set(etiqueta);
      this.omitidos.set(omitidos);

      const listos = actualizados.length + sinCambio.length;
      this.resultadoAccionMasiva.set({
        action: event.action,
        rows: event.rows,
        status: estadoResultadoCambioEstado(listos, total),
        processed: listos,
        total,
        message: mensajeResultadoCambioEstado(etiqueta, actualizados.length, sinCambio.length, total),
      });
    } catch (err) {
      this.resultadoAccionMasiva.set({
        action: event.action,
        rows: event.rows,
        status: 'error',
        processed: 0,
        total,
        message: mensajeErrorSupabaseParaUsuario(err, 'actualizar el estado de los empleados'),
      });
    } finally {
      this.cargandoAccionMasiva.set(false);
    }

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

  /** Refleja en la grilla lo que se escribió, igual que lo deja el repositorio. */
  private aplicarEstadoLocal(
    ids: readonly number[],
    destino: EstadoMasivoEmpleado,
    { participaEnNomina = true }: { participaEnNomina?: boolean } = {},
  ): void {
    if (ids.length === 0) {
      return;
    }
    const actualizados = new Set(ids);
    this.empleados.update((empleados) =>
      empleados.map((empleado) => {
        if (!actualizados.has(empleado.id)) {
          return empleado;
        }
        if (destino !== 'activo') {
          return { ...empleado, estado: destino, estadoFicha: 'INCOMPLETO', aptoParaRemuneraciones: false };
        }
        return participaEnNomina
          ? { ...empleado, estado: destino, estadoFicha: 'VALIDO', aptoParaRemuneraciones: true }
          : { ...empleado, estado: destino, aptoParaRemuneraciones: false };
      }),
    );
  }
}
