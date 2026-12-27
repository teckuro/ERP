import { inject, Injectable } from '@angular/core';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { LiquidacionesOficialesRepository } from '../../liquidaciones-oficiales/data-access/liquidaciones-oficiales.repository';
import { periodoAnteriorErp } from '../../previred/rules/previred-movimiento-personal.rules';
import { NominaPeriodoRepository } from '../data-access/nomina-periodo.repository';
import type { NominaPeriodoResumen } from '../models/nomina-periodo.models';
import {
  normalizarEntradaNovedadMensual,
  puedeEntrarAPreNomina,
} from '../entradas/rules/entradas-mensuales-periodo.rules';
import { NovedadesMensualesRepository } from '../novedades/data-access/novedades-mensuales.repository';
import type { NovedadMensual } from '../novedades/models/novedad-mensual.model';
import { nominasConLiquidacionesDisponibles } from '../rules/nomina-liquidaciones-internas-ui.rules';

const MESES_MAXIMOS = 6;
const DIAS_MES = 30;

interface RentaMes {
  renta: number;
  /** Días trabajados; `null` si la liquidación no los guardó. */
  dias: number | null;
}

/**
 * Renta imponible del mes anterior a la licencia: la base de la RIMA del motor y del campo 92
 * de Previred. Si la licencia viene de antes, ese mes está rebajado: se retrocede al último
 * mes sin licencia (hasta 6). Sin liquidación en ese mes, la persona queda sin dato. Si trabajó
 * solo algunos días, la renta se lleva a mes completo (Suplemento LRE, A.1.1, regla 2).
 */
@Injectable({ providedIn: 'root' })
export class RentaImponibleMesAnteriorService {
  private readonly liquidaciones = inject(LiquidacionesOficialesRepository);
  private readonly nominas = inject(NominaPeriodoRepository);
  private readonly novedades = inject(NovedadesMensualesRepository);
  private readonly empresaActiva = inject(EmpresaActivaService);

  /** `idsPersona`: solo quienes tienen licencia en el período. Vacío no consulta nada. */
  async obtener(periodo: string, idsPersona: readonly number[]): Promise<Map<number, number>> {
    const rentas = new Map<number, number>();
    const pendientes = new Set(idsPersona);
    if (pendientes.size === 0) return rentas;
    const empresa = await this.empresaActiva.asegurarCargada();
    if (!empresa) return rentas;
    const nominas = nominasConLiquidacionesDisponibles(
      await this.nominas.listarResumenes(empresa.idEmpresa),
    );

    let mes = periodoAnteriorErp(periodo);
    for (let i = 0; mes && i < MESES_MAXIMOS && pendientes.size > 0; i += 1) {
      const conLicencia = personasConLicencia(await this.novedades.listarPorPeriodo(mes));
      const buscadas = new Set([...pendientes].filter((id) => !conLicencia.has(id)));
      if (buscadas.size > 0) {
        for (const [id, renta] of await this.rentasDelMes(mes, nominas)) {
          if (buscadas.has(id)) rentas.set(id, renta);
        }
        for (const id of buscadas) pendientes.delete(id);
      }
      mes = periodoAnteriorErp(mes);
    }
    return rentas;
  }

  /**
   * Suma las liquidaciones legales del mes. Una rectificación trae solo diferencias contra la
   * nómina original, así que por persona vale la más reciente de cada original. Sus días
   * trabajados, en cambio, son los del mes ya corregido y reemplazan a los de la original.
   */
  private async rentasDelMes(
    mes: string,
    nominas: readonly NominaPeriodoResumen[],
  ): Promise<Map<number, number>> {
    const delMes = nominas.filter((n) => n.periodo === mes);
    const originales = delMes.filter((n) => n.naturaleza === 'liquidacion_legal');
    const rentas = new Map<number, number>();
    const dias = new Map<number, number>();
    for (const nomina of originales) {
      for (const [id, fila] of await this.rentasDeNomina(mes, nomina)) {
        rentas.set(id, (rentas.get(id) ?? 0) + fila.renta);
        dias.set(id, Math.min(DIAS_MES, (dias.get(id) ?? 0) + (fila.dias ?? DIAS_MES)));
      }
    }

    const idsOriginales = new Set(originales.map((n) => n.id));
    const rectificaciones = delMes
      .filter((n) => n.naturaleza === 'rectificacion' && idsOriginales.has(n.nominaOrigenId ?? ''))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const aplicadas = new Set<string>();
    for (const nomina of rectificaciones) {
      for (const [id, { renta: diferencia, dias: corregidos }] of await this.rentasDeNomina(mes, nomina)) {
        const clave = `${nomina.nominaOrigenId}:${id}`;
        const actual = rentas.get(id);
        if (actual == null || aplicadas.has(clave)) continue;
        aplicadas.add(clave);
        rentas.set(id, actual + diferencia);
        if (corregidos != null) dias.set(id, corregidos);
      }
    }
    for (const [id, renta] of rentas) {
      const trabajados = dias.get(id) ?? DIAS_MES;
      if (trabajados >= 1 && trabajados < DIAS_MES) {
        rentas.set(id, Math.round((renta / trabajados) * DIAS_MES));
      }
    }
    return rentas;
  }

  private async rentasDeNomina(
    periodo: string,
    nomina: NominaPeriodoResumen,
  ): Promise<Map<number, RentaMes>> {
    const rentas = new Map<number, RentaMes>();
    const liquidacion = await this.liquidaciones.obtenerLiquidacionPeriodo(
      periodo,
      nomina.evidenciaCalculo!.idCalculoPeriodo!,
    );
    if (!liquidacion) return rentas;
    const trabajadores = await this.liquidaciones.obtenerLiquidacionesTrabajadores(
      liquidacion.idLiquidacionPeriodo,
    );
    for (const trabajador of trabajadores) {
      if (trabajador.idPersona != null) {
        const previa = rentas.get(trabajador.idPersona);
        rentas.set(trabajador.idPersona, {
          renta: (previa?.renta ?? 0) + Math.round(trabajador.baseImponible),
          dias:
            previa?.dias == null
              ? trabajador.diasTrabajados
              : previa.dias + (trabajador.diasTrabajados ?? 0),
        });
      }
    }
    return rentas;
  }
}

/** Mismo criterio de días de licencia médica que usa el motor. */
function personasConLicencia(novedades: readonly NovedadMensual[]): Set<number> {
  return new Set(
    novedades
      .map(normalizarEntradaNovedadMensual)
      .filter(
        (e) =>
          puedeEntrarAPreNomina(e) &&
          e.metadata['licenciaMedica'] === true &&
          (e.cantidad ?? 0) > 0,
      )
      .map((e) => e.idPersona),
  );
}
