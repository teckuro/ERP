import { inject, Injectable } from '@angular/core';

import type {
  MotorCalculoPeriodoResultado,
  NominaCalculoPeriodoSnapshot,
  NominaCalculoTrabajadorSnapshot,
} from '../models/proceso-mensual.model';
import type {
  FiltroCalculoPorTrabajador,
  FilaCalculoTrabajadorListado,
  PaginacionGrilla,
  ResumenCalculoNomina,
  NominaPeriodo,
} from '../models/nomina-periodo.models';
import {
  mapSnapshotCompletoToMotorCalculoPeriodo,
  mapTrabajadorSnapshotToLiquidacion,
} from '../rules/proceso-mensual-snapshot.rules';
import { NominaCalculoSnapshotRepository } from '../data-access/nomina-calculo-snapshot.repository';
import { NominaConsolidacionRepository } from '../data-access/nomina-consolidacion.repository';
import { NominaPeriodoService } from './nomina-periodo.service';
import { NominaPlantillaCicloService } from './nomina-plantilla-ciclo.service';
import {
  ProcesoMensualService,
  type InsumosFichaCalculo,
  type OpcionesCalculoMotor,
} from './proceso-mensual.service';
import { CALCULO_SERVIDOR_SOMBRA } from './calculo-servidor-sombra.service';
import { calcularTotalesRectificacionVista } from '../rules/proceso-mensual-motor-rectificacion.rules';
import { validarAlcanceMotorPiloto } from '../rules/nomina-motor-01-acotado.rules';
import { esSnapshotCalculoNomina } from '../rules/nomina-calculo-version-diff.rules';

export interface CalculoNominaSinGuardar {
  nomina: NominaPeriodo;
  resultado: MotorCalculoPeriodoResultado;
}

export interface ResultadoCalculoNominaPeriodo {
  resultado: MotorCalculoPeriodoResultado;
  idCalculoPeriodo?: number;
  /** Empresa de la nómina (null si no se pudo leer). */
  idEmpresa?: number | null;
}

@Injectable({ providedIn: 'root' })
export class NominaPeriodoCalculoAdapterService {
  private readonly nominas = inject(NominaPeriodoService);
  private readonly motor = inject(ProcesoMensualService);
  private readonly plantillas = inject(NominaPlantillaCicloService);
  private readonly snapshotRepo = inject(NominaCalculoSnapshotRepository);
  private readonly consolidacion = inject(NominaConsolidacionRepository);
  private readonly sombraServidor = inject(CALCULO_SERVIDOR_SOMBRA, { optional: true });

  /**
   * Calcula la nómina sin guardar nada del resultado. Lo usa `calcular` y también
   * la Edge Function `calcular-nomina`, que corre este mismo servicio en el servidor.
   */
  async calcularResultado(
    nominaPeriodoId: string,
    opciones: { insumosFicha?: InsumosFichaCalculo } = {},
  ): Promise<CalculoNominaSinGuardar> {
    const nomina = await this.nominas.obtenerNomina(nominaPeriodoId);
    if (!nomina) throw new Error('Nómina no encontrada.');
    if (nomina.trabajadorIds.length === 0) {
      throw new Error('La nómina no tiene trabajadores para calcular.');
    }

    const trabajadorIds = nomina.trabajadorIds.map(Number).filter(Number.isFinite);
    const alcance = validarAlcanceMotorPiloto(trabajadorIds);
    if (!alcance.ok) throw new Error(alcance.mensaje);

    const opcionesMotor: OpcionesCalculoMotor = {
      nominaPeriodoId,
      movimientosNomina: await this.nominas.listarMovimientos(nominaPeriodoId),
      ...(opciones.insumosFicha ? { insumosFicha: opciones.insumosFicha } : {}),
    };

    if (nomina.naturaleza === 'liquidacion_legal' || nomina.naturaleza === 'rectificacion') {
      // Si no se pueden leer, el cálculo se detiene: sin ellos el sueldo se pagaría completo.
      const anticipos = await this.consolidacion.listarAnticipos(nominaPeriodoId);
      if (anticipos.size > 0) opcionesMotor.anticiposNomina = anticipos;
    }

    let resultado: MotorCalculoPeriodoResultado;
    if (nomina.naturaleza === 'anticipo') {
      const regla = await this.resolverReglaAnticipo(nomina.plantillaCicloId);
      resultado = await this.motor.generarCalculoAnticipoPeriodo(
        nomina.periodo,
        trabajadorIds,
        regla,
        opcionesMotor,
      );
    } else if (nomina.naturaleza === 'rectificacion') {
      resultado = await this.calcularRectificacion(nomina, trabajadorIds, opcionesMotor);
    } else {
      resultado = await this.motor.generarCalculoPeriodo(nomina.periodo, trabajadorIds, opcionesMotor);
    }
    return { nomina, resultado };
  }

  async calcular(nominaPeriodoId: string): Promise<ResultadoCalculoNominaPeriodo> {
    // CALC-SRV-03: en el navegador, si la configuración lo pide, calcula y guarda el
    // servidor. En el servidor este token no existe y el cálculo corre aquí mismo.
    if (this.sombraServidor?.calculaEnServidor()) {
      return this.calcularEnServidor(nominaPeriodoId);
    }

    const { nomina, resultado } = await this.calcularResultado(nominaPeriodoId);
    const idEmpresa = Number(nomina.empresaId);
    const idEmpresaNumerico = Number.isFinite(idEmpresa) ? idEmpresa : null;

    const guardado = await this.motor.guardarSnapshotPreliminar(nomina.periodo, {
      idEmpresa: idEmpresaNumerico,
      nominaPeriodoId,
    });
    if (!guardado.ok || !guardado.snapshot) {
      const detalle = guardado.issues.map((issue) => issue.mensaje).join(' ');
      throw new Error(detalle || 'No fue posible guardar el cálculo preliminar.');
    }

    await this.nominas.registrarCalculo(nominaPeriodoId, {
      idCalculoPeriodo: guardado.snapshot.idCalculoPeriodo ?? undefined,
      totalTrabajadores: resultado.resumen.totalTrabajadoresCalculados,
      totalHaberes: resultado.resumen.totalHaberes,
      totalDescuentos: resultado.resumen.totalDescuentos,
      totalLiquido: resultado.resumen.totalLiquidoPreliminar,
    });

    if (nomina.naturaleza === 'anticipo' || nomina.naturaleza === 'pago_extraordinario') {
      try {
        await this.consolidacion.registrarConsolidacionCalculo(nominaPeriodoId);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.includes('No existe nómina mensual')) {
          throw error;
        }
      }
    }

    // CALC-SRV-01: solo en el navegador y si la configuración lo pide. No bloquea ni falla.
    this.sombraServidor?.comparar(nominaPeriodoId);

    return {
      resultado,
      idCalculoPeriodo: guardado.snapshot.idCalculoPeriodo ?? undefined,
      idEmpresa: idEmpresaNumerico,
    };
  }

  /** El servidor calcula y guarda; aquí solo se lee lo que guardó. */
  private async calcularEnServidor(nominaPeriodoId: string): Promise<ResultadoCalculoNominaPeriodo> {
    const { idCalculoPeriodo, idEmpresa } = await this.sombraServidor!.calcular(nominaPeriodoId);
    const resultado = await this.obtenerResultadoPersistido(nominaPeriodoId);
    if (!resultado) {
      throw new Error('El servidor calculó la nómina, pero no fue posible leer el resultado guardado.');
    }
    return { resultado, idCalculoPeriodo: idCalculoPeriodo ?? undefined, idEmpresa };
  }

  private async resolverReglaAnticipo(plantillaCicloId?: string) {
    if (!plantillaCicloId) {
      throw new Error('La nómina de anticipo no tiene plantilla asociada.');
    }
    const plantilla = await this.plantillas.obtenerPorId(plantillaCicloId);
    if (!plantilla?.reglaAnticipo) {
      throw new Error('La plantilla no define regla de anticipo.');
    }
    return plantilla.reglaAnticipo;
  }

  private async calcularRectificacion(
    nomina: NominaPeriodo,
    trabajadorIds: number[],
    opcionesMotor: OpcionesCalculoMotor,
  ): Promise<MotorCalculoPeriodoResultado> {
    if (!nomina.nominaOrigenId) {
      throw new Error('La rectificación no tiene nómina origen vinculada.');
    }
    const origen = await this.nominas.obtenerNomina(nomina.nominaOrigenId);
    if (!origen) {
      throw new Error('No se encontró la nómina original cerrada.');
    }
    if (origen.estado !== 'cerrada') {
      throw new Error('La nómina original debe permanecer cerrada para calcular la rectificación.');
    }
    const resumenOrigen = await this.nominas.obtenerResumenCalculo(origen.id);
    if (!resumenOrigen?.idCalculoPeriodo) {
      throw new Error('La nómina original no tiene cálculo vigente para comparar.');
    }
    const snapshotOrigen = await this.motor.obtenerSnapshotCompletoPorId(resumenOrigen.idCalculoPeriodo);
    if (!snapshotOrigen) {
      throw new Error('No fue posible cargar el cálculo original.');
    }
    return this.motor.generarCalculoRectificacionPeriodo({
      periodo: nomina.periodo,
      trabajadorIds,
      snapshotOrigen,
      nominaOrigenId: origen.id,
      versionCalculoOrigen: origen.evidenciaCalculo?.versionCalculo ?? 0,
      opciones: opcionesMotor,
    });
  }

  async obtenerTotalesRectificacion(nominaPeriodoId: string) {
    const nomina = await this.nominas.obtenerNomina(nominaPeriodoId);
    if (!nomina?.nominaOrigenId || nomina.naturaleza !== 'rectificacion') return null;

    const origen = await this.nominas.obtenerNomina(nomina.nominaOrigenId);
    if (!origen) return null;

    const resumenOrigen = await this.nominas.obtenerResumenCalculo(origen.id);
    const resumenDiff = await this.nominas.obtenerResumenCalculo(nominaPeriodoId);

    const original = {
      haberes: resumenOrigen?.totalHaberes ?? origen.totalHaberes ?? 0,
      descuentos: resumenOrigen?.totalDescuentos ?? origen.totalDescuentos ?? 0,
      liquido: resumenOrigen?.totalLiquido ?? origen.totalLiquido ?? 0,
    };
    const diferencia = {
      haberes: resumenDiff?.totalHaberes ?? nomina.totalHaberes ?? 0,
      descuentos: resumenDiff?.totalDescuentos ?? nomina.totalDescuentos ?? 0,
      liquido: resumenDiff?.totalLiquido ?? nomina.totalLiquido ?? 0,
    };

    return calcularTotalesRectificacionVista({ totalesOrigen: original, totalesDiferencia: diferencia });
  }

  /**
   * Rehidrata el resultado del motor desde el snapshot persistido en BD cuando
   * la nómina ya tiene un cálculo vigente. No recalcula ni escribe.
   *
   * @deprecated Preferir paginación server-side (`listarFilasCalculoPaginado`) en UI.
   */
  async obtenerResultadoPersistido(
    nominaPeriodoId: string,
  ): Promise<MotorCalculoPeriodoResultado | null> {
    const resumen = await this.nominas.obtenerResumenCalculo(nominaPeriodoId);
    if (!resumen?.idCalculoPeriodo) return null;
    const completo = await this.motor.obtenerSnapshotCompletoPorId(resumen.idCalculoPeriodo);
    if (!completo) return null;
    return mapSnapshotCompletoToMotorCalculoPeriodo(completo);
  }

  /** BKL-09: stats globales del paso Cálculo sin cargar filas. */
  obtenerResumenCalculo(nominaPeriodoId: string): Promise<ResumenCalculoNomina | null> {
    return this.nominas.obtenerResumenCalculo(nominaPeriodoId);
  }

  /** BKL-09: página de filas resumidas desde snapshot persistido. */
  listarFilasCalculoPaginado(
    nominaPeriodoId: string,
    filtro: FiltroCalculoPorTrabajador,
    paginacion: PaginacionGrilla,
  ): Promise<{ filas: FilaCalculoTrabajadorListado[]; total: number }> {
    return this.nominas.listarCalculoTrabajadoresPaginado(nominaPeriodoId, filtro, paginacion);
  }

  /** Todas las filas del cálculo. La base entrega hasta 200 por consulta. */
  async listarFilasCalculo(nominaPeriodoId: string): Promise<FilaCalculoTrabajadorListado[]> {
    const pageSize = 200;
    const filas: FilaCalculoTrabajadorListado[] = [];
    for (let page = 1; ; page += 1) {
      const pagina = await this.listarFilasCalculoPaginado(
        nominaPeriodoId,
        {},
        { page, pageSize, total: 0 },
      );
      filas.push(...pagina.filas);
      if (pagina.filas.length === 0 || filas.length >= pagina.total) return filas;
    }
  }

  /** Cálculos guardados de la nómina, del más reciente al más antiguo. */
  async listarVersionesCalculo(nominaPeriodoId: string): Promise<NominaCalculoPeriodoSnapshot[]> {
    const guardados = await this.snapshotRepo.listarSnapshotsNomina(nominaPeriodoId);
    return guardados.filter((s) => esSnapshotCalculoNomina(s.versionMotor));
  }

  /** BKL-09: detalle expandible/preview de un trabajador (conceptos + issues). */
  async obtenerDetalleTrabajadorCalculo(
    idCalculoTrabajador: number,
    periodo: string,
  ): Promise<{ trabajador: NominaCalculoTrabajadorSnapshot; liquidacion: ReturnType<typeof mapTrabajadorSnapshotToLiquidacion> } | null> {
    const trabajador = await this.snapshotRepo.obtenerTrabajadorCalculoDetalle(idCalculoTrabajador);
    if (!trabajador) return null;
    return {
      trabajador,
      liquidacion: mapTrabajadorSnapshotToLiquidacion(trabajador, periodo),
    };
  }

  /** AFP y salud vigentes de cada trabajador para rotular la grilla del cálculo. */
  async listarPrevisionTrabajadores(
    idsPersona: readonly number[],
  ): Promise<Map<number, { afp: string | null; salud: string | null }>> {
    const porConsulta = 200;
    const consultas = [];
    for (let i = 0; i < idsPersona.length; i += porConsulta) {
      consultas.push(this.snapshotRepo.listarPrevisionPersonas(idsPersona.slice(i, i + porConsulta)));
    }
    return new Map((await Promise.all(consultas)).flatMap((previsiones) => [...previsiones]));
  }
}
