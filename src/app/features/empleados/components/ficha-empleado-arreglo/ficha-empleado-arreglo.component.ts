import { Component, computed, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';

import { SearchSelectComponent } from '../../../../shared/components/ui/forms/search-select.component';
import type { EmpleadoFormCatalogos } from '../../models/empleado-catalogos.model';
import type { EmpleadoFormGroup } from '../../models/empleado-form.model';
import type { ArregloFicha } from '../../rules/arreglo-rapido-ficha.rules';
import { withEmptyNumberCatalog } from '../../utils/empleado-select-options';
import { BancarioComponent } from '../secciones/bancario/bancario';
import { PrevisionSaludComponent } from '../secciones/prevision-salud/prevision-salud';

/** Los campos de un pendiente que se resuelve en su lugar: los mismos controles de la edición. */
@Component({
  selector: 'app-ficha-empleado-arreglo',
  imports: [BancarioComponent, PrevisionSaludComponent, ReactiveFormsModule, SearchSelectComponent],
  template: `
    @switch (arreglo()) {
      @case ('afp') {
        <div class="form-field" [formGroup]="form().controls.previsionSalud">
          <div class="field-label-row"><label for="arreglo-afp">AFP</label></div>
          <app-search-select
            id="arreglo-afp"
            formControlName="idAfp"
            placeholder="Seleccione una AFP"
            searchPlaceholder="Buscar AFP"
            [options]="afps()"
            [invalid]="conError(form().controls.previsionSalud.controls.idAfp)"
            [ariaDescribedby]="
              conError(form().controls.previsionSalud.controls.idAfp) ? 'arreglo-afp-error' : ''
            "
          />
          @if (conError(form().controls.previsionSalud.controls.idAfp)) {
            <p id="arreglo-afp-error" class="field-message">Elija la AFP.</p>
          }
        </div>
      }
      @case ('salud') {
        <app-empleado-prevision-salud
          [formGroup]="form().controls.previsionSalud"
          [entidadesSalud]="catalogos().entidadesSalud"
          [monedas]="catalogos().monedas"
          [bloquesVisibles]="soloSalud"
        />
      }
      @case ('cuenta') {
        <app-empleado-bancario
          [formGroup]="form().controls.bancario"
          [bancos]="catalogos().bancos"
          [tiposCuentaBancaria]="catalogos().tiposCuentaBancaria"
        />
      }
      @case ('jornada') {
        <div class="employee-grid" [formGroup]="form().controls.contrato">
          <div class="form-field">
            <div class="field-label-row">
              <label for="arreglo-horas">Horas a la semana</label>
            </div>
            <input
              id="arreglo-horas"
              type="number"
              inputmode="decimal"
              class="employee-control"
              formControlName="horasSemanales"
              aria-describedby="arreglo-horas-ayuda"
              [class.is-invalid]="conError(form().controls.contrato.controls.horasSemanales)"
              [attr.aria-invalid]="conError(form().controls.contrato.controls.horasSemanales)"
            />
            @if (conError(form().controls.contrato.controls.horasSemanales)) {
              <p id="arreglo-horas-ayuda" class="field-message">Ingrese al menos 1 hora.</p>
            } @else {
              <p id="arreglo-horas-ayuda" class="field-message field-message--nota">
                Máximo 42; en jornada parcial, 30.
              </p>
            }
          </div>
          <div class="form-field">
            <div class="field-label-row"><label for="arreglo-dias">Días a la semana</label></div>
            <input
              id="arreglo-dias"
              type="number"
              inputmode="numeric"
              class="employee-control"
              formControlName="diasSemanales"
              aria-describedby="arreglo-dias-error"
              [class.is-invalid]="conError(form().controls.contrato.controls.diasSemanales)"
              [attr.aria-invalid]="conError(form().controls.contrato.controls.diasSemanales)"
            />
            <p
              id="arreglo-dias-error"
              class="field-message"
              [textContent]="
                conError(form().controls.contrato.controls.diasSemanales)
                  ? 'Ingrese entre 1 y 7 días.'
                  : ''
              "
            ></p>
          </div>
        </div>
      }
    }
  `,
  styleUrl: './ficha-empleado-arreglo.component.css',
})
export class FichaEmpleadoArregloComponent {
  readonly arreglo = input.required<ArregloFicha>();
  readonly form = input.required<EmpleadoFormGroup>();
  readonly catalogos = input.required<EmpleadoFormCatalogos>();

  readonly soloSalud = ['salud'];
  readonly afps = computed(() => withEmptyNumberCatalog(this.catalogos().afps, 'Seleccione AFP'));

  conError(control: { touched: boolean; invalid: boolean }): boolean {
    return control.touched && control.invalid;
  }
}
