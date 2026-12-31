import { Component, input, output } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { CircleAlert } from 'lucide-angular/src/icons';

import type { EmpleadoFormCatalogos } from '../../models/empleado-catalogos.model';
import type { EmpleadoFormGroup } from '../../models/empleado-form.model';
import type { PendienteVisible } from '../../rules/pendiente-ficha-lugar.rules';
import type { BloqueFicha } from '../../utils/ficha-empleado-panel.presenter';
import { FichaEmpleadoArregloComponent } from '../ficha-empleado-arreglo/ficha-empleado-arreglo.component';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Datos de una pestaña por grupos. Lo que falta ocupa el lugar del dato y se corrige ahí. */
@Component({
  selector: 'app-ficha-empleado-datos',
  imports: [IconoAccionComponent, FichaEmpleadoArregloComponent, LucideAngularModule],
  templateUrl: './ficha-empleado-datos.component.html',
  styleUrl: './ficha-empleado-datos.component.css',
})
export class FichaEmpleadoDatosComponent {
  readonly bloques = input.required<readonly BloqueFicha[]>();
  readonly form = input.required<EmpleadoFormGroup>();
  readonly catalogos = input.required<EmpleadoFormCatalogos>();
  readonly puedeEditar = input(false);
  /** Pendiente que se está corrigiendo en su lugar. */
  readonly abierto = input<string | null>(null);
  readonly guardando = input(false);
  readonly error = input('');

  readonly corregir = output<PendienteVisible>();
  readonly guardar = output<void>();
  readonly cancelar = output<void>();

  readonly alertaIcon = CircleAlert;
}
