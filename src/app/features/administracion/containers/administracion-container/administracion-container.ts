import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  type OnInit,
} from '@angular/core';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { EmpresaActivaService } from '../../../../core/services/empresa-activa.service';
import { PlanEmpresaStore } from '../../../../core/plan-empresa/plan-empresa.store';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso } from '../../../../layout/shell-page-context.service';
import {
  PARAMETROS_EJEMPLO_RESPALDO,
  type ParametrosLiquidacionEjemplo,
} from '../../../../shared/components/documento-liquidacion-sheet';
import {
  GridPestanasComponent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { FormatoLiquidacionComponent } from '../../components/formato-liquidacion/formato-liquidacion.component';
import { PanelCambioComponent } from '../../components/panel-cambio/panel-cambio.component';
import { PanelPerfilComponent } from '../../components/panel-perfil/panel-perfil.component';
import { PanelUsuarioComponent } from '../../components/panel-usuario/panel-usuario.component';
import { TablaHistorialComponent } from '../../components/tabla-historial/tabla-historial.component';
import { TablaPerfilesComponent } from '../../components/tabla-perfiles/tabla-perfiles.component';
import { TablaUsuariosComponent } from '../../components/tabla-usuarios/tabla-usuarios.component';
import type { VistaAdministracion } from '../../models/administracion-vista.model';
import {
  CONFIG_DOCUMENTO_DEFECTO,
  type ConfigDocumentoLiquidacion,
  type CrearUsuarioInput,
  type EditarUsuarioInput,
  type GuardarPerfilAccesoInput,
  type HistorialCambios,
  type PerfilAcceso,
  type UsuarioErp,
} from '../../models/administracion.model';
import {
  avisoUsuarios,
  presentarPerfiles,
  presentarUsuarios,
} from '../../presenters/administracion-vista.presenter';
import { presentarHistorial } from '../../presenters/historial.presenter';
import { armarVistaPreviaDocumento } from '../../rules/administracion.rules';
import { AdministracionService, MAXIMO_CAMBIOS } from '../../services/administracion.service';
import { PlantillasContratoContainer } from '../plantillas-contrato-container/plantillas-contrato-container';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

type PanelAbierto =
  | { tipo: 'usuario'; id: string | null }
  | { tipo: 'creado'; datos: CrearUsuarioInput }
  | { tipo: 'perfil'; id: number | null }
  | { tipo: 'cambio'; id: string };

/** Quién entra al sistema, qué puede hacer cada perfil y cómo se ve la liquidación. */
@Component({
  selector: 'app-administracion-container',
  imports: [
    IconoAccionComponent,
    AvisoBreveComponent,
    FormatoLiquidacionComponent,
    GridPestanasComponent,
    PanelCambioComponent,
    PanelPerfilComponent,
    PanelUsuarioComponent,
    PlantillasContratoContainer,
    TablaHistorialComponent,
    TablaPerfilesComponent,
    TablaUsuariosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './administracion-container.html',
  styleUrl: './administracion-container.css',
})
export class AdministracionContainer implements OnInit {
  private readonly servicio = inject(AdministracionService);
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly auth = inject(AuthService);
  private readonly cambiosSinGuardar = inject(CambiosSinGuardarService);
  private readonly plan = inject(PlanEmpresaStore);
  private readonly hoy = new Date();

  readonly vista = signal<VistaAdministracion>('usuarios');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly avisoBreve = signal('');
  readonly errorPanel = signal('');

  /** `null`: no se pudieron cargar. */
  private readonly usuariosErp = signal<readonly UsuarioErp[] | null>(null);
  readonly perfilesAcceso = signal<readonly PerfilAcceso[]>([]);
  /** `null`: aún no se piden; se cargan al abrir la pestaña. */
  private readonly cambiosErp = signal<HistorialCambios | null>(null);
  readonly cargandoCambios = signal(false);
  readonly errorUsuarios = signal('');
  readonly errorPerfiles = signal('');
  readonly errorCambios = signal('');

  private readonly configGuardada = signal(CONFIG_DOCUMENTO_DEFECTO);
  readonly config = signal(CONFIG_DOCUMENTO_DEFECTO);
  private readonly detalleEmpresa = signal<{
    direccion: string | null;
    representanteLegal: string | null;
  } | null>(null);
  /** Indicadores vigentes con que se calcula el ejemplo. */
  readonly parametrosEjemplo = signal<ParametrosLiquidacionEjemplo>(PARAMETROS_EJEMPLO_RESPALDO);
  readonly logoRoto = signal(false);
  readonly configLista = signal(false);
  readonly errorConfig = signal('');
  readonly errorFormato = signal('');
  readonly plantillaSinGuardar = signal(false);

  readonly usuarios = computed(() =>
    presentarUsuarios(
      this.usuariosErp() ?? [],
      this.perfilesAcceso(),
      this.auth.currentUser()?.id ?? null,
      this.hoy,
    ),
  );
  readonly perfiles = computed(() => presentarPerfiles(this.perfilesAcceso(), this.usuariosErp()));
  readonly cambios = computed(() =>
    presentarHistorial(
      this.cambiosErp(),
      this.usuariosErp() ?? [],
      this.perfilesAcceso(),
      MAXIMO_CAMBIOS,
    ),
  );
  readonly formatoModificado = computed(
    () => JSON.stringify(this.config()) !== JSON.stringify(this.configGuardada()),
  );
  readonly vistaPrevia = computed(() =>
    armarVistaPreviaDocumento({
      config: this.config(),
      empresa: this.empresaActiva.empresa(),
      detalle: this.detalleEmpresa(),
    }),
  );
  readonly pestanas = computed((): GridPestana<VistaAdministracion>[] => [
    { id: 'usuarios', label: 'Usuarios', count: this.usuariosErp()?.length },
    ...(this.plan.incluye('perfiles')
      ? [
          {
            id: 'perfiles' as const,
            label: 'Perfiles',
            count: this.perfilesAcceso().length || undefined,
          },
        ]
      : []),
    {
      id: 'formato',
      label: 'Formato de liquidación',
      nota: this.formatoModificado() ? 'sin guardar' : undefined,
    },
    {
      id: 'plantillas',
      label: 'Plantillas de contrato',
      nota: this.plantillaSinGuardar() ? 'sin guardar' : undefined,
    },
    ...(this.plan.incluye('historial')
      ? [
          {
            id: 'historial' as const,
            label: 'Historial de cambios',
            nota: this.cantidadCambios(),
          },
        ]
      : []),
  ]);

  readonly panelUsuario = computed(() => {
    const panel = this.panel();
    if (panel?.tipo === 'creado') return { usuario: null, creado: panel.datos };
    if (panel?.tipo !== 'usuario') return null;
    if (panel.id === null) return { usuario: null, creado: null };
    const usuario = this.usuarios().find(({ id }) => id === panel.id);
    return usuario ? { usuario, creado: null } : null;
  });
  readonly panelPerfil = computed(() => {
    const panel = this.panel();
    if (panel?.tipo !== 'perfil') return null;
    if (panel.id === null) return { perfil: null };
    const perfil = this.perfiles().find(({ id }) => id === panel.id);
    return perfil ? { perfil } : null;
  });
  readonly cambioAbierto = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'cambio'
      ? (this.cambios().find(({ id }) => id === panel.id) ?? null)
      : null;
  });

  constructor() {
    this.cambiosSinGuardar.registrar(this.formatoModificado);
    bindShellPageContext(inject(DestroyRef), () => ({
      breadcrumbs: [{ label: 'Configuración' }, { label: 'Administrador' }],
      aviso: this.avisoShell(),
    }));
  }

  ngOnInit(): void {
    void this.cargar();
    void this.cargarFormato();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    await Promise.all([this.cargarUsuarios(), this.cargarPerfiles()]);
    this.cargando.set(false);
  }

  private async cargarUsuarios(): Promise<void> {
    this.errorUsuarios.set('');
    try {
      this.usuariosErp.set(await this.servicio.listarUsuarios());
    } catch (error: unknown) {
      this.usuariosErp.set(null);
      this.errorUsuarios.set(mensajeErrorParaUsuario(error, 'cargar los usuarios'));
    }
  }

  private async cargarPerfiles(): Promise<void> {
    this.errorPerfiles.set('');
    try {
      this.perfilesAcceso.set(await this.servicio.listarPerfiles(true));
    } catch (error: unknown) {
      this.errorPerfiles.set(mensajeErrorParaUsuario(error, 'cargar los perfiles'));
    }
  }

  async cargarCambios(): Promise<void> {
    this.cargandoCambios.set(true);
    this.errorCambios.set('');
    try {
      this.cambiosErp.set(await this.servicio.listarCambios());
    } catch (error: unknown) {
      this.errorCambios.set(mensajeErrorParaUsuario(error, 'cargar el historial de cambios'));
    } finally {
      this.cargandoCambios.set(false);
    }
  }

  async cargarFormato(): Promise<void> {
    this.errorConfig.set('');
    try {
      const [config, detalle, parametros] = await Promise.all([
        this.servicio.obtenerConfigDocumento(),
        this.servicio
          .obtenerDetalleEmpresaDocumento()
          .catch(() => ({ direccion: null, representanteLegal: null })),
        this.servicio.obtenerParametrosEjemplo(),
      ]);
      this.usarConfig(config ?? CONFIG_DOCUMENTO_DEFECTO);
      this.detalleEmpresa.set(detalle);
      this.parametrosEjemplo.set(parametros);
      this.configLista.set(true);
    } catch (error: unknown) {
      this.errorConfig.set(mensajeErrorParaUsuario(error, 'cargar el formato de la liquidación'));
    }
  }

  cambiarVista(vista: VistaAdministracion): void {
    if (vista === this.vista()) return;
    const formato = this.formatoModificado();
    this.cambiosSinGuardar.antesDePerder(formato || this.plantillaSinGuardar(), () => {
      if (formato) this.descartarFormato();
      // Lo escrito en las plantillas se va con su pestaña.
      this.plantillaSinGuardar.set(false);
      this.mostrarVista(vista);
    });
  }

  private mostrarVista(vista: VistaAdministracion): void {
    this.vista.set(vista);
    this.avisoBreve.set('');
    this.errorFormato.set('');
    // Siempre se vuelve a pedir: cada cambio de esta pantalla agrega una línea.
    if (vista === 'historial') void this.cargarCambios();
  }

  abrir(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  // --- Usuarios ---

  async crearUsuario(datos: CrearUsuarioInput): Promise<void> {
    const listo = await this.ejecutar('', 'crear el usuario', () =>
      this.servicio.crearUsuario(datos),
    );
    if (!listo) return;
    this.panel.set({ tipo: 'creado', datos });
    await this.cargarUsuarios();
  }

  async guardarUsuario(cambios: EditarUsuarioInput): Promise<void> {
    const listo = await this.ejecutar('Usuario actualizado', 'guardar el usuario', () =>
      this.servicio.editarUsuario(cambios),
    );
    if (listo) await this.cargarUsuarios();
  }

  async enviarEnlace(): Promise<void> {
    const usuario = this.panelUsuario()?.usuario;
    if (!usuario) return;
    await this.ejecutar(`Enlace enviado a ${usuario.correo}`, 'enviar el enlace', () =>
      this.servicio.enviarRecuperacion(usuario.id),
    );
  }

  async cambiarAcceso(conAcceso: boolean): Promise<void> {
    const usuario = this.panelUsuario()?.usuario;
    if (!usuario) return;
    const listo = await this.ejecutar(
      conAcceso
        ? `${usuario.nombre} puede volver a entrar`
        : `${usuario.nombre} ya no puede entrar`,
      conAcceso ? 'devolver el acceso' : 'quitar el acceso',
      () =>
        conAcceso
          ? this.servicio.reactivarUsuario(usuario.id)
          : this.servicio.desactivarUsuario(usuario.id),
    );
    if (listo) await this.cargarUsuarios();
  }

  // --- Perfiles ---

  async guardarPerfil(datos: GuardarPerfilAccesoInput): Promise<void> {
    const listo = await this.ejecutar(
      datos.idPerfil ? 'Perfil actualizado' : 'Perfil creado',
      'guardar el perfil',
      () => this.servicio.guardarPerfil(datos),
    );
    if (listo) await this.cargarPerfiles();
  }

  async cambiarEstadoPerfil(activo: boolean): Promise<void> {
    const perfil = this.panelPerfil()?.perfil;
    if (!perfil) return;
    const listo = await this.ejecutar(
      activo ? 'Perfil activado' : 'Perfil desactivado',
      activo ? 'activar el perfil' : 'desactivar el perfil',
      () => this.servicio.guardarPerfil({ idPerfil: perfil.id, activo }),
    );
    if (listo) await this.cargarPerfiles();
  }

  /** Si falla, el panel queda abierto con lo escrito y el motivo. */
  private async ejecutar(
    exito: string,
    accion: string,
    tarea: () => Promise<unknown>,
  ): Promise<boolean> {
    if (this.guardando()) return false;
    this.guardando.set(true);
    this.errorPanel.set('');
    this.avisoBreve.set('');
    try {
      await tarea();
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, accion));
      return false;
    } finally {
      this.guardando.set(false);
    }
    this.panel.set(null);
    this.avisoBreve.set(exito);
    return true;
  }

  // --- Formato de la liquidación ---

  cambiarFormato(cambio: Partial<ConfigDocumentoLiquidacion>): void {
    this.config.update((actual) => ({ ...actual, ...cambio }));
    this.avisoBreve.set('');
    if ('logoUrl' in cambio) this.logoRoto.set(false);
  }

  async subirLogo(archivo: File): Promise<void> {
    await this.enFormato('subir el logo', async () =>
      this.cambiarFormato({ logoUrl: await this.servicio.subirLogo(archivo) }),
    );
  }

  async guardarFormato(): Promise<void> {
    if (!this.formatoModificado()) return;
    await this.enFormato('guardar el formato de la liquidación', async () => {
      this.usarConfig(await this.servicio.guardarConfigDocumento(this.config()));
      this.avisoBreve.set('Formato de la liquidación guardado');
    });
  }

  private async enFormato(accion: string, tarea: () => Promise<void>): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.errorFormato.set('');
    try {
      await tarea();
    } catch (error: unknown) {
      this.errorFormato.set(mensajeErrorParaUsuario(error, accion));
    } finally {
      this.guardando.set(false);
    }
  }

  private usarConfig(config: ConfigDocumentoLiquidacion): void {
    this.configGuardada.set(config);
    this.config.set(config);
    this.logoRoto.set(false);
  }

  descartarFormato(): void {
    this.usarConfig(this.configGuardada());
    this.errorFormato.set('');
  }

  private cantidadCambios(): string | undefined {
    if (!this.cambiosErp()) return undefined;
    const cantidad = this.cambios().length;
    return cantidad >= MAXIMO_CAMBIOS ? `últimos ${MAXIMO_CAMBIOS}` : String(cantidad);
  }

  private avisoShell(): ShellAviso | undefined {
    if (this.cargando() || !this.usuarios().length) return undefined;
    const pendiente = this.usuarios().find(({ estado }) => estado === 'pendiente');
    return {
      ...avisoUsuarios(this.usuarios()),
      accion: pendiente
        ? {
            label: 'Ver usuario',
            ejecutar: () => {
              this.cambiarVista('usuarios');
              if (this.vista() === 'usuarios') this.abrir({ tipo: 'usuario', id: pendiente.id });
            },
          }
        : undefined,
    };
  }
}
