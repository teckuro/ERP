import { Injectable, inject } from '@angular/core';

import { etiquetaPeriodoDesdeYm, PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import type { PayrollStepId } from '../../models/nomina-generador.models';
import type { NominaPeriodo } from '../../models/nomina-periodo.models';
import type {
  EstadoBaseParametrosPeriodoView,
  OrigenBaseParametrosAlAvanzar,
} from '../models/nomina-parametros-base.models';
import type { NominaParametrosResumen } from '../models/nomina-parametros-resumen.models';
import type { ContextoTrazabilidadPasoNomina } from '../models/nomina-trazabilidad.models';
import { pasoSegunEstadoNomina } from '../containers/nomina-mensual-v2-container/facade/nomina-mensual-v2-navegacion';
import { buildNominaParametrosContext } from '../rules/nomina-parametros-rango.rules';
import { NominaParametrosBaseService } from './nomina-parametros-base.service';
import { NominaParametrosResumenService } from './nomina-parametros-resumen.service';

export type NominaDeSesion = Parameters<typeof buildNominaParametrosContext>[0] &
  Pick<NominaPeriodo, 'estado' | 'maximoPasoCompletado'>;

export type EstadoSesionNominaV2 = {
  pasoInicial: PayrollStepId;
  parametrosPreparados: boolean;
  estadoBase: EstadoBaseParametrosPeriodoView;
  origenBase: OrigenBaseParametrosAlAvanzar | null;
  idCalculoPeriodoBase: number | null;
  contextoTrazabilidad: ContextoTrazabilidadPasoNomina | null;
  /**
   * Paso en que se abre la nómina según su estado (G2): el primer paso
   * pendiente. `null` cuando no hay nómina cargada o está anulada.
   */
  pasoSegunEstado: PayrollStepId | null;
};

@Injectable({ providedIn: 'root' })
export class NominaMensualV2SesionService {
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly parametrosBaseService = inject(NominaParametrosBaseService);
  private readonly parametrosResumenService = inject(NominaParametrosResumenService);

  /**
   * Con `nomina` (ya leída por quien abre) el estado es el de esa nómina y el paso de
   * apertura es el primero pendiente (G2); el último paso visitado no decide la apertura.
   */
  async resolverEstadoSesion(
    periodo = this.periodoActivo.periodoYm(),
    nomina: NominaDeSesion | null = null,
  ): Promise<EstadoSesionNominaV2> {
    const context = nomina ? buildNominaParametrosContext(nomina) : null;

    const [estadoBase, resumen] = await Promise.all([
      context
        ? this.parametrosBaseService.obtenerEstadoBaseNomina(context)
        : this.parametrosBaseService.obtenerEstadoBasePeriodo(periodo),
      context
        ? this.parametrosResumenService.obtenerResumenParaNomina(context)
        : this.parametrosResumenService.obtenerResumen(periodo),
    ]);

    const parametrosPreparados = estadoBase.idCalculoPeriodoBase != null;
    const origenBase = parametrosPreparados
      ? (estadoBase.origen ?? 'existenteSinDiferencias')
      : null;

    return {
      pasoInicial: parametrosPreparados ? 'dotacion' : 'parameters',
      parametrosPreparados,
      estadoBase,
      origenBase,
      idCalculoPeriodoBase: estadoBase.idCalculoPeriodoBase,
      contextoTrazabilidad: this.buildContextoTrazabilidad(resumen, estadoBase, origenBase),
      pasoSegunEstado: nomina
        ? pasoSegunEstadoNomina(nomina.estado, nomina.maximoPasoCompletado)
        : null,
    };
  }

  private buildContextoTrazabilidad(
    resumen: NominaParametrosResumen,
    estadoBase: EstadoBaseParametrosPeriodoView,
    origenBase: OrigenBaseParametrosAlAvanzar | null,
  ): ContextoTrazabilidadPasoNomina {
    return {
      periodo: resumen.periodo,
      nominaPeriodoId: resumen.nominaPeriodoId ?? null,
      parametrosResumen: {
        seccionesListas: resumen.seccionesListas,
        seccionesTotal: resumen.seccionesTotales,
        controlesVerificados: resumen.controlesVerificados,
        bloqueos: resumen.bloqueos,
        advertencias: resumen.requiereRevision,
      },
      parametrosBase: origenBase && estadoBase.idCalculoPeriodoBase
        ? {
            origen: origenBase,
            idCalculoPeriodoBase: estadoBase.idCalculoPeriodoBase,
            fechaBaseGuardada: estadoBase.fechaBaseGuardada,
          }
        : undefined,
    };
  }

  etiquetaPeriodo(periodo: string): string {
    return etiquetaPeriodoDesdeYm(periodo);
  }
}
