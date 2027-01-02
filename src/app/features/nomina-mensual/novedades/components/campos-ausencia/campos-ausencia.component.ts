import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  primerDiaSqlDesdeYm,
  ultimoDiaSqlDesdeYm,
} from '../../../../../core/services/periodo-activo.service';
import { CalendarInputComponent } from '../../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  MOTIVOS_AUSENCIA_REGISTRO,
  requiereFolioLicencia,
  type MotivoAusenciaOpcion,
} from '../../models/motivo-ausencia.model';
import type {
  ErroresFormularioMovimiento,
  FormularioMovimiento,
} from '../../models/movimiento-vista.model';
import { cantidadEnTexto } from '../../presenters/movimientos-vista.presenter';
import { calcularDiasInclusiveSql } from '../../utils/novedades-ausencia-rango.util';

/** Motivo y días de una ausencia: los mismos campos en Movimientos y dentro de la nómina. */
@Component({
  selector: 'app-campos-ausencia',
  imports: [CalendarInputComponent, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../empleados/components/form-empleado-shared.css',
    '../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './campos-ausencia.component.css',
  ],
  templateUrl: './campos-ausencia.component.html',
})
export class CamposAusenciaComponent {
  readonly formulario = input.required<FormularioMovimiento>();
  readonly periodo = input.required<string>();
  readonly errores = input<ErroresFormularioMovimiento>({});
  readonly motivos = input<readonly MotivoAusenciaOpcion[]>(MOTIVOS_AUSENCIA_REGISTRO);
  readonly cambio = output<Partial<FormularioMovimiento>>();

  readonly minimo = computed(() => primerDiaSqlDesdeYm(this.periodo()));
  readonly maximo = computed(() => ultimoDiaSqlDesdeYm(this.periodo()));
  readonly esLicencia = computed(() => requiereFolioLicencia(this.formulario().motivo));
  readonly notaDias = computed(() => {
    const { desde, hasta } = this.formulario();
    const dias = calcularDiasInclusiveSql(desde, hasta);
    return dias ? cantidadEnTexto(dias, 'dias') : '';
  });
  readonly notaMotivo = computed(() => {
    switch (this.formulario().motivo) {
      case 'AUSENCIA_INJUSTIFICADA':
      case 'PERMISO_SIN_GOCE':
        return 'Se descuentan los días del sueldo.';
      case 'PERMISO_LEGAL':
        return 'No cambia el sueldo.';
      default:
        return this.esLicencia()
          ? ''
          : 'Las licencias se registran en Licencias médicas y llegan aquí solas.';
    }
  });

  /** En una ausencia de un día basta con indicar la fecha una vez. */
  cambiarDesde(desde: string): void {
    this.cambio.emit(this.formulario().hasta ? { desde } : { desde, hasta: desde });
  }

  cambiarHasta(hasta: string): void {
    this.cambio.emit({ hasta });
  }
}
