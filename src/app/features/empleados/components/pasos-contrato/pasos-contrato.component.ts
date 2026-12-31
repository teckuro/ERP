import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { Printer, Upload } from 'lucide-angular/src/icons';

import { EstadoFilaComponent } from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import type { PapelEnPasos } from '../../utils/contrato-documento.presenter';
import { EnlaceOtraPestanaComponent } from '../enlace-otra-pestana/enlace-otra-pestana.component';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Qué sigue después de emitir: imprimir, firmar, guardar la copia y registrar en la DT. */
@Component({
  selector: 'app-pasos-contrato',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    EnlaceOtraPestanaComponent,
    EstadoFilaComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pasos-contrato.component.html',
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './pasos-contrato.component.css',
  ],
})
export class PasosContratoComponent {
  readonly papel = input.required<PapelEnPasos>();
  readonly nombre = input('');
  readonly hoy = input.required<string>();
  readonly puedeEditar = input(false);
  readonly ocupado = input(false);
  readonly mensajeError = input('');
  readonly imprimir = output<void>();
  readonly subir = output<File>();
  readonly verFirmado = output<void>();
  readonly registrar = output<boolean>();
  /** Sin firmar: se anula y se abre otro con los mismos datos. */
  readonly corregir = output<void>();
  /** Firmado: se cambia con un anexo nuevo. */
  readonly cambiar = output<void>();
  readonly anular = output<void>();
  readonly volver = output<void>();

  readonly imprimirIcon = Printer;
  readonly subirIcon = Upload;

  readonly esAnexo = computed(() => this.papel().papel === 'anexo');
  readonly firmado = computed(() => this.papel().firmado);
  readonly registrado = computed(() => {
    const { registradoEl } = this.papel();
    return registradoEl ? formatearFecha(registradoEl) : '';
  });
  readonly registrarHasta = computed(() => formatearFecha(this.papel().registrarHasta));
  readonly registroVencido = computed(() => this.papel().registrarHasta < this.hoy());
  readonly firmarHasta = computed(() => formatearFecha(this.papel().firmarHasta));
  readonly firmaVencida = computed(() => (this.papel().firmarHasta ?? '9') < this.hoy());

  elegirArchivo(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const archivo = campo.files?.[0];
    // Permite volver a elegir el mismo archivo después de corregirlo.
    campo.value = '';
    if (archivo) this.subir.emit(archivo);
  }
}
