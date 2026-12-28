import { Injectable, inject } from '@angular/core';

import {
  EmpleadoReferenciaInvalidaError,
  EmpleadoRutDuplicadoError,
  EmpleadosRepository,
} from '../data-access/empleados.repository';
import { EmpleadosListadoRepository } from '../data-access/empleados-listado.repository';
import { EmpleadoFormCatalogos } from '../models/empleado-catalogos.model';
import {
  EmpleadoFichaDetalle,
  EmpleadoListado,
  EstadoFueraDeNomina,
  NominaDePersona,
} from '../models/empleado-listado.model';
import type { ConsultaEmpleados, PaginaEmpleados } from '../models/empleado-listado-pagina.model';
import { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import type { PerfilLaboralPersona } from '../models/empleado-perfil-laboral-rpc.model';
import {
  mapFichaGuardadaToPayload,
  type CatalogosFichaPayload,
} from '../mappers/empleado-ficha-payload.mapper';
import { snapshotValidacionDesdePayload } from '../rules/empleado-diagnostico.rules';
import type { PendienteFicha } from '../rules/empleado-pendientes-ficha.rules';
import { aptitudRegistradaDesactualizada } from '../rules/empleado-completitud-ficha.rules';
import {
  evaluarCompletitudYAptitudEmpleado,
  type EvaluacionCompletitudEmpleado,
} from '../utils/empleado-completitud.rules';
import { EmpleadosCatalogosService } from './empleados-catalogos.service';
import { EmpleadosWriteService } from './empleados-write.service';

export { EmpleadoReferenciaInvalidaError, EmpleadoRutDuplicadoError };

/** Resultado de revisar la aptitud registrada con la regla única (E1). */
export interface RevisionAptitudRegistrada {
  /** Registradas como aptas que ya no cumplen la regla. */
  desactualizadas: number[];
  /** De esas, las que quedaron corregidas en la base. */
  corregidas: number[];
}

/** Fichas y catálogos ya leídos, para evaluarlos sin consultar otra vez. */
interface LecturaFichas {
  fichas: EmpleadoFichaDetalle[];
  catalogos: CatalogosFichaPayload;
}

const TODAS_LAS_PERSONAS: ConsultaEmpleados = {
  vista: 'todos',
  filtros: {},
  orden: { columnId: 'nombre', direction: 'asc' },
  pagina: 1,
  porPagina: null,
};

/** Resultado de activar desde la grilla. */
export interface ResultadoActivacion {
  /** Quedaron activas y aptas para la nómina. */
  aptas: number[];
  /** Quedaron activas, pero no participan en la nómina (honorarios). */
  sinNomina: number[];
  /** No se activaron porque la ficha no cumple la regla única. */
  fichasIncompletas: number[];
}

@Injectable({
  providedIn: 'root',
})
export class EmpleadosService {
  private readonly catalogosService = inject(EmpleadosCatalogosService);
  private readonly writeService = inject(EmpleadosWriteService);
  private readonly empleadosRepository = inject(EmpleadosRepository);
  private readonly listadoRepository = inject(EmpleadosListadoRepository);
  /** Ya se intentaron corregir: un perfil sin permiso no lo repite en cada página. */
  private desactualizadasRevisadas: ReadonlySet<number> = new Set();
  private sincronizacion: {
    periodoYm: string;
    promesa: Promise<RevisionAptitudRegistrada>;
  } | null = null;

  obtenerCatalogosFormulario(): Promise<EmpleadoFormCatalogos> {
    return this.catalogosService.obtenerFormulario();
  }

  listar(): Promise<EmpleadoListado[]> {
    return this.empleadosRepository.listar();
  }

  /**
   * Una página del listado, buscada, filtrada y ordenada en la base (EMP-03), con lo que le falta
   * a cada ficha. De paso corrige el registro de aptitud que quedó desactualizado.
   */
  async listarPagina(consulta: ConsultaEmpleados, periodoYm: string): Promise<PaginaEmpleados> {
    const pagina = await this.listadoRepository.listar(consulta, periodoYm);
    // No bloquea el listado: la aptitud que muestra sale de la regla, no del registro.
    this.corregirDesactualizadas(pagina.desactualizadas, periodoYm).catch(() => undefined);
    return pagina;
  }

  /** Todas las personas con lo que le falta a cada ficha (REQ-020), de la más nueva a la más antigua. */
  async listarConCompletitud(periodoYm: string): Promise<EmpleadoListado[]> {
    const { filas } = await this.listarPagina(TODAS_LAS_PERSONAS, periodoYm);
    return [...filas].sort((a, b) => b.id - a.id);
  }

  /** La base avisa cuáles; antes de escribir se confirman con la regla de la aplicación. */
  private async corregirDesactualizadas(ids: readonly number[], periodoYm: string): Promise<void> {
    const nuevas = new Set(ids.filter((id) => !this.desactualizadasRevisadas.has(id)));
    this.desactualizadasRevisadas = new Set(ids);
    if (nuevas.size === 0) {
      return;
    }
    const { filas } = await this.listadoRepository.listar(TODAS_LAS_PERSONAS, periodoYm);
    const dudosas = filas.filter(({ id }) => nuevas.has(id));
    const evaluaciones = await this.evaluarFichas(dudosas, periodoYm, true);
    await this.corregirAptitudDesactualizada(dudosas, evaluaciones);
  }

  /**
   * E1: la nómina (y sus RPC) leen `persona.apto_para_remuneraciones`. Antes de usarlo, se evalúan
   * con la regla única las fichas registradas como aptas y se intenta bajar las que ya no la
   * cumplen. Devuelve cuáles estaban desactualizadas y cuáles se corrigieron en la base: si el
   * perfil no puede escribir fichas, RLS omite la actualización sin error.
   * Las llamadas simultáneas del mismo período comparten la revisión en curso; terminada, la
   * siguiente vuelve a revisar (no se arrastra entre sesiones ni empresas).
   */
  sincronizarAptitudRegistrada(periodoYm: string): Promise<RevisionAptitudRegistrada> {
    const enCurso = this.sincronizacion;
    if (enCurso && enCurso.periodoYm === periodoYm) {
      return enCurso.promesa;
    }

    const promesa = this.revisarAptitudRegistrada(periodoYm);
    this.sincronizacion = { periodoYm, promesa };
    const liberar = () => {
      if (this.sincronizacion?.promesa === promesa) {
        this.sincronizacion = null;
      }
    };
    promesa.then(liberar, liberar);
    return promesa;
  }

  /**
   * Revisión previa a crear la nómina: sus RPC filtran por el registro, así que cada ficha
   * desactualizada tiene que haber quedado corregida en la base.
   */
  async exigirAptitudRegistradaVigente(periodoYm: string): Promise<void> {
    const { desactualizadas, corregidas } = await this.sincronizarAptitudRegistrada(periodoYm);
    const corregidasSet = new Set(corregidas);
    const pendientes = desactualizadas.filter((id) => !corregidasSet.has(id));
    if (pendientes.length > 0) {
      throw new Error(
        `${pendientes.length} ficha(s) figuran como aptas pero ya no cumplen los datos obligatorios, ` +
          'y su perfil no puede actualizarlas. Pida a un perfil con permiso sobre Empleados que abra el ' +
          'listado de empleados, o complete esas fichas, antes de crear la nómina.',
      );
    }
  }

  /**
   * Listado para la nómina: la aptitud es la de la regla única. Lo que la base no se pudo
   * corregir se corrige en el listado devuelto. Si la revisión falla, la nómina no sigue.
   */
  async listarParaNomina(periodoYm: string): Promise<EmpleadoListado[]> {
    const { desactualizadas } = await this.sincronizarAptitudRegistrada(periodoYm);
    const noAptas = new Set(desactualizadas);
    const empleados = await this.empleadosRepository.listar();
    return empleados.map((empleado) =>
      noAptas.has(empleado.id)
        ? { ...empleado, estadoFicha: 'INCOMPLETO', aptoParaRemuneraciones: false }
        : empleado,
    );
  }

  private async revisarAptitudRegistrada(periodoYm: string): Promise<RevisionAptitudRegistrada> {
    const registradas = (await this.empleadosRepository.listar()).filter(
      (empleado) =>
        empleado.estado === 'activo' &&
        empleado.estadoFicha === 'VALIDO' &&
        empleado.aptoParaRemuneraciones,
    );
    if (registradas.length === 0) {
      return { desactualizadas: [], corregidas: [] };
    }

    const evaluaciones = await this.evaluarFichas(registradas, periodoYm);
    return this.corregirAptitudDesactualizada(registradas, evaluaciones);
  }

  private async corregirAptitudDesactualizada(
    empleados: readonly EmpleadoListado[],
    evaluaciones: ReadonlyMap<number, EvaluacionCompletitudEmpleado>,
  ): Promise<RevisionAptitudRegistrada> {
    const desactualizadas = empleados
      .filter((empleado) => {
        const evaluacion = evaluaciones.get(empleado.id);
        return (
          evaluacion !== undefined &&
          aptitudRegistradaDesactualizada(empleado, evaluacion.aptoParaRemuneraciones)
        );
      })
      .map((empleado) => empleado.id);

    if (desactualizadas.length === 0) {
      return { desactualizadas, corregidas: [] };
    }

    let corregidas: number[] = [];
    try {
      corregidas = await this.empleadosRepository.marcarFichasNoAptas(desactualizadas);
    } catch {
      // Sin permiso de escritura: quien la use decide (la creación de la nómina lo exige).
    }
    return { desactualizadas, corregidas };
  }

  private async leerFichas(empleados: readonly EmpleadoListado[]): Promise<LecturaFichas> {
    const [fichas, catalogos] = await Promise.all([
      this.empleadosRepository.obtenerFichasDetalle(empleados),
      this.empleadosRepository.obtenerCatalogosCompletitud(),
    ]);
    return { fichas, catalogos };
  }

  private async evaluarFichas(
    empleados: readonly EmpleadoListado[],
    periodoYm: string,
    omitirIlegibles = false,
  ): Promise<Map<number, EvaluacionCompletitudEmpleado>> {
    return this.evaluarLectura(await this.leerFichas(empleados), periodoYm, omitirIlegibles);
  }

  /**
   * El perfil del período decide el resultado de quienes ingresaron siendo menores. Si no se puede
   * leer, evaluar sin él daría por no apta a una persona que hoy es adulta: falla, o con
   * `omitirIlegibles` deja a esa persona sin evaluar y su registro queda como está.
   */
  private async evaluarLectura(
    { fichas, catalogos }: LecturaFichas,
    periodoYm: string,
    omitirIlegibles = false,
  ): Promise<Map<number, EvaluacionCompletitudEmpleado>> {
    const evaluadas = await Promise.all(
      fichas.map(async (ficha) => {
        const payload = mapFichaGuardadaToPayload(ficha, catalogos);
        const esMenor = snapshotValidacionDesdePayload(payload).perfilLaboralMenorEdad === true;
        let perfilLaboralRpc: PerfilLaboralPersona | null = null;
        if (esMenor) {
          try {
            perfilLaboralRpc = await this.obtenerPerfilLaboralPersona(ficha.id, periodoYm);
          } catch (error: unknown) {
            if (omitirIlegibles) return null;
            throw error;
          }
        }
        const evaluacion = evaluarCompletitudYAptitudEmpleado({
          payload,
          pasoAltaAvanzada: ficha.pasoAltaAvanzada,
          perfilLaboralRpc,
        });
        return [ficha.id, evaluacion] as const;
      }),
    );
    return new Map(evaluadas.filter((evaluada) => evaluada !== null));
  }

  /** Datos obligatorios que faltan en cada ficha, con la regla única. No escribe. */
  async pendientesDeFichas(
    idsPersona: readonly number[],
    periodoYm: string,
  ): Promise<Map<number, PendienteFicha[]>> {
    if (idsPersona.length === 0) return new Map();
    const ids = new Set(idsPersona);
    const empleados = (await this.empleadosRepository.listar()).filter(({ id }) => ids.has(id));
    const evaluaciones = await this.evaluarFichas(empleados, periodoYm, true);
    return new Map(
      [...evaluaciones].map(([id, evaluacion]) => [
        id,
        evaluacion.pendientes.filter((pendiente) => pendiente.obligatorio),
      ]),
    );
  }

  obtenerPorId(id: number): Promise<EmpleadoFichaDetalle | null> {
    return this.empleadosRepository.obtenerPorId(id);
  }

  /** Congela los insumos de ficha de la dotación de la nómina y devuelve las fichas. */
  congelarFichasNomina(nominaPeriodoId: string): Promise<EmpleadoFichaDetalle[]> {
    return this.empleadosRepository.congelarFichasNomina(nominaPeriodoId);
  }

  leerFichasCongeladasNomina(nominaPeriodoId: string): Promise<EmpleadoFichaDetalle[]> {
    return this.empleadosRepository.leerFichasCongeladasNomina(nominaPeriodoId);
  }

  obtenerPerfilLaboralPersona(
    idPersona: number,
    periodoYm: string,
  ): Promise<PerfilLaboralPersona | null> {
    return this.empleadosRepository.obtenerPerfilLaboralPersona(idPersona, periodoYm);
  }

  guardarSeccionFicha(
    personaId: number,
    seccion: 'general' | 'laboral' | 'remuneracion' | 'prevision' | 'pago',
    payload: CrearEmpleadoPayload,
    periodoYm: string | null = null,
  ): Promise<EmpleadoFichaDetalle | null> {
    return this.empleadosRepository.guardarSeccionFicha(personaId, seccion, payload, periodoYm);
  }

  validarFichaParaRemuneraciones(
    personaId: number,
    payload: CrearEmpleadoPayload,
    periodoYm: string | null = null,
  ): Promise<EmpleadoFichaDetalle | null> {
    return this.empleadosRepository.validarFichaParaRemuneraciones(personaId, payload, periodoYm);
  }

  actualizarEstadoPersonas(ids: number[], estado: EstadoFueraDeNomina): Promise<number[]> {
    return this.empleadosRepository.actualizarEstadoPersonas(ids, estado);
  }

  /** Monedas del catálogo: el cálculo las usa para saber en qué está pactado el plan de isapre. */
  async listarMonedas(): Promise<CatalogosFichaPayload['monedas']> {
    return (await this.empleadosRepository.obtenerCatalogosCompletitud()).monedas;
  }

  /**
   * Personas a las que les falta la fecha de término o la causal (Tabla N°1 DT) en el contrato:
   * sin ellas no se pueden desvincular, porque el LRE y el finiquito las exigen.
   */
  async sinDatosDeTermino(empleados: readonly EmpleadoListado[]): Promise<number[]> {
    if (empleados.length === 0) {
      return [];
    }
    const fichas = new Map(
      (await this.empleadosRepository.obtenerFichasDetalle(empleados)).map((ficha) => [ficha.id, ficha]),
    );
    return empleados
      .filter(({ id }) => {
        const contrato = fichas.get(id)?.valoresGuardados.contrato;
        return !contrato?.['fechaTermino'] || contrato['causalTerminoLre'] == null;
      })
      .map(({ id }) => id);
  }

  /**
   * Activa desde la grilla con la misma regla que «Validar ficha»: cada ficha se evalúa en el
   * momento (no con el listado en pantalla). Las completas quedan aptas para la nómina; las
   * incompletas no se activan.
   */
  async activarPersonas(
    empleados: readonly EmpleadoListado[],
    periodoYm: string,
  ): Promise<ResultadoActivacion> {
    if (empleados.length === 0) {
      return { aptas: [], sinNomina: [], fichasIncompletas: [] };
    }

    const evaluaciones = await this.evaluarFichas(empleados, periodoYm);
    const aptas: number[] = [];
    const sinNomina: number[] = [];
    const fichasIncompletas: number[] = [];
    for (const { id } of empleados) {
      const evaluacion = evaluaciones.get(id);
      if (evaluacion?.completitud.participaEnNomina === false) {
        sinNomina.push(id);
      } else if (evaluacion?.aptoParaRemuneraciones) {
        aptas.push(id);
      } else {
        fichasIncompletas.push(id);
      }
    }

    const activadas = await this.empleadosRepository.activarPersonas(aptas, sinNomina);
    return { ...activadas, fichasIncompletas };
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
