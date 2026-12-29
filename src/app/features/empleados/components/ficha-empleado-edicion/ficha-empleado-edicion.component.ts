import { Component, computed, input } from '@angular/core';

import type { EmpleadoFormCatalogos } from '../../models/empleado-catalogos.model';
import type { EmpleadoFormGroup } from '../../models/empleado-form.model';
import type { PerfilLaboralPersona } from '../../models/empleado-perfil-laboral-rpc.model';
import type { CondicionTrabajadorControlName } from '../../models/empleado-perfil-laboral.model';
import { etiquetaTramoEdadLaboral } from '../../rules/empleado-perfil-laboral.rules';
import type { PestanaFicha } from '../../utils/ficha-empleado-panel.presenter';
import { BancarioComponent } from '../secciones/bancario/bancario';
import { ContactoComponent } from '../secciones/contacto/contacto';
import { ContratoComponent } from '../secciones/contrato/contrato';
import { DatosPersonalesComponent } from '../secciones/datos-personales/datos-personales';
import { PerfilLaboralComponent } from '../secciones/perfil-laboral/perfil-laboral';
import { PrevisionSaludComponent } from '../secciones/prevision-salud/prevision-salud';

/** Campos de una pestaña de la ficha: las mismas secciones del alta, reunidas por tema. */
@Component({
  selector: 'app-ficha-empleado-edicion',
  imports: [
    BancarioComponent,
    ContactoComponent,
    ContratoComponent,
    DatosPersonalesComponent,
    PerfilLaboralComponent,
    PrevisionSaludComponent,
  ],
  templateUrl: './ficha-empleado-edicion.component.html',
  styles: `
    :host {
      display: block;
    }

    :host > * + * {
      display: block;
      margin-top: 20px;
      border-top: 1px solid var(--erp-linea-suave);
      padding-top: 18px;
    }

    @media (min-width: 768px) {
      :host {
        --columnas-campos: 3;
        --una-de-tres: auto;
        --dos-de-tres: span 2;
        /* Título a la izquierda y campos a la derecha. */
        --bloque-campos: grid;
        --lugar-campos: 2;
        --linea-titulo-campos: 0;
        --margen-titulo-campos: 0;
      }
    }
  `,
})
export class FichaEmpleadoEdicionComponent {
  readonly pestana = input.required<PestanaFicha>();
  readonly form = input.required<EmpleadoFormGroup>();
  readonly catalogos = input.required<EmpleadoFormCatalogos>();
  /** Edad y condiciones que detecta la base para el período activo. */
  readonly perfil = input<PerfilLaboralPersona | null>(null);

  readonly bloquesContrato = ['relacion', 'contratoBase', 'centroCosto'];
  readonly bloquesRemuneracion = ['remuneracion', 'zonaExtrema', 'semanaCorrida'];
  readonly bloquesMonto = ['remuneracion'];
  readonly bloquesCargas = ['cargas'];
  readonly bloquesPersonales = ['identificacion', 'nombre', 'base', 'contacto'];
  readonly bloquesDomicilio = ['ubicacion'];

  readonly edadLabel = computed(() => {
    const perfil = this.perfil();
    return perfil ? etiquetaTramoEdadLaboral(perfil.tramoEdadLaboral, perfil.edadPeriodo) : '';
  });
  readonly edadDescripcion = computed(() => {
    const perfil = this.perfil();
    if (!perfil) return '';
    return perfil.requiereRevisionRrhh
      ? 'Revisión sugerida según edad o condiciones del período activo.'
      : 'Perfil estándar para el período activo. Declare condiciones solo con respaldo.';
  });

  esHonorarios(): boolean {
    return this.form().controls.contrato.controls.relacionLaboral.value === 'HONORARIOS';
  }

  detecciones(): { controlName: CondicionTrabajadorControlName; reason: string }[] {
    const perfil = this.form().controls.perfilLaboral.controls;
    const regimen = this.form().controls.previsionSalud.controls.tipoRegimenPrevisional.value;
    const detecciones: { controlName: CondicionTrabajadorControlName; reason: string }[] = [];

    if (this.perfil()?.esMenor18 && !perfil.trabajadorAdolescenteProtegido.value) {
      detecciones.push({
        controlName: 'trabajadorAdolescenteProtegido',
        reason: 'Tiene menos de 18 años en el período activo.',
      });
    }
    if (regimen === 'NINGUNA' && !perfil.exentoCotizacionPension.value) {
      detecciones.push({
        controlName: 'exentoCotizacionPension',
        reason: 'Su régimen es «Sin previsión», que no cotiza pensión.',
      });
    }
    return detecciones;
  }
}
