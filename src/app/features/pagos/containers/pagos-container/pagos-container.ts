import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  type OnInit,
} from '@angular/core';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import {
  mensajeErrorAccion,
  mensajeErrorParaUsuario,
} from '../../../../core/errors/erp-supabase-user-message';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellPageContext } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { FranjaAvisoComponent } from '../../../../shared/components/ui/feedback/franja-aviso/franja-aviso.component';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { PanelArchivoPagoComponent } from '../../components/panel-archivo/panel-archivo.component';
import { PanelCrearArchivoComponent } from '../../components/panel-crear/panel-crear.component';
import { PanelPagoPendienteComponent } from '../../components/panel-pago/panel-pago.component';
import { PanelResultadoPagoComponent } from '../../components/panel-resultado/panel-resultado.component';
import {
  TablaPagosComponent,
  type PestanaPagos,
} from '../../components/tabla-pagos/tabla-pagos.component';
import type {
  CatalogosCuenta,
  CuentaNueva,
  DatosPagos,
  DetallePago,
  PedidoArchivo,
  Rechazo,
} from '../../models/pago.model';
import type { FormatoArchivo } from '../../presenters/archivo-banco.presenter';
import {
  avisoPagos,
  esperaResultado,
  filasArchivoPago,
  filasPago,
  pagosDeOtrosMeses,
  plural,
  sePuedeEnviar,
} from '../../presenters/pagos-vista.presenter';
import { PagosService } from '../../services/pagos.service';

type PanelAbierto =
  | { tipo: 'pago'; id: string }
  | { tipo: 'crear'; ids: readonly string[] }
  | { tipo: 'archivo' | 'resultado'; id: number };

const SIN_DATOS: DatosPagos = { pendientes: [], archivos: [], cuentas: [] };

/** Pagos por banco: elegir pagos, crear el archivo y registrar su resultado. */
@Component({
  selector: 'app-pagos-container',
  imports: [
    AvisoBreveComponent,
    FranjaAvisoComponent,
    PanelArchivoPagoComponent,
    PanelCrearArchivoComponent,
    PanelPagoPendienteComponent,
    PanelResultadoPagoComponent,
    TablaPagosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pagos-container.html',
  styleUrl: './pagos-container.css',
})
export class PagosContainer implements OnInit {
  private readonly servicio = inject(PagosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly cambiosMes = inject(CambiosMesService);

  readonly hoy = hoyEnSantiago(new Date());
  readonly datos = signal<DatosPagos>(SIN_DATOS);
  readonly pestana = signal<PestanaPagos>('por-pagar');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly errorCarga = signal('');
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly detalle = signal<DetallePago[] | null>(null);
  readonly errorDetalle = signal('');
  readonly catalogos = signal<CatalogosCuenta | null>(null);
  readonly cuentaNueva = signal<number | null>(null);
  /** Solo la respuesta del último pedido sirve. */
  private ultimoDetalle = 0;

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().liquidaciones.editar);
  private readonly puedeFiniquitos = computed(
    () => this.permisos.permisosModulos().empleados.editar,
  );
  readonly puedeVerFicha = computed(() => this.permisos.permisosModulos().empleados.ver);
  private readonly pendientesDelMes = computed(() =>
    this.datos().pendientes.filter((p) => p.periodo === this.periodoActivo.periodoYm()),
  );
  readonly otrosMeses = computed(() =>
    pagosDeOtrosMeses(this.datos().pendientes, this.periodoActivo.periodoYm()),
  );
  /** Todos los pendientes: al cambiar de mes, un aviso cerrado sigue cerrado. */
  readonly clavesOtrosMeses = computed(() => this.datos().pendientes.map((p) => `pago:${p.id}`));
  readonly pagos = computed(() => filasPago(this.pendientesDelMes()));
  readonly archivos = computed(() => filasArchivoPago(this.datos().archivos));
  readonly pago = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'pago' ? (this.pagos().find((p) => p.id === panel.id) ?? null) : null;
  });
  readonly archivo = computed(() => {
    const panel = this.panel();
    if (panel?.tipo !== 'archivo' && panel?.tipo !== 'resultado') return null;
    return this.archivos().find((a) => a.id === panel.id) ?? null;
  });
  readonly porCrear = computed(() => {
    const panel = this.panel();
    if (panel?.tipo !== 'crear') return { pagos: [], fuera: 0 };
    const pagos = this.pagos().filter(
      (p) => panel.ids.includes(p.id) && sePuedeEnviar(p, this.puedeFiniquitos()),
    );
    return { pagos, fuera: panel.ids.length - pagos.length };
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
  }

  ngOnInit(): Promise<void> {
    return this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    await this.permisos.asegurarPermisosPerfil();
    await this.leer();
    this.cargando.set(false);
  }

  irAlMes(periodo: string): void {
    if (this.guardando()) return;
    this.panel.set(null);
    this.periodoActivo.setPeriodoYm(periodo);
  }

  enviable(id: string): boolean {
    const pago = this.pagos().find((p) => p.id === id);
    return this.puedeEditar() && !!pago && sePuedeEnviar(pago, this.puedeFiniquitos());
  }

  verPago(id: string): void {
    this.abrir({ tipo: 'pago', id });
  }

  crear(ids: readonly string[]): void {
    if (!this.puedeEditar()) return;
    if (!ids.some((id) => this.enviable(id))) {
      const elegidos = this.pagos().filter((p) => ids.includes(p.id));
      this.avisoBreve.set(
        elegidos.length > 0 && elegidos.every((p) => p.estado === 'por_autorizar')
          ? 'Falta autorizar los pagos. Hágalo en Liquidaciones.'
          : 'No hay pagos listos para enviar.',
      );
      return;
    }
    this.cuentaNueva.set(null);
    this.abrir({ tipo: 'crear', ids });
  }

  verArchivo(id: number): void {
    this.abrir({ tipo: 'archivo', id });
    void this.leerDetalle(id);
  }

  resultado(id: number): void {
    const archivo = this.datos().archivos.find((a) => a.id === id);
    if (!archivo) return;
    // Antes de la fecha de pago se muestra el archivo, que dice desde cuándo.
    if (!this.puedeEditar() || esperaResultado(archivo.fecha, this.hoy)) {
      this.verArchivo(id);
      return;
    }
    this.abrir({ tipo: 'resultado', id });
    void this.leerDetalle(id);
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  async leerCatalogos(): Promise<void> {
    if (this.catalogos()) return;
    try {
      this.catalogos.set(await this.servicio.catalogos());
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, 'cargar los bancos'));
    }
  }

  async agregarCuenta(cuenta: CuentaNueva): Promise<void> {
    await this.ejecutar('agregar la cuenta', async () => {
      const id = await this.servicio.guardarCuenta(cuenta);
      await this.leer();
      this.cuentaNueva.set(id);
      this.avisoBreve.set('Cuenta agregada');
    });
  }

  async crearArchivo(pedido: PedidoArchivo): Promise<void> {
    const bien = await this.ejecutar('crear el archivo', async () => {
      const id = await this.servicio.crearArchivo(pedido);
      await this.leer();
      this.pestana.set('archivos');
      this.verArchivo(id);
      this.avisoBreve.set(`Archivo creado con ${plural(pedido.origenes.length, 'pago', 'pagos')}`);
    });
    // Si la base lo rechazó, se muestra lo que hay ahora.
    if (!bien) await this.leer();
  }

  async registrarResultado(rechazados: Rechazo[]): Promise<void> {
    const archivo = this.archivo();
    if (!archivo) return;
    await this.ejecutar('registrar el resultado', async () => {
      await this.servicio.registrarResultado(archivo.id, rechazados);
      await this.leer();
      this.verArchivo(archivo.id);
      const pagados = plural(
        archivo.cantidad - rechazados.length,
        'pago registrado',
        'pagos registrados',
      );
      const otros = rechazados.length
        ? ` y ${plural(rechazados.length, 'rechazado', 'rechazados')}`
        : '';
      this.avisoBreve.set(pagados + otros);
    });
  }

  async anular(): Promise<void> {
    const archivo = this.archivo();
    if (!archivo) return;
    await this.ejecutar('anular el archivo', async () => {
      await this.servicio.anular(archivo.id);
      await this.leer();
      this.panel.set(null);
      this.avisoBreve.set(`Archivo «${archivo.glosa}» anulado`);
    });
  }

  async descargar(id: number, formato?: FormatoArchivo): Promise<void> {
    const archivo = this.datos().archivos.find((a) => a.id === id);
    if (!archivo) return;
    const bien = await this.ejecutar('descargar el archivo', () =>
      this.servicio.descargar(archivo, formato),
    );
    // Desde la grilla no hay panel donde mostrar el motivo.
    if (!bien && !this.panel() && this.errorPanel()) this.avisoBreve.set(this.errorPanel());
  }

  private abrir(panel: PanelAbierto): void {
    this.ultimoDetalle++;
    this.detalle.set(null);
    this.errorDetalle.set('');
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  private async leer(): Promise<void> {
    try {
      this.datos.set(await this.servicio.cargar());
      this.errorCarga.set('');
    } catch (error: unknown) {
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los pagos'));
    }
  }

  private async leerDetalle(id: number): Promise<void> {
    const turno = ++this.ultimoDetalle;
    try {
      const detalle = await this.servicio.detalle(id);
      if (turno === this.ultimoDetalle) this.detalle.set(detalle);
    } catch (error: unknown) {
      if (turno === this.ultimoDetalle) {
        this.errorDetalle.set(mensajeErrorParaUsuario(error, 'cargar el contenido del archivo'));
      }
    }
  }

  /** Bloquea el panel mientras guarda; si falla, queda abierto con lo escrito y el motivo. */
  private async ejecutar(accion: string, tarea: () => Promise<void>): Promise<boolean> {
    if (this.guardando() || !this.puedeEditar()) return false;
    this.guardando.set(true);
    this.errorPanel.set('');
    this.avisoBreve.set('');
    try {
      await tarea();
      return true;
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorAccion(error, accion));
      return false;
    } finally {
      this.guardando.set(false);
      this.cambiosMes.avisar();
    }
  }

  private contextoShell(): ShellPageContext {
    const mes = mesDeTrabajo(this.periodoActivo, this.guardando(), (ym) => this.irAlMes(ym));
    const breadcrumbs = [
      { label: 'Proceso del mes', path: '/remuneraciones/nominas' },
      { label: 'Pagos' },
      { label: mes.etiqueta },
    ];
    if (this.cargando() || this.errorCarga()) return { breadcrumbs, mes };
    const { aviso, archivo, listos } = avisoPagos(
      this.pendientesDelMes(),
      this.datos().archivos,
      this.puedeFiniquitos(),
      this.otrosMeses().reduce((suma, otro) => suma + otro.cantidad, 0),
    );
    let accion: { label: string; ejecutar: () => void } | undefined;
    if (this.puedeEditar() && archivo) {
      accion = esperaResultado(archivo.fecha, this.hoy)
        ? { label: 'Ver archivo', ejecutar: () => this.verArchivo(archivo.id) }
        : { label: 'Registrar resultado', ejecutar: () => this.resultado(archivo.id) };
    } else if (this.puedeEditar() && listos.length) {
      accion = {
        label: 'Crear archivo de pago',
        ejecutar: () => this.crear(listos.map((p) => p.id)),
      };
    }
    return { breadcrumbs, mes, aviso: { ...aviso, ...(accion ? { accion } : {}) } };
  }
}
