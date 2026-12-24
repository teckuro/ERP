import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  type OnInit,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { AuthService } from '../../../../core/auth/auth.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso, ShellPageContext } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { fechaLocalIso } from '../../../../shared/dominio/fecha';
import { desplazarPeriodo, esPeriodoRemuneracionValido } from '../../../../shared/dominio/periodo';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import { PanelLicenciaComponent } from '../../components/panel-licencia/panel-licencia.component';
import { TablaLicenciasComponent } from '../../components/tabla-licencias/tabla-licencias.component';
import { TiraReposoComponent } from '../../components/tira-reposo/tira-reposo.component';
import { LicenciasMedicasNovedadesOrquestador } from '../../facade/licencias-medicas-novedades.orquestador';
import type {
  LicenciaMedica,
  LicenciaMedicaIngresoCorreo,
} from '../../models/licencia-medica.model';
import type {
  FormularioLicencia,
  NominaDelMes,
  VistaLicencias,
} from '../../models/licencia-vista.model';
import {
  avisoLicencias,
  barrasDelMes,
  nominasPorMes,
  presentarLicencias,
} from '../../presenters/licencias-vista.presenter';
import { datosDesdeFormulario } from '../../rules/licencia-formulario.rules';
import { LicenciasMedicasService } from '../../services/licencias-medicas.service';

type PanelAbierto = { tipo: 'nueva' } | { tipo: 'licencia'; id: number };

/** Licencias médicas: revisar las que llegan, registrar a mano y llevarlas a la nómina. */
@Component({
  selector: 'app-licencias-medicas-container',
  imports: [
    AvisoBreveComponent,
    PanelLicenciaComponent,
    TablaLicenciasComponent,
    TiraReposoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './licencias-medicas-container.html',
  styleUrl: './licencias-medicas-container.css',
})
export class LicenciasMedicasContainer implements OnInit {
  private readonly licenciasService = inject(LicenciasMedicasService);
  private readonly orquestador = inject(LicenciasMedicasNovedadesOrquestador);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly nominaService = inject(NominaPeriodoService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly auth = inject(AuthService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly periodo = this.periodoActivo.periodoYm;
  readonly hoy = fechaLocalIso(new Date());
  readonly licencias = signal<readonly LicenciaMedica[]>([]);
  readonly empleados = signal<readonly EmpleadoListado[]>([]);
  readonly nominas = signal<ReadonlyMap<string, NominaDelMes>>(new Map());
  readonly vista = signal<VistaLicencias>('todas');
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly errorCarga = signal('');
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly correo = signal<LicenciaMedicaIngresoCorreo | null>(null);

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().licencias.editar);
  readonly puedeVincular = computed(
    () => this.puedeEditar() && this.permisos.permisosModulos().movimientos.editar,
  );
  private readonly empleadosPorId = computed(
    () => new Map(this.empleados().map((empleado) => [empleado.id, empleado])),
  );
  readonly filas = computed(() => presentarLicencias(this.licencias(), this.empleadosPorId()));
  readonly barras = computed(() => barrasDelMes(this.filas(), this.periodo()));
  readonly licenciaAbierta = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'licencia'
      ? (this.licencias().find((licencia) => licencia.idLicencia === panel.id) ?? null)
      : null;
  });
  readonly panelVisible = computed(
    () => this.panel()?.tipo === 'nueva' || !!this.licenciaAbierta(),
  );

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
  }

  async ngOnInit(): Promise<void> {
    await this.cargar();
    this.abrirDesdeEnlace();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set('');
    try {
      const [licencias, empleados, nominas] = await Promise.all([
        this.licenciasService.listar(),
        this.empleadosService.listar(),
        this.cargarNominas(),
      ]);
      this.licencias.set(licencias);
      this.empleados.set(empleados);
      this.nominas.set(nominas);
    } catch (error: unknown) {
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar las licencias'));
    } finally {
      this.cargando.set(false);
    }
  }

  /** Solo sirve para avisar si un mes ya se calculó: sin acceso a Nóminas, se omite. */
  private async cargarNominas(): Promise<ReadonlyMap<string, NominaDelMes>> {
    if (!this.permisos.permisosModulos().nominas.ver) return new Map();
    try {
      return nominasPorMes(await this.nominaService.listarResumenes());
    } catch {
      return new Map();
    }
  }

  registrar(): void {
    this.mostrar({ tipo: 'nueva' });
  }

  abrir(id: number): void {
    this.mostrar({ tipo: 'licencia', id });
    const idIngreso = this.licenciaAbierta()?.idIngreso;
    if (idIngreso) void this.cargarCorreo(id, idIngreso);
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  async vincular(formulario: FormularioLicencia): Promise<void> {
    const usuario = this.auth.currentUser()?.id;
    if (!usuario) {
      this.errorPanel.set('Su sesión expiró. Vuelva a iniciar sesión.');
      return;
    }
    await this.ejecutar('vincular la licencia', 'Licencia en la nómina', async () => {
      const guardada = await this.guardarFormulario(formulario);
      // Si lo que sigue falla, el panel queda sobre la guardada y se puede reintentar.
      this.panel.set({ tipo: 'licencia', id: guardada.idLicencia });
      return this.orquestador.vincular(guardada.idLicencia, usuario);
    });
  }

  async guardar(formulario: FormularioLicencia): Promise<void> {
    await this.ejecutar('guardar la licencia', 'Licencia guardada, por revisar', () =>
      this.guardarFormulario(formulario),
    );
  }

  async rechazar(motivo: string): Promise<void> {
    await this.conAbierta('rechazar la licencia', 'Licencia rechazada', ({ idLicencia }) =>
      this.orquestador.rechazar(idLicencia, motivo),
    );
  }

  async desvincular(): Promise<void> {
    await this.conAbierta('desvincular la licencia', 'Licencia desvinculada', ({ idLicencia }) =>
      this.orquestador.desvincular(idLicencia),
    );
  }

  async reabrir(): Promise<void> {
    await this.conAbierta('reabrir la licencia', 'Vuelve a revisión', ({ idLicencia }) =>
      this.orquestador.reabrir(idLicencia),
    );
  }

  async informarSubsidio(monto: number): Promise<void> {
    await this.conAbierta('guardar el subsidio', 'Subsidio guardado', (licencia) =>
      this.orquestador.informarSubsidio(licencia, monto),
    );
  }

  private async guardarFormulario(formulario: FormularioLicencia): Promise<LicenciaMedica> {
    const abierta = this.licenciaAbierta();
    const { idPersona } = formulario;
    const idContrato =
      idPersona === null ? null : (this.empleadosPorId().get(idPersona)?.idContrato ?? null);
    const guardada = await this.orquestador.guardarPorRevisar(
      datosDesdeFormulario(formulario, abierta, idContrato),
    );
    this.reemplazar(guardada);
    return guardada;
  }

  private async conAbierta(
    accion: string,
    exito: string,
    tarea: (licencia: LicenciaMedica) => Promise<LicenciaMedica>,
  ): Promise<void> {
    const licencia = this.licenciaAbierta();
    if (licencia) await this.ejecutar(accion, exito, () => tarea(licencia));
  }

  /** Bloquea el panel mientras guarda; si falla, queda abierto con el mensaje. */
  private async ejecutar(
    accion: string,
    exito: string,
    tarea: () => Promise<LicenciaMedica>,
  ): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.errorPanel.set('');
    this.avisoBreve.set('');
    try {
      this.reemplazar(await tarea());
      this.panel.set(null);
      this.avisoBreve.set(exito);
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, accion));
    } finally {
      this.guardando.set(false);
    }
  }

  private reemplazar(licencia: LicenciaMedica): void {
    this.licencias.update((actuales) =>
      actuales.some((otra) => otra.idLicencia === licencia.idLicencia)
        ? actuales.map((otra) => (otra.idLicencia === licencia.idLicencia ? licencia : otra))
        : [licencia, ...actuales],
    );
  }

  private mostrar(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.correo.set(null);
    this.panel.set(panel);
  }

  /** El correo es una ayuda para comparar: si no carga, la licencia se revisa igual. */
  private async cargarCorreo(id: number, idIngreso: number): Promise<void> {
    const correo = await this.licenciasService.obtenerIngreso(idIngreso).catch(() => null);
    const panel = this.panel();
    if (panel?.tipo === 'licencia' && panel.id === id) this.correo.set(correo);
  }

  /** `?licencia=<id>`: enlace desde Movimientos. Se quita de la URL para no reabrirla al volver. */
  private abrirDesdeEnlace(): void {
    const id = Number(this.ruta.snapshot.queryParamMap.get('licencia'));
    if (!id) return;
    if (this.licencias().some((licencia) => licencia.idLicencia === id)) this.abrir(id);
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { licencia: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private contextoShell(): ShellPageContext {
    const etiqueta = this.periodoActivo.etiqueta();
    const ir = (meses: number) => {
      const destino = desplazarPeriodo(this.periodo(), meses);
      return esPeriodoRemuneracionValido(destino) && !this.guardando()
        ? () => this.periodoActivo.setPeriodoYm(destino)
        : null;
    };
    return {
      breadcrumbs: [
        { label: 'Personas', path: '/empleados' },
        { label: 'Licencias médicas' },
        { label: etiqueta },
      ],
      mes: { etiqueta, anterior: ir(-1), siguiente: ir(1) },
      aviso: this.avisoShell(),
    };
  }

  private avisoShell(): ShellAviso | undefined {
    if (this.cargando() || this.errorCarga()) return undefined;
    const primera = this.filas().find((fila) => fila.estado === 'revisar');
    return {
      ...avisoLicencias(this.filas(), this.periodo()),
      accion: primera
        ? {
            label: this.puedeEditar() ? 'Revisar ahora' : 'Ver la primera',
            ejecutar: () => this.abrir(primera.id),
          }
        : undefined,
    };
  }
}
