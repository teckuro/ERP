import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  type OnInit,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { EmpresaActivaService } from '../../../../core/services/empresa-activa.service';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { formatRut } from '../../../empleados/mappers/empleado-listado.mapper';
import { PanelEmpresaComponent } from '../../components/panel-empresa/panel-empresa.component';
import { TablaEmpresasComponent } from '../../components/tabla-empresas/tabla-empresas.component';
import type {
  ErroresEmpresa,
  FormularioEmpresa,
  PestanaEmpresa,
} from '../../models/empresa-vista.model';
import type {
  EmpresaDetalle,
  EmpresaListadoFila,
  OrganismoMutualCatalogo,
} from '../../models/empresa.model';
import {
  avisoEmpresas,
  presentarEmpresas,
  textoFaltantes,
} from '../../presenters/empresas-vista.presenter';
import {
  datosDesdeFormulario,
  formularioDesdeEmpresa,
  pestanaConError,
  pestanaPendiente,
  validarFicha,
} from '../../rules/empresa-ficha.rules';
import { faltantesEmpresa } from '../../rules/empresa-form.rules';
import { EmpresasService } from '../../services/empresas.service';

/**
 * Empresas: listado y ficha en un panel.
 *
 * Se crean con un script (guias/crear-empresa.md); aquí se revisan y completan. La que está
 * abierta va en `?empresa=<id>`, para poder compartirla.
 */
@Component({
  selector: 'app-listado-empresas-container',
  imports: [
    AvisoBreveComponent,
    MessageBoxComponent,
    PanelEmpresaComponent,
    TablaEmpresasComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'avisarAntesDeCerrarPestana($event)' },
  templateUrl: './listado-empresas-container.html',
  styleUrl: './listado-empresas-container.css',
})
export class ListadoEmpresasContainer implements OnInit {
  private readonly servicio = inject(EmpresasService);
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly filas = signal<readonly EmpresaListadoFila[]>([]);
  private readonly trabajadores = signal<ReadonlyMap<number, number>>(new Map());
  readonly mutuales = signal<readonly OrganismoMutualCatalogo[]>([]);
  readonly cargando = signal(true);
  readonly errorListado = signal('');
  readonly ayudaAgregar = signal(false);
  readonly avisoBreve = signal('');

  readonly idAbierta = signal<number | null>(null);
  readonly detalle = signal<EmpresaDetalle | null>(null);
  /** `null`: la ficha se está consultando. */
  readonly formulario = signal<FormularioEmpresa | null>(null);
  readonly errores = signal<ErroresEmpresa>({});
  readonly pestana = signal<PestanaEmpresa>('datos');
  readonly guardando = signal(false);
  readonly errorCarga = signal('');
  readonly errorGuardado = signal('');
  /** Qué hacer si acepta perder los cambios. */
  readonly confirmacion = signal<{ continuar: () => void; cancelar?: () => void } | null>(null);
  private editarAlAbrir = false;

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().empresas.editar);
  readonly empresas = computed(() => presentarEmpresas(this.filas(), this.trabajadores()));
  readonly hayCambios = computed(() => {
    const detalle = this.detalle();
    const formulario = this.formulario();
    return (
      !!detalle &&
      !!formulario &&
      JSON.stringify(formulario) !== JSON.stringify(formularioDesdeEmpresa(detalle))
    );
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => ({
      breadcrumbs: [{ label: 'Configuración' }, { label: 'Empresas' }],
      aviso: this.avisoShell(),
    }));
    this.ruta.queryParamMap.pipe(takeUntilDestroyed()).subscribe((parametros) => {
      const id = Number(parametros.get('empresa'));
      this.idAbierta.set(Number.isInteger(id) && id > 0 ? id : null);
      void this.cargarFicha();
    });
  }

  ngOnInit(): void {
    void this.cargar();
    void this.cargarMutuales();
  }

  avisarAntesDeCerrarPestana(evento: BeforeUnloadEvent): void {
    if (this.hayCambios()) evento.preventDefault();
  }

  /** Lo consulta la ruta antes de ir a otra pantalla (F-13). */
  puedeSalir(): boolean | Promise<boolean> {
    if (!this.hayCambios()) return true;
    return new Promise((resolver) =>
      this.confirmacion.set({ continuar: () => resolver(true), cancelar: () => resolver(false) }),
    );
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorListado.set('');
    try {
      const filas = await this.servicio.listar();
      this.trabajadores.set(
        await this.servicio.contarTrabajadores(filas.map(({ idEmpresa }) => idEmpresa)),
      );
      this.filas.set(filas);
    } catch (error: unknown) {
      this.errorListado.set(mensajeErrorParaUsuario(error, 'cargar las empresas'));
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarMutuales(): Promise<void> {
    // Sin catálogo se puede editar el resto; al guardar la mutual se informa el error.
    this.mutuales.set(await this.servicio.listarOrganismosMutual().catch(() => []));
  }

  abrir(id: number, editar = false): void {
    this.editarAlAbrir = editar;
    this.avisoBreve.set('');
    this.navegar(id);
  }

  readonly cerrar = (): void => this.navegar(null);

  private navegar(empresa: number | null): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { empresa },
      queryParamsHandling: 'merge',
    });
  }

  async cargarFicha(): Promise<void> {
    const id = this.idAbierta();
    const editar = this.editarAlAbrir;
    this.editarAlAbrir = false;
    this.detalle.set(null);
    this.pestana.set('datos');
    this.errorCarga.set('');
    this.dejarDeEditar();
    if (id === null) return;
    try {
      const detalle = await this.servicio.obtenerPorId(id);
      if (this.idAbierta() !== id) return;
      if (!detalle) {
        this.errorCarga.set('No se encontró la empresa o no tiene acceso a ella.');
        return;
      }
      this.detalle.set(detalle);
      if (editar) {
        this.pestana.set(pestanaPendiente(faltantesEmpresa(detalle)) ?? 'datos');
        this.editar();
      }
    } catch (error: unknown) {
      if (this.idAbierta() === id) {
        this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar la empresa'));
      }
    }
  }

  editar(): void {
    const detalle = this.detalle();
    if (!detalle || !this.puedeEditar()) return;
    this.avisoBreve.set('');
    this.formulario.set(formularioDesdeEmpresa(detalle));
  }

  cambiar(cambio: Partial<FormularioEmpresa>): void {
    this.formulario.update((actual) => actual && { ...actual, ...cambio });
    const pendientes = { ...this.errores() };
    for (const campo of Object.keys(cambio) as (keyof FormularioEmpresa)[]) {
      delete pendientes[campo];
    }
    this.errores.set(pendientes);
  }

  async guardar(): Promise<void> {
    const detalle = this.detalle();
    const formulario = this.formulario();
    if (!detalle || !formulario || this.guardando()) return;
    const rut = formatRut(detalle.rut, detalle.dv);
    const errores = validarFicha(formulario, rut, this.pestana());
    this.errores.set(errores);
    this.errorGuardado.set('');
    const conError = pestanaConError(errores, this.pestana());
    if (conError) {
      this.pestana.set(conError);
      return;
    }

    this.guardando.set(true);
    this.avisoBreve.set('');
    try {
      const guardada = this.hayCambios()
        ? await this.servicio.guardar(
            detalle.idEmpresa,
            datosDesdeFormulario(formulario),
            rut,
            formulario.rutRepresentante,
          )
        : detalle;
      this.detalle.set(guardada);
      this.alGuardar(guardada);
    } catch (error: unknown) {
      this.errorGuardado.set(mensajeErrorParaUsuario(error, 'guardar la empresa'));
      return;
    } finally {
      this.guardando.set(false);
    }
    void this.cargar();
    // El nombre de la empresa se muestra en el menú.
    if (this.empresaActiva.empresaActivaId() === detalle.idEmpresa) {
      void this.empresaActiva.cargar();
    }
  }

  /** Si todavía falta algo, lleva a la pestaña donde se completa. */
  private alGuardar(guardada: EmpresaDetalle): void {
    const faltan = faltantesEmpresa(guardada);
    const siguiente = pestanaPendiente(faltan);
    if (siguiente) {
      this.pestana.set(siguiente);
      this.formulario.set(formularioDesdeEmpresa(guardada));
      this.avisoBreve.set(`Guardado. ${textoFaltantes(faltan)}`);
    } else {
      this.dejarDeEditar();
      this.avisoBreve.set('Datos de la empresa al día');
    }
  }

  readonly dejarDeEditar = (): void => {
    this.formulario.set(null);
    this.errores.set({});
    this.errorGuardado.set('');
  };

  conCambiosResueltos(accion: () => void): void {
    if (this.guardando()) return;
    if (this.hayCambios()) this.confirmacion.set({ continuar: accion });
    else accion();
  }

  descartar(): void {
    const pendiente = this.confirmacion();
    this.confirmacion.set(null);
    this.dejarDeEditar();
    pendiente?.continuar();
  }

  seguirEditando(): void {
    const pendiente = this.confirmacion();
    this.confirmacion.set(null);
    pendiente?.cancelar?.();
  }

  private avisoShell(): ShellAviso | undefined {
    if (this.cargando() || this.errorListado() || !this.empresas().length) return undefined;
    const primera = this.empresas().find((empresa) => empresa.faltan.length > 0);
    return {
      ...avisoEmpresas(this.empresas()),
      accion: primera
        ? {
            label: this.puedeEditar() ? 'Completar datos' : 'Ver qué falta',
            ejecutar: () => this.abrir(primera.idEmpresa, this.puedeEditar()),
          }
        : undefined,
    };
  }
}
