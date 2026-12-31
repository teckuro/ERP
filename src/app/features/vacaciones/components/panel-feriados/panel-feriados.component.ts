import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import type {
  FeriadoEmpresa,
  NuevoFeriado,
  SucursalVacaciones,
} from '../../models/vacaciones.model';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

interface Formulario {
  fecha: string;
  nombre: string;
  idSucursal: number | null;
}

/** Días que la empresa o una sucursal no trabaja, además de los feriados legales. */
@Component({
  selector: 'app-panel-feriados',
  imports: [
    IconoAccionComponent,
    CalendarInputComponent,
    FormsModule,
    MessageBoxComponent,
    PanelLateralComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-vacaciones.css',
  ],
  templateUrl: './panel-feriados.component.html',
})
export class PanelFeriadosComponent {
  readonly feriados = input.required<readonly FeriadoEmpresa[]>();
  readonly sucursales = input<readonly SucursalVacaciones[]>([]);
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');
  /** Sube con cada feriado agregado: recién ahí se vacía el formulario. */
  readonly agregados = input(0);

  readonly guardar = output<NuevoFeriado>();
  readonly eliminar = output<number>();
  readonly cerrar = output<void>();

  readonly formulario = linkedSignal<number, Formulario>({
    source: this.agregados,
    computation: () => ({ fecha: '', nombre: '', idSucursal: null }),
  });
  readonly conCambios = computed(() => {
    const { fecha, nombre, idSucursal } = this.formulario();
    return !!fecha || !!nombre.trim() || idSucursal !== null;
  });
  readonly errores = signal<{ fecha?: string; nombre?: string }>({});
  readonly porEliminar = signal<number | null>(null);

  readonly lista = computed(() => {
    const sucursales = new Map(this.sucursales().map((s) => [s.id, s.nombre]));
    return [...this.feriados()]
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((feriado) => ({
        id: feriado.id,
        nombre: feriado.nombre,
        fecha: formatearFecha(feriado.fecha),
        alcance:
          feriado.idSucursal === null
            ? 'Toda la empresa'
            : (sucursales.get(feriado.idSucursal) ?? 'Una sucursal'),
      }));
  });

  constructor() {
    effect(() => {
      if (this.mensajeError()) this.porEliminar.set(null);
    });
  }

  cambiar(cambio: Partial<Formulario>): void {
    this.formulario.update((actual) => ({ ...actual, ...cambio }));
    this.errores.set({});
  }

  enviar(): void {
    if (this.guardando() || !this.puedeEditar()) return;
    const { fecha, nombre, idSucursal } = this.formulario();
    const errores = {
      ...(fecha ? {} : { fecha: 'Indique la fecha.' }),
      ...(nombre.trim() ? {} : { nombre: 'Escriba el nombre.' }),
    };
    this.errores.set(errores);
    if (Object.keys(errores).length) return;
    this.guardar.emit({ fecha, nombre: nombre.trim(), idSucursal });
  }

  confirmar(): void {
    const id = this.porEliminar();
    this.porEliminar.set(null);
    if (id !== null && !this.guardando()) this.eliminar.emit(id);
  }
}
