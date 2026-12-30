import { inject, Injectable } from '@angular/core';

import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import {
  liquidacionesVigentes,
  nominasDelReporte,
  versionVigente,
} from '../../reportes/rules/remuneraciones-mes.rules';
import { jornadaDj } from '../data-access/dj1887.mapper';
import { Dj1887Repository } from '../data-access/dj1887.repository';
import type { DeclaracionDj, JornadaDj, LiquidacionDj } from '../models/dj1887.model';
import type { AnioDj } from '../rules/dj1887-anio.rules';
import { calcularDj1887 } from '../rules/dj1887-calculo.rules';
import { mesesPendientes } from '../rules/dj1887-meses.rules';

/** Arma la DJ 1887 de un año desde las liquidaciones y finiquitos. Solo lee. */
@Injectable({ providedIn: 'root' })
export class Dj1887Service {
  private readonly repository = inject(Dj1887Repository);
  private readonly nominaService = inject(NominaPeriodoService);

  async preparar(anio: AnioDj, hoy: string): Promise<DeclaracionDj> {
    const resumenes = await this.nominaService.listarResumenes();
    const nominas = nominasDelReporte(resumenes).filter((n) =>
      n.periodo.startsWith(`${anio.anio}-`),
    );
    const versiones = await Promise.all(
      nominas.map(async (nomina) => ({
        nomina,
        version: versionVigente(await this.nominaService.listarLiquidacionesNomina(nomina.id)),
      })),
    );
    const [leidas, finiquitos] = await Promise.all([
      this.repository.listarLiquidaciones(
        versiones.flatMap(({ version }) => (version ? [version.idLiquidacionPeriodo] : [])),
      ),
      this.repository.listarFiniquitos(anio.anio),
    ]);
    const liquidaciones = liquidacionesVigentes<LiquidacionDj>(
      versiones.map(({ nomina, version }) => ({
        nomina,
        filas: leidas
          .filter((fila) => fila.idVersion === version?.idLiquidacionPeriodo)
          .map((fila) => ({
            ...fila,
            periodo: nomina.periodo,
            esRectificacion: nomina.naturaleza === 'rectificacion',
          })),
      })),
    );
    const jornadas = await this.leerJornadas(liquidaciones);
    return {
      anio: anio.anio,
      ...calcularDj1887({ anio, liquidaciones, finiquitos, jornadas }),
      pendientes: mesesPendientes(resumenes, anio.anio, hoy),
    };
  }

  private async leerJornadas(
    liquidaciones: readonly LiquidacionDj[],
  ): Promise<Map<number, (JornadaDj | null)[]>> {
    const ids = liquidaciones.flatMap((l) => (l.idPersona === null ? [] : [l.idPersona]));
    const jornadas = new Map<number, (JornadaDj | null)[]>();
    for (const fila of await this.repository.listarJornadas(ids)) {
      if (fila.id_persona === null) continue;
      const suyas = jornadas.get(fila.id_persona) ?? [];
      jornadas.set(fila.id_persona, [...suyas, jornadaDj(fila.tipo_jornada_nombre)]);
    }
    return jornadas;
  }
}
