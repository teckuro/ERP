import { inject, Injectable } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import {
  resolverUsuarioResponsableActual,
  usuarioResponsableDisponible,
} from '../../../core/auth/auth-user-label';
import { NominaCalculoSnapshotRepository } from '../../nomina-mensual/data-access/nomina-calculo-snapshot.repository';
import type { NominaCalculoPeriodoSnapshot } from '../../nomina-mensual/models/proceso-mensual.model';
import { LiquidacionesOficialesRepository } from '../data-access/liquidaciones-oficiales.repository';
import type {
  LiquidacionesEstadoPeriodo,
  LiquidacionEmision,
  LiquidacionEmisionCanal,
  LiquidacionRevisionEvento,
  LiquidacionTrabajador,
} from '../models/liquidacion-oficial.model';
import type { LiquidacionAccionUiEstado, LiquidacionAccionUiTipo } from '../rules/liquidaciones-acciones-ui.rules';
import {
  ESTADO_DESTINO_ACCION_LOTE,
  type DatosPagoLiquidacion,
  type LiquidacionAccionLote,
  type ResultadoLoteRevision,
} from '../rules/liquidaciones-pago.rules';
import {
  cruzarPagosAnteriores,
  liquidacionPagada,
  type PagoAnterior,
} from '../rules/pago-anterior.rules';
import { buildMetadataRevisionDesdeAccion } from '../rules/liquidaciones-revision-auditoria.rules';
import {
  clasificarAdvertenciasLiquidacion,
  determinarEstadoLiquidaciones,
  obtenerMotivoNoPuedeGenerar,
} from '../rules/liquidaciones-oficiales.rules';

/** Tope de la función de la base. */
const MAXIMO_POR_LOTE = 500;

@Injectable({ providedIn: 'root' })
export class LiquidacionesOficialesService {
  private readonly liquidaciones = inject(LiquidacionesOficialesRepository);
  private readonly snapshots = inject(NominaCalculoSnapshotRepository);
  private readonly auth = inject(AuthService);

  async consultarEstadoPeriodo(periodo: string): Promise<LiquidacionesEstadoPeriodo> {
    const p = periodo.trim();
    const [snapshot, liquidacion] = await Promise.all([
      this.snapshots.obtenerSnapshotActivo(p),
      this.liquidaciones.obtenerLiquidacionPeriodo(p),
    ]);
    const trabajadores = liquidacion
      ? await this.liquidaciones.obtenerLiquidacionesTrabajadores(liquidacion.idLiquidacionPeriodo)
      : [];
    const snapshotUi = mapSnapshot(snapshot);
    const advertencias = clasificarAdvertenciasLiquidacion({
      totalAdvertenciasSnapshot: snapshot?.totalAdvertencias ?? 0,
      trabajadoresSinConceptos: 0,
      conceptosSinCodigoLre: 0,
    });

    return {
      estado: determinarEstadoLiquidaciones({ snapshot: snapshotUi, liquidacion, advertencias }),
      periodo: p,
      snapshot: snapshotUi,
      liquidacion,
      trabajadores,
      motivoNoPuedeGenerar: obtenerMotivoNoPuedeGenerar(snapshotUi, liquidacion),
      advertencias,
    };
  }

  /**
   * @deprecated Flujo activo: generador V2 paso Cierre + `NominaPeriodoService.generarLiquidacionesNomina`.
   */
  async generarLiquidaciones(periodo: string): Promise<LiquidacionesEstadoPeriodo> {
    const estado = await this.consultarEstadoPeriodo(periodo);
    if (!estado.snapshot?.idCalculoPeriodo) {
      throw new Error('No se pudo consultar una nómina mensual confirmada para este período.');
    }
    if (estado.motivoNoPuedeGenerar) {
      throw new Error(estado.motivoNoPuedeGenerar);
    }

    await this.liquidaciones.generarLiquidacionesOficiales({
      idCalculoPeriodo: estado.snapshot.idCalculoPeriodo,
      periodo: estado.periodo,
      metadata: {
        ...buildMetadataGeneracion(estado),
        ...(await this.metadataUsuarioResponsable()),
      },
    });
    return this.consultarEstadoPeriodo(estado.periodo);
  }

  /** Liquidación oficial vigente del período (o `null` si aún no se genera). */
  obtenerLiquidacionPeriodo(periodo: string) {
    return this.liquidaciones.obtenerLiquidacionPeriodo(periodo.trim());
  }

  obtenerDetalleTrabajador(idLiquidacionTrabajador: number) {
    return this.liquidaciones.obtenerDetalleTrabajador(idLiquidacionTrabajador);
  }

  obtenerConceptosTrabajadores(ids: readonly number[]) {
    return this.liquidaciones.obtenerConceptosTrabajadores(ids);
  }

  ubicarLiquidacion(idLiquidacionTrabajador: number) {
    return this.liquidaciones.ubicarLiquidacion(idLiquidacionTrabajador);
  }

  listarEmisionesTrabajador(idLiquidacionTrabajador: number): Promise<LiquidacionEmision[]> {
    return this.liquidaciones.listarEmisionesTrabajador(idLiquidacionTrabajador);
  }

  listarEventosRevisionTrabajador(
    idLiquidacionTrabajador: number,
  ): Promise<LiquidacionRevisionEvento[]> {
    return this.liquidaciones.listarEventosRevisionTrabajador(idLiquidacionTrabajador);
  }

  consultarHistorialRevisionTrabajador(idLiquidacionTrabajador: number) {
    return Promise.all([
      this.listarEventosRevisionTrabajador(idLiquidacionTrabajador),
      this.listarEmisionesTrabajador(idLiquidacionTrabajador),
    ]).then(([eventos, emisiones]) => ({ eventos, emisiones }));
  }

  listarEventosRevisionPeriodo(idLiquidacionPeriodo: number): Promise<LiquidacionRevisionEvento[]> {
    return this.liquidaciones.listarEventosRevisionPeriodo(idLiquidacionPeriodo);
  }

  listarEmisionesPeriodo(idLiquidacionPeriodo: number): Promise<LiquidacionEmision[]> {
    return this.liquidaciones.listarEmisionesPeriodo(idLiquidacionPeriodo);
  }

  consultarHistorialRevisionPeriodo(idLiquidacionPeriodo: number) {
    return Promise.all([
      this.listarEventosRevisionPeriodo(idLiquidacionPeriodo),
      this.listarEmisionesPeriodo(idLiquidacionPeriodo),
      this.listarTrabajadoresLiquidacion(idLiquidacionPeriodo),
    ]).then(([eventos, emisiones, trabajadores]) => ({ eventos, emisiones, trabajadores }));
  }

  listarTrabajadoresLiquidacion(idLiquidacionPeriodo: number): Promise<LiquidacionTrabajador[]> {
    return this.liquidaciones.obtenerLiquidacionesTrabajadores(idLiquidacionPeriodo);
  }

  guardarEstadoRevisionTrabajador(
    idLiquidacionTrabajador: number,
    estadoRevision: LiquidacionAccionUiEstado,
    accion: LiquidacionAccionUiTipo,
    pago?: DatosPagoLiquidacion,
  ): Promise<LiquidacionTrabajador> {
    return this.guardarEstadoRevisionTrabajadorConAuditoria(
      idLiquidacionTrabajador,
      estadoRevision,
      accion,
      pago,
    );
  }

  /** Pagos hechos con versiones anteriores a `version`, por liquidación. */
  async listarPagosAnteriores(
    trabajadores: readonly LiquidacionTrabajador[],
    version: number,
    versiones: readonly { idLiquidacionPeriodo: number; version: number }[],
  ): Promise<ReadonlyMap<number, PagoAnterior>> {
    const anteriores = versiones.filter((v) => v.version < version);
    if (!anteriores.length || trabajadores.every(liquidacionPagada)) return new Map();
    return cruzarPagosAnteriores(
      trabajadores,
      await Promise.all(
        anteriores.map(async (v) => ({
          version: v.version,
          trabajadores: await this.listarTrabajadoresLiquidacion(v.idLiquidacionPeriodo),
        })),
      ),
    );
  }

  listarConPagoPrevio(ids: readonly number[]): Promise<number[]> {
    return this.liquidaciones.listarConPagoPrevio(ids);
  }

  /** LIQ-PAGO-01: autoriza o registra el pago de varias liquidaciones, hasta 500 por llamada. */
  async aplicarAccionLote(
    ids: readonly number[],
    accion: LiquidacionAccionLote,
    pago?: DatosPagoLiquidacion,
  ): Promise<ResultadoLoteRevision> {
    const total: ResultadoLoteRevision = { aceptadas: [], rechazadas: [] };
    for (let i = 0; i < ids.length; i += MAXIMO_POR_LOTE) {
      const { aceptadas, rechazadas } = await this.liquidaciones.actualizarEstadoRevisionLote(
        ids.slice(i, i + MAXIMO_POR_LOTE),
        ESTADO_DESTINO_ACCION_LOTE[accion],
        accion,
        pago,
      );
      total.aceptadas.push(...aceptadas);
      total.rechazadas.push(...rechazadas);
    }
    return total;
  }

  private async guardarEstadoRevisionTrabajadorConAuditoria(
    idLiquidacionTrabajador: number,
    estadoRevision: LiquidacionAccionUiEstado,
    accion: LiquidacionAccionUiTipo,
    pago?: DatosPagoLiquidacion,
  ): Promise<LiquidacionTrabajador> {
    const metadataFallback = await this.metadataRevisionFallback(accion);
    return this.liquidaciones.actualizarEstadoRevisionTrabajador(
      idLiquidacionTrabajador,
      estadoRevision,
      accion,
      metadataFallback,
      pago,
    );
  }

  private async metadataRevisionFallback(
    accion: LiquidacionAccionUiTipo,
  ): Promise<Record<string, unknown> | undefined> {
    const user = this.auth.currentUser() ?? (await this.auth.getSession())?.user ?? null;
    const usuario = resolverUsuarioResponsableActual(user);
    if (!usuarioResponsableDisponible(usuario) || !usuario.nombre.trim()) return undefined;
    return buildMetadataRevisionDesdeAccion(accion, usuario);
  }

  async registrarEmisionLiquidacionTrabajador(
    idLiquidacionTrabajador: number,
    canal: LiquidacionEmisionCanal,
  ): Promise<LiquidacionEmision> {
    const metadata = await this.metadataUsuarioResponsable();
    return this.liquidaciones.emitirLiquidacionTrabajador(idLiquidacionTrabajador, canal, metadata);
  }

  private async metadataUsuarioResponsable(): Promise<Record<string, unknown>> {
    const user = this.auth.currentUser() ?? (await this.auth.getSession())?.user ?? null;
    const usuario = resolverUsuarioResponsableActual(user);
    return usuarioResponsableDisponible(usuario) ? { usuarioResponsable: usuario } : {};
  }
}

function mapSnapshot(snapshot: NominaCalculoPeriodoSnapshot | null): LiquidacionesEstadoPeriodo['snapshot'] {
  if (!snapshot?.idCalculoPeriodo) return null;
  return {
    idCalculoPeriodo: snapshot.idCalculoPeriodo,
    totalTrabajadores: snapshot.totalTrabajadores,
    totalHaberes: snapshot.totalHaberes,
    totalDescuentos: snapshot.totalDescuentos,
    totalLiquido: snapshot.totalLiquido,
    totalAdvertencias: snapshot.totalAdvertencias,
    versionMotor: snapshot.versionMotor,
    hashSnapshot: snapshot.hashSnapshot,
    aprobadoOperativamente: snapshot.aprobacionOperativa?.estado === 'aprobado_operativamente',
    cerradoOperativamente: snapshot.cierreOperativo?.estado === 'cerrado_operativamente',
  };
}

function buildMetadataGeneracion(estado: LiquidacionesEstadoPeriodo): Record<string, unknown> {
  return {
    periodo: estado.periodo,
    idCalculoPeriodo: estado.snapshot?.idCalculoPeriodo ?? null,
    totalTrabajadoresSnapshot: estado.snapshot?.totalTrabajadores ?? 0,
    versionMotor: estado.snapshot?.versionMotor ?? null,
    hashSnapshot: estado.snapshot?.hashSnapshot ?? null,
    notaAlcance: 'Generación interna desde nómina mensual confirmada. Sin recalculo ni salidas legales.',
  };
}
