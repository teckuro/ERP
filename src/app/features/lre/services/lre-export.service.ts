import { inject, Injectable } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import {
  resolverUsuarioResponsableActual,
  usuarioResponsableDisponible,
} from '../../../core/auth/auth-user-label';
import { LiquidacionesOficialesRepository } from '../../liquidaciones-oficiales/data-access/liquidaciones-oficiales.repository';
import { nominasConLiquidacionesDisponibles } from '../../nomina-mensual/rules/nomina-liquidaciones-internas-ui.rules';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { RentaImponibleMesAnteriorService } from '../../nomina-mensual/services/renta-imponible-mes-anterior.service';
import { diasEnMes } from '../../nomina-mensual/rules/proceso-mensual-motor-entradas.rules';
import { VacacionesRepository } from '../../vacaciones/data-access/vacaciones.repository';
import { ParametrosGeneralesService } from '../../parametros-generales/services/parametros-generales.service';
import {
  COLUMNAS_FICHA_LRE,
  LreExportRepository,
  type LreFichaTrabajadorRow,
} from '../data-access/lre-export.repository';
import { DatosCierreRepository } from '../../remuneraciones-salidas/data-access/datos-cierre.repository';
import {
  aplicarFichasCongeladas,
  type FichaCongelada,
} from '../../remuneraciones-salidas/rules/ficha-congelada.rules';
import { NovedadesMensualesRepository } from '../../nomina-mensual/novedades/data-access/novedades-mensuales.repository';
import { PreviredExportRepository } from '../../previred/data-access/previred-export.repository';
import {
  NOVEDADES_APROBADAS,
  parametrosLicenciaPrevired,
  resolverMovimientoPersonalPrevired,
} from '../../previred/rules/previred-movimiento-personal.rules';
import { claveTrabajadorPrevired } from '../../previred/rules/previred-trabajador-datos.rules';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import type {
  LiquidacionConcepto,
  LiquidacionTrabajador,
} from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import {
  construirIdentificacionLre,
  diasVacacionesPorContrato,
  type LreDatosEmpresa,
  type LreIdentificacionTrabajador,
} from '../rules/lre-identificacion.rules';
import type {
  LreBorradorExport,
  LreCanalExportacion,
  LreExportacionRegistro,
} from '../models/lre-export.model';
import {
  normalizarEnvio,
  type EnvioDeclaracion,
  type ExportacionesLiquidacion,
} from '../../remuneraciones-salidas/rules/envio-declaracion.rules';
import { conCodigoLreVigente } from '../rules/concepto-lre-resolucion.rules';
import {
  rectificacionesDe,
  unirRectificaciones,
  type DetalleLibro,
} from '../rules/lre-rectificaciones.rules';
import { informaReformaLre } from '../rules/lre-columnas-oficiales';
import { construirBorradorLre } from '../rules/lre-export.rules';
import { LRE_FORMATO_DT_V1 } from '../rules/lre-formato-dt.rules';
import { LRE_FORMATO_OFICIAL_DT } from '../rules/lre-formato-oficial.rules';

@Injectable({ providedIn: 'root' })
export class LreExportService {
  private readonly liquidaciones = inject(LiquidacionesOficialesRepository);
  private readonly nominaService = inject(NominaPeriodoService);
  private readonly lreRepo = inject(LreExportRepository);
  private readonly auth = inject(AuthService);
  private readonly previredRepo = inject(PreviredExportRepository);
  private readonly novedadesRepo = inject(NovedadesMensualesRepository);
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly rentasAnteriores = inject(RentaImponibleMesAnteriorService);
  private readonly parametrosGenerales = inject(ParametrosGeneralesService);
  private readonly vacacionesRepo = inject(VacacionesRepository);
  private readonly datosCierre = inject(DatosCierreRepository);

  async listarNominasExportables(): Promise<NominaPeriodoResumen[]> {
    const resumenes = await this.nominaService.listarResumenes();
    return nominasConLiquidacionesDisponibles(resumenes);
  }

  /**
   * Libro del mes completo: la nómina con sus rectificaciones, se pida desde una u otra. La descarga
   * y el envío se anotan en la última rectificación, para que el Libro vuelva a quedar pendiente.
   */
  async construirBorradorDesdeNomina(nominaPeriodoId: string): Promise<LreBorradorExport | null> {
    const elegida = await this.nominaService.obtenerCabeceraNomina(nominaPeriodoId);
    if (!elegida?.evidenciaCalculo?.idCalculoPeriodo) return null;

    const nominas = await this.nominaService.listarResumenes();
    const nomina =
      elegida.naturaleza === 'rectificacion'
        ? (nominas.find((n) => n.id === elegida.nominaOrigenId) ?? elegida)
        : elegida;
    const original = await this.leerLiquidaciones(nomina);
    if (!original) return null;

    const nominasRectificacion =
      nomina.naturaleza === 'liquidacion_legal' ? rectificacionesDe(nomina.id, nominas) : [];
    const leidas = await Promise.all(
      nominasRectificacion.map(async (n) => {
        const leida = await this.leerLiquidaciones(n);
        return leida && { ...leida, nomina: n };
      }),
    );
    const rectificaciones = leidas.filter((r) => r != null);
    // Sin una de ellas el Libro saldría con montos que ya no valen.
    if (rectificaciones.length < leidas.length) return null;

    const detalles = unirRectificaciones(
      original.detalles,
      await Promise.all(
        rectificaciones.map(async (r) => ({
          idNomina: r.nomina.id,
          idsPersona: await this.personasRectificadas(
            r.nomina.id,
            r.detalles,
            rectificaciones.length,
          ),
          detalles: r.detalles,
        })),
      ),
    );
    const identificaciones = await this.construirIdentificaciones(nomina.id, nomina, detalles);
    const ultima = rectificaciones[0] ?? { ...original, nomina };

    return construirBorradorLre({
      periodo: nomina.periodo,
      empresaNombre: nomina.empresaNombre,
      idNominaPeriodo: ultima.nomina.id,
      idLiquidacionPeriodo: ultima.liquidacion.idLiquidacionPeriodo,
      versionLiquidacion: ultima.liquidacion.version,
      trabajadores: detalles.map((fila, i) => ({
        ...fila,
        identificacion: identificaciones[i],
        rectificado: fila.idNominaRectificacion != null,
      })),
    });
  }

  private async leerLiquidaciones({
    periodo,
    evidenciaCalculo,
  }: Pick<NominaPeriodoResumen, 'periodo' | 'evidenciaCalculo'>) {
    if (!evidenciaCalculo?.idCalculoPeriodo) return null;
    const liquidacion = await this.liquidaciones.obtenerLiquidacionPeriodo(
      periodo,
      evidenciaCalculo.idCalculoPeriodo,
    );
    if (!liquidacion) return null;
    const trabajadores = await this.liquidaciones.obtenerLiquidacionesTrabajadores(
      liquidacion.idLiquidacionPeriodo,
    );
    return { liquidacion, detalles: await this.conConceptos(trabajadores) };
  }

  /**
   * Con varias rectificaciones importa también quien volvió a quedar igual que en la original: no
   * tiene liquidación en la última, pero la anterior ya no vale para esa persona.
   */
  private async personasRectificadas(
    idNomina: string,
    detalles: readonly { trabajador: LiquidacionTrabajador }[],
    totalRectificaciones: number,
  ): Promise<ReadonlySet<number>> {
    const ids = detalles.flatMap((d) => d.trabajador.idPersona ?? []);
    if (totalRectificaciones < 2) return new Set(ids);
    const nomina = await this.nominaService.obtenerNomina(idNomina);
    return new Set([...ids, ...(nomina?.trabajadorIds ?? []).map(Number)]);
  }

  /** Conceptos de cada liquidación, con el código del Libro que hoy tiene el catálogo. */
  async conConceptos(
    trabajadores: readonly LiquidacionTrabajador[],
  ): Promise<{ trabajador: LiquidacionTrabajador; conceptos: LiquidacionConcepto[] }[]> {
    const porTrabajador = await this.liquidaciones.obtenerConceptosTrabajadores(
      trabajadores.map((trabajador) => trabajador.idLiquidacionTrabajador),
    );
    const sinCodigo = [...porTrabajador.values()]
      .flat()
      .flatMap((c) => (!c.codigoLre?.trim() && c.idConcepto != null ? [c.idConcepto] : []));
    const codigos = await this.lreRepo.obtenerCodigosVigentes(sinCodigo);
    return trabajadores.map((trabajador) => ({
      trabajador,
      conceptos: conCodigoLreVigente(
        porTrabajador.get(trabajador.idLiquidacionTrabajador) ?? [],
        codigos,
      ),
    }));
  }

  /**
   * Columnas 11xx: ficha con que se calculó la nómina (o la de hoy, si no la guardó), causal de término y ex caja IPS
   * del contrato, comuna de la empresa, CCAF y mutual del período, y días de licencia y
   * ausencia aprobados en Movimientos, y días de vacaciones tomados en el mes. Desde la reforma, además las condiciones del contrato y,
   * con licencia, la renta del mes anterior.
   */
  private async construirIdentificaciones(
    idNominaPeriodo: string,
    { periodo, naturaleza }: Pick<NominaPeriodoResumen, 'periodo' | 'naturaleza'>,
    detalles: readonly DetalleLibro[],
  ): Promise<(LreIdentificacionTrabajador | null)[]> {
    const idsPersona = detalles
      .map((d) => d.trabajador.idPersona)
      .filter((id): id is number => id != null);
    const empresaActiva = await this.empresaActiva.asegurarCargada().catch(() => null);
    const [vivas, congeladas] = await Promise.all([
      this.lreRepo.obtenerDatosIdentificacion(idsPersona),
      this.leerFichasCierre(idNominaPeriodo, detalles),
    ]);
    const fichas = aplicarFichasCongeladas(vivas, congeladas, COLUMNAS_FICHA_LRE);
    const cargasVivas = await this.datosCierre.leerCargasPorPersona(
      idsPersona.filter((id) => !congeladas.has(id)),
    );
    const cargasDe = (idPersona: number | null) =>
      idPersona == null
        ? undefined
        : (congeladas.get(idPersona) ?? cargasVivas.get(idPersona));
    const contratoDe = (d: (typeof detalles)[number]) =>
      buscarFicha(fichas, d.trabajador.idPersona, d.trabajador.idContrato)?.id_contrato ?? d.trabajador.idContrato;
    const idsContrato = detalles.map(contratoDe).filter((id): id is number => id != null);
    const [terminoEIps, comuna, parametros, novedades, vacaciones] = await Promise.all([
      this.lreRepo.obtenerTerminoEIps(idsContrato, periodo),
      empresaActiva ? this.lreRepo.obtenerComunaEmpresa(empresaActiva.idEmpresa) : Promise.resolve(null),
      this.previredRepo.obtenerParametrosEmpresaPrevired(periodo),
      this.novedadesRepo.listarPorPeriodo(periodo),
      this.leerDiasVacaciones(periodo),
    ]);
    const diasLicenciaDe = (idPersona: number | null) =>
      resolverMovimientoPersonalPrevired(novedades.filter((n) => n.idPersona === idPersona))
        .diasLicencia;
    const conReforma = informaReformaLre(periodo);
    const soloDiferencias = naturaleza !== 'liquidacion_legal';
    const conLicencia = conReforma && !soloDiferencias ? idsPersona.filter((id) => diasLicenciaDe(id) > 0) : [];
    const [condiciones, rentas, parametrosPeriodo] = await Promise.all([
      conReforma
        ? this.previredRepo.obtenerTrabajadoresEnriquecidos(idsPersona, new Map(), congeladas)
        : null,
      this.rentasAnteriores.obtener(periodo, conLicencia),
      conLicencia.length > 0
        ? this.parametrosGenerales.obtenerUltimoHastaPeriodo(periodo, { enriquecer: false })
        : null,
    ]);
    const empresa: LreDatosEmpresa = {
      comuna,
      codigoCcafPrevired: parametros.codigoCcaf,
      codigoMutualPrevired: parametros.codigoMutual,
      topeImponible: parametrosLicenciaPrevired(parametrosPeriodo, naturaleza).topeImponible,
    };

    return detalles.map((detalle) => {
      const { trabajador, conceptos } = detalle;
      const ficha = buscarFicha(fichas, trabajador.idPersona, trabajador.idContrato);
      const idContrato = contratoDe(detalle);
      const idContratoLiquidado = trabajador.idContrato ?? idContrato;
      const contrato = idContrato != null ? terminoEIps.get(idContrato) : undefined;
      const novedadesPersona = novedades.filter((n) => n.idPersona === trabajador.idPersona);
      const diasAusencia = novedadesPersona
        .filter((n) => n.categoria === 'ausencia_descuento_tiempo' && NOVEDADES_APROBADAS.has(n.estado))
        .reduce((acc, n) => acc + Math.max(0, Number(n.cantidad ?? 0)), 0);
      const idPersona = trabajador.idPersona;
      const condicion =
        idPersona == null
          ? undefined
          : (condiciones?.porClave.get(claveTrabajadorPrevired(idPersona, trabajador.idContrato)) ??
            condiciones?.porPersona.get(idPersona));
      const codigosConMonto = new Set(
        conceptos
          .filter((c) => c.monto !== 0 && c.codigoLre?.trim())
          .map((c) => c.codigoLre!.trim()),
      );
      return construirIdentificacionLre({
        periodo,
        empresa,
        codigosConMonto,
        soloDiferencias,
        trabajador: {
          rut: trabajador.rut,
          fechaIngreso: ficha?.fingreso ?? trabajador.fechaIngreso,
          fechaRetiro: ficha?.fretiro ?? null,
          tipoPrevision: ficha?.tipo_prevision ?? null,
          regimenPrevisionalNombre: ficha?.regimen_previsional_nombre ?? null,
          afpNombre: ficha?.afp_nombre ?? null,
          saludTipo: ficha?.salud_tipo ?? null,
          saludNombre: ficha?.salud_nombre_full ?? null,
          seguroCesantia: ficha?.seguro_cesantia ?? null,
          cargas: ficha?.cargas ?? null,
          cargasMaternales: cargasDe(idPersona)?.cargasMaternales,
          cargasInvalidas: cargasDe(idPersona)?.cargasInvalidas,
          tramoAsignacionFamiliar: cargasDe(idPersona)?.tramoAsignacionFamiliar ?? null,
          tipoJornadaNombre: ficha?.tipo_jornada_nombre ?? null,
          excluidoLimiteJornada: contrato?.excluidoLimiteJornada ?? false,
          tipoTrabajadorNombre: ficha?.tipo_trabajador_nombre ?? null,
          diasTrabajados: trabajador.diasTrabajados,
          diasLicencia: diasLicenciaDe(idPersona),
          diasAusencia,
          diasVacaciones:
            vacaciones === null
              ? null
              : ((idContratoLiquidado == null ? 0 : vacaciones.get(idContratoLiquidado)) ?? 0),
          causalTerminoLre: contrato?.causalTerminoLre ?? null,
          exCajaNombre: contrato?.exCajaNombre ?? null,
          regimenExCajaNombre: contrato?.regimenExCajaNombre ?? null,
          fechaNacimiento: condicion?.fechaNacimiento ?? null,
          pensionado: condicion?.pensionado,
          pensionadoInvalidezParcial: condicion?.pensionadoInvalidezParcial,
          pensionadoInvalidezTotal: condicion?.pensionadoInvalidezTotal,
          exentoAfp:
            condicion?.exentoCotizacionPension === true &&
            !conceptos.some((c) => c.codigoLre?.trim() === '3141' && c.monto > 0),
          tecnicoExtranjeroExento:
            condicion?.tecnicoExtranjeroExento === true &&
            !conceptos.some(
              (c) => ['3141', '3143', '3144'].includes(c.codigoLre?.trim() ?? '') && c.monto > 0,
            ),
          rentaImponibleMesAnterior: idPersona == null ? null : (rentas.get(idPersona) ?? null),
          baseImponible: Math.round(Number(trabajador.baseImponible ?? 0)),
        },
      });
    });
  }

  /** Ficha con que se calculó lo que se declara: la de la rectificación, para quien la tiene. */
  private async leerFichasCierre(
    idNominaPeriodo: string,
    detalles: readonly DetalleLibro[],
  ): Promise<Map<number, FichaCongelada>> {
    const idsRectificacion = [...new Set(detalles.flatMap((d) => d.idNominaRectificacion ?? []))];
    const [fichas, ...rectificadas] = await Promise.all(
      [idNominaPeriodo, ...idsRectificacion].map((id) => this.datosCierre.leerFichas(id)),
    );
    const porNomina = new Map(idsRectificacion.map((id, i) => [id, rectificadas[i]]));
    const resultado = new Map(fichas);
    for (const { trabajador, idNominaRectificacion } of detalles) {
      const { idPersona } = trabajador;
      if (idPersona == null || idNominaRectificacion == null) continue;
      const ficha = porNomina.get(idNominaRectificacion)?.get(idPersona);
      if (ficha) resultado.set(idPersona, ficha);
    }
    return resultado;
  }

  /** `null` si no se pudieron leer: el Libro sigue y avisa que 1117 va en 0. */
  private async leerDiasVacaciones(periodo: string): Promise<Map<number, number> | null> {
    const mes = periodo.slice(0, 7);
    try {
      return diasVacacionesPorContrato(
        await this.vacacionesRepo.listarDiasPorMes(`${mes}-01`, `${mes}-${diasEnMes(mes)}`),
      );
    } catch {
      return null;
    }
  }

  obtenerExportaciones(
    idLiquidacionPeriodo: number,
  ): Promise<ExportacionesLiquidacion<LreExportacionRegistro>> {
    return this.lreRepo.obtenerExportaciones(idLiquidacionPeriodo);
  }

  /** Cuáles de estas liquidaciones ya se enviaron, en una sola lectura. */
  listarEnviadas(ids: readonly number[]): Promise<ReadonlySet<number> | null> {
    return this.lreRepo.listarEnviadas(ids);
  }

  /** Deja constancia del envío que la persona hizo en Mi DT. */
  registrarEnvio(
    borrador: LreBorradorExport,
    envio: EnvioDeclaracion,
  ): Promise<LreExportacionRegistro> {
    return this.registrarDescarga(borrador, 'formato_oficial_dt', normalizarEnvio(envio));
  }

  async registrarDescarga(
    borrador: LreBorradorExport,
    canal: LreCanalExportacion,
    envio?: EnvioDeclaracion,
  ): Promise<LreExportacionRegistro> {
    const metadata = await this.metadataUsuarioResponsable();
    const formatoArchivo =
      canal === 'formato_oficial_dt'
        ? LRE_FORMATO_OFICIAL_DT
        : canal === 'formato_dt_v1'
          ? LRE_FORMATO_DT_V1
          : 'csv_borrador';
    return this.lreRepo.registrarExportacion({
      idLiquidacionPeriodo: borrador.idLiquidacionPeriodo,
      idNominaPeriodo: borrador.idNominaPeriodo,
      totalLineas: borrador.lineas.length,
      totalTrabajadores: borrador.totalTrabajadores,
      conceptosSinCodigo: borrador.conceptosSinCodigoLre,
      canal,
      metadata: {
        ...metadata,
        listoParaEnvio: borrador.listoParaEnvio,
        versionLiquidacion: borrador.versionLiquidacion,
        formatoArchivo,
        ...(envio ? { envio } : {}),
      },
    });
  }

  /** RUT de la empresa para el nombre del archivo, aunque el documento de liquidación lo oculte. */
  async obtenerRutEmpleador(): Promise<string | null> {
    const empresa = await this.empresaActiva.asegurarCargada();
    return empresa?.rut ? `${empresa.rut.replace(/\D/g, '')}-${empresa.dv}` : null;
  }

  private async metadataUsuarioResponsable(): Promise<Record<string, unknown>> {
    const user = this.auth.currentUser() ?? (await this.auth.getSession())?.user ?? null;
    const usuario = resolverUsuarioResponsableActual(user);
    return usuarioResponsableDisponible(usuario) ? { usuarioResponsable: usuario } : {};
  }
}

function buscarFicha(
  fichas: readonly LreFichaTrabajadorRow[],
  idPersona: number | null,
  idContrato: number | null,
): LreFichaTrabajadorRow | null {
  if (idPersona == null) return null;
  return (
    fichas.find((f) => f.id_persona === idPersona && idContrato != null && f.id_contrato === idContrato)
    ?? fichas.find((f) => f.id_persona === idPersona)
    ?? null
  );
}
