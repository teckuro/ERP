import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import type { ParametrosLiquidacionEjemplo } from '../../../../shared/components/documento-liquidacion-sheet';
import type { ConfigDocumentoLiquidacion } from '../../models/administracion.model';
import type { VistaPreviaDocumentoLiquidacion } from '../../rules/administracion.rules';
import { AdminDocumentoPreviewSheetComponent } from '../admin-documento-preview-sheet/admin-documento-preview-sheet.component';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

type Marca = 'mostrarRut' | 'mostrarDireccion' | 'mostrarRepresentante';

/** Qué muestra la liquidación, con el resultado al lado. */
@Component({
  selector: 'app-formato-liquidacion',
  imports: [IconoAccionComponent, AdminDocumentoPreviewSheetComponent, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './formato-liquidacion.component.css',
  ],
  templateUrl: './formato-liquidacion.component.html',
})
export class FormatoLiquidacionComponent {
  readonly config = input.required<ConfigDocumentoLiquidacion>();
  readonly vista = input.required<VistaPreviaDocumentoLiquidacion>();
  readonly parametros = input.required<ParametrosLiquidacionEjemplo>();
  readonly modificado = input(false);
  readonly ocupado = input(false);
  readonly logoRoto = input(false);
  readonly mensajeError = input('');

  readonly cambiar = output<Partial<ConfigDocumentoLiquidacion>>();
  readonly elegirLogo = output<File>();
  readonly errorLogo = output<void>();
  readonly guardar = output<void>();
  readonly descartar = output<void>();

  readonly marcas: readonly { id: Marca; nombre: string }[] = [
    { id: 'mostrarRut', nombre: 'RUT de la empresa' },
    { id: 'mostrarDireccion', nombre: 'Dirección de la empresa' },
    { id: 'mostrarRepresentante', nombre: 'Representante legal' },
  ];
  readonly textoLogo = computed(() => (this.config().logoUrl ? 'Cambiar logo' : 'Subir logo'));

  marcar(marca: Marca, valor: boolean): void {
    this.cambiar.emit({ [marca]: valor });
  }

  alElegirArchivo(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const archivo = campo.files?.[0];
    // Permite volver a elegir el mismo archivo después de un error.
    campo.value = '';
    if (archivo) this.elegirLogo.emit(archivo);
  }

  imprimir(): void {
    window.print();
  }
}
