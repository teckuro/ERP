import { inject, Injectable } from '@angular/core';

import { sumarDias } from '../../../shared/dominio/feriados';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import type { LiquidacionPeriodoPago } from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import { LreExportService } from '../../lre/services/lre-export.service';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { PreviredExportService } from '../../previred/services/previred-export.service';
import { rectificacionesDe } from '../../lre/rules/lre-rectificaciones.rules';
import { nominaLegalDelMes } from '../../proceso-mes/rules/avance-mes.rules';
import { LiquidacionesMesService } from '../../proceso-mes/services/liquidaciones-mes.service';
import {
  filasSaldo,
  hoyEnSantiago,
  inicioDeCuenta,
  saldoDe,
} from '../../vacaciones/presenters/vacaciones-vista.presenter';
import { sumarMeses } from '../../vacaciones/rules/saldo-vacaciones.rules';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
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

interface MesLiquidado {
  periodo: string;
  nomina: NominaPeriodoResumen;
  liquidacion: LiquidacionPeriodoPago | null;
  /** Donde se anota el envío del Libro. */
  delLibro: LiquidacionPeriodoPago | null;
}

const mesesHasta = (hoy: string): string[] =>
  Array.from({ length: MESES_ATRASO + 1 }, (_, i) =>
    moverPeriodo(hoy.slice(0, 7), i - MESES_ATRASO),
  );

@Injectable({ providedIn: 'root' })
export class VencimientosService {
  private readonly repository = inject(VencimientosRepository);
  private readonly recordatorios = inject(RecordatoriosRepository);
  private readonly nominas = inject(NominaPeriodoService);
  private readonly liquidaciones = inject(LiquidacionesMesService);
  private readonly previred = inject(PreviredExportService);
  private readonly libro = inject(LreExportService);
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

    // Declaraciones y sueldos usan los mismos meses.
    let pedidos: Promise<MesLiquidado[]> | undefined;
    const meses = () => (pedidos ??= this.leerMeses(hoy));

    const [
      declaraciones,
      sueldos,
      contratos,
      porFirmar,
      anexos,
      porCrear,
      vacaciones,
      licencias,
      finiquitos,
      recordatorios,
    ] = await Promise.all([
      leer(acceso.nomina, 'declaraciones', async () => this.declaraciones(hoy, await meses())),
      leer(acceso.nomina, 'pagos de sueldos', async () => this.sueldos(hoy, await meses())),
      leer(acceso.empleados, 'contratos', () =>
        this.repository.listarContratos(sumarDias(hoy, -DIAS_CONTRATO_ATRAS)),
      ),
      leer(acceso.empleados, 'contratos por firmar', () => this.repository.listarPorFirmar()),
      leer(acceso.empleados, 'anexos por firmar', () => this.repository.listarAnexos()),
      leer(acceso.empleados, 'contratos por crear', () =>
        this.repository.listarPorCrear(sumarDias(hoy, -DIAS_CONTRATO_ATRAS)),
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
        porFirmar,
        anexos,
        porCrear,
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

  /** Los meses con nómina y su liquidación: una lectura para declaraciones y sueldos. */
  private async leerMeses(hoy: string): Promise<MesLiquidado[]> {
    const nominas = await this.nominas.listarResumenes();
    const meses = mesesHasta(hoy).flatMap((periodo) => {
      const nomina = nominaLegalDelMes(nominas, periodo);
      return nomina
        ? [{ periodo, nomina, rectificacion: rectificacionesDe(nomina.id, nominas)[0] }]
        : [];
    });
    const vigentes = await this.liquidaciones.vigentesDe(
      meses.flatMap(({ nomina, rectificacion }) =>
        rectificacion ? [nomina, rectificacion] : [nomina],
      ),
    );
    return meses.map(({ periodo, nomina, rectificacion }) => {
      const liquidacion = vigentes.get(nomina.id) ?? null;
      // El Libro se declara de nuevo con cada rectificación: su envío se anota en la última.
      const delLibro = (rectificacion && vigentes.get(rectificacion.id)) ?? liquidacion;
      return { periodo, nomina, liquidacion, delLibro };
    });
  }

  private async declaraciones(
    hoy: string,
    meses: readonly MesLiquidado[],
  ): Promise<DeclaracionMes[]> {
    const reciente = moverPeriodo(hoy.slice(0, 7), -MESES_DECLARACION);
    const conLiquidacion = meses.filter((mes) => mes.liquidacion);
    const ids = (cual: 'liquidacion' | 'delLibro') =>
      conLiquidacion.map((mes) => mes[cual]!.idLiquidacionPeriodo);
    const [previred, libro] = await Promise.all([
      this.previred.listarEnviadas(ids('liquidacion')),
      this.libro.listarEnviadas(ids('delLibro')),
    ]);
    // Sin el historial no se sabe si se envió: no se puede dar por pendiente.
    if (!previred || !libro) throw new Error('Sin historial de envíos.');
    return meses
      .map(({ periodo, nomina, liquidacion, delLibro }): DeclaracionMes => ({
        periodo,
        idNomina: liquidacion && nomina.estado === 'reabierta' ? null : nomina.id,
        sinLiquidaciones: !liquidacion,
        previredEnviado: !!liquidacion && previred.has(liquidacion.idLiquidacionPeriodo),
        libroEnviado: !!liquidacion && !!delLibro && libro.has(delLibro.idLiquidacionPeriodo),
      }))
      .filter((mes) => mes.periodo >= reciente || !mes.previredEnviado || !mes.libroEnviado);
  }

  private async sueldos(hoy: string, meses: readonly MesLiquidado[]): Promise<SueldosMes[]> {
    const actual = hoy.slice(0, 7);
    const reciente = moverPeriodo(actual, -MESES_SUELDOS);
    const sueldos = await Promise.all(
      meses.map(async ({ periodo, nomina, liquidacion }): Promise<SueldosMes> => ({
        periodo,
        nomina: { id: nomina.id, estado: nomina.estado, fechaPago: nomina.fechaPago ?? null },
        pagados: !!liquidacion && (await this.liquidaciones.pagada(nomina, liquidacion)),
      })),
    );
    // Un mes anterior sin nómina no se reclama: puede ser previo al uso del sistema.
    if (!meses.some((mes) => mes.periodo === actual)) {
      sueldos.push({ periodo: actual, nomina: null, pagados: false });
    }
    return sueldos.filter((mes) => mes.periodo >= reciente || !mes.pagados);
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
