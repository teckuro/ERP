import { Injectable, inject } from '@angular/core';

import {
  EmpleadoReferenciaInvalidaError,
  EmpleadoRutDuplicadoError,
  EmpleadosRepository,
} from '../data-access/empleados.repository';
import { EmpleadoFormCatalogos } from '../models/empleado-catalogos.model';
import {
  EmpleadoEstado,
  EmpleadoFichaDetalle,
  EmpleadoListado,
  NominaDePersona,
} from '../models/empleado-listado.model';
import { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import type { PerfilLaboralPersona } from '../models/empleado-perfil-laboral-rpc.model';
import { mapFichaGuardadaToPayload } from '../mappers/empleado-ficha-payload.mapper';
import { snapshotValidacionDesdePayload } from '../rules/empleado-diagnostico.rules';
import { evaluarCompletitudYAptitudEmpleado } from '../utils/empleado-completitud.rules';
import { EmpleadosCatalogosService } from './empleados-catalogos.service';
import { EmpleadosWriteService } from './empleados-write.service';

export { EmpleadoReferenciaInvalidaError, EmpleadoRutDuplicadoError };

@Injectable({
  providedIn: 'root',
})
export class EmpleadosService {
  private readonly catalogosService = inject(EmpleadosCatalogosService);
  private readonly writeService = inject(EmpleadosWriteService);
  private readonly empleadosRepository = inject(EmpleadosRepository);

  obtenerCatalogosFormulario(): Promise<EmpleadoFormCatalogos> {
    return this.catalogosService.obtenerFormulario();
  }

  listar(): Promise<EmpleadoListado[]> {
    return this.empleadosRepository.listar();
  }

  /**
   * Listado con la completitud de cada ficha, calculada con la misma regla y los mismos datos que
   * la pantalla de la ficha (REQ-020).
   */
  async listarConCompletitud(periodoYm: string): Promise<EmpleadoListado[]> {
    const empleados = await this.empleadosRepository.listar();
    const [fichas, catalogos] = await Promise.all([
      this.empleadosRepository.obtenerFichasDetalle(empleados),
      this.empleadosRepository.obtenerCatalogosCompletitud(),
    ]);

    const evaluadas = await Promise.all(
      fichas.map(async (ficha) => {
        const payload = mapFichaGuardadaToPayload(ficha, catalogos);
        const esMenor = snapshotValidacionDesdePayload(payload).perfilLaboralMenorEdad === true;
        const evaluacion = evaluarCompletitudYAptitudEmpleado({
          payload,
          pasoAltaAvanzada: ficha.pasoAltaAvanzada,
          // El perfil del período solo cambia el resultado de quienes ingresaron siendo menores.
          perfilLaboralRpc: esMenor ? await this.perfilLaboralOpcional(ficha.id, periodoYm) : null,
        });
        return [ficha.id, evaluacion.completitud] as const;
      }),
    );
    const completitudPorId = new Map(evaluadas);

    return empleados.map((empleado) => ({
      ...empleado,
      completitud: completitudPorId.get(empleado.id),
    }));
  }

  obtenerPorId(id: number): Promise<EmpleadoFichaDetalle | null> {
    return this.empleadosRepository.obtenerPorId(id);
  }

  /** Congela los insumos de ficha de la dotación de la nómina y devuelve las fichas. */
  congelarFichasNomina(nominaPeriodoId: string): Promise<EmpleadoFichaDetalle[]> {
    return this.empleadosRepository.congelarFichasNomina(nominaPeriodoId);
  }

  obtenerPerfilLaboralPersona(
    idPersona: number,
    periodoYm: string,
  ): Promise<PerfilLaboralPersona | null> {
    return this.empleadosRepository.obtenerPerfilLaboralPersona(idPersona, periodoYm);
  }

  /** Igual que en la ficha: si el perfil no se puede leer, se evalúa sin él. */
  private async perfilLaboralOpcional(
    idPersona: number,
    periodoYm: string,
  ): Promise<PerfilLaboralPersona | null> {
    try {
      return await this.obtenerPerfilLaboralPersona(idPersona, periodoYm);
    } catch {
      return null;
    }
  }

  guardarSeccionFicha(
    personaId: number,
    seccion: 'general' | 'laboral' | 'remuneracion' | 'prevision' | 'pago',
    payload: CrearEmpleadoPayload,
  ): Promise<EmpleadoFichaDetalle | null> {
    return this.empleadosRepository.guardarSeccionFicha(personaId, seccion, payload);
  }

  validarFichaParaRemuneraciones(
    personaId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<EmpleadoFichaDetalle | null> {
    return this.empleadosRepository.validarFichaParaRemuneraciones(personaId, payload);
  }

  actualizarEstadoPersonas(ids: number[], estado: EmpleadoEstado): Promise<number[]> {
    return this.empleadosRepository.actualizarEstadoPersonas(ids, estado);
  }

  listarNominasDePersonas(ids: readonly number[]): Promise<Map<number, NominaDePersona[]>> {
    return this.empleadosRepository.listarNominasDePersonas(ids);
  }

  crear(payload: CrearEmpleadoPayload): Promise<EmpleadoListado> {
    return this.writeService.crear(payload);
  }

  crearBasico(payload: CrearEmpleadoPayload): Promise<EmpleadoListado> {
    return this.writeService.crearBasico(payload);
  }

  guardarBorradorAvanzado(
    personaIdExistente: number | null,
    payload: CrearEmpleadoPayload,
    pasoWizard: number,
  ): Promise<EmpleadoListado> {
    return this.writeService.guardarBorradorAvanzado(personaIdExistente, payload, pasoWizard);
  }

  finalizarAltaAvanzadaExistente(personaId: number, payload: CrearEmpleadoPayload): Promise<void> {
    return this.writeService.finalizarAltaAvanzadaExistente(personaId, payload);
  }
}
