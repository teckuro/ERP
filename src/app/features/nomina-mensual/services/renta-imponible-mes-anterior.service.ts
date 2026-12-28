import { inject, Injectable } from '@angular/core';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { LiquidacionesOficialesRepository } from '../../liquidaciones-oficiales/data-access/liquidaciones-oficiales.repository';
import { sumarHaberesImponibles } from '../../liquidaciones-oficiales/rules/liquidacion-haberes-imponibles.rules';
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

export interface RentasMesAnterior {
  /** Hasta el tope AFP, como quedó en la liquidación. */
  imponibles: Map<number, number>;
  /** Todos los haberes imponibles: el tope del seguro de cesantía es más alto y lo aplica quien calcula. */
  cesantia: Map<number, number>;
}

interface RentaMes {
  renta: number;
  cesantia: number;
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
    return (await this.obtenerConCesantia(periodo, idsPersona)).imponibles;
  }

  async obtenerConCesantia(
    periodo: string,
    idsPersona: readonly number[],
  ): Promise<RentasMesAnterior> {
    const rentas: RentasMesAnterior = { imponibles: new Map(), cesantia: new Map() };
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
        for (const [id, fila] of await this.rentasDelMes(mes, nominas, buscadas)) {
          rentas.imponibles.set(id, fila.renta);
          rentas.cesantia.set(id, fila.cesantia);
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
    buscadas: ReadonlySet<number>,
  ): Promise<Map<number, { renta: number; cesantia: number }>> {
    const delMes = nominas.filter((n) => n.periodo === mes);
    const originales = delMes.filter((n) => n.naturaleza === 'liquidacion_legal');
    const rentas = new Map<number, { renta: number; cesantia: number }>();
    const dias = new Map<number, number>();
    for (const nomina of originales) {
      for (const [id, fila] of await this.rentasDeNomina(mes, nomina, buscadas)) {
        const previa = rentas.get(id);
        rentas.set(id, {
          renta: (previa?.renta ?? 0) + fila.renta,
          cesantia: (previa?.cesantia ?? 0) + fila.cesantia,
        });
        dias.set(id, Math.min(DIAS_MES, (dias.get(id) ?? 0) + (fila.dias ?? DIAS_MES)));
      }
    }

    const idsOriginales = new Set(originales.map((n) => n.id));
    const rectificaciones = delMes
      .filter((n) => n.naturaleza === 'rectificacion' && idsOriginales.has(n.nominaOrigenId ?? ''))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const aplicadas = new Set<string>();
    for (const nomina of rectificaciones) {
      for (const [id, diferencia] of await this.rentasDeNomina(mes, nomina, buscadas)) {
        const clave = `${nomina.nominaOrigenId}:${id}`;
        const actual = rentas.get(id);
        if (actual == null || aplicadas.has(clave)) continue;
        aplicadas.add(clave);
        rentas.set(id, {
          renta: actual.renta + diferencia.renta,
          cesantia: actual.cesantia + diferencia.cesantia,
        });
        if (diferencia.dias != null) dias.set(id, diferencia.dias);
      }
    }
    for (const [id, { renta, cesantia }] of rentas) {
      const trabajados = dias.get(id) ?? DIAS_MES;
      if (trabajados >= 1 && trabajados < DIAS_MES) {
        const mesCompleto = (monto: number) => Math.round((monto / trabajados) * DIAS_MES);
        rentas.set(id, { renta: mesCompleto(renta), cesantia: mesCompleto(cesantia) });
      }
    }
    return rentas;
  }

  private async rentasDeNomina(
    periodo: string,
    nomina: NominaPeriodoResumen,
    buscadas: ReadonlySet<number>,
  ): Promise<Map<number, RentaMes>> {
    const rentas = new Map<number, RentaMes>();
    const liquidacion = await this.liquidaciones.obtenerLiquidacionPeriodo(
      periodo,
      nomina.evidenciaCalculo!.idCalculoPeriodo!,
    );
    if (!liquidacion) return rentas;
    const trabajadores = (
      await this.liquidaciones.obtenerLiquidacionesTrabajadores(liquidacion.idLiquidacionPeriodo)
    ).filter((t) => t.idPersona != null && buscadas.has(t.idPersona));
    if (trabajadores.length === 0) return rentas;
    const conceptos = await this.liquidaciones.obtenerConceptosTrabajadores(
      trabajadores.map((t) => t.idLiquidacionTrabajador),
    );
    for (const trabajador of trabajadores) {
      if (trabajador.idPersona != null) {
        const previa = rentas.get(trabajador.idPersona);
        const renta = Math.round(trabajador.baseImponible);
        const haberes = sumarHaberesImponibles(
          conceptos.get(trabajador.idLiquidacionTrabajador) ?? [],
        );
        rentas.set(trabajador.idPersona, {
          renta: (previa?.renta ?? 0) + renta,
          cesantia: (previa?.cesantia ?? 0) + (haberes === 0 ? renta : Math.round(haberes)),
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
