/**
 * Empresas: grilla y ficha en panel lateral.
 *
 * Las empresas se crean con un script (guias/crear-empresa.md); aquí se revisan
 * y editan. La empresa abierta va en `?empresa=<id>` para poder compartirla
 * (`/empresas/<id>` redirige ahí).
 */

import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorSupabaseParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { EmpresaActivaService } from '../../../../core/services/empresa-activa.service';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellPageContext } from '../../../../layout/shell-page-context.service';
import {
  DataGridCellDirective,
  DataGridComponent,
} from '../../../../shared/components/ui/data-grid';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { formatRut } from '../../../empleados/mappers/empleado-listado.mapper';
import {
  EmpresaPanelComponent,
  TAB_POR_CAMPO,
  type EmpresaPanelTab,
} from '../../components/empresa-panel/empresa-panel.component';
import { mapDetalleToListadoFila } from '../../mappers/empresa.mapper';
import type {
  EmpresaDetalle,
  EmpresaFormPayload,
  EmpresaFormValidation,
  EmpresaListadoFila,
  OrganismoMutualCatalogo,
} from '../../models/empresa.model';
import {
  crearEmpresaFormVacio,
  mapDetalleToFormPayload,
  pendientesEmpresa,
  validarEmpresaForm,
} from '../../rules/empresa-form.rules';
import { EmpresasService } from '../../services/empresas.service';
import {
  EMPRESA_GRID_COLUMNS,
  EMPRESA_GRID_FILTERS,
  EMPRESA_GRID_PERSISTENCE_KEY,
} from '../../utils/empresa-grid.config';

type EstadoGuardado = { model: EmpresaFormPayload; rutRepresentante: string };

@Component({
  selector: 'app-listado-empresas-container',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    DataGridComponent,
    DataGridCellDirective,
    MessageBoxComponent,
    EmpresaPanelComponent,
  ],
  templateUrl: './listado-empresas-container.html',
  styleUrl: './listado-empresas-container.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListadoEmpresasContainer implements OnInit {
  private readonly empresasService = inject(EmpresasService);
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly filas = signal<EmpresaListadoFila[]>([]);
  readonly cargando = signal(false);
  readonly mensajeError = signal<string | null>(null);
  readonly organismos = signal<OrganismoMutualCatalogo[]>([]);

  readonly columns = EMPRESA_GRID_COLUMNS;
  readonly filters = EMPRESA_GRID_FILTERS;
  readonly persistenceKey = EMPRESA_GRID_PERSISTENCE_KEY;

  // ---- Ficha abierta en el panel ----
  readonly idSeleccionada = signal<number | null>(null);
  readonly model = signal<EmpresaFormPayload>(crearEmpresaFormVacio());
  readonly rutCompleto = signal('');
  readonly rutRepresentante = signal('');
  readonly tab = signal<EmpresaPanelTab>('identificacion');
  readonly cargandoDetalle = signal(false);
  readonly guardando = signal(false);
  readonly errorCarga = signal<string | null>(null);
  readonly errorGuardado = signal<string | null>(null);
  readonly mensajeExito = signal<string | null>(null);
  private readonly guardado = signal<EstadoGuardado | null>(null);
  /** Los errores por campo se muestran recién al intentar guardar (F-1) y se recalculan al escribir (F-2). */
  private readonly intentoGuardar = signal(false);
  /** Acción pendiente mientras se pregunta si descartar cambios. */
  readonly confirmacion = signal<{ continuar: () => void; cancelar?: () => void } | null>(null);

  readonly soloConsulta = computed(() => !(this.permisos.permisosModulos()['empresas']?.editar ?? false));

  readonly validacion = computed<EmpresaFormValidation | null>(() =>
    this.intentoGuardar()
      ? validarEmpresaForm(this.model(), this.rutCompleto(), this.rutRepresentante())
      : null,
  );

  readonly pendientes = computed(() => (this.guardado() ? pendientesEmpresa(this.model()) : []));

  readonly hayCambios = computed(() => {
    const guardado = this.guardado();
    if (!guardado) return false;
    return (
      JSON.stringify(guardado.model) !== JSON.stringify(this.model()) ||
      guardado.rutRepresentante !== this.rutRepresentante()
    );
  });

  constructor() {
    bindShellPageContext(this.destroyRef, () => this.computeShellContext());
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = Number(params.get('empresa'));
      void this.abrirEmpresa(Number.isInteger(id) && id > 0 ? id : null);
    });
  }

  ngOnInit(): void {
    void this.cargar();
    void this.cargarOrganismos();
  }

  private computeShellContext(): ShellPageContext {
    return {
      breadcrumbs: [{ label: 'Empresas' }],
      pageTitle: 'Empresas',
      pageSubtitle:
        'Datos de cada empresa que usan las remuneraciones y las declaraciones. La comuna es obligatoria para el Libro de remuneraciones.',
    };
  }

  @HostListener('window:beforeunload', ['$event'])
  avisarAntesDeCerrarPestana(event: BeforeUnloadEvent): void {
    if (this.hayCambios()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  /** Guard de salida del módulo (F-13). */
  puedeSalir(): boolean | Promise<boolean> {
    if (!this.hayCambios()) return true;
    return new Promise((resolve) =>
      this.confirmacion.set({ continuar: () => resolve(true), cancelar: () => resolve(false) }),
    );
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.mensajeError.set(null);
    try {
      this.filas.set(await this.empresasService.listar());
    } catch (error) {
      this.mensajeError.set(mensajeErrorSupabaseParaUsuario(error, 'cargar el listado de empresas'));
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarOrganismos(): Promise<void> {
    try {
      this.organismos.set(await this.empresasService.listarOrganismosMutual());
    } catch {
      // Sin catálogo, el selector queda vacío; el error de la ficha ya lo informa si falla la base.
      this.organismos.set([]);
    }
  }

  // ---- Selección ----

  seleccionar(row: EmpresaListadoFila): void {
    if (row.idEmpresa === this.idSeleccionada()) return;
    this.conCambiosResueltos(() => this.navegarA(row.idEmpresa));
  }

  cerrarPanel(): void {
    this.conCambiosResueltos(() => this.navegarA(null));
  }

  private navegarA(idEmpresa: number | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { empresa: idEmpresa },
      queryParamsHandling: 'merge',
    });
  }

  private conCambiosResueltos(accion: () => void): void {
    if (!this.hayCambios()) {
      accion();
      return;
    }
    this.confirmacion.set({ continuar: accion });
  }

  descartarYContinuar(): void {
    const pendiente = this.confirmacion();
    this.confirmacion.set(null);
    this.descartarCambios();
    pendiente?.continuar();
  }

  seguirEditando(): void {
    const pendiente = this.confirmacion();
    this.confirmacion.set(null);
    pendiente?.cancelar?.();
  }

  private async abrirEmpresa(idEmpresa: number | null): Promise<void> {
    if (idEmpresa === this.idSeleccionada() && this.guardado()) return;
    this.idSeleccionada.set(idEmpresa);
    this.guardado.set(null);
    this.intentoGuardar.set(false);
    this.errorCarga.set(null);
    this.errorGuardado.set(null);
    this.mensajeExito.set(null);
    this.tab.set('identificacion');
    if (idEmpresa == null) return;

    this.cargandoDetalle.set(true);
    try {
      const detalle = await this.empresasService.obtenerPorId(idEmpresa);
      if (this.idSeleccionada() !== idEmpresa) return;
      if (!detalle) {
        this.errorCarga.set('No se encontró la empresa o no tiene acceso a ella.');
        return;
      }
      this.aplicarDetalle(detalle);
    } catch (error) {
      if (this.idSeleccionada() !== idEmpresa) return;
      this.errorCarga.set(mensajeErrorSupabaseParaUsuario(error, 'cargar la ficha de empresa'));
    } finally {
      if (this.idSeleccionada() === idEmpresa) this.cargandoDetalle.set(false);
    }
  }

  reintentarDetalle(): void {
    const id = this.idSeleccionada();
    this.idSeleccionada.set(null);
    void this.abrirEmpresa(id);
  }

  private aplicarDetalle(detalle: EmpresaDetalle): void {
    const model = mapDetalleToFormPayload(detalle);
    const rep = detalle.representanteLegalRut?.trim()
      ? detalle.representanteLegalDv
        ? formatRut(detalle.representanteLegalRut, detalle.representanteLegalDv)
        : detalle.representanteLegalRut
      : '';
    this.model.set(model);
    this.rutCompleto.set(formatRut(detalle.rut, detalle.dv));
    this.rutRepresentante.set(rep);
    this.guardado.set({ model: structuredClone(model), rutRepresentante: rep });
  }

  // ---- Edición ----

  onModelChange(value: EmpresaFormPayload): void {
    this.model.set(value);
    this.mensajeExito.set(null);
    this.errorGuardado.set(null);
  }

  onRutRepresentanteChange(value: string): void {
    this.rutRepresentante.set(value);
    this.mensajeExito.set(null);
    this.errorGuardado.set(null);
  }

  descartarCambios(): void {
    const guardado = this.guardado();
    if (!guardado) return;
    this.model.set(structuredClone(guardado.model));
    this.rutRepresentante.set(guardado.rutRepresentante);
    this.intentoGuardar.set(false);
    this.errorGuardado.set(null);
  }

  async guardar(): Promise<void> {
    const idEmpresa = this.idSeleccionada();
    if (idEmpresa == null || this.guardando() || this.cargandoDetalle()) return;
    this.intentoGuardar.set(true);
    this.errorGuardado.set(null);
    this.mensajeExito.set(null);

    const validacion = this.validacion();
    if (validacion && !validacion.valido) {
      const campo = Object.keys(validacion.erroresCampo)[0] as keyof typeof TAB_POR_CAMPO | undefined;
      const tab = campo ? TAB_POR_CAMPO[campo] : undefined;
      if (tab) this.tab.set(tab);
      return;
    }
    if (!this.hayCambios()) {
      this.mensajeExito.set('No hay cambios que guardar.');
      return;
    }

    this.guardando.set(true);
    try {
      const detalle = await this.empresasService.guardar(
        idEmpresa,
        this.model(),
        this.rutCompleto(),
        this.rutRepresentante(),
      );
      this.aplicarDetalle(detalle);
      this.intentoGuardar.set(false);
      const organismo = this.organismos().find((o) => o.idOrganismoMutual === detalle.idOrganismoMutual);
      const fila = mapDetalleToListadoFila(detalle, organismo?.nombre ?? null);
      this.filas.update((filas) => filas.map((f) => (f.idEmpresa === fila.idEmpresa ? fila : f)));
      this.mensajeExito.set('Cambios guardados.');
      if (this.empresaActiva.empresaActivaId() === idEmpresa) {
        // El nombre de la empresa se muestra en el encabezado de la app.
        void this.empresaActiva.cargar();
      }
    } catch (error) {
      this.errorGuardado.set(mensajeErrorSupabaseParaUsuario(error, 'guardar la empresa'));
    } finally {
      this.guardando.set(false);
    }
  }

  // ---- Grilla ----

  tituloPendientes(row: EmpresaListadoFila): string {
    return row.pendientes.length ? row.pendientes.join(' ') : 'Datos completos para declarar.';
  }

  trackEmpresa(_index: number, row: EmpresaListadoFila): number {
    return row.idEmpresa;
  }
}
