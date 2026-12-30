import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { Printer, Upload } from 'lucide-angular/src/icons';

import { EstadoFilaComponent } from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import type { ContratoEmitido } from '../../models/contrato-documento.model';
import {
  detalleEmision,
  estadoContrato,
  registrarHasta,
} from '../../utils/contrato-documento.presenter';

/** Qué sigue después de emitir: imprimir, firmar, guardar la copia y registrar en la DT. */
@Component({
  selector: 'app-pasos-contrato',
  imports: [EstadoFilaComponent, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pasos-contrato.component.html',
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './pasos-contrato.component.css',
  ],
})
export class PasosContratoComponent {
  readonly contrato = input.required<ContratoEmitido>();
  readonly nombre = input('');
  readonly hoy = input.required<string>();
  readonly puedeEditar = input(false);
  readonly ocupado = input(false);
  readonly mensajeError = input('');
  readonly imprimir = output<void>();
  readonly subir = output<File>();
  readonly verFirmado = output<void>();
  readonly registrar = output<boolean>();
  readonly anular = output<void>();
  readonly volver = output<void>();

  readonly imprimirIcon = Printer;
  readonly subirIcon = Upload;

  readonly estado = computed(() => estadoContrato(this.contrato(), this.hoy()));
  readonly firmado = computed(() => this.contrato().rutaFirmado !== null);
  readonly registrado = computed(() => {
    const { registradoEl } = this.contrato();
    return registradoEl ? formatearFecha(registradoEl) : '';
  });
  readonly registrarHasta = computed(() => formatearFecha(registrarHasta(this.contrato())));
  readonly registroVencido = computed(() => registrarHasta(this.contrato()) < this.hoy());
  readonly detalle = computed(() => detalleEmision(this.contrato()));
  readonly firmarHasta = computed(() => formatearFecha(this.contrato().firmarHasta));
  readonly firmaVencida = computed(() => this.contrato().firmarHasta < this.hoy());

  elegirArchivo(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const archivo = campo.files?.[0];
    // Permite volver a elegir el mismo archivo después de corregirlo.
    campo.value = '';
    if (archivo) this.subir.emit(archivo);
  }
}
