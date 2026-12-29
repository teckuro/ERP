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
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import {
  mensajeErrorAccion,
  mensajeErrorParaUsuario,
} from '../../../../core/errors/erp-supabase-user-message';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellPageContext } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { FranjaAvisoComponent } from '../../../../shared/components/ui/feedback/franja-aviso/franja-aviso.component';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { PanelNuevoRecordatorioComponent } from '../../components/panel-nuevo-recordatorio/panel-nuevo-recordatorio.component';
import { PanelRecordatorioComponent } from '../../components/panel-recordatorio/panel-recordatorio.component';
import { TablaVencimientosComponent } from '../../components/tabla-vencimientos/tabla-vencimientos.component';
import {
  avisoVencimientos,
  presentarVencimientos,
  textoFallos,
  type FilaVencimiento,
  type PestanaVencimientos,
} from '../../presenters/vencimientos-vista.presenter';
import type { NuevoRecordatorio, Recordatorio } from '../../models/vencimiento.model';
import { accesoVencimientos, construirVencimientos } from '../../rules/vencimientos.rules';
import { VencimientosService } from '../../services/vencimientos.service';

type PanelAbierto = { tipo: 'nuevo' } | { tipo: 'recordatorio'; id: number };

/** Plazos legales y pagos que se derivan de los demás módulos, y los recordatorios propios. */
@Component({
  selector: 'app-vencimientos-container',
  imports: [
    AvisoBreveComponent,
    FranjaAvisoComponent,
    PanelNuevoRecordatorioComponent,
    PanelRecordatorioComponent,
    TablaVencimientosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vencimientos-container.html',
  styleUrl: './vencimientos-container.css',
})
export class VencimientosContainer implements OnInit {
  private readonly servicio = inject(VencimientosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly parametros = toSignal(this.ruta.queryParamMap);

  readonly hoy = hoyEnSantiago(new Date());
  readonly filas = signal<readonly FilaVencimiento[]>([]);
  private readonly recordatorios = signal<readonly Recordatorio[]>([]);
  readonly panel = signal<PanelAbierto | null>(null);
  readonly guardando = signal(false);
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly pestana = signal<PestanaVencimientos>('pendientes');
  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly fallos = signal<readonly string[]>([]);
  /** El perfil no ve ningún módulo con plazos. */
  private readonly sinModulos = signal(false);
  private readonly sinFuentes = computed(() => this.sinModulos() && !this.filas().length);
  private solicitud = 0;

  /** Escribe recordatorios quien puede escribir en alguno de estos módulos. */
  readonly puedeEditar = computed(() => {
    const permisos = this.permisos.permisosModulos();
    return (
      ['empleados', 'nominas', 'liquidaciones', 'movimientos', 'licencias', 'parametros'] as const
    ).some((modulo) => permisos[modulo]?.editar);
  });
  readonly recordatorio = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'recordatorio'
      ? (this.recordatorios().find((r) => r.id === panel.id) ?? null)
      : null;
  });
  readonly avisoFallos = computed(() => textoFallos(this.fallos()));
  readonly textoVacio = computed(() => {
    if (this.sinFuentes()) {
      return {
        titulo: 'No tiene plazos que mostrar',
        detalle: 'Su perfil no incluye los módulos con vencimientos.',
      };
    }
    if (this.pestana() === 'listos') {
      return { titulo: 'No hay plazos listos', detalle: this.avisoFallos() };
    }
    const sinPlazos =
      this.pestana() === 'proximos' ? 'No hay plazos en los próximos 9 días.' : 'Todo está al día.';
    return { titulo: 'No hay vencimientos', detalle: this.avisoFallos() || sinPlazos };
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    // `?recordatorio=<id>`: enlace desde la campana, también estando ya en esta pantalla.
    effect(() => {
      const id = Number(this.parametros()?.get('recordatorio'));
      if (!id || this.cargando()) return;
      untracked(() => this.abrirDesdeEnlace(id));
    });
  }

  ngOnInit(): Promise<void> {
    return this.cargar();
  }

  async cargar(): Promise<void> {
    const solicitud = ++this.solicitud;
    this.cargando.set(true);
    this.errorCarga.set('');
    this.fallos.set([]);
    try {
      await this.permisos.asegurarPermisosPerfil();
      if (solicitud !== this.solicitud) return;
      if (this.permisos.errorCarga()) {
        this.filas.set([]);
        this.errorCarga.set('No se pudieron leer sus permisos. Intente de nuevo.');
        this.cargando.set(false);
        return;
      }
      const acceso = accesoVencimientos(this.permisos.permisosModulos());
      this.sinModulos.set(!Object.values(acceso).some(Boolean));
      const carga = await this.servicio.cargar(this.hoy, acceso);
      if (solicitud !== this.solicitud) return;
      this.recordatorios.set(carga.entrada.recordatorios ?? []);
      this.filas.set(presentarVencimientos(construirVencimientos(carga.entrada), this.hoy));
      this.fallos.set(carga.fallos);
      if (carga.todoFallo) {
        this.errorCarga.set('No se pudieron leer los vencimientos. Intente de nuevo.');
      }
    } catch (error: unknown) {
      if (solicitud !== this.solicitud) return;
      this.filas.set([]);
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los vencimientos'));
    }
    this.cargando.set(false);
  }

  resolver(fila: FilaVencimiento): void {
    if (fila.idRecordatorio !== undefined) {
      this.abrir({ tipo: 'recordatorio', id: fila.idRecordatorio });
      return;
    }
    void this.router.navigate([fila.ruta], { queryParams: fila.queryParams });
  }

  nuevo(): void {
    if (this.puedeEditar()) this.abrir({ tipo: 'nuevo' });
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  async crear(nuevo: NuevoRecordatorio): Promise<void> {
    await this.guardar('crear el recordatorio', 'Recordatorio creado', () =>
      this.servicio.crearRecordatorio(nuevo),
    );
  }

  async marcar(listo: boolean): Promise<void> {
    const actual = this.recordatorio();
    if (!actual) return;
    await this.guardar(
      'guardar el recordatorio',
      listo ? 'Recordatorio listo' : 'Recordatorio pendiente',
      () => this.servicio.marcarRecordatorio(actual.id, listo),
    );
  }

  async eliminar(): Promise<void> {
    const actual = this.recordatorio();
    if (!actual) return;
    await this.guardar('eliminar el recordatorio', 'Recordatorio eliminado', () =>
      this.servicio.eliminarRecordatorio(actual.id),
    );
  }

  /** Se quita de la URL para no reabrirlo al volver. */
  private abrirDesdeEnlace(id: number): void {
    if (!this.guardando() && this.recordatorios().some((r) => r.id === id)) {
      this.abrir({ tipo: 'recordatorio', id });
    }
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { recordatorio: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private abrir(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  /** Si falla, el panel queda abierto con lo escrito y el motivo. */
  private async guardar(accion: string, hecho: string, tarea: () => Promise<void>): Promise<void> {
    if (this.guardando() || !this.puedeEditar()) return;
    this.guardando.set(true);
    this.errorPanel.set('');
    try {
      await tarea();
      this.panel.set(null);
      this.avisoBreve.set(hecho);
      await this.cargar();
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorAccion(error, accion));
    } finally {
      this.guardando.set(false);
    }
  }

  private contextoShell(): ShellPageContext {
    const breadcrumbs = [{ label: 'Inicio' }, { label: 'Vencimientos' }];
    if (this.cargando() || this.errorCarga() || this.sinFuentes()) return { breadcrumbs };
    const { aviso, urgente } = avisoVencimientos(this.filas(), this.fallos());
    return {
      breadcrumbs,
      aviso: {
        ...aviso,
        yaEnCampana: true,
        ...(urgente
          ? { accion: { label: 'Resolver', ejecutar: () => this.resolver(urgente) } }
          : {}),
      },
    };
  }
}
