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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import {
  mensajeErrorAccion,
  mensajeErrorParaUsuario,
} from '../../../../core/errors/erp-supabase-user-message';
import { DocumentoLiquidacionService } from '../../../../core/services/documento-liquidacion.service';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellPageContext } from '../../../../layout/shell-page-context.service';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { HojaFiniquitoComponent } from '../../components/hoja-finiquito/hoja-finiquito.component';
import { PanelFiniquitoComponent } from '../../components/panel-finiquito/panel-finiquito.component';
import { PanelFormularioComponent } from '../../components/panel-formulario/panel-formulario.component';
import { PanelRegistroComponent } from '../../components/panel-registro/panel-registro.component';
import {
  TablaFiniquitosComponent,
  type PestanaFiniquitos,
} from '../../components/tabla-finiquitos/tabla-finiquitos.component';
import type {
  Comprobaciones,
  Consulta,
  ContextoCalculo,
  DatosFiniquitos,
  Finiquito,
  Firma,
  GuardarFiniquito,
  Pago,
} from '../../models/finiquito.model';
import {
  avisoFiniquitos,
  documentoFiniquito,
  filasFiniquito,
  historialFiniquito,
  type Documento,
  type EmpresaDocumento,
  type LineaHistorial,
} from '../../presenters/finiquitos-vista.presenter';
import { FiniquitosService } from '../../services/finiquitos.service';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

type PanelAbierto =
  | { tipo: 'nuevo'; idContrato: number | null }
  | { tipo: 'sin-finiquito'; idContrato: number }
  | { tipo: 'ver' | 'editar' | 'firma' | 'pago'; id: number };

const SIN_DATOS: DatosFiniquitos = { finiquitos: [], candidatos: [] };

/** Finiquitos: cálculo, aprobación, firma y pago. */
@Component({
  selector: 'app-finiquitos-container',
  imports: [
    IconoAccionComponent,
    AvisoBreveComponent,
    HojaFiniquitoComponent,
    PanelFiniquitoComponent,
    PanelFormularioComponent,
    PanelLateralComponent,
    PanelRegistroComponent,
    RouterLink,
    TablaFiniquitosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finiquitos-container.html',
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './finiquitos-container.css',
  ],
})
export class FiniquitosContainer implements OnInit {
  private readonly servicio = inject(FiniquitosService);
  private readonly documentos = inject(DocumentoLiquidacionService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly parametros = toSignal<Record<string, string | undefined>>(this.ruta.queryParams);

  readonly hoy = hoyEnSantiago(new Date());
  private comprobacionesEnCurso: Promise<void> = Promise.resolve();

  readonly datos = signal<DatosFiniquitos>(SIN_DATOS);
  readonly pestana = signal<PestanaFiniquitos>('todos');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly errorCarga = signal('');
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly contexto = signal<ContextoCalculo | null>(null);
  readonly errorContexto = signal('');
  readonly historial = signal<LineaHistorial[] | null>(null);
  readonly errorHistorial = signal('');
  readonly empresa = signal<EmpresaDocumento | null>(null);
  readonly errorEmpresa = signal('');
  readonly imprimiendo = signal<Documento | null>(null);
  /** Solo la respuesta del último pedido sirve. */
  private ultimaConsulta = 0;
  private ultimoHistorial = 0;

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().empleados.editar);
  readonly filas = computed(() => filasFiniquito(this.datos().finiquitos, this.hoy));
  readonly finiquito = computed(() => {
    const panel = this.panel();
    return panel && 'id' in panel ? this.finiquitoDe(panel.id) : null;
  });

  /** Ficha de la persona del enlace sin finiquito. */
  readonly ficha = computed((): (string | number)[] => {
    const panel = this.panel();
    if (panel?.tipo !== 'sin-finiquito') return ['/empleados'];
    const persona = this.datos().candidatos.find((t) => t.idContrato === panel.idContrato);
    return persona ? ['/empleados', persona.idPersona] : ['/empleados'];
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    // `?contrato=` abre su finiquito o el formulario con esa persona.
    effect(() => {
      const enlace = Number(this.parametros()?.['contrato']);
      if (!enlace || this.cargando() || this.errorCarga()) return;
      untracked(() => this.abrirContrato(enlace));
    });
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

  nuevo(idContrato: number | null = null): void {
    if (!this.puedeEditar()) return;
    this.abrir({ tipo: 'nuevo', idContrato });
  }

  ver(id: number): void {
    this.abrir({ tipo: 'ver', id });
    void this.leerHistorial(id);
    void this.leerEmpresa();
  }

  editar(id: number): void {
    this.abrir({ tipo: 'editar', id });
  }

  registrar(tipo: 'firma' | 'pago', id: number): void {
    this.abrir({ tipo, id });
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.quitarPanel();
  }

  async consultar(consulta: Consulta): Promise<void> {
    const trabajador =
      this.finiquito()?.trabajador ??
      this.datos().candidatos.find((t) => t.idContrato === consulta.idContrato);
    if (!trabajador) return;
    const turno = ++this.ultimaConsulta;
    this.errorContexto.set('');
    try {
      const { liquidaciones, licencias } = this.permisos.permisosModulos();
      const contexto = await this.servicio.contexto(trabajador, consulta, {
        liquidaciones: liquidaciones.ver,
        licencias: licencias.ver,
      });
      if (turno === this.ultimaConsulta) this.contexto.set(contexto);
    } catch (error: unknown) {
      if (turno === this.ultimaConsulta) {
        this.errorContexto.set(mensajeErrorParaUsuario(error, 'calcular el finiquito'));
      }
    }
  }

  async guardar(pedido: GuardarFiniquito): Promise<void> {
    const contexto = this.contexto();
    const bien = await this.ejecutar('guardar el finiquito', async () => {
      const id = await this.servicio.guardar(pedido);
      await this.leer();
      this.avisoBreve.set(pedido.id === null ? 'Finiquito creado' : 'Finiquito recalculado');
      this.mostrar(id);
    });
    // Si la base rechazó el cálculo, se vuelven a leer los datos.
    if (!bien && contexto) void this.consultar(contexto);
  }

  /** Se marca al instante y se guarda en orden: esperar cada una hacía perder los clics seguidos. */
  comprobar(comprobaciones: Comprobaciones): Promise<void> {
    const finiquito = this.finiquito();
    if (!finiquito || this.guardando() || !this.puedeEditar()) return Promise.resolve();
    const { id } = finiquito;
    this.errorPanel.set('');
    this.datos.update((datos) => ({
      ...datos,
      finiquitos: datos.finiquitos.map((f) => (f.id === id ? { ...f, ...comprobaciones } : f)),
    }));
    this.comprobacionesEnCurso = this.comprobacionesEnCurso.then(async () => {
      try {
        await this.servicio.comprobar(id, comprobaciones);
        if (this.finiquito()?.id === id) void this.leerHistorial(id);
      } catch (error: unknown) {
        this.errorPanel.set(mensajeErrorAccion(error, 'guardar la comprobación'));
        await this.leer();
      }
    });
    return this.comprobacionesEnCurso;
  }

  async aprobar(): Promise<void> {
    const bien = await this.sobre('aprobar el finiquito', 'aprobado', (f) =>
      this.servicio.aprobar(f.id, f.total),
    );
    // Si la base lo rechazó, se muestra lo que hay ahora.
    if (!bien) await this.leer();
  }

  async devolver(): Promise<void> {
    await this.sobre('volver a revisión', 'en revisión', (f) => this.servicio.devolver(f.id));
  }

  async anular(motivo: string): Promise<void> {
    await this.sobre('anular el finiquito', 'anulado', (f) => this.servicio.anular(f.id, motivo));
  }

  async firmar(firma: Firma): Promise<void> {
    const recibo = firma.ante === 'recibo';
    await this.sobre(
      recibo ? 'registrar el recibo' : 'registrar la firma',
      recibo ? 'con recibo registrado' : 'firmado',
      (f) => this.servicio.firmar(f.id, firma),
    );
  }

  async pagar(pago: Pago): Promise<void> {
    await this.sobre('registrar el pago', 'pagado', (f) => this.servicio.pagar(f.id, pago));
  }

  async eliminar(): Promise<void> {
    const finiquito = this.finiquito();
    if (!finiquito) return;
    await this.ejecutar('eliminar el finiquito', async () => {
      await this.servicio.eliminar(finiquito.id);
      await this.leer();
      this.quitarPanel();
      this.avisoBreve.set(`Finiquito de ${finiquito.trabajador.nombre} eliminado`);
    });
  }

  imprimir(): void {
    const finiquito = this.finiquito();
    const empresa = this.empresa();
    if (finiquito && empresa) this.imprimiendo.set(documentoFiniquito(finiquito, empresa));
  }

  /** Cambia el estado y vuelve al detalle. */
  private async sobre(
    accion: string,
    hecho: string,
    tarea: (finiquito: Finiquito) => Promise<void>,
  ): Promise<boolean> {
    const finiquito = this.finiquito();
    if (!finiquito) return false;
    return this.ejecutar(accion, async () => {
      await tarea(finiquito);
      await this.leer();
      if (this.panel()?.tipo === 'ver') void this.leerHistorial(finiquito.id);
      else this.mostrar(finiquito.id);
      if (hecho) this.avisoBreve.set(`Finiquito de ${finiquito.trabajador.nombre} ${hecho}`);
    });
  }

  /** Abre el detalle sin borrar el aviso de lo recién hecho. */
  private mostrar(id: number): void {
    const aviso = this.avisoBreve();
    this.ver(id);
    this.avisoBreve.set(aviso);
  }

  private abrirContrato(idContrato: number): void {
    if (this.guardando()) return;
    const vivo = this.datos().finiquitos.find(
      (f) => f.idContrato === idContrato && f.estado !== 'anulado',
    );
    if (vivo) this.ver(vivo.id);
    else if (!this.puedeEditar()) this.abrir({ tipo: 'sin-finiquito', idContrato });
    else if (this.datos().candidatos.some((t) => t.idContrato === idContrato)) {
      this.nuevo(idContrato);
    } else {
      this.quitarEnlace();
    }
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

  private abrir(panel: PanelAbierto): void {
    this.ultimaConsulta++;
    this.contexto.set(null);
    this.errorContexto.set('');
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  private async leer(): Promise<void> {
    try {
      this.datos.set(await this.servicio.cargar(this.hoy));
      this.errorCarga.set('');
    } catch (error: unknown) {
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los finiquitos'));
    }
  }

  private async leerHistorial(id: number): Promise<void> {
    const turno = ++this.ultimoHistorial;
    this.historial.set(null);
    this.errorHistorial.set('');
    try {
      const eventos = await this.servicio.historial(id);
      if (turno === this.ultimoHistorial)
        this.historial.set(historialFiniquito(eventos, this.finiquitoDe(id)?.causal));
    } catch (error: unknown) {
      if (turno === this.ultimoHistorial) {
        this.errorHistorial.set(mensajeErrorParaUsuario(error, 'cargar el historial'));
      }
    }
  }

  private async leerEmpresa(): Promise<void> {
    if (this.empresa()) return;
    this.errorEmpresa.set('');
    try {
      const empresa = await this.documentos.obtenerEmpresaDocumento();
      this.empresa.set({
        razonSocial: empresa.razonSocial,
        rut: empresa.rut ?? '',
        firma: empresa.nombreFirmaEmpleador || empresa.representanteLegal || '',
      });
    } catch (error: unknown) {
      this.errorEmpresa.set(mensajeErrorParaUsuario(error, 'preparar el documento'));
    }
  }

  /** Bloquea el panel mientras guarda; si falla, queda abierto con lo escrito y el motivo. */
  private async ejecutar(accion: string, tarea: () => Promise<void>): Promise<boolean> {
    if (this.guardando() || !this.puedeEditar()) return false;
    this.guardando.set(true);
    this.errorPanel.set('');
    this.avisoBreve.set('');
    try {
      await this.comprobacionesEnCurso;
      await tarea();
      return true;
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorAccion(error, accion));
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  private finiquitoDe(id: number): Finiquito | null {
    return this.datos().finiquitos.find((f) => f.id === id) ?? null;
  }

  private contextoShell(): ShellPageContext {
    const breadcrumbs = [{ label: 'Personas' }, { label: 'Finiquitos' }];
    if (this.cargando() || this.errorCarga()) return { breadcrumbs };
    const { aviso, urgente } = avisoFiniquitos(this.datos().finiquitos);
    return {
      breadcrumbs,
      aviso: {
        ...aviso,
        ...(urgente
          ? { accion: { label: 'Ver finiquito', ejecutar: () => this.ver(urgente.id) } }
          : {}),
      },
    };
  }
}
