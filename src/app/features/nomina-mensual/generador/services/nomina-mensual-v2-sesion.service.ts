import { Injectable, inject } from '@angular/core';

import { etiquetaPeriodoDesdeYm, PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import type { PayrollStepId } from '../../models/nomina-generador.models';
import type {
  EstadoBaseParametrosPeriodoView,
  OrigenBaseParametrosAlAvanzar,
} from '../models/nomina-parametros-base.models';
import type { NominaParametrosResumen } from '../models/nomina-parametros-resumen.models';
import type { ContextoTrazabilidadPasoNomina } from '../models/nomina-trazabilidad.models';
import { resolverOrigenBaseDesdeSnapshot } from '../mappers/nomina-parametros-base.mapper';
import { NominaCalculoSnapshotRepository } from '../../data-access/nomina-calculo-snapshot.repository';
import { NominaPeriodoRepository } from '../../data-access/nomina-periodo.repository';
import { pasoSegunEstadoNomina } from '../containers/nomina-mensual-v2-container/facade/nomina-mensual-v2-navegacion';
import { buildNominaParametrosContext } from '../rules/nomina-parametros-rango.rules';
import { NominaParametrosBaseService } from './nomina-parametros-base.service';
import { NominaParametrosResumenService } from './nomina-parametros-resumen.service';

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
  private readonly snapshotRepository = inject(NominaCalculoSnapshotRepository);
  private readonly nominaPeriodoRepository = inject(NominaPeriodoRepository);

  async resolverEstadoSesion(
    periodo = this.periodoActivo.periodoYm(),
    nominaPeriodoId?: string | null,
  ): Promise<EstadoSesionNominaV2> {
    const context = nominaPeriodoId
      ? await this.resolverContextoNomina(nominaPeriodoId)
      : null;

    const [estadoBase, resumen] = await Promise.all([
      context
        ? this.parametrosBaseService.obtenerEstadoBaseNomina(context)
        : this.parametrosBaseService.obtenerEstadoBasePeriodo(periodo),
      context
        ? this.parametrosResumenService.obtenerResumenParaNomina(context)
        : this.parametrosResumenService.obtenerResumen(periodo),
    ]);

    const parametrosPreparados = estadoBase.idCalculoPeriodoBase != null;
    let origenBase: OrigenBaseParametrosAlAvanzar | null = null;

    if (parametrosPreparados) {
      const snapshot = await this.snapshotRepository.obtenerSnapshotParametrosBase(
        resumen.periodo,
        context?.idEmpresa ?? null,
        context?.nominaPeriodoId ?? null,
      );
      origenBase = snapshot ? resolverOrigenBaseDesdeSnapshot(snapshot) : 'existenteSinDiferencias';
    }

    const pasoSegunEstado = nominaPeriodoId
      ? await this.resolverPasoSegunEstado(nominaPeriodoId)
      : null;

    return {
      pasoInicial: parametrosPreparados ? 'dotacion' : 'parameters',
      parametrosPreparados,
      estadoBase,
      origenBase,
      idCalculoPeriodoBase: estadoBase.idCalculoPeriodoBase,
      contextoTrazabilidad: this.buildContextoTrazabilidad(resumen, estadoBase, origenBase),
      pasoSegunEstado,
    };
  }

  private async resolverContextoNomina(nominaPeriodoId: string) {
    try {
      const cabecera = await this.nominaPeriodoRepository.obtenerCabecera(nominaPeriodoId);
      if (!cabecera) return null;
      return buildNominaParametrosContext(cabecera);
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : String(error);
      console.warn('[NominaMensualV2SesionService] No se pudo resolver contexto de parámetros:', mensaje);
      return null;
    }
  }

  /**
   * G2 · Paso en que se abre la nómina: el primer paso pendiente según su
   * estado y el avance persistido (`maximoPasoCompletado`). El último paso
   * visitado ya no decide la apertura: solo se sigue registrando.
   *
   * Si la nómina está `anulada` o no se puede leer, devuelve `null` (el
   * container cae al `pasoInicial`).
   */
  private async resolverPasoSegunEstado(
    nominaPeriodoId: string,
  ): Promise<PayrollStepId | null> {
    try {
      const cabecera = await this.nominaPeriodoRepository.obtenerCabecera(nominaPeriodoId);
      if (!cabecera) return null;
      return pasoSegunEstadoNomina(cabecera.estado, cabecera.maximoPasoCompletado);
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : String(error);
      console.warn('[NominaMensualV2SesionService] No se pudo resolver el paso según el estado:', mensaje);
      return null;
    }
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
