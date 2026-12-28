import { inject, Injectable } from '@angular/core';

import { sumarDias } from '../../../shared/dominio/feriados';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import { LreExportService } from '../../lre/services/lre-export.service';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { PreviredExportService } from '../../previred/services/previred-export.service';
import { rectificacionesDe } from '../../lre/rules/lre-rectificaciones.rules';
import { nominaLegalDelMes } from '../../proceso-mes/rules/avance-mes.rules';
import {
  LiquidacionesMesService,
  type LiquidacionVigente,
} from '../../proceso-mes/services/liquidaciones-mes.service';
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
  DeclaracionMes,
  EntradaVencimientos,
  LicenciaPorTramitar,
  NuevoRecordatorio,
  SueldosMes,
  VacacionesPendientes,
} from '../models/vencimiento.model';
import { DIAS_CONTRATO_ATRAS, moverPeriodo } from '../rules/vencimientos.rules';

/** Qué puede ver el perfil; sin «Ver», la fuente no se pide. */
export interface AccesoVencimientos {
  nomina: boolean;
  empleados: boolean;
  licencias: boolean;
}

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

type PedirLiquidacion = (nomina: NominaPeriodoResumen) => Promise<LiquidacionVigente>;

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

    // Declaraciones y sueldos usan la misma lista de nóminas y liquidaciones.
    let resumenes: Promise<NominaPeriodoResumen[]> | undefined;
    const listarNominas = () => (resumenes ??= this.nominas.listarResumenes());
    const porNomina = new Map<string, Promise<LiquidacionVigente>>();
    const liquidacion = (nomina: NominaPeriodoResumen) => {
      let pedida = porNomina.get(nomina.id);
      if (!pedida) porNomina.set(nomina.id, (pedida = this.liquidaciones.vigente(nomina)));
      return pedida;
    };

    const [declaraciones, sueldos, contratos, vacaciones, licencias, finiquitos, recordatorios] =
      await Promise.all([
        leer(acceso.nomina, 'declaraciones', async () =>
          this.declaraciones(hoy, await listarNominas(), liquidacion),
        ),
        leer(acceso.nomina, 'pagos de sueldos', async () =>
          this.sueldos(hoy, await listarNominas(), liquidacion),
        ),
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

  private async declaraciones(
    hoy: string,
    nominas: readonly NominaPeriodoResumen[],
    liquidacionDe: PedirLiquidacion,
  ): Promise<DeclaracionMes[]> {
    const reciente = moverPeriodo(hoy.slice(0, 7), -MESES_DECLARACION);
    const pedidas = mesesHasta(hoy).map(async (periodo): Promise<DeclaracionMes | null> => {
      const nomina = nominaLegalDelMes(nominas, periodo);
      if (!nomina) return null;
      const liquidacion = await liquidacionDe(nomina);
      if (!liquidacion) {
        return {
          periodo,
          idNomina: nomina.id,
          sinLiquidaciones: true,
          previredEnviado: false,
          libroEnviado: false,
        };
      }
      // El Libro se declara de nuevo con cada rectificación: su envío se anota en la última.
      const [rectificacion] = rectificacionesDe(nomina.id, nominas);
      const delLibro = (rectificacion && (await liquidacionDe(rectificacion))) ?? liquidacion;
      const [previred, libro] = await Promise.all([
        this.previred.obtenerExportaciones(liquidacion.idLiquidacionPeriodo),
        this.libro.obtenerExportaciones(delLibro.idLiquidacionPeriodo),
      ]);
      // Sin el historial no se sabe si se envió: no se puede dar por pendiente.
      if (!previred.tablaDesplegada || !libro.tablaDesplegada) {
        throw new Error('Sin historial de envíos.');
      }
      return {
        periodo,
        idNomina: nomina.estado === 'reabierta' ? null : nomina.id,
        sinLiquidaciones: false,
        previredEnviado: previred.envio !== null,
        libroEnviado: libro.envio !== null,
      };
    });
    return (await Promise.all(pedidas))
      .filter((mes) => mes !== null)
      .filter((mes) => mes.periodo >= reciente || !mes.previredEnviado || !mes.libroEnviado);
  }

  private async sueldos(
    hoy: string,
    nominas: readonly NominaPeriodoResumen[],
    liquidacionDe: PedirLiquidacion,
  ): Promise<SueldosMes[]> {
    const actual = hoy.slice(0, 7);
    const reciente = moverPeriodo(actual, -MESES_SUELDOS);
    const pedidas = mesesHasta(hoy).map(async (periodo): Promise<SueldosMes | null> => {
      const nomina = nominaLegalDelMes(nominas, periodo);
      // Un mes anterior sin nómina no se reclama: puede ser previo al uso del sistema.
      if (!nomina) return periodo === actual ? { periodo, nomina: null, pagados: false } : null;
      const liquidacion = await liquidacionDe(nomina);
      const filas = liquidacion ? await this.liquidaciones.filas(nomina, liquidacion) : [];
      return {
        periodo,
        nomina: { id: nomina.id, estado: nomina.estado, fechaPago: nomina.fechaPago ?? null },
        pagados: filas.length > 0 && filas.every((fila) => fila.saldada),
      };
    });
    return (await Promise.all(pedidas))
      .filter((mes) => mes !== null)
      .filter((mes) => mes.periodo >= reciente || !mes.pagados);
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
