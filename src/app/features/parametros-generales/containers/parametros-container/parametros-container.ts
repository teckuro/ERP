import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { UsoEmpresaStore } from '../../../../core/empresa-uso/uso-empresa.store';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso, ShellPageContext } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import { PanelDatosEmpresaComponent } from '../../components/panel-datos-empresa/panel-datos-empresa.component';
import { TablaParametrosComponent } from '../../components/tabla-parametros/tabla-parametros.component';
import type {
  DatosEmpresaMes,
  ParametrosVista,
  PestanaParametros,
} from '../../models/parametros-vista.model';
import {
  avisoParametros,
  filasParametros,
  tasaBasicaMutual,
  type AccionParametros,
} from '../../presenters/parametros-vista.presenter';
import { datosEmpresaIniciales, datosHeredables } from '../../rules/datos-empresa.rules';
import { evaluarCompletitudParametrosMensual } from '../../rules/parametros-completitud.rules';
import { DatosEmpresaParametrosService } from '../../services/datos-empresa-parametros.service';
import { ParametrosGeneralesService } from '../../services/parametros-generales.service';

/** Parámetros de un mes: los oficiales, para consultar, y los de la empresa, para confirmar. */
@Component({
  selector: 'app-parametros-container',
  imports: [
    AvisoBreveComponent,
    MessageBoxComponent,
    PanelDatosEmpresaComponent,
    TablaParametrosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './parametros-container.html',
  styleUrl: './parametros-container.css',
})
export class ParametrosContainer {
  private readonly datosService = inject(DatosEmpresaParametrosService);
  private readonly parametrosService = inject(ParametrosGeneralesService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly cambiosMes = inject(CambiosMesService);
  private readonly router = inject(Router);
  private readonly uso = inject(UsoEmpresaStore);

  readonly pestana = input<PestanaParametros>('empresa');
  readonly pestanaCambia = output<PestanaParametros>();

  readonly periodo = this.periodoActivo.periodoYm;
  readonly vista = signal<ParametrosVista | null>(null);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly panelAbierto = signal(false);
  readonly errorCarga = signal('');
  readonly errorPanel = signal('');
  readonly errorAccion = signal('');
  readonly avisoBreve = signal('');
  /** Descarta respuestas de un mes que ya no es el que se ve. */
  private carga = 0;

  readonly filas = computed(() => {
    const vista = this.vista();
    return vista ? filasParametros(vista, this.uso.respuestas()) : [];
  });
  readonly datosEmpresa = computed(() => {
    const vista = this.vista();
    return vista?.actual.oficial ? datosEmpresaIniciales(vista) : null;
  });
  private readonly heredables = computed(() => {
    const vista = this.vista();
    return vista && datosHeredables(vista, this.puedeEditarEmpresa());
  });
  readonly tasaBasica = computed(() => {
    const vista = this.vista();
    return vista && tasaBasicaMutual(vista.actual);
  });
  private readonly cerrado = computed(
    () => this.vista()?.periodoRemuneracion?.estado === 'cerrado',
  );
  readonly confirmado = computed(() => !!this.vista()?.actual.config);
  readonly puedeConfirmar = computed(
    () => this.permisos.permisosModulos().parametros.editar && !this.cerrado(),
  );
  readonly puedeEditarEmpresa = computed(() => this.permisos.permisosModulos().empresas.editar);
  private readonly completitud = computed(() => {
    const vista = this.vista();
    return vista
      ? evaluarCompletitudParametrosMensual({
          periodo: vista.actual.periodo,
          periodoRemuneracion: vista.periodoRemuneracion,
          oficial: vista.actual.oficial,
          clienteConfig: vista.actual.config,
          catalogos: vista.actual.catalogos,
        })
      : null;
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    effect(() => {
      this.periodo();
      untracked(() => void this.cargar());
    });
  }

  async cargar(desdeCero = false): Promise<void> {
    const carga = ++this.carga;
    if (desdeCero) this.parametrosService.invalidarCache();
    this.cargando.set(true);
    this.errorCarga.set('');
    this.panelAbierto.set(false);
    this.vista.set(null);
    try {
      const vista = await this.datosService.cargar(this.periodo());
      if (carga === this.carga) this.vista.set(vista);
    } catch (error: unknown) {
      if (carga === this.carga) {
        this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los parámetros'));
      }
    } finally {
      if (carga === this.carga) this.cargando.set(false);
    }
  }

  abrirPanel(): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panelAbierto.set(true);
  }

  /** El panel de preguntas vive en el marco: es el mismo que aparece al entrar. */
  abrirPreguntas(): void {
    this.uso.pedido.set(true);
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panelAbierto.set(false);
  }

  async confirmar(datos: DatosEmpresaMes): Promise<void> {
    this.errorPanel.set('');
    await this.guardar(datos, 'Datos de la empresa confirmados', this.errorPanel);
  }

  /** El mes parte con lo último que confirmó la empresa, sin pasar por el panel. */
  private async heredar(): Promise<void> {
    const heredables = this.heredables();
    if (!heredables) return;
    const exito = `Datos de ${formatearPeriodo(heredables.periodo)} confirmados para este mes`;
    await this.guardar(heredables.datos, exito, this.errorAccion);
  }

  /** Los oficiales cambiaron después de confirmar: se toman los nuevos y se mantiene lo elegido. */
  private async actualizarConOficiales(): Promise<void> {
    const datos = this.datosEmpresa();
    if (datos) await this.guardar(datos, 'Datos oficiales actualizados', this.errorAccion);
  }

  private async guardar(
    datos: DatosEmpresaMes,
    exito: string,
    destinoError: { set: (mensaje: string) => void },
  ): Promise<void> {
    const vista = this.vista();
    if (!vista || this.guardando() || !this.puedeConfirmar()) return;
    const carga = this.carga;
    this.guardando.set(true);
    try {
      await this.datosService.confirmar(vista, datos, this.puedeEditarEmpresa());
      // Cambió de mes mientras guardaba: ese mes ya se cargó aparte.
      if (carga !== this.carga) return;
      const nueva = await this.datosService.cargar(vista.actual.periodo);
      if (carga !== this.carga) return;
      this.vista.set(nueva);
      this.panelAbierto.set(false);
      this.avisoBreve.set(exito);
    } catch (error: unknown) {
      destinoError.set(mensajeErrorParaUsuario(error, 'guardar los datos de la empresa'));
    } finally {
      this.guardando.set(false);
      this.cambiosMes.avisar();
    }
  }

  private ejecutar(accion: AccionParametros): void {
    switch (accion) {
      case 'confirmar':
        this.abrirPanel();
        return;
      case 'heredar':
        void this.heredar();
        return;
      case 'actualizar':
        void this.actualizarConOficiales();
        return;
      case 'ir_a_movimientos':
        void this.router.navigate(['/remuneraciones/novedades-mensuales']);
    }
  }

  private contextoShell(): ShellPageContext {
    const mes = mesDeTrabajo(this.periodoActivo, this.guardando());
    return {
      breadcrumbs: [
        { label: 'Proceso del mes', path: '/remuneraciones/nominas' },
        { label: 'Parámetros' },
        { label: mes.etiqueta },
      ],
      mes,
      aviso: this.avisoShell(),
    };
  }

  private avisoShell(): ShellAviso | undefined {
    const vista = this.vista();
    const completitud = this.completitud();
    if (!vista || !completitud) return undefined;
    const { accion, ...textos } = avisoParametros({
      periodo: vista.actual.periodo,
      oficial: !!vista.actual.oficial,
      confirmado: this.confirmado(),
      cerrado: this.cerrado(),
      puedeEditar: this.puedeConfirmar(),
      heredaDe: this.heredables()?.periodo ?? null,
      completitud,
    });
    return {
      ...textos,
      accion: accion
        ? { label: accion.label, ejecutar: () => this.ejecutar(accion.tipo) }
        : undefined,
    };
  }
}
