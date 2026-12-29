import { inject, Injectable } from '@angular/core';

import { sumarDias } from '../../../shared/dominio/feriados';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import {
  cruzarPagosAnteriores,
  liquidacionPagada,
  saldoSueldo,
} from '../../liquidaciones-oficiales/rules/pago-anterior.rules';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { rectificacionesDe } from '../../lre/rules/lre-rectificaciones.rules';
import { nominaLegalDelMes } from '../../proceso-mes/rules/avance-mes.rules';
import {
  filasSaldo,
  hoyEnSantiago,
  inicioDeCuenta,
  saldoDe,
} from '../../vacaciones/presenters/vacaciones-vista.presenter';
import { sumarMeses } from '../../vacaciones/rules/saldo-vacaciones.rules';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import {
  LiquidacionesPlazosRepository,
  type LiquidacionMes,
} from '../data-access/liquidaciones-plazos.repository';
import { RecordatoriosRepository } from '../data-access/recordatorios.repository';
import { VencimientosRepository } from '../data-access/vencimientos.repository';
import type {
  AccesoVencimientos,
  DeclaracionMes,
  EntradaVencimientos,
  LicenciaPorTramitar,
  NuevoRecordatorio,
  SueldosMes,
  VacacionesPendientes,
} from '../models/vencimiento.model';
import { DIAS_CONTRATO_ATRAS, moverPeriodo } from '../rules/vencimientos.rules';

export interface CargaVencimientos {
  entrada: EntradaVencimientos;
  /** Nombres de las fuentes que no se pudieron leer. */
  fallos: string[];
  /** Ninguna de las fuentes pedidas respondió. */
  todoFallo: boolean;
}

/** Meses hacia atrás que se muestran completos, también lo ya hecho. */
const MESES_DECLARACION = 3;
const MESES_SUELDOS = 1;
/** Más atrás solo se muestra lo que sigue pendiente; el tope limita las consultas. */
const MESES_ATRASO = 12;

/** Las nóminas de los meses que se revisan, cada una con su liquidación vigente. */
interface NominasLeidas {
  nominas: readonly NominaPeriodoResumen[];
  liquidacionDe: (nomina: NominaPeriodoResumen) => LiquidacionMes | null;
}

const mesesHasta = (hoy: string): string[] =>
  Array.from({ length: MESES_ATRASO + 1 }, (_, i) =>
    moverPeriodo(hoy.slice(0, 7), i - MESES_ATRASO),
  );

const nominasPorMes = (hoy: string, nominas: readonly NominaPeriodoResumen[]) =>
  mesesHasta(hoy).map((periodo) => ({ periodo, nomina: nominaLegalDelMes(nominas, periodo) }));

const idsDe = (liquidaciones: readonly ({ idLiquidacionPeriodo: number } | null)[]): number[] => [
  ...new Set(liquidaciones.flatMap((l) => l?.idLiquidacionPeriodo ?? [])),
];

@Injectable({ providedIn: 'root' })
export class VencimientosService {
  private readonly repository = inject(VencimientosRepository);
  private readonly recordatorios = inject(RecordatoriosRepository);
  private readonly nominas = inject(NominaPeriodoService);
  private readonly liquidaciones = inject(LiquidacionesPlazosRepository);
  private readonly vacaciones = inject(VacacionesService);
  private readonly licencias = inject(LicenciasMedicasService);

  async cargar(hoy: string, acceso: AccesoVencimientos): Promise<CargaVencimientos> {
    const fallos: string[] = [];
    let pedidas = 0;
    const leer = async <T>(
      puede: boolean,
      nombre: string,
      pedir: () => Promise<T[]>,
    ): Promise<T[]> => {
      if (!puede) return [];
      pedidas++;
      try {
        return await pedir();
      } catch {
        fallos.push(nombre);
        return [];
      }
    };

    // Declaraciones y sueldos usan la misma lista de nóminas y liquidaciones.
    let leidas: Promise<NominasLeidas> | undefined;
    const nominas = () => (leidas ??= this.leerNominas(hoy));

    const [declaraciones, sueldos, contratos, vacaciones, licencias, finiquitos, recordatorios] =
      await Promise.all([
        leer(acceso.nomina, 'declaraciones', async () => this.declaraciones(hoy, await nominas())),
        leer(acceso.nomina, 'pagos de sueldos', async () => this.sueldos(hoy, await nominas())),
        leer(acceso.empleados, 'contratos', () =>
          this.repository.listarContratos(sumarDias(hoy, -DIAS_CONTRATO_ATRAS)),
        ),
        leer(acceso.empleados, 'vacaciones', () => this.vacacionesPendientes(hoy)),
        leer(acceso.licencias, 'licencias', () => this.licenciasPorTramitar()),
        leer(acceso.empleados, 'finiquitos', () => this.repository.listarFiniquitos()),
        // Los ve toda la empresa: no dependen de un módulo.
        leer(true, 'recordatorios', () => this.recordatorios.listar()),
      ]);

    return {
      entrada: {
        hoy,
        declaraciones,
        sueldos,
        contratos,
        vacaciones,
        licencias,
        finiquitos,
        recordatorios,
      },
      fallos,
      todoFallo: pedidas > 0 && fallos.length === pedidas,
    };
  }

  crearRecordatorio(nuevo: NuevoRecordatorio): Promise<void> {
    return this.recordatorios.crear(nuevo);
  }

  marcarRecordatorio(id: number, listo: boolean): Promise<void> {
    return this.recordatorios.marcar(id, listo);
  }

  eliminarRecordatorio(id: number): Promise<void> {
    return this.recordatorios.eliminar(id);
  }

  /** Todas las liquidaciones de los meses que se revisan, en una sola consulta. */
  private async leerNominas(hoy: string): Promise<NominasLeidas> {
    const nominas = await this.nominas.listarResumenes();
    const legales = nominasPorMes(hoy, nominas).flatMap(({ nomina }) => nomina ?? []);
    const calculos = [
      ...legales,
      ...legales.flatMap((n) => rectificacionesDe(n.id, nominas)[0] ?? []),
    ].flatMap((nomina) => nomina.evidenciaCalculo?.idCalculoPeriodo ?? []);
    const vigentes = await this.liquidaciones.listarVigentes([...new Set(calculos)]);
    return {
      nominas,
      liquidacionDe: ({ periodo, evidenciaCalculo }) =>
        vigentes.find(
          (v) => v.idCalculoPeriodo === evidenciaCalculo?.idCalculoPeriodo && v.periodo === periodo,
        ) ?? null,
    };
  }

  private async declaraciones(
    hoy: string,
    { nominas, liquidacionDe }: NominasLeidas,
  ): Promise<DeclaracionMes[]> {
    const reciente = moverPeriodo(hoy.slice(0, 7), -MESES_DECLARACION);
    const meses = nominasPorMes(hoy, nominas).flatMap(({ periodo, nomina }) => {
      if (!nomina) return [];
      const liquidacion = liquidacionDe(nomina);
      // El Libro se declara de nuevo con cada rectificación: su envío se anota en la última.
      const [rectificacion] = rectificacionesDe(nomina.id, nominas);
      const delLibro = (rectificacion && liquidacionDe(rectificacion)) ?? liquidacion;
      return { periodo, nomina, liquidacion, delLibro };
    });
    const conLiquidacion = meses.filter((mes) => mes.liquidacion);
    // Si falla el historial no se sabe si se envió: el error impide darlo por pendiente.
    const [previred, libro] = await Promise.all([
      this.liquidaciones.conEnvioPrevired(idsDe(conLiquidacion.map((mes) => mes.liquidacion))),
      this.liquidaciones.conEnvioLibro(idsDe(conLiquidacion.map((mes) => mes.delLibro))),
    ]);
    return meses
      .map(({ periodo, nomina, liquidacion, delLibro }): DeclaracionMes =>
        liquidacion
          ? {
              periodo,
              idNomina: nomina.estado === 'reabierta' ? null : nomina.id,
              sinLiquidaciones: false,
              previredEnviado: previred.has(liquidacion.idLiquidacionPeriodo),
              libroEnviado: !!delLibro && libro.has(delLibro.idLiquidacionPeriodo),
            }
          : {
              periodo,
              idNomina: nomina.id,
              sinLiquidaciones: true,
              previredEnviado: false,
              libroEnviado: false,
            },
      )
      .filter((mes) => mes.periodo >= reciente || !mes.previredEnviado || !mes.libroEnviado);
  }

  private async sueldos(
    hoy: string,
    { nominas, liquidacionDe }: NominasLeidas,
  ): Promise<SueldosMes[]> {
    const actual = hoy.slice(0, 7);
    const reciente = moverPeriodo(actual, -MESES_SUELDOS);
    const meses = nominasPorMes(hoy, nominas);
    const pagadas = await this.nominasPagadas(
      meses.flatMap(({ nomina }) => {
        const liquidacion = nomina && liquidacionDe(nomina);
        return liquidacion ? { idNomina: nomina.id, liquidacion } : [];
      }),
    );
    return meses
      .flatMap(({ periodo, nomina }): SueldosMes[] => {
        if (nomina) {
          const { id, estado, fechaPago } = nomina;
          return [
            {
              periodo,
              nomina: { id, estado, fechaPago: fechaPago ?? null },
              pagados: pagadas.has(id),
            },
          ];
        }
        // Un mes anterior sin nómina no se reclama: puede ser previo al uso del sistema.
        return periodo === actual ? [{ periodo, nomina: null, pagados: false }] : [];
      })
      .filter((mes) => mes.periodo >= reciente || !mes.pagados);
  }

  /** Nóminas sin sueldos por pagar. Lo pagado con una versión anterior no se reclama otra vez. */
  private async nominasPagadas(
    meses: readonly { idNomina: string; liquidacion: LiquidacionMes }[],
  ): Promise<Set<string>> {
    const conPersonas = meses.filter((mes) => mes.liquidacion.totalTrabajadores > 0);
    const sinFecha = await this.liquidaciones.listarSinFechaPago(
      idsDe(conPersonas.map((mes) => mes.liquidacion)),
    );
    const revisadas = conPersonas.map((mes) => ({
      ...mes,
      impagos: sinFecha.filter(
        (sueldo) =>
          sueldo.idLiquidacionPeriodo === mes.liquidacion.idLiquidacionPeriodo &&
          !liquidacionPagada(sueldo),
      ),
    }));

    const rehechas = revisadas.filter((mes) => mes.impagos.length && mes.liquidacion.version > 1);
    const versiones = rehechas.length
      ? await this.liquidaciones.listarVersiones(rehechas.map((mes) => mes.idNomina))
      : [];
    const anterioresDe = (mes: (typeof revisadas)[number]) =>
      versiones.filter((v) => v.idNomina === mes.idNomina && v.version < mes.liquidacion.version);
    const anteriores = rehechas.flatMap(anterioresDe);
    const previos = anteriores.length
      ? await this.liquidaciones.listarSueldos(idsDe(anteriores))
      : [];

    const pagadas = revisadas.filter((mes) => {
      if (!mes.impagos.length) return true;
      const pagos = cruzarPagosAnteriores(
        mes.impagos,
        anterioresDe(mes).map(({ version, idLiquidacionPeriodo }) => ({
          version,
          trabajadores: previos.filter((p) => p.idLiquidacionPeriodo === idLiquidacionPeriodo),
        })),
      );
      return mes.impagos.every(
        (sueldo) => saldoSueldo(sueldo, pagos.get(sueldo.idLiquidacionTrabajador) ?? null).saldada,
      );
    });
    return new Set(pagadas.map((mes) => mes.idNomina));
  }

  private async vacacionesPendientes(hoy: string): Promise<VacacionesPendientes[]> {
    const { personas, solicitudes } = await this.vacaciones.cargar(hoy);
    const porContrato = new Map(personas.map((persona) => [persona.idContrato, persona]));
    return filasSaldo(personas, solicitudes, hoy)
      .filter((fila) => fila.situacion === 'sobre-maximo' || fila.situacion === 'programar')
      .map((fila) => {
        const persona = porContrato.get(fila.id)!;
        const { meses, proximoAniversario } = saldoDe(persona, solicitudes, hoy);
        return {
          idContrato: fila.id,
          nombre: fila.nombre,
          sobreMaximo: fila.situacion === 'sobre-maximo',
          dias: fila.saldo,
          ultimoAniversario: sumarMeses(inicioDeCuenta(persona), 12 * Math.floor(meses / 12)),
          proximoAniversario,
        };
      });
  }

  private async licenciasPorTramitar(): Promise<LicenciaPorTramitar[]> {
    const licencias = await this.licencias.listar({ estado: 'pendiente_revision' });
    return licencias.map((licencia) => ({
      idLicencia: licencia.idLicencia,
      nombre: licencia.nombreTrabajador,
      recibidaEl: hoyEnSantiago(new Date(licencia.fechaCreacion)),
    }));
  }
}
