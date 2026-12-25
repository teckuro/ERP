import { inject, Injectable } from '@angular/core';

import { sumarDias } from '../../../shared/dominio/feriados';
import { EmpleadosService } from '../../empleados/services/empleados.service';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { ParametrosGeneralesService } from '../../parametros-generales/services/parametros-generales.service';
import {
  liquidacionesVigentes,
  nominasDelReporte,
  versionVigente,
} from '../../reportes/rules/remuneraciones-mes.rules';
import { VacacionesRepository } from '../../vacaciones/data-access/vacaciones.repository';
import { SIN_CENTRO_DE_COSTO } from '../../vacaciones/models/vacaciones.model';
import {
  feriadosDePersona,
  filasSaldo,
  saldoDe,
} from '../../vacaciones/presenters/vacaciones-vista.presenter';
import { redondearDias, sumarMeses } from '../../vacaciones/rules/saldo-vacaciones.rules';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import { mapEvento, mapFiniquito, mapTrabajador } from '../data-access/finiquitos.mapper';
import { FiniquitosRepository } from '../data-access/finiquitos.repository';
import type {
  Comprobaciones,
  Consulta,
  ContextoCalculo,
  DatosFiniquitos,
  EventoFiniquito,
  Firma,
  GuardarFiniquito,
  Pago,
  Trabajador,
} from '../models/finiquito.model';
import { baseIndemnizacion, type MesBase } from '../rules/base-indemnizacion.rules';
import { conceptosSinCodigo, mesesBase, pagaDeMas } from '../rules/meses-base.rules';
import { periodoUf } from '../rules/uf-finiquito.rules';

/** Un contrato terminado hace poco todavía puede necesitar su finiquito. */
const DIAS_TERMINADO = 90;
const MESES_BASE = 6;

export interface AccesoFuentes {
  liquidaciones: boolean;
  licencias: boolean;
}

interface LiquidacionesContrato {
  meses: MesBase[];
  pendiente: ContextoCalculo['liquidacionMes'];
  excedida: boolean;
  filas: Parameters<typeof mesesBase>[0];
}

@Injectable({ providedIn: 'root' })
export class FiniquitosService {
  private readonly repository = inject(FiniquitosRepository);
  private readonly areas = inject(VacacionesRepository);
  private readonly vacaciones = inject(VacacionesService);
  private readonly empleados = inject(EmpleadosService);
  private readonly nominas = inject(NominaPeriodoService);
  private readonly licencias = inject(LicenciasMedicasService);
  private readonly parametros = inject(ParametrosGeneralesService);

  async cargar(hoy: string): Promise<DatosFiniquitos> {
    const [contratos, finiquitos] = await Promise.all([
      this.repository.listarContratos(sumarDias(hoy, -DIAS_TERMINADO)),
      this.repository.listarFiniquitos(),
    ]);
    const areas = await this.areas.listarAreas([
      ...new Set([...contratos, ...finiquitos].map((fila) => fila.id_contrato)),
    ]);
    const area = (idContrato: number) => areas.get(idContrato) ?? SIN_CENTRO_DE_COSTO;
    const conFiniquito = new Set(
      finiquitos.filter((f) => f.estado !== 'anulado').map((f) => f.id_contrato),
    );
    return {
      finiquitos: finiquitos.flatMap((fila) =>
        fila.contrato
          ? [mapFiniquito(fila, mapTrabajador(fila.contrato, area(fila.id_contrato)))]
          : [],
      ),
      candidatos: contratos
        .filter((fila) => !conFiniquito.has(fila.id_contrato))
        .map((fila) => mapTrabajador(fila, area(fila.id_contrato)))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    };
  }

  async historial(idFiniquito: number): Promise<EventoFiniquito[]> {
    return (await this.repository.listarHistorial(idFiniquito)).map(mapEvento);
  }

  /**
   * El saldo de vacaciones y el sueldo son indispensables; lo demás, si falla, se anota en
   * `fallos` y la persona puede seguir.
   */
  async contexto(
    trabajador: Trabajador,
    consulta: Consulta,
    acceso: AccesoFuentes,
  ): Promise<ContextoCalculo> {
    const { idContrato, termino, fechaPago } = consulta;
    const fallos: string[] = [];
    const intentar = async <T>(nombre: string, pedir: () => Promise<T>, si: T): Promise<T> => {
      try {
        return await pedir();
      } catch {
        fallos.push(nombre);
        return si;
      }
    };
    const [datos, empleados, horasSemanales, liquidaciones, conLicencia, uf] = await Promise.all([
      // Desde el ingreso: así aparece aunque su contrato ya tenga un término anterior al elegido.
      this.vacaciones.cargarPersona(idContrato, trabajador.inicio),
      this.empleados.listar(),
      intentar('la jornada', () => this.repository.horasSemanales(idContrato), null),
      acceso.liquidaciones
        ? intentar('las liquidaciones', () => this.liquidacionesDe(trabajador, termino), null)
        : Promise.resolve(null),
      acceso.licencias
        ? intentar('las licencias', () => this.conLicencia(trabajador, termino), false)
        : Promise.resolve(false),
      intentar('la UF', () => this.uf(periodoUf(fechaPago)), null),
    ]);

    const persona = datos.personas.find((p) => p.idContrato === idContrato);
    if (!persona) throw new Error('No se pudo leer el saldo de vacaciones de esta persona.');
    const alTermino = { ...persona, fechaTermino: termino };
    const empleado = empleados.find((e) => e.idContrato === idContrato);
    const monedaSueldo = (empleado?.monedaContrato ?? 'CLP').toUpperCase();
    let sueldo = monedaSueldo === 'CLP' ? (empleado?.sueldoBase ?? 0) : 0;
    if (monedaSueldo === 'UF' && empleado?.sueldoBase) {
      const delMes = await intentar('la UF del sueldo', () => this.uf(termino.slice(0, 7)), null);
      sueldo = empleado.sueldoBase * (delMes?.valor ?? 0);
    }
    const meses = liquidaciones?.meses ?? [];
    const base = baseIndemnizacion({ meses, variable: true, termino });
    const soloVariable = meses.map((mes) => ({
      ...mes,
      conceptos: mes.conceptos.filter((c) => c.clase === 'variable'),
    }));
    const variable = baseIndemnizacion({ meses: soloVariable, variable: true, termino }).base ?? 0;

    return {
      ...consulta,
      saldoVacaciones: redondearDias(saldoDe(alTermino, datos.solicitudes, termino).saldo),
      faltaSaldo: filasSaldo([alTermino], datos.solicitudes, termino)[0].situacion === 'sin-saldo',
      feriadosPropios: feriadosDePersona(datos.feriados, persona),
      horasSemanales,
      remuneracionVacaciones: sueldo ? Math.round(sueldo + variable) : null,
      base: base.base,
      periodosBase: base.periodos,
      horasExtraHabituales: base.horasExtraHabituales,
      conceptosSinCodigo: conceptosSinCodigo(liquidaciones?.filas ?? [], base.periodos),
      monedaSueldo,
      conLicencia,
      liquidacionMes: liquidaciones?.pendiente ?? null,
      liquidacionExcedida: liquidaciones?.excedida ?? false,
      uf: uf?.valor ?? null,
      ufPeriodo: uf?.periodo ?? null,
      fallos,
    };
  }

  /** Lo vigente de cada mes (original y su última rectificación), como en Reportes. */
  private async liquidacionesDe(
    trabajador: Trabajador,
    termino: string,
  ): Promise<LiquidacionesContrato> {
    const desde = sumarMeses(termino, -MESES_BASE).slice(0, 7);
    const hasta = termino.slice(0, 7);
    const nominas = nominasDelReporte(await this.nominas.listarResumenes()).filter(
      (n) => n.periodo >= desde && n.periodo <= hasta,
    );
    const versiones = await Promise.all(
      nominas.map(async (nomina) => ({
        nomina,
        version: versionVigente(await this.nominas.listarLiquidacionesNomina(nomina.id)),
      })),
    );
    const filas = await this.repository.listarLiquidaciones(
      trabajador,
      versiones.flatMap(({ nomina, version }) =>
        version
          ? [{ idLiquidacionPeriodo: version.idLiquidacionPeriodo, periodo: nomina.periodo }]
          : [],
      ),
    );
    const porNomina = versiones.map(({ nomina, version }) => ({
      nomina,
      filas: filas
        .filter((f) => f.idLiquidacionPeriodo === version?.idLiquidacionPeriodo)
        .map((fila) => ({
          ...fila,
          periodo: nomina.periodo,
          rectificacion: nomina.naturaleza === 'rectificacion',
          centroCosto: null,
          haberes: 0,
          descuentos: 0,
          aportes: 0,
          conAportes: false,
        })),
    }));
    const porId = new Map(
      porNomina.flatMap((n) => n.filas).map((f) => [f.idLiquidacionTrabajador, f]),
    );
    const vigentes = liquidacionesVigentes(porNomina).map((f) =>
      porId.get(f.idLiquidacionTrabajador)!,
    );
    const pendiente = vigentes.find(
      (f) => f.periodo === hasta && !f.rectificacion && f.incluible && f.liquido > 0,
    );
    const excedida = !!pendiente && pagaDeMas(pendiente.diasTrabajados, trabajador.inicio, termino);
    return {
      meses: mesesBase(vigentes, trabajador.inicio),
      filas: vigentes,
      excedida,
      pendiente:
        pendiente && !excedida
          ? {
              id: pendiente.idLiquidacionTrabajador,
              liquido: pendiente.liquido,
              periodo: pendiente.periodo,
            }
          : null,
    };
  }

  private async conLicencia(trabajador: Trabajador, termino: string): Promise<boolean> {
    const licencias = await this.licencias.listar({ terminaDesde: termino });
    return licencias.some(
      (l) =>
        (l.idContrato === trabajador.idContrato ||
          (l.idContrato === null && l.idPersona === trabajador.idPersona)) &&
        l.estado !== 'rechazada' &&
        !!l.fechaInicio &&
        l.fechaInicio <= termino,
    );
  }

  /** La UF del período; si aún no existe, la última anterior. */
  private async uf(periodo: string): Promise<{ valor: number; periodo: string } | null> {
    const fila = await this.parametros.obtenerUltimoHastaPeriodo(periodo, { enriquecer: false });
    return fila?.uf ? { valor: fila.uf, periodo: fila.periodo } : null;
  }

  guardar(pedido: GuardarFiniquito): Promise<number> {
    return this.repository.guardar(pedido);
  }

  comprobar(id: number, comprobaciones: Comprobaciones): Promise<void> {
    return this.repository.comprobar(id, comprobaciones);
  }

  aprobar(id: number, totalEsperado: number): Promise<void> {
    return this.repository.aprobar(id, totalEsperado);
  }

  devolver(id: number): Promise<void> {
    return this.repository.devolver(id);
  }

  firmar(id: number, firma: Firma): Promise<void> {
    return this.repository.firmar(id, firma);
  }

  pagar(id: number, pago: Pago): Promise<void> {
    return this.repository.pagar(id, pago);
  }

  anular(id: number, motivo: string): Promise<void> {
    return this.repository.anular(id, motivo);
  }

  eliminar(id: number): Promise<void> {
    return this.repository.eliminar(id);
  }
}
