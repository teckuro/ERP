import { inject, Injectable } from '@angular/core';

import { limpiarAlCambiarUsuario } from '../../../core/auth/limpiar-al-cambiar-usuario';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { ParametrosGeneralesRepository } from '../data-access/parametros-generales.repository';
import {
  ParametroGeneral,
  ParametrosGeneralesClienteConfig,
  ParametrosGeneralesClienteConfigUpsert,
  PeriodoRemuneracionEstadoInfo,
  ParametrosGeneralesCatalogos,
  ParametrosGeneralesFiltro,
} from '../models/parametro-general.model';

/** Vida de una lectura en caché: cubre la apertura de una nómina sin dejar datos viejos. */
export const PARAMETROS_CACHE_TTL_MS = 60_000;

interface EntradaCache {
  expira: number;
  promesa: Promise<unknown>;
}

export const MENSAJE_EMPRESA_SIN_CONFIRMAR =
  'Falta confirmar los datos de la empresa de este mes. Confírmelos en Parámetros y vuelva a calcular.';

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

  obtenerClienteConfig(periodo: string): Promise<ParametrosGeneralesClienteConfig | null> {
    return this.conCache(`clienteConfig:${periodo}`, () =>
      this.repository.obtenerClienteConfig(periodo),
    );
  }

  obtenerUltimaClienteConfigHastaPeriodo(periodo: string): Promise<ParametrosGeneralesClienteConfig | null> {
    return this.repository.obtenerUltimaClienteConfigHastaPeriodo(periodo);
  }

  /**
   * Parámetros con los que se calcula la nómina: los valores oficiales del período con la
   * gratificación que definió la empresa. El valor oficial de `gratificacion` siempre viene en
   * `true`, así que por sí solo pagaría aunque la empresa haya marcado que no.
   * Orden: lo confirmado en el mes, lo último confirmado antes y, si no hay nada, el valor oficial.
   * Si la configuración no se puede leer, falla: calcular a ciegas pagaría de más o de menos.
   * Con `exigirEmpresa` también falla si la empresa nunca confirmó este mes ni uno anterior.
   */
  async obtenerParaCalculo(
    periodo: string,
    opciones: { exigirEmpresa?: boolean } = {},
  ): Promise<ParametroGeneral | null> {
    const [oficial, delMes] = await Promise.all([
      this.obtenerUltimoHastaPeriodo(periodo),
      this.obtenerClienteConfig(periodo),
    ]);
    if (!oficial) return null;
    const deLaEmpresa =
      delMes?.gratificacion ??
      (await this.obtenerUltimaClienteConfigHastaPeriodo(periodo))?.gratificacion ??
      null;
    if (opciones.exigirEmpresa && deLaEmpresa === null) {
      throw new Error(MENSAJE_EMPRESA_SIN_CONFIRMAR);
    }
    return { ...oficial, gratificacion: deLaEmpresa ?? oficial.gratificacion };
  }

  guardarClienteConfig(
    payload: ParametrosGeneralesClienteConfigUpsert,
  ): Promise<ParametrosGeneralesClienteConfig> {
    return this.escribir(() => this.repository.guardarClienteConfig(payload));
  }

  listarCatalogos(periodo: string): Promise<ParametrosGeneralesCatalogos> {
    return this.conCache(`catalogos:${periodo}`, () => this.repository.listarCatalogos(periodo));
  }
}
