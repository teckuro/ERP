import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FileStack, Landmark, Printer } from 'lucide-angular';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import {
  DocumentoLiquidacionService,
  type DocumentoLiquidacionEmpresa,
} from '../../../../core/services/documento-liquidacion.service';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { PlanEmpresaStore } from '../../../../core/plan-empresa/plan-empresa.store';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type {
  ShellAviso,
  ShellIcono,
  ShellPageContext,
} from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { ReglaDiasComponent } from '../../../../shared/components/ui/regla-dias/regla-dias.component';
import type { MarcaRegla } from '../../../../shared/components/ui/regla-dias/regla-dias.rules';
import { esPeriodoRemuneracionValido, formatearPeriodo } from '../../../../shared/dominio/periodo';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { naturalezaNominaToLabel } from '../../../nomina-mensual/containers/administrador-nominas-container/utils/admin-nominas-presentacion.util';
import type { NominaLiquidacionResumen } from '../../../nomina-mensual/models/nomina-consolidacion.models';
import type { NominaPeriodoResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import {
  liquidacionEnTramite,
  prepararFilasLiquidacionesInternas,
} from '../../../nomina-mensual/presenters/nomina-liquidaciones-internas.presenter';
import {
  calcularTrabajadoresSinLiquidacion,
  puedeRegenerarDesdePantallaLiquidaciones,
} from '../../../nomina-mensual/rules/nomina-liquidaciones-internas-ui.rules';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import { PreviredExportacionModalComponent } from '../../../previred/components/previred-exportacion-modal/previred-exportacion-modal.component';
import { puedeExportarPreviredNomina } from '../../../previred/rules/previred-exportacion-ui.rules';
import { marcasDeRegla } from '../../../vencimientos/rules/plazos-regla.rules';
import { PlazosService } from '../../../vencimientos/services/plazos.service';
import { HojasImpresionComponent } from '../../components/hojas-impresion/hojas-impresion.component';
import {
  PanelLiquidacionComponent,
  type DetalleLiquidacion,
} from '../../components/panel-liquidacion/panel-liquidacion.component';
import { PanelPagoComponent } from '../../components/panel-pago/panel-pago.component';
import { PanelVersionesComponent } from '../../components/panel-versiones/panel-versiones.component';
import {
  TablaLiquidacionesComponent,
  type NominaDelMes,
  type PedidoLiquidaciones,
} from '../../components/tabla-liquidaciones/tabla-liquidaciones.component';
import type { LiquidacionTrabajador } from '../../models/liquidacion-oficial.model';
import type { PagoAnterior } from '../../rules/pago-anterior.rules';
import type { LiquidacionFila, VistaLiquidaciones } from '../../models/liquidacion-vista.model';
import {
  avisoLiquidaciones,
  elegirNomina,
  mesSinLiquidaciones,
  nominasConLiquidacion,
  plural,
  presentarDocumento,
  presentarLiquidaciones,
  textosConfirmacion,
  versionInicial,
  type ConfirmacionLiquidaciones,
} from '../../presenters/liquidaciones-vista.presenter';
import {
  presentarHistorial,
  type MovimientoLiquidacion,
} from '../../presenters/liquidaciones-revision-historial.presenter';
import {
  diaEnSantiago,
  type DatosPagoLiquidacion,
  type LiquidacionAccionLote,
} from '../../rules/liquidaciones-pago.rules';
import {
  ImpresionLiquidacionesService,
  type HojaLiquidacion,
} from '../../services/impresion-liquidaciones.service';
import { LiquidacionesOficialesService } from '../../services/liquidaciones-oficiales.service';

type PanelAbierto =
  | { tipo: 'liquidacion'; id: number }
  /** `desde`: liquidación desde la que se llegó, para volver a ella. */
  | { tipo: 'pago'; ids: readonly number[]; desde: number | null }
  | { tipo: 'versiones' };

interface Confirmacion {
  accion: ConfirmacionLiquidaciones;
  filas: readonly LiquidacionFila[];
}

type EmpleadoResumen = Pick<EmpleadoListado, 'departamento' | 'cargo' | 'rut'>;

const RUTA = '/remuneraciones/liquidaciones';
const RUTA_NOMINAS = '/remuneraciones/nominas';

@Component({
  selector: 'app-liquidaciones-oficiales-container',
  imports: [
    AvisoBreveComponent,
    HojasImpresionComponent,
    MessageBoxComponent,
    PanelLiquidacionComponent,
    PanelPagoComponent,
    PanelVersionesComponent,
    PreviredExportacionModalComponent,
    ReglaDiasComponent,
    TablaLiquidacionesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './liquidaciones-oficiales-container.html',
  styleUrl: './liquidaciones-oficiales-container.css',
})
export class LiquidacionesOficialesContainer {
  private readonly service = inject(LiquidacionesOficialesService);
  private readonly impresion = inject(ImpresionLiquidacionesService);
  private readonly nominaService = inject(NominaPeriodoService);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly documento = inject(DocumentoLiquidacionService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly plazos = inject(PlazosService);
  readonly plan = inject(PlanEmpresaStore);
  private readonly cambiosMes = inject(CambiosMesService);
  private readonly router = inject(Router);
  private readonly parametrosRuta = toSignal<Record<string, string | undefined>>(
    inject(ActivatedRoute).queryParams,
    { requireSync: true },
  );

  private readonly resumenes = signal<readonly NominaPeriodoResumen[] | null>(null);
  readonly nomina = signal<NominaPeriodoResumen | null>(null);
  private readonly liquidacionesNomina = signal<readonly NominaLiquidacionResumen[]>([]);
  readonly idVersion = signal<number | null>(null);
  private readonly trabajadores = signal<readonly LiquidacionTrabajador[]>([]);
  private readonly pagosAnteriores = signal<ReadonlyMap<number, PagoAnterior>>(new Map());
  private readonly empleados = signal<ReadonlyMap<number, EmpleadoResumen>>(new Map());
  readonly empresa = signal<DocumentoLiquidacionEmpresa>({ razonSocial: '' });

  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly vista = signal<VistaLiquidaciones>('todas');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly confirmacion = signal<Confirmacion | null>(null);
  readonly ocupado = signal(false);
  readonly preparandoImpresion = signal(0);
  readonly errorPanel = signal('');
  readonly errorAccion = signal('');
  readonly avisoBreve = signal('');
  readonly detalle = signal<DetalleLiquidacion | null>(null);
  readonly errorDetalle = signal('');
  readonly historial = signal<readonly MovimientoLiquidacion[] | null>(null);
  readonly errorHistorial = signal('');
  readonly hojas = signal<readonly HojaLiquidacion[]>([]);
  readonly previredAbierto = signal(false);
  /** Descarta respuestas de una nómina o versión que ya no es la que se ve. */
  private carga = 0;
  private ultimaCarga = '';
  private enlaceAbierto: string | null = null;

  readonly nominas = computed(() => nominasConLiquidacion(this.resumenes() ?? []));
  readonly nominasDelMes = computed((): NominaDelMes[] =>
    this.nominas()
      .filter((nomina) => nomina.periodo === this.nomina()?.periodo)
      .map((nomina) => ({
        id: nomina.id,
        etiqueta:
          nomina.naturaleza === 'liquidacion_legal'
            ? 'Nómina del mes'
            : naturalezaNominaToLabel(nomina.naturaleza),
      })),
  );
  readonly vacio = computed(() =>
    this.resumenes() && !this.nomina() && !this.cargando()
      ? mesSinLiquidaciones(this.resumenes() ?? [], this.nominas(), this.periodoActivo.periodoYm())
      : null,
  );
  readonly etiquetaMes = computed(() =>
    formatearPeriodo(this.nomina()?.periodo ?? this.periodoActivo.periodoYm()),
  );
  readonly filas = computed(() =>
    presentarLiquidaciones(this.trabajadores(), this.empleados(), this.pagosAnteriores()),
  );
  readonly versiones = computed(() =>
    prepararFilasLiquidacionesInternas(
      this.liquidacionesNomina(),
      this.nomina()?.estado ?? 'borrador',
    ),
  );
  readonly version = computed(
    () => this.versiones().find((v) => v.idLiquidacionPeriodo === this.idVersion()) ?? null,
  );
  private readonly tienePermiso = computed(
    () => this.permisos.permisosModulos().liquidaciones.editar,
  );
  /** Solo se autoriza y se paga la última versión; las superadas y anuladas quedan de consulta. */
  readonly puedeEscribir = computed(() => {
    const enTramite = liquidacionEnTramite(this.versiones(), this.nomina()?.estado ?? 'borrador');
    return (
      this.tienePermiso() &&
      !!enTramite &&
      enTramite.idLiquidacionPeriodo === this.version()?.idLiquidacionPeriodo
    );
  });
  readonly puedeGenerar = computed(() => {
    const nomina = this.nomina();
    return (
      !!nomina &&
      this.permisos.puedeEscribirNomina() &&
      puedeRegenerarDesdePantallaLiquidaciones(
        nomina.estado,
        nomina.evidenciaCalculo?.calculoVigente ?? false,
      )
    );
  });
  readonly textos = computed(() => {
    const confirmacion = this.confirmacion();
    if (!confirmacion) return null;
    const ultima = Math.max(0, ...this.versiones().map((version) => version.version));
    return textosConfirmacion(confirmacion.accion, confirmacion.filas, ultima + 1);
  });
  readonly panelLiquidacion = computed(() => {
    const panel = this.panel();
    if (panel?.tipo !== 'liquidacion') return null;
    return this.filas().find((fila) => fila.id === panel.id) ?? null;
  });
  readonly conPagoPrevio = signal<readonly string[]>([]);
  readonly panelPago = computed(() => {
    const panel = this.panel();
    if (panel?.tipo !== 'pago') return null;
    const ids = new Set(panel.ids);
    return { filas: this.filas().filter((fila) => ids.has(fila.id)), desde: panel.desde };
  });
  readonly hoy = diaEnSantiago(new Date());
  /** Plazos del calendario; `null` mientras se leen. */
  readonly marcas = signal<readonly MarcaRegla[] | null>(null);
  readonly errorPlazos = signal(false);
  private solicitudPlazos = 0;

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    effect(() => {
      const { liquidacion, nominaPeriodoId } = this.parametrosRuta();
      const pedido = [liquidacion, nominaPeriodoId ?? (liquidacion ? '' : this.mesPedido())].join(
        '|',
      );
      if (pedido === this.ultimaCarga) return;
      this.ultimaCarga = pedido;
      untracked(() => void this.cargar());
    });
    // Un pago o una autorización pueden dejar listo un plazo.
    effect(() => {
      this.cambiosMes.version();
      untracked(() => void this.cargarPlazos());
    });
  }

  /** El calendario es una ayuda: si no se puede leer, se oculta y la pantalla sigue igual. */
  private async cargarPlazos(): Promise<void> {
    const solicitud = ++this.solicitudPlazos;
    try {
      const { vencimientos, hoy, conNomina } = await this.plazos.leer();
      if (solicitud !== this.solicitudPlazos) return;
      this.marcas.set(marcasDeRegla(vencimientos, hoy, conNomina));
      this.errorPlazos.set(false);
    } catch {
      if (solicitud === this.solicitudPlazos) this.errorPlazos.set(true);
    }
  }

  /** El de la URL, si trae uno; si no, el mes de trabajo. */
  private mesPedido(): string {
    const { periodo } = this.parametrosRuta();
    return periodo && esPeriodoRemuneracionValido(periodo)
      ? periodo
      : this.periodoActivo.periodoYm();
  }

  /** Vuelve a pedir la lista de nóminas solo si hace falta: cambiar de mes no la cambia. */
  async cargar(desdeCero = false): Promise<void> {
    const carga = ++this.carga;
    const parametros = this.parametrosRuta();
    this.cargando.set(true);
    this.errorCarga.set('');
    this.panel.set(null);
    this.confirmacion.set(null);
    try {
      this.periodoActivo.setPeriodoYm(this.mesPedido());
      const enlace = parametros['liquidacion'];
      if (!enlace) this.enlaceAbierto = null;
      const idEnlace = enlace && enlace !== this.enlaceAbierto ? Number(enlace) : NaN;
      const [resumenes, ubicacion] = await Promise.all([
        desdeCero || !this.resumenes() ? this.nominaService.listarResumenes() : this.resumenes()!,
        Number.isInteger(idEnlace) ? this.service.ubicarLiquidacion(idEnlace) : null,
      ]);
      if (carga !== this.carga) return;
      this.resumenes.set(resumenes);
      // Al actualizar la lista, un enlace ya abierto sigue en su nómina.
      const pedida =
        ubicacion?.idNomina ??
        parametros['nominaPeriodoId'] ??
        (enlace && enlace === this.enlaceAbierto ? (this.nomina()?.id ?? null) : null);
      const nomina = elegirNomina(this.nominas(), {
        idNomina: pedida,
        periodo: this.mesPedido(),
      });
      const misma = nomina?.id === this.nomina()?.id;
      // Un enlace a otra nómina también cambia el mes de todo el ERP.
      if (nomina) this.periodoActivo.setPeriodoYm(nomina.periodo);
      this.nomina.set(nomina);
      if (!nomina) {
        this.limpiarNomina();
        if (pedida || Number.isInteger(idEnlace)) {
          this.errorCarga.set('Esta nómina no tiene liquidaciones o ya no existe.');
        }
        return;
      }

      const [liquidaciones, empleados, empresa] = await Promise.all([
        this.nominaService.listarLiquidacionesNomina(nomina.id),
        this.cargarEmpleados(desdeCero),
        this.documento.obtenerEmpresaDocumento(nomina.empresaNombre),
      ]);
      if (carga !== this.carga) return;
      this.empleados.set(empleados);
      this.empresa.set(empresa);
      this.liquidacionesNomina.set(liquidaciones);
      const versiones = this.versiones();
      const elegida =
        versiones.find((v) => v.idLiquidacionPeriodo === ubicacion?.idLiquidacionPeriodo) ??
        (misma ? this.version() : null) ??
        versionInicial(versiones);
      await this.cargarVersion(elegida?.idLiquidacionPeriodo ?? null, carga);
      if (carga !== this.carga || !ubicacion) return;
      this.enlaceAbierto = enlace ?? null;
      const fila = this.filas().find((item) => item.id === idEnlace);
      if (fila) this.ver(fila);
    } catch (error: unknown) {
      if (carga !== this.carga) return;
      this.limpiarNomina();
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar las liquidaciones'));
    } finally {
      if (carga === this.carga) this.cargando.set(false);
    }
  }

  private limpiarNomina(): void {
    this.liquidacionesNomina.set([]);
    this.trabajadores.set([]);
    this.pagosAnteriores.set(new Map());
    this.idVersion.set(null);
    this.historial.set(null);
  }

  private async cargarVersion(id: number | null, carga: number): Promise<void> {
    const trabajadores = id == null ? [] : await this.service.listarTrabajadoresLiquidacion(id);
    const versiones = this.liquidacionesNomina();
    const version = versiones.find((v) => v.idLiquidacionPeriodo === id)?.version ?? 0;
    const pagos = await this.service.listarPagosAnteriores(trabajadores, version, versiones);
    if (carga !== this.carga) return;
    this.idVersion.set(id);
    this.pagosAnteriores.set(pagos);
    this.trabajadores.set(trabajadores);
    this.historial.set(null);
  }

  /** Solo aportan el centro de costo y el cargo: si fallan, el listado funciona igual. */
  private async cargarEmpleados(desdeCero: boolean): Promise<ReadonlyMap<number, EmpleadoResumen>> {
    if (this.empleados().size > 0 && !desdeCero) return this.empleados();
    try {
      const empleados = await this.empleadosService.listar();
      return new Map(empleados.map((empleado) => [empleado.id, empleado]));
    } catch {
      return this.empleados();
    }
  }

  private async recargarTrabajadores(): Promise<void> {
    const carga = ++this.carga;
    try {
      await this.cargarVersion(this.idVersion(), carga);
    } catch (error: unknown) {
      if (carga !== this.carga) return;
      // Ya se guardó: se avisa que la lista puede estar atrasada, no que falló el guardado.
      this.errorCarga.set(
        `Se guardó, pero la lista no se actualizó. ${mensajeErrorParaUsuario(error, 'actualizar la lista')}`,
      );
    }
  }

  // --- Navegación -----------------------------------------------------------

  irANomina(nomina: Pick<NominaPeriodoResumen, 'id' | 'periodo'>): void {
    void this.router.navigate([RUTA], {
      queryParams: { periodo: nomina.periodo, nominaPeriodoId: nomina.id },
    });
  }

  cambiarNomina(id: string): void {
    const nomina = this.nominas().find((item) => item.id === id);
    if (nomina) this.irANomina(nomina);
  }

  /** Quita la nómina del enlace anterior y, como en las demás pantallas, no suma pasos a «atrás». */
  irAlMes(periodo: string): void {
    void this.router.navigate([RUTA], { queryParams: { periodo }, replaceUrl: true });
  }

  seguirDesdeVacio(): void {
    const mes = this.vacio()?.mes;
    if (mes) this.irAlMes(mes);
    else this.irANominas();
  }

  irANominas(): void {
    void this.router.navigate([RUTA_NOMINAS]);
  }

  async cambiarVersion(id: number): Promise<void> {
    if (id === this.idVersion()) {
      this.panel.set(null);
      return;
    }
    const carga = ++this.carga;
    this.panel.set(null);
    this.cargando.set(true);
    this.errorCarga.set('');
    try {
      await this.cargarVersion(id, carga);
    } catch (error: unknown) {
      if (carga === this.carga) {
        this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar la versión'));
      }
    } finally {
      if (carga === this.carga) this.cargando.set(false);
    }
  }

  // --- Paneles --------------------------------------------------------------

  private abrir(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  cerrarPanel(): void {
    if (!this.ocupado()) this.panel.set(null);
  }

  ver(fila: LiquidacionFila): void {
    this.abrir({ tipo: 'liquidacion', id: fila.id });
    this.detalle.set(null);
    void this.cargarDetalle(fila.id);
  }

  volverALiquidacion(id: number): void {
    this.abrir({ tipo: 'liquidacion', id });
  }

  async cargarDetalle(id: number): Promise<void> {
    this.errorDetalle.set('');
    const sigueAbierta = () => this.panelLiquidacion()?.id === id;
    try {
      const [conceptos, { eventos, emisiones }] = await Promise.all([
        this.service.obtenerDetalleTrabajador(id),
        this.service.consultarHistorialRevisionTrabajador(id),
      ]);
      const fila = this.panelLiquidacion();
      if (!fila || !sigueAbierta()) return;
      this.detalle.set({
        documento: presentarDocumento(conceptos, fila),
        movimientos: presentarHistorial({ eventos, emisiones, trabajadores: [fila.liquidacion] }),
      });
    } catch (error: unknown) {
      if (sigueAbierta()) {
        this.errorDetalle.set(mensajeErrorParaUsuario(error, 'cargar la liquidación'));
      }
    }
  }

  verVersiones(): void {
    this.historial.set(null);
    this.abrir({ tipo: 'versiones' });
  }

  async cargarHistorial(): Promise<void> {
    const id = this.idVersion();
    this.errorHistorial.set('');
    if (id == null) {
      this.historial.set([]);
      return;
    }
    try {
      const historial = await this.service.consultarHistorialRevisionPeriodo(id);
      if (this.idVersion() === id) this.historial.set(presentarHistorial(historial));
    } catch (error: unknown) {
      this.errorHistorial.set(mensajeErrorParaUsuario(error, 'cargar el historial'));
    }
  }

  // --- Acciones -------------------------------------------------------------

  pedir({ accion, filas }: PedidoLiquidaciones): void {
    if (this.ocupado() || filas.length === 0) return;
    this.errorPanel.set('');
    this.avisoBreve.set('');
    switch (accion) {
      case 'registrar_pago':
        this.abrir({
          tipo: 'pago',
          ids: filas.map((fila) => fila.id),
          desde: this.panelLiquidacion()?.id ?? null,
        });
        void this.revisarPagosPrevios(filas);
        return;
      case 'rectificar_nomina':
        void this.router.navigate([RUTA_NOMINAS], {
          queryParams: { rectificar: this.nomina()?.id },
        });
        return;
      default:
        this.confirmacion.set({ accion, filas });
    }
  }

  private async revisarPagosPrevios(filas: readonly LiquidacionFila[]): Promise<void> {
    this.conPagoPrevio.set([]);
    try {
      const previos = await this.service.listarConPagoPrevio(filas.map((fila) => fila.id));
      this.conPagoPrevio.set(
        filas.filter((fila) => previos.includes(fila.id)).map((fila) => fila.nombre),
      );
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, 'revisar los pagos anteriores'));
    }
  }

  pedirGenerar(): void {
    if (this.puedeGenerar()) this.confirmacion.set({ accion: 'generar', filas: [] });
  }

  async confirmar(): Promise<void> {
    const confirmacion = this.confirmacion();
    if (!confirmacion || this.ocupado()) return;
    const { accion, filas } = confirmacion;
    this.confirmacion.set(null);
    switch (accion) {
      case 'autorizar':
        return this.aplicarLote('autorizar', filas);
      case 'enviar_documento':
        return this.cambiarEstado(filas[0], 'documento_enviado', accion, 'Marcada como entregada');
      case 'solicitar_rectificacion':
        return this.cambiarEstado(
          filas[0],
          'rectificacion_solicitada',
          accion,
          'Rectificación solicitada',
        );
      case 'imprimir':
        return this.imprimir(filas);
      case 'generar':
        return this.generar();
    }
  }

  registrarPago(pago: DatosPagoLiquidacion): Promise<void> {
    return this.aplicarLote('registrar_pago', this.panelPago()?.filas ?? [], pago);
  }

  private aplicarLote(
    accion: LiquidacionAccionLote,
    filas: readonly LiquidacionFila[],
    pago?: DatosPagoLiquidacion,
  ): Promise<void> {
    return this.conBloqueo('guardar el cambio', async () => {
      const { aceptadas, rechazadas } = await this.service.aplicarAccionLote(
        filas.map((fila) => fila.id),
        accion,
        pago,
      );
      if (aceptadas.length > 0) await this.recargarTrabajadores();
      if (rechazadas.length > 0) {
        const nombre = filas.find((fila) => fila.id === rechazadas[0].id)?.nombre;
        this.mostrarError(
          filas.length === 1
            ? rechazadas[0].motivo
            : `Se ${accion === 'autorizar' ? 'autorizaron' : 'registraron'} ${aceptadas.length} de ${filas.length}. ${nombre}: ${rechazadas[0].motivo}`,
        );
        return;
      }
      this.volverAlOrigen();
      this.avisoBreve.set(
        accion === 'autorizar'
          ? plural(aceptadas.length, 'liquidación autorizada', 'liquidaciones autorizadas')
          : plural(aceptadas.length, 'pago registrado', 'pagos registrados'),
      );
    });
  }

  private cambiarEstado(
    fila: LiquidacionFila,
    estado: 'documento_enviado' | 'rectificacion_solicitada',
    accion: 'enviar_documento' | 'solicitar_rectificacion',
    exito: string,
  ): Promise<void> {
    return this.conBloqueo('guardar el cambio', async () => {
      await this.service.guardarEstadoRevisionTrabajador(fila.id, estado, accion);
      await this.recargarTrabajadores();
      this.volverAlOrigen();
      this.avisoBreve.set(exito);
    });
  }

  /** Del pago se vuelve a la liquidación desde la que se registró, ya actualizada. */
  private volverAlOrigen(): void {
    const panel = this.panel();
    const id =
      panel?.tipo === 'pago' ? panel.desde : panel?.tipo === 'liquidacion' ? panel.id : null;
    if (id == null) {
      this.panel.set(null);
      return;
    }
    this.panel.set({ tipo: 'liquidacion', id });
    void this.cargarDetalle(id);
  }

  private async imprimir(filas: readonly LiquidacionFila[]): Promise<void> {
    const nomina = this.nomina();
    if (!nomina) return;
    this.preparandoImpresion.set(filas.length);
    await this.conBloqueo('preparar la impresión', async () => {
      const { hojas, fallos } = await this.impresion.preparar(filas, nomina);
      this.hojas.set(hojas);
      if (fallos.length > 0) {
        const [primero] = fallos;
        this.mostrarError(
          filas.length === 1
            ? primero.motivo
            : `No se ${fallos.length === 1 ? 'incluyó' : 'incluyeron'} ${fallos.length} de ${filas.length}. ${primero.nombre}: ${primero.motivo}`,
        );
      }
    });
    this.preparandoImpresion.set(0);
  }

  terminarImpresion(): void {
    this.hojas.set([]);
    const abierta = this.panelLiquidacion();
    if (abierta) void this.cargarDetalle(abierta.id);
  }

  private generar(): Promise<void> {
    const nomina = this.nomina();
    if (!nomina) return Promise.resolve();
    return this.conBloqueo('generar las liquidaciones', async () => {
      const nueva = await this.nominaService.generarLiquidacionesNomina(nomina.id);
      this.idVersion.set(null);
      await this.cargar(true);
      this.avisoBreve.set(`Versión ${nueva.version} generada`);
    });
  }

  private async conBloqueo(accion: string, tarea: () => Promise<void>): Promise<void> {
    if (this.ocupado()) return;
    this.errorPanel.set('');
    this.ocupado.set(true);
    try {
      await tarea();
    } catch (error: unknown) {
      this.mostrarError(mensajeErrorParaUsuario(error, accion));
    } finally {
      this.ocupado.set(false);
      this.cambiosMes.avisar();
    }
  }

  /** En el panel si hay uno abierto; si no, en una ventana, porque la grilla sigue sirviendo. */
  private mostrarError(mensaje: string): void {
    if (this.panel()) this.errorPanel.set(mensaje);
    else this.errorAccion.set(mensaje);
  }

  // --- Cabecera -------------------------------------------------------------

  private contextoShell(): ShellPageContext {
    const mes = mesDeTrabajo(this.periodoActivo, this.ocupado(), (ym) => this.irAlMes(ym));
    return {
      breadcrumbs: [
        { label: 'Proceso del mes', path: RUTA_NOMINAS },
        { label: 'Liquidaciones' },
        { label: mes.etiqueta },
      ],
      mes,
      iconos: this.iconosShell(),
      aviso: this.avisoShell(),
    };
  }

  private iconosShell(): ShellIcono[] {
    const nomina = this.nomina();
    if (!nomina || this.cargando()) return [];
    const hay = this.filas().length > 0;
    return [
      ...(hay
        ? [
            {
              id: 'imprimir-todas',
              label: 'Imprimir todas',
              icono: Printer,
              ejecutar: () => this.pedir({ accion: 'imprimir', filas: this.filas() }),
            },
          ]
        : []),
      {
        id: 'versiones',
        label: 'Versiones e historial',
        icono: FileStack,
        ejecutar: () => this.verVersiones(),
      },
      ...(hay && puedeExportarPreviredNomina(nomina)
        ? [
            {
              id: 'previred',
              label: 'Descargar archivo Previred',
              icono: Landmark,
              ejecutar: () => this.previredAbierto.set(true),
            },
          ]
        : []),
    ];
  }

  private avisoShell(): ShellAviso | null | undefined {
    if (this.cargando() || this.errorCarga() || !this.nomina()) return undefined;
    const version = this.version();
    const vigente = versionInicial(this.versiones());
    if (version && vigente && version !== vigente) {
      return {
        contexto: `Versión ${version.version}, solo consulta`,
        titulo: 'Está viendo una versión superada',
        detalle: `La que vale es la versión ${vigente.version}.`,
        cantidad: 1,
        accion: {
          label: `Ver la versión ${vigente.version}`,
          ejecutar: () => void this.cambiarVersion(vigente.idLiquidacionPeriodo),
        },
      };
    }
    if (this.puedeGenerar()) {
      return {
        contexto: 'Nómina reabierta',
        titulo: 'Falta generar la versión nueva de las liquidaciones',
        cantidad: 1,
        accion: { label: 'Generar versión nueva', ejecutar: () => this.pedirGenerar() },
      };
    }
    const aviso = avisoLiquidaciones(this.filas(), {
      sinLiquidacion: calcularTrabajadoresSinLiquidacion(
        this.nomina()?.totalTrabajadores ?? 0,
        version?.totalTrabajadores,
        { hayLotesMaterializados: this.versiones().length > 0 },
      ),
      puedeEscribir: this.puedeEscribir(),
    });
    if (!aviso) return null;
    const { accion, ...textos } = aviso;
    return {
      ...textos,
      accion: accion
        ? {
            label: accion.label,
            ejecutar: () => this.pedir({ accion: accion.tipo, filas: accion.filas }),
          }
        : undefined,
    };
  }
}
