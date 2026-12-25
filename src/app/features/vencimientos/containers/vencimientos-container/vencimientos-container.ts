import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  type OnInit,
} from '@angular/core';
import { Router } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellPageContext } from '../../../../layout/shell-page-context.service';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { TablaVencimientosComponent } from '../../components/tabla-vencimientos/tabla-vencimientos.component';
import {
  avisoVencimientos,
  presentarVencimientos,
  textoFallos,
  type FilaVencimiento,
  type PestanaVencimientos,
} from '../../presenters/vencimientos-vista.presenter';
import { construirVencimientos } from '../../rules/vencimientos.rules';
import { VencimientosService } from '../../services/vencimientos.service';

/** Plazos legales y pagos que se derivan de los demás módulos. */
@Component({
  selector: 'app-vencimientos-container',
  imports: [TablaVencimientosComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vencimientos-container.html',
  styleUrl: './vencimientos-container.css',
})
export class VencimientosContainer implements OnInit {
  private readonly servicio = inject(VencimientosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly router = inject(Router);

  readonly filas = signal<readonly FilaVencimiento[]>([]);
  readonly pestana = signal<PestanaVencimientos>('pendientes');
  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly fallos = signal<readonly string[]>([]);
  /** El perfil no ve ningún módulo con plazos. */
  private readonly sinFuentes = signal(false);
  private solicitud = 0;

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
      const ver = this.permisos.permisosModulos();
      const acceso = {
        nomina: ver.nominas.ver && ver.liquidaciones.ver,
        empleados: ver.empleados.ver,
        licencias: ver.licencias.ver,
      };
      this.sinFuentes.set(!Object.values(acceso).some(Boolean));
      const hoy = hoyEnSantiago(new Date());
      const carga = await this.servicio.cargar(hoy, acceso);
      if (solicitud !== this.solicitud) return;
      this.filas.set(presentarVencimientos(construirVencimientos(carga.entrada), hoy));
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
    void this.router.navigate([fila.ruta], { queryParams: fila.queryParams });
  }

  private contextoShell(): ShellPageContext {
    const breadcrumbs = [{ label: 'Inicio' }, { label: 'Vencimientos' }];
    if (this.cargando() || this.errorCarga() || this.sinFuentes()) return { breadcrumbs };
    const { aviso, urgente } = avisoVencimientos(this.filas(), this.fallos());
    return {
      breadcrumbs,
      aviso: {
        ...aviso,
        ...(urgente
          ? { accion: { label: 'Resolver', ejecutar: () => this.resolver(urgente) } }
          : {}),
      },
    };
  }
}
