import { inject, Injectable } from '@angular/core';

import { limpiarAlCambiarUsuario } from '../../../core/auth/limpiar-al-cambiar-usuario';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { ParametrosGeneralesRepository } from '../data-access/parametros-generales.repository';
import {
  ParametroGeneral,
  ParametroGeneralUpsert,
  ParametrosGeneralesClienteConfig,
  ParametrosGeneralesClienteConfigUpsert,
  PeriodoRemuneracionEstadoInfo,
  ParametrosGeneralesCatalogos,
  ParametrosGeneralesFiltro,
  ParametrosReconciliacionOficialEstado,
  ParametrosReconciliacionOrigen,
  ParametrosReferenciaVisualMensual,
} from '../models/parametro-general.model';

/** Vida de una lectura en caché: cubre la apertura de una nómina sin dejar datos viejos. */
export const PARAMETROS_CACHE_TTL_MS = 60_000;

interface EntradaCache {
  expira: number;
  promesa: Promise<unknown>;
}

/**
 * G3: abrir una nómina pedía los mismos parámetros del período varias veces
 * (sesión, paso Parámetros, prevalidación, cálculo), unas 160 consultas. Las lecturas
 * por período se comparten durante {@link PARAMETROS_CACHE_TTL_MS}; cualquier
 * escritura, el cambio de usuario o `invalidarCache()` las descarta.
 */
@Injectable({ providedIn: 'root' })
export class ParametrosGeneralesService {
  private readonly repository = inject(ParametrosGeneralesRepository);
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly cache = new Map<string, EntradaCache>();
  /** Reloj inyectable para las pruebas. */
  ahora: () => number = () => Date.now();

  constructor() {
    limpiarAlCambiarUsuario(() => this.invalidarCache());
  }

  /** Descarta las lecturas guardadas (por ejemplo, desde un botón Actualizar). */
  invalidarCache(): void {
    this.cache.clear();
  }

  private conCache<T>(clave: string, cargar: () => Promise<T>): Promise<T> {
    const llave = `${this.empresaActiva.empresaActivaId() ?? '-'}|${clave}`;
    const ahora = this.ahora();
    const guardada = this.cache.get(llave);
    if (guardada && guardada.expira > ahora) {
      return guardada.promesa.then((valor) => structuredClone(valor) as T);
    }

    const promesa = cargar();
    this.cache.set(llave, { expira: ahora + PARAMETROS_CACHE_TTL_MS, promesa });
    promesa.catch(() => {
      if (this.cache.get(llave)?.promesa === promesa) {
        this.cache.delete(llave);
      }
    });
    return promesa.then((valor) => structuredClone(valor));
  }

  private async escribir<T>(accion: () => Promise<T>): Promise<T> {
    try {
      return await accion();
    } finally {
      this.invalidarCache();
    }
  }

  listar(filtro?: ParametrosGeneralesFiltro): Promise<ParametroGeneral[]> {
    if (!filtro?.periodo) {
      return this.repository.listar(filtro);
    }
    return this.conCache(`listar:${filtro.periodo}`, () => this.repository.listar(filtro));
  }

  listarPeriodos(): Promise<string[]> {
    return this.repository.listarPeriodos();
  }

  listarPeriodosConDatosMensuales(): Promise<string[]> {
    return this.repository.listarPeriodosConDatosMensuales();
  }

  obtenerPeriodoRemuneracion(periodo: string): Promise<PeriodoRemuneracionEstadoInfo | null> {
    return this.conCache(`periodoRemuneracion:${periodo}`, () =>
      this.repository.obtenerPeriodoRemuneracion(periodo),
    );
  }

  obtenerUltimoHastaPeriodo(
    periodo: string,
    opciones?: { enriquecer?: boolean },
  ): Promise<ParametroGeneral | null> {
    const enriquecer = opciones?.enriquecer !== false;
    return this.conCache(`ultimoHasta:${periodo}:${enriquecer}`, () =>
      this.repository.obtenerUltimoHastaPeriodo(periodo, opciones),
    );
  }

  guardar(payload: ParametroGeneralUpsert): Promise<ParametroGeneral> {
    return this.escribir(() => this.repository.guardar(payload));
  }

  obtenerClienteConfig(periodo: string): Promise<ParametrosGeneralesClienteConfig | null> {
    return this.conCache(`clienteConfig:${periodo}`, () =>
      this.repository.obtenerClienteConfig(periodo),
    );
  }

  obtenerUltimaClienteConfigAnterior(periodo: string): Promise<ParametrosGeneralesClienteConfig | null> {
    return this.repository.obtenerUltimaClienteConfigAnterior(periodo);
  }

  obtenerClienteConfigVigente(periodo: string): Promise<ParametrosGeneralesClienteConfig | null> {
    return this.conCache(`clienteConfigVigente:${periodo}`, () =>
      this.repository.obtenerClienteConfigVigente(periodo),
    );
  }

  guardarClienteConfig(
    payload: ParametrosGeneralesClienteConfigUpsert,
  ): Promise<ParametrosGeneralesClienteConfig> {
    return this.escribir(() => this.repository.guardarClienteConfig(payload));
  }

  registrarReconciliacionOficialCliente(input: {
    periodo: string;
    estado: ParametrosReconciliacionOficialEstado;
    origen: ParametrosReconciliacionOrigen;
    observacion?: string | null;
  }): Promise<ParametrosGeneralesClienteConfig> {
    return this.escribir(() => this.repository.registrarReconciliacionOficialCliente(input));
  }

  listarCatalogos(periodo: string): Promise<ParametrosGeneralesCatalogos> {
    return this.conCache(`catalogos:${periodo}`, () => this.repository.listarCatalogos(periodo));
  }

  obtenerReferenciaVisualMensual(
    periodo: string,
    catalogosActuales: ParametrosGeneralesCatalogos,
    incluirParametrosGenerales: boolean,
  ): Promise<ParametrosReferenciaVisualMensual> {
    return this.repository.obtenerReferenciaVisualMensual(periodo, catalogosActuales, incluirParametrosGenerales);
  }
}
