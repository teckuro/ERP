import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { CampoContrato, FaltaContrato } from '../../models/contrato-documento.model';
import { repartirFaltas, tituloFaltas } from '../../utils/contrato-documento.presenter';
import { EnlaceOtraPestanaComponent } from '../enlace-otra-pestana/enlace-otra-pestana.component';

/** Lo que impide emitir un contrato o un anexo, y lo que conviene revisar. */
@Component({
  selector: 'app-avisos-contrato',
  imports: [EnlaceOtraPestanaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './avisos-contrato.component.html',
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './avisos-contrato.component.css',
  ],
})
export class AvisosContratoComponent {
  readonly vista = input.required<{
    idPersona: number;
    faltan: FaltaContrato[];
    avisos: string[];
  }>();
  /** Sin acceso no se ofrece el enlace: se dice a quién pedirlo. */
  readonly puedeAbrir = input.required<{ empresa: boolean; plantilla: boolean }>();
  /** Se intentó emitir: también se resume lo que falta en esta pantalla. */
  readonly intentado = input(false);
  readonly enfocar = output<CampoContrato>();

  private readonly faltas = computed(() => repartirFaltas(this.vista().faltan));
  readonly faltanAqui = computed(() => this.faltas().aqui);
  readonly faltanFuera = computed(() =>
    this.faltas().fuera.map((falta) => ({ ...falta, enlace: this.enlace(falta) })),
  );
  readonly tituloFaltas = computed(() => tituloFaltas(this.faltanAqui().length));

  /** `ruta` nula: esta persona no puede abrir esa pantalla. */
  private enlace({ en }: FaltaContrato): { ruta: (string | number)[] | null; texto: string } {
    const puede = this.puedeAbrir();
    switch (en) {
      case 'empresa':
        return puede.empresa
          ? { ruta: ['/empresas'], texto: 'Ir a Empresas' }
          : { ruta: null, texto: 'Pídalo al dueño del ERP.' };
      case 'plantilla':
        return puede.plantilla
          ? { ruta: ['/administracion'], texto: 'Ir a Administrador' }
          : { ruta: null, texto: 'Pídalo a un administrador.' };
      default:
        return { ruta: ['/empleados', this.vista().idPersona], texto: 'Ir a la ficha' };
    }
  }
}
