import { DestroyRef, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { merge } from 'rxjs';

import { EmpleadoEstado } from '../models/empleado-listado.model';
import { EmpleadoFormCatalogos, TramoCargaCatalogOption } from '../models/empleado-catalogos.model';
import { EmpleadoFormGroup } from '../models/empleado-form.model';
import {
  CasaParticularModalidad,
  CasaParticularRegistroDtEstado,
  CausalExclusionJornada,
  EmpleadoSexo,
  RelacionLaboral,
  TipoContrato,
  TipoEstadoCivil,
  TipoGratificacion,
  TipoRegimenPrevisional,
  RegimenApv,
  TipoTrabajoPesado,
} from '../models/empleado.model';
import { buildTodayValue } from '../utils/empleado-form-defaults';
import {
  formatRutInput,
  onlyDigits,
  setNormalizedTextValue,
} from '../utils/empleado-form.normalizers';
import {
  atLeastOneArrayValueValidator,
  cargasDentroDelTotal,
  digitsOnlyValidator,
  indefinidoDespuesDelIngreso,
  notFutureDateValidator,
  personNameValidator,
  passportValidator,
  phoneFormatValidator,
  rutOrPassportValidator,
  rutValidator,
} from '../utils/empleado-form.validators';
import { esContratoConPlazo } from '../rules/contrato-previred.rules';
import { requiereSaludEnFicha } from '../rules/sin-prevision.rules';

@Injectable({
  providedIn: 'root',
})
export class EmpleadosFormOrchestratorService {
  private readonly tramoCargaTouchedByForm = new WeakMap<EmpleadoFormGroup, boolean>();
  private readonly partioConPlazo = new WeakMap<EmpleadoFormGroup, boolean>();

  createForm(): EmpleadoFormGroup {
    return new FormGroup({
      datosPersonales: new FormGroup(
        {
          rut: new FormControl('', {
            nonNullable: true,
            validators: [rutValidator],
          }),
          nombres: new FormControl('', {
            nonNullable: true,
            validators: [Validators.required, Validators.maxLength(60), personNameValidator],
          }),
          apellidoPaterno: new FormControl('', {
            nonNullable: true,
            validators: [Validators.required, Validators.maxLength(80), personNameValidator],
          }),
          apellidoMaterno: new FormControl('', {
            nonNullable: true,
            validators: [Validators.maxLength(80), personNameValidator],
          }),
          fechaNacimiento: new FormControl('', {
            nonNullable: true,
            validators: [Validators.required, notFutureDateValidator],
          }),
          sexo: new FormControl<EmpleadoSexo | null>(null, {
            validators: [Validators.required],
          }),
          pasaporte: new FormControl('', {
            nonNullable: true,
            validators: [passportValidator],
          }),
          idPais: new FormControl<number | null>(null, {
            validators: [Validators.required],
          }),
          estadoCivil: new FormControl<TipoEstadoCivil | null>(null, {
            validators: [Validators.required],
          }),
        },
        { validators: [rutOrPassportValidator] },
      ),
      contacto: new FormGroup({
        email: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.email, Validators.maxLength(120)],
        }),
        telefono: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(20), phoneFormatValidator],
        }),
        direccion: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(180)],
        }),
        numeroDireccion: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(20), digitsOnlyValidator],
        }),
        departamentoDireccion: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(50)],
        }),
        observacionesDireccion: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(250)],
        }),
        idComuna: new FormControl<number | null>(null),
      }),
      contrato: new FormGroup({
        relacionLaboral: new FormControl<RelacionLaboral>('CONTRATO', {
          nonNullable: true,
          validators: [Validators.required],
        }),
        idSucursal: new FormControl<number | null>(null),
        idDepartamentoEmpresa: new FormControl<number | null>(null),
        idCentroCosto: new FormControl<number | null>(null),
        cargo: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(60)],
        }),
        fechaContrato: new FormControl(buildTodayValue(), {
          nonNullable: true,
          validators: [Validators.required],
        }),
        tipoContrato: new FormControl<TipoContrato | null>(null, {
          validators: [Validators.required],
        }),
        idTipoTrabajador: new FormControl<number | null>(null, {
          validators: [Validators.required],
        }),
        idTipoJornada: new FormControl<number | null>(null, {
          validators: [Validators.required],
        }),
        seguroCesantia: new FormControl(true, {
          nonNullable: true,
        }),
        excluidoLimiteJornada: new FormControl(false, {
          nonNullable: true,
        }),
        causalExclusionJornada: new FormControl<CausalExclusionJornada | null>(null),
        justificacionExclusionJornada: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(500)],
        }),
        tipoTrabajoPesado: new FormControl<TipoTrabajoPesado | null>(null),
        casaParticularModalidad: new FormControl<CasaParticularModalidad | null>(null),
        casaParticularLabores: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(500)],
        }),
        casaParticularDomicilioEspecifico: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(250)],
        }),
        casaParticularAsistenciaCuidado: new FormControl(false, {
          nonNullable: true,
        }),
        casaParticularRegistroDtEstado: new FormControl<CasaParticularRegistroDtEstado | null>(null),
        casaParticularRegistroDtFecha: new FormControl('', {
          nonNullable: true,
        }),
        casaParticularRegistroDtFolio: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(100)],
        }),
        fechaIngreso: new FormControl(buildTodayValue(), {
          nonNullable: true,
          validators: [Validators.required],
        }),
        fechaTermino: new FormControl('', {
          nonNullable: true,
        }),
        causalTerminoLre: new FormControl<number | null>(null),
        indefinidoDesde: new FormControl('', {
          nonNullable: true,
          validators: [indefinidoDespuesDelIngreso],
        }),
        sueldoBase: new FormControl<number | null>(null, {
          validators: [Validators.required, Validators.min(1)],
        }),
        idMoneda: new FormControl<number | null>(null),
        sueldoVariable: new FormControl(false, {
          nonNullable: true,
        }),
        cargas: new FormControl<number | null>(0, {
          validators: [Validators.min(0)],
        }),
        cargasMaternales: new FormControl<number | null>(0, {
          validators: [Validators.min(0), cargasDentroDelTotal],
        }),
        cargasInvalidas: new FormControl<number | null>(0, {
          validators: [Validators.min(0), cargasDentroDelTotal],
        }),
        horasSemanales: new FormControl<number | null>(null, {
          validators: [Validators.required, Validators.min(1)],
        }),
        diasSemanales: new FormControl<number | null>(5, {
          validators: [Validators.required, Validators.min(1), Validators.max(7)],
        }),
        distribucionJornada: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(250)],
        }),
        tiempoColacionMinutos: new FormControl<number | null>(null, {
          validators: [Validators.min(0), Validators.max(600)],
        }),
        tipoGratificacion: new FormControl<TipoGratificacion | null>(null, {
          validators: [Validators.required],
        }),
        gratificacionProporcional: new FormControl(false, {
          nonNullable: true,
        }),
        semanaCorridaActiva: new FormControl(false, {
          nonNullable: true,
        }),
        semanaCorridaDiasLaborables: new FormControl<number[]>([], {
          nonNullable: true,
        }),
        zonaExtremaActiva: new FormControl(false, {
          nonNullable: true,
        }),
        zonaExtremaTerritorio: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(150)],
        }),
        zonaExtremaPorcentaje: new FormControl<number | null>(null, {
          validators: [Validators.min(0)],
        }),
        estado: new FormControl<EmpleadoEstado>('en_proceso', {
          nonNullable: true,
          validators: [Validators.required],
        }),
        idTramoCarga: new FormControl<number | null>(null),
      }),
      perfilLaboral: new FormGroup({
        pensionado: new FormControl(false, {
          nonNullable: true,
        }),
        pensionadoInvalidezParcial: new FormControl(false, {
          nonNullable: true,
        }),
        pensionadoInvalidezTotal: new FormControl(false, {
          nonNullable: true,
        }),
        exentoCotizacionPension: new FormControl(false, {
          nonNullable: true,
        }),
        trabajadorAdolescenteProtegido: new FormControl(false, {
          nonNullable: true,
        }),
        autorizacionMenorRegistrada: new FormControl(false, {
          nonNullable: true,
        }),
        tecnicoExtranjeroExento: new FormControl(false, {
          nonNullable: true,
        }),
        discapacidad: new FormControl(false, {
          nonNullable: true,
        }),
        vigenciaInicio: new FormControl(buildTodayValue(), {
          nonNullable: true,
          validators: [Validators.required],
        }),
        vigenciaFin: new FormControl('', {
          nonNullable: true,
        }),
        respaldoRegistrado: new FormControl(false, {
          nonNullable: true,
        }),
        observacion: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(250)],
        }),
      }),
      previsionSalud: new FormGroup({
        tipoRegimenPrevisional: new FormControl<TipoRegimenPrevisional | null>(null, {
          validators: [Validators.required],
        }),
        idAfp: new FormControl<number | null>(null),
        idMonedaCuenta2: new FormControl<number | null>(null),
        valorCuenta2: new FormControl<number | null>(null, {
          validators: [Validators.min(0)],
        }),
        idEntidadPrevisionalIps: new FormControl<number | null>(null),
        idExCajaPrevisional: new FormControl<number | null>(null),
        idRegimenExCaja: new FormControl<number | null>(null),
        nombreExCaja: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(150)],
        }),
        regimenExCaja: new FormControl('', {
          nonNullable: true,
          validators: [Validators.maxLength(150)],
        }),
        tasaExCaja: new FormControl<number | null>(null, {
          validators: [Validators.min(0)],
        }),
        idSalud: new FormControl<number | null>(null),
        idMonedaPlan: new FormControl<number | null>(null),
        valorPlan: new FormControl<number | null>(0, {
          validators: [Validators.min(0)],
        }),
        adicionalAugeGes: new FormControl<number | null>(0, {
          validators: [Validators.min(0)],
        }),
        tieneApv: new FormControl(false, {
          nonNullable: true,
        }),
        idInstitucionApv: new FormControl<number | null>(null),
        idMonedaApv: new FormControl<number | null>(null),
        montoApv: new FormControl<number | null>(null, {
          validators: [Validators.min(0)],
        }),
        idFormaPagoApv: new FormControl<number | null>(null),
        regimenApv: new FormControl<RegimenApv | null>(null),
        depositoConvenidoApvi: new FormControl<number | null>(null, {
          validators: [Validators.min(0)],
        }),
      }),
      bancario: new FormGroup({
        idBanco: new FormControl<number | null>(null, {
          validators: [Validators.required],
        }),
        idTipoCuentaBancaria: new FormControl<number | null>(null, {
          validators: [Validators.required],
        }),
        numeroCuenta: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(50), digitsOnlyValidator],
        }),
      }),
    });
  }

  configureFormBehavior(
    form: EmpleadoFormGroup,
    destroyRef: DestroyRef,
    getCatalogos: () => EmpleadoFormCatalogos,
  ): void {
    this.configureInputNormalization(form, destroyRef);
    this.configureContratoBehavior(form, destroyRef, getCatalogos);
    this.configurePrevisionSaludBehavior(form, destroyRef, getCatalogos);
    this.updateBancarioValidators(form);
  }

  /** Re-sincroniza validadores tras cambio de relación laboral (p. ej. honorarios sin emitEvent). */
  sincronizarValidadoresPorRelacionLaboral(
    form: EmpleadoFormGroup,
    catalogos: EmpleadoFormCatalogos,
  ): void {
    this.updateContratoValidators(form);
    this.updatePrevisionSaludValidators(form, catalogos);
    this.updateBancarioValidators(form);
    form.updateValueAndValidity({ emitEvent: false });
  }

  /**
   * No autocompletar catálogos: la opción vacía y null en controles marcan pendiente explícito.
   * (Defaults técnicos solo en payload de borrador si la persistencia lo exige; ver mapper borrador.)
   */
  applyCatalogDefaults(form: EmpleadoFormGroup, catalogos: EmpleadoFormCatalogos): void {
    void catalogos;
    this.ensureDepartamentoDefault(form, catalogos);
    this.ensureTramoCargaSelection(form, catalogos);
    this.ensurePrevisionDefaults(form, catalogos);
  }

  private configureInputNormalization(form: EmpleadoFormGroup, destroyRef: DestroyRef): void {
    const datosPersonales = form.controls.datosPersonales.controls;
    const contacto = form.controls.contacto.controls;
    const bancario = form.controls.bancario.controls;

    datosPersonales.rut.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((value) => setNormalizedTextValue(datosPersonales.rut, formatRutInput(value)));

    contacto.numeroDireccion.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((value) =>
        setNormalizedTextValue(contacto.numeroDireccion, onlyDigits(value, 20)),
      );

    bancario.numeroCuenta.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((value) => setNormalizedTextValue(bancario.numeroCuenta, onlyDigits(value, 50)));
  }

  /** Si el contrato guardado tiene plazo, pasarlo a indefinido exige la fecha: Previred la pide. */
  recordarTipoGuardado(form: EmpleadoFormGroup, tipo: string | null | undefined): void {
    this.partioConPlazo.set(form, esContratoConPlazo(tipo));
    this.updateContratoValidators(form);
  }

  private configureContratoBehavior(
    form: EmpleadoFormGroup,
    destroyRef: DestroyRef,
    getCatalogos: () => EmpleadoFormCatalogos,
  ): void {
    const controls = form.controls.contrato.controls;

    controls.relacionLaboral.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      this.updateContratoValidators(form);
      this.updatePrevisionSaludValidators(form, getCatalogos());
      this.updateBancarioValidators(form);
    });

    controls.tipoContrato.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe((tipo) => {
      if (tipo === 'INDEFINIDO') {
        controls.fechaTermino.setValue('', { emitEvent: false });
      } else {
        controls.indefinidoDesde.setValue('', { emitEvent: false });
      }

      if (tipo !== 'CASA_PARTICULAR') {
        controls.casaParticularModalidad.setValue(null, { emitEvent: false });
        controls.casaParticularLabores.setValue('', { emitEvent: false });
        controls.casaParticularDomicilioEspecifico.setValue('', { emitEvent: false });
        controls.casaParticularAsistenciaCuidado.setValue(false, { emitEvent: false });
        controls.casaParticularRegistroDtEstado.setValue(null, { emitEvent: false });
        controls.casaParticularRegistroDtFecha.setValue('', { emitEvent: false });
        controls.casaParticularRegistroDtFolio.setValue('', { emitEvent: false });
      }

      this.updateContratoValidators(form);
    });

    controls.excluidoLimiteJornada.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((enabled) => {
        if (!enabled) {
          controls.causalExclusionJornada.setValue(null, { emitEvent: false });
          controls.justificacionExclusionJornada.setValue('', { emitEvent: false });
        }

        this.updateContratoValidators(form);
      });

    controls.casaParticularRegistroDtEstado.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((estado) => {
        if (estado !== 'REGISTRADO') {
          controls.casaParticularRegistroDtFecha.setValue('', { emitEvent: false });
          controls.casaParticularRegistroDtFolio.setValue('', { emitEvent: false });
        }

        this.updateContratoValidators(form);
      });

    controls.idSucursal.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.ensureDepartamentoDefault(form, getCatalogos()));

    controls.sueldoBase.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.ensureTramoCargaSelection(form, getCatalogos()));

    controls.fechaIngreso.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((fechaIngreso) => {
        this.syncPerfilLaboralVigenciaInicio(form, fechaIngreso);
        controls.indefinidoDesde.updateValueAndValidity({ emitEvent: false });
      });

    this.syncPerfilLaboralVigenciaInicio(form, controls.fechaIngreso.value);

    // Cada uno se valida contra los otros: al cambiar uno se revisan los tres.
    merge(
      controls.cargas.valueChanges,
      controls.cargasMaternales.valueChanges,
      controls.cargasInvalidas.valueChanges,
    )
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => {
        if (!controls.cargas.value) {
          controls.cargasMaternales.setValue(0, { emitEvent: false });
          controls.cargasInvalidas.setValue(0, { emitEvent: false });
        }
        controls.cargasMaternales.updateValueAndValidity({ emitEvent: false });
        controls.cargasInvalidas.updateValueAndValidity({ emitEvent: false });
      });

    controls.idTramoCarga.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      if (controls.idTramoCarga.dirty) {
        this.tramoCargaTouchedByForm.set(form, true);
      }
    });

    controls.semanaCorridaActiva.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((enabled) => {
        if (!enabled) {
          controls.semanaCorridaDiasLaborables.setValue([], { emitEvent: false });
        }

        this.updateContratoValidators(form);
      });

    controls.zonaExtremaActiva.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((enabled) => {
        if (!enabled) {
          controls.zonaExtremaTerritorio.setValue('', { emitEvent: false });
          controls.zonaExtremaPorcentaje.setValue(null, { emitEvent: false });
        }

        this.updateContratoValidators(form);
      });

    this.updateContratoValidators(form);
  }

  private syncPerfilLaboralVigenciaInicio(form: EmpleadoFormGroup, fechaIngreso: string): void {
    const control = form.controls.perfilLaboral.controls.vigenciaInicio;
    const value = fechaIngreso?.trim();

    if (!value) {
      return;
    }

    if (!control.value || control.pristine) {
      control.setValue(value, { emitEvent: false });
      control.markAsPristine();
    }
  }

  private updateContratoValidators(form: EmpleadoFormGroup): void {
    const controls = form.controls.contrato.controls;
    const esHonorarios = controls.relacionLaboral.value === 'HONORARIOS';
    const requiereTermino =
      !esHonorarios &&
      controls.tipoContrato.value !== null &&
      controls.tipoContrato.value !== 'INDEFINIDO' &&
      controls.tipoContrato.value !== 'CASA_PARTICULAR';
    const semanaCorridaActiva = !esHonorarios && controls.semanaCorridaActiva.value;
    const zonaExtremaActiva = !esHonorarios && controls.zonaExtremaActiva.value;
    const casaParticularActiva = !esHonorarios && controls.tipoContrato.value === 'CASA_PARTICULAR';
    const registroDtActivo = casaParticularActiva && controls.casaParticularRegistroDtEstado.value === 'REGISTRADO';
    const exclusionJornadaActiva = !esHonorarios && controls.excluidoLimiteJornada.value === true;

    // E6: el correo es obligatorio solo en contrato dependiente (entrega de liquidaciones).
    this.setControlValidators(
      form.controls.contacto.controls.email,
      esHonorarios
        ? [Validators.email, Validators.maxLength(120)]
        : [Validators.required, Validators.email, Validators.maxLength(120)],
    );
    this.setControlValidators(
      controls.tipoContrato,
      esHonorarios ? [] : [Validators.required],
    );
    this.setControlValidators(
      controls.idTipoTrabajador,
      esHonorarios ? [] : [Validators.required],
    );
    this.setControlValidators(
      controls.idTipoJornada,
      esHonorarios ? [] : [Validators.required],
    );
    this.setControlValidators(
      controls.fechaContrato,
      esHonorarios ? [] : [Validators.required],
    );
    this.setControlValidators(controls.fechaTermino, requiereTermino ? [Validators.required] : []);
    this.setControlValidators(
      controls.indefinidoDesde,
      !esHonorarios &&
        controls.tipoContrato.value === 'INDEFINIDO' &&
        this.partioConPlazo.get(form)
        ? [Validators.required, indefinidoDespuesDelIngreso]
        : [indefinidoDespuesDelIngreso],
    );
    this.setControlValidators(
      controls.causalExclusionJornada,
      exclusionJornadaActiva ? [Validators.required] : [],
    );
    this.setControlValidators(
      controls.justificacionExclusionJornada,
      exclusionJornadaActiva
        ? [Validators.required, Validators.maxLength(500)]
        : [Validators.maxLength(500)],
    );
    this.setControlValidators(
      controls.casaParticularModalidad,
      casaParticularActiva ? [Validators.required] : [],
    );
    this.setControlValidators(
      controls.casaParticularLabores,
      casaParticularActiva
        ? [Validators.required, Validators.maxLength(500)]
        : [Validators.maxLength(500)],
    );
    this.setControlValidators(
      controls.casaParticularDomicilioEspecifico,
      casaParticularActiva
        ? [Validators.required, Validators.maxLength(250)]
        : [Validators.maxLength(250)],
    );
    this.setControlValidators(
      controls.casaParticularRegistroDtEstado,
      casaParticularActiva ? [Validators.required] : [],
    );
    this.setControlValidators(
      controls.casaParticularRegistroDtFecha,
      registroDtActivo ? [Validators.required] : [],
    );
    this.setControlValidators(
      controls.casaParticularRegistroDtFolio,
      registroDtActivo
        ? [Validators.required, Validators.maxLength(100)]
        : [Validators.maxLength(100)],
    );
    this.setControlValidators(
      controls.horasSemanales,
      esHonorarios ? [] : [Validators.required, Validators.min(1)],
    );
    this.setControlValidators(
      controls.diasSemanales,
      esHonorarios ? [] : [Validators.required, Validators.min(1), Validators.max(7)],
    );
    this.setControlValidators(
      controls.tipoGratificacion,
      esHonorarios ? [] : [Validators.required],
    );
    this.setControlValidators(
      controls.semanaCorridaDiasLaborables,
      semanaCorridaActiva ? [atLeastOneArrayValueValidator] : [],
    );
    this.setControlValidators(
      controls.zonaExtremaTerritorio,
      zonaExtremaActiva
        ? [Validators.required, Validators.maxLength(150)]
        : [Validators.maxLength(150)],
    );
    this.setControlValidators(
      controls.zonaExtremaPorcentaje,
      zonaExtremaActiva ? [Validators.required, Validators.min(0)] : [Validators.min(0)],
    );
  }

  private configurePrevisionSaludBehavior(
    form: EmpleadoFormGroup,
    destroyRef: DestroyRef,
    getCatalogos: () => EmpleadoFormCatalogos,
  ): void {
    const controls = form.controls.previsionSalud.controls;
    let previousTipo = controls.tipoRegimenPrevisional.value;

    controls.tipoRegimenPrevisional.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((tipo) => {
        this.handleTipoRegimenChange(form, previousTipo, tipo);
        previousTipo = tipo;
        this.ensurePrevisionDefaults(form, getCatalogos());
        this.updatePrevisionSaludValidators(form, getCatalogos());
      });

    controls.tieneApv.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe((enabled) => {
      if (!enabled) {
        this.resetApviFields(form);
      }

      this.ensurePrevisionDefaults(form, getCatalogos());
      this.updatePrevisionSaludValidators(form, getCatalogos());
    });

    controls.idMonedaCuenta2.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.updatePrevisionSaludValidators(form, getCatalogos()));

    controls.valorCuenta2.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.updatePrevisionSaludValidators(form, getCatalogos()));

    controls.idSalud.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      this.syncSaludPlanFields(form, getCatalogos());
      this.updatePrevisionSaludValidators(form, getCatalogos());
    });

    form.controls.perfilLaboral.controls.tecnicoExtranjeroExento.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.updatePrevisionSaludValidators(form, getCatalogos()));

    controls.idExCajaPrevisional.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.ensureRegimenExCajaDefault(form, getCatalogos()));

    controls.idRegimenExCaja.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.syncRegimenExCajaFields(form, getCatalogos()));

    this.syncSaludPlanFields(form, getCatalogos());
    this.updatePrevisionSaludValidators(form, getCatalogos());
  }

  private handleTipoRegimenChange(
    form: EmpleadoFormGroup,
    previousTipo: TipoRegimenPrevisional | null,
    currentTipo: TipoRegimenPrevisional | null,
  ): void {
    if (previousTipo === currentTipo) {
      return;
    }

    if (currentTipo !== 'AFP') {
      this.resetAfpFields(form);
    }

    if (currentTipo !== 'IPS') {
      this.resetIpsFields(form);
    }

    if (currentTipo === null) {
      this.resetSaludFields(form);
    }

  }

  private updatePrevisionSaludValidators(
    form: EmpleadoFormGroup,
    catalogos: EmpleadoFormCatalogos,
  ): void {
    const controls = form.controls.previsionSalud.controls;
    const esHonorarios = form.controls.contrato.controls.relacionLaboral.value === 'HONORARIOS';
    const tipo = controls.tipoRegimenPrevisional.value;
    const requiereSalud = requiereSaludEnFicha(
      tipo,
      form.controls.perfilLaboral.controls.tecnicoExtranjeroExento.value,
    );
    const tipoSalud = this.resolveSaludTipo(controls.idSalud.value, catalogos);
    const esFonasa = requiereSalud && tipoSalud === 'FONASA';
    const esIsapre = requiereSalud && tipoSalud === 'ISAPRE';
    const tieneCuenta2 =
      tipo === 'AFP' &&
      (controls.idMonedaCuenta2.value !== null || controls.valorCuenta2.value !== null);
    const requiereApvi = tipo === 'AFP' && controls.tieneApv.value;

    if (esHonorarios) {
      this.setControlValidators(controls.tipoRegimenPrevisional, []);
      this.setControlValidators(controls.idAfp, []);
      this.setControlValidators(controls.idMonedaCuenta2, []);
      this.setControlValidators(controls.valorCuenta2, [Validators.min(0)]);
      this.setControlValidators(controls.idEntidadPrevisionalIps, []);
      this.setControlValidators(controls.idExCajaPrevisional, []);
      this.setControlValidators(controls.idRegimenExCaja, []);
      this.setControlValidators(controls.nombreExCaja, [Validators.maxLength(150)]);
      this.setControlValidators(controls.regimenExCaja, [Validators.maxLength(150)]);
      this.setControlValidators(controls.tasaExCaja, [Validators.min(0)]);
      this.setControlValidators(controls.idSalud, []);
      this.setControlValidators(controls.idMonedaPlan, []);
      this.setControlValidators(controls.valorPlan, [Validators.min(0)]);
      this.setControlValidators(controls.adicionalAugeGes, [Validators.min(0)]);
      this.setControlValidators(controls.idInstitucionApv, []);
      this.setControlValidators(controls.idMonedaApv, []);
      this.setControlValidators(controls.montoApv, [Validators.min(0)]);
      this.setControlValidators(controls.idFormaPagoApv, []);
      this.setControlValidators(controls.depositoConvenidoApvi, [Validators.min(0)]);
      return;
    }

    this.setControlValidators(controls.tipoRegimenPrevisional, [Validators.required]);
    this.setControlValidators(controls.idAfp, tipo === 'AFP' ? [Validators.required] : []);
    this.setControlValidators(controls.idMonedaCuenta2, tieneCuenta2 ? [Validators.required] : []);
    this.setControlValidators(
      controls.valorCuenta2,
      tieneCuenta2 ? [Validators.required, Validators.min(0)] : [Validators.min(0)],
    );
    this.setControlValidators(
      controls.idEntidadPrevisionalIps,
      tipo === 'IPS' ? [Validators.required] : [],
    );
    this.setControlValidators(
      controls.idExCajaPrevisional,
      tipo === 'IPS' ? [Validators.required] : [],
    );
    this.setControlValidators(
      controls.idRegimenExCaja,
      tipo === 'IPS' ? [Validators.required] : [],
    );
    this.setControlValidators(
      controls.nombreExCaja,
      tipo === 'IPS'
        ? [Validators.required, Validators.maxLength(150)]
        : [Validators.maxLength(150)],
    );
    this.setControlValidators(
      controls.regimenExCaja,
      tipo === 'IPS'
        ? [Validators.required, Validators.maxLength(150)]
        : [Validators.maxLength(150)],
    );
    this.setControlValidators(
      controls.tasaExCaja,
      tipo === 'IPS' ? [Validators.required, Validators.min(0)] : [Validators.min(0)],
    );
    this.setControlValidators(controls.idSalud, requiereSalud ? [Validators.required] : []);
    this.setControlValidators(controls.idMonedaPlan, requiereSalud ? [Validators.required] : []);
    this.setControlValidators(
      controls.valorPlan,
      esIsapre ? [Validators.required, Validators.min(0)] : [Validators.min(0)],
    );
    this.setControlValidators(
      controls.adicionalAugeGes,
      esFonasa
        ? [Validators.min(0)]
        : requiereSalud
          ? [Validators.required, Validators.min(0)]
          : [Validators.min(0)],
    );
    this.setControlValidators(controls.idInstitucionApv, requiereApvi ? [Validators.required] : []);
    this.setControlValidators(controls.idMonedaApv, requiereApvi ? [Validators.required] : []);
    this.setControlValidators(
      controls.montoApv,
      requiereApvi ? [Validators.required, Validators.min(0)] : [Validators.min(0)],
    );
    this.setControlValidators(controls.idFormaPagoApv, requiereApvi ? [Validators.required] : []);
    this.setControlValidators(
      controls.depositoConvenidoApvi,
      requiereApvi ? [Validators.required, Validators.min(0)] : [Validators.min(0)],
    );
  }

  private ensurePrevisionDefaults(form: EmpleadoFormGroup, catalogos: EmpleadoFormCatalogos): void {
    const controls = form.controls.previsionSalud.controls;

    if (controls.tipoRegimenPrevisional.value === 'IPS') {
      this.ensureRegimenExCajaDefault(form, catalogos);
    }

    this.syncSaludPlanFields(form, catalogos);
  }

  private syncSaludPlanFields(form: EmpleadoFormGroup, catalogos: EmpleadoFormCatalogos): void {
    const controls = form.controls.previsionSalud.controls;

    if (this.resolveSaludTipo(controls.idSalud.value, catalogos) !== 'FONASA') {
      return;
    }

    const monedaPesos = this.resolvePesoMonedaId(catalogos);

    if (monedaPesos !== null && controls.idMonedaPlan.value !== monedaPesos) {
      controls.idMonedaPlan.setValue(monedaPesos, { emitEvent: false });
    }

    if (controls.valorPlan.value !== 0) {
      controls.valorPlan.setValue(0, { emitEvent: false });
    }

    if (controls.adicionalAugeGes.value !== 0) {
      controls.adicionalAugeGes.setValue(0, { emitEvent: false });
    }
  }

  private resolveSaludTipo(
    idSalud: number | null,
    catalogos: EmpleadoFormCatalogos,
  ): 'FONASA' | 'ISAPRE' | null {
    const option = catalogos.entidadesSalud.find((item) => item.value === idSalud);
    const normalized = this.normalizeCatalogText(`${option?.tipo ?? ''} ${option?.label ?? ''}`);

    if (normalized.includes('FONASA')) {
      return 'FONASA';
    }

    if (normalized.includes('ISAPRE')) {
      return 'ISAPRE';
    }

    return null;
  }

  private resolvePesoMonedaId(catalogos: EmpleadoFormCatalogos): number | null {
    return (
      catalogos.monedas.find((moneda) => {
        const normalized = this.normalizeCatalogText(`${moneda.codigo ?? ''} ${moneda.label}`);
        return normalized.includes('CLP') || normalized.includes('PESO');
      })?.value ?? null
    );
  }

  private normalizeCatalogText(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();
  }

  private ensureDepartamentoDefault(
    form: EmpleadoFormGroup,
    catalogos: EmpleadoFormCatalogos,
  ): void {
    const controls = form.controls.contrato.controls;
    const departamentosSucursal = catalogos.departamentos.filter(
      (option) => option.idSucursal === controls.idSucursal.value,
    );

    if (departamentosSucursal.length === 0) {
      controls.idDepartamentoEmpresa.setValue(null, { emitEvent: false });
      return;
    }

    const currentValue = controls.idDepartamentoEmpresa.value;
    const currentStillValid = departamentosSucursal.some((option) => option.value === currentValue);

    if (!currentStillValid) {
      controls.idDepartamentoEmpresa.setValue(null, { emitEvent: false });
    }
  }

  private ensureTramoCargaSelection(
    form: EmpleadoFormGroup,
    catalogos: EmpleadoFormCatalogos,
  ): void {
    const controls = form.controls.contrato.controls;
    const tramos = catalogos.tramosCarga;

    if (tramos.length === 0) {
      controls.idTramoCarga.setValue(null, { emitEvent: false });
      return;
    }

    if (this.tramoCargaTouchedByForm.get(form) && controls.idTramoCarga.value !== null) {
      return;
    }

    const tramoSugerido = this.resolveTramoCargaBySueldo(tramos, controls.sueldoBase.value);
    controls.idTramoCarga.setValue(tramoSugerido?.value ?? null, { emitEvent: false });
  }

  private resolveTramoCargaBySueldo(
    tramos: TramoCargaCatalogOption[],
    sueldoBase: number | null,
  ): TramoCargaCatalogOption | null {
    if (sueldoBase === null || tramos.length === 0) {
      return null;
    }

    return (
      tramos.find((option) => {
        const matchesDesde = option.desde === null || sueldoBase >= option.desde;
        const matchesHasta = option.hasta === null || sueldoBase <= option.hasta;
        return matchesDesde && matchesHasta;
      }) ?? null
    );
  }

  private resetAfpFields(form: EmpleadoFormGroup): void {
    const controls = form.controls.previsionSalud.controls;
    controls.idAfp.setValue(null, { emitEvent: false });
    controls.idMonedaCuenta2.setValue(null, { emitEvent: false });
    controls.valorCuenta2.setValue(null, { emitEvent: false });
    controls.tieneApv.setValue(false, { emitEvent: false });
    this.resetApviFields(form);
  }

  private resetIpsFields(form: EmpleadoFormGroup): void {
    const controls = form.controls.previsionSalud.controls;
    controls.idEntidadPrevisionalIps.setValue(null, { emitEvent: false });
    controls.idExCajaPrevisional.setValue(null, { emitEvent: false });
    controls.idRegimenExCaja.setValue(null, { emitEvent: false });
    controls.nombreExCaja.setValue('', { emitEvent: false });
    controls.regimenExCaja.setValue('', { emitEvent: false });
    controls.tasaExCaja.setValue(null, { emitEvent: false });
  }

  private ensureRegimenExCajaDefault(
    form: EmpleadoFormGroup,
    catalogos: EmpleadoFormCatalogos,
  ): void {
    const controls = form.controls.previsionSalud.controls;
    const exCajaId = controls.idExCajaPrevisional.value;
    const regimenes = catalogos.regimenesExCaja.filter(
      (option) => option.idExCajaPrevisional === exCajaId,
    );

    if (regimenes.length === 0) {
      controls.idRegimenExCaja.setValue(null, { emitEvent: false });
      controls.regimenExCaja.setValue('', { emitEvent: false });
      controls.tasaExCaja.setValue(null, { emitEvent: false });
      return;
    }

    const currentValue = controls.idRegimenExCaja.value;
    const currentStillValid = regimenes.some((option) => option.value === currentValue);

    if (!currentStillValid) {
      controls.idRegimenExCaja.setValue(null, { emitEvent: false });
    }

    this.syncRegimenExCajaFields(form, catalogos);
  }

  private syncRegimenExCajaFields(form: EmpleadoFormGroup, catalogos: EmpleadoFormCatalogos): void {
    const controls = form.controls.previsionSalud.controls;
    const exCaja = catalogos.exCajasPrevisionales.find(
      (option) => option.value === controls.idExCajaPrevisional.value,
    );
    const regimen = catalogos.regimenesExCaja.find(
      (option) => option.value === controls.idRegimenExCaja.value,
    );

    controls.nombreExCaja.setValue(exCaja?.label ?? '', { emitEvent: false });
    controls.regimenExCaja.setValue(regimen?.label ?? '', { emitEvent: false });
    controls.tasaExCaja.setValue(regimen?.tasaCotizacionReferencia ?? null, { emitEvent: false });
  }

  private resetSaludFields(form: EmpleadoFormGroup): void {
    const controls = form.controls.previsionSalud.controls;
    controls.idSalud.setValue(null, { emitEvent: false });
    controls.idMonedaPlan.setValue(null, { emitEvent: false });
    controls.valorPlan.setValue(null, { emitEvent: false });
    controls.adicionalAugeGes.setValue(null, { emitEvent: false });
  }

  private resetApviFields(form: EmpleadoFormGroup): void {
    const controls = form.controls.previsionSalud.controls;
    controls.idInstitucionApv.setValue(null, { emitEvent: false });
    controls.idMonedaApv.setValue(null, { emitEvent: false });
    controls.montoApv.setValue(null, { emitEvent: false });
    controls.idFormaPagoApv.setValue(null, { emitEvent: false });
    controls.regimenApv.setValue(null, { emitEvent: false });
    controls.depositoConvenidoApvi.setValue(null, { emitEvent: false });
  }

  private updateBancarioValidators(form: EmpleadoFormGroup): void {
    const controls = form.controls.bancario.controls;
    const esHonorarios = form.controls.contrato.controls.relacionLaboral.value === 'HONORARIOS';

    this.setControlValidators(
      controls.idBanco,
      esHonorarios ? [] : [Validators.required],
    );
    this.setControlValidators(
      controls.idTipoCuentaBancaria,
      esHonorarios ? [] : [Validators.required],
    );
    this.setControlValidators(
      controls.numeroCuenta,
      esHonorarios
        ? [Validators.maxLength(50), digitsOnlyValidator]
        : [Validators.required, Validators.maxLength(50), digitsOnlyValidator],
    );
  }

  private setControlValidators(
    control: FormControl<unknown>,
    validators: Parameters<FormControl<unknown>['setValidators']>[0],
  ): void {
    control.setValidators(validators);
    control.updateValueAndValidity({ emitEvent: false });
  }
}
