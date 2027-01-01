import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Download, FileSpreadsheet, Pencil } from 'lucide-angular';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { EmpresaActivaService } from '../../../../core/services/empresa-activa.service';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { LecturaEnTurno } from '../../../../core/services/lectura-en-turno';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type {
  ShellAviso,
  ShellIcono,
  ShellPageContext,
} from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { fechaLocalIso } from '../../../../shared/dominio/fecha';
import { esPeriodoRemuneracionValido, formatearPeriodo } from '../../../../shared/dominio/periodo';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import {
  enlaceCompletarFicha,
  type SeccionCorregibleFicha,
} from '../../../empleados/rules/enlace-completar-ficha.rules';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { EmpresasService } from '../../../empresas/services/empresas.service';
import type { CatalogoLreOpcion } from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import { HaberesDescuentosService } from '../../../haberes-descuentos/services/haberes-descuentos.service';
import {
  elegirNomina,
  mesSinLiquidaciones,
  nominasConLiquidacion,
  plural,
} from '../../../liquidaciones-oficiales/presenters/liquidaciones-vista.presenter';
import type {
  LreBorradorExport,
  LreExportacionRegistro,
} from '../../../lre/models/lre-export.model';
import {
  descargarCsvLre,
  listoParaEnvioDt,
  puedeDescargarLre,
} from '../../../lre/rules/lre-export.rules';
import { CODIGO_LRE_CAJA, CODIGO_LRE_MUTUAL } from '../../../lre/rules/lre-identificacion.rules';
import { descargarFormatoOficialLre } from '../../../lre/rules/lre-formato-oficial.rules';
import { LreExportService } from '../../../lre/services/lre-export.service';
import { naturalezaNominaToLabel } from '../../../nomina-mensual/containers/administrador-nominas-container/utils/admin-nominas-presentacion.util';
import type { NominaPeriodoResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import type { PreviredExportacionRegistro } from '../../../previred/models/previred-export.model';
import {
  descargarCsvPrevired,
  puedeDescargarBorradorPrevired,
} from '../../../previred/rules/previred-export.rules';
import {
  descargarArchivo105Previred,
  PreviredExportService,
  puedeDescargarArchivo105Previred,
  type PreviredBorradorCargaResult,
} from '../../../previred/services/previred-export.service';
import type {
  EnvioDeclaracion,
  ExportacionesLiquidacion,
} from '../../../remuneraciones-salidas/rules/envio-declaracion.rules';
import {
  PanelDeclaracionComponent,
  type CorreccionGuardada,
} from '../../components/panel-declaracion/panel-declaracion.component';
import { PanelEnvioComponent } from '../../components/panel-envio/panel-envio.component';
import {
  TablaDeclaracionesComponent,
  type NominaDelMes,
} from '../../components/tabla-declaraciones/tabla-declaraciones.component';
import type {
  DeclaracionFila,
  PestanaDeclaraciones,
  TipoDeclaracion,
} from '../../models/declaracion-vista.model';
import {
  avisoDeclaracion,
  avisoPagoExtraordinario,
  bloquesLibro,
  bloquesPrevired,
  NOMBRES_DECLARACION,
  notaPestana,
  porCorregir,
  presentarLibro,
  presentarPrevired,
  type AccionDeclaracion,
} from '../../presenters/declaraciones-vista.presenter';
import { vencimientoDeclaracion } from '../../rules/vencimiento-declaracion.rules';

/** Una de las dos falla sin arrastrar a la otra. */
type Carga<Datos, Registro> =
  | { datos: Datos; exportaciones: ExportacionesLiquidacion<Registro>; error: '' }
  | { datos: null; exportaciones: null; error: string };

type CargaPrevired = Carga<PreviredBorradorCargaResult, PreviredExportacionRegistro>;
type CargaLibro = Carga<LreBorradorExport, LreExportacionRegistro>;
type EmpleadoResumen = Pick<EmpleadoListado, 'departamentoEmpresa' | 'rut'>;
type PanelAbierto = { tipo: 'persona'; id: number } | { tipo: 'envio' };

const RUTA = '/remuneraciones/declaraciones';
const RUTA_NOMINAS = '/remuneraciones/nominas';
const RUTA_EMPRESAS = '/empresas';
const RUTA_PARAMETROS = '/parametros';
const SIN_DATOS = { datos: null, exportaciones: null, error: '' } as const;

/** Previred y Libro de remuneraciones de un mes: corregir, descargar el archivo y anotar el envío. */
@Component({
  selector: 'app-declaraciones-container',
  imports: [
    AvisoBreveComponent,
    MessageBoxComponent,
    PanelDeclaracionComponent,
    PanelEnvioComponent,
    TablaDeclaracionesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './declaraciones-container.html',
  styleUrl: './declaraciones-container.css',
})
export class DeclaracionesContainer {
  private readonly previredService = inject(PreviredExportService);
  private readonly libroService = inject(LreExportService);
  private readonly lecturas = inject(LecturaEnTurno);
  private readonly nominaService = inject(NominaPeriodoService);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly empresasService = inject(EmpresasService);
  private readonly conceptosService = inject(HaberesDescuentosService);
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly cambiosMes = inject(CambiosMesService);
  private readonly router = inject(Router);
  private readonly parametrosRuta = toSignal<Record<string, string | undefined>>(
    inject(ActivatedRoute).queryParams,
    { requireSync: true },
  );

  readonly tipo = input.required<TipoDeclaracion>();
  readonly tipoCambia = output<PestanaDeclaraciones>();

  private readonly resumenes = signal<readonly NominaPeriodoResumen[] | null>(null);
  readonly nomina = signal<NominaPeriodoResumen | null>(null);
  private readonly empleados = signal<ReadonlyMap<number, EmpleadoResumen>>(new Map());
  private readonly previred = signal<CargaPrevired | typeof SIN_DATOS>(SIN_DATOS);
  private readonly libro = signal<CargaLibro | typeof SIN_DATOS>(SIN_DATOS);

  readonly cargando = signal(true);
  private readonly errorGeneral = signal('');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly catalogo = signal<readonly CatalogoLreOpcion[] | null>(null);
  readonly ocupado = signal(false);
  readonly confirmarRevision = signal(false);
  readonly errorPanel = signal('');
  readonly errorAccion = signal('');
  readonly avisoBreve = signal('');
  readonly hoy = fechaLocalIso(new Date());
  /** Descarta respuestas de una nómina que ya no es la que se ve. */
  private carga = 0;
  private ultimaCarga = '';

  readonly nombre = computed(() => NOMBRES_DECLARACION[this.tipo()]);
  /** Una nómina reabierta todavía no tiene liquidaciones definitivas que declarar. */
  readonly nominas = computed(() =>
    nominasConLiquidacion(this.resumenes() ?? []).filter((n) => n.estado !== 'reabierta'),
  );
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

  private readonly faltaMutual = computed(() =>
    this.tipo() === 'previred'
      ? !!this.previred().datos?.archivo105?.advertencias.some((a) => a.empresa)
      : this.faltaEnLibro(CODIGO_LRE_MUTUAL),
  );
  private readonly faltaCaja = computed(() =>
    this.tipo() === 'previred'
      ? !!this.previred().datos?.archivo105?.advertencias.some((a) => a.parametros)
      : this.faltaEnLibro(CODIGO_LRE_CAJA),
  );
  private readonly trabajadoresPrevired = computed(
    () => this.previred().datos?.archivo105?.trabajadores ?? [],
  );
  private readonly filasPorTipo = computed((): Record<TipoDeclaracion, DeclaracionFila[]> => ({
    previred: presentarPrevired(this.trabajadoresPrevired(), this.empleados()),
    lre: presentarLibro(this.libro().datos ?? { conceptosSinCodigo: [] }, this.empleados()),
  }));
  readonly filas = computed(() => this.filasPorTipo()[this.tipo()]);
  private readonly actual = computed(() =>
    this.tipo() === 'previred' ? this.previred() : this.libro(),
  );
  readonly errorCarga = computed(() => this.errorGeneral() || this.actual().error);
  readonly envio = computed(() => this.actual().exportaciones?.envio ?? null);
  readonly notas = computed((): Record<TipoDeclaracion, string> => {
    const periodo = this.nomina()?.periodo;
    const nota = (tipo: TipoDeclaracion, carga: CargaPrevired | CargaLibro | typeof SIN_DATOS) =>
      periodo && carga.exportaciones
        ? notaPestana(carga.exportaciones.envio, vencimientoDeclaracion(tipo, periodo), this.hoy)
        : '';
    return { previred: nota('previred', this.previred()), lre: nota('lre', this.libro()) };
  });

  readonly filaAbierta = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'persona'
      ? (this.filas().find((fila) => fila.id === panel.id) ?? null)
      : null;
  });
  readonly bloques = computed(() => {
    const id = this.filaAbierta()?.id;
    if (this.tipo() === 'previred') {
      const t = this.trabajadoresPrevired().find((x) => x.idLiquidacionTrabajador === id);
      return t ? bloquesPrevired(t) : [];
    }
    const t = this.libro().datos?.trabajadores?.find((x) => x.idLiquidacionTrabajador === id);
    return t ? bloquesLibro(t) : [];
  });
  readonly puedeCorregir = computed(() => {
    const permisos = this.permisos.permisosModulos();
    return {
      comuna: permisos.empresas.editar,
      codigo: permisos.conceptos.editar,
      ficha: permisos.empleados.editar,
    };
  });
  readonly puedeRegistrar = computed(() => this.permisos.permisosModulos().liquidaciones.editar);
  readonly avisos = computed((): string[] => {
    const nomina = this.nomina();
    const aviso =
      nomina &&
      avisoPagoExtraordinario(this.tipo(), nomina, nominasConLiquidacion(this.resumenes() ?? []));
    return aviso ? [aviso] : [];
  });
  readonly textoRevision = computed(() => {
    const cuantas = this.filas().filter((fila) => fila.estado === 'revisar').length;
    const portal = this.tipo() === 'previred' ? 'Previred' : 'Mi DT';
    const personas = cuantas
      ? [
          `${plural(cuantas, 'persona tiene', 'personas tienen')} avisos que no impiden enviar, pero pueden pedir un ajuste en ${portal}. Están en la columna Estado.`,
        ]
      : [];
    return [...this.avisos(), ...personas].join(' ');
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    effect(() => {
      // Cambiar de pestaña también cambia la URL, pero ya están las dos cargadas.
      const pedido = this.parametrosRuta()['nominaPeriodoId'] ?? this.mesPedido();
      if (pedido === this.ultimaCarga) return;
      this.ultimaCarga = pedido;
      untracked(() => void this.cargar());
    });
    effect(() => {
      this.tipo();
      untracked(() => {
        if (!this.ocupado()) this.panel.set(null);
        this.confirmarRevision.set(false);
      });
    });
  }

  /** El de la URL, si trae uno; si no, el mes de trabajo. */
  private mesPedido(): string {
    const { periodo } = this.parametrosRuta();
    return periodo && esPeriodoRemuneracionValido(periodo)
      ? periodo
      : this.periodoActivo.periodoYm();
  }

  async cargar(desdeCero = false): Promise<void> {
    const carga = ++this.carga;
    const { nominaPeriodoId } = this.parametrosRuta();
    this.periodoActivo.setPeriodoYm(this.mesPedido());
    this.cargando.set(true);
    this.errorGeneral.set('');
    this.panel.set(null);
    this.limpiar();
    await this.lecturas.pedir(() => this.leer(carga, nominaPeriodoId ?? null, desdeCero));
  }

  private async leer(carga: number, idNomina: string | null, desdeCero: boolean): Promise<void> {
    if (carga !== this.carga) return;
    try {
      const resumenes =
        desdeCero || !this.resumenes()
          ? await this.nominaService.listarResumenes()
          : this.resumenes()!;
      if (carga !== this.carga) return;
      this.resumenes.set(resumenes);
      // Con varias nóminas en el mes se parte por la mensual: es la que se declara.
      const [mensuales, otras] = [true, false].map((mensual) =>
        this.nominas().filter((n) => (n.naturaleza === 'liquidacion_legal') === mensual),
      );
      const nomina = elegirNomina([...mensuales, ...otras], {
        idNomina,
        periodo: this.mesPedido(),
      });
      this.nomina.set(nomina);
      // Un enlace a otra nómina también cambia el mes de todo el ERP.
      if (nomina) this.periodoActivo.setPeriodoYm(nomina.periodo);
      if (!nomina) {
        if (idNomina) {
          this.errorGeneral.set('Esta nómina no tiene liquidaciones o ya no existe.');
        }
        return;
      }
      await this.cargarDeclaraciones(nomina.id, carga, desdeCero);
    } catch (error: unknown) {
      if (carga !== this.carga) return;
      this.errorGeneral.set(mensajeErrorParaUsuario(error, 'cargar las declaraciones'));
    } finally {
      if (carga === this.carga) this.cargando.set(false);
    }
  }

  private limpiar(): void {
    this.previred.set(SIN_DATOS);
    this.libro.set(SIN_DATOS);
  }

  private async cargarDeclaraciones(
    idNomina: string,
    carga: number,
    desdeCero: boolean,
  ): Promise<void> {
    const [previred, libro, empleados] = await Promise.all([
      this.cargarPrevired(idNomina),
      this.cargarLibro(idNomina),
      this.cargarEmpleados(desdeCero),
    ]);
    if (carga !== this.carga) return;
    this.empleados.set(empleados);
    this.previred.set(previred);
    this.libro.set(libro);
  }

  private async cargarPrevired(idNomina: string): Promise<CargaPrevired> {
    try {
      const datos = await this.previredService.construirBorradorDesdeNomina(idNomina);
      if (!datos) return sinLiquidaciones();
      const exportaciones = await this.previredService.obtenerExportaciones(
        datos.borrador.idLiquidacionPeriodo,
      );
      return { datos, exportaciones, error: '' };
    } catch (error: unknown) {
      return conError(error, 'preparar la planilla de Previred');
    }
  }

  private async cargarLibro(idNomina: string): Promise<CargaLibro> {
    try {
      const datos = await this.libroService.construirBorradorDesdeNomina(idNomina);
      if (!datos) return sinLiquidaciones();
      const exportaciones = await this.libroService.obtenerExportaciones(
        datos.idLiquidacionPeriodo,
      );
      return { datos, exportaciones, error: '' };
    } catch (error: unknown) {
      return conError(error, 'preparar el Libro de remuneraciones');
    }
  }

  /** Solo aportan el departamento: si fallan, la declaración funciona igual. */
  private async cargarEmpleados(desdeCero: boolean): Promise<ReadonlyMap<number, EmpleadoResumen>> {
    if (this.empleados().size > 0 && !desdeCero) return this.empleados();
    try {
      const empleados = await this.empleadosService.listar();
      return new Map(empleados.map((empleado) => [empleado.id, empleado]));
    } catch {
      return this.empleados();
    }
  }

  // --- Navegación -----------------------------------------------------------

  irANomina(nomina: Pick<NominaPeriodoResumen, 'id' | 'periodo'>): void {
    void this.router.navigate([RUTA], {
      queryParams: { pestana: this.tipo(), periodo: nomina.periodo, nominaPeriodoId: nomina.id },
    });
  }

  cambiarNomina(id: string): void {
    const nomina = this.nominas().find((item) => item.id === id);
    if (nomina) this.irANomina(nomina);
  }

  /** Quita la nómina del enlace anterior y, como en las demás pantallas, no suma pasos a «atrás». */
  irAlMes(periodo: string): void {
    void this.router.navigate([RUTA], {
      queryParams: { pestana: this.tipo(), periodo },
      replaceUrl: true,
    });
  }

  seguirDesdeVacio(): void {
    const mes = this.vacio()?.mes;
    if (mes) this.irAlMes(mes);
    else this.irANominas();
  }

  irANominas(): void {
    void this.router.navigate([RUTA_NOMINAS]);
  }

  completarFicha(fila: DeclaracionFila, seccion: SeccionCorregibleFicha): void {
    const nomina = this.nomina();
    if (!nomina || fila.idPersona == null) return;
    const { ruta, queryParams } = enlaceCompletarFicha(
      fila.idPersona,
      { tipo: 'declaracion', nominaId: nomina.id, pestana: this.tipo() },
      seccion,
    );
    void this.router.navigate(ruta, { queryParams });
  }

  // --- Corregir -------------------------------------------------------------

  ver(fila: DeclaracionFila): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set({ tipo: 'persona', id: fila.id });
    void this.cargarCatalogo(fila);
  }

  cerrarPanel(): void {
    if (!this.ocupado()) this.panel.set(null);
  }

  private async cargarCatalogo(fila: DeclaracionFila): Promise<void> {
    const haceFalta = fila.correcciones.some((correccion) => correccion.tipo === 'codigo');
    if (this.catalogo() || !haceFalta || !this.puedeCorregir().codigo) return;
    try {
      this.catalogo.set(await this.conceptosService.listarCatalogoLre());
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, 'cargar los códigos del libro'));
    }
  }

  async guardarCorreccion(correccion: CorreccionGuardada): Promise<void> {
    const nomina = this.nomina();
    const fila = this.filaAbierta();
    if (!nomina || !fila) return;
    await this.conBloqueo('guardar el cambio', async () => {
      if (correccion.tipo === 'comuna') {
        const empresa = await this.empresaActiva.asegurarCargada();
        if (!empresa) throw new Error('No se pudo identificar la empresa.');
        await this.empresasService.cambiarComuna(empresa.idEmpresa, correccion.comuna);
      } else {
        await this.conceptosService.asignarCodigoLre(
          correccion.idConcepto,
          correccion.idCatalogoLre,
        );
      }
      // Un código o la comuna valen para todos: se recalculan las dos declaraciones.
      await this.cargarDeclaraciones(nomina.id, ++this.carga, false);
      this.seguirCorrigiendo(fila.id);
    });
  }

  /** La misma persona si le queda algo; si no, la siguiente que falta. */
  private seguirCorrigiendo(id: number): void {
    const faltan = porCorregir(this.filas());
    const siguiente = faltan.find((fila) => fila.id === id) ?? faltan[0];
    if (siguiente) this.ver(siguiente);
    else this.panel.set(null);
    this.avisoBreve.set(
      siguiente
        ? `Guardado. ${plural(faltan.length, 'persona', 'personas')} por corregir`
        : 'Todo corregido',
    );
  }

  // --- Archivo y envío ------------------------------------------------------

  private ejecutar(accion: AccionDeclaracion): void {
    switch (accion) {
      case 'corregir': {
        const [primera] = porCorregir(this.filas());
        if (primera) this.ver(primera);
        return;
      }
      case 'empresa':
        void this.router.navigate([RUTA_EMPRESAS]);
        return;
      case 'caja':
        void this.router.navigate([RUTA_PARAMETROS], {
          queryParams: { pestana: 'empresa', periodo: this.nomina()?.periodo },
        });
        return;
      case 'descargar':
        void this.descargarArchivo();
        return;
      case 'registrar_envio':
        this.abrirEnvio();
    }
  }

  private abrirEnvio(): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set({ tipo: 'envio' });
  }

  /** El archivo que se sube al portal. */
  async descargarArchivo(revisado = false): Promise<void> {
    const porRevisar =
      this.avisos().length > 0 || this.filas().some((fila) => fila.estado === 'revisar');
    if (!revisado && porRevisar) {
      this.confirmarRevision.set(true);
      return;
    }
    this.confirmarRevision.set(false);
    const previred = this.previred().datos;
    const libro = this.libro().datos;
    if (this.tipo() === 'previred' && previred) {
      const { borrador, archivo105 } = previred;
      if (!archivo105 || !puedeDescargarArchivo105Previred(archivo105)) return this.sinArchivo();
      descargarArchivo105Previred(archivo105);
      return this.registrarDescarga(() =>
        this.previredService.registrarDescarga(borrador, 'archivo_oficial_105_posicion', {
          archivo105,
        }),
      );
    }
    if (this.tipo() === 'lre' && libro) {
      if (!listoParaEnvioDt(libro) || !puedeDescargarLre(libro)) return this.sinArchivo();
      // La Dirección del Trabajo pide el RUT de la empresa en el nombre del archivo.
      try {
        const rutEmpleador = await this.libroService.obtenerRutEmpleador();
        descargarFormatoOficialLre(libro, { rutEmpleador });
      } catch (error: unknown) {
        this.errorAccion.set(mensajeErrorParaUsuario(error, 'preparar el archivo'));
        return;
      }
      return this.registrarDescarga(() =>
        this.libroService.registrarDescarga(libro, 'formato_oficial_dt'),
      );
    }
  }

  private faltaEnLibro(codigo: string): boolean {
    return !!this.libro().datos?.trabajadores?.some((t) =>
      t.pendientes.some((p) => p.codigo === codigo),
    );
  }

  private sinArchivo(): void {
    this.errorAccion.set(
      this.faltaMutual()
        ? this.puedeCorregir().comuna
          ? 'Falta la mutual de la empresa. Indíquela en Empresas y vuelva a descargar el archivo.'
          : 'Falta la mutual de la empresa. Pida al administrador del ERP que la agregue.'
        : this.faltaCaja()
          ? 'Falta la caja de compensación del mes. Indíquela en Parámetros y vuelva a descargar el archivo.'
          : 'Faltan datos para armar el archivo. Actualice la lista y corrija a las personas marcadas.',
    );
  }

  /** Planilla con el detalle por concepto, para revisarla aparte. No sirve para el portal. */
  descargarDetalle(): Promise<void> {
    const previred = this.previred().datos;
    const libro = this.libro().datos;
    if (this.tipo() === 'previred' && previred) {
      descargarCsvPrevired(previred.borrador);
      return this.registrarDescarga(() =>
        this.previredService.registrarDescarga(previred.borrador, 'csv_borrador'),
      );
    }
    if (this.tipo() === 'lre' && libro) {
      descargarCsvLre(libro);
      return this.registrarDescarga(() =>
        this.libroService.registrarDescarga(libro, 'csv_borrador'),
      );
    }
    return Promise.resolve();
  }

  /** El archivo ya se entregó: si no se pudo anotar la descarga, se avisa sin perderlo. */
  private async registrarDescarga(registrar: () => Promise<unknown>): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      await registrar();
      this.avisoBreve.set('Archivo descargado');
      await this.recargarExportaciones();
    } catch (error: unknown) {
      this.errorAccion.set(
        `El archivo se descargó, pero no quedó anotado. ${mensajeErrorParaUsuario(error, 'anotar la descarga')}`,
      );
    } finally {
      this.ocupado.set(false);
    }
  }

  async registrarEnvio(envio: EnvioDeclaracion): Promise<void> {
    await this.conBloqueo('registrar el envío', async () => {
      const previred = this.previred().datos;
      const libro = this.libro().datos;
      if (this.tipo() === 'previred' && previred) {
        await this.previredService.registrarEnvio(previred.borrador, previred.archivo105, envio);
      } else if (this.tipo() === 'lre' && libro) {
        await this.libroService.registrarEnvio(libro, envio);
      } else return;
      await this.recargarExportaciones();
      this.panel.set(null);
      this.avisoBreve.set('Envío registrado');
    });
  }

  private async recargarExportaciones(): Promise<void> {
    const carga = this.carga;
    const previred = this.previred();
    const libro = this.libro();
    if (this.tipo() === 'previred' && previred.datos) {
      const exportaciones = await this.previredService.obtenerExportaciones(
        previred.datos.borrador.idLiquidacionPeriodo,
      );
      if (carga === this.carga) this.previred.set({ ...previred, exportaciones });
    } else if (libro.datos) {
      const exportaciones = await this.libroService.obtenerExportaciones(
        libro.datos.idLiquidacionPeriodo,
      );
      if (carga === this.carga) this.libro.set({ ...libro, exportaciones });
    }
  }

  private async conBloqueo(accion: string, tarea: () => Promise<void>): Promise<void> {
    if (this.ocupado()) return;
    this.errorPanel.set('');
    this.ocupado.set(true);
    try {
      await tarea();
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, accion));
    } finally {
      this.ocupado.set(false);
      this.cambiosMes.avisar();
    }
  }

  // --- Cabecera -------------------------------------------------------------

  private contextoShell(): ShellPageContext {
    const mes = mesDeTrabajo(this.periodoActivo, this.ocupado(), (ym) => this.irAlMes(ym));
    return {
      breadcrumbs: [
        { label: 'Proceso del mes', path: RUTA_NOMINAS },
        { label: 'Declaraciones' },
        { label: mes.etiqueta },
      ],
      mes,
      iconos: this.iconosShell(),
      aviso: this.avisoShell(),
    };
  }

  private iconosShell(): ShellIcono[] {
    if (this.cargando() || this.filas().length === 0) return [];
    const iconos: ShellIcono[] = [];
    const { envio, archivo } = this.actual().exportaciones ?? {};
    if ((envio || archivo) && porCorregir(this.filas()).length === 0) {
      iconos.push({
        id: 'archivo',
        label: 'Descargar otra vez el archivo',
        icono: Download,
        ejecutar: () => void this.descargarArchivo(),
      });
    }
    const hayDetalle =
      this.tipo() === 'previred'
        ? puedeDescargarBorradorPrevired(this.previred().datos?.borrador ?? null)
        : puedeDescargarLre(this.libro().datos);
    if (hayDetalle) {
      iconos.push({
        id: 'detalle',
        label: 'Descargar el detalle para revisarlo en Excel',
        icono: FileSpreadsheet,
        ejecutar: () => void this.descargarDetalle(),
      });
    }
    if (envio && this.puedeRegistrar()) {
      iconos.push({
        id: 'corregir-envio',
        label: 'Corregir los datos del envío',
        icono: Pencil,
        ejecutar: () => this.abrirEnvio(),
      });
    }
    return iconos;
  }

  private avisoShell(): ShellAviso | null | undefined {
    const nomina = this.nomina();
    const { exportaciones } = this.actual();
    if (this.cargando() || this.errorCarga() || !nomina || !exportaciones) return undefined;
    const aviso = avisoDeclaracion({
      tipo: this.tipo(),
      filas: this.filas(),
      faltaMutual: this.faltaMutual(),
      puedeEditarEmpresa: this.puedeCorregir().comuna,
      faltaCaja: this.faltaCaja(),
      descargado: !!exportaciones.archivo,
      envio: exportaciones.envio,
      vence: vencimientoDeclaracion(this.tipo(), nomina.periodo),
      hoy: this.hoy,
      puedeRegistrar: this.puedeRegistrar(),
    });
    if (!aviso) return null;
    const { accion, ...textos } = aviso;
    return {
      ...textos,
      accion: accion
        ? { label: accion.label, ejecutar: () => this.ejecutar(accion.tipo) }
        : undefined,
    };
  }
}

const sinLiquidaciones = () =>
  ({
    datos: null,
    exportaciones: null,
    error: 'La nómina de este mes todavía no tiene liquidaciones que declarar.',
  }) as const;

const conError = (error: unknown, accion: string) =>
  ({ datos: null, exportaciones: null, error: mensajeErrorParaUsuario(error, accion) }) as const;
