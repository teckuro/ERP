import { inject, Injectable } from '@angular/core';

import { LiquidacionesOficialesRepository } from '../../liquidaciones-oficiales/data-access/liquidaciones-oficiales.repository';
import type { LiquidacionPeriodoPago } from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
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

  /** Las liquidaciones vigentes de varias nóminas, por id de nómina, en una sola lectura. */
  async vigentesDe(
    nominas: readonly NominaPeriodoResumen[],
  ): Promise<ReadonlyMap<string, LiquidacionPeriodoPago>> {
    const calculos = nominas
      .map((nomina) => nomina.evidenciaCalculo?.idCalculoPeriodo)
      .filter((id) => id != null);
    const leidas = await this.repository.listarPagoPorCalculo([...new Set(calculos)]);
    const porCalculo = new Map(leidas.map((l) => [`${l.periodo}|${l.idCalculoPeriodo}`, l]));
    return new Map(
      nominas.flatMap((nomina) => {
        const vigente = porCalculo.get(
          `${nomina.periodo}|${nomina.evidenciaCalculo?.idCalculoPeriodo}`,
        );
        return vigente ? [[nomina.id, vigente] as const] : [];
      }),
    );
  }

  /** Todas las personas cobraron. Solo tras reabrir la nómina hay que mirar persona por persona. */
  async pagada(nomina: NominaPeriodoResumen, vigente: LiquidacionPeriodoPago): Promise<boolean> {
    if (!vigente.conPersonas) return false;
    if (!vigente.conSinPagar) return true;
    if (vigente.version <= 1) return false;
    return (await this.filas(nomina, vigente)).every((fila) => fila.saldada);
  }

  /** Una fila por persona. Un sueldo pagado con una versión anterior no se reclama otra vez. */
  async filas(
    nomina: NominaPeriodoResumen,
    {
      idLiquidacionPeriodo,
      version,
    }: Pick<NonNullable<LiquidacionVigente>, 'idLiquidacionPeriodo' | 'version'>,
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
