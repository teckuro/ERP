import { Injectable, inject } from '@angular/core';

import { NominaPeriodoRepository } from '../data-access/nomina-periodo.repository';
import { exigirTransicionNomina } from '../rules/nomina-periodo-state.rules';
import {
  estadoQueCierraElMes,
  NominaCerradaError,
  nominasPorRecalcular,
  type NominaDePersona,
} from '../rules/nominas-de-persona.rules';

const ESTADOS_CON_CALCULO: ReadonlySet<string> = new Set([
  'calculada',
  'validada',
  'aprobada',
  'liquidada',
  'reabierta',
]);

/** Decide si un cambio todavía entra a la nómina y deja sin vigencia el cálculo que quedó atrás. */
@Injectable({ providedIn: 'root' })
export class NominaVigenciaCalculoService {
  private readonly repo = inject(NominaPeriodoRepository);

  /** Lanza `NominaCerradaError` si el mes de la persona ya no admite cambios. */
  async exigirMesAbierto(periodo: string, idPersona: number): Promise<NominaDePersona[]> {
    const nominas = await this.repo.listarNominasDePersona(periodo, idPersona);
    const estado = estadoQueCierraElMes(nominas);
    if (estado) throw new NominaCerradaError(estado);
    return nominas;
  }

  /**
   * Se llama antes de guardar: si la nómina no se puede marcar, el movimiento tampoco se guarda y
   * nunca queda un cálculo que parece al día sin estarlo.
   */
  async prepararCambio(periodo: string, idPersona: number, motivo: string): Promise<void> {
    await this.invalidarVarias(await this.exigirMesAbierto(periodo, idPersona), motivo);
  }

  /** Para lo que se repite: un mes ya cerrado queda como está y cuenta desde el siguiente. */
  async recalcularAbiertas(periodo: string, idPersona: number, motivo: string): Promise<void> {
    await this.invalidarVarias(await this.repo.listarNominasDePersona(periodo, idPersona), motivo);
  }

  async invalidar(nominaPeriodoId: string, motivo: string): Promise<void> {
    const nomina = await this.repo.obtenerNominaCompleta(nominaPeriodoId);
    if (!nomina) throw new Error('Nómina no encontrada.');
    if (!nomina.evidenciaCalculo?.calculoVigente) return;
    if (ESTADOS_CON_CALCULO.has(nomina.estado)) {
      exigirTransicionNomina(nomina.estado, 'en_revision');
      await this.repo.transicionarEstado(nomina.id, {
        estadoEsperado: nomina.estado,
        estadoDestino: 'en_revision',
        versionEstadoEsperada: nomina.versionEstado,
        motivo,
      });
    }
    await this.repo.invalidarCalculo(nominaPeriodoId);
    await this.repo.registrarEventoAuditoria({
      nominaPeriodoId,
      accion: 'calculo_invalidado',
      motivo,
    });
  }

  private async invalidarVarias(
    nominas: readonly NominaDePersona[],
    motivo: string,
  ): Promise<void> {
    for (const id of nominasPorRecalcular(nominas)) await this.invalidar(id, motivo);
  }
}
