import { inject, Injectable } from '@angular/core';

import { LiquidacionesOficialesRepository } from '../../liquidaciones-oficiales/data-access/liquidaciones-oficiales.repository';
import type { LiquidacionFila } from '../../liquidaciones-oficiales/models/liquidacion-vista.model';
import { presentarLiquidaciones } from '../../liquidaciones-oficiales/presenters/liquidaciones-vista.presenter';
import { liquidacionPagada } from '../../liquidaciones-oficiales/rules/pago-anterior.rules';
import { LiquidacionesOficialesService } from '../../liquidaciones-oficiales/services/liquidaciones-oficiales.service';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';

export type LiquidacionVigente = Awaited<
  ReturnType<LiquidacionesOficialesRepository['obtenerLiquidacionPeriodo']>
>;

/** Liquidaciones de una nómina y qué personas ya cobraron. Lo usan el avance del mes y Vencimientos. */
@Injectable({ providedIn: 'root' })
export class LiquidacionesMesService {
  private readonly repository = inject(LiquidacionesOficialesRepository);
  private readonly liquidaciones = inject(LiquidacionesOficialesService);
  private readonly nominas = inject(NominaPeriodoService);

  /** La liquidación vigente de esa nómina, como en Declaraciones. */
  vigente(nomina: NominaPeriodoResumen): Promise<LiquidacionVigente> {
    const idCalculo = nomina.evidenciaCalculo?.idCalculoPeriodo;
    return idCalculo
      ? this.repository.obtenerLiquidacionPeriodo(nomina.periodo, idCalculo)
      : Promise.resolve(null);
  }

  /** Una fila por persona. Un sueldo pagado con una versión anterior no se reclama otra vez. */
  async filas(
    nomina: NominaPeriodoResumen,
    { idLiquidacionPeriodo, version }: NonNullable<LiquidacionVigente>,
  ): Promise<LiquidacionFila[]> {
    const trabajadores =
      await this.liquidaciones.listarTrabajadoresLiquidacion(idLiquidacionPeriodo);
    if (version <= 1 || trabajadores.every(liquidacionPagada)) {
      return presentarLiquidaciones(trabajadores, new Map());
    }
    const versiones = await this.nominas.listarLiquidacionesNomina(nomina.id);
    return presentarLiquidaciones(
      trabajadores,
      new Map(),
      await this.liquidaciones.listarPagosAnteriores(trabajadores, version, versiones),
    );
  }
}
