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
import { aptitudRegistradaDesactualizada } from '../rules/empleado-completitud-ficha.rules';
import {
  evaluarCompletitudYAptitudEmpleado,
  type EvaluacionCompletitudEmpleado,
} from '../utils/empleado-completitud.rules';
import { EmpleadosCatalogosService } from './empleados-catalogos.service';
import { EmpleadosWriteService } from './empleados-write.service';

export { EmpleadoReferenciaInvalidaError, EmpleadoRutDuplicadoError };

/** Ventana en que la nómina reutiliza la última revisión de aptitud del mismo período. */
const SINCRONIZACION_APTITUD_MS = 60_000;

@Injectable({
  providedIn: 'root',
})
export class EmpleadosService {
  private readonly catalogosService = inject(EmpleadosCatalogosService);
  private readonly writeService = inject(EmpleadosWriteService);
  private readonly empleadosRepository = inject(EmpleadosRepository);
  private sincronizacion: {
    periodoYm: string;
    hasta: number;
    promesa: Promise<number[]>;
  } | null = null;

  obtenerCatalogosFormulario(): Promise<EmpleadoFormCatalogos> {
    return this.catalogosService.obtenerFormulario();
  }

  listar(): Promise<EmpleadoListado[]> {
    return this.empleadosRepository.listar();
  }

  /**
   * Listado con la completitud de cada ficha, calculada con la misma regla y los mismos datos que
   * la pantalla de la ficha (REQ-020). De paso corrige el registro de aptitud que quedó desactualizado.
   */
  async listarConCompletitud(periodoYm: string): Promise<EmpleadoListado[]> {
    const empleados = await this.empleadosRepository.listar();
    const evaluaciones = await this.evaluarFichas(empleados, periodoYm);

    // No bloquea el listado: si no se puede escribir (perfil de consulta), la nómina lo reintenta.
    this.corregirAptitudDesactualizada(empleados, evaluaciones).catch(() => undefined);

    return empleados.map((empleado) => ({
      ...empleado,
      completitud: evaluaciones.get(empleado.id)?.completitud,
    }));
  }

  /**
   * E1: la nómina (y sus RPC) leen `persona.apto_para_remuneraciones`. Antes de usarlo, se evalúan
   * con la regla única las fichas registradas como aptas y se bajan las que ya no la cumplen.
   * Devuelve los ids corregidos. Dos llamadas seguidas del mismo período comparten la revisión.
   */
  sincronizarAptitudRegistrada(periodoYm: string): Promise<number[]> {
    const ahora = Date.now();
    const vigente = this.sincronizacion;
    if (vigente && vigente.periodoYm === periodoYm && vigente.hasta > ahora) {
      return vigente.promesa;
    }

    const promesa = this.revisarAptitudRegistrada(periodoYm);
    this.sincronizacion = { periodoYm, hasta: ahora + SINCRONIZACION_APTITUD_MS, promesa };
    promesa.catch(() => {
      if (this.sincronizacion?.promesa === promesa) {
        this.sincronizacion = null;
      }
    });
    return promesa;
  }

  /** Listado para la nómina: con la aptitud registrada ya revisada contra la regla única. */
  async listarParaNomina(periodoYm: string): Promise<EmpleadoListado[]> {
    try {
      await this.sincronizarAptitudRegistrada(periodoYm);
    } catch {
      // Sin escritura o sin catálogos se sigue con lo registrado; la creación de la nómina sí lo exige.
    }
    return this.empleadosRepository.listar();
  }

  private async revisarAptitudRegistrada(periodoYm: string): Promise<number[]> {
    const registradas = (await this.empleadosRepository.listar()).filter(
      (empleado) =>
        empleado.estado === 'activo' &&
        empleado.estadoFicha === 'VALIDO' &&
        empleado.aptoParaRemuneraciones,
    );
    if (registradas.length === 0) {
      return [];
    }

    const evaluaciones = await this.evaluarFichas(registradas, periodoYm);
    return this.corregirAptitudDesactualizada(registradas, evaluaciones);
  }

  private async corregirAptitudDesactualizada(
    empleados: readonly EmpleadoListado[],
    evaluaciones: ReadonlyMap<number, EvaluacionCompletitudEmpleado>,
  ): Promise<number[]> {
    const desactualizadas = empleados
      .filter((empleado) => {
        const evaluacion = evaluaciones.get(empleado.id);
        return (
          evaluacion !== undefined &&
          aptitudRegistradaDesactualizada(empleado, evaluacion.aptoParaRemuneraciones)
        );
      })
      .map((empleado) => empleado.id);

    return desactualizadas.length === 0
      ? []
      : this.empleadosRepository.marcarFichasNoAptas(desactualizadas);
  }

  private async evaluarFichas(
    empleados: readonly EmpleadoListado[],
    periodoYm: string,
  ): Promise<Map<number, EvaluacionCompletitudEmpleado>> {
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
        return [ficha.id, evaluacion] as const;
      }),
    );
    return new Map(evaluadas);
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
