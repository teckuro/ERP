import { inject, Injectable } from '@angular/core';

import { EmpleadosService } from '../../empleados/services/empleados.service';
import {
  bloqueosPorTrabajador,
  type BloqueosCalculo,
} from '../rules/nomina-bloqueos-trabajador.rules';
import { NominaPeriodoCalculoAdapterService } from './nomina-periodo-calculo-adapter.service';
import { ProcesoMensualService } from './proceso-mensual.service';

/**
 * Tras un cálculo rechazado, averigua qué trabajadores lo impiden y por qué. Repite el
 * cálculo sin guardar nada, con las fichas que ya congeló el intento fallido.
 */
@Injectable({ providedIn: 'root' })
export class NominaBloqueosCalculoService {
  private readonly calculo = inject(NominaPeriodoCalculoAdapterService);
  private readonly proceso = inject(ProcesoMensualService);
  private readonly empleados = inject(EmpleadosService);

  async listarBloqueos(nominaPeriodoId: string): Promise<BloqueosCalculo> {
    const { nomina, resultado } = await this.calculo.calcularResultado(nominaPeriodoId, {
      insumosFicha: 'leer-congelados',
    });
    const prevalidacion = await this.proceso.ejecutarPrevalidaciones(
      nomina.periodo,
      nomina.trabajadorIds.map(Number).filter(Number.isFinite),
    );
    const pendientes = prevalidacion.trabajadoresPendientesRevision;
    const idsConFichaPendiente = pendientes
      .filter((pendiente) => pendiente.aptoFicha !== true)
      .map((pendiente) => pendiente.idPersona);
    // Sin el detalle de la ficha igual se nombra a la persona, con el motivo general.
    const datosFaltantes = await this.empleados
      .pendientesDeFichas(idsConFichaPendiente, nomina.periodo)
      .catch(() => new Map());

    return {
      trabajadores: bloqueosPorTrabajador(pendientes, resultado.liquidaciones, datosFaltantes),
      parametros: prevalidacion.bloqueos
        .filter((bloqueo) => bloqueo.area === 'PARAMETROS')
        .map((bloqueo) => bloqueo.texto),
    };
  }
}
