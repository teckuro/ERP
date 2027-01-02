import { computed, inject, Injectable, signal } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import { ErpPermisosRemuneracionesService } from '../../../core/auth/erp-permisos-remuneraciones.service';
import { CambiosMesService } from '../../../core/services/cambios-mes.service';
import {
  etiquetaPeriodoDesdeYm,
  PeriodoActivoService,
} from '../../../core/services/periodo-activo.service';
import { PlanEmpresaStore } from '../../../core/plan-empresa/plan-empresa.store';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import { rectificacionesDe } from '../../lre/rules/lre-rectificaciones.rules';
import { LreExportService } from '../../lre/services/lre-export.service';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { NovedadesMensualesService } from '../../nomina-mensual/novedades/services/novedades-mensuales.service';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { DatosEmpresaParametrosService } from '../../parametros-generales/services/datos-empresa-parametros.service';
import { PreviredExportService } from '../../previred/services/previred-export.service';
import type { AvanceMes, EntradaAvanceMes, IdEtapaMes } from '../models/avance-mes.model';
import {
  construirAvanceMes,
  contarLicenciasDelPeriodo,
  nominaLegalDelMes,
} from '../rules/avance-mes.rules';
import { parametrosDelMes } from '../rules/parametros-del-mes.rules';
import { LiquidacionesMesService } from './liquidaciones-mes.service';

/** Al pasar de una pantalla a otra se reusa la consulta, salvo que alguien haya guardado algo. */
const VIGENCIA_MS = 60_000;

interface Consulta {
  clave: string;
  version: number;
  en: number;
  /** Alguna fuente no respondió: la próxima pantalla lo vuelve a intentar. */
  incompleta: boolean;
  avance: AvanceMes;
}

/** Avance del mes activo: se consulta una vez y lo usan Resumen y sus pendientes. */
@Injectable({ providedIn: 'root' })
export class AvanceMesService {
  private readonly auth = inject(AuthService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly cambios = inject(CambiosMesService);
  private readonly parametros = inject(DatosEmpresaParametrosService);
  private readonly novedades = inject(NovedadesMensualesService);
  private readonly licencias = inject(LicenciasMedicasService);
  private readonly nominas = inject(NominaPeriodoService);
  private readonly liquidaciones = inject(LiquidacionesMesService);
  private readonly previred = inject(PreviredExportService);
  private readonly libro = inject(LreExportService);
  private readonly plan = inject(PlanEmpresaStore);

  /** Persona y mes: lo de otra sesión o de otro mes nunca se muestra. */
  readonly clave = computed(
    () => `${this.auth.currentUser()?.id ?? ''}|${this.periodoActivo.periodoYm()}`,
  );
  private readonly consulta = signal<Consulta | null>(null);
  private enCurso: { clave: string; version: number; promesa: Promise<void> } | null = null;

  /** `null` mientras se consulta un mes por primera vez. */
  readonly avance = computed(() => {
    const consulta = this.consulta();
    return consulta?.clave === this.clave() ? consulta.avance : null;
  });

  /** Consulta el mes activo si lo que hay es de otro mes, quedó viejo o alguien guardó algo. */
  asegurar(vigenciaMs = VIGENCIA_MS): Promise<void> {
    const clave = this.clave();
    const version = this.cambios.version();
    const actual = this.consulta();
    const sirve =
      actual?.clave === clave &&
      actual.version === version &&
      !actual.incompleta &&
      Date.now() - actual.en < vigenciaMs;
    if (sirve) {
      // Se volvió a este mes antes de que respondiera otro: esa respuesta ya no debe reemplazarlo.
      this.enCurso = null;
      return Promise.resolve();
    }
    if (this.enCurso?.clave === clave && this.enCurso.version === version) {
      return this.enCurso.promesa;
    }
    const pedido = { clave, version, promesa: Promise.resolve() };
    pedido.promesa = this.consultar(this.periodoActivo.periodoYm())
      .then(({ avance, incompleta }) => {
        // Otra consulta más nueva la reemplazó: esta ya no vale.
        if (this.enCurso !== pedido) return;
        this.consulta.set({ clave, version, en: Date.now(), incompleta, avance });
      })
      .finally(() => {
        if (this.enCurso === pedido) this.enCurso = null;
      });
    this.enCurso = pedido;
    return pedido.promesa;
  }

  /**
   * Avance de un mes cualquiera: Resumen muestra siempre lo pendiente de hoy, aunque la cabecera esté
   * en otro mes. Si es el mes activo comparte la misma consulta.
   */
  async delMes(periodo: string, vigenciaMs?: number): Promise<AvanceMes | null> {
    if (periodo !== this.periodoActivo.periodoYm()) return (await this.consultar(periodo)).avance;
    const clave = this.clave();
    await this.asegurar(vigenciaMs);
    const consulta = this.consulta();
    return consulta?.clave === clave ? consulta.avance : (await this.consultar(periodo)).avance;
  }

  private async consultar(periodo: string): Promise<{ avance: AvanceMes; incompleta: boolean }> {
    let incompleta = false;
    /** Sin «Ver» no se pide; si falla, esa etapa queda sin datos y las demás siguen. */
    const leer = async <T>(puede: boolean, pedir: () => Promise<T>): Promise<T | null> => {
      if (!puede) return null;
      try {
        return await pedir();
      } catch {
        incompleta = true;
        return null;
      }
    };

    await leer(true, () => this.permisos.asegurarPermisosPerfil());
    // Sin el perfil no se sabe qué puede ver: queda sin datos, no «Sin acceso», y se reintenta.
    const perfilFallo = this.permisos.errorCarga();
    if (perfilFallo) incompleta = true;
    const ver = this.permisos.permisosModulos();
    const nominas = leer(ver.nominas.ver, () => this.nominas.listarResumenes());
    const legal = nominas.then((lista) => lista && nominaLegalDelMes(lista, periodo));
    const [parametros, movimientos, licenciasPorRevisar, resumenes, salidas] = await Promise.all([
      leer(ver.parametros.ver, async () =>
        parametrosDelMes(await this.parametros.cargarEstado(periodo)),
      ),
      leer(ver.movimientos.ver, async () => {
        const vigentes = (await this.novedades.listarNovedadesPeriodo(periodo)).filter(
          ({ estado }) => estado !== 'anulada' && estado !== 'rechazada',
        );
        return {
          registrados: vigentes.length,
          porAutorizar: vigentes.filter(({ estado }) => estado === 'pendiente_revision').length,
        };
      }),
      leer(ver.licencias.ver, async () =>
        contarLicenciasDelPeriodo(
          await this.licencias.listar({ estado: 'pendiente_revision' }),
          periodo,
        ),
      ),
      nominas,
      legal.then(async (nomina) =>
        nomina && ver.liquidaciones.ver
          ? this.salidas(nomina, rectificacionesDe(nomina.id, (await nominas) ?? [])[0], leer)
          : { liquidaciones: null, declaraciones: null },
      ),
    ]);

    const sinVer: IdEtapaMes[] = [
      ...(ver.parametros.ver ? [] : (['parametros'] as const)),
      ...(ver.movimientos.ver ? [] : (['movimientos'] as const)),
      ...(ver.nominas.ver ? [] : (['nomina'] as const)),
      ...(ver.liquidaciones.ver ? [] : (['liquidaciones', 'pagos', 'declaraciones'] as const)),
    ];
    const avance = construirAvanceMes({
      periodoYm: periodo,
      etiquetaMes: etiquetaPeriodoDesdeYm(periodo).toLowerCase(),
      parametros,
      movimientos,
      licenciasPorRevisar,
      nominas: resumenes,
      ...salidas,
      sinAcceso: perfilFallo ? [] : sinVer,
      sinPagos: !this.plan.incluye('pagos'),
      sinVerLicencias: !perfilFallo && !ver.licencias.ver,
    });
    return { avance, incompleta };
  }

  /** Lo que nace de las liquidaciones: autorizar, pagar y declarar. */
  private async salidas(
    nomina: NominaPeriodoResumen,
    rectificacion: NominaPeriodoResumen | undefined,
    leer: <T>(puede: boolean, pedir: () => Promise<T>) => Promise<T | null>,
  ): Promise<Pick<EntradaAvanceMes, 'liquidaciones' | 'declaraciones'>> {
    const vigente = await leer(true, () => this.liquidaciones.vigente(nomina));
    if (!vigente) return { liquidaciones: null, declaraciones: null };
    const id = vigente.idLiquidacionPeriodo;
    const [liquidaciones, declaraciones] = await Promise.all([
      leer(true, async () => {
        const filas = await this.liquidaciones.filas(nomina, vigente);
        const pendientes = filas.filter((fila) => !fila.saldada);
        return {
          generadas: filas.length,
          porAutorizar: pendientes.filter(({ estado }) => estado === 'autorizar').length,
          porRectificar: pendientes.filter(({ estado }) => estado === 'rectificar').length,
          porPagar: pendientes.length,
        };
      }),
      leer(true, async () => {
        // El Libro se declara de nuevo con cada rectificación: su envío se anota en la última.
        const delLibro = rectificacion && (await this.liquidaciones.vigente(rectificacion));
        const [previred, libro] = await Promise.all([
          this.previred.obtenerExportaciones(id),
          this.libro.obtenerExportaciones(delLibro?.idLiquidacionPeriodo ?? id),
        ]);
        // Sin el historial no se sabe si se envió: no se puede dar por pendiente.
        if (!previred.tablaDesplegada || !libro.tablaDesplegada) return null;
        return { previred: previred.envio !== null, libro: libro.envio !== null };
      }),
    ]);
    return { liquidaciones, declaraciones };
  }
}
