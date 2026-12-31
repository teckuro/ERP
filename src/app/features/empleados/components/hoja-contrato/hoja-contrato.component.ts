import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  apartarPuntuacion,
  lineasTexto,
  ordinal,
  sinCortar,
} from '../../../../shared/dominio/texto-contrato';
import type { CampoContrato, HojaContrato } from '../../models/contrato-documento.model';

/** El contrato como se lee en papel. En borrador marca los datos y lleva a cada campo. */
@Component({
  selector: 'app-hoja-contrato',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hoja-contrato.component.html',
  styleUrl: './hoja-contrato.component.css',
})
export class HojaContratoComponent {
  readonly hoja = input.required<HojaContrato>();
  readonly borrador = input(false);
  /** Campo que se está escribiendo. */
  readonly mirando = input<CampoContrato | null>(null);
  readonly elegir = output<CampoContrato>();

  readonly clausulas = computed(() =>
    this.hoja().clausulas.map(({ titulo, partes }, i) => ({
      numero: ordinal(i + 1).toUpperCase(),
      titulo,
      lineas: lineasTexto(partes).map((linea) => ({
        ...linea,
        partes: apartarPuntuacion(linea.partes),
      })),
    })),
  );

  protected readonly sinCortar = sinCortar;

  elegirCon(evento: Event, campo: CampoContrato): void {
    evento.preventDefault();
    this.elegir.emit(campo);
  }
}
