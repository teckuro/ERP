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
import type { AbstractControl } from '@angular/forms';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronRight } from 'lucide-angular/src/icons';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorSupabaseParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import {
  GridPestanasComponent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { EstadoVacioComponent } from '../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { FichaEmpleadoEdicionComponent } from '../../components/ficha-empleado-edicion/ficha-empleado-edicion.component';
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
import { textoPendienteFicha } from '../../rules/empleado-pendientes-ficha.rules';
import { leerContextoCompletarFicha } from '../../rules/enlace-completar-ficha.rules';
import {
  buildFaltantesCriticosDedup,
  construirPuedeValidarRemuneraciones,
  type FaltanteFichaEmpleado,
} from '../../rules/ficha-empleado-presentacion.rules';
import { EmpleadosCatalogosService } from '../../services/empleados-catalogos.service';
import { EmpleadosFormOrchestratorService } from '../../services/empleados-form-orchestrator.service';
import { EmpleadosService } from '../../services/empleados.service';
import {
  buscarPrimerControlNgInvalido,
  enfocarElemento,
} from '../../utils/empleado-alta-foco.util';
import { evaluarCompletitudYAptitudEmpleado } from '../../utils/empleado-completitud.rules';
import {
  PESTANAS_FICHA,
  bloquesFicha,
  pestanaDeBloque,
  type PestanaFicha,
} from '../../utils/ficha-empleado-panel.presenter';
import { etiquetaEstadoEmpleado } from '../../utils/tabla-empleados-listado.presenter';
import { FichaVacacionesContainer } from '../ficha-vacaciones-container/ficha-vacaciones-container';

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
    EstadoVacioComponent,
    FichaEmpleadoEdicionComponent,
    FichaVacacionesContainer,
    GridPestanasComponent,
    LucideAngularModule,
    MessageBoxComponent,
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
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** El cambio de estado lo hace el listado, que revisa las nóminas y pide la confirmación. */
  readonly desactivar = output<EmpleadoFichaDetalle>();
  readonly reactivar = output<EmpleadoFichaDetalle>();

  readonly irIcon = ChevronRight;
  readonly empleadoId = Number(this.route.snapshot.paramMap.get('id'));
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
  readonly guardando = signal(false);
  readonly validando = signal(false);
  readonly aviso = signal<AvisoFicha | null>(null);
  readonly confirmacion = signal<ConfirmacionFicha | null>(null);
  /** El listado se vuelve a leer al cerrar si aquí se guardó algo. */
  readonly huboCambios = signal(false);

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().empleados.editar);
  /** Pestañas que no se editan desde la ficha. */
  readonly soloLectura = computed(() => ['vacaciones', 'historial'].includes(this.pestana()));
  readonly subtitulo = computed(() => {
    const empleado = this.empleado();
    if (!empleado) return '';
    const estado =
      empleado.estado === 'activo' ? '' : etiquetaEstadoEmpleado(empleado.estado).toLowerCase();
    return [empleado.rut, estado].filter(Boolean).join(', ');
  });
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
    return empleado ? bloquesFicha(this.pestana(), empleado, this.catalogos()) : [];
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
  /** Cada pestaña dice cuántos datos le faltan. */
  readonly pestanas = computed((): GridPestana<PestanaFicha>[] => {
    const faltantes = this.empleado()?.pasoAltaAvanzada === null ? this.faltantes() : [];
    // Honorarios no tiene feriado, y sin contrato no hay de qué mostrarlo.
    const empleado = this.empleado();
    const sinVacaciones =
      empleado?.idContrato == null ||
      empleado.valoresGuardados.contrato['relacionLaboral'] === 'HONORARIOS';
    return PESTANAS_FICHA.filter(({ id }) => id !== 'vacaciones' || !sinVacaciones).map(
      (opcion) => {
        const count = faltantes.filter((f) => pestanaDeBloque(f.claveBloque) === opcion.id).length;
        return count > 0 ? { ...opcion, count } : opcion;
      },
    );
  });
  readonly faltantesPestana = computed(() =>
    this.faltantes().filter(({ claveBloque }) => pestanaDeBloque(claveBloque) === this.pestana()),
  );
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

  /** Datos que ya venían mal al abrir la edición: se avisan, pero no impiden guardar lo demás. */
  private invalidosAlAbrir = new Set<AbstractControl>();

  constructor() {
    effect(() => {
      const id = this.empleado()?.id;
      const periodo = this.periodoActivo.periodoYm();
      if (id && periodo) void this.cargarPerfil(id, periodo);
    });
  }

  async ngOnInit(): Promise<void> {
    if (!Number.isInteger(this.empleadoId) || this.empleadoId <= 0) {
      this.mensajeError.set('El enlace no corresponde a un trabajador.');
      this.cargando.set(false);
      return;
    }
    this.formService.configureFormBehavior(this.form, this.destroyRef, () => this.catalogos());
    await this.cargar();
    this.abrirDatoPendiente();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.mensajeError.set('');
    try {
      const [catalogos, empleado] = await Promise.all([
        this.catalogosService.obtenerFormulario(),
        this.empleadosService.obtenerPorId(this.empleadoId),
      ]);
      this.catalogos.set(catalogos);
      this.formService.applyCatalogDefaults(this.form, catalogos);
      if (empleado) {
        this.mostrar(empleado);
      } else {
        this.mensajeError.set('No se encontró la ficha de este trabajador.');
      }
    } catch (error: unknown) {
      this.mensajeError.set(
        mensajeErrorSupabaseParaUsuario(error, 'cargar la ficha del trabajador'),
      );
    } finally {
      this.cargando.set(false);
    }
  }

  /** Resultado de activar o desactivar, que hace el listado. */
  async mostrarResultado(texto: string, error: boolean): Promise<void> {
    await this.cargar();
    this.aviso.set({ texto, error });
  }

  elegirPestana(pestana: PestanaFicha): void {
    if (pestana === this.pestana()) return;
    this.siNoHayCambios(() => {
      this.dejarDeEditar();
      this.aviso.set(null);
      this.pestana.set(pestana);
    });
  }

  editar(): void {
    if (!this.puedeEditar() || !this.empleado() || this.soloLectura()) return;
    this.restaurar();
    this.aviso.set(null);
    this.invalidosAlAbrir = new Set(this.controlesEnEdicion().filter(({ invalid }) => invalid));
    this.editando.set(true);
  }

  /** Lleva al dato que falta: su pestaña, en edición y con el cursor en el primer campo pendiente. */
  completar(faltante: FaltanteFichaEmpleado): void {
    this.pestana.set(pestanaDeBloque(faltante.claveBloque));
    this.editar();
    this.enfocarPendiente();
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

  guardar(): void {
    if (!this.editando() || this.guardando()) return;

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

    this.guardando.set(true);
    this.aviso.set(null);
    // Se toma una vez: cada sección escribe solo lo suyo del mismo formulario.
    const payload = mapFichaRawToPayload(this.form.getRawValue(), this.catalogos());
    let actualizado: EmpleadoFichaDetalle | null = null;
    try {
      for (const seccion of secciones) {
        actualizado = await this.empleadosService.guardarSeccionFicha(
          this.empleadoId,
          seccion,
          payload,
        );
        this.huboCambios.set(true);
        this.gruposDe(seccion).forEach((grupo) => grupo.markAsPristine());
      }
      if (actualizado) this.mostrar(actualizado);
      this.dejarDeEditar();
      this.aviso.set({ texto: 'Ficha actualizada.', error: false });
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
    const { datosPersonales, contacto, contrato, perfilLaboral, previsionSalud, bancario } =
      this.form.controls;
    const { cargas, idTramoCarga, ...laborales } = contrato.controls;
    switch (this.pestana()) {
      case 'trabajo':
        return [...Object.values(laborales), ...Object.values(perfilLaboral.controls)];
      case 'prevision':
        return [...Object.values(previsionSalud.controls), cargas, idTramoCarga];
      case 'pago-contacto':
        return [bancario, datosPersonales, contacto].flatMap(({ controls }) =>
          Object.values<AbstractControl>(controls),
        );
      case 'vacaciones':
      case 'historial':
        return [];
    }
  }

  private siNoHayCambios(continuar: () => void): void {
    if (this.guardando()) return;
    if (!this.editando() || !this.form.dirty) {
      continuar();
      return;
    }
    this.confirmacion.set({
      titulo: 'Hay cambios sin guardar',
      mensaje: 'Si continúa, se pierde lo que escribió en esta ficha.',
      confirmar: 'Descartar cambios',
      cancelar: 'Seguir editando',
      peligro: true,
      alConfirmar: () => {
        this.dejarDeEditar();
        continuar();
      },
    });
  }

  private dejarDeEditar(): void {
    this.editando.set(false);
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
    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  private abrirDatoPendiente(): void {
    if (!this.contextoNomina || !this.empleado()) return;
    const bloque = this.contextoNomina.seccion ?? this.faltantes()[0]?.claveBloque;
    if (bloque) this.pestana.set(pestanaDeBloque(bloque));
  }

  private enfocarPendiente(): void {
    afterNextRender(
      () => {
        const campo = buscarPrimerControlNgInvalido(this.host.nativeElement);
        if (campo) enfocarElemento(campo);
      },
      { injector: this.injector },
    );
  }

  private async cargarPerfil(idPersona: number, periodoYm: string): Promise<void> {
    if (!/^\d{4}-\d{2}$/.test(periodoYm)) return;
    try {
      this.perfil.set(
        await this.empleadosService.obtenerPerfilLaboralPersona(idPersona, periodoYm),
      );
    } catch {
      // Sin este dato la edad se calcula con las fechas de la ficha.
      this.perfil.set(null);
    }
  }
}
