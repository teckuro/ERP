import { Injectable, inject } from '@angular/core';

import { desplazarPeriodo } from '../../../shared/dominio/periodo';
import type { FilaCalculoTrabajadorListado, NominaPeriodo } from '../models/nomina-periodo.models';
import type { LiquidacionCalculada } from '../models/proceso-mensual.model';
import { NominaPeriodoCalculoAdapterService } from './nomina-periodo-calculo-adapter.service';
import { NominaPeriodoService } from './nomina-periodo.service';

/** Cálculo vigente de la nómina equivalente del mes anterior. */
export interface MesAnteriorCalculo {
  periodo: string;
  filas: ReadonlyMap<number, FilaCalculoTrabajadorListado>;
}

/** Lee el mes anterior para comparar. No calcula ni guarda nada. */
@Injectable({ providedIn: 'root' })
export class NominaComparacionMensualService {
  private readonly nominas = inject(NominaPeriodoService);
  private readonly calculo = inject(NominaPeriodoCalculoAdapterService);

  /**
   * `null`: no hay con qué comparar. Se comparan nóminas del mismo tipo; una rectificación solo
   * tiene las diferencias, así que no es comparable.
   */
  async cargarMesAnterior(nomina: NominaPeriodo): Promise<MesAnteriorCalculo | null> {
    if (nomina.naturaleza === 'rectificacion') return null;
    const periodo = desplazarPeriodo(nomina.periodo, -1);
    const anterior = (await this.nominas.listarResumenes()).find(
      (n) =>
        n.periodo === periodo &&
        n.tipo === nomina.tipo &&
        n.naturaleza === nomina.naturaleza &&
        n.estado !== 'anulada' &&
        n.evidenciaCalculo?.calculoVigente === true,
    );
    if (!anterior) return null;
    const filas = await this.calculo.listarFilasCalculo(anterior.id);
    if (filas.length === 0) return null;
    return { periodo, filas: new Map(filas.map((fila) => [fila.idPersona, fila])) };
  }

  async cargarLiquidacion(
    fila: FilaCalculoTrabajadorListado,
    periodo: string,
  ): Promise<LiquidacionCalculada | null> {
    const detalle = await this.calculo.obtenerDetalleTrabajadorCalculo(
      fila.idCalculoTrabajador,
      periodo,
    );
    return detalle?.liquidacion ?? null;
  }
}
