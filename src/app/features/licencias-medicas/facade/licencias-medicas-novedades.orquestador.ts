import { Injectable, inject } from '@angular/core';

import { NovedadesMensualesService } from '../../nomina-mensual/novedades/services/novedades-mensuales.service';
import type {
  GuardarLicenciaMedicaInput,
  LicenciaMedica,
  NovedadDeLicencia,
} from '../models/licencia-medica.model';
import {
  licenciaMedicaEstadoEsFinal,
  planificarNovedadesLicencia,
  type NovedadLicenciaPeriodoPlan,
} from '../rules/licencia-medica-novedades.rules';
import { LicenciasMedicasService } from '../services/licencias-medicas.service';

/**
 * Une la licencia con los movimientos que descuentan sus días. Cada paso se puede repetir: si uno
 * falla a medio camino, volver a intentarlo termina lo que faltaba sin duplicar movimientos.
 */
@Injectable({ providedIn: 'root' })
export class LicenciasMedicasNovedadesOrquestador {
  private readonly licencias = inject(LicenciasMedicasService);
  private readonly novedades = inject(NovedadesMensualesService);

  /** Guarda sin tocar la nómina: queda por revisar. */
  guardarPorRevisar(input: GuardarLicenciaMedicaInput): Promise<LicenciaMedica> {
    return this.licencias.guardar({ ...input, estado: 'pendiente_revision' });
  }

  /** Crea un movimiento autorizado por cada mes que toca el reposo. */
  async vincular(idLicencia: number, usuario: string): Promise<LicenciaMedica> {
    const actual = await this.licencias.obtener(idLicencia);
    if (!actual || licenciaMedicaEstadoEsFinal(actual.estado)) {
      throw new Error('Esta licencia ya está cerrada. Actualice el listado para ver su estado.');
    }
    const { idPersona, folio, fechaInicio, fechaTermino } = actual;
    if (!idPersona || !folio || !fechaInicio || !fechaTermino) {
      throw new Error('Complete la persona, el folio y las fechas de la licencia.');
    }
    const plan = planificarNovedadesLicencia({ fechaInicio, fechaTermino, tipo: actual.tipo });

    await this.licencias.confirmar(idLicencia);
    const vigentes = await this.licencias.listarNovedadesVigentes(idLicencia);
    const coincide = (novedad: NovedadDeLicencia, tramo: NovedadLicenciaPeriodoPlan) =>
      novedad.idPersona === idPersona &&
      novedad.periodo === tramo.periodo &&
      novedad.cantidad === tramo.cantidad &&
      novedad.fechaEvento === tramo.fechaEvento &&
      novedad.codigoMotivoAusencia === tramo.codigoMotivoAusencia;

    // De un intento anterior con otras fechas u otra persona.
    await this.anular(vigentes.filter((n) => !plan.some((tramo) => coincide(n, tramo))));
    for (const tramo of plan) {
      const existente = vigentes.find((n) => coincide(n, tramo));
      if (existente) {
        if (existente.estado !== 'aprobada') {
          await this.novedades.autorizarNovedad(existente.idNovedad, usuario);
        }
        continue;
      }
      await this.novedades.crearNovedad(
        {
          periodo: tramo.periodo,
          idPersona,
          idContrato: actual.idContrato,
          idConcepto: null,
          categoria: 'licencia_permiso',
          tipoMovimiento: 'informativo',
          cantidad: tramo.cantidad,
          unidad: 'dias',
          monto: null,
          origen: 'integracion_externa',
          fechaEvento: tramo.fechaEvento,
          observacion: actual.observacion,
          referenciaExterna: folio,
          codigoMotivoAusencia: tramo.codigoMotivoAusencia,
          idLicencia,
          creadoPor: usuario,
        },
        { estado: 'aprobada', aprobadoPor: usuario },
      );
    }
    return this.licencias.marcarVinculadaNomina(idLicencia);
  }

  /** Los días vuelven a pagarse como trabajados y la licencia queda por revisar. */
  async desvincular(idLicencia: number): Promise<LicenciaMedica> {
    await this.anular(await this.licencias.listarNovedadesVigentes(idLicencia));
    return this.licencias.guardar({ idLicencia, estado: 'pendiente_revision' });
  }

  /** No afecta la nómina; el motivo queda en la licencia. */
  async rechazar(idLicencia: number, motivo: string): Promise<LicenciaMedica> {
    // Una vinculación que falló a medias pudo dejar movimientos.
    await this.anular(await this.licencias.listarNovedadesVigentes(idLicencia));
    return this.licencias.guardar({ idLicencia, estado: 'rechazada', observacion: motivo });
  }

  /** Vuelve a revisión una rechazada: su motivo deja de aplicar. */
  reabrir(idLicencia: number): Promise<LicenciaMedica> {
    return this.licencias.guardar({ idLicencia, estado: 'pendiente_revision', observacion: '' });
  }

  /** El subsidio suele conocerse después: se anota sin sacar la licencia de la nómina. */
  informarSubsidio(licencia: LicenciaMedica, montoSubsidio: number): Promise<LicenciaMedica> {
    return this.licencias.guardar({
      idLicencia: licencia.idLicencia,
      estado: licencia.estado,
      montoSubsidio,
    });
  }

  private async anular(novedades: readonly NovedadDeLicencia[]): Promise<void> {
    for (const { idNovedad } of novedades) {
      await this.novedades.anularNovedad(idNovedad);
    }
  }
}
