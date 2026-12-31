import { Component, inject, Input } from '@angular/core';
import { UsoEmpresaStore } from '../../../../../core/empresa-uso/uso-empresa.store';
import { ReactiveFormsModule } from '@angular/forms';

import {
  CONDICIONES_TRABAJADOR_UI,
  CondicionTrabajadorControlName,
} from '../../../models/empleado-perfil-laboral.model';
import { PerfilLaboralFormGroup } from '../../../models/empleado-form.model';
import { AvisoInfoComponent } from '../../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { CalendarInputComponent } from '../../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { CardComponent } from '../../../../../shared/components/ui/primitives/card.component';
import { EmpleadoFieldRequiredComponent } from '../../empleado-field-required/empleado-field-required.component';
import { EmpleadoFieldTipComponent } from '../../empleado-field-tip/empleado-field-tip.component';
import { buildTodayValue } from '../../../utils/empleado-form-defaults';

interface EdadLaboralInfo {
  label: string;
  description: string;
  tone: 'neutral' | 'warning' | 'review';
  edad: number | null;
}

interface DeteccionAutomaticaPerfilLaboral {
  controlName: CondicionTrabajadorControlName;
  reason: string;
}

@Component({
  selector: 'app-empleado-perfil-laboral',
  imports: [
    AvisoInfoComponent,
    ReactiveFormsModule,
    CalendarInputComponent,
    CardComponent,
    EmpleadoFieldTipComponent,
    EmpleadoFieldRequiredComponent,
  ],
  templateUrl: './perfil-laboral.html',
  styleUrl: './perfil-laboral.css',
})
export class PerfilLaboralComponent {
  @Input({ required: true }) formGroup!: PerfilLaboralFormGroup;
  @Input() fechaNacimiento = '';
  @Input() fechaIngreso = '';
  @Input() autoDetectedConditions: readonly DeteccionAutomaticaPerfilLaboral[] = [];
  /** Se usa dentro de la ficha de un trabajador que ya existe, no en el alta. */
  @Input() enFicha = false;
  /** Etiqueta de edad/tramo desde RPC (periodo activo) en ficha. */
  @Input() edadDetectadaLabel = '';
  @Input() edadDetectadaDescripcion = '';

  private readonly uso = inject(UsoEmpresaStore);

  /** USO-01: sin las que la empresa no usa, salvo que la persona ya la tenga. */
  get condiciones(): readonly (typeof CONDICIONES_TRABAJADOR_UI)[number][] {
    const { value, dirty } = this.formGroup.controls.tecnicoExtranjeroExento;
    return this.uso.oculta('tecnico_extranjero', value || dirty)
      ? CONDICIONES_TRABAJADOR_UI.filter((c) => c.controlName !== 'tecnicoExtranjeroExento')
      : CONDICIONES_TRABAJADOR_UI;
  }
  readonly todayIso = buildTodayValue();

  get minVigenciaFin(): string {
    return this.formGroup.controls.vigenciaInicio.value?.trim() || '';
  }

  /** Solo se avisa cuando la edad pide una revisión; un trabajador estándar no muestra nada. */
  get avisoEdad(): EdadLaboralInfo | null {
    const info = this.edadLaboralInfo;
    return info.tone === 'neutral' ? null : info;
  }

  get edadLaboralInfo(): EdadLaboralInfo {
    if (this.enFicha && this.edadDetectadaLabel.trim()) {
      return {
        label: this.edadDetectadaLabel.trim(),
        description:
          this.edadDetectadaDescripcion.trim() ||
          'Perfil detectado según el período activo del sistema.',
        tone: this.edadDetectadaTone(),
        edad: null,
      };
    }

    const edad = this.calcularEdad(this.fechaNacimiento, this.fechaIngreso || this.todayIso);

    if (edad === null) {
      return {
        label: 'Pendiente de fecha de nacimiento',
        description: 'Falta la fecha de nacimiento o la de ingreso.',
        tone: 'neutral',
        edad,
      };
    }

    if (edad < 18) {
      return {
        label: 'Menor de 18 años',
        description: 'Requiere autorización y no puede hacer trabajos peligrosos. Marque la condición que corresponda.',
        tone: 'warning',
        edad,
      };
    }

    if (edad > 65) {
      return {
        label: 'Mayor de 65 años',
        description: 'Podría estar pensionado. Si lo está, cambian sus cotizaciones de pensión y cesantía.',
        tone: 'review',
        edad,
      };
    }

    return {
      label: 'Adulto 18 a 65 años',
      description: 'Trabajador estándar.',
      tone: 'neutral',
      edad,
    };
  }

  get hasAnyConditionSelected(): boolean {
    return this.condiciones.some((condition) => this.formGroup.controls[condition.controlName].value);
  }

  get requiereRespaldoPendiente(): boolean {
    return this.hasAnyConditionSelected && !this.formGroup.controls.respaldoRegistrado.value;
  }

  isAutoDetected(controlName: CondicionTrabajadorControlName): boolean {
    return this.autoDetectedConditions.some((item) => item.controlName === controlName);
  }

  autoDetectedReason(controlName: CondicionTrabajadorControlName): string {
    return this.autoDetectedConditions.find((item) => item.controlName === controlName)?.reason ?? '';
  }

  private calcularEdad(fechaNacimiento: string, fechaReferencia: string): number | null {
    const nacimiento = this.parseDate(fechaNacimiento);
    const referencia = this.parseDate(fechaReferencia);

    if (!nacimiento || !referencia || nacimiento > referencia) {
      return null;
    }

    let edad = referencia.getFullYear() - nacimiento.getFullYear();
    const monthDelta = referencia.getMonth() - nacimiento.getMonth();
    const dayDelta = referencia.getDate() - nacimiento.getDate();

    if (monthDelta < 0 || (monthDelta === 0 && dayDelta < 0)) {
      edad -= 1;
    }

    return edad;
  }

  private edadDetectadaTone(): EdadLaboralInfo['tone'] {
    const label = this.edadDetectadaLabel.toLowerCase();

    if (label.includes('menor')) {
      return 'warning';
    }

    if (label.includes('mayor')) {
      return 'review';
    }

    return 'neutral';
  }

  private parseDate(value: string): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return null;
    }

    const [year, month, day] = value.split('-').map(Number);
    const parsed = new Date(year, month - 1, day);

    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
}
