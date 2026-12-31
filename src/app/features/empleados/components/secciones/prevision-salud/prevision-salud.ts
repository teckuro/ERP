import { Component, Input } from '@angular/core';
import { ReactiveFormsModule, Validators } from '@angular/forms';

import {
  EmpleadoCatalogOption,
  EmpleadoMonedaCatalogOption,
  EmpleadoSaludCatalogOption,
  EmpleadoStringCatalogOption,
  RegimenExCajaCatalogOption,
} from '../../../models/empleado-catalogos.model';
import { PerfilLaboralFormGroup, PrevisionSaludFormGroup } from '../../../models/empleado-form.model';
import { TipoRegimenPrevisional } from '../../../models/empleado.model';
import { CardComponent } from '../../../../../shared/components/ui/primitives/card.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../../shared/components/ui/forms/search-select.component';
import { withEmptyNumberCatalog, withEmptyStringCatalog } from '../../../utils/empleado-select-options';
import { motivoSinPrevision, type MotivoSinPrevision } from '../../../rules/sin-prevision.rules';
import { EmpleadoFieldRequiredComponent } from '../../empleado-field-required/empleado-field-required.component';
import { EmpleadoFieldTipComponent } from '../../empleado-field-tip/empleado-field-tip.component';

type PrevisionSaludControlName = keyof PrevisionSaludFormGroup['controls'];
@Component({
  selector: 'app-empleado-prevision-salud',
  imports: [
    ReactiveFormsModule,
    CardComponent,
    SearchSelectComponent,
    EmpleadoFieldRequiredComponent,
    EmpleadoFieldTipComponent,
  ],
  templateUrl: './prevision-salud.html',
  styleUrl: './prevision-salud.css',
})
export class PrevisionSaludComponent {
  @Input({ required: true }) formGroup!: PrevisionSaludFormGroup;
  /** Condiciones especiales: guardan el motivo de «Sin previsión». */
  @Input() perfilLaboral: PerfilLaboralFormGroup | null = null;
  @Input() tiposRegimenPrevisional: EmpleadoStringCatalogOption<TipoRegimenPrevisional>[] = [];
  @Input() regimenesPrevisionales: EmpleadoCatalogOption[] = [];
  @Input() entidadesPrevisionalesIps: EmpleadoCatalogOption[] = [];
  @Input() exCajasPrevisionales: EmpleadoCatalogOption[] = [];
  @Input() regimenesExCaja: RegimenExCajaCatalogOption[] = [];
  @Input() afps: EmpleadoCatalogOption[] = [];
  @Input() entidadesSalud: EmpleadoSaludCatalogOption[] = [];
  @Input() monedas: EmpleadoMonedaCatalogOption[] = [];
  @Input() institucionesApv: EmpleadoCatalogOption[] = [];
  @Input() formasPagoApv: EmpleadoCatalogOption[] = [];
  @Input() bloquesVisibles: string[] | null = null;
  @Input() enFicha = false;

  controlClass(controlName: PrevisionSaludControlName): string {
    return ['employee-control', this.hasError(controlName) ? 'is-invalid' : '']
      .filter(Boolean)
      .join(' ');
  }

  get esAfp(): boolean {
    return this.tipoPrevision === 'AFP';
  }

  get esIps(): boolean {
    return this.tipoPrevision === 'IPS';
  }

  get sinPrevision(): boolean {
    return this.tipoPrevision === 'NINGUNA';
  }

  readonly motivosSinPrevision: readonly { value: MotivoSinPrevision; label: string }[] = [
    { value: 'EXENTO_COTIZACION_PENSION', label: 'Exento por edad o pensión' },
    { value: 'TECNICO_EXTRANJERO_EXENTO', label: 'Técnico extranjero exento' },
  ];

  get motivo(): MotivoSinPrevision | null {
    return this.perfilLaboral ? motivoSinPrevision(this.perfilLaboral.getRawValue()) : null;
  }

  get cotizaSalud(): boolean {
    return !(this.sinPrevision && this.motivo === 'TECNICO_EXTRANJERO_EXENTO');
  }

  elegirMotivo(motivo: MotivoSinPrevision): void {
    const perfil = this.perfilLaboral?.controls;
    if (!perfil) return;
    for (const [control, codigo] of [
      [perfil.exentoCotizacionPension, 'EXENTO_COTIZACION_PENSION'],
      [perfil.tecnicoExtranjeroExento, 'TECNICO_EXTRANJERO_EXENTO'],
    ] as const) {
      control.setValue(codigo === motivo);
      control.markAsDirty();
    }
  }

  get mostrarApvi(): boolean {
    return this.esAfp && this.formGroup.controls.tieneApv.value;
  }

  get regimenesExCajaFiltrados(): RegimenExCajaCatalogOption[] {
    const exCajaId = this.formGroup.controls.idExCajaPrevisional.value;
    return this.regimenesExCaja.filter((option) => option.idExCajaPrevisional === exCajaId);
  }

  get tipoPrevision(): TipoRegimenPrevisional | null {
    return this.formGroup.controls.tipoRegimenPrevisional.value;
  }

  get afpSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.afps, 'Seleccione AFP');
  }

  get monedaCuenta2SelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.monedas, 'Seleccione moneda');
  }

  get entidadIpsSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.entidadesPrevisionalesIps, 'Seleccione IPS');
  }

  get exCajaSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.exCajasPrevisionales, 'Seleccione ex caja');
  }

  get regimenExCajaSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.regimenesExCajaFiltrados, 'Seleccione régimen ex caja');
  }

  get saludSelectOptions(): SearchSelectOption[] {
    const opciones =
      this.tipoSalud === 'ISAPRE'
        ? this.entidadesSalud.filter((item) => this.tipoDeSalud(item) !== 'FONASA')
        : this.entidadesSalud;
    return withEmptyNumberCatalog(opciones, 'Seleccione institución de salud');
  }

  get monedaPlanSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.monedasFiltradasPlanSalud, 'Seleccione moneda plan salud');
  }

  readonly opcionesTipoSalud: readonly { value: 'FONASA' | 'ISAPRE'; label: string }[] = [
    { value: 'FONASA', label: 'Fonasa' },
    { value: 'ISAPRE', label: 'Isapre' },
  ];

  /** «Isapre» elegida antes de escoger cuál; con una institución guardada manda esa. */
  private isapreElegida = false;

  get saludSeleccionadaTipo(): 'FONASA' | 'ISAPRE' | null {
    const option = this.entidadesSalud.find(
      (item) => item.value === this.formGroup.controls.idSalud.value,
    );
    return option ? this.tipoDeSalud(option) : null;
  }

  get tipoSalud(): 'FONASA' | 'ISAPRE' | null {
    if (this.formGroup.controls.idSalud.value !== null) {
      return this.saludSeleccionadaTipo;
    }
    return this.isapreElegida ? 'ISAPRE' : null;
  }

  /** Sin Fonasa en el catálogo, o con una institución que no es ninguna de las dos, se usa la lista completa. */
  get puedeElegirTipoSalud(): boolean {
    const hayFonasa = this.entidadesSalud.some((item) => this.tipoDeSalud(item) === 'FONASA');
    const otraInstitucion =
      this.formGroup.controls.idSalud.value !== null && this.saludSeleccionadaTipo === null;
    return hayFonasa && !otraInstitucion;
  }

  get pideDatosPlan(): boolean {
    return this.puedeElegirTipoSalud ? this.tipoSalud === 'ISAPRE' : !this.esFonasaSalud;
  }

  elegirTipoSalud(tipo: 'FONASA' | 'ISAPRE'): void {
    const control = this.formGroup.controls.idSalud;
    this.isapreElegida = tipo === 'ISAPRE';
    if (tipo === 'FONASA') {
      const fonasa = this.entidadesSalud.find((item) => this.tipoDeSalud(item) === 'FONASA');
      control.setValue(fonasa?.value ?? null);
    } else if (this.esFonasaSalud) {
      control.setValue(null);
      // Los pesos y ceros que Fonasa pone solos no sirven para una isapre: se piden de nuevo.
      this.formGroup.controls.idMonedaPlan.setValue(null);
      this.formGroup.controls.valorPlan.setValue(null);
      this.formGroup.controls.adicionalAugeGes.setValue(null);
    }
    control.markAsDirty();
  }

  get esFonasaSalud(): boolean {
    return this.saludSeleccionadaTipo === 'FONASA';
  }

  get esIsapreSalud(): boolean {
    return this.saludSeleccionadaTipo === 'ISAPRE';
  }

  private get monedasFiltradasPlanSalud(): EmpleadoMonedaCatalogOption[] {
    if (this.esFonasaSalud) {
      return this.monedas.filter((moneda) => this.isPesoMoneda(moneda));
    }

    if (this.esIsapreSalud) {
      return this.monedas.filter((moneda) => this.isPesoMoneda(moneda) || this.isUfMoneda(moneda));
    }

    return this.monedas;
  }

  get institucionApvSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.institucionesApv, 'Seleccione institución APV');
  }

  get monedaApvSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.monedas, 'Seleccione moneda APV');
  }

  get formaPagoApvSelectOptions(): SearchSelectOption[] {
    return withEmptyNumberCatalog(this.formasPagoApv, 'Seleccione forma de pago APV');
  }

  hasError(controlName: PrevisionSaludControlName, errorCode?: string): boolean {
    const control = this.formGroup.controls[controlName];

    if (!control.touched) {
      return false;
    }

    return errorCode ? control.hasError(errorCode) : control.invalid;
  }

  isRequired(controlName: PrevisionSaludControlName): boolean {
    return this.formGroup.controls[controlName].hasValidator(Validators.required);
  }

  esBloqueVisible(blockId: string): boolean {
    return this.bloquesVisibles === null || this.bloquesVisibles.includes(blockId);
  }

  private isPesoMoneda(moneda: EmpleadoMonedaCatalogOption): boolean {
    const normalized = this.normalizeCatalogText(`${moneda.codigo ?? ''} ${moneda.label}`);
    return normalized.includes('CLP') || normalized.includes('PESO');
  }

  private isUfMoneda(moneda: EmpleadoMonedaCatalogOption): boolean {
    const normalized = this.normalizeCatalogText(`${moneda.codigo ?? ''} ${moneda.label}`);
    return normalized === 'UF' || normalized.includes('UNIDAD DE FOMENTO');
  }

  private tipoDeSalud(option: { label: string; tipo?: string | null }): 'FONASA' | 'ISAPRE' | null {
    const normalized = this.normalizeCatalogText(`${option.tipo ?? ''} ${option.label}`);
    if (normalized.includes('FONASA')) {
      return 'FONASA';
    }
    return normalized.includes('ISAPRE') ? 'ISAPRE' : null;
  }

  private normalizeCatalogText(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();
  }
}
