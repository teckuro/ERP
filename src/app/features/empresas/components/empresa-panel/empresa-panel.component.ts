import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';

import { WorkspaceLoadingComponent } from '../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import { TooltipComponent } from '../../../../shared/components/ui/tooltip/tooltip.component';
import type {
  EmpresaFormPayload,
  EmpresaFormValidation,
  OrganismoMutualCatalogo,
} from '../../models/empresa.model';
import { COMUNAS_EMPRESA_OPCIONES, regionDeComuna } from '../../rules/empresa-ubicacion.rules';

export type EmpresaPanelTab = 'identificacion' | 'ubicacion' | 'contacto' | 'remuneraciones';
type CampoValidable = keyof EmpresaFormValidation['erroresCampo'];

/** Pestaña donde está cada campo con validación, para llevar al usuario al error. */
export const TAB_POR_CAMPO: Partial<Record<CampoValidable, EmpresaPanelTab>> = {
  rutCompleto: 'identificacion',
  razonSocial: 'identificacion',
  comuna: 'ubicacion',
  emailContacto: 'contacto',
  representanteLegalEmail: 'contacto',
  rutRepresentante: 'contacto',
  idOrganismoMutual: 'remuneraciones',
  tasaAdicionalDiferenciada: 'remuneraciones',
  vigenciaFin: 'remuneraciones',
};

const TABS: readonly { id: EmpresaPanelTab; label: string }[] = [
  { id: 'identificacion', label: 'Empresa' },
  { id: 'ubicacion', label: 'Ubicación' },
  { id: 'contacto', label: 'Contacto' },
  { id: 'remuneraciones', label: 'Remuneraciones' },
];

/**
 * Panel lateral de la ficha de empresa: pestañas, cuerpo con scroll y pie fijo.
 * Presentación pura: el container guarda, valida y decide qué hacer al cerrar.
 */
@Component({
  selector: 'app-empresa-panel',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideAngularModule,
    SearchSelectComponent,
    CalendarInputComponent,
    TooltipComponent,
    WorkspaceLoadingComponent,
  ],
  templateUrl: './empresa-panel.component.html',
  styleUrl: './empresa-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmpresaPanelComponent {
  readonly model = input.required<EmpresaFormPayload>();
  readonly rutCompleto = input('');
  readonly rutRepresentante = input('');
  readonly organismos = input<OrganismoMutualCatalogo[]>([]);
  readonly validacion = input<EmpresaFormValidation | null>(null);
  readonly pendientes = input<string[]>([]);
  readonly tab = input<EmpresaPanelTab>('identificacion');
  readonly cargando = input(false);
  readonly guardando = input(false);
  readonly hayCambios = input(false);
  readonly soloConsulta = input(false);
  readonly errorCarga = input<string | null>(null);
  readonly errorGuardado = input<string | null>(null);
  readonly mensajeExito = input<string | null>(null);

  readonly modelChange = output<EmpresaFormPayload>();
  readonly rutRepresentanteChange = output<string>();
  readonly tabChange = output<EmpresaPanelTab>();
  readonly guardar = output<void>();
  readonly descartar = output<void>();
  readonly cerrar = output<void>();
  readonly reintentar = output<void>();

  readonly tabs = TABS;
  readonly comunaOptions: SearchSelectOption<string>[] = [...COMUNAS_EMPRESA_OPCIONES];

  readonly organismoOptions = computed<SearchSelectOption<number>[]>(() =>
    this.organismos().map((organismo) => ({
      value: organismo.idOrganismoMutual,
      label: organismo.nombre,
      description: organismo.codigo,
    })),
  );

  /** La región sale de la comuna; si la comuna no se reconoce, se muestra la guardada. */
  readonly region = computed(() => regionDeComuna(this.model().comuna) ?? this.model().region ?? '');

  readonly erroresPorTab = computed(() => {
    const conteo: Record<EmpresaPanelTab, number> = { identificacion: 0, ubicacion: 0, contacto: 0, remuneraciones: 0 };
    for (const campo of Object.keys(this.validacion()?.erroresCampo ?? {}) as CampoValidable[]) {
      const tab = TAB_POR_CAMPO[campo];
      if (tab) conteo[tab]++;
    }
    return conteo;
  });

  readonly titulo = computed(() => this.model().razonSocial?.trim() || 'Empresa');

  patch(partial: Partial<EmpresaFormPayload>): void {
    this.modelChange.emit({ ...this.model(), ...partial });
  }

  texto(valor: string | null | undefined): string | null {
    const limpio = (valor ?? '').trim();
    return limpio ? valor! : null;
  }

  onComunaChange(comuna: string | null): void {
    this.patch({ comuna: comuna || null, region: regionDeComuna(comuna) ?? this.model().region });
  }

  onAplicaMutualChange(checked: boolean): void {
    if (!checked) {
      this.patch({
        aplicaMutual: false,
        idOrganismoMutual: null,
        tasaAdicionalDiferenciada: null,
        fuenteResolucionOCertificado: null,
        vigenciaInicio: null,
        vigenciaFin: null,
      });
      return;
    }
    this.patch({ aplicaMutual: true });
  }

  onTasaChange(valor: unknown): void {
    this.patch({ tasaAdicionalDiferenciada: valor === '' || valor == null ? null : Number(valor) });
  }

  error(campo: CampoValidable): string | null {
    return this.validacion()?.erroresCampo?.[campo] ?? null;
  }

  irATabDePendiente(pendiente: string): void {
    this.tabChange.emit(pendiente.includes('mutual') ? 'remuneraciones' : 'ubicacion');
  }
}
