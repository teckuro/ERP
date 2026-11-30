import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { TablaEmpleadosComponent } from '../../components/tabla-empleados/tabla-empleados';
import { EmpleadoListado } from '../../models/empleado-listado.model';
import { EmpleadosService } from '../../services/empleados.service';
import {
  DataGridBulkActionEvent,
  DataGridBulkActionResult,
} from '../../../../shared/components/ui/data-grid';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mensajeErrorSupabaseParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import {
  bloqueosDesactivacion,
  detalleBloqueo,
  mensajeBloqueoDesactivacion,
  mensajeBloqueoMasivo,
  type BloqueoDesactivacion,
} from '../../rules/empleado-desactivacion.rules';

@Component({
  selector: 'app-listado-empleados',
  imports: [CommonModule, TablaEmpleadosComponent, MessageBoxComponent],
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
  readonly cargando = signal(true);
  readonly mensajeError = signal<string | null>(null);
  readonly cargandoAccionMasiva = signal(false);
  readonly resultadoAccionMasiva = signal<DataGridBulkActionResult<EmpleadoListado> | null>(null);
  readonly navegandoCreacion = signal(false);
  readonly filtroSituacionFicha = signal<'incompletas' | 'aptas' | null>(null);
  /** Empleado que espera confirmación para desactivarse desde el menú de su fila. */
  readonly empleadoPorDesactivar = signal<EmpleadoListado | null>(null);
  /** Motivo por el que no se puede desactivar (nóminas no cerradas o error al revisarlas). */
  readonly motivoBloqueoDesactivar = signal<string | null>(null);
  /** Seleccionados que la acción masiva no desactivó, con los períodos que lo impiden. */
  readonly bloqueosDesactivar = signal<BloqueoDesactivacion[]>([]);
  readonly mensajeBloqueosDesactivar = computed(() => mensajeBloqueoMasivo(this.bloqueosDesactivar().length));
  readonly seccionesBloqueosDesactivar = computed(() => [
    { title: 'Nóminas sin cerrar', items: this.bloqueosDesactivar().map(detalleBloqueo) },
  ]);
  /** Evita dos revisiones en paralelo si se hace doble clic en «Desactivar». */
  readonly revisandoDesactivar = signal(false);

  async ngOnInit(): Promise<void> {
    this.filtroSituacionFicha.set(this.leerFiltroSituacion());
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

  async manejarAccionMasiva(event: DataGridBulkActionEvent<EmpleadoListado>): Promise<void> {
    const estadoSiguiente = this.normalizarEstadoMasivo(event.value);
    this.cargandoAccionMasiva.set(true);
    this.resultadoAccionMasiva.set(null);
    this.bloqueosDesactivar.set([]);

    try {
      const bloqueos =
        estadoSiguiente === 'inactivo' ? await this.revisarBloqueos(event.rows) : [];
      const idsBloqueados = new Set(bloqueos.map((bloqueo) => bloqueo.id));
      const idsPermitidos = event.rows
        .map((empleado) => empleado.id)
        .filter((id) => !idsBloqueados.has(id));
      this.bloqueosDesactivar.set(bloqueos);

      const idsActualizados =
        idsPermitidos.length > 0
          ? await this.empleadosService.actualizarEstadoPersonas(idsPermitidos, estadoSiguiente)
          : [];
      const idsActualizadosSet = new Set(idsActualizados);
      const procesados = idsActualizados.length;

      this.empleados.update((empleados) =>
        empleados.map((empleado) =>
          idsActualizadosSet.has(empleado.id)
            ? {
                ...empleado,
                estado: estadoSiguiente,
                aptoParaRemuneraciones: false,
              }
            : empleado,
        ),
      );

      this.resultadoAccionMasiva.set({
        action: event.action,
        rows: event.rows,
        status:
          procesados === event.rows.length
            ? 'success'
            : idsPermitidos.length === 0
              ? 'error'
              : 'partial',
        processed: procesados,
        total: event.rows.length,
        message: this.mensajeResultadoAccionMasiva(
          event.label ?? 'estado seleccionado',
          procesados,
          event.rows.length,
        ),
      });
    } catch (err) {
      this.resultadoAccionMasiva.set({
        action: event.action,
        rows: event.rows,
        status: 'error',
        processed: 0,
        total: event.rows.length,
        message: mensajeErrorSupabaseParaUsuario(err, 'actualizar el estado de los empleados'),
      });
    } finally {
      this.cargandoAccionMasiva.set(false);
    }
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

  private normalizarEstadoMasivo(value: string | undefined): EmpleadoListado['estado'] {
    switch (value) {
      case 'en_proceso':
      case 'activo':
      case 'suspendido':
      case 'inactivo':
      case 'desvinculado':
      case 'bloqueado':
        return value;
      default:
        return 'en_proceso';
    }
  }

  private mensajeResultadoAccionMasiva(label: string, procesados: number, total: number): string {
    const textoEstado = procesados === total ? `${procesados}` : `${procesados} de ${total}`;
    return `${textoEstado} empleados actualizados a ${label}.`;
  }
}
