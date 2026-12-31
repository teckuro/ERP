import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormGroup, ReactiveFormsModule, type AbstractControl } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import {
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  FileCheck,
  FileSignature,
  UserMinus,
} from 'lucide-angular/src/icons';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorSupabaseParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { fechaLocalIso } from '../../../../shared/dominio/fecha';
import { EstadoVacioComponent } from '../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { FichaEmpleadoCabeceraComponent } from '../../components/ficha-empleado-cabecera/ficha-empleado-cabecera.component';
import { FichaEmpleadoDatosComponent } from '../../components/ficha-empleado-datos/ficha-empleado-datos.component';
import { FichaEmpleadoEdicionComponent } from '../../components/ficha-empleado-edicion/ficha-empleado-edicion.component';
import {
  FichaEmpleadoPestanasComponent,
  type PestanaConPendientes,
} from '../../components/ficha-empleado-pestanas/ficha-empleado-pestanas.component';
import {
  mapFichaGuardadaToPayload,
  mapFichaRawToPayload,
} from '../../mappers/empleado-ficha-payload.mapper';
import {
  EMPTY_EMPLEADO_FORM_CATALOGOS,
  type EmpleadoFormCatalogos,
} from '../../models/empleado-catalogos.model';
import type { EmpleadoFormGroup } from '../../models/empleado-form.model';
import type { EmpleadoFichaDetalle } from '../../models/empleado-listado.model';
import type { PerfilLaboralPersona } from '../../models/empleado-perfil-laboral-rpc.model';
import { CAMPOS_ARREGLO, sePuedeArreglarEnElLugar } from '../../rules/arreglo-rapido-ficha.rules';
import { esCuentaBorrador } from '../../rules/empleado-ficha-validacion.rules';
import { resolverAptitudFicha } from '../../rules/empleado-completitud-ficha.rules';
import { textoPendienteFicha } from '../../rules/empleado-pendientes-ficha.rules';
import { leerContextoCompletarFicha } from '../../rules/enlace-completar-ficha.rules';
import {
  buildFaltantesCriticosDedup,
  construirPuedeValidarRemuneraciones,
} from '../../rules/ficha-empleado-presentacion.rules';
import {
  pendientesVisibles,
  verboFalta,
  type PendienteVisible,
} from '../../rules/pendiente-ficha-lugar.rules';
import type { VecinosFicha } from '../../rules/vecinos-ficha.rules';
import { ContratosDocumentoService } from '../../services/contratos-documento.service';
import { EmpleadosCatalogosService } from '../../services/empleados-catalogos.service';
import { EmpleadosFormOrchestratorService } from '../../services/empleados-form-orchestrator.service';
import { EmpleadosService } from '../../services/empleados.service';
import { atrasoContrato } from '../../utils/contrato-documento.presenter';
import {
  buscarControlPorRuta,
  buscarPrimerControlNgInvalido,
  enfocarElemento,
} from '../../utils/empleado-alta-foco.util';
import { admiteContrato } from '../../utils/contrato-documento.presenter';
import { evaluarCompletitudYAptitudEmpleado } from '../../utils/empleado-completitud.rules';
import {
  PESTANAS_FICHA,
  bloquesFicha,
  cabeceraFicha,
  pestanaDeBloque,
  pestanaDePendiente,
  type PestanaFicha,
} from '../../utils/ficha-empleado-panel.presenter';
import { FichaDocumentosContainer } from '../ficha-documentos-container/ficha-documentos-container';
import { FichaVacacionesContainer } from '../ficha-vacaciones-container/ficha-vacaciones-container';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Parte de la ficha que se guarda por separado. */
type SeccionGuardable = 'general' | 'laboral' | 'prevision' | 'pago';

interface AvisoFicha {
  texto: string;
  error: boolean;
}

interface ConfirmacionFicha {
  titulo: string;
  mensaje: string;
  confirmar: string;
  cancelar: string;
  peligro?: boolean;
  alConfirmar: () => void;
}

/** Ficha de un trabajador: panel sobre el listado, con lectura y edición por pestaña. */
@Component({
  selector: 'app-ficha-empleado-container',
  imports: [
    IconoAccionComponent,
    EstadoVacioComponent,
    FichaDocumentosContainer,
    FichaEmpleadoCabeceraComponent,
    FichaEmpleadoDatosComponent,
    FichaEmpleadoEdicionComponent,
    FichaEmpleadoPestanasComponent,
    FichaVacacionesContainer,
    LucideAngularModule,
    MessageBoxComponent,
    NgTemplateOutlet,
    PanelLateralComponent,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './ficha-empleado-container.html',
  styleUrl: './ficha-empleado-container.css',
})
export class FichaEmpleadoContainer implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly catalogosService = inject(EmpleadosCatalogosService);
  private readonly formService = inject(EmpleadosFormOrchestratorService);
  private readonly contratosService = inject(ContratosDocumentoService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly cambiosSinGuardar = inject(CambiosSinGuardarService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** El cambio de estado lo hace el listado, que revisa las nóminas y pide la confirmación. */
  readonly desactivar = output<EmpleadoFichaDetalle>();
  readonly reactivar = output<EmpleadoFichaDetalle>();

  readonly finiquitoIcon = FileSignature;
  readonly certificadoIcon = FileCheck;
  readonly movimientosIcon = CalendarPlus;
  readonly huesos = [1, 2, 3, 4, 5, 6, 7, 8];
  /** Cambia sin cerrar el panel al pasar a la persona anterior o siguiente. */
  readonly empleadoId = signal(Number(this.route.snapshot.paramMap.get('id')));
  /** Lo pone el listado si la ficha se abrió desde él y la persona está en el resultado. */
  readonly vecinos = signal<VecinosFicha | null>(null);
  readonly textoPosicion = computed(() => {
    const vecinos = this.vecinos();
    return vecinos
      ? `${vecinos.posicion.toLocaleString('es-CL')} de ${vecinos.total.toLocaleString('es-CL')}`
      : '';
  });
  readonly anteriorIcon = ChevronUp;
  readonly siguienteIcon = ChevronDown;
  readonly desactivarIcon = UserMinus;
  /** La ficha se abrió desde una nómina para corregir un dato (null: visita normal). */
  readonly contextoNomina = leerContextoCompletarFicha(this.route.snapshot.queryParamMap);

  readonly empleado = signal<EmpleadoFichaDetalle | null>(null);
  readonly catalogos = signal<EmpleadoFormCatalogos>(EMPTY_EMPLEADO_FORM_CATALOGOS);
  readonly perfil = signal<PerfilLaboralPersona | null>(null);
  readonly form: EmpleadoFormGroup = this.formService.createForm();

  readonly cargando = signal(true);
  readonly mensajeError = signal('');
  readonly pestana = signal<PestanaFicha>('trabajo');
  readonly editando = signal(false);
  /** Pendiente que se corrige en su lugar, sin abrir la edición. */
  readonly arreglo = signal<PendienteVisible | null>(null);
  private readonly cambios = signal(0);
  readonly textoCambios = computed(() => {
    const cambios = this.cambios();
    if (cambios === 0) return '';
    return cambios === 1 ? '1 cambio sin guardar' : `${cambios} cambios sin guardar`;
  });
  readonly guardando = signal(false);
  readonly validando = signal(false);
  readonly aviso = signal<AvisoFicha | null>(null);
  readonly confirmacion = signal<ConfirmacionFicha | null>(null);
  /** El listado se vuelve a leer al cerrar si aquí se guardó algo. */
  readonly huboCambios = signal(false);

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().empleados.editar);
  /** Persona con botones al pie. Un solo `@if`: anidado, el panel no lo pone en su lugar. */
  readonly personaConAcciones = computed(() =>
    this.editando() || this.puedeEditar() ? this.empleado() : null,
  );
  /** Pestañas que no se editan desde la ficha. */
  readonly soloLectura = computed(() =>
    ['vacaciones', 'documentos', 'historial'].includes(this.pestana()),
  );
  /** Hay un documento a medio agregar en su pestaña. */
  readonly documentoSinGuardar = signal(false);
  /** Los documentos también escriben en el historial: se vuelve a leer al abrirlo. */
  readonly historialAtrasado = signal(false);
  /** Un contrato emitido con la firma o el registro atrasados: la persona no está «Al día». */
  private readonly atrasoContrato = signal('');
  /** Acceso a Finiquitos para quien tiene contrato de trabajo. */
  readonly finiquito = computed(() => {
    const empleado = this.empleado();
    const contrato = empleado?.valoresGuardados.contrato;
    if (empleado?.idContrato == null || contrato?.['relacionLaboral'] === 'HONORARIOS') return null;
    const texto = contrato?.['fechaTermino']
      ? 'Finiquito'
      : this.puedeEditar()
        ? 'Terminar contrato'
        : null;
    return texto ? { texto, contrato: empleado.idContrato } : null;
  });
  /** Acceso a Certificados para quien tiene contrato de trabajo. */
  readonly certificado = computed(() => {
    const empleado = this.empleado();
    const permisos = this.permisos.permisosModulos();
    if (!permisos.reportes.ver || !permisos.empleados.editar) return null;
    if (empleado?.idContrato == null) return null;
    return empleado.valoresGuardados.contrato?.['relacionLaboral'] === 'HONORARIOS'
      ? null
      : { persona: empleado.id };
  });
  readonly bloques = computed(() => {
    const empleado = this.empleado();
    return empleado
      ? bloquesFicha(this.pestana(), empleado, this.catalogos(), this.pendientesPestana())
      : [];
  });
  readonly cabecera = computed(() => {
    const empleado = this.empleado();
    const evaluacion = this.evaluacion();
    return empleado && evaluacion
      ? cabeceraFicha(
          empleado,
          this.catalogos(),
          resolverAptitudFicha({
            estado: empleado.estado,
            estadoFicha: empleado.estadoFicha,
            pasoAltaAvanzada: empleado.pasoAltaAvanzada,
            aptoRegistrado: empleado.aptoParaRemuneraciones,
            completitud: evaluacion.completitud,
          }),
          this.atrasoContrato(),
        )
      : null;
  });

  private readonly evaluacion = computed(() => {
    const empleado = this.empleado();
    return empleado
      ? evaluarCompletitudYAptitudEmpleado({
          payload: mapFichaGuardadaToPayload(empleado, this.catalogos()),
          pasoAltaAvanzada: empleado.pasoAltaAvanzada,
          perfilLaboralRpc: this.perfil(),
        })
      : null;
  });
  /** Lo que falta para que entre a la nómina, con la misma regla que usa la validación. */
  readonly faltantes = computed(() => {
    const evaluacion = this.evaluacion();
    return evaluacion
      ? buildFaltantesCriticosDedup({
          evaluacion,
          textoPendiente: textoPendienteFicha,
          maximoElementos: Number.POSITIVE_INFINITY,
        })
      : [];
  });
  /** Lo que falta, una vez cada cosa. En un alta sin terminar se completa desde el alta. */
  readonly pendientes = computed(() =>
    this.empleado()?.pasoAltaAvanzada === null ? pendientesVisibles(this.faltantes()) : [],
  );
  private readonly pendientesPestana = computed(() =>
    this.pendientes().filter((pendiente) => pestanaDePendiente(pendiente) === this.pestana()),
  );
  /** Lo que falta en las demás pestañas, para la línea «También falta…». */
  readonly pendientesDeOtras = computed(() => {
    const lista = this.pendientes().filter(
      (pendiente) => pestanaDePendiente(pendiente) !== this.pestana(),
    );
    const verbo = verboFalta(lista[0]?.corto ?? '');
    return {
      lista,
      inicio: this.pendientesPestana().length > 0 ? `También ${verbo.toLowerCase()}` : verbo,
    };
  });
  /** Cada pestaña dice cuántos datos le faltan. */
  readonly pestanas = computed((): PestanaConPendientes[] => {
    // Honorarios no tiene feriado, y sin contrato no hay de qué mostrarlo.
    const empleado = this.empleado();
    const sinVacaciones =
      empleado?.idContrato == null ||
      empleado.valoresGuardados.contrato['relacionLaboral'] === 'HONORARIOS';
    // La base tampoco los recibe en un alta sin terminar, que se puede descartar entera.
    const sinDocumentos =
      !empleado || empleado.pasoAltaAvanzada !== null || empleado.estado === 'borrador';
    const ocultas: PestanaFicha[] = [
      ...(sinVacaciones ? (['vacaciones'] as const) : []),
      ...(sinDocumentos ? (['documentos'] as const) : []),
    ];
    return PESTANAS_FICHA.filter(({ id }) => !ocultas.includes(id)).map((opcion) => {
      const count = this.pendientes().filter((p) => pestanaDePendiente(p) === opcion.id).length;
      return count > 0 ? { ...opcion, count } : opcion;
    });
  });
  /** Contrato del que se puede crear el documento, o `null`. */
  readonly contratoCreable = computed(() => {
    const empleado = this.empleado();
    return empleado &&
      empleado.estado !== 'inactivo' &&
      empleado.estado !== 'desvinculado' &&
      admiteContrato(empleado.valoresGuardados.contrato)
      ? empleado.idContrato
      : null;
  });
  readonly puedeValidar = computed(() => {
    const empleado = this.empleado();
    const evaluacion = this.evaluacion();
    return (
      !!empleado &&
      !!evaluacion &&
      this.puedeEditar() &&
      construirPuedeValidarRemuneraciones({
        evaluacion,
        pasoAltaAvanzada: empleado.pasoAltaAvanzada,
        estadoLaboral: empleado.estado,
        estadoFicha: empleado.estadoFicha,
        aptoParaRemuneracionesRegistro: empleado.aptoParaRemuneraciones,
      })
    );
  });

  /** Son los mismos para todas las personas: al pasar a la siguiente no se vuelven a pedir. */
  private catalogosListos = false;
  /** Datos que ya venían mal al abrir la edición: se avisan, pero no impiden guardar lo demás. */
  private invalidosAlAbrir = new Set<AbstractControl>();

  constructor() {
    this.cambiosSinGuardar.registrar(() => this.hayCambios());
    effect(() => {
      const id = this.empleado()?.id;
      const periodo = this.periodoActivo.periodoYm();
      if (id && periodo) void this.cargarPerfil(id, periodo);
    });
    // Algunos campos se marcan como cambiados después de avisar su valor: se cuenta al final.
    this.form.events
      .pipe(takeUntilDestroyed())
      .subscribe(() => queueMicrotask(() => this.cambios.set(contarCambios(this.form))));
  }

  async ngOnInit(): Promise<void> {
    this.formService.configureFormBehavior(this.form, this.destroyRef, () => this.catalogos());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((parametros) => {
      const id = Number(parametros.get('id'));
      if (id !== this.empleadoId()) void this.cambiarPersona(id);
    });
    await this.abrirPersona();
  }

  /** La ruta ya preguntó por los cambios sin guardar (`cambiosSinGuardarGuard`). */
  irA(id: number | null): void {
    if (id === null || this.guardando() || this.validando() || this.confirmacion()) return;
    void this.router.navigate(['/empleados', id]);
  }

  private async cambiarPersona(id: number): Promise<void> {
    this.empleadoId.set(id);
    this.empleado.set(null);
    this.perfil.set(null);
    this.atrasoContrato.set('');
    this.editando.set(false);
    this.arreglo.set(null);
    this.aviso.set(null);
    this.confirmacion.set(null);
    this.documentoSinGuardar.set(false);
    this.historialAtrasado.set(false);
    this.pestana.set('trabajo');
    await this.abrirPersona();
  }

  private async abrirPersona(): Promise<void> {
    const id = this.empleadoId();
    if (!Number.isInteger(id) || id <= 0) {
      this.mensajeError.set('El enlace no corresponde a un trabajador.');
      this.cargando.set(false);
      return;
    }
    await this.cargar();
    if (id === this.empleadoId()) this.abrirDatoPendiente();
  }

  async cargar(): Promise<void> {
    const id = this.empleadoId();
    // Al avanzar rápido, la respuesta de una persona anterior no debe tapar a la actual.
    const vigente = () => id === this.empleadoId();
    this.cargando.set(true);
    this.mensajeError.set('');
    try {
      const [catalogos, empleado] = await Promise.all([
        this.catalogosListos ? this.catalogos() : this.catalogosService.obtenerFormulario(),
        this.empleadosService.obtenerPorId(id),
      ]);
      if (!vigente()) return;
      this.catalogos.set(catalogos);
      this.catalogosListos = true;
      this.formService.applyCatalogDefaults(this.form, catalogos);
      if (empleado) {
        this.mostrar(empleado);
        void this.revisarContrato(empleado);
      } else {
        this.mensajeError.set('No se encontró la ficha de este trabajador.');
      }
    } catch (error: unknown) {
      if (!vigente()) return;
      this.mensajeError.set(
        mensajeErrorSupabaseParaUsuario(error, 'cargar la ficha del trabajador'),
      );
    } finally {
      if (vigente()) this.cargando.set(false);
    }
  }

  alCambiarDocumentos(): void {
    this.historialAtrasado.set(true);
    const empleado = this.empleado();
    if (empleado) void this.revisarContrato(empleado);
  }

  /** Aparte de la ficha: si falla, la cabecera sigue con lo que dice la nómina. */
  private async revisarContrato({ id, idContrato }: EmpleadoFichaDetalle): Promise<void> {
    let atraso = '';
    try {
      const emitidos = await this.contratosService.listar(id);
      atraso = atrasoContrato(emitidos, idContrato, fechaLocalIso(new Date()));
    } catch {
      // La pestaña Documentos dice que no se pudieron cargar.
    }
    if (id === this.empleadoId()) this.atrasoContrato.set(atraso);
  }

  /** Resultado de activar o desactivar, que hace el listado. */
  async mostrarResultado(texto: string, error: boolean): Promise<void> {
    const id = this.empleadoId();
    await this.cargar();
    if (this.empleadoId() === id) this.aviso.set({ texto, error });
  }

  elegirPestana(pestana: PestanaFicha, despues?: () => void): void {
    if (pestana === this.pestana()) return;
    this.cambiosSinGuardar.antesDePerder(this.documentoSinGuardar(), () =>
      this.siNoHayCambios(() => {
        this.dejarDeEditar();
        this.aviso.set(null);
        this.documentoSinGuardar.set(false);
        this.pestana.set(pestana);
        if (pestana === 'historial' && this.historialAtrasado()) {
          this.historialAtrasado.set(false);
          void this.cargar();
        }
        despues?.();
      }),
    );
  }

  editar(): void {
    if (!this.puedeEditar() || !this.empleado() || this.soloLectura()) return;
    this.restaurar();
    this.aviso.set(null);
    this.invalidosAlAbrir = new Set(this.controlesEnEdicion().filter(({ invalid }) => invalid));
    this.editando.set(true);
  }

  pedirEdicion(): void {
    this.siNoHayCambios(() => this.editar());
  }

  /** Uno o dos campos se corrigen en su lugar; lo demás abre la edición en el campo que falta. */
  corregir(pendiente: PendienteVisible): void {
    const empleado = this.empleado();
    if (!empleado || !this.puedeEditar() || this.guardando()) return;
    this.siNoHayCambios(() => {
      const { arreglo } = pendiente;
      if (
        arreglo &&
        sePuedeArreglarEnElLugar(arreglo, empleado.formValue, empleado.valoresGuardados)
      ) {
        this.restaurar();
        this.aviso.set(null);
        this.invalidosAlAbrir = new Set();
        this.arreglo.set(pendiente);
        this.enfocar(() => this.host.nativeElement.querySelector('.arreglo :is(input, button)'));
        return;
      }
      this.arreglo.set(null);
      this.pestana.set(pestanaDePendiente(pendiente));
      this.editar();
      this.enfocarCampo(pendiente.campos[0]);
    });
  }

  cancelarArreglo(): void {
    const pendiente = this.arreglo();
    this.siNoHayCambios(() => {
      this.dejarDeEditar();
      this.aviso.set(null);
      if (pendiente) this.enfocarRecuadro(pendiente.id);
    });
  }

  /** Desde «También falta…» al recuadro de ese dato, en su pestaña. */
  irAlPendiente(pendiente: PendienteVisible): void {
    this.elegirPestana(pestanaDePendiente(pendiente), () => this.enfocarRecuadro(pendiente.id));
  }

  pedirCambioEstado(empleado: EmpleadoFichaDetalle): void {
    this.siNoHayCambios(() => {
      this.dejarDeEditar();
      (empleado.estado === 'inactivo' ? this.reactivar : this.desactivar).emit(empleado);
    });
  }

  cancelar(): void {
    this.siNoHayCambios(() => this.dejarDeEditar());
  }

  cerrar(): void {
    if (this.guardando() || this.validando() || this.confirmacion()) return;
    this.siNoHayCambios(() => void this.router.navigate(['/empleados']));
  }

  confirmar(): void {
    const pendiente = this.confirmacion();
    this.confirmacion.set(null);
    pendiente?.alConfirmar();
  }

  cancelarConfirmacion(): void {
    this.confirmacion.set(null);
  }

  guardar(): void {
    if ((!this.editando() && !this.arreglo()) || this.guardando()) return;

    const controles = this.controlesEnEdicion();
    controles.forEach((control) => {
      control.markAsTouched();
      control.updateValueAndValidity({ emitEvent: false });
    });
    if (controles.some((c) => c.invalid && (c.dirty || !this.invalidosAlAbrir.has(c)))) {
      this.aviso.set({ texto: 'Revise los datos marcados para guardar.', error: true });
      this.enfocarPendiente();
      return;
    }

    const sigueFaltando = this.faltaDespuesDelArreglo();
    if (sigueFaltando) {
      this.aviso.set({ texto: sigueFaltando, error: true });
      return;
    }

    const relacion = this.form.controls.contrato.controls.relacionLaboral.value;
    const relacionGuardada = this.empleado()?.formValue.contrato['relacionLaboral'];
    if (relacion === 'HONORARIOS' && relacionGuardada !== 'HONORARIOS') {
      this.confirmacion.set({
        titulo: 'Cambiar a boleta de honorarios',
        mensaje:
          'Al guardar se borran los datos de jornada, previsión, salud y APVI: no corresponden a una boleta de honorarios. Deja de entrar a la nómina.',
        confirmar: 'Cambiar y guardar',
        cancelar: 'Cancelar',
        peligro: true,
        alConfirmar: () => void this.guardarSecciones(),
      });
      return;
    }
    void this.guardarSecciones();
  }

  pedirValidacion(): void {
    this.confirmacion.set({
      titulo: '¿Validar esta ficha?',
      mensaje:
        'El trabajador podrá entrar a la nómina de los meses en que su contrato esté vigente.',
      confirmar: 'Validar ficha',
      cancelar: 'Cancelar',
      alConfirmar: () => void this.validar(),
    });
  }

  private async validar(): Promise<void> {
    const empleado = this.empleado();
    if (!empleado || !this.puedeValidar() || this.validando()) return;
    this.validando.set(true);
    this.aviso.set(null);
    try {
      const actualizado = await this.empleadosService.validarFichaParaRemuneraciones(
        empleado.id,
        mapFichaGuardadaToPayload(empleado, this.catalogos()),
        this.periodoActivo.periodoYm(),
      );
      if (actualizado) this.mostrar(actualizado);
      this.huboCambios.set(true);
      this.aviso.set({ texto: 'Ficha validada: ya puede entrar a la nómina.', error: false });
    } catch (error: unknown) {
      this.aviso.set({
        texto: mensajeErrorSupabaseParaUsuario(error, 'validar la ficha'),
        error: true,
      });
    } finally {
      this.validando.set(false);
    }
  }

  private async guardarSecciones(): Promise<void> {
    const secciones = this.seccionesModificadas();
    if (secciones.length === 0) {
      this.dejarDeEditar();
      return;
    }

    const veniaDeArreglo = this.arreglo() !== null;
    this.guardando.set(true);
    this.aviso.set(null);
    // Se toma una vez: cada sección escribe solo lo suyo del mismo formulario.
    const payload = mapFichaRawToPayload(this.form.getRawValue(), this.catalogos());
    let actualizado: EmpleadoFichaDetalle | null = null;
    try {
      for (const seccion of secciones) {
        actualizado = await this.empleadosService.guardarSeccionFicha(
          this.empleadoId(),
          seccion,
          payload,
          this.periodoActivo.periodoYm(),
        );
        this.huboCambios.set(true);
        this.gruposDe(seccion).forEach((grupo) => grupo.markAsPristine());
      }
      if (actualizado) this.mostrar(actualizado);
      this.dejarDeEditar();
      this.aviso.set({ texto: 'Ficha actualizada.', error: false });
      if (veniaDeArreglo) this.enfocarSiguiente();
    } catch (error: unknown) {
      const motivo = mensajeErrorSupabaseParaUsuario(error, 'guardar la ficha');
      // Lo que falló sigue escrito en el formulario para volver a intentarlo.
      if (actualizado) this.empleado.set(actualizado);
      this.aviso.set({
        texto: actualizado ? `Se guardó solo una parte de la ficha. ${motivo}` : motivo,
        error: true,
      });
    } finally {
      this.guardando.set(false);
    }
  }

  private seccionesModificadas(): SeccionGuardable[] {
    return (['general', 'laboral', 'prevision', 'pago'] as const).filter((seccion) =>
      this.gruposDe(seccion).some(({ dirty }) => dirty),
    );
  }

  private gruposDe(seccion: SeccionGuardable): AbstractControl[] {
    const { datosPersonales, contacto, contrato, perfilLaboral, previsionSalud, bancario } =
      this.form.controls;
    switch (seccion) {
      case 'general':
        return [datosPersonales, contacto];
      case 'laboral':
        return [contrato, perfilLaboral];
      case 'prevision':
        return [previsionSalud];
      case 'pago':
        return [bancario];
    }
  }

  /** Campos que se ven en la pestaña abierta. */
  private controlesEnEdicion(): AbstractControl[] {
    const arreglo = this.arreglo()?.arreglo;
    if (arreglo) {
      return CAMPOS_ARREGLO[arreglo].flatMap((campo) => this.form.get(campo) ?? []);
    }
    const { datosPersonales, contacto, contrato, perfilLaboral, previsionSalud, bancario } =
      this.form.controls;
    const { cargas, cargasMaternales, cargasInvalidas, idTramoCarga, ...laborales } =
      contrato.controls;
    switch (this.pestana()) {
      case 'trabajo':
        return [...Object.values(laborales), ...Object.values(perfilLaboral.controls)];
      case 'prevision':
        return [
          ...Object.values(previsionSalud.controls),
          cargas,
          cargasMaternales,
          cargasInvalidas,
          idTramoCarga,
        ];
      case 'pago-contacto':
        return [bancario, datosPersonales, contacto].flatMap(({ controls }) =>
          Object.values<AbstractControl>(controls),
        );
      case 'vacaciones':
      case 'documentos':
      case 'historial':
        return [];
    }
  }

  private hayCambios(): boolean {
    return (this.editando() || this.arreglo() !== null) && this.form.dirty;
  }

  private siNoHayCambios(continuar: () => void): void {
    if (this.guardando()) return;
    const hayCambios = this.hayCambios();
    this.cambiosSinGuardar.antesDePerder(hayCambios, () => {
      if (hayCambios) this.dejarDeEditar();
      continuar();
    });
  }

  private dejarDeEditar(): void {
    this.editando.set(false);
    this.arreglo.set(null);
    this.restaurar();
  }

  private mostrar(empleado: EmpleadoFichaDetalle): void {
    this.empleado.set(empleado);
    this.restaurar();
  }

  private restaurar(): void {
    const empleado = this.empleado();
    if (!empleado) return;
    this.form.patchValue(empleado.formValue);
    this.formService.recordarTipoGuardado(
      this.form,
      empleado.valoresGuardados.contrato['tipoContrato'] as string | null,
    );
    // El campo solo admite dígitos: «DRAFT-98765», el número temporal del alta, quedaría como una
    // cuenta verdadera.
    if (esCuentaBorrador(empleado.valoresGuardados.bancario['numeroCuenta'] as string | null)) {
      this.form.controls.bancario.controls.numeroCuenta.setValue('');
    }
    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  /** La nómina puede pedir una sección; si no, se abre donde está lo primero que falta. */
  private abrirDatoPendiente(): void {
    const seccion = this.contextoNomina?.seccion;
    if (!this.empleado()) return;
    // Al cerrar la ventana del contrato o de Vacaciones se abre donde estaba.
    const pedida = this.route.snapshot.queryParamMap.get('pestana');
    if (
      (pedida === 'documentos' || pedida === 'vacaciones') &&
      this.pestanas().some(({ id }) => id === pedida)
    ) {
      this.pestana.set(pedida);
      return;
    }
    if (seccion) {
      this.pestana.set(pestanaDeBloque(seccion));
      return;
    }
    const pendientes = this.pendientes();
    const primero =
      pendientes.find(({ obligatorio }) => obligatorio) ??
      (this.contextoNomina ? pendientes[0] : undefined);
    if (primero) this.pestana.set(pestanaDePendiente(primero));
  }

  /** El arreglo guarda solo si resuelve lo suyo, con la misma regla de la ficha. */
  private faltaDespuesDelArreglo(): string | null {
    const arreglo = this.arreglo();
    const empleado = this.empleado();
    if (!arreglo?.arreglo || !empleado) return null;
    const { pendientes } = evaluarCompletitudYAptitudEmpleado({
      payload: mapFichaGuardadaToPayload(
        { ...empleado, valoresGuardados: this.form.getRawValue() },
        this.catalogos(),
      ),
      pasoAltaAvanzada: empleado.pasoAltaAvanzada,
      perfilLaboralRpc: this.perfil(),
    });
    const campos = CAMPOS_ARREGLO[arreglo.arreglo];
    const falta = pendientes.find(
      ({ campo, obligatorio }) => obligatorio && !!campo && campos.includes(campo),
    );
    return falta ? textoPendienteFicha(falta) : null;
  }

  private enfocarPendiente(): void {
    this.enfocar(() => buscarPrimerControlNgInvalido(this.host.nativeElement));
  }

  private enfocarCampo(campo: string): void {
    this.enfocar(() => {
      const host = this.host.nativeElement;
      return (
        buscarControlPorRuta(host, campo) ??
        buscarControlPorRuta(host, campo.split('.').at(-1)) ??
        buscarPrimerControlNgInvalido(host)
      );
    });
  }

  private enfocarRecuadro(id: string): void {
    this.enfocar(() =>
      this.host.nativeElement.querySelector(`[data-pendiente="${id}"] .pendiente__accion button`),
    );
  }

  /** Tras un arreglo: el siguiente dato que falta y, si era el último, la acción que toca. */
  private enfocarSiguiente(): void {
    this.enfocar(() => {
      const host = this.host.nativeElement;
      return (
        host.querySelector('.pendiente__accion button') ??
        host.querySelector('.ficha__tambien button') ??
        host.querySelector('.ficha__pie .ficha__boton')
      );
    });
  }

  private enfocar(buscar: () => HTMLElement | null): void {
    afterNextRender(
      () => {
        const elemento = buscar();
        if (elemento) enfocarElemento(elemento);
      },
      { injector: this.injector },
    );
  }

  private async cargarPerfil(idPersona: number, periodoYm: string): Promise<void> {
    if (!/^\d{4}-\d{2}$/.test(periodoYm)) return;
    let perfil: PerfilLaboralPersona | null = null;
    try {
      perfil = await this.empleadosService.obtenerPerfilLaboralPersona(idPersona, periodoYm);
    } catch {
      // Sin este dato la edad se calcula con las fechas de la ficha.
    }
    if (idPersona === this.empleadoId()) this.perfil.set(perfil);
  }
}

function contarCambios(control: AbstractControl): number {
  return control instanceof FormGroup
    ? Object.values(control.controls).reduce((total, hijo) => total + contarCambios(hijo), 0)
    : Number(control.dirty);
}
