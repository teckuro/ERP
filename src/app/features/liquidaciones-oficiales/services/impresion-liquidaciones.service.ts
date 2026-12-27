import { inject, Injectable } from '@angular/core';

import { mensajeErrorParaUsuario } from '../../../core/errors/erp-supabase-user-message';
import { DocumentoLiquidacionService } from '../../../core/services/documento-liquidacion.service';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import {
  buildLiquidacionDocumentoSheetFromCalculada,
  type LiquidacionDocumentoSheetPresentacionVm,
} from '../../../shared/components/documento-liquidacion-sheet';
import type { EmpleadoFichaDetalle } from '../../empleados/models/empleado-listado.model';
import { EmpleadosService } from '../../empleados/services/empleados.service';
import { EmpresasService } from '../../empresas/services/empresas.service';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { ParametrosGeneralesService } from '../../parametros-generales/services/parametros-generales.service';
import type { LiquidacionFila } from '../models/liquidacion-vista.model';
import {
  mapDocumentoExtrasDesdeLiquidacionOficial,
  mapLiquidacionOficialAPreview,
} from '../rules/liquidaciones-preview.mapper';
import { LiquidacionesOficialesService } from './liquidaciones-oficiales.service';

export interface HojaLiquidacion {
  id: number;
  vista: LiquidacionDocumentoSheetPresentacionVm;
  borrador: boolean;
}

export interface ResultadoImpresion {
  hojas: HojaLiquidacion[];
  /** Quedaron fuera porque no se pudo registrar su emisión o no tienen detalle. */
  fallos: { nombre: string; motivo: string }[];
}

const EN_PARALELO = 4;

/** Registra la emisión de cada liquidación y arma las hojas que se van a imprimir. */
@Injectable({ providedIn: 'root' })
export class ImpresionLiquidacionesService {
  private readonly liquidaciones = inject(LiquidacionesOficialesService);
  private readonly documento = inject(DocumentoLiquidacionService);
  private readonly parametros = inject(ParametrosGeneralesService);
  private readonly empleados = inject(EmpleadosService);
  private readonly empresas = inject(EmpresasService);
  private readonly empresaActiva = inject(EmpresaActivaService);

  async preparar(
    filas: readonly LiquidacionFila[],
    nomina: Pick<NominaPeriodoResumen, 'id' | 'periodo' | 'empresaNombre' | 'fechaPago'>,
  ): Promise<ResultadoImpresion> {
    const { periodo } = nomina;
    // Sin los conceptos no hay documento; lo demás solo completa datos de la hoja.
    const [conceptos, empresa, parametros, configCliente, catalogos, congeladas, idMutualEmpresa] =
      await Promise.all([
        this.liquidaciones.obtenerConceptosTrabajadores(filas.map((fila) => fila.id)),
        this.documento.obtenerEmpresaDocumento(nomina.empresaNombre),
        this.parametros.obtenerUltimoHastaPeriodo(periodo).catch(() => null),
        this.parametros.obtenerUltimaClienteConfigHastaPeriodo(periodo).catch(() => null),
        this.parametros.listarCatalogos(periodo).catch(() => null),
        this.empleados.leerFichasCongeladasNomina(nomina.id).catch(() => []),
        this.idMutualEmpresa(periodo).catch(() => null),
      ]);
    const fichas = new Map(congeladas.map((ficha) => [ficha.id, ficha]));

    const resultado: ResultadoImpresion = { hojas: [], fallos: [] };
    const hojas = new Map<number, HojaLiquidacion>();
    await enTandas(filas, async (fila) => {
      const propios = conceptos.get(fila.id) ?? [];
      if (propios.length === 0) {
        resultado.fallos.push({ nombre: fila.nombre, motivo: 'No tiene detalle para imprimir.' });
        return;
      }
      try {
        const [ficha, emision] = await Promise.all([
          this.ficha(fila, fichas),
          this.liquidaciones.registrarEmisionLiquidacionTrabajador(fila.id, 'impresion_navegador'),
        ]);
        const trabajador = fila.liquidacion;
        hojas.set(fila.id, {
          id: fila.id,
          borrador: fila.estado === 'autorizar',
          vista: buildLiquidacionDocumentoSheetFromCalculada({
            liquidacion: mapLiquidacionOficialAPreview({ trabajador, conceptos: propios, periodo }),
            empresa,
            nomina: { periodo, fechaPago: trabajador.fechaPago ?? nomina.fechaPago },
            ...mapDocumentoExtrasDesdeLiquidacionOficial({
              trabajador,
              conceptos: propios,
              periodo,
              empresa,
              parametros: parametros ? { uf: parametros.uf, utm: parametros.utm } : null,
              emision,
              ficha,
              configCliente,
              idMutualEmpresa,
              catalogos,
            }),
          }),
        });
      } catch (error: unknown) {
        resultado.fallos.push({
          nombre: fila.nombre,
          motivo: mensajeErrorParaUsuario(error, 'registrar la emisión'),
        });
      }
    });
    // En el orden en que se pidieron, no en el que respondió el servidor.
    resultado.hojas = filas.flatMap((fila) => hojas.get(fila.id) ?? []);
    return resultado;
  }

  private async idMutualEmpresa(periodo: string): Promise<number | null> {
    const empresa = await this.empresaActiva.asegurarCargada();
    return empresa ? this.empresas.obtenerIdMutual(empresa.idEmpresa, periodo) : null;
  }

  private async ficha(
    fila: LiquidacionFila,
    congeladas: ReadonlyMap<number, EmpleadoFichaDetalle>,
  ): Promise<EmpleadoFichaDetalle | null> {
    const { idPersona } = fila.liquidacion;
    if (idPersona == null) return null;
    return congeladas.get(idPersona) ?? this.empleados.obtenerPorId(idPersona).catch(() => null);
  }
}

async function enTandas<T>(items: readonly T[], tarea: (item: T) => Promise<void>): Promise<void> {
  const cola = [...items];
  const trabajar = async (): Promise<void> => {
    for (let item = cola.shift(); item !== undefined; item = cola.shift()) await tarea(item);
  };
  await Promise.all(Array.from({ length: EN_PARALELO }, trabajar));
}
