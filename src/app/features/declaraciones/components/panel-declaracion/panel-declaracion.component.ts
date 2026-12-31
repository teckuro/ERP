import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import type { SeccionCorregibleFicha } from '../../../empleados/rules/enlace-completar-ficha.rules';
import { COMUNAS_EMPRESA_OPCIONES } from '../../../empresas/rules/empresa-ubicacion.rules';
import type { CatalogoLreOpcion } from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type {
  BloqueDeclaracion,
  CorreccionDeclaracion,
  DeclaracionFila,
} from '../../models/declaracion-vista.model';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Lo que el perfil puede arreglar sin salir de la declaración. */
export interface PermisosCorreccion {
  comuna: boolean;
  codigo: boolean;
  ficha: boolean;
}

export type CorreccionGuardada =
  | { tipo: 'comuna'; comuna: string }
  | { tipo: 'codigo'; idConcepto: number; idCatalogoLre: number };

const PRIMER_DIGITO = { haber: '2', descuento: '3' } as const;

/** Una persona en la declaración: primero lo que falta corregir y después lo que se informa. */
@Component({
  selector: 'app-panel-declaracion',
  imports: [
    IconoAccionComponent,
    FormsModule,
    NgTemplateOutlet,
    PanelLateralComponent,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-declaracion.component.css',
  ],
  templateUrl: './panel-declaracion.component.html',
})
export class PanelDeclaracionComponent {
  readonly fila = input.required<DeclaracionFila>();
  readonly bloques = input.required<readonly BloqueDeclaracion[]>();
  /** `null` mientras se cargan. */
  readonly catalogo = input<readonly CatalogoLreOpcion[] | null>(null);
  readonly puede = input<PermisosCorreccion>({ comuna: false, codigo: false, ficha: false });
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly corregir = output<CorreccionGuardada>();
  readonly completarFicha = output<SeccionCorregibleFicha>();
  readonly cerrar = output<void>();

  readonly comunas: SearchSelectOption<string>[] = [...COMUNAS_EMPRESA_OPCIONES];
  /** La primera que se puede arreglar aquí; al guardarla aparece la siguiente. */
  readonly editable = computed(
    (): Extract<CorreccionDeclaracion, { tipo: 'comuna' | 'codigo' }> | null => {
      for (const correccion of this.fila().correcciones) {
        if (correccion.tipo === 'comuna' && this.puede().comuna) return correccion;
        if (correccion.tipo === 'codigo' && this.puede().codigo) return correccion;
      }
      return null;
    },
  );
  readonly seccionFicha = computed((): SeccionCorregibleFicha | null => {
    if (!this.puede().ficha || this.fila().idPersona == null) return null;
    for (const correccion of this.fila().correcciones) {
      if (correccion.tipo === 'ficha') return correccion.seccion;
    }
    return null;
  });
  readonly comuna = linkedSignal<unknown, string>({
    source: this.editable,
    computation: () => '',
  });
  readonly codigo = linkedSignal<unknown, number | null>({
    source: this.editable,
    computation: () => null,
  });
  readonly conCambios = computed(() => !!this.comuna() || this.codigo() !== null);
  readonly intentado = linkedSignal<unknown, boolean>({
    source: this.editable,
    computation: () => false,
  });
  readonly codigos = computed((): SearchSelectOption<number>[] => {
    const editable = this.editable();
    if (editable?.tipo !== 'codigo') return [];
    const digito = PRIMER_DIGITO[editable.descuento ? 'descuento' : 'haber'];
    return (this.catalogo() ?? [])
      .filter((opcion) => opcion.codigoLre.startsWith(digito))
      .map((opcion) => ({
        value: opcion.idCatalogoLre,
        label: opcion.nombreLre,
        description: `Código ${opcion.codigoLre}`,
      }));
  });
  readonly falta = computed(() => {
    const tipo = this.editable()?.tipo;
    if (tipo === 'comuna') return this.comuna() ? '' : 'Elija la comuna.';
    return this.codigo() == null ? 'Elija el código.' : '';
  });

  guardar(): void {
    const editable = this.editable();
    this.intentado.set(true);
    if (!editable || this.falta() || this.guardando()) return;
    this.corregir.emit(
      editable.tipo === 'comuna'
        ? { tipo: 'comuna', comuna: this.comuna() }
        : { tipo: 'codigo', idConcepto: editable.idConcepto, idCatalogoLre: this.codigo()! },
    );
  }
}
