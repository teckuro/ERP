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
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import {
  etiquetaPeriodoDesdeYm,
  PeriodoActivoService,
} from '../../../../core/services/periodo-activo.service';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellPageContext } from '../../../../layout/shell-page-context.service';
import type { GridPestana } from '../../../../shared/components/ui/data-grid';
import { desplazarPeriodo, esPeriodoRemuneracionValido } from '../../../../shared/dominio/periodo';
import { FranjaAvisoComponent } from '../../../../shared/components/ui/feedback/franja-aviso/franja-aviso.component';
import type { PestanaReportes } from '../../../certificados/components/tabla-certificados/tabla-certificados.component';
import { CertificadosContainer } from '../../../certificados/containers/certificados-container/certificados-container';
import { CertificadosService } from '../../../certificados/services/certificados.service';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { TablaCatalogoComponent } from '../../components/tabla-catalogo/tabla-catalogo.component';
import { TablaReporteComponent } from '../../components/tabla-reporte/tabla-reporte.component';
import type { FilaReporte, IdReporte } from '../../models/reportes.model';
import {
  centrosCostoPorPersona,
  filasAusencias,
  filasCambios,
  filasCostoCentro,
  filasRemuneraciones,
  vacacionesPorPagar,
} from '../../presenters/reportes-vista.presenter';
import { reportesVisibles } from '../../rules/catalogo-reportes.rules';
import { nominasDelReporte, sumarPorPersona } from '../../rules/remuneraciones-mes.rules';
import { ReportesService } from '../../services/reportes.service';

interface Resultado {
  filas: FilaReporte[];
  /** Lo que no se pudo leer o quedó fuera del total. */
  avisos: string[];
  vacio: { titulo: string; detalle: string };
}

const SIN_RESULTADO: Resultado = {
  filas: [],
  avisos: [],
  vacio: { titulo: '', detalle: '' },
};

const SIN_CENTROS_DE_COSTO = 'No se pudieron leer los centros de costo.';

const personas = (n: number): string => `${n} ${n === 1 ? 'persona' : 'personas'}`;

/**
 * Catálogo de reportes y el reporte abierto (`?reporte=&periodo=`), que solo leen, y la pestaña
 * de certificados (`?pestana=certificados`).
 */
@Component({
  selector: 'app-reportes-container',
  imports: [
    CertificadosContainer,
    FranjaAvisoComponent,
    TablaCatalogoComponent,
    TablaReporteComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reportes-container.html',
  styleUrl: './reportes-container.css',
})
export class ReportesContainer implements OnInit {
  private readonly servicio = inject(ReportesService);
  private readonly certificadosServicio = inject(CertificadosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly parametros = toSignal<Record<string, string | undefined>>(this.ruta.queryParams);

  readonly hoy = hoyEnSantiago(new Date());
  readonly permisosListos = signal(false);
  readonly errorPermisos = signal('');
  readonly cargando = signal(false);
  readonly errorCarga = signal('');
  readonly resultado = signal<Resultado>(SIN_RESULTADO);
  /** Mes que se muestra: el de la dirección o, sin él, el que se eligió al cargar. */
  readonly periodo = signal('');
  /** Meses con liquidaciones, ordenados: hasta dónde llegan las flechas. */
  private readonly meses = signal<readonly string[]>([]);
  /** Solo la respuesta de la última carga pedida sirve. */
  private turno = 0;
  /** `null`: aún no se sabe o no se pudo leer. */
  private readonly totalCertificados = signal<number | null>(null);

  readonly catalogo = computed(() =>
    this.permisosListos() ? reportesVisibles(this.permisos.permisosModulos()) : [],
  );
  readonly reporte = computed(
    () => this.catalogo().find((r) => r.id === this.parametros()?.['reporte']) ?? null,
  );
  private readonly conCertificados = computed(
    () => this.permisosListos() && this.permisos.permisosModulos().empleados.ver,
  );
  readonly enCertificados = computed(
    () => this.conCertificados() && this.parametros()?.['pestana'] === 'certificados',
  );
  readonly pestanas = computed((): GridPestana<PestanaReportes>[] => {
    if (!this.conCertificados()) return [];
    const total = this.totalCertificados();
    return [
      { id: 'reportes', label: 'Reportes', count: this.catalogo().length },
      { id: 'certificados', label: 'Certificados', ...(total === null ? {} : { count: total }) },
    ];
  });
  readonly departamento = computed(() =>
    this.conFicha() ? (this.parametros()?.['departamento'] ?? '') : '',
  );
  readonly filas = computed(() => this.resultado().filas);
  readonly vacio = computed(() => this.resultado().vacio);
  /** Lo que el reporte no incluye o no pudo leer. */
  readonly nota = computed(() =>
    this.cargando() || this.errorCarga() ? '' : this.resultado().avisos.join(' '),
  );
  readonly conFicha = computed(() => this.permisos.permisosModulos().empleados.ver);
  readonly archivo = computed(() => {
    const reporte = this.reporte();
    return reporte ? `reporte-${reporte.id}-${reporte.mensual ? this.periodo() : this.hoy}` : '';
  });
  private readonly pedido = computed(() => {
    const id = this.reporte()?.id;
    return id ? `${id}|${this.parametros()?.['periodo'] ?? ''}` : '';
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    effect(() => {
      const pedido = this.pedido();
      untracked(() => {
        if (pedido) void this.cargar();
        else this.turno++;
      });
    });
    const enCatalogo = computed(
      () => this.conCertificados() && !this.enCertificados() && !this.reporte(),
    );
    effect(() => {
      if (enCatalogo()) untracked(() => void this.contarCertificados());
    });
  }

  ngOnInit(): Promise<void> {
    return this.iniciar();
  }

  async iniciar(): Promise<void> {
    this.errorPermisos.set('');
    this.permisosListos.set(false);
    await this.permisos.asegurarPermisosPerfil();
    if (this.permisos.errorCarga()) {
      this.errorPermisos.set('No se pudieron leer sus permisos. Intente de nuevo.');
    }
    this.permisosListos.set(true);
  }

  async cargar(): Promise<void> {
    const reporte = this.reporte();
    if (!reporte) return;
    const turno = ++this.turno;
    this.cargando.set(true);
    this.errorCarga.set('');
    this.resultado.set(SIN_RESULTADO);
    try {
      const resultado = reporte.mensual
        ? await this.leerMes(reporte.id, turno)
        : reporte.id === 'vacaciones'
          ? await this.leerVacaciones()
          : await this.leerAusencias();
      if (turno !== this.turno) return;
      this.resultado.set(resultado);
    } catch (error: unknown) {
      if (turno !== this.turno) return;
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar el reporte'));
    }
    this.cargando.set(false);
  }

  abrir(id: IdReporte): void {
    void this.router.navigate([], { relativeTo: this.ruta, queryParams: { reporte: id } });
  }

  verPestana(pestana: PestanaReportes): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: pestana === 'certificados' ? { pestana } : {},
    });
  }

  verDepartamento(departamento: string): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { reporte: 'remuneraciones', periodo: this.periodo(), departamento },
    });
  }

  private async contarCertificados(): Promise<void> {
    try {
      this.totalCertificados.set(await this.certificadosServicio.contar());
    } catch {
      // La pestaña se muestra sin cantidad; al abrirla se dice qué pasó.
      this.totalCertificados.set(null);
    }
  }

  private irAlMes(periodo: string): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { periodo },
      queryParamsHandling: 'merge',
    });
  }

  private async leerMes(id: IdReporte, turno: number): Promise<Resultado> {
    const pedido = this.parametros()?.['periodo'];
    const elegido = esPeriodoRemuneracionValido(pedido) ? pedido! : null;
    const global = untracked(this.periodoActivo.periodoYm);
    this.periodo.set(elegido ?? global);

    const nominas = await this.servicio.listarNominas();
    const meses = [...new Set(nominasDelReporte(nominas).map((n) => n.periodo))].sort();
    const periodo = elegido ?? (meses.includes(global) ? global : (meses.at(-1) ?? global));
    if (turno === this.turno) {
      this.periodo.set(periodo);
      this.meses.set(meses);
    }

    const comparar = id === 'cambios';
    const conFicha = this.permisos.permisosModulos().empleados.ver;
    const [actuales, anteriores, empleados] = await Promise.allSettled([
      this.servicio.liquidacionesDelMes(nominas, periodo, !comparar),
      comparar
        ? this.servicio.liquidacionesDelMes(nominas, desplazarPeriodo(periodo, -1), false)
        : null,
      conFicha ? this.servicio.empleados() : null,
    ]);
    if (actuales.status === 'rejected') throw actuales.reason;
    if (anteriores.status === 'rejected') throw anteriores.reason;

    const avisos: string[] = [];
    if (nominas.some((n) => n.periodo === periodo && n.naturaleza === 'pago_extraordinario')) {
      avisos.push('No incluye los pagos extraordinarios de este mes.');
    }
    if (actuales.value.sinAportes) avisos.push('Hay liquidaciones sin aportes de la empresa.');
    let centrosCosto = new Map<number, string>();
    if (empleados.status === 'rejected') avisos.push(SIN_CENTROS_DE_COSTO);
    else if (empleados.value) centrosCosto = centrosCostoPorPersona(empleados.value);

    const delMes = sumarPorPersona(actuales.value.filas, centrosCosto);
    const previas = sumarPorPersona(anteriores.value?.filas ?? [], centrosCosto);
    const calculadas =
      id === 'cambios'
        ? filasCambios(delMes, previas)
        : id === 'costo-departamento'
          ? filasCostoCentro(delMes)
          : filasRemuneraciones(delMes);
    const filas = conFicha ? calculadas : calculadas.map((f) => ({ ...f, area: undefined }));
    const vacio = !delMes.length
      ? {
          titulo: 'Este mes aún no tiene liquidaciones',
          detalle: 'Aparecen al generarlas en la nómina.',
        }
      : {
          titulo: 'No se puede comparar',
          detalle: 'El mes anterior no tiene liquidaciones.',
        };
    return { filas, avisos, vacio };
  }

  private async leerVacaciones(): Promise<Resultado> {
    const [datos, empleados] = await Promise.all([
      this.servicio.vacaciones(this.hoy),
      this.servicio.empleados(),
    ]);
    const { filas, sinSueldo, sinSaldo } = vacacionesPorPagar(datos, empleados, this.hoy);
    const avisos = [
      ...(sinSueldo ? [`${personas(sinSueldo)} sin sueldo en pesos, fuera del total.`] : []),
      ...(sinSaldo ? [`${personas(sinSaldo)} sin saldo de partida, fuera del total.`] : []),
    ];
    const vacio = {
      titulo: 'Aún no hay trabajadores con contrato',
      detalle: 'Aparecen aquí al registrar su contrato en Empleados.',
    };
    return { filas, avisos, vacio };
  }

  private async leerAusencias(): Promise<Resultado> {
    const { empleados: verEmpleados, licencias: verLicencias } = this.permisos.permisosModulos();
    const [vacaciones, licencias, empleados] = await Promise.allSettled([
      verEmpleados.ver ? this.servicio.vacaciones(this.hoy) : null,
      verLicencias.ver ? this.servicio.licencias(this.hoy) : null,
      verEmpleados.ver ? this.servicio.empleados() : null,
    ]);
    const pedidas = [
      ...(verEmpleados.ver ? [vacaciones] : []),
      ...(verLicencias.ver ? [licencias] : []),
    ];
    const fallo = pedidas.find((r) => r.status === 'rejected');
    if (fallo && pedidas.every((r) => r.status === 'rejected')) throw fallo.reason;

    const avisos = [
      ...(vacaciones.status === 'rejected' ? ['No se pudieron leer las vacaciones.'] : []),
      ...(licencias.status === 'rejected' ? ['No se pudieron leer las licencias médicas.'] : []),
      ...(empleados.status === 'rejected' ? [SIN_CENTROS_DE_COSTO] : []),
    ];
    const filas = filasAusencias(
      vacaciones.status === 'fulfilled' ? vacaciones.value : null,
      licencias.status === 'fulfilled' ? licencias.value : null,
      empleados.status === 'fulfilled' ? (empleados.value ?? []) : [],
      this.hoy,
    );
    const vacio = fallo
      ? { titulo: 'No se pudo leer todo', detalle: 'Actualice para intentar de nuevo.' }
      : {
          titulo: 'No hay ausencias',
          detalle: 'Aquí aparecen las de los últimos 12 meses y las futuras.',
        };
    return { filas, avisos, vacio };
  }

  private contextoShell(): ShellPageContext {
    const inicio = { label: 'Inicio', path: '/' };
    const reporte = this.reporte();
    if (!reporte) return { breadcrumbs: [inicio, { label: 'Reportes' }] };

    const breadcrumbs = [
      inicio,
      { label: 'Reportes', path: '/reportes' },
      { label: reporte.nombre },
    ];
    const meses = this.meses();
    const periodo = this.periodo();
    if (!reporte.mensual || !periodo) return { breadcrumbs };

    const etiqueta = etiquetaPeriodoDesdeYm(periodo);
    const ir = (pasos: number) => {
      const destino = desplazarPeriodo(periodo, pasos);
      const hay = pasos < 0 ? meses.some((m) => m <= destino) : meses.some((m) => m >= destino);
      return hay ? () => this.irAlMes(destino) : null;
    };
    return {
      breadcrumbs: [...breadcrumbs, { label: etiqueta }],
      mes: { etiqueta, anterior: ir(-1), siguiente: ir(1) },
    };
  }
}
