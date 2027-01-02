import { Injectable, inject } from '@angular/core';

import { NovedadesMensualesService } from '../../nomina-mensual/novedades/services/novedades-mensuales.service';
import { NominaCerradaError } from '../../nomina-mensual/rules/nominas-de-persona.rules';
import { ParametrosGeneralesService } from '../../parametros-generales/services/parametros-generales.service';
import type {
  GuardarLicenciaMedicaInput,
  LicenciaMedica,
  NovedadDeLicencia,
} from '../models/licencia-medica.model';
import {
  licenciaMedicaEstadoEsFinal,
  mensajeMesesCerrados,
  mensajeMesesSinParametros,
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
  private readonly parametros = inject(ParametrosGeneralesService);

  /** Guarda sin tocar la nómina: queda por revisar. */
  guardarPorRevisar(input: GuardarLicenciaMedicaInput): Promise<LicenciaMedica> {
    return this.licencias.guardar({ ...input, estado: 'pendiente_revision' });
  }

  /**
   * Crea un movimiento autorizado por cada mes que toca el reposo. La base solo acepta meses con
   * parámetros cargados: los demás quedan pendientes, y la licencia por revisar hasta completarlos.
   */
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
    const cargados = await Promise.all(
      plan.map((tramo) => this.parametros.obtenerPeriodoRemuneracion(tramo.periodo)),
    );
    const listos = plan.filter((_, indice) => cargados[indice] !== null);
    const pendientes = plan.filter((_, indice) => cargados[indice] === null);
    const vigentes = await this.licencias.listarNovedadesVigentes(idLicencia);
    const coincide = (novedad: NovedadDeLicencia, tramo: NovedadLicenciaPeriodoPlan) =>
      novedad.idPersona === idPersona &&
      novedad.periodo === tramo.periodo &&
      novedad.cantidad === tramo.cantidad &&
      novedad.fechaEvento === tramo.fechaEvento &&
      novedad.codigoMotivoAusencia === tramo.codigoMotivoAusencia;

    // De un intento anterior con otras fechas u otra persona. Se anulan aunque no haya ningún mes
    // disponible: si no, ese sueldo seguiría con días descontados que ya no corresponden.
    await this.anular(vigentes.filter((n) => !plan.some((tramo) => coincide(n, tramo))));
    if (listos.length === 0 && pendientes.length > 0) {
      throw new Error(mensajeMesesSinParametros(listos, pendientes));
    }

    await this.licencias.confirmar(idLicencia);
    // Un mes ya cerrado no impide descontar los demás: se avisa al final y se reintenta.
    const cerrados: NovedadLicenciaPeriodoPlan[] = [];
    const registrar = async (tramo: NovedadLicenciaPeriodoPlan): Promise<void> => {
      const existente = vigentes.find((n) => coincide(n, tramo));
      if (existente) {
        if (existente.estado !== 'aprobada') {
          await this.novedades.autorizarNovedad(existente.idNovedad, usuario);
        }
        return;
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
    };
    for (const tramo of listos) {
      try {
        await registrar(tramo);
      } catch (error: unknown) {
        if (!(error instanceof NominaCerradaError)) throw error;
        cerrados.push(tramo);
      }
    }
    if (cerrados.length > 0) throw new Error(mensajeMesesCerrados(cerrados));
    if (pendientes.length > 0) throw new Error(mensajeMesesSinParametros(listos, pendientes));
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
