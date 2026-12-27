import { inject, Injectable } from '@angular/core';

import { EmpleadosService } from '../../empleados/services/empleados.service';
import type { EmpleadoListado } from '../../empleados/models/empleado-listado.model';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import type { LicenciaMedica } from '../../licencias-medicas/models/licencia-medica.model';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { nominasConLiquidacionesDisponibles } from '../../nomina-mensual/rules/nomina-liquidaciones-internas-ui.rules';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import type { DatosVacaciones } from '../../vacaciones/models/vacaciones.model';
import { sumarMeses } from '../../vacaciones/rules/saldo-vacaciones.rules';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import { ReportesRepository } from '../data-access/reportes.repository';
import type { LiquidacionesMes } from '../models/reportes.model';
import {
  liquidacionesVigentes,
  nominasDelReporte,
  versionVigente,
} from '../rules/remuneraciones-mes.rules';

/** Lecturas de los reportes. No calcula, no emite ni guarda nada. */
@Injectable({ providedIn: 'root' })
export class ReportesService {
  private readonly repository = inject(ReportesRepository);
  private readonly nominaService = inject(NominaPeriodoService);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly vacacionesService = inject(VacacionesService);
  private readonly licenciasService = inject(LicenciasMedicasService);

  /** Nóminas liquidadas sin anticipos; incluye las extraordinarias para poder avisarlas. */
  async listarNominas(): Promise<NominaPeriodoResumen[]> {
    return nominasConLiquidacionesDisponibles(await this.nominaService.listarResumenes()).filter(
      (n) => n.naturaleza !== 'anticipo',
    );
  }

  async liquidacionesDelMes(
    nominas: readonly NominaPeriodoResumen[],
    periodo: string,
    conAportes: boolean,
  ): Promise<LiquidacionesMes> {
    const versiones = await Promise.all(
      nominasDelReporte(nominas)
        .filter((n) => n.periodo === periodo)
        .map(async (nomina) => ({
          nomina,
          version: versionVigente(await this.nominaService.listarLiquidacionesNomina(nomina.id)),
        })),
    );
    const filas = await this.repository.listarLiquidaciones(
      versiones.flatMap(({ version }) => (version ? [version.idLiquidacionPeriodo] : [])),
      conAportes,
    );
    const porNomina = versiones.map(({ nomina, version }) => ({
      nomina,
      filas: filas.filter((f) => f.idLiquidacionPeriodo === version?.idLiquidacionPeriodo),
    }));
    // Una rectificación puede no traer aportes si no cambió la base: se revisan las originales.
    const sinAportes =
      conAportes &&
      porNomina.some(
        (n) =>
          n.nomina.naturaleza !== 'rectificacion' &&
          n.filas.length > 0 &&
          n.filas.every((f) => !f.conAportes),
      );
    return { filas: liquidacionesVigentes(porNomina), sinAportes };
  }

  empleados(): Promise<EmpleadoListado[]> {
    return this.empleadosService.listar();
  }

  vacaciones(hoy: string): Promise<DatosVacaciones> {
    return this.vacacionesService.cargar(hoy);
  }

  /** Las que terminan en los últimos 12 meses o después. */
  licencias(hoy: string): Promise<LicenciaMedica[]> {
    return this.licenciasService.listar({ terminaDesde: sumarMeses(hoy, -12) });
  }
}
