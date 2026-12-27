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
import { DocumentoLiquidacionService } from '../../../../core/services/documento-liquidacion.service';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellPageContext } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { CalendarioVacacionesComponent } from '../../components/calendario-vacaciones/calendario-vacaciones.component';
import { HojaComprobanteComponent } from '../../components/hoja-comprobante/hoja-comprobante.component';
import { PanelComprobanteComponent } from '../../components/panel-comprobante/panel-comprobante.component';
import { PanelDatosComponent } from '../../components/panel-datos/panel-datos.component';
import { PanelFeriadosComponent } from '../../components/panel-feriados/panel-feriados.component';
import { PanelPersonaComponent } from '../../components/panel-persona/panel-persona.component';
import {
  PanelRegistrarComponent,
  type FalloRegistro,
  type PedidoRevision,
} from '../../components/panel-registrar/panel-registrar.component';
import {
  PanelSolicitudComponent,
  type Aprobacion,
} from '../../components/panel-solicitud/panel-solicitud.component';
import {
  TablaVacacionesComponent,
  type PestanaVacaciones,
} from '../../components/tabla-vacaciones/tabla-vacaciones.component';
import type {
  CambioDatos,
  DatosVacaciones,
  NuevoFeriado,
  RegistroVacaciones,
} from '../../models/vacaciones.model';
import {
  avisoVacaciones,
  calendario,
  comprobanteVacaciones,
  detallePersona,
  enPersonas,
  filasSaldo,
  filasSolicitud,
  hoyEnSantiago,
  revisarPara,
  type ComprobanteVacaciones,
} from '../../presenters/vacaciones-vista.presenter';
import { VacacionesService } from '../../services/vacaciones.service';

type PanelAbierto =
  | { tipo: 'persona' | 'datos'; idContrato: number }
  | { tipo: 'registrar'; ids: readonly number[] }
  | { tipo: 'solicitud' | 'comprobante'; idSolicitud: number }
  | { tipo: 'feriados' };

const SIN_DATOS: DatosVacaciones = {
  personas: [],
  solicitudes: [],
  feriados: [],
  sucursales: [],
};

type Empresa = Parameters<typeof comprobanteVacaciones>[3];

/** Vacaciones: saldos, solicitudes, calendario y comprobantes. */
@Component({
  selector: 'app-vacaciones-container',
  imports: [
    AvisoBreveComponent,
    CalendarioVacacionesComponent,
    HojaComprobanteComponent,
    PanelComprobanteComponent,
    PanelDatosComponent,
    PanelFeriadosComponent,
    PanelPersonaComponent,
    PanelRegistrarComponent,
    PanelSolicitudComponent,
    TablaVacacionesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vacaciones-container.html',
  styleUrl: './vacaciones-container.css',
})
export class VacacionesContainer implements OnInit {
  private readonly servicio = inject(VacacionesService);
  private readonly documento = inject(DocumentoLiquidacionService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly parametros = toSignal<Record<string, string | undefined>>(this.ruta.queryParams);

  readonly hoy = hoyEnSantiago(new Date());
  readonly datos = signal<DatosVacaciones>(SIN_DATOS);
  readonly pestana = signal<PestanaVacaciones>('saldos');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly errorCarga = signal('');
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly conAusencia = signal<ReadonlySet<number>>(new Set());
  readonly guardados = signal<ReadonlySet<number>>(new Set());
  readonly fallos = signal<readonly FalloRegistro[]>([]);
  readonly feriadosAgregados = signal(0);
  readonly empresa = signal<Empresa | null>(null);
  readonly imprimiendo = signal<ComprobanteVacaciones | null>(null);
  /** Solo la respuesta de la última revisión pedida sirve. */
  private ultimaRevision = 0;

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().empleados.editar);
  readonly saldos = computed(() => {
    const { personas, solicitudes } = this.datos();
    return filasSaldo(personas, solicitudes, this.hoy);
  });
  readonly filas = computed(() => {
    const { personas, solicitudes } = this.datos();
    return filasSolicitud(personas, solicitudes, this.hoy);
  });
  readonly semanas = computed(() => calendario(this.filas(), this.hoy));

  readonly persona = computed(() => {
    const panel = this.panel();
    return panel && 'idContrato' in panel ? this.personaDe(panel.idContrato) : null;
  });
  readonly detalle = computed(() => {
    const persona = this.persona();
    return persona ? detallePersona(persona, this.datos().solicitudes, this.hoy) : null;
  });
  readonly solicitud = computed(() => {
    const panel = this.panel();
    if (!panel || !('idSolicitud' in panel)) return null;
    return this.datos().solicitudes.find((s) => s.id === panel.idSolicitud) ?? null;
  });
  readonly fila = computed(() => {
    const solicitud = this.solicitud();
    return solicitud ? (this.filas().find((f) => f.id === solicitud.id) ?? null) : null;
  });
  readonly revision = computed(() => {
    const solicitud = this.solicitud();
    if (solicitud?.estado !== 'pendiente') return null;
    const persona = this.personaDe(solicitud.idContrato);
    if (!persona) return null;
    const { desde, hasta, id } = solicitud;
    return revisarPara(
      persona,
      { desde, hasta, idSolicitud: id, conAusencia: this.conAusencia() },
      this.datos(),
    );
  });
  readonly comprobante = computed(() => {
    const solicitud = this.solicitud();
    const empresa = this.empresa();
    const persona = solicitud ? this.personaDe(solicitud.idContrato) : null;
    return solicitud && empresa && persona
      ? comprobanteVacaciones(persona, solicitud, this.datos().solicitudes, empresa)
      : null;
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    // `?contrato=` abre a esa persona: al terminar de cargar o con la pantalla ya abierta.
    effect(() => {
      const enlace = this.parametros()?.['contrato'];
      if (!enlace || this.cargando() || this.errorCarga()) return;
      untracked(() => {
        if (this.guardando()) return;
        if (this.personaDe(Number(enlace))) this.verPersona(Number(enlace));
        else this.quitarEnlace();
      });
    });
  }

  ngOnInit(): Promise<void> {
    return this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    await this.leer();
    this.cargando.set(false);
  }

  registrar(ids: readonly number[] = []): void {
    this.guardados.set(new Set());
    this.fallos.set([]);
    this.abrir({ tipo: 'registrar', ids });
  }

  verPersona(idContrato: number): void {
    this.abrir({ tipo: 'persona', idContrato });
  }

  editarDatos(idContrato: number): void {
    this.abrir({ tipo: 'datos', idContrato });
  }

  verFeriados(): void {
    this.abrir({ tipo: 'feriados' });
  }

  verSolicitud(idSolicitud: number): void {
    this.abrir({ tipo: 'solicitud', idSolicitud });
    const solicitud = this.solicitud();
    if (solicitud?.estado === 'pendiente' && this.puedeEditar()) {
      const { desde, hasta, idContrato } = solicitud;
      void this.revisar({ idsContrato: [idContrato], desde, hasta }, idSolicitud);
    }
  }

  async verComprobante(idSolicitud: number): Promise<void> {
    this.abrir({ tipo: 'comprobante', idSolicitud });
    try {
      const empresa = await this.documento.obtenerEmpresaDocumento();
      this.empresa.set({
        razonSocial: empresa.razonSocial,
        rut: empresa.rut,
        firma: empresa.nombreFirmaEmpleador || empresa.representanteLegal,
      });
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorAccion(error, 'preparar el comprobante'));
    }
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.quitarPanel();
  }

  private quitarPanel(): void {
    this.panel.set(null);
    this.quitarEnlace();
  }

  private quitarEnlace(): void {
    if (!this.parametros()?.['contrato']) return;
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { contrato: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Días y cruces con otras ausencias según el servidor, para las fechas que se miran. */
  async revisar(pedido: PedidoRevision, idSolicitud?: number): Promise<void> {
    const turno = ++this.ultimaRevision;
    this.conAusencia.set(new Set());
    try {
      const filas = await this.servicio.revisar(
        pedido.idsContrato,
        pedido.desde,
        pedido.hasta,
        idSolicitud,
      );
      if (turno !== this.ultimaRevision) return;
      this.errorPanel.set('');
      this.conAusencia.set(new Set(filas.filter((f) => f.otraAusencia).map((f) => f.idContrato)));
    } catch (error: unknown) {
      if (turno === this.ultimaRevision) {
        this.errorPanel.set(mensajeErrorAccion(error, 'revisar las fechas'));
      }
    }
  }

  async guardarRegistro(registro: RegistroVacaciones): Promise<void> {
    await this.ejecutar('registrar las vacaciones', async () => {
      const resultados = await this.servicio.registrar(registro);
      const bien = resultados.filter((r) => !r.error).map((r) => r.idContrato);
      const mal = resultados.filter((r) => r.error);
      const panel = this.panel();
      const varias = panel?.tipo === 'registrar' && panel.ids.length > 1;
      if (!varias && mal.length) throw new Error(mal[0].error!);
      this.guardados.update((antes) => new Set([...antes, ...bien]));
      this.fallos.set(
        mal.map((r) => ({
          nombre: this.personaDe(r.idContrato)?.nombre ?? 'Trabajador',
          error: r.error!,
        })),
      );
      await this.leer();
      const aviso = varias
        ? `Vacaciones aprobadas para ${enPersonas(bien.length)}`
        : `Solicitud de ${this.personaDe(bien[0])?.nombre ?? 'la persona'} registrada`;
      if (bien.length) this.avisoBreve.set(aviso);
      if (!mal.length) {
        this.quitarPanel();
        this.pestana.set('solicitudes');
      }
    });
  }

  async aprobar(aprobacion: Aprobacion): Promise<void> {
    await this.responder('aprobar las vacaciones', 'aprobadas', (idSolicitud) =>
      this.servicio.responder({ idSolicitud, aprobar: true, ...aprobacion }),
    );
  }

  async rechazar(motivo: string): Promise<void> {
    await this.responder('rechazar las vacaciones', 'rechazadas', (idSolicitud) =>
      this.servicio.responder({ idSolicitud, aprobar: false, motivo }),
    );
  }

  async anular(motivo: string): Promise<void> {
    const fila = this.fila();
    if (!fila) return;
    await this.ejecutar('anular las vacaciones', async () => {
      await this.servicio.anular(fila.id, motivo);
      await this.leer();
      this.quitarPanel();
      this.avisoBreve.set(`Vacaciones de ${fila.nombre} anuladas`);
    });
  }

  async firmar(): Promise<void> {
    const fila = this.fila();
    if (!fila) return;
    await this.ejecutar('registrar la firma', async () => {
      await this.servicio.firmarComprobante(fila.id, this.hoy);
      await this.leer();
      this.avisoBreve.set(`Comprobante de ${fila.nombre} firmado`);
    });
  }

  imprimir(): void {
    this.imprimiendo.set(this.comprobante());
  }

  async guardarDatos(cambio: CambioDatos): Promise<void> {
    await this.ejecutar('guardar los datos de vacaciones', async () => {
      await this.servicio.guardarDatos(cambio);
      await this.leer();
      this.panel.set({ tipo: 'persona', idContrato: cambio.idContrato });
      this.avisoBreve.set('Datos de vacaciones guardados');
    });
  }

  async guardarFeriado(feriado: NuevoFeriado): Promise<void> {
    await this.ejecutar('guardar el feriado', async () => {
      await this.servicio.guardarFeriado(feriado);
      await this.leer();
      this.feriadosAgregados.update((n) => n + 1);
      this.avisoBreve.set('Feriado guardado');
    });
  }

  async eliminarFeriado(idFeriado: number): Promise<void> {
    await this.ejecutar('eliminar el feriado', async () => {
      await this.servicio.eliminarFeriado(idFeriado);
      await this.leer();
      this.avisoBreve.set('Feriado eliminado');
    });
  }

  private async leer(): Promise<void> {
    try {
      this.datos.set(await this.servicio.cargar(this.hoy));
      this.errorCarga.set('');
    } catch (error: unknown) {
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar las vacaciones'));
    }
  }

  /** Responde y pasa a la siguiente pendiente. */
  private async responder(
    accion: string,
    hecho: string,
    tarea: (idSolicitud: number) => Promise<void>,
  ): Promise<void> {
    const fila = this.fila();
    if (!fila) return;
    let listo = false;
    await this.ejecutar(accion, async () => {
      await tarea(fila.id);
      await this.leer();
      this.avisoBreve.set(`Vacaciones de ${fila.nombre} ${hecho}`);
      listo = true;
    });
    if (!listo) return;
    const siguiente = this.filas().find((f) => f.estado === 'sol' && f.id !== fila.id);
    if (siguiente) {
      const aviso = this.avisoBreve();
      this.verSolicitud(siguiente.id);
      this.avisoBreve.set(aviso);
    } else {
      this.quitarPanel();
    }
  }

  /** Bloquea el panel mientras guarda; si falla, queda abierto con lo escrito y el motivo. */
  private async ejecutar(accion: string, tarea: () => Promise<void>): Promise<void> {
    if (this.guardando() || !this.puedeEditar()) return;
    this.guardando.set(true);
    this.errorPanel.set('');
    this.avisoBreve.set('');
    try {
      await tarea();
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorAccion(error, accion));
    } finally {
      this.guardando.set(false);
    }
  }

  private abrir(panel: PanelAbierto): void {
    this.ultimaRevision++;
    this.conAusencia.set(new Set());
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  private personaDe(idContrato: number) {
    return this.datos().personas.find((p) => p.idContrato === idContrato) ?? null;
  }

  private contextoShell(): ShellPageContext {
    const breadcrumbs = [{ label: 'Personas' }, { label: 'Vacaciones' }];
    if (this.cargando() || this.errorCarga()) return { breadcrumbs };
    const pendiente = this.filas().find((f) => f.estado === 'sol');
    return {
      breadcrumbs,
      aviso: {
        ...avisoVacaciones(this.saldos(), this.filas()),
        ...(pendiente && this.puedeEditar()
          ? {
              accion: { label: 'Responder ahora', ejecutar: () => this.verSolicitud(pendiente.id) },
            }
          : {}),
      },
    };
  }
}
