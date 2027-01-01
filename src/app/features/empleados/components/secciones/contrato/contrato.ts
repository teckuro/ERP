import { formatearClp } from '../../../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../../../shared/dominio/periodo';
import { Component, inject, Input } from '@angular/core';
import { UsoEmpresaStore } from '../../../../../core/empresa-uso/uso-empresa.store';
import type { TemaUso } from '../../../../../core/empresa-uso/uso-empresa.rules';
import { ReactiveFormsModule, Validators } from '@angular/forms';

import {
  EmpleadoCatalogOption,
  EmpleadoDepartamentoOption,
  EmpleadoStringCatalogOption,
  EmpleadoSucursalOption,
  TramoCargaCatalogOption,
} from '../../../models/empleado-catalogos.model';
import { ContratoFormGroup } from '../../../models/empleado-form.model';
import {
  CasaParticularModalidad,
  CasaParticularRegistroDtEstado,
  CausalExclusionJornada,
  TipoTrabajoPesado,
  RelacionLaboral,
  TipoContrato,
  TipoGratificacion,
} from '../../../models/empleado.model';
import { EmpleadoEstado } from '../../../models/empleado-listado.model';
import { CalendarInputComponent } from '../../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { CardComponent } from '../../../../../shared/components/ui/primitives/card.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../../shared/components/ui/forms/search-select.component';
import { withEmptyNumberCatalog, withEmptyStringCatalog } from '../../../utils/empleado-select-options';
import {
  buscarTipoTrabajadorBase,
  descripcionTipoTrabajadorBase,
  tipoTrabajadorBaseParaRelacion,
} from '../../../rules/empleado-tipo-trabajador-flow.rules';
import { EmpleadoFieldRequiredComponent } from '../../empleado-field-required/empleado-field-required.component';
import { EmpleadoFieldTipComponent } from '../../empleado-field-tip/empleado-field-tip.component';
import { buildTodayValue } from '../../../utils/empleado-form-defaults';
import { CAUSALES_TERMINO_LRE } from '../../../catalogs/causal-termino-lre.options';
import {
  TERRITORIOS_ZONA_EXTREMA,
  porcentajeDeTerritorio,
} from '../../../../nomina-mensual/rules/proceso-mensual-zona-extrema.rules';
import { tiposContratoConRespaldo } from '../../../utils/empleado-texto.util';

type NombreControlContrato = keyof ContratoFormGroup['controls'];

interface OpcionSeleccion<T> {
  value: T;
  label: string;
}

interface OpcionDiaSemana {
  value: number;
  label: string;
}

@Component({
  selector: 'app-empleado-contrato',
  imports: [
    ReactiveFormsModule,
    CalendarInputComponent,
    CardComponent,
    SearchSelectComponent,
    EmpleadoFieldTipComponent,
    EmpleadoFieldRequiredComponent,
  ],
  templateUrl: './contrato.html',
  styleUrl: './contrato.css',
})
export class ContratoComponent {
  @Input({ required: true }) formGroup!: ContratoFormGroup;
  @Input() centrosCosto: EmpleadoCatalogOption[] = [];
  @Input() sucursales: EmpleadoSucursalOption[] = [];
  @Input() departamentos: EmpleadoDepartamentoOption[] = [];
  @Input() tiposTrabajador: EmpleadoCatalogOption[] = [];
  @Input() tiposJornada: EmpleadoCatalogOption[] = [];
  @Input() tiposContrato: EmpleadoStringCatalogOption<TipoContrato>[] = [];
  @Input() tiposGratificacion: EmpleadoStringCatalogOption<TipoGratificacion>[] = [];
  @Input() monedas: EmpleadoCatalogOption[] = [];
  @Input() tramosCarga: TramoCargaCatalogOption[] = [];
  @Input() bloquesVisibles: string[] | null = null;
  @Input() domicilioReferencia: string | null = null;
  /** Se usa dentro de la ficha de un trabajador que ya existe, no en el alta. */
  @Input() enFicha = false;

  readonly hoy = buildTodayValue();

  get minFechaTermino(): string {
    const ingreso = this.formGroup.controls.fechaIngreso.value?.trim();
    return ingreso || '';
  }

  private readonly uso = inject(UsoEmpresaStore);

  /**
   * USO-01: la empresa respondió que no lo usa. Si la persona ya tiene el dato, o se acaba de
   * tocar, se sigue viendo.
   */
  oculta(tema: TemaUso, control: NombreControlContrato): boolean {
    const { value, dirty } = this.formGroup.controls[control];
    return this.uso.oculta(tema, !!value || dirty);
  }

  private readonly todasLasRelaciones: OpcionSeleccion<RelacionLaboral>[] = [
    { value: 'CONTRATO', label: 'Contrato' },
    { value: 'HONORARIOS', label: 'Boleta de honorarios' },
  ];

  get opcionesRelacionLaboral(): OpcionSeleccion<RelacionLaboral>[] {
    const { value, dirty } = this.formGroup.controls.relacionLaboral;
    return this.uso.oculta('honorarios', value === 'HONORARIOS' || dirty)
      ? this.todasLasRelaciones.filter((opcion) => opcion.value !== 'HONORARIOS')
      : this.todasLasRelaciones;
  }

  readonly opcionesModalidadCasaParticular: OpcionSeleccion<CasaParticularModalidad>[] = [
    { value: 'PUERTAS_AFUERA', label: 'Puertas afuera' },
    { value: 'PUERTAS_ADENTRO', label: 'Puertas adentro' },
  ];

  readonly opcionesRegistroDtCasaParticular: OpcionSeleccion<CasaParticularRegistroDtEstado>[] = [
    { value: 'PENDIENTE', label: 'Pendiente' },
    { value: 'REGISTRADO', label: 'Registrado' },
    { value: 'NO_APLICA', label: 'No aplica' },
  ];

  readonly opcionesCausalExclusionJornada: OpcionSeleccion<CausalExclusionJornada>[] = [
    { value: 'ALTA_RESPONSABILIDAD', label: 'Alta responsabilidad / confianza' },
    {
      value: 'SIN_FISCALIZACION_SUPERIOR_INMEDIATA',
      label: 'Sin fiscalización superior inmediata',
    },
  ];

  readonly opcionesTrabajoPesado: OpcionSeleccion<TipoTrabajoPesado>[] = [
    { value: 'PESADO', label: 'Sí, trabajo pesado' },
    { value: 'MENOS_PESADO', label: 'Sí, menos pesado' },
  ];

  readonly opcionesCausalTermino = CAUSALES_TERMINO_LRE;

  get tieneFechaTermino(): boolean {
    return !!this.formGroup.controls.fechaTermino.value?.trim();
  }

  /** En un contrato indefinido solo se usa desde la ficha, para registrar la desvinculación. */
  get pideFechaTermino(): boolean {
    return (
      this.formGroup.controls.tipoContrato.value !== 'INDEFINIDO' ||
      this.enFicha ||
      this.tieneFechaTermino
    );
  }

  /** Solo en la ficha: un contrato nuevo que parte indefinido no tiene fecha de cambio. */
  get pideIndefinidoDesde(): boolean {
    return this.enFicha && this.formGroup.controls.tipoContrato.value === 'INDEFINIDO';
  }

  get tieneCargas(): boolean {
    return Number(this.formGroup.controls.cargas.value ?? 0) > 0;
  }

  mensajeTipoCarga(control: 'cargasMaternales' | 'cargasInvalidas'): string {
    if (this.tieneError(control, 'min')) return 'No puede ser negativo.';
    return this.tieneError(control, 'cargasTotal') ? 'Supera el total de cargas.' : '';
  }

  get esModoHonorarios(): boolean {
    return this.formGroup.controls.relacionLaboral.value === 'HONORARIOS';
  }

  get esCasaParticular(): boolean {
    return !this.esModoHonorarios && this.formGroup.controls.tipoContrato.value === 'CASA_PARTICULAR';
  }

  get esRegistroDtRegistrado(): boolean {
    return this.formGroup.controls.casaParticularRegistroDtEstado.value === 'REGISTRADO';
  }

  get estaExcluidoLimiteJornada(): boolean {
    return this.formGroup.controls.excluidoLimiteJornada.value === true;
  }

  get tipoTrabajadorBaseEsperado(): 'DEPENDIENTE' | 'INDEPENDIENTE' {
    return tipoTrabajadorBaseParaRelacion(this.formGroup.controls.relacionLaboral.value);
  }

  get tipoTrabajadorBaseLabel(): string {
    const selectedId = this.formGroup.controls.idTipoTrabajador.value;
    const selected = this.tiposTrabajador.find((option) => option.value === selectedId);

    return selected?.label ?? this.tipoTrabajadorBaseEsperado;
  }

  get tipoTrabajadorBaseDescription(): string {
    return descripcionTipoTrabajadorBase(this.tipoTrabajadorBaseEsperado);
  }

  get tipoTrabajadorBaseWarning(): string | null {
    const selectedId = this.formGroup.controls.idTipoTrabajador.value;
    if (selectedId !== null) {
      return null;
    }

    const expected = buscarTipoTrabajadorBase(this.tiposTrabajador, this.tipoTrabajadorBaseEsperado);
    if (expected) {
      return null;
    }

    return 'No está disponible el tipo de trabajador de esta relación laboral. Solicite su habilitación a un administrador.';
  }

  etiquetaServicioOCargo(): string {
    return this.esModoHonorarios ? 'Servicio o función' : 'Cargo';
  }

  placeholderServicioOCargo(): string {
    return this.esModoHonorarios ? 'Asesoría contable mensual' : '';
  }

  etiquetaMontoBase(): string {
    return this.esModoHonorarios ? 'Monto bruto de honorarios' : 'Sueldo base';
  }

  ayudaMontoBase(): string {
    return this.esModoHonorarios
      ? 'Corresponde al valor bruto pactado por servicios a honorarios. No genera jornada laboral ni remuneración dependiente.'
      : 'El sueldo base debe ser mayor a cero.';
  }

  /** Ayuda operativa en tooltip (alta avanzada). */
  pistaCampoMontoBase(): string {
    return this.esModoHonorarios
      ? 'Corresponde al valor bruto pactado por servicios a honorarios. No genera jornada laboral ni remuneración dependiente.'
      : 'Monto base mensual pactado en la moneda del contrato.';
  }

  readonly territoriosZona = TERRITORIOS_ZONA_EXTREMA;

  /** Con un territorio de la lista, el porcentaje es el de la ley. Con otro, se escribe a mano. */
  completarPorcentajeZona(): void {
    const { zonaExtremaTerritorio, zonaExtremaPorcentaje } = this.formGroup.controls;
    const porcentaje = porcentajeDeTerritorio(zonaExtremaTerritorio.value);
    if (porcentaje === null) return;
    zonaExtremaPorcentaje.setValue(porcentaje);
    zonaExtremaPorcentaje.markAsDirty();
  }

  readonly opcionesDiasSemana: OpcionDiaSemana[] = [
    { value: 1, label: 'Lunes' },
    { value: 2, label: 'Martes' },
    { value: 3, label: 'Miércoles' },
    { value: 4, label: 'Jueves' },
    { value: 5, label: 'Viernes' },
    { value: 6, label: 'Sábado' },
    { value: 7, label: 'Domingo' },
  ];

  claseControl(controlName: NombreControlContrato): string {
    return ['employee-control', this.tieneError(controlName) ? 'is-invalid' : '']
      .filter(Boolean)
      .join(' ');
  }

  claseCheckboxDia(dayValue: number): string {
    return [
      'weekday-chip',
      this.tieneDiaSemana(dayValue) ? 'is-selected' : '',
      this.formGroup.controls.semanaCorridaActiva.value ? '' : 'is-disabled',
    ]
      .filter(Boolean)
      .join(' ');
  }

  tieneError(controlName: NombreControlContrato, errorCode?: string): boolean {
    const control = this.formGroup.controls[controlName];

    if (!control.touched) {
      return false;
    }

    return errorCode ? control.hasError(errorCode) : control.invalid;
  }

  esRequerido(controlName: NombreControlContrato): boolean {
    return this.formGroup.controls[controlName].hasValidator(Validators.required);
  }

  get departamentosFiltrados(): EmpleadoDepartamentoOption[] {
    const sucursalId = this.formGroup.controls.idSucursal.value;
    return this.departamentos.filter((option) => option.idSucursal === sucursalId);
  }

  get tiposContratoDisponibles(): OpcionSeleccion<TipoContrato>[] {
    const tipos = tiposContratoConRespaldo(this.tiposContrato);
    const elegido = this.formGroup.controls.tipoContrato.value === 'CASA_PARTICULAR';
    return this.uso.oculta('casa_particular', elegido)
      ? tipos.filter((tipo) => tipo.value !== 'CASA_PARTICULAR')
      : tipos;
  }

  /** Art. 40 bis B: con jornada parcial. Si ya está marcado se muestra siempre, para poder quitarlo. */
  get ofreceTopeGratificacionProporcional(): boolean {
    const { gratificacionProporcional, tipoGratificacion, horasSemanales } = this.formGroup.controls;
    const horas = Number(horasSemanales.value ?? 0);
    return (
      gratificacionProporcional.value ||
      (tipoGratificacion.value === 'LEGAL_ART_50' && horas > 0 && horas <= 30)
    );
  }

  get tiposGratificacionDisponibles(): OpcionSeleccion<TipoGratificacion>[] {
    return this.tiposGratificacion.length
      ? this.tiposGratificacion
      : [
          { value: 'LEGAL_ART_50', label: 'Legal art. 50' },
          { value: 'LEGAL_ART_47', label: 'Legal art. 47' },
          { value: 'VOLUNTARIA', label: 'Voluntaria' },
        ];
  }

  get tiposTrabajadorSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.tiposTrabajador, 'Seleccione tipo de trabajador');
  }

  get sucursalesSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.sucursales, 'Seleccione sucursal');
  }

  get departamentosSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.departamentosFiltrados, 'Seleccione área / departamento');
  }

  get tiposJornadaSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.tiposJornada, 'Seleccione jornada');
  }

  get monedasSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.monedas, 'Seleccione moneda');
  }

  get gratificacionSelectOptions(): SearchSelectOption[] {
    return withEmptyStringCatalog(this.tiposGratificacionDisponibles, 'Seleccione tipo de gratificación');
  }

  get centrosCostoSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.centrosCosto, 'Seleccione centro de costo');
  }

  /** Etiquetas combinadas para app-search-select (misma info que los <option> nativos). */
  get tramosCargaSelectOptions(): SearchSelectOption[] {
    const rows = this.tramosCarga.map((tramo) => {
      const range =
        tramo.desde !== null || tramo.hasta !== null
          ? ` (${formatearClp(tramo.desde ?? 0)} a ${tramo.hasta === null ? 'sin tope' : formatearClp(tramo.hasta)})`
          : '';

      return {
        value: tramo.value,
        label: `${tramo.tramo || 'Nuevo Colaborador'}${range}`,
      };
    });
    return withEmptyNumberCatalog(rows, 'Sin seleccionar');
  }

  get tramoAsignado(): string {
    return this.tramoSeleccionado?.tramo ?? 'Sin tramo';
  }

  get valorPorCarga(): string {
    const tramo = this.tramoSeleccionado;

    if (!tramo?.valor) {
      return '$0';
    }

    return formatearClp(tramo.valor);
  }

  get periodoTramoVigente(): string | null {
    const mes = this.tramoSeleccionado?.periodo ?? this.tramosCarga[0]?.periodo;
    return mes ? formatearPeriodo(mes).toLowerCase() : null;
  }

  get tramoSeleccionado(): TramoCargaCatalogOption | null {
    const tramoId = this.formGroup.controls.idTramoCarga.value;

    if (tramoId === null) {
      return null;
    }

    return this.tramosCarga.find((option) => option.value === tramoId) ?? null;
  }

  alternarDiaSemana(dayValue: number): void {
    if (!this.formGroup.controls.semanaCorridaActiva.value) {
      return;
    }

    const currentDays = this.formGroup.controls.semanaCorridaDiasLaborables.value;
    const nextDays = currentDays.includes(dayValue)
      ? currentDays.filter((value) => value !== dayValue)
      : [...currentDays, dayValue].sort((left, right) => left - right);

    this.formGroup.controls.semanaCorridaDiasLaborables.setValue(nextDays);
    this.formGroup.controls.semanaCorridaDiasLaborables.markAsTouched();
    // Son botones: sin esto, cambiar solo los días no cuenta como cambio y la ficha no los guarda.
    this.formGroup.controls.semanaCorridaDiasLaborables.markAsDirty();
  }

  tieneDiaSemana(dayValue: number): boolean {
    return this.formGroup.controls.semanaCorridaDiasLaborables.value.includes(dayValue);
  }

  esBloqueVisible(blockId: string): boolean {
    if (this.bloquesVisibles === null) {
      return true;
    }

    const v = this.bloquesVisibles;

    if (blockId === 'contratoBase' && v.includes('contrato')) {
      return true;
    }

    return v.includes(blockId);
  }
}
