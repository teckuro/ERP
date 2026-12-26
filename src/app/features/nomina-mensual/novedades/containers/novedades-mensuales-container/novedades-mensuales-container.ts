import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService } from '../../../../../core/auth/auth.service';
import { ErpPermisosRemuneracionesService } from '../../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../../core/errors/erp-supabase-user-message';
import { CambiosMesService } from '../../../../../core/services/cambios-mes.service';
import {
  PeriodoActivoService,
  primerDiaSqlDesdeYm,
} from '../../../../../core/services/periodo-activo.service';
import { mesDeTrabajo } from '../../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../../layout/shell-page-context.binding';
import type {
  ShellAviso,
  ShellPageContext,
} from '../../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import type { EmpleadoListado } from '../../../../empleados/models/empleado-listado.model';
import { EmpleadosService } from '../../../../empleados/services/empleados.service';
import type {
  ConceptoListado,
  ContratoResumenPersona,
  HaberDescuentoAsignacionPrevalidacionMensualFila,
} from '../../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import { HaberesDescuentosService } from '../../../../haberes-descuentos/services/haberes-descuentos.service';
import { ParametrosGeneralesService } from '../../../../parametros-generales/services/parametros-generales.service';
import {
  buildNominaFlowReturnUrl,
  debeRehidratarDesdeFlowQuery,
  idPersonaDesdeFlowQuery,
  periodoYmDesdeFlowQuery,
} from '../../../rules/proceso-mensual-flow-nav.rules';
import {
  PanelDetalleMovimientoComponent,
  type DecisionMovimiento,
} from '../../components/panel-detalle-movimiento/panel-detalle-movimiento.component';
import { PanelImportarMovimientosComponent } from '../../components/panel-importar-movimientos/panel-importar-movimientos.component';
import { PanelRegistroMovimientoComponent } from '../../components/panel-registro-movimiento/panel-registro-movimiento.component';
import { PanelTrabajadorMovimientosComponent } from '../../components/panel-trabajador-movimientos/panel-trabajador-movimientos.component';
import { TablaMovimientosComponent } from '../../components/tabla-movimientos/tabla-movimientos.component';
import type {
  FormularioMovimiento,
  MovimientoVista,
  PersonaMovimientos,
  TipoMovimientoVista,
  ValoresPeriodoMovimientos,
  VistaMovimientos,
} from '../../models/movimiento-vista.model';
import type { NovedadMensual } from '../../models/novedad-mensual.model';
import { avisoMovimientos, textoGuardado } from '../../presenters/movimientos-avisos.presenter';
import {
  presentarMovimientos,
  presentarPersonas,
  presentarTrabajadores,
} from '../../presenters/movimientos-vista.presenter';
import type { FilaImportable } from '../../rules/movimientos-importacion.rules';
import { NovedadesMensualesService } from '../../services/novedades-mensuales.service';
import {
  RegistroMovimientosService,
  type FalloRegistro,
} from '../../services/registro-movimientos.service';

/** Panel abierto. `idPersona` recuerda desde qué trabajador se llegó, para volver a él. */
type PanelAbierto =
  | { tipo: 'trabajador'; idPersona: number }
  | { tipo: 'detalle'; clave: string; idPersona: number | null }
  | { tipo: 'registro'; personas: readonly number[]; idPersona: number | null }
  | { tipo: 'edicion'; movimiento: MovimientoVista; idPersona: number | null }
  | { tipo: 'importar' };

const SIN_VALORES: ValoresPeriodoMovimientos = { uf: null, utm: null };

const TIPO_POR_VISTA: Readonly<Record<VistaMovimientos, TipoMovimientoVista>> = {
  trabajador: 'mes',
  mes: 'mes',
  repiten: 'repite',
  ausencias: 'ausencia',
};

@Component({
  selector: 'app-novedades-mensuales-container',
  imports: [
    AvisoBreveComponent,
    PanelDetalleMovimientoComponent,
    PanelImportarMovimientosComponent,
    PanelRegistroMovimientoComponent,
    PanelTrabajadorMovimientosComponent,
    TablaMovimientosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './novedades-mensuales-container.html',
  styleUrl: './novedades-mensuales-container.css',
})
export class NovedadesMensualesContainer {
  private readonly novedadesService = inject(NovedadesMensualesService);
  private readonly registro = inject(RegistroMovimientosService);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly haberesDescuentosService = inject(HaberesDescuentosService);
  private readonly parametrosService = inject(ParametrosGeneralesService);
  private readonly auth = inject(AuthService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly cambiosMes = inject(CambiosMesService);
  private readonly router = inject(Router);
  private readonly parametrosRuta = toSignal<Record<string, string | undefined>>(
    inject(ActivatedRoute).queryParams,
    { requireSync: true },
  );

  readonly puedeEscribir = computed(() => this.permisos.permisosModulos().movimientos.editar);
  readonly periodo = this.periodoActivo.periodoYm;

  private readonly empleados = signal<readonly EmpleadoListado[]>([]);
  readonly conceptos = signal<readonly ConceptoListado[]>([]);
  private readonly novedades = signal<readonly NovedadMensual[]>([]);
  private readonly asignaciones = signal<
    readonly HaberDescuentoAsignacionPrevalidacionMensualFila[]
  >([]);
  private readonly valores = signal<ValoresPeriodoMovimientos>(SIN_VALORES);
  readonly contratos = signal<readonly ContratoResumenPersona[]>([]);

  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly vista = signal<VistaMovimientos>('trabajador');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly guardando = signal(false);
  readonly errorPanel = signal('');
  readonly fallos = signal<readonly FalloRegistro[]>([]);
  readonly avisoBreve = signal('');
  /** Descarta respuestas de un período que ya no es el que se ve. */
  private carga = 0;
  private personaDeRutaAbierta = false;

  readonly personas = computed(() => presentarPersonas(this.empleados()));
  readonly movimientos = computed(() =>
    presentarMovimientos({
      periodo: this.periodo(),
      empleados: this.empleados(),
      conceptos: this.conceptos(),
      novedades: this.novedades(),
      asignaciones: this.asignaciones(),
      valores: this.valores(),
    }),
  );
  readonly trabajadores = computed(() =>
    presentarTrabajadores(this.personas(), this.movimientos()),
  );
  readonly tipoInicial = computed(() => TIPO_POR_VISTA[this.vista()]);
  readonly fuentesImportacion = computed(() => ({
    personas: this.personas(),
    conceptos: this.conceptos(),
    movimientos: this.movimientos(),
  }));
  readonly rutaNomina = computed(() => {
    const parametros = this.parametrosRuta();
    if (!debeRehidratarDesdeFlowQuery(parametros)) return null;
    return buildNominaFlowReturnUrl(
      periodoYmDesdeFlowQuery(parametros) ?? this.periodo(),
      idPersonaDesdeFlowQuery(parametros) ?? undefined,
    );
  });

  readonly panelTrabajador = computed(() => {
    const panel = this.panel();
    if (panel?.tipo !== 'trabajador') return null;
    const persona = this.personas().find((item) => item.idPersona === panel.idPersona);
    if (!persona) return null;
    return {
      persona,
      movimientos: this.movimientos().filter((m) => m.idPersona === panel.idPersona),
    };
  });
  readonly panelDetalle = computed(() => {
    const panel = this.panel();
    if (panel?.tipo !== 'detalle') return null;
    return this.movimientos().find((movimiento) => movimiento.clave === panel.clave) ?? null;
  });
  readonly panelRegistro = computed(() => {
    const panel = this.panel();
    if (panel?.tipo === 'registro') {
      return { personas: panel.personas, movimiento: null, conVolver: panel.idPersona != null };
    }
    return panel?.tipo === 'edicion'
      ? { personas: [], movimiento: panel.movimiento, conVolver: true }
      : null;
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());

    effect(() => {
      const periodo = periodoYmDesdeFlowQuery(this.parametrosRuta());
      if (periodo) untracked(() => this.periodoActivo.setPeriodoYm(periodo));
    });

    effect(() => {
      this.periodo();
      untracked(() => {
        this.panel.set(null);
        void this.cargar();
      });
    });
  }

  async cargar(): Promise<void> {
    const carga = ++this.carga;
    const periodo = this.periodo();
    this.cargando.set(true);
    this.errorCarga.set('');
    try {
      const [empleados, conceptos, novedades, asignaciones, valores] = await Promise.all([
        this.empleadosService.listarParaNomina(periodo),
        this.haberesDescuentosService.listarConceptos(
          new Date(`${primerDiaSqlDesdeYm(periodo)}T00:00:00`),
        ),
        this.novedadesService.listarNovedadesPeriodo(periodo),
        this.haberesDescuentosService.listarAsignacionesParaPrevalidacionMensual(periodo),
        this.cargarValores(periodo),
      ]);
      if (carga !== this.carga) return;
      this.empleados.set(empleados);
      this.conceptos.set(conceptos);
      this.novedades.set(novedades);
      this.asignaciones.set(asignaciones);
      this.valores.set(valores);
      this.abrirPersonaDeRuta();
    } catch (error: unknown) {
      if (carga !== this.carga) return;
      this.novedades.set([]);
      this.asignaciones.set([]);
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los movimientos'));
    } finally {
      if (carga === this.carga) this.cargando.set(false);
    }
  }

  /** Solo sirven para estimar en pesos: si fallan, la pantalla funciona igual. */
  private async cargarValores(periodo: string): Promise<ValoresPeriodoMovimientos> {
    try {
      const [parametros] = await this.parametrosService.listar({ periodo });
      return { uf: parametros?.uf ?? null, utm: parametros?.utm ?? null };
    } catch {
      return SIN_VALORES;
    }
  }

  private async recargarMovimientos(): Promise<void> {
    const carga = ++this.carga;
    const periodo = this.periodo();
    try {
      const [novedades, asignaciones] = await Promise.all([
        this.novedadesService.listarNovedadesPeriodo(periodo),
        this.haberesDescuentosService.listarAsignacionesParaPrevalidacionMensual(periodo),
      ]);
      if (carga !== this.carga) return;
      this.novedades.set(novedades);
      this.asignaciones.set(asignaciones);
    } catch (error: unknown) {
      if (carga !== this.carga) return;
      // Ya se guardó: se avisa que la lista puede estar atrasada, no que falló el guardado.
      this.errorCarga.set(
        `Se guardó, pero la lista no se actualizó. ${mensajeErrorParaUsuario(error, 'actualizar la lista')}`,
      );
    }
  }

  /** Desde la nómina se llega con una persona: se abre su panel una sola vez. */
  private abrirPersonaDeRuta(): void {
    const idPersona = idPersonaDesdeFlowQuery(this.parametrosRuta());
    if (idPersona == null || this.personaDeRutaAbierta) return;
    this.personaDeRutaAbierta = true;
    this.verTrabajador(idPersona);
  }

  verTrabajador(idPersona: number): void {
    this.abrir({ tipo: 'trabajador', idPersona });
  }

  verMovimiento(movimiento: MovimientoVista, desdePersona = false): void {
    this.abrir({
      tipo: 'detalle',
      clave: movimiento.clave,
      idPersona: desdePersona ? movimiento.idPersona : null,
    });
  }

  registrar(personas: readonly number[], desdePersona = false): void {
    this.abrir({ tipo: 'registro', personas, idPersona: desdePersona ? personas[0] : null });
  }

  editar(movimiento: MovimientoVista): void {
    const panel = this.panel();
    this.abrir({
      tipo: 'edicion',
      movimiento,
      idPersona: panel?.tipo === 'detalle' ? panel.idPersona : null,
    });
  }

  importar(): void {
    this.abrir({ tipo: 'importar' });
  }

  private abrir(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.fallos.set([]);
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  /** Un paso atrás: de editar al detalle y del detalle o el registro a la persona. */
  volver(): void {
    const panel = this.panel();
    if (panel?.tipo === 'edicion') {
      this.abrir({
        tipo: 'detalle',
        clave: panel.movimiento.clave,
        idPersona: panel.idPersona,
      });
      return;
    }
    const idPersona = panel && 'idPersona' in panel ? panel.idPersona : null;
    if (idPersona != null) this.verTrabajador(idPersona);
    else this.panel.set(null);
  }

  volverANomina(): void {
    const ruta = this.rutaNomina();
    if (ruta) void this.router.navigateByUrl(ruta);
  }

  async cargarContratos(personas: readonly number[]): Promise<void> {
    this.contratos.set([]);
    if (personas.length !== 1) return;
    const [idPersona] = personas;
    try {
      this.contratos.set(await this.haberesDescuentosService.listarContratosPersona(idPersona));
    } catch {
      // Sin la lista se usa el contrato vigente, que es lo que corresponde casi siempre.
    }
  }

  async guardar(formulario: FormularioMovimiento): Promise<void> {
    const panel = this.panel();
    const usuario = this.usuario();
    if (!usuario || this.guardando()) return;
    const contexto = {
      periodo: this.periodo(),
      usuario,
      concepto: this.conceptos().find((c) => c.idConcepto === formulario.idConcepto) ?? null,
    };
    if (panel?.tipo === 'edicion') {
      await this.ejecutar(
        () => this.registro.actualizar(panel.movimiento, formulario, contexto),
        'Cambios guardados',
      );
      return;
    }

    await this.conBloqueo(async () => {
      const { guardados, fallos } = await this.registro.registrar(formulario, contexto);
      if (guardados > 0) await this.recargarMovimientos();
      this.fallos.set(fallos);
      if (fallos.length === 0) {
        this.volver();
        this.avisoBreve.set(textoGuardado(formulario.autorizaOtraPersona, guardados));
        return;
      }
      if (guardados > 0) {
        // Quedan solo quienes faltan: así reintentar no duplica lo que ya se guardó.
        this.panel.set({
          tipo: 'registro',
          personas: fallos.map((fallo) => fallo.idPersona),
          idPersona: null,
        });
      }
      this.errorPanel.set(
        guardados > 0
          ? `Se registró a ${guardados}. Falta corregir a ${fallos.length}; el motivo está junto a cada nombre.`
          : formulario.personas.length > 1
            ? 'No se pudo registrar a nadie. El motivo está junto a cada nombre.'
            : fallos[0].motivo,
      );
    });
  }

  async decidir({ accion, motivo }: DecisionMovimiento): Promise<void> {
    const movimiento = this.panelDetalle();
    const usuario = this.usuario();
    if (!movimiento || !usuario) return;
    const idNovedad = movimiento.novedad?.idNovedad;
    if ((accion === 'autorizar' || accion === 'observar' || accion === 'eliminar') && !idNovedad) {
      return;
    }
    switch (accion) {
      case 'autorizar':
        return this.ejecutar(
          () => this.novedadesService.autorizarNovedad(idNovedad!, usuario, motivo),
          'Movimiento autorizado',
        );
      case 'observar':
        return this.ejecutar(
          () => this.novedadesService.rechazarNovedad(idNovedad!, motivo),
          'Movimiento observado',
        );
      case 'eliminar':
        return this.ejecutar(
          () => this.novedadesService.eliminarSoloBorrador(idNovedad!),
          'Borrador eliminado',
        );
      case 'terminar':
        return this.ejecutar(
          () => this.registro.terminarOAnular(movimiento, this.periodo()),
          'El movimiento termina este mes',
        );
      case 'anular':
        return this.ejecutar(
          () => this.registro.terminarOAnular(movimiento, this.periodo()),
          'Movimiento anulado',
        );
    }
  }

  async guardarImportacion(filas: readonly FilaImportable[]): Promise<void> {
    const usuario = this.usuario();
    if (!usuario || filas.length === 0) return;
    await this.conBloqueo(async () => {
      const { guardados, fallos } = await this.registro.importar(filas, {
        periodo: this.periodo(),
        usuario,
      });
      if (guardados > 0) await this.recargarMovimientos();
      if (fallos.length === 0) {
        this.panel.set(null);
        this.vista.set('mes');
        this.avisoBreve.set(
          guardados === 1 ? '1 movimiento importado' : `${guardados} movimientos importados`,
        );
        return;
      }
      this.errorPanel.set(
        `Se importaron ${guardados} y faltan ${fallos.length}. El primero que falló: ${fallos[0].motivo}`,
      );
    });
  }

  private async ejecutar(accion: () => Promise<unknown>, exito: string): Promise<void> {
    await this.conBloqueo(async () => {
      try {
        await accion();
      } catch (error: unknown) {
        this.errorPanel.set(mensajeErrorParaUsuario(error, 'guardar el cambio'));
        return;
      }
      await this.recargarMovimientos();
      const panel = this.panel();
      if (panel?.tipo === 'edicion') this.volver();
      else if (panel?.tipo === 'detalle') this.volver();
      this.avisoBreve.set(exito);
    });
  }

  private async conBloqueo(tarea: () => Promise<void>): Promise<void> {
    if (this.guardando()) return;
    this.errorPanel.set('');
    this.guardando.set(true);
    try {
      await tarea();
    } finally {
      this.guardando.set(false);
      this.cambiosMes.avisar();
    }
  }

  private usuario(): string | null {
    const id = this.auth.currentUser()?.id ?? null;
    if (!id) this.errorPanel.set('Su sesión expiró. Vuelva a iniciar sesión.');
    return id;
  }

  private contextoShell(): ShellPageContext {
    const mes = mesDeTrabajo(this.periodoActivo, this.guardando());
    return {
      breadcrumbs: [
        { label: 'Proceso del mes', path: this.rutaNomina() ?? '/remuneraciones/nominas' },
        { label: 'Movimientos' },
        { label: mes.etiqueta },
      ],
      mes,
      aviso: this.avisoShell(),
    };
  }

  private avisoShell(): ShellAviso | null | undefined {
    if (this.cargando() || this.errorCarga()) return undefined;
    const aviso = avisoMovimientos(this.movimientos(), this.periodo());
    if (!aviso) return null;
    const { movimiento, ...textos } = aviso;
    return {
      ...textos,
      accion: { label: 'Revisar ahora', ejecutar: () => this.verMovimiento(movimiento) },
    };
  }
}
