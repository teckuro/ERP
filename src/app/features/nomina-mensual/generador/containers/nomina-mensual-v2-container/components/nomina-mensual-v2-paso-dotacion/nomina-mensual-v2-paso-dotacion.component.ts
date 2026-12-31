import { mensajeErrorAccion } from '../../../../../../../core/errors/erp-supabase-user-message';
/**
 * Paso Dotación — F07 paginación servidor.
 *
 * - `NominaPeriodoService.filtrarDotacion` + `obtenerResumenDotacion` (RPC).
 * - `app-data-grid` en modo `serverSide` (50 filas/página).
 * - Conteos agregados sin cargar todas las filas.
 */

import { LucideAngularModule } from 'lucide-angular';
import { Eye, IdCard } from 'lucide-angular/src/icons';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  DataGridCellDirective,
  DataGridComponent,
  AccionesFilaComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type DataGridBulkActionEvent,
  type DataGridBulkActionOption,
  type DataGridServerQuery,
} from '../../../../../../../shared/components/ui/data-grid';
import { AvisoBreveComponent } from '../../../../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { PanelLateralComponent } from '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { enlaceCompletarFicha } from '../../../../../../empleados/rules/enlace-completar-ficha.rules';
import type {
  DetalleTrabajadorNomina,
  DotacionResumenNomina,
  FilaTrabajadorNominaResumen,
  FiltroRapidoDotacion,
} from '../../../../../models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import {
  COLUMNAS_DOTACION,
  FILTROS_DOTACION,
  PERSISTENCIA_GRILLA_DOTACION,
  etiquetaEstadoDotacion,
  etiquetaObservaciones,
  detalleTrabajadorVista,
  filtroDePestana,
  pestanasDotacion,
  tonoEstadoDotacion,
  type PestanaDotacion,
  filtroDotacionDesdeGrid,
  statsDesdeResumenDotacion,
} from '../../../../presenters/nomina-dotacion-grid.presenter';
import { puedeAvanzarDotacionResumen } from '../../../../rules/nomina-dotacion.rules';
import type {
  PasoNominaPort,
  ResultadoAvancePaso,
} from '../../facade/nomina-mensual-v2-navegacion';
import { NominaMensualV2ModalIncluirTrabajadoresComponent } from '../nomina-mensual-v2-modal-incluir-trabajadores/nomina-mensual-v2-modal-incluir-trabajadores.component';
import { ErpPermisosRemuneracionesService } from '../../../../../../../core/auth/erp-permisos-remuneraciones.service';

interface VistaDotacion {
  filas: FilaTrabajadorNominaResumen[];
  total: number;
}

const RESUMEN_VACIO: DotacionResumenNomina = {
  total: 0,
  listos: 0,
  conAdvertencias: 0,
  conCriticos: 0,
  bloqueados: 0,
};

import { rutConPuntos } from '../../../../../../../shared/dominio/rut';
import { IconoAccionComponent } from '../../../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

@Component({
  selector: 'app-nomina-mensual-v2-paso-dotacion',
  standalone: true,
  imports: [
    IconoAccionComponent,
    AccionesFilaComponent,
    AvisoBreveComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
    NominaMensualV2ModalIncluirTrabajadoresComponent,
    PanelLateralComponent,
    RouterLink,
  ],
  templateUrl: './nomina-mensual-v2-paso-dotacion.component.html',
  styleUrls: [
    '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../../paso-grilla.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoDotacionComponent implements PasoNominaPort {
  readonly rutConPuntos = rutConPuntos;
  readonly iconoVer = Eye;
  readonly iconoFicha = IdCard;

  private readonly servicio = inject(NominaPeriodoService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  readonly puedeEditarNominas = computed(
    () => this.permisos.permisosModulos()['nominas']?.editar ?? false,
  );

  readonly nominaPeriodoId = input<string | null>(null);
  readonly trabajadorDetalleInicial = input<string | null>(null);
  readonly preparacionExterna = input(false);
  readonly detalleInicialConsumido = output<void>();
  /** Cambió quiénes están en la nómina: el cálculo pierde vigencia. */
  readonly nominaCabeceraCambiada = output<void>();

  readonly loading = signal(false);
  /** Falló la carga de la lista: se resuelve recargando. */
  readonly errorCarga = signal<string | null>(null);
  /** Falló una acción (incluir, excluir, confirmar): recargar no la resuelve. */
  readonly errorMensaje = signal<string | null>(null);
  readonly vista = signal<VistaDotacion>({ filas: [], total: 0 });
  readonly resumen = signal<DotacionResumenNomina>(RESUMEN_VACIO);
  /** Lo elegido en los filtros de la grilla, sin la pestaña. */
  readonly filtro = signal<FiltroRapidoDotacion>({});
  readonly pestana = signal<PestanaDotacion>('todos');
  readonly pestanas = computed(() => pestanasDotacion(this.resumen()));
  private readonly filtroVigente = computed(() => filtroDePestana(this.pestana(), this.filtro()));
  readonly pagina = signal(1);
  readonly pageSize = signal(50);
  readonly trabajadorSeleccionado = signal<string | null>(null);
  readonly detalleTrabajador = signal<DetalleTrabajadorNomina | null>(null);
  readonly detalleTrabajadorIdentidad = signal<{ nombre: string; rut: string } | null>(null);
  readonly detalleLoading = signal(false);
  readonly confirmando = signal(false);
  readonly aplicandoMasiva = signal(false);
  readonly pickerAbierto = signal(false);
  readonly aplicandoInclusion = signal(false);
  readonly mensaje = signal('');

  readonly columnas = COLUMNAS_DOTACION;
  readonly persistenceKey = PERSISTENCIA_GRILLA_DOTACION;
  readonly accionesMasivas: DataGridBulkActionOption[] = [
    {
      id: 'excluir-nomina',
      label: 'Excluir de la nómina',
      tone: 'warning',
      confirmLabel: 'Excluir seleccionados',
      confirmTitle: 'Excluir trabajadores',
      confirmMessage:
        'No se les calculará la remuneración de este mes. Puede volver a agregarlos después.',
    },
  ];

  readonly stats = computed(() => statsDesdeResumenDotacion(this.resumen()));
  readonly filtros = computed(() => FILTROS_DOTACION([]));
  readonly evaluacionAvance = computed(() => puedeAvanzarDotacionResumen(this.resumen()));
  readonly puedeAvanzar = computed(() => this.evaluacionAvance().puede);
  readonly motivoBloqueo = computed(() => this.evaluacionAvance().motivo ?? null);

  /** Con la dotación vacía ya lo explica el estado vacío de la grilla. */
  readonly avisoBloqueo = computed(() => (this.stats().total > 0 ? this.motivoBloqueo() : null));

  readonly vistaDetalle = computed(() => {
    const detalle = this.detalleTrabajador();
    return detalle ? detalleTrabajadorVista(detalle) : null;
  });
  readonly enlaceFicha = computed(() => {
    const idPersona = Number(this.trabajadorSeleccionado());
    const nominaId = this.nominaPeriodoId();
    return nominaId && Number.isInteger(idPersona) && idPersona > 0
      ? enlaceCompletarFicha(idPersona, { tipo: 'nomina', nominaId })
      : null;
  });

  readonly etiquetaObservaciones = etiquetaObservaciones;
  readonly tonoEstado = tonoEstadoDotacion;
  readonly etiquetaEstado = etiquetaEstadoDotacion;

  /** Descarta respuestas de cargas anteriores que llegan tarde. */
  private secuenciaCarga = 0;

  constructor() {
    effect(() => {
      const id = this.nominaPeriodoId();
      if (id) {
        this.pagina.set(1);
        this.filtro.set({});
        this.pestana.set('todos');
        this.errorMensaje.set(null);
        untracked(() => void this.cargar(true));
      } else {
        this.vista.set({ filas: [], total: 0 });
        this.resumen.set(RESUMEN_VACIO);
      }
    });
    effect(() => {
      const trabajadorId = this.trabajadorDetalleInicial();
      const id = this.nominaPeriodoId();
      if (!trabajadorId || !id || this.loading()) return;
      void this.abrirDetalle(trabajadorId).then(() => this.detalleInicialConsumido.emit());
    });
  }

  async cargar(refrescarResumen = false): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id) {
      this.vista.set({ filas: [], total: 0 });
      this.resumen.set(RESUMEN_VACIO);
      return;
    }
    const secuencia = ++this.secuenciaCarga;
    this.loading.set(true);
    this.errorCarga.set(null);
    try {
      const paginacion = {
        page: this.pagina(),
        pageSize: this.pageSize(),
        total: 0,
      };
      const [filasResult, resumenResult] = await Promise.all([
        this.servicio.filtrarDotacion(id, this.filtroVigente(), paginacion),
        refrescarResumen
          ? this.servicio.obtenerResumenDotacion(id)
          : Promise.resolve(this.resumen()),
      ]);
      if (refrescarResumen) {
        this.resumen.set(resumenResult);
      }
      if (secuencia !== this.secuenciaCarga) return;
      this.vista.set(filasResult);
    } catch (error) {
      this.errorCarga.set(mensajeErrorAccion(error, 'cargar la dotación'));
      if (refrescarResumen) {
        this.resumen.set(RESUMEN_VACIO);
      }
      if (secuencia !== this.secuenciaCarga) return;
      this.vista.set({ filas: [], total: 0 });
    } finally {
      if (secuencia === this.secuenciaCarga) this.loading.set(false);
    }
  }

  elegirPestana(pestana: PestanaDotacion): void {
    this.pestana.set(pestana);
    this.pagina.set(1);
    void this.cargar();
  }

  async manejarConsultaServidor(consulta: DataGridServerQuery): Promise<void> {
    this.pagina.set(consulta.page);
    this.pageSize.set(consulta.pageSize);
    this.filtro.set(filtroDotacionDesdeGrid(consulta.filterValues));
    await this.cargar(false);
  }

  trackFila = (_index: number, fila: FilaTrabajadorNominaResumen) => fila.trabajadorId;

  async manejarAccionMasiva(
    evento: DataGridBulkActionEvent<FilaTrabajadorNominaResumen>,
  ): Promise<void> {
    if (evento.action !== 'excluir-nomina') return;
    const id = this.nominaPeriodoId();
    if (!id) return;
    if (evento.scope !== 'all-filtered' && evento.rows.length === 0) return;
    this.aplicandoMasiva.set(true);
    this.errorMensaje.set(null);
    try {
      // F07b: con alcance "universo filtrado" los ids se resuelven en servidor
      // con los filtros vigentes, no solo con las filas de la página visible.
      const ids =
        evento.scope === 'all-filtered'
          ? await this.servicio.listarIdsDotacion(id, this.filtroVigente())
          : evento.rows.map((fila) => fila.trabajadorId);
      if (ids.length === 0) return;
      const preview = await this.servicio.previsualizarAccionMasiva(id, ids, {
        tipo: 'excluir-nomina',
      });
      if (!preview.puedeAplicar) {
        const mensajes = preview.mensajes.join('. ');
        this.errorMensaje.set(
          mensajes
            ? `La exclusión quedó bloqueada: ${mensajes}`
            : 'La exclusión está bloqueada por incidencias críticas.',
        );
        return;
      }
      await this.servicio.aplicarAccionMasiva(id, ids, preview.accion);
      this.mensaje.set(
        ids.length === 1
          ? '1 persona quedó fuera de la nómina'
          : `${ids.length} personas quedaron fuera de la nómina`,
      );
      await this.cargar(true);
      this.nominaCabeceraCambiada.emit();
    } catch (error) {
      this.errorMensaje.set(mensajeErrorAccion(error, 'aplicar la acción a los trabajadores seleccionados'));
    } finally {
      this.aplicandoMasiva.set(false);
    }
  }

  abrirPicker(): void {
    if (!this.nominaPeriodoId()) return;
    this.pickerAbierto.set(true);
  }

  cerrarPicker(): void {
    if (this.aplicandoInclusion()) return;
    this.pickerAbierto.set(false);
  }

  async incluirTrabajadores(trabajadorIds: string[]): Promise<void> {
    const id = this.nominaPeriodoId();
    if (!id || trabajadorIds.length === 0) {
      this.cerrarPicker();
      return;
    }
    this.aplicandoInclusion.set(true);
    this.errorMensaje.set(null);
    try {
      await this.servicio.agregarTrabajadoresANomina(id, trabajadorIds);
      this.pickerAbierto.set(false);
      this.mensaje.set(
        trabajadorIds.length === 1
          ? '1 persona agregada a la nómina'
          : `${trabajadorIds.length} personas agregadas a la nómina`,
      );
      await this.cargar(true);
      this.nominaCabeceraCambiada.emit();
    } catch (error) {
      this.errorMensaje.set(mensajeErrorAccion(error, 'incluir los trabajadores'));
    } finally {
      this.aplicandoInclusion.set(false);
    }
  }

  async abrirDetalle(trabajadorId: string): Promise<void> {
    this.trabajadorSeleccionado.set(trabajadorId);
    this.detalleTrabajador.set(null);
    const fila = this.vista().filas.find((f) => f.trabajadorId === trabajadorId);
    this.detalleTrabajadorIdentidad.set(
      fila ? { nombre: fila.nombre, rut: fila.rut } : null,
    );

    const id = this.nominaPeriodoId();
    if (!id) return;
    this.detalleLoading.set(true);
    try {
      const detalle = await this.servicio.obtenerDetalleTrabajador(id, trabajadorId);
      // Con el panel abierto se puede elegir a otro trabajador antes de la respuesta.
      if (this.trabajadorSeleccionado() !== trabajadorId) return;
      this.detalleTrabajador.set(detalle);
    } catch {
      this.detalleTrabajador.set(null);
    } finally {
      this.detalleLoading.set(false);
    }
  }

  cerrarDetalle(): void {
    this.trabajadorSeleccionado.set(null);
    this.detalleTrabajador.set(null);
    this.detalleTrabajadorIdentidad.set(null);
  }

  puedeContinuar(): ResultadoAvancePaso {
    if (this.loading()) {
      return { ok: false, razon: 'Cargando la dotación.' };
    }
    if (this.confirmando()) {
      return { ok: false, razon: 'Confirmación en curso.' };
    }
    if (!this.puedeAvanzar()) {
      return {
        ok: false,
        razon: this.motivoBloqueo() ?? 'Hay incidencias por resolver en la dotación.',
      };
    }
    if (!this.nominaPeriodoId()) {
      return { ok: false, razon: 'No hay una nómina activa.' };
    }
    return { ok: true };
  }

  async avanzar(): Promise<ResultadoAvancePaso> {
    const diagnostico = this.puedeContinuar();
    if (!diagnostico.ok) return diagnostico;
    const id = this.nominaPeriodoId();
    if (!id) {
      return { ok: false, razon: 'No hay una nómina activa.' };
    }
    this.confirmando.set(true);
    this.errorMensaje.set(null);
    try {
      await this.servicio.confirmarDotacion(id);
      return { ok: true };
    } catch (error) {
      const mensaje = mensajeErrorAccion(error, 'confirmar la dotación');
      this.errorMensaje.set(mensaje);
      return { ok: false, razon: mensaje };
    } finally {
      this.confirmando.set(false);
    }
  }
}
