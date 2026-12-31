import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import {
  DETALLE_PLAN,
  NOMBRES_PLAN,
  PLANES_EMPRESA,
} from '../../../../core/plan-empresa/plan-empresa.rules';
import {
  GridPestanasComponent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { FieldHelpTipComponent } from '../../../../shared/components/ui/forms/field-help-tip.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import { formatRut } from '../../../empleados/mappers/empleado-listado.mapper';
import { nombreMutual } from '../../../parametros-generales/presenters/parametros-vista.presenter';
import type {
  ErroresEmpresa,
  FormularioEmpresa,
  PestanaEmpresa,
} from '../../models/empresa-vista.model';
import type { EmpresaDetalle, OrganismoMutualCatalogo } from '../../models/empresa.model';
import {
  paresEmpresa,
  TEXTOS_AUSENCIAS,
  textoFaltantes,
} from '../../presenters/empresas-vista.presenter';
import { faltantesDe } from '../../rules/empresa-ficha.rules';
import { faltantesEmpresa } from '../../rules/empresa-form.rules';
import { COMUNAS_EMPRESA_OPCIONES, regionDeComuna } from '../../rules/empresa-ubicacion.rules';
import { CAMPOS_EMPRESA, type CampoEmpresa } from './campos-empresa';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** El resto queda en `null` si se borra. */
const SIEMPRE_TEXTO: readonly CampoEmpresa['id'][] = ['razonSocial', 'tasa', 'rutRepresentante'];

/** Ficha de una empresa: se consulta por pestañas y se edita en el mismo lugar. */
@Component({
  selector: 'app-panel-empresa',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    CalendarInputComponent,
    FieldHelpTipComponent,
    FormsModule,
    GridPestanasComponent,
    NgTemplateOutlet,
    PanelLateralComponent,
    RouterLink,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-empresa.component.css',
  ],
  templateUrl: './panel-empresa.component.html',
})
export class PanelEmpresaComponent {
  /** `null`: todavía no carga. */
  readonly empresa = input<EmpresaDetalle | null>(null);
  /** `null`: se está consultando. */
  readonly formulario = input<FormularioEmpresa | null>(null);
  readonly errores = input<ErroresEmpresa>({});
  readonly pestana = input<PestanaEmpresa>('datos');
  readonly mutuales = input<readonly OrganismoMutualCatalogo[]>([]);
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly errorCarga = input('');
  readonly mensajeError = input('');

  readonly pestanaCambia = output<PestanaEmpresa>();
  readonly editar = output<void>();
  readonly cambiar = output<Partial<FormularioEmpresa>>();
  readonly guardar = output<void>();
  readonly cancelar = output<void>();
  readonly cerrar = output<void>();
  readonly reintentar = output<void>();

  readonly pestanas: GridPestana<PestanaEmpresa>[] = [
    { id: 'datos', label: 'Datos' },
    { id: 'contacto', label: 'Contacto' },
    { id: 'mutual', label: 'Mutual y ausencias' },
  ];
  readonly ausencias = (['BASE_30', 'DIAS_MES'] as const).map((id) => ({
    id,
    nombre: TEXTOS_AUSENCIAS[id],
  }));
  /** Vacío: sin plan, la empresa usa todo. */
  readonly planes = [
    { id: null, nombre: 'Sin plan', detalle: 'Usa todo.' },
    ...PLANES_EMPRESA.map((id) => ({ id, nombre: NOMBRES_PLAN[id], detalle: DETALLE_PLAN[id] })),
  ];
  readonly comunas: SearchSelectOption<string>[] = [...COMUNAS_EMPRESA_OPCIONES];

  readonly rut = computed(() => {
    const empresa = this.empresa();
    return empresa ? formatRut(empresa.rut, empresa.dv) : '';
  });
  /** Qué trae el plan elegido. */
  readonly detallePlan = computed(() =>
    this.planes.filter(({ id }) => id === this.formulario()?.plan).map(({ detalle }) => detalle),
  );
  readonly campos = computed(() => CAMPOS_EMPRESA[this.pestana()]);
  readonly region = computed(() => regionDeComuna(this.formulario()?.comuna));
  readonly hayErrorEnOtros = computed(() =>
    this.campos().otros.some(({ id }) => !!this.errores()[id]),
  );
  readonly opcionesMutual = computed(() =>
    this.mutuales().map((mutual) => ({
      id: mutual.idOrganismoMutual,
      nombre: nombreMutual(mutual),
    })),
  );
  readonly faltan = computed(() => {
    const empresa = this.empresa();
    return empresa ? textoFaltantes(faltantesDe(faltantesEmpresa(empresa), this.pestana())) : '';
  });
  readonly pares = computed(() => {
    const empresa = this.empresa();
    return empresa ? paresEmpresa(empresa, this.mutuales(), this.pestana()) : [];
  });

  errorDe(campo: CampoEmpresa): string {
    return this.errores()[campo.id] ?? '';
  }

  nota(campo: CampoEmpresa): string {
    if (campo.id === 'comuna') return this.region() ? `Región: ${this.region()}` : '';
    return campo.nota ?? '';
  }

  escribir(campo: CampoEmpresa, valor: string | null): void {
    this.cambiar.emit({ [campo.id]: valor || (SIEMPRE_TEXTO.includes(campo.id) ? '' : null) });
  }
}
